const mongoose = require("mongoose");

let listenersRegistered = false;
let connectedOnce = false;

const categories = new Map([
    [18, "AUTHENTICATION"],
    ...["ENOTFOUND", "EAI_AGAIN", "ENODATA", "ESERVFAIL", "EREFUSED"].map(code => [code, "DNS"]),
    ...["ERR_TLS_CERT_ALTNAME_INVALID", "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID",
        "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
        "SELF_SIGNED_CERT_IN_CHAIN", "DEPTH_ZERO_SELF_SIGNED_CERT",
        "ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR", "ERR_SSL_WRONG_VERSION_NUMBER",
        "ERR_SSL_SSLV3_ALERT_HANDSHAKE_FAILURE"].map(code => [code, "TLS"]),
]);
const otherCodes = new Set([8000, "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENETUNREACH", "EHOSTUNREACH"]);

function diagnostic(error) {
    // Selection errors can wrap individual server failures. Never stringify error objects.
    const pending = [error];
    const seen = new Set();
    let category = "OTHER";
    let code;
    for (const current of pending) {
        if (!current || typeof current !== "object" || seen.has(current)) continue;
        seen.add(current);
        const value = current.code;
        if (categories.has(value)) return categories.get(value) + " code=" + value;
        if (current.codeName === "AuthenticationFailed") return "AUTHENTICATION";
        // Atlas code 8000 alone is not specific to authentication.
        if (value === 8000 && typeof current.message === "string" &&
            /^bad auth : authentication failed\b/i.test(current.message)) {
            return "AUTHENTICATION code=8000";
        }
        if (["querySrv", "queryTxt", "getaddrinfo"].includes(current.syscall)) {
            return value === "ETIMEDOUT" ? "DNS code=ETIMEDOUT" : "DNS";
        }
        if (["MongoServerSelectionError", "MongooseServerSelectionError"].includes(current.name)) {
            category = "SERVER_SELECTION_TIMEOUT";
        }
        if (otherCodes.has(value)) code = value;
        pending.push(current.cause, current.reason);
        if (current.servers instanceof Map) {
            for (const server of current.servers.values()) pending.push(server?.error);
        }
    }
    return code === undefined ? category : category + " code=" + code;
}

function logConnectionError(error) {
    let label = "OTHER";
    try {
        label = diagnostic(error);
    } catch {
        // Malformed error properties must never expose exception details.
    }
    console.error("[MongoDB] Connection error: " + label);
}

const connectDB = async () => {
    const mongoUri = (process.env.MONGO_URI || "").trim();

    if (!mongoUri) {
        throw new Error("MONGO_URI is not configured in environment variables.");
    }

    if (!listenersRegistered) {
        mongoose.connection.on("error", error => {
            // Initial failures are logged synchronously before shutdown below.
            if (connectedOnce) logConnectionError(error);
        });
        listenersRegistered = true;
    }

    try {
        await mongoose.connect(mongoUri, { family: 4 });
        connectedOnce = true;
    } catch (error) {
        logConnectionError(error);
        throw error;
    }
    console.log("MongoDB connected successfully");
};

module.exports = connectDB;
