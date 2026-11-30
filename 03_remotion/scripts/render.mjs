#!/usr/bin/env node
/**
 * Рендер композиции: Remotion -> промежуточный H.264 -> финальный MP4 (CRF 20, AAC 192k).
 * Кроссплатформенный: тот же код работает и на Windows, и на RunPod
 * (render_runpod.sh — тонкая обёртка над этим файлом).
 *
 *   node scripts/render.mjs ReelsFactory
 *   node scripts/render.mjs TalkingHeadShort --props=../02_work/talking_plan.json
 *   node scripts/render.mjs Ranking --out=ranking-v1 --crf=18 --frames=0-120
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { DIRS, ROOT, ensureDir, ffprobe, parseArgs } from "./lib.mjs";

const args = parseArgs();
const comp = args._[0];
if (!comp) {
  console.error("Укажите композицию: node scripts/render.mjs ReelsFactory | KineticShort | TalkingHeadShort");
  process.exit(1);
}

const cpus = os.cpus().length || 4;
const conc = Math.max(1, Math.min(16, Number(args.concurrency ?? process.env.REMOTION_CONCURRENCY ?? Math.floor((cpus * 3) / 4))));
const gl = args.gl ?? process.env.REMOTION_GL ?? "angle";
const crf = String(args.crf ?? 20);
const frames = args.frames ? String(args.frames) : null;
const keep = Boolean(args.keep);
const prepare = args["no-prepare"] ? false : true;
const propsArg = args.props ? String(args.props) : null;
/** --props может быть указан и от корня фабрики, и от 03_remotion. */
const resolveProps = (p) => {
  if (!p) return null;
  if (path.isAbsolute(p)) return p;
  const candidates = [
    path.resolve(process.cwd(), p),
    path.resolve(ROOT, p),
    path.resolve(DIRS.remotion, p),
  ];
  return candidates.find((c) => fs.existsSync(c)) ?? candidates[0];
};
let props = resolveProps(propsArg);
if (props && !fs.existsSync(props)) {
  console.error(`Не найден файл props: ${props}`);
  process.exit(1);
}

const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
const outName = String(args.out ?? `${comp}_${stamp}`);
const interDir = ensureDir(path.join(DIRS.work, "render"));
const outDir = ensureDir(DIRS.output);
const inter = path.join(interDir, `${outName}.tmp.mp4`);
const final = path.join(outDir, `${outName}.mp4`);

const MODE = {
  ReelsFactory: "reels",
  Ranking: "reels",
  Listicle: "reels",
  BeforeAfter: "reels",
  BeatCutAd: "reels",
  UgcCaptions: "reels",
  ProductSlideshow: "reels",
  Testimonial: "reels",
  CommentReply: "reels",
  OfferPromo: "reels",
  ChatStory: "reels",
  NotesList: "reels",
  SearchHook: "reels",
  NotificationStack: "reels",
  PolaroidDump: "reels",
  PollSticker: "reels",
  KineticShort: "kinetic",
  Short: "kinetic",
  Sheet: "kinetic",
  Cuts: "kinetic",
  TalkingHeadShort: "talking",
}[comp];

const run = (cmd, argv) => {
  const r = spawnSync(cmd, argv, { stdio: "inherit", shell: false });
  if (r.error) {
    const retry = spawnSync(cmd, argv, { stdio: "inherit", shell: true });
    return retry.status ?? 1;
  }
  return r.status ?? 1;
};

/**
 * Remotion CLI запускаем напрямую через node: на Windows Node 20+ запрещает
 * spawn .cmd без shell, а shell ломает кавычки в путях.
 */
const REMOTION_CLI = path.join(DIRS.remotion, "node_modules", "@remotion", "cli", "remotion-cli.js");
const runRemotion = (argv) =>
  fs.existsSync(REMOTION_CLI) ? run(process.execPath, [REMOTION_CLI, ...argv]) : run("npx", ["remotion", ...argv]);

