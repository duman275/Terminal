/* Quantico – canlı varlık görünümü: ABD hisseleri, endeksler, emtialar ve kriptolar.
   PA.assetView(el, { k: "us"|"crypto"|"bist", s: "NVDA", hl?: "xyz:NVDA" }) → { close() }
   Piyasalar tarayıcıda bulunur ve anlık işlemler WebSocket ile akar:
     DEX: Hyperliquid (perp + trade[XYZ]/io hisse, endeks, emtia), Lighter
     CEX: Binance (spot + vadeli), Bybit (vadeli + spot/xStock), OKX (vadeli)
   Mumlar birincil kaynaktan (Hyperliquid, yoksa Binance); son mum ve borsa tablosu her işlemde güncellenir. */
"use strict";
(() => {
const { $, esc } = PA;
const HL = "https://api.hyperliquid.xyz/info", LT = "https://mainnet.zklighter.elliot.ai/api/v1";
const post = b => PA.getJSON(HL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
const ok = async (u, f) => { try { const r = await fetch(u); if (!r.ok) return null; const d = await r.json(); return f ? f(d) : d; } catch { return null; } };
const LMAP = { GOLD: "XAU", SILVER: "XAG", CL: "WTI", BRENTOIL: "BRENT", SP500: "SPX", XYZ100: "NDX", NATGAS: "NG", COPPER: "XCU", PLATINUM: "XPT" };
const BMAP = { GOLD: "XAU", SILVER: "XAG" };
let HLM = null, LTM = null, BNF = null;
/* Hyperliquid: ana perp (kripto) + HIP-3 DEX'leri (trade[XYZ], Entropi/io ve diğerleri) */
const DEXN = { xyz: "trade[XYZ]", io: "Entropi" };
async function hlMaps() {
  if (HLM) return HLM; HLM = { crypto: new Set(), us: {} };
  const dexs = ((await post({ type: "perpDexs" }).catch(() => [])) || []).filter(Boolean);
  dexs.forEach(d => { if (!DEXN[d.name]) DEXN[d.name] = d.fullName || d.name; });
  const names = ["xyz", "io", ...dexs.map(d => d.name).filter(n => n !== "xyz" && n !== "io")];
  const [m, ...ds] = await Promise.all([post({ type: "meta" }).catch(() => null), ...names.map(n => post({ type: "meta", dex: n }).catch(() => null))]);
  (m?.universe || []).forEach(a => !a.isDelisted && HLM.crypto.add(a.name));
  ds.forEach((d, i) => (d?.universe || []).forEach(a => { if (!a.isDelisted) { const s = a.name.split(":").pop(); (HLM.us[s] = HLM.us[s] || []).push({ coin: a.name, dex: names[i] }); } }));
  return HLM;
}
async function ltMap() { if (LTM) return LTM; LTM = {}; const d = await ok(LT + "/orderBooks"); (d?.order_books || []).forEach(o => { if (o.status === "active" || !o.status) LTM[o.symbol] = o.market_id; }); return LTM; }
async function bnfInfo() { if (BNF) return BNF; BNF = {}; const d = await ok("https://fapi.binance.com/fapi/v1/exchangeInfo"); (d?.symbols || []).forEach(x => { if (x.status === "TRADING") BNF[x.symbol] = x.underlyingType || "COIN"; }); return BNF; }

/* Varlığın işlem gördüğü piyasalar */
async function venues(a) {
  const S = a.s.toUpperCase(), V = [];
  const [hm, lm] = await Promise.all([hlMaps(), ltMap()]);
  if (a.k === "crypto") { if (hm.crypto.has(S)) V.push({ id: "hl", name: "Hyperliquid", type: "DEX", coin: S }); }
  else {   // aynı hisse/emtia birden fazla HIP-3 DEX'te: her biri ayrı piyasa (önce haberdeki, sonra trade[XYZ], Entropi…)
    const L = [...(hm.us[S] || [])]; if (a.hl && !L.some(x => x.coin === a.hl)) L.unshift({ coin: a.hl, dex: a.hl.split(":")[0] });
    L.sort((x, y) => (y.coin === a.hl) - (x.coin === a.hl));
    L.forEach(x => V.push({ id: "hl:" + x.dex, name: DEXN[x.dex] || x.dex, type: "DEX · Hyperliquid", coin: x.coin }));
  }
  const ls = a.k === "crypto" ? (S === "SPX" ? null : S) : (LMAP[S] || S);
  if (ls && lm[ls] != null && !(a.k !== "crypto" && ls === S && hm.crypto.has(S) && !hm.us[S])) {
    const det = await ok(`${LT}/orderBookDetails?market_id=${lm[ls]}`); const px = +(det?.order_book_details?.[0]?.last_trade_price || 0);
    V.push({ id: "lt", name: "Lighter", type: "DEX", mid: lm[ls], sym: ls, px: px || null }); }
  const checks = [];
  if (a.k === "crypto") {
    const p = S + "USDT";
    checks.push(ok(`https://fapi.binance.com/fapi/v1/ticker/price?symbol=${p}`, d => d.price && { id: "bnf", name: "Binance F", type: "CEX", sym: p, px: +d.price }));
    checks.push(ok(`https://api.binance.com/api/v3/ticker/price?symbol=${p}`, d => d.price && { id: "bns", name: "Binance", type: "CEX", sym: p, px: +d.price }));
    checks.push(ok(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${p}`, d => d.result?.list?.length && { id: "byf", name: "Bybit F", type: "CEX", sym: p, cat: "linear", px: +d.result.list[0].lastPrice }));
    checks.push(ok(`https://www.okx.com/api/v5/public/instruments?instType=SWAP&instId=${S}-USDT-SWAP`, d => d.data?.length && { id: "okf", name: "OKX F", type: "CEX", inst: `${S}-USDT-SWAP`, ct: +d.data[0].ctVal || 1 }));
  } else if (a.k === "us") {
    const bs = (BMAP[S] || S) + "USDT";
    checks.push(bnfInfo().then(m => m[bs] && m[bs] !== "COIN" ? { id: "bnf", name: "Binance F", type: "CEX", sym: bs } : null));
    checks.push(ok(`https://api.bybit.com/v5/market/tickers?category=spot&symbol=${S}XUSDT`, d => d.result?.list?.length && { id: "bys", name: "Bybit (xStock)", type: "CEX", sym: S + "XUSDT", cat: "spot", px: +d.result.list[0].lastPrice }));
  }
  (await Promise.all(checks)).forEach(v => v && V.push(v));
  return V;
}

/* WebSocket bağlantıları: her piyasa için onTrade(px, usd, side) */
function connect(v, onTrade, store) {
  const open = (url, sub, handle, ping) => { try { const ws = new WebSocket(url); store.push(ws);
    ws.onopen = () => { sub(ws); if (ping) ws._p = setInterval(() => { try { ws.send(ping); } catch { } }, 20000); };
    ws.onmessage = e => { if (e.data === "pong") return; let m; try { m = (x => x && x.stream && x.data !== undefined ? x.data : x)(JSON.parse(e.data)); } catch { return; } if (m.type === "ping") { try { ws.send('{"type":"pong"}'); } catch { } return; } handle(m); };
    ws.onclose = () => clearInterval(ws._p); } catch { } };
  if (v.id.startsWith("hl")) open("wss://api.hyperliquid.xyz/ws", ws => ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "trades", coin: v.coin } })),
    m => { if (m.channel === "trades") for (const x of m.data || []) onTrade(+x.px, +x.px * +x.sz, x.side === "B" ? "buy" : "sell"); }, '{"method":"ping"}');
  if (v.id === "lt") open("wss://mainnet.zklighter.elliot.ai/stream?readonly=true", ws => ws.send(JSON.stringify({ type: "subscribe", channel: "trade/" + v.mid })),
    m => { for (const t of m.trades || []) onTrade(+t.price, +t.usd_amount || +t.price * +t.size, t.is_maker_ask ? "buy" : "sell"); });
  if (v.id === "bnf") open(`wss://fstream.binance.com/market/stream?streams=${v.sym.toLowerCase()}@aggTrade`, () => { }, m => { if (m.e === "aggTrade") onTrade(+m.p, +m.p * +m.q, m.m ? "sell" : "buy"); });
  if (v.id === "bns") open(`wss://stream.binance.com:9443/ws/${v.sym.toLowerCase()}@aggTrade`, () => { }, m => { if (m.e === "aggTrade") onTrade(+m.p, +m.p * +m.q, m.m ? "sell" : "buy"); });
  if (v.id === "byf" || v.id === "bys") open(`wss://stream.bybit.com/v5/public/${v.cat}`, ws => ws.send(JSON.stringify({ op: "subscribe", args: ["publicTrade." + v.sym] })),
    m => { if (String(m.topic || "").startsWith("publicTrade")) for (const x of m.data || []) onTrade(+x.p, +x.p * +x.v, x.S === "Buy" ? "buy" : "sell"); }, '{"op":"ping"}');
  if (v.id === "okf") open("wss://ws.okx.com:8443/ws/v5/public", ws => ws.send(JSON.stringify({ op: "subscribe", args: [{ channel: "trades", instId: v.inst }] })),
    m => { if (m.arg?.channel === "trades") for (const x of m.data || []) onTrade(+x.px, +x.px * +x.sz * v.ct, x.side); }, "ping");
}

const RES = { "1m": [60e3, 1, "1 dk"], "5m": [300e3, 2, "5 dk"], "15m": [900e3, 5, "15 dk"], "1h": [3600e3, 17, "1 sa"], "4h": [14400e3, 60, "4 sa"], "1d": [864e5, 365, "1 gün"], "1w": [7 * 864e5, 1100, "1 hafta"] };
async function candles(v, res) {
  const [ms, days] = RES[res];
  if (v.id.startsWith("hl")) { const d = await post({ type: "candleSnapshot", req: { coin: v.coin, interval: res, startTime: Date.now() - days * 864e5, endTime: Date.now() } });
    return d.map(k => ({ t: k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: +k.v * +k.c, buy: 0, sell: 0 })); }
  const base = v.id === "bnf" ? "https://fapi.binance.com/fapi/v1/klines" : v.id === "bns" ? "https://api.binance.com/api/v3/klines" : null; if (!base) return [];
  const d = await PA.getJSON(`${base}?symbol=${v.sym}&interval=${res}&limit=300`);
  return d.map(k => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[7], buy: +k[10], sell: +k[7] - +k[10] }));
}

