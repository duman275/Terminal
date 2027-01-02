/* Quantico – likidasyon ısı haritası (BTC, ETH, SOL, HYPE; günlük/haftalık/aylık/yıllık)
   Coinglass'ın "model" ısı haritasıyla aynı mantık, ücretsiz ve tarayıcıda hesaplanır:
   OKX perpetual mumları + açık pozisyon (OI) geçmişi → her mumda OI artışı yeni pozisyon sayılır,
   giriş fiyatı mumun tipik fiyatı, kaldıraç dağılımı 5x–100x varsayılır, her kaldıraç için likidasyon fiyatı
   hesaplanır. Fiyat bir seviyeye değince o seviyedeki likidite "yanar" ve silinir; OI düşünce açık pozisyonlar
   orantılı azaltılır. Sonuç: hangi fiyatlarda bekleyen likidasyon kümeleri var (mıknatıs bölgeleri). */
"use strict";
(() => {
const { $, esc } = PA;
const ASSETS = { BTC: "BTC-USDT-SWAP", ETH: "ETH-USDT-SWAP", SOL: "SOL-USDT-SWAP", HYPE: "HYPE-USDT-SWAP" };
const VIEWS = { d: ["Günlük", "15m", 96, 15 * 60e3], w: ["Haftalık", "1H", 168, 3600e3], m: ["Aylık", "4H", 180, 4 * 3600e3], y: ["Yıllık", "1D", 365, 864e5] };
const LEV = [[5, 0.10], [10, 0.25], [20, 0.20], [25, 0.15], [50, 0.18], [100, 0.12]]; // kaldıraç, OI payı
const MM = 0.005; // bakım marjı
const S = PA.lq = PA.lq || { a: "BTC", v: "w", sc: "all", cache: {} };
const BASE = "https://www.okx.com/api/v5";
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function pages(url, n, key) { // OKX: yeni → eski, 100'lük sayfalar
  let out = [], after = "";
  while (out.length < n) {
    const d = await PA.getJSON(url + (after ? "&after=" + after : ""));
    const rows = d?.data || []; if (!rows.length) break;
    out = out.concat(rows); after = rows[rows.length - 1][0];
    if (rows.length < 100) break; await sleep(key === "oi" ? 450 : 120);
  }
  return out.slice(0, n).reverse();
}
const BN = { "15m": "15m", "1H": "1h", "4H": "4h", "1D": "1d" };
async function oiBinance(a, bar, from) { // Binance OI geçmişi: yalnızca son 30 gün; Türkiye'den erişilebilir, ABD'den değil
  const out = []; let end = Date.now();
  for (let k = 0; k < 6 && end > from; k++) {
    const d = await Promise.race([PA.getJSON(`https://fapi.binance.com/futures/data/openInterestHist?symbol=${a}USDT&period=${BN[bar]}&limit=500&endTime=${end}`), sleep(6000).then(() => null)]);
    if (!Array.isArray(d) || !d.length) break;
    out.unshift(...d.map(r => [r.timestamp, +r.sumOpenInterestValue])); end = d[0].timestamp - 1; if (d.length < 500) break;
  }
  return out.length ? new Map(out) : null;
}
async function oiServer(a, bar) { // GitHub'da günlük üretilen OKX OI geçmişi (4 saatlik ve günlük)
  try { S.srv = S.srv || await PA.getJSON("data/liqoi.json?t=" + Math.floor(Date.now() / 36e5)); } catch { S.srv = {}; }
  const r = S.srv?.[a]?.[bar]; return r?.length ? new Map(r) : null;
}
async function load(a, v) {
  const k = a + v; const c = S.cache[k]; if (c && Date.now() - c.at < 5 * 60e3) return c;
  const [, bar, n, ms] = VIEWS[v]; const need = Math.round(n * 1.6); const inst = ASSETS[a];
  const candles = await pages(`${BASE}/market/history-candles?instId=${inst}&bar=${bar}&limit=100`, need, "c");
  const rows = candles.map(r => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], vol: +r[7] })).filter(r => r.c > 0);
  let src = "", om = null;
  try { const cur = await PA.getJSON(`${BASE}/public/open-interest?instType=SWAP&instId=${inst}`); S.curOI = +cur.data[0].oiUsd; } catch { }
  if (v === "m" || v === "y") { om = await oiServer(a, bar); src = om ? "OKX açık pozisyon geçmişi" : ""; }
  if (!om) { try { om = await oiBinance(a, bar, rows[0]?.t || 0); src = om ? "Binance açık pozisyon geçmişi" : ""; } catch { om = null; } }
  let cov = 0;
  if (om) { let last = null; for (const r of rows) { const x = om.get(r.t); if (x != null) { r.oi = x; last = x; cov++; } else r.oi = last; } }
  const useOI = om && cov > rows.length * 0.5;
  if (!useOI) { src = "işlem hacmi yaklaşımı"; for (const r of rows) r.oi = null; }
  else if (src.startsWith("OKX") && S.curOI) { const lst = rows[rows.length - 1]; if (lst.oi == null || rows.filter(r => r.oi == null).length) for (const r of rows) if (r.oi == null) r.oi = S.curOI; }
  const res = { at: Date.now(), rows: useOI ? rows.filter(r => r.oi != null) : rows, n, src, useOI, curOI: S.curOI };
  S.cache[k] = res; return res;
}

