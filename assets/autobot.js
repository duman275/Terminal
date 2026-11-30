/* Quantico – Otomatik bot (Hyperliquid, 4 saatlik trend takibi)
   Strateji (kripto-bot deposundaki araştırmayla aynı): EMA20 > EMA100 ve fiyat EMA100 üstündeyse long, tersi short; sinyal değişince çık.
   Stop: girişten 3 × ATR(14), emirle birlikte borsaya konur (uygulama kapansa da pozisyon korunur).
   Risk: işlem başına bot sermayesinin %0,5'i; aynı anda en fazla 4 pozisyon; toplam kaldıraç ≤ 3x; tek emir üst sınırı; gün içinde %3 zararda her şeyi kapatıp gün sonuna kadar durur.
   Backtest (8 majör, ~2 yıl, ücret/kayma/fonlama dahil): +%85, en büyük düşüş %12,8, Sharpe 1,5; görülmemiş 8 coinde +%60, düşüş %21. Geçmiş, geleceği garanti etmez.
   Yalnızca bu cihazda çalışır (uygulama açıkken); ayarlar ve kayıt localStorage["pa-bot"]'ta, depoya/sunucuya gitmez.
   Yalnızca kendi açtığı pozisyonları yönetir; senin elle açtığın pozisyona dokunmaz. İmza: Cüzdanlar → terminaldeki PIN'li ajan anahtarı (para çekemez). */
"use strict";
(() => {
const { $, esc } = PA; const X = PA.hlx;
const K = "pa-bot", IV = 14_400_000;
const DEF = { on: false, mode: "sinyal", coins: ["BTC", "ETH", "SOL", "HYPE", "XRP", "DOGE", "BNB", "SUI"], cap: 100, risk: 0.005, k: 3, maxPos: 4, lev: 3, maxOrder: 150, dls: 0.03, fast: 20, slow: 100, tp: 1 };   // tp: yarısını kaç R'de kâr al (0 = kapalı), sonra stop başabaşa
const load = () => { try { const v = JSON.parse(localStorage.getItem(K) || "{}"); return { cfg: { ...DEF, ...(v.cfg || {}) }, st: v.st || { owned: {} }, log: v.log || [] }; } catch { return { cfg: { ...DEF }, st: { owned: {} }, log: [] }; } };
const B = PA.bot = load(); B.sig = {}; B.busy = false;
const save = () => { try { localStorage.setItem(K, JSON.stringify({ cfg: B.cfg, st: B.st, log: B.log.slice(0, 200) })); } catch { } };
const utc = t => new Date(t).toISOString().slice(5, 16).replace("T", " ") + " UTC";
function say(msg, imp) { B.log.unshift({ t: Date.now(), m: msg }); B.log.length = Math.min(B.log.length, 200); save(); if (imp) { PA.notify?.("bot-" + Date.now(), "Quantico bot", msg, 1); PA.toast?.(msg); } render(); }

/* ---- göstergeler (Python sürümüyle aynı) ---- */
const ema = (x, n) => { const a = 2 / (n + 1); const o = [x[0]]; for (let i = 1; i < x.length; i++) o.push(a * x[i] + (1 - a) * o[i - 1]); return o; };
const atr = (h, l, c, n = 14) => { const o = [h[0] - l[0]]; for (let i = 1; i < c.length; i++) { const tr = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])); o.push((o[i - 1] * (n - 1) + tr) / n); } return o; };
async function signal(coin) {
  const now = Date.now(); const d = await X.info({ type: "candleSnapshot", req: { coin, interval: "4h", startTime: now - 160 * IV, endTime: now } });
  const c = (d || []).filter(x => +x.t + IV <= now);                       // yalnızca kapanmış mumlar
  if (c.length < B.cfg.slow + 5) throw new Error(coin + ": yetersiz mum");
  const cl = c.map(x => +x.c), f = ema(cl, B.cfg.fast), s = ema(cl, B.cfg.slow), a = atr(c.map(x => +x.h), c.map(x => +x.l), cl); const i = cl.length - 1;
  const dir = f[i] > s[i] && cl[i] > s[i] ? 1 : f[i] < s[i] && cl[i] < s[i] ? -1 : 0;
  return { coin, dir, px: cl[i], atr: a[i], sd: B.cfg.k * a[i], f: f[i], s: s[i], bar: +c[i].t };
}

