/* Quantico – agg işlem akışı (Canlı sekmesi)
   Birden çok borsanın anlık işlemleri tek akışta: Binance vadeli + spot, Bybit vadeli + spot, OKX vadeli + spot,
   Coinbase spot, Hyperliquid perp. Aynı borsa/yön/100 ms içindeki parçalı işlemler birleştirilir (aggr.trade tarzı).
   Büyük işlemler renk yoğunluğuyla, likidasyonlar sarı satırla gösterilir. Üstte 5 saniyelik fiyat grafiği ve alış-satış deltası. */
"use strict";
(() => {
const { $, esc } = PA;
const A = PA.agg = PA.agg || { a: "BTC", ws: {}, st: {}, rows: [], B: {}, pend: {}, ct: {}, on: false, tf: "5m" };
const TF = { "5s": [5e3, "5 sn"], "1m": [60e3, "1 dk"], "5m": [300e3, "5 dk"], "15m": [900e3, "15 dk"], "1h": [3600e3, "1 saat"] };
const HLI = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "1h" };
const barsOf = tf => A.B[tf] = A.B[tf] || [];
async function seed(tf) { // geçmiş mumlar: Binance vadeli (alış/satış hacmiyle) → yoksa Hyperliquid (yalnız fiyat)
  if (tf === "5s" || A.seeded?.[A.a + tf]) return; A.seeded = A.seeded || {}; A.seeded[A.a + tf] = 1; const a = A.a; let rows = null, src = "";
  try { const d = await Promise.race([PA.getJSON(`https://fapi.binance.com/fapi/v1/klines?symbol=${a}USDT&interval=${tf}&limit=120`), new Promise(r => setTimeout(() => r(null), 6000))]);
    if (Array.isArray(d) && d.length) { rows = d.map(k => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], buy: +k[10], sell: +k[7] - +k[10] })); src = "Binance"; } } catch { }
  if (!rows) try { const now = Date.now(); const r = await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "candleSnapshot", req: { coin: a, interval: HLI[tf], startTime: now - 120 * TF[tf][0], endTime: now } }) }).then(x => x.json());
    if (Array.isArray(r) && r.length) { rows = r.map(k => ({ t: k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c, buy: 0, sell: 0, nod: 1 })); src = "Hyperliquid"; } } catch { }
  if (!rows || A.a !== a) return;
  const live = barsOf(tf); const m = new Map(rows.map(r => [r.t, r]));
  for (const b of live) { const r = m.get(b.t); if (r) { r.h = Math.max(r.h, b.h); r.l = Math.min(r.l, b.l); r.c = b.c; if (r.nod) { r.buy = b.buy; r.sell = b.sell; } } else m.set(b.t, b); }
  A.B[tf] = [...m.values()].sort((x, y) => x.t - y.t).slice(-240); A.src = A.src || {}; A.src[tf] = src; A.dirty = true;
}
const MIN = { BTC: 25e3, ETH: 25e3, SOL: 10e3, HYPE: 5e3 };
const BIG = { BTC: 1e6, ETH: 500e3, SOL: 200e3, HYPE: 100e3 };
A.min = A.min || { ...MIN };
const EX = new Proxy({ "Binance F": "BN", "Binance": "BN", "Bybit F": "BY", "Bybit": "BY", "OKX F": "OK", "OKX": "OK", "Coinbase": "CB", "Hyperliquid": "HL" }, { get: (t, k) => t[k] ? [t[k], PA.exColor(k)] : undefined });
const OKX = { BTC: "BTC-USDT", ETH: "ETH-USDT", SOL: "SOL-USDT", HYPE: "HYPE-USDT" };

function push(ex, side, px, qty, t, liq) {
  const usd = px * qty; if (!(usd > 0)) return;
  A.last = px; const now = Date.now();
  // 5 sn mum + delta
  for (const [tf, [ms]] of Object.entries(TF)) { const arr = barsOf(tf); const b0 = Math.floor(now / ms) * ms; let b = arr[arr.length - 1];
    if (!b || b.t !== b0) { b = { t: b0, o: b && tf !== "5s" ? b.c : px, h: px, l: px, c: px, buy: 0, sell: 0 }; arr.push(b); if (arr.length > 240) arr.shift(); }
    b.h = Math.max(b.h, px); b.l = Math.min(b.l, px); b.c = px; b[side] += usd; }
  if (liq) { add({ ex, side, px, usd, t: now, liq: true }); return; }
  const k = ex + side; const p = A.pend[k];
  if (p && now - p.t0 < 100) { p.usd += usd; p.pxq += px * usd; return; }
  if (p) flush(k);
  A.pend[k] = { ex, side, usd, pxq: px * usd, t0: now };
  setTimeout(() => flush(k), 120);
}
function flush(k) { const p = A.pend[k]; if (!p) return; delete A.pend[k]; if (p.usd >= A.min[A.a]) add({ ex: p.ex, side: p.side, px: p.pxq / p.usd, usd: p.usd, t: p.t0 }); }
function add(r) { A.rows.unshift(r); if (A.rows.length > 120) A.rows.length = 120; A.dirty = true; }

