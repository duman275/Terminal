/* Cyra · portföy anlatımı (yalnızca sahibin cihazında, cyraworld.js'den sonra; PA.cyraPf):
   "portföyüm bu hafta nasıl", "bu ay portföyüm", "portföyümü anlat", "portföyüm neden düştü" →
   gerçek kayıt (bu cihazın S.pfHist / S.pfHistI kaydı) + fiyat etkisi (bugünkü varlıklar × Hyperliquid mumları), varlık başına katkı,
   BTC ile kıyas, en iyi / en kötü gün, en derin düşüş, para giriş/çıkışı farkı; sohbette küçük grafik ve katkı çubukları, sesli özet.
   Hepsi cihazda hesaplanır; portföy değerleri hiçbir sunucuya gitmez (yalnızca herkese açık mum verisi istenir). Sesli okumada kişisel sayılır. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { esc, S } = PA, st = K.st, norm = K.norm;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const D1 = 864e5, H1 = 36e5;
const usd = x => x == null || !isFinite(x) ? "—" : (x < 0 ? "−" : "") + PA.num(Math.abs(x), Math.abs(x) >= 100 ? 0 : 2) + " $";
const sg = x => x == null || !isFinite(x) ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + usd(Math.abs(x));
const pc = (v, d = 1) => v == null || !isFinite(v) ? "—" : (v >= 0 ? "+" : "−") + "%" + PA.num(Math.abs(v), d);
const cl = v => v == null ? "" : v >= 0 ? "up" : "dn";
const chip = (l, q) => `<button type="button" class="btn sm cyact" data-cyq="${esc(q)}">${esc(l)}</button>`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const withT = (p, ms) => Promise.race([p, sleep(ms).then(() => null)]);
const fd = t => new Date(t).toLocaleDateString("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
const HOLD = () => { try { const h = PA.recommend?.()?.h; if (h?.rows) return h; } catch { } return null; };

/* aralık: [süre, mum aralığı, etiket, "bu …" ifadesi] */
const RNG = { gun: [D1, "1h", "son 24 saat", "bugün"], hafta: [7 * D1, "4h", "son 7 gün", "bu hafta"], ay: [30 * D1, "1d", "son 30 gün", "bu ay"], yil: [365 * D1, "1d", "son 1 yıl", "bu yıl"] };
const rngOf = n => /(bugun|24 ?saat|gunluk|bu gun|dun)/.test(n) ? "gun" : /(bu ay|aylik|30 gun|son ay|1 ay)/.test(n) ? "ay" : /(bu yil|yillik|1 yil|son yil|12 ay|yilbasi)/.test(n) ? "yil" : "hafta";

/* ---------- fiyat geçmişi (Hyperliquid mumları; 10 dk önbellek) ---------- */
const CC = new Map();
async function candles(coin, iv, start) {
  const k = coin + "|" + iv + "|" + Math.floor(start / (10 * 60e3)); const c = CC.get(k); if (c && Date.now() - c.at < 10 * 60e3) return c.p;
  const p = (async () => { try { const r = await PA.hlx.info({ type: "candleSnapshot", req: { coin, interval: iv, startTime: start, endTime: Date.now() } });
      return Array.isArray(r) && r.length > 1 ? r.map(x => [+x.t, +x.c]) : null; } catch { return null; } })();
  CC.set(k, { at: Date.now(), p }); p.then(v => { if (!v) CC.delete(k); }); if (CC.size > 200) CC.delete(CC.keys().next().value); return p; }
/* Hyperliquid kontrat adayları (borsa listesi gelmişse ona göre süzülür; gelmemişse mum isteği dener) */
function hlCands(r, coins) {
  const s = String(r.sym || "").toUpperCase().replace(/\.IS$/, ""), has = c => !coins || !!coins[c];
  if (!s || r.cat === "stable" || r.kind === "bist" || r.kind === "option" || !/^[A-Z0-9]{1,12}$/.test(s)) return [];
  if (r.kind === "us") return has("xyz:" + s) ? [["xyz:" + s, 1]] : [];
  return [[s, 1], ["k" + s, 1 / 1000]].filter(([c]) => has(c) && (!coins || !coins[c].dex)); }

