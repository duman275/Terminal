/* Cybernetic – "Glassnode & CryptoQuant" sekmesi (#t-gn): Zincir üstü sekmesinde olmayan, bu iki sitede bulunan metrikler.
   Canlı (tarayıcıdan, yalnızca sekme açıkken): Coinbase primi (Coinbase BTC-USD ↔ Binance/OKX BTC-USDT, 5 sn), Kore primi (Upbit, 5 sn),
   vadeli açık pozisyon BTC cinsinden (Hyperliquid + OKX + Binance + Bybit, 20 sn), tahmini kaldıraç oranı (OI ÷ borsa rezervi),
   stabil para arz oranı (SSR), 1 haftalık gerçekleşen volatilite, canlı fiyata göre MVRV / STH-MVRV / LTH-MVRV ve maliyet tabanları, dip sinyalleri.
   Sunucudan (data/gncq.json, saatlik): OKX alıcı/satıcı hacmi ve long/short oranı, Coin Metrics borsa giriş/çıkış, BGeometrics maliyet tabanları
   (ücretsiz plan son 7 günü gecikmeli verir; tarihleri ekranda). Glassnode/CryptoQuant'ın kendi API'leri ücretli ve anahtarlı olduğu için kullanılmaz. */
"use strict";
(() => {
const { $, esc, M } = PA;
const G = PA.gn = { px: {}, hist: { cb: [], kr: [] }, oi: {}, at: {}, off: {}, dirty: true, last: 0, away: 0 };
const on = () => PA.curTab?.() === "gn" && !document.hidden;
const j = (u, o) => fetch(u, { ...(o || {}), signal: AbortSignal.timeout(9000) }).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
const hl = b => j("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
const u0 = v => PA.usd(v, 0), n = (v, d = 2) => v == null || !isFinite(v) ? "—" : PA.num(v, d);
const pp = (v, d = 2) => v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : "") + PA.num(v, d) + "%";
const tryOff = async (k, f, min = 600e3) => { if (G.off[k] && Date.now() - G.off[k] < min) return null; try { const r = await f(); delete G.off[k]; return r; } catch { G.off[k] = Date.now(); return null; } };

/* ---- veriler ---- */
/* aynı istek zinciri bitmeden yenisi başlamaz (yavaş ağda istekler üst üste binmesin) */
const busy = {}; const solo = async (k, f) => { if (busy[k]) return; busy[k] = 1; try { await f(); } catch { } finally { busy[k] = 0; } };
async function loadFile() { try { G.file = await PA.getJSON("data/gncq.json?t=" + Math.floor(Date.now() / 6e5)); } catch { }
  if (!M.deepOc) try { M.deepOc = await PA.getJSON("data/deep_onchain.json?t=" + Math.floor(Date.now() / 36e5)); } catch { }
  if (!M.chains) try { M.chains = await PA.getJSON("data/chains.json?t=" + Math.floor(Date.now() / 6e5)); } catch { }
  await bgFallback(); G.dirty = true; }

/* sunucu dosyasında maliyet tabanları yoksa / 36 saatten eskiyse: BGeometrics'ten doğrudan (CORS açık), yalnızca son değer, 12 saatte bir (cihaz başına günlük 15 istek sınırı) */
const BGK = { sthRp: ["sth-realized-price", "sthRealizedPrice"], lthRp: ["lth-realized-price", "lthRealizedPrice"], tmm: ["true-market-mean", "trueMarketMean"], bal: ["balanced-price", "balancedPrice"], cvdd: ["cvdd", "cvdd"], term: ["terminal-price", "terminalPrice"] };
async function bgFallback() {
  const b = G.file?.bg; if (b?.last?.lthRp && Date.now() - new Date(b.updated) < 36 * 3600e3) return;
  let c = null; try { c = JSON.parse(localStorage.getItem("pa-gn-bg") || "null"); } catch { }
  if (c && Date.now() - c.t < (c.fail ? 3600e3 : 12 * 3600e3)) { if (!c.fail) G.bgLocal = c; return; }
  const last = {}; for (const [k, [ep, f]] of Object.entries(BGK)) { try { const d = await j("https://bitcoin-data.com/v1/" + ep + "/last"); if (d?.[f] != null) last[k] = { v: +d[f], d: d.d }; } catch { break; } }
  if (!Object.keys(last).length) { try { localStorage.setItem("pa-gn-bg", JSON.stringify({ t: Date.now(), fail: 1, last: c?.last })); } catch { } if (c?.last) G.bgLocal = c; return; }
  if (Object.keys(last).length) { G.bgLocal = { t: Date.now(), last }; try { localStorage.setItem("pa-gn-bg", JSON.stringify(G.bgLocal)); } catch { } }
}
const bgLast = k => G.file?.bg?.last?.[k] || G.bgLocal?.last?.[k] || null;

const prices = () => solo("prices", _prices);
async function _prices() {
  const t = Date.now();
  const cb = tryOff("cb", () => j("https://api.exchange.coinbase.com/products/BTC-USD/ticker"), 60e3);
  const bn = tryOff("bn", () => j("https://api.binance.com/api/v3/ticker/bookTicker?symbol=BTCUSDT"));
  const ok = tryOff("okx", () => j("https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT"), 60e3);
  const up = tryOff("up", () => j("https://api.upbit.com/v1/ticker?markets=KRW-BTC,KRW-USDT"));
  const [a, b, c, d] = await Promise.all([cb, bn, ok, up]);
  if (a?.price) G.px.cb = +a.price;
  if (b?.bidPrice) G.px.bn = (+b.bidPrice + +b.askPrice) / 2;
  if (c?.data?.[0]) G.px.okx = +c.data[0].last;
  if (Array.isArray(d)) { const kb = d.find(x => x.market === "KRW-BTC"), ku = d.find(x => x.market === "KRW-USDT"); if (kb && ku) G.px.up = kb.trade_price / ku.trade_price; }
  G.px.ref = G.px.bn || G.px.okx; G.px.refN = G.px.bn ? "Binance" : "OKX";
  G.px.btc = G.px.cb || G.px.ref || G.px.btc;
  if (G.px.cb && G.px.ref) { G.cbp = (G.px.cb / G.px.ref - 1) * 100; G.hist.cb.push([t, G.cbp]); }
  if (G.px.up && G.px.ref) { G.krp = (G.px.up / G.px.ref - 1) * 100; G.hist.kr.push([t, G.krp]); }
  for (const k of ["cb", "kr"]) if (G.hist[k].length > 720) G.hist[k].splice(0, G.hist[k].length - 720);
  G.at.px = t; G.dirty = true;
}

const oi = () => solo("oi", _oi);
async function _oi() {
  const [h, o1, o2, b, y] = await Promise.all([
    tryOff("hlc", async () => { const [m, c] = await PA.hlCtx("", 15e3); const i = m.universe.findIndex(u => u.name === "BTC"); return { oi: +c[i].openInterest, f: +c[i].funding }; }, 60e3),
    tryOff("ok1", () => j("https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=BTC-USDT-SWAP"), 60e3),
    tryOff("ok2", () => j("https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=BTC-USD-SWAP"), 60e3),
    tryOff("bnf", () => j("https://fapi.binance.com/fapi/v1/openInterest?symbol=BTCUSDT")),
    tryOff("byb", () => j("https://api.bybit.com/v5/market/tickers?category=linear&symbol=BTCUSDT"))]);
  if (h) G.oi.Hyperliquid = h.oi;
  const okv = (+o1?.data?.[0]?.oiCcy || 0) + (+o2?.data?.[0]?.oiCcy || 0); if (okv) G.oi.OKX = okv;
  if (b?.openInterest) G.oi.Binance = +b.openInterest;
  const by = y?.result?.list?.[0]; if (by?.openInterest) G.oi.Bybit = +by.openInterest;
  G.at.oi = Date.now(); G.dirty = true;
}

const slow = () => solo("slow", _slow);
async function _slow() {
  const [c, s, f] = await Promise.all([
    tryOff("vol", () => hl({ type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: Date.now() - 8 * 864e5, endTime: Date.now() } }), 120e3),
    tryOff("stb", () => j("https://stablecoins.llama.fi/stablecoins?includePrices=false"), 120e3),
    tryOff("fng", () => j("https://api.alternative.me/fng/?limit=1"), 120e3)]);
  if (Array.isArray(c) && c.length > 24) { const cl = c.map(x => +x.c), r = []; for (let i = 1; i < cl.length; i++) r.push(Math.log(cl[i] / cl[i - 1]));
    const w = r.slice(-168), m = w.reduce((a, b) => a + b, 0) / w.length; G.vol1w = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / (w.length - 1) * 24 * 365) * 100;
    const d = r.slice(-24), md = d.reduce((a, b) => a + b, 0) / d.length; G.vol1d = Math.sqrt(d.reduce((a, b) => a + (b - md) ** 2, 0) / (d.length - 1) * 24 * 365) * 100; }
  if (s?.peggedAssets) { G.stable = s.peggedAssets.filter(a => a.pegType === "peggedUSD").reduce((a, x) => a + (+x.circulating?.peggedUSD || 0), 0);
    G.stable1d = s.peggedAssets.filter(a => a.pegType === "peggedUSD").reduce((a, x) => a + (+x.circulatingPrevDay?.peggedUSD || 0), 0); }
  if (f?.data?.[0]) G.fng = +(PA.M?.fng?.[0]?.value ?? f.data[0].value);   /* v915: her ekranda aynı ortalama endeks */
  await miners();
  G.at.slow = Date.now(); G.dirty = true;
}

