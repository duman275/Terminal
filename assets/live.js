/* Quantico – canlı akış
   Kripto: Binance WebSocket (tüm piyasa mini ticker, ~1 sn) → yoksa Hyperliquid orta fiyatları (5 sn) → yoksa CoinGecko (60 sn).
   Kategoriler CoinGecko'dan: Majörler (piyasa değerine göre, stabil/sarılmış hariç) ve Memecoinler (meme-token kategorisi).
   ABD: Hyperliquid trade[XYZ] ve Entropi (io) hisse/endeks/emtia kontratları (4 sn). BIST: TradingView widget (gecikmeli) + canlı USD/TRY. */
"use strict";
(() => {
const { $, esc, M } = PA;
const L = PA.live = { crypto: { majors: [], memes: [] }, px: {}, hl: {}, src: {}, flash: {}, us: [], usAt: null, ws: null, wsOk: false, tab: "majors", usCat: "hisse", sort: "mcap", q: "" };
const STABLE = new Set(["usdt", "usdc", "dai", "fdusd", "tusd", "usde", "pyusd", "usdd", "usds", "usd1", "usdtb", "bfusd", "rlusd", "susde", "usdg", "gho", "frax", "lusd", "eurc", "usdy", "buidl", "usdf", "usdh", "usdx", "ustb", "usyc", "susds", "syrupusdc", "xaut", "paxg"]);
const WRAPPED = /wrapped|staked|bridged|liquid staked|restaked|wbtc|steth|weeth|wsteth|cbbtc|jitosol|msol|binance-peg|coinbase wrapped|lombard|solvbtc|rseth|ezeth|clbtc|tbtc|lbtc/i;

/* ---------- Kripto listeleri ---------- */
async function loadCryptoLists() {
  const [top, memes] = await Promise.all([
    PA.getJSON(`${PA.CG}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=120&page=1&price_change_percentage=1h,24h,7d`),
    PA.getJSON(`${PA.CG}/coins/markets?vs_currency=usd&category=meme-token&order=market_cap_desc&per_page=40&page=1&price_change_percentage=1h,24h,7d`),
  ]);
  const memeIds = new Set(memes.map(c => c.id));
  const majors = top.filter(c => !STABLE.has(c.symbol.toLowerCase()) && !WRAPPED.test(c.name) && !WRAPPED.test(c.id) && !memeIds.has(c.id)).slice(0, 40);
  const norm = c => ({ id: c.id, sym: c.symbol.toUpperCase(), name: c.name, img: c.image, mcap: c.market_cap, rank: c.market_cap_rank, vol: c.total_volume,
    price: c.current_price, c1h: c.price_change_percentage_1h_in_currency, c24: c.price_change_percentage_24h_in_currency ?? c.price_change_percentage_24h,
    c7d: c.price_change_percentage_7d_in_currency, ath: c.ath, athChg: c.ath_change_percentage, spark: null });
  L.crypto.majors = majors.map(norm); L.crypto.memes = memes.map(norm);
  L.cgAt = Date.now();
  persist();
}

/* ---------- Ek kategoriler (sekme seçilince yüklenir, 90 sn önbellek) ---------- */
const TABS = {
  majors: { label: "Majörler" }, memes: { label: "Memecoinler" },
  perps: { label: "Perp DEX", subs: { tge: "TGE yapanlar", pre: "TGE yapmayanlar" } },
  launch: { label: "Launchpad", subs: { platform: "Platform tokenları", pumpfun: "Pump.fun", virtuals: "Virtuals", pons: "Pons" } },
  robin: { label: "Robinhood Chain", subs: { rhmeme: "Memecoinler", rhstocks: "Hisse tokenları", rheco: "Ekosistem" } },
  stonk: { label: "Stonk.fun", subs: { stonk: "Stonk.fun memecoinleri" } },
};
PA.LIVE_TABS = TABS;
const NOT_LAUNCH = new Set(["jupiter-exchange-solana", "pancakeswap-token", "raydium", "binancecoin", "okb", "kucoin-shares", "gate", "bitget-token", "mx-token", "htx-dao", "cronos", "leo-token", "kaito", "camelot-token", "orca", "bonk", "wink", "sun-token", "dydx-chain"]);
const NOT_PERP = new Set(["pancakeswap-token", "raydium", "jupiter-exchange-solana", "arkham", "coin98", "thena", "mango-markets", "cryptex-finance", "woo-network", "genius-3", "flying-tulip", "nomina"]);
const SRC = {
  tge: [{ cat: "decentralized-perpetuals", n: 50 }, { ids: "hyperliquid,aster-2,lighter,edgex,backpack,paradex,grvt,extended-2,apex-token-2,avantis,drift-protocol,dydx-chain" }],
  platform: [{ ids: "pump-fun,virtual-protocol,pons,stonk-3" }, { cat: "launchpad", n: 40 }],
  pumpfun: [{ cat: "pump-fun", n: 50 }], virtuals: [{ cat: "virtuals-protocol-ecosystem", n: 50 }], pons: [{ cat: "pons-launchpad", n: 50 }],
  rhmeme: [{ cat: "robinhood-chain-meme", n: 50 }], rhstocks: [{ cat: "robinhood-chain-stocks-ecosystem", n: 50 }], rheco: [{ cat: "robinhood-ecosystem", n: 50 }],
  stonk: [{ ids: "stonk-3,anonymous-cat,nullmask" }, { cat: "stonk-ecosystem", n: 50 }],
};
L.cat = {}; L.sub = { perps: "tge", launch: "platform", robin: "rhmeme", stonk: "stonk" };
const normC = c => ({ id: c.id, sym: c.symbol.toUpperCase(), name: c.name, img: c.image, mcap: c.market_cap, rank: c.market_cap_rank, vol: c.total_volume,
  price: c.current_price, c1h: c.price_change_percentage_1h_in_currency, c24: c.price_change_percentage_24h_in_currency ?? c.price_change_percentage_24h,
  c7d: c.price_change_percentage_7d_in_currency, ath: c.ath, athChg: c.ath_change_percentage });
async function loadCat(sub, force) {
  const c = L.cat[sub]; if (!force && c && Date.now() - c.at < 90e3) return;
  if (sub === "pre") return loadPreTge();
  const parts = await Promise.all(SRC[sub].map(x => PA.getJSON(`${PA.CG}/coins/markets?vs_currency=usd&order=market_cap_desc&price_change_percentage=1h,24h,7d&per_page=${x.n || 50}&page=1&` + (x.cat ? `category=${x.cat}` : `ids=${x.ids}`))));
  const seen = new Set(); let rows = [];
  for (const arr of parts) for (const r of arr) { if (seen.has(r.id) || (sub === "tge" && NOT_PERP.has(r.id)) || (sub === "platform" && NOT_LAUNCH.has(r.id))) continue; seen.add(r.id); rows.push(normC(r)); }
  rows.sort((a, b) => (b.mcap || 0) - (a.mcap || 0));
  L.cat[sub] = { at: Date.now(), rows }; persist();
}
/* TGE yapmamış perp DEX'ler: token yok, CoinGecko türev borsa verisi (hacim, açık pozisyon) */
const PRE = [["variational-omni", "Variational", "Puan programı; TGE Q4 2026 hedefi, arzın %32'si airdrop"], ["pacifica", "Pacifica", "Puan programı (Solana)"], ["nado", "Nado", "Puan programı"],
  ["antarctic", "Antarctic", "Puan programı"], ["sodex-futures", "SoDEX", "Puan programı"], ["bulk", "BULK", "Puan programı"]];
async function loadPreTge() {
  const [ex, btc] = await Promise.all([PA.getJSON(`${PA.CG}/derivatives/exchanges?per_page=250`), Promise.resolve(M.prices.bitcoin?.usd || L.px.BTC?.p)]);
  const m = Object.fromEntries(ex.map(e => [e.id, e]));
  L.cat.pre = { at: Date.now(), rows: PRE.map(([id, name, note]) => { const e = m[id]; return { id, name, note, vol: e ? +e.trade_volume_24h_btc * btc : null, oi: e ? +e.open_interest_btc * btc : null, pairs: e?.number_of_perpetual_pairs, url: e?.url }; }) };
  persist();
}
/* Ana kaynak: GitHub görevinin 15 dakikada bir yazdığı data/categories.json (CoinGecko hız sınırı yok) */
async function loadCatsFile() {
  const bases = ["data/", ...(PA.GH_REPO ? [`https://raw.githubusercontent.com/${PA.GH_REPO}/HEAD/data/`] : [])];
  for (const b of bases) {
    try {
      const d = await PA.getJSON(b + "categories.json?t=" + Math.floor(Date.now() / 6e4), { cache: "no-store" });
      const at = new Date(d.updated).getTime(); const c = d.cats || {};
      if (c.majors?.length) L.crypto.majors = c.majors; if (c.memes?.length) L.crypto.memes = c.memes;
      for (const [k, v] of Object.entries(c)) if (!["majors", "memes"].includes(k) && v?.length) L.cat[k] = { at, rows: v, file: true };
      L.filesAt = at; L.cgAt = at; persist(); tick(); return true;
    } catch { }
  }
  return false;
}
/* Görünen kategori 30 dakikadan eskiyse yalnızca onu CoinGecko'dan tazele (istekler arası en az 20 sn; hata sessizce yok sayılır) */
let lastCG = 0;
async function refreshVisible() {
  const sub = curSub(); if (!sub || sub === "pre" || document.hidden || PA.curTab?.() !== "canli") return;
  const c = L.cat[sub]; if (c?.rows?.length && Date.now() - (c.at || 0) < 30 * 60e3) return;
  if (Date.now() - lastCG < 20e3) return; lastCG = Date.now();
  try { await loadCat(sub, true); renderLive(); } catch { }
}
PA.refreshVisible = refreshVisible;
let cacheTimer = null;
function flushQuotes() {
  if (cacheTimer === null) return;
  clearTimeout(cacheTimer);
  cacheTimer = null;
  try { localStorage.setItem("portfoy-asistani-live", JSON.stringify({ at: L.cgAt, crypto: L.crypto, cat: L.cat })); } catch { }
}
const persist = () => {
  if (cacheTimer === null) cacheTimer = setTimeout(flushQuotes, 1200);
};
window.addEventListener("pagehide", flushQuotes);
document.addEventListener("visibilitychange", () => { if (document.hidden) flushQuotes(); });
PA.loadCat = loadCat;

/* Önceki listeyi cihazdan yükle (CoinGecko hız sınırında bile liste boş kalmasın) */
try { const c = JSON.parse(localStorage.getItem("portfoy-asistani-live")); if (c?.crypto?.majors?.length) { L.crypto = c.crypto; L.cgAt = c.at; } if (c?.cat) Object.entries(c.cat).forEach(([k, v]) => L.cat[k] = { ...v, at: 0 }); } catch { }

/* ---------- Binance WebSocket ---------- */
const binSym = s => s.toUpperCase() + "USDT";
function connectWS() {
  if (L.ws && (L.ws.readyState === 0 || L.ws.readyState === 1)) return;
  try {
    const ws = new WebSocket("wss://stream.binance.com:9443/ws/!miniTicker@arr");
    L.ws = ws;
    ws.onopen = () => { L.wsOk = true; L.wsFails = 0; status(); };
    ws.onmessage = ev => {
      let arr; try { arr = JSON.parse(ev.data); } catch { return; }
      const now = Date.now();
      for (const t of arr) {
        const s = t.s;
        if (s.endsWith("USDT")) { const k = s.slice(0, -4); const c = +t.c, o = +t.o; const prev = L.px[k]?.p;
          L.px[k] = { p: c, c24: o ? (c / o - 1) * 100 : null, at: now, src: "Binance" }; if (prev && prev !== c) L.flash[k] = c > prev ? 1 : -1; }
        if (s === "USDTTRY") L.px.__USDTRY = { p: +t.c, c24: +t.o ? (+t.c / +t.o - 1) * 100 : null, at: now, src: "Binance" };
      }
      tick();
    };
    ws.onclose = () => { L.wsOk = false; status(); L.wsFails = (L.wsFails || 0) + 1; if (!document.hidden) setTimeout(connectWS, Math.min(30000, 2000 * L.wsFails)); };
    ws.onerror = () => { try { ws.close(); } catch { } };
  } catch { L.wsOk = false; }
}

/* ---------- Hyperliquid (kripto orta fiyatları + ABD kontratları) ---------- */
const hl = body => PA.getJSON("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
async function pollHLcrypto() {
  try {
    const [meta, ctx] = await PA.hlCtx(null, 3e3); const now = Date.now();
    meta.universe.forEach((a, i) => {
      const c = ctx[i]; if (!c || a.isDelisted) return;
      const k = a.name; const sym = k.replace(/^k(?=[A-Z]{3,})/, ""); const mult = sym !== k ? 1000 : 1;
      L.hl[sym] = { funding: +c.funding, oi: +c.openInterest * +c.markPx, premium: +c.premium, vol: +c.dayNtlVlm };
      if (L.px[sym]?.src === "Binance" && now - L.px[sym].at < 15000) return;
      const p = +(c.midPx || c.markPx) / mult, pd = +c.prevDayPx / mult; if (!p) return;
      const prev = L.px[sym]?.p;
      L.px[sym] = { p, c24: pd ? (p / pd - 1) * 100 : null, at: now, src: "Hyperliquid" }; if (prev && prev !== p) L.flash[sym] = p > prev ? 1 : -1;
    });
    tick();
  } catch { }
}
const US_GROUPS = {
  endeks: { label: "Endeksler", re: /^(SP500|XYZ100|US500|USTECH|SMALL2000|US30|VIX|DXY|JP225|KR200|EWY|EWJ|XLE|URNM|MAG7|SEMIS)$/ },
  hisse: { label: "Hisseler", re: null },
  emtia: { label: "Emtia & döviz", re: /^(GOLD|SILVER|PLATINUM|PALLADIUM|COPPER|ALUMINIUM|CL|BRENTOIL|NATGAS|URANIUM|CORN|WHEAT|TTF|JPY|EUR|USBOND)$/ },
};
async function pollUS() {
  try {   // trade[XYZ] + Entropi (io): ikisinde de olan sembolde hacmi yüksek olan satırda, diğer DEX "ayrıca" olarak gösterilir
    const [X, I] = await Promise.all([PA.hlCtx("xyz", 3e3), PA.hlCtx("io", 3e3).catch(() => null)]); const now = Date.now();
    const rows = [];
    for (const [dex, D] of [["xyz", X], ["io", I]]) { if (!D) continue; const [meta, ctx] = D;
      meta.universe.forEach((a, i) => { if (a.isDelisted) return; const c = ctx[i] || {}; const sym = a.name.split(":").pop(); const p = +(c.markPx || c.midPx); if (!p) return;
        const grp = US_GROUPS.endeks.re.test(sym) ? "endeks" : US_GROUPS.emtia.re.test(sym) ? "emtia" : "hisse";
        rows.push({ sym, coin: a.name, dex, p, prev: +c.prevDayPx, c24: +c.prevDayPx ? (p / +c.prevDayPx - 1) * 100 : null, vol: +c.dayNtlVlm, oi: +c.openInterest * p, grp }); }); }
    L.us = rows.map(r => { const o = L.us.find(x => x.coin === r.coin); if (o?.liveAt && Date.now() - o.liveAt < 8e3) { r.p = o.p; r.c24 = r.prev ? (o.p / r.prev - 1) * 100 : r.c24; } const prev = o?.p; if (prev && prev !== r.p) L.flash["us:" + r.coin] = r.p > prev ? 1 : -1;
      r.also = rows.some(o => o.sym === r.sym && o.dex !== r.dex) ? [r.dex === "xyz" ? "io" : "xyz"] : []; return r; });
    L.usAt = now; tick();
  } catch { L.usErr = true; }
}

/* ---------- CoinGecko yedek fiyat (60 sn) ---------- */
let cgRetry = 0;
async function pollCG() {
  if (L.filesAt && Date.now() - L.filesAt < 3600e3) return;          // dosya taze: CoinGecko'ya gitme
  try { await loadCryptoLists(); tick(); }
  catch { clearTimeout(cgRetry); cgRetry = setTimeout(pollCG, 20000); }
}

/* ---------- Görünüm ---------- */
let raf = 0;
let lastStrip = 0, lastLive = 0, tickT = 0;
const tick = () => { if (raf || tickT || document.hidden) return; const now = Date.now(); const wait = Math.max(0, Math.min(1000 - (now - lastStrip), PA.curTab?.() === "canli" ? 2100 - (now - lastLive) : 1e9));
  tickT = setTimeout(() => { tickT = 0; raf = requestAnimationFrame(() => { raf = 0; const t = Date.now(); if (t - lastStrip >= 950) { lastStrip = t; renderStrip(); }
    if (PA.curTab?.() === "canli" && t - lastLive >= 2000) { lastLive = t; renderLive(); } }); }, wait); };
const status = () => { const el = $("#lvStatus"); if (el) el.innerHTML = L.wsOk ? '<span class="pill good">● canlı</span> Binance akışı' : '<span class="pill warn">● yedek</span> 5-60 sn güncelleme'; };
/* Canlı fiyat yalnızca CoinGecko fiyatıyla uyumluysa kullanılır (aynı sembollü farklı coinlerin karışmaması için) */
const priceOf = c => { const x = L.px[c.sym]; const ok = x && Date.now() - x.at < 120000 && (!c.price || Math.abs(x.p / c.price - 1) < 0.2);
  return ok ? x : { p: c.price, c24: c.c24, src: "CoinGecko" }; };
/* Hyperliquid'de perp olarak işlem görüyorsa rozet + yıllık fonlama */
const hlBadge = c => { const h = L.hl?.[c.sym]; const x = L.px?.[c.sym];
  if (!h || !x || (c.price && Math.abs(x.p / c.price - 1) > 0.2)) return "";
  const f = h.funding * 24 * 365 * 100; return ` <span class="pill ${f > 0 ? "good" : f < 0 ? "bad" : ""}" title="Hyperliquid perp · yıllık fonlama ${f.toFixed(1)}% · OI ${PA.big(h.oi)}">HL ${f > 0 ? "+" : ""}${f.toFixed(0)}%</span>`; };
const fmtSmall = new Intl.NumberFormat("tr-TR", { maximumSignificantDigits: 4 });
const fmtP = p => p == null || isNaN(p) ? "—" : p >= 100000 ? PA.usd(p, 0) : p >= 1000 ? PA.usd(p, 1) : p >= 1 ? PA.usd(p, 2) : PA.cs() + fmtSmall.format(p * PA.fx());

const curSub = () => TABS[L.tab]?.subs ? L.sub[L.tab] : null;
const curList = () => { const sub = curSub(); if (!sub) return L.crypto[L.tab] || [];
  const live = L.cat[sub]?.rows; return live?.length ? live : snapOf(sub); };
const snapOf = sub => (M.markets?.catSnapshot?.[sub] || []).filter(r => !(sub === "tge" && NOT_PERP.has(r.id)) && !(sub === "platform" && NOT_LAUNCH.has(r.id)));
PA.liveList = key => (L.crypto[key] || (L.cat[key]?.rows?.length ? L.cat[key].rows : snapOf(key)) || []);
function renderPre() {
  const r = L.cat.pre?.rows || [];
  const va = PA.S.airdrops?.find(a => a.id === "variational");
  $("#lvSummary").innerHTML = `${r.length} TGE yapmamış perp DEX · hacim ve açık pozisyon CoinGecko türev borsa verisinden`;
  $("#lvCrypto").innerHTML = r.length ? `<tr><th>Protokol</th><th class="r">24s hacim</th><th class="r">Açık pozisyon</th><th class="r">OI / hacim</th><th class="r">Parite</th><th>Durum</th></tr>` + r.map(x =>
    `<tr><td><b>${esc(x.name)}</b>${x.url ? ` <a class="sub" href="${esc(x.url)}" target="_blank" rel="noopener">↗</a>` : ""}</td><td class="r">${PA.big(x.vol)}</td><td class="r">${PA.big(x.oi)}</td><td class="r">${x.vol ? PA.num(x.oi / x.vol, 2) : "—"}</td><td class="r">${x.pairs ?? "—"}</td>
    <td class="sub">${esc(x.note)}${x.id === "variational-omni" && va?.points ? ` · <b>senin puanın ${PA.num(va.points, 0)}</b>` : ""}</td></tr>`).join("")
    : '<tr><td class="sub">Yükleniyor…</td></tr>';
}
function renderSubs() {
  const t = TABS[L.tab]; const el = $("#lvSub");
  el.innerHTML = t.subs ? Object.entries(t.subs).map(([k, v]) => `<button data-lvsub="${k}" class="${L.sub[L.tab] === k ? "on" : ""}">${esc(v)}</button>`).join("") : "";
  el.hidden = !t.subs;
}
/* ---------- Borsa vadeli hacimleri: Binance USDⓈ-M, Bybit linear, OKX swap (+ Hyperliquid L.hl) ---------- */
const DV = L.dv = L.dv || { at: 0, by: {}, ok: [] };
const normSym = b => String(b).toUpperCase().replace(/^1000000|^1000|^1M/, "").replace(/^K(?=[A-Z]{3,}$)/, "");
async function loadDerivVol() {
  if (DV.busy || Date.now() - DV.at < 120e3) return; DV.busy = true;
  const by = {}, ok = []; const add = (s, k, v) => { if (!(v > 0)) return; const S = normSym(s); (by[S] = by[S] || {})[k] = (by[S][k] || 0) + v; };
  const jobs = [
    ["Binance F", () => PA.getJSON("https://fapi.binance.com/fapi/v1/ticker/24hr").then(a => { if (!Array.isArray(a)) throw 0; a.forEach(t => { if (/USDT$/.test(t.symbol)) add(t.symbol.slice(0, -4), "Binance F", +t.quoteVolume); }); })],
    ["Bybit", () => PA.getJSON("https://api.bybit.com/v5/market/tickers?category=linear").then(j => { const l = j?.result?.list; if (!Array.isArray(l)) throw 0; l.forEach(t => { if (/USDT$/.test(t.symbol)) add(t.symbol.slice(0, -4), "Bybit", +t.turnover24h); }); })],
    ["OKX", () => PA.getJSON("https://www.okx.com/api/v5/market/tickers?instType=SWAP").then(j => { if (!Array.isArray(j?.data)) throw 0; j.data.forEach(t => { const [b, q] = t.instId.split("-"); if (q === "USDT" || q === "USD") add(b, "OKX", +t.volCcy24h * +t.last); }); })],
  ];
  const r = await Promise.allSettled(jobs.map(([, f]) => f())); r.forEach((x, i) => { if (x.status === "fulfilled") ok.push(jobs[i][0]); });
  DV.by = by; DV.ok = ok; DV.at = Date.now(); DV.busy = false; if (L.sort === "vol" && PA.curTab?.() === "canli") renderLive();
}
/* coinin toplam hacmi: spot (CoinGecko, birçok borsanın toplamı) + vadeli (Binance F, Bybit, OKX, Hyperliquid) */
const volOf = c => { const d = DV.by[c.sym] || {}; const hl = L.hl?.[c.sym]?.vol || L.hl?.["k" + c.sym]?.vol || 0; const perp = Object.values(d).reduce((t, v) => t + v, 0) + hl;
  return { spot: c.vol || 0, perp, total: (c.vol || 0) + perp, parts: { ...d, ...(hl ? { Hyperliquid: hl } : {}) } }; };
PA.cryptoVol = volOf;
function renderLive() {
  renderSubs();
  if (curSub() === "pre") { renderPre(); renderUS(); $$tabs(); return; }
  const list = curList();
  const q = L.q.toLowerCase();
  const rows = list.map(c => ({ c, x: priceOf(c) })).filter(r => !q || r.c.sym.toLowerCase().includes(q) || r.c.name.toLowerCase().includes(q));
  if (L.sort === "chg") rows.sort((a, b) => (b.x.c24 ?? -999) - (a.x.c24 ?? -999)); else if (L.sort === "chgAsc") rows.sort((a, b) => (a.x.c24 ?? 999) - (b.x.c24 ?? 999)); else if (L.sort === "vol") { loadDerivVol(); rows.sort((a, b) => volOf(b.c).total - volOf(a.c).total); }
  const avg = PA.median(rows.map(r => r.x.c24)); const up = rows.filter(r => r.x.c24 > 0).length;
  const snap = curSub() && !L.cat[curSub()]?.rows?.length && rows.length;
  PA.setHTML($("#lvSummary"), (snap ? `<span class="pill warn">günlük yedek veri</span> ` : L.filesAt ? `<span class="sub">liste ${PA.ago(new Date(L.filesAt).toISOString())} · fiyatlar canlı</span> · ` : "") + (L.sort === "vol" ? `<span class="sub">hacim: spot (CoinGecko) + vadeli (${esc([...DV.ok, "Hyperliquid"].join(", "))})</span> · ` : "") + `${rows.length} coin · yükselen ${up} · düşen ${rows.length - up} · medyan 24s <b class="${PA.cls(avg)}">${PA.pct(avg)}</b>`);
  const HEAD = `<tr><th>#</th><th>Coin</th><th class="r">Fiyat</th><th class="r">1s</th><th class="r">24s</th><th class="r">7g</th><th class="r">Piyasa değ.</th><th class="r">24s hacim</th><th class="r">ATH'den</th><th>Kaynak</th></tr>`;
  PA.patchRows($("#lvCrypto"), HEAD, rows.map(({ c, x }) => { const f = L.flash[c.sym]; return { k: c.sym, html: `<tr data-asset="crypto|${esc(c.sym)}" style="cursor:pointer" title="Canlı DEX/CEX görünümü">
      <td class="sub">${c.rank ?? ""}</td>
      <td><span class="coin">${c.img ? `<img src="${esc(c.img)}" alt="" width="18" height="18" loading="lazy">` : ""}<b>${esc(c.sym)}</b> <span class="sub">${esc(c.name)}</span>${hlBadge(c)}${PA.watchStar ? PA.watchStar("crypto", c.sym) : ""}</span></td>
      <td class="r ${f > 0 ? "fl-up" : f < 0 ? "fl-dn" : ""}">${fmtP(x.p)}</td>
      <td class="r ${PA.cls(c.c1h)}">${PA.pct(c.c1h)}</td><td class="r ${PA.cls(x.c24)}"><b>${PA.pct(x.c24)}</b></td><td class="r ${PA.cls(c.c7d)}">${PA.pct(c.c7d)}</td>
      <td class="r">${PA.big(c.mcap)}</td><td class="r">${L.sort === "vol" ? (() => { const v = volOf(c); return `<b>${PA.big(v.total)}</b><div class="sub" title="${esc(Object.entries(v.parts).map(([k, x]) => k + " " + PA.big(x)).join(" · "))}">spot ${PA.big(v.spot)} · vadeli ${PA.big(v.perp)}</div>`; })() : PA.big(c.vol)}</td><td class="r ${PA.cls(c.athChg)}">${PA.pct(c.athChg, 0)}</td>
      <td class="sub">${x.src}</td></tr>` }; }));
  L.flash = Object.fromEntries(Object.entries(L.flash).filter(([k]) => k.startsWith("us:")));
  renderUS(); $$tabs(); PA.renderWatch?.();
}
function renderUS() {
  // ABD
  const us = L.us.filter(x => x.grp === L.usCat && x.dex === (L.usDex || "xyz")).sort((a, b) => (b.vol || 0) - (a.vol || 0));
  L.usVis = us.slice(0, 30).map(x => x.coin);
  if (us.length) PA.patchRows($("#lvUS"), `<tr><th>Sembol</th><th class="r">Fiyat</th><th class="r">24s</th><th class="r">24s hacim</th><th class="r">Açık poz.</th></tr>`, us.map(x => { const f = L.flash["us:" + x.coin];
    return { k: x.coin, html: `<tr data-asset="us|${esc(x.sym)}|${esc(x.coin || "")}" style="cursor:pointer" title="Canlı DEX/CEX görünümü"><td><span class="coin">${PA.coinIcon({ sym: x.sym, kind: "us" }, 18)}<b>${esc(x.sym)}</b>${x.grp === "hisse" && PA.watchStar ? PA.watchStar("us", x.sym) : ""}</span> <span class="sub">${x.also?.length ? (x.dex === "xyz" ? "Entropi'de de" : "XYZ'de de") : ""}</span></td><td class="r ${f > 0 ? "fl-up" : f < 0 ? "fl-dn" : ""}">${fmtP(x.p)}</td><td class="r ${PA.cls(x.c24)}"><b>${PA.pct(x.c24)}</b></td><td class="r">${PA.big(x.vol)}</td><td class="r">${PA.big(x.oi)}</td></tr>` }; }));
  else $("#lvUS").innerHTML = `<tr><td class="sub">${L.usErr ? "Hyperliquid verisi alınamadı." : "Yükleniyor…"}</td></tr>`, $("#lvUS")._keys = null;
  for (const k of Object.keys(L.flash)) if (k.startsWith("us:")) delete L.flash[k];
  $("#lvUSAt").textContent = L.usAt ? `Hyperliquid ${(L.usDex || "xyz") === "io" ? "Entropi (io)" : "trade[XYZ] (xyz)"} · ${new Date(L.usAt).toLocaleTimeString("tr-TR")}` : "";
  const ut = L.px.__USDTRY; $("#lvTry").innerHTML = ut ? `USD/TRY (USDT) <b class="mono">${PA.num(ut.p, 3)}</b> <span class="${PA.cls(ut.c24)}">${PA.pct(ut.c24, 2)}</span>` : "";
}
const $$tabs = () => { PA.$$("[data-lvtab]").forEach(b => b.classList.toggle("on", b.dataset.lvtab === L.tab)); PA.$$("[data-uscat]").forEach(b => b.classList.toggle("on", b.dataset.uscat === L.usCat)); PA.$$("[data-usdex]").forEach(b => b.classList.toggle("on", b.dataset.usdex === (L.usDex || "xyz"))); };

/* Üst şerit: tüm sekmelerde görünen canlı fiyatlar */
const STRIP = ["BTC", "ETH", "SOL", "HYPE", "BNB", "XRP", "DOGE", "PEPE"];

/* HIP-3 (trade[XYZ] / Entropi) anlık: şeritteki altın, S&P 500, Nasdaq her zaman; Canlı akış açıkken görünen ilk 30 satır.
   Hyperliquid işlem akışı (her işlemde fiyat); sorgu yükü eklemez. */
const HW = { ws: null, subs: new Set() };
const STRIP_US = ["xyz:GOLD", "xyz:SP500", "xyz:XYZ100"];
function hlWant() { const w = new Set(STRIP_US); if (PA.curTab?.() === "canli") (L.usVis || []).forEach(c => w.add(c)); return w; }
function hlSync() {
  if (document.hidden) return; if (!HW.ws || HW.ws.readyState > 1) { hlOpen(); return; } if (HW.ws.readyState !== 1) return;
  const want = hlWant();
  for (const c of HW.subs) if (!want.has(c)) { HW.ws.send(JSON.stringify({ method: "unsubscribe", subscription: { type: "trades", coin: c } })); HW.subs.delete(c); }
  for (const c of want) if (!HW.subs.has(c)) { HW.ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "trades", coin: c } })); HW.subs.add(c); }
}
function hlOpen() {
  try { const ws = HW.ws = new WebSocket("wss://api.hyperliquid.xyz/ws"); HW.subs = new Set();
    ws.onopen = () => { hlSync(); ws._p = setInterval(() => { try { ws.send('{"method":"ping"}'); } catch { } }, 30e3); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.channel !== "trades") return; let ch = false;
      for (const t of m.data || []) { const r = L.us.find(x => x.coin === t.coin); if (!r) continue; const p = +t.px; r.liveAt = Date.now(); if (p && p !== r.p) { L.flash["us:" + r.coin] = p > r.p ? 1 : -1; r.p = p; r.c24 = r.prev ? (p / r.prev - 1) * 100 : r.c24; ch = true; } }
      if (ch) tick(); };
    ws.onclose = () => { clearInterval(ws._p); if (HW.ws === ws) { HW.ws = null; if (!document.hidden) setTimeout(hlOpen, 4000); } };
  } catch { }
}
document.addEventListener("visibilitychange", () => { if (document.hidden) { const w = HW.ws; HW.ws = null; if (w) { w.onclose = null; try { w.close(); } catch { } } } else hlOpen(); });
setInterval(hlSync, 3000);
function renderStrip() {
  const el = $("#liveStrip"); if (!el) return;
  const all = [...L.crypto.majors, ...L.crypto.memes];
  const items = STRIP.map(s => { const c = all.find(x => x.sym === s); const x = L.px[s] && Date.now() - L.px[s].at < 120000 ? L.px[s] : c ? { p: c.price, c24: c.c24 } : null; return x ? [s, x] : null; }).filter(Boolean);
  const sp = L.us.find(x => x.coin === "xyz:SP500"), nq = L.us.find(x => x.coin === "xyz:XYZ100"), au = L.us.find(x => x.coin === "xyz:GOLD"), ut = L.px.__USDTRY;
  const extra = [sp && ["S&P 500", { p: sp.p, c24: sp.c24 }], nq && ["Nasdaq 100", { p: nq.p, c24: nq.c24 }], au && ["Altın", { p: au.p, c24: au.c24 }], ut && ["USD/TRY", { p: ut.p, c24: ut.c24, tl: 1 }]].filter(Boolean);
  const rows = [...items.map(([s,x])=>[s,x,1]),...extra].map(([s,x,cr])=>({
    s, cr, price:x.tl ? PA.num(x.p,3) : fmtP(x.p), cls:PA.cls(x.c24), change:PA.pct(x.c24,2)
  }));
  const now = Date.now(), track = el.querySelector(".lv-track");
  // Preserve both scrolling copies and their decoded icons during quote changes.
  if (track && rows.length && now-track._mAt < 30000 &&
      track._rows?.length===rows.length && rows.every((r,i)=>r.s===track._rows[i].s && r.cr===track._rows[i].cr) &&
      [...track.children].every(cp=>cp.children.length===rows.length*track._rep)) {
    rows.forEach((r,i)=>{
      const old=track._rows[i];
      if(r.price===old.price && r.change===old.change && r.cls===old.cls)return;
      for(const copy of track.children)for(let j=i;j<copy.children.length;j+=rows.length){
        const change=copy.children[j].lastElementChild;
        if(r.price!==old.price)change.previousElementSibling.textContent=r.price;
        if(r.change!==old.change)change.textContent=r.change;
        if(r.cls!==old.cls)change.className=r.cls;
      }
    });
    track._rows=rows;
    return;
  }
  const html=rows.map(({s,cr,price,cls,change})=>`<span class="lv-chip">${cr ? PA.coinIcon({sym:s,kind:"crypto"},15)+" " : ""}<b>${esc(s)}</b> <span class="mono">${price}</span> <span class="${cls}">${change}</span></span>`).join("");
  /* kayan şerit: iki özdeş kopya yan yana, iz %50 kayınca başa sarar (kesintisiz). İz öğesi korunur, yalnızca içerik güncellenir; fiyat yenilenirken kayma sıfırlanmaz */
  let tr = el.querySelector(".lv-track");
  if (!tr) { el.innerHTML = `<div class="lv-track"><div class="lv-copy"></div><div class="lv-copy" aria-hidden="true"></div></div>`; tr = el.querySelector(".lv-track"); }
  const cp = tr.children;
  if(el.hidden!==!html)el.hidden=!html;
  tr._rows=rows; tr._mAt=now;
  let one=html;
  cp[0].innerHTML=one;
  /* geniş ekranda liste şeritten kısaysa tekrarla (kayarken sonda boşluk kalmasın) */
  const cw0 = cp[0].scrollWidth, ew = el.clientWidth; tr._rep = html && cw0 && cw0 < ew ? Math.ceil(ew / cw0) : 1; if (tr._rep > 1) { one = html.repeat(tr._rep); cp[0].innerHTML=one; }
  cp[1].innerHTML=one;
  /* hız sabit (~45 px/sn); içerik genişliği değişince süre güncellenir */
  const w = cp[0].scrollWidth; if (w && Math.abs((tr._w || 0) - w) > 20) { tr._w = w; tr.style.setProperty("--dur", Math.max(20, w / 45).toFixed(1) + "s"); }
}

