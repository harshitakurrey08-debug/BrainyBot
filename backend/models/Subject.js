const mongoose = require("mongoose");

const COLORS = ["sage", "forest", "blue", "violet", "amber", "rose", "teal", "slate"];

function cleanName(name) {
    return name.normalize("NFKC").trim().replace(/\s+/gu, " ");
}

const subjectSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    name: { type: String, required: true, maxlength: 80 },
    normalizedName: { type: String, required: true, select: false },
    description: { type: String, trim: true, maxlength: 300 },
    color: { type: String, enum: COLORS, default: "sage" },
    // Assignment and deletion must contend on the same document.
    assignmentRevision: { type: Number, default: 0, select: false },
}, { timestamps: true });

subjectSchema.index({ user: 1, normalizedName: 1 }, { unique: true });
subjectSchema.statics.cleanName = cleanName;
subjectSchema.statics.colors = COLORS;

module.exports = mongoose.model("Subject", subjectSchema);
