/* Quantico – SPX6900 sekmesi
   Canlı: Hyperliquid perp işlemleri (WebSocket), Bybit spot işlemleri (WebSocket; bölgeye göre kapalı olabilir),
          Uniswap (Ethereum), Raydium (Solana), Aerodrome (Base) DEX işlemleri (GeckoTerminal, 20 sn),
          DEX alış/satış sayıları (DexScreener), Ethereum tutucu sayısı ve Murad cüzdan bakiyeleri (Blockscout).
   Günlük: data/spx.json (elmas eller, borsa bakiyeleri, tutucu geçmişi, Murad hareket geçmişi) + intel.spx (topluluk ve shitpostlar). */
"use strict";
(() => {
const { $, esc, M } = PA;
const TOKEN = "0xe0f63a424a4439cbe457d80e4f4b51ad25b2c56c";
const POOLS = [
  { net: "eth", id: "0x52c77b0cb827afbad022e6d6caf2c44452edbc39", name: "Uniswap", chain: "Ethereum", tx: h => `https://etherscan.io/tx/${h}`, w: a => `https://etherscan.io/address/${a}` },
  { net: "solana", id: "9t1H1uDJ558iMPNkEPSN1fqkpC4XSPQ6cqSf6uEsTfTR", name: "Raydium", chain: "Solana", tx: h => `https://solscan.io/tx/${h}`, w: a => `https://solscan.io/account/${a}` },
  { net: "base", id: "0xe96a4e9ea3a2c6db214174738a19eb7dbb8a3069", name: "Aerodrome", chain: "Base", tx: h => `https://basescan.org/tx/${h}`, w: a => `https://basescan.org/address/${a}` },
];
const BS = "https://eth.blockscout.com/api/v2";
const X = PA.spx = { trades: [], seen: new Set(), px: null, pxSrc: "", pxAt: 0, open: null, min: 10000, src: "all", agg: { buy: 0, sell: 0, nB: 0, nS: 0 }, since: Date.now(),
  ws: {}, live: {}, holders: null, murad: null, flow: null, timers: [] };
const WHALE = 50000, BLOCK = 250000;
const short = a => a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
const tm = t => new Date(t).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

function add(t) {
  if (X.seen.has(t.id)) return; X.seen.add(t.id);
  X.trades.push(t); X.trades.sort((a, b) => b.t - a.t); if (X.trades.length > 600) X.trades.length = 600;
  if (t.t >= X.since) { if (t.side === "buy") { X.agg.buy += t.usd; X.agg.nB++; } else { X.agg.sell += t.usd; X.agg.nS++; } }
  if (!X.pxAt || t.t >= X.pxAt) { X.px = t.px; X.pxAt = t.t; X.pxSrc = t.src; }
  tick();
}
/* ---- Hyperliquid perp işlemleri ---- */
function hlWS() {
  if (X.ws.hl && X.ws.hl.readyState <= 1) return;
  try { const ws = X.ws.hl = new WebSocket("wss://api.hyperliquid.xyz/ws");
    ws.onopen = () => { X.live.hl = true; ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "trades", coin: "SPX" } })); status(); };
    ws.onmessage = ev => { let m; try { m = (x => x && x.stream && x.data !== undefined ? x.data : x)(JSON.parse(ev.data)); } catch { return; } if (m.channel !== "trades") return;
      for (const x of m.data || []) { const px = +x.px, sz = +x.sz; add({ id: "hl" + x.tid, t: x.time, src: "Hyperliquid perp", side: x.side === "B" ? "buy" : "sell", px, amt: sz, usd: px * sz, who: x.users?.[x.side === "B" ? 0 : 1], link: null }); } };
    ws.onclose = () => { X.live.hl = false; status(); if (active()) setTimeout(hlWS, 4000); };
  } catch { }
}
/* ---- Bybit spot işlemleri (Türkiye'den açık; bazı bölgelerden kapalı) ---- */
function bybitWS() {
  if (X.ws.by && X.ws.by.readyState <= 1) return;
  try { const ws = X.ws.by = new WebSocket("wss://stream.bybit.com/v5/public/spot");
    ws.onopen = () => { X.live.by = true; ws.send(JSON.stringify({ op: "subscribe", args: ["publicTrade.SPXUSDT"] })); status(); X.byPing = setInterval(() => { try { ws.send('{"op":"ping"}'); } catch { } }, 20000); };
    ws.onmessage = ev => { let m; try { m = (x => x && x.stream && x.data !== undefined ? x.data : x)(JSON.parse(ev.data)); } catch { return; } if (!String(m.topic || "").startsWith("publicTrade")) return;
      for (const x of m.data || []) { const px = +x.p, sz = +x.v; add({ id: "by" + x.i, t: x.T, src: "Bybit spot", side: x.S === "Buy" ? "buy" : "sell", px, amt: sz, usd: px * sz, block: !!x.BT }); } };
    ws.onclose = () => { X.live.by = false; clearInterval(X.byPing); status(); X.byFails = (X.byFails || 0) + 1; if (active() && X.byFails < 4) setTimeout(bybitWS, 8000); };
    ws.onerror = () => { try { ws.close(); } catch { } };
  } catch { }
}
/* ---- Binance vadeli (USDT-M) ve spot işlemleri ---- */
function binanceWS() {
  for (const [k, url, lbl] of [["bnf", "wss://fstream.binance.com/market/stream?streams=spxusdt@aggTrade", "Binance vadeli"], ["bns", "wss://stream.binance.com:9443/ws/spxusdt@aggTrade", "Binance spot"]]) {
    if (X.ws[k] && X.ws[k].readyState <= 1) continue;
    try { const ws = X.ws[k] = new WebSocket(url);
      ws.onopen = () => { X.live[k] = true; status(); };
      ws.onmessage = ev => { let m; try { m = (x => x && x.stream && x.data !== undefined ? x.data : x)(JSON.parse(ev.data)); } catch { return; } if (m.e !== "aggTrade") return; const px = +m.p, sz = +m.q;
        add({ id: k + m.a, t: m.T, src: lbl, side: m.m ? "sell" : "buy", px, amt: sz, usd: px * sz }); };
      ws.onclose = () => { X.live[k] = false; status(); X[k + "F"] = (X[k + "F"] || 0) + 1; if (active() && X[k + "F"] < 5) setTimeout(binanceWS, 8000); };
      ws.onerror = () => { try { ws.close(); } catch { } };
    } catch { } }
}
/* ---- DEX işlemleri (GeckoTerminal) ---- */
async function pollDex() {
  for (const [i, p] of POOLS.entries()) {
    if (i) await new Promise(r => setTimeout(r, 1500));   // GeckoTerminal dakika sınırı için aralıklı
    try { const d = await PA.getJSON(`https://api.geckoterminal.com/api/v2/networks/${p.net}/pools/${p.id}/trades?trade_volume_in_usd_greater_than=100`);
      X.live[p.net] = true;
      for (const r of d.data || []) { const a = r.attributes; const buy = a.kind === "buy"; const usd = +a.volume_in_usd;
        const px = +(buy ? a.price_to_in_usd : a.price_from_in_usd); const amt = +(buy ? a.to_token_amount : a.from_token_amount);
        add({ id: r.id, t: Date.parse(a.block_timestamp), src: `${p.name} (${p.chain})`, side: buy ? "buy" : "sell", px, amt, usd, who: a.tx_from_address, link: p.tx(a.tx_hash), wlink: a.tx_from_address ? p.w(a.tx_from_address) : null }); }
    } catch { X.live[p.net] = false; }
  }
  status();
}
/* ---- DEX alış/satış baskısı (DexScreener, tüm zincirler) ---- */
async function pollFlow() {
  try { const res = await Promise.all([TOKEN, "J3NKxxXZcnNiMjKw9hYb2K4LUxgwB6t1FtPtQVsv3KFr", "0x50dA645f148798F68EF2d7dB7C1CB22A6819bb2C"].map(t => PA.getJSON(`https://api.dexscreener.com/latest/dex/tokens/${t}`).catch(() => ({ pairs: [] }))));
    const pairs = [...new Map(res.flatMap(r => r.pairs || []).filter(p => p.baseToken?.symbol === "SPX").map(p => [p.pairAddress, p])).values()];
    const f = {}; for (const k of ["m5", "h1", "h6", "h24"]) f[k] = pairs.reduce((s, p) => ({ b: s.b + (p.txns?.[k]?.buys || 0), s: s.s + (p.txns?.[k]?.sells || 0), v: s.v + (p.volume?.[k] || 0) }), { b: 0, s: 0, v: 0 });
    const byChain = {}; pairs.forEach(p => { const c = byChain[p.chainId] = byChain[p.chainId] || { liq: 0, v: 0 }; c.liq += p.liquidity?.usd || 0; c.v += p.volume?.h24 || 0; });
    X.flow = { f, byChain, liq: pairs.reduce((s, p) => s + (p.liquidity?.usd || 0), 0), chg: pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0]?.priceChange, at: Date.now() };
  } catch { }
}
/* ---- Tutucular ve Murad (Blockscout, CORS açık) ---- */
async function pollChain() {
  try { const t = await PA.getJSON(`${BS}/tokens/${TOKEN}`); X.holders = +t.holders_count; } catch { }
  const W = M.spx?.murad?.wallets || [];
  try { X.murad = await Promise.all(W.map(async w => { const tb = await PA.getJSON(`${BS}/addresses/${w.address}/token-balances`).catch(() => []);
    const r = (Array.isArray(tb) ? tb : []).find(x => (x.token?.address_hash || x.token?.address || "").toLowerCase() === TOKEN);
    return { address: w.address, balance: r ? +r.value / 1e8 : 0 }; })); } catch { }
}