function model(rows, n, useOI, curOI) {
  if (!useOI) { // OI geçmişi yoksa: hacmin bir kısmı yeni pozisyon, mevcutlar sabit oranla kapanır; toplam ≈ güncel OI
    const vbar = rows.reduce((s, r) => s + r.vol, 0) / rows.length || 1; const target = curOI || vbar * 20;
    const alpha = 0.25, delta = Math.min(0.5, alpha * vbar / target);
    rows.forEach(r => { r.add = r.vol * alpha; r.decay = 1 - delta; });
  }
  const start = Math.max(1, rows.length - n); const view = rows.slice(start);
  let lo = Math.min(...view.map(r => r.l)), hi = Math.max(...view.map(r => r.h));
  const pad = (Math.log(hi) - Math.log(lo)) * 0.35 + 0.04; const L0 = Math.log(lo) - pad, L1 = Math.log(hi) + pad;
  const B = 110; const bin = p => Math.floor((Math.log(p) - L0) / (L1 - L0) * B);
  const pOf = i => Math.exp(L0 + (i + 0.5) / B * (L1 - L0));
  let longs = new Float64Array(B), shorts = new Float64Array(B);
  const grid = []; const burned = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i], d = useOI ? r.oi - rows[i - 1].oi : r.add;
    // bu mumda fiyatın dokunduğu seviyelerdeki likidite yanar
    let bl = 0, bs = 0; const bL = bin(r.l), bH = bin(r.h);
    for (let j = 0; j < B; j++) {
      if (j >= bL && longs[j]) { bl += longs[j]; longs[j] = 0; }
      if (j <= bH && shorts[j]) { bs += shorts[j]; shorts[j] = 0; }
    }
    if (d > 0) {
      const e = (r.h + r.l + r.c) / 3; const up = r.c >= r.o;
      const lw = up ? 0.55 : 0.45; // yükselen mumda yeni pozisyonların biraz daha çoğu long
      for (const [lev, w] of LEV) {
        const lp = e * (1 - 1 / lev + MM), sp = e * (1 + 1 / lev - MM);
        const jl = bin(lp), js = bin(sp);
        if (jl >= 0 && jl < B) longs[jl] += d * w * lw;
        if (js >= 0 && js < B) shorts[js] += d * w * (1 - lw);
      }
    }
    if (!useOI) { for (let j = 0; j < B; j++) { longs[j] *= r.decay; shorts[j] *= r.decay; } }
    else if (d < 0) {
      const tot = longs.reduce((a, b) => a + b, 0) + shorts.reduce((a, b) => a + b, 0);
      const f = tot > 0 ? Math.max(0, 1 + d / Math.max(r.oi, tot)) : 1;
      for (let j = 0; j < B; j++) { longs[j] *= f; shorts[j] *= f; }
    }
    if (i >= start) { const col = new Float64Array(B); for (let j = 0; j < B; j++) col[j] = longs[j] + shorts[j]; grid.push(col); burned.push([bl, bs]); }
  }
  return { view, grid, B, pOf, bin, longs, shorts, burned, L0, L1 };
}

