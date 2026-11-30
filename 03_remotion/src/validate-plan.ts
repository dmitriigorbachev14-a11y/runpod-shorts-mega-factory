import { z } from "zod";
import { kineticTimeline } from "./kinetic/timing";
import { checkedDuration, FPS } from "./lib/safe";
import { validatedReelsDuration } from "./reels/registry";
import { talkingDuration } from "./talking/timing";

const mediaPath = z.string().trim().min(1);
const second = z.number().nonnegative();
const word = z.object({
  text: z.string(),
  start: second,
  end: second,
  emphasis: z.boolean().optional(),
});
const segment = z.object({
  src: mediaPath,
  start: second,
  end: second,
}).refine(({ start, end }) => end > start, { path: ["end"], message: "должно быть больше start" });

const talkingPlan = z.object({
  source: mediaPath.optional(),
  segments: z.array(segment).optional(),
  words: z.array(word).optional(),
  broll: z.array(z.object({
    src: mediaPath,
    at: second,
    duration: z.number().min(0.5 / FPS).optional(),
    from: second.optional(),
  })).optional(),
  music: z.object({ src: mediaPath, volume: z.number().optional(), start: second.optional() }).nullish(),
}).refine(({ source, segments }) => Boolean(source || segments?.length), {
  path: ["source"],
  message: "нужен source или непустой массив segments",
});

const kineticPlan = z.object({
  fps: z.number().positive().nullish(),
  pace: z.number().nullish(),
  bpm: z.number().nullish(),
  background: mediaPath.nullish(),
  scenes: z.array(z.object({
    type: z.enum(["hook", "text", "stat", "item", "quote", "end"]),
    text: z.string().optional(),
    title: z.string().optional(),
    big: z.string().optional(),
    sub: z.string().optional(),
    label: z.string().optional(),
    image: mediaPath.optional(),
    value: z.union([z.string(), z.number()]).optional(),
    seconds: z.union([z.number(), z.string().transform(Number)]).optional(),
  })).min(1),
  music: z.object({ src: mediaPath }).nullish(),
});

const reelsPlan = z.object({ template: z.string(), props: z.record(z.string(), z.unknown()) });

const parsePlan = <T>(schema: z.ZodType<T>, value: unknown) => {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues.map(({ path, message }) => [path.map(String).join("."), message].filter(Boolean).join(" — "));
  throw new Error(issues.join("; "));
};

export const validatePlan = (mode: "reels" | "kinetic" | "talking", value: unknown) => {
  if (mode === "reels") {
    const { template, props } = parsePlan(reelsPlan, value);
    return { seconds: validatedReelsDuration(template, props) / FPS, warnings: [] };
  }
  if (mode === "talking") {
    const plan = parsePlan(talkingPlan, value);
    const frames = checkedDuration("TalkingHeadShort", talkingDuration(plan, FPS));
    const warnings = plan.words?.length ? [] : ["нет words[] — субтитров не будет"];
    return { seconds: frames / FPS, warnings };
  }

  const plan = parsePlan(kineticPlan, value);
  const fps = plan.fps ?? FPS;
  const last = kineticTimeline(plan, fps).at(-1)!;
  const frames = checkedDuration("KineticShort", last.from + last.frames, fps);
  const warnings = plan.scenes[0].type === "hook" ? [] : ["первая сцена не hook"];
  return { seconds: frames / fps, warnings };
};
