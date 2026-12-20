// Fit-check agent (optional). With an ANTHROPIC_API_KEY secret, Claude reads the top signals for each
// sector against your profile and writes a one-line "why it fits" and a drafted next step.
// It only drafts: nothing is submitted, emailed or registered on your behalf.
import Anthropic from "@anthropic-ai/sdk";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reviews"],
  properties: {
    reviews: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "fits", "why", "next_step"],
        properties: {
          id: { type: "string" },
          fits: { type: "boolean" },
          why: { type: "string", description: "One sentence, under 25 words, on why this does or does not fit." },
          next_step: { type: "string", description: "One concrete next step a capture lead would take this week, under 20 words." },
        },
      },
    },
  },
};

export async function fitCheck({ signals, sectors, profile, env, log, limit = 20 }) {
  if (!env.ANTHROPIC_API_KEY) { log("fit check: rules only (no ANTHROPIC_API_KEY)"); return { skipped: "Add an ANTHROPIC_API_KEY secret for Claude's fit notes." }; }
  const client = new Anthropic();
  let reviewed = 0;
  for (const [key, sector] of Object.entries(sectors)) {
    const top = signals.filter((s) => s.sectors.includes(key) && s.date).sort((a, b) => b.fit.score - a.fit.score).slice(0, limit);
    if (!top.length) continue;
    const brief = top.map((s) => ({ id: s.id, kind: s.kind, date: s.date, title: s.title, agency: s.agency, detail: s.detail, set_aside: s.setAside || null, rule_score: s.fit.score }));
    try {
      const res = await client.beta.messages.create({
        model: "claude-opus-5-5",
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
        system: "You are a capture analyst at Blue Lamb Ventures. You review public procurement and grant signals for a client and judge fit honestly. You never claim a firm qualifies for a set-aside or certification it has not listed. Your notes are drafts for a person to approve.",
        messages: [{ role: "user", content: `Sector: ${sector.label} (${sector.who}).\nClient profile: ${JSON.stringify(profile[key] || {})}\n\nReview each signal and return one review per id.\n\n${JSON.stringify(brief)}` }],
      });
      if (res.stop_reason === "refusal") { log(`fit check ${key}: declined`); continue; }
      const text = res.content.find((b) => b.type === "text")?.text;
      const parsed = text ? JSON.parse(text) : { reviews: [] };
      const byId = new Map(top.map((s) => [s.id, s]));
      for (const r of parsed.reviews || []) {
        const s = byId.get(r.id);
        if (!s) continue;
        s.fit.agent = { fits: r.fits, why: r.why, next_step: r.next_step };
        s.fit.fits = r.fits;
        reviewed++;
      }
    } catch (err) {
      log(`fit check ${key}: ${err.message}`);
    }
  }
  log(`fit check: Claude reviewed ${reviewed} signals`);
  return { reviewed };
}
