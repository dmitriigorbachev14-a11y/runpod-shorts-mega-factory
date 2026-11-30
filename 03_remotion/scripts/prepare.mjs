#!/usr/bin/env node
/** Проверяет рабочие планы и публикует их вместе с медиа для Studio и рендера. */
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { DIRS, ensureDir, parseArgs, readJson, toPublic } from "./lib.mjs";

const args = parseArgs();
const mode = args.mode ?? "all";
const plans = {
  reels: ["reel_plan.json", "reel_plan.json"],
  kinetic: ["short.json", "short.json"],
  talking: ["talking_plan.json", "talking.json"],
};

if (mode !== "all" && !Object.hasOwn(plans, mode)) {
  console.error("Неизвестный режим prepare: " + String(mode));
  process.exit(1);
}

/**
 * Загружаем те же схемы TS и расчёты кадров, что использует Remotion.
 * Временный ESM-файл сохраняет штатное разрешение зависимостей Node.
 */
const loadValidator = async () => {
  const dir = fs.mkdtempSync(path.join(DIRS.remotion, "node_modules", ".factory-prepare-"));
  const outfile = path.join(dir, "validate.mjs");
  try {
    buildSync({
      entryPoints: [path.join(DIRS.remotion, "src", "validate-plan.ts")],
      outfile,
      bundle: true,
      packages: "external",
      platform: "node",
      format: "esm",
      logLevel: "silent",
    });
    return (await import(pathToFileURL(outfile).href)).validatePlan;
  } finally {
    fs.rmSync(outfile, { force: true });
    fs.rmdirSync(dir);
  }
};

const resolveMedia = (source, planMode, copies) => {
  const src = source.trim();
  if (/^https?:\/\//i.test(src)) return src;
  if (!src) throw new Error("пустой путь к медиа");
  const publicPath = path.resolve(DIRS.public, src);
  const publicOnly = /^(assets|demo)[\\/]/.test(src);
  const candidates = publicOnly ? [publicPath] : [
    publicPath,
    path.resolve(DIRS.input, src),
    path.resolve(DIRS.work, src),
    path.resolve(DIRS.remotion, src),
  ];
  for (const file of candidates) {
    const info = fs.statSync(file, { throwIfNoEntry: false });
    if (!info?.isFile()) continue;
    const existing = toPublic(file);
    if (existing) return existing;
    if (publicOnly) break;

    const original = fs.realpathSync(file);
    const hash = createHash("sha256").update(JSON.stringify([original, info.size, info.mtimeMs, info.ctimeMs]))
      .digest("hex").slice(0, 20);
    const { name, ext } = path.parse(file);
    const relative = ["assets", planMode, hash, name + ext].join("/");
    copies.set(path.resolve(DIRS.public, relative), original);
    return relative;
  }
  throw new Error('нет файла для "' + src + '"');
};

const rewriteMedia = (node, planMode, copies) => {
  if (Array.isArray(node)) return node.map((item) => rewriteMedia(item, planMode, copies));
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(Object.entries(node).map(([key, value]) => {
    const mediaKey = key === "src"
      || (planMode === "talking" && key === "source")
      || (planMode === "kinetic" && (key === "background" || key === "image"));
    const rewritten = mediaKey && typeof value === "string"
      ? resolveMedia(value, planMode, copies)
      : rewriteMedia(value, planMode, copies);
    return [key, rewritten];
  }));
};

/** Запись в том же каталоге исключает чтение частично записанного файла. */
const publish = (file, write) => {
  ensureDir(path.dirname(file));
  const temp = file + "." + randomUUID() + ".tmp";
  try {
    write(temp);
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
};

const prepare = async () => {
  const validatePlan = await loadValidator();
  const modes = mode === "all" ? Object.keys(plans) : [mode];
  const copies = new Map();
  const pending = [];
  const errors = [];

  for (const planMode of modes) {
    const [name, target] = plans[planMode];
    const source = path.join(DIRS.work, name);
    if (!fs.existsSync(source)) {
      console.log("! " + planMode + ": нет 02_work/" + name + " — использую сохранённый план");
      continue;
    }
    try {
      const raw = readJson(source);
      const { seconds, warnings } = validatePlan(planMode, raw);
      const json = rewriteMedia(raw, planMode, copies);
      pending.push({ target, json });
      console.log("✓ " + name + ": " + seconds.toFixed(2) + " с");
      for (const warning of warnings) console.log("! " + name + ": " + warning);
    } catch (error) {
      errors.push(name + ": " + error.message);
    }
  }
  if (errors.length) throw new Error(errors.join("\n"));

  for (const [file, source] of copies) {
    if (!fs.existsSync(file)) publish(file, (temp) => fs.copyFileSync(source, temp));
  }
  for (const { target, json } of pending) {
    const file = path.join(DIRS.remotion, "src", "data", target);
    publish(file, (temp) => fs.writeFileSync(temp, JSON.stringify(json, null, 2) + "\n"));
    console.log("✓ План сохранён в src/data/" + target);
  }
};

try {
  await prepare();
} catch (error) {
  console.error("✗ " + error.message);
  process.exitCode = 1;
}
