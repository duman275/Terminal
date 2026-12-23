/* Cybernetic – canlı oranlar: BTC.D, USDT.D, ETH/BTC, HYPE/BTC, HYPE/ETH, HYPE/SOL
   Fiyatlar: Hyperliquid WebSocket allMids (yalnızca Panel ya da Hyperliquid sekmesi açıkken; çıkınca 60 sn sonra kapanır).
   24 sa önce: metaAndAssetCtxs prevDayPx (5 dk). Mini grafik: 1 sa mumlar, 7 gün (10 dk).
   Dominans: CoinGecko /global (dakikada bir) + aradaki sürede canlı BTC/ETH fiyatıyla güncellenir. Çizim en fazla saniyede bir. */
"use strict";
(() => {
const { $, esc } = PA;
const HL = "https://api.hyperliquid.xyz/info";
const COINS = ["BTC", "ETH", "SOL", "HYPE"];
const PAIRS = [["ETH", "BTC"], ["HYPE", "BTC"], ["HYPE", "ETH"], ["HYPE", "SOL"]];
const R = { bbo: {}, px: {}, prev: {}, hist: {}, g: null, gAt: 0, prevAt: 0, histAt: 0, ws: null, wsAt: 0, retry: 3, closeT: null, drawT: null, lastDraw: 0 };
PA.ratios = R;

const post = body => fetch(HL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
const active = () => { const t = PA.curTab?.(); return !document.hidden && (t === "hype" || t === "panel" && PA.ekranda?.("ratioBar") !== false); };   /* kart ekranda değilse veri de inmez */

/* sayı biçimi: 4 anlamlı basamak, Türkçe ondalık */
const sig = v => { if (v == null || !isFinite(v)) return "—"; const d = Math.max(0, Math.min(8, 3 - Math.floor(Math.log10(Math.abs(v))))); return v.toLocaleString("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d }); };
const pct = v => v == null || !isFinite(v) ? "—" : PA.pct(v);

async function loadPrev() {
  if (Date.now() - R.prevAt < 300e3) return; R.prevAt = Date.now();
  try { const [meta, ctx] = await post({ type: "metaAndAssetCtxs" });
    meta.universe.forEach((u, i) => { if (COINS.includes(u.name)) { R.prev[u.name] = +ctx[i].prevDayPx; if (!R.px[u.name]) R.px[u.name] = +ctx[i].midPx || +ctx[i].markPx; } });
  } catch { R.prevAt = Date.now() - 240e3; }
}
async function loadHist() {
  if (Date.now() - R.histAt < 600e3) return; R.histAt = Date.now();
  const end = Date.now(), start = end - 7 * 864e5;
  try { await Promise.all(COINS.map(async c => { const d = await post({ type: "candleSnapshot", req: { coin: c, interval: "1h", startTime: Math.floor(start), endTime: Math.floor(end) } });
    R.hist[c] = d.map(k => [k.t, +k.c]); }));
  } catch { R.histAt = Date.now() - 540e3; }
}
async function loadGlobal() {
  if (Date.now() - R.gAt < 60e3) return; R.gAt = Date.now();
  try { const d = (await (await fetch(PA.CG + "/global", { signal: AbortSignal.timeout(8000) })).json()).data;
    R.g = { total: d.total_market_cap.usd, btcP: d.market_cap_percentage.btc, ethP: d.market_cap_percentage.eth, usdtP: d.market_cap_percentage.usdt, ch: d.market_cap_change_percentage_24h_usd,
      btc: R.px.BTC, eth: R.px.ETH, at: Date.now() };
  } catch { if (!R.g && PA.M.global?.total_market_cap) { const d = PA.M.global; R.g = { total: d.total_market_cap.usd, btcP: d.market_cap_percentage.btc, ethP: d.market_cap_percentage.eth, usdtP: d.market_cap_percentage.usdt, ch: d.market_cap_change_percentage_24h_usd, btc: R.px.BTC, eth: R.px.ETH, at: Date.now(), old: 1 }; } }
}

/* dominans: CoinGecko anındaki değer, sonrasında BTC ve ETH fiyat hareketiyle güncellenir (diğer coinler sabit varsayılır) */
function dom() {
  const g = R.g; if (!g) return null;
  if (!g.btc) g.btc = R.px.BTC; if (!g.eth) g.eth = R.px.ETH;
  const rb = g.btc && R.px.BTC ? R.px.BTC / g.btc : 1, re = g.eth && R.px.ETH ? R.px.ETH / g.eth : 1;
  const btcM = g.total * g.btcP / 100 * rb, ethM = g.total * g.ethP / 100 * re;
  const tot = g.total + g.total * g.btcP / 100 * (rb - 1) + g.total * g.ethP / 100 * (re - 1);
  const usdtM = g.total * g.usdtP / 100;
  const now = { btc: btcM / tot * 100, usdt: usdtM / tot * 100, t1: tot, t2: tot - btcM, t3: tot - btcM - ethM };
  // 24 sa değişim: CoinGecko'nun toplam piyasa değişimi coin fiyatlarıyla tutarsız olabiliyor → bu cihazda biriken gerçek ölçümlerden
  rec(now);
  const H = R.dh, t24 = Date.now() - 864e5; const old24 = H.filter(x => x.t <= t24 + 1800e3).at(-1);
  const d24 = old24 && old24.t >= t24 - 3 * 3600e3 ? { btc: now.btc - old24.btc, usdt: now.usdt - old24.usdt,
    ...Object.fromEntries(["t1", "t2", "t3"].map(k => [k, old24[k] ? (now[k] / 1e6 / old24[k] - 1) * 100 : null])) } : null;
  return { ...now, d24, at: g.at, old: g.old };
}

/* dominans geçmişi: 15 dk'da bir nokta, 8 gün (yalnızca bu cihazda; kişisel veri değil) */
R.dh = (() => { try { return JSON.parse(localStorage.getItem("pa-rt-dom") || "[]"); } catch { return []; } })();
function rec(now) {
  if (!R.g || R.g.old || !isFinite(now.btc)) return; const H = R.dh, last = H.at(-1);
  if (last && Date.now() - last.t < 900e3) return;
  H.push({ t: Date.now(), btc: +now.btc.toFixed(3), usdt: +now.usdt.toFixed(3), t1: Math.round(now.t1 / 1e6), t2: Math.round(now.t2 / 1e6), t3: Math.round(now.t3 / 1e6) }); while (H.length && H[0].t < Date.now() - 8 * 864e5) H.shift();
  try { localStorage.setItem("pa-rt-dom", JSON.stringify(H)); } catch { }
}
function series(a, b) {
  const A = R.hist[a], B = R.hist[b]; if (!A || !B) return null;
  const m = new Map(B.map(k => [k[0], k[1]])); const s = A.filter(k => m.get(k[0])).map(k => [k[0], k[1] / m.get(k[0])]);
  if (R.px[a] && R.px[b]) s.push([Date.now(), R.px[a] / R.px[b]]); return s;
}
/* küçük grafik; id verilirse üzerinde gezinince (telefonda dokununca) o andaki değer + saat gösterilir */
const SP = new Map(); let HV = null;
function spark(s, w = 90, h = 26, n = 24, id = "", fmt = sig) {
  if (!s || s.length < 3) return "";
  const sl = s.slice(-(n + 1)), d = sl.map(k => k[1]); const lo = Math.min(...d), hi = Math.max(...d), rg = hi - lo || 1;
  const pts = d.map((v, i) => `${(i / (d.length - 1) * w).toFixed(1)},${(h - 2 - (v - lo) / rg * (h - 4)).toFixed(1)}`).join(" ");
  const up = d.at(-1) >= d[0];
  if (id) SP.set(id, { sl, w, h, lo, rg, fmt });
  return `<svg class="rtsp" ${id ? `data-sp="${esc(id)}"` : ""} viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="${up ? "var(--good,#16a34a)" : "var(--bad,#dc2626)"}" stroke-width="1.6" points="${pts}"/></svg>`;
}
const MO = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const tm = t => { const d = new Date(+new Date(t) + 108e5); return `${d.getUTCDate()} ${MO[d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC+3`; };
function hover() {
  if (!HV) return; const svg = document.querySelector(`svg.rtsp[data-sp="${CSS.escape(HV.id)}"]`), m = SP.get(HV.id); if (!svg || !m) return;
  const n = m.sl.length, i = Math.max(0, Math.min(n - 1, Math.round(HV.f * (n - 1)))), [t, v] = m.sl[i], now = m.sl[n - 1][1];
  const x = (i / (n - 1) * m.w).toFixed(1), y = (m.h - 2 - (v - m.lo) / m.rg * (m.h - 4)).toFixed(1);
  svg.querySelector(".rthl")?.remove(); const rc = svg.getBoundingClientRect();
  svg.insertAdjacentHTML("beforeend", `<g class="rthl"><line x1="${x}" x2="${x}" y1="0" y2="${m.h}" stroke="var(--ink)" stroke-opacity=".45" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/><ellipse cx="${x}" cy="${y}" rx="${(2.8 * m.w / (rc.width || m.w)).toFixed(2)}" ry="${(2.8 * m.h / (rc.height || m.h)).toFixed(2)}" fill="var(--ink)"/></g>`);
  const box = svg.closest(".rt,.rtbig"); if (!box) return;
  const vEl = box.querySelector(".rtv"), cEl = box.querySelector(".rtc"); if (vEl) vEl.textContent = m.fmt(v);
  if (cEl) { const ch = i < n - 1 && v ? (now / v - 1) * 100 : null; cEl.className = "rtc"; cEl.innerHTML = `<span class="sub">${tm(t)}</span>${ch != null ? ` <span class="${PA.cls(ch)}" title="o andan bu yana">→ ${pct(ch)}</span>` : ""}`; }
}
const hvAt = e => { const svg = e.target.closest?.("svg.rtsp[data-sp]"); if (!svg) return false; const r = svg.getBoundingClientRect();
  HV = { id: svg.dataset.sp, f: Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))) }; hover(); return true; };
const hvOff = () => { HV = null; document.querySelectorAll("#ratioBar .rt").forEach(c => c._h = null); R.lastDraw = 0; draw(); };
/* fare: üzerinde gezinince; dokunmatik: yalnızca kaydırmadan yapılan dokunuşta (kaydırma imleci açmaz) */
let tp = null;
document.addEventListener("pointermove", e => { if (e.pointerType !== "mouse") return; if (!hvAt(e) && HV) hvOff(); });
document.addEventListener("pointerdown", e => { if (e.pointerType === "mouse") { if (!hvAt(e) && HV) hvOff(); return; } tp = { x: e.clientX, y: e.clientY }; });
document.addEventListener("pointerup", e => { if (e.pointerType === "mouse" || !tp) return; const moved = Math.hypot(e.clientX - tp.x, e.clientY - tp.y) > 10; tp = null; if (moved) return;
  if (!hvAt(e) && HV) hvOff(); });
document.addEventListener("pointercancel", () => { tp = null; });
/* telefonda: grafiğe basılı tut (~0,2 sn) → imleç açılır, parmağı sürükledikçe değer değişir (bu sırada satır kaymaz).
   Hemen kaydırılırsa normal kaydırma olur. */
let lp = null;
document.addEventListener("touchstart", e => { const svg = e.target.closest?.("svg.rtsp[data-sp]"); if (!svg || e.touches.length > 1) { lp = null; return; }
  const t = e.touches[0]; lp = { x: t.clientX, y: t.clientY, on: false, svg };
  lp.tm = setTimeout(() => { if (!lp) return; lp.on = true; try { navigator.vibrate?.(8); } catch { } hvAt({ target: lp.svg, clientX: lp.x }); }, 220); }, { passive: true });
document.addEventListener("touchmove", e => { if (!lp) return; const t = e.touches[0];
  if (lp.on) { e.preventDefault(); const svg = HV && document.querySelector(`svg.rtsp[data-sp="${CSS.escape(HV.id)}"]`); if (svg) hvAt({ target: svg, clientX: t.clientX }); return; }
  if (Math.hypot(t.clientX - lp.x, t.clientY - lp.y) > 8) { clearTimeout(lp.tm); lp = null; } }, { passive: false });
document.addEventListener("touchend", () => { if (lp) { clearTimeout(lp.tm); lp = null; } });
document.addEventListener("touchcancel", () => { if (lp) { clearTimeout(lp.tm); lp = null; } });
document.addEventListener("contextmenu", e => { if (e.target.closest?.("svg.rtsp")) e.preventDefault(); });
function pairData(a, b) {
  const v = R.px[a] && R.px[b] ? R.px[a] / R.px[b] : null;
  const p0 = R.prev[a] && R.prev[b] ? R.prev[a] / R.prev[b] : null;
  const s = series(a, b); const w0 = s?.[0]?.[1];
  return { v, ch: v && p0 ? (v / p0 - 1) * 100 : null, ch7: v && w0 ? (v / w0 - 1) * 100 : null, s };
}

const tile = (name, val, ch, sp, sub) => `<div class="rtn">${esc(name)}</div><div class="rtv">${val}</div>
  ${sub ? `<div class="rtc">${sub}</div>` : `<div class="rtc ${PA.cls(ch)}">${pct(ch)}<span class="sub"> 24 sa</span></div>`}${sp || ""}`;

function drawPanel() {
  if (PA.curTab?.() && PA.curTab() !== "panel") return; const el = $("#ratioBar"); if (!el || el.firstChild && PA.ekranda?.("ratioBar") === false || el.offsetParent === null) return;
  const D = dom(); const live = R.ws?.readyState === 1 && Date.now() - R.wsAt < 15e3;
  const domTile = (k, n) => tile(n, D ? "%" + D[k].toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—", null,
    R.dh.length > 2 ? spark([...R.dh.map(x => [x.t, x[k]]), [Date.now(), D?.[k]]].filter(x => x[1] != null), 90, 26, 96, n, v => "%" + v.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : "",
    D?.d24 ? `<span class="${PA.cls(D.d24[k])}">${D.d24[k] >= 0 ? "+" : ""}${D.d24[k].toLocaleString("tr-TR", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} puan</span><span class="sub"> 24 sa</span>` : `<span class="sub">24 sa: ölçülüyor</span>`);
  const totTile = (k, n) => tile(n, D ? PA.big(D[k]) : "—", null,
    R.dh.filter(x => x[k]).length > 2 ? spark([...R.dh.filter(x => x[k]).map(x => [x.t, x[k]]), [Date.now(), D?.[k] / 1e6]].filter(x => x[1]), 90, 26, 96, n, v => PA.big(v * 1e6)) : "",
    D?.d24?.[k] != null ? `<span class="${PA.cls(D.d24[k])}">${pct(D.d24[k])}</span><span class="sub"> 24 sa</span>` : `<span class="sub">${{ t1: "tüm kripto", t2: "BTC hariç", t3: "BTC+ETH hariç" }[k]}</span>`);
  const head = `<h2 style="margin:0">Piyasa ve oranlar <span class="livedot ${live ? "" : "warn"}"></span></h2><span class="sub">${live ? "canlı · Hyperliquid" : "bağlanıyor…"}${D ? ` · dominans CoinGecko ${PA.ago ? PA.ago(D.at) : ""}${D.old ? " (eski)" : ""} + canlı fiyat` : ""}</span>`;
  const tiles = [totTile("t1", "TOTAL"), totTile("t2", "TOTAL2"), totTile("t3", "TOTAL3"), domTile("btc", "BTC.D"), domTile("usdt", "USDT.D"),
    ...PAIRS.map(([a, b]) => { const p = pairData(a, b); return tile(`${a}/${b}`, sig(p.v), p.ch, spark(p.s, 90, 26, 24, `${a}/${b}`)); })];
  /* yerinde güncelle: kayan satır yeniden kurulmaz (telefonda kaydırma konumu korunur, titreme olmaz); yalnızca değişen kutucuğun içi yazılır */
  const row = el.querySelector(":scope > .rtrow");
  if (!row || row.children.length !== tiles.length) { el.innerHTML = `<div class="flex rthd">${head}</div><div class="rtrow mt">${tiles.map(t => `<div class="rt">${t}</div>`).join("")}</div>`; return; }
  const hd = el.querySelector(":scope > .rthd"); if (hd && hd._h !== head) { hd._h = head; hd.innerHTML = head; }
  tiles.forEach((t, i) => { const c = row.children[i]; if (c._h !== t) { c._h = t; c.innerHTML = t; } });
}

function drawHype() {
  if (PA.curTab?.() && PA.curTab() !== "hype") return; const el = $("#hyRatios"); if (!el || el.offsetParent === null) return;
  const hp = R.px.HYPE;
  el.innerHTML = `<div class="flex"><h2 style="margin:0">HYPE oranları <span class="livedot ${R.ws?.readyState === 1 ? "" : "warn"}"></span></h2><span class="sub">HYPE dolar dışında piyasaya göre güçlü mü?</span></div>
    <div class="rtgrid mt">${[["HYPE", "BTC"], ["HYPE", "ETH"], ["HYPE", "SOL"]].map(([a, b]) => { const p = pairData(a, b);
      return `<div class="rtbig"><div class="flex"><b>${a}/${b}</b><span class="rtv">${sig(p.v)}</span></div>
        <div class="sub rtc"><span class="${PA.cls(p.ch)}">${pct(p.ch)}</span> 24 sa · <span class="${PA.cls(p.ch7)}">${pct(p.ch7)}</span> 7 gün</div>
        ${spark(p.s, 300, 70, 168, `hy-${a}/${b}`).replace('class="rtsp"', 'class="rtsp big"')}
        <div class="sub">1 HYPE = ${sig(p.v)} ${b}${R.px[b] && hp ? ` · 1 ${b} = ${sig(R.px[b] / hp)} HYPE` : ""}</div></div>`; }).join("")}</div>
    <p class="sub mt">Oran yükseliyorsa HYPE, ${"BTC/ETH/SOL"}'a göre daha iyi performans gösteriyor. Fiyatlar Hyperliquid'den saniyelik; grafik son 7 gün (1 sa). Grafiğe basılı tutup parmağını kaydır: o saatteki oran görünür.</p>`;
}

function draw() {
  const now = Date.now(); if (now - R.lastDraw < 1000) { if (!R.drawT) R.drawT = setTimeout(() => { R.drawT = null; draw(); }, 1000 - (now - R.lastDraw)); return; }
  R.lastDraw = now; try { drawPanel(); drawHype(); hover(); } catch (e) { console.error(e); }
}

function open() {
  clearTimeout(R.closeT); R.closeT = null;
  if (R.ws && R.ws.readyState <= 1) return;
  let ws; try { ws = R.ws = new WebSocket("wss://api.hyperliquid.xyz/ws"); } catch { return; }
  ws.onopen = () => { R.retry = 3; ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "allMids" } })); for (const c of COINS) ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "bbo", coin: c } }));
    ws._ping = setInterval(() => { try { ws.send('{"method":"ping"}'); } catch { } }, 30e3); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } const t = Date.now();
    if (m.channel === "bbo") { const q = m.data?.bbo, c = m.data?.coin; if (q?.[0] && q?.[1] && COINS.includes(c)) { R.px[c] = (+q[0].px + +q[1].px) / 2; R.bbo[c] = t; R.wsAt = t; draw(); } return; }
    if (m.channel !== "allMids") return;
    const md = m.data?.mids || {}; for (const c of COINS) if (md[c] && t - (R.bbo[c] || 0) > 5000) R.px[c] = +md[c]; R.wsAt = t; draw(); };
  ws.onclose = () => { clearInterval(ws._ping); if (R.ws === ws) R.ws = null; if (active()) { setTimeout(() => active() && open(), R.retry * 1000); R.retry = Math.min(60, R.retry * 2); } };
  ws.onerror = () => { try { ws.close(); } catch { } };
}
function close() { if (R.ws) { try { R.ws.close(); } catch { } R.ws = null; } }

async function tick() {
  if (!active()) { if (R.ws && !R.closeT) R.closeT = setTimeout(() => { R.closeT = null; if (!active()) close(); }, PA.curTab?.() === "panel" && !document.hidden ? 5e3 : 60e3); return; }
  open(); await Promise.all([loadPrev(), loadHist(), loadGlobal()]); draw();
}
setInterval(tick, 5000);
document.addEventListener("DOMContentLoaded", () => PA.ekranaGelince?.("ratioBar", () => { drawPanel(); tick(); }, tick));
document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
const wrap = k => PA.hookView(k, () => { const v = PA.views[k]; if (v) PA.views[k] = (...a) => { const r = v(...a); setTimeout(tick, 0); return r; }; });
wrap("panel"); wrap("hype");
setTimeout(tick, 1500);
})();
