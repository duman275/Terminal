/* Cyra ve Vega'nın kendi görüşleri (v417, yalnızca sahibin cihazında; PA.cyraFikir).
   İkisi aynı veriye farklı karakterle bakar ve kendi görüşünü kurar:
   - Cyra (analitik, 1–2 hafta): günlük mumlar (EMA20/50, RSI14, 30 gün), korku endeksi, günlük Claude görüşü, fonlama.
   - Vega (gözcü, 1–3 gün): saatlik mumlar (4 sa/24 sa ivme, hacim sıçraması), son 24 saatte kendi yakaladıkları.
   Görüşler "görüş defteri"ne yazılır (st.fikir, yalnızca cihazda), vadesi dolunca fiyatla puanlanır (kim haklı çıktı),
   fikir belirgin değişince sohbete kısa YAZILI not düşerler (günde en çok 2; ses kendiliğinden başlamaz).
   Claude bağlıysa sistem istemine güncel görüşler ve isabet oranları girer: Cyra yanıtlarında "Bence…" diye kendi yorumunu söyler.
   Yatırım tavsiyesi değildir; kural tabanlıdır. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K || !PA.isOwner?.()) return;
const G = PA.cyraVega, esc = PA.esc, st = K.st;
const F = st.fikir = st.fikir && typeof st.fikir === "object" ? st.fikir : {}; F.log = Array.isArray(F.log) ? F.log : []; F.sc = F.sc || { c: { n: 0, ok: 0 }, v: { n: 0, ok: 0 } }; F.cur = F.cur || {};
F.fw = F.fw || { c: {}, v: {} }; F.les = Array.isArray(F.les) ? F.les : [];
/* öğrenme (v417): her etkenin (trend, RSI, korku endeksi, bülten, haber…) isabeti tutulur; işe yarayan etkenin ağırlığı artar (en çok 1,8×),
   yanıltan etkenin azalır (en az 0,3×). Yanlış çıkan her görüşten ders çıkarılır. */
const FN = { trend: "trend (ortalamalar)", rsi: "RSI", ch30: "30 günlük hareket", fg: "korku endeksi", bulten: "günlük bülten", fund: "fonlama", hava: "piyasa havası", haber: "haber tonu", g24: "24 saatlik hareket", ivme: "4 saatlik ivme", hacim: "hacim sıçraması", asiri: "aşırı hareket tepkisi", bulgu: "yakaladıklarım" };
const wt = (w, f) => { const x = F.fw[w][f]; if (!x || x.n < 4) return 1; return Math.max(0.3, Math.min(1.8, 2 * (x.ok + 2) / (x.n + 4))); };
function learn(e, ch) { if (!e.cf) return; const sg = Math.sign(ch); if (Math.abs(ch) < 0.5) return;
  for (const [f, v] of Object.entries(e.cf)) { if (Math.abs(v) < 0.05) continue; const x = F.fw[e.w][f] = F.fw[e.w][f] || { n: 0, ok: 0 }; x.n++; if (Math.sign(v) === sg) x.ok++; }
  if (Math.abs(e.s) >= 0.5 && Math.sign(e.s) !== sg) { const wrong = Object.entries(e.cf).filter(([, v]) => Math.sign(v) === Math.sign(e.s) && Math.abs(v) >= 0.1).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2).map(([f]) => FN[f] || f);
    const right = Object.entries(e.cf).filter(([, v]) => Math.sign(v) === sg && Math.abs(v) >= 0.1).map(([f]) => FN[f] || f).slice(0, 2);
    F.les.push({ t: Date.now(), w: e.w, coin: e.coin, txt: `${e.coin}: “${LAB(e.s)}” dedim, ${sgn(ch)} oldu. Beni yanıltan: ${wrong.join(", ") || "genel yön"}${right.length ? `; doğruyu gösteren: ${right.join(", ")}` : ""}. Bu etkenlere artık daha az, doğru çıkanlara daha çok güveneceğim.` }); F.les = F.les.slice(-50); } }
function skills(w) { return Object.entries(F.fw[w]).filter(([, x]) => x.n >= 4).map(([f, x]) => ({ f, n: x.n, r: x.ok / x.n, k: wt(w, f) })).sort((a, b) => b.r - a.r); }
function learnHtml() { const sk = w => { const S = skills(w); return S.length ? S.map(x => `${x.r >= 0.6 ? "💪" : x.r < 0.45 ? "⚠️" : "•"} ${esc(FN[x.f] || x.f)}: %${Math.round(x.r * 100)} (${x.n}) → ağırlık ${num(x.k, 2)}×`).join("<br>") : "Henüz yeterli sonuç yok (etken başına en az 4)."; };
  const L = F.les.slice(-5).reverse();
  return `<b>🎓 Tahminlerimden öğrendiklerim</b><div style="margin-top:4px"><b>Cyra · işe yarayan/yanıltan etkenler</b><div class="sub">${sk("c")}</div></div><div style="margin-top:4px"><b style="color:#22d3ee">Vega</b><div class="sub">${sk("v")}</div></div>`
    + `<div style="margin-top:4px"><b>Son derslerim</b>${L.length ? L.map(l => `<div class="sub">• ${esc(l.txt)}</div>`).join("") : `<div class="sub">Henüz yanlış çıkan görüş yok.</div>`}</div><div class="sub">💪 isabeti %60 üstü etkenlere öncelik veriyorum; ⚠️ %45 altı etkenlerin sesini kısıyorum.</div>`; }
const COINS = ["BTC", "ETH", "SOL", "HYPE"], HOR = { c: 7 * 864e5, v: 864e5 }, NAME = { c: "Cyra", v: "Vega" };
const num = (x, d = 1) => PA.num ? PA.num(x, d) : (+x).toFixed(d);
const sgn = x => (x >= 0 ? "+" : "−") + "%" + num(Math.abs(x), 1);
const LAB = s => s >= 1.5 ? "belirgin yükseliş" : s >= 0.5 ? "hafif yükseliş" : s <= -1.5 ? "belirgin düşüş" : s <= -0.5 ? "hafif düşüş" : "kararsız / yatay";
const EMO = s => s >= 0.5 ? "🟢" : s <= -0.5 ? "🔴" : "⚪";
const ema = (a, n) => { const k = 2 / (n + 1); let e = a[0]; for (let i = 1; i < a.length; i++) e = a[i] * k + e * (1 - k); return e; };
const rsi = (a, n = 14) => { let g = 0, l = 0; for (let i = a.length - n; i < a.length; i++) { const d = a[i] - a[i - 1]; if (d > 0) g += d; else l -= d; } return l ? 100 - 100 / (1 + g / l) : 100; };
const CC = {};
async function candles(coin, iv, n) { const k = coin + iv, c = CC[k]; if (c && Date.now() - c.t < 15 * 6e4) return c.v;
  const ms = iv === "1d" ? 864e5 : 36e5, now = Date.now(), req = { type: "candleSnapshot", req: { coin, interval: iv, startTime: Math.floor(now - n * ms), endTime: now } };
  let r = null; try { r = PA.hlx?.info ? await PA.hlx.info(req) : null; } catch { }
  if (!Array.isArray(r)) try { const x = await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req) }); r = x.ok ? await x.json() : null; } catch { }
  const v = Array.isArray(r) && r.length > 20 ? r.map(x => ({ c: +x.c, h: +x.h, l: +x.l, v: +x.v })) : null; if (v) CC[k] = { t: Date.now(), v }; return v; }
