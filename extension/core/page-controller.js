"use strict";
globalThis.AntiAI.PageController = class PageController {
  #frame = null;
  #enabled = false;
  #observer = new MutationObserver(() => this.#schedule());

  constructor(engine, settings, runtime, attributes, site, observeText = true) {
    this.site = site;
    this.observeText = observeText;
    this.engine = engine;
    this.settings = settings;
    this.runtime = runtime;
    this.attributes = attributes;
  }

  start() {
    // A settings change during startup takes precedence over the pending read.
    let changed = false;
    this.settings.watchEnabled((enabled) => {
      changed = true;
      this.#configure(enabled);
    });
    const ready = this.settings.read().then(({ enabled }) => {
      if (!changed) this.#configure(enabled);
    });
    this.runtime.onMessage.addListener((message) => {
      if (message?.type === "status") {
        return ready.then(() => {
          if (this.#frame !== null) this.#flush();
          return { count: this.engine.count, site: this.site };
        });
      }
    });
  }

  #configure(enabled) {
    this.#enabled = enabled;
    this.#observer.disconnect();
    if (enabled) {
      this.#observer.observe(document, {
        subtree: true,
        childList: true,
        characterData: this.observeText,
        attributes: true,
        attributeFilter: this.attributes,
      });
    }
    this.#flush();
  }

  #schedule() {
    if (this.#enabled && this.#frame === null) {
      this.#frame = requestAnimationFrame(() => this.#flush());
    }
  }

  #flush() {
    if (this.#frame !== null) cancelAnimationFrame(this.#frame);
    this.#frame = null;
    if (this.#enabled) this.engine.scan(document);
    else this.engine.clear();
  }
};
