const { test } = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const first = "a1234567890",
  other = "b1234567890";
function html(videoId, label) {
  const badge = { metadataBadgeRenderer: { accessibilityData: { label } } };
  const contents = [{ videoPrimaryInfoRenderer: { badges: [badge] } }];
  const data = {
    currentVideoEndpoint: { watchEndpoint: { videoId } },
    contents: {
      twoColumnWatchNextResults: {
        results: { results: { contents } },
        secondaryResults: {
          badges: [
            {
              metadataBadgeRenderer: {
                accessibilityData: { label: "AI: Content was made with AI" },
              },
            },
          ],
        },
      },
    },
  };
  return "<script>var ytInitialData = " + JSON.stringify(data) + ";</script>";
}
async function fixture(t) {
  const { window: w } = new JSDOM(
    '<ytd-rich-item-renderer><yt-lockup-view-model><a href="/watch?v=' +
      first +
      '"></a></yt-lockup-view-model></ytd-rich-item-renderer><ytd-video-renderer><a href="/shorts/' +
      first +
      '"></a></ytd-video-renderer>',
    {
      runScripts: "outside-only",
      url: "https://www.youtube.com/",
      pretendToBeVisual: true,
    },
  );
  w.AntiAI = {};
  for (const file of ["hide", "player"])
    w.eval(
      readFileSync(
        path.join(__dirname, "../extension/actions", file + ".js"),
        "utf8",
      ),
    );
  let notify;
  w.IntersectionObserver = class {
    constructor(cb) {
      notify = cb;
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  w.browser = {
    storage: {
      local: { get: async () => ({ feed: true }) },
      onChanged: { addListener() {} },
    },
  };
  for (const name of ["video-labels", "video-evidence", "youtube-feed"])
    w.eval(
      readFileSync(
        path.join(__dirname, "../extension/platforms", name + ".js"),
        "utf8",
      ),
    );
  const Feed = w.AntiAI.YouTubeFeed;
  const feed = new Feed(() => {});
  t.after(() => {
    feed.clear();
    w.close();
  });
  await new Promise((r) => setImmediate(r));
  const doc = w.document;
  return {
    Feed,
    feed,
    w,
    doc,
    enter: () =>
      notify(
        [...doc.body.children].map((target) => ({
          target,
          isIntersecting: true,
        })),
      ),
  };
}
test("Ignore recommendations, mismatched IDs and missing metadata", async (t) => {
  const { Feed } = await fixture(t);
  assert.equal(Feed.readBadge(html(first, "Подтверждено"), first), false);
  assert.equal(
    Feed.readBadge(html(first, "ИИ: контент создан с помощью ИИ"), first),
    true,
  );
  assert.equal(
    Feed.readBadge(html(other, "AI: Content was made with AI"), first),
    null,
  );
  assert.equal(Feed.readBadge("<html></html>", first), null);
});
test("Feed checks nearby duplicates once and handles recycled cards", async (t) => {
  const { feed, w, doc, enter } = await fixture(t);
  const requests = [];
  w.fetch = async (url, args) => {
    requests.push([url, args]);
    return {
      ok: true,
      text: async () => html(first, "AI: Content was made with AI"),
    };
  };
  feed.detect(doc);
  assert.equal(requests.length, 0);
  enter();
  await new Promise((r) => setImmediate(r));
  assert.equal(feed.detect(doc).length, 2);
  assert.equal(requests.length, 1);
  assert.equal(requests[0][1].credentials, "omit");
  assert.equal(requests[0][1].referrerPolicy, "no-referrer");
  doc.querySelector("a").href = "/watch?v=" + other;
  assert.equal(feed.detect(doc).length, 1);
  feed.setEnabled(false);
  assert.equal(feed.detect(doc).length, 0);
});
test("Switching off cancels pending requests", async (t) => {
  const { feed, w, doc, enter } = await fixture(t);
  let signal;
  w.fetch = (_, args) =>
    new Promise((resolve, reject) => {
      signal = args.signal;
      signal.addEventListener("abort", () => reject(Error("cancelled")));
    });
  feed.detect(doc);
  enter();
  feed.clear();
  assert.ok(signal.aborted);
});
test("JPEG generation hints require a metadata segment", async (t) => {
  const { w } = await fixture(t);
  const data = Buffer.from('xmp:CreatorTool="ComfyUI"');
  const jpeg = Uint8Array.from([
    255,
    216,
    255,
    225,
    0,
    data.length + 2,
    ...data,
    255,
    217,
  ]);
  assert.ok(w.AntiAI.VideoEvidence.image(jpeg));
  jpeg[3] = 218;
  assert.equal(w.AntiAI.VideoEvidence.image(jpeg), false);
});
test("Weak evidence gives dismissible notices and no hidden cards", async (t) => {
  const { w, feed, doc, enter } = await fixture(t);
  const metadata =
    "<script>var ytInitialPlayerResponse = " +
    JSON.stringify({
      videoDetails: {
        videoId: first,
        shortDescription: "Обложка создана с помощью ИИ",
      },
    }) +
    ";</script>";
  assert.equal(w.AntiAI.VideoEvidence.metadata(metadata, first), "cover");
  assert.equal(w.AntiAI.VideoEvidence.metadata(metadata, other), null);
  w.fetch = async () => ({
    ok: true,
    text: async () => html(first, "Verified") + metadata,
  });
  feed.detect(doc);
  enter();
  await new Promise((r) => setImmediate(r));
  assert.equal(feed.detect(doc).length, 0);
  assert.equal(doc.querySelectorAll(".antiai-notice").length, 2);
  doc.querySelector(".antiai-notice").click();
  feed.detect(doc);
  assert.equal(doc.querySelectorAll(".antiai-notice").length, 1);
  doc.querySelector("ytd-video-renderer a").href = "/watch?v=" + other;
  feed.detect(doc);
  assert.equal(doc.querySelectorAll(".antiai-notice").length, 0);
});
test("AI topic covers the thumbnail only and leaves the title clickable", async (t) => {
  const { feed, w, doc } = await fixture(t);
  const card = doc.querySelector("ytd-rich-item-renderer");
  card.innerHTML =
    '<ytd-thumbnail><a href="/watch?v=a1234567890">Thumbnail</a></ytd-thumbnail><h3>AI agents play Skyblock</h3>';
  assert.equal(feed.detect(doc).length, 0);
  assert.ok(card.querySelector("ytd-thumbnail .antiai-notice canvas"));
  assert.equal(card.querySelector("h3").textContent, "AI agents play Skyblock");
  card.querySelector(".antiai-open").click();
  feed.detect(doc);
  assert.equal(card.querySelector(".antiai-notice"), null);
});
