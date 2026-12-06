/* Quantico – Hyperliquid (HYPE) sekmesi
   Canlı: fiyat, işlem akışı (balina/blok), emir defteri (PA.liveMarket); günlük: data/hype.json. */
"use strict";
(() => {
const { $, esc, M } = PA;
const mk = PA.liveMarket({ key: "hy", tab: "hype", perp: "HYPE", spot: "@107", binance: "HYPEUSDT", bybit: "HYPEUSDT", okx: "HYPE-USDT", whale: 1e5, block: 1e6, min: 25000,
  ids: { status: "#hySt", tape: "#hyTape", agg: "#hyAgg", book: "#hyBook" } });
PA.hypeMkt = mk;
const n = (v, d = 2) => PA.num(v, d), b = v => PA.big(v), u = v => PA.usd(v), p = (v, d = 1) => v == null ? "—" : PA.pct(v, d);
const stat = (k, v, d, ex, cls) => `<div class="stat"><div class="k">${k}</div><div class="v sm ${cls || ""}">${v}</div><div class="d">${d || ""}</div>${ex ? `<p class="sub" style="margin:6px 0 0">${ex}</p>` : ""}</div>`;
const N = x => PA.normCdf(x);
const touch = (S, K, sig, T) => { const nu = -sig * sig / 2, bb = Math.log(K / S), s = sig * Math.sqrt(T);
  return bb >= 0 ? N((-bb + nu * T) / s) + Math.exp(2 * nu * bb / (sig * sig)) * N((-bb - nu * T) / s) : N((bb - nu * T) / s) + Math.exp(2 * nu * bb / (sig * sig)) * N((bb + nu * T) / s); };
const p0 = x => x == null || isNaN(x) ? "—" : "%" + (x * 100 < 1 && x > 0 ? (x * 100).toFixed(1) : Math.round(x * 100));
let candles = null, cAt = 0;
async function loadCandles() { if (candles && Date.now() - cAt < 30 * 60e3) return candles;
  try { const d = await PA.getJSON("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin: "HYPE", interval: "1d", startTime: Date.parse("2024-11-29"), endTime: Date.now() } }) });
    candles = d.map(c => ({ t: c.t, h: +c.h, l: +c.l, c: +c.c, v: +c.v * +c.c })); cAt = Date.now(); } catch { }
  return candles; }

function header() {
  const D = M.hype || {}; const px = mk.price() || PA.live?.px?.HYPE?.p || D.price; const S = D.supply || {}; const hl = PA.live?.hl?.HYPE; const P = D.platform?.hype || {};
  const fund = hl ? hl.funding * 24 * 365 * 100 : P.funding;
  $("#hyPx").innerHTML = `<div class="grid g4">
    ${stat("Fiyat (canlı)", u(px), `${esc(mk.S.src || "günlük")} · 7g ${p(D.market?.chg7d)} · 30g ${p(D.market?.chg30d)} · 1y ${p(D.market?.chg1y)}`)}
    ${stat("Piyasa değeri / FDV", `${b(px * S.circ)} / ${b(px * S.total)}`, `#${D.market?.rank || "—"} · dolaşım ${n(S.circ / 1e6, 0)} Mn / toplam ${n(S.total / 1e6, 0)} Mn HYPE`)}
    ${stat("Zirveden", p(D.market?.ath ? (px / D.market.ath - 1) * 100 : null, 0), `zirve ${u(D.market?.ath)} · ${D.market?.athDate ? PA.fmtDate(D.market.athDate.slice(0, 10)) : ""}`)}
    ${stat("HYPE perp", `fonlama <span class="${PA.cls(fund)}">%${n(fund, 1)}</span>`, `OI ${b(hl?.oi || P.oi)} · 24s hacim ${b(hl?.vol || P.vol)}`)}</div>`;
}

function body() {
  const D = M.hype; if (!D) { $("#hyBody").innerHTML = '<div class="card sub">Hyperliquid verisi bir sonraki güncellemede gelecek.</div>'; return; }
  const px = mk.price() || PA.live?.px?.HYPE?.p || D.price; const S = D.supply, A = D.af, BB = D.buyback, U = D.unlock, ST = D.staking, H = D.hlp, W = D.whales || {};
  const mcap = px * S.circ; const bbHype30 = BB.d30 / px; const net30 = (U.em30 || 0) - bbHype30;
  const afLog = A.log || []; const af30 = afLog.length > 30 ? A.balance - afLog[afLog.length - 31][1] : null;
  const foundation = (S.nonCirc || []).find(x => x[0] !== "0xfefefefefefefefefefefefefefefefefefefefe" && x[1] > 1e6);
  $("#hyBody").innerHTML = `
  <div class="card mt"><h2>Geri alım (Destek Fonu)</h2>
    <div class="grid g4">
      ${stat("Yıllık geri alım", b(BB.ann), `son 30 gün ${b(BB.d30)} · dün ${b(BB.d1)}`, "Hyperliquid ücretlerinin büyük kısmı Destek Fonu'na (Assistance Fund) gider ve piyasadan HYPE alır. Bu, HYPE'ın en güçlü değer yakalama mekanizması.", "pos")}
      ${stat("Geri alım getirisi / P/FCFt", `%${n(BB.ann / mcap * 100, 1)} · ${n(mcap / BB.ann, 1)}x`, "yıllık geri alım ÷ piyasa değeri", "Hisse senedindeki temettü + geri alım getirisi gibi okunur. P/FCFt, piyasa değerinin kaç yıllık geri alıma eşit olduğunu gösterir; düşük olan ucuzdur.")}
      ${stat("Fondaki HYPE", n(A.balance / 1e6, 1) + " Mn", `dolaşımın %${n(A.pctCirc, 1)}'i · ${b(A.balance * px)}${af30 != null ? ` · 30 gün +${n(af30 / 1e6, 2)} Mn` : ""}`, "Fonun biriktirdiği HYPE; yakılmaz ama piyasaya da dönmez, fiilen dolaşımdan çekilmiş arzdır.")}
      ${stat("Fonun ortalama maliyeti", u(A.avgPx), `bugünkü fiyat bunun ${n(px / A.avgPx, 2)} katı`, "Fonun bugüne kadar HYPE'a ödediği toplamın ortalaması. Fiyat bu seviyeye yaklaştığında geri alımlar tarihsel olarak güçlü bir taban oluşturdu.", px > A.avgPx ? "" : "neg")}
    </div>
    <div id="hyBbChart" class="mt"></div>
    <div class="grid g3 mt">
      ${stat("30 günde geri alınan", n(bbHype30 / 1e6, 2) + " Mn HYPE", "bugünkü fiyatla yaklaşık adet")}
      ${stat("30 günde açılan kilit", n(U.em30 / 1e6, 2) + " Mn HYPE", (U.emBy || []).map(x => `${esc(x[0])} ${n(x[1] / 1e6, 1)} Mn`).join(" · "), "Ekip (Core Contributors) payının aylık açılımı ve doğrulayıcı ödülleri.")}
      ${stat("Net arz değişimi (30g)", (net30 > 0 ? "+" : "") + n(net30 / 1e6, 2) + " Mn HYPE", net30 > 0 ? "açılım geri alımdan büyük: net seyrelme" : "geri alım açılımı karşılıyor: net azalma", "Geri alımın kilit açılımlarını karşılayıp karşılamadığı. Pozitifse piyasaya giren yeni arz, fonun aldığından fazladır (fiyata baskı); negatifse arz fiilen azalıyor.", net30 > 0 ? "neg" : "pos")}
    </div></div>
  <div class="grid mt">
    <div class="card"><h2>Arz ve kilit açılımları</h2><div class="grid g2">
      ${stat("Dolaşımdaki arz", n(S.circ / 1e6, 1) + " Mn", `toplam ${n(S.total / 1e6, 1)} Mn · azami ${n(S.max / 1e6, 0)} Mn`)}
      ${stat("Gelecek emisyonlar", n(S.future / 1e6, 0) + " Mn HYPE", `azami arzın %${n(S.future / S.max * 100, 0)}'i · ${b(S.future * px)}`, "Henüz dağıtılmamış topluluk ödülleri ve teşvikler; zamanla dolaşıma girer ve FDV ile piyasa değeri arasındaki farkı oluşturur.")}
      ${stat("Dolaşım dışı (vakıf)", foundation ? n(foundation[1] / 1e6, 0) + " Mn HYPE" : "—", foundation ? `<a href="https://hypurrscan.io/address/${esc(foundation[0])}" target="_blank" rel="noopener">${esc(foundation[0].slice(0, 8))}…</a>` : "", "Hyper Vakfı ve ekip kontrolündeki dolaşım dışı arz.")}
      ${stat("Genesis airdrop alıcısı", n(S.genesisHolders, 0), `lansman ${S.deployTime ? PA.fmtDate(S.deployTime.slice(0, 10)) : ""}`, "Kasım 2024'teki airdrop'ta HYPE alan adres sayısı; topluluk dağılımının genişliğini gösterir.")}
    </div>${Object.keys(U.alloc || {}).length ? `<h3 class="mt">Dağılım</h3><div class="alloc">${Object.entries(U.alloc).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="alloc-r"><span>${esc(k)}</span><span class="alloc-b"><i style="width:${Math.min(100, v)}%"></i></span><span class="mono">%${n(v, 1)}</span></div>`).join("")}</div>` : ""}</div>
    <div class="card"><h2>Stake, HLP ve platform</h2><div class="grid g2">
      ${stat("Stake edilen", n(ST.stake / 1e6, 0) + " Mn HYPE", `toplam arzın %${n(ST.stake / S.total * 100, 0)}'i · ${ST.validators} doğrulayıcı · getiri ≈ %${n(ST.apr, 1)}`, "Kilitli arz satış baskısını azaltır; stake çözme 7 gün sürer, büyük çözmeler satış öncesi uyarıdır.")}
      ${stat("HLP kasası", b(H.tvl), `yıllık getiri %${n(H.apr, 1)}`, "Hyperliquid'in piyasa yapıcı ve tasfiye kasası; kullanıcılar USDC yatırıp borsanın kârına ortak olur.")}
      ${stat("Toplam perp OI", b(D.platform.oi), `24s hacim ${b(D.platform.vol)}`, "Tüm Hyperliquid perp piyasalarındaki açık pozisyon; ücret gelirinin ve dolayısıyla geri alımın motoru.")}
      ${stat("Topluluk", `%${n(D.market.up, 0)} olumlu`, `CoinGecko izleme listesi ${n(D.market.watch, 0)}`)}
    </div><div class="scroll mt"><table class="compact"><tr><th>Doğrulayıcı</th><th class="r">Stake</th><th class="r">Komisyon</th></tr>${(ST.top || []).map(v => `<tr><td>${esc(v.name || "—")}</td><td class="r">${n(v.stake / 1e6, 1)} Mn</td><td class="r">%${n(v.commission, 1)}</td></tr>`).join("")}</table></div></div>
  </div>
  <div class="card mt"><h2>Kazanan balinaların HYPE pozisyonu</h2>
    <div class="grid g4">
      ${stat("Long / short", `${W.long} / ${W.short}`, `en kârlı ${W.n} hesaptan`, null, W.long > W.short ? "pos" : "neg")}
      ${stat("Long büyüklüğü", b(W.longNtl), "perp")}
      ${stat("Short büyüklüğü", b(W.shortNtl), "perp")}
      ${stat("Spot HYPE tutan", W.spotHolders, `${n(W.spotHype / 1e3, 0)} Bin HYPE spot`)}
    </div>
    <div class="scroll mt"><table><tr><th>Hesap</th><th>Yön</th><th class="r">Büyüklük</th><th class="r">Giriş</th><th class="r">K/Z</th><th class="r">Spot HYPE</th><th class="r">Aylık K/Z</th></tr>${(W.top || []).map(r => `<tr><td class="mono"><a href="https://hypurrscan.io/address/${esc(r.addr)}" target="_blank" rel="noopener">${esc(r.name || r.addr.slice(0, 8) + "…")}</a></td>
      <td>${r.perp ? `<span class="pill ${r.perp > 0 ? "good" : "bad"}">${r.perp > 0 ? "LONG" : "SHORT"}${r.lev ? " " + r.lev + "x" : ""}</span>` : "—"}</td><td class="r">${r.perp ? b(r.perpNtl) : "—"}</td><td class="r">${r.entry ? u(r.entry) : "—"}</td>
      <td class="r ${PA.cls(r.upnl)}">${r.perp ? b(r.upnl) : "—"}</td><td class="r">${r.spot ? n(r.spot, 0) : "—"}</td><td class="r pos">${b(r.pnlMonth)}</td></tr>`).join("")}</table></div>
    <p class="sub">Hyperliquid sıralamasında bu ay ve tüm zamanlarda kârda olan, hesabı 1 Mn $ üstü hesaplar. Kalabalığın tersine kazanan hesapların yönü önemli bir sinyaldir; ancak short'ların bir kısmı spot HYPE'ı korumak (hedge) için açılmış olabilir.</p></div>
  <div class="card mt"><div class="flex"><h2 style="margin:0">Kazanan balinaların genel piyasa yönü</h2><span class="sub" id="hyWMktAt"></span></div><div id="hyWMkt" class="mt"></div></div>
  <div class="card mt"><h2>Hedefe gelme olasılıkları</h2><div id="hyTarget"></div></div>
  <div class="card mt"><h2>Destek ve direnç</h2><div id="hySR"></div></div>
  <p class="sub mt">Kaynak: Hyperliquid API, DefiLlama, CoinGecko · ${PA.ago(D.asOf)}. Daha fazla zincir üstü metrik için Zincir Üstü sekmesinde HYPE'ı seç.</p>`;
  const bb = (BB.daily || []).slice(-180);
  if (bb.length) PA.lineChart($("#hyBbChart"), [{ data: bb.map(x => [x[0], x[1]]), color: "var(--c2)", w: 1.5 }], { fmt: v => PA.big(v), label: "Günlük geri alım ($)", h: 180 });
  targets(px); sr(px);
}

function targets(px) {
  const el = $("#hyTarget"); if (!el) return;
  const T0 = [30, 90, 180, 365]; const ks = [40, 50, 75, 97.96, 125, 150, 200].filter(k => Math.abs(k / px - 1) > 0.03);
  const ivAt = d => PA.ivForDate("HYPE", new Date(Date.now() + d * 864e5).toISOString().slice(0, 10));
  const iv = T0.map(d => ivAt(d)); const S = M.hype?.supply?.circ || 3e8;
  el.innerHTML = `<div class="scroll"><table><tr><th>Hedef</th><th class="r">Kat</th><th class="r">Piyasa değeri</th>${T0.map(d => `<th class="r">${d === 365 ? "1 yıl" : d + " gün"}</th>`).join("")}</tr>${ks.map(k =>
    `<tr class="${Math.abs(k - 97.96) < 0.1 ? "hl" : ""}"><td><b>${u(k)}</b>${Math.abs(k - 97.96) < 0.1 ? ' <span class="pill">zirve</span>' : ""}</td><td class="r">${n(k / px, 2)}x</td><td class="r">${b(k * S)}</td>${T0.map((d, i) => `<td class="r">${iv[i] ? p0(touch(px, k, iv[i].iv / 100, d / 365)) : "—"}</td>`).join("")}</tr>`).join("")}</table></div>
    <p class="sub">Opsiyon piyasasının (Deribit/Derive) ima oynaklığıyla, fiyatın bu süre içinde hedefe en az bir kez dokunma olasılığı (risk-nötr). Ima oynaklık: ${iv.map((x, i) => x ? `${T0[i]}g %${n(x.iv, 0)}` : "").filter(Boolean).join(" · ") || "yok"}.</p>`;
}
async function sr(px) {
  const el = $("#hySR"); const cs = await loadCandles(); if (!el || !cs?.length) return;
  const piv = []; const Wn = 7;
  for (let i = Wn; i < cs.length - Wn; i++) { const w = cs.slice(i - Wn, i + Wn + 1); if (cs[i].h === Math.max(...w.map(x => x.h))) piv.push(cs[i].h); if (cs[i].l === Math.min(...w.map(x => x.l))) piv.push(cs[i].l); }
  piv.sort((a, b) => a - b); const cl = [];
  for (const v of piv) { const c = cl.find(c => Math.abs(Math.log(v / c.p)) < 0.05); if (c) { c.n++; c.p = (c.p * (c.n - 1) + v) / c.n; } else cl.push({ p: v, n: 1 }); }
  cl.forEach(c => { c.touch = cs.filter(x => x.l <= c.p * 1.03 && x.h >= c.p * 0.97).length; });
  const sup = cl.filter(c => c.p < px).sort((a, b) => b.p - a.p).slice(0, 4), res = cl.filter(c => c.p > px).sort((a, b) => a.p - b.p).slice(0, 4);
  const s1 = sup[0]; const st = !s1 ? ["Yakın destek yok", "bad"] : px / s1.p - 1 < 0.08 && Math.min(...cs.slice(-14).map(x => x.c)) >= s1.p * 0.97 ? ["Destekte tutunuyor", "good"] : px / s1.p - 1 < 0.08 ? ["Desteği test ediyor", "warn"] : ["Desteğin üstünde", ""];
  const AF = M.hype?.af?.avgPx;
  const row = (c, cls) => `<tr><td><b>${u(c.p)}</b></td><td class="r ${cls}">${p((c.p / px - 1) * 100)}</td><td class="r">${c.touch}</td></tr>`;
  el.innerHTML = `<div class="flex"><span class="pill ${st[1]}" style="font-size:14px">${st[0]}</span><span class="sub">Destek Fonu ortalama maliyeti ${u(AF)} (${p((AF / px - 1) * 100, 0)})</span></div>
    <div class="grid mt"><div><h3>Dirençler</h3><table class="compact"><tr><th>Seviye</th><th class="r">Uzaklık</th><th class="r">Temas</th></tr>${res.map(c => row(c, "pos")).join("")}</table></div>
    <div><h3>Destekler</h3><table class="compact"><tr><th>Seviye</th><th class="r">Uzaklık</th><th class="r">Temas</th></tr>${sup.map(c => row(c, "neg")).join("")}</table></div></div>
    <p class="sub">Seviyeler yukarıdaki canlı grafikte kesikli çizgi olarak gösterilir.</p>`;
  PA.srLevels = PA.srLevels || {}; PA.srLevels.hype = [...sup.slice(0, 3).map((c, i) => ({ p: c.p, c: "#16a34a", l: "D" + (i + 1) })), ...res.slice(0, 3).map((c, i) => ({ p: c.p, c: "#dc2626", l: "R" + (i + 1) })), ...(AF ? [{ p: AF, c: "#2563eb", l: "Fon maliyeti" }] : [])];
}
/* Kazanan balinaların tüm coinlerdeki net yönü (flows.js 3 dk'da bir canlı yeniler) */
function whaleMkt() {
  const el = $("#hyWMkt"); if (!el) return; const ag = (PA.whaleAgg?.() || []).filter(a => a.longUsd + a.shortUsd > 0);
  if (!ag.length) { el.innerHTML = '<p class="sub">Balina pozisyonları yükleniyor…</p>'; return; }
  const L = ag.reduce((s_, a) => s_ + a.longUsd, 0), S = ag.reduce((s_, a) => s_ + a.shortUsd, 0), N = L - S, T = L + S; const r = N / T;
  const majors = ["BTC", "ETH", "SOL", "HYPE"].map(c => ag.find(a => a.coin === c)).filter(Boolean);
  const Wt = PA.M?.markets?.whales; const tr = (PA.whalesLive?.() || Wt?.traders || []); const nL = tr.filter(t => (t.positions || []).reduce((s_, p_) => s_ + Math.sign(p_.size) * p_.ntl, 0) > 0).length, nS = tr.filter(t => (t.positions || []).reduce((s_, p_) => s_ + Math.sign(p_.size) * p_.ntl, 0) < 0).length;
  const label = r > 0.25 ? ["Güçlü long", "pos"] : r > 0.08 ? ["Long eğilimli", "pos"] : r < -0.25 ? ["Güçlü short", "neg"] : r < -0.08 ? ["Short eğilimli", "neg"] : ["Nötr / dengeli", ""];
  const bar = a => { const t = a.longUsd + a.shortUsd; const lp = a.longUsd / t * 100; return `<div style="display:flex;height:8px;border-radius:3px;overflow:hidden;min-width:90px"><span style="width:${lp}%;background:#16a34a"></span><span style="width:${100 - lp}%;background:#dc2626"></span></div>`; };
  el.innerHTML = `<div class="grid g4">
      ${stat("Genel yön", `<span class="${label[1]}">${label[0]}</span>`, `net ${b(N)} · %${n(Math.abs(r) * 100, 0)} ${N >= 0 ? "long" : "short"} ağırlıklı`)}
      ${stat("Toplam long", b(L), `${ag.reduce((s_, a) => s_ + a.nLong, 0)} pozisyon`, null, "pos")}
      ${stat("Toplam short", b(S), `${ag.reduce((s_, a) => s_ + a.nShort, 0)} pozisyon`, null, "neg")}
      ${stat("Hesap bazında", `${nL} net long / ${nS} net short`, `${tr.length} kazanan hesaptan`)}
    </div>
    <div class="grid g4 mt">${majors.map(a => { const t = a.longUsd + a.shortUsd, rr = a.netUsd / t; return `<div class="stat"><div class="k">${a.coin}</div><div class="v sm ${PA.cls(a.netUsd)}">${rr > 0.08 ? "Long" : rr < -0.08 ? "Short" : "Nötr"} ${b(Math.abs(a.netUsd))}</div><div class="d">L ${b(a.longUsd)} · S ${b(a.shortUsd)}</div>${bar(a)}</div>`; }).join("")}</div>
    <div class="scroll mt"><table class="compact"><tr><th>Coin</th><th class="r">Long</th><th class="r">Short</th><th class="r">Net</th><th>Dağılım</th><th class="r">Ort. giriş L / S</th><th class="r">Hesap L/S</th></tr>
      ${ag.slice(0, 15).map(a => `<tr><td><span class="coin">${PA.hlIcon(a.coin, 18)}<b>${esc(a.coin)}</b></span></td><td class="r pos">${b(a.longUsd)}</td><td class="r neg">${b(a.shortUsd)}</td><td class="r ${PA.cls(a.netUsd)}"><b>${b(a.netUsd)}</b></td><td>${bar(a)}</td>
        <td class="r sub">${a.avgEntryLong ? u(a.avgEntryLong) : "—"} / ${a.avgEntryShort ? u(a.avgEntryShort) : "—"}</td><td class="r">${a.nLong}/${a.nShort}</td></tr>`).join("")}</table></div>
    <p class="sub">Hyperliquid'de bu ay ve tüm zamanlarda kârda olan en büyük hesapların (hesap değeri ≥ 1 Mn $) tüm açık perp pozisyonları toplanır; 3 dakikada bir canlı yenilenir. Net long ağırlık kazanan "akıllı paranın" piyasaya genel olarak yükselişçi baktığını gösterir. Short'ların bir kısmı spot veya başka borsadaki pozisyonları korumak (hedge) için olabilir; tek başına sinyal sayma.</p>`;
  const at = $("#hyWMktAt"); if (at) at.textContent = PA.whalesAt?.() ? "canlı · " + new Date(PA.whalesAt()).toLocaleTimeString("tr-TR") : "günlük veri";
}
setInterval(() => { if (PA.curTab?.() === "hype" && !document.hidden) whaleMkt(); }, 30e3);
PA.views.hype = () => { header(); body(); whaleMkt(); PA.econRender?.("hype", $("#econ-hype")); mk.start(); mk.renderTape(); mk.renderBook(); };
setInterval(() => { if (PA.curTab?.() === "hype" && !document.hidden) header(); }, 3000);
})();
