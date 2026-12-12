/* Quantico – Claude otomatik işlem modu (Otomatik bot sekmesi, üstteki kart)
   "Çalıştır" denince: saatte bir Hyperliquid'in en hacimli perp'lerini (15 dk / 1 sa / 4 sa göstergeler, fonlama, OI) ve
   bot hesabının durumunu Claude'a gönderir; Claude vadeyi (scalp / swing / pozisyon / işlem yok) seçip yapılandırılmış JSON
   karar döndürür. Uygulama kararı SABİT SINIRLARDAN geçirir ve uygular:
     - kullanıcının belirlediği sermaye, kaldıraç üst sınırı (≤5x), aynı anda pozisyon (≤3), işlem başına risk, tek emir üst sınırı,
       terminalin emir üst sınırı (maxUsd, hltrade.js), günlük zarar sınırı (aşılınca kapatır ve UTC gün sonuna kadar durur);
     - stop her emirle birlikte borsaya konur (vadeye göre %0,4–12 aralığına kısılır), hedef (TP) 1–4R;
     - vade süresi dolunca (scalp 8 sa, swing 5 gün, pozisyon 30 gün) kapatır; yalnızca kendi açtığı pozisyonları yönetir.
   Claude anahtarı: Ajanlar sekmesinde kayıtlı kullanıcı anahtarı (yalnızca bu cihazda). İşlem imzası: Cüzdanlar → PIN'li ajan anahtarı.
   Ayar/kayıt localStorage["pa-cbot"] (depoya/sunucuya gitmez). Yalnızca uygulama açıkken çalışır. */
