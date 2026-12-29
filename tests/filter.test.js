const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { JSDOM } = require("jsdom");
const manifest = require("../extension/manifest.json");
const read = (file) =>
  readFileSync(join(__dirname, "../extension", file), "utf8");

async function page(
  t,
  html,
  enabled = true,
  url = "https://www.google.com/search?q=test",
  optional = false,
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
      local: { get: async () => ({ enabled, extraSites: optional }) },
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

test("Russian and English cards are reversible, ordinary results stay visible", async (t) => {
  const p = await page(
    t,
    '<div data-mcpr id="ru"><h1>Обзор от ИИ</h1></div><section id="en"><h2>AI Overview</h2></section><div data-mcpr id="link"><a href="#"><span>AI Overview</span></a></div>',
  );
  assert.equal(await p.count(), 2);
  assert.ok(!p.visible("#ru") && !p.visible("#en") && p.visible("#link"));
  p.toggle(false);
  assert.equal(await p.count(), 0);
  assert.ok(p.visible("#ru") && p.visible("#en"));
});

test("disabled at startup, nested matches counted once", async (t) => {
  const p = await page(
    t,
    "<div data-mcpr><div data-mcpr><span>AI Overview</span></div></div>",
    false,
  );
  assert.equal(await p.count(), 0);
  p.toggle(true);
  assert.equal(await p.count(), 1);
});

test("dynamic insertion, reuse and removal", async (t) => {
  const p = await page(t, "<main></main>");
  const card = p.doc.createElement("section");
  card.innerHTML = "<h2>AI Overview</h2>";
  p.doc.body.append(card);
  await Promise.resolve();
  assert.equal(await p.count(), 1);
  card.firstChild.textContent = "Other";
  await Promise.resolve();
  assert.equal(await p.count(), 0);
  assert.ok(p.visible("section"));
  card.firstChild.setAttribute("aria-label", "Обзор от ИИ");
  await Promise.resolve();
  assert.equal(await p.count(), 1);
  card.remove();
  await Promise.resolve();
  assert.equal(await p.count(), 0);
});

test("containers with ordinary results are protected", async (t) => {
  const p = await page(
    t,
    '<div id="search" data-mcpr><h1>AI Overview</h1></div><section><h2>AI Overview</h2><div class="tF2Cxc">Result</div></section>',
  );
  assert.equal(await p.count(), 0);
});

test("two detectors share one action without repeated DOM writes", async (t) => {
  const { api, doc } = await page(t, "<article></article>");
  const target = doc.querySelector("article");
  const calls = [];
  const engine = new api.FilterEngine(
    [{ detect: () => [target] }, { detect: () => [target] }],
    {
      apply: (el) => calls.push(["apply", el]),
      restore: (el) => calls.push(["restore", el]),
    },
  );
  engine.scan(doc);
  engine.scan(doc);
  assert.equal(engine.count, 1);
  engine.clear();
  engine.clear();
  assert.deepEqual(calls, [
    ["apply", target],
    ["restore", target],
  ]);
});

test("AI Mode disappears with its tab wrapper, leaving other tabs and results", async (t) => {
  const p = await page(
    t,
    `<div id="hdtb"><ul>
    <li id="mode"><a href="/search?q=x&udm=50"><span>Режим ИИ</span></a></li>
    <li id="all"><a href="/search?q=x">Все</a></li>
    <li id="images"><a href="/search?q=x&udm=2">Картинки</a></li>
    </ul></div><a id="result" href="https://example.org/search?udm=50">Режим ИИ</a>`,
  );
  assert.equal(await p.count(), 1);
  assert.ok(!p.visible("#mode"));
  for (const id of ["#all", "#images", "#result", "#hdtb"])
    assert.ok(p.visible(id));
  p.toggle(false);
  assert.ok(p.visible("#mode"));
});

test("dynamically rendered AI Mode and changing tab URLs", async (t) => {
  const p = await page(t, '<nav><a href="/search?udm=2">Другие</a></nav>');
  const nav = p.doc.querySelector("nav");
  nav.insertAdjacentHTML(
    "beforeend",
    '<button role="tab" aria-label="AI Mode"></button>',
  );
  nav.firstChild.href = "/search?udm=50";
  await Promise.resolve();
  assert.equal(await p.count(), 2);
  nav.firstChild.href = "/search?udm=500";
  await Promise.resolve();
  assert.equal(await p.count(), 1);
  assert.ok(p.visible("nav a"));
});
[
  [
    "www.youtube.com/watch?v=test",
    "<yt-ai-search-result-section-renderer>Summary</yt-ai-search-result-section-renderer>",
  ],
  ["www.bing.com/search?q=test", '<div id="copans_container">Copilot</div>'],
  [
    "duckduckgo.com/?q=test",
    '<button data-testid="aichat-button">Duck.ai</button>',
  ],
  ["search.brave.com/search?q=test", '<div id="llm-snippet">Answer</div>'],
  ["www.reddit.com/search/?q=test", '<a id="answers-nav-button">Answers</a>'],
  ["x.com/home", '<nav><a href="/i/grok">Grok</a></nav>'],
  [
    "yandex.ru/search/?text=test",
    '<a class="HeaderNav-Tab" href="//yandex.ru/alice?q=test">Алиса AI</a>',
  ],
].forEach(([address, widget]) => {
  test(address + " hides only the site widget and restores it", async (t) => {
    const p = await page(
      t,
      widget +
        '<article><a href="/story">Grok Copilot Duck.ai Алиса AI</a></article>',
      true,
      "https://" + address,
    );
    assert.equal(await p.count(), 1);
    assert.ok(p.visible("article a"));
    p.toggle(false);
    assert.equal(p.doc.querySelectorAll("[data-antiai-overview]").length, 0);
    p.toggle(true);
    assert.equal(await p.count(), 1);
  });
});
test("optional mode ignores articles, links, forms and unrelated controls", async (t) => {
  const p = await page(
    t,
    `<button id="ask">Спросить ИИ</button><button aria-label="Ask AI"></button>
  <a>Ask AI</a><article><button>Ask AI</button></article><form><button>Ask AI</button></form>
  <button>Learn to ask AI</button><button aria-expanded="true">AI Assistant</button>`,
    true,
    "https://example.org/",
    true,
  );
  assert.equal(await p.count(), 2);
  assert.ok(!p.visible("#ask"));
  p.toggle(false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(p.visible("#ask"));
});
test("YouTube badge hides its card but not a title or a camera label", async (t) => {
  const p = await page(
    t,
    `<ytd-rich-item-renderer id="marked"><yt-badge-shape>Создано с помощью ИИ</yt-badge-shape></ytd-rich-item-renderer><ytd-video-renderer id="plain"><h3>Made with AI</h3><yt-badge-shape>Снято на камеру</yt-badge-shape></ytd-video-renderer>`,
    true,
    "https://www.youtube.com/",
  );
  assert.equal(await p.count(), 1);
  assert.ok(p.visible("#plain") && !p.visible("#marked"));
  p.toggle(false);
  assert.ok(p.visible("#marked"));
});
test("Watch page pauses a marked video, restores on reuse and ignores recommendations", async (t) => {
  const p = await page(
    t,
    `<ytd-watch-flexy><div id="player"><video></video></div><ytd-watch-metadata><yt-list-item-view-model><span>Снято на камеру</span></yt-list-item-view-model></ytd-watch-metadata><div id="related"><ytd-compact-video-renderer><yt-badge-shape>Made with AI</yt-badge-shape></ytd-compact-video-renderer></div></ytd-watch-flexy>`,
    true,
    "https://www.youtube.com/watch?v=test",
  );
  assert.ok(p.visible("#player"));
  const video = p.doc.querySelector("video");
  let pauses = 0;
  video.pause = () => pauses++;
  Object.defineProperty(video, "paused", { value: false });
  const label = p.doc.querySelector("span");
  label.textContent = "Made with AI";
  await Promise.resolve();
  assert.equal(await p.count(), 2);
  assert.ok(
    p.visible("#player") &&
      p.doc.querySelector("#player [data-antiai-spoiler]"),
  );
  assert.equal(pauses, 1);
  video.dispatchEvent(new p.doc.defaultView.Event("play"));
  assert.equal(pauses, 2);
  label.textContent = "Captured with a camera";
  await Promise.resolve();
  assert.equal(await p.count(), 1);
  assert.ok(p.visible("#player"));
  video.dispatchEvent(new p.doc.defaultView.Event("play"));
  assert.equal(pauses, 2);
});
for (const [site, badge] of [
  ["www.tiktok.com", '<span data-e2e="aigc-label">AI-generated</span>'],
  ["www.instagram.com", "<header><span>AI info</span></header>"],
]) {
  test(site + " keeps photos and captions visible", async (t) => {
    const p = await page(
      t,
      `<article id="marked"><video></video>${badge}</article><article id="photo">${badge}</article><article id="caption"><video></video><figcaption>Made with AI</figcaption></article>`,
      true,
      "https://" + site + "/",
    );
    assert.equal(await p.count(), 1);
    assert.ok(
      !p.visible("#marked") && p.visible("#photo") && p.visible("#caption"),
    );
  });
}
for (const [text, aria] of [
  ["ИИ", "ИИ: контент создан с помощью ИИ"],
  ["AI", "AI: Content was made with AI"],
]) {
  test("YouTube title-row badge: " + text, async (t) => {
    const p = await page(
      t,
      `<ytd-watch-flexy><div id="player"><video></video></div><ytd-watch-metadata>
    <div id="title"><h1>Made with AI</h1><ytd-badge-supported-renderer>
    <yt-metadata-badge-renderer><badge-shape role="img"><div class="ytBadgeShapeText">${text}</div></badge-shape></yt-metadata-badge-renderer>
    </ytd-badge-supported-renderer></div></ytd-watch-metadata></ytd-watch-flexy>`,
      true,
      "https://www.youtube.com/watch?v=test",
    );
    assert.ok(p.visible("#player"));
    const badge = p.doc.querySelector("badge-shape");
    badge.setAttribute("aria-label", aria);
    await Promise.resolve();
    assert.equal(await p.count(), 1);
    assert.ok(
      p.visible("#player") &&
        p.doc.querySelector("#player [data-antiai-spoiler]"),
    );
    badge.remove();
    await Promise.resolve();
    assert.equal(await p.count(), 0);
    assert.ok(p.visible("#player"));
  });
}
test("confirmed watch ID hides only the matching card in the same document", async (t) => {
  const p = await page(
    t,
    `<ytd-watch-flexy video-id="test"><div id="player"></div><ytd-watch-metadata><badge-shape aria-label="AI: Content was made with AI">AI</badge-shape></ytd-watch-metadata></ytd-watch-flexy>`,
    true,
    "https://www.youtube.com/watch?v=test",
  );
  p.doc.body.innerHTML =
    '<ytd-video-renderer id="known"><a href="/watch?v=test">Known</a></ytd-video-renderer><ytd-video-renderer id="other"><a href="/watch?v=test2">Other</a></ytd-video-renderer>';
  await Promise.resolve();
  assert.equal(await p.count(), 1);
  assert.ok(!p.visible("#known") && p.visible("#other"));
});
test("spoiler keeps the player size, reveals once and resets on the next video", async (t) => {
  const p = await page(
    t,
    '<ytd-watch-flexy video-id="test"><div id="movie_player"><video></video></div><ytd-watch-metadata><badge-shape aria-label="AI: Content was made with AI">AI</badge-shape></ytd-watch-metadata></ytd-watch-flexy>',
    true,
    "https://www.youtube.com/watch?v=test",
  );
  const player = p.doc.querySelector("#movie_player");
  const overlay = () => player.querySelector("[data-antiai-spoiler]");
  assert.ok(p.visible("#movie_player") && overlay());
  overlay().click();
  assert.equal(await p.count(), 0);
  assert.ok(!overlay() && !player.hasAttribute("data-antiai-covered"));
  p.doc.querySelector("ytd-watch-flexy").setAttribute("video-id", "next");
  await Promise.resolve();
  assert.equal(await p.count(), 1);
  assert.ok(overlay());
  p.toggle(false);
  assert.ok(!overlay() && !player.hasAttribute("data-antiai-covered"));
});
test("AI video starts at zero volume and the prior volume returns after navigation", async (t) => {
  const p = await page(
    t,
    '<ytd-watch-flexy><div id="movie_player"><video></video></div><ytd-watch-metadata></ytd-watch-metadata></ytd-watch-flexy>',
    true,
    "https://www.youtube.com/watch?v=test",
  );
  const video = p.doc.querySelector("video");
  video.volume = 0.64;
  const meta = p.doc.querySelector("ytd-watch-metadata");
  meta.innerHTML =
    '<badge-shape aria-label="AI: Content was made with AI">AI</badge-shape>';
  await Promise.resolve();
  await p.count();
  const button = p.doc.querySelector("[data-antiai-spoiler]");
  assert.equal(
    button.querySelector("strong").textContent,
    "This video was created using AI",
  );
  assert.equal(video.volume, 0);
  button.click();
  assert.equal(video.volume, 0);
  meta.replaceChildren();
  await Promise.resolve();
  await p.count();
  assert.equal(video.volume, 0.64);
});
test("closing the glass notice keeps the video covered and silent", async (t) => {
  const p = await page(
    t,
    '<ytd-watch-flexy><div id="movie_player"><video></video></div><ytd-watch-metadata><badge-shape aria-label="Made with AI">AI</badge-shape></ytd-watch-metadata></ytd-watch-flexy>',
    true,
    "https://www.youtube.com/watch?v=test",
  );
  p.doc.querySelector(".antiai-dismiss").click();
  assert.equal(p.doc.querySelector(".antiai-warning"), null);
  assert.equal(p.doc.querySelector("video").volume, 0);
  assert.equal(await p.count(), 1);
  p.doc.querySelector(".antiai-open").click();
  assert.equal(await p.count(), 0);
});
test("YouTube Shorts screenshot: three AI topics hidden and three unrelated videos kept", async (t) => {
  const titles = [
    "Что случилось с Google Antigravity",
    "twitch: dangerlyoha...",
    "Cloude только что убил MCP",
    "I GOT THE OWNER'S STYLE in Volleyball Legends!",
    "ТИНКЕР ВЕРНУТ ВСЕ СКИЛЫ?",
    "Claude Fable 5.2 просто взял и написал Windows?",
  ];
  const p = await page(
    t,
    titles
      .map(
        (title, i) =>
          `<ytd-rich-item-renderer id="clip${i}"><ytm-shorts-lockup-view-model-v2><h3>${title}</h3></ytm-shorts-lockup-view-model-v2></ytd-rich-item-renderer>`,
      )
      .join(""),
    true,
    "https://www.youtube.com/",
  );
  assert.equal(await p.count(), 3);
  assert.deepEqual(
    titles.map((_, i) => p.visible("#clip" + i)),
    [false, true, false, true, true, false],
  );
  p.toggle(false);
  assert.equal(await p.count(), 0);
});
test("Topic filters only the title of standard cards and handles title replacement", async (t) => {
  const p = await page(
    t,
    "<ytd-video-renderer><h3>Claude Monet</h3><span>ChatGPT</span></ytd-video-renderer>",
    true,
    "https://www.youtube.com/",
  );
  assert.equal(await p.count(), 0);
  p.doc.querySelector("h3").textContent = "Новости нейросетей";
  await Promise.resolve();
  assert.equal(await p.count(), 1);
});
test("Web: assistant role and explicit badges fold independently, ordinary quotes and drafts stay", async (t) => {
  const p = await page(
    t,
    `<div data-message-author-role="user">AI-generated</div><div data-message-author-role="assistant" id="answer">Message</div>
<article id="post"><span class="badge">Создано с помощью ИИ</span></article>
<article id="safe"><blockquote><span class="badge">AI-generated</span></blockquote></article>
<div contenteditable="true"><article data-ai-generated="true">draft</article></div>
<form><button type="submit">Ask AI</button></form>`,
    true,
    "https://example.org/",
    true,
  );
  assert.equal(await p.count(), 2);
  assert.ok(p.visible("#safe") && !p.visible("#answer") && !p.visible("#post"));
  p.doc.querySelector("[data-antiai-web-ui]").click();
  assert.equal(await p.count(), 1);
  assert.ok(p.visible("#answer"));
  await p.toggle(false);
  assert.equal(p.doc.querySelectorAll("[data-antiai-web-ui]").length, 0);
});
test("Web: structured metadata binds only to the matching asset, partial editing stays visible", async (t) => {
  const p = await page(
    t,
    `<script type="application/ld+json">{"@graph":[{"contentUrl":"/a.jpg","digitalSourceType":"http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"}]}</script><img src="/a.jpg" id="a"><img src="/b.jpg" id="b" data-digital-source-type="compositeWithTrainedAlgorithmicMedia"><article><h2>Как работает ChatGPT</h2></article>`,
    true,
    "https://example.org/",
    true,
  );
  assert.equal(await p.count(), 1);
  assert.ok(p.visible("#b") && !p.visible("#a"));
  assert.equal(p.doc.querySelectorAll('[data-antiai-web-ui="note"]').length, 2);
  p.doc.querySelector("#a").src = "/c.jpg";
  await Promise.resolve();
  assert.equal(await p.count(), 0);
});
test("Web: newly loaded messages and nested comments do not hide the surrounding thread", async (t) => {
  const p = await page(
    t,
    '<article id="thread"><div data-comment-id="1">Hello</div></article>',
    true,
    "https://example.org/",
    true,
  );
  p.doc
    .querySelector("#thread")
    .insertAdjacentHTML(
      "beforeend",
      '<div id="bot" data-comment-id="2"><span class="ai-label">Generated by AI</span></div>',
    );
  await Promise.resolve();
  assert.equal(await p.count(), 1);
  assert.ok(p.visible("#thread") && !p.visible("#bot"));
});
