const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const authMiddleware = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || typeof authHeader !== "string") {
            return res.status(401).json({
                error: "No authentication token provided.",
                code: "NO_TOKEN",
            });
        }

        // Strict Bearer format: exactly "Bearer <token>" with no extra whitespace segments.
        const parts = authHeader.trim().split(/\s+/);
        if (parts.length !== 2 || !/^Bearer$/i.test(parts[0]) || !parts[1]) {
            return res.status(401).json({
                error: "Invalid authorization header format. Expected: Bearer <token>.",
                code: "INVALID_TOKEN_FORMAT",
            });
        }

        const secret = process.env.JWT_SECRET;
        if (!secret) {
            console.error("[Auth Middleware] JWT_SECRET is not configured.");
            return res.status(500).json({
                error: "Authentication service is not configured.",
                code: "AUTH_CONFIG_ERROR",
            });
        }

        const token = parts[1];
        const decoded = jwt.verify(token, secret, { algorithms: ["HS256"] });

        if (!decoded || typeof decoded.userId !== "string" || !mongoose.isValidObjectId(decoded.userId)) {
            return res.status(401).json({
                error: "Invalid authentication token.",
                code: "INVALID_TOKEN",
            });
        }

        req.userId = decoded.userId;
        return next();
    } catch (err) {
        if (err && err.name === "TokenExpiredError") {
            return res.status(401).json({
                error: "Your session has expired. Please log in again.",
                code: "TOKEN_EXPIRED",
            });
        }

        return res.status(401).json({
            error: "Invalid or malformed authentication token.",
            code: "INVALID_TOKEN",
        });
    }
};

module.exports = authMiddleware;
