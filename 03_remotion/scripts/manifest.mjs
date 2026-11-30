#!/usr/bin/env node
/**
 * Инвентаризация 01_input: длительность, разрешение, fps, наличие звука.
 * -> 02_work/manifest.json
 *
 *   node scripts/manifest.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { DIRS, ensureDir, ffprobe, fmtTime, listMedia, parseArgs, writeJson } from "./lib.mjs";

const args = parseArgs();
const exts = [".mp4", ".mov", ".m4v", ".webm", ".mkv", ".MP4", ".MOV"];
const files = listMedia(DIRS.input, exts).filter((f) => !f.includes("_demo"));
if (!files.length && !args.all) {
  console.log("01_input пуст: положите сюда сцены .mp4 / .mov");
}

const items = files.map((f) => {
  try {
    const p = ffprobe(f);
    return {
      file: path.relative(DIRS.input, f).split(path.sep).join("/"),
      ...p,
      path: undefined,
      vertical: p.height > p.width,
      aspect: p.width && p.height ? Number((p.width / p.height).toFixed(3)) : null,
      durationText: fmtTime(p.duration),
    };
  } catch (e) {
    return { file: path.basename(f), error: String(e.message).split("\n")[0] };
  }
});

// Аудио и картинки отдельно: они не «сцены».
const audio = [".mp3", ".wav", ".m4a", ".aac", ".ogg"];
const images = [".jpg", ".jpeg", ".png", ".webp"];
const sidecar = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((n) => [...audio, ...images].includes(path.extname(n).toLowerCase()))
        .map((n) => n)
    : [];

const manifest = {
  generatedAt: new Date().toISOString(),
  inputDir: DIRS.input,
  scenes: items,
  audio: sidecar(DIRS.input),
  images: sidecar(DIRS.input),
  totals: {
    scenes: items.length,
    seconds: Number(items.reduce((a, i) => a + (i.duration || 0), 0).toFixed(2)),
  },
};

ensureDir(DIRS.work);
writeJson(path.join(DIRS.work, "manifest.json"), manifest);
console.log(`manifest.json: ${items.length} сцен, ${manifest.totals.seconds.toFixed(1)} c суммарно`);
for (const i of items) console.log(`  ${i.file}  ${i.durationText}  ${i.width}x${i.height}  ${i.fps ?? "?"}fps  ${i.hasAudio ? "audio" : "mute"}`);
if (manifest.audio.length) console.log(`аудио: ${manifest.audio.join(", ")}`);
if (manifest.images.length) console.log(`картинки: ${manifest.images.join(", ")}`);
