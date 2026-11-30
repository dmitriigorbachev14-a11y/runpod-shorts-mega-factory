/**
 * Motion-оверлей поверх TalkingHeadShort. Всё — адаптация компонентов из
 * 04_references/remotion-templates/templates (whip-pan, glitch-text, lower-third,
 * chapter-title, progress-steps, end-card, subscribe-reminder, vignette-pulse, noise-grain).
 *
 * Геометрия кадра 1080×1920 (см. src/lib/safe.ts):
 *   - прогресс-бар: y 1196…1206 — внутри SAFE_BOX, сразу над CAPTION_BOX;
 *   - плашки глав (lower-third): y 800…910 — по груди, ниже подбородка во всех шотах;
 *   - кинетический хук: y 520…940;
 *   - энд-карта: кнопка y 740…850.
 */
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { SAFE_BOX, SAFE_WIDTH } from "../../lib/safe";
import { FONT_BLACK, FONT_TEXT, useMotionFonts } from "./fonts";
import type { BeatGrid, ChapterFx, CutFx, EndCard, HookStep, MotionPlan, Sfx } from "./types";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Насколько «свежий» бит: 1 на ударе, спадает к следующему. */
const beatEnv = (time: number, beats: BeatGrid | null | undefined, span = 0.14) => {
  if (!beats) return 0;
  const phase = ((time - beats.offset) % beats.period + beats.period) % beats.period;
  return Math.max(0, 1 - phase / span);
};

const barEnv = (time: number, beats: BeatGrid | null | undefined, span = 0.35) => {
  if (!beats) return 0;
  const phase = ((time - beats.offset) % beats.bar + beats.bar) % beats.bar;
  return Math.max(0, 1 - phase / span);
};

/* ───────────────────────── вспышки на склейках ───────────────────────── */

const Flash: React.FC<{ cuts: CutFx[] }> = ({ cuts }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  let alpha = 0;
  for (const c of cuts) {
    const d = frame - Math.round(c.at * fps);
    const peak = c.kind === "whip" ? 0.8 : 0.16;
    alpha = Math.max(alpha, interpolate(d, [-1, 0, c.kind === "whip" ? 3 : 2], [0, peak, 0], clamp));
  }
  if (alpha <= 0.001) return null;
  return <AbsoluteFill style={{ backgroundColor: "#E6FBFF", opacity: alpha }} />;
};

/* ───────────────────────── виньетка + зерно ───────────────────────── */

const Vignette: React.FC<{ beats: BeatGrid | null | undefined }> = ({ beats }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pulse = 0.34 + 0.1 * barEnv(frame / fps, beats);
  return (
    <AbsoluteFill
      style={{
        background: "radial-gradient(ellipse 78% 62% at 50% 44%, rgba(0,0,0,0) 58%, rgba(0,0,0,1) 100%)",
        opacity: pulse,
      }}
    />
  );
};

const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  const ox = (frame * 7919) % 360;
  const oy = (frame * 104729) % 640;
  return (
    <AbsoluteFill
      style={{
        backgroundImage: `url(${staticFile("motion/grain.png")})`,
        backgroundRepeat: "repeat",
        backgroundPosition: `${-ox}px ${-oy}px`,
        mixBlendMode: "overlay",
        opacity: 0.16,
      }}
    />
  );
};

