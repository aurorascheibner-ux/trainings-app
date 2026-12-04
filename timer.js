// Stoppuhr im Formular „Training eintragen“ (Wunsch 04.12.)
// Zwei Arten: Stoppuhr (Start/Stopp, die Sekunden landen im nächsten offenen Satz)
// und Intervall fürs Hangboard (hängen / Pause / Runden, Ton + Vibration beim Wechsel).
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  let st = null; // laufender Zustand
  let ctx = null, lock = null;

  function ton(f = 880, ms = 160) {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.25, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000);
      o.start(); o.stop(ctx.currentTime + ms / 1000);
    } catch {}
    try { navigator.vibrate && navigator.vibrate(ms); } catch {}
  }
  async function wach(an) {
    try { if (an && navigator.wakeLock && !lock) lock = await navigator.wakeLock.request("screen"); if (!an && lock) { lock.release(); lock = null; } } catch {}
  }
  const fmt = (ms) => { const t = Math.max(0, ms) / 1000, m = Math.floor(t / 60), s = t - m * 60; return `${m}:${String(Math.floor(s)).padStart(2, "0")},${Math.floor((s % 1) * 10)}`; };
  const fmtS = (ms) => { const t = Math.ceil(Math.max(0, ms) / 1000), m = Math.floor(t / 60); return m ? `${m}:${String(t % 60).padStart(2, "0")}` : String(t); };

  function panelHTML(iv) {
    const [h, p, r] = iv || [7, 3, 6];
    return `<div class="tm" data-tm>
      <div class="tm-modes"><button type="button" class="chip${iv ? "" : " active"}" data-tm-mode="uhr">Stoppuhr</button><button type="button" class="chip${iv ? " active" : ""}" data-tm-mode="iv">Intervall</button></div>
      <div class="tm-iv"${iv ? "" : " hidden"}>
        <label><input type="number" inputmode="numeric" data-tm-h value="${h}"><span>Sek. hängen</span></label>
        <label><input type="number" inputmode="numeric" data-tm-p value="${p}"><span>Sek. Pause</span></label>
        <label><input type="number" inputmode="numeric" data-tm-r value="${r}"><span>Runden</span></label>
      </div>
      <div class="tm-face"><div class="tm-phase" data-tm-phase>${iv ? "Bereit" : ""}</div><div class="tm-zeit" data-tm-zeit>${iv ? fmtS(h * 1000) : "0:00,0"}</div></div>
      <div class="tm-btns"><button type="button" class="btn" data-tm-go>Start</button><button type="button" class="btn ghost" data-tm-reset>Zurück</button></div>
      <p class="small muted tm-hint">${iv ? "Jeder gehaltene Hänger wird als Satz abgehakt." : "Beim Stoppen landen die Sekunden im nächsten offenen Satz."}</p>
    </div>`;
  }
  const modus = (tm) => ($('[data-tm-mode].active', tm) || {}).dataset?.tmMode || "uhr";

  function stopp(tm, abbruch) {
    if (!st || st.tm !== tm) return;
    clearInterval(st.t); wach(false);
    const block = tm.closest("[data-ueb]");
    if (st.mode === "uhr" && !abbruch) {
      const sek = Math.round((performance.now() - st.t0) / 1000);
      if (sek > 0 && window.TBSatzSek) window.TBSatzSek(block, sek);
      $("[data-tm-phase]", tm).textContent = sek > 0 ? `${sek} Sek. eingetragen` : "";
    }
    $("[data-tm-go]", tm).textContent = "Start";
    tm.classList.remove("laeuft", "haengen", "pause");
    st = null;
  }

  function tick() {
    const tm = st.tm, now = performance.now();
    if (st.mode === "uhr") { $("[data-tm-zeit]", tm).textContent = fmt(now - st.t0); return; }
    const rest = st.ende - now;
    $("[data-tm-zeit]", tm).textContent = fmtS(rest);
    const sec = Math.ceil(rest / 1000);
    if (sec <= 3 && sec >= 1 && sec !== st.piep && st.phase !== "haengen") { st.piep = sec; ton(660, 90); }
    if (rest > 0) return;
    st.piep = null;
    const block = tm.closest("[data-ueb]");
    if (st.phase === "haengen") {
      ton(440, 450);
      if (window.TBSatzSek) window.TBSatzSek(block, st.h);
      if (st.runde >= st.r) { $("[data-tm-phase]", tm).textContent = `Fertig: ${st.r} Runden ✓`; return stopp(tm, true); }
      st.phase = "pause"; st.ende = now + st.p * 1000;
    } else {
      ton(990, 300);
      st.runde++; st.phase = "haengen"; st.ende = now + st.h * 1000;
    }
    tm.classList.toggle("haengen", st.phase === "haengen"); tm.classList.toggle("pause", st.phase === "pause");
    $("[data-tm-phase]", tm).textContent = st.phase === "haengen" ? `Hängen · Runde ${st.runde} von ${st.r}` : `Pause · nächste Runde ${st.runde + 1}`;
  }

  function start(tm) {
    if (st) stopp(st.tm, true);
    ton(0.01, 10); // Ton freischalten (braucht einen Tipp)
    const mode = modus(tm);
    st = { tm, mode, t0: performance.now() };
    if (mode === "iv") {
      const num = (s, d) => Math.max(1, Number($(s, tm).value) || d);
      Object.assign(st, { h: num("[data-tm-h]", 7), p: num("[data-tm-p]", 3), r: num("[data-tm-r]", 6), runde: 0, phase: "bereit", ende: performance.now() + 5000 });
      $("[data-tm-phase]", tm).textContent = "Gleich geht's los";
    }
    tm.classList.add("laeuft");
    $("[data-tm-go]", tm).textContent = "Stopp";
    wach(true);
    st.t = setInterval(tick, 100); tick();
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest && e.target.closest("[data-tm-open],[data-tm-mode],[data-tm-go],[data-tm-reset]");
    if (!t) return;
    if (t.matches("[data-tm-open]")) {
      const block = t.closest("[data-ueb]"), da = $("[data-tm]", block);
      if (da) { stopp(da, true); da.remove(); t.classList.remove("on"); return; }
      const iv = block.dataset.iv ? block.dataset.iv.split(",").map(Number) : null;
      t.closest(".set-tools").insertAdjacentHTML("beforebegin", panelHTML(iv));
      t.classList.add("on");
      return;
    }
    const tm = t.closest("[data-tm]");
    if (t.matches("[data-tm-mode]")) {
      if (st && st.tm === tm) stopp(tm, true);
      tm.querySelectorAll("[data-tm-mode]").forEach((c) => c.classList.toggle("active", c === t));
      const iv = t.dataset.tmMode === "iv";
      $(".tm-iv", tm).hidden = !iv;
      $("[data-tm-zeit]", tm).textContent = iv ? fmtS((Number($("[data-tm-h]", tm).value) || 7) * 1000) : "0:00,0";
      $("[data-tm-phase]", tm).textContent = iv ? "Bereit" : "";
      $(".tm-hint", tm).textContent = iv ? "Jeder gehaltene Hänger wird als Satz abgehakt." : "Beim Stoppen landen die Sekunden im nächsten offenen Satz.";
      return;
    }
    if (t.matches("[data-tm-go]")) return st && st.tm === tm ? stopp(tm, false) : start(tm);
    if (t.matches("[data-tm-reset]")) {
      stopp(tm, true);
      const iv = modus(tm) === "iv";
      $("[data-tm-zeit]", tm).textContent = iv ? fmtS((Number($("[data-tm-h]", tm).value) || 7) * 1000) : "0:00,0";
      $("[data-tm-phase]", tm).textContent = iv ? "Bereit" : "";
    }
  });
  // Formular zu: Uhr anhalten
  document.addEventListener("close", (e) => { if (st && e.target.contains && e.target.contains(st.tm)) stopp(st.tm, true); }, true);
})();
