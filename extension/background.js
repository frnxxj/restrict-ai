"use strict";
const id = "assistant-buttons";
async function syncAccess() {
  const allowed = await browser.permissions.contains({
    origins: ["https://*/*"],
  });
  const registered = await browser.scripting.getRegisteredContentScripts({
    ids: [id],
  });
  if (allowed && !registered.length) {
    const entries = browser.runtime.getManifest().content_scripts;
    await browser.scripting.registerContentScripts([
      {
        id,
        matches: ["https://*/*"],
        excludeMatches: entries.flatMap((entry) => entry.matches),
        js: [
          "shared/settings.js",
          "core/filter-engine.js",
          "core/page-controller.js",
          "actions/hide.js",
          "platforms/assistant-buttons.js",
        ],
        css: ["actions/hide.css"],
        runAt: "document_idle",
      },
    ]);
  }
  if (!allowed && registered.length)
    await browser.scripting.unregisterContentScripts({ ids: [id] });
  await browser.storage.local.set({ extraSites: allowed });
}
browser.permissions.onAdded.addListener(syncAccess);
browser.permissions.onRemoved.addListener(syncAccess);
browser.runtime.onInstalled.addListener(syncAccess);
browser.runtime.onStartup.addListener(syncAccess);
