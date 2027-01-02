/* Quantico – duygu durumu, balina yönleri ve opsiyon akışları
   - Hyperliquid kazanan balinalar: günlük listeden en kârlı cüzdanların pozisyonları 3 dakikada bir canlı yenilenir
   - Deribit opsiyon akışı: son 24 saatin işlemleri (alıcı/satıcı yönü, büyük işlemler) ve açık pozisyon duvarları
   - Binance vadeli: tüm hesaplar ve en büyük trader'ların long/short oranı (erişilebiliyorsa)
   - Duygu skorları (0-100): kripto, memecoin, ABD, BIST, airdrop/perp */
"use strict";
(() => {
const { $, esc, M } = PA;
const F = PA.flows = { opt: {}, whales: null, whalesAt: null, binance: {}, binanceOk: null };
const hl = body => PA.getJSON("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const r1 = x => x == null || isNaN(x) ? null : Math.round(x * 10) / 10;

/* ---------- Deribit opsiyon akışı ---------- */
/* son 24 saatin işlemleri cihazda tutulur: ilk turda tamamı, sonraki turlarda yalnızca son alınandan sonrakiler
   (eskiden her 3 dk'da 24 saatin tamamı baştan iniyordu, ~700 KB). SOL/HYPE aynı USDC listesini paylaşır (tek istek). */
const TR = {}, TRP = {};
/* işlem listesi uygulama kapanınca da kalır (~400 KB her açılışta yeniden iniyordu); herkese açık borsa verisi, 24 saatten eskisi atılır */
const TRK = "pa-opsiyon", trUrl = s => new URL("__opsiyon/" + s, location.href).href, trYaz = {};
const trOku = async src => { try { const r = await (await caches.open(TRK)).match(trUrl(src)); const j = r && await r.json(); return j?.last && Array.isArray(j.list) ? j : null; } catch { return null; } };
const trSakla = async (src, S) => { if (Date.now() - (trYaz[src] || 0) < 15 * 60e3) return; trYaz[src] = Date.now(); try { await (await caches.open(TRK)).put(trUrl(src), new Response(JSON.stringify(S))); } catch { } };
const pullTrades = src => TRP[src] || (TRP[src] = (async () => {
  const end = Date.now(), cut = end - 24 * 3600e3, S = TR[src] = TR[src] || await trOku(src) || { last: 0, list: [] };
  const start = Math.max(cut, S.last + 1); let got = [], endTs = end;
  for (let page = 0; page < 4; page++) {
    const d = await PA.getJSON(`https://www.deribit.com/api/v2/public/get_last_trades_by_currency_and_time?currency=${src}&kind=option&start_timestamp=${start}&end_timestamp=${endTs}&count=1000&sorting=desc`);
    const t = d.result?.trades || []; got = got.concat(t);
    if (!d.result?.has_more || !t.length) break; endTs = t[t.length - 1].timestamp - 1;
  }
  const seen = new Set(S.list.map(x => x.trade_id));
  S.list = S.list.concat(got.filter(x => !seen.has(x.trade_id)).map(x => ({ trade_id: x.trade_id, timestamp: x.timestamp, instrument_name: x.instrument_name, amount: x.amount, index_price: x.index_price, price: x.price, direction: x.direction, iv: x.iv, block_trade_id: x.block_trade_id })))
    .filter(x => x.timestamp >= cut);
  if (got.length) S.last = Math.max(S.last, ...got.map(x => x.timestamp));
  trSakla(src, S); return S.list;
})().finally(() => { TRP[src] = null; }));
async function loadOptionFlow(cur) {
  const lin = PA.LINEAR_OPT.includes(cur); const all = await pullTrades(lin ? "USDC" : cur);
  const trades = lin ? all.filter(x => x.instrument_name.startsWith(cur + "_USDC-")) : all;
  const agg = { callBuy: 0, callSell: 0, putBuy: 0, putSell: 0, premCallBuy: 0, premPutBuy: 0, n: trades.length, block: 0 };
  const big = [];
  for (const t of trades) {
    const [, exp, kRaw, cp] = t.instrument_name.split("-"); const k = kRaw.replace("d", "."); const lin = t.instrument_name.includes("_USDC-");
    const ntl = t.amount * t.index_price; const prem = lin ? t.price * t.amount : t.price * t.index_price * t.amount;
    const key = (cp === "C" ? "call" : "put") + (t.direction === "buy" ? "Buy" : "Sell"); agg[key] += ntl;
    if (t.direction === "buy") agg[cp === "C" ? "premCallBuy" : "premPutBuy"] += prem;
    if (t.block_trade_id) agg.block += ntl;
    if (ntl >= ({ BTC: 1e6, ETH: 4e5, SOL: 1e5, HYPE: 1e5 }[cur] || 1e5)) big.push({ ts: t.timestamp, inst: t.instrument_name, exp, k: +k, cp, dir: t.direction, amt: t.amount, ntl, prem, iv: t.iv, block: !!t.block_trade_id });
  }
  big.sort((a, b) => b.ntl - a.ntl);
  F.opt[cur] = { at: Date.now(), agg, big: big.slice(0, 15) };
}
/* Açık pozisyon duvarları (tüm vadeler) */
function oiWalls(cur) {
  const o = PA.optionsFor(cur); if (!o?.expiries?.length || !o.expiries[0].rows?.length) return null;
  const by = {};
  for (const e of o.expiries) for (const r of e.rows || []) { const b = by[r.k] = by[r.k] || { k: r.k, c: 0, p: 0 }; b.c += r.C?.oi || 0; b.p += r.P?.oi || 0; }
  const arr = Object.values(by);
  return { calls: arr.slice().sort((a, b) => b.c - a.c).slice(0, 5), puts: arr.slice().sort((a, b) => b.p - a.p).slice(0, 5),
    totC: arr.reduce((s, x) => s + x.c, 0), totP: arr.reduce((s, x) => s + x.p, 0) };
}
PA.oiWalls = oiWalls;

/* ---------- Hyperliquid kazanan balinalar (canlı yenileme) ---------- */
async function refreshWhales() {
  const base = M.markets?.whales; if (!base?.traders?.length) return;
  const sel = base.traders.slice(0, 25);
  const res = await Promise.allSettled(sel.map(t => hl({ type: "clearinghouseState", user: t.addr })));
  const agg = {}; const traders = sel.map((t, i) => {
    const st = res[i].status === "fulfilled" ? res[i].value : null; if (!st) return t;
    const pos = (st.assetPositions || []).map(a => a.position).filter(p => +p.szi).map(p => ({ coin: p.coin, size: +p.szi, ntl: +p.positionValue, entry: +p.entryPx, upnl: +p.unrealizedPnl, lev: p.leverage?.value, liq: p.liquidationPx ? +p.liquidationPx : null }));
    return { ...t, positions: pos.sort((a, b) => b.ntl - a.ntl), exposure: pos.reduce((s, x) => s + x.ntl, 0), av: +st.marginSummary?.accountValue || t.av };
  });
  for (const t of traders) for (const p of t.positions || []) {
    const a = agg[p.coin] = agg[p.coin] || { coin: p.coin, longUsd: 0, shortUsd: 0, nLong: 0, nShort: 0, eL: 0, eS: 0 };
    if (p.size > 0) { a.longUsd += p.ntl; a.nLong++; a.eL += p.entry * p.ntl; } else { a.shortUsd += p.ntl; a.nShort++; a.eS += p.entry * p.ntl; }
  }
  F.whales = { traders, agg: Object.values(agg).map(a => ({ ...a, netUsd: a.longUsd - a.shortUsd, avgEntryLong: a.longUsd ? a.eL / a.longUsd : null, avgEntryShort: a.shortUsd ? a.eS / a.shortUsd : null }))
    .sort((a, b) => (b.longUsd + b.shortUsd) - (a.longUsd + a.shortUsd)), live: true };
  F.whalesAt = Date.now();
}
PA.whaleAgg = () => F.whales?.agg || M.markets?.whales?.agg || [];
PA.whalesLive = () => F.whales?.traders; PA.whalesAt = () => F.whalesAt;
PA.whaleNet = coin => { const a = PA.whaleAgg().find(x => x.coin === coin); if (!a) return null; const tot = a.longUsd + a.shortUsd; return tot ? { ...a, ratio: a.netUsd / tot } : null; };

/* ---------- Binance vadeli long/short (Türkiye'den erişilebilir; olmazsa gizlenir) ---------- */
async function loadBinance() {
  const syms = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "DOGEUSDT"];
  try {
    const res = await Promise.all(syms.map(async s => {
      const [g, t, f] = await Promise.all([
        PA.getJSON(`https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=${s}&period=1h&limit=24`),
        PA.getJSON(`https://fapi.binance.com/futures/data/topLongShortPositionRatio?symbol=${s}&period=1h&limit=24`),
        PA.getJSON(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${s}`)]);
      return [s, { global: +g.at(-1)?.longShortRatio, global24: +g[0]?.longShortRatio, top: +t.at(-1)?.longShortRatio, top24: +t[0]?.longShortRatio, topLong: +t.at(-1)?.longAccount, funding: +f.lastFundingRate }];
    }));
    F.binance = Object.fromEntries(res); F.binanceOk = true;
  } catch { F.binanceOk = false; }
}

/* ---------- Duygu skorları (0 = aşırı korku / ayı, 100 = aşırı açgözlülük / boğa) ---------- */
const clampS = x => Math.max(0, Math.min(100, x));
const socialScore = key => { const s = M.intel?.sentiment?.[key]; return s?.score == null ? null : clampS(50 + 50 * s.score); };
const hlFunding = sym => { const x = PA.live?.hl?.[sym]; return x?.funding == null ? null : x.funding * 24 * 365 * 100; }; // yıllık %
const fmtF = arr => { const v = arr.filter(x => x != null); return v.length ? PA.pct(PA.sma(v)) : null; };
const fundScore = arr => { const v = arr.filter(x => x != null); if (!v.length) return null; const a = PA.sma(v); return clampS(50 + (a - 11) * 1.2); }; // HL taban fonlaması ~%11/yıl (saatte %0,00125) = nötr
PA.sentiment = () => {
  const out = {};
  const comp = (label, val, score, note) => ({ label, val, score: score == null ? null : Math.round(score), note });
  // Kripto
  const fng = M.fng?.[0] ? +(M.fng[0].alt ?? M.fng[0].value) : null;
  const optB = PA.optionsFor("BTC"); const e30 = optB?.expiries?.find(e => e.T > 0.06) || optB?.expiries?.[0];
  const bn = F.binance?.BTCUSDT; const cg = M.markets?.cgSentiment;
  const flowB = F.opt.BTC?.agg; const cpRatio = flowB ? (flowB.callBuy + 1) / (flowB.putBuy + 1) : null;
  const wn = PA.whaleNet("BTC");
  const cmc = M.fngCmc?.v ?? null;
  out.kripto = [comp("Korku & Açgözlülük", fng == null && cmc == null ? null : [fng != null && fng + " alt.me", cmc != null && cmc + " CMC"].filter(Boolean).join(" · "),
      fng == null && cmc == null ? null : PA.sma([fng, cmc].filter(x => x != null)), cmc != null ? "alternative.me + CoinMarketCap (Binance'teki endeks CMC'nin)" : "alternative.me"),
    comp("Fonlama (BTC+ETH, yıllık)", fmtF([hlFunding("BTC"), hlFunding("ETH")]), fundScore([hlFunding("BTC"), hlFunding("ETH")]), "Hyperliquid"),
    comp("Opsiyon put eğimi", e30 ? r1(e30.skew90_110) + " puan" : null, e30 ? clampS(60 - e30.skew90_110 * 1.5) : null, "Deribit ~1 ay"),
    comp("Opsiyon alım akışı (call/put)", cpRatio ? r1(cpRatio) + "x" : null, cpRatio ? clampS(50 + Math.log(cpRatio) * 35) : null, "Deribit 24s"),
    comp("Binance long/short (tüm hesaplar)", bn?.global ? r1(bn.global) : null, bn?.global ? clampS(50 + (bn.global - 1) * 40) : null, "Binance"),
    comp("Kazanan balinalar BTC", wn ? `${wn.nLong}L / ${wn.nShort}S` : null, wn ? clampS(50 + wn.ratio * 50) : null, "Hyperliquid"),
    comp("CoinGecko oyları (BTC)", cg?.bitcoin?.up ? "%" + r1(cg.bitcoin.up) + " olumlu" : null, cg?.bitcoin?.up ?? null, "topluluk"),
    comp("Sosyal medya / haber tonu", M.intel?.sentiment?.kripto?.label || null, socialScore("kripto"), "Claude taraması")];
  // Memecoin
  const lv = PA.live?.crypto; const med = a => PA.median((a || []).map(c => c.c7d));
  const rel = lv?.memes?.length && lv?.majors?.length ? med(lv.memes) - med(lv.majors) : null;
  const memeF = ["DOGE", "PEPE", "WIF", "BONK", "FARTCOIN", "POPCAT", "SHIB"].map(hlFunding);
  out.memecoin = [comp("Memecoin 7g − majör 7g", rel != null ? PA.pct(rel) : null, rel != null ? clampS(50 + rel * 3) : null, "CoinGecko"),
    comp("Memecoin fonlaması (yıllık)", fmtF(memeF), fundScore(memeF), "Hyperliquid"),
    comp("CoinGecko oyları (DOGE/PEPE)", cg?.dogecoin?.up ? "%" + r1((cg.dogecoin.up + (cg.pepe?.up || cg.dogecoin.up)) / 2) : null, cg?.dogecoin?.up ? (cg.dogecoin.up + (cg.pepe?.up || cg.dogecoin.up)) / 2 : null, "topluluk"),
    comp("Sosyal medya / haber tonu", M.intel?.sentiment?.memecoin?.label || null, socialScore("memecoin"), "Claude taraması")];
  // ABD
  const us = M.markets?.stocks?.us || []; const vixL = PA.live?.us?.find(x => x.sym === "VIX")?.p; const vix = vixL || us.find(x => x.sym === "^VIX")?.last;
  const eq = us.filter(x => !x.sym.startsWith("^") && !/=F|NYB/.test(x.sym)); const br = eq.length ? eq.filter(x => x.m1 > 0).length / eq.length * 100 : null;
  const spx = us.find(x => x.sym === "^GSPC");
  out.abd = [comp("VIX", vix ? r1(vix) : null, vix ? clampS(100 - (vix - 10) * 3) : null, vixL ? "Hyperliquid canlı" : "Yahoo günlük"),
    comp("Genişlik (1 ayda yükselen hisse)", br != null ? "%" + r1(br) : null, br, "takip listesi"),
    comp("S&P 500 1 ay", spx ? PA.pct(spx.m1) : null, spx ? clampS(50 + spx.m1 * 5) : null, "Yahoo"),
    comp("Sosyal medya / haber tonu", M.intel?.sentiment?.abd?.label || null, socialScore("abd"), "Claude taraması")];
  // BIST
  const bist = (M.markets?.stocks?.bist || []).filter(x => x.sym.endsWith(".IS") && !x.sym.startsWith("XU") && !x.sym.startsWith("XB"));
  const bw = bist.length ? bist.filter(x => x.w1 > 0).length / bist.length * 100 : null; const xu = M.markets?.stocks?.bist?.find(x => x.sym === "XU100.IS");
  const tr = M.markets?.stocks?.bist?.find(x => x.sym === "USDTRY=X");
  out.bist = [comp("Genişlik (1 haftada yükselen)", bw != null ? "%" + r1(bw) : null, bw, "takip listesi"),
    comp("BIST 100 1 ay", xu ? PA.pct(xu.m1) : null, xu ? clampS(50 + xu.m1 * 4) : null, "Yahoo"),
    comp("USD/TRY 1 ay", tr ? PA.pct(tr.m1) : null, tr ? clampS(50 - tr.m1 * 8) : null, "TL değer kaybı = negatif"),
    comp("Sosyal medya / haber tonu", M.intel?.sentiment?.bist?.label || null, socialScore("bist"), "Claude taraması")];
  // Airdrop / Perp DEX
  const perps = (M.markets?.perps || []).filter(p => p.chg30d != null);
  out.airdrop = [comp("Perp DEX tokenları 30g (medyan)", perps.length ? PA.pct(PA.median(perps.map(p => p.chg30d))) : null, perps.length ? clampS(50 + PA.median(perps.map(p => p.chg30d)) * 1.2) : null, "CoinGecko"),
    comp("TGE sonrası 90g medyan", M.markets?.tgePerformance?.length ? PA.pct(PA.median(M.markets.tgePerformance.map(t => t.r90))) : null, M.markets?.tgePerformance?.length ? clampS(50 + PA.median(M.markets.tgePerformance.map(t => t.r90)) * 0.8) : null, "emsaller"),
    comp("Sosyal medya / haber tonu", M.intel?.sentiment?.airdrop?.label || null, socialScore("airdrop"), "Claude taraması")];
  const total = a => { const v = a.filter(c => c.score != null); return v.length ? Math.round(PA.sma(v.map(c => c.score))) : null; };
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { comps: v, score: total(v) }]));
};
/* bantlar alternative.me/CMC ile aynı: 0–24 aşırı korku, 25–46 korku, 47–54 nötr, 55–75 açgözlülük, 76–100 aşırı açgözlülük */
PA.sentLabel = s => s == null ? "—" : s < 25 ? "Aşırı korku" : s < 47 ? "Korku" : s < 55 ? "Nötr" : s < 76 ? "Açgözlülük" : "Aşırı açgözlülük";
PA.sentClass = s => s == null ? "" : s < 47 ? "bad" : s >= 55 ? "good" : "";

/* ---------- Görünüm: Duygu & balinalar sekmesi ---------- */
const SNAMES = { kripto: "Kripto", memecoin: "Memecoin", abd: "ABD hisseleri", bist: "BIST", airdrop: "Airdrop & Perp DEX" };
function renderDuygu() {
  const S = PA.sentiment();
  $("#dgCards").innerHTML = Object.entries(S).map(([k, v]) => `<div class="card">
    <div class="flex"><h3 style="margin:0">${SNAMES[k]}</h3><span class="pill ${PA.sentClass(v.score)}">${v.score ?? "—"} · ${PA.sentLabel(v.score)}</span></div>
    ${PA.meter(v.score == null ? null : v.score / 100)}
    <div class="scroll"><table class="compact">${v.comps.map(c => `<tr><td style="width:55%;min-width:120px;white-space:normal">${esc(c.label)}<div class="sub">${esc(c.note || "")}</div></td><td class="r" style="white-space:normal;font-size:12px">${c.val == null ? "—" : esc(String(c.val))}</td><td class="r" style="white-space:nowrap"><span class="pill ${PA.sentClass(c.score)}">${c.score ?? "—"}</span></td></tr>`).join("")}</table></div>
    ${M.intel?.sentiment?.[k]?.summary ? `<p class="sub">${esc(M.intel.sentiment[k].summary)}</p>` : ""}</div>`).join("");
  // Balinalar
  const W = F.whales || M.markets?.whales; const agg = PA.whaleAgg();
  $("#dgWhaleMeta").textContent = W ? `${W.live ? "Canlı" : "Günlük"} · ${M.markets?.whales?.criteria || ""} · ${PA.ago(F.whalesAt ? new Date(F.whalesAt).toISOString() : M.markets?.whales?.asOf)}` : "";
  $("#dgWhales").innerHTML = agg.length ? `<tr><th>Coin</th><th>Yön</th><th class="r">Long</th><th class="r">Short</th><th class="r">Net</th><th class="r">Ort. giriş (L / S)</th><th class="r">Fiyat</th></tr>` + agg.slice(0, 20).map(a => {
    const tot = a.longUsd + a.shortUsd; const lp = tot ? a.longUsd / tot * 100 : 50; const px = PA.live?.px?.[a.coin]?.p;
    return `<tr><td><span class="coin">${PA.hlIcon(a.coin, 18)}<b>${esc(a.coin)}</b></span><div class="sub">${a.nLong} long · ${a.nShort} short</div></td>
      <td style="min-width:110px"><div class="bar thin"><b style="width:${lp.toFixed(0)}%;background:var(--good)"></b><b style="width:${(100 - lp).toFixed(0)}%;background:var(--bad)"></b></div></td>
      <td class="r">${PA.big(a.longUsd)}</td><td class="r">${PA.big(a.shortUsd)}</td><td class="r ${PA.cls(a.netUsd)}"><b>${PA.big(a.netUsd)}</b></td>
      <td class="r">${a.avgEntryLong ? PA.num(a.avgEntryLong, 4) : "—"} / ${a.avgEntryShort ? PA.num(a.avgEntryShort, 4) : "—"}</td><td class="r">${px ? PA.num(px, 4) : "—"}</td></tr>`; }).join("")
    : '<tr><td class="sub">Balina verisi günlük güncellemede gelecek.</td></tr>';
  $("#dgTraders").innerHTML = (W?.traders || []).slice(0, 15).map(t => `<tr><td class="mono"><a href="https://app.hyperliquid.xyz/explorer/address/${esc(t.addr)}" target="_blank" rel="noopener">${esc(t.name || t.addr.slice(0, 6) + "…" + t.addr.slice(-4))}</a></td>
    <td class="r">${PA.big(t.av)}</td><td class="r pos">${PA.big(t.pnlMonth)}</td><td class="r">%${PA.num(t.roiMonth, 1)}</td><td class="r">${PA.big(t.pnlAll)}</td>
    <td>${(t.positions || []).slice(0, 4).map(p => `<span class="pill ${p.size > 0 ? "good" : "bad"}">${esc(p.coin)} ${p.size > 0 ? "L" : "S"} ${PA.big(p.ntl)}</span>`).join(" ") || '<span class="sub">pozisyon yok</span>'}</td></tr>`).join("");
}
function renderFuturesRatio(){
  // Binance
  $("#dgBinance").innerHTML = F.binanceOk ? `<tr><th>Parite</th><th class="r">Tüm hesaplar L/S</th><th class="r">Büyük trader'lar L/S</th><th class="r">Büyük trader long %</th><th class="r">Fonlama (8s)</th></tr>` + Object.entries(F.binance).map(([s, b]) =>
    `<tr><td><b>${s.replace("USDT", "")}</b></td><td class="r">${PA.num(b.global, 2)} <span class="sub">(24s önce ${PA.num(b.global24, 2)})</span></td><td class="r">${PA.num(b.top, 2)} <span class="sub">(${PA.num(b.top24, 2)})</span></td><td class="r">%${PA.num(b.topLong * 100, 1)}</td><td class="r ${PA.cls(b.funding)}">%${PA.num(b.funding * 100, 4)}</td></tr>`).join("")
    : `<tr><td class="sub">${F.binanceOk === false ? "Binance vadeli verisine bu ağdan erişilemedi." : "Yükleniyor…"}</td></tr>`;
}
function renderOptionDirection(){
  // Opsiyon akışı
  const cur = $("#dgOptCur").value; const fl = F.opt[cur]; const w = oiWalls(cur);
  const a = fl?.agg;
  $("#dgFlow").innerHTML = a ? `<div class="grid g4">
      <div class="stat"><div class="k">Call alımı (24s)</div><div class="v sm pos">${PA.big(a.callBuy)}</div><div class="d">prim ${PA.big(a.premCallBuy)}</div></div>
      <div class="stat"><div class="k">Put alımı (24s)</div><div class="v sm neg">${PA.big(a.putBuy)}</div><div class="d">prim ${PA.big(a.premPutBuy)}</div></div>
      <div class="stat"><div class="k">Call satışı / put satışı</div><div class="v sm">${PA.big(a.callSell)} / ${PA.big(a.putSell)}</div></div>
      <div class="stat"><div class="k">İşlem / blok</div><div class="v sm">${PA.num(a.n, 0)}</div><div class="d">blok işlem ${PA.big(a.block)}</div></div></div>
    <p class="sub">Yön, işlemi başlatan (taker) tarafa göre. Call alımı > put alımı ise opsiyon akışı yükseliş yönlü; put alımı baskınsa koruma talebi yüksek.</p>
    ${fl.big.length ? `<h3 class="mt">Büyük işlemler (≥ ${({ BTC: "1 Mn", ETH: "400 Bin" }[cur] || "100 Bin")} $)</h3><div class="scroll"><table><tr><th>Saat</th><th>Kontrat</th><th>Yön</th><th class="r">Nominal</th><th class="r">Prim</th><th class="r">IV</th></tr>${fl.big.map(b =>
      `<tr><td class="sub">${new Date(b.ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</td><td><b>${esc(b.inst)}</b>${b.block ? ' <span class="pill">blok</span>' : ""}</td><td><span class="pill ${(b.dir === "buy") === (b.cp === "C") ? "good" : "bad"}">${b.dir === "buy" ? "Alış" : "Satış"} ${b.cp === "C" ? "call" : "put"}</span></td><td class="r">${PA.big(b.ntl)}</td><td class="r">${PA.big(b.prem)}</td><td class="r">%${PA.num(b.iv, 0)}</td></tr>`).join("")}</table></div>` : ""}`
    : '<div class="sub">Opsiyon akışı yükleniyor…</div>';
  $("#dgWalls").innerHTML = w ? `<div class="grid g2"><div><h3>Call duvarları (en yüksek açık pozisyon)</h3><table>${w.calls.map(x => `<tr><td>${PA.usd(x.k)}</td><td class="r">${PA.num(x.c, 0)} ${cur}</td></tr>`).join("")}</table></div>
    <div><h3>Put duvarları</h3><table>${w.puts.map(x => `<tr><td>${PA.usd(x.k)}</td><td class="r">${PA.num(x.p, 0)} ${cur}</td></tr>`).join("")}</table></div></div>
    <p class="sub">Toplam açık pozisyon: call ${PA.num(w.totC, 0)} · put ${PA.num(w.totP, 0)} ${cur} (put/call ${PA.num(w.totP / w.totC, 2)}). Büyük açık pozisyon seviyeleri vade yaklaştıkça fiyat için mıknatıs ya da direnç olabilir.</p>` : '<div class="sub">Canlı opsiyon zinciri bekleniyor.</div>';
}
PA.views.duygu = () => { renderDuygu(); PA.renderStrategy?.("duygu"); };

PA.renderTabFlows = tab => {
  if (tab === "likid") renderFuturesRatio();
  if (tab === "opsiyon") renderOptionDirection();
};
/* ---------- Zamanlayıcılar ---------- */
async function cycle() {
  await Promise.allSettled([loadOptionFlow("BTC"), loadOptionFlow("ETH"), loadOptionFlow("SOL"), loadOptionFlow("HYPE"), refreshWhales(), loadBinance()]);
  if (PA.curTab?.() === "duygu") renderDuygu();
  else PA.renderTabFlows(PA.curTab?.());
}
PA.flowsStart = () => { cycle(); setInterval(() => { if (!document.hidden) cycle(); }, 3 * 60e3); };
$("#dgOptCur").onchange = renderOptionDirection;
})();
