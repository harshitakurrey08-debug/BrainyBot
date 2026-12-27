import { AppearanceContext } from './contexts';
import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_THEME_ID, THEME_PRESETS, buildThemeTokens, getThemeById } from "../config/themes";
import { isValidHex, normalizeHex } from "../utils/color";

const APPEARANCE_STORAGE_KEY = "brainybot_appearance_v1";

const DEFAULT_APPEARANCE = {
  themeId: DEFAULT_THEME_ID,
  customAccent: null,
  textSize: "medium", // "small" | "medium" | "large"
  cardRadius: 14, // px (8–24)
  sidebarCollapsed: false,
  dashboardView: "grid", // "grid" | "list"
  focusMode: false,
  reducedMotion: false,
};

const VALID_TEXT_SIZES = new Set(["small", "medium", "large"]);
const VALID_VIEWS = new Set(["grid", "list"]);

function loadStoredAppearance() {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return DEFAULT_APPEARANCE;

    const themeExists = THEME_PRESETS.some((t) => t.id === parsed.themeId);
    const radius = Number(parsed.cardRadius);

    return {
      themeId: themeExists ? parsed.themeId : DEFAULT_APPEARANCE.themeId,
      customAccent:
        parsed.customAccent && isValidHex(parsed.customAccent)
          ? normalizeHex(parsed.customAccent)
          : null,
      textSize: VALID_TEXT_SIZES.has(parsed.textSize)
        ? parsed.textSize
        : DEFAULT_APPEARANCE.textSize,
      cardRadius:
        Number.isFinite(radius) && radius >= 6 && radius <= 24
          ? Math.round(radius)
          : DEFAULT_APPEARANCE.cardRadius,
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      dashboardView: VALID_VIEWS.has(parsed.dashboardView)
        ? parsed.dashboardView
        : DEFAULT_APPEARANCE.dashboardView,
      focusMode: Boolean(parsed.focusMode),
      reducedMotion: Boolean(parsed.reducedMotion),
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}



export function AppearanceProvider({ children }) {
  const [preferences, setPreferences] = useState(loadStoredAppearance);
  const [systemPrefersReducedMotion, setSystemPrefersReducedMotion] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event) => setSystemPrefersReducedMotion(event.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  const activeTheme = useMemo(
    () => getThemeById(preferences.themeId),
    [preferences.themeId]
  );

  const effectiveReducedMotion = preferences.reducedMotion || systemPrefersReducedMotion;

  // Apply CSS variables and root attributes immediately on every preference change.
  useEffect(() => {
    const root = document.documentElement;
    const tokens = buildThemeTokens(activeTheme, preferences.customAccent);

    for (const [prop, value] of Object.entries(tokens)) {
      root.style.setProperty(prop, value);
    }

    root.style.setProperty("--bb-radius", `${preferences.cardRadius}px`);
    root.dataset.theme = activeTheme.id;
    root.dataset.mode = activeTheme.mode;
    root.dataset.textSize = preferences.textSize;
    root.dataset.focusMode = String(preferences.focusMode);
    root.dataset.reducedMotion = String(effectiveReducedMotion);
    root.style.colorScheme = activeTheme.mode;
  }, [activeTheme, preferences, effectiveReducedMotion]);

  // Persist to localStorage safely.
  useEffect(() => {
    try {
      localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage quota errors.
    }
  }, [preferences]);

  const setThemeId = useCallback((themeId) => {
    if (!THEME_PRESETS.some((t) => t.id === themeId)) return;
    setPreferences((prev) => ({ ...prev, themeId }));
  }, []);

  const setCustomAccent = useCallback((hex) => {
    if (hex === null || hex === "") {
      setPreferences((prev) => ({ ...prev, customAccent: null }));
      return;
    }
    if (isValidHex(hex)) {
      setPreferences((prev) => ({ ...prev, customAccent: normalizeHex(hex) }));
    }
  }, []);

  const setTextSize = useCallback((textSize) => {
    if (!VALID_TEXT_SIZES.has(textSize)) return;
    setPreferences((prev) => ({ ...prev, textSize }));
  }, []);

  const setCardRadius = useCallback((radius) => {
    const num = Number(radius);
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(6, Math.min(24, Math.round(num)));
    setPreferences((prev) => ({ ...prev, cardRadius: clamped }));
  }, []);

  const setSidebarCollapsed = useCallback((value) => {
    setPreferences((prev) => ({
      ...prev,
      sidebarCollapsed: typeof value === "function" ? value(prev.sidebarCollapsed) : Boolean(value),
    }));
  }, []);

  const toggleSidebar = useCallback(() => {
    setPreferences((prev) => ({ ...prev, sidebarCollapsed: !prev.sidebarCollapsed }));
  }, []);

  const setDashboardView = useCallback((view) => {
    if (!VALID_VIEWS.has(view)) return;
    setPreferences((prev) => ({ ...prev, dashboardView: view }));
  }, []);

  const setFocusMode = useCallback((value) => {
    setPreferences((prev) => ({
      ...prev,
      focusMode: typeof value === "function" ? value(prev.focusMode) : Boolean(value),
    }));
  }, []);

  const setReducedMotion = useCallback((value) => {
    setPreferences((prev) => ({
      ...prev,
      reducedMotion: typeof value === "function" ? value(prev.reducedMotion) : Boolean(value),
    }));
  }, []);

  const resetAppearance = useCallback(() => {
    setPreferences(DEFAULT_APPEARANCE);
  }, []);

  const value = useMemo(
    () => ({
      ...preferences,
      activeTheme,
      themes: THEME_PRESETS,
      effectiveReducedMotion,
      systemPrefersReducedMotion,
      setThemeId,
      setCustomAccent,
      setTextSize,
      setCardRadius,
      setSidebarCollapsed,
      toggleSidebar,
      setDashboardView,
      setFocusMode,
      setReducedMotion,
      resetAppearance,
    }),
    [
      preferences,
      activeTheme,
      effectiveReducedMotion,
      systemPrefersReducedMotion,
      setThemeId,
      setCustomAccent,
      setTextSize,
      setCardRadius,
      setSidebarCollapsed,
      toggleSidebar,
      setDashboardView,
      setFocusMode,
      setReducedMotion,
      resetAppearance,
    ]
  );

  return (
    <AppearanceContext.Provider value={value}>
      {children}
    </AppearanceContext.Provider>
  );
}
