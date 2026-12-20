import test from "node:test";
import assert from "node:assert/strict";
import { assemble } from "../agents/assemble.mjs";
import { QUESTIONS, SECTORS } from "../agents/config.mjs";

test("every question belongs to a known sector and has a match rule", () => {
  for (const q of QUESTIONS) {
    assert.ok(SECTORS[q.sector], q.id);
    assert.ok(q.match && q.match.sector === q.sector, q.id);
  }
});

test("assemble de-duplicates, scores, adds the next run and answers questions without an API key", async () => {
  const signals = [
    { id: "s1", source: "sam", sectors: ["govtech"], kind: "due", date: "2027-01-06", title: "Sources sought: cloud modernization software platform", noticeType: "Sources Sought", naics: "541511" },
    { id: "s1", source: "sam", sectors: ["govtech"], kind: "due", date: "2027-01-06", title: "duplicate" },
    { id: "g1", source: "grants", sectors: ["cdfi"], kind: "due", date: "2027-02-01", title: "CDFI capacity building" },
  ];
  const out = await assemble({ signals, runs: { sam: { ok: true } }, today: "2026-12-21", profile: {}, env: {} });
  assert.equal(out.signals.filter((s) => s.id === "s1").length, 1);
  assert.ok(out.signals.find((s) => s.id === "s1").fit.fits);
  assert.ok(out.signals.some((s) => s.title === "Weekly signal run" && s.date === "2026-12-28"));
  assert.equal(out.questions.find((q) => q.id === "gt-shape").count, 1);
  assert.equal(out.runs.fitcheck.note.startsWith("Rules only"), true);
});
