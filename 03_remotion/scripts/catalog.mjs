/**
 * Каталог форматов для ниши «саморазвитие + ИИ»: 10 основных (готовые композиции)
 * и 20 дополнительных компонентов из 04_references (адаптируются под 9:16).
 * Данные отдельно от меню, чтобы их использовали и `choose.mjs`, и сборочная
 * сетка превью `pick_sheet.mjs`.
 */

export const DEMO_WORDS = [
  { text: "Привет", start: 0.2, end: 0.7 },
  { text: "это", start: 0.72, end: 0.9 },
  { text: "режим", start: 0.92, end: 1.3 },
  { text: "говорящей", start: 1.35, end: 1.9 },
  { text: "головы", start: 1.92, end: 2.3 },
  { text: "с", start: 2.32, end: 2.4 },
  { text: "караоке", start: 2.42, end: 2.9 },
  { text: "субтитрами", start: 2.92, end: 3.5 },
];

export const NICHE_THEME = {
  bg: "#0B0B0F",
  fg: "#FFFFFF",
  accent: "#FFD23F",
  accentText: "#0B0B0F",
  font: "Montserrat",
  uppercase: true,
};

export const demoReels = (props) => {
  const { template = "Ranking", ...rest } = props;
  return { template, props: { ...rest, music: { src: "music.m4a", volume: 0.3 } } };
};

export const kinetic = (scenes) => ({
  theme: NICHE_THEME,
  handle: "@selfdev.ai",
  footer: "Сохрани, чтобы не потерять",
  highlightStyle: "box",
  sfx: true,
  sfxVolume: 0.6,
  scenes,
});

