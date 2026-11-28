const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware.js");
const {
  getStatusStats,
  getTimelineStats,
  getMatchScoreStats,
  getSummaryStats,
} = require("../controllers/statsController.js");

router.get("/status", authMiddleware, getStatusStats);
router.get("/timeline", authMiddleware, getTimelineStats);
router.get("/match-scores", authMiddleware, getMatchScoreStats);
router.get("/summary", authMiddleware, getSummaryStats);

module.exports = router;
