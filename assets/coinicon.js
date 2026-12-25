/* Quantico – varlık simgeleri.
   CoinGecko simge adresleri: önce uygulamanın zaten indirdiği piyasa listelerinden, eksikler tek toplu istekle (coins/markets?ids=).
   Adresler bu cihazda önbelleklenir (pa-coinimg; yalnızca herkese açık resim adresleri). Simgesi olmayan varlık (hisse vb.) baş harf rozeti alır;
   resim yüklenemezse rozet devreye girer (satır içi olay kodu yok, CSP uyumlu). */
"use strict";
(() => {
const { esc } = PA;
const KEY = "pa-coinimg2"; try { localStorage.removeItem("pa-coinimg"); } catch { } /* eski önbellek (küçük boy adresler) */
let C = {}; try { C = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { C = {}; }
const ok = u => typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u);
/* sembol → CoinGecko kimliği: cüzdanlardan kimliksiz gelen stabil/sarmalanmış tokenlar için */
const STATIC = { USDC: "usd-coin", USDT: "tether", DAI: "dai", USDE: "ethena-usde", SUSDE: "ethena-staked-usde", FDUSD: "first-digital-usd", PYUSD: "paypal-usd", USDS: "usds", TUSD: "true-usd", FRAX: "frax", RLUSD: "ripple-usd", USD0: "usual-usd",
  WETH: "weth", WBTC: "wrapped-bitcoin", CBBTC: "coinbase-wrapped-btc", STETH: "staked-ether", WSTETH: "wrapped-steth", WSOL: "wrapped-solana", BTC: "bitcoin", ETH: "ethereum", SOL: "solana", BNB: "binancecoin", POL: "polygon-ecosystem-token", HYPE: "hyperliquid" };
/* sık kullanılan dört coin: liste henüz inmemişken de logo görünsün */
const CGI = "https://coin-images.coingecko.com/coins/images/", ILK = { bitcoin: ["BTC", "1/large/bitcoin.png"], ethereum: ["ETH", "279/large/ethereum.png"], solana: ["SOL", "4128/large/solana.png"], hyperliquid: ["HYPE", "50882/large/hyperliquid.jpg"] };
for (const [id, [s, u]] of Object.entries(ILK)) { C["i:" + id] ||= CGI + u; C["s:" + s] ||= CGI + u; C["d:" + s] ||= id; }
const small = u => u; /* Canlı akış ile birebir aynı adres */
const put = (id, sym, url) => { if (!ok(url)) return; url = small(url); const S = sym ? sym.toUpperCase() : "";
  if (id) C["i:" + id] = url; if (S && !C["s:" + S]) C["s:" + S] = url; if (S && id && !C["d:" + S]) C["d:" + S] = id; };
let dirty = false;
function harvest() { const L = PA.live; if (!L) return; const n = Date.now(); if (L === harvest.L && n - harvest.at < 3000) return; harvest.L = L; harvest.at = n;   /* v521: her simgede değil, en çok 3 sn'de bir */ const lists = [L.crypto?.majors, L.crypto?.memes, ...Object.values(L.cat || {})];
  for (const a of lists) if (Array.isArray(a)) for (const c of a) if (c?.img && !C["i:" + c.id]) { put(c.id, c.sym, c.img); dirty = true; } }
const save = () => { if (!dirty) return; dirty = false; try { const k = Object.keys(C); if (k.length > 1500) k.slice(0, k.length - 1500).forEach(x => delete C[x]); localStorage.setItem(KEY, JSON.stringify(C)); } catch { } };
/* eksik CoinGecko kimliklerini toplu çek (en çok 100, 10 dk'da bir deneme) */
/* kimliği bilinen: ids=…; yalnızca sembolü bilinen: symbols=… (CoinGecko her sembol için piyasa değeri en yüksek coini verir) */
const want = new Set(), wantS = new Set(), tried = {}; let tm = 0;
const later = () => { clearTimeout(tm); tm = setTimeout(fetchMissing, 700); };
function queue(id) { if (!id || C["i:" + id] || (tried[id] && Date.now() - tried[id] < 120e3)) return; want.add(id); later(); }
function queueSym(sym) { const k = "S:" + sym; if (!/^[A-Z0-9]{2,12}$/.test(sym) || C["s:" + sym] || (tried[k] && Date.now() - tried[k] < 600e3)) return; wantS.add(sym); later(); }
async function fetchMissing() {
  const ids = [...want].slice(0, 100), syms = [...wantS].slice(0, 60); want.clear(); wantS.clear(); ids.forEach(i => tried[i] = Date.now()); syms.forEach(x => tried["S:" + x] = Date.now());
  let got = false;
  if (ids.length) try { const r = await PA.getJSON(`${PA.CG}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids.join(","))}&per_page=100&page=1`); if (Array.isArray(r)) { r.forEach(c => put(c.id, c.symbol, c.image)); got = true; } } catch { }
  for (let i = 0; i < syms.length; i += 25) { const part = syms.slice(i, i + 25); /* CoinGecko uzun sembol listesini reddediyor (400): 25'erli */
    try { const r = await PA.getJSON(`${PA.CG}/coins/markets?vs_currency=usd&symbols=${encodeURIComponent(part.join(",").toLowerCase())}&include_tokens=top&per_page=100&page=1`); if (Array.isArray(r)) { r.forEach(c => put(c.id, c.symbol, c.image)); got = true; } } catch { } }
  if (got) { dirty = true; save(); PA.renderSoon?.(); } }
const hue = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
const BAD = { m: new Map(), add(u) { this.m.set(u, Date.now()); }, has(u) { return Date.now() - (this.m.get(u) || 0) < 120e3; } };   /* 2 dk sonra yeniden denenir (açılışta ağ zayıfsa) */   /* v521: bu oturumda yüklenemeyen coin resmi yeniden istenmez (her yenilemede hata + yeniden yerleşim oluyordu) */
const avatar = (sym, size) => { const s = String(sym || "?").toUpperCase().replace(/\.IS$/, ""); return `<span class="cav" style="--h:${hue(s)};width:${size}px;height:${size}px;font-size:${Math.round(size * .46)}px" aria-hidden="true">${esc(s.slice(0, s.length > 3 ? 1 : 2))}</span>`; };
/* hisse logoları: ücretsiz, anahtarsız logo adresi; yüklenemeyenler bu cihazda hatırlanır (tekrar istenmez), baş harf rozeti gösterilir */
const LMK = "pa-logo-miss2"; const LMT = (() => { try { const o = JSON.parse(localStorage.getItem(LMK) || "{}"); const now = Date.now(); return Object.fromEntries(Object.entries(o).filter(([, t]) => now - t < 7 * 864e5)); } catch { return {}; } })();   /* 7 gün sonra yeniden denenir */
const LMISS = { has: k => k in LMT, add: k => { LMT[k] = Date.now(); } };
const NOLOGO = /^(SP500|XYZ100|US500|USTECH|DJI|DXY|GOLD|SILVER|PLATINUM|PALLADIUM|COPPER|CL|WTI|BRENTOIL|NATGAS|URANIUM|EUR|JPY|GBP|CNY|TRY|VIX)$/;
const stockLogo = (sym, kind) => { if (kind === "us" && NOLOGO.test(sym)) return null; if (kind === "bist" && /^X[A-Z0-9]{2,5}$/.test(sym)) return null;   /* BIST endeksleri (XU100, XBANK…) */
  const key = kind + ":" + sym; if (LMISS.has(key)) return null; return { key, url: `https://financialmodelingprep.com/image-stock/${encodeURIComponent(sym)}${kind === "bist" ? ".IS" : ""}.png` }; };
/* x: { sym, cgId, kind } */
PA.coinIcon = (x, size = 20) => {
  harvest(); save();
  let sym = String(x?.sym || "").toUpperCase().replace(/\.IS$/, "");
  if (x?.kind === "option") sym = sym.split("-")[0]; /* opsiyon: dayanak varlığın simgesi (ETH-26MAR27-3000-C → ETH) */
  const stock = x?.kind === "us" || x?.kind === "bist";
  const id = stock ? null : (x?.kind === "option" ? STATIC[sym] || C["d:" + sym] : x?.cgId || STATIC[sym] || C["d:" + sym]);
  const url = !stock && ((id && C["i:" + id]) || C["s:" + sym]);
  if (url && !BAD.has(url)) return `<img class="cimg" src="${esc(url)}" alt="" width="${size}" height="${size}" loading="lazy" data-sym="${esc(sym)}">`;
  if (stock) { const L = stockLogo(sym, x.kind); if (L) return `<img class="cimg slogo" src="${esc(L.url)}" alt="" width="${size}" height="${size}" loading="lazy" data-sym="${esc(sym)}" data-logo="${esc(L.key)}">`; }
  if (id) queue(id); else if (!stock) queueSym(sym);
  return avatar(sym, size);
};
/* proje logosu (airdrop / perp DEX tablosu): tokenı olanlar coin simgesi, tokenı olmayanlar projenin kendi logosu ya da sitesinin simgesi */
const FAV = d => `https://www.google.com/s2/favicons?domain=${d}&sz=64`;
const LL = k => `https://icons.llamao.fi/icons/protocols/${k}?w=64&h=64`; /* DefiLlama protokol simgeleri */
const PROJ = [
  [/variational/i, ["https://coin-images.coingecko.com/coins/images/102174412/small/Logo_Black.png"], "VAR", 1],
  [/metric/i, ["icons/brand/metric.svg"], "M", 0, 1],
  [/risex|rise chain/i, ["icons/brand/risex.svg"], "RISE"],
  [/extended/i, [LL("extended"), FAV("extended.exchange")], "EXT"],
  [/apex/i, [LL("apex-omni"), FAV("apex.exchange")], "APEX"],
  [/rialto/i, [FAV("rialto.xyz")], "R"],
  [/lighter/i, null, "LIT"], [/hyperliquid/i, null, "HYPE"], [/spx/i, null, "SPX"],
];
PA.projIcon = (name, sym, size = 18) => {
  const n = String(name || ""); const m = PROJ.find(([re]) => re.test(n));
  if (sym) return PA.coinIcon({ sym, kind: "crypto" }, size);
  if (m && !m[1]) return PA.coinIcon({ sym: m[2], kind: "crypto" }, size);
  if (m) return `<img class="cimg${m[3] ? " nobg" : ""}${m[4] ? " sq" : ""}" src="${esc(m[1][0])}" data-alt="${esc(m[1].slice(1).join(" "))}" alt="" width="${size}" height="${size}" loading="lazy" data-sym="${esc(m[2])}">`;
  return avatar(n.replace(/[^A-Za-z0-9]/g, "").slice(0, 1) || "?", size);
};
/* Hyperliquid piyasa adı → simge (xyz:NVDA → hisse rozeti, kPEPE → PEPE) */
PA.hlIcon = (coin, size = 18) => { const c = String(coin || ""); const dex = c.includes(":"); const b = c.split(":").pop().replace(/^k(?=[A-Z]{2,})/, ""); return PA.coinIcon({ sym: b, kind: dex ? "us" : "crypto" }, size); };
/* küçük bakiye eşiği (USD) ve özet satırı aç/kapa; yalnızca bu cihazda */
PA.dustTh = () => { const v = +PA.S.settings.dust; return v >= 0 ? v : 10; };
PA._dustOpen = PA._dustOpen || new Set();
const toggleDust = el => { const k = el.dataset.dust; const open = !PA._dustOpen.has(k); open ? PA._dustOpen.add(k) : PA._dustOpen.delete(k);
  document.querySelectorAll(`[data-dustof="${CSS.escape(k)}"]`).forEach(r => r.hidden = !open); el.setAttribute("aria-expanded", open); const c = el.querySelector(".dcaret"); if (c) c.textContent = open ? "▾" : "▸"; };
document.addEventListener("click", e => { const d = e.target.closest("[data-dust]"); if (d) toggleDust(d); });
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("[data-dust]")) { e.preventDefault(); toggleDust(e.target); } });
document.addEventListener("change", e => { if (e.target.id !== "dustIn") return; const v = PA.parseNum ? PA.parseNum(e.target.value) : parseFloat(e.target.value); if (v >= 0) { PA.S.settings.dust = v; PA.save(); PA.render?.(); } });
/* Portföy: Özet / Ayrıntılı görünüm (cihazda hatırlanır) */
document.addEventListener("click", e => { const b = e.target.closest("[data-pfview]"); if (!b) return; PA.S.settings.pfView = b.dataset.pfview; PA.save(); PA.render?.(); });
/* resim yüklenemezse baş harf rozeti */
document.addEventListener("error", e => { const im = e.target; if (!(im instanceof HTMLImageElement) || !im.classList.contains("cimg")) return; const s = im.width || 20;
  const rest = (im.dataset.alt || "").split(" ").filter(Boolean); if (rest.length) { im.dataset.alt = rest.slice(1).join(" "); im.src = rest[0]; return; }
  if (!im.dataset.logo && im.src) BAD.add(im.getAttribute("src"));
  if (im.dataset.logo) { LMISS.add(im.dataset.logo); try { localStorage.setItem(LMK, JSON.stringify(LMT)); } catch { } }
  im.outerHTML = avatar(im.dataset.sym, s); }, true);
})();