/* ---- bir tur: her 4 saatlik mum kapanışından sonra bir kez ---- */
async function cycle(force, sigOnly) {
  if (B.busy) return; const cur = Math.floor(Date.now() / IV) * IV;
  if (!force && B.st.lastBar === cur) return;
  B.busy = true; render();
  try {
    const sigs = await Promise.all(B.cfg.coins.map(c => signal(c).catch(e => ({ coin: c, err: e.message }))));
    for (const s of sigs) B.sig[s.coin] = s; B.sigAt = Date.now();
    if (sigOnly) return;
    if (B.cfg.mode !== "canli" || !B.cfg.on) { B.st.lastBar = cur; save(); return; }
    const ag = X.agent(); if (!ag?.unlocked) { if (B.st.lockWarn !== cur) { B.st.lockWarn = cur; say("Bot bekliyor: terminal kilitli. Cüzdanlar → terminalde PIN ile kilidi aç.", true); } return; }
    const S = await X.state(ag.user);
    const acct = S.eq > 1 ? S.eq : S.usdcSpot; const eq = Math.min(B.cfg.cap, acct);
    if (eq < 15) { say(`Bot sermayesi yetersiz (${eq.toFixed(2)} $). Hesaba USDC yatır.`, true); B.st.lastBar = cur; save(); return; }
    const day = new Date().toISOString().slice(0, 10); if (B.st.day !== day) { B.st.day = day; B.st.sod = eq; B.st.paused = false; }
    const own = B.st.owned || (B.st.owned = {}); const pos = c => S.positions.find(p => p.coin === c && !p.dex);
    /* borsada stop ile kapanmış olanlar */
    for (const c of Object.keys(own)) if (!pos(c)) { say(`${c} pozisyonu kapanmış (${own[c].half ? "kalan yarı başabaş/stop" : "stop ya da elle"}): bot kaydından çıkarıldı`, true); await cancelTrig(c); delete own[c]; }
    /* günlük zarar sınırı */
    if (!B.st.paused && eq < B.st.sod * (1 - B.cfg.dls)) {
      for (const c of Object.keys(own)) { try { await X.close(c, 1, 0.01); await cancelTrig(c); } catch (e) { say(`HATA ${c} kapatılamadı: ${e.message}`, true); } delete own[c]; }
      B.st.paused = true; say(`DUR: günlük zarar sınırı (%${B.cfg.dls * 100}) aşıldı, bot pozisyonları kapatıldı. UTC gün sonuna kadar işlem yok.`, true);
    }
    if (B.st.paused) { B.st.lastBar = cur; save(); return; }
    /* çıkışlar: sinyal değişti */
    for (const c of Object.keys(own)) { const s = B.sig[c]; if (!s || s.err) continue;
      if (s.dir !== own[c].d) { try { await X.close(c, 1, 0.01); await cancelTrig(c); say(`KAPAT ${c} ${own[c].d > 0 ? "long" : "short"} (trend döndü) @ ~${PA.num(s.px, 4)}`, true); delete own[c]; } catch (e) { say(`HATA ${c} kapatılamadı: ${e.message}`, true); } } }
    /* girişler */
    const S2 = Object.keys(own).length ? await X.state(ag.user) : S; let used = S2.positions.filter(p => own[p.coin]).reduce((a, p) => a + Math.abs(p.ntl || 0), 0);
    for (const s of sigs) {
      if (s.err || !s.dir || own[s.coin]) continue;
      if (Object.keys(own).length >= B.cfg.maxPos) break;
      if (pos(s.coin)) { continue; }                                         // senin elle açtığın pozisyona dokunma
      const mid = await X.mid(s.coin);
      const q = Math.min(eq * B.cfg.risk / s.sd, Math.max(0, eq * B.cfg.lev - used) / mid, B.cfg.maxOrder / mid);
      const minN = B.cfg.tp ? 23 : 12;                                      // kısmi kâr alınacaksa yarısı da ≥ ~11 $ olmalı
      let qq = q; if (qq * mid < minN) { const q2 = minN / mid; if (q2 * s.sd <= eq * B.cfg.risk * 3 && q2 * mid <= Math.max(0, eq * B.cfg.lev - used)) qq = q2; else continue; } // borsa en az ~10 $ ister: küçük sermayede risk en fazla 3 katına çıkabilir
      const q0 = qq;
      try {
        await X.leverage(s.coin, B.cfg.lev, true).catch(() => { });
        const stop = mid - s.dir * s.sd; const r = await X.order({ coin: s.coin, buy: s.dir > 0, size: q0, kind: "market", slip: 0.005, sl: stop });
        const f = r.res?.data?.statuses?.[0]?.filled;
        if (!f) { say(`${s.coin}: piyasa emri dolmadı, atlandı`); await cancelTrig(s.coin); continue; }
        own[s.coin] = { d: s.dir, q: +f.totalSz, entry: +f.avgPx, stop, t: Date.now() }; used += +f.totalSz * +f.avgPx;
        if (B.cfg.tp) { const tpx = +f.avgPx + s.dir * B.cfg.tp * s.sd;
          try { await X.order({ coin: s.coin, buy: s.dir < 0, size: +f.totalSz / 2, kind: "limit", price: tpx, reduce: true }); own[s.coin].tp = tpx; }
          catch (e) { say(`${s.coin}: kâr al emri konamadı (${e.message}); pozisyon yalnızca trend/stop ile yönetilecek`); } }
        say(`AÇ ${s.coin} ${s.dir > 0 ? "LONG" : "SHORT"} ${PA.num(+f.totalSz, 5)} (~${PA.num(+f.totalSz * +f.avgPx, 0)} $) @ ${PA.num(+f.avgPx, 4)}, stop ${PA.num(stop, 4)} (risk ~${PA.num(+f.totalSz * s.sd, 2)} $)`, true);
      } catch (e) {
        say(`HATA ${s.coin} açılamadı: ${e.message}`, true);
        try { const S3 = await X.state(ag.user); const p = S3.positions.find(p => p.coin === s.coin && !p.dex);   // emir doldu ama stop reddedildiyse: sahiplen ve stopu ayrıca koy
          if (p && Math.sign(p.szi) === s.dir) { const stop = p.entry - s.dir * s.sd; await X.tpsl(s.coin, null, stop); own[s.coin] = { d: s.dir, q: Math.abs(p.szi), entry: p.entry, stop, t: Date.now() }; say(`${s.coin}: pozisyon açılmış, stop ayrıca kondu (${PA.num(stop, 4)})`, true); } } catch (e2) { say(`HATA ${s.coin} stop konamadı: ${e2.message} – elle kontrol et!`, true); }
      }
    }
    B.st.lastBar = cur; B.st.lastRun = Date.now(); save();
  } catch (e) { say("HATA tur: " + (e.message || e)); }
  finally { B.busy = false; render(); }
}
/* kısmi kâr alındı mı? (2 dakikada bir) → alındıysa stopu girişe çek */
async function watchTp() {
  const own = B.st.owned || {}; const pend = Object.keys(own).filter(c => own[c].tp && !own[c].half); if (!pend.length || B.busy) return;
  const ag = X.agent(); if (!ag?.unlocked) return;
  try { const S = await X.state(ag.user);
    for (const c of pend) { const p = S.positions.find(p => p.coin === c && !p.dex); if (!p) continue;
      if (Math.abs(p.szi) <= own[c].q * 0.6) { await cancelTrig(c); await X.tpsl(c, null, own[c].entry); own[c].half = true; own[c].stop = own[c].entry; own[c].q = Math.abs(p.szi);
        say(`${c}: yarısı kârla kapandı (${PA.num(own[c].tp, 4)}), kalan yarının stopu girişe çekildi (${PA.num(own[c].entry, 4)})`, true); save(); } }
  } catch (e) { say(`HATA kâr al kontrolü: ${e.message}`); }
}
async function cancelTrig(coin) {
  try { const ag = X.agent(); const S = await X.state(ag.user); for (const o of S.orders.filter(o => o.coin === coin && (o.isTrigger || o.reduceOnly))) await X.cancel(coin, o.oid).catch(() => { }); } catch { }
}
async function killAll() {
  const own = B.st.owned || {}; for (const c of Object.keys(own)) { try { await X.close(c, 1, 0.01); await cancelTrig(c); say(`KAPAT ${c} (elle durdurma)`, true); delete own[c]; } catch (e) { say(`HATA ${c}: ${e.message}`, true); } }
  B.cfg.on = false; save(); render();
}

