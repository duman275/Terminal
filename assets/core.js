/* Quantico – çekirdek: durum, yardımcılar, veri yükleme, grafikler */
"use strict";
const PA = window.PA = {};
const $ = PA.$ = s => document.querySelector(s);
const $$ = PA.$$ = s => [...document.querySelectorAll(s)];
const esc = PA.esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CG = PA.CG = "https://api.coingecko.com/api/v3";
const KEY = "portfoy-asistani-v2";
/* depo adresi sitenin kendi adresinden çıkarılır (kullanici.github.io/Depo): depo adı değişse de çalışır, kod içinde sabit depo adı yok */
/* kendi alan adı (app.cybernetic.xyz): site aynı depodan yayınlanır, veri yedeği için depo adı bilinir */
const OWN = { "cybernetic.xyz": "duman275/Terminal" };
const GH_REPO = PA.GH_REPO = (() => { const h = location.hostname.toLowerCase(); const own = Object.keys(OWN).find(d => h === d || h.endsWith("." + d)); if (own) return OWN[own];
  const m = h.match(/^([^.]+)\.github\.io$/); const r = location.pathname.split("/").filter(Boolean)[0]; return m && r ? `${m[1]}/${r}` : null; })();
const REPO_RAW = GH_REPO ? [`https://raw.githubusercontent.com/${GH_REPO}/HEAD/data/`] : [];

/* ---------------- Analist profilleri (yöntem özetleri; görüş uydurulmaz) ---------------- */
PA.DEFAULT_ANALYSTS = [
  { id: "cowen", name: "Benjamin Cowen", handle: "benjamincowen", type: "makro", weight: 1.3, horizon: "Orta-Uzun",
    focus: "Veri odaklı döngü ve makro analiz (Into The Cryptoverse)",
    method: "Logaritmik regresyon bantları, risk metriği, BTC dominansı, ALT/BTC pariteleri, Fed politikası ve işsizlik. Ara seçim yılı mevsimselliği ve 4 yıllık döngünün tekrarlarını takip eder.",
    indicators: ["Risk metriği", "Log regresyon", "BTC dominansı", "ETH/BTC", "20H SMA / 21H EMA", "Ara seçim yılı"] },
  { id: "alden", name: "Lyn Alden", handle: "LynAldenContact", type: "makro", weight: 1.2, horizon: "Uzun",
    focus: "Küresel likidite ve para sistemi analizi",
    method: "Küresel M2 / likidite, mali baskınlık (fiscal dominance), bütçe açıkları, dolar endeksi ve borç dinamikleri. BTC'yi uzun vadeli sert para olarak değerlendirir.",
    indicators: ["Küresel M2", "DXY", "Bütçe açığı", "Reel faiz", "MB bilançoları"] },
  { id: "loukas", name: "Bob Loukas", handle: "BobLoukas", type: "dongu", weight: 1.1, horizon: "Orta",
    focus: "Zaman döngüleri (cycle) analizi",
    method: "BTC'nin ~4 yıllık ana döngüsü, haftalık ve günlük döngü dipleri, sola/sağa çevrili döngüler ile tepe-dip zamanlaması.",
    indicators: ["4 yıllık döngü", "Haftalık döngü dibi", "Günlük döngü dibi", "Döngü çevrilmesi"] },
  { id: "efebulduk", name: "Efe Bulduk", handle: "efebulduk", type: "mikro", weight: 0.8, horizon: "Kısa-Orta",
    focus: "Finans danışmanı; YouTube 'Canlı Cüzdan' yayınları", method: "Türev piyasası pozisyonlaması (CME vadeli–spot farkı, fonlama, long/short dağılımı), makro korelasyonlar (altın, ABD hisseleri) ve altcoin seçimi.", indicators: ["CME spread", "Long/short dağılımı", "Fonlama", "Altcoin"] },
  { id: "efloud", name: "Efloud", handle: "Efloud", type: "mikro", weight: 0.8, horizon: "Kısa",
    focus: "BTC teknik analiz (LTF/HTF) ve spot DCA", method: "Kısa ve uzun zaman dilimlerinde destek/direnç seviyeleri, HTF kapanışları ve BTC dominansı. Yatırım tarafında spot düzenli alımı (DCA) tercih ediyor.", indicators: ["LTF / HTF seviyeler", "BTC dominansı", "Spot DCA"] }
];
/* Kullanıcının listesinde olmayan analistlerin verileri (X paylaşımı, isabet karnesi, günlük özet) arayüzde gösterilmez. */
PA.PROTO_X = ["metricxyz"];
PA.myAnalystIds = () => new Set((PA.S?.analysts || []).map(a => a.id));
PA.myHandles = () => new Set([...(PA.S?.analysts || []).map(a => String(a.handle || "").toLowerCase()), ...PA.PROTO_X]);
/* Güvenlik: dış widget'lar (TradingView, X) sayfamızda kod çalıştırmaz; yalnızca kendi alan adlarındaki çerçevede (iframe) açılır.
   Çerçeve başka kaynaktan olduğu için uygulamanın verisine ve işlem anahtarına erişemez. */
