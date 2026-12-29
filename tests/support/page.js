"use strict";
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { JSDOM } = require("jsdom");
const manifest = require("../../extension/manifest.json");
const read = (file) =>
  readFileSync(join(__dirname, "../../extension", file), "utf8");

async function page(
  t,
  html,
  enabled = true,
  url = "https://www.google.com/search?q=test",
  optional = false,
  stored = {},
) {
  const { window } = new JSDOM(html, {
    url,
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  t.after(async () => {
    enabled = false;
    await Promise.resolve();
    await change?.({ enabled: { newValue: false } }, "local");
    window.close();
  });
  const listeners = [];
  const change = (changes, area) =>
    Promise.all(listeners.map((fn) => fn(changes, area)));
  let message;
  window.browser = {
    storage: {
      local: {
        get: async () => ({ enabled, extraSites: optional, ...stored }),
      },
      onChanged: { addListener: (fn) => listeners.push(fn) },
    },
    runtime: { onMessage: { addListener: (fn) => (message = fn) } },
  };
  const entry = optional
    ? {
        ...manifest.content_scripts[1],
        js: [
          ...manifest.content_scripts[1].js.slice(0, -1),
          "platforms/assistant-buttons.js",
        ],
      }
    : manifest.content_scripts.find((script) =>
        script.matches.some((pattern) => url.startsWith(pattern.slice(0, -1))),
      );
  for (const css of entry.css) {
    const style = window.document.createElement("style");
    style.textContent = read(css);
    window.document.head.append(style);
  }
  for (const file of entry.js) window.eval(read(file));
  const count = async () => (await message({ type: "status" })).count;
  await count();
  return {
    window,
    stored,
    change,
    status: () => message({ type: "status" }),
    api: window.AntiAI,
    doc: window.document,
    count,
    visible: (selector) =>
      window.getComputedStyle(window.document.querySelector(selector))
        .display !== "none",
    toggle: (value) => {
      enabled = value;
      return change({ enabled: { newValue: value } }, "local");
    },
  };
}

module.exports = { page };
