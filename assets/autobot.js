/* Quantico – Otomatik bot (Hyperliquid, 4 saatlik mumlar)
   Trend varken: EMA20 > EMA100 ve fiyat EMA100 üstündeyse long, tersi short; trend dönünce çık (kripto-bot araştırması).
   Trend yokken (isteğe bağlı, "yatay al-sat"): ADX < 20 ve fiyat Bollinger alt bandının altında + RSI < 30 → al; üst bant + RSI > 70 → sat;
   orta banda dönünce, trend başlayınca ya da 48 saat sonra çık.
   Stop: girişten k × ATR(14) (yatayda 2 × ATR), emirle birlikte borsaya konur (uygulama kapansa da pozisyon korunur).
   Risk: işlem başına bot sermayesinin seçilen %'si; aynı anda en fazla N pozisyon; toplam kaldıraç ≤ seçilen; tek emir üst sınırı; gün içi zarar sınırında her şeyi kapatıp gün sonuna kadar durur.
   Öneri tablosu tüm göstergeleri (trend, ADX, MACD, RSI, Bollinger, EMA20) birlikte puanlar; bilgi amaçlıdır, bot yalnızca test edilmiş kurallarla işlem açar.
   Yalnızca bu cihazda çalışır (uygulama açıkken); ayarlar ve kayıt localStorage["pa-bot"]'ta, depoya/sunucuya gitmez.
   Yalnızca kendi açtığı pozisyonları yönetir; senin elle açtığın pozisyona dokunmaz. İmza: Cüzdanlar → terminaldeki PIN'li ajan anahtarı (para çekemez). */
