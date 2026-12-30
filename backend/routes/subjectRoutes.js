const router = require("express").Router();
const subjects = require("../controllers/subjectController");

router.use(require("../middleware/authMiddleware"));
router.get("/", subjects.list);
router.post("/", subjects.create);
router.get("/:id", subjects.get);
router.patch("/:id", subjects.update);
router.delete("/:id", subjects.remove);

module.exports = router;
