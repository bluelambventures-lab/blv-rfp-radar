// Funding agent: forecasted and posted federal grant opportunities from Grants.gov (no key needed).
// API docs: https://www.grants.gov/api/api-guide
import { postJSON } from "./http.mjs";
import Radar from "../../docs/radar.js";

export async function grants({ today, sectors, log }) {
  const byId = new Map();
  for (const [key, sector] of Object.entries(sectors)) {
    for (const keyword of sector.grantsKeywords || []) {
      const data = await postJSON("https://api.grants.gov/v1/api/search2", { keyword, oppStatuses: "forecasted|posted", rows: 50 });
      const hits = data?.data?.oppHits || [];
      for (const h of hits) {
        const close = Radar.toDay(h.closeDate);
        const open = Radar.toDay(h.openDate);
        const forecast = h.oppStatus === "forecasted";
        let kind, date;
        if (!forecast && close && close >= today) { kind = "due"; date = close; }
        else if (forecast && open && open >= today) { kind = "watch"; date = open; }
        else if (forecast) { kind = "watch"; date = close && close >= today ? close : null; }
        else continue; // posted and already closed
        if (!date) continue;
        const id = `gg-${h.id}`;
        const prev = byId.get(id);
        if (prev) { if (!prev.sectors.includes(key)) prev.sectors.push(key); continue; }
        byId.set(id, {
          id, source: "grants", sectors: [key], kind, date,
          title: forecast ? `Forecast: ${h.title}` : h.title,
          agency: h.agency || h.agencyCode,
          detail: `${h.number}${forecast ? " · forecasted" : ""}${close ? ` · closes ${close}` : ""}${(h.cfdaList || []).length ? ` · ALN ${h.cfdaList.join(", ")}` : ""}`,
          url: `https://www.grants.gov/search-results-detail/${h.id}`,
        });
      }
      log(`grants.gov ${key} "${keyword}": ${hits.length}`);
    }
  }
  return [...byId.values()];
}
