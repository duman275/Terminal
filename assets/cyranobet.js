/* Sekme nöbeti (v417, yalnızca sahibin cihazında; PA.cyraTabs).
   Vega uygulamadaki sekmelerin verisini (sunucunun saatlik/günlük yazdığı data/*.json) düzenli kontrol eder; belirgin değişim olunca
   Cyra yorumlar ve bildirir. Sekme açmaz, ekranı değiştirmez; ses kendiliğinden başlamaz.
   - 20 dakikada bir (arka plan izni açıksa uygulama arkadayken de), dosya değişmediyse 304 ile ucuz.
   - Her gösterge için son değer cihazda (st.tabw, yalnızca piyasa verisi; kişisel veri yok) tutulur; eşik aşılınca olay.
   - Komutlar: "sekmeleri kontrol et", "sekme nöbeti", "sekmelerde ne değişti", "sekme nöbetini kapat/aç". Claude aracı tab_watch. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K || !PA.isOwner?.()) return;
const esc = PA.esc, st = K.st, G = PA.cyraVega;
const W = st.tabw = st.tabw && typeof st.tabw === "object" ? st.tabw : {}; W.v = W.v || {}; W.ev = Array.isArray(W.ev) ? W.ev : []; if (W.on == null) W.on = true;
const num = (x, d = 1) => PA.num ? PA.num(x, d) : (+x).toFixed(d);
const big = x => PA.bigN ? PA.bigN(x) : num(x, 0);
const pc = (a, b) => b ? (a / b - 1) * 100 : 0;
const FD = {};
async function file(n) { const c = FD[n]; if (c && Date.now() - c.t < 15 * 6e4) return c.d;
  try { const r = await fetch(`data/${n}.json`, { cache: "no-cache" }); if (r.ok) { const d = await r.json(); FD[n] = { t: Date.now(), d }; return d; } } catch { } return c?.d || null; }
const last = a => Array.isArray(a) && a.length ? a[a.length - 1] : null;

/* göstergeler: [anahtar, sekme, ad, dosya, değer(d), değişim türü ("pp" puan farkı | "%" yüzde), eşik, yorum(yeni, eski)] */
const IND = [
  ["fng", "duygu", "Korku endeksi", "fng", d => +d?.alt?.v, "pp", 8, (a, b) => a > b ? `korku azaldı (${b} → ${a}); ${a >= 75 ? "aşırı açgözlülük bölgesi, kâr almayı düşün" : "risk iştahı geri geliyor"}` : `korku arttı (${b} → ${a}); ${a <= 25 ? "aşırı korku: tarihsel olarak kademeli alım bölgesi" : "temkinli ol"}`],
  ["mvrv", "zincir", "BTC MVRV", "markets", d => +d?.onchain?.mvrv, "pp", 0.12, (a, b) => `MVRV ${num(b, 2)} → ${num(a, 2)}; ${a < 1 ? "fiyat ortalama maliyetin altında: tarihsel dip bölgesi" : a > 3 ? "aşırı değerli bölge" : a > b ? "değerleme toparlanıyor" : "değerleme geriliyor"}`],
  ["puell", "zincir", "Puell çarpanı", "markets", d => +d?.onchain?.puell, "pp", 0.15, (a, b) => `madenci geliri göstergesi ${num(b, 2)} → ${num(a, 2)}${a < 0.5 ? ": madenciler baskı altında (dip sinyali)" : ""}`],
  ["btcd", "sektor", "BTC hakimiyeti", "sectors", d => +d?.stats?.btcD, "pp", 0.6, (a, b) => `BTC hakimiyeti %${num(b, 1)} → %${num(a, 1)}; ${a > b ? "para BTC'ye kaçıyor, altcoinler zayıf kalabilir" : "altcoinlere geçiş (altsezon işareti) olabilir"}`],
  ["usdtd", "sektor", "Stabil (USDT) hakimiyeti", "sectors", d => +d?.stats?.usdtD, "pp", 0.3, (a, b) => `USDT hakimiyeti %${num(b, 2)} → %${num(a, 2)}; ${a > b ? "yatırımcı stabile kaçıyor (risk azaltma)" : "stabilden kriptoya para giriyor"}`],
  ["tvl", "sektor", "DeFi TVL", "sectors", d => +d?.stats?.tvl, "%", 6, (a, b) => `DeFi'de kilitli değer ${big(b)} → ${big(a)} $`],
  ["pcr", "opsiyon", "BTC put/call (OI)", "optdeep", d => +d?.BTC?.pcrOi, "pp", 0.1, (a, b) => `BTC opsiyonlarında put/call ${num(b, 2)} → ${num(a, 2)}; ${a > b ? "koruma (put) talebi artıyor: piyasa düşüşe karşı sigortalanıyor" : "call ağırlığı artıyor: yukarı beklenti"}`],
  ["gex", "opsiyon", "BTC gamma yönü", "optdeep", d => Math.sign(+d?.BTC?.gexTotal || 0), "flip", 0, (a) => a > 0 ? "BTC'de piyasa yapıcı gamması pozitife döndü: oynaklık bastırılır, fiyat sıkışabilir" : "BTC'de gamma negatife döndü: hareketler büyüyebilir, oynaklık artar"],
  ["oi", "likid", "BTC açık pozisyon", "deep_derivs", d => +d?.coins?.BTC?.oi, "%", 7, (a, b) => `BTC vadeli açık pozisyon ${big(b)} → ${big(a)} $; ${a > b ? "kaldıraç artıyor (sert hareket riski)" : "kaldıraç temizleniyor"}`],
  ["fund", "likid", "BTC fonlama", "deep_derivs", d => +d?.coins?.BTC?.fund * 100, "pp", 0.01, (a, b) => `BTC fonlaması %${num(b, 3)} → %${num(a, 3)}; ${a > 0.03 ? "longlar kalabalık" : a < -0.005 ? "shortlar kalabalık, sıkışma (squeeze) olabilir" : "dengeli"}`],
  ["liq", "likid", "BTC likidasyon haritası", "liqagg", d => +d?.assets?.BTC?.total, "%", 15, (a, b) => `BTC likidasyon seviyelerindeki toplam ${big(b)} → ${big(a)} $`],
  ["whl", "duygu", "Balina long oranı", "deep_whales", d => { const h = last(d?.hist); return h ? h.L / Math.max(1, h.L + h.S) * 100 : NaN; }, "pp", 6, (a, b) => `büyük cüzdanlarda long payı %${num(b, 0)} → %${num(a, 0)}; ${a > b ? "balinalar long'a dönüyor" : "balinalar short'a yükleniyor"}`],
  ["bnb", "borsa", "Binance BTC rezervi", "cexflow", d => { const c = (d?.cex || []).find(x => x.n === "Binance"); return +last(c?.tok?.BTC)?.[1]; }, "%", 1.5, (a, b) => `Binance'deki BTC ${num(b, 0)} → ${num(a, 0)}; ${a > b ? "borsaya BTC giriyor (satış baskısı ihtimali)" : "borsadan BTC çıkıyor (birikim işareti)"}`],
  ["hbb", "hype", "HYPE günlük geri alım", "hype", d => +d?.buyback?.d1, "%", 35, (a, b) => `Hyperliquid günlük geri alım ${big(b)} → ${big(a)} $`],
  ["hpx", "hype", "HYPE staking APR", "hype", d => +d?.staking?.apr, "pp", 0.5, (a, b) => `HYPE stake getirisi %${num(b, 2)} → %${num(a, 2)}`],
];
/* tekil olaylar: yeni bülten, radar erken sinyali, ısınan tema */
async function specials(out) {
  const I = await file("intel"); if (I?.updated && W.intel !== I.updated) { const was = W.intel; W.intel = I.updated; if (was) out.push({ k: "intel", tab: "haber", txt: `Yeni günlük bülten geldi: ${String(I.stance?.label || "").slice(0, 40)}${I.summary ? " · " + String(I.summary).slice(0, 140) : ""}` }); }
  const R = await file("radar"); const L = (R?.early?.list || []).filter(x => (x.sc ?? x.score ?? 0) >= 6 && x.ok !== false); const ids = L.map(x => x.id || x.name || x.n).filter(Boolean);
  if (W.radar) { const nw = L.filter(x => !W.radar.includes(x.id || x.name || x.n)); if (nw.length) out.push({ k: "radar", tab: "airdrop", txt: `Radara yeni erken sinyal: ${nw.slice(0, 3).map(x => x.name || x.n).join(", ")} (tokensiz, puan ≥6)` }); } W.radar = ids.slice(0, 120);
  const T = await file("trend"); const hot = (T?.themes || []).filter(t => t.mom >= 3 && t.c24 >= 5).map(t => t.id);
  if (W.hot) { const nh = (T.themes || []).filter(t => hot.includes(t.id) && !W.hot.includes(t.id)); if (nh.length) out.push({ k: "trend", tab: "cyra", txt: `Gündemde ısınan konu: ${nh.slice(0, 3).map(t => `${t.name} (${num(t.mom, 1)}×)`).join(", ")}` }); } W.hot = hot; }

