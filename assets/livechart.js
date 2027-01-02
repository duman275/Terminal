/* Quantico – ortak canlı grafik ve birleşik (agg) emir defteri
   PA.liveChart({ key, el, tab, coin, bybit, okx, digits }): Hyperliquid mumları (candleSnapshot) + Hyperliquid, Bybit ve OKX
     işlemleriyle anlık güncellenen son mum; 1 dk…1 gün; alış/satış hacim çubukları.
   PA.aggBook({ key, el, tab, coin, bybit, okx, digits }): Hyperliquid perp (l2Book), Bybit spot (orderbook.50) ve OKX spot (books5)
     emirleri fiyat kademesinde birleştirilir; her kademede borsa payı renkli çubuk, borsa bazında en iyi alış/satış ve derinlik. */
"use strict";
(() => {
/* tema renkleri önbelleği: getComputedStyle tarayıcıyı stil hesabına zorlar; her çizimde değil, tema değişince ya da 3 sn'de bir okunur */
let TC = null, TCk = "", TCat = 0;
const themeC = () => { const d = document.documentElement, key = (d.getAttribute("data-theme") || "") + "|" + d.className, now = performance.now();
  if (TC && key === TCk && now - TCat < 3000) return TC; const css = getComputedStyle(d), g = (n, f) => css.getPropertyValue(n).trim() || f;
  TC = { ink: g("--ink", "#111"), mut: g("--muted", "#888"), line: g("--line", "#ddd"), bg: g("--bg", "#fff"), panel: g("--panel", "") || g("--bg", "#fff") }; TCk = key; TCat = now; return TC; };

const { $ } = PA;
const HL = "https://api.hyperliquid.xyz/info";
const VC = new Proxy({}, { get: (_, k) => PA.exColor(k) });
const RES = { "1m": [60e3, "1 dk", 1], "5m": [300e3, "5 dk", 2], "15m": [900e3, "15 dk", 5], "1h": [3600e3, "1 saat", 17], "4h": [14400e3, "4 saat", 67], "1d": [864e5, "1 gün", 400], "1w": [7 * 864e5, "1 hafta", 1100] };
function sock(store, name, url, onopen, onmsg, ping, alive) {
  if (store[name] && store[name].readyState <= 1) return; if (alive && !alive()) return;   /* sekme kapandıysa açma */
  const bo = store.__bo || (store.__bo = {}); if (bo[name] && bo[name].at > Date.now()) return;   /* engelli sunucu: bekleme dolmadan deneme */
  try { const ws = store[name] = new WebSocket(url);
    ws.onopen = () => { ws.ok = true; onopen(ws); if (ping) ws._p = setInterval(() => { try { ws.send(ping); } catch { } }, 20000); };
    ws.onmessage = ev => { if (ev.data === "pong") return; let m; try { m = (x => x && x.stream && x.data !== undefined ? x.data : x)(JSON.parse(ev.data)); } catch { return; } onmsg(m); };
    /* yeniden bağlanma: açılan bağlantı koparsa 5 sn; hiç açılamayan (engelli ağ) sunucuda bekleme artar (5→120 sn), açılınca sıfırlanır */
    ws.onclose = () => { clearInterval(ws._p); if (store[name] === ws) { store[name] = null; const d = ws.ok ? 5000 : Math.min(120e3, ((bo[name] && bo[name].d) || 2500) * 2); bo[name] = ws.ok ? null : { d, at: Date.now() + d - 50 }; if (alive()) setTimeout(() => alive() && sock(store, name, url, onopen, onmsg, ping, alive), d); } };
    ws.onerror = () => { try { ws.close(); } catch { } };
  } catch { }
}
const closeAll = store => { for (const k of Object.keys(store)) { if (k === "__bo") continue; const w = store[k]; store[k] = null; if (w) { w.onclose = null; clearInterval(w._p); try { w.close(); } catch { } } } };

/* ---------------- ortak mum grafiği + indikatörler ----------------
   PA.drawCandles(canvas, candles[{t,o,h,l,c,v,buy?,sell?}], { digits, res, levels:[{p,c,l}], show? })
   İndikatörler (tüm grafiklerde ortak seçim, bu cihazda saklanır): Hacim, SMA 20/50/200, EMA 21, Bollinger (20,2), RSI (14), MACD (12,26,9). */
const IND = { vol: "Hacim", sma20: "SMA 20", sma50: "SMA 50", sma200: "SMA 200", ema21: "EMA 21", bb: "Bollinger", rsi: "RSI", macd: "MACD" };
const IKEY = "pa-ind"; let ISEL = (() => { try { return new Set(JSON.parse(localStorage.getItem(IKEY)) || ["vol", "sma20", "sma50", "rsi"]); } catch { return new Set(["vol", "sma20", "sma50", "rsi"]); } })();
PA.indSel = () => ISEL;
PA.indBar = key => `<div class="seg seg-sm" style="flex-wrap:wrap">${Object.entries(IND).map(([k, l]) => `<button data-ind="${k}" data-indk="${key || ""}" class="${ISEL.has(k) ? "on" : ""}">${l}</button>`).join("")}</div>`;
const IND_CB = new Set(); PA.onInd = f => IND_CB.add(f); PA.offInd = f => IND_CB.delete(f);
document.addEventListener("click", e => { const b = e.target.closest("[data-ind]"); if (!b) return; const k = b.dataset.ind; ISEL.has(k) ? ISEL.delete(k) : ISEL.add(k);
  try { localStorage.setItem(IKEY, JSON.stringify([...ISEL])); } catch { } document.querySelectorAll(`[data-ind="${k}"]`).forEach(x => x.classList.toggle("on", ISEL.has(k))); IND_CB.forEach(f => { try { f(); } catch { } }); });
const sma = (a, n) => a.map((_, i) => i + 1 < n ? null : a.slice(i + 1 - n, i + 1).reduce((s, x) => s + x, 0) / n);
const ema = (a, n) => { const k = 2 / (n + 1); let e = null; return a.map((x, i) => { if (i + 1 < n) return null; if (e == null) e = a.slice(0, n).reduce((s, v) => s + v, 0) / n; else e = x * k + e * (1 - k); return e; }); };
const rsiF = (a, n = 14) => { const out = a.map(() => null); let g = 0, l = 0; for (let i = 1; i < a.length; i++) { const d = a[i] - a[i - 1]; const up = Math.max(d, 0), dn = Math.max(-d, 0);
  if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; out[i] = l ? 100 - 100 / (1 + g / l) : 100; } } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; out[i] = l ? 100 - 100 / (1 + g / l) : 100; } } return out; };
