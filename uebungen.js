// Reiter „Übungen“ unter Training (Wunsch 04.12.): Körperfigur von vorne und hinten, Muskelgruppen antippbar.
// Darunter je Muskelgruppe alle Übungen: was im Plan ist, was du schon gemacht hast, und Ideen (z. B. Bauch fürs Bouldern).
// Die Farbe der Muskeln zeigt, wie viele Sätze in den letzten 14 Tagen auf diese Gruppe gingen.
(() => {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const GRUPPEN = [
    ["brust", "Brust"], ["schultern", "Schultern"], ["ruecken", "Rücken"], ["arme", "Arme"],
    ["finger", "Unterarme & Finger"], ["bauch", "Bauch & Rumpf"], ["vorne", "Beine vorne"], ["hinten", "Po & Beine hinten"],
  ];
  const NAME = Object.fromEntries(GRUPPEN);
  // g = Hauptgruppe, a = arbeitet mit, d = Dosis, t = Tipp, b = gut fürs Bouldern, f = Finger hängen mit (Ringband!)
  const KATALOG = [
    { u: "Bankdrücken", g: "brust", a: ["arme", "schultern"], d: "3 × 4–6 schwer" },
    { u: "Liegestütz", g: "brust", a: ["arme", "bauch"], d: "3 × 8–15", t: "Für zu Hause oder als Aufwärmen." },
    { u: "Trizeps-Dips", g: "arme", a: ["brust", "schultern"], d: "3 × 5–10, dann mit Gewicht" },
    { u: "Schulterdrücken Kurzhantel", g: "schultern", a: ["arme"], d: "3 × 8–12", t: "Drücken nach oben als Ausgleich zum vielen Ziehen.", b: true },
    { u: "Face Pulls", g: "schultern", a: ["ruecken"], d: "3 × 12–15 am Kabelzug", t: "Hält die Schultern gesund, wichtig bei viel Klettern.", b: true },
    { u: "Klimmzug", g: "ruecken", a: ["arme", "finger"], d: "3 × 3–6 mit Gewicht", b: true, f: true },
    { u: "Rudern am Kabel", g: "ruecken", a: ["arme"], d: "3 × 8–12", t: "Ziehen ohne Fingerlast." },
    { u: "Max Hangs 20 mm", g: "finger", a: ["ruecken"], d: "5 × 10 Sek., 3 Min. Pause", t: "Beastmaker 1000, mit Entlastung anfangen.", b: true, f: true },
    { u: "Repeaters 7/3", g: "finger", d: "6 × (7 Sek. hängen, 3 Sek. Pause)", t: "Kraftausdauer für die Finger, erst wenn Max Hangs gut gehen.", b: true, f: true },
    { u: "Pinch", g: "finger", d: "3 × 10–20 Sek. halten", b: true },
    { u: "Unterarm-Strecker mit Band", g: "finger", d: "3 × 15–20", t: "Gegenspieler zum Greifen, gut für Ellbogen und Finger." },
    { u: "Beine anziehen im Liegestütz", g: "bauch", a: ["schultern"], d: "3 × 8–15" },
    { u: "Hollow Hold mit Scheibe", g: "bauch", d: "3 × 20–30 Sek., 2,5–5 kg", t: "Körperspannung wie im Überhang.", b: true },
    { u: "Ab Wheel", g: "bauch", a: ["schultern"], d: "3 × 6–10 von den Knien", b: true },
    { u: "Pallof Press", g: "bauch", d: "3 × 8–10 pro Seite am Kabelzug", t: "Gegen das Verdrehen, hilft beim Füße halten.", b: true },
    { u: "Beinheben hängend", g: "bauch", a: ["finger"], d: "3 × 6–12, später mit Fußgewicht", t: "Am nächsten dran am Bouldern, sobald die Finger passen.", b: true, f: true },
    { u: "Front Lever gehockt", g: "bauch", a: ["ruecken", "finger"], d: "3 × 8–15 Sek.", b: true, f: true },
    { u: "Kniebeugen", g: "vorne", a: ["hinten", "bauch"], d: "3 × 4–6 schwer" },
    { u: "Ausfallschritt", g: "vorne", a: ["hinten"], d: "3 × 6–10 pro Seite" },
    { u: "Pistol Squat mit Hilfe", g: "vorne", a: ["hinten"], d: "3 × 5–8 pro Seite", t: "Einbeinig hochdrücken wie beim Aufsteigen auf hohe Tritte.", b: true },
    { u: "Rumänisches Kreuzheben", g: "hinten", a: ["ruecken"], d: "3 × 4–6 schwer" },
    { u: "Kettlebell Swing", g: "hinten", a: ["bauch", "ruecken"], d: "3 × 12–15" },
    { u: "Hip Thrust", g: "hinten", d: "3 × 8–12", t: "Stärkt den Po für Heel Hooks." , b: true },
    { u: "Zehen heben seitlich", g: "hinten", d: "3 × 12–15" },
  ];
  // Einträge aus deinem Verlauf einer Katalog-Übung zuordnen (z. B. „Pinch groß halb“ → Pinch)
  const zu = (name) => KATALOG.find((k) => name === k.u) || KATALOG.find((k) => name.toLowerCase().startsWith(k.u.toLowerCase().split(" ")[0]) && k.u.split(" ")[0].length > 4)
    || (/^max hangs|^hangboard/i.test(name) ? KATALOG.find((k) => k.u.startsWith("Max Hangs")) : null);

  // ---------- Körperfigur (04.12., zweite Fassung: echte Umrisse und Muskelformen statt Kreise) ----------
  // Jede Form ist für die linke Körperhälfte gezeichnet und wird gespiegelt.
  const SP = (d) => `<path d="${d}"/><path d="${d}" transform="matrix(-1 0 0 1 100 0)"/>`;
  const UMRISS = "M50 27 L45.5 27 Q40 29 34 30.5 Q28 32 26 37 Q24.5 42 24 48 Q22.5 56 22 62 Q20.5 70 19.5 78 Q18.5 86 18 90 Q15.5 93 16.3 98 Q18 101.5 20.2 99 Q21.6 95 22.2 91 Q24 84 26 76 Q27.5 68 29 62 Q30 56 31 50 L32 52 Q33 62 34 70 Q34.6 78 33.6 86 Q32.6 92 33 98 Q33.5 108 35 120 Q36 132 37.5 140 Q38 148 37.5 156 Q37 166 38.5 176 Q39 182 38 186 Q36.5 189.5 40 190 L46 190 Q47 186 46.5 180 Q46 170 46.5 158 Q47 148 47 140 Q47.5 128 48.5 116 Q49.3 106 50 102 Z";
  const sil = `<g class="kf-sil">${SP(UMRISS)}<ellipse cx="50" cy="13" rx="7.5" ry="9"/></g>`;
  const ARM_U = "M26.2 63 Q23 70 21 82 Q20 87 20.3 90 Q22.2 90 23 86 Q26 76 29.2 64 Q27.6 62 26.2 63 Z";
  const HAND = "M18 90.5 Q15.8 93 16.5 97.5 Q18 100.5 20 98.5 Q21.4 95 21.8 91 Z";
  const DELT = "M34 31 Q28 32 26.4 38 Q25.8 44 28 47.5 Q30 41 33.5 37 Z";
  const VORNE = {
    schultern: SP(DELT),
    brust: SP("M49.6 33 Q42 31.5 34.5 32.6 Q31.2 37 32 43 Q38 47.5 45 46.4 Q49 45.4 49.6 42 Z"),
    arme: SP("M28.4 48 Q26 53 26 59 Q27.6 62.4 29.6 60 Q31.2 54 31 48.5 Q29.6 47 28.4 48 Z"),
    finger: SP(ARM_U) + SP(HAND),
    bauch: SP("M49.4 48 L44.6 48 Q44 52 44.4 56 L49.4 56 Z") + SP("M49.4 57.2 L44.4 57.2 L44.4 64.4 L49.4 64.4 Z") + SP("M49.4 65.6 L44.4 65.6 Q44.2 69 44.6 72.6 L49.4 72.6 Z") + SP("M49.4 74 L44.8 74 Q45 80 47 86 L49.4 88 Z") + SP("M43.2 48.5 Q37 48.5 34.6 52 Q34.6 64 35.2 74 Q38.6 78.5 43.4 81 Q42.6 64 43.2 48.5 Z"),
    vorne: SP("M36 99.5 Q34 112 36 126 Q38.6 136 42 138.4 Q46 134 47.6 124 Q48.6 110 48.2 102.5 Q42 97.5 36 99.5 Z"),
  };
  const HINTEN = {
    schultern: SP(DELT),
    ruecken: SP("M47.5 44 Q40 37 34.4 36.4 Q32.2 44 33.2 54 Q35 64 40.4 72 Q45.4 69.4 49.4 61.4 L49.4 50 Z") + SP("M50 24 Q46 27.4 40 30 Q37 31.6 35.6 33.4 Q43 36.2 46.8 44 Q48.8 48 50 52 Z"),
    arme: SP("M27.6 46.4 Q25.4 52 26 59 Q28 62.4 30.2 59.4 Q31.6 53 31 47 Q29.4 45.6 27.6 46.4 Z"),
    finger: SP(ARM_U) + SP(HAND),
    bauch: SP("M49.5 62.5 Q46.2 64.5 45.2 72 Q45 80 47.2 84.5 L49.5 84.5 Z"),
    hinten: SP("M49.5 86 Q42 83.6 36.2 88 Q33.6 96 35.6 104 Q42 108.4 49.5 104.4 Z") + SP("M36 106.4 Q35 118 37 130 Q40 137.4 43 137.4 Q46 130 47.6 120 Q48.6 110 48.2 106.2 Q42 108.8 36 106.4 Z") + SP("M37.6 144 Q35.6 152 37 160 Q39 166.4 42 164.4 Q46 158 46.6 150 Q46 144 43 142.4 Q40 142.2 37.6 144 Z"),
  };
  const figur = (teile, label, stufe, aktiv) => `<svg class="kf" viewBox="0 0 100 200" role="img" aria-label="Körper ${label}">${sil}
    ${Object.entries(teile).map(([g, d]) => `<g class="kf-m s${stufe[g] || 0}${aktiv === g ? " on" : ""}" data-kg="${g}" role="button" aria-label="${esc(NAME[g])}"><title>${esc(NAME[g])}</title>${d}</g>`).join("")}
    <text x="50" y="199" text-anchor="middle" class="kf-l">${label}</text></svg>`;

  let aktiv = null;
  function render(box, cache) {
    const kraft = cache.kraft || [];
    const t14 = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
    // Sätze je Gruppe (14 Tage): Hauptgruppe zählt voll, mitarbeitende halb
    const saetze = {}, verlauf = {};
    kraft.forEach((r) => {
      const k = zu(r.uebung || "");
      const key = k ? k.u : r.uebung;
      const v = (verlauf[key] = verlauf[key] || { n: 0, last: "", namen: new Set() });
      v.n++; v.namen.add(r.uebung); if (r.datum > v.last) v.last = r.datum;
      if (k && r.datum >= t14) { saetze[k.g] = (saetze[k.g] || 0) + 1; (k.a || []).forEach((g) => (saetze[g] = (saetze[g] || 0) + 0.5)); }
    });
    const stufe = Object.fromEntries(Object.entries(saetze).map(([g, n]) => [g, n >= 18 ? 3 : n >= 8 ? 2 : n > 0 ? 1 : 0]));
    const plan = new Set(window.TBPlan ? ["A", "B"].flatMap((k) => window.TBPlan.PLAN[k].map((e) => e.u)) : []);
    const fremd = Object.keys(verlauf).filter((u) => !KATALOG.some((k) => k.u === u));
    const dat = (d) => { const [, m, t] = d.split("-"); return `${+t}.${+m}.`; };

    const zeile = (k) => {
      const v = verlauf[k.u], imPlan = plan.has(k.u);
      const badges = [imPlan ? `<span class="ub plan">im Plan</span>` : v ? `<span class="ub done">gemacht</span>` : `<span class="ub idee">Idee</span>`,
        k.b ? `<span class="ub boulder">Bouldern</span>` : "", k.f ? `<span class="ub finger" title="Die Finger tragen mit: bei Ziehen im Ringband weglassen">Finger</span>` : ""].join("");
      const mit = (k.a || []).map((g) => NAME[g]).join(", ");
      return `<div class="u-row${imPlan ? " im-plan" : ""}">${window.TBExIcon ? window.TBExIcon(k.u) : ""}<div class="u-txt">
        <div class="u-top"><b>${esc(k.u)}</b>${badges}</div>
        <div class="u-d">${esc(k.d)}${mit ? ` · auch ${esc(mit)}` : ""}</div>
        ${k.t ? `<div class="u-t">${esc(k.t)}</div>` : ""}
        ${v ? `<div class="u-v">${v.n} Sätze, zuletzt ${dat(v.last)}${v.namen.size > 1 || !v.namen.has(k.u) ? ` (${esc([...v.namen].join(", "))})` : ""}</div>` : ""}
      </div></div>`;
    };
    const gruppen = GRUPPEN.filter(([g]) => !aktiv || g === aktiv);
    const c = document.createElement("div");
    c.className = "glass c-card uebungen-k";
    c.innerHTML = `<h3 class="c-title">Muskelgruppen</h3>
      <div class="kf-wrap">${figur(VORNE, "vorne", stufe, aktiv)}${figur(HINTEN, "hinten", stufe, aktiv)}</div>
      <div class="kf-leg"><span><i class="s1"></i>wenig</span><span><i class="s2"></i>mittel</span><span><i class="s3"></i>viel</span><span class="muted">Sätze, letzte 14 Tage</span></div>
      <div class="chips u-chips"><button type="button" class="chip${aktiv ? "" : " active"}" data-ug="">Alle</button>${GRUPPEN.map(([g, l]) => `<button type="button" class="chip${aktiv === g ? " active" : ""}" data-ug="${g}">${esc(l)}</button>`).join("")}</div>`;
    box.appendChild(c);
    gruppen.forEach(([g, l]) => {
      const ks = KATALOG.filter((k) => k.g === g).sort((a, b) => (plan.has(b.u) - plan.has(a.u)) || (!!verlauf[b.u] - !!verlauf[a.u]));
      const k2 = document.createElement("div");
      k2.className = "glass c-card u-gruppe"; k2.dataset.ugBox = g;
      k2.innerHTML = `<h3 class="c-title">${esc(l)}</h3>${ks.map(zeile).join("")}`;
      box.appendChild(k2);
    });
    if (!aktiv && fremd.length) {
      const k3 = document.createElement("div");
      k3.className = "glass c-card u-gruppe";
      k3.innerHTML = `<h3 class="c-title">Weitere aus deinem Verlauf</h3>${fremd.map((u) => zeile({ u, d: "", g: "" })).join("")}`;
      box.appendChild(k3);
    }
    const waehle = (g) => {
      aktiv = aktiv === g ? null : g || null;
      box.innerHTML = ""; render(box, cache);
      if (aktiv) setTimeout(() => box.querySelector(`[data-ug-box="${aktiv}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
    };
    c.querySelectorAll("[data-kg]").forEach((m) => m.addEventListener("click", () => waehle(m.dataset.kg)));
    c.querySelectorAll("[data-ug]").forEach((b) => b.addEventListener("click", () => waehle(b.dataset.ug)));
  }
  window.TBUebungen = { render, KATALOG };
})();
