"use strict";
globalThis.AntiAI.FilterEngine = class FilterEngine {
  #active = new Set();
  #owners = new Map();

  constructor(detectors, action) {
    this.detectors = detectors;
    this.action = action;
  }

  get count() {
    return this.#active.size - (this.action.revealedCount ?? 0);
  }

  scan(root) {
    const next = new Set();
    this.#owners.clear();
    for (const detector of this.detectors) {
      for (const element of detector.detect(root, next)) {
        if (!element.isConnected) continue;
        if (!next.has(element)) this.#owners.set(element, detector);
        next.add(element);
      }
    }
    this.#reconcile(next);
    // The stylesheet hides nothing without this mark. A page snapshot restored
    // after the filter was turned off therefore stays readable.
    const on = next.size > 0 || this.detectors.some((d) => d.warnings);
    document.documentElement?.toggleAttribute("data-antiai-on", on);
  }

  // Counts by reason. Detectors with their own panels report `matches`.
  summary() {
    const groups = new Map();
    const add = (reason, hidden) => {
      const key = reason + "|" + hidden;
      const group = groups.get(key) || { reason, count: 0, hidden };
      group.count++;
      groups.set(key, group);
    };
    for (const element of this.#active) {
      const { reason } = this.#owners.get(element) || {};
      if (reason && !this.action.isRevealed?.(element)) add(reason, true);
    }
    for (const { matches = [] } of this.detectors)
      for (const { reason, hide } of matches) add(reason, hide);
    return [...groups.values()];
  }

  clear() {
    for (const detector of this.detectors) detector.clear?.();
    this.#owners.clear();
    this.#reconcile(new Set());
    document.documentElement?.removeAttribute("data-antiai-on");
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