const EnergyOverlay: React.FC<{ cuts: CutFx[]; beats: BeatGrid | null | undefined; accent: string; accent2: string }> = ({ cuts, beats, accent, accent2 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  const g = beatEnv(time, beats, 0.18);
  const pulse = 0.35 + 0.65 * g;
  const scan = (frame * 9) % 1920;
  const current = cuts.reduce((best, c) => Math.abs(c.at - time) < Math.abs(best.at - time) ? c : best, cuts[0] ?? { at: 0, kind: "punch" as const });
  const delta = time - current.at;
  const shake = Math.max(0, 1 - Math.abs(delta) * 7);
  return (
    <>
      <AbsoluteFill style={{ pointerEvents: "none", opacity: 0.12 + 0.16 * pulse, background: `linear-gradient(115deg, transparent 0%, ${accent}22 48%, transparent 52%)`, transform: `translateX(${shake * (current.dir ?? 1) * 28}px)` }} />
      <AbsoluteFill style={{ pointerEvents: "none", opacity: 0.18 + 0.12 * pulse, backgroundImage: `repeating-linear-gradient(0deg, transparent 0px, transparent 7px, ${accent2}18 8px, transparent 10px)`, backgroundPosition: `0 ${-scan}px`, mixBlendMode: "screen" }} />
      <AbsoluteFill style={{ pointerEvents: "none", opacity: shake * 0.16, backgroundColor: accent2, mixBlendMode: "screen" }} />
      <div style={{ position: "absolute", left: SAFE_BOX.left, top: SAFE_BOX.top - 30, width: SAFE_WIDTH, height: 6, background: `linear-gradient(90deg, ${accent}, ${accent2}, transparent)`, opacity: 0.45 + 0.5 * pulse, boxShadow: `0 0 ${12 + 24 * pulse}px ${accent}` }} />
    </>
  );
};

/* ───────────────────────── прогресс-бар глав ───────────────────────── */

const Progress: React.FC<{ chapters: ChapterFx[]; beats: BeatGrid | null | undefined; accent: string }> = ({ chapters, beats, accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  const g = beatEnv(time, beats);
  const gap = 10;
  const w = (SAFE_WIDTH - gap * (chapters.length - 1)) / chapters.length;
  let active = 0;
  chapters.forEach((c, i) => {
    if (time >= c.at) active = i;
  });
  return (
    <div style={{ position: "absolute", left: SAFE_BOX.left, top: 1052, width: SAFE_WIDTH, height: 8, display: "flex", gap }}>
      {chapters.map((c, i) => {
        const fill = i < active ? 1 : i === active ? Math.min(1, Math.max(0, (time - c.at) / Math.max(0.01, c.end - c.at))) : 0;
        const lit = i === active;
        return (
          <div key={i} style={{ position: "relative", width: w, height: 10, borderRadius: 5, backgroundColor: "rgba(255,255,255,0.2)", overflow: "hidden", flex: "none" }}>
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                bottom: 0,
                width: `${fill * 100}%`,
                borderRadius: 5,
                backgroundColor: accent,
                boxShadow: lit ? `0 0 ${6 + 16 * g}px rgba(255,210,63,${0.45 + 0.5 * g})` : undefined,
              }}
            />
          </div>
        );
      })}
    </div>
  );
};

/* ───────────────────────── плашка главы (lower-third + chapter-title) ───────────────────────── */

const ChapterTag: React.FC<{ c: ChapterFx; accent: string; accent2: string; fps: number }> = ({ c, accent, accent2, fps }) => {
  const frame = useCurrentFrame();
  const right = c.side === "right";
  const hold = Math.round((c.duration ?? 1.9) * fps);
  const slide = spring({ frame, fps, from: -320, to: 0, durationInFrames: 18, config: { damping: 15, mass: 0.7, stiffness: 170 } });
  const out = interpolate(frame, [hold - 7, hold], [0, 1], clamp);
  const textOpacity = interpolate(frame, [3, 12], [0, 1], clamp);
  const line = interpolate(frame, [4, 16], [0, 100], clamp);
  return (
    <div style={{ position: "absolute", top: 930, height: 112, width: SAFE_WIDTH, [right ? "right" : "left"]: SAFE_BOX.right - SAFE_WIDTH, overflow: "visible" }}>
      <div style={{ display: "flex", flexDirection: right ? "row-reverse" : "row", alignItems: "stretch", justifyContent: "flex-start", transform: `translateX(${slide + out * (right ? -260 : 260)}px) skewX(-8deg)`, opacity: 1 - out }}>
        <div style={{ width: 112, flex: "none", backgroundColor: accent, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT_BLACK, fontWeight: 900, fontSize: 60, color: "#0B0F19" }}>
          {String(c.n).padStart(2, "0")}
        </div>
        <div style={{ position: "relative", backgroundColor: "rgba(7,11,20,0.84)", padding: "12px 30px 14px 26px", borderLeft: `6px solid ${accent2}`, borderRight: right ? `6px solid ${accent2}` : undefined, display: "flex", flexDirection: "column", justifyContent: "center", gap: 2 }}>
          <div style={{ fontFamily: FONT_BLACK, fontWeight: 900, fontSize: 54, lineHeight: 1.05, color: "#FFFFFF", textTransform: "uppercase", letterSpacing: 1, opacity: textOpacity, whiteSpace: "nowrap" }}>
            {c.title}
          </div>
          {c.sub ? (
            <div style={{ fontFamily: FONT_TEXT, fontWeight: 700, fontSize: 34, lineHeight: 1.1, color: accent, whiteSpace: "nowrap", opacity: textOpacity }}>
              {c.sub}
            </div>
          ) : null}
          <div style={{ position: "absolute", left: 20, bottom: 6, height: 4, width: `${line}%`, maxWidth: 240, backgroundColor: accent, borderRadius: 2 }} />
        </div>
      </div>
    </div>
  );
};

/* ───────────────────────── кинетический хук ───────────────────────── */

