const express = require("express");

const router = express.Router();

const auth = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");

const { registerLimiter, loginLimiter } = require("../middleware/rateLimiters");

router.post("/register", registerLimiter, auth.register);
router.post("/login", loginLimiter, auth.login);
router.get("/profile", authMiddleware, auth.getProfile);

const account = require("../controllers/accountController");
router.get("/preferences", authMiddleware, account.preferences);
router.patch("/preferences", authMiddleware, account.preferences);
router.patch("/profile", authMiddleware, account.profile);

module.exports = router;
