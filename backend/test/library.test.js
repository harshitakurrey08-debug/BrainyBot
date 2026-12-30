const { test, before, after, beforeEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes } = require("node:crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

// No environment file, database connection or external AI calls in this process.
mock.method(require("dotenv"), "config", () => ({}));
process.env.JWT_SECRET = randomBytes(32).toString("hex");
mongoose.set("bufferCommands", false);
const service = require("../utils/aiService");
let generated;
mock.method(service, "generateAI", async () => generated);
const app = require("../server");
const Subject = require("../models/Subject");
const Session = require("../models/Session");
const User = require("../models/User");

const id = () => new mongoose.Types.ObjectId().toString();
const owner = id(), other = id(), subjectId = id(), sessionId = id();
const token = userId => jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "5m" });
const owned = token(owner), foreign = token(other);
const subjectPath = "/subjects/" + subjectId;
const sessionPath = "/sessions/" + sessionId;
const card = { question: "Question", answer: "A" };
const quiz = { ...card, options: ["A", "B", "C", "D"] };
let server, base, subjects, sessions, pipeline, settings, transactionMode, writes;

before(async () => {
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    base = "http://127.0.0.1:" + server.address().port + "/api";
});
after(() => server.close());

async function request(path, method = "GET", body, status = 200, auth = owned) {
    const headers = { "Content-Type": "application/json" };
    if (auth) headers.Authorization = "Bearer " + auth;
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    const result = await response.json();
    assert.equal(response.status, status, method + " " + path + " " + result.code);
    return result;
}

beforeEach(() => {
    subjects = [{ _id: subjectId, user: owner, name: "Math", normalizedName: "math" }];
    sessions = [{ _id: sessionId, user: owner, type: "summary", inputText: "Old", output: "Original" }];
    writes = [];
    transactionMode = "normal";
    generated = "Response";
});

function matches(item, filter) {
    return Object.entries(filter).every(([key, value]) => {
        if (key === "$or") return value.some(part => matches(item, part));
        if (value instanceof RegExp) return value.test(item[key] || "");
        if (value === null) return item[key] == null;
        if (value?.$ne !== undefined) return item[key] !== value.$ne;
        return String(item[key]) === String(value);
    });
}

// Chainable stand-ins for Mongoose queries. Pipeline expressions are inspected separately.
function query(result) {
    return {
        select() { return this; }, sort() { return this; }, skip() { return this; }, limit() { return this; },
        maxTimeMS() { return this; }, lean() { return result; },
        then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
    };
}
function duplicate(row) {
    return subjects.some(s => s.user === row.user && s.normalizedName === row.normalizedName && s._id !== row._id);
}
for (const [model, rows] of [[Subject, () => subjects], [Session, () => sessions]]) {
    mock.method(model, "create", async values => {
        if (model === Subject && duplicate(values)) throw Object.assign(new Error(), { code: 11000 });
        const row = { ...values, _id: id() };
        rows().push(row);
        return row;
    });
    mock.method(model, "findOne", filter => query(rows().find(item => matches(item, filter))));
    mock.method(model, "countDocuments", filter => query(rows().filter(item => matches(item, filter)).length));
    mock.method(model, "findOneAndUpdate", (filter, update, options) => {
        const row = rows().find(item => matches(item, filter));
        if (model === Subject && row && duplicate({ ...row, ...update.$set })) throw Object.assign(new Error(), { code: 11000 });
        if (options.session) writes.push(["assign", options.session]);
        if (row) Object.assign(row, update.$set);
        return query(row);
    });
    mock.method(model, "findOneAndDelete", async (filter, options) => {
        if (options.session) writes.push(["delete", options.session]);
        const index = rows().findIndex(item => matches(item, filter));
        return index < 0 ? null : rows().splice(index, 1)[0];
    });
}
mock.method(Subject, "find", filter => query(subjects.filter(row => matches(row, filter))));
mock.method(Session, "aggregate", stages => ({
    option(options) {
        pipeline = stages;
        settings = options;
        const rows = sessions.filter(row => matches(row, stages[0].$match));
        const projection = stages.at(-1).$project;
        if (!projection) return rows;
        // Emulate inclusion and preview length only, not MongoDB expression evaluation.
        return rows.map(row => {
            const projected = Object.fromEntries(Object.entries(row).filter(([key]) => projection[key] === 1));
            projected.preview = Array.from(row.inputText.trim()).slice(0, projection.preview.$substrCP[2]).join("");
            return projected;
        });
    },
}));
mock.method(Subject, "updateOne", async (filter, update, options) => {
    assert.equal(update.$inc.assignmentRevision, 1);
    writes.push(["lock", options.session]);
    return { matchedCount: Number(subjects.some(row => matches(row, filter))) };
});
mock.method(Session, "updateMany", async (filter, update, options) => {
    writes.push(["unassign", options.session]);
    const rows = sessions.filter(row => matches(row, filter));
    for (const row of rows) Object.assign(row, update.$set);
    return { modifiedCount: rows.length };
});

