const { test } = require("node:test");
const assert = require("node:assert/strict");
const { page } = require("./support/page.js");

const open = (t, html, url = "https://example.org/", stored = {}) =>
  page(t, html, true, url, true, stored);
const title = (el) =>
  el.previousElementSibling?.dataset.antiaiWebUi &&
  el.previousElementSibling.querySelector("strong").textContent;
const act = (el) =>
  el.previousElementSibling.querySelector("[data-antiai-action=reveal]");

// Reduced copies of public card markup, captured on 2026-12-29.
const techcrunch = (id, head, cat = "Venture") =>
  `<li class="wp-block-post post type-post"><div class="wp-block-techcrunch-card"><div id="${id}" class="loop-card"><div class="loop-card__content"><div class="loop-card__cat-group"><a class="loop-card__cat" href="/category/x/">${cat}</a></div><h3 class="loop-card__title"><a class="loop-card__title-link" href="/${id}">${head}</a></h3></div></div></div></li>`;
const dev = (id, head, tag = "webdev", comment = "") =>
  `<div id="${id}" class="crayons-story" data-feed-content-id="${id}"><div class="crayons-story__body"><h2 class="crayons-story__title"><a href="/${id}">${head}</a></h2><div class="crayons-story__tags"><a class="crayons-tag" href="/t/${tag}"><span class="crayons-tag__prefix">#</span>${tag}</a></div></div><div class="crayons-comment">${comment}</div></div>`;
const lobsters = (id, head, tag = "web") =>
  `<li id="${id}" class="story"><div class="story_liner"><h2 class="link"><a class="u-url" href="/${id}">${head}</a></h2><ul class="tags"><li><a class="tag" href="/t/${tag}">${tag}</a></li></ul></div></li>`;
const stack = (id, head, tag = "java") =>
  `<div id="${id}" class="s-post-summary" data-post-id="${id}"><h3 class="s-post-summary--content-title"><a href="/q/${id}">${head}</a></h3><div class="s-post-summary--content-excerpt">AI</div><a class="post-tag" rel="tag">${tag}</a></div>`;
const news = (id, head) =>
  `<table><tr class="athing"><td class="title"><span id="${id}" class="titleline"><a href="/${id}">${head}</a></span></td></tr></table>`;
const discourse = (id, head) =>
  `<table><tr class="topic-list-item"><td class="main-link"><span id="${id}" class="link-top-line" role="heading"><a class="title" href="/t/${id}">${head}</a></span></td></tr></table>`;

for (const [site, card] of [
  ["https://techcrunch.com/", techcrunch],
  ["https://dev.to/t/ai", dev],
  ["https://lobste.rs/", lobsters],
  ["https://stackoverflow.com/questions", stack],
  ["https://news.ycombinator.com/", news],
  ["https://meta.discourse.org/latest", discourse],
])
  test(`Adapter ${site}: only the matching card gets a notice, then folds`, async (t) => {
    const p = await open(
      t,
      `<meta name="generator" content="Discourse 3"><main>${card("a1", "How AI agents work")}${card("b2", "How to grow tomatoes")}</main>`,
      site,
    );
    assert.equal((await p.status()).warnings, 1);
    const [a, b] = ["#a1", "#b2"].map((s) => p.doc.querySelector(s));
    assert.equal(title(a), "The headline mentions AI");
    assert.ok(p.visible("#a1") && !title(b));
    p.stored.webTopics = true;
    await p.change({ webTopics: { newValue: true } }, "local");
    assert.equal(await p.count(), 1);
    assert.ok(!p.visible("#a1") && p.visible("#b2") && p.visible("main"));
    await p.toggle(false);
    assert.ok(p.visible("#a1"));
    assert.equal(p.doc.querySelector("[data-antiai-web-ui]"), null);
  });

