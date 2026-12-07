const REQUIRED_ENV_GROUPS = [
  {
    name: "MONGO_URL (or MONGODB_URI)",
    check: () => Boolean((process.env.MONGO_URL || process.env.MONGODB_URI || "").trim()),
  },
  {
    name: "JWT_SECRET",
    check: () => Boolean((process.env.JWT_SECRET || "").trim()),
  },
];

function validateEnv() {
  const missing = REQUIRED_ENV_GROUPS.filter((item) => !item.check()).map((item) => item.name);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(", ")}`);
  }
}

function getAllowedOrigins() {
  const raw = process.env.CLIENT_URL || "";
  return raw
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

module.exports = {
  validateEnv,
  getAllowedOrigins,
};
