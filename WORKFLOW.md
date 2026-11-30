# Фабрика вертикальных видео 9:16

Remotion-фабрика для YouTube Shorts, Reels и VK Клипов: **1080×1920, 30 fps, до 60 секунд**. Три режима в одном проекте.

| Режим | Композиция | Что делает |
|-------|-----------|------------|
| **A. Шаблоны** | `ReelsFactory` | 15 готовых форматов (рейтинг, UGC, «до/после», чат, опрос…) + умное кадрирование 16:9 → 9:16 по контакт-листу |
| **B. Кинетика** | `KineticShort` | текстовая типографика из `short.json`: хук, цифры, списки, цитаты; авторазмер шрифта, SFX |
| **C. Говорящая голова** | `TalkingHeadShort` | нарезка пауз, B-roll, караоке-субтитры (4 темы), ducking музыки |

## Структура

Один ролик — одна папка в `projects/`. Корневые `01_input/`, `02_work/`, `05_output/`
— junction-ссылки на папки **активного** проекта, поэтому скрипты и Studio всегда
видят только текущий ролик.

```
projects/<ГГГГ-ММ-ДД>-<slug>/
  01_input/            исходники: видео, музыка, фото
  02_work/             manifest, sheets, words.json, планы, jumpcut
  05_output/           финалы shorts-*.mp4, обложки, YouTube-комплект
  project.json         название, статус, даты
01_input/              -> активный проект
02_work/               -> активный проект
   sheets/             контакт-листы для «зрения» агента
   reframed/           готовые вертикальные нарезки
   preview/            стиллы для проверки
   render/             промежуточные файлы рендера
03_remotion/           Remotion-проект (все три режима)
   src/reels/          режим A: kit + 15 шаблонов + ReelsFactory
   src/kinetic/        режим B: Short, layout, Sheet
   src/talking/        режим C: TalkingHeadShort
   src/captions/       темы субтитров: beast, karaoke, pop, kinetic-01
   src/lib/safe.ts     кадр и Safe Area
   scripts/            manifest, contact_sheets, beats, jumpcut, reframe, prepare, words.py
04_references/         шаблоны и темы (TEMPLATES_INDEX.md — читать первым), demo/ — примеры
05_output/             -> активный проект
```

## Установка

**Локально (Windows/macOS):**
```bash
cd 03_remotion && npm install
python -m venv .venv && .venv\Scripts\pip install -r requirements.txt   # Windows
```

**RunPod (Ubuntu):**
```bash
chmod +x setup_runpod.sh render_runpod.sh
./setup_runpod.sh
```

Ключ Groq для транскрибации — в `.env` в корне:
```
OPENAI_API_KEY=gsk_...
OPENAI_BASE_URL=https://api.groq.com/openai/v1
WHISPER_MODEL=whisper-large-v3-turbo
```

### Скиллы агента

`setup_runpod.sh` ставит три набора:

| Набор | Что даёт |
|-------|----------|
| `remotion skills add` | официальные: best-practices, captions, render, studio, multimedia… |
| `du-nguyen-IT007/remotion-reels-skills` | `reels-templates` — те самые 15 шаблонов и скрипты чтения футажа |
| `social-media-skills/remotion-shorts-skill` | `remotion-shorts-skill` — кинетика, review sheet, обложка |

Физически они лежат в `03_remotion/.agents/skills`; для OpenCode продублированы ссылками в `.opencode/skills` (Windows — junction, Linux — symlink). Агенту достаточно сказать «используй reels-templates», чтобы он подхватил инструкции.

Готовые примеры после проверки лежат в `04_references/demo/outputs`: `DEMO-reels.mp4`, `DEMO-kinetic.mp4`, `DEMO-talking.mp4` (входные демо-файлы — в `04_references/demo/input`).

---

## Старт: выбор формата

Любая новая задача начинается с выбора формата — агент не угадывает его сам. Порядок:

