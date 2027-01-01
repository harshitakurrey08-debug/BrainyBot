const { createHmac, randomBytes } = require("node:crypto");
const { isIP, SocketAddress } = require("node:net");

const WINDOW_MS = 15 * 60 * 1000;
const MAX_EVENTS = 20;
const markers = new Set(["192.0.2.11", "198.51.100.22", "2001:db8::33"]);

// Coarse diagnostic categories only. Never use these to establish trust.
function scope(ip, family) {
    if (family === 6) {
        if (/^f[cd]/.test(ip)) return "private";
        return /^[23]...:/.test(ip) && !/^2001:db8:/.test(ip) ? "public-candidate" : "special";
    }
    const [a, b, c] = ip.split(".").map(Number);
    if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return "private";
    if (a === 0 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
        (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0 && c <= 2) ||
        (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
        (a === 203 && b === 0 && c === 113)) return "special";
    return "public-candidate";
}

function describe(value, key) {
    if (typeof value !== "string" || value.length > 45 || value.includes("%")) return "invalid";
    let family = isIP(value);
    if (!family) return "invalid";
    let ip = value;
    if (family === 6) {
        ip = new SocketAddress({ address: value, family: "ipv6" }).address;
        if (ip.startsWith("::ffff:") && isIP(ip.slice(7)) === 4) {
            ip = ip.slice(7);
            family = 4;
        }
    }
    const id = createHmac("sha256", key).update(ip).digest("hex").slice(0, 24);
    return { family, scope: scope(ip, family), marker: markers.has(ip), id };
}

function summarize(req, key) {
    const headers = req.headers;
    function addresses(name, limit) {
        const value = headers[name];
        if (value === undefined) return "missing";
        if (typeof value !== "string" || value.length > 512) return "oversized";
        // Check duplicates before relying on Node's comma-joined header representation.
        let count = 0;
        for (let i = 0; i < req.rawHeaders.length; i += 2) {
            if (req.rawHeaders[i].toLowerCase() === name && ++count > 1) return "duplicate";
        }
        const parts = value.split(",", limit + 1);
        if (parts.length > limit) return "too-many";
        return parts.map(part => describe(part.trim(), key));
    }
    return {
        peer: describe(req.socket.remoteAddress, key),
        xff: addresses("x-forwarded-for", 8),
        cf: addresses("cf-connecting-ip", 1),
        real: addresses("x-real-ip", 1),
        forwarded: Object.hasOwn(headers, "forwarded"),
        proto: Object.hasOwn(headers, "x-forwarded-proto"),
        host: Object.hasOwn(headers, "x-forwarded-host"),
    };
}

// Absolute UTC deadline prevents a restart from renewing an expired flag.
module.exports = function createObserver(until, now = Date.now, write = console.info) {
    const disabled = () => {};
    if (typeof until !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(until)) return disabled;
    const deadline = Date.parse(until);
    const duration = deadline - now();
    if (!(duration > 0 && duration <= WINDOW_MS) ||
        new Date(deadline).toISOString() !== until.replace("Z", ".000Z")) return disabled;

    let key;
    let remaining = MAX_EVENTS;
    function stop() {
        remaining = 0;
        key?.fill(0);
        key = undefined;
    }
    const timer = setTimeout(stop, duration).unref();
    return req => {
        if (!remaining) return;
        try {
            if (now() >= deadline) return stop();
            // Skip routine health checks. This public marker is not authentication.
            if (req.method !== "GET" || req.headers["x-brainybot-probe"] !== "1") return;
            remaining--;
            key ??= randomBytes(32);
            write("[ProxyProbe] " + JSON.stringify(summarize(req, key)));
        } catch {
            // Fail closed without affecting readiness or logging exception details.
            stop();
        } finally {
            if (!remaining) {
                clearTimeout(timer);
                stop();
            }
        }
    };
};
