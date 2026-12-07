const crypto = require("node:crypto");
const bcrypt = require("bcrypt");
const User = require("../models/User.js");
const JobApplication = require("../models/JobApplication.js");
const ResumeAnalysis = require("../models/ResumeAnalysis.js");

function getDemoEmail() {
  return (process.env.DEMO_USER_EMAIL || "demo@jobtracker.ai").trim().toLowerCase();
}

function weeksAgo(weeks, extraDays = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - weeks * 7 - extraDays);
  return d;
}

function buildSampleJobs(userId) {
  return [
    {
      userId,
      companyName: "Stripe",
      role: "Full-Stack Software Engineer",
      jobLink: "https://stripe.com/jobs",
      status: "Interviewing",
      notes: "Completed technical screen; system design round scheduled next week.",
      createdAt: weeksAgo(0, 2),
      updatedAt: weeksAgo(0, 1),
    },
    {
      userId,
      companyName: "Vercel",
      role: "Frontend Engineer (React / Next.js)",
      jobLink: "https://vercel.com/careers",
      status: "Offered",
      notes: "Final panel went well — reviewing compensation details.",
      createdAt: weeksAgo(1, 3),
      updatedAt: weeksAgo(0, 3),
    },
    {
      userId,
      companyName: "Linear",
      role: "Product Engineer",
      jobLink: "https://linear.app/careers",
      status: "Interviewing",
      notes: "Take-home UI performance challenge submitted.",
      createdAt: weeksAgo(2, 1),
      updatedAt: weeksAgo(1, 2),
    },
    {
      userId,
      companyName: "Atlassian",
      role: "Software Engineer II (MERN)",
      jobLink: "https://www.atlassian.com/company/careers",
      status: "Applied",
      notes: "Referred by alumni; tailored resume for React + Node microservices.",
      createdAt: weeksAgo(2, 5),
      updatedAt: weeksAgo(2, 5),
    },
    {
      userId,
      companyName: "Datadog",
      role: "Backend Engineer - Node.js",
      jobLink: "https://careers.datadoghq.com",
      status: "Applied",
      notes: "Highlighted MongoDB aggregation and API optimization work.",
      createdAt: weeksAgo(3, 2),
      updatedAt: weeksAgo(3, 2),
    },
    {
      userId,
      companyName: "Notion",
      role: "Full-Stack Engineer, Growth",
      jobLink: "https://www.notion.so/careers",
      status: "Rejected",
      notes: "Strong portfolio feedback; role filled internally.",
      createdAt: weeksAgo(4, 4),
      updatedAt: weeksAgo(3, 1),
    },
    {
      userId,
      companyName: "Shopify",
      role: "Web Performance Engineer",
      jobLink: "https://www.shopify.com/careers",
      status: "Interviewing",
      notes: "Discussed bundle splitting, caching, and Core Web Vitals.",
      createdAt: weeksAgo(5, 1),
      updatedAt: weeksAgo(2, 0),
    },
    {
      userId,
      companyName: "Postman",
      role: "API Platform Engineer",
      jobLink: "https://www.postman.com/company/careers/",
      status: "Applied",
      notes: "Applied via careers portal with REST API case study.",
      createdAt: weeksAgo(6, 3),
      updatedAt: weeksAgo(6, 3),
    },
    {
      userId,
      companyName: "Cloudflare",
      role: "Systems & Developer Tools Engineer",
      jobLink: "https://www.cloudflare.com/careers/",
      status: "Rejected",
      notes: "Reached hiring manager screen; need deeper edge runtime experience.",
      createdAt: weeksAgo(8, 2),
      updatedAt: weeksAgo(6, 0),
    },
    {
      userId,
      companyName: "MongoDB",
      role: "Developer Relations / Solutions Engineer",
      jobLink: "https://www.mongodb.com/careers",
      status: "Applied",
      notes: "Highlighted aggregation pipelines and compound indexing benchmarks.",
      createdAt: weeksAgo(9, 4),
      updatedAt: weeksAgo(9, 4),
    },
  ];
}

