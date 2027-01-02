/* Quantico – Lighter sekmesi: LIT canlı grafiği (Lighter + Hyperliquid + Coinbase + Bybit + OKX), emir defteri, piyasa istatistikleri (WebSocket), tüm piyasalar tablosu,
   gelir / hazine / LIT geri alımı ve Hyperliquid–Variational kıyası (perpecon.js). Bağlantı yalnızca sekme açıkken; çıkınca 60 sn sonra kapanır. */
"use strict";
(() => {
const { $, esc } = PA;
const API = "https://mainnet.zklighter.elliot.ai/api/v1", WSU = "wss://mainnet.zklighter.elliot.ai/stream?readonly=true";
const K = "pa-lighter-mk", LIT_ID = 120;
const T = PA.lighterLive = { id: (() => { try { return +localStorage.getItem(K) || 1; } catch { return 1; } })(), sym: "", trades: [], ask: new Map(), bid: new Map(), st: null, sock: null, fails: 0, at: 0, dirty: false, list: [], listAt: 0, sort: "v" };
const n = (v, d = 2) => v == null || isNaN(v) ? "—" : PA.num(v, d), b = v => PA.big(v);
const dot = age => `<span class="livedot${age == null || age > 30 ? " off" : age > 10 ? " warn" : ""}"></span>`;
const pd = px => px >= 1000 ? 1 : px >= 10 ? 2 : px >= 1 ? 4 : 6;

async function markets(force) { if (!force && T.list.length && Date.now() - T.listAt < 60e3) return T.list;
  try { const d = await PA.getJSON(`${API}/orderBookDetails`); T.list = (d.order_book_details || []).filter(m => m.status === "active" && m.market_type === "perp")
      .map(m => ({ id: m.market_id, s: m.symbol, px: +m.last_trade_price, chg: +m.daily_price_change, v: +m.daily_quote_token_volume, oi: (+m.open_interest || 0) * (+m.last_trade_price || 0), n: +m.daily_trades_count }));
    T.listAt = Date.now(); } catch { } return T.list; }

/* market_stats/all: tüm perp piyasaları ~1 sn'de bir (open_interest burada tek taraf USD) */
function allStats(o) { if (!o || !T.list.length) return; const ix = new Map(T.list.map(m => [m.id, m]));
  for (const k in o) { const z = o[k], m = ix.get(+(z.market_id ?? k)); if (!m) continue;
    if (z.last_trade_price != null) m.px = +z.last_trade_price; if (z.daily_price_change != null) m.chg = +z.daily_price_change;
    if (z.daily_quote_token_volume != null) m.v = +z.daily_quote_token_volume; if (z.open_interest != null) m.oi = +z.open_interest;
    if (z.daily_trades_count != null) m.n = +z.daily_trades_count; }
  T.listAt = T.allAt = Date.now(); T.ldirty = true; }
function sideOf(t) { return t.is_maker_ask ? "buy" : "sell"; }
function addTrades(L) { const seen = new Set(T.trades.slice(0, 400).map(t => t.id));
  for (const t of L || []) { const id = t.trade_id_str || String(t.trade_id); if (seen.has(id)) continue; seen.add(id);
    const ts = t.timestamp ? (t.timestamp > 1e12 ? t.timestamp : t.timestamp * 1000) : Date.now();
    T.trades.unshift({ id, t: ts, px: +t.price, sz: +t.size, usd: +t.usd_amount || +t.price * +t.size, side: sideOf(t), liq: t.type === "liquidation" }); }
  T.trades.sort((a, c) => c.t - a.t); T.trades.length = Math.min(T.trades.length, 400); T.at = Date.now(); T.dirty = true; }
function book(ob, snap) { if (snap) { T.ask.clear(); T.bid.clear(); }
  for (const [side, m] of [["asks", T.ask], ["bids", T.bid]]) for (const l of ob[side] || []) { const p = +l.price, s = +l.size; if (s > 0) m.set(p, s); else m.delete(p); }
  T.at = Date.now(); T.dirty = true; }

function open() { if (T.sock && T.sock.readyState <= 1) return;
  try { const ws = T.sock = new WebSocket(WSU); const id = T.id;
    ws.onopen = () => { T.fails = 0; for (const c of ["order_book/" + id, "trade/" + id, "market_stats/" + id, "market_stats/all"]) ws.send(JSON.stringify({ type: "subscribe", channel: c })); };
    ws.onmessage = m => { let d; try { d = JSON.parse(m.data); } catch { return; } if (d.type === "ping") { ws.send('{"type":"pong"}'); return; }
      if (ws !== T.sock) return;
      if (d.order_book) book(d.order_book, d.type === "subscribed/order_book");
      if (d.trades || d.liquidation_trades) addTrades([...(d.trades || []), ...(d.liquidation_trades || []).map(x => ({ ...x, type: "liquidation" }))]);
      if (String(d.channel || "").startsWith("market_stats:all")) { allStats(d.market_stats); return; }
      if (d.market_stats) { T.st = { ...(T.st || {}), ...d.market_stats }; T.at = Date.now(); T.dirty = true; } };
    ws.onclose = () => { if (T.sock !== ws) return; T.sock = null; T.fails++; setTimeout(() => { if (PA.curTab?.() === "lighter" && !document.hidden) open(); }, Math.min(60e3, 2000 * 2 ** Math.min(5, T.fails))); };
  } catch { } }
function close() { const s = T.sock; T.sock = null; try { s?.close(); } catch { } }
async function select(id) { id = +id; if (!id && id !== 0) return; close(); T.id = id; try { localStorage.setItem(K, id); } catch { }
  T.trades = []; T.ask.clear(); T.bid.clear(); T.st = null; T.sym = (T.list.find(m => m.id === id) || {}).s || "";
  try { const r = await PA.getJSON(`${API}/recentTrades?market_id=${id}&limit=60`); addTrades(r.trades || []); } catch { }
  open(); draw(true); }

function statsHtml() { const s = T.st || {}; const m = T.list.find(z => z.id === T.id) || {}; const px = +s.last_trade_price || m.px;
  const chg = s.daily_price_change != null ? +s.daily_price_change : m.chg; const fr = s.current_funding_rate != null ? +s.current_funding_rate : null; const age = T.at ? (Date.now() - T.at) / 1000 : null;
  return `<div class="flex"><h2 style="margin:0">${dot(age)}${esc(T.sym || m.s || "")} · Lighter perp</h2><span class="sub">WebSocket ${T.sock?.readyState === 1 ? "bağlı" : "bağlanıyor"}${age != null ? ` · ${Math.round(age)} sn önce` : ""}</span></div>
    <div class="grid g4 mt">
      <div class="stat"><div class="k">Son fiyat</div><div class="v sm">${n(px, pd(px))}</div><div class="d">işaret ${n(+s.mark_price, pd(px))} · endeks ${n(+s.index_price, pd(px))}</div></div>
      <div class="stat"><div class="k">24 sa değişim</div><div class="v sm ${PA.cls(chg)}">${PA.pct(chg, 2)}</div><div class="d">düşük ${n(+s.daily_price_low, pd(px))} · yüksek ${n(+s.daily_price_high, pd(px))}</div></div>
      <div class="stat"><div class="k">24 sa hacim</div><div class="v sm">${b(+s.daily_quote_token_volume || m.v)}</div><div class="d">${n(+s.daily_trades_count || m.n, 0)} işlem</div></div>
      <div class="stat"><div class="k">Açık pozisyon</div><div class="v sm">${b(+s.open_interest || m.oi)}</div><div class="d">fonlama ${fr != null ? `<span class="${PA.cls(fr)}">%${n(fr, 4)}</span>/sa · yıllık %${n(fr * 24 * 365, 1)}` : "—"}</div></div></div>`; }
function bookHtml() { const asks = [...T.ask].sort((a, c) => a[0] - c[0]).slice(0, 12), bids = [...T.bid].sort((a, c) => c[0] - a[0]).slice(0, 12);
  if (!asks.length && !bids.length) return '<p class="sub">Emir defteri bekleniyor…</p>';
  const px = asks[0]?.[0] || bids[0]?.[0] || 1; const mx = Math.max(...[...asks, ...bids].map(z => z[0] * z[1]), 1);
  const row = (p, s, side) => `<div style="position:relative;display:grid;grid-template-columns:1fr 1fr 1fr;padding:2px 8px;font:12.5px ui-monospace,monospace"><i style="position:absolute;inset:0 0 0 auto;width:${p * s / mx * 100}%;background:${side === "a" ? "rgba(239,68,68,.18)" : "rgba(34,197,94,.18)"}"></i><span class="${side === "a" ? "neg" : "pos"}" style="position:relative">${n(p, pd(px))}</span><span class="r" style="position:relative">${n(s, 4)}</span><span class="r" style="position:relative">${b(p * s)}</span></div>`;
  const spread = asks[0] && bids[0] ? (asks[0][0] - bids[0][0]) / asks[0][0] * 1e4 : null;
  const dA = asks.reduce((x, z) => x + z[0] * z[1], 0), dB = bids.reduce((x, z) => x + z[0] * z[1], 0);
  return `<div class="sub" style="display:grid;grid-template-columns:1fr 1fr 1fr;padding:0 8px"><span>Fiyat</span><span class="r">Miktar</span><span class="r">Tutar</span></div>
    ${asks.reverse().map(z => row(z[0], z[1], "a")).join("")}<div class="flex sub" style="padding:4px 8px;border-block:1px solid var(--line,#8883)"><span>makas ${spread != null ? n(spread, 2) + " bp" : "—"}</span><span>alış ${b(dB)} / satış ${b(dA)} (12 kademe)</span></div>${bids.map(z => row(z[0], z[1], "b")).join("")}`; }
const sumTxt = (tv, toi) => `${dot(T.allAt ? (Date.now() - T.allAt) / 1000 : null)}${T.list.length} perp piyasası · toplam 24 sa hacim ${b(tv)} · toplam OI ${b(toi)} · ${T.allAt ? "canlı (WebSocket, ~1 sn)" : "bağlanıyor…"}.`;
const order = () => [...T.list].sort((a, c) => T.sort === "oi" ? c.oi - a.oi : T.sort === "chg" ? c.chg - a.chg : c.v - a.v).slice(0, 40);
/* hücreleri yerinde yaz (kaydırma bozulmaz); sıra değiştiyse en çok 15 sn'de bir tabloyu yeniden kur */
let lastOrd = "", lastBuild = 0; const FL = { up: [{ background: "rgba(22,163,74,.35)" }, { background: "transparent" }], dn: [{ background: "rgba(220,38,38,.35)" }, { background: "transparent" }] };
function listQuick() { T.ldirty = false; const box = $("#ltList"); if (!box || !box.firstChild) return;
  const L = order(), sig = L.map(m => m.id).join(",");
  if (sig !== lastOrd && Date.now() - lastBuild > 15e3) { const sc = box.querySelector(".scroll"), x = sc?.scrollLeft || 0; box.innerHTML = listHtml(); const s2 = box.querySelector(".scroll"); if (s2) s2.scrollLeft = x; return; }
  const tv = T.list.reduce((x, m) => x + (m.v || 0), 0), toi = T.list.reduce((x, m) => x + (m.oi || 0), 0); const ix = new Map(T.list.map(m => [m.id, m]));
  const sm = $("#ltSum"); if (sm) { const t = sumTxt(tv, toi); if (sm._h !== t) { sm._h = t; sm.innerHTML = t; } }
  box.querySelectorAll("tr[data-ltmk]").forEach(tr => { const m = ix.get(+tr.dataset.ltmk); if (!m) return;
    for (const td of tr.querySelectorAll("[data-lq]")) { const k = td.dataset.lq;
      const t = k === "px" ? n(m.px, pd(m.px)) : k === "chg" ? PA.pct(m.chg, 2) : k === "v" ? b(m.v) : k === "sh" ? "%" + n(m.v / tv * 100, 1) : b(m.oi);
      if (td.textContent === t) continue; const old = td._v; td.textContent = t;
      if (k === "chg") { td.classList.toggle("pos", m.chg > 0); td.classList.toggle("neg", m.chg < 0); }
      if (k === "px") { if (old != null && old !== m.px) td.animate?.(m.px > old ? FL.up : FL.dn, { duration: 800, easing: "ease-out" }); td._v = m.px; } } }); }
function listHtml() { const L = order(); lastOrd = L.map(m => m.id).join(","); lastBuild = Date.now();
  const tv = T.list.reduce((x, m) => x + (m.v || 0), 0), toi = T.list.reduce((x, m) => x + (m.oi || 0), 0);
  return `<div class="flex"><h2 style="margin:0">Tüm Lighter piyasaları</h2><span class="seg seg-sm">${[["v", "Hacim"], ["oi", "OI"], ["chg", "Değişim"]].map(([k, l]) => `<button data-ltsort="${k}" class="${T.sort === k ? "on" : ""}">${l}</button>`).join("")}</span></div>
    <p class="sub" id="ltSum">${sumTxt(tv, toi)}</p><p class="sub"> Satıra dokununca istatistik ve emir defteri o piyasaya geçer.</p>
    <div class="scroll"><table><tr><th>Piyasa</th><th class="r">Fiyat</th><th class="r">24 sa</th><th class="r">Hacim</th><th class="r">Pay</th><th class="r">OI</th></tr>
      ${L.map(m => `<tr data-ltmk="${m.id}" style="cursor:pointer"${m.id === T.id ? ' class="hl"' : ""}><td><span class="coin">${PA.hlIcon(m.s, 18)}<b>${esc(m.s)}</b></span></td><td class="r" data-lq="px">${n(m.px, pd(m.px))}</td><td class="r ${PA.cls(m.chg)}" data-lq="chg">${PA.pct(m.chg, 2)}</td><td class="r" data-lq="v">${b(m.v)}</td><td class="r" data-lq="sh">%${n(m.v / tv * 100, 1)}</td><td class="r" data-lq="oi">${b(m.oi)}</td></tr>`).join("")}</table></div>`; }

function draw(full) { const root = $("#t-lighter"); if (!root || root.hidden) return;
  const chips = ["BTC", "ETH", "LIT", "HYPE", "SOL"].map(s => T.list.find(m => m.s === s)).filter(Boolean);
  const ch = $("#ltChips"); if (ch && (full || !ch.firstChild)) ch.innerHTML = chips.map(m => `<button data-ltmk="${m.id}" class="${m.id === T.id ? "on" : ""}">${esc(m.s)}</button>`).join("") +
    `<select id="ltSel" aria-label="Piyasa seç"><option value="">Diğer…</option>${[...T.list].sort((a, c) => a.s.localeCompare(c.s)).map(m => `<option value="${m.id}" ${m.id === T.id ? "selected" : ""}>${esc(m.s)}</option>`).join("")}</select>`;
  $("#ltStats").innerHTML = statsHtml(); $("#ltBook").innerHTML = bookHtml();
  if (full || !$("#ltList").firstChild) $("#ltList").innerHTML = listHtml();
  T.dirty = false; }

/* LIT canlı grafik: mumlar Lighter LIT perp (market 120; 1 hafta Hyperliquid), son mum tüm borsaların işlemleriyle anlık */
let chart = null;
const ltCandles = async (res, ms, days) => { if (res === "1w") return null; const e = Math.floor(Date.now() / 1000), st = e - Math.min(days * 86400, ms / 1000 * 480);
  const d = await PA.getJSON(`${API}/candles?market_id=${LIT_ID}&resolution=${res}&start_timestamp=${st}&end_timestamp=${e}&count_back=480`);
  return (d.c || []).map(k => ({ t: k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c, buy: 0, sell: 0, v: +k.V || +k.v * +k.c })); };
function startChart() { if (!PA.liveChart) return; chart = chart || PA.liveChart({ key: "lt", el: "#ltChart", tab: "lighter", coin: "LIT", lighter: LIT_ID, main: "Lighter", candles: ltCandles, candleSrc: "Lighter (LIT perp)",
  coinbase: "LIGHTER-USD", bybit: "LITUSDT", okx: "LIT-USDT", digits: 4, res: "1h" }); chart.start(); }

PA.views = PA.views || {};
PA.views.lighter = async () => { startChart(); PA.econRender?.("lit", $("#econ-lit")); await markets(); if (!T.sym) T.sym = (T.list.find(m => m.id === T.id) || {}).s || "";
  if (!T.sock) { if (!T.trades.length) try { const r = await PA.getJSON(`${API}/recentTrades?market_id=${T.id}&limit=60`); addTrades(r.trades || []); } catch { } open(); }
  draw(true); PA.econRender?.("lit", $("#econ-lit")); };
document.addEventListener("click", e => { const r = e.target.closest("[data-ltmk]"); if (r && $("#t-lighter")?.contains(r)) { select(r.dataset.ltmk); return; }
  const s = e.target.closest("[data-ltsort]"); if (s) { T.sort = s.dataset.ltsort; $("#ltList").innerHTML = listHtml(); } });
document.addEventListener("change", e => { if (e.target.id === "ltSel" && e.target.value) select(e.target.value); });
/* çizim saniyede en fazla bir; sekmeden çıkınca 60 sn sonra bağlantıyı kapat */
let away = 0;
setInterval(() => { const on = PA.curTab?.() === "lighter" && !document.hidden;
  if (on) { away = 0; if (T.dirty) draw(false); if (!T.sock) open(); if (T.ldirty) listQuick(); if (Date.now() - T.listAt > 60e3) markets(true).then(() => { T.ldirty = true; }); }
  else if (T.sock) { away = away || Date.now(); if (Date.now() - away > 60e3) close(); } }, 1000);
})();