"use strict";
(() => {
const { $, esc } = PA; const X = PA.hlx;
const K = "pa-cbot", HOUR = 3600e3;
const HZ = { scalp: { n: "Scalp (kısa vade)", min: 0.004, max: 0.02, hold: 8 * HOUR }, swing: { n: "Swing (orta vade)", min: 0.012, max: 0.06, hold: 5 * 24 * HOUR },
  position: { n: "Pozisyon (uzun vade)", min: 0.03, max: 0.12, hold: 30 * 24 * HOUR } };
const DEF = { on: false, cap: 50, lev: 3, maxPos: 2, risk: 0.01, dls: 0.05, maxOrder: 150, minConf: 0.6, n: 12, budget: 15, dayBudget: 1 };
/* Claude harcaması: botun kendi sayacı (ay/gün, UTC); sınırda Claude çağrılmaz, bot durur */
const spendOf = () => { const sp = C.st.spend || {}, m = new Date().toISOString().slice(0, 7), d = new Date().toISOString().slice(0, 10);
  return { m: sp.m === m ? sp.mu || 0 : 0, d: sp.d === d ? sp.du || 0 : 0 }; };
const addSpend = usd => { const x = spendOf(); C.st.spend = { m: new Date().toISOString().slice(0, 7), mu: x.m + usd, d: new Date().toISOString().slice(0, 10), du: x.d + usd }; };
const budgetLeft = () => { const x = spendOf(), est = C.last?.cost || 0; return x.m + est > C.cfg.budget ? `aylık Claude bütçesi doldu (${PA.num(x.m, 2)} / ${PA.num(C.cfg.budget, 2)} $)` : x.d + est > C.cfg.dayBudget ? `günlük Claude bütçesi doldu (${PA.num(x.d, 2)} / ${PA.num(C.cfg.dayBudget, 2)} $)` : ""; };
const load = () => { try { const v = JSON.parse(localStorage.getItem(K) || "{}"); return { cfg: { ...DEF, ...(v.cfg || {}) }, st: { owned: {}, ...(v.st || {}) }, log: v.log || [], last: v.last || null }; } catch { return { cfg: { ...DEF }, st: { owned: {} }, log: [], last: null }; } };
const C = PA.cbot = load(); C.busy = false;
/* v432: 1 aylık kredi planına göre Claude bot bütçesi 15 $/ay, 1 $/gün (bir kez; kullanıcı daha yüksek koyduysa dokunulmaz) */
try { if (C.cfg.bv !== 1 && PA.isOwner?.()) { if (!(C.cfg.budget > 15)) C.cfg.budget = 15; if (!(C.cfg.dayBudget > 1)) C.cfg.dayBudget = 1; C.cfg.bv = 1; localStorage.setItem(K, JSON.stringify({ cfg: C.cfg, st: C.st, log: C.log.slice(0, 200), last: C.last })); } } catch { }
const save = () => { try { localStorage.setItem(K, JSON.stringify({ cfg: C.cfg, st: C.st, log: C.log.slice(0, 200), last: C.last })); } catch { } };
const utc = t => trIso(t).slice(5, 16).replace("T", " ") + " UTC+3";
const pn = v => PA.num(v, v < 1 ? 5 : v < 10 ? 4 : v < 1000 ? 2 : 1);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function say(m, imp) { C.log.unshift({ t: Date.now(), m }); C.log.length = Math.min(C.log.length, 200); save(); if (imp) { PA.notify?.("cbot-" + Date.now(), "Cybernetic · Claude bot", m, 1); PA.toast?.(m); } render(); }

/* ---- göstergeler ---- */
const ema = (x, n) => { const a = 2 / (n + 1); const o = [x[0]]; for (let i = 1; i < x.length; i++) o.push(a * x[i] + (1 - a) * o[i - 1]); return o; };
const wild = (x, n) => { const o = [x[0]]; for (let i = 1; i < x.length; i++) o.push((o[i - 1] * (n - 1) + x[i]) / n); return o; };
const atrS = (h, l, c) => wild(c.map((_, i) => i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[0] - l[0]), 14);
function rsi(c) { const u = wild(c.map((v, i) => i ? Math.max(0, v - c[i - 1]) : 0), 14), d = wild(c.map((v, i) => i ? Math.max(0, c[i - 1] - v) : 0), 14); return 100 - 100 / (1 + u.at(-1) / Math.max(d.at(-1), 1e-12)); }
function adx(h, l, c) { const pdm = h.map((v, i) => { if (!i) return 0; const u = v - h[i - 1], d = l[i - 1] - l[i]; return u > d && u > 0 ? u : 0; });
  const ndm = l.map((v, i) => { if (!i) return 0; const u = h[i] - h[i - 1], d = l[i - 1] - v; return d > u && d > 0 ? d : 0; });
  const a = atrS(h, l, c), P = wild(pdm, 14), N = wild(ndm, 14); return wild(a.map((x, i) => { const p = P[i] / Math.max(x, 1e-12), m = N[i] / Math.max(x, 1e-12); return 100 * Math.abs(p - m) / Math.max(p + m, 1e-12); }), 14).at(-1); }
const r4 = v => Math.round(v * 1e4) / 1e4, r1 = v => Math.round(v * 10) / 10;
async function tf(coin, iv, ms) { const now = Date.now(); const d = await X.info({ type: "candleSnapshot", req: { coin, interval: iv, startTime: now - 220 * ms, endTime: now } });
  const k = (d || []).map(x => ({ o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v })); if (k.length < 60) return null;
  const c = k.map(x => x.c), h = k.map(x => x.h), l = k.map(x => x.l); const px = c.at(-1); const e20 = ema(c, 20).at(-1), e50 = ema(c, 50).at(-1), e200 = ema(c, Math.min(200, c.length - 1)).at(-1);
  const hi = Math.max(...h.slice(-50)), lo = Math.min(...l.slice(-50));
  return { trend: e20 > e50 && px > e50 ? "up" : e20 < e50 && px < e50 ? "down" : "flat", px_vs_ema200_pct: r1((px / e200 - 1) * 100), rsi: r1(rsi(c)), adx: r1(adx(h, l, c)),
    atr_pct: r4(atrS(h, l, c).at(-1) / px * 100), chg_20_bars_pct: r1((px / c.at(-21) - 1) * 100), range50_pos: r1((px - lo) / Math.max(hi - lo, 1e-12) * 100), last5: c.slice(-5).map(v => +v.toPrecision(6)) }; }
/* piyasa verisi: en hacimli N perp (ana borsa), 3 zaman dilimi */
async function market() {
  const [meta, ctx] = await X.info({ type: "metaAndAssetCtxs" });
  const list = meta.universe.map((u, i) => ({ coin: u.name, del: u.isDelisted, maxLev: u.maxLeverage, c: ctx[i] })).filter(x => !x.del && +x.c.dayNtlVlm > 0)
    .sort((a, b) => +b.c.dayNtlVlm - +a.c.dayNtlVlm).slice(0, C.cfg.n);
  const out = [];
  for (const x of list) { const c = x.c; const px = +c.markPx;
    const [m15, h1, h4] = await Promise.all([tf(x.coin, "15m", 900e3), tf(x.coin, "1h", HOUR), tf(x.coin, "4h", 4 * HOUR)].map(p => p.catch(() => null)));
    out.push({ coin: x.coin, price: px, chg24_pct: r1((px / +c.prevDayPx - 1) * 100), vol24_musd: Math.round(+c.dayNtlVlm / 1e6), oi_musd: Math.round(+c.openInterest * px / 1e6),
      funding_8h_pct: r4(+c.funding * 8 * 100), premium_pct: r4(+c.premium * 100), max_lev: x.maxLev, tf15m: m15, tf1h: h1, tf4h: h4 }); }
  return out;
}

/* ---- Claude kararı ---- */
const SCHEMA = { type: "object", additionalProperties: false, required: ["summary", "horizon", "actions"],
  properties: { summary: { type: "string" }, horizon: { type: "string", enum: ["scalp", "swing", "position", "none"] },
    actions: { type: "array", items: { type: "object", additionalProperties: false, required: ["type", "coin", "side", "horizon", "stop_pct", "tp_r", "confidence", "reason"],
      properties: { type: { type: "string", enum: ["open", "close", "hold"] }, coin: { type: "string" }, side: { type: "string", enum: ["long", "short", "none"] },
        horizon: { type: "string", enum: ["scalp", "swing", "position"] }, stop_pct: { type: "number" }, tp_r: { type: "number" }, confidence: { type: "number" }, reason: { type: "string" } } } } } };
const SYS = `Sen Cybernetic uygulamasındaki otomatik işlem botunun karar vericisisin. Hyperliquid perp piyasasında, kullanıcının belirlediği küçük bir bot sermayesiyle işlem yapılır.
Görevin: verilen piyasa verisine bakıp şu an EN İYİ beklenen değeri hangi vadenin sunduğuna karar vermek: "scalp" (dakikalar–saatler, 15 dk/1 sa yapıya göre), "swing" (1–5 gün, 1 sa/4 sa), "position" (haftalar, 4 sa trend + uzun vade) ya da "none" (belirgin avantaj yok).
Kurallar:
- Avantaj yoksa işlem açma: horizon "none" ve actions boş ya da yalnızca "hold"/"close". Az ama nitelikli işlem; ücret ve kayma gerçek maliyettir (scalp'ta her işlem ~%0,07–0,1 maliyet).
- Açılacak her işlem için stop_pct (girişten fiyat uzaklığı, yüzde; ör. 1.2 = %1,2) ilgili zaman diliminin ATR'sinin en az ~1,2 katı olmalı; tp_r = hedef / stop oranı (1–4). confidence 0–1 arası dürüst olasılık tahmini.
- Trend, ADX, RSI, fonlama (aşırı pozitif fonlama long için maliyet ve kalabalık işaretidir), OI ve zaman dilimleri arası uyumu birlikte değerlendir; zaman dilimleri çelişiyorsa kısa vadeyi seç ya da girme.
- Botun açık pozisyonları için: tez bozulduysa "close", sürüyorsa "hold" yaz. Kullanıcının elle açtığı pozisyonlara dokunulmaz (sana gösterilmez).
- En fazla "max_new" kadar yeni "open". Verilmeyen coin uydurma. side long/short (close/hold için mevcut yön ya da "none").
- reason ve summary Türkçe, kısa ve somut (hangi gösterge, hangi seviye). Kesinlik iddia etme.
Uygulama kararını sabit risk sınırlarından geçirir (stop zorunlu, büyüklük risk ve kaldıraç sınırına göre); sen yalnızca karar ver.`;

async function decide(mkt, acct, own) {
  const ownList = Object.entries(own).map(([coin, o]) => { const p = acct.pos(coin); return { coin, side: o.d > 0 ? "long" : "short", horizon: o.h, entry: o.entry, stop: o.stop, tp: o.tp || null,
    upnl_usd: p ? r1(p.upnl) : null, hours_open: r1((Date.now() - o.t) / HOUR) }; });
  const user = JSON.stringify({ now_utc: new Date().toISOString(), account: { bot_capital_usd: acct.eq, max_leverage: C.cfg.lev, risk_per_trade_pct: C.cfg.risk * 100, open_bot_positions: ownList,
    max_new: Math.max(0, C.cfg.maxPos - ownList.length) }, market_stance_claude_daily: PA.claudeStance?.() || null, markets: mkt });
  return PA.claudeJSON({ system: SYS, user, schema: SCHEMA });
}

/* ---- uygulama ---- */
async function cancelTrig(coin) { try { const S = await X.state(X.agent().user); for (const o of S.orders.filter(o => o.coin === coin && (o.isTrigger || o.reduceOnly))) await X.cancel(coin, o.oid).catch(() => { }); } catch { } }
async function closeOwn(c, why) { const o = C.st.owned[c]; await X.close(c, 1, 0.01); await cancelTrig(c); say(`KAPAT ${c} ${o.d > 0 ? "long" : "short"} (${why})`, true); delete C.st.owned[c]; }
async function account(ag) { const S = await X.state(ag.user); const acct = S.equity ?? Math.max(S.eq || 0, 0) + Math.max(S.usdcSpot || 0, 0);
  return { S, eq: Math.min(C.cfg.cap, acct), acct, pos: c => S.positions.find(p => p.coin === c && !p.dex) }; }
/* pozisyon bakımı (dakikada bir, Claude'suz): borsada kapanmış olanlar, vade süresi, günlük zarar sınırı */
async function upkeep(ag) {
  const A = await account(ag); const own = C.st.owned;
  for (const c of Object.keys(own)) if (!A.pos(c)) { say(`${c} pozisyonu borsada kapanmış (stop/hedef ya da elle); kayıttan çıkarıldı`, true); await cancelTrig(c); delete own[c]; }
  for (const c of Object.keys(own)) { const o = own[c]; if (Date.now() - o.t > (HZ[o.h]?.hold || HZ.swing.hold)) { try { await closeOwn(c, `${HZ[o.h]?.n || o.h} süresi doldu`); } catch (e) { say(`HATA ${c}: ${e.message}`, true); } } }
  const day = new Date().toISOString().slice(0, 10); if (C.st.day !== day) { C.st.day = day; C.st.sod = A.eq; C.st.paused = false; }
  if (!C.st.paused && C.st.sod && A.eq < C.st.sod * (1 - C.cfg.dls)) {
    for (const c of Object.keys(own)) { try { await closeOwn(c, "günlük zarar sınırı"); } catch (e) { say(`HATA ${c}: ${e.message}`, true); } }
    C.st.paused = true; say(`DUR: günlük zarar sınırı (%${PA.num(C.cfg.dls * 100, 0)}) aşıldı; Claude botu UTC gün sonuna kadar işlem açmaz.`, true); }
  save(); return A;
}
async function open(a, A, used) {
  const hz = HZ[a.horizon] || HZ.swing; const sp = clamp((+a.stop_pct || 0) / 100, hz.min, hz.max); const tpR = clamp(+a.tp_r || 2, 1, 4); const dir = a.side === "long" ? 1 : -1;
  const mid = await X.mid(a.coin); const room = Math.max(0, A.eq * C.cfg.lev - used);
  let usd = Math.min(A.eq * C.cfg.risk / sp, room, C.cfg.maxOrder);
  if (usd < 11) { if (11 <= room && 11 * sp <= A.eq * C.cfg.risk * 3) usd = 11; else { say(`${a.coin}: en küçük emirde (11 $) kayıp ${PA.num(11 * sp, 2)} $ olur, risk sınırını aşıyor ya da kaldıraç odası yok; atlandı`); return 0; } }
  const stop = mid * (1 - dir * sp), tp = mid * (1 + dir * sp * tpR);
  await X.leverage(a.coin, Math.min(C.cfg.lev, 5), true).catch(() => { });
  const r = await X.order({ coin: a.coin, buy: dir > 0, usd, kind: "market", slip: 0.005, sl: stop, tp });
  const f = r.res?.data?.statuses?.[0]?.filled; if (!f) { say(`${a.coin}: piyasa emri dolmadı, atlandı`); await cancelTrig(a.coin); return 0; }
  C.st.owned[a.coin] = { d: dir, h: a.horizon, q: +f.totalSz, entry: +f.avgPx, stop, tp, t: Date.now(), why: a.reason };
  say(`AÇ ${a.coin} ${dir > 0 ? "LONG" : "SHORT"} [${hz.n}] ~${PA.num(+f.totalSz * +f.avgPx, 0)} $ @ ${pn(+f.avgPx)}, stop ${pn(stop)} (%${PA.num(sp * 100, 1)}), hedef ${pn(tp)} (${PA.num(tpR, 1)}R), risk ~${PA.num(+f.totalSz * +f.avgPx * sp, 2)} $ · ${a.reason}`, true);
  return +f.totalSz * +f.avgPx;
}
/* bir tur: veri → Claude → sınırlar → emir. live=false: yalnızca analiz (emir yok) */
async function run(live) {
  if (C.busy) return; C.busy = true; render();
  try {
    if (!PA.claudeReady?.()) { say("Claude API anahtarı yok: Ajanlar sekmesinde anahtarını kaydet.", true); return; }
    const bl = budgetLeft(); if (bl) { const was = live && C.cfg.on; if (was) { C.cfg.on = false; save(); } say(`Claude çağrılmadı: ${bl}.${was ? " Bot durduruldu (açık pozisyonların borsadaki stop/hedefi duruyor)." : ""} Bütçeyi bot ayarlarından değiştirebilirsin.`, true); return; }
    const ag = X.agent(); let A = { eq: C.cfg.cap, pos: () => null, acct: null };
    if (live) { if (!ag?.unlocked) { say("Claude botu bekliyor: terminal kilitli. Cüzdanlar sekmesinde PIN ile aç.", true); return; }
      A = await upkeep(ag); if (C.st.paused) return; if (A.eq < 11) { say(`Bot sermayesi yetersiz (${PA.num(A.eq, 2)} $). Hesaba USDC yatır.`, true); return; } }
    else if (ag?.unlocked) try { A = await account(ag); } catch { }
    C.phase = "piyasa verisi"; render(); const mkt = await market();
    C.phase = "Claude düşünüyor"; render(); const u0 = PA.usage?.usd || 0; const { data: d, usage } = await decide(mkt, A, live ? C.st.owned : {});
    const cost = Math.max(0, (PA.usage?.usd || 0) - u0); addSpend(cost);
    C.last = { t: Date.now(), live, d, cost, tok: (usage?.input_tokens || 0) + (usage?.output_tokens || 0), coins: mkt.map(m => m.coin) }; save();
    say(`Claude kararı: ${HZ[d.horizon]?.n || "işlem yok"} · ${d.summary}${cost ? ` · maliyet ~${PA.num(cost, 3)} $` : ""}`);
    if (!live) return;
    const own = C.st.owned; const ok = new Set(mkt.map(m => m.coin));
    for (const a of d.actions || []) if (a.type === "close" && own[a.coin]) { try { await closeOwn(a.coin, "Claude: " + a.reason); } catch (e) { say(`HATA ${a.coin}: ${e.message}`, true); } }
    let used = A.S ? A.S.positions.filter(p => own[p.coin]).reduce((s, p) => s + Math.abs(p.ntl || 0), 0) : 0;
    const opens = (d.actions || []).filter(a => a.type === "open" && ok.has(a.coin) && (a.side === "long" || a.side === "short") && +a.confidence >= C.cfg.minConf).sort((a, b) => b.confidence - a.confidence);
    for (const a of (d.actions || []).filter(a => a.type === "open" && !opens.includes(a))) say(`${a.coin}: atlandı (${!ok.has(a.coin) ? "taranan listede olmayan coin" : a.side !== "long" && a.side !== "short" ? "geçersiz yön" : `güven %${PA.num((+a.confidence || 0) * 100, 0)} < %${PA.num(C.cfg.minConf * 100, 0)}`})`);
    for (const a of opens) {
      if (Object.keys(own).length >= C.cfg.maxPos) { say(`${a.coin}: pozisyon sınırı (${C.cfg.maxPos}) dolu, atlandı`); break; }
      if (own[a.coin] || A.pos(a.coin)) { say(`${a.coin}: hesapta zaten pozisyon var, atlandı`); continue; }
      try { used += await open(a, A, used); } catch (e) { C.lastErr = { t: Date.now(), m: `${a.coin}: ${e.message}` }; say(`HATA ${a.coin} açılamadı: ${e.message}`, true);
        try { const S3 = await X.state(ag.user); const p = S3.positions.find(p => p.coin === a.coin && !p.dex); const dir = a.side === "long" ? 1 : -1;
          if (p && Math.sign(p.szi) === dir) { const sp = clamp(+a.stop_pct / 100, HZ[a.horizon]?.min || 0.012, HZ[a.horizon]?.max || 0.06); const stop = p.entry * (1 - dir * sp);
            await X.tpsl(a.coin, null, stop); own[a.coin] = { d: dir, h: a.horizon, q: Math.abs(p.szi), entry: p.entry, stop, t: Date.now(), why: a.reason }; say(`${a.coin}: pozisyon açılmış, stop ayrıca kondu (${pn(stop)})`, true); } }
        catch (e2) { say(`HATA ${a.coin} stop konamadı: ${e2.message} – elle kontrol et!`, true); } }
    }
    C.st.lastRun = Date.now(); save();
  } catch (e) { C.lastErr = { t: Date.now(), m: String(e.message || e) }; say("HATA: " + (e.message || e), true); }
  finally { C.busy = false; C.phase = ""; render(); }
}

/* ---- arayüz ---- */
const sel = (id, cur, opts) => `<select id="${id}">${opts.map(([v, n]) => `<option value="${v}"${+v === +cur ? " selected" : ""}>${n}</option>`).join("")}</select>`;
function box() { let el = $("#cbotBox"); const b = $("#botBox"); if (!el && b) { el = document.createElement("div"); el.id = "cbotBox"; el.className = "card mt"; b.before(el); } return el; }
function render() {
  const el = box(); if (!el || PA.curTab?.() !== "bot") return; if (el.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return;
  const c = C.cfg, own = C.st.owned || {}, ag = X.agent(), key = PA.claudeReady?.(); const L = C.last, sp = spendOf(); const next = (Math.floor(Date.now() / HOUR) + 1) * HOUR + 120e3;
  const act = L?.d?.actions || [];
  el.innerHTML = `<div class="flex"><h2 style="margin:0">Claude otomatik işlem <span class="sub">vade + parite seçimi Claude'da, sınırlar sende</span></h2><span class="pill ${c.on ? "bad" : ""}">${c.on ? "ÇALIŞIYOR (canlı)" : "kapalı"}</span></div>
    <p class="sub mt">Saatte bir en hacimli ${c.n} Hyperliquid perp'inin 15 dk / 1 sa / 4 sa göstergeleri, fonlama ve OI'si Claude'a gider; Claude <b>scalp, swing, pozisyon ya da işlem yok</b> kararı verir. Uygulama kararı aşağıdaki sınırlardan geçirip uygular: stop her emirle borsada, büyüklük risk ve kaldıraca göre, günlük zarar sınırında durur. <b>Yapay zekâ kararları test edilmiş bir strateji değildir; küçük sermayeyle başla.</b></p>
    ${!key ? '<p class="neg">Claude API anahtarı yok: <a href="#ajan">Ajanlar sekmesinde</a> anahtarını kaydet (console.anthropic.com → API Keys).</p>' : ""}
    ${!ag ? '<p class="neg">Bu cihazda işlem terminali kurulu değil: <a href="#cuzdan">Cüzdanlar → Terminali kur</a>.</p>' : !ag.unlocked ? '<p class="neg">Terminal kilitli: <a href="#cuzdan">Cüzdanlar\'da PIN ile aç</a>.</p>' : ""}
    <div class="grid g4 mt">
      <div class="stat"><div class="k">Bot sermayesi ($)</div><div class="v sm"><input id="cbCap" data-num inputmode="decimal" value="${c.cap}" style="width:90px"></div><div class="d">hesabın en fazla bu kadarı</div></div>
      <div class="stat"><div class="k">İşlem başına risk</div><div class="v sm">${sel("cbRisk", c.risk, [0.005, 0.01, 0.02, 0.03].map(v => [v, "%" + PA.num(v * 100, 1)]))}</div><div class="d">stop olursa ≈ ${PA.num(c.cap * c.risk, 2)} $</div></div>
      <div class="stat"><div class="k">Kaldıraç (üst sınır)</div><div class="v sm">${sel("cbLev", c.lev, [1, 2, 3, 5].map(v => [v, v + "x"]))}</div><div class="d">toplam ≤ sermaye × ${c.lev}</div></div>
      <div class="stat"><div class="k">Aynı anda pozisyon</div><div class="v sm">${sel("cbMax", c.maxPos, [1, 2, 3].map(v => [v, String(v)]))}</div><div class="d">Claude bundan fazlasını açamaz</div></div>
      <div class="stat"><div class="k">Günlük zarar sınırı</div><div class="v sm">${sel("cbDls", c.dls, [0.03, 0.05, 0.1, 0.2].map(v => [v, "%" + v * 100]))}</div><div class="d">aşılınca kapatır, gün sonuna kadar durur</div></div>
      <div class="stat"><div class="k">Tek emir üst sınırı ($)</div><div class="v sm"><input id="cbMaxO" data-num inputmode="decimal" value="${c.maxOrder}" style="width:90px"></div><div class="d">güvenlik kilidi</div></div>
      <div class="stat"><div class="k">En düşük güven</div><div class="v sm">${sel("cbConf", c.minConf, [0.55, 0.6, 0.65, 0.7].map(v => [v, "%" + v * 100]))}</div><div class="d">Claude'un güveni bunun altındaysa açmaz</div></div>
      <div class="stat"><div class="k">Taranan pariteler</div><div class="v sm">${sel("cbN", c.n, [6, 12, 20].map(v => [v, "En hacimli " + v]))}</div><div class="d">fazlası = daha uzun analiz, daha yüksek maliyet</div></div>
      <div class="stat"><div class="k">Claude aylık bütçe ($)</div><div class="v sm"><input id="cbBud" data-num inputmode="decimal" value="${c.budget}" style="width:90px"></div><div class="d">bu ay ${PA.num(sp.m, 2)} $ harcandı; dolunca Claude çağrılmaz, bot durur</div></div>
      <div class="stat"><div class="k">Claude günlük bütçe ($)</div><div class="v sm"><input id="cbDBud" data-num inputmode="decimal" value="${c.dayBudget}" style="width:90px"></div><div class="d">bugün (UTC) ${PA.num(sp.d, 2)} $${L?.cost ? ` · son analiz ~${PA.num(L.cost, 3)} $` : ""}</div></div></div>
    <div class="row mt" style="gap:6px;flex-wrap:wrap">
      <button class="btn ${c.on ? "" : "pri"}" id="cbOn"${C.busy ? " disabled" : ""}>${c.on ? "Durdur" : "Çalıştır"}</button>
      <button class="btn" id="cbDry"${C.busy ? " disabled" : ""}>Şimdi analiz et (emir yok)</button>
      ${Object.keys(own).length ? '<button class="btn" id="cbKill" style="color:var(--neg)">Claude pozisyonlarını kapat ve durdur</button>' : ""}
      <span class="sub">${C.busy ? `çalışıyor: ${esc(C.phase || "")}…` : c.on ? `sonraki analiz ${utc(next)}` : ""} · son ${C.st.lastRun ? utc(C.st.lastRun) : "—"} · bu ay Claude maliyeti ~${PA.num(PA.usage?.usd || 0, 2)} $</span></div>
    ${C.lastErr && Date.now() - C.lastErr.t < 3600e3 ? `<p class="neg">Son hata (${utc(C.lastErr.t)}): ${esc(C.lastErr.m)}</p>` : ""}
    ${C.st.paused ? '<p class="neg">Bugün günlük zarar sınırıyla durduruldu (UTC gün sonunda yeniden başlar).</p>' : ""}
    ${Object.keys(own).length ? `<h3 class="mt">Claude'un pozisyonları</h3><div class="scroll"><table class="compact"><tr><th>Coin</th><th>Yön</th><th>Vade</th><th class="r">Giriş</th><th class="r">Stop</th><th class="r">Hedef</th><th>Açılış</th><th>Gerekçe</th></tr>
      ${Object.entries(own).map(([k, o]) => `<tr><td><b>${esc(k)}</b></td><td class="${o.d > 0 ? "pos" : "neg"}">${o.d > 0 ? "long" : "short"}</td><td>${esc(HZ[o.h]?.n || o.h)}</td><td class="r">${pn(o.entry)}</td><td class="r">${pn(o.stop)}</td><td class="r">${o.tp ? pn(o.tp) : "—"}</td><td>${utc(o.t)}</td><td class="sub">${esc(o.why || "")}</td></tr>`).join("")}</table></div>` : ""}
    ${L ? `<h3 class="mt">Son karar · ${utc(L.t)}${L.live ? "" : " (yalnızca analiz)"} · <span class="${L.d.horizon === "none" ? "sub" : "pos"}">${esc(HZ[L.d.horizon]?.n || "İşlem yok")}</span></h3>
      <p>${esc(L.d.summary || "")}</p>
      ${act.length ? `<div class="scroll"><table class="compact"><tr><th>İşlem</th><th>Coin</th><th>Yön</th><th>Vade</th><th class="r">Stop</th><th class="r">Hedef</th><th class="r">Güven</th><th>Gerekçe</th></tr>
        ${act.map(a => `<tr><td>${{ open: "aç", close: "kapat", hold: "tut" }[a.type] || esc(a.type)}</td><td><b>${esc(a.coin)}</b></td><td class="${a.side === "long" ? "pos" : a.side === "short" ? "neg" : ""}">${esc(a.side)}</td><td>${esc(HZ[a.horizon]?.n || a.horizon)}</td><td class="r">%${PA.num(+a.stop_pct, 1)}</td><td class="r">${PA.num(+a.tp_r, 1)}R</td><td class="r">%${PA.num(+a.confidence * 100, 0)}</td><td class="sub">${esc(a.reason)}</td></tr>`).join("")}</table></div>` : '<p class="sub">Açılacak işlem yok.</p>'}
      <p class="sub">Taranan: ${esc((L.coins || []).join(", "))} · ${PA.num(L.tok || 0, 0)} token${L.cost ? ` · ~${PA.num(L.cost, 3)} $` : ""}</p>` : ""}
    <details class="mt"><summary>Kayıt (${C.log.length})</summary><div class="sub" style="max-height:240px;overflow:auto">${C.log.slice(0, 60).map(x => `<div>${utc(x.t)} · ${esc(x.m)}</div>`).join("") || "—"}</div></details>
    <p class="sub">Uygulama açıkken çalışır (masaüstünde tepside de). Kapalıyken stop ve hedef emirleri borsada durur; yeni analiz açılınca yapılır. Model ve düşünme düzeyi Ajanlar sekmesindeki seçimdir; her analiz yaklaşık birkaç sent tutar (Anthropic hesabından).</p>`;
}
document.addEventListener("click", async e => {
  const t = e.target;
  if (t.closest("#cbOn")) {
    if (C.cfg.on) { C.cfg.on = false; save(); say("Claude botu durduruldu"); return; }
    if (!PA.claudeReady?.()) { alert("Önce Ajanlar sekmesinde Claude API anahtarını kaydet."); return; }
    const ag = X.agent(); if (!ag) { alert("Bu cihazda işlem terminali kurulu değil: Cüzdanlar → Terminali kur."); return; }
    if (!ag.unlocked) { alert("Terminal kilitli: Cüzdanlar sekmesinde PIN ile kilidi aç."); return; }
    if (!confirm(`Claude botu CANLI başlayacak ve onay sormadan gerçek emir verecek.\nSermaye: ${C.cfg.cap} $ · işlem başına risk %${PA.num(C.cfg.risk * 100, 1)} (≈ ${PA.num(C.cfg.cap * C.cfg.risk, 2)} $) · en fazla ${C.cfg.maxPos} pozisyon · kaldıraç ≤ ${C.cfg.lev}x · günlük zarar sınırı %${C.cfg.dls * 100}\nSaatte bir analiz; Claude bütçesi: günde en fazla ${C.cfg.dayBudget} $, ayda en fazla ${C.cfg.budget} $ (dolunca bot durur).\nDevam edilsin mi?`)) return;
    C.cfg.on = true; C.st.lastHour = Math.floor(Date.now() / HOUR); save(); say("Claude botu başlatıldı (canlı, tam otomatik)"); run(true); return; }
  if (t.closest("#cbDry")) { run(false); return; }
  if (t.closest("#cbKill")) { if (!confirm("Claude'un açtığı tüm pozisyonlar piyasa emriyle kapatılsın ve bot durdurulsun mu?")) return;
    C.cfg.on = false; for (const c of Object.keys(C.st.owned || {})) { try { await closeOwn(c, "elle durdurma"); } catch (e2) { say(`HATA ${c}: ${e2.message}`, true); } } save(); render(); }
});
document.addEventListener("change", e => {
  const id = e.target.id, v = e.target.value;
  if (id === "cbCap") { const n = PA.parseNum(v); if (n >= 11) { C.cfg.cap = n; save(); render(); } return; }
  if (id === "cbBud" || id === "cbDBud") { const n = PA.parseNum(v); if (n >= 0) { C.cfg[id === "cbBud" ? "budget" : "dayBudget"] = n; save(); render(); } return; }
  if (id === "cbMaxO") { const n = PA.parseNum(v); if (n >= 11) { C.cfg.maxOrder = n; save(); render(); } return; }
  const map = { cbRisk: "risk", cbLev: "lev", cbMax: "maxPos", cbDls: "dls", cbConf: "minConf", cbN: "n" };
  if (map[id]) { C.cfg[map[id]] = +v; save(); render(); }
});
/* zamanlayıcı: dakikada bir bakım (stop/hedef/süre/günlük sınır), her saat başından 2 dk sonra Claude analizi */
setInterval(async () => {
  if (C.cfg.on && !C.busy) { const ag = X.agent();
    if (ag?.unlocked && Object.keys(C.st.owned || {}).length) { try { await upkeep(ag); } catch { } }
    const h = Math.floor(Date.now() / HOUR); if (C.st.lastHour !== h && Date.now() % HOUR >= 120e3) { C.st.lastHour = h; save(); run(true); } }
  else if (PA.curTab?.() === "bot") render();
}, 60e3);
const pv = PA.views.bot; PA.views.bot = () => { pv?.(); render(); };
setTimeout(() => { if (C.cfg.on) { const h = Math.floor(Date.now() / HOUR); if (C.st.lastHour !== h) { C.st.lastHour = h; save(); run(true); } } }, 10000);
})();
