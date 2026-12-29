export const TEXT_LIMIT = 25000;
const MB = 1024 * 1024;
const jpeg = ["image/jpeg", "image/jpg", "image/pjpeg"];
const types = {
  jpg: jpeg, jpeg, png: ["image/png"], webp: ["image/webp"],
  pdf: ["application/pdf"], txt: ["text/plain"],
};

// Match textProcessor.cleanText and the controller's [File: ...] separators.
async function txtLength(file) {
  const raw = await file.text();
  if (raw.includes("\0")) throw new Error(file.name + " contains binary data. Choose a UTF-8 text file.");
  // Strip the same non-printable ASCII characters as the server.
  // oxlint-disable-next-line no-control-regex
  const text = raw.replace(/\r\n?/g, "\n").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .split("\n").map(line => line.replace(/[ \t\u00A0]+/g, " ").trim()).join("\n")
    .replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw new Error(file.name + " contains no readable text.");
  return text.length + Math.min(file.name.length, 120) + "[File: ]\n".length;
}

async function inspect(file) {
  const ext = /\.(\w+)$/.exec(file.name)?.[1].toLowerCase();
  const allowed = Object.hasOwn(types, ext) && types[ext];
  if (!allowed || (file.type && !allowed.includes(file.type)))
    throw new Error("Choose a PDF, TXT, JPG, JPEG, PNG or WEBP file with a matching file type.");
  if (!file.size) throw new Error(file.name + " is empty.");
  if (!file.type) file = new File([file], file.name, { type: allowed[0] });
  if (ext === "txt") return { file, chars: await txtLength(file) };

  const header = String.fromCharCode(...new Uint8Array(await file.slice(0, 1024).arrayBuffer()));
  const valid = {
    "image/jpeg": header.startsWith("\xff\xd8\xff"),
    "image/png": header.startsWith("\x89PNG\r\n\x1a\n"),
    "image/webp": header.startsWith("RIFF") && header.slice(8, 12) === "WEBP",
    "application/pdf": header.includes("%PDF-"),
  };
  if (!valid[allowed[0]]) throw new Error(file.name + " does not match its file type.");
  return { file, chars: 0 };
}

export function combinedLength(text, attachments) {
  const lengths = [text.trim().length, ...attachments.map(item => item.chars)].filter(Boolean);
  return lengths.reduce((sum, n) => sum + n, 0) + Math.max(0, lengths.length - 1) * 2;
}

export async function addFiles(current, files) {
  if (current.length + files.length > 3) throw new Error("Attach up to 3 files.");
  if (files.some(file => file.size > 5 * MB)) throw new Error("Each file must be 5 MB or smaller.");
  const total = current.reduce((n, item) => n + item.file.size, 0) + files.reduce((n, f) => n + f.size, 0);
  if (total > 10 * MB) throw new Error("Attachments cannot exceed 10 MB combined.");
  const next = [...current, ...await Promise.all(files.map(inspect))];
  if (combinedLength("", next) > TEXT_LIMIT) throw new Error("TXT content and filenames exceed 25,000 characters.");
  return next;
}
