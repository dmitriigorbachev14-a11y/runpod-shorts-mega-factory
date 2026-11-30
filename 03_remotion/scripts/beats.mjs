#!/usr/bin/env node
/**
 * Поиск битов в музыке без внешних зависимостей:
 * декодируем PCM через ffmpeg, считаем onset-envelope, пики + автокорреляция для BPM.
 *
 *   node scripts/beats.mjs 01_input/music.mp3
 *   node scripts/beats.mjs 01_input/music.mp3 --offset=0.0
 *
 * -> 02_work/beats.json
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { DIRS, ensureDir, ffprobe, parseArgs, writeJson } from "./lib.mjs";

const args = parseArgs();
const file = args._[0] ?? path.join(DIRS.input, "music.mp3");
const SR = 22050;
const WIN = 1024;
const HOP = 512;

const info = ffprobe(file);
if (!info.hasAudio) {
  console.error(`В ${file} нет звуковой дорожки — биты искать не в чем.`);
  process.exit(1);
}

const dec = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", String(SR), "-f", "s16le", "-"], {
  maxBuffer: 1024 * 1024 * 512,
});
if (dec.status !== 0) {
  console.error(`ffmpeg не смог прочитать ${file}: ${String(dec.stderr).split("\n")[0]}`);
  process.exit(1);
}

const buf = dec.stdout;
const total = Math.floor(buf.length / 2);
const frames = Math.floor((total - WIN) / HOP);
if (frames < 8) {
  console.error("Слишком короткий аудиофайл.");
  process.exit(1);
}

const energy = new Float32Array(frames);
for (let f = 0; f < frames; f++) {
  let sum = 0;
  const off = f * HOP;
  for (let i = 0; i < WIN; i++) {
    const s = buf.readInt16LE((off + i) * 2) / 32768;
    sum += s * s;
  }
  energy[f] = Math.sqrt(sum / WIN);
}

// Спектральный флюкс в приближении: положительный прирост логарифма энергии.
// Логарифм важен: он выравнивает тихие и громкие участки, иначе клики в тишине
// дают всплеск в сотни раз, а бит в плотном миксе — всего вдвое.
const db = new Float32Array(frames);
for (let f = 0; f < frames; f++) db[f] = 20 * Math.log10(energy[f] + 1e-6);

const flux = new Float32Array(frames);
for (let f = 1; f < frames; f++) flux[f] = Math.max(0, db[f] - db[f - 1]);

// Адаптивный порог: медиана + k * MAD. Устойчив к редким кликам и к ровному фону.
const sorted = Array.from(flux).sort((a, b) => a - b);
const median = sorted[Math.floor(sorted.length / 2)];
const dev = sorted.map((v) => Math.abs(v - median)).sort((a, b) => a - b);
const mad = dev[Math.floor(dev.length / 2)] || 1;

const smooth = new Float32Array(frames);
for (let f = 0; f < frames; f++) {
  let s = 0;
  let n = 0;
  for (let k = -1; k <= 1; k++) {
    const i = f + k;
    if (i >= 0 && i < frames) {
      s += flux[i];
      n++;
    }
  }
  smooth[f] = s / n;
}

const frameSec = HOP / SR;
const minGap = Math.floor(0.25 / frameSec);
const threshold = median + Number(args.k ?? 1.4) * mad;

const peaks = [];
let last = -minGap;
for (let f = 1; f < frames - 1; f++) {
  if (smooth[f] > threshold && smooth[f] >= smooth[f - 1] && smooth[f] > smooth[f + 1] && f - last >= minGap) {
    peaks.push(f);
    last = f;
  }
}

// BPM: сначала медианный интервал между битами, потом уточнение автокорреляцией.
const intervalsSec = peaks.slice(1).map((f, i) => (f - peaks[i]) * frameSec).filter((v) => v > 0.2);
let bestBpm = null;
let bestScore = -Infinity;
if (intervalsSec.length >= 2) {
  const sortedInt = [...intervalsSec].sort((a, b) => a - b);
  const med = sortedInt[Math.floor(sortedInt.length / 2)];
  bestBpm = 60 / med;
  while (bestBpm < 70) bestBpm *= 2;
  while (bestBpm > 190) bestBpm /= 2;
}

// Автокорреляция бинарного onset-трейна вокруг медианного BPM (±12%).
if (bestBpm) {
  const train = new Float32Array(frames);
  peaks.forEach((f) => (train[f] = 1));
  for (let bpm = bestBpm * 0.88; bpm <= bestBpm * 1.12; bpm += 0.25) {
    const lag = Math.round(60 / bpm / frameSec);
    if (lag < 2 || lag >= frames / 2) continue;
    let score = 0;
    for (let f = 0; f + lag < frames; f++) score += train[f] * train[f + lag];
    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }
}

const offset = Number(args.offset ?? 0);
const beats = peaks.map((f) => Number((f * frameSec + offset).toFixed(3)));

const out = {
  file,
  name: path.basename(file),
  duration: info.duration,
  sampleRate: SR,
  bpm: bestBpm ? Number(bestBpm.toFixed(1)) : null,
  /** Уверенность: доля битов, попадающих в сетку найденного BPM. */
  confidence: bestBpm ? Number(Math.min(1, peaks.length / Math.max(1, Math.round(info.duration / (60 / bestBpm)))).toFixed(2)) : null,
  beatCount: beats.length,
  /** Интервал между битами, секунды (для нарезки клипов). */
  intervals: beats.slice(1).map((b, i) => Number((b - beats[i]).toFixed(3))),
  beats,
  generatedAt: new Date().toISOString(),
};

ensureDir(DIRS.work);
writeJson(path.join(DIRS.work, "beats.json"), out);
console.log(`beats.json: ${beats.length} битов, BPM ≈ ${out.bpm ?? "?"}, длительность ${info.duration?.toFixed(1)} c`);
console.log(beats.slice(0, 12).map((b) => b.toFixed(2)).join(", ") + (beats.length > 12 ? " ..." : ""));
