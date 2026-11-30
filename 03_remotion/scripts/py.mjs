#!/usr/bin/env node
/**
 * Запуск python-скриптов фабрики правильным интерпретатором.
 *
 * Проблема: `npm run words` вызывает `python` из PATH — а faster-whisper и openai
 * стоят в .venv фабрики, не в системном Python. Этот шим берёт .venv, если он есть.
 *
 *   node scripts/py.mjs scripts/words.py 02_work/jumpcut.mp4 --engine local
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { REMOTION } from "./lib.mjs";

const candidates = [
  path.join(REMOTION, "..", ".venv", "Scripts", "python.exe"),
  path.join(REMOTION, "..", ".venv", "bin", "python"),
];

const python = candidates.find((p) => fs.existsSync(p)) ?? "python";
if (python === "python") {
  console.error("! .venv фабрики не найден — запускаю системный python (может не хватить пакетов)");
}

const r = spawnSync(python, process.argv.slice(2), { stdio: "inherit", shell: false });
if (r.error) {
  console.error(`Не удалось запустить ${python}: ${r.error.message}`);
  process.exit(1);
}
process.exit(r.status ?? 1);