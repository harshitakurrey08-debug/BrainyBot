const { Schema, model } = require("mongoose");

const rating = new Schema({
    cardId: { type: Number, required: true, min: 0, max: 14, validate: Number.isSafeInteger },
    state: { type: String, required: true, enum: ["known", "learning"] },
    reviewedAt: { type: Date, required: true },
}, { _id: false });

const schema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    session: { type: Schema.Types.ObjectId, ref: "Session", required: true },
    ratings: { type: [rating], validate: rows => rows.length <= 15 },
    revision: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    lastReviewedAt: { type: Date, default: null },
}, { timestamps: true });

schema.index({ user: 1, session: 1 }, { unique: true });
schema.index({ user: 1, lastReviewedAt: -1 });

module.exports = model("FlashcardProgress", schema);