mock.method(mongoose.connection, "transaction", async work => {
    if (transactionMode === "unsupported") throw Object.assign(new Error(), { code: 20 });
    return work({ id: id() });
});

test("model defaults, indexes and unknown legacy provenance", async () => {
    const old = Session.hydrate(sessions[0]);
    assert.equal(old.source, undefined);
    assert.equal(old.schemaVersion, undefined);
    assert.equal(old.bookmarked, false);
    assert.equal(old.subject, null);
    assert(Subject.schema.indexes().some(([keys, opts]) => keys.user && keys.normalizedName && opts.unique));
    for (const key of ["subject", "type"]) assert(Session.schema.indexes().some(([keys]) => keys.user && keys[key]));
    await assert.rejects(new Session({ ...sessions[0], schemaVersion: 1.2 }).validate());
});

test("JWT required for both management resources", async () => {
    for (const path of ["/subjects", "/sessions"]) {
        await request(path, "GET", undefined, 401, null);
        await request(path, "POST", {}, 401, "invalid");
    }
});

test("subject creation, literal list search, detail and editing", async () => {
    const { subject } = await request("/subjects", "POST", { name: "  C++  ", color: "teal" }, 201);
    assert.equal(subject.name, "C++");
    assert.equal(subject.normalizedName, undefined);
    const list = await request("/subjects?q=c%2B%2B&limit=500");
    assert.equal(list.pagination.total, 1);
    assert.equal(list.pagination.limit, 100);
    assert.equal((await request(subjectPath)).subject.name, "Math");
    await request(subjectPath, "PATCH", { name: " Modern  Art ", description: "design", color: "rose" });
    assert.equal(subjects[0].normalizedName, "modern art");
    assert.equal(subjects[0].color, "rose");
    await request(subjectPath, "PATCH", { name: "c++" }, 409);
});

test("normalized duplicate detection is per owner", async () => {
    const name = "  \uFF2DATH ";
    await request("/subjects", "POST", { name }, 409);
    await request("/subjects", "POST", { name }, 201, foreign);
    await request("/subjects", "POST", { name: "Data   Science" }, 201);
    await request("/subjects", "POST", { name: "data\tscience" }, 409);
    assert.equal((await request("/subjects")).pagination.total, 2);
});

test("subject inputs reject invalid fields and mutation operators", async () => {
    for (const values of [{ name: " " }, { name: "n".repeat(81) }, { name: [] }, { color: "red" },
        { description: "x".repeat(301) }, { description: {} }, { normalizedName: "a" }, { user: other }, { $set: {} }]) {
        await request("/subjects", "POST", { name: "Valid", ...values }, 400);
    }
    await request(subjectPath, "PATCH", {}, 400);
    await request("/subjects?q[]=a", "GET", undefined, 400);
});

