"use strict";
globalThis.AntiAI.FilterEngine = class FilterEngine {
  #active = new Set();

  constructor(detectors, action) {
    this.detectors = detectors;
    this.action = action;
  }

  get count() {
    return this.#active.size;
  }

  scan(root) {
    const next = new Set();
    for (const detector of this.detectors) {
      for (const element of detector.detect(root)) {
        if (element.isConnected) next.add(element);
      }
    }
    this.#reconcile(next);
  }

  clear() {
    this.#reconcile(new Set());
  }

  #reconcile(next) {
    for (const element of this.#active) {
      if (!next.has(element)) this.action.restore(element);
    }
    for (const element of next) {
      if (!this.#active.has(element)) this.action.apply(element);
    }
    this.#active = next;
  }
};
