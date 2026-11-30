import type { WordTiming } from "../captions/types";
import type { MotionPlan } from "./motion/types";
import type { PopPlan } from "./pop/types";

/** Основное видео (путь внутри public/). */
export type SourceRef = string;

/** Отдельная дорожка речи (мастер-файл склейки), путь внутри public/. */
export type VoiceTrack = { src: string; volume?: number };

/** Кусок исходника, который остаётся после вырезания пауз (в секундах исходника). */
export type Segment = {
  src: string;
  start: number;
  end: number;
};

export type Broll = {
  src: string;
  /** С какой секунды выходного таймлайна показывать. */
  at: number;
  /** Длительность в секундах (по умолчанию 2.4). */
  duration?: number;
  /** С какой секунды исходного файла начинать. */
  from?: number;
  /** center | top | bottom | "50% 30%" */
  focus?: string;
  /** Картинка-в-картинке вместо полного экрана. */
  pip?: boolean;
  /** Затемнение под B-roll, 0..1. */
  dim?: number;
};

export type TalkingHeadProps = {
  /** Основное видео (путь внутри public/). */
  source?: string;
  /** Нарезка по паузам. Если пусто — берётся весь source. */
  segments?: Segment[];
  /** B-roll врезки. */
  broll?: Broll[];
  /** Пословные таймкоды на ВЫХОДНОМ таймлайне. */
  words?: WordTiming[];
  /**
   * Рисовать наши субтитры. `false` — когда текст уже впечатан в футаж:
   * words всё равно остаются и продолжают управлять ducking'ом музыки.
   */
  captions?: boolean;
  captionTheme?: "beast" | "karaoke" | "pop" | "kinetic-01";
  primaryColor?: string;
  secondaryColor?: string;
  fontSize?: number;
  /** Верх капчур-блока в px (по умолчанию 1230). */
  captionTop?: number;
  /** Нижняя граница капчур-блока в px (по умолчанию 1500 = 420 от низа). */
  captionBottom?: number;
  /** С какой секунды показывать субтитры (пока идёт кинетический хук — прячем, чтобы не дублировать слова). */
  captionsFrom?: number;
  hook?: string;
  music?: { src: string; volume?: number; start?: number } | null;
  /** Громкость музыки под речью (ducking), по умолчанию 0.12. */
  duckTo?: number;
  /** Показывать рамку Safe Area (только для превью). */
  guides?: boolean;
  /** Заголовок в верхней полосе, если нужен. */
  title?: string;
  /** Мастер-файл речи на выходном таймлайне. Если задан — видео сегментов замьючено. */
  voice?: VoiceTrack | null;
  /** Motion-оверлей: whip/punch-склейки, плашки глав, кинетический хук, энд-карта, SFX, биты. */
  motion?: MotionPlan | null;
  /** Pop-оверлей («стикер-поп»): субтитры-поп с плашками, камера с панч-инами, стикеры, энд-карта, SFX. */
  pop?: PopPlan | null;
};
