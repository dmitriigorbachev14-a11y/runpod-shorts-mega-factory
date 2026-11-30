#!/usr/bin/env node
/**
 * Политика выбора пода RunPod для этой фабрики.
 * Полное описание — RUNPOD_RENDER_CONFIG.md.
 *
 *   node scripts/runpod-pod.mjs spec        # таблица требований
 *   node scripts/runpod-pod.mjs list        # все поды аккаунта + вердикт
 *   node scripts/runpod-pod.mjs check <id>  # вердикт по одному поду (exit 2 = слабее)
 *   node scripts/runpod-pod.mjs create [--name=X] [--instance=cpu3c-32-64] [--disk=80]
 *                                          # создать CPU-под скриптом и дождаться SSH
 *   node scripts/runpod-pod.mjs ssh <id>   # адрес пода + строка для push_to_runpod.sh
 *
 * Цель: CPU Pod, SECURE, cpu3c, 32 vCPU, ~64 ГБ RAM, 80 ГБ контейнерного диска,
 * ~$0.45–0.60/час. Разрешено «чуть мощнее»: до 48 vCPU / 96 ГБ / 120 ГБ / $0.90.
 * Ниже пола (32 vCPU / 64 ГБ / 80 ГБ / $1.20) под не берём.
 *
 * Ключ: RUNPOD_API_KEY или apikey из ~/.runpod/config.toml.
 */

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const GRAPHQL = 'https://api.runpod.io/graphql';

const TARGET = { flavor: 'cpu3c', vcpu: 32, ramGb: 64, diskGb: 80, priceMin: 0.45, priceMax: 0.6 };
const UPGRADE = { vcpuMax: 48, ramGbMax: 96, diskGbMax: 120, priceMax: 1.0 };
const FLOOR = { vcpu: 32, ramGb: 64, diskGb: 80, priceMax: 1.2 };

const money = (n) => `$${Number(n).toFixed(2)}`;

const PODS_QUERY = `query {
  myself {
    pods {
      id name desiredStatus vcpuCount memoryInGb containerDiskInGb
      gpuCount machineId costPerHr imageName volumeInGb
    }
  }
}`;

function apiKey() {
  if (process.env.RUNPOD_API_KEY) return process.env.RUNPOD_API_KEY.trim();
  try {
    const cfg = readFileSync(join(homedir(), '.runpod', 'config.toml'), 'utf8');
    const m = cfg.match(/apikey\s*=\s*["']([^"']+)["']/);
    if (m) return m[1];
  } catch {}
  // exitCode, а не exit(): на Windows process.exit() при открытом сокете роняет libuv.
  console.error('Нет ключа: задайте RUNPOD_API_KEY или ~/.runpod/config.toml (apikey = \'...\').');
  return null;
}

async function gql(query) {
  const key = apiKey();
  if (!key) throw new Error('нет ключа RunPod');
  const res = await fetch(GRAPHQL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query }),
  });
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join('; '));
  return json.data;
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** Вердикт по поду: уровень + причины + флаг соответствия. */
function verdict(pod) {
  const vcpu = num(pod.vcpuCount);
  const ram = num(pod.memoryInGb);
  const disk = num(pod.containerDiskInGb);
  const price = num(pod.costPerHr);
  const gpu = num(pod.gpuCount);

  const problems = [];
  if (vcpu < FLOOR.vcpu) problems.push(`vCPU ${vcpu} < ${FLOOR.vcpu}`);
  if (ram < FLOOR.ramGb) problems.push(`RAM ${ram} ГБ < ${FLOOR.ramGb}`);
  if (disk < FLOOR.diskGb) problems.push(`диск ${disk} ГБ < ${FLOOR.diskGb}`);
  if (price > FLOOR.priceMax) problems.push(`${money(price)}/час > ${money(FLOOR.priceMax)}`);

  if (problems.length) {
    return { level: 'weak', ok: false, title: 'слабее пола', problems };
  }
  const notes = [];
  if (gpu > 0) notes.push(`GPU ×${gpu}: Remotion его не использует — переплата`);
  if (price > UPGRADE.priceMax) notes.push(`дороже ${money(UPGRADE.priceMax)}/час — вне бюджета`);
  if (vcpu > UPGRADE.vcpuMax) notes.push(`vCPU ${vcpu} > ${UPGRADE.vcpuMax} — мощнее, чем нужно`);
  if (ram > UPGRADE.ramGbMax) notes.push(`RAM ${ram} ГБ > ${UPGRADE.ramGbMax}`);

  const level = notes.length ? 'over' : 'target';
  return {
    level,
    ok: true,
    title: level === 'target' ? 'цель / чуть мощнее' : 'проходит, но с оговоркой',
    problems: notes,
  };
}

function pad(s, n) {
  s = String(s);
  return s + ' '.repeat(Math.max(0, n - s.length));
}

