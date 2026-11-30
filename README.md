# Мега-фабрика вертикальных видео

Один Remotion-проект, который собирает ролики **1080×1920, 30 fps, до 60 секунд** для YouTube Shorts, Instagram Reels и VK Клипов — локально или на RunPod.

```
./setup_runpod.sh                                          # один раз: окружение, зависимости, браузер, скиллы
powershell -NoProfile -File tools\project.ps1 new -Name "fri-2"   # новый ролик -> projects\<дата>-fri-2
cd 03_remotion && npm run menu        # картинка: 10 превью форматов
cd 03_remotion && npm run choose      # меню и выбор формата
cd 03_remotion && npm run dev         # превью в Studio
./render_runpod.sh ReelsFactory       # финал в 05_output/ активного проекта
```

| Режим | Композиция | Входные данные |
|-------|-----------|----------------|
| A. 15 шаблонов + умное кадрирование | `ReelsFactory` | `02_work/reel_plan.json` |
| B. Кинетическая типографика | `KineticShort` | `02_work/short.json` |
| C. Говорящая голова + B-roll + субтитры | `TalkingHeadShort` | `02_work/talking_plan.json` |

Подробный сценарий работы, фразы для запуска режимов и разбор ошибок — в **[WORKFLOW.md](WORKFLOW.md)**.
Проекты, папки и уборка — в **[PROJECTS.md](PROJECTS.md)**: один ролик = одна папка в `projects/`,
корневые `01_input/02_work/05_output` — ссылки на активный проект.
Идеи и бэклог развития — в **[IDEAS.md](IDEAS.md)**.
Индекс 81 готового компонента для адаптации — в **[04_references/TEMPLATES_INDEX.md](04_references/TEMPLATES_INDEX.md)**.
Про инцидент с вредоносным файлом в клоне тем субтитров — **[04_references/SECURITY_WARNING.md](04_references/SECURITY_WARNING.md)**.

## Что внутри

- `03_remotion/src/lib/safe.ts` — единые константы кадра и Safe Area (текст: `x 140…940`, `y 288…1248`; снизу ≥ 420 px).
- `03_remotion/src/menu/TemplatePicker.tsx` — лист выбора формата: 10 превью, номер и «зачем» одним кадром.
- `03_remotion/scripts/catalog.mjs` — каталог 10 основных форматов + 20 компонентов для адаптации; `choose.mjs` — меню, `pick_sheet.mjs` — сборка превью.
- `03_remotion/src/reels/` — kit + 15 шаблонов + `ReelsFactory`.
- `03_remotion/src/kinetic/` — `Short`, авторазмер шрифта, SFX, проверочные листы `Sheet` / `Cuts`.
- `03_remotion/src/talking/` — `TalkingHeadShort`: нарезка пауз, B-roll, ducking.
- `03_remotion/src/captions/` — темы `beast`, `karaoke`, `pop`, `kinetic-01`.
- `03_remotion/scripts/` — `manifest`, `contact_sheets`, `beats`, `jumpcut`, `reframe`, `prepare`, `render`, `words.py`.
- Шрифты — только с кириллицей: Montserrat Black, Roboto Black, Caveat Bold (через `@remotion/google-fonts`).

## Требования

Node 20+, ffmpeg/ffprobe 6+, Python 3.10+ (для транскрибации через Groq).

## Под для рендера

Рендер только на **CPU Pod, Secure, cpu3c, 32 vCPU, ~64 ГБ RAM, 80 ГБ диска, ~$0.45–0.60/час**
(GPU не нужен: headless Chrome его не использует). «Чуть мощнее» — до 48 vCPU / 96 ГБ, ≤ $0.90/час.
Слабее пола — не брать: `node scripts/runpod-pod.mjs check <pod-id>` (exit 2 = не годен).
Детали и замеры — **[RUNPOD_RENDER_CONFIG.md](RUNPOD_RENDER_CONFIG.md)**.
