let notices = new AntiAI.VideoNotices();
function reset() {
  notices.sync(new Map());
  notices = new AntiAI.VideoNotices();
  const cards = document.querySelectorAll("article");
  notices.sync(
    new Map([
      [cards[0], { key: "one:tags", reason: "tags" }],
      [cards[2], { key: "two:image", reason: "image" }],
    ]),
  );
}
document.querySelector("#reset").onclick = reset;
reset();
