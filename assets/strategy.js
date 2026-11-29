/* Quantico – her sayfa için strateji önerileri ve olasılıklar (kısa / orta / uzun vade)
   Olasılık kaynakları:
   1) Opsiyon piyasası: Deribit ima oynaklığıyla risk-nötr lognormal dağılım
   2) Tarihsel benzer dönemler: bugünkü MVRV ve ATH'den düşüşe benzeyen günlerin ileri getirileri (CoinMetrics)
   3) Eğilimler: kazanan balina yönü, duygu skoru, döngü konumu (yalnızca yorumda, olasılığa eklenmez) */
"use strict";
(() => {
const { $, esc, S, M } = PA;
const H = { kisa: { days: 30, hist: "30", label: "Kısa vade", sub: "≈ 1 ay" }, orta: { days: 90, hist: "90", label: "Orta vade", sub: "≈ 3 ay" }, uzun: { days: 365, hist: "365", label: "Uzun vade", sub: "≈ 1 yıl" } };
const dateIn = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const spotOf = a => PA.spotOf(a);
const p0 = x => x == null || isNaN(x) ? "—" : "%" + Math.round(x);

/* Tarihsel yüzdelik dilimlerden "getiri > x%" olasılığı (doğrusal enterpolasyon) */
function histAbove(q, x) {
  if (!q) return null;
  const pts = [[q.q10, 90], [q.q25, 75], [q.q50, 50], [q.q75, 25], [q.q90, 10]];
  if (x <= pts[0][0]) return Math.min(97, 90 + (pts[0][0] - x) / Math.max(1, Math.abs(pts[0][0])) * 7);
  if (x >= pts[4][0]) return Math.max(3, 10 - (x - pts[4][0]) / Math.max(1, Math.abs(pts[4][0])) * 7);
  for (let i = 0; i < 4; i++) { const [a, pa] = pts[i], [b, pb] = pts[i + 1]; if (x >= a && x <= b) return pa + (pb - pa) * ((x - a) / (b - a || 1)); }
  return null;
}
/* Bir varlık ve vade için olasılık bloğu */
PA.probBlock = (asset, key) => {
  const h = H[key]; const sp = spotOf(asset); const iv = PA.ivForDate(asset, dateIn(h.days));
  const an = M.markets?.cycle?.analogs?.[asset]?.horizons?.[h.hist]; const hs = an?.similar?.n >= 30 ? an.similar : an?.all;
  const o = iv && sp ? { up: PA.probAbove(iv.F, iv.iv, iv.T, sp) * 100, up20: PA.probAbove(iv.F, iv.iv, iv.T, sp * 1.2) * 100, dn20: (1 - PA.probAbove(iv.F, iv.iv, iv.T, sp * 0.8)) * 100,
    lo: PA.lnQuantile(iv.F, iv.iv, iv.T, PA.Z[10]), mid: PA.lnQuantile(iv.F, iv.iv, iv.T, 0), hi: PA.lnQuantile(iv.F, iv.iv, iv.T, PA.Z[90]), iv: iv.iv } : null;
  const hh = hs ? { up: hs.pUp, up20: hs.pUp20, dn20: hs.pDn20, med: hs.q50, lo: sp ? sp * (1 + hs.q10 / 100) : null, hi: sp ? sp * (1 + hs.q90 / 100) : null, n: hs.n, eps: an.episodes, similar: hs === an?.similar } : null;
  const blend = o && hh ? (o.up + hh.up) / 2 : o?.up ?? hh?.up ?? null;
  return { asset, key, h, sp, o, hh, blend, q: hs };
};
const stanceOf = (pUp, sent, whale) => {
  let s = (pUp - 50) / 10; if (sent != null) s += (50 - sent) / 40; if (whale != null) s += whale * 0.5;   // korku = karşıt olumlu, balina yönü hafif eğilim
  return s > 0.8 ? ["Kademeli alım", "good"] : s < -0.8 ? ["Temkin / koruma", "bad"] : ["Bekle / nötr", ""];
};
const probLines = b => `<table class="compact">
  <tr><th></th><th class="r">Opsiyon</th><th class="r">Tarihsel</th></tr>
  <tr><td>Yükselme olasılığı</td><td class="r">${p0(b.o?.up)}</td><td class="r">${p0(b.hh?.up)}</td></tr>
  <tr><td>+%20 üstü</td><td class="r">${p0(b.o?.up20)}</td><td class="r">${p0(b.hh?.up20)}</td></tr>
  <tr><td>−%20 altı</td><td class="r">${p0(b.o?.dn20)}</td><td class="r">${p0(b.hh?.dn20)}</td></tr>
  <tr><td>%80 aralık</td><td class="r">${b.o ? PA.usd(b.o.lo) + "–" + PA.usd(b.o.hi) : "—"}</td><td class="r">${b.hh?.lo ? PA.usd(b.hh.lo) + "–" + PA.usd(b.hh.hi) : "—"}</td></tr></table>`;

/* ---------- Kart iskeleti ---------- */
/* verinin güncelliği: fiyat (canlı/5 dk), piyasa verisi (günlük görev), Claude analizi */
const hm = t => { const d = new Date(t); return isNaN(d) ? "—" : d.toISOString().slice(5, 16).replace("T", " ").replace(/^(\d\d)-(\d\d)/, "$2.$1") + " UTC"; };
const fresh = () => { const lv = PA.live?.px?.BTC; const live = lv && Date.now() - (lv.at || 0) < 120e3;
  return `Veri: fiyat ${live ? "canlı" : "5 dk'da bir"} · piyasa verisi ${hm(M.markets?.updated)} · Claude analizi ${hm(M.intel?.updated)} · hesaplandı ${new Date().toISOString().slice(11, 16)} UTC`; };
function card(tab, cols, note, agent, q) {
  return `<details class="card strat"><summary><b>Strateji</b> ${cols.map(c => `<span class="pill ${c.pill?.[1] || ""}" style="font-size:11px">${esc(H[c.key].label)}: ${esc(c.pill?.[0] || "—")}</span>`).join(" ")} <span class="sub">· ${new Date().toISOString().slice(11, 16)} UTC · ayrıntı için dokun</span></summary>
    <div class="sub mt">${esc(fresh())}</div>
    <div class="grid g3 mt">${cols.map(c => `<div class="scol"><div class="flex"><div><b>${esc(H[c.key].label)}</b> <span class="sub">${H[c.key].sub}</span></div>${c.pill ? `<span class="pill ${c.pill[1]}">${esc(c.pill[0])}</span>` : ""}</div>
      ${c.html || ""}${c.items?.length ? `<ul class="slist">${c.items.map(i => `<li>${i}</li>`).join("")}</ul>` : ""}</div>`).join("")}</div>
    <div class="flex mt"><span class="sub">${note || "Olasılıklar: opsiyon piyasası (risk-nötr) ve bugüne benzeyen geçmiş dönemler. Kesinlik değil, olasılıktır; yatırım tavsiyesi değildir."}</span>
      ${agent ? `<button class="btn sm" data-askag="${agent}" data-q="${esc(q)}">Ajana derinleştir →</button>` : ""}</div></details>`;
}
const keys = ["kisa", "orta", "uzun"];
const sentAll = () => { try { return PA.sentiment(); } catch { return {}; } };

/* ---------- Sayfa bazlı stratejiler ---------- */
const STRAT = {};
STRAT.panel = () => {
  const se = sentAll().kripto?.score; const wn = PA.whaleNet("BTC");
  return card("panel", keys.map(k => { const b = PA.probBlock("BTC", k); const st = stanceOf(b.blend ?? 50, se, wn?.ratio);
    const e = PA.probBlock("ETH", k);
    return { key: k, pill: st, html: `<div class="sub">BTC ${PA.usd(b.sp)}</div>${probLines(b)}`, items: [
      `ETH yükselme olasılığı: opsiyon ${p0(e.o?.up)}, tarihsel ${p0(e.hh?.up)}`,
      st[0] === "Kademeli alım" ? `Hedef dağılıma göre eksik kripto payını ${k === "kisa" ? "4" : k === "orta" ? "8" : "12"} haftaya yayarak tamamla.` :
        st[0] === "Temkin / koruma" ? "Yeni alımı ertele; kaldıracı azalt, gerekirse put ile koru." : "Pozisyon büyütme; düzenli küçük alımlar (DCA) yeterli.",
      k === "uzun" && b.hh ? `Benzer ${b.hh.eps} dönemde 1 yıllık medyan getiri ${PA.pct(b.hh.med, 0)}.` : null].filter(Boolean) }; }),
    null, "koordinator", "Panel verilerine göre kısa, orta ve uzun vadeli genel stratejimi olasılıklarla değerlendir.");
};
STRAT.canli = () => {
  const lv = PA.live?.crypto || {}; const med = (a, f) => PA.median((a || []).map(c => c[f]));
  const maj7 = med(lv.majors, "c7d"), mem7 = med(lv.memes, "c7d"), maj24 = med(lv.majors, "c24"), mem24 = med(lv.memes, "c24");
  const br = lv.majors?.length ? lv.majors.filter(c => c.c24 > 0).length / lv.majors.length * 100 : null;
  const memeRisk = mem7 != null && maj7 != null && mem7 < maj7 - 3;
  return card("canli", keys.map(k => { const b = PA.probBlock("BTC", k);
    const items = k === "kisa" ? [`Genişlik: majörlerin %${Math.round(br ?? 0)}'i 24 saatte artıda; medyan majör ${PA.pct(maj24)}, memecoin ${PA.pct(mem24)}.`,
        memeRisk ? "Memecoinler majörlerden zayıf: risk iştahı düşük, memecoin pozisyonlarını küçük tut." : "Memecoinler majörlere yakın ya da güçlü: risk iştahı var, ama stop belirle.",
        `BTC 1 ayda yükselme olasılığı ${p0(b.blend)} (opsiyon + tarihsel ortalama).`]
      : k === "orta" ? [`7 günlük medyan: majör ${PA.pct(maj7)}, memecoin ${PA.pct(mem7)}.`, "Ayı fazında memecoinler genelde majörlerden fazla düşer; birikimi majörlerle yap.", `BTC 3 ayda +%20 olasılığı ${p0(b.o?.up20)} (opsiyon).`]
      : ["Uzun vadede çekirdek pozisyon BTC/ETH; memecoin payını portföyün küçük bir kısmıyla sınırla.", `BTC 1 yılda yükselme: tarihsel ${p0(b.hh?.up)}.`];
    return { key: k, pill: memeRisk ? ["Risk iştahı düşük", "bad"] : ["Risk iştahı normal", ""], items }; }), null, "haber", "Canlı piyasada majörler ve memecoinlerin momentumu ne söylüyor?");
};
STRAT.portfoy = () => {
  const r = PA.recommend(), h = r.h; const crypto = (h.byCat.btc || 0) + (h.byCat.eth || 0) + (h.byCat.alt || 0) * 1.3;
  return card("portfoy", keys.map(k => { const b = PA.probBlock("BTC", k);
    const dn = b.o ? (b.o.lo / b.sp - 1) : (b.hh ? b.hh.lo / b.sp - 1 : null); const up = b.o ? (b.o.hi / b.sp - 1) : null;
    const acts = Object.keys(PA.CATS).map(c => ({ c, d: r.t[c] - (h.total ? h.byCat[c] / h.total * 100 : 0) })).filter(a => Math.abs(a.d) >= S.settings.th).sort((a, b2) => b2.d - a.d);
    return { key: k, pill: h.total ? null : ["Portföy boş", ""], items: h.total ? [
      dn != null ? `Kötü senaryo (%10): kripto kısmı ≈ ${PA.money(crypto * dn)} (${PA.pct(dn * 100, 0)})` : null,
      up != null ? `İyi senaryo (%90): ≈ ${PA.money(crypto * up)}` : null,
      k === "kisa" && acts.length ? `Dengeleme: ${acts.slice(0, 3).map(a => `${PA.CATS[a.c]} ${a.d > 0 ? "+" : ""}${a.d.toFixed(0)} puan`).join(", ")}` : null,
      k === "orta" ? `Nakit tamponu: %${(h.total ? h.byCat.stable / h.total * 100 : 0).toFixed(0)} (hedef %${r.t.stable.toFixed(0)}).` : null,
      k === "uzun" ? `Gerçekleşen K/Z ${PA.money(h.realized)}, açık K/Z ${PA.money(h.unreal)}. Zararlı pozisyonları vergi/maliyet planına göre değerlendir.` : null].filter(Boolean)
      : ["Portföy sekmesinden varlık ve işlemlerini gir."] }; }), "Senaryolar, portföyün kripto kısmının BTC'ye benzer hareket ettiği (altcoinler 1,3 kat) varsayımıyla hesaplanır.", "risk", "Portföyümün kısa, orta ve uzun vadeli risklerini ve yapılması gerekenleri sırala.");
};
/* Cüzdanlar / terminal: Hyperliquid hesabındaki canlı pozisyonlar (ana perp + trade[XYZ] + Entropi) için likidasyon riski.
   Oynaklık: kripto majörlerde opsiyon piyasasının ima ettiği (vadeye göre), diğer kriptolarda BTC × 1,4; hisse %50, endeks %22, emtia/döviz %30 (yıllık). */
const IDX = /^(SP500|XYZ100|US500|USTECH|SMALL2000|US30|DXY|JP225|KR200|EWY|EWJ|EWZ|EWT|XLE|NIFTY|IBOV|MAGS|SMH)$/, CMD = /^(GOLD|SILVER|PLATINUM|PALLADIUM|COPPER|ALUMINIUM|CL|BRENTOIL|NATGAS|URANIUM|CORN|WHEAT|TTF|HO|JPY|EUR|GBP|KRW)$/;
const volOf = (coin, days) => { const dex = coin.includes(":"), base = coin.split(":").pop();
  if (!dex) { const a = PA.OPT_ASSETS.includes(base) ? base : "BTC"; const iv = PA.ivForDate(a, dateIn(days)); return iv ? { v: iv.iv * (a === base ? 1 : 1.4), src: a === base ? "opsiyon IV" : "BTC IV × 1,4" } : { v: 70, src: "varsayılan %70" }; }
  return IDX.test(base) ? { v: 22, src: "endeks %22" } : CMD.test(base) ? { v: 30, src: "emtia %30" } : { v: 50, src: "hisse %50" }; };
STRAT.cuzdan = () => {
  const A = PA.hlAcct; const live = A?.livePositions?.() || [];
  const legacy = live.length ? [] : Object.values(M.wallets).flatMap(w => w.positions || []).map(p => ({ coin: p.coin, szi: p.size, liq: p.liq, lev: p.lev, mark: PA.live?.px?.[p.coin]?.p || spotOf(p.coin) }));
  const P = (live.length ? live : legacy).filter(p => p.mark);
  return card("cuzdan", keys.map(k => { const days = H[k].days; let worst = 0;
    const items = P.length ? P.slice().sort((a, b) => Math.abs(b.szi * b.mark) - Math.abs(a.szi * a.mark)).slice(0, 6).map(p => {
      const nm = esc(p.coin.split(":").pop()) + (p.coin.includes(":") ? ` <span class="sub">${esc(p.coin.split(":")[0] === "io" ? "Entropi" : "trade[XYZ]")}</span>` : "");
      const side = p.szi > 0 ? "long" : "short";
      if (!p.liq) return `${nm} ${side} ${p.lev ? p.lev + "x" : ""}: likidasyon fiyatı yok (düşük kaldıraç ya da çapraz teminat yeterli).`;
      const dist = (p.liq / p.mark - 1) * 100; const vo = volOf(p.coin, days);
      const pEnd = p.szi > 0 ? 1 - PA.probAbove(p.mark, vo.v, days / 365, p.liq) : PA.probAbove(p.mark, vo.v, days / 365, p.liq);
      const touch = Math.min(1, pEnd * 2) * 100; worst = Math.max(worst, touch);
      return `${nm} ${side} ${p.lev ? p.lev + "x" : ""}: likidasyona ${PA.pct(Math.abs(dist), 1).replace("+", "")} uzak; ${H[k].label.toLowerCase()} dokunma olasılığı ≈ ${p0(touch)} <span class="sub">(${vo.src})</span>${touch > 25 ? ' <b class="neg">— teminat ekle ya da küçült</b>' : ""}`; })
      : ["Açık perp pozisyonu yok."];
    const pill = !P.length ? ["Pozisyon yok", ""] : worst > 25 ? ["Risk yüksek", "bad"] : worst > 10 ? ["Risk orta", "warn"] : ["Risk düşük", "good"];
    return { key: k, pill, items }; }), `Hyperliquid hesabındaki canlı pozisyonlar${A?.at ? " · " + PA.ago(new Date(A.at).toISOString()) : ""}. Dokunma olasılığı ≈ 2 × vade sonu olasılığı (yansıma ilkesi); kaldıraç ve teminat değişirse likidasyon fiyatı da değişir.`, "risk", "Açık perp pozisyonlarımın likidasyon riskini değerlendir.");
};
STRAT.zincir = () => {
  const oc = M.markets?.onchain || {};
  return card("zincir", keys.map(k => { const b = PA.probBlock("BTC", k);
    const zone = oc.mvrv < 1 ? "derin değer" : oc.mvrv < 1.5 ? "birikim" : oc.mvrv < 2.5 ? "nötr" : oc.mvrv < 3.5 ? "pahalı" : "tepe";
    return { key: k, pill: [zone[0].toUpperCase() + zone.slice(1) + " bölgesi", zone === "derin değer" || zone === "birikim" ? "good" : zone === "pahalı" || zone === "tepe" ? "bad" : ""],
      html: probLines(b), items: [k === "kisa" ? `Gerçekleşen fiyat ${PA.usd(oc.realizedPrice)} (fiyat ${PA.num(oc.priceToRealized, 2)}x); bu seviyenin altı tarihsel olarak güçlü alım bölgesi.` :
        k === "orta" ? `200 haftalık ortalama ${PA.usd(oc.sma200w)}; geri kazanılması orta vadeli dönüş sinyali olur.` :
        `Benzer MVRV'li ${b.hh?.eps ?? "?"} dönemde 1 yıllık medyan ${PA.pct(b.hh?.med, 0)}, %10 kötü durum ${PA.pct(b.q?.q10, 0)}.`] }; }), null, "dongu_opsiyon", "Zincir üstü verilere göre BTC hangi bölgede, olasılıklarla değerlendir.");
};
/* Opsiyon stratejileri: gerçek Deribit fiyatlarıyla */
function nearestExp(cur, days) { const o = PA.optionsFor(cur); if (!o) return null; const ex = o.expiries.filter(e => e.rows?.length && e.T > 0.02); if (!ex.length) return null;
  return ex.reduce((b, e) => Math.abs(e.T * 365 - days) < Math.abs(b.T * 365 - days) ? e : b, ex[0]); }
const rowNear = (e, K) => e.rows.reduce((b, r) => Math.abs(r.k - K) < Math.abs(b.k - K) ? r : b, e.rows[0]);
STRAT.opsiyon = () => {
  const cur = $("#optCur")?.value || "BTC"; const sp = spotOf(cur);
  return card("opsiyon", keys.map(k => { const e = nearestExp(cur, k === "kisa" ? 30 : k === "orta" ? 125 : 300);
    if (!e || !sp) return { key: k, items: ["Canlı opsiyon zinciri bekleniyor."] };
    const b = PA.probBlock(cur, k); const items = [];
    if (k === "kisa") {
      const Kp = rowNear(e, PA.lnQuantile(e.F, e.atmIV, e.T, PA.Z[25])); const prem = (Kp.P?.mark || 0) * e.F; const pITM = 1 - PA.probAbove(e.F, Kp.P?.iv || e.atmIV, e.T, Kp.k);
      items.push(`<b>Nakit teminatlı put satışı</b> ${e.exp} ${PA.usd(Kp.k)} put: prim ≈ ${PA.usd(prem)} (%${(prem / Kp.k * 100).toFixed(1)}, yıllık %${(prem / Kp.k / e.T * 100).toFixed(0)}). Kullanılma olasılığı ${p0(pITM * 100)}; kullanılırsa maliyetin ${PA.usd(Kp.k - prem)}.`);
      const K1 = rowNear(e, e.F * 0.95), K2 = rowNear(e, e.F * 0.85); const cost = ((K1.P?.mark || 0) - (K2.P?.mark || 0)) * e.F;
      items.push(`<b>Koruma (put spread)</b> ${PA.usd(K1.k)}/${PA.usd(K2.k)}: maliyet ≈ ${PA.usd(cost)} / 1 ${cur}, en fazla ${PA.usd(K1.k - K2.k - cost)} korur.`);
    } else {
      const K1 = rowNear(e, e.F * (k === "orta" ? 1.0 : 1.1)), K2 = rowNear(e, e.F * (k === "orta" ? 1.3 : 1.6));
      const c1 = (K1.C?.mark || 0) * e.F, c2 = (K2.C?.mark || 0) * e.F, cost = c1 - c2, be = K1.k + cost;
      const pBE = PA.probAbove(e.F, K1.C?.iv || e.atmIV, e.T, be) * 100; const hBE = histAbove(b.q, (be / sp - 1) * 100);
      items.push(`<b>Boğa call spread</b> ${e.exp} ${PA.usd(K1.k)}/${PA.usd(K2.k)}: maliyet ≈ ${PA.usd(cost)}, en fazla kazanç ${PA.usd(K2.k - K1.k - cost)} (${((K2.k - K1.k - cost) / cost).toFixed(1)}x). Başabaş ${PA.usd(be)}: opsiyon ${p0(pBE)}, tarihsel ${p0(hBE)}.`);
      const cl = (K1.C?.mark || 0) * e.F; const be2 = K1.k + cl;
      items.push(`<b>Tek call</b> ${PA.usd(K1.k)}: prim ${PA.usd(cl)}, başabaş ${PA.usd(be2)} (${PA.pct((be2 / sp - 1) * 100, 0)}); olasılık opsiyon ${p0(PA.probAbove(e.F, K1.C?.iv || e.atmIV, e.T, be2) * 100)}, tarihsel ${p0(histAbove(b.q, (be2 / sp - 1) * 100))}.`);
      if (k === "uzun") items.push(`Alternatif: spot birikim + ${PA.usd(rowNear(e, e.F * 1.5).k)} covered call ile prim geliri.`);
    }
    const ivRank = e.atmIV > 60 ? "yüksek" : e.atmIV < 40 ? "düşük" : "orta";
    return { key: k, pill: [`IV %${Math.round(e.atmIV)} (${ivRank})`, ivRank === "yüksek" ? "warn" : ""], items }; }),
    "Primler Deribit işaret fiyatlarıyla 1 " + cur + " için; komisyon ve kayma dahil değil. Yüksek IV'de opsiyon satmak, düşük IV'de almak görece avantajlıdır.", "dongu_opsiyon", `${cur} için kısa, orta ve uzun vadeli opsiyon stratejisi öner; olasılık ve en kötü senaryoyu göster.`);
};
STRAT.perp = () => {
  const P = (M.markets?.perps || []).filter(p => p.fdv); const cheap = P.filter(p => p.fdvFees).sort((a, b) => a.fdvFees - b.fdvFees)[0];
  const tok = { HYPE: "Hyperliquid", LIT: "Lighter", ASTER: "Aster" };
  return card("perp", keys.map(k => { const items = [];
    if (k === "kisa") Object.keys(tok).forEach(c => { const w = PA.whaleNet(c); const p = P.find(x => x.symbol === c);
      if (p) items.push(`${c}: 30g ${PA.pct(p.chg30d)}; kazanan balinalar ${w ? `${w.nLong}L/${w.nShort}S (net ${PA.big(w.netUsd)})` : "pozisyonsuz"}.`); });
    if (k === "orta") { if (cheap) items.push(`Ücret gelirine göre en ucuz: <b>${esc(cheap.name)}</b> (FDV/yıllık ücret ${PA.num(cheap.fdvFees, 1)}x).`);
      const tr = PA.tgeReturns("r90"); items.push(`Yeni TGE'lerde 90 günlük medyan getiri ${PA.pct(PA.median(tr), 0)}; TGE sonrası ilk aylarda alım yerine bekleme genelde daha iyi sonuç verdi.`); }
    if (k === "uzun") { const v = PA.impliedFdv("Variational", true); if (v) items.push(`Variational emsal FDV ≈ ${PA.big(v.mid)} (${PA.big(v.lo)}–${PA.big(v.hi)}).`);
      items.push("Uzun vadede pazar payını koruyan ve ücret geliri ile geri alım yapan (ör. Hyperliquid) protokoller değerini daha iyi tuttu."); }
    const hp = P.find(x => x.symbol === "HYPE"), hw = PA.whaleNet?.("HYPE");
    const pill = k === "kisa" ? (hw ? [`HYPE balina net ${hw.netUsd >= 0 ? "long" : "short"}`, hw.netUsd >= 0 ? "good" : "bad"] : hp ? [`HYPE 30g ${PA.pct(hp.chg30d, 0)}`, hp.chg30d >= 0 ? "good" : "bad"] : null)
      : k === "orta" ? (cheap ? [`En ucuz: ${cheap.name}`, ""] : null) : ["Ücret geliri + geri alım", ""];
    return { key: k, items, pill }; }), null, "airdrop_perp", "Perp DEX tokenları için kısa, orta, uzun vadeli strateji; balina yönlerini ve değerlemeyi dikkate al.");
};
STRAT.airdrop = () => {
  const neg = key => { const a = PA.tgeReturns(key); return a.length ? a.filter(x => x < 0).length / a.length * 100 : null; };
  const va = S.airdrops.find(a => a.id === "variational");
  return card("airdrop", keys.map(k => { const key = k === "kisa" ? "r30" : k === "orta" ? "r90" : "r180";
    const pn = neg(key); const med = PA.median(PA.tgeReturns(key));
    return { key: k, pill: pn != null ? [`TGE sonrası düşüş olasılığı ${p0(pn)}`, pn > 55 ? "bad" : ""] : null, items: [
      `Emsallerde ${k === "kisa" ? "30" : k === "orta" ? "90" : "180"} günlük medyan getiri ${PA.pct(med, 0)}.`,
      k === "kisa" ? "TGE gününde payın %40-60'ını sat; kalanı için kademeli satış seviyeleri belirle." :
      k === "orta" ? "Kalan tokenları ilk unlock/teşvik takvimi ve likidite netleşince değerlendir; satıştan gelen nakdi döngü dibi penceresinde BTC/ETH'ye kademeli aktar." :
        "Ekip/yatırımcı kilidi (Variational'da 12 ay) açılmadan önce pozisyonu azalt; uzun vadede yalnızca ücret geliri ve geri alımı güçlü tokenları tut.",
      va && k === "kisa" && va.points ? `Variational ${PA.num(va.points, 0)} puan: Strateji karşılaştırması aşağıda.` : null].filter(Boolean) }; }),
    "Olasılıklar Hyperliquid, Aster, Lighter, Backpack, edgeX, GRVT ve Paradex'in TGE sonrası performansından.", "airdrop_perp", "Airdroplarım için TGE stratejisini kısa, orta, uzun vadeli planla.");
};
STRAT.hisse = () => {
  const st = M.markets?.stocks || {}; const g = s => [...(st.us || []), ...(st.bist || [])].find(x => x.sym === s);
  const spx = g("^GSPC"), ndq = g("^IXIC"), vix = g("^VIX"), xu = g("XU100.IS"), tr = g("USDTRY=X");
  const c = M.markets?.correlations?.windows?.["180"]; const bi = c?.keys.indexOf("BTC"); const cr = n => c?.m?.[bi]?.[c.keys.indexOf(n)];
  const xuUsd = xu && tr ? ((1 + xu.m3 / 100) / (1 + tr.m3 / 100) - 1) * 100 : null;
  const hpill = k => k === "kisa" ? (vix?.last ? [`VIX ${PA.num(vix.last, 1)} · ${vix.last > 25 ? "yüksek korku" : vix.last < 15 ? "rehavet" : "normal"}`, vix.last > 25 ? "warn" : ""] : null)
    : k === "orta" ? (xuUsd != null ? [`BIST $ 3 ay ${PA.pct(xuUsd, 0)}`, xuUsd >= 0 ? "good" : "bad"] : null) : ["Çekirdek endeks + kur koruması", ""];
  return card("hisse", keys.map(k => ({ key: k, pill: hpill(k), items: k === "kisa" ? [
      `S&P 500 1 ay ${PA.pct(spx?.m1)}, Nasdaq ${PA.pct(ndq?.m1)}; VIX ${PA.num(vix?.last, 1)} ${vix?.last > 25 ? "(yüksek korku: kademeli alım fırsatı)" : vix?.last < 15 ? "(rehavet: koruma ucuz)" : ""}.`,
      `BIST 100 1 ay ${PA.pct(xu?.m1)}; USD/TRY 1 ay ${PA.pct(tr?.m1)}.`]
    : k === "orta" ? [`BIST 100 dolar bazında 3 ay ${PA.pct(xuUsd)}; TL bazlı getiriyi kurla karşılaştır.`,
      `BTC'nin S&P 500 ile korelasyonu ${PA.num(cr("S&P500"), 2)}, BIST100 ($) ile ${PA.num(cr("BIST100 ($)"), 2)}: BIST kripto riskini dağıtmada daha etkili.`]
    : ["Uzun vadede ABD'de geniş endeks (S&P 500/Nasdaq) çekirdek, BIST'te banka ve ihracatçı ağırlıklı dağılım; kur riskine karşı dolar bazlı varlık payı koru.",
      `Altın ile BTC korelasyonu ${PA.num(cr("Altın"), 2)}: altın, kriptodan bağımsız bir koruma olarak tutulabilir.`] })),
    "Hisse olasılıkları için opsiyon verisi kullanılmıyor; öneriler momentum, oynaklık ve korelasyona dayanır.", "hisse", "ABD ve BIST için kısa, orta, uzun vadeli strateji; kur etkisini hesaba kat.");
};
STRAT.haber = () => {
  const s = sentAll(); const I = M.intel?.sentiment || {};
  const ev = (M.intel?.events || []).filter(e => e.date > new Date().toISOString().slice(0, 10))[0];
  const npill = k => k === "kisa" ? (s.kripto?.score != null ? [`Kripto duygu: ${PA.sentLabel(s.kripto.score)}`, s.kripto.score < 35 ? "bad" : s.kripto.score > 65 ? "good" : ""] : I.kripto?.label ? [`Kripto: ${I.kripto.label}`, ""] : null)
    : k === "orta" ? (ev ? [`Sıradaki: ${PA.fmtDate(ev.date)}`, "warn"] : null) : ["Analist isabet karnesi", ""];
  return card("haber", keys.map(k => ({ key: k, pill: npill(k), items: k === "kisa" ? Object.entries({ kripto: "Kripto", memecoin: "Memecoin", abd: "ABD", bist: "BIST" }).map(([kk, n]) => `${n}: duygu ${s[kk]?.score ?? "—"} (${PA.sentLabel(s[kk]?.score)})${I[kk]?.label ? " · sosyal: " + esc(I[kk].label) : ""}`)
    : k === "orta" ? ["Aşırı korku dönemleri orta vadede tarihsel olarak alım fırsatı; aşırı açgözlülük kâr alma zamanı (karşıt okuma).", ...(M.intel?.events || []).slice(0, 3).map(e => `${PA.fmtDate(e.date)}: ${esc(e.title)}`)]
    : ["Analistlerin isabet karnesine göre ağırlıklarını güncelle; isabetli olanların uzun vadeli tezlerini çekirdek senaryo olarak kullan."] })),
    null, "haber", "Son haberler ve analist paylaşımlarına göre kısa, orta, uzun vadeli değerlendirme yap.");
};
STRAT.duygu = () => {
  const s = sentAll(); const wB = PA.whaleNet("BTC"), wE = PA.whaleNet("ETH"); const fl = PA.flows?.opt?.BTC?.agg;
  return card("duygu", keys.map(k => { const b = PA.probBlock("BTC", k);
    const contr = s.kripto?.score != null ? (s.kripto.score < 30 ? "Kalabalık korkuyor: karşıt okumada alım lehine." : s.kripto.score > 70 ? "Kalabalık açgözlü: karşıt okumada kâr alma lehine." : "Duygu nötr.") : "";
    return { key: k, pill: stanceOf(b.blend ?? 50, s.kripto?.score, wB?.ratio), items: [
      k === "kisa" ? `Kazanan balinalar: BTC ${wB ? `${wB.nLong}L/${wB.nShort}S, net ${PA.big(wB.netUsd)}` : "—"}; ETH ${wE ? `net ${PA.big(wE.netUsd)}` : "—"}. Kısa vadede balinalara karşı pozisyon almak risklidir.` : null,
      k === "kisa" && fl ? `Opsiyon akışı (24s): call alımı ${PA.big(fl.callBuy)} vs put alımı ${PA.big(fl.putBuy)}.` : null,
      k !== "uzun" ? contr : "Uzun vadede duygu ve balina yönü hızla değişir; kararı değerleme ve döngüye dayandır.",
      `BTC yükselme olasılığı (opsiyon + tarihsel): ${p0(b.blend)}`].filter(Boolean) }; }),
    "Kazanan balinalar bu ay kârda olan büyük Hyperliquid hesaplarıdır; geçmiş kâr gelecekteki doğruluğu garanti etmez.", "koordinator", "Duygu durumu, kazanan balina yönleri ve opsiyon akışına göre strateji öner.");
};
STRAT.spx = () => {
  const D = M.spx; if (!D) return "";
  const X = PA.spx || {}; const px = X.px || D.market?.price; const iv = D.vol?.d90 || D.vol?.d365; const dh = D.diamond || {}; const E = D.exchanges || {};
  const f = X.flow?.f; const I = M.intel?.spx;
  const lnP = (T, k) => { const sd = iv / 100 * Math.sqrt(T); return PA.normCdf((Math.log(1 / k) - 0.5 * sd * sd) / sd) * 100; };
  const q = (T, z) => { const sd = iv / 100 * Math.sqrt(T); return px * Math.exp(-0.5 * sd * sd + z * sd); };
  const sig = [];
  if (dh.n) sig.push(dh.noSell180 / dh.n > 0.6 ? 1 : 0);
  if (E.chg != null && Math.abs(E.chg) > 5e5) sig.push(E.chg > 0 ? -1 : 1);
  if (f?.h24) sig.push(f.h24.b > f.h24.s * 1.1 ? 1 : f.h24.s > f.h24.b * 1.1 ? -1 : 0);
  if (I?.score != null) sig.push(I.score > 0.3 ? 1 : I.score < -0.3 ? -1 : 0);
  const sc = sig.reduce((a, b) => a + b, 0);
  return card("spx", keys.map(k => { const T = H[k].days / 365;
    return { key: k, pill: sc >= 2 ? ["Kademeli alım", "good"] : sc <= -2 ? ["Temkin", "bad"] : ["Bekle / nötr", ""],
      html: iv && px ? `<table class="compact"><tr><td>Yükselme olasılığı</td><td class="r">${p0(lnP(T, 1))}</td></tr><tr><td>+%50 üstü</td><td class="r">${p0(lnP(T, 1.5))}</td></tr>
        <tr><td>−%50 altı</td><td class="r">${p0(100 - lnP(T, 0.5))}</td></tr><tr><td>%80 aralık</td><td class="r">${PA.usd(q(T, PA.Z[10]), 3)}–${PA.usd(q(T, PA.Z[90]), 3)}</td></tr></table>` : "",
      items: [
        k === "kisa" ? `DEX alış/satış (24s): ${f?.h24 ? `${f.h24.b} alış / ${f.h24.s} satış` : "—"}; borsa bakiyesi ${E.chg == null ? "ilk kayıt" : Math.abs(E.chg) <= 5e5 ? "yatay" : E.chg > 0 ? "artıyor (satış baskısı)" : "azalıyor (birikim)"}.` : null,
        k === "orta" ? `Elmas eller: en büyük ${dh.n} cüzdanın ${dh.noSell180}'i 180 gündür satmadı; 30 günde ${dh.accum30} biriktiren, ${dh.dist30} dağıtan.` : null,
        k === "uzun" ? `Murad ${PA.num((D.murad?.total || 0) / 1e6, 1)} Mn SPX ile hiç satmadı; zirveden ${PA.pct(D.market?.athChg, 0)}. Memecoinler BTC döngüsünün geç evresine çok duyarlı; pozisyonu portföyün küçük bir dilimiyle sınırla.` : null,
        `Oynaklık: yıllık %${PA.num(iv, 0)} (son 90 gün). Opsiyon piyasası olmadığı için olasılıklar gerçekleşen oynaklıkla, sıfır beklenen getiriyle hesaplanır.`].filter(Boolean) }; }),
    "SPX için opsiyon piyasası yok; olasılıklar gerçekleşen oynaklıkla hesaplanır. Memecoinlerde kuyruk riski lognormal dağılımın gösterdiğinden büyüktür.", "koordinator", "SPX6900 için tutucu, balina, borsa akışı ve topluluk verisine göre strateji öner.");
};
STRAT.oneri = STRAT.panel;
/* strateji paneli her sekmede: konuya en yakın strateji */
STRAT.likid = STRAT.panel; STRAT.transfer = STRAT.panel; STRAT.hype = STRAT.perp; STRAT.metric = STRAT.airdrop; STRAT.var = STRAT.airdrop;

PA.renderStrategy = tab => { const el = document.getElementById("st-" + tab); if (!el || !STRAT[tab]) return;
  const same = PA._stTab === tab; PA._stTab = tab; const open = same && !!el.querySelector("details")?.open;   // başka sekmeden gelince kapalı
  try { const h = STRAT[tab](); if (PA.setHTML(el, h) && open) el.querySelector("details").open = true; } catch (e) { console.error(e); el.innerHTML = ""; } };
/* açık sekmenin strateji paneli dakikada bir canlı fiyatla yeniden hesaplanır (açık ayrıntı açık kalır) */
setInterval(() => { const t = PA.curTab?.(); if (document.hidden || !t || PA.editing?.()) return; const el = document.getElementById("st-" + t); if (!el || !STRAT[t]) return;
  const d = el.querySelector("details"); const open = !!d?.open; PA._stTab = t; try { if (PA.setHTML(el, STRAT[t]?.() || "") && open) el.querySelector("details").open = true; } catch { } }, 60e3);
document.addEventListener("click", e => { const b = e.target.closest("[data-askag]"); if (!b) return; PA.askAgent?.(b.dataset.askag, b.dataset.q); });
})();
