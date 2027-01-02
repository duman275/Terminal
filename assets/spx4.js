/* Quantico – SPX6900 arz sıkışması (supply squeeze)
   İllikit arz (yakım + Murad + uzun süredir satmayan büyük cüzdanlar), likit arz (borsa + DEX havuzları),
   borsa bakiyesi eğilimi, fiyatı itmenin maliyeti (DEX havuz derinliği + Hyperliquid emir defteri),
   perp konumlanması (fonlama, OI) ve bunlardan bir sıkışma skoru. */
"use strict";
(() => {
const { $, esc, M } = PA;
const SUPPLY = 1e9;
const box = (k, v, d, cls, mean) => `<div class="stat"><div class="k">${k}</div><div class="v sm ${cls || ""}">${v}</div><div class="d">${d || ""}</div><p class="sub" style="margin:6px 0 0">${mean}</p></div>`;
const pc = (x, d = 1) => x == null || isNaN(x) ? "—" : "%" + PA.num(x, d);

function render() {
  const el = $("#spxSqueeze"); const D = M.spx; if (!el) return;
  if (!D?.diamond) { el.innerHTML = '<div class="sub">Veri bir sonraki güncellemede gelecek.</div>'; return; }
  const X = PA.spx || {}; const px = X.px || D.market?.price; const O = D.onchain || {};
  const now = Date.now() / 1000;
  // illikit arz
  const burn = (O.burnPct || 0) / 100 * SUPPLY; const murad = D.murad?.total || 0;
  const dia = (D.diamond.rows || []).filter(r => (!r.lastOut || now - r.lastOut > 180 * 86400) && !(D.murad?.wallets || []).some(w => w.address === r.addr)).reduce((s, r) => s + r.amt, 0);
  const illiq = burn + murad + dia;
  // likit arz
  const cex = D.exchanges?.total || 0; const dexUsd = X.flow?.liq || null; const dexSpx = dexUsd ? dexUsd / 2 / px : null;
  const liquid = cex + (dexSpx || 0);
  // borsa eğilimi
  const xl = D.exchangeLog || []; const chg = days => { if (xl.length < 2) return null; const t = Date.now() - days * 864e5; const old = xl.find(r => Date.parse(r[0]) >= t) || xl[0]; return old === xl.at(-1) ? null : xl.at(-1)[1] - old[1]; };
  const c7 = chg(7), c30 = chg(30);
  // fiyatı itmenin maliyeti: sabit çarpım havuzlarında fiyatı (1+p) katına çıkarmak için gereken alım ≈ L/2 × (√(1+p) − 1)
  const pushCost = p => dexUsd ? dexUsd / 2 * (Math.sqrt(1 + p) - 1) : null;
  const book = PA.spxA?.wide; const askDepth = p => book ? book.a.filter(([q]) => q <= px * (1 + p)).reduce((s, [q, z]) => s + q * z, 0) : 0;
  const vol30 = O.vol30 || null;
  const costs = [0.1, 0.25, 0.5, 1].map(p => ({ p, dex: pushCost(p), hl: askDepth(p) }));
  // perp konumlanması
  const hl = PA.live?.hl?.SPX; const fund = hl ? hl.funding * 24 * 365 * 100 : null; const oi = hl?.oi || null;
  // skor
  const sc = [];
  sc.push(["İllikit arz", illiq / SUPPLY > 0.25 ? 1 : 0, `${pc(illiq / SUPPLY * 100)} (yakım ${pc(burn / SUPPLY * 100)}, Murad ${pc(murad / SUPPLY * 100)}, satmayan büyükler ${pc(dia / SUPPLY * 100)})`]);
  sc.push(["Likit arz (borsa + DEX)", liquid / SUPPLY < 0.15 ? 1 : liquid / SUPPLY > 0.25 ? -1 : 0, pc(liquid / SUPPLY * 100)]);
  if (c30 != null || c7 != null) { const c = c30 ?? c7; sc.push(["Borsa bakiyesi eğilimi", c < -2e6 ? 1 : c > 2e6 ? -1 : 0, `${c30 != null ? "30g" : "7g"} ${c > 0 ? "+" : ""}${PA.num(c / 1e6, 1)} Mn SPX`]); }
  if (fund != null) sc.push(["Perp fonlaması", fund < -5 ? 1 : fund > 30 ? -1 : 0, `yıllık %${PA.num(fund, 1)} ${fund < 0 ? "(short'lar ödüyor: short sıkışması yakıtı)" : "(long'lar ödüyor)"}`]);
  if (oi && dexUsd) sc.push(["Kaldıraç / likidite", oi / dexUsd > 0.3 ? 1 : 0, `OI ${PA.big(oi)} = DEX likiditesinin ${PA.num(oi / dexUsd * 100, 0)}%'i`]);
  if (costs[2].dex && vol30) sc.push(["+%50 için gereken alım", costs[2].dex < vol30 * 0.3 ? 1 : 0, `${PA.big(costs[2].dex)} = günlük hacmin ${PA.num(costs[2].dex / vol30 * 100, 0)}%'i`]);
  const score = sc.reduce((s, x) => s + x[1], 0); const lvl = score >= 4 ? ["Yüksek", "good"] : score >= 2 ? ["Orta", "warn"] : ["Düşük", ""];
  el.innerHTML = `<div class="flex"><span class="pill ${lvl[1]}" style="font-size:14px">Arz sıkışması: ${lvl[0]} (${score}/${sc.length})</span><span class="sub">${PA.ago(D.asOf)} · DEX ve perp canlı</span></div>
  <div class="grid g3 mt">
    ${box("İllikit arz", pc(illiq / SUPPLY * 100), `${PA.num(illiq / 1e6, 0)} Mn SPX · yakım + Murad + 180 gündür satmayan büyük cüzdanlar`, illiq / SUPPLY > 0.25 ? "pos" : "",
      "Piyasaya gelmesi beklenmeyen arz. Bu oran yükseldikçe alım talebi daha küçük bir likit arzla karşılaşır; talep gelince fiyat hızlı tepki verir. Bitcoin'deki 'illikit arz' göstergesinin SPX için yaklaşımıdır.")}
    ${box("Likit arz", pc(liquid / SUPPLY * 100), `borsalar ${PA.num(cex / 1e6, 0)} Mn${dexSpx ? ` + DEX havuzları ${PA.num(dexSpx / 1e6, 1)} Mn` : ""} SPX`, liquid / SUPPLY < 0.15 ? "pos" : "",
      "Hemen satın alınabilecek arz: borsalardaki ve DEX havuzlarındaki SPX. Ne kadar azsa arz sıkışması o kadar kolay oluşur.")}
    ${box("Borsa bakiyesi eğilimi", c30 != null ? `${c30 > 0 ? "+" : ""}${PA.num(c30 / 1e6, 1)} Mn` : c7 != null ? `${c7 > 0 ? "+" : ""}${PA.num(c7 / 1e6, 1)} Mn` : "birikiyor", c30 != null ? "son 30 gün" : c7 != null ? "son 7 gün" : "geçmiş her gün bir nokta ekleniyor", (c30 ?? c7) < 0 ? "pos" : (c30 ?? c7) > 0 ? "neg" : "",
      "Borsalardaki SPX azalıyorsa yatırımcılar tokeni çekip saklıyor; satışa hazır arz küçülür (sıkışma lehine). Artıyorsa satış için borsaya gönderiliyor.")}
    ${box("Perp fonlaması", fund == null ? "—" : `%${PA.num(fund, 1)}`, oi ? `Hyperliquid açık pozisyon ${PA.big(oi)}` : "veri bekleniyor", fund < 0 ? "pos" : fund > 30 ? "neg" : "",
      "Negatif fonlama: short'lar long'lara ödüyor, yani piyasa düşüşe oynuyor. Fiyat yükselirse short'lar kapatmak için almak zorunda kalır (short sıkışması). Çok yüksek pozitif fonlama ise long kalabalığının tasfiye riskini gösterir.")}
    ${box("Kaldıraç / likidite", oi && dexUsd ? PA.num(oi / dexUsd, 2) + "x" : "—", `perp OI ÷ DEX likiditesi ${dexUsd ? "(" + PA.big(dexUsd) + ")" : ""}`, "",
      "Perp pozisyonları spot likiditeye göre büyükse, zorunlu kapanışlar (tasfiye) spot fiyatı sert hareket ettirebilir; bu her iki yönde de sıkışmayı hızlandırır.")}
    ${box("Tutucu başına likit arz", D.holders?.total ? PA.num(liquid / D.holders.total, 0) + " SPX" : "—", "likit arz ÷ toplam tutucu", "",
      "Her tutucu ortalama bu kadar ek SPX alabilse likit arz tükenirdi. Küçükse yeni alıcı dalgası arzı hızla eritir.")}
  </div>
  <h3 class="mt">Fiyatı yukarı itmenin maliyeti</h3>
  <div class="scroll"><table><tr><th>Hedef artış</th><th class="r">Fiyat</th><th class="r">DEX'te gereken alım</th><th class="r">Günlük hacme oranı</th><th class="r">Hyperliquid satış emirleri</th></tr>${costs.map(c => `<tr><td>+%${c.p * 100}</td><td class="r">${PA.usd(px * (1 + c.p), 4)}</td>
    <td class="r"><b>${PA.big(c.dex)}</b></td><td class="r">${c.dex && vol30 ? PA.num(c.dex / vol30 * 100, 0) + "%" : "—"}</td><td class="r">${book ? ((Math.max(...book.a.map(x => x[0])) < px * (1 + c.p) ? "≥ " : "") + PA.big(c.hl)) : "—"}</td></tr>`).join("")}</table></div>
  <p class="sub">DEX maliyeti tüm SPX havuzlarının toplam likiditesiyle (${PA.big(dexUsd)}) sabit çarpım formülünden hesaplanır: likidite/2 × (√(1+artış) − 1). Arbitraj botları fiyatı borsalara da taşıdığı için gerçek maliyet borsa emir defterleri kadar yüksektir; Hyperliquid sütunu o aralıktaki satış emirlerinin toplamıdır; defter yalnızca fiyatın yaklaşık %7 yukarısına kadar görüldüğü için daha büyük artışlarda "≥" alt sınırdır. Günlük hacim: son 30 gün ortalaması ${PA.big(vol30)}.</p>
  <div class="scroll mt"><table>${sc.map(x => `<tr><td>${x[0]}</td><td><span class="pill ${x[1] > 0 ? "good" : x[1] < 0 ? "bad" : ""}">${x[1] > 0 ? "sıkışma lehine" : x[1] < 0 ? "aleyhine" : "nötr"}</span></td><td class="sub">${x[2]}</td></tr>`).join("")}</table></div>
  <p class="sub"><b>Ne anlama gelir:</b> Arz sıkışması, satılmaya hazır token azken talep geldiğinde fiyatın orantısız yükselmesidir. Skor; illikit arzın büyüklüğünü, borsa ve DEX'teki satılabilir arzın azlığını, borsalardan çıkışı, short'ların kalabalık olmasını ve fiyatı itmenin günlük hacme göre ucuzluğunu sayar. Yüksek skor tek başına yükseliş getirmez, talep (hacim artışı, yeni tutucular) gelirse hareketin sert olacağını söyler.</p>`;
}
const base = PA.views.spx;
PA.views.spx = () => { base(); try { render(); } catch (e) { console.error(e); } };
setInterval(() => { if (PA.curTab?.() === "spx" && !document.hidden && !document.activeElement?.closest?.("#spxSqueeze")) try { render(); } catch { } }, 15000);
})();
