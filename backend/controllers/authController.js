const User = require("../models/User.js");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { ensureDemoUserAndData } = require("../utils/seedDemoData.js");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signAuthToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function getBcryptRounds() {
  const saltRounds = Number.parseInt(process.env.BCRYPT_SALT_ROUNDS || "10", 10);
  return Number.isFinite(saltRounds) ? Math.min(14, Math.max(8, saltRounds)) : 10;
}

exports.register = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    const trimmedName = typeof name === "string" ? name.trim() : "";
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const rawPassword = typeof password === "string" ? password : "";

    if (!trimmedName || !normalizedEmail || !rawPassword) {
      return res.status(400).json({ message: "Name, email, and password are required" });
    }
    if (!EMAIL_RE.test(normalizedEmail)) {
      return res.status(400).json({ message: "Please provide a valid email address" });
    }
    if (rawPassword.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    const hashedPassword = await bcrypt.hash(rawPassword, getBcryptRounds());

    let user;
    try {
      user = await User.create({
        name: trimmedName.slice(0, 80),
        email: normalizedEmail,
        password: hashedPassword,
      });
    } catch (createError) {
      if (createError?.code === 11000) {
        return res.status(400).json({ message: "User already exists" });
      }
      throw createError;
    }

    const token = signAuthToken(user._id);
    return res.status(201).json({
      message: "User registered successfully",
      token,
      user: { id: user._id, name: user.name, email: user.email },
    });
  } catch (error) {
    console.error("Register error:", error.message);
    return res.status(500).json({
      message: "Error registering user",
      ...(process.env.NODE_ENV === "production" ? {} : { error: error.message }),
    });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const rawPassword = typeof password === "string" ? password : "";

    if (!normalizedEmail || !rawPassword) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email: normalizedEmail })
      .select("_id name email password isDemo")
      .lean();
    if (!user) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(rawPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    const token = signAuthToken(user._id);
    return res.json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        ...(user.isDemo ? { isDemo: true } : {}),
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(500).json({
      message: "Error logging in",
      ...(process.env.NODE_ENV === "production" ? {} : { error: error.message }),
    });
  }
};

exports.demoLogin = async (_req, res) => {
  try {
    if (process.env.ENABLE_DEMO_LOGIN === "false") {
      return res.status(403).json({ message: "Demo login is disabled" });
    }

    const demoUser = await ensureDemoUserAndData();
    const token = signAuthToken(demoUser._id);

    return res.json({
      message: "Demo login successful",
      token,
      user: {
        id: demoUser._id,
        name: demoUser.name,
        email: demoUser.email,
        isDemo: true,
      },
    });
  } catch (error) {
    console.error("Demo login error:", error.message);
    return res.status(500).json({
      message: "Error starting demo session",
      ...(process.env.NODE_ENV === "production" ? {} : { error: error.message }),
    });
  }
};
