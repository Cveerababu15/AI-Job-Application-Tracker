require("dotenv").config();
const express = require("express");
const cors = require("cors");
const compression = require("compression");
const mongoose = require("mongoose");
const { connectDB, closeDB, getDbStatus } = require("./config/db.js");
const { validateEnv, getAllowedOrigins } = require("./config/env.js");
const authRoutes = require("./routes/authRoutes.js");
const jobRoutes = require("./routes/jobRoutes.js");
const aiRoutes = require("./routes/aiRoutes.js");
const statsRoutes = require("./routes/statsRoutes.js");

let initialDbConnectPromise = null;

function createCorsMiddleware() {
  const allowedOrigins = getAllowedOrigins();

  return cors({
    origin(origin, callback) {
      // Allow non-browser requests (Postman, curl, uptime monitors) and when CLIENT_URL is not configured
      if (!origin || allowedOrigins.length === 0) {
        return callback(null, true);
      }
      const normalized = origin.replace(/\/+$/, "");
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      const err = new Error("Not allowed by CORS");
      err.statusCode = 403;
      return callback(err);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 86400, // Cache CORS preflight responses for 24 hours
  });
}

async function requireDbReady(_req, res, next) {
  const status = getDbStatus();
  if (status.isConnected) {
    return next();
  }

  // If initial connection is still in flight during cold boot, wait for it so valid requests aren't dropped
  if (status.readyState === 2 && initialDbConnectPromise) {
    try {
      await initialDbConnectPromise;
      if (getDbStatus().isConnected) {
        return next();
      }
    } catch {
      // Fall through to 503 response below
    }
  }

  return res.status(503).json({
    message: "Service temporarily unavailable while connecting to database. Please retry shortly.",
  });
}

function createApp() {
  const app = express();

  // Respect reverse-proxy headers on Render/Vercel
  app.set("trust proxy", 1);

  // 1. Compress responses early in the pipeline
  app.use(compression());

  // 2. CORS with preflight caching
  app.use(createCorsMiddleware());

  // 3. Body parsers with explicit payload caps
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  // 4. Root & Liveness check (never blocks on DB so cold-start pre-warming responds immediately)
  app.get("/", (_req, res) => {
    res.send("AI JOB TRACKER API RUNNING");
  });

  app.get("/api/health", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json({
      status: "ok",
      service: "jobtracker-api",
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // 5. Readiness check (verifies live MongoDB connection before reporting ready)
  app.get("/api/ready", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    const dbStatus = getDbStatus();

    if (!dbStatus.isConnected) {
      return res.status(503).json({
        status: "not_ready",
        db: dbStatus.label,
      });
    }

    try {
      await mongoose.connection.db.admin().ping();
      return res.status(200).json({
        status: "ready",
        db: "connected",
      });
    } catch (error) {
      return res.status(503).json({
        status: "not_ready",
        db: "ping_failed",
        error: process.env.NODE_ENV === "production" ? undefined : error.message,
      });
    }
  });

  // 6. Database-backed API routes guarded by readiness check
  app.use("/api/auth", requireDbReady, authRoutes);
  app.use("/api/jobs", requireDbReady, jobRoutes);
  app.use("/api/ai", requireDbReady, aiRoutes);
  app.use("/api/stats", requireDbReady, statsRoutes);

  // 7. 404 handler for unmatched routes
  app.use((req, res) => {
    res.status(404).json({
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // 8. Central error handler
  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
      return res.status(400).json({ message: "Invalid JSON request body." });
    }

    const statusCode = err.statusCode || err.status || 500;
    const isProd = process.env.NODE_ENV === "production";
    if (statusCode >= 500) {
      console.error("Unhandled server error:", err);
    }

    return res.status(statusCode).json({
      message: statusCode >= 500 && isProd ? "Internal server error" : err.message || "Internal server error",
    });
  });

  return app;
}

const app = createApp();
const PORT = process.env.PORT || 5000;

function registerGracefulShutdown(server) {
  let shuttingDown = false;

  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received. Shutting down gracefully...`);

    const forceTimer = setTimeout(() => {
      console.error("Graceful shutdown timed out. Forcing exit.");
      process.exit(1);
    }, 10000);
    forceTimer.unref();

    server.close(async (closeErr) => {
      if (closeErr) {
        console.error("Error closing HTTP server:", closeErr.message);
      }
      try {
        await closeDB();
        clearTimeout(forceTimer);
        process.exit(closeErr ? 1 : 0);
      } catch (dbErr) {
        console.error("Error closing MongoDB connection:", dbErr.message);
        clearTimeout(forceTimer);
        process.exit(1);
      }
    });

    if (typeof server.closeIdleConnections === "function") {
      server.closeIdleConnections();
    }
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("unhandledRejection", (reason) => {
    console.error("Unhandled Promise Rejection:", reason);
    shutdown("unhandledRejection");
  });
  process.on("uncaughtException", (err) => {
    console.error("Uncaught Exception:", err);
    shutdown("uncaughtException");
  });
}

const start = async () => {
  try {
    validateEnv();
  } catch (err) {
    console.error("Startup environment validation failed:", err.message);
    process.exit(1);
  }

  const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });

  server.on("error", (err) => {
    console.error("HTTP server error:", err.message);
    process.exit(1);
  });

  registerGracefulShutdown(server);

  initialDbConnectPromise = connectDB();
  try {
    await initialDbConnectPromise;
  } catch (err) {
    console.error("Failed to connect to MongoDB at startup:", err.message);
    server.close(() => process.exit(1));
  }
};

if (require.main === module) {
  start();
}

module.exports = { app, createApp, start };
