/**
 * Стикеры поверх кадра: чип главы, «×3» в звезде, карточка-уведомление, поле с печатающимся
 * текстом, штамп, плашка-закрытие, рукописные пометки. Адаптация notification-pop / typewriter-subtitle /
 * stat-counter / chapter-title / subscribe-reminder из 04_references/remotion-templates.
 *
 * Координаты стикеров задаются в плане (в пределах SAFE_BOX x 140…940, y 288…1248).
 */
import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { SAFE_BOX } from "../../lib/safe";
import { FONT_POP, FONT_SCRIPT } from "./fonts";
import type { ChapterChip, Sticker } from "./types";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const useLocal = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return { frame, fps };
};

const popSpring = (frame: number, fps: number, stiff = 300, damp = 12) =>
  spring({ frame, fps, from: 0, to: 1, durationInFrames: 16, config: { damping: damp, mass: 0.55, stiffness: stiff } });

/** Появление/уход по времени жизни стикера. */
const life = (frame: number, fps: number, seconds: number) => {
  const total = seconds * fps;
  const out = interpolate(frame, [total - 7, total], [1, 0], clamp);
  const sink = interpolate(frame, [total - 7, total], [0, 26], clamp);
  return { opacity: out, sink };
};

/* ───────────────────────── чип главы ───────────────────────── */

export const Chip: React.FC<{ c: ChapterChip }> = ({ c }) => {
  const { frame, fps } = useLocal();
  const left = c.side !== "right";
  const s = popSpring(frame, fps, 260, 14);
  const x = (1 - s) * (left ? -260 : 260);
  const total = Math.round((c.until - c.at) * fps);
  const out = interpolate(frame, [total - 6, total], [1, 0], clamp);
  const oy = interpolate(frame, [total - 6, total], [0, -40], clamp);
  const color = c.color ?? "#FFE01B";
  return (
    <div
      style={{
        position: "absolute",
        top: c.top ?? 300,
        [left ? "left" : "right"]: SAFE_BOX.right - 800,
        display: "flex",
        alignItems: "center",
        gap: 0,
        transform: `translate(${x.toFixed(1)}px, ${oy.toFixed(1)}px)`,
        opacity: Math.min(1, s * 1.3) * out,
        fontFamily: FONT_POP,
        fontWeight: 900,
      }}
    >
      <div
        style={{
          minWidth: 92,
          height: 92,
          padding: "0 18px",
          borderRadius: 999,
          background: color,
          color: "#0B0E17",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 50,
          zIndex: 2,
          boxShadow: "0 8px 0 rgba(0,0,0,0.4)",
          transform: `rotate(${(-6 + 6 * s).toFixed(2)}deg) scale(${(0.4 + 0.6 * s).toFixed(3)})`,
        }}
      >
        {c.n}
      </div>
      <div
        style={{
          marginLeft: -14,
          height: 92,
          padding: "0 34px 0 30px",
          borderRadius: 999,
          background: "#FFFFFF",
          color: "#0B0E17",
          display: "flex",
          alignItems: "center",
          fontSize: 46,
          whiteSpace: "nowrap",
          letterSpacing: 0.5,
          boxShadow: "0 8px 0 rgba(0,0,0,0.4)",
        }}
      >
        {c.label}
        <span style={{ marginLeft: 18, fontSize: 34, fontWeight: 800, color: "#8A8F9C" }}>
          {c.n}/{c.total}
        </span>
        <span style={{ display: "inline-flex", gap: 7, marginLeft: 14 }}>
          {Array.from({ length: c.total }).map((_, i) => (
            <span
              key={i}
              style={{
                width: 12,
                height: 12,
                borderRadius: 99,
                background: i < c.n ? color : "rgba(11,14,23,0.15)",
              }}
            />
          ))}
        </span>
      </div>
    </div>
  );
};

/* ───────────────────────── «×3» в звезде ───────────────────────── */

export const Stat: React.FC<{ s: Extract<Sticker, { kind: "stat" }> }> = ({ s }) => {
  const { frame, fps } = useLocal();
  const size = s.size ?? 300;
  const s0 = spring({ frame, fps, from: 0, to: 1, durationInFrames: 18, config: { damping: 9, mass: 0.6, stiffness: 260 } });
  const { opacity, sink } = life(frame, fps, s.until - s.at);
  const r = s.rotate ?? -10;
  const color = s.color ?? "#FFE01B";
  return (
    <div
      style={{
        position: "absolute",
        left: s.x,
        top: s.y,
        transform: `translate(-50%, -50%) translate(0, ${sink}px) rotate(${(r + (1 - s0) * -30).toFixed(2)}deg) scale(${(0.3 + 0.7 * s0).toFixed(3)})`,
        opacity: Math.min(1, s0 * 1.5) * opacity,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        fontFamily: FONT_POP,
        fontWeight: 900,
        whiteSpace: "nowrap",
      }}
    >
      {/* крупная цифра с белой обводкой — читается на любом фоне */}
      <div style={{ fontSize: size * 0.62, lineHeight: 0.9, color, WebkitTextStroke: "18px #FFFFFF", paintOrder: "stroke fill", textShadow: "0 12px 0 rgba(0,0,0,0.45)", letterSpacing: -4 }}>
        {s.value}
      </div>
      {s.label ? (
        <div style={{ marginTop: 14, fontSize: size * 0.15, background: "#FFFFFF", color: "#0B0E17", padding: "8px 24px 10px", borderRadius: 999, boxShadow: "0 8px 0 rgba(0,0,0,0.4)", letterSpacing: 2 }}>
          {s.label}
        </div>
      ) : null}
    </div>
  );
};

