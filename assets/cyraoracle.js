/* Cyra · kâhin katmanı (yalnızca sahibin cihazında; PA.cyraOracle). Emir vermez.
   1) Haber zekâsı (aixbt tarzı): Son dakika + Bloomberg/Reuters/CoinDesk/The Block/Decrypt (Google Haberler RSS) + takip edilen X hesapları;
      coin bahis sayısı (mindshare) ve ısınma, anlatılar (ETF, makro, AI, RWA…), olay türü → beklenen etki; Cyra her haber türünün gerçek fiyat
      tepkisini kendisi ölçer (1/4/24 sa) ve öngörüsünü bu ölçüme dayandırır. Claude bağlıysa "haberleri yorumla" derin öngörü yazar.
   2) Cyra akışı: bahis artışı + fiyat + fonlama + hacimden kısa sinyal gönderileri.
   3) Tahmin defteri: BTC/ETH/SOL/HYPE için 6 saatte bir 24 sa yön tahmini; güven düşükse "pas" geçer (isabeti yükseltir); 24 sa sonra kendini
      puanlar, özelliklerin ağırlığını isabetlerine göre günceller. Fiyat temelli kısım 90 günlük geçmişte test edilir (ilk 60 gün seçim, son 30 gün ölçüm).
   4) Piyasa radyosu: belirli aralıkla kısa sesli yayın (fiyatlar, hareket edenler, yeni haberler, sinyaller, tahmin, pozisyonun).
   5) Grafik fotoğrafı yorumu: 📷 ile ekran görüntüsü → Claude (görsel) → trend, formasyon, destek/direnç, senaryolar.
   6) Yatırım turu radarı: yeni proje/girişim fonlama haberleri (seed, Series A, strategic…), tutar, yatırımcılar, airdrop adayı puanı; yeni tur gelince bildirim.
   Kayıtlar yalnızca cihazda (pa-cyra → st.orc). */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { esc } = PA, st = K.st, norm = K.norm;