test("ownership enforced on read, edit, delete and assignment in both directions", async () => {
    for (const path of [subjectPath, sessionPath]) {
        await request(path, "GET", undefined, 404, foreign);
        await request(path, "PATCH", path === subjectPath ? { name: "X" } : { title: "X" }, 404, foreign);
        await request(path, "DELETE", undefined, 404, foreign);
    }
    subjects.push({ _id: id(), user: other });
    await request(sessionPath, "PATCH", { subject: subjects[1]._id }, 404);
    await request(sessionPath, "PATCH", { subject: subjects[1]._id }, 404, foreign);
    assert.equal(sessions[0].subject, undefined);
});

test("invalid IDs, unsupported fields, nested operators and metadata limits", async () => {
    for (const path of ["/sessions/bad", "/subjects/" + "z".repeat(24), "/sessions?subject=bogus"]) {
        await request(path, "GET", undefined, 400);
    }
    for (const key of ["type", "user", "meta", "source", "schemaVersion", "inputText", "output", "updatedAt", "createdAt", "_id", "$set"]) {
        await request(sessionPath, "PATCH", { [key]: "bad" }, 400);
    }
    for (const body of [{ title: " " }, { title: "x".repeat(151) }, { bookmarked: "true" }, { subject: { $ne: null } }, [], {}]) {
        await request(sessionPath, "PATCH", body, 400);
    }
    await request(sessionPath, "PATCH", { title: "x".repeat(4200) }, 413);
    await request(subjectPath, "PATCH", { name: "x".repeat(8300) }, 413);
});

test("metadata edits preserve legacy content, assignment and unassignment", async () => {
    const { session } = await request(sessionPath, "PATCH", { title: "  Title ", bookmarked: true, subject: subjectId });
    assert.equal(session.title, "Title");
    assert.equal(session.bookmarked, true);
    assert.equal(session.subject, subjectId);
    assert.equal(session.source, undefined);
    assert.equal(session.output, "Original");
    assert.deepEqual(writes.map(([op]) => op), ["lock", "assign"]);
    assert(writes[0][1] && writes[0][1] === writes[1][1]);
    await request(sessionPath, "PATCH", { subject: null, bookmarked: false });
    assert.equal(sessions[0].subject, null);
    assert.equal(sessions[0].bookmarked, false);
});

test("subject deletion unassigns owned materials only", async () => {
    sessions[0].subject = subjectId;
    sessions.push({ user: other, subject: subjectId });
    const result = await request(subjectPath, "DELETE");
    assert.deepEqual(result, { deletedId: subjectId, unassignedCount: 1 });
    assert.equal(sessions.length, 2);
    assert.equal(sessions[0].subject, null);
    assert.equal(sessions[1].subject, subjectId);
    assert.deepEqual(writes.map(([op]) => op), ["delete", "unassign"]);
    assert(writes[0][1] && writes[0][1] === writes[1][1]);
    await request(sessionPath, "PATCH", { subject: subjectId }, 404);
});

test("assignment and deletion fail closed without transaction support", async () => {
    transactionMode = "unsupported";
    await request(sessionPath, "PATCH", { subject: subjectId }, 503);
    await request(subjectPath, "DELETE", undefined, 503);
    assert.equal(writes.length, 0);
    assert.equal(subjects.length, 1);
});

// Simulate the driver's transient-conflict retry after either operation wins.
// Both operations must actually write the parent in the same transaction as the child.
for (const winner of ["assignment", "deletion"]) {
    test("overlapping transactions with " + winner + " winning", async t => {
        const ready = Promise.withResolvers(), resume = Promise.withResolvers();
        let first = true;
        const conflict = new Error("mock write conflict");
        t.mock.method(mongoose.connection, "transaction", async work => {
            try { return await work({ id: id() }); }
            catch (error) {
                if (error !== conflict) throw error;
                return work({ id: id() });
            }
        });
        const method = winner === "assignment" ? "findOneAndDelete" : "updateOne";
        const original = Subject[method];
        t.mock.method(Subject, method, async (...args) => {
            assert(args.at(-1).session);
            if (first) {
                first = false;
                ready.resolve();
                await resume.promise;
                throw conflict;
            }
            return original(...args);
        });
        const remove = () => request(subjectPath, "DELETE");
        const assign = () => request(sessionPath, "PATCH", { subject: subjectId }, winner === "assignment" ? 200 : 404);
        const waiting = winner === "assignment" ? remove() : assign();
        await Promise.race([ready.promise, waiting.then(() => assert.fail("Missing conflicting write"))]);
        try { await (winner === "assignment" ? assign() : remove()); }
        finally { resume.resolve(); }
        await waiting;
        assert.equal(subjects.length, 0);
        assert.equal(sessions.length, 1);
        assert.equal(sessions[0].subject ?? null, null);
    });
}