test("Adapter: AI in a comment, excerpt or author link does not mark the card", async (t) => {
  const p = await open(
    t,
    dev("1", "Growing tomatoes", "garden", "AI is great. Made with AI"),
    "https://dev.to/",
  );
  assert.equal((await p.status()).warnings, 0);
});
test("Adapter: replaced card content is checked again", async (t) => {
  const p = await open(t, dev("1", "Tomatoes"), "https://dev.to/");
  const card = p.doc.querySelector(".crayons-story");
  card.querySelector("h2 a").textContent = "ChatGPT for gardeners";
  await Promise.resolve();
  assert.equal((await p.status()).warnings, 1);
  card.querySelector("h2 a").firstChild.data = "Potatoes";
  await Promise.resolve();
  assert.equal((await p.status()).warnings, 0);
});
test("Adapter: a site category is a topic with its own reason", async (t) => {
  const p = await open(
    t,
    techcrunch("a1", "Startup raises money", "AI") +
      techcrunch("b2", "OpenAI hires", "AI"),
    "https://techcrunch.com/",
  );
  assert.equal((await p.status()).warnings, 2);
  assert.equal(title(p.doc.querySelector("#a1")), "Filed under AI");
  assert.equal(title(p.doc.querySelector("#b2")), "The headline mentions AI");
});
test("Adapter: rules stay on their exact host", async (t) => {
  const p = await open(
    t,
    dev("1", "How AI agents work"),
    "https://notdev.to.example.org/",
  );
  assert.equal((await p.status()).warnings, 0);
});
test("Gallery: only the labeled tile folds, the grid and filters stay", async (t) => {
  const tile = (id, label) =>
    `<div class="tile"><figure id="${id}" data-cy="resource-thumbnail"><a href="/${id}"><img alt="Robot"></a><span><span class="sr-only">${label}</span></span></figure></div>`;
  const p = await open(
    t,
    `<div id="grid"><button data-cy="filter-aiGenerated"><span>AI-generated</span></button>${tile("a", "Generated by AI")}${tile("b", "Premium")}</div>`,
    "https://www.magnific.com/search?query=robot",
  );
  assert.equal(await p.count(), 1);
  assert.ok(!p.visible("#a") && p.visible("#b") && p.visible("#grid"));
});

test("Topic words: names and other languages stay unmarked", async (t) => {
  const plain = [
    "Claude Monet in Paris",
    "NASA Gemini program",
    "Google Cloud pricing",
    "Welcome to community.openai.com",
    "J’ai perdu mon chat",
    "Consigli ai genitori",
    "Windows review",
  ];
  const about = [
    "Anthropic releases new models",
    "Google says it is adding guardrails to Gemini",
    "Как ИИ меняет работу",
    "MCP servers explained",
  ];
  const p = await open(
    t,
    [...plain, ...about]
      .map((x) => `<article><h2><a href="/">${x}</a></h2></article>`)
      .join(""),
  );
  const marked = [...p.doc.querySelectorAll("article")]
    .filter(title)
    .map((x) => x.textContent);
  assert.deepEqual(marked, about);
});
test("Topic: a section heading inside an unrelated article is not the headline", async (t) => {
  const p = await open(
    t,
    "<article><h1>Gardening in 2027</h1><h2>Where AI helps</h2></article>",
  );
  assert.equal((await p.status()).warnings, 0);
});
test("Reason priority does not depend on document order", async (t) => {
  const p = await open(
    t,
    '<article id="a"><span class="badge">Edited with AI</span><h2>AI at work</h2></article><article id="b"><h2>AI at work</h2><span class="badge">Edited with AI</span></article>',
  );
  await p.status();
  for (const id of ["#a", "#b"])
    assert.equal(title(p.doc.querySelector(id)), "Labeled as AI-assisted");
  p.stored.webTopics = true;
  await p.change({ webTopics: { newValue: true } }, "local");
  assert.equal(await p.count(), 2);
  assert.equal(title(p.doc.querySelector("#a")), "The headline mentions AI");
});