const DFU = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" });
const DFW = new Intl.DateTimeFormat("tr-TR", { month: "short", year: "numeric", timeZone: "Europe/Istanbul" });
const TFU = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
PA.drawCandles = (cv, all, o = {}) => {
  const U = o.pf || PA.usd;   /* fiyat biçimi (ör. BIST için ₺) */
  if (!cv || !all || all.length < 2) return; cv._last = [all, o];
  const Z = cv._z || (cv._z = { show: null, end: 0, len: 0 });
  if (Z.res !== o.res) { Z.show = null; Z.end = 0; Z.len = 0; Z.res = o.res; Z.y = null; }   /* zaman aralığı değişince yakınlaştırma sıfırlanır */
  if (Z.end > 0 && Z.len && all.length > Z.len) Z.end += all.length - Z.len; Z.len = all.length;   /* geçmişe bakarken yeni mum gelince görünüm yerinde kalsın */
  const baseCount = Math.min(150, Math.max(42, Math.floor(((cv.clientWidth || 340) - 68) / 4)));
  const show = Math.min(all.length, Math.max(12, Z.show || o.show || baseCount)); Z.end = Math.max(0, Math.min(all.length - show, Z.end));
  const off = all.length - show - Z.end; const C = all.slice(off, off + show);
  const cl = all.map(k => k.c); const I = ISEL;
  const ov = []; if (I.has("sma20")) ov.push(["SMA20", sma(cl, 20), "#2563eb"]); if (I.has("sma50")) ov.push(["SMA50", sma(cl, 50), "#f59e0b"]); if (I.has("sma200")) ov.push(["SMA200", sma(cl, 200), "#a855f7"]); if (I.has("ema21")) ov.push(["EMA21", ema(cl, 21), "#06b6d4"]);
  let bb = null; if (I.has("bb")) { const m = sma(cl, 20); bb = m.map((v, i) => { if (v == null) return null; const w = cl.slice(i - 19, i + 1); const sd = Math.sqrt(w.reduce((s, x) => s + (x - v) ** 2, 0) / 20); return [v + 2 * sd, v - 2 * sd]; }); }
  const R = I.has("rsi") ? rsiF(cl) : null; let MC = null; if (I.has("macd")) { const e12 = ema(cl, 12), e26 = ema(cl, 26); const ml = cl.map((_, i) => e12[i] != null && e26[i] != null ? e12[i] - e26[i] : null); const first = ml.findIndex(x => x != null);
    const sg = first < 0 ? ml.map(() => null) : [...ml.slice(0, first).map(() => null), ...ema(ml.slice(first), 9)]; MC = ml.map((v, i) => v == null ? null : [v, sg[i], sg[i] == null ? null : v - sg[i]]); }
  const { ink, mut, line, bg } = themeC();
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 340; const narrow = W < 540, subH = narrow ? 120 : 108;
  // Gösterge değerleri için yakınlaştırma düğmelerinin altında ayrı satırlar.
  const dg = o.digits ?? 4, ctx = cv.getContext("2d"), leg = [];
  ctx.font = "600 12px system-ui";
  let lx = 6, ly = 67;
  for (const [nm, series, color] of ov) {
    const v = series.at(-1); if (v == null) continue;
    const label = nm + " " + U(v, dg), w = ctx.measureText(label).width;
    if (lx > 6 && lx + w > W - 6) { lx = 6; ly += 19; }
    leg.push([label, color, lx, ly]); lx += w + 14;
  }
  const header = leg.length ? ly + 14 : 50;
  const mainH = Math.max(o.h || 260, narrow ? 285 : 320) + header; const H = mainH + (R ? subH : 0) + (MC ? subH : 0) + 18;
  /* v521 (hız): boyut aynıysa tuval yeniden ayrılmaz (width atamak her çizimde belleği baştan ayırıp yerleşimi bozuyordu); reset() durumu ve içeriği temizler */
  const g = cv.getContext("2d"); if (cv.width === ((W * dpr) | 0) && cv.height === ((H * dpr) | 0) && typeof g.reset === "function") g.reset(); else { cv.width = W * dpr; cv.height = H * dpr; }
  if (cv.style.height !== H + "px") cv.style.height = H + "px"; g.scale(dpr, dpr); if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, W, H); }
  const P = { l: 4, r: Math.min(Math.floor(W * .36), Math.max(68, Math.ceil(g.measureText(U(C.at(-1).c, dg)).width + 14))), t: header }; const pw = W - P.l - P.r, n = C.length; /* az mum varken (ör. 5 sn akış yeni başladığında) mumlar dev olmasın: en az 80 mumluk ölçek, mumlar sağa yaslı */ const slots = Math.max(n, Math.min(show, 80)), cw = pw / slots, x0 = P.l + (slots - n) * cw; const X = i => x0 + i * cw + cw / 2;
  let lo = Math.min(...C.map(k => k.l)), hi = Math.max(...C.map(k => k.h)); if (bb) for (const b of bb.slice(off)) if (b) { lo = Math.min(lo, b[1]); hi = Math.max(hi, b[0]); }
  { const r0 = hi - lo; for (const lv of o.levels || []) if (lv.fit && lv.p > 0 && lv.p > lo - r0 * 0.45 && lv.p < hi + r0 * 0.45) { lo = Math.min(lo, lv.p); hi = Math.max(hi, lv.p); } }
  if (Z.y) { lo = Z.y.mid - Z.y.half; hi = Z.y.mid + Z.y.half; }   /* elle kaydırılmış / ölçeklenmiş fiyat ekseni */   // pozisyon seviyeleri aralığa (makul uzaklıktaysa)
  const pad = (hi - lo) * 0.06 || hi * 0.01; const ph = mainH - P.t - 6; const y = v => P.t + ph - (v - lo + pad) / (hi - lo + 2 * pad) * ph;
  const tx = o.fg || mut; g.font = "10px system-ui"; g.strokeStyle = o.grid || line; g.lineWidth = 1;
  const ticks = []; for (let i = 0; i <= 4; i++) { const v = lo - pad + (hi - lo + 2 * pad) * i / 4; g.beginPath(); g.moveTo(P.l, y(v)); g.lineTo(W - P.r, y(v)); g.stroke(); ticks.push(v); }
  const topY = P.t + 12;
  if (bb) { g.fillStyle = "rgba(37,99,235,.07)"; g.beginPath(); let st = false; C.forEach((_, i) => { const b = bb[i + off]; if (!b) return; st ? g.lineTo(X(i), y(b[0])) : (g.moveTo(X(i), y(b[0])), st = true); });
    for (let i = n - 1; i >= 0; i--) { const b = bb[i + off]; if (b) g.lineTo(X(i), y(b[1])); } g.closePath(); g.fill(); }
  if (I.has("vol")) { const mv = Math.max(...C.map(k => k.v || 0)) || 1; const vb = P.t + ph; C.forEach((k, i) => { const hh = (k.v || 0) / mv * ph * 0.18; const x = x0 + i * cw + cw * 0.15, bw = Math.max(1, cw * 0.7); const bs = (k.buy || 0) + (k.sell || 0);
      if (bs > 0) { const hb = hh * k.buy / bs; g.fillStyle = "rgba(22,163,74,.45)"; g.fillRect(x, vb - hb, bw, hb); g.fillStyle = "rgba(220,38,38,.45)"; g.fillRect(x, vb - hh, bw, hh - hb); } else { g.fillStyle = k.c >= k.o ? "rgba(22,163,74,.3)" : "rgba(220,38,38,.3)"; g.fillRect(x, vb - hh, bw, hh); } }); }
  /* etiket yerleşimi: aynı yüksekliğe düşen yazılar ve fiyat kutuları üst üste binmesin, en yakın boş yere kaysın */
  const slot = (arr, v, h, mn = P.t + 8, mx = P.t + ph - 2) => { for (let k = 0; k < 16; k++) { const d = k === 0 ? 0 : (k % 2 ? -1 : 1) * Math.ceil(k / 2) * h; const c = Math.max(mn, Math.min(mx, v + d)); if (!arr.some(u => Math.abs(u - c) < h)) { arr.push(c); return c; } } arr.push(v); return v; };
  const usedR = [], usedL = narrow ? usedR : [], usedB = [y(C[n - 1].c)], usedE = usedR;
  /* grafik üstündeki yazılar: zemin renginde kontur, mumların üstünde de okunsun */ const hal = o.bg || bg, TQ = [], txt = (t, x, yy) => TQ.push([t, x, yy, g.fillStyle, g.font, g.textAlign]); /* mumlardan sonra yazılır */
  for (const lv of o.levels || []) { const out = lv.p < lo - pad ? -1 : lv.p > hi + pad ? 1 : 0;
    if (out) { if (!lv.edge) continue; const yy = slot(usedE, out > 0 ? P.t + 22 : P.t + ph - 14, 12); g.fillStyle = lv.c; g.font = "bold 10px system-ui"; g.textAlign = "right"; txt((out > 0 ? "↑ " : "↓ ") + lv.l, W - P.r - 4, yy); g.textAlign = "left"; g.font = "10px system-ui"; continue; }
    const ly = y(lv.p); g.setLineDash(lv.solid ? [] : [4, 4]); g.lineWidth = lv.w || 1; g.strokeStyle = lv.c; g.beginPath(); g.moveTo(P.l, ly); g.lineTo(W - P.r, ly); g.stroke(); g.setLineDash([]); g.lineWidth = 1;
    g.fillStyle = lv.c; if (lv.tag) { g.textAlign = "right"; txt(lv.l, W - P.r - 4, slot(usedR, ly - 3, 11)); g.textAlign = "left"; } else txt(lv.l, P.l + 2, slot(usedL, ly - 2, 11));
    if (lv.tag) { const t = U(lv.p, dg), by = slot(usedB, ly, 14, P.t + 7, P.t + ph); g.fillRect(W - P.r + 1, by - 7, P.r - 2, 14); g.fillStyle = "#fff"; g.fillText(t, W - P.r + 4, by + 3); } }
  /* eğimli çizgiler (trend): {t1,p1,t2,p2,c,l,dash,w}; zamana bağlı, sağ kenara uzatılır, ana panele kırpılır */
  if (o.lines?.length && n > 1) { const ts = C.map(k => k.t), dd = []; for (let i = 1; i < n; i++) dd.push(ts[i] - ts[i - 1]); dd.sort((a, b) => a - b); const ms = dd[dd.length >> 1] || 1;
    const xr = W - P.r, tx2 = t => x0 + (t - ts[0]) / ms * cw + cw / 2; g.save(); g.beginPath(); g.rect(P.l, P.t, xr - P.l, ph); g.clip(); const used = [];
    for (const ln of o.lines) { const sl = (ln.p2 - ln.p1) / ((ln.t2 - ln.t1) || 1), val = t => ln.p1 + sl * (t - ln.t1);
      const ta = Math.max(ln.t1, ts[0] - ms * 0.5), tb = ts[0] + (xr - x0 - cw / 2) / cw * ms; if (tb <= ta) continue;
      g.strokeStyle = ln.c; g.lineWidth = ln.w || 1.6; g.setLineDash(ln.dash ? [6, 4] : []); g.beginPath(); g.moveTo(tx2(ta), y(val(ta))); g.lineTo(tx2(tb), y(val(tb))); g.stroke(); g.setLineDash([]);
      if (ln.l) { /* etiket çizginin üstünde, grafiğin ortasında; sağ kenara taşmaz, üst şeride ve sağdaki seviye etiketlerine binmez */ g.font = "bold 10px system-ui"; const lw = g.measureText(ln.l).width; const lx = Math.max(P.l + 2, Math.min(Math.max(tx2(ta) + 4, P.l + (xr - P.l) * 0.38), xr - lw - 6)), lt = ts[0] + (lx - x0 - cw / 2) / cw * ms;
        const busy = lx + lw > xr - 150 ? used.concat(usedR) : used; let ty = Math.max(topY, Math.min(P.t + ph - 4, y(val(lt)) - 4)), k = 0; while (k++ < 20 && busy.some(u => Math.abs(u - ty) < 11)) ty += ty > P.t + ph - 20 ? -11 : 11; used.push(ty);
        g.fillStyle = ln.c; g.font = "bold 10px system-ui"; g.textAlign = "left"; txt(ln.l, lx, ty); g.textAlign = "left"; g.font = "10px system-ui"; } }
    g.restore(); g.lineWidth = 1; }
  C.forEach((k, i) => { const up = k.c >= k.o; g.strokeStyle = g.fillStyle = up ? "#16a34a" : "#dc2626"; g.beginPath(); g.moveTo(X(i), y(k.h)); g.lineTo(X(i), y(k.l)); g.stroke(); const bw = Math.max(1, cw * 0.7); g.fillRect(X(i) - bw / 2, Math.min(y(k.o), y(k.c)), bw, Math.max(1, Math.abs(y(k.o) - y(k.c)))); });
  for (const [, s, c] of ov) { g.strokeStyle = c; g.lineWidth = 1.4; g.beginPath(); let st = false; C.forEach((_, i) => { const v = s[i + off]; if (v == null) return; st ? g.lineTo(X(i), y(v)) : (g.moveTo(X(i), y(v)), st = true); }); g.stroke(); }
  g.lineWidth = 1; const last = C[n - 1].c; g.fillStyle = o.fg || ink; g.fillRect(W - P.r, y(last) - 8, P.r, 16); g.fillStyle = o.bg || bg; g.font = "bold 10px system-ui"; g.fillText(U(last, dg), W - P.r + 3, y(last) + 3);
  g.font = "600 12px system-ui"; for (const [t, c, lx, ly] of leg) { g.fillStyle = c; txt(t, lx, ly); }
  g.save(); g.lineWidth = 3; g.lineJoin = "round"; g.strokeStyle = hal; for (const [t, x, yy, fs, f, al] of TQ) { g.font = f; g.textAlign = al; g.strokeText(t, x, yy); g.fillStyle = fs; g.fillText(t, x, yy); } g.restore(); g.font = "10px system-ui"; g.textAlign = "left";
  /* eksen fiyatları: son fiyat ya da seviye kutusunun altında kalanlar yazılmaz */ g.fillStyle = tx; for (const v of ticks) { const yy = y(v); if (!usedB.some(u => Math.abs(u - yy) < 13)) g.fillText(U(v, dg), W - P.r + 4, yy + 3); }
  let yy = mainH;
  function panelTitle(label) {
    g.strokeStyle = o.grid || line; g.beginPath(); g.moveTo(4, yy); g.lineTo(W - 4, yy); g.stroke();
    g.fillStyle = o.fg || ink; g.font = "600 12px system-ui";
    g.fillText(label, 6, yy + 18, W - 12);
  }
  if (R) { const ys = v => yy + 28 + (100 - v) / 100 * (subH - 36); g.strokeStyle = o.grid || line; [30, 70].forEach(v => { g.setLineDash([3, 3]); g.beginPath(); g.moveTo(P.l, ys(v)); g.lineTo(W - P.r, ys(v)); g.stroke(); }); g.setLineDash([]);
    g.strokeStyle = "#8b5cf6"; g.lineWidth = 1.4; g.beginPath(); let st = false; C.forEach((_, i) => { const v = R[i + off]; if (v == null) return; st ? g.lineTo(X(i), ys(v)) : (g.moveTo(X(i), ys(v)), st = true); }); g.stroke(); g.lineWidth = 1;
    const rv = R[R.length - 1]; panelTitle(`RSI 14 ${rv == null ? "—" : PA.num(rv, 0)}${rv == null ? "" : rv >= 70 ? " aşırı alım" : rv <= 30 ? " aşırı satım" : ""}`); g.fillText("70", W - P.r + 4, ys(70) + 3); g.fillText("30", W - P.r + 4, ys(30) + 3); yy += subH; }
  if (MC) { const vals = MC.slice(off).filter(Boolean).flatMap(m => [m[0], m[1], m[2]].filter(v => v != null)); const mx = Math.max(...vals.map(Math.abs), 1e-12); const ym = v => yy + 26 + (subH - 26) / 2 - v / mx * ((subH - 26) / 2 - 6);
    g.strokeStyle = o.grid || line; g.beginPath(); g.moveTo(P.l, ym(0)); g.lineTo(W - P.r, ym(0)); g.stroke();
    C.forEach((_, i) => { const m = MC[i + off]; if (!m || m[2] == null) return; g.fillStyle = m[2] >= 0 ? "rgba(22,163,74,.6)" : "rgba(220,38,38,.6)"; const bw = Math.max(1, cw * 0.6); g.fillRect(X(i) - bw / 2, Math.min(ym(0), ym(m[2])), bw, Math.abs(ym(m[2]) - ym(0))); });
    [[0, "#2563eb"], [1, "#f59e0b"]].forEach(([j, c]) => { g.strokeStyle = c; g.lineWidth = 1.3; g.beginPath(); let st = false; C.forEach((_, i) => { const m = MC[i + off]; if (!m || m[j] == null) return; st ? g.lineTo(X(i), ym(m[j])) : (g.moveTo(X(i), ym(m[j])), st = true); }); g.stroke(); });
    g.lineWidth = 1; const lm = MC[MC.length - 1]; panelTitle(`MACD 12/26/9 ${lm ? (lm[2] >= 0 ? "pozitif" : "negatif") + (lm[0] > lm[1] ? " · sinyal üstünde" : " · sinyal altında") : ""}`); yy += subH; }
  /* zaman ekseni Türkiye saati UTC+3 (Hyperliquid mumları UTC'de başlar: gün 00:00, hafta pazartesi 00:00) */
  g.font = "11px system-ui"; g.fillStyle = tx; const day = ["1d", "4h", "1w", "1M", "1y"].includes(o.res);
  const f = t => o.res === "1y" ? String(new Date(t).getUTCFullYear()) : (o.res === "1w" || o.res === "1M" ? DFW : day ? DFU : TFU).format(new Date(t));
  const firstTime = f(C[0].t), endTime = f(C.at(-1).t), midTime = f(C[Math.floor(n / 2)].t);
  const endX = W - P.r - g.measureText(endTime).width - 4;
  g.fillText(firstTime, P.l, H - 4);
  const leftX = P.l + g.measureText(firstTime).width + 8;
  if (endX > leftX) g.fillText(endTime, endX, H - 4);
  if (endX - leftX > g.measureText(midTime).width + 12) g.fillText(midTime, (leftX + endX - g.measureText(midTime).width) / 2, H - 4);
  g.fillText("UTC+3", W - P.r + 2, H - 4);
  /* artı imleç için ölçek bilgisi; imleç ayrı katmanda çizilir (canlı güncellemede kaybolmaz) */
  cv._cx = { U, W, H, mainH, P, pw, x0, cw, n, C, lo, hi, pad, ph, dg, day, res: o.res, show, off, total: all.length, base: o.show || baseCount };
  /* yakınlaştırma düğmeleri ve fiyat ekseni şeridi grafiğin kendi konumuna göre (grafiğin üstünde düğme/başlık olan kartlarda da doğru yerde) */
  const ot = cv.offsetTop, ol = cv.offsetLeft;
  if (cv._yax) { const ax = cv._yax.style; ax.top = ot + "px"; ax.left = (ol + W - P.r) + "px"; ax.right = "auto"; ax.height = mainH + "px"; ax.width = P.r + "px"; cv._yax.classList.toggle("man", !!Z.y); }
  if (cv._zbox) { const zb = cv._zbox.style; zb.top = (ot + 6) + "px"; zb.left = (ol + 5) + "px"; zb.right = "auto"; }
  PA._cross(cv);
};