const HookLine: React.FC<{ step: HookStep; accent: string }> = ({ step, accent }) => {
  const parent = useCurrentFrame();
  const { fps } = useVideoConfig();
  // анимация отсчитывается от момента шага (step.at), а не от старта слоя
  const frame = parent - Math.round(step.at * fps);
  const pop = spring({ frame, fps, from: 0, to: 1, durationInFrames: 12, config: { damping: 12, mass: 0.6, stiffness: 190 } });
  const slam = step.style === "slam";
  const chip = step.style === "chip";
  const strike = interpolate(frame, [6, 13], [0, 100], clamp);
  const enter: React.CSSProperties = { transform: `scale(${1.7 - 0.7 * pop}) rotate(-2deg)`, opacity: pop, display: "inline-block", position: "relative" };
  const text: React.CSSProperties = slam
    ? { ...enter, fontFamily: FONT_BLACK, fontWeight: 900, fontSize: 104, lineHeight: 1.0, color: "#FFFFFF", padding: "6px 22px 10px", backgroundColor: "rgba(5,9,18,0.82)", borderLeft: `8px solid ${accent}`, borderRadius: 14 }
    : chip
      ? { fontFamily: FONT_BLACK, fontWeight: 900, fontSize: 48, lineHeight: 1, color: "#FFFFFF", backgroundColor: "#FF3B3B", padding: "10px 24px 12px", borderRadius: 999, transform: `scale(${pop})`, opacity: pop, display: "inline-block" }
      : { fontFamily: FONT_BLACK, fontWeight: 900, fontSize: 60, lineHeight: 1.05, color: accent, padding: "8px 20px 10px", backgroundColor: "rgba(5,9,18,0.82)", borderRadius: 12, transform: `translateX(${(1 - pop) * -40}px)`, opacity: pop, display: "inline-block" };
  return (
    <div>
      <span style={text}>
        {step.text}
        {step.strike ? (
          <span style={{ position: "absolute", left: "-4%", top: "50%", height: 12, width: "108%", backgroundColor: "#FF3B3B", transform: `scaleX(${strike / 100}) rotate(-3deg)`, transformOrigin: "left center", borderRadius: 6 }} />
        ) : null}
      </span>
    </div>
  );
};

const Brand: React.FC<{ step: HookStep; accent2: string }> = ({ step, accent2 }) => {
  const parent = useCurrentFrame();
  const { fps } = useVideoConfig();
  const frame = parent - Math.round(step.at * fps);
  const pop = spring({ frame, fps, from: 1.25, to: 1, durationInFrames: 12, config: { damping: 11, mass: 0.5, stiffness: 200 } });
  // glitch-text: разлёт RGB-каналов, затухающий после входа
  const amp = Math.max(0, 18 - frame * 1.6);
  const dx = Math.sin(frame * 2.3) * amp;
  const dy = Math.cos(frame * 1.7) * amp * 0.4;
  const text: React.CSSProperties = { position: "absolute", inset: 0, fontFamily: FONT_BLACK, fontWeight: 900, fontSize: 150, lineHeight: 1, letterSpacing: 4, display: "flex", alignItems: "center", justifyContent: "center", textTransform: "uppercase" };
  const line = interpolate(frame, [5, 20], [0, 100], clamp);
  return (
    <div style={{ position: "relative", height: 200 }}>
      <div style={{ ...text, color: "#00F0FF", transform: `scale(${pop}) translate(${dx}px, ${dy}px)`, mixBlendMode: "screen" }}>{step.text}</div>
      <div style={{ ...text, color: "#FF00C8", transform: `scale(${pop}) translate(${-dx}px, ${-dy}px)`, mixBlendMode: "screen" }}>{step.text}</div>
      <div style={{ ...text, color: "#FFFFFF", transform: `scale(${pop})`, textShadow: `0 0 36px ${accent2}` }}>{step.text}</div>
      <div style={{ position: "absolute", left: "50%", bottom: -18, height: 8, width: `${line}%`, transform: "translateX(-50%)", backgroundColor: accent2, borderRadius: 4 }} />
    </div>
  );
};

const Hook: React.FC<{ steps: HookStep[]; accent: string; accent2: string }> = ({ steps, accent, accent2 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  const visible = steps.filter((s) => time >= s.at && s.style !== "brand");
  const brand = steps.find((s) => s.style === "brand" && time >= s.at);
  if (!visible.length && !brand) return null;
  const leave = brand ? interpolate(frame, [Math.round(brand.at * fps), Math.round(brand.at * fps) + 5], [1, 0], clamp) : 1;
  return (
    <div style={{ position: "absolute", left: SAFE_BOX.left, top: 790, width: SAFE_WIDTH }}>
      <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 16 }}>
        {visible.length ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12, opacity: leave, transform: `translateX(${(1 - leave) * -80}px)` }}>
            {visible.map((s, i) => (
              <HookLine key={i} step={s} accent={accent} />
            ))}
          </div>
        ) : null}
        {brand ? <Brand step={brand} accent2={accent2} /> : null}
      </div>
    </div>
  );
};

