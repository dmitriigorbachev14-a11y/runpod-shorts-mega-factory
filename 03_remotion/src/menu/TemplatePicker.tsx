import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { loadFont } from "@remotion/google-fonts/Montserrat";
import menu from "../data/menu.json";

/**
 * Наглядное меню выбора формата: один кадр 1080×1920 с 10 превью.
 * Рендерится скриптом `scripts/pick_sheet.mjs` в 02_work/preview/templates-menu.jpg —
 * пользователь смотрит картинку и говорит номер, агент запускает `npm run choose -- <номер>`.
 */

const mont = loadFont("normal", {
  weights: ["400", "700", "800", "900"],
  subsets: ["cyrillic", "cyrillic-ext", "latin", "latin-ext"],
});

const FONT = `${mont.fontFamily}, "Montserrat", Arial, sans-serif`;

const C = {
  bg: "#0B0B0F",
  card: "#141419",
  line: "rgba(255,255,255,0.10)",
  fg: "#FFFFFF",
  muted: "rgba(255,255,255,0.52)",
  accent: "#FFD23F",
};

const THUMB_W = 164;
const THUMB_H = 292;
const GAP = 14;

const Card: React.FC<{ item: (typeof menu.items)[number] }> = ({ item }) => (
  <div
    style={{
      display: "flex",
      gap: GAP,
      height: THUMB_H,
      padding: 8,
      borderRadius: 16,
      background: C.card,
      border: `1px solid ${C.line}`,
      boxSizing: "border-box",
    }}
  >
    <div
      style={{
        width: THUMB_W,
        height: "100%",
        borderRadius: 11,
        overflow: "hidden",
        flexShrink: 0,
        background: "#000",
      }}
    >
      <Img
        src={staticFile(item.img)}
        style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 42%" }}
      />
    </div>
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0 }}>
      <div
        style={{
          fontFamily: FONT,
          fontWeight: 900,
          fontSize: 30,
          lineHeight: 1,
          color: C.accent,
          marginBottom: 10,
        }}
      >
        {String(item.n).padStart(2, "0")}
      </div>
      <div
        style={{
          fontFamily: FONT,
          fontWeight: 800,
          fontSize: 25,
          lineHeight: 1.15,
          color: C.fg,
          marginBottom: 8,
        }}
      >
        {item.title}
      </div>
      <div
        style={{
          fontFamily: FONT,
          fontWeight: 400,
          fontSize: 18,
          lineHeight: 1.3,
          color: C.muted,
        }}
      >
        {item.why}
      </div>
    </div>
  </div>
);

export const TemplatePicker: React.FC = () => {
  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily: FONT, padding: "56px 40px" }}>
      <div
        style={{
          fontFamily: FONT,
          fontWeight: 700,
          fontSize: 19,
          letterSpacing: 4,
          color: C.accent,
          marginBottom: 14,
        }}
      >
        ШАБЛОНЫ ДЛЯ 9:16
      </div>
      <div
        style={{
          fontFamily: FONT,
          fontWeight: 900,
          fontSize: 68,
          lineHeight: 1,
          color: C.fg,
          letterSpacing: -1,
        }}
      >
        {menu.title}
      </div>
      <div style={{ fontFamily: FONT, fontWeight: 400, fontSize: 22, color: C.muted, marginTop: 14 }}>
        {menu.subtitle}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: GAP,
          marginTop: 30,
        }}
      >
        {menu.items.map((item) => (
          <Card key={item.id} item={item} />
        ))}
      </div>

      <div
        style={{
          marginTop: 26,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontFamily: FONT,
          fontSize: 21,
        }}
      >
        <span
          style={{
            fontWeight: 700,
            color: "#0B0B0F",
            background: C.accent,
            borderRadius: 10,
            padding: "8px 16px",
          }}
        >
          {menu.hint}
        </span>
        <span style={{ color: C.muted }}>полный список: npm run choose</span>
      </div>
    </AbsoluteFill>
  );
};
