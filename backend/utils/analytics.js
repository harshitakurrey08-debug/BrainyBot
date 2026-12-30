const Session = require("../models/Session");
const Subject = require("../models/Subject");
const Attempt = require("../models/QuizAttempt");
const Progress = require("../models/FlashcardProgress");
const { displayTitle } = require("./sessionListing");
const { MAX_TIME_MS } = require("./library");

// Only fixed-size summaries, daily buckets and capped previews leave MongoDB.
async function aggregate(model, match, stages) {
    const [result] = await model.aggregate([{ $match: match }, ...stages])
        .option({ maxTimeMS: MAX_TIME_MS });
    return result;
}

const day = date => ({ $dateToString: { date, format: "%Y-%m-%d", timezone: "UTC" } });
const countIf = condition => ({ $sum: { $cond: [condition, 1, 0] } });
const compact = {
    type: 1, createdAt: 1, displayTitle, subject: { $ifNull: ["$subject", null] },
    source: { $ifNull: ["$source", "unknown"] }, bookmarked: { $ifNull: ["$bookmarked", false] },
};

function library(filter, range) {
    const dated = range ? [{ $match: { createdAt: range } }] : [];
    return aggregate(Session, filter, [
        { $sort: { createdAt: -1 } },
        { $facet: {
            totals: [{ $group: {
                _id: range ? { type: "$type", source: { $ifNull: ["$source", "unknown"] } } : null,
                count: { $sum: 1 }, bookmarked: countIf("$bookmarked"),
                unassigned: countIf({ $eq: [{ $ifNull: ["$subject", null] }, null] }),
            } }],
            recent: [...dated, { $limit: 5 }, { $project: compact }],
            ...(range && { daily: [...dated, { $group: { _id: day("$createdAt"), sessions: { $sum: 1 } } }] }),
        } },
    ]);
}

function decks(filter, dashboard) {
    const rated = state => ({ $size: { $filter: {
        input: "$ratings", as: "r", cond: { $and: [
            { $eq: ["$$r.state", state] }, { $lt: ["$$r.cardId", "$cards"] },
        ] },
    } } });
    return aggregate(Session, { ...filter, type: "flashcards" }, [
        { $project: {
            ...(dashboard && compact),
            cards: { $cond: [{ $isArray: "$output" }, { $size: "$output" }, 0] },
        } },
        { $lookup: {
            from: Progress.collection.name, localField: "_id", foreignField: "session",
            pipeline: [{ $match: { user: filter.user } }, { $project: { ratings: 1, lastReviewedAt: 1 } }],
            as: "snapshot",
        } },
        { $set: {
            ratings: { $ifNull: [{ $first: "$snapshot.ratings" }, []] },
            reviewedAt: { $first: "$snapshot.lastReviewedAt" },
        } },
        { $set: { known: rated("known"), learning: rated("learning") } },
        { $facet: {
            totals: [{ $group: {
                _id: null, decks: { $sum: 1 }, cards: { $sum: "$cards" },
                known: { $sum: "$known" }, learning: { $sum: "$learning" },
            } }],
            ...(dashboard && { resume: [
                { $match: { reviewedAt: { $type: "date" }, $expr: { $lt: ["$known", "$cards"] } } },
                { $sort: { reviewedAt: -1, _id: -1 } }, { $limit: 5 },
                { $project: { displayTitle: 1, known: 1, cards: 1, learning: 1, reviewedAt: 1 } },
            ] }),
        } },
    ]);
}

const full = { $eq: ["$attemptKind", "full"] };
const performance = {
    full: countIf(full), targeted: countIf({ $eq: ["$attemptKind", "targeted"] }),
    score: { $avg: { $cond: [full, "$scorePercent", null] } },
    accuracy: { $avg: { $cond: [full, "$accuracy", null] } },
};

function attempts(filter, range) {
    const match = { user: filter.user };
    if (range) match.completedAt = range;
    const totals = [{ $group: { _id: null, ...performance } }];
    if (!range) return aggregate(Attempt, match, [{ $facet: { totals } }]);

    // Attribute attempts to the current library assignment, including legacy unassigned quizzes.
    const join = projection => ({ $lookup: {
        from: Session.collection.name, localField: "session", foreignField: "_id",
        pipeline: [{ $match: { ...filter, type: "quiz" } }, { $project: projection }],
        as: "quiz",
    } });
    return aggregate(Attempt, match, [
        join({ subject: 1, displayTitle }), { $unwind: "$quiz" },
        { $facet: {
            totals,
            daily: [{ $group: {
                _id: day("$completedAt"), full: performance.full, targeted: performance.targeted,
            } }],
            subjects: [
                { $group: { _id: { $ifNull: ["$quiz.subject", null] }, ...performance } },
                { $sort: { full: -1, _id: 1 } }, { $limit: 51 },
                { $lookup: {
                    from: Subject.collection.name, localField: "_id", foreignField: "_id",
                    pipeline: [{ $match: { user: filter.user } }, { $project: { name: 1 } }], as: "subject",
                } },
                { $set: { name: { $first: "$subject.name" } } },
                { $unset: "subject" },
            ],
            recent: [
                { $sort: { completedAt: -1, _id: -1 } }, { $limit: 5 },
                { $project: { completedAt: 1, session: 1, attemptKind: 1, displayTitle: "$quiz.displayTitle" } },
            ],
            revision: [
                { $unwind: "$outcomes" },
                { $match: { "outcomes.status": { $in: ["incorrect", "unanswered"] } } },
                { $sort: { completedAt: -1, _id: -1, "outcomes.questionId": 1 } }, { $limit: 10 },
                join({ questions: "$output.question" }),
                { $unwind: "$quiz" },
                { $project: {
                    session: 1, questionId: "$outcomes.questionId", status: "$outcomes.status",
                    question: { $substrCP: [{ $arrayElemAt: ["$quiz.questions", "$outcomes.questionId"] }, 0, 180] },
                } },
            ],
        } },
    ]);
}

module.exports = { library, decks, attempts };
