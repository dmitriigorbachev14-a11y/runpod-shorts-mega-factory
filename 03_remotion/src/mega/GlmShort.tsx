import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  staticFile,
  Easing,
  interpolate,
  random,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { fitText } from "@remotion/layout-utils";
import { FPS, HAND_FONT, SAFE, Stage, UI_FONT, clamp, tween, typed, useBrand } from "../reels/lib/kit";
import clipsData from "../../public/glm/clips.json";
import { CAPTION_BOX } from "../lib/safe";

/* ───────────────────────── data ───────────────────────── */

type Word = { t: number; e: number; w: string };
type Clip = { id: string; src: string; start: number; end: number; speed: number; duration: number; words: Word[] };
const CLIPS = clipsData as unknown as Clip[];
const clip = (id: string): Clip => CLIPS.find((c) => c.id === id)!;
const fr = (s: number) => Math.round(s * FPS);
/** Seconds of a take we actually use: the planned range, plus a hair so the last word is not clipped. */
const planned = (c: Clip) => Math.min(c.duration, (c.end - c.start) / c.speed + 0.15);
const durOf = (id: string) => fr(planned(clip(id)));
const src = (c: Clip) => staticFile(`glm/${c.id}.mp4`);
const at = (c: Clip, text: string, nth = 0) => {
  const hits = c.words.filter((w) => w.w.replace(/[,.?!]/g, "").toLowerCase() === text.toLowerCase());
  return hits[nth]?.t;
};

type Kind = "cut" | "whip" | "zoom" | "flash" | "glitch" | "fade";
type Seg = { key: string; clip?: Clip; dur: number; kind: Kind; from: number };

const build = (): Seg[] => {
  const plan: Omit<Seg, "from">[] = [
    { key: "hook", clip: clip("c01"), dur: durOf("c01"), kind: "cut" },
    { key: "intro", dur: 66, kind: "flash" },
    { key: "cam2", clip: clip("c02"), dur: durOf("c02"), kind: "zoom" },
    { key: "opencode", clip: clip("c03"), dur: durOf("c03"), kind: "whip" },
    { key: "promptA", clip: clip("c04"), dur: durOf("c04"), kind: "zoom" },
    { key: "promptB", clip: clip("c05"), dur: durOf("c05"), kind: "glitch" },
    { key: "minutes", clip: clip("c06"), dur: durOf("c06"), kind: "whip" },
    { key: "capable", clip: clip("c07"), dur: durOf("c07"), kind: "flash" },
    { key: "question", clip: clip("c08"), dur: durOf("c08"), kind: "glitch" },
    { key: "best", clip: clip("c09"), dur: durOf("c09"), kind: "zoom" },
    { key: "codex", clip: clip("c10"), dur: durOf("c10"), kind: "whip" },
    { key: "end", dur: 70, kind: "fade" },
  ];
  let from = 0;
  return plan.map((s) => {
    const out = { ...s, from };
    from += s.dur;
    return out;
  });
};
const SEGS = build();
export const GLM_TOTAL = SEGS[SEGS.length - 1].from + SEGS[SEGS.length - 1].dur;
const seg = (key: string) => SEGS.find((s) => s.key === key)!;

const ACCENT = "#FFD60A";
const CYAN = "#4DE3FF";
const MAGENTA = "#FF3DB8";

/* ───────────────────────── helpers ───────────────────────── */

const outline = (w: number) =>
  Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `${(Math.cos(a) * w).toFixed(1)}px ${(Math.sin(a) * w).toFixed(1)}px 0 #000`;
  }).join(", ");

const ease = Easing.out(Easing.cubic);
function inLook(lf: number, kind: Kind) {
  const L = { x: 0, skew: 0, scale: 1, blur: 0, veil: 0, veilColor: "#000" };
  if (kind === "whip") {
    const p = tween(lf, 0, 7, 0, 1, ease);
    L.x = 170 * (1 - p);
    L.skew = -8 * (1 - p);
    L.scale = 1.28 - 0.28 * p;
    L.blur = 18 * (1 - p);
  } else if (kind === "zoom") {
    const p = tween(lf, 0, 9, 0, 1, Easing.out(Easing.quad));
    L.scale = 2.5 - 1.5 * p;
    L.blur = 14 * (1 - p);
  } else if (kind === "flash") {
    const p = tween(lf, 0, 8, 0, 1, Easing.out(Easing.quad));
    L.scale = 1.06 - 0.06 * p;
    L.veil = 1 - p;
    L.veilColor = "#fff";
  } else if (kind === "fade") {
    L.veil = 1 - tween(lf, 0, 8, 0, 1, Easing.linear);
  }
  return L;
}

const Sfx: React.FC<{ at: number; file: string; vol?: number; len?: number }> = ({ at, file, vol = 0.5, len = 45 }) => (
  <Sequence from={at} durationInFrames={len} layout="none">
    <Audio src={staticFile(`sfx2/${file}.wav`)} volume={vol} />
  </Sequence>
);

// Slow push-in plus punch-ins that jump the framing at given local times.
const push = (lf: number, dur: number, punches: number[] = [], base = 1.04) => {
  const n = punches.filter((p) => lf >= p).length;
  return (1 + (base - 1) * (lf / Math.max(1, dur))) * (n % 2 ? 1.09 : 1);
};

// Decaying shake (camera-shake pattern), triggered at local frame `at`.
const shake = (lf: number, at: number, amp = 16) => {
  const d = lf - at;
  if (d < 0 || d > 22) return { x: 0, y: 0, r: 0 };
  const a = interpolate(d, [0, 22], [amp, 0], clamp);
  return { x: Math.sin(d * 0.9) * a, y: Math.cos(d * 1.2) * a, r: Math.sin(d * 0.7) * a * 0.12 };
};

