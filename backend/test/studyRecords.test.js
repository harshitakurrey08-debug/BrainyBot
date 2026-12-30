const { test, before, after, beforeEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes, randomUUID } = require("node:crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

mock.method(require("dotenv"), "config", () => ({}));
process.env.JWT_SECRET = randomBytes(32).toString("hex");
mongoose.set("bufferCommands", false);
const app = require("../server");
const { managementLimiter } = require("../middleware/rateLimiters");
const Subject = require("../models/Subject");
const Session = require("../models/Session");
const Attempt = require("../models/QuizAttempt");
const Progress = require("../models/FlashcardProgress");

const id = () => new mongoose.Types.ObjectId();
const owner = id(), outsider = id(), quiz = id(), deck = id(), another = id();
const sessionPath = key => "/sessions/" + key;
const attempts = key => sessionPath(key) + "/quiz-attempts";
const path = attempts(quiz), globalPath = "/quiz-attempts";
const progress = sessionPath(deck) + "/flashcard-progress";
const keys = ["A", "B", "C", "D"];
const questions = keys.slice(0, 3).map((answer, i) => ({ question: "Item " + i, options: keys, answer }));
const answer = (questionId, selectedOption) => ({ questionId, selectedOption, flagged: false });
const submit = (overrides = {}) => ({
    attemptId: randomUUID(), mode: "practice", attemptKind: "full", expired: false, durationMs: 2500,
    answers: [answer(2, null), answer(1, 0), answer(0, 0)], ...overrides,
});
const known = { cardId: 0, state: "known" }, learning = { cardId: 2, state: "learning" };

let server, base, data, calls;
before(async () => {
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    base = "http://127.0.0.1:" + server.address().port + "/api";
});
after(() => server.close());
beforeEach(async () => {
    await managementLimiter.resetKey("127.0.0.1");
    calls = [];
    data = new Map([
        [Session, [
            { _id: quiz, user: owner, type: "quiz", output: questions, meta: { options: { difficulty: "hard" } } },
            { _id: another, user: owner, type: "quiz", output: questions },
            { _id: deck, user: owner, type: "flashcards", output: questions.map(({ question, answer }) => ({ question, answer })) },
        ]],
        [Attempt, []], [Progress, []],
    ]);
});

async function api(url, method = "GET", body, status = 200, user = owner) {
    const headers = { "content-type": "application/json" };
    if (user) headers.authorization = "Bearer " + jwt.sign({ userId: String(user) }, process.env.JWT_SECRET);
    const res = await fetch(base + url, { method, headers, body: JSON.stringify(body) });
    const result = await res.json();
    assert.equal(res.status, status, method + " " + url + " returned " + res.status + " " + result.code);
    return result;
}
const post = (body, status = 201, url = path) => api(url, "POST", body, status);
const put = (ratings, expectedRevision = 0, status = 200) =>
    api(progress, "PUT", { ratings, expectedRevision }, status);

// Stub the driver boundary to keep real Mongoose casting, validation and timestamps.
function matches(row, filter) {
    return Object.entries(filter).every(([k, v]) => {
        if (k === "completedAt") return (!v.$gte || row[k] >= v.$gte) && (!v.$lt || row[k] < v.$lt);
        return String(row[k]) === String(v);
    });
}
// Mongoose clones plain option objects. Use a session instance like the driver.
class TestSession {
    tx = randomUUID();
}
mock.method(mongoose.connection, "transaction", work => work(new TestSession()));
for (const model of [Session, Attempt, Progress]) {
    const collection = model.collection;
    const rows = () => data.get(model);
    mock.method(collection, "findOne", async (filter, options) => {
        const row = rows().find(item => matches(item, filter));
        if (!row) return null;
        const result = { ...row };
        if (options.projection?.user === 0) delete result.user;
        return result;
    });
    mock.method(collection, "insertOne", async (row, opts) => {
        calls.push(["insert", opts.session]);
        const unique = model === Attempt ? "attemptId" : "session";
        if (rows().some(item => matches(item, { user: row.user, [unique]: row[unique] }))) {
            throw Object.assign(new Error("Duplicate"), { code: 11000 });
        }
        rows().push(row);
        return { acknowledged: true, insertedId: row._id };
    });
    mock.method(collection, "updateOne", async (filter, update, opts) => {
        calls.push([model === Session ? "lock" : "rate", opts.session, filter, update]);
        const row = rows().find(item => matches(item, filter));
        if (row) Object.assign(row, update.$set);
        return { acknowledged: true, matchedCount: Number(!!row), modifiedCount: Number(!!row) };
    });
    mock.method(collection, "findOneAndDelete", async (filter, opts) => {
        calls.push(["delete", opts.session]);
        const index = rows().findIndex(item => matches(item, filter));
        return index === -1 ? null : rows().splice(index, 1)[0];
    });
    mock.method(collection, "deleteMany", async (filter, opts) => {
        calls.push(["cleanup", opts.session, filter]);
        data.set(model, rows().filter(item => !matches(item, filter)));
        return { acknowledged: true };
    });
}
mock.method(Attempt.collection, "countDocuments", async filter => data.get(Attempt).filter(r => matches(r, filter)).length);
mock.method(Attempt.collection, "find", (filter, opts) => ({
    toArray: async () => {
        assert.deepEqual(opts.sort, { completedAt: -1, _id: -1 });
        assert.equal(opts.projection.outcomes, 0);
        const start = opts.skip || 0;
        return data.get(Attempt).filter(r => matches(r, filter)).reverse()
            .slice(start, start + opts.limit).map(({ outcomes, ...row }) => row);
    },
}));

test("unique indexes for per-user attempts and per-deck snapshots", () => {
    for (const [model, key] of [[Attempt, "attemptId"], [Progress, "session"]]) {
        assert(model.schema.indexes().some(([fields, options]) => fields.user && fields[key] && options.unique));
    }
});

test("legacy quiz, server scoring, sorted identities, flags and timestamps", async () => {
    const body = submit();
    body.answers[0].flagged = true;
    const start = Date.now();
    const { attempt: a } = await post(body);
    assert.deepEqual([a.total, a.correct, a.incorrect, a.unanswered, a.scorePercent, a.accuracy], [3, 1, 1, 1, 33, 50]);
    assert.equal(a.difficulty, "hard");
    assert(Date.parse(a.completedAt) >= start && Date.parse(a.completedAt) <= Date.now());
    assert.deepEqual(a.outcomes.map(row => row.correctOption), [0, 1, 2]);
    assert.deepEqual(a.outcomes[2], { questionId: 2, selectedOption: null, correctOption: 2, flagged: true, status: "unanswered" });
    assert.deepEqual(calls[0][3].$inc, { __v: 1 });
    assert(calls[0][1].tx && calls[0][1] === calls[1][1]);
});

test("exam, fallback ID and all unanswered with unspecified difficulty", async () => {
    const { attempt } = await post(submit({ attemptId: "0-123-4294967295-4", mode: "exam", expired: true,
        answers: questions.map((_, i) => answer(i, null)) }), 201, attempts(another));
    assert.equal(attempt.accuracy, 0);
    assert.equal(attempt.unanswered, 3);
    assert.equal(attempt.difficulty, "unspecified");
});

test("reject protected, invalid and unbounded submission fields", async () => {
    for (const field of ["user", "session", "difficulty", "correct", "outcomes", "scorePercent", "accuracy", "completedAt"]) {
        await post(submit({ [field]: 1 }), 400);
    }
    for (const invalid of [{ mode: "auto" }, { attemptKind: "other" }, { parentAttempt: String(id()) },
        { attemptId: "x" }, { attemptId: "1-2-3-4294967296" }, { attemptId: { $ne: null } },
        { expired: 0 }, { durationMs: -1 }, { durationMs: 86400001 }, { durationMs: 0.5 }]) {
        await post(submit(invalid), 400);
    }
    await post(submit({ answers: "x".repeat(17000) }), 413);
});

test("strict answer types, complete set and original identities", async () => {
    for (const entry of [answer(0, -1), answer(0, 4), answer(0, "1"), answer(0, undefined),
        answer(1, 0), answer(3, 0), answer(0.5, 1), answer("0", 1), { ...answer(0, 0), flagged: null },
        { ...answer(0, 0), correctOption: 0 }, { ...answer(0, 0), status: "correct" }]) {
        await post(submit({ answers: [entry, answer(1, 0), answer(2, 0)] }), 400);
    }
    await post(submit({ answers: [answer(0, 0)] }), 400);
    assert.equal(data.get(Attempt).length, 0);
});

test("malformed stored keys, duplicate options, corrupt decks and wrong tool type", async () => {
    for (const bad of [{ answer: "Z" }, { options: ["a", "A", "B", "C"] }, { explanation: 9 }]) {
        data.get(Session)[0].output = [{ ...questions[0], ...bad }, ...questions.slice(1)];
        await post(submit(), 400);
    }
    data.get(Session)[2].output = [{ answer: "A" }];
    await api(progress, "GET", undefined, 400);
    await post(submit(), 404, attempts(deck));
    await api(sessionPath(quiz) + "/flashcard-progress", "GET", undefined, 404);
});

test("canonical replay and conflicts include all metadata and answer flags", async () => {
    const body = submit();
    const { attempt } = await post(body);
    body.answers.reverse();
    assert.equal((await post(body, 200)).attempt._id, attempt._id);
    for (const patch of [{ mode: "exam" }, { expired: true }, { durationMs: 99 },
        { answers: body.answers.map(row => ({ ...row, flagged: true })) }]) await post({ ...body, ...patch }, 409);
    await post(body, 409, attempts(another));
    assert.equal(data.get(Attempt).length, 1);
});

test("targeted retry must match the owned parent's missed set", async () => {
    const parentAttempt = (await post(submit())).attempt._id;
    const retry = submit({ attemptKind: "targeted", parentAttempt, answers: [answer(2, 2), answer(1, 1)] });
    await post({ ...retry, parentAttempt: undefined }, 400);
    await post({ ...retry, parentAttempt: String(id()) }, 404);
    await post(retry, 404, attempts(another));
    await post({ ...retry, answers: [answer(1, 1)] }, 400);
    await post({ ...retry, answers: [answer(0, 0), answer(1, 1)] }, 400);
    const { attempt } = await post(retry);
    assert.equal(attempt.attemptKind, "targeted");
    assert.equal(attempt.scorePercent, 100);
    assert.deepEqual(attempt.outcomes.map(row => row.questionId), [1, 2]);
    await post({ ...retry, attemptId: randomUUID(), parentAttempt: attempt._id }, 400);
});

test("owner-scoped, paginated attempt listings and report detail", async () => {
    const { attempt } = await post(submit());
    await post(submit({ mode: "exam" }), 201, attempts(another));
    const page = await api(path);
    assert.equal(page.pagination.total, 1);
    assert.equal(page.attempts[0].outcomes, undefined);
    const list = await api(globalPath + "?attemptKind=full&mode=exam&from=2000-01-01&to=2100-01-01&limit=100");
    assert.equal(list.pagination.limit, 50);
    assert.equal(list.attempts.length, 1);
    assert.equal(list.attempts[0].session, String(another));
    const detail = await api(globalPath + "/" + attempt._id);
    assert.equal(detail.quiz.output.length, 3);
    assert.equal(detail.attempt._id, attempt._id);
    for (const q of ["from=2025-02-29", "to=bad", "from=2025-01-01&to=2024-01-01", "mode[]=exam",
        "user=x", "page=99999", "attemptKind=other"]) await api(globalPath + "?" + q, "GET", undefined, 400);
});

test("authentication, foreign owners and invalid identifiers", async () => {
    const { attempt } = await post(submit());
    for (const url of [path, progress, globalPath + "/" + attempt._id]) {
        await api(url, "GET", undefined, 401, null);
        await api(url, "GET", undefined, 404, outsider);
    }
    await api(path, "POST", submit(), 404, outsider);
    await api(progress, "PUT", { ratings: [known], expectedRevision: 0 }, 404, outsider);
    assert.equal((await api(globalPath, "GET", undefined, 200, outsider)).pagination.total, 0);
    await api(globalPath + "/bad", "GET", undefined, 400);
    await post(submit(), 400, attempts("bad"));
});

test("absent progress reads and empty snapshots never create documents", async () => {
    const empty = (await api(progress)).progress;
    assert.deepEqual(empty, { session: String(deck), ratings: [], revision: 0, lastReviewedAt: null });
    assert.deepEqual((await put([])).progress, empty);
    assert.equal(calls.length, 0);
});

test("revision, idempotent stale replay, conflict, preserved dates and reset", async () => {
    const first = (await put([learning, known])).progress;
    assert.equal(first.revision, 1);
    assert.deepEqual((await put([known, learning])).progress, first);
    assert.deepEqual((await put([learning], 0, 409)).progress, first);
    assert.equal(calls.length, 2);
    await new Promise(resolve => setTimeout(resolve, 5));
    const next = (await put([known, { ...learning, state: "known" }], 1)).progress;
    assert.equal(next.revision, 2);
    assert.equal(next.ratings[0].reviewedAt, first.ratings[0].reviewedAt);
    assert.notEqual(next.ratings[1].reviewedAt, first.ratings[1].reviewedAt);
    assert.equal(calls.at(-1)[2].revision, 1);
    const reset = (await put([], 2)).progress;
    assert.equal(reset.lastReviewedAt, null);
    assert.equal(reset.revision, 3);
    assert.deepEqual((await put([], 2)).progress, reset);
    assert.equal(data.get(Progress).length, 1);
});

test("reject malformed ratings, duplicate cards and untrusted timestamps", async () => {
    for (const ratings of [[known, known], [null], [1], [learning, { ...known, cardId: 4 }],
        [{ ...known, cardId: "0" }], [{ ...known, state: "mastered" }], [{ ...known, reviewedAt: "now" }],
        Array(16).fill(known)]) await put(ratings, 0, 400);
    await put([], -1, 400);
    await api(progress, "PUT", { ratings: [], expectedRevision: 0, user: owner }, 400);
});

// Hold both inserts until each request has read the initial empty state.
function simultaneous(t, model) {
    const insert = model.collection.insertOne;
    const ready = Promise.withResolvers();
    let waiting = 0;
    t.mock.method(model.collection, "insertOne", async (...args) => {
        if (++waiting === 2) ready.resolve();
        await ready.promise;
        return insert(...args);
    });
}

test("concurrent identical submissions resolve to one attempt", { timeout: 5000 }, async t => {
    simultaneous(t, Attempt);
    const body = submit();
    const results = await Promise.all([post(body), post(body, 200)]);
    assert.equal(results[0].attempt._id, results[1].attempt._id);
    assert.equal(data.get(Attempt).length, 1);
});

test("concurrent initial ratings retain one snapshot and return conflict", { timeout: 5000 }, async t => {
    simultaneous(t, Progress);
    const [saved, conflict] = await Promise.all([put([known]), put([learning], 0, 409)]);
    assert.deepEqual(conflict.progress, saved.progress);
    assert.equal(data.get(Progress).length, 1);
});

test("session deletion cleans only that owner's dependent records transactionally", async () => {
    await post(submit());
    await post(submit(), 201, attempts(another));
    await put([known]);
    for (const key of [quiz, deck]) {
        await api(sessionPath(key), "DELETE", undefined, 404, outsider);
        const response = await api(sessionPath(key), "DELETE");
        assert.deepEqual(response, { message: "Session deleted successfully", deletedId: String(key) });
        const [del, cleanup] = calls.slice(-2);
        assert.deepEqual([del[0], cleanup[0]], ["delete", "cleanup"]);
        assert(del[1].tx && del[1] === cleanup[1]);
        assert.equal(String(cleanup[2].user), String(owner));
        assert.equal(String(cleanup[2].session), String(key));
    }
    assert.equal(data.get(Progress).length, 0);
    assert.equal(data.get(Attempt).length, 1);
    assert.equal(String(data.get(Attempt)[0].session), String(another));
});

test("a session deleted between read and parent write prevents orphan creation", async t => {
    t.mock.method(Session.collection, "updateOne", async () => ({ acknowledged: true, matchedCount: 0 }));
    await post(submit(), 404);
    await put([known], 0, 404);
    assert.equal(data.get(Attempt).length + data.get(Progress).length, 0);
});

test("unsupported query and body operators cannot trigger reads, writes or deletion", async () => {
    const query = "?user%5B%24ne%5D=other";
    await api(globalPath + query, "GET", undefined, 400);
    await api(globalPath + "/" + id() + query, "GET", undefined, 400);
    await api(path + query, "POST", submit(), 400);
    await api(progress + query, "GET", undefined, 400);
    await api(progress + query, "PUT", { ratings: [known], expectedRevision: 0 }, 400);
    await api(sessionPath(quiz) + query, "DELETE", undefined, 400);
    await api(sessionPath(deck), "DELETE", { $set: { user: outsider } }, 400);
    await post(submit({ answers: [{ ...answer(0, 0), selectedOption: { $gt: 0 } }] }), 400);
    await put([{ ...known, state: { $ne: "known" } }], 0, 400);
    assert.equal(calls.length, 0);
});

test("JWT required on remaining submission, update and global listing routes", async () => {
    await api(path, "POST", submit(), 401, null);
    await api(progress, "PUT", { ratings: [], expectedRevision: 0 }, 401, null);
    await api(globalPath, "GET", undefined, 401, null);
    assert.equal(calls.length, 0);
});

test("exact 16 KiB quiz and 8 KiB progress JSON limits count bytes", async () => {
    for (const [url, method, limit, body] of [
        [path, "POST", 16384, submit()],
        [progress, "PUT", 8192, { ratings: [known], expectedRevision: 0 }],
    ]) {
        const raw = JSON.stringify(body);
        for (const extra of [1, 0]) {
            const response = await fetch(base + url, {
                method,
                headers: { "Content-Type": "application/json", Authorization: "Bearer " +
                    jwt.sign({ userId: String(owner) }, process.env.JWT_SECRET) },
                body: raw.padEnd(limit + extra),
            });
            assert.equal(response.status, extra ? 413 : method === "POST" ? 201 : 200);
            await response.json();
        }
    }
});

test("subject removal unassigns materials without deleting attempts or progress", async t => {
    const subject = id();
    const [source, , cards] = data.get(Session);
    source.subject = cards.subject = subject;
    await post(submit());
    await put([known]);
    const before = JSON.stringify([data.get(Attempt), data.get(Progress)]);
    let tx;
    t.mock.method(Subject.collection, "findOneAndDelete", async (filter, options) => {
        assert(matches({ _id: subject, user: owner }, filter));
        tx = options.session;
        return { _id: subject, user: owner };
    });
    t.mock.method(Session.collection, "updateMany", async (filter, update, options) => {
        assert(tx?.tx && tx === options.session);
        assert.equal(String(filter.user), String(owner));
        assert.equal(String(filter.subject), String(subject));
        assert.equal(update.$set.subject, null);
        const rows = data.get(Session).filter(row => matches(row, filter));
        for (const row of rows) Object.assign(row, update.$set);
        return { acknowledged: true, modifiedCount: rows.length };
    });
    const result = await api("/subjects/" + subject, "DELETE");
    assert.equal(result.unassignedCount, 2);
    assert.equal(data.get(Session).length, 3);
    assert.equal(source.subject, null);
    assert.equal(cards.subject, null);
    assert.equal(JSON.stringify([data.get(Attempt), data.get(Progress)]), before);
    assert.equal(calls.filter(([operation]) => operation === "cleanup").length, 0);
});

test("quiz and deck writes and cascades fail closed without transactions", async t => {
    t.mock.method(mongoose.connection, "transaction", async () => {
        throw Object.assign(new Error("unsupported"), { code: 20 });
    });
    for (const result of [await post(submit(), 503), await put([known], 0, 503),
        await api(sessionPath(quiz), "DELETE", undefined, 503),
        await api(sessionPath(deck), "DELETE", undefined, 503)]) {
        assert.equal(result.code, "TRANSACTIONS_REQUIRED");
    }
    assert.equal(calls.length, 0);
    assert.equal(data.get(Session).length, 3);
});

test("practice retains source attribution, immutable content and distinct retry kind", async () => {
    const [source, legacy, cards] = data.get(Session);
    source.source = "manual";
    cards.source = "ai";
    const before = JSON.stringify(data.get(Session));
    const { attempt } = await post(submit());
    const old = await post(submit(), 201, attempts(another));
    assert.equal((await api(globalPath + "/" + attempt._id)).quiz.source, "manual");
    assert.equal((await api(globalPath + "/" + old.attempt._id)).quiz.source, undefined);
    source.source = "ai";
    assert.equal((await api(globalPath + "/" + attempt._id)).quiz.source, "ai");
    source.source = "manual";
    await post(submit({ attemptKind: "targeted", parentAttempt: attempt._id, answers: [answer(1, 1), answer(2, 2)] }));
    assert.equal((await api(globalPath + "?attemptKind=full")).pagination.total, 2);
    assert.equal((await api(globalPath + "?attemptKind=targeted")).pagination.total, 1);
    await put([learning]);
    for (const row of [source, legacy, cards]) {
        await api(sessionPath(row._id), "PATCH", { output: [], source: "ai" }, 400);
    }
    assert.equal(JSON.stringify(data.get(Session)), before);
    for (const [op, , , update] of calls) {
        if (op === "lock") assert.deepEqual(update, { $inc: { __v: 1 } });
    }
});

test("database diagnostics never appear in responses or fallback logs", async t => {
    const sentinel = "synthetic confidential database detail";
    const logs = t.mock.method(console, "error", () => {});
    t.mock.method(Session.collection, "findOne", async () => { throw new Error(sentinel); });
    const result = await api(progress, "GET", undefined, 500);
    assert.equal(result.code, "INTERNAL_ERROR");
    assert(!JSON.stringify(result).includes(sentinel));
    assert(!logs.mock.calls.some(call => call.arguments.join(" ").includes(sentinel)));
});

for (const [kind, key] of [["quiz", quiz], ["flashcards", deck]]) {
    test(kind + " deletion wins while a dependent insert is awaiting the parent write", { timeout: 5000 }, async t => {
        const waiting = Promise.withResolvers(), resume = Promise.withResolvers();
        const update = Session.collection.updateOne;
        t.mock.method(Session.collection, "updateOne", async (filter, change, options) => {
            assert.equal(String(filter._id), String(key));
            assert.equal(String(filter.user), String(owner));
            assert.equal(change.$inc.__v, 1);
            assert(options.session.tx);
            waiting.resolve();
            await resume.promise;
            return update(filter, change, options);
        });
        const pending = kind === "quiz" ? post(submit(), 404) : put([known], 0, 404);
        try {
            await Promise.race([waiting.promise, pending.then(() => assert.fail("Missing parent lock"))]);
            await api(sessionPath(key), "DELETE");
        } finally {
            resume.resolve();
        }
        await pending;
        assert.equal(data.get(Attempt).length + data.get(Progress).length, 0);
    });
}

test("management routes share the 120/min budget across session and global listings", async () => {
    for (let i = 0; i < 120; i++) {
        // Unauthenticated requests are throttled before any controller work.
        await api(i % 2 ? globalPath : progress, "GET", undefined, 401, null);
    }
    const limited = await api(path, "GET", undefined, 429);
    assert.equal(limited.code, "RATE_LIMIT_EXCEEDED");
});