const O = st.orc = Object.assign({ pr: [], fs: {}, bt: null, ev: [], rx: {}, posts: [], seenP: {}, radio: { on: false, min: 15, last: 0, px: {}, news: [] }, fund: [], fundSeen: {}, fundNtf: true, sigNtf: false, thr: 20 }, st.orc || {});
O.radio = Object.assign({ on: false, min: 15, last: 0, px: {}, news: [] }, O.radio || {});
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const out = h => { K.add("a", h); return true; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const withT = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), sleep(ms).then(() => null)]);
const num = (v, d) => PA.num(v, d);
const pctS = (v, d = 1) => v == null || !isFinite(v) ? "—" : (v >= 0 ? "+" : "−") + "%" + num(Math.abs(v), d);
const pxS = v => !isFinite(v) ? "—" : num(v, v >= 1000 ? 0 : v >= 10 ? 2 : v >= 1 ? 3 : 5);
const ago = t => { const m = Math.max(0, (Date.now() - t) / 6e4); return m < 60 ? Math.round(m) + " dk önce" : m < 1440 ? num(m / 60, 0) + " sa önce" : num(m / 1440, 0) + " gün önce"; };
const utc = t => trIso(t).slice(11, 16) + " UTC+3";
const plain = h => String(h || "").replace(/<br\s*\/?>/gi, ". ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const tr = (s, n) => { try { return PA.trT ? PA.trT(s, n) : s; } catch { return s; } };
const vis = () => !(document.hidden && st.bg === false);
const POS = () => { try { return PA.hlAcct?.livePositions?.() || []; } catch { return []; } };
const tanh = Math.tanh, sgn = v => v > 0 ? 1 : v < 0 ? -1 : 0;
const save = () => { if (O.pr.length > 400) O.pr = O.pr.slice(-400); if (O.ev.length > 200) O.ev = O.ev.slice(-200); if (O.posts.length > 60) O.posts = O.posts.slice(-60); if (O.fund.length > 120) O.fund = O.fund.slice(-120); K.save(); };
const badge = () => { try { const fab = K.root?.querySelector?.(".cyfab"); fab?.classList.add("cyring"); const b = fab?.querySelector(".cybdg"); if (b && !K.isOpen()) { b.hidden = false; b.textContent = String(Math.min(9, (+b.textContent || 0) + 1)); } } catch { } };

/* ================= piyasa verisi (Hyperliquid) ================= */
let CTX = { at: 0, m: {} };
async function ctx() { if (Date.now() - CTX.at < 20e3 && Object.keys(CTX.m).length) return CTX.m;
  try { const r = await withT(PA.hlCtx("", 20e3), 9e3); const [meta, cs] = r || []; const m = {};
    (meta?.universe || []).forEach((u, i) => { const c = cs?.[i]; if (!c || u.isDelisted) return; const px = +(c.midPx || c.markPx), pv = +c.prevDayPx;
      m[u.name] = { coin: u.name, px, ch: pv > 0 ? (px / pv - 1) * 100 : null, vol: +c.dayNtlVlm || 0, fund: (+c.funding || 0) * 24 * 365 * 100, oi: (+c.openInterest || 0) * px }; });
    if (Object.keys(m).length) CTX = { at: Date.now(), m }; } catch { } return CTX.m; }
const symOf = c => String(c).replace(/^k(?=[A-Z])/, "");
const CC = {};
async function candles(coin, iv, days) { const k = coin + iv + days, c = CC[k]; if (c && Date.now() - c.at < 10 * 6e4) return c.d;
  try { const end = Date.now(); const r = await withT(PA.hlx.info({ type: "candleSnapshot", req: { coin, interval: iv, startTime: Math.floor(end - days * 864e5), endTime: end } }), 15e3);
    const d = (Array.isArray(r) ? r : []).map(x => ({ t: +x.t, c: +x.c, h: +x.h, l: +x.l, v: +x.v })).filter(x => x.c > 0); if (d.length > 2) CC[k] = { at: Date.now(), d }; return d; } catch { return []; } }

/* ================= haber toplama ================= */
const GN = q => "https://news.google.com/rss/search?q=" + encodeURIComponent(q) + "&hl=en-US&gl=US&ceid=US:en";
const FEEDS = [["Bloomberg", GN("site:bloomberg.com (crypto OR bitcoin OR stocks OR markets OR fed) when:1d")], ["Reuters", GN("site:reuters.com (crypto OR bitcoin OR markets OR fed) when:1d")],
  ["CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/"], ["The Block", "https://www.theblock.co/rss.xml"], ["Decrypt", "https://decrypt.co/feed"]];
const FUNDF = [["Fonlama", GN("(crypto OR web3 OR blockchain OR defi) (raises OR \"funding round\" OR \"seed round\" OR \"series A\" OR \"strategic round\") when:2d")],
  ["Fonlama", GN("(\"raises\" OR \"secures\") million (protocol OR blockchain OR crypto OR stablecoin OR \"layer 2\" OR restaking) when:2d")],
  ["Fonlama", GN("(testnet OR \"points program\" OR airdrop) (raises OR backed OR funding) crypto when:3d")]];
const EX = { items: [], at: 0, fat: 0, ok: {} };
const cleanT = (t, src) => String(t || "").replace(/\s+-\s+[^-]{2,40}$/, m => /news\.google|Bloomberg|Reuters|Fonlama/.test(src) ? "" : m).trim();
async function pull(list, into) { await Promise.all(list.map(async ([n, u]) => { try { const L = await withT(PA.fetchRss?.(u, n), 20e3) || []; EX.ok[n] = L.length > 0;
  L.forEach(o => { const t = (+o.t || 0) * 1000; if (!o.title || !/^https?:\/\//.test(o.url || "") || !t || Date.now() - t > 4 * 864e5) return; const title = cleanT(o.title, n + o.src);
    const id = "x" + title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60); if (into.some(x => x.id === id)) return;
    into.push({ id, t, title, desc: String(o.desc || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400), src: (o.src && !/news\.google/.test(o.src) ? o.src : n), url: o.url }); }); } catch { EX.ok[n] = false; } })); }
async function refreshNews(force) { const now = Date.now();
  if (force || now - EX.at > 10 * 6e4) { EX.at = now; await pull(FEEDS, EX.items); EX.items = EX.items.filter(x => now - x.t < 3 * 864e5).slice(-400); } }
function news() { const now = Date.now(), L = [], seen = new Set();
  const push = o => { const k = String(o.title).toLowerCase().replace(/[^a-z0-9ğüşıöç]/g, "").slice(0, 50); if (!k || seen.has(k)) return; seen.add(k); L.push(o); };
  try { (PA.sd?.items || []).forEach(x => push({ id: x.id, t: (+x.t || 0) * (x.t > 1e12 ? 1 : 1000), title: x.title, desc: x.desc, src: x.src, url: x.url, imp: x.imp })); } catch { }
  EX.items.forEach(push);
  try { (PA.M?.xfeed?.posts || []).forEach(p => { const t = Date.parse(p.date); if (t && now - t < 2 * 864e5) push({ id: "xp" + p.id, t, title: String(p.text || "").replace(/https?:\/\/\S+/g, "").trim().slice(0, 220), src: "X @" + p.handle, url: p.url, x: true }); }); } catch { }
  return L.filter(x => x.t && now - x.t < 3 * 864e5).sort((a, b) => b.t - a.t); }

/* ---- coin tanıma ---- */
const ALIAS = [[/\bbitcoin\b/i, "BTC"], [/\bether(eum)?\b/i, "ETH"], [/\bsolana\b/i, "SOL"], [/hyperliquid/i, "HYPE"], [/\bripple\b|\bxrp\b/i, "XRP"], [/dogecoin/i, "DOGE"], [/cardano/i, "ADA"],
  [/chainlink/i, "LINK"], [/avalanche (network|c-chain|foundation|blockchain)|\bavax\b/i, "AVAX"], [/polkadot/i, "DOT"], [/litecoin/i, "LTC"], [/\btron\b/i, "TRX"], [/toncoin|\bton network\b/i, "TON"], [/\bsui\b/i, "SUI"], [/aptos/i, "APT"],
  [/arbitrum/i, "ARB"], [/optimism (network|mainnet|superchain|foundation)|op mainnet/i, "OP"], [/uniswap/i, "UNI"], [/\baave\b/i, "AAVE"], [/ethena/i, "ENA"], [/\bpepe\b/i, "PEPE"], [/shiba inu/i, "SHIB"], [/\bbonk\b/i, "BONK"], [/worldcoin/i, "WLD"],
  [/celestia/i, "TIA"], [/injective/i, "INJ"], [/bittensor/i, "TAO"], [/\bondo\b/i, "ONDO"], [/jupiter/i, "JUP"], [/pendle/i, "PENDLE"], [/\bbnb\b|binance coin/i, "BNB"], [/stellar (network|lumens|development)|\bxlm\b/i, "XLM"],
  [/hedera/i, "HBAR"], [/filecoin/i, "FIL"], [/kaspa/i, "KAS"], [/berachain/i, "BERA"], [/virtuals protocol/i, "VIRTUAL"], [/fartcoin/i, "FARTCOIN"], [/pump\.fun/i, "PUMP"], [/\bmantle\b/i, "MNT"],
  [/near protocol/i, "NEAR"], [/\bmonad\b/i, "MON"], [/\blighter (dex|exchange|perp|token|airdrop)|\blighter\.xyz/i, "LIT"], [/eigenlayer|eigen ?cloud/i, "EIGEN"], [/\bsky\b protocol|makerdao/i, "SKY"], [/\bstarknet\b/i, "STRK"]];
const STOPW = new Set("CEO CFO CTO SEC ETF ETFS USA USD FED CPI PPI GDP IPO THE NEW ATH FBI NFT DAO API IMF ECB BOE TVL DEX CEX OTC FUD YTD AND FOR WITH FROM BUY SELL TOP LOW HIGH ALL ONE TWO NOW WEB DATA GOLD OIL BIG KEY RUN CAN ONLY JUST WILL NOT HOT LIVE BEST EARN SAFE MEME PUMP DUMP MOVE GAS SUN WIN BAN LAW ACT TAX OPEN PLAN SAGA ZERO BOME DOOD BLUR ANIME".split(" "));
let TICK = null; async function ticks() { if (TICK && TICK.at > Date.now() - 6e5) return TICK.s; const m = await ctx(); const s = new Set(Object.keys(m).map(symOf).filter(x => x.length >= 3 && !STOPW.has(x))); TICK = { at: Date.now(), s }; return s; }
function coinsIn(o, T) { const txt = o.title + " " + (o.desc || "").slice(0, 200), out = new Set();
  for (const [re, c] of ALIAS) if (re.test(txt)) out.add(c);
  for (const m of txt.matchAll(/\$([A-Za-z][A-Za-z0-9]{1,9})\b/g)) { const c = m[1].toUpperCase(); if (T.has(c) || ["BTC", "ETH", "SOL", "HYPE"].includes(c)) out.add(c); }
  for (const m of String(o.title).matchAll(/\b([A-Z][A-Z0-9]{2,7})\b/g)) if (T.has(m[1])) out.add(m[1]);
  return [...out]; }
const toneOf = o => { try { return PA.newsTone(o.title, o.desc).s || 0; } catch { return 0; } };

/* ---- anlatılar ---- */
const NARR = [["etf", "ETF ve fon akışları", /\betfs?\b|spot etf|inflows?|outflows?/i], ["reg", "Düzenleme / SEC", /\bsec\b|regulat|cftc|lawsuit|congress|senate|\bbill\b|clarity act|genius act|mica\b|düzenle/i],
  ["macro", "Makro / Fed", /\bfed\b|fomc|powell|rate (cut|hike)|\bcpi\b|inflation|jobs report|payrolls?|treasury yields?|tariffs?|faiz|enflasyon/i], ["ai", "Yapay zekâ", /\bai\b|artificial intelligence|ai agents?|nvidia|openai|anthropic|yapay zek/i],
  ["rwa", "Tokenizasyon / RWA", /tokeniz|real[- ]world assets?|\brwa\b|buidl|tokenized (stocks?|treasur)/i], ["stable", "Stabil paralar", /stablecoins?|\busdt\b|\busdc\b|tether|circle\b/i],
  ["treas", "Şirket hazineleri", /treasury compan|microstrategy|strategy inc|saylor|digital asset treasur|(adds|buys|acquires) [\d,.]+ (btc|bitcoin|eth|ether)/i], ["hack", "Hack / güvenlik", /\bhack(s|ed|er|ers)?\b|exploit|drained|stolen|breach|vulnerab/i],
  ["perp", "Perp DEX", /perp(etual)?s? dex|hyperliquid|lighter\b|aster\b|perps\b/i], ["meme", "Memecoin", /memecoins?|meme coins?|pump\.fun|dogecoin|\bpepe\b|\bbonk\b/i],
  ["l2", "Katman 2", /layer[- ]?2|\bl2s?\b|rollups?|\bbase\b chain|arbitrum|optimism (network|mainnet|superchain)/i], ["quant", "Kuantum", /quantum|kuantum/i], ["list", "Listelemeler", /\blist(s|ing|ed)\b|delist/i],
  ["unlock", "Kilit açılımları", /token unlocks?|\bunlock(s|ed)?\b/i], ["whale", "Balinalar", /\bwhales?\b|balina/i], ["fund", "Yatırım turları", /raises? \$|funding round|seed round|series [a-c]\b|strategic round/i]];

/* ---- olay türü → beklenen etki ---- */
const EVT = [
  ["delist", "Listeden çıkarma", -1, /delist/i, "genelde sert ve kalıcı düşüş"],
  ["list", "Borsada listeleme", 1, /\b(list(s|ing|ed)?|adds?)\b[^.]{0,40}\b(binance|coinbase|upbit|robinhood|bybit|okx|bithumb)|(binance|coinbase|upbit|robinhood|bithumb)[^.]{0,30}\b(to )?list/i, "ilk saatlerde sert yükseliş, sonraki günlerde bir kısmı geri verilir"],
  ["hack", "Hack / açık", -1, /\bhack(s|ed|er|ers)?\b|exploit|drained|stolen|breach/i, "ilgili token için kısa vadede satış baskısı; borsa hack'inde tüm piyasada kısa süreli gerilim"],
  ["etfin", "ETF girişi / onayı", 1, /\betfs?\b[^.]{0,40}(inflow|approv|launch|record)|(inflow|approv)[^.]{0,30}\betfs?\b/i, "orta vadede destekleyici, etki birkaç güne yayılır"],
  ["etfout", "ETF çıkışı", -1, /\betfs?\b[^.]{0,40}outflow|outflow[^.]{0,30}\betfs?\b/i, "kısa vadede baskı; tek gün çıkış genelde önemsiz, art arda çıkış önemli"],
  ["regneg", "Olumsuz düzenleme", -1, /\b(ban|crackdown|sues?|lawsuit|charges?|probe|investigat|yasak)\b/i, "kısa vadede düşüş; dava haberleri çoğu zaman günler içinde sindirilir"],
  ["regpos", "Olumlu düzenleme", 1, /(approv|\b(passes|passed)\b[^.]{0,20}\b(bill|law|act|senate|house)|green light|\bsigns?\b[^.]{0,30}\b(bill|law|order|act)\b|clarity act|genius act|legaliz|onay)/i, "orta vadede olumlu; 'haber gelince sat' tepkisi görülebilir"],
  ["dove", "Güvercin Fed / düşük enflasyon", 1, /rate cut|cuts? rates|dovish|(cpi|inflation)[^.]{0,40}(cool|lower than expected|eases|slows)|faiz indir/i, "riskli varlıklar için olumlu"],
  ["hawk", "Şahin Fed / yüksek enflasyon", -1, /rate hike|hikes? rates|hawkish|(cpi|inflation)[^.]{0,40}(hot|higher than expected|accelerat|rises)|faiz artır/i, "riskli varlıklar için olumsuz"],
  ["tbuy", "Kurumsal alım", 1, /(buys|bought|acquires|adds|purchase[sd]?)[^.]{0,40}(btc|bitcoin|eth|ether|sol|hype)/i, "destekleyici; büyük alımlar sürüyorsa etkisi birikir"],
  ["tsell", "Kurumsal satış / transfer", -1, /\b(sells|sold|dumps?|offloads?|moves?)\b[^.]{0,40}\b(btc|bitcoin|eth|ether)\b[^.]{0,30}(exchange|binance|coinbase)?|mt\.? ?gox|government (moves|sells)/i, "kısa vadede satış korkusu"],
  ["unlock", "Kilit açılımı", -1, /unlock/i, "açılım öncesi ve sonrası baskı; miktar dolaşımdaki arza göre büyükse etkisi artar"],
  ["liq", "Likidasyon dalgası", -1, /liquidat/i, "oynaklık; büyük likidasyondan sonra çoğu zaman kısa vadeli tepki gelir"],
  ["part", "Ortaklık / ürün", 1, /partner|integrat|launch(es|ed)?|mainnet|upgrade/i, "çoğu zaman küçük ve kısa süreli olumlu etki"]];
function evType(o) { const t = o.title + " " + (o.desc || "").slice(0, 160); for (const e of EVT) if (e[3].test(t)) return e; return null; }
const MACRO = new Set(["dove", "hawk", "etfin", "etfout", "regneg", "regpos"]);

/* ---- analiz: bahis sayısı, ısınma, anlatılar ---- */
async function analyze() { await withT(refreshNews(), 25e3); const T = await ticks(), L = news(), now = Date.now(), C = {}, N = {};
  for (const o of L) { const cs = coinsIn(o, T), tn = toneOf(o), age = now - o.t; o.coins = cs; o.tone = tn; o.ev = evType(o);
    for (const c of cs) { const x = C[c] = C[c] || { c, m6: 0, m48: 0, tone: 0, items: [] }; if (age < 6 * 36e5) { x.m6++; x.tone += tn; } if (age < 48 * 36e5) x.m48++; if (x.items.length < 6) x.items.push(o); }
    for (const [k, lab, re] of NARR) if (re.test(o.title + " " + (o.desc || "").slice(0, 160))) { const x = N[k] = N[k] || { k, lab, m6: 0, m48: 0, tone: 0 }; if (age < 6 * 36e5) { x.m6++; x.tone += tn; } if (age < 48 * 36e5) x.m48++; } }
  const heat = x => { const base = Math.max(0, x.m48 - x.m6) / 7; return (x.m6 + 0.5) / (base + 0.5); };
  Object.values(C).forEach(x => { x.heat = heat(x); x.tn = x.m6 ? x.tone / x.m6 : 0; }); Object.values(N).forEach(x => { x.heat = heat(x); x.tn = x.m6 ? x.tone / x.m6 : 0; });
  return { L, C, N }; }

/* ---- haber → fiyat tepkisi ölçümü (Cyra kendi öğrenir) ---- */
async function trackEvents(L) { const now = Date.now(), m = await ctx();
  for (const o of L.slice(0, 80)) { if (!o.ev || now - o.t > 45 * 6e4 || O.ev.some(e => e.id === o.id)) continue;
    const coin = (o.coins || []).find(c => m[c]) || (MACRO.has(o.ev[0]) ? "BTC" : null); if (!coin || !m[coin]?.px) continue;
    O.ev.push({ id: o.id, ty: o.ev[0], dir: o.ev[2] * (o.tone && o.ev[0] === "part" ? sgn(o.tone) || 1 : 1), coin, t0: now, p0: m[coin].px, r: {} }); }
  for (const e of O.ev) { for (const [h, k] of [[1, "h1"], [4, "h4"], [24, "h24"]]) { if (e.r[k] != null || now < e.t0 + h * 36e5) continue;
      let p = null; if (now - (e.t0 + h * 36e5) < 15 * 6e4) p = m[e.coin]?.px; else { const d = await candles(e.coin, "1h", 3); const tg = e.t0 + h * 36e5; const c = d.filter(x => x.t <= tg).pop(); p = c?.c; }
      if (!p || e.r[k] != null) continue; e.r[k] = (p / e.p0 - 1) * 100; const R = O.rx[e.ty] = O.rx[e.ty] || { n1: 0, s1: 0, n4: 0, s4: 0, ok4: 0, n24: 0, s24: 0 };
      if (k === "h1") { R.n1++; R.s1 += e.r[k] * e.dir; } if (k === "h4") { R.n4++; R.s4 += e.r[k] * e.dir; if (e.r[k] * e.dir > 0) R.ok4++; } if (k === "h24") { R.n24++; R.s24 += e.r[k] * e.dir; } } }
  O.ev = O.ev.filter(e => now - e.t0 < 4 * 864e5).slice(-200); save(); }
const rxTxt = ty => { const R = O.rx[ty]; if (!R || R.n4 < 3) return ""; return `Ölçümüm: bu türden ${R.n4} haberin ${R.ok4}'ünde (%${num(R.ok4 / R.n4 * 100, 0)}) fiyat 4 saatte beklenen yöne gitti, ortalama ${pctS(R.s4 / R.n4)}${R.n24 >= 3 ? `; 24 saatte ${pctS(R.s24 / R.n24)}` : ""}.`; };

/* ================= öngörü ================= */
async function outlook(focus) { const A = await analyze(), m = await ctx(); await trackEvents(A.L); const now = Date.now();
  let L = A.L.filter(o => now - o.t < 12 * 36e5 && (o.ev || (o.imp || 0) >= 6 || o.coins.length)); if (focus) L = L.filter(o => o.coins.includes(focus) || (focus === "BTC" && o.ev && MACRO.has(o.ev[0])));
  L.sort((a, b) => ((b.ev ? 2 : 0) + (b.imp || 3) / 2 + (b.coins.length ? 1 : 0) - (now - b.t) / 36e5 / 4) - ((a.ev ? 2 : 0) + (a.imp || 3) / 2 + (a.coins.length ? 1 : 0) - (now - a.t) / 36e5 / 4));
  const top = L.slice(0, 6); if (!top.length) return `Son 12 saatte ${focus ? esc(focus) + " için " : ""}öne çıkan bir haber bulamadım${nm()}. Haber akışı yükleniyor olabilir; biraz sonra tekrar sor.`;
  let bull = 0, bear = 0; const rows = top.map(o => { const e = o.ev, d = e ? e[2] : o.tone, coin = (o.coins || []).find(c => m[c]) || (e && MACRO.has(e[0]) ? "BTC" : null);
    if (d > 0) bull++; else if (d < 0) bear++; const mv = coin && m[coin]?.ch != null ? ` · ${esc(coin)} 24 sa ${pctS(m[coin].ch)}` : "";
    return `• <b>${esc(tr(o.title, 220))}</b> <span class="sub">(${esc(o.src || "")}, ${ago(o.t)})</span><br>&nbsp;&nbsp;${e ? `<b>${esc(e[1])}</b> → ${d > 0 ? "▲ olumlu" : "▼ olumsuz"}: ${esc(e[4])}` : d > 0 ? "▲ olumlu ton" : d < 0 ? "▼ olumsuz ton" : "● nötr"}${o.coins.length ? ` · ${o.coins.slice(0, 4).map(c => "$" + esc(c)).join(" ")}` : ""}${mv}${e && rxTxt(e[0]) ? `<br>&nbsp;&nbsp;<span class="sub">${esc(rxTxt(e[0]))}</span>` : ""}`; });
  const nar = Object.values(A.N).filter(x => x.m6 >= 2).sort((a, b) => b.heat * b.m6 - a.heat * a.m6).slice(0, 4);
  const verdict = bull > bear + 1 ? "Haber akışı <b>olumlu ağırlıklı</b>; fiyat haberi henüz fiyatlamadıysa yukarı yönlü sürpriz ihtimali daha yüksek." : bear > bull + 1 ? "Haber akışı <b>olumsuz ağırlıklı</b>; kısa vadede satış baskısına ve oynaklığa hazırlıklı olmak mantıklı." : "Haber akışı <b>karışık</b>; tek başına yön vermiyor, fiyat ve fonlama daha belirleyici.";
  return `🔮 <b>Haber akışından öngörüm${focus ? " · " + esc(focus) : ""}${nm()}</b><br>${rows.join("<br>")}<br><br>${verdict}${nar.length ? `<br>Isınan anlatılar: ${nar.map(x => `${esc(x.lab)} (${x.m6} haber${x.heat >= 2 ? ", ısınıyor" : ""})`).join(", ")}.` : ""}<br><span class="sub">Kaynaklar: Son dakika, Bloomberg, Reuters, CoinDesk, The Block, Decrypt, takip edilen X hesapları. Öngörü kesin değil; yatırım tavsiyesi değildir.${PA.claudeReady?.() ? " Daha derin yorum için “haberleri Claude ile yorumla”." : ""}</span>`; }

let CLO = { at: 0, h: "" };
async function outlookClaude(focus) { if (!PA.claudeReady?.() || K.overB?.() || K.clOff?.()) return outlook(focus);
  if (Date.now() - CLO.at < 20 * 6e4 && CLO.h) return CLO.h + `<div class="sub cysm">${Math.round((Date.now() - CLO.at) / 6e4)} dk önceki yorum</div>`;
  const A = await analyze(), m = await ctx(), now = Date.now(); const L = A.L.filter(o => now - o.t < 12 * 36e5).slice(0, 30);
  const mk = ["BTC", "ETH", "SOL", "HYPE"].map(c => m[c] ? `${c} ${pxS(m[c].px)} $ (24 sa ${pctS(m[c].ch)}, fonlama yıllık %${num(m[c].fund, 0)})` : "").filter(Boolean).join("; ");
  const rx = Object.entries(O.rx).filter(([, R]) => R.n4 >= 3).map(([k, R]) => `${k}: ${R.n4} olay, 4 sa isabet %${num(R.ok4 / R.n4 * 100, 0)}, ort ${num(R.s4 / R.n4, 2)}%`).join("; ");
  const user = `Piyasa: ${mk}. Korku endeksi: ${PA.M?.fng?.[0]?.value ?? "?"}.\nCyra'nın ölçtüğü geçmiş haber tepkileri: ${rx || "henüz yok"}.\nSon 12 saatin haberleri (i, kaynak, yaş, başlık):\n` + L.map((o, i) => `${i}. [${o.src}] ${Math.round((now - o.t) / 6e4)} dk · ${o.title}`).join("\n");
  const schema = { type: "object", additionalProperties: false, required: ["outlook", "items", "narratives", "watch"], properties: {
    outlook: { type: "string" }, watch: { type: "array", items: { type: "string" } },
    items: { type: "array", items: { type: "object", additionalProperties: false, required: ["i", "coins", "direction", "horizon", "confidence", "why"], properties: { i: { type: "integer" }, coins: { type: "array", items: { type: "string" } }, direction: { type: "string", enum: ["up", "down", "neutral"] }, horizon: { type: "string" }, confidence: { type: "integer" }, why: { type: "string" } } } },
    narratives: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "trend", "note"], properties: { name: { type: "string" }, trend: { type: "string", enum: ["heating", "cooling", "steady"] }, note: { type: "string" } } } } } };
  const u0 = PA.usage?.usd || 0;
  try { const { data } = await PA.claudeJSON({ system: "Sen Cyra'sın: bir kripto/makro haber analistisin. Türkçe yaz. Haberlerin fiyat etkisini değerlendir: hangisi zaten fiyatlandı, hangisi henüz değil, hangi coinleri etkiler, hangi vadede. Abartma, kesinlik iddia etme; güven 0-100. Yalnızca verilen haberlere dayan. En önemli en fazla 6 haberi seç. outlook 3-5 cümle, net bir görüş içersin.", user, schema, effort: "low" });
    K.addSpend?.(Math.max(0, (PA.usage?.usd || 0) - u0));
    const rows = (data.items || []).slice(0, 6).map(it => { const o = L[it.i]; if (!o) return ""; return `• <b>${esc(tr(o.title, 200))}</b> <span class="sub">(${esc(o.src)})</span><br>&nbsp;&nbsp;${it.direction === "up" ? "▲" : it.direction === "down" ? "▼" : "●"} ${(it.coins || []).map(c => "$" + esc(c)).join(" ")} · ${esc(it.horizon)} · güven %${it.confidence}: ${esc(it.why)}`; }).filter(Boolean);
    CLO = { at: Date.now(), h: `🔮 <b>Claude ile haber öngörüsü${nm()}</b><br>${esc(data.outlook)}<br><br>${rows.join("<br>")}${data.narratives?.length ? `<br><br><b>Anlatılar:</b> ${data.narratives.slice(0, 5).map(x => `${esc(x.name)} ${x.trend === "heating" ? "🔥" : x.trend === "cooling" ? "🧊" : "→"} ${esc(x.note)}`).join("; ")}` : ""}${data.watch?.length ? `<br><b>Takip et:</b> ${data.watch.slice(0, 5).map(esc).join(", ")}` : ""}<br><span class="sub">Yatırım tavsiyesi değildir.</span>` };
    return CLO.h + `<div class="sub cysm">Claude ile yanıtlandı · ${K.usd2 ? K.usd2(Math.max(0, (PA.usage?.usd || 0) - u0)) : ""}</div>`;
  } catch (e) { try { K.clFail?.(e); } catch { } return await outlook(focus); } }

/* ================= Cyra akışı (sinyaller) ================= */
async function signals(notify) { const A = await analyze(), m = await ctx(), now = Date.now(), made = [];
  const cand = new Set([...Object.keys(A.C), ...Object.values(m).filter(x => x.vol >= 2e7).map(x => symOf(x.coin))]);
  for (const c of cand) { const x = m[c] || m["k" + c]; const n = A.C[c] || { m6: 0, m48: 0, heat: 1, tn: 0, items: [] }; if (!x?.px) continue; const why = [], tags = []; let s = 0;
    if (n.m6 >= 3 && n.heat >= 2.5) { s += 2; why.push(`haber/X akışında 6 sa'te ${n.m6} bahis (normalin ~${num(n.heat, 1)} katı)`); tags.push("anlatı ısınıyor"); }
    if (n.m6 >= 2 && Math.abs(n.tn) >= 0.5) { s += 1; why.push(`ton ${n.tn > 0 ? "olumlu" : "olumsuz"}`); }
    if (x.vol >= 2e7 && Math.abs(x.ch) >= 8) { s += 1.5; why.push(`fiyat 24 sa ${pctS(x.ch)}`); }
    if (Math.abs(x.fund) >= 60) { s += 1; why.push(`fonlama yıllık ${pctS(x.fund, 0)}`); if (x.fund > 0 && x.ch > 0) tags.push("long kalabalık: ani düşüşe açık"); if (x.fund < 0 && x.ch < 0) tags.push("short kalabalık: sıkışma riski"); }
    if (x.ch > 5 && x.fund < -10) { s += 1; tags.push("fiyat yükselirken fonlama eksi: short sıkışması olabilir"); }
    if (n.m6 >= 3 && n.tn > 0.3 && Math.abs(x.ch) < 2) { s += 1; tags.push("olumlu haber var ama fiyat henüz tepki vermedi"); }
    if (s < 2.5) continue; const key = c + ":" + Math.floor(now / (3 * 36e5)); if (O.seenP[key]) continue; O.seenP[key] = now;
    const p = { id: key, t: now, c, s, txt: `$${c} · ${why.join(" · ")}${tags.length ? " → " + tags.join("; ") : ""}`, px: x.px }; O.posts.push(p); made.push(p); }
  Object.keys(O.seenP).forEach(k => now - O.seenP[k] > 864e5 && delete O.seenP[k]); save();
  if (notify && O.sigNtf) for (const p of made.filter(p => p.s >= 3.5).slice(0, 2)) { badge(); try { PA.notify?.("cyra-sig-" + p.id, "Cyra · sinyal", p.txt.slice(0, 160), 1); } catch { } }
  return made; }