/* madenciler (mempool.space, CORS açık): hash oranı, zorluk ayarı, 24 sa gelir ve ücret payı, hashprice */
async function miners() {
  const MP = "https://mempool.space/api/v1/";
  const [da, rw, hr, fe] = await Promise.all([tryOff("mda", () => j(MP + "difficulty-adjustment"), 120e3), tryOff("mrw", () => j(MP + "mining/reward-stats/144"), 120e3),
    tryOff("mhr", () => j(MP + "mining/hashrate/3m"), 120e3), tryOff("mfe", () => j(MP + "fees/recommended"), 120e3)]);
  if (da) G.diff = da; if (rw) G.rew = { tot: +rw.totalReward / 1e8, fee: +rw.totalFee / 1e8, tx: +rw.totalTx };
  if (hr?.hashrates?.length) G.hash = hr.hashrates.map(h => [h.timestamp * 1000, h.avgHashrate / 1e18]); if (fe) G.fee = fe;
}

/* ---- yardımcı hesaplar ---- */
const cmRows = () => G.file?.cm?.rows || [];
const lastCm = () => cmRows().filter(r => r[1] && r[2]).at(-1);
function realized() { const r = lastCm(); return r ? { v: r[1] / r[2], d: r[0] } : null; }
function exRes() { const r = cmRows().filter(r => r[5]).at(-1); return r ? { v: r[5], d: r[0] } : null; }
function wRsi() { const s = (M.chains?.assets?.BTC?.series || []).map(x => x[1]); if (s.length < 20) return null; if (G.px.btc) s.push(G.px.btc);
  let g = 0, l = 0; for (let i = 1; i <= 14; i++) { const d = s[i] - s[i - 1]; d > 0 ? g += d : l -= d; } g /= 14; l /= 14;
  for (let i = 15; i < s.length; i++) { const d = s[i] - s[i - 1]; g = (g * 13 + Math.max(d, 0)) / 14; l = (l * 13 + Math.max(-d, 0)) / 14; } return l ? 100 - 100 / (1 + g / l) : 100; }
