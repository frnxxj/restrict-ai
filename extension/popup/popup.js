"use strict";
class PopupController {
  #request = 0;
  #toggle = document.getElementById("toggle");
  #tips = document.getElementById("tips");

  constructor(settings, tabs) {
    this.settings = settings;
    this.tabs = tabs;
  }

  async start() {
    document.getElementById("version").textContent =
      browser.runtime.getManifest().version;
    const extra = document.getElementById("extra");
    const webTopics = document.getElementById("webTopics");
    webTopics.checked =
      (await browser.storage.local.get("webTopics")).webTopics === true;
    webTopics.onchange = () => this.#save({ webTopics: webTopics.checked });
    const access = { origins: ["https://*/*"] };
    extra.checked = await browser.permissions.contains(access);
    extra.disabled = false;
    webTopics.disabled = !extra.checked;
    extra.onchange = async () => {
      extra.disabled = true;
      try {
        if (extra.checked) await browser.permissions.request(access);
        else await browser.permissions.remove(access);
      } catch {
        document.getElementById("access").textContent =
          "Check AntiAI permissions in Firefox and try again.";
      } finally {
        extra.checked = await browser.permissions.contains(access);
        extra.disabled = false;
        webTopics.disabled = !extra.checked;
      }
    };
    const topics = document.getElementById("topics");
    topics.checked =
      (await browser.storage.local.get("youtubeTopics")).youtubeTopics !==
      false;
    topics.disabled = false;
    topics.onchange = () => this.#save({ youtubeTopics: topics.checked });
    const feed = document.getElementById("feed");
    feed.checked = (await browser.storage.local.get("feed")).feed !== false;
    feed.disabled = false;
    feed.onchange = () => this.#save({ feed: feed.checked });
    const gear = document.querySelector("button");
    const details = document.getElementById("details");
    gear.onclick = () => {
      details.hidden = !details.hidden;
      gear.setAttribute("aria-expanded", String(!details.hidden));
    };
    const { enabled, tips } = await this.settings.read();
    this.#toggle.checked = enabled;
    this.#toggle.disabled = false;
    this.#tips.checked = tips;
    this.#toggle.onchange = () => this.#save({ enabled: this.#toggle.checked });
    this.#tips.onchange = () => this.#save({ tips: this.#tips.checked });
    await this.#refresh();
    const timer = setInterval(() => this.#refresh(), 1000);
    window.addEventListener("pagehide", () => clearInterval(timer), {
      once: true,
    });
  }

  async #save(patch) {
    await this.settings.save(patch);
    await this.#refresh();
  }

  async #refresh() {
    const request = ++this.#request;
    const [tab] = await this.tabs.query({ active: true, currentWindow: true });
    const result = tab
      ? await this.tabs
          .sendMessage(tab.id, { type: "status" })
          .catch(() => null)
      : null;
    if (request !== this.#request) return;
    document.getElementById("site").textContent = result?.site ?? "AntiAI";
    const on = this.#toggle.checked;
    document.getElementById("state").textContent = on ? "On" : "Off";
    document.getElementById("count").textContent = result?.count ?? "—";
    const warnings = document.getElementById("warnings");
    warnings.hidden = !result?.warnings;
    warnings.textContent = "Notices on this page · " + (result?.warnings || 0);
    const info = document.getElementById("info");
    info.hidden = !this.#tips.checked;
    info.textContent = this.#hint(on, result);
  }

  #hint(enabled, result) {
    if (!enabled) return "Turn on the filter to hide AI content.";
    if (!result)
      return "Check site access or reload this tab to start filtering.";
    if (!result.count && result.warnings)
      return "Select a notice to review the content.";
    return result.count
      ? "Turn off the filter to restore hidden items."
      : "No items hidden on this page.";
  }
}
new PopupController(
  new globalThis.AntiAI.Settings(browser.storage),
  browser.tabs,
).start();