function open(name, url, sub, onmsg) {
  const w = A.ws[name]; if (w && w.readyState <= 1) return;
  try {
    const ws = A.ws[name] = new WebSocket(url); A.st[name] = "…";
    ws.onopen = () => { A.st[name] = "ok"; ws.ok = true; sub && sub(ws); };
    ws.onmessage = e => { try { onmsg((x => x && x.stream && x.data !== undefined ? x.data : x)(JSON.parse(e.data))); } catch { } };
    ws.onerror = () => { A.st[name] = "engelli"; };
    ws.onclose = () => { if (A.ws[name] === ws) { if (A.st[name] === "ok") A.st[name] = "koptu"; const bo = A.bo || (A.bo = {}); bo[name] = ws.ok ? 0 : Math.min(120e3, (bo[name] || 4000) * 2); setTimeout(() => { if (A.on && A.ws[name] === ws) open(name, url, sub, onmsg); }, bo[name] || 8000); } };
  } catch { A.st[name] = "engelli"; }
}
function stop() { for (const [k, w] of Object.entries(A.ws)) { A.ws[k] = null; try { w && w.close(); } catch { } } clearInterval(A.ping); A.on = false; }
async function start() {
  if (A.on) return; A.on = true; const a = A.a, s = a.toLowerCase();
  if (!A.ct[a]) try { const d = await PA.getJSON(`https://www.okx.com/api/v5/public/instruments?instType=SWAP&instId=${OKX[a]}-SWAP`); A.ct[a] = +d.data[0].ctVal; } catch { A.ct[a] = 0; }
  if (A.a !== a) return;
  open("Binance F", `wss://fstream.binance.com/market/stream?streams=${s}usdt@aggTrade`, null, m => push("Binance F", m.m ? "sell" : "buy", +m.p, +m.q, m.T));
  if (a !== "HYPE") open("Binance", `wss://stream.binance.com:9443/ws/${s}usdt@aggTrade`, null, m => push("Binance", m.m ? "sell" : "buy", +m.p, +m.q, m.T));
  open("Binance liq", `wss://fstream.binance.com/market/stream?streams=${s}usdt@forceOrder`, null, m => { const o = m.o; if (o) push("Binance F", o.S === "SELL" ? "sell" : "buy", +(o.ap || o.p), +o.q, o.T, true); });
  open("Bybit F", "wss://stream.bybit.com/v5/public/linear", ws => ws.send(JSON.stringify({ op: "subscribe", args: [`publicTrade.${a}USDT`, `allLiquidation.${a}USDT`] })),
    m => { if (m.topic?.startsWith("publicTrade")) (m.data || []).forEach(x => push("Bybit F", x.S === "Buy" ? "buy" : "sell", +x.p, +x.v, x.T));
      else if (m.topic?.startsWith("allLiquidation")) (m.data || []).forEach(x => push("Bybit F", x.S === "Buy" ? "sell" : "buy", +x.p, +x.v, x.T, true)); });
  open("Bybit", "wss://stream.bybit.com/v5/public/spot", ws => ws.send(JSON.stringify({ op: "subscribe", args: [`publicTrade.${a}USDT`] })),
    m => (m.data || []).forEach(x => push("Bybit", x.S === "Buy" ? "buy" : "sell", +x.p, +x.v, x.T)));
  open("OKX", "wss://ws.okx.com:8443/ws/v5/public", ws => ws.send(JSON.stringify({ op: "subscribe", args: [{ channel: "trades", instId: OKX[a] + "-SWAP" }, { channel: "trades", instId: OKX[a] }, { channel: "liquidation-orders", instType: "SWAP" }] })),
    m => { const ch = m.arg?.channel;
      if (ch === "trades") (m.data || []).forEach(x => { const sw = x.instId.endsWith("SWAP"); push(sw ? "OKX F" : "OKX", x.side, +x.px, +x.sz * (sw ? A.ct[a] || 0 : 1), +x.ts); });
      else if (ch === "liquidation-orders") (m.data || []).forEach(x => { if (x.instId !== OKX[a] + "-SWAP") return; (x.details || []).forEach(d => push("OKX F", d.side, +d.bkPx, +d.sz * (A.ct[a] || 0), +d.ts, true)); }); });
  if (a !== "HYPE") open("Coinbase", "wss://ws-feed.exchange.coinbase.com", ws => ws.send(JSON.stringify({ type: "subscribe", product_ids: [a + "-USD"], channels: ["matches"] })),
    m => { if (m.type === "match" || m.type === "last_match") push("Coinbase", m.side === "sell" ? "buy" : "sell", +m.price, +m.size, Date.parse(m.time)); });
  open("Hyperliquid", "wss://api.hyperliquid.xyz/ws", ws => ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "trades", coin: a } })),
    m => { if (m.channel === "trades") (m.data || []).forEach(x => push("Hyperliquid", x.side === "B" ? "buy" : "sell", +x.px, +x.sz, x.time)); });
  clearInterval(A.ping); A.ping = setInterval(() => { const o = A.ws.OKX; if (o?.readyState === 1) o.send("ping"); for (const k of ["Bybit F", "Bybit"]) { const w = A.ws[k]; if (w?.readyState === 1) w.send(JSON.stringify({ op: "ping" })); } }, 20000);
}

