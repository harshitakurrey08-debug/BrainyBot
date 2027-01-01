import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { isIP } from "node:net";
import vercel from "./vercel.json";

function productionApi(raw) {
  const invalid = new Error("Set VITE_API_URL to a public HTTPS origin with optional /api.");
  if (!raw || !/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/api)?\/?$/i.test(raw)) throw invalid;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw invalid;
  }
  const host = url.hostname;
  if (
    host.length > 253 || !host.includes(".") || isIP(host) || host.endsWith(".localhost") ||
    !host.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    url.port === "0" ||
    !["/", "/api", "/api/"].includes(url.pathname)
  ) throw invalid;

  if (process.env.VERCEL_ENV === "production") {
    const policy = vercel.headers.find(rule => rule.source === "/(.*)")?.headers
      .find(header => /^Content-Security-Policy(-Report-Only)?$/i.test(header.key));
    if (!policy?.value.split(";").some(rule => rule.trim() === `connect-src ${url.origin}`)) {
      throw new Error("Set the Vercel CSP connect-src to the exact VITE_API_URL origin.");
    }
  }
  return `${url.origin}/api`;
}

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  // All builds, including custom modes, use only explicit public build input.
  ...(command === "build" && {
    envDir: false,
    envPrefix: [],
    define: { "import.meta.env.VITE_API_URL": JSON.stringify(productionApi(process.env.VITE_API_URL)) },
  }),
}));
