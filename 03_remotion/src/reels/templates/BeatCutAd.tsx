import React from "react";
import { AbsoluteFill, Audio, Easing, Img, OffthreadVideo, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { fitText } from "@remotion/layout-utils";
import { z } from "zod";
import { ClipSeries, clipSchema, common, SAFE, SafeBox, Stage, Text, clamp, enter, sec, totalFrames, tween, url, useBrand } from "../lib/kit";

// Footage montage cut on the beat: hook over the first shot, CTA over the last.
// keepAudio: клипы говорят своим звуком (режим «говорящая голова» без отдельных субтитров).
// Расширение «максимум моушена»: главы-бейджи со счётчиком, акцентные плашки, энд-карта,
// ducking музыки под речь (speech = диапазоны речи на склеенном таймлайне).

const chapterSchema = z.object({
  at: z.number(),
  n: z.number(),
  total: z.number(),
  label: z.string(),
  side: z.enum(["left", "right"]).optional(),
  top: z.number().optional(),
  duration: z.number().optional(),
});
const popSchema = z.object({
  at: z.number(),
  duration: z.number().optional(),
  lines: z.array(z.string()).min(1).max(2),
  size: z.number().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().optional(),
});
const endCardSchema = z.object({
  lines: z.array(z.string()).min(1).max(2),
  button: z.string().optional(),
  duration: z.number().optional(),
  bg: z.string().optional(),
});
const insertSchema = z.object({
  src: z.string(),
  at: z.number(),
  duration: z.number().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  w: z.number().optional(),
  h: z.number().optional(),
});

export const schema = z.object({
  clips: z.array(clipSchema).min(1),
  keepAudio: z.boolean().optional(),
  chapters: z.array(chapterSchema).optional(),
  pops: z.array(popSchema).optional(),
  inserts: z.array(insertSchema).optional(),
  endCard: endCardSchema.optional(),
  speech: z.array(z.tuple([z.number(), z.number()])).optional(),
  duckTo: z.number().optional(),
  ...common,
});
type P = z.infer<typeof schema>;
type Chapter = z.infer<typeof chapterSchema>;
type Pop = z.infer<typeof popSchema>;
type EndCard = z.infer<typeof endCardSchema>;
type Insert = z.infer<typeof insertSchema>;
export const duration = (p: P) => totalFrames(p.clips);

const YELLOW = "#FFD400";
const PINK = "#FF4FA3";
const MINT = "#3DF29B";
const hardShadow = "0 3px 0 #000, 0 -3px 0 #000, 3px 0 0 #000, -3px 0 0 #000, 0 6px 22px rgba(0,0,0,0.85)";

// Строка акцентной плашки: обычный текст — белый с контуром, *фрагмент* — мятная пилюля.
const RichLine: React.FC<{ line: string; size: number; width: number }> = ({ line, size, width }) => {
  const b = useBrand();
  const stripped = line.replace(/\*/g, "");
  const fit = fitText({ text: stripped, withinWidth: width - 8, fontFamily: b.family, fontWeight: b.bold }).fontSize;
  const fs = Math.min(size, fit);
  const parts = line.split("*");
  return (
    <div style={{ fontFamily: b.family, fontWeight: b.bold, fontSize: fs, lineHeight: 1.25, whiteSpace: "nowrap", color: "#fff", textShadow: hardShadow }}>
      {parts.map((part, i) =>
        i % 2 ? (
          <span key={i} style={{ background: MINT, color: "#08130c", textShadow: "none", padding: "0.02em 0.26em", borderRadius: "0.26em", boxShadow: "0 6px 20px rgba(0,0,0,0.45)" }}>
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </div>
  );
};

// Жёлтый бейдж с номером + белая пилюля названия главы + розовый счётчик n/total.
// Окно показываем вручную по глобальному кадру (без Sequence): так надёжнее для оверлеев.
const ChapterRow: React.FC<{ c: Chapter }> = ({ c }) => {
  const gf = useCurrentFrame();
  const b = useBrand();
  const dur = sec(c.duration ?? 1.8);
  const f = gf - sec(c.at);
  if (f < 0 || f >= dur) return null;
  const t = tween(f, 0, sec(0.4), 0, 1, Easing.out(Easing.back(1.6)));
  const out = tween(f, dur - sec(0.25), sec(0.25), 1, 0, Easing.linear);
  const pill: React.CSSProperties = {
    fontFamily: b.family,
    fontWeight: b.bold,
    borderRadius: 999,
    whiteSpace: "nowrap",
    boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
  };
  return (
    <div
      style={{
        position: "absolute",
        top: c.top ?? 292,
        ...(c.side === "right" ? { right: 1080 - SAFE.left - SAFE.width } : { left: SAFE.left }),
        display: "flex",
        alignItems: "center",
        gap: 16,
        opacity: out,
        transform: `translateY(${(1 - t) * -34}px) scale(${0.9 + 0.1 * t})`,
      }}
    >
      <div style={{ ...pill, width: 82, height: 82, background: YELLOW, color: "#111", fontSize: 46, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {c.n}
      </div>
      <div style={{ ...pill, background: "#fff", color: "#111", fontSize: 38, padding: "16px 30px" }}>{c.label}</div>
      <div style={{ ...pill, background: PINK, color: "#fff", fontSize: 34, padding: "14px 24px" }}>
        {c.n}/{c.total}
      </div>
    </div>
  );
};

// Короткая акцентная плашка поверх футажа (пружинный вход, затухание).
const PopLayer: React.FC<{ p: Pop }> = ({ p }) => {
  const gf = useCurrentFrame();
  const dur = sec(p.duration ?? 1.4);
  const f = gf - sec(p.at);
  if (f < 0 || f >= dur) return null;
  const t = tween(f, 0, sec(0.35), 0, 1, Easing.out(Easing.back(2.2)));
  const out = tween(f, dur - sec(0.2), sec(0.2), 1, 0, Easing.linear);
  return (
    <div
      style={{
        position: "absolute",
        left: p.x ?? SAFE.left,
        top: p.y ?? 1270,
        width: p.width ?? SAFE.width,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: 8,
        opacity: out,
        transform: `scale(${0.7 + 0.3 * t})`,
        transformOrigin: "left center",
      }}
    >
      {p.lines.map((l, i) => (
        <RichLine key={i} line={l} size={p.size ?? 64} width={p.width ?? SAFE.width} />
      ))}
    </div>
  );
};

// PIP-вставка: картинка/футаж в скруглённом окне поверх речи (звук не трогаем).
const InsertLayer: React.FC<{ ins: Insert }> = ({ ins }) => {
  const gf = useCurrentFrame();
  const dur = sec(ins.duration ?? 2.0);
  const f = gf - sec(ins.at);
  if (f < 0 || f >= dur) return null;
  const t = tween(f, 0, sec(0.35), 0, 1, Easing.out(Easing.back(1.8)));
  const out = tween(f, dur - sec(0.25), sec(0.25), 1, 0, Easing.linear);
  const w = ins.w ?? 560;
  const h = ins.h ?? 315;
  const isVid = /\.(mp4|mov|webm|m4v)(\?|$)/i.test(ins.src);
  return (
    <div
      style={{
        position: "absolute",
        left: ins.x ?? SAFE.left,
        top: ins.y ?? 300,
        width: w,
        height: h,
        borderRadius: 28,
        overflow: "hidden",
        border: "5px solid rgba(255,255,255,0.92)",
        boxShadow: "0 20px 55px rgba(0,0,0,0.6)",
        opacity: out,
        transform: `scale(${0.8 + 0.2 * t}) translateY(${(1 - t) * 20}px)`,
      }}
    >
      {isVid ? (
        <OffthreadVideo src={url(ins.src)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        <Img src={url(ins.src)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${1.05 + 0.08 * (f / dur)})` }} />
      )}
    </div>
  );
};

// Финальная карта: затемнение + крупный текст + кнопка-пилюля.
const EndCardLayer: React.FC<{ e: EndCard; total: number }> = ({ e, total }) => {
  const gf = useCurrentFrame();
  const b = useBrand();
  const dur = sec(e.duration ?? 1.5);
  const f = gf - (total - dur);
  if (f < 0) return null;
  const pulse = 1 + 0.03 * Math.sin((f / 30) * Math.PI * 2.4);
  return (
    <>
      {e.bg ? <Img src={url(e.bg)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} /> : null}
      <AbsoluteFill style={{ backgroundColor: "rgba(4,8,16,0.62)", opacity: tween(f, 0, 8, 0, 1, Easing.linear) }} />
      <SafeBox band="middle">
        <Text lines={e.lines} max={82} style={enter(f, 2, "pop")} />
        {e.button ? (
          <div
            style={{
              marginTop: 30,
              padding: "18px 52px",
              borderRadius: 999,
              background: MINT,
              color: "#08130c",
              fontFamily: b.family,
              fontWeight: b.bold,
              fontSize: 44,
              lineHeight: 1.2,
              whiteSpace: "nowrap",
              boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
              opacity: tween(f, sec(0.25), sec(0.15), 0, 1),
              transform: `scale(${tween(f, sec(0.25), sec(0.4), 0.8, 1, Easing.out(Easing.back(2))) * pulse})`,
            }}
          >
            {e.button}
          </div>
        ) : null}
      </SafeBox>
    </>
  );
};

export const Comp: React.FC<P> = (p) => {
  const total = duration(p);
  const { fps } = useVideoConfig();
  const speech = p.speech ?? [];
  const base = p.music?.volume ?? 0.3;
  const duckTo = p.duckTo ?? 0.1;
  // Плавный ducking: цель по кадрам + сглаживание окном 6 кадров (как в режиме C).
  const volumes = React.useMemo(() => {
    if (!p.music || !speech.length) return null;
    const raw = Array.from({ length: total }, (_, f) => {
      const t = f / fps;
      return speech.some(([a, b]) => t >= a - 0.1 && t <= b + 0.2) ? duckTo : base;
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
  }, [speech, total, fps, duckTo, base, p.music]);
  return (
    <Stage p={{ ...p, music: undefined }} total={total}>
      <ClipSeries clips={p.clips} muted={!p.keepAudio} />
      {(p.chapters ?? []).map((c, i) => (
        <ChapterRow key={`ch-${i}`} c={c} />
      ))}
      {(p.pops ?? []).map((pop, i) => (
        <PopLayer key={`pop-${i}`} p={pop} />
      ))}
      {(p.inserts ?? []).map((ins, i) => (
        <InsertLayer key={`ins-${i}`} ins={ins} />
      ))}
      {p.endCard ? <EndCardLayer e={p.endCard} total={total} /> : null}
      {p.music ? (
        <Audio
          src={url(p.music.src)}
          volume={(af) => {
            const v = volumes ? volumes[Math.min(volumes.length - 1, Math.max(0, Math.round(af)))] ?? base : base;
            return v * interpolate(af, [total - sec(0.6), total], [1, 0], clamp) * interpolate(af, [0, 8], [0, 1], clamp);
          }}
        />
      ) : null}
    </Stage>
  );
};