**0. Правило для агента (первый ответ на новую задачу).** Сначала показать превью-лист `02_work/preview/templates-menu.jpg` (или выполнить `npm run menu`, если файла нет), затем задать вопрос: «Какой формат? 1–10 — готовые композиции, 11–30 — компоненты для адаптации» и перечислить десять названий. Писать план и трогать `02_work/*.json` до ответа нельзя — выбор формата меняет и режим (A/B/C), и структуру плана.

**1. Агент показывает меню** — картинку `02_work/preview/templates-menu.jpg` (10 превью одним листом) и спрашивает номер. Тот же список текстом:

```bash
cd 03_remotion
npm run choose          # 10 основных + 20 дополнительных компонентов
```

**2. Вы отвечаете номером** (`2`), id (`split`) или фразой («как второй, только про сон»). Для дополнительных компонентов — номер 11–30.

**3. Агент создаёт скелет:**

```bash
npm run choose -- 2            # план-скелет + brief.json
npm run choose -- 2 --brief    # только brief.json, план не трогать
npm run choose -- --json       # машинный список для агента
```

`npm run choose -- 2` пишет рабочий скелет в `02_work/reel_plan.json` (или `short.json` / `talking_plan.json` — смотря какой режим у формата) и `02_work/brief.json` с номером, композицией и апгрейд-путём. Скелет уже открывается в Studio на демо-медиа, поэтому формат видно до написания текста.

**4. Дальше обычно:** заменить тексты в плане → положить свои файлы в `01_input` → `npm run prepare -- --mode=<reels|kinetic|talking>` → `npm run dev`.

### 10 основных форматов

| # | Формат | Готовое | Когда |
|---|--------|---------|-------|
| 1 | Picture-in-Picture | `TalkingHeadShort` + оверлей | обзор ИИ-инструмента, разбор промпта |
| 2 | Split Screen (верх/низ) | `BeforeAfter`, `mode: "split"` | «руками / с ИИ», «было / стало» |
| 3 | Typewriter / Terminal | `NotesList` | промпты, команды, тезисы |
| 4 | Number Counter | `KineticShort`, `type: "stat"` | «1% в день = ×37 за год» |
| 5 | Animated Charts | `KineticShort` + `chart-animation.tsx` | рост навыка, скорость моделей |
| 6 | Chat / Notification | `ChatStory`, `NotificationStack` | переписка с ИИ, «цифровой шум» |
| 7 | Quote / Thesis | `KineticShort`, `type: "quote"` | одна мысль на 2–3 секунды |
| 8 | Kinetic Hook | `KineticShort` | первые 3 секунды |
| 9 | Progress / Steps | `KineticShort`, `type: "item"` | «шаг 1 из 3» |
| 10 | Lower Third | `TalkingHeadShort` + `lower-third.tsx` | название сервиса, книги, термина |

### Ещё 20 компонентов (номера 11–30)

Переходы и эффекты, которые добавляются оверлеем к любому режиму: `ken-burns`, `image-zoom-reveal`, `whip-pan`, `zoom-through`, `slide-wipe`, `cross-dissolve`, `glitch-text`, `text-highlight`, `title-split`, `chapter-title`, `end-card`, `subscribe-reminder`, `sound-wave`, `card-flip`, `noise-grain`, `vignette-pulse`, `camera-shake`, `gradient-shift`, `gallery-grid`, `countdown-intro`.

У них нет готовой композиции: `npm run choose -- 17` запишет в `02_work/brief.json`, какой файл читать из `04_references/remotion-templates/templates/`, и правила адаптации. Агент дальше делает компонент и вставляет его оверлеем.

### Как обновить картинку меню

```bash
cd 03_remotion
npm run menu                 # 10 превью → public/menu/ + общий лист
npm run menu -- --only=split  # одно превью
npm run menu -- --reuse       # только пересобрать общий лист
```

Превью собираются из демо-ассетов `public/demo/clip.mp4` и `public/footage.mp4`. Положите на их место свои файлы (или поправьте стартеры в `scripts/catalog.mjs`) и запустите `npm run menu` — карточки станут с вашим футажом.

### Два жёстких правила кадра

