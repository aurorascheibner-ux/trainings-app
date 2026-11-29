// Trainingsbuch – Wasser trinken (Wunsch 29.11.2026)
// Eine Flasche, die sich über den Tag leert. Jeder Tipp = 100 ml getrunken.
// Ziel: 2,0 l Grundbedarf, +0,5 l an Trainingstagen, +0,5 l wenn Kreatin abgehakt ist.
// Tabelle „wasser_tag“: eine Zeile pro Tag mit den getrunkenen ml.
(function () {
  const SCHRITT = 100, BASIS = 2000, PLUS_TRAINING = 500, PLUS_KREATIN = 500;
  const iso = (d) => { const x = new Date(d); return new Date(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())).toISOString().slice(0, 10); };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const liter = (ml) => (ml / 1000).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  let db = null, cache = {}, el = null, row = null, ok = true, kreatin = false, timer = null, loadedFor = null;

  async function load(tag) {
    const r = await db.from("wasser_tag").select("*").eq("datum", tag).limit(1);
    if (r.error) { ok = false; console.warn("wasser_tag", r.error.message); return; }
    ok = true; row = (r.data && r.data[0]) || { datum: tag, ml: 0 };
    const k = await db.from("supplement_log").select("name").eq("datum", tag);
    kreatin = !k.error && (k.data || []).some((x) => String(x.name).trim().toLowerCase() === "kreatin");
    loadedFor = tag;
  }

  function ziel(tag) {
    const training = ["bouldern", "kraft", "laufen", "rad"].some((k) => (cache[k] || []).some((r) => r.datum === tag));
    const teile = [["Grundbedarf", BASIS]];
    if (training) teile.push(["Training", PLUS_TRAINING]);
    if (kreatin) teile.push(["Kreatin", PLUS_KREATIN]);
    return { ml: teile.reduce((a, t) => a + t[1], 0), teile };
  }

  // Flasche: Umriss + Wasser, das von oben nach unten sinkt (voll = noch nichts getrunken)
  function flasche(rest) {
    const top = 46, bot = 196, h = bot - top, y = top + h * (1 - rest);
    const pfad = "M30 6h20v14c0 6 16 12 16 30v136c0 7-5 12-12 12H26c-7 0-12-5-12-12V50c0-18 16-24 16-30z";
    let skala = "";
    for (let i = 1; i < 4; i++) { const ty = top + (h * i) / 4; skala += `<line x1="58" x2="66" y1="${ty}" y2="${ty}" class="w-tick"/>`; }
    return `<svg class="w-svg" viewBox="0 -30 92 234" aria-hidden="true">
      <defs><clipPath id="w-clip"><path d="${pfad}"/></clipPath></defs>
      <g clip-path="url(#w-clip)"${rest > 0 ? "" : ' opacity="0"'}><g class="w-wasser"><rect x="-20" y="${y.toFixed(1)}" width="120" height="${(bot + 30 - y).toFixed(1)}" class="w-fill"/>
      <path d="M-20 ${y.toFixed(1)} q10 -4 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 v6 H-20z" class="w-wave"/></g></g>
      <path d="${pfad}" class="w-glas"/>${skala}<rect x="27" y="0" width="26" height="8" rx="2" class="w-deckel"/>
      <path d="M40 -26c5 7 7 11 7 15a7 7 0 0 1-14 0c0-4 2-8 7-15z" class="w-tropfen"/>
      <path d="M80 150v-60m-8 10l8-10 8 10" class="w-hinweis"/></svg>`;
  }

  function html() {
    const tag = iso(Date.now());
    if (!ok) return `<p class="c-text w-fehlt">Für die Wasser-Flasche fehlt noch die Tabelle.</p>`;
    if (!row) return "";
    const z = ziel(tag), ml = row.ml || 0, rest = Math.max(0, 1 - ml / z.ml), noch = Math.max(0, z.ml - ml);
    // Flasche neben „Heutiges Ziel“ (Wunsch 29.11.): antippen = 100 ml getrunken, nach oben wischen = 100 ml zurück
    const teile = z.teile.map(([l, v]) => v === BASIS ? `Ziel ${liter(v)} l` : `${liter(v)} l ${l}`).join(" + ");
    return `<div class="wasser w-ziel">
      <div class="w-flasche" role="button" tabindex="0" data-w-tap title="${esc(teile)}"
        aria-label="Wasser: ${liter(ml)} von ${liter(z.ml)} Liter. Antippen: 100 ml getrunken. Nach oben wischen: 100 ml zurück.">${flasche(rest)}<span class="w-float" aria-hidden="true"></span></div>
      <p class="w-ist">${liter(ml)}<span class="w-von"> / ${liter(z.ml)} l</span>${noch ? "" : ' <span class="w-ok">✓</span>'}</p>
    </div>`;
  }
  const draw = () => { if (el) el.innerHTML = html(); };

  function speichern() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const ml = row.ml;
      const r = row.id ? await db.from("wasser_tag").update({ ml }).eq("id", row.id).select().single()
        : await db.from("wasser_tag").insert({ datum: row.datum, ml }).select().single();
      if (r.error) { console.error(r.error); return; }
      if (r.data && !row.id) row.id = r.data.id;
    }, 600);
  }

  async function render(target, client, c) {
    el = target && target.isConnected ? target : document.querySelector("[data-wasser]"); cache = c || {};
    if (!client) { if (el) el.innerHTML = ""; return; }
    const tag = iso(Date.now());
    if (client !== db || loadedFor !== tag) { db = client; row = null; await load(tag); }
    draw();
  }

  function aendern(d) {
    if (!row || (d < 0 && !(row.ml > 0))) return;
    row.ml = Math.max(0, (row.ml || 0) + d * SCHRITT); draw(); speichern();
    const svg = el && el.querySelector(".w-svg"), f = el && el.querySelector(".w-float");
    if (svg) svg.classList.add(d > 0 ? "trink" : "fuell", "schwapp");
    if (f) { f.textContent = (d > 0 ? "+" : "−") + SCHRITT + " ml"; f.className = "w-float an " + (d > 0 ? "plus" : "minus"); }
  }
  // Antippen = getrunken, nach oben wischen = zurücknehmen (Wunsch 29.11.)
  let start = null;
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest && e.target.closest("[data-w-tap]");
    if (!b || !el || !el.contains(b)) return;
    start = { x: e.clientX, y: e.clientY };
  });
  document.addEventListener("pointerup", (e) => {
    if (!start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y; start = null;
    if (dy < -28 && Math.abs(dy) > Math.abs(dx)) aendern(-1);
    else if (Math.abs(dy) < 12 && Math.abs(dx) < 12) aendern(1);
  });
  document.addEventListener("pointercancel", () => { start = null; });
  document.addEventListener("keydown", (e) => {
    if (!e.target.matches || !e.target.matches("[data-w-tap]")) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); aendern(1); }
    else if (e.key === "Backspace" || e.key === "Delete" || e.key === "ArrowUp") { e.preventDefault(); aendern(-1); }
  });
  // Kreatin abgehakt oder zurückgenommen: Ziel neu rechnen
  window.addEventListener("tb-supp", (e) => {
    const d = e.detail || {};
    if (String(d.name || "").trim().toLowerCase() !== "kreatin" || d.datum !== loadedFor) return;
    kreatin = !!d.genommen; draw();
  });

  // charts.js baut die Karte „Heutiges Ziel“ neu und hängt die Flasche wieder ein
  function attach(target) { el = target; if (el) draw(); }

  window.TBWasser = { render, attach };
})();
