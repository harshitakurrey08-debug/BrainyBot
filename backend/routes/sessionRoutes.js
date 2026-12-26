const express = require("express");

const router = express.Router();

const sessionController = require("../controllers/sessionController");
const authMiddleware = require("../middleware/authMiddleware");

router.post("/", authMiddleware, sessionController.createSession);
router.get("/", authMiddleware, sessionController.getSessions);
router.get("/:id", authMiddleware, sessionController.getSessionById);
router.delete("/:id", authMiddleware, sessionController.deleteSession);

module.exports = router;
