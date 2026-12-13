/* Quantico – ortak canlı piyasa modülü: işlem akışı (balina/blok), emir defteri, canlı fiyat.
   Kaynaklar: Hyperliquid perp ve spot (WebSocket), Bybit spot, OKX spot (WebSocket; bölgeye göre kapalı olabilir).
   Kullanım: const m = PA.liveMarket({ key, perp: "HYPE", spot: "@107", bybit: "HYPEUSDT", okx: "HYPE-USDT", whale: 1e5, block: 1e6, ids: {...} }); m.start(); m.stop(); */
"use strict";
(() => {
const { $, esc } = PA;
const tm = t => new Date(t).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const short = a => a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
PA.liveMarket = cfg => {
  const S = { trades: [], seen: new Set(), ws: {}, ok: {}, px: null, pxAt: 0, src: "", book: null, min: cfg.min ?? 10000, filter: "all", agg: { buy: 0, sell: 0, nB: 0, nS: 0 }, since: Date.now(), running: false };
  const ids = cfg.ids;
  const add = t => { if (S.seen.has(t.id)) return; S.seen.add(t.id); S.trades.push(t); if (S.trades.length > 700) { S.trades.sort((a, b) => b.t - a.t); S.trades.length = 500; }
    if (t.t >= S.since) { if (t.side === "buy") { S.agg.buy += t.usd; S.agg.nB++; } else { S.agg.sell += t.usd; S.agg.nS++; } }
    if (t.t >= S.pxAt) { S.px = t.px; S.pxAt = t.t; S.src = t.src; } tick(); };
  const open = (name, url, onopen, onmsg, ping) => {
    if (S.ws[name] && S.ws[name].readyState <= 1) return;
    try { const ws = S.ws[name] = new WebSocket(url);
      ws.onopen = () => { S.ok[name] = true; onopen(ws); if (ping) { clearInterval(ws._p); ws._p = setInterval(() => { try { ws.send(ping); } catch { } }, 20000); } status(); };
      ws.onmessage = ev => { if (ev.data === "pong") return; let m; try { m = (x => x && x.stream && x.data !== undefined ? x.data : x)(JSON.parse(ev.data)); } catch { return; } onmsg(m); };
      ws.onclose = () => { S.ok[name] = false; clearInterval(ws._p); status(); if (S.running && !document.hidden) setTimeout(() => S.running && open(name, url, onopen, onmsg, ping), 6000); };
      ws.onerror = () => { try { ws.close(); } catch { } };
    } catch { S.ok[name] = false; }
  };
  function start() {
    if (S.running) return; S.running = true;
    if (cfg.perp || cfg.spot) open("Hyperliquid", "wss://api.hyperliquid.xyz/ws", ws => {
      for (const [c, lbl] of [[cfg.perp, "HL perp"], [cfg.spot, "HL spot"]]) if (c) ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "trades", coin: c } }));
      if (cfg.perp) ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "l2Book", coin: cfg.perp, fast: true } }));
    }, m => {
      if (m.channel === "trades") for (const x of m.data || []) { const px = +x.px, sz = +x.sz; add({ id: "hl" + x.coin + x.tid, t: x.time, src: x.coin === cfg.perp ? "HL perp" : "HL spot", side: x.side === "B" ? "buy" : "sell", px, amt: sz, usd: px * sz, who: x.users?.[x.side === "B" ? 0 : 1] }); }
      if (m.channel === "l2Book") { const [b, a] = m.data.levels; S.book = { b: b.map(x => [+x.px, +x.sz]), a: a.map(x => [+x.px, +x.sz]), t: m.data.time }; bookTick(); }
    }, '{"method":"ping"}');
    if (cfg.bybit) open("Bybit", "wss://stream.bybit.com/v5/public/spot", ws => ws.send(JSON.stringify({ op: "subscribe", args: ["publicTrade." + cfg.bybit] })), m => {
      if (!String(m.topic || "").startsWith("publicTrade")) return; for (const x of m.data || []) add({ id: "by" + x.i, t: x.T, src: "Bybit", side: x.S === "Buy" ? "buy" : "sell", px: +x.p, amt: +x.v, usd: +x.p * +x.v, block: !!x.BT });
    }, '{"op":"ping"}');
    if (cfg.okx) open("OKX", "wss://ws.okx.com:8443/ws/v5/public", ws => ws.send(JSON.stringify({ op: "subscribe", args: [{ channel: "trades", instId: cfg.okx }] })), m => {
      if (m.arg?.channel !== "trades" || !m.data) return; for (const x of m.data) add({ id: "ok" + x.tradeId, t: +x.ts, src: "OKX", side: x.side, px: +x.px, amt: +x.sz, usd: +x.px * +x.sz });
    }, "ping");
    if (cfg.binance) { const b = cfg.binance.toLowerCase();
      for (const [nm, url, lbl] of [["Binance F", `wss://fstream.binance.com/market/stream?streams=${b}@aggTrade`, "Binance vadeli"], ["Binance", `wss://stream.binance.com:9443/ws/${b}@aggTrade`, "Binance spot"]])
        open(nm, url, () => { }, m => { if (m.e === "aggTrade") add({ id: nm + m.a, t: m.T, src: lbl, side: m.m ? "sell" : "buy", px: +m.p, amt: +m.q, usd: +m.p * +m.q }); }); }
    pollWide();
  }
  function stop() { S.running = false; for (const k of Object.keys(S.ws)) { const w = S.ws[k]; if (w) { w.onclose = null; clearInterval(w._p); try { w.close(); } catch { } } S.ok[k] = false; } S.ws = {}; }
  async function pollWide() { if (!S.running || !cfg.perp || document.hidden) return;
    try { const d = await PA.getJSON("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "l2Book", coin: cfg.perp, nSigFigs: 3 }) });
      S.wide = { b: d.levels[0].map(x => [+x.px, +x.sz]), a: d.levels[1].map(x => [+x.px, +x.sz]) }; } catch { }
    setTimeout(pollWide, 4000); }
  let raf = 0, braf = 0, blast = 0;
  const tick = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (PA.curTab?.() === cfg.tab) renderTape(); }); };
  const bookTick = () => { if (braf || Date.now() - blast < 500) return; braf = requestAnimationFrame(() => { braf = 0; blast = Date.now(); if (PA.curTab?.() === cfg.tab) renderBook(); }); };
  const status = () => { const el = $(ids.status); if (!el) return; PA.setHTML(el, ["Hyperliquid", ...(cfg.binance ? ["Binance F", "Binance"] : []), ...(cfg.bybit ? ["Bybit"] : []), ...(cfg.okx ? ["OKX"] : [])].map(n => `<span class="pill ${S.ok[n] ? "good" : ""}">${S.ok[n] ? "●" : "○"} ${n}</span>`).join(" ")); };   /* v521: aynıysa yazılmaz */
  function renderTape() {
    const el = $(ids.tape); if (!el) return; status();
    const W = cfg.whale || 1e5, B = cfg.block || 1e6;
    const list = S.trades.slice().sort((a, b) => b.t - a.t).filter(t => t.usd >= S.min && (S.filter === "all" || (S.filter === "perp" ? t.src === "HL perp" : S.filter === "spot" ? t.src !== "HL perp" : true))).slice(0, 80);
    const big = S.trades.filter(t => t.usd >= W); const bB = big.filter(t => t.side === "buy").reduce((s, t) => s + t.usd, 0), bS = big.filter(t => t.side === "sell").reduce((s, t) => s + t.usd, 0);
    const a = S.agg, tot = a.buy + a.sell;
    if (ids.agg) $(ids.agg).innerHTML = `<div class="grid g3"><div class="stat"><div class="k">Alış / satış (açıldığından beri)</div><div class="v sm ${PA.cls(a.buy - a.sell)}">${tot ? "%" + PA.num(a.buy / tot * 100, 0) + " alış" : "—"}</div><div class="d">${PA.big(a.buy)} alış · ${PA.big(a.sell)} satış</div></div>
      <div class="stat"><div class="k">Balina işlemleri (≥ ${PA.big(W)})</div><div class="v sm">${big.length}</div><div class="d">alış ${PA.big(bB)} · satış ${PA.big(bS)}</div></div>
      <div class="stat"><div class="k">Net balina akışı</div><div class="v sm ${PA.cls(bB - bS)}">${PA.big(bB - bS)}</div><div class="d">blok eşiği ${PA.big(B)}</div></div></div>`;
    el.innerHTML = list.length ? `<tr><th>Saat</th><th>Kaynak</th><th>İşlem</th><th class="r">Tutar</th><th class="r">Adet</th><th class="r">Fiyat</th><th>Cüzdan</th></tr>` + list.map(t =>
      `<tr class="${t.usd >= W ? "hl" : ""}"><td class="sub mono">${tm(t.t)}</td><td class="sub" style="white-space:nowrap">${PA.exDot(t.src)}${esc(t.src)}</td><td><span class="pill ${t.side === "buy" ? "good" : "bad"}">${t.side === "buy" ? "Alış" : "Satış"}</span> ${t.block || t.usd >= B ? '<span class="pill warn">blok</span>' : t.usd >= W ? '<span class="pill">balina</span>' : ""}</td>
      <td class="r"><b>${PA.big(t.usd)}</b></td><td class="r">${PA.num(t.amt, 2)}</td><td class="r">${PA.usd(t.px)}</td><td class="sub mono">${t.who ? `<a href="https://hypurrscan.io/address/${esc(t.who)}" target="_blank" rel="noopener">${esc(short(t.who))}</a>` : ""}</td></tr>`).join("")
      : `<tr><td class="sub">${Object.values(S.ok).some(Boolean) ? "Filtreye uyan işlem bekleniyor…" : "Bağlanıyor…"}</td></tr>`;
  }
  function renderBook() {
    const el = $(ids.book); const Bk = S.book; if (!el) return;
    if (!Bk?.b?.length) { el.innerHTML = '<p class="sub">Emir defterine bağlanılıyor…</p>'; return; }
    const bid = Bk.b[0][0], ask = Bk.a[0][0], mid = (bid + ask) / 2; const W = S.wide || Bk;
    const depth = (side, p) => side.filter(([x]) => Math.abs(x / mid - 1) <= p / 100).reduce((s, [x, q]) => s + x * q, 0);
    const rows = 10, bs = Bk.b.slice(0, rows), as = Bk.a.slice(0, rows), mx = Math.max(...bs.map(x => x[0] * x[1]), ...as.map(x => x[0] * x[1]), 1);
    const wall = side => side.slice(0, 40).reduce((b, x) => x[0] * x[1] > (b ? b[0] * b[1] : 0) ? x : b, null); const wb = wall(W.b), wa = wall(W.a);
    const lvl = (x, c) => `<tr><td class="mono ${c}">${PA.usd(x[0])}</td><td class="r">${PA.num(x[1], 1)}</td><td class="r" style="position:relative"><span style="position:absolute;inset:2px 0;right:0;width:${(x[0] * x[1] / mx * 100).toFixed(0)}%;background:color-mix(in srgb, var(--${c === "pos" ? "good" : "bad"}) 22%, transparent);border-radius:3px"></span><span style="position:relative">${PA.big(x[0] * x[1])}</span></td></tr>`;
    el.innerHTML = `<div class="sub">Hyperliquid perp · orta ${PA.usd(mid)} · makas %${PA.num((ask - bid) / mid * 100, 3)}</div>
      <div class="grid g4 mt">${[0.5, 1, 2, 5].map(p => { const b = depth(W.b, p), a = depth(W.a, p), t = b + a, im = t ? (b - a) / t * 100 : 0;
        return `<div class="stat"><div class="k">±%${p} derinlik</div><div class="v sm ${PA.cls(im)}">${im >= 0 ? "Alış" : "Satış"} ağır %${PA.num(Math.abs(im), 0)}</div><div class="d">alış ${PA.big(b)} · satış ${PA.big(a)}</div></div>`; }).join("")}</div>
      <div class="grid mt"><div><h3>Alış emirleri</h3><table class="compact">${bs.map(x => lvl(x, "pos")).join("")}</table></div><div><h3>Satış emirleri</h3><table class="compact">${as.map(x => lvl(x, "neg")).join("")}</table></div></div>
      <p class="sub">En büyük alış duvarı ${wb ? `${PA.usd(wb[0])} (${PA.big(wb[0] * wb[1])})` : "—"} · satış duvarı ${wa ? `${PA.usd(wa[0])} (${PA.big(wa[0] * wa[1])})` : "—"}. Duvarlar iptal edilebilir; tek başına sinyal sayma.</p>`;
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) { const r = S.running; stop(); S.resume = r; } else if (S.resume && PA.curTab?.() === cfg.tab) { S.resume = false; start(); } });
  setInterval(() => { if (S.running && PA.curTab?.() !== cfg.tab) stop(); }, 10000);
  document.addEventListener("click", e => { const b = e.target.closest(`[data-${cfg.key}f]`); if (b) { S.filter = b.dataset[cfg.key + "f"]; PA.$$(`[data-${cfg.key}f]`).forEach(x => x.classList.toggle("on", x === b)); renderTape(); } });
  document.addEventListener("change", e => { if (e.target.id === cfg.key + "Min") { S.min = +e.target.value; renderTape(); } });
  return { S, start, stop, renderTape, renderBook, price: () => S.px };
};
})();
