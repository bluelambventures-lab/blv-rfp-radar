const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../docs/radar.js");

const sector = { naics: ["541511"], fitKeywords: ["software", "cloud", "data"] };

test("toDay reads ISO, US and timestamp dates", () => {
  assert.equal(R.toDay("2027-01-06T17:00:00-05:00"), "2027-01-06");
  assert.equal(R.toDay("1/6/2027"), "2027-01-06");
  assert.equal(R.toDay(""), null);
});

test("monthGrid starts on Monday and covers the month", () => {
  const g = R.monthGrid(2027, 0);
  assert.equal(g[0][0], "2026-12-28");
  assert.equal(g.length, 5);
  assert.ok(g.flat().includes("2027-01-31"));
  assert.equal(R.monthGrid(2027, 1).length, 4); // Feb 2027 starts on a Monday and has 28 days
});

test("firstDateInText prefers the deadline", () => {
  const t = "A webinar will be held on January 5, 2027. Applications must be received by March 3, 2027.";
  assert.equal(R.firstDateInText(t), "2027-03-03");
  assert.equal(R.firstDateInText("Published notice. Effective June 1, 2027."), "2027-06-01");
  assert.equal(R.firstDateInText(null), null);
});

test("fitScore rewards keyword, NAICS and eligible set-asides", () => {
  const f = R.fitScore({ title: "Cloud software modernization", naics: "541511", setAside: "Total Small Business Set-Aside" }, sector, { setAsides: ["small business"] });
  assert.ok(f.fits);
  assert.ok(f.score >= 55);
});

test("fitScore penalizes set-asides the firm has not listed", () => {
  const f = R.fitScore({ title: "Cloud software", setAside: "8(a) Set-Aside" }, sector, { setAsides: ["small business"] });
  assert.ok(f.reasons.some((r) => r.includes("may not qualify")));
});

test("answer filters by source, sector, kind and window", () => {
  const signals = [
    { id: "a", source: "sam", sectors: ["govtech"], kind: "due", date: "2027-01-10", fit: { score: 50 } },
    { id: "b", source: "sam", sectors: ["cdfi"], kind: "due", date: "2027-01-10", fit: { score: 90 } },
    { id: "c", source: "grants", sectors: ["govtech"], kind: "due", date: "2027-09-10", fit: { score: 10 } },
  ];
  assert.deepEqual(R.answer({ match: { source: "sam", sector: "govtech" } }, signals, "2027-01-01").map((s) => s.id), ["a"]);
  assert.deepEqual(R.answer({ match: { sector: "govtech", kinds: ["due"], withinDays: 90 } }, signals, "2027-01-01").map((s) => s.id), ["a"]);
});

test("collisions pairs deadlines within the window", () => {
  const s = [{ kind: "due", date: "2027-02-01" }, { kind: "due", date: "2027-02-05" }, { kind: "due", date: "2027-03-30" }];
  assert.equal(R.collisions(s, 7).length, 1);
});

test("toICS writes valid all-day events with escaping and a reminder on deadlines", () => {
  const ics = R.toICS([{ id: "x1", kind: "due", date: "2027-01-06", title: "Sources sought; cloud, data", agency: "DHS", url: "https://sam.gov/opp/1" }], { now: new Date("2026-12-20T00:00:00Z") });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270106\r\n/);
  assert.match(ics, /DTEND;VALUE=DATE:20270107\r\n/);
  assert.match(ics, /SUMMARY:Response due: Sources sought\\; cloud\\, data/);
  assert.match(ics, /TRIGGER:-P3D/);
  assert.ok(ics.split("\r\n").every((l) => l.length <= 75));
  assert.match(ics, /END:VCALENDAR\r\n$/);
});

test("hasWord matches whole words at the start only", () => {
  assert.ok(R.hasWord("Small business loans", "loan"));
  assert.ok(!R.hasWord("Landscape restoration", "land"));
  assert.ok(!R.hasWord("Working capital fund", "api"));
  assert.ok(!R.hasWord("Logistics support", "gis"));
  assert.ok(R.hasWord("Open API platform", "api"));
});
