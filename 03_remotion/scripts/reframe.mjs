#!/usr/bin/env node
/**
 * Кадрирование 16:9 -> 9:16 (1080x1920) с управляемым фокусом.
 * Фокус берётся с контакт-листа (<name>_sheet.jpg): смотрим, где объект,
 * и передаём --x=0.5 (центр), 0.3 (левее), 0.7 (правее).
 *
 *   node scripts/reframe.mjs 01_input/wide.mp4 --x=0.5
 *   node scripts/reframe.mjs 01_input/wide.mp4 --x=0.35 --start=2 --end=6 --out=02_work/reframed/shot1.mp4
 *
 * -> 02_work/reframed/<name>_916.mp4
 */
import path from "node:path";
import { DIRS, ensureDir, ffprobe, mustRun, parseArgs } from "./lib.mjs";

const args = parseArgs();
const input = args._[0];
if (!input) {
  console.error("Укажите файл: node scripts/reframe.mjs 01_input/wide.mp4 --x=0.5");
  process.exit(1);
}

const info = ffprobe(input);
const x = Math.min(1, Math.max(0, Number(args.x ?? 0.5)));
const start = args.start != null ? Number(args.start) : null;
const end = args.end != null ? Number(args.end) : null;
const name = path.basename(input, path.extname(input)).replace(/[^\w.-]+/g, "-");
const out = path.resolve(args.out ?? path.join(DIRS.reframe, `${name}_916.mp4`));
ensureDir(path.dirname(out));

const W = 1080;
const H = 1920;
const vf = [];

if (start != null) vf.push(`trim=start=${start}${end != null ? `:end=${end}` : ""}`, "setpts=PTS-STARTPTS");

// Приводим к 9:16: широкий режем по фокусу, узкий — добиваем блюр-фоном.
vf.push(
  `scale=${W}:${H}:force_original_aspect_ratio=increase`,
  `crop=${W}:${H}:(iw-${W})*${x}:(ih-${H})/2`,
  "setsar=1",
);

const cmd = ["-y", "-v", "error", "-i", input];
if (start != null) cmd.push("-ss", String(start));
if (end != null && start != null) cmd.push("-to", String(end));
if (start == null && end != null) cmd.push("-t", String(end));
cmd.push(
  "-vf",
  vf.join(","),
  "-c:v",
  "libx264",
  "-preset",
  "veryfast",
  "-crf",
  "18",
  "-pix_fmt",
  "yuv420p",
  "-movflags",
  "+faststart",
  ...(info.hasAudio ? ["-c:a", "aac", "-b:a", "192k"] : []),
  out,
);
mustRun("ffmpeg", cmd);

const o = ffprobe(out);
console.log(`reframe: ${out}`);
console.log(`  ${info.width}x${info.height} -> ${o.width}x${o.height}, ${o.duration.toFixed(2)} c, фокус x=${x}`);
console.log(`  положить в public: public/assets/${path.basename(out)}`);
