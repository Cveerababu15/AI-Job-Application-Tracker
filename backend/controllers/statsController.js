const mongoose = require("mongoose");
const JobApplication = require("../models/JobApplication.js");
const ResumeAnalysis = require("../models/ResumeAnalysis.js");

const ALL_STATUSES = ["Applied", "Interviewing", "Offered", "Rejected"];
const MIN_WEEKS = 1;
const MAX_WEEKS = 52;
const DEFAULT_WEEKS = 12;

function getUserObjectId(req) {
  if (!req.user || !mongoose.Types.ObjectId.isValid(req.user)) {
    return null;
  }
  return new mongoose.Types.ObjectId(req.user);
}

function parseWeeksRange(rangeParam) {
  if (rangeParam === undefined || rangeParam === "") {
    return DEFAULT_WEEKS;
  }
  const match = /^(\d+)w$/i.exec(String(rangeParam).trim());
  if (!match) {
    return null;
  }
  const weeks = Number.parseInt(match[1], 10);
  if (!Number.isFinite(weeks) || weeks < MIN_WEEKS || weeks > MAX_WEEKS) {
    return null;
  }
  return weeks;
}

function getUtcWeekStart(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diffToMonday);
  return d;
}

function toIsoWeekKey(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function formatShortUtcDate(date) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatJdSnippet(text) {
  const cleaned = String(text || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Resume Match";
  return cleaned.length > 28 ? `${cleaned.slice(0, 28).trimEnd()}…` : cleaned;
}

exports.getStatusStats = async (req, res) => {
  try {
    const userId = getUserObjectId(req);
    if (!userId) {
      return res.status(401).json({ message: "Invalid user" });
    }

    const rows = await JobApplication.aggregate([
      { $match: { userId } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]);

    const countByStatus = new Map(rows.map((row) => [row._id, row.count]));
    const result = ALL_STATUSES.map((status) => ({
      status,
      count: countByStatus.get(status) || 0,
    }));

    return res.json(result);
  } catch (error) {
    console.error("Error fetching status stats:", error.message);
    return res.status(500).json({
      message: "Error fetching status stats",
      ...(process.env.NODE_ENV === "production" ? {} : { error: error.message }),
    });
  }
};

exports.getTimelineStats = async (req, res) => {
  try {
    const userId = getUserObjectId(req);
    if (!userId) {
      return res.status(401).json({ message: "Invalid user" });
    }

    const weeks = parseWeeksRange(req.query.range);
    if (weeks === null) {
      return res.status(400).json({
        message: "Invalid range parameter. Use '<n>w' where n is between 1 and 52 (e.g. '12w').",
      });
    }

    const currentWeekStart = getUtcWeekStart(new Date());
    const startDate = new Date(currentWeekStart);
    startDate.setUTCDate(startDate.getUTCDate() - (weeks - 1) * 7);

    const rows = await JobApplication.aggregate([
      {
        $match: {
          userId,
          $or: [
            { appliedDate: { $gte: startDate } },
            { appliedDate: { $exists: false }, createdAt: { $gte: startDate } },
          ],
        },
      },
      {
        $addFields: {
          effectiveDate: { $ifNull: ["$appliedDate", "$createdAt"] },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%G-W%V",
              date: "$effectiveDate",
              timezone: "UTC",
            },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const countByWeek = new Map(rows.map((row) => [row._id, row.count]));
    const timeline = [];

    for (let i = 0; i < weeks; i += 1) {
      const weekStart = new Date(startDate);
      weekStart.setUTCDate(startDate.getUTCDate() + i * 7);
      const weekKey = toIsoWeekKey(weekStart);

      timeline.push({
        week: formatShortUtcDate(weekStart),
        weekKey,
        count: countByWeek.get(weekKey) || 0,
      });
    }

    return res.json(timeline);
  } catch (error) {
    console.error("Error fetching timeline stats:", error.message);
    return res.status(500).json({
      message: "Error fetching timeline stats",
      ...(process.env.NODE_ENV === "production" ? {} : { error: error.message }),
    });
  }
};

exports.getMatchScoreStats = async (req, res) => {
  try {
    const userId = getUserObjectId(req);
    if (!userId) {
      return res.status(401).json({ message: "Invalid user" });
    }

    // Run job-level score lookup and resume analysis aggregation in parallel
    const [jobScores, resumeAnalyses] = await Promise.all([
      JobApplication.aggregate([
        {
          $match: {
            userId,
            $or: [
              { matchScore: { $type: "number" } },
              { atsScore: { $type: "number" } },
            ],
          },
        },
        {
          $project: {
            _id: 0,
            company: "$companyName",
            role: "$role",
            score: { $ifNull: ["$matchScore", "$atsScore"] },
            createdAt: 1,
          },
        },
        { $sort: { score: -1, createdAt: -1 } },
        { $limit: 10 },
        { $project: { company: 1, role: 1, score: 1 } },
      ]),
      ResumeAnalysis.aggregate([
        { $match: { userId, atsScore: { $type: "number" } } },
        { $sort: { atsScore: -1, createdAt: -1 } },
        { $limit: 10 },
        {
          $project: {
            _id: 0,
            score: "$atsScore",
            jobDescription: 1,
            createdAt: 1,
          },
        },
      ]),
    ]);

    if (jobScores.length > 0) {
      return res.json(jobScores);
    }

    const result = resumeAnalyses.map((item) => ({
      company: `ATS Scan (${formatShortUtcDate(item.createdAt)})`,
      role: formatJdSnippet(item.jobDescription),
      score: Math.round(item.score),
    }));

    return res.json(result);
  } catch (error) {
    console.error("Error fetching match score stats:", error.message);
    return res.status(500).json({
      message: "Error fetching match score stats",
      ...(process.env.NODE_ENV === "production" ? {} : { error: error.message }),
    });
  }
};

exports.getSummaryStats = async (req, res) => {
  try {
    const userId = getUserObjectId(req);
    if (!userId) {
      return res.status(401).json({ message: "Invalid user" });
    }

    const [[jobSummary], [resumeScoreSummary]] = await Promise.all([
      JobApplication.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            interviews: {
              $sum: { $cond: [{ $eq: ["$status", "Interviewing"] }, 1, 0] },
            },
            offers: {
              $sum: { $cond: [{ $eq: ["$status", "Offered"] }, 1, 0] },
            },
            rejected: {
              $sum: { $cond: [{ $eq: ["$status", "Rejected"] }, 1, 0] },
            },
            avgJobScore: {
              $avg: {
                $cond: [
                  {
                    $or: [
                      { $isNumber: "$matchScore" },
                      { $isNumber: "$atsScore" },
                    ],
                  },
                  { $ifNull: ["$matchScore", "$atsScore"] },
                  null,
                ],
              },
            },
          },
        },
      ]),
      ResumeAnalysis.aggregate([
        { $match: { userId, atsScore: { $type: "number" } } },
        { $group: { _id: null, avgScore: { $avg: "$atsScore" } } },
      ]),
    ]);

    const avgScore =
      typeof jobSummary?.avgJobScore === "number"
        ? jobSummary.avgJobScore
        : resumeScoreSummary?.avgScore;

    return res.json({
      total: jobSummary?.total || 0,
      interviews: jobSummary?.interviews || 0,
      offers: jobSummary?.offers || 0,
      rejected: jobSummary?.rejected || 0,
      averageMatchScore:
        typeof avgScore === "number" ? Math.round(avgScore * 10) / 10 : null,
    });
  } catch (error) {
    console.error("Error fetching summary stats:", error.message);
    return res.status(500).json({
      message: "Error fetching summary stats",
      ...(process.env.NODE_ENV === "production" ? {} : { error: error.message }),
    });
  }
};
