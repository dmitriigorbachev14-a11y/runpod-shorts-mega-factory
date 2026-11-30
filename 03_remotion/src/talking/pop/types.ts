/**
 * План «pop»-оверлея для TalkingHeadShort — стиль «стикер-поп» (v3, фри).
 * Всё декларативное: слой только рисует то, что записано в плане.
 * Геометрия кадра 1080×1920, Safe Area: x 140…940, y 288…1248; субтитры — до y 1500 (src/lib/safe.ts).
 */

/** Цвет плашки под выделенным словом. */
export type PillColor = "green" | "red" | "yellow" | "blue" | "purple" | "cyan";

/** Фраза субтитров: слова с таймингом и, возможно, плашкой. */
export type PopWord = {
  text: string;
  start: number;
  end: number;
  hl?: PillColor;
};

export type PopCaption = {
  /** До какого момента показывать (секунды выходного таймлайна). */
  until: number;
  words: PopWord[];
};

/** Камера на сегменте: панч-ин, медленный наезд, точка фокуса. */
export type ShotCam = {
  /** Масштаб на входе (1 = весь кадр). */
  scale: number;
  /** Дополнительный наезд за время шота. */
  push?: number;
  /** Точка фокуса в % ширины/высоты кадра. */
  ox?: number;
  oy?: number;
};

/** Переход на стыке сегментов. */
export type Transition =
  | { kind: "punch" }
  | { kind: "zoom"; flash?: boolean }
  | { kind: "glitch"; frames?: number }
  | { kind: "rubber" };

export type ChapterChip = {
  at: number;
  until: number;
  n: number;
  total: number;
  label: string;
  side?: "left" | "right";
  top?: number;
  /** Цветной кружок с номером. */
  color?: string;
};

type StickerBase = { at: number; until: number; x: number; y: number };

/** «×3» в звезде-взрыве (comic starburst). */
export type StatSticker = StickerBase & {
  kind: "stat";
  value: string;
  label?: string;
  color?: string;
  /** Диаметр звезды, px. */
  size?: number;
  rotate?: number;
};

/** Карточка-уведомление (notification-pop). */
export type NoteSticker = StickerBase & {
  kind: "note";
  title: string;
  body: string;
  iconColor?: string;
  /** Ширина карточки. */
  width?: number;
};

/** Поле ввода с печатающимся текстом (typewriter). */
export type PromptSticker = StickerBase & {
  kind: "prompt";
  text: string;
  /** Скорость печати, символов в кадр. */
  cps?: number;
  label?: string;
  /** Когда текст уже напечатан: показать «✓» и результат. */
  done?: string;
  width?: number;
};

/** Плашка-штамп: въезжает с ударом и поворотом. */
export type StampSticker = StickerBase & {
  kind: "stamp";
  text: string;
  sub?: string;
  color?: string;
  rotate?: number;
};

/** Просто закрыть впаянный в исходник элемент. */
export type CoverSticker = StickerBase & {
  kind: "cover";
  text: string;
  color?: string;
  textColor?: string;
  rotate?: number;
  radius?: number;
};

/** Рукописная пометка (Caveat) со стрелкой или подчёркиванием. */
export type DoodleSticker = StickerBase & {
  kind: "doodle";
  text?: string;
  /** underline | circle | arrow | cross */
  shape: "underline" | "circle" | "arrow" | "cross";
  w?: number;
  h?: number;
  color?: string;
  rotate?: number;
  /** Для arrow: конец стрелки (x2, y2), начало — x, y. */
  x2?: number;
  y2?: number;
  size?: number;
};

export type Sticker = StatSticker | NoteSticker | PromptSticker | StampSticker | CoverSticker | DoodleSticker;

/** Вспышка «лучей» от краёв к центру (comic focus lines) на акценте. */
export type Burst = { at: number; color?: string; strength?: number };

export type PopSfx = { at: number; kind: string; volume?: number };

export type EndCard = {
  at: number;
  title: string;
  sub?: string;
  buttons: { text: string; color: string; textColor?: string; icon?: "save" | "bell" }[];
};

export type PopPlan = {
  captions: PopCaption[];
  /** Камера по индексу сегмента. */
  cams: ShotCam[];
  /** Переходы: индекс сегмента, на который приходит склейка (1..n-1). */
  transitions: Record<string, Transition>;  chapters: ChapterChip[];
  stickers: Sticker[];
  bursts?: Burst[];
  /** Секунды, в которые камера делает короткий панч (на ключевом слове). */
  hits?: number[];
  sfx: PopSfx[];
  endCard?: EndCard | null;
  /** Сетка битов: t = offset + k · period. */
  beats?: { period: number; offset: number } | null;
  colors?: { green?: string; red?: string; yellow?: string; blue?: string; purple?: string; cyan?: string };
  grain?: boolean;
  scrim?: boolean;
  /** Верхняя полоса-прогресс (тонкая линия). */
  progress?: boolean;
};
