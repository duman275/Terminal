/* Cybernetic – Altın & emtia sekmesi (#t-altin)
   Kapalıçarşı: finans.truncgil.com v4 (herkese açık, CORS *, birkaç dakikada bir güncellenir).
   Anlık: Hyperliquid xyz yan borsası (GOLD/SILVER/PLATINUM/PALLADIUM/COPPER/CL/BRENTOIL/NATGAS) bbo WebSocket'i
   + OKX USDT-TRY (3 sn). Çarşı fiyatı, son çarşı verisinden bu yana ons × dolar/TL'deki değişimle anlık güncellenir:
   anlık = çarşı × (ons×kur şimdi ÷ ons×kur çarşı verisi geldiğinde). Yalnızca sekme açıkken çalışır; çıkınca 60 sn sonra kapanır. */
"use strict";
(() => {
const { $, esc } = PA;
const TG = "https://finans.truncgil.com/v4/today.json";
const OKX = "https://www.okx.com/api/v5/market/ticker?instId=USDT-TRY";
const WSU = "wss://api.hyperliquid.xyz/ws";
const OZ = 31.1034768;   // 1 troy ons = 31,1034768 g
/* Kapalıçarşı ürünleri: [truncgil anahtarı, ad, açıklama, metal] */
const PROD = [
  ["GRA", "Gram altın", "24 ayar (995) · perakende", "GOLD"],
  ["HAS", "Has altın", "999,9 · toptan, gram", "GOLD"],
  ["CEYREKALTIN", "Çeyrek altın", "22 ayar · 1,75 g", "GOLD"],
  ["YARIMALTIN", "Yarım altın", "22 ayar · 3,5 g", "GOLD"],
  ["TAMALTIN", "Tam altın", "22 ayar · 7 g", "GOLD"],
  ["CUMHURIYETALTINI", "Cumhuriyet altını", "22 ayar · 7,216 g", "GOLD"],
  ["ATAALTIN", "Ata altın", "22 ayar · 7,216 g", "GOLD"],
  ["RESATALTIN", "Reşat altın", "22 ayar · 7,216 g", "GOLD"],
  ["HAMITALTIN", "Hamit altın", "22 ayar · 7,216 g", "GOLD"],
  ["IKIBUCUKALTIN", "İkibuçuk altın", "22 ayar · 18 g", "GOLD"],
  ["GREMSEALTIN", "Gremse altın", "22 ayar · 17,5 g", "GOLD"],
  ["BESLIALTIN", "Beşli altın", "22 ayar · 36 g", "GOLD"],
  ["YIA", "22 ayar bilezik", "gram", "GOLD"],
  ["18AYARALTIN", "18 ayar altın", "gram", "GOLD"],
  ["14AYARALTIN", "14 ayar altın", "gram", "GOLD"],
  ["GUMUS", "Gram gümüş", "gram", "SILVER"],
  ["GPL", "Gram platin", "gram", "PLATINUM"],
  ["PAL", "Gram paladyum", "gram", "PALLADIUM"],
];
/* dünya emtiaları (Hyperliquid xyz) */
const COM = [
  ["GOLD", "Altın", "ons", 1], ["SILVER", "Gümüş", "ons", 1], ["PLATINUM", "Platin", "ons", 1], ["PALLADIUM", "Paladyum", "ons", 1],
  ["COPPER", "Bakır", "libre", 0], ["CL", "Ham petrol (WTI)", "varil", 0], ["BRENTOIL", "Brent petrol", "varil", 0], ["NATGAS", "Doğal gaz", "MMBtu", 0],
];
const A = PA.altin = { tg: null, tgAt: 0, tgUpd: "", base: {}, px: {}, pxAt: {}, prev: {}, cd: {}, cdAt: 0, ctxAt: 0, usd: 0, usdAt: 0, usdPrev: 0, ws: null, fails: 0, offAt: 0, built: false, last: {} };
let cfg = { p: "CEYREKALTIN", n: 1 }; try { cfg = { ...cfg, ...JSON.parse(localStorage.getItem("pa-altin") || "{}") }; } catch { }
const saveCfg = () => { try { localStorage.setItem("pa-altin", JSON.stringify(cfg)); } catch { } };
const on = () => PA.curTab?.() === "altin" && !document.hidden;
/* v835: her isteğe 8 sn zaman aşımı (telefonda takılan istek "meşgul" bayrağını kilitleyip veriyi dakikalarca durduruyordu) */
const getj = (u, o) => { const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 8000);
  return PA.getJSON(u, { cache: "no-store", ...(o || {}), signal: ac.signal }).finally(() => clearTimeout(t)); };
/* son değerler cihazda: sekme açılınca beklemeden gösterilir, canlı veri gelince yenilenir */
const CK = "pa-altin-son";
try { const c = JSON.parse(localStorage.getItem(CK) || "null"); if (c && Date.now() - c.t < 3 * 864e5) { A.tg = c.tg || null; A.tgUpd = c.tg?.Update_Date || ""; Object.assign(A.px, c.px || {}); Object.assign(A.prev, c.prev || {}); A.usd = c.usd || 0; A.usdPrev = c.usdPrev || 0; A.fromCache = true; } } catch { }
let ckAt = 0, ckTg = null; const saveCk = () => { if (Date.now() - ckAt < 30e3 && ckTg === A.tg) return; if (!A.tg && !A.px.GOLD) return; ckAt = Date.now(); ckTg = A.tg; try { localStorage.setItem(CK, JSON.stringify({ t: Date.now(), tg: A.tg, px: A.px, prev: A.prev, usd: A.usd, usdPrev: A.usdPrev })); } catch { } };
const wkend = () => { const d = new Date(Date.now() + 3 * 36e5); const g = d.getUTCDay(); return g === 6 || g === 0; };
const NF = {}; const fx = (v, d) => (NF[d] || (NF[d] = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v);
const tl = (v, d = 2) => v > 0 ? fx(v, d) + " ₺" : "—";
const usd = (v, d = 2) => v > 0 ? "$" + fx(v, d) : "—";
const pc = v => v == null || !isFinite(v) ? "—" : (v >= 0.005 ? "+" : "") + fx(Math.abs(v) < 0.005 ? 0 : v, 2) + "%";
const cls = v => v > 0 ? "pos" : v < 0 ? "neg" : "";
const sig = v => v >= 1000 ? PA.num(v, 1) : v >= 100 ? PA.num(v, 2) : v >= 10 ? PA.num(v, 3) : PA.num(v, 4);

/* ---- veri ---- */
const usdTry = () => A.usd > 0 && Date.now() - A.usdAt < 60e3 ? A.usd : (A.tg?.USD?.Selling || A.usd || 0);
const theo = m => { const p = A.px[m], k = usdTry(); return p > 0 && k > 0 ? p * k / OZ : 0; };   // gram başına TL (ons × kur ÷ 31,10)
const kOf = m => { const b = A.base[m], t = theo(m); return b > 0 && t > 0 ? t / b : 1; };
async function loadTg() {
  try { const d = await getj(TG + "?t=" + Math.floor(Date.now() / 30e3)); if (!d?.GRA) return;
    A.tg = d; A.tgAt = Date.now();
    if (d.Update_Date !== A.tgUpd) { A.tgUpd = d.Update_Date; A.base = {}; }   // yeni çarşı verisi: anlık çarpan sıfırlanır
    A.tgErr = ""; } catch (e) { A.tgErr = A.tg ? "" : "Kapalıçarşı verisi alınamadı"; A.tgAt = Date.now() - 50e3; } }
async function loadUsd() {
  try { const t = (await getj(OKX)).data?.[0]; if (t?.last) { A.usd = +t.last; A.usdAt = Date.now(); A.usdPrev = +t.open24h || A.usdPrev; } } catch { } }
async function loadCtx() {
  try { const [m, c] = await PA.hlCtx("xyz", 25e3); m.universe.forEach((u, i) => { const s = u.name.replace(/^xyz:/, ""); const x = c[i];
    if (!COM.some(r => r[0] === s)) return; A.prev[s] = +x.prevDayPx; if (!(Date.now() - (A.pxAt[s] || 0) < 10e3)) { A.px[s] = +x.midPx || +x.markPx; A.pxAt[s] = Date.now(); } }); A.ctxAt = Date.now(); } catch { } }
async function loadCandles() {
  const st = Date.now() - 7 * 864e5;
  await Promise.all(COM.map(async ([s]) => { try {
    const r = await getj("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin: "xyz:" + s, interval: "1h", startTime: st } }) });
    if (Array.isArray(r) && r.length) A.cd[s] = r.map(k => [k.t, +k.c]); } catch { } }));
  A.cdAt = Date.now(); A.chartDirty = true; }

/* ---- canlı: Hyperliquid bbo ---- */
function wsOpen() {
  if (A.ws && A.ws.readyState <= 1) return;
  try { const ws = A.ws = new WebSocket(WSU); A.wsAt = Date.now();
    ws.onopen = () => { A.fails = 0; A.wsMsg = Date.now(); for (const [s] of COM) ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "bbo", coin: "xyz:" + s } }));
      ws._p = setInterval(() => { try { ws.send('{"method":"ping"}'); } catch { } }, 20e3); };
    ws.onmessage = m => { if (ws !== A.ws) return; A.wsMsg = Date.now(); let d; try { d = JSON.parse(m.data); } catch { return; }
      if (d.channel !== "bbo") return; const q = d.data?.bbo; if (!q?.[0] || !q?.[1]) return;
      const s = String(d.data.coin).replace(/^xyz:/, ""); A.px[s] = (+q[0].px + +q[1].px) / 2; A.pxAt[s] = Date.now(); A.dirty = true; };
    ws.onclose = () => { clearInterval(ws._p); if (A.ws !== ws) return; A.ws = null; A.fails++; setTimeout(() => { if (on()) wsOpen(); }, Math.min(60e3, 2000 * 2 ** Math.min(5, A.fails))); };
  } catch { } }