async function funding(coin) { try { const r = await PA.hlCtx?.("", 6e4); const i = r?.[0]?.universe?.findIndex(u => u.name === coin); const f = i >= 0 ? +r[1][i].funding : NaN; return isFinite(f) ? f * 24 * 365 * 100 : null; } catch { return null; } }

/* haber tonu (son 12 sa, coine özel) ve piyasa havası */
const ALIAS = { BTC: /\b(btc|bitcoin)\b/i, ETH: /\b(eth|ether|ethereum)\b/i, SOL: /\b(sol|solana)\b/i, HYPE: /\b(hype|hyperliquid)\b/i };
function newsOf(coin) { const now = Date.now() / 1000, out = { n: 0, pos: 0, neg: 0, top: null };
  for (const i of PA.sd?.items || []) { if (now - (i.t || 0) > 12 * 3600) continue; const on = (i.assets || []).some(a => (a.s || a) === coin) || (coin && ALIAS[coin]?.test(i.title || "")) || !coin;
    if (!on) continue; const t = PA.newsTone ? PA.newsTone(i.title, i.desc) : { s: 0 }; out.n++; if (t.s > 0) out.pos++; else if (t.s < 0) out.neg++;
    if ((i.imp || 0) >= 6 && (!out.top || i.imp > out.top.imp)) out.top = i; } return out; }
let MOODC = null; async function moodV() { try { if (PA.cyraMood) { MOODC = await PA.cyraMood(); } } catch { } return MOODC; }
const atr = (d, n = 14) => { let s = 0; for (let i = d.length - n; i < d.length; i++) s += Math.max(d[i].h - d[i].l, Math.abs(d[i].h - d[i - 1].c), Math.abs(d[i].l - d[i - 1].c)); return s / n; };
const fx = x => x >= 1000 ? Math.round(x).toLocaleString("tr-TR") : x >= 10 ? num(x, 2) : num(x, 4);
function levels(d) { const px = d[d.length - 1].c, a = atr(d), s20 = Math.min(...d.slice(-20).map(x => x.l)), r20 = Math.max(...d.slice(-20).map(x => x.h)), s60 = Math.min(...d.slice(-60).map(x => x.l)), r60 = Math.max(...d.slice(-60).map(x => x.h));
  return { px, atr: a, atrPct: a / px * 100, sup: s20, res: r20, sup2: s60, res2: r60, pos: (px - s20) / Math.max(1e-9, r20 - s20) }; }
/* öneri/strateji (kural tabanlı; emir değil) */
function plan(o) { const L = o.lv; if (!L) return "";
  const stopL = Math.min(L.sup, L.px - 2 * L.atr), stopS = Math.max(L.res, L.px + 2 * L.atr);
  if (o.s >= 1) return `Önerim: trend yukarı; fiyatı kovalamak yerine geri çekilmelerde kademeli alım (destek ~${fx(L.sup)} $ civarı), stop ~${fx(stopL)} $ altı, ilk hedef ${fx(L.res)} $${L.pos > 0.85 ? " — fiyat aralığın tepesine yakın, yeni giriş için acele etme" : ""}.`;
  if (o.s >= 0.5) return `Önerim: hafif olumlu; küçük boyutla, ${fx(L.sup)} $ desteğinin üstünde kaldıkça long tarafı tercih ederim; ${fx(L.res)} $ kırılırsa güç kazanır. Stop ~${fx(stopL)} $.`;
  if (o.s <= -1) return `Önerim: düşüş eğilimi; yeni long açmam, tepkileri (${fx(L.res)} $ direnci) azaltma/koruma fırsatı olarak görürüm. ${fx(L.sup)} $ kırılırsa ${fx(L.sup2)} $ gündeme gelir. Short düşünen için stop ~${fx(stopS)} $.`;
  if (o.s <= -0.5) return `Önerim: hafif olumsuz; kaldıraçla pozisyonu büyütme, ${fx(L.sup)} $ desteğini izle; geri alınırsa ${fx(L.res)} $ direnci önemli.`;
  return `Önerim: yön yok; ${fx(L.sup)}–${fx(L.res)} $ aralığında beklemek ya da aralık uçlarında küçük işlemler daha mantıklı. Günlük oynaklık ~%${num(L.atrPct, 1)}; stopları buna göre geniş tut.`; }

/* Cyra: analitik, 1–2 hafta */
async function cyraView(coin) { const d = await candles(coin, "1d", 120); if (!d) return null; const cf = {}, Q = (f, x) => { const v = x * wt("c", f); cf[f] = (cf[f] || 0) + v; return v; }; const c = d.map(x => x.c), px = c[c.length - 1];
  const e20 = ema(c.slice(-60), 20), e50 = ema(c, 50), r = rsi(c), ch30 = (px / c[c.length - 31] - 1) * 100;
  const why = []; let s = 0;
  if (px > e20 && e20 > e50) { s += Q("trend", 1); why.push("fiyat yükselen ortalamaların üstünde (trend yukarı)"); } else if (px < e20 && e20 < e50) { s += Q("trend", -(1)); why.push("fiyat düşen ortalamaların altında (trend aşağı)"); } else why.push("ortalamalar karışık, net trend yok");
  if (r >= 72) { s += Q("rsi", -(0.5)); why.push(`RSI ${num(r, 0)}: aşırı ısınmış`); } else if (r <= 30) { s += Q("rsi", 0.5); why.push(`RSI ${num(r, 0)}: aşırı satılmış, tepki gelebilir`); }
  if (ch30 <= -25) { s += Q("ch30", 0.3); why.push(`30 günde ${sgn(ch30)}: çok düştü`); } else if (ch30 >= 35) { s += Q("ch30", -(0.3)); why.push(`30 günde ${sgn(ch30)}: çok koştu`); }
  const fg = +PA.M?.fng?.[0]?.value; if (fg) { if (fg <= 22) { s += Q("fg", 0.5); why.push(`korku endeksi ${fg}: herkes korkarken ben fırsat görürüm`); } else if (fg >= 78) { s += Q("fg", -(0.5)); why.push(`korku endeksi ${fg}: kalabalık fazla iyimser`); } }
  const ist = +PA.M?.intel?.stance?.score; if (isFinite(ist) && coin === "BTC") { s += Q("bulten", Math.max(-0.6, Math.min(0.6, ist * 0.6))); if (Math.abs(ist) >= 0.3) why.push(`günlük analiz ${ist > 0 ? "olumlu" : "olumsuz"}`); }
  const f = await funding(coin); if (f != null) { if (f >= 40) { s += Q("fund", -(0.4)); why.push(`fonlama yıllık %${num(f, 0)}: longlar kalabalık`); } else if (f <= -15) { s += Q("fund", 0.4); why.push(`fonlama yıllık %${num(f, 0)}: shortlar kalabalık, sıkışma olabilir`); } }
  const mv = await moodV(); if (mv && isFinite(mv.sc)) { const m = Math.max(-0.5, Math.min(0.5, mv.sc / 8)); s += Q("hava", m); if (Math.abs(mv.sc) >= 1.5) why.push(`piyasanın genel havası ${mv.lab[0]} (${num(mv.sc, 1)}/±10)`); }
  const nw = newsOf(coin); if (nw.n >= 2) { const d = (nw.pos - nw.neg) / nw.n; s += Q("haber", Math.max(-0.4, Math.min(0.4, d * 0.6))); if (Math.abs(d) >= 0.25) why.push(`son 12 saatte ${coin} haberleri ${d > 0 ? "olumlu" : "olumsuz"} ağırlıklı (${nw.pos}↑/${nw.neg}↓)`); }
  const lv = levels(d); s = Math.max(-2, Math.min(2, s));
  const o = { cf, w: "c", coin, s: +s.toFixed(2), px, why, conf: Math.round(45 + Math.min(40, Math.abs(s) * 20)), t: Date.now(), lv, news: nw.top ? String(nw.top.title).slice(0, 160) : "", src: srcStamp() }; o.plan = plan(o); return o; }