/* 2 yılda 7 günlük gerçekleşen volatilitenin yüzdeliği (Coin Metrics günlük fiyat) */
function volPct(v) { const p = cmRows().map(r => r[1]).filter(Boolean); if (p.length < 60 || v == null) return null; const r = []; for (let i = 1; i < p.length; i++) r.push(Math.log(p[i] / p[i - 1]));
  const vs = []; for (let i = 7; i <= r.length; i++) { const w = r.slice(i - 7, i), m = w.reduce((a, b) => a + b, 0) / 7; vs.push(Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / 6 * 365) * 100); }
  return { pct: vs.filter(x => x <= v).length / vs.length * 100, max: Math.max(...vs) }; }

/* ---- çizim ---- */
const stat = (k, v, d, cls = "", tip = "") => `<div class="stat"${tip ? ` title="${esc(tip)}"` : ""}><div class="k">${k}</div><div class="v sm ${cls}">${v}</div><div class="d">${d}</div></div>`;
const zone = (v, a) => { for (const [lim, t, c] of a) if (v < lim) return `<span class="pill ${c}">${t}</span>`; return ""; };

function drawFresh() {
  const el = $("#gnFresh"); if (!el) return; const D = M.deepOc?.last || {}, F = G.file, C = M.chains;
  const age = d => { if (!d) return "—"; const h = (Date.now() - new Date(d)) / 36e5; return h < 1 ? "<1 sa" : h < 48 ? Math.round(h) + " sa" : Math.round(h / 24) + " gün"; };
  const bgD = bgLast("lthRp")?.d;
  const rows = [
    ["Fiyat, Coinbase/Kore primi", "Coinbase, Binance/OKX, Upbit", G.at.px ? "canlı · 5 sn" : "bekleniyor", "", "good"],
    ["Vadeli açık pozisyon (BTC)", "Hyperliquid, OKX, Binance, Bybit", G.at.oi ? "canlı · 20 sn" : "bekleniyor", "", "good"],
    ["Volatilite, SSR, Korku & Açgözlülük", "Hyperliquid mumları, DefiLlama, alternative.me", G.at.slow ? "canlı · 2 dk" : "bekleniyor", "", "good"],
    ["Alıcı/satıcı hacmi, long/short (OKX)", "data/gncq.json · saatlik", F?.okx?.BTC?.taker ? PA.fmtDate(F.okx.BTC.taker.at(-1)[0]) : "—", age(F?.okx?.BTC?.taker?.at(-1)?.[0]), "good"],
    ["Borsa giriş/çıkış, gerçekleşmiş fiyat", "Coin Metrics · günlük kapanış", lastCm()?.[0] || "—", age(lastCm()?.[0] && lastCm()[0] + "T23:59:59Z"), ""],
    ["Zincir üstü sekmesi (MVRV, Mayer, rezerv…)", "Coin Metrics · günlük", C?.assets?.BTC?.series?.at(-1)?.[0] || "—", age(C?.asOf), ""],
    ["STH/LTH maliyeti, gerçek piyasa ort.", "BGeometrics · ücretsiz plan", bgD || "—", age(bgD && bgD + "T23:59:59Z"), "warn"],
    ["SOPR, NUPL, MVRV-Z, Puell", "BGeometrics · ücretsiz plan", D.sopr?.d || "—", age(D.sopr?.d && D.sopr.d + "T23:59:59Z"), "warn"],
    ["Kârdaki arz %, NVT sinyali", "BGeometrics · ücretsiz plan", D.spPct?.d || "—", age(D.spPct?.d && D.spPct.d + "T23:59:59Z"), "bad"]];
  el.innerHTML = `<div class="scroll"><table><tr><th>Veri</th><th>Kaynak</th><th>Son değer</th><th class="r">Yaş</th></tr>
    ${rows.map(r => `<tr><td>${r[0]}</td><td class="sub">${r[1]}</td><td>${esc(r[2])}</td><td class="r"><span class="pill ${r[4]}">${r[3] || "canlı"}</span></td></tr>`).join("")}</table></div>
    <p class="sub">Glassnode raporu "8 Ara 09:00 UTC" verisiyle yazılmış. Buradaki canlı satırlar saniyeler içinde, Coin Metrics dünkü günlük kapanışla, BGeometrics'in ücretsiz planı ise <b>son 7 günü vermediği için</b> yaklaşık 1 hafta geriden gelir (birkaç gösterge daha da eski kalabiliyor). Maliyet tabanları yavaş değiştiği için oranlar canlı fiyatla yeniden hesaplanır.</p>`;
}

