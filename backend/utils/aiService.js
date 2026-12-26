const { GoogleGenAI, ApiError } = require("@google/genai");

// Default active Flash-Lite model with Free Tier support and structured JSON outputs.
// Can be overridden via GEMINI_MODEL in backend/.env without changing code.
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

// Documented input limit (characters) to stay well within quotas and avoid slow requests.
const MAX_INPUT_CHARS = 25000;

// Request timeout in milliseconds.
const REQUEST_TIMEOUT_MS = 30000;

// Bounded retry settings for transient server/network errors only.
// Note: 429 is intentionally excluded so we do not burn free-tier quota retrying rate limits.
const RETRY_OPTIONS = {
    attempts: 3, // 1 initial attempt + up to 2 retries
    initialDelay: 0.75,
    maxDelay: 4,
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
            "Gemini API key is not configured. Add GEMINI_API_KEY to backend/.env and restart the server.",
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

    // Timeout errors
    if (
        error?.name === "AbortError" ||
        error?.name === "TimeoutError" ||
        status === 408 ||
        text.includes("timeout") ||
        text.includes("timed out") ||
        text.includes("etimedout")
    ) {
        return new AIError(
            "The AI request timed out. Please try again with shorter study material.",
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
            "Gemini API authentication failed. Check that GEMINI_API_KEY in backend/.env is valid.",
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
            "Gemini API rate limit or free-tier quota was reached. Please wait a moment and try again.",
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
            "The configured Gemini model is unavailable. Check GEMINI_MODEL in backend/.env.",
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
            "Unable to reach the Gemini API due to a network error. Please try again.",
            503,
            "NETWORK_ERROR"
        );
    }

    // Bad request (e.g. unsupported schema/input on provider side)
    if (status === 400 && error instanceof ApiError) {
        return new AIError(
            "The AI request could not be processed. Please review your study notes and try again.",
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
            "The AI response was cut off before finishing. Please try again with shorter study notes.",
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

/**
 * Generates text or structured JSON using the configured Gemini model.
 *
 * @param {string} prompt - User prompt containing the task and sanitized study material.
 * @param {object} [options] - Optional Gemini configuration.
 * @param {string} [options.systemInstruction] - System-level rules for the model.
 * @param {string} [options.responseMimeType] - e.g., "application/json".
 * @param {object} [options.responseSchema] - Gemini responseSchema definition using SDK Type.
 * @param {number} [options.temperature] - Sampling temperature.
 * @param {number} [options.maxOutputTokens] - Maximum generated output tokens.
 * @returns {Promise<string>} Raw trimmed text output from Gemini.
 */
async function generateAI(prompt, options = {}) {
    if (typeof prompt !== "string" || !prompt.trim()) {
        throw new AIError("Prompt must be a non-empty string.", 400, "INVALID_PROMPT");
    }

    const { apiKey, model } = getGeminiConfig();
    const client = getGeminiClient(apiKey);

    const config = {
        temperature: options.temperature ?? 0.4,
        maxOutputTokens: options.maxOutputTokens ?? 2048,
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
            contents: prompt,
            config,
        });

        return extractResponseText(response);
    } catch (error) {
        const mapped = mapGeminiError(error);
        // Log only safe metadata (never API keys, prompts, or full SDK payloads).
        console.error(
            `[AI Service] ${mapped.code} (status ${mapped.statusCode}, model ${model})`
        );
        throw mapped;
    }
}

module.exports = {
    generateAI,
    AIError,
    DEFAULT_GEMINI_MODEL,
    MAX_INPUT_CHARS,
    REQUEST_TIMEOUT_MS,
    mapGeminiError,
    extractResponseText,
};