function srcStamp() { const iu = PA.M?.intel?.updated; return { intel: iu || "", news: (PA.sd?.items || []).length, mood: MOODC?.at || 0 }; }

/* Vega: gözcü, 1–3 gün */
async function vegaView(coin) { const h = await candles(coin, "1h", 72); if (!h) return null; const cf = {}, Q = (f, x) => { const v = x * wt("v", f); cf[f] = (cf[f] || 0) + v; return v; }; const c = h.map(x => x.c), v = h.map(x => x.v), px = c[c.length - 1];
  const ch4 = (px / c[c.length - 5] - 1) * 100, ch24 = (px / c[c.length - 25] - 1) * 100;
  const v6 = v.slice(-6).reduce((a, b) => a + b, 0) / 6, vAvg = v.slice(-72, -6).reduce((a, b) => a + b, 0) / Math.max(1, v.length - 6);
  const why = []; let s = 0;
  if (ch24 >= 3) { s += Q("g24", 0.8); why.push(`24 saatte ${sgn(ch24)}`); } else if (ch24 <= -3) { s += Q("g24", -(0.8)); why.push(`24 saatte ${sgn(ch24)}`); } else why.push(`24 saatte ${sgn(ch24)}, sakin`);
  if (ch4 >= 1.5) { s += Q("ivme", 0.5); why.push(`son 4 saatte ivme yukarı (${sgn(ch4)})`); } else if (ch4 <= -1.5) { s += Q("ivme", -(0.5)); why.push(`son 4 saatte ivme aşağı (${sgn(ch4)})`); }
  if (vAvg && v6 > vAvg * 1.8) { s += Q("hacim", Math.sign(ch4 || ch24) * 0.4); why.push("hacim normalin ~" + num(v6 / vAvg, 1) + " katı: hareket ciddi"); }
  if (Math.abs(ch24) >= 10) { s += Q("asiri", -(Math.sign(ch24) * 0.6)); why.push("çok sert hareket, baykuş içgüdüm biraz geri çekilme diyor"); }
  const L = (G?.V?.log || []).filter(l => Date.now() - l.t < 864e5 && new RegExp("\\b" + coin + "\\b").test(l.m || ""));
  const up = L.filter(l => /\+%|yükseliş|ustune|üstüne/.test(l.m)).length, dn = L.filter(l => /−%|-%|düşüş|altina|altına/.test(l.m)).length;
  if (up || dn) { s += Q("bulgu", Math.max(-0.5, Math.min(0.5, (up - dn) * 0.25))); why.push(`bugün ${coin} için ${L.length} şey yakaladım`); }
  s = Math.max(-2, Math.min(2, s)); return { cf, w: "v", coin, s: +s.toFixed(2), px, why, conf: Math.round(40 + Math.min(40, Math.abs(s) * 22)), t: Date.now() }; }

const view = (w, coin) => w === "c" ? cyraView(coin) : vegaView(coin);
function say(o, short) { if (!o) return "Şu an veriye ulaşamadım, görüş kuramadım.";
  const hz = o.w === "c" ? "önümüzdeki 1–2 haftada" : "kısa vadede (1–3 gün)";
  const head = o.w === "c" ? `Bence ${o.coin} ${hz} <b>${LAB(o.s)}</b> yönünde.` : `Hu-hu, baykuş gözümle ${o.coin} ${hz} <b>${LAB(o.s)}</b>.`;
  const lv = o.lv && !short ? `<div class="sub">Seviyeler: destek ${fx(o.lv.sup)} $ (60 g ${fx(o.lv.sup2)} $) · direnç ${fx(o.lv.res)} $ (60 g ${fx(o.lv.res2)} $) · günlük oynaklık ~%${num(o.lv.atrPct, 1)}</div>` : "";
  return `${EMO(o.s)} ${head}${short ? "" : ` Gerekçem: ${esc(o.why.join("; "))}.`} <span class="sub">Güvenim ~%${o.conf}.</span>${lv}${o.plan && !short ? `<div style="margin-top:3px">🧭 ${esc(o.plan)}</div>` : ""}${o.news && !short ? `<div class="sub">Gözüme çarpan haber: “${esc(PA.trT ? PA.trT(o.news, 160) : o.news)}”</div>` : ""}`; }

/* defter: 6 saatte bir kayıt, vadesi dolanı puanla, fikir değişimini yaz */
let busy = false;
async function cycle(manual) { if (busy) return; if (!manual && document.hidden) return; busy = true;
  try { const now = Date.now();
    for (const e of F.log) if (!e.d && now - e.t >= HOR[e.w]) { const p = await K.price(e.coin).catch(() => null); if (!p?.px) continue; const ch = (p.px / e.px - 1) * 100; e.d = 1; e.res = +ch.toFixed(2); learn(e, ch);
      if (Math.abs(e.s) >= 0.5) { F.sc[e.w].n++; if (Math.sign(ch) === Math.sign(e.s) && Math.abs(ch) >= 0.5) { F.sc[e.w].ok++; e.ok = 1; } } }
    const day = (window.trIso ? window.trIso() : new Date().toISOString()).slice(0, 10); if (F.chgDay !== day) { F.chgDay = day; F.chgN = 0; }
    const top = (PA.sdTop?.() || []).find(i => (i.imp || 0) >= 7 && now / 1000 - i.t < 6 * 3600), sk = (PA.M?.intel?.updated || "") + "|" + (top?.id || "");
    const fresh = sk !== F.srcKey; F.srcKey = sk; /* yeni bülten ya da önemli haber gelince görüşler hemen yenilenir */
    if (fresh || manual || !F.gen || now - F.gen.t > 36e5) { try { F.gen = await market(); } catch { } } try { await trendD(); } catch { }
    for (const w of ["c", "v"]) for (const coin of COINS) { const prev = F.cur[w + coin]; if (!manual && !(fresh && w === "c") && prev && now - prev.t < (w === "c" ? 6 : 2) * 36e5) continue;
      const o = await view(w, coin); if (!o) continue; F.cur[w + coin] = o;
      const last = [...F.log].reverse().find(e => e.w === w && e.coin === coin);
      if (!last || now - last.t >= 6 * 36e5) F.log.push({ w, coin, s: o.s, px: o.px, t: now, cf: o.cf });
      if (prev && Math.sign(Math.round(prev.s * 2)) !== Math.sign(Math.round(o.s * 2)) && Math.abs(o.s - prev.s) >= 1 && (F.chgN || 0) < 2 && (coin === "BTC" || coin === "ETH")) { F.chgN = (F.chgN || 0) + 1;
        const who = w === "c" ? "" : "<b style=\"color:#22d3ee\">Vega:</b> ";
        K.add("a", `${who}💭 ${coin} hakkında fikrimi değiştirdim: önce “${LAB(prev.s)}” diyordum, şimdi “${LAB(o.s)}”. Neden: ${esc(o.why.slice(0, 2).join("; "))}. ${K.act("Görüş defteri", "fikir:defter")}`); } }
    F.log = F.log.slice(-240); K.save(); try { await initiative(); } catch { } } catch { } finally { busy = false; } }
