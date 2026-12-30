const QuizAttempt = require("../models/QuizAttempt");
const FlashcardProgress = require("../models/FlashcardProgress");
const Session = require("../models/Session");
const Subject = require("../models/Subject");
const { MAX_INPUT_CHARS, AIError } = require("../utils/aiService");
const { _validators: validators } = require("./aiController");
const { listing, VALID_SESSION_TYPES } = require("../utils/sessionListing");
const {
    fields, identifier, invalid, required, parsePagination, pageInfo, transaction,
    DEFAULT_PAGE, DEFAULT_LIMIT, MAX_LIMIT, MAX_TIME_MS,
} = require("../utils/library");

function manualOutput(type, output) {
    if (type !== "quiz" && type !== "flashcards") {
        if (typeof output !== "string" || !output.trim()) invalid("A text output is required.");
        return output;
    }
    if (!Array.isArray(output) || !output.length || output.length > validators.MAX_ITEM_COUNT) {
        invalid("Expected 1-15 questions.", "INVALID_OUTPUT");
    }
    for (const item of output) {
        fields(item, type === "quiz" ? ["question", "options", "answer", "explanation"] : ["question", "answer"]);
        if (Object.hasOwn(item, "explanation") && (typeof item.explanation !== "string" || !item.explanation.trim())) {
            invalid("Invalid explanation.", "INVALID_OUTPUT");
        }
    }
    // Reuse the generation validators, allowing older quizzes without explanations.
    const parse = type === "quiz" ? validators.parseAndValidateQuiz : validators.parseAndValidateFlashcards;
    try {
        return parse(JSON.stringify(output));
    } catch (err) {
        if (err instanceof AIError) invalid("Invalid questions or answers.", "INVALID_OUTPUT");
        throw err;
    }
}

function validateCreateSessionInput(body) {
    if (!body || typeof body !== "object") {
        return { error: "type, inputText and output are required.", code: "INVALID_INPUT" };
    }

    fields(body, ["type", "inputText", "output"]);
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

    return { type, inputText: cleanInputText, output: manualOutput(type, output) };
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
            source: "manual",
            schemaVersion: 1,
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

exports.getSessions = async (req, res) => {
    const { filter, options, pipeline, settings } = listing(req.userId, req.query);
    const [sessions, total] = await Promise.all([
        Session.aggregate(pipeline).option(settings),
        Session.countDocuments(filter).maxTimeMS(MAX_TIME_MS),
    ]);
    res.json({ sessions, pagination: pageInfo(options, total) });
};

function owned(req) {
    return { _id: identifier(req.params.id, "session"), user: req.userId };
}

exports.getSessionById = async (req, res) => {
    const session = await Session.findOne(owned(req)).maxTimeMS(MAX_TIME_MS);
    res.json({ session: required(session, "Session") });
};

exports.updateSession = async (req, res) => {
    const filter = owned(req);
    fields(req.body, ["title", "bookmarked", "subject"]);
    const { title, bookmarked, subject } = req.body;
    const update = {};
    if (title !== undefined) {
        if (typeof title !== "string" || !title.trim() || title.trim().length > 150) invalid("Invalid title.");
        update.title = title.trim();
    }
    if (bookmarked !== undefined) {
        if (typeof bookmarked !== "boolean") invalid("Invalid bookmark.");
        update.bookmarked = bookmarked;
    }
    if (subject !== undefined) update.subject = subject === null ? null : identifier(subject, "subject");

    async function apply(session) {
        if (update.subject) {
            // A snapshot read alone would permit concurrent deletion. Force a write conflict.
            const lock = await Subject.updateOne({ _id: update.subject, user: req.userId },
                { $inc: { assignmentRevision: 1 } }, { session, timestamps: false, maxTimeMS: MAX_TIME_MS });
            required(lock.matchedCount, "Subject");
        }
        const result = await Session.findOneAndUpdate(filter, { $set: update },
            { session, returnDocument: "after", runValidators: true, maxTimeMS: MAX_TIME_MS });
        return required(result, "Session");
    }
    const session = update.subject ? await transaction(apply) : await apply();
    res.json({ message: "Session updated successfully", session });
};

exports.deleteSession = async (req, res) => {
    fields(req.query, [], false);
    if (req.body !== undefined) fields(req.body, [], false);
    const key = owned(req);
    const { type } = required(await Session.findOne(key).select("type").maxTimeMS(MAX_TIME_MS), "Session");
    const dependent = type === "quiz" ? QuizAttempt : type === "flashcards" ? FlashcardProgress : null;

    async function remove(session) {
        // Parent first: racing child writes must conflict here or see a missing session.
        const options = { session, maxTimeMS: MAX_TIME_MS };
        const row = required(await Session.findOneAndDelete({ ...key, type }, options), "Session");
        if (dependent) await dependent.deleteMany({ user: key.user, session: key._id }, options);
        return row;
    }
    const deleted = dependent ? await transaction(remove) : await remove();
    res.json({ message: "Session deleted successfully", deletedId: deleted._id });
};

exports._helpers = {
    VALID_SESSION_TYPES,
    DEFAULT_PAGE,
    DEFAULT_LIMIT,
    MAX_LIMIT,
    parsePagination,
    validateCreateSessionInput,
};
