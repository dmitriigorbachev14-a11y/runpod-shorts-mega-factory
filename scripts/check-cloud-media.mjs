#!/usr/bin/env node
/**
 * Pre-flight проверка для облачного рендера: все ли файлы, на которые ссылается
 * план/пропсы, реально лежат в public.
 *
 *   node scripts/check-cloud-media.mjs \
 *     --public=03_remotion/public \
 *     --refs-from=03_remotion/src/data/talking.json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);

const getArg = (name, fallback) => {
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const value = argv[i + 1];
  return value && !value.startsWith("--") ? value : fallback;
};

const publicDir = path.resolve(ROOT, getArg("public", "03_remotion/public"));
const refsFrom = path.resolve(ROOT, getArg("refs-from", "03_remotion/src/data/talking.json"));

if (!fs.existsSync(refsFrom)) {
  console.error(`Нет файла со ссылками: ${refsFrom}`);
  process.exit(1);
}

const text = fs.readFileSync(refsFrom, "utf8");
const refs = new Set();
const pattern = /"(?:\.\/)?((?:assets|glm|sfx|sfx2|motion|menu|demo)\/[^"\\\r\n]+)"/g;
for (const match of text.matchAll(pattern)) {
  refs.add(match[1]);
}

const missing = [];
for (const rel of refs) {
  if (!fs.existsSync(path.resolve(publicDir, rel))) missing.push(rel);
}

if (missing.length > 0) {
  console.error(`В ${path.relative(ROOT, publicDir)} не хватает ${missing.length} файлов:`);
  for (const rel of missing.slice(0, 30)) console.error(`  - ${rel}`);
  if (missing.length > 30) console.error(`  ... ещё ${missing.length - 30}`);
  console.error("\nЗакоммитьте медиа в 03_remotion/public или передайте архив через MEDIA_URL.");
  process.exit(1);
}

console.log(`✓ Медиа на месте: ${refs.size} файлов в ${path.relative(ROOT, publicDir)}`);