/** 10 основных форматов под саморазвитие и ИИ. */
export const MAIN = [
  {
    n: 1,
    id: "pip",
    title: "Picture-in-Picture",
    mode: "talking",
    composition: "TalkingHeadShort",
    how: "ведущий в окошке + интерфейс нейросети на фоне",
    why: "обзор ИИ-инструмента, разбор промпта, «смотри, что она умеет»",
    upgrade: "picture-in-picture.tsx — оверлей поверх любого режима",
    starter: () => ({
      source: "demo/clip.mp4",
      segments: [],
      broll: [{ src: "demo/photo-1.jpg", at: 1.2, duration: 3.2, pip: true, focus: "center" }],
      words: DEMO_WORDS,
      captionTheme: "karaoke",
      primaryColor: "#FFFFFF",
      secondaryColor: "#FFE01B",
      fontSize: 84,
      hook: "СМОТРИ, ЧТО УМЕЕТ",
      title: "Обзор ИИ-инструмента",
      music: { src: "music.m4a", volume: 0.3 },
      duckTo: 0.1,
    }),
  },
  {
    n: 2,
    id: "split",
    title: "Split Screen (верх/низ)",
    mode: "reels",
    composition: "BeforeAfter",
    how: "BeforeAfter, mode: \"split\" — уже верх/низ, не лево/право",
    why: "«руками / с ИИ», «было / стало» — сильнейший первый кадр",
    upgrade: "split-screen.tsx — если нужны подписи в каждой половине",
    starter: () =>
      demoReels({
        template: "BeforeAfter",
        before: { src: "demo/clip.mp4", start: 0, label: "ВРУЧНУЮ" },
        after: { src: "footage.mp4", start: 3, label: "С ИИ" },
        mode: "split",
        duration: 5.5,
        hook: { lines: ["Одна задача —", "два результата"], duration: 1.8 },
        cta: { lines: ["Сохрани, чтобы попробовать"], button: "Повторить", duration: 1.8 },
      }),
  },
  {
    n: 3,
    id: "terminal",
    title: "Typewriter / Terminal",
    mode: "reels",
    composition: "NotesList",
    how: "NotesList — текст печатается сам, строка за строкой",
    why: "промпты, команды, короткие тезисы в техно-стиле",
    upgrade: "typewriter-subtitle.tsx / logo-typewriter.tsx — консоль с курсором",
    starter: () =>
      demoReels({
        template: "NotesList",
        title: "ПРОМПТ ДЛЯ МОНТАЖА",
        date: "Сегодня, 9:41",
        items: [
          { text: "Собери шортс из этого футажа" },
          { text: "Субтитры крупно, в нижней зоне" },
          { text: "Ритм под бит, без пустых кадров" },
          { text: "Хук в первые 2 секунды", check: true, highlight: true },
        ],
        cps: 26,
        background: { src: "demo/clip.mp4", start: 0 },
        hold: 1.2,
        clips: [
          { src: "demo/clip.mp4", start: 0.5, duration: 1.6 },
          { src: "demo/clip.mp4", start: 2, duration: 2.4, transition: "zoom" },
        ],
        cta: { lines: ["Проверь на своём видео"], button: "Повторить", duration: 2.2 },
      }),
  },
  {
    n: 4,
    id: "counter",
    title: "Number Counter",
    mode: "kinetic",
    composition: "KineticShort",
    how: "KineticShort, сцены type: \"stat\" — цифра набегает сама",
    why: "«1% в день = ×37 за год», «экономия 15 часов в неделю»",
    upgrade: "stat-counter.tsx — кастомный вид счётчика",
    starter: () =>
      kinetic([
        { type: "hook", big: "15", text: "часов в неделю съедает рутина", highlight: "рутина" },
        { type: "stat", value: "37", suffix: "×", label: "даёт 1% роста каждый день за год" },
        { type: "stat", value: "15", suffix: " ч", label: "освобождает один ИИ-агент" },
        { type: "end", text: "Посчитай свои цифры", sub: "Часть 2: с чего начать" },
      ]),
  },
  {
    n: 5,
    id: "charts",
    title: "Animated Charts",
    mode: "kinetic",
    composition: "KineticShort",
    how: "быстрый путь: серия stat-сцен (цифры как график)",
    why: "дофамин, рост навыка, скорость моделей ИИ",
    upgrade: "chart-animation.tsx / line-chart.tsx / area-chart.tsx / comparison-chart.tsx",
    starter: () =>
      kinetic([
        { type: "hook", text: "Что реально растёт от практики", highlight: "растёт" },
        { type: "stat", value: "2", suffix: "×", label: "скорость работы через месяц" },
        { type: "stat", value: "5", suffix: "×", label: "объём задач через полгода" },
        { type: "stat", value: "0", suffix: "", label: "магии — только повторение" },
        { type: "end", text: "График скучный. Результат — нет." },
      ]),
  },
  {
    n: 6,
    id: "chat",
    title: "Chat / Notification UI",
    mode: "reels",
    composition: "ChatStory",
    how: "ChatStory — переписка с ботом; NotificationStack — стопка пушей",
    why: "запрос → ответ, «цифровой шум», внутренний диалог",
    upgrade: "notification-pop.tsx — одиночный пуш как хук",
    starter: () =>
      demoReels({
        template: "ChatStory",
        contact: { name: "Нейросеть", status: "онлайн" },
        messages: [
          { from: "me", text: "Помоги собрать шортс про утренние привычки" },
          { from: "them", text: "Дай 3 факта и один спорный тезис" },
          { from: "me", text: "Спорный: вставать в 5 утра вредно" },
          { from: "them", text: "Готово. Хук и раскадровка ниже" },
        ],
        theme: "dark",
        bubbleColor: "#0A84FF",
        background: { src: "demo/clip.mp4", start: 0 },
        hold: 1.4,
        clips: [
          { src: "demo/clip.mp4", start: 1, duration: 2 },
          { src: "demo/clip.mp4", start: 3, duration: 2.4, transition: "whip" },
        ],
        cta: { lines: ["Сохрани промпт"], button: "Открыть", duration: 2 },
      }),
  },
  {
    n: 7,
    id: "quote",
    title: "Quote / Thesis Card",
    mode: "kinetic",
    composition: "KineticShort",
    how: "KineticShort, сцена type: \"quote\"",
    why: "одна сильная мысль на 2–3 секунды — на паузу и в сохранённые",
    upgrade: "quote-card.tsx — карточка с автором и цитатой",
    starter: () =>
      kinetic([
        { type: "hook", text: "Одна мысль, которая меняет день", highlight: "меняет день" },
        { type: "quote", text: "Дисциплина — это выбор между тем, что хочешь сейчас, и тем, что хочешь больше", author: "Правило 24 часов" },
        { type: "end", text: "Сохрани на утро" },
      ]),
  },
  {
    n: 8,
    id: "kinetic",
    title: "Kinetic Hook",
    mode: "kinetic",
    composition: "KineticShort",
    how: "KineticShort — крупные вылетающие слова, авторазмер под 2–3 строки",
    why: "первые 3 секунды: вопрос, боль, обещание",
    upgrade: "bounce-text.tsx / popping-text.tsx / glitch-text.tsx для отдельного акцента",
    starter: () =>
      kinetic([
        { type: "hook", big: "3", text: "привычки, которые убивают концентрацию", highlight: "убивают концентрацию" },
        { type: "item", rank: "01", title: "Телефон на столе", text: "Даже выключенный крадёт внимание." },
        { type: "item", rank: "02", title: "Пять вкладок сразу", text: "Мозг платит за каждое переключение." },
        { type: "end", text: "Убери одну — станет легче", sub: "Часть 2: утренний ритуал" },
      ]),
  },
  {
    n: 9,
    id: "steps",
    title: "Progress Bar / Steps",
    mode: "kinetic",
    composition: "KineticShort",
    how: "быстрый путь: item-сцены с rank 01/02/03 — видно структуру",
    why: "«шаг 1 из 3» удерживает: зритель знает, что будет дальше",
    upgrade: "progress-steps.tsx / progress-bars.tsx — полоска поверх любого режима",
    starter: () =>
      kinetic([
        { type: "hook", text: "Система, которая не требует силы воли", highlight: "не требует" },
        { type: "item", rank: "01", title: "Одна цель на неделю", text: "Не список из десяти." },
        { type: "item", rank: "02", title: "Действие на 15 минут", text: "Маленькое, но ежедневное." },
        { type: "item", rank: "03", title: "Отметка в календаре", text: "Цепочка важнее рывка." },
        { type: "end", text: "Шаг 1 — сегодня", sub: "Шаг 2: через неделю" },
      ]),
  },
  {
    n: 10,
    id: "lowerthird",
    title: "Lower Third / Badge",
    mode: "talking",
    composition: "TalkingHeadShort",
    how: "быстрый путь: плашка title в верхней полосе, субтитры не трогаем",
    why: "название сервиса, книги, термина — без перекрытия речи",
    upgrade: "lower-third.tsx — вылетающая плашка в углу",
    starter: () => ({
      source: "demo/clip.mp4",
      segments: [],
      broll: [],
      words: DEMO_WORDS,
      captionTheme: "beast",
      primaryColor: "#FFFFFF",
      secondaryColor: "#FFE01B",
      fontSize: 82,
      title: "Notion · второй мозг",
      hook: "ОДИН ИНСТРУМЕНТ",
      music: { src: "music.m4a", volume: 0.25 },
      duckTo: 0.1,
    }),
  },
];

