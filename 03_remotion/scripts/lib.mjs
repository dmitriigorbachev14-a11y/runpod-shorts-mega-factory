// Общие пути и обёртки над ffmpeg/ffprobe для всех скриптов фабрики.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const REMOTION = path.resolve(here, "..");
export const ROOT = path.resolve(REMOTION, "..");
export const DIRS = {
  input: path.join(ROOT, "01_input"),
  work: path.join(ROOT, "02_work"),
  remotion: REMOTION,
  refs: path.join(ROOT, "04_references"),
  output: path.join(ROOT, "05_output"),
  public: path.join(REMOTION, "public"),
  sheets: path.join(ROOT, "02_work", "sheets"),
  reframe: path.join(ROOT, "02_work", "reframed"),
  preview: path.join(ROOT, "02_work", "preview"),
};

export const ensureDir = (p) => {
  fs.mkdirSync(p, { recursive: true });
  return p;
};

export const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
export const writeJson = (p, v) => {
  ensureDir(path.dirname(p));
  fs.writeFileSync(p, JSON.stringify(v, null, 2) + "\n");
  return p;
};

export const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1024 * 1024 * 256, ...opts });
  if (r.error) throw r.error;
  return r;
};

export const mustRun = (cmd, args, opts = {}) => {
  const r = run(cmd, args, opts);
  if (r.status !== 0) {
    const msg = (r.stderr || r.stdout || "").split("\n").slice(-8).join("\n");
    throw new Error(`${cmd} exited ${r.status}\n${msg}`);
  }
  return r;
};

export const ffprobe = (file) => {
  const r = mustRun("ffprobe", [
    "-v",
    "error",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    file,
  ]);
  const j = JSON.parse(r.stdout);
  const v = j.streams.find((s) => s.codec_type === "video");
  const a = j.streams.find((s) => s.codec_type === "audio");
  return {
    path: file,
    name: path.basename(file),
    duration: Number(j.format?.duration ?? v?.duration ?? 0),
    size: Number(j.format?.size ?? 0),
    width: v ? Number(v.width) : null,
    height: v ? Number(v.height) : null,
    fps: v?.r_frame_rate ? evalFps(v.r_frame_rate) : null,
    hasAudio: Boolean(a),
    audioChannels: a ? Number(a.channels) : 0,
    codec: v?.codec_name ?? null,
  };
};

const evalFps = (rate) => {
  const [n, d] = String(rate).split("/").map(Number);
  if (!d) return n || null;
  return Math.round((n / d) * 1000) / 1000;
};

export const listMedia = (dir, exts = [".mp4", ".mov", ".m4v", ".webm", ".MP4", ".MOV"]) => {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && exts.includes(path.extname(e.name)))
    .map((e) => path.join(dir, e.name))
    .sort();
};

export const fmtTime = (s) => {
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${String(m).padStart(2, "0")}:${sec.toFixed(2).padStart(5, "0")}`;
};

/** Простой argv-парсер: --key=value, --flag, позиционные. */
export const parseArgs = (argv = process.argv.slice(2)) => {
  const out = { _: [] };
  for (const a of argv) {
    if (a.startsWith("--")) {
      const [k, ...rest] = a.slice(2).split("=");
      out[k] = rest.length ? rest.join("=") : true;
    } else out._.push(a);
  }
  return out;
};

/** Приводит путь к виду, понятному Remotion (внутри public/). */
export const toPublic = (absPath) => {
  const rel = path.relative(DIRS.public, absPath).split(path.sep).join("/");
  return rel.startsWith("..") ? null : rel;
};
