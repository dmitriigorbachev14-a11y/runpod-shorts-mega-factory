/**
 * Единые константы кадра и Safe Area для всей фабрики.
 * 1080x1920, 30 fps, до 60 секунд.
 */

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;
export const MAX_SECONDS = 60;

export const checkedDuration = (name: string, frames: number, fps = FPS) => {
  if (!Number.isSafeInteger(frames) || frames < 1) {
    throw new Error(name + ": длительность должна быть положительным числом кадров");
  }
  if (frames > MAX_SECONDS * fps) {
    throw new Error(name + ": " + (frames / fps).toFixed(2) + " с — больше лимита " + MAX_SECONDS + " с");
  }
  return frames;
};

/**
 * Минимумы, которые требует заказчик:
 * сверху >= 150 px, снизу >= 420 px, справа >= 140 px.
 */
export const SAFE_MIN = {
  top: 150,
  bottom: 420,
  left: 60,
  right: 140,
} as const;

/**
 * Рабочая безопасная зона фабрики.
 * Взята самая строгая из трёх платформ (Shorts + Reels + VK Клипы) и с запасом
 * перекрывает SAFE_MIN. Все композиции обязаны держать текст внутри неё.
 *
 * Границы: x 140..940, y 288..1248.
 */
export const SAFE_BOX = {
  left: 140,
  right: 940,
  top: 288,
  bottom: 1248,
} as const;

export const SAFE_WIDTH = SAFE_BOX.right - SAFE_BOX.left; // 800
export const SAFE_HEIGHT = SAFE_BOX.bottom - SAFE_BOX.top; // 960

/**
 * Зона субтитров режима C. Она ниже SAFE_BOX, но всё ещё соблюдает
 * требование «снизу >= 420 px»: блок заканчивается ровно на 1500.
 * Заголовки, списки и графика туда не заходят — только речь.
 */
export const CAPTION_BOX = {
  left: 140,
  right: 940,
  top: 1230,
  bottom: 1500,
} as const;

/** Отступы от краёв кадра (для проверок). */
export const SAFE_MARGINS = {
  top: SAFE_BOX.top,
  bottom: HEIGHT - SAFE_BOX.bottom, // 672
  left: SAFE_BOX.left, // 140
  right: WIDTH - SAFE_BOX.right, // 140
} as const;

/** Три горизонтальные полосы внутри Safe Area — как в reels-kit. */
export const BANDS = {
  top: [288, 600],
  middle: [600, 930],
  lower: [930, 1248],
} as const;

export type Band = keyof typeof BANDS;

/** Проверка, что прямоугольник текста не вылезает из Safe Area (для prepare/CI). */
export const insideSafe = (box: { x: number; y: number; width: number; height: number }) =>
  box.x >= SAFE_BOX.left &&
  box.y >= SAFE_BOX.top &&
  box.x + box.width <= SAFE_BOX.right &&
  box.y + box.height <= SAFE_BOX.bottom;