function buildSampleAnalyses(userId) {
  return [
    {
      userId,
      resumeText: "Full-stack MERN developer experienced in React, Node.js, Express, MongoDB, JWT, and Tailwind CSS.",
      jobDescription: "Senior Frontend / Full-Stack Engineer — React, TypeScript, REST APIs, Node.js, Performance",
      atsScore: 86,
      missingSkills: ["TypeScript", "GraphQL"],
      skillsToAdd: ["TypeScript", "GraphQL"],
      summary: "Strong alignment across React, Node.js, REST API architecture, and production deployment.",
      keyChanges: "Quantify API latency improvements and add TypeScript migration examples.",
      suggestions: "Highlight MongoDB indexing and React memoization metrics in your top two bullets.",
      createdAt: weeksAgo(1, 1),
      updatedAt: weeksAgo(1, 1),
    },
    {
      userId,
      resumeText: "Built REST APIs with Express, Mongoose aggregation pipelines, bcrypt/JWT authentication, and Vite.",
      jobDescription: "Backend Node.js Engineer — Express, MongoDB, Redis, Docker, CI/CD",
      atsScore: 74,
      missingSkills: ["Redis", "Docker", "CI/CD"],
      skillsToAdd: ["Redis", "Docker", "GitHub Actions"],
      summary: "Solid Node.js and MongoDB backend foundation; containerization and caching tools are the main gaps.",
      keyChanges: "Add Docker Compose setup and automated test pipeline details to project bullets.",
      suggestions: "Emphasize connection pooling, compression, and database indexing gains.",
      createdAt: weeksAgo(3, 0),
      updatedAt: weeksAgo(3, 0),
    },
    {
      userId,
      resumeText: "Full-stack engineer with React, Tailwind CSS, Express, MongoDB Atlas, Render, and Vercel deployments.",
      jobDescription: "Cloud & Platform Engineer — AWS, Kubernetes, Terraform, Go, Monitoring",
      atsScore: 61,
      missingSkills: ["Kubernetes", "Terraform", "Go"],
      skillsToAdd: ["AWS", "Kubernetes", "Terraform"],
      summary: "Transferable cloud deployment experience on Render/Vercel, but missing infrastructure-as-code tooling.",
      keyChanges: "Lead with production deployment reliability, health/readiness probes, and monitoring.",
      suggestions: "Add a small Terraform or AWS ECS sample project to bridge cloud-native requirements.",
      createdAt: weeksAgo(5, 2),
      updatedAt: weeksAgo(5, 2),
    },
  ];
}

let inFlightSeedPromise = null;

async function ensureDemoUserAndData() {
  if (inFlightSeedPromise) {
    return inFlightSeedPromise;
  }

  inFlightSeedPromise = (async () => {
    const email = getDemoEmail();
    let demoUser = await User.findOne({ email }).select("_id name email isDemo").lean();

    if (!demoUser) {
      const randomPassword = process.env.DEMO_USER_PASSWORD || crypto.randomBytes(24).toString("hex");
      const hashedPassword = await bcrypt.hash(randomPassword, 10);

      try {
        const created = await User.create({
          name: "Alex Rivera (Demo)",
          email,
          password: hashedPassword,
          isDemo: true,
        });
        demoUser = {
          _id: created._id,
          name: created.name,
          email: created.email,
          isDemo: true,
        };
      } catch (err) {
        if (err?.code === 11000) {
          demoUser = await User.findOne({ email }).select("_id name email isDemo").lean();
        } else {
          throw err;
        }
      }
    }

    const [jobCount, analysisCount] = await Promise.all([
      JobApplication.countDocuments({ userId: demoUser._id }),
      ResumeAnalysis.countDocuments({ userId: demoUser._id }),
    ]);

    const seedTasks = [];
    if (jobCount === 0) {
      seedTasks.push(JobApplication.insertMany(buildSampleJobs(demoUser._id)));
    }
    if (analysisCount === 0) {
      seedTasks.push(ResumeAnalysis.insertMany(buildSampleAnalyses(demoUser._id)));
    }

    if (seedTasks.length > 0) {
      await Promise.all(seedTasks);
    }

    return demoUser;
  })();

  try {
    return await inFlightSeedPromise;
  } finally {
    inFlightSeedPromise = null;
  }
}

module.exports = {
  ensureDemoUserAndData,
  getDemoEmail,
  buildSampleJobs,
  buildSampleAnalyses,
};
