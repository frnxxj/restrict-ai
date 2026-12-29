"use strict";
globalThis.AntiAI.GoogleAiModeDetector = class GoogleAiModeDetector {
  reason = "feature";
  #navigation =
    '#hdtb, #top_nav, #bqHHPb, nav, [role="navigation"], [role="tablist"]';
  #label = /^(?:режим ии|ai mode)$/iu;

  detect(root) {
    const tabs = new Set();
    for (const control of root.querySelectorAll(
      'a[href*="udm=50"], [role="tab"], :is(' +
        this.#navigation +
        ') :is(a,button,[role="link"],[role="button"])',
    )) {
      const inBar = control.closest(this.#navigation);
      const named = [
        control.textContent,
        control.getAttribute("aria-label"),
      ].some(
        (value) => value && this.#label.test(value.replace(/\s+/g, " ").trim()),
      );
      const link =
        control.closest("a[href]") || control.querySelector("a[href]");
      let modeLink = false;
      if (link) {
        const url = URL.parse(link.href);
        modeLink =
          url?.origin === location.origin &&
          url.pathname === "/search" &&
          url.searchParams.get("udm") === "50";
      }
      if (!inBar && !control.matches('[role="tab"]') && (!modeLink || !named))
        continue;
      if (!named && !modeLink) continue;

      // Collapse only a single tab, never the shared row or another link.
      const wrapper = control.closest(
        'li,[role="listitem"],.hdtb-mitem,.YmvwI',
      );
      const target =
        wrapper &&
        wrapper.contains(control) &&
        !wrapper.matches(this.#navigation) &&
        wrapper.querySelectorAll("a,button").length <= 1 &&
        wrapper.textContent.trim() === control.textContent.trim()
          ? wrapper
          : control;
      if (![...tabs].some((tab) => tab.contains(target))) {
        for (const tab of tabs) if (target.contains(tab)) tabs.delete(tab);
        tabs.add(target);
      }
    }
    return tabs;
  }
};
