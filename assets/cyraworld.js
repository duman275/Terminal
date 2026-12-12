/* Cyra dünyası (yalnızca sahibin cihazında, cyralive.js'den sonra; PA.cyraFind, PA.cyraMood):
   1) Varlık tanıma: Hyperliquid ana borsa + TÜM yan borsalar (trade.xyz, EntropyIO, Paragon, Kinetiq…; hisse, emtia, endeks, halka arz öncesi),
      BIST (629 şirket), ABD hisseleri, perp DEX tokenları (TGE durumu uygulamanın verisinden), CoinGecko araması. Fiyat, ne olduğu, grafiği açma.
   2) Genel piyasa havası (kripto, ABD/emtia, BIST, korku endeksi, fonlama, haber tonu, günlük görüş) + Panel'de "Cyra · piyasa nabzı" kartı.
   3) Haftalık sesli değerlendirme (Pazar 18:00 sonrası), 4) işlem öncesi ders ve ruh hâli hatırlatıcı, 5) ruh hâli takibi, 6) İngilizce sorular.
   Hepsi cihazda; kişisel kayıtlar yalnızca localStorage "pa-cyra". Emir vermez. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { esc } = PA, st = K.st, norm = K.norm, M = PA.M;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fP = x => x == null || !isFinite(x) ? "—" : x >= 1000 ? PA.num(x, 0) : x >= 1 ? PA.num(x, 2) : x >= 0.01 ? PA.num(x, 4) : PA.num(x, 6);
const pc = v => v == null || !isFinite(v) ? "—" : (v >= 0 ? "+" : "−") + PA.num(Math.abs(v), 2) + "%";
const cl = v => v == null ? "" : v >= 0 ? "up" : "dn";
const act = (l, v) => `<button type="button" class="btn sm cyact" data-cya="${esc(v)}">${esc(l)}</button>`;
const chip = (l, q) => `<button type="button" class="btn sm cyact" data-cyq="${esc(q)}">${esc(l)}</button>`;
const strip = h => String(h || "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const say = (t, priv = false) => { try { if (st.voice !== "kapali" && !document.hidden) PA.cyraSay?.([{ t, p: priv }]); } catch { } };
const localDay = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
const post = b => PA.getJSON("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
const withT = (p, ms) => Promise.race([p, sleep(ms).then(() => null)]);

/* ================= 1) VARLIK TANIMA ================= */
const DEXN = { "": "Hyperliquid", xyz: "trade.xyz", io: "EntropyIO", para: "Paragon", km: "Kinetiq Markets", mkts: "Kinetiq Markets", flx: "Felix", vntl: "Ventuals", hyna: "HyENA", cash: "dreamcash", abcd: "ABCDEx" };
const DEXW = { xyz: /(trade ?xyz|tradexyz|\bxyz\b)/, io: /(entrop|\bio\b)/, para: /(paragon|\bpara\b)/, km: /kinetiq/, mkts: /kinetiq/ };
/* ad → sembol (Hyperliquid'de geçen); halka arz öncesi şirketler not ile */
const ALIAS = { thy: ["THYAO"], "turk hava yollari": ["THYAO"], anthropic: ["ANT", "ANTH"], openai: ["OAI", "OPENAI"], spacex: ["SPCX", "SPACEX"], samsung: ["SMSN"], tencent: ["TENCENT", "TCNT"], xiaomi: ["XIAOMI"], altin: ["GOLD"], gold: ["GOLD"], gumus: ["SILVER"], silver: ["SILVER"], petrol: ["CL", "BRENTOIL"], brent: ["BRENTOIL"], wti: ["CL"], nasdaq: ["XYZ100"], sp500: ["SP500"], "s&p": ["SP500"], dxy: ["DXY"], "dolar endeksi": ["DXY"], yen: ["JPY"], euro: ["EUR"], sterlin: ["GBP"], bakir: ["COPPER"], dogalgaz: ["NATGAS"], uranyum: ["URANIUM"], platin: ["PLATINUM"], paladyum: ["PALLADIUM"], nikkei: ["JP225"], kospi: ["KR200"], nifty: ["NIFTY"], ibovespa: ["IBOV"], bugday: ["WHEAT"], misir: ["CORN"], vix: ["VIX"], nvidia: ["NVDA"], tesla: ["TSLA"], apple: ["AAPL"], microsoft: ["MSFT"], google: ["GOOGL"], alphabet: ["GOOGL"], amazon: ["AMZN"], netflix: ["NFLX"], broadcom: ["AVGO"], robinhood: ["HOOD"], coinbase: ["COIN"], microstrategy: ["MSTR"], circle: ["CRCL"], palantir: ["PLTR"], intel: ["INTC"], micron: ["MU"], tsmc: ["TSM"], hynix: ["SKHX"], softbank: ["SOFTBANK"], oracle: ["ORCL"], alibaba: ["BABA"], extended: ["XTEN"], lighter: ["LIT"], variational: ["VAR"], hyperliquid: ["HYPE"], bitcoin: ["BTC"], ethereum: ["ETH"], solana: ["SOL"] };
const PREIPO = { ANT: "Anthropic", ANTH: "Anthropic", OAI: "OpenAI", OPENAI: "OpenAI", SPCX: "SpaceX", SPACEX: "SpaceX" };
const STOPW = new Set(("ne nedir neydi kac kaca nasil ve ile icin gibi bu su o bir iki ben bana sen beni bende mi mu mı mü var yok mu acaba simdi su an bugun dun yarin son hangi neden niye cyra hey lutfen sekme " +
  "fiyat fiyati fiyatini fiyatlari fiyatina grafik grafigi grafigini grafiginde chart ac acar acsana goster gosterir getir bak bakar durum durumu hisse hissesi hissesini hissesinin hisseleri hisselerini kontrat kontrati perp borsa borsada borsasi " +
  "bist abd amerikan turk kripto coin coini token tokeni piyasa piyasasi piyasada listede listeli listelendi tge yapti yapmis premarket on piyasa ne kadar deger degeri bilgi hakkinda anlat anlatir mi oldu olur gibi da de ki ama fakat " +
  "price chart open show what is the of how much stock about tell me info peki onun bunun sunun ayni oynadi oynamis degisti degisim kadar soyle soyler misin bakalim lazim istiyorum merak ediyorum").split(" "));
const SUF = /(nin|nın|nun|nün|in|ın|un|ün|ini|ını|unu|ünü|yi|yı|yu|yü|i|ı|u|ü|e|a|ye|ya|de|da|te|ta|den|dan|ten|tan|nden|ndan|si|sı|su|sü|sini|sını|ye|le|la)$/;
const IDX = { at: 0, p: null, hl: new Map(), dexes: [] };
/* v367: eski dizin varsa hemen onu döndür, yenisini arkada kur (her 10 dk'da soruyu borsa listesini indirmek için bekletmesin) */
async function hlIndex(force) {
  if (IDX.p && !force && Date.now() - IDX.at < 10 * 60e3) return IDX.p;
  if (IDX.hl.size && !force && !IDX.bg) { IDX.bg = 1; IDX.at = Date.now(); build().finally(() => { IDX.bg = 0; }); return IDX.hl; }
  IDX.at = Date.now(); return build(); }
function build() { const P = (async () => { const map = new Map(); let dx = [];
    try { dx = (await post({ type: "perpDexs" }) || []).filter(Boolean).map(d => d.name).slice(0, 20); } catch { }
    const all = await Promise.all(["", ...dx].map(d => withT(PA.hlCtx(d, 60e3).catch(() => null), 9000).then(r => [d, r])));
    for (const [d, r] of all) { const [meta, ctx] = r || []; (meta?.universe || []).forEach((u, i) => { if (u.isDelisted) return;
        let base = u.name.includes(":") ? u.name.split(":")[1] : u.name, mult = 1; if (!d && /^k[A-Z]/.test(base)) { base = base.slice(1); mult = 1000; }
        const key = base.toUpperCase(), c = ctx?.[i] || {}; const e = { dex: d, name: u.name, base: key, mult, maxLev: u.maxLeverage, c };
        (map.get(key) || map.set(key, []).get(key)).push(e); }); }
    if (map.size) { IDX.hl = map; IDX.dexes = dx; } return IDX.hl; })();
  if (!IDX.hl.size || !IDX.p) IDX.p = P; P.then(() => { IDX.p = Promise.resolve(IDX.hl); }); return P; }