PA.frame = (src, h) => { const f = document.createElement("iframe"); f.src = src; f.loading = "lazy"; f.referrerPolicy = "no-referrer";
  f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"); f.style.cssText = `width:100%;height:${h || 400}px;border:0;display:block`; return f; };
PA.tvFrame = (kind, cfg, h) => { const loc = cfg.locale || PA.tvLocale?.() || "tr"; const c = { ...cfg }; delete c.locale; const H = h || cfg.height || 400;
  return PA.frame(`https://www.tradingview-widget.com/embed-widget/${kind}/?locale=${encodeURIComponent(loc)}#${encodeURIComponent(JSON.stringify({ width: "100%", height: H, ...c }))}`, H); };
PA.safeUrl = u => /^https?:\/\//i.test(String(u || "")) ? String(u) : "#";
/* Hız: sık güncellenen alanlarda yalnızca değişen içerik DOM'a yazılır */
PA.setHTML = (el, html) => { if (!el) return false; if (el._h === html && el.firstChild === el._f) return false; el.innerHTML = html; el._h = html; el._f = el.firstChild; return true; };
/* tablo: başlık + anahtarlı satırlar; sıra aynıysa yalnızca değişen satırlar değiştirilir */
/* el.__set = html → yalnızca değiştiyse yazar (uzun şablonlarda kısa kullanım) */
try { Object.defineProperty(Element.prototype, "__set", { set(v) { PA.setHTML(this, v); }, configurable: true }); } catch { }
PA.patchRows = (el, head, rows) => {
  if (!el) return; const keys = rows.map(r => r.k).join("\u0001");
  if (el._head !== head || el._keys !== keys || !el._rows || el.firstChild !== el._f) { el.innerHTML = head + rows.map(r => r.html).join(""); el._head = head; el._keys = keys; el._rows = rows.map(r => r.html); el._rc = []; el._h = null; el._f = el.firstChild; return; }
  const trs = el.querySelectorAll(":scope > tbody > tr, :scope > tr"); const off = trs.length - rows.length;
  /* değişen satırda yalnızca değişen hücre yazılır (satırı/resmi baştan kurmak tüm tabloyu yeniden yerleştiriyordu) */
  const rc = el._rc || (el._rc = []);
  rows.forEach((r, i) => { if (el._rows[i] === r.html) return; el._rows[i] = r.html; const tr = trs[i + off]; if (!tr) return;
    const t = document.createElement("template"); t.innerHTML = r.html.trim(); const n = t.content.firstElementChild; if (!n) return;
    const nc = [...n.children].map(c => c.outerHTML), oc = rc[i] || (tr.children.length === nc.length ? [...tr.children].map(c => c.outerHTML) : null);
    if (!oc || oc.length !== nc.length || n.tagName !== tr.tagName || n.getAttribute("data-asset") !== tr.getAttribute("data-asset") || tr.children.length !== nc.length) { tr.replaceWith(n); rc[i] = nc; return; }
    for (let j = 0; j < nc.length; j++) if (nc[j] !== oc[j]) { const a = tr.children[j], b = n.children[j];
      if (a.className !== b.className) a.className = b.className; if (a.innerHTML !== b.innerHTML) a.innerHTML = b.innerHTML; }
    rc[i] = nc; });
};
PA.TYPE_LBL = { makro: "Makro", dongu: "Döngü", mikro: "Mikro / Teknik" };
PA.STANCES = [[-2, "Çok ayı"], [-1, "Ayı"], [0, "Nötr"], [1, "Boğa"], [2, "Çok boğa"]];

PA.DEFAULT_AIRDROPS = [
  { id: "variational", name: "Variational", kind: "perp", status: "TGE 20 Ocak 2027 (Arc ağı); Q4 2026'dan ertelendi. Airdrop için Omni'de kayıt ve şart imzası gerekiyor", points: 0, totalPoints: 10000000, weekly: 150000,
    allocPct: 32, tgeDate: "2027-01-20", peer: "Variational", fdvs: [1000, 1500, 2000, 2500, 3000],
    note: "Toplam puan TAHMİNDİR, resmi veriyle düzelt. %32 genesis airdrop ve haftalık ~150 bin puan ikincil kaynaklardan alınmıştır.", url: "https://omni.variational.io" },
  { id: "metric", name: "Metric (metric.xyz)", kind: "dex", status: "Puan programı (token onaylı değil)", points: 0, totalPoints: 0, weekly: 1000000, start: "2026-10-15",
    allocPct: 10, tgeDate: "", peer: "", fdvs: [50, 100, 200, 400, 800],
    note: "Haftalık 1 milyon puan, 15 Ekim 2026'dan geriye dönük sayılıyor. Token/airdrop henüz vaat edilmedi; dağıtım oranı tahmindir.", url: "https://metric.xyz" },
  { id: "risex", name: "RISEx (RISE Chain)", kind: "perp", status: "Puan programı Season 1 sürüyor · TGE en geç 2027 Q2 sonu (ekip)", points: 0,
    walletPts: {}, myWeekly: 0,
    totalPoints: 0, base: 1600000, weekly: 200000, start: "2026-07-20", allocPct: 10, tgeDate: "2027-06-30", peer: "RISEx", fdvs: [250, 500, 1000, 1500, 2500],
    note: "Toplam puan tahminidir: Season 0 1,5 Mn + Genesis 100 Bin + her salı 200 Bin. Airdrop payı açıklanmadı (%10 varsayım, değiştirebilirsin).", url: "https://rise.trade" },
];

PA.RISK = {
  muhafazakar: { base: { btc: 40, eth: 10, alt: 5, stable: 25, hisse: 15, diger: 5 }, desc: "Ağırlık BTC, nakit ve hisselerde; altcoin payı küçük." },
  dengeli: { base: { btc: 40, eth: 15, alt: 15, stable: 12, hisse: 15, diger: 3 }, desc: "BTC çekirdek; ETH, seçili altcoin ve hisselerle çeşitlendirme, makul nakit tamponu." },
  agresif: { base: { btc: 35, eth: 20, alt: 28, stable: 7, hisse: 10, diger: 0 }, desc: "Altcoin payı yüksek; oynaklık ve düşüş riski belirgin şekilde fazla." },
};
PA.CATS = { btc: "BTC", eth: "ETH", alt: "Altcoin", stable: "Stabil / Nakit", hisse: "Hisse (ABD/BIST)", diger: "Diğer", opsiyon: "Opsiyon" };
PA.CAT_COL = { btc: "var(--c1)", eth: "var(--c2)", alt: "var(--c3)", stable: "var(--c4)", hisse: "var(--c6)", diger: "var(--c5)", opsiyon: "var(--warn)" };
PA.STABLES = ["usdt", "usdc", "dai", "fdusd", "tusd", "usde", "pyusd", "usdh", "usd1", "try", "usd", "tl"];

/* ---------------- Durum ---------------- */
const defaultState = PA.defaultState = () => ({
  assets: [], trades: [], wallets: [], options: [],
  analysts: PA.DEFAULT_ANALYSTS.map(a => ({ ...a, stance: null, note: "", source: "", updated: "", track: [] })),
  /* yeni kurulum boş airdrop listesiyle başlar (sahibinin takip ettiği projeler başkasına görünmez); kullanıcı kendi airdroplarını ekler */
  airdrops: [],
  settings: { risk: "dengeli", mix: 20, intelW: 30, th: 5, ccy: "usd", theme: "", accent: "", lang: "tr", dataUrl: "", mode: "sade", pcShow: {}, hideTabs: [], owner: false, addedAirdrops: PA.DEFAULT_AIRDROPS.map(a => a.id) },
});
function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch { }
  if (!s) { try { const old = JSON.parse(localStorage.getItem("portfoy-asistani-v1")); if (old) s = { ...defaultState(), assets: old.assets || [], settings: { ...defaultState().settings, ...(old.settings || {}) },
    analysts: defaultState().analysts.map(a => ({ ...a, ...((old.analysts || []).find(o => o.id === a.id) || {}) })) }; } catch { } }
  /* görünüm modu: yeni kurulum Sade başlar; bu sürümden önce kurulmuş cihaz alıştığı tam (Pro) görünümde kalır */
  if (s && s.settings && !s.settings.mode) s.settings.mode = "pro";
  /* gizli sekmeler: yeni kurulumda SPX6900 gizli; bu sürümden önce kurulmuş cihaz (sahibi) tüm sekmeleri görmeye devam eder */
  /* sahip cihaz: kişisel sekmeler (SPX6900, Variational, Metric) yalnızca burada ya da özel anahtar girilmiş cihazda görünür.
     Bu sürümden önce kurulmuş, SPX'i gizlememiş ve Variational kartı olan cihaz sahibinkidir; yeni kurulumlar değildir. */
  if (s && s.settings && s.settings.owner == null) { const h = s.settings.hideTabs; s.settings.owner = (!Array.isArray(h) || !h.includes("spx")) && (s.airdrops || []).some(a => a.id === "variational"); }
  if (s && s.settings && !Array.isArray(s.settings.hideTabs)) s.settings.hideTabs = [];
  s = s || defaultState();
  const d = defaultState();
  for (const k of Object.keys(d)) if (s[k] == null) s[k] = d[k];
  s.settings = { ...d.settings, ...s.settings };
  /* X adı düzeltmeleri, yinelenen analistleri birleştirme, yeni varsayılan analistleri ekleme */
  const FIX = { intocryptoverse: "benjamincowen" };
  s.analysts.forEach(a => { a.handle = String(a.handle || "").replace(/^@/, "").trim(); if (FIX[a.handle.toLowerCase()]) a.handle = FIX[a.handle.toLowerCase()];
    const byH = PA.DEFAULT_ANALYSTS.find(x => x.handle && x.handle.toLowerCase() === a.handle.toLowerCase()); if (byH && a.id !== byH.id && !s.analysts.some(o => o.id === byH.id)) a.id = byH.id; });
  const keyOf = a => (a.handle ? "h:" + a.handle.toLowerCase() : "n:" + String(a.name || "").toLowerCase().trim());
  const uniq = new Map();
  for (const a of s.analysts) { const k = keyOf(a); const prev = uniq.get(k);
    if (!prev) { uniq.set(k, a); continue; }
    if (prev.stance == null && a.stance != null) { prev.stance = a.stance; prev.updated = a.updated; }
    if (!prev.note && a.note) prev.note = a.note; if (!prev.source && a.source) prev.source = a.source; prev.track = [...(prev.track || []), ...(a.track || [])]; }
  s.analysts = [...uniq.values()];
  s.settings.addedDefaults = s.settings.addedDefaults || [];
  for (const def of PA.DEFAULT_ANALYSTS) if (!s.settings.addedDefaults.includes(def.id)) { s.settings.addedDefaults.push(def.id);
    if (!s.analysts.some(a => a.id === def.id || keyOf(a) === keyOf(def))) s.analysts.push({ ...def, stance: null, note: "", source: "", updated: "", track: [] }); }
  s.analysts.forEach(a => { const def = PA.DEFAULT_ANALYSTS.find(x => x.id === a.id);
    if (def && (!a.focus || !a.method)) Object.assign(a, { focus: a.focus || def.focus, method: a.method || def.method, indicators: a.indicators?.length ? a.indicators : def.indicators, type: a.type || def.type });
    if (def && (/^Profili kendi takibine/.test(a.method || "") || /^Destek\/direnç, trend yapısı ve fiyat hareketi/.test(a.method || ""))) Object.assign(a, { focus: def.focus, method: def.method, indicators: def.indicators });
    a.track = a.track || []; if (!a.handle) a.handle = (PA.DEFAULT_ANALYSTS.find(x => x.id === a.id) || {}).handle || ""; });
  /* yeni varsayılan airdroplar bir kez eklenir */
  s.settings.addedAirdrops = s.settings.addedAirdrops || [];
  PA.DEFAULT_AIRDROPS.forEach(d => { if (!s.airdrops.some(a => a.id === d.id) && !s.settings.addedAirdrops.includes(d.id) && d.id === "risex") { s.airdrops.push({ ...d }); } if (!s.settings.addedAirdrops.includes(d.id)) s.settings.addedAirdrops.push(d.id); });
  /* Extended TGE yaptı (XTEN, 2026-12): airdrop listesinden bir kez çıkarılır */
  if (!s.settings.rmExtended) { s.airdrops = (s.airdrops || []).filter(a => !/extended/i.test((a.id || "") + " " + (a.name || ""))); s.settings.rmExtended = 1; }
  /* Variational TGE 20 Ocak 2027'ye ertelendi (24 Aralık 2026): eski varsayılan tarih/durum bir kez güncellenir; elle yazılan tarih korunur */
  if (!s.settings.varTge27) { (s.airdrops || []).forEach(a => { if (a.id !== "variational") return; const d = PA.DEFAULT_AIRDROPS.find(x => x.id === "variational"); if (!a.tgeDate || a.tgeDate < "2027-01-01") a.tgeDate = d.tgeDate; if (/Q4 2026/.test(a.status || "")) a.status = d.status; }); s.settings.varTge27 = 1; }
  /* uygulama adı Cybernetic: simge bir kez Cybernetic'e çevrilir (sonra Ayarlar'dan değiştirilebilir) */
  if (s.settings.logoVer !== 3) { s.settings.logo = "cyk-md"; delete s.settings.logoFx; delete s.settings.homeIcon; s.settings.logoVer = 3; }   /* tek şirket logosu: üçlü düğüm, mürdüm (v1058) */
  if (s.settings.zeminVer !== 1) { s.settings.accent = "murdum"; s.settings.background = ""; s.settings.zeminVer = 1; }   /* şirket renkleri bir kez uygulanır; Ayarlar → Görünüm → Tema'dan değişir */
  if (s.settings.wVer !== 2) { s.settings.mix = 20; s.settings.intelW = 30; s.settings.wVer = 2; }
  (s.airdrops || []).forEach(a => { if (a.id === "metric") { if (!a.start) a.start = "2026-10-15"; if (a.totalPoints === 6000000) a.totalPoints = 0; } });
  return s;
}
PA.S = load();
PA.save = () => { try { localStorage.setItem(KEY, JSON.stringify(PA.S)); } catch { } };

