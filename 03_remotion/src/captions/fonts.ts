/**
 * Кириллические шрифты для тем субтитров.
 * Montserrat Black — основной, Caveat Bold — рукописные боковые слова в kinetic-01.
 */
import { loadFont as loadMontserrat } from "@remotion/google-fonts/Montserrat";
import { loadFont as loadCaveat } from "@remotion/google-fonts/Caveat";

const mont = loadMontserrat("normal", {
  weights: ["800", "900"],
  subsets: ["cyrillic", "cyrillic-ext", "latin", "latin-ext"],
});

const caveat = loadCaveat("normal", {
  weights: ["700"],
  subsets: ["cyrillic", "cyrillic-ext", "latin", "latin-ext"],
});

export const CAPTION_FONT_MAIN = `${mont.fontFamily}, "Montserrat", "Arial Black", Arial, sans-serif`;
export const CAPTION_FONT_SIDE = `${caveat.fontFamily}, "Caveat", cursive`;

export const CAPTION_FONTS_READY = Promise.all([mont.waitUntilDone(), caveat.waitUntilDone()]);
