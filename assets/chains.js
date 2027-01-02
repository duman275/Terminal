/* Quantico – Zincir üstü sekmesi: BTC, ETH, SOL, HYPE için açıklamalı metrikler (data/chains.json) */
"use strict";
(() => {
const { $, esc, M } = PA;
PA.chainA = "BTC";
const n = (v, d = 2) => PA.num(v, d), p = (v, d = 1) => v == null ? "—" : PA.pct(v, d), u = v => PA.usd(v), b = v => PA.big(v);
const Z = { good: ["Ucuz / olumlu", "good"], bad: ["Pahalı / olumsuz", "bad"], neu: ["Nötr", ""] };
const zone = (v, lo, hi, inv) => v == null ? null : (inv ? v > hi : v < lo) ? Z.good : (inv ? v < lo : v > hi) ? Z.bad : Z.neu;
const trend = v => v == null ? null : v > 2 ? Z.good : v < -2 ? Z.bad : Z.neu;

/* Ortak (fiyattan türetilen) metrikler */
const common = a => [
  ["Mayer çarpanı", n(a.mayer), `fiyat ÷ 200 günlük ortalama (${u(a.ma200)}) · geçmişin %${n(a.mayerPct, 0)}'inden yüksek`, zone(a.mayer, 0.8, 2.4),
    "Fiyatın uzun vadeli trend ortalamasına uzaklığı. 0,8 altı tarihsel olarak birikim (ucuz) bölgesi, 2,4 üstü aşırı ısınma. Yüzdelik, bugünkü değerin varlığın kendi geçmişinde nereye düştüğünü gösterir."],
  ["200 haftalık ortalamaya oran", n(a.to200w) + "x", `200H ortalama ${u(a.ma200w)}`, zone(a.to200w, 1, 3),
    "200 haftalık (yaklaşık 4 yıllık) ortalama, döngünün 'taban' çizgisi kabul edilir. Fiyatın bunun altına inmesi (1x altı) Bitcoin'de tarihsel olarak döngü diplerinde görüldü."],
  ["Zirveden düşüş", p(a.dd, 0), `zirve ${u(a.ath)} (${PA.fmtDate(a.athDate)}) · ${a.daysSinceAth} gün önce`, a.dd < -60 ? Z.good : a.dd > -20 ? Z.bad : Z.neu,
    "Bitcoin ayı piyasalarında dip genelde zirveden %75–85 aşağıda ve zirveden 365–410 gün sonra oluştu; altcoinlerde düşüş %85–95'e kadar gider."],
  ["RSI (14 gün)", n(a.rsi14, 0), "30 altı aşırı satım, 70 üstü aşırı alım", zone(a.rsi14, 30, 70),
    "Son 14 günün yükseliş ve düşüşlerinin gücünü 0–100 arasında ölçer. Çok düşük RSI kısa vadede tepki yükselişi olasılığını artırır ama düşüş trendlerinde uzun süre düşük kalabilir."],
  ["Gerçekleşen oynaklık (30g)", "%" + n(a.vol30, 0), `30 gün getiri ${p(a.roi30, 0)} · 1 yıl ${p(a.roi365, 0)}`, null,
    "Son 30 günde fiyatın yıllıklandırılmış dalgalanması. Opsiyon ima oynaklığıyla karşılaştırılır: ima oynaklık gerçekleşenden çok yüksekse opsiyonlar pahalıdır."],
];

const DEF = {
  BTC: a => [
    ["MVRV", n(a.mvrv), `gerçekleşmiş fiyat ${u(a.realized)} · geçmişin %${n(a.mvrvPct, 0)}'inden yüksek`, zone(a.mvrv, 1, 3.5),
      "Piyasa değeri ÷ gerçekleşmiş değer (her BTC'nin son hareket ettiği fiyattan toplam maliyet). 1'in altı ortalama tutucunun zararda olduğunu gösterir; tarihsel dip bölgesi. 3,5 üstü döngü tepelerine denk geldi."],
    ["Puell çarpanı", n(a.puell), "madencilerin günlük gelir ÷ 365 günlük ortalama", zone(a.puell, 0.5, 4),
      "Madencilerin kazancının normale göre konumu. 0,5 altında madenciler baskı altındadır ve satış azalır (dip sinyali); 4 üstünde madenciler kâr realize eder (tepe sinyali)."],
    ["Hash oranı", PA.bigN(a.hash) + " TH/s", `30 gün ort. 90 gün öncesine göre ${p(a.hashChg)} · ${a.ribbon ? "30G > 60G (sağlıklı)" : "30G < 60G (madenci teslimiyeti)"}`, a.ribbon ? Z.good : Z.bad,
      "Ağı koruyan toplam işlem gücü. 30 günlük ortalamanın 60 günlüğün altına inmesi (Hash Ribbon) madencilerin makine kapattığını, yani teslimiyeti gösterir; yeniden yukarı kesişme tarihsel olarak iyi alım fırsatı oldu."],
    ["Borsalardaki BTC", n(a.exSupply / 1e6, 2) + " Mn", `arzın %${n(a.exPct, 1)}'i · 30 gün ${p(a.exChg30)} · net akış ${n(a.netflow30, 0)} BTC`, a.netflow30 < 0 ? Z.good : Z.bad,
      "Borsa cüzdanlarındaki BTC. Net çıkış (eksi) yatırımcıların coin'i soğuk cüzdana çektiğini, satılabilir arzın azaldığını gösterir; net giriş satış hazırlığıdır."],
    ["Aktif adres (30g ort.)", n(a.adrAct, 0), `90 gün öncesine göre ${p(a.adrActChg)}`, trend(a.adrActChg),
      "Gün içinde işlem yapan benzersiz adres sayısı; ağın kullanımının ve yeni katılımın göstergesi. Fiyat düşerken artması olumlu ayrışmadır."],
    ["Bakiyeli adres", PA.bigN(a.adrBal), `90 günde ${p(a.adrBalChg)}`, trend(a.adrBalChg),
      "Sıfırdan fazla BTC tutan adres sayısı. Sürekli artış, sahipliğin yayıldığını ve uzun vadeli benimsenmeyi gösterir."],
    ["İşlem sayısı (30g ort.)", n(a.tx, 0), `90 gün öncesine göre ${p(a.txChg)}`, trend(a.txChg),
      "Zincir üstü günlük işlem sayısı. Talep ve ücret gelirinin öncü göstergesidir."],
    ["Ücret geliri (30g)", b(a.fees30), `yıllık piyasa değerinin %${n(a.feesAnnPct, 3)}'i`, null,
      "Kullanıcıların ödediği işlem ücretleri. Blok ödülü yarılandıkça madencilerin geliri ücretlere dayanacak; ücretlerin büyümesi ağ güvenliğinin sürdürülebilirliği için önemlidir."],
    ["Arz enflasyonu", "%" + n(a.inflation, 2), `yıllık ihraç · arz ${n(a.supply / 1e6, 2)} Mn BTC`, Z.good,
      "Madencilere yeni basılan BTC'nin yıllık oranı. Her yarılanmada yarıya iner; şu an altının yıllık arz artışından (~%1,5) düşüktür."],
    ["NVT yaklaşımı", n(a.nvt, 0), "piyasa değeri ÷ 30 günlük ortalama spot hacim", null,
      "Ağın 'fiyat/kazanç' oranı gibi. Yükselmesi fiyatın kullanım ve işlem hacminin önüne geçtiğini, düşmesi hacmin fiyata göre güçlü olduğunu gösterir."],
  ],
  ETH: a => [
    ["MVRV", n(a.mvrv), `gerçekleşmiş fiyat ${u(a.realized)} · geçmişin %${n(a.mvrvPct, 0)}'inden yüksek`, zone(a.mvrv, 0.9, 3),
      "Piyasa değeri ÷ tutucuların ortalama maliyeti. ETH'de 0,9 altı tarihsel dip bölgesi, 3 üstü tepe bölgesi oldu."],
    ["Net arz enflasyonu", "%" + n(a.netInflation, 2), `brüt ihraç %${n(a.inflation, 2)} · son 30 günde yakılan ${n(a.burned30, 0)} ETH`, a.netInflation < 0 ? Z.good : a.netInflation > 1 ? Z.bad : Z.neu,
      "Stake ödülleriyle basılan ETH eksi işlem ücretlerinden yakılan ETH (EIP-1559). Eksi ise ETH deflasyonist (arz azalıyor). Ağ kullanımı arttıkça yakım artar."],
    ["Borsalardaki ETH", n(a.exSupply / 1e6, 2) + " Mn", `arzın %${n(a.exPct, 1)}'i · 30 gün ${p(a.exChg30)} · net akış ${n(a.netflow30 / 1e3, 0)} Bin ETH`, a.netflow30 < 0 ? Z.good : Z.bad,
      "Borsadaki ETH; çıkış (eksi) stake'e ya da soğuk cüzdana gidişi, giriş satış hazırlığını gösterir."],
    ["Ücret geliri (30g)", b(a.fees30), `yıllık piyasa değerinin %${n(a.feesAnnPct, 2)}'i`, null,
      "Kullanıcıların ödediği ücretler; ana kısmı yakılır. Ethereum'un 'nakit akışı'na en yakın gösterge; yükselen ücret yakımı ve değer yakalamayı artırır."],
    ["Aktif adres (30g ort.)", n(a.adrAct, 0), `90 gün öncesine göre ${p(a.adrActChg)}`, trend(a.adrActChg), "Ana ağda günlük işlem yapan benzersiz adres; L2'lere kayan kullanım bu sayıya yansımaz."],
    ["İşlem sayısı (30g ort.)", n(a.tx, 0), `90 gün öncesine göre ${p(a.txChg)}`, trend(a.txChg), "Ana ağ işlem sayısı. Talebin ve yakımın öncü göstergesi."],
    ["Bakiyeli adres", PA.bigN(a.adrBal), `90 günde ${p(a.adrBalChg)}`, trend(a.adrBalChg), "Sıfırdan fazla ETH tutan adres; sahiplik yayılımı."],
    ["NVT yaklaşımı", n(a.nvt, 0), "piyasa değeri ÷ 30 günlük ortalama spot hacim", null, "Fiyatın işlem hacmine göre pahalılığı; yükselmesi kullanımın fiyatın gerisinde kaldığını gösterir."],
  ],
  SOL: a => [
    ["Stake oranı", "%" + n(a.stakePct, 1), `${n(a.stake / 1e6, 0)} Mn SOL · ${a.validators} doğrulayıcı`, a.stakePct > 60 ? Z.good : Z.neu,
      "Toplam arzın stake'e kilitlenen kısmı. Yüksek oran satılabilir arzı azaltır ve uzun vadeli güveni gösterir; stake'ten büyük çıkışlar satış baskısının habercisidir."],
    ["Enflasyon ve reel getiri", "%" + n(a.inflation, 2), `stake edenin reel getirisi ≈ %${n(a.realYield, 2)}`, null,
      "Yeni basılan SOL'un yıllık oranı (her yıl %15 azalarak %1,5'e iner). Stake etmeyenler bu oranda seyrelir; stake edenlerin reel getirisi ödül eksi enflasyondur."],
    ["DeFi TVL", b(a.tvl), `30 gün ${p(a.tvlChg30)} · 90 gün ${p(a.tvlChg90)} · TVL/piyasa değeri ${n(a.tvlMcap, 2)}`, trend(a.tvlChg30),
      "Solana DeFi protokollerine kilitlenen toplam değer. Ekosistemin sermaye çekme gücü; fiyat düşüşü de TVL'yi düşürdüğü için SOL cinsinden değişimle birlikte okunmalı."],
    ["Stablecoin arzı", b(a.stable), `30 gün ${p(a.stableChg30)}`, trend(a.stableChg30),
      "Zincirdeki dolar stablecoinleri: alım gücü ve 'kuru barut'. Artması yeni sermaye girişi, azalması çıkış demektir."],
    ["DEX hacmi", b(a.dex24) + " / gün", `30 gün ${b(a.dex30)} · aylık değişim ${p(a.dexChg)}`, trend(a.dexChg),
      "Solana DEX'lerinde işlem hacmi; memecoin ve spekülatif ilginin en hızlı göstergesi."],
    ["Ağ ücretleri (30g)", b(a.fees30), `piyasa değeri ÷ yıllık ücret ${n(a.ps, 0)}x`, null,
      "Kullanıcıların zincire ödediği ücretler (öncelik ücretleri dahil). Ağın gerçek kullanım gelirini ölçer; değerleme oranı düştükçe SOL kullanımına göre ucuzlar."],
    ["NVT yaklaşımı", n(a.nvt, 0), "piyasa değeri ÷ 30 günlük spot hacim", null, "Fiyatın işlem hacmine göre konumu."],
  ],
  HYPE: a => [
    ["Geri alım (Assistance Fund)", b(a.buybackAnn) + " / yıl", `son 30 gün ${b(a.hold30)} · getiri %${n(a.buybackYield, 1)} · P/FCFt ${n(a.pf, 1)}x`, a.buybackYield > 5 ? Z.good : Z.neu,
      "Hyperliquid ücretlerinin büyük kısmı piyasadan HYPE geri almak için kullanılır. Getiri = yıllık geri alım ÷ piyasa değeri; hisse senedindeki temettü + geri alım getirisi gibi okunur."],
    ["Stake", n(a.stake / 1e6, 0) + " Mn HYPE", `toplam arzın %${n(a.stakePct, 0)}'i · ${a.validators} doğrulayıcı`, null,
      "Doğrulayıcılara stake edilmiş HYPE. Kilitli arz satış baskısını azaltır; stake çözülmeleri (7 gün bekleme) satış öncesi uyarıdır."],
    ["Perp açık pozisyon", b(a.perpOi), `24s hacim ${b(a.perpVol)}`, null,
      "Hyperliquid perp borsasındaki toplam açık pozisyon. Ücret gelirinin ve dolayısıyla geri alımın motoru; artması kullanımın büyüdüğünü gösterir."],
    ["Ücretler (30g)", b(a.fees30), `piyasa değeri ${b(a.mcap)} · FDV ${b(a.fdv)}`, null,
      "Kullanıcıların ödediği toplam ücret. FDV ile piyasa değeri arasındaki fark gelecekte açılacak arzı gösterir (seyrelme riski)."],
    ["Köprü ve stablecoin", b(a.bridge), `zincirdeki stablecoin ${b(a.stable)} · 30 gün ${p(a.stableChg30)}`, trend(a.stableChg30),
      "Arbitrum köprüsündeki USDC (borsadaki teminat) ve zincirdeki stablecoinler; platforma giren sermayeyi ölçer."],
    ["HyperEVM TVL", b(a.tvl), `30 gün ${p(a.tvlChg30)} · 90 gün ${p(a.tvlChg90)}`, trend(a.tvlChg30), "HyperEVM'deki DeFi protokollerine kilitli değer; ekosistemin perp borsası dışındaki büyümesi."],
    ["Spot DEX hacmi", b(a.dex24) + " / gün", `30 gün ${b(a.dex30)}`, null, "Hyperliquid spot ve HyperEVM DEX'lerinde işlem hacmi."],
  ],
};

PA.renderChains = () => {
  const el = $("#chainBox"); const C = M.chains?.assets; if (!el) return;
  if (!C) { el.innerHTML = '<div class="sub">Zincir metrikleri bir sonraki günlük güncellemede gelecek.</div>'; return; }
  const k = C[PA.chainA] ? PA.chainA : Object.keys(C)[0]; const a = C[k];
  const list = [...(DEF[k]?.(a) || []), ...common(a)];
  const good = list.filter(x => x[3] === Z.good).length, bad = list.filter(x => x[3] === Z.bad).length;
  el.innerHTML = `<div class="flex"><div class="seg seg-sm">${Object.keys(C).map(x => `<button data-chain="${x}" class="${x === k ? "on" : ""}">${x}</button>`).join("")}</div>
      <span class="sub">${esc(k)} ${u(a.price)} · ${good} olumlu / ${bad} olumsuz gösterge · ${PA.ago(M.chains.asOf)}</span></div>
    <div class="grid g3 mt">${list.map(([lbl, v, d, z, ex]) => `<div class="stat"><div class="flex"><div class="k">${lbl}</div>${z ? `<span class="pill ${z[1]}">${z[0]}</span>` : ""}</div>
      <div class="v sm">${v}</div><div class="d">${d}</div><p class="sub" style="margin:6px 0 0">${ex}</p></div>`).join("")}</div>
    <div id="chainChart" class="mt"></div>
    <p class="sub">Kaynak: CoinMetrics Community (BTC/ETH zincir verisi, fiyatlar), DefiLlama (TVL, ücret, DEX, stablecoin), Solana ağı (stake, enflasyon), Hyperliquid (stake, perp), CoinGecko (arz).</p>`;
  const s = a.series || [];
  if (s.length) PA.lineChart($("#chainChart"), [{ data: s.map(r => [r[0], r[1]]), color: "var(--c1)", w: 1.6 }, ...(s[0]?.[2] != null ? [] : [])], { log: true, fmt: v => v >= 1000 ? "$" + (v / 1000).toFixed(0) + "k" : "$" + v.toFixed(v < 10 ? 1 : 0), label: k + " fiyatı (haftalık, log)", h: 220 });
};
document.addEventListener("click", e => { const b_ = e.target.closest("[data-chain]"); if (b_) { PA.chainA = b_.dataset.chain; PA.renderChains(); } });
const base = PA.views.zincir;
PA.views.zincir = () => { base(); PA.renderChains(); };
})();
