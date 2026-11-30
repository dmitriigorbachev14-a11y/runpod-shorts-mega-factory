# Проекты и уборка в фабрике

## Структура

Один ролик — одна папка в `projects/`. Внутри неё всё про этот ролик, а корневые
`01_input/`, `02_work/`, `05_output/` — junction-ссылки на папки **активного**
проекта (на Linux/macOS — symlink). Все скрипты (`03_remotion/scripts/*`, `DIRS`
в `lib.mjs`), Studio и `render_runpod.sh` работают как раньше и всегда видят
только текущий ролик. Переключение мгновенное — файлы не копируются.

```
projects/
  index.json                  список проектов и активный
  2026-11-25-fri/
    project.json              название, статус, даты
    01_input/                 исходники ролика
    02_work/                  manifest, sheets, words, планы, jumpcut, превью
    05_output/                финалы shorts-*.mp4, обложки, YouTube-комплект
  2026-11-24-arena/           старый архив: final/ plan/ source/
  ...
04_references/demo/           примеры фабрики: input/ и outputs/DEMO-*.mp4
```

Одновременно активен один проект. Завершил — проект уже лежит в `projects/`
целиком, переносить ничего не нужно.

## Команды

```powershell
# список, активный со звёздочкой
powershell -NoProfile -File tools\project.ps1 list

# какой проект сейчас в работе / проверить ссылки
powershell -NoProfile -File tools\project.ps1 current
powershell -NoProfile -File tools\project.ps1 status

# новый ролик: создаёт projects\<дата>-<slug> и активирует
powershell -NoProfile -File tools\project.ps1 new -Name "fri-2"

# вернуться к прошлому проекту
powershell -NoProfile -File tools\project.ps1 use 2026-11-25-fri

# пометить завершённым (файлы остаются в папке проекта)
powershell -NoProfile -File tools\project.ps1 done -Slug 2026-11-25-fri

# превратить текущие рабочие папки в проект (если они ещё обычные папки)
powershell -NoProfile -File tools\project.ps1 adopt -Name "fri"
```

Правила:

- slug латиницей: из `-Name` транслитерируется сам, можно задать `-Slug`.
- папка проекта называется `<ГГГГ-ММ-ДД>-<slug>`; дату можно задать вручную
  (`-Slug 2026-11-25-fri`).
- **не удаляйте папку активного проекта**: сначала переключитесь на другой,
  потом удаляйте.
- `projects/` в git не попадает, кроме `project.json`.

## Уборка

Ежедневно в 04:00 задача Windows `ShortsFactoryCleanup` чистит **активный**
проект: файлы старше 3 дней в `01_input/`, `02_work/`, `05_output/` и кэш
`03_remotion/public/assets`. Неактивные проекты в `projects/` не трогаются —
на них нет ссылок.

Вручную:

```powershell
powershell -NoProfile -File tools\cleanup.ps1                # старше 3 дней
powershell -NoProfile -File tools\cleanup.ps1 -AgeDays 7     # мягче
powershell -NoProfile -File tools\cleanup.ps1 -WhatIf        # только показать
```

Что защищено всегда: `DEMO-*`, финалы `shorts-*`, комплекты `youtube-pack-*`,
файлы `.gitkeep`/`.keep` и всё, что лежит в каталоге с файлом `.keep`.

Лог уборки: `tools/cleanup.log`.

## Старый способ архивации

`tools\archive-project.ps1` оставлен для проектов старого формата
(`final/ plan/ source/` внутри `projects/<дата>-<имя>/`). В новом режиме он
откажется работать и подскажет `project.ps1 done` — файлы уже на месте.

## Отправка на RunPod

Если пакуете проект в `tar` на Windows, добавляйте `-h` (follow links) или
пакуйте прямо из `projects\<slug>\`:

```bash
tar -h -czf 02_work/factory-pack.tgz 01_input 02_work 03_remotion/src 03_remotion/scripts
```

Без `-h` в архив попадёт junction-ссылка на Windows-путь, и на поде она будет битой.

## Новый проект — короткий сценарий

1. `powershell -NoProfile -File tools\project.ps1 new -Name "<название>"`
2. Положить исходники в `01_input/`, работать как обычно (`prepare`, `render`).
3. Готово — `... done -Slug <slug>`, затем `... new -Name "<следующий>"`.