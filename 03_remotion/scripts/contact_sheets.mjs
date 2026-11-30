#!/usr/bin/env node
/**
 * Контакт-листы для «зрения» агента: сетка кадров + правило третей +
 * рамка будущего кропа 9:16 на широком исходнике.
 *
 *   node scripts/contact_sheets.mjs                 # все видео из 01_input
 *   node scripts/contact_sheets.mjs 01_input/a.mp4 --count=16
 *
 * -> 02_work/sheets/<name>_sheet.jpg  + <name>_sheet.json
 */
import path from "node:path";
import { DIRS, ensureDir, ffprobe, fmtTime, listMedia, mustRun, parseArgs, writeJson } from "./lib.mjs";

const args = parseArgs();
const COUNT = Number(args.count ?? 12);
const COLS = Number(args.cols ?? 4);
const THUMB_W = Number(args.width ?? 360);
const exts = [".mp4", ".mov", ".m4v", ".webm", ".mp4"];

const targets = args._.length
  ? args._.map((p) => path.resolve(process.cwd(), p))
  : listMedia(DIRS.input, exts).filter((f) => !f.includes("_demo"));

if (!targets.length) {
  console.error("Нет видео. Положите сцены в 01_input или передайте путь аргументом.");
  process.exit(1);
}

ensureDir(DIRS.sheets);
const made = [];

for (const file of targets) {
  const info = ffprobe(file);
  const name = path.basename(file, path.extname(file)).replace(/[^\w.-]+/g, "-");
  const rows = Math.ceil(COUNT / COLS);
  const step = info.duration / COUNT;
  const wide = (info.width ?? 0) / (info.height ?? 1) > 0.7;

  const grid =
    `drawgrid=w=iw/3:h=ih/3:t=1:c=yellow@0.45,` +
    `drawbox=x=0:y=0:w=iw:h=ih:color=white@0.35:t=1`;

  // Рамка кропа 9:16 — только если исходник шире вертикали.
  const cropBox = wide
    ? `,drawbox=x=(iw-ih*9/16)/2:y=0:w=ih*9/16:h=ih:color=red@0.9:t=2`
    : "";

  const vf = `fps=${Math.max(0.01, COUNT / Math.max(0.1, info.duration))},scale=${THUMB_W}:-2,${grid}${cropBox},tile=${COLS}x${rows}:padding=4:margin=4:color=black`;

  const sheet = path.join(DIRS.sheets, `${name}_sheet.jpg`);
  mustRun("ffmpeg", ["-y", "-v", "error", "-i", file, "-vf", vf, "-frames:v", "1", "-q:v", "3", sheet]);

  const thumbs = Array.from({ length: COUNT }, (_, i) => ({
    index: i + 1,
    row: Math.floor(i / COLS) + 1,
    col: (i % COLS) + 1,
    time: Number((i * step + step / 2).toFixed(2)),
    timeText: fmtTime(i * step + step / 2),
  }));

  const sidecar = {
    source: file,
    name,
    duration: info.duration,
    width: info.width,
    height: info.height,
    aspect: info.width && info.height ? Number((info.width / info.height).toFixed(3)) : null,
    needsReframe: wide,
    crop: wide
      ? {
          note: "красная рамка = будущий кадр 9:16; сдвиньте фокус по контакт-листу",
          widthPx: Math.round((info.height ?? 0) * (9 / 16)),
          heightPx: info.height,
          defaultX: 0.5,
        }
      : null,
    grid: {
      cols: COLS,
      rows,
      cells: thumbs,
      legend: "жёлтые линии — правило третей; красная рамка — кроп 9:16",
    },
    sheet,
  };
  writeJson(path.join(DIRS.sheets, `${name}_sheet.json`), sidecar);
  made.push(sheet);
  console.log(`${sheet}  (${fmtTime(info.duration)}, ${info.width}x${info.height})`);
}

console.log(`\nГотово: ${made.length} лист(ов) в 02_work/sheets.`);
