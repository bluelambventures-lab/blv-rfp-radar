// Notice agent: CDFI Fund funding notices (NOFAs) from the Federal Register (no key needed).
// API docs: https://www.federalregister.gov/developers/documentation/api/v1
import { getJSON } from "./http.mjs";
import Radar from "../../docs/radar.js";

export async function notices({ today, sectors, log }) {
  const out = [];
  for (const [key, sector] of Object.entries(sectors)) {
    for (const agency of sector.federalRegisterAgencies || []) {
      const p = new URLSearchParams({ per_page: "50", order: "newest" });
      p.append("conditions[agencies][]", agency);
      p.append("conditions[publication_date][gte]", Radar.addDays(today, -365));
      for (const f of ["title", "html_url", "publication_date", "dates", "type", "abstract", "document_number"]) p.append("fields[]", f);
      const data = await getJSON(`https://www.federalregister.gov/api/v1/documents.json?${p}`);
      const docs = data.results || [];
      for (const d of docs) {
        const due = Radar.firstDateInText(d.dates);
        // Funding rounds only: skip paperwork notices such as information collection comment requests.
        const isFunding = /(availability of funds|funding opportunity|notice of funds|nofa|allocation round|application deadline|funding round)/i.test(`${d.title} ${d.abstract || ""}`) && !/information collection/i.test(d.title);
        if (!isFunding) continue;
        if (due && due >= today) {
          out.push({ id: `fr-${d.document_number}`, source: "federalregister", sectors: [key], kind: "due", date: due,
            title: d.title, agency: "CDFI Fund", detail: (d.dates || d.abstract || "").slice(0, 240), url: d.html_url });
        } else {
          out.push({ id: `fr-${d.document_number}`, source: "federalregister", sectors: [key], kind: "finding", date: null,
            title: d.title, agency: "CDFI Fund", detail: `Published ${d.publication_date}. ${(d.dates || "").slice(0, 200)}`, url: d.html_url });
        }
      }
      log(`federal register ${agency}: ${docs.length} documents`);
    }
  }
  return out;
}