/** Ещё 20 компонентов: берутся из 04_references и адаптируются под 9:16. */
export const EXTRA = [
  { n: 11, file: "ken-burns.tsx", what: "медленный зум по фото", use: "портреты, скриншоты, обложки" },
  { n: 12, file: "image-zoom-reveal.tsx", what: "зум-раскрытие кадра", use: "хук на 0-й секунде" },
  { n: 13, file: "whip-pan.tsx", what: "смазанный рывок", use: "склейка под бит" },
  { n: 14, file: "zoom-through.tsx", what: "пролёт вглубь", use: "переход между мыслями" },
  { n: 15, file: "slide-wipe.tsx", what: "шторка", use: "сравнение двух идей" },
  { n: 16, file: "cross-dissolve.tsx", what: "мягкое растворение", use: "смена настроения" },
  { n: 17, file: "glitch-text.tsx", what: "глитч", use: "ошибки, «сломанный» совет" },
  { n: 18, file: "text-highlight.tsx", what: "маркер по слову", use: "акцент в тезисе" },
  { n: 19, file: "title-split.tsx", what: "половинки заголовка", use: "обложка / первый кадр" },
  { n: 20, file: "chapter-title.tsx", what: "номер главы", use: "структура 3–5 частей" },
  { n: 21, file: "end-card.tsx", what: "финальная карточка", use: "CTA + подписка" },
  { n: 22, file: "subscribe-reminder.tsx", what: "напоминание о подписке", use: "последние 3 секунды" },
  { n: 23, file: "sound-wave.tsx", what: "звуковая волна", use: "подкаст, музыка, озвучка" },
  { n: 24, file: "card-flip.tsx", what: "переворот карточки", use: "миф → факт" },
  { n: 25, file: "noise-grain.tsx", what: "зерно", use: "убрать «пластиковость» фона" },
  { n: 26, file: "vignette-pulse.tsx", what: "пульсирующая виньетка", use: "драматичный акцент" },
  { n: 27, file: "camera-shake.tsx", what: "тряска камеры", use: "удар на цифре" },
  { n: 28, file: "gradient-shift.tsx", what: "живой градиент", use: "фон под текст" },
  { n: 29, file: "gallery-grid.tsx", what: "сетка фото", use: "дамп кадров, «до/после»" },
  { n: 30, file: "countdown-intro.tsx", what: "отсчёт 3-2-1", use: "интро перед стартом" },
];

export const RULES = [
  "Split Screen — только верх/низ (в BeforeAfter это mode: \"split\"). Никаких «лево/право».",
  "Графики, карточки и счётчики — в Safe Area: сверху ≥ 150 px, снизу ≥ 420 px, справа ≥ 140 px.",
  "Текст — внутри x 140…940, y 288…1248. Субтитры — до y 1500.",
];


/** Число и id основных форматов — для проверок и подписей в сетке. */
export const MAIN_IDS = MAIN.map((m) => ({ n: m.n, id: m.id, title: m.title }));
