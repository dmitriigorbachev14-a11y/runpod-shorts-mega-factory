import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { CaptionTheme } from "../captions/CaptionTheme";
import type { CaptionsData, WordTiming } from "../captions/types";
import { SAFE_BOX, SAFE_MARGINS, SAFE_WIDTH, CAPTION_BOX } from "../lib/safe";
import { rigStyle } from "./motion/CameraRig";
import { MotionLayer } from "./motion/MotionLayer";
import type { CutFx } from "./motion/types";
import { PopCamera } from "./pop/PopCamera";
import { PopLayer } from "./pop/PopLayer";
import { segmentsToFrames } from "./timing";
import type { Broll, TalkingHeadProps } from "./types";

/** На сколько кадров новый кадр начинает въезжать до склейки (whip-pan). */
const WHIP_PRE = 4;

const isVideo = (src: string) => /\.(mp4|mov|webm|m4v)$/i.test(src);
const src = (p: string) => (/^https?:\/\//.test(p) ? p : staticFile(p));

/**
 * Группируем пословные таймкоды в строки по 2–4 слова:
 * разрыв больше 0.4 с, знак препинания или лимит слов закрывают строку.
 */
export const groupWords = (words: WordTiming[], maxWords = 3): CaptionsData => {
  const lines: { words: WordTiming[] }[] = [];
  let cur: WordTiming[] = [];
  words.forEach((w, i) => {
    const prev = words[i - 1];
    const gap = prev ? w.start - prev.end : 0;
    const endsSentence = prev ? /[.!?…]$/.test(prev.text) : false;
    if (cur.length && (cur.length >= maxWords || gap > 0.4 || endsSentence || prev?.breakAfter)) {
      lines.push({ words: cur });
      cur = [];
    }
    cur.push({ text: w.text, start: w.start, end: w.end, emphasis: w.emphasis, breakAfter: w.breakAfter });
  });
  if (cur.length) lines.push({ words: cur });
  return { lines };
};

const mergeSpeech = (words: WordTiming[]) => {
  const out: [number, number][] = [];
  words.forEach((w) => {
    const last = out.at(-1);
    if (last && w.start - last[1] < 0.35) last[1] = Math.max(last[1], w.end);
    else out.push([w.start, w.end]);
  });
  return out;
};

const Guides: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: "none" }}>
    <div
      style={{
        position: "absolute",
        left: SAFE_BOX.left,
        top: SAFE_BOX.top,
        width: SAFE_WIDTH,
        height: SAFE_BOX.bottom - SAFE_BOX.top,
        border: "3px dashed rgba(255,60,60,0.85)",
      }}
    />
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: SAFE_MARGINS.bottom,
        borderTop: "3px dashed rgba(60,255,120,0.8)",
      }}
    />
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: SAFE_MARGINS.top,
        borderTop: "3px dashed rgba(60,160,255,0.8)",
      }}
    />
  </AbsoluteFill>
);

const BrollLayer: React.FC<{ b: Broll; frames: number }> = ({ b, frames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fade = Math.min(8, Math.max(2, Math.round(frames * 0.12)));
  const opacity = frames <= 2 ? 1 : Math.min(1, frame / fade, (frames - frame) / fade);
  const media = isVideo(b.src) ? (
    <OffthreadVideo
      src={src(b.src)}
      muted
      trimBefore={Math.round((b.from ?? 0) * fps)}
      style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: b.focus ?? "center" }}
    />
  ) : (
    <Img src={src(b.src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: b.focus ?? "center" }} />
  );
  if (b.pip) {
    const pipW = 760;
    const pipH = 430;
    return (
      <div
        style={{
          position: "absolute",
          left: (1080 - pipW) / 2,
          top: SAFE_BOX.top + 40,
          width: pipW,
          height: pipH,
          borderRadius: 36,
          overflow: "hidden",
          boxShadow: "0 24px 60px rgba(0,0,0,0.55)",
          border: "6px solid rgba(255,255,255,0.92)",
          opacity,
          transform: `translateY(${(1 - opacity) * 24}px)`,
        }}
      >
        {media}
      </div>
    );
  }
  return (
    <AbsoluteFill style={{ opacity }}>
      {media}
      <AbsoluteFill style={{ backgroundColor: `rgba(0,0,0,${b.dim ?? 0.18})` }} />
    </AbsoluteFill>
  );
};

// небольшой хелпер, чтобы не тащить fps в OffthreadVideo-пропсы дважды

