/* Quantico – SPX6900 zincir üstü ve değerleme metrikleri (gökkuşağı eğrisi dahil).
   Veri: data/spx.json → onchain (sunucuda Yahoo Finance günlük geçmişi [Eylül 2023'ten beri], Blockscout tutucu dağılımı, Ethplorer). */
"use strict";
(() => {
const { $, esc, M } = PA;
const BAND = [ // alttan üste: z aralığı, ad, renk
  [-2, -1.5, "Ateş satışı", "#3b5bdb"], [-1.5, -1, "Ucuz: al", "#1c7ed6"], [-1, -0.5, "Birikim", "#0ca678"], [-0.5, 0, "Hâlâ ucuz", "#74b816"],
  [0, 0.5, "Adil değer", "#fab005"], [0.5, 1, "Isınıyor", "#f76707"], [1, 1.5, "Köpük oluşuyor", "#e8590c"], [1.5, 2, "Satış bölgesi", "#e03131"]];
const tr = (v, d = 2) => PA.num(v, d);
const metric = (k, v, d, cls, mean) => `<div class="stat"><div class="k">${k}</div><div class="v sm ${cls || ""}">${v}</div><div class="d">${d || ""}</div><p class="sub" style="margin:6px 0 0">${mean}</p></div>`;

function render() {
  const el = $("#spxOnchain"); const O = M.spx?.onchain; if (!el) return;
  if (!O) { el.innerHTML = '<div class="sub">Zincir üstü metrikler bir sonraki güncellemede gelecek.</div>'; return; }
  const px = PA.spx?.px || M.spx?.market?.price; const R = O.rainbow; const circ = M.spx?.market?.circ || 930987178;
  const d0 = Date.parse(R.d0); const daysNow = (Date.now() - d0) / 864e5;
  const fairNow = 10 ** (R.a + R.b * Math.log10(daysNow)); const z = (Math.log10(px) - Math.log10(fairNow)) / R.sd;
  const band = BAND.find(b => z >= b[0] && z < b[1]) || (z < -2 ? ["", "", "Ateş satışının altında", "#3b5bdb"] : ["", "", "Satış bölgesinin üstünde", "#e03131"]);
  const priceAtZ = (days, zz) => 10 ** (R.a + R.b * Math.log10(days) + zz * R.sd);
  const mayer = px / O.ma200, mvrv = px / O.vwapAll, mvrv365 = px / O.vwap365;
  const nh = M.spx?.holders || {};
  const hl = (M.spx?.holdersLog || []).filter(x => x[1]); const h30 = hl.length > 30 ? ((hl.at(-1)[1] + (hl.at(-1)[2] || 0)) / (hl.at(-31)[1] + (hl.at(-31)[2] || 0)) - 1) * 100 : null;
  const tl = M.spx?.transferLog || []; const tday = tl.length > 1 ? (tl.at(-1)[1] - tl.at(-2)[1]) / Math.max(1, (Date.parse(tl.at(-1)[0]) - Date.parse(tl.at(-2)[0])) / 864e5) : null;
  el.innerHTML = `
  <h3>Gökkuşağı eğrisi (logaritmik büyüme bantları)</h3>
  <div class="flex"><span class="pill" style="background:${band[3]};color:#fff;font-size:14px">${band[2]}</span>
    <span class="sub">eğri değeri ${PA.usd(fairNow, 3)} · fiyat eğrinin ${PA.num(px / fairNow, 2)} katı · z ${z > 0 ? "+" : ""}${PA.num(z, 2)} · R² ${PA.num(R.r2, 2)}</span></div>
  <div id="spxRainbow" class="mt"></div>
  <div class="legend">${BAND.map(b => `<span style="--dot:${b[3]}">${b[2]}</span>`).join("")}</div>
  <div class="scroll mt"><table class="compact"><tr><th>Tarih</th>${BAND.slice().reverse().filter((_, i) => i % 2 === 0).map(b => `<th class="r">${b[2]}</th>`).join("")}<th class="r">Eğri</th></tr>${[90, 180, 365].map(dd => { const D = daysNow + dd;
    return `<tr><td>${PA.fmtDate(new Date(Date.now() + dd * 864e5).toISOString().slice(0, 10))}</td>${BAND.slice().reverse().filter((_, i) => i % 2 === 0).map(b => `<td class="r">${PA.usd(priceAtZ(D, b[0]), 3)}</td>`).join("")}<td class="r"><b>${PA.usd(priceAtZ(D, 0), 3)}</b></td></tr>`; }).join("")}</table></div>
  <p class="sub"><b>Ne anlama gelir:</b> Bitcoin'deki gökkuşağı grafiğinin aynısı: fiyatın logaritması, ilk işlemden bu yana geçen günün logaritmasına göre düz bir çizgiye oturtulur (güç yasası). Renkli bantlar bu çizginin etrafındaki standart sapmalardır. Alt bantlar (mavi/yeşil) tarihsel olarak ucuz, üst bantlar (turuncu/kırmızı) pahalı bölgeleri gösterir. <b>Dikkat:</b> SPX'in yalnızca ${O.days} günlük geçmişi var ve tek bir büyük boğa döngüsü yaşadı; eğri BTC'deki kadar güvenilir değildir (uyum R² ${PA.num(R.r2, 2)}). Eğri, SPX'in erken dönemdeki hızlı büyümesini sürdüreceğini varsayar; memecoinlerde bu varsayım kolayca bozulur.</p>

  <h3 class="mt">Değerleme</h3>
  <div class="grid g3">
    ${metric("Mayer çarpanı", tr(mayer), `fiyat ÷ 200 günlük ortalama (${PA.usd(O.ma200, 3)}) · geçmişin %${PA.num(O.mayerPct, 0)}'inden yüksek`, mayer < 0.8 ? "pos" : mayer > 2 ? "neg" : "",
      "1'in altı: fiyat uzun vadeli ortalamanın altında (düşüş trendi, tarihsel olarak ucuz bölge). 2,4 üstü: aşırı ısınma. Yüzdelik, bugünkü değerin SPX'in kendi geçmişinde nereye düştüğünü gösterir.")}
    ${metric("MVRV yaklaşımı (tüm zaman)", tr(mvrv), `fiyat ÷ tüm zaman hacim ağırlıklı ortalama fiyat (${PA.usd(O.vwapAll, 3)})`, mvrv < 1 ? "pos" : mvrv > 3 ? "neg" : "",
      "Gerçekleşmiş fiyatın yaklaşımı: bugüne kadar el değiştiren tüm SPX'in ortalama maliyeti. 1'in altı, ortalama alıcının zararda olduğu anlamına gelir; BTC'de bu bölge döngü diplerinde görülür. ERC-20'de UTXO verisi olmadığı için gerçek MVRV değil, işlem hacmiyle hesaplanmış yaklaşımdır.")}
    ${metric("MVRV yaklaşımı (1 yıl)", tr(mvrv365), `son 1 yılın hacim ağırlıklı ortalama fiyatı ${PA.usd(O.vwap365, 3)} · 90 gün ${PA.usd(O.vwap90, 3)}`, mvrv365 < 1 ? "pos" : "",
      "Son bir yılda alanların ortalama maliyetine göre konum. 1'in altındaysa son 1 yılın alıcıları ortalamada zararda: satış baskısı genelde bu maliyet seviyesine yaklaşıldığında artar (direnç olur).")}
    ${metric("Kârdaki hacim payı", "%" + tr(O.inProfit, 1), "tüm zaman işlem hacminin bugünkü fiyatın altında el değiştiren kısmı", O.inProfit < 10 ? "pos" : O.inProfit > 90 ? "neg" : "",
      "'Kârdaki arz' göstergesinin yaklaşımı. Çok düşükse neredeyse herkes zararda: satmak isteyen azalır, teslimiyet (kapitülasyon) dönemlerinde görülür. %90 üstü kâr satışı riskini artırır.")}
    ${metric("NVT yaklaşımı", tr(O.nvt, 0), `piyasa değeri ÷ 30 günlük ortalama günlük hacim · geçmişin %${PA.num(O.nvtPct, 0)}'inden yüksek`, O.nvtPct > 80 ? "neg" : O.nvtPct < 20 ? "pos" : "",
      "Ağın 'fiyat/kazanç' oranı gibi: kullanım (işlem hacmi) piyasa değerine göre ne kadar. Yüksekse fiyat kullanımın önüne geçmiş; düşükse hacim güçlü, fiyat ilgiye göre ucuz.")}
    ${metric("Zirveden düşüş", PA.pct(O.dd, 0), `zirve ${PA.usd(O.ath, 2)} (${PA.fmtDate(O.athDate)}) · ${O.daysSinceAth} gün önce`, "neg",
      "Memecoin ayı piyasalarında %85–95 düşüş tipiktir. Bitcoin döngülerinde dip, zirveden yaklaşık 365–410 gün sonra geldi; SPX zirvesinden bu yana bu süreyi geçti.")}
  </div>

  <h3 class="mt">Tutucu ve dağılım</h3>
  <div class="grid g3">
    ${metric("Tutucu sayısı", PA.num((PA.spx?.holders || nh.eth || 0) + (nh.sol || 0), 0), `Ethereum ${PA.num(PA.spx?.holders || nh.eth, 0)} · Solana ${PA.num(nh.sol, 0)}${h30 != null ? ` · 30 gün ${PA.pct(h30, 1)}` : ""}`, "",
      "Sıfırdan fazla SPX tutan adres sayısı. Fiyat düşerken tutucu sayısı artıyorsa küçük yatırımcılar birikiyor demektir (olumlu ayrışma); fiyat yükselirken azalıyorsa dağıtım vardır. Geçmiş her gün birikir.")}
    ${metric("En büyük 10 / 50 cüzdan", `%${tr(O.top10, 1)} / %${tr(O.top50, 1)}`, "borsa, kontrat, köprü ve yakım adresleri hariç arz payı", O.top10 > 25 ? "neg" : "",
      "Arzın birkaç elde toplanma derecesi. Yüksekse birkaç büyük satıcı fiyatı sert düşürebilir; düşükse dağılım sağlıklı. Memecoinlerde ilk 10 cüzdanın %20 altında olması iyi kabul edilir.")}
    ${metric("Borsalardaki arz", "%" + tr(O.cexPct, 1), "etiketli borsa cüzdanları (Ethereum)", O.cexPct > 15 ? "neg" : "",
      "Borsada duran token satılmaya hazırdır. Bu oran zamanla düşüyorsa yatırımcılar tokeni soğuk cüzdana çekiyor (birikim); artıyorsa satış için borsaya gönderiyor.")}
    ${metric("Yakılan arz", "%" + tr(O.burnPct, 1), "0x…dEaD adresindeki SPX", "",
      "Kalıcı olarak dolaşımdan çıkmış token. Yakım arzı azaltır; SPX'te sabit 1 milyar arzın bu kısmı geri dönmez.")}
    ${metric("Köprüdeki arz", "%" + tr(O.bridgePct, 1), "Wormhole köprüsünde kilitli (Solana ve Base'e geçen SPX)", "",
      "Ethereum'da kilitlenip diğer zincirlerde kullanılan SPX. Artıyorsa Solana/Base tarafındaki talep büyüyor demektir.")}
    ${metric("Tutucu başına ortalama", PA.num(O.perHolder, 0) + " SPX", `${PA.big(O.perHolder * px)} · toplam ${PA.num(O.transfers, 0)} transfer${tday ? ` · günde ≈ ${PA.num(tday, 0)}` : ""}`, "",
      "Dolaşımdaki arzın Ethereum tutucularına ortalama dağılımı ve zincir üstü transfer sayısı. Transfer sayısının artması ağ kullanımının ve ilginin arttığını gösterir.")}
  </div>
  <div class="grid mt"><div><div id="spxMayerChart"></div><div class="legend"><span style="--dot:var(--c1)">Fiyat</span><span style="--dot:var(--c3)">200 günlük ortalama</span><span style="--dot:var(--c4)">Ortalama maliyet</span></div><p class="sub">Fiyat, 200 günlük ortalama ve tüm zaman ortalama maliyet. Fiyatın her iki çizginin de altında olması tarihsel olarak birikim bölgesidir.</p></div>
    <div><div id="spxNvtChart"></div><p class="sub">NVT yaklaşımı zaman içinde: tepe noktaları hacmin fiyatı desteklemediği dönemlerdir.</p></div></div>
  <p class="sub">Kaynak: Yahoo Finance günlük fiyat ve hacim (${esc(O.first)}'den beri), Blockscout tutucu dağılımı, Ethplorer transfer sayısı. ${PA.ago(M.spx.asOf)}.</p>`;
  // gökkuşağı çizimi
  const ser = O.series; const xs = ser.map(r => r[0]); const fut = R.fairFuture.map(f => f[0]); const all = [...xs, ...fut];
  const at = (date, zz) => { const D = (Date.parse(date) - d0) / 864e5; return priceAtZ(D, zz); };
  const bands = BAND.map(b => ({ hi: all.map(t => [t, at(t, b[1])]), lo: all.map(t => [t, at(t, b[0])]), color: b[3], op: .35 }));
  const floor = Math.min(...ser.map(r => r[1])) * 0.5;
  bands.forEach(b => { b.hi = b.hi.map(([t, v]) => [t, Math.max(v, floor)]); b.lo = b.lo.map(([t, v]) => [t, Math.max(v, floor)]); });
  PA.lineChart($("#spxRainbow"), [{ data: all.map(t => [t, Math.max(at(t, -2), floor)]), color: "transparent", w: 0 }, { data: all.map(t => [t, at(t, 2)]), color: "transparent", w: 0 },
    { data: ser.map(r => [r[0], r[1]]), color: "var(--ink)", w: 1.6 }, { data: [[new Date().toISOString().slice(0, 10), px]], color: "var(--ink)", dot: true }],
    { log: true, bands, fmt: v => v >= 1 ? "$" + v.toFixed(1) : "$" + v.toPrecision(1), label: "SPX6900 gökkuşağı eğrisi", h: 300 });
  PA.lineChart($("#spxMayerChart"), [{ data: ser.map(r => [r[0], r[1]]), color: "var(--c1)", w: 1.5 }, { data: ser.map(r => [r[0], r[2]]), color: "var(--c3)", w: 1.5, dash: true }, { data: ser.slice(30).map(r => [r[0], r[3]]), color: "var(--c4)", w: 1.5 }],
    { log: true, fmt: v => v >= 1 ? "$" + v.toFixed(1) : "$" + v.toPrecision(1), label: "Fiyat, 200 günlük ortalama, ortalama maliyet", h: 220 });
  PA.lineChart($("#spxNvtChart"), [{ data: ser.slice(30).map(r => [r[0], r[4]]), color: "var(--c2)", w: 1.5 }], { log: true, fmt: v => PA.num(v, 0), label: "NVT yaklaşımı", h: 220 });
}
const base = PA.views.spx;
PA.views.spx = () => { base(); try { render(); } catch (e) { console.error(e); } };
PA.renderSpxOnchain = render;
})();