const chunks = (ws: Word[]): Word[][] => {
  const out: Word[][] = [];
  let cur: Word[] = [];
  for (const w of ws) {
    const prev = cur[cur.length - 1];
    const len = cur.map((x) => x.w).join(" ").length;
    if (prev && (cur.length >= 4 || (cur.length >= 3 && len > 12) || w.t - prev.e > 0.45 || len + w.w.length + 1 > 21)) {
      out.push(cur);
      cur = [];
    }
    cur.push(w);
  }
  if (cur.length) out.push(cur);
  return out;
};

const fit = (text: string, max: number, width: number, family: string, weight = 800) =>
  Math.min(max, fitText({ text, withinWidth: width, fontFamily: family, fontWeight: weight }).fontSize);

/* ───────────────────────── building blocks ───────────────────────── */

/** Word-by-word captions (beast style: thick outline, spoken word in accent). */
const Karaoke: React.FC<{ words: Word[]; dur: number }> = ({ words, dur }) => {
  const lf = useCurrentFrame();
  const b = useBrand();
  const t = lf / FPS;
  const cs = chunks(words);
  const i = cs.findIndex((c, k) => t >= c[0].t - 0.1 && (k === cs.length - 1 || t < cs[k + 1][0].t - 0.1));
  if (i < 0 || t > dur / FPS - 0.05) return null;
  const c = cs[i];
  const last = i === cs.length - 1;
  const opacity = (last ? 1 : t < cs[i + 1][0].t - 0.22 ? 1 : 0) * tween(lf, 0, 4, 0.4, 1, Easing.linear);
  const lines: Word[][] = [[]];
  c.forEach((w) => {
    const cur = lines[lines.length - 1];
    if (cur.length && cur.map((x) => x.w).join(" ").length + w.w.length > 11) lines.push([]);
    lines[lines.length - 1].push(w);
  });
  return (
    <div
      style={{
        position: "absolute",
        left: CAPTION_BOX.left,
        width: CAPTION_BOX.right - CAPTION_BOX.left,
        top: CAPTION_BOX.top,
        height: CAPTION_BOX.bottom - CAPTION_BOX.top,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        opacity,
      }}
    >
      {lines.map((ln, k) => {
        const size = fit(ln.map((x) => x.w).join(" "), lines.length > 1 ? 60 : 72, 780, b.family);
        return (
          <div key={k} style={{ display: "flex", gap: size * 0.28, whiteSpace: "nowrap" }}>
            {ln.map((w, j) => {
              const on = t >= w.t - 0.06;
              const s = on ? 1 + 0.12 * (1 - Math.min(1, (t - w.t + 0.06) / 0.18)) : 1;
              return (
                <span
                  key={j}
                  style={{
                    fontFamily: b.family,
                    fontWeight: 800,
                    fontSize: size,
                    lineHeight: 1.15,
                    color: on ? b.accent : "#fff",
                    textShadow: outline(Math.max(3, size / 17)),
                    transform: `scale(${on ? s : 1})`,
                    display: "inline-block",
                  }}
                >
                  {w.w}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

/** Small uppercase tag at the top of the safe zone (chapter-title pattern). */
const Pill: React.FC<{ text: string; at?: number; color?: string }> = ({ text, at = 0, color }) => {
  const lf = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: lf - at, fps, config: { damping: 12, stiffness: 160 } });
  const b = useBrand();
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE.left,
        width: SAFE.width,
        top: SAFE.top,
        display: "flex",
        justifyContent: "center",
        opacity: s,
        transform: `scale(${0.6 + 0.4 * s})`,
      }}
    >
      <div
        style={{
          background: color ?? "#fff",
          color: color ? "#111" : "#000",
          fontFamily: b.family,
          fontWeight: 800,
          fontSize: 34,
          letterSpacing: "0.12em",
          padding: "12px 34px 14px",
          borderRadius: 999,
          boxShadow: "0 10px 30px rgba(0,0,0,0.45)",
        }}
      >
        {text}
      </div>
    </div>
  );
};

/** Sliding name plate (lower-third pattern), inside the safe zone. */
const LowerThird: React.FC<{ title: string; sub: string; at?: number; top?: number }> = ({ title, sub, at = 0, top = 1040 }) => {
  const lf = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = useBrand();
  const slide = (d: number, to: number) => spring({ frame: Math.max(0, lf - at - d), fps, from: -420, to, durationInFrames: 26, config: { damping: 14, mass: 0.7 } });
  const textIn = spring({ frame: Math.max(0, lf - at - 12), fps, from: 0, to: 1, durationInFrames: 18 });
  return (
    <div style={{ position: "absolute", left: SAFE.left, top, opacity: lf >= at ? 1 : 0 }}>
      <div style={{ width: 220, height: 5, borderRadius: 3, background: b.accent, marginBottom: 6, transform: `translateX(${slide(0, 0)}px)` }} />
      <div style={{ display: "flex", transform: `translateX(${slide(4, 0)}px)` }}>
        <div style={{ width: 6, background: b.accent, borderRadius: "3px 0 0 3px" }} />
        <div style={{ background: "rgba(0,0,0,0.74)", padding: "16px 34px 18px 26px", borderRadius: "0 6px 6px 0" }}>
          <div style={{ color: "#fff", fontFamily: b.family, fontWeight: 800, fontSize: 44, lineHeight: 1.1, opacity: textIn }}>{title}</div>
          <div style={{ color: "rgba(255,255,255,0.72)", fontFamily: UI_FONT, fontWeight: 400, fontSize: 28, marginTop: 6, opacity: textIn }}>{sub}</div>
        </div>
      </div>
    </div>
  );
};

/** Lines that punch in one after another (kinetic hook). */
const Punch: React.FC<{ at: number; size: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, size, children, style }) => {
  const lf = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: lf - at, fps, from: 0.55, to: 1, config: { damping: 13, stiffness: 210, mass: 0.6 } });
  const o = tween(lf, at, 3, 0, 1, Easing.linear);
  return (
    <div style={{ opacity: o, transform: `scale(${p})`, fontSize: size, lineHeight: 1.05, whiteSpace: "nowrap", textAlign: "center", ...style }}>{children}</div>
  );
};

const BG = "linear-gradient(160deg, #17171f 0%, #0b0b10 100%)";

/** Nine frames of RGB-split and torn slices over whatever arrived (glitch-text pattern). */
const GlitchVeil: React.FC = () => {
  const lf = useCurrentFrame();
  if (lf > 9) return null;
  const k = 1 - lf / 9;
  const dx = (random(`gx${lf}`) - 0.5) * 70 * k;
  const dy = (random(`gy${lf}`) - 0.5) * 26 * k;
  return (
    <>
      <AbsoluteFill style={{ background: CYAN, mixBlendMode: "screen", opacity: 0.28 * k, transform: `translate(${dx}px, ${dy}px) scale(1.1)` }} />
      <AbsoluteFill style={{ background: MAGENTA, mixBlendMode: "screen", opacity: 0.26 * k, transform: `translate(${-dx}px, ${-dy}px) scale(1.1)` }} />
      <AbsoluteFill
        style={{
          background: `repeating-linear-gradient(0deg, rgba(0,0,0,0.55) 0 ${6 + Math.round(random(`h${lf}`) * 22)}px, transparent ${6 + Math.round(random(`h${lf}`) * 22)}px ${30 + Math.round(random(`g${lf}`) * 60)}px)`,
          backgroundPosition: `0 ${Math.round(random(`o${lf}`) * 200)}px`,
          opacity: 0.5 * k,
        }}
      />
    </>
  );
};

const Veil: React.FC<{ kind: Kind }> = ({ kind }) => {
  const lf = useCurrentFrame();
  const L = inLook(lf, kind);
  return L.veil > 0.01 ? <AbsoluteFill style={{ background: L.veilColor, opacity: L.veil }} /> : null;
};

/** A full-frame take with its sound. */
const Take: React.FC<{ c: Clip; punches?: number[]; shakeAt?: number }> = ({ c, punches = [], shakeAt }) => {
  const lf = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const sh = shakeAt === undefined ? { x: 0, y: 0, r: 0 } : shake(lf, shakeAt);
  return (
    <AbsoluteFill style={{ overflow: "hidden", transform: `translate(${sh.x}px, ${sh.y}px) rotate(${sh.r}deg) scale(${push(lf, durationInFrames, punches)})` }}>
      <OffthreadVideo src={src(c)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    </AbsoluteFill>
  );
};

/** Animated equaliser bars (sound-wave pattern), small enough to sit above the captions. */
const Wave: React.FC<{ bars?: number; h?: number }> = ({ bars = 26, h = 34 }) => {
  const lf = useCurrentFrame();
  const b = useBrand();
  return (
    <div style={{ position: "absolute", left: SAFE.left, width: SAFE.width, top: 1176, height: h, display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
      {Array.from({ length: bars }).map((_, i) => {
        const v = Math.abs(Math.sin(lf / 3.1 + i * 0.9)) * 0.6 + random(`w${i}${Math.floor(lf / 2)}`) * 0.4;
        return <div key={i} style={{ width: 9, height: 8 + v * (h - 8), borderRadius: 5, background: i % 4 === 0 ? "#fff" : b.accent }} />;
      })}
    </div>
  );
};

/* ───────────────────────── scenes ───────────────────────── */

const Hook: React.FC = () => {
  const c = clip("c01");
  const lf = useCurrentFrame();
  const b = useBrand();
  const tG = at(c, "такой") ?? 0.5;
  const j = lf < fr(tG) + 5 ? { x: (random(`hx${lf}`) - 0.5) * 16, y: (random(`hy${lf}`) - 0.5) * 10 } : { x: 0, y: 0 };
  const o = tween(lf, fr(tG) - 3, 5, 0, 1, Easing.linear);
  return (
    <>
      <Take c={c} shakeAt={0} />
      <AbsoluteFill style={{ opacity: 0.25, background: "radial-gradient(ellipse at center, transparent 45%, #000 100%)" }} />
      <Pill text="ЭКСПЕРИМЕНТ · GLM 5.4" color={ACCENT} />
      <div style={{ position: "absolute", left: SAFE.left, width: SAFE.width, top: 400, display: "flex", flexDirection: "column", alignItems: "center", opacity: o, transform: `translate(${j.x}px, ${j.y}px)` }}>
        {[
          { col: CYAN, dx: -7 },
          { col: MAGENTA, dx: 7 },
          { col: "#fff", dx: 0 },
        ].map((l, i) => (
          <div
            key={i}
            style={{
              position: i === 2 ? "relative" : "absolute",
              top: i === 2 ? undefined : 0,
              fontFamily: b.family,
              fontWeight: 900,
              fontSize: 96,
              lineHeight: 1.05,
              color: l.col,
              opacity: i === 2 ? 1 : 0.75,
              transform: `translateX(${l.dx + j.x * (i === 0 ? -2 : 2)}px)`,
              mixBlendMode: i === 2 ? undefined : "screen",
              textShadow: i === 2 ? outline(7) : undefined,
            }}
          >
            И ВОТ ТАКОЙ
            <br />
            ЭФФЕКТ
          </div>
        ))}
      </div>
      <Karaoke words={c.words} dur={fr(planned(c))} />
    </>
  );
};

const INTRO: { text: string; hi?: string }[] = [
  { text: "3 КАМЕРЫ" },
  { text: "6 МИНУТ БРЕДА" },
  { text: "0 МОНТАЖЁРОВ" },
];

/** Kinetic hook: three cards, one every 22 frames. */
const Intro: React.FC = () => {
  const lf = useCurrentFrame();
  const b = useBrand();
  const i = Math.min(INTRO.length - 1, Math.floor(lf / 22));
  const local = lf - i * 22;
  return (
    <>
      <AbsoluteFill style={{ background: ["radial-gradient(55% 32% at 50% 42%, rgba(255,214,10,0.2), transparent 70%)", BG].join(", ") }} />
      <Punch at={0} size={fit(INTRO[i].text, i === 1 ? 150 : 190, 780, b.family, 900)} style={{ color: i === 1 ? ACCENT : "#fff", textShadow: `0 18px 60px rgba(0,0,0,0.6)`, fontFamily: b.family, fontWeight: 900, position: "absolute", left: 0, right: 0, top: 600 }}>
        {INTRO[i].text}
      </Punch>
      <div style={{ position: "absolute", left: SAFE.left, width: SAFE.width, top: 860, display: "flex", gap: 18, justifyContent: "center" }}>
        {INTRO.map((_, k) => (
          <div key={k} style={{ width: k === i ? 90 : 26, height: 16, borderRadius: 8, background: k === i ? ACCENT : "rgba(255,255,255,0.3)" }} />
        ))}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1100, textAlign: "center", fontFamily: HAND_FONT, fontSize: 62, color: "#fff", opacity: tween(local, 5, 6, 0, 1, Easing.linear), transform: `translateY(${tween(local, 5, 8, 30, 0, ease)}px) rotate(-3deg)` }}>
        {["DJI · телефон · экран", "одно и то же, три раза", "только GLM 5.4"][i]}
      </div>
      <AbsoluteFill style={{ background: "#fff", opacity: local === 0 ? 0.9 : 0 }} />
    </>
  );
};

const Cam2: React.FC = () => {
  const c = clip("c02");
  const tG = at(c, "GLM") ?? 2;
  const tN = at(c, "нарежет") ?? 5;
  return (
    <>
      <Take c={c} punches={[fr(tG), fr(tN)]} />
      <Pill text="01 · ЗАЧЕМ ЭТО" />
      <LowerThird title="Камера 2" sub="телефон на столе" at={6} />
      <Highlight at={fr(tG)} top={430} label="GLM 5.4" />
      <Wave />
      <Karaoke words={c.words} dur={fr(planned(c))} />
    </>
  );
};

/** A marker that pops next to the spoken name (text-highlight pattern). */
const Highlight: React.FC<{ at: number; top: number; label: string }> = ({ at, top, label }) => {
  const lf = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = useBrand();
  const s = spring({ frame: lf - at, fps, from: 0, to: 1, config: { damping: 11, stiffness: 220 } });
  if (lf < at) return null;
  return (
    <div style={{ position: "absolute", left: SAFE.left, width: SAFE.width, top, display: "flex", justifyContent: "center", transform: `scale(${s}) rotate(-4deg)` }}>
      <div style={{ background: b.accent, color: "#111", fontFamily: HAND_FONT, fontSize: 60, lineHeight: 1, padding: "14px 34px 20px", borderRadius: 18, boxShadow: "0 14px 40px rgba(0,0,0,0.4)" }}>{label}</div>
    </div>
  );
};

/** The laptop screen in a bezel card over its own blurred image (picture-in-picture). */
const ScreenCard: React.FC<{ c: Clip; from: number; to: number; scale?: number }> = ({ c, from, to, scale = 1 }) => {
  const lf = useCurrentFrame();
  const s = tween(lf, from, to - from, 0.7, scale, Easing.out(Easing.back(1.4)));
  const W = 800;
  const H = Math.round((W * 958) / 1610);
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE.left,
        top: 560,
        width: W,
        height: H,
        transform: `scale(${s})`,
        transformOrigin: "50% 50%",
        borderRadius: 26,
        border: "14px solid #1c1c22",
        background: "#000",
        overflow: "hidden",
        boxShadow: "0 30px 90px rgba(0,0,0,0.7)",
      }}
    >
      <OffthreadVideo src={src(c)} muted style={{ width: "100%", height: "100%", objectFit: "contain" }} />
    </div>
  );
};

