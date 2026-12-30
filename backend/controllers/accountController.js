const User = require("../models/User");
const { fields, identifier, invalid, required, MAX_TIME_MS } = require("../utils/library");
const { validName } = require("./authController")._validators;

const rules = User.preferenceFields;
const keys = Object.keys(rules);
const defaults = Object.fromEntries(keys.map(key => [key, rules[key].default]));

function changes(body) {
    if (body?.reset === true) {
        fields(body, ["reset"]);
        return { preferences: defaults };
    }
    fields(body, keys);
    const update = {};
    for (const [key, value] of Object.entries(body)) {
        const rule = rules[key];
        const valid = rule.enum ? rule.enum.includes(value)
            : Number.isInteger(value) && value >= rule.min && value <= rule.max;
        if (!valid) invalid("Invalid " + key + ".");
        // Independent fields can be updated concurrently without replacing other settings.
        update["preferences." + key] = value;
    }
    return update;
}

async function account(req, projection, update) {
    fields(req.query, [], false);
    const filter = { _id: identifier(req.userId, "user") };
    const query = update
        ? User.findOneAndUpdate(filter, { $set: update }, { runValidators: true, returnDocument: "after" })
        : User.findOne(filter);
    return required(await query.select(projection).maxTimeMS(MAX_TIME_MS).lean(), "User");
}

exports.preferences = async (req, res) => {
    const update = req.method === "PATCH" ? changes(req.body) : null;
    if (!update && req.body !== undefined) fields(req.body, [], false);
    const user = await account(req, "preferences", update);
    const preferences = Object.fromEntries(keys.map(key => [key, user.preferences?.[key] ?? defaults[key]]));
    res.json({ preferences });
};

exports.profile = async (req, res) => {
    fields(req.body, ["name"]);
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    if (!validName(name)) invalid("Name must be between 2 and 100 characters.", "INVALID_NAME");
    const user = await account(req, "name email createdAt", { name });
    res.json({ user: { id: user._id, name: user.name, email: user.email, createdAt: user.createdAt } });
};