/* BIST: TradingView piyasa kotasyonu widget'ı (sekme açılınca bir kez yüklenir) */
const BIST = ["XU100", "XU030", "XBANK", "THYAO", "ASELS", "GARAN", "AKBNK", "YKBNK", "ISCTR", "BIMAS", "KCHOL", "SAHOL", "TUPRS", "EREGL", "SISE", "FROTO", "PGSUS", "TCELL", "ASTOR", "KONTR", "TOASO", "SASA", "HEKTS", "ENKAI"];
function loadBistWidget() {
  const box = $("#lvBist"); if (!box || box.dataset.loaded === PA.themeName()) return;
  box.dataset.loaded = PA.themeName(); box.innerHTML = "";
  const extra = (PA.S.assets || []).filter(a => a.kind === "bist").map(a => a.sym.replace(/\.IS$/, ""));
  const syms = [...new Set([...BIST, ...extra])];
  box.appendChild(PA.tvFrame("market-quotes", { width: "100%", height: 620, symbolsGroups: [
    { name: "Endeksler", symbols: [{ name: "BIST:XU100", displayName: "BIST 100" }, { name: "BIST:XU030", displayName: "BIST 30" }, { name: "BIST:XBANK", displayName: "Banka" }, { name: "FX_IDC:USDTRY", displayName: "USD/TRY" }, { name: "FX_IDC:EURTRY", displayName: "EUR/TRY" }, { name: "FX_IDC:XAUTRYG", displayName: "Gram altın" }] },
    { name: "Hisseler", symbols: syms.filter(s => !/^X(U|BANK)/.test(s)).map(s => ({ name: "BIST:" + s, displayName: s })) }],
    showSymbolLogo: true, isTransparent: true, colorTheme: PA.themeName(), locale: PA.tvLocale?.() || "tr" }, 620));
}
PA.themeName = () => { const a = document.documentElement.dataset.accent; if (a === "siyah" || a === "fume" || a === "mavi") return "dark"; if (a === "beyaz") return "light"; const t = document.documentElement.dataset.theme; return t || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); };
function renderBistDaily() {
  const b = M.markets?.stocks?.bist || [];
  $("#lvBistDaily").innerHTML = b.length ? `<tr><th>Sembol</th><th class="r">Son kapanış</th><th class="r">1G</th><th class="r">1H</th><th class="r">1A</th></tr>` + b.map(s => `<tr><td><b>${esc(s.sym.replace(".IS", ""))}</b> <span class="sub">${esc(s.name)}</span></td><td class="r">${PA.num(s.last, 2)}</td>${["d1", "w1", "m1"].map(k => `<td class="r ${PA.cls(s[k])}">${PA.pct(s[k])}</td>`).join("")}</tr>`).join("") : "";
}

