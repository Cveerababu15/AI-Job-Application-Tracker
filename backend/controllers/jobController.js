const mongoose = require("mongoose");
const JobApplication = require("../models/JobApplication.js");

const ALLOWED_STATUSES = new Set(["Applied", "Interviewing", "Offered", "Rejected"]);

function sanitizeJobLink(rawLink) {
  if (rawLink === undefined || rawLink === null) {
    return { value: undefined };
  }
  const trimmed = String(rawLink).trim();
  if (!trimmed) {
    return { value: "" };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { error: "Job link must start with http:// or https://" };
    }
    return { value: parsed.toString() };
  } catch {
    return { error: "Job link must be a valid URL" };
  }
}

function sendServerError(res, message, error) {
  console.error(`${message}:`, error.message);
  return res.status(500).json({
    message,
    ...(process.env.NODE_ENV === "production" ? {} : { error: error.message }),
  });
}

exports.addJob = async (req, res) => {
  try {
    const { companyName, role, jobLink, notes, status } = req.body || {};
    const cleanCompany = typeof companyName === "string" ? companyName.trim() : "";
    const cleanRole = typeof role === "string" ? role.trim() : "";
    const cleanStatus = status === undefined ? "Applied" : String(status).trim();

    if (!cleanCompany || !cleanRole) {
      return res.status(400).json({ message: "Company name and role are required" });
    }
    if (!ALLOWED_STATUSES.has(cleanStatus)) {
      return res.status(400).json({ message: "Invalid job status" });
    }

    const linkResult = sanitizeJobLink(jobLink);
    if (linkResult.error) {
      return res.status(400).json({ message: linkResult.error });
    }

    const cleanNotes =
      typeof notes === "string" && notes.trim() ? notes.trim().slice(0, 5000) : undefined;

    const job = await JobApplication.create({
      userId: req.user,
      companyName: cleanCompany.slice(0, 120),
      role: cleanRole.slice(0, 120),
      jobLink: linkResult.value || undefined,
      notes: cleanNotes,
      status: cleanStatus,
    });

    return res.status(201).json({ message: "Job application added successfully", job });
  } catch (error) {
    return sendServerError(res, "Error adding job", error);
  }
};

exports.getJobs = async (req, res) => {
  try {
    const filter = { userId: req.user };
    if (req.query.status && ALLOWED_STATUSES.has(String(req.query.status))) {
      filter.status = String(req.query.status);
    }

    const limitParam = Number.parseInt(req.query.limit, 10);
    const pageParam = Number.parseInt(req.query.page, 10);
    const hasPagination = Number.isFinite(limitParam) && limitParam > 0;

    const query = JobApplication.find(filter)
      .select("-__v")
      .sort({ createdAt: -1 })
      .lean();

    if (hasPagination) {
      const limit = Math.min(100, limitParam);
      const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
      const [jobs, total] = await Promise.all([
        query.skip((page - 1) * limit).limit(limit),
        JobApplication.countDocuments(filter),
      ]);
      res.set("X-Total-Count", String(total));
      return res.json(jobs);
    }

    const jobs = await query;
    return res.json(jobs);
  } catch (error) {
    return sendServerError(res, "Error fetching jobs", error);
  }
};

exports.updateJob = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid job ID" });
    }

    const body = req.body || {};
    const updates = {};

    if ("companyName" in body) {
      const cleanCompany = typeof body.companyName === "string" ? body.companyName.trim() : "";
      if (!cleanCompany) {
        return res.status(400).json({ message: "Company name cannot be empty" });
      }
      updates.companyName = cleanCompany.slice(0, 120);
    }

    if ("role" in body) {
      const cleanRole = typeof body.role === "string" ? body.role.trim() : "";
      if (!cleanRole) {
        return res.status(400).json({ message: "Role cannot be empty" });
      }
      updates.role = cleanRole.slice(0, 120);
    }

    if ("status" in body) {
      const cleanStatus = String(body.status || "").trim();
      if (!ALLOWED_STATUSES.has(cleanStatus)) {
        return res.status(400).json({ message: "Invalid job status" });
      }
      updates.status = cleanStatus;
    }

    if ("jobLink" in body) {
      const linkResult = sanitizeJobLink(body.jobLink);
      if (linkResult.error) {
        return res.status(400).json({ message: linkResult.error });
      }
      updates.jobLink = linkResult.value ?? "";
    }

    if ("notes" in body) {
      updates.notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 5000) : "";
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "No valid fields provided for update" });
    }

    const job = await JobApplication.findOneAndUpdate(
      { _id: req.params.id, userId: req.user },
      { $set: updates },
      { new: true, runValidators: true }
    )
      .select("-__v")
      .lean();

    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }
    return res.json({ message: "Job application updated successfully", job });
  } catch (error) {
    return sendServerError(res, "Error updating job", error);
  }
};

exports.deleteJob = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid job ID" });
    }

    const job = await JobApplication.findOneAndDelete({
      _id: req.params.id,
      userId: req.user,
    }).lean();

    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }
    return res.json({ message: "Job application deleted successfully" });
  } catch (error) {
    return sendServerError(res, "Error deleting job", error);
  }
};

exports.getDashboardStats = async (req, res) => {
  try {
    if (!req.user || !mongoose.Types.ObjectId.isValid(req.user)) {
      return res.status(401).json({ message: "Invalid user" });
    }

    const userId = new mongoose.Types.ObjectId(req.user);
    const [summary] = await JobApplication.aggregate([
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
        },
      },
    ]);

    return res.json({
      total: summary?.total || 0,
      interviews: summary?.interviews || 0,
      offers: summary?.offers || 0,
      rejected: summary?.rejected || 0,
    });
  } catch (error) {
    return sendServerError(res, "Error calculating stats", error);
  }
};
