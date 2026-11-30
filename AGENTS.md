# Правила работы в этой фабрике

Remotion-проект вертикальных видео 9:16 (`1080×1920`, 30 fps, до 60 c) для Shorts / Reels / VK.
Три режима: `ReelsFactory` (15 шаблонов), `KineticShort` (типографика), `TalkingHeadShort` (говорящая голова).
Подробный сценарий — `WORKFLOW.md`.

## Первый шаг любой задачи: спросить формат

Не начинать писать план, пока пользователь не выбрал формат.

1. Показать превью-лист `02_work/preview/templates-menu.jpg`. Если файла нет — `cd 03_remotion && npm run menu`.
2. Задать вопрос: «Какой формат? 1–10 — готовые композиции, 11–30 — компоненты для адаптации».
   Перечислить десять основных: 1 PIP, 2 Split (верх/низ), 3 Typewriter/Terminal, 4 Number Counter,
   5 Animated Charts, 6 Chat/Notification, 7 Quote/Thesis, 8 Kinetic Hook, 9 Progress/Steps, 10 Lower Third.
3. После ответа — `cd 03_remotion && npm run choose -- <номер|id>`, затем править скелет плана и `02_work/brief.json`.

## Жёсткие правила кадра

- **Split Screen — только верх/низ**, никогда лево/право. В `BeforeAfter` это `mode: "split"`.
- **Графики, карточки, счётчики — только в Safe Area**: сверху ≥ 150 px, снизу ≥ 420 px, справа ≥ 140 px.
  В коде — `SAFE_BOX` из `03_remotion/src/lib/safe.ts` (`x 140…940`, `y 288…1248`). Субтитры — `CAPTION_BOX` (до `y 1500`).
- Шрифты только с кириллицей: `Montserrat`, `Roboto`, `Caveat` через `@remotion/google-fonts`. Никаких `Anton`, `Poppins`, `Outfit`.

## Команды

```bash
cd 03_remotion
npm run menu                     # превью 10 форматов → 02_work/preview/templates-menu.jpg
npm run choose                   # меню форматов; -- <номер> создаёт скелет плана
npm run dev                      # Studio
npm run prepare -- --mode=reels  # валидация плана + копирование медиа в public/
npm run render:local -- ReelsFactory --out=name   # локально, чанками, с продолжением
npm run render -- ReelsFactory --out=name         # старый путь: один процесс целиком
npm run words -- 02_work/jumpcut.mp4              # расшифровка (Groq, при сбое локально)
npm run words -- 02_work/jumpcut.mp4 --engine local
```

`render:local` — основной путь: режет рендер на куски по 900 кадров, готовые куски не
пересчитывает, состояние в `02_work/render/local/<out>/state.json`. Закрыл окно —
запустил ту же команду, продолжит с места обрыва.

На RunPod то же через `./render_runpod.sh <Composition>`.

## Рендер: локально по умолчанию, RunPod — опция

Машина: Celeron N5095, 4 потока, 16 ГБ. Замеры на этом ноуте (1080×1920, 30 fps,
concurrency 3, TalkingHeadShort): **2,5–3,6 кадра/с**.

| Длина | Кадров | Локально |
|---|---|---|
| 15 с | 450 | 3–4 мин |
| 30 с | 900 | 6–8 мин |
| 60 с (максимум Shorts) | 1800 | 11–14 мин |

Правила:
- по умолчанию `npm run render:local`; `npm run render` — только если нужен один файл целиком;
- `--chunk=600` — если хочется сохраняться чаще; `--concurrency=2` — если работать
  параллельно (иначе ноут становится непригодным);
- `--limit-min=90` — страховка: рендер сам остановится, прогресс сохранится;
- `--frames=0-299` — проба на 10 секунд перед полным рендером, всегда сначала она;
- финальный энкод внутри скрипта: H.264, `yuv420p`, `+faststart`. Менять руками не нужно.

RunPod остаётся для срочных заказов и пачек роликов — но **не по умолчанию**. Если деньги
на поде заканчиваются, рендер целиком делается локально, просто дольше.