const active = () => PA.curTab?.() === "spx" && !document.hidden;
function start() {
  hlWS(); bybitWS(); binanceWS(); pollDex(); pollFlow(); pollChain();
  if (!X.timers.length) X.timers = [setInterval(() => active() && pollDex(), 20000), setInterval(() => active() && pollFlow(), 30000), setInterval(() => active() && pollChain(), 60000)];
}
function stop() { for (const k of Object.keys(X.ws)) { try { X.ws[k].onclose = null; X.ws[k].close(); } catch { } } X.ws = {}; X.live.hl = X.live.by = false; }
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else if (PA.curTab?.() === "spx") start(); });
let raf = 0; const tick = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (PA.curTab?.() === "spx") { renderLive(); } }); };
const status = () => { const el = $("#spxSt"); if (!el) return; const on = (k, n) => `<span class="pill ${X.live[k] ? "good" : ""}">${X.live[k] ? "●" : "○"} ${n}</span>`;
  el.innerHTML = [on("hl", "Hyperliquid"), on("bnf", "Binance vadeli"), on("bns", "Binance spot"), on("by", "Bybit"), on("eth", "Uniswap"), on("solana", "Raydium"), on("base", "Aerodrome")].join(" "); };

/* ---------------- görünüm ---------------- */
function renderLive() {
  const D = M.spx || {}; const mk = D.market || {};
  const px = X.px || PA.live?.px?.SPX?.p || mk.price; const circ = mk.circ || 930987178;
  const hl = PA.live?.hl?.SPX; const fund = hl ? hl.funding * 24 * 365 * 100 : null;
  const ch24 = X.flow?.chg?.h24;
  $("#spxPx").innerHTML = `<div class="grid g4">
    <div class="stat"><div class="k">Fiyat (canlı)</div><div class="v">${PA.usd(px, 4)}</div><div class="d">${esc(X.pxSrc || "günlük")}${X.pxAt ? " · " + tm(X.pxAt) : ""} · 24s <span class="${PA.cls(ch24)}">${PA.pct(ch24)}</span></div></div>
    <div class="stat"><div class="k">Piyasa değeri</div><div class="v sm">${PA.big(px * circ)}</div><div class="d">#${esc(D.community?.rank || "—")} · zirveden ${PA.pct(mk.ath ? (px / mk.ath - 1) * 100 : null, 0)} (zirve ${PA.usd(mk.ath, 2)})</div></div>
    <div class="stat"><div class="k">Tutucu</div><div class="v sm">${PA.num((X.holders || D.holders?.eth || 0) + (D.holders?.sol || 0), 0)}</div><div class="d">Ethereum ${PA.num(X.holders || D.holders?.eth, 0)} · Solana ${PA.num(D.holders?.sol, 0)}</div></div>
    <div class="stat"><div class="k">Hyperliquid perp</div><div class="v sm">${fund == null ? "—" : `fonlama <span class="${PA.cls(fund)}">%${PA.num(fund, 1)}</span>`}</div><div class="d">${hl ? `OI ${PA.big(hl.oi)} · 24s hacim ${PA.big(hl.vol)}` : "veri bekleniyor"}</div></div></div>`;
  const list = X.trades.filter(t => t.usd >= X.min && (X.src === "all" || (X.src === "dex" ? !/Hyperliquid|Bybit|Binance/.test(t.src) : X.src === "cex" ? /Bybit|Binance/.test(t.src) : /Hyperliquid/.test(t.src)))).slice(0, 80);
  const a = X.agg; const tot = a.buy + a.sell;
  const big = X.trades.filter(t => t.usd >= WHALE);
  const bigB = big.filter(t => t.side === "buy").reduce((s, t) => s + t.usd, 0), bigS = big.filter(t => t.side === "sell").reduce((s, t) => s + t.usd, 0);
  $("#spxAgg").innerHTML = `<div class="grid g3">
    <div class="stat"><div class="k">Alış / satış (açıldığından beri)</div><div class="v sm ${PA.cls(a.buy - a.sell)}">${tot ? "%" + PA.num(a.buy / tot * 100, 0) + " alış" : "—"}</div><div class="d">${PA.big(a.buy)} alış (${a.nB}) · ${PA.big(a.sell)} satış (${a.nS})</div></div>
    <div class="stat"><div class="k">Balina işlemleri (≥ ${PA.big(WHALE)})</div><div class="v sm ${PA.cls(bigB - bigS)}">${big.length} işlem</div><div class="d">alış ${PA.big(bigB)} · satış ${PA.big(bigS)}</div></div>
    <div class="stat"><div class="k">Net balina akışı</div><div class="v sm ${PA.cls(bigB - bigS)}">${PA.big(bigB - bigS)}</div><div class="d">listede görünen son ${X.trades.length} işlemden</div></div></div>`;
  $("#spxTape").innerHTML = list.length ? `<tr><th>Saat</th><th>Kaynak</th><th>İşlem</th><th class="r">Tutar</th><th class="r">SPX</th><th class="r">Fiyat</th><th>Cüzdan</th></tr>` + list.map(t => {
    const tag = t.block || t.usd >= BLOCK ? '<span class="pill warn">blok</span>' : t.usd >= WHALE ? '<span class="pill">balina</span>' : "";
    return `<tr class="${t.usd >= WHALE ? "hl" : ""}"><td class="sub mono">${tm(t.t)}</td><td class="sub" style="white-space:nowrap">${PA.exDot(t.src)}${esc(t.src)}</td><td><span class="pill ${t.side === "buy" ? "good" : "bad"}">${t.side === "buy" ? "Alış" : "Satış"}</span> ${tag}</td>
      <td class="r"><b>${t.link ? `<a href="${esc(t.link)}" target="_blank" rel="noopener">${PA.big(t.usd)}</a>` : PA.big(t.usd)}</b></td><td class="r">${PA.num(t.amt, 0)}</td><td class="r">${PA.usd(t.px, 4)}</td>
      <td class="sub mono">${t.who ? (t.wlink ? `<a href="${esc(t.wlink)}" target="_blank" rel="noopener">${esc(short(t.who))}</a>` : esc(short(t.who))) : ""}${isMurad(t.who) ? ' <span class="pill warn">MURAD</span>' : ""}</td></tr>`; }).join("")
    : `<tr><td class="sub">Filtreye uyan işlem bekleniyor…</td></tr>`;
  if (X.flow) { const f = X.flow.f; const row = (k, l) => { const x = f[k]; const t = x.b + x.s; return `<div class="stat"><div class="k">${l}</div><div class="v sm ${x.b > x.s ? "pos" : x.b < x.s ? "neg" : ""}">${t ? "%" + PA.num(x.b / t * 100, 0) + " alış" : "—"}</div><div class="d">${x.b} alış · ${x.s} satış · ${PA.big(x.v)}</div></div>`; };
    $("#spxFlow").innerHTML = `<div class="grid g4">${row("m5", "5 dakika")}${row("h1", "1 saat")}${row("h6", "6 saat")}${row("h24", "24 saat")}</div>
      <p class="sub">Tüm DEX havuzlarında işlem sayısı (DexScreener). Likidite ${PA.big(X.flow.liq)}: ${Object.entries(X.flow.byChain).map(([c, v]) => `${esc(c)} ${PA.big(v.liq)}`).join(" · ")}. Hacim ve alıcı/satıcı sayısı fiyat yönünden önce dönebilir; tek başına sinyal değildir.</p>`; }
  muradBox();
  status();
}
const isMurad = a => a && (M.spx?.murad?.wallets || []).some(w => w.address === String(a).toLowerCase());