/* Bellekteki piyasa verisi */
PA.M = { prices: {}, usdtry: null, btc: null, ethbtc: null, global: null, fng: null, markets: null, intel: null,
  deribit: {}, wallets: {}, errors: [], loaded: {} };

/* ---------------- Yardımcılar ---------------- */
PA.toast = m => { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(PA.toast._t); PA.toast._t = setTimeout(() => t.classList.remove("on"), 2600); };
PA.fx = () => PA.S.settings.ccy === "try" && PA.M.usdtry ? PA.M.usdtry : 1;
PA.money = (usd, dec) => {
  if (usd == null || isNaN(usd)) return "—";
  const tr = PA.S.settings.ccy === "try" && PA.M.usdtry;
  const v = usd * (tr ? PA.M.usdtry : 1);
  const d = dec ?? (Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 1 ? 2 : 6);
  return PA.nf(d, { style: "currency", currency: tr ? "TRY" : "USD", minimumFractionDigits: Math.min(d, 2) }).format(v);
};
/* Hız: Intl.NumberFormat oluşturmak pahalı; ayar başına bir kez oluşturulup yeniden kullanılır */
const NF = new Map(); PA.nf = (d, extra) => { const k = d + "|" + (extra ? JSON.stringify(extra) : ""); let f = NF.get(k);
  if (!f) { f = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: d, ...(extra || {}) }); NF.set(k, f); } return f; };
/* Para birimi: üstteki USD/TRY seçimi tüm $ biçimlendiricilerini çevirir (PA.usd, PA.big, grafik eksenleri). */
PA.cs = () => PA.fx() !== 1 ? "₺" : "$";
PA.usd = (v, d) => { if (v == null || isNaN(v)) return "—"; v = v * PA.fx(); const a = Math.abs(v);
  if (d == null) d = a >= 1000 || a === 0 ? 0 : a >= 1 ? 2 : Math.min(8, 1 - Math.floor(Math.log10(a)) + 2);
  return PA.cs() + PA.nf(d).format(v); };
PA.bigN = v => { if (v == null || isNaN(v)) return "—"; const a = Math.abs(v); // birimsiz kısaltma (adet, puan, adres sayısı)
  const f = (x, d) => PA.nf(d).format(+x.toFixed(d)); return a >= 1e12 ? f(v / 1e12, 2) + " T" : a >= 1e9 ? f(v / 1e9, 2) + " Mr" : a >= 1e6 ? f(v / 1e6, 1) + " Mn" : a >= 1e3 ? f(v / 1e3, 1) + " Bin" : f(v, 0); };
PA.big = v => v == null || isNaN(v) ? "—" : (v < 0 ? "-" : "") + PA.cs() + PA.bigN(Math.abs(v * PA.fx()));
PA.num = (v, d = 2) => v == null || isNaN(v) ? "—" : PA.nf(d).format(v);
PA.pct = (x, d = 1) => x == null || isNaN(x) ? "—" : (x > 0 ? "+" : "") + PA.nf(d, { minimumFractionDigits: d }).format(+x.toFixed(d) || 0) + "%";
/* Borsa renkleri (tüm grafik, emir defteri ve akışlarda ortak; birbirinden bariz ayrı) */
PA.EXC = { "Hyperliquid": "#14b8a6", "Binance F": "#eab308", "Binance": "#f97316", "Bybit F": "#ec4899", "Bybit": "#a855f7", "OKX F": "#6366f1", "OKX": "#0ea5e9", "Coinbase": "#1e3a8a", "Lighter": "#84cc16", "trade[XYZ]": "#0d9488", "Entropi": "#f43f5e" };
PA.exColor = src => { const s = String(src || ""); if (/hyperliquid|^hl/i.test(s)) return PA.EXC.Hyperliquid; if (/binance/i.test(s)) return /vadeli| F$|perp|fut/i.test(s) ? PA.EXC["Binance F"] : PA.EXC.Binance;
  if (/bybit/i.test(s)) return / F$|vadeli|perp/i.test(s) ? PA.EXC["Bybit F"] : PA.EXC.Bybit; if (/okx/i.test(s)) return / F$|vadeli|perp/i.test(s) ? PA.EXC["OKX F"] : PA.EXC.OKX; if (/coinbase/i.test(s)) return PA.EXC.Coinbase; if (/lighter/i.test(s)) return PA.EXC.Lighter; if (/kraken/i.test(s)) return "#7c5cff"; if (/robinhood/i.test(s)) return "#ccff00"; if (/upbit/i.test(s)) return "#0a3ea8"; return "#94a3b8"; };
