#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Рендер одной композиции на RunPod.
#
#   ./render_runpod.sh ReelsFactory
#   ./render_runpod.sh KineticShort
#   ./render_runpod.sh TalkingHeadShort
#   ./render_runpod.sh Ranking --props=02_work/reel_plan.json --out=ranking-v1
#
# Флаги пробрасываются в 03_remotion/scripts/render.mjs:
#   --props=<file>  JSON с props
#   --out=<name>    имя файла без .mp4
#   --crf=<n>       CRF финала (по умолчанию 20)
#   --frames=<a-b>  диапазон кадров для черновика
#   --concurrency=<n>
#   --gl=<renderer> angle | swangle | egl | swiftshader
#   --no-prepare    не пересобирать план
#   --keep          оставить промежуточный файл
#
# Результат: 05_output/<name>.mp4 — 1080x1920, 30 fps, H.264 CRF 20, AAC 192k.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

COMP="${1:-}"
if [ -z "$COMP" ] || [ "${COMP#--}" != "$COMP" ]; then
  sed -n '2,22p' "$0"
  exit 1
fi
shift

[ -f .env ] && set -a && . ./.env && set +a

CPUS="$(nproc 2>/dev/null || echo 4)"
MEM_GB="$(awk '/MemTotal/ {printf "%d", $2/1024/1024}' /proc/meminfo 2>/dev/null || echo 8)"
if [ "$CPUS" -lt 32 ] || [ "$MEM_GB" -lt 60 ]; then
  printf '\033[1;33m! Под слабее нормы: %s vCPU / %s ГБ (норма — 32 vCPU / 64 ГБ).\n  Смотрите RUNPOD_RENDER_CONFIG.md: рендер пойдёт, но медленнее и дороже за кадр.\033[0m\n' \
    "$CPUS" "$MEM_GB"
fi
WANT=$(( CPUS * 3 / 4 ))
[ "$WANT" -gt 16 ] && WANT=16
[ "$WANT" -lt 1 ] && WANT=1
export REMOTION_CONCURRENCY="${REMOTION_CONCURRENCY:-$WANT}"

printf '\033[1;36m▶ %s\033[0m  cpus=%s concurrency=%s gl=%s\n' "$COMP" "$CPUS" "$REMOTION_CONCURRENCY" "${REMOTION_GL:-angle}"

cd "$ROOT/03_remotion"
node scripts/render.mjs "$COMP" "$@"
