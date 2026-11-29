/* Quantico – türev piyasası derinliği (data/deep_derivs.json; Coinalyze, tüm borsalar, GitHub'da saatte bir)
   Birleşik açık pozisyon ve borsa kırılımı, OI ağırlıklı fonlama, gerçek likidasyon geçmişi, long/short oranı, CVD (alış-satış hacim farkı). */
"use strict";
(() => {
const { $, esc, M } = PA;
const V = PA.dd = PA.dd || { coin: "BTC" };
async function load() { try { M.deepDv = await PA.getJSON("data/deep_derivs.json?t=" + Math.floor(Date.now() / 6e5)); } catch { } }
const exCol = n => PA.exColor ? PA.exColor(n) : "#94a3b8";
function bars(rows, h = 160) { // [t, long, short] → çift yönlü çubuk (long kırmızı yukarı, short yeşil aşağı)
  if (!rows?.length) return ""; const W = 600, H = h * 1.5, P = { l: 70, r: 8, t: 10, b: 26 }; const mx = Math.max(...rows.map(r => Math.max(r[1], r[2])), 1);
  const bw = (W - P.l - P.r) / rows.length; const mid = P.t + (H - P.t - P.b) / 2; const sc = (H - P.t - P.b) / 2 / mx;
  const f = t => new Date(t * 1000).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-height:${h + 30}px"><line x1="${P.l}" x2="${W - P.r}" y1="${mid}" y2="${mid}" stroke="var(--line)"/>
    <text x="${P.l - 6}" y="${P.t + 14}" text-anchor="end" style="fill:var(--muted);font-size:17px">${PA.big(mx)}</text><text x="${P.l - 6}" y="${H - P.b}" text-anchor="end" style="fill:var(--muted);font-size:17px">${PA.big(mx)}</text>
    ${rows.map((r, i) => `<rect x="${P.l + i * bw}" y="${mid - r[1] * sc}" width="${Math.max(1, bw - 1)}" height="${r[1] * sc}" fill="#dc2626"><title>${f(r[0])} long ${PA.big(r[1])}</title></rect><rect x="${P.l + i * bw}" y="${mid}" width="${Math.max(1, bw - 1)}" height="${r[2] * sc}" fill="#16a34a"><title>short ${PA.big(r[2])}</title></rect>`).join("")}
    <text x="${P.l}" y="${H - 6}" style="fill:var(--muted);font-size:17px">${f(rows[0][0])}</text><text x="${W - P.r}" y="${H - 6}" text-anchor="end" style="fill:var(--muted);font-size:17px">${f(rows[rows.length - 1][0])}</text></svg>`;
}
function render() {
  const el = $("#ddBox"); if (!el) return; const D = M.deepDv?.coins; if (!D) { el.innerHTML = '<p class="sub">Türev verisi yükleniyor… (Coinalyze anahtarı GitHub\'a eklenince saatte bir güncellenir)</p>'; return; }
  const c = D[V.coin] || D[Object.keys(D)[0]]; if (!c) return;
  const liq24 = (c.liqH || []).filter(r => r[0] >= Date.now() / 1000 - 86400).reduce((a, r) => [a[0] + r[1], a[1] + r[2]], [0, 0]);
  const lsr = c.lsr?.length ? c.lsr[c.lsr.length - 1][1] : null; const cvd24 = c.cvd?.length > 24 ? c.cvd[c.cvd.length - 1][1] - c.cvd[c.cvd.length - 25][1] : null;
 const mxEx = Math.max(...c.oiByEx.map(x => x[1]), 1);
  const oiTrend = c.oiCh24 > 2 && cvd24 > 0 ? "OI artıyor + alış baskın: yeni long'lar giriyor (trend teyidi)" : c.oiCh24 > 2 && cvd24 < 0 ? "OI artıyor + satış baskın: yeni short'lar açılıyor" : c.oiCh24 < -2 ? "OI düşüyor: pozisyonlar kapanıyor (kaldıraç temizliği)" : "OI yatay";
  el.innerHTML = `<div class="flex" style="flex-wrap:wrap;gap:6px"><div class="seg seg-sm">${Object.keys(D).map(k => `<button data-ddc="${k}" class="${V.coin === k ? "on" : ""}">${k}</button>`).join("")}</div><span class="sub">Coinalyze · ${c.markets} perpetual piyasa · ${PA.ago(M.deepDv.updated)}</span></div>
    <div class="grid g4 mt">
      <div class="stat"><div class="k">Toplam açık pozisyon</div><div class="v sm">${PA.big(c.oi)}</div><div class="d">24s <span class="${PA.cls(c.oiCh24)}">${PA.pct(c.oiCh24, 1)}</span> · 7g <span class="${PA.cls(c.oiCh7d)}">${PA.pct(c.oiCh7d, 1)}</span></div></div>
      <div class="stat"><div class="k">Fonlama (büyük borsalar, OI ağırlıklı)</div><div class="v sm ${PA.cls(c.fund)}">%${PA.num(c.fund, 4)}</div><div class="d">${c.fund > 0 ? "long'lar short'lara ödüyor" : "short'lar long'lara ödüyor"}</div></div>
      <div class="stat"><div class="k">24s likidasyon</div><div class="v sm">${PA.big(liq24[0] + liq24[1])}</div><div class="d"><span class="neg">long ${PA.big(liq24[0])}</span> · <span class="pos">short ${PA.big(liq24[1])}</span></div></div>
      <div class="stat"><div class="k">Long/short hesap oranı</div><div class="v sm">${lsr != null ? "%" + PA.num(lsr, 1) + " long" : "—"}</div><div class="d">CVD 24s <span class="${PA.cls(cvd24)}">${cvd24 != null ? PA.big(cvd24) : "—"}</span></div></div></div>
    <p class="mt"><b>Yorum:</b> ${oiTrend}. ${c.fund > 0.02 ? "Fonlama yüksek pozitif: kalabalık long, ani düşüşte long tasfiyesi riski." : c.fund < -0.005 ? "Fonlama negatif: kalabalık short, yükselişte short squeeze riski." : "Fonlama nötr."} ${lsr != null && lsr > 65 ? "Hesapların çoğu long: perakende iyimser (kontrarian açıdan dikkat)." : lsr != null && lsr < 40 ? "Hesapların çoğu short: perakende kötümser." : ""}</p>
    <div class="grid g2 mt"><div><h3>Açık pozisyon · 7 gün (saatlik)</h3><div id="ddOi"></div></div><div><h3>CVD · 7 gün (alış − satış, kümülatif)</h3><div id="ddCvd"></div></div></div>
    <h3 class="mt">Likidasyonlar · 90 gün (günlük; kırmızı long, yeşil short)</h3>${bars(c.liqD)}
    <div class="grid g2 mt"><div><h3>Borsalara göre açık pozisyon</h3>${c.oiByEx.map(([n, v]) => `<div style="display:flex;align-items:center;gap:6px;font-size:12px;margin:3px 0"><span style="width:92px">${PA.exDot ? PA.exDot(n) : ""}${esc(n)}</span><span style="height:9px;width:${v / mxEx * 100}%;background:${exCol(n)};border-radius:2px"></span><span class="sub">${PA.big(v)} · %${PA.num(v / c.oi * 100, 0)}</span></div>`).join("")}</div>
      <div><h3>Piyasa bazında fonlama (borsanın kendi periyodu: çoğunda 8 saat, Hyperliquid 1 saat)</h3><table class="compact">${c.fundTop.map(([n, f, o]) => `<tr><td class="sub">${esc(n)}</td><td class="r ${PA.cls(f)}">%${PA.num(f, 4)}</td><td class="r sub">${PA.big(o)}</td></tr>`).join("")}</table></div></div>
    ${c.lsr?.length > 1 ? `<h3 class="mt">Long hesap yüzdesi · 7 gün</h3><div id="ddLsr"></div>` : ""}
    <p class="sub">Kaynak: Coinalyze (Binance, Bybit, OKX, Hyperliquid, Deribit, Bitget, Gate, dYdX ve diğerlerinin tüm perpetual piyasaları). CVD: işlemi başlatanın alıcı olduğu hacim eksi satıcı olduğu hacim; fiyat yükselirken CVD düşüyorsa yükseliş zayıf (spot/pasif alış), birlikte yükseliyorsa güçlü. Likidasyonlar borsaların bildirdiği gerçek tasfiyelerdir.</p>`;
  const ms = x => x.map(r => [r[0] * 1000, r[1]]);
  const kf = v => { const a = Math.abs(v); return (v < 0 ? "-" : "") + (a >= 1e9 ? PA.num(a / 1e9, 1) + "Mr" : a >= 1e6 ? PA.num(a / 1e6, 0) + "Mn" : PA.num(a / 1e3, 0) + "B"); };
  if (c.oiH?.length) PA.lineChart($("#ddOi"), [{ name: "OI", data: ms(c.oiH), color: "#2563eb", w: 1.8 }], { fmt: kf, h: 170, endLabels: true });
  if (c.cvd?.length) PA.lineChart($("#ddCvd"), [{ name: "CVD", data: ms(c.cvd), color: "#a855f7", w: 1.8 }], { fmt: kf, h: 170, endLabels: true });
  if (c.lsr?.length > 1) PA.lineChart($("#ddLsr"), [{ name: "Long %", data: ms(c.lsr), color: "#16a34a", w: 1.6 }], { fmt: v => PA.num(v, 0) + "%", h: 150, endLabels: true });
}
document.addEventListener("click", e => { const b = e.target.closest("[data-ddc]"); if (b) { V.coin = b.dataset.ddc; render(); } });
const base = PA.views.likid;
PA.views.likid = () => { base(); if (!M.deepDv) load().then(render); else render(); };
setInterval(() => { if (PA.curTab?.() === "likid" && !document.hidden) load().then(render); }, 10 * 60e3);
})();
