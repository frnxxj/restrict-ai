"use strict";
globalThis.AntiAI.VideoLabelDetector = class VideoLabelDetector {
  #label =
    /^(?:создано с помощью (?:ии|ai)|сгенерировано (?:с помощью )?(?:ии|ai)|контент,? (?:созданный|сгенерированный) (?:с помощью )?ии|измен[её]нный или синтетический контент|made with ai|created with ai|ai[- ]generated(?: content)?|creator label(?:ed|led) as ai[- ]generated|автор указал, что контент создан с помощью ии|altered or synthetic content|utworzone przy pomocy ai|створено за допомогою ші)$/iu;
  #cards =
    "ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer,ytd-reel-item-renderer,yt-lockup-view-model,ytm-shorts-lockup-view-model,ytm-video-with-context-renderer";
  #badges =
    "ytd-badge-supported-renderer,yt-badge-shape,yt-badge-view-model,.badge-style-type-simple,yt-content-metadata-view-model,yt-video-attribute-view-model,yt-video-attributes-section-view-model,ytd-video-description-infocards-section-renderer,yt-list-item-view-model,ytm-list-item-view-model,yt-info-panel-content-view-model,yt-video-attribute-section-view-model,yt-horizontal-list-renderer yt-list-item-view-model,[class*='disclosure' i],[class*='badge' i],#info-container,#info-strings,#info.ytd-watch-metadata,.ytp-ai-disclosure,yt-reel-metapanel-view-model";
  constructor(host) {
    this.host = host;
  }
  #matches(el) {
    const labels = [
      el.getAttribute("aria-label"),
      el.getAttribute("title"),
      el.textContent,
    ];
    return labels.some(
      (value) =>
        value &&
        this.#label.test(
          value
            .replace(/[\u200b-\u200f]/g, "")
            .replace(/\s+/g, " ")
            .trim(),
        ),
    );
  }
  detect(root) {
    if (this.host === "www.tiktok.com")
      return this.#social(
        root,
        '[data-e2e="recommend-list-item"],[data-e2e="user-post-item"],[data-e2e="search-card-desc"] article,article,[data-e2e="browse-video"]',
        '[data-e2e*="aigc" i],[data-e2e*="ai-label" i],[class*="AIGC" i],button,[role="button"]',
      );
    if (this.host === "www.instagram.com")
      return this.#social(
        root,
        "article",
        'header span,header a,button,[role="button"]',
      );
    const found = new Set();
    for (const label of root.querySelectorAll(
      this.#badges +
        ",ytd-watch-metadata :is(button,[role=button],yt-attributed-string,.yt-core-attributed-string,yt-formatted-string),ytd-reel-video-renderer :is(button,[role=button],yt-attributed-string,.yt-core-attributed-string),#movie_player [aria-label]",
    )) {
      if (
        label.closest(
          "h1,h2,h3,#video-title,#title,#comments,#content-text,#attributed-description-text,#description-text,.ytp-title,.ytp-title-link,.ytp-videowall-still,.ytp-ce-element,.ytp-suggestion-link,#channel-name,ytd-comment-thread-renderer",
        )
      )
        continue;
      if (
        !this.#matches(label) &&
        !Array.from(
          label.querySelectorAll(
            "span,yt-formatted-string,yt-attributed-string,[role=text],.yt-core-attributed-string",
          ),
        ).some((el) => this.#matches(el))
      )
        continue;
      const card = label.closest(this.#cards);
      if (card) {
        found.add(card.closest("ytd-rich-item-renderer") || card);
        continue;
      }
      const short = label.closest("ytd-reel-video-renderer");
      if (short) {
        const player = short.querySelector("#player-container,#player,video");
        if (player) found.add(player);
        continue;
      }
      const watch = label.closest("ytd-watch-flexy,ytm-watch");
      if (
        !watch ||
        label.closest("#related,#secondary,ytd-item-section-renderer")
      )
        continue;
      if (
        !label.closest(
          "ytd-watch-metadata,#above-the-fold,#movie_player,#description,ytm-slim-video-metadata-renderer,yt-video-attributes-section-view-model",
        )
      )
        continue;
      const player = watch.querySelector(
        "#player-container-outer,#player-container-inner,#movie_player,#player,video",
      );
      if (player) found.add(player);
    }
    return found;
  }
  #social(root, containers, labels) {
    const found = new Set();
    for (const el of root.querySelectorAll(labels)) {
      const card = el.closest(containers);
      if (
        !card ||
        el.closest(
          "figcaption,[data-e2e='comment-level-1'],[data-e2e='video-desc']",
        )
      )
        continue;
      const video = card.querySelector("video");
      if (!video && !card.querySelector('a[href*="/video/"],a[href*="/reel/"]'))
        continue;
      const meta =
        this.host === "www.instagram.com" &&
        /^(?:ai info|информация об ии|сведения об ии)$/iu.test(
          (el.getAttribute("aria-label") || el.textContent).trim(),
        );
      if (meta || this.#matches(el)) found.add(card);
    }
    return found;
  }
};