const Opencode: React.FC = () => {
  const c = clip("c03");
  const lf = useCurrentFrame();
  return (
    <>
      <AbsoluteFill style={{ filter: "blur(18px)", transform: "scale(1.15)" }}>
        <OffthreadVideo src={src(c)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "rgba(0,0,0,0.6)" }} />
      <Pill text="02 · ИНСТРУМЕНТ" />
      <div style={{ position: "absolute", left: SAFE.left, width: SAFE.width, top: 400, textAlign: "center", color: "#fff", fontFamily: UI_FONT, fontWeight: 900, fontSize: 64, lineHeight: 1.15, opacity: tween(lf, 2, 6, 0, 1, Easing.linear), transform: `translateY(${tween(lf, 2, 8, 40, 0, ease)}px)` }}>
        Открываю <span style={{ color: CYAN }}>opencode</span>
      </div>
      <ScreenCard c={c} from={0} to={9} />
      <LowerThird title="Камера 3" sub="экран ноутбука" at={8} top={1076} />
      <Karaoke words={c.words} dur={fr(planned(c))} />
    </>
  );
};

const PROMPT = "привет! из этих видео по смыслу сделай крутой шортс на 45–80 секунд и используй максимум эффектов";

/** The prompt being typed into a terminal card, while the real screen runs behind. */
const Prompt: React.FC<{ c: Clip; typedFrom: number; cps: number; last: boolean }> = ({ c, typedFrom, cps, last }) => {
  const lf = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const shown = typed(PROMPT, lf + typedFrom, 0, cps);
  const done = shown.length >= PROMPT.length;
  const b = useBrand();
  const sendS = spring({ frame: lf - (durationInFrames - 26), fps: FPS, from: 0, to: 1, config: { damping: 12, stiffness: 200 } });
  return (
    <>
      <AbsoluteFill style={{ filter: "blur(10px) saturate(0.6)", transform: "scale(1.2)" }}>
        <OffthreadVideo src={src(c)} muted style={{ position: "absolute", width: 1610, height: 958, left: -260, top: 780 }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "rgba(6,6,10,0.72)" }} />
      <Pill text="03 · ЗАДАНИЕ" />
      <div
        style={{
          position: "absolute",
          left: SAFE.left,
          width: SAFE.width,
          top: 410,
          height: 700,
          borderRadius: 34,
          background: "rgba(16,16,22,0.94)",
          border: `2px solid rgba(77,227,255,0.35)`,
          boxShadow: "0 30px 90px rgba(0,0,0,0.7)",
          overflow: "hidden",
          fontFamily: UI_FONT,
          color: "#e8e8ee",
        }}
      >
        <div style={{ height: 84, background: "rgba(255,255,255,0.06)", display: "flex", alignItems: "center", padding: "0 30px", gap: 14 }}>
          {["#ff5f57", "#febc2e", "#28c840"].map((col) => (
            <div key={col} style={{ width: 22, height: 22, borderRadius: 11, background: col }} />
          ))}
          <div style={{ marginLeft: 14, fontSize: 28, fontWeight: 700, color: "#9a9aa8" }}>
            opencode · <span style={{ color: CYAN }}>GLM-5.4</span>
          </div>
        </div>
        <div style={{ padding: "40px 44px 0", fontSize: 50, fontWeight: 700, lineHeight: 1.32, letterSpacing: "-0.01em", wordBreak: "break-word" }}>
          <span style={{ color: ACCENT }}>{">"} </span>
          {shown}
          <span style={{ opacity: lf % 14 < 8 ? 1 : 0, color: CYAN }}>▌</span>
        </div>
        {last && done ? (
          <div style={{ position: "absolute", right: 40, bottom: 36, display: "flex", alignItems: "center", gap: 16, padding: "16px 36px", borderRadius: 999, background: ACCENT, color: "#111", fontFamily: b.family, fontWeight: 800, fontSize: 36, transform: `scale(${sendS})`, opacity: sendS, boxShadow: "0 12px 34px rgba(255,214,10,0.4)" }}>
            <span style={{ fontSize: 30 }}>↵</span> Отправить
          </div>
        ) : null}
      </div>
      <Karaoke words={c.words} dur={durationInFrames} />
    </>
  );
};