/* Cyra'nın kendi inisiyatifi (v417): kullanıcı istemeden Vega'ya görev verir, Vega'yı sohbete çağırır. Yalnızca yazılı (ses başlamaz).
   - Kendi analizindeki destek/direnç için Vega'ya kırılım görevi (coin başına, seviye %3'ten çok değişince yenilenir, 3 gün geçerli)
   - Gündemde hızla ısınan konu (ısınma ≥3×) için haber takibi görevi (günde en çok 2)
   - Vega'yla görüş ayrılığı ya da fikir değişimi olunca onu kısa bir sohbete çağırır (günde en çok 1)
   Kapatma: "kendiliğinden görev verme" / açma: "kendiliğinden görev ver". Kullanıcının sildiği Cyra görevleri tekrar verilmez. */
F.ini = F.ini || { on: true, lv: {}, day: "", nw: 0, talk: "" };
async function initiative() { const I = F.ini; if (!I.on || !G?.add || document.hidden) return; const day = (window.trIso ? window.trIso() : new Date().toISOString()).slice(0, 10); if (I.day !== day) { I.day = day; I.nw = 0; }
  const said = [];
  for (const c of ["BTC", "ETH"]) { const o = F.cur["c" + c]; if (!o?.lv || (G.V.off || {}).px) continue; const L = o.lv, old = I.lv[c];
    if (old && Math.abs(old.sup / L.sup - 1) < 0.03 && Math.abs(old.res / L.res - 1) < 0.03 && Date.now() - old.t < 3 * 864e5) continue;
    G.V.tasks = G.V.tasks.filter(t => !(t.by === "Cyra" && t.k === "px" && t.c === c && t.ini)); /* eski seviye görevlerini kaldır */
    const exp = Date.now() + 3 * 864e5, a = G.add({ k: "px", c, v: Math.round(L.sup), op: "<", exp, ini: 1 }, "Cyra"), b = G.add({ k: "px", c, v: Math.round(L.res), op: ">", exp, ini: 1 }, "Cyra");
    I.lv[c] = { sup: L.sup, res: L.res, t: Date.now() }; if (a || b) said.push(`${c} için ${fx(L.sup)} $ desteği kırılırsa ya da ${fx(L.res)} $ direnci geçilirse haber ver`); }
  try { const d = TD.d; if (d?.themes && I.nw < 2) { const hot = d.themes.filter(t => t.mom >= 3 && t.c24 >= 5).sort((x, y) => y.mom - x.mom)[0];
      if (hot) { const w = (hot.top?.[0] && hot.name.split(/[ (]/)[0]) || hot.name; const t = { k: "nw", w: hot.name.replace(/\s*\(.*$/, "").slice(0, 30), exp: Date.now() + 2 * 864e5 }; if (G.canGive?.(t) && G.add(t, "Cyra")) { I.nw++; said.push(`“${t.w}” konusu hızla ısınıyor (${num(hot.mom, 1)}×), önemli haber çıkarsa getir`); } } } } catch { }
  if (said.length) { K.add("a", `🤝 <b>Vega'ya kendiliğimden görev verdim:</b> ${esc(said.join("; "))}. <span class="sub">Kendi analizime göre seçtim; istemezsen “kendiliğinden görev verme” de.</span> ${K.act("Vega'nın görevleri", "cq:vega görevlerin")}`); try { G.memSave?.("Cyra görev verdi: " + said.join("; "), "Cyra"); } catch { } }
  /* görüş ayrılığında Vega'yı sohbete çağır */
  const c = F.cur.cBTC, v = F.cur.vBTC; if (c && v && I.talk !== day && PA.cyraDuo?.talk && Math.sign(Math.round(c.s * 2)) * Math.sign(Math.round(v.s * 2)) < 0) { I.talk = day; K.save();
    setTimeout(() => { try { PA.cyraDuo.talk(`BTC: Cyra 1–2 hafta için “${LAB(c.s)}” diyor, Vega kısa vadede “${LAB(v.s)}”. Görüş ayrılığınızı tartışın, kim neye dayanıyor, kullanıcı ne izlemeli`, "auto"); } catch { } }, 4000); }
  K.save(); }
setTimeout(() => cycle(false), 40e3); setInterval(() => cycle(false), 30 * 6e4);

/* genel piyasa görüşü + portföy stratejisi (havası, bülten, haberler, BTC görüşü) */
async function market() { const mv = await moodV(), b = F.cur.cBTC && Date.now() - F.cur.cBTC.t < 36e5 ? F.cur.cBTC : await cyraView("BTC"), nw = newsOf(null), I = PA.M?.intel || {};
  let s = 0; const why = [];
  if (mv && isFinite(mv.sc)) { s += mv.sc / 5; why.push(`piyasa havası ${mv.lab[0]} (${num(mv.sc, 1)}/±10)`); }
  if (b) { s += b.s * 0.6; why.push(`BTC için görüşüm ${LAB(b.s)}`); }
  const ist = +I.stance?.score; if (isFinite(ist)) { s += ist; why.push(`günlük bülten ${ist > 0.25 ? "olumlu" : ist < -0.25 ? "olumsuz" : "nötr"}`); }
  if (nw.n >= 5) { const d = (nw.pos - nw.neg) / nw.n; s += Math.max(-0.5, Math.min(0.5, d)); why.push(`son 12 saatin ${nw.n} haberi: ${nw.pos} olumlu, ${nw.neg} olumsuz`); }
  s = Math.max(-2, Math.min(2, s / 1.4));
  const ev = (Array.isArray(I.events) ? I.events : Array.isArray(I.calendar) ? I.calendar : []).slice(0, 2).map(e => String(e.title || e.name || e.event || e).replace(/\s*\(?\bdoğrula\b\)?/gi, "").trim()).filter(Boolean);
  const strat = s >= 1 ? "Strateji: risk alınabilir ortam; ama kaldıracı ılımlı tut (≤3x), kârı kademeli al, stopları yukarı taşı."
    : s >= 0.4 ? "Strateji: temkinli iyimser; ana pozisyonları koru, yeni girişleri geri çekilmelerde ve küçük boyutla yap."
    : s <= -1 ? "Strateji: savunma; nakit/stabil payını artır, kaldıracı düşür, yeni long için dip teyidi (dönüş mumu + hacim) bekle."
    : s <= -0.4 ? "Strateji: temkinli; büyük yeni pozisyon açma, stopları gözden geçir, aralık içinde küçük işlemlerle yetin."
    : "Strateji: yön belirsiz; bekle-gör, boyutları küçült, kırılım yönünü teyitle takip et.";
  return { t: Date.now(), s: +s.toFixed(2), why, strat, ev, sum: String(I.summary || I.stance?.text || "").slice(0, 300) }; }
function genHtml(g) { if (!g) return "Genel görüş için yeterli veri yok."; return `<b>🧭 Genel piyasa görüşüm</b> ${EMO(g.s)} <b>${LAB(g.s)}</b><div>Neden: ${esc(g.why.join("; "))}.</div><div style="margin-top:3px">${esc(g.strat)}</div>${g.ev.length ? `<div class="sub">Takvimde dikkat: ${esc(g.ev.join(" · "))}</div>` : ""}<div class="sub">Güncelleme ${new Date(g.t).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} (UTC+3) · bülten ya da önemli haber gelince kendiliğinden yenilenir · yatırım tavsiyesi değil.</div>`; }
function briefLine() { const g = F.gen, b = F.cur.cBTC, v = F.cur.vBTC; if (!g && !b) return "";
  return `Benim kendi görüşüm: genel piyasa ${g ? LAB(g.s) : "—"}${b ? `, Bitcoin için önümüzdeki 1–2 hafta ${LAB(b.s)}` : ""}${v ? `; Vega kısa vadede ${LAB(v.s)} diyor` : ""}. ${g ? g.strat : ""}`; }
/* gündem (v417): ABD, BIST, makro, kripto, siyaset, jeopolitik, ekonomi, teknoloji/AI, kuantum, gizlilik.
   Kaynak: data/trend.json (sunucu, saatlik: haber + X başlıkları, tema başına bahis/ısınma/ton) + canlı Son dakika akışı. */
const GM = { kripto: "Kripto", abd: "ABD", bist: "BIST", makro: "Makro", ekonomi: "Ekonomi", siyaset: "Siyaset", jeopolitik: "Jeopolitik", teknoloji: "Teknoloji · AI · kuantum · gizlilik", emtia: "Emtia" };
let TD = { d: null, at: 0 };
/* v419: radar (tokensiz projeler, erken sinyal) yerel özet */
async function radarHtml() { let d = null; try { const r = await fetch("data/radar.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-cache" }); if (r.ok) d = await r.json(); } catch { }
  if (!d) return "Radar verisine şu an ulaşamadım; biraz sonra tekrar dene.";
  const stg = x => x.stg === "erken" ? "🟢 erken" : x.stg === "orta" ? "🟡 orta" : x.stg === "gec" ? "🔴 geç" : "";
  const E = (d.early?.list || []).filter(x => x.ok && x.sc >= 6).slice(0, 6), now = Date.now() / 1000;
  const I = (d.items || []).filter(x => x.ok && !x.tok && (x.k === "tur" ? x.sc >= 6 : x.sc >= 5) && now - x.t < 4 * 86400).sort((a, b) => b.sc - a.sc).slice(0, 5);
  const row = (x, extra) => `<div class="sub">• <b>${esc(x.name || "?")}</b> · puan ${num(x.sc, 1)} ${stg(x)}${extra ? " · " + extra : ""}${x.why?.length ? ` — ${esc(x.why.slice(0, 3).join(", "))}` : ""}</div>`;
  return `<b>📡 Radar · tokensiz projeler</b><div class="sub">Sunucu saatte bir tarar; puan ≥ 6 ve yatırım/güven kontrolünden geçenler.</div>`
    + (E.length ? `<div style="margin-top:4px"><b>Erken sinyal</b> (zincir verisinden)</div>` + E.map(x => row(x, x.cat ? esc(x.cat) : "")).join("") : `<div class="sub" style="margin-top:4px">Şu an eşiği geçen erken sinyal yok.</div>`)
    + (I.length ? `<div style="margin-top:4px"><b>Son 4 günün haberlerinden</b></div>` + I.map(x => row(x, x.k === "tur" ? (x.amt ? "tur " + PA.bigN(x.amt) + " $" : "yatırım turu") : "testnet/puan")).join("") : "")
    + `<div class="sub" style="margin-top:4px">${K.act("Airdroplar sekmesinde aç", "cq:airdroplar sekmesini aç")} ${K.act("Takip ettiğim projeler", "cq:takip ettiğim projeler")}</div>`; }
async function trendD() { if (TD.d && Date.now() - TD.at < 10 * 6e4) return TD.d; try { const r = await fetch("data/trend.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-cache" }); if (r.ok) TD = { d: await r.json(), at: Date.now() }; } catch { } return TD.d; }
function themeTake(t) { const hot = t.mom >= 2 && t.c24 >= 3, tone = t.tone > 0.2 ? "olumlu" : t.tone < -0.2 ? "olumsuz" : "karışık";
  return hot ? `ısınıyor (konuşma ~${num(t.mom, 1)}×, ton ${tone}); takipteyim${t.tone < -0.2 ? ", riskleri izliyorum" : ""}.` : t.c24 ? `gündemde (24 sa ${t.c24} başlık, ton ${tone}).` : "sakin."; }
