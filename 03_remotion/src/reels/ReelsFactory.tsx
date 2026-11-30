import React from "react";
import { AbsoluteFill } from "remotion";
import { TEMPLATES, isTemplateName, validatedReelsDuration } from "./registry";

export type ReelsFactoryProps = {
  /** Имя шаблона из registry.ts */
  template?: string;
  /** props шаблона — ровно то, что лежит в поле props файла /02_work/reel_plan.json */
  props?: Record<string, unknown>;
  /** Служебное: нарисовать Safe Area (только для превью). */
  _guides?: boolean;
};

export const reelsDuration = (p: ReelsFactoryProps): number =>
  validatedReelsDuration(p.template, p.props);

/**
 * Режим A: одна композиция на все 15 форматов.
 * `template` выбирает шаблон, `props` — его данные. Ничего не мержим с примером:
 * чего нет в JSON, то выключено (так же ведёт себя render.mjs в reels-kit).
 */
export const ReelsFactory: React.FC<ReelsFactoryProps> = ({ template, props, _guides }) => {
  if (!isTemplateName(template)) throw new Error("Неизвестный шаблон ReelsFactory: " + String(template));
  const def = TEMPLATES[template];
  const Comp = def.Comp;
  const p = { ...(props ?? {}) } as Record<string, unknown>;
  if (_guides) p._guides = true;
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Comp {...p} />
    </AbsoluteFill>
  );
};
