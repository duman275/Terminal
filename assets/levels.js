/* Quantico – Seviye planı: 4 sa / 1 g / 1 h mumlarından yön, ATR, destek/direnç; long ve short planı (giriş, SL, TP1, TP2, R);
   açık pozisyon varsa pozisyona göre SL/TP önerisi ve likidasyon kontrolü. Öneriler grafikte kesikli çizgiyle gösterilir.
   Bir karar destek aracıdır, yatırım tavsiyesi değildir. */
"use strict";
(() => {
const { esc } = PA;
const TFS = [["4h", "4 sa"], ["1d", "1 g"], ["1w", "1 h"]];
const TFN = { "4h": "4 saatlik", "1d": "günlük", "1w": "haftalık" };

/* ---------- risk ayarları: işlem başına hesap riski, hedef R:R, zaman dilimine göre maks. stop, SL yöntemi ---------- */
const UK = "pa-hl-ui"; const DEF_MAX = { "4h": 3, "1d": 5, "1w": 10 };
const cfg = () => { let u = {}; try { u = JSON.parse(localStorage.getItem(UK) || "{}"); } catch { } return { risk: u.riskPct > 0 ? +u.riskPct : 1, rr: u.minRR >= 1 ? +u.minRR : 3, max: { ...DEF_MAX, ...(u.maxStop || {}) }, mode: u.slMode === "sabit" ? "sabit" : "yapi", lev: u.lev || {} }; };
const setCfg = patch => { try { const u = JSON.parse(localStorage.getItem(UK) || "{}"); localStorage.setItem(UK, JSON.stringify({ ...u, ...patch })); } catch { } };
PA.riskCfg = cfg; PA.setRiskCfg = setCfg;

/* ---------- hesap ---------- */
function atrOf(c, n = 14) { if (c.length < n + 2) return null; let a = 0; for (let i = 1; i <= n; i++) a += Math.max(c[i].h - c[i].l, Math.abs(c[i].h - c[i - 1].c), Math.abs(c[i].l - c[i - 1].c)); a /= n;
  for (let i = n + 1; i < c.length; i++) { const tr = Math.max(c[i].h - c[i].l, Math.abs(c[i].h - c[i - 1].c), Math.abs(c[i].l - c[i - 1].c)); a = (a * (n - 1) + tr) / n; } return a; }
function emaOf(v, n) { if (v.length < n) return null; const k = 2 / (n + 1); let e = v.slice(0, n).reduce((s, x) => s + x, 0) / n; const out = [e]; for (let i = n; i < v.length; i++) { e = v[i] * k + e * (1 - k); out.push(e); } return out; }
/* salınım tepe/dipleri: k mum solunda ve sağında en yüksek/en düşük */
function pivots(c, k = 3, look = 160) { const s = Math.max(k, c.length - look), H = [], L = [];
  for (let i = s; i < c.length - k; i++) { let hi = true, lo = true; for (let j = i - k; j <= i + k; j++) { if (j === i) continue; if (c[j].h >= c[i].h) hi = false; if (c[j].l <= c[i].l) lo = false; } if (hi) H.push({ p: c[i].h, i }); if (lo) L.push({ p: c[i].l, i }); } return { H, L }; }
/* yakın seviyeleri birleştir (ATR'nin 0,6 katı içinde) */
function cluster(arr, tol) { const a = arr.map(x => x.p).sort((x, y) => x - y), out = []; for (const p of a) { const l = out[out.length - 1]; if (l && p - l.max <= tol) { l.max = p; l.sum += p; l.n++; l.p = l.sum / l.n; } else out.push({ p, max: p, sum: p, n: 1 }); } return out; }
/* trend çizgisi: salınım diplerinden (destek) ya da tepelerinden (direnç) iki noktayı birleştiren, aradaki ve sonraki kapanışların
   bozmadığı (0,25 ATR tolerans) en iyi doğru. Puan: temas sayısı, yenilik, uzunluk; güncel fiyata çok uzaksa düşer.
   Son kapanış çizginin öte tarafındaysa "kırıldı"; son birkaç mumda kırılıp geri döndüyse "test edildi". */
/* o: minSpan (iki nokta arası en az mum), from (ilk nokta en erken bu mumdan), maxDist (fiyata en fazla ATR), wSpan/wRec (uzunluk/yenilik ağırlığı) */
function trendOf(c, pts, sup, atr, o = {}) {
  const n = c.length, tol = 0.25 * atr, LB = 3; if (pts.length < 2 || n < 20) return null; let B = null;
  const minSpan = o.minSpan || 5, from = o.from || 0, maxDist = o.maxDist || 4.5, wSpan = o.wSpan ?? 2, wRec = o.wRec ?? 3;
  for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) { const P1 = pts[a], P2 = pts[b]; if (P2.i - P1.i < minSpan || P1.i < from) continue;
    const s = (P2.p - P1.p) / (P2.i - P1.i), v = i => P1.p + s * (i - P1.i); let ok = true, late = false;
    for (let i = P1.i; i < n; i++) { const d = sup ? v(i) - c[i].c : c[i].c - v(i); if (d > tol) { if (i >= n - LB) late = true; else { ok = false; break; } } }
    if (!ok) continue; const now = v(n - 1); if (!(now > 0)) continue;
    let touch = 0; for (const q of pts) if (q.i >= P1.i && Math.abs(q.p - v(q.i)) <= tol * 1.4) touch++;
    const dist = Math.abs(c[n - 1].c - now) / atr; if (dist > maxDist) continue; /* fiyattan çok uzak çizgi işe yaramaz */
    const sc = touch * 3 + P2.i / n * wRec + (P2.i - P1.i) / n * wSpan - dist * 0.7;
    if (!B || sc > B.sc) B = { sc, P1, P2, s, touch, late, now }; }
  if (!B) return null; const last = c[n - 1].c;
  const dd = []; for (let i = Math.max(1, n - 30); i < n; i++) dd.push(c[i].t - c[i - 1].t); dd.sort((x, y) => x - y); const ms = dd[dd.length >> 1] || 864e5;
  const broken = sup ? last < B.now - tol : last > B.now + tol;
  return { kind: sup ? "sup" : "res", t1: c[B.P1.i].t, p1: B.P1.p, t2: c[B.P2.i].t, p2: B.P2.p, touch: B.touch, broken, tested: !broken && B.late, now: B.now,
    slopeDay: B.s * (864e5 / ms) / B.now * 100, distPct: (last / B.now - 1) * 100 };
}
function analyze(c) {
  if (!c || c.length < 30) return null; const cl = c.map(k => k.c), last = cl[cl.length - 1]; const atr = atrOf(c); if (!atr) return null;
  const e21 = emaOf(cl, 21), e50 = emaOf(cl, 50); const E21 = e21?.at(-1), E50 = e50?.at(-1);
  const { H, L } = pivots(c); const lv = cluster([...H, ...L], atr * 0.6);
  const res = lv.filter(x => x.p > last).sort((a, b) => a.p - b.p), sup = lv.filter(x => x.p < last).sort((a, b) => b.p - a.p);
  const hh = H.length >= 2 ? H.at(-1).p > H.at(-2).p : null, hl = L.length >= 2 ? L.at(-1).p > L.at(-2).p : null;
  let sc = 0; if (E50) { sc += last > E50 ? 1 : -1; if (E21) sc += E21 > E50 ? 1 : -1; } if (hh != null && hl != null) sc += hh && hl ? 1 : !hh && !hl ? -1 : 0;
  const bias = sc >= 2 ? "up" : sc <= -2 ? "down" : "range";
  /* uzun vade: tüm geçmişin büyük salınımları (k=5), en az serinin %30'u uzunluğunda; kısa vade: son 50 mumun küçük salınımları (k=2) */
  const n0 = c.length, PL = pivots(c, 5, n0), PS = pivots(c, 2, 50), sf = Math.max(0, n0 - 50);
  const LO = { minSpan: Math.max(12, Math.round(n0 * 0.3)), maxDist: 12, wSpan: 6, wRec: 2 }, SO = { minSpan: 4, from: sf, maxDist: 5, wSpan: 1, wRec: 4 };
  const same = (x, y) => x && y && x.t1 === y.t1 && x.t2 === y.t2;
  const tr = { long: { sup: trendOf(c, PL.L, true, atr, LO), res: trendOf(c, PL.H, false, atr, LO) }, short: { sup: trendOf(c, PS.L, true, atr, SO), res: trendOf(c, PS.H, false, atr, SO) } };
  for (const k of ["sup", "res"]) if (same(tr.long[k], tr.short[k])) tr.short[k] = null;
  return { atr, last, E21, E50, res, sup, bias, sc, hh, hl, lastH: H.at(-1)?.p, lastL: L.at(-1)?.p, tr };
}
/* plan: side "long"/"short"; entry; ref (yapı araması için güncel fiyat); C = ayarlar; tf = zaman dilimi */
function plan(A, side, entry, ref, liq, C, tf) {
  const { atr } = A; const lg = side === "long"; const dir = lg ? 1 : -1; const out = { side, entry, warn: [] }; const maxS = C.max[tf] || 5;
  /* yapısal SL: son salınım dibinin (long) / tepesinin (short) 0,25 ATR ötesi */
  const struct = (lg ? A.sup : A.res).find(x => Math.abs(ref - x.p) >= 0.5 * atr);
  let sl = struct ? struct.p - dir * 0.25 * atr : null; let how = struct ? (lg ? "son dip / destek altı + ATR payı" : "son tepe / direnç üstü + ATR payı") : "";
  if (sl == null || Math.abs(entry - sl) > 3 * atr) { sl = entry - dir * 1.5 * atr; how = "yapı uzak: 1,5 ATR"; }
  if ((entry - sl) * dir < 0.5 * atr && (entry - sl) * dir > 0) { sl = entry - dir * atr; how = "yapı çok yakın: 1 ATR"; }
  if ((ref - sl) * dir <= 0) { sl = ref - dir * atr; how = "güncel fiyattan 1 ATR"; }
  const structPct = Math.abs(entry - sl) / entry * 100; out.structSl = sl; out.structPct = structPct;
  if (C.mode === "sabit") { sl = entry * (1 - dir * maxS / 100); how = `sabit %${PA.num(maxS, 1)}`;
    if (structPct > maxS * 1.05) out.warn.push(`Sabit %${PA.num(maxS, 1)} stop, yapısal geçersizlik seviyesinin (%${PA.num(structPct, 1)}) içinde kalıyor: yapı bozulmadan, sadece gürültüyle stoplanma riski yüksek.`); }
  else if (structPct > maxS) out.warn.push(`Yapısal stop %${PA.num(structPct, 1)}, bu zaman dilimi için sınırın (%${PA.num(maxS, 1)}) üstünde. Seçenekler: işlemi geç, daha küçük zaman diliminde daha yakın bir yapı bekle ya da pozisyonu küçült (büyüklük hesabı bunu zaten yapar).`);
  const risk = (entry - sl) * dir; out.sl = sl; out.slHow = how; out.stopPct = Math.abs(entry - sl) / entry * 100;
  if (risk <= 0) out.lock = true; /* SL girişin kâr tarafında: kâr kilitleme */
  const R = Math.abs(risk) || atr;
  /* hedefler: TP1 = hedef R:R (ör. 1:3), TP2 = bir fazlası (1:4); yakında güçlü seviye varsa ona oturt */
  const tgt = (lg ? A.res : A.sup).filter(x => lg ? x.p > Math.max(entry, ref) : x.p < Math.min(entry, ref));
  const near = (r, w = 0.35) => tgt.find(x => Math.abs((x.p - entry) * dir / R - r) <= w);
  const n1 = near(C.rr); out.tp1 = n1 ? n1.p : entry + dir * C.rr * R; out.tp1How = n1 ? (lg ? "direnç (hedef R:R yakını)" : "destek (hedef R:R yakını)") : `${PA.num(C.rr, 1)}R`;
  const n2 = near(C.rr + 1); out.tp2 = n2 && (n2.p - out.tp1) * dir > 0.3 * R ? n2.p : entry + dir * (C.rr + 1) * R; out.tp2How = n2 && (n2.p - out.tp1) * dir > 0.3 * R ? (lg ? "direnç" : "destek") : `${PA.num(C.rr + 1, 1)}R`;
  out.r1 = (out.tp1 - entry) * dir / R; out.r2 = (out.tp2 - entry) * dir / R; out.risk = risk;
  /* hedeften önce karşı seviye: fiyat oraya kadar gidip dönebilir */
  const block = tgt.find(x => (x.p - entry) * dir > 0.5 * R && (x.p - out.tp1) * dir < -0.35 * R);
  if (block) { out.block = block.p; out.blockR = (block.p - entry) * dir / R; out.warn.push(`TP1'den önce ${PA.usd(block.p, 2)} seviyesinde ${lg ? "direnç" : "destek"} var (~${PA.num(out.blockR, 1)}R). Fiyat orada dönebilir: o seviyede kısmi kâr al ya da SL'yi girişe çek.`); }
  if (liq && ((lg && sl <= liq) || (!lg && sl >= liq))) out.warn.push(`SL likidasyon fiyatının (${PA.usd(liq, 2)}) ötesinde: önce likide olursun. Kaldıracı azalt ya da pozisyonu küçült.`);
  if ((A.bias === "up" && !lg) || (A.bias === "down" && lg)) out.warn.push(`Bu ${lg ? "long" : "short"} ${TFN[tf] || ""} yöne ters (karşı trend). Pozisyonu küçük tut, ilk seviyede kârın bir kısmını al.`);
  return out;
}
/* pozisyon büyüklüğü: hesap × risk% ÷ stop%  */
const sizeFor = (eq, riskPct, stopPct) => eq > 0 && stopPct > 0 ? eq * riskPct / 100 / (stopPct / 100) : null;
const eqOf = () => { const A = PA.hlAcct?.st; if (!A) return null; if (A.equity > 0.5) return A.equity; return A.eq > 0.5 ? A.eq : A.usdcSpot > 0.5 ? A.usdcSpot : null; };
PA.riskSize = (stopPct, riskPct) => sizeFor(eqOf(), riskPct ?? cfg().risk, stopPct);

/* ---------- arayüz ---------- */
PA.levelPlan = (el, st, api) => {
  const P = { tf: ["4h", "1d", "1w"].includes(st.res) ? st.res : "1d", side: "auto", show: true, A: {}, at: {}, busy: {} };
  const dg = api.dg;
  async function load(tf, force) { if (P.busy[tf] || (!force && Date.now() - (P.at[tf] || 0) < 120e3)) return; P.busy[tf] = true;
    try { const c = await api.candles(tf); const A = analyze(c); if (A) { A.tf = tf; P.A[tf] = A; P.at[tf] = Date.now(); } } catch { } P.busy[tf] = false; render(true); api.redraw?.(); }
  const pos = () => { const A = PA.hlAcct?.st; const coin = st.main?.coin; return (A?.positions || []).find(p => p.coin === coin) || null; };
  const price = () => st.px[st.main?.id] || st.c.at(-1)?.c;
  function cur() { const A = P.A[P.tf]; if (!A) return null; const p = price() || A.last; const ps = pos();
    let side = P.side; if (side === "auto") side = ps ? "pos" : A.bias === "down" ? "short" : "long"; if (side === "pos" && !ps) side = A.bias === "down" ? "short" : "long";
    const C = cfg(); const pl = side === "pos" ? plan(A, ps.szi > 0 ? "long" : "short", ps.entry, p, ps.liq, C, P.tf) : plan(A, side, p, p, null, C, P.tf);
    return { A, p, ps, side, pl, C }; }
  P.levels = () => { if (!P.show) return []; const k = cur(); if (!k) return []; const { A, pl } = k; const L = [];
    L.push({ p: pl.sl, c: "#ef4444", l: `Öneri SL ${PA.usd(pl.sl, dg(pl.sl))}`, tag: true, fit: true, edge: true });
    L.push({ p: pl.tp1, c: "#14b8a6", l: `TP1 ${PA.usd(pl.tp1, dg(pl.tp1))} · ${PA.num(pl.r1, 1)}R`, tag: true, fit: true, edge: true });
    L.push({ p: pl.tp2, c: "#0ea5e9", l: `TP2 ${PA.usd(pl.tp2, dg(pl.tp2))} · ${PA.num(pl.r2, 1)}R`, tag: true, fit: true, edge: true });
    A.sup.slice(0, 2).forEach(x => L.push({ p: x.p, c: "rgba(22,163,74,.55)", l: "Destek", w: 1 })); A.res.slice(0, 2).forEach(x => L.push({ p: x.p, c: "rgba(220,38,38,.55)", l: "Direnç", w: 1 }));
    return L; };
  /* trend çizgileri: kayıtlı seçim yoksa "oto" = planın zaman dilimi; elle seçilenler hatırlanır */
  const TRC = { "4h": "#db2777", "1d": "#8b5cf6", "1w": "#a16207" };
  const trSel = () => { let u = {}; try { u = JSON.parse(localStorage.getItem(UK) || "{}"); } catch { } return Array.isArray(u.trendTf) ? u.trendTf.filter(x => TRC[x]) : null; };
  const trOn = () => trSel() ?? [P.tf];
  /* Oto: grafikte hangi zaman dilimi seçiliyse (1 dk … 1 h) trend onun kendi mumlarından hesaplanır; 4 sa / 1 g / 1 h seçilince plan da o zaman dilimine geçer */
  const RESN = { "1m": "1 dk", "5m": "5 dk", "15m": "15 dk", "1h": "1 sa", "4h": "4 sa", "1d": "1 g", "1w": "1 h" };
  let CA = { k: "", res: null, A: null };
  const RMS = { "1m": 6e4, "5m": 3e5, "15m": 9e5, "1h": 36e5, "4h": 144e5, "1d": 864e5, "1w": 6048e5 };
  function chartA() { const c = st.c; if (!c || c.length < 30) return null;
    /* zaman dilimi yeni değiştiyse eski mumlar hâlâ duruyor olabilir: mum aralığı uymuyorsa yeni mumları bekle */
    const gap = c[c.length - 1].t - c[c.length - 2].t, ex = RMS[st.res]; if (ex && Math.abs(gap - ex) > ex * 0.5) return null; const k = `${st.res}|${c.length}|${c[0].t}|${c[c.length - 1].t}|${Math.floor(Date.now() / 30e3)}`;
    if (k !== CA.k) { const res0 = CA.res; let A = null; try { A = analyze(c); } catch { } CA = { k, res: st.res, A };
      if (res0 !== st.res) { if (TRC[st.res] && P.tf !== st.res) { P.tf = st.res; load(P.tf); } setTimeout(() => render(true), 0); } }
    return CA.A; }
  /* 4 saatin altındaki zaman dilimlerinde trend çizilmez */
  const entries = () => { const sel = trSel(); if (!sel && !TRC[st.res]) return []; if (!sel) return [{ tf: st.res, nm: RESN[st.res] || st.res, col: TRC[st.res] || "#0891b2", A: chartA() }];
    return sel.map(tf => ({ tf, nm: TFS.find(x => x[0] === tf)[1], col: TRC[tf], A: P.A[tf] })); };
  /* vade seçimi: uzun, kısa ya da ikisi (varsayılan ikisi) */
  const VD = [["long", "Uzun vade"], ["short", "Kısa vade"]];
  const vdOn = () => { let u = {}; try { u = JSON.parse(localStorage.getItem(UK) || "{}"); } catch { } const v = Array.isArray(u.trendVd) ? u.trendVd.filter(x => x === "long" || x === "short") : null; return v && v.length ? v : ["long", "short"]; };
  /* uzun vade kalın ve tam renk, kısa vade ince ve soluk; kırılan çizgi kesikli */
  P.lines = () => { const L = []; for (const { tf, nm, col, A } of entries()) { if (!A?.tr?.long) continue;
      for (const vd of vdOn()) for (const t of [A.tr[vd].sup, A.tr[vd].res]) if (t) L.push({ t1: t.t1, p1: t.p1, t2: t.t2, p2: t.p2, c: vd === "long" ? col : col + "b3", dash: t.broken, w: vd === "long" ? (tf === "1w" ? 2.6 : 2.2) : 1.2,
        l: `${nm} ${vd === "long" ? "uzun" : "kısa"} ${t.kind === "sup" ? "destek" : "direnç"}${t.broken ? " (kırıldı)" : ""}` }); }
    return L; };
  /* terminaldeki Oto TP/SL "Plana göre": planın SL ve TP1 mesafesi (%), R:R, yön, zaman dilimi */
  PA.curPlan = () => { if (st.dead) return null; const k = cur(); if (!k) return null; const { pl } = k; if (!(pl.stopPct > 0) || pl.lock) return null;
    return { sl: pl.stopPct, tp: Math.abs(pl.tp1 / pl.entry - 1) * 100, r: pl.r1, side: pl.side, tf: P.tf }; };
  const sig = () => { const c = PA.curPlan(); const k = c ? [c.sl, c.tp, c.side, c.tf, cfg().rr].map(x => typeof x === "number" ? x.toFixed(2) : x).join("|") : ""; if (k !== P.sig) { P.sig = k; document.dispatchEvent(new Event("pa-plan")); } };
  const onCfg = () => { render(true); api.redraw(); }; document.addEventListener("pa-plan-cfg", onCfg); P.off = () => document.removeEventListener("pa-plan-cfg", onCfg);
  const BIAS = { up: ["Yükseliş", "good"], down: ["Düşüş", "bad"], range: ["Yatay / kararsız", "warn"] };
  function trendBox() { const sel = trSel(), on = entries(); const f = v => PA.usd(v, dg(v));
    const chips = `<span class="seg seg-sm"><button data-pltr="auto" class="${sel ? "" : "on"}" title="Grafiğin zaman dilimini izler (4 sa ve üstü)">Oto${sel ? "" : ` · ${TRC[st.res] ? RESN[st.res] : "—"}`}</button>${TFS.map(([tf, n]) => `<button data-pltr="${tf}" class="${sel && sel.includes(tf) ? "on" : ""}"><i class="trdot" style="background:${TRC[tf]}"></i>${n}</button>`).join("")}<button data-pltr="none" class="${sel && !sel.length ? "on" : ""}">Kapalı</button></span>`;
    const vds = vdOn(); const vchips = `<span class="seg seg-sm">${VD.map(([v, n]) => `<button data-plvd="${v}" class="${vds.includes(v) ? "on" : ""}">${n}</button>`).join("")}</span>`;
    const rows = []; for (const { nm, col, A } of on) { if (!A?.tr?.long) { rows.push(`<tr><td><i class="trdot" style="background:${col}"></i>${nm}</td><td colspan="3" class="sub">yükleniyor…</td></tr>`); continue; }
      for (const vd of vds) for (const [t, k0] of [[A.tr[vd].res, "direnç"], [A.tr[vd].sup, "destek"]]) { const k = `${vd === "long" ? "Uzun" : "Kısa"} ${k0}`; if (!t) { rows.push(`<tr><td><i class="trdot" style="background:${col}"></i>${nm} ${k}</td><td colspan="3" class="sub">belirgin çizgi yok</td></tr>`); continue; }
        const stt = t.broken ? `<span class="pill ${t.kind === "sup" ? "bad" : "good"}">kırıldı</span>` : t.tested ? '<span class="pill warn">test edildi</span>' : '<span class="pill">geçerli</span>';
        rows.push(`<tr><td><i class="trdot" style="background:${col}"></i>${nm} ${k}</td><td class="r">${f(t.now)}<div class="sub">fiyat ${PA.pct(t.distPct, 1)}</div></td><td class="r">${PA.pct(t.slopeDay, 2)}<div class="sub">günlük</div></td><td>${stt}<div class="sub">${t.touch} temas</div></td></tr>`); } }
    return `<div class="mt trbox"><div class="flex" style="flex-wrap:wrap;gap:6px"><b>Trend çizgileri</b>${chips}</div><div class="mt">${vchips}</div>
      ${on.length ? `<table class="compact mt pltab trtab"><tr><th>Çizgi</th><th class="r">Bugün</th><th class="r">Eğim</th><th>Durum</th></tr>${rows.join("")}</table>
      <details class="sub" style="margin-top:4px"><summary>Nasıl okunur?</summary><b>Oto</b>: grafikte 4 sa, 1 g ya da 1 h seçersen onun trendi çizilir (4 saatin altında çizilmez). <b>Uzun vade</b> (kalın): o zaman diliminin tüm geçmişindeki büyük salınımlar; ana trendi gösterir, kırılması trend değişimi demektir. <b>Kısa vade</b> (ince): son ~50 mumun küçük salınımları; giriş zamanlaması ve erken uyarı için. Kısa çizgi kırılırken uzun çizgi sağlamsa genelde düzeltmedir. Salınım dip/tepelerini birleştirir, kapanışların bozmadığı en çok temaslı çizgi seçilir; çizgi sağa uzatılır, her zaman diliminin grafiğinde doğru yerde görünür. Kesikli = kırıldı. Destek trendinin altında kapanış yükseliş trendinin zayıfladığını, direnç trendinin üstünde kapanış düşüşün zayıfladığını gösterir; kırılımdan sonra çizgiye geri test sık görülür. Temas sayısı arttıkça çizgi güçlenir.</details>` : (!sel && !TRC[st.res] ? `<div class="sub mt">Trend çizgileri yalnızca 4 sa, 1 g ve 1 h grafikte çizilir; grafik şu an ${esc(RESN[st.res] || st.res)}. Grafikte 4 sa ya da üstünü seç.</div>` : '<div class="sub mt">Kapalı. Bir zaman dilimi seç.</div>')}</div>`; }
  /* canlı fiyatla en fazla 5 sn'de bir yenilenir (düğmeye basarken kart değişip dokunuş kaybolmasın); kullanıcı işlemleri anında yeniler */
  function render(force) { if (!force && Date.now() - (P.rAt || 0) < 5000) return; P.rAt = Date.now(); sig();
    const box = el.querySelector("#avPlan"); if (!box) return; const ae = document.activeElement; if (ae && box.contains(ae) && ae.tagName === "INPUT") return; /* yazarken yenileme yok */ const k = cur();
    const mtf = TFS.map(([tf, n]) => { const A = P.A[tf]; const b = A ? BIAS[A.bias] : null; return `<span class="pill ${b ? b[1] : ""}">${n}: ${b ? b[0] : "…"}</span>`; }).join(" ");
    const al = TFS.map(([tf]) => P.A[tf]?.bias).filter(Boolean); const uni = al.length === 3 && al.every(x => x === al[0]) ? (al[0] === "range" ? "üç zaman dilimi de kararsız" : `üç zaman dilimi uyumlu: ${BIAS[al[0]][0].toLowerCase()}`) : al.length === 3 ? "zaman dilimleri uyumsuz: büyük zaman dilimini öncele, küçük pozisyon" : "";
    const expanded = name => box.querySelector('details[data-plan="'+name+'"]')?.open ? "open" : "";
    let body = '<div class="sub mt">Mumlar yükleniyor…</div>';
    if (k) { const { A, p, ps, side, pl, C } = k; const f = v => PA.usd(v, dg(v)); const pct = v => PA.pct((v / pl.entry - 1) * 100, 2);
      const lev = C.lev[st.main?.coin] || 5, eq = eqOf(), sz = sizeFor(eq, C.risk, pl.stopPct);
      const sides = [["long", "Long planı"], ["short", "Short planı"], ...(ps ? [["pos", `Pozisyonum (${ps.szi > 0 ? "LONG" : "SHORT"})`]] : [])];
      body = `<details class="planFold" data-plan="risk" ${expanded("risk")}><summary>Risk ve stop ayarları · %${PA.num(C.risk, 2)} risk</summary><div class="sub mt">ATR(14) ${f(A.atr)} (%${PA.num(A.atr / p * 100, 2)}) · EMA21 ${A.E21 ? f(A.E21) : "—"} · EMA50 ${A.E50 ? f(A.E50) : "—"} · yapı: ${A.hh == null ? "—" : (A.hh ? "yükselen" : "alçalan") + " tepeler, " + (A.hl ? "yükselen" : "alçalan") + " dipler"}</div>
        <div class="plcfg mt"><label>Risk / işlem <input data-plcfg="riskPct" inputmode="decimal" value="${PA.num(C.risk, 2)}">% hesap</label>
          <label>Hedef R:R 1 : <input data-plcfg="minRR" inputmode="decimal" value="${PA.num(C.rr, 1)}"></label>
          <label>Maks. stop (${TFS.find(x => x[0] === P.tf)[1]}) <input data-plcfg="maxStop" inputmode="decimal" value="${PA.num(C.max[P.tf], 1)}">%</label>
          <span class="seg seg-sm"><button data-plmode="yapi" class="${C.mode === "yapi" ? "on" : ""}" title="Son dip/tepe + ATR payı">SL: yapı</button><button data-plmode="sabit" class="${C.mode === "sabit" ? "on" : ""}" title="Girişten sabit %">SL: sabit %</button></span></div></details>
        <div class="seg seg-sm mt">${sides.map(([s2, n]) => `<button data-plside="${s2}" class="${side === s2 ? "on" : ""}">${n}</button>`).join("")}</div>
        <table class="compact mt pltab"><tr><th></th><th class="r">Fiyat</th><th class="r">Girişe göre</th><th class="r">R</th><th>Dayanak</th></tr>
          <tr><td>Giriş${side === "pos" ? " (pozisyon)" : " (güncel)"}</td><td class="r">${f(pl.entry)}</td><td></td><td></td><td class="sub">${side === "pos" ? "ortalama giriş" : "piyasa"}</td></tr>
          <tr class="plsl"><td><b>SL</b></td><td class="r"><b>${f(pl.sl)}</b></td><td class="r">${pct(pl.sl)}</td><td class="r">${pl.lock ? "kâr kilidi" : "−1R"}</td><td class="sub">${esc(pl.slHow)}</td></tr>
          <tr class="pltp"><td><b>TP1</b></td><td class="r"><b>${f(pl.tp1)}</b></td><td class="r">${pct(pl.tp1)}</td><td class="r">${PA.num(pl.r1, 1)}R</td><td class="sub">${esc(pl.tp1How)}</td></tr>
          <tr class="pltp"><td><b>TP2</b></td><td class="r"><b>${f(pl.tp2)}</b></td><td class="r">${pct(pl.tp2)}</td><td class="r">${PA.num(pl.r2, 1)}R</td><td class="sub">${esc(pl.tp2How)}</td></tr></table>
        <div class="plsz mt"><div><span class="sub">Stop mesafesi</span><b>fiyatın %${PA.num(pl.stopPct, 2)}</b><span class="sub">${lev}x'te teminatın %${PA.num(pl.stopPct * lev, 1)}'i</span></div>
          <div><span class="sub">Hesap riski</span><b>%${PA.num(C.risk, 2)}${eq ? ` = ${PA.usd(eq * C.risk / 100, 2)}` : ""}</b><span class="sub">${eq ? "hesap " + PA.usd(eq, 0) : "hesap okunamadı"}</span></div>
          <div><span class="sub">Önerilen büyüklük</span><b>${sz ? PA.usd(sz, 0) : "—"}</b><span class="sub">${sz ? `${lev}x'te teminat ${PA.usd(sz / lev, 0)}` : "hesap × risk% ÷ stop%"}</span></div></div>
        ${side !== "pos" && sz ? `<button class="btn sm mt" data-plsize="${Math.round(sz)}">Bu büyüklüğü kullan (${PA.usd(sz, 0)})</button>` : ""}
        ${pl.warn.map(w => `<div class="note warn mt" style="padding:6px 10px">${esc(w)}</div>`).join("")}
        <details class="planFold" data-plan="exit" ${expanded("exit")}><summary>Plan ne zaman geçersiz olur?</summary><p class="sub mt">Tez bozulması: ${TFN[P.tf]} mum ${f(pl.sl)} ${pl.side === "long" ? "altında" : "üstünde"} kapanırsa ${pl.side === "long" ? "long" : "short"} tezi geçersiz. Planlı yönetim: ${pl.block ? "ilk karşı seviyede kısmi kâr al ve SL'yi girişe çek; " : ""}TP1'de (1:${PA.num(pl.r1, 1)}) yarısını kapat, kalanı TP2'ye (1:${PA.num(pl.r2, 1)}) bırak. 1:${PA.num(C.rr, 1)} oranında kâra geçmek için ${PA.num(1 + C.rr, 0)} işlemden 1'inin tutması yeter (%${PA.num(100 / (1 + C.rr), 0)} isabet).</p></details>
        <div class="row mt" style="gap:6px"><button class="btn sm pri" data-plfill>TP ve SL’yi doldur</button><label class="check sub"><input type="checkbox" data-plshow ${P.show ? "checked" : ""}> Grafikte göster</label></div>`; }
    /* trend çizgileri ayrı kartta (geniş ekranda sağ sütunun üstünde) */
    const tbx = el.querySelector("#avTrend"); if (tbx) { if (force) tbx.style.minHeight = ""; else tbx.style.minHeight = tbx.offsetHeight + "px"; PA.setHTML(tbx, `<details class="planFold" ${tbx.querySelector("details")?.open ? "open" : ""}><summary>Trend çizgileri ve eğim</summary>${trendBox()}</details>`); }
    /* canlı yenilemede kart kısalmasın (altındaki işlem paneli ve defter yukarı aşağı kaymasın); kullanıcı işleminde serbest */
    if (!box.dataset.foldReady) { box.dataset.foldReady = "1"; box.addEventListener("toggle", () => { box.style.minHeight = ""; }, true); tbx?.addEventListener("toggle", () => { tbx.style.minHeight = ""; }, true); }
    if (force) box.style.minHeight = ""; else box.style.minHeight = box.offsetHeight + "px";
    PA.setHTML(box, `<div class="flex"><h3 style="margin:0">Seviye planı</h3><div class="seg seg-sm">${TFS.map(([tf, n]) => `<button data-pltf="${tf}" class="${P.tf === tf ? "on" : ""}">${n}</button>`).join("")}</div></div>
      <div class="mt">${mtf}</div>${uni ? `<div class="sub" style="margin-top:4px">${esc(uni)}</div>` : ""}${body}${el.querySelector("#avTrend") ? "" : trendBox()}
      <details class="planFold" data-plan="help" ${expanded("help")}><summary>Plan nasıl okunur?</summary><p class="sub" style="margin-top:6px">R oranları fiyat mesafesidir (ücret hariç); işlem panelindeki R:R de aynı ölçüdedir. Destek/direnç son salınım tepe ve diplerinden hesaplanır. "SL: yapı" son dip/tepenin ATR payı ötesi (önerilen); "SL: sabit %" girişten tam o kadar. "%3–5 stop" fiyat mesafesidir, teminatın değil; asıl sınır hesap riskidir (işlem başına %1–2), büyüklük buna göre hesaplanır. </p></details><p class="sub">Karar destek içindir. Yatırım tavsiyesi değildir.</p>`);
  }
  el.addEventListener("click", e => {
    const t = e.target.closest("[data-pltf]"); if (t) { P.tf = t.dataset.pltf; api.setRes(P.tf); load(P.tf); render(true); return; }
    const tb = e.target.closest("[data-pltr]"); if (tb) { const v = tb.dataset.pltr; let sel = trSel();
      if (v === "auto") sel = null; else if (v === "none") sel = []; else { sel = sel ? [...sel] : []; sel = sel.includes(v) ? sel.filter(x => x !== v) : [...sel, v]; load(v); }
      setCfg({ trendTf: sel }); render(true); api.redraw(); return; }
    const vb = e.target.closest("[data-plvd]"); if (vb) { const v = vb.dataset.plvd; let cur2 = vdOn(); cur2 = cur2.includes(v) ? cur2.filter(x => x !== v) : [...cur2, v]; if (!cur2.length) cur2 = [v === "long" ? "short" : "long"];
      setCfg({ trendVd: cur2 }); render(true); api.redraw(); return; }
    const s = e.target.closest("[data-plside]"); if (s) { P.side = s.dataset.plside; render(true); api.redraw(); return; }
    const md = e.target.closest("[data-plmode]"); if (md) { setCfg({ slMode: md.dataset.plmode }); render(true); api.redraw(); return; }
    const zs = e.target.closest("[data-plsize]"); if (zs) { const u = el.querySelector("#avTrade #tUsd"); if (u) { u.value = zs.dataset.plsize; u.dispatchEvent(new Event("input", { bubbles: true })); u.scrollIntoView({ block: "center", behavior: "smooth" }); PA.toast?.(`Özel tutar ${PA.usd(+zs.dataset.plsize, 0)}: Long/Short düğmesiyle bu büyüklükte işlem açılır`); } return; }
    if (e.target.closest("[data-plfill]")) { const k = cur(); if (!k) return; const tr = el.querySelector("#avTrade"); const tp = tr?.querySelector("#tTp"), sl = tr?.querySelector("#tSl");
      const v = x => String(+x.toPrecision(6)); if (tp) { tp.value = v(k.pl.tp1); tp.dispatchEvent(new Event("input", { bubbles: true })); } if (sl) { sl.value = v(k.pl.sl); sl.dispatchEvent(new Event("input", { bubbles: true })); }
      PA.toast?.(tp ? `TP ${v(k.pl.tp1)} · SL ${v(k.pl.sl)} yazıldı${k.side === "pos" ? "; pozisyona uygulamak için işlem panelindeki TP/SL düğmesine bas" : "; long/short düğmesiyle emir verirken uygulanır"}` : "İşlem paneli bulunamadı"); tp?.scrollIntoView({ block: "center", behavior: "smooth" }); }
  });
  el.addEventListener("change", e => { if (e.target.matches?.("[data-plshow]")) { P.show = e.target.checked; api.redraw(); return; }
    const c = e.target.closest?.("[data-plcfg]"); if (!c) return; const v = PA.parseNum ? PA.parseNum(c.value) : parseFloat(c.value); const k = c.dataset.plcfg;
    if (k === "riskPct" && v > 0 && v <= 10) setCfg({ riskPct: v }); else if (k === "minRR" && v >= 1 && v <= 10) setCfg({ minRR: v });
    else if (k === "maxStop" && v > 0 && v <= 50) setCfg({ maxStop: { ...cfg().max, [P.tf]: v } }); else PA.toast?.("Geçersiz değer");
    render(true); api.redraw(); });
  P.render = render; P.load = () => TFS.forEach(([tf]) => load(tf));
  P.load(); P.iv = setInterval(() => { if (!st.dead) P.load(); }, 120e3);
  return P;
};
})();
