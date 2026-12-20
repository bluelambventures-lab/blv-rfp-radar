// Turns raw agent signals into the file the page reads: de-duplicates, scores fit, adds the agent's
// own weekly appointment, and answers every question.
import Radar from "../docs/radar.js";
import { SECTORS, QUESTIONS, SOURCES } from "./config.mjs";
import { fitCheck } from "./fitcheck.mjs";

export async function assemble({ signals, runs, today, profile, env = {}, log = () => {}, sample = false }) {
  const seen = new Map();
  for (const s of signals) if (!seen.has(s.id)) seen.set(s.id, s);
  signals = [...seen.values()];
  for (const s of signals) if (s.source === "grants") s.sectors = s.sectors.filter((k) => SECTORS[k].fitKeywords.some((w) => Radar.hasWord(s.title, w)));
  signals = signals.filter((s) => s.sectors.length);
  for (const s of signals) {
    const scores = s.sectors.map((k) => Radar.fitScore(s, SECTORS[k], { ...profile[k], today }));
    s.fit = scores.sort((a, b) => b.score - a.score)[0];
  }

  // Keep the calendar to signals the sector would care about: keyword searches on Grants.gov return
  // many unrelated programs, and placeholder close dates (2099) mean "rolling", not a deadline.
  const horizon = Radar.addDays(today, 730);
  for (const s of signals) if (s.date && s.date > horizon) { s.detail = `${s.detail || ""} · rolling or long-dated (${s.date})`; s.kind = "finding"; s.date = null; }

  const fc = await fitCheck({ signals, sectors: SECTORS, profile, env, log });
  runs.fitcheck = fc.skipped
    ? { agent: "Fit-check agent", ok: true, note: "Rules only. " + fc.skipped }
    : { agent: "Fit-check agent", ok: true, count: fc.reviewed, note: "Claude reviewed the top signals." };

  const dow = new Date(today + "T00:00:00Z").getUTCDay();
  const nextRun = Radar.addDays(today, ((1 - dow + 7) % 7) || 7);
  signals.push({ id: `run-${nextRun}`, source: "agent", sectors: Object.keys(SECTORS), kind: "followup", date: nextRun,
    title: "Weekly signal run", agency: "BLV agents", detail: "The agents refresh every source and re-score fit.", fit: { score: 0, fits: false, reasons: [] } });
  signals.sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));

  const questions = QUESTIONS.map((q) => {
    const hits = Radar.answer(q, signals, today);
    return { ...q, count: hits.length, top: hits.slice(0, 5).map((s) => s.id) };
  });
  return { generated_at: new Date().toISOString(), today, sample, sectors: SECTORS, sources: SOURCES, runs, questions, signals };
}
