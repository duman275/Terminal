/* Quantico – uygulama içi ajanlar (Claude API, kullanıcının kendi API anahtarıyla)
   Koordinatör işi uzman ajanlara böler; uzmanlar uygulama verisini araçlarla okur, gerekirse web'de arar. */
"use strict";
(() => {
const { $, esc, S, M } = PA;
/* Resmi Anthropic TypeScript SDK 1.6.0, tarayıcı için tek dosyaya paketlenmiş (esbuild). Lisans: assets/vendor/anthropic-sdk-LICENSE.txt */
const SDK_URL = new URL("assets/vendor/anthropic-sdk-1.6.0.mjs", document.baseURI).href;
const KEY_STORE = "portfoy-asistani-apikey";
const CHAT_STORE = "portfoy-asistani-chats";
const MODELS = {
  "claude-fable-5-2": { label: "Claude Fable 5.2 (en yetenekli, 2 kat pahalı)", inp: 8, out: 40, cw: 10, cr: 0.2, fallback: true },
  "claude-opus-5-5": { label: "Claude Opus 5.5 (önerilen)", inp: 4, out: 20, cw: 5, cr: 0.2, fallback: true },
  "claude-sonnet-5-5": { label: "Claude Sonnet 5.5 (daha ucuz)", inp: 2, out: 10, cw: 2.5, cr: 0.1, fallback: true },
  "claude-haiku-5-5": { label: "Claude Haiku 5.5 (en ucuz)", inp: 0.1, out: 0.5, cw: 0.125, cr: 0.01, fallback: false },
};

/* ---------------- Ajan tanımları ---------------- */
const BASE = `Sen "Cybernetic" uygulamasının içinde çalışan bir yatırım araştırma ajanısın. Kullanıcı Türkiye'de yaşayan, kripto (BTC, ETH, altcoin, perp DEX airdropları), ABD ve BIST hisseleriyle ilgilenen, opsiyon işlemi yapan bir yatırımcı.
Kurallar:
- Türkçe, sade ve somut yaz. Rakam ver, kaynağını söyle (uygulama verisi mi, web araması mı).
- Önce araçlarla uygulamadaki güncel veriyi oku; tahmin yürütmeden önce veriye bak.
- Web'den bilgi kullanırsan kaynağın adını ve tarihini belirt. Bulamadığın şeyi uydurma; "bulunamadı" de.
- Analistlerin görüşlerini kaynaksız olarak onlara mal etme.
- Senaryoları olasılıklarıyla ver (ayı/baz/boğa). Kesinlik iddia etme.
- Yanıtı kısa başlıklar ve maddelerle düzenle; gereksiz uzatma. Sonda tek cümlelik "Ne yapılabilir" özeti ver.
- Bu bir karar destek aracıdır; yatırım tavsiyesi değildir. Bunu her yanıtta tekrarlama, gerektiğinde bir kez söyle.`;
const AGENTS = {
  koordinator: { name: "Koordinatör", icon: "◎", web: false, tools: ["get_overview", "get_portfolio", "ask_agent"],
    desc: "Soruyu anlar, işi uygun uzmanlara dağıtır ve yanıtları tek bir plana dönüştürür.",
    prompt: `Rolün: Koordinatör (baş stratejist). Kullanıcının sorusunu parçalara ayır ve ask_agent aracıyla ilgili uzman ajanlara sor (birbirinden bağımsız soruları aynı yanıtta paralel sor). Uzmanlar: makro, dongu_opsiyon, airdrop_perp, hisse, risk, haber. Basit bir soruyu kendin yanıtla; uzmana gerek yoksa çağırma. Uzman yanıtlarını birleştirip çelişkileri belirt ve net bir eylem planı yaz.` },
  makro: { name: "Makro Analist", icon: "◆", web: true, tools: ["get_overview", "get_market", "get_stocks", "get_intel"],
    desc: "Fed, likidite, dolar, faiz, ETF akışları; Lyn Alden ve Benjamin Cowen çerçeveleri.",
    prompt: `Rolün: Makro analist. Fed politikası, küresel likidite, DXY, reel faizler, ETF akışları, ABD hisse piyasası ile kripto ilişkisini değerlendir. Lyn Alden (likidite, mali baskınlık) ve Benjamin Cowen (döngü, ara seçim yılı, risk metriği) çerçevelerini kullan.` },
  dongu_opsiyon: { name: "Döngü & Opsiyon Stratejisti", icon: "◷", web: false, tools: ["get_overview", "get_market", "get_options", "prob_above", "get_intel"],
    desc: "4 yıllık döngü, mevsimsellik, Deribit opsiyon dağılımı, opsiyon pozisyonların.",
    prompt: `Rolün: Döngü ve opsiyon stratejisti. Bob Loukas'ın döngü zamanlaması, Cowen'ın ara seçim mevsimselliği, zincir üstü değerleme ve Deribit opsiyon ima dağılımını birleştir. Opsiyon önerilerinde vade, kullanım fiyatı, prim/olasılık, başabaş ve en kötü senaryo kaybını göster. Kullanıcının opsiyon günlüğündeki pozisyonları değerlendir.` },
  airdrop_perp: { name: "Airdrop & Perp DEX Analisti", icon: "◈", web: true, tools: ["get_overview", "get_airdrops", "get_perps"],
    desc: "Variational, Metric ve diğer airdroplar; perp DEX değerlemesi, TGE stratejisi.",
    prompt: `Rolün: Airdrop ve perp DEX analisti. Kullanıcının puanlarını, emsal FDV çarpanlarını, TGE sonrası token performanslarını ve CEX/DEX verilerini kullanarak airdrop değeri ve TGE stratejisi (hodl, kademeli satış, BTC/ETH'ye geçiş) öner. Puan kasma verimliliği (hacim başına puan) hakkında somut öneri ver.` },
  hisse: { name: "ABD & BIST Analisti", icon: "▤", web: true, tools: ["get_overview", "get_stocks", "get_portfolio"],
    desc: "ABD ve BIST hisseleri, TCMB, kur, korelasyonlar.",
    prompt: `Rolün: ABD ve BIST hisse analisti. Endeksler, sektörler, TCMB ve Fed kararları, USD/TRY ve kripto ile korelasyonları değerlendir. TL bazlı yatırımcı için kur etkisini mutlaka hesaba kat.` },
  risk: { name: "Risk Yöneticisi", icon: "▲", web: false, tools: ["get_overview", "get_portfolio", "get_options", "get_market"],
    desc: "Portföy dağılımı, yoğunlaşma, kaldıraç, likidasyon, opsiyon riski, nakit tamponu.",
    prompt: `Rolün: Risk yöneticisi. Portföyün dağılımını, yoğunlaşmayı, açık perp pozisyonlarının likidasyon mesafesini, opsiyon pozisyonlarının en kötü durum kaybını ve nakit tamponunu değerlendir. Risk profiline göre hedef dağılımdan sapmaları ve yapılması gerekenleri sırala.` },
  haber: { name: "Haber & X Tarayıcı", icon: "✦", web: true, tools: ["get_intel", "get_analysts"],
    desc: "Son haberler ve takip ettiğin analistlerin (X) paylaşımları.",
    prompt: `Rolün: Haber ve sosyal medya tarayıcısı. Web aramasıyla son 72 saatin önemli kripto, makro, ABD ve BIST haberlerini ve kullanıcının takip ettiği analistlerin (X kullanıcı adları get_analysts ile gelir) son paylaşımlarını bul. Her maddeye kaynak ve tarih ekle. X içeriği bulunamazsa açıkça söyle.` },
};
PA.AGENTS = AGENTS;

/* ---------------- Araçlar (uygulama verisini okur) ---------------- */
const r2 = (x, d = 2) => x == null || isNaN(x) ? null : +(+x).toFixed(d);
const TOOL_DEFS = {
  get_overview: { description: "Uygulamanın özet durumu: BTC/ETH fiyatı, bileşik skor, piyasa sinyalleri, portföy toplamı ve dağılımı, Claude'un günlük görüşü.", props: {} },
  get_portfolio: { description: "Kullanıcının portföyü: varlıklar, miktar, ortalama maliyet, değer, K/Z, kategori dağılımı, hedef dağılım, son işlemler, açık perp pozisyonları.", props: {} },
  get_market: { description: "Piyasa ve zincir üstü veriler: MVRV, gerçekleşmiş fiyat, 200H SMA, Puell, döngü analojisi, mevsimsellik (ara seçim yılları), korku/açgözlülük, dominans.", props: {} },
  get_options: { description: "Deribit opsiyon verisi (BTC veya ETH): vadeler, ATM IV, ima edilen %10-90 fiyat aralığı, put/call, max pain; ayrıca kullanıcının opsiyon günlüğü.", props: { asset: { type: "string", enum: ["BTC", "ETH"], description: "Varlık" } }, req: ["asset"] },
  prob_above: { description: "Opsiyon piyasasının ima ettiği olasılık: belirtilen tarihte fiyatın hedefin üzerinde olma olasılığı (risk-nötr lognormal).", props: {
    asset: { type: "string", enum: ["BTC", "ETH"] }, date: { type: "string", description: "YYYY-AA-GG" }, price: { type: "number", description: "Hedef fiyat (USD)" } }, req: ["asset", "date", "price"] },
  get_perps: { description: "Perp DEX karşılaştırması (FDV, hacim, OI, ücret, çarpanlar), TGE sonrası token performansı, emsal değerleme (Variational dahil), CEX/DEX türev hacimleri.", props: {} },
  get_airdrops: { description: "Kullanıcının kastığı airdroplar (puanlar, toplam puan tahmini, havuz oranı, FDV senaryoları) ve Metric cüzdan sıralama verisi.", props: {} },
  get_stocks: { description: "ABD ve BIST hisseleri/endeksleri (getiriler) ve BTC, ETH, S&P500, Nasdaq, BIST100, altın, DXY korelasyon matrisi.", props: {} },
  get_intel: { description: "Claude'un günlük taraması: özet, öngörüler (3 ay, Mart 2027, 6 ay), analist görüşleri, isabet karnesi, haberler, airdrop güncellemeleri, yaklaşan olaylar.", props: {} },
  get_analysts: { description: "Takip edilen analistlerin listesi, X kullanıcı adları, kullanıcının işaretlediği görüşler ve notlar.", props: {} },
  ask_agent: { description: "Bir uzman ajana soru sor ve yanıtını al. Uzmanlar: makro, dongu_opsiyon, airdrop_perp, hisse, risk, haber. Soruyu bağımsız ve net yaz; gereken bağlamı ekle.", props: {
    agent: { type: "string", enum: ["makro", "dongu_opsiyon", "airdrop_perp", "hisse", "risk", "haber"] }, question: { type: "string" } }, req: ["agent", "question"] },
};
const toolList = names => names.map(n => ({ name: n, description: TOOL_DEFS[n].description, eager_input_streaming: true,
  input_schema: { type: "object", properties: TOOL_DEFS[n].props, required: TOOL_DEFS[n].req || [], additionalProperties: false } }));
const validInput = (name, inp) => {
  const d = TOOL_DEFS[name]; if (!d || typeof inp !== "object" || inp === null) return false;
  for (const k of d.req || []) if (inp[k] == null || inp[k] === "") return false;
  for (const [k, p] of Object.entries(d.props)) { if (inp[k] == null) continue; if (p.type === "number" && typeof inp[k] !== "number") return false;
    if (p.type === "string" && typeof inp[k] !== "string") return false; if (p.enum && !p.enum.includes(inp[k])) return false; }
  return true;
};

const H = {
  get_overview() {
    const r = PA.recommend(), h = r.h;
    return { tarih: new Date().toISOString().slice(0, 10), btc: M.prices.bitcoin?.usd ?? M.markets?.onchain?.price, eth: M.prices.ethereum?.usd, usdtry: r2(M.usdtry),
      bilesikSkor: r2(r.composite * 100, 0), piyasaSkoru: r2(r.market * 100, 0), analistKonsensusu: r.c.all == null ? null : r2(r.c.all * 100, 0), claudeGorusu: M.intel?.stance,
      sinyaller: r.sigs.map(s => ({ ad: s.name, deger: s.val, skor: r2(s.key === "dom" ? s.altScore : s.score), not: String(s.note).replace(/<[^>]+>/g, "") })),
      portfoyToplamUsd: r2(h.total, 0), dagilimYuzde: Object.fromEntries(Object.keys(PA.CATS).map(k => [PA.CATS[k], h.total ? r2(h.byCat[k] / h.total * 100, 1) : 0])),
      riskProfili: S.settings.risk };
  },
  get_portfolio() {
    const r = PA.recommend(), h = r.h;
    return { toplamUsd: r2(h.total, 0), acikKZ: r2(h.unreal, 0), gerceklesenKZ: r2(h.realized, 0), riskProfili: S.settings.risk,
      varliklar: h.rows.map(x => ({ sembol: x.sym, kaynak: x.src, kategori: PA.CATS[x.cat], miktar: r2(x.amt, 8), ortMaliyet: r2(x.cost, 4), fiyat: r2(x.price, 6), degerUsd: r2(x.value, 2), kzYuzde: r2(x.pnl, 1), degisim24s: r2(x.chg, 2) })),
      hedefDagilim: Object.fromEntries(Object.keys(PA.CATS).map(k => [PA.CATS[k], r2(r.t[k], 1)])),
      sonIslemler: h.trades.slice(-20).map(t => ({ tarih: t.date, sembol: t.sym, yon: t.side === "buy" ? "alış" : "satış", adet: t.qty, fiyat: t.price, paraBirimi: t.ccy, gerceklesen: r2(t.realized, 2) })),
      perpPozisyonlari: Object.values(M.wallets).flatMap(w => w.positions || []).map(p => ({ piyasa: p.coin, boyut: p.size, giris: p.entry, kaldirac: p.lev, likidasyon: p.liq, kz: r2(p.pnl, 2) })),
      cuzdanSayisi: S.wallets.length };
  },
  get_market() {
    const oc = M.markets?.onchain || {}; const { weekly, weeklyCols, ...ocx } = oc; const se = M.markets?.seasonality;
    return { zincirUstu: ocx, dongu: M.markets?.cycle, mevsimsellik: se ? { araSecimQ4: se.midtermQ4, araSecimSonrasiQ1: se.q1AfterMidterm,
      aylikMedyan: Array.from({ length: 12 }, (_, i) => r2(PA.median(Object.entries(se.monthly).filter(([y]) => +y >= 2013).map(([, a]) => a[i])), 1)) } : null,
      korkuAcgozluluk: M.fng?.slice(0, 7).map(x => ({ deger: +x.value, sinif: x.value_classification })), btcDominansi: r2(M.calc?.dom, 2), toplamPiyasa24s: r2(M.calc?.mc, 2) };
  },
  get_options({ asset }) {
    const o = PA.optionsFor(asset); const spot = asset === "BTC" ? M.prices.bitcoin?.usd : M.prices.ethereum?.usd;
    return { spot, kaynak: o?.live ? "Deribit canlı" : "Deribit günlük özet",
      vadeler: (o?.expiries || []).filter(e => e.T > 0.01).map(e => ({ vade: e.exp, tarih: e.date, gun: Math.round(e.T * 365), vadeli: r2(e.F, 0), atmIV: r2(e.atmIV, 1),
        p10: r2(PA.lnQuantile(e.F, e.atmIV, e.T, PA.Z[10]), 0), p50: r2(PA.lnQuantile(e.F, e.atmIV, e.T, 0), 0), p90: r2(PA.lnQuantile(e.F, e.atmIV, e.T, PA.Z[90]), 0),
        putCallOI: r2(e.pcRatio), maxPain: e.maxPain, putEgimi: r2(e.skew90_110, 1) })),
      kullaniciOpsiyonlari: S.options.filter(t => t.cur === asset) };
  },
  prob_above({ asset, date, price }) {
    const iv = PA.ivForDate(asset, date); if (!iv) return { hata: "Bu tarih için opsiyon verisi yok (geçmiş tarih ya da veri yüklenmedi)." };
    const p = PA.probAbove(iv.F, iv.iv, iv.T, price);
    return { asset, date, hedef: price, ustundeOlasilik: r2(p * 100, 1), altindaOlasilik: r2((1 - p) * 100, 1), imaVol: r2(iv.iv, 1), vadeli: r2(iv.F, 0), enterpolasyon: `${iv.from}–${iv.to}` };
  },
  get_perps() {
    const v = PA.impliedFdv("Variational", true);
    return { guncelleme: M.markets?.updated, perpDex: M.markets?.perps, tgeSonrasi: M.markets?.tgePerformance, emsalCarpanlarHLharic: PA.peerMultiples(true),
      variationalEmsalFdv: v ? { oiyeGore: r2(v.byOi, 0), hacmeGore: r2(v.byVol, 0), orta: r2(v.mid, 0), alt: r2(v.lo, 0), ust: r2(v.hi, 0) } : null,
      cex: M.markets?.cex, derivTop10: (M.markets?.derivTop || []).slice(0, 10) };
  },
  get_airdrops() {
    return { airdroplar: S.airdrops.map(a => ({ ad: a.name, durum: a.status, puan: a.points, toplamPuan: PA.totPts ? PA.totPts(a) : a.totalPoints, haftalikPuan: a.weekly,
      havuzYuzde: a.allocPct, tgeTarihi: a.tgeDate, fdvSenaryolariMn: a.fdvs, not: a.note })),
      metricProtokol: M.markets?.metric?.protocol, metricGenel: M.markets?.metric?.leaderboard?.scopes?.["0"]?.all,
      metricCuzdanlar: (M.metric || []).filter(x => x && !x.none).map(x => ({ adres: x.address.slice(0, 6) + "…" + x.address.slice(-4), tum: x.scopes["0"]?.all, son7g: x.scopes["0"]?.d7, lp: x.scopes["0"]?.lp })),
      claudeGuncellemeleri: M.intel?.airdrops };
  },
  get_stocks() {
    const st = M.markets?.stocks || {}; const pick = l => (l || []).map(({ spark, ...x }) => x);
    return { guncelleme: M.markets?.updated, abd: pick(st.us), bist: pick(st.bist), kripto: pick(st.crypto), korelasyon180g: M.markets?.correlations?.windows?.["180"], korelasyon90g: M.markets?.correlations?.windows?.["90"] };
  },
  get_intel() { const I = M.intel || {}; return { guncelleme: I.updated, ozet: I.summary, gorus: I.stance, ongoruler: I.forecasts, analistler: (I.analysts || []).filter(a => PA.myAnalystIds().has(a.id)), isabetKarnesi: (I.trackRecord || []).filter(t => PA.myAnalystIds().has(t.analyst)), haberler: I.news, olaylar: I.events }; },
  get_analysts() { return S.analysts.map(a => ({ ad: a.name, x: a.handle ? "@" + a.handle : null, tur: a.type, agirlik: a.weight, kullaniciGorusu: a.stance, not: a.note, odak: a.focus })); },
};

/* ---------------- Claude istemcisi ---------------- */
let sdk = null, client = null, clientKey = null;
const getKey = () => { try { return localStorage.getItem(KEY_STORE) || ""; } catch { return ""; } };
async function getClient() {
  const key = getKey(); if (!key) throw new Error("API anahtarı girilmedi.");
  if (!sdk) sdk = (await import(SDK_URL)).default;
  if (!client || clientKey !== key) { client = new sdk({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 2 }); clientKey = key; }
  return client;
}
const model = () => S.settings.agentModel || "claude-opus-5-5";
const effort = () => S.settings.agentEffort || "medium";

/* Tek bir ajanı araç döngüsüyle çalıştırır. messages dizisine yalnızca ekleme yapar (geçmiş düzenlenmez). */
async function runAgent(agentId, messages, ui, depth = 0) {
  const ag = AGENTS[agentId]; const cl = await getClient(); const md = MODELS[model()] || MODELS["claude-opus-5-5"];
  const tools = [...toolList(ag.tools.filter(t => depth === 0 || t !== "ask_agent")),
    ...(ag.web ? [{ type: "web_search_20260209", name: "web_search", max_uses: 5, user_location: { type: "approximate", country: "TR", timezone: "Europe/Istanbul" } }] : [])];
  const system = [{ type: "text", text: BASE + "\n\n" + ag.prompt + `\n\nBugünün tarihi: ${new Date().toISOString().slice(0, 10)}.`, cache_control: { type: "ephemeral" } }];
  let retries = 0;
  for (let turn = 0; turn < 14; turn++) {
    if (ui.signal?.aborted) throw new DOMException("İptal edildi", "AbortError");
    const params = { model: model(), max_tokens: 64000, system, tools, messages, output_config: { effort: effort() } };
    if (md.fallback) Object.assign(params, { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
    if (turn > 0) ui.onText?.("\n\n");
    const stream = cl.beta.messages.stream(params, { signal: ui.signal });
    stream.on("text", d => ui.onText?.(d));
    stream.on("contentBlock", b => { if (b.type === "server_tool_use") ui.onStatus?.(`web'de arıyor: ${b.input?.query || ""}`); });
    let msg;
    try { msg = await stream.finalMessage(); retries = 0; }
    catch (err) { if (err instanceof sdk.APIError || err?.name === "AbortError" || retries++ >= 2) throw err; ui.onStatus?.("bağlantı koptu, yeniden deneniyor…"); continue; }
    PA.addUsage(msg.usage, md);
    messages.push({ role: "assistant", content: msg.content });
    if (msg.stop_reason === "refusal") { ui.onText?.("\n\n_(Bu istek model tarafından yanıtlanmadı.)_"); return msg; }
    if (msg.stop_reason === "pause_turn") continue;
    const uses = msg.content.filter(b => b.type === "tool_use");
    if (msg.stop_reason === "end_turn" || !uses.length) return msg;
    if (msg.stop_reason === "max_tokens") throw new Error("Yanıt uzunluk sınırına takıldı; soruyu daralt.");
    const results = await Promise.all(uses.map(async u => {
      if (!validInput(u.name, u.input)) return { type: "tool_result", tool_use_id: u.id, is_error: true, content: JSON.stringify({ INVALID_JSON: JSON.stringify(u.input) }) };
      try {
        if (u.name === "ask_agent") {
          const sub = AGENTS[u.input.agent]; ui.onSub?.(u.input.agent, "start", u.input.question);
          let text = ""; const subMsgs = [{ role: "user", content: u.input.question }];
          await runAgent(u.input.agent, subMsgs, { signal: ui.signal, onText: d => { text += d; ui.onSub?.(u.input.agent, "text", d); }, onStatus: s => ui.onSub?.(u.input.agent, "status", s) }, depth + 1);
          ui.onSub?.(u.input.agent, "done", text);
          return { type: "tool_result", tool_use_id: u.id, content: `${sub.name} yanıtı:\n${text}` };
        }
        ui.onStatus?.(`veri okunuyor: ${u.name}`);
        return { type: "tool_result", tool_use_id: u.id, content: JSON.stringify(H[u.name](u.input)) };
      } catch (e) { if (e?.name === "AbortError") throw e; return { type: "tool_result", tool_use_id: u.id, is_error: true, content: String(e.message || e) }; }
    }));
    messages.push({ role: "user", content: results });
  }
  throw new Error("Ajan çok fazla adım attı; soruyu daralt.");
}

/* Tek seferlik yapılandırılmış karar (araçsız): yanıt verilen JSON şemasına uyar. Otomatik bot (claudebot.js) kullanır. */
PA.claudeReady = () => !!getKey();
PA.claudeJSON = async ({ system, user, schema, effort: ef, signal, model: mo }) => {
  const M = MODELS[mo] ? mo : model(); const cl = await getClient(); const md = MODELS[M] || MODELS["claude-opus-5-5"];
  const params = { model: M, max_tokens: 32000, system, messages: [{ role: "user", content: user }],
    output_config: { effort: ef || effort(), format: { type: "json_schema", schema } } };
  if (md.fallback) Object.assign(params, { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
  const msg = await cl.beta.messages.stream(params, { signal }).finalMessage();
  PA.addUsage(msg.usage, md);
  if (msg.stop_reason === "refusal") throw new Error("Model bu isteği yanıtlamadı (refusal).");
  if (msg.stop_reason === "max_tokens") throw new Error("Yanıt uzunluk sınırına takıldı.");
  const txt = msg.content.filter(b => b.type === "text").map(b => b.text).join("");
  return { data: JSON.parse(txt), usage: msg.usage, model: msg.model };
};

/* Genel araç döngüsü (Cyra kullanır): tools = [{name, description, input_schema}], run(name, input) → sonuç; std = hazır veri araçları (get_portfolio…) */
PA.claudeTools = async ({ system, messages, tools = [], run, std = [], web, effort: ef, signal, onStatus, onText, maxTurns = 8, model: mo }) => {
  const M = MODELS[mo] ? mo : model(); const cl = await getClient(); const md = MODELS[M] || MODELS["claude-opus-5-5"];
  const all = [...tools, ...toolList(std.filter(n => TOOL_DEFS[n] && n !== "ask_agent")), ...(web ? [{ type: "web_search_20260209", name: "web_search", max_uses: 3, user_location: { type: "approximate", country: "TR", timezone: "Europe/Istanbul" } }] : [])];
  const sys = Array.isArray(system) ? system : [{ type: "text", text: system, cache_control: { type: "ephemeral" } }];
  /* metin içerikleri blok dizisine çevrilir (önbellek öneki her turda aynı kalsın); her istekte son mesajın son bloğuna önbellek işareti konur:
     araç döngüsünün sonraki turları önceki konuşmayı önbellekten (1/10 fiyatına) okur */
  const msgs = messages.map(m => typeof m.content === "string" ? { role: m.role, content: [{ type: "text", text: m.content }] } : m); let retries = 0;
  const withCache = () => msgs.map((m, i) => { if (i !== msgs.length - 1 || m.role !== "user" || !Array.isArray(m.content) || !m.content.length) return m; const c = m.content.slice(); c[c.length - 1] = { ...c[c.length - 1], cache_control: { type: "ephemeral" } }; return { ...m, content: c }; });
  for (let turn = 0; turn < maxTurns; turn++) {
    const params = { model: M, max_tokens: 16000, system: sys, tools: all, messages: withCache(), output_config: { effort: ef || "low" } };
    if (md.fallback) Object.assign(params, { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
    let msg; try { const sm = cl.beta.messages.stream(params, { signal }); if (onText) sm.on("text", d => onText(d, turn)); msg = await sm.finalMessage(); retries = 0; }
    catch (err) { if (err instanceof sdk.APIError || err?.name === "AbortError" || retries++ >= 2) throw err; onStatus?.("bağlantı koptu, yeniden deniyorum…"); continue; }
    PA.addUsage(msg.usage, md); msgs.push({ role: "assistant", content: msg.content });
    const text = () => msgs.filter(m => m.role === "assistant").flatMap(m => m.content).filter(b => b.type === "text").map(b => b.text).join("\n").trim();
    if (msg.stop_reason === "refusal") return { text: text() || "Bu isteği yanıtlayamıyorum." };
    if (msg.stop_reason === "pause_turn") continue;
    const uses = msg.content.filter(b => b.type === "tool_use");
    if (msg.stop_reason === "end_turn" || !uses.length) return { text: msg.content.filter(b => b.type === "text").map(b => b.text).join("").trim() || text() };
    const results = [];
    for (const u of uses) { try { onStatus?.(u.name);
        const r = TOOL_DEFS[u.name] && std.includes(u.name) ? (validInput(u.name, u.input) ? H[u.name](u.input) : { hata: "geçersiz girdi" }) : await run(u.name, u.input || {});
        results.push({ type: "tool_result", tool_use_id: u.id, content: (typeof r === "string" ? r : JSON.stringify(r)).slice(0, 14000) });
      } catch (e) { if (e?.name === "AbortError") throw e; results.push({ type: "tool_result", tool_use_id: u.id, is_error: true, content: String(e.message || e) }); } }
    msgs.push({ role: "user", content: results });
  }
  throw new Error("Çok fazla adım attım; soruyu biraz daralt.");
};

/* ---------------- Kullanım / maliyet ---------------- */
PA.usage = (() => { try { return JSON.parse(localStorage.getItem("portfoy-asistani-usage")) || { usd: 0, calls: 0, month: "" }; } catch { return { usd: 0, calls: 0, month: "" }; } })();
PA.addUsage = (u, md) => {
  if (!u) return; const m = new Date().toISOString().slice(0, 7); if (PA.usage.month !== m) PA.usage = { usd: 0, calls: 0, month: m };
  const h1 = u.cache_creation?.ephemeral_1h_input_tokens || 0;   /* 1 saatlik önbellek yazımı taban fiyatın 2 katı */
  const usd = ((u.input_tokens || 0) * md.inp + Math.max(0, (u.cache_creation_input_tokens || 0) - h1) * md.cw + h1 * md.inp * 2 + (u.cache_read_input_tokens || 0) * md.cr + (u.output_tokens || 0) * md.out) / 1e6
    + (u.server_tool_use?.web_search_requests || 0) * 0.01;
  PA.usage.usd += usd; PA.usage.calls++; PA.runCost = (PA.runCost || 0) + usd;
  /* v483: son çalıştırmanın token dökümü (maliyetin nereden geldiğini göstermek için; yalnızca bellekte) */
  { const R = PA.runTok = PA.runTok || {}; R.n = (R.n || 0) + 1; R.inp = (R.inp || 0) + (u.input_tokens || 0); R.cw = (R.cw || 0) + (u.cache_creation_input_tokens || 0); R.cr = (R.cr || 0) + (u.cache_read_input_tokens || 0); R.out = (R.out || 0) + (u.output_tokens || 0); R.ws = (R.ws || 0) + (u.server_tool_use?.web_search_requests || 0);
    R.usdOut = (R.usdOut || 0) + (u.output_tokens || 0) * md.out / 1e6; R.usdCw = (R.usdCw || 0) + (Math.max(0, (u.cache_creation_input_tokens || 0) - h1) * md.cw + h1 * md.inp * 2) / 1e6; }
  try { localStorage.setItem("portfoy-asistani-usage", JSON.stringify(PA.usage)); } catch { }
};

/* ---------------- Basit markdown ---------------- */
const md = t => {
  const lines = esc(t).split("\n"); let out = "", list = null, table = [];
  const inline = s => s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<i>$2</i>").replace(/_\((.+?)\)_/g, "<i>($1)</i>")
    .replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const flushT = () => { if (!table.length) return; const rows = table.filter(r => !/^\|?\s*:?-{2,}/.test(r)).map(r => r.replace(/^\||\|$/g, "").split("|").map(c => inline(c.trim())));
    out += `<div class="scroll"><table>${rows.map((r, i) => `<tr>${r.map(c => i ? `<td>${c}</td>` : `<th>${c}</th>`).join("")}</tr>`).join("")}</table></div>`; table = []; };
  const flushL = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const l of lines) {
    if (/^\s*\|.*\|\s*$/.test(l)) { flushL(); table.push(l.trim()); continue; } else flushT();
    let m;
    if ((m = l.match(/^#{1,4}\s+(.*)/))) { flushL(); out += `<h3>${inline(m[1])}</h3>`; }
    else if ((m = l.match(/^\s*[-•*]\s+(.*)/))) { if (list !== "ul") { flushL(); out += "<ul>"; list = "ul"; } out += `<li>${inline(m[1])}</li>`; }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== "ol") { flushL(); out += "<ol>"; list = "ol"; } out += `<li>${inline(m[1])}</li>`; }
    else if (!l.trim()) { flushL(); }
    else { flushL(); out += `<p>${inline(l)}</p>`; }
  }
  flushL(); flushT(); return out;
};
PA.md = md;

/* ---------------- Sohbetler ---------------- */
let chats = (() => { try { return JSON.parse(localStorage.getItem(CHAT_STORE)) || {}; } catch { return {}; } })();
const saveChats = () => { try { localStorage.setItem(CHAT_STORE, JSON.stringify(chats)); } catch { PA.toast("Sohbet geçmişi çok büyüdü; 'Yeni sohbet' ile temizle."); } };
let current = "koordinator", busy = null;
const chat = id => (chats[id] = chats[id] || { api: [], view: [] });

function renderAgents() {
  const key = getKey();
  $("#agKeyState").innerHTML = key ? `<span class="pill good">Anahtar kayıtlı</span> <span class="sub mono">…${esc(key.slice(-4))}</span>` : '<span class="pill warn">Anahtar yok</span>';
  $("#agModel").value = model(); $("#agEffort").value = effort();
  $("#agUsage").textContent = `Bu ay: ≈ $${(PA.usage.usd || 0).toFixed(2)} · ${PA.usage.calls || 0} çağrı`;
  $("#agList").innerHTML = Object.entries(AGENTS).map(([id, a]) => `<button class="agbtn ${id === current ? "on" : ""}" data-ag="${id}"><span class="agi">${a.icon}</span><span><b>${esc(a.name)}</b><span class="sub">${esc(a.desc)}</span></span>${a.web ? '<span class="chip">web</span>' : ""}</button>`).join("");
  const c = chat(current); const a = AGENTS[current];
  $("#agTitle").textContent = a.name; $("#agDesc").textContent = a.desc;
  $("#agThread").innerHTML = c.view.length ? c.view.map(v => v.role === "user" ? `<div class="msg user">${esc(v.text)}</div>`
    : `<div class="msg bot">${(v.subs || []).map(s => `<details class="sub-ag"><summary>${esc(AGENTS[s.agent]?.icon || "")} ${esc(AGENTS[s.agent]?.name || s.agent)}: <span class="sub">${esc(s.q.slice(0, 90))}</span></summary>${md(s.text || "")}</details>`).join("")}${md(v.text || "")}${v.cost ? `<div class="sub mt">≈ $${v.cost.toFixed(3)}</div>` : ""}</div>`).join("")
    : `<div class="sub">${esc(a.name)} ile konuşmaya başla. Örnek sorular:</div><div class="row mt">${(EXAMPLES[current] || []).map(q => `<button class="btn sm" data-ex="${esc(q)}">${esc(q)}</button>`).join("")}</div>`;
  $("#agSend").hidden = !!busy; $("#agStop").hidden = !busy; $("#agInput").disabled = !!busy;
  const th = $("#agThread"); th.scrollTop = th.scrollHeight;
  renderReports();
}
const EXAMPLES = {
  koordinator: ["Portföyümü bugünkü verilere göre değerlendir, 3 ve 6 aylık plan çıkar", "Variational airdropım için TGE stratejisi ve sonrası için ne yapmalıyım?", "Mart 2027 vadesi için mantıklı bir BTC opsiyon stratejisi öner"],
  makro: ["Fed'in Aralık kararı kripto ve BIST'i nasıl etkiler?", "Küresel likidite şu an BTC için ne söylüyor?"],
  dongu_opsiyon: ["BTC döngü dibi geçti mi? Verilerle değerlendir", "Mart 2027'de BTC 80 bin üstünde olma olasılığı ve bunu oynamanın en ucuz yolu?"],
  airdrop_perp: ["Variational için gerçekçi FDV ve benim payım ne olur?", "Metric'te puan kasma verimimi nasıl artırırım?"],
  hisse: ["BIST'te kur etkisini de hesaba katarak bugünkü görünüm", "Kripto ile en düşük korelasyonlu hisse/endeks hangileri?"],
  risk: ["Portföyümdeki en büyük riskler neler?", "Açık opsiyon ve perp pozisyonlarımın en kötü senaryosu"],
  haber: ["Son 72 saatin önemli kripto ve makro haberleri", "Takip ettiğim analistler son günlerde ne paylaştı?"],
};
function renderReports() {
  const R = M.intel?.agentReports || [];
  $("#agReports").innerHTML = R.length ? R.map(r => `<details class="card"><summary><b>${esc(AGENTS[r.agent]?.icon || "•")} ${esc(r.title || AGENTS[r.agent]?.name || r.agent)}</b> <span class="sub">${PA.fmtDate(r.date || M.intel.updated)}</span></summary>
    <div class="mt">${md(r.summary || "")}${(r.bullets || []).length ? "<ul>" + r.bullets.map(b => `<li>${esc(b)}</li>`).join("") + "</ul>" : ""}
    ${(r.sources || []).length ? `<div class="sub">${r.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || "kaynak")}</a>`).join(" · ")}</div>` : ""}</div></details>`).join("")
    : '<div class="sub">Günlük ajan raporları her sabahki Claude görevinden sonra burada görünür.</div>';
}

async function send(text) {
  if (busy || !text.trim()) return;
  if (!getKey()) { PA.toast("Önce API anahtarını gir."); $("#agKey").focus(); return; }
  const c = chat(current); const id = current;
  c.api.push({ role: "user", content: text }); c.view.push({ role: "user", text });
  const v = { role: "bot", text: "", subs: [] }; c.view.push(v);
  busy = new AbortController(); PA.runCost = 0; $("#agInput").value = ""; renderAgents();
  const live = () => { const el = $("#agThread").lastElementChild; if (!el || !busy) return;
    el.innerHTML = `${v.subs.map(s => `<details class="sub-ag" ${s.done ? "" : "open"}><summary>${esc(AGENTS[s.agent].icon)} ${esc(AGENTS[s.agent].name)} ${s.done ? "" : '<span class="pill warn">çalışıyor</span>'}: <span class="sub">${esc(s.q.slice(0, 90))}</span></summary>${s.status && !s.done ? `<div class="sub">${esc(s.status)}</div>` : ""}${md(s.text || "")}</details>`).join("")}${md(v.text || "")}${v.status ? `<div class="sub">${esc(v.status)}</div>` : '<span class="cursor"></span>'}`;
    const th = $("#agThread"); th.scrollTop = th.scrollHeight; };
  let raf = 0; const tick = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; live(); }); };
  try {
    await runAgent(id, c.api, { signal: busy.signal,
      onText: d => { v.text += d; v.status = ""; tick(); },
      onStatus: s => { v.status = s; tick(); },
      onSub: (agent, ev, data) => { let s = v.subs.findLast?.(x => x.agent === agent && !x.done) || [...v.subs].reverse().find(x => x.agent === agent && !x.done);
        if (ev === "start") v.subs.push({ agent, q: data, text: "" });
        else if (s && ev === "text") s.text += data; else if (s && ev === "status") s.status = data; else if (s && ev === "done") s.done = true; tick(); } });
  } catch (e) {
    const m = e?.name === "AbortError" ? "Durduruldu." : e?.status === 401 ? "API anahtarı geçersiz." : e?.status === 429 ? "Hız sınırına takıldı; biraz sonra tekrar dene." : e?.status === 529 ? "Claude şu an yoğun; biraz sonra tekrar dene." : "Hata: " + (e?.message || e);
    v.text += (v.text ? "\n\n" : "") + "_(" + m + ")_";
    // Yarıda kalan tur geçmişi bozmasın: bekleyen araç çağrılarına hata sonucu ekle, sonra kısa bir asistan notuyla turu kapat (yalnızca ekleme yapılır)
    const last = c.api.at(-1);
    if (last?.role === "assistant" && Array.isArray(last.content)) {
      const pending = last.content.filter(b => b.type === "tool_use");
      if (pending.length) c.api.push({ role: "user", content: pending.map(b => ({ type: "tool_result", tool_use_id: b.id, is_error: true, content: "İşlem yarıda kesildi." })) });
    }
    if (c.api.at(-1)?.role === "user") c.api.push({ role: "assistant", content: [{ type: "text", text: "(Yanıt yarıda kesildi: " + m + ")" }] });
  } finally {
    v.cost = PA.runCost; busy = null; saveChats(); renderAgents();
  }
}

/* ---------------- Olaylar ---------------- */
PA.views.ajan = renderAgents;
PA.askAgent = (id, q) => { if (!busy && AGENTS[id]) current = id; location.hash = "#ajan"; setTimeout(() => { renderAgents(); const i = $("#agInput"); if (i && q) { i.value = q; i.focus(); } }, 50); };
$("#agList").addEventListener("click", e => { const b = e.target.closest("[data-ag]"); if (b && !busy) { current = b.dataset.ag; renderAgents(); } });
$("#agThread").addEventListener("click", e => { const b = e.target.closest("[data-ex]"); if (b) send(b.dataset.ex); });
$("#agSend").onclick = () => send($("#agInput").value);
$("#agInput").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send($("#agInput").value); } });
$("#agStop").onclick = () => busy?.abort();
$("#agNew").onclick = () => { if (busy) return; chats[current] = { api: [], view: [] }; saveChats(); renderAgents(); };
$("#agKeySave").onclick = () => { const k = $("#agKey").value.trim(); if (!/^sk-ant-/.test(k)) return PA.toast("Anahtar 'sk-ant-' ile başlamalı."); try { localStorage.setItem(KEY_STORE, k); } catch { } $("#agKey").value = ""; client = null; PA.toast("Anahtar bu cihaza kaydedildi"); renderAgents(); };
$("#agKeyDel").onclick = () => { try { localStorage.removeItem(KEY_STORE); } catch { } client = null; renderAgents(); PA.toast("Anahtar silindi"); };
$("#agModel").onchange = e => { S.settings.agentModel = e.target.value; PA.save(); };
$("#agEffort").onchange = e => { S.settings.agentEffort = e.target.value; PA.save(); };
})();