/* ---------------- yakınlaştırma / kaydırma ---------------- */
let zRaf = 0; const zq = new Set();
const redraw = cv => { zq.add(cv); if (!zRaf) zRaf = requestAnimationFrame(() => { zRaf = 0; for (const c of zq) if (c._last) PA.drawCandles(c, ...c._last); zq.clear(); }); };
/* yakınlaştır: f < 1 yaklaş, f > 1 uzaklaş; fx = sabit kalacak noktanın yatay oranı (0 sol, 1 sağ) */
function zoomBy(cv, f, fx = 1) { const S = cv._cx, Z = cv._z; if (!S || !Z) return;
  const ns = Math.round(Math.max(12, Math.min(S.total, S.show * f))); if (ns === S.show) return;
  const center = S.off + fx * S.show, noff = Math.round(center - fx * ns); Z.show = ns; Z.end = Math.max(0, Math.min(S.total - ns, S.total - ns - noff)); redraw(cv); }
function panBy(cv, candles) { const S = cv._cx, Z = cv._z; if (!S || !Z) return; const ne = Math.max(0, Math.min(S.total - S.show, Math.round(Z.end + candles))); if (ne !== Z.end) { Z.end = ne; redraw(cv); } }
/* fiyat ekseni: kaydır (yukarı/aşağı) ve dikey ölçek; ilk elle ayarda mevcut aralıktan başlar */
const yInit = cv => { const S = cv._cx, Z = cv._z; if (!S || !Z) return null; if (!Z.y) Z.y = { mid: (S.lo + S.hi) / 2, half: Math.max((S.hi - S.lo) / 2, S.hi * 1e-4) }; return Z.y; };
const yRng = cv => { const S = cv._cx; return S ? (S.hi - S.lo + 2 * S.pad) / (S.ph || 1) : 0; };   /* 1 piksel = kaç fiyat birimi */
function yZoom(cv, f) { const y = yInit(cv); if (!y) return; y.half = Math.max(y.mid * 2e-5, y.half * f); redraw(cv); }
function zoomUI(cv, par) {
  const box = document.createElement("div"); box.className = "zctl";
  box.innerHTML = `<button type="button" data-z="out" aria-label="Uzaklaştır" title="Uzaklaştır">−</button><button type="button" data-z="in" aria-label="Yakınlaştır" title="Yakınlaştır">+</button><button type="button" data-z="yout" aria-label="Fiyatı sıkıştır" title="Fiyat eksenini sıkıştır">↕−</button><button type="button" data-z="yin" aria-label="Fiyatı genişlet" title="Fiyat eksenini genişlet">↕+</button><button type="button" data-z="reset" aria-label="Görünümü sıfırla" title="Sıfırla (çift tık)">⟲</button>`;
  par.appendChild(box); cv._zbox = box; box.style.left = (cv.offsetLeft+5)+"px"; box.style.right = "auto"; box.style.top = (cv.offsetTop+6)+"px";
  const reset = () => { cv._z.show = null; cv._z.end = 0; cv._z.y = null; redraw(cv); };
  box.addEventListener("click", e => { const b = e.target.closest("[data-z]"); if (!b) return; e.stopPropagation(); const z = b.dataset.z; if (z === "reset") reset(); else if (z === "yin") yZoom(cv, 0.75); else if (z === "yout") yZoom(cv, 1 / 0.75); else zoomBy(cv, z === "in" ? 0.7 : 1 / 0.7, cv._z.end ? 0.5 : 1); });
  /* sağdaki fiyat ekseni şeridi: parmakla ya da fareyle yukarı/aşağı sürükle = grafiği taşı; tekerlek = dikey ölçek; çift tık = fiyat eksenini sıfırla */
  const ax = document.createElement("div"); ax.className = "yaxis"; ax.title = "Sürükle: grafiği yukarı/aşağı taşı · tekerlek: dikey ölçek · çift tık: sıfırla"; par.appendChild(ax); cv._yax = ax;
  let ad = null;
  ax.addEventListener("pointerdown", e => { const y = yInit(cv); if (!y) return; e.preventDefault(); ax.setPointerCapture?.(e.pointerId); ad = { y: e.clientY, mid: y.mid, k: yRng(cv), id: e.pointerId }; ax.classList.add("drag"); });
  ax.addEventListener("pointermove", e => { if (!ad || ad.id !== e.pointerId) return; cv._z.y.mid = ad.mid + (e.clientY - ad.y) * ad.k; redraw(cv); });
  const axUp = e => { if (ad && ad.id === e.pointerId) { ad = null; ax.classList.remove("drag"); } }; ax.addEventListener("pointerup", axUp); ax.addEventListener("pointercancel", axUp);
  ax.addEventListener("wheel", e => { e.preventDefault(); yZoom(cv, e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });
  ax.addEventListener("dblclick", () => { cv._z.y = null; redraw(cv); });
  const fxOf = x => { const S = cv._cx; return S ? Math.max(0, Math.min(1, (x - S.x0) / (S.n * S.cw || 1))) : 1; };
  cv.addEventListener("wheel", e => { if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); panBy(cv, e.deltaX / (cv._cx?.cw || 6)); return; }
    e.preventDefault(); const r = cv.getBoundingClientRect(); zoomBy(cv, e.deltaY > 0 ? 1.15 : 1 / 1.15, fxOf(e.clientX - r.left)); }, { passive: false });
  cv.addEventListener("dblclick", reset);
  /* sürükleme ve iki parmak */
  const pts = new Map(); let drag = null, pinch = null;
  cv.addEventListener("pointerdown", e => { pts.set(e.pointerId, e.clientX); if (e.pointerType === "mouse" && e.button !== 0) return;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.abs(a - b) || 1, show: cv._cx?.show, fx: fxOf((a + b) / 2 - cv.getBoundingClientRect().left) }; drag = null; }
    else drag = { x: e.clientX, y: e.clientY, end: cv._z.end, moved: false, id: e.pointerId, mouse: e.pointerType === "mouse", mid: cv._z.y?.mid, k: yRng(cv) }; });
  cv.addEventListener("pointermove", e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e.clientX);
    if (pinch && pts.size >= 2) { const [a, b] = [...pts.values()]; const d = Math.abs(a - b) || 1; const S = cv._cx; if (!S) return;
      const want = Math.round(Math.max(12, Math.min(S.total, pinch.show * pinch.d / d))); zoomBy(cv, want / S.show, pinch.fx); cv._hov = null; return; }
    if (drag && drag.id === e.pointerId && (e.pointerType !== "mouse" || e.buttons & 1)) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) > 6 || (drag.mouse && Math.abs(dy) > 6)) drag.moved = true;
      if (drag.moved) { cv._hov = null; const c = (cv._cx?.cw || 6); const ne = drag.end + dx / c; panBy(cv, ne - cv._z.end);
        /* fareyle dikey sürükleme fiyatı da taşır (telefonda dikey kaydırma sayfayı kaydırır; orada sağdaki fiyat şeridi kullanılır) */
        if (drag.mouse && Math.abs(dy) > 6) { if (drag.mid == null) { const y0 = yInit(cv); drag.mid = y0?.mid; } if (drag.mid != null) { cv._z.y.mid = drag.mid + dy * drag.k; redraw(cv); } }
        cv.style.cursor = "grabbing"; } } });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (drag && drag.id === e.pointerId) { drag = null; cv.style.cursor = ""; } };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
}

