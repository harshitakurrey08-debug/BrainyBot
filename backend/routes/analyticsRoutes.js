const router = require("express").Router();
const analytics = require("../controllers/analyticsController");

router.use(require("../middleware/authMiddleware"));
router.get("/overview", analytics.overview);
router.get("/dashboard", analytics.dashboard);

module.exports = router;
