const { rateLimit } = require("express-rate-limit");

// Limits registration and login attempts without blocking normal local development.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
        error: "Too many authentication attempts. Please wait a few minutes and try again.",
        code: "RATE_LIMIT_EXCEEDED",
    },
});

// Protects Gemini API free-tier quota from accidental loops or abuse.
const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
        error: "Too many AI generation requests. Please wait a few minutes and try again.",
        code: "RATE_LIMIT_EXCEEDED",
    },
});

const managementLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many library requests. Please wait a minute.", code: "RATE_LIMIT_EXCEEDED" },
});

module.exports = {
    managementLimiter,
    authLimiter,
    aiLimiter,
};
