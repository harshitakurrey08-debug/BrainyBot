import { useEffect, useRef, useState } from "react";
import api from "../api/axios";

function message(error, path) {
  const { status, data } = error.response ?? {};
  if (path?.startsWith("/auth/") && status !== 429 && status !== 400) return "Could not reach your account. Please try again.";
  if (status === 409) return "A subject with this name already exists.";
  if (status === 404) return "This item is unavailable or has been removed.";
  if (status === 429) return "Too many requests. Wait a moment and try again.";
  if (status === 400 && typeof data?.error === "string") return data.error;
  if (!status) return "Cannot reach BrainyBot. Check your connection and try again.";
  if (path?.startsWith("/analytics/")) return "Analytics could not be loaded. Please try again.";
  return "Library request failed. Please try again.";
}

async function read(path, signal) {
  if (path !== "/subjects") return (await api.get(path, { signal })).data;
  const subjects = [];
  for (let page = 1; ; page++) {
    const { data } = await api.get(path, { params: { page, limit: 100 }, signal });
    subjects.push(...data.subjects);
    if (!data.pagination.hasMore) return subjects;
  }
}

function readError(error, path, resource) {
  if (!resource) return message(error, path);
  const status = error.response?.status;
  const reason = !status ? " Check your connection."
    : status === 429 ? " Too many requests. Wait a moment before retrying."
    : status === 404 ? " It may have been removed."
    : status === 400 ? " Check the selected filters." : "";
  return `Could not load ${resource}.${reason}`;
}

export function useLibraryRead(path, resource) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState({});
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const { signal } = controller;
    read(path, signal).then(data => {
      if (!signal.aborted) setState({ path, version, data });
    }).catch(error => {
      if (!signal.aborted) setState({ path, version, error: readError(error, path, resource) });
    });
    return () => controller.abort();
  }, [path, version, resource]);

  const current = state.path === path && state.version === version;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    retryLabel: resource ? "Retry loading " + resource : "Retry",
    retry: () => setVersion(v => v + 1),
  };
}

export function useLibraryWrite() {
  const active = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => active.current?.abort(), []);

  async function save(method, url, data, done) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setSaving(true);
    setError("");
    try {
      const response = await api.request({ method, url, data, signal: controller.signal });
      if (!controller.signal.aborted) done(response.data);
    } catch (failure) {
      if (!controller.signal.aborted) setError(message(failure, url));
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }
  return { save, saving, error, clearError: () => setError("") };
}
