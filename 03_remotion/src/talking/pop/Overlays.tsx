/**
 * Оверлеи pop-слоя: лучи-акцент, глитч на склейке, вспышка, зерно, нижнее затемнение,
 * полоса прогресса и энд-карта. Адаптация glitch-text / vignette-pulse / noise-grain /
 * subscribe-reminder / end-card из 04_references/remotion-templates.
 */
import React from "react";
import { AbsoluteFill, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { SAFE_BOX, SAFE_WIDTH } from "../../lib/safe";
import { FONT_POP } from "./fonts";
import type { EndCard } from "./types";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/* ───────────────────────── лучи от краёв к центру ───────────────────────── */

export const Burst: React.FC<{ at: number; color?: string; strength?: number }> = ({ at, color = "#FFFFFF", strength = 1 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = frame - Math.round(at * fps);
  if (f < 0 || f > 14) return null;
  const a = interpolate(f, [0, 1, 14], [0, 0.5, 0], clamp) * strength;
  const rot = f * 2.2;
  return (
    <AbsoluteFill
      style={{
        opacity: a,
        // частокол клиньев от краёв — «comic focus lines»; маска оставляет только периферию
        backgroundImage: `repeating-conic-gradient(from ${rot}deg at 50% 46%, ${color} 0deg 3.2deg, transparent 3.2deg 11deg)`,
        WebkitMaskImage: "radial-gradient(ellipse 52% 40% at 50% 46%, transparent 62%, #000 100%)",
        maskImage: "radial-gradient(ellipse 52% 40% at 50% 46%, transparent 62%, #000 100%)",
        mixBlendMode: "screen",
      }}
    />
  );
};

/* ───────────────────────── вспышка на переходе ───────────────────────── */

export const Flash: React.FC<{ at: number; frames?: number; peak?: number; color?: string }> = ({ at, frames = 5, peak = 0.62, color = "#FFFFFF" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = frame - Math.round(at * fps);
  if (f < 0 || f > frames) return null;
  return <AbsoluteFill style={{ backgroundColor: color, opacity: interpolate(f, [0, 1, frames], [0, peak, 0], clamp) }} />;
};

/* ───────────────────────── глитч на склейке ───────────────────────── */

export const Glitch: React.FC<{ at: number; frames?: number }> = ({ at, frames = 7 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = frame - Math.round(at * fps);
  if (f < 0 || f > frames) return null;
  const k = 1 - f / frames;
  const bars = Array.from({ length: 9 }).map((_, i) => {
    const y = random(`gy${i}`) * 100;
    const h = 1.2 + random(`gh${i}`) * 5;
    const x = (random(`gx${i}`) - 0.5) * 260 * k;
    const tint = i % 3 === 0 ? "rgba(255,40,90,0.5)" : i % 3 === 1 ? "rgba(40,230,255,0.45)" : "rgba(255,255,255,0.5)";
    return { y, h, x, tint };
  });
  return (
    <AbsoluteFill>
      {bars.map((b, i) => (
        <div key={i} style={{ position: "absolute", left: 0, right: 0, top: `${b.y}%`, height: `${b.h}%`, transform: `translateX(${b.x}px)`, background: b.tint, mixBlendMode: "screen" }} />
      ))}
      {/* тонкие «срывы строки» */}
      <div style={{ position: "absolute", inset: 0, backgroundImage: `repeating-linear-gradient(0deg, transparent 0px, transparent ${5 + f}px, rgba(0,0,0,${0.22 * k}) ${6 + f}px)`, opacity: k }} />
    </AbsoluteFill>
  );
};

/* ───────────────────────── зерно + затемнение снизу ───────────────────────── */

export const Grain: React.FC<{ opacity?: number }> = ({ opacity = 0.1 }) => {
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
        opacity,
      }}
    />
  );
};

/** Мягкое затемнение низа: субтитры читаются поверх любых плашек исходника. */
export const Scrim: React.FC = () => (
  <AbsoluteFill
    style={{
      background: "linear-gradient(180deg, rgba(0,0,0,0) 58%, rgba(0,0,0,0.5) 72%, rgba(0,0,0,0.78) 100%)",
    }}
  />
);

/** Верхняя полоса-прогресс: тонкая линия на верхней границе Safe Area с засечками глав. */
export const Progress: React.FC<{ marks: number[]; total: number; color?: string }> = ({ marks, total, color = "#FFE01B" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = Math.min(1, frame / Math.max(1, total * fps - 1));
  return (
    <div style={{ position: "absolute", left: SAFE_BOX.left, top: SAFE_BOX.top - 10, width: SAFE_WIDTH, height: 10 }}>
      <div style={{ position: "absolute", inset: 0, borderRadius: 99, background: "rgba(255,255,255,0.22)" }} />
      <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${p * 100}%`, borderRadius: 99, background: color }} />
      {marks.map((m, i) => (
        <div key={i} style={{ position: "absolute", left: `${(m / total) * 100}%`, top: -4, width: 5, height: 18, borderRadius: 3, background: "#FFFFFF", opacity: frame / fps >= m ? 1 : 0.55 }} />
      ))}
    </div>
  );
};

/* ───────────────────────── энд-карта ───────────────────────── */

const Icon: React.FC<{ kind: "save" | "bell"; color: string }> = ({ kind, color }) =>
  kind === "bell" ? (
    <div style={{ position: "relative", width: 40, height: 40 }}>
      <div style={{ position: "absolute", left: 5, top: 2, width: 30, height: 26, background: color, borderRadius: "15px 15px 4px 4px" }} />
      <div style={{ position: "absolute", left: 16, top: 28, width: 8, height: 8, background: color, borderRadius: 99 }} />
      <div style={{ position: "absolute", left: 0, top: 24, width: 40, height: 6, background: color, borderRadius: 3 }} />
    </div>
  ) : (
    <div style={{ position: "relative", width: 32, height: 40 }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: 32, height: 40, background: color, clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%)" }} />
    </div>
  );

export const EndCardView: React.FC<{ card: EndCard; beat: number }> = ({ card, beat }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const title = spring({ frame, fps, from: 0, to: 1, durationInFrames: 14, config: { damping: 11, mass: 0.6, stiffness: 260 } });
  return (
    <>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(4,6,12,0.5) 0%, rgba(4,6,12,0.6) 50%, #04060C 72%)" }} />
      <div
        style={{
          position: "absolute",
          left: SAFE_BOX.left,
          width: SAFE_WIDTH,
          top: 620,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 26,
          fontFamily: FONT_POP,
          transform: `scale(${(1.5 - 0.5 * title).toFixed(3)}) rotate(${(-4 + 4 * title).toFixed(2)}deg)`,
          opacity: title,
        }}
      >
        <div style={{ fontSize: 128, fontWeight: 900, lineHeight: 0.95, color: "#FFFFFF", textAlign: "center", WebkitTextStroke: "8px #0A0C14", paintOrder: "stroke fill", textShadow: "0 10px 0 rgba(0,0,0,0.5)" }}>
          {card.title}
        </div>
        {card.sub ? <div style={{ fontSize: 50, fontWeight: 800, color: "#FFE01B", textShadow: "0 4px 0 rgba(0,0,0,0.6)" }}>{card.sub}</div> : null}
        <div style={{ display: "flex", gap: 22, marginTop: 8 }}>
          {card.buttons.map((b, i) => {
            const s = spring({ frame: frame - 8 - i * 5, fps, from: 0, to: 1, durationInFrames: 16, config: { damping: 10, mass: 0.6, stiffness: 320 } });
            return (
              <div
                key={i}
                style={{
                  transform: `scale(${(s * (1 + 0.06 * beat)).toFixed(3)})`,
                  opacity: Math.min(1, s * 1.5),
                  background: b.color,
                  color: b.textColor ?? "#0B0E17",
                  borderRadius: 999,
                  padding: "20px 36px 22px 28px",
                  display: "flex",
                  alignItems: "center",
                  gap: 18,
                  fontSize: 46,
                  fontWeight: 900,
                  boxShadow: "0 10px 0 rgba(0,0,0,0.45)",
                  whiteSpace: "nowrap",
                }}
              >
                <Icon kind={b.icon ?? "save"} color={b.textColor ?? "#0B0E17"} />
                {b.text}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
};