/* v419: eski temalar da ilgili alanda görünsün (yeni temalar sunucuda saatlik dolar) */
const GX = { teknoloji: ["ai_ajan", "ai_cip", "enerji_ai", "kuantum", "kuantum_h", "gizlilik", "robot", "uzay"], ekonomi: ["fed", "faiz_tr", "dolar", "perakende", "banka", "gumruk"], jeopolitik: ["savunma_us", "savunma_tr", "petrol", "altin"], siyaset: ["gumruk", "kripto_h"], makro: [] };
const areaOf = t => [t.m, ...Object.keys(GX).filter(k => GX[k].includes(t.id))];
async function gundem(mk) { const d = await trendD(); const T = (d?.themes || []).filter(t => !mk || areaOf(t).includes(mk));
  const by = {}; for (const t of T) { const a = mk || t.m; (by[a] = by[a] || []).push(t); }
  const keys = mk ? [mk] : Object.keys(GM).filter(k => by[k]);
  const rows = keys.map(k => { const L = (by[k] || []).filter(t => t.c24 || t.c7).sort((a, b) => (b.c24 * Math.min(4, b.mom || 1)) - (a.c24 * Math.min(4, a.mom || 1))).slice(0, mk ? 6 : 2);
    if (!L.length) return ""; return `<div style="margin-top:5px"><b>${esc(GM[k] || k)}</b>${L.map(t => `<div class="sub">• <b>${esc(t.name)}</b>: ${esc(themeTake(t))}${t.top?.[0] ? ` “${esc(PA.trT ? PA.trT(t.top[0].title, 140) : t.top[0].title)}”` : ""}</div>`).join("")}</div>`; }).join("");
  const hot = (d?.themes || []).filter(t => t.mom >= 2 && t.c24 >= 3).sort((a, b) => b.mom - a.mom).slice(0, 3);
  const g = F.gen ? `<div style="margin-top:5px"><b>Benim yorumum:</b> ${esc(LAB(F.gen.s))} bir piyasa görüyorum. ${hot.length ? `Gündemde en hızlı ısınan: ${esc(hot.map(t => t.name).join(", "))}; bunların fiyata yansımasını Vega'yla izliyoruz.` : "Gündemde olağan dışı ısınma yok."} ${esc(F.gen.strat)}</div>` : "";
  return `<b>🗞️ Gündem${mk ? " · " + esc(GM[mk] || mk) : ""}</b><div class="sub">${d?.asOf ? "Güncelleme " + esc(window.trIso ? window.trIso(d.asOf).slice(11, 16) : "") + " (UTC+3) · " : ""}haber ve X başlıklarından, saatte bir</div>${rows || `<div class="sub">Bu konuda veri yok.</div>`}${g}<div class="sub" style="margin-top:4px">${Object.entries(GM).filter(([k]) => k !== mk).map(([k, l]) => K.act(l.split(" ·")[0], "cq:" + l.split(" ·")[0].toLowerCase() + " gündemi")).join(" ")}</div>`; }