1. **Split Screen — только верх/низ.** Половина вертикального кадра по ширине (540 px) не вмещает ни заголовок, ни лицо.
2. **Графики, карточки, счётчики — только в Safe Area:** сверху ≥ 150 px, снизу ≥ 420 px, справа ≥ 140 px. В коде — `SAFE_BOX` из `src/lib/safe.ts`.

---

## Режим A — 15 шаблонов

### Запуск одной фразой

> «Режим A: собери рилс из папки 01_input, шаблон Ranking, про три ошибки в монтаже»

Агент делает по шагам и **ждёт вашего «ок» после каждого**:

1. **`node scripts/manifest.mjs`** → `02_work/manifest.json` (длительности, разрешение, звук).
2. Если исходник горизонтальный — **`node scripts/contact_sheets.mjs`** → `02_work/sheets/*_sheet.jpg`. Это сетка кадров с правилом третей и красной рамкой будущего кропа 9:16. Вы смотрите лист и говорите, куда кадрировать: слева / центр / справа, или «фокус на 0.35».
3. **`node scripts/reframe.mjs 01_input/shot.mp4 --x=0.35`** → вертикальная нарезка в `02_work/reframed/`.
4. Агент пишет `02_work/reel_plan.json`:
```json
{
  "template": "Ranking",
  "props": {
    "title": "ТОП-3 ОШИБКИ В МОНТАЖЕ",
    "items": [
      { "clip": { "src": "reframed/shot1.mp4", "duration": 2.4 }, "label": "Долгий хук", "rank": 3 }
    ],
    "brand": { "accent": "#FFD400", "font": "montserrat" }
  }
}
```
5. **`node scripts/prepare.mjs --mode=reels`** — проверяет план, копирует медиа в `public/`, считает длительность, ругается на >60 c.
6. **Ждёт вашего «ок»** на тексты и структуру.
7. Вы смотрите превью, потом рендер.

### 15 шаблонов

| Шаблон | Когда |
|--------|-------|
| `BeatCutAd` | монтаж под музыку: шоты, хук, CTA |
| `UgcCaptions` | говорящая голова UGC с субтитрами |
| `Listicle` | «3 причины», шаги, фичи |
| `BeforeAfter` | трансформация: wipe или split |
| `ProductSlideshow` | только фото товара, каталог |
| `Testimonial` | отзывы со звёздами |
| `CommentReply` | ответ на возражение, коммент как хук |
| `OfferPromo` | акция, промокод, дедлайн |
| `ChatStory` | переписка + распаковка |
| `NotesList` | заметки печатаются сами |
| `SearchHook` | поисковый запрос → ответ |
| `NotificationStack` | экран блокировки заполняется |
| `PolaroidDump` | полароид-дамп с подписями |
| `Ranking` | слепой рейтинг, пункты падают в список |
| `PollSticker` | опрос-стикер поверх футажа |

Каждый шаблон также доступен отдельной композицией (`Ranking`, `Listicle`, …) — удобно править в Studio.

---

## Режим B — кинетическая типографика

### Запуск одной фразой

> «Режим B: сделай кинетику про то, что 85% зрителей досматривают видео с субтитрами»

1. Агент пишет `02_work/short.json` — сценарий по типам `hook → item → stat → text → quote → end`.
2. **`node scripts/prepare.mjs --mode=kinetic`** — проверяет типы сцен, считает слова, ругается если >90 слов или первая сцена не `hook`.
3. **Ждёт «ок»** на текст: формулировки, акценты (`highlight`), финал.

Схема сцены:
```json
{ "type": "hook",  "big": "3", "text": "приёма, которые держат до конца", "highlight": "до конца" }
{ "type": "stat",  "value": "85", "suffix": "%", "label": "досматривают с субтитрами" }
{ "type": "item",  "rank": "01", "title": "Хук в первой секунде", "text": "Обещание результата." }
{ "type": "quote", "text": "…", "author": "…" }
{ "type": "end",   "text": "Сохрани, чтобы не забыть", "sub": "Часть 2: …" }
```

Шрифт подбирается автоматически под 2–3 строки внутри Safe Area; размер 60–160 px. SFX (`hit`, `whoosh`, `pop`, `tick`) лежат в `03_remotion/public/sfx`.