/* ───────────────────────── энд-карта (subscribe-reminder) ───────────────────────── */

const EndCardView: React.FC<{ card: EndCard; beats: BeatGrid | null | undefined }> = ({ card, beats }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, from: 0, to: 1, durationInFrames: 14, config: { damping: 11, mass: 0.6, stiffness: 160 } });
  const g = beatEnv(frame / fps, beats);
  const scale = 0.6 + 0.4 * pop + 0.05 * g * pop;
  return (
    <div style={{ position: "absolute", left: SAFE_BOX.left, top: 936, width: SAFE_WIDTH, height: 112, display: "flex", justifyContent: "center", alignItems: "center" }}>
      <div
        style={{
          transform: `translateY(${(1 - pop) * 60}px) scale(${scale})`,
          opacity: pop,
          backgroundColor: "#FFFFFF",
          borderRadius: 999,
          padding: "20px 46px 22px 40px",
          display: "flex",
          alignItems: "center",
          gap: 20,
          boxShadow: "0 18px 50px rgba(0,0,0,0.5)",
        }}
      >
        <div style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: "#FF0033", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: 0, height: 0, borderLeft: "20px solid #FFFFFF", borderTop: "12px solid transparent", borderBottom: "12px solid transparent", marginLeft: 5 }} />
        </div>
        <div style={{ fontFamily: FONT_BLACK, fontWeight: 900, fontSize: 58, color: "#0B0F19", textTransform: "uppercase", whiteSpace: "nowrap" }}>{card.button ?? "ПОДПИШИСЬ"}</div>
      </div>
    </div>
  );
};

/* ───────────────────────── SFX ───────────────────────── */

const SfxLayer: React.FC<{ sfx: Sfx[] }> = ({ sfx }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {sfx.map((s, i) => (
        <Sequence key={i} from={Math.round(s.at * fps)} durationInFrames={45} name={`SFX ${s.kind}`}>
          <Audio src={staticFile(`sfx/${s.kind}.wav`)} volume={s.volume ?? 0.4} />
        </Sequence>
      ))}
    </>
  );
};

/* ───────────────────────── корень слоя ───────────────────────── */

export const MotionLayer: React.FC<{ motion: MotionPlan; durationInFrames: number }> = ({ motion, durationInFrames }) => {
  useMotionFonts();
  const { fps } = useVideoConfig();
  const accent = motion.accent ?? "#FFD23F";
  const accent2 = motion.accent2 ?? "#35F0E8";
  const beats = motion.beats ?? null;
  const chapters = motion.chapters ?? [];
  const cuts = motion.cuts ?? [];
  const hookStart = motion.hook?.[0]?.at ?? 0;
  // хук живёт до первой склейки после его начала (whip уводит кадр — хук уходит вместе с ним)
  const hookEnd = cuts.find((c) => c.at > hookStart + 0.3)?.at ?? hookStart + 3.5;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {motion.vignette === false ? null : <Vignette beats={beats} />}
      {motion.grain === false ? null : <Grain />}
      {motion.flash === false ? null : <Flash cuts={cuts} />}
      {motion.effects === false ? null : <EnergyOverlay cuts={cuts} beats={beats} accent={accent} accent2={accent2} />}
      {chapters.length ? <Progress chapters={chapters} beats={beats} accent={accent} /> : null}
      {chapters.slice(1).map((c, i) => (
        <Sequence key={`ch-${i}`} from={Math.round(c.at * fps)} durationInFrames={Math.round((c.duration ?? 1.9) * fps)} name={`Глава ${c.n}`}>
          <ChapterTag c={c} accent={accent} accent2={accent2} fps={fps} />
        </Sequence>
      ))}
      {motion.hook?.length ? (
        <Sequence from={Math.max(0, Math.round(hookStart * fps))} durationInFrames={Math.max(1, Math.round(hookEnd * fps) - Math.max(0, Math.round(hookStart * fps)))} name="Хук">
          <Hook steps={motion.hook} accent={accent} accent2={accent2} />
        </Sequence>
      ) : null}
      {motion.endCard ? (
        <Sequence from={Math.round(motion.endCard.at * fps)} durationInFrames={Math.max(1, durationInFrames - Math.round(motion.endCard.at * fps))} name="Энд-карта">
          <EndCardView card={motion.endCard} beats={beats} />
        </Sequence>
      ) : null}
      <SfxLayer sfx={motion.sfx ?? []} />
    </AbsoluteFill>
  );
};