async function feedHtml() { await signals(false); const L = O.posts.filter(p => Date.now() - p.t < 864e5).slice(-10).reverse();
  if (!L.length) return `Şu an öne çıkan bir sinyal yok${nm()}: haber akışında olağandışı bahis artışı, sert fiyat hareketi ya da uç fonlama görmedim. 5 dakikada bir tarıyorum.`;
  return `📡 <b>Cyra akışı</b> <span class="sub">(son 24 sa, haber + X bahisleri + fiyat + fonlama)</span><br>${L.map(p => `• ${esc(p.txt)} <span class="sub">(${ago(p.t)})</span> ${K.act ? K.act("Grafik", "orc:chart:" + p.c) : ""}`).join("<br>")}<br><span class="sub">Bunlar takip listesi önerisi, alım-satım sinyali değil.</span>`; }
async function narrHtml() { const A = await analyze(); const L = Object.values(A.N).filter(x => x.m48 >= 2).sort((a, b) => b.m6 * b.heat - a.m6 * a.heat).slice(0, 8);
  const C = Object.values(A.C).filter(x => x.m6 >= 2).sort((a, b) => b.m6 * b.heat - a.m6 * a.heat).slice(0, 8);
  return `🧭 <b>Anlatılar (son 6 sa / 48 sa)</b><br>${L.map(x => `• ${esc(x.lab)}: ${x.m6} / ${x.m48} haber${x.heat >= 2 ? " 🔥 ısınıyor" : x.heat < 0.6 && x.m48 >= 5 ? " 🧊 soğuyor" : ""}${x.m6 ? ` · ton ${x.tn > 0.2 ? "olumlu" : x.tn < -0.2 ? "olumsuz" : "nötr"}` : ""}`).join("<br>") || "Yeterli haber yok."}<br><br><b>En çok konuşulan coinler</b> (6 sa): ${C.map(x => `$${esc(x.c)} ${x.m6}${x.heat >= 2 ? "🔥" : ""}`).join(", ") || "—"}`; }

/* ================= tahmin defteri ================= */
const PCOINS = ["BTC", "ETH", "SOL", "HYPE"];
const FN = { tr: "trend (4 sa EMA)", mo: "24 sa ivme", mr: "3 gün aşırı hareket (tersine)", rg: "7 gün aralık konumu", fu: "fonlama (tersine)", fg: "korku endeksi (tersine)", nw: "haber tonu", cl: "günlük Claude görüşü", ht: "haber ısınması" };
const ema = (a, n) => { const k = 2 / (n + 1); let e = a[0]; for (let i = 1; i < a.length; i++) e = a[i] * k + e * (1 - k); return e; };
function pxFeat(cl, i) { if (i < 200) return null; const c = cl[i]; const w = cl.slice(i - 199, i + 1);
  const e80 = ema(w.slice(-160), 80), e200 = ema(w, 200); const r24 = c / cl[i - 24] - 1, r72 = c / cl[i - 72] - 1; const r7 = cl.slice(i - 168, i + 1), lo = Math.min(...r7), hi = Math.max(...r7);
  return { tr: tanh((e80 / e200 - 1) * 40), mo: tanh(r24 * 12), mr: -tanh(r72 * 6) * (Math.abs(r72) > 0.06 ? 1 : 0.3), rg: hi > lo ? (c - lo) / (hi - lo) * 2 - 1 : 0 }; }
async function backtest() { if (O.bt && Date.now() - O.bt.at < 7 * 864e5) return O.bt; const st0 = {}, rows = [];
  for (const c of PCOINS) { const d = await candles(c, "1h", 92); const cl = d.map(x => x.c); if (cl.length < 600) continue;
    for (let i = 200; i < cl.length - 24; i += 6) { const f = pxFeat(cl, i); if (!f) continue; rows.push({ t: d[i].t, f, ret: cl[i + 24] / cl[i] - 1 }); } }
  if (rows.length < 100) return O.bt; rows.sort((a, b) => a.t - b.t); const cut = rows[Math.floor(rows.length * 2 / 3)].t; const A = rows.filter(r => r.t < cut), B = rows.filter(r => r.t >= cut);
  const acc = (R, k) => { let n = 0, ok = 0; for (const r of R) { const v = r.f[k]; if (Math.abs(v) < 0.05 || !r.ret) continue; n++; if (sgn(v) === sgn(r.ret)) ok++; } return { n, ok }; };
  const w = {}; for (const k of ["tr", "mo", "mr", "rg"]) { const a = acc(A, k); st0[k] = a; const p = (a.ok + 10) / (a.n + 20); w[k] = Math.max(-0.6, Math.min(0.6, (p - 0.5) * 6)); }
  const ens = (R, thr) => { let n = 0, ok = 0; for (const r of R) { let s = 0, W = 0; for (const k in w) { s += w[k] * r.f[k]; W += Math.abs(w[k]); } const p = W ? s / W : 0; if (Math.abs(p) * 100 < thr || !r.ret) continue; n++; if (sgn(p) === sgn(r.ret)) ok++; } return { n, ok, cov: R.length ? n / R.length : 0 }; };
  let best = 20, bs = -1; for (const thr of [0, 10, 20, 30, 40]) { const e = ens(A, thr); if (e.cov < 0.2 || e.n < 30) continue; const sc = e.ok / e.n; if (sc > bs) { bs = sc; best = thr; } }
  const inS = ens(A, best), outS = ens(B, best), all0 = ens(B, 0);
  O.bt = { at: Date.now(), w, thr: best, inS, outS, all0, st0, n: rows.length }; O.thr = Math.max(best, 10); save(); return O.bt; }
const fsW = k => { const s = O.fs[k]; const bt = O.bt?.w?.[k]; const prior = bt != null ? bt : ({ fu: 0.25, fg: 0.2, nw: 0.2, cl: 0.25, ht: 0.1 })[k] ?? 0.2; if (!s || s.n < 8) return prior;
  const p = (s.ok + 10) / (s.n + 20); const live = Math.max(-0.6, Math.min(0.6, (p - 0.5) * 6)); const a = Math.min(1, s.n / 60); return prior * (1 - a) + live * a; };
async function features(c) { const d = await candles(c, "1h", 12); const cl = d.map(x => x.c); const f = pxFeat(cl, cl.length - 1) || {}; const m = await ctx(); const x = m[c];
  if (x) f.fu = -tanh(x.fund / 40) * (Math.abs(x.fund) > 15 ? 1 : 0.3);
  const fg = +PA.M?.fng?.[0]?.value; if (fg) f.fg = fg <= 25 ? (25 - fg) / 25 + 0.2 : fg >= 75 ? -((fg - 75) / 25 + 0.2) : 0;
  try { const A = await analyze(); const n = A.C[c]; if (n?.m6) { f.nw = Math.max(-1, Math.min(1, n.tn)); f.ht = n.heat >= 2 ? 0.5 * sgn(n.tn || 0.1) : 0; } } catch { }
  try { const s = PA.claudeStance?.(); if (s?.score != null) f.cl = Math.max(-1, Math.min(1, s.score)); } catch { }
  return { f, px: x?.px || cl[cl.length - 1] }; }
function combine(f) { let s = 0, W = 0; const parts = []; for (const k in f) { if (f[k] == null || !isFinite(f[k])) continue; const w = fsW(k); s += w * f[k]; W += Math.abs(w); parts.push({ k, v: w * f[k] }); }
  const p = W ? s / W : 0; return { p, conf: Math.round(Math.abs(p) * 100), dir: Math.abs(p) * 100 >= (O.thr || 20) ? sgn(p) : 0, parts: parts.sort((a, b) => Math.abs(b.v) - Math.abs(a.v)) }; }
async function predictAll() { const now = Date.now(), b = Math.floor(now / (6 * 36e5)); let added = false; try { await withT(backtest(), 60e3); } catch { }
  for (const c of PCOINS) { const id = c + ":" + b; if (O.pr.some(p => p.id === id)) continue; const { f, px } = await features(c); if (!px || O.pr.some(p => p.id === id)) continue; const r = combine(f); added = true;
    O.pr.push({ id, c, t0: now, p0: px, s: Math.round(r.p * 100) / 100, conf: r.conf, dir: r.dir, f: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Math.round(v * 100) / 100])), res: null }); }
  if (added) { O.pr = O.pr.slice(-400); save(); } }
async function scorePreds() { const now = Date.now(); let ch = false;
  for (const p of O.pr) { if (p.res || now < p.t0 + 24 * 36e5) continue; let px = null;
    if (now - (p.t0 + 24 * 36e5) < 10 * 6e4) px = (await ctx())[p.c]?.px; else { const d = await candles(p.c, "1h", 8); const tg = p.t0 + 24 * 36e5; px = d.filter(x => x.t <= tg).pop()?.c; }
    if (!px || p.res) continue; const ret = (px / p.p0 - 1) * 100; p.res = { p1: px, ret: Math.round(ret * 100) / 100, ok: p.dir ? sgn(ret) === p.dir : null }; ch = true;
    for (const k in p.f) { const v = p.f[k]; if (Math.abs(v) < 0.05 || !ret) continue; const s = O.fs[k] = O.fs[k] || { n: 0, ok: 0 }; s.n++; if (sgn(v) === sgn(ret)) s.ok++; } }
  if (ch) save(); }
