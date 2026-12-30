const Progress = require("../models/FlashcardProgress");
const { fields, identifier, invalid, MAX_TIME_MS } = require("../utils/library");
const { material, lockMaterial, saveRecord } = require("../utils/studyRecords");

function ownerKey(req) {
    fields(req.query, [], false);
    return { user: req.userId, session: identifier(req.params.id, "session") };
}

async function current(key, session) {
    return await Progress.findOne(key, "-user -__v", { session, maxTimeMS: MAX_TIME_MS }).lean() ??
        { session: key.session, ratings: [], revision: 0, lastReviewedAt: null };
}

exports.get = async (req, res) => {
    const key = ownerKey(req);
    await material(key, "flashcards");
    res.json({ progress: await current(key) });
};

function snapshot(body) {
    fields(body, ["expectedRevision", "ratings"]);
    const { expectedRevision, ratings } = body;
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 ||
        !Array.isArray(ratings) || ratings.length > 15) invalid("Invalid progress snapshot.");
    const seen = new Set();
    for (const rating of ratings) {
        fields(rating, ["cardId", "state"]);
        const { cardId, state } = rating;
        if (!Number.isInteger(cardId) || cardId < 0 || seen.has(cardId) ||
            !["known", "learning"].includes(state)) invalid("Invalid or duplicate card rating.");
        seen.add(cardId);
    }
    return { expectedRevision, ratings: [...ratings].sort((a, b) => a.cardId - b.cardId) };
}

exports.put = async (req, res) => {
    const key = ownerKey(req);
    const { expectedRevision, ratings } = snapshot(req.body);
    const result = await saveRecord(async session => {
        const deck = await material(key, "flashcards", session);
        if (ratings.some(row => row.cardId >= deck.output.length)) invalid("Card outside this deck.");
        const progress = await current(key, session);
        const previous = new Map(progress.ratings.map(row => [row.cardId, row]));
        if (ratings.length === previous.size && ratings.every(row => previous.get(row.cardId)?.state === row.state)) {
            return { progress };
        }
        if (expectedRevision !== progress.revision) return { conflict: true, progress };

        const now = new Date();
        const next = {
            revision: expectedRevision + 1,
            // A reset clears the review date. updatedAt still records the reset itself.
            lastReviewedAt: ratings.length ? now : null,
            ratings: ratings.map(({ cardId, state }) => {
                const old = previous.get(cardId);
                return { cardId, state, reviewedAt: old?.state === state ? old.reviewedAt : now };
            }),
        };
        await lockMaterial(key, "flashcards", session);
        if (!expectedRevision) {
            await Progress.create([{ ...key, ...next }], { session });
        } else {
            const changed = await Progress.updateOne({ ...key, revision: expectedRevision }, { $set: next },
                { session, runValidators: true, maxTimeMS: MAX_TIME_MS });
            if (!changed.matchedCount) return { conflict: true, progress: await current(key, session) };
        }
        return { progress: await current(key, session) };
    });
    if (result.conflict) {
        return res.status(409).json({ code: "STALE_PROGRESS", error: "Progress changed. Reload before editing.", progress: result.progress });
    }
    res.json(result);
};