/* ---------- ana hesap ---------- */
async function perf(rk = "hafta") {
  const h = HOLD(); if (!h || !(h.total > 0)) return null;
  const [len, iv, lbl, bu] = RNG[rk] || RNG.hafta, now = Date.now(), t0 = now - len;
  const rows = h.rows.filter(r => r.value > 0 && r.kind !== "option").sort((a, b) => b.value - a.value);
  const meta = await withT(PA.hlx?.meta?.().catch(() => null), 6000); const coins = meta?.coins || null;
  const top = rows.slice(0, 18);
  const ser = await Promise.all(top.map(async r => { let pts = null, m = null;
    for (const cd of hlCands(r, coins)) { pts = await withT(candles(cd[0], iv, t0), 9000); if (pts) { m = cd; break; } }
    if (!pts) return { r, pts: null };
    pts = pts.map(([t, v]) => [t, v * m[1]]); if (r.price > 0) { const f = r.price / pts[pts.length - 1][1]; if (f > 0.5 && f < 2) pts = pts.map(([t, v]) => [t, v * f]); }
    return { r, pts }; }));
  /* varlık başına katkı: bugünkü miktar × fiyat değişimi */
  const con = []; let price = 0, covered = 0;
  for (const { r, pts } of ser) { let ch = null;
    if (pts && pts[0][0] <= t0 + len * 0.25) ch = (pts[pts.length - 1][1] / pts[0][1] - 1) * 100;
    else if (rk === "gun" && r.chg != null && isFinite(r.chg)) ch = +r.chg;
    if (r.cat === "stable") ch = 0;
    if (ch == null || !isFinite(ch)) continue; const d = ch <= -99.9 ? r.value : r.value - r.value / (1 + ch / 100); price += d; covered += r.value;
    if (r.cat !== "stable") con.push({ sym: String(r.sym || "").toUpperCase().replace(/\.IS$/, ""), ch, d, v: r.value }); }
  con.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const miss = rows.filter(r => r.cat !== "stable" && !con.some(c => c.sym === String(r.sym || "").toUpperCase().replace(/\.IS$/, ""))).map(r => String(r.sym).toUpperCase());
  /* gerçek kayıt (bu cihaz) */
  const src = len <= 7 * D1 ? (S.pfHistI || []).map(([t, v]) => [t, v]) : (S.pfHist || []).map(([d, v]) => [Date.parse(d + "T00:00:00Z"), v]);
  let rec = src.filter(p => p[0] >= t0 - (len > 7 * D1 ? D1 : 0)); if (rec.length) rec.push([now, h.total]);
  const recOk = rec.length >= 3 && rec[0][0] <= t0 + len * 0.35;
  /* grafik: kayıt yoksa simülasyon */
  let curve = recOk ? rec : null, sim = false;
  if (!curve) { const ok = ser.filter(s => s.pts && s.pts[0][0] <= t0 + len * 0.25); if (ok.length) { sim = true;
      const step = len <= D1 ? H1 : len <= 7 * D1 ? 4 * H1 : D1, flat = h.total - ok.reduce((s, x) => s + x.r.value, 0); curve = [];
      for (let t = Math.ceil(t0 / step) * step; t < now; t += step) { let v = flat; for (const s of ok) { let p = s.pts[0][1]; for (const q of s.pts) { if (q[0] > t) break; p = q[1]; } v += p * (s.r.amt || (s.r.price ? s.r.value / s.r.price : 0)); } curve.push([t, v]); }
      curve.push([now, h.total]); } }
  const v0 = recOk ? rec[0][1] : curve ? curve[0][1] : h.total - price, v1 = h.total, real = v1 - v0, realP = v0 > 0 ? real / v0 * 100 : null;
  /* en iyi / en kötü gün, en derin düşüş (gerçek kayıttan) */
  let best = null, worst = null, dd = 0;
  if (curve && curve.length >= 3) { let pk = curve[0][1]; for (const [, v] of curve) { pk = Math.max(pk, v); dd = Math.min(dd, pk > 0 ? (v / pk - 1) * 100 : 0); } }
  if (recOk && len > D1) { const daily = (S.pfHist || []).map(([d, v]) => [Date.parse(d + "T00:00:00Z"), v]).filter(p => p[0] >= t0 - D1);
    for (let i = 1; i < daily.length; i++) { const d = daily[i][1] - daily[i - 1][1]; const o = { t: daily[i][0], d, p: daily[i - 1][1] > 0 ? d / daily[i - 1][1] * 100 : 0 };
      if (!best || d > best.d) best = o; if (!worst || d < worst.d) worst = o; } }
  /* BTC kıyası */
  let btc = null; try { const p = await withT(candles("BTC", iv, t0), 8000); if (p && p[0][0] <= t0 + len * 0.25) btc = (p[p.length - 1][1] / p[0][1] - 1) * 100; } catch { }
  const priceP = v1 - price > 0 ? price / (v1 - price) * 100 : null;
  return { rk, lbl, bu, total: v1, v0, real, realP, recOk, sim, price, priceP, flow: recOk ? real - price : null, con, miss, covered, best, worst, dd, btc, curve, nRec: rec.length,
    stab: rows.filter(r => r.cat === "stable").reduce((s, r) => s + r.value, 0) / v1 * 100 }; }