/**
 * Режим C: говорящая голова + нарезка пауз + B-roll + караоке-субтитры + ducking музыки.
 */
/**
 * Кусок склейки: медленный push-in / pull-out (чередуется по кускам), чтобы
 * статичная «говорящая голова» не выглядела стоп-кадром. Снаружи — «камера» из
 * CameraRig (whip-pan на входе, zoom-through, тряска на склейках и акцентах).
 */
type RigSegment = ReturnType<typeof segmentsToFrames>[number];

const SegmentVideo: React.FC<{
  s: RigSegment;
  index: number;
  pre: number;
  muted: boolean;
  enter?: CutFx;
  exit?: CutFx;
  hits: number[];
  pop?: TalkingHeadProps["pop"];
}> = ({ s, index, pre, muted, enter, exit, hits, pop }) => {
  const frame = useCurrentFrame();
  const t = frame / Math.max(1, s.durationInFrames + pre);
  const scale = index % 2 === 0 ? 1 + 0.03 * t : 1.03 - 0.03 * t;
  const video = (
    <div style={{ width: "100%", height: "100%", transform: `scale(${scale})`, transformOrigin: "50% 40%" }}>
      <OffthreadVideo
        src={src(s.src)}
        muted={muted}
        trimBefore={s.trimBefore - pre}
        trimAfter={s.trimBefore + s.durationInFrames}
        style={{ width: "100%", height: "100%", objectFit: "cover" }}
      />
    </div>
  );
  // pop-режим: камерой ведёт PopCamera (панч-ины, переходы), наезд-«дыхание» внутри уже не нужен
  if (pop) {
    return (
      <PopCamera pop={pop} index={index} frames={s.durationInFrames + pre} hits={hits}>
        <div style={{ width: "100%", height: "100%" }}>
          <OffthreadVideo
            src={src(s.src)}
            muted={muted}
            trimBefore={s.trimBefore - pre}
            trimAfter={s.trimBefore + s.durationInFrames}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </div>
      </PopCamera>
    );
  }
  return (
    <AbsoluteFill style={{ ...rigStyle(frame - pre, s.durationInFrames, { pre, enter, exit, hits }), overflow: "hidden" }}>
      {video}
    </AbsoluteFill>
  );
};

