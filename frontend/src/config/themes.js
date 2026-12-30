import { getAccessibleForeground, getContrastRatio, isDarkColor, mixHex, normalizeHex, rgba } from "../utils/color";

export const DEFAULT_THEME_ID = "basic-dark";

export const BRAND_PALETTE = {
  forestGreen: "#173D2B",
  sageGreen: "#77916F",
  softOlive: "#A6B18A",
  warmIvory: "#FAF8F3",
  deepCharcoal: "#18231F",
};

export const THEME_PRESETS = [
  {
    id: "basic-dark",
    name: "Basic Dark",
    mode: "dark",
    description: "Balanced neutral dark workspace with sage accents",
    colors: {
      bg: "#141414",
      sidebar: "#1D1D1D",
      surface: "#282828",
      accent: "#91B59A",
      text: "#F5F5F5",
    },
  },
  {
    id: "signature-sage",
    name: "Signature Sage",
    mode: "dark",
    description: "BrainyBot's forest and sage sanctuary",
    colors: {
      bg: "#111D17",
      sidebar: "#192A21",
      surface: "#24382B",
      accent: "#91B59A",
      text: "#E0EDDF",
    },
  },
  {
    id: "velvet-plum",
    name: "Velvet Plum",
    mode: "dark",
    description: "Calm plum surfaces with soft lavender highlights",
    colors: {
      bg: "#201523",
      sidebar: "#2C1D32",
      surface: "#3B2943",
      accent: "#BD91D0",
      text: "#F0E1F5",
    },
  },
  {
    id: "cozy-academia",
    name: "Cozy Academia",
    mode: "dark",
    description: "Warm library tones with antique brass accents",
    colors: {
      bg: "#211C17",
      sidebar: "#30271F",
      surface: "#3E3227",
      accent: "#C6A478",
      text: "#F1E3CF",
    },
  },
  {
    id: "midnight-blue",
    name: "Midnight Blue",
    mode: "dark",
    description: "Deep navy focus with crisp sky-blue accents",
    colors: {
      bg: "#10192D",
      sidebar: "#17243B",
      surface: "#22334F",
      accent: "#8CAEF2",
      text: "#E4EDFF",
    },
  },
  {
    id: "obsidian-violet",
    name: "Obsidian Violet",
    mode: "dark",
    description: "Slate obsidian paired with electric violet",
    colors: {
      bg: "#15141B",
      sidebar: "#211E2B",
      surface: "#302A40",
      accent: "#A68DF5",
      text: "#EEEAF9",
    },
  },
  {
    id: "paper-studio",
    name: "Paper Studio",
    mode: "light",
    description: "Minimalist studio paper with charcoal ink",
    colors: {
      bg: "#FAFAF8",
      sidebar: "#EEEEEA",
      surface: "#FFFFFF",
      accent: "#424242",
      text: "#262626",
    },
  },
  {
    id: "oxford-blue",
    name: "Oxford Blue",
    mode: "light",
    description: "Crisp collegiate daylight with royal blue",
    colors: {
      bg: "#EDF2F9",
      sidebar: "#DCE7F4",
      surface: "#FFFFFF",
      accent: "#3565A8",
      text: "#183451",
    },
  },
  {
    id: "soft-botanical",
    name: "Soft Botanical",
    mode: "light",
    description: "Fresh botanical paper with muted moss green",
    colors: {
      bg: "#EFF4EB",
      sidebar: "#DFE9D9",
      surface: "#FCFFF9",
      accent: "#567A50",
      text: "#314B2F",
    },
  },
  {
    id: "vanilla-academia",
    name: "Vanilla Academia",
    mode: "light",
    description: "Soft parchment daylight with warm bronze",
    colors: {
      bg: "#F7F0E2",
      sidebar: "#EBDFC9",
      surface: "#FFF9EE",
      accent: "#94734C",
      text: "#59432F",
    },
  },
  {
    id: "rosewood",
    name: "Rosewood",
    mode: "light",
    description: "Gentle blush linen with refined rose accents",
    colors: {
      bg: "#F6E9EB",
      sidebar: "#EBD8DC",
      surface: "#FFF8F9",
      accent: "#A05F70",
      text: "#653C48",
    },
  },
  {
    id: "aurora-glass",
    name: "Aurora Glass",
    mode: "light",
    description: "Airy indigo mist with bright iris accents",
    colors: {
      bg: "#E8E9FA",
      sidebar: "#DCDFF4",
      surface: "#F9F8FF",
      accent: "#7965C5",
      text: "#39335D",
    },
  },
  {
    id: "dreamy-pastel",
    name: "Dreamy Pastel",
    mode: "light",
    description: "Muted orchid daylight with calm plum text",
    colors: {
      bg: "#F9EDF7",
      sidebar: "#F0E0F1",
      surface: "#FFF9FF",
      accent: "#AA78AE",
      text: "#62456C",
    },
  },
  {
    id: "mocha-noir",
    name: "Mocha Noir",
    mode: "dark",
    description: "Rich espresso tones with copper highlights",
    colors: {
      bg: "#201613",
      sidebar: "#2D211C",
      surface: "#3D2C25",
      accent: "#C9987A",
      text: "#F4E3D7",
    },
  },
  {
    id: "emerald-executive",
    name: "Emerald Executive",
    mode: "dark",
    description: "Deep emerald executive suite with mint focus",
    colors: {
      bg: "#0D201C",
      sidebar: "#15332C",
      surface: "#204439",
      accent: "#64C6A0",
      text: "#E2F5ED",
    },
  },
  {
    id: "titanium",
    name: "Titanium",
    mode: "light",
    description: "Architectural cool gray with steel accents",
    colors: {
      bg: "#EDF0F3",
      sidebar: "#DDE2E8",
      surface: "#FFFFFF",
      accent: "#596B80",
      text: "#273444",
    },
  },
];

