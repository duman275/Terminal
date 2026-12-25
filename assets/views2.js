/* Quantico – görünümler 2: Döngü & Opsiyon, Perp DEX & CEX, Airdrop, Haberler & analistler, Öneri, Ayarlar */
"use strict";
(() => {
const { $, esc, S, M } = PA; const V = PA.views; const card = PA.card;
const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

/* ================= DÖNGÜ & OPSİYON ================= */
V.opsiyon = () => {
  const cy = M.markets?.cycle; const se = M.markets?.seasonality; const oc = M.markets?.onchain;
  if (cy) {
    const p = cy.projection;
    $("#cycTable").innerHTML = `<div class="scroll"><table><tr><th>Döngü</th><th class="r">Yarılanma → tepe</th><th class="r">Tepe</th><th class="r">Dip</th><th class="r">Tepe → dip</th><th class="r">Düşüş</th></tr>${cy.cycles.map(c =>
      `<tr ${c.current ? 'class="hl"' : ""}><td>${c.top.slice(0, 4)}${c.current ? ' <span class="pill">şimdiki</span>' : ""}</td><td class="r">${c.daysHalvingToTop} gün</td>
      <td class="r">${PA.usd(c.topPrice)}<div class="sub">${PA.fmtDate(c.top)}</div></td><td class="r">${PA.usd(c.bottomPrice)}<div class="sub">${PA.fmtDate(c.bottom)}${c.current ? " (şimdilik)" : ""}</div></td>
      <td class="r">${c.daysTopToBottom} gün</td><td class="r neg">${PA.pct(c.drawdown)}</td></tr>`).join("")}</table></div>`;
    $("#cycProj").innerHTML = `
      <div class="grid g3">
        <div class="stat"><div class="k">Tepeden bu yana</div><div class="v">${p.daysSinceTop} gün</div><div class="d">Geçmiş dipler: ${p.pastDaysTopToBottom.join(" / ")} gün</div></div>
        <div class="stat"><div class="k">Tarihsel dip penceresi</div><div class="v sm">${PA.fmtDate(p.bottomWindow[0])} – ${PA.fmtDate(p.bottomWindow[1])}</div><div class="d">${new Date() > new Date(p.bottomWindow[1]) ? "Pencere geçti; dip oluştuysa yeni döngü başlıyor olabilir" : "Pencere içinde veya yaklaşılıyor"}</div></div>
        <div class="stat"><div class="k">Analoji dip aralığı</div><div class="v sm">${PA.usd(p.bottomPriceRange[0])} – ${PA.usd(p.bottomPriceRange[1])}</div><div class="d">Geçmiş düşüşler ${p.pastDrawdowns.map(x => PA.pct(x, 0)).join(", ")} · azalan trend ${PA.pct(p.trendDrawdown, 0)}</div></div>
      </div>
      <p class="sub" style="margin-top:10px">Bu döngüde şimdiye kadarki en düşük seviye ${PA.usd(p.lowSoFar)} (${PA.fmtDate(p.lowSoFarDate)}), düşüş ${PA.pct(p.drawdownNow)}. Önceki döngülerin yüzde düşüşleri azalarak geldiği için analoji aralığı alt sınır olarak okunmalı. Zincir üstü tabanlar: gerçekleşmiş fiyat ${PA.usd(oc?.realizedPrice)}, 200H SMA ${PA.usd(oc?.sma200w)}. Geçmiş ayı dipleri genellikle bu iki seviyenin altında ya da çevresinde oluştu.</p>`;
  }
  if (se) {
    const years = Object.keys(se.monthly).filter(y => +y >= 2013).sort();
    $("#seasonTbl").innerHTML = `<div class="scroll"><table class="heat compact"><tr><th>Yıl</th>${MONTHS.map(m => `<th class="r">${m}</th>`).join("")}<th class="r">Q4</th></tr>${years.map(y =>
      `<tr ${se.midtermYears.includes(y) ? 'class="hl"' : ""}><th>${y}${se.midtermYears.includes(y) ? " ★" : ""}</th>${se.monthly[y].map(v => `<td class="r" style="${PA.heat(v, 40)}">${v == null ? "" : v.toFixed(0)}</td>`).join("")}
      <td class="r" style="${PA.heat(se.quarters[y]?.[3], 60)}"><b>${se.quarters[y]?.[3] == null ? "" : se.quarters[y][3].toFixed(0)}</b></td></tr>`).join("")}
      <tr><th>Medyan</th>${MONTHS.map((_, i) => { const v = PA.median(years.map(y => se.monthly[y][i])); return `<td class="r"><b>${v == null ? "" : v.toFixed(0)}</b></td>`; }).join("")}<td></td></tr></table></div>
      <p class="sub" style="margin-top:6px">★ ABD ara seçim yılı. Aylık BTC getirisi (%). Ara seçim yılı Q4: ${Object.entries(se.midtermQ4).filter(([y, v]) => v != null && +y > 2012).map(([y, v]) => `${y} ${PA.pct(v, 0)}`).join(" · ")}. Ara seçim sonrası Q1: ${Object.entries(se.q1AfterMidterm).filter(([y, v]) => v != null && +y > 2012).map(([y, v]) => `${y} ${PA.pct(v, 0)}`).join(" · ")}.</p>`;
  }
  const sel = $("#optCur"); const have = [...sel.options].map(o => o.value);
  PA.deriveAssets().filter(a => !have.includes(a)).forEach(a => sel.insertAdjacentHTML("beforeend", `<option value="${esc(a)}">${esc(a)} (Derive)</option>`));
  V.derive(); V.chain();
  const cur = sel.value; const o = PA.optionsFor(cur);
  if (!o) { $("#optTbl").innerHTML = '<div class="sub">Opsiyon verisi yok.</div>'; }
  else {
    $("#optSrc").textContent = o.src === "Derive" ? `Derive · ${PA.ago(o.at)}` : o.live ? `${o.src || "Deribit"} canlı · ${PA.ago(o.at)}` : `Deribit günlük özet · ${PA.ago(o.at)}`;
    const ex = o.expiries.filter(e => e.T > 0.01);
    $("#optTbl").innerHTML = `<div class="scroll"><table><tr><th>Vade</th><th class="r">Vadeli</th><th class="r">ATM IV</th><th class="r">%10</th><th class="r">%25</th><th class="r">Medyan</th><th class="r">%75</th><th class="r">%90</th><th class="r">P/C OI</th><th class="r">Max pain</th><th class="r">Put eğimi</th></tr>${ex.map(e => {
      const q = z => PA.lnQuantile(e.F, e.atmIV, e.T, z);
      return `<tr><td><b>${e.exp}</b><div class="sub">${Math.round(e.T * 365)} gün</div></td><td class="r">${PA.usd(e.F)}</td><td class="r">%${PA.num(e.atmIV, 1)}</td>
      ${[10, 25, 50, 75, 90].map(k => `<td class="r">${PA.usd(q(PA.Z[k]))}</td>`).join("")}<td class="r">${PA.num(e.pcRatio, 2)}</td><td class="r">${PA.usd(e.maxPain)}</td><td class="r">${PA.num(e.skew90_110, 1)}</td></tr>`; }).join("")}</table></div>`;
    // koni grafiği
    const spot = PA.spotOf(cur) ?? ex[0]?.F;
    const today = new Date().toISOString().slice(0, 10);
    const pts = z => [[today, spot], ...ex.map(e => [e.date, PA.lnQuantile(e.F, e.atmIV, e.T, z)])];
    const hist = (M.markets?.onchain?.weekly || []).slice(-60).map(w => [w[0], cur === "BTC" ? w[1] : null]).filter(x => x[1]);
    const fc = (M.intel?.forecasts || []).filter(f => f.asset === cur);
    PA.lineChart($("#optCone"), [
      ...(hist.length ? [{ data: hist, color: "var(--c1)" }] : []),
      { data: pts(0), color: "var(--ink)", w: 1.5, dash: true },
      ...(fc.length ? [{ data: [[today, spot], ...fc.map(f => [f.date, f.base])], color: "var(--c3)", w: 2, dot: true },
        { data: [[today, spot], ...fc.map(f => [f.date, f.bear])], color: "var(--bad)", w: 1, dash: true },
        { data: [[today, spot], ...fc.map(f => [f.date, f.bull])], color: "var(--good)", w: 1, dash: true }] : []),
    ], { bands: [{ hi: pts(PA.Z[90]), lo: pts(PA.Z[10]), color: "var(--c2)", op: .12 }, { hi: pts(PA.Z[75]), lo: pts(PA.Z[25]), color: "var(--c2)", op: .2 }],
      fmt: v => "$" + (v >= 1000 ? (v / 1000).toFixed(0) + "k" : v.toFixed(0)), label: "Opsiyon ima dağılımı konisi",
      vlines: M.markets?.cycle && cur === "BTC" ? [{ x: M.markets.cycle.projection.bottomWindow[1], label: "dip penceresi sonu" }] : [] });
  }
  PA.calcProb();
  $("#fcOpt").innerHTML = PA.forecastTable(cur);
  V.optJournal();
};
PA.calcProb = () => {
  const cur = $("#optCur").value, date = $("#pDate").value, K = PA.parseNum($("#pTarget").value);
  const iv = PA.ivForDate(cur, date);
  if (!iv || !(K > 0)) { $("#pOut").innerHTML = '<span class="sub">Tarih ve hedef fiyat gir.</span>'; return; }
  const p = PA.probAbove(iv.F, iv.iv, iv.T, K);
  $("#pOut").innerHTML = `<div class="grid g3"><div class="stat"><div class="k">${PA.usd(K)} üzerinde</div><div class="v pos">%${(p * 100).toFixed(1)}</div></div>
    <div class="stat"><div class="k">${PA.usd(K)} altında</div><div class="v neg">%${((1 - p) * 100).toFixed(1)}</div></div>
    <div class="stat"><div class="k">Ima vol / vadeli</div><div class="v sm">%${PA.num(iv.iv, 1)} · ${PA.usd(iv.F)}</div><div class="d">${iv.from}–${iv.to} vadelerinden enterpolasyon</div></div></div>
    <p class="sub" style="margin-top:6px">Risk-nötr lognormal olasılık. Piyasanın fiyatladığı olasılıktır, gerçek olasılık değildir; döngü ve analist görüşleriyle birlikte yorumla.</p>`;
};

/* Opsiyon zinciri: varlık + vade seçimi, kullanım fiyatı tablosu */
PA.chain = { cur: "BTC", exp: null, range: 0.3 };
V.chain = () => {
  const cs = $("#chCur"); if (!cs) return; const C = PA.chain;
  const assets = [...PA.OPT_ASSETS, ...PA.deriveAssets().filter(a => !PA.OPT_ASSETS.includes(a))];
  cs.innerHTML = assets.map(a => `<option value="${a}" ${a === C.cur ? "selected" : ""}>${a}${PA.OPT_ASSETS.includes(a) ? "" : " (Derive)"}</option>`).join("");
  const o = PA.OPT_ASSETS.includes(C.cur) ? PA.optionsFor(C.cur) : PA.deriveFor(C.cur);
  const ex = (o?.expiries || []).filter(e => e.rows?.length);
  if (!ex.length) { $("#chExp").innerHTML = ""; $("#chInfo").innerHTML = '<div class="sub">Bu varlık için zincir verisi yüklenemedi (Deribit ve OKX erişilemiyor olabilir).</div>'; $("#chTbl").innerHTML = ""; return; }
  if (!ex.some(e => e.exp === C.exp)) C.exp = (ex.find(e => e.T * 365 > 6) || ex[0]).exp;
  $("#chExp").innerHTML = ex.map(e => `<option value="${esc(e.exp)}" ${e.exp === C.exp ? "selected" : ""}>${esc(e.exp)} · ${Math.round(e.T * 365)} gün</option>`).join("");
  $("#chRange").value = String(C.range);
  const e = ex.find(x => x.exp === C.exp); const F = e.F;
  const rows = e.rows.filter(r => Math.abs(r.k / F - 1) <= C.range);
  const maxOi = Math.max(...rows.map(r => Math.max(r.C?.oi || 0, r.P?.oi || 0)), 1);
  const atm = rows.reduce((b, r) => Math.abs(r.k - F) < Math.abs(b.k - F) ? r : b, rows[0] || {});
  const usd = m => m == null ? "—" : PA.usd(m * F, F * m < 10 ? 2 : 0);
  const cell = (x, side) => x ? [`%${PA.num(x.iv, 0)}`, `<span style="${x.oi >= maxOi * 0.5 ? "font-weight:700;color:var(--warn)" : ""}">${PA.num(x.oi, x.oi < 10 ? 2 : 0)}</span>`, usd(x.mark), x.d != null ? PA.num(x.d, 2) : "—"] : ["", "", "", ""];
  $("#chInfo").innerHTML = `<div class="grid g4">
    <div class="stat"><div class="k">Vadeli fiyat</div><div class="v sm">${PA.usd(F)}</div><div class="d">${esc(e.exp)} · ${Math.round(e.T * 365)} gün · ${esc(o.src || "Deribit")}</div></div>
    <div class="stat"><div class="k">ATM ima oynaklık</div><div class="v sm">%${PA.num(e.atmIV, 1)}</div><div class="d">beklenen ±1σ hareket ${PA.usd(F * e.atmIV / 100 * Math.sqrt(e.T))}</div></div>
    <div class="stat"><div class="k">Put / call OI</div><div class="v sm">${PA.num(e.pcRatio, 2)}</div><div class="d">call ${PA.num(e.callOI, 0)} · put ${PA.num(e.putOI, 0)}</div></div>
    <div class="stat"><div class="k">Max pain</div><div class="v sm">${PA.usd(e.maxPain)}</div><div class="d">opsiyon alıcılarının en az kazandığı vade fiyatı</div></div></div>`;
  $("#chTbl").innerHTML = `<tr><th class="r">IV</th><th class="r">OI</th><th class="r">Fiyat</th><th class="r">Delta</th><th class="r" style="background:var(--chip)">Kullanım</th><th class="r">IV</th><th class="r">OI</th><th class="r">Fiyat</th><th class="r">Delta</th></tr>
    <tr><th colspan="4" class="r pos">CALL</th><th></th><th colspan="4" class="neg">PUT</th></tr>` + rows.map(r => { const c = cell(r.C), p = cell(r.P);
    return `<tr class="${r === atm ? "hl" : ""}">${c.map(x => `<td class="r">${x}</td>`).join("")}<td class="r" style="background:var(--chip)"><b>${PA.num(r.k, r.k < 10 ? 2 : 0)}</b></td>${p.map(x => `<td class="r">${x}</td>`).join("")}</tr>`; }).join("");
};
document.addEventListener("change", e => { const C = PA.chain;
  if (e.target.id === "chCur") { C.cur = e.target.value; C.exp = null; V.chain(); } else if (e.target.id === "chExp") { C.exp = e.target.value; V.chain(); } else if (e.target.id === "chRange") { C.range = +e.target.value; V.chain(); } });

/* Derive opsiyon piyasası: varlık özeti + seçilen varlığın vadeleri, Deribit ile ATM IV karşılaştırması */
PA.dvCur = "HYPE";
V.derive = () => {
  const el = $("#dvBox"); if (!el) return; const D = M.derive;
  if (!D?.assets) { el.innerHTML = '<div class="sub">Derive verisi bir sonraki güncellemede gelecek.</div>'; return; }
  const list = Object.entries(D.assets).sort((a, b) => b[1].oiUsd - a[1].oiUsd);
  if (!D.assets[PA.dvCur]) PA.dvCur = list[0][0];
  const near30 = a => a.expiries.reduce((b, e) => Math.abs(e.days - 30) < Math.abs(b.days - 30) ? e : b, a.expiries[0]);
  const dbIv = (cur, days) => { const o = M.deribit[cur]; if (!o?.expiries?.length) return null; const e = o.expiries.reduce((b, e) => Math.abs(e.T * 365 - days) < Math.abs(b.T * 365 - days) ? e : b, o.expiries[0]); return e.atmIV; };
  const a = D.assets[PA.dvCur];
  el.innerHTML = `<div class="scroll"><table><tr><th>Varlık</th><th class="r">Fiyat</th><th class="r">Açık pozisyon</th><th class="r">Put/Call</th><th class="r">~30g ATM IV</th><th class="r">Deribit ~30g IV</th><th class="r">25Δ çarpıklık</th></tr>${list.map(([k, v]) => {
      const e = near30(v); const db = dbIv(k, e.days);
      return `<tr class="${k === PA.dvCur ? "hl" : ""}" data-dv="${esc(k)}" style="cursor:pointer"><td><b>${esc(k)}</b> <span class="sub">${v.expiries.length} vade</span></td><td class="r">${PA.usd(v.spot)}</td><td class="r">${PA.big(v.oiUsd)}</td>
        <td class="r">${PA.num(v.pcr, 2)}</td><td class="r">%${PA.num(e.atmIv, 0)} <span class="sub">${Math.round(e.days)}g</span></td><td class="r">${db ? "%" + PA.num(db, 0) : "—"}</td>
        <td class="r ${e.skew25 > 0 ? "neg" : "pos"}">${e.skew25 == null ? "—" : PA.num(e.skew25, 1)}</td></tr>`; }).join("")}</table></div>
    <h3 class="mt">${esc(PA.dvCur)} vadeleri</h3>
    <div class="scroll"><table><tr><th>Vade</th><th class="r">Vadeli</th><th class="r">ATM IV</th><th class="r">%10</th><th class="r">Medyan</th><th class="r">%90</th><th class="r">Call OI</th><th class="r">Put OI</th><th class="r">P/C</th><th class="r">Max pain</th><th>En yoğun kullanım fiyatları</th></tr>${a.expiries.filter(e => e.days > 0.05).map(e => {
      const T = e.days / 365, q = z => PA.lnQuantile(e.fwd, e.atmIv, T, z);
      return `<tr><td><b>${PA.dvExp(e.exp)}</b><div class="sub">${Math.round(e.days)} gün</div></td><td class="r">${PA.usd(e.fwd)}</td><td class="r">%${PA.num(e.atmIv, 1)}</td>
        <td class="r">${PA.usd(q(PA.Z[10]))}</td><td class="r">${PA.usd(q(0))}</td><td class="r">${PA.usd(q(PA.Z[90]))}</td><td class="r">${PA.num(e.callOi, 0)}</td><td class="r">${PA.num(e.putOi, 0)}</td>
        <td class="r">${PA.num(e.pcr, 2)}</td><td class="r">${PA.usd(e.maxPain)}</td><td class="sub">${(e.topOi || []).slice(0, 4).map(t => `${PA.num(t.k, 4)} ${t.c >= t.p ? "C" : "P"}`).join(" · ")}</td></tr>`; }).join("")}</table></div>
    <p class="sub">Derive zincir üstü opsiyon borsası; BTC, ETH, SOL, HYPE dışında LIT, DRV, VVV, PUMP, ZEC, XRP, NVDA, endeks ve emtia opsiyonları da var. Açık pozisyon adet × spot fiyattır. 25Δ çarpıklık = put IV − call IV (pozitifse piyasa düşüşe karşı korunma alıyor). %10/%90 aralığı ATM IV ile lognormal hesaplanır. Bu varlıklar yukarıdaki olasılık hesaplayıcısında da seçilebilir. Kaynak: Derive · ${PA.ago(D.asOf)}.</p>`;
};
document.addEventListener("click", e => { const r = e.target.closest("[data-dv]"); if (r) { PA.dvCur = r.dataset.dv; V.derive(); } });

/* Opsiyon işlem günlüğü */
V.optJournal = () => {
  const list = S.options;
  const curEx = c => (PA.optionsFor(c)?.expiries || []).filter(e => e.T > 0.005);
  $("#ojExp").innerHTML = curEx($("#ojCur").value).map(e => `<option value="${e.exp}">${e.exp}</option>`).join("");
  if (!list.length) { $("#ojTable").innerHTML = '<tr><td class="sub">Henüz opsiyon işlemi yok.</td></tr>'; return; }
  const fcFor = (cur, d) => { const f = (M.intel?.forecasts || []).filter(x => x.asset === cur); if (!f.length) return null;
    return f.reduce((b, x) => Math.abs(new Date(x.date) - new Date(d)) < Math.abs(new Date(b.date) - new Date(d)) ? x : b, f[0]); };
  $("#ojTable").innerHTML = `<tr><th>İşlem</th><th class="r">Adet</th><th class="r">Prim</th><th class="r">Şu an</th><th class="r">K/Z</th><th class="r">Başabaş</th><th class="r">ITM olasılığı</th><th class="r">Claude ayı / baz / boğa'da</th><th></th></tr>` + list.map((t, i) => {
    const o = PA.optionsFor(t.cur); const e = o?.expiries.find(x => x.exp === t.exp);
    const row = e?.rows?.find(r => r.k === +t.strike); const leg = row?.[t.type];
    const markUsd = leg ? leg.mark * e.F : null; const sgn = t.side === "long" ? 1 : -1;
    const pnl = markUsd != null ? (markUsd - t.premium) * t.qty * sgn : null;
    const be = t.type === "C" ? +t.strike + +t.premium : +t.strike - +t.premium;
    const pItm = e ? (t.type === "C" ? PA.probAbove(e.F, leg?.iv || e.atmIV, e.T, +t.strike) : 1 - PA.probAbove(e.F, leg?.iv || e.atmIV, e.T, +t.strike)) : null;
    const f = e ? fcFor(t.cur, e.date) : null;
    const pay = S0 => ((t.type === "C" ? Math.max(0, S0 - t.strike) : Math.max(0, t.strike - S0)) - t.premium) * t.qty * sgn;
    return `<tr><td><b>${t.side === "long" ? "Alış" : "Satış"} ${t.cur}-${t.exp}-${t.strike}-${t.type}</b><div class="sub">${t.type === "C" ? "Call" : "Put"} · ${e ? Math.round(e.T * 365) + " gün kaldı" : "vade bulunamadı"}</div></td>
      <td class="r">${t.qty}</td><td class="r">${PA.usd(t.premium, 0)}</td><td class="r">${markUsd != null ? PA.usd(markUsd, 0) : "—"}</td><td class="r ${PA.cls(pnl)}">${pnl != null ? PA.usd(pnl, 0) : "—"}</td>
      <td class="r">${PA.usd(be)}</td><td class="r">${pItm != null ? "%" + (pItm * 100).toFixed(0) : "—"}</td>
      <td class="r">${f ? [f.bear, f.base, f.bull].map(x => `<span class="${PA.cls(pay(x))}">${PA.usd(pay(x), 0)}</span>`).join(" / ") : "—"}</td>
      <td class="r"><button class="ghost" data-ojdel="${i}" aria-label="Sil">✕</button></td></tr>`; }).join("");
};

/* ================= PERP DEX & CEX ================= */
V.perp = () => {
  const P = M.markets?.perps; if (!P) { $("#perpTbl").innerHTML = '<div class="sub">Günlük veri yüklenemedi.</div>'; return; }
  const exHL = $("#exHL").checked;
  $("#perpTbl").innerHTML = `<div class="scroll"><table><tr><th>Protokol</th><th class="r">Token</th><th class="r">FDV</th><th class="r">Piyasa değ.</th><th class="r">24s hacim</th><th class="r">Açık pozisyon</th><th class="r">Yıllık ücret</th><th class="r">FDV/OI</th><th class="r">FDV/günlük hacim</th><th class="r">FDV/ücret</th><th class="r">30g</th></tr>${P.slice().sort((a, b) => (b.vol24h || 0) - (a.vol24h || 0)).map(p =>
    `<tr ${p.name === "Variational" ? 'class="hl"' : ""}><td><span class="coin">${p.symbol ? PA.coinIcon({ sym: p.symbol, cgId: p.cgId || p.gecko, kind: "crypto" }, 18) : PA.projIcon(p.name, null, 18)}<b>${esc(p.name)}</b></span> ${p.tge ? "" : '<span class="pill warn">TGE yok</span>'}</td><td class="r">${p.symbol ? esc(p.symbol) + " " + PA.usd(p.price, p.price < 1 ? 4 : 2) : "—"}</td>
    <td class="r">${PA.big(p.fdv)}</td><td class="r">${PA.big(p.mcap)}</td><td class="r">${PA.big(p.vol24h)}</td><td class="r">${PA.big(p.oi)}</td><td class="r">${PA.big(p.feesAnn)}</td>
    <td class="r">${PA.num(p.fdvOi, 1)}</td><td class="r">${PA.num(p.fdvVol, 2)}</td><td class="r">${PA.num(p.fdvFees, 1)}</td><td class="r ${PA.cls(p.chg30d)}">${PA.pct(p.chg30d)}</td></tr>`).join("")}</table></div>
    <p class="sub" style="margin-top:6px">Hacim ve OI: CoinGecko türev borsa verisi · ücretler: DefiLlama (son 30 gün × 12) · ${PA.ago(M.markets.updated)}. Variational sıfır ücretli RFQ modeli kullandığı için ücret çarpanı yok.</p>`;
  const m = PA.peerMultiples(exHL); const v = PA.impliedFdv("Variational", exHL);
  $("#perpVal").innerHTML = `<div class="grid g3">
      <div class="stat"><div class="k">Emsal medyan FDV/OI</div><div class="v">${PA.num(m.fdvOi, 1)}x</div><div class="d">çeyrekler ${PA.num(m.q25Oi, 1)}x – ${PA.num(m.q75Oi, 1)}x</div></div>
      <div class="stat"><div class="k">Emsal medyan FDV/günlük hacim</div><div class="v">${PA.num(m.fdvVol, 2)}x</div><div class="d">çeyrekler ${PA.num(m.q25Vol, 2)}x – ${PA.num(m.q75Vol, 2)}x</div></div>
      <div class="stat"><div class="k">Emsal sayısı</div><div class="v">${m.n}</div><div class="d">${exHL ? "Hyperliquid hariç" : "Hyperliquid dahil"}</div></div></div>
    ${v ? `<h3 style="margin-top:14px">Variational için emsal değerleme</h3><div class="grid g3">
      <div class="stat"><div class="k">OI'ye göre</div><div class="v">${PA.big(v.byOi)}</div><div class="d">OI ${PA.big(v.row.oi)}</div></div>
      <div class="stat"><div class="k">Hacme göre</div><div class="v">${PA.big(v.byVol)}</div><div class="d">24s hacim ${PA.big(v.row.vol24h)}</div></div>
      <div class="stat"><div class="k">Aralık (çeyrekler)</div><div class="v sm">${PA.big(v.lo)} – ${PA.big(v.hi)}</div><div class="d">orta nokta ${PA.big(v.mid)}</div></div></div>
      <p class="sub" style="margin-top:6px">Hacim çarpanı, hacmi yüksek ama ücreti düşük platformlarda (sıfır ücretli modeller) değeri olduğundan yüksek gösterebilir. OI çarpanı genelde daha muhafazakârdır.</p>` : ""}`;
  const T = M.markets?.tgePerformance || [];
  $("#tgeTbl").innerHTML = `<div class="scroll"><table><tr><th>Token</th><th class="r">Başlangıç</th><th class="r">7 gün</th><th class="r">30 gün</th><th class="r">90 gün</th><th class="r">180 gün</th><th class="r">Bugün</th><th class="r">FDV</th></tr>${T.map(t =>
    `<tr><td><span class="coin">${PA.coinIcon({ sym: t.symbol, cgId: t.id, kind: "crypto" }, 18)}<b>${esc(t.symbol)}</b></span> <span class="sub">${esc(t.name)}</span></td><td class="r">${PA.fmtDate(t.start)}${t.fromListing ? "" : '<div class="sub">son 1 yıl</div>'}</td>
    ${["r7", "r30", "r90", "r180", "now"].map(k => `<td class="r ${PA.cls(t[k])}">${PA.pct(t[k], 0)}</td>`).join("")}<td class="r">${PA.big(t.fdv)}</td></tr>`).join("")}
    <tr><th>Medyan</th><td></td>${["r7", "r30", "r90", "r180", "now"].map(k => { const md = PA.median(T.map(t => t[k])); return `<td class="r ${PA.cls(md)}"><b>${PA.pct(md, 0)}</b></td>`; }).join("")}<td></td></tr></table></div>
    <p class="sub" style="margin-top:6px">"Son 1 yıl" işaretli tokenlarda ücretsiz API 365 günden eskisini vermediği için başlangıç, listeleme değil bir yıl önceki fiyattır.</p>`;
  const top = M.markets?.derivTop || []; const tot = top.reduce((s, x) => s + x.vol24h, 0); const dexV = top.filter(x => x.dex).reduce((s, x) => s + x.vol24h, 0);
  const dexOi = top.filter(x => x.dex).reduce((s, x) => s + x.oi, 0), totOi = top.reduce((s, x) => s + x.oi, 0);
  $("#cexTbl").innerHTML = `<div class="grid g3" style="margin-bottom:10px"><div class="stat"><div class="k">DEX hacim payı</div><div class="v">%${(dexV / tot * 100).toFixed(1)}</div><div class="d">ilk 30 türev platformu içinde</div></div>
    <div class="stat"><div class="k">DEX OI payı</div><div class="v">%${(dexOi / totOi * 100).toFixed(1)}</div></div>
    <div class="stat"><div class="k">Toplam 24s hacim</div><div class="v">${PA.big(tot)}</div></div></div>
    <div class="scroll"><table><tr><th>Platform</th><th>Tür</th><th class="r">24s hacim</th><th class="r">Açık pozisyon</th><th class="r">OI / hacim</th><th>Hacim payı</th></tr>${top.slice(0, 25).map(x =>
    `<tr><td>${esc(x.name)}</td><td>${x.dex ? '<span class="pill good">DEX</span>' : '<span class="pill">CEX</span>'}</td><td class="r">${PA.big(x.vol24h)}</td><td class="r">${PA.big(x.oi)}</td><td class="r">${PA.num(x.oi / x.vol24h, 2)}</td>
    <td><div class="bar thin"><b style="width:${(x.vol24h / top[0].vol24h * 100).toFixed(1)}%;background:${x.dex ? "var(--c4)" : "var(--c5)"}"></b></div></td></tr>`).join("")}</table></div>
    <p class="sub" style="margin-top:6px">Düşük OI/hacim oranı, hacmin önemli kısmının kısa vadeli ya da teşvik amaçlı (puan kasma) işlemlerden gelebileceğine işaret eder.</p>`;
  V.revenue(); V.varBuyback(); V.pfcf();
};

/* ================= GELİR ÜRETEN PROJELER: gelir ve geri alım / yakım ================= */
PA.revPer = "d30";
V.revenue = () => {
  const R = M.markets?.revenue; const el = $("#revTbl"); if (!el) return;
  if (!R?.rows?.length) { el.innerHTML = '<div class="sub">Gelir verisi günlük güncellemede gelecek.</div>'; return; }
  const per = PA.revPer; const lbl = { d1: "24 saat", d7: "7 gün", d30: "30 gün", y1: "1 yıl" }[per];
  PA.$$("[data-revper]").forEach(b => b.classList.toggle("on", b.dataset.revper === per));
  const tot = k => R.rows.reduce((s, r) => s + (r[`${k}_${per}`] || 0), 0);
  el.innerHTML = `<div class="grid g3"><div class="stat"><div class="k">Toplam gelir (${lbl})</div><div class="v sm">${PA.big(tot("rev"))}</div></div>
      <div class="stat"><div class="k">Toplam geri alım / yakım (${lbl})</div><div class="v sm pos">${PA.big(tot("hold"))}</div></div>
      <div class="stat"><div class="k">Toplam ücret (${lbl})</div><div class="v sm">${PA.big(tot("fees"))}</div></div></div>
    <div class="scroll mt"><table><tr><th>Proje</th><th class="r">Piyasa değ.</th><th class="r">Ücret</th><th class="r">Gelir</th><th class="r">Geri alım / yakım</th><th class="r">Yıllık geri alım getirisi</th><th class="r">P/S</th><th class="r">FDV / gelir</th><th class="r">30g fiyat</th></tr>${R.rows.map(r => {
      const g = k => r[`${k}_${per}`];
      return `<tr><td><b>${esc(r.name)}</b> <span class="sub">${esc(r.symbol || "")}</span>${r.note ? `<div class="sub">${esc(r.note)}</div>` : ""}</td><td class="r">${PA.big(r.mcap)}</td>
        <td class="r">${PA.big(g("fees"))}</td><td class="r">${PA.big(g("rev"))}</td><td class="r pos"><b>${PA.big(g("hold"))}</b></td>
        <td class="r"><span class="pill ${r.buybackYield > 10 ? "good" : r.buybackYield > 3 ? "" : "warn"}">${r.buybackYield == null ? "—" : "%" + PA.num(r.buybackYield, 1)}</span></td>
        <td class="r">${r.ps == null ? "—" : PA.num(r.ps, 1) + "x"}</td><td class="r">${r.fdvRev == null ? "—" : PA.num(r.fdvRev, 1) + "x"}</td><td class="r ${PA.cls(r.chg30d)}">${PA.pct(r.chg30d)}</td></tr>`; }).join("")}</table></div>
    <p class="sub">${esc(R.note)} Yıllık geri alım getirisi = son 30 günlük geri alım/yakım × 12 ÷ piyasa değeri. P/S = piyasa değeri ÷ yıllık gelir. Kaynak: DefiLlama, CoinGecko · ${PA.ago(R.asOf)}.</p>`;
};
/* Variational: onaylı geri alım/yakım, token öncesi (TGE 20 Ocak 2027) */
V.varBuyback = () => {
  const el = $("#varBB"); const v = M.intel?.variational; if (!el) return;
  if (!v) { el.innerHTML = ""; return; }
  const annIn = v.treasuryIn * 365 / v.periodDays, annGross = v.grossSpread * 365 / v.periodDays;
  const fdvs = [1e9, 1.5e9, 2e9, 2.5e9, 3e9];
  el.innerHTML = `<h3 class="mt">Variational: geri alım ve yakım onaylandı (token öncesi)</h3>
    <div class="grid g4">
      <div class="stat"><div class="k">Brüt spread geliri</div><div class="v sm">${PA.big(v.grossSpread)}</div><div class="d">${esc(v.period)} · yıllık ≈ ${PA.big(annGross)}</div></div>
      <div class="stat"><div class="k">Hazineye giden</div><div class="v sm pos">${PA.big(v.treasuryIn)}</div><div class="d">spread'in %20'si · yıllık ≈ ${PA.big(annIn)}</div></div>
      <div class="stat"><div class="k">Hazine bakiyesi</div><div class="v sm">${PA.big(v.treasuryBal)}</div><div class="d">${v.treasuryBalPrev ? `${PA.fmtDate(v.treasuryBalPrev.date)}: ${PA.big(v.treasuryBalPrev.value)}` : ""}</div></div>
      <div class="stat"><div class="k">Durum</div><div class="v sm">Onaylı, başlamadı</div><div class="d">TGE 20 Oca 2027 · zirve spread ${v.peakSpread ? PA.big(v.peakSpread.value) + " (" + PA.fmtDate(v.peakSpread.date) + ")" : ""}</div></div></div>
    <p class="sub">${esc(v.policy)} ${esc(v.status)} ${esc(v.mechanics)}</p>
    <div class="scroll"><table><tr><th>TGE FDV</th><th class="r">Yıllık geri alım (%100)</th><th class="r">Geri alım getirisi</th><th class="r">P/FCFt (%100)</th><th class="r">P/FCFt (%30 taban)</th></tr>${fdvs.map(f => `<tr><td>${PA.big(f)}</td><td class="r">${PA.big(annIn)}</td>
      <td class="r">%${PA.num(annIn / f * 100, 2)}</td><td class="r"><b>${PA.num(f / annIn, 0)}x</b></td><td class="r">${PA.num(f / (annIn * 0.3), 0)}x</td></tr>`).join("")}</table></div>
    <p class="sub">Bugünkü gelir hızıyla hesaplanır; FDV yerine dolaşımdaki piyasa değeri (TGE'de arzın yaklaşık %32'si airdrop, ekip ve yatırımcı payı 12 ay kilitli) kullanılırsa oranlar düşer. Kıyas için aşağıdaki P/FCFt tablosuna bak. Kaynak: ${(v.sources || []).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join(" · ")}</p>`;
};
/* P/FCFt: piyasa değeri ÷ token sahiplerine giden yıllık akış; bugün ve 90 gün önce (Valueverse tarzı) */
V.pfcf = () => {
  const el = $("#pfcfBox"); const P = M.pfcf; if (!el) return;
  if (!P?.rows?.length) { el.innerHTML = '<div class="sub">P/FCFt verisi günlük güncellemede gelecek.</div>'; return; }
  const rows = P.rows.filter(r => r.pf && r.pf90 && r.pf < 2000 && r.pf90 < 2000);
  const W = 560, H = 380, pad = { l: 46, r: 12, t: 12, b: 34 }; const lo = 0.5, hi = 500;
  const sx = v => pad.l + (Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) * (W - pad.l - pad.r);
  const sy = v => H - pad.b - (Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) * (H - pad.t - pad.b);
  const cl = v => Math.min(hi, Math.max(lo, v)); const ticks = [1, 2, 5, 10, 20, 50, 100, 200];
  const maxCap = Math.max(...rows.map(r => r.mcap));
  const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="P/FCFt 90 günlük yeniden fiyatlanma">
    ${ticks.map(t => `<line x1="${sx(t)}" x2="${sx(t)}" y1="${pad.t}" y2="${H - pad.b}" stroke="var(--line)"/><line y1="${sy(t)}" y2="${sy(t)}" x1="${pad.l}" x2="${W - pad.r}" stroke="var(--line)"/>
      <text x="${sx(t)}" y="${H - pad.b + 14}" text-anchor="middle">${t}x</text><text x="${pad.l - 6}" y="${sy(t) + 4}" text-anchor="end">${t}x</text>`).join("")}
    <line x1="${sx(lo)}" y1="${sy(lo)}" x2="${sx(hi)}" y2="${sy(hi)}" stroke="var(--muted)" stroke-dasharray="4 4"/>
    <text x="${W - pad.r}" y="${H - pad.b - 6}" text-anchor="end" style="fill:var(--good)">90 güne göre ucuzlayan ↘</text><text x="${pad.l + 6}" y="${pad.t + 12}" style="fill:var(--bad)">↖ pahalılaşan</text>
    ${rows.map(r => { const x = sx(cl(r.pf90)), y = sy(cl(r.pf)); const rad = 4 + 14 * Math.sqrt(r.mcap / maxCap); const c = r.pf < r.pf90 ? "var(--c1)" : "var(--warn)";
      return `<circle cx="${x}" cy="${y}" r="${rad.toFixed(1)}" fill="${c}" fill-opacity=".55" stroke="${c}"/><text x="${x + rad + 3}" y="${y + 4}" style="font-size:11px;fill:var(--ink)">${esc(r.sym)} ${PA.num(r.pf90, 0)}→${PA.num(r.pf, 0)}x</text>`; }).join("")}
    <text x="${(W + pad.l) / 2}" y="${H - 4}" text-anchor="middle">90 gün önceki P/FCFt</text><text x="12" y="${H / 2}" transform="rotate(-90 12 ${H / 2})" text-anchor="middle">Bugünkü P/FCFt</text></svg>`;
  el.innerHTML = `<h3 class="mt">P/FCFt: 90 günde yeniden fiyatlanma</h3>${svg}
    <div class="scroll mt"><table><tr><th>Token</th><th class="r">Piyasa değeri</th><th class="r">Yıllık akış</th><th class="r">P/FCFt bugün</th><th class="r">90 gün önce</th><th class="r">Akış değişimi</th><th class="r">Fiyat değişimi</th><th class="r">Getiri</th></tr>${P.rows.map(r => `<tr>
      <td><span class="coin">${PA.coinIcon({ sym: r.sym, cgId: r.id, kind: "crypto" }, 18)}<b>${esc(r.sym)}</b></span></td><td class="r">${PA.big(r.mcap)}</td><td class="r">${PA.big(r.flowAnn)}</td><td class="r ${r.pf && r.pf90 ? (r.pf < r.pf90 ? "pos" : "neg") : ""}"><b>${r.pf ? PA.num(r.pf, 1) + "x" : "akış yok"}</b></td>
      <td class="r">${r.pf90 ? PA.num(r.pf90, 1) + "x" : "—"}</td><td class="r ${PA.cls(r.flowChg)}">${PA.pct(r.flowChg, 0)}</td><td class="r ${PA.cls(r.capChg)}">${PA.pct(r.capChg, 0)}</td><td class="r">${r.yield ? "%" + PA.num(r.yield, 1) : "—"}</td></tr>`).join("")}</table></div>
    <p class="sub"><b>Ne anlama gelir:</b> P/FCFt, tokenin piyasa değerinin, token sahiplerine giden yıllık nakit akışına (geri alım, yakım, stake dağıtımı) oranıdır; hisselerdeki fiyat/serbest nakit akışı gibi. 20x, piyasa değerinin 20 yıllık akışa eşit olduğu anlamına gelir; düşük olan daha ucuzdur. Grafikte kesikli çizginin altındaki tokenler 90 gün öncesine göre ucuzlamış (fiyat akışa göre düşmüş ya da akış büyümüş). Piyasa düşerken akışı büyüyen, yani oynaklıktan gerçekten para kazanan projeler sağ alta kayar. ${esc(P.note)} ${PA.ago(P.asOf)}.</p>`;
};
document.addEventListener("click", e => { const b = e.target.closest("[data-revper]"); if (b) { PA.revPer = b.dataset.revper; V.revenue(); } });

/* ================= AIRDROP ================= */
V.airdrop = () => {
  const A = S.airdrops; const intelA = M.intel?.airdrops || [];
  if (!A.length) { $("#adList").innerHTML = '<div class="card sub">Henüz airdrop eklemedin. Kastığın projeyi yukarıdaki düğmeyle ekle; puanın, toplam puan tahmini ve FDV senaryolarıyla olası değeri burada hesaplanır. Liste yalnızca bu cihazda tutulur.</div>'; }
  else $("#adList").innerHTML = A.map((a, i) => {
    const share = PA.totPts(a) ? a.points / PA.totPts(a) : 0;
    const v = a.peer ? PA.impliedFdv(a.peer, true) : null;
    const fdvs = [...a.fdvs.map(f => f * 1e6), ...(v?.mid ? [v.mid] : [])].sort((x, y) => x - y);
    const weeksLeft = a.tgeDate ? Math.max(0, PA.daysTo(a.tgeDate) / 7) : 0;
    const projTotal = PA.totPts(a) + (a.weekly || 0) * weeksLeft;
    const upd = intelA.find(x => x.id === a.id);
    return `<div class="card">
      <div class="flex"><div><h2 style="margin:0;display:flex;align-items:center;gap:8px">${PA.projIcon(a.name, a.symbol, 24)}${esc(a.name)}</h2><div class="sub">${esc(a.status)}${a.tgeDate ? " · beklenen TGE " + PA.fmtDate(a.tgeDate) + ` (${PA.daysTo(a.tgeDate)} gün)` : ""}</div></div>
        <span><button class="btn sm" data-adedit="${i}">Düzenle</button> <button class="btn sm" data-adsim="${i}">Strateji →</button></span></div>
      <div class="grid g4" style="margin-top:10px">
        <div class="stat"><div class="k">Puanın</div><div class="v">${PA.num(a.points, 2)}</div></div>
        <div class="stat"><div class="k">Toplam puan (${a.totalPoints ? "senin tahminin" : "otomatik"})</div><div class="v sm">${PA.num(PA.totPts(a), 0)}</div><div class="d">haftalık +${PA.num(a.weekly, 0)}</div></div>
        <div class="stat"><div class="k">Payın</div><div class="v sm">%${(share * 100).toFixed(5)}</div><div class="d">TGE'de ≈ %${(a.points / projTotal * 100).toFixed(5)} (seyrelme)</div></div>
        <div class="stat"><div class="k">Airdrop havuzu</div><div class="v">%${a.allocPct}</div><div class="d">arzın</div></div></div>
      <div class="scroll"><table style="margin-top:10px"><tr><th>FDV senaryosu</th><th class="r">Havuz değeri</th><th class="r">Senin payın (bugün)</th><th class="r">TGE'de (seyrelmeli)</th><th class="r">1 puan</th></tr>${fdvs.map(f => {
        const pool = f * a.allocPct / 100; const mine = pool * share, mineT = pool * a.points / projTotal;
        const isPeer = v?.mid && Math.abs(f - v.mid) < 1;
        return `<tr ${isPeer ? 'class="hl"' : ""}><td>${PA.big(f)}${isPeer ? ' <span class="pill">emsal değerleme</span>' : ""}</td><td class="r">${PA.big(pool)}</td><td class="r"><b>${PA.usd(mine)}</b></td><td class="r">${PA.usd(mineT)}</td><td class="r">${PA.usd(pool / projTotal, 2)}</td></tr>`; }).join("")}</table></div>
      ${a.note ? `<p class="sub" style="margin-top:8px">${esc(a.note)}</p>` : ""}
      ${upd ? `<div class="note" style="margin-top:8px"><b>Claude güncellemesi (${PA.fmtDate(upd.date)}):</b> ${esc(upd.update)} ${(upd.sources || []).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || "kaynak")}</a>`).join(" · ")}</div>` : ""}
      ${a.id === "metric" ? '<div id="metricBox" class="mt"></div>' : ""}
      ${a.id === "risex" ? '<div id="risexBox" class="mt"></div>' : ""}
      <div id="adEdit${i}"></div>
    </div>`; }).join("");
  V.adSim(); V.metricBox(); PA.renderRisex?.(); PA.renderRialto?.();
};
PA.totPts = a => +a.totalPoints || PA.autoTotalPoints(a) || 0;
/* Metric: protokol verisi + bağlı cüzdanların sıralaması */
V.metricBox = async () => {
  const box = $("#metricBox"); if (!box) return;
  const mt = M.markets?.metric; const pr = mt?.protocol; const lb = mt?.leaderboard;
  const all = lb?.scopes?.["0"]?.all; const a = S.airdrops.find(x => x.id === "metric");
  let html = `<h3>Metric DEX</h3>${pr || all ? `<div class="grid g4">
    <div class="stat"><div class="k">TVL</div><div class="v sm">${PA.big(pr?.tvl)}</div></div>
    <div class="stat"><div class="k">24s hacim</div><div class="v sm">${PA.big(pr?.vol24h)}</div></div>
    <div class="stat"><div class="k">Toplam hacim</div><div class="v sm">${PA.big(pr?.allTimeVolume)}</div><div class="d">${PA.num(pr?.pools, 0)} havuz</div></div>
    <div class="stat"><div class="k">İşlem yapan cüzdan</div><div class="v sm">${PA.num(all?.totalWallets, 0)}</div><div class="d">medyan hacim ${PA.usd(all?.medianVolumeUsd)}</div></div></div>` : '<div class="sub">Metric verisi günlük güncellemede gelecek.</div>'}`;
  const evm = S.wallets.filter(w => ["evm", "hl", "lighter"].includes(w.type));
  if (!lb) { box.innerHTML = html; return; }
  if (!evm.length) { box.innerHTML = html + '<p class="sub mt">Cüzdanlar sekmesine EVM adresini eklersen sıralaman, hacmin ve tahmini puanın burada görünür.</p>'; return; }
  box.innerHTML = html + '<p class="sub mt">Cüzdan sıralaması yükleniyor…</p>';
  const res = M.metric && M.metric.length === new Set(evm.map(w => w.address.toLowerCase())).size ? M.metric : await PA.metricWallets();
  const found = res.filter(r => r && !r.none);
  const tot = found.reduce((t, r) => { const x = r.scopes["0"]?.all; if (x) { t.vol += x.volumeUsd || 0; t.swaps += x.swaps || 0; } const lp = r.scopes["0"]?.lp; if (lp) t.lp += lp.lifetimeDepositsUsd || 0; return t; }, { vol: 0, swaps: 0, lp: 0 });
  const share = all?.totalVolumeUsd ? tot.vol / all.totalVolumeUsd : 0;
  const estPts = share * PA.totPts(a);
  html += `<h3 class="mt">Senin cüzdanların</h3>` + (found.length ? `<div class="scroll"><table><tr><th>Cüzdan</th><th class="r">Sıra</th><th class="r">Üst %</th><th class="r">Hacim (tüm)</th><th class="r">Hacim (7g)</th><th class="r">Swap</th><th class="r">Aktif gün</th><th class="r">Havuz</th><th class="r">LP yatırma</th><th class="r">Son işlem</th></tr>${found.map(r => {
      const x = r.scopes["0"]?.all || {}, d7 = r.scopes["0"]?.d7 || {}, lp = r.scopes["0"]?.lp;
      return `<tr><td class="mono">${esc(r.address.slice(0, 6))}…${esc(r.address.slice(-4))}</td><td class="r">${PA.num(x.rank, 0)} / ${PA.num(all?.totalWallets, 0)}</td>
        <td class="r">%${all?.totalWallets && x.rank ? (x.rank / all.totalWallets * 100).toFixed(2) : "—"}</td><td class="r">${PA.usd(x.volumeUsd)}</td><td class="r">${PA.usd(d7.volumeUsd)}</td>
        <td class="r">${PA.num(x.swaps, 0)}</td><td class="r">${PA.num(x.activeDays, 0)}</td><td class="r">${PA.num(x.pools, 0)}</td><td class="r">${lp ? PA.usd(lp.lifetimeDepositsUsd) : "—"}${lp?.activeUsd ? `<div class="sub">aktif ${PA.usd(lp.activeUsd)}</div>` : ""}</td>
        <td class="r">${x.lastActive ? PA.fmtDate(x.lastActive * 1000) : "—"}</td></tr>`; }).join("")}</table></div>
      <div class="grid g3 mt">
        <div class="stat"><div class="k">Hacim payın</div><div class="v sm">%${(share * 100).toFixed(5)}</div><div class="d">${PA.usd(tot.vol)} / ${PA.big(all?.totalVolumeUsd)}</div></div>
        <div class="stat"><div class="k">Hacme göre tahmini puan</div><div class="v sm">${PA.num(estPts, 1)}</div><div class="d">girdiğin puan: ${PA.num(a?.points, 2)}</div></div>
        <div class="stat"><div class="k">Sıralama verisi</div><div class="v sm">${PA.fmtDate(lb.asOf * 1000)}</div><div class="d">metric-lb-gilt.vercel.app</div></div></div>
      <p class="sub" style="margin-top:6px">Tahmini puan yalnızca hacim payından hesaplanır; Metric likidite sağlamaya ve havuz küratörlüğüne de puan verir, bu yüzden gerçek puanın farklı olabilir. Sıralama sitesi verisi birkaç günde bir güncelleniyor.</p>`
    : '<p class="sub">Bağlı EVM cüzdanların Metric sıralamasında bulunamadı (henüz işlem yoksa ya da veri güncellenmediyse).</p>');
  if ($("#metricBox")) $("#metricBox").innerHTML = html;
};
PA.adSimIdx = 0;
V.adSim = () => {
  const a = S.airdrops[PA.adSimIdx] || S.airdrops[0]; if (!a) { $("#adSim").innerHTML = ""; return; }
  const v = a.peer ? PA.impliedFdv(a.peer, true) : null;
  const fdvOpts = [...a.fdvs.map(f => f * 1e6), ...(v?.mid ? [v.mid] : [])].sort((x, y) => x - y);
  const sel = $("#simFdv")?.value; const fdv = sel ? +sel : (a.fdvs.includes(2500) ? 2.5e9 : fdvOpts[Math.floor(fdvOpts.length / 2)]);
  const horizon = +($("#simH")?.value || 6);
  const weeksLeft = a.tgeDate ? Math.max(0, PA.daysTo(a.tgeDate) / 7) : 0;
  const V0 = fdv * a.allocPct / 100 * a.points / (PA.totPts(a) + (a.weekly || 0) * weeksLeft);
  // Varsayılanlar: token getirisi = emsallerin TGE sonrası getirileri; BTC/ETH = opsiyon ima dağılımı
  const key = horizon <= 3 ? "r90" : "r180"; const tr = PA.tgeReturns(key);
  const tok = [PA.quantile(tr, .25), PA.median(tr), PA.quantile(tr, .75)].map(x => x ?? 0);
  const d = new Date(a.tgeDate || Date.now()); d.setMonth(d.getMonth() + horizon); const ds = d.toISOString().slice(0, 10);
  const ret = cur => { const iv = PA.ivForDate(cur, ds); const sp = cur === "BTC" ? M.prices.bitcoin?.usd : M.prices.ethereum?.usd;
    if (!iv || !sp) return [-25, 0, 25]; return [PA.Z[25], 0, PA.Z[75]].map(z => (PA.lnQuantile(iv.F, iv.iv, iv.T, z) / sp - 1) * 100); };
  const btc = ret("BTC"), eth = ret("ETH");
  const basket = btc.map(x => x * 1.6);  // düşmüş perp tokenları sepeti ≈ BTC betası 1.6
  const strategies = [
    ["%100 HODL", r => V0 * (1 + r.tok / 100)],
    ["TGE'de sat → USDC", () => V0],
    ["TGE'de sat → BTC", r => V0 * (1 + r.btc / 100)],
    ["TGE'de sat → ETH", r => V0 * (1 + r.eth / 100)],
    ["%50 HODL / %50 BTC", r => V0 * (0.5 * (1 + r.tok / 100) + 0.5 * (1 + r.btc / 100))],
    ["Sat → düşmüş perp tokenları (HYPE/LIT/ASTER)", r => V0 * (1 + r.bk / 100)],
    ["%33 sat-USDC / %33 BTC / %33 HODL", r => V0 * (1 / 3 + (1 + r.btc / 100) / 3 + (1 + r.tok / 100) / 3)],
  ];
  const sc = [0, 1, 2].map(i => ({ tok: tok[i], btc: btc[i], eth: eth[i], bk: basket[i] }));
  const w = [0.25, 0.5, 0.25];
  const res = strategies.map(([n, f]) => { const vals = sc.map(f); return { n, vals, ev: vals.reduce((s, x, i) => s + x * w[i], 0), worst: Math.min(...vals) }; });
  const bestEv = Math.max(...res.map(r => r.ev)), bestWorst = Math.max(...res.map(r => r.worst));
  $("#adSim").innerHTML = `
    <div class="row">
      <div><label for="simFarm">Airdrop</label><select id="simFarm">${S.airdrops.map((x, i) => `<option value="${i}" ${x === a ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>
      <div><label for="simFdv">TGE FDV</label><select id="simFdv">${fdvOpts.map(f => `<option value="${f}" ${Math.abs(f - fdv) < 1 ? "selected" : ""}>${PA.big(f)}${v?.mid && Math.abs(f - v.mid) < 1 ? " (emsal)" : ""}</option>`).join("")}</select></div>
      <div><label for="simH">Vade</label><select id="simH">${[3, 6, 12].map(h => `<option value="${h}" ${h === horizon ? "selected" : ""}>${h} ay</option>`).join("")}</select></div>
    </div>
    <div class="grid g4" style="margin-top:10px">
      <div class="stat"><div class="k">TGE'deki değer</div><div class="v">${PA.usd(V0)}</div></div>
      <div class="stat"><div class="k">Token varsayımı (kötü / baz / iyi)</div><div class="v sm">${tok.map(x => PA.pct(x, 0)).join(" / ")}</div><div class="d">emsallerin TGE sonrası ${key === "r90" ? "90" : "180"} gün getirileri</div></div>
      <div class="stat"><div class="k">BTC varsayımı</div><div class="v sm">${btc.map(x => PA.pct(x, 0)).join(" / ")}</div><div class="d">opsiyon ima %25/50/75, ${PA.fmtDate(ds)}</div></div>
      <div class="stat"><div class="k">ETH varsayımı</div><div class="v sm">${eth.map(x => PA.pct(x, 0)).join(" / ")}</div></div></div>
    <div class="scroll"><table style="margin-top:10px"><tr><th>Strateji</th><th class="r">Kötü (%25)</th><th class="r">Baz</th><th class="r">İyi (%75)</th><th class="r">Beklenen</th></tr>${res.map(r =>
      `<tr ${r.ev === bestEv ? 'class="hl"' : ""}><td>${esc(r.n)} ${r.ev === bestEv ? '<span class="pill good">en yüksek beklenen</span>' : ""}${r.worst === bestWorst ? ' <span class="pill">en güvenli</span>' : ""}</td>
      ${r.vals.map(x => `<td class="r ${PA.cls(x - V0)}">${PA.usd(x)}</td>`).join("")}<td class="r"><b>${PA.usd(r.ev)}</b></td></tr>`).join("")}</table></div>
    <p class="sub" style="margin-top:8px">Düşük FDV ile TGE, token için daha düşük giriş fiyatı demektir; emsal tokenların çoğu TGE sonrası ilk aylarda değer kaybettiği için baz senaryoda kademeli satış genelde HODL'dan güvenli çıkar. Döngü dibi penceresinde satılıp BTC'ye geçmek, düşen piyasadaki ucuzluktan yararlanma stratejisidir. Ağırlıklar %25/%50/%25. Bu bir simülasyondur, yatırım tavsiyesi değildir.</p>`;
};
PA.adEditForm = i => {
  const a = S.airdrops[i] || { id: "a" + Date.now(), name: "", kind: "perp", status: "", points: 0, totalPoints: 0, weekly: 0, allocPct: 10, tgeDate: "", peer: "", fdvs: [100, 250, 500, 1000], note: "", url: "" };
  const f = (k, l, t = "text") => `<div><label for="ad_${k}">${l}</label><input id="ad_${k}" type="${t}" step="any" value="${esc(Array.isArray(a[k]) ? a[k].join(", ") : a[k])}"></div>`;
  const html = `<div class="editbox"><div class="row">${f("name", "Ad")}${f("status", "Durum")}${f("points", "Puanın", "number")}${f("totalPoints", "Toplam puan (tahmin)", "number")}</div>
    <div class="row">${f("weekly", "Haftalık dağıtılan puan", "number")}${f("allocPct", "Airdrop havuzu (% arz)", "number")}${f("tgeDate", "Beklenen TGE", "date")}
    <div><label for="ad_peer">Emsal değerleme</label><select id="ad_peer"><option value="">Yok</option>${(M.markets?.perps || []).filter(p => !p.tge).map(p => `<option ${a.peer === p.name ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></div></div>
    <div class="row">${f("fdvs", "FDV senaryoları (milyon $, virgülle)")}${f("note", "Not")}</div>
    <div class="flex" style="margin-top:8px"><span>${S.airdrops[i] ? `<button class="btn sm" data-addel="${i}">Sil</button>` : ""}</span><span><button class="btn sm" data-adcancel>Vazgeç</button> <button class="btn sm pri" data-adsave="${S.airdrops[i] ? i : -1}">Kaydet</button></span></div></div>`;
  (S.airdrops[i] ? $("#adEdit" + i) : $("#adNew")).innerHTML = html;
};

/* ================= HABERLER & ANALİSTLER ================= */
V.haber = () => {
  const I = M.intel; const tag = $("#newsTag").value;
  const news = (I?.news || []).filter(n => tag === "all" || (n.tags || []).includes(tag));
  $("#newsList").innerHTML = news.length ? news.map(n => `<div class="news"><div class="flex"><a href="${esc(n.url)}" target="_blank" rel="noopener"><b>${esc(PA.trT(n.title))}</b></a><span class="sub">${esc(n.source || "")} · ${PA.fmtDate(n.date)}</span></div>
    ${n.summary ? `<div class="sub">${esc(PA.trT(n.summary, 400))}</div>` : ""}<div>${(n.tags || []).map(t => `<span class="chip">${esc(t)}</span>`).join("")}</div></div>`).join("")
    : `<div class="sub">${I ? "Bu etiketle haber yok." : "Günlük Claude taraması henüz çalışmadı."}</div>`;
  $("#newsAsOf").textContent = I ? `Claude taraması · ${PA.ago(I.updated)}` : "";
  const f = $("#aFilter").value; const scans = I?.analysts || []; const tr = I?.trackRecord || [];
  const cst = PA.claudeStance(); const ageD = d => d ? Math.floor((Date.now() - Date.parse(d)) / 864e5) : null;
  const claudeCard = cst ? `<div class="card" style="border-color:var(--c2,#6366f1)"><div class="flex"><div><h2 style="margin:0">Claude · otomatik görüş</h2><span class="sub">her sabahki tarama: piyasa verisi + tüm analistler + haberler</span></div>
      <span class="pill ${cst.v > 0 ? "good" : cst.v < 0 ? "bad" : ""}">${PA.STANCES.find(x => x[0] === cst.v)?.[1]}</span></div>
      <div class="mt">${PA.meter((cst.score + 1) / 2)}</div><div class="flex sub"><span>Çok ayı</span><span>skor ${(cst.score * 100).toFixed(0)}</span><span>Çok boğa</span></div>
      ${cst.label ? `<p style="margin:8px 0 4px"><b>${esc(cst.label)}</b></p>` : ""}${cst.rationale ? `<p class="sub">${esc(cst.rationale)}</p>` : ""}
      <div class="sub">Güncelleme: ${PA.ago(I.updated)}${ageD(I.updated) >= 2 ? ' · <span class="neg">günlük tarama gecikmiş görünüyor</span>' : ""}</div></div>` : "";
  $("#analystList").innerHTML = claudeCard + S.analysts.map((a, i) => {
    if (f !== "all" && a.type !== f) return "";
    const sc = scans.find(x => x.id === a.id || x.name === a.name || (x.handle && a.handle && x.handle.toLowerCase() === a.handle.toLowerCase()));
    const recs = [...tr.filter(t => t.analyst === a.id), ...(a.track || []).map(t => ({ ...t, mine: true }))];
    const done = recs.filter(t => t.outcome === "hit" || t.outcome === "miss"); const hit = done.filter(t => t.outcome === "hit").length;
    return `<div class="card">
      <div class="flex"><div><h2 style="margin:0;display:flex;align-items:center;gap:8px">${PA.projIcon(a.name, a.symbol, 24)}${esc(a.name)}</h2>${a.handle ? `<a class="sub" href="https://x.com/${esc(a.handle)}" target="_blank" rel="noopener">@${esc(a.handle)}</a>` : '<span class="sub">X kullanıcı adı girilmedi</span>'}</div>
        <span><span class="tag ${a.type}">${PA.TYPE_LBL[a.type] || a.type}</span> <span class="chip">${esc(a.horizon)}</span></span></div>
      <div class="sub" style="margin:6px 0">${esc(a.focus)}</div>
      ${String(a.handle).toLowerCase() === "efebulduk" && PA.efeSummary?.() ? `<div class="note" style="margin:6px 0"><b>Canlı cüzdan:</b> ${esc(PA.efeSummary())} · <a href="#haber" data-goefe>ayrıntı</a></div>` : ""}
      <details><summary class="sub">Yöntem ve göstergeler</summary><div style="font-size:14px;margin:6px 0">${esc(a.method)}</div><div>${(a.indicators || []).map(x => `<span class="chip">${esc(x)}</span>`).join("")}</div></details>
      ${sc ? `<div class="note" style="margin-top:10px"><div class="flex"><b>Claude taraması · ${PA.fmtDate(sc.date)}${ageD(sc.date) >= 3 ? ` <span class="pill" title="Claude bu analistin daha yeni bir paylaşımını bulamadı">${ageD(sc.date)} gün önce</span>` : ""}</b>${sc.stance != null ? `<span class="pill ${sc.stance > 0 ? "good" : sc.stance < 0 ? "bad" : ""}">${PA.STANCES.find(s => s[0] === sc.stance)?.[1] || ""}</span>` : ""}</div>
        <div style="margin-top:4px">${esc(sc.summary)}</div>${(sc.sources || []).length ? `<div class="sub" style="margin-top:4px">${sc.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || "kaynak")}</a>`).join(" · ")}</div>` : ""}
        ${sc.stance != null && sc.stance !== a.stance ? `<button class="btn sm" style="margin-top:6px" data-adopt="${i}" data-v="${sc.stance}">Bu görüşü benimse</button>` : ""}</div>` : ""}
      ${a.handle ? `<details class="anX" data-h="${esc(a.handle)}" style="margin-top:8px"><summary class="sub"><b>Son paylaşımlar · X'ten canlı</b> (açınca yüklenir)</summary><div class="anXf"></div></details>` : ""}
      <label style="margin-top:12px">Senin işaretlemen ${a.updated ? `<span class="sub">· ${esc(a.updated)}</span>` : ""}</label>
      <div class="stance">${PA.STANCES.map(([v, l]) => `<button class="s${v} ${a.stance === v ? "on" : ""}" data-st="${i}" data-v="${v}">${l}</button>`).join("")}</div>
      <label style="margin-top:8px" for="note${i}">Not</label><textarea id="note${i}" data-note="${i}" placeholder="Ana tez, seviyeler, vade">${esc(a.note)}</textarea>
      <div class="row" style="margin-top:8px"><div style="flex:3 1 160px"><label for="src${i}">Kaynak bağlantısı</label><input id="src${i}" data-src="${i}" value="${esc(a.source)}" placeholder="https://x.com/..."></div>
        <div style="flex:1 1 90px"><label for="w${i}">Ağırlık: ${(+a.weight).toFixed(1)}</label><input id="w${i}" type="range" min="0" max="2" step="0.1" value="${a.weight}" data-w="${i}"></div></div>
      <details style="margin-top:10px"><summary><b>İsabet karnesi</b> <span class="sub">${done.length ? `${hit}/${done.length} isabet (%${(hit / done.length * 100).toFixed(0)})` : "kayıt yok"}</span></summary>
        ${recs.length ? `<table style="margin-top:6px">${recs.map((t, j) => `<tr><td class="sub">${esc(t.date || "")}</td><td>${esc(t.call)}${t.source ? ` <a href="${esc(t.source)}" target="_blank" rel="noopener" class="sub">↗</a>` : ""}</td><td class="r"><span class="pill ${t.outcome === "hit" ? "good" : t.outcome === "miss" ? "bad" : ""}">${t.outcome === "hit" ? "İsabet" : t.outcome === "miss" ? "Iska" : "Açık"}</span>${t.mine ? ` <button class="ghost" data-trdel="${i}:${(a.track || []).indexOf(a.track.find(x => x.call === t.call && x.date === t.date))}" aria-label="Sil">✕</button>` : ""}</td></tr>`).join("")}</table>` : ""}
        <div class="row" style="margin-top:6px"><div><input id="trc${i}" placeholder="Öngörü (ör. Ekim 2025 boğa tepesi)"></div><div style="flex:0 1 120px"><input id="trd${i}" type="month"></div>
          <div style="flex:0 1 110px"><select id="tro${i}"><option value="hit">İsabet</option><option value="miss">Iska</option><option value="open">Açık</option></select></div><div style="flex:0 0 auto"><button class="btn sm" data-tradd="${i}">Ekle</button></div></div>
        ${done.length >= 3 ? `<div class="sub" style="margin-top:4px">Önerilen ağırlık (isabet oranına göre): ${(0.4 + 1.6 * hit / done.length).toFixed(1)}</div>` : ""}</details>
      <div class="flex" style="margin-top:10px"><span></span><span><button class="btn sm" data-edit="${i}">Profili düzenle</button> <button class="btn sm" data-clr="${i}">Görüşü temizle</button> <button class="btn sm" data-anrm="${i}">Kaldır</button></span></div>
      <div id="anEdit${i}"></div>
    </div>`; }).join("");
};
PA.anEditForm = i => {
  const a = S.analysts[i] || { id: "a" + Date.now(), name: "", handle: "", type: "mikro", weight: 1, horizon: "Orta", focus: "", method: "", indicators: [], stance: null, note: "", source: "", updated: "", track: [] };
  const f = (k, l) => `<div><label for="an_${k}">${l}</label><input id="an_${k}" value="${esc(Array.isArray(a[k]) ? a[k].join(", ") : a[k])}"></div>`;
  (S.analysts[i] ? $("#anEdit" + i) : $("#anNew")).innerHTML = `<div class="editbox"><div class="row">${f("name", "Ad")}${f("handle", "X kullanıcı adı (@ olmadan)")}
    <div><label for="an_type">Tür</label><select id="an_type">${Object.entries(PA.TYPE_LBL).map(([k, l]) => `<option value="${k}" ${a.type === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>${f("horizon", "Vade")}</div>
    <div class="row">${f("focus", "Odak")}${f("indicators", "Göstergeler (virgülle)")}</div><div><label for="an_method">Yöntem</label><textarea id="an_method">${esc(a.method)}</textarea></div>
    <div class="flex" style="margin-top:8px"><span>${S.analysts[i] ? `<button class="btn sm" data-andel="${i}">Analisti sil</button>` : ""}</span><span><button class="btn sm" data-ancancel>Vazgeç</button> <button class="btn sm pri" data-ansave="${S.analysts[i] ? i : -1}">Kaydet</button></span></div></div>`;
};

/* ================= ÖNERİ ================= */
V.oneri = () => {
  const r = PA.recommend(), h = r.h; const comp = r.composite;
  const row = (l, v, w) => `<div class="sig"><div class="n">${l} ${w != null ? `<span class="chip">ağırlık %${w}</span>` : ""}</div><b class="${PA.cls(v)}">${v == null ? "Yok" : (v * 100).toFixed(0)}</b></div>`;
  const wA = r.eff?.mix ?? S.settings.mix, wI = r.eff?.intel ?? S.settings.intelW;
  $("#scoreBox").innerHTML = `<div class="flex"><span>Bileşik skor</span><b class="${PA.cls(comp)}" style="font-size:24px">${(comp * 100).toFixed(0)}</b></div>${PA.meter((comp + 1) / 2)}
    <div class="flex sub"><span>Savunmacı −100</span><span>+100 Risk-açık</span></div>
    ${row("Piyasa + zincir üstü sinyaller", r.market, Math.max(0, 100 - wA - wI))}${row("Analist konsensüsü", r.c.all, wA)}${row("Claude günlük görüşü", r.ai, wI)}${row("Altcoin eğilimi", r.altTilt)}<div class="sub" style="margin-top:4px">Ağırlıklar tazeliğe göre kendiliğinden ayarlanır: ayarın Analist %${S.settings.mix} · Claude %${S.settings.intelW}; analist görüşleri eskidikçe (4 günden sonra) ve Claude görüşü 30 saatten eskiyse payları azalır, kalan pay canlı sinyallere geçer.</div>
    <p class="sub" style="margin-top:8px"><b>Nasıl okunur:</b> uzun vade (6–12 ay) göstergesidir, kısa vade için değil. 2015–2026 testinde skor en yüksek %20'lik dilimdeyken sonraki 12 ayın medyan getirisi +%115, en düşük dilimde −%6 oldu; 1–3 ay için ilişki neredeyse yok. Mevsimsellik ve Korku & Açgözlülük testte işe yaramadığı için skora katılmaz. Claude ve analist kısmının geçmiş kaydı olmadığı için test edilemedi.</p>`;
  const cur = {}; Object.keys(PA.CATS).forEach(k => cur[k] = h.total ? h.byCat[k] / h.total * 100 : 0);
  $("#targetBox").innerHTML = `<div class="sub" style="margin-bottom:6px">Hedef</div>${PA.allocBar(r.t)}<div class="sub" style="margin:10px 0 6px">Mevcut</div>${h.total ? PA.allocBar(cur) : '<div class="sub">Portföy boş</div>'}
    <table style="margin-top:10px"><tr><th>Kategori</th><th class="r">Mevcut</th><th class="r">Hedef</th><th class="r">Fark</th></tr>${Object.keys(PA.CATS).filter(k => r.t[k] > 0.05 || cur[k] > 0.05).map(k => { const d = r.t[k] - cur[k];
      return `<tr><td><span class="legend"><span style="--dot:${PA.CAT_COL[k]}">${PA.CATS[k]}</span></span></td><td class="r">${cur[k].toFixed(1)}%</td><td class="r">${r.t[k].toFixed(1)}%</td><td class="r ${Math.abs(d) >= S.settings.th ? PA.cls(d) : ""}">${(d > 0 ? "+" : "") + d.toFixed(1)}</td></tr>`; }).join("")}</table>`;
  if (!h.total) $("#actions").innerHTML = '<div class="sub">Öneri üretmek için portföyüne varlık ekle veya cüzdan bağla.</div>';
  else {
    const acts = Object.keys(PA.CATS).map(k => ({ k, d: r.t[k] - cur[k], usd: (r.t[k] - cur[k]) / 100 * h.total })).filter(a => Math.abs(a.d) >= S.settings.th).sort((a, b) => a.d - b.d);
    $("#actions").innerHTML = acts.length ? `<table>${acts.map(a => `<tr><td><b class="${a.d > 0 ? "pos" : "neg"}">${a.d > 0 ? "Artır" : "Azalt"}</b></td><td>${PA.CATS[a.k]}</td><td class="r">${(a.d > 0 ? "+" : "") + a.d.toFixed(1)} puan</td><td class="r">≈ ${PA.money(Math.abs(a.usd))}</td></tr>`).join("")}</table>
      <div class="sub" style="margin-top:8px">Önce satışlar, sonra alımlar. Büyük farkları birkaç haftaya yayarak (kademeli) kapatmak döngü riskini azaltır.</div>` : `<div class="sub">Tüm kategoriler hedefe ±${S.settings.th} puan yakın. İşlem gerekmiyor.</div>`;
  }
  $("#fcOneri").innerHTML = PA.forecastTable("BTC") + `<h3 style="margin-top:12px">ETH</h3>` + PA.forecastTable("ETH");
  $("#narrative").innerHTML = PA.narrative(r, cur, h);
};
PA.narrative = (r, cur, h) => {
  const out = [], s = k => r.sigs.find(x => x.key === k);
  const I = M.intel; if (I?.summary) out.push(`<b>Claude (günlük):</b> ${esc(I.summary)}`);
  const cyc = s("cycle"); if (cyc) out.push(`<b>Döngü:</b> ${esc(cyc.val)}. ${cyc.note}.`);
  const se = s("season"); if (se) out.push(`<b>Mevsimsellik:</b> ${esc(se.val)}. ${se.note}.`);
  const mv = s("mvrv"), rp = s("realized"); if (mv) out.push(`<b>Zincir üstü:</b> MVRV ${esc(mv.val)}, gerçekleşmiş fiyat ${esc(rp?.val)}. ${mv.score > 0.4 ? "Değerleme tarihsel birikim bölgesine yakın; kademeli alım için uygun koşullar." : mv.score < -0.3 ? "Değerleme pahalı bölgede; kâr alma planı hazır olmalı." : "Değerleme nötr bölgede."}`);
  const bm = s("bmsb"); if (bm) out.push(`<b>Trend:</b> BTC boğa piyasası destek bandının ${bm.val.toLowerCase().replace("bandın ", "")}. ${bm.score < 0 ? "Bant geri kazanılana kadar trend aşağı; kaldıraçtan kaçın." : bm.score > 0 ? "Bant üzerinde trend yapısı korunuyor." : "Haftalık kapanış yönü belirleyecek."}`);
  const dom = s("dom"); if (dom) out.push(`<b>Altcoin rotasyonu:</b> ${esc(dom.note)}.`);
  const c = r.c;
  if (c.all == null) out.push(`<b>Analistler:</b> Senin işaretlemen yok; Haberler & analistler sekmesinden Claude taramasını benimseyebilir veya kendi görüşünü girebilirsin.`);
  else { const parts = [["Makro", c.makro], ["Döngü", c.dongu], ["Mikro", c.mikro]].filter(x => x[1] != null).map(([l, v]) => `${l} ${(v * 100).toFixed(0)}`);
    let t = `<b>Analistler:</b> ${parts.join(" · ")}.`; if (c.makro != null && c.mikro != null && Math.sign(c.makro) !== Math.sign(c.mikro) && Math.abs(c.makro - c.mikro) > 0.5) t += " Makro ve mikro ayrışıyor: çekirdek pozisyonu makroya, işlem payını teknik görüşlere göre yönet."; out.push(t); }
  if (h.total) {
    const big = h.rows.filter(x => x.value && x.value / h.total > 0.35 && x.cat !== "btc" && x.cat !== "stable");
    if (big.length) out.push(`<b>Yoğunlaşma:</b> ${big.map(x => esc((x.sym || "").toUpperCase())).join(", ")} portföyün %35'inden fazlası.`);
    if (cur.stable < 5) out.push(`<b>Nakit tamponu:</b> Stabil pay %${cur.stable.toFixed(1)}. Döngü dibi penceresinde alım yapabilmek için kuru barut bulundur.`);
  }
  const va = S.airdrops.find(a => a.id === "variational");
  if (va) out.push(`<b>Airdrop:</b> ${esc(va.name)} için ${PA.num(va.points, 0)} puanın var; strateji karşılaştırması Airdroplar sekmesinde.`);
  return out.map(p => `<p class="para">${p}</p>`).join("");
};

/* ================= AYARLAR ================= */
V.ayar = () => {
  $("#risk").value = S.settings.risk; $("#riskDesc").textContent = PA.RISK[S.settings.risk].desc;
  $("#wMix").value = S.settings.mix; $("#wInt").value = S.settings.intelW;
  $("#wLbl").textContent = `Analist %${S.settings.mix} · Claude %${S.settings.intelW} · Sinyaller %${Math.max(0, 100 - S.settings.mix - S.settings.intelW)}`;
  $("#th").value = S.settings.th; $("#thLbl").textContent = S.settings.th;
  $("#theme").value = S.settings.theme; $("#ccy").value = S.settings.ccy; $("#dataUrl").value = S.settings.dataUrl || "";
  $("#dataInfo").innerHTML = `markets.json: ${M.markets ? PA.ago(M.markets.updated) + " · " + esc(PA.M.loaded.markets) : "yüklenemedi"}<br>intel.json: ${M.intel ? PA.ago(M.intel.updated) + " · " + esc(PA.M.loaded.intel) : "yüklenemedi"}`;
};
/* Claude'un genel görüşü (intel.stance.score −1..+1) → analist ölçeği −2..+2 */
PA.claudeStance = () => { const st = M.intel?.stance; if (!st || st.score == null) return null; const score = Math.max(-1, Math.min(1, +st.score));
  return { score, v: Math.max(-2, Math.min(2, Math.round(score * 2.5))), label: st.label, rationale: st.rationale }; };
/* analist kartında X zaman akışı: yalnızca açılınca, X'in kendi çerçevesinde */
document.addEventListener("toggle", e => { const d = e.target; if (!d?.classList?.contains("anX") || !d.open) return; const box = d.querySelector(".anXf"); if (!box || box.firstChild) return;
  box.appendChild(PA.frame(`https://syndication.twitter.com/srv/timeline-profile/screen-name/${encodeURIComponent(d.dataset.h)}?dnt=true&theme=${PA.themeName?.() || "light"}&chrome=noheader%20nofooter&lang=tr`, 520));
  box.insertAdjacentHTML("beforeend", `<div class="sub"><a href="https://x.com/${esc(d.dataset.h)}" target="_blank" rel="noopener">@${esc(d.dataset.h)} X'te aç ↗</a> · X bazen en yeni yerine öne çıkan paylaşımları gösterir; en güncel için profili aç.</div>`); }, true);

})();
