"use strict";
if (location.pathname === "/search") {
  const {
    FilterEngine,
    GoogleOverviewDetector,
    HideAction,
    Settings,
    PageController,
  } = globalThis.AntiAI;
  const engine = new FilterEngine(
    [new GoogleOverviewDetector()],
    new HideAction(),
  );
  new PageController(engine, new Settings(browser.storage), browser.runtime, [
    "aria-label",
    "data-mcpr",
    "data-async-type",
    "role",
    "data-attrid",
  ]).start();
}