function draw(cv, m, a) {
  const dpr = window.devicePixelRatio || 1; const W = cv.clientWidth || 340, H = 340;
  const g = cv.getContext("2d"); if (cv.width === ((W * dpr) | 0) && cv.height === ((H * dpr) | 0) && typeof g.reset === "function") g.reset(); else { cv.width = W * dpr; cv.height = H * dpr; }   /* v521: boyut aynıysa yeniden ayrılmaz */
  if (cv.style.height !== H + "px") cv.style.height = H + "px"; g.scale(dpr, dpr);
  const P = { l: 4, r: 62, t: 6, b: 20 }; const pw = W - P.l - P.r, ph = H - P.t - P.b;
  g.fillStyle = "#0b0820"; g.fillRect(0, 0, W, H);
  let mx = 0; for (const c of m.grid) for (const v of c) if (v > mx) mx = v;
  const cw = pw / m.grid.length, rh = ph / m.B;
  const col = x => { // koyu mor → mavi → yeşil → sarı (viridis benzeri)
    const s = [[11, 8, 32], [59, 28, 140], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
    const t = Math.min(1, Math.max(0, x)) * (s.length - 1), i = Math.min(s.length - 2, Math.floor(t)), f = t - i;
    return `rgb(${s[i].map((v, k) => Math.round(v + (s[i + 1][k] - v) * f)).join(",")})`;
  };
  m.grid.forEach((c, i) => { for (let j = 0; j < m.B; j++) if (c[j] > 0) {
    g.fillStyle = col(Math.pow(c[j] / mx, 0.45)); g.fillRect(P.l + i * cw, P.t + ph - (j + 1) * rh, cw + 0.6, rh + 0.6); } });
  const y = p => P.t + ph - (Math.log(p) - m.L0) / (m.L1 - m.L0) * ph;
  // fiyat çizgisi
  g.strokeStyle = "#fff"; g.lineWidth = 1.3; g.beginPath();
  m.view.forEach((r, i) => { const x = P.l + (i + 0.5) * cw; i ? g.lineTo(x, y(r.c)) : g.moveTo(x, y(r.c)); }); g.stroke();
  // eksen etiketleri
  g.fillStyle = "#cbd5e1"; g.font = "10px system-ui"; g.textAlign = "left";
  for (let k = 0; k <= 6; k++) { const p = Math.exp(m.L0 + (m.L1 - m.L0) * k / 6); g.fillText(PA.usd(p), W - P.r + 4, y(p) + 3); }
  const last = m.view[m.view.length - 1]; g.fillStyle = "#fff"; g.fillRect(W - P.r, y(last.c) - 7, P.r, 14);
  g.fillStyle = "#000"; g.font = "bold 10px system-ui"; g.fillText(PA.usd(last.c), W - P.r + 3, y(last.c) + 3);
  g.fillStyle = "#94a3b8"; g.font = "10px system-ui"; g.textAlign = "center";
  const v = S.v; const fmt = t => { const d = new Date(t); return v === "d" ? d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("tr-TR", v === "y" ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" }); };
  for (let k = 0; k < 5; k++) { const i = Math.round(k / 4 * (m.view.length - 1)); g.fillText(fmt(m.view[i].t), Math.min(W - P.r - 20, Math.max(22, P.l + (i + 0.5) * cw)), H - 5); }
}

async function agg() { if (!S.agg) { try { S.agg = await PA.getJSON("data/liqagg.json?t=" + Math.floor(Date.now() / 36e5)); } catch { S.agg = {}; } } return S.agg; }
async function hlOI(a) { // Hyperliquid canlı OI (en büyük DEX; CORS açık)
  try { const [meta, ctx] = await PA.postJSON ? await PA.postJSON("https://api.hyperliquid.xyz/info", { type: "metaAndAssetCtxs" }) :
      await (await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "metaAndAssetCtxs" }) })).json();
    const i = meta.universe.findIndex(u => u.name === a); return i < 0 ? null : +ctx[i].openInterest * +ctx[i].markPx; } catch { return null; }
}
function scopeOI(A, sc) {
  if (!A) return null; if (sc === "all") return A.total; if (sc === "cex") return A.cex; if (sc === "dex") return A.dex; if (sc === "okx") return A.okx;
  return A.venues.find(v => v.ex === sc)?.oi ?? null;
}
const scopeName = sc => ({ all: "Tüm piyasa (CEX + DEX)", cex: "Tüm CEX'ler", dex: "Tüm DEX'ler", okx: "Yalnızca OKX" })[sc] || sc;
function scale(m, k) { m.grid.forEach(c => { for (let j = 0; j < c.length; j++) c[j] *= k; }); for (let j = 0; j < m.B; j++) { m.longs[j] *= k; m.shorts[j] *= k; } m.burned.forEach(b => { b[0] *= k; b[1] *= k; }); }
function venues(A, a, px, liveHL) {
  if (!A?.venues?.length) return '<p class="sub">Borsa dağılımı verisi henüz yok (günlük güncellemeyle gelir).</p>';
  const rows = A.venues.map(v => ({ ...v, oi: liveHL && v.ex.startsWith("Hyperliquid") ? liveHL : v.oi }));
  const tot = rows.reduce((s, v) => s + v.oi, 0) || 1;
  return `<div class="grid g4 mt">
      <div class="stat"><div class="k">Toplam OI (${rows.length} borsa)</div><div class="v sm">${PA.big(A.total)}</div><div class="d">perpetual, ${esc(a)}</div></div>
      <div class="stat"><div class="k">CEX</div><div class="v sm">${PA.big(A.cex)}</div><div class="d">%${(A.cex / A.total * 100).toFixed(0)}</div></div>
      <div class="stat"><div class="k">DEX</div><div class="v sm">${PA.big(A.dex)}</div><div class="d">%${(A.dex / A.total * 100).toFixed(0)}</div></div>
      <div class="stat"><div class="k">OKX payı</div><div class="v sm">%${(A.okx / A.total * 100).toFixed(1)}</div><div class="d">harita bu oranla büyütülür</div></div></div>
    <div class="scroll mt" style="max-height:420px;overflow-y:auto"><table class="compact"><tr><th>Borsa</th><th>Tür</th><th class="r">Açık pozisyon</th><th class="r">Pay</th><th class="r">24s hacim</th><th class="r">Fonlama</th><th></th></tr>
    ${rows.map(v => `<tr class="${S.sc === v.ex ? "on" : ""}"><td><b>${esc(v.ex)}</b></td><td><span class="pill ${v.dex ? "good" : ""}">${v.dex ? "DEX" : "CEX"}</span></td><td class="r">${PA.big(v.oi)}</td>
      <td class="r">%${(v.oi / tot * 100).toFixed(1)}</td><td class="r">${PA.big(v.vol)}</td><td class="r ${PA.cls(v.fund)}">${v.fund == null ? "—" : (v.fund * 100).toFixed(4) + "%"}</td>
      <td><button class="btn sm" data-lqs="${esc(v.ex)}">harita</button></td></tr>`).join("")}</table></div>
    <p class="sub">Kaynak: CoinGecko türev piyasaları (günlük güncellenir; ${esc(PA.ago(S.agg.updated))}). Hyperliquid OI'si canlıdır. "harita" düğmesi ısı haritasını o borsanın OI'sine ölçekler.</p>`;
}