/** Big number that runs from `from` to `to` (stat-counter pattern). */
const Stat: React.FC<{ at: number; from: number; to: number; run: number; label: string; suffix?: string; before?: string }> = ({ at, from, to, run, label, suffix, before }) => {
  const lf = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = useBrand();
  if (lf < at) return null;
  const p = interpolate(lf - at, [0, run], [0, 1], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) });
  const v = Math.round(from + (to - from) * p);
  const land = interpolate(lf - at, [run, run + 3, run + 10], [1, 1.08, 1], clamp);
  const s = spring({ frame: lf - at, fps, from: 0.7, to: 1, config: { damping: 12, stiffness: 160 } });
  return (
    <div style={{ position: "absolute", left: SAFE.left, width: SAFE.width, top: 870, display: "flex", flexDirection: "column", alignItems: "center", transform: `scale(${s})` }}>
      <div style={{ fontFamily: b.family, fontWeight: 900, fontSize: 150, lineHeight: 1, color: before && p === 0 ? "#fff" : b.accent, fontVariantNumeric: "tabular-nums", textShadow: outline(8), transform: `scale(${land})`, whiteSpace: "nowrap" }}>
        {before && p === 0 ? before : v}
        {suffix ? <span style={{ fontSize: 70 }}>{suffix}</span> : null}
      </div>
      <div style={{ marginTop: 10, padding: "10px 30px 12px", borderRadius: 999, background: "rgba(0,0,0,0.72)", color: "#fff", fontFamily: UI_FONT, fontWeight: 700, fontSize: 34, opacity: tween(lf, at + Math.round(run * 0.6), 6, 0, 1, Easing.linear) }}>{label}</div>
    </div>
  );
};

