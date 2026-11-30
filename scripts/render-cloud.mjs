#!/usr/bin/env node
/**
 * Локальный триггер облачного рендера.
 *
 *   npm run render:cloud
 *   npm run render:cloud -- --composition=GlmShort --crf=20
 *
 * Что делает:
 *   1. коммитит изменения (если есть),
 *   2. пушит текущую ветку,
 *   3. запускает workflow render.yml через `gh` (если установлен),
 *      иначе пушит HEAD в ветку render — это тоже триггер.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_COMPOSITION = "TalkingHeadShort";

const argv = process.argv.slice(2);
const getArg = (name, fallback) => {
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = argv.indexOf(`--${name}`);
  if (i !== -1 && argv[i + 1] && !argv[i + 1].startsWith("--")) return argv[i + 1];
  return fallback;
};

const composition = getArg("composition", DEFAULT_COMPOSITION);
const crf = getArg("crf", "23");
const gl = getArg("gl", "swangle");
const message = getArg("message", `render: ${composition} crf=${crf}`);

const run = (cmd, args, opts = {}) => {
  const result = spawnSync(cmd, args, { stdio: "inherit", ...opts });
  if (result.error) {
    console.error(`Не удалось запустить ${cmd}: ${result.error.message}`);
    return 127;
  }
  return result.status ?? 1;
};

const capture = (cmd, args) => {
  const result = spawnSync(cmd, args, { encoding: "utf8" });
  return result.status === 0 ? (result.stdout ?? "").trim() : null;
};

process.chdir(ROOT);

if (capture("git", ["rev-parse", "--is-inside-work-tree"]) !== "true") {
  console.error("Это не git-репозиторий. Выполните: git init -b main");
  process.exit(1);
}

const remote = capture("git", ["remote", "get-url", "origin"]);
if (!remote) {
  console.error("Не настроен remote origin. Добавьте GitHub-репозиторий:");
  console.error("  git remote add origin git@github.com:<user>/<repo>.git");
  process.exit(1);
}

if (!capture("git", ["config", "user.name"]) || !capture("git", ["config", "user.email"])) {
  console.error("Не заданы git user.name / user.email. Один раз выполните:");
  console.error('  git config --global user.name "Ваше Имя"');
  console.error('  git config --global user.email "you@example.com"');
  process.exit(1);
}

const status = capture("git", ["status", "--porcelain"]);
if (status) {
  console.log("→ git add -A");
  if (run("git", ["add", "-A"]) !== 0) process.exit(1);
  console.log(`→ git commit -m "${message}"`);
  if (run("git", ["commit", "-m", message]) !== 0) process.exit(1);
} else {
  console.log("→ Изменений нет, коммит не нужен.");
}

const branch = capture("git", ["rev-parse", "--abbrev-ref", "HEAD"]) || "main";
console.log(`→ git push origin ${branch}`);
if (run("git", ["push", "-u", "origin", branch]) !== 0) process.exit(1);

const webUrl = (() => {
  const match = remote.match(/github\.com[:/]([^/]+)\/([^/.]+?)(?:\.git)?$/);
  return match ? `https://github.com/${match[1]}/${match[2]}/actions/workflows/render.yml` : null;
})();

const ghExe = [
  "gh",
  "C:\\Program Files\\GitHub CLI\\gh.exe",
  path.join(process.env.LOCALAPPDATA ?? "", "GitHubCLI", "bin", "gh.exe"),
].find((candidate) => {
  const probe = spawnSync(candidate, ["--version"], { stdio: "ignore" });
  return !probe.error && probe.status === 0;
});

if (ghExe) {
  console.log("→ gh workflow run render.yml");
  const code = run(ghExe, [
    "workflow",
    "run",
    "render.yml",
    "--ref",
    branch,
    "-f",
    `composition=${composition}`,
    "-f",
    `crf=${crf}`,
    "-f",
    `gl=${gl}`,
  ]);
  if (code !== 0) {
    console.error("gh не смог запустить workflow. Проверьте `gh auth status` и что render.yml есть на GitHub.");
    if (webUrl) console.error(`Ручной запуск: ${webUrl}`);
    process.exit(1);
  }
  console.log("\nЗапущено. Следить за прогрессом:");
  console.log("  gh run list --workflow=render.yml --limit 1");
  console.log("  gh run watch <run-id>");
  console.log("Скачать результат:");
  console.log("  gh run download <run-id> -n video-<run_number>");
  process.exit(0);
}

// gh не установлен: ветка render — отдельный триггер workflow.
if (branch === "render") {
  console.log("gh не найден, но ветка render обновлена — workflow запустится сам.");
} else {
  console.log("gh не найден. Пушу HEAD в ветку render (триггер workflow)...");
  if (run("git", ["push", "origin", `HEAD:render`]) !== 0) process.exit(1);
}

if (webUrl) console.log(`\nСтатус: ${webUrl}`);
console.log("Для запуска с параметрами установите GitHub CLI: winget install GitHub.cli");
