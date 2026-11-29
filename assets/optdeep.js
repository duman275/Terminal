/* Quantico – opsiyon piyasası derinliği (data/optdeep.json; Deribit, GitHub'da saatlik)
   Vade yapısı, 25Δ skew / risk reversal, volatilite gülümsemesi, gamma pozisyonlanması (GEX + sıfır gamma), max pain, put/call, DVOL, blok işlemler. */
"use strict";
(() => {
const { $, esc, M } = PA;
const O = PA.od = PA.od || { cur: "BTC", exp: null };
async function load() { try { M.optdeep = await PA.getJSON("data/optdeep.json?t=" + Math.floor(Date.now() / 6e5)); } catch { } }
const svgLine = (series, o = {}) => { // sayısal x ekseni (kullanım fiyatı / gün)
  const W = 600, H = (o.h || 200) * 1.5, P = { l: 78, r: 12, t: 14, b: 30 }; const all = series.flatMap(s => s.data); if (!all.length) return "";
  const xs = all.map(d => d[0]), ys = all.map(d => d[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs); let y0 = Math.min(...ys), y1 = Math.max(...ys); if (o.zero) { y0 = Math.min(y0, 0); y1 = Math.max(y1, 0); } const py = (y1 - y0) * 0.08 || 1; y0 -= py; y1 += py;
  const X = v => P.l + (v - x0) / (x1 - x0 || 1) * (W - P.l - P.r), Y = v => P.t + (1 - (v - y0) / (y1 - y0)) * (H - P.t - P.b);
  const grid = [0, 0.25, 0.5, 0.75, 1].map(f => { const v = y0 + (y1 - y0) * f; return `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P.l - 4}" y="${Y(v) + 3}" text-anchor="end" style="fill:var(--muted);font-size:17px">${o.fy ? o.fy(v) : PA.num(v, 1)}</text>`; }).join("");
  const xl = [0, 0.5, 1].map(f => { const v = x0 + (x1 - x0) * f; return `<text x="${X(v)}" y="${H - 6}" text-anchor="${f === 0 ? "start" : f === 1 ? "end" : "middle"}" style="fill:var(--muted);font-size:17px">${o.fx ? o.fx(v) : PA.num(v, 0)}</text>`; }).join("");
  const marks = (o.marks || []).filter(m => m.x >= x0 && m.x <= x1).map(m => `<line x1="${X(m.x)}" x2="${X(m.x)}" y1="${P.t}" y2="${H - P.b}" stroke="${m.c}" stroke-dasharray="4 3"/><text x="${X(m.x) + 3}" y="${P.t + 10}" style="fill:${m.c};font-size:17px">${m.l}</text>`).join("");
  const zl = o.zero ? `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--muted)"/>` : "";
  const body = series.map(s => s.bars ? s.data.map(d => { const bw = Math.max(1.5, (W - P.l - P.r) / s.data.length * 0.7); return `<rect x="${X(d[0]) - bw / 2}" y="${Math.min(Y(0), Y(d[1]))}" width="${bw}" height="${Math.abs(Y(d[1]) - Y(0))}" fill="${d[1] >= 0 ? "#16a34a" : "#dc2626"}" opacity=".8"/>`; }).join("")
    : `<polyline fill="none" stroke="${s.c}" stroke-width="${s.w || 2}" points="${s.data.map(d => X(d[0]) + "," + Y(d[1])).join(" ")}"/>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" style="max-height:${H / 1.5 + 40}px">${grid}${zl}${body}${marks}${xl}</svg>`;
};
function render() {
  const el = $("#odBox"); if (!el) return; const D = M.optdeep?.[O.cur]; if (!D) { el.innerHTML = '<p class="sub">Opsiyon derinlik verisi yükleniyor…</p>'; return; }
  const T = D.term || []; const near = T.find(x => x.dte >= 25) || T[0]; O.exp = O.exp && D.smiles?.[O.exp] ? O.exp : Object.keys(D.smiles || {}).find(k => (T.find(t => t.exp === k)?.dte || 0) >= 6) || Object.keys(D.smiles || {})[0];
  const dg = O.cur === "BTC" ? 0 : 1; const u = v => PA.usd(v, dg); const neg = D.gexTotal < 0; const dv = D.dvol?.length ? D.dvol[D.dvol.length - 1][1] : null;
  const H = M.optdeep?.hist?.[O.cur] || [];
  el.innerHTML = `<div class="flex"><div class="seg seg-sm">${["BTC", "ETH"].map(c => `<button data-odc="${c}" class="${O.cur === c ? "on" : ""}">${c}</button>`).join("")}</div><span class="sub">Deribit · ${PA.ago(M.optdeep.updated)}</span></div>
    <div class="grid g4 mt">
      <div class="stat"><div class="k">DVOL (30 günlük ima oynaklık)</div><div class="v sm">${dv != null ? PA.num(dv, 1) : "—"}</div><div class="d">ATM IV ${near ? PA.num(near.atm, 1) + "% (" + near.exp + ")" : "—"}</div></div>
      <div class="stat"><div class="k">25Δ risk reversal</div><div class="v sm ${PA.cls(near?.rr25)}">${near ? (near.rr25 > 0 ? "+" : "") + PA.num(near.rr25, 1) : "—"}</div><div class="d">${near?.rr25 < 0 ? "put'lar pahalı: aşağı yönlü korunma talebi" : "call'lar pahalı: yükseliş talebi"}</div></div>
      <div class="stat"><div class="k">Put/Call (OI · hacim)</div><div class="v sm">${PA.num(D.pcrOi, 2)} · ${PA.num(D.pcrVol, 2)}</div><div class="d">call OI ${PA.num(D.oiCall, 0)} · put OI ${PA.num(D.oiPut, 0)} ${O.cur}</div></div>
      <div class="stat"><div class="k">Gamma rejimi (GEX)</div><div class="v sm ${neg ? "neg" : "pos"}">${neg ? "Negatif" : "Pozitif"} ${PA.big(Math.abs(D.gexTotal))}</div><div class="d">sıfır gamma ${D.zeroGamma ? u(D.zeroGamma) : "—"} · spot ${u(D.spot)}</div></div></div>
    <p class="mt"><b>Yorum:</b> ${neg ? `Piyasa yapıcılar net <b>kısa gamma</b>: fiyat hareketlerini <b>büyütürler</b> (düşüşte satar, yükselişte alırlar). Oynaklığın yüksek kalması beklenir.` : `Piyasa yapıcılar net <b>uzun gamma</b>: hareketleri <b>sönümlerler</b>, fiyat sıkışma eğiliminde olur.`}
      ${D.zeroGamma ? ` Fiyat ${u(D.zeroGamma)} ${D.spot < D.zeroGamma ? "üstüne çıkarsa" : "altına inerse"} rejim ${neg ? "pozitife" : "negatife"} döner.` : ""} ${near ? `${near.exp} vadesinde max pain ${u(near.maxPain)}.` : ""}</p>
    <h3 class="mt">Gamma pozisyonlanması (kullanım fiyatına göre, %1 hareket başına $)</h3>
    ${svgLine([{ data: D.gex.filter(([k]) => Math.abs(k / D.spot - 1) < 0.3), bars: true }], { zero: true, h: 190, fx: v => u(v), fy: v => PA.big(v), marks: [{ x: D.spot, c: "var(--ink)", l: "spot" }, ...(D.zeroGamma ? [{ x: D.zeroGamma, c: "#a855f7", l: "sıfır γ" }] : [])] })}
    <p class="sub">Yeşil çubuklar call ağırlıklı (fiyatı mıknatıs gibi tutan), kırmızılar put ağırlıklı (düşüşü hızlandırabilen) kullanım fiyatları. Varsayım: yatırımcılar opsiyon alıcısı, piyasa yapıcı satıcı (yaygın kabul).</p>
    <div class="grid g2 mt"><div><h3>Vade yapısı (ATM ima oynaklık)</h3>${svgLine([{ data: T.map(x => [x.dte, x.atm]), c: "#2563eb" }, { data: T.map(x => [x.dte, x.atm + x.rr25]), c: "#16a34a", w: 1.2 }, { data: T.map(x => [x.dte, x.atm - x.rr25]), c: "#dc2626", w: 1.2 }], { h: 180, fx: v => PA.num(v, 0) + " g", fy: v => PA.num(v, 0) + "%" })}
      <p class="sub">Mavi ATM IV; yakın vade uzaktan yüksekse (ters eğri) piyasa kısa vadede stres fiyatlıyor.</p></div>
      <div><div class="flex"><h3 style="margin:0">Volatilite gülümsemesi</h3><select id="odExp" style="width:auto">${Object.keys(D.smiles || {}).map(k => `<option value="${k}" ${k === O.exp ? "selected" : ""}>${k}</option>`).join("")}</select></div>
      ${O.exp ? svgLine([{ data: D.smiles[O.exp], c: "#a855f7" }], { h: 180, fx: v => u(v), fy: v => PA.num(v, 0) + "%", marks: [{ x: D.spot, c: "var(--ink)", l: "spot" }] }) : ""}
      <p class="sub">Sol kanat yüksekse (put'lar pahalı) aşağı yönlü korku; sağ kanat yüksekse yükseliş iştahı.</p></div></div>
    <h3 class="mt">Vadeler: max pain, skew, put/call</h3><div class="scroll"><table class="compact"><tr><th>Vade</th><th class="r">Gün</th><th class="r">ATM IV</th><th class="r">25Δ RR</th><th class="r">25Δ BF</th><th class="r">Put/Call OI</th><th class="r">Max pain</th><th class="r">Uzaklık</th></tr>
      ${T.map(x => `<tr><td>${x.exp}</td><td class="r">${PA.num(x.dte, 0)}</td><td class="r">${PA.num(x.atm, 1)}%</td><td class="r ${PA.cls(x.rr25)}">${x.rr25 > 0 ? "+" : ""}${PA.num(x.rr25, 1)}</td><td class="r">${PA.num(x.bf25, 1)}</td><td class="r">${PA.num(x.pcrOi, 2)}</td><td class="r"><b>${u(x.maxPain)}</b></td><td class="r ${PA.cls(x.maxPain - D.spot)}">${PA.pct((x.maxPain / D.spot - 1) * 100, 1)}</td></tr>`).join("")}</table></div>
    <div class="grid g2 mt"><div><h3>DVOL · son 90 gün</h3><div id="odDvol"></div></div>
      <div><h3>Günlük geçmiş</h3>${H.length > 1 ? `<div id="odHist"></div>` : '<p class="sub">ATM IV, skew, put/call ve GEX her gün kaydediliyor; birkaç gün sonra geçmiş grafiği burada görünür.</p>'}</div></div>
    <h3 class="mt">Büyük ve blok işlemler (son 24 saat)</h3><div class="scroll" style="max-height:360px;overflow:auto"><table class="compact" style="min-width:560px"><tr><th>Saat</th><th>Opsiyon</th><th>Yön</th><th class="r">Adet</th><th class="r">Nominal</th><th class="r">Prim</th><th class="r">IV</th><th></th></tr>
      ${(D.big || []).slice(0, 40).map(t => `<tr><td class="sub">${new Date(t.t).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</td><td class="mono">${esc(t.i)}</td><td class="${t.dir === "buy" ? "pos" : "neg"}">${t.dir === "buy" ? "Alış" : "Satış"} ${/-C$/.test(t.i) ? "call" : "put"}</td><td class="r">${PA.num(t.amt, 1)}</td><td class="r"><b>${PA.big(t.ntl)}</b></td><td class="r">${PA.big(t.prem)}</td><td class="r">${t.iv ? PA.num(t.iv, 1) + "%" : "—"}</td><td>${t.block ? '<span class="pill">blok</span>' : ""}</td></tr>`).join("") || '<tr><td colspan="8" class="sub">Büyük işlem yok</td></tr>'}</table></div>
    <p class="sub">Kaynak: Deribit herkese açık verisi (opsiyon OI'sinin ~%80'i), GitHub'da saatte bir güncellenir. Yön "alış" = işlemi başlatan taraf aldı (taker). Blok: borsa dışında anlaşılıp Deribit'e yazılan kurumsal işlem.</p>`;
  if (D.dvol?.length) PA.lineChart($("#odDvol"), [{ name: "DVOL", data: D.dvol.map(x => [x[0], x[1]]), color: "#2563eb", w: 1.8 }], { fmt: v => PA.num(v, 0), h: 170, endLabels: true });
  if (H.length > 1) PA.lineChart($("#odHist"), [{ name: "ATM IV", data: H.map(x => [x.d, x.atm30]), color: "#2563eb", w: 1.8 }, { name: "25Δ RR", data: H.map(x => [x.d, x.rr25]), color: "#dc2626", w: 1.4 }], { fmt: v => PA.num(v, 0), h: 170, endLabels: true });
}
document.addEventListener("click", e => { const b = e.target.closest("[data-odc]"); if (b) { O.cur = b.dataset.odc; O.exp = null; render(); } });
document.addEventListener("change", e => { if (e.target.id === "odExp") { O.exp = e.target.value; render(); } });
const base = PA.views.opsiyon;
PA.views.opsiyon = () => { base(); if (!M.optdeep) load().then(render); else render(); };
setInterval(() => { if (PA.curTab?.() === "opsiyon" && !document.hidden) load().then(render); }, 10 * 60e3);
})();
