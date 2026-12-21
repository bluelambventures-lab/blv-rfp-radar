// Early-signal agent: sources sought, RFIs, presolicitations, special notices and solicitations from SAM.gov.
// Needs a free SAM.gov public API key in the SAM_API_KEY secret (sam.gov > Account Details > API key).
// API docs: https://open.gsa.gov/api/get-opportunities-public-api/
import { getJSON } from "./http.mjs";
import Radar from "../../docs/radar.js";

const fmt = (day) => `${day.slice(5, 7)}/${day.slice(8, 10)}/${day.slice(0, 4)}`;
const SHAPING = new Set(["Sources Sought", "Presolicitation", "Special Notice"]);

export async function sam({ today, sectors, env, log }) {
  if (!env.SAM_API_KEY) { log("sam.gov: skipped, no SAM_API_KEY"); return { skipped: "Add a SAM_API_KEY secret to turn this on." }; }
  const byId = new Map();
  const queries = [];
  for (const [key, s] of Object.entries(sectors)) {
    // Basic SAM.gov keys allow about 10 requests a day, so each sector gets two: its main NAICS
    // code and its main keyword.
    queries.push([key, { ncode: s.naics[0] }], [key, { title: s.samKeywords[0] }]);
  }
  for (const [key, q] of queries) {
    const p = new URLSearchParams({ api_key: env.SAM_API_KEY, postedFrom: fmt(Radar.addDays(today, -60)), postedTo: fmt(today), limit: "200", ...q });
    let data;
    try {
      data = await getJSON(`https://api.sam.gov/opportunities/v2/search?${p}`, {}, { retries: 0 });
    } catch (err) {
      if (!byId.size) throw err;
      log(`sam.gov stopped early (${err.message}); keeping ${byId.size} notices`);
      break;
    }
    const rows = data.opportunitiesData || [];
    for (const o of rows) {
      if (o.active === "No") continue;
      // Award notices and justifications are after the fact: nothing to respond to.
      if (/award|justification|sale of surplus/i.test(o.type || o.baseType || "")) continue;
      const due = Radar.toDay(o.responseDeadLine);
      const type = o.type || o.baseType;
      const isEvent = /industry day|vendor day|outreach|webinar|pre-?proposal conference|pre-?bid/i.test(o.title || "");
      const id = `sam-${o.noticeId}`;
      if (byId.has(id)) { const prev = byId.get(id); if (!prev.sectors.includes(key)) prev.sectors.push(key); continue; }
      const agency = (o.fullParentPathName || "").split(".")[0];
      const sub = (o.fullParentPathName || "").split(".").slice(-1)[0];
      const base = {
        source: "sam", sectors: [key], noticeType: type, naics: o.naicsCode, setAside: o.typeOfSetAsideDescription || null,
        agency, url: o.uiLink, detail: `${type}${o.solicitationNumber ? " · " + o.solicitationNumber : ""}${sub && sub !== agency ? " · " + sub : ""}${o.typeOfSetAsideDescription ? " · " + o.typeOfSetAsideDescription : ""}`,
      };
      if (due && due >= today) {
        byId.set(id, { ...base, id, kind: isEvent ? "event" : "due", date: due, title: isEvent ? o.title : `${type === "Sources Sought" ? "Sources sought due" : type === "Special Notice" ? "Notice response due" : "Response due"}: ${o.title}`, draft: SHAPING.has(type) });
        if (SHAPING.has(type) && !isEvent) {
          byId.set(id + "-fu", { ...base, id: id + "-fu", kind: "followup", date: Radar.addDays(due, 2), title: `Follow up with ${sub || agency} small business office`, detail: `After your response to ${o.title}` });
        }
      }
      // Notices with no response date, or one already past, are left off the calendar.
    }
    log(`sam.gov ${key} ${JSON.stringify(q)}: ${rows.length}`);
  }
  return [...byId.values()];
}