function drawLive() {
  const el = $("#gnLive"); if (!el) return; const p = G.px.btc;
  const sp = a => PA.spark(a.map(x => x[1]), 90, 22);
  const cbTxt = G.cbp == null ? "—" : pp(G.cbp, 3), krTxt = G.krp == null ? "—" : pp(G.krp, 2);
  const oiT = Object.values(G.oi).reduce((a, b) => a + b, 0), ex = exRes(), lev = ex && oiT ? oiT / ex.v : null;
  const mcap = p && lastCm()?.[6] ? p * lastCm()[6] : null, ssr = mcap && G.stable ? mcap / G.stable : null;
  const vp = volPct(G.vol1w);
  el.innerHTML = `<div class="grid g4">
    ${stat("BTC fiyatı (Coinbase)", p ? u0(p) : "—", G.px.ref ? `${G.px.refN} ${u0(G.px.ref)}` : "")}
    ${stat("Coinbase primi", cbTxt, `${G.cbp == null ? G.px.refN ? "Coinbase ↔ " + G.px.refN : "karşılaştırma borsası bekleniyor" : G.cbp > 0.02 ? "ABD alıcıları önde" : G.cbp < -0.02 ? "ABD tarafında satış baskısı" : "dengeli"} ${sp(G.hist.cb)}`, PA.cls(G.cbp), "CryptoQuant Coinbase Premium Index: (Coinbase BTC/USD − Binance BTC/USDT) ÷ Binance. Pozitif = ABD'li (kurumsal) alıcılar daha pahalıya alıyor; uzun süre negatif kalması ABD kaynaklı satış baskısı sayılır.")}
    ${stat("Kore primi", krTxt, `${G.krp == null ? "Upbit (cihazında açılır)" : G.krp > 3 ? "Kore'de aşırı ilgi" : G.krp < 0 ? "Kore'de ilgi zayıf" : "normal"} ${sp(G.hist.kr)}`, PA.cls(G.krp), "Upbit BTC/KRW ÷ Upbit USDT/KRW, OKX/Binance BTC/USDT ile kıyas. Yüksek (+%3 üstü) prim tarihsel olarak perakende coşkusu; negatif prim ilgisizlik.")}
    ${stat("Tahmini kaldıraç oranı", lev ? n(lev, 3) : "—", ex ? `OI ${n(oiT, 0)} BTC ÷ borsa rezervi ${PA.bigN(ex.v)} BTC` : "", "", "CryptoQuant Estimated Leverage Ratio: vadeli açık pozisyon ÷ borsalardaki BTC. Yükseldikçe piyasa daha kaldıraçlı, ani likidasyon riski artar. Burada 4 borsanın OI'si ve Coin Metrics borsa rezervi kullanılır (CryptoQuant'ın değerinden farklı ölçekte olabilir).")}
    </div>
    <div class="grid g4 mt">
    ${stat("Vadeli açık pozisyon (BTC)", oiT ? n(oiT, 0) + " BTC" : "—", Object.entries(G.oi).map(([k, v]) => `${k} ${PA.bigN(v)}`).join(" · ") || "yükleniyor", "", "Glassnode'un 'çöküşte kaldıraç temizlenmedi' grafiği OI'yi BTC cinsinden ölçer (fiyat düşüşü USD değerini kendiliğinden küçültür).")}
    ${stat("1 haftalık gerçekleşen volatilite", G.vol1w ? "%" + n(G.vol1w, 0) : "—", G.vol1w ? `yıllık · son 24 sa %${n(G.vol1d, 0)}${vp ? ` · 2 yılda %${n(vp.pct, 0)} yüzdelik` : ""}` : "", G.vol1w > 100 ? "neg" : "", "Glassnode 'one-week realized volatility': son 168 saatlik getirilerin yıllıklandırılmış standart sapması (Hyperliquid 1 sa mumları). %100 üstü panik dönemleri.")}
    ${stat("Stabil para arz oranı (SSR)", ssr ? n(ssr, 2) : "—", G.stable ? `BTC değeri ÷ stabil paralar ${PA.big(G.stable)} (${pp((G.stable / G.stable1d - 1) * 100, 2)} 24 sa)` : "", "", "CryptoQuant SSR: BTC piyasa değeri ÷ toplam USD stabil para arzı. Düşük SSR = kenardaki stabil paranın BTC'ye göre alım gücü yüksek (tarihsel olarak alım bölgeleri).")}
    ${stat("Korku & Açgözlülük", G.fng != null ? G.fng : "—", G.fng != null ? (G.fng < 25 ? "aşırı korku" : G.fng < 47 ? "korku" : G.fng < 55 ? "nötr" : "açgözlülük") : "", G.fng < 25 ? "neg" : "")}
    </div>`;
}