/* ---------------- artı imleç: fare ya da parmakla gezinirken kesikli çizgiler, fiyat ve zaman etiketi, mum bilgisi ---------------- */
const TFX = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
const DFX = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "short", year: "numeric", timeZone: "Europe/Istanbul" });
PA._cross = cv => {
  const S = cv._cx; if (!S) return;
  let ov = cv._ov;
  if (!ov) { const par = cv.parentElement; if (!par) return; if (getComputedStyle(par).position === "static") par.style.position = "relative";
    ov = cv._ov = document.createElement("canvas"); ov.className = "xhair"; ov.setAttribute("aria-hidden", "true"); par.appendChild(ov);
    cv.style.touchAction = "pan-y"; /* telefonda dikey kaydırma sayfayı kaydırır, yatay sürükleme imleci gezdirir */
    let tm = 0; const at = e => { if (e.pointerType === "mouse" ? e.buttons & 1 : false) return; const r = cv.getBoundingClientRect(); cv._hov = { x: e.clientX - r.left, y: e.clientY - r.top }; PA._cross(cv); };
    cv.addEventListener("pointermove", e => { at(e); if (e.pointerType !== "mouse") { clearTimeout(tm); tm = setTimeout(() => { cv._hov = null; PA._cross(cv); }, 2500); } });
    cv.addEventListener("pointerdown", e => { at(e); if (e.pointerType !== "mouse") { clearTimeout(tm); tm = setTimeout(() => { cv._hov = null; PA._cross(cv); }, 2500); } });
    cv.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { cv._hov = null; PA._cross(cv); } });
    zoomUI(cv, par); }
  const dpr = window.devicePixelRatio || 1; const { W, H } = S;
  { const css = `position:absolute;left:${cv.offsetLeft}px;top:${cv.offsetTop}px;width:${W}px;height:${H}px;pointer-events:none`; if (ov._css !== css) { ov._css = css; ov.style.cssText = css; } }   /* v521: aynıysa yazılmaz */
  if (ov.width !== ((W * dpr) | 0) || ov.height !== ((H * dpr) | 0)) { ov.width = W * dpr; ov.height = H * dpr; }   /* v521: kesirli dpr'de her seferinde yeniden ayrılıyordu */
  const g = ov.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const h = cv._hov; if (!h || !S.n) return;
  const { P, x0, cw, n, C, lo, hi, pad, ph, mainH, dg } = S;
  const i = Math.max(0, Math.min(n - 1, Math.round((h.x - x0 - cw / 2) / cw))); const k = C[i]; if (!k) return;
  const cx = x0 + i * cw + cw / 2, inMain = h.y >= P.t && h.y <= P.t + ph, cy = Math.max(P.t, Math.min(P.t + ph, h.y));
  const price = lo - pad + (P.t + ph - cy) / ph * (hi - lo + 2 * pad);
  const { ink, panel: bg, mut } = themeC();
  g.save(); g.strokeStyle = mut; g.lineWidth = 1; g.setLineDash([4, 4]);
  g.beginPath(); g.moveTo(Math.round(cx) + .5, P.t); g.lineTo(Math.round(cx) + .5, H - 16); g.stroke();
  if (inMain) { g.beginPath(); g.moveTo(P.l, Math.round(cy) + .5); g.lineTo(W - P.r, Math.round(cy) + .5); g.stroke(); }
  g.setLineDash([]); g.font = "bold 10.5px system-ui";
  const tag = (txt, x, y, al) => { const w = g.measureText(txt).width + 10, hh = 16; const bx = al === "r" ? x : Math.max(2, Math.min(W - w - 2, x - w / 2)); g.fillStyle = ink; g.fillRect(bx, y - hh / 2, w, hh); g.fillStyle = bg; g.fillText(txt, bx + 5, y + 4); };
  if (inMain) tag((S.U || PA.usd)(price, dg), W - P.r + 1, cy, "r");
  const day = ["1d", "1w", "1M", "1y"].includes(S.res); tag((day ? DFX : TFX).format(new Date(k.t)) + " UTC+3", cx, H - 8, "c");
  /* mum bilgisi: açılış / yüksek / düşük / kapanış ve değişim */
  const ch = k.o ? (k.c / k.o - 1) * 100 : 0, up = k.c >= k.o;
  const txt = `A ${(S.U || PA.usd)(k.o, dg)}  Y ${(S.U || PA.usd)(k.h, dg)}  D ${(S.U || PA.usd)(k.l, dg)}  K ${(S.U || PA.usd)(k.c, dg)}  ${ch >= 0 ? "+" : ""}${ch.toFixed(2)}%`;
  g.font = "600 12px system-ui";
  const maxText = W - P.l - 16, rows = [];
  let row = "";
  for (const part of txt.split("  ")) {
    const next = row ? row + "  " + part : part;
    if (row && g.measureText(next).width > maxText) { rows.push(row); row = part; }
    else row = next;
  }
  rows.push(row);
  const ty = 49;
  g.globalAlpha = .97; g.fillStyle = bg; g.fillRect(P.l, ty, W-P.l, rows.length*18+4); g.globalAlpha = 1;
  g.fillStyle = up ? "#16a34a" : "#dc2626";
  rows.forEach((line, i) => g.fillText(line, P.l + 6, ty + 15 + i * 18, maxText));
  g.restore();
};

