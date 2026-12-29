"use strict";

globalThis.AntiAI.VideoEvidence = class VideoEvidence {
  static topics =
    /(?<![\p{L}\p{N}])(?:ai|ии|нейросет[а-яё]*|artificial intelligence|искусственн[а-яё]+ интеллект[а-яё]*|chatgpt|openai|claude|midjourney|stable diffusion|google antigravity|copilot|gpt|нейронк[а-яё]*)(?![\p{L}\p{N}])/iu;

  static metadata(html, id) {
    const match = html.match(
      /(?:var )?ytInitialPlayerResponse\s*=\s*(\{[\s\S]*?\})\s*;\s*(?:<\/script>|var |(?:window\.)?yt)/,
    );
    if (!match) return null;
    const video = JSON.parse(match[1]).videoDetails;
    if (video?.videoId !== id) return null;
    const desc = video.shortDescription || "";
    if (
      /(?:thumbnail|превью|обложка)\s*(?:was |is |была )?(?:created|generated|made|создана|сделана|сгенерирована)?\s*(?:using|by|with|в|через|с помощью)?\s*(?:midjourney|chatgpt|stable diffusion|ии(?!\p{L})|ai\b|нейросет)/iu.test(
        desc,
      )
    )
      return "cover";
    if (
      /(?:ai[- ](?:generated|assisted) (?:voice|footage|visuals|scenes)|(?:озвучка|кадры|сцены) (?:созданы |сделаны )?(?:с помощью ии|нейросет)|(?:partially|partly) (?:made|generated) (?:with|by) ai)/iu.test(
        desc,
      )
    )
      return "partial";
    if (
      Array.isArray(video.keywords) &&
      video.keywords.some((tag) => this.topics.test(tag))
    )
      return "tags";
    return null;
  }

  // Inspect only JPEG metadata segments, never the compressed pixels.
  static image(bytes) {
    if (bytes[0] !== 255 || bytes[1] !== 216) return false;
    for (let i = 2; i + 4 <= bytes.length && bytes[i] === 255;) {
      const marker = bytes[i + 1];
      if (marker === 218 || marker === 217) break;
      const size = bytes[i + 2] * 256 + bytes[i + 3];
      if (size < 2 || i + 2 + size > bytes.length) break;
      if ([225, 237, 254].includes(marker)) {
        // Firefox may expose the response buffer across extension compartments.
        let fields = "";
        for (let j = i + 4; j < i + 2 + size; j++)
          if (bytes[j]) fields += String.fromCharCode(bytes[j]);
        if (
          /DigitalSourceType.{0,160}(?:trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia)|(?:CreatorTool|Software|Generator).{0,80}(?:midjourney|stable diffusion|comfyui|dall.e|adobe firefly)|Negative prompt:.{0,250}Steps:/is.test(
            fields,
          )
        )
          return true;
      }
      i += size + 2;
    }
    return false;
  }

  static async thumbnail(id, signal) {
    const response = await fetch(
      "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg",
      {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        signal,
      },
    );
    if (
      !response.ok ||
      Number(response.headers.get("content-length")) > 1024 * 1024
    )
      return false;
    return this.image(new Uint8Array(await response.arrayBuffer()));
  }
};

globalThis.AntiAI.VideoNotices = class VideoNotices {
  #shown = new Map();
  #dismissed = new WeakMap();
  #action = new globalThis.AntiAI.PlayerAction();
  #copy = {
    topic: ["AI topic", "The title mentions AI"],
    tags: ["AI topic", "The tags mention AI"],
    cover: ["Possible AI thumbnail", "The creator mentions AI"],
    image: ["Possible AI thumbnail", "Image metadata suggests AI use"],
    partial: ["Possible AI editing", "The description mentions AI use"],
    badge: ["AI disclosure", "YouTube flagged AI use"],
  };
  #target(card) {
    const image = card.querySelector(
      "yt-thumbnail-view-model,ytd-thumbnail,ytm-shorts-lockup-view-model .shortsLockupViewModelHostThumbnailContainer,.yt-lockup-view-model__content-image,.ytShortsLockupViewModelHostThumbnailContainer,a#thumbnail,.thumbnail-container",
    );
    if (image) return image;
    return card.querySelector("a[href] img")?.closest("a") || card;
  }
  get warnings() {
    return [...this.#shown.values()].filter((state) => !state.revealed).length;
  }
  get matches() {
    const reasons = {
      topic: "videoTopic",
      tags: "videoTopic",
      cover: "cover",
      image: "cover",
      partial: "partial",
      badge: "badge",
    };
    return [...this.#shown.values()]
      .filter((state) => !state.revealed)
      .map(({ key }) => ({ reason: reasons[key.split(":")[1]], hide: false }));
  }
  sync(next) {
    for (const [card, state] of this.#shown) {
      const item = next.get(card);
      if (
        !item ||
        item.key !== state.key ||
        !state.host.isConnected ||
        (!item.player && this.#target(card) !== state.host) ||
        (!state.revealed &&
          !state.host.querySelector(":scope > [data-antiai-spoiler]"))
      ) {
        this.#action.restore(state.host);
        this.#shown.delete(card);
      }
    }
    for (const [card, { key, reason, player }] of next) {
      const id = key.split(":")[0];
      if (this.#shown.has(card) || this.#dismissed.get(card) === id) continue;
      const host = player ? card : this.#target(card);
      if (
        host.closest("[data-antiai-covered]") ||
        host.querySelector("[data-antiai-covered]")
      )
        continue;
      const state = { host, key, revealed: false };
      this.#shown.set(card, state);
      const [title, hint] = this.#copy[reason];
      this.#action.apply(host, {
        title,
        hint,
        player,
        onReveal: () => {
          state.revealed = true;
          this.#dismissed.set(card, id);
        },
      });
    }
  }
};
