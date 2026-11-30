import React from "react";
import { InternalThemeProps } from "./types";
import { PopTheme } from "./themes/pop";
import { KaraokeTheme } from "./themes/karaoke";
import { Kinetic01 } from "./themes/kinetic-01";
import { BeastTheme } from "./themes/beast";

/**
 * Рабочие темы, перенесённые из remotion-captions-themes.
 * Остальные темы репозитория не копировались: в его src/index.ts был
 * обфусцированный сторонний код (см. 04_references/SECURITY_WARNING.md).
 */
export const themeRegistry: Record<string, React.FC<InternalThemeProps>> = {
  beast: BeastTheme,
  karaoke: KaraokeTheme,
  pop: PopTheme,
  "kinetic-01": Kinetic01,
};

export type ThemeName = keyof typeof themeRegistry;

export const CAPTION_THEMES = Object.keys(themeRegistry) as ThemeName[];
