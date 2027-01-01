const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const connectDB = require("../config/db");

test("MongoDB diagnostics emit only fixed categories and allowed codes", async t => {
    const dummy = "mongodb://dummy:dummy-password@example.invalid/test";
    const previous = process.env.MONGO_URI;
    process.env.MONGO_URI = dummy;
    t.after(() => {
        if (previous === undefined) delete process.env.MONGO_URI;
        else process.env.MONGO_URI = previous;
    });
    let failure;
    let listener;
    t.mock.method(mongoose.connection, "on", (event, callback) => {
        if (event === "error") listener = callback;
    });
    t.mock.method(mongoose, "connect", async () => {
        if (failure) throw failure;
    });
    const output = [];
    t.mock.method(console, "error", (...args) => output.push(args));
    t.mock.method(console, "log", () => {});
    const topology = { servers: new Map([[dummy, { error: { cause: { code: "ENOTFOUND" } } }]]) };
    const cyclic = new Error(dummy);
    cyclic.cause = cyclic;
    for (const [fields, expected] of [
        [{ code: 18 }, "AUTHENTICATION code=18"],
        [{ code: 8000, message: "bad auth : authentication failed " + dummy }, "AUTHENTICATION code=8000"],
        [{ code: 8000 }, "OTHER code=8000"],
        [{ name: "MongooseServerSelectionError", reason: topology }, "DNS code=ENOTFOUND"],
        [{ syscall: "querySrv", code: "ETIMEDOUT" }, "DNS code=ETIMEDOUT"],
        [{ name: "MongoServerSelectionError" }, "SERVER_SELECTION_TIMEOUT"],
        [{ cause: { code: "CERT_HAS_EXPIRED" } }, "TLS code=CERT_HAS_EXPIRED"],
        [{ code: "ECONNREFUSED" }, "OTHER code=ECONNREFUSED"],
        [{ name: dummy, code: dummy, cause: cyclic }, "OTHER"],
        [{ code: { toString: () => dummy } }, "OTHER"],
        [{ cause: { get code() { throw new Error(dummy); } } }, "OTHER"],
    ]) {
        failure = Object.assign(new Error(dummy), fields);
        await assert.rejects(connectDB(), error => error === failure);
        listener(failure);
        assert.deepEqual(output.splice(0), [["[MongoDB] Connection error: " + expected]]);
    }
    failure = null;
    await connectDB();
    listener(new Error(dummy));
    assert.deepEqual(output, [["[MongoDB] Connection error: OTHER"]]);
});
