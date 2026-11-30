import React from "react";
import { continueRender, delayRender } from "remotion";
import { CaptionThemeProps } from "./types";
import { resolveColors } from "./utils/resolveColors";
import { themeRegistry } from "./registry";
import { CAPTION_FONTS_READY } from "./fonts";

/**
 * Ждём загрузку кириллических шрифтов один раз на весь рендер.
 * Без этого первые кадры уходят в фолбэк-шрифт и субтитры «прыгают».
 */
let fontsGate: Promise<unknown> | null = null;
const waitForFonts = () => {
  if (!fontsGate) {
    const handle = delayRender("Загрузка шрифтов субтитров");
    fontsGate = CAPTION_FONTS_READY.then(
      () => continueRender(handle),
      () => continueRender(handle),
    );
  }
  return fontsGate;
};

export const CaptionTheme: React.FC<CaptionThemeProps> = ({
  primaryColor,
  secondaryColor,
  data,
  theme = "pop",
  fontSize,
}) => {
  React.useEffect(() => {
    void waitForFonts();
  }, []);

  const colors = resolveColors(primaryColor, secondaryColor);
  const ThemeComponent = themeRegistry[theme] || themeRegistry.pop;

  return (
    <ThemeComponent
      primaryColor={colors.primary}
      secondaryColor={colors.secondary}
      data={data}
      fontSize={fontSize}
    />
  );
};
