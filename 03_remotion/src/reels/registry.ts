import React from "react";
import { checkedDuration } from "../lib/safe";
import * as BeatCutAd from "./templates/BeatCutAd";
import * as UgcCaptions from "./templates/UgcCaptions";
import * as Listicle from "./templates/Listicle";
import * as BeforeAfter from "./templates/BeforeAfter";
import * as ProductSlideshow from "./templates/ProductSlideshow";
import * as Testimonial from "./templates/Testimonial";
import * as CommentReply from "./templates/CommentReply";
import * as OfferPromo from "./templates/OfferPromo";
import * as ChatStory from "./templates/ChatStory";
import * as NotesList from "./templates/NotesList";
import * as SearchHook from "./templates/SearchHook";
import * as NotificationStack from "./templates/NotificationStack";
import * as PolaroidDump from "./templates/PolaroidDump";
import * as Ranking from "./templates/Ranking";
import * as PollSticker from "./templates/PollSticker";

import exBeatCutAd from "../../jobs/examples/BeatCutAd.json";
import exUgcCaptions from "../../jobs/examples/UgcCaptions.json";
import exListicle from "../../jobs/examples/Listicle.json";
import exBeforeAfter from "../../jobs/examples/BeforeAfter.json";
import exProductSlideshow from "../../jobs/examples/ProductSlideshow.json";
import exTestimonial from "../../jobs/examples/Testimonial.json";
import exCommentReply from "../../jobs/examples/CommentReply.json";
import exOfferPromo from "../../jobs/examples/OfferPromo.json";
import exChatStory from "../../jobs/examples/ChatStory.json";
import exNotesList from "../../jobs/examples/NotesList.json";
import exSearchHook from "../../jobs/examples/SearchHook.json";
import exNotificationStack from "../../jobs/examples/NotificationStack.json";
import exPolaroidDump from "../../jobs/examples/PolaroidDump.json";
import exRanking from "../../jobs/examples/Ranking.json";
import exPollSticker from "../../jobs/examples/PollSticker.json";

export type TemplateName =
  | "BeatCutAd"
  | "UgcCaptions"
  | "Listicle"
  | "BeforeAfter"
  | "ProductSlideshow"
  | "Testimonial"
  | "CommentReply"
  | "OfferPromo"
  | "ChatStory"
  | "NotesList"
  | "SearchHook"
  | "NotificationStack"
  | "PolaroidDump"
  | "Ranking"
  | "PollSticker";

export type TemplateDef = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Comp: React.FC<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schema: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  duration: (p: any) => number;
  example: { props: unknown };
  /** Когда брать шаблон — короткая подсказка для агента. */
  use: string;
};

/** Режим A: 15 data-driven шаблонов из remotion-reels-skills. */
export const TEMPLATES: Record<TemplateName, TemplateDef> = {
  BeatCutAd: { ...BeatCutAd, example: exBeatCutAd, use: "монтаж под музыку: несколько шотов, хук, CTA" },
  UgcCaptions: { ...UgcCaptions, example: exUgcCaptions, use: "говорящая голова UGC с пословными субтитрами" },
  Listicle: { ...Listicle, example: exListicle, use: "«3 причины», шаги, фичи — один клип на пункт" },
  BeforeAfter: { ...BeforeAfter, example: exBeforeAfter, use: "трансформация/сравнение: wipe или split" },
  ProductSlideshow: { ...ProductSlideshow, example: exProductSlideshow, use: "только фото товара, быстрый каталог" },
  Testimonial: { ...Testimonial, example: exTestimonial, use: "отзывы со звёздами поверх фона" },
  CommentReply: { ...CommentReply, example: exCommentReply, use: "ответ на возражение: коммент как хук" },
  OfferPromo: { ...OfferPromo, example: exOfferPromo, use: "акция, промокод, дедлайн" },
  ChatStory: { ...ChatStory, example: exChatStory, use: "история переписки + распаковка продукта" },
  NotesList: { ...NotesList, example: exNotesList, use: "список в заметках, печатается сам" },
  SearchHook: { ...SearchHook, example: exSearchHook, use: "поисковый запрос печатается, отвечает футах" },
  NotificationStack: { ...NotificationStack, example: exNotificationStack, use: "экран блокировки заполняется уведомлениями" },
  PolaroidDump: { ...PolaroidDump, example: exPolaroidDump, use: "полароид-дамп с рукописными подписями" },
  Ranking: { ...Ranking, example: exRanking, use: "слепой рейтинг: пункты падают в нумерованный список" },
  PollSticker: { ...PollSticker, example: exPollSticker, use: "опрос-стикер поверх футажа" },
};

export const TEMPLATE_NAMES = Object.keys(TEMPLATES) as TemplateName[];

export const isTemplateName = (v: unknown): v is TemplateName =>
  typeof v === "string" && Object.prototype.hasOwnProperty.call(TEMPLATES, v);

export const validatedReelsDuration = (template: unknown, props: unknown) => {
  if (!isTemplateName(template)) {
    throw new Error("Неизвестный шаблон ReelsFactory: " + String(template ?? "(не указан)"));
  }
  const definition = TEMPLATES[template];
  const result = definition.schema.safeParse(props);
  if (!result.success) {
    const errors = result.error.issues.map((issue: { path: PropertyKey[]; message: string }) => {
      const field = ["props", ...issue.path].map(String).join(".");
      return field + " — " + issue.message;
    });
    throw new Error(template + ": " + errors.join("; "));
  }
  return checkedDuration(template, definition.duration(result.data));
};