PA.assetView = (el, a) => {
  const st = { res: "4h", c: [], V: [], px: {}, cnt: {}, vol: {}, at: {}, prev: null, main: null, ws: [], dead: false, raf: 0 };
  const dg = p => p == null ? 2 : p >= 1000 ? 1 : p >= 1 ? 2 : p >= 0.01 ? 4 : 6;
  el.innerHTML = `<div id="avHead"><span class="sub">${esc(a.s)} piyasaları aranıyor…</span></div>`;
  function draw() {
    if (st.dead || document.hidden) return; st.lastD = Date.now(); const mp = st.px[st.main?.id]; const d = dg(mp); const ch = st.prev && mp ? (mp / st.prev - 1) * 100 : null;
    const head = el.querySelector("#avHead"); if (head) head.innerHTML = mp == null ? '<span class="sub">Fiyat bekleniyor…</span>' :
      `<b style="font-size:20px">${PA.usd(mp, d)}</b> ${ch != null ? `<span class="${PA.cls(ch)}">${PA.pct(ch, 2)}</span> <span class="sub">dünkü kapanışa göre</span>` : ""} <span class="pill good">canlı</span> <span class="sub">${esc(st.main?.name || "")}</span>`;
    const tb = el.querySelector("#avTbl"); if (tb) tb.innerHTML = `<tr><th>Piyasa</th><th class="r">Son fiyat</th><th class="r">Fark</th><th class="r">İşlem / hacim</th><th class="r">Son işlem</th></tr>` +
      st.V.map(v => { const p = st.px[v.id]; let df = p && mp && v !== st.main ? (p / mp - 1) * 100 : null; const odd = df != null && Math.abs(df) > 20; if (odd) df = null; const s = st.at[v.id] ? Math.round((Date.now() - st.at[v.id]) / 1000) : null;
        return `<tr><td>${PA.exDot ? PA.exDot(v.name) : ""}${esc(v.name)} <span class="sub">${v.type}</span></td><td class="r">${p ? PA.usd(p, d) : "—"}</td><td class="r ${PA.cls(df)}">${df != null ? PA.pct(df, 3) : v === st.main ? "ana" : odd ? '<span class="sub">farklı kontrat</span>' : "—"}</td>
          <td class="r sub">${st.cnt[v.id] || 0} · ${PA.big(st.vol[v.id] || 0)}</td><td class="r sub">${s == null ? "bekleniyor" : s < 60 ? s + " sn" : Math.round(s / 60) + " dk"}</td></tr>`; }).join("");
    const cv = el.querySelector("canvas"); if (cv && st.c.length > 1) PA.drawCandles(cv, st.c, { digits: d, res: st.res, h: cv.clientWidth > 540 ? 330 : 260, levels: posLevels().concat(st.plan?.levels?.() || []), lines: st.plan?.lines?.() || [] });
    st.plan?.render?.();
  }
  /* bu varlıktaki açık pozisyonlar (tüm hesaplar): giriş, likidasyon, TP, SL çizgileri */
  const posLevels = () => { const A = PA.hlAcct?.st; if (!A || !st.main) return []; const coins = new Set(st.V.filter(v => v.id.startsWith("hl")).map(v => v.coin));
    const L = []; for (const p of A.positions || []) { if (!coins.has(p.coin)) continue; const lg = p.szi > 0; const nm = (lg ? "LONG " : "SHORT ") + (p.lev || "") + "x";
      L.push({ p: p.entry, c: lg ? "#16a34a" : "#dc2626", l: `Giriş ${nm}`, solid: true, w: 1.5, tag: true, fit: true });
      if (p.liq) L.push({ p: p.liq, c: "#f59e0b", l: `Liq ${PA.usd(p.liq, dg(p.liq))}`, edge: true, tag: true, w: 1.5 });
      for (const o of (A.orders || []).filter(o => o.coin === p.coin && o.isTrigger && o.reduceOnly && (!o.acct || o.acct === p.acct))) {
        const tp = /take profit/i.test(o.orderType || ""); L.push({ p: +o.triggerPx, c: tp ? "#0ea5e9" : "#a855f7", l: (tp ? "TP " : "SL ") + PA.usd(+o.triggerPx, dg(+o.triggerPx)), tag: true, fit: true, edge: true }); } }
    for (const o of (A.orders || []).filter(o => coins.has(o.coin) && !o.isTrigger && !o.reduceOnly)) L.push({ p: +o.limitPx, c: "#64748b", l: `Limit ${o.side === "B" ? "al" : "sat"} ${o.sz}`, fit: true });
    return L; };
  const soon = () => { if (st.dead || document.hidden || st.raf || st.frame) return; const w = Math.max(0, 800 - (Date.now() - (st.lastD || 0))); st.raf = setTimeout(() => { st.raf = 0; st.frame = requestAnimationFrame(() => { st.frame = 0; draw(); }); }, w); };
  function onTrade(v, px, usd, side) {
    if (st.dead || !(px > 0)) return; st.px[v.id] = px; st.at[v.id] = Date.now(); st.cnt[v.id] = (st.cnt[v.id] || 0) + 1; st.vol[v.id] = (st.vol[v.id] || 0) + (usd || 0);
    const ms = RES[st.res][0]; let k = st.c[st.c.length - 1];   // yeni mum yalnızca son mumun süresi dolunca (haftalık mum pazartesi başlar)
    if (k) { if (Date.now() >= k.t + ms) { k = { t: k.t + Math.floor((Date.now() - k.t) / ms) * ms, o: k.c, h: px, l: px, c: px, v: 0, buy: 0, sell: 0 }; st.c.push(k); if (st.c.length > 400) st.c.shift(); }
      if (v === st.main) { k.h = Math.max(k.h, px); k.l = Math.min(k.l, px); k.c = px; } k.v += usd || 0; k[side] = (k[side] || 0) + (usd || 0); }
    soon();
  }
  let generation = 0;
  async function loadC() {
    if (st.dead || !st.main) return;
    const id = ++generation;
    let data;
    try { data = (await candles(st.main, st.res)).slice(-300); } catch { data = []; }
    if (st.dead || id !== generation) return;
    st.c = data;
    if (data.length && st.px[st.main.id] == null) st.px[st.main.id] = data[data.length - 1].c;
    draw();
  }
  function selectPeriod(e) {
    const b = e.target.closest("[data-avr]");
    if (st.dead || !b || st.res === b.dataset.avr) return;
    st.res = b.dataset.avr;
    el.querySelectorAll("[data-avr]").forEach(x => x.classList.toggle("on", x === b));
    loadC();
  }
  (async () => {
    st.V = await venues(a); if (st.dead) return; st.V.forEach(v => { if (v.px) st.px[v.id] = v.px; });
    st.main = st.V.find(v => v.id.startsWith("hl")) || st.V.find(v => v.id === "bnf") || st.V.find(v => v.id === "bns") || st.V[0];
    if (!st.V.length) { el.innerHTML = `<div class="note">${esc(a.s)} için canlı işlem gören bir DEX/CEX piyasası bulunamadı.</div>`; return; }
    const hasT = st.V.some(v => v.id.startsWith("hl"));
    el.innerHTML = `<div class="avc"><div class="avgrid${hasT && (st.main.id.startsWith("hl") || ["bnf", "bns"].includes(st.main.id)) ? " has-trade" : ""}"><div class="avmain"><div class="flex avhd" style="flex-wrap:wrap;gap:6px"><div id="avHead"></div><div class="seg seg-sm">${Object.entries(RES).map(([r, x]) => `<button data-avr="${r}" class="${st.res === r ? "on" : ""}">${x[2]}</button>`).join("")}</div></div>
      ${st.main.id.startsWith("hl") || ["bnf", "bns"].includes(st.main.id) ? '<details class="avIndicators mt"><summary>Grafik göstergeleri</summary>' + (PA.indBar?.("av") || "") + '</details><div class="mt avch"><canvas style="width:100%;display:block"></canvas></div><div class="avside mt"><div id="avTrend" class="card" style="padding:10px"></div><div id="avPlan" class="mt card" style="padding:10px"></div></div>' : ""}
      <div class="scroll mt avtb"><table class="compact" style="min-width:440px" id="avTbl"></table></div></div>
      ${hasT ? '<div class="mt card" id="avTrade" style="padding:10px"></div>' : ""}</div></div>
      <p class="sub">${st.V.length} piyasa, anlık işlem akışı (WebSocket). Mumlar ${esc(st.main.name)}'den; "Fark" ana piyasaya göre fiyat farkı. ${a.k === "us" ? "ABD hisseleri DEX'lerde 7/24 işlem görür; seans dışında fiyat beklentiyi yansıtır." : ""}</p>`;
    el.addEventListener("click", selectPeriod);
    if (el.querySelector("#avPlan") && PA.levelPlan) st.plan = PA.levelPlan(el, st, { candles: r => candles(st.main, r), dg,
      setRes: r => { if (st.res === r) return; st.res = r; el.querySelectorAll("[data-avr]").forEach(x => x.classList.toggle("on", x.dataset.avr === r)); loadC(); }, redraw: () => draw() });
    const tEl = el.querySelector("#avTrade"); if (tEl && PA.tradePanel) st.trade = PA.tradePanel(tEl, st.V.filter(v => v.id.startsWith("hl")).map(v => ({ coin: v.coin, name: v.name })));
    await loadC(); if (st.dead) return;
    if (st.main.id.startsWith("hl")) { const d = await post({ type: "candleSnapshot", req: { coin: st.main.coin, interval: "1d", startTime: Date.now() - 3 * 864e5, endTime: Date.now() } }).catch(() => []); st.prev = d.length > 1 ? +d[d.length - 2].c : null; }
    else if (st.main.id === "bnf" || st.main.id === "bns") { const u = st.main.id === "bnf" ? "https://fapi.binance.com/fapi/v1/ticker/24hr?symbol=" : "https://api.binance.com/api/v3/ticker/24hr?symbol="; const d = await ok(u + st.main.sym); st.prev = d ? +d.lastPrice / (1 + +d.priceChangePercent / 100) : null; }
    if (st.dead) return;
    for (const v of st.V) connect(v, (px, usd, side) => onTrade(v, px, usd, side), st.ws);
    draw(); st.tick = setInterval(draw, 1000);
  })();
  const onInd = () => draw(); PA.onInd?.(onInd); window.addEventListener("resize", onInd);
  document.addEventListener("visibilitychange", onInd);
  return { close() {
    if (st.dead) return;
    st.dead = true;
    el.removeEventListener("click", selectPeriod);
    document.removeEventListener("visibilitychange", onInd);
    PA.offInd?.(onInd);
    clearTimeout(st.raf);
    if (st.frame) cancelAnimationFrame(st.frame);
    st.trade?.close(); clearInterval(st.tick); clearInterval(st.plan?.iv); st.plan?.off?.(); st.ws.forEach(w => { w.onopen = w.onmessage = w.onclose = null; clearInterval(w._p); try { w.close(); } catch { } }); window.removeEventListener("resize", onInd); } };
};