const Minutes: React.FC = () => {
  const c = clip("c06");
  const t5 = at(c, "5") ?? 1.2;
  const t45 = at(c, "45") ?? 6.5;
  return (
    <>
      <Take c={c} punches={[fr(t5), fr(t45)]} shakeAt={fr(t45)} />
      <Pill text="04 · ХРОНОМЕТРАЖ" />
      <Stat at={fr(t5)} from={300} to={45} run={fr(Math.max(0.8, t45 - t5 - 0.9))} before="5:00" suffix=" СЕК" label="столько нужно шортсу" />
      <Wave />
      <Karaoke words={c.words} dur={fr(planned(c))} />
    </>
  );
};

const Capable: React.FC = () => {
  const c = clip("c07");
  const tG = at(c, "GLM") ?? 2.5;
  const lf = useCurrentFrame();
  const b = useBrand();
  return (
    <>
      <Take c={c} punches={[fr(tG)]} shakeAt={fr(tG)} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 120, height: 10, background: "linear-gradient(90deg, transparent, #fff, transparent)", opacity: tween(lf, 0, 6, 0, 0.9, Easing.linear) }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 300, height: 10, background: "linear-gradient(90deg, transparent, #fff, transparent)", opacity: tween(lf, 0, 6, 0, 0.9, Easing.linear) }} />
      <Punch at={0} size={fit("НА ЧТО СПОСОБЕН", 96, 780, b.family, 900)} style={{ position: "absolute", left: 0, right: 0, top: 930, color: "#fff", textShadow: outline(7), fontFamily: b.family, fontWeight: 900 }}>
        НА ЧТО СПОСОБЕН
      </Punch>
      <Highlight at={fr(tG)} top={1060} label="GLM 5.4?" />
      <Karaoke words={c.words} dur={fr(planned(c))} />
    </>
  );
};

