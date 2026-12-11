/* Quantico – Portföy grafikleri: performans eğrisi (aralık seçmeli) + tek halka grafik (türe / varlığa göre seçmeli).
   - "Simülasyon": bugünkü varlıkların seçilen aralıktaki değeri (Hyperliquid mumları; verisi olmayan varlık bugünkü değerinde sabit).
   - "Kaydedilen": portföy değeri yalnızca bu cihazda (localStorage) tutulur: günlük kayıt (S.pfHist) + son 7 gün 10 dk'lık kayıt (S.pfHistI). Depoya/sunucuya gitmez.
   Renkler: doğrulanmış 8'li kategorik palet (açık/koyu ayrı); "Diğer" nötr gri. Kimlik yalnız renkle verilmez: her dilimin adı ve payı listede yazılı. */
"use strict";
(() => {
const { $, S, esc } = PA;
const PAL = { light: ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"], dark: ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#0ca30c", "#9085e9", "#e66767"] };
const OTHER = { light: "#8a8f98", dark: "#6b7078" };
const isDark = () => { const m = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g); if (!m) return false; const [r, g, b] = m.map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45; };
const pal = () => isDark() ? PAL.dark : PAL.light, oth = () => isDark() ? OTHER.dark : OTHER.light;
const H1 = 3600e3, D1 = 864e5;
/* aralık → [geriye süre, mum aralığı, mum ms, etiket] */
const RNG = { "1s": [H1, "1m", 60e3, "1 sa"], "4s": [4 * H1, "5m", 300e3, "4 sa"], "1g": [D1, "15m", 900e3, "1 g"], "1h": [7 * D1, "1h", H1, "1 h"], "1a": [30 * D1, "4h", 4 * H1, "1 ay"], "ytd": [null, "1d", D1, "YTD"], "tum": [5 * 365 * D1, "1d", D1, "Tümü"] };
const st = PA.pfViz = PA.pfViz || { mode: "sim", rng: "1a", dm: "tur", C: {}, busy: {} };
const dayKey = t => new Date(t).toISOString().slice(0, 10);
const startOf = r => r === "ytd" ? Date.UTC(new Date().getUTCFullYear(), 0, 1) : Date.now() - RNG[r][0];

/* ---------- kayıt (yalnızca bu cihaz) ---------- */
function record(h) {
  if (!(h.total > 0)) return; const now = Date.now(), v = Math.round(h.total * 100) / 100, c = Math.round((h.cost || 0) * 100) / 100; let ch = false;
  const H = S.pfHist = Array.isArray(S.pfHist) ? S.pfHist : []; const d = dayKey(now); const last = H[H.length - 1];
  if (last && last[0] === d) { if (Math.abs(last[1] - v) / (last[1] || 1) >= 0.002) { last[1] = v; last[2] = c; ch = true; } } else { H.push([d, v, c]); ch = true; }
  if (H.length > 1100) H.splice(0, H.length - 1100);
  const I = S.pfHistI = Array.isArray(S.pfHistI) ? S.pfHistI : []; const li = I[I.length - 1];
  if (!li || now - li[0] >= 10 * 60e3) { I.push([now, v]); ch = true; while (I.length && now - I[0][0] > 7 * D1) I.shift(); }
  if (ch) PA.save();
}

