/* Quantico – canlı opsiyon işlem akışı: Deribit + Derive (+ OKX, Paradex)
   - Deribit WebSocket (trades.option.*.100ms) ve Derive WebSocket (trades.option.*) anlık.
   - Derive'ın REST'i tarayıcıya CORS izni vermediği için geçmiş işlemler de aynı WebSocket'ten (JSON-RPC) çekilir.
   - Bağlantı koptuğunda ya da 90 sn sessiz kaldığında artan beklemeyle (2→30 sn) yeniden bağlanır;
     WebSocket hiç açılamazsa (ör. ağ engeli) Deribit/OKX 5 sn'de bir REST ile yoklanır.
   - Her işlem için Black-Scholes ile gamma ($ / %1 hareket) hesaplanır; işlemi başlatan taraf müşteri,
     karşı taraf piyasa yapıcı kabul edilerek "piyasa yapıcı gamma etkisi" çıkarılır. */
"use strict";
(() => {
const { $, esc } = PA;
const O = PA.optLive = { ws: {}, ok: {}, err: {}, last: {}, lastMsg: {}, tries: {}, busy: {}, poll: {}, trades: [], seen: new Set(), agg: {}, filter: "ALL", min: 0, src: "ALL", since: Date.now(), timers: [] };
const SRC = ["Deribit", "Derive", "OKX", "Paradex"];
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MI = Object.fromEntries(MON.map((m, i) => [m, i]));
const OKX_CT = { BTC: 0.01, ETH: 0.1, SOL: 0.1, HYPE: 0.1 };
const expTs = e => { const m = String(e).match(/^(\d{1,2})([A-Z]{3})(\d{2})$/); return m ? Date.UTC(2000 + +m[3], MI[m[2]], +m[1], 8) : 9e15; };

/* ---- Black-Scholes (r = 0): fiyat, örtük volatilite, $ gamma ---- */
const erf = x => { const s = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)); };
const Nc = x => 0.5 * (1 + erf(x / Math.SQRT2)), phi = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
const bs = (S, K, T, v, cp) => { const sq = v * Math.sqrt(T), d1 = (Math.log(S / K) + 0.5 * v * v * T) / sq, d2 = d1 - sq; return cp === "C" ? S * Nc(d1) - K * Nc(d2) : K * Nc(-d2) - S * Nc(-d1); };
function ivOf(px, S, K, T, cp) { if (!(px > 0 && S > 0 && K > 0 && T > 0)) return null; let lo = 0.02, hi = 6; if (bs(S, K, T, hi, cp) < px || bs(S, K, T, lo, cp) > px) return null;
  for (let i = 0; i < 45; i++) { const m = (lo + hi) / 2; if (bs(S, K, T, m, cp) > px) hi = m; else lo = m; } return (lo + hi) / 2; }
/* %1 fiyat hareketinde deltanın $ değişimi (dolar gamma) × adet */
const gamma$ = (S, K, T, v, amt) => { const sq = v * Math.sqrt(T); const d1 = (Math.log(S / K) + 0.5 * v * v * T) / sq; return phi(d1) / (S * sq) * S * S * 0.01 * amt; };

