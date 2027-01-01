const path = require("path");
const multer = require("multer");
const { createPartFromBase64 } = require("@google/genai");
const { cleanText } = require("../utils/textProcessor");

const MAX_FILES = 3;
const MAX_SINGLE_FILE_MB = 5;
const MAX_SINGLE_FILE_BYTES = MAX_SINGLE_FILE_MB * 1024 * 1024;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024; // 10 MB combined
const MAX_FIELDS = 12;
const MAX_FIELD_SIZE = 128 * 1024; // 128 KB per text field
const MAX_PARTS = MAX_FIELDS + MAX_FILES;
const MAX_FIELD_NAME_SIZE = 64;
const MAX_FILENAME_LENGTH = 120;

const JPEG_MIMES = new Set(["image/jpeg", "image/jpg", "image/pjpeg"]);

const ALLOWED_EXTENSIONS = {
    ".jpg": { mimes: JPEG_MIMES, normalizedMime: "image/jpeg" },
    ".jpeg": { mimes: JPEG_MIMES, normalizedMime: "image/jpeg" },
    ".png": { mimes: new Set(["image/png"]), normalizedMime: "image/png" },
    ".webp": { mimes: new Set(["image/webp"]), normalizedMime: "image/webp" },
    ".pdf": { mimes: new Set(["application/pdf"]), normalizedMime: "application/pdf" },
    ".txt": { mimes: new Set(["text/plain"]), normalizedMime: "text/plain" },
};

function createAttachmentError(message, code = "INVALID_ATTACHMENT", statusCode = 400) {
    const err = new Error(message);
    err.statusCode = statusCode;
    err.code = code;
    return err;
}

function sanitizeFilename(originalname) {
    if (typeof originalname !== "string" || !originalname.trim()) {
        return "attachment";
    }
    const base = path.basename(originalname)
        .replace(/[\x00-\x1F\x7F]/g, "")
        .replace(/[<>:"/\\|?*]/g, "_")
        .trim();

    if (!base) {
        return "attachment";
    }

    if (base.length <= MAX_FILENAME_LENGTH) {
        return base;
    }

    const ext = path.extname(base).slice(0, 10);
    const stem = base.slice(0, MAX_FILENAME_LENGTH - ext.length);
    return `${stem}${ext}`;
}

function getFileExtension(originalname) {
    if (typeof originalname !== "string") {
        return "";
    }
    return path.extname(path.basename(originalname)).toLowerCase();
}

function matchesSignature(buffer, normalizedMime) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        return false;
    }

    switch (normalizedMime) {
        case "image/jpeg":
            return (
                buffer.length >= 3 &&
                buffer[0] === 0xFF &&
                buffer[1] === 0xD8 &&
                buffer[2] === 0xFF
            );
        case "image/png":
            return (
                buffer.length >= 8 &&
                buffer[0] === 0x89 &&
                buffer[1] === 0x50 &&
                buffer[2] === 0x4E &&
                buffer[3] === 0x47 &&
                buffer[4] === 0x0D &&
                buffer[5] === 0x0A &&
                buffer[6] === 0x1A &&
                buffer[7] === 0x0A
            );
        case "image/webp":
            return (
                buffer.length >= 12 &&
                buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
                buffer.subarray(8, 12).toString("ascii") === "WEBP"
            );
        case "application/pdf": {
            const headerSlice = buffer.subarray(0, Math.min(buffer.length, 1024));
            return headerSlice.includes(Buffer.from("%PDF-"));
        }
        case "text/plain":
            // Reject null bytes indicating disguised binary content.
            return !buffer.includes(0x00);
        default:
            return false;
    }
}

// Count bytes across parts before retaining each chunk. Multer handles stream
// errors, individual file limits and multipart draining.
const received = new WeakMap();
const storage = {
    _handleFile(req, file, done) {
        const chunks = [];
        file.stream.on("data", chunk => {
            const total = (received.get(req) || 0) + chunk.length;
            received.set(req, total);
            if (total > MAX_TOTAL_BYTES) {
                chunks.length = 0;
                return;
            }
            chunks.push(chunk);
        });
        file.stream.once("end", () => {
            if (received.get(req) > MAX_TOTAL_BYTES) {
                return done(createAttachmentError(
                    "Combined attachment size exceeds the maximum allowed limit of 10 MB.",
                    "TOTAL_UPLOAD_TOO_LARGE", 413
                ));
            }
            const buffer = Buffer.concat(chunks);
            chunks.length = 0;
            done(null, { buffer, size: buffer.length });
        });
    },
    _removeFile(req, file, done) {
        delete file.buffer;
        done(null);
    },
};