if (prepare && MODE) {
  console.log(`\n▶ prepare (${MODE})`);
  const status = run(process.execPath, [path.join(DIRS.remotion, "scripts", "prepare.mjs"), `--mode=${MODE}`]);
  if (status !== 0) {
    console.error("Подготовка завершилась с ошибкой. Рендер остановлен.");
    process.exit(status);
  }
}

/**
 * Если рендерим конкретный шаблон режима A, берём props из src/data/reel_plan.json
 * (это уже проверенная копия с путями внутри public/) — иначе Remotion подставил бы
 * английский пример вместо вашего плана.
 */
if (!props && MODE === "reels" && comp !== "ReelsFactory") {
  const planFile = path.join(DIRS.remotion, "src", "data", "reel_plan.json");
  if (fs.existsSync(planFile)) {
    const plan = JSON.parse(fs.readFileSync(planFile, "utf8"));
    if (plan?.template === comp && plan.props) {
      const tmp = path.join(interDir, `${outName}.props.json`);
      fs.writeFileSync(tmp, JSON.stringify(plan.props, null, 2), "utf8");
      props = tmp;
      console.log(`▶ props из плана: src/data/reel_plan.json`);
    } else if (plan?.template) {
      console.log(`! в плане шаблон ${plan.template}, а рендерим ${comp} — возьму пример шаблона`);
    }
  }
}

const renderArgs = [
  "render",
  comp,
  inter,
  `--concurrency=${conc}`,
  `--gl=${gl}`,
  "--codec=h264",
  "--crf=16",
  "--x264-preset=veryfast",
  "--pixel-format=yuv420p",
  "--audio-bitrate=320k",
  "--enforce-audio-track",
  "--overwrite",
  `--media-cache-size-in-bytes=${Number(process.env.REMOTION_VIDEO_CACHE_MB ?? 4096) * 1024 * 1024}`,
  `--timeout=${Number(process.env.REMOTION_FRAME_TIMEOUT_MS ?? 600000)}`,
];
if (props) renderArgs.push(`--props=${props}`);
if (frames) renderArgs.push(`--frames=${frames}`);

console.log(`\n▶ Remotion ${comp}  concurrency=${conc}  gl=${gl}  cpus=${cpus}`);
let code = runRemotion(renderArgs);
if (code !== 0 && gl === "angle") {
  console.log("\n! angle не завёлся — повторяю на swangle");
  code = runRemotion(renderArgs.map((a) => (a === "--gl=angle" ? "--gl=swangle" : a)));
}
if (code !== 0) {
  console.error("Рендер Remotion упал.");
  process.exit(code);
}

console.log(`\n▶ FFmpeg: H.264 CRF ${crf}, AAC 192k, faststart`);
code = run("ffmpeg", [
  "-y",
  "-hide_banner",
  "-loglevel",
  "error",
  "-i",
  inter,
  "-c:v",
  "libx264",
  "-preset",
  "slow",
  "-crf",
  crf,
  "-pix_fmt",
  "yuv420p",
  "-profile:v",
  "high",
  "-level",
  "4.2",
  "-x264-params",
  "keyint=60:min-keyint=30:scenecut=0",
  "-c:a",
  "aac",
  "-b:a",
  "192k",
  "-ar",
  "48000",
  "-ac",
  "2",
  "-movflags",
  "+faststart",
  "-map_metadata",
  "-1",
  final,
]);
if (code !== 0) {
  console.error("FFmpeg упал.");
  process.exit(code);
}

if (!keep) fs.rmSync(inter, { force: true });

const info = ffprobe(final);
const mb = (info.size / (1024 * 1024)).toFixed(1);
console.log(`\n✓ Готово: ${final}`);
console.log(`  ${info.width}x${info.height}, ${info.fps} fps, ${info.duration.toFixed(2)} c, ${mb} МБ`);
if (info.duration > 60) console.log(`  ! ${info.duration.toFixed(1)} c — длиннее лимита Shorts (60 c)`);
