/* Quantico – son dakika: çok önemli haberler ana ekranda ve tüm sekmelerin üstünde.
   Veri: data/news_live.json (GitHub saatlik veri görevi; uygulama 60 sn'de bir kontrol eder).
   Habere dokununca: özet, kaynağa git, ilgili varlıklar ve seçilen varlığın canlı grafiği (Hyperliquid mumları + anlık işlemler;
   ABD hisseleri 7/24 Hyperliquid trade[XYZ] kontratlarından, kripto perp'ten). Hyperliquid'de olmayanlar için ayrıntılı arama. */
"use strict";
(() => {
const { $, esc } = PA;
const D = PA.sd = PA.sd || { items: [], asOf: null, seen: {}, etag: null };
const SEEN = "pa-sd-seen";
try { D.seen = JSON.parse(localStorage.getItem(SEEN) || "{}"); } catch { }
const GH = (() => { const m = location.hostname.match(/^([^.]+)\.github\.io$/); const r = location.pathname.split("/").filter(Boolean)[0]; return m && r ? `${m[1]}/${r}` : null; })();
const ago = t => { const m = (Date.now() / 1000 - t) / 60; return m < 1 ? "şimdi" : m < 60 ? Math.round(m) + " dk" : Math.round(m / 60) + " sa"; };
const lvl = i => i.imp >= 7 ? ["ÇOK ÖNEMLİ", "bad"] : i.imp >= 5 ? ["Önemli", "warn"] : ["Gündem", ""];
const KN = { us: "ABD", crypto: "Kripto", bist: "BIST" };

async function load() {
  const srcs = [...(GH ? [[`https://api.github.com/repos/${GH}/contents/data/news_live.json`, true], [`https://raw.githubusercontent.com/${GH}/HEAD/data/news_live.json?t=${Math.floor(Date.now() / 6e4)}`]] : []),
    ["data/news_live.json?t=" + Math.floor(Date.now() / 6e4)]];
  for (const [u, api] of srcs) {
    try {
      const h = api ? { Accept: "application/vnd.github.raw+json", ...(D.etag ? { "If-None-Match": D.etag } : {}) } : {};
      const r = await fetch(u, { headers: h }); if (r.status === 304) return false; if (!r.ok) continue;
      if (api) D.etag = r.headers.get("ETag"); const d = await r.json(); if (!d?.items) continue;
      const fresh = d.items.filter(i => !D.items.some(x => x.id === i.id));
      D.items = d.items; D.asOf = d.asOf;
      for (const i of fresh) if (i.imp >= 7 && !D.seen[i.id] && Date.now() / 1000 - i.t < 3 * 3600) { D.seen[i.id] = Date.now(); PA.notify?.("sd:" + i.id, "Son dakika: " + i.title, (i.assets || []).map(a => a.s).join(", ") + " · " + i.src, 12); }
      try { const keep = Object.fromEntries(Object.entries(D.seen).filter(([, v]) => Date.now() - v < 3 * 864e5)); localStorage.setItem(SEEN, JSON.stringify(keep)); } catch { }
      return true;
    } catch { }
  }
  return false;
}
const top = () => D.items.filter(i => Date.now() / 1000 - i.t < 12 * 3600);
/* varlıkların 24 saatlik değişimi: Hyperliquid ana perp + trade[XYZ] + Entropi (dakikada bir), BIST için anlık BIST verisi */
const CHG = {}; let chgAt = 0;
async function loadChg() {
  if (Date.now() - chgAt < 55e3) return; chgAt = Date.now();
  await Promise.all([null, "xyz", "io"].map(async dex => { try {
    const [m, c] = await PA.getJSON("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dex ? { type: "metaAndAssetCtxs", dex } : { type: "metaAndAssetCtxs" }) });
    m.universe.forEach((u, i) => { const x = c[i] || {}; const p = +(x.markPx || x.midPx), pv = +x.prevDayPx; if (p && pv) CHG[u.name] = (p / pv - 1) * 100; }); } catch { } }));
}
const chgOf = a => { if (a.hl && CHG[a.hl] != null) return CHG[a.hl]; if (a.k === "crypto" && CHG[a.s] != null) return CHG[a.s]; if (a.k === "us" && CHG["xyz:" + a.s] != null) return CHG["xyz:" + a.s];
  if (a.k === "bist") { const q = PA.bist?.q?.[a.s]; if (q?.d1 != null) return q.d1; } return null; };
const chip = (a, id) => { const c = chgOf(a); return `<button class="pill ${c == null ? "" : c >= 0 ? "good" : "bad"}" data-sda="${esc(id)}|${esc(a.k)}|${esc(a.s)}|${esc(a.hl || "")}" title="${KN[a.k] || ""} · 24 saatlik değişim · grafiği aç">${esc(a.s)}${c == null ? "" : " " + (c >= 0 ? "+" : "") + PA.num(c, 2) + "%"}</button>`; };
function row(i) {
  const [l, c] = lvl(i);
  return `<div class="news" style="padding:8px 0;border-bottom:1px solid var(--line);cursor:pointer" data-sdo="${esc(i.id)}">
    <div class="flex"><span><span class="pill ${c}">${l}</span> <b>${esc(i.title)}</b></span><span class="sub" style="white-space:nowrap">${ago(i.t)}</span></div>
    <div class="sub">${esc(i.src)}${(i.srcs || []).length > 1 ? ` +${i.srcs.length - 1} kaynak` : ""} ${(i.assets || []).map(a => chip(a, i.id)).join(" ")}</div></div>`;
}
function renderCard() {
  const el = $("#sdBox"); if (!el) return; const L = top();
  el.__set = `<div class="flex"><h2 style="margin:0">Son dakika</h2><span class="sub">${D.asOf ? "güncelleme " + PA.ago(D.asOf) : "yükleniyor…"}</span></div>
    ${L.length ? L.filter(i => i.imp >= 4).slice(0, 6).map(row).join("") || L.slice(0, 4).map(row).join("") : '<p class="sub mt">Önemli haber bekleniyor; GitHub 5 dakikada bir tarar.</p>'}
    <p class="sub mt">Habere dokun: özet, kaynak ve ilgili varlığın canlı grafiği. Çok önemli yeni haberde bildirim gelir.</p>`;
}
function renderBar() {
  const b = $("#sdBar"); if (!b) return; const i = top().find(x => x.imp >= 7 && Date.now() / 1000 - x.t < 2 * 3600 && !D.seen["bar:" + x.id]);
  if (!i) { b.hidden = true; return; }
  b.hidden = false; b.__set = `<span class="pill bad">SON DAKİKA</span> <a href="#" data-sdo="${esc(i.id)}">${esc(i.title)}</a> <span class="sub">${ago(i.t)}</span> <button class="btn sm" data-sdx="${esc(i.id)}" aria-label="Kapat">✕</button>`;
}

/* ---------- haber ayrıntısı + ilgili varlığın canlı çok piyasalı görünümü (assets/asset.js) ---------- */
let AV = null;
const closeWs = () => { AV?.close(); AV = null; };
function openItem(id, pick) {
  const i = D.items.find(x => x.id === id); if (!i) return; const m = $("#sdModal"); if (!m) return;
  const A = i.assets || []; const sel = pick || A.find(a => a.hl) || A[0];
  const [l, c] = lvl(i);
  m.querySelector(".mbox").innerHTML = `<div class="flex"><span class="pill ${c}">${l}</span><button class="btn" id="sdClose">Kapat</button></div>
    <h2 class="mt" style="margin-bottom:4px">${esc(i.title)}</h2>
    <div class="sub">${esc(i.src)} · ${ago(i.t)} önce${(i.srcs || []).length > 1 ? ` · ${i.srcs.length} kaynak: ${esc(i.srcs.join(", "))}` : ""}</div>
    ${i.desc ? `<p>${esc(i.desc)}</p>` : ""}
    ${(i.why || []).length ? `<div class="sub">Neden önemli: ${(i.why || []).map(w => `<span class="pill">${esc(w)}</span>`).join(" ")}</div>` : ""}
    <div class="row mt"><a class="btn pri" href="${esc(i.url)}" target="_blank" rel="noopener">Haberin tamamı ↗</a>
      ${A.map(a => `<button class="btn ${sel && a.s === sel.s ? "pri" : ""}" data-sda="${esc(i.id)}|${esc(a.k)}|${esc(a.s)}|${esc(a.hl || "")}">${esc(a.s)} <span class="sub">${KN[a.k] || ""}</span></button>`).join("")}</div>
    ${sel ? `<div class="mt" id="sdAsset"></div>` : ""}`;
  m.hidden = false; document.body.style.overflow = "hidden"; D.seen["bar:" + i.id] = Date.now(); renderBar();
  closeWs(); if (sel && sel.k !== "bist") AV = PA.assetView(m.querySelector("#sdAsset"), sel);
  else if (sel) m.querySelector("#sdAsset").innerHTML = `<div class="note">${esc(sel.s)} BIST hissesi. <button class="btn sm" data-sdsr="${esc(sel.s)}">${esc(sel.s)} ayrıntılı analiz ve grafik</button></div>`;
}
function closeModal() { const m = $("#sdModal"); closeWs(); if (m) { m.hidden = true; m.querySelector(".mbox").innerHTML = ""; } document.body.style.overflow = ""; }

document.addEventListener("click", e => {
  const a = e.target.closest("[data-sda]"); if (a) { e.preventDefault(); e.stopPropagation(); const [id, k, s, hl] = a.dataset.sda.split("|"); openItem(id, { k, s, hl }); return; }
  const o = e.target.closest("[data-sdo]"); if (o) { e.preventDefault(); openItem(o.dataset.sdo); return; }
  const x = e.target.closest("[data-sdx]"); if (x) { D.seen["bar:" + x.dataset.sdx] = Date.now(); renderBar(); return; }
  const sr = e.target.closest("[data-sdsr]"); if (sr) { const s = sr.dataset.sdsr; closeModal(); PA.loadBist?.(); PA.openSearch?.(s); return; }
  if (e.target.closest("#sdClose") || e.target.id === "sdModal") closeModal();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#sdModal")?.hidden) closeModal(); });

async function cycle() { if (document.hidden) return; await Promise.all([load(), loadChg()]); renderCard(); renderBar(); }
const base = PA.views.panel; if (base) PA.views.panel = () => { base(); renderCard(); };
cycle(); setInterval(cycle, 60e3);
document.addEventListener("visibilitychange", () => { if (!document.hidden) cycle(); });
})();