/* ---------- görsel ---------- */
function spark(pts) { if (!pts || pts.length < 2) return ""; const W = 280, Hh = 64, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = xs[0], x1 = xs[xs.length - 1], lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * 0.1 || hi * 0.01 || 1;
  const X = x => 2 + (x - x0) / (x1 - x0 || 1) * (W - 4), Y = y => 4 + (1 - (y - lo + pad) / (hi - lo + 2 * pad)) * (Hh - 8);
  const path = pts.map(p => X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" "), col = ys[ys.length - 1] >= ys[0] ? "var(--good)" : "var(--bad)";
  return `<svg class="cypfsp" viewBox="0 0 ${W} ${Hh}" width="100%" height="${Hh}" role="img" aria-label="Portföy değeri"><polygon points="${X(x0).toFixed(1)},${Hh} ${path} ${X(x1).toFixed(1)},${Hh}" fill="${col}" opacity=".12"/><polyline fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" points="${path}"/></svg>`; }
function bars(con) { const top = con.slice(0, 6); if (!top.length) return ""; const mx = Math.max(...top.map(c => Math.abs(c.d))) || 1;
  return `<div class="cypfb">${top.map(c => `<div class="cypfr"><span class="n">${esc(c.sym)}</span><span class="bw"><i class="${c.d >= 0 ? "up" : "dn"}" style="width:${Math.max(3, Math.abs(c.d) / mx * 100).toFixed(0)}%"></i></span><span class="${cl(c.d)} v">${esc(sg(c.d))}</span><span class="sub p">${esc(pc(c.ch))}</span></div>`).join("")}</div>`; }

