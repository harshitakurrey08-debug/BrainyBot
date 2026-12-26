/**
 * Cleans extracted study text while preserving paragraphs, headings, and line structure.
 *
 * @param {string} text - Raw extracted or pasted text.
 * @returns {string} Cleaned text, or empty string for invalid input.
 */
exports.cleanText = (text) => {
    if (typeof text !== "string" || !text) {
        return "";
    }

    return text
        // Normalize Windows and legacy Mac line endings to Unix newlines.
        .replace(/\r\n?/g, "\n")
        // Remove non-printable ASCII control characters (keep \n and \t).
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
        // Normalize spaces/tabs/non-breaking spaces per line without destroying line breaks.
        .split("\n")
        .map((line) => line.replace(/[ \t\u00A0]+/g, " ").trim())
        .join("\n")
        // Collapse 3+ consecutive blank lines into a single paragraph break.
        .replace(/\n{3,}/g, "\n\n")
        .trim();
};
