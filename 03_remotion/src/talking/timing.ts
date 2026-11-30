import type { Segment, TalkingHeadProps } from "./types";

/**
 * Секунды -> кадры для нарезки.
 * `trimBefore` — откуда брать кадр в исходнике, `at` — куда его ставить на выходном
 * таймлайне (накапливается по кускам: склейка идёт подряд, без дыр и наложений).
 */
export const segmentsToFrames = (segments: Segment[], fps: number) => {
  let at = 0;
  return segments.map((s) => {
    const trimBefore = Math.round(s.start * fps);
    const durationInFrames = Math.max(1, Math.round((s.end - s.start) * fps));
    const placed = { ...s, trimBefore, durationInFrames, at };
    at += durationInFrames;
    return placed;
  });
};

export const talkingDuration = (p: TalkingHeadProps, fps: number): number => {
  if (p.segments?.length) {
    const last = segmentsToFrames(p.segments, fps).at(-1)!;
    return last.at + last.durationInFrames;
  }
  return Math.max(1, Math.round((p.words?.at(-1)?.end ?? 10) * fps));
};