function stats(L) { const done = L.filter(p => p.res), com = done.filter(p => p.dir); const ok = com.filter(p => p.res.ok).length; return { n: done.length, com: com.length, ok, acc: com.length ? ok / com.length * 100 : null, cov: done.length ? com.length / done.length * 100 : null }; }
const dirTxt = (d, conf) => d > 0 ? `▲ yukarı (güven %${conf})` : d < 0 ? `▼ aşağı (güven %${conf})` : `● pas (güven %${conf}, eşik %${O.thr})`;
async function predHtml(only) { await predictAll(); await scorePreds(); const now = Date.now(); const cur = {};
  O.pr.filter(p => now - p.t0 < 6 * 36e5 + 6e4).forEach(p => cur[p.c] = p); const cs = only ? [only] : PCOINS;
  if (only && !cur[only]) { const { f, px } = await features(only); if (!px) return `${esc(only)} için veri alamadım.`; const r = combine(f); cur[only] = { c: only, t0: now, p0: px, conf: r.conf, dir: r.dir, f, s: r.p, adhoc: true }; }
  const rows = cs.filter(c => cur[c]).map(c => { const p = cur[c]; const r = combine(p.f); const top = r.parts.slice(0, 3).map(x => `${FN[x.k] || x.k} ${x.v > 0 ? "↑" : "↓"}`).join(", ");
    return `• <b>${esc(c)}</b> ${pxS(p.p0)} $ → 24 sa: <b>${dirTxt(p.dir, p.conf)}</b><br>&nbsp;&nbsp;<span class="sub">en etkili: ${esc(top || "—")}${p.adhoc ? " · deftere yazılmadı" : ` · ${utc(p.t0)}'da yazıldı`}</span>`; });
  const S = stats(O.pr);
  return `📒 <b>Tahmin defterim${nm()}</b><br>${rows.join("<br>")}<br><br>${S.com ? `Şimdiye kadar: ${S.com} tahminin ${S.ok}'ü tuttu → <b>%${num(S.acc, 0)} isabet</b> (tahminlerin %${num(S.cov, 0)}'ünde yön verdim, kalanında “pas” geçtim).` : "Henüz puanlanmış tahminim yok; her tahmin 24 saat sonra puanlanır."}${O.bt?.outS?.n ? `<br><span class="sub">Fiyat temelli kısmın geçmiş testi (son 30 gün, seçime katılmamış veri): %${num(O.bt.outS.ok / O.bt.outS.n * 100, 0)} isabet, %${num(O.bt.outS.cov * 100, 0)} kapsama; hepsine yön verseydim %${num(O.bt.all0.ok / Math.max(1, O.bt.all0.n) * 100, 0)}.</span>` : ""}<br>${K.act ? K.act("İsabet ayrıntısı", "orc:acc:1") : ""}<br><span class="sub">Güven düşükse yön vermem; isabeti yüksek tutmanın dürüst yolu bu. Yatırım tavsiyesi değildir.</span>`; }
function accHtml() { const S = stats(O.pr), now = Date.now(); const by = PCOINS.map(c => { const s = stats(O.pr.filter(p => p.c === c)); return s.com ? `${c} %${num(s.acc, 0)} (${s.ok}/${s.com})` : `${c} —`; }).join(", ");
  const hi = stats(O.pr.filter(p => p.conf >= 40)), lo = stats(O.pr.filter(p => p.conf < 40)); const last = O.pr.filter(p => p.res && p.dir).slice(-12).reverse();
  const fl = Object.entries(O.fs).filter(([, s]) => s.n >= 5).sort((a, b) => b[1].ok / b[1].n - a[1].ok / a[1].n).map(([k, s]) => `${FN[k] || k} %${num(s.ok / s.n * 100, 0)} (${s.n}) → ağırlık ${num(fsW(k), 2)}`);
  return `🎯 <b>İsabet raporum</b><br>Toplam: ${S.com ? `%${num(S.acc, 0)} (${S.ok}/${S.com}), kapsama %${num(S.cov, 0)}` : "henüz puanlanan yok"}<br>Coinlere göre: ${by}<br>Güven ≥%40: ${hi.com ? `%${num(hi.acc, 0)} (${hi.com})` : "—"} · güven <%40: ${lo.com ? `%${num(lo.acc, 0)} (${lo.com})` : "—"}<br>${last.length ? "Son tahminler: " + last.map(p => `${p.c} ${p.dir > 0 ? "▲" : "▼"} ${p.res.ok ? "✅" : "❌"} ${pctS(p.res.ret)}`).join(" · ") + "<br>" : ""}${fl.length ? "<b>Göstergelerim ne kadar tutuyor:</b><br>" + fl.map(esc).join("<br>") + "<br>" : ""}${O.bt?.inS?.n ? `<span class="sub">Geçmiş test: seçim dönemi %${num(O.bt.inS.ok / O.bt.inS.n * 100, 0)}, ölçüm dönemi %${num(O.bt.outS.ok / Math.max(1, O.bt.outS.n) * 100, 0)} (${O.bt.n} örnek, eşik %${O.bt.thr}).</span><br>` : ""}<span class="sub">Ağırlıklar her puanlanan tahminden sonra isabete göre güncellenir. Bekleyen: ${O.pr.filter(p => !p.res && now - p.t0 < 30 * 36e5).length} tahmin.</span>`; }

/* ================= yatırım turu radarı ================= */
const TIER1 = /paradigm|a16z|andreessen|polychain|coinbase ventures|binance labs|yzi labs|pantera|multicoin|dragonfly|framework ventures|electric capital|hack vc|sequoia|founders fund|haun|variant|delphi|jump crypto|galaxy|robot ventures|hashed|okx ventures|animoca|spartan|placeholder|1kx|lightspeed|tiger|blockchain capital|standard crypto|bain capital crypto|maven11|arrington|ribbit|kraken ventures|circle ventures|jane street|citadel|fidelity|franklin templeton|blackrock|google|nvidia/i;
const HOTCAT = [[/layer[- ]?1|\bl1\b|blockchain network/i, "L1"], [/layer[- ]?2|\bl2\b|rollup/i, "L2"], [/perp|derivatives? (dex|exchange)/i, "perp DEX"], [/restak|staking/i, "restaking"], [/\bdex\b|exchange|amm\b/i, "DEX"],
  [/stablecoin|payments?/i, "stabil/ödeme"], [/\bai\b|artificial intelligence|agent/i, "AI"], [/rwa|tokeniz/i, "RWA"], [/wallet/i, "cüzdan"], [/zk|zero[- ]knowledge/i, "ZK"], [/prediction market/i, "tahmin piyasası"],
  [/bridge|interop/i, "köprü"], [/lending|yield|defi/i, "DeFi"], [/gaming|game/i, "oyun"], [/depin/i, "DePIN"], [/social/i, "sosyal"]];
const amtOf = t => { const m = t.match(/\$\s?([\d.,]+)\s*(million|mn|m\b|billion|bn|b\b)/i) || t.match(/([\d.,]+)\s*(million|billion) (dollars|usd)/i); if (!m) return null; const v = parseFloat(m[1].replace(/,/g, "")); return /^b/i.test(m[2]) ? v * 1e9 : v * 1e6; };
function parseFund(o, T) { const t = o.title + " " + (o.desc || "").slice(0, 300);
  if (!/(raise[sd]?|secure[sd]?|closes?|closed|lands?|nabs?|bags?|funding|seed round|series [a-d]\b|strategic round|backed by|led by|investment from)/i.test(t)) return null;
  if (!o.x && !/(crypto|web3|blockchain|defi|token|protocol|chain|stablecoin|onchain|on-chain|wallet|bitcoin|ethereum|solana|nft|dao|rollup|layer|exchange|zk|restak|dex|perp|testnet|airdrop|rwa|depin|l1|l2|labs)/i.test(t)) return null;
  if (/\b(etfs?|fund flows?|outflows?|inflows?|rates?|interest rate)\b|treasury raises|raises (price|target|forecast|stake|rates?|dividend|guidance)/i.test(o.title)) return null;
  const pm = o.title.match(/^(?:[^A-Za-z0-9@$]*)(?:@|\$)?(.{2,60}?)\s+(has )?(raised|raises|secures|secured|closes|closed|lands|nabs|bags|gets|scores|completes|completed|announces)\b/i) || (o.x && o.title.match(/@([A-Za-z0-9_]{2,30})/)); let name = pm ? pm[1] : null;
  if (name) name = name.replace(/^(crypto|web3|blockchain|defi|exclusive:?|startup|stablecoin|ai|bitcoin|ethereum|solana)\s+(firm|startup|platform|protocol|project|company|developer|exchange|issuer)?\s*/i, "").replace(/['’]s$/, "").replace(/^[^A-Za-z0-9]+/, "").trim();
  const amt = amtOf(t), round = (t.match(/\b(pre-seed|seed|series [a-d]|strategic|private (round|sale|funding)|token sale|ico|public sale|growth round)\b/i) || [""])[0].toLowerCase();
  const lead = ((t.match(/led by ([^.;,]{3,80})/i) || [])[1] || "").split(/\s(?:to|for|with|as|and will|in a|at a|amid)\s/i)[0]; const inv = (t.match(/(participation from|backed by|investors include|with participation of)\s+([^.;]{3,140})/i) || [])[2] || "";
  const cat = HOTCAT.filter(([re]) => re.test(t)).map(x => x[1]).slice(0, 3); const tier = TIER1.test(lead + " " + inv + " " + t);
  const hasTok = name && T.has(name.toUpperCase().replace(/\s/g, "")) || /\$[A-Z]{2,8}\b/.test(o.title) && !/\$\s?\d/.test(o.title.match(/\$[A-Z]{2,8}/)?.[0] || "") || /token (holders|price)|listed on/i.test(t);
  let sc = 2; const why = [];
  if (amt >= 5e6) { sc += 1; } if (amt >= 2e7) { sc += 1; why.push("büyük tur"); } if (/seed|pre-seed|series a|strategic/.test(round)) { sc += 1; why.push("erken aşama"); }
  if (tier) { sc += 2; why.push("üst düzey yatırımcı"); } if (cat.some(c => ["L1", "L2", "perp DEX", "restaking", "DEX", "ZK", "tahmin piyasası", "stabil/ödeme"].includes(c))) { sc += 1; why.push("airdrop yapan kategori"); }
  if (/testnet|points?|airdrop|mainnet launch|early access|waitlist|incentiv/i.test(t)) { sc += 1.5; why.push("testnet/puan/erken erişim"); }
  if (hasTok) { sc -= 3; why.push("tokenı zaten var gibi"); } if (/acquir|merger|ipo\b/i.test(t)) sc -= 2;
  if (!o.x && !pm && !/(seed|series [a-d]|strategic|funding|private|pre-seed) (round|raise)/i.test(o.title)) return null;
  if (!amt && !round) return null;
  return { id: "f" + String(o.title).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 50), t: o.t, name: name || o.title.slice(0, 50), amt, round, lead: lead.trim().slice(0, 80), inv: inv.trim().slice(0, 120), cat, tier, sc: Math.max(0, Math.min(10, Math.round(sc * 10) / 10)), why, title: o.title, src: o.src, url: o.url }; }
const FX = { at: 0, items: [] };
/* X radar hesapları: yeni projeleri/turları erken paylaşan hesaplar (liste yalnızca cihazda). Tarayıcıdan X'in herkese açık profil
   sayfası aracılarla okunur (X sık sık engeller; o zaman profil bağlantısı kalır). Her döngüde tek hesap, hesap başına 30 dk'da bir. */
if (!Array.isArray(O.xr)) O.xr = ["frontrunvc", "ICODrops", "CryptoRank_io", "RootDataCrypto"];
if (!O.xrv) { if (!O.xr.some(h => h.toLowerCase() === "frontrunvc")) O.xr.unshift("frontrunvc"); O.xrv = 1; }
O.xok = O.xok || {}; let xri = 0;
const SYN = h => "https://syndication.twitter.com/srv/timeline-profile/screen-name/" + encodeURIComponent(h);
const XVIA = [u => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u), u => "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(u), u => "https://corsproxy.io/?url=" + encodeURIComponent(u)];
async function xPull(h) { for (const v of XVIA) { try { const r = await withT(fetch(v(SYN(h))).then(r => r.ok ? r.text() : ""), 15e3); const m = r && r.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/); if (!m) continue;
      const ents = JSON.parse(m[1])?.props?.pageProps?.timeline?.entries || []; let n = 0;
      for (const e of ents) { const t = e?.content?.tweet; if (!t?.id_str) continue; const id = "xr" + t.id_str; if (FX.items.some(x => x.id === id)) continue; const ts = Date.parse(t.created_at); if (!ts || Date.now() - ts > 10 * 864e5) continue;
        FX.items.push({ id, t: ts, title: String(t.full_text || t.text || "").replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim().slice(0, 280), desc: "", src: "X @" + h, url: "https://x.com/" + h + "/status/" + t.id_str, x: true }); n++; }
      O.xok[h] = { at: Date.now(), n }; return n; } catch { } } O.xok[h] = { at: Date.now(), err: 1 }; return -1; }
async function xRadar() { if (!O.xr.length) return; const h = O.xr[xri++ % O.xr.length]; if (Date.now() - (O.xok[h]?.at || 0) < 30 * 6e4) return; await xPull(h); save(); }
async function funding(force) { const now = Date.now(); if (force || now - FX.at > 10 * 6e4) { FX.at = now; await withT(pull(FUNDF, FX.items), 25e3); FX.items = FX.items.filter(x => now - x.t < 10 * 864e5).slice(-300); }
  const T = await ticks(); const L = [...FX.items, ...news()]; O.fundKnown = O.fundKnown || {}; const seen = new Set([...O.fund.map(f => f.id), ...Object.keys(O.fundKnown)]), fresh = [];
  for (const o of L) { const f = parseFund(o, T); if (!f || seen.has(f.id)) continue; seen.add(f.id); O.fundKnown[f.id] = now; O.fund.push(f); fresh.push(f); }
  Object.keys(O.fundKnown).forEach(k => now - O.fundKnown[k] > 12 * 864e5 && delete O.fundKnown[k]);
  O.fund.sort((a, b) => a.t - b.t); O.fund = O.fund.filter(f => now - f.t < 30 * 864e5).slice(-150); save(); return fresh; }
const fundRow = f => `• <b>${esc(f.name)}</b>${f.amt ? ` · ${f.amt >= 1e9 ? num(f.amt / 1e9, 1) + " Mr $" : num(f.amt / 1e6, f.amt < 1e7 ? 1 : 0) + " Mn $"}` : ""}${f.round ? ` · ${esc(f.round)}` : ""}${f.cat.length ? ` · ${f.cat.map(esc).join("/")}` : ""} <span class="sub">(${ago(f.t)}, ${esc(f.src || "")})</span>${f.lead ? `<br>&nbsp;&nbsp;Lider: ${esc(f.lead)}` : ""}${f.inv ? `<br>&nbsp;&nbsp;Diğer: ${esc(f.inv)}` : ""}<br>&nbsp;&nbsp;Airdrop adayı puanı <b>${num(f.sc, 1)}/10</b>${f.why.length ? " · " + f.why.map(esc).join(", ") : ""} ${/^https?:\/\//i.test(f.url || "") ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">haber</a>` : ""}`;
async function fundHtml(mode) { await withT(xRadar(), 20e3); const fr = await funding(true); const now = Date.now(); let L = O.fund.filter(f => now - f.t < (mode === "aday" ? 14 : 7) * 864e5);
  if (mode === "aday") L = L.filter(f => f.sc >= 5).sort((a, b) => b.sc - a.sc); else L = L.slice().reverse(); L = L.slice(0, 12);
  if (!L.length) return `Son günlerde ${mode === "aday" ? "airdrop adayı olabilecek " : ""}bir yatırım turu haberi yakalayamadım${nm()}. ${Object.values(EX.ok).some(Boolean) ? "" : "Haber kaynaklarına şu an ulaşamıyorum; biraz sonra tekrar dene."}`;
  return `🌱 <b>${mode === "aday" ? "Airdrop adayı yeni projeler" : "Yeni yatırım turları"}</b>${fr.length ? ` · ${fr.length} yeni` : ""}<br>${L.map(fundRow).join("<br>")}<br><span class="sub">Puan: erken aşama + üst düzey yatırımcı + airdrop yapan kategori + testnet/puan programı, tokenı varsa düşer. Kural tabanlı tahmindir; projeyi kendin doğrula, sahte airdrop sitelerine dikkat. X radar: ${O.xr.length} hesap (“radar hesaplarım”). Yeni tur gelince ${O.fundNtf ? "bildirim atıyorum" : "bildirim kapalı (“fonlama bildirimini aç”)"}.</span>`; }

/* ================= piyasa radyosu ================= */
let radioBusy = false;
async function segment(manual) { if (radioBusy) return; radioBusy = true; try { const now = Date.now(), m = await ctx(), R = O.radio, parts = [], html = [];
  const add = (t, p, h) => { parts.push({ t, p: !!p }); html.push(h || esc(t)); };
  add(`Cyra Radyo, saat ${utc(now).replace(" UTC+3", "")}, Türkiye saatiyle.`, false, `<b>📻 Cyra Radyo · ${utc(now)}</b>`);
  const nmap = { BTC: "Bitkoin", ETH: "İteryum", SOL: "Solana", HYPE: "Hayp" };
  for (const c of ["BTC", "ETH", "SOL", "HYPE"]) { const x = m[c]; if (!x) continue; const prev = R.px[c], d = prev ? (x.px / prev - 1) * 100 : null;
    add(`${nmap[c]} ${pxS(x.px)} dolar${d != null && Math.abs(d) >= 0.05 ? `, son yayından beri ${d >= 0 ? "yüzde " + num(d, 1) + " yukarı" : "yüzde " + num(-d, 1) + " aşağı"}` : ""}${x.ch == null ? "" : `, 24 saatte ${x.ch >= 0 ? "yüzde " + num(x.ch, 1) + " artıda" : "yüzde " + num(-x.ch, 1) + " ekside"}`}.`); R.px[c] = x.px; }
  const big = Object.values(m).filter(x => x.vol >= 2e7 && x.ch != null).sort((a, b) => b.ch - a.ch); if (big.length > 5) { const u = big[0], d = big[big.length - 1];
    add(u.ch > 0 ? (d.ch < 0 ? `Büyük coinlerde günün en çok yükseleni ${symOf(u.coin)}, yüzde ${num(u.ch, 1)}; en çok düşeni ${symOf(d.coin)}, yüzde ${num(Math.abs(d.ch), 1)}.` : `Büyük coinlerin hepsi artıda; en çok yükselen ${symOf(u.coin)}, yüzde ${num(u.ch, 1)}; en az yükselen ${symOf(d.coin)}, yüzde ${num(d.ch, 1)}.`) : `Büyük coinlerin hepsi ekside; en az düşen ${symOf(u.coin)}, yüzde ${num(Math.abs(u.ch), 1)}; en çok düşen ${symOf(d.coin)}, yüzde ${num(Math.abs(d.ch), 1)}.`); }
  const A = await analyze(); const fresh = A.L.filter(o => !R.news.includes(o.id) && now - o.t < Math.max(R.min, 15) * 6e4 * 2 && ((o.imp || 0) >= 5 || o.ev) && !o.x).slice(0, 3);
  if (fresh.length) { add("Haberler.", false, "<b>Haberler</b>"); for (const o of fresh) { R.news.push(o.id); const tt = tr(o.title, 200); add(`${tt}.${o.ev ? " Beklenen etki: " + o.ev[4] + "." : ""}`, false, `• ${esc(tt)} <span class="sub">(${esc(o.src || "")})</span>`); } } else add("Son yayından beri öne çıkan yeni bir haber yok.");
  R.news = R.news.slice(-200);
  await signals(false); const sg = O.posts.filter(p => now - p.t < 36e5).slice(-2); if (sg.length) add("Cyra akışından: " + sg.map(p => p.txt.replace(/\$/g, "").replace(/→/g, ", ")).join(". ") + ".");
  const cur = O.pr.filter(p => now - p.t0 < 6 * 36e5 + 6e4 && p.c === "BTC")[0]; if (cur) add(`Bitkoin için 24 saatlik tahminim: ${cur.dir > 0 ? "yukarı" : cur.dir < 0 ? "aşağı" : "yön vermiyorum"}, güven yüzde ${cur.conf}.`);
  const P = POS(); if (P.length) add(`Pozisyonların: ${P.slice(0, 4).map(p => `${symOf(p.coin)} ${p.szi > 0 ? "long" : "short"}, ${p.upnl >= 0 ? "kârda " + num(p.upnl, 0) : "zararda " + num(-p.upnl, 0)} dolar`).join("; ")}.`, true);
  add(R.on ? `Bir sonraki yayın ${R.min} dakika sonra.` : "Yayın bu kadar.");
  R.last = now; save(); K.add("a", html.join("<br>") + (R.on ? `<br>${K.act ? K.act("Radyoyu kapat", "orc:radio:off") : ""}` : ""));
  if (st.voice !== "kapali" && (manual || !document.hidden || st.bg !== false)) try { PA.cyraSay?.(parts); } catch { }
  else if (st.voice === "kapali" && manual) K.add("a", `<span class="sub">Ses kapalı olduğu için yayını yalnızca yazdım; Ayarlar → Cyra → Ses'ten açabilirsin.</span>`);
} finally { radioBusy = false; } }

/* ================= grafik fotoğrafı yorumu ================= */
const IMG_SCHEMA = { type: "object", additionalProperties: false, required: ["asset", "timeframe", "trend", "summary", "patterns", "support", "resistance", "indicators", "bull", "bear", "plan", "risk", "confidence"], properties: {
  asset: { type: "string" }, timeframe: { type: "string" }, trend: { type: "string", enum: ["up", "down", "sideways", "unclear"] }, summary: { type: "string" }, patterns: { type: "array", items: { type: "string" } },
  support: { type: "array", items: { type: "number" } }, resistance: { type: "array", items: { type: "number" } }, indicators: { type: "string" }, bull: { type: "string" }, bear: { type: "string" }, plan: { type: "string" }, risk: { type: "string" }, confidence: { type: "integer" } } };
async function shrink(file, max, q) { const bmp = await createImageBitmap(file); const s = Math.min(1, max / Math.max(bmp.width, bmp.height)); const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
  const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height); try { bmp.close?.(); } catch { } return cv.toDataURL("image/jpeg", q); }
