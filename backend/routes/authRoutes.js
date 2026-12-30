const express = require("express");

const router = express.Router();

const auth = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");

router.post("/register", auth.register);
router.post("/login", auth.login);
router.get("/profile", authMiddleware, auth.getProfile);

const account = require("../controllers/accountController");
router.get("/preferences", authMiddleware, account.preferences);
router.patch("/preferences", authMiddleware, account.preferences);
router.patch("/profile", authMiddleware, account.profile);

module.exports = router;
