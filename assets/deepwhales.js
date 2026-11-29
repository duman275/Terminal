/* Quantico – Hyperliquid balina istihbaratı (data/deep_whales.json; GitHub'da saatte bir)
   Hareket akışı (açtı/kapattı/büyüttü/küçülttü/yön değiştirdi), saatlik net yön geçmişi, hesap kârlılık sıralaması ve pozisyonları. */
"use strict";
(() => {
const { $, esc, M } = PA;
const W = PA.dw = PA.dw || { coin: "Tümü", open: null, kind: "all" };
const sh = a => a.slice(0, 6) + "…" + a.slice(-4);
const who = t => `<a href="https://hypurrscan.io/address/${esc(t.a)}" target="_blank" rel="noopener">${esc(t.n || sh(t.a))}</a>`;
async function load() { try { M.deepWh = await PA.getJSON("data/deep_whales.json?t=" + Math.floor(Date.now() / 6e5)); } catch { } }
const KC = { "açtı": "good", "büyüttü": "good", "kapattı": "bad", "küçülttü": "warn", "yön değiştirdi": "warn" };
function render() {
  const el = $("#dwBox"); if (!el) return; const D = M.deepWh; if (!D?.traders) { el.innerHTML = '<p class="sub">Balina verisi yükleniyor…</p>'; return; }
  const H = D.hist || []; const coins = ["Tümü", ...D.agg.slice(0, 12).map(g => g.c)];
  const series = H.map(h => { if (W.coin === "Tümü") return [h.t * 1000, h.L - h.S]; const c = h.c[W.coin]; return c ? [h.t * 1000, c[0] - c[1]] : null; }).filter(Boolean);
  const mv = (D.moves || []).filter(m => (W.coin === "Tümü" || m.c === W.coin) && (W.kind === "all" || m.k === W.kind));
  const L = D.agg.reduce((s, g) => s + g.L, 0), S = D.agg.reduce((s, g) => s + g.S, 0);
  el.innerHTML = `<div class="grid g4">
      <div class="stat"><div class="k">İzlenen kazanan hesap</div><div class="v sm">${D.n}</div><div class="d">${D.universe} uygun hesap içinden · ${PA.ago(D.updated)}</div></div>
      <div class="stat"><div class="k">Toplam long / short</div><div class="v sm ${PA.cls(L - S)}">${PA.big(L)} / ${PA.big(S)}</div><div class="d">net ${PA.big(L - S)}</div></div>
      <div class="stat"><div class="k">Son 24 saatte hareket</div><div class="v sm">${(D.moves || []).filter(m => Date.now() / 1000 - m.t < 86400).length}</div><div class="d">≥ 250 Bin $ pozisyon değişimi</div></div>
      <div class="stat"><div class="k">Toplam açık K/Z</div><div class="v sm ${PA.cls(D.traders.reduce((s, t) => s + (t.upnl || 0), 0))}">${PA.big(D.traders.reduce((s, t) => s + (t.upnl || 0), 0))}</div><div class="d">gerçekleşmemiş</div></div></div>
    <div class="seg seg-sm mt" style="flex-wrap:wrap">${coins.map(c => `<button data-dwc="${esc(c)}" class="${W.coin === c ? "on" : ""}">${esc(c)}</button>`).join("")}</div>
    <h3 class="mt">Net yön geçmişi (${esc(W.coin)}, saatlik)</h3>${series.length > 1 ? `<div id="dwChart"></div>` : '<p class="sub">Geçmiş her saat birikiyor; birkaç saat sonra grafik görünür.</p>'}
    <div class="flex mt"><h3 style="margin:0">Balina hareketleri (son 7 gün)</h3><div class="seg seg-sm">${[["all", "Tümü"], ["açtı", "Açtı"], ["kapattı", "Kapattı"], ["büyüttü", "Büyüttü"], ["yön değiştirdi", "Yön değiştirdi"]].map(([k, l]) => `<button data-dwk="${k}" class="${W.kind === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
    <div class="scroll mt" style="max-height:380px;overflow:auto">${mv.length ? `<table class="compact" style="min-width:520px"><tr><th>Zaman</th><th>Hesap</th><th>Coin</th><th>Ne yaptı</th><th class="r">Değişim</th><th class="r">Pozisyon şimdi</th><th class="r">Fiyat</th></tr>
      ${mv.slice(0, 80).map(m => `<tr><td class="sub">${new Date(m.t * 1000).toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td><td>${who(m)}</td><td><b>${esc(m.c)}</b></td>
        <td><span class="pill ${KC[m.k] || ""}">${esc(m.side)} ${esc(m.k)}</span></td><td class="r"><b>${PA.big(m.usd)}</b></td><td class="r">${m.ntl ? PA.big(m.ntl) : "—"}</td><td class="r">${PA.usd(m.px)}</td></tr>`).join("")}</table>`
      : '<p class="sub">Henüz hareket kaydı yok; her saatlik taramada önceki duruma göre ≥ 250 Bin $ değişen pozisyonlar burada listelenir.</p>'}</div>
    <h3 class="mt">Hesap sıralaması (aylık kâr)</h3><div class="scroll" style="max-height:520px;overflow:auto"><table class="compact" style="min-width:620px"><tr><th>#</th><th>Hesap</th><th class="r">Hesap değeri</th><th class="r">24s</th><th class="r">7g</th><th class="r">30g</th><th class="r">ROI 30g</th><th class="r">Açık yük</th><th>Net yön</th></tr>
      ${D.traders.map((t, i) => `<tr style="cursor:pointer" data-dwo="${t.a}"><td>${i + 1}</td><td>${who(t)}</td><td class="r">${PA.big(t.av)}</td><td class="r ${PA.cls(t.pd)}">${PA.big(t.pd)}</td><td class="r ${PA.cls(t.pw)}">${PA.big(t.pw)}</td><td class="r pos"><b>${PA.big(t.pm)}</b></td><td class="r">%${PA.num(t.roi, 0)}</td><td class="r">${PA.big(t.exp || 0)}</td>
        <td class="${PA.cls(t.net)}">${t.exp ? (t.net > 0 ? "long " : "short ") + "%" + PA.num(Math.abs(t.net) / t.exp * 100, 0) : "pozisyonsuz"}</td></tr>
        ${W.open === t.a ? `<tr><td colspan="9"><table class="compact">${(t.pos || []).map(p => `<tr><td><b>${esc(p.c)}</b></td><td class="${p.sz > 0 ? "pos" : "neg"}">${p.sz > 0 ? "LONG" : "SHORT"}${p.lev ? " " + p.lev + "x" : ""}</td><td class="r">${PA.big(p.ntl)}</td><td class="r">giriş ${PA.usd(p.e)}</td><td class="r ${PA.cls(p.u)}">${PA.big(p.u)}</td><td class="r">likidasyon ${p.liq ? PA.usd(p.liq) : "—"}</td></tr>`).join("") || '<tr><td class="sub">Açık pozisyon yok</td></tr>'}</table></td></tr>` : ""}`).join("")}</table></div>
    <p class="sub">Hyperliquid sıralamasından: hesap ≥ 1 Mn $, tüm zamanlarda ve son 30 günde kârda, piyasa yapıcı benzeri aşırı hacimliler hariç; aylık kâra göre ilk 60 hesap her saat taranır. Satıra dokununca hesabın açık pozisyonları açılır. Hareketler önceki saatlik taramaya göre hesaplanır; 1 saatten kısa süren işlemler görünmeyebilir.</p>`;
  if (series.length > 1) PA.lineChart($("#dwChart"), [{ name: "Net", data: series, color: "#2563eb", w: 2 }, { name: "0", data: [[series[0][0], 0], [series[series.length - 1][0], 0]], color: "var(--muted)", w: 1, dash: true }], { fmt: v => PA.big(v), h: 180, endLabels: true });
}
document.addEventListener("click", e => {
  const c = e.target.closest("[data-dwc]"); if (c) { W.coin = c.dataset.dwc; render(); return; }
  const k = e.target.closest("[data-dwk]"); if (k) { W.kind = k.dataset.dwk; render(); return; }
  const o = e.target.closest("[data-dwo]"); if (o && !e.target.closest("a")) { W.open = W.open === o.dataset.dwo ? null : o.dataset.dwo; render(); }
});
const base = PA.views.duygu;
PA.views.duygu = () => { base(); if (!M.deepWh) load().then(render); else render(); };
setInterval(() => { if (PA.curTab?.() === "duygu" && !document.hidden) load().then(render); }, 10 * 60e3);
})();