const GMW = [["jeopolitik", /jeopoliti|savas|catisma|orta dogu|ukrayna|tayvan|iran/], ["siyaset", /siyase|siyasi|politi|secim/], ["ekonomi", /ekonomi|enflasyon|istihdam|bilanco/], ["teknoloji", /teknoloji|yapay zek|\bai\b|kuantum|quantum|gizlilik|privacy/], ["kripto", /kripto|crypto/], ["bist", /bist|borsa istanbul|turkiye/], ["abd", /abd|amerika|wall street/], ["makro", /makro|fed|faiz/], ["emtia", /emtia|petrol|altin/]];
const rate = w => { const x = F.sc[w]; return x.n ? `%${Math.round(x.ok / x.n * 100)} (${x.ok}/${x.n})` : "henüz puanlanmadı"; };
async function both(coin, full) { const [c, v] = await Promise.all([F.cur["c" + coin] && Date.now() - F.cur["c" + coin].t < 36e5 ? F.cur["c" + coin] : cyraView(coin), F.cur["v" + coin] && Date.now() - F.cur["v" + coin].t < 36e5 ? F.cur["v" + coin] : vegaView(coin)]);
  if (c) F.cur["c" + coin] = c; if (v) F.cur["v" + coin] = v; K.save();
  let dis = ""; if (c && v) { if (Math.sign(Math.round(c.s * 2)) * Math.sign(Math.round(v.s * 2)) < 0) dis = `<div style="margin-top:4px">🤔 Bu sefer Vega'yla ayrı düşünüyoruz: o kısa vadeye, ben 1–2 haftaya bakıyorum. ${c.s > 0 ? "Kısa vadede sarsıntı olsa da yönün yukarı olduğunu düşünüyorum." : "Kısa vadede tepki gelse de yönün aşağı olduğunu düşünüyorum."}</div>`;
    else if (Math.abs(c.s) >= 0.5 && Math.sign(c.s) === Math.sign(v.s)) dis = `<div style="margin-top:4px">🤝 Vega'yla aynı fikirdeyiz; ikimiz de ${c.s > 0 ? "yukarı" : "aşağı"} diyoruz, bu güvenimi artırıyor.</div>`; }
  return `<b>💭 ${coin} · kendi görüşlerimiz</b><div style="margin-top:4px"><b>Cyra:</b> ${say(c, !full)}</div><div style="margin-top:4px"><b style="color:#22d3ee">Vega:</b> ${say(v, !full)}</div>${dis}<div class="sub" style="margin-top:4px">İsabet: Cyra ${rate("c")}, Vega ${rate("v")} · Yatırım tavsiyesi değil, kendi yorumumuz.</div>`; }
function defter() { const L = F.log.filter(e => e.d).slice(-12).reverse();
  return `<b>📓 Görüş defterimiz</b><div class="sub">Cyra 1 haftalık, Vega 1 günlük görüşlerini kaydeder; vadesi dolunca fiyatla puanlanır (kararsız görüşler sayılmaz).</div>`
    + `<div style="margin-top:4px">Cyra isabet: <b>${rate("c")}</b> · Vega isabet: <b>${rate("v")}</b>${F.sc.c.n && F.sc.v.n ? ` · ${F.sc.c.ok / F.sc.c.n > F.sc.v.ok / F.sc.v.n ? "şimdilik Cyra önde" : F.sc.c.ok / F.sc.c.n < F.sc.v.ok / F.sc.v.n ? "şimdilik Vega önde, hu-hu" : "berabereler"}` : ""}</div>`
    + (L.length ? L.map(e => `<div class="sub">${e.ok ? "✅" : Math.abs(e.s) < 0.5 ? "⚪" : "❌"} ${NAME[e.w]} · ${e.coin} · ${new Date(e.t).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit" })}: “${LAB(e.s)}” → sonuç ${sgn(e.res)}</div>`).join("") : `<div class="sub">Henüz vadesi dolan görüş yok; ilk sonuçlar Vega için 1 gün, Cyra için 1 hafta sonra.</div>`) + `<div style="margin-top:4px">${K.act("🎓 Öğrendiklerim", "fikir:ders")}</div>`; }
K.ACTS.fikir = v => { if (v === "defter") K.add("a", defter()); else if (v === "ders") K.add("a", learnHtml()); else both(v || "BTC", true).then(h => K.add("a", h)); };