/* ---------- simülasyon: bugünkü varlıklar × seçilen aralığın mumları ---------- */
const keyOf = h => h.rows.filter(r => r.value > 0 && r.kind !== "option").map(r => r.sym + ":" + r.amt).join("|");
async function simulate(h, rng) {
  const rows = h.rows.filter(r => r.value > 0 && r.kind !== "option"); const key = keyOf(h); const c0 = st.C[rng]; const ttl = RNG[rng][2] < D1 ? 120e3 : 30 * 60e3;
  if (st.busy[rng] || (c0 && c0.key === key && Date.now() - c0.at < ttl)) return; st.busy[rng] = true;
  try {
    const meta = await PA.hlx?.meta?.().catch(() => null); const coins = meta?.coins || {};
    const end = Date.now(); let start = startOf(rng); const [, iv, ms] = RNG[rng]; const series = [];
    for (const r of rows) {
      const S0 = String(r.sym || "").toUpperCase().replace(/\.IS$/, "");
      let coin = null, mul = 1;
      if (r.cat !== "stable" && r.kind !== "bist") { if (r.kind === "us" && coins["xyz:" + S0]) coin = "xyz:" + S0; else if (coins[S0] && !coins[S0].dex) coin = S0; }
      if (!coin && r.cat !== "stable" && r.kind === "crypto" && coins["k" + S0] && !coins["k" + S0].dex) { coin = "k" + S0; mul = 1 / 1000; } /* kPEPE = 1000 PEPE */
      let pts = null;
      if (coin) { try { const c = await PA.hlx.info({ type: "candleSnapshot", req: { coin, interval: iv, startTime: start, endTime: end } }); if (Array.isArray(c) && c.length > 1) pts = c.map(k => [+k.t, +k.c * mul]); } catch { } }
      /* geçmişi bugünkü fiyata hizala (portföy fiyatı başka kaynaktan gelebilir: CoinGecko, borsa); şekil korunur, son nokta toplamla aynı olur */
      if (pts && r.price > 0) { const f = r.price / pts[pts.length - 1][1]; if (f > 0.5 && f < 2) pts = pts.map(([t, v]) => [t, v * f]); }
      series.push({ r, pts });
    }
    /* "Tümü": en eski verisi olan varlığın başlangıcından */
    const firsts = series.filter(s => s.pts).map(s => s.pts[0][0]); if (rng === "tum" && firsts.length) start = Math.max(start, Math.min(...firsts));
    const grid = []; for (let t = Math.ceil(start / ms) * ms; t < end; t += ms) grid.push(t);
    const out = grid.map(t => { let v = 0; for (const s of series) { if (!s.pts) { v += s.r.value; continue; } while (s.i == null || (s.i + 1 < s.pts.length && s.pts[s.i + 1][0] <= t)) s.i = s.i == null ? 0 : s.i + 1; const p = s.pts[s.i][0] <= t ? s.pts[s.i][1] : s.pts[0][1]; v += p * s.r.amt; } return [t, v]; });
    out.push([end, h.total]);
    st.C[rng] = { key, at: Date.now(), pts: out, flat: series.filter(s => !s.pts).map(s => s.r.sym) };
  } finally { st.busy[rng] = false; }
  if (PA.curTab?.() === "portfoy") draw();
}