/* ───────────────────────── карточка-уведомление ───────────────────────── */

export const Note: React.FC<{ s: Extract<Sticker, { kind: "note" }> }> = ({ s }) => {
  const { frame, fps } = useLocal();
  const width = s.width ?? 620;
  const slide = spring({ frame, fps, from: 0, to: 1, durationInFrames: 18, config: { damping: 14, stiffness: 200, mass: 0.7 } });
  const { opacity, sink } = life(frame, fps, s.until - s.at);
  const color = s.iconColor ?? "#3DF29B";
  return (
    <div
      style={{
        position: "absolute",
        left: s.x,
        top: s.y,
        width,
        transform: `translate(-50%, 0) translate(${((1 - slide) * -640).toFixed(1)}px, ${sink}px)`,
        opacity: slide * opacity,
        background: "rgba(255,255,255,0.97)",
        borderRadius: 34,
        padding: "22px 28px 22px 22px",
        display: "flex",
        alignItems: "center",
        gap: 20,
        boxShadow: "0 10px 0 rgba(0,0,0,0.35), 0 24px 50px rgba(0,0,0,0.4)",
        fontFamily: FONT_POP,
      }}
    >
      <div style={{ width: 84, height: 84, borderRadius: 24, background: color, flex: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {/* «вложение»: скрепка-лист */}
        <div style={{ width: 40, height: 50, background: "#FFFFFF", borderRadius: 6, position: "relative" }}>
          <div style={{ position: "absolute", left: 8, top: 20, width: 24, height: 5, background: color, borderRadius: 3 }} />
          <div style={{ position: "absolute", left: 8, top: 31, width: 16, height: 5, background: color, borderRadius: 3 }} />
          <div style={{ position: "absolute", right: -1, top: -1, width: 16, height: 16, background: color, borderRadius: "0 6px 0 6px" }} />
        </div>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 30, fontWeight: 800, color: "#5A6070", letterSpacing: 0.5 }}>{s.title}</div>
        <div style={{ fontSize: 40, fontWeight: 900, color: "#0B0E17", lineHeight: 1.1, marginTop: 4 }}>{s.body}</div>
      </div>
    </div>
  );
};

/* ───────────────────────── поле с печатающимся текстом ───────────────────────── */