/* ---------- Yaşam döngüsü ---------- */
let timers = [];
function start() {
  stop();
  connectWS();
  pollHLcrypto(); pollUS();
  /* Hyperliquid istek sınırı: tam hızda (4-5 sn) yalnızca Canlı akış sekmesi açıkken; diğer sekmelerde 30 sn'de bir */
  const gate = (fn, key) => () => { const on = PA.curTab?.() === "canli"; const now = Date.now(); if (!on && now - (L[key] || 0) < 60e3) return; if (PA.hlx?.busy?.()) return; L[key] = now; fn(); };
  timers.push(setInterval(gate(pollHLcrypto, "_hlcAt"), 10000), setInterval(gate(pollUS, "_usAt"), 10000), setInterval(loadCatsFile, 180000), setInterval(pollCG, 120000), setInterval(refreshVisible, 25000));
  loadCatsFile().then(ok => { if (!ok) pollCG(); });
}
function stop() { timers.forEach(clearInterval); timers = []; if (L.ws) { L.ws.onclose = null; try { L.ws.close(); } catch { } L.ws = null; L.wsOk = false; } }
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else start(); });
PA.views.canli = () => { status(); renderLive(); renderBistDaily(); loadBistWidget(); };
PA.liveStart = start;

$("#t-canli").addEventListener("click", e => {
  const t = e.target.closest("[data-lvtab]"); if (t) { L.tab = t.dataset.lvtab; renderLive(); const sb = curSub(); if (sb && !L.cat[sb]?.rows?.length) loadCat(sb).then(renderLive).catch(() => { }); }
  if (t || e.target.closest("[data-lvsub]")) setTimeout(refreshVisible, 300);
  const sb = e.target.closest("[data-lvsub]"); if (sb) { L.sub[L.tab] = sb.dataset.lvsub; renderLive(); if (!L.cat[sb.dataset.lvsub]?.rows?.length) loadCat(sb.dataset.lvsub).then(renderLive).catch(() => { }); }
  const u = e.target.closest("[data-uscat]"); if (u) { L.usCat = u.dataset.uscat; renderLive(); }
  const ud = e.target.closest("[data-usdex]"); if (ud) { L.usDex = ud.dataset.usdex; renderLive(); }
  const s = e.target.closest("[data-lvsort]"); if (s) { L.sort = s.dataset.lvsort; PA.$$("[data-lvsort]").forEach(b => b.classList.toggle("on", b === s)); renderLive(); }
});
$("#lvSearch").addEventListener("input", e => { L.q = e.target.value; renderLive(); });
})();
