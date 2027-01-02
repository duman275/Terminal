/* Quantico – Glassnode, CryptoQuant ve Benjamin Cowen (Into The Cryptoverse) tarzı metrikler (data/pro.json)
   Bu platformların verisi ücretli; aynı tanımlar açık verilerle hesaplanır. Her metriğin altında açıklama var. */
"use strict";
(() => {
const { $, esc, M } = PA;
const n = (v, d = 2) => PA.num(v, d), u = v => PA.usd(v), b = v => PA.big(v), p = (v, d = 1) => v == null ? "—" : PA.pct(v, d);
const pill = z => z ? `<span class="pill ${z[1]}">${z[0]}</span>` : "";
const G = ["Ucuz / olumlu", "good"], B = ["Pahalı / olumsuz", "bad"], N = ["Nötr", ""];
const card = (k, v, d, z, ex) => `<div class="stat"><div class="flex"><div class="k">${k}</div>${pill(z)}</div><div class="v sm">${v}</div><div class="d">${d}</div><p class="sub" style="margin:6px 0 0">${ex}</p></div>`;
const nuplZone = x => x < 0 ? "Teslimiyet" : x < 0.25 ? "Umut / korku" : x < 0.5 ? "İyimserlik / kaygı" : x < 0.75 ? "İnanç / inkâr" : "Coşku / açgözlülük";

PA.renderPro = () => {
  const el = $("#proBox"); const P = M.pro; if (!el) return;
  if (!P?.btc) { el.innerHTML = '<div class="sub">Bu metrikler bir sonraki günlük güncellemede gelecek.</div>'; return; }
  const Bt = P.btc, g = Bt.glassnode, c = Bt.cowen, q = P.cq || {}, E = P.eth || {};
  const px = PA.live?.px?.BTC?.p || Bt.price;
  el.innerHTML = `
  <h3>Glassnode tarzı</h3>
  <div class="grid g3">
    ${card("NUPL (net gerçekleşmemiş kâr/zarar)", n(g.nupl), `${nuplZone(g.nupl)} · geçmişin %${n(g.nuplPct, 0)}'inden yüksek`, g.nupl < 0.25 ? G : g.nupl > 0.7 ? B : N,
      "Tüm BTC'lerin kâğıt üzerindeki kâr ya da zararının piyasa değerine oranı (1 − 1/MVRV). 0'ın altı 'teslimiyet' (çoğunluk zararda, tarihsel dip), 0,75 üstü 'coşku' (tarihsel tepe). Glassnode'un en çok izlenen döngü göstergelerinden.")}
    ${card("MVRV Z-skoru", n(g.mvrvZ), `MVRV ${n(g.mvrv)} · geçmişin %${n(g.mvrvZPct, 0)}'inden yüksek`, g.mvrvZ < 0.5 ? G : g.mvrvZ > 6 ? B : N,
      "Piyasa değeri ile gerçekleşmiş değer arasındaki farkın, piyasa değerinin tarihsel oynaklığına bölümü. 0 civarı ve altı döngü dipleri, 7 üstü döngü tepeleri oldu.")}
    ${card("Gerçekleşmiş fiyat ve bantlar", u(g.realizedPrice), `0,8x ${u(g.bands.r08)} · 2,4x ${u(g.bands.r24)} · 3,5x ${u(g.bands.r35)}`, px < g.realizedPrice ? G : px > g.bands.r24 ? B : N,
      "Ortalama BTC'nin son el değiştirdiği fiyat (zincir üstü maliyet tabanı). Fiyat bunun altına inince piyasa topluca zararda olur; 0,8x dip, 2,4x ve 3,5x tarihsel aşırı ısınma bantlarıdır.")}
    ${card("Gerçekleşmiş değer (30 gün)", p(g.rcChg30), `net sermaye akışı ${b(g.rcFlow30)} · toplam ${b(g.realizedCap)}`, g.rcChg30 > 0 ? G : B,
      "Gerçekleşmiş değer, coin'ler daha yüksek fiyattan el değiştirdikçe büyür: ağa giren gerçek sermayeyi ölçer. Düşüyorsa coin'ler zararına satılıyor, sermaye çıkıyor demektir.")}
    ${card("Thermocap çarpanı", n(g.thermoMult, 1) + "x", `piyasa değeri ÷ madencilere ödenen toplam (${b(g.thermocap)}) · geçmişin %${n(g.thermoPct, 0)}'i`, g.thermoPct < 30 ? G : g.thermoPct > 90 ? B : N,
      "Ağın güvenliğine bugüne kadar harcanan toplam (blok ödülü + ücretler) ile piyasa değerinin oranı. Tarihsel tepelerde çok yüksek, diplerde düşüktür; Cowen'ın kullandığı madenci/thermocap oranlarının temelidir.")}
    ${card("ETH NUPL ve MVRV", n(E.nupl), `MVRV ${n(E.mvrv)} · geçmişin %${n(E.nuplPct, 0)}'i · ${nuplZone(E.nupl ?? 0)}`, E.nupl < 0 ? G : E.nupl > 0.6 ? B : N,
      "Aynı göstergeler ETH için. Eksi NUPL, ETH tutucularının topluca zararda olduğu teslimiyet bölgesini gösterir.")}
  </div>
  <h3 class="mt">CryptoQuant tarzı</h3>
  <div class="grid g3">
    ${card("Coinbase primi", p(q.coinbasePremium, 3), "Coinbase BTC/USD ÷ OKX BTC/USDT − 1", q.coinbasePremium > 0.05 ? G : q.coinbasePremium < -0.05 ? B : N,
      "ABD'li yatırımcıların (Coinbase) Asya/küresel borsalara göre ne kadar fazla ödediği. Pozitif prim ABD kurumsal ve ETF talebinin güçlü olduğunu, negatif prim ABD tarafında satış baskısını gösterir.")}
    ${card("Stablecoin arz oranı (SSR)", n(q.ssr, 2), `BTC piyasa değeri ÷ stablecoin arzı (${b(q.stablecoins)}) · geçmişin %${n(q.ssrPct, 0)}'i`, q.ssrPct < 25 ? G : q.ssrPct > 80 ? B : N,
      "Stablecoinlerin BTC'ye göre alım gücü. Düşük SSR, kenarda BTC almaya hazır çok para olduğunu gösterir (yükseliş yakıtı); yüksek SSR alım gücünün tükendiğini gösterir.")}
    ${card("Borsa rezervi", n(q.reserve / 1e6, 2) + " Mn BTC", `30 gün ${p(q.reserveChg30)}`, q.reserveChg30 < 0 ? G : B,
      "Borsalardaki BTC miktarı. Azalması coin'lerin soğuk cüzdana çekildiğini (arz sıkışması), artması satış hazırlığını gösterir.")}
    ${card("Tahmini kaldıraç oranı", n(q.leverage, 3), `vadeli açık pozisyon ${b(q.oi)} ÷ borsa rezervi`, q.leverage > 0.3 ? B : N,
      "Borsadaki her BTC'ye karşı ne kadar vadeli pozisyon açıldığı. Yükseldikçe piyasa daha kaldıraçlı olur ve ani tasfiye dalgaları (iki yönde de) olasılığı artar.")}
    ${card("Fonlama oranı (yıllık)", "OKX %" + n(q.fundingOkx, 1), `Deribit %${n(q.fundingDeribit, 1)}`, q.fundingOkx < 0 ? G : q.fundingOkx > 20 ? B : N,
      "Perp vadeli işlemlerde long'ların short'lara (ya da tersi) ödediği ücret. Negatifse kalabalık short tarafında (karşıt okumada yükseliş lehine), çok yüksek pozitifse long'lar aşırı kalabalık.")}
    ${card("Long/short hesap oranı", n(q.longShort, 2), `OKX · 7 gün önce ${n(q.longShort7, 2)}`, q.longShort > 2.5 ? B : q.longShort < 1 ? G : N,
      "Long pozisyondaki hesap sayısının short'a oranı. Küçük yatırımcılar genelde long'dur; oranın çok yüksek olması kalabalığın tek yönde olduğunu ve düşüşte tasfiye riskini gösterir.")}
  </div>
  <h3 class="mt">Benjamin Cowen (Into The Cryptoverse) tarzı</h3>
  <div class="grid g3">
    ${card("Risk metriği", n(c.risk, 2), "0 = en düşük risk, 1 = en yüksek", c.risk < 0.3 ? G : c.risk > 0.7 ? B : N,
      "Fiyatın 400 günlük ortalamaya uzaklığının, azalan getirilere göre zamanla düzeltilip 0–1 aralığına ölçeklenmesi. Cowen'ın yaklaşımı: düşük riskte kademeli alım, yüksek riskte kademeli satış. Bu, onun metriğinin açık formülle yeniden üretilmiş yaklaşımıdır; birebir aynı değildir.")}
    ${card("Logaritmik regresyon", p(c.fromFair, 0) + " adil değerden", `adil değer ${u(c.fair)} · dip bandı ${u(c.lower)} · tepe bandı ${u(c.upper)}`, px < c.lower ? G : px > c.upper ? B : N,
      "BTC fiyatının log-log büyüme eğrisi. Adil değer tüm veriye, tepe bandı geçmiş döngü tepelerine, dip bandı döngü diplerine oturtulur; her döngüde tepeler daha az yükselir (azalan getiriler). Fiyatın dip bandının altında olması tarihsel olarak nadir ve ucuz bölgedir.")}
    ${card("Boğa piyasası destek bandı", px > Math.max(c.bmsbSma20, c.bmsbEma21) ? "Üstünde" : "Altında", `20H SMA ${u(c.bmsbSma20)} · 21H EMA ${u(c.bmsbEma21)}`, px > Math.max(c.bmsbSma20, c.bmsbEma21) ? G : B,
      "20 haftalık basit ve 21 haftalık üstel ortalamadan oluşan bant. Boğa piyasalarında destek, ayı piyasalarında direnç olur. Cowen: bandın geri kazanılıp destek olarak tutulması yeni zirvelerin ön koşuludur.")}
    ${card("50 ve 200 haftalık ortalama", `${u(c.sma50w)} / ${u(c.sma200w)}`, `fiyat 200H'nin ${n(px / c.sma200w, 2)} katı`, px < c.sma200w ? G : N,
      "50 haftalık ortalamanın kaybedilmesi ayı piyasasını teyit eder; 200 haftalık ortalama tarihsel döngü tabanıdır ve fiyatın altına inmesi nadir alım fırsatlarıydı.")}
    ${card("BTC dominansı", "%" + n(q.dominance, 1), `ETH/BTC ${n(E.ethbtc, 4)} · ETH risk ${n(E.risk, 2)}`, null,
      "BTC'nin toplam kripto piyasa değerindeki payı. Cowen'a göre ayı piyasalarında ve parasal sıkılaşmada dominans yükselir, altcoinler BTC karşısında değer kaybeder; altcoin sezonu dominansın sert düşüşüyle başlar.")}
    ${card("Yılbaşından getiri", p(c.ytd, 0), `ara seçim yılı ${new Date().getFullYear() % 4 === 2 ? "(bu yıl)" : ""}`, null,
      "Cowen ara seçim yıllarında BTC'nin genelde Q4'te dip yaptığını, ertesi yıl toparlandığını vurgular. Opsiyon sekmesindeki mevsimsellik tablosuyla birlikte oku.")}
  </div>
  <div class="grid mt"><div><div id="proReg"></div><div class="legend"><span style="--dot:var(--ink)">BTC</span><span style="--dot:var(--c3)">Adil değer</span><span style="--dot:var(--bad)">Tepe bandı</span><span style="--dot:var(--good)">Dip bandı</span></div></div>
    <div><div id="proRisk"></div><div class="legend"><span style="--dot:var(--c2)">Risk metriği (0–1)</span><span style="--dot:var(--c4)">NUPL</span></div></div></div>
  <div class="scroll mt"><table><tr><th>Tarih</th><th class="r">Dip bandı</th><th class="r">Adil değer</th><th class="r">Tepe bandı</th></tr>${(c.fairFuture || []).map(f => `<tr><td>${PA.fmtDate(f[0])}</td><td class="r">${u(f[2])}</td><td class="r"><b>${u(f[1])}</b></td><td class="r">${u(f[3])}</td></tr>`).join("")}</table></div>
  <p class="sub">Glassnode, CryptoQuant ve Into The Cryptoverse verileri ücretli; bu metrikler onların yayımladığı tanımlarla açık verilerden hesaplanır (CoinMetrics, DefiLlama, Coinbase, OKX, Deribit, CoinGecko). Değerler platformlardakinden biraz farklı olabilir. Tepe dönemleri: ${(c.peaks || []).map(x => x[0].slice(0, 7)).join(", ")}; dipler: ${(c.troughs || []).map(x => x[0].slice(0, 7)).join(", ")}. ${PA.ago(P.asOf)}.</p>`;
  const s = Bt.series || [];
  PA.lineChart($("#proReg"), [{ data: s.map(r => [r[0], r[1]]), color: "var(--ink)", w: 1.4 }, { data: s.map(r => [r[0], r[2]]), color: "var(--c3)", w: 1.4, dash: true },
    { data: s.map(r => [r[0], r[4]]), color: "var(--bad)", w: 1.2 }, { data: s.map(r => [r[0], r[3]]), color: "var(--good)", w: 1.2 }],
    { log: true, fmt: v => v >= 1000 ? "$" + (v / 1000).toFixed(0) + "k" : "$" + v.toFixed(v < 1 ? 2 : 0), label: "BTC logaritmik regresyon bantları", h: 260 });
  PA.lineChart($("#proRisk"), [{ data: s.filter(r => r[5] != null).map(r => [r[0], r[5]]), color: "var(--c2)", w: 1.4 }, { data: s.filter(r => r[6] != null).map(r => [r[0], r[6]]), color: "var(--c4)", w: 1.2 }],
    { fmt: v => v.toFixed(1), label: "Risk metriği ve NUPL", h: 260 });
};
const base = PA.views.zincir;
PA.views.zincir = () => { base(); try { PA.renderPro(); } catch (e) { console.error(e); } };
})();
