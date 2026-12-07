const { getApiKey } = require("./config");
const { normalizeText } = require("./textUtils");
const { heuristicCompare } = require("./heuristic");
const { callOpenRouter } = require("./openRouter");

const MAX_INPUT_CHARS = 14000;

async function analyzeResume(resumeText, jobDescription) {
  const resume = normalizeText(resumeText).slice(0, MAX_INPUT_CHARS);
  const jd = normalizeText(jobDescription).slice(0, MAX_INPUT_CHARS);
  const heuristic = heuristicCompare(resume, jd);

  if (!getApiKey()) {
    console.warn("No OpenRouter API key — set OPENROUTER_API_KEY (or OPENAI_API_KEY with sk-or- prefix).");
    return heuristic;
  }

  try {
    const llm = await callOpenRouter({
      resumeText: resume,
      jobDescription: jd,
      heuristic,
    });
    return llm || heuristic;
  } catch (error) {
    console.warn("AI provider failed, using enhanced heuristic:", error.message);
    return { ...heuristic, analysisSource: "heuristic-fallback" };
  }
}

module.exports = analyzeResume;
