const { fork } = require("node:child_process");

const DEADLINE_MS = 20000;

// Use a separate Node process: a native PDF dependency crashed the host in a
// worker thread on Windows. Bound admission in the route before buffering.
function extractPdf(buffer, maxChars, signal) {
    let worker;
    try {
        worker = fork(require.resolve("./pdfWorker"), [], {
            serialization: "advanced",
            env: process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {},
            execArgv: [],
            windowsHide: true,
            stdio: ["ignore", "ignore", "ignore", "ipc"],
        });
    } catch {
        return { failure: "failed" };
    }

    return new Promise(resolve => {
        let result;
        let failure;
        function stop(reason) {
            if (failure) return;
            failure = reason;
            // Only the close event releases admission, even on cancellation.
            worker.kill("SIGKILL");
        }
        const cancel = () => stop("cancelled");
        const timer = setTimeout(() => stop("timeout"), DEADLINE_MS);
        worker.on("error", () => stop("failed"));
        worker.once("messageerror", () => stop("failed"));
        worker.on("message", message => {
            if (result) return stop("failed");
            if (typeof message?.text === "string" && message.text.length <= maxChars) {
                result = { text: message.text };
            } else if (Number.isSafeInteger(message?.tooLong) && message.tooLong > maxChars) {
                result = { tooLong: message.tooLong };
            } else if (message?.corrupted === true) {
                result = { corrupted: true };
            } else {
                stop("failed");
            }
        });
        worker.once("close", code => {
            clearTimeout(timer);
            signal.removeEventListener("abort", cancel);
            resolve(failure || code !== 0 || !result ? { failure: failure || "failed" } : result);
        });
        signal.addEventListener("abort", cancel, { once: true });
        if (signal.aborted) return cancel();
        try {
            worker.send({ bytes: buffer, maxChars }, err => {
                if (err) stop("failed");
            });
        } catch {
            stop("failed");
        }
    });
}

module.exports = { extractPdf };