export const Prompt: React.FC<{ s: Extract<Sticker, { kind: "prompt" }> }> = ({ s }) => {
  const { frame, fps } = useLocal();
  const width = s.width ?? 700;
  const inS = popSpring(frame, fps, 240, 14);
  const cps = s.cps ?? 1.1;
  const chars = Math.min(s.text.length, Math.floor((frame - 10) * cps));
  const typed = s.text.slice(0, Math.max(0, chars));
  const done = chars >= s.text.length;
  const caretOn = !done || frame % 20 < 10;
  const { opacity, sink } = life(frame, fps, s.until - s.at);
  return (
    <div
      style={{
        position: "absolute",
        left: s.x,
        top: s.y,
        width,
        transform: `translate(-50%, 0) translateY(${((1 - inS) * -50 + sink).toFixed(1)}px) scale(${(0.85 + 0.15 * inS).toFixed(3)})`,
        opacity: Math.min(1, inS * 1.4) * opacity,
        background: "#0E1220",
        border: "5px solid #FFFFFF",
        borderRadius: 30,
        padding: "16px 26px 20px",
        boxShadow: "0 10px 0 rgba(0,0,0,0.45), 0 0 0 8px rgba(255,255,255,0.12)",
        fontFamily: FONT_POP,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <span style={{ width: 16, height: 16, borderRadius: 99, background: "#FF4D5E" }} />
        <span style={{ width: 16, height: 16, borderRadius: 99, background: "#FFE01B" }} />
        <span style={{ width: 16, height: 16, borderRadius: 99, background: "#3DF29B" }} />
        <span style={{ marginLeft: 8, fontSize: 26, fontWeight: 800, color: "#9AA3B8", letterSpacing: 2 }}>{s.label ?? "ПРОМПТ"}</span>
      </div>
      <div style={{ fontSize: 40, fontWeight: 900, color: "#FFFFFF", lineHeight: 1.15, minHeight: 46 }}>
        {typed}
        <span style={{ display: "inline-block", width: 6, height: 44, marginLeft: 4, background: "#3DF29B", verticalAlign: "-6px", opacity: caretOn ? 1 : 0 }} />
      </div>
      {done && s.done ? (
        <div style={{ marginTop: 10, fontSize: 30, fontWeight: 900, color: "#0B0E17", background: "#3DF29B", display: "inline-block", padding: "6px 18px 8px", borderRadius: 999 }}>
          ✓ {s.done}
        </div>
      ) : null}
    </div>
  );
};

/* ───────────────────────── штамп ───────────────────────── */

export const Stamp: React.FC<{ s: Extract<Sticker, { kind: "stamp" }> }> = ({ s }) => {
  const { frame, fps } = useLocal();
  const drop = spring({ frame, fps, from: 0, to: 1, durationInFrames: 10, config: { damping: 16, mass: 0.9, stiffness: 500 } });
  const { opacity, sink } = life(frame, fps, s.until - s.at);
  const color = s.color ?? "#3DF29B";
  const r = s.rotate ?? -9;
  return (
    <div
      style={{
        position: "absolute",
        left: s.x,
        top: s.y,
        transform: `translate(-50%, -50%) rotate(${(r + (1 - drop) * 22).toFixed(2)}deg) scale(${(2.2 - 1.2 * drop).toFixed(3)}) translateY(${sink}px)`,
        opacity: interpolate(drop, [0, 0.55, 1], [0, 1, 1]) * opacity,
        border: `10px solid ${color}`,
        borderRadius: 28,
        padding: "10px 30px 14px",
        color,
        fontFamily: FONT_POP,
        fontWeight: 900,
        fontSize: 66,
        lineHeight: 1,
        whiteSpace: "nowrap",
        letterSpacing: 2,
        background: "rgba(6,9,16,0.72)",
        boxShadow: `0 0 0 4px rgba(6,9,16,0.72), inset 0 0 30px ${color}33`,
      }}
    >
      ✓ {s.text}
      {s.sub ? <div style={{ fontSize: 32, letterSpacing: 1, marginTop: 6, fontWeight: 800 }}>{s.sub}</div> : null}
    </div>
  );
};

/* ───────────────────────── плашка-закрытие ───────────────────────── */

export const Cover: React.FC<{ s: Extract<Sticker, { kind: "cover" }> }> = ({ s }) => {
  const { frame, fps } = useLocal();
  const s0 = popSpring(frame, fps, 380, 16);
  const total = Math.round((s.until - s.at) * fps);
  const out = interpolate(frame, [total - 5, total], [1, 0], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: s.x,
        top: s.y,
        transform: `translate(-50%, -50%) rotate(${(s.rotate ?? 0) + (1 - s0) * 14}deg) scale(${(0.5 + 0.5 * s0).toFixed(3)})`,
        opacity: Math.min(1, s0 * 1.5) * out,
        background: s.color ?? "#0B0E17",
        color: s.textColor ?? "#FFFFFF",
        fontFamily: FONT_POP,
        fontWeight: 900,
        fontSize: 38,
        letterSpacing: 1.5,
        padding: "8px 26px 12px",
        borderRadius: s.radius ?? 14,
        whiteSpace: "nowrap",
      }}
    >
      {s.text}
    </div>
  );
};

/* ───────────────────────── рукописные пометки ───────────────────────── */

const DoodleSvg: React.FC<{ s: Extract<Sticker, { kind: "doodle" }>; p: number }> = ({ s, p }) => {
  const w = s.w ?? 300;
  const h = s.h ?? 60;
  const color = s.color ?? "#FFE01B";
  const sw = s.size ?? 10;
  const pad = sw * 2;
  let d = "";
  let vb = `0 0 ${w + pad * 2} ${h + pad * 2}`;
  if (s.shape === "underline") {
    // волнистое подчёркивание
    const seg = 4;
    for (let i = 0; i <= seg; i++) {
      const x = pad + (w / seg) * i;
      const y = pad + h / 2 + (i % 2 === 0 ? -h * 0.22 : h * 0.22);
      d += i === 0 ? `M ${x} ${y}` : ` Q ${x - w / seg / 2} ${pad + (i % 2 === 0 ? h : 0)} ${x} ${y}`;
    }
  } else if (s.shape === "circle") {
    // незамкнутый овал «от руки»: два дуговых сегмента с нахлёстом
    const k = 1.04;
    d = `M ${pad + w * 0.5} ${pad} C ${pad + w * k} ${pad + h * 0.05} ${pad + w * k} ${pad + h * 0.95} ${pad + w * 0.5} ${pad + h} ` +
         `C ${pad - w * 0.04} ${pad + h * 1.02} ${pad - w * 0.04} ${pad - h * 0.03} ${pad + w * 0.56} ${pad + h * 0.06}`;
  } else if (s.shape === "cross") {
    d = `M ${pad} ${pad} L ${pad + w} ${pad + h} M ${pad + w} ${pad} L ${pad} ${pad + h}`;
  }
  const len = 1000; // pathLength нормирует штрих — не нужно мерить реальную длину
  return (
    <svg width={w + pad * 2} height={h + pad * 2} viewBox={vb} style={{ overflow: "visible" }}>
      <path d={d} stroke="rgba(0,0,0,0.5)" strokeWidth={sw + 6} fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength={len} strokeDasharray={len} strokeDashoffset={len * (1 - p)} />
      <path d={d} stroke={color} strokeWidth={sw} fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength={len} strokeDasharray={len} strokeDashoffset={len * (1 - p)} />
    </svg>
  );
};