export const TalkingHeadShort: React.FC<TalkingHeadProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const segments = segmentsToFrames(
    props.segments?.length
      ? props.segments
      : props.source
        ? [{ src: props.source, start: 0, end: durationInFrames / fps }]
        : [],
    fps,
  );

  const words = React.useMemo(() => props.words ?? [], [props.words]);
  const data = React.useMemo(() => groupWords(words, props.captionTheme === "kinetic-01" ? 4 : 3), [words, props.captionTheme]);
  const speech = React.useMemo(() => mergeSpeech(words), [words]);
  const duckTo = props.duckTo ?? 0.12;
  const base = props.music?.volume ?? 0.45;

  // Плавный ducking: считаем целевую громкость по кадрам и сглаживаем 6 кадрами.
  const volumes = React.useMemo(() => {
    const raw = Array.from({ length: durationInFrames }, (_, f) => {
      const t = f / fps;
      const talking = speech.some(([a, b]) => t >= a - 0.1 && t <= b + 0.2);
      return talking ? duckTo : base;
    });
    return raw.map((_, f) => {
      let sum = 0;
      let n = 0;
      for (let k = -3; k <= 3; k++) {
        const i = Math.min(raw.length - 1, Math.max(0, f + k));
        sum += raw[i];
        n++;
      }
      return sum / n;
    });
  }, [speech, durationInFrames, fps, duckTo, base]);

  const captionTop = props.captionTop ?? CAPTION_BOX.top; // 1230
  const captionBottom = props.captionBottom ?? CAPTION_BOX.bottom; // 1500 (снизу 420 px)

  const cuts = props.motion?.cuts ?? [];
  const hasVoice = Boolean(props.voice?.src);
  const hitsAll = (props.pop?.hits ?? props.motion?.hits ?? []).map((t) => Math.round(t * fps));
  const popMode = Boolean(props.pop);
  const popHitsByShot = React.useMemo(() => {
    // акценты pop-режима: кадры относительно начала каждого сегмента
    const out: number[][] = segments.map(() => []);
    if (!props.pop?.hits) return out;
    for (const t of props.pop.hits) {
      const f = Math.round(t * fps);
      const i = segments.findIndex((s) => f >= s.at && f < s.at + s.durationInFrames);
      if (i >= 0) out[i].push(f - segments[i].at);
    }
    return out;
  }, [props.pop, segments, fps]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {segments.map((s, i) => {
        // склейка на входе / на выходе этого куска (кадры выходного таймлайна)
        const startFrame = s.at;
        const endFrame = s.at + s.durationInFrames;
        const enter = cuts.find((c) => Math.round(c.at * fps) === startFrame);
        const exit = cuts.find((c) => Math.round(c.at * fps) === endFrame);
        const pre = popMode ? 0 : enter?.kind === "whip" ? Math.min(WHIP_PRE, s.trimBefore) : 0;
        const hits = popMode ? popHitsByShot[i] : hitsAll.filter((h) => h >= startFrame && h < endFrame).map((h) => h - startFrame);
        return (
          <Sequence key={`seg-${i}`} from={s.at - pre} durationInFrames={s.durationInFrames + pre} name={`Cut ${i + 1}`}>
            <SegmentVideo s={s} index={i} pre={pre} muted={hasVoice} enter={enter} exit={exit} hits={hits} pop={popMode ? props.pop ?? undefined : undefined} />
          </Sequence>
        );
      })}

      {(props.broll ?? []).map((b, i) => {
        const at = Math.round(b.at * fps);
        const dur = Math.round((b.duration ?? 2.4) * fps);
        return (
          <Sequence key={`broll-${i}`} from={at} durationInFrames={dur} name={`B-roll ${i + 1}`}>
            <BrollLayer b={b} frames={dur} />
          </Sequence>
        );
      })}

      {props.title ? (
        <div
          style={{
            position: "absolute",
            left: SAFE_BOX.left,
            width: SAFE_WIDTH,
            top: SAFE_BOX.top,
            textAlign: "center",
            fontFamily: "Montserrat, sans-serif",
            fontWeight: 900,
            fontSize: 58,
            lineHeight: 1.15,
            color: "#fff",
            textShadow: "0 6px 24px rgba(0,0,0,0.75)",
          }}
        >
          {props.title}
        </div>
      ) : null}

      {props.hook && frame < Math.round(2.6 * fps) ? (
        <div
          style={{
            position: "absolute",
            left: SAFE_BOX.left,
            width: SAFE_WIDTH,
            top: SAFE_BOX.top + 120,
            textAlign: "center",
            fontFamily: "Montserrat, sans-serif",
            fontWeight: 900,
            fontSize: 72,
            lineHeight: 1.1,
            color: "#FFD23F",
            opacity: interpolate(frame, [0, 6, 2.4 * fps, 2.6 * fps], [0, 1, 1, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
            textShadow: "0 6px 26px rgba(0,0,0,0.8)",
          }}
        >
          {props.hook}
        </div>
      ) : null}

      {props.motion && !popMode ? <MotionLayer motion={props.motion} durationInFrames={durationInFrames} /> : null}

      {popMode && props.pop ? (
        <PopLayer
          pop={props.pop}
          segments={segments.map((s) => ({ at: s.at, frames: s.durationInFrames }))}
          total={durationInFrames / fps}
        />
      ) : null}

      {props.captions === false || popMode || frame < Math.round((props.captionsFrom ?? 0) * fps) ? null : (
        <div
          style={{
            position: "absolute",
            left: SAFE_BOX.left,
            width: SAFE_WIDTH,
            top: captionTop,
            height: captionBottom - captionTop,
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <CaptionTheme
            data={data}
            theme={props.captionTheme ?? "beast"}
            primaryColor={props.primaryColor ?? "#FFFFFF"}
            secondaryColor={props.secondaryColor ?? "#FFE01B"}
            fontSize={props.fontSize ?? 86}
          />
        </div>
      )}

      {props.music ? (
        <Audio
          src={src(props.music.src)}
          trimBefore={Math.round((props.music.start ?? 0) * fps)}
          volume={(f) => {
            const v = volumes[Math.min(volumes.length - 1, Math.max(0, Math.round(f)))] ?? base;
            return v * interpolate(f, [0, 10], [0, 1], { extrapolateRight: "clamp" });
          }}
        />
      ) : null}

      {props.voice?.src ? <Audio src={src(props.voice.src)} volume={props.voice.volume ?? 1} /> : null}

      {props.guides ? <Guides /> : null}
    </AbsoluteFill>
  );
};
