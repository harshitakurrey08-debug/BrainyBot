const router = require("express").Router();
const attempts = require("../controllers/quizAttemptController");

router.use(require("../middleware/authMiddleware"));
router.get("/", attempts.list);
router.get("/:id", attempts.detail);

module.exports = router;
