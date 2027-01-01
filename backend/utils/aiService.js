const { GoogleGenAI, ApiError } = require("@google/genai");

// Default active Flash-Lite model with Free Tier support, multimodal inputs, and structured JSON outputs.
// Can be overridden via GEMINI_MODEL in backend/.env without changing code.
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

// Documented input limit (characters) to stay well within quotas and avoid slow requests.
const MAX_INPUT_CHARS = 25000;

// Default request timeouts in milliseconds.
const REQUEST_TIMEOUT_MS = 30000;
const MULTIMODAL_TIMEOUT_MS = 45000;

// Bounded retry settings for transient server/network errors only.
// Note: 429 is intentionally excluded so we do not burn free-tier quota retrying rate limits.
// Combined with per-request AbortController so total duration stays strictly bounded.
const RETRY_OPTIONS = {
    attempts: 2, // 1 initial attempt + up to 1 retry
    initialDelay: 0.75,
    maxDelay: 3,
    expBase: 2,
    jitter: 0.2,
    httpStatusCodes: [408, 500, 502, 503, 504],
};

const BLOCKED_FINISH_REASONS = new Set([
    "SAFETY",
    "RECITATION",
    "BLOCKLIST",
    "PROHIBITED_CONTENT",
    "SPII",
    "MALFORMED_FUNCTION_CALL",
]);

class AIError extends Error {
    constructor(message, statusCode = 502, code = "AI_ERROR") {
        super(message);
        this.name = "AIError";
        this.statusCode = statusCode;
        this.code = code;
    }
}

let cachedClient = null;
let cachedApiKey = null;

function getGeminiConfig() {
    const apiKey = (process.env.GEMINI_API_KEY || "").trim();
    const model = (process.env.GEMINI_MODEL || "").trim() || DEFAULT_GEMINI_MODEL;

    if (!apiKey) {
        throw new AIError(
            "The AI service is temporarily unavailable. Please try again later.",
            503,
            "MISSING_API_KEY"
        );
    }

    return { apiKey, model };
}

function getGeminiClient(apiKey) {
    if (!cachedClient || cachedApiKey !== apiKey) {
        cachedClient = new GoogleGenAI({
            apiKey,
            httpOptions: {
                timeout: REQUEST_TIMEOUT_MS,
                retryOptions: RETRY_OPTIONS,
            },
        });
        cachedApiKey = apiKey;
    }

    return cachedClient;
}

function getErrorStatus(error) {
    if (error && typeof error.status === "number") {
        return error.status;
    }
    if (error && typeof error.statusCode === "number") {
        return error.statusCode;
    }
    return null;
}

function getErrorText(error) {
    return `${error?.name || ""} ${error?.message || ""} ${error?.code || ""}`.toLowerCase();
}

function mapGeminiError(error) {
    if (error instanceof AIError) {
        return error;
    }

    const status = getErrorStatus(error);
    const text = getErrorText(error);

    // Timeout / abort errors
    if (
        error?.name === "AbortError" ||
        error?.name === "TimeoutError" ||
        status === 408 ||
        text.includes("timeout") ||
        text.includes("timed out") ||
        text.includes("etimedout") ||
        text.includes("aborted")
    ) {
        return new AIError(
            "The AI request timed out. Please try again with shorter notes or smaller attachments.",
            504,
            "AI_TIMEOUT"
        );
    }

    // Invalid or unauthorized API key
    if (
        status === 401 ||
        status === 403 ||
        text.includes("api_key_invalid") ||
        text.includes("api key not valid") ||
        text.includes("invalid api key")
    ) {
        return new AIError(
            "The AI service is temporarily unavailable. Please try again later.",
            502,
            "INVALID_API_KEY"
        );
    }

    // Rate limits or quota exhaustion
    if (
        status === 429 ||
        text.includes("resource_exhausted") ||
        text.includes("quota") ||
        text.includes("rate limit")
    ) {
        return new AIError(
            "The AI request limit was reached. Please wait a moment and try again.",
            429,
            "RATE_LIMITED"
        );
    }

    // Model not found / unavailable
    if (
        status === 404 ||
        (text.includes("model") && text.includes("not found")) ||
        text.includes("not supported")
    ) {
        return new AIError(
            "The AI service is temporarily unavailable. Please try again later.",
            502,
            "MODEL_UNAVAILABLE"
        );
    }

    // Network connectivity issues
    if (
        text.includes("fetch failed") ||
        text.includes("enotfound") ||
        text.includes("econnrefused") ||
        text.includes("econnreset") ||
        text.includes("network")
    ) {
        return new AIError(
            "The AI service is temporarily unavailable. Please try again later.",
            503,
            "NETWORK_ERROR"
        );
    }

    // Bad request (e.g. unsupported attachment/schema on provider side)
    if (status === 400 && error instanceof ApiError) {
        return new AIError(
            "The AI request could not be processed. Please review your text or attachments and try again.",
            400,
            "INVALID_AI_REQUEST"
        );
    }

    return new AIError(
        "AI generation failed due to a provider error. Please try again later.",
        502,
        "AI_PROVIDER_ERROR"
    );
}

