#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Установка фабрики на чистый RunPod / Ubuntu-подобный сервер.
#
#   chmod +x setup_runpod.sh
#   ./setup_runpod.sh
#
# Ставит: ffmpeg, системные библиотеки Chromium, Node-зависимости Remotion,
# Python-venv с openai (Groq Whisper) и video-use, скачивает Chrome Headless Shell.
# Повторный запуск безопасен: всё проверяется на существование.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

say() { printf '\n\033[1;36m▶ %s\033[0m\n' "$*"; }
ok() { printf '\033[1;32m  ✓ %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m  ! %s\033[0m\n' "$*"; }
die() { printf '\033[1;31m  ✗ %s\033[0m\n' "$*" >&2; exit 1; }

# ── 1. Системные зависимости ────────────────────────────────────────────────
if command -v apt-get >/dev/null 2>&1; then
  say "Системные пакеты (ffmpeg, ffprobe, шрифты, библиотеки Chromium)"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq --no-install-recommends \
    ffmpeg ca-certificates curl git unzip \
    fonts-dejavu-core fonts-liberation fonts-noto-core fonts-noto-color-emoji \
    > /dev/null
  # Библиотеки Chromium ставим по одной: имена пакетов зависят от версии Ubuntu
  # (в 24.04 libasound2 переименован в libasound2t64), и один промах не должен
  # валить всю установку.
  CHROME_LIBS="libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libpango-1.0-0 libcairo2
    libatspi2.0-0 libx11-xcb1 libxcb-dri3-0 libasound2t64 libasound2"
  MISSING=""
  for lib in $CHROME_LIBS; do
    apt-get install -y -qq --no-install-recommends "$lib" > /dev/null 2>&1 || MISSING="$MISSING $lib"
  done
  [ -z "$MISSING" ] || warn "не нашлись пакеты:$MISSING (обычно это нормально — нужен один вариант из пары)"
  ok "системные пакеты на месте"
else
  warn "apt-get не найден — проверьте ffmpeg/ffprobe вручную"
fi

command -v ffmpeg  >/dev/null 2>&1 || die "Нет ffmpeg"
command -v ffprobe >/dev/null 2>&1 || die "Нет ffprobe"

# ── 1b. Node.js 22 LTS ──────────────────────────────────────────────────────
# Remotion 4.0 собирает проект через Rspack, а он требует Node 22.12+ (или 20.19+).
# В базовых образах RunPod Node нет — ставим официальный tarball в /opt.
NODE_OK=0
if command -v node >/dev/null 2>&1; then
  if node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=12)||(a===20&&b>=19)?0:1)' 2>/dev/null; then
    NODE_OK=1
  fi
fi
if [ "$NODE_OK" = 1 ]; then
  ok "node $(node -v) уже подходит"
else
  say "Node.js 22 LTS"
  NODE_TARBALL="$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep -o 'node-v[0-9.]*-linux-x64.tar.xz' | head -1)"
  [ -n "$NODE_TARBALL" ] || die "не удалось узнать версию Node 22"
  curl -fsSL "https://nodejs.org/dist/latest-v22.x/$NODE_TARBALL" -o /tmp/node.tar.xz
  tar -xJf /tmp/node.tar.xz -C /opt
  NODE_DIR="/opt/${NODE_TARBALL%.tar.xz}"
  ln -sf "$NODE_DIR/bin/node" /usr/local/bin/node
  ln -sf "$NODE_DIR/bin/npm"  /usr/local/bin/npm
  ln -sf "$NODE_DIR/bin/npx"  /usr/local/bin/npx
  ok "node $(node -v), npm $(npm -v)"
fi

ok "ffmpeg $(ffmpeg -version | head -1 | awk '{print $3}')"

# ── 2. Конфиг окружения ─────────────────────────────────────────────────────
if [ ! -f .env ]; then
  cp .env.example .env
  warn "Создан .env — впишите OPENAI_API_KEY (Groq), иначе words.py не заработает"
else
  ok ".env уже есть"
fi

# ── 3. Node-зависимости Remotion ────────────────────────────────────────────
say "Зависимости Remotion (03_remotion)"
cd "$ROOT/03_remotion"
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi
ok "npm: $(node -p 'require("./package.json").dependencies.remotion')"

# ── 4. Chrome Headless Shell для рендера ────────────────────────────────────
say "Браузер для рендера"
if npx remotion browser ensure > /dev/null 2>&1; then
  ok "Chrome Headless Shell готов"
else
  warn "не удалось скачать автоматически — Remotion скачает при первом рендере"
fi

# ── 5. Python-окружение (транскрибация) ─────────────────────────────────────
say "Python-окружение (.venv)"
cd "$ROOT"
if [ ! -d .venv ]; then
  python3 -m venv .venv
fi
# shellcheck disable=SC1091
source .venv/bin/activate
python -m pip install --quiet --upgrade pip
python -m pip install --quiet -r requirements.txt
if [ -f tools/open-video-use/pyproject.toml ]; then
  python -m pip install --quiet -e tools/open-video-use
fi
ok "python $(python -V 2>&1 | awk '{print $2}'), openai $(python -c 'import openai; print(openai.__version__)')"

# ── 6. Скиллы для агента ────────────────────────────────────────────────────
say "Скиллы (Remotion + reels + shorts)"
npx --yes remotion skills add --yes > /dev/null 2>&1 || warn "remotion skills add не отработал"
npx --yes skills add du-nguyen-IT007/remotion-reels-skills > /dev/null 2>&1 || warn "reels-skills не установились"
npx --yes skills add social-media-skills/remotion-shorts-skill > /dev/null 2>&1 || warn "shorts-skill не установился"

# OpenCode ищет скиллы в <проект>/.opencode/skills — линкуем то, что положил skills CLI.
if [ -d "$ROOT/03_remotion/.agents/skills" ]; then
  mkdir -p "$ROOT/.opencode/skills"
  for d in "$ROOT/03_remotion/.agents/skills"/*/; do
    name="$(basename "$d")"
    [ -e "$ROOT/.opencode/skills/$name" ] || ln -s "$d" "$ROOT/.opencode/skills/$name"
  done
  ok "скиллы: $(ls -1 "$ROOT/.opencode/skills" | wc -l) шт. в .opencode/skills"
fi

# ── 7. Проверка кириллических шрифтов ───────────────────────────────────────
say "Шрифты"
FONT_OK=0
for f in /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf /usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf; do
  if [ -f "$f" ]; then FONT_OK=1; fi
done
if [ "$FONT_OK" = 1 ]; then
  ok "системные шрифты с кириллицей есть"
else
  warn "системных шрифтов не видно — Remotion всё равно тянет Montserrat/Roboto через @remotion/google-fonts"
fi

# ── 7. Самопроверка ─────────────────────────────────────────────────────────
say "Проверка сборки"
cd "$ROOT/03_remotion"
npx tsc --noEmit
ok "TypeScript без ошибок"
npx remotion compositions > /dev/null
ok "композиции регистрируются"

printf '\n\033[1;32mГотово. Дальше:\033[0m\n'
printf '  1) впишите ключ:            nano .env\n'
printf '  2) превью:                  cd 03_remotion && npm run dev\n'
printf '  3) рендер:                  ./render_runpod.sh <Composition>\n\n'
