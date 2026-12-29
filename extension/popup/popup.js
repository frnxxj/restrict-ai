"use strict";
class PopupController {
  #request = 0;
  #toggle = document.getElementById("toggle");
  #tips = document.getElementById("tips");
  #siteFilter = document.getElementById("siteFilter");
  #host = "";
  #exceptions = "[]";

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
    const webOnly = [webTopics];
    for (const key of ["webLabels", "webChats", "webNotices"]) {
      const box = document.getElementById(key);
      box.checked = (await browser.storage.local.get(key))[key] !== false;
      box.onchange = () => this.#save({ [key]: box.checked });
      webOnly.push(box);
    }
    const allowWeb = () => {
      for (const box of webOnly) box.disabled = !extra.checked;
    };
    const access = { origins: ["https://*/*"] };
    extra.checked = await browser.permissions.contains(access);
    extra.disabled = false;
    allowWeb();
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
        allowWeb();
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
    this.#siteFilter.onchange = async () => {
      // Drop a poll that started with the old list.
      this.#request++;
      await this.settings.setSitePaused(this.#host, !this.#siteFilter.checked);
      await this.#refresh();
    };
    const gear = document.getElementById("settings");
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
    const stored = (await browser.storage.local.get("siteExceptions"))
      .siteExceptions;
    if (request !== this.#request) return;
    const exceptions = Array.isArray(stored) ? stored : [];
    // Storage is newer than the tab's answer right after a change.
    const host = typeof result?.host === "string" ? result.host : "";
    const paused = host !== "" && exceptions.includes(host);
    this.#host = host;
    this.#siteFilter.checked = !paused;
    document.getElementById("siteRow").hidden = !host;
    this.#text("siteLabel", "Filter on " + host);
    this.#text("site", result?.site ?? "AntiAI");
    const on = this.#toggle.checked;
    this.#text("state", on ? "On" : "Off");
    this.#text("count", result?.count ?? "—");
    document.getElementById("warnings").hidden = !result?.warnings;
    this.#text("warnings", "Notices on this page · " + (result?.warnings || 0));
    document.getElementById("info").hidden = !this.#tips.checked;
    this.#text("info", this.#hint(on, paused, result));
    this.#showReasons(result?.matches);
    this.#showExceptions(exceptions);
  }

  #text(id, value) {
    this.#write(document.getElementById(id), value);
  }

  // Rewriting equal text would make screen readers repeat it every second.
  #write(node, value) {
    if (node.textContent !== String(value)) node.textContent = value;
  }

  #showReasons(matches) {
    const { Reasons } = globalThis.AntiAI;
    const known = (Array.isArray(matches) ? matches : []).filter(
      (match) => match && Object.hasOwn(Reasons, match.reason),
    );
    document.getElementById("found").hidden = !known.length;
    const list = document.getElementById("reasons");
    // Update rows in place so that focus and open details survive.
    const old = [...list.children];
    const open = new Set(
      old
        .filter((row) => row.querySelector("details").open)
        .map((row) => row.dataset.reason),
    );
    const rows = known.map(({ reason, count, hidden }) => {
      const key = reason + (hidden ? " hidden" : " notice");
      let row = old.find((item) => item.dataset.key === key);
      if (!row) {
        row = this.#reasonRow(reason, hidden);
        row.dataset.key = key;
        row.querySelector("details").open = open.has(reason);
      }
      this.#write(row.querySelector(".count"), count);
      return row;
    });
    for (const row of old) if (!rows.includes(row)) row.remove();
    // Insert from the end, leaving rows that are already in order untouched.
    let next = null;
    for (const row of rows.reverse()) {
      if (row.parentNode !== list || row.nextSibling !== next)
        list.insertBefore(row, next);
      next = row;
    }
  }

  #reasonRow(reason, hidden) {
    const { title, kind, detail } = globalThis.AntiAI.Reasons[reason];
    const element = (tag, text = "", className = "") => {
      const node = document.createElement(tag);
      node.textContent = text;
      node.className = className;
      return node;
    };
    const row = element("li", "", hidden ? "" : "notice");
    row.dataset.reason = reason;
    const details = element("details");
    const summary = element("summary");
    const status = kind + " · " + (hidden ? "hidden" : "notice");
    summary.append(
      element("span", "", "count"),
      element("span", title),
      element("span", status, "meta"),
    );
    details.append(summary, element("p", detail));
    row.append(details);
    return row;
  }

  #showExceptions(sites) {
    const signature = JSON.stringify(sites);
    if (signature === this.#exceptions) return;
    this.#exceptions = signature;
    document.getElementById("exceptions").hidden = !sites.length;
    document.getElementById("exceptionList").replaceChildren(
      ...sites.map((host) => {
        const row = document.createElement("li");
        const name = document.createElement("span");
        const remove = document.createElement("button");
        name.textContent = host;
        remove.type = "button";
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", `Filter ${host} again`);
        remove.onclick = async () => {
          this.#request++;
          const index = sites.indexOf(host);
          await this.settings.setSitePaused(host, false);
          await this.#refresh();
          const left = document.querySelectorAll("#exceptionList button");
          (
            left[Math.min(index, left.length - 1)] ||
            document.getElementById("settings")
          ).focus();
        };
        row.append(name, remove);
        return row;
      }),
    );
  }

  #hint(enabled, paused, result) {
    if (!enabled) return "Turn on the filter to hide AI content.";
    if (paused) return "AntiAI is off on this site.";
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
