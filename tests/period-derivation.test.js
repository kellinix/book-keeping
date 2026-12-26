const assert = require("assert");
const { deriveQuarter } = require("./load-ts")("lib/period-derivation.ts");
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
for (const [date, election, quarter, start, end, due] of [
  ["2026-04-01", "calendar", 1, "2026-04-01", "2026-06-30", "2026-08-07"],
  ["2026-04-05", "calendar", 1, "2026-04-01", "2026-06-30", "2026-08-07"],
  ["2026-07-05", "tax_year", 1, "2026-04-06", "2026-07-05", "2026-08-07"],
  ["2026-07-06", "tax_year", 2, "2026-07-06", "2026-10-05", "2026-11-07"],
  ["2027-01-05", "tax_year", 3, "2026-10-06", "2027-01-05", "2027-02-07"],
  ["2027-04-05", "tax_year", 4, "2027-01-06", "2027-04-05", "2027-05-07"],
  ["2027-04-06", "tax_year", 1, "2027-04-06", "2027-07-05", "2027-08-07"],
]) {
  const r = deriveQuarter(date, election);
  assert.equal(r.quarter, quarter);
  assert.equal(iso(r.start), start);
  assert.equal(iso(r.end), end);
  assert.equal(iso(r.due), due);
  assert.equal(r.requiresBsasGap, false);
}
assert.throws(() => deriveQuarter("2026-02-30", "calendar"));
console.log("Actual period derivation boundaries passed");
