/* Blue Lamb Ventures · RFP Radar shared logic.
   Runs in the browser (window.Radar) and in Node (require), so the agents and the page
   score, date and export signals the same way. No dependencies. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Radar = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const DAY = 86400000;

  // ---- dates (all dates are plain YYYY-MM-DD strings, read as UTC days) ----
  function toDay(d) {
    if (!d) return null;
    if (d instanceof Date) return isNaN(d) ? null : d.toISOString().slice(0, 10);
    const s = String(d).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // MM/DD/YYYY (Grants.gov, SAM.gov)
    if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
    const t = Date.parse(s);
    return isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
  }
  function addDays(day, n) {
    return new Date(Date.parse(day + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
  }
  function daysBetween(a, b) {
    return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY);
  }
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  // First date written out in a notice's "dates" text, e.g. "Applications are due on March 3, 2027."
  function firstDateInText(text) {
    if (!text) return null;
    const re = new RegExp(`(${MONTHS.join("|")})\\s+(\\d{1,2}),\\s+(\\d{4})`, "g");
    let m, best = null;
    while ((m = re.exec(text))) {
      const day = `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
      const before = text.slice(Math.max(0, m.index - 80), m.index).toLowerCase();
      const isDeadline = /(due|deadline|receiv|submi|by|close|no later than)/.test(before);
      if (isDeadline) return day;
      if (!best) best = day;
    }
    return best;
  }

  // Month grid, Monday first: an array of weeks, each an array of 7 YYYY-MM-DD days.
  function monthGrid(year, month /* 0-11 */) {
    const first = new Date(Date.UTC(year, month, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    let day = addDays(first.toISOString().slice(0, 10), -offset);
    const weeks = [];
    do {
      const week = [];
      for (let i = 0; i < 7; i++) { week.push(day); day = addDays(day, 1); }
      weeks.push(week);
    } while (Number(day.slice(5, 7)) - 1 === month);
    return weeks;
  }
  function weekOf(day) {
    const dow = (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;
    const start = addDays(day, -dow);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }

  // ---- fit check ----
  const SET_ASIDE = /(small business|8\(a\)|8a|wosb|women-owned|hubzone|sdvosb|service-disabled|veteran)/i;
  function hasSetAside(text) { return SET_ASIDE.test(text || ""); }

  // Whole-word match allowing a short suffix ("api" must not match "capital", "land" not "landscape";
  // "loan" still matches "loans").
  function hasWord(text, word) {
    const w = String(word).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${w}[a-z]{0,3}($|[^a-z0-9])`, "i").test(text || "");
  }

  // Score 0-100 from keyword overlap with the sector, NAICS match, set-aside eligibility and past awards.
  function fitScore(signal, sector, profile) {
    profile = profile || {};
    const text = `${signal.title || ""} ${signal.detail || ""} ${signal.agency || ""}`.toLowerCase();
    const reasons = [];
    let score = 0;
    const words = (sector.fitKeywords || []).concat(profile.keywords || []);
    const hits = [...new Set(words.filter((w) => hasWord(text, w)))];
    if (hits.length) { score += Math.min(36, hits.length * 12); reasons.push(`mentions ${hits.slice(0, 3).join(", ")}`); }
    const naics = (profile.naics && profile.naics.length ? profile.naics : sector.naics) || [];
    if (signal.naics && naics.includes(String(signal.naics))) { score += 25; reasons.push(`NAICS ${signal.naics} is yours`); }
    if (signal.setAside) {
      const mine = (profile.setAsides || []).map((s) => s.toLowerCase());
      const fits = !mine.length || mine.some((s) => signal.setAside.toLowerCase().includes(s));
      if (fits) { score += 15; reasons.push(`${signal.setAside} set-aside`); }
      else { score -= 20; reasons.push(`set-aside you may not qualify for (${signal.setAside})`); }
    }
    const agencies = (profile.pastAgencies || []).map((a) => a.toLowerCase());
    if (agencies.some((a) => text.includes(a))) { score += 15; reasons.push("an agency you've won with before"); }
    if (signal.kind === "due" && signal.date && profile.today) {
      const left = daysBetween(profile.today, signal.date);
      if (left >= 0 && left < 7) { score -= 10; reasons.push(`only ${left} day${left === 1 ? "" : "s"} left`); }
    }
    score = Math.max(0, Math.min(100, score));
    return { score, fits: score >= 55, reasons };
  }

  // ---- questions ----
  function matches(signal, match, today) {
    if (!match) return false;
    if (match.sector && !(signal.sectors || []).includes(match.sector)) return false;
    if (match.source && signal.source !== match.source) return false;
    if (match.kinds && !match.kinds.includes(signal.kind)) return false;
    if (match.setAside && !signal.setAside) return false;
    if (match.noticeTypes && !match.noticeTypes.includes(signal.noticeType)) return false;
    if (match.withinDays != null) {
      if (!signal.date || !today) return false;
      const d = daysBetween(today, signal.date);
      if (d < 0 || d > match.withinDays) return false;
    }
    return true;
  }
  function answer(question, signals, today) {
    const hits = signals.filter((s) => matches(s, question.match, today));
    hits.sort((a, b) => (b.fit ? b.fit.score : 0) - (a.fit ? a.fit.score : 0) || String(a.date).localeCompare(String(b.date)));
    return hits;
  }
  // Pairs of deadlines within `window` days of each other (for the "which deadlines collide" question).
  function collisions(signals, window) {
    const due = signals.filter((s) => s.kind === "due" && s.date).sort((a, b) => a.date.localeCompare(b.date));
    const out = [];
    for (let i = 0; i < due.length; i++)
      for (let j = i + 1; j < due.length && daysBetween(due[i].date, due[j].date) <= window; j++) out.push([due[i], due[j]]);
    return out;
  }

  // ---- calendar file ----
  function icsEscape(s) {
    return String(s || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
  }
  function fold(line) {
    const out = [];
    while (line.length > 74) { out.push(line.slice(0, 74)); line = " " + line.slice(74); }
    out.push(line);
    return out.join("\r\n");
  }
  const KIND_LABEL = { due: "Response due", event: "Event to attend", followup: "Follow-up", watch: "Watch" };
  function toICS(signals, opts) {
    opts = opts || {};
    const stamp = (opts.now || new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Blue Lamb Ventures//RFP Radar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "X-WR-CALNAME:" + icsEscape(opts.name || "BLV bid calendar")];
    for (const s of signals) {
      if (!s.date) continue;
      const d = s.date.replace(/-/g, "");
      const desc = [KIND_LABEL[s.kind] || s.kind, s.agency, s.detail, s.fit && s.fit.reasons.length ? "Fit: " + s.fit.reasons.join("; ") : "", s.url].filter(Boolean).join("\n");
      lines.push("BEGIN:VEVENT", "UID:" + icsEscape(s.id) + "@rfp-radar.bluelambventures", "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + d, "DTEND;VALUE=DATE:" + addDays(s.date, 1).replace(/-/g, ""),
        fold("SUMMARY:" + icsEscape(`${KIND_LABEL[s.kind] || ""}: ${s.title}`)), fold("DESCRIPTION:" + icsEscape(desc)));
      if (s.url) lines.push(fold("URL:" + s.url));
      if (s.kind === "due") lines.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsEscape(s.title), "TRIGGER:-P3D", "END:VALARM");
      lines.push("END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    return lines.join("\r\n") + "\r\n";
  }

  return { hasWord, toDay, addDays, daysBetween, firstDateInText, monthGrid, weekOf, MONTHS, hasSetAside, fitScore, matches, answer, collisions, toICS, KIND_LABEL };
});
