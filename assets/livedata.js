/* Quantico – günlük/saatlik veri dosyalarını canlı fiyatla güncel tutar (sunucu beklemeden, tarayıcıda)
   - Zincir üstü: MVRV, fiyat/gerçekleşmiş, Mayer, 200 haftalık orana, zirveden düşüş canlı BTC/ETH fiyatıyla yeniden hesaplanır
     (gerçekleşmiş fiyat, 200 günlük/200 haftalık ortalama günlük değişir; fiyat değiştikçe oran değişir).
   - Hisseler: ABD hisseleri ve endeksler Hyperliquid trade[XYZ]/Entropi kontratlarından (7/24), BIST İş Yatırım'dan (bistlive.js).
   - Perp DEX: token fiyatı, piyasa değeri ve FDV Canlı Akış'taki canlı fiyatla ölçeklenir (FDV/ücret oranları da).
   Değerlerin ilk (dosyadaki) hali saklanır; her seferinde ondan hesaplanır, birikme olmaz. Uygulandığı alanlara `live: true` yazılır. */
"use strict";
(() => {
const M = PA.M;
const fresh = x => x?.p && Date.now() - (x.at || 0) < 120e3;
const liveCrypto = s => { const x = PA.live?.px?.[s]; if (fresh(x)) return x.p;
  for (const list of [...Object.values(PA.live?.crypto || {}), ...Object.values(PA.live?.cat || {}).map(c => c?.rows || [])]) { const c = (list || []).find(r => r?.sym === s); if (c?.price) return c.price; }
  return null; };
const US = { "^GSPC": "SP500", "GC=F": "GOLD", "CL=F": "CL" };   /* ^IXIC (Nasdaq Composite) Hyperliquid XYZ100 (Nasdaq-100) ile aynı endeks değil: eşlenmez */
const usLive = sym => { const s = US[sym] || sym; const r = (PA.live?.us || []).filter(x => x.sym === s && x.p).sort((a, b) => (b.vol || 0) - (a.vol || 0))[0]; return r || null; };
let seen = null;
function apply() {
  const mk = M.markets; if (!mk) return;
  if (seen !== mk) {   /* yeni dosya yüklendi: ilk değerleri sakla */
    seen = mk; const oc = mk.onchain || {};
    mk._base = { oc: { price: oc.price, mvrv: oc.mvrv, eth: oc.eth ? { price: oc.eth.price, mvrv: oc.eth.mvrv } : null },
      us: Object.fromEntries((mk.stocks?.us || []).map(s => [s.sym, { last: s.last, d1: s.d1 }])),
      perps: Object.fromEntries((mk.perps || []).map(p => [p.symbol, { price: p.price, mcap: p.mcap, fdv: p.fdv, fdvVol: p.fdvVol, fdvOi: p.fdvOi, fdvFees: p.fdvFees }])) };
  }
  const B = mk._base; const oc = mk.onchain;
  /* zincir üstü */
  const btc = PA.spotOf?.("BTC");
  if (oc && btc && B.oc.price) { const r = btc / B.oc.price; oc.price = btc; oc.live = true;
    if (B.oc.mvrv != null) oc.mvrv = B.oc.mvrv * r;
    if (oc.realizedPrice) oc.priceToRealized = btc / oc.realizedPrice;
    if (oc.sma200d) oc.mayer = btc / oc.sma200d; if (oc.sma200w) oc.priceTo200w = btc / oc.sma200w;
    if (oc.ath) oc.drawdownFromAth = (btc / oc.ath - 1) * 100; }
  const eth = PA.spotOf?.("ETH");
  if (oc?.eth && eth && B.oc.eth?.price) { oc.eth.price = eth; if (B.oc.eth.mvrv != null) oc.eth.mvrv = B.oc.eth.mvrv * eth / B.oc.eth.price; oc.eth.live = true; }
  /* ABD hisseleri ve endeksler (BIST bistlive.js tarafından işlenir) */
  for (const s of mk.stocks?.us || []) { const r = usLive(s.sym); if (r) { s.last = r.p; if (r.c24 != null) s.d1 = r.c24; s.live = true; } }
  /* perp DEX tokenları */
  for (const p of mk.perps || []) { const b = B.perps[p.symbol]; const lp = liveCrypto(p.symbol); if (!b?.price || !lp) continue; const r = lp / b.price;
    p.price = lp; p.live = true; for (const k of ["mcap", "fdv", "fdvVol", "fdvOi", "fdvFees"]) if (b[k] != null) p[k] = b[k] * r; }
}
PA.applyLive = apply;
/* açık sekme 30 sn'de bir canlı değerlerle yeniden çizilir (yazarken ve gizliyken değil) */
const LIVE_TABS = new Set(["panel", "zincir", "hisse", "perp", "duygu", "oneri", "airdrop"]);
setInterval(() => { if (document.hidden) return; apply(); const t = PA.curTab?.(); if (LIVE_TABS.has(t) && !PA.editing?.()) PA.render?.(); }, 30e3);
/* veri dosyaları (saatlik/günlük görevler) 10 dk'da bir yeniden okunur */
setInterval(async () => { if (document.hidden) return; try { await PA.loadDaily?.(); apply(); PA.render?.(); } catch { } }, 10 * 60e3);
setTimeout(apply, 4000);
})();