/* ---------- çizgi grafik (dokun/üzerine gel: dikey çizgi + değer) ---------- */
function line(el, pts, base) {
  const W = Math.max(300, el.clientWidth || 600), H = 220, P = { l: 58, r: 12, t: 12, b: 24 };
  const xs = pts.map(p => +p[0]), ys = pts.map(p => p[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs);
  /* maliyet çizgisi eğriden çok uzaksa (grafiği ezer) gösterilmez */
  { const lo = Math.min(...ys), hi = Math.max(...ys); if (base != null && (base > hi * 1.6 || base < lo / 1.6)) base = null; }
  let y0 = Math.min(...ys, base ?? Infinity), y1 = Math.max(...ys, base ?? -Infinity); const pad = (y1 - y0) * .08 || Math.abs(y1) * .02 || 1; y0 -= pad; y1 += pad;
  const X = x => P.l + (x - x0) / (x1 - x0 || 1) * (W - P.l - P.r), Y = y => P.t + (1 - (y - y0) / (y1 - y0)) * (H - P.t - P.b);
  const up = ys[ys.length - 1] >= ys[0], col = up ? "var(--good)" : "var(--bad)";
  const intra = x1 - x0 <= 2 * D1, long = x1 - x0 > 400 * D1;
  const fx = t => intra ? new Date(t).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }) : new Date(t).toLocaleDateString("tr-TR", long ? { month: "short", year: "2-digit", timeZone: "Europe/Istanbul" } : { day: "numeric", month: "short", timeZone: "Europe/Istanbul" });
  const ft = t => new Date(t).toLocaleString("tr-TR", { day: "numeric", month: "short", year: "numeric", ...(x1 - x0 <= 31 * D1 ? { hour: "2-digit", minute: "2-digit" } : {}), timeZone: "Europe/Istanbul" }) + " UTC+3";
  let g = ""; for (let i = 0; i <= 3; i++) { const v = y0 + (y1 - y0) * i / 3, yy = Y(v); g += `<line x1="${P.l}" x2="${W - P.r}" y1="${yy}" y2="${yy}" stroke="var(--line)"/><text x="${P.l - 6}" y="${yy + 4}" text-anchor="end">${esc(PA.big ? PA.big(v) : PA.money(v))}</text>`; }
  const nT = W < 480 ? 2 : 4;
  for (let i = 0; i <= nT; i++) { const t = x0 + (x1 - x0) * i / nT; g += `<text x="${X(t)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === nT ? "end" : "middle"}">${esc(fx(t))}</text>`; }
  const path = pts.map(p => `${X(+p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" ");
  const area = `${X(xs[0]).toFixed(1)},${(H - P.b)} ${path} ${X(xs[xs.length - 1]).toFixed(1)},${H - P.b}`;
  const bl = base != null ? `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(base)}" y2="${Y(base)}" stroke="var(--muted)" stroke-dasharray="4 4"/><text x="${W - P.r - 2}" y="${Y(base) - 4}" text-anchor="end" style="fill:var(--muted)">maliyet</text>` : "";
  el.innerHTML = `<div class="pfl"><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Portföy değeri">${g}${bl}<polygon points="${area}" fill="${col}" opacity=".10"/><polyline fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" points="${path}"/>
    <line class="pfx" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" stroke="var(--muted)" visibility="hidden"/><circle class="pfd" r="4.5" fill="${col}" stroke="var(--panel)" stroke-width="2" visibility="hidden"/></svg><div class="pftip" hidden></div></div>`;
  const svg = el.querySelector("svg"), tip = el.querySelector(".pftip"), vx = el.querySelector(".pfx"), dot = el.querySelector(".pfd");
  const move = e => { const rc = svg.getBoundingClientRect(); const mx = (e.clientX - rc.left) / rc.width * W; let i = 0, bd = Infinity; xs.forEach((x, j) => { const d = Math.abs(X(x) - mx); if (d < bd) { bd = d; i = j; } });
    const px = X(xs[i]), py = Y(ys[i]); vx.setAttribute("x1", px); vx.setAttribute("x2", px); vx.setAttribute("visibility", "visible"); dot.setAttribute("cx", px); dot.setAttribute("cy", py); dot.setAttribute("visibility", "visible");
    const ch = (ys[i] / ys[0] - 1) * 100; tip.hidden = false; tip.innerHTML = `<b>${esc(PA.money(ys[i]))}</b><span class="sub">${esc(ft(xs[i]))}</span><span class="${PA.cls(ch)}">${esc(PA.pct(ch))} başlangıca göre</span>`;
    const left = px / W * rc.width; tip.style.left = Math.min(rc.width - tip.offsetWidth - 4, Math.max(4, left - tip.offsetWidth / 2)) + "px"; };
  const out = () => { tip.hidden = true; vx.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); };
  svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move); svg.addEventListener("pointerleave", out);
}

