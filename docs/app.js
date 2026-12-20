/* Blue Lamb Ventures · RFP Radar page. Reads data/signals.json (written by the weekly agent run). */
(function () {
  "use strict";
  const R = window.Radar;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^https:\/\//i.test(u || "") ? u : "");
  const MAX_PER_DAY = 3;

  const params = new URLSearchParams(location.hash.slice(1));
  const state = { data: null, sector: params.get("sector") || "all", view: "month", cursor: null, sourcesOff: new Set(), question: params.get("q") || null };

  fetch("data/signals.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => { state.data = data; state.cursor = firstUsefulMonth(data); renderAll(); })
    .catch(() => { $("month").innerHTML = '<p style="padding:20px">The agents have not written any signals yet. Run the “Weekly signal run” workflow in GitHub Actions.</p>'; });

  function today() { return new Date().toISOString().slice(0, 10); }
  function firstUsefulMonth(data) {
    // Open on this month unless little is left in it, then on the next month with signals.
    const t = today(), monthEnd = R.addDays(R.addDays(t.slice(0, 8) + "01", 32).slice(0, 8) + "01", -1);
    const future = data.signals.filter((s) => s.date && s.date >= t && s.source !== "agent" && inSector(s));
    const leftThisMonth = future.filter((s) => s.date <= monthEnd).length;
    return (leftThisMonth >= 4 || !future.length ? t : future.find((s) => s.date > monthEnd)?.date || t).slice(0, 8) + "01";
  }
  function sectorKeys() { return Object.keys(state.data.sectors); }
  function inSector(s) { return state.sector === "all" || (s.sectors || []).includes(state.sector); }
  function visible() {
    const q = state.question && state.data.questions.find((x) => x.id === state.question);
    return state.data.signals.filter((s) => s.date && inSector(s) && !state.sourcesOff.has(s.source) && (!q || R.matches(s, q.match, today()) || s.source === "agent"));
  }

  function renderAll() {
    const d = state.data;
    const sample = $("sample");
    if (d.sample) { sample.textContent = "Sample signals for illustration. The first weekly agent run replaces them with live data from public sources."; sample.classList.add("on"); }
    renderTabs(); renderSignals(); renderAgentNote(); renderCalendar(); renderQuestions();
  }

  function renderTabs() {
    const tabs = [["all", "All"]].concat(sectorKeys().map((k) => [k, state.data.sectors[k].label]));
    $("tabs").innerHTML = tabs.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${state.sector === k}">${esc(l)}</button>`).join("");
    $("tabs").querySelectorAll("button").forEach((b) => b.onclick = () => {
      state.sector = b.dataset.k; state.question = null; state.cursor = firstUsefulMonth(state.data); syncHash(); renderAll();
    });
    $("dlname").textContent = state.sector === "all" ? "bid-calendar.ics" : `bid-calendar-${state.sector}.ics`;
  }

  function renderSignals() {
    const d = state.data;
    const order = ["usaspending", "sam", "grants", "federalregister", "usaspending-assistance", "fitcheck"];
    $("signals").innerHTML = order.filter((k) => d.sources[k]).map((k) => {
      const src = d.sources[k], run = d.runs[k] || {};
      const off = state.sourcesOff.has(k);
      const n = d.signals.filter((s) => s.source === k && inSector(s)).length;
      const sub = run.skipped ? `<small class="warn">${esc(src.origin)} · off: add ${esc(src.key)}</small>` : run.ok === false ? `<small class="warn">${esc(src.origin)} · failed last run${n ? " · " + n + " kept" : ""}</small>` : `<small>${esc(src.origin)}${k !== "fitcheck" ? " · " + n : ""}</small>`;
      const toggle = k === "fitcheck" ? "disabled checked" : run.skipped ? "disabled" : off ? "" : "checked";
      return `<label class="sig"><input type="checkbox" data-k="${k}" ${toggle}><span><b>${esc(src.label)}</b>${sub}</span></label>`;
    }).join("");
    $("signals").querySelectorAll("input[data-k]").forEach((i) => i.onchange = () => {
      i.checked ? state.sourcesOff.delete(i.dataset.k) : state.sourcesOff.add(i.dataset.k);
      renderCalendar();
    });
  }

  function renderAgentNote() {
    const d = state.data;
    const when = new Date(d.generated_at);
    const drafted = d.signals.filter((s) => s.draft && inSector(s)).length;
    $("agentnote").innerHTML = `Last run ${esc(when.toLocaleDateString(undefined, { month: "short", day: "numeric" }))}. ${drafted ? drafted + " responses drafted. " : ""}Calendar file ready. <em>Nothing sent</em> without your OK.`;
  }

  function renderCalendar() {
    const cur = state.cursor;
    const year = Number(cur.slice(0, 4)), month = Number(cur.slice(5, 7)) - 1;
    const weeks = state.view === "month" ? R.monthGrid(year, month) : [R.weekOf(cur)];
    $("title").textContent = state.view === "month" ? `${R.MONTHS[month]} ${year}` : `Week of ${R.MONTHS[Number(weeks[0][0].slice(5, 7)) - 1].slice(0, 3)} ${Number(weeks[0][0].slice(8))}`;
    $("month").classList.toggle("weekview", state.view === "week");
    const byDay = {};
    for (const s of visible()) (byDay[s.date] = byDay[s.date] || []).push(s);
    const rank = { due: 0, event: 1, followup: 2, watch: 3 };
    const t = today();
    $("month").innerHTML = weeks.map((w) => `<div class="week">${w.map((day) => {
      const list = (byDay[day] || []).sort((a, b) => rank[a.kind] - rank[b.kind] || (b.fit?.score || 0) - (a.fit?.score || 0));
      const cap = state.view === "week" ? 12 : MAX_PER_DAY;
      const out = Number(day.slice(5, 7)) - 1 !== month && state.view === "month";
      return `<div class="day${out ? " out" : ""}${day === t ? " today" : ""}"><span class="n">${Number(day.slice(8))}</span>${list.slice(0, cap).map(evHTML).join("")}${list.length > cap ? `<button class="more" type="button" data-day="${day}">+${list.length - cap} more</button>` : ""}</div>`;
    }).join("")}</div>`).join("");
    $("month").querySelectorAll(".ev").forEach((b) => b.onclick = () => openDetail(b.dataset.id));
    $("month").querySelectorAll(".more").forEach((b) => b.onclick = () => { state.view = "week"; state.cursor = b.dataset.day; syncView(); renderCalendar(); });
    const q = state.question && state.data.questions.find((x) => x.id === state.question);
    $("filtered").innerHTML = q ? `Showing: ${esc(q.agent)} answers · <button type="button" id="clearQ">show all</button>` : "";
    if (q) $("clearQ").onclick = () => { state.question = null; syncHash(); renderCalendar(); renderQuestions(); };
  }

  function evHTML(s) {
    const who = s.incumbent ? "held by " + s.incumbent : s.agency && s.agency.split(/[,(]/)[0];
    const sub = [who, s.draft ? "drafted" : ""].filter(Boolean).join(" · ");
    return `<button type="button" class="ev ${esc(s.kind)}${s.kind === "watch" && !(s.fit && s.fit.fits) ? "" : ""}" data-id="${esc(s.id)}"><span>${esc(shortTitle(s))}</span>${sub ? `<small>${esc(sub)}</small>` : ""}${s.fit && s.fit.fits ? '<span class="fit">✓ fits you</span>' : ""}</button>`;
  }
  function shortTitle(s) {
    const t = s.title || "";
    return t.length > 60 ? t.slice(0, 57) + "…" : t;
  }

  function openDetail(id) {
    const s = state.data.signals.find((x) => x.id === id);
    if (!s) return;
    const fit = s.fit || { reasons: [] };
    const url = safeUrl(s.url);
    $("detail").innerHTML = `<button class="x" type="button" aria-label="Close">×</button>
      <span class="k" style="color:var(--k-${esc(s.kind)})">${esc(R.KIND_LABEL[s.kind] || s.kind)} · ${esc(s.date || "")}</span>
      <h3 id="dTitle">${esc(s.title)}</h3>
      <p>${esc(s.agency || "")}</p>
      <p style="color:var(--soft);font-size:13px">${esc(s.detail || "")}</p>
      ${fit.reasons.length ? `<p><b>Fit check ${fit.score}/100</b>${fit.fits ? " · fits you" : ""}</p><ul>${fit.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
      ${fit.agent ? `<div class="draft"><b>Agent note:</b> ${esc(fit.agent.why)}<br><b>Next step:</b> ${esc(fit.agent.next_step)}</div>` : ""}
      ${url ? `<p><a href="${esc(url)}" target="_blank" rel="noopener">Open the official notice ↗</a></p>` : ""}`;
    $("detail").classList.add("on");
    $("detail").querySelector(".x").onclick = closeDetail;
  }
  function closeDetail() { $("detail").classList.remove("on"); }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDetail(); });

  function renderQuestions() {
    const d = state.data;
    const keys = state.sector === "all" ? sectorKeys() : [state.sector];
    $("qtitle").textContent = state.sector === "all" ? "What GovTech, PropTech and CDFI teams ask about RFPs" : `What ${d.sectors[state.sector].label} teams ask about RFPs`;
    const byId = new Map(d.signals.map((s) => [s.id, s]));
    const t = today();
    $("questions").innerHTML = d.questions.filter((q) => keys.includes(q.sector)).map((q) => {
      // Re-answer in the browser so "next 90 days" stays true between runs.
      const hits = R.answer(q, d.signals, t);
      let body;
      if (q.id === "cd-collide") {
        const pairs = R.collisions(hits, 7);
        body = pairs.length ? `<b>${pairs.length}</b> pairs of deadlines fall within a week of each other<ol>${pairs.slice(0, 3).map(([a, b]) => `<li>${esc(shortTitle(a))} <small>${a.date}</small> and ${esc(shortTitle(b))} <small>${b.date}</small></li>`).join("")}</ol>` : `<b>0</b> deadline collisions in the next 120 days`;
      } else {
        body = `<b>${hits.length}</b> found${hits.length ? `<ol>${hits.slice(0, 3).map((s) => `<li>${safeUrl(s.url) ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(shortTitle(s))}</a>` : esc(shortTitle(s))} <small>${esc(s.date || "")}${s.fit && s.fit.fits ? " · fits you" : ""}</small></li>`).join("")}</ol>` : ""}`;
      }
      const run = d.runs[q.match.source] || {};
      const off = run.skipped ? `<p class="why" style="color:var(--k-due)">${esc(run.note || "")}</p>` : "";
      const canShow = hits.some((s) => s.date);
      return `<article class="q${hits.length ? "" : " empty"}"><div class="meta"><span>${esc(d.sectors[q.sector].label)} · ${esc(q.agent)}</span><span>${esc(q.source)}</span></div>
        <h3>${esc(q.q)}</h3><p class="why">${esc(q.why)}</p>${off}<div class="ans">${body}</div>
        ${canShow ? `<button type="button" class="show" data-q="${esc(q.id)}" aria-pressed="${state.question === q.id}">Show on calendar</button>` : ""}</article>`;
    }).join("");
    $("questions").querySelectorAll(".show").forEach((b) => b.onclick = () => {
      state.question = state.question === b.dataset.q ? null : b.dataset.q;
      if (state.question) {
        const q = d.questions.find((x) => x.id === state.question);
        const first = R.answer(q, d.signals, t).find((s) => s.date && s.date >= t) || R.answer(q, d.signals, t).find((s) => s.date);
        if (first) { state.cursor = first.date.slice(0, 8) + "01"; state.view = "month"; syncView(); }
        document.querySelector(".app").scrollIntoView({ behavior: "smooth", block: "start" });
      }
      syncHash(); renderCalendar(); renderQuestions();
    });
  }

  function syncHash() {
    const p = new URLSearchParams();
    if (state.sector !== "all") p.set("sector", state.sector);
    if (state.question) p.set("q", state.question);
    history.replaceState(null, "", p.toString() ? "#" + p : location.pathname);
  }
  function syncView() { $("vWeek").setAttribute("aria-pressed", state.view === "week"); $("vMonth").setAttribute("aria-pressed", state.view === "month"); }

  function step(dir) {
    if (state.view === "month") {
      const y = Number(state.cursor.slice(0, 4)), m = Number(state.cursor.slice(5, 7)) - 1 + dir;
      state.cursor = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
    } else state.cursor = R.addDays(state.cursor, 7 * dir);
    renderCalendar();
  }
  $("prev").onclick = () => step(-1);
  $("next").onclick = () => step(1);
  $("todayBtn").onclick = () => { state.cursor = state.view === "month" ? today().slice(0, 8) + "01" : today(); renderCalendar(); };
  $("vWeek").onclick = () => { state.view = "week"; if (state.cursor.endsWith("-01")) { const t = today(); state.cursor = t.slice(0, 7) === state.cursor.slice(0, 7) ? t : state.cursor; } syncView(); renderCalendar(); };
  $("vMonth").onclick = () => { state.view = "month"; state.cursor = state.cursor.slice(0, 8) + "01"; syncView(); renderCalendar(); };
  $("dl").onclick = () => {
    if (!state.data) return;
    const label = state.sector === "all" ? "BLV bid calendar" : `BLV bid calendar · ${state.data.sectors[state.sector].label}`;
    const ics = R.toICS(visible().filter((s) => s.date >= today()), { name: label });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = $("dlname").textContent;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
})();