function drawCost() {
  const el = $("#gnCost"); if (!el) return; const p = G.px.btc || lastCm()?.[1]; const R = realized();
  const c = M.chains?.assets?.BTC || {};
  const L = [["Terminal fiyat", bgLast("term"), "Tarihsel döngü tepelerinin üst sınırı sayılan model (Glassnode/CryptoQuant).", "#dc2626"],
    ["Gerçek piyasa ortalaması", bgLast("tmm"), "Aktif yatırımcıların ortalama maliyeti (True Market Mean, Glassnode). Altı ayı piyasası.", "#f97316"],
    ["200 haftalık ort.", c.ma200w ? { v: c.ma200w, d: M.chains.asOf?.slice(0, 10) } : null, "Ayı piyasalarında taban olarak çalışmış uzun vadeli ortalama.", "#a855f7"],
    ["Gerçekleşmiş fiyat", R, "Tüm coinlerin son hareket ettikleri fiyatın ortalaması (Realized Price; Coin Metrics, günlük).", "#2563eb"],
    ["Kısa vadeli maliyet (STH)", bgLast("sthRp"), "155 günden yeni alanların ortalama maliyeti. Fiyat bunun altındaysa yeni alıcılar zararda.", "#0ea5e9"],
    ["Uzun vadeli maliyet (LTH)", bgLast("lthRp"), "155 günden uzun tutanların ortalama maliyeti. Glassnode raporu: fiyat bunun üzerinde oturuyor.", "#14b8a6"],
    ["Dengeli fiyat", bgLast("bal"), "Balanced Price: gerçekleşmiş fiyat − transfer edilmiş fiyat; geçmiş ayı diplerinde daha derin taban.", "#22c55e"],
    ["CVDD", bgLast("cvdd"), "Coin-gün yıkımı temelli taban modeli; tarihsel en derin dipler.", "#64748b"]].filter(x => x[1]?.v).sort((a, b) => b[1].v - a[1].v);
  const mv = (lbl, v, th, tip) => v == null ? "" : stat(lbl, n(v, 3), zone(v, th), "", tip);
  el.innerHTML = `<div class="grid g4">
      ${mv("MVRV (canlı)", R && p ? p / R.v : null, [[1, "Ortalama yatırımcı zararda", "good"], [2.4, "Normal", ""], [9, "Pahalı", "bad"]], "Fiyat ÷ gerçekleşmiş fiyat. 1'in altı bu döngüde ilk kez görüldü (Glassnode).")}
      ${mv("STH-MVRV (canlı)", bgLast("sthRp") && p ? p / bgLast("sthRp").v : null, [[0.85, "Yeni alıcılar derin zararda (dip bölgesi)", "good"], [1, "Yeni alıcılar zararda", "good"], [1.3, "Normal", ""], [9, "Kısa vadeli coşku", "bad"]], "Fiyat ÷ kısa vadeli maliyet. Glassnode dip sinyallerinden biri.")}
      ${mv("LTH-MVRV (canlı)", bgLast("lthRp") && p ? p / bgLast("lthRp").v : null, [[1, "Uzun vadeliler de zararda (nadir)", "good"], [2, "Düşük", ""], [99, "Yüksek", "warn"]], "Fiyat ÷ uzun vadeli maliyet.")}
      ${stat("Fiyat / 200 hafta ort.", c.ma200w && p ? n(p / c.ma200w, 3) : "—", c.ma200w && p < c.ma200w ? '<span class="pill good">200 haftalığın altında</span>' : "")}
    </div>
    <div class="mt">${L.map(([nm, x, ex, col]) => { const d = p ? (p / x.v - 1) * 100 : null; return `<div class="flex" style="gap:8px;padding:6px 0;border-bottom:1px solid var(--line)">
      <span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${col};margin-right:6px"></i><b>${nm}</b><div class="sub">${esc(ex)}</div></span>
      <span class="r" style="white-space:nowrap"><b class="mono">${u0(x.v)}</b><div class="sub"><span class="${PA.cls(d)}">fiyat ${pp(d, 1)}</span> · ${esc(x.d || "")}</div></span></div>`; }).join("")}</div>
    <div id="gnCostCh" class="mt"></div>
    <p class="sub">Maliyet tabanları BGeometrics'ten (Glassnode tanımlarıyla, ücretsiz plan ~7 gün gecikmeli; tarih satırda), gerçekleşmiş fiyat Coin Metrics'ten (dünkü kapanış). Uzaklıklar ve MVRV'ler <b>canlı fiyatla</b> hesaplanır.</p>`;
  const B = G.file?.bg?.series || {}, rows = cmRows().filter(r => r[1] && r[2]);
  if (rows.length) { const S = [{ name: "BTC", data: rows.map(r => [r[0], r[1]]).concat(p ? [[new Date().toISOString(), p]] : []), color: "var(--ink)", w: 1.6 },
      { name: "Gerçekleşmiş", data: rows.map(r => [r[0], r[1] / r[2]]), color: "#2563eb", w: 1.4 }];
    [["sthRp", "STH", "#0ea5e9"], ["lthRp", "LTH", "#14b8a6"], ["tmm", "Gerçek ort.", "#f97316"], ["bal", "Dengeli", "#22c55e"]].forEach(([k, nm, col]) => { if (B[k]?.length) S.push({ name: nm, data: B[k], color: col, w: 1.2 }); });
    PA.lineChart($("#gnCostCh"), S, { h: 260, log: true, fmt: v => "$" + PA.bigN(v), hfmt: v => u0(v), endLabels: true, hover: true }); }
}

