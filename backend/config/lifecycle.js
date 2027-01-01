const http = require("node:http");
const { once } = require("node:events");
const { validateEnvironment } = require("./environment");

const SHUTDOWN_MS = 10000;

async function startServer(app, connect, disconnect) {
    const { invalid, port, production } = validateEnvironment(process.env);
    if (invalid.length) {
        console.error("[Server] Missing or invalid configuration:", invalid.join(", "));
        process.exitCode = 1;
        return;
    }

    // Receipt deadlines only. AI processing has its own timeout after upload.
    const server = http.createServer({
        headersTimeout: 15000,
        requestTimeout: 60000,
        connectionsCheckingInterval: 1000,
    }, app);
    let stopping = false;
    let pending;

    async function shutdown(code) {
        if (stopping) return;
        stopping = true;
        app.locals.ready = false;
        const deadline = setTimeout(() => {
            console.error("[Server] Shutdown deadline exceeded");
            server.closeAllConnections();
            process.exit(1);
        }, SHUTDOWN_MS);

        const drainLimit = setTimeout(() => server.closeAllConnections(), SHUTDOWN_MS - 2000);
        try {
            // A signal can arrive during connection or while the port is binding.
            if (pending) await pending.catch(() => {});
            if (server.listening) {
                await new Promise(resolve => server.close(resolve));
            }
            clearTimeout(drainLimit);
            await disconnect();
        } catch {
            console.error("[Server] Shutdown failed");
            code = 1;
        }
        clearTimeout(deadline);
        process.exit(code);
    }

    process.on("SIGTERM", () => shutdown(0));
    process.on("SIGINT", () => shutdown(0));
    let stage = "database connection";
    try {
        pending = connect();
        await pending;
        if (stopping) return;
        stage = "HTTP binding";
        pending = once(server, "listening");
        server.listen(production ? { port, host: "0.0.0.0" } : { port });
        await pending;
        pending = null;
        if (stopping) return;
        server.on("error", () => {
            console.error("[Server] HTTP service failure");
            shutdown(1);
        });
        app.locals.ready = true;
        console.log("[Server] Listening on port", port);
    } catch {
        pending = null;
        console.error("[Server] Startup failed during", stage);
        await shutdown(1);
    }
}

module.exports = { startServer };