const Arrow: React.FC<{ s: Extract<Sticker, { kind: "doodle" }>; p: number }> = ({ s, p }) => {
  const x1 = 0;
  const y1 = 0;
  const x2 = (s.x2 ?? s.x + 200) - s.x;
  const y2 = (s.y2 ?? s.y) - s.y;
  const mx = (x1 + x2) / 2 - (y2 - y1) * 0.22;
  const my = (y1 + y2) / 2 + (x2 - x1) * 0.22;
  const color = s.color ?? "#FFE01B";
  const sw = s.size ?? 10;
  const pad = 60;
  const minX = Math.min(x1, x2, mx) - pad;
  const minY = Math.min(y1, y2, my) - pad;
  const d = `M ${x1 - minX} ${y1 - minY} Q ${mx - minX} ${my - minY} ${x2 - minX} ${y2 - minY}`;
  const len = 1000;
  // наконечник: направление в конце кривой
  const ang = Math.atan2(y2 - my, x2 - mx);
  const hx = x2 - minX;
  const hy = y2 - minY;
  const a1 = ang + Math.PI * 0.82;
  const a2 = ang - Math.PI * 0.82;
  const head = `M ${hx + Math.cos(a1) * 34} ${hy + Math.sin(a1) * 34} L ${hx} ${hy} L ${hx + Math.cos(a2) * 34} ${hy + Math.sin(a2) * 34}`;
  return (
    <svg width={Math.max(x1, x2, mx) - minX + pad} height={Math.max(y1, y2, my) - minY + pad} style={{ overflow: "visible" }}>
      {[d, head].map((path, i) => (
        <g key={i}>
          <path d={path} stroke="rgba(0,0,0,0.5)" strokeWidth={sw + 6} fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength={len} strokeDasharray={len} strokeDashoffset={len * (1 - p)} />
          <path d={path} stroke={color} strokeWidth={sw} fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength={len} strokeDasharray={len} strokeDashoffset={len * (1 - p)} />
        </g>
      ))}
    </svg>
  );
};

export const Doodle: React.FC<{ s: Extract<Sticker, { kind: "doodle" }> }> = ({ s }) => {
  const { frame, fps } = useLocal();
  const draw = interpolate(frame, [2, 14], [0, 1], { ...clamp, easing: (t) => 1 - (1 - t) ** 2 });
  const total = Math.round((s.until - s.at) * fps);
  const out = interpolate(frame, [total - 5, total], [1, 0], clamp);
  const textIn = interpolate(frame, [10, 18], [0, 1], clamp);
  return (
    <div style={{ position: "absolute", left: s.x, top: s.y, transform: `rotate(${s.rotate ?? 0}deg) translate(-50%, -50%)`, opacity: out }}>
      {s.shape === "arrow" ? <Arrow s={s} p={draw} /> : <DoodleSvg s={s} p={draw} />}
      {s.text ? (
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: (s.h ?? 60) + 26,
            transform: `translateX(-50%) rotate(-4deg) scale(${textIn})`,
            fontFamily: FONT_SCRIPT,
            fontWeight: 700,
            fontSize: 74,
            color: s.color ?? "#FFE01B",
            WebkitTextStroke: "6px #0A0C14",
            paintOrder: "stroke fill",
            whiteSpace: "nowrap",
          }}
        >
          {s.text}
        </div>
      ) : null}
    </div>
  );
};

export const StickerView: React.FC<{ s: Sticker }> = ({ s }) => {
  switch (s.kind) {
    case "stat":
      return <Stat s={s} />;
    case "note":
      return <Note s={s} />;
    case "prompt":
      return <Prompt s={s} />;
    case "stamp":
      return <Stamp s={s} />;
    case "cover":
      return <Cover s={s} />;
    case "doodle":
      return <Doodle s={s} />;
    default:
      return null;
  }
};