function drawDeriv() {
  const el = $("#gnDeriv"); if (!el) return; const O = G.file?.okx?.BTC; if (!O?.taker) { el.innerHTML = '<p class="sub">Vadeli verisi yükleniyor…</p>'; return; }
  const tk = O.taker, s = (a, k) => a.reduce((x, r) => x + r[k], 0);
  const r1 = tk.at(-1)[2] / tk.at(-1)[1], last24 = tk.slice(-24), r24 = s(last24, 2) / s(last24, 1);
  const ls = O.ls?.at(-1)?.[1], ls24 = O.ls?.at(-25)?.[1];
  const oi = O.oi || [], px = Object.fromEntries(cmRows().map(r => [r[0], r[1]]));
  const oiBtc = oi.map(r => { const d = new Date(r[0]).toISOString().slice(0, 10); const pr = px[d] || G.px.btc; return pr ? [d, r[1] / pr] : null; }).filter(Boolean);
  const o7 = oiBtc.length > 8 ? (oiBtc.at(-1)[1] / oiBtc.at(-8)[1] - 1) * 100 : null;
  el.innerHTML = `<div class="grid g4">
    ${stat("Alıcı/satıcı oranı (taker) · 1 sa", n(r1, 3), r1 > 1.05 ? '<span class="pill good">piyasa alıcıları baskın</span>' : r1 < 0.95 ? '<span class="pill bad">piyasa satıcıları baskın</span>' : "dengeli", "", "CryptoQuant Taker Buy/Sell Ratio: vadeli işlemlerde piyasa emriyle alanların hacmi ÷ piyasa emriyle satanların. 1 üstü agresif alım. Kaynak OKX BTC vadeli (saatlik).")}
    ${stat("Alıcı/satıcı oranı · 24 sa", n(r24, 3), `alış ${PA.big(s(last24, 2))} · satış ${PA.big(s(last24, 1))}`)}
    ${stat("Long/short hesap oranı", n(ls, 2), ls24 ? `24 sa önce ${n(ls24, 2)}` : "", ls > 2 ? "neg" : "", "OKX'te long pozisyonlu hesap sayısı ÷ short. Çok yüksek oran (perakende long kalabalığı) aşağı yönlü likidasyon riskini artırır.")}
    ${stat("OKX OI (BTC) · 7 gün", o7 != null ? pp(o7, 1) : "—", oiBtc.length ? `${n(oiBtc.at(-1)[1], 0)} BTC` : "", o7 > 0 ? "neg" : "pos", "Glassnode: geçmiş çöküşlerde 4 günde OI (BTC) medyan −%16 temizlendi, bu kez +%9 arttı. Düşen OI tabanı doğrular.")}
    </div>
    <div class="grid g2 mt"><div><b class="sub">Saatlik alıcı/satıcı oranı · 72 sa</b><div id="gnTk"></div></div><div><b class="sub">OKX açık pozisyon (BTC) · 60 gün</b><div id="gnOi"></div></div></div>`;
  PA.lineChart($("#gnTk"), [{ name: "Oran", data: tk.map(r => [r[0], r[2] / r[1]]), color: "#6366f1", w: 1.4 }, { name: "1", data: [[tk[0][0], 1], [tk.at(-1)[0], 1]], color: "#94a3b8", w: 1, dash: true }], { h: 180, fmt: v => PA.num(v, 2), hover: true });
  if (oiBtc.length) PA.lineChart($("#gnOi"), [{ name: "OI", data: oiBtc, color: "#f59e0b", w: 1.5 }], { h: 180, fmt: v => PA.bigN(v), hover: true });
}

