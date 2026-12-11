/* Quantico – BTC ve ETH gerçekleşmiş fiyat metrikleri (Zincir üstü sekmesi; data/pro.json → realized) */
"use strict";
(() => {
const { $, esc, M } = PA;
PA.rzA = "btc";
const u = v => PA.usd(v), n = (v, d = 2) => PA.num(v, d), p = (v, d = 1) => v == null ? "—" : PA.pct(v, d), b = v => PA.big(v);
const card = (k, v, d, cls, ex) => `<div class="stat"><div class="k">${k}</div><div class="v sm ${cls || ""}">${v}</div><div class="d">${d}</div><p class="sub" style="margin:6px 0 0">${ex}</p></div>`;
const BGL = { lth: ["Uzun vadeli tutucu gerçekleşmiş fiyatı", "#16a34a", "155 günden uzun süredir hareket etmeyen coin'lerin ortalama maliyeti. Uzun vadeli yatırımcıların maliyet tabanı; ayı piyasası diplerinde fiyat bu seviyeye yaklaşır ya da altına iner. Cowen'ın sık gösterdiği 'uzun vade' seviyesi budur."],
  sth: ["Kısa vadeli tutucu gerçekleşmiş fiyatı", "#f59e0b", "Son 155 günde alanların ortalama maliyeti; boğada destek, ayıda direnç. Zincir üstü coin yaşıyla hesaplanır (yukarıdaki yaklaşımın gerçek değeri)."],
  tmm: ["Gerçek piyasa ortalaması", "#a855f7", "Yalnızca aktif dolaşımdaki arzın ortalama maliyeti (kayıp ve uzun süre uyuyan coin'ler hariç). Boğa/ayı ayrımında en çok izlenen seviyelerden."],
  investor: ["Yatırımcı fiyatı", "#0ea5e9", "Madencilerin coin'leri hariç, yatırımcıların ortalama alım maliyeti."],
  balanced: ["Dengeli fiyat (balanced price)", "#ef4444", "Gerçekleşmiş fiyattan 'aktarılmış fiyat' (coin-gün yakımından) çıkarılarak bulunur. Tarihsel olarak ayı piyasası diplerinin tabanını işaretledi; fiyat nadiren altına iner."],
  cvdd: ["CVDD (dip tabanı)", "#64748b", "Kümülatif değer-gün yakımına dayanan model; geçmiş tüm döngü diplerine çok yakın düştü. Fiyatın bunun altına inmesi neredeyse hiç görülmedi."],
  terminal: ["Terminal fiyat (tepe modeli)", "#be123c", "Aktarılmış fiyatın 21 katı; geçmiş döngü tepelerine yakın değerler verdi. Boğa piyasasında olası tepe bölgesi için referanstır."] };
function bgeoTable(px) {
  const L = M.pro.bgeo.last;
  return `<h3 class="mt">Zincir üstü fiyat modelleri (BTC)</h3><div class="scroll"><table class="compact"><tr><th>Seviye</th><th class="r">Fiyat</th><th class="r">Uzaklık</th></tr>${Object.keys(BGL).filter(x => L[x]).sort((a, b) => L[b].v - L[a].v).map(x =>
    `<tr><td><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${BGL[x][1]};margin-right:6px"></span><b>${BGL[x][0]}</b> <span class="sub">${PA.fmtDate(L[x].d)}</span><div class="sub">${BGL[x][2]}</div></td><td class="r"><b>${u(L[x].v)}</b></td>
      <td class="r ${PA.cls(L[x].v - px)}">${p((L[x].v / px - 1) * 100, 0)}</td></tr>`).join("")}</table></div>
    <p class="sub">Kaynak: BGeometrics (ücretsiz plan; bazı seviyeler 7 gün gecikmeli). Glassnode'un aynı adlı metrikleriyle aynı yöntem.</p>`;
}
PA.renderRealized = () => {
  const el = $("#rzBox"); const R = M.pro?.realized; if (!el) return;
  if (!R) { el.innerHTML = '<div class="sub">Gerçekleşmiş fiyat metrikleri bir sonraki günlük güncellemede gelecek.</div>'; return; }
  const k = R[PA.rzA] ? PA.rzA : "btc"; const r = R[k]; const sym = k.toUpperCase();
  const px = (k === "btc" ? PA.live?.px?.BTC?.p : PA.live?.px?.ETH?.p) || r.price; const B = r.bands;
  const zone = px < B.x08 ? ["Derin değer (0,8x altı)", "good"] : px < r.realized ? ["Gerçekleşmiş fiyatın altında", "good"] : px < r.sth ? ["Gerçekleşmiş ile kısa vadeli maliyet arası", "warn"] : px < B.x24 ? ["Kısa vadeli maliyetin üstünde", ""] : ["Aşırı ısınma bandı", "bad"];
  el.innerHTML = `<div class="flex"><div class="seg seg-sm"><button data-rz="btc" class="${k === "btc" ? "on" : ""}">BTC</button><button data-rz="eth" class="${k === "eth" ? "on" : ""}">ETH</button></div>
      <span class="pill ${zone[1]}" style="font-size:14px">${zone[0]}</span></div>
    <div class="grid g3 mt">
      ${card("Gerçekleşmiş fiyat", u(r.realized), `fiyat bunun ${n(px / r.realized)} katı (MVRV) · 30 gün ${p(r.rpChg30)}`, px < r.realized ? "pos" : "",
        "Her coin'in zincirde son el değiştirdiği fiyattan hesaplanan ortalama maliyet. Piyasanın toplam maliyet tabanıdır; fiyat bunun altındayken ortalama tutucu zararda olur ve tarihsel olarak döngü dipleri bu bölgede oluştu.")}
      ${card("Kısa vadeli tutucu maliyeti (yaklaşım)", u(r.sth), `fiyat bunun ${n(r.toSth)} katı`, px < r.sth ? "neg" : "pos",
        "Son 155 günde alanların ortalama maliyeti (hacim ağırlıklı ortalama fiyatla yaklaşık). Boğa piyasalarında destek, ayı piyasalarında direnç olur; fiyatın bunu geri alması trend dönüşünün ilk işaretlerindendir. Glassnode bunu zincir üstü coin yaşıyla hesaplar; burada açık veriyle yaklaşık hesaplanır.")}
      ${card("Delta fiyat", u(r.delta), `fiyat bunun ${n(r.toDelta)} katı`, null,
        "Gerçekleşmiş değer ile tüm zamanların ortalama piyasa değeri arasındaki farkın arza bölümü. Tarihsel olarak döngü diplerinin tabanını işaretledi (fiyat nadiren altına iner).")}
      ${card("Ortalama fiyat", u(r.avg), `${esc(r.since)}'den beri ortalama piyasa değeri ÷ arz`, null,
        "Tüm geçmişin ortalama piyasa değerinden türetilen fiyat. Fiyatın bunun altına inmesi çok nadir, aşırı teslimiyet dönemlerinde görülür.")}
      ${card("Gerçekleşmiş değer akışı", p(r.rcChg30), `30 gün ${b(r.rcFlow30)} · 90 gün ${p(r.rcChg90)} · 1 yıl ${p(r.rcChg365)}`, r.rcChg30 > 0 ? "pos" : "neg",
        "Gerçekleşmiş değer, coin'ler daha yüksek fiyattan el değiştirdikçe artar, zararına satıldıkça azalır. Ağa giren ya da çıkan gerçek sermayeyi ölçer.")}
      ${card("Gerçekleşmiş fiyatın altında", `${r.belowStreak} gün`, `tüm geçmişin %${n(r.belowPct, 0)}'i (${r.belowDays} gün)`, r.belowStreak > 0 ? "pos" : null,
        "Fiyatın gerçekleşmiş fiyatın altında kaldığı ardışık gün sayısı. Geçmiş ayı piyasalarında bu dönemler aylarca sürdü ve uzun vadeli alım için en iyi pencereler oldu.")}
    </div>
    ${k === "btc" && M.pro?.bgeo?.last ? bgeoTable(px) : ""}
    <div class="scroll mt"><table class="compact"><tr><th>Bant (gerçekleşmiş fiyatın katı)</th><th class="r">Fiyat</th><th class="r">Uzaklık</th><th>Tarihsel anlamı</th></tr>
      ${[["0,8x", B.x08, "Derin değer: 2015, 2018, 2022 dipleri"], ["1,0x (gerçekleşmiş fiyat)", r.realized, "Maliyet tabanı"], ["1,5x", B.x15, "Döngü ortası"], ["2,4x", B.x24, "Isınma; kâr realizasyonu artar"], ["3,5x", B.x35, "Tarihsel döngü tepeleri"]]
        .map(([l, v, d]) => `<tr><td>${l}</td><td class="r"><b>${u(v)}</b></td><td class="r ${PA.cls(v - px)}">${p((v / px - 1) * 100, 0)}</td><td class="sub">${d}</td></tr>`).join("")}</table></div>
    <div class="flex mt"><span class="sub">Grafik aralığı</span><div class="seg seg-sm">${[["1y", "1 yıl"], ["4y", "4 yıl"], ["all", "Tümü"]].map(([v, l]) => `<button data-rzr="${v}" class="${(PA.rzRange || "4y") === v ? "on" : ""}">${l}</button>`).join("")}</div></div>
    <div id="rzChart" class="mt"></div>
    <p class="sub">Her eğrinin güncel fiyatı grafiğin sağında yazıyor.${k === "btc" ? " BTC'de LTH/STH, gerçek piyasa ortalaması, dengeli fiyat ve CVDD BGeometrics'ten (son 4 yıl)." : ""}</p>
    <p class="sub">Kaynak: CoinMetrics açık verisi (piyasa değeri, MVRV, arz, spot hacim), Glassnode tanımlarıyla hesaplanır · ${PA.ago(M.pro.asOf)}.</p>`;
  const s = (r.series || []).filter(x => x[0] >= (k === "btc" ? "2012-01-01" : "2017-01-01"));
  const fmt = v => v >= 1000 ? "$" + (v / 1000).toFixed(v >= 1e4 ? 0 : 1) + "k" : "$" + v.toFixed(v < 10 ? 1 : 0);
  const ser = [{ name: sym, data: s.map(x => [x[0], x[1]]), color: "var(--ink)", w: 1.4 }, { name: "Gerçekleşmiş", data: s.map(x => [x[0], x[2]]), color: "var(--c4)", w: 1.8 }];
  const BS = M.pro?.bgeo?.series;
  if (k === "btc" && BS) {
    const from = s.length ? s[0][0] : "2022-01-01";
    for (const x of ["lth", "sth", "tmm", "balanced", "cvdd"]) if (BS[x]) ser.push({ name: { lth: "LTH", sth: "STH", tmm: "Piyasa ort.", balanced: "Dengeli", cvdd: "CVDD" }[x], data: BS[x].filter(d => d[0] >= from), color: BGL[x][1], w: 1.2, dash: x === "cvdd" || x === "balanced" });
  } else {
    ser.push({ name: "Kısa vade", data: s.map(x => [x[0], x[5]]), color: "var(--c2)", w: 1.2 }, { name: "Delta", data: s.filter(x => x[3] > 0).map(x => [x[0], x[3]]), color: "var(--c3)", w: 1.2, dash: true }, { name: "Ortalama", data: s.map(x => [x[0], x[4]]), color: "var(--muted)", w: 1, dash: true });
  }
  const view = PA.rzRange || "4y"; const cut = view === "all" ? "" : new Date(Date.now() - (view === "4y" ? 4 : 1) * 365 * 864e5).toISOString().slice(0, 10);
  PA.lineChart($("#rzChart"), ser.map(x => ({ ...x, data: x.data.filter(d => d[0] >= cut) })), { log: true, fmt, label: `${sym} fiyatı ve gerçekleşmiş fiyat ailesi`, h: 300, endLabels: true });
};
document.addEventListener("click", e => { const x = e.target.closest("[data-rz]"); if (x) { PA.rzA = x.dataset.rz; PA.renderRealized(); } const y = e.target.closest("[data-rzr]"); if (y) { PA.rzRange = y.dataset.rzr; PA.renderRealized(); } });
const base = PA.views.zincir;
PA.views.zincir = () => { base(); try { PA.renderRealized(); } catch (e) { console.error(e); } };
})();
