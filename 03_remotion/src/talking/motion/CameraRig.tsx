/**
 * «Камера» вокруг видеосегмента — адаптация референсных whip-pan, zoom-through и camera-shake
 * (04_references/remotion-templates/templates/…).
 *
 * - whip: 4 кадра до склейки новый кадр въезжает сбоку с растяжением по X (whip-pan),
 *         после склейки — zoom-through 1.10 → 1 и затухающая тряска (camera-shake);
 * - punch: склейка внутри одного шота — короткий panч 1.07 → 1 и лёгкая тряска.
 */
import type { CSSProperties } from "react";
import { interpolate } from "remotion";
import type { CutFx } from "./types";

const easeOut = (p: number) => 1 - (1 - p) * (1 - p);
const easeIn = (p: number) => p * p;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export type RigSpec = {
  /** На сколько кадров сегмент стартует раньше склейки (pre-roll для whip). */
  pre: number;
  enter?: CutFx;
  exit?: CutFx;
  /** Акцентные слова — кадры относительно склейки, с которой начался сегмент. */
  hits: number[];
};

export const rigStyle = (local: number, durationInFrames: number, spec: RigSpec): CSSProperties => {
  let x = 0;
  let sx = 1;
  let scale = 1;

  const dir = spec.enter?.dir ?? 1;
  if (spec.enter?.kind === "whip") {
    const span = spec.pre + 4;
    const p = Math.min(1, Math.max(0, (local + spec.pre) / span));
    const k = 1 - easeOut(p);
    x += dir * k * 840;
    sx += 0.3 * Math.sin(Math.PI * p);
    scale *= interpolate(local, [0, 12], [1.1, 1], clamp);
  } else if (spec.enter) {
    scale *= interpolate(local, [0, 6], [1.07, 1], clamp);
  }

  if (spec.exit?.kind === "whip") {
    const q = (local - (durationInFrames - 4)) / 4;
    if (q > 0) {
      const e = Math.min(1, q);
      x -= (spec.exit.dir ?? dir) * easeIn(e) * 840;
      sx += 0.3 * Math.sin(Math.PI * e);
    }
  } else if (spec.exit) {
    scale *= interpolate(local, [durationInFrames - 2, durationInFrames], [1, 1.03], clamp);
  }

  let shakeX = 0;
  let shakeY = 0;
  const amp0 = spec.enter?.kind === "whip" ? 16 : 5;
  if (local >= 0 && local < 10) {
    const amp = amp0 * (1 - local / 10);
    shakeX += Math.sin(local * 0.8) * amp;
    shakeY += Math.cos(local * 1.1) * amp;
  }
  for (const h of spec.hits) {
    const d = local - h;
    if (d >= 0 && d < 8) {
      const amp = 9 * (1 - d / 8);
      shakeX += Math.sin(d * 1.3) * amp;
      shakeY += Math.cos(d * 0.9) * amp;
    }
  }

  return { transform: `translate(${(x + shakeX).toFixed(2)}px, ${shakeY.toFixed(2)}px) scale(${scale.toFixed(4)}) scaleX(${sx.toFixed(4)})` };
};