function muradBox() {
  const el = $("#spxMurad"); const m = M.spx?.murad; if (!el || !m) return;
  const live = Object.fromEntries((X.murad || []).map(x => [x.address, x.balance]));
  const rows = m.wallets.map(w => ({ ...w, now: live[w.address] ?? w.balance }));
  const tot = rows.reduce((s, w) => s + w.now, 0); const px = X.px || M.spx.market?.price;
  const chg = tot - m.total;
  const ev = rows.flatMap(w => (w.events || []).map(e => ({ ...e, label: w.label, address: w.address }))).sort((a, b) => b.t - a.t).slice(0, 15);
  el.innerHTML = `<div class="grid g4">
    <div class="stat"><div class="k">Toplam SPX (canlı)</div><div class="v">${PA.num(tot / 1e6, 2)} Mn</div><div class="d">${PA.big(tot * px)} · arzın %${PA.num(tot / 1e9 * 100, 2)}'i</div></div>
    <div class="stat"><div class="k">Son günlük kayda göre</div><div class="v sm ${PA.cls(chg)}">${Math.abs(chg) < 1 ? "Değişim yok" : PA.num(chg, 0) + " SPX"}</div><div class="d">${PA.ago(M.spx.asOf)}</div></div>
    <div class="stat"><div class="k">Son satış</div><div class="v sm">${(() => { const lo = rows.filter(w => w.now > 1e5).map(w => w.lastOut).filter(Boolean); return lo.length ? PA.fmtDate(new Date(Math.max(...lo) * 1000).toISOString().slice(0, 10)) : "Hiç satmadı"; })()}</div><div class="d">SPX tutan cüzdanlarda</div></div>
    <div class="stat"><div class="k">İlk alım</div><div class="v sm">${(() => { const f = rows.map(w => w.firstIn).filter(Boolean); return f.length ? PA.fmtDate(new Date(Math.min(...f) * 1000).toISOString().slice(0, 10)) : "—"; })()}</div><div class="d">maliyet ≈ 387 Bin $ (Lookonchain)</div></div></div>
    <div class="scroll mt"><table><tr><th>Cüzdan</th><th class="r">SPX</th><th class="r">Değer</th><th class="r">Son satış</th></tr>${rows.map(w => `<tr><td>${esc(w.label)}<div class="sub mono"><a href="https://etherscan.io/address/${esc(w.address)}" target="_blank" rel="noopener">${esc(short(w.address))}</a></div></td>
      <td class="r">${PA.num(w.now, 0)}</td><td class="r">${PA.big(w.now * px)}</td><td class="r">${w.lastOut ? PA.fmtDate(new Date(w.lastOut * 1000).toISOString().slice(0, 10)) : "hiç"}</td></tr>`).join("")}</table></div>
    <h3 class="mt">Hareketler</h3><div class="scroll"><table><tr><th>Tarih</th><th>Cüzdan</th><th>Yön</th><th class="r">SPX</th><th>Karşı taraf</th></tr>${ev.map(e => `<tr><td class="sub mono">${PA.fmtDate(new Date(e.t * 1000).toISOString().slice(0, 10))}</td><td class="sub">${esc(e.label)}</td>
      <td><span class="pill ${e.dir === "in" ? "good" : "bad"}">${e.dir === "in" ? "Giriş" : "Çıkış"}</span></td><td class="r"><a href="https://etherscan.io/tx/${esc(e.tx)}" target="_blank" rel="noopener">${PA.num(e.amt, 0)}</a></td><td class="sub">${esc(e.cpLabel || short(e.cp))}</td></tr>`).join("")}</table></div>
    ${(m.log || []).length > 2 ? '<div id="spxMuradChart" class="mt"></div>' : ""}
    <p class="sub">${esc(m.source)} Bakiyeler Blockscout'tan canlı okunur; değişirse telefona bildirim gelir.</p>`;
  if ((m.log || []).length > 2) PA.lineChart($("#spxMuradChart"), [{ data: m.log, color: "var(--c3)", w: 2 }], { fmt: v => (v / 1e6).toFixed(1) + " Mn", label: "Murad SPX bakiyesi", h: 160 });
}