/* ---------------- canlı mum grafiği ---------------- */
PA.liveChart = cfg => {
  const S = { res: cfg.res || "15m", c: [], at: 0, ws: {}, src: {}, last: null };
  const alive = () => PA.curTab?.() === cfg.tab && !document.hidden;
  async function load(force) {
    if (!force && S.c.length && Date.now() - S.at < 120e3) return; const [ms, , days] = RES[S.res];
    if (cfg.candles) { try { const c = await cfg.candles(S.res, ms, days); if (c?.length) { S.c = c.slice(-400); S.at = Date.now(); return; } } catch { } }   /* özel kaynak (ör. Lighter), olmazsa Hyperliquid */
    try { const d = await PA.getJSON(HL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin: cfg.coin, interval: S.res, startTime: Date.now() - days * 864e5, endTime: Date.now() } }) });
      S.c = d.map(k => ({ t: k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c, buy: 0, sell: 0, v: +k.v * +k.c })).slice(-400); S.at = Date.now(); } catch { }
  }
  function onTrade(px, usd, side, src) {
    if (!px || !S.c.length) return; S.src[src] = Date.now(); const ms = RES[S.res][0]; let k = S.c[S.c.length - 1];
    if (Date.now() >= k.t + ms) { k = { t: k.t + Math.floor((Date.now() - k.t) / ms) * ms, o: k.c, h: px, l: px, c: px, buy: 0, sell: 0, v: 0 }; S.c.push(k); if (S.c.length > 400) S.c.shift(); }
    const main = cfg.main || "Hyperliquid";
    if (src === main || !S.last || Date.now() - S.last > 3000) { k.h = Math.max(k.h, px); k.l = Math.min(k.l, px); k.c = px; }
    if (src === main) S.last = Date.now(); k[side] += usd; k.v += usd; tick();
  }
  function connect() {
    if (cfg.lighter != null) sock(S.ws, "lt", "wss://mainnet.zklighter.elliot.ai/stream?readonly=true", ws => ws.send(JSON.stringify({ type: "subscribe", channel: "trade/" + cfg.lighter })),
      m => { if (m.type === "ping") { try { S.ws.lt?.send('{"type":"pong"}'); } catch { } return; } if (m.type === "subscribed/trade") return; for (const x of m.trades || []) if (x.type !== "liquidation") onTrade(+x.price, +x.usd_amount || +x.price * +x.size, x.is_maker_ask ? "buy" : "sell", "Lighter"); }, null, alive);
    if (cfg.coinbase) sock(S.ws, "cb", "wss://ws-feed.exchange.coinbase.com", ws => ws.send(JSON.stringify({ type: "subscribe", product_ids: [cfg.coinbase], channels: ["matches"] })),
      m => { if (m.type === "match" || m.type === "last_match") onTrade(+m.price, +m.price * +m.size, m.side === "sell" ? "buy" : "sell", "Coinbase"); }, null, alive);
    sock(S.ws, "hl", "wss://api.hyperliquid.xyz/ws", ws => ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "trades", coin: cfg.coin } })),
      m => { if (m.channel === "trades") for (const x of m.data || []) onTrade(+x.px, +x.px * +x.sz, x.side === "B" ? "buy" : "sell", "Hyperliquid"); }, '{"method":"ping"}', alive);
    if (cfg.bybit) sock(S.ws, "by", "wss://stream.bybit.com/v5/public/spot", ws => ws.send(JSON.stringify({ op: "subscribe", args: ["publicTrade." + cfg.bybit] })),
      m => { if (String(m.topic || "").startsWith("publicTrade")) for (const x of m.data || []) onTrade(+x.p, +x.p * +x.v, x.S === "Buy" ? "buy" : "sell", "Bybit"); }, '{"op":"ping"}', alive);
    if (cfg.okx) sock(S.ws, "ok", "wss://ws.okx.com:8443/ws/v5/public", ws => ws.send(JSON.stringify({ op: "subscribe", args: [{ channel: "trades", instId: cfg.okx }] })),
      m => { if (m.arg?.channel === "trades") for (const x of m.data || []) onTrade(+x.px, +x.px * +x.sz, x.side, "OKX"); }, "ping", alive);
    if (cfg.binance) { const b = cfg.binance.toLowerCase();
      sock(S.ws, "bnf", `wss://fstream.binance.com/market/stream?streams=${b}@aggTrade`, () => { }, m => { if (m.e === "aggTrade") onTrade(+m.p, +m.p * +m.q, m.m ? "sell" : "buy", "Binance F"); }, null, alive);
      sock(S.ws, "bns", `wss://stream.binance.com:9443/ws/${b}@aggTrade`, () => { }, m => { if (m.e === "aggTrade") onTrade(+m.p, +m.p * +m.q, m.m ? "sell" : "buy", "Binance"); }, null, alive); }
  }
  let raf = 0, lastDraw = 0; const tick = () => { if (raf || Date.now() - lastDraw < 800) return; raf = requestAnimationFrame(() => { raf = 0; lastDraw = Date.now(); draw(); }); };
  function shell() { const el = $(cfg.el); if (!el) return null; if (!el.querySelector("canvas")) el.innerHTML = `<div class="flex" style="flex-wrap:wrap;gap:6px"><div class="seg seg-sm">${Object.entries(RES).map(([k, v]) => `<button data-lc${cfg.key}="${k}" class="${S.res === k ? "on" : ""}">${v[1]}</button>`).join("")}</div><span class="sub" data-lcinfo></span></div><div class="mt">${PA.indBar(cfg.key)}</div><canvas class="mt" style="width:100%;display:block"></canvas><div class="sub mt" data-lcsrc></div>`; return el; }
  function draw() {
    const el = shell(); if (!el || PA.curTab?.() !== cfg.tab) return; const cv = el.querySelector("canvas"); const C = S.c; if (C.length < 2) return; const dg = cfg.digits ?? 4;
    PA.drawCandles(cv, C, { digits: dg, res: S.res, levels: (PA.srLevels || {})[cfg.tab] || [] });
    const vis = C.slice(-150); const last = C[C.length - 1].c; const hi = Math.max(...vis.map(k => k.h)), lo = Math.min(...vis.map(k => k.l)); const ch = (last / vis[0].o - 1) * 100;
    const inf = el.querySelector("[data-lcinfo]"); if (inf) inf.innerHTML = `Görünen aralıkta <b class="${ch >= 0 ? "pos" : "neg"}">${ch >= 0 ? "+" : ""}${PA.num(ch, 1)}%</b> · en yüksek ${PA.usd(hi, dg)} · en düşük ${PA.usd(lo, dg)}`;
    const sr = el.querySelector("[data-lcsrc]"); if (sr) sr.innerHTML = `Mumlar ${cfg.candleSrc || "Hyperliquid"}; son mum anlık: ${[...(cfg.lighter != null ? ["Lighter"] : []), "Hyperliquid", ...(cfg.coinbase ? ["Coinbase"] : []), ...(cfg.binance ? ["Binance F", "Binance"] : []), ...(cfg.bybit ? ["Bybit"] : []), ...(cfg.okx ? ["OKX"] : [])].map(v => `<span style="color:${VC[v]}">●</span> ${v === "Binance F" ? "Binance vadeli" : v === "Binance" ? "Binance spot" : v} ${S.src[v] && Date.now() - S.src[v] < 60e3 ? "canlı" : "bekleniyor"}`).join(" · ")}.${(PA.srLevels || {})[cfg.tab]?.length ? " Kesikli çizgiler: yeşil destek, kırmızı direnç" + (cfg.tab === "hype" ? ", mavi Destek Fonu maliyeti" : "") + "." : ""} İndikatör seçimi tüm grafiklerde ortaktır.`;
  }
  PA.onInd(() => draw());
  document.addEventListener("click", async e => { const b = e.target.closest(`[data-lc${cfg.key}]`); if (!b) return; S.res = b.dataset["lc" + cfg.key]; b.parentElement.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); await load(true); draw(); });
  async function start() { if (!shell()) return; await load(); draw(); connect(); }
  setInterval(() => { if (alive()) { load().then(draw); connect(); } else closeAll(S.ws); }, 30e3);
  window.addEventListener("resize", () => draw());
  return { start, draw, S };
};

