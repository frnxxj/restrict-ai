"use strict";
globalThis.AntiAI.PageController = class PageController {
  #frame = null;
  #enabled = false;
  #paused = false;
  #observer = new MutationObserver((records) => this.#changed(records));

  constructor(engine, settings, runtime, attributes, site, observeText = true) {
    this.site = site;
    this.observeText = observeText;
    this.engine = engine;
    this.settings = settings;
    this.runtime = runtime;
    const WebDetector = globalThis.AntiAI.WebDetector;
    this.attributes = [
      ...new Set([...attributes, ...(WebDetector?.attributes || [])]),
    ];
    if (WebDetector) {
      this.web = new WebDetector(() => this.schedule());
      engine.detectors.push(this.web);
    }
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
        return ready.then(async () => {
          this.#paused = (await this.settings.read()).paused === true;
          if (this.#frame !== null) this.#flush();
          return {
            count: this.engine.count,
            site: this.site,
            host: location.hostname,
            paused: this.#paused,
            matches: this.engine.summary(),
            warnings: this.engine.detectors.reduce(
              (count, d) => count + (d.warnings || 0),
              0,
            ),
          };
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

  #changed(records) {
    if (!this.web || this.web.note(records)) this.schedule();
  }

  schedule() {
    if (this.#enabled && this.#frame === null) {
      this.#frame = requestAnimationFrame(() => this.#flush());
    }
  }

  #flush() {
    if (this.#frame !== null) cancelAnimationFrame(this.#frame);
    this.#frame = null;
    const pending = this.#observer.takeRecords();
    if (pending.length) this.web?.note(pending);
    if (this.#enabled) this.engine.scan(document);
    else this.engine.clear();
  }
};
