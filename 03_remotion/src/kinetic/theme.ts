import { loadFont as loadMontserrat } from "@remotion/google-fonts/Montserrat";
import { loadFont as loadRoboto } from "@remotion/google-fonts/Roboto";
import { SAFE_HEIGHT, SAFE_MARGINS, SAFE_WIDTH } from "../lib/safe";
import type { FontName, Theme } from "./types";

export { HEIGHT, WIDTH } from "../lib/safe";
export const SAFE = SAFE_MARGINS;
export const SAFE_W = SAFE_WIDTH;
export const SAFE_H = SAFE_HEIGHT;
export const CENTER_W = SAFE_WIDTH;
/** Левое выравнивание отступает внутрь на величину «панча». */
export const LEFT_INSET = 24;
export const LEFT_W = SAFE_W - LEFT_INSET;

export const THEMES: Record<string, Theme> = {
  ink: { bg: "#0E0E10", fg: "#F5F5F2", accent: "#FFD23F", accentText: "#0E0E10", font: "Anton", uppercase: true },
  paper: { bg: "#F3EEE4", fg: "#151515", accent: "#E63946", accentText: "#FFFFFF", font: "Poppins", uppercase: false },
  volt: { bg: "#111418", fg: "#FFFFFF", accent: "#C8FF2E", accentText: "#111418", font: "Anton", uppercase: true },
  ocean: { bg: "#0A2540", fg: "#FFFFFF", accent: "#3DD6F5", accentText: "#0A2540", font: "Poppins", uppercase: false },
  clean: { bg: "#FFFFFF", fg: "#111111", accent: "#2F5BFF", accentText: "#FFFFFF", font: "Inter", uppercase: false },
};

// Кириллица: Montserrat Black вместо Anton/Poppins, Roboto Black вместо Inter.
// Оба шрифта тянутся через @remotion/google-fonts с subset "cyrillic".
const mont = loadMontserrat("normal", {
  weights: ["700", "800", "900"],
  subsets: ["cyrillic", "cyrillic-ext", "latin", "latin-ext"],
});
const roboto = loadRoboto("normal", {
  weights: ["700", "900"],
  subsets: ["cyrillic", "cyrillic-ext", "latin", "latin-ext"],
});

export const FONTS: Record<FontName, { family: string; weight: string; lineHeight: number }> = {
  Anton: { family: mont.fontFamily, weight: "900", lineHeight: 1.06 },
  Montserrat: { family: mont.fontFamily, weight: "900", lineHeight: 1.06 },
  Poppins: { family: mont.fontFamily, weight: "800", lineHeight: 1.12 },
  Inter: { family: roboto.fontFamily, weight: "900", lineHeight: 1.1 },
  Roboto: { family: roboto.fontFamily, weight: "900", lineHeight: 1.1 },
};

/** Второй шрифт для мелких строк (подписи, автор, футер). */
export const SMALL = { family: mont.fontFamily, weight: "700", lineHeight: 1.2 };

export const FONTS_READY = Promise.all([mont.waitUntilDone(), roboto.waitUntilDone()]);

export const resolveTheme = (theme: string | Partial<Theme> | undefined, font?: FontName): Theme => {
  let base = THEMES.ink;
  let custom: Partial<Theme> = {};
  if (typeof theme === "string") {
    if (!THEMES[theme]) throw new Error(`Unknown theme "${theme}". Use one of: ${Object.keys(THEMES).join(", ")}, or an object.`);
    base = THEMES[theme];
  } else if (theme) {
    custom = theme;
  }
  const merged = { ...base, ...custom };
  if (font) merged.font = font;
  if (!FONTS[merged.font]) throw new Error(`Unknown font "${merged.font}". Use Anton, Montserrat, Poppins, Inter or Roboto.`);
  return merged;
};
