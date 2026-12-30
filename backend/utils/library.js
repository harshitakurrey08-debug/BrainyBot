const mongoose = require("mongoose");

const MAX_TIME_MS = 3000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const DEFAULT_PAGE = 1;

class LibraryError extends Error {
    constructor(statusCode, code, message) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
    }
}

function invalid(message, code = "INVALID_INPUT") {
    throw new LibraryError(400, code, message);
}

function fields(value, allowed, requireField = true) {
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        (requireField && !Object.keys(value).length) ||
        Object.keys(value).some(key => !allowed.includes(key))) {
        invalid("Missing or unsupported fields.");
    }
}

function identifier(value, resource) {
    if (typeof value !== "string" || !/^[a-fA-F0-9]{24}$/.test(value)) {
        invalid("Invalid " + resource + " ID format.", "INVALID_" + resource.toUpperCase() + "_ID");
    }
    return new mongoose.Types.ObjectId(value);
}

function required(record, resource) {
    if (!record) throw new LibraryError(404, resource.toUpperCase() + "_NOT_FOUND", resource + " not found.");
    return record;
}

function parsePagination(query = {}, maxLimit = MAX_LIMIT) {
    function positive(key, fallback) {
        const raw = query[key];
        if (raw === undefined) return fallback;
        if (typeof raw !== "string" || !/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
            invalid("Invalid " + key + ".", "INVALID_PAGINATION");
        }
        return Number(raw);
    }
    const page = positive("page", DEFAULT_PAGE);
    const limit = Math.min(positive("limit", DEFAULT_LIMIT), maxLimit);
    const skip = (page - 1) * limit;
    if (skip > 10000) invalid("Page offset exceeds 10,000.", "INVALID_PAGINATION");
    return { page, limit, skip };
}

function listOptions(query, extra = [], maxLimit = MAX_LIMIT) {
    fields(query, ["page", "limit", "q", ...extra], false);
    if (Object.values(query).some(value => typeof value !== "string")) invalid("Expected single query values.");
    const pagination = parsePagination(query, maxLimit);
    let search;
    if (query.q !== undefined) {
        if (query.q.length > 100 || !query.q.trim() || query.q.includes("\0")) invalid("Search must be 1-100 characters.");
        search = new RegExp(query.q.trim().replace(/[.*+?^{}$()|[\]\\]/g, "\\$&"), "i");
    }
    return { ...pagination, search };
}

function pageInfo({ page, limit }, total) {
    const totalPages = Math.ceil(total / limit);
    return { page, limit, total, totalPages, hasMore: page < totalPages };
}

// Requires a replica set or sharded cluster. Never retry outside the transaction.
async function transaction(work) {
    try {
        return await mongoose.connection.transaction(work, { readPreference: "primary", maxCommitTimeMS: MAX_TIME_MS });
    } catch (err) {
        if (err.code === 20 || err.code === 263 || err.codeName === "IllegalOperation") {
            throw new LibraryError(503, "TRANSACTIONS_REQUIRED", "This operation requires database transaction support.");
        }
        throw err;
    }
}

module.exports = {
    LibraryError, invalid, fields, identifier, required, parsePagination, listOptions, pageInfo,
    transaction, MAX_TIME_MS, DEFAULT_LIMIT, DEFAULT_PAGE, MAX_LIMIT,
};
