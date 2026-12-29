const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { page } = require("./support/page.js");

const open = (t, html, url = "https://example.org/", stored = {}) =>
  page(t, html, true, url, true, stored);
const label = '<span class="ai-label">AI-generated</span>';
const post = (id) => `<article id="${id}">${label}</article>`;
const frames = (p, n) =>
  new Promise((done) => {
    const next = () => (n-- ? p.window.requestAnimationFrame(next) : done());
    next();
  });
const inserts = (p) => {
  let count = 0;
  const watch = new p.window.MutationObserver((records) => {
    for (const r of records)
      for (const n of r.addedNodes) if (n.dataset?.antiaiWebUi) count++;
  });
  watch.observe(p.doc, { childList: true, subtree: true });
  return () => count;
};

test("A changed HTML comment does not stop later scans", async (t) => {
  const p = await open(t, "<main><!--$?--></main>");
  await p.count();
  p.doc.querySelector("main").firstChild.data = "$";
  await frames(p, 2);
  p.doc.querySelector("main").insertAdjacentHTML("beforeend", post("a"));
  assert.equal(await p.count(), 1);
});
test("Two matches inside one link keep stable panels", async (t) => {
  const p = await open(
    t,
    '<a href="/"><img alt="AI-generated image"><img alt="AI-generated image"></a>',
  );
  await p.count();
  const count = inserts(p);
  p.doc.body.append("text");
  await frames(p, 12);
  assert.equal(count(), 0);
  assert.equal((await p.status()).warnings, 2);
});
test("Access revoked and granted again on a built-in site rereads the page", async (t) => {
  const p = await page(t, post("a"), true, "https://www.reddit.com/", false, {
    extraSites: true,
  });
  assert.equal(await p.count(), 1);
  p.stored.extraSites = false;
  await p.change({ extraSites: {} }, "local");
  assert.equal(await p.count(), 0);
  p.doc.body.insertAdjacentHTML("beforeend", post("b"));
  await frames(p, 2);
  p.stored.extraSites = true;
  await p.change({ extraSites: {} }, "local");
  assert.equal(await p.count(), 2);
});
test("A class added later is read, unrelated class changes are ignored", async (t) => {
  const p = await open(
    t,
    '<article id="a"><span id="s">AI-generated</span></article><div id="b"><span class="ai-badge">AI-generated</span></div>',
  );
  assert.equal(await p.count(), 0);
  p.doc.querySelector("#s").className = "ai-badge";
  p.doc.querySelector("#b").className = "post";
  assert.equal(await p.count(), 2);
  p.doc.querySelector("#b").className = "";
  assert.equal(await p.count(), 1);
});
test("The image URL chosen by the browser is matched after loading", async (t) => {
  const p = await open(
    t,
    '<script type="application/ld+json">{"contentUrl":"/big.jpg","digitalSourceType":"trainedAlgorithmicMedia"}</script><img id="a" src="/small.jpg" srcset="/big.jpg 2x">',
  );
  assert.equal(await p.count(), 0);
  const img = p.doc.querySelector("#a");
  Object.defineProperty(img, "currentSrc", {
    value: "https://example.org/big.jpg",
  });
  img.dispatchEvent(new p.window.Event("load"));
  await frames(p, 2);
  assert.equal(await p.count(), 1);
});
test("A restored page snapshot has no dead panels and no locked content", async (t) => {
  const p = await open(t, `<main>${post("a")}</main>`);
  assert.equal(await p.count(), 1);
  const copy = p.doc.querySelector("main").cloneNode(true);
  copy.id = "copy";
  p.doc.body.append(copy.cloneNode(true));
  assert.equal(await p.count(), 2);
  assert.equal(p.doc.querySelectorAll("[data-antiai-web-ui]").length, 2);
  await p.toggle(false);
  p.doc.querySelector("main").replaceWith(copy);
  assert.ok(p.visible("#copy article"));
  assert.ok(!p.visible("#copy [data-antiai-web-ui]"));
});
test("A subject tag about AI-generated content does not hide an article", async (t) => {
  const p = await open(
    t,
    '<article id="a"><h2>Court rules on copyright</h2><a rel="tag">AI-generated content</a></article>',
  );
  const s = await p.status();
  assert.deepEqual([s.count, s.warnings], [0, 1]);
});
test("A badge folds its own card, not the page article around the grid", async (t) => {
  const card = (id, badge) =>
    `<div class="card" id="${id}"><img alt="Photo"><div class="meta"><span class="badge">${badge}</span></div><div class="meta">5 min</div></div>`;
  const p = await open(
    t,
    `<article id="shop"><h1>Shop</h1>${card("a", "AI-generated")}${card("b", "New")}</article><article id="c"><h2>Mars</h2><div class="meta"><span class="badge">AI-generated</span></div><div class="meta">5 min</div></article>`,
  );
  assert.equal(await p.count(), 2);
  assert.ok(p.visible("#shop") && p.visible("#b"));
  assert.ok(!p.visible("#a") && !p.visible("#c"));
});
test("A labeled post with comments gets a notice and stays open", async (t) => {
  const p = await open(
    t,
    `<div class="post" id="a">${label}<p>Text</p><div class="comment">Hi</div></div>`,
  );
  const s = await p.status();
  assert.deepEqual([s.count, s.warnings], [0, 1]);
});
test("An opened reply does not open a reply with the same ID in another chat", async (t) => {
  const reply =
    '<div data-message-author-role="assistant" data-message-id="1">Hi</div>';
  const p = await open(
    t,
    `<main>${reply}</main>`,
    "https://example.org/chat/1",
  );
  await p.count();
  p.doc.querySelector("[data-antiai-action=reveal]").click();
  assert.equal(await p.count(), 0);
  p.window.history.pushState({}, "", "/chat/2");
  p.doc.querySelector("main").innerHTML = reply;
  assert.equal(await p.count(), 1);
});
test("An assistant wrapper around one message folds, a wrapper with a question does not", async (t) => {
  const p = await open(
    t,
    '<div id="a" data-author-role="assistant"><div data-message-id="7">Hi</div></div><div id="b" data-author-role="assistant"><div data-message-id="8">Hi</div><div data-message-id="9">Hi</div></div>',
  );
  assert.equal(await p.count(), 1);
  assert.ok(!p.visible("#a") && p.visible("#b"));
});
test("A page that keeps deleting the panel gets its content back", async (t) => {
  const p = await open(t, post("a"));
  await p.count();
  const count = inserts(p);
  new p.window.MutationObserver(() =>
    p.doc.querySelectorAll("[data-antiai-web-ui]").forEach((n) => n.remove()),
  ).observe(p.doc.body, { childList: true, subtree: true });
  p.doc.querySelector("[data-antiai-web-ui]").remove();
  await frames(p, 30);
  assert.ok(count() < 10, "inserts: " + count());
  assert.ok(p.visible("#a"));
});