function clusters(m, px) {
  const pts = []; for (let j = 0; j < m.B; j++) { const v = m.longs[j] + m.shorts[j]; if (v > 0) pts.push({ p: m.pOf(j), v, long: m.longs[j], short: m.shorts[j] }); }
  const above = pts.filter(x => x.p > px).sort((a, b) => b.v - a.v).slice(0, 4).sort((a, b) => a.p - b.p);
  const below = pts.filter(x => x.p < px).sort((a, b) => b.v - a.v).slice(0, 4).sort((a, b) => b.p - a.p);
  const sum = (arr, lo, hi) => arr.filter(x => x.p >= lo && x.p <= hi).reduce((s, x) => s + x.v, 0);
  return { above, below, up5: sum(pts, px, px * 1.05), dn5: sum(pts, px * 0.95, px), up10: sum(pts, px, px * 1.1), dn10: sum(pts, px * 0.9, px) };
}

function profile(m, px) { // sağdaki birikmiş likidite profili (ince çubuklar)
  const mx = Math.max(...Array.from({ length: m.B }, (_, j) => m.longs[j] + m.shorts[j])) || 1;
  const rows = []; for (let j = m.B - 1; j >= 0; j--) { const v = m.longs[j] + m.shorts[j]; if (v / mx < 0.08) continue; const p = m.pOf(j);
    rows.push(`<div style="display:flex;align-items:center;gap:6px;font-size:11px"><span style="width:64px;text-align:right" class="${p > px ? "neg" : "pos"}">${PA.usd(p)}</span><span style="height:8px;width:${Math.max(2, v / mx * 100)}%;background:${p > px ? "#ef4444" : "#16a34a"};border-radius:2px"></span><span class="sub">${PA.big(v)}</span></div>`); }
  return rows.join("");
}

