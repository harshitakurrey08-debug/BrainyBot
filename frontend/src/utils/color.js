const HEX_REGEX = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/;

export function isValidHex(value) {
  return typeof value === "string" && HEX_REGEX.test(value.trim());
}

export function normalizeHex(hex, fallback = "#91B59A") {
  if (!isValidHex(hex)) return fallback;
  const clean = hex.trim();
  if (clean.length === 4) {
    return (
      "#" +
      clean[1] +
      clean[1] +
      clean[2] +
      clean[2] +
      clean[3] +
      clean[3]
    ).toUpperCase();
  }
  return clean.toUpperCase();
}

export function hexToRgb(hex) {
  const full = normalizeHex(hex);
  return {
    r: parseInt(full.slice(1, 3), 16),
    g: parseInt(full.slice(3, 5), 16),
    b: parseInt(full.slice(5, 7), 16),
  };
}

export function rgbToHex({ r, g, b }) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
  ).toUpperCase();
}

export function mixHex(hexA, hexB, weight = 0.5) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weight));
  return rgbToHex({
    r: a.r * (1 - w) + b.r * w,
    g: a.g * (1 - w) + b.g * w,
    b: a.b * (1 - w) + b.b * w,
  });
}

export function rgba(hex, alpha = 1) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getRelativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA, hexB) {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function isDarkColor(hex) {
  return getRelativeLuminance(hex) < 0.42;
}

/**
 * Picks high-contrast foreground text (dark ink or white) for any accent/button color.
 */
export function getAccessibleForeground(bgHex, darkInk = "#111614", lightInk = "#FFFFFF") {
  const darkRatio = getContrastRatio(bgHex, darkInk);
  const lightRatio = getContrastRatio(bgHex, lightInk);
  return darkRatio >= lightRatio ? darkInk : lightInk;
}