test("Forum: a labeled reply folds its own text and keeps the branch", async (t) => {
  const p = await open(
    t,
    `<article id="topic"><h2>Best soil</h2></article>
    <shreddit-comment id="one"><details role="article" open><div id="text" slot="comment">Answer <span class="ai-label">AI-generated</span></div><div><shreddit-comment id="two"><details role="article" open><div slot="comment">Thanks</div></details></shreddit-comment></div></details></shreddit-comment>
    <div class="comment" id="three"><div class="comment-body" id="body"><span class="ai-label">AI-generated</span></div><div class="comment" id="four">Reply</div></div>`,
  );
  assert.equal(await p.count(), 2);
  for (const id of ["#topic", "#one", "#two", "#three", "#four"])
    assert.ok(p.visible(id), id);
  assert.ok(!p.visible("#text") && !p.visible("#body"));
});

test("Chat: Show survives streaming, the next reply still folds", async (t) => {
  const p = await open(
    t,
    '<div role="log"><div id="q" data-message-author-role="user">Hi</div><div id="a" data-message-author-role="assistant"><p>He</p></div></div>',
    "https://chat.example.org/",
  );
  const a = p.doc.querySelector("#a");
  assert.equal(await p.count(), 1);
  act(a).click();
  assert.equal(await p.count(), 0);
  a.firstChild.firstChild.data += "llo";
  a.insertAdjacentHTML("beforeend", '<a href="/source">Source</a>');
  await Promise.resolve();
  assert.equal(await p.count(), 0);
  a.dataset.messageId = "m1";
  await Promise.resolve();
  assert.equal(await p.count(), 0);
  // The app may rebuild the same message. The stable ID keeps it open.
  a.outerHTML = a.outerHTML;
  await Promise.resolve();
  assert.equal(await p.count(), 0);
  p.doc.querySelector("#a").dataset.messageId = "m2";
  await Promise.resolve();
  assert.equal(await p.count(), 1);
  assert.ok(p.visible("#q"));
});

test("Panel explains the match without copying page text", async (t) => {
  const p = await open(
    t,
    '<div id="a" data-message-author-role="assistant">Private words</div>',
  );
  await p.count();
  const panel = p.doc.querySelector("[data-antiai-web-ui=fold]");
  const why = panel.querySelector("[data-antiai-action=explain]");
  const text = panel.querySelector("[data-antiai-details]");
  assert.equal(why.getAttribute("aria-expanded"), "false");
  assert.ok(text.hidden);
  why.click();
  assert.equal(why.getAttribute("aria-expanded"), "true");
  assert.ok(!text.hidden && /Assistant role/.test(text.textContent));
  assert.ok(!/Private/.test(panel.textContent));
  assert.equal(await p.count(), 1);
  assert.equal(p.doc.querySelector("[data-antiai-web-ui=fold]"), panel);
});
test("Status groups matches by reason", async (t) => {
  const p = await open(
    t,
    '<article><span class="badge">AI-generated</span></article><article><span class="badge">AI-generated</span></article><article><h2>AI news</h2></article><button>Ask AI</button>',
  );
  const s = await p.status();
  assert.equal(s.host, "example.org");
  assert.equal(s.paused, false);
  assert.deepEqual(
    [...s.matches].map((m) => [m.reason, m.count, m.hidden]).sort(),
    [
      ["explicit", 2, true],
      ["feature", 1, true],
      ["topic", 1, false],
    ],
  );
});

test("Rule switches act independently", async (t) => {
  const p = await open(
    t,
    '<article id="a"><span class="badge">AI-generated</span></article><div id="b" data-message-author-role="assistant">Hi</div><article id="c"><h2>AI news</h2></article>',
    undefined,
    { webChats: false, webLabels: false },
  );
  let s = await p.status();
  assert.deepEqual([s.count, s.warnings], [0, 2]);
  assert.equal(title(p.doc.querySelector("#a")), "Labeled as AI-generated");
  p.stored.webNotices = false;
  p.stored.webChats = true;
  await p.change({ webNotices: {}, webChats: {} }, "local");
  s = await p.status();
  assert.deepEqual([s.count, s.warnings], [1, 0]);
});

