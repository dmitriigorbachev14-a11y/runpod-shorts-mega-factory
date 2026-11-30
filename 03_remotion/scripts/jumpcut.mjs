#!/usr/bin/env node
/**
 * Умная нарезка пауз: silencedetect -> список живых сегментов -> (опционально) склейка.
 *
 *   node scripts/jumpcut.mjs 01_input/take.mp4
 *   node scripts/jumpcut.mjs 01_input/take.mp4 --noise=-32dB --min=0.35 --render
 *
 * -> 02_work/cuts.json            (сегменты в секундах ИСХОДНИКА)
 * -> 02_work/jumpcut.mp4          (если --render; на нём потом делаем words.json)
 */
import path from "node:path";
import { DIRS, ensureDir, ffprobe, mustRun, parseArgs, run, writeJson } from "./lib.mjs";

const args = parseArgs();
const input = args._[0] ?? path.join(DIRS.input, "voice.mp4");
const noise = args.noise ?? "-32dB";
const minSilence = Number(args.min ?? 0.35);
const minSegment = Number(args["min-segment"] ?? 0.3);
const pad = Number(args.pad ?? 0.05);
const render = Boolean(args.render);

const info = ffprobe(input);
const dur = info.duration;

const r = run("ffmpeg", ["-hide_banner", "-i", input, "-af", `silencedetect=noise=${noise}:d=${minSilence}`, "-f", "null", "-"]);
const log = `${r.stderr || ""}\n${r.stdout || ""}`;
if (!info.hasAudio) {
  console.error("В файле нет звуковой дорожки — резать паузы нечего.");
  process.exit(1);
}

const silences = [];
let open = null;
for (const line of log.split("\n")) {
  const s = line.match(/silence_start:\s*(-?[\d.]+)/);
  const e = line.match(/silence_end:\s*(-?[\d.]+)/);
  if (s) open = Math.max(0, Number(s[1]));
  if (e && open != null) {
    silences.push({ start: open, end: Math.min(dur, Number(e[1])) });
    open = null;
  }
}
if (open != null) silences.push({ start: open, end: dur });

const segments = [];
let cursor = 0;
for (const s of silences) {
  if (s.start - cursor >= minSegment) segments.push({ start: cursor, end: s.start });
  cursor = Math.max(cursor, s.end);
}
if (dur - cursor >= minSegment) segments.push({ start: cursor, end: dur });

// Небольшой запас внутрь речи, чтобы не срезать согласные.
const padded = segments.map((s) => ({
  start: Number(Math.max(0, s.start - pad).toFixed(3)),
  end: Number(Math.min(dur, s.end + pad).toFixed(3)),
}));

const kept = padded.reduce((a, s) => a + (s.end - s.start), 0);
const out = {
  source: input,
  duration: dur,
  settings: { noise, minSilence, minSegment, pad },
  silences: silences.map((s) => ({ start: Number(s.start.toFixed(3)), end: Number(s.end.toFixed(3)) })),
  segments: padded,
  removedSeconds: Number((dur - kept).toFixed(3)),
  keptSeconds: Number(kept.toFixed(3)),
  generatedAt: new Date().toISOString(),
};
ensureDir(DIRS.work);
writeJson(path.join(DIRS.work, "cuts.json"), out);

console.log(`cuts.json: ${padded.length} сегментов, вырезано ${out.removedSeconds.toFixed(1)} c из ${dur.toFixed(1)} c`);

if (render) {
  const outFile = path.join(DIRS.work, "jumpcut.mp4");
  const n = padded.length;
  const parts = [];
  for (let i = 0; i < n; i++) {
    const { start, end } = padded[i];
    parts.push(`[0:v]trim=start=${start}:end=${end},setpts=PTS-STARTPTS[v${i}]`);
    if (info.hasAudio) parts.push(`[0:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS[a${i}]`);
  }
  const pairs = Array.from({ length: n }, (_, i) => (info.hasAudio ? `[v${i}][a${i}]` : `[v${i}]`)).join("");
  parts.push(`${pairs}concat=n=${n}:v=1:a=${info.hasAudio ? 1 : 0}[v]${info.hasAudio ? "[a]" : ""}`);
  const map = info.hasAudio ? ["-map", "[v]", "-map", "[a]"] : ["-map", "[v]"];
  mustRun("ffmpeg", [
    "-y",
    "-v",
    "error",
    "-i",
    input,
    "-filter_complex",
    parts.join(";"),
    ...map,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    ...(info.hasAudio ? ["-c:a", "aac", "-b:a", "192k"] : []),
    outFile,
  ]);
  const outInfo = ffprobe(outFile);
  out.rendered = outFile;
  out.renderedDuration = outInfo.duration;
  writeJson(path.join(DIRS.work, "cuts.json"), out);
  console.log(`jumpcut.mp4: ${outInfo.duration.toFixed(1)} c (было ${dur.toFixed(1)} c)`);
}
