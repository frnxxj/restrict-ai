"use strict";
globalThis.AntiAI.FilterEngine = class FilterEngine {
  #active = new Set();

  constructor(detectors, action) {
    this.detectors = detectors;
    this.action = action;
  }

  get count() {
    return this.#active.size - (this.action.revealedCount ?? 0);
  }

  scan(root) {
    const next = new Set();
    for (const detector of this.detectors) {
      for (const element of detector.detect(root, next)) {
        if (element.isConnected) next.add(element);
      }
    }
    this.#reconcile(next);
  }

  clear() {
    for (const detector of this.detectors) detector.clear?.();
    this.#reconcile(new Set());
  }

  #reconcile(next) {
    for (const element of this.#active) {
      if (!next.has(element)) this.action.restore(element);
    }
    for (const element of next) {
      if (!this.#active.has(element)) this.action.apply(element);
      else this.action.update?.(element);
    }
    this.#active = next;
  }
};
