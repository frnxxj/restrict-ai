"use strict";

// Topic matching is independent of YouTube's content provenance badge.
globalThis.AntiAI.YouTubeTopics = class YouTubeTopics {
  reason = "videoTopic";
  #enabled = false;
  #cards =
    globalThis.AntiAI.YouTubeFeed.cards +
    ",.ytp-videowall-still,.ytp-ce-video,.ytp-suggestion-link";
  #titles =
    "#video-title,#video-title-link,h3,.yt-lockup-metadata-view-model__title,.shortsLockupViewModelHostMetadataTitle,.ytp-videowall-still-info-title,.ytp-ce-video-title,.ytp-suggestion-title";
  static #pattern =
    /(?<![\p{L}\p{N}])(?:google\s*antigravity|гугл\s*антигравити|cloude|claude(?!\s+(?:monet|debussy|van damme))|клод(?!\s+(?:моне|дебюсси))|anthropic|chat\s*gpt|open\s*ai|gpt(?:-?\d+)?|gemini|copilot|deepseek|grok|midjourney|stable diffusion|llms?|mcp|model context protocol|vibe[ -]?cod(?:e|ed|ing)|вайб[ -]?кодинг[а-яё]*|нейро(?:сет[а-яё]*|нк[а-яё]*)|искусственн[а-яё]+ интеллект[а-яё]*|artificial intelligence|генеративн[а-яё]+ ии)(?![\p{L}\p{N}])/iu;

  constructor(refresh) {
    let changed = false;
    browser.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.youtubeTopics) {
        changed = true;
        this.#enabled = changes.youtubeTopics.newValue !== false;
        refresh();
      }
    });
    browser.storage.local.get("youtubeTopics").then(({ youtubeTopics }) => {
      if (!changed) {
        this.#enabled = youtubeTopics !== false;
        refresh();
      }
    });
  }

  static matches(value) {
    if (!value) return false;
    const text = value
      .normalize("NFKC")
      .replace(/[\u200b-\u200f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return (
      this.#pattern.test(text) ||
      /(?:clou?de|cloud|клауд)\s+(?:fable|opus|sonnet|haiku|code)\b/iu.test(
        text,
      )
    );
  }

  #blocked(card) {
    const title = card.querySelector(this.#titles);
    if (
      title &&
      (YouTubeTopics.matches(title.textContent) ||
        YouTubeTopics.matches(title.title) ||
        YouTubeTopics.matches(title.querySelector("a[title]")?.title))
    )
      return true;
    const link = card.querySelector(
      'a[href^="/shorts/"],a[href^="/watch?"],a[href^="https://www.youtube.com/watch?"],a[href^="https://www.youtube.com/shorts/"]',
    );
    if (
      YouTubeTopics.matches(link?.title) ||
      YouTubeTopics.matches(link?.querySelector("img")?.alt)
    )
      return true;
    if (title?.textContent.trim()) return false;
    return (
      YouTubeTopics.matches(link?.getAttribute("aria-label")) ||
      YouTubeTopics.matches(card.getAttribute("aria-label")) ||
      YouTubeTopics.matches(card.title)
    );
  }

  detect(root) {
    if (!this.#enabled) return [];
    const hidden = [];
    for (const card of root.querySelectorAll(this.#cards)) {
      if (
        card.parentElement?.closest(this.#cards) ||
        card.closest("ytd-ad-slot-renderer")
      )
        continue;
      if (this.#blocked(card)) hidden.push(card);
    }
    return hidden;
  }
};
