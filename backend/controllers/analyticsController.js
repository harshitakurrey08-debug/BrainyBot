const Subject = require("../models/Subject");
const { fields, identifier, invalid, required, MAX_TIME_MS } = require("../utils/library");
const { VALID_SESSION_TYPES } = require("../utils/sessionListing");
const analytics = require("../utils/analytics");

const DAY = 86400000;
const percent = (n, total) => total ? Math.round(100 * n / total) : 0;
const emptyCounts = () => Object.fromEntries([...VALID_SESSION_TYPES].map(type => [type, 0]));

function performance(row = {}) {
    return {
        fullAttempts: row.full ?? 0, targetedRetries: row.targeted ?? 0,
        averageScore: Math.round(row.score ?? 0), averageAccuracy: Math.round(row.accuracy ?? 0),
    };
}

function current(totals, progress = {}) {
    const byType = emptyCounts();
    const bySource = { ai: 0, manual: 0, unknown: 0 };
    const unassigned = { total: 0, byType: emptyCounts() };
    let totalSessions = 0, generatedQuizzes = 0;
    for (const { _id: { type, source }, count, unassigned: missing } of totals) {
        totalSessions += count;
        byType[type] += count;
        bySource[Object.hasOwn(bySource, source) ? source : "unknown"] += count;
        if (type === "quiz" && source === "ai") generatedQuizzes += count;
        unassigned.total += missing;
        unassigned.byType[type] += missing;
    }
    const { decks = 0, cards = 0, known = 0, learning = 0 } = progress;
    return {
        totalSessions, byType, bySource, generatedQuizzes, unassigned,
        selfAssessedFlashcards: {
            decks, cards, known, learning, unreviewed: cards - known - learning,
            masteryPercent: percent(known, cards), reviewedPercent: percent(known + learning, cards),
        },
    };
}

async function load(req, range) {
    if (req.body !== undefined) fields(req.body, [], false);
    const filter = { user: identifier(req.userId, "user") };
    if (req.query.subject !== undefined) {
        filter.subject = identifier(req.query.subject, "subject");
        required(await Subject.exists({ user: filter.user, _id: filter.subject }).maxTimeMS(MAX_TIME_MS), "Subject");
    }
    return Promise.all([
        analytics.library(filter, range), analytics.decks(filter, !range), analytics.attempts(filter, range),
    ]);
}

exports.overview = async (req, res) => {
    fields(req.query, ["days", "subject"], false);
    const days = req.query.days ?? "30";
    if (!["7", "30", "90"].includes(days)) invalid("Expected 7, 30 or 90 days.");
    // Calendar days including today. Clients should display day keys as UTC dates.
    const end = (Math.floor(Date.now() / DAY) + 1) * DAY;
    const start = end - Number(days) * DAY;
    const range = { $gte: new Date(start), $lt: new Date(end) };
    const [library, decks, attempts] = await load(req, range);
    const daily = new Map(Array.from({ length: Number(days) }, (_, i) => {
        const date = new Date(start + i * DAY).toISOString().slice(0, 10);
        return [date, { date, sessions: 0, fullAttempts: 0, targetedRetries: 0 }];
    }));
    for (const row of library.daily) daily.get(row._id).sessions = row.sessions;
    for (const row of attempts.daily) {
        Object.assign(daily.get(row._id), { fullAttempts: row.full, targetedRetries: row.targeted });
    }
    const recent = [
        ...library.recent.map(item => ({ ...item, event: "saved", at: item.createdAt })),
        ...attempts.recent.map(item => ({ ...item, event: "attempt", at: item.completedAt })),
    ].sort((a, b) => b.at - a.at).slice(0, 5);
    const seen = new Set();
    const revision = attempts.revision.filter(row => {
        const key = row.session + ":" + row.questionId;
        if (!row.question || seen.has(key)) return false;
        seen.add(key);
        return true;
    }).slice(0, 5);
    res.json({
        library: current(library.totals, decks.totals[0]),
        activity: {
            days: Number(days), startUtc: range.$gte, endExclusiveUtc: range.$lt,
            ...performance(attempts.totals[0]), daily: [...daily.values()], recent, revision,
            subjects: attempts.subjects.slice(0, 50).map(row => ({
                subject: row._id, name: row.name ?? null, ...performance(row),
            })),
            subjectsTruncated: attempts.subjects.length > 50,
        },
    });
};

exports.dashboard = async (req, res) => {
    fields(req.query, [], false);
    const [library, decks, attempts] = await load(req);
    const { count = 0, bookmarked = 0 } = library.totals[0] ?? {};
    const { fullAttempts, averageScore } = performance(attempts.totals[0]);
    res.json({
        totalSessions: count, bookmarked, fullAttempts, averageScore,
        knownCards: decks.totals[0]?.known ?? 0,
        recent: library.recent, continueLearning: decks.resume,
    });
};
