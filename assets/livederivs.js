/* Quantico – anlık türev katmanı (Likidasyonlar sekmesi, Coinalyze kartının üstünde)
   Doğrudan borsalardan (tarayıcıdan, anahtarsız):
   - Açık pozisyon, fonlama (8 saate normalize, yıllık), vadeli primi/bazis, sonraki fonlama: Binance, Bybit, OKX, Hyperliquid (5 sn)
   - Anlık likidasyonlar: Binance, Bybit, OKX (WebSocket)
   - CVD: vadeli (Binance, Bybit, OKX, Hyperliquid) ve spot (Binance, Coinbase, Bybit) ayrı; ayrışma sinyali */
"use strict";
(() => {
const { $, esc } = PA;
const SYM = { BTC: { bn: "BTCUSDT", ok: "BTC-USDT-SWAP", cb: "BTC-USD" }, ETH: { bn: "ETHUSDT", ok: "ETH-USDT-SWAP", cb: "ETH-USD" }, SOL: { bn: "SOLUSDT", ok: "SOL-USDT-SWAP", cb: "SOL-USD" },
  HYPE: { bn: "HYPEUSDT", ok: "HYPE-USDT-SWAP" }, SPX: { bn: "SPXUSDT", ok: "SPX-USDT-SWAP" } };
const X = PA.ldv = PA.ldv || { coin: null, v: {}, oiHist: [], liq: [], cvd: { perp: 0, spot: 0 }, cvdS: [], ws: {}, st: {}, ct: 0 };
const coin = () => (PA.dd && PA.dd.coin) || "BTC";
const POST = b => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
async function poll() {
  const c = coin(); const s = SYM[c]; if (!s) return; const now = Date.now();
  const tasks = {
    "Binance": async () => { const [p, o] = await Promise.all([PA.getJSON(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${s.bn}`), PA.getJSON(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${s.bn}`)]);
      return { oi: +o.openInterest * +p.markPrice, f8: +p.lastFundingRate, prem: (+p.markPrice / +p.indexPrice - 1), next: +p.nextFundingTime, px: +p.markPrice }; },
    "Bybit": async () => { const d = await PA.getJSON(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${s.bn}`); const t = d.result.list[0];
      return { oi: +t.openInterestValue, f8: +t.fundingRate * 8 / (+t.fundingIntervalHour || 8), prem: (+t.markPrice / +t.indexPrice - 1), next: +t.nextFundingTime, px: +t.markPrice, vol: +t.turnover24h }; },
    "OKX": async () => { const [o, f, m] = await Promise.all([PA.getJSON(`https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=${s.ok}`), PA.getJSON(`https://www.okx.com/api/v5/public/funding-rate?instId=${s.ok}`), PA.getJSON(`https://www.okx.com/api/v5/public/mark-price?instType=SWAP&instId=${s.ok}`)]);
      const fr = f.data[0]; const per = (+fr.nextFundingTime - +fr.fundingTime) / 36e5 || 8;
      return { oi: +o.data[0].oiUsd, f8: +fr.fundingRate * 8 / per, next: +fr.fundingTime, px: +m.data[0].markPx }; },
    "Hyperliquid": async () => { if (!X.hlAt || now - X.hlAt > 4000) { X.hl = await PA.getJSON("https://api.hyperliquid.xyz/info", POST({ type: "metaAndAssetCtxs" })); X.hlAt = now; }
      const [m, ctx] = X.hl; const i = m.universe.findIndex(u => u.name === c); if (i < 0) throw 0; const k = ctx[i];
      return { oi: +k.openInterest * +k.markPx, f8: +k.funding * 8, prem: +k.premium, next: Math.ceil(now / 36e5) * 36e5, px: +k.markPx, vol: +k.dayNtlVlm }; },
  };
  await Promise.all(Object.entries(tasks).map(async ([n, f]) => { try { X.v[n] = { ...(await f()), at: now }; X.st[n] = true; } catch { X.st[n] = false; } }));
  const tot = Object.values(X.v).filter(v => now - v.at < 60e3).reduce((a, v) => a + (v.oi || 0), 0);
  if (tot) { X.oiHist.push([now, tot]); X.oiHist = X.oiHist.filter(x => now - x[0] < 3 * 3600e3); }
}
function liqAdd(src, side, usd, px) { if (!(usd > 0)) return; X.liq.unshift({ t: Date.now(), src, side, usd, px }); if (X.liq.length > 300) X.liq.length = 300; }
function cvdAdd(kind, buy, usd) { const d = buy ? usd : -usd; X.cvd[kind] += d; const now = Date.now(); const b = Math.floor(now / 60e3) * 60e3; let k = X.cvdS[X.cvdS.length - 1];
  if (!k || k.t !== b) { k = { t: b, perp: X.cvd.perp, spot: X.cvd.spot, dp: 0, ds: 0 }; X.cvdS.push(k); if (X.cvdS.length > 240) X.cvdS.shift(); } k.perp = X.cvd.perp; k.spot = X.cvd.spot; k[kind === "perp" ? "dp" : "ds"] += d; }
function sock(name, url, onopen, onmsg, ping) {
  if (X.ws[name] && X.ws[name].readyState <= 1) return;
  try { const ws = X.ws[name] = new WebSocket(url); ws.onopen = () => { X.st["ws:" + name] = true; onopen && onopen(ws); if (ping) ws._p = setInterval(() => { try { ws.send(ping); } catch { } }, 20000); };
    ws.onmessage = e => { if (e.data === "pong") return; let m; try { m = JSON.parse(e.data); } catch { return; } onmsg(m); };
    ws.onclose = () => { clearInterval(ws._p); X.st["ws:" + name] = false; if (X.ws[name] === ws) { X.ws[name] = null; setTimeout(() => { if (active()) connect(); }, 6000); } };
    ws.onerror = () => { try { ws.close(); } catch { } };
  } catch { }
}
const active = () => PA.curTab?.() === "likid" && !document.hidden;
function stopAll() { for (const k of Object.keys(X.ws)) { const w = X.ws[k]; X.ws[k] = null; if (w) { w.onclose = null; clearInterval(w._p); try { w.close(); } catch { } } } }
async function connect() {
  const c = coin(); const s = SYM[c]; if (!s) return; const b = s.bn.toLowerCase();
  if (!X.ct || X.ctCoin !== c) { try { const d = await PA.getJSON(`https://www.okx.com/api/v5/public/instruments?instType=SWAP&instId=${s.ok}`); X.ct = +d.data[0].ctVal; X.ctCoin = c; } catch { X.ct = 0; } }
  sock("bnf", `wss://fstream.binance.com/market/stream?streams=${b}@aggTrade/${b}@forceOrder`, null, m => { const d = m.data; if (!d) return;
    if (d.e === "aggTrade") cvdAdd("perp", !d.m, +d.p * +d.q); else if (d.e === "forceOrder") liqAdd("Binance", d.o.S === "SELL" ? "long" : "short", +d.o.ap * +d.o.z || +d.o.p * +d.o.q, +d.o.ap); });
  sock("bns", `wss://stream.binance.com:9443/ws/${b}@aggTrade`, null, d => { if (d.e === "aggTrade") cvdAdd("spot", !d.m, +d.p * +d.q); });
  sock("byf", "wss://stream.bybit.com/v5/public/linear", ws => ws.send(JSON.stringify({ op: "subscribe", args: [`publicTrade.${s.bn}`, `allLiquidation.${s.bn}`] })), m => {
    const tp = String(m.topic || ""); if (tp.startsWith("publicTrade")) (m.data || []).forEach(x => cvdAdd("perp", x.S === "Buy", +x.p * +x.v));
    else if (tp.startsWith("allLiquidation")) (m.data || []).forEach(x => liqAdd("Bybit", x.S === "Buy" ? "long" : "short", +x.p * +x.v, +x.p)); }, '{"op":"ping"}');
  sock("bys", "wss://stream.bybit.com/v5/public/spot", ws => ws.send(JSON.stringify({ op: "subscribe", args: [`publicTrade.${s.bn}`] })), m => { if (String(m.topic || "").startsWith("publicTrade")) (m.data || []).forEach(x => cvdAdd("spot", x.S === "Buy", +x.p * +x.v)); }, '{"op":"ping"}');
  sock("ok", "wss://ws.okx.com:8443/ws/v5/public", ws => ws.send(JSON.stringify({ op: "subscribe", args: [{ channel: "trades", instId: s.ok }, { channel: "liquidation-orders", instType: "SWAP" }] })), m => {
    const ch = m.arg?.channel; if (ch === "trades") (m.data || []).forEach(x => cvdAdd("perp", x.side === "buy", +x.px * +x.sz * (X.ct || 0)));
    else if (ch === "liquidation-orders") (m.data || []).forEach(x => { if (x.instId !== s.ok) return; (x.details || []).forEach(d => liqAdd("OKX", d.posSide === "long" || d.side === "sell" ? "long" : "short", +d.bkPx * +d.sz * (X.ct || 0), +d.bkPx)); }); }, "ping");
  sock("hl", "wss://api.hyperliquid.xyz/ws", ws => ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "trades", coin: c } })), m => { if (m.channel === "trades") (m.data || []).forEach(x => cvdAdd("perp", x.side === "B", +x.px * +x.sz)); }, '{"method":"ping"}');
  if (s.cb) sock("cb", "wss://ws-feed.exchange.coinbase.com", ws => ws.send(JSON.stringify({ type: "subscribe", product_ids: [s.cb], channels: ["matches"] })), m => { if (m.type === "match") cvdAdd("spot", m.side === "sell", +m.price * +m.size); });
}
function render() {
  const el = $("#ldBox"); if (!el) return; const c = coin(); const now = Date.now();
  const vs = Object.entries(X.v).filter(([, v]) => now - v.at < 60e3); const tot = vs.reduce((a, [, v]) => a + (v.oi || 0), 0);
  const wf = tot ? vs.reduce((a, [, v]) => a + (v.f8 || 0) * (v.oi || 0), 0) / tot : null;
  const h1 = X.oiHist.find(x => now - x[0] <= 3600e3); const oiCh = h1 && tot ? (tot / h1[1] - 1) * 100 : null; const since = X.oiHist[0];
  const L = w => X.liq.filter(x => now - x.t < w); const l5 = L(300e3), l60 = L(3600e3); const sum = (a, sd) => a.filter(x => x.side === sd).reduce((s, x) => s + x.usd, 0);
  const cv = X.cvdS; const back = m => cv.find(k => now - k.t <= m * 60e3) || cv[0]; const d = (m, k) => cv.length ? cv[cv.length - 1][k] - (back(m)?.[k] ?? 0) : 0;
  const p5 = d(5, "perp"), s5 = d(5, "spot"), p60 = d(60, "perp"), s60 = d(60, "spot");
  const div = Math.abs(p60) + Math.abs(s60) < 1e5 ? "Yeterli veri bekleniyor" : p60 > 0 && s60 < 0 ? "Vadeli alıyor, spot satıyor: kaldıraçlı yükseliş (kırılgan)" : p60 < 0 && s60 > 0 ? "Spot alıyor, vadeli satıyor: sağlıklı birikim / short'lar baskıda" : p60 > 0 && s60 > 0 ? "Hem spot hem vadeli alıcı: güçlü talep" : "Hem spot hem vadeli satıcı: güçlü baskı";
  const cd = ms => { const s = Math.max(0, Math.round((ms - now) / 1000)); return s > 3600 ? Math.floor(s / 3600) + " sa " + Math.floor(s % 3600 / 60) + " dk" : Math.floor(s / 60) + " dk " + s % 60 + " sn"; };
  el.__set = `<div class="flex"><b>${esc(c)} · anlık</b><span class="sub">${["Binance", "Bybit", "OKX", "Hyperliquid"].map(n => `${PA.exDot ? PA.exDot(n) : ""}${n} ${X.st[n] ? "●" : "○"}`).join(" ")}</span></div>
    <div class="grid g4 mt">
      <div class="stat"><div class="k">Açık pozisyon (4 borsa, canlı)</div><div class="v sm">${PA.big(tot)}</div><div class="d">1 saat <span class="${PA.cls(oiCh)}">${oiCh != null ? PA.pct(oiCh, 2) : "birikiyor"}</span>${since ? " · açılıştan " + PA.pct((tot / since[1] - 1) * 100, 2) : ""}</div></div>
      <div class="stat"><div class="k">Fonlama (8 saat, OI ağırlıklı)</div><div class="v sm ${PA.cls(wf)}">${wf != null ? "%" + PA.num(wf * 100, 4) : "—"}</div><div class="d">yıllık ~%${wf != null ? PA.num(wf * 3 * 365 * 100, 1) : "—"} · ${wf > 0 ? "long'lar ödüyor" : "short'lar ödüyor"}</div></div>
      <div class="stat"><div class="k">Likidasyon 5 dk / 1 saat</div><div class="v sm">${PA.big(sum(l5, "long") + sum(l5, "short"))} / ${PA.big(sum(l60, "long") + sum(l60, "short"))}</div><div class="d"><span class="neg">long ${PA.big(sum(l60, "long"))}</span> · <span class="pos">short ${PA.big(sum(l60, "short"))}</span></div></div>
      <div class="stat"><div class="k">CVD 5 dk (vadeli / spot)</div><div class="v sm"><span class="${PA.cls(p5)}">${PA.big(p5)}</span> / <span class="${PA.cls(s5)}">${PA.big(s5)}</span></div><div class="d">1 saat: ${PA.big(p60)} / ${PA.big(s60)}</div></div></div>
    <p class="mt"><b>Akış okuması:</b> ${div}.</p>
    <div class="scroll mt"><table class="compact" style="min-width:560px"><tr><th>Borsa</th><th class="r">Açık pozisyon</th><th class="r">Fonlama 8s</th><th class="r">Yıllık</th><th class="r">Vadeli primi</th><th class="r">Sonraki fonlama</th><th class="r">Fiyat</th></tr>
      ${vs.sort((a, b) => b[1].oi - a[1].oi).map(([n, v]) => `<tr><td>${PA.exDot ? PA.exDot(n) : ""}${esc(n)}</td><td class="r">${PA.big(v.oi)} <span class="sub">%${PA.num(v.oi / tot * 100, 0)}</span></td><td class="r ${PA.cls(v.f8)}">%${PA.num(v.f8 * 100, 4)}</td><td class="r ${PA.cls(v.f8)}">%${PA.num(v.f8 * 3 * 365 * 100, 1)}</td>
        <td class="r ${PA.cls(v.prem)}">${v.prem != null ? "%" + PA.num(v.prem * 100, 3) : "—"}</td><td class="r sub">${v.next ? cd(v.next) : "—"}</td><td class="r">${PA.usd(v.px)}</td></tr>`).join("") || '<tr><td colspan="7" class="sub">Borsalara bağlanılıyor…</td></tr>'}</table></div>
    <div class="grid g2 mt"><div><h3>CVD · sekme açıldığından beri (1 dk)</h3>${cv.length > 2 ? `<div id="ldCvd"></div>` : '<p class="sub">Akış birikiyor…</p>'}</div>
      <div><h3>Anlık likidasyonlar</h3><div class="scroll" style="max-height:220px;overflow:auto"><table class="compact">${X.liq.slice(0, 30).map(x => `<tr><td class="sub">${new Date(x.t).toLocaleTimeString("tr-TR")}</td><td>${PA.exDot ? PA.exDot(x.src) : ""}${esc(x.src)}</td><td class="${x.side === "long" ? "neg" : "pos"}">${x.side} likide</td><td class="r">${PA.usd(x.px)}</td><td class="r"><b>${PA.big(x.usd)}</b></td></tr>`).join("") || '<tr><td class="sub">Henüz likidasyon yok</td></tr>'}</table></div></div></div>
    <p class="sub">Doğrudan borsalardan: açık pozisyon/fonlama/prim 5 sn'de bir, işlemler ve likidasyonlar anlık. Fonlama farklı periyotları 8 saate çevrilir (Hyperliquid saatlik × 8). Vadeli primi: işaret fiyatının endeks (spot) fiyatına farkı; pozitif ve büyükse kaldıraçlı long talebi yüksek. Spot CVD: Binance, Bybit${SYM[c]?.cb ? ", Coinbase" : ""}.</p>`;
  if (cv.length > 2 && $("#ldCvd")) PA.lineChart($("#ldCvd"), [{ name: "Vadeli", data: cv.map(k => [k.t, k.perp]), color: "#2563eb", w: 1.8 }, { name: "Spot", data: cv.map(k => [k.t, k.spot]), color: "#f97316", w: 1.8 }],
    { fmt: v => { const a = Math.abs(v); return (v < 0 ? "-" : "") + (a >= 1e9 ? PA.num(a / 1e9, 1) + "Mr" : a >= 1e6 ? PA.num(a / 1e6, 0) + "Mn" : PA.num(a / 1e3, 0) + "B"); }, h: 170, endLabels: true });
}
let timer = 0, rt = 0;
function start() {
  const c = coin(); if (X.coin !== c) { stopAll(); X.coin = c; X.v = {}; X.oiHist = []; X.liq = []; X.cvd = { perp: 0, spot: 0 }; X.cvdS = []; X.ct = 0; }
  connect(); poll().then(render);
  if (!timer) timer = setInterval(() => { if (!active()) { stopAll(); clearInterval(timer); clearInterval(rt); timer = rt = 0; return; } if (X.coin !== coin()) start(); poll().then(render); }, 5000);
  if (!rt) rt = setInterval(() => { if (active() && !PA.editing?.()) render(); }, 1000);
}
document.addEventListener("click", e => { if (e.target.closest("[data-ddc]")) setTimeout(start, 50); });
const base = PA.views.likid;
PA.views.likid = () => { base(); start(); };
})();
