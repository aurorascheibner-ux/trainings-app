// Hangboard (Wunsch 04.12.): Beastmaker 1000 nachgezeichnet, eigene Pläne (Tabelle hangboard_plan) und geführte Session.
// Ein Plan besteht aus Schritten: Leiste, Sekunden hängen, Pause, Hänger pro Satz, Sätze, Satzpause, kg (minus = Entlastung).
// Gespeichert wird jede Session in „kraft“: eine Zeile pro Satz (dauer_s = Hängezeit, wdh = Hänger, wenn mehr als einer).
(() => {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const de = (n) => Number(n).toLocaleString("de-DE");
  // Leisten nach Auroras Foto (04.12.). Links und rechts gleich. Namen vorläufig, mm ungefähr.
  const BM1000 = [
    { k: "henkel", l: "Henkel", r: [[34, 10, 80, 12, 5], [486, 10, 80, 12, 5]] },
    { k: "sloper-a", l: "Sloper außen", r: [[128, 8, 96, 14, 3], [376, 8, 96, 14, 3]] },
    { k: "sloper-m", l: "Sloper Mitte", r: [[230, 8, 140, 14, 3]] },
    { k: "o4", l: "oben 4 Finger", r: [[40, 36, 70, 19, 9], [490, 36, 70, 19, 9]] },
    { k: "o3", l: "oben 3 Finger", r: [[230, 36, 58, 19, 9], [312, 36, 58, 19, 9]] },
    { k: "m4a", l: "Mitte 4 Finger außen", kurz: "20 mm", r: [[30, 72, 80, 20, 9], [490, 72, 80, 20, 9]] },
    { k: "m2", l: "Mitte 2 Finger", r: [[124, 72, 40, 20, 9], [436, 72, 40, 20, 9]] },
    { k: "m3", l: "Mitte 3 Finger", r: [[178, 72, 62, 20, 9], [360, 72, 62, 20, 9]] },
    { k: "m4m", l: "Mitte 4 Finger groß", r: [[254, 72, 92, 20, 9]] },
    { k: "u4", l: "unten 4 Finger", r: [[76, 112, 84, 20, 9], [440, 112, 84, 20, 9]] },
    { k: "u2", l: "unten 2 Finger", r: [[175, 112, 42, 20, 9], [383, 112, 42, 20, 9]] },
    { k: "u3", l: "unten 3 Finger", r: [[232, 112, 60, 20, 9], [308, 112, 60, 20, 9]] },
  ];
  const leiste = (k) => BM1000.find((h) => h.k === k) || BM1000[5];
  const lName = (k) => { const h = leiste(k); return h.kurz || h.l; };
  const board = (sel, attr = "data-hb-l") => `<svg class="bm" viewBox="0 0 600 150" role="group" aria-label="Hangboard"><rect class="bm-brett" x="6" y="4" width="588" height="142" rx="66"/>
    ${BM1000.map((h) => `<g class="bm-h${sel === h.k ? " on" : ""}" ${attr}="${h.k}" role="button" aria-label="${esc(h.l)}"><title>${esc(h.l)}</title>${h.r.map(([x, y, w, hh, rx]) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="${rx}"/>`).join("")}</g>`).join("")}</svg>`;

  // Vorlagen nach bekannten Plänen (beim ersten Öffnen angelegt, danach frei änderbar)
  const AUF = [{ n: "Aufwärmen", l: "henkel", h: 10, p: 10, r: 3, s: 1, sp: 0, kg: 0 }, { n: "Aufwärmen", l: "o4", h: 10, p: 20, r: 3, s: 1, sp: 0, kg: -20 }];
  const VORLAGEN = [
    { name: "Abrahangs", sort: 1, info: "Nach Emil Abrahamsson. Sanft für Sehnen und Ringbänder, gut zum Wiedereinstieg (Woche 1–3). Füße am Boden oder viel Entlastung, nie voll aufgestellt.",
      schritte: [AUF[0], { n: "Abrahangs", l: "m4a", h: 10, p: 20, r: 20, s: 1, sp: 0, kg: -25 }] },
    { name: "Max Hangs", sort: 2, info: "Nach Eva López. Gewicht so, dass du noch etwa 3 Sek. länger könntest. 2× pro Woche, mit frischen Fingern.",
      schritte: [...AUF, { n: "Max Hangs", l: "m4a", h: 10, p: 0, r: 1, s: 5, sp: 180, kg: -10 }] },
    { name: "Repeaters", sort: 3, info: "Nach den Anderson-Brüdern. 7 Sek. hängen, 3 Sek. Pause, 6× = ein Satz. Kraftausdauer, erst nach ein paar Wochen Max Hangs.",
      schritte: [...AUF, { n: "Repeaters", l: "m4a", h: 7, p: 3, r: 6, s: 3, sp: 180, kg: -15 }] },
  ];

  let db = null, el = null, plaene = null, wahl = null, edit = null, ok = true, run = null;

  async function load() {
    const r = await db.from("hangboard_plan").select("*").order("sort", { ascending: true }).order("created_at", { ascending: true });
    if (r.error) { ok = false; console.warn("hangboard_plan", r.error.message); plaene = []; return; }
    plaene = r.data || [];
    if (!plaene.length) {
      const ins = await db.from("hangboard_plan").insert(VORLAGEN).select();
      if (!ins.error) plaene = ins.data;
    }
    if (!wahl || !plaene.some((p) => p.id === wahl)) wahl = plaene[0] && plaene[0].id;
  }
  const akt = () => plaene.find((p) => p.id === wahl);
  const schrittText = (s) => [
    `${s.r > 1 ? s.r + " × " : ""}${s.h} Sek.${s.r > 1 && s.p ? " / " + s.p + " Sek. Pause" : ""}`,
    s.s > 1 ? `${s.s} Sätze, ${s.sp >= 60 ? de(s.sp / 60) + " Min." : s.sp + " Sek."} Pause` : "",
    s.kg < 0 ? `${de(-s.kg)} kg Entlastung` : s.kg > 0 ? `+${de(s.kg)} kg` : "",
  ].filter(Boolean).join(" · ");
  const dauer = (p) => Math.round(p.schritte.reduce((m, s) => m + s.s * (s.r * s.h + (s.r - 1) * s.p) + (s.s - 1) * s.sp + 60, 0) / 60);

  function draw() {
    if (!el) return;
    if (!ok) { el.innerHTML = `<div class="glass c-card"><h3 class="c-title">Hangboard</h3><p class="c-hint">Die Tabelle „hangboard_plan“ fehlt noch.</p></div>`; return; }
    if (run) return drawRun();
    const p = akt();
    el.innerHTML = `<div class="glass c-card hb-k"><h3 class="c-title">Hangboard</h3>
      <div class="chips hb-chips">${plaene.map((x) => `<button type="button" class="chip${x.id === wahl ? " active" : ""}" data-hb-plan="${x.id}">${esc(x.name)}</button>`).join("")}<button type="button" class="chip" data-hb-neu>+ Plan</button></div>
      ${edit ? editHTML() : p ? (`
        ${p.info ? `<p class="c-note">${esc(p.info)}</p>` : ""}
        <div class="hb-steps">${p.schritte.map((s, i) => `<div class="hb-step"><span class="hb-no">${i + 1}</span><div><b>${esc(s.n)} · ${esc(lName(s.l))}</b><div class="u-d">${esc(schrittText(s))}</div></div></div>`).join("")}</div>
        <p class="c-hint">Etwa ${dauer(p)} Min. Bei Ziehen im Finger sofort aufhören.</p>
        <div class="hb-btns"><button type="button" class="btn" data-hb-start>Session starten</button><button type="button" class="btn ghost" data-hb-edit>Bearbeiten</button></div>`) : ""}
    </div>`;
  }

  function editHTML() {
    const e = edit;
    return `<label class="field"><span>Name</span><input data-hb-f="name" value="${esc(e.name)}"></label>
      <label class="field"><span>Notiz</span><input data-hb-f="info" value="${esc(e.info || "")}"></label>
      ${e.schritte.map((s, i) => `<div class="hb-ed" data-hb-i="${i}">
        <div class="hb-ed-top"><span class="hb-no">${i + 1}</span><input data-hb-s="n" value="${esc(s.n)}" aria-label="Name des Schritts"><button type="button" class="btn ghost small-btn" data-hb-weg>Entfernen</button></div>
        ${board(s.l)}<b class="bm-wahl">${esc(leiste(s.l).l)}</b>
        <div class="hb-nums">
          ${[["h", "Sek. hängen"], ["p", "Sek. Pause"], ["r", "Hänger"], ["s", "Sätze"], ["sp", "Satzpause s"], ["kg", "kg (− = Entl.)"]].map(([k, l]) => `<label><input type="number" inputmode="decimal" data-hb-s="${k}" value="${s[k] ?? 0}"><span>${l}</span></label>`).join("")}
        </div></div>`).join("")}
      <button type="button" class="btn ghost small-btn" data-hb-add>+ Schritt</button>
      <div class="hb-btns"><button type="button" class="btn" data-hb-save>Speichern</button><button type="button" class="btn ghost" data-hb-cancel>Abbrechen</button></div>
      ${e.id ? `<button type="button" class="btn ghost small-btn hb-del" data-hb-del>Plan löschen</button>` : ""}`;
  }

  // ---------- Geführte Session ----------
  function phasen(p) {
    const out = [{ t: "bereit", d: 10, i: 0 }];
    p.schritte.forEach((s, i) => {
      if (i) out.push({ t: "wechsel", d: 60, i });
      for (let a = 1; a <= s.s; a++) {
        for (let b = 1; b <= s.r; b++) {
          out.push({ t: "haengen", d: s.h, i, satz: a, rep: b });
          if (b < s.r && s.p) out.push({ t: "pause", d: s.p, i, satz: a });
        }
        if (a < s.s) out.push({ t: "satzpause", d: s.sp, i, satz: a });
      }
    });
    return out.filter((x) => x.d > 0);
  }
  let ctx = null, lock = null;
  function ton(f, ms) {
    try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.25, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000); o.start(); o.stop(ctx.currentTime + ms / 1000); } catch {}
    try { navigator.vibrate && navigator.vibrate(ms); } catch {}
  }
  async function wach(an) { try { if (an && navigator.wakeLock && !lock) lock = await navigator.wakeLock.request("screen"); if (!an && lock) { lock.release(); lock = null; } } catch {} }

  function start() {
    const p = akt(); if (!p) return;
    ton(1, 5);
    run = { p, ph: phasen(p), k: 0, ende: performance.now() + 10000, done: p.schritte.map((s) => Array(s.s).fill(0)), pause: false, fertig: false };
    wach(true);
    run.t = setInterval(tick, 100);
    draw();
  }
  function weiter(gehalten) {
    const ph = run.ph[run.k];
    if (ph.t === "haengen" && gehalten) run.done[ph.i][ph.satz - 1]++;
    run.k++; run.piep = null;
    if (run.k >= run.ph.length) { ende(); return; }
    const n = run.ph[run.k];
    run.ende = performance.now() + n.d * 1000;
    ton(n.t === "haengen" ? 990 : 440, n.t === "haengen" ? 300 : 450);
    drawRun();
  }
  function tick() {
    if (!run || run.pause || run.fertig) return;
    const rest = run.ende - performance.now(), ph = run.ph[run.k], sec = Math.ceil(rest / 1000);
    if (ph.t !== "haengen" && sec <= 3 && sec >= 1 && sec !== run.piep) { run.piep = sec; ton(660, 90); }
    if (rest <= 0) return weiter(true);
    const z = el.querySelector("[data-hb-zeit]"); if (z) z.textContent = sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : sec;
  }
  function ende() { clearInterval(run.t); wach(false); run.fertig = true; drawRun(); }

  function drawRun() {
    const p = run.p;
    if (run.fertig) {
      const zeilen = p.schritte.map((s, i) => `<div class="hb-step"><span class="hb-no">${i + 1}</span><div><b>${esc(s.n)} · ${esc(lName(s.l))}</b><div class="u-d">${run.done[i].map((n) => `${n}/${s.r}`).join(" · ")} Hänger</div></div></div>`).join("");
      el.innerHTML = `<div class="glass c-card hb-k hb-run"><h3 class="c-title">${esc(p.name)} fertig ✓</h3><div class="hb-steps">${zeilen}</div>
        <div class="hb-btns"><button type="button" class="btn" data-hb-log>Ins Training eintragen</button><button type="button" class="btn ghost" data-hb-zu>Verwerfen</button></div></div>`;
      return;
    }
    const ph = run.ph[run.k], s = p.schritte[ph.i];
    const titel = { bereit: "Gleich geht's los", wechsel: "Nächster Schritt", haengen: "Hängen", pause: "Pause", satzpause: "Satzpause" }[ph.t];
    const wo = ph.t === "haengen" || ph.t === "pause" ? `Satz ${ph.satz} von ${s.s}${s.r > 1 ? ` · Hänger ${ph.rep || ""}${ph.rep ? " von " + s.r : ""}` : ""}` : "";
    el.innerHTML = `<div class="glass c-card hb-k hb-run ph-${ph.t}">
      <div class="hb-was"><b>${ph.i + 1}/${p.schritte.length} · ${esc(s.n)}</b><span>${esc(leiste(s.l).l)}${s.kg ? ` · ${s.kg < 0 ? de(-s.kg) + " kg Entlastung" : "+" + de(s.kg) + " kg"}` : ""}</span></div>
      ${board(s.l, "data-hb-x")}
      <div class="tm-face"><div class="tm-phase">${titel}${wo ? " · " + wo : ""}</div><div class="tm-zeit" data-hb-zeit>${ph.d}</div></div>
      <div class="hb-btns three"><button type="button" class="btn" data-hb-pause>${run.pause ? "Weiter" : "Pause"}</button><button type="button" class="btn ghost" data-hb-skip>${ph.t === "haengen" ? "Abgerutscht" : "Überspringen"}</button><button type="button" class="btn ghost" data-hb-stop>Beenden</button></div>
    </div>`;
    tick();
  }

  function logRows() {
    const p = run.p, rows = [];
    p.schritte.forEach((s, i) => {
      const name = `${s.n === "Aufwärmen" ? "Hangboard Aufwärmen" : s.n} ${lName(s.l)}`;
      run.done[i].forEach((n, a) => { if (n > 0) rows.push({ uebung: name, satz: a + 1, dauer_s: s.h, wdh: s.r > 1 ? n : null, gewicht_kg: s.kg || null }); });
    });
    return rows;
  }

  document.addEventListener("click", async (e) => {
    const t = e.target.closest && e.target.closest("[data-hb-plan],[data-hb-neu],[data-hb-start],[data-hb-edit],[data-hb-save],[data-hb-cancel],[data-hb-add],[data-hb-weg],[data-hb-del],[data-hb-l],[data-hb-pause],[data-hb-skip],[data-hb-stop],[data-hb-log],[data-hb-zu]");
    if (!t || !el || !el.contains(t)) return;
    const d = t.dataset;
    if (d.hbPlan) { wahl = d.hbPlan; edit = null; return draw(); }
    if (t.matches("[data-hb-neu]")) { edit = { name: "Mein Plan", info: "", schritte: [{ ...AUF[0] }, { n: "Max Hangs", l: "m4a", h: 10, p: 0, r: 1, s: 5, sp: 180, kg: -10 }] }; wahl = null; return draw(); }
    if (t.matches("[data-hb-edit]")) { edit = JSON.parse(JSON.stringify(akt())); return draw(); }
    if (t.matches("[data-hb-cancel]")) { edit = null; if (!wahl && plaene[0]) wahl = plaene[0].id; return draw(); }
    if (t.matches("[data-hb-add]")) { edit.schritte.push({ n: "Max Hangs", l: "m4a", h: 10, p: 0, r: 1, s: 3, sp: 180, kg: 0 }); return redrawEdit(); }
    if (t.matches("[data-hb-weg]")) { edit.schritte.splice(+t.closest("[data-hb-i]").dataset.hbI, 1); return redrawEdit(); }
    if (d.hbL) { const i = +t.closest("[data-hb-i]").dataset.hbI; edit.schritte[i].l = d.hbL; return redrawEdit(); }
    if (t.matches("[data-hb-save]")) {
      const rec = { name: edit.name || "Mein Plan", info: edit.info || null, schritte: edit.schritte };
      const r = edit.id ? await db.from("hangboard_plan").update(rec).eq("id", edit.id).select().single() : await db.from("hangboard_plan").insert({ ...rec, sort: plaene.length + 1 }).select().single();
      if (r.error) { console.error(r.error); alertMsg("Speichern hat nicht geklappt."); return; }
      plaene = edit.id ? plaene.map((x) => (x.id === edit.id ? r.data : x)) : [...plaene, r.data];
      wahl = r.data.id; edit = null; return draw();
    }
    if (t.matches("[data-hb-del]")) {
      if (t.dataset.sicher !== "1") { t.dataset.sicher = "1"; t.textContent = "Wirklich löschen?"; return; }
      const r = await db.from("hangboard_plan").delete().eq("id", edit.id);
      if (r.error) { alertMsg("Löschen hat nicht geklappt."); return; }
      plaene = plaene.filter((x) => x.id !== edit.id); wahl = plaene[0] && plaene[0].id; edit = null; return draw();
    }
    if (t.matches("[data-hb-start]")) return start();
    if (t.matches("[data-hb-pause]")) { run.pause = !run.pause; if (run.pause) run.rest = run.ende - performance.now(); else run.ende = performance.now() + run.rest; return drawRun(); }
    if (t.matches("[data-hb-skip]")) return weiter(false);
    if (t.matches("[data-hb-stop]")) return ende();
    if (t.matches("[data-hb-zu]")) { run = null; return draw(); }
    if (t.matches("[data-hb-log]")) { window.dispatchEvent(new CustomEvent("tb-hang-log", { detail: logRows() })); run = null; return draw(); }
  });
  // Eingaben im Bearbeiten direkt übernehmen
  document.addEventListener("input", (e) => {
    if (!edit || !el || !el.contains(e.target)) return;
    const f = e.target.dataset.hbF, s = e.target.dataset.hbS;
    if (f) edit[f] = e.target.value;
    if (s) { const i = +e.target.closest("[data-hb-i]").dataset.hbI; edit.schritte[i][s] = s === "n" ? e.target.value : Number(String(e.target.value).replace(",", ".")) || 0; }
  });
  function redrawEdit() { const y = window.scrollY; draw(); window.scrollTo(0, y); }
  function alertMsg(m) { const b = el.querySelector(".hb-btns"); if (b) b.insertAdjacentHTML("afterend", `<p class="c-hint">${esc(m)}</p>`); }

  async function render(target, client, cache) {
    el = target;
    if (!el) return;
    if (!client) { el.innerHTML = ""; return; }
    if (client !== db || !plaene) { db = client; await load(); }
    if (!run) draw();
  }
  window.TBHang = { render, BM1000, board, VORLAGEN };
})();