async function render() {
  const el = $("#lqBox"); if (!el) return;
  const [vn] = VIEWS[S.v];
  el.innerHTML = `<div class="flex" style="flex-wrap:wrap;gap:6px"><div class="seg seg-sm">${Object.keys(ASSETS).map(a => `<button data-lqa="${a}" class="${S.a === a ? "on" : ""}">${a}</button>`).join("")}</div>
    <div class="seg seg-sm">${Object.entries(VIEWS).map(([k, x]) => `<button data-lqv="${k}" class="${S.v === k ? "on" : ""}">${x[0]}</button>`).join("")}</div>
    <div class="seg seg-sm">${["all", "cex", "dex", "okx"].map(k => `<button data-lqs="${k}" class="${S.sc === k ? "on" : ""}">${{ all: "Tüm piyasa", cex: "CEX", dex: "DEX", okx: "OKX" }[k]}</button>`).join("")}${["all", "cex", "dex", "okx"].includes(S.sc) ? "" : `<button class="on">${esc(S.sc)}</button>`}</div></div>
    <div id="lqOut" class="mt"><div class="sub">${esc(S.a)} ${vn.toLowerCase()} likidasyon haritası hesaplanıyor (OKX mum + açık pozisyon geçmişi)…</div></div>`;
  const tok = S.a + S.v; S.tok = tok;
  let d; try { d = await load(S.a, S.v); } catch (e) { d = null; }
  if (S.tok !== tok) return;
  const out = $("#lqOut"); if (!out) return;
  if (!d || d.rows.length < 20) { out.innerHTML = `<div class="sub">OKX verisine ulaşılamadı. OKX bağlantın engelliyse VPN olmadan bu harita açılmayabilir; birkaç dakika sonra tekrar dene.</div>`; return; }
  const [AG, liveHL] = await Promise.all([agg(), hlOI(S.a)]); if (S.tok !== tok) return;
  const A = AG?.assets?.[S.a]; if (A && liveHL) { const old = A.venues.find(v => v.ex.startsWith("Hyperliquid")); if (old) { const dlt = liveHL - old.oi; old.oi = liveHL; A.total += dlt; A.dex += dlt; } }
  const so = scopeOI(A, S.sc), okxNow = d.curOI || A?.okx; const k = so && A?.okx ? so / A.okx : 1; // OKX modelini seçilen kapsama büyüt
  const m = model(d.rows, d.n, d.useOI, d.curOI); if (k !== 1) scale(m, k); const px = m.view[m.view.length - 1].c; const c = clusters(m, px);
  const row = x => `<tr><td><b>${PA.usd(x.p)}</b></td><td class="r ${PA.cls(x.p - px)}">${PA.pct((x.p / px - 1) * 100, 1)}</td><td class="r">${PA.big(x.v)}</td><td class="sub">${x.long > x.short ? "long likidasyonu" : "short likidasyonu"}</td></tr>`;
  const bias = c.up10 > c.dn10 * 1.25 ? "yukarıda daha çok short likiditesi var; fiyat bu bölgeleri süpürmek için yukarı çekilebilir (short squeeze riski)" :
    c.dn10 > c.up10 * 1.25 ? "aşağıda daha çok long likiditesi var; fiyat bu bölgeleri süpürmek için aşağı sarkabilir (long tasfiyesi riski)" : "likidite iki yönde dengeli";
  const bl = m.burned.reduce((s, x) => s + x[0], 0), bs = m.burned.reduce((s, x) => s + x[1], 0);
  out.innerHTML = `<canvas id="lqCv" style="width:100%;display:block;border-radius:8px"></canvas>
    <div class="sub" style="display:flex;justify-content:space-between;margin-top:4px"><span>az likidite</span><span style="flex:1;margin:0 8px;height:8px;align-self:center;border-radius:4px;background:linear-gradient(90deg,#0b0820,#3b1c8c,#21918c,#5ec962,#fde725)"></span><span>çok likidite</span></div>
    <div class="grid g4 mt">
      <div class="stat"><div class="k">Fiyat</div><div class="v sm">${PA.usd(px)}</div><div class="d">${esc(scopeName(S.sc))}${so ? " · OI " + PA.big(so) : d.curOI ? " · OKX OI " + PA.big(d.curOI) : ""}</div></div>
      <div class="stat"><div class="k">Yukarı %5 / %10</div><div class="v sm neg">${PA.big(c.up5)} / ${PA.big(c.up10)}</div><div class="d">bekleyen short likidasyonu</div></div>
      <div class="stat"><div class="k">Aşağı %5 / %10</div><div class="v sm pos">${PA.big(c.dn5)} / ${PA.big(c.dn10)}</div><div class="d">bekleyen long likidasyonu</div></div>
      <div class="stat"><div class="k">Dönemde süpürülen</div><div class="v sm">${PA.big(bl + bs)}</div><div class="d">long ${PA.big(bl)} · short ${PA.big(bs)} (model)</div></div>
    </div>
    <p class="mt"><b>Yorum:</b> ${bias}.</p>
    <div class="grid g2 mt">
      <div><h3>Yukarıdaki kümeler (short)</h3><table class="compact"><tr><th>Fiyat</th><th class="r">Uzaklık</th><th class="r">Tahmini</th><th></th></tr>${c.above.map(row).join("") || '<tr><td colspan="4" class="sub">yok</td></tr>'}</table></div>
      <div><h3>Aşağıdaki kümeler (long)</h3><table class="compact"><tr><th>Fiyat</th><th class="r">Uzaklık</th><th class="r">Tahmini</th><th></th></tr>${c.below.map(row).join("") || '<tr><td colspan="4" class="sub">yok</td></tr>'}</table></div>
    </div>
    <h3 class="mt">Borsalara göre açık pozisyon (CEX ve DEX)</h3>${venues(A, S.a, px, liveHL)}
    <h3 class="mt">Canlı likidasyonlar</h3><div id="lqLive"></div>
    <details class="mt"><summary>Birikmiş likidite profili (fiyata göre)</summary><div class="mt">${profile(m, px)}</div></details>
    <p class="sub mt"><b>Nasıl okunur:</b> Sarı/yeşil şeritler çok sayıda kaldıraçlı pozisyonun likide olacağı fiyatlardır; fiyat genellikle bu "mıknatıs" bölgelere çekilir, süpürdükten sonra şerit kaybolur. Fiyatın üstündeki şeritler short'ların, altındakiler long'ların likidasyon seviyeleridir.
    <b>Yöntem:</b> OKX perpetual (USDT) mumları + ${esc(d.src)}${d.useOI ? "; OI artışı yeni pozisyon" : " (OI geçmişi bu görünümde alınamadı: hacmin bir kısmı yeni pozisyon sayılıp toplam güncel OI'ye ölçeklendi)"}, kaldıraç dağılımı 5x–100x varsayımı (Coinglass "model" ısı haritasıyla aynı mantık). Fiyat geçmişi ve OI değişimi OKX'ten; tutarlar seçilen kapsamın (${esc(scopeName(S.sc))}) OI'sine oranla büyütülür (×${k.toFixed(1)}). Borsalar arasında kaldıraç ve pozisyon dağılımının benzer olduğu varsayılır; model tahminidir, gerçek emir defteri değildir. Görünüm: ${esc(vn)} (${esc(VIEWS[S.v][1])} mumlar).</p>`;
  draw($("#lqCv"), m, S.a); live.start(); live.render();
}
document.addEventListener("click", e => {
  const a = e.target.closest("[data-lqa]"); if (a) { S.a = a.dataset.lqa; render(); return; }
  const v = e.target.closest("[data-lqv]"); if (v) { S.v = v.dataset.lqv; render(); return; }
  const c = e.target.closest("[data-lqs]"); if (c) { S.sc = c.dataset.lqs; render(); $("#lqBox")?.scrollIntoView({ behavior: "smooth" }); }
});
let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if ($("#lqCv")) render(); }, 400); });
/* Canlı likidasyon akışı: OKX, Binance, Bybit WebSocket (ücretsiz, anahtarsız) */
const live = PA.lqLive = PA.lqLive || { ev: [], ws: {}, st: {}, ct: {} };
/* v915: sekmeden çıkınca 60 sn sonra bağlantılar kapanır, geri gelince hemen açılır (eskiden hiç kapanmıyordu) */
const gorunur = () => { const el = $("#lqLive"); return !!el && !document.hidden && !el.closest("section[id^=t-]")?.hidden; };
let gizT = 0; setInterval(() => { if (gorunur()) { gizT = 0; if (!Object.values(live.ws).some(w => w && w.readyState <= 1) && live.kapali) { live.kapali = 0; live.start(); } return; }
  const A = Object.entries(live.ws).filter(([, w]) => w && w.readyState <= 1); if (!A.length) return; if (!gizT) { gizT = Date.now(); return; } if (Date.now() - gizT < 60e3) return;
  gizT = 0; live.kapali = 1; clearInterval(live.ka); clearInterval(live.kb); for (const [k, w] of A) { live.ws[k] = null; try { w.close(); } catch { } } }, 2000);