function push(t) {
  if (!t || !PA.OPT_ASSETS.includes(t.a) || O.seen.has(t.id)) return;
  /* gamma: IV borsadan geldiyse onu, yoksa primden türet */
  const S = t.amt ? t.ntl / t.amt : 0, T = Math.max((expTs(t.exp) - t.ts) / 31536e6, 1 / 8760);
  let v = t.iv ? t.iv / 100 : ivOf(t.prem / (t.amt || 1), S, t.k, T, t.cp); if (!t.iv && v) t.iv = v * 100;
  t.g = v ? gamma$(S, t.k, T, v, t.amt) : 0; t.dg = (t.dir === "buy" ? -1 : 1) * t.g;   /* müşteri alırsa piyasa yapıcı kısa gamma */
  O.seen.add(t.id); O.trades.push(t); O.last[t.src] = Math.max(O.last[t.src] || 0, t.ts);
  if (O.trades.length > 900) { O.trades.sort((x, y) => y.ts - x.ts); O.trades.length = 700; }
  const g = O.agg[t.a] = O.agg[t.a] || { callBuy: 0, callSell: 0, putBuy: 0, putSell: 0, n: 0, prem: 0 };
  g[(t.cp === "C" ? "call" : "put") + (t.dir === "buy" ? "Buy" : "Sell")] += t.ntl; g.n++; g.prem += t.prem;
}
/* Deribit: BTC-28NOV26-60000-C, ETH-…, SOL_USDC-… */
function fromDeribit(t) {
  const lin = t.instrument_name.includes("_USDC-"); const parts = t.instrument_name.split("-");
  const a = parts[0].replace("_USDC", ""); const [, exp, kRaw, cp] = parts;
  return { id: "d" + t.trade_id, src: "Deribit", ts: t.timestamp, a, exp, k: +kRaw.replace("d", "."), cp, dir: t.direction, amt: t.amount,
    ntl: t.amount * t.index_price, prem: lin ? t.price * t.amount : t.price * t.index_price * t.amount, iv: t.iv, block: !!t.block_trade_id };
}
/* Derive: BTC-20261204-58000-P; fiyat USDC/adet. Her işlem iki kez gelir (yapıcı + alıcı): yalnızca işlemi başlatan (taker) alınır */
function fromDerive(t) {
  if (t.liquidity_role && t.liquidity_role !== "taker") return null;
  const [a, ymd, k, cp] = String(t.instrument_name || "").split("-"); if (!/^\d{8}$/.test(ymd || "") || !/^[CP]$/.test(cp || "")) return null;
  const amt = +t.trade_amount, idx = +t.index_price;
  return { id: "v" + t.trade_id, src: "Derive", ts: +t.timestamp, a, exp: `${+ymd.slice(6, 8)}${MON[+ymd.slice(4, 6) - 1]}${ymd.slice(2, 4)}`, k: +String(k).replace(/[_d]/, "."), cp, dir: t.direction, amt,
    ntl: amt * idx, prem: +t.trade_price * amt, iv: null, block: !!(t.block_trade_id || t.rfq_id), rfq: !!t.rfq_id };
}
/* OKX: BTC-USD-261225-70000-C */
function fromOkx(t) {
  const [a, q, d, k, cp] = t.instId.split("-"); const um = String(q).includes("_UM"); const spot = PA.spotOf(a) || PA.live?.px?.[a]?.p; if (!spot) return null;
  const qty = +t.sz * (OKX_CT[a] || 1);
  return { id: "o" + t.instId + t.tradeId, src: "OKX", ts: +t.ts, a, exp: `${+d.slice(4, 6)}${MON[+d.slice(2, 4) - 1]}${d.slice(0, 2)}`, k: +k, cp, dir: t.side, amt: qty,
    ntl: qty * spot, prem: um ? +t.px * qty : +t.px * qty * spot, iv: t.fillVol ? +t.fillVol * 100 : null, block: false };
}

