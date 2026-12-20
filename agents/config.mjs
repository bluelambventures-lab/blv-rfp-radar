// Blue Lamb Ventures · RFP Radar
// What each agent watches, per sector, and the questions each sector asks about RFPs.
// Edit this file to tune the radar. The page reads the same questions from docs/data/signals.json,
// which the agents write on every run.

export const SECTORS = {
  govtech: {
    label: "GovTech",
    who: "Software and data firms selling to federal, state and local government",
    naics: ["541511", "541512", "541519", "518210"],
    recompeteFloor: 1000000,
    samKeywords: ["modernization", "digital service", "cloud"],
    grantsKeywords: ["state and local cybersecurity", "digital equity", "broadband"],
    fitKeywords: ["software", "modernization", "digital service", "digital government", "data", "cloud", "platform", "agile", "user experience", "api", "analytics", "cybersecurity", "broadband"],
  },
  proptech: {
    label: "PropTech",
    who: "Housing, property and permitting technology firms",
    naics: ["531311", "531312", "531390"],
    samKeywords: ["permitting", "property management", "housing"],
    grantsKeywords: ["housing", "public housing", "pro housing", "lead hazard"],
    fitKeywords: ["housing", "property", "permit", "permitting", "zoning", "inspection", "land use", "land records", "real estate", "tenant", "rental", "parcel", "homeownership", "lead hazard", "healthy homes"],
  },
  cdfi: {
    label: "CDFI",
    who: "Community development financial institutions and their partners",
    naics: ["522310", "522390", "541611"],
    samKeywords: ["loan servicing", "community development financial", "underwriting"],
    grantsKeywords: ["community development financial institution", "microloan", "rural community development", "capacity building"],
    federalRegisterAgencies: ["community-development-financial-institutions-fund"],
    fitKeywords: ["cdfi", "community development", "community development financial", "lending", "loan", "capital", "microloan", "small business", "financial institution", "intermediary", "relending", "capacity building"],
  },
};

// The questions each sector asks about RFPs. Every question names the agent that answers it.
// `match` decides which signals count toward the answer.
export const QUESTIONS = [
  // GovTech
  { id: "gt-recompete", sector: "govtech", agent: "Recompete agent", source: "USAspending",
    q: "Which IT contracts in our NAICS codes end in the next 12 months, and who holds them?",
    why: "An expiring contract is an RFP you can see coming 6 to 12 months early.",
    match: { source: "usaspending", sector: "govtech" } },
  { id: "gt-shape", sector: "govtech", agent: "Early-signal agent", source: "SAM.gov",
    q: "Which agencies posted sources sought or RFIs we can answer before the RFP is written?",
    why: "Answering an RFI is the cheapest way to shape requirements toward what you do.",
    match: { source: "sam", sector: "govtech", noticeTypes: ["Sources Sought", "Presolicitation", "Special Notice"] } },
  { id: "gt-setaside", sector: "govtech", agent: "Fit-check agent", source: "SAM.gov",
    q: "Which open solicitations are small business, 8(a), WOSB, HUBZone or SDVOSB set-asides?",
    why: "Set-asides cut the field to firms like yours.",
    match: { source: "sam", sector: "govtech", setAside: true } },
  { id: "gt-dates", sector: "govtech", agent: "Calendar agent", source: "SAM.gov",
    q: "When are the response, Q&A and industry day deadlines this quarter?",
    why: "Missing a Q&A window means bidding on requirements you couldn't question.",
    match: { source: "sam", sector: "govtech", kinds: ["due", "event"] } },
  { id: "gt-grants", sector: "govtech", agent: "Funding agent", source: "Grants.gov",
    q: "Which federal grants give states and cities money they will spend on technology RFPs?",
    why: "Grant money flowing to a city today becomes a local RFP next year.",
    match: { source: "grants", sector: "govtech" } },

  // PropTech
  { id: "pt-hud", sector: "proptech", agent: "Funding agent", source: "Grants.gov",
    q: "Which HUD and housing authority programs fund housing data, inspections or tenant systems?",
    why: "Housing authorities buy software with the grants they win.",
    match: { source: "grants", sector: "proptech" } },
  { id: "pt-software", sector: "proptech", agent: "Early-signal agent", source: "SAM.gov",
    q: "Which agencies are buying permitting, property management or land records software?",
    why: "These are the direct RFPs for proptech products.",
    match: { source: "sam", sector: "proptech" } },
  { id: "pt-realprop", sector: "proptech", agent: "Recompete agent", source: "USAspending",
    q: "Which federal property management and real estate contracts end soon?",
    why: "GSA, VA and military housing contracts recompete on a schedule you can track.",
    match: { source: "usaspending", sector: "proptech" } },
  { id: "pt-dates", sector: "proptech", agent: "Calendar agent", source: "Grants.gov + SAM.gov",
    q: "What is due in the next 90 days, and does it fit our past work?",
    why: "One list of deadlines, ranked by fit, so you only chase what you can win.",
    match: { sector: "proptech", kinds: ["due"], withinDays: 90 } },

  // CDFI
  { id: "cd-rounds", sector: "cdfi", agent: "Notice agent", source: "Federal Register",
    q: "When do CDFI Fund rounds (FA/TA, CMF, NMTC, BEA, Native initiatives) open and close?",
    why: "CDFI Fund NOFAs set the year's calendar for most CDFIs.",
    match: { source: "federalregister", sector: "cdfi" } },
  { id: "cd-programs", sector: "cdfi", agent: "Funding agent", source: "Grants.gov",
    q: "Which HUD, USDA, SBA and Treasury programs let a CDFI lend, re-grant or build capacity?",
    why: "Intermediary programs fund the lending capital behind your pipeline.",
    match: { source: "grants", sector: "cdfi" } },
  { id: "cd-peers", sector: "cdfi", agent: "Peer-award agent", source: "USAspending",
    q: "Which awards did peer CDFIs win, from which agencies, and for how much?",
    why: "Peer awards show which programs are funding work like yours, and at what size.",
    match: { source: "usaspending-assistance", sector: "cdfi" } },
  { id: "cd-services", sector: "cdfi", agent: "Early-signal agent", source: "SAM.gov",
    q: "Which agencies are buying loan servicing, underwriting or impact reporting services?",
    why: "CDFIs and their tech partners can bid on these as contractors.",
    match: { source: "sam", sector: "cdfi" } },
  { id: "cd-collide", sector: "cdfi", agent: "Calendar agent", source: "All sources",
    q: "Which deadlines collide, so we can stagger applications and match funds?",
    why: "Two NOFAs due the same week split your team and your match.",
    match: { sector: "cdfi", kinds: ["due"], withinDays: 120 } },
];

export const SOURCES = {
  usaspending: { label: "Expiring contracts", origin: "USAspending", key: null },
  "usaspending-assistance": { label: "Peer awards", origin: "USAspending", key: null },
  sam: { label: "Sources sought, RFIs and solicitations", origin: "SAM.gov", key: "SAM_API_KEY" },
  grants: { label: "Grant forecasts and NOFOs", origin: "Grants.gov", key: null },
  federalregister: { label: "Funding notices", origin: "Federal Register", key: null },
  fitcheck: { label: "Your past awards", origin: "fit check", key: null },
};
