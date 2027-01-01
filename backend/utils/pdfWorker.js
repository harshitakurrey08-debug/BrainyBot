const { PDFParse } = require("pdf-parse");
const { cleanText } = require("./textProcessor");

async function extract({ bytes, maxChars }) {
    const data = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const parser = new PDFParse({ data });
    try {
        const result = await parser.getText();
        const text = cleanText(result.text);
        if (text.length > maxChars) return { tooLong: text.length };
        return { text };
    } finally {
        await parser.destroy();
    }
}

process.once("message", async input => {
    const result = await extract(input).catch(() => ({ corrupted: true }));
    process.send(result, () => process.disconnect());
});