/* ---------- halka grafik ---------- */
function donut(el, items, total) {
  const R = 84, r0 = 54, C = 100; let a = -Math.PI / 2; const arcs = [];
  for (const it of items) { const f = it.v / total; const a1 = a + f * 2 * Math.PI; arcs.push({ ...it, a0: a, a1, f }); a = a1; }
  const pt = (rad, ang) => [C + rad * Math.cos(ang), C + rad * Math.sin(ang)];
  const seg = s => { if (s.f >= 0.9999) return `<circle cx="${C}" cy="${C}" r="${(R + r0) / 2}" fill="none" stroke="${s.c}" stroke-width="${R - r0}"/>`;
    const [x1, y1] = pt(R, s.a0), [x2, y2] = pt(R, s.a1), [x3, y3] = pt(r0, s.a1), [x4, y4] = pt(r0, s.a0), L = s.a1 - s.a0 > Math.PI ? 1 : 0;
    return `<path d="M${x1} ${y1} A${R} ${R} 0 ${L} 1 ${x2} ${y2} L${x3} ${y3} A${r0} ${r0} 0 ${L} 0 ${x4} ${y4} Z" fill="${s.c}" stroke="var(--panel)" stroke-width="2" stroke-linejoin="round"/>`; };
  el.innerHTML = `<div class="pfd2"><div class="pfring"><svg viewBox="0 0 200 200" width="170" height="170" role="img" aria-label="Dağılım">${arcs.map((s, i) => `<g data-sl="${i}">${seg(s)}</g>`).join("")}
    <text x="100" y="96" text-anchor="middle" class="pfc1">${esc(PA.big ? PA.big(total) : PA.money(total))}</text><text x="100" y="116" text-anchor="middle" class="pfc2">${items.length} dilim</text></svg><div class="pftip" hidden></div></div>
    <ul class="pfleg">${arcs.map((s, i) => `<li data-sl="${i}"><i style="background:${s.c}"></i><span class="n${s.ic ? " ic" : ""}">${s.ic || ""}${esc(s.n)}</span><span class="p">${(s.f * 100).toFixed(1)}%</span><span class="v sub">${esc(PA.money(s.v))}</span></li>`).join("")}</ul></div>`;
  const tip = el.querySelector(".pftip"), ring = el.querySelector(".pfring");
  const hi = i => { el.querySelectorAll("[data-sl]").forEach(n => n.classList.toggle("dim", i != null && +n.dataset.sl !== i)); };
  const show = (e, i) => { const s = arcs[i]; tip.hidden = false; tip.innerHTML = `<b>${esc(s.n)}</b><span>${(s.f * 100).toFixed(1)}% · ${esc(PA.money(s.v))}</span>${s.sub ? `<span class="sub">${esc(s.sub)}</span>` : ""}`;
    const rc = ring.getBoundingClientRect(); tip.style.left = Math.min(rc.width - tip.offsetWidth, Math.max(0, e.clientX - rc.left - tip.offsetWidth / 2)) + "px"; tip.style.top = Math.max(0, e.clientY - rc.top - tip.offsetHeight - 10) + "px"; hi(i); };
  el.querySelectorAll("svg [data-sl]").forEach(g => { g.addEventListener("pointermove", e => show(e, +g.dataset.sl)); g.addEventListener("pointerdown", e => show(e, +g.dataset.sl)); });
  ring.addEventListener("pointerleave", () => { tip.hidden = true; hi(null); });
  el.querySelectorAll("li[data-sl]").forEach(li => { li.addEventListener("pointerenter", () => hi(+li.dataset.sl)); li.addEventListener("pointerleave", () => hi(null)); });
}