/* ---- arayüz ---- */
/* backtest: 8 majör ~2 yıl, risk %0,5, en fazla 4 pozisyon, ücret/kayma/fonlama dahil (kripto-bot/bot/portfolio.py) */
const PROF = {
  1: { n: "Dengeli: yarısı 1R'de kâr, sonra stop girişe (önerilen)", d: "Fiyat stop mesafesi kadar lehine gidince yarısı kârla kapanır, kalan yarının stopu girişe çekilir. Backtest: işlemlerin %39'u kârlı, +%50, en büyük düşüş %8,6 (görülmemiş coinlerde %33 kârlı, +%14)." },
  0: { n: "Saf trend: kâr alma yok (en yüksek getiri)", d: "Backtest: işlemlerin %28'i kârlı, +%85, en büyük düşüş %12,8 (görülmemiş coinlerde %22, +%24). Kazanç az sayıdaki büyük trendden gelir." },
  2: { n: "Uzun hedef: yarısı 2R'de", d: "Backtest: işlemlerin %30'u kârlı, +%67, en büyük düşüş %9,3." },
  0.5: { n: "Yüksek başarı: yarısı 0,5R'de (düşük kâr, önerilmez)", d: "Backtest: işlemlerin %55'i kârlı ama getiri yalnızca +%23; görülmemiş coinlerde %50 kârlı ve −%16 zarar. Yüksek başarı oranı burada kâr değil." } };
