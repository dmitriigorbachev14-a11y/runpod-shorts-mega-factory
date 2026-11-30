/**
 * «Камера» сегмента: панч-ин на склейке, медленный наезд внутри шота, панч на акцентном слове
 * и переходы между главами. Адаптация zoom-through / camera-shake из 04_references/remotion-templates.
 *
 * Все сегменты рисуются целиком (без pre-roll): переход — это анимация масштаба/поворота
 * на первых/последних кадрах соседних шотов плюс оверлей (вспышка, глитч) в PopLayer.
 */
import type { CSSProperties } from "react";
import { interpolate } from "remotion";
import type { ShotCam, Transition } from "./types";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const easeOut = (p: number) => 1 - (1 - p) * (1 - p);
const easeIn = (p: number) => p * p;

/** Пружина с затуханием — для «резинового» входа. */
const wobble = (t: number, freq = 0.55, decay = 0.16) => (t <= 0 ? 0 : Math.exp(-t * decay) * Math.sin(t * freq * Math.PI * 2));

export type CamSpec = {
  cam: ShotCam;
  frames: number;
  enter?: Transition;
  exit?: Transition;
  /** Акцентные слова — кадры относительно начала шота. */
  hits: number[];
};

const TRANSITION_FRAMES = { punch: 0, zoom: 8, glitch: 7, rubber: 12 };

export const cameraStyle = (local: number, spec: CamSpec): CSSProperties => {
  const { cam, frames, enter, exit, hits } = spec;
  const base = cam.scale ?? 1;
  // медленный наезд за шот: начинается не сразу после склейки
  const pushP = interpolate(local, [0, Math.max(1, frames)], [0, 1], clamp);
  let scale = base + (cam.push ?? 0.03) * pushP;
  let x = 0;
  let y = 0;
  let rot = 0;

  // ── вход в шот ──
  const ef = enter ? TRANSITION_FRAMES[enter.kind] : 0;
  if (enter && local < ef) {
    const p = local / ef;
    if (enter.kind === "zoom") {
      // zoom-through: новый кадр прилетает издалека (0.72 → 1) и резко тормозит
      scale *= 0.72 + 0.28 * easeOut(p);
    } else if (enter.kind === "rubber") {
      // резиновая пружина: больше единицы с перелётом и колебанием
      const s = wobble(local, 0.5, 0.2) * 0.42;
      scale *= 1.34 - 0.34 * easeOut(p) + s * 0.35;
      rot = -7 * (1 - easeOut(p)) + wobble(local, 0.42, 0.22) * 2.2;
    } else if (enter.kind === "glitch") {
      scale *= 1.06 - 0.06 * p;
    } else if (enter.kind === "punch") {
      scale *= 1.05 - 0.05 * easeOut(p);
    }
  }

  // ── выход из шота ──
  const xf = exit ? TRANSITION_FRAMES[exit.kind] : 0;
  if (exit && local >= frames - xf) {
    const p = (local - (frames - xf)) / xf;
    if (exit.kind === "zoom") {
      // уходящий кадр разгоняется на зрителя и размывается
      scale *= 1 + 0.75 * easeIn(p);
    } else if (exit.kind === "rubber") {
      scale *= 1 - 0.16 * easeIn(p);
      rot += 4 * easeIn(p);
    } else if (exit.kind === "glitch") {
      scale *= 1 + 0.03 * p;
    } else if (exit.kind === "punch") {
      scale *= 1 + 0.02 * p;
    }
  }

  // ── панч на ключевом слове: быстрый наезд 4 кадра и возврат за 8 ──
  for (const h of hits) {
    const d = local - h;
    if (d >= -2 && d < 12) {
      const k = d < 2 ? (d + 2) / 4 : 1 - (d - 2) / 10;
      scale *= 1 + 0.075 * Math.max(0, k);
    }
  }

  // ── лёгкая «жизнь» камеры: медленное покачивание ──
  const drift = (frames > 30 && (cam.push ?? 0) >= 0 ? 1 : 0) * 3;
  x += Math.sin(local * 0.045) * drift;
  y += Math.cos(local * 0.037) * drift * 0.6;

  // ── тряска после «резинового» входа и на сильных панчах ──
  if (enter?.kind === "rubber") {
    const d = local;
    if (d < 14) {
      x += Math.sin(d * 1.9) * 9 * (1 - d / 14);
      y += Math.cos(d * 2.3) * 7 * (1 - d / 14);
    }
  }

  const blur = (() => {
    let b = 0;
    if (enter?.kind === "zoom" && local < 5) b = 14 * (1 - local / 5);
    if (exit?.kind === "zoom" && local >= frames - xf) b = Math.max(b, 16 * easeIn((local - (frames - xf)) / xf));
    return b > 0.4 ? `blur(${b.toFixed(1)}px)` : undefined;
  })();

  return {
    transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
    transformOrigin: `${cam.ox ?? 50}% ${cam.oy ?? 50}%`,
    filter: blur,
  };
};

/** Насколько кадров сегмент должен показываться раньше/позже своей склейки (для переходов). */
export const transitionFrames = (t?: Transition) => (t ? TRANSITION_FRAMES[t.kind] : 0);