const Question: React.FC = () => {
  const c = clip("c08");
  const t30 = at(c, "30") ?? 1;
  return (
    <>
      <GlitchVeil />
      <Take c={c} punches={[fr(t30)]} />
      <Stat at={fr(t30)} from={0} to={30} run={fr(0.5)} suffix=" СЕК?" label="сумеет с первого раза?" />
      <Karaoke words={c.words} dur={fr(planned(c))} />
    </>
  );
};

const Best: React.FC = () => {
  const c = clip("c09");
  const tB = at(c, "самый") ?? 0.7;
  const tY = at(c, "2027") ?? 2;
  const lf = useCurrentFrame();
  const b = useBrand();
  const bar = tween(lf, 0, 10, 0, 150, ease);
  return (
    <>
      <Take c={c} punches={[fr(tB), fr(tY)]} shakeAt={fr(tY)} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: bar, background: "#000" }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: bar, background: "#000" }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 30, textAlign: "center", fontFamily: HAND_FONT, fontSize: 58, color: ACCENT, opacity: tween(lf, 10, 6, 0, 1, Easing.linear) }}>часть 1 · GLM 5.4</div>
      <Punch at={fr(tB)} size={fit("САМЫЙ КРУТОЙ ШОРТС", 92, 780, b.family, 900)} style={{ position: "absolute", left: 0, right: 0, top: 950, color: "#fff", textShadow: outline(7), fontFamily: b.family, fontWeight: 900 }}>
        САМЫЙ КРУТОЙ ШОРТС
      </Punch>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1060, display: "flex", justifyContent: "center", opacity: lf >= fr(tY) ? 1 : 0 }}>
        {["#fff", ACCENT, "#fff"].map((col, i) => (
          <div key={i} style={{ position: i === 0 ? "relative" : "absolute", top: 0, fontFamily: b.family, fontWeight: 900, fontSize: 150, lineHeight: 1.05, color: col, letterSpacing: "0.04em", transform: `translateX(${(i - 1) * 8}px) scale(${spring({ frame: lf - fr(tY), fps: FPS, from: 1.8, to: 1, config: { damping: 14, stiffness: 180 } })})`, textShadow: i === 1 ? outline(8) : undefined }}>
            2027
          </div>
        ))}
      </div>
      <Karaoke words={c.words} dur={fr(planned(c))} />
    </>
  );
};

/** Two name plates: the old tool struck out, the new one stamped (lower-third + stamp). */
const Codex: React.FC = () => {
  const c = clip("c10");
  const tX = at(c, "кодкод") ?? 1.5;
  const tG = at(c, "GLM") ?? 3.3;
  return (
    <>
      <Take c={c} punches={[fr(tG)]} shakeAt={fr(tG)} />
      <Pill text="05 · ВЫВОД" />
      <Plate at={fr(tX)} top={930} title="Codex" sub="больше не нужен" tone="off" />
      <Plate at={fr(tG)} top={1050} title="GLM 5.4" sub="монтажёр и колорист" tone="on" />
      <Karaoke words={c.words} dur={fr(planned(c))} />
    </>
  );
};

const Plate: React.FC<{ at: number; top: number; title: string; sub: string; tone: "on" | "off" }> = ({ at, top, title, sub, tone }) => {
  const lf = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = useBrand();
  if (lf < at) return null;
  const s = spring({ frame: lf - at, fps, from: 1.7, to: 1, config: { damping: 13, stiffness: 220 } });
  const on = tone === "on";
  return (
    <div style={{ position: "absolute", left: SAFE.left, width: SAFE.width, top, display: "flex", justifyContent: "center", transform: `scale(${s}) rotate(${on ? -2 : 1}deg)`, opacity: tween(lf, at, 3, 0, 1, Easing.linear) }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "14px 38px 16px 32px", borderRadius: 22, background: on ? b.accent : "rgba(20,20,26,0.9)", color: on ? "#111" : "#fff", border: on ? undefined : "3px solid rgba(255,255,255,0.5)", boxShadow: "0 18px 50px rgba(0,0,0,0.5)", whiteSpace: "nowrap" }}>
        <div style={{ fontFamily: b.family, fontWeight: 900, fontSize: 56, lineHeight: 1, textDecoration: on ? undefined : "line-through", textDecorationThickness: 6, opacity: on ? 1 : 0.8 }}>{title}</div>
        <div style={{ fontFamily: b.family, fontWeight: 900, fontSize: 44, lineHeight: 1 }}>{on ? "✓" : "✕"}</div>
        <div style={{ fontFamily: HAND_FONT, fontSize: 40, lineHeight: 1, flex: "0 0 300px", width: 300, whiteSpace: "normal", textAlign: "left" }}>{sub}</div>
      </div>
    </div>
  );
};

