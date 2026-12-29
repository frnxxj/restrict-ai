"use strict";
(() => {
  const { Settings, PageController, FilterEngine, HideAction } =
    globalThis.AntiAI;
  class AssistantButtons {
    reason = "feature";
    #label =
      /^(?:ask ai|ask ai assistant|open ai assistant|chat with ai|ai assistant|спросить (?:у )?(?:ии|нейросети)|открыть ии-ассистента|ии-ассистент|чат с ии)$/iu;
    detect(root) {
      return Array.from(
        root.querySelectorAll(
          'button:not([data-antiai-action]),[role="button"]',
        ),
      ).filter((el) => {
        if (
          el.closest(
            '[data-antiai-web-ui],article,[contenteditable]:not([contenteditable=false]),[role="dialog"],[role="menu"],[role="toolbar"]',
          ) ||
          el.matches('[aria-expanded="true"],[type="submit"]') ||
          (el.form && el.type === "submit")
        )
          return false;
        return [el.getAttribute("aria-label"), el.title, el.textContent].some(
          (name) => name && this.#label.test(name.replace(/\s+/g, " ").trim()),
        );
      });
    }
  }
  class OptionalSettings extends Settings {
    async read() {
      const [state, { extraSites }] = await Promise.all([
        super.read(),
        this.storage.local.get("extraSites"),
      ]);
      return { ...state, enabled: state.enabled && extraSites === true };
    }
    watchEnabled(callback) {
      let revision = 0;
      this.storage.onChanged.addListener(async (changes, area) => {
        if (
          area !== "local" ||
          !(changes.enabled || changes.extraSites || changes.siteExceptions)
        )
          return;
        const current = ++revision;
        const { enabled } = await this.read();
        if (current === revision) callback(enabled);
      });
    }
  }
  const engine = new FilterEngine([new AssistantButtons()], new HideAction());
  new PageController(
    engine,
    new OptionalSettings(browser.storage, location.hostname),
    browser.runtime,
    ["aria-label", "title", "role", "aria-expanded", "type"],
    "Web filter",
  ).start();
})();
