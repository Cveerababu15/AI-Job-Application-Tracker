const ResumeAnalysis = require("../models/ResumeAnalysis.js");
const analyzeAI = require("../services/aiService.js");
const pdfParse = require("pdf-parse");

const MAX_STORED_CHARS = 15000;
const MAX_PDF_PAGES = 15;

exports.analyzeResume = async (req, res) => {
  try {
    const jobDescription =
      typeof req.body?.jobDescription === "string"
        ? req.body.jobDescription.trim().slice(0, 20000)
        : "";
    let resumeText =
      typeof req.body?.resumeText === "string"
        ? req.body.resumeText.trim().slice(0, 20000)
        : "";

    if (!jobDescription) {
      return res.status(400).json({ message: "Job description is required for comparison analysis." });
    }

    if (req.file) {
      if (!req.file.buffer?.length) {
        return res.status(400).json({ message: "Uploaded PDF is empty or unreadable." });
      }
      try {
        const pdfData = await pdfParse(req.file.buffer, { max: MAX_PDF_PAGES });
        resumeText = (pdfData.text || "").trim().slice(0, 20000);
      } catch (parseError) {
        console.error("PDF parse error:", parseError.message);
        return res.status(400).json({
          message: "Could not read this PDF. Try exporting it again or use a text-based PDF.",
        });
      }
    }

    if (!resumeText) {
      return res.status(400).json({
        message: "No resume text found. Upload a text-based PDF or paste resume text.",
      });
    }

    const aiResult = await analyzeAI(resumeText, jobDescription);

    const analysis = await ResumeAnalysis.create({
      userId: req.user,
      resumeText: resumeText.slice(0, MAX_STORED_CHARS),
      jobDescription: jobDescription.slice(0, MAX_STORED_CHARS),
      atsScore: aiResult.atsScore ?? 0,
      missingSkills: aiResult.missingSkills || [],
      skillsToAdd: aiResult.skillsToAdd || [],
      summary: aiResult.summary || "",
      keyChanges: aiResult.keyChanges || "",
      suggestions: aiResult.suggestions || "No suggestions available.",
    });

    return res.status(200).json({
      success: true,
      message: "Resume analyzed successfully",
      analysis,
      data: aiResult,
    });
  } catch (error) {
    console.error("Analysis Error:", error.message);
    return res.status(error.statusCode || 500).json({
      message: "Error analyzing resume",
      ...(process.env.NODE_ENV === "production" ? {} : { error: error.message }),
    });
  }
};

exports.skillGapAnalysis = async (req, res) => {
  try {
    const jobDescription =
      typeof req.body?.jobDescription === "string" ? req.body.jobDescription.trim() : "";
    if (!jobDescription) {
      return res.status(400).json({ message: "Job description is required for skill gap analysis." });
    }

    const aiResult = {
      missingSkills: ["Skill X", "Skill Y"],
      suggestions: "Consider taking courses or gaining experience in Skill X and Skill Y to improve your chances.",
    };

    return res.json({ message: "Skill gap analysis completed", result: aiResult });
  } catch (error) {
    console.error("Skill gap analysis failed:", error.message);
    return res.status(500).json({
      message: "Skill gap analysis failed",
      ...(process.env.NODE_ENV === "production" ? {} : { error: error.message }),
    });
  }
};
