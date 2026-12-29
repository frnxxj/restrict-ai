"use strict";
globalThis.AntiAI ??= {};
// One wording for every surface: page panels and the popup read this table.
// `kind` names the rule type. `detail` says what matched and what it cannot prove.
globalThis.AntiAI.Reasons = {
  explicit: {
    title: "Labeled as AI-generated",
    kind: "Explicit label",
    detail: "The site or author attached an AI-generated label to this item.",
  },
  source: {
    title: "Metadata indicates AI generation",
    kind: "Media metadata",
    detail:
      "The page lists an IPTC digital source type for this file. This is a statement by the publisher, not a verified signature.",
  },
  assistant: {
    title: "AI assistant reply",
    kind: "Assistant role",
    detail:
      "The chat marks the sender of this message as an assistant. Other messages stay visible.",
  },
  edit: {
    title: "Labeled as AI-assisted",
    kind: "AI editing",
    detail:
      "The label describes AI editing or assistance. It does not say the whole item is generated.",
  },
  tag: {
    title: "Tags mention an AI generator",
    kind: "Tag",
    detail:
      "A tag on this post names AI art or a generator. Tags are chosen by the author.",
  },
  description: {
    title: "The caption mentions AI use",
    kind: "Caption",
    detail: "A caption or image description says AI was used.",
  },
  topic: {
    title: "The headline mentions AI",
    kind: "Topic",
    detail:
      "The headline names AI or an AI product. This says nothing about who wrote the post.",
  },
  category: {
    title: "Filed under AI",
    kind: "Topic",
    detail:
      "The site lists this post under an AI category or tag. This says nothing about who wrote it.",
  },
  feature: {
    title: "AI feature of this site",
    kind: "Site feature",
    detail: "A built-in AI block or button, such as a search overview.",
  },
  badge: {
    title: "Platform AI disclosure",
    kind: "Explicit label",
    detail: "The platform shows its own AI disclosure for this video.",
  },
  videoTopic: {
    title: "Video about AI",
    kind: "Topic",
    detail:
      "The title or tags mention AI. This does not describe how the video was made.",
  },
  cover: {
    title: "Possible AI thumbnail",
    kind: "Thumbnail",
    detail:
      "The description or image metadata mentions an AI tool. The video itself may not use AI.",
  },
  partial: {
    title: "Possible AI editing",
    kind: "AI editing",
    detail: "The description mentions AI use for part of the video.",
  },
};
