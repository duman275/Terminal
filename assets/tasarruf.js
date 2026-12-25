/* v472: pil ve internet verisi tasarrufu (başlıkta küçük simge; dokununca ayrıntı ve ayar).
   Kendiliğinden açılır: pil %20 ve altı (şarjda değilken), telefonda "Veri tasarrufu" açık ya da bağlantı 2G.
   Açıkken: 15 sn'den sık çalışan yenilemeler en çok 15 sn'de bir çalışır, süs animasyonları durur.
   Ölçüm: bu oturumda ve bugün (UTC) indirilen veri (tarayıcının ölçebildiği kadarı; WebSocket akışı ve
   bazı dış sunucular sayılmaz). Ayar ve sayaç yalnızca cihazda: localStorage["pa-tasarruf"]. */
(function () {
  "use strict";
  const KEY = "pa-tasarruf", MIN = 15000;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; } };
  const C = load(); C.mode = ["oto", "acik", "kapali"].includes(C.mode) ? C.mode : "oto";
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ mode: C.mode, d: C.d, b: C.b })); } catch { } };
  const SV = { on: false, why: "", lv: null, ch: null, ses: 0 };

  /* sık yenilemeleri seyrekleştir (yalnızca tasarruf açıkken; 15 sn ve üstü aralıklar hiç değişmez) */
  const _si = window.setInterval.bind(window);
  window.setInterval = function (fn, ms, ...a) {
    ms = +ms || 0; if (typeof fn !== "function" || ms >= MIN) return _si(fn, ms, ...a);
    const k = Math.max(1, Math.floor(MIN / Math.max(ms, 50)));   /* aralık 15 sn'yi aşmaz: 7 sn → 14 sn, 10 sn → 10 sn (eskiden 21 ve 20) */ let n = 0;
    return _si(function () { if (SV.on && (++n % k)) return; return fn.apply(this, a); }, ms);
  };

  /* veri ölçümü (Resource Timing): tamponu büyüt, doldukça topla */
  const day = () => new Date().toISOString().slice(0, 10);
  let seen = 0;
  const count = () => { try { const es = performance.getEntriesByType("resource"); let add = 0; for (let i = seen; i < es.length; i++) add += es[i].transferSize || 0; seen = es.length;
      if (seen === 0) { const nv = performance.getEntriesByType("navigation")[0]; if (nv && !SV.nav) { SV.nav = 1; add += nv.transferSize || 0; } }
      if (add) { SV.ses += add; if (C.d !== day()) { C.d = day(); C.b = 0; } C.b = (C.b || 0) + add; save(); } } catch { } };
  try { performance.setResourceTimingBufferSize?.(3000); performance.addEventListener?.("resourcetimingbufferfull", () => { count(); performance.clearResourceTimings(); seen = 0; }); } catch { }
  try { const nv = performance.getEntriesByType("navigation")[0]; if (nv) { SV.nav = 1; const b0 = nv.transferSize || 0; SV.ses += b0; if (b0) { if (C.d !== day()) { C.d = day(); C.b = 0; } C.b = (C.b || 0) + b0; save(); } } } catch { }

  const net = () => navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
  function decide() {
    const c = net(), low = SV.lv != null && !SV.ch && SV.lv <= (SV.on && SV.why === "pil" ? 25 : 20);
    const slow = c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ""));
    const on = C.mode === "acik" || (C.mode === "oto" && (low || slow));
    const why = C.mode === "acik" ? "elle" : low ? "pil" : slow ? (c.saveData ? "veri" : "yavaş") : "";
    if (on !== SV.on || why !== SV.why) { SV.on = on; SV.why = why; document.documentElement.classList.toggle("saver", on); try { window.dispatchEvent(new CustomEvent("pa-saver", { detail: { on, why } })); } catch { } }
    draw();
  }
  try { navigator.getBattery?.().then(b => { const u = () => { SV.lv = Math.round(b.level * 100); SV.ch = b.charging; decide(); }; ["levelchange", "chargingchange"].forEach(e => b.addEventListener(e, u)); u(); }).catch(() => { }); } catch { }
  try { net()?.addEventListener?.("change", decide); } catch { }

  const mb = b => b >= 1e9 ? (b / 1e9).toFixed(2).replace(".", ",") + " GB" : b >= 1e6 ? (b / 1e6).toFixed(1).replace(".", ",") + " MB" : Math.round(b / 1e3) + " KB";
  const WHY = { elle: "elle açtın", pil: "pil azaldı", veri: "telefonda veri tasarrufu açık", "yavaş": "bağlantı yavaş (2G)" };
  const api = () => ({ on: SV.on, why: SV.why, mode: C.mode, lv: SV.lv, ch: SV.ch, ses: SV.ses, today: C.d === day() ? C.b || 0 : 0, net: net()?.effectiveType || "", saveData: !!net()?.saveData });
  const setM = m => { if (!["oto", "acik", "kapali"].includes(m)) return; C.mode = m; save(); decide(); };

  /* başlıktaki simge + açılır küçük kutu */
  let btn = null, pop = null;
  const icon = () => SV.on ? "🍃" : SV.lv == null ? "📶" : SV.ch ? "⚡" : SV.lv <= 20 ? "🪫" : "🔋";
  function draw() {
    if (!btn) return; const t = icon() + "|" + (SV.lv != null ? SV.lv : "");
    if (btn.dataset.t !== t) { btn.dataset.t = t; btn.innerHTML = `<span class="svi">${icon()}</span>${SV.lv != null ? `<b>${SV.lv}</b>` : ""}`; }
    btn.title = (SV.on ? "Tasarruf açık (" + (WHY[SV.why] || "") + ")" : "Pil ve veri") + (SV.lv != null ? " · pil %" + SV.lv + (SV.ch ? " (şarjda)" : "") : "");
    btn.setAttribute("aria-label", btn.title); if (pop && !pop.hidden) fill();
  }
  function fill() {
    count(); const c = net(), s = api();
    const row = (a, b) => `<div class="svr"><span>${a}</span><b>${b}</b></div>`;
    pop.innerHTML = `<div class="svh">${icon()} Pil ve veri</div>`
      + row("Pil", s.lv == null ? "tarayıcı vermiyor" : "%" + s.lv + (s.ch ? " · şarjda" : ""))
      + row("Bağlantı", c ? (c.effectiveType || "?").toUpperCase() + (c.downlink ? " · " + String(c.downlink).replace(".", ",") + " Mb/sn" : "") + (c.saveData ? " · veri tasarrufu" : "") : "bilinmiyor")
      + row("Bu oturumda", mb(s.ses)) + row("Bugün (UTC)", mb(s.today))
      + `<div class="svm" role="group" aria-label="Tasarruf modu">${[["oto", "Otomatik"], ["acik", "Açık"], ["kapali", "Kapalı"]].map(([k, l]) => `<button type="button" class="btn sm${C.mode === k ? " on" : ""}" data-svm="${k}">${l}</button>`).join("")}</div>`
      + `<p class="sub">${s.on ? "🍃 Tasarruf açık: " + (WHY[s.why] || "") + ". Sık yenilemeler 15 sn'de bire indi, süs animasyonları durdu." : "Otomatik: pil %20'nin altına inince, telefonda veri tasarrufu açılınca ya da bağlantı 2G olunca kendiliğinden açılır."} Ölçüm tarayıcının görebildiği indirmelerdir; canlı WebSocket akışı sayılmaz.</p>`;
  }
  /* core.js PA'yı yeniden kurduğu için dışa açılan işlevler sayfa yüklenince bağlanır */
  const expose = () => { if (window.PA) { PA.saver = api; PA.setSaver = setM; } };
  function mount() {
    expose(); const ref = document.getElementById("searchBtn"); if (!ref || btn) return;
    btn = document.createElement("button"); btn.type = "button"; btn.className = "btn svbtn"; btn.id = "svBtn"; ref.before(btn);
    pop = document.createElement("div"); pop.id = "svPop"; pop.className = "card"; pop.hidden = true; document.body.appendChild(pop);
    btn.addEventListener("click", e => { e.stopPropagation(); pop.hidden = !pop.hidden; if (!pop.hidden) { const r = btn.getBoundingClientRect(); pop.style.top = Math.round(r.bottom + 6) + "px"; fill(); } });
    pop.addEventListener("click", e => { e.stopPropagation(); const m = e.target.closest("[data-svm]"); if (m) setM(m.dataset.svm); });
    document.addEventListener("click", () => { if (!pop.hidden) pop.hidden = true; });
    document.addEventListener("keydown", e => { if (e.key === "Escape") pop.hidden = true; });
    draw();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  addEventListener("pagehide", count); document.addEventListener("visibilitychange", () => { if (document.hidden) count(); });   /* son 30 sn'de inen veri de sayılsın */
  _si(() => { count(); expose(); }, 30000); decide();
})();
