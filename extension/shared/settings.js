"use strict";
// Classic content scripts share an isolated extension global in each frame.
globalThis.AntiAI ??= {};
globalThis.AntiAI.Settings = class Settings {
  constructor(storage) {
    this.storage = storage;
  }

  async read() {
    const { enabled, tips } = await this.storage.local.get(["enabled", "tips"]);
    return { enabled: enabled !== false, tips: tips !== false };
  }

  save(patch) {
    return this.storage.local.set(patch);
  }

  watchEnabled(callback) {
    const listener = (changes, area) => {
      if (area === "local" && changes.enabled)
        callback(changes.enabled.newValue !== false);
    };
    this.storage.onChanged.addListener(listener);
    return () => this.storage.onChanged.removeListener(listener);
  }
};
