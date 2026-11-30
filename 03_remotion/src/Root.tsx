import React from "react";
import { Composition, Folder } from "remotion";
import { FPS, HEIGHT, WIDTH, checkedDuration } from "./lib/safe";
import { planShort } from "./kinetic/layout";
import { Short } from "./kinetic/Short";
import { Sheet, cutTiles, sceneTiles, sheetSize, type SheetProps } from "./kinetic/Sheet";
import type { ShortProps } from "./kinetic/types";
import reelsPlan from "./data/reel_plan.json";
import shortPlan from "./data/short.json";
import talkingPlan from "./data/talking.json";
import { TemplatePicker } from "./menu/TemplatePicker";
import { ReelsFactory, reelsDuration } from "./reels/ReelsFactory";
import { TEMPLATES, TEMPLATE_NAMES, validatedReelsDuration } from "./reels/registry";
import { TalkingHeadShort } from "./talking/TalkingHeadShort";
import { talkingDuration } from "./talking/timing";
import type { TalkingHeadProps } from "./talking/types";
import { GLM_TOTAL, GlmShort, GlmSheet } from "./mega/GlmShort";

/* ─────────────────────────── Режим B: kinetic ─────────────────────────── */

const kineticPlan = async (props: ShortProps) => {
  const fps = props.fps ?? FPS;
  const p = await planShort(props, fps);
  checkedDuration("KineticShort", p.durationInFrames, fps);
  return {
    fps,
    p,
    props: { ...props, fps, layout: p.layout, warnings: p.warnings, resolvedTheme: p.theme },
  };
};

const kineticSheet = (mode: "scenes" | "cuts") => async ({ props }: { props: SheetProps }) => {
  const { fps, p, props: out } = await kineticPlan(props);
  const tiles = mode === "scenes" ? sceneTiles(p.layout, props, fps) : cutTiles(p.layout, fps);
  const cols = mode === "scenes" ? 4 : 5;
  const size = sheetSize(tiles.length, cols);
  return {
    fps,
    durationInFrames: p.durationInFrames,
    width: size.width,
    height: size.height,
    props: { ...out, tiles, cols },
  };
};

/* ─────────────────────────── Режим C: talking ─────────────────────────── */

const talkingMetadata = ({ props }: { props: TalkingHeadProps }) => ({
  durationInFrames: checkedDuration("TalkingHeadShort", talkingDuration(props, FPS)),
  props,
});

export const Root: React.FC = () => (
  <>
    {/* Главный роутер: три режима фабрики */}
    <Folder name="Factory">
      <Composition
        id="ReelsFactory"
        component={ReelsFactory}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={300}
        defaultProps={{ template: reelsPlan.template, props: reelsPlan.props as Record<string, unknown> }}
        calculateMetadata={({ props }) => ({ durationInFrames: reelsDuration(props), props })}
      />
      <Composition
        id="KineticShort"
        component={Short}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={300}
        defaultProps={shortPlan as unknown as ShortProps}
        calculateMetadata={async ({ props }) => {
          const { fps, p, props: out } = await kineticPlan(props);
          return { fps, durationInFrames: p.durationInFrames, props: out };
        }}
      />
      <Composition
        id="TalkingHeadShort"
        component={TalkingHeadShort}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={300}
        defaultProps={talkingPlan as unknown as TalkingHeadProps}
        calculateMetadata={talkingMetadata}
      />
      {/* Смешанный ролик «GLM 5.4»: talking head + кинетика + оверлеи из 04_references */}
      <Composition
        id="GlmShort"
        component={GlmShort}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={checkedDuration("GlmShort", GLM_TOTAL)}
        defaultProps={{ guides: false, mute: false } as Record<string, unknown>}
      />
      <Composition
        id="GlmSheet"
        component={GlmSheet}
        width={1296}
        height={1728}
        fps={FPS}
        durationInFrames={1}
        defaultProps={{ guides: false } as Record<string, unknown>}
      />
      {/* Наглядное меню: один стилл с превью 10 основных форматов */}
      <Composition
        id="TemplatePicker"
        component={TemplatePicker}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={1}
      />
    </Folder>

    {/* Те же 15 форматов по отдельности — удобно для отладки в Studio */}
    <Folder name="Reels-15">
      {TEMPLATE_NAMES.map((id) => {
        const t = TEMPLATES[id];
        return (
          <Composition
            key={id}
            id={id}
            component={t.Comp}
            schema={t.schema}
            width={WIDTH}
            height={HEIGHT}
            fps={FPS}
            durationInFrames={300}
            defaultProps={t.example.props as Record<string, unknown>}
            calculateMetadata={({ props }) => ({ durationInFrames: validatedReelsDuration(id, props), props })}
          />
        );
      })}
    </Folder>

    {/* Проверочные листы кинетики: последний кадр каждой сцены и кадры вокруг склеек */}
    <Folder name="Kinetic-Review">
      <Composition
        id="Sheet"
        component={Sheet}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={1}
        defaultProps={shortPlan as unknown as SheetProps}
        calculateMetadata={kineticSheet("scenes")}
      />
      <Composition
        id="Cuts"
        component={Sheet}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={1}
        defaultProps={shortPlan as unknown as SheetProps}
        calculateMetadata={kineticSheet("cuts")}
      />
    </Folder>
  </>
);
