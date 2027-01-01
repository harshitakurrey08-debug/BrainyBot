import axios from "axios";

export const TOKEN_STORAGE_KEY = "brainybot_token";

/**
 * Normalizes VITE_API_URL so /api is never duplicated or missing.
 * Examples:
 *   ""                          -> "http://localhost:5000/api"
 *   "http://localhost:5000"     -> "http://localhost:5000/api"
 *   "http://localhost:5000/"    -> "http://localhost:5000/api"
 *   "http://localhost:5000/api" -> "http://localhost:5000/api"
 *   "http://localhost:5000/api/"-> "http://localhost:5000/api"
 */
export function resolveApiBaseUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    if (import.meta.env.DEV) return "http://localhost:5000/api";
    throw new Error("Missing VITE_API_URL.");
  }

  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (trimmed.endsWith("/api")) {
    return trimmed;
  }
  return `${trimmed}/api`;
}

export const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_URL);

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

// Callback registered by AuthContext to handle expired/invalid tokens without circular imports.
let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === "function" ? fn : null;
}

api.interceptors.request.use(
  (config) => {
    try {
      const token = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Ignore storage access errors in restricted browsing contexts.
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = error?.config?.url || "";
    const isAuthMutation =
      requestUrl.includes("/auth/login") || requestUrl.includes("/auth/register");

    if (status === 401 && !isAuthMutation) {
      try {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      } catch {
        // Ignore storage errors.
      }
      if (unauthorizedHandler) {
        unauthorizedHandler(error);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
