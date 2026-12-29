"use strict";
if (location.pathname === "/search") {
  const {
    FilterEngine,
    GoogleOverviewDetector,
    GoogleAiModeDetector,
    HideAction,
    Settings,
    PageController,
  } = globalThis.AntiAI;
  const engine = new FilterEngine(
    [new GoogleOverviewDetector(), new GoogleAiModeDetector()],
    new HideAction(),
  );
  new PageController(
    engine,
    new Settings(browser.storage, location.hostname),
    browser.runtime,
    [
      "aria-label",
      "data-mcpr",
      "data-async-type",
      "role",
      "data-attrid",
      "href",
    ],
    "Google Search",
  ).start();
}
