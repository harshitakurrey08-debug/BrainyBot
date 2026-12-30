const Subject = require("../models/Subject");
const Session = require("../models/Session");
const {
    fields, identifier, invalid, required, listOptions, pageInfo, transaction, MAX_TIME_MS,
} = require("../utils/library");

const projection = "name description color createdAt updatedAt";

function changes(body, creating = false) {
    fields(body, ["name", "description", "color"]);
    const update = {};
    if (creating || Object.hasOwn(body, "name")) {
        if (typeof body.name !== "string") invalid("A subject name is required.");
        const name = Subject.cleanName(body.name);
        if (!name || name.length > 80) invalid("Name must be 1-80 characters.");
        update.name = name;
        update.normalizedName = name.toLowerCase();
    }
    if (Object.hasOwn(body, "description")) {
        if (typeof body.description !== "string" || body.description.length > 300) invalid("Invalid subject description.");
        update.description = body.description.trim();
    }
    if (Object.hasOwn(body, "color")) {
        if (!Subject.colors.includes(body.color)) invalid("Invalid subject color.");
        update.color = body.color;
    }
    return update;
}

function owned(req) {
    return { _id: identifier(req.params.id, "subject"), user: req.userId };
}

exports.create = async (req, res) => {
    const { _id, name, description, color, createdAt, updatedAt } =
        await Subject.create({ ...changes(req.body, true), user: req.userId });
    res.status(201).json({ subject: { _id, name, description, color, createdAt, updatedAt } });
};

exports.list = async (req, res) => {
    const options = listOptions(req.query, [], 100);
    const filter = { user: req.userId };
    if (options.search) filter.$or = [{ name: options.search }, { description: options.search }];
    const [subjects, total] = await Promise.all([
        Subject.find(filter).select(projection).sort({ normalizedName: 1, _id: 1 })
            .skip(options.skip).limit(options.limit).maxTimeMS(MAX_TIME_MS).lean(),
        Subject.countDocuments(filter).maxTimeMS(MAX_TIME_MS),
    ]);
    res.json({ subjects, pagination: pageInfo(options, total) });
};

exports.get = async (req, res) => {
    const subject = await Subject.findOne(owned(req)).select(projection).maxTimeMS(MAX_TIME_MS).lean();
    res.json({ subject: required(subject, "Subject") });
};

exports.update = async (req, res) => {
    const subject = await Subject.findOneAndUpdate(owned(req), { $set: changes(req.body) },
        { returnDocument: "after", runValidators: true, maxTimeMS: MAX_TIME_MS }).select(projection);
    res.json({ subject: required(subject, "Subject") });
};

exports.remove = async (req, res) => {
    const filter = owned(req);
    const unassignedCount = await transaction(async session => {
        // Delete first to conflict with assignment's revision write, even if no
        // sessions referenced this subject when the transaction started.
        required(await Subject.findOneAndDelete(filter, { session, maxTimeMS: MAX_TIME_MS }), "Subject");
        const result = await Session.updateMany({ user: req.userId, subject: filter._id },
            { $set: { subject: null } }, { session, maxTimeMS: MAX_TIME_MS });
        return result.modifiedCount;
    });
    res.json({ deletedId: filter._id, unassignedCount });
};
