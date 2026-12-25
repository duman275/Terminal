/* Quantico – son dakika: çok önemli haberler ana ekranda ve tüm sekmelerin üstünde.
   Veri: 1) tarayıcıdan CANLI: kripto CryptoCompare (60 sn), ABD/makro/BIST RSS (CNBC, Nasdaq, Google Haberler; 2 dk; tarayıcıya kapalı
   akışlar RSS çevirici/aracılarla okunur) 2) data/news_live.json (GitHub saatlik veri görevi, daha geniş kaynak listesi).
   Habere dokununca: özet, kaynağa git, ilgili varlıklar ve seçilen varlığın canlı grafiği (Hyperliquid mumları + anlık işlemler;
   ABD hisseleri 7/24 Hyperliquid trade[XYZ] kontratlarından, kripto perp'ten). Hyperliquid'de olmayanlar için ayrıntılı arama. */
"use strict";
(() => {
const { $, esc } = PA;
const D = PA.sd = PA.sd || { items: [], asOf: null, seen: {}, etag: null };
const SEEN = "pa-sd-seen";
try { D.seen = JSON.parse(localStorage.getItem(SEEN) || "{}"); } catch { }
const GH = (() => { const m = location.hostname.match(/^([^.]+)\.github\.io$/); const r = location.pathname.split("/").filter(Boolean)[0]; return m && r ? `${m[1]}/${r}` : null; })();
const ago = t => { const m = (Date.now() / 1000 - t) / 60; return m < 1 ? "şimdi" : m < 60 ? Math.round(m) + " dk" : Math.round(m / 60) + " sa"; };
const lvl = i => i.imp >= 7 ? ["ÇOK ÖNEMLİ", "bad"] : i.imp >= 5 ? ["Önemli", "warn"] : ["Gündem", ""];
const KN = { us: "ABD", crypto: "Kripto", bist: "BIST" };

/* ---------- tarayıcıdan canlı haber ---------- */
const STRONG = ["plunge", "plummet", "crash", "soar", "skyrocket", "surge", "tumble", "record high", "all-time high", "earnings", "beats", "misses", "guidance", "downgraded", "upgraded to", "price target",
  "acquire", "acquisition", "merger", "bankrupt", "antitrust", "tariff", "probe", "lawsuit", "sec ", "hack", "exploit", "etf", "jump", "slump", "spike", "rally", "steps down", "resign",
  "rate cut", "rate hike", "fed ", "fomc", "powell", "cpi", "inflation", "jobs report", "halted", "breaking", "liquidat", "23/5", "24/5", "overnight trading", "extended hours", "trading hours",
  "çöktü", "rekor", "sert düş", "sert yüksel", "faiz kararı", "iflas", "tcmb", "enflasyon"];
const AS = [[/\bbitcoin\b|\bbtc\b/i, "crypto", "BTC"], [/\bether(eum)?\b|\beth\b/i, "crypto", "ETH"], [/\bsolana\b|\bsol\b/i, "crypto", "SOL"], [/hyperliquid|\bhype\b/i, "crypto", "HYPE"], [/\bvariational\b|\$var\b/i, "crypto", "VAR", "para:VAR"], [/\blighter\b.*\b(dex|lit|perps?|token)\b|\$lit\b/i, "crypto", "LIT"],
  [/\bcircle\b.*\b(usdc|arc|stablecoin|crcl|million|billion)\b|\bcrcl\b/i, "us", "CRCL"], [/\bcoinbase\b/i, "us", "COIN"], [/\brobinhood\b/i, "us", "HOOD"],
  [/\bxrp\b|ripple/i, "crypto", "XRP"], [/dogecoin|\bdoge\b/i, "crypto", "DOGE"], [/nvidia/i, "us", "NVDA"], [/tesla/i, "us", "TSLA"], [/\bapple\b/i, "us", "AAPL"], [/microsoft/i, "us", "MSFT"],
  [/amazon/i, "us", "AMZN"], [/alphabet|google/i, "us", "GOOGL"], [/\bmeta\b|facebook/i, "us", "META"], [/broadcom/i, "us", "AVGO"], [/s&p 500|s&p500/i, "us", "SP500"], [/nasdaq/i, "us", "XYZ100"],
  [/\bionq\b/i, "us", "IONQ"], [/rigetti/i, "us", "RGTI"], [/d-wave/i, "us", "QBTS"],
  [/borsa istanbul|bist ?100/i, "bist", "XU100"], [/thy\b|türk hava|turkish airlines/i, "bist", "THYAO"], [/aselsan/i, "bist", "ASELS"]];
const BIGS = new Set(["BTC", "ETH", "NVDA", "AAPL", "MSFT", "TSLA", "AMZN", "GOOGL", "META", "SP500", "XYZ100", "XU100"]);
const FEEDS = [["CNBC", "https://www.cnbc.com/id/100003114/device/rss/rss.html", "us"], ["CNBC Piyasalar", "https://www.cnbc.com/id/15839069/device/rss/rss.html", "us"],
  ["Nasdaq", "https://www.nasdaq.com/feed/rssoutbound?category=Markets", "us"], ["Google Haberler: ABD borsası", "https://news.google.com/rss/search?q=stock+market+when:1d&hl=en-US&gl=US&ceid=US:en", "us"],
  ["Google Haberler: Fed", "https://news.google.com/rss/search?q=Federal+Reserve+when:1d&hl=en-US&gl=US&ceid=US:en", "us"],
  ["Google Haberler: Borsa İstanbul", "https://news.google.com/rss/search?q=Borsa+%C4%B0stanbul+when:1d&hl=tr&gl=TR&ceid=TR:tr", "bist"],
  ["Cointelegraph", "https://cointelegraph.com/rss", "crypto"],
  /* perp DEX, stabil para, büyük anlaşmalar: genel kripto akışında az görünür */
  ["Google Haberler: Perp DEX", "https://news.google.com/rss/search?q=Hyperliquid+OR+%22perp+DEX%22+OR+%22onchain+derivatives%22+OR+%22Variational%22+crypto+when:2d&hl=en-US&gl=US&ceid=US:en", "crypto"],
  /* tokeni beklenen projeler: ortak sorguda Hyperliquid haberleri bunları listeden itiyordu */
  ["Google Haberler: Variational", "https://news.google.com/rss/search?q=Variational+(token+OR+TGE+OR+airdrop+OR+VAR+OR+Omni)+crypto+when:2d&hl=en-US&gl=US&ceid=US:en", "crypto"],
  ["Google Haberler: Anlaşmalar", "https://news.google.com/rss/search?q=crypto+(invests+OR+acquires+OR+raises+OR+backs+OR+%22joint+venture%22)+million+when:2d&hl=en-US&gl=US&ceid=US:en", "crypto"],
  ["Google Haberler: Güvenlik", "https://news.google.com/rss/search?q=(crypto+OR+DeFi+OR+bridge)+(hacked+OR+exploit+OR+drained)+when:1d&hl=en-US&gl=US&ceid=US:en", "crypto"],
  ["Google Haberler: Düzenleme ve listeleme", "https://news.google.com/rss/search?q=crypto+(SEC+OR+CFTC+OR+%22will+list%22+OR+delist+OR+%22token+unlock%22)+when:1d&hl=en-US&gl=US&ceid=US:en", "crypto"],
  /* kuantum: kuantum bilgisayarların kripto güvenliğine etkisi + kuantum şirketleri (IonQ, Rigetti, D-Wave, Quantinuum…) */
  ["Google Haberler: Kuantum ve kripto", "https://news.google.com/rss/search?q=quantum+(bitcoin+OR+crypto+OR+blockchain+OR+cryptography)+when:1d&hl=en-US&gl=US&ceid=US:en", "crypto"],
  ["Google Haberler: Kuantum bilişim", "https://news.google.com/rss/search?q=(%22quantum+computing%22+OR+IonQ+OR+Rigetti+OR+D-Wave+OR+Quantinuum)+when:1d&hl=en-US&gl=US&ceid=US:en", "us"],
  ["Google Haberler: Kuantum (TR)", "https://news.google.com/rss/search?q=kuantum+when:1d&hl=tr&gl=TR&ceid=TR:tr", "crypto"]];
/* büyük para anlaşması: söz + tutar → dolar */
const anlasma = s => { const m = /\$\s?(\d+(?:[.,]\d+)?)\s?(m|mn|million|b|bn|billion|milyon|milyar)\b/i.exec(s); return m && /\b(invest(s|ed|ing|ment)?|acquir\w+|acquisition|backs?|commits?|raises?|raised|stake|buys?|joint venture|merge[rs]?|takeover|funding round)\b|yatırım yap|satın al/i.test(s) ? parseFloat(m[1].replace(",", ".")) * (/^(b|milyar)/i.test(m[2]) ? 1e9 : 1e6) : 0; };
/* izlenen projenin token takvimi: 0 yok, 1 tarih/dağıtım, 2 erteleme (news_live.py ile aynı kural) */
const PROJE = /\b(variational|metric\.xyz|risex|rise chain|lighter|pacifica|nado|hyperliquid|metamask|polymarket)\b/i, TAKVIM = /\b(tge|tokenomics|airdrop|token (?:launch|sale|generation|economic\w*|allocation)|snapshot|claim(?:s|ing)?)\b|\$var\b/i, ERTELE = /\b(delay\w*|postpone\w*|push(?:es|ed) back|resched\w*|ertelendi|erteliyor|erteledi)\b/i;
/* Variational 24 Eylül: "geri alım ve token kullanımı TGE'den önce açıklanacak" */
const BEKLENEN = /\bvariational\b.*\b(buybacks?|utility|staking|revenue shar\w*|burns?|listing)\b/i;
const izlenen = s => PROJE.test(s) && !(/\blighter\b/i.test(s) && !/\b(variational|hyperliquid|risex|pacifica)\b/i.test(s) && !/\b(dex|lit|perps?|token|crypto|airdrop)\b/i.test(s));
/* şirket adı geçen yerel olay (kaza, hırsızlık, polis): piyasa haberi değil (news_live.py ile aynı) */
const YEREL = /\b(police|sheriff|stabb\w+|shooting|obituary|killed in|crash victim|family of|cargo|porch|theft suspect|car crash|fatal crash)\b/i;
const takvim = s => !PROJE.test(s) || !(TAKVIM.test(s) || BEKLENEN.test(s) || ERTELE.test(s) && /\btoken\b/i.test(s)) ? 0 : ERTELE.test(s) ? 2 : 1;
/* büyük olay iki gün, gerisi 12 saat kalır */
const omur = i => i.uzun ? 48 * 3600 : 12 * 3600;
const h32 = s => { let h = 5381; for (const c of String(s)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
const nt = s => String(s || "").toLowerCase().replace(/[^a-z0-9ğüşıöç ]/g, " ").split(/\s+/).filter(w => w.length > 3);
const LV = { items: [], at: 0, rssAt: 0, ok: {}, via: {} };
function score(title, desc, src) { const low = (title + " " + (desc || "")).toLowerCase(); const why = ["canlı"]; let imp = 1.5; const a = [];
  for (const [re, k, s, hl] of AS) if (re.test(title) && !a.some(x => x.s === s)) a.push({ k, s, hl: hl || k === "crypto" ? hl || s : k === "us" ? "xyz:" + s : undefined });
  if (a.some(x => BIGS.has(x.s))) { imp += 2; why.push("büyük şirket/coin"); } else if (a.length) imp += 1;
  if (/quantum|kuantum/i.test(title)) { imp += 1; why.push("kuantum"); }
  const st = STRONG.filter(w => low.includes(w)); if (st.length) { imp += 2 + Math.min(st.length - 1, 2) * 0.5; why.push("güçlü olay: " + st.slice(0, 3).join(", ").trim()); }
  const mv = [...title.matchAll(/(\d{1,3}(?:\.\d+)?)\s?%/g)].map(m => +m[1]); if (mv.length && /jump|soar|surge|plunge|tumble|fall|(?<!air)drop|sink|rise|rall|crash|slump|spike|yüksel|düş/i.test(low)) { const b = Math.max(...mv); imp += b >= 10 ? 3 : b >= 5 ? 2 : .5; why.push(`%${b} hareket`); }
  if (/\b(says|predicts|could|may|might|opinion|why|here's|what to know|explained)\b|\?/i.test(title) && !/\d+\s?%/.test(title)) { imp -= 2; why.push("yorum"); }
  const d = anlasma(title); if (d >= 5e7) { imp += d >= 2.5e8 ? 3.5 : 2.5; why.push("büyük anlaşma"); }
  if (izlenen(title)) { imp += 2; why.push("izlenen proje"); } if (YEREL.test(title)) { imp -= 5; why.push("yerel olay"); }
  const tk = takvim(title); if (tk) { imp += tk === 2 ? 6 : 5.5; why.push(tk === 2 ? "token takvimi ertelendi" : "token takvimi"); }
  return { imp, why, assets: a, uzun: d >= 1e8 || tk ? 1 : imp >= 6 ? 2 : 0 }; }
PA.sdSkor = (t, d) => score(t, d || "", "");
function addItem(o) { const t = o.t; if (!o.title || !/^https?:\/\//.test(o.url || "") || Date.now() / 1000 - t > 48 * 3600 || t > Date.now() / 1000 + 600) return;
  const id = "l" + h32(o.url); if (LV.items.some(x => x.id === id)) return; const w = new Set(nt(o.title));
  const dup = LV.items.find(x => { const xw = nt(x.title); const n = xw.filter(z => w.has(z)).length; return n >= Math.max(3, Math.floor(0.5 * Math.min(w.size, xw.length))); });
  /* aynı olayı yazan her yeni kaynak önemi artırır; yeni başlık daha önemliyse (ör. erteleme) onun puanı geçerli olur */
  if (dup) { const L = [...new Set([...(dup.srcs || [dup.src]), o.src])].slice(0, 6), yeni = L.length > (dup.srcs || []).length, s = score(o.title, o.desc, o.src); dup.srcs = L; if (s.imp > dup.imp0) { dup.imp = Math.min(10, dup.imp + s.imp - dup.imp0); dup.imp0 = s.imp; dup.why = s.why; dup.uzun ||= s.uzun; if (!dup.assets.length) dup.assets = s.assets; } if (yeni) dup.imp = Math.min(10, Math.round((dup.imp + .6) * 10) / 10); return; }
  const s = score(o.title, o.desc, o.src); if (Date.now() / 1000 - t > omur(s)) return; const age = (Date.now() / 1000 - t) / 3600; const imp = Math.round(Math.max(0, Math.min(10, s.imp - Math.max(0, age - 2) * (s.uzun === 1 ? .06 : s.uzun ? .12 : .25))) * 10) / 10;
  LV.items.push({ id, t, title: o.title, url: o.url, src: o.src, desc: (o.desc || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400), assets: s.assets, imp, imp0: s.imp, why: s.why, srcs: [o.src], live: true, uzun: s.uzun }); }
async function liveCrypto() { try { const d = await PA.getJSON("https://min-api.cryptocompare.com/data/v2/news/?lang=EN&sortOrder=latest");
    (d?.Data || []).slice(0, 40).forEach(n => addItem({ t: +n.published_on, title: n.title, url: n.url || n.guid, src: n.source_info?.name || n.source || "CryptoCompare", desc: n.body }));
    LV.ok.crypto = true; } catch { LV.ok.crypto = false; } }
/* RSS: önce RSS çevirici (JSON), olmazsa aracılarla ham XML */
const parseXml = (txt, src) => { const doc = new DOMParser().parseFromString(txt, "text/xml"); return [...doc.querySelectorAll("item")].map(it => { const g = n => it.querySelector(n)?.textContent || "";
  return { t: Math.floor(Date.parse(g("pubDate")) / 1000), title: g("title"), url: g("link"), src: /news\.google/.test(src) ? (g("source") || src) : src, desc: g("description") }; }).sort((a, b) => b.t - a.t).slice(0, 50); };   /* Google sonuçları tarihe göre sıralı değil: önce sırala, sonra kes */
const VIA = [async (u, n) => { const d = await PA.getJSON("https://api.rss2json.com/v1/api.json?rss_url=" + encodeURIComponent(u)); if (d?.status !== "ok") throw 0;
    return d.items.map(i => ({ t: Math.floor(Date.parse(String(i.pubDate).replace(" ", "T") + "Z") / 1000), title: i.title, url: i.link, src: n, desc: i.description })); },
  async (u, n) => { const r = await fetch("https://api.allorigins.win/raw?url=" + encodeURIComponent(u)); if (!r.ok) throw 0; return parseXml(await r.text(), n); },
  async (u, n) => { const r = await fetch("https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(u)); if (!r.ok) throw 0; return parseXml(await r.text(), n); }];
/* başka modüller için: RSS adresini aracı zinciriyle oku (Metric haberleri vb.) */
PA.fetchRss = async (u, n) => { for (let k = 0; k < VIA.length; k++) { try { const L = await VIA[k](u, n); if (L.length) return L; } catch { } } return []; };
async function liveRss() { await Promise.all(FEEDS.map(async ([n, u]) => { const start = LV.via[n] ?? (/news\.google/.test(u) ? 1 : 0);   /* çevirici yalnız ilk 10 haberi verir; Google akışında önce ham RSS */
  for (let k = 0; k < VIA.length; k++) { const i = (start + k) % VIA.length; try { const L = await VIA[i](u, n); if (!L.length) continue; L.forEach(addItem); LV.via[n] = i; LV.ok[n] = true; return; } catch { } }
  LV.ok[n] = false; })); }
async function live() { const now = Date.now(); const jobs = [];
  if (now - LV.at > 55e3) { LV.at = now; jobs.push(liveCrypto()); } if (now - LV.rssAt > 115e3) { LV.rssAt = now; jobs.push(liveRss()); }
  await Promise.all(jobs); LV.items = LV.items.filter(x => Date.now() / 1000 - x.t < omur(x)).sort((a, b) => b.t - a.t).slice(0, 400); }
PA.liveNews = LV;
async function load() {
  const srcs = [...(GH ? [[`https://api.github.com/repos/${GH}/contents/data/news_live.json`, true], [`https://raw.githubusercontent.com/${GH}/HEAD/data/news_live.json?t=${Math.floor(Date.now() / 6e4)}`]] : []),
    ["data/news_live.json?t=" + Math.floor(Date.now() / 6e4)]];
  for (const [u, api] of srcs) {
    try {
      const h = api ? { Accept: "application/vnd.github.raw+json", ...(D.etag ? { "If-None-Match": D.etag } : {}) } : {};
      const r = await fetch(u, { headers: h }); if (r.status === 304) return false; if (!r.ok) continue;
      if (api) D.etag = r.headers.get("ETag"); const d = await r.json(); if (!d?.items) continue;
      const fresh = d.items.filter(i => !D.items.some(x => x.id === i.id));
      D.items = d.items; D.asOf = d.asOf;
      for (const i of fresh) if (i.imp >= 7 && !D.seen[i.id] && Date.now() / 1000 - i.t < 3 * 3600) { D.seen[i.id] = Date.now(); PA.notify?.("sd:" + i.id, "Son dakika: " + PA.trT(i.title), (i.assets || []).map(a => a.s).join(", ") + " · " + i.src, 12); }
      try { const keep = Object.fromEntries(Object.entries(D.seen).filter(([, v]) => Date.now() - v < 3 * 864e5)); localStorage.setItem(SEEN, JSON.stringify(keep)); } catch { }
      return true;
    } catch { }
  }
  return false;
}
const top = () => { const all = [...D.items]; for (const x of LV.items) { const w = new Set(nt(x.title));
    if (all.some(y => y.url === x.url || nt(y.title).filter(z => w.has(z)).length >= Math.max(3, Math.floor(0.5 * Math.min(w.size, nt(y.title).length))))) continue; all.push(x); }
  return all.filter(i => Date.now() / 1000 - i.t < omur(i)).sort((a, b) => b.imp - a.imp || b.t - a.t); };
PA.sdTop = () => { try { return top(); } catch { return []; } };
const feed = () => top().slice().sort((a, b) => b.t - a.t);
/* varlıkların 24 saatlik değişimi: Hyperliquid ana perp + trade[XYZ] + Entropi (dakikada bir), BIST için anlık BIST verisi */
const CHG = {}; let chgAt = 0;
async function loadChg() {
  if (Date.now() - chgAt < 55e3) return; chgAt = Date.now();
  await Promise.all([null, "xyz", "io", "para"].map(async dex => { try {
    const [m, c] = await PA.hlCtx(dex, 60e3);
    m.universe.forEach((u, i) => { const x = c[i] || {}; const p = +(x.markPx || x.midPx), pv = +x.prevDayPx; if (p && pv) CHG[u.name] = (p / pv - 1) * 100; }); } catch { } }));
}
const chgOf = a => { if (a.hl && CHG[a.hl] != null) return CHG[a.hl]; if (a.k === "crypto" && CHG[a.s] != null) return CHG[a.s]; if (a.k === "us" && CHG["xyz:" + a.s] != null) return CHG["xyz:" + a.s];
  if (a.k === "bist") { const q = PA.bist?.q?.[a.s]; if (q?.d1 != null) return q.d1; } return null; };
const chip = (a, id) => { const c = chgOf(a); return `<button class="pill ${c == null ? "" : c >= 0 ? "good" : "bad"}" data-sda="${esc(id)}|${esc(a.k)}|${esc(a.s)}|${esc(a.hl || "")}" title="${KN[a.k] || ""} · 24 saatlik değişim · grafiği aç">${esc(a.s)}${c == null ? "" : " " + (c >= 0 ? "+" : "") + PA.num(c, 2) + "%"}</button>`; };
/* haber tonu: önce sunucunun değeri (news.py tone), yoksa tarayıcıda kelime tahmini; başlığın orijinal diliyle */
const toneOf = i => { if (i._tone) return i._tone; const t = PA.newsTone(i.title, i.desc); if (!t.s && i.tone) { t.s = i.tone > 0 ? 1 : -1; } return (i._tone = t); };
const ek = (f, ...a) => { try { return PA.haberEkip?.[f]?.(...a) || ""; } catch { return ""; } };   /* ekip yorumu: yalnızca sahibin cihazında yüklenen modül doldurur */
/* süzgeç, "daha fazla" ve "sen yokken": son bakış yalnızca cihazda */
const SZ = { f: "hepsi", n: 12 }, SON = "pa-sd-son"; let son0 = 0, gizT = 0; try { son0 = +localStorage.getItem(SON) || 0; } catch { }
const sonYaz = () => { try { localStorage.setItem(SON, Math.floor(Date.now() / 1000)); } catch { } };
document.addEventListener("visibilitychange", () => { if (document.hidden) { gizT = Date.now(); sonYaz(); } else if (gizT && Date.now() - gizT > 30 * 6e4) { son0 = Math.floor(gizT / 1000); SZ.n = 12; } });
addEventListener("pagehide", sonYaz);
const benSet = () => { const S = new Set(), e = x => x && S.add(String(x).split(":").pop().replace(/^k(?=[A-Z]{2,})/, "").toUpperCase()); (PA.hlAcct?.st?.positions || []).forEach(p => +p.szi && e(p.coin)); Object.values(PA.S?.watch || {}).flat().forEach(x => e(typeof x === "string" ? x : x?.s)); return S; };
const cins = i => i.cat || (i.assets || [])[0]?.k || "";
const SUZ = { hepsi: ["Hepsi", () => true], ben: ["Beni ilgilendiren", (i, B) => (i.assets || []).some(a => B.has(a.s)) || izlenen(i.title)], kripto: ["Kripto", i => /crypto|kripto/.test(cins(i))], makro: ["Makro", i => cins(i) === "makro" || /\b(fed|inflation|tariff|yield|war|ceasefire)\b|faiz|enflasyon|savaş/i.test(i.title)], us: ["ABD", i => /^(us|abd)$/.test(cins(i))], bist: ["BIST", i => (i.assets || []).some(a => a.k === "bist") || cins(i) === "bist"] };
const kacan = F => !son0 || Date.now() / 1000 - son0 < 1800 ? [] : F.filter(i => i.t > son0 && i.t * 1000 < T0 && i.imp >= 5); const T0 = Date.now();
document.addEventListener("click", e => { const s = e.target.closest?.("[data-sdsz]"); if (s) { SZ.f = s.dataset.sdsz; SZ.n = 12; renderCard(); return; } if (e.target.closest?.("[data-sdcok]")) { SZ.n += 20; renderCard(); return; } if (e.target.closest?.("[data-sdgor]")) { son0 = 0; renderCard(); } });
function row(i) {
  const [l, c] = lvl(i);
  return `<div class="news" style="padding:8px 0;border-bottom:1px solid var(--line);cursor:pointer" data-sdo="${esc(i.id)}">
    <div class="flex"><span><span class="pill ${c}">${l}</span> <b>${esc(PA.trT(i.title))}</b></span></div>
    ${ek("satir", i)}<div class="sub sdalt"><span>${ago(i.t)} · ${esc(i.src)}${(i.srcs || []).length > 1 ? ` +${i.srcs.length - 1} kaynak` : ""}</span> ${PA.tonePill(toneOf(i), i.assets)} ${(i.assets || []).map(a => chip(a, i.id)).join(" ")}</div></div>`;
}
/* Panel: en önemli 3 haber + kapalı akış; Haberler sekmesi: 5 haber + açık akış. Üstte yazılan haber akışta tekrarlanmaz. */
const AC = { sdBox: false, sdBoxH: true }, ACM = { sdBox: false, sdBoxH: true };
document.addEventListener("toggle", e => { const b = e.target.closest?.("#sdBox, #sdBoxH"); if (b && e.target.matches("details.sdak")) AC[b.id] = e.target.open; if (b && e.target.matches("details.sdmasa")) ACM[b.id] = e.target.open; }, true);
function renderCard() {
  const L = top(), F = feed(); const nOk = Object.values(LV.ok).filter(Boolean).length, nAll = Object.keys(LV.ok).length;
  const st = nAll ? `<span class="pill ${nOk ? "good" : "bad"}">● canlı ${nOk}/${nAll} kaynak</span>` : '<span class="pill">● bağlanıyor</span>';
  const B = L.filter(i => i.imp >= 4), kart = (id, n) => { const U = B.slice(0, n), B0 = benSet(), FS = F.filter(i => !U.includes(i) && SUZ[SZ.f][1](i, B0)), F1 = FS.slice(0, SZ.n), KC = kacan(F).slice(0, 5); return `<div class="flex" style="flex-wrap:wrap;gap:6px"><h2 style="margin:0">Son dakika</h2><span class="sub">${st} ${F[0] ? "son haber " + ago(F[0].t) + " önce" : ""}</span><button class="btn sm" data-trtog style="margin-left:auto">${localStorage.getItem("pa-tr-off") === "1" ? "Türkçe göster" : "Orijinal dil"}</button></div>
    ${ek("ozet", L).replace("<details ", ACM[id] ? "<details open " : "<details ")}
    ${KC.length ? `<div class="note mt"><div class="flex"><b>Sen yokken ${KC.length} önemli haber geldi</b><button class="btn sm" data-sdgor style="margin-left:auto">Gördüm</button></div>${KC.map(i => `<div style="margin-top:6px"><a href="#" data-sdo="${esc(i.id)}">${esc(PA.trT(i.title))}</a> <span class="sub">${ago(i.t)}</span></div>`).join("")}</div>` : ""}
    ${L.length ? U.map(row).join("") || '<p class="sub mt">Şu an çok önemli haber yok.</p>' : '<p class="sub mt">Haberler yükleniyor…</p>'}
    <details class="mt sdak"${AC[id] ? " open" : ""}><summary><b>Canlı akış</b> <span class="sub">${FS.length} haber</span></summary><div class="seg seg-sm mt">${Object.entries(SUZ).map(([k, v]) => `<button data-sdsz="${k}" class="${SZ.f === k ? "on" : ""}">${v[0]}</button>`).join("")}</div>${F1.map(row).join("") || '<p class="sub mt">Bu süzgeçte haber yok.</p>'}${FS.length > F1.length ? `<button class="btn sm mt" data-sdcok>Daha fazla (${FS.length - F1.length})</button>` : ""}
    <p class="sub mt">Kripto haberleri dakikada, ABD/makro/BIST haberleri 2 dakikada bir tarayıcıdan gelir; GitHub saatlik taramasıyla birleşir. Habere dokun: özet, kaynak ve ilgili varlığın canlı grafiği. ▲ olumlu / ▼ olumsuz / ● nötr: haberin tonu (başlıktaki kelimelerden tahmin); coin etiketindeki % ise 24 saatlik fiyat değişimi. Çok önemli yeni haberde bildirim gelir.</p></details>`; };
  for (const el of document.querySelectorAll("#sdBox, #sdBoxH")) el.__set = kart(el.id, el.id === "sdBox" ? 3 : 5);
}
function renderBar() {
  const b = $("#sdBar"); if (!b) return; const i = top().find(x => x.imp >= 7 && Date.now() / 1000 - x.t < 2 * 3600 && !D.seen["bar:" + x.id]);
  if (!i) { b.hidden = true; return; }
  b.hidden = false; b.__set = `<span class="pill bad">SON DAKİKA</span> <a href="#" data-sdo="${esc(i.id)}">${esc(PA.trT(i.title))}</a> <span class="sub">${ago(i.t)}</span> <button class="btn sm" data-sdx="${esc(i.id)}" aria-label="Kapat">✕</button>`;
}

/* ---------- haber ayrıntısı + ilgili varlığın canlı çok piyasalı görünümü (assets/asset.js) ---------- */
let AV = null;
const closeWs = () => { AV?.close(); AV = null; };
function openItem(id, pick) {
  const i = D.items.find(x => x.id === id) || LV.items.find(x => x.id === id); if (!i) return; const m = $("#sdModal"); if (!m) return;
  const A = i.assets || []; const sel = pick || A.find(a => a.hl) || A[0];
  const [l, c] = lvl(i);
  m.querySelector(".mbox").innerHTML = `<div class="flex"><span class="pill ${c}">${l}</span><button class="btn" id="sdClose">Kapat</button></div>
    <h2 class="mt" style="margin-bottom:4px">${esc(PA.trT(i.title))}</h2>
    <div class="sub">${esc(i.src)} · ${ago(i.t)} önce${(i.srcs || []).length > 1 ? ` · ${i.srcs.length} kaynak: ${esc(i.srcs.join(", "))}` : ""}</div>
    ${i.desc ? `<p>${esc(PA.trT(i.desc, 400))}</p>` : ""}
    <div class="mt">${PA.tonePill(toneOf(i), i.assets)} <span class="sub">haber tonu${toneOf(i).w.length ? ": " + esc(toneOf(i).w.join(", ")) : ""} · başlıktaki kelimelerden tahmin, yatırım tavsiyesi değildir</span></div>
    <div id="sdEkip"></div>
    ${(i.why || []).length ? `<div class="sub">Neden önemli: ${(i.why || []).map(w => `<span class="pill">${esc(w)}</span>`).join(" ")}</div>` : ""}
    <div class="row mt"><a class="btn pri" href="${esc(i.url)}" target="_blank" rel="noopener">Haberin tamamı ↗</a>
      ${A.map(a => `<button class="btn ${sel && a.s === sel.s ? "pri" : ""}" data-sda="${esc(i.id)}|${esc(a.k)}|${esc(a.s)}|${esc(a.hl || "")}">${esc(a.s)} <span class="sub">${KN[a.k] || ""}</span></button>`).join("")}</div>
    ${sel ? `<div class="mt" id="sdAsset"></div>` : ""}`;
  ek("kutu", m.querySelector("#sdEkip"), i);
  m.hidden = false; document.body.style.overflow = "hidden"; D.seen["bar:" + i.id] = Date.now(); renderBar();
  closeWs(); if (sel && sel.k !== "bist") AV = PA.assetView(m.querySelector("#sdAsset"), sel);
  else if (sel) m.querySelector("#sdAsset").innerHTML = `<div class="note">${esc(sel.s)} BIST hissesi. <button class="btn sm" data-sdsr="${esc(sel.s)}">${esc(sel.s)} ayrıntılı analiz ve grafik</button></div>`;
}
function closeModal() { const m = $("#sdModal"); closeWs(); if (m) { m.hidden = true; m.querySelector(".mbox").innerHTML = ""; } document.body.style.overflow = ""; }

document.addEventListener("click", e => {
  const a = e.target.closest("[data-sda]"); if (a) { e.preventDefault(); e.stopPropagation(); const [id, k, s, hl] = a.dataset.sda.split("|"); openItem(id, { k, s, hl }); return; }
  const o = e.target.closest("[data-sdo]"); if (o) { e.preventDefault(); openItem(o.dataset.sdo); return; }
  const x = e.target.closest("[data-sdx]"); if (x) { D.seen["bar:" + x.dataset.sdx] = Date.now(); renderBar(); return; }
  const sr = e.target.closest("[data-sdsr]"); if (sr) { const s = sr.dataset.sdsr; closeModal(); PA.loadBist?.(); PA.openSearch?.(s); return; }
  if (e.target.closest("#sdClose") || e.target.id === "sdModal") closeModal();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#sdModal")?.hidden) closeModal(); });

async function cycle() { if (document.hidden) return; await Promise.all([load(), loadChg(), live()]); notifyLive(); renderCard(); renderBar(); }
/* canlı akıştan gelen çok önemli yeni haberde de bildirim (dosyadakiyle aynı kural) */
function notifyLive() { for (const i of LV.items) if (i.imp >= 7 && !D.seen[i.id] && Date.now() / 1000 - i.t < 3600) { D.seen[i.id] = Date.now(); PA.notify?.("sd:" + i.id, "Son dakika: " + PA.trT(i.title), (i.assets || []).map(a => a.s).join(", ") + " · " + i.src, 12); } }
document.addEventListener("click", e => { if (!e.target.closest("[data-trtog]")) return; try { localStorage.getItem("pa-tr-off") === "1" ? localStorage.removeItem("pa-tr-off") : localStorage.setItem("pa-tr-off", "1"); } catch { } PA.renderSoon?.(); PA.sdRender?.(); });
PA.sdRender = () => { try { renderCard(); renderBar(); } catch { } };
const base = PA.views.panel; if (base) PA.views.panel = () => { base(); renderCard(); };
const baseH = PA.views.haber; if (baseH) PA.views.haber = () => { baseH(); renderCard(); };
cycle(); setInterval(cycle, 60e3);
document.addEventListener("visibilitychange", () => { if (!document.hidden) cycle(); });
})();
