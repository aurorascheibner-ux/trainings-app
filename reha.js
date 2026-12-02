// Trainingsbuch – Reha bei Verletzung (Wunsch 01.12.2026)
// Eigener Reiter „Reha“ unter Training. Er erscheint, sobald im Befinden „Verletzt“ läuft
// (und bleibt sichtbar, solange es Reha-Einträge aus den letzten 60 Tagen gibt).
// Vorgaben vom Physio in Tabelle „reha_uebung“, jeder Satz eine Zeile in „reha_log“.
// Die Obergrenze (max_kg) ist hart: die App schlägt nie mehr vor und warnt, wenn mehr eingetippt wird.
(function () {
  const START = [
    { name: "No Hang Ringband", max_kg: 9, dauer_s: 30, saetze: 3, pro_woche: "2–3", sort: 1, notiz: "Physio 01.12.: höchstens 9 kg, 30 s, ein paar Sätze." },
  ];
  const PRO_WOCHE_MAX = 3, SICHTBAR_TAGE = 60;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const iso = (d) => { const x = new Date(d); return new Date(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())).toISOString().slice(0, 10); };
  const num = (v) => { if (v === "" || v == null) return null; const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const de = (n) => n == null ? "" : Number(n).toLocaleString("de-DE", { maximumFractionDigits: 1 });
  const dm = (s) => { const [, m, d] = String(s).split("-"); return `${+d}.${+m}.`; };
  const montag = (t) => { const d = new Date(t + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return iso(d); };
  // Schmerz 0 = grün … 10 = rot
  const SCHMERZ_FARBE = (s) => s == null ? "var(--muted)" : `hsl(${Math.round(130 - s * 13)} 65% 48%)`;
  const SCHMERZ_TEXT = ["kein Schmerz", "kaum spürbar", "leicht", "leicht", "spürbar", "mittel", "mittel", "stark", "stark", "sehr stark", "unerträglich"];

  let db = null, cache = {}, el = null, plan = null, log = [], ok = true, edit = false, busy = false, tag = null;
  const schmerzOffen = {}; // Schmerz, der vor dem ersten Satz eingestellt wurde (je Übung)
  const entwurf = {};      // eingetippte Werte für noch nicht abgehakte Sätze („Übung|Tag|Satz“)
  // Abhaken merkt sich die Sätze nur, gespeichert wird mit dem Knopf „Speichern“ (Wunsch 02.12.)
  const haken = new Set(), weg = new Set(); // neu abgehakt / gespeicherte Sätze wieder abgewählt („Übung|Tag|Satz“)
  let geaendert = false, gespeichertMsg = "";
  const key = (u, d, satz) => `${u.id}|${d}|${satz}`;
  const istHaken = (u, d, satz, gesp) => gesp ? !weg.has(key(u, d, satz)) : haken.has(key(u, d, satz));

  async function load() {
    const p = await db.from("reha_uebung").select("*").order("sort", { ascending: true });
    if (p.error) { ok = false; console.warn("reha_uebung", p.error.message); return; }
    ok = true; plan = p.data || [];
    if (!plan.length) {
      const ins = await db.from("reha_uebung").insert(START.map((s) => ({ aktiv: true, ...s })));
      if (ins.error) { ok = false; return; }
      plan = (await db.from("reha_uebung").select("*").order("sort", { ascending: true })).data || [];
    }
    const l = await db.from("reha_log").select("*").order("datum", { ascending: false }).limit(1000);
    if (l.error) { ok = false; console.warn("reha_log", l.error.message); return; }
    log = l.data || [];
  }

  const verletzt = () => window.TBVerletzt && window.TBVerletzt(cache.befinden);
  // Reiter zeigen, wenn verletzt oder kürzlich Reha gemacht
  function sichtbar() {
    if (verletzt()) return true;
    const seit = iso(Date.now() - SICHTBAR_TAGE * 864e5);
    return log.some((r) => r.datum >= seit);
  }

  const saetzeAm = (u, d) => log.filter((r) => r.datum === d && (r.uebung_id ? r.uebung_id === u.id : r.uebung === u.name)).sort((a, b) => (a.satz ?? 0) - (b.satz ?? 0));
  // Vorschlag: zuletzt benutztes Gewicht, aber nie über der Grenze
  function vorschlagKg(u) {
    const last = log.find((r) => (r.uebung_id ? r.uebung_id === u.id : r.uebung === u.name) && r.gewicht_kg != null);
    const w = last ? Number(last.gewicht_kg) : Number(u.max_kg);
    return u.max_kg != null ? Math.min(w, Number(u.max_kg)) : w;
  }
  const dots = (n, of) => `<span class="p-dots" aria-label="${n} von ${of}">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;

  function uebungHTML(u) {
    const done = saetzeAm(u, tag), n = Math.max(u.saetze || 3, done.length);
    const vkg = vorschlagKg(u);
    const schmerz = schmerzOffen[`${u.id}|${tag}`] ?? done.find((r) => r.schmerz != null)?.schmerz ?? null;
    const rows = Array.from({ length: n }, (_, i) => {
      const r = done.find((x) => x.satz === i + 1), an = istHaken(u, tag, i + 1, !!r);
      const e = entwurf[`${u.id}|${tag}|${i + 1}`];
      const kg = e ? e.kg : r ? r.gewicht_kg : vkg, s = e ? e.s : r ? r.dauer_s : u.dauer_s;
      const zuviel = u.max_kg != null && num(kg) != null && num(kg) > Number(u.max_kg);
      return `<div class="r-set${an ? " on" : ""}${zuviel ? " zuviel" : ""}" data-r-set="${i + 1}" data-u="${esc(u.id)}">
        <button type="button" class="r-chk" data-r-chk aria-pressed="${an}" aria-label="Satz ${i + 1} ${an ? "erledigt, antippen zum Zurücknehmen" : "abhaken"}">${an ? "✓" : i + 1}</button>
        <label class="r-in"><input type="text" inputmode="decimal" data-r-kg value="${esc(de(kg))}" aria-label="Gewicht Satz ${i + 1}"><span>kg</span></label>
        <label class="r-in"><input type="number" inputmode="numeric" data-r-s value="${esc(s ?? "")}" aria-label="Sekunden Satz ${i + 1}"><span>s</span></label>
      </div>${zuviel ? `<p class="r-warn">Über der Physio-Grenze von ${de(u.max_kg)} kg.</p>` : ""}`;
    }).join("");
    const ziel = `${u.saetze || 3} × ${u.dauer_s ?? "?"} s${u.max_kg != null ? ` · max. ${de(u.max_kg)} kg` : ""}`;
    return `<div class="r-ueb" data-r-ueb="${esc(u.id)}">
      <div class="p-top"><span class="p-name">${window.TBPickIcon ? window.TBPickIcon("reha") : ""}<b>${esc(u.name)}</b></span>${u.max_kg != null ? `<span class="r-limit" title="Obergrenze vom Physio">≤ ${de(u.max_kg)} kg</span>` : ""}</div>
      <div class="p-goal">${esc(ziel)}</div>
      ${u.notiz ? `<div class="p-sub">${esc(u.notiz)}</div>` : ""}
      <div class="r-sets">${rows}</div>
      <label class="r-schmerz" style="--sf:${SCHMERZ_FARBE(schmerz)}">
        <span class="r-s-head"><span>Schmerz</span><b data-r-sv>${schmerz == null ? "–" : schmerz + " · " + SCHMERZ_TEXT[schmerz]}</b></span>
        <input type="range" min="0" max="10" step="1" value="${schmerz ?? 0}" data-r-schmerz class="${schmerz == null ? "leer" : ""}" aria-label="Schmerz von 0 bis 10">
        <span class="r-s-scale" aria-hidden="true"><span>0</span><span>5</span><span>10</span></span>
      </label>
    </div>`;
  }

  // Verlauf: je Tag ein Balken fürs Gewicht, gestrichelte Linie = Physio-Grenze, Punkt = Schmerz
  function verlaufHTML(u) {
    const tage = [...new Set(log.filter((r) => r.uebung_id ? r.uebung_id === u.id : r.uebung === u.name).map((r) => r.datum))].sort().slice(-12);
    if (!tage.length) return "";
    const W = 340, H = 150, L = 26, R = 8, T = 14, B = 36;
    const maxKg = Math.max(Number(u.max_kg) || 0, ...log.map((r) => Number(r.gewicht_kg) || 0), 1);
    const y = (kg) => T + (H - T - B) * (1 - kg / maxKg);
    const bw = Math.min(22, (W - L - R) / tage.length - 6);
    const x = (i) => L + ((W - L - R) / tage.length) * (i + .5);
    let g = "";
    tage.forEach((d, i) => {
      const s = saetzeAm(u, d), kg = Math.max(...s.map((r) => Number(r.gewicht_kg) || 0));
      const sch = s.find((r) => r.schmerz != null)?.schmerz;
      g += `<rect class="r-bar" x="${(x(i) - bw / 2).toFixed(1)}" y="${y(kg).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - B - y(kg)).toFixed(1)}" rx="3"/>`;
      g += `<text class="r-bar-n" x="${x(i).toFixed(1)}" y="${(y(kg) - 4).toFixed(1)}">${s.length}×</text>`;
      g += `<circle cx="${x(i).toFixed(1)}" cy="${H - B + 12}" r="6" fill="${SCHMERZ_FARBE(sch)}"${sch == null ? ' opacity=".35"' : ""}/>`;
      if (sch != null) g += `<text class="r-dot-n" x="${x(i).toFixed(1)}" y="${H - B + 15.5}">${sch}</text>`;
      g += `<text class="r-date" x="${x(i).toFixed(1)}" y="${H - 4}">${dm(d)}</text>`;
    });
    const lim = u.max_kg != null ? `<line class="r-lim" x1="${L}" x2="${W - R}" y1="${y(+u.max_kg).toFixed(1)}" y2="${y(+u.max_kg).toFixed(1)}"/>` : "";
    const ax = `<text class="r-ax" x="${L - 4}" y="${(y(maxKg) + 4).toFixed(1)}">${de(maxKg)}</text><text class="r-ax" x="${L - 4}" y="${H - B + 4}">0</text>`;
    return `<div class="r-verlauf"><p class="r-v-h">${esc(u.name)}</p>
      <p class="r-leg"><span><i class="r-l-bar"></i>kg</span><span><i class="r-l-dot"></i>Schmerz 0–10</span>${u.max_kg != null ? `<span><i class="r-l-lim"></i>Grenze ${de(u.max_kg)} kg</span>` : ""}</p>
      <svg viewBox="0 0 ${W} ${H}" class="r-svg" role="img" aria-label="Verlauf ${esc(u.name)}">${lim}${ax}${g}</svg></div>`;
  }

  function editHTML() {
    return `<div class="r-edit">${plan.map((u) => `<fieldset class="r-e-item" data-r-e="${esc(u.id)}">
        <label class="field"><span>Übung</span><input name="name" value="${esc(u.name)}"></label>
        <div class="r-e-grid">
          <label class="field"><span>Max. kg</span><input name="max_kg" inputmode="decimal" value="${esc(de(u.max_kg))}"></label>
          <label class="field"><span>Sekunden</span><input name="dauer_s" type="number" inputmode="numeric" value="${esc(u.dauer_s ?? "")}"></label>
          <label class="field"><span>Sätze</span><input name="saetze" type="number" inputmode="numeric" value="${esc(u.saetze ?? "")}"></label>
        </div>
        <label class="field"><span>Notiz vom Physio</span><input name="notiz" value="${esc(u.notiz ?? "")}"></label>
        <label class="r-e-aktiv"><input type="checkbox" name="aktiv"${u.aktiv ? " checked" : ""}> aktiv</label>
      </fieldset>`).join("")}
      <div class="r-e-btns"><button type="button" class="btn small-btn" data-r-add>+ Übung</button><button type="button" class="btn small-btn" data-r-save>Fertig</button></div></div>`;
  }

  function html() {
    if (!ok) return `<div class="glass c-card"><h3 class="c-title">Reha</h3><p class="c-text">Für die Reha fehlen noch die Tabellen in Supabase.</p></div>`;
    if (!plan) return "";
    const aktiv = plan.filter((u) => u.aktiv);
    const t = iso(Date.now()), wk = montag(t);
    const n = new Set(log.filter((r) => r.datum >= wk).map((r) => r.datum)).size;
    const heuteFertig = aktiv.length && aktiv.every((u) => saetzeAm(u, t).length >= (u.saetze || 3));
    const pro = aktiv[0]?.pro_woche || "2–3";
    return `<div class="glass c-card plan reha">
        <div class="supp-head"><h3 class="c-title">Reha</h3><button type="button" class="btn small-btn" data-r-edit>${edit ? "Schließen" : "Bearbeiten"}</button></div>
        ${window.VWARN ? window.VWARN(verletzt()) : ""}
        <div class="p-week">Diese Woche ${dots(Math.min(n, PRO_WOCHE_MAX), PRO_WOCHE_MAX)} <span>${n} von ${esc(pro)}</span>${heuteFertig ? '<span class="r-ok">Heute erledigt ✓</span>' : ""}</div>
        <label class="r-tag"><span>Tag</span><input type="date" data-r-tag value="${esc(tag)}" max="${t}"></label>
        ${edit ? editHTML() : aktiv.length ? aktiv.map(uebungHTML).join("") : `<p class="c-note">Keine aktive Übung. Über „Bearbeiten“ anlegen.</p>`}
        ${!edit && aktiv.length ? speichernHTML(aktiv) : ""}
      </div>
      ${plan.some((u) => log.some((r) => r.uebung_id === u.id || r.uebung === u.name)) ? `<div class="glass c-card"><h3 class="c-title">Verlauf</h3>${plan.map(verlaufHTML).join("")}</div>` : ""}
      ${listeHTML()}`;
  }
  const draw = () => { if (el) el.innerHTML = html(); };

  // Knopf „Speichern“: ohne Häkchen gelten alle Sätze als gemacht
  function speichernHTML(aktiv) {
    const gesp = aktiv.some((u) => saetzeAm(u, tag).length);
    const txt = busy ? "Speichert …" : geaendert || !gesp ? (gesp ? "Änderungen speichern" : "Reha speichern") : "Gespeichert ✓";
    return `<button type="button" class="btn wide-btn r-save" data-r-speichern${!geaendert && gesp || busy ? " disabled" : ""}>${txt}</button>
      ${gespeichertMsg ? `<p class="r-msg">${esc(gespeichertMsg)}</p>` : ""}`;
  }

  // Liste der Reha-Tage wie bei den anderen Sportarten (Wunsch 02.12.)
  function listeHTML() {
    const tage = [...new Set(log.map((r) => r.datum))].sort().reverse().slice(0, 14);
    if (!tage.length) return "";
    const zeile = (d) => {
      const proU = new Map();
      log.filter((r) => r.datum === d).forEach((r) => { const k = r.uebung_id || r.uebung; (proU.get(k) || proU.set(k, []).get(k)).push(r); });
      return [...proU.values()].map((rs) => {
        const kg = Math.max(...rs.map((r) => Number(r.gewicht_kg) || 0)), s = Math.max(...rs.map((r) => Number(r.dauer_s) || 0));
        const sch = rs.find((r) => r.schmerz != null)?.schmerz;
        const sub = [`${rs.length} × ${s ? s + " s" : "?"}`, kg ? de(kg) + " kg" : "", sch != null ? "Schmerz " + sch : ""].filter(Boolean).join(" · ");
        return `<button type="button" class="glass entry" data-r-tag-wahl="${esc(d)}"><span class="entry-main"><strong>${esc(rs[0].uebung)}</strong><span class="muted small">${esc(sub)}</span></span>${window.CHEV ? window.CHEV() : ""}</button>`;
      }).join("");
    };
    const fd = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    return `<div class="entries r-liste">${tage.map((d) => `<h3 class="day">${esc(fd(d))}</h3>${zeile(d)}`).join("")}</div>`;
  }

  async function render(target, client, c) {
    el = target || document.querySelector("[data-reha]"); cache = c || {};
    if (!tag) tag = iso(Date.now());
    if (!client) { if (el) el.innerHTML = ""; return; }
    if (client !== db || !plan) { db = client; await load(); }
    chip(); draw();
  }

  // Reiter-Knopf ein-/ausblenden
  function chip() {
    const b = document.querySelector('.chip[data-sport="reha"]');
    if (b) b.hidden = !sichtbar();
  }

  const plU = (id) => plan.find((u) => String(u.id) === String(id));
  const leseSatz = (row) => ({ kg: num(row.querySelector("[data-r-kg]").value), s: num(row.querySelector("[data-r-s]").value) });

  // Abhaken: nur merken, gespeichert wird mit „Speichern“
  function toggleSatz(row) {
    const u = plU(row.dataset.u), satz = +row.dataset.rSet, k = key(u, tag, satz);
    const gesp = saetzeAm(u, tag).some((r) => r.satz === satz);
    if (gesp) weg.has(k) ? weg.delete(k) : weg.add(k);
    else haken.has(k) ? haken.delete(k) : haken.add(k);
    merkeWerte(row); geaendert = true; gespeichertMsg = ""; draw();
  }
  const merkeWerte = (row) => { const u = plU(row.dataset.u); entwurf[key(u, tag, +row.dataset.rSet)] = leseSatz(row); };

  async function speichern() {
    if (busy) return; busy = true; draw();
    let fehler = 0, n = 0;
    try {
      const aktiv = plan.filter((u) => u.aktiv);
      const keinHaken = aktiv.every((u) => !saetzeAm(u, tag).length && ![...haken].some((k) => k.startsWith(u.id + "|" + tag + "|")));
      for (const u of aktiv) {
        const done = saetzeAm(u, tag), sz = Math.max(u.saetze || 3, done.length);
        const schmerz = schmerzOffen[`${u.id}|${tag}`] ?? done.find((r) => r.schmerz != null)?.schmerz ?? null;
        for (let satz = 1; satz <= sz; satz++) {
          const k = key(u, tag, satz), vorh = done.find((r) => r.satz === satz);
          const an = keinHaken || istHaken(u, tag, satz, !!vorh);
          const e = entwurf[k] || {}, kg = e.kg !== undefined ? e.kg : vorh ? vorh.gewicht_kg : vorschlagKg(u), s = e.s !== undefined ? e.s : vorh ? vorh.dauer_s : u.dauer_s;
          if (vorh && !an) {
            const r = await db.from("reha_log").delete().eq("id", vorh.id);
            if (r.error) { console.error(r.error); fehler++; continue; }
            log = log.filter((x) => x.id !== vorh.id);
          } else if (vorh) {
            const rec = { gewicht_kg: kg, dauer_s: s, schmerz };
            const r = await db.from("reha_log").update(rec).eq("id", vorh.id);
            if (r.error) { console.error(r.error); fehler++; continue; }
            Object.assign(vorh, rec); n++;
          } else if (an) {
            const rec = { datum: tag, uebung_id: u.id, uebung: u.name, satz, gewicht_kg: kg, dauer_s: s, schmerz };
            const r = await db.from("reha_log").insert(rec).select().single();
            if (r.error) { console.error(r.error); fehler++; continue; }
            log.unshift(r.data || { id: "tmp" + Date.now() + satz, ...rec }); n++;
          }
          haken.delete(k); weg.delete(k); delete entwurf[k];
        }
      }
      log.sort((a, b) => String(b.datum).localeCompare(String(a.datum)));
      geaendert = fehler > 0;
      gespeichertMsg = fehler ? "Speichern hat nicht ganz geklappt. Bitte noch mal tippen." : n ? `${n} ${n === 1 ? "Satz" : "Sätze"} gespeichert.` : "Gespeichert.";
    } finally { busy = false; chip(); draw(); }
  }

  function aendereSatz(row) {
    const u = plU(row.dataset.u), kg = leseSatz(row).kg;
    merkeWerte(row); geaendert = true; gespeichertMsg = "";
    const zuviel = u.max_kg != null && kg != null && kg > Number(u.max_kg);
    if (zuviel !== row.classList.contains("zuviel")) draw(); else refreshKnopf();
  }
  const refreshKnopf = () => { const b = el && el.querySelector("[data-r-speichern]"); if (b) { b.disabled = false; b.textContent = plan.filter((u) => u.aktiv).some((u) => saetzeAm(u, tag).length) ? "Änderungen speichern" : "Reha speichern"; } };

  function setzeSchmerz(input) {
    const u = plU(input.closest("[data-r-ueb]").dataset.rUeb);
    schmerzOffen[`${u.id}|${tag}`] = +input.value; geaendert = true; gespeichertMsg = "";
    refreshKnopf();
  }

  async function speichereEdit() {
    const items = [...el.querySelectorAll("[data-r-e]")];
    for (const f of items) {
      const v = (n) => f.querySelector(`[name="${n}"]`);
      const rec = { name: v("name").value.trim() || "Reha-Übung", max_kg: num(v("max_kg").value), dauer_s: num(v("dauer_s").value), saetze: num(v("saetze").value), notiz: v("notiz").value.trim() || null, aktiv: v("aktiv").checked };
      const r = await db.from("reha_uebung").update(rec).eq("id", f.dataset.rE);
      if (r.error) { console.error(r.error); continue; }
      Object.assign(plU(f.dataset.rE), rec);
    }
  }

  document.addEventListener("click", async (e) => {
    if (!el || !el.contains(e.target)) return;
    const chk = e.target.closest("[data-r-chk]");
    if (chk) return toggleSatz(chk.closest("[data-r-set]"));
    if (e.target.closest("[data-r-speichern]")) return speichern();
    const wahl = e.target.closest("[data-r-tag-wahl]");
    if (wahl) { tag = wahl.dataset.rTagWahl; gespeichertMsg = ""; draw(); return el.querySelector(".reha")?.scrollIntoView({ behavior: "smooth", block: "start" }); }
    if (e.target.closest("[data-r-edit]")) { if (edit) await speichereEdit(); edit = !edit; return draw(); }
    if (e.target.closest("[data-r-save]")) { await speichereEdit(); edit = false; return draw(); }
    if (e.target.closest("[data-r-add]")) {
      await speichereEdit();
      const r = await db.from("reha_uebung").insert({ name: "Neue Übung", dauer_s: 30, saetze: 3, aktiv: true, sort: plan.length + 1 }).select().single();
      if (!r.error && r.data) plan.push(r.data);
      return draw();
    }
  });
  document.addEventListener("change", (e) => {
    if (!el || !el.contains(e.target)) return;
    if (e.target.matches("[data-r-kg], [data-r-s]")) return aendereSatz(e.target.closest("[data-r-set]"));
    if (e.target.matches("[data-r-schmerz]")) return setzeSchmerz(e.target);
    if (e.target.matches("[data-r-tag]")) { tag = e.target.value || iso(Date.now()); gespeichertMsg = ""; return draw(); }
  });
  // Schmerz-Wert schon beim Schieben anzeigen
  document.addEventListener("input", (e) => {
    if (!el || !e.target.matches || !e.target.matches("[data-r-schmerz]")) return;
    const v = +e.target.value, box = e.target.closest(".r-schmerz");
    e.target.classList.remove("leer");
    box.style.setProperty("--sf", SCHMERZ_FARBE(v));
    box.querySelector("[data-r-sv]").textContent = v + " · " + SCHMERZ_TEXT[v];
  });

  // + unten: nächsten offenen Satz abhaken
  function naechster() {
    const row = el && [...el.querySelectorAll("[data-r-set]")].find((r) => !r.classList.contains("on"));
    if (row) toggleSatz(row);
  }

  window.TBReha = { render, chip, naechster, sichtbar: () => !!plan && sichtbar() };
})();