let busy = false;
async function run(manual) { if (busy || (!manual && !W.on)) return []; if (!manual && document.hidden && st.bg === false) return []; busy = true; const out = [];
  try { for (const [k, tab, lab, f, fn, typ, th, cm] of IND) { let v; try { v = fn(await file(f)); } catch { v = NaN; } if (!isFinite(v)) continue;
      const o = W.v[k]; if (o == null) { W.v[k] = v; continue; }
      const ch = typ === "%" ? pc(v, o) : v - o, hit = typ === "flip" ? v !== o && v !== 0 : Math.abs(ch) >= th;
      if (hit) { out.push({ k, tab, lab, txt: cm(v, o) }); W.v[k] = v; } }
    try { await specials(out); } catch { }
    if (out.length) { const t = Date.now(); out.forEach(e => W.ev.unshift({ ...e, t })); W.ev = W.ev.slice(0, 80); }
    W.at = Date.now(); K.save();
    if (out.length && !manual) report(out); } finally { busy = false; }
  return out; }
const TABN = t => { try { return K.tabName?.(t) || t; } catch { return t; } };
function comment(out) { const neg = out.filter(e => /korku arttı|short'a|stabile kaç|negatife|satış baskısı|geriliyor|put\) talebi/.test(e.txt)).length, pos = out.filter(e => /korku azaldı|long'a|kriptoya para|birikim|toparlanıyor|yukarı beklenti/.test(e.txt)).length;
  return neg > pos ? "Toplamda işaretler temkin tarafında; kaldıracı ve stopları gözden geçirmeni öneririm." : pos > neg ? "Toplamda işaretler olumluya dönüyor; yine de acele etmeden teyit bekleyelim." : "İşaretler karışık; tek bir göstergeye göre karar vermeyelim."; }
