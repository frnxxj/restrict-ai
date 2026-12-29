"use strict";
(() => {
  const sites = {
    "www.youtube.com": [
      "YouTube",
      [
        "yt-ai-search-result-section-renderer",
        "yt-video-description-youchat-section-view-model",
        ".you-chat-entrypoint-button",
        "ytd-watch-flexy #video-summary",
        ".ytSearchboxComponentAiSuggestionsContainer",
        "yt-live-chat-banner-chat-summary-renderer",
        '[chip-style="STYLE_AI_MODE_CHIP"]',
      ],
    ],
    "www.bing.com": [
      "Bing",
      [
        "#b-scopeListItem-copilotsearch",
        "#b-scopeListItem-conv",
        "#b_copilot_search_container",
        "#copans_container",
        "#sa_ai_block",
        "#m365copilot_overflow",
      ],
    ],
    "duckduckgo.com": [
      "DuckDuckGo",
      [
        '[data-testid="duckai-drawer-promotion"]',
        '[data-testid="aichat-button"]',
        '[data-testid="sidemenu-link-aichat"]',
        '[data-testid="ai-toggle"][data-mode="search"]',
        '#react-duckbar a[href*="ia=chat"]',
        "#react-duckbar [data-assist-icon-trigger]",
      ],
    ],
    "search.brave.com": [
      "Brave Search",
      ["#llm-snippet", "#submit-llm-button", '.tab-item > a[href^="/ask"]'],
    ],
    "www.reddit.com": [
      "Reddit",
      [
        "#answers-nav-button",
        "#search-results-page-tab-ai_search",
        '[id^="answers-suggested-queries"]',
        ".expanded-composer-ask-pill",
      ],
    ],
    "x.com": [
      "X",
      [
        'nav a[href="/i/grok"]',
        '[data-testid="grokImgGen"]',
        '[data-testid="GrokDrawer"]',
        '[data-testid="tweet"] button[aria-label~="Grok"]',
        'button[aria-label="Grok"]',
      ],
    ],
  };
  const yandex = [
    "Яндекс",
    [
      'a.HeaderNav-Tab[href^="/alice"]',
      'a.HeaderNav-Tab[href*=".ru/alice"]',
      'a.HeaderNav-Tab[href*=".com/alice"]',
      'a.HeaderNav-Tab[href*=".kz/alice"]',
      'a.HeaderNav-Tab[href*=".by/alice"]',
      'a.HeaderNav-Tab[href^="/neuro"]',
      '.HeaderNav [aria-label="Алиса AI"]',
    ],
  ];
  for (const zone of ["ru", "com", "kz", "by"])
    sites["yandex." + zone] = yandex;
  const site = sites[location.hostname];
  if (!site) return;
  class SiteDetector {
    constructor(selectors) {
      this.selector = selectors.join(",");
    }
    detect(root) {
      return Array.from(root.querySelectorAll(this.selector)).filter(
        (el) => !el.parentElement?.closest(this.selector),
      );
    }
  }
  const { FilterEngine, HideAction, PageController, Settings } =
    globalThis.AntiAI;
  const engine = new FilterEngine(
    [new SiteDetector(site[1])],
    new HideAction(),
  );
  new PageController(
    engine,
    new Settings(browser.storage),
    browser.runtime,
    ["id", "href", "aria-label", "data-testid", "chip-style", "data-mode"],
    site[0],
    false,
  ).start();
})();
