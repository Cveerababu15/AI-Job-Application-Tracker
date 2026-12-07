import API from "./api.js";

export const getStatusStats = () => API.get("/stats/status");
export const getTimelineStats = (range = "12w") =>
  API.get("/stats/timeline", { params: { range } });
export const getMatchScoreStats = () => API.get("/stats/match-scores");
export const getSummaryStats = () => API.get("/stats/summary");