function renderStatic() {
  const D = M.spx; if (!D) { $("#spxHold").innerHTML = '<div class="sub">SPX verisi bir sonraki güncellemede gelecek.</div>'; return; }
  const dh = D.diamond || {}; const n = dh.n || 1;
  $("#spxHold").innerHTML = `<div class="grid g4">
    <div class="stat"><div class="k">180 gündür satmayan</div><div class="v sm">${dh.noSell180} / ${dh.n}</div><div class="d">90g ${dh.noSell90} · 1 yıl ${dh.noSell365} · hiç satmamış ${dh.neverSold}</div></div>
    <div class="stat"><div class="k">Medyan tutma süresi</div><div class="v sm">${dh.medianAgeDays ? PA.num(dh.medianAgeDays, 0) + " gün" : "—"}</div><div class="d">ilk alımdan bu yana</div></div>
    <div class="stat"><div class="k">30 günde biriktiren / dağıtan</div><div class="v sm ${PA.cls(dh.accum30 - dh.dist30)}">${dh.accum30} / ${dh.dist30}</div><div class="d">net ${PA.num(dh.net30 / 1e6, 2)} Mn SPX · 90g ${PA.num(dh.net90 / 1e6, 2)} Mn</div></div>
    <div class="stat"><div class="k">Elmas el skoru</div><div class="v sm ${dh.noSell180 / n > .6 ? "pos" : ""}">%${PA.num(dh.noSell180 / n * 100, 0)}</div><div class="d">en büyük ${dh.n} cüzdanın ${PA.num(dh.amt / 1e6, 0)} Mn SPX'i</div></div></div>
    <div id="spxHoldChart" class="mt"></div>
    <details class="mt"><summary class="sub">En büyük cüzdanlar</summary><div class="scroll mt"><table><tr><th>Cüzdan</th><th class="r">SPX</th><th class="r">30g net</th><th class="r">Son satış</th><th class="r">İlk alım</th></tr>${(dh.rows || []).map(r => `<tr>
      <td class="mono"><a href="https://etherscan.io/address/${esc(r.addr)}" target="_blank" rel="noopener">${esc(r.label || short(r.addr))}</a>${isMurad(r.addr) ? ' <span class="pill warn">MURAD</span>' : ""}</td><td class="r">${PA.num(r.amt / 1e6, 2)} Mn</td>
      <td class="r ${PA.cls(r.net30)}">${Math.abs(r.net30) < 1 ? "—" : PA.num(r.net30 / 1e6, 2) + " Mn"}</td><td class="r">${r.lastOut ? PA.fmtDate(new Date(r.lastOut * 1000).toISOString().slice(0, 10)) : "hiç"}</td>
      <td class="r">${r.firstIn ? PA.fmtDate(new Date(r.firstIn * 1000).toISOString().slice(0, 10)) : "eski"}</td></tr>`).join("")}</table></div></details>
    <p class="sub">Borsa, kontrat, köprü ve yakım adresleri hariç en büyük ${dh.n} Ethereum cüzdanı. Solana tarafının tutucu sayısı Jupiter'den gelir. ${PA.ago(D.asOf)}.</p>`;
  const hl = (D.holdersLog || []).filter(x => x[1]);
  if (hl.length > 2) PA.lineChart($("#spxHoldChart"), [{ data: hl.map(x => [x[0], x[1] + (x[2] || 0)]), color: "var(--c1)", w: 2 }], { fmt: v => PA.num(v / 1000, 1) + " B", label: "Tutucu sayısı", h: 160 });
  else $("#spxHoldChart").innerHTML = '<p class="sub">Tutucu sayısı geçmişi her gün bir nokta ekleyerek birikir.</p>';
  const E = D.exchanges || {};
  $("#spxCex").innerHTML = `<div class="grid g3">
    <div class="stat"><div class="k">Borsalardaki SPX</div><div class="v sm">${PA.num(E.total / 1e6, 1)} Mn</div><div class="d">arzın %${PA.num(E.total / 1e9 * 100, 1)}'i · ${PA.big(E.total * (X.px || D.market?.price))}</div></div>
    <div class="stat"><div class="k">Son güncellemeden bu yana</div><div class="v sm ${E.chg == null || Math.abs(E.chg) <= 5e5 ? "" : E.chg > 0 ? "neg" : "pos"}">${E.chg == null ? "ilk kayıt" : Math.abs(E.chg) <= 5e5 ? "Yatay" : (E.chg > 0 ? "+" : "") + PA.num(E.chg / 1e6, 2) + " Mn"}</div><div class="d">${E.chg == null || Math.abs(E.chg) <= 5e5 ? "Anlamlı giriş/çıkış yok" : E.chg > 0 ? "Borsalara giriş: satış baskısı" : "Borsalardan çıkış: soğuk cüzdana çekiliyor"}</div></div>
    <div class="stat"><div class="k">En büyük borsa cüzdanı</div><div class="v sm">${esc(E.list?.[0]?.label || "—")}</div><div class="d">${PA.num((E.list?.[0]?.amt || 0) / 1e6, 1)} Mn SPX</div></div></div>
    <div class="scroll mt"><table>${(E.list || []).slice(0, 10).map(x => `<tr><td>${esc(x.label)}</td><td class="r">${PA.num(x.amt / 1e6, 2)} Mn</td></tr>`).join("")}</table></div>
    <p class="sub">Etiketli borsa adresleri Blockscout'tan. Yalnızca Ethereum'daki en büyük 100 tutucu içindeki borsa cüzdanları sayılır.</p>`;
  const C = D.community || {}; const I = M.intel?.spx;
  $("#spxComm").innerHTML = `<div class="grid g4">
    <div class="stat"><div class="k">CoinGecko topluluk oyu</div><div class="v sm ${C.upPct > 60 ? "pos" : C.upPct < 40 ? "neg" : ""}">%${PA.num(C.upPct, 0)} olumlu</div><div class="d">izleme listesi ${PA.num(C.watchlist, 0)} kişi</div></div>
    <div class="stat"><div class="k">Topluluk havası (Claude)</div><div class="v sm ${PA.cls(I?.score)}">${esc(I?.label || "—")}</div><div class="d">${I?.date ? PA.fmtDate(I.date) : "günlük taramada gelecek"}</div></div>
    <div class="stat"><div class="k">Fiyat</div><div class="v sm">7g ${PA.pct(D.market?.chg7d)}</div><div class="d">30g ${PA.pct(D.market?.chg30d)} · 1y ${PA.pct(D.market?.chg1y)}</div></div>
    <div class="stat"><div class="k">X</div><div class="v sm"><a href="https://x.com/search?q=%24SPX%20OR%20SPX6900&f=live" target="_blank" rel="noopener">$SPX canlı akış</a></div><div class="d"><a href="https://x.com/spx6900" target="_blank" rel="noopener">@spx6900</a> · <a href="https://x.com/MustStopMurad" target="_blank" rel="noopener">@MustStopMurad</a></div></div></div>
    ${I ? `<p class="mt">${esc(I.summary)}</p>
      <div class="grid mt"><div><h3>Boğa görüşleri</h3><ul>${(I.bulls || []).map(x => `<li>${esc(x)}</li>`).join("")}</ul></div><div><h3>Ayı görüşleri</h3><ul>${(I.bears || []).map(x => `<li>${esc(x)}</li>`).join("")}</ul></div></div>
      ${(I.shitposts || []).length ? `<h3 class="mt">Shitpostlar ve memler</h3>${I.shitposts.map(p => `<div class="note" style="margin:6px 0"><b>@${esc(p.handle)}</b> <span class="sub">${PA.fmtDate(p.date)}</span><div>${esc(p.text)}</div><a class="sub" href="${esc(p.url)}" target="_blank" rel="noopener">X'te aç ↗</a></div>`).join("")}` : ""}
      ${(I.murad || []).length ? `<h3 class="mt">Murad'ın son paylaşımları</h3>${I.murad.map(p => `<div class="note" style="margin:6px 0"><span class="sub">${PA.fmtDate(p.date)}</span><div>${esc(p.text)}</div><a class="sub" href="${esc(p.url)}" target="_blank" rel="noopener">X'te aç ↗</a></div>`).join("")}` : ""}
      <p class="sub">${(I.sources || []).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || "kaynak")}</a>`).join(" · ")}</p>` : '<p class="sub mt">Topluluk görüşleri ve shitpost özeti her sabah Claude taramasıyla gelir.</p>'}`;
}

setInterval(() => { if (PA.curTab?.() !== "spx" && Object.keys(X.ws).length) stop(); }, 10000);
PA.views.spx = () => { renderStatic(); renderLive(); start(); };
document.addEventListener("click", e => { const b = e.target.closest("[data-spxsrc]"); if (b) { X.src = b.dataset.spxsrc; PA.$$("[data-spxsrc]").forEach(x => x.classList.toggle("on", x === b)); renderLive(); } });
document.addEventListener("change", e => { if (e.target.id === "spxMin") { X.min = +e.target.value; renderLive(); } });
})();