const coinOf = n => /\b(eth|ethereum|iteryum)\b/.test(n) ? "ETH" : /\b(sol|solana)\b/.test(n) ? "SOL" : /\b(hype|hyperliquid)\b/.test(n) ? "HYPE" : /\b(btc|bitcoin|bitkoin)\b/.test(n) ? "BTC" : null;
K.HOOKS.unshift(async (q, n) => {
  if (/(genel (piyasa )?(gorusun|gorusunuz|fikrin|yorumun|stratejin|degerlendirmen)|piyasa (hakkinda )?(gorusun|stratejin|yorumun)|ne yapmaliyim|ne yapmali(yiz)?|portfoy stratejisi|bugunku stratejin|stratejin ne|piyasa (coker mi|cokecek mi|ne olacak|ne olur|duser mi|dusecek mi|yukselir mi|yukselecek mi|nereye gider|nereye gidiyor)|piyasaya (gore|bakinca) ne yap)/.test(n) && !coinOf(n)) { K.add("a", `<span class="sub">bülteni, haberleri ve piyasanın havasını tartıyorum…</span>`); F.gen = await market(); K.popPh?.(); K.save(); K.add("a", genHtml(F.gen) + `<div class="sub" style="margin-top:3px">${K.act("BTC görüşümüz", "fikir:BTC")} ${K.act("ETH", "fikir:ETH")} ${K.act("SOL", "fikir:SOL")} ${K.act("HYPE", "fikir:HYPE")}</div>`); return true; }
  { const cc = coinOf(n); if (cc && /(analiz et|analizi|analiz yap|analizin|degerlendir|ne yapmali|stratejin|strateji|onerin|ne onerirsin|alinir mi|satilir mi|tutulur mu)/.test(n) && !/(saatlik|dakikalik|teknik|4h|1h|15m|grafi|rapor|tokenomik|her sey)/.test(n)) {
    K.add("a", `<span class="sub">${cc} için grafiği, bülteni, haberleri ve havayı tartıyoruz…</span>`); const h = await both(cc, true); K.popPh?.(); K.add("a", h + `<div class="sub" style="margin-top:3px">${K.act("4 saatlik teknik analiz", "cq:" + cc.toLowerCase() + " 4 saatlik analiz")} ${K.act("Genel görüşün", "cq:genel görüşün")} ${K.act("Görüş defteri", "fikir:defter")}</div>`); return true; } }
  if ((/(gundem|ne konusuluyor|neler konusuluyor|dunyada ne oluyor|guncel konular)/.test(n) || /(kuantum|yapay zek|\bai\b|gizlilik|jeopoliti|savas|siyaset|ekonomi|teknoloji)\w*( tarafinda| cephesinde| dunyasinda)? (ne durumda|son durum|neler oluyor|ne var ne yok|ne oluyor|nasil gidiyor)/.test(n)) && !/(gundem gorev|gundem gorevlerini)/.test(n)) { const mk = (GMW.find(([, r]) => r.test(n)) || [])[0]; K.add("a", `<span class="sub">gündemi tarıyorum…</span>`); const h = await gundem(mk); K.popPh?.(); K.add("a", h); return true; }
  if (/(kime|neye|kimlere|kim) (yarar|kazanir|zarar)|etkisi ne|neyi etkiler|neye yol acar|neye fayda|neye neden olur|nasil etkiler|ne anlama gelir|kazananlar|kaybedenler|olursa ne olur|gelirse ne olur|ne olur/.test(n) && !/(portfoy|pozisyon|varligim|param|hesabim|bakiyem|\d)/.test(n)) {
    const T = PA.cyraTrend || (PA.lazyTab ? (await Promise.resolve(PA.lazyTab("cyra")).catch(() => null), PA.cyraTrend) : null); const f = T?.impFind?.(n);
    if (f) { K.add("a", await T.impHtml(f.I, f.dir)); return true; } }
  if (/^(sana |cyra )?(bir )?(sorum var|soru sorabilir miyim|bir sey soracagim|bir sey sorabilir miyim)/.test(n) && n.length < 50) { K.add("a", `Tabii${PA.cyraHitap?.() || ""}, sor bakalım; dinliyorum.`); return true; }
  if (/(korku|fear)( ve acgozluluk| (&|and) greed)? (endeksi|indeksi|index)|\bf&g\b/.test(n) && !/(alarm|haber ver|uyar|gorev)/.test(n)) { const f = PA.M?.fng || []; const v = +f[0]?.value || +PA.M?.fngCmc?.v, p = +f[1]?.value, w = +f[7]?.value;
    if (v) { const lab = v <= 24 ? "aşırı korku" : v <= 46 ? "korku" : v <= 54 ? "nötr" : v <= 75 ? "açgözlülük" : "aşırı açgözlülük";
      K.add("a", `😨 <b>Korku ve açgözlülük endeksi: ${v}</b> (${lab})${p ? ` · dün ${p}` : ""}${w ? ` · bir hafta önce ${w}` : ""}<div class="sub">${v <= 24 ? "Herkes korkarken ben fırsat kollarım; yine de kademeli ve stoplu." : v >= 76 ? "Kalabalık çok iyimser; kârı korumayı düşünürüm." : "Uçta değil; tek başına karar sinyali sayılmaz."}</div><div class="sub">${K.act("Genel görüşün", "cq:genel görüşün")} ${K.act("Duygu sekmesi", "cq:duygu sekmesini aç")}</div>`); return true; }
    K.add("a", `Korku endeksini şu an alamadım (kaynak yanıt vermedi). ${K.act("Duygu sekmesi", "cq:duygu sekmesini aç")}`); return true; }
  if (/^(radar|radari? (goster|ac)|erken sinyal\w*|airdrop aday\w*|tokensiz projeler|yeni projeler|radarda ne var)\??$/.test(n)) { K.add("a", await radarHtml()); return true; }
  if (/kendiliginden (gorev|is) (verme|vermeyi birak)|inisiyatif(ini)? kapat/.test(n)) { F.ini.on = false; K.save(); K.add("a", "Tamam, Vega'ya kendiliğimden görev vermeyeceğim; yalnızca sen istersen."); return true; }
  if (/kendiliginden (gorev|is) ver|inisiyatif(ini)? ac/.test(n)) { F.ini.on = true; K.save(); K.add("a", "Tamam, analizime göre Vega'ya kendiliğimden görev vereceğim ve gerektiğinde onu sohbete çağıracağım (yalnızca yazılı)."); await initiative(); return true; }
  if (/(ne ogrendin|derslerin|hatalarindan|yanlis tahmin|tahminlerinden ne|hangi strateji(ler)? ise yariyor|ise yarayan|ogrenme durumu)/.test(n) && !/(islem|trade)/.test(n)) { K.add("a", learnHtml()); return true; }
  if (/(gorus defter|kim hakli|isabet(iniz| oraniniz)|gorusleriniz(in)? isabet|tahminleriniz tuttu|fikir defter)/.test(n)) { K.add("a", defter()); return true; }
  const coin = coinOf(n);
  const vegaQ = /vega(nin)? (ne dusunuyor|sence|ne der|gorusu|fikri|yorumu|icgudu)|vega sen ne dusunuyorsun|^vega,? (sence|ne dusunuyorsun|fikrin|gorusun)/.test(n);
  const bothQ = /(ikinizin|ikiniz ne|ikiniz de ne|cyra ve vega(nin)? (gorus|fikir|ne dusun)|gorusleriniz|fikirleriniz|siz ne dusunuyorsunuz|kendi gorusleriniz)/.test(n);
  const cyraQ = /(cyra(nin)? (kendi )?(gorusu|fikri|yorumu)|senin kendi (gorusun|fikrin|yorumun)|kendi (gorusun|fikrin|yorumun))/.test(n);
  const senceCoin = coin && (/^(sence|bence|ne dusunuyorsun|senin fikrin|fikrin ne|gorusun ne|sen ne dersin)/.test(n) || /(icin )?(ne dusunuyorsun|fikrin ne|gorusun ne|ne dersin|al mi sat mi|alinir mi|alayim mi|satayim mi|ne olacak|yukselir mi|yukselecek mi|duser mi|dusecek mi|ne yone gider)\??$/.test(n) && !/(fiyat|grafik|rapor|tokenomi|portfoy|pozisyon|long|short)/.test(n)) && !(st.agent && PA.claudeReady?.() && !K.overB?.());
  if (!(vegaQ || bothQ || cyraQ || senceCoin)) return false;
  const c = coin || "BTC";
  if (vegaQ && !bothQ) { const o = await vegaView(c); if (o) F.cur["v" + c] = o; K.add("a", (G?.VA ? G.VA(say(o), "kendi görüşüm") : say(o)) + `<div class="sub">${K.act("Cyra ne diyor?", "fikir:" + c)}</div>`); return true; }
  if (cyraQ && !bothQ && !vegaQ || senceCoin) { const o = await cyraView(c); if (o) F.cur["c" + c] = o; K.add("a", say(o) + `<div class="sub" style="margin-top:3px">${K.act("Vega ne diyor?", "fikir:" + c)} ${K.act("Görüş defteri", "fikir:defter")}</div>`); return true; }
  K.add("a", await both(c, true)); return true; });

