/* Cybernetic – Sektörler sekmesi: piyasa istatistikleri + kategoriler (gelir liderleri, geri alım & yakım, deflasyonist, ürün-token uyumu,
   en faydalılar, ucuz değerleme, büyüyen gelir, RWA, yapay zekâ, altyapı, L1, L2, DePIN, DeFi …).
   Listeler ve gelir verisi data/sectors.json'dan (scripts/deep_sectors.py, ~2 saatte bir: CoinGecko + DefiLlama).
   Canlı: Binance WebSocket tüm piyasa (~1 sn) → yoksa Hyperliquid (5 sn) → yoksa OKX spot (20 sn). Piyasa değeri, F/K, verim canlı fiyatla
   yeniden hesaplanır. Bağlantı yalnızca sekme açıkken; çıkınca 60 sn sonra kapanır. Hücreler yerinde güncellenir (≤1 sn), sıralama 10 sn'de bir. */
"use strict";
(() => {
const { $, esc } = PA;
const Z = PA.sectors = { d: null, at: 0, cat: "rev", sort: null, dir: -1, more: false, px: {}, ws: null, wsOk: false, wsAt: 0, fails: 0, away: 0, hlAt: 0, okAt: 0,
  flash: {}, cells: null, built: "", lastSort: 0, loading: false };
try { const s = JSON.parse(localStorage.getItem("pa-sec") || "{}"); if (s.cat) Z.cat = s.cat; } catch { }
const save = () => { try { localStorage.setItem("pa-sec", JSON.stringify({ cat: Z.cat })); } catch { } };
const on = () => PA.curTab?.() === "sektor" && !document.hidden;
const big = v => v == null || !isFinite(v) ? "—" : PA.big(v);
const pct = (v, d = 1) => v == null || !isFinite(v) ? "—" : PA.pct(v, d);
const cl = v => v == null ? "" : v > 0 ? "pos" : v < 0 ? "neg" : "";
const sig = v => { if (v == null || !isFinite(v) || v <= 0) return "—";
  const d = v >= 1000 ? 0 : v >= 1 ? 2 : Math.min(10, 3 - Math.floor(Math.log10(v)));  /* 63.642 → $63,64 · 1.510 → $1.511 · 0,0024 → $0,002474 */
  return "$" + v.toLocaleString("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d }); };
/* logo: dosyadaki CoinGecko resmi (küçük boy); yüklenemezse coinicon.js baş harf rozeti koyar */
const logo = c => { const u = c.img && /^https:\/\//.test(c.img) ? c.img.replace("/large/", "/small/") : null;
  return u ? `<img class="cimg" src="${esc(u)}" data-alt="${esc(c.img)}" alt="" width="18" height="18" loading="lazy" decoding="async" data-sym="${esc(c.sym)}">` : PA.coinIcon({ sym: c.sym, cgId: c.id }, 18); };
const num = (v, d = 1) => v == null || !isFinite(v) ? "—" : v.toLocaleString("tr-TR", { maximumFractionDigits: d });

/* ---------- veri dosyası ---------- */
async function load(force) {
  if (Z.loading || (!force && Z.d && Date.now() - Z.at < 10 * 60e3)) return; Z.loading = true;
  const bases = ["data/", ...(PA.GH_REPO ? [`https://raw.githubusercontent.com/${PA.GH_REPO}/HEAD/data/`] : [])];
  try { for (const b of bases) { try { const d = await PA.getJSON(b + "sectors.json?t=" + Math.floor(Date.now() / 6e5)); if (d?.coins) { Z.d = d; Z.at = Date.now(); Z.built = ""; break; } } catch { } } }
  finally { Z.loading = false; }
}

/* ---------- canlı fiyat ---------- */
const accept = (c, p) => { if (!p || !isFinite(p)) return false; const r = p / (c.price || p); return r > 0.5 && r < 2; }; /* aynı sembollü farklı token / bayat dosyaya karşı */
/* kaynak önceliği: Binance > Bybit > Hyperliquid > OKX; üstteki kaynak 10 sn içinde fiyat verdiyse alttaki yazmaz */
const RANK = { Binance: 4, Bybit: 3, Hyperliquid: 2, OKX: 1 };
const setPx = (sym, p, c24, src, now) => { const o = Z.px[sym]; if (o && (RANK[o.src] || 0) > (RANK[src] || 0) && now - o.at < 10e3) return;
  if (o && o.p !== p) Z.flash[sym] = p > o.p ? 1 : -1; Z.px[sym] = { p, c24, at: now, src }; };
function wsOpen() {
  if (Z.ws || Z.fails > 6) return;
  let ws; try { ws = new WebSocket("wss://stream.binance.com:9443/ws/!miniTicker@arr"); } catch { Z.fails++; return; }
  Z.ws = ws; const t0 = Date.now();
  ws.onopen = () => { Z.wsOk = true; Z.fails = 0; };
  ws.onmessage = ev => { let a; try { a = JSON.parse(ev.data); } catch { return; } const now = Date.now(); Z.wsAt = now;
    for (const t of a) { const s = t.s; if (!s.endsWith("USDT")) continue; const c = +t.c, o = +t.o; setPx(s.slice(0, -4), c, o ? (c / o - 1) * 100 : null, "Binance", now); } };
  ws.onclose = () => { Z.ws = null; Z.wsOk = false; if (Date.now() - t0 < 5e3) Z.fails++; };
  ws.onerror = () => { try { ws.close(); } catch { } };
}
/* Bybit spot WebSocket: ekrandaki coinler için tickers.<SYM>USDT (her abonelik ayrı mesaj: geçersiz sembol diğerlerini bozmasın) */
Z.by = null; Z.bySubs = new Set(); Z.byFails = 0; Z.cg = {}; Z.cgAt = 0;
function byOpen() {
  if (Z.by || Z.byFails > 6) return; let ws; try { ws = new WebSocket("wss://stream.bybit.com/v5/public/spot"); } catch { Z.byFails++; return; }
  Z.by = ws; Z.bySubs = new Set(); const t0 = Date.now();
  ws.onopen = () => { Z.byFails = 0; Z.byPing = setInterval(() => { try { ws.send('{"op":"ping"}'); } catch { } }, 20e3); bySync(); };
  ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch { return; } const d = m.data; if (!d || !m.topic?.startsWith("tickers.")) return;
    const sym = String(d.symbol || "").replace(/USDT$/, ""); const p = +d.lastPrice, pc = +d.price24hPcnt; if (p) setPx(sym, p, isFinite(pc) ? pc * 100 : null, "Bybit", Date.now()); };
  ws.onclose = () => { clearInterval(Z.byPing); Z.by = null; if (Date.now() - t0 < 5e3) Z.byFails++; };
  ws.onerror = () => { try { ws.close(); } catch { } };
}
const shownSyms = () => { const tb = $("#secTbl"); return tb ? [...tb.querySelectorAll("[data-sp]")].map(e => Z.d?.coins[e.dataset.sp]?.sym).filter(s => s && /^[A-Z0-9]{2,12}$/.test(s)) : []; };
function bySync() { const ws = Z.by; if (!ws || ws.readyState !== 1) return;
  for (const s of shownSyms()) { if (Z.bySubs.has(s) || Z.bySubs.size >= 150) continue; Z.bySubs.add(s); try { ws.send(JSON.stringify({ op: "subscribe", args: ["tickers." + s + "USDT"] })); } catch { } } }
/* CoinGecko (kimlikle, sembol karışması yok): ekrandaki coinlerden 60 sn'dir borsa fiyatı gelmeyenler, dakikada bir */
async function cgPoll() {
  if (Date.now() - Z.cgAt < 60e3 || !Z.d) return; Z.cgAt = Date.now(); const now = Date.now();
  const tb = $("#secTbl"); const ids = tb ? [...tb.querySelectorAll("[data-sp]")].map(e => e.dataset.sp) : [];
  const need = ids.filter(id => { const c = Z.d.coins[id]; const x = c && Z.px[c.sym]; return !(x && now - x.at < 60e3 && accept(c, x.p)); }).slice(0, 100);
  if (!need.length) return;
  try { const r = await PA.getJSON(`${PA.CG || "https://api.coingecko.com/api/v3"}/simple/price?ids=${need.join(",")}&vs_currencies=usd&include_24hr_change=true`);
    for (const [id, v] of Object.entries(r || {})) if (v?.usd) { const o = Z.cg[id]; Z.cg[id] = { p: v.usd, c24: v.usd_24h_change, at: Date.now() };
      const c = Z.d.coins[id]; if (c && o && o.p !== v.usd) Z.flash[c.sym] = v.usd > o.p ? 1 : -1; } } catch { }
}
const wsClose = () => { try { Z.ws?.close(); } catch { } Z.ws = null; Z.wsOk = false; try { Z.by?.close(); } catch { } Z.by = null; };
async function hlPoll() {
  if (Date.now() - Z.hlAt < 5e3) return; Z.hlAt = Date.now();
  try { const [meta, ctx] = await PA.hlCtx(null, 4e3); const now = Date.now();
    meta.universe.forEach((u, i) => { const c = ctx[i]; if (!c || u.isDelisted) return; const k = u.name, sym = k.replace(/^k(?=[A-Z]{3,})/, ""), m = sym !== k ? 1000 : 1;
      const p = +(c.midPx || c.markPx) / m, pd = +c.prevDayPx / m; if (!p) return;
      if (Z.px[sym]?.src === "Binance" && now - Z.px[sym].at < 10e3) return; setPx(sym, p, pd ? (p / pd - 1) * 100 : null, "Hyperliquid", now); }); } catch { }
}
async function okxPoll() {
  if (Z.wsOk && Date.now() - Z.wsAt < 10e3) return; if (Date.now() - Z.okAt < 20e3) return; Z.okAt = Date.now();
  try { const r = await PA.getJSON("https://www.okx.com/api/v5/market/tickers?instType=SPOT"); const now = Date.now();
    for (const t of r.data || []) { if (!t.instId.endsWith("-USDT")) continue; const s = t.instId.slice(0, -5); const o = Z.px[s];
      if (o && now - o.at < 15e3) continue; const p = +t.last, op = +t.sodUtc0 || +t.open24h; setPx(s, p, +t.open24h ? (p / +t.open24h - 1) * 100 : null, "OKX", now); } } catch { }
}
/* coinin canlı görünümü: fiyat, 24 sa, piyasa değeri, FDV */
const live = c => { const now = Date.now(); let x = Z.px[c.sym]; let ok = x && accept(c, x.p) && now - x.at < 120e3;
  const g = Z.cg[c.id]; if ((!ok || now - x.at > 60e3) && g && accept(c, g.p) && (!ok || g.at > x.at)) { x = { ...g, src: "CoinGecko" }; ok = true; }
  const p = ok ? x.p : c.price; const k = c.price ? p / c.price : 1;
  return { p, c24: ok && x.c24 != null ? x.c24 : c.c24, mcap: c.mcap ? c.mcap * k : null, fdv: c.fdv ? c.fdv * k : null, src: ok ? x.src : null }; };

/* ---------- türetilmiş kategoriler ---------- */
const AN = 365 / 30;
const R = id => Z.d?.rev?.[id] || {};
/* DefiLlama'nın son gün verisi çoğu protokolde eksik (adaptör gecikmesi) → günlük = son 7 günün ortalaması */
const day = (c, k) => { const e = R(c.id); return e[k + "d7"] ? e[k + "d7"] / 7 : null; };
const avg7 = (s, k, k1) => s[k] ? s[k] / 7 : s[k1];
const supChg = id => { const h = Z.d?.sup?.[id]; if (!h || h.length < 2) return null; const a = h[0], b = h[h.length - 1];
  const days = (Date.parse(b[0]) - Date.parse(a[0])) / 864e5; if (days < 3) return null; const t0 = a[2] || a[1], t1 = b[2] || b[1]; if (!t0 || !t1) return null; return { pct: (t1 / t0 - 1) * 100, days: Math.round(days) }; };
const yieldOf = (c, L) => { const h = R(c.id).hd30; return h && L.mcap ? h * AN / L.mcap * 100 : null; };
const pfOf = (c, L) => { const h = R(c.id).hd30; return h && L.mcap ? L.mcap / (h * AN) : null; };
const psOf = (c, L) => { const r = R(c.id).rd30; return r && L.mcap ? L.mcap / (r * AN) : null; };
const growth = c => { const e = R(c.id); return e.rd30 && e.rp30 ? (e.rd30 / e.rp30 - 1) * 100 : null; };
const share = c => { const e = R(c.id); return e.rd30 ? Math.min(1, (e.hd30 || 0) / e.rd30) : null; };
/* ürün-token uyumu (0–100): token sahibine giden gelir payı %40 + geri alım verimi %30 (≥%10/yıl tam puan) + gelir büyümesi %30 (−%50…+%50) */
const ptf = (c, L) => { const s = share(c), y = yieldOf(c, L), g = growth(c); if (s == null) return null;
  return Math.round(40 * s + 30 * Math.min(1, (y || 0) / 10) + 30 * Math.max(0, Math.min(1, ((g ?? 0) + 50) / 100))); };

const SMART = [
  { k: "rev", name: "Gelir liderleri", desc: "Son 30 günde en çok gelir (protokolün kendine kalan ücret) elde eden coinler. Zincirlerde gelir = yakılan + hazineye giden ücret.",
    pick: c => R(c.id).rd30 > 0, key: c => R(c.id).rd30, cols: ["rev30", "rev24", "revAn", "ps"] },
  { k: "buyback", name: "Geri alım & yakım", desc: "Gelirini token geri almaya ya da yakmaya (veya stake edenlere) aktaran coinler; son 30 gündeki tutara göre. DefiLlama \"token sahibi geliri\".",
    pick: c => R(c.id).hd30 > 0, key: c => R(c.id).hd30, cols: ["hold30", "yield", "hold24", "mech"] },
  { k: "defl", name: "Deflasyonist", desc: "Arzı azalan ya da geri alım/yakım hızı yüksek coinler: yıllık geri alım+yakım ÷ piyasa değeri ≥ %1, ya da ölçülen toplam arz düşüyor (piyasa değeri ≥ 20 Mn $). Arz değişimi her gün kaydedilen arzdan (veri biriktikçe uzar).",
    pick: (c, L) => L.mcap >= 2e7 && (yieldOf(c, L) || 0) >= 1 || (supChg(c.id)?.pct ?? 0) < -0.05, key: (c, L) => Math.max(yieldOf(c, L) || 0, -(supChg(c.id)?.pct || 0) * 365 / (supChg(c.id)?.days || 365)), cols: ["yield", "sup", "hold30", "mech"] },
  { k: "ptf", name: "Ürün-token uyumu", desc: "Gerçek ürün geliri olan (30 günde ≥ 300 Bin $, piyasa değeri ≥ 20 Mn $) ve bu gelirin tokena aktığı projeler. Skor 0–100: gelirin token sahibine giden payı %40, geri alım verimi %30, gelir büyümesi %30.",
    pick: (c, L) => R(c.id).rd30 >= 3e5 && L.mcap >= 2e7, key: (c, L) => ptf(c, L), cols: ["ptf", "share", "grow", "rev30"] },
  { k: "useful", name: "En faydalılar", desc: "Kullanıcıların en çok ücret ödediği ağlar ve protokoller (son 30 gün). Ödenen ücret, ürünün gerçekten kullanıldığının en doğrudan ölçüsüdür.",
    pick: c => R(c.id).fd30 > 0, key: c => R(c.id).fd30, cols: ["fee30", "fee24", "rev30", "src"] },
  { k: "cheap", name: "Ucuz değerleme (F/K)", desc: "Piyasa değeri ÷ yıllık token sahibi geliri (geri alım+yakım+stake payı). Düşük = kazancına göre ucuz. Piyasa değeri ≥ 50 Mn $; canlı fiyatla.",
    pick: (c, L) => R(c.id).hd30 > 0 && L.mcap >= 5e7, key: (c, L) => -pfOf(c, L), cols: ["pf", "yield", "ps", "hold30"] },
  { k: "grow", name: "Büyüyen gelir", desc: "Son 30 günlük gelir bir önceki 30 güne göre en çok artanlar (30 günde ≥ 300 Bin $ gelir, piyasa değeri ≥ 10 Mn $).",
    pick: (c, L) => R(c.id).rd30 >= 3e5 && R(c.id).rp30 > 0 && L.mcap >= 1e7, key: c => growth(c), cols: ["grow", "rev30", "revp", "ps"] },
];
const COLS = {
  rev30: ["Gelir 30 g", c => big(R(c.id).rd30), c => R(c.id).rd30], rev24: ["Gelir/gün (7 g ort.)", c => big(day(c, "r")), c => day(c, "r")],
  revAn: ["Yıllık gelir", c => big((R(c.id).rd30 || 0) * AN), c => R(c.id).rd30], revp: ["Önceki 30 g", c => big(R(c.id).rp30), c => R(c.id).rp30],
  hold30: ["Geri alım/yakım 30 g", c => big(R(c.id).hd30), c => R(c.id).hd30], hold24: ["Günlük (7 g ort.)", c => big(day(c, "h")), c => day(c, "h")],
  fee30: ["Ücret 30 g", c => big(R(c.id).fd30), c => R(c.id).fd30], fee24: ["Ücret/gün (7 g ort.)", c => big(day(c, "f")), c => day(c, "f")],
  yield: ["Verim/yıl", (c, L) => { const y = yieldOf(c, L); return y == null ? "—" : `<b class="${y >= 3 ? "pos" : ""}">%${num(y, 2)}</b>`; }, (c, L) => yieldOf(c, L), 1],
  pf: ["F/K", (c, L) => { const v = pfOf(c, L); return v == null ? "—" : num(v, 1) + "x"; }, (c, L) => pfOf(c, L), 1],
  ps: ["PD/Gelir", (c, L) => { const v = psOf(c, L); return v == null ? "—" : num(v, 1) + "x"; }, (c, L) => psOf(c, L), 1],
  share: ["Tokena giden", c => { const s = share(c); return s == null ? "—" : "%" + num(s * 100, 0); }, c => share(c)],
  grow: ["Gelir değişimi", c => { const g = growth(c); return g == null ? "—" : `<span class="${cl(g)}">${pct(g, 0)}</span>`; }, c => growth(c)],
  ptf: ["Skor", (c, L) => { const s = ptf(c, L); return s == null ? "—" : `<b class="${s >= 60 ? "pos" : s < 30 ? "neg" : ""}">${s}</b>`; }, (c, L) => ptf(c, L), 1],
  sup: ["Arz değişimi", c => { const s = supChg(c.id); return s ? `<span class="${s.pct < 0 ? "pos" : s.pct > 0 ? "neg" : ""}">${pct(s.pct, 2)}</span> <span class="sub">${s.days} g</span>` : '<span class="sub">ölçülüyor</span>'; }, c => supChg(c.id)?.pct],
  mech: ["Mekanizma", c => `<span class="sub">${esc(R(c.id).mech || "Gelirin bir kısmı token sahiplerine (geri alım, yakım ya da stake payı)")}</span>`, null],
  src: ["Kaynak", c => `<span class="sub">${esc((R(c.id).src || []).slice(0, 2).join(", "))}</span>`, null],
  vol: ["Hacim 24 sa", c => big(c.vol), c => c.vol], c7d: ["7 g", c => `<span class="${cl(c.c7d)}">${pct(c.c7d)}</span>`, c => c.c7d],
  c30d: ["30 g", c => `<span class="${cl(c.c30d)}">${pct(c.c30d)}</span>`, c => c.c30d],
};
const catList = () => { const d = Z.d; if (!d) return []; return [...SMART.map(s => ({ ...s, smart: 1 })),
  ...Object.entries(d.cats || {}).map(([k, v]) => ({ k, name: v.name, desc: v.desc, ids: v.ids, cols: ["c7d", "c30d", "vol"], cg: v })) ]; };
const curCat = () => catList().find(x => x.k === Z.cat) || catList()[0];

/* satırlar: canlı değerlerle; akıllı listede seçim + anahtar */
/* akıllı listelerde: piyasa değeri ≥ 20 Mn $, yıllık verim ≤ %150 (üstü büyük olasılıkla yanlış protokol-token eşleşmesi), işlem gören coin */
const liq = c => (c.vol || 0) >= 2.5e5 && !/^PC\d{4,}$/.test(c.sym) && !(c.price >= 0.8 && c.price <= 1.3 && Math.abs(c.c7d || 0) < 1.5 && Math.abs(c.c30d || 0) < 3);
const okSmart = (c, L) => L.mcap >= 2e7 && (c.vol || 0) >= 1e5 && !((yieldOf(c, L) || 0) > 150);
function rowsOf(cat) {
  const d = Z.d; let list;
  if (cat.smart) { list = Object.values(d.coins).filter(c => d.rev[c.id]).map(c => ({ c, L: live(c) })).filter(x => okSmart(x.c, x.L) && cat.pick(x.c, x.L));
    list.forEach(x => { x.v = cat.key(x.c, x.L); }); list = list.filter(x => x.v != null && isFinite(x.v)).sort((a, b) => b.v - a.v); }
  else list = cat.ids.map(id => d.coins[id]).filter(c => c && liq(c)).map(c => ({ c, L: live(c) }));
  if (Z.sort) { const g = Z.sort === "mcap" ? x => x.L.mcap : Z.sort === "c24" ? x => x.L.c24 : Z.sort === "p" ? x => x.L.p : (COLS[Z.sort]?.[2] ? x => COLS[Z.sort][2](x.c, x.L) : null);
    if (g) list = list.slice().sort((a, b) => { const A = g(a), B = g(b); if (A == null && B == null) return 0; if (A == null) return 1; if (B == null) return -1; return (A - B) * -Z.dir; }); }
  return list;
}
/* kategori özeti (canlı): toplam piyasa değeri, ağırlıklı 24 sa, en iyi/kötü */
/* en çok yükselen/düşen: yalnızca ekranda görünen satırlar (top) ve piyasa değeri ≥ 5 Mn $ (küçük coinler her listede başa çıkmasın) */
function summ(list, top = list.length) {
  let m = 0, w = 0, best = null, worst = null;
  list.forEach(({ c, L }, i) => { if (!L.mcap) return; m += L.mcap; if (L.c24 == null) return; w += L.mcap * L.c24;
    if (i >= top || L.mcap < 5e6) return; if (!best || L.c24 > best.L.c24) best = { c, L }; if (!worst || L.c24 < worst.L.c24) worst = { c, L }; });
  return { m, c24: m ? w / m : null, best, worst, n: list.length };
}

/* ---------- çizim ---------- */
/* piyasa istatistikleri: yapı bir kez kurulur, sonra yalnızca değişen değer yazılır (titreme yok) */
function statVals() {
  const s = Z.d.stats || {}; let dm = 0, now = 0, ago = 0;
  for (const c of Object.values(Z.d.coins)) { const L = live(c); if (!c.mcap || !L.mcap) continue; dm += L.mcap - c.mcap; if (L.c24 != null && L.c24 > -99) { now += L.mcap; ago += L.mcap / (1 + L.c24 / 100); } }
  const tot = s.mcap ? s.mcap + dm : null; const c24 = ago ? (now / ago - 1) * 100 : null;
  const bc = Z.d.coins.bitcoin, btc = bc ? live(bc) : null, ec = Z.d.coins.ethereum, eth = ec ? live(ec) : null;
  const P = v => v == null || !isFinite(v) ? "—" : "%" + num(v, 2);
  const ch = (a, b) => a && b ? (a / b - 1) * 100 : null;
  const tv1 = ch(s.tvl, s.tvl1), tv7 = ch(s.tvl, s.tvl7);
  const D = (k7, k1, k30) => [big(avg7(s, k7, k1)), `${s[k7] ? "7 g ort." : "son 24 sa"} · 30 g ${big(s[k30])}`];
  return {
    tot: [big(tot), `<span class="${cl(c24)}">${pct(c24, 2)}</span> 24 sa`],
    alt: [big(tot && btc?.mcap ? tot - btc.mcap : null), "BTC hariç"],
    btcd: [P(tot && btc?.mcap ? btc.mcap / tot * 100 : s.btcD), "BTC payı"],
    ethd: [P(tot && eth?.mcap ? eth.mcap / tot * 100 : s.ethD), "ETH payı"],
    std: [P(tot && s.stable ? s.stable / tot * 100 : null), `USDT %${num(s.usdtD, 2)} · USDC %${num(s.usdcD, 2)}`],
    vol: [big(s.vol), "24 sa · tüm borsalar"],
    tvl: [big(s.tvl), `<span class="${cl(tv1)}">${pct(tv1, 1)}</span> 1 g · <span class="${cl(tv7)}">${pct(tv7, 1)}</span> 7 g`],
    stab: [big(s.stable), "dolar sabitli toplam"],
    dex: D("dex7", "dex24", "dex30"),
    fee: D("fees7", "fees24", "fees30"), rev: D("rev7", "rev24", "rev30"), hold: D("hold7", "hold24", "hold30"),
  };
}
const GROUPS = [["Piyasa", [["tot", "Toplam piyasa değeri"], ["alt", "Altcoinler"], ["btcd", "BTC hakimiyeti"], ["ethd", "ETH hakimiyeti"], ["std", "Stabil hakimiyeti"], ["vol", "İşlem hacmi"]]],
  ["DeFi", [["tvl", "DeFi TVL"], ["stab", "Stabil para arzı"], ["dex", "DEX hacmi / gün"]]],
  ["Token ekonomisi", [["fee", "Ödenen ücret / gün"], ["rev", "Protokol geliri / gün"], ["hold", "Geri alım + yakım / gün"]]]];
function statsBuild() {
  const v = statVals();
  $("#secStats").innerHTML = GROUPS.map(([g, L]) => `<div class="secgrp"><div class="secgh">${g}</div><div class="secstats">${L.map(([k, l]) =>
    `<div class="secst"><span class="sub">${l}</span><b data-ssv="${k}">${v[k][0]}</b><span class="sub" data-sss="${k}">${v[k][1]}</span></div>`).join("")}</div></div>`).join("")
    + `<details class="mt secinfo"><summary class="sub">Bu veriler nereden, nasıl ölçülüyor?</summary><p class="sub">Toplam piyasa değeri ve hakimiyetler canlı: CoinGecko toplamı + listedeki ~600 coinin canlı fiyatı (toplamın ~%85'i). Stabil hakimiyeti = tüm dolar sabitli stabil paraların arzı ÷ toplam piyasa değeri. DeFi TVL = DefiLlama'nın sitedeki toplamı (likit stake, borç ve çift sayım hariç; sitedeki ayarlar açılınca daha büyük görünür). Ücret / gelir / geri alım DefiLlama'dan; son gün verisi çoğu protokolde geç işlendiği için günlük değer son 7 günün ortalamasıdır.</p></details>`;
  Z.statsBuilt = true;
}
function statsPatch() {
  if (!Z.statsBuilt || !$("[data-ssv]")) return statsBuild(); const v = statVals();
  for (const [k, [a, b]] of Object.entries(v)) { const e1 = document.querySelector(`[data-ssv="${k}"]`), e2 = document.querySelector(`[data-sss="${k}"]`);
    if (e1 && e1.innerHTML !== a) e1.innerHTML = a; if (e2 && e2.innerHTML !== b) e2.innerHTML = b; }
}
const sectorRows = () => catList().filter(x => !x.smart).map(x => ({ x, s: summ(x.ids.map(id => Z.d.coins[id]).filter(c => c && liq(c)).map(c => ({ c, L: live(c) }))) }));
function sectorTable() {
  const rows = sectorRows().sort((a, b) => (b.s.c24 ?? -1e9) - (a.s.c24 ?? -1e9));
  const mv = (o) => o ? `${esc(o.c.sym)} <span class="${cl(o.L.c24)}">${pct(o.L.c24)}</span>` : "—";
  return `<table class="sectbl secov"><tr><th>Sektör</th><th class="r">Piyasa değeri</th><th class="r">24 sa</th><th class="xm">En iyi</th><th class="xm">En kötü</th></tr>${rows.map(({ x, s }) =>
    `<tr data-seccat="${esc(x.k)}" style="cursor:pointer"><td><b>${esc(x.name)}</b><div class="sub secsm">${s.n} coin<span class="xs"> · ▲ ${mv(s.best)}</span></div></td><td class="r" data-sm="${esc(x.k)}">${big(s.m)}</td><td class="r ${cl(s.c24)}" data-sc="${esc(x.k)}"><b>${pct(s.c24, 2)}</b></td>
    <td class="xm">${mv(s.best)}</td><td class="xm">${mv(s.worst)}</td></tr>`).join("")}</table>`;
}
function chips() {
  const L = catList(); const g = (smart, t) => `<div class="secgh">${t}</div><div class="secchips">${L.filter(x => !!x.smart === smart).map(x =>
    `<button data-seccat="${esc(x.k)}" class="${x.k === Z.cat ? "on" : ""}">${esc(x.name)}</button>`).join("")}</div>`;
  return g(true, "Akıllı listeler · gelir ve token ekonomisi") + g(false, "Sektörler");
}
function th(k, label, r = true, x = "") { const on = Z.sort === k; return `<th class="${r ? "r " : ""}secth${on ? " on" : ""}${x}" data-secsort="${k}">${label}${on ? (Z.dir < 0 ? " ▾" : " ▴") : ""}</th>`; }
/* telefonda: #, coin (ad altında), fiyat (24 sa altında), piyasa değeri, kategorinin ana ölçüsü; diğer sütunlar geniş ekranda */
function tableHtml(cat, list) {
  const n = Z.more ? 100 : 25; const sh = list.slice(0, n); const [m0, ...mr] = cat.cols;
  const head = `<tr><th class="r">#</th><th>Coin</th>${th("p", "Fiyat · 24 sa")}${th("mcap", "Piyasa değeri", true, " xm")}${th(m0, COLS[m0][0], !!COLS[m0][2])}${mr.map(k => th(k, COLS[k][0], !!COLS[k][2], " xm")).join("")}</tr>`;
  const td = (k, c, L, x = "") => `<td class="${COLS[k][2] ? "r" : "secmech"}${x}"${COLS[k][3] ? ` data-sx="${k}|${esc(c.id)}"` : ""}>${COLS[k][1](c, L)}</td>`;
  const body = sh.map(({ c, L }, i) => `<tr data-asset="crypto|${esc(c.sym)}" style="cursor:pointer"><td class="r sub">${i + 1}</td>
    <td><div class="seccoin">${logo(c)}<div><b>${esc(c.sym)}</b><div class="sub secnm">${esc(c.name || "")}</div><div class="sub secpd">PD <span data-smc="${esc(c.id)}">${big(L.mcap)}</span></div></div></div></td>
    <td class="r"><span data-sp="${esc(c.id)}">${sig(L.p)}</span><div class="sec24 ${cl(L.c24)}" data-s24="${esc(c.id)}">${pct(L.c24, 2)}</div></td>
    <td class="r xm" data-smc="${esc(c.id)}">${big(L.mcap)}</td>${td(m0, c, L)}${mr.map(k => td(k, c, L, " xm")).join("")}</tr>`).join("");
  return { head, body, rest: list.length - sh.length };
}
const sortBar = cat => { const opts = [[null, "Liste sırası"], ["mcap", "Piyasa değeri"], ["c24", "24 sa"], [cat.cols[0], COLS[cat.cols[0]][0]]].filter(([k], i, a) => !k || COLS[k]?.[2] || ["mcap", "c24"].includes(k));
  return `<div class="seg secsort"><span class="sub">Sırala:</span>${opts.map(([k, l]) => `<button data-secsort="${k || ""}" class="${(Z.sort || "") === (k || "") ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`; };
function draw() {
  const box = $("#secBody"); if (!box) return;
  if (!Z.d) { box.innerHTML = `<p class="sub">${Z.loading ? "Veriler yükleniyor…" : "Sektör verisi henüz yok (sunucu ~2 saatte bir hazırlar)."}</p>`; return; }
  const cat = curCat(); if (!cat) return; Z.cat = cat.k;
  const sig2 = Z.cat + "|" + Z.sort + "|" + Z.dir + "|" + Z.more + "|" + Z.at;
  if (!Z.statsBuilt || Z.statsAt !== Z.at) { statsBuild(); Z.statsAt = Z.at; }
  if (Z.built !== sig2) {
    const list = rowsOf(cat); const su = summ(list, Z.more ? 100 : 25); const t = tableHtml(cat, list);
    box.innerHTML = `<div class="card">${chips()}</div><div class="card mt secsel"><div class="flex"><h2 style="margin:0">${esc(cat.name)}</h2><span class="sub">${su.n} coin</span></div>
      <p class="sub secdesc">${esc(cat.desc || "")}</p>
      <div class="secsum"><div><span class="sub">Toplam piyasa değeri</span><b data-secm>${big(su.m)}</b></div><div><span class="sub">24 sa (ağırlıklı)</span><b data-secc class="${cl(su.c24)}">${pct(su.c24, 2)}</b></div>
        <div><span class="sub">En çok yükselen</span><b data-secb>${su.best ? esc(su.best.c.sym) + " " + pct(su.best.L.c24) : "—"}</b></div><div><span class="sub">En çok düşen</span><b data-secw>${su.worst ? esc(su.worst.c.sym) + " " + pct(su.worst.L.c24) : "—"}</b></div></div>
      ${sortBar(cat)}
      <div class="scroll mt"><table class="sectbl" id="secTbl">${t.head}${t.body}</table></div>
      ${t.rest > 0 ? `<button class="btn mt secmore" data-secmore>${t.rest} coin daha göster</button>` : Z.more ? `<button class="btn mt secmore" data-secmore>Daha az göster</button>` : ""}</div>
      <div class="card mt"><h2>Sektörler · bugün</h2><p class="sub">Piyasa değeri ağırlıklı canlı 24 sa değişim. Dokun → o sektörün listesi.</p><div class="scroll" id="secOv">${sectorTable()}</div></div>`;
    Z.built = sig2; Z.cells = null; Z.lastSort = Date.now(); Z.order = list.slice(0, Z.more ? 100 : 25).map(x => x.c.id).join();
  }
  srcLine();
}
/* durum: ekrandaki coinlerin fiyatı hangi kaynaktan, kaçı canlı */
function srcLine() { const tb = $("#secTbl"); const n = {}; let all = 0;
  if (tb) for (const e of tb.querySelectorAll("[data-sp]")) { const c = Z.d.coins[e.dataset.sp]; if (!c) continue; all++; const s = live(c).src || "dosya"; n[s] = (n[s] || 0) + 1; }
  const t = `liste ${PA.ago ? PA.ago(Z.d.updated) : ""} · canlı fiyat: ${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + " " + v).join(" · ")}${all ? ` (ekrandaki ${all} coin)` : ""}`;
  const el = $("#secSt"); if (el && el.textContent !== t) el.textContent = t; }
/* hızlı yol (1 sn): görünen fiyat/24 sa/PD hücreleri yerinde; özetler 3 sn'de bir; sıra değiştiyse en çok 15 sn'de bir yeniden sırala */
function quick() {
  if (!Z.d || !on()) return; const tb = $("#secTbl"); if (!tb) return;
  if (!Z.cells) Z.cells = { p: [...tb.querySelectorAll("[data-sp]")], c: [...tb.querySelectorAll("[data-s24]")], m: [...tb.querySelectorAll("[data-smc]")], x: [...tb.querySelectorAll("[data-sx]")] };
  const co = Z.d.coins;
  for (const el of Z.cells.p) { const c = co[el.dataset.sp]; if (!c) continue; const t = sig(live(c).p); if (el.textContent !== t) { el.textContent = t; const f = Z.flash[c.sym];
    el.classList.remove("up", "dn"); if (f) { el.classList.add(f > 0 ? "up" : "dn"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("up", "dn"), 900); } } }
  for (const el of Z.cells.c) { const c = co[el.dataset.s24]; if (!c) continue; const L = live(c); const t = pct(L.c24, 2); if (el.textContent !== t) { el.textContent = t; el.className = "sec24 " + cl(L.c24); } }
  for (const el of Z.cells.m) { const c = co[el.dataset.smc]; if (!c) continue; const t = big(live(c).mcap); if (el.textContent !== t) el.textContent = t; }
  Z.flash = {};
  if (Date.now() - (Z.slowAt || 0) < 3000) return; Z.slowAt = Date.now();
  for (const el of Z.cells.x) { const [k, id] = el.dataset.sx.split("|"); const c = co[id]; if (!c) continue; const h = COLS[k][1](c, live(c)); if (el._h !== h) { el.innerHTML = h; el._h = h; } }
  const cat = curCat(); const list = rowsOf(cat); const top = Z.more ? 100 : 25; const su = summ(list, top);
  const set = (s, v, k) => { const e = document.querySelector(s); if (!e) return; if (e.innerHTML !== v) e.innerHTML = v; if (k != null && e.className !== k) e.className = k; };
  set("[data-secm]", big(su.m)); set("[data-secc]", pct(su.c24, 2), cl(su.c24));
  set("[data-secb]", su.best ? esc(su.best.c.sym) + " " + pct(su.best.L.c24) : "—"); set("[data-secw]", su.worst ? esc(su.worst.c.sym) + " " + pct(su.worst.L.c24) : "—");
  statsPatch(); srcLine();
  for (const { x, s } of sectorRows()) { set(`[data-sm="${x.k}"]`, big(s.m)); set(`[data-sc="${x.k}"]`, `<b>${pct(s.c24, 2)}</b>`, "r " + cl(s.c24)); }
  const ord = list.slice(0, top).map(x => x.c.id).join();
  if (ord !== Z.order && Date.now() - Z.lastSort > 15e3) { const sc = tb.parentElement?.scrollLeft; Z.built = ""; draw(); const tb2 = $("#secTbl"); if (tb2?.parentElement && sc) tb2.parentElement.scrollLeft = sc; }
}

PA.views = PA.views || {};
PA.views.sektor = async () => { draw(); await load(); draw(); if (on()) { wsOpen(); hlPoll(); } };

document.addEventListener("click", e => {
  if (!e.target.closest("#t-sektor")) return;
  const c = e.target.closest("[data-seccat]"); if (c) { e.preventDefault(); Z.cat = c.dataset.seccat; Z.sort = null; Z.dir = -1; Z.more = false; save(); draw();
    if (c.closest(".sectbl")) $("#secBody")?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  const s = e.target.closest("[data-secsort]"); if (s) { const k = s.dataset.secsort || null; if (Z.sort === k && k) Z.dir = -Z.dir; else { Z.sort = k; Z.dir = -1; } draw(); return; }
  if (e.target.closest("[data-secmore]")) { Z.more = !Z.more; draw(); }
});
setInterval(() => {
  if (on()) { Z.away = 0; if (!Z.ws && Z.fails <= 6) wsOpen(); if (!Z.by) byOpen(); else bySync(); hlPoll(); okxPoll(); cgPoll(); load(); quick(); }
  else if (Z.ws || Z.by) { Z.away = Z.away || Date.now(); if (Date.now() - Z.away > 60e3) wsClose(); }
}, 1000);
})();
