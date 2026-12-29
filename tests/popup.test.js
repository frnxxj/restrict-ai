const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { JSDOM } = require("jsdom");
const read = (file) =>
  readFileSync(join(__dirname, "../extension", file), "utf8");

const settle = async () => {
  for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r));
};

async function popup(t, { data = {}, status = null, access = true } = {}) {
  const { window } = new JSDOM(read("popup/popup.html"), {
    url: "https://extension.test/popup/popup.html",
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  const state = { data: structuredClone(data), status, access, tick: null };
  window.setInterval = (fn) => ((state.tick = fn), 1);
  window.clearInterval = () => {};
  t.after(() => window.close());
  window.browser = {
    runtime: { getManifest: () => ({ version: "0.9.0" }) },
    storage: {
      local: {
        get: async (keys) =>
          structuredClone(
            Object.fromEntries(
              [keys]
                .flat()
                .filter((key) => key in state.data)
                .map((key) => [key, state.data[key]]),
            ),
          ),
        set: async (patch) => {
          Object.assign(state.data, structuredClone(patch));
        },
      },
      onChanged: { addListener() {}, removeListener() {} },
    },
    permissions: {
      contains: async () => state.access,
      request: async () => (state.access = true),
      remove: async () => !(state.access = false),
    },
    tabs: {
      query: async () => [{ id: 1 }],
      sendMessage: async () => {
        if (!state.status) throw new Error("no content script");
        return structuredClone(state.status);
      },
    },
  };
  for (const file of [
    "shared/reasons.js",
    "shared/settings.js",
    "popup/popup.js",
  ])
    window.eval(read(file));
  await settle();
  const doc = window.document;
  const $ = (id) => doc.getElementById(id);
  return {
    state,
    doc,
    $,
    async tick() {
      state.tick();
      await settle();
    },
    async click(el) {
      el.click();
      await settle();
    },
    shown(el) {
      for (; el?.nodeType === 1; el = el.parentElement)
        if (el.hidden) return false;
      return true;
    },
  };
}

const status = (extra = {}) => ({
  count: 2,
  site: "Web filter",
  warnings: 1,
  host: "a.test",
  paused: false,
  matches: [
    { reason: "explicit", count: 2, hidden: true },
    { reason: "topic", count: 1, hidden: false },
  ],
  ...extra,
});

test("site switch saves an exception and leaves the global switch on", async (t) => {
  const p = await popup(t, { status: status() });
  const site = p.$("siteFilter");
  assert.ok(p.shown(site));
  assert.equal(site.getAttribute("role"), "switch");
  assert.ok(site.checked);
  assert.equal(site.closest("label").textContent.trim(), "Filter on a.test");
  await p.click(site);
  assert.deepEqual(p.state.data.siteExceptions, ["a.test"]);
  assert.ok(!site.checked);
  assert.ok(p.$("toggle").checked);
  assert.notEqual(p.state.data.enabled, false);
  assert.equal(p.$("info").textContent, "AntiAI is off on this site.");
  await p.click(site);
  assert.deepEqual(p.state.data.siteExceptions, []);
  assert.ok(site.checked);
});

test("site switch works while the global switch is off", async (t) => {
  const p = await popup(t, { data: { enabled: false }, status: status() });
  const site = p.$("siteFilter");
  assert.ok(site.checked && !site.disabled);
  await p.click(site);
  assert.deepEqual(p.state.data.siteExceptions, ["a.test"]);
  assert.equal(p.state.data.enabled, false);
  assert.ok(!p.$("toggle").checked);
});

test("an old tab without host or matches does not break the popup", async (t) => {
  const p = await popup(t, {
    status: { count: 3, site: "Google", warnings: 0 },
  });
  assert.equal(p.$("count").textContent, "3");
  assert.ok(!p.shown(p.$("siteFilter")));
  assert.ok(!p.shown(p.$("found")));
});

test("hidden labels and blocks are not forced visible by CSS", () => {
  assert.match(
    read("popup/popup.css"),
    /\[hidden\]\s*\{\s*display:\s*none\s*!important/,
  );
});

test("reasons are listed outside live regions and unknown ones skipped", async (t) => {
  const p = await popup(t, {
    status: status({
      matches: [
        { reason: "toString", count: 9, hidden: true },
        { reason: "nope", count: 9, hidden: true },
        null,
        { reason: "explicit", count: 2, hidden: true },
        { reason: "topic", count: 1, hidden: false },
      ],
    }),
  });
  const rows = [...p.$("reasons").children];
  assert.equal(rows.length, 2);
  assert.ok(p.shown(p.$("found")));
  assert.equal(p.$("reasons").closest("[aria-live]"), null);
  const summary = rows[0].querySelector("details > summary").textContent;
  for (const part of ["2", "Labeled as AI-generated", "Explicit label"])
    assert.ok(summary.includes(part), part);
  assert.match(summary, /hidden/);
  assert.match(rows[1].querySelector("summary").textContent, /notice/);
  assert.match(rows[0].querySelector("details p").textContent, /attached/);
});

test("unchanged data keeps the same rows, changed counts keep them open", async (t) => {
  const p = await popup(t, { status: status() });
  const row = p.$("reasons").firstElementChild;
  const details = row.querySelector("details");
  const summary = row.querySelector("summary");
  details.open = true;
  summary.focus();
  let mutations = 0;
  const observer = new p.doc.defaultView.MutationObserver(
    (list) => (mutations += list.length),
  );
  observer.observe(p.doc.querySelector("main"), {
    subtree: true,
    childList: true,
    characterData: true,
  });
  await p.tick();
  assert.equal(mutations, 0);
  assert.equal(p.$("reasons").firstElementChild, row);

  p.state.status = status({
    matches: [
      { reason: "source", count: 1, hidden: true },
      { reason: "explicit", count: 5, hidden: true },
    ],
  });
  await p.tick();
  const rows = [...p.$("reasons").children];
  assert.equal(rows.length, 2);
  assert.equal(rows[1], row);
  assert.ok(details.open);
  assert.equal(p.doc.activeElement, summary);
  assert.ok(summary.textContent.includes("5"));

  p.state.status = status({ matches: [] });
  await p.tick();
  assert.ok(!p.shown(p.$("found")));
});

test("exceptions can be removed from settings", async (t) => {
  const p = await popup(t, {
    data: { siteExceptions: ["<b>x</b>", "b.test"] },
  });
  await p.click(p.$("settings"));
  assert.ok(p.shown(p.$("exceptions")));
  assert.equal(p.$("exceptionList").querySelector("b"), null);
  const button = p.doc.querySelector('[aria-label="Filter b.test again"]');
  await p.tick();
  assert.ok(button.isConnected);
  await p.click(button);
  assert.deepEqual(p.state.data.siteExceptions, ["<b>x</b>"]);
  assert.equal(p.$("exceptionList").children.length, 1);
  await p.click(p.$("exceptionList").querySelector("button"));
  assert.ok(!p.shown(p.$("exceptions")));
});

test("web rule types default on and are saved", async (t) => {
  const p = await popup(t, { data: { webChats: false } });
  const [labels, chats, notices] = ["webLabels", "webChats", "webNotices"].map(
    p.$,
  );
  assert.deepEqual(
    [labels.checked, chats.checked, notices.checked],
    [true, false, true],
  );
  assert.equal(
    labels.closest("label").textContent.trim().replace(/\s+/g, " "),
    "Collapse labeled content",
  );
  assert.ok(![labels, chats, notices].some((el) => el.disabled));
  await p.click(labels);
  await p.click(chats);
  await p.click(notices);
  assert.equal(p.state.data.webLabels, false);
  assert.equal(p.state.data.webChats, true);
  assert.equal(p.state.data.webNotices, false);
});

test("web rule types need the optional site access", async (t) => {
  const p = await popup(t, { access: false });
  const ids = ["webTopics", "webLabels", "webChats", "webNotices"];
  assert.ok(ids.every((id) => p.$(id).disabled));
  await p.click(p.$("extra"));
  assert.ok(ids.every((id) => !p.$(id).disabled));
  await p.click(p.$("extra"));
  assert.ok(ids.every((id) => p.$(id).disabled));
});
test("focus moves to the next site after an exception is removed", async (t) => {
  const p = await popup(t, { data: { siteExceptions: ["a.test", "b.test"] } });
  await p.click(p.$("settings"));
  await p.click(p.doc.querySelector('[aria-label="Filter a.test again"]'));
  assert.equal(
    p.doc.activeElement.getAttribute("aria-label"),
    "Filter b.test again",
  );
  await p.click(p.doc.querySelector('[aria-label="Filter b.test again"]'));
  assert.equal(p.doc.activeElement.id, "settings");
});
