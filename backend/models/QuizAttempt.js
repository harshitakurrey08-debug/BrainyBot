const { Schema, model } = require("mongoose");

const integer = (min, max) => ({ type: Number, required: true, min, max, validate: Number.isSafeInteger });
const outcome = new Schema({
    questionId: integer(0, 14),
    selectedOption: { type: Number, default: null, min: 0, max: 3, validate: value => value === null || Number.isInteger(value) },
    correctOption: integer(0, 3),
    status: { type: String, required: true, enum: ["correct", "incorrect", "unanswered"] },
    flagged: { type: Boolean, required: true },
}, { _id: false });

const schema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    session: { type: Schema.Types.ObjectId, ref: "Session", required: true },
    attemptId: { type: String, required: true, maxlength: 43 },
    mode: { type: String, required: true, enum: ["practice", "exam"] },
    attemptKind: { type: String, required: true, enum: ["full", "targeted"] },
    parentAttempt: { type: Schema.Types.ObjectId, ref: "QuizAttempt", default: null },
    difficulty: { type: String, required: true, enum: ["easy", "medium", "hard", "unspecified"] },
    total: integer(1, 15),
    correct: integer(0, 15),
    incorrect: integer(0, 15),
    unanswered: integer(0, 15),
    scorePercent: integer(0, 100),
    accuracy: integer(0, 100),
    durationMs: integer(0, 86400000),
    expired: { type: Boolean, required: true },
    completedAt: { type: Date, required: true, default: Date.now },
    outcomes: { type: [outcome], validate: rows => rows.length > 0 && rows.length <= 15 },
}, { timestamps: true });

schema.index({ user: 1, attemptId: 1 }, { unique: true });
schema.index({ user: 1, completedAt: -1, _id: -1 });
schema.index({ user: 1, session: 1, completedAt: -1, _id: -1 });

module.exports = model("QuizAttempt", schema);