test("combined AND filters, regex escaping and compact projection", async () => {
    Object.assign(sessions[0], { title: "A.*[1]", bookmarked: true, subject: subjectId });
    sessions.push({ ...sessions[0], title: "AB1" }, { ...sessions[0], user: other }, { ...sessions[0], type: "ask" });
    const response = await request("/sessions?subject=" + subjectId +
        "&bookmarked=true&type=summary&q=a.*%5B1%5D&view=compact&sort=title_desc");
    assert.equal(response.pagination.total, 1);
    const filter = pipeline[0].$match;
    assert.equal(filter.$or.length, 3);
    assert(filter.$or[2]["meta.attachments.name"].test("A.*[1]"));
    const project = pipeline.at(-1).$project;
    for (const key of ["output", "inputText", "meta", "user"]) assert.equal(project[key], undefined);
    assert.equal(project.preview.$substrCP[2], 180);
    assert.equal(project.displayTitle, 1);
    assert.equal(pipeline[1].$set.displayTitle.$substrCP[2], 150);
    assert.deepEqual(pipeline[2].$sort, { displayTitle: -1, _id: -1 });
    assert.equal(settings.maxTimeMS, 3000);
});

test("compact results omit private source fields and use bounded title/preview expressions", async () => {
    sessions[0].inputText = "x".repeat(25000);
    sessions[0].meta = { customPrompt: "private" };
    const { sessions: [row] } = await request("/sessions?view=compact");
    assert.equal(row.preview.length, 180);
    assert.deepEqual(Object.keys(row).sort(), ["_id", "preview", "type"]);
    const [expression, start, size] = pipeline.at(-2).$set.displayTitle.$substrCP;
    assert.deepEqual([start, size], [0, 150]);
    const { branches, default: fallback } = expression.$switch;
    assert.equal(branches[0].then, "$title");
    assert(branches[1].then.$trim);
    assert(branches[2].then.$arrayElemAt);
    assert.equal(fallback.$concat[2].$dateToString.date, "$createdAt");
});

test("legacy missing fields match unassigned and unbookmarked, full view preserves output", async () => {
    const list = await request("/sessions?subject=unassigned&bookmarked=false");
    assert.deepEqual(list.pagination, { page: 1, limit: 20, total: 1, totalPages: 1, hasMore: false });
    assert.equal(list.sessions[0].output, "Original");
    assert.deepEqual(pipeline[1].$sort, { createdAt: -1, _id: -1 });
    assert.deepEqual(pipeline.at(-1).$set.bookmarked, { $ifNull: ["$bookmarked", false] });
    assert.deepEqual(pipeline.at(-1).$set.subject, { $ifNull: ["$subject", null] });
    assert(!pipeline.some(stage => stage.$project));
});

test("stable sorting and pagination for all session types", async () => {
    for (const type of ["summary", "notes", "quiz", "flashcards", "ask"]) {
        await request("/sessions?type=" + type + "&sort=oldest&page=2&limit=500");
        assert.equal(pipeline[0].$match.type, type);
        assert.deepEqual(pipeline.slice(1, 4), [{ $sort: { createdAt: 1, _id: 1 } }, { $skip: 50 }, { $limit: 50 }]);
    }
    await request("/sessions?sort=title_asc");
    assert.deepEqual(pipeline[2].$sort, { displayTitle: 1, _id: 1 });
});

