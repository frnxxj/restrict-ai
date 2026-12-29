"use strict";

globalThis.AntiAI.YouTubeFeed = class YouTubeFeed {
  #cards = new Map();
  #near = new Set();
  #cache = new Map();
  #running = new Map();
  #observer;
  #enabled = false;
  #blockedUntil = 0;
  #selector =
    "ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer,ytd-reel-item-renderer,yt-lockup-view-model,ytm-shorts-lockup-view-model,ytd-playlist-video-renderer";

  constructor(refresh) {
    this.refresh = refresh;
    this.#observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!this.#cards.has(entry.target)) continue;
          if (entry.isIntersecting) this.#near.add(entry.target);
          else this.#near.delete(entry.target);
        }
        this.#pump();
      },
      { rootMargin: "240px 0px" },
    );
    document.addEventListener("visibilitychange", () => this.#pump());
    let changed = false;
    browser.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.feed) {
        changed = true;
        this.setEnabled(changes.feed.newValue !== false);
      }
    });
    browser.storage.local.get("feed").then(({ feed }) => {
      if (!changed) this.setEnabled(feed !== false);
    });
  }

  setEnabled(on) {
    this.#enabled = on;
    if (!on) this.clear();
    this.refresh();
  }

  static readBadge(html, id) {
    const data = html.match(
      /var ytInitialData\s*=\s*(\{[\s\S]*?\})\s*;\s*<\/script>/,
    );
    if (!data) return null;
    const page = JSON.parse(data[1]);
    if (page.currentVideoEndpoint?.watchEndpoint?.videoId !== id) return null;
    const items =
      page.contents?.twoColumnWatchNextResults?.results?.results?.contents;
    const main = items?.find(
      (item) => item.videoPrimaryInfoRenderer,
    )?.videoPrimaryInfoRenderer;
    if (!main) return null;
    return (main.badges || []).some(({ metadataBadgeRenderer: b }) =>
      globalThis.AntiAI.VideoLabelDetector.isOfficialLabel(
        b?.accessibilityData?.label || "",
      ),
    );
  }

  #id(card) {
    const link = card.querySelector(
      'a[href^="/watch?"],a[href^="/shorts/"],a[href^="https://www.youtube.com/watch?"],a[href^="https://www.youtube.com/shorts/"]',
    );
    if (!link) return null;
    const url = new URL(link.href);
    const id =
      url.pathname === "/watch"
        ? url.searchParams.get("v")
        : url.pathname.split("/")[2];
    return /^[a-zA-Z0-9_-]{11}$/.test(id || "") ? id : null;
  }

  detect(root) {
    if (!this.#enabled) return [];
    const hidden = [];
    const next = new Map();
    for (const card of root.querySelectorAll(this.#selector)) {
      if (
        card.parentElement?.closest(this.#selector) ||
        card.closest("ytd-ad-slot-renderer")
      )
        continue;
      const id = this.#id(card);
      if (!id) continue;
      next.set(card, id);
      if (!this.#cards.has(card)) this.#observer.observe(card);
      if (this.#cache.get(id) === true) hidden.push(card);
    }
    for (const card of this.#cards.keys())
      if (!next.has(card)) {
        this.#observer.unobserve(card);
        this.#near.delete(card);
      }
    this.#cards = next;
    this.#pump();
    return hidden;
  }

  #pump() {
    if (!this.#enabled || document.hidden || Date.now() < this.#blockedUntil)
      return;
    for (const card of this.#near) {
      if (this.#running.size >= 2) return;
      const id = this.#cards.get(card);
      if (
        !id ||
        this.#cache.has(id) ||
        this.#running.has(id) ||
        !card.isConnected
      )
        continue;
      const controller = new AbortController();
      this.#running.set(id, controller);
      this.#check(id, controller);
    }
  }

  async #check(id, controller) {
    const timer = setTimeout(() => controller.abort(), 9000);
    let marked = null;
    try {
      const response = await fetch("https://www.youtube.com/watch?v=" + id, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        signal: controller.signal,
      });
      if (response.status === 429 || response.status === 403)
        this.#blockedUntil = Date.now() + 300000;
      if (response.ok)
        marked = YouTubeFeed.readBadge(await response.text(), id);
    } catch {
      // Inaccessible metadata is not evidence that a video is AI-generated.
    } finally {
      clearTimeout(timer);
      if (this.#running.get(id) === controller) {
        this.#running.delete(id);
        this.#cache.set(id, marked);
        if (marked) this.refresh();
        this.#pump();
      }
    }
  }

  clear() {
    this.#observer.disconnect();
    this.#near.clear();
    this.#cards.clear();
    for (const controller of this.#running.values()) controller.abort();
    this.#running.clear();
  }
};