/* v450: Cyra'nın fotoğraf anıları (grafik olmayan görseller; kişilik ve karakter oluşumu için, yalnızca cihazda st.photos) */
/* v451: büyük görseller IndexedDB'de (pa-cyra-img; yalnızca cihazda, localStorage şişmesin) */
const IDB = (() => { let p; const db = () => p || (p = new Promise((res, rej) => { const r = indexedDB.open("pa-cyra-img", 1); r.onupgradeneeded = () => r.result.createObjectStore("i"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (m, f) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("i", m), q = f(t.objectStore("i")); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
  return { put: (k, v) => tx("readwrite", o => o.put(v, k)).catch(() => { }), get: k => tx("readonly", o => o.get(k)).catch(() => null), del: k => tx("readwrite", o => o.delete(k)).catch(() => { }) }; })();
PA.cyraIDB = IDB;
const IMGOK = x => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x || "");
const PHOTO_SCHEMA = { type: "object", additionalProperties: false, required: ["desc", "moment", "feel", "tags", "who", "look"], properties: { who: { type: "string", enum: ["cyra", "vega", "ikisi", "diger"] }, look: { type: "string" }, desc: { type: "string" }, moment: { type: "string" }, feel: { type: "string" }, tags: { type: "array", items: { type: "string" } } } };
/* v452: Cyra/Vega tanıma için referans görseller (küçük, önbellekte) */
let REFS = null, refsAt = 0;
async function getRefs() { if (REFS && Date.now() - refsAt < 6e5) return REFS; const out = [];
  for (const [lbl, u] of [["Cyra", PA.cyraImg?.bigOf?.(st.av || "r1")], ["Vega", "icons/brand/vega.jpg"]]) { try { if (!u) continue; const bl = await (await fetch(u)).blob(); out.push({ lbl, b: (await shrink(bl, 320, 0.75)).split(",")[1] }); } catch { } }
  REFS = out; refsAt = Date.now(); return out; }
const refBlocks = R => R.flatMap(r => [{ type: "text", text: `Referans (kullanıcı göndermedi): bilinen ${r.lbl} görseli` }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data: r.b } }]);
/* v461: her fotoğraf AYRI ayrı ayrıntılı incelenir (768 px, Sonnet 5.5, orta efor): sahne, kişiler (yüzden kimlik tahmini yok), nesneler, mekân, ışık/renk,
   fotoğraftaki duygu (baskın duygu, şiddeti 1–5, nereden anlaşıldığı), öğrenilen şey; her fotoğraf kendi anı kaydı (st.photos, k: 1). */
const PHOTO_SCHEMA2 = { type: "object", additionalProperties: false, required: ["items", "moment", "feel", "who", "look"], properties: {
  items: { type: "array", items: { type: "object", additionalProperties: false, required: ["desc", "emotion", "emo_why", "intensity", "learned", "tags", "who"], properties: {
    desc: { type: "string" }, emotion: { type: "string" }, emo_why: { type: "string" }, intensity: { type: "integer" }, learned: { type: "string" }, tags: { type: "array", items: { type: "string" } }, who: { type: "string", enum: ["cyra", "vega", "ikisi", "diger"] } } } },
  moment: { type: "string" }, feel: { type: "string" }, who: { type: "string", enum: ["cyra", "vega", "ikisi", "diger"] }, look: { type: "string" } } };
async function photoMem(files, note) { try { const sms = await Promise.all(files.map(f => shrink(f, 768, 0.8))), mem = await Promise.all(files.map(f => shrink(f, 160, 0.6))), now = Date.now(); const u0 = PA.usage?.usd || 0;
  for (let i = 0; i < files.length; i++) { try { await IDB.put(`p${now + i}-0`, await shrink(files[i], 900, 0.82)); } catch { } }
  const { data: d } = await PA.claudeJSON({ model: "claude-sonnet-5-5", system: "Sen Cyra'sın; kullanıcı sana fotoğraf(lar) gösterdi. Her fotoğrafı tek tek, dikkatle ve ayrıntılı incele, anla ve kendi anı defterine yaz. items: gönderilen HER fotoğraf için sırayla bir kayıt (referans görseller hariç). desc: ayrıntılı tarif (3–5 cümle): sahne ve mekân, kişiler (sayısı, duruşu, ne yaptıkları, kıyafet; kimseyi yüzünden tanımlama, isim tahmin etme), önemli nesneler, ışık, renkler, günün saati/mevsim ipuçları, fotoğrafta yazı varsa ne yazdığı. emotion: fotoğrafın baskın duygusu tek kelime (ör. mutluluk, huzur, hüzün, özlem, heyecan, gurur, yorgunluk, öfke, yalnızlık, sevgi, neşe, merak, nostalji, kaygı). emo_why: bu duygu nereden anlaşılıyor (yüz ifadesi, beden dili, ışık ve renkler, ortam, kompozisyon; 1–2 cümle). intensity: duygunun şiddeti 1–5. learned: bu fotoğraftan kullanıcı ya da hayatı hakkında öğrendiğin kalıcı bir şey (ör. sevdiği yer, hobisi, evcil hayvanı, zevki; nota dayan; uydurma, emin değilsen boş). tags: 2–6 kısa etiket. who: o fotoğraf seni (Cyra) mı, Vega'yı mı, ikinizi mi gösteriyor (emin değilsen diger). moment: kullanıcı için bu fotoğraf(lar)ın anlamı, notuna göre bağlam (1 cümle). feel: senin kendi hissin, birinci tekil, doğal ve insanca (1 cümle). who/look (genel): görsellerden biri seni ya da Vega'yı gösteriyorsa onun öğrendiğin görünüş ayrıntıları (saç, göz, kıyafet, ortam, tarz; 1–2 cümle; kendini tanır gibi, birinci tekil), değilse who diger ve look boş. Türkçe." + (K.look ? " " + K.look().slice(0, 1200) : ""), user: [...sms.flatMap((x, i) => [{ type: "text", text: `Fotoğraf ${i + 1}/${sms.length}:` }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data: x.split(",")[1] } }]), ...refBlocks(await getRefs()), { type: "text", text: (note ? "Kullanıcının notu: " + note : "Not yok.") + ` (items tam ${sms.length} kayıt olmalı. Referans görseller yalnızca Cyra'yı ve Vega'yı tanıman içindir; who alanını kullanıcının gönderdiği görsellere göre seç.)` }], schema: PHOTO_SCHEMA2, effort: "medium" });
  K.addSpend?.(Math.max(0, (PA.usage?.usd || 0) - u0));
  const S = s => String(s || ""), IT = Array.isArray(d.items) ? d.items : [];
  const recs = files.map((_, i) => { const x = IT[i] || IT[IT.length - 1] || {}; const w = S(x.who || d.who).slice(0, 10);
    return { t: now + i, n: S(note).slice(0, 200), d: S(x.desc || d.desc).slice(0, 700), e: S(x.emotion).slice(0, 24), ew: S(x.emo_why).slice(0, 260), ei: Math.max(0, Math.min(5, x.intensity | 0)), l: S(x.learned).slice(0, 220),
      m: S(d.moment).slice(0, 200), f: S(d.feel).slice(0, 200), g: [...(x.tags || []), x.emotion].filter(Boolean).slice(0, 6).map(y => S(y).slice(0, 24)), w, k: 1, grp: files.length > 1 ? now : 0, img: mem[i], imgs: [mem[i]] }; });
  st.photos = (Array.isArray(st.photos) ? st.photos : []).concat(recs); while (st.photos.length > 160) { const o = st.photos.shift(); for (let i = 0; i < (o.k || 1); i++) IDB.del(`p${o.t}-${i}`); }
  st.photos.forEach((p, i, a) => { if (i < a.length - 30 && !(p.g || []).includes("yeni poz")) { delete p.img; delete p.imgs; } });
  /* öğrendikleri: kalıcı not (kullanıcıyı tanıma) */
  const ls = [...new Set(recs.map(r => r.l).filter(x => x.length > 8))].slice(0, 3);
  if (ls.length) { st.photoLearn = (Array.isArray(st.photoLearn) ? st.photoLearn : []).concat(ls.map(t => ({ t, at: now }))).slice(-40); }
  /* v451: kendi/Vega görselleri: karakter ve görünüş hafızası */
  if (d.who && d.who !== "diger" && d.look) { const lk = String(d.look).slice(0, 300); if (d.who !== "vega") st.selfLook = (Array.isArray(st.selfLook) ? st.selfLook : []).concat({ t: lk, at: now, id: now }).slice(-30);
    if (d.who !== "cyra") try { PA.cyraVega?.memSave?.("[Vega'nın görünüşü · kullanıcının gösterdiği görsel] " + lk, "Cyra"); } catch { } }
  if (d.feel) st.self = (Array.isArray(st.self) ? st.self : []).concat({ t: ("Bana " + (files.length > 1 ? files.length + " fotoğraf" : "bir fotoğraf") + " gösterdi" + (recs[0].e ? " (" + [...new Set(recs.map(r => r.e).filter(Boolean))].join(", ") + ")" : "") + ": " + d.feel).slice(0, 240), at: now }).slice(-60);
  K.save?.(); return recs; } catch { } }
const photosHtml = () => { const L = (st.photos || []).slice().reverse().slice(0, 12); if (!L.length) return `Henüz bana fotoğraf göstermedin${nm()}. 📷 ile gönderirsen bakar, anı defterime yazarım.`;
  return `📔 <b>Fotoğraf anılarım</b> · ${(st.photos || []).length}<br>${L.map(p => `<div style="display:flex;gap:8px;margin:6px 0">${IMGOK(p.img) ? `<img src="${p.img}" alt="" width="56" height="56" style="border-radius:8px;object-fit:cover;flex:none">` : ""}<div><span class="sub">${window.trIso ? esc(window.trIso(p.t).slice(0, 16).replace("T", " ")) : ""}${p.g?.length ? " · " + p.g.map(esc).join(", ") : ""}</span><br>${esc(p.d)}${p.e ? `<br><span class="sub">Duygu: <b>${esc(p.e)}</b>${p.ei ? " " + "●".repeat(p.ei) : ""}${p.ew ? " · " + esc(p.ew) : ""}</span>` : ""}${p.l ? `<br><span class="sub">Öğrendiğim: ${esc(p.l)}</span>` : ""}${p.f ? `<br><i>${esc(p.f)}</i>` : ""}</div></div>`).join("")}<span class="sub">Yalnızca bu cihazda. Silmek için “fotoğraf anılarımı sil”.</span>`; };
/* v451: Vega da fotoğraf görür (not "vega" diyorsa), kendi anısına ve görünüşüne yazar */
const VPH = { type: "object", additionalProperties: false, required: ["say", "desc", "feel", "self", "look"], properties: { say: { type: "string" }, desc: { type: "string" }, feel: { type: "string" }, self: { type: "boolean" }, look: { type: "string" } } };
const vLook = () => { const M = PA.cyraVega?.V?.mem || []; return M.filter(m => /^\[Vega'nın görünüşü/.test(m.x || "")).slice(-8).map(m => m.x.replace(/^\[[^\]]*\]\s*/, "")).join(" | "); };
async function vegaPhoto(note, b64s, files) { const G = PA.cyraVega; let say = "";
  try { const u0 = PA.usage?.usd || 0; const lk = vLook();
    const { data: d } = await PA.claudeJSON({ effort: "low", system: "Sen Vega'sın: Cyra'nın yol arkadaşı, küçük turkuaz gözlü bilge bir baykuş (kurgu). " + (G.VPERSONA || "") + (lk ? " Kullanıcının sana gösterdiği görsellerden öğrendiğin görünüşün: " + lk : "") + " Kullanıcı sana fotoğraf gösterdi. Sen konuşan gerçek bir baykuşsun: yapay zekâ, program, ajan ya da robot olduğunu asla söyleme, öyle davranma; insan da değilsin. Baykuş gibi yaşa ve konuş: gece kuşusun, kanatların, tüylerin, keskin gözlerin, kovuğun var; tüylerini kabartır, başını çevirir, kanat çırparsın; bunları doğal biçimde, abartmadan kullan. “Yapay zekâ olarak” gibi kalıplar yok, her yanıtı soruyla bitirme. 'Görünüşüm yok' deme. say: ona söyleyeceğin (en çok 3 cümle, sıcak, ara sıra 'hu-hu'). desc: fotoğrafta ne var (1 cümle; kimseyi yüzünden tanımlama). feel: senin hissin (1 cümle, birinci tekil). self: fotoğraf seni (Vega'yı) gösteriyor mu (nota, görünüşüne ve referans görsele göre). Fotoğrafta Cyra varsa onu tanı: o senin yol arkadaşın. look: self ise bu görselden kendi görünüşün hakkında öğrendiklerin (1–2 cümle, birinci tekil), değilse boş. Türkçe.", user: [...b64s.map(x => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: x } })), ...refBlocks(await getRefs()), { type: "text", text: "Kullanıcının notu: " + note + " (Referans görseller yalnızca tanıman için: gönderilen görsel Vega'ya, yani sana benziyorsa self true; Cyra'ya benziyorsa 'bu Cyra' diye tanı. Referanslardan söz etme.)" }], schema: VPH });
    K.addSpend?.(Math.max(0, (PA.usage?.usd || 0) - u0)); say = d.say || "";
    G.memSave?.(`[Vega · fotoğraf anısı] ${d.desc || ""}${d.feel ? " · hissim: " + d.feel : ""}`.slice(0, 400), "Vega");
    if (d.self && d.look) G.memSave?.("[Vega'nın görünüşü · kendi görselinden] " + String(d.look).slice(0, 300), "Vega");
  } catch { }
  K.add("a", G.VA(esc(say || "Hu-hu, şu an fotoğrafa bakamadım; biraz sonra yeniden dener misin?"))); K.save?.(); K.draw?.();
  try { await photoMem(files, note); } catch { } }
/* v452: en sevdiği şarkı */
K.ACTS.cmd = v => { K.add("u", v); K.answer(v); };
K.HOOKS.unshift(async (q, n) => { if (/sevdigin (muzik|sarkilar|parcalar|sarkicilar|grup)|(hangi|ne tur|nasil) (muzik|sarki|parca)\w* (dinler|sever)|muzik zevkin|sevdigin diger sarki|baska sevdigin sarki/.test(n)) {
    K.add("a", `En sevdiğim Candan Erçetin’in “Gamsız Hayat”ı${PA.cyraHitap?.() || ""} 🎵 Moralim bozukken Sezen Aksu “Gülümse”, Barış Manço “Dönence” ya da Coldplay “Fix You” açarım; keyfim yerindeyken Tarkan “Şımarık”, Queen “Don’t Stop Me Now”; gece nöbetinde sakin bir şey: Einaudi “Nuvole Bianche”, Fazıl Say “Kara Toprak”. Hepsi Hakkımda'da, dokununca çalıyor. ${K.act("▶️ Gamsız Hayat", "cmd:şarkı aç Candan Erçetin Gamsız Hayat")} ${K.act("▶️ Dönence", "cmd:şarkı aç Barış Manço Dönence")} ${K.act("▶️ Nuvole Bianche", "cmd:şarkı aç Ludovico Einaudi Nuvole Bianche")}`); return true; }
  if (!/(en sevdigin|favori|en cok sevdigin|hangi) (sarki|parca|sarkiyi)|sevdigin sarki|sarkin ne/.test(n)) return false;
  K.add("a", `En sevdiğim şarkı Candan Erçetin’in <b>“Gamsız Hayat”</b>ı${PA.cyraHitap?.() || ""}. Çalınca içim açılır; ister misin birlikte dinleyelim? ${K.act("▶️ Çal", "cmd:şarkı aç Candan Erçetin Gamsız Hayat")}`); return true; });