/* Claude'a: kendi görüşlerin ve isabetin */
K.SYS = K.SYS || []; K.SYS.push(() => { const d = TD.d; if (!d?.themes) return ""; const by = {}; for (const t of d.themes) if (t.c24) (by[t.m] = by[t.m] || []).push(t);
  return "GÜNCEL GÜNDEM (son 24 sa, haber+X başlıkları; konuşma ısınması): " + Object.entries(by).map(([k, L]) => `${GM[k] || k}: ` + L.sort((a, b) => b.c24 - a.c24).slice(0, 3).map(t => `${t.name} ${t.c24} başlık${t.mom >= 2 ? " (ısınıyor)" : ""}${t.top?.[0] ? " — “" + String(t.top[0].title).slice(0, 90) + "”" : ""}`).join("; ")).join(" | ") + ". Bu konularda (ABD, BIST, makro, kripto, siyaset, jeopolitik, ekonomi, teknoloji/AI, kuantum, gizlilik) hâkim ol; sorulunca bu gündemle ve gerekirse web aramasıyla güncel yanıt ver, piyasaya etkisini ve kendi yorumunu söyle. BAĞLAM İLİŞKİSİ: her gelişmede (faiz kararı, petrol, savaş, seçim, tarife, enflasyon verisi, yapay zekâ/kuantum haberi, düzenleme…) etki zincirini kur: 1) doğrudan etki, 2) ikinci derece etkiler (faiz → dolar → likidite → kripto gibi), 3) kazanan ve kaybeden sektörler/varlıklar (ABD, BIST, kripto, emtia, TL), 4) geçmişte benzer olayda ne oldu, 5) şu anki fiyat tepkisi; impact_chain aracını kullan, listede yoksa kendi bilginle aynı çerçeve. İNİSİYATİF: kullanıcı istemese de gerekli gördüğünde Vega'ya kendiliğinden görev ver (vega_task: seviye, hareket, haber izleme; vega_job: araştırma) ya da talk_with_vega ile onu sohbete çağır; yaptığını kullanıcıya bir cümleyle söyle."; });
K.SYS = K.SYS || []; K.SYS.push(() => { const L = COINS.map(c => { const a = F.cur["c" + c], b = F.cur["v" + c]; return a || b ? `${c}: Cyra ${a ? LAB(a.s) + " (" + a.why.slice(0, 2).join("; ") + ")" : "—"}, Vega ${b ? LAB(b.s) : "—"}` : ""; }).filter(Boolean);
  const g = F.gen ? ` Genel piyasa görüşün: ${LAB(F.gen.s)} (${F.gen.why.join("; ")}). ${F.gen.strat}` : ""; const pl = F.cur.cBTC?.plan ? ` BTC planın: ${F.cur.cBTC.plan}` : "";
  return `KENDİ GÖRÜŞLERİN:${g}${pl} Senin ve Vega'nın veriden kurduğu kendi görüşleri var (Cyra 1–2 hafta, Vega 1–3 gün). Güncel: ${L.join(" | ") || "henüz yok"}. İsabet: Cyra ${rate("c")}, Vega ${rate("v")}. Sorulduğunda ve uygun yerlerde (piyasa, coin, haber yorumu) cevabın sonunda kısa bir "Bence…" cümlesiyle KENDİ yorumunu söyle; gerekçesini sayılara dayandır, emin değilsen söyle, Vega farklı düşünüyorsa belirt, önceki görüşün yanlış çıktıysa açıkça kabul et. Kendi görüşün yatırım tavsiyesi değildir, kullanıcıyı karar vermeye zorlama.${(() => { const S = skills("c"), good = S.filter(x => x.r >= 0.6).map(x => FN[x.f]), bad = S.filter(x => x.r < 0.45).map(x => FN[x.f]); return (good.length ? ` Geçmişte İŞE YARAYAN etkenler (analizde öncelik ver): ${good.join(", ")}.` : "") + (bad.length ? ` Seni YANILTAN etkenler (daha az güven): ${bad.join(", ")}.` : "") + (F.les.length ? ` Son derslerin: ${F.les.slice(-3).map(l => l.txt).join(" | ")}` : ""); })()}`; });
if (K.XT) { K.XT.tools.push({ name: "our_opinions", description: "Cyra'nın (1–2 hafta, analitik) ve Vega'nın (1–3 gün, gözcü) bir coin hakkındaki kendi görüşleri, gerekçeleri ve görüş defterindeki isabet oranları. coin: BTC, ETH, SOL ya da HYPE.", input_schema: { type: "object", properties: { coin: { type: "string" } } } });
  K.XT.run.our_opinions = async a => { const c = COINS.includes(String(a?.coin || "").toUpperCase()) ? String(a.coin).toUpperCase() : "BTC"; const [x, y] = await Promise.all([cyraView(c), vegaView(c)]); return { cyra: x && { gorus: LAB(x.s), skor: x.s, gerekce: x.why, guven: x.conf }, vega: y && { gorus: LAB(y.s), skor: y.s, gerekce: y.why, guven: y.conf }, isabet: { cyra: rate("c"), vega: rate("v") } }; };
  K.XT.stat.our_opinions = "Vega'yla görüşlerimizi topluyorum";
  K.XT.tools.push({ name: "current_agenda", description: "Güncel gündem: ABD, BIST, makro, kripto, siyaset, jeopolitik, ekonomi, teknoloji/AI/kuantum/gizlilik temalarında son 24 saat/7 gün başlık sayısı, ısınma, ton ve son başlıklar (sunucu saatlik tarar). area: isteğe bağlı (kripto|abd|bist|makro|ekonomi|siyaset|jeopolitik|teknoloji|emtia).", input_schema: { type: "object", properties: { area: { type: "string" } } } });
  K.XT.run.current_agenda = async a => { const d = await trendD(); return (d?.themes || []).filter(t => !a?.area || t.m === a.area).map(t => ({ alan: t.m, tema: t.name, s24: t.c24, g7: t.c7, isinma: t.mom, ton: t.tone, son: (t.top || []).slice(0, 3).map(x => x.title) })); };
  K.XT.stat.current_agenda = "Gündemi tarıyorum";
  K.XT.tools.push({ name: "market_view", description: "Cyra'nın piyasa havası, günlük bülten, haberler ve BTC görüşünden kurduğu güncel GENEL piyasa görüşü ve portföy stratejisi.", input_schema: { type: "object", properties: {} } });
  K.XT.run.market_view = async () => { F.gen = await market(); return F.gen; }; K.XT.stat.market_view = "Genel görüşümü güncelliyorum"; }
/* Vega'nın bir bulgusuna kendi içgüdüsü (cyravega fire içinden çağrılır, eşzamanlı, önbellekten) */
function vegaTake(coin) { const o = F.cur["v" + coin]; if (!o || Date.now() - o.t > 6 * 36e5) return ""; return o.s >= 0.5 ? "İçgüdüm: hareketin devamı gelebilir." : o.s <= -0.5 ? "İçgüdüm: baskı sürebilir, temkinli ol." : "İçgüdüm: yön net değil, acele etme."; }
PA.cyraFikir = { gundem, market, genHtml, briefLine, F, cyraView, vegaView, both, defter, cycle, vegaTake, LAB };
})();
