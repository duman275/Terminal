/* Quantico – SPX6900 analiz: hedefe gelme olasılıkları, boğa piyasası görüşleri, destek/direnç,
   memecoinler içindeki konum, anlaşmazlık ve asimetrik getiri, canlı emir defteri (Hyperliquid + Bybit).
   Fiyat geçmişi: Hyperliquid günlük mumları (Aralık 2024'ten bu yana, tarayıcıdan canlı). */
"use strict";
(() => {
const { $, esc, M } = PA;
const X = PA.spx;
const A = PA.spxA = { candles: null, at: 0, targets: [0.35, 0.5, 0.75, 1, 1.5, 2.27, 3, 5], custom: null, book: { hl: null, by: { b: new Map(), a: new Map() } }, bookSrc: "hl", ws: {} };
const HZ = [30, 90, 180, 365];
const N = x => PA.normCdf(x);

async function loadCandles() {
  if (A.candles && Date.now() - A.at < 30 * 60e3) return A.candles;
  try { const d = await PA.getJSON("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "candleSnapshot", req: { coin: "SPX", interval: "1d", startTime: Date.parse("2023-01-01"), endTime: Date.now() } }) });
    A.candles = d.map(c => ({ t: c.t, o: +c.o, h: +c.h, l: +c.l, c: +c.c, v: +c.v * +c.c })); A.at = Date.now(); } catch { }
  return A.candles;
}

/* ---- istatistik ---- */
function stats(cs) {
  const r = []; for (let i = 1; i < cs.length; i++) r.push(Math.log(cs[i].c / cs[i - 1].c));
  const sd = a => { const m = a.reduce((s, x) => s + x, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
  const vol90 = sd(r.slice(-90)) * Math.sqrt(365), volAll = sd(r) * Math.sqrt(365);
  // boğa sürüklenmesi: geçmişteki 90 günlük log getirilerin üst çeyreği (iyi dönemlerin hızı), yıllığa çevrilmiş
  const r90 = []; for (let i = 90; i < cs.length; i++) r90.push(Math.log(cs[i].c / cs[i - 90].c)); r90.sort((x, y) => x - y);
  const q75 = r90.length > 30 ? r90[Math.floor(r90.length * 0.75)] : null;
  const bullMu = q75 != null ? q75 * 365 / 90 : null; const on = r90;
  return { vol90, volAll, bullMu, onDays: on.length, n: cs.length };
}
/* Geometrik Brown hareketinde fiyatın T içinde K'ya en az bir kez dokunma olasılığı (bariyer formülü) */
function touch(S, K, sig, T, nu) {
  if (!(sig > 0) || !(T > 0)) return null; const b = Math.log(K / S), s = sig * Math.sqrt(T);
  if (b >= 0) return N((-b + nu * T) / s) + Math.exp(2 * nu * b / (sig * sig)) * N((-b - nu * T) / s);
  return N((b - nu * T) / s) + Math.exp(2 * nu * b / (sig * sig)) * N((b + nu * T) / s);
}
/* Tarihten: herhangi bir günden başlayıp T gün içinde +k'ya dokunan pencerelerin oranı */
function empirical(cs, k, T) {
  let hit = 0, n = 0; for (let i = 0; i + T < cs.length; i++) { n++; const c0 = cs[i].c; let m = k >= 1 ? 0 : Infinity;
    for (let j = i + 1; j <= i + T; j++) m = k >= 1 ? Math.max(m, cs[j].h) : Math.min(m, cs[j].l);
    if (k >= 1 ? m >= c0 * k : m <= c0 * k) hit++; }
  return n >= 20 ? { p: hit / n, n } : null;
}
/* ---- destek / direnç ---- */
function levels(cs, px) {
  const W = 7, piv = [];
  for (let i = W; i < cs.length - W; i++) { const win = cs.slice(i - W, i + W + 1);
    if (cs[i].h === Math.max(...win.map(x => x.h))) piv.push({ p: cs[i].h, t: cs[i].t, k: "H" });
    if (cs[i].l === Math.min(...win.map(x => x.l))) piv.push({ p: cs[i].l, t: cs[i].t, k: "L" }); }
  const ath = cs.reduce((b, x) => x.h > b.h ? x : b, cs[0]); const lo = cs.slice(-365).reduce((b, x) => x.l < b.l ? x : b, cs[cs.length - 1]);
  piv.push({ p: ath.h, t: ath.t, k: "ATH" }, { p: lo.l, t: lo.t, k: "LOW" });
  const cl = []; piv.sort((a, b) => a.p - b.p);
  for (const p of piv) { const c = cl.find(c => Math.abs(Math.log(p.p / c.p)) < 0.06); if (c) { c.ps.push(p); c.p = Math.exp(c.ps.reduce((s, x) => s + Math.log(x.p), 0) / c.ps.length); } else cl.push({ p: p.p, ps: [p] }); }
  for (const c of cl) { c.touch = cs.filter(x => x.l <= c.p * 1.03 && x.h >= c.p * 0.97).length; c.last = Math.max(...c.ps.map(x => x.t)); c.ath = c.ps.some(x => x.k === "ATH"); c.vol = cs.filter(x => x.l <= c.p * 1.03 && x.h >= c.p * 0.97).reduce((s, x) => s + x.v, 0); }
  const sup = cl.filter(c => c.p < px * 0.995).sort((a, b) => b.p - a.p).slice(0, 4), res = cl.filter(c => c.p > px * 1.005).sort((a, b) => a.p - b.p).slice(0, 5);
  const s1 = sup[0]; const last14 = cs.slice(-14); const minClose = Math.min(...last14.map(x => x.c));
  const st = !s1 ? ["Yakında destek yok", "bad"] : px < s1.p ? ["Destek kırıldı", "bad"] : px / s1.p - 1 < 0.08 && minClose >= s1.p * 0.97 ? ["Destekte tutunuyor", "good"] : px / s1.p - 1 < 0.08 ? ["Desteği test ediyor", "warn"] : ["Desteğin üstünde", ""];
  return { sup, res, st, s1, ath };
}

/* ---------------- görünüm ---------------- */
async function renderAnalysis() {
  const cs = await loadCandles(); const el = $("#spxTarget"); if (!el) return;
  if (!cs?.length) { el.innerHTML = '<div class="sub">Fiyat geçmişi yüklenemedi.</div>'; return; }
  const px = X.px || cs[cs.length - 1].c; const st = stats(cs); const sig = st.vol90; const circ = M.spx?.market?.circ || 930987178;
  const nuN = -sig * sig / 2, nuB = st.bullMu != null ? st.bullMu - 0 : null;
  const tg = [...new Set([...A.targets, ...(A.custom ? [A.custom] : [])])].sort((a, b) => a - b).filter(k => k > px * 1.02);
  const I = M.intel?.spx || {};
  el.innerHTML = `<div class="row" style="align-items:flex-end"><div style="flex:0 1 180px"><label for="spxTg">Kendi hedefin ($)</label><input id="spxTg" type="number" step="any" placeholder="ör. 0.8" value="${A.custom || ""}"></div>
      <div class="sub" style="flex:1 1 300px">Fiyat ${PA.usd(px, 4)} · yıllık oynaklık %${PA.num(sig * 100, 0)} (90g) · ${st.n} günlük Hyperliquid geçmişi</div></div>
    <div class="scroll mt"><table><tr><th>Hedef</th><th class="r">Kat</th><th class="r">Piyasa değeri</th>${HZ.map(h => `<th class="r">${h === 365 ? "1 yıl" : h + " gün"}</th>`).join("")}</tr>${tg.map(k => {
      const cell = h => { const T = h / 365; const n = touch(px, k, sig, T, nuN), b = nuB != null ? touch(px, k, sig, T, nuB) : null, e = empirical(cs, k / px, h);
        return `<td class="r"><b>${p0(n)}</b><div class="sub">boğa ${p0(b)} · tarih ${e ? p0(e.p) : "—"}</div></td>`; };
      return `<tr class="${Math.abs(k - 2.27) < 0.01 ? "hl" : ""}"><td><b>${PA.usd(k, 2)}</b>${Math.abs(k - 2.27) < 0.01 ? ' <span class="pill">zirve</span>' : ""}</td><td class="r">${PA.num(k / px, 1)}x</td><td class="r">${PA.big(k * circ)}</td>${HZ.map(cell).join("")}</tr>`; }).join("")}</table></div>
    <p class="sub">Her hücre: <b>nötr</b> (beklenen getiri sıfır, gerçekleşen oynaklık), <b>boğa</b> (SPX'in geçmişteki iyi dönemlerinin hızı: 90 günlük getirilerin üst çeyreği ${PA.pct((Math.exp((st.bullMu || 0) * 90 / 365) - 1) * 100, 0)} / 90 gün), <b>tarih</b> (Aralık 2024'ten bu yana herhangi bir günden başlayıp bu sürede bu kata dokunan dönemlerin oranı; 2025 yükselişini içerdiği için iyimser). "Dokunma" olasılığıdır, o fiyatta kalma değil.</p>
    <h3 class="mt">Boğa piyasasında nereye gidebilir: görüşler</h3>
    <div class="scroll"><table><tr><th>Kaynak</th><th class="r">Hedef</th><th class="r">Piyasa değeri</th><th class="r">Kat</th><th>Değerlendirme</th></tr>${(I.targets || []).map(t => `<tr><td>${t.url ? `<a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.who)}</a>` : esc(t.who)}<div class="sub">${esc(t.when || "")}</div></td>
      <td class="r">${t.price ? PA.usd(t.price, 2) : "—"}</td><td class="r">${PA.big(t.mcap || (t.price ? t.price * circ : null))}</td><td class="r">${PA.num((t.price || t.mcap / circ) / px, 0)}x</td><td class="sub">${esc(t.note || "")}</td></tr>`).join("")}</table></div>
    <div id="spxBullBox" class="mt"></div>`;
  const peers = M.spx?.memes || []; const athMc = sym => { const m = peers.find(x => x.sym === sym); return m && m.athChg != null ? m.mcap / (1 + m.athChg / 100) : null; };
  const top = cs.reduce((b, x) => Math.max(b, x.h), 0);
  const ref = [["SPX önceki zirvesi", top * circ, "Temmuz 2025"], ["PEPE'nin zirve piyasa değeri", athMc("PEPE"), "memecoin boğasında 2. lig tavanı"], ["SHIB'in zirve piyasa değeri", athMc("SHIB"), "2021 boğası"],
    ["DOGE'un zirve piyasa değeri", athMc("DOGE"), "memecoin tavanı"], ["Murad: bu döngü", 100e9, "birincil kaynakla doğrulanmadı"]].filter(r => r[1]);
  const bull = `<div class="scroll"><table><tr><th>Boğa referansı</th><th class="r">Piyasa değeri</th><th class="r">SPX fiyatı</th><th class="r">Kat</th><th class="r">1 yılda dokunma (nötr / boğa / tarih)</th></tr>${ref.map(r => { const k = r[1] / circ;
      return `<tr><td>${esc(r[0])}<div class="sub">${esc(r[2])}</div></td><td class="r">${PA.big(r[1])}</td><td class="r">${PA.usd(k, 2)}</td><td class="r">${PA.num(k / px, 1)}x</td>
        <td class="r">${p0(touch(px, k, sig, 1, nuN))} / ${nuB != null ? p0(touch(px, k, sig, 1, nuB)) : "—"} / ${(() => { const e = empirical(cs, k / px, 365); return e ? p0(e.p) : "—"; })()}</td></tr>`; }).join("")}</table></div>
    <p class="sub">Boğa referansları: SPX'in kendi zirvesi ve büyük memecoinlerin önceki zirve piyasa değerleri (CoinGecko). Tahmin siteleri (algoritmik) 2027 için çoğunlukla 0,4–1,3 $ veriyor; bunlar analist görüşü değildir.</p>`;
  $("#spxBullBox").innerHTML = bull;
  renderSR(cs, px); renderMeme(px); renderAsym(cs, px, st);
}
const p0 = x => x == null || isNaN(x) ? "—" : "%" + (x * 100 < 1 && x > 0 ? (x * 100).toFixed(1) : Math.round(x * 100));

function renderSR(cs, px) {
  const el = $("#spxSR"); if (!el) return; const L = A.lv = levels(cs, px);
  const row = (c, kind) => `<tr><td><b>${PA.usd(c.p, 4)}</b>${c.ath ? ' <span class="pill">zirve</span>' : ""}</td><td class="r ${kind === "s" ? "neg" : "pos"}">${PA.pct((c.p / px - 1) * 100, 1)}</td><td class="r">${c.touch}</td><td class="r">${PA.big(c.vol)}</td><td class="r sub">${PA.fmtDate(new Date(c.last).toISOString().slice(0, 10))}</td></tr>`;
  el.innerHTML = `<div class="flex"><span class="pill ${L.st[1]}" style="font-size:14px">${L.st[0]}</span><span class="sub">en yakın destek ${L.s1 ? PA.usd(L.s1.p, 4) + " (" + PA.pct((L.s1.p / px - 1) * 100, 1) + ")" : "—"}</span></div>
    <div class="grid mt"><div><h3>Dirençler</h3><div class="scroll"><table><tr><th>Seviye</th><th class="r">Uzaklık</th><th class="r">Temas</th><th class="r">Hacim</th><th class="r">Son</th></tr>${L.res.map(c => row(c, "r")).join("")}</table></div></div>
      <div><h3>Destekler</h3><div class="scroll"><table><tr><th>Seviye</th><th class="r">Uzaklık</th><th class="r">Temas</th><th class="r">Hacim</th><th class="r">Son</th></tr>${L.sup.map(c => row(c, "s")).join("")}</table></div></div></div>
    <p class="sub">Seviyeler günlük mumlardaki dönüş noktalarından (±7 gün) %6 içinde kümelenerek bulunur. Temas: fiyatın seviyenin ±%3'üne girdiği gün sayısı; hacim: o günlerdeki Hyperliquid hacmi. "Tutunuyor": fiyat desteğin %8 içinde ve son 14 günde kapanış desteğin %3 altına inmedi.</p>`;
  PA.srLevels = PA.srLevels || {}; PA.srLevels.spx = [...L.sup.slice(0, 3).map((c, i) => ({ p: c.p, c: "#16a34a", l: "D" + (i + 1) })), ...L.res.slice(0, 3).map((c, i) => ({ p: c.p, c: "#dc2626", l: "R" + (i + 1) }))];
}

function renderMeme(px) {
  const el = $("#spxMeme"); const ms = (M.spx?.memes || []).filter(m => m.mcap); if (!el || !ms.length) return;
  const me = ms.find(m => m.id === "spx6900"); if (me) me.price = px;
  const rank = k => { const v = ms.filter(m => m[k] != null).sort((a, b) => b[k] - a[k]); const i = v.findIndex(m => m.id === "spx6900"); return i < 0 ? null : { i: i + 1, n: v.length, pct: 1 - i / (v.length - 1 || 1) }; };
  const med = k => PA.median(ms.map(m => m[k]).filter(x => x != null));
  const R = { chg7d: rank("chg7d"), chg30d: rank("chg30d"), chg1y: rank("chg1y"), athChg: rank("athChg") };
  const rs = me ? [["7 gün", "chg7d"], ["30 gün", "chg30d"], ["1 yıl", "chg1y"], ["Zirveden", "athChg"]].map(([l, k]) => `<div class="stat"><div class="k">${l}</div><div class="v sm ${PA.cls(me[k] - med(k))}">${PA.pct(me[k], 0)}</div><div class="d">memecoin medyanı ${PA.pct(med(k), 0)} · ${R[k] ? `${R[k].i}/${R[k].n}. sıra` : ""}</div></div>`).join("") : "";
  const strong = me ? [me.chg7d - med("chg7d"), me.chg30d - med("chg30d"), me.chg1y - med("chg1y")].filter(x => x > 0).length : 0;
  el.innerHTML = `<div class="grid g4">${rs}</div>
    <p class="mt"><b>${strong >= 2 ? "SPX memecoinlerden güçlü" : strong === 1 ? "SPX memecoin ortalamasına yakın" : "SPX memecoinlerden zayıf"}:</b> son 7 gün, 30 gün ve 1 yılın ${strong}'${strong === 1 ? "inde" : "sinde"} medyanın üstünde. Piyasa değeri sırası ${ms.findIndex(m => m.id === "spx6900") + 1}/${ms.length}.</p>
    <details class="mt"><summary class="sub">En büyük ${ms.length} memecoin</summary><div class="scroll mt"><table><tr><th>Coin</th><th class="r">Piyasa değeri</th><th class="r">7g</th><th class="r">30g</th><th class="r">1y</th><th class="r">Zirveden</th></tr>${ms.map(m => `<tr class="${m.id === "spx6900" ? "hl" : ""}">
      <td><span class="coin">${m.img ? `<img src="${esc(m.img)}" alt="" width="16" height="16" loading="lazy">` : ""}<b>${esc(m.sym)}</b></span></td><td class="r">${PA.big(m.mcap)}</td><td class="r ${PA.cls(m.chg7d)}">${PA.pct(m.chg7d, 0)}</td><td class="r ${PA.cls(m.chg30d)}">${PA.pct(m.chg30d, 0)}</td><td class="r ${PA.cls(m.chg1y)}">${PA.pct(m.chg1y, 0)}</td><td class="r">${PA.pct(m.athChg, 0)}</td></tr>`).join("")}</table></div></details>`;
}

function renderAsym(cs, px, st) {
  const el = $("#spxAsym"); if (!el) return; const L = A.lv; const D = M.spx || {}; const dh = D.diamond || {}; const I = M.intel?.spx; const f = X.flow?.f;
  
  const dn = L?.s1 ? L.s1.p * 0.97 : px * 0.7; const up1 = L?.res?.[0]?.p || px * 1.3; const up2 = L?.res?.[2]?.p || L?.res?.[1]?.p || px * 2;
  const first = U => Math.log(px / dn) / Math.log(U / dn);   // sürüklenmesiz log fiyatta: stoptan önce U'ya gelme olasılığı
  const pUp1 = first(up1), pUp2 = first(up2);
  const rr = (up1 - px) / (px - dn), rr2 = (up2 - px) / (px - dn);
  const ev1 = pUp1 * (up1 / px - 1) - (1 - pUp1) * (1 - dn / px), ev2 = pUp2 * (up2 / px - 1) - (1 - pUp2) * (1 - dn / px);
  const ev = Math.max(ev1, ev2);
  const cons = []; // anlaşmazlık: güçlü eller vs zayıf duygu/fiyat
  const conv = dh.n ? dh.noSell180 / dh.n : null; const mood = I?.score; const trend = (px / cs[Math.max(0, cs.length - 30)].c - 1) * 100;
  if (conv != null) cons.push(["Tutucu inancı", conv > 0.6 ? 1 : 0, `En büyük ${dh.n} cüzdanın %${Math.round(conv * 100)}'i 180 gündür satmadı`]);
  if (mood != null) cons.push(["Topluluk havası", mood < 0 ? 1 : mood > 0.4 ? -1 : 0, `${esc(I.label)} (skor ${mood})`]);
  cons.push(["Fiyat eğilimi (30g)", trend < -15 ? 1 : trend > 30 ? -1 : 0, `${PA.pct(trend, 0)}; düşüşte satan azalır`]);
  if (L?.st) cons.push(["Destek", L.st[1] === "good" ? 1 : L.st[1] === "bad" ? -1 : 0, L.st[0]]);
  if (D.exchanges?.chg != null) cons.push(["Borsa bakiyesi", Math.abs(D.exchanges.chg) <= 5e5 ? 0 : D.exchanges.chg < 0 ? 1 : -1, Math.abs(D.exchanges.chg) <= 5e5 ? "yatay" : D.exchanges.chg < 0 ? "borsalardan çıkış" : "borsalara giriş"]);
  if (f?.h24) cons.push(["DEX alış/satış (24s)", f.h24.b > f.h24.s * 1.1 ? 1 : f.h24.s > f.h24.b * 1.1 ? -1 : 0, `${f.h24.b} alış / ${f.h24.s} satış`]);
  cons.push(["Murad", (D.murad?.wallets || []).every(w => !w.lastOut || w.balance < 1e5) ? 1 : 0, "SPX tutan cüzdanlarda hiç satış yok"]);
  const score = cons.reduce((s, c) => s + c[1], 0);
  const asym = score >= 3 && Math.max(rr, rr2) >= 2 && ev > 0;
  el.innerHTML = `<div class="grid g4">
    <div class="stat"><div class="k">Risk / ödül</div><div class="v sm ${rr >= 2 ? "pos" : rr < 1 ? "neg" : ""}">${PA.num(rr, 1)} : 1</div><div class="d">stop ${PA.usd(dn, 4)} (${PA.pct((dn / px - 1) * 100, 0)}) · hedef ${PA.usd(up1, 3)} (${PA.pct((up1 / px - 1) * 100, 0)})</div></div>
    <div class="stat"><div class="k">Stoptan önce hedefe</div><div class="v sm">1. hedef ${p0(pUp1)}</div><div class="d">3. direnç ${PA.usd(up2, 3)} (${PA.pct((up2 / px - 1) * 100, 0)}, R/Ö ${PA.num(rr2, 1)}): ${p0(pUp2)}</div></div>
    <div class="stat"><div class="k">İşlem başı beklenen getiri</div><div class="v sm ${PA.cls(ev)}">${PA.pct(ev * 100, 1)}</div><div class="d">1. hedef ${PA.pct(ev1 * 100, 1)} · 3. direnç ${PA.pct(ev2 * 100, 1)}</div></div>
    <div class="stat"><div class="k">Anlaşmazlık skoru</div><div class="v sm ${score >= 3 ? "pos" : score <= -1 ? "neg" : ""}">${score > 0 ? "+" : ""}${score} / ${cons.length}</div><div class="d">${asym ? "Asimetrik kurulum" : score >= 2 ? "Kısmen asimetrik" : "Asimetri zayıf"}</div></div></div>
    <div class="scroll mt"><table>${cons.map(c => `<tr><td>${c[0]}</td><td><span class="pill ${c[1] > 0 ? "good" : c[1] < 0 ? "bad" : ""}">${c[1] > 0 ? "lehine" : c[1] < 0 ? "aleyhine" : "nötr"}</span></td><td class="sub">${c[2]}</td></tr>`).join("")}</table></div>
    <p class="mt">${asym ? "<b>Fiyat ve duygu zayıfken güçlü eller satmıyor; destek tutuyor ve ödül riskin iki katından fazla.</b> Bu tür anlaşmazlıklar tarihsel olarak asimetrik getiri fırsatı yaratır, ama memecoinde destek kırılırsa düşüş hızlıdır: stop seviyesine uy ve pozisyonu küçük tut."
      : score >= 2 ? "Bazı göstergeler kalabalığa karşı (contrarian) fırsata işaret ediyor ama hepsi aynı yönde değil. Kademeli alım ve desteğin altında stop daha uygun."
      : "Şu an belirgin bir anlaşmazlık yok; asimetrik getiri için destek testi, borsalardan çıkış ya da duygu dibi gibi bir tetik beklemek daha iyi."}</p>
    <p class="sub">Anlaşmazlık skoru: kalabalığın (fiyat, duygu) karamsar ama güçlü ellerin (uzun süre tutanlar, Murad, borsadan çıkış) iyimser olduğu durumları sayar. Stop: en yakın desteğin %3 altı; hedefler: en yakın 1. ve 3. direnç. "Stoptan önce hedefe": sürüklenmesiz fiyatta iki bariyerden hangisine önce değileceği (ln(fiyat/stop) ÷ ln(hedef/stop)); yukarı yönlü bir eğilim varsayılmaz. Yatırım tavsiyesi değildir.</p>`;
}

/* ---------------- canlı emir defteri ---------------- */
function bookWS() {
  if (!A.ws.hl || A.ws.hl.readyState > 1) try { const ws = A.ws.hl = new WebSocket("wss://api.hyperliquid.xyz/ws");
    ws.onopen = () => ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "l2Book", coin: "SPX", fast: true } }));
    ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.channel !== "l2Book") return;
      const [b, a] = m.data.levels; A.book.hl = { b: b.map(x => [+x.px, +x.sz, x.n]), a: a.map(x => [+x.px, +x.sz, x.n]), t: m.data.time }; tickBook(); };
    ws.onclose = () => { A.book.hl = null; if (PA.curTab?.() === "spx" && !document.hidden) setTimeout(bookWS, 4000); };
  } catch { }
  if ((!A.ws.by || A.ws.by.readyState > 1) && (A.byFails || 0) < 4) try { const ws = A.ws.by = new WebSocket("wss://stream.bybit.com/v5/public/spot");
    ws.onopen = () => { ws.send(JSON.stringify({ op: "subscribe", args: ["orderbook.50.SPXUSDT"] })); A.byPing = setInterval(() => { try { ws.send('{"op":"ping"}'); } catch { } }, 20000); };
    ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (!String(m.topic || "").startsWith("orderbook")) return;
      const B = A.book.by; if (m.type === "snapshot") { B.b.clear(); B.a.clear(); }
      for (const [p, s] of m.data.b || []) +s ? B.b.set(p, +s) : B.b.delete(p);
      for (const [p, s] of m.data.a || []) +s ? B.a.set(p, +s) : B.a.delete(p);
      B.ok = true; B.t = m.ts; tickBook(); };
    ws.onclose = () => { clearInterval(A.byPing); A.book.by.ok = false; A.byFails = (A.byFails || 0) + 1; if (PA.curTab?.() === "spx" && !document.hidden) setTimeout(bookWS, 8000); };
    ws.onerror = () => { try { ws.close(); } catch { } };
  } catch { }
}
let braf = 0, blast = 0; const tickBook = () => { if (braf || Date.now() - blast < 400) return; braf = requestAnimationFrame(() => { braf = 0; blast = Date.now(); renderBook(); }); };
async function pollWide() {
  if (PA.curTab?.() !== "spx" || document.hidden) return;
  try { const d = await PA.getJSON("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "l2Book", coin: "SPX", nSigFigs: 3 }) });
    A.wide = { b: d.levels[0].map(x => [+x.px, +x.sz]), a: d.levels[1].map(x => [+x.px, +x.sz]) }; } catch { }
}
setInterval(pollWide, 3000);
function curBook() {
  if (A.bookSrc === "by" && A.book.by.ok) { const B = A.book.by; return { b: [...B.b].map(([p, s]) => [+p, s]).sort((x, y) => y[0] - x[0]), a: [...B.a].map(([p, s]) => [+p, s]).sort((x, y) => x[0] - y[0]), src: "Bybit spot" }; }
  if (A.book.hl) return { ...A.book.hl, src: "Hyperliquid perp" };
  return null;
}
function renderBook() {
  const el = $("#spxBook"); if (!el || PA.curTab?.() !== "spx") return; const B = curBook();
  const tabs = `<div class="seg seg-sm"><button data-spxbk="hl" class="${A.bookSrc === "hl" ? "on" : ""}">Hyperliquid ${A.book.hl ? "●" : "○"}</button><button data-spxbk="by" class="${A.bookSrc === "by" ? "on" : ""}">Bybit ${A.book.by.ok ? "●" : "○"}</button></div>`;
  if (!B) { el.innerHTML = tabs + '<p class="sub mt">Emir defterine bağlanılıyor…</p>'; return; }
  const bid = B.b[0]?.[0], ask = B.a[0]?.[0], mid = (bid + ask) / 2; const spread = (ask - bid) / mid * 100;
  const W = A.bookSrc === "by" ? B : (A.wide || B);   // derinlik için geniş aralıklı defter
  const depth = (side, pct) => side.filter(([p]) => Math.abs(p / mid - 1) <= pct / 100).reduce((s, [p, q]) => s + p * q, 0);
  const d = [0.5, 1, 2, 5].map(p => ({ p, b: depth(W.b, p), a: depth(W.a, p) }));
  const rows = 12; const bs = B.b.slice(0, rows), as = B.a.slice(0, rows); const mx = Math.max(...bs.map(x => x[0] * x[1]), ...as.map(x => x[0] * x[1]), 1);
  const wall = side => side.slice(0, 40).reduce((b, x) => x[0] * x[1] > (b?.[0] * b?.[1] || 0) ? x : b, null);
  const wb = wall(W.b), wa = wall(W.a);
  const lvl = (x, cls) => `<tr><td class="mono ${cls}">${x[0].toFixed(5)}</td><td class="r">${PA.num(x[1], 0)}</td><td class="r" style="position:relative"><span style="position:absolute;inset:2px 0;${cls === "pos" ? "right" : "right"}:0;width:${(x[0] * x[1] / mx * 100).toFixed(0)}%;background:color-mix(in srgb, var(--${cls === "pos" ? "good" : "bad"}) 22%, transparent);border-radius:3px"></span><span style="position:relative">${PA.big(x[0] * x[1])}</span></td></tr>`;
  el.innerHTML = `<div class="flex">${tabs}<span class="sub">${esc(B.src)} · orta ${PA.usd(mid, 5)} · makas %${PA.num(spread, 3)}</span></div>
    <div class="grid g4 mt">${d.map(x => { const t = x.b + x.a; const im = t ? (x.b - x.a) / t * 100 : 0;
      return `<div class="stat"><div class="k">±%${x.p} derinlik</div><div class="v sm ${PA.cls(im)}">${im >= 0 ? "Alış" : "Satış"} ağır %${PA.num(Math.abs(im), 0)}</div><div class="d">alış ${PA.big(x.b)} · satış ${PA.big(x.a)}</div></div>`; }).join("")}</div>
    <div class="grid mt"><div><h3>Alış emirleri</h3><table class="compact">${bs.map(x => lvl(x, "pos")).join("")}</table></div><div><h3>Satış emirleri</h3><table class="compact">${as.map(x => lvl(x, "neg")).join("")}</table></div></div>
    <p class="sub">En büyük alış duvarı ${wb ? `${PA.usd(wb[0], 5)} (${PA.big(wb[0] * wb[1])})` : "—"} · en büyük satış duvarı ${wa ? `${PA.usd(wa[0], 5)} (${PA.big(wa[0] * wa[1])})` : "—"}. Emir defteri anlık güncellenir; duvarlar iptal edilebilir (spoofing), tek başına sinyal sayma.</p>`;
}
function stopBook() { for (const k of Object.keys(A.ws)) { try { A.ws[k].onclose = null; A.ws[k].close(); } catch { } } A.ws = {}; A.book.hl = null; A.book.by.ok = false; }
document.addEventListener("visibilitychange", () => { if (document.hidden) stopBook(); else if (PA.curTab?.() === "spx") bookWS(); });
setInterval(() => { if (PA.curTab?.() !== "spx" && Object.keys(A.ws).length) stopBook(); }, 10000);
document.addEventListener("click", e => { const b = e.target.closest("[data-spxbk]"); if (b) { A.bookSrc = b.dataset.spxbk; renderBook(); } });
document.addEventListener("change", e => { if (e.target.id === "spxTg") { A.custom = PA.parseNum(e.target.value) || null; renderAnalysis(); } });

const base = PA.views.spx;
PA.views.spx = () => { base(); renderAnalysis(); bookWS(); pollWide(); renderBook(); };
})();
