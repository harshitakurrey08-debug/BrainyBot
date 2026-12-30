const mongoose = require("mongoose");

const choice = (values, initial) => ({ type: String, enum: values, default: initial });
const count = { type: Number, min: 3, max: 15, validate: Number.isInteger, default: 5 };
const difficulty = choice(["easy", "medium", "hard"], "medium");
const preferences = {
    learningStyle: choice(["simple", "detailed", "exam_oriented"], "simple"),
    summaryLength: choice(["short", "medium", "detailed"], "medium"),
    notesStyle: choice(["concise", "detailed", "exam_prep"], "detailed"),
    quizDifficulty: difficulty,
    quizCount: count,
    flashcardDifficulty: difficulty,
    flashcardCount: count,
};

const userSchema = new mongoose.Schema(
    {
        preferences,
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        password: {
            type: String,
            required: true
        }
    },
    {
        timestamps: true
    }
);

userSchema.statics.preferenceFields = preferences;
module.exports = mongoose.model("User", userSchema);