const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
if (require.main === module) require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const { allowedOrigins } = require("./config/environment");
const { startServer } = require("./config/lifecycle");

const aiRoutes = require("./routes/aiRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const { authLimiter, aiLimiter, managementLimiter } = require("./middleware/rateLimiters");
const { notFoundHandler, errorHandler } = require("./middleware/errorMiddleware");

const origins = allowedOrigins(process.env);
const app = express();
app.locals.ready = false;

app.use(helmet());

app.use(
    cors({
        origin: (origin, callback) => {
            // Allow requests with no Origin header (e.g., Postman, curl, server-to-server).
            if (!origin || origins.includes(origin)) {
                return callback(null, true);
            }
            const err = new Error("Origin not allowed by CORS");
            err.code = "CORS_NOT_ALLOWED";
            return callback(err);
        },
        credentials: true,
    })
);

// Parse small management payloads before the general JSON parser consumes the body.
app.use(["/api/subjects", "/api/sessions", "/api/quiz-attempts"], managementLimiter);
app.use(["/api/analytics", "/api/auth/preferences"], managementLimiter, express.json({ limit: "4kb" }));
app.patch("/api/auth/profile", managementLimiter, express.json({ limit: "4kb" }));
app.use("/api/subjects", express.json({ limit: "8kb" }));
app.post("/api/sessions/:id/quiz-attempts", express.json({ limit: "16kb" }));
app.put("/api/sessions/:id/flashcard-progress", express.json({ limit: "8kb" }));
app.patch("/api/sessions/:id", express.json({ limit: "4kb" }));

// Sized to comfortably handle up to MAX_INPUT_CHARS (25,000 chars) including UTF-8 JSON overhead.
app.use(express.json({ limit: "256kb" }));

// Apply rate limiters to authentication mutations and AI generation routes.
app.use("/api/auth/register", authLimiter);
app.use("/api/auth/login", authLimiter);
app.use("/api/ai", aiLimiter, aiRoutes);

app.use("/api/files", uploadRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/analytics", require("./routes/analyticsRoutes"));
app.use("/api/sessions", sessionRoutes);
app.use("/api/quiz-attempts", require("./routes/quizAttemptRoutes"));
app.use("/api/subjects", require("./routes/subjectRoutes"));

// Root health check endpoint
app.get("/", (req, res) => {
    res.send("BrainyBot API is running 🚀");
});

const observeProxy = require("./config/proxyDiagnostics")(process.env.PROXY_DIAGNOSTICS_UNTIL);
app.get("/health", (req, res) => {
    observeProxy(req);
    const ready = app.locals.ready && mongoose.connection.readyState === 1;
    res.set("Cache-Control", "no-store").status(ready ? 200 : 503).json({ ready });
});

// 404 and centralized error handlers (must be registered last)
app.use(notFoundHandler);
app.use(errorHandler);

if (require.main === module) {
    startServer(app, connectDB, () => mongoose.disconnect());
}

module.exports = app;
