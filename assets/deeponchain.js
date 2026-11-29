/* Quantico – BTC zincir üstü döngü göstergeleri (data/deep_onchain.json; BGeometrics, GitHub'da günde ~2 kez)
   Her gösterge için bölge, 4 yıllık yüzdelik, 30 günlük değişim, açıklama ve birleşik döngü skoru; seçilen göstergenin 4 yıllık grafiği eşik çizgileriyle. */
"use strict";
(() => {
const { $, esc, M } = PA;
const Z = PA.dz = PA.dz || { sel: "mvrvz" };
const cl = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
const DEF = {
  mvrvz: { n: "MVRV Z-skoru", f: v => PA.num(v, 2), zone: v => v < 0 ? ["Dip bölgesi", "good"] : v < 2 ? ["Adil / ucuz", "good"] : v < 5 ? ["Isınıyor", "warn"] : v < 7 ? ["Aşırı değerli", "bad"] : ["Tepe bölgesi", "bad"], sc: v => cl((v - 2) / 3), th: [[0, "#16a34a"], [7, "#dc2626"]],
    ex: "Piyasa değeri ile gerçekleşmiş değer arasındaki farkın standart sapma cinsinden ölçüsü. 0'ın altı tarihsel döngü dipleri, 7 üstü tepeler." },
  nupl: { n: "NUPL (net gerçekleşmemiş kâr/zarar)", f: v => PA.num(v, 3), zone: v => v < 0 ? ["Kapitülasyon", "good"] : v < 0.25 ? ["Umut / korku", "good"] : v < 0.5 ? ["İyimserlik / endişe", "warn"] : v < 0.75 ? ["İnanç / inkâr", "bad"] : ["Öfori", "bad"], sc: v => cl((v - 0.4) / 0.35), th: [[0, "#16a34a"], [0.75, "#dc2626"]],
    ex: "Tüm coin'lerin kâğıt üzerindeki kâr/zararının piyasa değerine oranı. Negatif = piyasa toplamda zararda (dip), 0,75 üstü = öfori (tepe)." },
  sopr: { n: "SOPR", f: v => PA.num(v, 4), zone: v => v < 1 ? ["Zararla satış", "good"] : v < 1.05 ? ["Hafif kârla satış", ""] : ["Kâr realizasyonu", "warn"], sc: v => cl((v - 1) / 0.05), th: [[1, "#64748b"]],
    ex: "Harcanan coin'lerin satış/alış fiyat oranı. 1'in altı yatırımcılar zararla satıyor (teslimiyet); boğa piyasasında 1'e geri çekilmeler alım fırsatı oldu." },
  sthSopr: { n: "Kısa vadeli SOPR", f: v => PA.num(v, 4), zone: v => v < 0.98 ? ["Kısa vadeliler zararda satıyor", "good"] : v < 1.02 ? ["Başa baş", ""] : ["Kısa vadeli kâr alımı", "warn"], sc: v => cl((v - 1) / 0.04), th: [[1, "#64748b"]],
    ex: "155 günden yeni alanların SOPR'u. 1'in altında kısa vadeliler panikle satıyor; tarihsel olarak yerel dipler." },
  lthSopr: { n: "Uzun vadeli SOPR", f: v => PA.num(v, 4), zone: v => v < 1 ? ["Uzun vadeliler zararda satıyor", "good"] : v < 3 ? ["Normal", ""] : ["Dağıtım (tepe davranışı)", "bad"], sc: v => cl((v - 2) / 3), th: [[1, "#16a34a"]],
    ex: "Uzun vadeli yatırımcıların SOPR'u. 1'in altına inmesi nadirdir ve ayı piyasası diplerinde görülür; çok yüksek değerler tepe dağıtımını gösterir." },
  puell: { n: "Puell çarpanı", f: v => PA.num(v, 3), zone: v => v < 0.5 ? ["Madenci teslimiyeti (dip)", "good"] : v < 1 ? ["Düşük", "good"] : v < 2 ? ["Normal", ""] : v < 4 ? ["Yüksek", "warn"] : ["Tepe", "bad"], sc: v => cl((v - 1.5) / 2), th: [[0.5, "#16a34a"], [4, "#dc2626"]],
    ex: "Günlük madenci gelirinin 365 günlük ortalamasına oranı. 0,5 altı madenci teslimiyeti (dip), 4 üstü tepe." },
  rr: { n: "Reserve Risk", f: v => v.toExponential(2), zone: v => v < 0.0016 ? ["Alım bölgesi (yüksek güven, düşük fiyat)", "good"] : v < 0.008 ? ["Nötr", ""] : ["Riskli (tepe)", "bad"], sc: v => cl((Math.log10(v) - Math.log10(0.004)) / 0.7), th: [[0.0016, "#16a34a"], [0.02, "#dc2626"]], log: true,
    ex: "Fiyatın uzun vadeli yatırımcı güvenine (HODL bankası) oranı. Düşükken güven yüksek fiyat ucuz: tarihsel olarak en iyi alım bölgesi." },
  rhodl: { n: "RHODL oranı", f: v => PA.num(v, 0), zone: (v, p) => p < 20 ? ["Düşük (dip)", "good"] : p > 90 ? ["Yüksek (tepe)", "bad"] : ["Orta", ""], sc: (v, p) => cl((p - 50) / 50), log: true,
    ex: "1 haftalık ve 1-2 yıllık coin'lerin gerçekleşmiş değer oranı. Yeni para akını arttıkça yükselir; tepelerde aşırı yükselir." },
  spPct: { n: "Kârdaki arz %", f: v => "%" + PA.num(v, 1), zone: v => v < 50 ? ["Arzın çoğu zararda (dip bölgesi)", "good"] : v < 75 ? ["Orta", ""] : v < 95 ? ["Çoğunluk kârda", "warn"] : ["Öfori", "bad"], sc: v => cl((v - 75) / 20), th: [[50, "#16a34a"], [95, "#dc2626"]],
    ex: "Son hareket fiyatı bugünkü fiyatın altında olan (kârdaki) arz yüzdesi. %50 altı tarihsel ayı dipleri." },
  cdd: { n: "Coin-gün yakımı (CDD)", f: v => PA.big(v).replace("$", ""), zone: (v, p) => p > 85 ? ["Eski coin'ler hareket ediyor (dağıtım)", "bad"] : p < 30 ? ["Sakin (biriktirme)", "good"] : ["Normal", ""], sc: (v, p) => cl((p - 50) / 50), log: true,
    ex: "Harcanan coin'lerin bekleme süresi ağırlıklı hacmi. Yüksek değer uzun süre bekleyen coin'lerin satıldığını (tepe davranışı) gösterir." },
  live: { n: "Liveliness", f: v => PA.num(v, 4), zone: (v, p, ch) => ch > 0 ? ["Artıyor: uzun vadeliler harcıyor", "warn"] : ["Azalıyor: HODL davranışı", "good"], sc: (v, p, ch) => cl(ch * 200),
    ex: "Yakılan coin-günlerin biriken toplama oranı. Artış uzun vadeli yatırımcıların sattığını, düşüş biriktirdiğini gösterir." },
  nvts: { n: "NVT sinyali", f: v => PA.num(v, 1), zone: (v, p) => p > 85 ? ["Ağ kullanımına göre pahalı", "bad"] : p < 25 ? ["Ucuz", "good"] : ["Normal", ""], sc: (v, p) => cl((p - 50) / 50),
    ex: "Piyasa değerinin zincir üstü işlem hacmine (90 günlük ortalama) oranı. Yüksek = değer kullanımın önünde (balon riski)." },
};
async function load() { try { M.deepOc = await PA.getJSON("data/deep_onchain.json?t=" + Math.floor(Date.now() / 36e5)); } catch { } }
function render() {
  const el = $("#doBox"); if (!el) return; const D = M.deepOc; if (!D?.last) { el.innerHTML = '<p class="sub">Döngü göstergeleri yükleniyor…</p>'; return; }
  const rows = Object.entries(DEF).filter(([k]) => D.last[k]).map(([k, d]) => { const L = D.last[k]; const z = d.zone(L.v, L.pct4y, L.ch30 || 0); const s = d.sc(L.v, L.pct4y, L.ch30 || 0); return { k, d, L, z, s }; });
  const score = rows.reduce((a, r) => a + r.s, 0) / rows.length; const hr = D.last.hr;
  const lbl = score < -0.5 ? ["Dip / güçlü alım bölgesi", "good"] : score < -0.15 ? ["Birikim bölgesi", "good"] : score < 0.25 ? ["Döngü ortası / nötr", ""] : score < 0.6 ? ["Isınma / dikkat", "warn"] : ["Tepe bölgesi", "bad"];
  const pos = (score + 1) / 2 * 100;
  el.innerHTML = `<div class="grid g4">
      <div class="stat"><div class="k">Birleşik döngü skoru</div><div class="v sm"><span class="pill ${lbl[1]}">${lbl[0]}</span></div><div class="d">${PA.num(score, 2)} (−1 dip · +1 tepe)</div></div>
      <div class="stat"><div class="k">Hash ribbons</div><div class="v sm ${hr?.v === "Up" ? "pos" : "neg"}">${hr?.v === "Up" ? "Yukarı" : "Aşağı (madenci teslimiyeti)"}</div><div class="d">30G/60G hash ortalaması</div></div>
      <div class="stat"><div class="k">Göstergeler</div><div class="v sm">${rows.filter(r => r.z[1] === "good").length} dip · ${rows.filter(r => r.z[1] === "bad").length} tepe</div><div class="d">${rows.length} göstergeden</div></div>
      <div class="stat"><div class="k">Son veri</div><div class="v sm">${PA.fmtDate(D.last.mvrvz?.d)}</div><div class="d">bazıları 7 gün gecikmeli (ücretsiz plan)</div></div></div>
    <div class="mt" style="position:relative;height:14px;border-radius:7px;background:linear-gradient(90deg,#16a34a,#84cc16,#eab308,#f97316,#dc2626)"><span style="position:absolute;left:calc(${pos}% - 6px);top:-3px;width:12px;height:20px;border-radius:4px;background:var(--ink);border:2px solid var(--bg)"></span></div>
    <div class="flex sub" style="margin-top:2px"><span>dip</span><span>nötr</span><span>tepe</span></div>
    <div class="mt">${rows.map(r => `<div style="padding:8px 0;border-bottom:1px solid var(--line)">
        <div class="flex" style="gap:8px"><a href="#" data-dosel="${r.k}"><b>${esc(r.d.n)}</b></a><span><b class="mono">${r.d.f(r.L.v)}</b> <span class="sub ${PA.cls(r.L.ch30)}">${r.L.ch30 != null ? (r.L.ch30 > 0 ? "▲" : "▼") + " 30g" : ""}</span></span></div>
        <div class="flex" style="gap:8px;margin-top:3px"><span class="pill ${r.z[1]}">${r.z[0]}</span><span class="sub">4 yılda yüzdelik ${r.L.pct4y != null ? "%" + PA.num(r.L.pct4y, 0) : "—"}</span></div>
        <div style="height:6px;border-radius:3px;background:linear-gradient(90deg,#16a34a,#eab308,#dc2626);position:relative;margin:6px 0 4px;opacity:.8"><span style="position:absolute;left:${(r.s + 1) / 2 * 100}%;top:-3px;width:8px;height:12px;margin-left:-4px;border-radius:2px;background:var(--ink);border:1px solid var(--bg)"></span></div>
        <div class="sub">${esc(r.d.ex)}</div></div>`).join("")}</div>
    <div class="flex mt" style="flex-wrap:wrap;gap:6px"><b>${esc(DEF[Z.sel]?.n || "")} · 4 yıl</b><select id="doSel" style="width:auto">${rows.map(r => `<option value="${r.k}" ${r.k === Z.sel ? "selected" : ""}>${esc(r.d.n)}</option>`).join("")}</select></div>
    <div id="doChart" class="mt"></div>
    <p class="sub">Kaynak: BGeometrics (Glassnode/CryptoQuant ile aynı tanımlar, ücretsiz plan; bazı göstergeler 7 gün gecikmeli). Birleşik skor her göstergenin tarihsel dip/tepe eşiklerine göre konumunun ortalamasıdır; tek başına al-sat sinyali değildir. Göstergeye dokununca grafiği açılır.</p>`;
  const s = D.series?.[Z.sel]; const d = DEF[Z.sel];
  if (s?.length && $("#doChart")) { const x0 = s[0][0], x1 = s[s.length - 1][0];
    PA.lineChart($("#doChart"), [{ name: d.n.split(" (")[0], data: s, color: "#2563eb", w: 1.6 }, ...(d.th || []).map(([v, c]) => ({ name: d.f(v), data: [[x0, v], [x1, v]], color: c, w: 1, dash: true }))], { h: 220, log: !!d.log && s.every(x => x[1] > 0), fmt: v => d.f(v), endLabels: true }); }
}
document.addEventListener("click", e => { const a = e.target.closest("[data-dosel]"); if (a) { e.preventDefault(); Z.sel = a.dataset.dosel; render(); $("#doChart")?.scrollIntoView({ behavior: "smooth", block: "center" }); } });
document.addEventListener("change", e => { if (e.target.id === "doSel") { Z.sel = e.target.value; render(); } });
const base = PA.views.zincir;
PA.views.zincir = () => { base(); if (!M.deepOc) load().then(render); else render(); };
})();
