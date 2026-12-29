"use strict";
globalThis.AntiAI.GoogleOverviewDetector = class GoogleOverviewDetector {
  reason = "feature";
  #label = /^(?:обзор от ии|обзор на основе ии|ai overview|ai overviews)$/iu;
  #roots = "[data-mcpr],.M8OgIe,.hdzaWe,[data-attrid='AIOverview']";
  #ignored = "a,nav,form,[role=link],button";

  #matches(element) {
    const name = element.getAttribute("aria-label") || element.textContent;
    return (
      this.#label.test(name.replace(/\s+/g, " ").trim()) &&
      !element.closest(this.#ignored)
    );
  }

  #add(cards, card) {
    if (
      !card ||
      card.matches("#search,#rso,#center_col,#main,body") ||
      card.querySelector("#search,#rso,#center_col,.MjjYud a h3,.tF2Cxc")
    )
      return;
    for (const other of cards) {
      if (other.contains(card)) return;
      if (card.contains(other)) cards.delete(other);
    }
    cards.add(card);
  }

  detect(root) {
    const cards = new Set();
    for (const heading of root.querySelectorAll(
      "h1,h2,[role=heading],[aria-label],.YzCcne",
    )) {
      if (!this.#matches(heading)) continue;
      const card =
        heading.closest(this.#roots) ||
        heading.closest(
          ".kp-wholepage,.xpdopen,.g-blk,section,[data-hveid],.MjjYud",
        );
      if (card !== heading || heading.matches(this.#roots))
        this.#add(cards, card);
    }
    // Some layouts use a nested span instead of a heading.
    for (const box of root.querySelectorAll(this.#roots)) {
      for (const child of box.querySelectorAll("span,div")) {
        if (!child.childElementCount && this.#matches(child)) {
          this.#add(cards, box);
          break;
        }
      }
    }
    for (const block of root.querySelectorAll(
      'style + div[data-mcpr][style^="margin-bottom:"] [data-async-type="folsrch"]',
    )) {
      this.#add(cards, block.closest("[data-mcpr]"));
    }
    return cards;
  }
};
