const QuizAttempt = require("../models/QuizAttempt");
const Session = require("../models/Session");
const { fields, identifier, invalid, required, parsePagination, pageInfo, MAX_TIME_MS } = require("../utils/library");
const { material, lockMaterial, saveRecord } = require("../utils/studyRecords");
const { submission, replay, score } = require("../utils/quizScoring");

exports.submit = async (req, res) => {
    fields(req.query, [], false);
    const key = { user: req.userId, session: identifier(req.params.id, "session") };
    const input = submission(req.body);
    const { status, attempt } = await saveRecord(async session => {
        const options = { session, maxTimeMS: MAX_TIME_MS };
        const quiz = await material(key, "quiz", session);
        const existing = await QuizAttempt.findOne({ user: key.user, attemptId: input.attemptId }, null, options).lean();
        if (existing) return replay(existing, key, input);

        const parent = input.parentAttempt && required(await QuizAttempt.findOne(
            { ...key, _id: input.parentAttempt }, "outcomes", options).lean(), "Attempt");
        const result = score(quiz, input, parent);
        await lockMaterial(key, "quiz", session);
        const [created] = await QuizAttempt.create([{ ...key, ...result }], { session });
        return { status: 201, attempt: created };
    });
    res.status(status).json({ attempt });
};

// UTC calendar dates or complete UTC timestamps. The upper bound is exclusive.
function date(value) {
    if (typeof value !== "string" ||
        !/^\d{4}-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?Z)?$/.test(value)) {
        invalid("Expected a UTC date or timestamp.");
    }
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value.slice(0, 10)) {
        invalid("Invalid date.");
    }
    return parsed;
}

exports.list = async (req, res) => {
    const query = req.query;
    fields(query, ["page", "limit", "mode", "attemptKind", "from", "to"], false);
    const page = parsePagination(query);
    const filter = { user: req.userId };
    if (req.params.id !== undefined) {
        filter.session = identifier(req.params.id, "session");
        required(await Session.exists({ _id: filter.session, user: filter.user, type: "quiz" })
            .maxTimeMS(MAX_TIME_MS), "Session");
    }
    for (const key of ["mode", "attemptKind"]) {
        if (query[key] === undefined) continue;
        if (!QuizAttempt.schema.path(key).enumValues.includes(query[key])) invalid("Invalid attempt filter.");
        filter[key] = query[key];
    }
    if (query.from !== undefined || query.to !== undefined) {
        const range = {};
        if (query.from !== undefined) range.$gte = date(query.from);
        if (query.to !== undefined) range.$lt = date(query.to);
        if (range.$gte >= range.$lt) invalid("Invalid date range.");
        filter.completedAt = range;
    }
    const [attempts, total] = await Promise.all([
        QuizAttempt.find(filter).select("-outcomes -__v -user").sort({ completedAt: -1, _id: -1 })
            .skip(page.skip).limit(page.limit).maxTimeMS(MAX_TIME_MS).lean(),
        QuizAttempt.countDocuments(filter).maxTimeMS(MAX_TIME_MS),
    ]);
    res.json({ attempts, pagination: pageInfo(page, total) });
};

exports.detail = async (req, res) => {
    fields(req.query, [], false);
    const user = req.userId;
    const attempt = required(await QuizAttempt.findOne({ user, _id: identifier(req.params.id, "attempt") })
        .maxTimeMS(MAX_TIME_MS).lean(), "Attempt");
    const quiz = await material({ user, session: attempt.session }, "quiz");
    res.json({ attempt, quiz });
};
