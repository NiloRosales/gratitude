import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { localDateKey, parseLocalDateKey, addMonths } = require("../dates.js");

const evening = new Date(2026, 11, 27, 23, 45, 0);
assert.equal(localDateKey(evening), "2026-12-27");

const morning = new Date(2026, 0, 1, 0, 5, 0);
assert.equal(localDateKey(morning), "2026-01-01");

const parsed = parseLocalDateKey("2026-12-27");
assert.ok(parsed);
assert.equal(parsed.getFullYear(), 2026);
assert.equal(parsed.getMonth(), 11);
assert.equal(parsed.getDate(), 27);
assert.equal(localDateKey(parsed), "2026-12-27");

assert.equal(parseLocalDateKey("2026-02-31"), null);
assert.equal(parseLocalDateKey("not-a-date"), null);

assert.deepEqual(addMonths(2026, 0, -1), { year: 2025, monthIndex: 11 });
assert.deepEqual(addMonths(2026, 11, 1), { year: 2027, monthIndex: 0 });

const lateEvening = new Date(2026, 11, 27, 23, 30, 0);
assert.equal(localDateKey(lateEvening), "2026-12-27");
assert.equal(
  lateEvening.getFullYear() +
    "-" +
    String(lateEvening.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(lateEvening.getDate()).padStart(2, "0"),
  localDateKey(lateEvening)
);

console.log("date helpers ok");