function report(out) { const vg = G?.VA ? G.VA(`Sekmeleri kontrol ettim, ${out.length} değişiklik var:`, "sekme nöbeti") : "Sekme nöbeti:";
  K.add("a", vg + out.slice(0, 6).map(e => `<div class="sub">• <b>${esc(TABN(e.tab))}</b>: ${esc(e.txt)} ${K.act("Aç", "go:" + e.tab)}</div>`).join("") + `<div style="margin-top:4px"><b>Cyra:</b> ${esc(comment(out))}</div>`);
  try { PA.notify?.("cyra-tabw:" + Date.now(), "Vega: sekmelerde değişiklik", `${out.length} gösterge değişti (${[...new Set(out.map(e => TABN(e.tab)))].slice(0, 3).join(", ")}); Cyra yorumladı.`); } catch { }
  try { K.pushF?.("tabw:" + Date.now(), "vega", "Sekmelerde " + out.length + " değişiklik", "", 1); } catch { }
  try { G?.memSave?.("[sekme nöbeti] " + out.map(e => e.txt).join(" | ").slice(0, 600), "Vega"); } catch { } }
function listHtml() { const E = W.ev.slice(0, 12);
  return `<b>🛰️ Sekme nöbeti</b> <span class="sub">${W.on ? "açık" : "kapalı"} · son kontrol ${W.at ? new Date(W.at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "—"} (UTC+3) · ${IND.length} gösterge + bülten, radar, gündem</div>`
    + (E.length ? E.map(e => `<div class="sub">• ${new Date(e.t).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · <b>${esc(TABN(e.tab))}</b>: ${esc(e.txt)}</div>`).join("") : `<div class="sub">Henüz kayda değer değişiklik yok; ilk turda başlangıç değerlerini aldım.</div>`)
    + `<div class="sub" style="margin-top:3px">İzlenenler: ${esc(IND.map(x => x[2]).join(", "))}.</div>${K.act("Şimdi kontrol et", "tabw:run")} ${K.act(W.on ? "Nöbeti kapat" : "Nöbeti aç", "tabw:" + (W.on ? "off" : "on"))}`; }