/* BIST listesi: başarısızsa 5 dk tekrar bekletme */
let bistFail = 0; const bistLoad = async ms => { if (M.bist) return; if (Date.now() - bistFail < 5 * 60e3) return; try { await withT(PA.loadBist?.(), ms); } catch { } if (!M.bist) bistFail = Date.now(); };
/* Cyra açılınca dizinleri önceden ısıt */
setTimeout(() => { hlIndex().catch(() => { }); bistLoad(15000); }, 1000);
const ctxOf = async e => { try { const [meta, ctx] = await PA.hlCtx(e.dex, 15e3); const i = (meta?.universe || []).findIndex(u => u.name === e.name); if (i >= 0) return ctx[i]; } catch { } return e.c; };
const hlNum = (e, c) => { const px = +(c.midPx || c.markPx) / e.mult, pv = +c.prevDayPx / e.mult; return { px, ch: pv ? (px / pv - 1) * 100 : null, vol: +c.dayNtlVlm || 0, oi: (+c.openInterest || 0) * px * e.mult, fund: +c.funding || 0 }; };
function tokens(q) {
  const raw = String(q || "").replace(/[’`]/g, "'"); const out = [];
  for (const w of raw.split(/[^A-Za-z0-9ÇĞİÖŞÜçğıöşü:&'.]+/)) { if (!w) continue; const head = w.split("'")[0].replace(/\.+$/, ""); if (!head) continue;
    const n = norm(head).replace(/[^a-z0-9:&.]/g, ""); if (!n || STOPW.has(n)) continue;
    const up = /^[A-Z0-9:.]{2,}$/.test(head) || /^[a-z]+:[A-Za-z0-9]+$/.test(head);
    out.push({ n, up, raw: head }); if (!up && n.length >= 5 && !ALIAS[n]) { const s = n.replace(SUF, ""); if (s !== n && s.length >= 3 && !STOPW.has(s)) out.push({ n: s, up: false, raw: s, sfx: true }); } }
  return out; }
/* sorgudan en iyi varlığı bulur: {kind: hl|bist|us|cg, sym, ...} */
/* BIST ad dizini + sesli harf okunuşu + yazım hatası (v364) */
const GEN = new Set("turk turkiye anadolu sanayi ticaret holding yatirim yatirimlari grup grubu enerji gida insaat uretim hizmetleri anonim sirketi as a.s ve teknoloji teknolojileri gayrimenkul gyo finansal kiralama sigorta banka bankasi elektrik madencilik tekstil kimya cam celik demir".split(" "));
let BIDX = null;
function bistIdx(B) { if (BIDX && BIDX.B === B) return BIDX; const L = [], first = new Map();
  for (const [sym, c] of Object.entries(B)) { const w = norm(c.name || "").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean); if (!w.length) continue; L.push({ sym, c, w }); first.set(w[0], (first.get(w[0]) || 0) + 1); }
  return BIDX = { B, L, first }; }
/* şirket adının ilk sözcüğü olan sıradan sözcükler: tek başına hisse sayılmaz ("saat kaç", "yeni haber") */
/* v419: yazım hatası tahmininde hisse/coin sanılmayacak sıradan sözcükler ("akşam" → AKSA, "korku" → KORU olmasın) */
const NOFUZ = new Set("aksam sabah ogle gece ozet ozeti korku endeks endeksi haber haberi hava radar sinyal erken durum durumu oran orani fiyat analiz grafik karne ders dersler alarm plan plani rapor sorum sorun soru nobet bulten gundem trend puan puani risk kar zarar bakim gorev ikisi hepsi bugun yarin hafta ayin yilin piyasa borsa kripto coin hisse ekonomi siyaset sohbet konus konusun muzik radyo sarki liste listem dinle ses sesli oku okur yaz yorum fikir gorus strateji vade kisa orta uzun".split(" "));
const COMMON = new Set("saat yeni dunya bak bati bayrak beyaz big birlik bizim deniz denge destek dogu emek gelecek hareket kent kuzey mavi park saray say ufuk trend smart quick best info link hub gate flap platform dinamik formul kristal marka merit onur servet yukselen ulusal indeks do z t. ic iz sun sur tab tat lila gen ekim efor edip akin can can2 duran sok bor ray elite alfa beta atlas arena galata bulls turkiye avrupa akdeniz marmara bursa kayseri usak nigde afyon trabzon anatolia dogan halk ziraat ofis lokman prizma rainbow viking penguen vera mia golda casa ceo cem best mercan kron koza horoz armada artemis atlantis cosmos fade forte frigo lila odine orma papilon segmen sekuro silverline suwen tek-art ucay visne yaprak yigit zeray hat-san sa-ra san-el f-m e-data coca-cola".split(" "));
const wEq = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) <= 3);
function nameHits(qw, B, strong) { const X = bistIdx(B), out = [];
  for (const it of X.L) { const w = it.w; for (let i = 0; i < qw.length; i++) { if (!wEq(qw[i], w[0])) continue; let k = 1; while (k < w.length && i + k < qw.length && wEq(qw[i + k], w[k])) k++;
      const uniq = X.first.get(w[0]) === 1, gen = GEN.has(w[0]);
      let sc = 0; if (k >= 3 || (k === 2 && !(gen && GEN.has(w[1])))) sc = 146 + k; else if (k === 1 && !gen && uniq && w[0].length >= 3 && (strong === 2 || (strong && !COMMON.has(w[0])))) sc = w.length === 1 ? 140 : 118;
      if (sc) out.push({ sc, sym: it.sym, co: it.c }); break; } }
  return out; }
const LET = { a: "a", be: "b", ce: "c", ci: "c", de: "d", e: "e", fe: "f", ge: "g", he: "h", i: "i", je: "j", ke: "k", ka: "k", le: "l", me: "m", ne: "n", o: "o", pe: "p", re: "r", se: "s", te: "t", u: "u", ve: "v", ye: "y", ze: "z", ha: "h" };
function lev(a, b) { if (Math.abs(a.length - b.length) > 1) return 9; const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; }
async function find(q, opt = {}) {
  const n = norm(q), wantStock = /(hisse|stock|bist|borsa istanbul|\bthy|\btl\b|lira)/.test(n), wantBist = /(bist|borsa istanbul|\btl\b|lira|turk hisse)/.test(n);
  const dexPref = Object.keys(DEXW).find(d => DEXW[d].test(n));
  const wt = IDX.hl.size ? 1500 : opt.cg ? 8000 : 1500; await withT(hlIndex(), wt); await bistLoad(M.bist ? 0 : wt);
  const B = M.bist?.companies || {}, US = (M.markets?.stocks?.us || []), PERPS = M.markets?.perps || [];
  const C = []; const add = (sc, o) => C.push({ sc, ...o });
  const toks = tokens(q); const al = Object.keys(ALIAS).filter(a => (" " + n).includes(" " + a));
  for (const a of al) for (const s of ALIAS[a]) toks.push({ n: s.toLowerCase(), up: true, raw: s, alias: a });
  for (const t of toks) { const U = t.n.toUpperCase(); if (U.length < 2 || (U.length < 3 && !t.up)) continue;
    if (U.includes(":")) { const [d, b] = U.split(":"); for (const e of IDX.hl.get(b) || []) if (e.dex.toUpperCase() === d) add(200, { kind: "hl", e }); continue; }
    for (const e of IDX.hl.get(U) || []) { let sc = e.dex ? 90 : 100; if (dexPref && (e.dex === dexPref || (dexPref === "km" && e.dex === "mkts"))) sc = 130; if (wantBist) sc -= 30; sc += Math.min(9, Math.log10(1 + (+e.c?.dayNtlVlm || 0))); if (t.alias) sc += 25; if (t.sfx) sc -= 25; add(sc, { kind: "hl", e }); }
    const bu = U.replace(/\.IS$/, ""); if (B[bu]) add(wantBist ? 150 : wantStock ? 105 : 95, { kind: "bist", sym: bu, co: B[bu] });
    const us = US.find(s => s.sym.replace(/^\^/, "").toUpperCase() === U); if (us) add(85, { kind: "us", sym: us.sym, s: us });
    const pp = PERPS.find(p => p.symbol && p.symbol.toUpperCase() === U); if (pp) add(70, { kind: "perp", p: pp });
    if (t.n.length >= 4 && !t.up) { const pn = PERPS.find(p => norm(p.name) === t.n); if (pn) add(pn.symbol ? 60 : 88, { kind: "perp", p: pn });
      if (wantStock || wantBist || t.n.length >= 5) { const hit = Object.entries(B).find(([, c]) => norm(c.name).split(/\s+/)[0] === t.n); if (hit) add(wantBist ? 140 : 75, { kind: "bist", sym: hit[0], co: hit[1] }); } } }
  /* şirket adıyla ("yeo teknoloji", "türk hava yolları") */
  const qw = n.replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean), qws = qw.filter(w => !STOPW.has(w));
  for (const h of nameHits(qw, B, wantStock || wantBist ? 2 : qws.length === 1 ? 1 : 0)) add(h.sc + (wantBist ? 6 : 0), { kind: "bist", sym: h.sym, co: h.co });
  /* sesle harf harf ("ye o te ke") ya da bölünmüş ("yeo tk") sembol */
  const SPK = [];
  if (!C.some(x => x.sc >= 140)) { const parts = qw.filter(w => (!STOPW.has(w) || LET[w]) && !NOFUZ.has(w));
    for (let i = 0; i < parts.length; i++) for (let j = i + 2; j <= Math.min(parts.length, i + 6); j++) { const seg = parts.slice(i, j);
      let vs = [seg.join("")]; if (seg.every(w => LET[w])) { let o = [""]; for (const w of seg) o = o.flatMap(x => w.length === 2 && LET[w] !== w ? [x + LET[w], x + w] : [x + LET[w]]); vs = vs.concat(o); }
      for (const s of new Set(vs)) { if (s.length < 3 || s.length > 6) continue; const U = s.toUpperCase();
        if (B[U]) add(wantBist || wantStock ? 145 : 120, { kind: "bist", sym: U, co: B[U] }); for (const e of IDX.hl.get(U) || []) add(e.dex ? 108 : 118, { kind: "hl", e });
        if (U.length >= 4) SPK.push(U); } }
    if (!C.length) for (const U of new Set(SPK)) { const bc = Object.keys(B).filter(x => lev(x, U) === 1); if (bc.length === 1) add(114, { kind: "bist", sym: bc[0], co: B[bc[0]], guess: U.toLowerCase() }); } }
  /* yazım hatası: 4–6 harfli sözcük, BIST sembolüne ya da Hyperliquid coinine 1 harf uzak (tek aday) */
  if (!C.length) { for (const w of qws) { if (w.length < 4 || w.length > 6 || NOFUZ.has(w)) continue; const U = w.toUpperCase();
      const bc = Object.keys(B).filter(x => lev(x, U) === 1), hc = [...IDX.hl.keys()].filter(x => x.length >= 4 && lev(x, U) === 1);
      if (bc.length + hc.length === 1) { if (bc[0]) add(112, { kind: "bist", sym: bc[0], co: B[bc[0]], guess: w }); else for (const e of IDX.hl.get(hc[0]) || []) add(e.dex ? 100 : 110, { kind: "hl", e, guess: w }); } } }
  C.sort((a, b) => b.sc - a.sc);
  let best = C[0] || null;
  if (best?.kind === "perp") { const s = best.p.symbol?.toUpperCase(); const h = s && (IDX.hl.get(s) || [])[0]; if (h) best = { sc: best.sc, kind: "hl", e: h, perp: best.p }; }
  if (best?.kind === "hl") best.perp = best.perp || PERPS.find(p => p.symbol && p.symbol.toUpperCase() === best.e.base);
  if (!best && opt.cg !== false) { const t = toks.find(x => !x.alias && x.n.length >= 2 && (x.up || /(coin|token|kripto|crypto)/.test(n))); if (t) best = await cgFind(t.n); }
  if (best) best.alts = C.filter(x => x !== best && x.kind === "hl" && x.e !== best.e && x.e?.base === best.e?.base).map(x => x.e).slice(0, 4);
  return best; }
async function cgFind(t) { try { const d = await withT(PA.getJSON("https://api.coingecko.com/api/v3/search?query=" + encodeURIComponent(t)), 8000);
    const cs = d?.coins || []; const c = cs.find(x => x.symbol?.toLowerCase() === t) || cs.find(x => norm(x.name) === t) || null; if (!c) return null;
    const p = await withT(PA.getJSON(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(c.id)}&vs_currencies=usd&include_24hr_change=true&include_market_cap=true`), 8000);
    const x = p?.[c.id] || {}; return { kind: "cg", sym: c.symbol.toUpperCase(), name: c.name, id: c.id, rank: c.market_cap_rank, px: x.usd, ch: x.usd_24h_change, mc: x.usd_market_cap }; } catch { return null; } }