/* ---------- çizim ---------- */
let lastH = null;
function draw() {
  const h = lastH, box = $("#pfViz"); if (!box || !h) return;
  if (!(h.total > 0)) { box.innerHTML = '<div class="card"><h2>Performans ve dağılım</h2><p class="sub">Varlık ekleyince performans eğrisi ve dağılım grafiği burada görünür.</p></div>'; return; }
  const P = pal(), m = st.mode === "rec" ? "rec" : "sim", rng = RNG[st.rng] ? st.rng : "1a", dm = st.dm === "varlik" ? "varlik" : "tur";
  let items;
  if (dm === "tur") items = Object.keys(PA.CATS).map((k, i) => ({ k, n: PA.CATS[k], v: h.byCat[k] || 0, c: P[i % P.length] })).filter(x => x.v > 0); /* renk kategoriyi izler */
  else { const rows = h.rows.filter(r => r.value > 0).sort((a, b) => b.value - a.value); const top = rows.slice(0, 7), rest = rows.slice(7);
    items = top.map((r, i) => ({ n: String(r.sym || "").toUpperCase().replace(/\.IS$/, ""), sub: [...new Set([r.name, PA.CATS[r.cat], r.src].filter(x => x && String(x).toUpperCase() !== String(r.sym).toUpperCase()))].join(" · "), v: r.value, c: P[i], ic: PA.coinIcon ? PA.coinIcon(r, 16) : "" }));
    if (rest.length) items.push({ n: `Diğer (${rest.length})`, sub: rest.slice(0, 6).map(r => String(r.sym).toUpperCase()).join(", ") + (rest.length > 6 ? "…" : ""), v: rest.reduce((s, r) => s + r.value, 0), c: oth() }); }
  box.innerHTML = `<div class="card"><div class="flex"><h2 style="margin:0">Performans</h2><div class="seg seg-sm"><button data-pfm="sim" class="${m === "sim" ? "on" : ""}">Simülasyon</button><button data-pfm="rec" class="${m === "rec" ? "on" : ""}">Kaydedilen</button></div></div>
    <div class="seg seg-sm mt pfrng" role="tablist" aria-label="Aralık">${Object.entries(RNG).map(([k, v]) => `<button data-pfr="${k}" class="${rng === k ? "on" : ""}">${v[3]}</button>`).join("")}</div>
    ${PA.cyraPf && PA.isOwner?.() ? `<button type="button" class="btn sm mt" data-cypf="${rng}">✦ Cyra anlatsın</button>` : ""}<div id="pfPerfHead" class="mt"></div><div id="pfPerf" class="mt"></div><p class="sub" id="pfPerfNote"></p></div>
    <div class="card mt"><div class="flex"><h2 style="margin:0">Dağılım</h2><div class="seg seg-sm"><button data-pfd="tur" class="${dm === "tur" ? "on" : ""}">Türe göre</button><button data-pfd="varlik" class="${dm === "varlik" ? "on" : ""}">Varlığa göre</button></div></div><div id="pfDonut" class="mt"></div></div>`;
  donut($("#pfDonut"), items, h.total);
  const el = $("#pfPerf"), head = $("#pfPerfHead"), note = $("#pfPerfNote");
  const headOf = pts => { const a = pts[0][1], b = pts[pts.length - 1][1], ch = (b / a - 1) * 100; return `<span class="pfbig">${esc(PA.money(b))}</span> <span class="${PA.cls(ch)}">${esc(PA.pct(ch))}</span> <span class="sub">${esc(PA.money(b - a))} · ${esc(RNG[rng][3])}</span>`; };
  const t0 = startOf(rng);
  if (m === "sim") {
    const c = st.C[rng];
    if (c && c.pts.length > 2 && c.key === keyOf(h)) { head.innerHTML = headOf(c.pts); line(el, c.pts, h.cost > 0 && h.rows.some(r => r.cost > 0 && r.kind !== "option") ? h.cost : null);
      note.textContent = `Bugünkü varlıklarını bu aralığın başından beri tutsaydın değeri (Hyperliquid ${RNG[rng][1]} mumları). Geçmiş alış/satışlar hesaba katılmaz.${c.flat.length ? " Fiyat geçmişi bulunamayan ve sabit tutulanlar: " + c.flat.join(", ") + "." : ""}`; }
    else { head.innerHTML = ""; el.innerHTML = '<div class="sub">Fiyat geçmişi yükleniyor…</div>'; note.textContent = ""; }
    simulate(h, rng);
  } else {
    const intra = rng === "1s" || rng === "4s" || rng === "1g" || rng === "1h";
    const src = intra ? (S.pfHistI || []).map(([t, v]) => [t, v]) : (S.pfHist || []).map(([d, v]) => [Date.parse(d + "T00:00:00Z"), v]);
    const pts = src.filter(p => p[0] >= t0); if (pts.length && pts[pts.length - 1][0] < Date.now() - 60e3) pts.push([Date.now(), h.total]);
    if (pts.length >= 2) { head.innerHTML = headOf(pts); line(el, pts, null); note.textContent = intra ? "Bu cihazın 10 dakikada bir kaydettiği gerçek portföy değeri (son 7 gün; uygulama açıkken kaydedilir)." : `Bu cihazın her gün kaydettiği gerçek portföy değeri (${src.length} gün). Kayıt yalnızca bu cihazda durur.`; }
    else { head.innerHTML = ""; el.innerHTML = `<div class="sub">Bu aralık için henüz yeterli kayıt yok. Portföy değerin ${intra ? "uygulama açıkken 10 dakikada bir" : "her gün"} yalnızca bu cihaza kaydedilir; zamanla gerçek eğri burada oluşur. O zamana kadar "Simülasyon" görünümünü kullanabilirsin.</div>`; note.textContent = ""; }
  }
}
PA.renderPfViz = h => { lastH = h; record(h); draw(); };
document.addEventListener("click", e => { const b = e.target.closest("[data-pfm],[data-pfr],[data-pfd]"); if (!b) return;
  if (b.dataset.pfm) st.mode = b.dataset.pfm; if (b.dataset.pfr) st.rng = b.dataset.pfr; if (b.dataset.pfd) st.dm = b.dataset.pfd; draw(); });
let rz = 0; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (PA.curTab?.() === "portfoy") draw(); }, 250); });
})();
