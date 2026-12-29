"use strict";
// Card markup of sites that do not use <article> or other generic containers.
// item: smallest repeated card. title: its headline link or heading.
// tags: site category links. labels: visually hidden or custom disclosure text.
// Checked against public pages in December 2026. See docs/filters.md.
globalThis.AntiAI.WebAdapters = class WebAdapters {
  static #gallery = {
    item: 'figure[data-cy="resource-thumbnail"]',
    labels: 'figure[data-cy="resource-thumbnail"] .sr-only',
  };
  static #hosts = {
    "techcrunch.com": {
      item: ".loop-card",
      title: ".loop-card__title",
      tags: ".loop-card__cat",
    },
    "dev.to": {
      item: ".crayons-story",
      title: ".crayons-story__title",
      tags: ".crayons-story__tags .crayons-tag",
    },
    "lobste.rs": {
      item: "li.story",
      title: "li.story h2",
      tags: "li.story a.tag",
    },
    "stackoverflow.com": {
      item: ".s-post-summary",
      title: ".s-post-summary--content-title",
      tags: ".s-post-summary a.post-tag",
    },
    "news.ycombinator.com": {
      item: ".titleline",
      title: ".titleline > a",
    },
    "mastodon.social": {
      item: "article",
      tags: 'article a[href*="/tags/"],article button[aria-haspopup="menu"]',
    },
    "www.magnific.com": this.#gallery,
    "www.freepik.com": this.#gallery,
  };
  // Discourse runs on many domains, its generator tag identifies the markup.
  // Fold the title line only: a hidden table row would break the topic list.
  static #discourse = {
    item: ".topic-list-item .link-top-line",
    title: ".topic-list-item .link-top-line a.title",
  };

  static find(host, root) {
    if (Object.hasOwn(this.#hosts, host)) return this.#hosts[host];
    if (root.querySelector('meta[name="generator"][content^="Discourse" i]'))
      return this.#discourse;
    return null;
  }
};
