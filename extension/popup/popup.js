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
    const on = this.#toggle.checked;
    document.getElementById("state").textContent = on ? "Включён" : "Выключен";
    document.getElementById("count").textContent = result?.count ?? "—";
    const info = document.getElementById("info");
    info.hidden = !this.#tips.checked;
    info.textContent = this.#hint(on, result);
  }

  #hint(enabled, result) {
    if (!enabled) return "Включите фильтр, чтобы скрывать обзоры и вкладку «Режим ИИ».";
    if (!result)
      return "Откройте результаты поиска Google или обновите вкладку после установки.";
    return result.count
      ? "Выключите фильтр, чтобы вернуть скрытые элементы."
      : "На этой странице нет скрытых элементов.";
  }
}
new PopupController(
  new globalThis.AntiAI.Settings(browser.storage),
  browser.tabs,
).start();
