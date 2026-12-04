// Trainingsbuch – Trainingsplan (Stand 21.11.2026, mit Aurora abgestimmt)
// Kraft 3× pro Woche im Wechsel Tag A / Tag B, Laufen 2× pro Woche locker.
// 04.12.: Bankdrücken, Kniebeugen, Rumänisches Kreuzheben schwer (4–6 Wdh.), Ausfallschritt 6–10. Hangboard hat eigene Pläne (hangboard.js).
// Steigerung: Wiederholungsbereich je Übung. Schaffst du an einem Gewicht in allen Sätzen die obere Zahl,
// schlägt die App beim nächsten Mal den nächsten Gewichtsschritt vor (Gym hat nur 5-kg-Schritte).
// Gehalten wird nur nach Befinden, in jeder Zyklusphase gleich (Studienlage 30.11., mit Aurora 01.12.):
// schlechtes Befinden, starke Blutung, Krämpfe/Schmerzen oder Müdigkeit heute = halten. Die Phase wird nur angezeigt.

(function () {
  const PLAN = {
    // Hauptübungen schwer (Wunsch 04.12.): 4–6 Wdh., 1–2 im Tank. Ergänzungen bleiben im höheren Bereich.
    A: [
      { u: "Bankdrücken", lo: 4, hi: 6, start: 50, step: 5, haupt: true },
      { u: "Kniebeugen", lo: 4, hi: 6, start: 60, step: 5, haupt: true },
      { u: "Klimmzug", lo: 3, hi: 6, start: 12, step: 4, extra: true, hint: "Bei Ziehen im Ringband eine Stufe zurück." },
      { u: "Beine anziehen im Liegestütz", lo: 8, hi: 15, bw: true },
    ],
    B: [
      { u: "Rumänisches Kreuzheben", lo: 4, hi: 6, start: 80, step: 5, haupt: true },
      { u: "Ausfallschritt", lo: 6, hi: 10, start: 45, step: 5, side: true },
      { u: "Trizeps-Dips", lo: 5, hi: 10, bw: true, extra: true, step: 2.5 }, // ab 3 × 10: +2,5 kg anhängen, wieder bei 3 × 5 anfangen (30.11.)
      { u: "Beine anziehen im Liegestütz", lo: 8, hi: 15, bw: true },
    ],
  };
  const KRAFT_PRO_WOCHE = 3, LAUF_PRO_WOCHE = 2, BOULDER_PRO_WOCHE = 4, PULS_MAX = 140, LAUF_ZIEL_MIN = 45;

  const DAY = 864e5;
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const todayISO = () => { const n = new Date(); return iso(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); };
  const weekStart = (s) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return iso(d); };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const de = (n) => Number(n).toLocaleString("de-DE");
  // Zwei Trainings im Wechsel (intern A und B), damit jede Übung genug Pause bekommt
  const kg = (ex, w) => ex.bw && !w ? "ohne Gewicht" : ex.hang ? (w < 0 ? de(-w) + " kg Entlastung" : w > 0 ? "+" + de(w) + " kg" : "Körpergewicht") : (ex.extra ? "+" : "") + de(w) + " kg";
  const HAUPT_TIPP = "2–3 Min. Pause, 1–2 Wdh. im Tank lassen.";

  // Welcher Tag ist dran? Nach dem letzten Krafttraining der andere.
  function nextDay(kraft) {
    const dates = [...new Set(kraft.map((r) => r.datum))].sort();
    if (!dates.length) return { next: "A", last: null };
    const last = dates[dates.length - 1];
    const us = new Set(kraft.filter((r) => r.datum === last).map((r) => r.uebung));
    const score = (k) => PLAN[k].filter((e) => !PLAN[k === "A" ? "B" : "A"].some((x) => x.u === e.u) && us.has(e.u)).length;
    const was = score("B") > score("A") ? "B" : "A";
    return { next: was === "A" ? "B" : "A", was, last };
  }

  // Ziel für eine Übung aus dem letzten Training
  function target(ex, kraft, hold) {
    const rows = kraft.filter((r) => r.uebung === ex.u);
    if (!rows.length) return { w: ex.bw ? null : ex.start, aim: ex.lo, info: "Startwert" };
    if (ex.sek) {
      // Halteübung (Hangboard): alle Sätze die volle Zeit gehalten → nächster Gewichtsschritt (weniger Entlastung)
      const d0 = rows.reduce((m, r) => (r.datum > m ? r.datum : m), "");
      const st = rows.filter((r) => r.datum === d0).sort((a, b) => (a.satz ?? 0) - (b.satz ?? 0));
      const sec = (r) => Number(r.dauer_s) || 0, wt0 = (r) => Number(r.gewicht_kg) || 0;
      const w0 = st.length ? wt0(st[st.length - 1]) : ex.start;
      const inf = "Zuletzt: " + st.map((r) => sec(r) + " s" + (wt0(r) ? " @ " + de(wt0(r)) : "")).join(", ");
      const voll = st.length >= Math.min(ex.sets || 3, 3) && st.every((r) => sec(r) >= ex.hi);
      if (voll && !hold) return { w: w0 + ex.step, aim: ex.lo, up: true, info: inf, upText: w0 < 0 ? "Alle Hänger gehalten: " + de(ex.step) + " kg weniger Entlastung." : "Alle Hänger gehalten: " + de(ex.step) + " kg dazu." };
      return { w: w0, aim: ex.lo, info: inf, holdText: voll && hold ? (typeof hold === "string" ? hold : "Steigern, wenn es dir besser geht.") : "" };
    }
    const d = rows.reduce((m, r) => (r.datum > m ? r.datum : m), "");
    const sets = rows.filter((r) => r.datum === d).sort((a, b) => (a.satz ?? 0) - (b.satz ?? 0));
    const reps = (r) => Number(r.wdh) || 0, wt = (r) => Number(r.gewicht_kg) || 0;
    const info = "Zuletzt: " + sets.map((r) => reps(r) + "×" + (wt(r) ? " " + de(wt(r)) : "")).join(", ");
    if (ex.bw && !sets.some(wt)) {
      const rs = sets.map(reps);
      const all = rs.length >= 2 && rs.every((x) => x >= ex.hi);
      // Mit Zusatzgewicht (Dips): ab 3 × obere Zahl das erste Gewicht anhängen und wieder unten anfangen
      if (all && ex.extra && ex.step && !hold) return { w: ex.step, aim: ex.lo, up: true, info, upText: "Alle Sätze geschafft: jetzt " + de(ex.step) + " kg anhängen." };
      if (all && ex.extra && ex.step) return { w: null, aim: ex.hi, info, holdText: typeof hold === "string" ? hold : "Gewicht anhängen, wenn es dir besser geht." };
      if (all) return { w: null, aim: ex.hi, up: !hold, info, upText: "Alle Sätze geschafft: langsamer ausführen oder etwas Gewicht dazu." };
      return { w: null, aim: Math.min(ex.hi, Math.max(ex.lo, Math.min(...rs) + 1)), info };
    }
    const ok = sets.filter((r) => reps(r) >= ex.lo);
    let w = ok.length ? Math.max(...ok.map(wt)) : Math.min(...sets.map(wt));
    const atW = sets.filter((r) => wt(r) === w).map(reps);
    const done = atW.length >= 2 && atW.every((x) => x >= ex.hi);
    if (done && !hold) return { w: w + (ex.step || 5), aim: ex.lo, up: true, info };
    if (done) return { w, aim: ex.hi, info, holdText: typeof hold === "string" ? hold : "Steigern, wenn es dir besser geht." };
    return { w, aim: Math.min(ex.hi, Math.max(ex.lo, Math.min(...atW) + 1)), info };
  }

  // Zyklusphase nur anzeigen, sie steuert nichts mehr (01.12.: keine Sperre in Lutealphase oder Periode)
  function zyklusInfo(cache) {
    const z = window.TBCharts && window.TBCharts.zyklusHeute(cache);
    return z && !z.overdue && z.phase ? `${PN(z.phase)}: steigern, wenn du dich gut fühlst.` : "";
  }
  // Befinden heute: an jedem Tag gleich. Halten bei Zustand (krank, erschöpft) oder Beschwerden im Tages-Check.
  const HALT_SYMPTOME = ["Krämpfe", "Kopfweh", "Rückenschmerzen", "Müde", "Schlecht geschlafen"];
  function befindenHalt(cache, sick) {
    if (sick && sick.status !== "verletzt") return `Du bist gerade ${sick.status === "erschoepft" ? "erschöpft" : sick.status}: Gewicht halten.`;
    const tag = (cache.zyklus_tag || []).find((r) => r.datum === todayISO());
    if (!tag) return "";
    const why = (tag.symptome || []).filter((x) => HALT_SYMPTOME.includes(x));
    if (tag.blutung === "Stark") why.unshift("starke Blutung");
    return why.length ? `Heute ${why.join(", ")}: Gewicht halten.` : "";
  }
  function krank(cache) {
    const t = todayISO();
    return (cache.befinden || []).find((r) => r.status !== "gut" && r.datum_von <= t && (!r.datum_bis || t <= r.datum_bis));
  }

  function card(parent, title, note) {
    const c = document.createElement("div");
    c.className = "glass c-card plan";
    c.innerHTML = `<h3 class="c-title">${esc(title)}</h3>${note ? `<p class="c-note">${esc(note)}</p>` : ""}`;
    parent.appendChild(c);
    return c;
  }
  const dots = (n, of) => `<span class="p-dots" aria-label="${n} von ${of}">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;

  function kraft(parent, cache) {
    const rows = cache.kraft || [];
    const t = todayISO(), wk = weekStart(t);
    const n = new Set(rows.filter((r) => r.datum >= wk).map((r) => r.datum)).size;
    const { next, was, last } = nextDay(rows);
    const zText = zyklusInfo(cache), sick = krank(cache), verl = window.TBVerletzt(cache.befinden);
    // Verletzt: keine Steigerung, Gewicht halten (Wunsch 30.11.). Sonst entscheidet nur das Befinden (01.12.).
    const bHalt = befindenHalt(cache, sick);
    const hold = verl ? "Steigerung erst, wenn du wieder fit bist." : bHalt || false;
    const head = last === t ? "Heute erledigt ✓" : "";
    const c = card(parent, "Dein Plan", head);
    const items = PLAN[next].map((ex) => {
      const g = target(ex, rows, hold);
      const n = ex.sets || 3, hint = ex.haupt ? HAUPT_TIPP : ex.hint;
      const goal = `${n} × ${g.aim}${ex.sek ? " Sek." : ""}${ex.side ? " pro Seite" : ""}${g.w != null ? " · " + kg(ex, g.w) : ""}`;
      const tag = g.up ? `<span class="p-up">${g.w != null ? "↑ " + de(ex.step || 5) + " kg" + (ex.hang && g.w <= 0 ? "" : " mehr") : "↑ schaffst du"}</span>` : "";
      const sub = [g.info && (g.upText || g.holdText || hint) ? g.info + "." : g.info, g.upText, g.holdText, hint].filter(Boolean).join(" ");
      return { ex, g, html: `<div class="p-row"><div class="p-top"><span class="p-name">${window.TBExIcon ? window.TBExIcon(ex.u) : ""}<b>${esc(ex.u)}</b></span>${tag}</div><div class="p-goal">${esc(goal)}</div><div class="p-sub">${esc(sub)}</div></div>` };
    });
    c.insertAdjacentHTML("beforeend", `
      <div class="p-week">Krafttraining diese Woche ${dots(n, KRAFT_PRO_WOCHE)} <span>${n} von ${KRAFT_PRO_WOCHE}</span></div>
      ${window.VWARN(verl)}
      ${sick && sick.status !== "verletzt" ? `<p class="p-warn">Du hast gerade „${esc(sick.status === "erschoepft" ? "erschöpft" : sick.status)}“ eingetragen: nur leicht trainieren oder Pause.</p>` : ""}
      ${bHalt && !verl && !(sick && sick.status !== "verletzt") ? `<p class="c-note">${esc(bHalt)}</p>` : zText && !verl && !sick ? `<p class="c-note">${esc(zText)}</p>` : ""}
      ${items.map((i) => i.html).join("")}
      <button type="button" class="btn small-btn p-start wide-btn">Training eintragen</button>
      <details class="z-why"><summary>ⓘ Was heißt „↑ 5 kg mehr“?</summary><p>Du hast beim letzten Mal in allen Sätzen die obere Zahl geschafft. Deshalb kommt jetzt das nächste Gewicht dran und du fängst wieder unten im Wiederholungsbereich an.</p></details>`);
    c.querySelector(".p-start").addEventListener("click", () => {
      window.dispatchEvent(new CustomEvent("tb-plan", { detail: items.map((i) => ({ u: i.ex.u, w: i.g.w, a: i.g.aim, n: i.ex.sets || 3, s: !!i.ex.sek, iv: i.ex.hang ? [i.ex.hi, 180, i.ex.sets || 5] : null })) }));
    });
  }

  function laufen(parent, cache) {
    const rows = (cache.laufen || []).slice().sort((a, b) => a.datum.localeCompare(b.datum));
    const wk = weekStart(todayISO());
    const n = rows.filter((r) => r.datum >= wk).length;
    const last = rows[rows.length - 1];
    const lastMin = last && last.dauer_s ? Math.round(last.dauer_s / 60) : null;
    const next = lastMin == null ? 30 : Math.min(LAUF_ZIEL_MIN, Math.max(20, lastMin + 5));
    const hf = last && Number(last.avg_hf);
    const c = card(parent, "Dein Plan");
    c.insertAdjacentHTML("beforeend", `${window.VWARN(window.TBVerletzt(cache.befinden))}
      <div class="p-week">Läufe diese Woche ${dots(Math.min(n, LAUF_PRO_WOCHE), LAUF_PRO_WOCHE)} <span>${n} von ${LAUF_PRO_WOCHE}</span></div>
      <div class="p-row"><div class="p-top"><b>Nächster Lauf</b></div><div class="p-goal">${next} Min. · Puls unter ${PULS_MAX}</div>
      <div class="p-sub">${lastMin != null ? `Zuletzt ${lastMin} Min.${hf ? `, Ø ${hf} bpm` : ""}. ` : ""}${hf && hf > PULS_MAX ? "Der Puls war etwas hoch: öfter kurz gehen, bis er wieder unten ist." : next >= LAUF_ZIEL_MIN ? "45 Minuten erreicht: Dauer halten, das Tempo kommt von selbst." : "Jede Woche etwa 5 Minuten länger, bis 45 Minuten."}</div></div>
      <p class="c-hint">Am besten an Tagen ohne Krafttraining.</p>`);
  }

  function woche(parent, cache) {
    const wk = weekStart(todayISO());
    const k = new Set((cache.kraft || []).filter((r) => r.datum >= wk).map((r) => r.datum)).size;
    const l = (cache.laufen || []).filter((r) => r.datum >= wk).length;
    const bo = new Set((cache.bouldern || []).filter((r) => r.datum >= wk).map((r) => r.datum)).size;
    const c = card(parent, "Dein Plan diese Woche");
    c.querySelector(".c-title").insertAdjacentHTML("beforeend", " " + CHEV());
    c.insertAdjacentHTML("beforeend", `${window.VWARN(window.TBVerletzt(cache.befinden))}
      <div class="p-week">Bouldern ${dots(Math.min(bo, BOULDER_PRO_WOCHE), BOULDER_PRO_WOCHE)} <span>${bo} von ${BOULDER_PRO_WOCHE}${bo > BOULDER_PRO_WOCHE ? " +" + (bo - BOULDER_PRO_WOCHE) : ""}</span></div>
      <div class="p-week">Kraft ${dots(Math.min(k, KRAFT_PRO_WOCHE), KRAFT_PRO_WOCHE)} <span>${k} von ${KRAFT_PRO_WOCHE}</span></div>
      <div class="p-week">Laufen ${dots(Math.min(l, LAUF_PRO_WOCHE), LAUF_PRO_WOCHE)} <span>${l} von ${LAUF_PRO_WOCHE}</span></div>`);
    // Ganze Karte führt zum Plan unter Training → Kraft
    c.classList.add("p-link");
    c.setAttribute("role", "link");
    c.addEventListener("click", () => {
      location.hash = "#training";
      setTimeout(() => document.querySelector('.chip[data-sport="kraft"]')?.click(), 0);
    });
  }

  // ---------- Deine Ziele: was wann erreicht werden soll ----------
  // Tempo je Übung aus deinem Verlauf (Wochen pro 5-kg-Schritt), sonst übliche Werte für Fortgeschrittene-Anfängerinnen
  const WOCHEN_PRO_SCHRITT = { "Bankdrücken": 4, "Kniebeugen": 4, "Rumänisches Kreuzheben": 4, "Ausfallschritt": 4, "Klimmzug": 4 };
  const MONATE = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."];
  function wann(weeks) {
    if (weeks <= 0.5) return "nächstes Training";
    const d = new Date(Date.now() + weeks * 7 * DAY), day = d.getDate();
    const teil = day <= 10 ? "Anfang" : day <= 20 ? "Mitte" : "Ende";
    return `${teil} ${MONATE[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? " ’" + String(d.getFullYear()).slice(2) : ""}`;
  }
  function arbeitsgewicht(ex, rows, d) {
    const sets = rows.filter((r) => r.datum === d), wt = (r) => Number(r.gewicht_kg) || 0;
    const ok = sets.filter((r) => (Number(r.wdh) || 0) >= ex.lo);
    return ok.length ? Math.max(...ok.map(wt)) : Math.max(...sets.map(wt));
  }
  function tempo(ex, kraft) {
    const rows = kraft.filter((r) => r.uebung === ex.u && Number(r.gewicht_kg) > 0);
    const dates = [...new Set(rows.map((r) => r.datum))].sort();
    const def = WOCHEN_PRO_SCHRITT[ex.u] || 4;
    if (dates.length < 3) return def;
    const w0 = arbeitsgewicht(ex, rows, dates[0]), w1 = arbeitsgewicht(ex, rows, dates[dates.length - 1]);
    const weeks = (new Date(dates[dates.length - 1]) - new Date(dates[0])) / (7 * DAY);
    const steps = (w1 - w0) / (ex.step || 5);
    if (steps <= 0 || weeks < 2) return def;
    return Math.min(6, Math.max(4, weeks / steps)); // höchstens alle 4 Wochen einplanen: an schlechten Tagen wird gehalten
  }
  const ZIEL_WOCHEN = 13; // etwa 3 Monate

  // Zwei feste Termine für alle Übungen: Mitte nächsten Monats (mind. 3 Wochen) und Ende des Monats in etwa 3 Monaten
  function meilensteine() {
    const now = new Date(), t = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    let m1 = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 15));
    while ((m1 - t) / DAY < 21) m1 = new Date(Date.UTC(m1.getUTCFullYear(), m1.getUTCMonth() + 1, 15));
    const m2 = new Date(Date.UTC(m1.getUTCFullYear(), m1.getUTCMonth() + 3, 0));
    const lbl = (d, teil) => `${teil} ${MONATE[d.getUTCMonth()]}${d.getUTCFullYear() !== now.getFullYear() ? " ’" + String(d.getUTCFullYear()).slice(2) : ""}`;
    return [{ w: (m1 - t) / (7 * DAY), l: lbl(m1, "Mitte") }, { w: (m2 - t) / (7 * DAY), l: lbl(m2, "Ende") }];
  }
  function ziele(parent, cache, sport) {
    const kr = cache.kraft || [];
    const seen = new Set(), exs = [];
    ["A", "B"].forEach((k) => PLAN[k].forEach((e) => { if (!seen.has(e.u)) { seen.add(e.u); exs.push(e); } }));
    const ms = meilensteine();
    const c = card(parent, "Deine Ziele");
    const rows = exs.filter((ex) => !ex.sek).map((ex) => {
      const g = target(ex, kr, false), pro = ex.side ? " pro Seite" : "";
      if (ex.bw && g.w == null) {
        const has = kr.some((r) => r.uebung === ex.u);
        const now = has ? Math.max(1, g.aim - (g.up ? 0 : 1)) : null, base = now == null ? ex.lo : now;
        const at = (w) => Math.min(ex.hi, base + Math.floor(w)); // etwa 1 Wiederholung pro Woche
        // Dips: nach 3 × obere Zahl kommt Gewicht dran, dann wieder etwa 1 Wiederholung pro Woche
        const mitGewicht = (w) => { const r = w - (ex.hi - base) - 1; if (r < 0) return null; const n = Math.floor(r / (ex.hi - ex.lo + 1)); return `${kg(ex, ex.step * (n + 1))}\n3 × ${Math.min(ex.hi, ex.lo + Math.floor(r) % (ex.hi - ex.lo + 1))}`; };
        return { u: ex.u, now: now == null ? "noch offen" : `3 × ${now}`, m: ms.map((m) => (ex.extra && ex.step && mitGewicht(m.w)) || (at(m.w) >= ex.hi && base >= ex.hi ? "langsamer oder mit Gewicht" : `3 × ${at(m.w)}`)) };
      }
      const step = ex.step || 5, wps = tempo(ex, kr);
      const now = g.up ? g.w - step : g.w, firstIn = g.up ? 0 : wps;
      const nowReps = g.up ? ex.hi : g.aim;
      const at = (w) => { const n = w < firstIn ? 0 : 1 + Math.floor((w - firstIn) / wps); return n ? `${kg(ex, now + n * step)}\n3 × ${ex.lo}${pro}` : `${kg(ex, now)}\n3 × ${ex.hi}${pro}`; };
      return { u: ex.u, now: `${kg(ex, now)}\n3 × ${nowReps}${pro}`, m: ms.map((m) => at(m.w)) };
    });
    const lauf = (cache.laufen || []).slice().sort((a, b) => a.datum.localeCompare(b.datum));
    const lm = lauf.length && lauf[lauf.length - 1].dauer_s ? Math.round(lauf[lauf.length - 1].dauer_s / 60) : null;
    const lAt = (w) => Math.min(LAUF_ZIEL_MIN, (lm == null ? 25 : lm) + Math.floor(w) * 5);
    const head = `<div class="z-head"><span></span><span>jetzt</span><span>${esc(ms[0].l)}</span><span>${esc(ms[1].l)}</span></div>`;
    if (sport === "laufen") {
      c.insertAdjacentHTML("beforeend", `${head}<div class="z-row"><b>Laufen</b><span class="z-now">${lm != null ? lm + " Min." : "noch offen"}</span>
        <span>${lAt(ms[0].w)} Min. locker</span><span class="z-end">${lAt(ms[1].w)} Min., schneller bei gleichem Puls</span></div>`);
      return;
    }
    c.insertAdjacentHTML("beforeend", `
      ${head}
      ${rows.map((r) => `<div class="z-row"><b>${esc(r.u.replace(" im Liegestütz", ""))}</b>
        <span class="z-now">${esc(r.now)}</span><span>${esc(r.m[0])}</span><span class="z-end">${esc(r.m[1])}</span></div>`).join("")}
      <details class="z-why"><summary>ⓘ Wie rechnet die App?</summary><p>Bei jedem neuen Gewicht fängst du unten im Bereich an und steigerst die Wiederholungen bis zur oberen Zahl, dann kommt das nächste Gewicht (5-kg-Schritte). Das Tempo kommt aus deinem bisherigen Verlauf. An Tagen, an denen es dir nicht gut geht, wird gehalten, deshalb sind es Schätzungen.</p></details>`);
  }

  window.TBPlan = { kraft, laufen, woche, ziele, PLAN };
})();