/* ---------- anlatım ---------- */
function tell(P) {
  const L = [], V = [], who = st.name ? ", " + st.name : "";
  const up = P.real >= 0, cap = P.bu[0].toUpperCase() + P.bu.slice(1);
  if (P.recOk) { L.push(`${cap} (${P.lbl}) portföyün <b>${usd(P.v0)}</b>'dan <b>${usd(P.total)}</b>'a ${up ? "çıktı" : "indi"}: <span class="${cl(P.real)}"><b>${sg(P.real)}</b> (${pc(P.realP)})</span>.`);
    V.push(`${cap} portföyün yüzde ${PA.num(Math.abs(P.realP || 0), 1)} ${up ? "arttı" : "azaldı"}, ${up ? "artı" : "eksi"} ${PA.num(Math.abs(P.real), 0)} dolar.`); }
  else if (P.covered < P.total * 0.3 || !P.con.length) { L.push(`Portföyün şu an <b>${usd(P.total)}</b>. ${esc(P.lbl)} için ne cihazda yeterli kayıt var ne de varlıklarının fiyat geçmişine ulaşabildim; biraz sonra yeniden sorarsan tekrar denerim.`);
    V.push(`Bu aralık için yeterli veri bulamadım.`); }
  else { L.push(`Bugünkü varlıklarını ${P.lbl} boyunca tutsaydın portföyün <span class="${cl(P.price)}"><b>${sg(P.price)}</b> (${pc(P.priceP)})</span> ${P.price >= 0 ? "kazandırırdı" : "kaybettirirdi"}; şu an <b>${usd(P.total)}</b>.`);
    V.push(`${cap} fiyat hareketleri portföyüne ${P.price >= 0 ? "artı" : "eksi"} ${PA.num(Math.abs(P.price), 0)} dolar, yüzde ${PA.num(Math.abs(P.priceP || 0), 1)} etki etti.`); }
  if (P.recOk && P.flow != null && P.covered >= P.total * 0.6 && Math.abs(P.flow) > Math.max(5, P.total * 0.02)) { L.push(`Bunun ${sg(P.price)}'ı fiyat hareketinden; kalan <b>${sg(P.flow)}</b> para giriş/çıkışı, alım-satım ya da yeni eklenen varlıklardan.`);
    V.push(`Bunun ${PA.num(Math.abs(P.price), 0)} doları fiyat hareketinden, kalanı para giriş çıkışı ya da alım satımdan.`); }
  const pos = P.con.filter(c => c.d > 0), neg = P.con.filter(c => c.d < 0);
  if (pos.length) { L.push(`En çok kazandıran: ${pos.slice(0, 3).map(c => `<b>${esc(c.sym)}</b> <span class="up">${sg(c.d)}</span> (${pc(c.ch)})`).join(", ")}.`); V.push(`En çok kazandıran ${pos[0].sym}, yüzde ${PA.num(Math.abs(pos[0].ch), 1)}.`); }
  if (neg.length) { L.push(`En çok kaybettiren: ${neg.slice(0, 3).map(c => `<b>${esc(c.sym)}</b> <span class="dn">${sg(c.d)}</span> (${pc(c.ch)})`).join(", ")}.`); V.push(`En çok kaybettiren ${neg[0].sym}, yüzde ${PA.num(Math.abs(neg[0].ch), 1)}.`); }
  const tot = P.con.reduce((s, c) => s + Math.abs(c.d), 0); if (P.con[0] && tot > 0 && Math.abs(P.con[0].d) / tot > 0.6 && P.con.length > 1) { const s = Math.abs(P.con[0].d) / tot * 100;
    L.push(`Hareketin %${PA.num(s, 0)}'i tek varlıktan (${esc(P.con[0].sym)}) geldi: portföyün büyük ölçüde onun yönüne bağlı.`); V.push(`Hareketin büyük kısmı ${P.con[0].sym}'den geldi.`); }
  const my = P.recOk ? P.realP : P.priceP;
  if (P.btc != null && my != null) { const df = my - P.btc; L.push(`Aynı sürede BTC ${pc(P.btc)}; sen BTC'den <b>${PA.num(Math.abs(df), 1)} puan ${df >= 0 ? "iyi" : "kötü"}</b> gittin${P.stab > 25 ? ` (portföyünün %${PA.num(P.stab, 0)}'i stabil parada, bu hem düşüşü hem yükselişi yumuşatır)` : ""}.`);
    V.push(`Bitkoin aynı sürede yüzde ${PA.num(Math.abs(P.btc), 1)} ${P.btc >= 0 ? "yükseldi" : "düştü"}; sen ondan ${PA.num(Math.abs(df), 1)} puan ${df >= 0 ? "iyi" : "kötü"} gittin.`); }
  if (P.best && P.worst && P.best !== P.worst) L.push(`En iyi gün ${fd(P.best.t)} <span class="up">${sg(P.best.d)}</span>, en kötü gün ${fd(P.worst.t)} <span class="dn">${sg(P.worst.d)}</span> (UTC).`);
  if (P.dd < -3) { L.push(`Aralıktaki en yüksek değerden en derin düşüş: <span class="dn">%${PA.num(Math.abs(P.dd), 1)}</span>.`); V.push(`En yüksek seviyeden en derin düşüş yüzde ${PA.num(Math.abs(P.dd), 1)}.`); }
  /* yorum */
  let yorum;
  if (my == null) yorum = "";
  else if (P.btc != null && my > P.btc + 2 && my > 0) yorum = "Piyasanın önündesin; kazandıranların payı büyüdüyse kârın bir kısmını almayı ya da dağılımı yeniden dengelemeyi düşünebilirsin.";
  else if (P.btc != null && my < P.btc - 2) yorum = "Piyasanın gerisinde kaldın; kaybettirenler hâlâ büyük pay tutuyorsa onlara neden sahip olduğunu bir kez daha gözden geçirmek iyi olur.";
  else if (my < -5) yorum = "Sert bir dönem; acele satış yerine planındaki seviyelere bak, gerekirse risk taramasını yapayım.";
  else if (my > 5) yorum = "Güzel bir dönem geçirdin; bu tempoda heyecana kapılmamak lazım.";
  else yorum = "Sakin bir dönem; büyük bir değişiklik gerektirmiyor.";
  if (yorum) { L.push(`<i>${esc(yorum)}</i>`); V.push(yorum); }
  const note = [];
  if (!P.recOk) note.push(P.nRec >= 2 ? "Bu aralık için cihazdaki gerçek kayıt yetersiz, grafik bugünkü varlıklarla yapılan simülasyon." : "Gerçek değer kaydı zamanla birikecek (uygulama açıkken bu cihazda); şimdilik grafik bugünkü varlıklarla simülasyon.");
  if (P.miss.length) note.push(`Fiyat geçmişi bulunamayıp hesaba katılmayanlar: ${P.miss.slice(0, 8).map(esc).join(", ")}${P.miss.length > 8 ? "…" : ""}.`);
  const html = `📈 <b>Portföy · ${esc(P.lbl)}</b>${nm()}<br>${spark(P.curve)}${P.curve ? `<div class="sub">${P.sim ? "simülasyon" : "gerçek kayıt"} · ${esc(fd(P.curve[0][0]))} → bugün (UTC)</div>` : ""}${L.join("<br>")}${bars(P.con)}` +
    (note.length ? `<div class="sub">${note.join(" ")}</div>` : "") +
    `<br>${["gun", "hafta", "ay", "yil"].filter(k => k !== P.rk).map(k => chip(RNG[k][2], "portföyüm " + RNG[k][3] + " nasıl")).join(" ")} ${K.act ? K.act("Portföy sekmesi", "go:portfoy") : ""} ${chip("Risk taraması", "risk taraması")}`;
  return { html, voice: `Portföy özetin${who}. ` + V.join(" ") }; }

async function run(rk, voice) {
  K.add("a", "Portföyünün grafiğine bakıyorum…");
  let P = null; try { P = await perf(rk); } catch { }
  if (!P) { K.add("a", `Portföyünde kayıtlı varlık görmüyorum${nm()}. Portföy sekmesinden varlık ekleyebilir ya da Cüzdanlar'da cüzdanını taratabilirsin.`); return true; }
  const o = tell(P); K.add("a", o.html);
  if (voice || st.sayAll) try { if (st.voice !== "kapali" || voice) PA.cyraSay?.([{ t: o.voice, p: true }]); } catch { }
  return true; }

/* ---------- komutlar ---------- */
const PF = /(portfoy|varliklarim|birikimim|param)/;
K.HOOKS.unshift(async (q, n) => {
  if (!PF.test(n)) return false;
  const perfQ = /(bu hafta|bu ay|bu yil|bugun|haftalik|aylik|yillik|son \d+|performans|grafig|anlat|kazandir|kaybettir|kazandim|kaybettim|neden (dus|yuksel|art|azal)|ne kadar (kazan|kaybet|artti|azaldi|dustu)|nasil gitti|nasil gidiyor|artti mi|dustu mu|degisim)/.test(n);
  if (!perfQ) return false;
  return run(rngOf(n), /(oku|sesli|anlat)/.test(n));
});

/* Claude aracı */
if (K.XT) { K.XT.tools.push({ name: "portfolio_performance", description: "Kullanıcının portföy performansı: seçilen aralıkta gerçek değer değişimi (bu cihazın kaydı), fiyat etkisi, para giriş/çıkışı farkı, varlık başına katkı (kazandıran/kaybettiren), BTC ile kıyas, en iyi/kötü gün, en derin düşüş. Sonucu kendi cümlelerinle anlat.",
    input_schema: { type: "object", properties: { range: { type: "string", enum: ["gun", "hafta", "ay", "yil"] } }, required: [] } });
  K.XT.run.portfolio_performance = async a => { const P = await perf(RNG[a?.range] ? a.range : "hafta"); if (!P) return { hata: "portföyde varlık yok" };
    const { curve, ...o } = P; o.con = o.con.slice(0, 10); o.grafikNokta = curve ? curve.length : 0; return o; };
  K.XT.stat.portfolio_performance = "portföyünün grafiğine bakıyorum"; }

/* Portföy sekmesindeki "Cyra anlatsın" düğmesi */
document.addEventListener("click", e => { const b = e.target.closest("[data-cypf]"); if (!b) return;
  const map = { "1s": "gun", "4s": "gun", "1g": "gun", "1h": "hafta", "1a": "ay", ytd: "yil", tum: "yil" }; const rk = map[b.dataset.cypf] || "hafta";
  PA.cyra?.ask?.("portföyüm " + RNG[rk][3] + " nasıl, anlat"); });

PA.cyraPf = { perf, tell, run };
})();