PA.exDot = src => `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${PA.exColor(src)};margin-right:4px;vertical-align:middle"></span>`;
PA.cls = x => x > 0 ? "pos" : x < 0 ? "neg" : "";
PA.clamp = (x, a, b) => Math.max(a, Math.min(b, x));
PA.sma = a => a.reduce((s, x) => s + x, 0) / a.length;
PA.median = a => { const b = a.filter(x => x != null && !isNaN(x)).sort((x, y) => x - y); if (!b.length) return null; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
PA.quantile = (a, q) => { const b = a.filter(x => x != null && !isNaN(x)).sort((x, y) => x - y); if (!b.length) return null; const p = (b.length - 1) * q, lo = Math.floor(p); return b[lo] + (b[Math.min(lo + 1, b.length - 1)] - b[lo]) * (p - lo); };
PA.emaSeries = (a, n) => { const k = 2 / (n + 1); let e = a[0]; return a.map((x, i) => i ? (e = x * k + e * (1 - k)) : e); };
PA.normCdf = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp(-x * x / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
const DF = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric" });
PA.fmtDate = d => { if (!d) return "—"; const t = new Date(d); return isNaN(t) ? "—" : DF.format(t); };
PA.daysTo = d => Math.round((new Date(d) - new Date()) / 864e5);
PA.ago = iso => { if (!iso) return "—"; const h = (Date.now() - new Date(iso)) / 36e5; return h < 1 ? "az önce" : h < 24 ? Math.round(h) + " saat önce" : Math.round(h / 24) + " gün önce"; };
PA.heat = (v, max = 1) => { if (v == null) return ""; const t = PA.clamp(Math.abs(v) / max, 0, 1) * 55;
  return `background:color-mix(in srgb, ${v >= 0 ? "var(--good)" : "var(--bad)"} ${t.toFixed(0)}%, transparent)`; };
async function getJSON(url, opts) { if (!opts?.signal && AbortSignal.timeout) opts = { ...opts, signal: AbortSignal.timeout(30e3) }; /* v1011: zayıf bağlantıda takılan istek sırayı kilitlemesin */ const r = await fetch(url, opts); if (!r.ok) throw new Error(r.status + " " + url.slice(0, 80)); return r.json(); }
PA.getJSON = getJSON;
/* Türkçe sayı girişi: "90.000" → 90000, "0,8" → 0.8, "1.250,5" → 1250.5 */
PA.parseNum = v => { let t = String(v ?? "").trim().replace(/\s/g, ""); if (!t) return NaN;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(",", ".");
  return parseFloat(t); };

/* ---------------- Veri yükleme ---------------- */
/* Paralel indirilir (eskiden 15 dosya sırayla bekleniyordu). Tarayıcı önbelleği doğrulanır (cache: no-cache → ETag / Last-Modified):
   dosya değişmediyse sunucu 304 döner, veri yeniden inmez; içerik aynıysa (aynı ETag) yeniden ayrıştırılmaz, eski nesne kalır. */
const DV = {};
/* Hafif açılış: yalnızca sahibin gizli sekmelerinin (spx/hype/var/risex) ve Winning Circle'ın (wc) verisi, sahibin cihazında ya da
   sekme açılınca (PA.needData) indirilir; bir kez yüklenen dosya saatlik yenilemede güncel tutulur. */
/* Sekme görünümüne sonradan eklenecek parça: görünüm henüz yüklenmediyse (isteğe bağlı sekme) yüklendikten sonra uygulanır (app.js PA.lazyTab) */
PA.viewHooks = {}; PA.hookView = (t, f) => { if (PA.views?.[t]) f(); else (PA.viewHooks[t] = PA.viewHooks[t] || []).push(f); };
PA.isOwner = () => PA.priv?.verified?.() === true;
const PRIV_D = ["spx", "hype", "var", "risex"], LAZY_D = ["wc", "pro"];
PA.loadDaily = async only => {
  const bases = [PA.S.settings.dataUrl, "data/", ...REPO_RAW].filter(Boolean);
  const own = PA.isOwner();
  const list = only || ["markets", "intel", "xfeed", "notify", "alerts_state", "derive", "efe_wallet", "risex", "spx", "pfcf", "chains", "pro", "hype", "var", "wc"]
    .filter(n => PA.M[n] || !(LAZY_D.includes(n) || (!own && PRIV_D.includes(n))));
  await Promise.all(list.map(async name => {
    for (const b of bases) {
      try { const u = b.replace(/\/?$/, "/") + name + ".json"; const raw = !/^(data\/|\.\/data\/)$/.test(b);
        const r = await fetch(raw ? u + "?t=" + Math.floor(Date.now() / 6e5) : u, { cache: "no-cache" }); if (!r.ok) throw 0;
        const v = r.headers.get("etag") || r.headers.get("last-modified"); const k = b + name;
        if (v && DV[k] === v && PA.M[name]) { PA.M.loaded[name] = b; return; }
        PA.M[name] = await r.json(); PA.M.loaded[name] = b; if (v) DV[k] = v; return; } catch { }
    }
  }));
};
PA.needData = names => { const miss = names.filter(n => !PA.M[n]); return miss.length ? PA.loadDaily(miss) : Promise.resolve(); };

PA.loadMarket = async () => {
  const M = PA.M, S = PA.S; M.errors = [];
  const ids = [...new Set(["bitcoin", "ethereum", "tether", "solana", "binancecoin", "hyperliquid", "polygon-ecosystem-token",
    ...S.assets.filter(a => a.cgId).map(a => a.cgId), ...Object.values(M.wallets).flatMap(w => (w.items || []).map(i => i.cgId).filter(Boolean))])];
  const jobs = [
    getJSON(`${CG}/simple/price?ids=${ids.join(",")}&vs_currencies=usd,try&include_24hr_change=true`).then(d => { M.prices = d; if (d.tether?.try) M.usdtry = d.tether.try / d.tether.usd; }),
    getJSON(`${CG}/coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily`).then(d => { M.btc = d.prices; }),
    getJSON(`${CG}/coins/ethereum/market_chart?vs_currency=btc&days=120&interval=daily`).then(d => { M.ethbtc = d.prices; }),
    getJSON(`${CG}/global`).then(d => { M.global = d.data; }).catch(() => getJSON("data/categories.json?t=" + Math.floor(Date.now() / 9e5)).then(d => { if (d.global) M.global = d.global; }).catch(() => { })),
    getJSON(`https://api.alternative.me/fng/?limit=30`).then(d => { M.fng = d.data; PA.fngBir(); }),
    /* CMC korku endeksi (Binance'teki de CMC verisi): önce doğrudan, olmazsa saatlik sunucu dosyası data/fng.json */
    (async () => { const now = Math.floor(Date.now() / 1000);
      try { const d = (await getJSON(`https://api.coinmarketcap.com/data-api/v3/fear-greed/chart?start=${now - 864000}&end=${now}`, { signal: AbortSignal.timeout(8000) })).data;
        const nw = d.historicalValues?.now || d.dataList?.at(-1); if (nw?.score == null) throw 0; M.fngCmc = { v: Math.round(+nw.score), c: nw.name, src: "canlı" }; PA.fngBir(); }
      catch { try { const f = await getJSON("data/fng.json?t=" + Math.floor(Date.now() / 9e5)); if (f.cmc?.v != null) { M.fngCmc = { ...f.cmc, src: "saatlik" }; PA.fngBir(); } } catch { } } })(),
    PA.loadOpt("BTC"), PA.loadOpt("ETH"), PA.loadOpt("SOL"), PA.loadOpt("HYPE"),
  ];
  const res = await Promise.allSettled(jobs);
  res.forEach(r => { if (r.status === "rejected") M.errors.push(String(r.reason?.message || r.reason)); });
  if (!M.usdtry) { const t = M.markets?.stocks?.bist?.find(x => x.sym === "USDTRY=X"); if (t) M.usdtry = t.last; }
  if (M.errors.length > 3) PA.toast("Bazı canlı veriler alınamadı. Biraz sonra yenile.");
};

/* Deribit opsiyon zinciri (canlı; başarısızsa günlük özet kullanılır) */
PA.LINEAR_OPT = ["SOL", "HYPE"];
PA.OPT_ASSETS = ["BTC", "ETH", "SOL", "HYPE"];
/* spot: önce uygulamadaki canlı fiyat (Binance/Hyperliquid akışı, 2 dk'dan yeni), yoksa CoinGecko (5 dk), yoksa günlük veri */
PA.spotOf = a => { const lv = PA.live?.px?.[a]; if (lv?.p && Date.now() - (lv.at || 0) < 120e3) return lv.p; return spotSlow(a); };
const spotSlow = a => ({ BTC: PA.M.prices.bitcoin?.usd ?? PA.M.markets?.onchain?.price, ETH: PA.M.prices.ethereum?.usd ?? PA.M.markets?.onchain?.eth?.price, SOL: PA.M.prices.solana?.usd, HYPE: PA.M.prices.hyperliquid?.usd })[a] ?? PA.live?.px?.[a]?.p ?? PA.M.derive?.assets?.[a]?.spot;
/* aynı adres 60 sn içinde yeniden istenirse paylaşılır (SOL ve HYPE aynı ~190 KB'lık USDC opsiyon listesini kullanır) */
/* Hyperliquid metaAndAssetCtxs ortak önbellek: aynı veri birden çok modülde (live.js, sondakika.js) ayrı ayrı istenmesin */
const HLC = {}; PA.hlCtx = (dex, maxAge = 4e3) => { const k = dex || ""; if (!/^(canli|sektor|hype)$/.test(PA.curTab?.() || "")) maxAge = Math.max(maxAge, k ? 60e3 : 30e3); /* mobil veri: liste ~70 KB; başka sekmede 30 sn, yan borsa listesi 60 sn yeter (canlı fiyat WebSocket’ten gelir) */ const c = HLC[k]; if (c && Date.now() - c.t < maxAge) return c.p;
  const p = PA.getJSON("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dex ? { type: "metaAndAssetCtxs", dex } : { type: "metaAndAssetCtxs" }) });
  HLC[k] = { t: Date.now(), p }; p.catch(() => { if (HLC[k]?.p === p) delete HLC[k]; }); return p; };
const SH = {}; const shared = u => { const c = SH[u]; if (c && Date.now() - c.t < 60e3) return c.p; const p = getJSON(u); SH[u] = { t: Date.now(), p }; p.catch(() => delete SH[u]); return p; };
PA.loadDeribit = async cur => {
  const base = "https://www.deribit.com/api/v2/public/get_book_summary_by_currency";
  /* BTC/ETH: ters (coin cinsinden) opsiyonlar; SOL/HYPE: USDC ile işlem gören doğrusal opsiyonlar.
     Fiyatlar her durumda "dayanak birimi" cinsine çevrilir, böylece mark × F = dolar fiyatı olur. */
  const lin = PA.LINEAR_OPT.includes(cur);
  const [o, f] = await Promise.all([shared(`${base}?currency=${lin ? "USDC" : cur}&kind=option`), lin ? Promise.resolve({ result: [] }) : getJSON(`${base}?currency=${cur}&kind=future`)]);
  const by = {}; const now = Date.now();
  for (const x of o.result) {
    if (lin && !x.instrument_name.startsWith(cur + "_USDC-")) continue;
    const [, exp, kRaw, cp] = x.instrument_name.split("-"); const k = kRaw.replace("d", ".");
    const e = by[exp] = by[exp] || { exp, F: x.underlying_price, rows: {} };
    const r = e.rows[k] = e.rows[k] || { k: +k };
    r[cp] = { iv: x.mark_iv, oi: x.open_interest || 0, mark: lin ? x.mark_price / x.underlying_price : x.mark_price, name: x.instrument_name };
  }
  const MON = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
  const parse = s => { const m = s.match(/^(\d{1,2})([A-Z]{3})(\d{2})$/); return m ? Date.UTC(2000 + +m[3], MON[m[2]], +m[1], 8) : null; };
  const exps = Object.values(by).map(e => {
    const t = parse(e.exp); const T = (t - now) / (365 * 864e5); if (!(T > 0)) return null;
    const rows = Object.values(e.rows).sort((a, b) => a.k - b.k);
    const atm = rows.reduce((b, r) => Math.abs(r.k - e.F) < Math.abs(b.k - e.F) ? r : b, rows[0]);
    const ivs = [atm.C?.iv, atm.P?.iv].filter(Boolean); const iv = ivs.length ? PA.sma(ivs) / 100 : null;
    const coi = rows.reduce((s, r) => s + (r.C?.oi || 0), 0), poi = rows.reduce((s, r) => s + (r.P?.oi || 0), 0);
    const pain = S => rows.reduce((s, r) => s + (r.C?.oi || 0) * Math.max(0, S - r.k) + (r.P?.oi || 0) * Math.max(0, r.k - S), 0);
    const maxPain = rows.reduce((b, r) => pain(r.k) < pain(b.k) ? r : b, rows[0]).k;
    const ivAt = (m, cp) => { const r = rows.reduce((b, r) => Math.abs(r.k - e.F * m) < Math.abs(b.k - e.F * m) ? r : b, rows[0]); return r[cp]?.iv; };
    return { exp: e.exp, date: new Date(t).toISOString().slice(0, 10), T, F: e.F, atmIV: iv && iv * 100, callOI: coi, putOI: poi, pcRatio: coi ? poi / coi : null,
      maxPain, skew90_110: (ivAt(0.9, "P") || 0) - (ivAt(1.1, "C") || 0), rows };
  }).filter(Boolean).sort((a, b) => a.T - b.T);
  PA.M.deribit[cur] = { live: true, expiries: exps, futures: f.result, at: new Date().toISOString() };
};
/* Derive opsiyon özeti (data/derive.json) → Deribit ile aynı biçim. Vade adı Deribit gibi "26MAR27" olur. */
const MONS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
PA.dvExp = s => `${+s.slice(6, 8)}${MONS[+s.slice(4, 6) - 1]}${s.slice(2, 4)}`;
PA.deriveFor = cur => {
  const a = PA.M.derive?.assets?.[cur]; if (!a) return null;
  const now = Date.now();
  const expiries = a.expiries.map(e => {
    const t = Date.UTC(+e.exp.slice(0, 4), +e.exp.slice(4, 6) - 1, +e.exp.slice(6, 8), 8); const T = (t - now) / (365 * 864e5); if (!(T > 0)) return null;
    const F = e.fwd || a.spot;
    const rows = (e.chain || []).map(r => ({ k: r.k, C: r.civ ? { iv: r.civ, oi: r.coi || 0, mark: (r.cm || 0) / F, bid: r.cbid, ask: r.cask, d: r.cd } : undefined,
      P: r.piv ? { iv: r.piv, oi: r.poi || 0, mark: (r.pm || 0) / F, bid: r.pbid, ask: r.pask, d: r.pd } : undefined }));
    return { exp: PA.dvExp(e.exp), date: new Date(t).toISOString().slice(0, 10), T, F, atmIV: e.atmIv, callOI: e.callOi, putOI: e.putOi, pcRatio: e.pcr,
      maxPain: e.maxPain, skew90_110: e.skew25, skew25: e.skew25, oiUsd: e.oiUsd, topOi: e.topOi, rows };
  }).filter(Boolean).sort((x, y) => x.T - y.T);
  return expiries.length ? { live: false, src: "Derive", expiries, futures: [], at: PA.M.derive.asOf, spot: a.spot, oiUsd: a.oiUsd, pcr: a.pcr } : null;
};
PA.deriveAssets = () => Object.keys(PA.M.derive?.assets || {});
/* OKX opsiyon zinciri (Deribit erişilemezse; Türkiye'den erişilebilir, CORS açık).
   BTC/ETH ters (coin cinsinden), SOL/HYPE USD cinsinden (_UM). Mark fiyatı "dayanak birimi"ne çevrilir: mark × F = dolar. */
PA.loadOkx = async cur => {
  const uly = cur + "-USD"; const base = "https://www.okx.com/api/v5";
  const [sm, mp, oi] = await Promise.all([getJSON(`${base}/public/opt-summary?uly=${uly}`), getJSON(`${base}/public/mark-price?instType=OPTION&uly=${uly}`), getJSON(`${base}/public/open-interest?instType=OPTION&uly=${uly}`)]);
  const mark = Object.fromEntries((mp.data || []).map(x => [x.instId, +x.markPx])); const oim = Object.fromEntries((oi.data || []).map(x => [x.instId, +x.oiCcy]));
  const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]; const by = {}; const now = Date.now();
  for (const x of sm.data || []) {
    const [, q, d, k, cp] = x.instId.split("-"); const um = q.includes("_UM"); const F = +x.fwdPx;
    if (um && (cur === "BTC" || cur === "ETH")) continue;   // BTC/ETH'de coin cinsinden (daha likit) aile kullanılır
    const exp = `${+d.slice(4, 6)}${MON[+d.slice(2, 4) - 1]}${d.slice(0, 2)}`;
    const e = by[exp] = by[exp] || { exp, F, t: Date.UTC(2000 + +d.slice(0, 2), +d.slice(2, 4) - 1, +d.slice(4, 6), 8), rows: {} };
    const r = e.rows[k] = e.rows[k] || { k: +k };
    const m = mark[x.instId]; r[cp] = { iv: +x.markVol * 100, oi: oim[x.instId] || 0, mark: m == null ? null : um ? m / F : m, name: x.instId, d: +(x.deltaBS ?? x.delta) };
  }
  const exps = Object.values(by).map(e => {
    const T = (e.t - now) / (365 * 864e5); if (!(T > 0)) return null;
    const rows = Object.values(e.rows).sort((a, b) => a.k - b.k);
    const atm = rows.reduce((b, r) => Math.abs(r.k - e.F) < Math.abs(b.k - e.F) ? r : b, rows[0]);
    const ivs = [atm.C?.iv, atm.P?.iv].filter(Boolean); const iv = ivs.length ? PA.sma(ivs) : null;
    const coi = rows.reduce((s, r) => s + (r.C?.oi || 0), 0), poi = rows.reduce((s, r) => s + (r.P?.oi || 0), 0);
    const pain = S_ => rows.reduce((s, r) => s + (r.C?.oi || 0) * Math.max(0, S_ - r.k) + (r.P?.oi || 0) * Math.max(0, r.k - S_), 0);
    const ivAt = (m, cp) => { const r = rows.reduce((b, r) => Math.abs(r.k - e.F * m) < Math.abs(b.k - e.F * m) ? r : b, rows[0]); return r[cp]?.iv; };
    return { exp: e.exp, date: new Date(e.t).toISOString().slice(0, 10), T, F: e.F, atmIV: iv, callOI: coi, putOI: poi, pcRatio: coi ? poi / coi : null,
      maxPain: rows.reduce((b, r) => pain(r.k) < pain(b.k) ? r : b, rows[0]).k, skew90_110: (ivAt(0.9, "P") || 0) - (ivAt(1.1, "C") || 0), rows };
  }).filter(Boolean).sort((a, b) => a.T - b.T);
  if (!exps.length) throw new Error("OKX " + cur + " boş");
  PA.M.deribit[cur] = { live: true, src: "OKX", expiries: exps, futures: [], at: new Date().toISOString() };
};
/* Önce Deribit, olmazsa OKX */
PA.loadOpt = async cur => { try { await PA.loadDeribit(cur); PA.M.deribit[cur].src = PA.M.deribit[cur].src || "Deribit"; } catch (e) { await PA.loadOkx(cur); } };
PA.optionsFor = cur => {
  const live = PA.M.deribit[cur];
  if (live?.expiries?.length) return live;
  const d = PA.M.markets?.options?.[cur];
  if (d) return { live: false, expiries: d.expiries.map(e => ({ ...e, rows: [] })), futures: d.futures, at: PA.M.markets.updated };
  return PA.deriveFor(cur);
};
/* Lognormal yüzdelik ve olasılık */
PA.lnQuantile = (F, iv, T, z) => { const sd = iv / 100 * Math.sqrt(T); return F * Math.exp(-0.5 * sd * sd + z * sd); };
PA.probAbove = (F, iv, T, K) => { const sd = iv / 100 * Math.sqrt(T); if (!sd) return F > K ? 1 : 0; return PA.normCdf((Math.log(F / K) - 0.5 * sd * sd) / sd); };
PA.Z = { 10: -1.2816, 25: -0.6745, 50: 0, 75: 0.6745, 90: 1.2816 };
/* Vadeye göre IV interpolasyonu (toplam varyans üzerinden) */
PA.ivForDate = (cur, dateStr) => {
  const o = PA.optionsFor(cur); if (!o) return null;
  const T = (new Date(dateStr) - Date.now()) / (365 * 864e5); if (T <= 0) return null;
  const ex = o.expiries.filter(e => e.atmIV); if (!ex.length) return null;
  let a = ex[0], b = ex[ex.length - 1];
  for (let i = 0; i < ex.length - 1; i++) if (ex[i].T <= T && ex[i + 1].T >= T) { a = ex[i]; b = ex[i + 1]; break; }
  const w = b.T === a.T ? 0 : PA.clamp((T - a.T) / (b.T - a.T), 0, 1.5);
  const va = (a.atmIV / 100) ** 2 * a.T, vb = (b.atmIV / 100) ** 2 * b.T;
  const v = Math.max(va + (vb - va) * w, 1e-6);
  return { T, iv: Math.sqrt(v / T) * 100, F: a.F + (b.F - a.F) * w, from: a.exp, to: b.exp };
};

/* ---------------- Grafikler (bağımlılıksız SVG) ---------------- */
/* Hız: grafikler toplu çizilir; önce tüm genişlikler tek seferde ölçülür (tek yerleşim hesabı), sonra hepsi çizilir */
const LCQ = new Map(); let lcRaf = 0;
PA.lineChart = (el, series, opts = {}) => { if (!el) return; LCQ.set(el, [series, opts]); if (!lcRaf) lcRaf = requestAnimationFrame(() => { lcRaf = 0; const jobs = [...LCQ]; LCQ.clear();
  const ws = jobs.map(([e]) => e.isConnected ? e.clientWidth : 0); jobs.forEach(([e, [sr, op]], i) => { if (e.isConnected) { try { lineChartNow(e, sr, { ...op, _w: ws[i] }); } catch (er) { console.error(er); } } }); }); };
/* v915: korku endeksi her ekranda aynı: alternative.me + CoinMarketCap ortalaması (asıl alternative.me değeri .alt'ta) */
PA.fngBir = () => { const f = PA.M?.fng?.[0], c = PA.M?.fngCmc?.v; if (!f || c == null || !isFinite(+c)) return; if (f.alt == null) f.alt = f.value;
  const v = Math.round((+f.alt + +c) / 2); f.value = String(v); f.value_classification = v <= 24 ? "Extreme Fear" : v <= 46 ? "Fear" : v <= 54 ? "Neutral" : v <= 75 ? "Greed" : "Extreme Greed"; };
PA.lineChartNow = (el, series, opts = {}) => lineChartNow(el, series, opts);
function lineChartNow(el, series, opts = {}) {
  if (opts.fmt && PA.fx() !== 1) { const f0 = opts.fmt, fx = PA.fx(), D = String.fromCharCode(36); // sabit "$" yazan eksen biçimlerini TL'ye çevir
    opts = { ...opts, fmt: v => { const r = String(f0(v)); return r.includes(D) ? String(f0(v * fx)).split(D).join("₺") : r; } }; }
  const W = Math.max(320, Math.round((opts._w ?? el.clientWidth) || opts.w || 600)), H = opts.h || Math.round(Math.min(300, Math.max(200, W * 0.42))), P = { l: 52, r: opts.endLabels ? 96 : 10, t: 10, b: 22 };
  const log = !!opts.log; const tf = v => log ? Math.log10(v) : v;
  const all = series.flatMap(s => s.data.map(d => d[1])).filter(x => x != null && (!log || x > 0));
  if (!all.length) { el.innerHTML = '<div class="sub">Veri yok</div>'; return; }
  const xs = series.flatMap(s => s.data.map(d => +new Date(d[0])));
  const x0 = opts.x0 ?? Math.min(...xs), x1 = opts.x1 ?? Math.max(...xs);
  let y0 = Math.min(...all.map(tf)), y1 = Math.max(...all.map(tf)); const pad = (y1 - y0) * .06 || 1; y0 -= pad; y1 += pad;
  const X = x => P.l + (x - x0) / (x1 - x0 || 1) * (W - P.l - P.r), Y = y => P.t + (1 - (tf(y) - y0) / (y1 - y0)) * (H - P.t - P.b);
  const fmt = opts.fmt || (v => PA.num(v, 0));
  { const lw = Math.max(...[0, 1, 2, 3, 4].map(i => String(fmt(log ? 10 ** (y0 + (y1 - y0) * i / 4) : y0 + (y1 - y0) * i / 4)).length)); P.l = Math.max(44, Math.min(90, Math.round(lw * 6.4 + 8))); }   /* eksen yazısı kesilmesin */
  let g = "";
  for (let i = 0; i <= 4; i++) { const yv = y0 + (y1 - y0) * i / 4; const v = log ? 10 ** yv : yv; const yy = P.t + (1 - i / 4) * (H - P.t - P.b);
    g += `<line x1="${P.l}" x2="${W - P.r}" y1="${yy}" y2="${yy}" stroke="var(--line)"/><text x="${P.l - 6}" y="${yy + 4}" text-anchor="end">${fmt(v)}</text>`; }
  const M = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
  const NX = W - P.l - P.r < 260 ? 2 : W - P.l - P.r < 420 ? 3 : 4;   /* dar ekranda tarih etiketleri üst üste binmesin */
  for (let i = 0; i <= NX; i++) { const t = x0 + (x1 - x0) * i / NX; const d = new Date(t);
    g += `<text x="${X(t)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === NX ? "end" : "middle"}">${x1 - x0 < 150 * 864e5 ? d.getUTCDate() + " " + M[d.getUTCMonth()] : M[d.getUTCMonth()] + " " + String(d.getUTCFullYear()).slice(2)}</text>`; }
  (opts.vlines || []).forEach(v => { const x = X(+new Date(v.x)); if (x < P.l || x > W - P.r) return;
    g += `<line x1="${x}" x2="${x}" y1="${P.t}" y2="${H - P.b}" stroke="${v.color || "var(--muted)"}" stroke-dasharray="3 3"/><text x="${x + 3}" y="${P.t + 10}" style="fill:${v.color || "var(--muted)"}">${esc(v.label || "")}</text>`; });
  const bands = (opts.bands || []).map(b => { const top = b.hi.map(d => `${X(+new Date(d[0])).toFixed(1)},${Y(d[1]).toFixed(1)}`); const bot = b.lo.map(d => `${X(+new Date(d[0])).toFixed(1)},${Y(d[1]).toFixed(1)}`).reverse();
    return `<polygon points="${top.concat(bot).join(" ")}" fill="${b.color}" opacity="${b.op || .15}"/>`; }).join("");
  /* hız: ekranda piksel başına ~1 nokta yeter; sütun başına min/maks korunarak seyreltilir (tepe ve dipler kaybolmaz) */
  const thin = arr => { const lim = Math.max(200, W * 1.2); if (arr.length <= lim) return arr; const step = arr.length / (lim / 2), out = [];
    for (let i = 0; i < arr.length; i += step) { const seg = arr.slice(Math.floor(i), Math.floor(i + step)); if (!seg.length) continue; let mn = seg[0], mx = seg[0]; for (const d of seg) { if (d[1] < mn[1]) mn = d; if (d[1] > mx[1]) mx = d; }
      if (+new Date(mn[0]) <= +new Date(mx[0])) { out.push(mn); if (mx !== mn) out.push(mx); } else { out.push(mx); if (mx !== mn) out.push(mn); } } out.push(arr[arr.length - 1]); return out; };
  const paths = series.map(s => { const pts = thin(s.data.filter(d => d[1] != null && (!log || d[1] > 0))).map(d => `${X(+new Date(d[0])).toFixed(1)},${Y(d[1]).toFixed(1)}`).join(" ");
    const last = s.data.filter(d => d[1] != null).at(-1);
    return `<polyline fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" ${s.dash ? 'stroke-dasharray="5 4"' : ""} points="${pts}" stroke-linejoin="round"/>` +
      (s.dot && last ? `<circle cx="${X(+new Date(last[0]))}" cy="${Y(last[1])}" r="3.5" fill="${s.color}"/>` : ""); }).join("");
  /* eğri sonu etiketleri: her serinin son değeri sağ kenarda, çakışmalar aralanarak */
  let labels = "";
  if (opts.endLabels) {
    const L = series.filter(s => s.name && s.color !== "transparent").map(s => { const last = s.data.filter(d => d[1] != null && (!log || d[1] > 0)).at(-1); return last ? { s, v: last[1], y: Y(last[1]) } : null; }).filter(Boolean).sort((a, b) => a.y - b.y);
    for (let i = 1; i < L.length; i++) if (L[i].y - L[i - 1].y < 12) L[i].y = L[i - 1].y + 12;
    const over = L.length ? Math.max(0, L.at(-1).y - (H - P.b)) : 0; L.forEach(l => l.y -= over);
    labels = L.map(l => `<text x="${W - P.r + 4}" y="${(l.y + 4).toFixed(1)}" style="fill:${l.s.color === "var(--ink)" ? "var(--ink)" : l.s.color};font-size:10.5px;font-weight:600">${esc(l.s.name)} ${fmt(l.v)}</text>`).join("");
  }
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(opts.label || "grafik")}">${g}${bands}${paths}${labels}</svg>`;
  if (opts.hover) { el._lc = { W, H, P: { ...P }, x0, x1, X, Y, fmt, hfmt: opts.hfmt || fmt, S: series.filter(s => s.name && s.color !== "transparent").map(s => ({ n: s.name, c: s.color, d: s.data.filter(d => d[1] != null).map(d => [+new Date(d[0]), d[1]]) })) }; el.classList.add("lchov"); if (el._hv != null) lcHover(el); }
};
/* grafik imleci (opts.hover): üzerinde gezinince (telefonda dokununca) dikey çizgi + o andaki değerler */
const LCM = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
function lcHover(el) {
  const m = el._lc, svg = el.querySelector("svg"); if (!m || !svg) return; svg.querySelector(".lch")?.remove(); el.querySelector(".lchv")?.remove();
  if (el._hv == null) return; const px = Math.max(m.P.l, Math.min(m.W - m.P.r, el._hv)); const t = m.x0 + (px - m.P.l) / (m.W - m.P.l - m.P.r || 1) * (m.x1 - m.x0);
  const near = d => { let lo = 0, hi = d.length - 1; if (hi < 0) return null; while (lo < hi) { const md = (lo + hi) >> 1; if (d[md][0] < t) lo = md + 1; else hi = md; } const a = d[Math.max(0, lo - 1)], b = d[lo]; return Math.abs(a[0] - t) <= Math.abs(b[0] - t) ? a : b; };
  const pts = m.S.map(s => ({ s, p: near(s.d) })).filter(x => x.p); if (!pts.length) return;
  const tt = pts[0].p[0], x = m.X(tt); const d = new Date(+tt + 108e5);
  svg.insertAdjacentHTML("beforeend", `<g class="lch"><line x1="${x}" x2="${x}" y1="${m.P.t}" y2="${m.H - m.P.b}" stroke="var(--ink)" stroke-opacity=".45" stroke-dasharray="3 3"/>${pts.map(({ s, p }) => `<circle cx="${m.X(p[0])}" cy="${m.Y(p[1])}" r="3.5" fill="${s.c}" stroke="var(--card,#fff)" stroke-width="1.5"/>`).join("")}</g>`);
  const rows = pts.slice().sort((a, b) => b.p[1] - a.p[1]).map(({ s, p }) => `<div><i style="background:${s.c}"></i>${esc(s.n)} <b>${esc(String(m.hfmt(p[1])))}</b></div>`).join("");
  const right = x > m.W / 2;
  el.insertAdjacentHTML("beforeend", `<div class="lchv" style="${right ? "right" : "left"}:${right ? (100 - x / m.W * 100 + 1.5).toFixed(1) : (x / m.W * 100 + 1.5).toFixed(1)}%"><div class="sub">${d.getUTCDate()} ${LCM[d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC+3</div>${rows}</div>`);
}
PA.lcHover = lcHover;
{ const at = e => { const el = e.target.closest?.(".lchov"); if (!el || !el._lc) return null; const svg = el.querySelector("svg"); if (!svg) return null; const r = svg.getBoundingClientRect();
    if (e.clientY > r.bottom || e.clientY < r.top) return null; el._hv = (e.clientX - r.left) / (r.width || 1) * el._lc.W; lcHover(el); return el; };
  let cur = null; const clr = () => { if (cur) { cur._hv = null; lcHover(cur); cur = null; } };
  document.addEventListener("pointermove", e => { const el = at(e); if (el) { if (cur && cur !== el) clr(); cur = el; } else if (e.pointerType === "mouse") clr(); });
  document.addEventListener("pointerdown", e => { const el = at(e); if (el) { if (cur && cur !== el) clr(); cur = el; } else clr(); }); }
PA.spark = (vals, w = 90, h = 24) => {
  const v = (vals || []).filter(x => x != null); if (v.length < 2) return "";
  const lo = Math.min(...v), hi = Math.max(...v);
  const pts = v.map((x, i) => `${(i / (v.length - 1) * w).toFixed(1)},${(h - 2 - (x - lo) / (hi - lo || 1) * (h - 4)).toFixed(1)}`).join(" ");
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${v.at(-1) >= v[0] ? "var(--good)" : "var(--bad)"}" stroke-width="1.5" points="${pts}"/></svg>`;
};
PA.allocBar = byPct => `<div class="bar">${Object.keys(PA.CATS).map(k => byPct[k] > 0 ? `<b style="width:${byPct[k]}%;background:${PA.CAT_COL[k]}" title="${PA.CATS[k]} ${byPct[k].toFixed(1)}%"></b>` : "").join("")}</div>`;
PA.meter = (v, cls = "grad") => `<div class="meter ${cls}">${v == null ? "" : `<i style="left:${PA.clamp(v, 0, 1) * 100}%"></i>`}</div>`;
/* Haber tonu (kelime tahmini): başlık ×2, açıklama ×1 → {s: 1 olumlu | -1 olumsuz | 0 nötr, w: bulunan kelimeler}. Yatırım tavsiyesi değil. */
(() => {
  const POS = ["surge", "soar", "rally", "rallies", "record high", "all-time high", "ath", "approve", "approval", "approved", "gain", "jump", "bullish", "inflow", "partnership", "partners with", "launch", "beats", "beat estimates", "upgrade", "upgraded", "buyback", "adopt", "adoption", "etf filing", "listing", "lists", "integrat", "breakout", "rebound", "recover", "outperform", "raises guidance", "strong demand", "accumulat", "acquire", "wins", "boost", "rate cut", "cuts rates", "climb", "rises", "rose", "spike",
    "yüksel", "rekor", "onay", "artış", "toparlan", "ralli", "zirve", "ortaklık", "alım", "geri alım", "listelen", "güçlü", "kazanç", "faiz indirimi", "pozitif", "olumlu"];
  const NEG = ["crash", "plunge", "tumble", "slump", "hack", "hacked", "exploit", "lawsuit", "sues", "sued", "ban", "sell-off", "selloff", "outflow", "liquidat", "bearish", "fraud", "scam", "rug", "delist", "downgrade", "misses", "missed estimates", "cuts guidance", "warns", "warning", "probe", "investigat", "sec charges", "charged", "fine", "fined", "layoff", "bankrupt", "insolven", "default", "halt", "paused", "outage", "drain", "stolen", "dump", "sink", "slide", "falls", "fell", "drop", "decline", "loss", "losses", "rate hike", "hikes rates", "recession", "tariff",
    "düş", "çöküş", "çöktü", "sert satış", "kayıp", "dava", "soruşturma", "ceza", "iflas", "gerile", "negatif", "olumsuz", "faiz artır", "endişe", "zarar"];
  const RX = new Map(), asc = w => /^[a-z ]+$/.test(w);
  const hits = (t, L) => L.filter(w => { if (!asc(w) || w.length > 6) return t.includes(w);
    let r = RX.get(w); if (!r) RX.set(w, r = new RegExp("\\b" + w + "(s|es|ed|d|ned|ning|ing)?\\b")); return r.test(t); });
  PA.newsTone = (title, desc) => { const a = String(title || "").toLowerCase(), b = String(desc || "").toLowerCase();
    const pa = hits(a, POS), na = hits(a, NEG), pb = hits(b, POS), nb = hits(b, NEG);
    /* başlıkta önce gelen kelime ana olaydır ("X jumps 5% after selloff" → olumlu) */
    const first = L => Math.min(...L.map(w => { const i = a.indexOf(w); return i < 0 ? 1e9 : i; }), 1e9), fp = first(pa), fn = first(na);
    const sc = 2 * (pa.length - na.length) + (pb.length - nb.length) * 0.5 + (fp < fn ? 1 : fn < fp ? -1 : 0);
    return { s: sc >= 1 ? 1 : sc <= -1 ? -1 : 0, w: [...new Set(sc > 0 ? [...pa, ...pb] : sc < 0 ? [...na, ...nb] : [])].slice(0, 4) }; };
  PA.tonePill = (t, assets) => { const on = (assets || []).map(a => a.s || a).filter(Boolean).slice(0, 3).join(", ");
    const [c, l] = t.s > 0 ? ["good", "▲ olumlu"] : t.s < 0 ? ["bad", "▼ olumsuz"] : ["", "● nötr"];
    return `<span class="pill ${c}" title="Haber tonu (başlıktaki kelimelerden tahmin${t.w.length ? ": " + PA.esc(t.w.join(", ")) : ""}). Yatırım tavsiyesi değildir.">${l}${on ? " · " + PA.esc(on) : ""}</span>`; };
})();