/* Uygulamanın her yerinden: data-asset="k|SEMBOL" olan öğeye dokununca canlı varlık penceresi */
let cur = null;
PA.openAsset = a => { if (typeof a === "string") a = { k: "crypto", s: a }; if (!a?.s) return;   /* v507: düz coin adıyla da açılır */
  let m = $("#assetModal"); if (!m) { m = document.createElement("div"); m.className = "modal"; m.id = "assetModal"; m.hidden = true; m.innerHTML = '<div class="mbox"></div>'; document.body.appendChild(m); }
  cur?.close(); const box = m.querySelector(".mbox");
  box.innerHTML = `<div class="flex"><h2 style="margin:0">${esc(a.s)} <span class="sub">${{ us: "ABD / emtia", crypto: "Kripto", bist: "BIST" }[a.k] || ""}</span></h2><span class="row"><button class="btn" data-avs="${esc(a.s)}">Ayrıntılı analiz</button><button class="btn" id="avClose">Kapat</button></span></div><div id="avBody" class="mt"></div>`;
  m.hidden = false; document.body.style.overflow = "hidden"; document.body.classList.add("avopen"); cur = PA.assetView(box.querySelector("#avBody"), a);
};
const closeA = () => { const m = $("#assetModal"); cur?.close(); cur = null; if (m) { m.hidden = true; m.querySelector(".mbox").innerHTML = ""; } document.body.style.overflow = ""; document.body.classList.remove("avopen"); };
document.addEventListener("click", e => {
  const t = e.target.closest("[data-asset]"); if (t) { e.preventDefault(); const [k, s, hl] = t.dataset.asset.split("|"); PA.openAsset({ k, s, hl: hl || undefined }); return; }
  if (e.target.closest("#avClose") || e.target.id === "assetModal") { closeA(); return; }
  const s = e.target.closest("[data-avs]"); if (s) { closeA(); PA.loadBist?.(); PA.openSearch?.(s.dataset.avs); }
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#assetModal")?.hidden) closeA(); });
})();
