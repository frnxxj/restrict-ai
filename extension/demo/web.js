const switcher = document.querySelector("#switch"),
  topics = document.querySelector("#topics");
let enabled = false,
  changed;
const detector = new AntiAI.WebDetector(render, {
  local: { get: async () => ({ extraSites: true, webTopics: topics.checked }) },
  onChanged: { addListener: (fn) => (changed = fn) },
});
const engine = new AntiAI.FilterEngine([detector], new AntiAI.HideAction());
function render() {
  if (enabled) engine.scan(document);
  else engine.clear();
  switcher.textContent = enabled ? "Turn filter off" : "Turn filter on";
  document.querySelector("output").textContent =
    "Hidden · " + engine.count + " · Notices " + detector.warnings;
}
switcher.onclick = () => {
  enabled = !enabled;
  render();
};
topics.onchange = () => changed({ webTopics: true }, "local");
render();
