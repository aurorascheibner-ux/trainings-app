// Trainingsbuch – Essen automatisch ausfüllen
// 1. „Meine Lebensmittel“ (eigene Tabelle in Supabase): selbst angelegte und schon gewählte Produkte, zuerst angezeigt.
// 2. Open Food Facts (offene Lebensmittel-Datenbank): Suche und Strichcode.
// An Open Food Facts geht nur das Suchwort bzw. die Strichcode-Nummer, keine persönlichen Daten.

(function () {
  // Neue Suche von Open Food Facts (02.12.): schnell, beliebteste Produkte zuerst. Liefert nur kcal/Eiweiß aus dem Nutri-Score,
  // alle Nährwerte holt die App erst beim Antippen (PRODUCT). Die alte cgi-Suche bleibt als Ersatz.
  const SUCHE = "https://search.openfoodfacts.org/search";
  const SEARCH = "https://de.openfoodfacts.org/cgi/search.pl";
  const SEARCH2 = "https://world.openfoodfacts.org/cgi/search.pl";
  const PRODUCT = "https://world.openfoodfacts.org/api/v2/product/";
  const FIELDS = "code,product_name,product_name_de,brands,quantity,serving_quantity,nutriments";
  const TABLE = "lebensmittel";
  const NUTRI = [["kcal", "kcal", "kcal"], ["p", "protein_g", "Eiweiß (g)"], ["kh", "kh_g", "Kohlenhydrate (g)"], ["zucker", "zucker_g", "davon Zucker (g)"],
    ["fett", "fett_g", "Fett (g)"], ["ges", "fett_ges_g", "davon gesättigt (g)"], ["ballast", "ballast_g", "Ballaststoffe (g)"]];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => { if (v == null || String(v).trim() === "") return null; const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const de = (n, d = 0) => n == null ? "–" : n.toLocaleString("de-DE", { maximumFractionDigits: d });
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  const cache = new Map();
  let form = null, db = null, timer = null, lastQ = "", picked = null, stream = null, scanning = false;
  let useAlt = true; // erste Suche geht an de.openfoodfacts.org
  let own = null, ownOk = true; // eigene Lebensmittel (einmal laden)

  // Produkt aus Open Food Facts in einfache Werte umrechnen (alles pro 100 g)
  function simple(p) {
    const n = p.nutriments || {};
    const kcal = num(n["energy-kcal_100g"]) ?? (num(n["energy-kj_100g"]) != null ? num(n["energy-kj_100g"]) / 4.184 : num(n.energy_100g) != null ? num(n.energy_100g) / 4.184 : null);
    const name = (p.product_name_de || p.product_name || "").trim();
    const brand = String(p.brands || "").split(",")[0].trim();
    return {
      code: p.code, brand, menge: p.quantity || "",
      name: brand && name && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name} (${brand})` : name || brand || "Unbekanntes Produkt",
      kcal: kcal != null ? Math.round(kcal) : null,
      p: num(n.proteins_100g),
      kh: num(n.carbohydrates_100g), zucker: num(n.sugars_100g), fett: num(n.fat_100g), ges: num(n["saturated-fat_100g"]), ballast: num(n.fiber_100g),
      portion: num(p.serving_quantity),
    };
  }
  // Treffer der neuen Suche: Name, Marke, kcal und Eiweiß (aus den Nutri-Score-Daten), Rest kommt beim Antippen
  function simpleHit(h) {
    const c = (h.nutriscore_data && h.nutriscore_data.components) || {};
    const val = (arr, id) => { const x = (arr || []).find((y) => y.id === id); return x ? num(x.value) : null; };
    const kj = val(c.negative, "energy");
    const brands = (Array.isArray(h.brands) ? h.brands : String(h.brands || "").split(",")).map((b) => String(b).replace(/^[a-z]{2}:/, "").trim()).filter(Boolean);
    const x = simple({ code: h.code, product_name: h.product_name, product_name_de: h.product_name_de, brands: brands.join(","), quantity: h.quantity, serving_quantity: h.serving_quantity });
    x.kcal = kj != null ? Math.round(kj / 4.184) : null; x.p = val(c.positive, "proteins"); x.teil = true;
    x.zucker = val(c.negative, "sugars"); x.ges = val(c.negative, "saturated_fat"); x.ballast = val(c.positive, "fiber");
    return x;
  }
  // ---------- Bewertung je Lebensmittel (Wunsch 02.12.): kleine farbige Schildchen ----------
  // Grenzen pro 100 g nach der britischen Lebensmittel-Ampel (FSA) und den EU-Angaben „Eiweißquelle“/„ballaststoffreich“.
  // x: Werte für „gramm“ Gramm (oder pro 100 g, wenn gramm fehlt). Ohne Grammzahl wird über den Energieanteil geschätzt.
  function bewertung(x, gramm) {
    const k = gramm > 0 ? 100 / gramm : 1, v = (n) => (x[n] == null ? null : Number(x[n]) * k);
    const kcal = v("kcal"), p = v("p"), z = v("zucker"), f = v("fett"), g = v("ges"), b = v("ballast");
    const out = [];
    const ePct = (gr, f4) => (kcal > 0 && gr != null ? (gr * f4 * 100) / kcal : null);
    const pE = ePct(p, 4);
    if (pE != null && pE >= 20) out.push(["gut", "viel Eiweiß"]); else if (pE != null && pE >= 12) out.push(["ok", "Eiweißquelle"]);
    if (gramm > 0 || gramm === undefined) {
      if (b != null && b >= 6) out.push(["gut", "ballaststoffreich"]); else if (b != null && b >= 3) out.push(["ok", "Ballaststoffe"]);
      if (z != null && z > 22.5) out.push(["schlecht", "viel Zucker"]); else if (z != null && z > 12) out.push(["achtung", "etwas Zucker"]);
      if (g != null && g > 5) out.push(["schlecht", "viel gesättigte Fette"]);
      else if (f != null && f > 17.5) out.push(["achtung", "viel Fett"]);
    } else if (kcal > 0) {
      // Menge ohne Gramm („1 Schüssel“): nach Anteil an der Energie bzw. pro 100 kcal
      const b100 = b != null ? (b * 100) / kcal : null, zE = ePct(z, 4), gE = ePct(g, 9), fE = ePct(f, 9);
      if (b100 != null && b100 >= 3) out.push(["gut", "ballaststoffreich"]); else if (b100 != null && b100 >= 1.5) out.push(["ok", "Ballaststoffe"]);
      if (zE != null && zE >= 45) out.push(["schlecht", "viel Zucker"]); else if (zE != null && zE >= 25) out.push(["achtung", "etwas Zucker"]);
      if (gE != null && gE >= 15) out.push(["schlecht", "viel gesättigte Fette"]); else if (fE != null && fE >= 50) out.push(["achtung", "viel Fett"]);
    }
    return out;
  }
  const tagsHTML = (x, gramm) => { const t = bewertung(x, gramm); return t.length ? `<span class="nt-tags">${t.map(([c, l]) => `<span class="nt ${c}">${l}</span>`).join("")}</span>` : ""; };
  window.TBNaehrTags = tagsHTML;
  // Treffer der neuen Suche: auch Zucker, gesättigte Fette und Ballaststoffe stehen in den Nutri-Score-Daten
  // Zeile aus „Meine Lebensmittel“ ↔ einfache Werte
  const fromRow = (r) => ({ id: r.id, mine: true, code: r.code || "", name: r.name, brand: r.marke || "", menge: "", kcal: num(r.kcal), p: num(r.protein_g), kh: num(r.kh_g),
    zucker: num(r.zucker_g), fett: num(r.fett_g), ges: num(r.fett_ges_g), ballast: num(r.ballast_g), portion: num(r.portion_g), anzahl: r.anzahl || 0 });
  const toRow = (x) => { const r = { code: x.code || null, name: x.name, marke: x.brand || null, portion_g: x.portion ?? null }; NUTRI.forEach(([k, col]) => (r[col] = x[k] ?? null)); return r; };

  async function loadOwn(force) {
    if (own && !force) return own;
    if (!db) return (own = []);
    let data = null, error = null;
    try { ({ data, error } = await db.from(TABLE).select("*")); } catch (e) { error = e; }
    ownOk = !error; // Tabelle fehlt noch (SQL-Datei nicht ausgeführt): App geht trotzdem, merkt sich nur nichts
    own = error ? [] : (data || []).map(fromRow);
    return own;
  }
  function ownMatches(q) {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return (own || []).filter((x) => { const t = norm(x.name + " " + x.brand); return words.every((w) => t.includes(w)); })
      .sort((a, b) => b.anzahl - a.anzahl || a.name.localeCompare(b.name, "de")).slice(0, 6);
  }

  // Grundnahrungsmittel aus grundnahrung.js: Wortanfänge zählen mehr, kurze Namen zuerst
  function basisMatches(q, skip) {
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length || !window.TBBasis) return [];
    const taken = new Set(skip.map((x) => norm(x.name)));
    return window.TBBasis.map((x) => {
      const t = norm(x.name);
      if (taken.has(t) || !words.every((w) => t.includes(w))) return null;
      const start = words.every((w) => new RegExp("(^|[\\s(/,-])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(t));
      return { x, s: (t.startsWith(words[0]) ? 0 : start ? 1 : 2) * 100 + t.length };
    }).filter(Boolean).sort((a, b) => a.s - b.s).slice(0, 6).map((r) => r.x);
  }
  function localMatches(q) { const mine = ownMatches(q); return [...mine, ...basisMatches(q, mine)]; }

  // ---------- Formular erweitern ----------
  function attach(f, client) {
    form = f; db = client || db; picked = null; lastQ = "";
    const input = form.elements.lebensmittel;
    if (!input) return;
    const after = form.querySelector('.combo-list[data-for="lebensmittel"]') || input.closest("label");
    after.insertAdjacentHTML("afterend", `
      <div class="off-tools">
        <button type="button" class="btn ghost small-btn" data-off-scan><svg class="ico" aria-hidden="true"><use href="#i-scan"/></svg> Barcode scannen</button>
        <button type="button" class="btn ghost small-btn" data-own-new>+ Neues Lebensmittel</button>
      </div>
      <p class="muted small" data-off-status>Oder tippen, dann kommen Produkte dazu.</p>
      <div class="off-list" data-off-list hidden></div>
      <div class="off-pick glass" data-off-pick hidden></div>`);
    loadOwn();
    rebase(); // beim Bearbeiten: vorhandene Menge und Werte
  }

  function status(t) { const s = form && form.querySelector("[data-off-status]"); if (s) s.textContent = t; }

  // ---------- Suche: erst eigene, dann Open Food Facts ----------
  function onInput(e) {
    if (!form || e.target !== form.elements.lebensmittel) return;
    const q = e.target.value.trim();
    clearTimeout(timer);
    if (picked && q === picked.name) return;
    if (q.length < 2) { hideList(); status("Oder tippen, dann kommen Produkte dazu."); return; }
    const local = localMatches(q);
    // Open Food Facts nur, wenn lokal nichts passt (sonst per Knopf), und erst nach einer Tipp-Pause: dort sind nur ~10 Suchen pro Minute erlaubt
    const auto = q.length >= 3 && !cache.has(q.toLowerCase());
    if (cache.has(q.toLowerCase())) return show(local, cache.get(q.toLowerCase()), false);
    if (local.length) show(local, [], auto ? "loading" : q.length >= 3 ? "button" : false);
    else if (q.length < 3) { hideList(); status(""); }
    else { hideList(); status("Suche Markenprodukte …"); }
    if (auto) timer = setTimeout(() => search(q), 600);
  }

  async function search(q) {
    if (q === lastQ) return;
    lastQ = q;
    let list = cache.get(q.toLowerCase());
    if (!list) {
      status("Suche Produkte …");
      try {
        try {
          const r = await fetch(`${SUCHE}?q=${encodeURIComponent(q)}&page_size=12&sort_by=-unique_scans_n&langs=de&fields=code,product_name,product_name_de,brands,quantity,serving_quantity,nutriscore_data`);
          if (!r.ok) throw new Error(r.status);
          const j = await r.json();
          list = (j.hits || []).filter((h) => h.code && (h.product_name_de || h.product_name)).map(simpleHit).slice(0, 10);
        } catch {
          // Ersatz: alte Suche (oft überlastet)
          const qs = `?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=8&sort_by=unique_scans_n&fields=${FIELDS}`;
          const r = await fetch(((useAlt = !useAlt) ? SEARCH2 : SEARCH) + qs);
          if (!r.ok) throw new Error(r.status);
          const j = await r.json();
          list = (j.products || []).map(simple).filter((x) => x.kcal != null);
        }
        cache.set(q.toLowerCase(), list);
      } catch {
        lastQ = "";
        if (!form || form.elements.lebensmittel.value.trim() !== q) return;
        const local = localMatches(q);
        if (local.length) show(local, [], "failed"); else { const bx = form.querySelector("[data-off-list]"); bx.innerHTML = ""; bx._items = []; }
        offFailed(!local.length);
        return;
      }
    }
    if (!form || form.elements.lebensmittel.value.trim() !== q) return;
    const local = localMatches(q), codes = new Set(local.map((x) => x.code).filter(Boolean));
    show(local, list.filter((x) => !codes.has(x.code)), false);
  }
  function offFailed(nothing) {
    const box = form.querySelector("[data-off-list]");
    box.insertAdjacentHTML("beforeend", `<p class="muted small off-note">Open Food Facts (Markenprodukte) antwortet gerade nicht.</p>
      <button type="button" class="btn ghost small-btn" data-off-search>Nochmal bei Open Food Facts suchen</button>`);
    box.hidden = false;
    if (nothing) status("Nichts in deinen Lebensmitteln oder den Grundnahrungsmitteln gefunden.");
  }

  // offState: false = fertig, "loading" = Open Food Facts läuft, "button" = auf Wunsch suchen, "failed" = hat nicht geantwortet
  function show(local, off, offState) {
    const box = form.querySelector("[data-off-list]");
    const all = [...local, ...off];
    if (!all.length && !offState) { hideList(); status("Kein Produkt gefunden. Leg es mit „+ Neues Lebensmittel“ an oder trag die Werte selbst ein."); return; }
    status(offState === "loading" ? "Suche noch Markenprodukte …" : "");
    box._items = all;
    const tag = (x) => x.mine ? '<span class="off-mine">Deins</span> ' : x.basis ? '<span class="off-basis">Basis</span> ' : "";
    box.innerHTML = all.map((x, i) => `<button type="button" class="off-item" data-off-i="${i}">
      <strong>${tag(x)}${esc(x.name)}</strong><span class="muted small">${esc(x.kcal == null ? [x.menge, "Werte beim Antippen"].filter(Boolean).join(" · ") : [x.menge, `${de(x.kcal)} kcal`, x.p != null && `${de(x.p, 1)} g Eiweiß`].filter(Boolean).join(" · ") + " pro 100 g")}</span>${tagsHTML(x)}</button>`).join("")
      + (offState === "button" ? `<button type="button" class="btn ghost small-btn" data-off-search>Markenprodukte bei Open Food Facts suchen</button>` : "");
    box.hidden = !all.length && offState !== "button";
  }

  function hideList() { const b = form && form.querySelector("[data-off-list]"); if (b) b.hidden = true; }

  // ---------- Auswahl und Menge ----------
  function pick(x) {
    picked = x;
    hideList();
    const el = form.elements;
    el.lebensmittel.value = x.name;
    const list = form.querySelector('.combo-list[data-for="lebensmittel"]'); if (list) list.hidden = true;
    const g = x.portion && x.portion > 0 && x.portion < 2000 ? Math.round(x.portion) : 100;
    const box = form.querySelector("[data-off-pick]");
    box.innerHTML = `<p class="small"><strong>${esc(x.name)}</strong><br><span class="muted">pro 100 g: ${[`${de(x.kcal)} kcal`, x.p != null && `${de(x.p, 1)} g Eiweiß`, x.kh != null && `${de(x.kh, 1)} g KH`, x.fett != null && `${de(x.fett, 1)} g Fett`].filter(Boolean).join(" · ")}</span>${tagsHTML(x)}</p>
      <label class="field"><span>Wie viel Gramm?</span><input type="text" inputmode="decimal" name="off_gramm" value="${g}"></label>
      <p class="muted small">${x.mine ? "Werte aus deinen Lebensmitteln." : x.basis ? "Richtwerte für das Grundnahrungsmittel." : "Werte von Open Food Facts."}</p>`;
    box.hidden = false;
    const more = form.querySelector("details.more"); if (more) more.open = true;
    calc();
    status("Übernommen.");
  }

  function calc() {
    if (!picked || !form) return;
    const g = num(form.elements.off_gramm && form.elements.off_gramm.value);
    if (g == null || g <= 0) return;
    const el = form.elements;
    el.menge.value = `${de(g)} g`;
    if (picked.kcal != null) el.kcal.value = Math.round((picked.kcal * g) / 100);
    const put = (name, per100) => { if (el[name]) el[name].value = per100 == null ? "" : String(Math.round((per100 * g) / 10) / 10).replace(".", ","); };
    put("protein_g", picked.p); put("kh_g", picked.kh); put("zucker_g", picked.zucker); put("fett_g", picked.fett); put("fett_ges_g", picked.ges); put("ballast_g", picked.ballast);
    rebase();
    if (el.notiz && (!el.notiz.value || /^(Werte (von Open Food Facts|aus deinen Lebensmitteln)|Richtwerte Grundnahrungsmittel)$/.test(el.notiz.value))) el.notiz.value = picked.mine ? "Werte aus deinen Lebensmitteln" : picked.basis ? "Richtwerte Grundnahrungsmittel" : "Werte von Open Food Facts";
  }

  // Nach dem Speichern des Essens: gewähltes Produkt in „Meine Lebensmittel“ merken bzw. hochzählen
  async function saved() {
    const x = picked;
    if (!x || !db) return;
    await loadOwn();
    if (!ownOk) return;
    const same = x.id ? own.find((o) => o.id === x.id) : x.code ? own.find((o) => o.code === x.code) : null;
    const today = new Date().toISOString().slice(0, 10);
    if (same) {
      same.anzahl += 1;
      await db.from(TABLE).update({ anzahl: same.anzahl, zuletzt: today }).eq("id", same.id);
    } else {
      const row = { id: crypto.randomUUID(), ...toRow(x), anzahl: 1, zuletzt: today };
      const { error } = await db.from(TABLE).insert(row);
      if (!error) own.push(fromRow(row));
    }
  }

  // ---------- Neues Lebensmittel anlegen ----------
  function newForm(pre = {}) {
    picked = null;
    hideList();
    const box = form.querySelector("[data-off-pick]");
    const field = (name, label, val = "", cls = "half", mode = ' inputmode="decimal"') =>
      `<label class="field ${cls}"><span>${label}</span><input type="text" name="nl_${name}" value="${esc(val)}"${mode}></label>`;
    box.innerHTML = `<p class="small"><strong>Neues Lebensmittel</strong><br><span class="muted">Trag ab, was auf der Packung steht, immer <b>pro 100 g</b>. Danach findet die App es bei der Suche und beim Scannen sofort.</span></p>
      <label class="btn ghost small-btn nl-photo"><svg class="ico" aria-hidden="true"><use href="#i-scan"/></svg> Nährwerte fotografieren<input type="file" accept="image/*" capture="environment" data-nl-photo hidden></label>
      <p class="muted small nl-tipp">Tipp: Nur die Tabelle, gerade und ohne Glanz. Packung glatt drücken.</p>
      <div class="more-grid">
        ${field("name", "Name", pre.name || form.elements.lebensmittel.value.trim(), "full", "")}
        ${field("brand", "Marke (optional)", pre.brand || "", "half", "")}
        ${field("code", "Barcode (optional)", pre.code || "", "half", ' inputmode="numeric"')}
        ${NUTRI.map(([k, , label]) => field(k, label + (k === "kcal" ? "" : ""), "")).join("")}
        ${field("portion", "1 Portion = … g (optional)", "")}
      </div>
      <p class="muted small" data-nl-msg></p>
      <div class="nl-actions"><button type="button" class="btn small-btn" data-nl-save>Speichern und übernehmen</button><button type="button" class="btn ghost small-btn" data-nl-cancel>Abbrechen</button></div>`;
    box.hidden = false;
    const first = box.querySelector(pre.name ? '[name="nl_kcal"]' : '[name="nl_name"]');
    if (first) first.focus();
    status(pre.code ? "Barcode " + pre.code + " ist neu für die App." : "Neues Lebensmittel anlegen.");
  }

  // ---------- Nährwerttabelle per Foto ablesen (läuft nur auf dem Handy, Tesseract) ----------
  const TESS = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
  let tessLoad = null;
  function loadTess() {
    if (window.Tesseract) return Promise.resolve();
    return (tessLoad ||= new Promise((ok, fail) => {
      const sc = document.createElement("script");
      sc.src = TESS; sc.onload = ok; sc.onerror = () => { tessLoad = null; fail(new Error("laden")); };
      document.head.appendChild(sc);
    }));
  }
  // Foto aufbereiten (Wunsch 02.12.: Erkennung besser): Größe so, dass die Schrift gut lesbar ist, Graustufen,
  // Kontrast strecken und je nach Variante schwarz-weiß machen (Schwelle je Umgebung, gegen Spiegelungen und Schatten).
  function prepImage(img, size, art = "sw") {
    const k = Math.min(2, size / Math.max(img.width, img.height)); // kleine Fotos vergrößern, große verkleinern
    const c = document.createElement("canvas");
    const W = (c.width = Math.round(img.width * k)), H = (c.height = Math.round(img.height * k));
    const g = c.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, W, H);
    const id = g.getImageData(0, 0, W, H), d = id.data, N = W * H, L = new Float32Array(N);
    for (let i = 0; i < N; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    // Kontrast strecken: 2 % dunkelste → schwarz, 2 % hellste → weiß
    const hist = new Uint32Array(256); for (let i = 0; i < N; i++) hist[L[i] | 0]++;
    let lo = 0, hi = 255, acc = 0; while (lo < 254 && (acc += hist[lo]) < N * 0.02) lo++;
    acc = 0; while (hi > lo + 1 && (acc += hist[hi]) < N * 0.02) hi--;
    for (let i = 0; i < N; i++) L[i] = Math.max(0, Math.min(255, ((L[i] - lo) * 255) / (hi - lo)));
    let out = L;
    if (art === "sw") {
      // erst leicht weichzeichnen (3×3), sonst wird Bildrauschen zu schwarzen Punkten
      const M = new Float32Array(N);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < H && xx >= 0 && xx < W) { s += L[yy * W + xx]; n++; } } M[y * W + x] = s / n; }
      L.set(M);
      // Schwelle je Umgebung (Mittelwert in einem Fenster über ein Summenbild): gleicht Schatten und Glanz aus
      const S = new Float64Array((W + 1) * (H + 1));
      for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += L[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row; } }
      const r = Math.max(8, Math.round(Math.min(W, H) / 24)), B = new Uint8ClampedArray(N);
      let dark = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(W, x + r + 1), y1 = Math.min(H, y + r + 1);
        const m = (S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
        const v = L[y * W + x] < m - 22 ? 0 : 255; B[y * W + x] = v; if (!v) dark++;
      }
      if (dark > N * 0.5) for (let i = 0; i < N; i++) B[i] = 255 - B[i]; // helle Schrift auf dunklem Grund: umdrehen
      out = B;
    }
    for (let i = 0; i < N; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = out[i]; d[i * 4 + 3] = 255; }
    g.putImageData(id, 0, 0);
    return c;
  }
  // Wie glaubwürdig ist ein Ergebnis? Mehr Werte und kcal, die zu den Nährwerten passen, zählen mehr.
  function punkte(r) {
    let p = Object.keys(r).length;
    if (r.kcal != null && r.fett != null && r.kh != null && r.p != null) {
      const est = 9 * r.fett + 4 * r.kh + 4 * r.p + 2 * (r.ballast || 0);
      p += Math.abs(r.kcal - est) <= Math.max(10, est * 0.08) ? 2 : -1;
    }
    return p;
  }
  // Text einer Nährwerttabelle → Werte pro 100 g (erste Zahl nach dem Namen = Spalte „pro 100 g“)
  function parseLabel(text) {
    const lines = text.replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
    const n = (v) => Number(String(v).replace(",", "."));
    // typische Lesefehler in Zahlen: O→0, l/I→1
    const fix = (l) => l.replace(/(?<=\d)[oO](?=[\d,.\sg])|(?<=[\s<])[oO](?=[,.]\d)/g, "0").replace(/(?<=\d)[lI](?=\d)|(?<=\s)[lI](?=[,.]\d)/g, "1");
    // Erste Zahl = Spalte „pro 100 g“. Die Texterkennung liest das „g“ oft als „9“ („5,49“ statt „5,4 g“).
    const firstG = (l) => {
      const m = fix(l).match(/(\d{1,3})(?:[.,](\d{1,3}))?\s*(g\b|9\b|9g\b)?/i);
      if (!m) return null;
      let [, a, b = "", unit = ""] = m;
      if (/^9g$/i.test(unit) || (unit === "9" && b)) unit = "g";
      else if (!unit && b.length >= 2 && b.endsWith("9")) b = b.slice(0, -1); // 5,49 → 5,4
      else if (!unit && !b && a.length >= 2 && a.endsWith("9")) a = a.slice(0, -1); // 339 → 33
      if (!b && Number(a) > 100 && a.endsWith("9")) a = a.slice(0, -1); // 129g → 12 g
      return n(b ? `${a}.${b}` : a);
    };
    const out = {};
    const KEYS = [
      ["ges", /ges[äa]tt|fetts[äa]ur/i],
      ["zucker", /zucker|sugar/i],
      ["ballast", /ballast|fibre|fiber/i],
      ["kh", /kohlen|carbo/i],
      ["p", /eiwei|protein/i],
      ["fett", /\bfett\b|^fett|\bfat\b/i],
    ];
    // kcal: alle Kandidaten sammeln (pro 100 g und pro Portion), unten den passenden wählen
    const kc = [];
    for (const l of lines.map(fix)) {
      for (const m of l.matchAll(/(\d{2,4}(?:[.,]\d)?)\s*k\s*cal/gi)) kc.push(Math.round(n(m[1])));
      for (const m of l.matchAll(/\d{2,4}\s*k\s*[jJ\])]{0,2}\s*[\/|]\s*(\d{2,3})\b/gi)) kc.push(Math.round(n(m[1]))); // „1590 kJ / 380“
      if (!kc.length) for (const m of l.matchAll(/(\d{2,4}(?:[.,]\d)?)\s*k\s*j/gi)) kc.push(Math.round(n(m[1]) / 4.184));
    }
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      for (const [k, re] of KEYS) {
        if (out[k] != null || !re.test(l)) continue;
        if (k === "fett" && /ges[äa]tt|s[äa]ur|unges/i.test(l)) continue;
        const rest = l.replace(re, "§").split("§").slice(1).join(" ");
        const v = firstG(rest) ?? firstG(lines[i + 1] || "");
        if (v != null && v <= 100) out[k] = v;
        break;
      }
    }
    // Verlorenes Komma reparieren („6,5 g“ als „65“ gelesen): für jede ganze Zahl ab 10 auch das Zehntel ausprobieren
    // und die Kombination nehmen, die in sich stimmig ist und am besten zu einer gelesenen kcal-Zahl passt.
    const good = kc.filter((v) => v >= 1 && v <= 950);
    const keys = ["fett", "ges", "kh", "zucker", "ballast", "p"].filter((k) => out[k] != null);
    const opts = keys.map((k) => (Number.isInteger(out[k]) && out[k] >= 10 ? [out[k], out[k] / 10] : [out[k]]));
    let bestC = null, bestE = Infinity;
    const total = opts.reduce((a, o) => a * o.length, 1);
    for (let i = 0; i < total; i++) {
      const v = {}; let r = i, geaendert = 0;
      keys.forEach((k, j) => { const o = opts[j]; v[k] = o[r % o.length]; if (r % o.length) geaendert++; r = Math.floor(r / o.length); });
      if (v.ges != null && v.fett != null && v.ges > v.fett) continue;
      if (v.zucker != null && v.kh != null && v.zucker > v.kh) continue;
      if ((v.fett || 0) + (v.kh || 0) + (v.p || 0) + (v.ballast || 0) > 100) continue;
      if (good.length && 9 * (v.fett || 0) + 4 * (v.kh || 0) + 4 * (v.p || 0) + 2 * (v.ballast || 0) > Math.max(...good) * 1.15) continue; // mehr Energie als drauf steht
      let e = geaendert * 0.03;
      if (good.length && v.fett != null && v.kh != null && v.p != null) {
        const est = 9 * v.fett + 4 * v.kh + 4 * v.p + 2 * (v.ballast || 0);
        e += Math.min(...good.map((g, gi) => Math.abs(g - est) / Math.max(est, 40) + gi * 0.05));
      }
      if (e < bestE) { bestE = e; bestC = v; }
    }
    if (bestC) Object.assign(out, bestC);
    // kcal: erste gelesene Zahl, außer die Nährwerte passen klar besser zu einer anderen (z. B. Portionsspalte zuerst gelesen)
    if (good.length) {
      out.kcal = good[0];
      if (out.fett != null && out.kh != null && out.p != null) {
        const est = 9 * out.fett + 4 * out.kh + 4 * out.p + 2 * (out.ballast || 0);
        const d = (g) => Math.abs(g - est) / Math.max(est, 40);
        if (d(good[0]) > 0.2) out.kcal = good.reduce((a, b) => (d(b) < d(a) ? b : a));
      }
    }
    // Plausibilität: Teilmengen dürfen nicht größer sein als das Ganze
    if (out.ges != null && (out.fett != null ? out.ges > out.fett : out.ges > 60)) delete out.ges;
    if (out.zucker != null && out.kh != null && out.zucker > out.kh) delete out.zucker;
    return out;
  }

  async function readPhoto(file) {
    const box = form.querySelector("[data-off-pick]"), msg = box.querySelector("[data-nl-msg]");
    msg.textContent = "Lese die Tabelle … beim ersten Mal dauert es etwas länger.";
    let v = {};
    try {
      await loadTess();
      const img = await createImageBitmap(file);
      const w = await window.Tesseract.createWorker("deu");
      // Mehrere Versuche (aufbereitet, Größe, Tabellen-Modus); der glaubwürdigste gewinnt. Früh aufhören, wenn alles passt.
      const VERSUCHE = [["grau", 1000, "6"], ["sw", 1200, "6"], ["grau", 1400, "6"], ["grau", 800, "4"], ["sw", 1600, "6"]];
      let best = -1;
      for (const [i, [art, size, psm]] of VERSUCHE.entries()) {
        msg.textContent = `Lese die Tabelle … (Versuch ${i + 1} von ${VERSUCHE.length})`;
        await w.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: "1" });
        const r = parseLabel((await w.recognize(prepImage(img, size, art))).data.text || "");
        const pk = punkte(r);
        if (pk > best) { best = pk; v = r; }
        if (Object.keys(v).length >= 7 && pk >= 9) break;
      }
      await w.terminate();
    } catch {
      msg.textContent = "Texterkennung gerade nicht möglich (Internet?). Bitte die Werte abtippen.";
      return;
    }
    let found = 0;
    for (const [k] of NUTRI) {
      const inp = box.querySelector(`[name="nl_${k}"]`);
      if (!inp) continue;
      inp.classList.remove("ocr");
      if (v[k] != null) { inp.value = String(v[k]).replace(".", ","); inp.classList.add("ocr"); found++; }
    }
    msg.textContent = found
      ? `${found} von ${NUTRI.length} Werten erkannt (markiert). Bitte kurz mit der Packung vergleichen.`
      : "Keine Werte erkannt. Fotografier nur die Tabelle, gerade, nah und ohne Spiegelung (z. B. neben dem Fenster statt unter der Lampe), oder tipp die Werte ab.";
  }

  async function saveNew() {
    const box = form.querySelector("[data-off-pick]"), v = (n) => box.querySelector(`[name="nl_${n}"]`).value.trim();
    const msg = box.querySelector("[data-nl-msg]");
    const x = { mine: true, name: v("name"), brand: v("brand"), code: v("code").replace(/\D/g, ""), menge: "", portion: num(v("portion")), anzahl: 0 };
    if (!x.name) { msg.textContent = "Bitte einen Namen eintragen."; return; }
    for (const [k, , label] of NUTRI) {
      x[k] = num(v(k));
      if (v(k) && x[k] == null) { msg.textContent = `„${label}“ ist keine gültige Zahl.`; return; }
    }
    if (x.kcal == null) { msg.textContent = "Bitte mindestens die kcal pro 100 g eintragen."; return; }
    await loadOwn();
    if (db && ownOk) {
      msg.textContent = "Speichere …";
      const same = x.code && own.find((o) => o.code === x.code);
      const row = toRow(x);
      const { error } = same ? await db.from(TABLE).update(row).eq("id", same.id) : await db.from(TABLE).insert({ id: (x.id = crypto.randomUUID()), ...row, anzahl: 0 });
      if (error) { msg.textContent = "Speichern hat nicht geklappt: " + error.message; return; }
      if (same) { x.id = same.id; x.anzahl = same.anzahl; Object.assign(same, x); } else own.push(x);
      pick(x);
      status("Gespeichert in deinen Lebensmitteln und übernommen.");
    } else {
      pick(x);
      status("Übernommen. Dauerhaft merken geht erst, wenn die SQL-Datei in Supabase ausgeführt ist.");
    }
  }

  // ---------- Strichcode ----------
  async function lookup(code, ausSuche) {
    await loadOwn();
    const mine = own.find((o) => o.code && o.code === code);
    if (mine) { pick(mine); status("Aus deinen Lebensmitteln übernommen."); return; }
    hideList();
    status(ausSuche ? "Lade Nährwerte …" : "Suche Strichcode " + code + " …");
    try {
      const r = await fetch(`${PRODUCT}${encodeURIComponent(code)}.json?fields=${FIELDS}`);
      const j = await r.json();
      if (!j.product) { newForm({ code }); status("Dieses Produkt kennt noch niemand. Leg es hier einmal an, dann kennt die App es."); return; }
      const x = simple({ code, ...j.product });
      if (x.kcal == null) { form.elements.lebensmittel.value = x.name; newForm({ code, name: x.name, brand: x.brand }); status("Produkt gefunden, aber ohne Nährwerte. Trag sie einmal von der Packung ab."); return; }
      pick(x);
    } catch {
      status("Open Food Facts gerade nicht erreichbar. Du kannst das Produkt mit „+ Neues Lebensmittel“ selbst anlegen.");
    }
  }

  function overlay() {
    let o = document.getElementById("scan");
    if (o) return o;
    o = document.createElement("div");
    o.id = "scan";
    o.className = "scan";
    o.innerHTML = `<div class="scan-box">
      <video playsinline muted></video><div class="scan-frame"></div>
      <p class="scan-msg">Halte den Strichcode in den Rahmen.</p>
      <form class="scan-manual"><input name="code" inputmode="numeric" pattern="[0-9]{6,14}" placeholder="oder Nummer eintippen"><button class="btn small-btn">Suchen</button></form>
      <button type="button" class="btn ghost" data-scan-close>Abbrechen</button></div>`;
    document.getElementById("entry").appendChild(o); // im Dialog, damit es darüber liegt
    o.querySelector(".scan-manual").addEventListener("submit", (e) => { e.preventDefault(); const c = e.target.code.value.trim(); if (c) { stopScan(); lookup(c); } });
    return o;
  }

  async function startScan() {
    const o = overlay();
    o.hidden = false;
    const msg = o.querySelector(".scan-msg"), video = o.querySelector("video");
    if (!("BarcodeDetector" in window) || !navigator.mediaDevices) { msg.textContent = "Dein Browser kann keine Strichcodes lesen. Tipp die Nummer unter dem Strichcode ein."; video.hidden = true; return; }
    video.hidden = false;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    } catch {
      msg.textContent = "Kein Zugriff auf die Kamera. Erlaube ihn in den Einstellungen oder tipp die Nummer ein.";
      return;
    }
    video.srcObject = stream;
    await video.play().catch(() => {});
    const det = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
    scanning = true;
    msg.textContent = "Halte den Strichcode in den Rahmen.";
    const loop = async () => {
      if (!scanning) return;
      try {
        const found = await det.detect(video);
        if (found.length) { const code = found[0].rawValue; if (navigator.vibrate) navigator.vibrate(60); stopScan(); lookup(code); return; }
      } catch {}
      setTimeout(loop, 250);
    };
    loop();
  }

  function stopScan() {
    scanning = false;
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    const o = document.getElementById("scan");
    if (o) { o.hidden = true; o.querySelector("video").srcObject = null; o.querySelector(".scan-manual").reset(); }
  }

  // ---------- Menge ändern: Nährwerte mitrechnen ----------
  // Merkt sich Menge und Werte (z. B. beim Bearbeiten). Wird die Menge geändert, z. B. „150 g“ → „200 g“
  // oder „1 Stück“ → „2 Stück“, werden alle Nährwerte im selben Verhältnis angepasst.
  const VALS = ["kcal", "protein_g", "kh_g", "zucker_g", "fett_g", "fett_ges_g", "ballast_g"];
  let mBase = null;
  function parseMenge(v) {
    const m = String(v || "").trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
    if (!m) return null;
    const n = Number(m[1].replace(",", "."));
    return n > 0 ? { n, unit: norm(m[2]).replace(/\s+/g, " ").trim() } : null;
  }
  function rebase() {
    if (!form || !form.elements.menge) return (mBase = null);
    const m = parseMenge(form.elements.menge.value);
    const vals = {}; VALS.forEach((k) => { if (form.elements[k]) vals[k] = num(form.elements[k].value); });
    mBase = m && VALS.some((k) => vals[k] != null) ? { m, vals } : null;
  }
  function scaleToMenge() {
    if (!form || !mBase) return;
    const m = parseMenge(form.elements.menge.value);
    if (!m || (m.unit && mBase.m.unit && m.unit !== mBase.m.unit)) return; // andere Einheit: lieber nicht raten
    const f = m.n / mBase.m.n, el = form.elements;
    VALS.forEach((k) => {
      const v = mBase.vals[k];
      if (el[k] && v != null) el[k].value = k === "kcal" ? Math.round(v * f) : String(Math.round(v * f * 10) / 10).replace(".", ",");
    });
    status(f === 1 ? "" : "Nährwerte an die neue Menge angepasst.");
  }

  // ---------- Bedienung ----------
  document.addEventListener("input", (e) => {
    onInput(e);
    if (e.target.name === "off_gramm") calc();
    if (form && e.target.form === form) {
      if (e.target.name === "menge") scaleToMenge();
      else if (VALS.includes(e.target.name)) rebase(); // Werte von Hand geändert: ab jetzt davon ausgehen
    }
    if (form && e.target === form.elements.lebensmittel && picked && e.target.value.trim() !== picked.name) {
      picked = null;
      const b = form.querySelector("[data-off-pick]"); if (b) b.hidden = true;
    }
  });
  document.addEventListener("click", (e) => {
    const it = e.target.closest("[data-off-i]");
    if (it) { const box = it.closest("[data-off-list]"), x = box._items[Number(it.dataset.offI)]; return x.teil ? lookup(x.code, x) : pick(x); }
    if (e.target.closest("[data-off-search]")) {
      const q = form.elements.lebensmittel.value.trim(); lastQ = "";
      e.target.closest("[data-off-search]").remove();
      status("Suche Markenprodukte …");
      return search(q);
    }
    if (e.target.closest("[data-off-scan]")) return startScan();
    if (e.target.closest("[data-scan-close]")) return stopScan();
    if (e.target.closest("[data-own-new]")) return newForm();
    if (e.target.closest("[data-nl-save]")) return saveNew();
    if (e.target.closest("[data-nl-cancel]")) { const b = form.querySelector("[data-off-pick]"); b.hidden = true; b.innerHTML = ""; return status("Oder tippen, dann kommen Produkte dazu."); }
    // Eigene Einträge aus der Auswahlliste gewählt: Produktvorschläge schließen
    if (e.target.closest('.combo-list[data-for="lebensmittel"] .combo-item')) { setTimeout(rebase, 0); hideList(); clearTimeout(timer); picked = null; const b = form && form.querySelector("[data-off-pick]"); if (b) b.hidden = true; }
  });
  // Enter in den Feldern für ein neues Lebensmittel soll nicht das ganze Essen speichern
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.name && e.target.name.startsWith("nl_")) { e.preventDefault(); saveNew(); }
  });
  document.addEventListener("change", (e) => {
    if (e.target.matches("[data-nl-photo]") && e.target.files[0]) { readPhoto(e.target.files[0]); e.target.value = ""; }
  });
  document.addEventListener("input", (e) => { if (e.target.classList && e.target.classList.contains("ocr")) e.target.classList.remove("ocr"); });
  document.getElementById("entry")?.addEventListener("close", stopScan);

  window.TBFood = { attach, saved, parseLabel };
})();
