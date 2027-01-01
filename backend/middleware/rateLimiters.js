const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

const WINDOW_MS = 15 * 60 * 1000;
const limited = { error: "Too many requests. Please try again later.", code: "RATE_LIMIT_EXCEEDED" };

function rejectLimited(res) {
    return res.status(429).json(limited);
}

function authRouteLimit(limit) {
    return rateLimit({
        windowMs: WINDOW_MS, limit, standardHeaders: "draft-7", legacyHeaders: false,
        message: limited,
    });
}

// Fixed windows in creation order. Reserving before async work prevents bursts
// of simultaneous attempts bypassing the limit. Rejections never extend it.
function accountBudget(limit) {
    const entries = new Map();
    return {
        reserve(key) {
            const now = Date.now();
            for (const [id, entry] of entries) {
                if (entry.until > now) break;
                entries.delete(id);
            }
            let entry = entries.get(key);
            if (!entry) {
                if (entries.size >= 10000) return null;
                entry = { count: 0, until: now + WINDOW_MS };
                entries.set(key, entry);
            }
            if (entry.count >= limit) return null;
            entry.count++;
            return {
                refund() {
                    if (--entry.count === 0 && entries.get(key) === entry) entries.delete(key);
                },
            };
        },
    };
}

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

const uploadNetworks = accountBudget(10);
const uploadAccounts = accountBudget(10);

function uploadLimiter(req, res, next) {
    if (!uploadNetworks.reserve(ipKeyGenerator(req.ip)) ||
        !uploadAccounts.reserve(req.userId.toLowerCase())) {
        return rejectLimited(res);
    }
    next();
}

module.exports = {
    uploadLimiter,
    registerLimiter: authRouteLimit(10),
    loginLimiter: authRouteLimit(25),
    loginAttempts: accountBudget(5),
    generationAttempts: accountBudget(15),
    rejectLimited,
    managementLimiter,
    authLimiter,
    aiLimiter,
};