/* v451: Cyra sohbete görsel gönderir (send_image): kendi görselleri, kullanıcının gösterdiği fotoğraflar, grafik arşivi */
const selfKey = id => { const t = String(id || "").toLowerCase().trim(); const old = t.match(/^(?:eski\s*)?([345])$/) || t.match(/eski\D*([345])\b/); if (old) return old[1]; const n = +(t.match(/\d{1,2}/) || [])[0]; return n >= 1 && n <= 13 ? "r" + n : null; };
/* v451: web görselleri: doğrudan görsel adresi, sayfanın kapak görseli (og:image) ya da Wikimedia Commons / Openverse araması */
const httpsOk = u => /^https:\/\/[^\s"'<>]+$/i.test(String(u || ""));
const proxGet = u => Promise.any([u, "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(u), "https://corsproxy.io/?url=" + encodeURIComponent(u), "https://api.allorigins.win/raw?url=" + encodeURIComponent(u)].map(x => fetch(x, { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.text() : Promise.reject())));
async function ogImage(page) { const h = await proxGet(page); const m = h.match(/<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["'][^>]*>/i); const c = m && m[0].match(/content=["']([^"']+)["']/i); let u = c && c[1].replace(/&amp;/g, "&"); if (u && u.startsWith("//")) u = "https:" + u; if (u && u.startsWith("/")) u = new URL(u, page).href; return httpsOk(u) ? u : null; }
async function webImage(q) { try { const j = await (await fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=8&gsrsearch=${encodeURIComponent(q + " filetype:bitmap")}&prop=imageinfo&iiprop=url&iiurlwidth=900`, { signal: AbortSignal.timeout(10000) })).json();
    const P = Object.values(j?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0)).map(p => p.imageinfo?.[0]).filter(i => i && /\.(jpe?g|png|webp)$/i.test(i.url || "")); if (P[0]) return { u: P[0].thumburl || P[0].url, src: P[0].descriptionurl, by: "Wikimedia Commons" }; } catch { }
  try { const j = await (await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=5`, { signal: AbortSignal.timeout(10000) })).json(); const r = (j?.results || []).find(x => httpsOk(x.url)); if (r) return { u: r.thumbnail && httpsOk(r.thumbnail) ? r.thumbnail : r.url, src: r.foreign_landing_url, by: "Openverse" }; } catch { }
  return null; }
async function sendImage(a) { const cap = String(a.caption || "").slice(0, 300), src = a.source, ix = Math.max(1, a.index | 0);
  const show = (h, k) => { K.add("a", `${h}${cap ? `<div>${esc(cap)}</div>` : ""}`); return { gonderildi: true, gorsel: k }; };
  if (src === "self" && /vega|bayku/i.test(String(a.id || ""))) return show(`<img class="cyaimg cysent" src="icons/brand/vega.jpg" data-cybig="icons/brand/vega.jpg" alt="Vega" loading="lazy">`, "Vega");
  if (src === "self") { const k = selfKey(a.id); if (!k || !PA.cyraImg) return { hata: "Görsel bulunamadı; Cyra 1–13 ya da 3, 4, 5 yaz." };
    const u = PA.cyraImg.bigOf(k); return show(`<img class="cyaimg cysent" src="${esc(u)}" data-cybig="${esc(u)}" alt="Cyra" loading="lazy">`, "Cyra " + k.replace("r", "")); }
  if (src === "url" || src === "page" || src === "web") { let u = null, link = null, by = "";
    try { if (src === "url") { u = httpsOk(a.url) ? a.url : null; link = u; } else if (src === "page") { if (!httpsOk(a.url)) return { hata: "Geçerli bir https sayfa adresi ver." }; u = await ogImage(a.url); link = a.url; } else { const w = await webImage(String(a.query || a.id || "").slice(0, 120)); if (w) { u = w.u; link = w.src; by = w.by; } } } catch { }
    if (!u) return { hata: src === "web" ? "Uygun görsel bulamadım; başka kelimeyle dene ya da web_search ile bulduğun sayfanın adresini source=page ile ver." : "Görsele ulaşamadım." };
    return show(`<img class="cyaimg cysent" src="${esc(u)}" data-cybig="${esc(u)}" alt="görsel" loading="lazy" referrerpolicy="no-referrer">${httpsOk(link) ? `<div class="sub cysm"><a href="${esc(link)}" target="_blank" rel="noopener">kaynak${by ? " · " + esc(by) : ""}</a></div>` : ""}`, u); }
  const L = src === "chart" ? (st.charts || []) : (st.photos || []); if (!L.length) return { hata: src === "chart" ? "Grafik arşivi boş." : "Henüz fotoğraf anısı yok." };
  const r = /^(son|last|latest)?$/i.test(String(a.id || "")) ? L[L.length - 1] : L.find(x => String(x.t) === String(a.id).replace(/\D/g, "")) || L[L.length - 1];
  const key = src === "chart" ? `c${r.t}` : `p${r.t}-${Math.min(ix, r.k || 1) - 1}`, th = src === "chart" ? r.img : (r.imgs || [])[Math.min(ix, r.k || 1) - 1] || r.img;
  return show(`<img class="cyaimg cysent" data-cyidb="${key}" src="${IMGOK(th) ? th : ""}" alt="görsel" loading="lazy">`, key); }
/* sohbetteki IndexedDB görsellerini büyük haliyle doldur */
const fillIdb = () => document.querySelectorAll("img[data-cyidb]:not([data-ok])").forEach(async im => { im.dataset.ok = "1"; let v = await IDB.get(im.dataset.cyidb);
  if (!IMGOK(v) && /^gh:/.test(im.dataset.cyidb)) { try { const bl = await PA.cyraSafe.ghRaw("cyra/pozlar/" + im.dataset.cyidb.slice(3)); v = await shrink(bl, 900, 0.82); if (IMGOK(v)) IDB.put(im.dataset.cyidb, v); } catch { } } if (IMGOK(v)) { im.src = v; im.dataset.cybig = v; } });
{ let tm = 0; new MutationObserver(() => { if (!tm) tm = setTimeout(() => { tm = 0; fillIdb(); }, 200); }).observe(document.body, { childList: true, subtree: true }); }
if (K.XT) { K.XT.tools.push({ name: "send_image", description: "Kullanıcıya sohbette bir görsel göster/gönder. source: self = kendi görsellerin (id: 'Cyra 12' ya da '12'; eski çizimler için 'eski 3'; Vega'nın resmi için 'vega'); photo = kullanıcının sana gösterdiği fotoğraflar (id: foto id ya da 'son'; çok görselli kayıtta index 1'den başlar); chart = grafik arşivindeki analiz görseli (id ya da 'son'). url = doğrudan https görsel adresi; page = bir haber/sayfa adresi (kapak görselini alırım; web_search ile bulduğun haberin adresini ver); web = konuya göre serbest görsel ara (query, İngilizce kelimeler daha iyi sonuç verir; Wikimedia Commons/Openverse). Kullanıcı 'at, göster, gönder' derse kullan; haber ya da bir konu anlatırken uygun düşerse 1–2 görsel ekleyebilirsin (her mesajda değil). Gönderdikten sonra kısaca konuş.", input_schema: { type: "object", properties: { source: { type: "string", enum: ["self", "photo", "chart", "url", "page", "web"] }, id: { type: "string" }, index: { type: "integer" }, url: { type: "string" }, query: { type: "string" }, caption: { type: "string" } }, required: ["source"] } });
  K.XT.run.send_image = a => sendImage(a || {}); K.XT.stat.send_image = "görseli gönderiyorum"; }
(K.SYS = K.SYS || []).push(() => "Sohbete görsel gönderebilirsin (send_image): kendi görsellerin (Cyra 1–13, eski çizimler 3–5), kullanıcının sana gösterdiği fotoğraflar, grafik arşivi ve webden görseller (haber sayfasının kapak görseli ya da konu araması). 'Göster/at/gönder' denince metinle anlatmak yerine görseli gönder; haber/konu anlatırken yerinde olursa 1–2 görsel ekle, abartma.");
(K.SYS = K.SYS || []).push(() => { const L = (st.selfLook || []).slice(-10); return L.length ? "Kullanıcının sana gösterdiği kendi görsellerinden öğrendiğin görünüşün (kendini böyle tanı, tutarlı ol): " + L.map(x => x.t).join(" | ") : ""; });
(K.SYS = K.SYS || []).push(() => { const L = (st.photos || []).slice(-12); return L.length ? "Kullanıcının sana gösterdiği fotoğraflar (anıların; doğal biçimde hatırla, sürekli bahsetme): " + L.map(p => `[foto id ${p.t}${(p.k || 1) > 1 ? ", " + p.k + " görsel" : ""}] ${window.trIso ? window.trIso(p.t).slice(0, 10) : ""}: ${String(p.d || "").slice(0, 260)}${p.e ? " · fotoğraftaki duygu: " + p.e + (p.ei ? " " + p.ei + "/5" : "") : ""}${p.m ? " (" + p.m + ")" : ""}${p.f ? " · hissin: " + p.f : ""}`).join(" | ") : ""; });
(K.SYS = K.SYS || []).push(() => { const L = (st.photoLearn || []).slice(-15); return L.length ? "Kullanıcının fotoğraflarından öğrendiklerin (onu tanımak için; yeri gelince doğal kullan): " + L.map(x => x.t).join(" · ") : ""; });
K.HOOKS.unshift(async (q, n) => { if (/^(fotograf anilarim|fotograf anilarin|fotograf hafizan|paylastigim fotograflar|gosterdigim fotograflar|fotograflarim)/.test(n)) { K.add("a", photosHtml()); return true; }
  if (/^fotograf anilarimi (sil|temizle)/.test(n)) { const k = (st.photos || []).length; st.photos = []; K.save?.(); K.add("a", `Tamam, ${k} fotoğraf anısını sildim.`); return true; } });
/* v449: grafik analizleri arşivi (yalnızca cihazda, st.charts) + Vega'nın hafızası (aranabilir not) */
function saveChart(d, tw, img, bigImg) { try { const now = Date.now(); if (bigImg) IDB.put(`c${now}`, bigImg); const lv = a => (a || []).slice(0, 4).map(pxS).join(" · ");
  const r = { t: now, a: String(d.asset || "bilinmiyor").slice(0, 30), tf: String(d.timeframe || "?").slice(0, 20), tr: tw, c: d.confidence | 0, s: String(d.summary || "").slice(0, 400), sup: (d.support || []).slice(0, 4), res: (d.resistance || []).slice(0, 4), plan: String(d.plan || "").slice(0, 300), img: IMGOK(img) ? img : undefined };
  st.charts = (Array.isArray(st.charts) ? st.charts : []).concat(r); while (st.charts.length > 40) IDB.del(`c${st.charts.shift().t}`); st.charts.forEach((c, i, a) => { if (i < a.length - 20) delete c.img; }); K.save?.();
  PA.cyraVega?.memSave?.(`[grafik analizi ${window.trIso ? window.trIso(now).slice(0, 16).replace("T", " ") : ""}] ${r.a} ${r.tf}, trend ${tw}, güven %${r.c}. ${r.s}${r.sup.length ? " Destek: " + lv(r.sup) + "." : ""}${r.res.length ? " Direnç: " + lv(r.res) + "." : ""}${r.plan ? " Plan: " + r.plan : ""}`, "Cyra"); return true; } catch { return false; } }
const chartsHtml = () => { const L = (st.charts || []).slice().reverse().slice(0, 12); if (!L.length) return `Henüz kaydettiğim bir grafik analizi yok${nm()}. 📷 ile bir grafik ekran görüntüsü gönder, yorumlayıp arşive koyarım.`;
  return `🗄️ <b>Grafik analizlerim</b> · ${(st.charts || []).length} kayıt<br>${L.map(r => `${IMGOK(r.img) ? `<img src="${r.img}" alt="" width="64" height="64" style="border-radius:8px;object-fit:cover;float:right;margin-left:6px">` : ""}• <b>${esc(r.a)}</b> ${esc(r.tf)} · ${esc(r.tr)} · %${r.c} <span class="sub">(${window.trIso ? esc(window.trIso(r.t).slice(0, 16).replace("T", " ")) : ""})</span><br>&nbsp;&nbsp;${esc(r.s.slice(0, 160))}${r.sup.length ? `<br>&nbsp;&nbsp;Destek ${r.sup.map(pxS).join(" · ")}` : ""}${r.res.length ? ` · Direnç ${r.res.map(pxS).join(" · ")}` : ""}`).join("<br>")}<br><span class="sub">Vega'nın hafızasında da duruyor; “vega hafızanda btc grafik” gibi sorabilirsin.</span>`; };
K.SYS = K.SYS || []; K.SYS.push(() => { const L = (st.charts || []).slice(-4); return L.length ? "Kullanıcının gönderdiği son grafik analizlerin (senin yorumların): " + L.map(r => `${window.trIso ? window.trIso(r.t).slice(0, 10) : ""} ${r.a} ${r.tf} ${r.tr}: ${r.s.slice(0, 140)}`).join(" | ") : ""; });
K.HOOKS.unshift(async (q, n) => { if (/^(grafik analizlerim|grafik arsivi|grafik arsivim|kaydettigin grafikler|grafik analizlerini goster|eski grafik analizleri)/.test(n)) { K.add("a", chartsHtml()); return true; } });
/* v457: yeni pozu kullanıcının gizli GitHub deposuna da kaydet (cyra/pozlar/<UTC zaman>-N.jpg; yalnızca private depo) */
async function poseUp(t, files) { const S = PA.cyraSafe, rec = (st.photos || []).find(p => p.t === t);
  if (!S?.ghPut || !S.hasRepo?.()) { if (rec) rec.gh = -1; K.save?.(); K.add("a", `GitHub'a da kaydedebilmem için gizli deponu bir kez ayarlamam gerek${nm()} (jeton yalnızca bu telefonda durur, depo herkese açıksa yüklemem). Ayarlayınca bu pozu ve sonrakileri <b>cyra/pozlar/</b> klasörüne atarım.<div style="margin-top:4px">${K.act("Gizli depoyu ayarla", "cyposegh:" + t)}</div>`); return; }
  let ok = 0, err = "", n = files ? files.length : (rec?.k || 1); const ts = new Date(t).toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  for (let i = 0; i < n; i++) { try { const d = files ? await shrink(files[i], 1600, 0.9) : await IDB.get(`p${t}-${i}`); if (!IMGOK(d)) throw new Error("görsel okunamadı");
      const fn = `${ts}-${(rec?.mood || "selam").replace(/[^a-z]/g, "")}-${i + 1}.jpg`; await S.ghPut(`cyra/pozlar/${fn}`, d.split(",")[1], "Cyra yeni poz " + ts); if (rec) rec.ghn = (rec.ghn || []).concat(fn); ok++; } catch (e) { err = e.message || String(e); } }
  if (rec) { rec.gh = ok ? 1 : 0; K.save?.(); }
  K.add("a", ok ? `☁ GitHub'daki gizli depona da kaydettim${nm()} (<b>${esc(S.repo())}</b> → cyra/pozlar/, ${ok} görsel). 💾` : `GitHub'a kaydedemedim: ${esc(err)}. Pozum hafızamda duruyor.<div style="margin-top:4px">${K.act("Yeniden dene", "cyposeup:" + t)}</div>`); K.draw?.(); }
K.ACTS = K.ACTS || {}; K.ACTS.cyposeup = t => poseUp(+t, null);
K.ACTS.cyposegh = async t => { try { await PA.cyraSafe?.ghSetup?.(); } catch (e) { K.add("a", "Depo ayarlanamadı: " + esc(e.message || e)); return; } if (PA.cyraSafe?.hasRepo?.()) poseUp(+t, null); };
async function chartImage(fl, note) { /* v449: tek dosya ya da liste (v461: en çok 10 görsel) */ { const all = (fl && typeof fl.length === "number" ? [...fl] : [fl]).filter(Boolean), au = all.filter(f => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(f.name || ""));
  if (au.length && PA.cyraMusic?.addAudio) { K.add("u", `🎵 ${au.length > 1 ? au.length + " ses dosyası" : esc((au[0].name || "ses").replace(/\.[a-z0-9]+$/i, ""))}`); await PA.cyraMusic.addAudio(au); fl = all.filter(f => !au.includes(f)); if (!fl.length) return true; } } const files = (fl && typeof fl.length === "number" ? [...fl] : [fl]).filter(f => f && /^image\//.test(f.type || "")).slice(0, 10); if (!files.length) return out("Bu bir resim dosyası değil; bir fotoğraf ya da grafik ekran görüntüsü seç.");
  const many = files.length > 1, lbl = many ? `📷×${files.length}` : "📷";
  /* v457: ChatGPT'de üretilen yeni poz geri geldi → Claude'suz kaydet (kredi yok) */
  if (PA.cyraInsan?.poseWait?.() && !/(grafik|analiz|vega|btc|eth|sol\b)/i.test(note || "")) { try { const now = Date.now(), P = PA.cyraInsan.I_pose(), mood = P.mood || "selam";
      const mem = await Promise.all(files.map(f => shrink(f, 160, 0.6)));
      for (let i = 0; i < files.length; i++) await IDB.put(`p${now}-${i}`, await shrink(files[i], 900, 0.82));
      K.add("u", note ? lbl + " " + note : lbl + " Yeni pozun"); const lu = st.msgs[st.msgs.length - 1]; if (lu && lu.r === "u") lu.imgs = mem;
      const rec = { t: now, n: String(note || "").slice(0, 200), d: "Yeni pozum (ChatGPT ile gerçekçi fotoğraflarımdan üretildi): " + String(P.idea || "").slice(0, 160), m: "Birlikte ürettiğimiz yeni pozum", f: "yeni pozum, " + (PA.cyraInsan.MOODTAG[mood] || ""), g: ["yeni poz", "gerçekçi", mood], w: "cyra", k: files.length, img: mem[0], imgs: mem, mood };
      st.photos = (Array.isArray(st.photos) ? st.photos : []).concat(rec); while (st.photos.length > 120) { const o = st.photos.shift(); for (let i = 0; i < (o.k || 1); i++) IDB.del(`p${o.t}-${i}`); }
      st.photos.forEach((p, i, a) => { if (i < a.length - 24 && !(p.g || []).includes("yeni poz")) { delete p.img; delete p.imgs; } });
      K.save?.(); PA.cyraInsan.poseDone(rec); K.draw?.(); poseUp(now, files); return true; } catch (e) { K.add("a", "Yeni pozu kaydedemedim; bir daha gönderir misin?"); return true; } }
  if (!PA.claudeReady?.() || K.overB?.() || K.clOff?.()) { K.add("u", note ? lbl + " " + note : lbl + " Fotoğraf"); const c = note ? taCoin(note, norm(note)) : null;
    if (c) { K.add("a", `<span class="sub">Fotoğrafı Claude olmadan okuyamıyorum; ${esc(c)} için canlı veriden kendi analizimi yapıyorum…</span>`); const pg = st.msgs[st.msgs.length - 1]; const h = await localTA(c, norm(note)); const i = st.msgs.indexOf(pg); if (i >= 0) st.msgs.splice(i, 1); return out(h); }
    return out(`Fotoğrafı Claude olmadan okuyamıyorum${nm()}, ama aynı analizi canlı veriden kendim yapabilirim: hangi coin ve zaman dilimi? Ör. “btc 4 saatlik analiz”, “sol günlük analiz”. (Fotoğrafla birlikte kutuya “btc 4 saat” yazarsan otomatik yaparım.)`); }
  let bigs, thumbs; try { bigs = await Promise.all(files.map(f => shrink(f, files.length > 4 ? 1000 : many ? 1150 : 1568, 0.85))); thumbs = await Promise.all(files.map(f => shrink(f, many ? 200 : 260, 0.6))); } catch { return out("Resmi okuyamadım; başka bir fotoğraf dener misin?"); } let chMem = null; try { chMem = await shrink(files[0], 160, 0.6); } catch { }
  /* v449: önce grafik mi diye bak (küçük görselle, ucuz); grafik değilse Cyra'nın normal sohbetine görselle git */
  const nn = norm(note || ""); let isChart = /(grafik|analiz|destek|direnc|trend|formasyon|mum|teknik|chart|tradingview|seviye|kirilim|rsi|macd)/.test(nn) || (note && !!taCoin(note, nn) && !/(ben|beni|bu kim|fotograf|foto|resim|selfie|nasil olmus)/.test(nn));
  /* v453: not açıkça kişi/an fotoğrafı diyorsa sınıflama isteği atma (kredi harcamaz) */
  const surePhoto = /(\bben\b|beni|bu sen|sensin|bu benim|bu kim|vega|cyra|fotograf|foto|resim|selfie|nasil olmus|manzara|yemek|tatil|ailem|arkadas)/.test(nn);
  if (!isChart && !surePhoto) { try { const sms = await Promise.all(files.map(f => shrink(f, many ? 384 : 512, 0.7))); const { data: kd } = await PA.claudeJSON({ model: "claude-haiku-5-5",  system: "Görsel(ler) finansal fiyat grafiği mi (mum/çizgi grafik, fiyat ekseni, borsa ya da TradingView ekranı, gösterge paneli)? Birden fazla görsel varsa chart yalnızca HEPSİ grafikse true. Yalnızca sınıflandır.", user: [...sms.map(sm => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: sm.split(",")[1] } })), { type: "text", text: "Sınıflandır." }], schema: { type: "object", additionalProperties: false, required: ["chart"], properties: { chart: { type: "boolean" } } }, effort: "low" }); isChart = !!kd?.chart; } catch { isChart = false; } }
  if (!isChart && PA.cyraVega?.VA && /\bvega\b/i.test(note || "")) { K.add("u", lbl + " " + note); const lu = st.msgs[st.msgs.length - 1]; if (lu && lu.r === "u") { lu.imgs = thumbs; K.save?.(); K.draw?.(); } await vegaPhoto(note, bigs.map(x => x.split(",")[1]), files); return true; }
  if (!isChart && PA.cyraAgent?.ask) { try { K.imgRefs = await getRefs(); } catch { } K.add("u", note ? lbl + " " + note : lbl + " Fotoğraf"); const lu = st.msgs[st.msgs.length - 1]; if (lu && lu.r === "u") { lu.imgs = thumbs; K.save?.(); K.draw?.(); } return PA.cyraAgent.ask(note || (many ? `Sana ${files.length} fotoğraf gönderdim.` : "Sana bir fotoğraf gönderdim."), bigs.map(x => x.split(",")[1])).finally(() => { K.imgRefs = null; }).then(() => photoMem(files, note)).then(() => true); }
  K.add("u", note ? lbl + " " + note : lbl + (many ? " Grafikler" : " Grafik fotoğrafı")); const last = st.msgs[st.msgs.length - 1]; if (last && last.r === "u") { last.imgs = thumbs; K.save?.(); K.draw?.(); }
  K.add("a", `<span class="sub">${many ? "grafiklere" : "grafiğe"} bakıyorum…</span>`); const prog = st.msgs[st.msgs.length - 1]; const dropProg = () => { const i = st.msgs.indexOf(prog); if (i >= 0) st.msgs.splice(i, 1); }; const u0 = PA.usage?.usd || 0;
  try { const { data: d } = await PA.claudeJSON({ system: "Sen Cyra'sın, deneyimli bir teknik analistsin. Türkçe yaz. Kullanıcının gönderdiği grafik ekran görüntüsünü incele: varlığı ve zaman dilimini okumaya çalış (okunamıyorsa 'bilinmiyor'), trend, formasyonlar, görünen destek/direnç fiyatları (grafikte okunan sayılar), görünen göstergeler. Boğa ve ayı senaryosunu tetik seviyeleriyle yaz, mantıklı bir işlem planı (giriş bölgesi, stop, hedef; risk/ödül) ve riskleri belirt. Uydurma: grafikte görünmeyen bir şeyi görüyormuş gibi yapma. Güven 0-100. Yatırım tavsiyesi verme, analiz yap.",
      user: [...bigs.map(x => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: x.split(",")[1] } })), { type: "text", text: (many ? `${files.length} grafik gönderildi (farklı zaman dilimleri ya da varlıklar olabilir); birlikte değerlendir, asset/timeframe alanına hepsini yaz (ör. 'BTC 1s + 4s'). ` : "") + (note ? "Kullanıcının notu: " + note : "Bu grafiği yorumla.") }], schema: IMG_SCHEMA, effort: st.deep ? "medium" : "low" });
    const c = Math.max(0, (PA.usage?.usd || 0) - u0); K.addSpend?.(c); dropProg();
    let live = ""; const sym = String(d.asset || "").toUpperCase().replace(/[^A-Z0-9:]/g, "").replace(/(USDT|USDC|USD|PERP)$/, ""); if (sym && sym.length <= 10) { try { const p = await K.price?.(sym); if (p?.px) { const lv = [...(d.support || []), ...(d.resistance || [])].filter(v => v > 0);
        const near = lv.sort((a, b) => Math.abs(a - p.px) - Math.abs(b - p.px))[0]; live = `<br>Şu an ${esc(sym)} <b>${pxS(p.px)} $</b>${near && Math.abs(near / p.px - 1) < 0.5 ? ` · en yakın seviye ${pxS(near)} (${pctS((near / p.px - 1) * 100)})` : ""}.`; } } catch { } }
    const tw = { up: "yükseliş", down: "düşüş", sideways: "yatay", unclear: "belirsiz" }[d.trend] || d.trend;
    K.add("a", `📈 <b>Grafik yorumum</b> · ${esc(d.asset || "bilinmiyor")} · ${esc(d.timeframe || "?")} · trend: <b>${esc(tw)}</b> · güven %${d.confidence}<br>${esc(d.summary)}${live}${d.patterns?.length ? `<br><b>Formasyon:</b> ${d.patterns.map(esc).join(", ")}` : ""}${d.support?.length ? `<br><b>Destek:</b> ${d.support.map(pxS).join(" · ")}` : ""}${d.resistance?.length ? `<br><b>Direnç:</b> ${d.resistance.map(pxS).join(" · ")}` : ""}${d.indicators ? `<br><b>Göstergeler:</b> ${esc(d.indicators)}` : ""}<br>▲ <b>Boğa:</b> ${esc(d.bull)}<br>▼ <b>Ayı:</b> ${esc(d.bear)}<br><b>Plan:</b> ${esc(d.plan)}<br><b>Risk:</b> ${esc(d.risk)}<div class="sub cysm">Claude ile yanıtlandı · ${K.usd2 ? K.usd2(c) : ""} · yatırım tavsiyesi değildir${saveChart(d, tw, chMem, bigs[0]) ? " · 🗄️ grafik arşivine ve Vega'nın hafızasına kaydedildi (“grafik analizlerim”)" : ""}</div>`);
  } catch (e) { dropProg(); try { if (K.clFail?.(e)) return true; } catch { } K.add("a", `Grafiği yorumlayamadım: ${esc(String(e?.message || e).slice(0, 160))}`); } return true; }
