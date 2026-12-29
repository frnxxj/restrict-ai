const { FilterEngine, HideAction, VideoLabelDetector } = globalThis.AntiAI;
const detectors = [
  "www.youtube.com",
  "www.tiktok.com",
  "www.instagram.com",
].map((site) => new VideoLabelDetector(site));
const engine = new FilterEngine(detectors, new HideAction());
const toggle = document.querySelector("#switch");
function show(on) {
  if (on) engine.scan(document);
  else engine.clear();
  toggle.setAttribute("aria-pressed", String(on));
  toggle.textContent = on ? "Показать все" : "Включить фильтр";
  document.querySelector("output").textContent =
    "Скрыто " + engine.count + " из 5";
}
toggle.onclick = () => show(toggle.getAttribute("aria-pressed") !== "true");
show(false);