K.ACTS.tabw = async v => { if (v === "off" || v === "on") { W.on = v === "on"; K.save(); return K.add("a", listHtml()); } const o = await run(true); K.add("a", o.length ? (report(o), "") || listHtml() : `Sekmeleri kontrol ettim; son kontrolden beri eşiği aşan değişiklik yok. ${K.act("Geçmiş", "tabw:list")}`); };
K.HOOKS.unshift(async (q, n) => {
  if (/sekme (nobeti|nobetini|kontrolu)|sekmeleri (kontrol|tara|denetle)|sekmelerde ne (degisti|var|oldu)|tum sekmeler/.test(n)) {
    if (/kapat|durdur/.test(n)) { W.on = false; K.save(); K.add("a", "Sekme nöbetini kapattım."); return true; }
    if (/\bac\b|baslat/.test(n)) { W.on = true; K.save(); K.add("a", "Sekme nöbeti açık: 20 dakikada bir tüm sekmelerin verisini kontrol ederim."); return true; }
    if (/kontrol et|tara|denetle|ne degisti/.test(n)) { await K.ACTS.tabw("run"); return true; }
    K.add("a", listHtml()); return true; } return false; });
if (K.XT) { K.XT.tools.push({ name: "tab_watch", description: "Uygulama sekmelerinin verisindeki son önemli değişiklikler (korku endeksi, MVRV, BTC hakimiyeti, stabil hakimiyeti, opsiyon put/call ve gamma, açık pozisyon, fonlama, likidasyon, balina long oranı, borsa rezervi, HYPE geri alımı, yeni bülten, radar, ısınan gündem). run=true şimdi kontrol eder.", input_schema: { type: "object", properties: { run: { type: "boolean" } } } });
  K.XT.run.tab_watch = async a => { if (a?.run) await run(true); return { son_kontrol: W.at, olaylar: W.ev.slice(0, 15).map(e => ({ sekme: e.tab, ne: e.txt, zaman: e.t })) }; }; K.XT.stat.tab_watch = "Sekmeleri kontrol ediyorum"; }
K.SYS = K.SYS || []; K.SYS.push(() => W.ev.length ? "SEKME NÖBETİ (Vega uygulama verisini 20 dk'da bir kontrol eder; son değişiklikler): " + W.ev.slice(0, 6).map(e => `${e.tab}: ${e.txt}`).join(" | ") + ". Uygun yerde bunları yorumuna kat." : "");
/* ---- 7/24 hazır (v418, kullanıcı isteği): tüm nöbetler bir kez açılır; mikrofon ("Hey Cyra") ve "uyanık tut" sesi
   telefondaki müziği durdurduğu için kendiliğinden açılmaz, istenirse "uyanık tut" ile açılır. ---- */