function drawFlow() {
  const el = $("#gnFlow"); if (!el) return; const R = cmRows().filter(r => r[3] != null); if (!R.length) { el.innerHTML = '<p class="sub">Yükleniyor…</p>'; return; }
  const nf = R.map(r => [r[0], r[3] - r[4]]); const sum = k => nf.slice(-k).reduce((a, r) => a + r[1], 0);
  const ex = R.filter(r => r[5]), e30 = ex.length > 31 ? ex.at(-1)[5] - ex.at(-31)[5] : null;
  const big = nf.slice(-30).reduce((a, r) => Math.abs(r[1]) > Math.abs(a[1]) ? r : a, nf.at(-1));
  el.innerHTML = `<div class="grid g4">
    ${stat("Net akış · son gün", (nf.at(-1)[1] > 0 ? "+" : "") + n(nf.at(-1)[1], 0) + " BTC", nf.at(-1)[0] + " · giriş " + PA.bigN(R.at(-1)[3]) + " / çıkış " + PA.bigN(R.at(-1)[4]), nf.at(-1)[1] > 0 ? "neg" : "pos")}
    ${stat("Net akış · 3 gün", (sum(3) > 0 ? "+" : "") + n(sum(3), 0) + " BTC", sum(3) > 0 ? "borsalara net giriş (satış hazırlığı)" : "borsalardan net çıkış", sum(3) > 0 ? "neg" : "pos", "Glassnode: 3–5 Ara'da borsalara +67 Bin BTC net giriş, Temmuz 2022'den beri en büyük.")}
    ${stat("Net akış · 7 gün", (sum(7) > 0 ? "+" : "") + n(sum(7), 0) + " BTC", "", sum(7) > 0 ? "neg" : "pos")}
    ${stat("Borsa rezervi · 30 gün", e30 != null ? (e30 > 0 ? "+" : "") + n(e30, 0) + " BTC" : "—", ex.length ? PA.bigN(ex.at(-1)[5]) + " BTC borsalarda" : "", e30 > 0 ? "neg" : "pos")}
    </div><div id="gnFlowCh" class="mt"></div>
    <p class="sub">Coin Metrics günlük borsa giriş/çıkışı (etiketli borsa adresleri; dünkü kapanış). 30 günün en büyük hareketi: ${big[0]} ${big[1] > 0 ? "+" : ""}${n(big[1], 0)} BTC. Canlı blok blok akış Borsa akışları sekmesinde.</p>`;
  PA.lineChart($("#gnFlowCh"), [{ name: "Net akış", data: nf.slice(-90), color: "#f97316", w: 1.4 }, { name: "0", data: [[nf.at(-90)?.[0] || nf[0][0], 0], [nf.at(-1)[0], 0]], color: "#94a3b8", w: 1, dash: true }], { h: 180, fmt: v => PA.bigN(v), hover: true });
}

function drawBottom() {
  const el = $("#gnBot"); if (!el) return; const D = M.deepOc?.last || {}, p = G.px.btc, c = M.chains?.assets?.BTC || {}, R = realized(), sth = bgLast("sthRp");
  const dd = c.ath && p ? (p / c.ath - 1) * 100 : c.dd, rsi = wRsi();
  const S = [["Fiyat / 200 hafta ort.", c.ma200w && p ? p / c.ma200w : null, v => v < 1, "< 1", v => n(v, 3)],
    ["Korku & Açgözlülük", G.fng, v => v < 25, "< 25", v => v],
    ["Kârdaki arz", D.spPct?.v, v => v < 55, "< %55", v => "%" + n(v, 1)],
    ["Haftalık RSI", rsi, v => v < 35, "< 35", v => n(v, 0)],
    ["STH-MVRV", sth && p ? p / sth.v : null, v => v < 0.85, "< 0,85", v => n(v, 3)],
    ["MVRV", R && p ? p / R.v : null, v => v < 0.9, "< 0,9", v => n(v, 3)],
    ["Puell çarpanı", D.puell?.v, v => v < 0.5, "< 0,5", v => n(v, 2)],
    ["LTH-SOPR", D.lthSopr?.v, v => v < 0.9, "< 0,9", v => n(v, 3)],
    ["Zirveden düşüş", dd, v => v < -70, "< −%70", v => pp(v, 1)]];
  const lit = S.filter(s => s[1] != null && s[2](s[1])).length, have = S.filter(s => s[1] != null).length;
  el.innerHTML = `<div class="flex"><b style="font-size:1.3em">${lit} / ${have}</b><span class="pill ${lit >= 7 ? "good" : lit >= 4 ? "warn" : ""}">${lit >= 7 ? "Geçmiş döngü diplerine benzer" : lit >= 4 ? "Dip sinyalleri yayılıyor, değerleme henüz tam dip değil" : "Dip sinyali az"}</span></div>
    <div class="scroll mt"><table><tr><th>Sinyal</th><th class="r">Şimdi</th><th class="r">Dip eşiği</th><th></th></tr>
    ${S.map(s => `<tr><td>${s[0]}</td><td class="r mono">${s[1] == null ? "—" : s[4](s[1])}</td><td class="r sub">${s[3]}</td><td>${s[1] == null ? "" : s[2](s[1]) ? '<span class="pill good">✓ yandı</span>' : '<span class="pill">✗</span>'}</td></tr>`).join("")}</table></div>
    <p class="sub">Glassnode'un 9 dip sinyaline benzer liste (raporunda 8 Ara'da 5/9; 2018 ve 2022 diplerinde 8–9). Eşikler geçmiş dip seviyelerine göre seçildi, Glassnode'un sıralama yöntemiyle birebir aynı değil. Fiyat, MVRV, STH-MVRV, haftalık RSI ve zirveden düşüş canlı fiyatla; kârdaki arz, Puell ve LTH-SOPR BGeometrics'in gecikmeli değeriyle.</p>`;
}

