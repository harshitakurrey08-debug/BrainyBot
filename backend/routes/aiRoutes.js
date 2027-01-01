const express = require("express");

const router = express.Router();

const ai = require("../controllers/aiController");
const authMiddleware = require("../middleware/authMiddleware");
const { optionalAiUpload } = require("../middleware/aiUploadMiddleware");

const { generationAttempts, rejectLimited } = require("../middleware/rateLimiters");
const active = new Set();

// The network limiter runs in server.js. Hold the slot through upload, generation
// and persistence, even when the client disconnects before the SDK settles.
function generation(controller) {
    return async (req, res) => {
        const id = req.userId.toLowerCase();
        if (res.destroyed) return;
        if (active.has(id) || active.size >= 2 || !generationAttempts.reserve(id)) {
            return rejectLimited(res);
        }
        active.add(id);
        const cancellation = new AbortController();
        const cancel = () => cancellation.abort();
        req.generationSignal = cancellation.signal;
        res.once("close", cancel);
        try {
            await new Promise((resolve, reject) => {
                optionalAiUpload(req, res, err => err ? reject(err) : resolve());
            });
            if (!res.destroyed) await controller(req, res);
        } finally {
            res.off("close", cancel);
            active.delete(id);
        }
    };
}

router.post("/summarize", authMiddleware, generation(ai.summarize));
router.post("/notes", authMiddleware, generation(ai.notes));
router.post("/flashcards", authMiddleware, generation(ai.flashcards));
router.post("/quiz", authMiddleware, generation(ai.quiz));
router.post("/ask", authMiddleware, generation(ai.ask));

module.exports = router;
