/**
 * План motion-оверлея для TalkingHeadShort (формат 1+8+10 и компоненты 13–30).
 * Все координаты — в пределах SAFE_BOX / CAPTION_BOX (src/lib/safe.ts).
 */

/** Склейка на выходном таймлайне. `at` — секунды. */
export type CutFx = {
  at: number;
  kind: "whip" | "punch";
  /** Направление рывка: 1 — новый кадр въезжает справа, -1 — слева. */
  dir?: 1 | -1;
};

/** Глава: номер, плашка-lower-third и прогресс. */
export type ChapterFx = {
  at: number;
  end: number;
  n: number;
  total: number;
  title: string;
  sub?: string;
  /** Сколько секунд висит плашка (по умолчанию 1.9). */
  duration?: number;
  /** Появление с какой стороны. */
  side?: "left" | "right";
};

/** Шаги кинетического хука. */
export type HookStep = {
  at: number;
  text: string;
  style: "slam" | "sub" | "chip" | "brand";
  /** Зачеркнуть слово красной чертой (через 6 кадров после появления). */
  strike?: boolean;
};

export type EndCard = { at: number; button?: string };

export type Sfx = { at: number; kind: "whoosh" | "hit" | "pop" | "tick"; volume?: number };

/** Сетка битов музыки на выходном таймлайне: t = offset + k · period. */
export type BeatGrid = { period: number; offset: number; bar: number };

export type MotionPlan = {
  accent?: string;
  accent2?: string;
  cuts?: CutFx[];
  chapters?: ChapterFx[];
  /** Секунды, в которые камера дёргается на акцентном слове. */
  hits?: number[];
  hook?: HookStep[];
  endCard?: EndCard | null;
  beats?: BeatGrid | null;
  sfx?: Sfx[];
  grain?: boolean;
  vignette?: boolean;
  flash?: boolean;
  effects?: boolean;
};