/* ---- REST: açılış ve WebSocket yoksa yedek yoklama ---- */
async function restDeribit() {
  for (const cur of ["BTC", "ETH", "USDC"]) {
    try { const d = await PA.getJSON(`https://www.deribit.com/api/v2/public/get_last_trades_by_currency?currency=${cur}&kind=option&count=100&sorting=desc`);
      (d.result?.trades || []).forEach(t => push(fromDeribit(t))); O.err.Deribit = null; } catch (e) { O.err.Deribit = "erişilemedi"; }
  }
}
async function restOkx() {
  for (const fam of ["BTC-USD", "ETH-USD", "SOL-USD", "HYPE-USD"]) {
    try { const d = await PA.getJSON(`https://www.okx.com/api/v5/market/option/instrument-family-trades?instFamily=${fam}`);
      (d.data || []).forEach(g => (g.tradeInfo || []).forEach(t => push(fromOkx(t)))); O.err.OKX = null; } catch (e) { O.err.OKX = "erişilemedi"; }
  }
}
/* Paradex 2026'da WebSocket'i ikili (SBE) biçime geçirdi; opsiyon işlemleri seyrek olduğu için REST 20 sn'de bir */
async function restParadex() {
  if (document.hidden) return;
  try { let any = false;
    await Promise.all(PA.OPT_ASSETS.map(async a => { const r = await fetch(`https://api.prod.paradex.trade/v1/trades?base_asset=${a}&asset_kind=OPTION&page_size=${O.seededPdx ? 20 : 50}`); if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json(); any = true; const spot = PA.spotOf(a) || PA.live?.px?.[a]?.p; if (!spot) return;
      for (const t of j.results || []) { const p = String(t.market || "").split("-"); if (p.length < 5 || !/^[CP]$/.test(p[4])) continue; const sz = +t.size;
        push({ id: "p" + t.id, src: "Paradex", ts: +t.created_at, a, exp: p[2], k: +p[3], cp: p[4], dir: String(t.side).toLowerCase(), amt: sz, ntl: sz * spot, prem: +t.price * sz, iv: null, block: false }); } }));
    if (any) { O.err.Paradex = ""; O.last.Paradex = O.last.Paradex || 1; O.seededPdx = true; } tick();
  } catch (e) { O.err.Paradex = "erişilemedi"; } status();
}

