const express = require("express");

const router = express.Router();

const ai = require("../controllers/aiController");
const authMiddleware = require("../middleware/authMiddleware");
const { optionalAiUpload } = require("../middleware/aiUploadMiddleware");

// Note: aiLimiter is mounted on /api/ai in server.js.
// Execution order for every route: rate limiter -> JWT auth -> optional multipart upload -> controller.
router.post("/summarize", authMiddleware, optionalAiUpload, ai.summarize);
router.post("/notes", authMiddleware, optionalAiUpload, ai.notes);
router.post("/flashcards", authMiddleware, optionalAiUpload, ai.flashcards);
router.post("/quiz", authMiddleware, optionalAiUpload, ai.quiz);
router.post("/ask", authMiddleware, optionalAiUpload, ai.ask);

module.exports = router;