export function getThemeById(themeId) {
  return THEME_PRESETS.find((t) => t.id === themeId) || THEME_PRESETS[0];
}

// Keep passing colors unchanged. Otherwise move toward the legible end of
// the scale just far enough to cover every background the token is used on.
function ensureContrast(color, backgrounds, dark, minimum = 4.5) {
  const passes = candidate => backgrounds.every(bg => getContrastRatio(candidate, bg) >= minimum);
  if (passes(color)) return color;
  const target = dark ? "#FFFFFF" : "#000000";
  let low = 0;
  let high = 1;
  for (let i = 0; i < 10; i++) {
    const weight = (low + high) / 2;
    if (passes(mixHex(color, target, weight))) high = weight;
    else low = weight;
  }
  return mixHex(color, target, high);
}

/**
 * Generates semantic CSS custom properties from any preset + optional custom accent color.
 * Automatically balances muted text, hover states, borders, and button foreground contrast.
 */
export function buildThemeTokens(preset, customAccent = null) {
  const { bg, sidebar, surface, text } = preset.colors;
  const dark = isDarkColor(bg);
  const selected = normalizeHex(customAccent || preset.colors.accent, preset.colors.accent);

  // Subtle elevated/hover surfaces derived harmoniously from preset colors.
  const surfaceElevated = dark ? mixHex(surface, "#FFFFFF", 0.05) : surface;
  const surfaceHover = dark ? mixHex(surface, "#FFFFFF", 0.08) : mixHex(surface, bg, 0.55);
  const surfaceSubtle = dark ? mixHex(bg, surface, 0.5) : mixHex(bg, sidebar, 0.45);
  const sidebarHover = dark ? mixHex(sidebar, "#FFFFFF", 0.06) : mixHex(sidebar, "#000000", 0.05);
  const surfaces = [bg, sidebar, surface, surfaceElevated, surfaceHover, surfaceSubtle, sidebarHover];
  const tint = dark ? 0.16 : 0.13;
  const accent = ensureContrast(selected, surfaces, dark);
  const activeSurfaces = [sidebar, surface, surfaceElevated].map(base => mixHex(base, accent, tint));
  const readableSurfaces = [...surfaces, ...activeSurfaces];
  const activeText = ensureContrast(accent, readableSurfaces, dark);
  const preferredInk = getAccessibleForeground(accent);
  const accentFg = getContrastRatio(preferredInk, accent) >= 4.5 ? preferredInk : "#000000";
  const accentHover = dark ? mixHex(accent, "#FFFFFF", 0.12) : mixHex(accent, "#000000", 0.14);

  const border = dark ? mixHex(surface, "#FFFFFF", 0.11) : mixHex(bg, text, 0.12);
  const borderStrong = ensureContrast(dark ? mixHex(surface, "#FFFFFF", 0.2) : mixHex(bg, text, 0.22), surfaces, dark, 3);

  // Accessible muted text calibrated to stay legible across dark and light presets.
  // Muted labels appear on tinted cards and sidebar links. The elevated
  // theme picker uses the active foreground for its selected row instead.
  const textMuted = ensureContrast(mixHex(text, bg, dark ? 0.34 : 0.32),
    [...surfaces, mixHex(sidebar, accent, tint), mixHex(surface, accent, tint)], dark);
  const textSubtle = ensureContrast(mixHex(text, bg, dark ? 0.46 : 0.44), surfaces, dark);

  // Status colors tuned for legibility in dark vs light mode.
  const success = dark ? "#6FCF97" : "#217A4B";
  const warning = dark ? "#E6B463" : "#A66310";
  const error = dark ? "#F27D7D" : "#B83232";
  const info = dark ? "#7FB2F0" : "#2B5FA3";

  // Learning tool accent tints inspired by the approved dashboard reference.
  const toolSummary = dark ? "#6AB88A" : "#2D7A52";
  const toolNotes = dark ? "#A98CE8" : "#6D4DC2";
  const toolFlashcards = dark ? "#D9AE62" : "#A37218";
  const toolQuiz = dark ? "#74A9EA" : "#2C63A8";

  return {
    "--bb-bg": bg,
    "--bb-sidebar": sidebar,
    "--bb-sidebar-hover": sidebarHover,
    "--bb-surface": surface,
    "--bb-surface-elevated": surfaceElevated,
    "--bb-surface-hover": surfaceHover,
    "--bb-surface-subtle": surfaceSubtle,
    "--bb-border": border,
    "--bb-border-strong": borderStrong,
    "--bb-text": text,
    "--bb-text-muted": textMuted,
    "--bb-text-subtle": textSubtle,
    "--bb-accent": accent,
    "--bb-accent-hover": accentHover,
    "--bb-accent-fg": accentFg,
    "--bb-accent-soft": rgba(accent, tint),
    "--bb-accent-text": activeText,
    "--bb-accent-border": rgba(accent, dark ? 0.38 : 0.32),
    "--bb-focus-ring": activeText,
    "--bb-success": success,
    "--bb-success-soft": rgba(success, dark ? 0.16 : 0.12),
    "--bb-warning": warning,
    "--bb-warning-soft": rgba(warning, dark ? 0.16 : 0.12),
    "--bb-error": error,
    "--bb-error-soft": rgba(error, dark ? 0.16 : 0.12),
    "--bb-info": info,
    "--bb-info-soft": rgba(info, dark ? 0.16 : 0.12),
    "--bb-tool-summary": toolSummary,
    "--bb-tool-notes": toolNotes,
    "--bb-tool-flashcards": toolFlashcards,
    "--bb-tool-quiz": toolQuiz,
    "--bb-shadow-sm": dark ? "0 1px 2px rgba(0,0,0,0.35)" : "0 1px 3px rgba(15,23,42,0.06)",
    "--bb-shadow-md": dark ? "0 10px 28px rgba(0,0,0,0.42)" : "0 10px 28px rgba(15,23,42,0.08)",
    "--bb-shadow-lg": dark ? "0 20px 50px rgba(0,0,0,0.55)" : "0 20px 44px rgba(15,23,42,0.12)",
    "--bb-overlay": dark ? "rgba(0,0,0,0.62)" : "rgba(17,24,39,0.42)",
    "--bb-topbar-bg": rgba(bg, dark ? 0.86 : 0.88),
    "--bb-logo-bg": dark ? "rgba(250, 248, 243, 0.94)" : "transparent",
    "--bb-logo-ring": dark ? "rgba(255, 255, 255, 0.14)" : "transparent",
  };
}