function chart() { // ortak çizici (indikatörler dahil); 5 sn mumlar canlı akıştan, 1 dk+ geçmişle tohumlanır
  const cv = $("#agCv"); if (!cv || !PA.drawCandles) return; const bars = barsOf(A.tf).slice(-240).map(b => ({ ...b, v: (b.buy || 0) + (b.sell || 0) })); if (bars.length < 2) return;
  PA.drawCandles(cv, bars, { digits: bars[bars.length - 1].c < 10 ? 4 : 2, res: A.tf === "1h" ? "4h" : A.tf, show: 120, h: 200 });
}
function draw() {
  const el = $("#agTape"); if (!el || !A.dirty && el.childElementCount) { chart(); return; } A.dirty = false;
  const big = BIG[A.a]; const now = Date.now();
  el.innerHTML = A.rows.slice(0, 40).map(r => { const k = Math.min(1, Math.log10(r.usd / A.min[A.a]) / Math.log10(big / A.min[A.a] * 2));
    const bg = r.liq ? "#facc15" : r.side === "buy" ? `rgba(34,197,94,${0.18 + k * 0.7})` : `rgba(239,68,68,${0.18 + k * 0.7})`;
    const [ab, col] = EX[r.ex] || ["?", "#999"]; const fut = / F$/.test(r.ex) || r.ex === "Hyperliquid";
    const ag = Math.round((now - r.t) / 1000);
    return `<div style="display:grid;grid-template-columns:30px 1fr 1fr 34px;align-items:center;padding:3px 8px;background:${bg};color:${r.liq ? "#000" : "#fff"};font:${r.usd >= big ? "700 14px" : "500 12.5px"} ui-monospace,monospace;border-bottom:1px solid rgba(0,0,0,.15)">
      <span title="${esc(r.ex)}" style="display:inline-block;min-width:22px;text-align:center;border-radius:4px;font-size:9.5px;font-weight:700;padding:1px 2px;background:${col};color:${["#eab308","#f97316","#84cc16","#0ea5e9","#14b8a6"].includes(col) ? "#000" : "#fff"};${fut ? "" : "opacity:.75;border:1px dashed #000"}">${r.liq ? "💀" : ab}</span>
      <span>${PA.num(r.px, r.px < 100 ? 3 : 1)}</span><span>${r.liq ? "LİK " : ""}${PA.big(r.usd)}</span><span style="opacity:.7;text-align:right;font-size:10px">${ag < 60 ? ag + "s" : Math.round(ag / 60) + "dk"}</span></div>`; }).join("") ||
    '<div class="sub" style="padding:10px">Akış bekleniyor… (eşik üstü işlem geldiğinde burada görünür)</div>';
  const m1 = barsOf("1m"); const win = n => { const w = m1.filter(b => now - b.t < n * 60e3); const bb = w.reduce((x, b) => x + b.buy, 0), ss = w.reduce((x, b) => x + b.sell, 0); return [bb, ss]; };
  const [b1, s1] = win(1); const D = [5, 15, 60].map(n => [n, ...win(n)]);
  const pb = $("#agPause"); if (pb) pb.textContent = A.on ? "Durdur" : "Başlat";
  const st = $("#agStat"); if (st) st.innerHTML = `<span>1 dk: <b class="pos">${PA.big(b1)}</b> / <b class="neg">${PA.big(s1)}</b> · delta <b class="${PA.cls(b1 - s1)}">${PA.big(b1 - s1)}</b></span>
    ${D.map(([n, bb, ss]) => `<span>${n === 60 ? "1 saat" : n + " dk"} delta <b class="${PA.cls(bb - ss)}">${PA.big(bb - ss)}</b></span>`).join("")}${A.src?.["1m"] === "Binance" ? "" : '<span class="sub">(geçmiş delta yok; sekme açıldığından beri)</span>'}<span class="sub">${Object.entries(A.st).map(([k, v]) => `${esc(k)} <span class="${v === "ok" ? "pos" : "neg"}">${v === "ok" ? "●" : "○"}</span>`).join(" ")}</span>`;
  chart();
}
function render() {
  const el = $("#aggBox"); if (!el) return;
  if (!el.dataset.ok) { el.dataset.ok = 1;
    el.innerHTML = `<div class="flex" style="flex-wrap:wrap;gap:6px"><div class="seg seg-sm">${["BTC", "ETH", "SOL", "HYPE"].map(a => `<button data-aga="${a}" class="${A.a === a ? "on" : ""}">${a}</button>`).join("")}</div>
      <label class="sub">En küçük işlem $<input id="agMin" data-num inputmode="decimal" style="width:90px" value="${A.min[A.a]}"></label><button class="btn sm" id="agPause">${A.on ? "Durdur" : "Başlat"}</button></div>
      <div class="mt">${PA.indBar ? PA.indBar("ag") : ""}</div>
      <div class="seg seg-sm mt">${Object.entries(TF).map(([k, v]) => `<button data-agtf="${k}" class="${A.tf === k ? "on" : ""}">${v[1]}</button>`).join("")}</div>
      <div class="flex mt sub" id="agStat" style="flex-wrap:wrap;gap:10px"></div>
      <div class="grid mt" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:8px">
        <canvas id="agCv" style="width:100%;display:block"></canvas>
        <div id="agTape" style="height:210px;overflow-y:auto;border-radius:8px;background:#1a1a4a"></div></div>
      <p class="sub">Binance, Bybit, OKX (vadeli + spot), Coinbase ve Hyperliquid işlemleri tek akışta. Yeşil alış, kırmızı satış; renk koyulaştıkça işlem büyür, büyük işlemler kalın. 💀 sarı satır likidasyondur. Kesikli çerçeveli rozet spot, düz rozet vadeli. Alt çubuklar seçilen zaman dilimindeki alış−satış deltasıdır (1 dk ve üstünde geçmiş mumlar Binance'ten alış/satış hacmiyle, erişilemezse Hyperliquid'den yalnız fiyatla gelir). Binance/Bybit ABD'den engelli olabilir, Türkiye'den çalışır.</p>`;
    if (window.innerWidth < 640) el.querySelector(".grid").style.gridTemplateColumns = "1fr";
  }
  start(); seed("1m"); seed(A.tf);
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-aga]"); if (b) { stop(); A.a = b.dataset.aga; A.rows = []; A.B = {}; A.dirty = true; const el = $("#aggBox"); if (el) delete el.dataset.ok; render(); return; }
  const t = e.target.closest("[data-agtf]"); if (t) { A.tf = t.dataset.agtf; document.querySelectorAll("[data-agtf]").forEach(x => x.classList.toggle("on", x === t)); seed(A.tf); A.dirty = true; chart(); return; }
  if (e.target.closest("#agPause")) { if (A.on) stop(); else start(); e.target.textContent = A.on ? "Durdur" : "Başlat"; }
});
document.addEventListener("change", e => { if (e.target.id === "agMin") { const v = PA.parseNum(e.target.value); if (v > 0) { A.min[A.a] = v; A.dirty = true; } } });
setInterval(() => { if ($("#t-canli")?.hidden) { if (A.on) { stop(); A.paused = true; } return; } if (!document.hidden) draw(); }, 500);
document.addEventListener("visibilitychange", () => { if (document.hidden && A.on) { stop(); A.paused = true; } else if (!document.hidden && A.paused && !$("#t-canli")?.hidden) { A.paused = false; start(); } });
setTimeout(() => PA.onInd?.(() => chart()), 0);
const base = PA.views.canli;
PA.views.canli = () => { base(); if (A.paused) { A.paused = false; } render(); };
})();
