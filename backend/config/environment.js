const { isIP } = require("node:net");
const { mongo } = require("mongoose");

const localOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];

function isFrontendOrigin(value) {
    try {
        const { origin, protocol, hostname, port } = new URL(value);
        // Require canonical HTTPS DNS origins. Reject normalized paths, IP literals
        // (including alternate loopback spellings), credentials and empty ports.
        return protocol === "https:" && value === origin && port !== "0" &&
            hostname.length <= 253 && hostname.includes(".") && !isIP(hostname) &&
            !hostname.endsWith(".localhost") &&
            hostname.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
    } catch {
        return false;
    }
}

function allowedOrigins(env) {
    const raw = env.CORS_ORIGIN?.trim();
    const origins = raw ? raw.split(",").map(item => item.trim()) : [];
    if (env.NODE_ENV === "production") {
        return origins.every(isFrontendOrigin) ? origins : [];
    }
    return raw ? origins.filter(Boolean) : localOrigins;
}

function validSecret(value) {
    // Encoding and placeholder checks cannot establish how the key was generated.
    return /^(?:[a-f0-9]{2}){32,}$/i.test(value) &&
        new Set(value.toLowerCase()).size >= 8 &&
        !/^(.+)\1+$/i.test(value);
}

function validateEnvironment(env) {
    const production = env.NODE_ENV === "production";
    const invalid = [];
    const uri = env.MONGO_URI?.trim();
    if (!uri) invalid.push("MONGO_URI");
    else if (production) {
        try {
            // Parse with the installed driver without opening a connection.
            new mongo.MongoClient(uri);
        } catch {
            invalid.push("MONGO_URI");
        }
    }
    if (!env.JWT_SECRET?.trim() || (production && !validSecret(env.JWT_SECRET))) {
        invalid.push("JWT_SECRET");
    }
    if (production) {
        const placeholder = /^(?:your[_-]|replace[_-]|example$|placeholder$|changeme$|undefined$|null$)/i;
        const key = env.GEMINI_API_KEY?.trim();
        const model = env.GEMINI_MODEL?.trim();
        if (!key || /\s/.test(key) || placeholder.test(key)) invalid.push("GEMINI_API_KEY");
        if (!model || !/^(?:models\/)?[\w.-]+$/.test(model) || placeholder.test(model)) {
            invalid.push("GEMINI_MODEL");
        }
        if (!allowedOrigins(env).length) invalid.push("CORS_ORIGIN");
    }
    const port = env.PORT ?? (production ? "" : "5000");
    if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) invalid.push("PORT");
    return { invalid, port: Number(port), production };
}

module.exports = { validateEnvironment, allowedOrigins };
