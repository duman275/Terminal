/* Quantico – haber tarayıcı (data/xfeed.json → news)
   GitHub üzerinde ücretsiz toplanan RSS haberleri: konu etiketleri, ton, 2 saatlik raporlar, anahtar kelime takibi.
   "Takip" kelimeleri bu cihazda saklanır; uygulama açıkken eşleşen yeni haber gelince tarayıcı bildirimi gönderilir.
   Sunucu tarafı (alerts.py) önemli haberleri ve 2 saatlik raporu ntfy ile telefona zaten gönderir. */
"use strict";
(() => {
const { $, esc, M } = PA;
const WKEY = "pa-news-watch";
const watch = () => { try { return JSON.parse(localStorage.getItem(WKEY) || "[]"); } catch { return []; } };
const setWatch = w => { try { localStorage.setItem(WKEY, JSON.stringify(w)); } catch { } };
PA.newsTag = "all"; PA.newsQ = "";
const N = () => M.xfeed?.news;
const ago = t => { const m = (Date.now() / 1000 - t) / 60; return m < 60 ? Math.round(m) + " dk" : m < 1440 ? Math.round(m / 60) + " sa" : Math.round(m / 1440) + " g"; };
const norm = s => String(s || "").toLocaleLowerCase("tr-TR");
const CATS = { kripto: "Kripto", makro: "Makro · siyaset · jeopolitik", analist: "Analistler", bist: "BIST" };
PA.newsCat = "all";
const catOf = i => i.cat || (N()?.cats || {})[i.src] || "kripto";
PA.newsSearch = (q, tag, cat) => { const qn = norm(q); const tagHit = (N()?.items || []).some(i => (i.tags || []).some(t => norm(t) === qn));
  const catHit = Object.entries(CATS).find(([k, v]) => qn && (k === qn || norm(v).startsWith(qn)))?.[0];
  return (N()?.items || []).filter(i => (!tag || tag === "all" || (i.tags || []).includes(tag)) && (!cat || cat === "all" || catOf(i) === cat)
    && (!q || (catHit ? catOf(i) === catHit : tagHit ? (i.tags || []).some(t => norm(t) === qn) : norm(i.title + " " + i.desc).includes(qn)))); };
PA.newsRefresh = async () => { try { M.xfeed = await PA.getJSON("data/xfeed.json?t=" + Date.now()); } catch { } checkWatch(); render(); };

function checkWatch() {
  const w = watch(); const items = N()?.items || []; if (!w.length || !items.length) return;
  let seen = {}; try { seen = JSON.parse(localStorage.getItem(WKEY + "-seen") || "{}"); } catch { }
  for (const it of items.slice(0, 80)) for (const k of w) if (norm(it.title + " " + it.desc).includes(norm(k)) && !seen[it.url]) {
    seen[it.url] = 1; PA.notify?.("news:" + it.url, `Takip: ${k}`, it.title, 72);
  }
  try { localStorage.setItem(WKEY + "-seen", JSON.stringify(seen)); } catch { }
}
function render() {
  const el = $("#nfBox"); if (!el) return; const D = N();
  if (!D?.items?.length) { el.innerHTML = '<div class="sub">Haber akışı GitHub\'daki bildirim iş akışıyla toplanıyor; ilk çalıştırmadan sonra burada görünür.</div>'; return; }
  const tags = {}; D.items.forEach(i => (i.tags || []).forEach(t => tags[t] = (tags[t] || 0) + 1));
  const list = PA.newsSearch(PA.newsQ, PA.newsTag, PA.newsCat).slice(0, 60);
  const cc = {}; D.items.forEach(i => { const c = catOf(i); cc[c] = (cc[c] || 0) + 1; }); const dg = (D.digests || [])[0]; const w = watch();
  el.innerHTML = `<div class="flex"><span class="sub">${D.items.length} haber · ${(D.sources || []).length} kaynak · güncelleme ${PA.ago(D.updated)}</span><button class="btn sm" id="nfRefresh">Şimdi yenile</button></div>
    ${dg ? `<div class="note mt"><b>Son 2 saatlik rapor</b> <span class="sub">${ago(dg.t)} önce · ${dg.n} haber · ton ${esc(dg.label)}</span>
      <div class="sub">Konular: ${(dg.topics || []).map(([k, v]) => `${esc(k)} ${v}`).join(" · ") || "—"}</div>
      <ul style="margin:6px 0 0 16px">${(dg.top || []).map(x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(PA.trT(x.title))}</a> <span class="sub">${esc(x.src)}</span></li>`).join("")}</ul></div>` : ""}
    <div class="row mt" style="flex-wrap:nowrap"><input id="nfQ" placeholder="Haberlerde ara (ör. Hyperliquid, ETF, BIST)" value="${esc(PA.newsQ)}" style="flex:1"><button class="btn" id="nfWatch" title="Bu kelimeyi takip et">Takip et</button></div>
    ${w.length ? `<div class="sub mt">Takip: ${w.map(k => `<span class="pill">${esc(k)} <a href="#" data-nfunw="${esc(k)}" aria-label="takibi bırak">✕</a></span>`).join(" ")} · uygulama açıkken eşleşen yeni haberde bildirim gelir.</div>` : ""}
    <div class="seg seg-sm mt" style="flex-wrap:wrap"><button data-nfc="all" class="${PA.newsCat === "all" ? "on" : ""}">Tüm kategoriler</button>${Object.entries(CATS).map(([k, v]) => `<button data-nfc="${k}" class="${PA.newsCat === k ? "on" : ""}">${v} ${cc[k] || 0}</button>`).join("")}</div>
    <div class="seg seg-sm mt" style="flex-wrap:wrap"><button data-nft="all" class="${PA.newsTag === "all" ? "on" : ""}">Tümü</button>${Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `<button data-nft="${esc(k)}" class="${PA.newsTag === k ? "on" : ""}">${esc(k)} ${v}</button>`).join("")}</div>
    <div class="mt" style="max-height:640px;overflow-y:auto">${list.map(i => `<div class="news" style="padding:8px 0;border-bottom:1px solid var(--line)">
      <div class="flex"><a href="${esc(i.url)}" target="_blank" rel="noopener"><b>${esc(PA.trT(i.title))}</b></a><span class="sub" style="white-space:nowrap">${esc(i.src)} · ${ago(i.t)}</span></div>
      ${i.desc ? `<div class="sub">${esc(PA.trT(i.desc.slice(0, 200)))}</div>` : ""}
      <div>${(i.tags || []).map(t => `<span class="pill">${esc(t)}</span>`).join(" ")} ${(() => { const t = PA.newsTone(i.title, i.desc || i.summary); if (!t.s && i.tone) t.s = i.tone > 0 ? 1 : -1; return PA.tonePill(t, i.assets); })()}</div></div>`).join("") || '<div class="sub">Eşleşen haber yok.</div>'}</div>
    <p class="sub">Kaynaklar: ${esc((D.sources || []).join(", "))}. Analistlerden Benjamin Cowen'ın YouTube videoları, Lyn Alden'ın blogu ve Efe Bulduk'un Substack yazıları otomatik gelir ve yeni içerikte bildirim gönderilir. X (Twitter) paylaşımları ücretsiz ve otomatik okunamıyor; onlar için aşağıdaki X bildirim zillerini kullan, günlük Claude görevi de her sabah özetler.</p>`;
}
document.addEventListener("click", e => {
  const t = e.target.closest("[data-nft]"); if (t) { PA.newsTag = t.dataset.nft; render(); return; }
  const c = e.target.closest("[data-nfc]"); if (c) { PA.newsCat = c.dataset.nfc; render(); return; }
  if (e.target.closest("#nfRefresh")) { PA.newsRefresh(); return; }
  if (e.target.closest("#nfWatch")) { const q = $("#nfQ")?.value.trim(); if (q) { const w = watch(); if (!w.includes(q)) { w.push(q); setWatch(w); } PA.toast?.(`"${q}" takip ediliyor`); if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); render(); } return; }
  const u = e.target.closest("[data-nfunw]"); if (u) { e.preventDefault(); setWatch(watch().filter(k => k !== u.dataset.nfunw)); render(); }
});
document.addEventListener("keydown", e => { if (e.target.id === "nfQ" && e.key === "Enter") { PA.newsQ = e.target.value.trim(); render(); } });
document.addEventListener("change", e => { if (e.target.id === "nfQ") { PA.newsQ = e.target.value.trim(); render(); } });
PA.newsWatch = { get: watch, add: k => { const w = watch(); if (!w.includes(k)) { w.push(k); setWatch(w); } }, remove: k => setWatch(watch().filter(x => x !== k)) };
PA.renderNewsFeed = render;
setInterval(() => { if (!document.hidden) PA.newsRefresh(); }, 10 * 60e3);
const base = PA.views.haber;
PA.views.haber = () => { base(); render(); checkWatch(); };
})();
