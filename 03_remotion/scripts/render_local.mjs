#!/usr/bin/env node
/**
 * Локальный рендер на слабой машине: чанками, с продолжением после остановки.
 *
 * Зачем: полный рендер 60-секундного шортса на Celeron N5095 — это 10–13 минут
 * непрерывной нагрузки, а 5–7-минутный ролик — полтора часа. Один длинный процесс
 * страшно прерывать: потеряешь всё. Здесь рендер режется на куски по --chunk кадров,
 * каждый кусок — отдельный файл, готовые куски не пересчитываются.
 *
 *   node scripts/render_local.mjs TalkingHeadShort
 *   node scripts/render_local.mjs ReelsFactory --chunk=600 --concurrency=2
 *   node scripts/render_local.mjs KineticShort --out=hook-v1 --crf=18 --preset=medium
 *   node scripts/render_local.mjs TalkingHeadShort --limit-min=120   # стоп после 2 ч, прогресс сохранён
 *
 * Состояние: 02_work/render/local/<out>/state.json — можно закрыть окно и запустить снова.
 * Куски:     02_work/render/local/<out>/chunk-0001.mp4 …
 * Финал:     05_output/<out>.mp4 (H.264 + faststart)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { DIRS, ROOT, REMOTION, ensureDir, ffprobe, parseArgs } from "./lib.mjs";

const args = parseArgs();
const comp = args._[0];
if (!comp) {
  console.error("Укажите композицию: ReelsFactory | KineticShort | TalkingHeadShort");
  process.exit(1);
}

const cores = os.cpus()?.length || 4;
const chunkSize = Math.max(60, Number(args.chunk ?? 900));
const concurrency = Math.max(1, Number(args.concurrency ?? Math.min(3, cores - 1)));
const crf = String(args.crf ?? 20);
const preset = String(args.preset ?? "fast");
const limitMin = Number(args["limit-min"] ?? 240);
const keepChunks = Boolean(args["keep-chunks"]);
const overwrite = Boolean(args.overwrite);
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
const outName = String(args.out ?? `${comp}_${stamp}`);

const workDir = ensureDir(path.join(DIRS.work, "render", "local", outName));
const statePath = path.join(workDir, "state.json");
const finalPath = path.join(DIRS.output, `${outName}.mp4`);

const log = (...a) => console.log(...a);
const mmss = (s) => {
  const m = Math.floor(s / 60);
  return `${m}м ${String(Math.round(s % 60)).padStart(2, "0")}с`;
};
const run = (cmd, argv) => {
  const r = spawnSync(cmd, argv, { stdio: "inherit", shell: false });
  if (r.error) return 1;
  return r.status ?? 1;
};

if (fs.existsSync(finalPath) && !overwrite) {
  console.error(`Финал уже есть: ${finalPath}\n  --overwrite чтобы перерендерить.`);
  process.exit(1);
}

let state = { composition: comp, chunkSize, range: null, total: null, chunks: {}, updatedAt: null };
if (fs.existsSync(statePath)) {
  const prev = JSON.parse(fs.readFileSync(statePath, "utf8"));
  if (prev.composition === comp && prev.chunkSize === chunkSize) {
    state = prev;
  } else {
    log(`! состояние от другой сборки (chunk ${prev.chunkSize} / ${prev.composition}) — начинаю заново`);
  }
}
const saveState = () => {
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + "\n");
};

/** inputProps: --props=file.json или дефолты композиции. */
let inputProps = {};
if (args.props) {
  const candidates = [
    path.resolve(process.cwd(), String(args.props)),
    path.resolve(ROOT, String(args.props)),
    path.resolve(REMOTION, String(args.props)),
  ];
  const file = candidates.find((c) => fs.existsSync(c));
  if (!file) {
    console.error(`Не найден --props: ${args.props}`);
    process.exit(1);
  }
  inputProps = JSON.parse(fs.readFileSync(file, "utf8"));
  log(`▶ props: ${path.relative(ROOT, file)}`);
}

const started = Date.now();
const elapsedMin = () => (Date.now() - started) / 60000;

log(`\n▶ ${comp} · ${chunkSize} кадров на кусок · concurrency ${concurrency} · cores ${cores}`);
log(`  рабочая папка: ${path.relative(ROOT, workDir)}`);

