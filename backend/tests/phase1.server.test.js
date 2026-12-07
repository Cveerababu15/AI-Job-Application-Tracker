const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { validateEnv, getAllowedOrigins } = require("../config/env.js");
const { createApp } = require("../server.js");

function startTestServer(app) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
    server.on("error", reject);
  });
}

function closeTestServer(server) {
  return new Promise((resolve) => {
    server.close(() => resolve());
    if (typeof server.closeIdleConnections === "function") {
      server.closeIdleConnections();
    }
  });
}

test("validateEnv throws when required variables are missing and passes when set", () => {
  const origMongo = process.env.MONGO_URL;
  const origMongoUri = process.env.MONGODB_URI;
  const origJwt = process.env.JWT_SECRET;

  try {
    delete process.env.MONGO_URL;
    delete process.env.MONGODB_URI;
    delete process.env.JWT_SECRET;
    assert.throws(() => validateEnv(), /Missing required environment variable/);

    process.env.MONGO_URL = "mongodb://127.0.0.1:27017/test";
    assert.throws(() => validateEnv(), /JWT_SECRET/);

    process.env.JWT_SECRET = "test-secret";
    assert.doesNotThrow(() => validateEnv());
  } finally {
    if (origMongo !== undefined) process.env.MONGO_URL = origMongo;
    else delete process.env.MONGO_URL;
    if (origMongoUri !== undefined) process.env.MONGODB_URI = origMongoUri;
    else delete process.env.MONGODB_URI;
    if (origJwt !== undefined) process.env.JWT_SECRET = origJwt;
    else delete process.env.JWT_SECRET;
  }
});

test("getAllowedOrigins normalizes comma-separated CLIENT_URL origins", () => {
  const orig = process.env.CLIENT_URL;
  try {
    process.env.CLIENT_URL = "https://app.vercel.app/, http://localhost:5173 ";
    assert.deepEqual(getAllowedOrigins(), [
      "https://app.vercel.app",
      "http://localhost:5173",
    ]);
  } finally {
    if (orig !== undefined) process.env.CLIENT_URL = orig;
    else delete process.env.CLIENT_URL;
  }
});

test("Server health, readiness, CORS preflight, compression, 404, and JSON error handling", async () => {
  const origClientUrl = process.env.CLIENT_URL;
  process.env.CLIENT_URL = "https://allowed.example.com";

  const app = createApp();
  const { server, baseUrl } = await startTestServer(app);

  try {
    // 1. Root endpoint backward compatibility
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    assert.equal(await rootRes.text(), "AI JOB TRACKER API RUNNING");

    // 2. Liveness endpoint (/api/health)
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("cache-control"), "no-store");
    const healthBody = await healthRes.json();
    assert.equal(healthBody.status, "ok");
    assert.equal(healthBody.service, "jobtracker-api");
    assert.equal(typeof healthBody.uptime, "number");

    // 3. Readiness endpoint (/api/ready) returns 503 when MongoDB is disconnected
    const readyRes = await fetch(`${baseUrl}/api/ready`);
    assert.equal(readyRes.status, 503);
    assert.equal(readyRes.headers.get("cache-control"), "no-store");
    const readyBody = await readyRes.json();
    assert.equal(readyBody.status, "not_ready");

    // 4. DB-dependent route returns 503 cleanly when DB is disconnected
    const dbRouteRes = await fetch(`${baseUrl}/api/jobs/all`);
    assert.equal(dbRouteRes.status, 503);

    // 5. CORS preflight caching (maxAge = 86400) for allowed origin
    const corsRes = await fetch(`${baseUrl}/api/health`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://allowed.example.com",
        "Access-Control-Request-Method": "GET",
      },
    });
    assert.equal(corsRes.status, 204);
    assert.equal(corsRes.headers.get("access-control-allow-origin"), "https://allowed.example.com");
    assert.equal(corsRes.headers.get("access-control-max-age"), "86400");

    // 6. Disallowed CORS origin returns 403
    const badCorsRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: "https://evil.example.com" },
    });
    assert.equal(badCorsRes.status, 403);

    // 7. Malformed JSON returns 400 JSON error
    const badJsonRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = await badJsonRes.json();
    assert.equal(badJsonBody.message, "Invalid JSON request body.");

    // 8. 404 handler & gzip compression on >1KB response
    const longPath = `/api/${"z".repeat(1200)}`;
    const gzipCheck = await new Promise((resolve, reject) => {
      const req = http.request(
        `${baseUrl}${longPath}`,
        { headers: { "Accept-Encoding": "gzip" } },
        (res) => {
          res.resume();
          resolve({ status: res.statusCode, encoding: res.headers["content-encoding"] });
        }
      );
      req.on("error", reject);
      req.end();
    });
    assert.equal(gzipCheck.status, 404);
    assert.equal(gzipCheck.encoding, "gzip");
  } finally {
    await closeTestServer(server);
    if (origClientUrl !== undefined) process.env.CLIENT_URL = origClientUrl;
    else delete process.env.CLIENT_URL;
  }
});