const upload = multer({
    storage,
    limits: {
        files: MAX_FILES,
        fileSize: MAX_SINGLE_FILE_BYTES,
        fields: MAX_FIELDS,
        fieldSize: MAX_FIELD_SIZE,
        parts: MAX_PARTS,
        fieldNameSize: MAX_FIELD_NAME_SIZE,
    },
    fileFilter: (req, file, cb) => {
        const ext = getFileExtension(file.originalname);
        const spec = ALLOWED_EXTENSIONS[ext];
        const incomingMime = (file.mimetype || "").toLowerCase().trim();

        if (!spec || !spec.mimes.has(incomingMime)) {
            return cb(
                createAttachmentError(
                    "Unsupported file type. Allowed types: JPG, JPEG, PNG, WEBP, PDF, and TXT.",
                    "UNSUPPORTED_FILE_TYPE",
                    400
                )
            );
        }

        return cb(null, true);
    },
});

const parseFiles = upload.array("files", MAX_FILES);

/**
 * Optional multipart/form-data attachment middleware for AI endpoints.
 * JSON requests pass straight through untouched.
 * Must execute AFTER rate limiting and authMiddleware.
 */
function optionalAiUpload(req, res, next) {
    req.aiAttachments = [];

    const contentType = (req.headers["content-type"] || "").toLowerCase();
    if (!contentType.startsWith("multipart/form-data")) {
        return next();
    }

    return parseFiles(req, res, (err) => {
        if (err) {
            if (err.name === "MulterError" && err.code === "LIMIT_FILE_SIZE") {
                err.maxSizeMB = MAX_SINGLE_FILE_MB;
            } else if (err.name === "MulterError" && err.code === "LIMIT_FILE_COUNT") {
                return next(
                    createAttachmentError(
                        `Too many attachments. Maximum allowed is ${MAX_FILES} files per request.`,
                        "TOO_MANY_FILES",
                        400
                    )
                );
            } else if (err.name === "MulterError" && err.code === "LIMIT_UNEXPECTED_FILE") {
                return next(
                    createAttachmentError(
                        `Unexpected file field or more than ${MAX_FILES} attachments. Use field name 'files'.`,
                        "INVALID_UPLOAD_FIELD",
                        400
                    )
                );
            }
            return next(err);
        }

        const files = Array.isArray(req.files) ? req.files : [];
        // Clear raw req.files reference early to avoid holding duplicate references longer than needed.
        req.files = undefined;

        if (files.length === 0) {
            return next();
        }

        let totalBytes = 0;
        const processed = [];

        try {
            for (const file of files) {
                const safeName = sanitizeFilename(file.originalname);
                const ext = getFileExtension(file.originalname);
                const spec = ALLOWED_EXTENSIONS[ext];

                if (!spec) {
                    throw createAttachmentError(
                        `Unsupported attachment type for '${safeName}'.`,
                        "UNSUPPORTED_FILE_TYPE",
                        400
                    );
                }

                if (!file.buffer || file.buffer.length === 0) {
                    throw createAttachmentError(
                        `Attachment '${safeName}' is empty.`,
                        "EMPTY_FILE",
                        400
                    );
                }

                totalBytes += file.buffer.length;
                if (totalBytes > MAX_TOTAL_BYTES) {
                    throw createAttachmentError(
                        "Combined attachment size exceeds the maximum allowed limit of 10 MB.",
                        "TOTAL_UPLOAD_TOO_LARGE",
                        413
                    );
                }

                const normalizedMime = spec.normalizedMime;

                if (!matchesSignature(file.buffer, normalizedMime)) {
                    throw createAttachmentError(
                        `Attachment '${safeName}' is corrupted or does not match its declared file type.`,
                        "INVALID_FILE_SIGNATURE",
                        400
                    );
                }

                if (normalizedMime === "text/plain") {
                    const cleaned = cleanText(file.buffer.toString("utf-8"));
                    if (!cleaned) {
                        throw createAttachmentError(
                            `Text attachment '${safeName}' contains no readable text.`,
                            "EMPTY_FILE",
                            400
                        );
                    }
                    processed.push({
                        kind: "text",
                        name: safeName,
                        mimeType: normalizedMime,
                        size: file.buffer.length,
                        text: cleaned,
                    });
                } else {
                    const base64 = file.buffer.toString("base64");
                    processed.push({
                        kind: "inline",
                        name: safeName,
                        mimeType: normalizedMime,
                        size: file.buffer.length,
                        part: createPartFromBase64(base64, normalizedMime),
                    });
                }
            }

            req.aiAttachments = processed;
            return next();
        } catch (validationErr) {
            req.aiAttachments = [];
            return next(validationErr);
        } finally {
            for (const file of files) delete file.buffer;
        }
    });
}

module.exports = {
    optionalAiUpload,
    MAX_FILES,
    MAX_SINGLE_FILE_MB,
    MAX_SINGLE_FILE_BYTES,
    MAX_TOTAL_BYTES,
    MAX_FIELDS,
    MAX_FIELD_SIZE,
    MAX_PARTS,
    sanitizeFilename,
    matchesSignature,
    ALLOWED_EXTENSIONS,
};