Проверочные листы: композиции `Sheet` (последний кадр каждой сцены) и `Cuts` (кадры вокруг склеек) — быстрый способ увидеть все сцены одним изображением.

---

## Режим C — говорящая голова

### Запуск одной фразой

> «Режим C: смонтируй talking head из 01_input/take.mp4, вырежи паузы, поставь b-roll из 01_input/broll, тема субтитров karaoke»

1. **`node scripts/jumpcut.mjs 01_input/take.mp4 --render`** → `02_work/cuts.json` + `02_work/jumpcut.mp4` (паузы вырезаны, таймлайн склеен).
2. **Транскрибация уже по склеенному файлу:**
```bash
.venv\Scripts\python 03_remotion/scripts/words.py 02_work/jumpcut.mp4 --language ru
```
→ `02_work/words.json` (пословные таймкоды Groq Whisper).
3. **Ждёт «ок»:** вы проверяете текст, правите опечатки в `words.json` (таймкоды не трогать).
4. Агент пишет `02_work/talking_plan.json`: `source`, `words`, `broll[]` (с какой секунды), `captionTheme`, `music`.
5. **`node scripts/prepare.mjs --mode=talking`** — проверяет наличие слов, длину, B-roll.
6. **Ждёт «ок»** на расстановку B-roll.

Темы субтитров: `beast` (толстый контур), `karaoke` (заливка по слогам), `pop` (пружинка), `kinetic-01` (слово-акцент сбоку рукописным). Высота блока субтитров — 1230–1500 px, ниже начинается зона интерфейса.

Музыка автоматически приглушается под речь (ducking до 0.12), плавно, с окном 6 кадров.

---

## Превью

```bash
cd 03_remotion
npm run dev
```

Studio открывается на `http://localhost:3000`. Композиции в трёх папках: `Factory`, `Reels-15`, `Kinetic-Review`. Планы берутся из `src/data/*.json` (их обновляет `prepare.mjs`).

Быстрый стилл без Studio:
```bash
npx remotion still KineticShort ../02_work/preview/kinetic.jpg --frame=60
npx remotion still ReelsFactory ../02_work/preview/reels.jpg --frame=100 --props=../02_work/reel_plan.json
```

---

## Рендер на RunPod

```bash
./render_runpod.sh ReelsFactory
./render_runpod.sh KineticShort
./render_runpod.sh TalkingHeadShort
./render_runpod.sh Ranking --props=02_work/reel_plan.json --out=ranking-v1
```

Без bash (Windows) — тот же код напрямую:

```powershell
cd 03_remotion
npm run render -- ReelsFactory --out=ranking-v1
```

Что происходит:
1. `prepare.mjs` обновляет план под нужный режим.
2. Remotion рендерит промежуточный H.264 CRF 16 с `--concurrency` ≈ 0.75 × `nproc` (но не больше 16) и `--gl=angle`. Если GPU/драйвера нет — автоматически повторяет на `swangle`.
3. FFmpeg упаковывает финал: **libx264 CRF 20, preset slow, yuv420p, AAC 192k, faststart** → `05_output/<name>.mp4`.
4. Печатает длительность, размер, разрешение; предупреждает, если >60 c.

### Под: CPU Pod 32 vCPU (не GPU)

Берём **CPU Pod, Secure, cpu3c, 32 vCPU, ~64 ГБ RAM, 80 ГБ контейнерного диска, ~$0.45–0.60/час**.
GPU не нужен: headless Chrome не поднимает GL (0 % утилизации на GPU-подах).
«Чуть мощнее» можно (до 48 vCPU / 96 ГБ / 120 ГБ, ≤ $0.90/час), слабее пола — нет.
Таблица, создание пода в консоли и объяснение «почему не скриптом» — [RUNPOD_RENDER_CONFIG.md](./RUNPOD_RENDER_CONFIG.md).

