const Session = require("../models/Session");
const { _validators: validators } = require("../controllers/aiController");
const { AIError } = require("./aiService");
const { required, invalid, transaction, MAX_TIME_MS } = require("./library");

async function material(key, type, session) {
    const filter = { user: key.user, _id: key.session, type };
    const row = required(await Session.findOne(filter, "type title output meta.options.difficulty source",
        { session, maxTimeMS: MAX_TIME_MS }).lean(), "Session");
    const { output } = row;
    if (!Array.isArray(output) || !output.length || output.length > 15 ||
        (type === "quiz" && output.some(q => q?.explanation !== undefined &&
            (typeof q.explanation !== "string" || !q.explanation.trim())))) {
        invalid("This saved material cannot be used for practice.", "INVALID_MATERIAL");
    }
    const parse = type === "quiz" ? validators.parseAndValidateQuiz : validators.parseAndValidateFlashcards;
    try {
        // Historical quizzes may lack explanations. Preserve the original array order.
        row.output = parse(JSON.stringify(output));
    } catch (err) {
        if (!(err instanceof AIError)) throw err;
        invalid("This saved material cannot be used for practice.", "INVALID_MATERIAL");
    }
    return row;
}

// A snapshot read alone cannot prevent orphaned records. Every dependent write
// also writes the parent in this transaction, conflicting with concurrent deletion.
async function lockMaterial(key, type, session) {
    const result = await Session.updateOne({ user: key.user, _id: key.session, type },
        { $inc: { __v: 1 } }, { session, timestamps: false, maxTimeMS: MAX_TIME_MS });
    required(result.matchedCount, "Session");
}

// A unique-index race aborts the transaction. Re-read once in a fresh transaction
// so the winner can be compared with the request, including across different quizzes.
async function saveRecord(work) {
    try {
        return await transaction(work);
    } catch (err) {
        if (err.code !== 11000) throw err;
        return transaction(work);
    }
}

module.exports = { material, lockMaterial, saveRecord };
