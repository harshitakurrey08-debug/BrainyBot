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
            enum: ["summary", "flashcards", "quiz"],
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
    },
    {
        timestamps: true,
    }
);

// Compound index to speed up user-specific history queries sorted by newest first.
sessionSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("Session", sessionSchema);
