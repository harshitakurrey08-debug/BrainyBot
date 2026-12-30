const mongoose = require("mongoose");

const sessionSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        type: {
            type: String,
            enum: ["summary", "flashcards", "quiz", "notes", "ask"],
            required: true,
        },

        inputText: {
            type: String,
            required: true,
        },

        output: {
            type: mongoose.Schema.Types.Mixed,
            required: true,
        },

        title: { type: String, trim: true, maxlength: 150 },
        subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", default: null },
        bookmarked: { type: Boolean, default: false },
        // No defaults here: missing provenance on historical records stays unknown.
        source: { type: String, enum: ["ai", "manual"], immutable: true },
        schemaVersion: { type: Number, min: 1, validate: Number.isSafeInteger, immutable: true },

        // Optional lightweight metadata (never stores raw file buffers or base64 content).
        meta: {
            type: mongoose.Schema.Types.Mixed,
            default: undefined,
        },
    },
    {
        timestamps: true,
    }
);

// Compound index to speed up user-specific history queries sorted by newest first.
sessionSchema.index({ user: 1, createdAt: -1 });

sessionSchema.index({ user: 1, type: 1, createdAt: -1, _id: -1 });
sessionSchema.index({ user: 1, subject: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model("Session", sessionSchema);