test("Background: overlapping permission events register one script", async () => {
  const events = [];
  const on = { addListener: (fn) => events.push(fn) };
  let scripts = [];
  const tick = () => new Promise((r) => setTimeout(r, 2));
  const saved = {};
  const browser = {
    permissions: {
      contains: async () => (await tick(), true),
      onAdded: on,
      onRemoved: on,
    },
    scripting: {
      getRegisteredContentScripts: async () => (await tick(), scripts),
      updateContentScripts: async (c) => (scripts = c),
      registerContentScripts: async (c) => {
        await tick();
        if (scripts.length) throw new Error("Duplicate script");
        scripts = c;
      },
    },
    runtime: {
      getManifest: () => require("../extension/manifest.json"),
      onInstalled: on,
      onStartup: on,
    },
    storage: { local: { set: async (v) => Object.assign(saved, v) } },
  };
  const code = readFileSync(
    join(__dirname, "../extension/background.js"),
    "utf8",
  );
  new Function("browser", code)(browser);
  await Promise.all(events.map((fn) => fn()));
  assert.equal(scripts.length, 1);
  assert.equal(saved.extraSites, true);
  const web = browser.runtime.getManifest().content_scripts[1].js;
  for (const file of scripts[0].js.slice(0, -1)) assert.ok(web.includes(file));
});