test("query operators, repeated parameters and unbounded searches rejected", async () => {
    for (const q of ["page=0", "limit=-2", "page=502", "q=" + "x".repeat(101), "q=a&q=b", "q[$ne]=x",
        "bookmarked=1", "sort=__proto__", "view=other", "type=unknown", "user=another"]) {
        await request("/sessions?" + q, "GET", undefined, 400);
    }
});

test("manual creation, detail and deletion retain contracts and manual provenance", async () => {
    const body = { type: "notes", inputText: "input", output: "notes" };
    const { session } = await request("/sessions", "POST", body, 201);
    assert.equal(session.source, "manual");
    assert.equal(session.schemaVersion, 1);
    assert.equal(session.user, owner);
    const path = "/sessions/" + session._id;
    assert.deepEqual((await request(path)).session, session);
    assert.equal((await request(path, "DELETE")).deletedId, session._id);
    await request(path, "GET", undefined, 404);
    await request("/sessions", "POST", { ...body, source: "ai" }, 400);
});

test("valid manual decks and explanation-free legacy quiz questions", async () => {
    for (const [type, item] of [["quiz", quiz], ["flashcards", card]]) {
        const { session } = await request("/sessions", "POST", { type, inputText: "x", output: [item] }, 201);
        assert.deepEqual(session.output, [item]);
        assert.equal(session.source, "manual");
    }
});

test("unsafe manual quiz and deck structures rejected", async () => {
    for (const output of [[], [null], [card], [{ ...quiz, answer: "Z" }], [{ ...quiz, explanation: {} }],
        [{ ...quiz, options: ["A", "a", "B", "C"] }], [{ ...quiz, options: ["A"] }]]) {
        await request("/sessions", "POST", { type: "quiz", inputText: "x", output }, 400);
    }
    for (const output of [[{ question: "Q", answer: " " }], [{}], Array(16).fill(card), { $set: card }]) {
        await request("/sessions", "POST", { type: "flashcards", inputText: "x", output }, 400);
    }
});

test("registration, login and authenticated profile with an in-memory user", async t => {
    let account;
    t.mock.method(User, "findOne", () => query(account));
    t.mock.method(User, "create", async values => (account = { _id: owner, ...values }));
    t.mock.method(User, "findById", key => query(key === owner ? account : null));
    const body = { name: "Learner", email: "TEST@example.invalid", password: randomBytes(12).toString("hex") };
    await request("/auth/register", "POST", body, 201, null);
    assert.notEqual(account.password, body.password);
    const login = await request("/auth/login", "POST", body, 200, null);
    assert.equal(login.user.email, "test@example.invalid");
    const profile = await request("/auth/profile", "GET", undefined, 200, login.token);
    assert.equal(profile.userId, owner);
    assert.equal(profile.user.password, undefined);
});

for (const [route, type, field] of [
    ["summarize", "summary", "summary"], ["notes", "notes", "notes"],
    ["flashcards", "flashcards", "flashcards"], ["quiz", "quiz", "quiz"], ["ask", "ask", "answer"],
]) {
    test("mocked AI " + route + " creates one owner-scoped AI session", async () => {
        const output = type === "quiz" ? Array(3).fill({ ...quiz, explanation: "Reason" }) :
            type === "flashcards" ? Array(3).fill(card) : "Response";
        generated = typeof output === "string" ? output : JSON.stringify(output);
        const response = await request("/ai/" + route, "POST", {
            text: "topic", options: { count: 3 }, customPrompt: "Explain",
            ...(type === "ask" && { history: [{ role: "user", text: "Q" }, { role: "model", text: "A" }] }),
        });
        assert.equal(sessions.length, 2);
        const saved = sessions[1];
        assert.deepEqual(response, { [field]: output, sessionId: saved._id });
        assert.equal(saved.source, "ai");
        assert.equal(saved.schemaVersion, 1);
        assert.equal(saved.type, type);
        assert.equal(saved.user, owner);
        assert.deepEqual(saved.output, output);
        assert.equal(saved.meta.customPrompt, "Explain");
    });
}
