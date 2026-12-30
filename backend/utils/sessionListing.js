const { identifier, invalid, listOptions, MAX_TIME_MS } = require("./library");
const Session = require("../models/Session");

const VALID_SESSION_TYPES = new Set(Session.schema.path("type").enumValues);
const sorts = {
    newest: { createdAt: -1, _id: -1 },
    oldest: { createdAt: 1, _id: 1 },
    title_asc: { displayTitle: 1, _id: 1 },
    title_desc: { displayTitle: -1, _id: -1 },
};

// Evaluate legacy fallbacks in MongoDB so title sorting happens before pagination.
const input = { $trim: { input: { $ifNull: ["$inputText", ""] } } };
const attachment = { $arrayElemAt: [
    { $cond: [{ $isArray: "$meta.attachments" }, "$meta.attachments.name", []] }, 0,
] };
const fallback = { $concat: [
    "$type", " ", { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", onNull: "" } },
] };
const displayTitle = { $substrCP: [{ $switch: {
    branches: [
        { case: { $gt: ["$title", ""] }, then: "$title" },
        { case: { $and: [
            { $ne: [input, ""] },
            { $not: [{ $regexMatch: { input, regex: /^\[(Attached|File):/i } }] },
        ] }, then: input },
        { case: { $and: [{ $eq: [{ $type: attachment }, "string"] }, { $ne: [attachment, ""] }] }, then: attachment },
    ],
    default: fallback,
} }, 0, 150] };

function listing(user, query) {
    const options = listOptions(query, ["type", "subject", "bookmarked", "sort", "view"]);
    // Aggregation pipelines do not cast identifiers through the model schema.
    const filter = { user: identifier(user, "user") };
    if (query.type !== undefined) {
        if (!VALID_SESSION_TYPES.has(query.type)) invalid("Invalid session type.", "INVALID_SESSION_TYPE");
        filter.type = query.type;
    }
    if (query.subject !== undefined) {
        filter.subject = query.subject === "unassigned" ? null : identifier(query.subject, "subject");
    }
    if (query.bookmarked !== undefined) {
        if (!["true", "false"].includes(query.bookmarked)) invalid("Invalid bookmark filter.");
        filter.bookmarked = query.bookmarked === "true" ? true : { $ne: true };
    }
    if (options.search) {
        filter.$or = ["title", "inputText", "meta.attachments.name"].map(key => ({ [key]: options.search }));
    }
    const sort = query.sort ?? "newest";
    if (!Object.hasOwn(sorts, sort)) invalid("Invalid sort.");
    if (!["full", "compact"].includes(query.view ?? "full")) invalid("Invalid view.");

    const pipeline = [{ $match: filter }];
    const byTitle = sort.startsWith("title_");
    if (byTitle) pipeline.push({ $set: { displayTitle } });
    pipeline.push({ $sort: sorts[sort] }, { $skip: options.skip }, { $limit: options.limit });
    pipeline.push({ $set: {
        ...(byTitle ? {} : { displayTitle }),
        subject: { $ifNull: ["$subject", null] },
        bookmarked: { $ifNull: ["$bookmarked", false] },
    } });
    if (query.view === "compact") {
        pipeline.push({ $project: {
            _id: 1, type: 1, title: 1, displayTitle: 1, subject: 1, bookmarked: 1,
            source: 1, schemaVersion: 1, createdAt: 1, updatedAt: 1,
            preview: { $substrCP: [input, 0, 180] },
        } });
    }
    const settings = { maxTimeMS: MAX_TIME_MS };
    if (byTitle) settings.collation = { locale: "en", strength: 2 };
    return { filter, options, pipeline, settings };
}

module.exports = { listing, VALID_SESSION_TYPES, displayTitle };