function extractResponseText(response) {
    if (!response || typeof response !== "object") {
        throw new AIError("AI returned an empty response.", 502, "EMPTY_RESPONSE");
    }

    // Check prompt-level safety/block feedback
    const blockReason = response.promptFeedback?.blockReason;
    if (blockReason && blockReason !== "BLOCK_REASON_UNSPECIFIED") {
        throw new AIError(
            "The provided study material could not be processed due to safety filters.",
            400,
            "PROMPT_BLOCKED"
        );
    }

    const candidate = Array.isArray(response.candidates) ? response.candidates[0] : null;
    const finishReason = candidate?.finishReason;

    if (finishReason === "MAX_TOKENS") {
        throw new AIError(
            "The AI response was cut off before finishing. Please try again with shorter notes or fewer items.",
            502,
            "TRUNCATED_RESPONSE"
        );
    }

    if (finishReason && BLOCKED_FINISH_REASONS.has(finishReason)) {
        throw new AIError(
            "The AI response was blocked before completion. Please try again with different study material.",
            502,
            "RESPONSE_BLOCKED"
        );
    }

    const text = typeof response.text === "string" ? response.text.trim() : "";

    if (!text) {
        throw new AIError("AI returned an empty response.", 502, "EMPTY_RESPONSE");
    }

    return text;
}

function isValidContents(contents) {
    if (typeof contents === "string") {
        return contents.trim().length > 0;
    }
    if (Array.isArray(contents)) {
        return contents.length > 0;
    }
    if (contents && typeof contents === "object") {
        return true;
    }
    return false;
}

/**
 * Generates text or structured JSON using the configured Gemini model.
 * Supports plain text strings, multimodal part arrays, and multi-turn Content arrays.
 *
 * @param {string|Array|object} contents - Prompt string or Gemini ContentListUnion.
 * @param {object} [options] - Optional Gemini configuration.
 * @param {string} [options.systemInstruction] - System-level rules for the model.
 * @param {string} [options.responseMimeType] - e.g., "application/json".
 * @param {object} [options.responseSchema] - Gemini responseSchema definition using SDK Type.
 * @param {number} [options.temperature] - Sampling temperature.
 * @param {number} [options.maxOutputTokens] - Maximum generated output tokens.
 * @param {number} [options.timeoutMs] - Bounded overall timeout in milliseconds.
 * @returns {Promise<string>} Raw trimmed text output from Gemini.
 */
async function generateAI(contents, options = {}) {
    if (!isValidContents(contents)) {
        throw new AIError("Prompt or contents must not be empty.", 400, "INVALID_PROMPT");
    }

    const { apiKey, model } = getGeminiConfig();
    const client = getGeminiClient(apiKey);

    const timeoutMs = Number.isInteger(options.timeoutMs) && options.timeoutMs > 0
        ? Math.min(options.timeoutMs, 60000)
        : REQUEST_TIMEOUT_MS;

    const controller = new AbortController();
    const timer = setTimeout(() => {
        controller.abort();
    }, timeoutMs);

    const config = {
        temperature: options.temperature ?? 0.4,
        maxOutputTokens: options.maxOutputTokens ?? 2048,
        abortSignal: options.signal ? AbortSignal.any([controller.signal, options.signal]) : controller.signal,
        httpOptions: {
            timeout: timeoutMs,
            retryOptions: RETRY_OPTIONS,
        },
    };

    if (options.systemInstruction) {
        config.systemInstruction = options.systemInstruction;
    }

    if (options.responseMimeType) {
        config.responseMimeType = options.responseMimeType;
    }

    if (options.responseSchema) {
        config.responseSchema = options.responseSchema;
    }

    try {
        const response = await client.models.generateContent({
            model,
            contents,
            config,
        });

        config.abortSignal.throwIfAborted();
        return extractResponseText(response);
    } catch (error) {
        const mapped = mapGeminiError(error);
        // Log only safe metadata (never API keys, prompts, attachments, or full SDK payloads).
        console.error(
            `[AI Service] ${mapped.code} (status ${mapped.statusCode})`
        );
        throw mapped;
    } finally {
        clearTimeout(timer);
    }
}

module.exports = {
    generateAI,
    AIError,
    DEFAULT_GEMINI_MODEL,
    MAX_INPUT_CHARS,
    REQUEST_TIMEOUT_MS,
    MULTIMODAL_TIMEOUT_MS,
    RETRY_OPTIONS,
    mapGeminiError,
    extractResponseText,
    isValidContents,
};