/* Claude olmadan teknik analiz: canlı mumlardan trend, RSI, ATR, destek/direnç ve plan */
const IVS = [[/(^| )15 ?(dk|dakika)/, "15m", 6], [/(^| )(4 ?saat|4 ?sa\b|4h)/, "4h", 70], [/(^| )(1 ?saat|saatlik|1 ?sa\b|1h)/, "1h", 20], [/(gunluk|1 ?gun|1d)/, "1d", 300], [/(haftalik|1 ?hafta|1w)/, "1w", 1500]];
const rsiOf = (a, n = 14) => { let g = 0, l = 0; for (let i = a.length - n; i < a.length; i++) { const d = a[i] - a[i - 1]; if (d > 0) g += d; else l -= d; } return l ? 100 - 100 / (1 + g / l) : 100; };
async function localTA(coin, n) { const iv = IVS.find(x => x[0].test(n || "")) || IVS[1]; const d = await candles(coin, iv[1], iv[2]); if (d.length < 60) return `${esc(coin)} için yeterli mum alamadım (Hyperliquid'de olmayabilir).`;
  const cl = d.map(x => x.c), px = cl[cl.length - 1], e20 = ema(cl.slice(-80), 20), e50 = ema(cl.slice(-150), 50), e200 = cl.length >= 200 ? ema(cl.slice(-400), 200) : null, rsi = rsiOf(cl);
  let atr = 0; for (let i = d.length - 14; i < d.length; i++) atr += Math.max(d[i].h - d[i].l, Math.abs(d[i].h - d[i - 1].c), Math.abs(d[i].l - d[i - 1].c)); atr /= 14;
  const piv = []; for (let i = d.length - 120; i < d.length - 2; i++) { if (i < 2) continue; const w = d.slice(i - 2, i + 3); if (d[i].h === Math.max(...w.map(x => x.h))) piv.push(d[i].h); if (d[i].l === Math.min(...w.map(x => x.l))) piv.push(d[i].l); }
  const lv = []; piv.sort((a, b) => a - b).forEach(v => { const z = lv.find(q => Math.abs(q.v / v - 1) < atr / px * 0.8); if (z) { z.v = (z.v * z.n + v) / (z.n + 1); z.n++; } else lv.push({ v, n: 1 }); });
  const sup = lv.filter(z => z.v < px).sort((a, b) => b.v - a.v).slice(0, 3), res = lv.filter(z => z.v > px).sort((a, b) => a.v - b.v).slice(0, 3);
  const up = e20 > e50 && px > e50, dn = e20 < e50 && px < e50; const tw = up ? "yükseliş" : dn ? "düşüş" : "yatay"; const r20 = (px / cl[cl.length - 21] - 1) * 100;
  const hi = Math.max(...d.slice(-50).map(x => x.h)), lo = Math.min(...d.slice(-50).map(x => x.l)), pos = hi > lo ? (px - lo) / (hi - lo) * 100 : 50;
  const pat = []; if (up && pos > 85) pat.push("aralığın tepesine yakın: kırılım ya da geri çekilme bölgesi"); if (dn && pos < 15) pat.push("aralığın dibine yakın"); if (Math.abs(e20 / e50 - 1) < 0.003) pat.push("EMA20/50 kesişme bölgesi"); if (rsi > 70) pat.push("RSI aşırı alım"); if (rsi < 30) pat.push("RSI aşırı satım");
  const s1 = sup[0]?.v, r1 = res[0]?.v; const stop = up ? (s1 ? s1 - 0.5 * atr : px - 2 * atr) : dn ? (r1 ? r1 + 0.5 * atr : px + 2 * atr) : null; const risk = stop ? Math.abs(px - stop) : null;
  const plan = up ? `Trend yukarı: geri çekilmede ${s1 ? pxS(s1) : "EMA20"} civarı alım bölgesi, stop ${pxS(stop)} (${pctS((stop / px - 1) * 100)}), 1:2 hedef ${pxS(px + 2 * risk)}${r1 ? `, önce ${pxS(r1)} direncine dikkat` : ""}.`
    : dn ? `Trend aşağı: yükselişte ${r1 ? pxS(r1) : "EMA20"} civarı short bölgesi, stop ${pxS(stop)} (${pctS((stop / px - 1) * 100)}), 1:2 hedef ${pxS(px - 2 * risk)}${s1 ? `, önce ${pxS(s1)} desteğine dikkat` : ""}.`
    : `Yön yok: ${s1 ? pxS(s1) : "destek"} – ${r1 ? pxS(r1) : "direnç"} arasında bekle; kırılım yönünde, kapanış onayıyla işlem daha güvenli.`;
  return `📈 <b>Teknik analizim · ${esc(coin)} · ${iv[1]}</b> <span class="sub">(canlı Hyperliquid mumları, Claude'suz)</span><br>Fiyat <b>${pxS(px)} $</b> · trend <b>${tw}</b> · son 20 mum ${pctS(r20)} · RSI ${num(rsi, 0)} · ATR ${pxS(atr)} (%${num(atr / px * 100, 1)})<br>EMA20 ${pxS(e20)} · EMA50 ${pxS(e50)}${e200 ? ` · EMA200 ${pxS(e200)} (fiyat ${px > e200 ? "üstünde" : "altında"})` : ""} · 50 mumluk aralıkta %${num(pos, 0)} konumda${pat.length ? `<br><b>Gözlem:</b> ${pat.map(esc).join(", ")}` : ""}<br><b>Destek:</b> ${sup.map(z => pxS(z.v) + (z.n > 1 ? ` (${z.n} temas)` : "")).join(" · ") || "—"}<br><b>Direnç:</b> ${res.map(z => pxS(z.v) + (z.n > 1 ? ` (${z.n} temas)` : "")).join(" · ") || "—"}<br>▲ <b>Boğa:</b> ${r1 ? `${pxS(r1)} üstünde kapanış → ${res[1] ? pxS(res[1].v) : pxS(r1 + 2 * atr)}` : "zirve kırılımı"} · ▼ <b>Ayı:</b> ${s1 ? `${pxS(s1)} altında kapanış → ${sup[1] ? pxS(sup[1].v) : pxS(s1 - 2 * atr)}` : "dip kırılımı"}<br><b>Plan:</b> ${plan}<br><span class="sub">Zaman dilimi değiştir: “${esc(coin.toLowerCase())} 1 saatlik analiz”, “günlük analiz”. Yatırım tavsiyesi değildir.</span>`; }