function drawMiner() {
  const el = $("#gnMin"); if (!el) return; if (!G.hash && !G.diff) { el.innerHTML = '<p class="sub">Madenci verisi yükleniyor…</p>'; return; }
  const H = G.hash || [], h3 = H.slice(-3).reduce((a, r) => a + r[1], 0) / Math.max(1, H.slice(-3).length), h30 = H.length > 33 ? H.slice(-33, -30).reduce((a, r) => a + r[1], 0) / 3 : null;
  const peak = H.length ? Math.max(...H.map(r => r[1])) : null, p = G.px.btc, R = G.rew, D = G.diff;
  const revUsd = R && p ? R.tot * p : null, hp = revUsd && h3 ? revUsd / (h3 * 1000) : null;   /* $ / PH/s / gün (EH/s × 1000 = PH/s) */
  el.innerHTML = `<div class="grid g4">
    ${stat("Hash oranı (3 gün ort.)", h3 ? n(h3, 0) + " EH/s" : "—", h30 ? `30 gün önce ${n(h30, 0)} · ${pp((h3 / h30 - 1) * 100, 1)} · zirveden ${pp((h3 / peak - 1) * 100, 1)}` : "", h30 && h3 < h30 ? "neg" : "", "Ağı koruyan toplam işlem gücü. Fiyat düşüp hash oranı da gerilerse madenciler kapanıyor (teslimiyet); toparlanması dip sonrası işaret sayılır.")}
    ${stat("Sonraki zorluk ayarı", D ? pp(D.difficultyChange, 2) : "—", D ? `%${n(D.progressPercent, 0)} tamam · ${D.remainingBlocks} blok · önceki ${pp(D.previousRetarget, 2)}` : "", D?.difficultyChange < 0 ? "neg" : "pos", "Bloklar 10 dakikadan yavaş geliyorsa zorluk düşer: madenciler ağdan çekiliyor demektir.")}
    ${stat("Madenci geliri · 24 sa", revUsd ? PA.big(revUsd) : "—", R ? `${n(R.tot, 1)} BTC · ücret payı %${n(R.fee / R.tot * 100, 2)}` : "", "", "Son 144 bloğun ödülü + işlem ücretleri. Ücret payının düşük olması zincir üstü talebin zayıf olduğunu gösterir.")}
    ${stat("Hashprice", hp ? "$" + n(hp, 1) : "—", "PH/s başına günlük gelir" + (G.fee ? ` · ücret ${G.fee.fastestFee} sat/vB` : ""), "", "Madencinin 1 PH/s gücünden günde kazandığı $. Düşük hashprice verimsiz madencileri satışa ya da kapanmaya zorlar.")}
    </div><div id="gnHash" class="mt"></div><p class="sub">Kaynak mempool.space (canlı, 2 dk'da bir). Glassnode/CryptoQuant'taki madenci rezervi ve madenci çıkışı ücretsiz kaynakta yok; Zincir üstü sekmesinde Puell çarpanı ve hash ribbons var.</p>`;
  if (H.length) PA.lineChart($("#gnHash"), [{ name: "Hash", data: H, color: "#eab308", w: 1.4 }], { h: 170, fmt: v => PA.num(v, 0) + " EH", hover: true });
}

function draw() { G.dirty = false; G.last = Date.now(); drawFresh(); drawLive(); drawBottom(); }
function drawAll() { draw(); drawCost(); drawDeriv(); drawFlow(); drawMiner(); G.costAt = Date.now(); }

PA.views = PA.views || {};
/* yeniden çizim (renderSoon, çeviri, saatlik yükleme) yeni istek başlatmaz; veriler zamanlayıcıda kendi aralığında yenilenir */
PA.views.gn = async () => { if (G.fileAt && Date.now() - G.fileAt < 600e3) { drawAll(); return; } G.fileAt = Date.now(); await loadFile(); drawAll();
  if (!G.at.px) prices().then(() => { draw(); drawCost(); }); if (!G.at.oi) oi(); if (!G.at.slow) slow().then(drawAll); };

setInterval(() => {
  if (!on()) { G.away = G.away || Date.now(); return; } G.away = 0; const t = Date.now();
  if (!G.at.px || t - G.at.px > 5e3) prices();
  if (!G.at.oi || t - G.at.oi > 20e3) oi();
  if (!G.at.slow || t - G.at.slow > 120e3) slow();
  if (!G.fileAt || t - G.fileAt > 600e3) { G.fileAt = t; loadFile().then(drawAll); }
  if (G.dirty && t - G.last > 1000) { draw(); if (t - (G.costAt || 0) > 30e3) { drawCost(); drawMiner(); G.costAt = t; } }
}, 1000);
})();