function allOn() { const V = G?.V, O = st.orc, Fk = PA.cyraFikir?.F, D = PA.cyraDuo?.D;
  st.nobet = true; st.bg = true; st.agenda = true; st.mornOn = true; st.wkOn = true; st.eveOn = true; W.on = true;
  if (V) V.selfOff = false; if (O) { O.sigNtf = true; O.fundNtf = true; } if (Fk?.ini) Fk.ini.on = true; if (D) D.auto = true; K.save(); }
function s247() { const V = G?.V, O = st.orc, Fk = PA.cyraFikir?.F, D = PA.cyraDuo?.D, ok = b => b ? "✅" : "⛔";
  const L = [["Nöbet (fiyat ve önemli haber, dakikada bir)", st.nobet !== false], ["Arka planda da çalışma", st.bg !== false], ["Sekme nöbeti (20 dk)", W.on], ["Vega görevleri (dakikada bir)", true], ["Vega'nın kendi görevleri", V && !V.selfOff], ["Gündeme göre ek görevler", st.agenda !== false], ["Cyra'nın inisiyatifi (Vega'ya görev, sohbet)", Fk?.ini?.on !== false], ["Görüş defteri (30 dk)", true], ["Cyra–Vega otomatik sohbet", D?.auto !== false], ["Sinyal bildirimi", O?.sigNtf !== false], ["Yatırım turu bildirimi", O?.fundNtf !== false], ["Sabah brifingi", st.mornOn !== false], ["Akşam özeti", !!st.eveOn], ["Pazar haftalık değerlendirme", st.wkOn !== false], ["Sunucu nöbeti (uygulama kapalıyken, saatte bir)", !!localStorage.getItem("pa-ozel-key")], ["Uyanık tut (Android'de sayfa uyumasın; müziği durdurur)", st.bgKeep === true]];
  return `<b>🛡️ 7/24 nöbet durumu</b>${L.map(([a, b]) => `<div class="sub">${ok(b)} ${esc(a)}</div>`).join("")}<div class="sub" style="margin-top:3px">Uygulama açıkken ya da arkadayken her şey çalışır. Telefon uygulamayı tamamen kapatırsa sunucu nöbeti (Vega görevleri, fiyat/haber, radar, gündem) saatte bir devam eder ve bildirim yollar. “Uyanık tut” açılırsa Android sayfayı uyutmaz ama telefonda çalan müziği durdurur.</div>${K.act("Hepsini aç", "s247:on")} ${st.bgKeep === true ? "" : K.act("Uyanık tut'u aç", "cq:uyanık tut")}`; }
K.ACTS.s247 = v => { if (v === "on") allOn(); K.add("a", s247()); };
if (st.v247 !== 1) { st.v247 = 1; setTimeout(() => { allOn(); try { K.add("a", "🛡️ Vega'yla 7/24 nöbetteyiz: tüm izlemeler açık. " + K.act("Nöbet durumu", "s247:show")); } catch { } }, 9000); }
K.HOOKS.unshift(async (q, n) => { if (!/(7 ?\/ ?24|7 24|yedi yirmi dort|nobet durumu|nobetler(in)?|tum nobetler|her seyi izle|hepsini ac)/.test(n) || /sekme/.test(n)) return false;
  if (/(ac|acik|izle|hazir ol|calis)/.test(n) && !/durum|neler/.test(n)) allOn(); K.add("a", s247()); return true; });
setTimeout(() => run(false), 50e3); setInterval(() => run(false), 20 * 6e4);
PA.cyraTabs = { run, W, IND, listHtml };
})();
