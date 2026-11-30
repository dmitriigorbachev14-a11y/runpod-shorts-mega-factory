/**
 * Шрифты pop-слоя: Montserrat Black — надписи, Caveat Bold — рукописные пометки.
 * Оба с кириллицей (@remotion/google-fonts). Держим рендер, пока шрифты не готовы.
 */
import React from "react";
import { continueRender, delayRender } from "remotion";
import { loadFont as loadCaveat } from "@remotion/google-fonts/Caveat";
import { loadFont as loadMontserrat } from "@remotion/google-fonts/Montserrat";

const mont = loadMontserrat("normal", {
  weights: ["800", "900"],
  subsets: ["cyrillic", "cyrillic-ext", "latin", "latin-ext"],
});

const caveat = loadCaveat("normal", {
  weights: ["700"],
  subsets: ["cyrillic", "cyrillic-ext", "latin", "latin-ext"],
});

export const FONT_POP = `${mont.fontFamily}, "Montserrat", "Arial Black", Arial, sans-serif`;
export const FONT_SCRIPT = `${caveat.fontFamily}, "Caveat", cursive`;

let gate: Promise<unknown> | null = null;

export const usePopFonts = () => {
  React.useEffect(() => {
    if (!gate) {
      const handle = delayRender("Загрузка шрифтов pop-слоя");
      gate = Promise.all([mont.waitUntilDone(), caveat.waitUntilDone()]).then(
        () => continueRender(handle),
        () => continueRender(handle),
      );
    }
  }, []);
};
