/* Quantico – Efe Bulduk canlı cüzdanı ("Efe Yolda", WinningCircle)
   Veri: data/efe_wallet.json (sunucuda panel.winningcircle.io'dan çekilir).
   Açık pozisyonların kâr/zararı uygulamadaki canlı fiyatlarla (Binance / Hyperliquid) anlık yeniden hesaplanır. */
"use strict";
(() => {
const { $, esc, M } = PA;
const ACC = { manual: "Manuel", bot: "Bot" };
const ALIAS = { XAU: "GOLD", XAG: "SILVER", WTI: "CL" };
PA.efeFilter = "all";
const sym = inst => String(inst || "").split("-")[0];
const livePx = s => { const L = PA.live || {}; const a = ALIAS[s];
  return (a && (L.us || []).find(x => x.sym === a)?.p) || L.px?.[s]?.p || (L.us || []).find(x => x.sym === s)?.p || null; };
const qty = p => p.markPx ? p.notionalUsd / p.markPx : 0;      // kontrat sayısı yerine coin adedi
const dt = ms => new Date(ms).toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const px = v => v == null ? "—" : PA.usd(v);

function stats(h) {
  const w = h.filter(x => x.pnl > 0), l = h.filter(x => x.pnl < 0);
  const sum = a => a.reduce((s, x) => s + (x.pnl || 0), 0);
  const by = {}; h.forEach(x => { const k = sym(x.instId); const g = by[k] = by[k] || { n: 0, pnl: 0, w: 0 }; g.n++; g.pnl += x.pnl || 0; if (x.pnl > 0) g.w++; });
  return { n: h.length, win: h.length ? w.length / h.length * 100 : null, tot: sum(h), avgW: w.length ? sum(w) / w.length : null, avgL: l.length ? sum(l) / l.length : null,
    pf: l.length ? sum(w) / Math.abs(sum(l)) : null, best: h.reduce((b, x) => !b || x.pnl > b.pnl ? x : b, null), worst: h.reduce((b, x) => !b || x.pnl < b.pnl ? x : b, null),
    longs: h.filter(x => x.side === "long").length, by: Object.entries(by).sort((a, b) => b[1].pnl - a[1].pnl) };
}

function render(only) {
  const el = $("#efeBox"); if (!el) return; const E = M.efe_wallet;
  if (!E?.totalEq) { el.innerHTML = '<div class="sub">Cüzdan verisi bir sonraki güncellemede gelecek.</div>'; return; }
  const f = PA.efeFilter; const inF = x => f === "all" || x.account === f;
  const pos = E.positions.filter(inF).map(p => { const s = sym(p.instId); const lp = livePx(s); const ok = lp && Math.abs(lp / p.markPx - 1) < 0.25;
    const now = ok ? lp : p.markPx; const dir = p.side === "long" ? 1 : -1;
    return { ...p, s, now, live: ok, upl: (now - p.avgPx) * qty(p) * dir, ntl: qty(p) * now, chg: (now / p.avgPx - 1) * 100 * dir }; });
  const hist = E.history.filter(inF).sort((a, b) => b.closedAt - a.closedAt);
  const A = f === "all" ? E : { ...E.accounts[f], totalEq: E.accounts[f]?.totalEq };
  const uplLive = pos.reduce((s, p) => s + p.upl, 0);
  const eqLive = (A.totalEq || 0) - (A.unrealizedPnl || 0) + uplLive;
  const start = A.startingEq || E.startingEq;
  const st = stats(hist);
  const lev = pos.reduce((s, p) => s + p.ntl, 0) / (eqLive || 1);
  const longN = pos.filter(p => p.side === "long").reduce((s, p) => s + p.ntl, 0), shortN = pos.filter(p => p.side === "short").reduce((s, p) => s + p.ntl, 0);
  const live = `
    <div class="flex"><div class="seg seg-sm">${["all", "manual", "bot"].map(k => `<button data-efe="${k}" class="${k === f ? "on" : ""}">${k === "all" ? "Tümü" : ACC[k]}</button>`).join("")}</div>
      <span class="sub">Kaynak güncelleme ${PA.ago(E.updatedAt)} · <a href="${esc(E.source)}" target="_blank" rel="noopener">WinningCircle'da aç</a></span></div>
    <div class="grid g4 mt">
      <div class="stat"><div class="k">Bakiye (canlı)</div><div class="v">${PA.usd(eqLive, 0)}</div><div class="d">Başlangıç ${PA.usd(start, 0)}</div></div>
      <div class="stat"><div class="k">Toplam getiri</div><div class="v sm ${PA.cls(eqLive - start)}">${PA.pct((eqLive / start - 1) * 100)} · ${PA.usd(eqLive - start, 0)}</div><div class="d">Gerçekleşen ${PA.usd(A.realizedPnl, 0)} · açık ${PA.usd(uplLive, 0)}</div></div>
      <div class="stat"><div class="k">Pozisyon yönü</div><div class="v sm ${longN > shortN ? "pos" : shortN > longN ? "neg" : ""}">${!pos.length ? "Nakitte" : longN > shortN ? "Net LONG" : shortN > longN ? "Net SHORT" : "Nötr"}</div><div class="d">Long ${PA.big(longN)} · short ${PA.big(shortN)} · efektif kaldıraç ${PA.num(lev, 1)}x</div></div>
      <div class="stat"><div class="k">İşlem başarısı</div><div class="v sm">${st.win == null ? "—" : "%" + PA.num(st.win, 0)} <span class="sub">${st.n} işlem</span></div><div class="d">Kâr faktörü ${st.pf == null ? "—" : PA.num(st.pf, 2)} · ort. kazanç ${PA.usd(st.avgW, 0)} / kayıp ${PA.usd(st.avgL, 0)}</div></div>
    </div>
    <h3 class="mt">Açık pozisyonlar</h3>
    ${pos.length ? `<div class="scroll"><table><tr><th>Varlık</th><th>Yön</th><th class="r">Büyüklük</th><th class="r">Giriş</th><th class="r">Güncel</th><th class="r">Değişim</th><th class="r">K/Z</th><th>Hesap</th></tr>${pos.map(p => `<tr>
      <td><b>${esc(p.s)}</b> <span class="sub">${esc(p.instType === "SWAP" ? "perp" : p.instType.toLowerCase())}</span></td>
      <td><span class="pill ${p.side === "long" ? "good" : "bad"}">${p.side === "long" ? "LONG" : "SHORT"} ${p.lever}x</span></td>
      <td class="r">${PA.big(p.ntl)}<div class="sub">${PA.num(qty(p), 4)} ${esc(p.s)}</div></td><td class="r">${px(p.avgPx)}</td>
      <td class="r">${px(p.now)}<div class="sub">${p.live ? "canlı" : "kaynak"}</div></td><td class="r ${PA.cls(p.chg)}">${PA.pct(p.chg)}<div class="sub">kaldıraçlı ${PA.pct(p.chg * p.lever, 0)}</div></td>
      <td class="r ${PA.cls(p.upl)}"><b>${PA.usd(p.upl, 0)}</b></td><td class="sub">${ACC[p.account] || esc(p.account)}</td></tr>`).join("")}</table></div>` : '<p class="sub">Şu an açık pozisyon yok.</p>'}
    ${pos.length ? `<p class="sub">Benim portföyümde: ${pos.map(p => { const mine = (PA.holdings?.().rows || []).filter(h => (h.sym || "").toUpperCase() === p.s).reduce((a, h) => ({ value: (a?.value || 0) + (h.value || 0) }), null); return `${esc(p.s)} ${mine ? `<b>var</b> (${PA.big(mine.value)})` : "yok"}`; }).join(" · ")}</p>` : ""}
`;
  const lv = $("#efeLive"); if (only && lv) { lv.innerHTML = live; return; }
  el.innerHTML = `<div id="efeLive">${live}</div>
    <div class="grid mt"><div><h3>Cüzdan nasıl büyüdü?</h3>
      <div class="efeleg"><span><i style="background:var(--c2)"></i><b>Kapanan işlemlerin kârı</b> — başlangıç parası + kapatılan her işlemin kâr/zararı. İşlem kapandıkça basamak basamak yükselir/düşer.</span>
        <span><i style="background:var(--c1)"></i><b>Hesaptaki gerçek bakiye</b> — açık pozisyonların o anki kâr/zararı dahil. Kayıt ${E.equityLog?.length ? dt(E.equityLog[0][0]) : "—"} tarihinden beri tutuluyor.</span>
        <span><i class="dash"></i><b>Başlangıç</b> ${PA.usd(start, 0)}</span></div>
      <div id="efeChart"></div>
      <p class="sub">Şu an: kapanan işlemlerden <b class="${PA.cls(st.tot)}">${PA.usd(st.tot, 0)}</b> kâr, açık pozisyonda <b class="${PA.cls(uplLive)}">${PA.usd(uplLive, 0)}</b> → bakiye <b>${PA.usd(eqLive, 0)}</b>.
        Mavi çizgi morun altındaysa açık pozisyon zararda, üstündeyse kârda demektir (aradaki fark = açık pozisyonun kâr/zararı; fonlama ve ücretler de küçük fark yaratır).</p></div>
      <div><h3>Varlığa göre sonuç</h3><div class="scroll"><table><tr><th>Varlık</th><th class="r">İşlem</th><th class="r">Başarı</th><th class="r">Toplam K/Z</th></tr>${st.by.map(([k, g]) => `<tr><td><b>${esc(k)}</b></td><td class="r">${g.n}</td><td class="r">%${PA.num(g.w / g.n * 100, 0)}</td><td class="r ${PA.cls(g.pnl)}">${PA.usd(g.pnl, 0)}</td></tr>`).join("")}</table></div>
      <p class="sub">En iyi: ${st.best ? `${esc(sym(st.best.instId))} ${PA.usd(st.best.pnl, 0)}` : "—"} · en kötü: ${st.worst ? `${esc(sym(st.worst.instId))} ${PA.usd(st.worst.pnl, 0)}` : "—"} · long/short: ${st.longs}/${st.n - st.longs}</p></div></div>
    ${(E.events || []).length ? `<h3 class="mt">Son hareketler</h3><div class="scroll"><table>${E.events.filter(inF).slice(0, 12).map(e => `<tr><td class="sub mono">${dt(e.t)}</td><td><b>${esc(e.sym)}</b> <span class="pill ${e.side === "long" ? "good" : "bad"}">${e.side === "long" ? "LONG" : "SHORT"}${e.lever ? " " + e.lever + "x" : ""}</span></td>
      <td>${{ open: "Açtı", close: e.partial ? "Kısmen kapattı" : "Kapattı", add: "Büyüttü", reduce: "Küçülttü" }[e.type]}</td><td class="r">${px(e.px)}</td><td class="r ${PA.cls(e.pnl)}">${e.pnl != null ? PA.usd(e.pnl, 0) : PA.big(e.ntl)}</td></tr>`).join("")}</table></div>` : ""}
    <details class="mt" ${hist.length <= 15 ? "open" : ""}><summary><b>İşlem geçmişi (${hist.length})</b></summary>
      <div class="scroll mt" style="max-height:520px;overflow-y:auto"><table><tr><th>Kapanış</th><th>Varlık</th><th>Yön</th><th class="r">Büyüklük</th><th class="r">Giriş</th><th class="r">Çıkış</th><th class="r">K/Z</th><th class="r">Getiri</th></tr>${hist.map(h => `<tr>
        <td class="sub mono">${dt(h.closedAt)}</td><td><b>${esc(sym(h.instId))}</b>${h.partial ? ' <span class="pill">kısmi</span>' : ""}<div class="sub">${ACC[h.account] || esc(h.account)}</div></td>
        <td><span class="pill ${h.side === "long" ? "good" : "bad"}">${h.side === "long" ? "LONG" : "SHORT"} ${h.lever}x</span></td><td class="r">${PA.big(h.notionalUsd)}</td>
        <td class="r">${px(h.avgPx)}</td><td class="r">${px(h.closePx)}</td><td class="r ${PA.cls(h.pnl)}"><b>${PA.usd(h.pnl, 0)}</b></td><td class="r ${PA.cls(h.pnlRatio)}">${PA.pct(h.pnlRatio)}</td></tr>`).join("")}</table></div></details>
    <p class="sub">Efe Bulduk'un WinningCircle'da herkese açık yayınladığı "Efe Yolda" OKX cüzdanı (manuel ve bot hesap). Getiri yüzdesi kaynakta marjin üzerinden verilir. Açık pozisyonlar uygulamadaki canlı fiyatla yeniden değerlenir; bakiye, açılan ve kapanan işlemler sunucu güncellemesiyle gelir (${PA.ago(E.fetchedAt)}). Pozisyon açılıp kapandığında ntfy bildirimi gelir. Yatırım tavsiyesi değildir.</p>`;
  // grafik: gerçekleşen kümülatif K/Z (işlem geçmişinden) + bakiye günlüğü
  const asc = [...hist].sort((a, b) => a.closedAt - b.closedAt); let c = 0;
  const cum = asc.map(h => [h.closedAt, start + (c += h.pnl || 0)]);
  const idx = f === "manual" ? 2 : f === "bot" ? 3 : 1;
  const eq = (E.equityLog || []).map(x => [x[0], x[idx]]).filter(x => x[1]);
  const t0 = Math.min(cum[0]?.[0] ?? Infinity, eq[0]?.[0] ?? Infinity);
  const series = [...(cum.length > 1 ? [{ data: [...cum, [Date.now(), cum.at(-1)[1]]], color: "var(--c2)", w: 2, name: "Kapanan" }] : []), ...(eq.length > 1 ? [{ data: [...eq, [Date.now(), eqLive]], color: "var(--c1)", w: 2, name: "Bakiye" }] : [])];
  if (series.length && isFinite(t0)) series.push({ data: [[t0, start], [Date.now(), start]], color: "var(--muted)", w: 1, dash: true });
  if (series.length) PA.lineChart($("#efeChart"), series, { fmt: v => "$" + (v / 1000).toFixed(1) + "k", label: "Efe Bulduk cüzdan", h: 240, endLabels: true });
  else $("#efeChart").innerHTML = '<div class="sub">Grafik için yeterli veri yok.</div>';
}
PA.renderEfe = render;
PA.views.wc = () => render();
/* Analist kartı ve ajanlar için kısa özet */
PA.efeSummary = () => { const E = M.efe_wallet; if (!E?.positions) return null;
  return E.positions.map(p => `${sym(p.instId)} ${p.side === "long" ? "long" : "short"} ${p.lever}x (${PA.big(p.notionalUsd)})`).join(", ") || "açık pozisyon yok"; };
document.addEventListener("click", e => { const b = e.target.closest("[data-efe]"); if (b) { PA.efeFilter = b.dataset.efe; render(); } });
setInterval(() => { if (PA.curTab?.() === "wc" && !document.hidden) render(true); }, 5000);
})();