function render() {
  const el = $("#botBox"); if (!el || PA.curTab?.() !== "cuzdan") return; if (el.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return;
  const c = B.cfg, own = B.st.owned || {}, ag = X.agent(); const next = (Math.floor(Date.now() / IV) + 1) * IV + 60e3;
  const live = c.mode === "canli";
  const rows = c.coins.map(k => { const s = B.sig[k] || {}; const o = own[k];
    return `<tr><td><b>${esc(k)}</b></td><td class="${s.dir > 0 ? "pos" : s.dir < 0 ? "neg" : "sub"}">${s.err ? '<span class="sub">' + esc(s.err) + "</span>" : s.dir > 0 ? "LONG" : s.dir < 0 ? "SHORT" : "bekle"}</td>
      <td class="r">${s.px ? PA.num(s.px, s.px < 10 ? 4 : 2) : "—"}</td><td class="r">${s.sd ? PA.num(s.sd / s.px * 100, 1) + "%" : "—"}</td>
      <td>${o ? `<b class="${o.d > 0 ? "pos" : "neg"}">${o.d > 0 ? "long" : "short"}</b> ${PA.num(o.q, 4)} @ ${PA.num(o.entry, 4)} <span class="sub">stop ${PA.num(o.stop, 4)}${o.tp && !o.half ? " · kâr al " + PA.num(o.tp, 4) : o.half ? " · yarısı alındı" : ""}</span>` : '<span class="sub">—</span>'}</td></tr>`; }).join("");
  el.innerHTML = `<div class="flex"><h2 style="margin:0">Otomatik bot <span class="sub">4 saatlik trend · ${c.coins.length} majör</span></h2>
      <span class="pill ${c.on ? (live ? "bad" : "good") : ""}">${c.on ? (live ? "CANLI" : "sinyal modu") : "kapalı"}</span></div>
    <p class="sub">Trend yönünde girer, trend dönünce çıkar; stop borsada durur. ${PROF[c.tp]?.d || ""} <b>Geçmiş, geleceği garanti etmez.</b></p>
    <div class="grid g4 mt">
      <div class="stat"><div class="k">Mod</div><div class="v sm"><select id="botMode"><option value="sinyal"${!live ? " selected" : ""}>Sinyal (emir yok)</option><option value="canli"${live ? " selected" : ""}>Canlı (gerçek emir)</option></select></div><div class="d">${live ? (ag?.unlocked ? "terminal kilidi açık" : '<span class="neg">terminal kilitli</span>') : "yalnızca izler"}</div></div>
      <div class="stat"><div class="k">Bot sermayesi ($)</div><div class="v sm"><input id="botCap" data-num inputmode="decimal" value="${c.cap}" style="width:90px"></div><div class="d">hesabın en fazla bu kadarı kullanılır</div></div>
      <div class="stat"><div class="k">İşlem başına risk</div><div class="v sm"><select id="botRisk">${[0.0025, 0.005, 0.0075, 0.01].map(v => `<option value="${v}"${c.risk === v ? " selected" : ""}>%${PA.num(v * 100, 2)}</option>`).join("")}</select></div><div class="d">stop'a kadar ≈ ${PA.num(c.cap * c.risk, 2)} $${c.cap * c.risk / 0.06 < 12 ? " (küçük sermayede emir en az 12 $, risk biraz artar)" : ""}</div></div>
      <div class="stat"><div class="k">Sonraki tur</div><div class="v sm">${utc(next)}</div><div class="d">son: ${B.st.lastRun ? utc(B.st.lastRun) : "—"}${B.busy ? " · çalışıyor…" : ""}</div></div></div>
    <div class="stat mt"><div class="k">Kâr alma / başarı oranı</div><div class="v sm"><select id="botTp">${Object.entries(PROF).map(([v, p]) => `<option value="${v}"${+v === c.tp ? " selected" : ""}>${p.n}</option>`).join("")}</select></div></div>
    <div class="row mt" style="gap:6px;flex-wrap:wrap">
      <button class="btn ${c.on ? "" : "pri"}" id="botOn">${c.on ? "Durdur" : "Başlat"}</button><button class="btn" id="botNow">Şimdi hesapla</button>
      ${Object.keys(own).length ? '<button class="btn" id="botKill" style="color:var(--neg)">Bot pozisyonlarını kapat ve durdur</button>' : ""}</div>
    <div class="scroll mt"><table class="compact"><tr><th>Coin</th><th>Sinyal</th><th class="r">Fiyat</th><th class="r">Stop mesafesi</th><th>Bot pozisyonu</th></tr>${rows}</table></div>
    <p class="sub">Sinyaller ${B.sigAt ? utc(B.sigAt) : "—"} itibarıyla, kapanmış 4 saatlik mumlardan. Aynı anda en fazla ${c.maxPos} pozisyon, kaldıraç ≤ ${c.lev}x, tek emir ≤ ${c.maxOrder} $, gün içi %${PA.num(c.dls * 100, 0)} zararda durur${B.st.paused ? ' <b class="neg">(bugün durduruldu)</b>' : ""}.
      Bot yalnızca kendi açtığı pozisyonları yönetir. <b>Uygulama açıkken çalışır</b> (masaüstü uygulaması önerilir); kapalıyken stoplar borsada durur, yeni giriş/çıkış bir sonraki açılışta yapılır.</p>
    <details class="mt"><summary>Kayıt (${B.log.length})</summary><div class="sub" style="max-height:260px;overflow:auto">${B.log.slice(0, 60).map(x => `<div>${utc(x.t)} · ${esc(x.m)}</div>`).join("") || "—"}</div></details>`;
}
document.addEventListener("click", async e => {
  const t = e.target;
  if (t.closest("#botOn")) { if (!B.cfg.on && B.cfg.mode === "canli" && !confirm(`Bot CANLI modda başlayacak ve gerçek emir verecek.\nBot sermayesi: ${B.cfg.cap} $ · işlem başına risk: %${B.cfg.risk * 100}\nDevam edilsin mi?`)) return;
    B.cfg.on = !B.cfg.on; save(); say(B.cfg.on ? `Bot başlatıldı (${B.cfg.mode === "canli" ? "CANLI" : "sinyal"})` : "Bot durduruldu"); if (B.cfg.on) cycle(true); return; }
  if (t.closest("#botNow")) { cycle(true, !B.cfg.on || B.cfg.mode !== "canli"); return; }
  if (t.closest("#botKill")) { if (confirm("Botun açtığı tüm pozisyonlar piyasa emriyle kapatılsın ve bot durdurulsun mu?")) killAll(); return; }
});
document.addEventListener("change", e => {
  const id = e.target.id;
  if (id === "botMode") { if (e.target.value === "canli" && B.cfg.on && !confirm("Canlı moda geçilsin mi? Bot gerçek emir verecek.")) { e.target.value = "sinyal"; return; } B.cfg.mode = e.target.value; save(); say("Mod: " + (B.cfg.mode === "canli" ? "CANLI" : "sinyal")); }
  if (id === "botCap") { const v = PA.parseNum(e.target.value); if (v >= 15) { B.cfg.cap = v; save(); render(); } }
  if (id === "botTp") { B.cfg.tp = +e.target.value; save(); say("Kâr alma: " + PROF[B.cfg.tp].n); }
  if (id === "botRisk") { B.cfg.risk = +e.target.value; save(); render(); }
});
/* zamanlayıcı: dakikada bir; yeni 4 saatlik mum kapanışından ≥ 1 dk sonra tur atar */
let tick = 0; setInterval(() => { if (B.cfg.on && Date.now() % IV >= 60e3) cycle(false); else if (PA.curTab?.() === "cuzdan") render(); if (B.cfg.on && B.cfg.mode === "canli" && ++tick % 2 === 0) watchTp(); }, 60e3);
const base = PA.views.cuzdan; if (base) PA.views.cuzdan = () => { base(); render(); if (!B.sigAt || Date.now() - B.sigAt > 10 * 60e3) cycle(true, true); };
setTimeout(() => { if (B.cfg.on) cycle(false); }, 8000);
})();