const serveUrl = await bundle({
  entryPoint: path.join(REMOTION, "src", "index.ts"),
  onProgress: (p) => {
    if (p % 25 === 0) process.stdout.write(`\r  bundle ${p}%   `);
  },
});
process.stdout.write("\r" + " ".repeat(24) + "\r");

const composition = await selectComposition({ serveUrl, id: comp, inputProps });
const total = composition.durationInFrames;
const fps = composition.fps;

/** --frames=0-359 | 0- | -359 — сколько кадров рендерить (для проб и превью). */
const parseRange = (raw) => {
  if (!raw || raw === true) return [0, total - 1];
  const m = String(raw).match(/^(-?\d*)-(-?\d*)$/);
  if (!m) {
    console.error(`Не понял --frames=${raw}. Формат: 0-359, 0-, -359`);
    process.exit(1);
  }
  const from = m[1] === "" ? 0 : Number(m[1]);
  const to = m[2] === "" ? total - 1 : Number(m[2]);
  if (from < 0 || to >= total || to < from) {
    console.error(`--frames=${raw} вне композиции (0..${total - 1})`);
    process.exit(1);
  }
  return [from, to];
};
const [rangeStart, rangeEnd] = parseRange(args.frames);
const rangeLength = rangeEnd - rangeStart + 1;
const rangeKey = `${rangeStart}-${rangeEnd}`;
if (state.range && state.range !== rangeKey) {
  log(`! предыдущая попытка была для кадров ${state.range} — начинаю заново`);
  state.chunks = {};
}
state.range = rangeKey;
state.total = total;
saveState();

log(`  ${composition.width}x${composition.height} · ${fps} fps · ${total} кадров ` +
    `(${(total / fps).toFixed(1)} c)`);
if (rangeLength !== total) {
  log(`  рендерим только кадры ${rangeStart}–${rangeEnd} (${(rangeLength / fps).toFixed(1)} c)`);
}

const chunkCount = Math.ceil(rangeLength / chunkSize);
const chunkIndexes = Array.from({ length: chunkCount }, (_, i) => i);
const chunkFrom = (i) => rangeStart + i * chunkSize;
const chunkTo = (i) => Math.min(rangeEnd, chunkFrom(i) + chunkSize - 1);
const chunkPath = (i) => path.join(workDir, `chunk-${String(i).padStart(4, "0")}.mp4`);

const chunkDone = (i) => {
  const file = chunkPath(i);
  if (!fs.existsSync(file)) return false;
  const expectFrames = chunkTo(i) - chunkFrom(i) + 1;
  try {
    const info = ffprobe(file);
    const frames = Math.round(info.duration * fps);
    return Math.abs(frames - expectFrames) <= 1;
  } catch {
    return false;
  }
};

let doneBefore = 0;
for (let i = 0; i < chunkIndexes.length; i++) if (chunkDone(i)) doneBefore++;
if (doneBefore) log(`  готовых кусков уже: ${doneBefore}/${chunkIndexes.length} — продолжаю`);