test("Site exception restores this host, survives reload and can be undone", async (t) => {
  const html =
    '<article id="a"><span class="badge">AI-generated</span></article>';
  const p = await open(t, html);
  assert.equal(await p.count(), 1);
  p.stored.siteExceptions = ["example.org"];
  await p.change({ siteExceptions: {} }, "local");
  assert.equal(await p.count(), 0);
  assert.ok(p.visible("#a") && (await p.status()).paused);
  assert.equal(p.doc.querySelector("[data-antiai-web-ui]"), null);
  p.doc.body.insertAdjacentHTML("beforeend", html);
  assert.equal(await p.count(), 0);
  const again = await open(t, html, undefined, p.stored);
  assert.equal(await again.count(), 0);
  const sub = await open(t, html, "https://sub.example.org/", p.stored);
  assert.equal(await sub.count(), 1);
  p.stored.siteExceptions = [];
  await p.change({ siteExceptions: {} }, "local");
  assert.equal(await p.count(), 2);
});
test("Revoked access restores the page, a new grant filters it again", async (t) => {
  const p = await open(
    t,
    '<article id="a"><span class="badge">AI-generated</span></article>',
  );
  assert.equal(await p.count(), 1);
  p.stored.extraSites = false;
  await p.change({ extraSites: {} }, "local");
  assert.equal(await p.count(), 0);
  assert.ok(p.visible("#a"));
  p.stored.extraSites = true;
  await p.change({ extraSites: {} }, "local");
  assert.equal(await p.count(), 1);
});

test("Incremental scan: equals a full scan and touches only changed cards", async (t) => {
  const card = (i) =>
    `<article id="c${i}"><h2><a href="/${i}">${i % 2 ? "AI story" : "Garden story"} ${i}</a></h2>${i % 5 ? "" : '<span class="badge">Made with AI</span>'}</article>`;
  const p = await open(
    t,
    `<main>${Array.from({ length: 200 }, (_, i) => card(i)).join("")}</main>`,
  );
  const first = await p.status();
  assert.deepEqual([first.count, first.warnings], [40, 80]);
  const main = p.doc.querySelector("main");
  let reads = 0;
  const original = p.window.Element.prototype.closest;
  p.window.Element.prototype.closest = function (s) {
    reads++;
    return original.call(this, s);
  };
  main.insertAdjacentHTML("beforeend", card(201) + card(205));
  main.querySelector("#c0").remove();
  main.querySelector("#c2 a").textContent = "ChatGPT";
  await Promise.resolve();
  const s = await p.status();
  p.window.Element.prototype.closest = original;
  assert.ok(reads < 200, "closest calls: " + reads);
  assert.deepEqual([s.count, s.warnings], [40, 82]);
  assert.equal(
    p.doc.querySelectorAll("[data-antiai-web-ui]").length,
    s.count + s.warnings,
  );
  await p.toggle(false);
  await p.toggle(true);
  const full = await p.status();
  assert.deepEqual([full.count, full.warnings], [s.count, s.warnings]);
});
test("Structured data added later still reaches existing media", async (t) => {
  const p = await open(t, '<img id="a" src="/a.jpg">');
  assert.equal(await p.count(), 0);
  p.doc.body.insertAdjacentHTML(
    "beforeend",
    '<script type="application/ld+json">{"contentUrl":"/a.jpg","digitalSourceType":"trainedAlgorithmicMedia"}</script>',
  );
  await Promise.resolve();
  assert.equal(await p.count(), 1);
});
test("Mastodon: a hashtag button marks one post, the text of others does not", async (t) => {
  const post = (id, tag) =>
    `<article><article id="${id}"><p>aiart</p><button type="button" aria-haspopup="menu"><span>#${tag}</span></button></article></article>`;
  const p = await open(
    t,
    `<div role="feed">${post("a", "AIart")}${post("b", "photo")}</div>`,
    "https://mastodon.social/tags/aiart",
  );
  assert.equal((await p.status()).warnings, 1);
  assert.equal(
    title(p.doc.querySelector("#a")),
    "Tags mention an AI generator",
  );
});
