const { test } = require("node:test");
const assert = require("node:assert/strict");
require("../extension/shared/settings.js");
const { Settings } = globalThis.AntiAI;

function memory(initial = {}) {
  const data = structuredClone(initial);
  const listeners = new Set();
  const emit = (changes, area = "local") =>
    Promise.all([...listeners].map((fn) => fn(changes, area)));
  return {
    data,
    listeners,
    emit,
    local: {
      get: async (keys) =>
        structuredClone(
          Object.fromEntries(
            [keys]
              .flat()
              .filter((key) => key in data)
              .map((key) => [key, data[key]]),
          ),
        ),
      set: async (patch) => {
        Object.assign(data, structuredClone(patch));
        await emit(
          Object.fromEntries(
            Object.entries(patch).map(([k, v]) => [k, { newValue: v }]),
          ),
        );
      },
    },
    onChanged: {
      addListener: (fn) => listeners.add(fn),
      removeListener: (fn) => listeners.delete(fn),
    },
  };
}

test("defaults are enabled with tips and no pause", async () => {
  assert.deepEqual(await new Settings(memory(), "example.org").read(), {
    enabled: true,
    tips: true,
    paused: false,
  });
});

test("an exception pauses only the exact hostname", async () => {
  const storage = memory({ siteExceptions: ["example.org"] });
  assert.deepEqual(await new Settings(storage, "example.org").read(), {
    enabled: false,
    tips: true,
    paused: true,
  });
  for (const host of ["sub.example.org", "notexample.org", "example.or", ""]) {
    const state = await new Settings(storage, host).read();
    assert.equal(state.paused, false, host);
    assert.equal(state.enabled, true, host);
  }
});

test("a non-array exception list counts as empty", async () => {
  const storage = memory({ siteExceptions: "example.org" });
  const settings = new Settings(storage, "example.org");
  assert.equal((await settings.read()).paused, false);
  await settings.setSitePaused("a.test", true);
  assert.deepEqual(storage.data.siteExceptions, ["a.test"]);
});

test("pausing is saved without duplicates and read back", async () => {
  const storage = memory();
  const settings = new Settings(storage, "a.test");
  await settings.setSitePaused("a.test", true);
  await settings.setSitePaused("a.test", true);
  assert.deepEqual(storage.data.siteExceptions, ["a.test"]);
  assert.equal((await new Settings(storage, "a.test").read()).paused, true);
  await settings.setSitePaused("a.test", false);
  assert.deepEqual(storage.data.siteExceptions, []);
  assert.equal((await settings.read()).enabled, true);
});

test("overlapping pause changes keep both sites", async () => {
  const storage = memory();
  const settings = new Settings(storage);
  await Promise.all([
    settings.setSitePaused("a.test", true),
    settings.setSitePaused("b.test", true),
  ]);
  assert.deepEqual(storage.data.siteExceptions, ["a.test", "b.test"]);
});

test("watcher reports the combined state until unsubscribed", async () => {
  const storage = memory();
  const settings = new Settings(storage, "a.test");
  const seen = [];
  const stop = settings.watchEnabled((enabled) => seen.push(enabled));
  await settings.setSitePaused("a.test", true);
  await settings.save({ enabled: true });
  await settings.setSitePaused("a.test", false);
  await settings.save({ enabled: false });
  await settings.save({ tips: false });
  await storage.emit({ enabled: { newValue: true } }, "sync");
  assert.deepEqual(seen, [false, false, true, false]);
  stop();
  assert.equal(storage.listeners.size, 0);
});

test("a stale read does not reach the callback", async () => {
  const storage = memory();
  const reads = [];
  storage.local.get = () => new Promise((resolve) => reads.push(resolve));
  const seen = [];
  new Settings(storage, "a.test").watchEnabled((v) => seen.push(v));
  const first = storage.emit({ enabled: { newValue: false } });
  const second = storage.emit({ siteExceptions: { newValue: [] } });
  reads[1]({ enabled: true });
  await second;
  reads[0]({ enabled: false });
  await first;
  assert.deepEqual(seen, [true]);
});