const THUMBS = ["c01", "c02", "c03"];

/** End card with a subscribe reminder and the three sources as small cards. */
const End: React.FC = () => {
  const lf = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const b = useBrand();
  const card = spring({ frame: lf, fps, from: 0.8, to: 1, durationInFrames: 30, config: { damping: 12, mass: 0.6 } });
  const glow = interpolate(Math.sin(lf * 0.1), [-1, 1], [0.35, 0.75]);
  const btn = spring({ frame: Math.max(0, lf - 22), fps, from: 0, to: 1, durationInFrames: 22 });
  const bell = interpolate(Math.sin(lf * 0.25), [-1, 1], [1, 1.18]);
  const W = 236;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(135deg, #111118 0%, #1c1a2e 100%)", alignItems: "center" }}>
      <div style={{ position: "absolute", top: 400, width: 800, transform: `scale(${card})`, opacity: tween(lf, 0, 8, 0, 1, Easing.linear), padding: "40px 30px 44px", borderRadius: 40, border: `2px solid rgba(255,214,10,${glow})`, boxShadow: `0 0 70px rgba(255,214,10,${glow * 0.25})`, background: "rgba(17,17,24,0.85)", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ fontFamily: UI_FONT, fontWeight: 700, fontSize: 30, letterSpacing: "0.2em", color: "#a9a9b8" }}>ЭТОТ РОЛИК СМОНТИРОВАЛ</div>
        <div style={{ fontFamily: b.family, fontWeight: 900, fontSize: 150, lineHeight: 1, color: b.accent, marginTop: 14 }}>GLM 5.4</div>
        <div style={{ marginTop: 22, fontFamily: UI_FONT, fontWeight: 500, fontSize: 30, color: "#d6d6e0", textAlign: "center" }}>
          3 камеры · 15 минут исходников · {Math.round(GLM_TOTAL / FPS)} секунды
        </div>
        <div style={{ display: "flex", gap: 26, marginTop: 34, opacity: tween(lf, 14, 8, 0, 1, Easing.linear), transform: `translateY(${tween(lf, 14, 10, 40, 0, ease)}px)` }}>
          {THUMBS.map((id, i) => (
            <div key={id} style={{ width: W, padding: 10, paddingBottom: 34, background: "#fff", borderRadius: 8, transform: `rotate(${(i - 1) * 4}deg)`, boxShadow: "0 14px 34px rgba(0,0,0,0.45)" }}>
              <div style={{ width: "100%", height: 150, borderRadius: 4, overflow: "hidden", background: "#000" }}>
                <OffthreadVideo src={src(clip(id))} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>
              <div style={{ textAlign: "center", fontFamily: HAND_FONT, fontSize: 30, color: "#222", marginTop: 4 }}>{["селфи", "телефон", "экран"][i]}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 34, display: "flex", alignItems: "center", gap: 16, padding: "14px 40px 16px", borderRadius: 999, background: "#fff", color: "#111", opacity: btn, transform: `translateY(${(1 - btn) * 60}px)` }}>
          <div style={{ width: 52, height: 52, borderRadius: 26, background: "#ff0033", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28, transform: `scale(${bell})` }}>🔔</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: b.family, fontWeight: 800, fontSize: 36, lineHeight: 1.15 }}>Подписаться</div>
            <div style={{ fontFamily: UI_FONT, fontSize: 24, color: "#666" }}>дальше — Claude на тех же файлах</div>
          </div>
        </div>
      </div>
      <AbsoluteFill style={{ background: "#000", opacity: lf > durationInFrames - 7 ? tween(lf, durationInFrames - 7, 7, 0, 1, Easing.linear) : 0 }} />
    </AbsoluteFill>
  );
};

/* ───────────────────────── timeline ───────────────────────── */

const Scene: React.FC<{ s: Seg }> = ({ s }) => {
  switch (s.key) {
    case "hook":
      return <Hook />;
    case "intro":
      return <Intro />;
    case "cam2":
      return <Cam2 />;
    case "opencode":
      return <Opencode />;
    case "promptA":
      return <Prompt c={s.clip!} typedFrom={0} cps={9.5} last={false} />;
    case "promptB": {
      const a = seg("promptA");
      return <Prompt c={s.clip!} typedFrom={a.dur} cps={9.5} last />;
    }
    case "minutes":
      return <Minutes />;
    case "capable":
      return <Capable />;
    case "question":
      return <Question />;
    case "best":
      return <Best />;
    case "codex":
      return <Codex />;
    default:
      return <End />;
  }
};

export type GlmProps = { guides?: boolean; mute?: boolean };