```bash
# 0. формат пода — в консоли https://www.runpod.io/console/deploy (CPU Pod → Secure →
#    Compute-Optimized → 32 vCPU / 64 ГБ / 80 ГБ / порт 22). Проверка после старта:
node scripts/runpod-pod.mjs check <id>   # 0 — годен, 2 — слабее пола

# 1. адрес и ключ
runpodctl pod get <id>          # ssh.ip, ssh.port, ssh.key.path

# 2. окружение + проект (setup сам ставит Node 22 LTS, ffmpeg, Chromium-библиотеки)
scp -P <port> -i <key> 02_work/factory-pack.tgz root@<ip>:/root/
ssh -p <port> -i <key> root@<ip> "mkdir -p /root/factory && tar -xzf /root/factory-pack.tgz -C /root/factory && \
  cd /root/factory/03_remotion && npm ci --no-audit --no-fund && npx remotion browser ensure"

# 3. рендер (render.mjs режет concurrency до 16 — на 32 vCPU это норма)
ssh -p <port> -i <key> root@<ip> "cd /root/factory/03_remotion && \
  REMOTION_CONCURRENCY=12 node scripts/render.mjs TalkingHeadShort --out=talking-final"

# 4. забрать и погасить под
scp -P <port> -i <key> root@<ip>:/root/factory/05_output/talking-final.mp4 05_output/
runpodctl pod delete <id>
```

На 46-секундный TalkingHeadShort уходит ~2 минуты рендера, весь цикл с нуля — ~10 минут.
Без `runpodctl pod delete` под продолжает тарифицироваться.

Ключ `runpodctl` на Windows должен быть закрыт от других пользователей, иначе ssh его игнорирует:
```powershell
icacls "$env:USERPROFILE\.runpod\ssh\runpodctl-ssh-key" /inheritance:r /grant:r "$($env:USERNAME):(R)"
```

Переменные окружения (в `.env` или в шелле):
```
REMOTION_CONCURRENCY=12     # на CPU-поде 32 vCPU; render.mjs всё равно режет до 16
REMOTION_GL=angle           # angle | swangle | egl | swiftshader
REMOTION_VIDEO_CACHE_MB=4096
REMOTION_FRAME_TIMEOUT_MS=600000
```

## Safe Area

Жёсткое правило для всех трёх режимов: текст и важные объекты — внутри

```
x: 140 … 940      (слева ≥ 140, справа ≥ 140)
y: 288 … 1248     (сверху ≥ 150, снизу ≥ 420)
```

Нижние 420 px — кнопки, подписи, прогресс-бар платформ. Верхние 288 — шапка и «Подписаться». Константы в `03_remotion/src/lib/safe.ts`; в Studio стилл можно проверить с `_guides: true` (композиции рисуют красную рамку).

Единственное исключение — субтитры режима C: для них есть `CAPTION_BOX` (1230…1500). Он ниже `SAFE_BOX`, но всё равно держит нижний отступ 420 px. Заголовки, списки и графика туда не заходят.

## Частые проблемы

| Симптом | Причина / решение |
|---------|-------------------|
| «квадратики» вместо кириллицы | шрифт без `cyrillic` subset. Использовать `Montserrat`/`Roboto` из `03_remotion/src/.../fonts` |
| текст обрезан снизу | вышел за `y 1248`. Уменьшить кегль или поднять блок |
| рендер падает на кадре | тяжёлое 4K-видео. Поднять `REMOTION_FRAME_TIMEOUT_MS`, уменьшить `concurrency` |
| `angle` не стартует | нет GPU — скрипт сам перейдёт на `swangle`, либо `REMOTION_GL=swangle` |
| words.json пустой | нет `OPENAI_API_KEY` или модель не `whisper-large-v3-turbo` |
| >60 c | `prepare.mjs` покажет сумму; сокращать сцены, а не темп |
| видео «дёргается» на склейке пауз | увеличить `--pad` в `jumpcut.mjs` (по умолчанию 0.05 c) |

## Безопасность

В клоне `04_references/remotion-captions-themes` был вредоносный `src/index.ts` (обфусцированный код, тянувший данные на `api.ethplorer.io`). Файл удалён, скопированы только темы и утилиты. Подробности — `04_references/SECURITY_WARNING.md`. Не восстанавливайте файл из истории git.