/* ---------------- birleşik emir defteri ---------------- */
PA.aggBook = cfg => {
  const S = { hl: null, by: { b: new Map(), a: new Map(), ok: false }, ok5: null, bnf: null, bns: null, ws: {}, step: cfg.step || 0 };
  const alive = () => PA.curTab?.() === cfg.tab && !document.hidden;
  function connect() {
    sock(S.ws, "hl", "wss://api.hyperliquid.xyz/ws", ws => ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "l2Book", coin: cfg.coin, fast: true } })),
      m => { if (m.channel !== "l2Book") return; const [b, a] = m.data.levels; S.hl = { b: b.map(x => [+x.px, +x.sz]), a: a.map(x => [+x.px, +x.sz]), t: Date.now() }; tick(); }, '{"method":"ping"}', alive);
    if (cfg.bybit) sock(S.ws, "by", "wss://stream.bybit.com/v5/public/spot", ws => ws.send(JSON.stringify({ op: "subscribe", args: ["orderbook.50." + cfg.bybit] })),
      m => { if (!String(m.topic || "").startsWith("orderbook")) return; const B = S.by; if (m.type === "snapshot") { B.b.clear(); B.a.clear(); }
        for (const [p, s] of m.data.b || []) +s ? B.b.set(p, +s) : B.b.delete(p); for (const [p, s] of m.data.a || []) +s ? B.a.set(p, +s) : B.a.delete(p); B.ok = true; B.t = Date.now(); tick(); }, '{"op":"ping"}', alive);
    if (cfg.okx) sock(S.ws, "ok", "wss://ws.okx.com:8443/ws/v5/public", ws => ws.send(JSON.stringify({ op: "subscribe", args: [{ channel: "books5", instId: cfg.okx }] })),
      m => { if (m.arg?.channel !== "books5" || !m.data?.[0]) return; const d = m.data[0]; S.ok5 = { b: d.bids.map(x => [+x[0], +x[1]]), a: d.asks.map(x => [+x[0], +x[1]]), t: Date.now() }; tick(); }, "ping", alive);
    if (cfg.binance) { const b = cfg.binance.toLowerCase();
      sock(S.ws, "bnf", `wss://fstream.binance.com/public/stream?streams=${b}@depth20@100ms`, () => { }, m => { if (!m.b) return; S.bnf = { b: m.b.map(x => [+x[0], +x[1]]), a: m.a.map(x => [+x[0], +x[1]]), t: Date.now() }; tick(); }, null, alive);
      sock(S.ws, "bns", `wss://stream.binance.com:9443/ws/${b}@depth20@100ms`, () => { }, m => { if (!m.bids) return; S.bns = { b: m.bids.map(x => [+x[0], +x[1]]), a: m.asks.map(x => [+x[0], +x[1]]), t: Date.now() }; tick(); }, null, alive); }
  }
  let raf = 0, lastDraw = 0; const tick = () => { if (raf || Date.now() - lastDraw < 300) return; raf = requestAnimationFrame(() => { raf = 0; lastDraw = Date.now(); render(); }); };
  const books = () => { const out = {}; if (S.hl && Date.now() - S.hl.t < 30e3) out.Hyperliquid = S.hl;
    if (S.by.ok && Date.now() - S.by.t < 30e3) out.Bybit = { b: [...S.by.b].map(([p, s]) => [+p, s]).sort((x, y) => y[0] - x[0]), a: [...S.by.a].map(([p, s]) => [+p, s]).sort((x, y) => x[0] - y[0]) };
    if (S.ok5 && Date.now() - S.ok5.t < 30e3) out.OKX = S.ok5;
    if (S.bnf && Date.now() - S.bnf.t < 30e3) out["Binance F"] = S.bnf; if (S.bns && Date.now() - S.bns.t < 30e3) out.Binance = S.bns; return out; };
  function render() {
    const el = $(cfg.el); if (!el || PA.curTab?.() !== cfg.tab) return; const B = books(); const vs = Object.keys(B); const dg = cfg.digits ?? 4;
    if (!vs.length) { el.innerHTML = '<p class="sub">Emir defterlerine bağlanılıyor…</p>'; return; }
    const bestB = Math.max(...vs.map(v => B[v].b[0]?.[0] || 0)), bestA = Math.min(...vs.map(v => B[v].a[0]?.[0] || Infinity)); const mid = (bestB + bestA) / 2;
    const step = S.step || mid * (cfg.bucketPct || 0.0005);  // kademe genişliği: ortanın ~%0,05'i
    const agg = (side, dir) => { const m = new Map(); for (const v of vs) for (const [p, q] of B[v][side]) { if (Math.abs(p / mid - 1) > 0.05) continue; const k = (dir > 0 ? Math.floor(p / step) : Math.ceil(p / step)) * step;
        const r = m.get(k) || { p: k, tot: 0, by: {} }; r.tot += p * q; r.by[v] = (r.by[v] || 0) + p * q; m.set(k, r); }
      return [...m.values()].sort((a, b) => dir > 0 ? b.p - a.p : a.p - b.p).slice(0, 12); };
    const bids = agg("b", 1), asks = agg("a", -1); const mx = Math.max(...bids.map(r => r.tot), ...asks.map(r => r.tot), 1);
    const bar = r => `<div style="display:flex;height:8px;width:${Math.max(3, r.tot / mx * 100)}%;border-radius:2px;overflow:hidden">${vs.map(v => r.by[v] ? `<span style="background:${VC[v]};width:${r.by[v] / r.tot * 100}%"></span>` : "").join("")}</div>`;
    const row = (r, cls) => `<tr><td class="mono ${cls}">${PA.usd(r.p, dg)}</td><td class="r">${PA.big(r.tot)}</td><td style="width:45%">${bar(r)}</td></tr>`;
    const depth = (side, pct) => vs.reduce((s, v) => s + B[v][side].filter(([p]) => Math.abs(p / mid - 1) <= pct / 100).reduce((a, [p, q]) => a + p * q, 0), 0);
    el.innerHTML = `<div class="sub">${vs.map(v => `<span style="color:${VC[v]}">●</span> ${v === "Binance F" ? "Binance vadeli" : v}`).join(" · ")} · birleşik orta ${PA.usd(mid, dg)} · makas %${PA.num((bestA - bestB) / mid * 100, 3)} · kademe ${PA.usd(step, dg + 1)}</div>
      <div class="grid g4 mt">${[0.5, 1, 2, 5].map(p => { const b = depth("b", p), a = depth("a", p), t = b + a, im = t ? (b - a) / t * 100 : 0;
        return `<div class="stat"><div class="k">±%${p} derinlik</div><div class="v sm ${PA.cls(im)}">${im >= 0 ? "Alış" : "Satış"} ağır %${PA.num(Math.abs(im), 0)}</div><div class="d">alış ${PA.big(b)} · satış ${PA.big(a)}</div></div>`; }).join("")}</div>
      <div class="grid mt"><div><h3>Alış (birleşik)</h3><table class="compact">${bids.map(r => row(r, "pos")).join("")}</table></div><div><h3>Satış (birleşik)</h3><table class="compact">${asks.map(r => row(r, "neg")).join("")}</table></div></div>
      <div class="scroll mt"><table class="compact"><tr><th>Borsa</th><th class="r">En iyi alış</th><th class="r">En iyi satış</th><th class="r">Makas</th><th class="r">±%1 alış</th><th class="r">±%1 satış</th></tr>
      ${vs.map(v => { const b0 = B[v].b[0]?.[0], a0 = B[v].a[0]?.[0]; const d1 = s => B[v][s].filter(([p]) => Math.abs(p / mid - 1) <= 0.01).reduce((a2, [p, q]) => a2 + p * q, 0);
        return `<tr><td><span style="color:${VC[v]}">●</span> ${v === "Binance F" ? "Binance vadeli" : v + (v === "Hyperliquid" ? " perp" : " spot")}</td><td class="r pos">${b0 ? PA.usd(b0, dg) : "—"}</td><td class="r neg">${a0 ? PA.usd(a0, dg) : "—"}</td><td class="r">${b0 && a0 ? "%" + PA.num((a0 - b0) / ((a0 + b0) / 2) * 100, 3) : "—"}</td><td class="r">${PA.big(d1("b"))}</td><td class="r">${PA.big(d1("a"))}</td></tr>`; }).join("")}</table></div>
      <p class="sub">Hyperliquid, Binance (vadeli ve spot, ilk 20 kademe), Bybit ve OKX emirleri fiyat kademesinde toplanır; çubuktaki renkler kademedeki borsa paylarıdır. OKX yalnızca en iyi 5 kademeyi yayınlar. Bybit/OKX bölgene göre kapalı olabilir; o zaman yalnız bağlanan borsalar görünür. Duvarlar iptal edilebilir, tek başına sinyal sayma.</p>`;
  }
  async function start() { connect(); render(); }
  setInterval(() => { if (alive()) connect(); else closeAll(S.ws); }, 15e3);
  return { start, render, S };
};
})();

