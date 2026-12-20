// Weekly signal run. Each source agent runs on its own; one failing source never stops the others.
// Writes docs/data/signals.json, which the page and its .ics export read.
//   node agents/run.mjs            live run
//   node agents/run.mjs --today 2027-01-04   pretend it's another day (for testing)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SECTORS } from "./config.mjs";
import { recompetes, peerAwards } from "./sources/usaspending.mjs";
import { grants } from "./sources/grants.mjs";
import { notices } from "./sources/federalregister.mjs";
import { sam } from "./sources/sam.mjs";
import { assemble } from "./assemble.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "..", "docs", "data", "signals.json");
const argToday = process.argv.indexOf("--today");
const today = argToday > 0 ? process.argv[argToday + 1] : new Date().toISOString().slice(0, 10);
const profile = JSON.parse(fs.readFileSync(path.join(here, "profile.json"), "utf8"));
const log = (m) => console.log(`[agents] ${m}`);
const ctx = { today, sectors: SECTORS, env: process.env, log };

const agents = [
  ["usaspending", "Recompete agent", () => recompetes(ctx)],
  ["usaspending-assistance", "Peer-award agent", () => peerAwards(ctx)],
  ["grants", "Funding agent", () => grants(ctx)],
  ["federalregister", "Notice agent", () => notices(ctx)],
  ["sam", "Early-signal agent", () => sam(ctx)],
];

const runs = {};
let signals = [];
for (const [source, name, fn] of agents) {
  const started = Date.now();
  try {
    const result = await fn();
    if (Array.isArray(result)) { signals.push(...result); runs[source] = { agent: name, ok: true, count: result.length, ms: Date.now() - started }; }
    else runs[source] = { agent: name, ok: false, skipped: true, note: result.skipped };
  } catch (err) {
    log(`${source} failed: ${err.message}`);
    runs[source] = { agent: name, ok: false, note: `Failed this run: ${err.message}` };
  }
}

// A source that failed this week keeps last week's still-upcoming signals, so one outage
// doesn't empty part of the calendar.
const previous = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : null;
if (previous && !previous.sample) {
  for (const [source, r] of Object.entries(runs)) {
    if (r.ok || r.skipped) continue;
    const kept = previous.signals.filter((s) => s.source === source && (!s.date || s.date >= today));
    signals.push(...kept.map(({ fit, ...s }) => s));
    if (kept.length) { r.note += ` Showing ${kept.length} signals from the ${previous.today} run.`; r.count = kept.length; }
  }
}

const anyOk = Object.values(runs).some((r) => r.ok);
if (!anyOk && fs.existsSync(OUT)) {
  log("every source failed; keeping the previous signals.json");
  process.exit(1);
}

const out = await assemble({ signals, runs, today, profile, env: process.env, log });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
log(`wrote ${out.signals.length} signals to docs/data/signals.json`);
for (const [k, r] of Object.entries(runs)) log(`  ${k}: ${r.ok ? "ok" : "not ok"} ${r.count ?? ""} ${r.note || ""}`);
