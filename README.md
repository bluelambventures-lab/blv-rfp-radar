<p align="center">
  <a href="https://bluelambventures-lab.github.io/blv-rfp-radar/"><img src="docs/preview.png" alt="RFP Radar: a calendar of upcoming RFP deadlines and follow-ups" width="900"></a>
</p>
<h3 align="center"><a href="https://bluelambventures-lab.github.io/blv-rfp-radar/">Open the live bid calendar →</a></h3>

<p align="center">
  <img src="docs/assets/blv-lamb-256.png" alt="Blue Lamb Ventures" width="120">
</p>

<h1 align="center">Blue Lamb Ventures · RFP Radar</h1>
<p align="center"><b>Technology • Capital • Community</b></p>

**Our bid calendar, filled by BLV agents.** Once a week, a set of small agents reads public procurement and grant sources for three kinds of teams, GovTech, PropTech and CDFI. They put every deadline, industry day, follow-up and recompete on one calendar, score each one against your profile, and give you an `.ics` file for Google Calendar, Outlook or Apple Calendar. They only draft. Nothing is submitted, registered or emailed for you.

**Open the page:** `docs/index.html` (run `npm run serve`, then go to http://localhost:8000). To host it, turn on GitHub Pages from `main` / `docs`. On a private repository, Pages needs a paid GitHub plan.

## The questions it answers

Each sector gets the questions its teams ask about RFPs. Each question has an agent that answers it from public data on every run.

| Sector | Question | Agent · source |
|---|---|---|
| GovTech | Which IT contracts in our NAICS codes end in the next 12 months, and who holds them? | Recompete agent · USAspending |
| GovTech | Which agencies posted sources sought or RFIs we can answer before the RFP is written? | Early-signal agent · SAM.gov |
| GovTech | Which open solicitations are small business, 8(a), WOSB, HUBZone or SDVOSB set-asides? | Fit-check agent · SAM.gov |
| GovTech | When are the response, Q&A and industry day deadlines this quarter? | Calendar agent · SAM.gov |
| GovTech | Which federal grants give states and cities money they will spend on technology RFPs? | Funding agent · Grants.gov |
| PropTech | Which HUD and housing authority programs fund housing data, inspections or tenant systems? | Funding agent · Grants.gov |
| PropTech | Which agencies are buying permitting, property management or land records software? | Early-signal agent · SAM.gov |
| PropTech | Which federal property management and real estate contracts end soon? | Recompete agent · USAspending |
| PropTech | What is due in the next 90 days, and does it fit our past work? | Calendar agent · Grants.gov + SAM.gov |
| CDFI | When do CDFI Fund rounds (FA/TA, CMF, NMTC, BEA, Native initiatives) open and close? | Notice agent · Federal Register |
| CDFI | Which HUD, USDA, SBA and Treasury programs let a CDFI lend, re-grant or build capacity? | Funding agent · Grants.gov |
| CDFI | Which awards did peer CDFIs win, from which agencies, and for how much? | Peer-award agent · USAspending |
| CDFI | Which agencies are buying loan servicing, underwriting or impact reporting services? | Early-signal agent · SAM.gov |
| CDFI | Which deadlines collide, so we can stagger applications and match funds? | Calendar agent · all sources |

Change the questions, NAICS codes and keywords in [`agents/config.mjs`](agents/config.mjs), and your firm's profile (NAICS, certifications, agencies you've won with) in [`agents/profile.json`](agents/profile.json).

## The agents

| Agent | What it does | Needs |
|---|---|---|
| Recompete agent | Finds contracts in each sector's NAICS codes that end within 12 months and puts a watch on the calendar 6 months before the end date. | nothing |
| Peer-award agent | Lists the largest recent grants to CDFIs. | nothing |
| Funding agent | Pulls forecasted and posted grant opportunities by keyword. Posted ones land on their close date, forecasts on their expected open date. | nothing |
| Notice agent | Reads CDFI Fund notices in the Federal Register and puts the application deadline on the calendar. | nothing |
| Early-signal agent | Pulls sources sought, RFIs, presolicitations, special notices and solicitations from the last 60 days. Adds a follow-up two days after each sources sought is due. | `SAM_API_KEY` secret ([free key](https://sam.gov/profile/details)) |
| Fit-check agent | Scores every signal 0 to 100 from keywords, NAICS, set-aside eligibility and past agencies. With a key, Claude also reviews the top 20 per sector and writes why it fits and a next step. | optional `ANTHROPIC_API_KEY` secret |

The **Weekly signal run** workflow (`.github/workflows/agents.yml`) runs every Monday at 13:00 UTC and whenever you start it from the Actions tab. It runs the tests and the agents, then commits `docs/data/signals.json`. One failing source never stops the others. If every source fails, the last good file stays.

Add secrets under **Settings → Secrets and variables → Actions**.

## Run it locally

```bash
npm install
npm test
SAM_API_KEY=... node agents/run.mjs   # both keys are optional
npm run serve
```

> *Signals come from public sources. Always confirm dates and requirements in the official notice before responding.*