/* Sekmelere bağlama: Hyperliquid (HYPE) ve SPX6900 */
(() => {
  const hook = (tab, cfgC, cfgB) => PA.hookView(tab, () => { const base = PA.views[tab]; if (!base) return; let c, b;
    PA.views[tab] = () => { try { base(); } catch (e) { console.error(e); } c = c || PA.liveChart(cfgC); b = b || PA.aggBook(cfgB); c.start(); b.start(); }; });
  hook("hype", { key: "hy", el: "#hyChart", tab: "hype", coin: "HYPE", binance: "HYPEUSDT", bybit: "HYPEUSDT", okx: "HYPE-USDT", digits: 3 },
    { key: "hy", el: "#hyABook", tab: "hype", coin: "HYPE", binance: "HYPEUSDT", bybit: "HYPEUSDT", okx: "HYPE-USDT", digits: 3 });
  hook("spx", { key: "sx", el: "#spxChart", tab: "spx", coin: "SPX", binance: "SPXUSDT", bybit: "SPXUSDT", okx: "SPX-USDT", digits: 5 },
    { key: "sx", el: "#spxABook", tab: "spx", coin: "SPX", binance: "SPXUSDT", bybit: "SPXUSDT", okx: "SPX-USDT", digits: 5, bucketPct: 0.001 });
})();
