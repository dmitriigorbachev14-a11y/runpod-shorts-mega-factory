# RUNPOD RENDER CONFIG — ОБЯЗАТЕЛЬНО К ЧТЕНИЮ

**Никогда не рендерить локально.** Ноутбук (4 ядра / 15.8 ГБ) не тянет. Всегда RunPod.

## Какой под брать

| Параметр | Значение |
|---|---|
| Тип | **CPU Pod** (GPU не нужен) |
| Cloud | **Secure** |
| CPU flavor | **cpu3c** (Compute-Optimized) |
| vCPU | **32** |
| RAM | **~64 ГБ** |
| Container disk | **80 ГБ**, Volume **0** |
| Порты | `22/tcp`, SSH включён |
| Цена | **~$0.96/час** (cpu3c-32-64, Secure) |
| Рендер | Remotion (`angle`, иначе `swangle`), `--concurrency` ≤ 16; шортс 46 c ≈ 2 мин |

GPU здесь не помогает: `chrome-headless-shell` не поднимает GL ни при каких флагах
(проверено на GPU-подах: 0 % утилизации, всё уходит в софтверный растеризатор).
Поэтому CPU-под 32 vCPU делает ту же работу за ~$0.50/час, а GPU-под — за $2.09/час.

## «Чуть мощнее» можно, «слабее» — нельзя

| Зона | Границы | Решение |
|---|---|---|
| Цель | 32 vCPU, 64 ГБ, 80 ГБ, $0.45–0.60/час | брать |
| Чуть мощнее | до 48 vCPU / 96 ГБ / 120 ГБ, ≤ $1.00/час | можно (и `cpu5c` вместо `cpu3c`) |
| Пол | ≥ 32 vCPU, ≥ 64 ГБ RAM, ≥ 80 ГБ диска, ≤ $1.20/час | ниже пола не брать |
| GPU без нужды | любой GPU-под дороже $1.20/час | не брать |

Решение принимает не глаз, а скрипт:

```bash
node scripts/runpod-pod.mjs spec           # таблица требований
node scripts/runpod-pod.mjs list           # все поды + вердикт
node scripts/runpod-pod.mjs check <pod-id> # 0 — годен, 2 — слабее пола
node scripts/runpod-pod.mjs plan           # что нажимать при создании
```

`check` читает реальные `vcpuCount`, `memoryInGb`, `containerDiskInGb`, `costPerHr`,
`gpuCount` из RunPod GraphQL — то есть проверяет факт, а не намерение.

## Создание пода — СКРИПТОМ

```bash
node scripts/runpod-pod.mjs create                      # cpu3c-32-64, диск 80 ГБ, SECURE, порт 22 + SSH
node scripts/runpod-pod.mjs create --instance=cpu3c-48-96 --name=my-render
node scripts/runpod-pod.mjs ssh <pod-id>                # адрес пода + готовая команда заливки
node scripts/runpod-pod.mjs check <pod-id>              # 0 — годен, 2 — слабее пола
```

`create` сам вызывает GraphQL-мутацию `deployCpuPod` (единственная, которая создаёт
CPU-под; `podFindAndDeployOnDemand` требует `gpuTypeId` и для CPU не работает),
ждёт SSH, проверяет под по полу и печатает `RUNPOD_HOST` / `RUNPOD_PORT` для
`push_to_runpod.sh`. Если годный под уже запущен — второй не создаёт, просто печатает
его адрес (`--force` — создать всё равно). GPU-поды скрипт не создаёт в принципе.

Реальная цена cpu3c-32-64 в Secure — **$0.96/час** (замер 2026-11-30), это в пределах
пола (≤ $1.20). `instance` = `<flavor>-<vCPU>-<RAM ГБ>`.

Консоль (https://www.runpod.io/console/deploy, вкладка CPU Pod → Secure →
Compute-Optimized → 32 vCPU / 64 ГБ / 80 ГБ / порт 22 + SSH) — только запасной путь,
если скрипт не сработал.

## Параметры рендера

```bash
REMOTION_CONCURRENCY=12    # на 32 vCPU; render.mjs всё равно режет до 16
REMOTION_GL=angle          # нет GPU/драйвера — render.mjs сам повторит swangle
REMOTION_VIDEO_CACHE_MB=4096
REMOTION_FRAME_TIMEOUT_MS=600000
```

## Что НЕ работает (не повторять)

- `--concurrency` выше числа ядер квоты → `Error: concurrency is set higher than the amount of CPU cores available`.
  На 32 vCPU держим ≤ 16.
- Два рендера одновременно → делят ядра, оба ползут. Всегда один процесс.
- `pkill -f 'remotion render'` в ssh-строке убивает собственную сессию — использовать `pkill -f 'remotion [r]ender'`.
- ssh-сессии на поде рвутся — setup/render запускать через `setsid` + лог-файл, не держать в открытой сессии.
- Без `runpodctl pod delete` под продолжает тарифицироваться.

## Управление

```bash
runpodctl pod list            # список
node scripts/runpod-pod.mjs list
runpodctl pod stop <pod_id>   # остановить (деньги перестают течь)
runpodctl pod remove <pod_id> # удалить совсем
```

## Заливка проекта и рендер

```bash
# 1. адрес и ключ
runpodctl pod get <id>          # ssh.ip, ssh.port, ssh.key.path, vcpuCount, costPerHr

# 2. паковка и окружение
tar -czf 02_work/factory-pack.tgz --exclude=node_modules --exclude=05_output .
scp -P <port> -i <key> 02_work/factory-pack.tgz root@<ip>:/root/
ssh -p <port> -i <key> root@<ip> "mkdir -p /root/factory && tar -xzf /root/factory-pack.tgz -C /root/factory && \
  cd /root/factory/03_remotion && npm ci --no-audit --no-fund && npx remotion browser ensure"

# 3. рендер + забор
ssh -p <port> -i <key> root@<ip> "cd /root/factory/03_remotion && \
  REMOTION_CONCURRENCY=12 node scripts/render.mjs TalkingHeadShort --out=talking-final"
scp -P <port> -i <key> root@<ip>:/root/factory/05_output/talking-final.mp4 05_output/
runpodctl pod delete <id>
```

Ключ `runpodctl` на Windows должен быть закрыт от других пользователей, иначе ssh его игнорирует:

```powershell
icacls "$env:USERPROFILE\.runpod\ssh\runpodctl-ssh-key" /inheritance:r /grant:r "$($env:USERNAME):(R)"
```