/* ayrıntı (Claude aracı ve yerel yanıt için tek kaynak) */
async function describe(r) {
  if (!r) return null;
  if (r.kind === "hl") { const e = r.e, c = await ctxOf(e), v = hlNum(e, c); const isStock = !!e.dex && !/^(BTC|ETH|SOL|HYPE|XRP|DOGE|VAR|LIT|TOTAL2|OTHERS|BTCD|HYPE2)$/.test(e.base);
    return { tur: e.dex ? "Hyperliquid yan borsa (HIP-3) perp" : "Hyperliquid ana borsa perp", borsa: DEXN[e.dex] ?? e.dex, kontrat: e.name, sembol: e.base, ad: PREIPO[e.base] || null,
      not: PREIPO[e.base] ? `${PREIPO[e.base]} halka açık değil; bu kontrat şirket değerlemesine dayalı sentetik (halka arz öncesi) bir perp, fiyat borsanın oracle'ından gelir.` : isStock ? "Hisse/emtia/endeks fiyatını izleyen sentetik perp (RWA); gerçek hisse değil." : null,
      fiyat: v.px, degisim24s: v.ch, hacim24s: v.vol, acikPozisyonUsd: v.oi, fonlamaSaatlik: v.fund, maksKaldirac: e.maxLev,
      tge: r.perp ? { proje: r.perp.name, tgeYapti: !!r.perp.tge, token: r.perp.symbol || null } : undefined,
      digerBorsalar: (r.alts || []).map(a => ({ kontrat: a.name, borsa: DEXN[a.dex] ?? a.dex })) }; }
  if (r.kind === "bist") { const c = r.co || {}; let q = null; try { q = await withT(PA.bist?.quote?.(r.sym), 7000); } catch { }
    const px = q?.last || c.close, ch = q?.last && q?.prev ? (q.last / q.prev - 1) * 100 : null;
    return { tur: "Borsa İstanbul hissesi", sembol: r.sym, ad: c.name, sektor: c.sector, fiyatTL: px, degisim: ch, canli: !!q?.last, piyasaDegeriTL: c.mcapTl, fk: c.pe, pddd: c.pb, netMarj: c.netM }; }
  if (r.kind === "us") { const s = r.s || {}; return { tur: "ABD hissesi/endeksi (günlük veri)", sembol: r.sym, ad: s.name, fiyat: s.last, degisim: s.d1, para: s.ccy }; }
  if (r.kind === "perp") { const p = r.p; return { tur: "Perp DEX projesi", ad: p.name, tgeYapti: !!p.tge, token: p.symbol || null, fiyat: p.price || null, fdv: p.fdv || null, not: p.tge ? "TGE yaptı; token işlem görüyor." : "Henüz TGE yapmadı (tokeni yok)." }; }
  if (r.kind === "cg") return { tur: "Kripto (CoinGecko)", sembol: r.sym, ad: r.name, sira: r.rank, fiyat: r.px, degisim24s: r.ch, piyasaDegeri: r.mc, not: "Hyperliquid'de listeli değil." };
  return null; }
function openR(r) {
  if (!r) return false;
  if (r.kind === "hl") { PA.openAsset?.({ k: r.e.dex ? "us" : "crypto", s: r.e.base, hl: r.e.name }); return true; }
  if (r.kind === "bist") { PA.openStock?.(r.sym, "bist"); return true; }
  if (r.kind === "us") { PA.openStock?.(r.sym.replace(/^\^/, ""), "us"); return true; }
  PA.openSearch?.(r.sym || r.p?.name || ""); return true; }