function printPods(pods) {
  if (!pods.length) {
    console.log('Подов нет.');
    return;
  }
  console.log(
    `${pad('id', 16)} ${pad('имя', 18)} ${pad('статус', 11)} ${pad('vCPU', 5)} ` +
      `${pad('RAM', 7)} ${pad('диск', 7)} ${pad('$/час', 7)} ${pad('GPU', 4)} вердикт`
  );
  for (const p of pods) {
    const v = verdict(p);
    const mark = v.ok ? '✓' : '✗';
    console.log(
      `${pad(p.id, 16)} ${pad(p.name ?? '-', 18)} ${pad(p.desiredStatus ?? '-', 11)} ` +
        `${pad(num(p.vcpuCount), 5)} ${pad(num(p.memoryInGb) + ' ГБ', 7)} ` +
        `${pad(num(p.containerDiskInGb) + ' ГБ', 7)} ${pad(money(num(p.costPerHr)), 7)} ` +
        `${pad(num(p.gpuCount), 4)} ${mark} ${v.title}` +
        (v.problems.length ? `\n${' '.repeat(17)}↳ ${v.problems.join('; ')}` : '')
    );
  }
}

function cmdSpec() {
  console.log(`ТРЕБОВАНИЯ К ПОДУ (полностью — RUNPOD_RENDER_CONFIG.md)

  Цель                 CPU Pod, ${TARGET.flavor} (Compute-Optimized), ${TARGET.vcpu} vCPU,
                       ~${TARGET.ramGb} ГБ RAM, ${TARGET.diskGb} ГБ контейнерного диска,
                       ~${money(TARGET.priceMin)}–${money(TARGET.priceMax)}/час. GPU не нужен.
  «Чуть мощнее» можно   до ${UPGRADE.vcpuMax} vCPU / ${UPGRADE.ramGbMax} ГБ RAM /
                       ${UPGRADE.diskGbMax} ГБ диска, но ≤ ${money(UPGRADE.priceMax)}/час
  Пол (ниже — нельзя)  ${FLOOR.vcpu} vCPU / ${FLOOR.ramGb} ГБ RAM / ${FLOOR.diskGb} ГБ диска,
                       и ≤ ${money(FLOOR.priceMax)}/час
  Cloud                SECURE
  Порт                 22/tcp, SSH включён
`);
}

function cmdPlan() {
  cmdSpec();
  console.log(`СОЗДАНИЕ — консоль: https://www.runpod.io/console/deploy

  1. Вкладка «CPU Pod» (не GPU).
  2. Cloud type: Secure.
  3. CPU flavor: Compute-Optimized — это и есть ${TARGET.flavor}. Если в списке есть
     cpu5c — это 5-я генерация того же класса, тоже допустимо («чуть мощнее»).
  4. vCPU: ${TARGET.vcpu}.  5. RAM: ${TARGET.ramGb} ГБ.  6. Container disk: ${TARGET.diskGb} ГБ.  7. Volume: 0.
  8. Ports: 22/tcp + SSH.  Image: runpod/base:2.1.0-cuda1320-ubuntu2404
  9. Цена в карточке: ~${money(TARGET.priceMin)}–${money(TARGET.priceMax)}/час.
     Больше ${money(UPGRADE.priceMax)}/час не брать.

  А лучше скриптом — он делает то же самое сам:
    node scripts/runpod-pod.mjs create            # cpu3c-32-64, диск 80 ГБ, ждёт SSH, печатает адрес
    node scripts/runpod-pod.mjs create --instance=cpu3c-48-96
  Консоль нужна только если скрипт не сработал.
  Проверить любой под после старта: node scripts/runpod-pod.mjs check <pod-id>
`);
}

const DEFAULT_CREATE = {
  instance: 'cpu3c-32-64', // <flavor>-<vCPU>-<RAM ГБ>
  disk: 80,
  image: 'runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04',
  name: 'render-cpu',
};