/* ---- WebSocket'ler: ortak yeniden bağlanma (artan bekleme) ve sessizlik bekçisi ---- */
function retry(name, fn) { if (document.hidden || !O.active) return; const n = O.tries[name] = (O.tries[name] || 0) + 1; clearTimeout(O["rt" + name]); O["rt" + name] = setTimeout(fn, Math.min(30e3, 2e3 * 2 ** Math.min(n - 1, 4))); }
function opened(name) { O.ok[name] = true; O.tries[name] = 0; O.err[name] = null; O.lastMsg[name] = Date.now(); status(); }
function wsDeribit() {
  if (O.ws.Deribit && O.ws.Deribit.readyState <= 1) return;
  try { const ws = O.ws.Deribit = new WebSocket("wss://www.deribit.com/ws/api/v2");
    ws.onopen = () => { opened("Deribit");
      ws.send(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "public/subscribe", params: { channels: ["trades.option.BTC.100ms", "trades.option.ETH.100ms", "trades.option.USDC.100ms"] } }));
      ws.send(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "public/set_heartbeat", params: { interval: 30 } })); };
    ws.onmessage = ev => { O.lastMsg.Deribit = Date.now(); let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.method === "heartbeat" && m.params?.type === "test_request") { ws.send(JSON.stringify({ jsonrpc: "2.0", id: 3, method: "public/test", params: {} })); return; }
      if (m.method !== "subscription") return; (m.params?.data || []).forEach(t => push(fromDeribit(t))); tick(); };
    ws.onclose = () => { if (O.ws.Deribit !== ws) return; O.ok.Deribit = false; status(); retry("Deribit", wsDeribit); };
    ws.onerror = () => { try { ws.close(); } catch { } };
  } catch { O.ok.Deribit = false; retry("Deribit", wsDeribit); }
}
function wsDerive() {
  if (O.ws.Derive && O.ws.Derive.readyState <= 1) return;
  try { const ws = O.ws.Derive = new WebSocket("wss://api.derive.xyz/v3/ws"); let id = 100;
    const hist = (a, n) => ws.send(JSON.stringify({ method: "public/get_trade_history", params: { currency: a, instrument_type: "option", page_size: n }, id: id++ }));
    ws.onopen = () => { opened("Derive");
      ws.send(JSON.stringify({ method: "subscribe", params: { channels: PA.OPT_ASSETS.map(a => `trades.option.${a}`) }, id: 1 }));
      PA.OPT_ASSETS.forEach(a => hist(a, 100));   /* geçmiş işlemler (REST CORS'a takıldığı için WebSocket'ten) */
      clearInterval(O.dvPing); O.dvPing = setInterval(() => { try { if (ws.readyState === 1) hist("BTC", 5); } catch { } }, 25e3); };
    ws.onmessage = ev => { O.lastMsg.Derive = Date.now(); let m; try { m = JSON.parse(ev.data); } catch { return; }
      const list = m.result?.trades || (m.method === "subscription" ? [].concat(m.params?.data?.trades || m.params?.data || []) : []);
      if (list.length) { list.forEach(t => push(fromDerive(t))); tick(); } };
    ws.onclose = () => { if (O.ws.Derive !== ws) return; clearInterval(O.dvPing); O.ok.Derive = false; status(); retry("Derive", wsDerive); };
    ws.onerror = () => { O.err.Derive = "WebSocket açılamadı"; try { ws.close(); } catch { } };
  } catch { O.ok.Derive = false; retry("Derive", wsDerive); }
}
function wsOkx() {
  if (O.ws.OKX && O.ws.OKX.readyState <= 1) return;
  /* OKX yalnızca 8443 portunu kullanır; bazı ağlar bu portu engeller: iki adres sırayla denenir, olmazsa REST (5 sn) devrede */
  const url = ["wss://ws.okx.com:8443/ws/v5/public", "wss://wsaws.okx.com:8443/ws/v5/public", "wss://wseea.okx.com:8443/ws/v5/public"][(O.tries.OKX || 0) % 3];
  try { const ws = O.ws.OKX = new WebSocket(url);
    ws.onopen = () => { opened("OKX"); ws.send(JSON.stringify({ op: "subscribe", args: ["BTC-USD", "ETH-USD", "SOL-USD", "HYPE-USD"].map(f => ({ channel: "option-trades", instType: "OPTION", instFamily: f })) }));
      clearInterval(O.okPing); O.okPing = setInterval(() => { try { ws.send("ping"); } catch { } }, 25e3); };
    ws.onmessage = ev => { O.lastMsg.OKX = Date.now(); if (ev.data === "pong") return; let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.arg?.channel !== "option-trades" || !m.data) return; m.data.forEach(t => push(fromOkx(t))); tick(); };
    ws.onclose = () => { if (O.ws.OKX !== ws) return; O.ok.OKX = false; clearInterval(O.okPing); status(); retry("OKX", wsOkx); };
    ws.onerror = () => { try { ws.close(); } catch { } };
  } catch { O.ok.OKX = false; retry("OKX", wsOkx); }
}
const WS = { Deribit: wsDeribit, Derive: wsDerive, OKX: wsOkx };
function connect() {
  for (const f of Object.values(WS)) f(); restParadex(); if (!O.seeded) { O.seeded = true; Promise.all([restDeribit(), restOkx()]).then(tick); }
  if (!O.timers.length) {
    /* WebSocket'i açılamayan borsa hızlı REST ile yoklanır: opsiyon sekmesi açıkken OKX/Deribit 2 sn, Paradex 3 sn; arka planda 10/20 sn.
       (Paradex WebSocket'i ikili biçimde ve tarayıcıya kapalı; OKX WebSocket'i 8443 portunu kullanır, bazı ağlar engeller.) */
    let sec = 0; O.timers.push(setInterval(() => { if (document.hidden || !O.active) return; sec++; const on = PA.curTab?.() === "opsiyon";
      const due = (k, fast, slow) => { const iv = on ? fast : slow; if (sec % iv) return false; if (O.busy[k]) return false; return true; };
      const run = (k, f) => { O.busy[k] = true; f().then(() => { O.poll[k] = Date.now(); tick(); status(); }).finally(() => { O.busy[k] = false; }); };
      if (!O.ok.Deribit && due("Deribit", 2, 10)) run("Deribit", restDeribit);
      if (!O.ok.OKX && due("OKX", 2, 10)) run("OKX", restOkx);
      if (due("Paradex", 3, 20)) run("Paradex", restParadex); }, 1e3));
    /* bekçi: 90 sn hiç mesaj gelmeyen bağlantı "asılı" sayılır, kapatılıp yeniden açılır */
    O.timers.push(setInterval(() => { if (document.hidden || !O.active) return; for (const [k, f] of Object.entries(WS)) { const w = O.ws[k];
      if (w && w.readyState === 1 && Date.now() - (O.lastMsg[k] || 0) > 90e3) { try { w.close(); } catch { } } else if (!w || w.readyState > 1) f(); } status(); }, 15e3));
  }
}