const label = r => r.kind === "hl" ? (r.e.dex ? `${r.e.base} · ${DEXN[r.e.dex] ?? r.e.dex}` : r.e.base) : r.kind === "bist" ? `${r.sym} · BIST` : r.kind === "us" ? `${r.sym} · ABD` : r.kind === "perp" ? r.p.name : `${r.sym} · ${r.name}`;
async function answerAsset(q, n, r) {
  const wantChart = /(grafi|chart|\bac\b|acar mi|ac bakalim|goster|open|show)/.test(n), wantInfo = /(nedir|ne demek|hakkinda|anlat|what is|kimdir|bilgi)/.test(n);
  if (wantChart && openR(r)) K.add("a", `${pick(["Tabii", "Hemen", "Açıyorum"])}${nm()}: <b>${esc(label(r))}</b> ${r.kind === "hl" ? "grafiği ve işlem penceresi" : r.kind === "bist" || r.kind === "us" ? "hisse sayfası ve grafiği" : "arama sayfası"} açıldı.`);
  const d = await describe(r); if (!d) return true; const o = [];
  if (r.guess) o.push(`<span class="sub">“${esc(r.guess)}” dediğini <b>${esc(label(r))}</b> olarak anladım; yanlışsa adını ya da sembolünü yeniden söyle.</span>`);
  if (r.kind === "hl") { o.push(`<b>${esc(d.ad ? d.ad + " (" + d.sembol + ")" : d.sembol)}</b> şu an <b>$${fP(d.fiyat)}</b> · 24 sa <span class="${cl(d.degisim24s)}">${pc(d.degisim24s)}</span>`);
    o.push(`<span class="sub">${esc(d.borsa)}${r.e.dex ? ` (kontrat <code>${esc(d.kontrat)}</code>)` : ""} · hacim ${PA.bigN(d.hacim24s)} $ · açık pozisyon ${PA.bigN(d.acikPozisyonUsd)} $ · fonlama %${PA.num(d.fonlamaSaatlik * 100, 4)}/sa · en çok ${d.maksKaldirac}x</span>`);
    if (d.not) o.push(esc(d.not));
    if (d.tge) o.push(d.tge.tgeYapti ? `${esc(d.tge.proje)} <b>TGE yaptı</b>: token ${esc(d.tge.token)}, Hyperliquid'de ${esc(d.kontrat)} olarak işlem görüyor (ön piyasa değil).` : `${esc(d.tge.proje)} henüz TGE yapmadı; bu fiyat ön piyasa (premarket) fiyatıdır.`);
    if (d.digerBorsalar.length) o.push(`<span class="sub">Başka Hyperliquid borsalarında da var: ${d.digerBorsalar.map(x => esc(x.kontrat)).join(", ")}</span>`); }
  else if (r.kind === "bist") o.push(`<b>${esc(d.sembol)}</b> · ${esc(d.ad || "")} <span class="sub">${esc(d.sektor || "")}</span><br>Fiyat <b>₺${fP(d.fiyatTL)}</b>${d.degisim != null ? ` · bugün <span class="${cl(d.degisim)}">${pc(d.degisim)}</span>` : ""} <span class="sub">${d.canli ? "(İş Yatırım, canlı)" : "(son kapanış)"}</span>${d.piyasaDegeriTL ? `<br><span class="sub">Piyasa değeri ${PA.bigN(d.piyasaDegeriTL)} ₺ · F/K ${d.fk != null ? PA.num(d.fk, 1) : "—"} · PD/DD ${d.pddd != null ? PA.num(d.pddd, 2) : "—"}</span>` : ""}`);
  else if (r.kind === "us") o.push(`<b>${esc(d.sembol)}</b> · ${esc(d.ad || "")}: ${fP(d.fiyat)} ${esc(d.para || "")} · gün <span class="${cl(d.degisim)}">${pc(d.degisim)}</span> <span class="sub">(günlük veri)</span>`);
  else if (r.kind === "perp") o.push(`<b>${esc(d.ad)}</b>: ${esc(d.not)}${d.token ? ` Token ${esc(d.token)}${d.fiyat ? ` · $${fP(d.fiyat)}` : ""}.` : ""}`);
  else if (r.kind === "cg") o.push(`<b>${esc(d.ad)} (${esc(d.sembol)})</b> · $${fP(d.fiyat)} · 24 sa <span class="${cl(d.degisim24s)}">${pc(d.degisim24s)}</span>${d.sira ? ` · #${d.sira}` : ""}<br><span class="sub">${esc(d.not)} (CoinGecko)</span>`);
  if (!wantChart) o.push(act("Grafiği aç", "cwopen:" + (r.kind === "hl" ? r.e.name : r.kind === "bist" ? "bist|" + r.sym : r.kind === "us" ? "us|" + r.sym : "s|" + (r.sym || ""))));
  if (wantInfo || !wantChart || r.kind !== "hl") K.add("a", o.join("<br>")); else K.add("a", o.slice(0, 2).join("<br>"));
  return true; }
const pick = a => a[Math.floor(Math.random() * a.length)];
K.ACTS.cwopen = v => { const [a, b] = v.split("|"); if (b == null) { const e = [...IDX.hl.values()].flat().find(x => x.name === a); if (e) return openR({ kind: "hl", e }); return PA.openAsset?.({ k: "crypto", s: a, hl: a }); }
  if (a === "bist") return PA.openStock?.(b, "bist"); if (a === "us") return PA.openStock?.(b, "us"); PA.openSearch?.(b); };
/* fiyat yardımcısı her borsayı görsün ("xyz:GOLD", "ANT" vb.) */
const price0 = K.price; K.price = async sym => { const s = String(sym || ""); try { if (s.includes(":")) { await withT(hlIndex(), 8000); const e = (IDX.hl.get(s.split(":")[1].toUpperCase()) || []).find(x => x.name.toLowerCase() === s.toLowerCase()); if (e) { const v = hlNum(e, await ctxOf(e)); return { px: v.px, ch: v.ch, hl: e.name }; } } } catch { }
  const p = await price0(s); if (p) return p; try { await withT(hlIndex(), 8000); const e = (IDX.hl.get(s.toUpperCase()) || []).sort((a, b) => (+b.c?.dayNtlVlm || 0) - (+a.c?.dayNtlVlm || 0))[0]; if (e) { const v = hlNum(e, await ctxOf(e)); return { px: v.px, ch: v.ch, hl: e.name }; } } catch { } return null; };
/* anlaşılamayan mesajda en yakın tahminler (v364): hisse/coin sembolü, şirket adı, sekme */
K.SUGGEST = async (q, n) => { const out = new Map(); try { await withT(hlIndex(), 4000); await bistLoad(3000); } catch { }
  const B = M.bist?.companies || {}, X = bistIdx(B), ws = n.replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(w => w.length >= 3 && !STOPW.has(w));
  for (const w of ws.slice(0, 5)) { const U = w.toUpperCase();
    for (const x of Object.keys(B)) if (x.length >= 4 && lev(x, U) <= (U.length >= 5 ? 2 : 1)) out.set(x + " fiyatı", `${x} · ${B[x].name}`);
    for (const it of X.L) if (it.w[0].length >= 3 && w.length >= 4 && !NOFUZ.has(w) && !COMMON.has(it.w[0]) && (it.w[0].startsWith(w) || (w.length >= 5 && lev(it.w[0], w) <= 1))) out.set(it.sym + " fiyatı", `${it.sym} · ${it.c.name}`);
    for (const k of IDX.hl.keys()) if (k.length >= 3 && (k === U || (U.length >= 4 && lev(k, U) <= 1))) out.set(k + " fiyatı", k + " · kripto");
    for (const t of Object.keys(K.TABS || {})) { const tn = norm(K.tabName(t)).split(/\s+/)[0]; if (tn.length >= 4 && (tn.startsWith(w) || lev(tn, w) <= 1) && K.tabOk?.(t) !== false) out.set(K.tabName(t), "Sekme: " + K.tabName(t)); }
    if (out.size >= 8) break; }
  return [...out].slice(0, 5).map(([c, l]) => chip(l, c)).join(" "); };
PA.cyraFind = { find, describe, open: openR, index: hlIndex,
  openTool: async c => { const r = await find(String(c)); if (!r) return { hata: "bulunamadı: " + c }; openR(r); return { tamam: true, acilan: label(r) }; } };

/* ================= 2) GENEL PİYASA HAVASI ================= */
const MOOD = { at: 0, v: null, p: null };
async function mood(force) {
  if (!force && MOOD.v && Date.now() - MOOD.at < 110e3) return MOOD.v; if (MOOD.p) return MOOD.p;
  MOOD.p = (async () => { const P = { px: {} }, S = []; let sc = 0;
    try { const [meta, ctx] = await withT(PA.hlCtx("", 30e3), 9000) || []; const U = (meta?.universe || []).map((u, i) => ({ n: u.name, c: ctx[i] })).filter(x => x.c && +x.c.dayNtlVlm > 0);
      const ch = x => { const px = +(x.c.midPx || x.c.markPx), pv = +x.c.prevDayPx; return pv ? (px / pv - 1) * 100 : 0; };
      const g = s => { const x = U.find(y => y.n === s); if (x) { P.px[s] = +(x.c.midPx || x.c.markPx); PV[s] = +x.c.prevDayPx; } return x ? ch(x) : null; };
      P.btc = g("BTC"); P.eth = g("ETH"); P.sol = g("SOL"); P.hype = g("HYPE");
      const top = U.sort((a, b) => +b.c.dayNtlVlm - +a.c.dayNtlVlm).slice(0, 30); P.breadth = top.filter(x => ch(x) > 0).length / Math.max(1, top.length) * 100; P.avg = top.reduce((s, x) => s + ch(x), 0) / Math.max(1, top.length);
      P.fund = top.slice(0, 10).reduce((s, x) => s + (+x.c.funding || 0), 0) / 10 * 24 * 365 * 100; } catch { }
    try { const [meta, ctx] = await withT(PA.hlCtx("xyz", 60e3), 9000) || []; const g = s => { const i = (meta?.universe || []).findIndex(u => u.name === "xyz:" + s); if (i < 0) return null; const c = ctx[i], px = +(c.midPx || c.markPx), pv = +c.prevDayPx; P.px[s] = px; PV[s] = pv; return pv ? (px / pv - 1) * 100 : null; };
      P.spx = g("SP500"); P.ndx = g("XYZ100"); P.gold = g("GOLD"); P.dxy = g("DXY"); P.vix = g("VIX"); P.oil = g("CL"); } catch { }
    try { const b = (M.markets?.stocks?.bist || []).find(s => s.sym === "XU100.IS"); if (b) { P.bist = b.d1; P.px.BIST = +b.last; } } catch { }
    P.fg = +M.fng?.[0]?.value || null; P.mc = M.global?.market_cap_change_percentage_24h_usd ?? null; P.dom = M.global?.market_cap_percentage?.btc ?? null; P.stance = +M.intel?.stance?.score;
    try { const it = (PA.sd?.items || []).filter(x => Date.now() - (x.t || x.ts || 0) < 12 * 36e5).slice(0, 40); let pos = 0, neg = 0; for (const x of it) { const t = PA.newsTone?.(x.title || "", x.desc || ""); const v = typeof t === "object" ? t?.v ?? t?.score : t; if (v > 0) pos++; else if (v < 0) neg++; } P.news = { pos, neg, n: it.length }; } catch { }
    /* puan: −10…+10 */
    if (P.btc != null) sc += Math.max(-3, Math.min(3, P.btc / 1.5)); if (P.breadth != null) sc += (P.breadth - 50) / 12.5;
    if (P.spx != null) sc += Math.max(-1.5, Math.min(1.5, P.spx / 0.7)); if (P.vix != null) sc -= Math.max(-1, Math.min(1, P.vix / 5));
    if (P.fg) sc += (P.fg - 50) / 25; if (P.news?.n >= 5) sc += Math.max(-1, Math.min(1, (P.news.pos - P.news.neg) / P.news.n * 3)); if (isFinite(P.stance)) sc += P.stance;
    sc = Math.max(-10, Math.min(10, sc));
    const lab = sc >= 4 ? ["risk iştahı yüksek", "good"] : sc >= 1.5 ? ["hafif olumlu", "good"] : sc > -1.5 ? ["kararsız / yatay", ""] : sc > -4 ? ["hafif olumsuz, temkinli", "bad"] : ["risk iştahı düşük, korku hâkim", "bad"];
    if (P.btc != null) S.push(`Kripto: BTC ${pc(P.btc)}, ETH ${pc(P.eth)}${P.hype != null ? `, HYPE ${pc(P.hype)}` : ""}; en hacimli 30 coinin %${PA.num(P.breadth, 0)}'i yükselişte (ortalama ${pc(P.avg)}).`);
    if (P.fund != null && isFinite(P.fund)) S.push(`Fonlama ortalaması yıllık %${PA.num(P.fund, 1)}: ${P.fund > 25 ? "long tarafı kalabalık, aşırı ısınma riski" : P.fund < 0 ? "short tarafı kalabalık, sıkışma (short squeeze) olabilir" : "dengeli"}.`);
    if (P.spx != null || P.ndx != null) S.push(`ABD: S&P 500 ${pc(P.spx)}, Nasdaq ${pc(P.ndx)}${P.vix != null ? `, VIX ${pc(P.vix)}` : ""}${P.gold != null ? `; altın ${pc(P.gold)}` : ""}${P.dxy != null ? `, dolar endeksi ${pc(P.dxy)}` : ""}${P.oil != null ? `, petrol ${pc(P.oil)}` : ""}.`);
    if (P.bist != null) S.push(`Borsa İstanbul: BIST 100 son gün ${pc(P.bist)}.`);
    if (P.fg) S.push(`Korku-açgözlülük endeksi ${P.fg}: ${P.fg <= 24 ? "aşırı korku" : P.fg <= 46 ? "korku" : P.fg <= 54 ? "nötr" : P.fg <= 75 ? "açgözlülük" : "aşırı açgözlülük"}.`);
    if (P.news?.n >= 5) S.push(`Son 12 saatin haberleri: ${P.news.pos} olumlu, ${P.news.neg} olumsuz.`);
    if (isFinite(P.stance)) S.push(`Günlük analizin görüşü ${P.stance > 0.25 ? "olumlu" : P.stance < -0.25 ? "olumsuz" : "nötr"}.`);
    const lead = P.btc == null ? "Piyasa verisine şu an ulaşamadım." : `Genel hava: ${lab[0]}.`;
    const v = { at: Date.now(), sc, lab, P, S, lead }; MOOD.v = v; MOOD.at = Date.now(); return v; })().finally(() => { MOOD.p = null; });
  return MOOD.p; }
async function moodAnswer(speak) {
  const v = await mood(true); const hint = v.sc >= 4 ? "Herkes coşkuluyken bile stopsuz işlem açma; kalabalık tarafın tersine dönüşler sert olur." : v.sc <= -4 ? "Korku dönemlerinde küçük pozisyon ve geniş stop daha güvenli; acele etme." : "Net bir yön yok; seçici ol, küçük boyutla işlem yap.";
  K.add("a", `🌡️ <b>Piyasanın havası${nm()}</b>: <span class="${v.lab[1]}">${esc(v.lab[0])}</span> <span class="sub">(puan ${PA.num(v.sc, 1)} / ±10)</span><br>${v.S.map(s => "• " + esc(s)).join("<br>")}<br>${esc(hint)}<br><span class="sub">Yatırım tavsiyesi değildir; veriler Hyperliquid, CoinGecko, alternative.me ve haber akışından.</span>`);
  if (speak) say(`Piyasanın havası: ${v.lab[0]}. ${v.S.join(" ")} ${hint}`);
  return true; }
PA.cyraMood = mood;

/* Panel'de "Cyra · piyasa nabzı" kartı (yalnızca sahibin cihazında) */
function pulseDraw(v) {
  if (st.pulse === false) { document.getElementById("cyPulse")?.remove(); return; }
  let el = document.getElementById("cyPulse"); const host = document.getElementById("t-panel"); if (!host) return;
  if (!el) { el = document.createElement("div"); el.className = "card"; el.id = "cyPulse"; const rb = document.getElementById("ratioBar"); rb ? rb.after(el) : host.prepend(el); }
  if (!v) { if (!el.innerHTML) el.innerHTML = `<div class="cyp-hd"><b>Cyra · piyasa nabzı</b></div><div class="sub">Cyra piyasa nabzını ölçüyor…</div>`; return; }
  /* v423: düzenli kart — başlık, −10…+10 gösterge, kutucuklar, alt bilgi */
  const P = v.P, cls = x => x == null ? "" : x > 0.05 ? "good" : x < -0.05 ? "bad" : "";
  const fp = (v, pre) => { if (!(v > 0)) return ""; const d = v >= 1000 ? 0 : v >= 100 ? 1 : v >= 1 ? 2 : 4; return (pre || "") + PA.num(v, d); };
  const tile = (l, x, px, go) => x == null ? "" : `<div class="cyp-t" role="button" tabindex="0"${go ? ` data-cypgo="${go}"` : ""}${go && /^[ax]:/.test(go) ? ` data-lk="${go.slice(2)}"` : ""} title="Aç"><span>${l}</span><b class="${cls(x)}">${pc(x)}</b>${px ? `<i>${px}</i>` : ""}</div>`;
  const X = P.px || {};
  const av = (() => { try { return K.av?.() || ""; } catch { return ""; } })() || `icons/brand/cyra-3.jpg`;
  const pos = Math.max(0, Math.min(100, (v.sc + 10) * 5));
  const fgL = P.fg ? (P.fg <= 24 ? "aşırı korku" : P.fg <= 46 ? "korku" : P.fg <= 54 ? "nötr" : P.fg <= 75 ? "açgözlülük" : "aşırı açgözlülük") : "";
  const chip = (l, val, c, go) => val == null || val === "" ? "" : `<span class="cyp-c" role="button" tabindex="0"${go ? ` data-cypgo="${go}"` : ""}>${l} <b class="${c || ""}">${val}</b></span>`;
  const crypto = tile("BTC", P.btc, fp(X.BTC, "$"), "a:BTC") + tile("ETH", P.eth, fp(X.ETH, "$"), "a:ETH") + tile("SOL", P.sol, fp(X.SOL, "$"), "a:SOL") + tile("HYPE", P.hype, fp(X.HYPE, "$"), "a:HYPE");
  const macro = tile("S&amp;P 500", P.spx, fp(X.SP500), "x:SP500") + tile("Nasdaq", P.ndx, fp(X.XYZ100), "x:XYZ100") + tile("Altın", P.gold, fp(X.GOLD, "$"), "t:altin") + tile("Dolar end.", P.dxy, fp(X.DXY), "x:DXY") + tile("Petrol", P.oil, fp(X.CL, "$"), "t:altin") + tile("BIST 100 (gün)", P.bist, fp(X.BIST), "t:hisse");
  el.innerHTML = `<div class="cyp-hd"><img class="cyavi" src="${esc(PA.cyraImg?.small("pulse") || String(av))}" data-cyslot="pulse" data-cybig="${esc(PA.cyraImg?.big("pulse") || "")}" alt="Cyra" width="36" height="36"><div class="cyp-ti"><b>Cyra · piyasa nabzı</b><span class="sub"><span class="livedot"></span> canlı · 24 saatlik değişim · puan ${trIso(v.at).slice(11, 16)}</span></div><button type="button" class="btn sm" data-cypq="piyasa havası">Anlat</button></div>
  <div class="cyp-g" role="button" tabindex="0" data-cypq="piyasa havası" title="Cyra anlatsın"><div class="cyp-gl"><span class="pill ${v.lab[1]}">${esc(v.lab[0])}</span><b class="${v.sc > 0.5 ? "good" : v.sc < -0.5 ? "bad" : ""}">${v.sc > 0 ? "+" : ""}${PA.num(v.sc, 1)}</b></div>
    <div class="cyp-bar"><i style="left:${pos}%"></i></div><div class="cyp-sc"><span>Korku −10</span><span>0</span><span>+10 İştah</span></div></div>
  ${crypto ? `<div class="cyp-sec">Kripto</div><div class="cyp-grid c4">${crypto}</div>` : `<div class="sub">Kripto verisine şu an ulaşılamadı.</div>`}
  ${macro ? `<div class="cyp-sec">Makro ve borsalar</div><div class="cyp-grid c3">${macro}</div>` : ""}
  <div class="cyp-chips">${chip("Korku endeksi", P.fg ? `${P.fg} · ${fgL}` : "", P.fg ? (P.fg <= 46 ? "bad" : P.fg >= 55 ? "good" : "") : "", "t:duygu")}${chip("Yükselen (ilk 30)", P.breadth != null ? "%" + PA.num(P.breadth, 0) : "", P.breadth >= 55 ? "good" : P.breadth <= 45 ? "bad" : "", "t:canli")}${chip("Fonlama/yıl", P.fund != null && isFinite(P.fund) ? (P.fund < 0 ? "−%" : "%") + PA.num(Math.abs(P.fund), 1) : "", P.fund > 25 ? "bad" : "", "t:perp")}${chip("VIX", P.vix != null ? pc(P.vix) : "", P.vix > 0 ? "bad" : P.vix < 0 ? "good" : "", "x:VIX")}${chip("Haberler 12 sa", P.news?.n >= 5 ? `${P.news.pos}▲ ${P.news.neg}▼` : "", "", "t:haber")}</div>`; }
async function pulse() { if (st.pulse === false || document.hidden) return; const t = document.getElementById("t-panel"); if (!t || t.hidden || t.offsetParent === null && !t.classList.contains("on")) { if (!document.getElementById("cyPulse")) pulseDraw(MOOD.v); return; }
  if (!MOOD.v) pulseDraw(null); try { pulseDraw(await mood()); } catch { } }
/* v424: canlı fiyat — kripto Panel'deki Hyperliquid bbo akışından (PA.ratios.px, saniyede birkaç kez), ABD/emtia 5 sn'de bir */
const PV = {}, LX = {}; let lxAt = 0;
const fpx = (v, pre) => { if (!(v > 0)) return ""; const d = v >= 1000 ? 0 : v >= 100 ? 1 : v >= 1 ? 2 : 4; return (pre || "") + PA.num(v, d); };
const DOL = { BTC: 1, ETH: 1, SOL: 1, HYPE: 1, GOLD: 1, CL: 1 };
async function liveTick() { const el = document.getElementById("cyPulse"); if (!el || document.hidden || !el.offsetParent) return; const now = Date.now();
  if (now - lxAt > 5000) { lxAt = now; try { const [meta, ctx] = await PA.hlCtx("xyz", 4000) || []; (meta?.universe || []).forEach((u, i) => { const k = u.name.replace(/^xyz:/, ""); if (ctx[i]) { LX[k] = +(ctx[i].midPx || ctx[i].markPx); if (+ctx[i].prevDayPx) PV[k] = +ctx[i].prevDayPx; } }); } catch { } }
  const RP = PA.ratios?.px || {};
  el.querySelectorAll(".cyp-t[data-lk]").forEach(t => { const k = t.dataset.lk, px = RP[k] || LX[k], pv = PV[k]; if (!(px > 0) || !(pv > 0)) return;
    const ch = (px / pv - 1) * 100, b = t.querySelector("b"), i = t.querySelector("i"), txt = pc(ch), ptxt = fpx(px, DOL[k] ? "$" : "");
    if (b && b.textContent !== txt) { b.textContent = txt; b.className = ch > 0.05 ? "good" : ch < -0.05 ? "bad" : ""; }
    if (i && i.textContent !== ptxt) { const up = px > (t._p || px); t._p = px; i.textContent = ptxt; i.classList.remove("up", "dn"); if (t._p0) { i.classList.add(up ? "up" : "dn"); clearTimeout(i._ft); i._ft = setTimeout(() => i.classList.remove("up", "dn"), 900); } t._p0 = 1; } else if (!i && ptxt) { const n = document.createElement("i"); n.textContent = ptxt; t.appendChild(n); } }); }
setInterval(liveTick, 1000);
/* v424: Cyra resmine dokununca büyük hali (nabız kartı ve Cyra sekmesi başlığı) */
function cyBig(src) { const u = src || String((() => { try { return K.av?.() || "icons/brand/cyra-3.jpg"; } catch { return "icons/brand/cyra-3.jpg"; } })()).replace(/cyra-([3-8])\.jpg/, "cyra-$1big.jpg");
  let o = document.getElementById("cyBig"); if (!o) { o = document.createElement("div"); o.id = "cyBig"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Cyra"); document.body.appendChild(o);
    o.addEventListener("click", () => o.classList.remove("on")); }
  o.innerHTML = `<figure><img src="${esc(u)}" alt="Cyra"><figcaption><b>Cyra</b><span>${(() => { try { return K.ageY() + " yaşında · "; } catch { return ""; } })()}Cybernetic'in içinde yaşayan yardımcın</span></figcaption></figure><button type="button" aria-label="Kapat">✕</button>`;
  requestAnimationFrame(() => o.classList.add("on")); }
document.addEventListener("click", e => { const hd = e.target.closest?.("#cyra .cyhd .cyavi");   /* v455: sohbet panelinin sol üstündeki Cyra resmi → kırpılmamış büyük hali */
  if (hd) { e.preventDefault(); e.stopPropagation(); let u = ""; try { u = PA.cyraImg?.bigOf?.(st.av || "r1") || ""; } catch { } cyBig(u); return; }
  const im = e.target.closest?.("#cyPulse .cyavi, #cyraTab .cythead > img, #cyraTab img.cytptall, img.cysent"); if (im) { e.preventDefault(); cyBig(im.dataset.cybig); } }, true);
document.addEventListener("keydown", e => { if (e.key === "Escape") document.getElementById("cyBig")?.classList.remove("on"); });
PA.cyraBigShow = cyBig;
/* v441: Cyra sekme düğmesi (kenar çubuğu, Menü, alt çubuk): dokununca sekme açılır, basılı tutunca (0,45 sn) görsel büyür */
{ let lpT = 0, lpX = 0, lpY = 0, lpDone = 0; const tabBtn = t => { const b = t?.closest?.("button, a, [data-t], [data-tab]"); return b && b.querySelector?.('img.tlogo[data-k="cyra"]') ? b : null; };
  const clr = () => { clearTimeout(lpT); lpT = 0; };
  document.addEventListener("pointerdown", e => { const b = tabBtn(e.target); if (!b || e.button > 0) return; lpX = e.clientX; lpY = e.clientY; clr();
    lpT = setTimeout(() => { lpT = 0; lpDone = Date.now(); try { navigator.vibrate?.(15); } catch { } cyBig(PA.cyraImg?.big?.("icon") || PA.cyraImg?.big?.("bubble")); }, 450); }, true);
  document.addEventListener("pointermove", e => { if (lpT && Math.hypot(e.clientX - lpX, e.clientY - lpY) > 10) clr(); }, true);
  ["pointerup", "pointercancel"].forEach(k => document.addEventListener(k, clr, true));
  document.addEventListener("click", e => { if (Date.now() - lpDone < 900) { e.preventDefault(); e.stopImmediatePropagation(); lpDone = 0; } }, true);
  document.addEventListener("contextmenu", e => { if (tabBtn(e.target)) e.preventDefault(); }, true); }
/* v424: karttaki veriye dokununca ilgili yer açılır */
const cypGo = g => { const [t, v] = String(g).split(":"); try {
    if (t === "a") PA.openAsset?.({ k: "crypto", s: v, hl: v });
    else if (t === "x") PA.openAsset?.({ k: "us", s: v, hl: "xyz:" + v });
    else if (t === "t") { PA.go?.(v); scrollTo({ top: 0, behavior: "smooth" }); } } catch { } };
document.addEventListener("click", e => { const g = e.target.closest?.("#cyPulse [data-cypgo]"); if (g) { cypGo(g.dataset.cypgo); return; } });
document.addEventListener("keydown", e => { if (e.key !== "Enter") return; const g = e.target.closest?.("#cyPulse [data-cypgo]"); if (g) cypGo(g.dataset.cypgo); });
document.addEventListener("click", e => { const b = e.target.closest?.("[data-cypq]"); if (!b) return; const q = b.dataset.cypq; if (!K.isOpen()) K.open(true); K.add("u", q); moodAnswer(true); });
setTimeout(pulse, 3500); setInterval(pulse, 2 * 60e3);

/* ================= 5) RUH HÂLİ ================= */
const NEG = /(sinir|stres|gergin|kizgin|ofke|lanet|kahret|berbat|batt|mahvol|kaybett|intikam|acele|cabuk|panik|korkuyorum|endise|uzgun|moralim bozuk|bikt|sikildim|rezil|\bof{2,}\b|ya rabbi|neden hep)/;
const POS = /(mutlu|harika|super|rahat|sakin|keyif|iyiyim|guzel gun|cok iyi|sevindim|kazandim|basardik)/;
const moodOf = (q, n) => { let v = 0; if (NEG.test(n)) v -= 1; if (POS.test(n)) v += 1; const caps = String(q).replace(/[^A-Za-zÇĞİÖŞÜ]/g, ""); if (caps.length >= 8 && caps === caps.toUpperCase()) v -= 1; if (/!{2,}/.test(q)) v -= 0.5; return Math.max(-2, Math.min(2, v)); };
st.moodLog = Array.isArray(st.moodLog) ? st.moodLog.slice(-300) : [];
const recentNeg = (min = 120) => st.moodLog.filter(x => x.v < 0 && Date.now() - x.t < min * 60e3).length;
async function moodReport() {
  const L = st.moodLog.filter(x => Date.now() - x.t < 30 * 864e5); if (L.length < 3) { K.add("a", `Ruh hâlini anlayacak kadar konuşmadık henüz${nm()}. Sen konuştukça yazdıklarından (gerginlik, acele, keyif) not tutuyorum; yalnızca bu cihazda.`); return true; }
  const day = {}; for (const x of L) { const k = localDay(x.t); day[k] = (day[k] || 0) + x.v; }
  const bad = Object.keys(day).filter(k => day[k] < 0), good = Object.keys(day).filter(k => day[k] > 0); const o = [`🧠 <b>Ruh hâlin (30 gün)${nm()}</b>: ${L.filter(x => x.v < 0).length} gergin, ${L.filter(x => x.v > 0).length} keyifli an; gergin gün ${bad.length}, keyifli gün ${good.length}.`];
  try { const T = (await PA.cyraMind?.getTr?.(10 * 60e3, 12000)) || []; const by = k => T.filter(t => t.t1 && bad.concat(good).includes(localDay(t.t0)) && (k === "b" ? bad : good).includes(localDay(t.t0)));
    const tb = by("b"), tg = by("g"), s = a => a.reduce((x, t) => x + t.net, 0), wr = a => a.length ? a.filter(t => t.net > 0).length / a.length * 100 : 0;
    if (tb.length + tg.length >= 3) o.push(`Gergin günlerdeki işlemlerin: ${tb.length} işlem, net ${s(tb) >= 0 ? "+" : "−"}${PA.num(Math.abs(s(tb)), 2)} $, başarı %${PA.num(wr(tb), 0)}. Keyifli günlerde: ${tg.length} işlem, net ${s(tg) >= 0 ? "+" : "−"}${PA.num(Math.abs(s(tg)), 2)} $, başarı %${PA.num(wr(tg), 0)}.${tb.length && s(tb) < s(tg) ? " Gerginken daha kötü işlem yapıyorsun; o günler mola vermek sana para kazandırabilir." : ""}`); } catch { }
  if (recentNeg()) o.push("Son iki saatte gergin görünüyorsun; istersen biraz ara ver, ben piyasayı izlerim.");
  K.add("a", o.join("<br>")); return true; }

/* ================= 4) İŞLEM ÖNCESİ DERS + RUH HÂLİ HATIRLATICI ================= */
const pre0 = PA.cyraPre; if (pre0) PA.cyraPre = async o => { const w = await pre0(o).catch(() => []) || []; try {
    if (st.preLes !== false) { const c0 = String(o.coin || "").split(":").pop(); const Ls = (st.lessons || []).slice().reverse(); const cs = Ls.find(x => x.coin === c0); const gen = Ls.find(x => x !== cs);
      if (cs) w.push(`Bu coinde çıkardığımız ders: ${cs.txt}`); else if (gen && Date.now() - gen.t < 14 * 864e5) w.push(`Son dersimiz: ${gen.txt}`);
      if (recentNeg()) w.push("Son iki saatte yazdıklarından gergin/aceleci olduğunu sezdim; bu işlemi beş dakika bekletmek ister misin?"); } } catch { }
  return w.slice(0, 7); };

/* ================= 3) HAFTALIK SESLİ DEĞERLENDİRME ================= */
async function weekVoice() {
  const before = st.msgs.length; try { await K.answer("haftalık karne", true); } catch { } try { if (PA.cyraPf) { const P = await PA.cyraPf.perf("hafta"); if (P) K.add("a", PA.cyraPf.tell(P).html); } } catch { }
  const made = st.msgs.slice(before).filter(m => m.r === "a").map(m => strip(m.h)).join(" ");
  const o = [], now = Date.now(); const L = (st.lessons || []).filter(x => now - x.t < 7 * 864e5);
  if (L.length) o.push(`Bu haftanın dersleri: ${L.slice(-3).map(x => x.txt).join(" ")}`);
  const ml = st.moodLog.filter(x => now - x.t < 7 * 864e5); if (ml.length >= 3) { const ng = ml.filter(x => x.v < 0).length; o.push(ng ? `Bu hafta ${ng} kez gergin göründün; gelecek hafta gerginken işlem açmamaya çalışalım.` : "Bu hafta genelde sakindin, bu iyi."); }
  try { const v = await mood(); o.push(`Haftayı kapatırken piyasanın havası: ${v.lab[0]}.`); } catch { }
  try { const ev = (M.intel?.events || []).filter(e => { const t = Date.parse(e.date); return t > now && t < now + 7 * 864e5; }).slice(0, 5); if (ev.length) o.push(`Önümüzdeki hafta (UTC): ${ev.map(e => (e.date || "").slice(5, 10) + " " + e.title).join("; ")}.`); } catch { }
  if (o.length) K.add("a", `🗓 <b>Haftalık değerlendirme</b><br>${o.map(x => "• " + esc(x)).join("<br>")}`);
  say(`Haftalık değerlendirmen${st.name ? ", " + st.name : ""}. ${made} ${o.join(" ")}`.slice(0, 4000), true); return true; }
setInterval(() => { try { if (st.wkVoice === false || document.hidden) return; const d = new Date(); if (d.getDay() !== 0 || d.getHours() < 18) return; const k = localDay(); if (st.wkv === k) return;
    st.wkv = k; st.wkvDue = true; K.save(); K.add("a", `🗓 Haftalık değerlendirmen hazır${nm()}. ${chip("Anlat", "haftalık değerlendirme")}`); try { if (!K.isOpen()) PA.notify?.("cyra-wk-" + k, "Cyra · haftalık değerlendirme", "Haftanın değerlendirmesi hazır", 0); } catch { } } catch { } }, 60e3);
K.OPENF.push(() => { if (st.wkvDue) { st.wkvDue = false; K.save(); setTimeout(weekVoice, 500); } });

/* ================= 6) İNGİLİZCE ================= */
const EN = /\b(the|what|whats|is|are|how|price|show|open|chart|news|why|market|mood|today|please|can|you|me|my|of|about|tell|stock|brief|briefing)\b/g;
const isEn = q => !/[çğışöüÇĞİŞÖÜ]/.test(q) && ((String(q).toLowerCase().match(EN) || []).length >= 2);
function enMap(q) { const s = q.toLowerCase();
  if (/(market (mood|sentiment)|how is the market|how's the market|market today)/.test(s)) return "piyasa havası";
  if (/\bnews\b/.test(s)) return "son dakika haberlerini oku"; if (/brief/.test(s)) return "brifing";
  if (/(positions?)\b/.test(s)) return "pozisyonlarım"; if (/(portfolio)/.test(s)) return "portföyüm";
  let m = s.match(/price of\s+(?:the\s+)?([a-z0-9:&.]+)/) || s.match(/(?:how much is|what is|what's|show me|show|open)\s+(?:the\s+)?(?!price\b|chart\b)([a-z0-9:&.]+)/) || s.match(/([a-z0-9:&.]+)\s+(?:price|chart|stock)/);
  if (m) { const w = m[1], ch = /chart|show|open/.test(s); return `${w.toUpperCase()} ${ch ? "grafiği" : "fiyatı"}`; }
  return null; }

/* ================= komutlar ================= */
st.newsOrig = !!st.newsOrig;
K.HOOKS.unshift(async (q, n, local) => {
  /* ruh hâli kaydı (yanıt vermez) */
  try { const v = moodOf(q, n); if (v) { st.moodLog.push({ t: Date.now(), v }); st.moodLog = st.moodLog.slice(-300); K.save(); } } catch { }
  { const mv = moodOf(q, n); const claudeOn = !local && PA.claudeReady?.() && !K.clOff?.() && !K.overB?.() && st.agent !== false;
    if (mv < 0 && !claudeOn && !/(fiyat|grafi|haber|sekme|alarm|ac\b)/.test(n)) { const lost = /(kaybett|zarar|batt|stop oldum|likide)/.test(n);
      K.add("a", (lost ? `Çok üzüldüm${nm()}. Kayıp canını yakar, bu çok normal. Ama şunu unutma: tek bir işlem seni tanımlamaz; önemli olan bir sonraki kararı sakin kafayla vermek. ` : `Seni gergin hissediyorum${nm()}, buradayım. `) +
        "Önerim: şimdi yeni işlem açma, biraz yürü ya da su iç; ben piyasayı izlerim, önemli bir şey olursa haber veririm. İstersen ne olduğunu anlat, birlikte bakalım." + (lost ? ` ${chip("Son işlemimi değerlendir", "son işlemimi değerlendir")}` : "") + ` ${chip("Ruh hâlim", "ruh halim")}`); return true; } }
  if (isEn(q)) { if (!local && PA.claudeReady?.() && !K.clOff?.() && !K.overB?.() && st.agent !== false) return false;
    const m = enMap(q); if (m) { K.add("a", `<span class="sub">I understood: “${esc(m)}”. Without Claude I answer in Turkish.</span>`); await K.answer(m, true); return true; } }
  if (/^(piyasa(nin)? (havasi|havasini|nabzi|duygusu|ruh hali)|genel piyasa|piyasa nasil|piyasalar nasil|genel durum|risk istahi|piyasa havasi nasil|havayi oku)/.test(n) || /piyasa(nin)? havasi/.test(n)) return moodAnswer(true);
  if (/^(ruh halim|duygu durumum|ruh hali analizi|nasil hissediyorum|gerginlik analizi)/.test(n)) return moodReport();
  if (/^(haftalik degerlendirme|haftayi degerlendir|haftalik sesli|haftami anlat)/.test(n)) return weekVoice();
  if (/haber.*(orijinal|ingilizce|kendi dilinde)/.test(n)) { st.newsOrig = true; K.save(); K.add("a", "Tamam: haberleri bundan sonra orijinal dilinde okuyacağım. Türkçeye dönmek için “haberleri türkçe oku”."); return true; }
  if (/haber.*turkce/.test(n) && /(oku|cevir|goster)/.test(n) && st.newsOrig) { st.newsOrig = false; K.save(); K.add("a", "Tamam: haberleri yine Türkçeye çevirip okuyacağım."); return true; }
  if (/^(nabiz karti|piyasa nabzi kartini) (gizle|kapat)/.test(n)) { st.pulse = false; K.save(); pulseDraw(); K.add("a", "Panel'deki piyasa nabzı kartını gizledim."); return true; }
  if (/^(nabiz karti|piyasa nabzi kartini) (goster|ac)/.test(n)) { st.pulse = true; K.save(); pulse(); K.add("a", "Piyasa nabzı kartı Panel'de."); return true; }
  /* bağlam (v365): önceki varlık, son ikisini karşılaştır */
  { const H = (Array.isArray(st.aHist) ? st.aHist : []).filter(x => Date.now() - x.t < 12 * 36e5);
    if (H.length >= 2 && /^(bir onceki(ni|ne|ndeki)?|onceki(ni|ne)?|oncekine don|bir oncekine don|geri don|ondan onceki(ni)?)( (hisse|coin|varlik)(yi|yu|ye)?)?( (fiyati|grafigi|goster|ac))?$/.test(n)) { const p = H[H.length - 2]; const r = await find(p.q, { cg: true }); if (r) { st.lastA = { ...p, t: Date.now() }; K.save(); return answerAsset(p.uq || p.q, norm(p.uq || ""), r); } }
    if (H.length >= 2 && /^(bu |su )?(ikisini|ikisi|bunlari|bu ikisini|son ikisini) (karsilastir|kiyasla)/.test(n)) { const a = H[H.length - 2], b = H[H.length - 1], hlA = /^[A-Za-z0-9:]+$/.test(a.sym || "") && !/bist/.test(a.q), hlB = /^[A-Za-z0-9:]+$/.test(b.sym || "") && !/bist/.test(b.q);
      if (hlA && hlB) { await K.answer(`${a.sym} ile ${b.sym} karşılaştır`, local); return true; }
      for (const x of [a, b]) { const r = await find(x.q, { cg: true }); if (r) await answerAsset(x.uq || x.q, "", r); } return true; } }
  /* varlık: fiyat / grafik / ne olduğu / TGE durumu */
  if (/(gram|ceyrek|kapalicarsi|bilezik|cumhuriyet altini)/.test(n)) return false;
  if (/(gelirse|olursa|ustune|altina|alarm|haber ver|uyar|neden|niye|karsilastir| ile |kontrol|puan|hatirla|unut|plan|haber|sekme)/.test(n)) return false;
  const intent = /(fiyat|kac|ne kadar|grafi|chart|\bac\b|goster|nedir|ne demek|hakkinda|anlat|hisse|kontrat|listel|tge|premarket|on piyasa|price|open|show|what is|stock|durum|nasil gidiyor|ne alemde|ne yapiyor|ne oldu|ne durumda|nasil|bilgi|degerlendir|yorumla|analiz|oynadi|yukseldi|dustu)/.test(n);
  const words = n.split(/\s+/).filter(Boolean);
  let r = await find(q, { cg: intent });
  /* niyet sözcüğü yoksa yalnızca güçlü eşleşme (sohbet cümlelerini varlık sanmasın) */
  if (r && !intent && words.length > 2 && !(r.sc >= 140)) r = null;
  /* bağlam: "grafiğini aç", "peki fiyatı", "o ne kadar" → son konuşulan varlık (tekrar yazdırmaz) */
  const follow = !r && !tokens(q).length && st.lastA && Date.now() - st.lastA.t < 12 * 36e5 && (words.length <= 5 || /(onun|bunun|sunun|\bo\b|\bbu\b|ayni|peki|ya )/.test(n)) && /(fiyat|kac|ne kadar|grafi|chart|\bac\b|goster|nedir|hakkinda|anlat|oynadi|degis|durum|kontrat)/.test(n);
  if (follow) r = await find(st.lastA.q, { cg: true });
  if (!r) return false;
  st.lastA = { q: r.kind === "hl" ? r.e.name : r.kind === "bist" ? r.sym + " bist" : r.sym || r.p?.name || q, sym: r.kind === "hl" ? r.e.name : r.sym || r.p?.symbol || null, lab: label(r), uq: q, t: Date.now() };
  st.aHist = (Array.isArray(st.aHist) ? st.aHist : []).filter(x => x.q !== st.lastA.q).concat([st.lastA]).slice(-10); K.save();
  return answerAsset(q, n, r);
});

/* Claude araçları: varlık bul (asla bellekten "ön piyasada / listelenmedi" deme), piyasa havası */
if (K.XT) { const O = (p, r = []) => ({ type: "object", properties: p, required: r });
  K.XT.tools.push({ name: "find_asset", description: "Bir coin, hisse (BIST/ABD), RWA, emtia, endeks ya da halka arz öncesi şirket kontratını bulur: Hyperliquid ana borsa ve TÜM yan borsaları (trade.xyz, EntropyIO, Paragon, Kinetiq…), Borsa İstanbul, ABD hisseleri, perp DEX projelerinin TGE durumu ve CoinGecko. Fiyat, 24 sa değişim, hacim, kontrat adı, TGE yapıp yapmadığını döndürür. Listeleme/TGE/fiyat sorularında KENDİ BİLGİNE GÜVENME, önce bunu çağır.", input_schema: O({ query: { type: "string", description: "Kullanıcının yazdığı ad ya da sembol (ör. 'ANT', 'Anthropic', 'THYAO', 'Extended', 'altın')" } }, ["query"]) },
    { name: "open_asset", description: "find_asset ile aynı mantıkla varlığın grafik/işlem ya da hisse sayfasını açar.", input_schema: O({ query: { type: "string" } }, ["query"]) },
    { name: "market_mood", description: "Genel piyasa havası: kripto (BTC/ETH/HYPE, yükselen oranı, fonlama), ABD (S&P, Nasdaq, VIX, altın, dolar, petrol), BIST 100, korku endeksi, haber tonu, günlük görüş; −10…+10 puan.", input_schema: O({}) });
  Object.assign(K.XT.run, {
    find_asset: async a => { const r = await find(String(a.query || "")); return r ? await describe(r) : { hata: "bulunamadı", not: "Hyperliquid tüm borsalar, BIST, ABD listesi ve CoinGecko'da yok." }; },
    open_asset: async a => PA.cyraFind.openTool(a.query || ""),
    market_mood: async () => { const v = await mood(); return { etiket: v.lab[0], puan: Math.round(v.sc * 10) / 10, ozet: v.S, veri: v.P }; } });
  Object.assign(K.XT.stat, { find_asset: "borsalarda arıyorum", open_asset: "açıyorum", market_mood: "piyasanın havasını okuyorum" }); }
K.SYS = K.SYS || []; K.SYS.push(() => (st.lastA && Date.now() - st.lastA.t < 12 * 36e5 ? `Son konuşulan varlık: ${st.lastA.lab || st.lastA.q} (kullanıcı "onun grafiği / peki fiyatı / bunu" derse bunu kastediyor). ` : "") + ((st.aHist || []).length > 1 ? `Son konuşulan varlıklar (eskiden yeniye): ${(st.aHist || []).slice(-6).map(x => x.lab || x.q).join(", ")}; "bir önceki", "ikisini karşılaştır" bunlara göre. ` : "") + "Kullanıcıya daha önce söylediği bir şeyi asla yeniden sordurma; hafızaya ve konuşma geçmişine bak, emin değilsen en olası anlamla ilerle ve kısaca belirt. Kullanıcı Türkçe dışında bir dilde yazarsa o dilde yanıt ver. Bir coin/hisse/RWA/proje hakkında fiyat, listeleme ya da TGE sorusunda önce find_asset aracını kullan; kendi eğitim bilgine dayanarak 'ön piyasada', 'listelenmedi', 'bulunamadı' deme. Hyperliquid'de hisse ve RWA'lar yan borsalarda (trade.xyz 'xyz:', EntropyIO 'io:', Paragon 'para:') işlem görür; grafik için open_asset kullan." + (st.newsOrig ? " Kullanıcı haberleri orijinal dilinde istiyor." : ""));
/* cyraagent'ın open_chart aracı da her borsayı bulsun */
if (K.XT) K.XT.run.open_chart = async a => PA.cyraFind.openTool(a.coin || "");

/* ================= Ayarlar ================= */
K.EXTRA.push(() => `<h3 class="mt">Piyasa ve hatırlatmalar</h3>
  <label class="cyrow"><input type="checkbox" data-cywd="pulse"${st.pulse !== false ? " checked" : ""}> Panel'de “Cyra · piyasa nabzı” kartı (5 dk'da bir)</label>
  <label class="cyrow"><input type="checkbox" data-cywd="wkVoice"${st.wkVoice !== false ? " checked" : ""}> Pazar akşamı (18:00 sonrası) haftalık sesli değerlendirme</label>
  <label class="cyrow"><input type="checkbox" data-cywd="preLes"${st.preLes !== false ? " checked" : ""}> İşlem açarken derslerimizi ve ruh hâlimi hatırlat</label>
  <label class="cyrow"><input type="checkbox" data-cywd="newsOrig"${st.newsOrig ? " checked" : ""}> Haberleri orijinal dilinde oku (çevirme)</label>
  <p class="sub">Ruh hâli kaydı: ${st.moodLog.length} not (yalnızca bu cihazda). ${st.moodLog.length ? `<button type="button" class="btn sm" data-cywd="clrmood">Sil</button>` : ""}</p>`);
document.addEventListener("change", e => { const c = e.target.closest?.("#cyraBox [data-cywd]"); if (!c) return; st[c.dataset.cywd] = c.checked; K.save(); if (c.dataset.cywd === "pulse") st.pulse ? pulse() : pulseDraw(); });
document.addEventListener("click", e => { const b = e.target.closest?.("#cyraBox button[data-cywd='clrmood']"); if (b && confirm("Ruh hâli notları silinsin mi?")) { st.moodLog = []; K.save(); K.drawSet?.(); } });
K.drawSet?.();
})();