function wsClose() { const w = A.ws; A.ws = null; try { clearInterval(w?._p); w?.close(); } catch { } }

/* ---- çizim ---- */
function build() {
  const box = $("#altBody"); if (!box) return;
  box.innerHTML = `
  <div class="card"><div class="flex"><h2 style="margin:0"><span class="livedot" data-al="dot"></span> Gram altın · anlık</h2><span class="sub" data-al="st"></span></div>
    <div class="altHero mt">
      <div><div class="sub">Gram altın (satış)</div><div class="altBig" data-al="gram">—</div><div data-al="gramCh" class="sub">—</div></div>
      <div><div class="sub">Ons altın</div><div class="altMid" data-al="ons">—</div><div data-al="onsCh" class="sub">—</div></div>
      <div><div class="sub">Dolar / TL</div><div class="altMid" data-al="usd">—</div><div data-al="usdCh" class="sub">—</div></div>
      <div><div class="sub">Gram gümüş</div><div class="altMid" data-al="gum">—</div><div data-al="gumCh" class="sub">—</div></div>
    </div>
    <p class="sub mt" data-al="prim"></p>
  </div>
  <div class="card mt"><div class="flex"><h2 style="margin:0">Kapalıçarşı</h2><span class="sub" data-al="tgSt"></span></div>
    <div class="scroll mt"><table class="altTbl"><thead><tr><th>Ürün</th><th class="r">Alış</th><th class="r">Satış</th><th class="r xm">Makas</th><th class="r">Bugün</th></tr></thead><tbody>
    ${PROD.map(([k, n, a]) => `<tr data-alr="${k}"><td><b>${esc(n)}</b><div class="sub">${esc(a)}</div></td><td class="r" data-alc="${k}:b">—</td><td class="r" data-alc="${k}:s">—</td><td class="r xm sub" data-alc="${k}:m">—</td><td class="r" data-alc="${k}:c">—</td></tr>`).join("")}
    </tbody></table></div>
    <p class="sub">Alış: kuyumcunun senden aldığı fiyat (bozdururken), satış: sana sattığı fiyat. Çarşı verisi finans.truncgil.com'dan (birkaç dakikada bir); aradaki sürede fiyatlar ons altın (Hyperliquid) ve dolar/TL (OKX) değişimiyle anlık güncellenir. Kuyumcudan kuyumcuya ve işçilikle fark olabilir.</p>
  </div>
  <div class="card mt"><h2 style="margin:0">Hesapla</h2>
    <div class="altCalc mt"><select data-al="cp">${PROD.map(([k, n]) => `<option value="${k}" ${k === cfg.p ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
      <input data-al="cn" inputmode="decimal" value="${esc(String(cfg.n))}" aria-label="Adet / gram"></div>
    <div class="altHero mt" data-al="calc"></div>
  </div>
  <div class="card mt"><div class="flex"><h2 style="margin:0"><span class="livedot" data-al="dot2"></span> Dünya emtia fiyatları</h2><span class="sub">Hyperliquid · anlık</span></div>
    <div class="scroll mt"><table class="altTbl"><thead><tr><th>Emtia</th><th class="r">Fiyat</th><th class="r">24 sa</th><th class="r xm">TL</th><th class="r">7 gün</th></tr></thead><tbody>
    ${COM.map(([s, n, u]) => `<tr><td><b>${esc(n)}</b><div class="sub">$ / ${esc(u)}</div></td><td class="r" data-alg="${s}:p">—</td><td class="r" data-alg="${s}:c">—</td><td class="r xm sub" data-alg="${s}:t">—</td><td class="r" data-alg="${s}:k"></td></tr>`).join("")}
    </tbody></table></div>
    <p class="sub" data-al="ratio"></p>
    <p class="sub">Fiyatlar Hyperliquid'deki vadeli (perp) kontratların orta fiyatı; dayanak piyasa (COMEX, NYMEX) kapalıyken (hafta sonu) kontrat işlem görmeye devam eder, fark açılabilir.</p>
  </div>`;
  A.built = true; A.last = {};
}
const set = (sel, html, v) => { const el = A.el[sel] || (A.el[sel] = $("#altBody")?.querySelector(sel)); if (!el) return;
  if (A.last[sel] === html) return; const pv = A.lastV[sel]; A.last[sel] = html; el.innerHTML = html;
  if (v != null && pv != null && v !== pv) { el.classList.remove("flup", "fldn"); el.classList.add(v > pv ? "flup" : "fldn"); clearTimeout(el._ft); el._ft = setTimeout(() => el.classList.remove("flup", "fldn"), 900); }
  if (v != null) A.lastV[sel] = v; };
A.el = {}; A.lastV = {};
function draw() {
  if (!A.built || !$("#altBody")?.firstElementChild) { A.el = {}; A.lastV = {}; build(); }
  const T = A.tg; const now = Date.now();
  // çarpanların tabanı: yeni çarşı verisi geldiğinde ilk kez ons×kur bilinince
  for (const m of ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"]) if (T && !A.base[m] && theo(m) > 0) A.base[m] = theo(m);
  const live = (k, f) => { const r = T?.[k]; const p = PROD.find(x => x[0] === k); if (!r || !(r[f] > 0)) return 0; return r[f] * kOf(p?.[3] || "GOLD"); };
  const ch = k => { const r = T?.[k]; const p = PROD.find(x => x[0] === k); if (!r || r.Change == null) return null; return ((1 + r.Change / 100) * kOf(p?.[3] || "GOLD") - 1) * 100; };
  const g = live("GRA", "Selling");
  set('[data-al="gram"]', tl(g), g); set('[data-al="gramCh"]', `<span class="${cls(ch("GRA"))}">${pc(ch("GRA"))}</span> bugün`);
  const on1 = A.px.GOLD, onp = A.prev.GOLD; set('[data-al="ons"]', usd(on1, 1), on1); set('[data-al="onsCh"]', `<span class="${cls(on1 / onp - 1)}">${onp ? pc((on1 / onp - 1) * 100) : "—"}</span> 24 sa`);
  const u = usdTry(); set('[data-al="usd"]', u ? fx(u, 3) + " ₺" : "—", u);
  set('[data-al="usdCh"]', A.usdPrev && A.usd ? `<span class="${cls(A.usd / A.usdPrev - 1)}">${pc((A.usd / A.usdPrev - 1) * 100)}</span> 24 sa · OKX USDT` : (A.tg?.USD ? "çarşı kuru" : "—"));
  const gm = live("GUMUS", "Selling"); set('[data-al="gum"]', tl(gm), gm); set('[data-al="gumCh"]', `<span class="${cls(ch("GUMUS"))}">${pc(ch("GUMUS"))}</span> bugün`);
  const th = theo("GOLD"), has = live("HAS", "Selling");
  set('[data-al="prim"]', th && has ? `Ons × dolar/TL ÷ 31,10 = <b>${tl(th)}</b> (saf altının gram değeri) · çarşıda has altın ${tl(has)} → fark <b class="${cls(has / th - 1)}">${pc((has / th - 1) * 100)}</b>. Fark büyükse çarşı ons'tan pahalı/ucuz demektir.` : "");
  const ageS = T ? Math.max(0, (now - Date.parse(A.tgUpd.replace(" ", "T") + "+03:00")) / 1000) : null;
  const liveOk = now - (A.pxAt.GOLD || 0) < 15e3;
  set('[data-al="st"]', (liveOk ? "anlık" : A.fromCache && A.px.GOLD ? "son kayıtlı değer · canlı bekleniyor" : "bekleniyor") + (wkend() ? " · hafta sonu: piyasalar kapalı, fiyat az değişir" : "")); set('[data-al="dot"]', ""); set('[data-al="dot2"]', "");
  for (const d of ["dot", "dot2"]) { const el = A.el[`[data-al="${d}"]`]; if (el) el.classList.toggle("off", !liveOk); }
  set('[data-al="tgSt"]', A.tgErr ? `<span class="neg">${esc(A.tgErr)}</span>` : T ? `çarşı verisi ${ageS < 90 ? "az önce" : Math.round(ageS / 60) + " dk önce"} · ${esc(trIso(Date.now() - ageS * 1000).slice(11, 16))} UTC+3` : "yükleniyor…");
  for (const [k] of PROD) {
    const b = live(k, "Buying"), s = live(k, "Selling"), c = ch(k);
    set(`[data-alc="${k}:b"]`, b ? tl(b) : "—", b); set(`[data-alc="${k}:s"]`, s ? tl(s) : "—", s);
    set(`[data-alc="${k}:m"]`, b && s ? "%" + PA.num((s / b - 1) * 100, 2) : "—");
    set(`[data-alc="${k}:c"]`, `<span class="${cls(c)}">${pc(c)}</span>`);
  }
  // hesap
  const n = PA.parseNum(cfg.n) || 0; const pb = live(cfg.p, "Buying"), ps = live(cfg.p, "Selling");
  set('[data-al="calc"]', `<div><div class="sub">Alırsan öderin</div><div class="altMid">${tl(ps * n)}</div><div class="sub">${u ? usd(ps * n / u) : ""}</div></div>
    <div><div class="sub">Bozdurursan alırsın</div><div class="altMid">${tl(pb * n)}</div><div class="sub">${u ? usd(pb * n / u) : ""}</div></div>
    <div><div class="sub">Alıp hemen bozdurma kaybı</div><div class="altMid neg">${ps && pb ? tl((ps - pb) * n) : "—"}</div><div class="sub">makas</div></div>`);
  // dünya
  for (const [s, , , isOz] of COM) {
    const p = A.px[s], pv = A.prev[s];
    set(`[data-alg="${s}:p"]`, p ? "$" + sig(p) : "—", p);
    set(`[data-alg="${s}:c"]`, `<span class="${cls(p / pv - 1)}">${p && pv ? pc((p / pv - 1) * 100) : "—"}</span>`);
    set(`[data-alg="${s}:t"]`, p && u ? (isOz ? PA.num(p * u / OZ, 2) + " ₺/g" : PA.num(p * u, 2) + " ₺") : "—");
  }
  if (A.chartDirty) { A.chartDirty = false; for (const [s] of COM) { const el = $("#altBody")?.querySelector(`[data-alg="${s}:k"]`); const d = A.cd[s]; if (el && d?.length > 2) el.innerHTML = PA.spark(d.map(x => x[1]), 80, 22); } }
  const go = A.px.GOLD, si = A.px.SILVER; set('[data-al="ratio"]', go && si ? `Altın/gümüş oranı <b>${PA.num(go / si, 1)}</b> (1 ons altın = ${PA.num(go / si, 1)} ons gümüş; tarihsel ortalama ~60–80, yüksekse gümüş görece ucuz).` : "");
}

/* ---- döngü ---- */
let tick = 0;
setInterval(() => {
  if (!on()) { if (A.ws && !A.offAt) A.offAt = Date.now(); if (A.offAt && Date.now() - A.offAt > 60e3) { wsClose(); A.offAt = 0; } return; }
  A.offAt = 0; tick++; const now = Date.now();
  wsOpen();
  /* bağlantı açık görünüp susmuşsa (telefon uykudan dönünce sık olur) yeniden bağlan */
  if (A.ws && A.ws.readyState === 1 && now - (A.wsMsg || now) > 45e3) { try { A.ws.close(); } catch { } }
  if (A.ws && A.ws.readyState === 0 && now - (A.wsAt || now) > 12e3) { try { A.ws.close(); } catch { } }
  if (now - A.usdAt > 3000 && !A.usdBusy) { A.usdBusy = true; loadUsd().finally(() => { A.usdBusy = false; A.dirty = true; }); }
  if (now - A.tgAt > 60e3 && !A.tgBusy) { A.tgBusy = true; loadTg().finally(() => { A.tgBusy = false; A.dirty = true; }); }
  if (now - A.ctxAt > 30e3 && !A.ctxBusy) { A.ctxBusy = true; loadCtx().finally(() => { A.ctxBusy = false; A.dirty = true; }); }
  if (now - A.cdAt > 5 * 60e3 && !A.cdBusy) { A.cdBusy = true; loadCandles().finally(() => { A.cdBusy = false; }); }
  if (A.dirty || A.chartDirty || tick % 5 === 0) { A.dirty = false; saveCk(); try { draw(); } catch (e) { console.error(e); } }
}, 1000);
document.addEventListener("change", e => { const t = e.target; if (t.matches?.('[data-al="cp"]')) { cfg.p = t.value; saveCfg(); A.dirty = true; } });
document.addEventListener("input", e => { const t = e.target; if (t.matches?.('[data-al="cn"]')) { cfg.n = t.value; saveCfg(); A.dirty = true; } });
PA.views.altin = () => { if (!$("#altBody")?.firstElementChild) { A.built = false; A.el = {}; A.lastV = {}; } A.dirty = true; try { draw(); } catch (e) { console.error(e); } PA.renderStrategy?.("altin"); };
})();