## Проверка кадра — обязательна

После рендера не писать «готово», пока не посмотрел кадр:

1. `ffmpeg -ss 3 -i 05_output/<out>.mp4 -frames:v 1 02_work/preview/check.png`;
2. проверить его через **`zai-vision`** (`analyze_image`), передавая **путь к файлу**
   (вставлять картинку в чат нельзя — клиент отправит её в модель, минуя MCP);
3. смотреть: текст внутри `SAFE_BOX`, субтитры не ниже 1500 px, кириллица не «квадратами»,
   нет пустых плашек вместо медиа, split только верх/низ.

Минимум три кадра: хук, плотная карточка с текстом, самый длинный субтитр.

## Расшифровка: Groq или локально

`npm run words -- 02_work/jumpcut.mp4` — Groq (быстро, лучше с именами).
`--engine local` — faster-whisper `small` на CPU (без сети и лимитов, ~0,7× реального
времени). При `--engine auto` сбой Groq автоматически уводит в локальную модель.
Подсказка `--prompt "ChatGPT, Gemini, Claude"` критична: без неё `small` пишет «Charge 5»
вместо ChatGPT. Модель уже скачана в `~/.cache/huggingface`.

## Под RunPod

Рендер только на поде **не слабее**: CPU Pod, Secure, cpu3c, 32 vCPU, ~64 ГБ RAM, 80 ГБ диска,
~$0.45–0.60/час. GPU не нужен — headless Chrome его не использует (0 % утилизации на GPU-подах).
«Чуть мощнее» можно (до 48 vCPU / 96 ГБ / 120 ГБ, ≤ $0.90/час), слабее пола — нельзя.

Перед работой проверьте под: `node scripts/runpod-pod.mjs check <pod-id>` (exit 2 — не годен;
`list` — вердикт по всем подам, `plan` — что нажимать при создании). Детали — `RUNPOD_RENDER_CONFIG.md`.

## Инструменты агента

MCP-серверы и роли моделей задаются **глобально** (`~/.config/opencode/opencode.json`) и
одинаково работают в этой папке и в `runpod-youtube-factory`:

- `zai-vision` — смотреть кадры/ролик, OCR, сверять макет и рендер (путь к файлу, не вставка);
- `zread` — проверить API Remotion/React в исходниках, а не по памяти;
- `web-search-prime` + `web-reader` — свежие доки и статьи;
- `browse` — реальный браузер с логинами (когда надо нажать, а не прочитать).

Рутина (логи рендера, переименования, мелкие правки) — субагент `routine` на GLM-5.3-Flash,
не основной моделью. Шпаргалка по формулировкам: `../runpod-youtube-factory/docs/mcp-cheatsheet.md`.

## Чего не делать

- Не восстанавливать `04_references/remotion-captions-themes/src/index.ts` — это был вредоносный файл (см. `04_references/SECURITY_WARNING.md`).
- Не рисовать эффект с нуля, если он есть в `04_references/TEMPLATES_INDEX.md`.
- Не выводить текст за `SAFE_BOX` и не делать split-скрин «лево/право».

## Проекты и уборка (см. PROJECTS.md)

- Один ролик = одна папка `projects/<ГГГГ-ММ-ДД>-<slug>/`; корневые `01_input/02_work/05_output`
  — ссылки на активный проект.
- Новый ролик: `powershell -NoProfile -File tools\project.ps1 new -Name "<название>"`.
  Переключиться: `... use <slug>`, список: `... list`, состояние: `... status`.
- Завершил — `... done -Slug <slug>`; файлы уже в папке проекта, переносить не нужно.
- Ежедневно в 04:00 задача Windows `ShortsFactoryCleanup` чистит **активный** проект от файлов
  старше 3 дней (`tools\cleanup.ps1`; `DEMO-*`, финалы `shorts-*`, `youtube-pack-*`,
  `.keep` защищены). Неактивные проекты не трогаются.
- Финалы именуй `shorts-<slug>-v<N>.mp4` — уборка их не удаляет.
- `tools\archive-project.ps1` — только для старых проектов формата `final/plan/source`.
