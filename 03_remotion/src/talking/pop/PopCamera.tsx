/**
 * Обёртка видеосегмента для pop-режима: применяет «камеру» (панч-ин, наезд, переходы).
 * Само видео (OffthreadVideo с trimBefore/trimAfter) рисует TalkingHeadShort.
 */
import React from "react";
import { useCurrentFrame } from "remotion";
import { cameraStyle } from "./Camera";
import type { PopPlan } from "./types";

export const PopCamera: React.FC<{
  children: React.ReactNode;
  pop: PopPlan;
  index: number;
  frames: number;
  hits: number[];
}> = ({ children, pop, index, frames, hits }) => {
  const frame = useCurrentFrame();
  const cam = pop.cams[index] ?? { scale: 1 };
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", ...cameraStyle(frame, { cam, frames, enter: pop.transitions[String(index)], exit: pop.transitions[String(index + 1)], hits }) }}>
      {children}
    </div>
  );
};
