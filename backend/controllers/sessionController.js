const mongoose = require("mongoose");
const Session = require("../models/Session");
const { MAX_INPUT_CHARS } = require("../utils/aiService");

const VALID_SESSION_TYPES = new Set(["summary", "flashcards", "quiz", "notes", "ask"]);
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

function parsePagination(query = {}) {
    let page = DEFAULT_PAGE;
    let limit = DEFAULT_LIMIT;

    if (query.page !== undefined) {
        const parsedPage = Number(query.page);
        if (!Number.isInteger(parsedPage) || parsedPage < 1) {
            return { error: "Query parameter 'page' must be a positive integer.", code: "INVALID_PAGINATION" };
        }
        page = parsedPage;
    }

    if (query.limit !== undefined) {
        const parsedLimit = Number(query.limit);
        if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
            return { error: "Query parameter 'limit' must be a positive integer.", code: "INVALID_PAGINATION" };
        }
        limit = Math.min(parsedLimit, MAX_LIMIT);
    }

    return { page, limit, skip: (page - 1) * limit };
}

function validateCreateSessionInput(body) {
    if (!body || typeof body !== "object") {
        return { error: "type, inputText and output are required.", code: "INVALID_INPUT" };
    }

    const { type, inputText, output } = body;

    if (typeof type !== "string" || !VALID_SESSION_TYPES.has(type)) {
        return {
            error: "Session type must be one of: summary, flashcards, quiz, notes, ask.",
            code: "INVALID_SESSION_TYPE",
        };
    }

    if (typeof inputText !== "string" || !inputText.trim()) {
        return { error: "inputText must be a non-empty string.", code: "INVALID_INPUT" };
    }

    const cleanInputText = inputText.trim();
    if (cleanInputText.length > MAX_INPUT_CHARS) {
        return {
            error: `inputText is too long (${cleanInputText.length} characters). Maximum allowed length is ${MAX_INPUT_CHARS} characters.`,
            code: "INPUT_TOO_LONG",
        };
    }

    if (output === undefined || output === null || (typeof output === "string" && !output.trim())) {
        return { error: "output is required.", code: "INVALID_INPUT" };
    }

    return { type, inputText: cleanInputText, output };
}

// Create a new session
exports.createSession = async (req, res, next) => {
    try {
        const validation = validateCreateSessionInput(req.body);
        if (validation.error) {
            return res.status(400).json({
                error: validation.error,
                code: validation.code,
            });
        }

        const session = await Session.create({
            user: req.userId,
            type: validation.type,
            inputText: validation.inputText,
            output: validation.output,
        });

        return res.status(201).json({
            message: "Session saved successfully",
            session,
        });
    } catch (err) {
        return next(err);
    }
};

// Get paginated sessions of logged-in user (newest first)
exports.getSessions = async (req, res, next) => {
    try {
        const pagination = parsePagination(req.query);
        if (pagination.error) {
            return res.status(400).json({
                error: pagination.error,
                code: pagination.code,
            });
        }

        const filter = { user: req.userId };

        // Optional filter by session type (?type=summary|flashcards|quiz|notes|ask)
        if (req.query.type !== undefined) {
            if (typeof req.query.type !== "string" || !VALID_SESSION_TYPES.has(req.query.type)) {
                return res.status(400).json({
                    error: "Query parameter 'type' must be one of: summary, flashcards, quiz, notes, ask.",
                    code: "INVALID_SESSION_TYPE",
                });
            }
            filter.type = req.query.type;
        }

        const [sessions, total] = await Promise.all([
            Session.find(filter)
                .sort({ createdAt: -1 })
                .skip(pagination.skip)
                .limit(pagination.limit),
            Session.countDocuments(filter),
        ]);

        const totalPages = Math.ceil(total / pagination.limit);

        return res.json({
            sessions,
            pagination: {
                page: pagination.page,
                limit: pagination.limit,
                total,
                totalPages,
                hasMore: pagination.page < totalPages,
            },
        });
    } catch (err) {
        return next(err);
    }
};

// Get one session by ID (owner-scoped)
exports.getSessionById = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                error: "Invalid session ID format.",
                code: "INVALID_SESSION_ID",
            });
        }

        const session = await Session.findOne({
            _id: id,
            user: req.userId,
        });

        if (!session) {
            return res.status(404).json({
                error: "Session not found.",
                code: "SESSION_NOT_FOUND",
            });
        }

        return res.json({ session });
    } catch (err) {
        return next(err);
    }
};

// Delete one session by ID (owner-scoped)
exports.deleteSession = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                error: "Invalid session ID format.",
                code: "INVALID_SESSION_ID",
            });
        }

        const deleted = await Session.findOneAndDelete({
            _id: id,
            user: req.userId,
        });

        if (!deleted) {
            return res.status(404).json({
                error: "Session not found.",
                code: "SESSION_NOT_FOUND",
            });
        }

        return res.json({
            message: "Session deleted successfully",
            deletedId: deleted._id,
        });
    } catch (err) {
        return next(err);
    }
};

exports._helpers = {
    VALID_SESSION_TYPES,
    DEFAULT_PAGE,
    DEFAULT_LIMIT,
    MAX_LIMIT,
    parsePagination,
    validateCreateSessionInput,
};
