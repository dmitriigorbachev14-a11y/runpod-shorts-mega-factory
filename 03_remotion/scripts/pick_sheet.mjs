#!/usr/bin/env node
/**
 * Наглядное меню форматов: рендерит по одному превью на каждый из 10 основных
 * шаблонов (public/menu/<id>.jpg), затем собирает общий лист
 * 02_work/preview/templates-menu.jpg — его и показывают пользователю перед стартом.
 *
 *   node scripts/pick_sheet.mjs              # все 10
 *   node scripts/pick_sheet.mjs --only=split # одно превью
 *   node scripts/pick_sheet.mjs --no-sheet   # только превью, без общего листа
 */
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { DIRS, ensureDir, parseArgs } from "./lib.mjs";
import { MAIN } from "./catalog.mjs";

/** Кадр, на котором формат показывает себя лучше всего. */
const FRAMES = {
  pip: 96,
  split: 96,
  terminal: 130,
  counter: 150,
  charts: 230,
  chat: 150,
  quote: 120,
  kinetic: 28,
  steps: 200,
  lowerthird: 60,
};

const args = parseArgs();
const only = args.only ? String(args.only) : null;

const picks = MAIN.filter(
  (m) => m.mode && (!only || m.id === only || String(m.n) === only),
);
if (!picks.length) {
  console.error(`Нет формата «${only}». Запустите node scripts/choose.mjs, чтобы увидеть номера.`);
  process.exit(1);
}

const menuDir = ensureDir(path.join(DIRS.remotion, "public", "menu"));
const tmpDir = ensureDir(path.join(DIRS.work, "render", "menu"));
const previewDir = ensureDir(path.join(DIRS.work, "preview"));

const gl = process.env.REMOTION_GL ?? "angle";
/**
 * publicDir не передаём: bundler берёт <project>/public сам, а при явном пути
 * он копирует папку в бандл и staticFile() начинает отдавать /public/... → 404.
 */
const bundleOnce = () =>
  bundle({
    entryPoint: path.join(DIRS.remotion, "src", "index.ts"),
    onProgress: () => undefined,
  });

/* Синхронизируем подписи меню с каталогом ДО бандла: меню.json импортируется в компонент. */
const menuFile = path.join(DIRS.remotion, "src", "data", "menu.json");
const menu = JSON.parse(fs.readFileSync(menuFile, "utf8"));
const byId = new Map(menu.items.map((i) => [i.id, i]));
menu.items = MAIN.filter((m) => m.mode).map((m) => {
  const known = byId.get(m.id);
  return {
    n: m.n,
    id: m.id,
    title: known?.title ?? m.title,
    why: known?.why ?? m.why,
    img: `menu/${m.id}.jpg`,
  };
});
fs.writeFileSync(menuFile, JSON.stringify(menu, null, 2) + "\n", "utf8");

const reuse = Boolean(args.reuse);
console.log(`\n▶ bundle (preview ${picks.length} формат(ов))`);
let serveUrl = await bundleOnce();

if (!reuse) {
  for (const pick of picks) {
    // Форматы режима A возвращают полный план { template, props }, остальные — чистые props.
    const starter = pick.starter();
    const props = pick.mode === "reels" ? starter.props : starter;
    const propsFile = path.join(tmpDir, `${pick.id}.props.json`);
    fs.writeFileSync(propsFile, JSON.stringify(props, null, 2), "utf8");
    const inputProps = props;

    const composition = await selectComposition({ serveUrl, id: pick.composition, inputProps });
    const frame = Math.min(FRAMES[pick.id] ?? 60, composition.durationInFrames - 1);
    const output = path.join(menuDir, `${pick.id}.jpg`);
    await renderStill({
      composition,
      serveUrl,
      output,
      frame: Math.max(0, frame),
      inputProps,
      imageFormat: "jpeg",
      jpegQuality: 82,
      chromiumOptions: { gl },
    });
    console.log(
      `  ${String(pick.n).padStart(2)}. ${pick.id.padEnd(11)} ${pick.composition} @ ${frame} → public/menu/${pick.id}.jpg`,
    );
  }
} else {
  console.log("  пропускаю превью (--reuse)");
}

if (!args["no-sheet"]) {
  if (!reuse) {
    // Превью только что перезаписаны: берём свежий бандл, иначе в лист попадут старые кадры.
    serveUrl = await bundleOnce();
  }
  const sheet = await selectComposition({ serveUrl, id: "TemplatePicker", inputProps: {} });
  const out = path.join(previewDir, "templates-menu.jpg");
  await renderStill({
    composition: sheet,
    serveUrl,
    output: out,
    frame: 0,
    imageFormat: "jpeg",
    jpegQuality: 90,
    chromiumOptions: { gl },
  });
  console.log(`\n✓ Меню: ${out}`);
}

console.log("✓ Превью: 03_remotion/public/menu/");
