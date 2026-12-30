const { test, before, after, mock } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

mock.method(require("dotenv"), "config", () => ({}));
process.env.JWT_SECRET = require("node:crypto").randomBytes(32).toString("hex");
mongoose.set("bufferCommands", false);
const app = require("../server");
const User = require("../models/User");
const Session = require("../models/Session");
const Attempt = require("../models/QuizAttempt");
const Subject = require("../models/Subject");
const id = () => new mongoose.Types.ObjectId();
const owner = id(), other = id(), subject = id();
const overview = "/analytics/overview", dashboard = "/analytics/dashboard";
const prefs = "/auth/preferences", profile = "/auth/profile";
let server, base;
before(async () => {
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    base = "http://127.0.0.1:" + server.address().port + "/api";
});
after(() => server.close());

async function api(path, body, status = 200, user = owner) {
    const headers = { "content-type": "application/json" };
    if (user) headers.authorization = "Bearer " + jwt.sign({ userId: String(user) }, process.env.JWT_SECRET);
    const res = await fetch(base + path, { method: body ? "PATCH" : "GET", headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json();
    assert.equal(res.status, status, path + " " + data.code);
    return data;
}

// Stub only MongoDB's cursor. Capture actual Mongoose pipelines and options for contract assertions.
function reports(t, fixture = {}) {
    const queries = {};
    for (const model of [Session, Attempt]) {
        t.mock.method(model.collection, "aggregate", (pipeline, options) => {
            const kind = model === Attempt ? "attempts" : pipeline[0].$match.type ? "decks" : "library";
            queries[kind] = { pipeline, options, facet: pipeline.at(-1).$facet };
            return { toArray: async () => [{
                totals: [], recent: [], subjects: [], daily: [], revision: [], resume: [], ...fixture[kind],
            }] };
        });
    }
    return queries;
}

test("all five endpoints require JWTs", async () => {
    for (const path of [overview, dashboard, prefs]) await api(path, null, 401, null);
    for (const path of [profile, prefs]) await api(path, {}, 401, null);
});

test("empty library, zero denominators and 30 empty calendar days", async t => {
    reports(t);
    const { library, activity } = await api(overview);
    assert.deepEqual(library.byType, { quiz: 0, ask: 0, summary: 0, flashcards: 0, notes: 0 });
    assert.equal(library.selfAssessedFlashcards.masteryPercent, 0);
    assert.equal(library.selfAssessedFlashcards.reviewedPercent, 0);
    assert.equal(activity.daily.length, 30);
    assert.equal(activity.averageAccuracy + activity.averageScore, 0);
    assert.deepEqual(activity.revision, []);
    assert.deepEqual(await api(dashboard), {
        totalSessions: 0, bookmarked: 0, fullAttempts: 0, averageScore: 0, knownCards: 0,
        recent: [], continueLearning: [],
    });
});

test("UTC window crosses year boundary with inclusive start, exclusive end and zero days", async t => {
    t.mock.method(Date, "now", () => Date.parse("2026-01-02T00:00:00Z"));
    const queries = reports(t, {
        library: { daily: [{ _id: "2025-12-27", sessions: 2 }] },
        attempts: { daily: [{ _id: "2026-01-02", full: 1, targeted: 2 }] },
    });
    const { activity } = await api(overview + "?days=7");
    assert.equal(activity.daily.length, 7);
    assert.equal(activity.daily[0].sessions, 2);
    assert.equal(activity.daily[1].sessions, 0);
    assert.equal(activity.daily.at(-1).targetedRetries, 2);
    const range = { $gte: new Date("2025-12-27"), $lt: new Date("2026-01-03") };
    assert.deepEqual(queries.attempts.pipeline[0].$match.completedAt, range);
    assert.deepEqual(queries.library.facet.daily[0].$match.createdAt, range);
    assert.equal(queries.library.pipeline[0].$match.createdAt, undefined);
    assert.equal((await api(overview + "?days=90")).activity.daily.length, 90);
});

test("current provenance, unassigned materials and self-assessment use all cards", async t => {
    const queries = reports(t, {
        library: { totals: [
            { _id: { type: "quiz", source: "ai" }, count: 2, unassigned: 1 },
            { _id: { type: "quiz", source: "manual" }, count: 1, unassigned: 1 },
            { _id: { type: "flashcards", source: "unknown" }, count: 2, unassigned: 0 },
        ] },
        decks: { totals: [{ decks: 2, cards: 6, known: 2, learning: 1 }] },
    });
    const { library } = await api(overview);
    assert.equal(library.totalSessions, 5);
    assert.equal(library.byType.quiz, 3);
    assert.equal(library.generatedQuizzes, 2);
    assert.equal(library.unassigned.byType.quiz, 2);
    assert.deepEqual(library.bySource, { ai: 2, manual: 1, unknown: 2 });
    assert.deepEqual(library.selfAssessedFlashcards, {
        decks: 2, cards: 6, known: 2, learning: 1, unreviewed: 3, masteryPercent: 33, reviewedPercent: 50,
    });
    assert.equal(queries.decks.pipeline[2].$lookup.pipeline[0].$match.user.toString(), String(owner));
});

test("only full scores and accuracy are averaged, including per subject", async t => {
    const stats = { full: 2, targeted: 3, score: 66.5, accuracy: 77.4 };
    const queries = reports(t, { attempts: { totals: [stats], subjects: [{ _id: subject, name: "Math", ...stats }] } });
    const { activity } = await api(overview);
    assert.equal(activity.fullAttempts, 2);
    assert.equal(activity.targetedRetries, 3);
    assert.equal(activity.averageScore, 67);
    assert.equal(activity.averageAccuracy, 77);
    assert.equal(activity.subjects[0].averageScore, 67);
    for (const kind of ["subjects", "totals"]) {
        const group = queries.attempts.facet[kind][0].$group;
        for (const [key, field] of [["score", "$scorePercent"], ["accuracy", "$accuracy"]]) {
            assert.deepEqual(group[key].$avg.$cond, [{ $eq: ["$attemptKind", "full"] }, field, null]);
        }
    }
});

test("revision uses actual missed questions, suppresses repeats and caps previews", async t => {
    const question = { session: id(), questionId: 0, status: "incorrect", question: "What is 2+2?" };
    const queries = reports(t, { attempts: { revision: [question, question,
        ...Array.from({ length: 6 }, (_, i) => ({ ...question, questionId: i + 1, status: "unanswered" })),
    ] } });
    const { activity } = await api(overview);
    assert.equal(activity.revision.length, 5);
    assert.equal(activity.revision[0].question, question.question);
    assert.equal(activity.revision[1].questionId, 1);
    const stages = queries.attempts.facet.revision;
    assert.deepEqual(stages[1].$match["outcomes.status"].$in, ["incorrect", "unanswered"]);
    assert.deepEqual(stages.at(-1).$project.question.$substrCP, [
        { $arrayElemAt: ["$quiz.questions", "$outcomes.questionId"] }, 0, 180,
    ]);
});

test("compact dashboard has capped materials and unfinished reviewed decks", async t => {
    const queries = reports(t, {
        library: { totals: [{ count: 8, bookmarked: 2 }], recent: [{ displayTitle: "Math" }] },
        attempts: { totals: [{ full: 3, score: 80 }] },
        decks: { totals: [{ known: 4 }], resume: [{ cards: 5, known: 4 }] },
    });
    assert.deepEqual(await api(dashboard), {
        totalSessions: 8, bookmarked: 2, fullAttempts: 3, averageScore: 80, knownCards: 4,
        recent: [{ displayTitle: "Math" }], continueLearning: [{ cards: 5, known: 4 }],
    });
    for (const stages of [queries.library.facet.recent, queries.decks.facet.resume]) {
        assert.equal(stages.at(-2).$limit, 5);
        assert.equal(stages.at(-1).$project.output, undefined);
    }
});

test("owned subject scopes each aggregation and foreign subjects stop before aggregation", async t => {
    const queries = reports(t);
    t.mock.method(Subject.collection, "findOne", async filter =>
        filter.user.equals(owner) && filter._id.equals(subject) ? { _id: subject } : null);
    const path = overview + "?subject=" + subject;
    await api(path, null, 404, other);
    assert.deepEqual(queries, {});
    await api(path);
    assert.equal(Object.keys(queries).length, 3);
    for (const { pipeline, options } of Object.values(queries)) {
        assert.equal(options.maxTimeMS, 3000);
        assert.ok(pipeline[0].$match.user.equals(owner));
        const match = pipeline[1].$lookup?.pipeline[0].$match ?? pipeline[0].$match;
        assert.ok(match.subject.equals(subject) && match.user.equals(owner));
    }
});

test("unsupported ranges, duplicate parameters and operators fail closed", async () => {
    for (const query of ["days=07", "days=8", "days=7&days=30", "subject=abc", "subject[$ne]=x", "user=x"]) {
        await api(overview + "?" + query, null, 400);
    }
    await api(dashboard + "?days=7", null, 400);
    await api(prefs + "?user=bad", null, 400);
});

const defaults = {
    learningStyle: "simple", summaryLength: "medium", notesStyle: "detailed",
    quizDifficulty: "medium", quizCount: 5, flashcardDifficulty: "medium", flashcardCount: 5,
};

function account(t) {
    const user = { _id: owner, name: "Student", email: "student@example.com", password: "hidden" };
    t.mock.method(User.collection, "findOne", async filter => filter._id.equals(owner) ? user : null);
    t.mock.method(User.collection, "findOneAndUpdate", async (filter, update) => {
        if (!filter._id.equals(owner)) return null;
        for (const [field, value] of Object.entries(update.$set)) {
            if (field.startsWith("preferences.")) (user.preferences ??= {})[field.split(".")[1]] = value;
            else user[field] = value;
        }
        return user;
    });
    return user;
}

test("historical users receive defaults without writes and new schemas agree", async t => {
    const user = account(t);
    assert.deepEqual((await api(prefs)).preferences, defaults);
    assert.equal(user.preferences, undefined);
    assert.deepEqual(new User().toObject().preferences, defaults);
});

test("partial updates, count bounds and explicit reset", async t => {
    account(t);
    await api(prefs, { quizCount: 3, flashcardCount: 15, learningStyle: "exam_oriented" });
    const next = await api(prefs, { notesStyle: "exam_prep", quizDifficulty: "hard" });
    assert.deepEqual(next.preferences, { ...defaults, quizCount: 3, flashcardCount: 15,
        learningStyle: "exam_oriented", notesStyle: "exam_prep", quizDifficulty: "hard" });
    assert.deepEqual(await api(prefs, { reset: true }), { preferences: defaults });
});

test("account updates enforce ownership and return only public profile data", async t => {
    const user = account(t);
    await api(prefs, { quizCount: 7 }, 404, other);
    await api(profile, { name: "Someone" }, 404, other);
    assert.equal(user.name, "Student");
    assert.equal(user.preferences, undefined);
    assert.deepEqual(await api(profile, { name: "  Updated  " }), {
        user: { id: String(owner), name: "Updated", email: user.email },
    });
});

test("profile rejects invalid names and protected fields", async () => {
    for (const name of [" ", " x ", "x".repeat(101), 1, { $ne: null }]) await api(profile, { name }, 400);
    for (const key of ["email", "password", "_id", "preferences", "$set"]) {
        await api(profile, { name: "Test", [key]: "bad" }, 400);
    }
});

test("preference updates reject coercion, unexpected fields and operators", async () => {
    for (const body of [{}, { quizCount: 2 }, { quizCount: "5" }, { flashcardCount: 16 }, { quizCount: 3.2 },
        { quizDifficulty: ["hard"] }, { learningStyle: { $ne: 0 } }, { summaryLength: "long" },
        { flashcardDifficulty: null }, { reset: true, quizCount: 5 }, { reset: false }, { password: "bad" },
        { $set: defaults }, { "preferences.quizCount": 4 }]) await api(prefs, body, 400);
});

test("management request bodies capped at 4 KiB", async () => {
    for (const path of [prefs, profile]) await api(path, { name: "x".repeat(4096) }, 413);
});
