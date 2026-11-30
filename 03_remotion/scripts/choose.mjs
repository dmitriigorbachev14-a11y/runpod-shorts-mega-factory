#!/usr/bin/env node
/**
 * Выбор шаблона: меню из 10 форматов для ниши «саморазвитие + ИИ»
 * и ещё 20 дополнительных компонентов.
 *
 *   npm run choose                # показать меню
 *   npm run choose -- 2           # выбрать №2 и создать скелет плана
 *   npm run choose -- split       # то же по id
 *   npm run choose -- 2 --brief   # только brief.json, без плана
 *   npm run choose -- --json      # машинный список (для агента)
 *
 * Скрипт не сочиняет контент: он кладёт рабочий скелет с демо-медиа,
 * чтобы сразу открылось в Studio, и пишет 02_work/brief.json с выбранным
 * форматом, апгрейд-путём и правилами кадра.
 */
import fs from "node:fs";
import path from "node:path";
import { DIRS, ensureDir, parseArgs, writeJson } from "./lib.mjs";
import { MAIN, EXTRA, RULES } from "./catalog.mjs";

const log = (s = "") => console.log(s);

const printMenu = () => {
  log("\n  ФАБРИКА · ВЫБОР ШАБЛОНА\n  Ниша: саморазвитие + ИИ · 1080×1920 · до 60 c\n");
  log("  ── 10 основных ─────────────────────────────────────────────────────────");
  for (const m of MAIN) {
    log(`  ${String(m.n).padStart(2)}. ${m.title}`);
    log(`      ${m.how}`);
    log(`      ${m.why}`);
    log(`      готово: ${m.composition}   апгрейд: ${m.upgrade}\n`);
  }
  log("  ── ещё 20 компонентов (04_references) ──────────────────────────────────");
  for (const e of EXTRA) {
    log(`  ${String(e.n).padStart(2)}. ${e.file.padEnd(28)} ${e.what} — ${e.use}`);
  }
  log("\n  правилa кадра:");
  RULES.forEach((r) => log(`   · ${r}`));
  log("\n  Выбрать:  npm run choose -- <номер>        например: npm run choose -- 2\n");
};

const find = (key) =>
  MAIN.find((m) => String(m.n) === String(key) || m.id.toLowerCase() === String(key).toLowerCase()) ??
  EXTRA.find((e) => String(e.n) === String(key));

const planPath = {
  reels: path.join(DIRS.work, "reel_plan.json"),
  kinetic: path.join(DIRS.work, "short.json"),
  talking: path.join(DIRS.work, "talking_plan.json"),
};

const args = parseArgs();
const key = args._[0];

if (!key) {
  printMenu();
  process.exit(0);
}

const picked = find(key);

if (!picked) {
  console.error(`Нет шаблона «${key}». Запустите без аргументов, чтобы увидеть меню.`);
  process.exit(1);
}

ensureDir(DIRS.work);

if (args.json) {
  console.log(JSON.stringify(picked, null, 2));
  process.exit(0);
}

// Дополнительные 20 — это компоненты для адаптации, готовой композиции нет.
if (!picked.mode) {
  const brief = {
    kind: "extra-component",
    pickedAt: new Date().toISOString(),
    n: picked.n,
    file: `04_references/remotion-templates/templates/${picked.file}`,
    what: picked.what,
    use: picked.use,
    rules: RULES,
    task: [
      `Прочитать 04_references/TEMPLATES_INDEX.md и ${picked.file}.`,
      "Адаптировать под 1080×1920: Safe Area, кегль ×1.5, кириллица (Montserrat/Roboto).",
      "Встроить как оверлей в выбранный режим (ReelsFactory / KineticShort / TalkingHeadShort).",
    ],
  };
  writeJson(path.join(DIRS.work, "brief.json"), brief);
  log(`\n  ${picked.n}. ${picked.file} — ${picked.what}`);
  log(`  ${picked.use}`);
  log(`\n  Готовой композиции нет: это компонент для адаптации.`);
  log(`  Задача записана в 02_work/brief.json, файл: 04_references/remotion-templates/templates/${picked.file}`);
  RULES.forEach((r) => log(`   · ${r}`));
  log("");
  process.exit(0);
}

const brief = {
  kind: "template",
  pickedAt: new Date().toISOString(),
  n: picked.n,
  id: picked.id,
  title: picked.title,
  mode: picked.mode,
  composition: picked.composition,
  how: picked.how,
  why: picked.why,
  upgrade: picked.upgrade,
  plan: planPath[picked.mode],
  rules: RULES,
};

if (args.brief) {
  writeJson(path.join(DIRS.work, "brief.json"), brief);
  log(`brief.json записан. План не тронут.`);
  process.exit(0);
}

const starter = picked.starter();
writeJson(planPath[picked.mode], starter);
writeJson(path.join(DIRS.work, "brief.json"), brief);

log(`\n  Выбрано: ${picked.n}. ${picked.title}`);
log(`  Композиция: ${picked.composition}   (режим ${picked.mode})`);
log(`  План: ${path.relative(DIRS.work, planPath[picked.mode])} — скелет с демо-медиа`);
log(`  Улучшить: ${picked.upgrade}`);
log("\n  Дальше:");
log("   1) заменить тексты в плане на свои");
log("   2) положить свои медиа в 01_input и поправить пути src");
log(`   3) cd 03_remotion && npm run prepare -- --mode=${picked.mode}`);
log("   4) npm run dev   → превью   |   ../render_runpod.sh " + picked.composition + "\n");
RULES.forEach((r) => log(`   · ${r}`));
log("");
