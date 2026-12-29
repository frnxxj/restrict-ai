(() => {
  if (location.pathname !== "/search") return;
  const marker = "data-antiai-overview";
  const label = /^(?:обзор от ии|обзор на основе ии|ai overview|ai overviews)$/iu;
  const roots = "[data-mcpr],.M8OgIe,.hdzaWe,[data-attrid='AIOverview']";
  const headings = "h1,h2,[role=heading],[aria-label],.YzCcne";
  let enabled = false, pending = false;
  let previous = new Set();

  function findCards() {
    const cards = new Set();
    function add(el) {
      if (!el || el.matches("#search,#rso,#center_col,#main,body") ||
          el.querySelector("#search,#rso,#center_col,.MjjYud a h3,.tF2Cxc")) return;
      for (const card of cards) {
        if (card.contains(el)) return;
        if (el.contains(card)) cards.delete(card);
      }
      cards.add(el);
    }
    for (const el of document.querySelectorAll(headings)) {
      if (el.closest("a,nav,form,[role=link],button")) continue;
      const name = el.getAttribute("aria-label") || el.textContent;
      if (!label.test(name.replace(/\s+/g," ").trim())) continue;
      const box = el.closest(roots) || el.closest(".kp-wholepage,.xpdopen,.g-blk,section,[data-hveid],.MjjYud");
      if (box && box !== el || el.matches(roots)) add(box);
    }
    // Some Google layouts use a nested span instead of a heading.
    for (const box of document.querySelectorAll(roots)) {
      if ([...box.querySelectorAll("span,div")].some(el =>
          !el.childElementCount && !el.closest("a,nav,button,form,[role=link]") &&
          label.test(el.textContent.replace(/\s+/g," ").trim()))) add(box);
    }
    for (const el of document.querySelectorAll('style + div[data-mcpr][style^="margin-bottom:"] [data-async-type="folsrch"]')) {
      add(el.closest("[data-mcpr]"));
    }
    return cards;
  }

  function refresh() {
    pending = false;
    const next = enabled ? findCards() : new Set();
    for (const el of previous) if (!next.has(el)) el.removeAttribute(marker);
    for (const el of next) if (!el.hasAttribute(marker)) el.setAttribute(marker,"hidden");
    previous = next;
  }
  function schedule() {
    if (!pending && enabled) {
      pending = true;
      requestAnimationFrame(refresh);
    }
  }
  const observer = new MutationObserver(schedule);
  function configure(value) {
    enabled = value !== false;
    observer.disconnect();
    if (enabled) observer.observe(document, {subtree:true, childList:true, characterData:true,
      attributes:true, attributeFilter:["aria-label","data-mcpr","data-async-type","role"]});
    refresh();
  }
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.enabled) configure(changes.enabled.newValue);
  });
  const ready = browser.storage.local.get("enabled").then(s => configure(s.enabled));
  browser.runtime.onMessage.addListener(msg => {
    if (msg.type === "status") return ready.then(() => {
      refresh();
      return {count:previous.size};
    });
  });
})();