"use strict";
(() => {
const { $, esc } = PA; const X = PA.hlx;
const K = "pa-bot", IV = 14_400_000;
const ALL = ["BTC", "ETH", "SOL", "HYPE", "XRP", "DOGE", "BNB", "SUI", "AVAX", "LINK", "LTC", "ADA", "AAVE", "NEAR", "TRX", "ENA"];
/* Hazır modeller: 144/108 ayarlık arama, ilk yarıda seçim, ikinci yarıda doğrulama (kripto-bot README); rakamlar ~2 yıl, ücret/kayma/fonlama dahil */
const C4 = ["BTC", "ETH", "SOL", "HYPE"];
const MODELS = {
  s2: { n: "Küçük hesap (20–50 $) · SOL + ETH", c: { coins: ["SOL", "ETH"], maxPos: 2, k: 3, tp: 0, adxMin: 20, htf: true, risk: 0.01, maxLoss: 1, dls: 0.1 },
    d: "Borsanın en küçük emri (~12 $) kullanılır; stop 3 × ATR (~%6) olduğundan işlem başına kayıp ~0,7 $ (20 $'ta sermayenin ~%3,5'i; en fazla 1 $). Yalnızca ADX ≥ 20 ve uzun vadeyle aynı yöndeki trende girer, kâr almaz, trend dönene kadar tutar. Backtest (SOL+ETH, ~2 yıl, bu risk düzeyinde): işlemlerin %30'u kârlı, getiri yüksek ama en büyük düşüş %47 — sermayenin yarısı geçici olarak gidebilir. Gün içi zarar sınırı %10." },
  q4b: { n: "4 coin · en fazla 2 pozisyon · dengeli (önerilen)", c: { coins: C4, maxPos: 2, k: 4, tp: 1, adxMin: 15, htf: false, risk: 0.01 , maxLoss: 0, dls: 0.03 },
    d: "BTC, ETH, SOL, HYPE. ADX ≥ 15 olan trende girer, stop 4 × ATR, yarısı 1R'de kâr + stop girişe. Backtest (risk %1): işlemlerin %37'si kârlı, +%36, en büyük düşüş %8,6; ilk/ikinci yarı +%16 / +%17 (Sharpe 1,48 / 1,44)." },
  q4a: { n: "4 coin · tek pozisyon · başarı odaklı", c: { coins: C4, maxPos: 1, k: 4, tp: 1, adxMin: 20, htf: true, risk: 0.01 , maxLoss: 0, dls: 0.03 },
    d: "Aynı anda tek pozisyon. ADX ≥ 20 ve uzun vade (EMA300) aynı yönde, stop 4 × ATR, yarısı 1R'de kâr. Backtest (risk %1): işlemlerin %41'i kârlı, +%21, en büyük düşüş %5,0; ilk/ikinci yarı +%10 / +%8." },
  q4c: { n: "4 coin · en fazla 2 pozisyon · yüksek kazanç", c: { coins: C4, maxPos: 2, k: 2.5, tp: 0, adxMin: 20, htf: true, risk: 0.01 , maxLoss: 0, dls: 0.03 },
    d: "ADX ≥ 20 ve uzun vade aynı yönde, stop 2,5 × ATR, kâr alma yok (trend dönene kadar). Backtest (risk %1): işlemlerin yalnızca %30'u kârlı ama +%98, en büyük düşüş %15,6; ilk/ikinci yarı +%40 / +%42." },
  q4d: { n: "4 coin · en fazla 2 pozisyon · uzun hedef (yarısı 2R)", c: { coins: C4, maxPos: 2, k: 3, tp: 2, adxMin: 15, htf: true, risk: 0.01 , maxLoss: 0, dls: 0.03 },
    d: "ADX ≥ 15 ve uzun vade (EMA300) aynı yönde, stop 3 × ATR, yarısı 2R'de kâr + stop girişe. Backtest (risk %1): işlemlerin %28'i kârlı, +%44, en büyük düşüş %10; ilk/ikinci yarı +%27 / +%14 (ikinci yarıda zayıfladı)." },
  q8: { n: "8 majör · en fazla 4 pozisyon", c: { coins: ["BTC", "ETH", "SOL", "HYPE", "XRP", "DOGE", "BNB", "SUI"], maxPos: 4, k: 3, tp: 1, adxMin: 20, htf: true, risk: 0.0075 , maxLoss: 0, dls: 0.03 },
    d: "8 majör, ADX ≥ 20 + uzun vade, stop 3 × ATR, yarısı 1R'de kâr. Backtest (risk %0,75): işlemlerin %45'i kârlı, +%92, en büyük düşüş %9,5. Bu modelde BTC ve HYPE son dönemde zayıftı." } };
const REC = { model: "s2", ...MODELS.s2.c, cap: 20, lev: 3, range: false, filt: true };   // varsayılan: küçük hesap SOL+ETH, 20 $
const DEF = { on: false, mode: "sinyal", cap: 20, maxOrder: 150, fast: 20, slow: 100, ...REC };
const load = () => { try { const v = JSON.parse(localStorage.getItem(K) || "{}"); const cfg = { ...DEF, ...(v.cfg || {}) }; if (cfg.ver !== 4) Object.assign(cfg, structuredClone(REC), { ver: 4 }); return { cfg, st: v.st || { owned: {} }, log: v.log || [] }; } catch { return { cfg: { ...DEF }, st: { owned: {} }, log: [] }; } };
const B = PA.bot = load(); B.sig = {}; B.busy = false;
const save = () => { try { localStorage.setItem(K, JSON.stringify({ cfg: B.cfg, st: B.st, log: B.log.slice(0, 200) })); } catch { } };
const utc = t => new Date(t).toISOString().slice(5, 16).replace("T", " ") + " UTC";
const pn = v => PA.num(v, v < 1 ? 5 : v < 10 ? 4 : v < 1000 ? 2 : 1);
function say(msg, imp) { B.log.unshift({ t: Date.now(), m: msg }); B.log.length = Math.min(B.log.length, 200); save(); if (imp) { PA.notify?.("bot-" + Date.now(), "Cybernetic bot", msg, 1); PA.toast?.(msg); } render(); }

/* ---- göstergeler ---- */
const ema = (x, n) => { const a = 2 / (n + 1); const o = [x[0]]; for (let i = 1; i < x.length; i++) o.push(a * x[i] + (1 - a) * o[i - 1]); return o; };
const wild = (x, n) => { const o = [x[0]]; for (let i = 1; i < x.length; i++) o.push((o[i - 1] * (n - 1) + x[i]) / n); return o; };
const atr = (h, l, c, n = 14) => wild(c.map((_, i) => i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[0] - l[0]), n);
function rsi(c, n = 14) { const up = c.map((v, i) => i ? Math.max(0, v - c[i - 1]) : 0), dn = c.map((v, i) => i ? Math.max(0, c[i - 1] - v) : 0); const u = wild(up, n), d = wild(dn, n); return u.map((x, i) => 100 - 100 / (1 + x / Math.max(d[i], 1e-12))); }
function adx(h, l, c, n = 14) {
  const pdm = h.map((v, i) => { if (!i) return 0; const u = v - h[i - 1], d = l[i - 1] - l[i]; return u > d && u > 0 ? u : 0; });
  const ndm = l.map((v, i) => { if (!i) return 0; const u = h[i] - h[i - 1], d = l[i - 1] - v; return d > u && d > 0 ? d : 0; });
  const a = atr(h, l, c, n), P = wild(pdm, n), N = wild(ndm, n);
  const dx = a.map((x, i) => { const p = 100 * P[i] / Math.max(x, 1e-12), m = 100 * N[i] / Math.max(x, 1e-12); return 100 * Math.abs(p - m) / Math.max(p + m, 1e-12); });
  return wild(dx, n);
}
async function signal(coin) {
  const now = Date.now(); const d = await X.info({ type: "candleSnapshot", req: { coin, interval: "4h", startTime: now - 720 * IV, endTime: now } });
  const c = (d || []).filter(x => +x.t + IV <= now);                       // yalnızca kapanmış mumlar
  if (c.length < 400) throw new Error("yetersiz mum");
  const cl = c.map(x => +x.c), hi = c.map(x => +x.h), lo = c.map(x => +x.l); const i = cl.length - 1;
  const f = ema(cl, B.cfg.fast), s = ema(cl, B.cfg.slow), a = atr(hi, lo, cl), R = rsi(cl), D = adx(hi, lo, cl);
  const m12 = ema(cl, 12), m26 = ema(cl, 26), macd = m12.map((v, j) => v - m26[j]), msig = ema(macd, 9); const hist = macd[i] - msig[i];
  const w = cl.slice(-20), mid = w.reduce((x, y) => x + y, 0) / 20, sd = Math.sqrt(w.reduce((x, y) => x + (y - mid) ** 2, 0) / 20), up = mid + 2 * sd, dnb = mid - 2 * sd;
  const pb = (cl[i] - dnb) / Math.max(up - dnb, 1e-12);                     // Bollinger %B (0 alt bant, 1 üst bant)
  const dir = f[i] > s[i] && cl[i] > s[i] ? 1 : f[i] < s[i] && cl[i] < s[i] ? -1 : 0;
  const h3 = ema(cl, 300)[i], htf = Math.sign(cl[i] - h3);                  // uzun vade (EMA300 ≈ 50 gün)
  const am = B.cfg.adxMin ?? 20; const why = !dir ? "" : D[i] < am ? `trend zayıf (ADX ${Math.round(D[i])} < ${am})` : B.cfg.htf !== false && htf !== dir ? "uzun vade ters yönde" : "";
  const ent = B.cfg.filt === false ? dir : why ? 0 : dir;                  // giriş: trend + ADX eşiği + (seçiliyse) uzun vade aynı yönde
  const rdir = !dir && D[i] < 20 ? (cl[i] < dnb && R[i] < 30 ? 1 : cl[i] > up && R[i] > 70 ? -1 : 0) : 0;
  /* birleşik puan (−6…+6): trend ±2, MACD ±1, RSI ±1, EMA20 ±1, ADX güçlü trendde trend yönüne +1; yatayda Bollinger uçları tersine ±1 */
  let sc = dir * 2 + Math.sign(hist) + (R[i] > 55 ? 1 : R[i] < 45 ? -1 : 0) + (cl[i] > f[i] ? 1 : -1) + (dir && D[i] > 25 ? dir : 0) + htf + (!dir ? (pb < 0.1 ? 1 : pb > 0.9 ? -1 : 0) : 0);
  return { coin, dir, ent, why, htf, rdir, px: cl[i], atr: a[i], sd: B.cfg.k * a[i], rsd: 2 * a[i], rsi: R[i], adx: D[i], hist, pb, mid, sc, bar: +c[i].t, chg: cl[i] / cl[Math.max(0, i - 6)] - 1 };
}
const opin = sc => sc >= 5 ? ["Güçlü al", "pos"] : sc <= -5 ? ["Güçlü sat", "neg"] : sc >= 4 ? ["Güçlü al", "pos"] : sc >= 2 ? ["Al", "pos"] : sc <= -4 ? ["Güçlü sat", "neg"] : sc <= -2 ? ["Sat", "neg"] : ["Nötr", "sub"];

/* ---- bir tur: her 4 saatlik mum kapanışından sonra bir kez ---- */
async function closeOwn(c, why, px) {
  const o = B.st.owned[c]; await X.close(c, 1, 0.01); await cancelTrig(c);
  say(`KAPAT ${c} ${o.d > 0 ? "long" : "short"} (${why})${px ? " @ ~" + pn(px) : ""}`, true); delete B.st.owned[c];
}
async function cycle(force, sigOnly, once) {
  if (B.busy) return; const cur = Math.floor(Date.now() / IV) * IV;
  if (!force && B.st.lastBar === cur) return;
  B.busy = true; render();
  try {
    const sigs = await Promise.all(B.cfg.coins.map(c => signal(c).catch(e => ({ coin: c, err: e.message }))));
    for (const s of sigs) B.sig[s.coin] = s; B.sigAt = Date.now();
    if (sigOnly) return;
    if (B.cfg.mode !== "canli" || (!B.cfg.on && !once)) { B.st.lastBar = cur; save(); return; }
    const ag = X.agent(); if (!ag?.unlocked) { if (B.st.lockWarn !== cur) { B.st.lockWarn = cur; say("Bot bekliyor: terminal kilitli. Cüzdanlar sekmesinde terminal kilidini PIN ile aç.", true); } return; }
    const S = await X.state(ag.user);
    const acct = acctEq(S); if (acct == null) return; const eq = Math.min(B.cfg.cap, acct);
    if (eq < 15) { say(`Bot sermayesi yetersiz (${eq.toFixed(2)} $). Hesaba USDC yatır.`, true); B.st.lastBar = cur; save(); return; }
    const day = new Date().toISOString().slice(0, 10); if (B.st.day !== day) { B.st.day = day; B.st.sod = eq; B.st.paused = false; }
    const own = B.st.owned || (B.st.owned = {}); const pos = c => S.positions.find(p => p.coin === c && !p.dex);
    /* borsada stop ile kapanmış olanlar */
    for (const c of Object.keys(own)) if (!pos(c)) { say(`${c} pozisyonu kapanmış (${own[c].half ? "kalan yarı başabaş/stop" : "stop ya da elle"}): bot kaydından çıkarıldı`, true); await cancelTrig(c); delete own[c]; }
    /* günlük zarar sınırı */
    if (!B.st.paused && eq < B.st.sod * (1 - B.cfg.dls)) {
      for (const c of Object.keys(own)) { try { await closeOwn(c, "günlük zarar sınırı"); } catch (e) { say(`HATA ${c} kapatılamadı: ${e.message}`, true); } }
      B.st.paused = true; say(`DUR: günlük zarar sınırı (%${PA.num(B.cfg.dls * 100, 0)}) aşıldı, bot pozisyonları kapatıldı. UTC gün sonuna kadar işlem yok.`, true);
    }
    if (B.st.paused) { B.st.lastBar = cur; save(); return; }
    /* çıkışlar */
    for (const c of Object.keys(own)) { const s = B.sig[c], o = own[c]; if (!s || s.err) continue;
      let why = null;
      if (o.k === "R") { if (s.dir) why = "trend başladı"; else if ((o.d > 0 && s.px >= s.mid) || (o.d < 0 && s.px <= s.mid)) why = "orta banda döndü"; else if (Date.now() - o.t >= 12 * IV) why = "48 saat doldu"; }
      else if (s.dir !== o.d) why = "trend döndü";
      if (why) { try { await closeOwn(c, why, s.px); } catch (e) { say(`HATA ${c} kapatılamadı: ${e.message}`, true); } } }
    /* girişler: önce trend, sonra yatay; aynı türde güçlü puanlı olan önce */
    const S2 = Object.keys(own).length ? await X.state(ag.user) : S; let used = S2.positions.filter(p => own[p.coin]).reduce((a, p) => a + Math.abs(p.ntl || 0), 0);
    const cands = sigs.filter(s => !s.err && (s.ent || (B.cfg.range && !s.dir && s.rdir))).sort((a, b) => (!!b.ent - !!a.ent) || (Math.abs(b.sc) - Math.abs(a.sc)));
    const ctx = { ag, eq, used, own, pos };
    for (const s of cands) {
      if (own[s.coin] || pos(s.coin)) continue;                             // senin elle açtığın pozisyona dokunma
      if (Object.keys(own).length >= B.cfg.maxPos) break;
      await enter(s, ctx);
    }
    B.st.lastBar = cur; B.st.lastRun = Date.now(); save();
  } catch (e) { say("HATA tur: " + (e.message || e)); }
  finally { B.busy = false; render(); }
}
/* tek giriş: risk/kaldıraç/üst sınıra göre büyüklük, stop emirle birlikte, isteğe bağlı yarım kâr al */
async function enter(s, ctx) {
  const { ag, eq, own } = ctx;
  const kind = s.ent ? "T" : "R", dir = s.ent || s.rdir, sd = kind === "T" ? s.sd : s.rsd; let tp = kind === "T" ? B.cfg.tp : 0;
  const mid = await X.mid(s.coin);
  const room = Math.max(0, eq * B.cfg.lev - ctx.used);
  let q = Math.min(eq * B.cfg.risk / sd, room / mid, B.cfg.maxOrder / mid);
  const lossCap = Math.max(eq * B.cfg.risk * 3, B.cfg.maxLoss || 0);        // küçük hesapta: kullanıcının izin verdiği en fazla kayıp ($)
  const fits = n => { const q2 = n / mid; return q2 * sd <= lossCap && q2 * mid <= room ? q2 : 0; };
  if (B.cfg.fixUsd > 0) {                                                   // sabit büyüklük (kullanıcı seçti): risk sınırı yerine bu tutar
    const n = Math.min(B.cfg.fixUsd, room, B.cfg.maxOrder);
    if (n < 11) { say(`${s.coin}: sabit büyüklük için yer yok (kaldıraç sınırı: ${PA.num(room, 0)} $)`, true); return false; }
    q = n / mid; if (tp && n / 2 < 11) tp = 0;
  } else if (q * mid < (tp ? 23 : 12)) {                                    // borsa en az ~10 $ ister; kısmi kâr alınacaksa yarısı da
    let q2 = tp ? fits(23) : 0;
    if (!q2 && (q2 = fits(12)) && tp) { tp = 0; say(`${s.coin}: hesap küçük, yarım kâr al yapılamaz; pozisyon trend/stop ile yönetilecek`); }
    if (!q2) { say(`${s.coin}: en küçük emirde kayıp ~${PA.num(12 / mid * sd, 2)} $ olur, sınır ${PA.num(lossCap, 2)} $; atlandı ("İşlem başına en fazla kayıp"ı artırabilirsin)`, true); return false; }
    q = q2; }
  try {
    await X.leverage(s.coin, Math.min(B.cfg.lev, 10), true).catch(() => { });
    const stop = mid - dir * sd; const r = await X.order({ coin: s.coin, buy: dir > 0, size: q, kind: "market", slip: 0.005, sl: stop });
    const f = r.res?.data?.statuses?.[0]?.filled;
    if (!f) { say(`${s.coin}: piyasa emri dolmadı, atlandı`); await cancelTrig(s.coin); return false; }
    own[s.coin] = { k: kind, d: dir, q: +f.totalSz, entry: +f.avgPx, stop, t: Date.now() }; ctx.used += +f.totalSz * +f.avgPx;
    if (tp) { const tpx = +f.avgPx + dir * tp * sd;
      try { await X.order({ coin: s.coin, buy: dir < 0, size: +f.totalSz / 2, kind: "limit", price: tpx, reduce: true }); own[s.coin].tp = tpx; }
      catch (e) { say(`${s.coin}: kâr al emri konamadı (${e.message}); pozisyon trend/stop ile yönetilecek`); } }
    say(`AÇ ${s.coin} ${dir > 0 ? "LONG" : "SHORT"} [${kind === "T" ? "trend" : "yatay"}] ${PA.num(+f.totalSz, 5)} (~${PA.num(+f.totalSz * +f.avgPx, 0)} $) @ ${pn(+f.avgPx)}, stop ${pn(stop)}${own[s.coin].tp ? ", kâr al " + pn(own[s.coin].tp) : ""} (risk ~${PA.num(+f.totalSz * sd, 2)} $)`, true);
    return true;
  } catch (e) {
    const em = String(e.message || e); B.lastErr = { t: Date.now(), m: `${s.coin}: ${em}` };
    say(`HATA ${s.coin} açılamadı: ${em}${/margin|insufficient|teminat/i.test(em) ? ' → USDC perp teminatında değil: Hyperliquid\'de Spot → Perps aktar ya da Cüzdanlar → terminal → "Tek teminatı aç"' : /does not exist|agent|api wallet|unauthori/i.test(em) ? " → işlem anahtarı (API cüzdanı) bu hesapta onaylı değil ya da süresi dolmuş: Cüzdanlar → terminali yeniden kur" : ""}`, true);
    try { const S3 = await X.state(ag.user); const p = S3.positions.find(p => p.coin === s.coin && !p.dex);   // emir doldu ama stop reddedildiyse: sahiplen ve stopu ayrıca koy
      if (p && Math.sign(p.szi) === dir) { const stop = p.entry - dir * sd; await X.tpsl(s.coin, null, stop); own[s.coin] = { k: kind, d: dir, q: Math.abs(p.szi), entry: p.entry, stop, t: Date.now() }; say(`${s.coin}: pozisyon açılmış, stop ayrıca kondu (${pn(stop)})`, true); } } catch (e2) { say(`HATA ${s.coin} stop konamadı: ${e2.message} – elle kontrol et!`, true); }
    return false;
  }
}
/* teminat: perp bakiyesi; "tek teminat" (unified) açıksa spot USDC de sayılır. Para yalnızca spot'taysa uyar. */
function acctEq(S) {
  /* emir her durumda borsaya gider; borsa reddederse hata metni gösterilir. Bakiye = perp + spot USDC (tek teminatlı hesapta spot da teminattır) */
  return S.equity ?? Math.max(S.eq || 0, 0) + Math.max(S.usdcSpot || 0, 0);   // tek teminatta perp değeri spot USDC'nin içinde (X.state equity)
}
/* elle: tek coinde botun önerdiği girişi şimdi aç (bot yönetir) */
async function openNow(coin, force) {
  if (B.busy) return PA.toast("Bot çalışıyor, birkaç saniye sonra tekrar dene");
  const ag = X.agent(); if (!ag) return say("Bu cihazda işlem terminali kurulu değil (anahtar her cihazda ayrıdır): Cüzdanlar → Hyperliquid işlem terminali → Terminali kur", true);
  if (!ag.unlocked) return say("Terminal kilitli: Cüzdanlar sekmesinde PIN ile kilidi aç, sonra tekrar dene", true);
  B.busy = true; render();
  try {
    const s = await signal(coin); B.sig[coin] = s;
    if (!s.ent && force && s.dir) { s.ent = s.dir; say(`${coin}: filtre atlanarak elle giriş (${s.why})`); }
    if (!s.ent) { say(`${coin}: şu an giriş koşulu yok (${s.why || "trend yok"})`, true); return; }
    const S = await X.state(ag.user); const acct = acctEq(S); if (acct == null) return; const eq = Math.min(B.cfg.cap, acct);
    if (eq < 15) { say(`Bot sermayesi yetersiz (${eq.toFixed(2)} $)`, true); return; }
    if (S.positions.find(p => p.coin === coin && !p.dex)) { say(`${coin}: hesapta zaten pozisyon var`, true); return; }
    const own = B.st.owned || (B.st.owned = {}); const used = S.positions.filter(p => own[p.coin]).reduce((a, p) => a + Math.abs(p.ntl || 0), 0);
    await enter(s, { ag, eq, used, own }); save();
  } catch (e) { B.lastErr = { t: Date.now(), m: String(e.message || e) }; say("HATA: " + (e.message || e), true); }
  finally { B.busy = false; render(); }
}
/* kısmi kâr alındı mı? (2 dakikada bir) → alındıysa stopu girişe çek */
async function watchTp() {
  const own = B.st.owned || {}; const pend = Object.keys(own).filter(c => own[c].tp && !own[c].half); if (!pend.length || B.busy) return;
  const ag = X.agent(); if (!ag?.unlocked) return;
  try { const S = await X.state(ag.user);
    for (const c of pend) { const p = S.positions.find(p => p.coin === c && !p.dex); if (!p) continue;
      if (Math.abs(p.szi) <= own[c].q * 0.6) { await cancelTrig(c); await X.tpsl(c, null, own[c].entry); own[c].half = true; own[c].stop = own[c].entry; own[c].q = Math.abs(p.szi);
        say(`${c}: yarısı kârla kapandı (${pn(own[c].tp)}), kalan yarının stopu girişe çekildi (${pn(own[c].entry)})`, true); save(); } }
  } catch (e) { say(`HATA kâr al kontrolü: ${e.message}`); }
}
async function cancelTrig(coin) {
  try { const ag = X.agent(); const S = await X.state(ag.user); for (const o of S.orders.filter(o => o.coin === coin && (o.isTrigger || o.reduceOnly))) await X.cancel(coin, o.oid).catch(() => { }); } catch { }
}
async function killAll() {
  for (const c of Object.keys(B.st.owned || {})) { try { await closeOwn(c, "elle durdurma"); } catch (e) { say(`HATA ${c}: ${e.message}`, true); } }
  B.cfg.on = false; save(); render();
}

/* ---- arayüz ---- */
/* backtest: 8 majör ~2 yıl, risk %0,5, en fazla 4 pozisyon, ücret/kayma/fonlama dahil (kripto-bot/bot/portfolio.py) */
const PROF = {   // açıklamalardaki rakamlar filtresiz trend içindir
  1: { n: "Dengeli: yarısı 1R'de kâr, sonra stop girişe (önerilen)", d: "Fiyat stop mesafesi kadar lehine gidince yarısı kârla kapanır, kalan yarının stopu girişe çekilir. Backtest: işlemlerin %39'u kârlı, +%50, en büyük düşüş %8,6." },
  0: { n: "Saf trend: kâr alma yok (en yüksek getiri)", d: "Backtest: işlemlerin %28'i kârlı, +%85, en büyük düşüş %12,8. Kazanç az sayıdaki büyük trendden gelir." },
  2: { n: "Uzun hedef: yarısı 2R'de", d: "Backtest: işlemlerin %30'u kârlı, +%67, en büyük düşüş %9,3." },
  0.5: { n: "Yüksek başarı: yarısı 0,5R'de (düşük kâr, önerilmez)", d: "Backtest: işlemlerin %55'i kârlı ama getiri yalnızca +%23; görülmemiş coinlerde −%16." } };
const sel = (id, cur, opts) => `<select id="${id}">${opts.map(([v, n]) => `<option value="${v}"${+v === +cur ? " selected" : ""}>${n}</option>`).join("")}</select>`;
function plan(s, o) {
  if (s.err) return '<span class="sub">' + esc(s.err) + "</span>";
  if (o) return `<b class="${o.d > 0 ? "pos" : "neg"}">${o.d > 0 ? "long" : "short"}</b> ${o.k === "R" ? "(yatay)" : "(trend)"} ${PA.num(o.q, 4)} @ ${pn(o.entry)} <span class="sub">stop ${pn(o.stop)}${o.tp && !o.half ? " · kâr al " + pn(o.tp) : o.half ? " · yarısı alındı" : ""}</span>`;
  if (s.ent) return `<span class="${s.ent > 0 ? "pos" : "neg"}">gir: ${s.ent > 0 ? "LONG" : "SHORT"}</span> <span class="sub">stop %${PA.num(s.sd / s.px * 100, 1)}</span>${B.cfg.mode === "canli" ? ` <button class="btn sm" data-botopen="${esc(s.coin)}">Şimdi aç</button>` : ""}`;
  if (s.dir) return `<span class="sub">${s.dir > 0 ? "long" : "short"} trend, girişe uygun değil: ${esc(s.why)}</span>`;
  if (B.cfg.range && s.rdir) return `<span class="${s.rdir > 0 ? "pos" : "neg"}">yatay ${s.rdir > 0 ? "AL (dip)" : "SAT (tepe)"}</span>`;
  return `<span class="sub">bekle${B.cfg.range && s.adx < 20 ? " · yatay: banda değerse işlem" : ""}</span>`;
}
function render() {
  const el = $("#botBox"); if (!el || PA.curTab?.() !== "bot") return; if (el.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return;
  const c = B.cfg, own = B.st.owned || {}, ag = X.agent(); const next = (Math.floor(Date.now() / IV) + 1) * IV + 60e3;
  const live = c.mode === "canli";
  const list = [...c.coins, ...Object.keys(own).filter(k => !c.coins.includes(k))];
  const rows = list.map(k => { const s = B.sig[k] || { err: "—" }; const [on, oc] = opin(s.sc ?? 0);
    return `<tr><td><b>${esc(k)}</b></td><td class="r">${s.px ? pn(s.px) : "—"}</td>
      <td class="r ${s.chg > 0 ? "pos" : s.chg < 0 ? "neg" : ""}">${s.chg != null ? PA.num(s.chg * 100, 1) + "%" : "—"}</td>
      <td>${s.err ? "—" : s.dir ? `<span class="${s.dir > 0 ? "pos" : "neg"}">Trend ${s.dir > 0 ? "↑" : "↓"}</span>` : "Yatay"} <span class="sub">ADX ${s.adx != null ? PA.num(s.adx, 0) : "—"}</span></td>
      <td class="r">${s.rsi != null ? PA.num(s.rsi, 0) : "—"}</td><td class="${s.hist > 0 ? "pos" : s.hist < 0 ? "neg" : ""}">${s.hist != null ? (s.hist > 0 ? "+" : "−") : "—"}</td>
      <td class="r">${s.pb != null ? PA.num(s.pb * 100, 0) + "%" : "—"}</td>
      <td><b class="${oc}">${s.err ? "—" : on}</b> <span class="sub">${s.sc != null ? (s.sc > 0 ? "+" : "") + s.sc : ""}</span></td><td>${plan(s, own[k])}</td></tr>`; }).join("");
  const best = Object.values(B.sig).filter(s => !s.err && c.coins.includes(s.coin)).sort((a, b) => (!!b.ent - !!a.ent) || Math.abs(b.sc) - Math.abs(a.sc))[0];   // önce girişe uygun olanlar
  el.innerHTML = `<div class="flex"><h2 style="margin:0">Otomatik bot <span class="sub">4 saatlik · ${c.coins.length} coin</span></h2>
      <span class="pill ${c.on ? (live ? "bad" : "good") : ""}">${c.on ? (live ? "CANLI" : "sinyal modu") : "kapalı"}</span></div>
    <div class="stat mt"><div class="k">Model ${(() => { const m = MODELS[c.model]; const same = m && Object.entries(m.c).every(([k, v]) => JSON.stringify(c[k]) === JSON.stringify(v)) && c.filt !== false && !c.range; return same ? '<span class="pill good">aynen uygulanıyor</span>' : '<span class="pill">ayarlar değiştirildi</span>'; })()}</div>
      <div class="v sm">${sel("botModel", 0, [[0, "Seç…"]]).replace("</select>", "")}${Object.entries(MODELS).map(([k, m]) => `<option value="${k}"${k === c.model ? " selected" : ""}>${m.n}</option>`).join("")}</select></div>
      <div class="d">${MODELS[c.model]?.d || ""} Çıkış: trend dönünce (stop ve kâr al borsada). <b>Geçmiş, geleceği garanti etmez.</b></div></div>
    ${c.range ? '<p class="sub">Yatay al-sat açık: trend yokken dipte alır, tepede satar, orta banda dönünce çıkar.</p>' : ""}
    <div class="stat mt"><div class="k">Hemen işlem aç</div>
      <div class="d">${!ag ? '<b class="neg">Bu cihazda işlem terminali kurulu değil.</b> Anahtar her cihazda ayrı durur: <a href="#cuzdan">Cüzdanlar → Terminali kur</a> (ya da işlemi terminalin kurulu olduğu cihazdan aç).' : !ag.unlocked ? '<b class="neg">Terminal kilitli.</b> <a href="#cuzdan">Cüzdanlar\'da PIN ile aç</a>.' : !live ? '<b>Mod "Sinyal".</b> İşlem açmak için aşağıdan Mod: Canlı seç.' : "Terminal açık, mod canlı. Seçili coinde botun kurallarıyla (stop borsada, bot yönetir) şimdi girer."}${B.lastErr && Date.now() - B.lastErr.t < 3600e3 ? `<div class="neg" style="margin-top:4px">Son hata (${utc(B.lastErr.t)}): ${esc(B.lastErr.m)}</div>` : ""}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${c.coins.map(k => { const s = B.sig[k]; if (!s || s.err) return `<span class="sub">${esc(k)}: veri bekleniyor</span>`; const d = s.ent || s.dir;
        if (!d) return `<span class="sub">${esc(k)}: trend yok, giriş yok</span>`;
        return `<button class="btn ${s.ent ? "pri" : ""}" data-botnow="${esc(k)}" data-force="${s.ent ? 0 : 1}"${live && ag?.unlocked ? "" : ' style="opacity:.6"'}>${esc(k)} ${d > 0 ? "LONG" : "SHORT"} aç${c.fixUsd > 0 ? " · " + PA.num(c.fixUsd, 0) + " $" : ""}</button>${s.ent ? "" : ` <span class="sub">(${esc(s.why)}; filtre atlanır)</span>`}`; }).join(" ")}</div></div>
    ${best ? `<div class="stat mt"><div class="k">Göstergelerin birleşik önerisi</div><div class="v sm">${(() => { const [n, cl] = opin(best.sc); return `En güçlü: <b>${esc(best.coin)}</b> → <b class="${cl}">${n}</b>${best.ent ? " · bot girişe uygun" : ""} (puan ${best.sc > 0 ? "+" : ""}${best.sc}/7)`; })()}</div>
      <div class="d">Trend (EMA20/100), uzun vade (EMA300), ADX gücü, MACD, RSI, Bollinger ve EMA20 birlikte puanlanır. Puan bilgi içindir; bot yalnızca geçmişte test edilmiş kurallarla girer.</div></div>` : ""}
    <div class="grid g4 mt">
      <div class="stat"><div class="k">Mod</div><div class="v sm">${sel("botMode", live ? 1 : 0, [[0, "Sinyal (emir yok)"], [1, "Canlı (gerçek emir)"]])}</div><div class="d">${live ? (ag?.unlocked ? "terminal kilidi açık" : '<span class="neg">terminal kilitli</span> · <a href="#cuzdan">Cüzdanlar\'da PIN ile aç</a>') : "yalnızca izler"}</div></div>
      <div class="stat"><div class="k">Bot sermayesi ($)</div><div class="v sm"><input id="botCap" data-num inputmode="decimal" value="${c.cap}" style="width:90px"></div><div class="d">hesabın en fazla bu kadarı kullanılır</div></div>
      <div class="stat"><div class="k">İşlem başına risk</div><div class="v sm">${sel("botRisk", c.risk, [0.0025, 0.005, 0.0075, 0.01, 0.015, 0.02].map(v => [v, "%" + PA.num(v * 100, 2) + ""]))}</div><div class="d">stop olursa ≈ ${PA.num(c.cap * c.risk, 2)} $ kayıp${c.cap < 60 ? ` · <b>küçük hesap:</b> en küçük emir ~12 $, gerçek kayıp ~0,7–1 $ (%${PA.num(0.8 / c.cap * 100, 0)})` : ""}</div></div>
      <div class="stat"><div class="k">Aynı anda pozisyon</div><div class="v sm">${sel("botMax", c.maxPos, [[1, "Tek pozisyon"], [2, "2"], [3, "3"], [4, "4"], [6, "6"], [8, "8"]])}</div><div class="d">fazlası sırada bekler</div></div>
      <div class="stat"><div class="k">Kaldıraç (üst sınır)</div><div class="v sm">${sel("botLev", c.lev, [1, 2, 3, 5, 10].map(v => [v, v + "x" + (v === 3 ? " (önerilen)" : "")]))}</div><div class="d">toplam pozisyon ≤ sermaye × ${c.lev}</div></div>
      <div class="stat"><div class="k">Stop mesafesi</div><div class="v sm">${sel("botK", c.k, [[2, "2 × ATR (dar)"], [2.5, "2,5 × ATR"], [3, "3 × ATR"], [4, "4 × ATR (geniş)"]])}</div><div class="d">ATR = son 14 mumun ortalama oynaklığı</div></div>
      <div class="stat"><div class="k">Günlük zarar sınırı</div><div class="v sm">${sel("botDls", c.dls, [[0.02, "%2"], [0.03, "%3"], [0.05, "%5"], [0.1, "%10 (küçük hesap)"], [0.2, "%20"]])}</div><div class="d">aşılınca kapatır, gün sonuna kadar durur</div></div>
      <div class="stat"><div class="k">Tek emir üst sınırı ($)</div><div class="v sm"><input id="botMaxO" data-num inputmode="decimal" value="${c.maxOrder}" style="width:90px"></div><div class="d">güvenlik kilidi</div></div>
      <div class="stat"><div class="k">İşlem başına en fazla kayıp ($)</div><div class="v sm"><input id="botMaxL" data-num inputmode="decimal" value="${c.maxLoss || 0}" style="width:90px"></div><div class="d">küçük hesapta en küçük emre izin verir (0 = risk × 3)</div></div>
      <div class="stat"><div class="k">Pozisyon büyüklüğü ($)</div><div class="v sm"><input id="botFix" data-num inputmode="decimal" value="${c.fixUsd || 0}" style="width:90px"></div><div class="d">${c.fixUsd > 0 ? (() => { const s0 = c.coins.map(k => B.sig[k]).find(x => x?.sd); const pct = s0 ? s0.sd / s0.px : 0.06; return `sabit ${PA.num(c.fixUsd, 0)} $ · teminat ~${PA.num(c.fixUsd / c.lev, 1)} $ (${c.lev}x) · <b>stop olursa ~${PA.num(c.fixUsd * pct, 2)} $ kayıp</b> (%${PA.num(c.fixUsd * pct / c.cap * 100, 0)})`; })() : "0 = otomatik (riske göre)"}</div></div></div>
    <div class="stat mt"><div class="k">Pozisyon büyüklüğü (dokunarak seç)</div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${(() => { const s0 = c.coins.map(k => B.sig[k]).find(x => x?.sd); const pct = s0 ? s0.sd / s0.px : 0.06;
        return [0, 12, 20, 30, 40, 60, 100].filter(v => !v || v <= c.cap * c.lev).map(v => `<button class="btn sm ${(+c.fixUsd || 0) === v ? "pri" : ""}" data-botfix="${v}">${v ? v + " $" : "Otomatik"}<span style="display:block;font-size:11px;opacity:.8;font-weight:400">${v ? "kayıp ~" + PA.num(v * pct, 2) + " $" : "riske göre"}</span></button>`).join(""); })()}</div>
      <div class="d">Kayıp = stop olursa (stop fiyattan ~%${PA.num(((c.coins.map(k => B.sig[k]).find(x => x?.sd)?.sd / c.coins.map(k => B.sig[k]).find(x => x?.sd)?.px) || 0.06) * 100, 1)} uzakta). En fazla sermaye × kaldıraç = ${PA.num(c.cap * c.lev, 0)} $. Farklı tutar için yukarıdaki kutuya yaz.</div></div>
    <div class="grid g2 mt">
      <div class="stat"><div class="k">Giriş filtresi</div><div class="v sm">${sel("botFilt", c.filt === false ? 0 : 1, [[1, `Açık: ADX ≥ ${c.adxMin ?? 20}${c.htf !== false ? " + uzun vade onayı" : ""}`], [0, "Kapalı: her trend sinyaline gir"]])}</div><div class="d">Eşikler modelden gelir.</div></div>
      <div class="stat"><div class="k">Kâr al (TP)</div><div class="v sm">${sel("botTp", c.tp, Object.entries(PROF).map(([v, p]) => [v, p.n]))}</div><div class="d">8 majör, filtresiz trendde: ${PROF[c.tp]?.d || ""}</div></div>
      <div class="stat"><div class="k">Yatay piyasada al-sat</div><div class="v sm">${sel("botRange", c.range ? 1 : 0, [[0, "Kapalı (önerilen)"], [1, "Açık: dipte al, tepede sat"]])}</div><div class="d">Backtest: katkısı küçük (majörlerde +%2, diğerlerinde −%2), işlemlerin ~%50'si kârlı. Stop 2 × ATR, en fazla 48 saat.</div></div></div>
    <div class="mt"><div class="k sub">Pariteler (dokunarak seç) · ${c.coins.length} seçili</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">
      ${ALL.map(k => `<button class="btn sm ${c.coins.includes(k) ? "pri" : ""}" data-botcoin="${k}">${k}</button>`).join("")}</div>
      <div class="sub" style="margin-top:4px">Model rakamları yalnızca modelin kendi coinleri için geçerlidir.</div></div>
    <div class="row mt" style="gap:6px;flex-wrap:wrap">
      <button class="btn ${c.on ? "" : "pri"}" id="botOn">${c.on ? "Durdur" : "Başlat"}</button><button class="btn" id="botNow">Şimdi hesapla</button>${live && !c.on ? '<button class="btn" id="botOnce">Bir kez çalıştır</button>' : ""}<button class="btn" id="botRec">Önerilen ayarlar</button>
      ${Object.keys(own).length ? '<button class="btn" id="botKill" style="color:var(--neg)">Bot pozisyonlarını kapat ve durdur</button>' : ""}
      <span class="sub">Sonraki tur ${utc(next)} · son ${B.st.lastRun ? utc(B.st.lastRun) : "—"}${B.busy ? " · çalışıyor…" : ""}</span></div>
    <div class="scroll mt"><table class="compact"><tr><th>Coin</th><th class="r">Fiyat</th><th class="r">24 sa</th><th>Rejim</th><th class="r">RSI</th><th>MACD</th><th class="r">Boll. %B</th><th>Öneri</th><th>Bot planı / pozisyonu</th></tr>${rows}</table></div>
    <p class="sub">Göstergeler ${B.sigAt ? utc(B.sigAt) : "—"} itibarıyla, kapanmış 4 saatlik mumlardan.${B.st.paused ? ' <b class="neg">Bugün günlük zarar sınırıyla durduruldu.</b>' : ""}
      Bot yalnızca kendi açtığı pozisyonları yönetir. <b>Elle kullanım:</b> otomatiği başlatmadan canlı modda "Bir kez çalıştır" ile tek tur atabilir ya da tablodaki "Şimdi aç" ile tek coinde girebilirsin; otomatik kapalıyken trend dönüş çıkışları da yalnızca sen çalıştırınca yapılır (stop ve kâr al borsada durur). <b>Otomatik açıkken arka planda kendi çalışır:</b> masaüstü uygulaması küçültülse ya da pencere kapatılsa da (sistem tepsisinde) çalışmaya devam eder; tarayıcıda sekme açık kalmalı. Telefonda uygulama kapanınca durur. Bilgisayar kapalıyken stoplar borsada durur, yeni giriş/çıkış bir sonraki açılışta yapılır. 7/24 için kripto-bot (VPS) sürümü var.</p>
    <details class="mt"><summary>Kayıt (${B.log.length})</summary><div class="sub" style="max-height:260px;overflow:auto">${B.log.slice(0, 60).map(x => `<div>${utc(x.t)} · ${esc(x.m)}</div>`).join("") || "—"}</div></details>`;
}
document.addEventListener("click", async e => {
  const t = e.target;
  const ch = t.closest("[data-botcoin]"); if (ch) { const k = ch.dataset.botcoin, cs = B.cfg.coins; B.cfg.coins = cs.includes(k) ? cs.filter(x => x !== k) : [...cs, k]; save(); render(); if (!B.sig[k]) cycle(true, true); return; }
  if (t.closest("#botOn")) {
    if (!B.cfg.on && !B.cfg.coins.length) { PA.toast("En az bir parite seç"); return; }
    if (!B.cfg.on && B.cfg.mode === "canli" && !confirm(`Bot CANLI modda başlayacak ve gerçek emir verecek.\nSermaye: ${B.cfg.cap} $ · risk: %${PA.num(B.cfg.risk * 100, 2)} · en fazla ${B.cfg.maxPos} pozisyon · kaldıraç ≤ ${B.cfg.lev}x\nPariteler: ${B.cfg.coins.join(", ")}\nDevam edilsin mi?`)) return;
    B.cfg.on = !B.cfg.on; save(); say(B.cfg.on ? `Bot başlatıldı (${B.cfg.mode === "canli" ? "CANLI" : "sinyal"})` : "Bot durduruldu"); if (B.cfg.on) cycle(true); return; }
  const bf = t.closest("[data-botfix]"); if (bf) { B.cfg.fixUsd = +bf.dataset.botfix; save(); render(); return; }
  const bn = t.closest("[data-botnow]"); if (bn) { const k = bn.dataset.botnow, s = B.sig[k], f = bn.dataset.force === "1", d = s?.ent || s?.dir;
    const ag = X.agent();
    if (!ag) { alert("Bu cihazda (bu uygulamada) işlem terminali kurulu değil. İşlem anahtarı her cihazda/uygulamada ayrı durur.\n\nCüzdanlar → terminal → \"Aktarım kodu ile ekle\": diğer cihazdan aldığın QNT1… kodunu yapıştır ve aynı PIN'i gir."); return; }
    if (!ag.unlocked) { alert("Terminal kilitli. Cüzdanlar sekmesinde PIN ile kilidi aç, sonra buraya dönüp tekrar dene."); return; }
    if (B.cfg.mode !== "canli") { alert("Mod \"Sinyal\" (emir yok). Aşağıdan Mod: Canlı seç, sonra tekrar dene."); return; }
    if (confirm(`${k} ${d > 0 ? "LONG" : "SHORT"} şimdi piyasa emriyle açılsın mı?${f ? `\nUyarı: giriş filtresi sağlanmıyor (${s.why}); geçmişte filtresiz girişler daha zayıftı.` : ""}\n${B.cfg.fixUsd > 0 ? `\nBüyüklük: ${PA.num(B.cfg.fixUsd, 0)} $ (stop olursa ~${PA.num(B.cfg.fixUsd * s.sd / s.px, 2)} $ kayıp)` : ""}\nStop ${B.cfg.k} × ATR (~%${PA.num(s.sd / s.px * 100, 1)}), borsada. Bot bu pozisyonu yönetir.`)) openNow(k, f); return; }
  const bo = t.closest("[data-botopen]"); if (bo) { const k = bo.dataset.botopen, s = B.sig[k]; if (confirm(`${k} ${s?.ent > 0 ? "LONG" : "SHORT"} şimdi piyasa emriyle açılsın mı?\nRisk: %${PA.num(B.cfg.risk * 100, 2)} (≈ ${PA.num(Math.min(B.cfg.cap, 1e9) * B.cfg.risk, 2)} $), stop ${B.cfg.k} × ATR${B.cfg.tp ? ", yarısı " + B.cfg.tp + "R'de kâr" : ""}. Bot bu pozisyonu yönetir.`)) openNow(k); return; }
  if (t.closest("#botOnce")) { if (confirm("Bot bir tur çalışsın mı? Kurallara uyan coinlerde gerçek emir verir, trend dönen bot pozisyonlarını kapatır.")) cycle(true, false, true); return; }
  if (t.closest("#botNow")) { cycle(true, !B.cfg.on || B.cfg.mode !== "canli"); return; }
  if (t.closest("#botRec")) { Object.assign(B.cfg, structuredClone(REC)); save(); say("Önerilen ayarlar yüklendi"); cycle(true, true); return; }
  if (t.closest("#botKill")) { if (confirm("Botun açtığı tüm pozisyonlar piyasa emriyle kapatılsın ve bot durdurulsun mu?")) killAll(); return; }
});
document.addEventListener("change", e => {
  const id = e.target.id, v = e.target.value;
  if (id === "botMode") { if (v === "1" && B.cfg.on && !confirm("Canlı moda geçilsin mi? Bot gerçek emir verecek.")) { e.target.value = "0"; return; } B.cfg.mode = v === "1" ? "canli" : "sinyal"; save(); say("Mod: " + (B.cfg.mode === "canli" ? "CANLI" : "sinyal")); return; }
  if (id === "botCap") { const n = PA.parseNum(v); if (n >= 15) { B.cfg.cap = n; save(); render(); } return; }
  if (id === "botFix") { const n = PA.parseNum(v); if (n >= 0) { if (n > 0 && n < 11) { PA.toast("En az 11 $ (borsa sınırı) ya da 0"); return; } B.cfg.fixUsd = n; save(); render(); } return; }
  if (id === "botMaxL") { const n = PA.parseNum(v); if (n >= 0) { B.cfg.maxLoss = n; save(); render(); } return; }
  if (id === "botMaxO") { const n = PA.parseNum(v); if (n >= 12) { B.cfg.maxOrder = n; save(); render(); } return; }
  const map = { botTp: "tp", botRisk: "risk", botMax: "maxPos", botLev: "lev", botK: "k", botDls: "dls" };
  if (map[id]) { B.cfg[map[id]] = +v; save(); render(); if (id === "botK") cycle(true, true); return; }
  if (id === "botModel") { const m = MODELS[v]; if (!m) return; Object.assign(B.cfg, structuredClone(m.c), { model: v, filt: true, range: false }); save(); say("Model: " + m.n); cycle(true, true); return; }
  if (id === "botFilt") { B.cfg.filt = v === "1"; save(); cycle(true, true); return; }
  if (id === "botRange") { B.cfg.range = v === "1"; save(); render(); }
});
/* zamanlayıcı: dakikada bir; yeni 4 saatlik mum kapanışından ≥ 1 dk sonra tur atar (arka plan sekmesinde de dakikada bir çalışır) */
let tick = 0; setInterval(() => { if (B.cfg.on && Date.now() % IV >= 60e3) cycle(false); else if (PA.curTab?.() === "bot") render(); if (B.cfg.mode === "canli" && ++tick % 2 === 0) watchTp(); }, 60e3);
/* "Pozisyonlarım" kartı (hlaccount.js) bot sekmesinde en üstte; Panel'e dönünce yerine taşınır */
const posCard = () => { const el = $("#hlPos"); if (el && !el._home) { el._home = document.createComment("hlPos"); el.before(el._home); } return el; };
const pv = PA.views.panel; if (pv) PA.views.panel = () => { const el = $("#hlPos"); if (el?._home && el.previousSibling !== el._home) { el._home.after(el); PA.applyMode?.(); } pv(); };
PA.views.bot = () => { const el = posCard(), box = $("#botBox"); if (el && box && el.nextElementSibling !== box) box.before(el); el?.classList.remove("pc-off"); PA.hlPosRender?.(); render(); if (!B.sigAt || Date.now() - B.sigAt > 10 * 60e3) cycle(true, true); };
setTimeout(() => { if (B.cfg.on) cycle(false); }, 8000);
})();
