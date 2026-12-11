/* Cyra ek yetenekler (Claude çağrısı gerektirmez; Claude bağlıysa aynı işler araç olarak da sunulur):
   haber okuma (son dakika, konuya göre, tek haber), fiyat alarmları, portföy/pozisyon risk taraması, işlem günlüğü analizi,
   portföy / pozisyon / puan özetleri, "neden düştü" (fiyat + ilgili haberler), uygulama içi komutlar (tema, mod, izleme listesi,
   yenile, kaydır, ekrandaki düğmeye bas). EMİR VERMEZ: işlem, bot, anahtar, silme düğmelerine dokunmaz.
   Alarmlar yalnızca uygulama açıkken denetlenir. Kayıtlar yalnızca cihazda (localStorage "pa-cyra"). */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { $, esc } = PA; const st = K.st, norm = K.norm;
const XT = K.XT = { tools: [], run: {}, stat: {} };
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fP = x => x == null || !isFinite(x) ? "—" : x >= 1000 ? PA.num(x, 0) : x >= 1 ? PA.num(x, 2) : PA.num(x, 5);
const usd = x => x == null || !isFinite(x) ? "—" : (x < 0 ? "−" : "") + PA.num(Math.abs(x), Math.abs(x) >= 100 ? 0 : 2) + " $";
const pc = (x, d = 1) => x == null || !isFinite(x) ? "—" : PA.pct(x, d);
const plain = h => String(h || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const ago = t => { const m = Math.max(0, Math.round((Date.now() / 1000 - t) / 60)); return m < 1 ? "az önce" : m < 60 ? m + " dk önce" : m < 1440 ? Math.round(m / 60) + " sa önce" : Math.round(m / 1440) + " gün önce"; };
const COINS = { bitcoin: "BTC", btc: "BTC", ethereum: "ETH", ether: "ETH", eth: "ETH", solana: "SOL", sol: "SOL", hyperliquid: "HYPE", hype: "HYPE", ripple: "XRP", xrp: "XRP", dogecoin: "DOGE", doge: "DOGE", lighter: "LIT", lit: "LIT",
  avalanche: "AVAX", avax: "AVAX", cardano: "ADA", ada: "ADA", bnb: "BNB", sui: "SUI", chainlink: "LINK", link: "LINK", pepe: "PEPE", spx: "SPX", ton: "TON", aptos: "APT", altin: "GOLD", gold: "GOLD", gumus: "SILVER" };
const coinIn = (n, q) => { for (const w of n.split(/[\s,]+/)) if (COINS[w]) return COINS[w]; const w0 = n.split(" ")[0].replace(/[^a-z0-9]/g, ""); const c = K.coinOf?.(n, q); return c || (/^[a-z]{2,6}$/.test(w0) && w0.length <= 5 ? null : null); };

/* ================= HABERLER ================= */
const NAL = { variational: ["variational", "omni"], var: ["variational"], metric: ["metric"], hyperliquid: ["hyperliquid", "hype"], hype: ["hyperliquid", "hype"], lighter: ["lighter"], bitcoin: ["bitcoin", "btc"], btc: ["bitcoin", "btc"],
  ethereum: ["ethereum", "eth", "ether"], eth: ["ethereum", "eth", "ether"], solana: ["solana", "sol"], sol: ["solana", "sol"], fed: ["fed", "powell", "fomc", "faiz"], faiz: ["fed", "faiz", "rate"], borsa: ["nasdaq", "s&p", "wall street", "borsa", "stocks"],
  bist: ["bist", "borsa istanbul"], altin: ["altin", "gold"], kuantum: ["kuantum", "quantum"], etf: ["etf"], trump: ["trump"], kripto: ["crypto", "kripto", "bitcoin"], ripple: ["ripple", "xrp"], xrp: ["ripple", "xrp"], binance: ["binance"], sec: ["sec"] };
const has = (txt, w) => w.length <= 3 ? new RegExp("(^|[^a-z0-9])" + w.replace(/[^a-z0-9&]/g, "") + "([^a-z0-9]|$)").test(txt) : txt.includes(w);
const pool = () => { const seen = new Set(), out = [];
  for (const x of [...(PA.sd?.items || []), ...(PA.mtNews?.items || []).map(y => ({ ...y, mt: 1 }))]) { if (!x?.title) continue; const k = norm(x.title).slice(0, 60); if (seen.has(k)) continue; seen.add(k);
    out.push({ ...x, t: x.t > 1e12 ? Math.round(x.t / 1000) : +x.t || 0 }); } return out; };
const hay = x => norm([x.title, plain(x.desc).slice(0, 400), (x.tags || []).join(" "), (x.assets || []).map(a => a.s || a.k || "").join(" "), x.mt ? "metric" : ""].join(" "));
let LASTN = [];
async function getNews(topic, max = 5) {
  topic = norm(String(topic || "")).replace(/\b(son dakika|sondakika|guncel|yeni|onemli|bugunku|bana|tum|butun|hakkinda|hakkindaki|ile ilgili|ilgili)\b/g, " ").replace(/\s+/g, " ").trim();
  let L = [];
  if (!topic) { L = (PA.sdTop?.() || []).slice(0, max); if (L.length < max) { const ids = new Set(L.map(x => x.title)); L = L.concat(pool().filter(x => !ids.has(x.title)).sort((a, b) => b.t - a.t).slice(0, max - L.length)); } }
  else { const ws = NAL[topic] || topic.split(" ").filter(w => w.length > 1).flatMap(w => NAL[w] || [w]);
    L = pool().filter(x => { const h = hay(x); return ws.some(w => has(h, w)); }).sort((a, b) => (b.t - a.t) + ((b.imp || 0) - (a.imp || 0)) * 1800).slice(0, max);
    if (L.length < 2 && navigator.onLine !== false && PA.fetchRss) { try { const u = "https://news.google.com/rss/search?q=" + encodeURIComponent(topic + " when:7d") + "&hl=tr&gl=TR&ceid=TR:tr";
        const R = await Promise.race([PA.fetchRss(u, "Google Haberler"), sleep(9000).then(() => [])]); const have = new Set(L.map(x => norm(x.title).slice(0, 50)));
        L = L.concat((R || []).filter(x => x.title && !have.has(norm(x.title).slice(0, 50))).sort((a, b) => b.t - a.t).slice(0, max - L.length)); } catch { } } }
  /* Türkçeye çevir: önbellekte yoksa kısa bekle */
  const tr = () => L.map(x => PA.trT && !st.newsOrig ? PA.trT(x.title, 200) : x.title); let T = tr();
  if (PA.trT && !st.newsOrig && T.some((t, i) => t === L[i].title && /[a-z]{4}/i.test(t) && !/[çğıöşüİ]/.test(t))) { await sleep(2600); T = tr(); }
  return LASTN = L.map((x, i) => ({ ...x, tt: T[i] || x.title }));
}
const newsList = (L, head) => `<b>${esc(head)}</b><br>` + L.map((x, i) => `${i + 1}. ${esc(x.tt)} <span class="sub">— ${esc(x.src || "")}${x.t ? ", " + ago(x.t) : ""}</span>`).join("<br>") + `<br><span class="sub">Ayrıntı için “2. haberi oku” de.</span> ${K.act("Haberler sekmesi", "go:haber")}`;
async function newsDetail(i) { const x = LASTN[i]; if (!x) return null; let d = plain(x.desc).slice(0, 700); let dt = d;
  if (d && PA.trT && !st.newsOrig) { dt = PA.trT(d, 700); if (dt === d && !/[çğıöşüİ]/.test(d)) { await sleep(2600); dt = PA.trT(d, 700); } }
  const u = PA.safeUrl ? PA.safeUrl(x.url) : (/^https?:\/\//.test(x.url || "") ? x.url : "");
  return `<b>${esc(x.tt)}</b><br>${dt ? esc(dt) + (dt.length >= 690 ? "…" : "") : `<span class="sub">Bu haberin özeti akışta yok; başlığı bu kadar.</span>`}<br><span class="sub">${esc(x.src || "")}${x.t ? " · " + ago(x.t) : ""}</span>${u ? ` <a href="${esc(u)}" target="_blank" rel="noopener noreferrer">Kaynağı aç</a>` : ""}`; }
const ORD = { ilk: 0, birinci: 0, bir: 0, ikinci: 1, ucuncu: 2, dorduncu: 3, besinci: 4, altinci: 5, son: -1 };
async function newsHook(q, n) {
  if (!/haber|son dakika|sondakika|gundem/.test(n)) return false;
  let m = n.match(/^(?:(\d+)\s*\.?|ilk|birinci|ikinci|ucuncu|dorduncu|besinci|altinci|son|su|bu|o)?\s*(?:haberi|haberin|haberini|haber)(?:\s+(?:detay\w*|devam\w*|ayrinti\w*|tamami\w*|ozet\w*|ac))?$/);
  if (m && (m[1] || /^(ilk|birinci|ikinci|ucuncu|dorduncu|besinci|altinci|son|su|bu|o)\b/.test(n) || /^haber(i|in|ini)$/.test(n))) {
    if (!LASTN.length) await getNews("", 5); if (!LASTN.length) { K.add("a", `Şu an akışta haber yok${nm()}; birazdan tekrar dener misin?`); return true; }
    const w = n.split(/[\s.]/)[0]; let i = m[1] ? +m[1] - 1 : ORD[w] ?? 0; if (i < 0) i = LASTN.length - 1; i = Math.min(Math.max(i, 0), LASTN.length - 1);
    K.add("a", await newsDetail(i)); return true; }
  m = n.match(/^(?:bana\s+)?(?:(?:son dakika|sondakika|flas|gundem)(?:\s+haber\w*)?|(?:(?:son|guncel|bugunku|yeni|onemli|gunun)\s+)*haber(?:ler|leri|lerini|lere)?)(?:\s+(?:neler|ne var|var mi|ne|nedir|goster|ver|listele))?$/);
  if (m) { K.add("a", `<span class="sub">haberlere bakıyorum…</span>`); const L = await getNews("", 5); st.msgs.pop();
    K.add("a", L.length ? newsList(L, "Son dakika · öne çıkanlar") : `Akışta şu an haber yok${nm()}. Haber kaynaklarına ulaşılamıyor olabilir.`); return true; }
  m = n.match(/^(?:bana\s+)?(.+?)\s+(?:ile ilgili\s+|hakkinda(?:ki)?\s+)?(?:(?:son|guncel|yeni|son dakika)\s+)?(?:haber(?:ler|leri|lerini|ini|i)?|gelisme(?:ler|leri|lerini)?)(?:\s+(?:neler|ne var|var mi|ne|nedir|goster|ver))?$/);
  if (m) { const topic = m[1].replace(/'?(?:n[iı]n|[iı]n|un|ün|le|la|yla|yle)$/, "").trim(); if (!topic || topic.split(" ").length > 4) return false;
    K.add("a", `<span class="sub">${esc(topic)} haberlerine bakıyorum…</span>`); const L = await getNews(topic, 5); st.msgs.pop();
    K.add("a", L.length ? newsList(L, `${topic.charAt(0).toUpperCase() + topic.slice(1)} haberleri`) : `${esc(topic)} ile ilgili güncel haber bulamadım${nm()}. ${K.act("Aramada bak", "search:" + topic)}`); return true; }
  return false;
}
/* "btc neden düştü": fiyat + son 24 saatin ilgili haberleri */
async function whyHook(q, n) {
  const m = n.match(/^(.+?)\s+(?:neden|niye|nicin)\s+(dus|yuksel|cik|art|geril|cok|pump|dump|firla|eridi|kan)/) || n.match(/^(?:neden|niye|nicin)\s+(.+?)\s+(dus|yuksel|cik|art|geril|firla)/); if (!m) return false;
  const coin = coinIn(m[1], q); if (!coin) return false;
  K.add("a", `<span class="sub">${esc(coin)} fiyatına ve haberlere bakıyorum…</span>`); const [p, L] = await Promise.all([K.price(coin).catch(() => null), getNews(coin.toLowerCase(), 4)]); st.msgs.pop();
  const day = L.filter(x => Date.now() / 1000 - x.t < 36 * 3600);
  K.add("a", `${p ? `<b>${esc(coin)}</b> şu an $${fP(p.px)}, son 24 saatte <span class="${p.ch >= 0 ? "up" : "dn"}">${pc(p.ch, 2)}</span>.` : `${esc(coin)} fiyatını alamadım.`}<br>${day.length ? "Son bir günde bu coinle ilgili gördüğüm haberler:<br>" + day.map((x, i) => `${i + 1}. ${esc(x.tt)} ${PA.tonePill ? "" : ""}<span class="sub">— ${ago(x.t)}</span>`).join("<br>") : "Son bir günde bu coine özel öne çıkan bir haber görmedim; hareket piyasa geneliyle ya da kaldıraçlı pozisyon tasfiyeleriyle ilgili olabilir."}<br><span class="sub">Bu bir neden-sonuç kanıtı değil; haberle fiyatı yan yana koyuyorum. ${PA.claudeReady?.() ? "" : "Claude anahtarı girersen yorumlayabilirim."}</span> ${K.act("Grafiği aç", "asset:" + coin)}`);
  LASTN = day.length ? day : L; return true;
}

/* ================= FİYAT ALARMLARI ================= */
st.alerts = Array.isArray(st.alerts) ? st.alerts : [];
const numOf = s => { const m = String(s).match(/(\d[\d.,]*)\s*(bin|k|milyon|mn|m)?(?![a-z])/i); if (!m) return NaN; let v = PA.parseNum ? PA.parseNum(m[1]) : +m[1].replace(/\./g, "").replace(",", "."); if (!isFinite(v)) v = +m[1].replace(",", ".");
  const u = (m[2] || "").toLowerCase(); return v * (u === "bin" || u === "k" ? 1e3 : u ? 1e6 : 1); };
async function setAlert(coin, px, dir, pctMove) {
  coin = String(coin || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); if (!coin) return { hata: "coin yok" };
  const p = await K.price(coin).catch(() => null); if (!p) return { hata: coin + " için canlı fiyat bulunamadı (Hyperliquid'de yok)" };
  if (pctMove) { const up = dir === "up" || dir === ">"; px = p.px * (1 + (up ? 1 : -1) * Math.abs(pctMove) / 100); dir = up ? ">" : "<"; }
  px = +px; if (!isFinite(px) || px <= 0) return { hata: "geçersiz fiyat" };
  const op = dir === ">" || dir === "up" ? ">" : dir === "<" || dir === "down" ? "<" : px >= p.px ? ">" : "<";
  if ((op === ">" && p.px >= px) || (op === "<" && p.px <= px)) return { hata: `fiyat zaten ${op === ">" ? "bu seviyenin üstünde" : "bu seviyenin altında"}`, simdi: p.px };
  st.alerts = st.alerts.filter(a => !(a.coin === coin && a.op === op && Math.abs(a.px / px - 1) < 0.001)); st.alerts.push({ id: Date.now().toString(36), coin, op, px, at: Date.now() }); st.alerts = st.alerts.slice(-30); K.save();
  return { tamam: true, coin, kosul: op === ">" ? "üstüne çıkınca" : "altına inince", fiyat: px, simdi: p.px, uzaklikYuzde: (px / p.px - 1) * 100, not: "Alarm yalnızca uygulama açıkken (ön planda ya da arka planda sekme açıkken) denetlenir." };
}
const alMsg = r => `Kurdum${nm()}: <b>${esc(r.coin)}</b> $${fP(r.fiyat)} ${r.kosul} haber vereceğim. <span class="sub">Şu an $${fP(r.simdi)} (${pc(r.uzaklikYuzde, 1)} uzakta). Alarm uygulama açıkken çalışır; kapalıyken göremem.</span> ${K.act("Alarmlarım", "alist:1")}`;
const alList = () => st.alerts.length ? `Kurulu alarmların${nm()}:<br>` + st.alerts.map((a, i) => `${i + 1}. <b>${esc(a.coin)}</b> $${fP(a.px)} ${a.op === ">" ? "üstüne çıkınca" : "altına inince"} ${K.act("Sil", "adel:" + a.id)}`).join("<br>") : `Kurulu alarm yok${nm()}. Örnek: <i>btc 100 bin üstüne çıkınca haber ver</i> ya da <i>eth %5 düşerse uyar</i>.`;
K.ACTS.alist = () => K.add("a", alList());
K.ACTS.adel = v => { st.alerts = st.alerts.filter(a => a.id !== v); K.save(); K.add("a", `Alarmı sildim. ${st.alerts.length ? st.alerts.length + " alarm kaldı." : "Başka alarm yok."}`); };
const delAlerts = what => { const b = st.alerts.length; const w = norm(String(what || "")); st.alerts = !w || /^(hepsi|tum|tumu|butun|all)/.test(w) ? [] : /^\d+$/.test(w) ? st.alerts.filter((a, i) => i !== +w - 1) : st.alerts.filter(a => a.coin.toLowerCase() !== (COINS[w] || w).toLowerCase()); K.save(); return b - st.alerts.length; };
let alBusy = false;
setInterval(async () => { if (alBusy || !st.alerts.length) return; alBusy = true;
  try { for (const coin of [...new Set(st.alerts.map(a => a.coin))]) { const p = await K.price(coin).catch(() => null); if (!p) continue;
      for (const a of st.alerts.filter(x => x.coin === coin)) { if (!((a.op === ">" && p.px >= a.px) || (a.op === "<" && p.px <= a.px))) continue;
        st.alerts = st.alerts.filter(x => x.id !== a.id); K.save();
        const t = `${coin} ${a.op === ">" ? "yükseldi" : "düştü"}: $${fP(p.px)}`, b = `Kurduğun alarm tetiklendi: ${coin} $${fP(a.px)} ${a.op === ">" ? "üstüne çıktı" : "altına indi"}. Şu an $${fP(p.px)}.`;
        K.add("a", `🔔 <b>Alarm</b>${nm()}: ${esc(b)} ${K.act("Grafiği aç", "asset:" + coin)}`); K.root.classList.add("cyring"); setTimeout(() => K.root.classList.remove("cyring"), 9000);
        try { PA.notify?.("cyra-al-" + a.id, "Cyra · " + t, b, 0); } catch { } try { navigator.vibrate?.([120, 60, 120]); } catch { }
        try { if (st.voice !== "kapali" && !document.hidden) PA.cyraSay?.([{ t: b, p: false }]); } catch { } } } } catch { }
  alBusy = false; }, 30e3);
async function alertHook(q, n) {
  if (/^(alarmlar|alarmlarim|alarm listesi|kurulu alarm|hangi alarm|alarmlarimi goster)/.test(n)) { K.add("a", alList()); return true; }
  let m = n.match(/^(?:(tum|butun|hepsi)\s+)?(?:(\d+)\s*\.?\s*)?(?:([a-z0-9]{2,10})\s+)?alarm(?:i|ini|lari|larini|larimi)?\s+(?:sil|kaldir|iptal et|iptal|temizle)$/);
  if (m) { const k = delAlerts(m[1] ? "hepsi" : m[2] || m[3] || "hepsi"); K.add("a", k ? `${k} alarmı sildim${nm()}.` : `Buna uyan alarm bulamadım${nm()}.`); return true; }
  if (!/(haber ver|uyar|alarm|bildir|bana soyle|haberim olsun|haberdar et|seslen)/.test(n) || !/\d/.test(n)) {
    if (/(balina|transfer)/.test(n) && /(alarm|haber ver|bildir|uyar)/.test(n)) { K.goTab("borsa"); K.add("a", `Büyük transfer bildirimi <b>Borsa akışları</b> sekmesinde${nm()}: “Önemli transferler” kartındaki bildirim eşiğini (1 / 5 / 20 / 50 Mn $) seç. Sekme açıkken büyük transferde bildirim gelir; açtım.`); return true; }
    return false; }
  const coin = coinIn(n.replace(/haber ver.*|uyar.*|alarm.*|bildir.*/, " "), q); if (!coin) return false;
  const pm = n.match(/(?:%\s*|yuzde\s+)(\d[\d.,]*)/) || q.match(/%\s*(\d[\d.,]*)/); const up = /(ustu|uzeri|gec|asar|asin|asti|cik|yuksel|ulas|art|firla)/.test(n), dn = /(alti|dus|iner|insin|inince|geril|kir)/.test(n);
  let r; if (pm) { if (!up && !dn) return false; r = await setAlert(coin, 0, up ? "up" : "down", PA.parseNum ? PA.parseNum(pm[1]) : +pm[1].replace(",", ".")); }
  else { const rest = q.replace(new RegExp(coin, "i"), " "); const v = numOf(rest); if (!isFinite(v)) return false; r = await setAlert(coin, v, up ? ">" : dn ? "<" : null); }
  K.add("a", r.tamam ? alMsg(r) : `Alarmı kuramadım${nm()}: ${esc(r.hata)}${r.simdi ? ` (şu an $${fP(r.simdi)})` : ""}.`); return true;
}

/* ================= PORTFÖY / POZİSYON / PUAN ÖZETLERİ ================= */
const HOLD = () => { try { const h = PA.recommend?.()?.h; if (h?.rows) return h; } catch { } return null; };
const mids = c => +PA.hlAcct?.mids?.[c] || null;
const posRows = () => { const A = PA.hlAcct?.st; if (!A) return null; const eq = +A.eq || 0;
  return { eq, avail: A.avail, rows: (A.positions || []).map(p => { const mark = mids(p.coin) || (p.szi ? p.entry + p.upnl / p.szi : p.entry), ntl = Math.abs(p.szi) * mark, long = p.szi > 0;
      const stops = (A.orders || []).filter(o => o.coin === p.coin && o.isTrigger && o.reduceOnly && /stop/i.test(o.orderType || "") && (o.acct == null || o.acct === p.acct));
      const spx = stops.map(o => +o.triggerPx || +o.limitPx || 0).filter(Boolean).sort((a, b) => long ? b - a : a - b)[0] || null;
      return { coin: p.coin.split(":").pop(), long, sz: Math.abs(p.szi), entry: p.entry, mark, ntl, upnl: p.upnl, lev: p.lev, liq: p.liq, liqDist: p.liq ? Math.abs(mark - p.liq) / mark * 100 : null, stop: spx, stopLoss: spx ? (long ? spx - p.entry : p.entry - spx) * Math.abs(p.szi) : null }; }) }; };
function portfolio() { const h = HOLD(); if (!h || !h.rows.length) return null; const rows = h.rows.filter(r => r.value > 0).sort((a, b) => b.value - a.value), tot = h.total || rows.reduce((s, r) => s + r.value, 0);
  return { toplam: tot, acikKZ: h.unreal ?? null, gerceklesen: h.realized ?? null, kalemSayisi: rows.length, enBuyukler: rows.slice(0, 6).map(r => ({ varlik: r.sym, deger: r.value, payYuzde: r.value / tot * 100, kz: r.pnl ?? null, gunluk: r.chg ?? null })),
    stabilPayYuzde: rows.filter(r => r.cat === "stable").reduce((s, r) => s + r.value, 0) / tot * 100 }; }
const pfMsg = () => { const p = portfolio(); if (!p) return `Portföyünde kayıtlı varlık görmüyorum${nm()}. Portföy sekmesinden varlık ekleyebilir ya da Cüzdanlar'da cüzdanını taratabilirsin. ${K.act("Portföy", "go:portfoy")}`;
  return `Portföyün toplam <b>${usd(p.toplam)}</b>${nm()}${p.acikKZ != null ? `, açık kâr/zarar <span class="${p.acikKZ >= 0 ? "up" : "dn"}">${usd(p.acikKZ)}</span>` : ""}. ${p.kalemSayisi} kalem var; stabil para payı ${pc(p.stabilPayYuzde, 0).replace("+", "")}.<br>En büyükler:<br>` +
    p.enBuyukler.map(r => `• <b>${esc(r.varlik)}</b> ${usd(r.deger)} · pay ${PA.num(r.payYuzde, 0)}%${r.gunluk != null ? ` · bugün <span class="${r.gunluk >= 0 ? "up" : "dn"}">${pc(r.gunluk, 1)}</span>` : ""}${r.kz != null ? ` · K/Z ${usd(r.kz)}` : ""}`).join("<br>") + ` ${K.act("Portföy", "go:portfoy")} ${K.act("Risk taraması", "risk:1")}${PA.cyraPf ? ` <button type="button" class="btn sm cyact" data-cyq="portföyüm bu hafta nasıl">Bu hafta nasıl gitti?</button>` : ""}`; };
const posMsg = () => { const P = posRows(); if (!P || !P.rows.length) return null;
  const tot = P.rows.reduce((s, r) => s + r.upnl, 0);
  return `${P.rows.length} açık pozisyonun var${nm()}; toplam açık kâr/zarar <span class="${tot >= 0 ? "up" : "dn"}">${usd(tot)}</span>, hesap değeri ${usd(P.eq)}.<br>` + P.rows.map(r => `• <b>${esc(r.coin)}</b> ${r.long ? "long" : "short"} ${r.lev ? r.lev + "x" : ""} · büyüklük ${usd(r.ntl)} · giriş $${fP(r.entry)}, şimdi $${fP(r.mark)} · K/Z <span class="${r.upnl >= 0 ? "up" : "dn"}">${usd(r.upnl)}</span>${r.liqDist != null ? ` · likidasyona ${PA.num(r.liqDist, 1)}%` : ""} · ${r.stop ? "stop $" + fP(r.stop) : `<span class="dn">stop yok</span>`}`).join("<br>") + ` ${K.act("Pozisyonları göster", "go:panel")}`; };
const mTot = () => { const m = PA.S.metric || {}; return (+m.baseTotal || 0) + (m.weeks || []).reduce((s, w) => s + (+w.pts || 0), 0); };
const ptsMsgAll = which => { const L = (PA.S.airdrops || []).filter(a => a.points != null && a.points !== "").map(a => ({ n: a.name || a.id, p: a.id === "metric" ? mTot() || +a.points || 0 : +a.points || 0 }));
  if (!L.some(x => /metric/i.test(x.n)) && mTot() > 0) L.unshift({ n: "Metric", p: mTot() });
  which = String(which || "").replace(/['’]?(teki|taki|deki|daki|ten|tan|den|dan|te|ta|de|da)$/i, ""); if (/^metri[ck]$/i.test(norm(which))) which = "Metric";
  const w = norm(which || ""); const F = w ? L.filter(x => norm(x.n).includes(w) || w.includes(norm(x.n))) : L;
  if (!F.length) return w ? `${esc(which)} için kayıtlı puan görmüyorum${nm()}. “${esc(which)}'tan 10 puan kazandım” dersen eklerim.` : `Kayıtlı airdrop puanın yok${nm()}. “Metric'ten 10 puan kazandım” dersen eklerim.`;
  return F.length === 1 ? `${esc(F[0].n)} puanın <b>${PA.num(F[0].p, 2)}</b>${nm()}.` : `Puanların${nm()}:<br>` + F.map(x => `• ${esc(x.n)}: <b>${PA.num(x.p, 2)}</b>`).join("<br>"); };

/* ================= RİSK TARAMASI ================= */
function risk() { const out = { uyarilar: [], iyi: [] }; let sc = 0;
  const p = portfolio(); if (p) { out.portfoy = { toplam: p.toplam, enBuyukPay: p.enBuyukler[0]?.payYuzde, enBuyuk: p.enBuyukler[0]?.varlik, ilkUcPay: p.enBuyukler.slice(0, 3).reduce((s, r) => s + r.payYuzde, 0), stabilPay: p.stabilPayYuzde };
    const e = p.enBuyukler.find(r => !/^(USDC|USDT|USD|DAI|FDUSD|USDE)$/i.test(r.varlik));
    if (e && e.payYuzde >= 50) { sc += 2; out.uyarilar.push(`Portföyün ${PA.num(e.payYuzde, 0)}%'i tek varlıkta (${e.varlik}): yoğunlaşma yüksek.`); } else if (e && e.payYuzde >= 30) { sc += 1; out.uyarilar.push(`En büyük varlığın ${e.varlik}, portföyün ${PA.num(e.payYuzde, 0)}%'i: orta düzey yoğunlaşma.`); } else if (e) out.iyi.push("Varlık dağılımın dengeli; tek bir varlığa aşırı bağlı değilsin.");
    if (p.stabilPayYuzde < 5 && p.toplam > 100) { sc += 1; out.uyarilar.push("Stabil para payın çok düşük; düşüşte alım yapacak nakit yok."); } else if (p.stabilPayYuzde >= 15) out.iyi.push(`Stabil para payın ${PA.num(p.stabilPayYuzde, 0)}%: nakit tamponun var.`); }
  const P = posRows(); if (P && P.rows.length) { const ntl = P.rows.reduce((s, r) => s + r.ntl, 0), lev = P.eq > 0 ? ntl / P.eq : null; out.pozisyon = { hesap: P.eq, toplamBuyukluk: ntl, etkinKaldirac: lev, adet: P.rows.length };
    if (lev != null && lev >= 5) { sc += 3; out.uyarilar.push(`Etkin kaldıracın ${PA.num(lev, 1)}x (pozisyonlar ${usd(ntl)}, hesap ${usd(P.eq)}): çok yüksek.`); } else if (lev != null && lev >= 2.5) { sc += 2; out.uyarilar.push(`Etkin kaldıracın ${PA.num(lev, 1)}x: yüksek sayılır.`); } else if (lev != null) out.iyi.push(`Etkin kaldıracın ${PA.num(lev, 1)}x: makul.`);
    for (const r of P.rows) { if (!r.stop) { sc += 2; out.uyarilar.push(`${r.coin} ${r.long ? "long" : "short"} pozisyonunda stop yok${r.liq ? `; likidasyona ${PA.num(r.liqDist, 1)}% var` : ""}.`); }
      else if (r.stopLoss != null && P.eq > 0 && -r.stopLoss / P.eq > 0.05) { sc += 1; out.uyarilar.push(`${r.coin} stopu çalışırsa kaybın ${usd(r.stopLoss)}: hesabın ${PA.num(-r.stopLoss / P.eq * 100, 1)}%'i.`); }
      if (r.liqDist != null && r.liqDist < 8) { sc += 3; out.uyarilar.push(`${r.coin} likidasyona çok yakın: ${PA.num(r.liqDist, 1)}%.`); } else if (r.liqDist != null && r.liqDist < 15) { sc += 1; out.uyarilar.push(`${r.coin} likidasyona ${PA.num(r.liqDist, 1)}% uzaklıkta.`); }
      if (P.eq > 0 && r.upnl / P.eq < -0.05) { sc += 1; out.uyarilar.push(`${r.coin} pozisyonu ${usd(r.upnl)} zararda (hesabın ${PA.num(-r.upnl / P.eq * 100, 1)}%'i).`); } }
    const same = P.rows.filter(r => r.long).length; if (P.rows.length >= 3 && (same === P.rows.length || same === 0)) { sc += 1; out.uyarilar.push(`Tüm pozisyonların aynı yönde (${same ? "long" : "short"}): piyasa ters dönerse hepsi birlikte zarar eder.`); } }
  if (!p && !(P && P.rows.length)) return { bos: true };
  out.seviye = sc >= 6 ? "yüksek" : sc >= 3 ? "orta" : "düşük"; out.puan = sc; return out; }
const riskMsg = () => { const r = risk(); if (r.bos) return `Taranacak varlık ya da açık pozisyon görmüyorum${nm()}. Portföye varlık ekleyince ya da Hyperliquid hesabın bağlanınca tarayabilirim.`;
  return `Risk taraması${nm()}: genel risk <b class="${r.seviye === "yüksek" ? "dn" : r.seviye === "düşük" ? "up" : ""}">${r.seviye}</b>.` + (r.uyarilar.length ? `<br><b>Dikkat:</b><br>` + r.uyarilar.map(x => "• " + esc(x)).join("<br>") : "") + (r.iyi.length ? `<br><b>İyi olanlar:</b><br>` + r.iyi.map(x => "• " + esc(x)).join("<br>") : "") + `<br><span class="sub">Kurallara dayalı bir taramadır, yatırım tavsiyesi değildir.</span>`; };
K.ACTS.risk = () => K.add("a", riskMsg());

/* ================= İŞLEM GÜNLÜĞÜ ================= */
async function journal(days) { const H = PA.hlHist; if (!H || !PA.hlAcct?.userOf?.()) return { hata: "Hyperliquid hesabı bağlı değil" };
  if (days && [7, 30, 90].includes(+days) && H.days !== +days) { H.days = +days; H.user = null; H.trips = []; }
  if (H.load && (!H.at || Date.now() - H.at > 60e3 || !H.trips?.length)) { await H.load(true); for (let i = 0; i < 40 && H.busy; i++) await sleep(250); }
  if (H.err && !H.trips?.length) return { hata: "geçmiş alınamadı: " + H.err };
  const T = (H.trips || []).filter(x => x.t1); if (!T.length) return { gun: H.days, islem: 0 };
  const W = T.filter(x => x.net > 0), L = T.filter(x => x.net <= 0), sum = a => a.reduce((s, x) => s + x.net, 0), by = {};
  for (const x of T) { const c = x.coin.split(":").pop(); (by[c] = by[c] || { n: 0, net: 0 }).n++; by[c].net += x.net; }
  const coins = Object.entries(by).map(([c, v]) => ({ coin: c, islem: v.n, net: v.net })).sort((a, b) => b.net - a.net), lg = T.filter(x => x.side > 0), sh = T.filter(x => x.side < 0);
  const best = [...T].sort((a, b) => b.net - a.net)[0], worst = [...T].sort((a, b) => a.net - b.net)[0]; let streak = 0, mx = 0; for (const x of [...T].sort((a, b) => a.t1 - b.t1)) { if (x.net <= 0) { streak++; mx = Math.max(mx, streak); } else streak = 0; }
  return { gun: H.days, islem: T.length, kazanan: W.length, kazanmaOraniYuzde: W.length / T.length * 100, net: sum(T), ortKazanc: W.length ? sum(W) / W.length : 0, ortKayip: L.length ? sum(L) / L.length : 0, karFaktoru: L.length && sum(L) < 0 ? sum(W) / -sum(L) : null,
    ucret: T.reduce((s, x) => s + Math.abs(x.fee || 0), 0), fonlama: T.reduce((s, x) => s + (x.fsum || 0), 0), ortSureSaat: T.reduce((s, x) => s + (x.t1 - x.t0), 0) / T.length / 36e5, likidasyon: T.filter(x => x.liq).length, enUzunKayipSerisi: mx,
    long: { islem: lg.length, net: sum(lg), kazanma: lg.length ? lg.filter(x => x.net > 0).length / lg.length * 100 : null }, short: { islem: sh.length, net: sum(sh), kazanma: sh.length ? sh.filter(x => x.net > 0).length / sh.length * 100 : null },
    enIyi: best && { coin: best.coin.split(":").pop(), net: best.net }, enKotu: worst && { coin: worst.coin.split(":").pop(), net: worst.net }, coinler: coins.slice(0, 8) }; }
const jrMsg = j => { if (j.hata) return `İşlem günlüğünü okuyamadım${nm()}: ${esc(j.hata)}.`; if (!j.islem) return `Son ${j.gun} günde kapanmış işlem görmüyorum${nm()}.`;
  const obs = []; if (j.karFaktoru != null && j.ortKayip && -j.ortKayip > j.ortKazanc * 1.3) obs.push("Ortalama kaybın ortalama kazancından büyük: zararı daha erken kesmek ya da hedefi uzatmak işe yarar.");
  if (j.kazanmaOraniYuzde < 40 && j.net < 0) obs.push("Kazanma oranın düşük ve net eksidesin: daha seçici girişler ya da daha küçük büyüklük düşün.");
  if (j.net > 0 && j.kazanmaOraniYuzde < 45) obs.push("Az kazanıp büyük kazanıyorsun: bu sağlıklı bir trend takipçisi profili.");
  if (j.ucret > Math.abs(j.net) * 0.5 && j.ucret > 1) obs.push(`Ücretler (${usd(j.ucret)}) net sonucuna göre yüksek: daha az ve daha uzun işlem ücret yükünü azaltır.`);
  if (j.long.islem >= 3 && j.short.islem >= 3 && Math.sign(j.long.net) !== Math.sign(j.short.net)) obs.push(`${j.long.net > j.short.net ? "Long" : "Short"} işlemlerin kârlı, ${j.long.net > j.short.net ? "short" : "long"} işlemlerin zararda.`);
  if (j.enUzunKayipSerisi >= 4) obs.push(`Art arda ${j.enUzunKayipSerisi} kayıp serin olmuş: seri sırasında ara vermek ya da büyüklüğü düşürmek iyi bir kural.`);
  if (j.likidasyon) obs.push(`${j.likidasyon} işlemin likidasyonla kapanmış: stop kullanmak bunu önler.`);
  return `Son ${j.gun} günün işlem günlüğü${nm()}: <b>${j.islem}</b> kapanmış işlem, ${j.kazanan} tanesi kârlı (kazanma oranı ${PA.num(j.kazanmaOraniYuzde, 0)}%). Net sonuç <b class="${j.net >= 0 ? "up" : "dn"}">${usd(j.net)}</b>.<br>Ortalama kazanç ${usd(j.ortKazanc)}, ortalama kayıp ${usd(j.ortKayip)}${j.karFaktoru != null ? `, kâr faktörü ${PA.num(j.karFaktoru, 2)}` : ""}. Ücret ${usd(j.ucret)}, fonlama ${usd(j.fonlama)}. Ortalama süre ${PA.num(j.ortSureSaat, 1)} saat.<br>Long: ${j.long.islem} işlem, net ${usd(j.long.net)}. Short: ${j.short.islem} işlem, net ${usd(j.short.net)}.<br>En iyi: ${esc(j.enIyi.coin)} ${usd(j.enIyi.net)} · en kötü: ${esc(j.enKotu.coin)} ${usd(j.enKotu.net)}.` +
    (j.coinler.length > 1 ? `<br>Coinlere göre: ` + j.coinler.slice(0, 5).map(c => `${esc(c.coin)} ${usd(c.net)}`).join(", ") + "." : "") + (obs.length ? `<br><b>Gözlemlerim:</b><br>` + obs.map(x => "• " + esc(x)).join("<br>") : "") + ` ${K.act("Geçmişi aç", "go:panel")}`; };

/* ================= UYGULAMA İÇİ KOMUTLAR ================= */
const setTheme = v => { const s = $("#theme"); v = v === "dark" || v === "light" ? v : ""; if (s) { s.value = v; s.dispatchEvent(new Event("change")); } else { PA.S.settings.theme = v; PA.save(); } return { tamam: true, tema: v || "sistem" }; };
const setMode = v => { v = v === "pro" ? "pro" : "sade"; PA.S.settings.mode = v; PA.save(); try { PA.applyMode?.(); PA.renderModeBox?.(); } catch { } return { tamam: true, mod: v }; };
const watch = (action, sym, market) => { if (!PA.watch) return { hata: "izleme listesi yok" }; const k = ["crypto", "us", "bist"].includes(market) ? market : "crypto"; const s = String(sym || "").toUpperCase().replace(/[^A-Z0-9.:]/g, ""); if (!s) return { hata: "sembol yok" };
  const on = PA.watch.has(k, s); if (action === "list") return { liste: { kripto: PA.watch.list("crypto"), abd: PA.watch.list("us"), bist: PA.watch.list("bist") } };
  if ((action === "add") !== on) PA.watch.toggle(k, s); return { tamam: true, sembol: s, liste: k, durum: action === "add" ? "eklendi" : "çıkarıldı", zaten: (action === "add") === on }; };
const scrollTo = to => { const y = to === "top" ? 0 : to === "bottom" ? document.documentElement.scrollHeight : null; if (y != null) { scrollTo0(y); return { tamam: true }; }
  const w = norm(String(to || "")); const el = [...document.querySelectorAll(`#t-${K.cur()} h2, #t-${K.cur()} h3, #t-${K.cur()} .card > b, #t-${K.cur()} summary`)].find(e => e.offsetParent && norm(e.textContent).includes(w));
  if (!el) return { hata: "bu başlık ekranda yok" }; el.scrollIntoView({ behavior: "smooth", block: "start" }); const c = el.closest(".card") || el; c.classList.add("cyhl"); setTimeout(() => c.classList.remove("cyhl"), 2600); return { tamam: true, baslik: el.textContent.trim().slice(0, 60) }; };
const scrollTo0 = y => { try { window.scrollTo({ top: y, behavior: "smooth" }); } catch { window.scrollTo(0, y); } };
/* ekrandaki düğme/seçim kutusu: işlem, bot, anahtar, silme denetimleri kapalı */
const DENYBOX = "#qtPanel, #qtCuz, #hlPos, #botBox, #cbotBox, #tpEd, #hlBox, #hlTerm, #t-cuzdan, #t-bot, #t-ajan, #cyra, #bkBox, .tcard, .avtrade";
const DENYTXT = /(long|short|\bal\b|\bsat\b|emir|kapat|pozisyon|\btp\b|\bsl\b|stop|kaldirac|gonder|transfer|cek\b|yatir|sil|temizle|sifirla|iptal|onayla|imzala|kilit|\bpin\b|anahtar|ice aktar|geri yukle|calistir|durdur|baslat|\bbot\b|baglan|cuzdan|yedek|disa aktar)/;
let UI = [];
const lab = e => (e.getAttribute("aria-label") || e.textContent || e.value || e.placeholder || e.title || "").replace(/\s+/g, " ").trim().slice(0, 60);
const allowed = e => { if (!e || e.closest(DENYBOX)) return false; if (e.matches("input")) { const t = (e.type || "text").toLowerCase(); if (!["text", "search", "number", "checkbox", "radio", "range"].includes(t)) return false; if (/(pin|anahtar|key|parola|sifre|seed|adres|cuzdan|tutar|miktar|rpc)/.test(norm((e.id || "") + " " + (e.placeholder || "") + " " + (e.name || "")))) return false; }
  return !DENYTXT.test(norm(lab(e))); };
const uiList = () => { const root = [...document.querySelectorAll(".modal")].find(m => m.offsetParent && !m.hidden && !m.closest("#cyra")) || $("#t-" + K.cur()); if (!root) return { hata: "ekran bulunamadı" };
  UI = [...root.querySelectorAll("button, select, input, summary, a[href], [data-go], [role=button]")].filter(e => e.offsetParent && !e.disabled && lab(e) && allowed(e)).slice(0, 90);
  return { sekme: K.tabName(K.cur()), ogeler: UI.map((e, i) => ({ i, tur: e.tagName === "SELECT" ? "seçim" : e.tagName === "INPUT" ? "giriş:" + e.type : e.tagName === "SUMMARY" ? "açılır" : "düğme", yazi: lab(e), ...(e.tagName === "SELECT" ? { secenekler: [...e.options].slice(0, 12).map(o => o.textContent.trim()), secili: e.selectedOptions[0]?.textContent.trim() } : {}) })), not: "İşlem, bot, anahtar ve silme denetimleri güvenlik için listelenmez." }; };
const uiFind = a => { if (a.index != null && UI[+a.index]?.isConnected) return UI[+a.index]; const w = norm(String(a.text || "")); if (!w) return null; if (!UI.length || !UI[0].isConnected) uiList(); return UI.find(e => norm(lab(e)) === w) || UI.find(e => norm(lab(e)).includes(w)) || null; };
async function uiClick(a) { const e = uiFind(a); if (!e) return { hata: "öğe bulunamadı; önce ui_list çağır" }; if (!allowed(e)) return { hata: "bu denetim güvenlik nedeniyle kapalı (işlem/anahtar/silme). Kullanıcı kendisi basmalı." };
  e.scrollIntoView({ block: "center" }); e.click(); await sleep(500); return { tamam: true, basilan: lab(e) }; }
async function uiFill(a) { const e = uiFind(a); if (!e) return { hata: "öğe bulunamadı; önce ui_list çağır" }; if (!allowed(e)) return { hata: "bu alan güvenlik nedeniyle kapalı" }; const v = String(a.value ?? "");
  if (e.tagName === "SELECT") { const o = [...e.options].find(o => norm(o.textContent) === norm(v) || o.value === v) || [...e.options].find(o => norm(o.textContent).includes(norm(v))); if (!o) return { hata: "seçenek yok", secenekler: [...e.options].map(o => o.textContent.trim()) }; e.value = o.value; }
  else if (e.type === "checkbox" || e.type === "radio") { const want = /^(1|true|evet|ac|acik|on)$/.test(norm(v)); if (e.checked !== want) e.click(); return { tamam: true, durum: e.checked }; }
  else e.value = v;
  e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); await sleep(300); return { tamam: true, alan: lab(e), deger: v }; }

async function cmdHook(q, n) {
  if (/^(?:temayi |tema |modu |ekrani )?(koyu|karanlik|gece|siyah)(?: (?:tema|mod|moda|temaya|temayi))?(?: (?:yap|gec|al|ac|olsun|cevir))?$/.test(n) && /(tema|mod|yap|gec|olsun|cevir)/.test(n)) { setTheme("dark"); K.add("a", `Koyu temaya geçtim${nm()}.`); return true; }
  if (/^(?:temayi |tema |modu |ekrani )?(acik|aydinlik|gunduz|beyaz)(?: (?:tema|mod|moda|temaya|temayi))?(?: (?:yap|gec|al|ac|olsun|cevir))?$/.test(n) && /(tema|yap|gec|olsun|cevir)/.test(n) && !/mod\b/.test(n.replace(/modu?a?\s+(yap|gec)/, ""))) { setTheme("light"); K.add("a", `Açık temaya geçtim${nm()}.`); return true; }
  if (/^(sistem temasi|temayi sisteme|tema sistem)/.test(n)) { setTheme(""); K.add("a", `Tema artık cihazının ayarını izliyor.`); return true; }
  if (/^(sade|basit) (mod|gorunum)/.test(n) || /^(pro|gelismis|tam) (mod|gorunum)/.test(n)) { const r = setMode(/^(pro|gelismis|tam)/.test(n) ? "pro" : "sade"); K.add("a", `${r.mod === "pro" ? "Pro" : "Sade"} moda geçtim${nm()}. ${r.mod === "pro" ? "Tüm sekmeler görünür." : "Yalnızca ana sekmeler görünür; diğerleri “Daha fazla”da."}`); return true; }
  let m = n.match(/^(.+?)\s+(?:izleme listesine|izlemeye|takibe|takip listesine|listeme|watchliste)\s+(?:ekle|al|koy)$/) || n.match(/^(?:izleme listesine|takibe|listeme)\s+(.+?)\s+(?:ekle|al|koy)$/);
  if (m) { const s = m[1].replace(/'?(?:y[iı]|[iı]|u|ü|yu|yü)$/, "").trim(); const sym = COINS[s] || s.toUpperCase(); const r = watch("add", sym, /^[A-Z]{4,5}$/.test(sym) && /(bist|hisse)/.test(n) ? "bist" : "crypto"); K.add("a", r.tamam ? `${esc(r.sembol)} ${r.zaten ? "zaten izleme listende" : "izleme listene eklendi"}${nm()}. ${K.act("Listeyi aç", "go:canli")}` : `Ekleyemedim: ${esc(r.hata)}.`); return true; }
  m = n.match(/^(.+?)\s+(?:izleme listesinden|takipten|listemden|izlemeden)\s+(?:cikar|sil|kaldir)$/);
  if (m) { const s = m[1].replace(/'?(?:y[iı]|[iı]|u|ü|yu|yü)$/, "").trim(); const sym = COINS[s] || s.toUpperCase(); const k = ["crypto", "us", "bist"].find(k => PA.watch?.has(k, sym)) || "crypto"; const r = watch("remove", sym, k); K.add("a", r.zaten ? `${esc(sym)} zaten listende yok.` : `${esc(sym)} izleme listenden çıkarıldı.`); return true; }
  if (/^(izleme listem|takip listem|izlediklerim|listemde ne var)/.test(n)) { const w = watch("list", "x").liste; const all = [...(w.kripto || []), ...(w.abd || []), ...(w.bist || [])]; K.add("a", all.length ? `İzleme listende ${all.length} varlık var${nm()}: ${esc(all.join(", "))}. ${K.act("Listeyi aç", "go:canli")}` : `İzleme listen boş${nm()}. “SOL'u izleme listesine ekle” diyebilirsin.`); return true; }
  if (/^(yenile|verileri yenile|sayfayi yenile|guncelle|verileri guncelle|tazele)$/.test(n)) { $("#refresh")?.click(); K.add("a", `Verileri yeniliyorum${nm()}.`); return true; }
  if (/^(en uste|yukari|basa don|en basa|yukari cik|sayfanin basina)/.test(n)) { scrollTo0(0); K.add("a", "En üste çıktım."); return true; }
  if (/^(en alta|asagi|sona git|en sona|asagi in|sayfanin sonuna)/.test(n)) { scrollTo0(document.documentElement.scrollHeight); K.add("a", "En alta indim."); return true; }
  if (/^(geri|geri don|geri git|onceki sekme|onceki sayfa)$/.test(n)) { history.back(); K.add("a", "Bir önceki sekmeye döndüm."); return true; }
  return false;
}

/* ================= KANCA (Claude'dan önce, anında) ================= */
K.HOOKS.push(async (q, n) => {
  if (/^(neler yapabilirsin|ne yapabilirsin|yeteneklerin|ozelliklerin|neler yaparsin|ne ise yararsin|komutlar|komut listesi)/.test(n)) { K.add("a", `Şunları yapabilirim${nm()}:<br>• <b>Haber</b>: “son dakika haberlerini oku”, “variational haberlerini oku”, “2. haberi oku”, “btc neden düştü”<br>• <b>Alarm</b>: “btc 100 bin üstüne çıkınca haber ver”, “eth %5 düşerse uyar”, “alarmlarım”<br>• <b>Portföy ve risk</b>: “portföyüm”, “pozisyonlarım nasıl”, “risk taraması”, “işlem günlüğümü analiz et”<br>• <b>Puan</b>: “metric'ten 10 puan kazandım”, “puanlarım”<br>• <b>Uygulama</b>: “hype grafiğini aç”, “btc ile eth karşılaştır”, “sol'u izleme listesine ekle”, “koyu tema yap”, “pro mod”, “yenile”, sekme adları<br>• <b>Ses</b>: “brifingi oku”, “şunu oku”, “HYPE'ı hayp diye oku”, 🎤 ile sesli komut<br>• <b>Hafıza</b>: “şunu hatırla: …”, “ne hatırlıyorsun”<br><span class="sub">Emir vermem, pozisyon açıp kapatmam. Sekmeler için “rehber” yaz.</span>`); return true; }
  /* kendi görüşü (Claude yokken ya da hızlı yanıt): günlük analiz + korku endeksi + BTC hareketi */
  if (/^(sence|bence|senin fikrin|fikrin ne|ne dusunuyorsun|gorusun ne|sen ne dersin|piyasa hakkinda ne dusunuyorsun)/.test(n) && !(st.agent && PA.claudeReady?.())) {
    const sc = +PA.M?.intel?.stance?.score, fg = +PA.M?.fng?.[0]?.value, p = await K.price("BTC").catch(() => null); const parts = [];
    if (isFinite(sc)) parts.push(sc <= -0.3 ? "günlük analiz temkinli; ben de aceleci olmazdım" : sc >= 0.3 ? "günlük analiz olumlu; ama coşkuya kapılmadan" : "günlük analiz kararsız; bu da bir bilgi");
    if (isFinite(fg)) parts.push(fg < 25 ? `korku endeksi ${fg}: herkes korkarken panik satışı genelde kötü fikir` : fg > 75 ? `korku endeksi ${fg}: herkes coşkuluyken ben biraz frene basarım` : `korku endeksi ${fg}: ortalarda`);
    if (p?.ch != null) parts.push(`Bitcoin son 24 saatte ${pc(p.ch, 1)}`);
    K.add("a", parts.length ? `Benim görüşüm${nm()}: ${esc(parts.join("; "))}. Kısacası ${isFinite(sc) && sc <= -0.3 ? "savunmada kalır, stopsuz iş yapmam" : isFinite(sc) && sc >= 0.3 ? "trendle giderim ama büyüklüğü abartmam" : "beklemek de bir pozisyondur derim"}. <span class="sub">Bu benim okumam, yatırım tavsiyesi değil. Claude anahtarı bağlıysa çok daha derin düşünebilirim.</span>` : `Şu an elimde yeterli veri yok${nm()}; birazdan tekrar sor, verileri toplayayım.`); return true; }
  if (await newsHook(q, n)) return true;
  if (await whyHook(q, n)) return true;
  if (await alertHook(q, n)) return true;
  if (await cmdHook(q, n)) return true;
  if (/(risk tara|risk analiz|riskim|risk durum|portfoy riski|ne kadar riskli|yogunlasma|risk raporu)/.test(n)) { K.add("a", riskMsg()); return true; }
  if (/(islem gunlu|islem gecmis|gecmis islem|trade analiz|islemlerimi analiz|kazanma oran|islem performans|nasil trade|islemlerim nasil)/.test(n)) { K.add("a", `<span class="sub">işlem geçmişine bakıyorum…</span>`); const d = (n.match(/(\d+)\s*gun/) || [])[1]; const j = await journal(d ? (+d <= 7 ? 7 : +d <= 30 ? 30 : 90) : /ay/.test(n) ? 30 : null); st.msgs.pop(); K.add("a", jrMsg(j)); return true; }
  if (/^(?:benim\s+)?(?:portfoyum|portfoy ozeti|portfoy durumu|portfoyum nasil|portfoyum ne durumda|varliklarim|toplam varligim|ne kadar param var|portfoyumu ozetle|portfoy)(?:\s+(?:nasil|ne durumda|nasil gidiyor|ozet|ozetle|durumu|kac|ne kadar))?$/.test(n)) { K.add("a", pfMsg()); return true; }
  if (/(pozisyonlarim|pozisyon ozet|acik pozisyon|pozisyonlar nasil|kar zarar durum|pozisyon durum|pozisyonlarimi ozetle)/.test(n)) { const t = posMsg(); if (t) { K.add("a", t); return true; } }
  { const m = n.match(/^(?:benim\s+)?(?:(.{2,24}?)\s+)?puan(?:im|larim|lar|i|imi|larimi)?(?:\s+(?:kac|ne|ne kadar|nedir|goster|kac oldu|ne durumda|soyle))?$/); if (m && !/\d/.test(n)) { K.add("a", ptsMsgAll((m[1] || "").replace(/^(toplam|tum|butun|airdrop)$/, ""))); return true; } }
  return false;
});

/* ================= SON ÇARE: yazım hatası düzeltme (Claude yokken) ================= */
const lev = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
let VOC = null, fzBusy = false;
const vocab = () => VOC || (VOC = [...new Set([...Object.values(K.TABS).flatMap(v => norm(v[1] || "").split(" ")), ...Object.keys(K.TABS).map(t => norm(K.tabName(t))).flatMap(x => x.split(" ")), ...Object.keys(COINS),
  ..."fiyat fiyati grafik grafigi karsilastir haber haberleri haberlerini oku brifing bulten portfoyum pozisyonlarim risk taramasi alarm alarmlarim puan puanlarim izleme listesine ekle cikar tema koyu acik yenile rehber hatirla unut gunlugu islem analiz neden dustu yukseldi nasilsin merhaba tesekkurler ayarlar".split(" ")].filter(w => w.length >= 4))]);
K.LAST = async (q, n, local) => { if (fzBusy) return false; const V = vocab(); let ch = 0;
  const fixed = n.split(" ").map(w => { if (w.length < 4 || V.includes(w) || /\d/.test(w)) return w; let best = null, bd = 9; for (const v of V) { const d = lev(w, v); if (d < bd) { bd = d; best = v; } } if (best && bd <= (w.length >= 7 ? 2 : 1)) { ch++; return best; } return w; }).join(" ");
  if (!ch || fixed === n) return false; fzBusy = true; const from = st.msgs.length;
  try { await K.answer(fixed, local); } finally { fzBusy = false; }
  const last = st.msgs[st.msgs.length - 1]; if (st.msgs.length > from && last && /Bunu tam anlayamadım/.test(last.h || "")) return true;
  if (st.msgs.length > from) { const m = st.msgs[from]; if (m && m.r === "a") { m.h = `<span class="sub">“${esc(fixed)}” diye anladım.</span><br>` + m.h; K.draw(); } }
  return st.msgs.length > from; };

/* ================= CLAUDE ARAÇLARI ================= */
const O = (props, req) => ({ type: "object", properties: props, required: req || Object.keys(props), additionalProperties: false });
XT.tools.push(
  { name: "get_news", description: "Uygulamanın canlı haber akışından haberleri döndürür (başlık Türkçe, özet, kaynak, kaç dakika önce). topic boşsa en önemli son dakika haberleri; doluysa o konuyla ilgili (ör. variational, metric, bitcoin, fed). Kullanıcı 'haberleri oku', 'X haberlerini oku', 'şu haberi oku' derse bunu kullan ve haberi doğal cümlelerle anlat.", input_schema: O({ topic: { type: "string" }, count: { type: "integer" } }, []) },
  { name: "set_alert", description: "Fiyat alarmı kurar: coin belirtilen fiyata gelince Cyra sesli ve bildirimle haber verir (yalnızca uygulama açıkken). Fiyat yerine percent verilirse şu anki fiyattan o yüzde kadar yukarı/aşağı seviye hesaplanır.", input_schema: O({ coin: { type: "string" }, price: { type: "number" }, direction: { type: "string", enum: ["up", "down"] }, percent: { type: "number" } }, ["coin"]) },
  { name: "list_alerts", description: "Kurulu fiyat alarmlarını listeler.", input_schema: O({}) },
  { name: "remove_alert", description: "Alarm siler: coin adı, sıra numarası ya da 'hepsi'.", input_schema: O({ which: { type: "string" } }) },
  { name: "risk_scan", description: "Portföy ve açık pozisyonlar için risk taraması: yoğunlaşma, stabil pay, etkin kaldıraç, stopsuz pozisyon, likidasyona uzaklık, uyarılar.", input_schema: O({}) },
  { name: "trade_history", description: "Hyperliquid işlem günlüğü analizi (kapanmış işlemler): kazanma oranı, net, ortalama kazanç/kayıp, kâr faktörü, ücret, fonlama, long/short, coinlere göre.", input_schema: O({ days: { type: "integer", enum: [7, 30, 90] } }, []) },
  { name: "set_theme", description: "Uygulama temasını değiştirir.", input_schema: O({ mode: { type: "string", enum: ["dark", "light", "system"] } }) },
  { name: "set_view_mode", description: "Sade (az sekme) ya da Pro (tüm sekmeler) görünüm.", input_schema: O({ mode: { type: "string", enum: ["sade", "pro"] } }) },
  { name: "watchlist", description: "İzleme listesi: ekle, çıkar ya da listele.", input_schema: O({ action: { type: "string", enum: ["add", "remove", "list"] }, symbol: { type: "string" }, market: { type: "string", enum: ["crypto", "us", "bist"] } }, ["action"]) },
  { name: "scroll", description: "Sayfayı kaydırır: 'top', 'bottom' ya da açık sekmedeki bir kart/başlık adı.", input_schema: O({ to: { type: "string" } }) },
  { name: "search", description: "Uygulamanın arama penceresini bir sorguyla açar (coin, ABD/BIST hissesi, token adresi).", input_schema: O({ query: { type: "string" } }) },
  { name: "ui_list", description: "Açık sekmedeki (ya da açık penceredeki) basılabilir düğmeleri, seçim kutularını ve giriş alanlarını sıra numarasıyla listeler. Hazır bir aracın olmadığı uygulama içi işler için: önce ui_list, sonra ui_click / ui_fill. İşlem, bot, anahtar ve silme denetimleri listelenmez.", input_schema: O({}) },
  { name: "ui_click", description: "ui_list'teki bir öğeye basar (index ya da üzerindeki yazı).", input_schema: O({ index: { type: "integer" }, text: { type: "string" } }, []) },
  { name: "ui_fill", description: "ui_list'teki bir seçim kutusunda seçenek seçer, giriş alanına değer yazar ya da onay kutusunu açar/kapatır.", input_schema: O({ index: { type: "integer" }, text: { type: "string" }, value: { type: "string" } }, ["value"]) },
  { name: "set_pronunciation", description: "Cyra'nın bir kelimeyi sesli okurken nasıl söyleyeceğini kalıcı olarak ayarlar (ör. word HYPE, say hayp).", input_schema: O({ word: { type: "string" }, say: { type: "string" } }) });
Object.assign(XT.run, {
  get_news: async a => { const L = await getNews(a.topic || "", Math.min(Math.max(+a.count || 5, 1), 8)); return { haberler: L.map((x, i) => ({ sira: i + 1, baslik: x.tt, ozet: plain(x.desc).slice(0, 500), kaynak: x.src, kacDakikaOnce: x.t ? Math.round((Date.now() / 1000 - x.t) / 60) : null, onem: x.imp ?? null })), not: L.length ? undefined : "akışta bu konuda haber yok; web_search deneyebilirsin" }; },
  set_alert: a => setAlert(a.coin, a.price, a.direction, a.percent), list_alerts: () => ({ alarmlar: st.alerts.map((x, i) => ({ sira: i + 1, coin: x.coin, kosul: x.op === ">" ? "üstüne çıkınca" : "altına inince", fiyat: x.px })) }), remove_alert: a => ({ silinen: delAlerts(a.which) }),
  risk_scan: () => risk(), trade_history: a => journal(a.days), set_theme: a => setTheme(a.mode === "system" ? "" : a.mode), set_view_mode: a => setMode(a.mode), watchlist: a => watch(a.action, a.symbol || "x", a.market), scroll: a => scrollTo(a.to),
  search: a => { PA.openSearch?.(String(a.query || "") || null); return { tamam: true }; }, ui_list: () => uiList(), ui_click: a => uiClick(a), ui_fill: a => uiFill(a),
  set_pronunciation: a => { const k = String(a.word || "").trim().toLocaleLowerCase("tr"), v = String(a.say || "").trim(); if (!k || !v) return { hata: "eksik" }; st.pron = st.pron && typeof st.pron === "object" ? st.pron : {}; st.pron[k] = v; K.save(); return { tamam: true }; } });
Object.assign(XT.stat, { get_news: "haberlere bakıyorum", set_alert: "alarmı kuruyorum", risk_scan: "riskleri tarıyorum", trade_history: "işlem geçmişine bakıyorum", ui_list: "ekrana bakıyorum", ui_click: "düğmeye basıyorum", ui_fill: "ayarı değiştiriyorum", watchlist: "izleme listesini güncelliyorum" });
PA.cyraPlus = { getNews, setAlert, risk, journal, portfolio, uiList, uiClick, uiFill, watch, setTheme, setMode };
})();
