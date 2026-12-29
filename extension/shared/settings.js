"use strict";
// Classic content scripts share an isolated extension global in each frame.
globalThis.AntiAI ??= {};
globalThis.AntiAI.Settings = class Settings {
  #writes = Promise.resolve();

  constructor(storage, host = "") {
    this.storage = storage;
    this.host = host;
  }

  async read() {
    const { enabled, tips, siteExceptions } = await this.storage.local.get([
      "enabled",
      "tips",
      "siteExceptions",
    ]);
    const paused =
      this.host !== "" &&
      Array.isArray(siteExceptions) &&
      siteExceptions.includes(this.host);
    return {
      enabled: enabled !== false && !paused,
      tips: tips !== false,
      paused,
    };
  }

  save(patch) {
    return this.storage.local.set(patch);
  }

  setSitePaused(host, paused) {
    // Read-modify-write: queue the changes so quick clicks do not lose a site.
    const write = this.#writes.then(async () => {
      const { siteExceptions } = await this.storage.local.get("siteExceptions");
      const sites = new Set(
        Array.isArray(siteExceptions) ? siteExceptions : [],
      );
      if (paused) sites.add(host);
      else sites.delete(host);
      await this.save({ siteExceptions: [...sites] });
    });
    this.#writes = write.catch(() => {});
    return write;
  }

  watchEnabled(callback) {
    let revision = 0;
    const listener = async (changes, area) => {
      if (area !== "local" || !(changes.enabled || changes.siteExceptions))
        return;
      const current = ++revision;
      const { enabled } = await this.read();
      if (current === revision) callback(enabled);
    };
    this.storage.onChanged.addListener(listener);
    return () => {
      revision++;
      this.storage.onChanged.removeListener(listener);
    };
  }
};
