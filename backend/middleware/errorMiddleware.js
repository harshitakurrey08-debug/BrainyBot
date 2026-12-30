const { LibraryError } = require("../utils/library");
const { AIError } = require("../utils/aiService");

const CUSTOM_UPLOAD_ERROR_CODES = new Set([
    "UNSUPPORTED_FILE_TYPE",
    "INVALID_ATTACHMENT",
    "INVALID_FILE_SIGNATURE",
    "EMPTY_FILE",
    "TOO_MANY_FILES",
    "INVALID_UPLOAD_FIELD",
    "TOTAL_UPLOAD_TOO_LARGE",
]);

function notFoundHandler(req, res) {
    return res.status(404).json({
        error: "Route not found.",
        code: "NOT_FOUND",
    });
}

function errorHandler(err, req, res, next) {
    if (res.headersSent) {
        return next(err);
    }

    if (err instanceof LibraryError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    if (err?.code === 50) {
        return res.status(503).json({ error: "Database operation timed out.", code: "DATABASE_TIMEOUT" });
    }

    // Preserve Gemini / AI service error codes and safe user-facing messages.
    if (err instanceof AIError) {
        return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
        });
    }

    // Malformed JSON request body
    if (err && (err.type === "entity.parse.failed" || (err instanceof SyntaxError && err.status === 400))) {
        return res.status(400).json({
            error: "Malformed JSON in request body.",
            code: "INVALID_JSON_BODY",
        });
    }

    // JSON body exceeded configured limit
    if (err && (err.type === "entity.too.large" || err.status === 413)) {
        return res.status(413).json({
            error: err.message && err.code === "TOTAL_UPLOAD_TOO_LARGE"
                ? err.message
                : "Request body is too large.",
            code: err.code === "TOTAL_UPLOAD_TOO_LARGE" ? "TOTAL_UPLOAD_TOO_LARGE" : "PAYLOAD_TOO_LARGE",
        });
    }

    // Multer file upload errors
    if (err && err.name === "MulterError") {
        if (err.code === "LIMIT_FILE_SIZE") {
            const maxMB = err.maxSizeMB || 10;
            return res.status(413).json({
                error: `File size exceeds the maximum allowed limit of ${maxMB} MB.`,
                code: "FILE_TOO_LARGE",
            });
        }
        if (err.code === "LIMIT_FILE_COUNT") {
            return res.status(400).json({
                error: "Too many files uploaded.",
                code: "TOO_MANY_FILES",
            });
        }
        if (err.code === "LIMIT_FIELD_COUNT" || err.code === "LIMIT_PART_COUNT") {
            return res.status(400).json({
                error: "Too many fields or parts in the upload request.",
                code: "INVALID_UPLOAD_FIELD",
            });
        }
        if (err.code === "LIMIT_FIELD_VALUE" || err.code === "LIMIT_FIELD_KEY") {
            return res.status(400).json({
                error: "One or more form fields exceed the maximum allowed size.",
                code: "FIELD_TOO_LARGE",
            });
        }
        return res.status(400).json({
            error: "File upload failed. Please check the selected files and try again.",
            code: "UPLOAD_ERROR",
        });
    }

    // Custom upload validation errors with explicit statusCode and code
    if (err && CUSTOM_UPLOAD_ERROR_CODES.has(err.code)) {
        return res.status(err.statusCode || 400).json({
            error: err.message,
            code: err.code,
        });
    }

    if (err && err.code === "CORS_NOT_ALLOWED") {
        return res.status(403).json({
            error: "Origin is not allowed by CORS policy.",
            code: "CORS_NOT_ALLOWED",
        });
    }

    // JWT errors passed via next(err)
    if (err && err.name === "TokenExpiredError") {
        return res.status(401).json({
            error: "Your session has expired. Please log in again.",
            code: "TOKEN_EXPIRED",
        });
    }

    if (err && err.name === "JsonWebTokenError") {
        return res.status(401).json({
            error: "Invalid or malformed authentication token.",
            code: "INVALID_TOKEN",
        });
    }

    // Mongoose / MongoDB errors
    if (err && err.name === "ValidationError") {
        return res.status(400).json({
            error: "Invalid data provided.",
            code: "VALIDATION_ERROR",
        });
    }

    if (err && err.name === "CastError") {
        return res.status(400).json({
            error: "Invalid resource identifier format.",
            code: "INVALID_ID",
        });
    }

    if (err && err.code === 11000) {
        return res.status(409).json({
            error: "A record with that unique value already exists.",
            code: "DUPLICATE_RESOURCE",
        });
    }

    // Log safe metadata only (never request bodies, tokens, credentials, or study notes).
    console.error(`[Error Handler] ${req.method} ${req.path} -> ${err?.name || "Error"} (${err?.code || "no-code"})`);

    return res.status(500).json({
        error: "An unexpected server error occurred.",
        code: "INTERNAL_ERROR",
    });
}

module.exports = {
    notFoundHandler,
    errorHandler,
};
