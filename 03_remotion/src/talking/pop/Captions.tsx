/**
 * Субтитры-«поп»: фраза появляется целиком пружиной (слегка с поворотом), каждое слово
 * «пропопывает» чуть позже предыдущего, ключевое слово — на цветной плашке.
 * Адаптация text-highlight / popping-text / bounce-text из 04_references/remotion-templates.
 *
 * Стоят в нижней зоне (CAPTION_BOX, до y 1500) на плотной подложке: в исходнике на том же месте
 * лежат полупрозрачные «голограммы», и тонкий текст поверх них не читается.
 */
import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CAPTION_BOX } from "../../lib/safe";
import { FONT_POP } from "./fonts";
import type { PillColor, PopCaption } from "./types";

const PILL: Record<PillColor, { bg: string; fg: string }> = {
  green: { bg: "#3DF29B", fg: "#06281A" },
  red: { bg: "#FF4D5E", fg: "#FFFFFF" },
  yellow: { bg: "#FFE01B", fg: "#231A00" },
  blue: { bg: "#37AEE2", fg: "#FFFFFF" },
  purple: { bg: "#A78BFA", fg: "#1D1040" },
  cyan: { bg: "#5EE6FF", fg: "#00262E" },
};

/** Грубая оценка ширины слова в em — чтобы уменьшать кегль длинных фраз (без measureText). */
const textEm = (s: string) => {
  let em = 0;
  for (const ch of s) {
    if (ch === " ") em += 0.28;
    else if ("iljрt.,:;!'|".includes(ch)) em += 0.34;
    else if ("mwMWжшщЩЫ@".includes(ch)) em += 0.9;
    else if (ch === ch.toUpperCase() && ch.toLowerCase() !== ch) em += 0.72;
    else em += 0.58;
  }
  return em;
};

const WORD_GAP_EM = 0.22;

export const CaptionBlock: React.FC<{ cap: PopCaption; index: number; colors?: Record<string, string> }> = ({ cap, index, colors }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = cap.words;
  const totalEm = words.reduce((a, w) => a + textEm(w.text), 0) + WORD_GAP_EM * (words.length - 1);
  const maxSize = 92;
  const size = Math.max(54, Math.min(maxSize, (CAPTION_BOX.right - CAPTION_BOX.left - 56) / totalEm));

  // первая фраза ролика — «хук»: сильнее пружина и больше масштаб
  const hook = index === 0;
  const pop = spring({ frame, fps, from: 0, to: 1, durationInFrames: 14, config: { damping: hook ? 9 : 13, mass: 0.5, stiffness: hook ? 240 : 300 } });
  const rot = (hook ? -5 : -2.2) * (1 - pop);
  const lift = (1 - pop) * (hook ? 70 : 38);

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 1296,
        height: 204,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transform: `translateY(${lift.toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${(hook ? 0.6 : 0.8) + pop * (hook ? 0.4 : 0.2)})`,
        opacity: Math.min(1, pop * 1.6),
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexWrap: "nowrap",
          gap: size * WORD_GAP_EM,
          padding: `${size * 0.18}px ${size * 0.42}px ${size * 0.24}px`,
          borderRadius: size * 0.42,
          // подложка: тёмная «таблетка» — отделяет субтитр от чужих плашек и частиц
          background: "rgba(8,10,18,0.82)",
          boxShadow: "0 14px 0 rgba(0,0,0,0.45), 0 18px 40px rgba(0,0,0,0.55)",
          whiteSpace: "nowrap",
          fontFamily: FONT_POP,
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1,
        }}
      >
        {words.map((w, i) => {
          // слова появляются каскадом: 1.5 кадра на слово, но каждое — к моменту своего произнесения
          const wStart = Math.round((w.start - cap.words[0].start) * fps);
          const sp = spring({ frame: frame - Math.min(i * 2, wStart), fps, from: 0.4, to: 1, durationInFrames: 10, config: { damping: 11, mass: 0.45, stiffness: 420 } });
          const pill = w.hl ? PILL[w.hl] : null;
          return (
            <span
              key={i}
              style={{
                display: "inline-block",
                transform: `scale(${sp.toFixed(3)})`,
                opacity: interpolate(sp, [0, 0.35, 1], [0, 1, 1]),
                color: pill ? (colors?.[w.hl!] ?? pill.fg) : "#FFFFFF",
                backgroundColor: pill ? pill.bg : undefined,
                padding: pill ? `${size * 0.06}px ${size * 0.2}px ${size * 0.1}px` : undefined,
                borderRadius: pill ? size * 0.2 : undefined,
                transformOrigin: "50% 80%",
                WebkitTextStroke: pill ? undefined : `${Math.max(1.5, size * 0.028)}px #0A0C14`,
                paintOrder: "stroke fill",
                textShadow: "0 4px 0 rgba(0,0,0,0.55)",
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};
