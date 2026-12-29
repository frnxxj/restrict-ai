"use strict";
const id = "assistant-buttons";
// Permission events can overlap: run one update at a time.
let queue = Promise.resolve();
function syncAccess() {
  queue = queue.then(update, update);
  return queue;
}
async function update() {
  const allowed = await browser.permissions.contains({
    origins: ["https://*/*"],
  });
  const registered = await browser.scripting.getRegisteredContentScripts({
    ids: [id],
  });
  if (allowed) {
    const entries = browser.runtime.getManifest().content_scripts;
    const config = [
      {
        id,
        matches: ["https://*/*"],
        excludeMatches: entries.flatMap((entry) => entry.matches),
        js: [
          "shared/reasons.js",
          "shared/settings.js",
          "core/filter-engine.js",
          "core/page-controller.js",
          "actions/hide.js",
          "platforms/web-adapters.js",
          "platforms/web.js",
          "platforms/assistant-buttons.js",
        ],
        css: ["actions/hide.css", "actions/web.css"],
        runAt: "document_idle",
      },
    ];
    if (registered.length) await browser.scripting.updateContentScripts(config);
    else await browser.scripting.registerContentScripts(config);
  }
  if (!allowed && registered.length)
    await browser.scripting.unregisterContentScripts({ ids: [id] });
  await browser.storage.local.set({ extraSites: allowed });
}
browser.permissions.onAdded.addListener(syncAccess);
browser.permissions.onRemoved.addListener(syncAccess);
browser.runtime.onInstalled.addListener(syncAccess);
browser.runtime.onStartup.addListener(syncAccess);