/* ---------------- arayüz ---------------- */
/* çizim en fazla saniyede bir (her işlemde tablo baştan yazılıp telefonda donma yapmasın) */
let raf = 0, rT = 0, lastR = 0; const tick = () => { if (raf || rT || PA.curTab?.() !== "opsiyon") return; const w = Math.max(0, 1000 - (Date.now() - lastR));
  rT = setTimeout(() => { rT = 0; raf = requestAnimationFrame(() => { raf = 0; lastR = Date.now(); if (PA.curTab?.() === "opsiyon" && !document.hidden) render(); }); }, w); };
const ago = ts => { const s = Math.max(0, Math.round((Date.now() - ts) / 1000)); return s < 60 ? s + " sn" : s < 3600 ? Math.round(s / 60) + " dk" : Math.round(s / 3600) + " sa"; };
const status = () => { const el = $("#olStatus"); if (!el) return;
  el.innerHTML = SRC.map(s => { const on = O.ok[s], lt = O.last[s];
    /* hızlı yoklama son 8 sn içinde başarılıysa "canlı (2–3 sn)" sayılır */
    const fast = !on && O.poll[s] && Date.now() - O.poll[s] < 8e3 && !O.err[s]; const iv = s === "Paradex" ? 3 : 2;
    const txt = on ? "canlı (WebSocket)" : fast ? `canlı (${iv} sn yoklama)` : s === "Derive" && lt ? "yeniden bağlanıyor" : lt ? "yoklama" : O.err[s] || "bağlanıyor";
    return `<span class="pill ${on || fast ? "good" : lt ? "warn" : "bad"}" title="${esc(O.err[s] || (fast ? "WebSocket bu ağda açılamadı; REST ile " + iv + " sn'de bir yenileniyor" : ""))}">● ${s} ${esc(txt)}</span>`; }).join(" "); };
/* gamma rejimi (Deribit açık pozisyonundan, saatlik; data/optdeep.json) */
function regime() { const D = PA.M?.optdeep; if (!D) { if (!O.odReq) { O.odReq = true; PA.getJSON("data/optdeep.json?t=" + Math.floor(Date.now() / 6e5)).then(j => { PA.M.optdeep = PA.M.optdeep || j; tick(); }).catch(() => { }); } return ""; }
  return ["BTC", "ETH"].map(a => { const x = D[a]; if (!x) return ""; const neg = x.gexTotal < 0; const dg = a === "BTC" ? 0 : 1;
    return `<div class="olreg ${neg ? "neg" : "pos"}"><b>${a}: ${neg ? "Negatif gamma" : "Pozitif gamma"}</b> <span class="sub">${PA.big(Math.abs(x.gexTotal))} / %1</span>
      <div class="sub">${neg ? "Piyasa yapıcılar hareketi <b>büyütür</b>: kırılımlar sert olabilir." : "Piyasa yapıcılar hareketi <b>yumuşatır</b>: fiyat büyük kullanım fiyatlarına yapışma eğiliminde."}${x.zeroGamma ? ` Sıfır gamma ${PA.usd(x.zeroGamma, dg)}: fiyat ${x.spot < x.zeroGamma ? "bunun üstüne çıkarsa pozitife" : "bunun altına inerse negatife"} döner.` : ""}</div></div>`; }).join(""); }
