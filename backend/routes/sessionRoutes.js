const express = require("express");

const router = express.Router();

const sessionController = require("../controllers/sessionController");
const authMiddleware = require("../middleware/authMiddleware");

const attempts = require("../controllers/quizAttemptController");
const progress = require("../controllers/flashcardProgressController");

router.post("/:id/quiz-attempts", authMiddleware, attempts.submit);
router.get("/:id/quiz-attempts", authMiddleware, attempts.list);
router.get("/:id/flashcard-progress", authMiddleware, progress.get);
router.put("/:id/flashcard-progress", authMiddleware, progress.put);

router.post("/", authMiddleware, sessionController.createSession);
router.get("/", authMiddleware, sessionController.getSessions);
router.get("/:id", authMiddleware, sessionController.getSessionById);
router.patch("/:id", authMiddleware, sessionController.updateSession);
router.delete("/:id", authMiddleware, sessionController.deleteSession);

module.exports = router;