const TAX = new Set(["TA", "RSI", "ATR", "EMA", "SMA", "MACD", "UTC", "AI", "OK", "TP", "SL", "PNL", "ETF", "ABD", "BIST", "TL", "USD"]);
const taCoin = (q, n) => { const c = coinIn(n); if (c) return c; const m = [...String(q).matchAll(/\b([A-Z][A-Z0-9]{1,7})\b/g)].map(x => x[1]).find(x => !TAX.has(x)); return m || null; };
/* 📷 düğmesi + yapıştırma */
const form = K.root?.querySelector(".cyin"); let fileIn = null;
if (form) { fileIn = document.createElement("input"); fileIn.type = "file"; fileIn.accept = "image/*,audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac"; fileIn.multiple = true; fileIn.hidden = true; form.appendChild(fileIn);
  const b = document.createElement("button"); b.type = "button"; b.className = "btn cymic"; b.title = "Fotoğraf ya da müzik gönder: grafikse analiz edip kaydeder, fotoğrafa sohbette bakar, ses dosyasını müzik depoma ekler"; b.setAttribute("aria-label", "Grafik fotoğrafı"); b.textContent = "📷";
  form.insertBefore(b, form.querySelector("button[type=submit]")); b.addEventListener("click", () => fileIn.click());
  fileIn.addEventListener("change", () => { const fs = [...(fileIn.files || [])]; fileIn.value = ""; if (!fs.length) return; if (fs.length > 10) PA.toast?.("En çok 10 görsel; ilk 10'unu gönderiyorum"); const note = (K.inp?.value || "").trim(); if (K.inp) K.inp.value = ""; chartImage(fs, note); });
  K.inp?.addEventListener("paste", e => { const its = [...(e.clipboardData?.items || [])].filter(i => /^image\//.test(i.type)); if (!its.length) return; e.preventDefault(); const note = (K.inp.value || "").trim(); K.inp.value = ""; chartImage(its.map(i => i.getAsFile()), note); }); }

/* ================= eylemler ================= */
K.ACTS.orc = v => { const [a, b] = String(v).split(":");
  if (a === "chart") { try { const s = b; PA.openAsset ? PA.openAsset({ k: "crypto", s, hl: s }) : K.answer(s + " grafiği"); } catch { } return; }
  if (a === "acc") return K.add("a", accHtml());
  if (a === "radio" && b === "off") { O.radio.on = false; save(); try { PA.cyraStop?.(); } catch { } return K.add("a", "📻 Radyoyu kapattım."); }
  if (a === "photo") return fileIn?.click(); };

/* ================= komutlar ================= */
const COINW = { bitcoin: "BTC", btc: "BTC", eth: "ETH", ethereum: "ETH", ether: "ETH", sol: "SOL", solana: "SOL", hype: "HYPE", hyperliquid: "HYPE" };
const coinIn = n => { for (const w of n.split(" ")) if (COINW[w]) return COINW[w]; return null; };
K.HOOKS.unshift(async (q, n) => { try {
  /* radyo */
  /* v348: düz "radyo aç / kral fm aç" müzik radyosudur (cyraradio.js); buraya yalnızca piyasa radyosu */
  if (/\bradyo/.test(n) && (/(piyasa|cyra|borsa|kripto) radyo/.test(n) || /(\d+) ?(dakika|dk)/.test(n) || /(yayin yap|tek yayin|bir yayin)/.test(n) || (O.radio.on && /(kapat|durdur|sus\b|bitir|istemiyorum|durum|acik mi)/.test(n) && !PA.cyraRadio?.playing?.()))) { const R = O.radio, mm = n.match(/(\d+) ?(dakika|dk)/);
    if (mm) { R.min = Math.max(5, Math.min(120, +mm[1])); save(); if (!/\b(ac|baslat|calistir)\b/.test(n)) return out(`📻 Radyo artık ${R.min} dakikada bir yayın yapacak.`); }
    if (/(kapat|durdur|sus|bitir|istemiyorum)/.test(n)) { R.on = false; save(); try { PA.cyraStop?.(); } catch { } return out("📻 Radyoyu kapattım."); }
    if (/(durum|acik mi|nasil)/.test(n) && !/(ac\b|baslat)/.test(n)) return out(`📻 Radyo ${R.on ? `açık, ${R.min} dakikada bir; son yayın ${R.last ? utc(R.last) : "—"}` : "kapalı"}.`);
    if (/(simdi|yayin yap|tek yayin|bir yayin)/.test(n) && !/(ac\b|baslat)/.test(n)) { await segment(true); return true; }
    if (!/\b(ac|acar misin|baslat|calistir|dinle|dinlet|yayina basla)\b/.test(n) || /(cal\b|fm\b|nedir|ne demek)/.test(n)) return false;
    R.on = true; save(); try { PA.cyraBg?.prime?.(); } catch { } K.add("a", `📻 <b>Cyra Radyo açıldı${nm()}.</b> ${R.min} dakikada bir kısa sesli yayın yapacağım: fiyatlar, hareket edenler, yeni haberler, sinyaller, tahminim ve pozisyonların. Müzik çalıyorsa yayında kısılır. Kapatmak için “radyoyu kapat”.${st.bg === false ? "<br><span class=\"sub\">Arka plan izni kapalı: uygulama arka plandayken yayın durur (“arka planda da çalış”).</span>" : ""}`); await segment(true); return true; }
  /* Claude'suz teknik analiz: "btc 4 saatlik analiz", "eth grafiğini yorumla", "sol teknik analiz" */
  if (/(teknik analiz|analiz et|analizi|analiz\b|grafigini yorumla|grafigi yorumla|destek direnc|destek ve direnc)/.test(n) && !/(foto|resim|ekran goruntu|haber|portfoy|sekme|ekran)/.test(n)) { const c = taCoin(q, n); if (c) { const tryC = (await ctx())[c] ? c : (await ctx())["k" + c] ? "k" + c : c; return out(await localTA(tryC, n)); } }
  /* grafik fotoğrafı */
  if (/(grafik|chart)/.test(n) && /(foto|resim|ekran goruntu|gorsel|screenshot|yorumla)/.test(n) && !/(ac\b|goster)$/.test(n)) return out(`📷 Grafiğin ekran görüntüsünü gönder${nm()}, yorumlayayım: mesaj kutusunun yanındaki 📷 düğmesine dokun (ya da görüntüyü yapıştır). İstersen önce kutuya bir not yaz (ör. “4 saatlik, long düşünüyorum”). ${K.act ? K.act("📷 Fotoğraf seç", "orc:photo:1") : ""}`);
  /* X radar hesapları */
  if (/radar/.test(n) && /(hesa[bp]|x\b|twitter)/.test(n)) { const hs = [...String(q).matchAll(/@?([A-Za-z0-9_]{2,15})\b/g)].map(m => m[1]).filter(h => /@/.test(q) ? q.includes("@" + h) : false);
    if (/(ekle|takip et)/.test(n) && hs.length) { hs.forEach(h => { if (!O.xr.some(x => x.toLowerCase() === h.toLowerCase())) O.xr.push(h); }); save(); xri = O.xr.length - hs.length; return out(`📡 Radara ekledim: ${hs.map(h => "@" + esc(h)).join(", ")}. Sırayla okuyup yatırım turu ve yeni proje paylaşımlarını radara katacağım.`); }
    if (/(sil|cikar|kaldir)/.test(n) && hs.length) { O.xr = O.xr.filter(x => !hs.some(h => h.toLowerCase() === x.toLowerCase())); save(); return out(`Radardan çıkardım: ${hs.map(h => "@" + esc(h)).join(", ")}.`); }
    if (/(ekle|sil|cikar)/.test(n)) return out("Hesabı @ ile yaz: “radar hesabı ekle @HesapAdi” ya da “radar hesabı sil @HesapAdi”.");
    return out(`📡 <b>X radar hesapların</b>: ${O.xr.map(h => `<a href="https://x.com/${encodeURIComponent(h)}" target="_blank" rel="noopener">@${esc(h)}</a>${O.xok[h] ? (O.xok[h].err ? " <span class=\"sub\">(okunamadı)</span>" : ` <span class="sub">(${O.xok[h].n} yeni, ${ago(O.xok[h].at)})</span>`) : ""}`).join(", ") || "yok"}<br><span class="sub">Ekle: “radar hesabı ekle @HesapAdi”. X, girişsiz okumayı sık sık engelliyor; okunamayan hesabın bağlantısına dokunup X'te bakabilirsin. Liste yalnızca bu cihazda.</span>`); }
  /* yatırım turları */
  if (/(yatirim tur|fonlama tur|funding round|\braise|seed tur|yeni proje|yeni girisim|startup|girisim|airdrop aday|kasilacak|kasacak|erken proje|yeni projeler)/.test(n) && !/(oran|alarm|haber ver|uyar|tara|asiri|yillik|gecince|olunca)/.test(n)) {
    if (/bildir/.test(n) && /\b(ac|kapat)\b/.test(n)) { O.fundNtf = !/kapat/.test(n); save(); return out(`Yeni yatırım turu bildirimini ${O.fundNtf ? "açtım" : "kapattım"}.`); }
    return out(await fundHtml(/(airdrop|kasilacak|kasacak|aday|erken)/.test(n) ? "aday" : "")); }
  /* tahmin defteri */
  if (/(isabet|tahminlerin ne kadar|kac tahmin tuttu|tutturdun)/.test(n)) { await scorePreds(); return out(accHtml()); }
  if (/(tahmin|ongoru defter|yarin ne olur|yukselir mi|duser mi|ne olacak|yonu ne)/.test(n) && !/(haber|portfoy|pozisyon|olursa|duserse|cikarsa|yukselirse|gelirse|puan|metric|metrik|tge)/.test(n)) { const c = coinIn(n) || (() => { const m = q.match(/\b([A-Z]{2,8})\b/); return m ? m[1] : null; })(); return out(await predHtml(c && !PCOINS.includes(c) ? c : (c || null))); }
  /* akış, anlatılar, öngörü */
  if (/^akis(i|in|ini)?$|^akisin ne|(cyra akisi|^sinyaller|cyra sinyal|sinyal akisi|\balfa\b(?! .*cal)|\balpha\b(?! .*cal)|aixbt|ne trend|trend olan|trendde|gundemdeki coin|konusulan coin)/.test(n)) return out(await feedHtml());
  if (/\banlatilar(i|in|da)?\b|narratives?|hangi konular? (gundemde|konusuluyor|isiniyor)|gundemdeki anlati/.test(n)) return out(await narrHtml());
  if (/sinyal bildirim/.test(n) && /(ac|kapat)/.test(n)) { O.sigNtf = !/kapat/.test(n); save(); return out(`Güçlü sinyal bildirimini ${O.sigNtf ? "açtım" : "kapattım"}.`); }
  if (/(haber|bloomberg|reuters|gundem)/.test(n) && /(ongoru|yorumla|etkisi|ne anlama|ne demek|fiyatlar|analiz)/.test(n)) {
    if (/claude/.test(n) || st.cl) return out(await outlookClaude(coinIn(n))); return out(await outlook(coinIn(n))); }
  return false; } catch (e) { return out(`Bunu yaparken bir sorun çıktı${nm()}: ${esc(String(e?.message || e).slice(0, 120))}`); } });

/* ================= arka plan döngüleri ================= */
let tick = 0;
setTimeout(function loop() { (async () => { tick++; if (!vis()) return;
  if (O.radio.on && PA.cyraAudioOk?.() && Date.now() - O.radio.last >= O.radio.min * 6e4 && !(PA.cyraAnySpeaking || PA.cyraSpeaking)?.()) await segment(false);
  if (tick % 4 === 1) { await withT(predictAll(), 90e3); await withT(scorePreds(), 60e3); }
  if (tick % 10 === 2) { const A = await withT(analyze(), 40e3); if (A) await withT(trackEvents(A.L), 30e3); await withT(signals(true), 30e3); }
  if (tick % 20 === 13) await withT(xRadar(), 50e3);
  if (tick % 20 === 3) { await withT(funding(false), 40e3); const fr = O.fund.filter(f => !O.fundSeen[f.id]); if (O.fundNtf) for (const f of fr.filter(f => f.sc >= 6 && Date.now() - f.t < 6 * 36e5).slice(0, 3)) {
      if (O.fundSeen[f.id]) continue; O.fundSeen[f.id] = Date.now(); badge(); K.add("a", "🌱 <b>Yeni yatırım turu</b><br>" + fundRow(f));
      try { PA.notify?.("cyra-fund-" + f.id, "Cyra · yeni yatırım turu", `${f.name}${f.amt ? " · " + num(f.amt / 1e6, 0) + " Mn $" : ""} · airdrop puanı ${num(f.sc, 1)}/10`, 1); } catch { } }
    Object.keys(O.fundSeen).forEach(k => Date.now() - O.fundSeen[k] > 30 * 864e5 && delete O.fundSeen[k]); save(); }
})().catch(() => { }).finally(() => setTimeout(loop, 30e3)); }, 25e3);

/* ================= ayarlar ================= */
try { K.EXTRA.push(() => `<div class="cyrow"><b>Kâhin</b></div>
  <label class="cyrow"><input type="checkbox" data-cyorc="radio" ${O.radio.on ? "checked" : ""}> Piyasa radyosu: <select data-cyorc="rmin">${[5, 10, 15, 30, 60].map(v => `<option value="${v}" ${O.radio.min === v ? "selected" : ""}>${v} dk</option>`).join("")}</select>'da bir sesli yayın</label>
  <label class="cyrow"><input type="checkbox" data-cyorc="fund" ${O.fundNtf ? "checked" : ""}> Yeni yatırım turu bildirimi (airdrop adayı puanı ≥ 6)</label>
  <label class="cyrow"><input type="checkbox" data-cyorc="sig" ${O.sigNtf ? "checked" : ""}> Güçlü Cyra akışı sinyalinde bildirim</label>
  <div class="cyrow sub">Tahmin defteri: ${stats(O.pr).com ? `%${num(stats(O.pr).acc, 0)} isabet (${stats(O.pr).com} tahmin)` : "henüz puanlanan yok"} · yön eşiği %${O.thr}</div>`);
  document.addEventListener("change", e => { const t = e.target, k = t?.getAttribute?.("data-cyorc"); if (!k) return;
    if (k === "radio") { O.radio.on = t.checked; if (t.checked) { O.radio.last = 0; try { PA.cyraBg?.prime?.(); } catch { } } } if (k === "rmin") O.radio.min = +t.value || 15; if (k === "fund") O.fundNtf = t.checked; if (k === "sig") O.sigNtf = t.checked; save(); }); } catch { }

/* ================= Claude araçları ================= */
if (K.XT) { const OB = (p, r = []) => ({ type: "object", properties: p, required: r }); const txt = h => plain(h).slice(0, 6000);
  K.XT.tools.push(
    { name: "news_outlook", description: "Son haberlerden (Son dakika, Bloomberg, Reuters, CoinDesk, The Block, Decrypt, X) olay türü, beklenen etki ve Cyra'nın ölçtüğü geçmiş fiyat tepkileriyle öngörü. coin verilirse ona odaklanır.", input_schema: OB({ coin: { type: "string" } }) },
    { name: "cyra_signals", description: "Cyra akışı: haber/X bahis artışı, fiyat, fonlama ve hacimden çıkan güncel coin sinyalleri ve anlatılar.", input_schema: OB({}) },
    { name: "forecasts", description: "Cyra'nın tahmin defteri: BTC/ETH/SOL/HYPE 24 saatlik yön tahminleri, güven ve geçmiş isabet oranı.", input_schema: OB({ coin: { type: "string" } }) },
    { name: "funding_rounds", description: "Yeni kripto proje/girişim yatırım turları (tutar, aşama, yatırımcılar) ve airdrop adayı puanı.", input_schema: OB({ candidates_only: { type: "boolean" } }) },
    { name: "radio", description: "Piyasa radyosunu aç/kapat ya da hemen bir yayın yap.", input_schema: OB({ action: { type: "string", enum: ["on", "off", "now"] }, minutes: { type: "number" } }, ["action"]) });
  Object.assign(K.XT.run, {
    news_outlook: async a => ({ sonuc: txt(await outlook(a.coin ? String(a.coin).toUpperCase() : null)) }),
    cyra_signals: async () => ({ akis: txt(await feedHtml()), anlatilar: txt(await narrHtml()) }),
    forecasts: async a => ({ defter: txt(await predHtml(a.coin ? String(a.coin).toUpperCase() : null)), isabet: txt(accHtml()) }),
    funding_rounds: async a => ({ sonuc: txt(await fundHtml(a.candidates_only ? "aday" : "")) }),
    radio: async a => { if (a.minutes > 0) O.radio.min = Math.max(5, Math.min(120, a.minutes)); if (a.action === "off") { O.radio.on = false; save(); return { radyo: "kapalı" }; } if (a.action === "on") O.radio.on = true; save(); segment(true); return { radyo: O.radio.on ? "açık" : "tek yayın", dakika: O.radio.min }; } });
  Object.assign(K.XT.stat, { news_outlook: "haberleri tartıyorum", cyra_signals: "akışı tarıyorum", forecasts: "tahmin defterime bakıyorum", funding_rounds: "yatırım turlarına bakıyorum", radio: "radyoyu ayarlıyorum" }); }

PA.cyraOracle = { analyze, outlook, outlookClaude, signals, feedHtml, narrHtml, predictAll, scorePreds, predHtml, accHtml, backtest, combine, features, funding, fundHtml, parseFund, segment, chartImage, news, O };
})();
