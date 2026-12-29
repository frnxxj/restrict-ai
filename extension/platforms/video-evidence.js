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
  #labels = {
    topic: "Тема ролика — ИИ",
    cover: "Автор указал ИИ для обложки",
    image: "В метаданных обложки есть признаки ИИ",
    partial: "В описании упомянута ИИ-обработка",
    tags: "В тегах есть упоминание ИИ",
    badge: "Есть пометка YouTube об ИИ",
  };
  sync(next) {
    for (const [host, state] of this.#shown) {
      if (state.key !== next.get(host)?.key || !state.node.isConnected) {
        state.node.remove();
        host.removeAttribute("data-antiai-notice-host");
        this.#shown.delete(host);
      }
    }
    for (const [host, { key, reason, player }] of next) {
      if (this.#shown.has(host) || this.#dismissed.get(host) === key) continue;
      const node = document.createElement("button");
      node.type = "button";
      node.className = "antiai-notice";
      const heading = document.createElement("strong");
      heading.textContent =
        reason === "topic" || reason === "tags"
          ? "Тема ИИ"
          : reason === "image" || reason === "cover"
            ? "Возможно, ИИ-обложка"
            : "Возможно, применялся ИИ";
      const detail = document.createElement("span");
      detail.textContent = this.#labels[reason];
      node.append(heading, detail);
      node.title =
        this.#labels[reason] +
        ". Это не подтверждает генерацию всего видео. Нажмите, чтобы закрыть.";
      if (player) node.dataset.player = "true";
      if (getComputedStyle(host).position === "static")
        host.setAttribute("data-antiai-notice-host", "");
      for (const type of ["pointerdown", "mousedown", "mouseup"])
        node.addEventListener(type, (e) => e.stopPropagation());
      node.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.#dismissed.set(host, key);
        node.remove();
        host.removeAttribute("data-antiai-notice-host");
        this.#shown.delete(host);
      };
      host.append(node);
      this.#shown.set(host, { key, node });
    }
  }
};