live.add = (ex, a, side, usd, px, t) => { if (!(usd > 0)) return; live.ev.unshift({ ex, a, side, usd, px, t: t || Date.now() }); if (live.ev.length > 400) live.ev.length = 400; clearTimeout(live.rt); live.rt = setTimeout(live.render, 400); };
live.start = () => {
  const SYM = Object.keys(ASSETS);
  const open = (name, url, onopen, onmsg) => { const w = live.ws[name]; if (w && w.readyState <= 1) return;
    try { const ws = live.ws[name] = new WebSocket(url); live.st[name] = "bağlanıyor";
      ws.onopen = () => { live.st[name] = "bağlı"; onopen && onopen(ws); live.render(); };
      ws.onmessage = e => { try { onmsg((x => x && x.stream && x.data !== undefined ? x.data : x)(JSON.parse(e.data)), ws); } catch { } };
      ws.onerror = () => { live.st[name] = "engelli/erişilemedi"; live.render(); };
      ws.onclose = () => { if (live.st[name] === "bağlı") live.st[name] = "koptu"; setTimeout(() => { if (live.ws[name] === ws && gorunur()) open(name, url, onopen, onmsg); }, 15000); };
    } catch { live.st[name] = "açılamadı"; } };
  if (!live.ct.loaded) { live.ct.loaded = 1; Promise.all(SYM.map(a => PA.getJSON(`${BASE}/public/instruments?instType=SWAP&instId=${ASSETS[a]}`).then(d => live.ct[a] = +d.data[0].ctVal).catch(() => { }))); }
  open("OKX", "wss://ws.okx.com:8443/ws/v5/public", ws => { ws.send(JSON.stringify({ op: "subscribe", args: [{ channel: "liquidation-orders", instType: "SWAP" }] })); live.ka = setInterval(() => ws.readyState === 1 && ws.send("ping"), 25000); },
    m => (m.data || []).forEach(x => { const a = SYM.find(s => x.instId === ASSETS[s]); if (!a) return;
      (x.details || []).forEach(d => live.add("OKX", a, d.posSide === "long" || (d.posSide === "net" && d.side === "sell") ? "long" : "short", +d.sz * (live.ct[a] || 0) * +d.bkPx, +d.bkPx, +d.ts)); }));
  open("Binance", "wss://fstream.binance.com/market/stream?streams=!forceOrder@arr", null, m => { const o = m.o; if (!o) return; const a = SYM.find(s => o.s === s + "USDT"); if (!a) return;
    live.add("Binance", a, o.S === "SELL" ? "long" : "short", +o.q * +(o.ap || o.p), +(o.ap || o.p), +o.T); });
  open("Bybit", "wss://stream.bybit.com/v5/public/linear", ws => { ws.send(JSON.stringify({ op: "subscribe", args: SYM.map(s => "allLiquidation." + s + "USDT") })); live.kb = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ op: "ping" })), 20000); },
    m => (m.data || []).forEach(x => { const a = SYM.find(s => x.s === s + "USDT"); if (!a) return; live.add("Bybit", a, x.S === "Buy" ? "long" : "short", +x.v * +x.p, +x.p, +x.T); }));
};
live.render = () => { const el = $("#lqLive"); if (!el) return; const now = Date.now();
  const ev = live.ev.filter(x => x.a === S.a); const win = ev.filter(x => now - x.t < 60 * 60e3);
  const L = win.filter(x => x.side === "long").reduce((s, x) => s + x.usd, 0), Sh = win.filter(x => x.side === "short").reduce((s, x) => s + x.usd, 0);
  el.innerHTML = `<div class="sub">${Object.entries(live.st).map(([k, v]) => `${esc(k)}: <b class="${v === "bağlı" ? "pos" : "neg"}">${esc(v)}</b>`).join(" · ")} · sayfa açıldığından beri, ${esc(S.a)}</div>
    <div class="grid g4 mt"><div class="stat"><div class="k">Long likidasyonu (1 sa)</div><div class="v sm neg">${PA.big(L)}</div></div><div class="stat"><div class="k">Short likidasyonu (1 sa)</div><div class="v sm pos">${PA.big(Sh)}</div></div>
    <div class="stat"><div class="k">En büyük</div><div class="v sm">${win.length ? PA.big(Math.max(...win.map(x => x.usd))) : "—"}</div></div><div class="stat"><div class="k">Olay</div><div class="v sm">${win.length}</div></div></div>
    <div class="mt" style="max-height:260px;overflow-y:auto"><table class="compact"><tr><th>Saat</th><th>Borsa</th><th>Taraf</th><th class="r">Fiyat</th><th class="r">Tutar</th></tr>
    ${ev.slice(0, 60).map(x => `<tr><td>${new Date(x.t).toLocaleTimeString("tr-TR")}</td><td>${esc(x.ex)}</td><td class="${x.side === "long" ? "neg" : "pos"}">${x.side === "long" ? "long likide" : "short likide"}</td><td class="r">${PA.usd(x.px)}</td><td class="r"><b>${PA.big(x.usd)}</b></td></tr>`).join("") || '<tr><td colspan="5" class="sub">Henüz likidasyon olmadı; bağlantılar açık, olay geldikçe burada görünür.</td></tr>'}</table></div>
    <p class="sub">Binance ve Bybit akışları ABD'den engelli olabilir ama Türkiye'den çalışır. Binance her sembol için saniyede en fazla bir (en büyük) likidasyonu yayınlar.</p>`; };
PA.renderLiqMap = render;
PA.views.likid = () => { if (!$("#lqOut canvas") || Date.now() - (S.drawn || 0) > 5 * 60e3) { S.drawn = Date.now(); render(); } else live.render(); };
setInterval(() => { if (!document.hidden && $("#lqLive") && !$("#t-likid")?.hidden) live.render(); }, 15000);
})();