/** runpodctl сам достаёт ssh.ip/ssh.port (в GraphQL их у Pod нет). */
function podAddress(id) {
  try {
    const out = execFileSync('runpodctl', ['pod', 'get', id, '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const d = JSON.parse(out);
    return { status: d?.desiredStatus ?? '', ip: d?.ssh?.ip, port: d?.ssh?.port };
  } catch {
    return { status: '', ip: undefined, port: undefined };
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cmdCreate(flags) {
  const opt = { ...DEFAULT_CREATE };
  for (const f of flags) {
    const [k, v] = f.replace(/^--/, '').split('=');
    if (k in opt) opt[k] = v;
    else {
      console.error(`Неизвестный флаг ${f}. Доступно: --name, --instance, --disk, --image`);
      process.exitCode = 1;
      return;
    }
  }
  const [flavor, vcpu, ram] = opt.instance.split('-');
  if (flavor !== TARGET.flavor && flavor !== 'cpu5c') {
    console.error(`instance должен начинаться с ${TARGET.flavor} или cpu5c, получено «${opt.instance}»`);
    process.exitCode = 1;
    return;
  }
  if (Number(vcpu) < FLOOR.vcpu || Number(ram) < FLOOR.ramGb || Number(opt.disk) < FLOOR.diskGb) {
    console.error(`«${opt.instance}» / диск ${opt.disk} ГБ — слабее пола (${FLOOR.vcpu} vCPU / ${FLOOR.ramGb} ГБ / ${FLOOR.diskGb} ГБ).`);
    process.exitCode = 2;
    return;
  }
  // Уже есть годный запущенный под — не плодим второй.
  const running = (await gql(PODS_QUERY))?.myself?.pods ?? [];
  const live = running.find((p) => p.desiredStatus === 'RUNNING' || p.desiredStatus === 'PENDING');
  if (live && !process.argv.includes('--force')) {
    const a = podAddress(live.id);
    console.log(`Уже есть под ${live.id} (${live.name ?? '-'}, ${live.desiredStatus}): ${num(live.vcpuCount)} vCPU / ${num(live.memoryInGb)} ГБ.`);
    cmdSsh(live.id, a);
    return;
  }

  console.log(`Создаю CPU-под: ${opt.instance} (flavor ${flavor}, ${vcpu} vCPU, ${ram} ГБ), диск ${opt.disk} ГБ, SECURE, порт 22 + SSH…`);
  const input = [
    'cloudType: SECURE',
    `instanceId: "${opt.instance}"`,
    `containerDiskInGb: ${Number(opt.disk)}`,
    `imageName: "${opt.image}"`,
    'ports: "22/tcp"',
    'startSsh: true',
    `name: "${opt.name.replace(/[^A-Za-z0-9_-]/g, '')}"`,
  ].join(', ');
  const data = await gql(`mutation { deployCpuPod(input: { ${input} }) { id } }`);
  const id = data?.deployCpuPod?.id;
  if (!id) throw new Error('RunPod не вернул id пода');
  console.log(`Под создан: ${id}. Жду SSH…`);

  let addr = { status: '' };
  for (let i = 0; i < 30 && !addr.ip; i++) {
    await sleep(5000);
    addr = podAddress(id);
    process.stdout.write(`  ${addr.status || '…'}\r`);
  }
  console.log(`  ${addr.status || 'статус неизвестен'}          `);
  if (!addr.ip) {
    console.error(`SSH не поднялся за 150 с. Проверьте позже: node scripts/runpod-pod.mjs ssh ${id}`);
    process.exitCode = 1;
    return;
  }
  await cmdCheck(id);
  cmdSsh(id, addr);
}

function cmdSsh(id, addr = podAddress(id)) {
  if (!addr.ip) {
    console.error(`У пода ${id} нет SSH-адреса (ещё поднимается или остановлен).`);
    process.exitCode = 1;
    return;
  }
  console.log(`
АДРЕС ПОДА ${id}: ${addr.ip}:${addr.port}

  node scripts/runpod-pod.mjs check ${id}
  RUNPOD_HOST=root@${addr.ip} RUNPOD_PORT=${addr.port} SKIP_SETUP=1 SKIP_RENDER=1 bash push_to_runpod.sh
  ssh -i ~/.runpod/ssh/runpodctl-ssh-key -p ${addr.port} root@${addr.ip}
`);
}

async function cmdCheck(arg) {
  const data = await gql(PODS_QUERY);
  const pods = data?.myself?.pods ?? [];
  const pod = arg ? pods.find((p) => p.id === arg) : pods.find((p) => p.desiredStatus === 'RUNNING');
  if (!pod) {
    console.error(arg ? `Под ${arg} не найден.` : 'Нет запущенного пода. Укажите id: check <pod-id>.');
    process.exitCode = 1;
    return;
  }
  const v = verdict(pod);
  console.log(`${pod.id}  ${pod.name ?? '-'}  (${pod.desiredStatus ?? '?'})`);
  console.log(
    `  vCPU ${num(pod.vcpuCount)} | RAM ${num(pod.memoryInGb)} ГБ | ` +
      `диск ${num(pod.containerDiskInGb)} ГБ | ${money(num(pod.costPerHr))}/час | ` +
      `GPU ${num(pod.gpuCount)} | машина ${pod.machineId ?? '?'}`
  );
  console.log(`  ${v.ok ? '✓' : '✗'} ${v.title}${v.problems.length ? ': ' + v.problems.join('; ') : ''}`);
  if (!v.ok) {
    console.error('Под слабее пола — рендер на нём не запускать. Создайте заново: node scripts/runpod-pod.mjs create');
    process.exitCode = 2;
  }
  return v;
}

async function main() {
  const [cmd = 'spec', arg, ...rest] = process.argv.slice(2);

  if (cmd === 'spec') return cmdSpec();
  if (cmd === 'plan') return cmdPlan();
  if (cmd === 'create') return cmdCreate(rest);
  if (cmd === 'ssh') return cmdSsh(arg);

  if (cmd === 'list' || cmd === 'check') {
    const data = await gql(PODS_QUERY);
    const pods = data?.myself?.pods ?? [];
    if (cmd === 'list') {
      printPods(pods);
      return;
    }
    await cmdCheck(arg);
    return;
  }

  console.error('Команды: spec | plan | create [--name=..] [--instance=cpu3c-32-64] [--disk=80] [--force] | list | check <pod-id> | ssh <pod-id>');
  process.exitCode = 1;
}

main().catch((e) => {
  console.error(`Ошибка: ${e.message}`);
  process.exitCode = 1;
});
