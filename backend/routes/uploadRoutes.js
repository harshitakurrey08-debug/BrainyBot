const express = require("express");
const path = require("path");
const multer = require("multer");
const { PDFParse } = require("pdf-parse");
const authMiddleware = require("../middleware/authMiddleware");
const { cleanText } = require("../utils/textProcessor");
const { MAX_INPUT_CHARS } = require("../utils/aiService");

const router = express.Router();

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_TYPES = {
    ".pdf": "application/pdf",
    ".txt": "text/plain",
};

function createUploadError(message, code = "INVALID_FILE", statusCode = 400) {
    const err = new Error(message);
    err.statusCode = statusCode;
    err.code = code;
    return err;
}

function getSafeExtension(originalname) {
    if (typeof originalname !== "string") {
        return "";
    }
    return path.extname(path.basename(originalname)).toLowerCase();
}

function isValidPdfBuffer(buffer) {
    // Per PDF spec, %PDF- header must appear within the first 1024 bytes.
    const headerSlice = buffer.subarray(0, Math.min(buffer.length, 1024));
    return headerSlice.includes(Buffer.from("%PDF-"));
}

function isValidTextBuffer(buffer) {
    // Reject buffers containing null bytes (likely disguised binary files).
    return !buffer.includes(0x00);
}

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_UPLOAD_BYTES,
        files: 1,
    },
    fileFilter: (req, file, cb) => {
        const ext = getSafeExtension(file.originalname);
        const expectedMime = ALLOWED_TYPES[ext];

        if (!expectedMime || file.mimetype !== expectedMime) {
            return cb(
                createUploadError(
                    "Only valid PDF (.pdf) and TXT (.txt) files are allowed.",
                    "UNSUPPORTED_FILE_TYPE",
                    400
                )
            );
        }

        return cb(null, true);
    },
});

router.post("/upload", authMiddleware, upload.single("file"), async (req, res, next) => {
    let parser = null;

    try {
        if (!req.file) {
            return res.status(400).json({
                error: "Please upload a PDF or TXT file.",
                code: "NO_FILE",
            });
        }

        if (!req.file.buffer || req.file.buffer.length === 0) {
            return res.status(400).json({
                error: "The uploaded file is empty.",
                code: "EMPTY_FILE",
            });
        }

        const ext = getSafeExtension(req.file.originalname);
        let rawText = "";

        if (ext === ".pdf" && req.file.mimetype === "application/pdf") {
            if (!isValidPdfBuffer(req.file.buffer)) {
                return res.status(400).json({
                    error: "The uploaded file is not a valid PDF document.",
                    code: "CORRUPTED_FILE",
                });
            }

            try {
                parser = new PDFParse({ data: req.file.buffer });
                const data = await parser.getText();
                rawText = typeof data?.text === "string" ? data.text : "";
            } catch {
                return res.status(400).json({
                    error: "The uploaded PDF appears to be corrupted or unreadable.",
                    code: "CORRUPTED_FILE",
                });
            }
        } else if (ext === ".txt" && req.file.mimetype === "text/plain") {
            if (!isValidTextBuffer(req.file.buffer)) {
                return res.status(400).json({
                    error: "The uploaded TXT file contains invalid binary content.",
                    code: "CORRUPTED_FILE",
                });
            }
            rawText = req.file.buffer.toString("utf-8");
        } else {
            return res.status(400).json({
                error: "Only valid PDF (.pdf) and TXT (.txt) files are allowed.",
                code: "UNSUPPORTED_FILE_TYPE",
            });
        }

        const cleanedText = cleanText(rawText);

        if (!cleanedText) {
            return res.status(400).json({
                error: "No readable text could be extracted from the uploaded file. Scanned or image-only PDFs are not supported yet.",
                code: "NO_TEXT_EXTRACTED",
            });
        }

        if (cleanedText.length > MAX_INPUT_CHARS) {
            return res.status(400).json({
                error: `Extracted text is too long (${cleanedText.length} characters). Maximum allowed for AI generation is ${MAX_INPUT_CHARS} characters. Please upload a smaller section of your notes.`,
                code: "INPUT_TOO_LONG",
                charCount: cleanedText.length,
                maxChars: MAX_INPUT_CHARS,
            });
        }

        const safeFilename = path.basename(req.file.originalname || "upload");

        return res.json({
            filename: safeFilename,
            text: cleanedText,
            charCount: cleanedText.length,
        });
    } catch (err) {
        return next(err);
    } finally {
        if (parser) {
            try {
                await parser.destroy();
            } catch {
                // Ignore cleanup failure so it does not mask the primary response.
            }
        }
    }
});

router._helpers = {
    MAX_UPLOAD_BYTES,
    isValidPdfBuffer,
    isValidTextBuffer,
    getSafeExtension,
};

module.exports = router;
