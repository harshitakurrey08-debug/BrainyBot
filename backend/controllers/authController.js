const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254;
const { loginAttempts, rejectLimited } = require("../middleware/rateLimiters");
const MIN_PASSWORD_LENGTH = 15;
const MAX_PASSWORD_LENGTH = 128;

function normalizeEmail(email) {
    return email.trim().toLowerCase();
}

function validName(name) {
    return typeof name === "string" && name.length >= MIN_NAME_LENGTH && name.length <= MAX_NAME_LENGTH;
}

function validateRegisterInput(body) {
    if (!body || typeof body !== "object") {
        return { error: "Please provide name, email and password.", code: "INVALID_INPUT" };
    }

    const { name, email, password } = body;

    if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string") {
        return { error: "Please provide valid name, email and password.", code: "INVALID_INPUT" };
    }

    const cleanName = name.trim();
    const cleanEmail = normalizeEmail(email);

    if (!cleanName || !cleanEmail || !password) {
        return { error: "Please provide name, email and password.", code: "INVALID_INPUT" };
    }

    if (!validName(cleanName)) {
        return {
            error: `Name must be between ${MIN_NAME_LENGTH} and ${MAX_NAME_LENGTH} characters.`,
            code: "INVALID_NAME",
        };
    }

    if (cleanEmail.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(cleanEmail)) {
        return { error: "Please provide a valid email address.", code: "INVALID_EMAIL" };
    }

    if (Array.from(password).length < MIN_PASSWORD_LENGTH || Buffer.byteLength(password, "utf8") > 72 || !password.isWellFormed()) {
        return {
            error: `Use at least ${MIN_PASSWORD_LENGTH} characters and at most 72 UTF-8 bytes.`,
            code: "INVALID_PASSWORD",
        };
    }

    return { cleanName, cleanEmail, password };
}

function validateLoginInput(body) {
    if (!body || typeof body !== "object") {
        return { error: "Please provide email and password.", code: "INVALID_INPUT" };
    }

    const { email, password } = body;

    if (typeof email !== "string" || typeof password !== "string") {
        return { error: "Please provide valid email and password.", code: "INVALID_INPUT" };
    }

    const cleanEmail = normalizeEmail(email);

    if (!cleanEmail || !password) {
        return { error: "Please provide email and password.", code: "INVALID_INPUT" };
    }

    if (cleanEmail.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(cleanEmail)) {
        return { error: "Please provide a valid email address.", code: "INVALID_EMAIL" };
    }

    if (password.length > MAX_PASSWORD_LENGTH) {
        return { error: "Invalid email or password.", code: "INVALID_CREDENTIALS" };
    }

    return { cleanEmail, password };
}

exports.register = async (req, res, next) => {
    try {
        const validation = validateRegisterInput(req.body);
        if (validation.error) {
            return res.status(400).json({
                error: validation.error,
                code: validation.code,
            });
        }

        const { cleanName, cleanEmail, password } = validation;

        const existingUser = await User.findOne({ email: cleanEmail }).select("_id");
        if (existingUser) {
            return res.status(409).json({
                error: "An account with this email already exists.",
                code: "EMAIL_EXISTS",
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            name: cleanName,
            email: cleanEmail,
            password: hashedPassword,
        });

        return res.status(201).json({
            message: "User registered successfully",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
            },
        });
    } catch (err) {
        if (err && err.code === 11000) {
            return res.status(409).json({
                error: "An account with this email already exists.",
                code: "EMAIL_EXISTS",
            });
        }
        return next(err);
    }
};

exports.login = async (req, res, next) => {
    let attempt;
    let failed = false;
    try {
        const validation = validateLoginInput(req.body);
        if (validation.error) {
            return res.status(400).json({
                error: validation.error,
                code: validation.code,
            });
        }

        const { cleanEmail, password } = validation;

        attempt = loginAttempts.reserve(cleanEmail);
        if (!attempt) return rejectLimited(res);

        const user = await User.findOne({ email: cleanEmail });
        if (!user) {
            failed = true;
            return res.status(401).json({
                error: "Invalid email or password.",
                code: "INVALID_CREDENTIALS",
            });
        }

        const isPasswordCorrect = await bcrypt.compare(password, user.password);
        if (!isPasswordCorrect) {
            failed = true;
            return res.status(401).json({
                error: "Invalid email or password.",
                code: "INVALID_CREDENTIALS",
            });
        }

        const secret = process.env.JWT_SECRET;
        if (!secret) {
            console.error("[Auth Controller] JWT_SECRET is not configured.");
            return res.status(500).json({
                error: "Authentication service is not configured.",
                code: "AUTH_CONFIG_ERROR",
            });
        }

        const token = jwt.sign(
            { userId: user._id.toString() },
            secret,
            { algorithm: "HS256", expiresIn: "7d" }
        );

        return res.json({
            message: "Login successful",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
            },
        });
    } catch (err) {
        return next(err);
    } finally {
        if (!failed) attempt?.refund();
    }
};

exports.getProfile = async (req, res, next) => {
    try {
        const user = await User.findById(req.userId).select("_id name email createdAt");
        if (!user) {
            return res.status(404).json({
                error: "User account not found.",
                code: "USER_NOT_FOUND",
            });
        }

        return res.json({
            message: "You are authenticated!",
            userId: req.userId,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                createdAt: user.createdAt,
            },
        });
    } catch (err) {
        return next(err);
    }
};

exports._validators = {
    validName,
    normalizeEmail,
    validateRegisterInput,
    validateLoginInput,
};