export const GlmShort: React.FC<GlmProps> = ({ guides, mute }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const p = {
    brand: { accent: ACCENT, font: "montserrat" as const, textStyle: "outline" as const },
    music: { src: "assets/talking/4c907a0a8823974bc587/music_loop.m4a", volume: mute ? 0 : 0.16 },
    sfx: { enabled: !mute, volume: 0.5 },
  };
  // Local frames of the punches every scene keys its sound on.
  const cues: { at: number; file: string; vol: number; len?: number }[] = [];
  const add = (key: string, word: string, file: string, vol = 0.4, nth = 0) => {
    const s = seg(key);
    const t = s.clip ? at(s.clip, word, nth) : undefined;
    if (t !== undefined) cues.push({ at: s.from + fr(t), file, vol });
  };
  add("hook", "такой", "impact", 0.5);
  add("cam2", "GLM", "pop");
  add("minutes", "45", "impact", 0.5);
  add("capable", "GLM", "impact", 0.5);
  add("question", "30", "ding", 0.35);
  add("best", "2027", "impact", 0.6);
  add("codex", "кодкод", "stamp", 0.45);
  add("codex", "GLM", "ding", 0.45);
  cues.push({ at: seg("end").from + 22, file: "sub", vol: 0.4 });
  cues.push({ at: seg("best").from - 20, file: "riser", vol: 0.3 });
  [0, 22, 44].forEach((d) => cues.push({ at: seg("intro").from + d, file: "impact", vol: 0.5 }));
  // typing clicks
  [seg("promptA"), seg("promptB")].forEach((s) => {
    for (let k = 6; k < s.dur; k += 9) cues.push({ at: s.from + k, file: "type", vol: 0.22, len: 10 });
  });
  return (
    <Stage p={p} total={durationInFrames}>
      {SEGS.map((s) => {
        const L = inLook(0, s.kind);
        const transform = (lf: number) => {
          const l = inLook(lf, s.kind);
          return `translateX(${l.x}px) skewX(${l.skew}deg) scale(${l.scale})`;
        };
        const blur = (lf: number) => inLook(lf, s.kind).blur;
        return (
          <Sequence key={s.key} from={s.from} durationInFrames={s.dur} name={s.key} layout="none">
            <Frame kind={s.kind} transform={transform} blur={blur} idle={L.veil > 0}>
              <Scene s={s} />
            </Frame>
          </Sequence>
        );
      })}
      {/* how each segment arrives, keyed to its first frame */}
      {!mute
        ? SEGS.filter((s) => s.kind !== "cut" && s.kind !== "fade").map((s, i) => (
            <Sfx key={`in-${i}`} at={s.from - 2} file={s.kind === "whip" || s.kind === "zoom" ? "whoosh" : s.kind === "flash" ? "shutter" : "glitch"} vol={0.45} />
          ))
        : null}
      {!mute ? cues.map((c, i) => <Sfx key={i} at={c.at} file={c.file} vol={c.vol} len={c.len ?? 45} />) : null}
      {/* film grain (noise-grain pattern) */}
      <Img src={staticFile("motion/grain.png")} style={{ position: "absolute", width: 1080, height: 1920, opacity: 0.08, mixBlendMode: "overlay", transform: `translate(${(f * 37) % 60 - 30}px, ${(f * 53) % 60 - 30}px)`, pointerEvents: "none" }} />
      {guides ? (
        <AbsoluteFill>
          <div style={{ position: "absolute", left: SAFE.left, width: SAFE.width, top: SAFE.top, height: SAFE.bottom - SAFE.top, border: "3px dashed #39ff14" }} />
          <div style={{ position: "absolute", left: CAPTION_BOX.left, width: CAPTION_BOX.right - CAPTION_BOX.left, top: CAPTION_BOX.top, height: CAPTION_BOX.bottom - CAPTION_BOX.top, border: "3px dashed #39a0ff" }} />
        </AbsoluteFill>
      ) : null}
    </Stage>
  );
};

/** Applies the arrival motion to the scene without touching its own overlays' timing. */
const Frame: React.FC<React.PropsWithChildren<{ kind: Kind; transform: (lf: number) => string; blur: (lf: number) => number; idle: boolean }>> = ({ kind, transform, blur, idle, children }) => {
  const lf = useCurrentFrame();
  const b = blur(lf);
  return (
    <>
      <AbsoluteFill style={{ overflow: "hidden", transform: idle ? undefined : transform(lf), filter: b > 0.05 ? `blur(${b}px)` : undefined, backgroundColor: "#000" }}>{children}</AbsoluteFill>
      <Veil kind={kind} />
    </>
  );
};

/** Review sheet: the whole short as a 4x3 grid of stills, one every few seconds. */
export const GlmSheet: React.FC<{ guides?: boolean; offset?: number }> = ({ guides, offset = 0.6 }) => {
  const cols = 4;
  const rows = 3;
  const cw = 324;
  const ch = 576;
  const step = GLM_TOTAL / (cols * rows);
  return (
    <AbsoluteFill style={{ width: cols * cw, height: rows * ch, background: "#222", flexDirection: "row", flexWrap: "wrap" }}>
      {Array.from({ length: cols * rows }).map((_, i) => {
        const at = Math.round(i * step + step * offset);
        return (
          <div key={i} style={{ width: cw, height: ch, position: "relative", overflow: "hidden" }}>
            <Sequence from={-at} durationInFrames={GLM_TOTAL} layout="none">
              <div style={{ width: 1080, height: 1920, transform: `scale(${cw / 1080})`, transformOrigin: "top left" }}>
                <GlmShort guides={guides} mute />
              </div>
            </Sequence>
            <div style={{ position: "absolute", left: 6, top: 6, background: "#000", color: "#0f0", font: "700 20px monospace", padding: "2px 8px" }}>{(at / FPS).toFixed(1)}s</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
