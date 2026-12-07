const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");

const User = require("../models/User.js");
const JobApplication = require("../models/JobApplication.js");
const ResumeAnalysis = require("../models/ResumeAnalysis.js");
const authMiddleware = require("../middleware/authMiddleware.js");
const authController = require("../controllers/authController.js");
const jobController = require("../controllers/jobController.js");
const statsController = require("../controllers/statsController.js");
const aiController = require("../controllers/aiController.js");
const analyzeResume = require("../services/ai/index.js");
const seedModule = require("../utils/seedDemoData.js");

function createMockRes() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: undefined,
    set(key, val) {
      headers[key.toLowerCase()] = val;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test("Phase 2: Mongoose schemas define expected compound indexes without duplicates", () => {
  const jobIndexes = JobApplication.schema.indexes().map(([spec]) => spec);
  assert.ok(
    jobIndexes.some((idx) => idx.userId === 1 && idx.createdAt === -1),
    "Expected { userId: 1, createdAt: -1 } index on JobApplication"
  );
  assert.ok(
    jobIndexes.some((idx) => idx.userId === 1 && idx.status === 1),
    "Expected { userId: 1, status: 1 } index on JobApplication"
  );

  const resumeIndexes = ResumeAnalysis.schema.indexes().map(([spec]) => spec);
  assert.ok(
    resumeIndexes.some((idx) => idx.userId === 1 && idx.atsScore === -1 && idx.createdAt === -1),
    "Expected { userId: 1, atsScore: -1, createdAt: -1 } index on ResumeAnalysis"
  );

  // User schema should not define duplicate email indexes
  assert.equal(User.schema.path("email").options.unique, true);
  assert.equal(User.schema.path("email").options.index, undefined);
});

test("Phase 3: authMiddleware rejects invalid tokens and sets req.user on valid ObjectId JWT", () => {
  const origSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "unit-test-secret";

  try {
    // Missing header
    const res1 = createMockRes();
    let nextCalled = false;
    authMiddleware({ headers: {} }, res1, () => {
      nextCalled = true;
    });
    assert.equal(res1.statusCode, 401);
    assert.equal(nextCalled, false);

    // Non-ObjectId userId inside valid JWT
    const badIdToken = jwt.sign({ userId: "not-an-object-id" }, process.env.JWT_SECRET);
    const res2 = createMockRes();
    authMiddleware({ headers: { authorization: `Bearer ${badIdToken}` } }, res2, () => {
      nextCalled = true;
    });
    assert.equal(res2.statusCode, 401);
    assert.equal(nextCalled, false);

    // Valid ObjectId userId
    const validId = new mongoose.Types.ObjectId().toString();
    const goodToken = jwt.sign({ userId: validId }, process.env.JWT_SECRET);
    const req3 = { headers: { authorization: `Bearer ${goodToken}` } };
    const res3 = createMockRes();
    authMiddleware(req3, res3, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(req3.user, validId);
  } finally {
    if (origSecret !== undefined) process.env.JWT_SECRET = origSecret;
    else delete process.env.JWT_SECRET;
  }
});

test("Phase 3: authController.register validates input, handles duplicate key 11000, and omits password", async () => {
  const origSecret = process.env.JWT_SECRET;
  const origCreate = User.create;
  process.env.JWT_SECRET = "unit-test-secret";

  try {
    // Invalid email
    const resInvalid = createMockRes();
    await authController.register(
      { body: { name: "Jane", email: "bad-email", password: "password123" } },
      resInvalid
    );
    assert.equal(resInvalid.statusCode, 400);

    // Short password
    const resShort = createMockRes();
    await authController.register(
      { body: { name: "Jane", email: "jane@example.com", password: "123" } },
      resShort
    );
    assert.equal(resShort.statusCode, 400);

    // Duplicate email (Mongo 11000)
    User.create = async () => {
      const err = new Error("E11000 duplicate key");
      err.code = 11000;
      throw err;
    };
    const resDup = createMockRes();
    await authController.register(
      { body: { name: "Jane", email: "JANE@Example.com ", password: "password123" } },
      resDup
    );
    assert.equal(resDup.statusCode, 400);
    assert.equal(resDup.body.message, "User already exists");

    // Successful creation normalizes email and hides password
    let createdDoc = null;
    const fakeId = new mongoose.Types.ObjectId();
    User.create = async (doc) => {
      createdDoc = doc;
      return { _id: fakeId, name: doc.name, email: doc.email, password: doc.password };
    };
    const resOk = createMockRes();
    await authController.register(
      { body: { name: " Jane Doe ", email: " JANE@Example.com ", password: "password123" } },
      resOk
    );
    assert.equal(resOk.statusCode, 201);
    assert.equal(createdDoc.email, "jane@example.com");
    assert.equal(createdDoc.name, "Jane Doe");
    assert.equal("password" in resOk.body.user, false);
    assert.ok(resOk.body.token);
  } finally {
    User.create = origCreate;
    if (origSecret !== undefined) process.env.JWT_SECRET = origSecret;
    else delete process.env.JWT_SECRET;
  }
});

test("Phase 3: authController.login uses select().lean() and verifies password", async () => {
  const origSecret = process.env.JWT_SECRET;
  const origFindOne = User.findOne;
  process.env.JWT_SECRET = "unit-test-secret";

  try {
    const hash = await bcrypt.hash("secret123", 8);
    const fakeId = new mongoose.Types.ObjectId();
    let selectedFields = null;
    let usedLean = false;

    User.findOne = (filter) => {
      assert.equal(filter.email, "alex@example.com");
      return {
        select(fields) {
          selectedFields = fields;
          return this;
        },
        async lean() {
          usedLean = true;
          return {
            _id: fakeId,
            name: "Alex",
            email: "alex@example.com",
            password: hash,
            isDemo: false,
          };
        },
      };
    };

    const resOk = createMockRes();
    await authController.login(
      { body: { email: " Alex@Example.com ", password: "secret123" } },
      resOk
    );
    assert.equal(resOk.statusCode, 200);
    assert.equal(usedLean, true);
    assert.ok(selectedFields.includes("password"));
    assert.equal("password" in resOk.body.user, false);
    assert.ok(resOk.body.token);

    const resWrong = createMockRes();
    await authController.login(
      { body: { email: "alex@example.com", password: "wrong" } },
      resWrong
    );
    assert.equal(resWrong.statusCode, 400);
    assert.equal(resWrong.body.message, "Invalid credentials");
  } finally {
    User.findOne = origFindOne;
    if (origSecret !== undefined) process.env.JWT_SECRET = origSecret;
    else delete process.env.JWT_SECRET;
  }
});

test("Phase 2 & 3: jobController validates URLs, prevents IDOR, supports pagination, and aggregates dashboard", async () => {
  const origCreate = JobApplication.create;
  const origFind = JobApplication.find;
  const origCount = JobApplication.countDocuments;
  const origUpdate = JobApplication.findOneAndUpdate;
  const origDelete = JobApplication.findOneAndDelete;
  const origAggregate = JobApplication.aggregate;

  const userId = new mongoose.Types.ObjectId().toString();
  const jobId = new mongoose.Types.ObjectId().toString();

  try {
    // Reject javascript: XSS link
    const resXss = createMockRes();
    await jobController.addJob(
      { user: userId, body: { companyName: "Acme", role: "Dev", jobLink: "javascript:alert(1)" } },
      resXss
    );
    assert.equal(resXss.statusCode, 400);

    // Reject invalid status
    const resBadStatus = createMockRes();
    await jobController.addJob(
      { user: userId, body: { companyName: "Acme", role: "Dev", status: "Hired" } },
      resBadStatus
    );
    assert.equal(resBadStatus.statusCode, 400);

    // Valid addJob
    JobApplication.create = async (doc) => ({ _id: jobId, ...doc });
    const resAdd = createMockRes();
    await jobController.addJob(
      {
        user: userId,
        body: { companyName: "Acme", role: "Dev", jobLink: "https://acme.com/jobs/1" },
      },
      resAdd
    );
    assert.equal(resAdd.statusCode, 201);
    assert.equal(resAdd.body.job.userId, userId);

    // updateJob: invalid ObjectId -> 400
    const resBadId = createMockRes();
    await jobController.updateJob({ user: userId, params: { id: "bad-id" }, body: { status: "Offered" } }, resBadId);
    assert.equal(resBadId.statusCode, 400);

    // updateJob: scopes by userId (IDOR guard), allowlists fields, and sets runValidators
    let capturedFilter = null;
    let capturedUpdate = null;
    let capturedOptions = null;
    JobApplication.findOneAndUpdate = (filter, update, options) => {
      capturedFilter = filter;
      capturedUpdate = update;
      capturedOptions = options;
      return {
        select() {
          return this;
        },
        async lean() {
          return null; // Simulate job belonging to a different user
        },
      };
    };
    const resIdor = createMockRes();
    await jobController.updateJob(
      {
        user: userId,
        params: { id: jobId },
        body: { status: "Offered", userId: "attacker-override" },
      },
      resIdor
    );
    assert.equal(resIdor.statusCode, 404);
    assert.equal(capturedFilter._id, jobId);
    assert.equal(capturedFilter.userId, userId);
    assert.equal(capturedUpdate.$set.userId, undefined);
    assert.equal(capturedUpdate.$set.status, "Offered");
    assert.equal(capturedOptions.runValidators, true);

    // deleteJob: scopes by userId
    let deletedFilter = null;
    JobApplication.findOneAndDelete = (filter) => {
      deletedFilter = filter;
      return {
        async lean() {
          return { _id: jobId };
        },
      };
    };
    const resDel = createMockRes();
    await jobController.deleteJob({ user: userId, params: { id: jobId } }, resDel);
    assert.equal(resDel.statusCode, 200);
    assert.deepEqual(deletedFilter, { _id: jobId, userId });

    // getJobs: returns array with .lean(), supports optional pagination + X-Total-Count
    JobApplication.find = () => ({
      select() { return this; },
      sort() { return this; },
      lean() { return this; },
      skip() { return this; },
      async limit(n) {
        return [{ _id: jobId, companyName: "Acme", limitUsed: n }];
      },
    });
    JobApplication.countDocuments = async () => 12;
    const resPaged = createMockRes();
    await jobController.getJobs({ user: userId, query: { page: "2", limit: "5" } }, resPaged);
    assert.equal(resPaged.statusCode, 200);
    assert.equal(resPaged.headers["x-total-count"], "12");
    assert.ok(Array.isArray(resPaged.body));
    assert.equal(resPaged.body[0].limitUsed, 5);

    // getDashboardStats: uses aggregation pipeline
    JobApplication.aggregate = async () => [{ total: 4, interviews: 2, offers: 1, rejected: 1 }];
    const resDash = createMockRes();
    await jobController.getDashboardStats({ user: userId }, resDash);
    assert.equal(resDash.statusCode, 200);
    assert.deepEqual(resDash.body, { total: 4, interviews: 2, offers: 1, rejected: 1 });
  } finally {
    JobApplication.create = origCreate;
    JobApplication.find = origFind;
    JobApplication.countDocuments = origCount;
    JobApplication.findOneAndUpdate = origUpdate;
    JobApplication.findOneAndDelete = origDelete;
    JobApplication.aggregate = origAggregate;
  }
});

test("Phase 2: statsController runs summary & match-scores aggregations in parallel", async () => {
  const origJobAgg = JobApplication.aggregate;
  const origResumeAgg = ResumeAnalysis.aggregate;
  const userId = new mongoose.Types.ObjectId().toString();

  try {
    JobApplication.aggregate = async () => [{ total: 5, interviews: 2, offers: 1, rejected: 1, avgJobScore: null }];
    ResumeAnalysis.aggregate = async () => [{ avgScore: 78.44 }];

    const resSummary = createMockRes();
    await statsController.getSummaryStats({ user: userId }, resSummary);
    assert.equal(resSummary.statusCode, 200);
    assert.deepEqual(resSummary.body, {
      total: 5,
      interviews: 2,
      offers: 1,
      rejected: 1,
      averageMatchScore: 78.4,
    });
  } finally {
    JobApplication.aggregate = origJobAgg;
    ResumeAnalysis.aggregate = origResumeAgg;
  }
});

test("Phase 4: AI heuristic fallback and aiController input validation work safely", async () => {
  const origOpenRouterKey = process.env.OPENROUTER_API_KEY;
  const origOpenAiKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  delete process.env.OPENAI_API_KEY;

  try {
    const result = await analyzeResume(
      "React Node.js Express MongoDB developer with REST API experience.",
      "Looking for React, Node.js, MongoDB, and Docker developer."
    );
    assert.equal(result.analysisSource, "heuristic");
    assert.ok(result.atsScore >= 0 && result.atsScore <= 100);
    assert.ok(Array.isArray(result.missingSkills));

    const resEmptyJd = createMockRes();
    await aiController.analyzeResume({ user: "u1", body: { resumeText: "React", jobDescription: "  " } }, resEmptyJd);
    assert.equal(resEmptyJd.statusCode, 400);

    const resEmptyPdf = createMockRes();
    await aiController.analyzeResume(
      { user: "u1", body: { jobDescription: "React developer" }, file: { buffer: Buffer.alloc(0) } },
      resEmptyPdf
    );
    assert.equal(resEmptyPdf.statusCode, 400);
  } finally {
    if (origOpenRouterKey !== undefined) process.env.OPENROUTER_API_KEY = origOpenRouterKey;
    if (origOpenAiKey !== undefined) process.env.OPENAI_API_KEY = origOpenAiKey;
  }
});

test("Phase 6: Recruiter demo seeding is idempotent and demoLogin respects ENABLE_DEMO_LOGIN", async () => {
  const origSecret = process.env.JWT_SECRET;
  const origDemoFlag = process.env.ENABLE_DEMO_LOGIN;
  const origFindOne = User.findOne;
  const origJobCount = JobApplication.countDocuments;
  const origResumeCount = ResumeAnalysis.countDocuments;
  const origJobInsert = JobApplication.insertMany;
  const origResumeInsert = ResumeAnalysis.insertMany;

  process.env.JWT_SECRET = "unit-test-secret";

  try {
    // Disabled flag returns 403
    process.env.ENABLE_DEMO_LOGIN = "false";
    const resDisabled = createMockRes();
    await authController.demoLogin({}, resDisabled);
    assert.equal(resDisabled.statusCode, 403);

    // Enabled flag seeds only when counts are 0, then does not insert duplicates on 2nd call
    process.env.ENABLE_DEMO_LOGIN = "true";
    const demoId = new mongoose.Types.ObjectId();
    let jobsInserted = 0;
    let analysesInserted = 0;

    User.findOne = () => ({
      select() { return this; },
      async lean() {
        return { _id: demoId, name: "Alex Rivera (Demo)", email: "demo@jobtracker.ai", isDemo: true };
      },
    });
    JobApplication.countDocuments = async () => jobsInserted;
    ResumeAnalysis.countDocuments = async () => analysesInserted;
    JobApplication.insertMany = async (docs) => {
      jobsInserted += docs.length;
      return docs;
    };
    ResumeAnalysis.insertMany = async (docs) => {
      analysesInserted += docs.length;
      return docs;
    };

    const resFirst = createMockRes();
    await authController.demoLogin({}, resFirst);
    assert.equal(resFirst.statusCode, 200);
    assert.equal(resFirst.body.user.isDemo, true);
    assert.equal(jobsInserted, 10);
    assert.equal(analysesInserted, 3);

    // Second invocation must be idempotent (no additional inserts)
    const resSecond = createMockRes();
    await authController.demoLogin({}, resSecond);
    assert.equal(resSecond.statusCode, 200);
    assert.equal(jobsInserted, 10);
    assert.equal(analysesInserted, 3);

    const sampleStatuses = new Set(seedModule.buildSampleJobs(demoId).map((j) => j.status));
    assert.deepEqual(sampleStatuses, new Set(["Applied", "Interviewing", "Offered", "Rejected"]));
  } finally {
    if (origSecret !== undefined) process.env.JWT_SECRET = origSecret;
    else delete process.env.JWT_SECRET;
    if (origDemoFlag !== undefined) process.env.ENABLE_DEMO_LOGIN = origDemoFlag;
    else delete process.env.ENABLE_DEMO_LOGIN;
    User.findOne = origFindOne;
    JobApplication.countDocuments = origJobCount;
    ResumeAnalysis.countDocuments = origResumeCount;
    JobApplication.insertMany = origJobInsert;
    ResumeAnalysis.insertMany = origResumeInsert;
  }
});