function render() {
  status(); const now = Date.now();
  const all = O.trades.slice().sort((x, y) => y.ts - x.ts);
  const exps = [...new Set(all.filter(t => O.filter === "ALL" || t.a === O.filter).map(t => t.exp))].sort((x, y) => expTs(x) - expTs(y));
  const es = $("#olExp"); if (es) { const cur = O.exp || "ALL"; es.innerHTML = `<option value="ALL">Tüm vadeler</option>` + exps.map(e => `<option value="${esc(e)}" ${e === cur ? "selected" : ""}>${esc(e)}</option>`).join(""); if (cur !== "ALL" && !exps.includes(cur)) O.exp = "ALL"; }
  const ok = t => (O.filter === "ALL" || t.a === O.filter) && (O.src === "ALL" || t.src === O.src) && (!O.exp || O.exp === "ALL" || t.exp === O.exp);
  const list = all.filter(t => ok(t) && t.ntl >= O.min).slice(0, 60);
  const rg = $("#olRegime"); if (rg) PA.setHTML(rg, regime());
  /* varlık kartları: son 1 saat yön dengesi + piyasa yapıcı gamma etkisi */
  const win = all.filter(t => now - t.ts < 3600e3 && (O.src === "ALL" || t.src === O.src));
  const ag = $("#olAgg"); if (ag) PA.setHTML(ag, PA.OPT_ASSETS.map(a => { const T = win.filter(t => t.a === a); if (!T.length) return `<div class="olcard"><div class="flex"><b>${a}</b><span class="sub">son 1 sa: işlem yok</span></div></div>`;
    const s = k => T.filter(k).reduce((x, t) => x + t.ntl, 0); const cb = s(t => t.cp === "C" && t.dir === "buy"), ps = s(t => t.cp === "P" && t.dir === "sell"), pb = s(t => t.cp === "P" && t.dir === "buy"), cs = s(t => t.cp === "C" && t.dir === "sell");
    const bull = cb + ps, bear = pb + cs, tot = bull + bear || 1, bp = bull / tot * 100; const gx = T.reduce((x, t) => x + (t.dg || 0), 0); const prem = T.reduce((x, t) => x + t.prem, 0);
    return `<div class="olcard"><div class="flex"><b>${a}</b><span class="sub">son 1 sa · ${T.length} işlem · prim ${PA.big(prem)}</span></div>
      <div class="olbar" title="Yükseliş yönlü ${PA.big(bull)} · düşüş yönlü ${PA.big(bear)}"><i class="up" style="width:${bp.toFixed(1)}%"></i><i class="dn" style="width:${(100 - bp).toFixed(1)}%"></i></div>
      <div class="flex sub" style="font-size:11.5px"><span class="pos">▲ ${Math.round(bp)}% · ${PA.big(bull)}</span><span class="neg">${PA.big(bear)} · ${Math.round(100 - bp)}% ▼</span></div>
      <div class="sub" style="font-size:11.5px;margin-top:3px">Call al ${PA.big(cb)} · Put sat ${PA.big(ps)} | Put al ${PA.big(pb)} · Call sat ${PA.big(cs)}</div>
      <div class="olgx ${gx < 0 ? "neg" : "pos"}">Piyasa yapıcı gamma etkisi: <b>${gx < 0 ? "−" : "+"}${PA.big(Math.abs(gx))}</b> / %1 <span class="sub">${gx < 0 ? "(kısa gamma artıyor: hareketi büyütür)" : "(uzun gamma artıyor: hareketi yumuşatır)"}</span></div></div>`; }).join(""));
  const tp = $("#olTape"); if (!tp) return;
  PA.setHTML(tp, list.length ? `<tr><th>Saat (UTC)</th><th>Kontrat</th><th>İşlem</th><th class="r">Nominal</th><th class="r">Prim</th><th class="r">IV</th><th class="r" title="Piyasa yapıcı tarafındaki gamma değişimi, %1 hareket başına $">Gamma etkisi</th></tr>` + list.map(t => {
    const bull = (t.dir === "buy") === (t.cp === "C"); const big = t.ntl >= 1e6;
    return `<tr class="olr ${bull ? "bu" : "be"}${big ? " big" : ""}"><td class="mono sub">${new Date(t.ts).toISOString().slice(11, 19)}<div><span class="olsrc s-${t.src}">${t.src}</span></div></td>
      <td><b>${esc(t.a)}</b> <span class="olk ${t.cp === "C" ? "c" : "p"}">${t.cp === "C" ? "CALL" : "PUT"}</span> ${PA.num(t.k, 4)}<div class="sub">${esc(t.exp)}${t.block ? ` · <span class="pill">${t.rfq ? "RFQ" : "blok"}</span>` : ""}</div></td>
      <td><span class="pill ${bull ? "good" : "bad"}">${t.dir === "buy" ? "Alış" : "Satış"}</span><div class="sub">${PA.num(t.amt, 2)} adet</div></td>
      <td class="r">${big ? "<b>" : ""}${PA.big(t.ntl)}${big ? "</b>" : ""}</td><td class="r">${PA.big(t.prem)}</td><td class="r">${t.iv ? "%" + PA.num(t.iv, 0) : "—"}</td>
      <td class="r ${t.dg < 0 ? "neg" : "pos"}">${t.g ? (t.dg < 0 ? "−" : "+") + PA.big(Math.abs(t.dg)) : "—"}</td></tr>`; }).join("")
    : `<tr><td class="sub">${Object.values(O.ok).some(Boolean) || O.trades.length ? "Filtreye uyan işlem yok. Tutar filtresini düşür ya da başka varlık seç." : "Bağlanıyor… Borsalara erişilemiyorsa üstte durumu görünür."}</td></tr>`);
  const ls = $("#olLast"); if (ls) ls.textContent = all.length ? `son işlem ${ago(all[0].ts)} önce · ${all.length} işlem hafızada` : "";
}
PA.renderOptLive = render;
function stop() { for (const k of Object.keys(O.ws)) { const w = O.ws[k]; if (w) { w.onclose = null; try { w.close(); } catch { } } O.ok[k] = false; } O.ws = {}; clearInterval(O.dvPing); clearInterval(O.okPing); }
document.addEventListener("visibilitychange", () => { if (document.hidden) { stop(); O.active = false; } });
window.addEventListener("online", () => { if (O.active) { O.tries = {}; connect(); } });
/* bağlantılar yalnızca Opsiyon sekmesi açıkken: sekmeden çıkınca 60 sn sonra kapanır (diğer sekmelerde işlemci ve pil harcamasın) */
let offT = 0; PA.optLiveStart = () => { };
setInterval(() => { const on = PA.curTab?.() === "opsiyon" && !document.hidden;
  if (on) { clearTimeout(offT); offT = 0; if (!O.active) { O.active = true; O.tries = {}; connect(); } }
  else if (O.active && !offT) offT = setTimeout(() => { offT = 0; if (PA.curTab?.() !== "opsiyon") { O.active = false; stop(); } }, 60e3); }, 1000);
setInterval(() => { if (!document.hidden && PA.curTab?.() === "opsiyon") { const ls = $("#olLast"); const t = O.trades.reduce((m, x) => Math.max(m, x.ts), 0); if (ls && t) ls.textContent = `son işlem ${ago(t)} önce · ${O.trades.length} işlem hafızada`; } }, 1000);
document.addEventListener("click", e => {
  const b = e.target.closest("[data-olf]"); if (b) { O.filter = b.dataset.olf; PA.$$("[data-olf]").forEach(x => x.classList.toggle("on", x === b)); render(); }
  const s = e.target.closest("[data-ols]"); if (s) { O.src = s.dataset.ols; PA.$$("[data-ols]").forEach(x => x.classList.toggle("on", x === s)); render(); }
});
document.addEventListener("change", e => { if (e.target.id === "olExp") { O.exp = e.target.value; render(); } if (e.target.id === "olMin") { O.min = +e.target.value; render(); } });
})();
