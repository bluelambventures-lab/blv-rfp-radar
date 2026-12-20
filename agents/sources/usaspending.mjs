// Recompete agent: federal contracts in each sector's NAICS codes that end in the next 12 months.
// Peer-award agent: recent grants and assistance to CDFIs.
// API docs: https://api.usaspending.gov (no key needed).
import { postJSON } from "./http.mjs";
import Radar from "../../docs/radar.js";

const URL_AWARDS = "https://api.usaspending.gov/api/v2/search/spending_by_award/";
const money = (n) => (n == null ? "" : "$" + Math.round(n).toLocaleString("en-US"));

export async function recompetes({ today, sectors, log }) {
  const out = [];
  const horizon = Radar.addDays(today, 365);
  for (const [key, sector] of Object.entries(sectors)) {
    if (key === "cdfi") continue; // CDFIs care about assistance awards, below
    let seen = 0;
    // Active contracts (an action in the last year, at least $250K), earliest end date first, until
    // the end dates pass the 12-month horizon.
    for (let page = 1; page <= 10; page++) {
      const body = {
        filters: {
          award_type_codes: ["A", "B", "C", "D"],
          naics_codes: { require: sector.naics },
          time_period: [{ start_date: Radar.addDays(today, -365), end_date: today }],
          award_amounts: [{ lower_bound: 250000 }],
        },
        fields: ["Award ID", "Recipient Name", "Awarding Agency", "Awarding Sub Agency", "Award Amount", "Start Date", "End Date", "Description", "NAICS", "generated_internal_id"],
        sort: "End Date", order: "asc", limit: 100, page,
      };
      const data = await postJSON(URL_AWARDS, body);
      const rows = data.results || [];
      seen += rows.length;
      let pastHorizon = false; // set once the (ascending) end dates go beyond 12 months
      for (const r of rows) {
        const end = Radar.toDay(r["End Date"]);
        if (!end) continue;
        if (end > horizon) { pastHorizon = true; continue; }
        if (end < today) continue;
        const watch = Radar.addDays(end, -180) >= today ? Radar.addDays(end, -180) : end;
        const naics = r.NAICS && (r.NAICS.code || r.NAICS);
        out.push({
          id: `usa-${r.generated_internal_id || r["Award ID"]}`,
          source: "usaspending", sectors: [key], kind: "watch", date: watch,
          title: `Recompete watch: ${r["Awarding Sub Agency"] || r["Awarding Agency"]}`,
          agency: r["Awarding Agency"],
          detail: `${r["Recipient Name"]} holds ${r["Award ID"]} (${money(r["Award Amount"])}), ends ${end}. ${(r.Description || "").slice(0, 180)}`,
          naics: typeof naics === "string" ? naics : undefined,
          incumbent: r["Recipient Name"], amount: r["Award Amount"], endDate: end,
          url: r.generated_internal_id ? `https://www.usaspending.gov/award/${r.generated_internal_id}` : "https://www.usaspending.gov/search",
        });
      }
      if (pastHorizon || rows.length < 100 || !data.page_metadata?.hasNext) break;
    }
    log(`usaspending ${key}: scanned ${seen} contracts, ${out.filter((o) => o.sectors[0] === key).length} end within 12 months`);
  }
  return out;
}

export async function peerAwards({ today, log }) {
  const body = {
    filters: {
      award_type_codes: ["02", "03", "04", "05"],
      keywords: ["community development financial institution"],
      time_period: [{ start_date: Radar.addDays(today, -730), end_date: today }],
    },
    fields: ["Award ID", "Recipient Name", "Awarding Agency", "Awarding Sub Agency", "Award Amount", "Start Date", "End Date", "Description", "generated_internal_id"],
    sort: "Award Amount", order: "desc", limit: 40, page: 1,
  };
  const data = await postJSON(URL_AWARDS, body);
  const rows = data.results || [];
  log(`usaspending peer awards: ${rows.length}`);
  // Undated finding: answers a question but does not go on the calendar.
  return rows.map((r) => ({
    id: `usa-peer-${r.generated_internal_id || r["Award ID"]}`,
    source: "usaspending-assistance", sectors: ["cdfi"], kind: "finding", date: null,
    title: `${r["Recipient Name"]}: ${money(r["Award Amount"])}`,
    agency: r["Awarding Sub Agency"] || r["Awarding Agency"],
    detail: `${r["Award ID"]}, started ${Radar.toDay(r["Start Date"]) || "n/a"}. ${(r.Description || "").slice(0, 160)}`,
    amount: r["Award Amount"],
    url: r.generated_internal_id ? `https://www.usaspending.gov/award/${r.generated_internal_id}` : "https://www.usaspending.gov/search",
  }));
}
