/**
 * Pop-слой — корень «стикер-поп» оверлея для TalkingHeadShort.
 * Рисует субтитры-поп, чипы глав, стикеры, лучи/вспышки/глитч, прогресс, энд-карту и играет SFX.
 * Камерой сегментов ведёт PopCamera (той же таблицей переходов).
 */
import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { CaptionBlock } from "./Captions";
import { usePopFonts } from "./fonts";
import { Burst, EndCardView, Flash, Glitch, Grain, Progress, Scrim } from "./Overlays";
import { Chip, StickerView } from "./Stickers";
import type { PopPlan } from "./types";

/** Сегмент на выходном таймлайне (кадры). */
export type PopSegment = { at: number; frames: number };

/** Переходы, разложенные по времени: на входе сегмента i и на выходе сегмента i-1. */
export const transitionEvents = (pop: PopPlan, segments: PopSegment[]) => {
  const out: { at: number; kind: "glitch" | "zoom"; frames?: number }[] = [];
  segments.forEach((s, i) => {
    const t = pop.transitions[String(i)];
    if (!t) return;
    if (t.kind === "glitch") out.push({ at: s.at / 30, kind: "glitch", frames: t.frames });
    else if (t.kind === "zoom" && t.flash) out.push({ at: s.at / 30, kind: "zoom" });
  });
  return out;
};

export const PopLayer: React.FC<{ pop: PopPlan; segments: PopSegment[]; total: number }> = ({ pop, segments, total }) => {
  usePopFonts();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  const beats = pop.beats ?? null;
  const beat = beats ? Math.max(0, 1 - ((((time - beats.offset) % beats.period) + beats.period) % beats.period) / 0.16) : 0;

  const capIndex = pop.captions.findIndex((c) => time >= c.words[0].start && time < c.until);
  const cap = capIndex >= 0 ? pop.captions[capIndex] : null;
  const endOn = Boolean(pop.endCard && time >= pop.endCard.at);
  const marks = pop.chapters.map((c) => c.at).filter((t) => t > 0.01);
  const events = transitionEvents(pop, segments);

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {pop.scrim === false ? null : <Scrim />}
      {pop.progress === false ? null : <Progress marks={marks} total={total} />}
      {(pop.bursts ?? []).map((b, i) => (
        <Burst key={`b${i}`} at={b.at} color={b.color} strength={b.strength} />
      ))}
      {events.map((e, i) => (e.kind === "glitch" ? <Glitch key={`g${i}`} at={e.at} frames={e.frames} /> : <Flash key={`f${i}`} at={e.at} />))}
      {pop.stickers.map((s, i) => (
        // время жизни — локальное: внутри Sequence кадр отсчитывается от появления стикера
        <Sequence key={`s${i}`} from={Math.round(s.at * fps)} durationInFrames={Math.max(1, Math.round((s.until - s.at) * fps))} name={`Стикер ${s.kind}`}>
          <StickerView s={s} />
        </Sequence>
      ))}
      {pop.chapters.map((c, i) => (
        <Sequence key={`c${i}`} from={Math.round(c.at * fps)} durationInFrames={Math.max(1, Math.round((c.until - c.at) * fps))} name={`Глава ${c.n}`}>
          <Chip c={c} />
        </Sequence>
      ))}
      {cap && !endOn ? <CaptionBlock cap={cap} index={capIndex} /> : null}
      {endOn && pop.endCard ? <EndCardView card={pop.endCard} beat={beat} /> : null}
      {pop.grain === false ? null : <Grain opacity={0.09} />}
      {pop.sfx.map((s, i) => (
        <Sequence key={`x${i}`} from={Math.max(0, Math.round(s.at * fps))} durationInFrames={50} name={`SFX ${s.kind}`}>
          <Audio src={staticFile(`sfx2/${s.kind}.wav`)} volume={s.volume ?? 0.4} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