for (const i of chunkIndexes) {
  if (chunkDone(i)) continue;
  const from = chunkFrom(i);
  const to = chunkTo(i);
  const chunkStart = Date.now();

  if (elapsedMin() > limitMin) {
    log(`\n! Лимит времени ${limitMin} мин исчерпан. Готовые куски сохранены,`);
    log(`  запустите ту же команду снова — продолжит с этого места.`);
    process.exit(3);
  }

  const startedChunk = `[${i + 1}/${chunkIndexes.length}] кадры ${from}–${to}`;
  log(`\n▶ ${startedChunk}`);
  let lastPct = -1;
  const renderOnce = (gl) =>
    renderMedia({
      composition,
      serveUrl,
      outputLocation: chunkPath(i),
      codec: "h264",
      crf: 16,
      x264Preset: "veryfast",
      pixelFormat: "yuv420p",
      audioBitrate: "320k",
      enforceAudioTrack: true,
      concurrency,
      frameRange: [from, to],
      overwrite: true,
      timeoutInMilliseconds: Number(process.env.REMOTION_FRAME_TIMEOUT_MS ?? 600000),
      chromiumOptions: { gl },
      onProgress: ({ progress, renderedFrames }) => {
        const pct = Math.floor(progress * 100);
        if (pct === lastPct) return;
        lastPct = pct;
        const seconds = (Date.now() - chunkStart) / 1000;
        const frames = renderedFrames ?? Math.round(progress * (to - from + 1));
        const rate = frames / Math.max(seconds, 0.001);
        const left = frames > 0 ? ((to - from + 1) - frames) / rate : 0;
        process.stdout.write(
          `\r  ${pct.toString().padStart(3)}%  ${rate.toFixed(2)} fps  осталось ~${mmss(left)}   `,
        );
      },
    });

  try {
    await renderOnce("angle");
  } catch (error) {
    log(`\n  ! angle упал (${String(error.message ?? error).slice(0, 120)}) — пробую swangle`);
    await renderOnce("swangle");
  }

  const seconds = (Date.now() - chunkStart) / 1000;
  const frames = to - from + 1;
  state.chunks[i] = {
    from,
    to,
    seconds: Math.round(seconds),
    fps: Math.round((frames / seconds) * 100) / 100,
    finishedAt: new Date().toISOString(),
  };
  saveState();
  log(`\n  ✓ кусок за ${mmss(seconds)} (${(frames / seconds).toFixed(2)} fps)`);

  const done = chunkIndexes.filter((k) => chunkDone(k)).length;
  const rates = Object.values(state.chunks).map((c) => c.fps).filter(Boolean);
  if (rates.length && done < chunkIndexes.length) {
    const avg = rates.reduce((a, b) => a + b, 0) / rates.length;
    const leftFrames = chunkIndexes
    .filter((k) => !chunkDone(k))
    .reduce((sum, k) => sum + (chunkTo(k) - chunkFrom(k) + 1), 0);
    log(`  всего ${done}/${chunkIndexes.length} · средний ${avg.toFixed(2)} fps · ` +
        `осталось ~${mmss(leftFrames / avg)}`);
  }
}

// ---------- склейка ----------
const listPath = path.join(workDir, "concat.txt");
fs.writeFileSync(
  listPath,
  chunkIndexes.map((i) => `file '${chunkPath(i).replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n") + "\n",
);
const merged = path.join(workDir, `${outName}.merged.mp4`);
log("\n▶ склейка кусков");
let code = run("ffmpeg", [
  "-y", "-hide_banner", "-loglevel", "error",
  "-f", "concat", "-safe", "0", "-i", listPath,
  "-c", "copy", "-movflags", "+faststart", merged,
]);
const expected = rangeLength / fps;
let mergedOk = false;
if (code === 0) {
  const info = ffprobe(merged);
  mergedOk = Math.abs(info.duration - expected) < 0.5;
  if (!mergedOk) log(`  ! склейка copy дала ${info.duration.toFixed(2)}s вместо ${expected.toFixed(2)}s — перекодирую`);
}
if (!mergedOk) {
  code = run("ffmpeg", [
    "-y", "-hide_banner", "-loglevel", "error",
    "-f", "concat", "-safe", "0", "-i", listPath,
    "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "320k", "-ar", "48000",
    merged,
  ]);
  if (code !== 0) {
    console.error("Склейка не удалась. Куски остались в " + path.relative(ROOT, workDir));
    process.exit(1);
  }
}

// ---------- финальный энкод ----------
log(`\n▶ финал: H.264 CRF ${crf}, preset ${preset}, faststart`);
code = run("ffmpeg", [
  "-y", "-hide_banner", "-loglevel", "error",
  "-i", merged,
  "-c:v", "libx264", "-preset", preset, "-crf", crf,
  "-pix_fmt", "yuv420p", "-profile:v", "high", "-level", "4.2",
  "-x264-params", "keyint=60:min-keyint=30:scenecut=0",
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
  "-movflags", "+faststart", "-map_metadata", "-1",
  finalPath,
]);
if (code !== 0) {
  console.error("Финальный ffmpeg упал.");
  process.exit(1);
}

if (!keepChunks) {
  for (const i of chunkIndexes) fs.rmSync(chunkPath(i), { force: true });
  fs.rmSync(merged, { force: true });
  fs.rmSync(listPath, { force: true });
}

const info = ffprobe(finalPath);
log(`\n✓ Готово: ${finalPath}`);
log(`  ${info.width}x${info.height}, ${info.fps} fps, ${info.duration.toFixed(2)} c, ` +
    `${(info.size / 1024 / 1024).toFixed(1)} МБ`);
log(`  всего ${mmss((Date.now() - started) / 1000)}`);
if (info.duration > 60) log(`  ! ${info.duration.toFixed(1)} c — длиннее лимита Shorts (60 c)`);
log(`  состояние: ${path.relative(ROOT, statePath)}`);