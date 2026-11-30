import type { Scene, ShortProps } from "./types";

/** Reading speed for big on-screen text, characters per second (Netflix allows 17 to 20 for subtitles). */
const CPS = 17;
/** BBC subtitle guidance is about 0.33 seconds per word; big text with nothing else on screen reads a bit faster. */
const PER_WORD = 0.3;
/** Time for a scene's entry to settle. */
const ENTRY = 0.3;
/** Seconds between words in the word-by-word reveal. */
export const STAGGER = 0.06;

export const countWords = (s?: string | null) => (s ? s.trim().split(/\s+/).filter(Boolean).length : 0);
const read = (s?: string | null) => (s ? Math.max(s.length / CPS, countWords(s) * PER_WORD) : 0);

const need = (s: Scene, label: string, fields: (keyof Scene)[]) => {
  for (const f of fields) {
    if (s[f] == null || String(s[f]).trim() === "") throw new Error(`${label}: a "${s.type}" scene needs "${f}".`);
  }
};

/** Only plain numbers ("96.5", "1,200", "-3") count up; anything else is shown as written. */
export const statParts = (value: string | number) => {
  const str = String(value).trim();
  const plain = /^-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(str);
  const num = plain ? Number(str.replace(/,/g, "")) : NaN;
  const decimals = (str.split(".")[1] ?? "").length;
  return { str, num, decimals, commas: str.includes(","), numeric: plain };
};


const sceneTiming = (scene: Scene, label: string) => {
  switch (scene.type) {
    case "hook":
    case "text":
      need(scene, label, ["text"]);
      return {
        reveal: Math.min((countWords(scene.text) + countWords(scene.big)) * STAGGER, 0.8),
        hold: Math.max(0.8, read((scene.big ?? "") + " " + scene.text)),
      };
    case "stat":
      need(scene, label, ["value", "label"]);
      return { reveal: statParts(scene.value!).numeric ? 0.7 : 0.3, hold: Math.max(0.8, read(scene.label)) + 0.2 };
    case "item":
      need(scene, label, ["title"]);
      return {
        reveal: 0.3 + Math.min(countWords(scene.title) * STAGGER, 0.5),
        hold: Math.max(1.2, read(scene.title) + 0.6 * read(scene.text)),
      };
    case "quote":
      need(scene, label, ["text"]);
      return { reveal: Math.min(countWords(scene.text) * STAGGER, 1.2), hold: Math.max(1.4, read(scene.text) + 0.3) };
    case "end":
      need(scene, label, ["text"]);
      return {
        reveal: Math.min(countWords(scene.text) * STAGGER, 0.8),
        hold: Math.max(1.4, read(scene.text) + 0.6 * read(scene.sub)),
      };
    default:
      throw new Error(label + ": неизвестный тип " + String(scene.type));
  }
};

export const kineticTimeline = (props: ShortProps, fps: number) => {
  if (!Array.isArray(props.scenes) || !props.scenes.length) throw new Error("short.json: нужен непустой массив scenes");
  if (props.bpm != null && (props.bpm < 40 || props.bpm > 220)) throw new Error("short.json: bpm должен быть от 40 до 220");
  const pace = props.pace && props.pace > 0 ? props.pace : 1;
  const beat = props.bpm ? 60 / props.bpm : 0;
  let time = 0;
  let from = 0;

  return props.scenes.map((scene, i) => {
    const label = "Сцена " + (i + 1);
    const { reveal, hold } = sceneTiming(scene, label);
    const needed = ENTRY + 0.4 * reveal + hold;
    const floor = scene.type === "stat" ? 2 : scene.type === "item" ? 1.8 : 1;
    const seconds = scene.seconds == null ? Math.min(Math.max(needed / pace, floor), 8) : Number(scene.seconds);
    if (!Number.isFinite(seconds) || seconds < 0.5) throw new Error(label + ": seconds должно быть не меньше 0.5");

    time += seconds;
    if (beat) time = Math.max(Math.ceil(time / beat - 0.15), Math.round(from / fps / beat) + 1) * beat;
    const end = Math.max(Math.round(time * fps), from + 1);
    const entry = { from, frames: end - from, reveal: Math.max(1, Math.round(reveal * fps)), needed };
    from = end;
    return entry;
  });
};
