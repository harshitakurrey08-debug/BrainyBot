const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes } = require("node:crypto");
const observe = require("../config/proxyDiagnostics");

const start = Date.UTC(2030, 0, 1);
const until = "2030-01-01T00:15:00Z";
const probe = { "x-brainybot-probe": "1" };
function request(extra = {}) {
    const headers = { ...probe, ...extra };
    return { method: "GET", headers, rawHeaders: Object.entries(headers).flat(),
        socket: { remoteAddress: "10.0.0.1" } };
}
function capture(flag = until) {
    const lines = [];
    let time = start;
    const run = observe(flag, () => time, line => lines.push(line));
    return { run, lines, advance: ms => { time += ms; },
        event: i => JSON.parse(lines[i].slice("[ProxyProbe] ".length)) };
}

test("disabled by default, invalid, expired and distant deadlines fail closed", () => {
    for (const flag of [undefined, "", "true", "2030-01-01T00:00:00Z",
        "2030-01-01T00:15:01Z", "2030-01-01T00:10:00", "invalid"]) {
        let count = 0;
        observe(flag, () => start, () => count++)(request());
        assert.equal(count, 0);
    }
});

test("deadline is exclusive and expiration is irreversible", () => {
    const c = capture();
    c.advance(899999);
    c.run(request());
    c.advance(1);
    c.run(request());
    c.advance(-1000);
    c.run(request());
    assert.equal(c.lines.length, 1);
});

test("only marked GETs count, capped at 20", () => {
    const c = capture();
    c.run(request({ "x-brainybot-probe": "1, 1" }));
    c.run({ ...request(), method: "HEAD" });
    c.run({ ...request(), headers: {} });
    assert.equal(c.lines.length, 0);
    for (let i = 0; i < 25; i++) c.run(request());
    assert.equal(c.lines.length, 20);
});

test("labels link equivalent addresses only within one observer", () => {
    const req = request({ "x-forwarded-for": "::ffff:10.0.0.1, 2001:0db8::33, 192.0.2.11, fd00::1",
        "cf-connecting-ip": "2001:db8::33", "x-real-ip": "8.8.8.8" });
    const a = capture(), b = capture();
    a.run(req);
    a.run(req);
    b.run(req);
    const e = a.event(0);
    assert.deepEqual(e, a.event(1));
    assert.notEqual(e.peer.id, b.event(0).peer.id);
    assert.match(e.peer.id, /^[a-f0-9]{24}$/);
    assert.deepEqual(e.peer, e.xff[0]);
    assert.deepEqual(e.cf[0], e.xff[1]);
    assert.notEqual(e.peer.id, e.cf[0].id);
    assert.deepEqual(e.xff.map(x => x.marker), [false, true, true, false]);
    assert.deepEqual(e.xff.map(x => x.family), [4, 6, 4, 6]);
    assert.deepEqual(e.xff.map(x => x.scope), ["private", "special", "special", "private"]);
    assert.equal(e.real[0].scope, "public-candidate");
});

test("missing, repeated, malformed and oversized fields produce bounded labels", () => {
    const c = capture();
    c.run(request());
    assert.equal(c.event(0).xff, "missing");
    const req = request({ "x-forwarded-for": "a,b", "cf-connecting-ip": "x".repeat(513),
        "x-real-ip": "fe80::1%eth0" });
    req.rawHeaders.push("X-Forwarded-For", "b");
    c.run(req);
    assert.equal(c.event(1).xff, "duplicate");
    assert.equal(c.event(1).cf, "oversized");
    assert.deepEqual(c.event(1).real, ["invalid"]);
    c.run(request({ "x-forwarded-for": ",".repeat(8), "cf-connecting-ip": "a,b" }));
    assert.equal(c.event(2).xff, "too-many");
    assert.equal(c.event(2).cf, "too-many");
});

test("only fixed fields and pseudonyms survive synthetic credential inputs", () => {
    const c = capture();
    const secret = "synthetic-secret";
    c.run(request({ authorization: "Bearer " + secret, cookie: "session=" + secret,
        "x-forwarded-for": "192.0.2.11, mongodb://fixture:" + secret + "@example.invalid",
        "x-forwarded-proto": secret, "x-forwarded-host": secret, forwarded: secret,
        "cf-connecting-ip": secret, "x-real-ip": secret }));
    const e = c.event(0);
    assert.deepEqual(Object.keys(e), ["peer", "xff", "cf", "real", "forwarded", "proto", "host"]);
    assert.equal(e.xff[1], "invalid");
    assert.equal(/synthetic|mongodb|fixture|192\.0|10\.0|Bearer|session=|2030-/.test(c.lines[0]), false);
    c.run({ get headers() { throw new Error(secret); }, method: "GET" });
    c.run(request());
    assert.equal(c.lines.length, 1);
    assert.doesNotThrow(() => observe(until, () => start, () => { throw new Error(secret); })(request()));
});

test("production validation accepts the optional diagnostic flag", () => {
    const { validateEnvironment } = require("../config/environment");
    const env = { NODE_ENV: "production", PORT: "8080", CORS_ORIGIN: "https://app.example.org",
        JWT_SECRET: randomBytes(32).toString("hex"), MONGO_URI: "mongodb://localhost/test",
        GEMINI_API_KEY: "fixture-value", GEMINI_MODEL: "fixture-model" };
    assert.deepEqual(validateEnvironment(env).invalid, []);
    assert.deepEqual(validateEnvironment({ ...env, PROXY_DIAGNOSTICS_UNTIL: until }).invalid, []);
});

test("only health emits events and keeps identical 503/200 responses and proxy trust", async t => {
    const mongoose = require("mongoose");
    const lines = [];
    t.mock.method(console, "info", line => lines.push(line));
    const previous = process.env.PROXY_DIAGNOSTICS_UNTIL;
    process.env.PROXY_DIAGNOSTICS_UNTIL = new Date(Date.now() + 60000).toISOString().replace(/\.\d+Z$/, "Z");
    let app;
    try {
        app = require("../server");
    } finally {
        if (previous === undefined) delete process.env.PROXY_DIAGNOSTICS_UNTIL;
        else process.env.PROXY_DIAGNOSTICS_UNTIL = previous;
    }
    assert.equal(app.get("trust proxy"), false);
    const server = app.listen(0, "127.0.0.1");
    t.after(() => { server.close(); app.locals.ready = false; });
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port;
    await (await fetch(base + "/", { headers: probe })).text();
    assert.equal(lines.length, 0);
    let state = 0;
    Object.defineProperty(mongoose.connection, "readyState", { configurable: true, get: () => state });
    t.after(() => { delete mongoose.connection.readyState; });
    for (const [ready, connected] of [[false, 1], [true, 0], [true, 1]]) {
        state = connected;
        app.locals.ready = ready;
        const expected = ready && connected === 1;
        for (const headers of [{}, probe]) {
            const r = await fetch(base + "/health", { headers });
            assert.equal(r.status, expected ? 200 : 503);
            assert.equal(r.headers.get("cache-control"), "no-store");
            assert.equal(await r.text(), JSON.stringify({ ready: expected }));
            assert.equal([...r.headers.keys()].some(k => /probe|diagnostic/.test(k)), false);
        }
    }
    assert.equal(lines.length, 3);
});
