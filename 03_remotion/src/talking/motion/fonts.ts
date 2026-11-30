/**
 * Кириллические шрифты motion-слоя: Montserrat Black — заголовки, Roboto — подписи.
 * Грузим один раз и держим рендер, пока шрифты не готовы (иначе первый кадр уходит в фолбэк).
 */
import React from "react";
import { continueRender, delayRender } from "remotion";
import { loadFont as loadMontserrat } from "@remotion/google-fonts/Montserrat";
import { loadFont as loadRoboto } from "@remotion/google-fonts/Roboto";

const mont = loadMontserrat("normal", {
  weights: ["700", "900"],
  subsets: ["cyrillic", "cyrillic-ext", "latin"],
});

const rob = loadRoboto("normal", {
  weights: ["500", "700"],
  subsets: ["cyrillic", "cyrillic-ext", "latin"],
});

export const FONT_BLACK = `${mont.fontFamily}, "Montserrat", "Arial Black", Arial, sans-serif`;
export const FONT_TEXT = `${rob.fontFamily}, "Roboto", Arial, sans-serif`;

let gate: Promise<unknown> | null = null;

export const useMotionFonts = () => {
  React.useEffect(() => {
    if (!gate) {
      const handle = delayRender("Загрузка шрифтов motion");
      gate = Promise.all([mont.waitUntilDone(), rob.waitUntilDone()]).then(
        () => continueRender(handle),
        () => continueRender(handle),
      );
    }
  }, []);
};
