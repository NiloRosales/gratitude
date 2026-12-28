import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("../dates.js");
const Storage = require("../storage.js");

const parsedObject = Storage.parseStoredValue(
  JSON.stringify({ items: ["tea", "sun", ""], updatedAt: 10 })
);
assert.equal(parsedObject.ok, true);
assert.deepEqual(parsedObject.entry.items, ["tea", "sun", ""]);

const parsedArray = Storage.parseStoredValue(JSON.stringify(["a", "b", "c"]));
assert.equal(parsedArray.ok, true);
assert.deepEqual(parsedArray.entry.items, ["a", "b", "c"]);

const malformed = Storage.parseStoredValue("{not json");
assert.equal(malformed.ok, false);
assert.equal(malformed.entry, null);

const merged = Storage.mergeMaps(
  { "2026-12-26": { items: ["old", "", ""], updatedAt: 1 } },
  { "2026-12-27": { items: ["kept", "safe", "yes"], updatedAt: 2 } },
  { "2026-12-26": { items: ["newer", "", ""], updatedAt: 5 } }
);
assert.deepEqual(merged["2026-12-26"].items, ["newer", "", ""]);
assert.deepEqual(merged["2026-12-27"].items, ["kept", "safe", "yes"]);

const recovered = Storage.recoverMissing(
  { "2026-12-27": { items: ["today", "", ""], updatedAt: 3 } },
  { "2026-12-26": { items: ["past", "", ""], updatedAt: 1 } }
);
assert.equal(Storage.hasContent(recovered["2026-12-26"].items), true);
assert.equal(Storage.hasContent(recovered["2026-12-27"].items), true);

const backup = Storage.parseBackup(
  JSON.stringify({
    app: "GRATITUDE",
    version: 1,
    entries: {
      "2026-12-20": { items: ["one", "two", "three"], updatedAt: 9 },
    },
  })
);
assert.equal(backup.ok, true);
assert.equal(backup.validDays, 1);

const legacy = Storage.parseBackup(
  JSON.stringify({
    "gratitude.v1.2026-12-21": { items: ["legacy", "", ""], updatedAt: 4 },
  })
);
assert.equal(legacy.ok, true);
assert.deepEqual(legacy.entries["2026-12-21"].items, ["legacy", "", ""]);

const invalid = Storage.parseBackup("{");
assert.equal(invalid.ok, false);

const emptyBackup = Storage.parseBackup(JSON.stringify({ entries: {} }));
assert.equal(emptyBackup.ok, false);

console.log("storage helpers ok");
