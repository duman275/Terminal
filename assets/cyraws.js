/* Cyra & Vega ortak çalışma alanı · "ortak bilinç" (v422, yalnızca sahibin cihazında; PA.cyraWS).
   Sorun: zincir üstü, fısıltı, sekme nöbeti, Vega görevleri, haberler ve Cyra'nın görüşleri ayrı ayrı çalışıyordu;
   aynı olay birkaç kez bildiriliyor, iki karakter birbirinin gördüğünü bilmiyor, bir sinyalin başka bir kaynakla
   teyit edilip edilmediği söylenmiyordu.
   Çözüm (küresel çalışma alanı fikri): her modülün sinyali tek panoya yazılır; konu (coin ya da terim) başına
   toplanır, önem = şiddet × tazelik × kaynak çeşitliliği × sana yakınlık (pozisyon, izleme listesi, takip edilen proje).
   - Dikkat odağı: en önemli 5 konu ("şu an neye odaklısın"); Claude'un istemine de girer (iki karakter aynı tabloyla konuşur).
   - Teyit: ≥ 2 farklı kaynak türü aynı yönü gösterirse "teyitli" → Cyra + Vega tek birleşik mesaj ve tek bildirim
     (konu başına 12 sa'te bir, günde ≤ 4). Ters yönlerse "çelişkili" (ikisi de ayrı söylenir, karar verilmez).
   - Bildirim sadeleştirme: aynı konuda 45 dk içinde gelen ikinci, üçüncü bildirim telefona gitmez (uygulama içinde kalır);
     acil türler (stop, likidasyon, bot, fiyat alarmı) hiç kısılmaz.
   - İç ses: akşam bir kez Cyra ve Vega günün odağını kendi günlüklerine yazar (Claude gerekmez).
   Komutlar: "neye odaklısın", "dikkatin nerede", "ortak pano", "teyitli sinyaller", "çelişkili sinyaller", "aklından ne geçiyor".
   Claude aracı workspace. Kişisel veri dışarı gitmez; pano yalnızca cihazda (st.ws). */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K || !PA.isOwner?.()) return;
const esc = PA.esc, st = K.st, G = PA.cyraVega;
const WS = st.ws = st.ws && typeof st.ws === "object" ? st.ws : {}; WS.al = WS.al || {}; WS.nt = WS.nt || {}; WS.day = WS.day || {}; if (WS.on == null) WS.on = true;
const num = (x, d = 1) => PA.num ? PA.num(x, d) : (+x).toFixed(d);
const COINS = ["BTC", "ETH", "SOL", "HYPE", "XRP", "DOGE", "BNB", "LINK", "AVAX", "SUI", "ENA", "ZEC", "PUMP", "LIT", "VAR", "NEAR", "TON", "ADA", "AAVE", "PENDLE", "TAO", "SPX"];
const NAMES = { bitcoin: "BTC", ethereum: "ETH", solana: "SOL", hyperliquid: "HYPE", ripple: "XRP", dogecoin: "DOGE", chainlink: "LINK" };
const coinsIn = t => { const s = String(t || ""), out = new Set(); for (const c of COINS) if (new RegExp(`(^|[^A-Za-z])\\$?${c}([^A-Za-z]|$)`).test(s)) out.add(c);
  for (const [n, c] of Object.entries(NAMES)) if (new RegExp(`\\b${n}\\b`, "i").test(s)) out.add(c); return [...out]; };
const SRC = { zincir: "zincir üstü", fisilti: "fısıltı radarı", sekme: "sekme nöbeti", vega: "Vega görevleri", haber: "önemli haber", cyra: "Cyra'nın görüşü", vegaG: "Vega'nın görüşü", fiyat: "fiyat hareketi", poz: "pozisyonun" };

/* ---- panoya yazılan sinyaller: {topic, src, dir, sev 1–3, txt, t} ---- */
let BOARD = [];
async function gather() { const now = Date.now(), B = [];
  const put = (topic, src, dir, sev, txt, t) => { if (topic) B.push({ topic, src, dir: Math.sign(dir || 0), sev, txt: String(txt || "").replace(/<[^>]+>/g, "").slice(0, 160), t: t || now }); };
  /* zincir üstü (güçlü sinyaller) */
  try { if (PA.cyraOnchain) for (const c of ["BTC", "ETH", "SOL", "HYPE"]) { const R = await PA.cyraOnchain.signals(c); for (const x of R.S) if (x.w >= 2 && x.dir) put(c, "zincir", x.dir, x.w, x.t); } } catch { }
  /* fısıltılar */
  try { const d = await PA.cyraWhisper?.load?.(); for (const x of (d?.list || []).slice(0, 12)) if (x.dg >= 2) { const cs = coinsIn(x.k.toUpperCase()); put(cs[0] || "“" + x.k + "”", "fisilti", 0, x.dg, `“${x.k}” ${x.st} (doğrulama ${x.dg}, ${x.c2} bahis)`, x.first * 1000); } } catch { }
  /* sekme nöbeti (son 6 sa) */
  try { for (const e of (st.tabw?.ev || [])) { if (now - e.t > 6 * 36e5) break; const cs = coinsIn(e.lab + " " + e.txt); const dir = /(azal|düş|gerile|olumsuz|baskı|korku arttı|çıkış)/i.test(e.txt) ? -1 : /(art|yüksel|toparl|olumlu|birik)/i.test(e.txt) ? 1 : 0; put(cs[0] || "PİYASA", "sekme", dir, 1, `${e.lab}: ${e.txt}`, e.t); } } catch { }
  /* Vega'nın yakaladıkları (son 6 sa) */
  try { for (const l of (G?.V?.log || [])) { if (now - l.t > 6 * 36e5) break; const cs = coinsIn(l.m); const dir = /(üstüne|yüksel|arttı|kırdı yukarı|\+%)/i.test(l.m) ? 1 : /(altına|düştü|düşüş|−%|-%)/i.test(l.m) ? -1 : 0; put(cs[0] || (l.k === "pj" ? "PROJE" : "PİYASA"), "vega", dir, l.k === "poz" ? 3 : 2, l.m, l.t); } } catch { }
  /* önemli haberler (son 6 sa) */
  try { for (const n of (PA.sdTop?.() || []).slice(0, 10)) { if ((n.imp || 0) < 7 || now / 1000 - n.t > 6 * 3600) continue; const cs = coinsIn(n.title); const tone = PA.newsTone ? PA.newsTone(n.title, "") : null; const dir = tone?.s > 0 ? 1 : tone?.s < 0 ? -1 : 0; put(cs[0] || "PİYASA", "haber", dir, n.imp >= 8 ? 2 : 1, n.title, n.t * 1000); } } catch { }
  /* Cyra ve Vega'nın kendi görüşleri */
  try { const F = PA.cyraFikir?.F; for (const o of Object.values(F?.cur || {})) { if (!o || Math.abs(o.s || 0) < 0.5) continue; const who = o.w === "c" ? "cyra" : "vegaG"; put(o.coin, who, o.s, Math.abs(o.s) >= 1.2 ? 2 : 1, `${who === "cyra" ? "Cyra" : "Vega"}: ${PA.cyraFikir.LAB ? PA.cyraFikir.LAB(o.s) : ""}`, o.t); } } catch { }
  /* pozisyonların (önemi yükseltir, sinyal saymaz) */
  BOARD = B.filter(x => now - x.t < 24 * 36e5); return BOARD; }
function mine() { const S = new Set(); try { for (const p of PA.hlAcct?.st?.positions || []) S.add(String(p.coin || p.c || "").toUpperCase()); } catch { }
  try { for (const w of PA.S?.watch?.crypto || PA.S?.watch || []) S.add(String(w.s || w).toUpperCase()); } catch { } return S; }
function focus() { const now = Date.now(), my = mine(), T = {};
  for (const x of BOARD) { const o = T[x.topic] = T[x.topic] || { topic: x.topic, items: [], src: new Set(), up: 0, dn: 0, sal: 0 };
    o.items.push(x); o.src.add(x.src); if (x.dir > 0) o.up += x.sev; if (x.dir < 0) o.dn += x.sev; o.sal += x.sev * Math.exp(-(now - x.t) / (8 * 36e5)); }
  const L = Object.values(T).map(o => { const kinds = o.src.size, sig = new Set(o.items.filter(i => i.dir).map(i => i.src)).size;
    o.sal = o.sal * (1 + 0.5 * (kinds - 1)) * (my.has(o.topic) ? 1.6 : 1) * (o.topic === "PİYASA" ? 0.7 : o.topic === "PROJE" ? 0.5 : 1);
    o.state = sig >= 2 && o.up && !o.dn ? "teyitli-yukari" : sig >= 2 && o.dn && !o.up ? "teyitli-asagi" : o.up && o.dn && sig >= 2 ? "celiskili" : kinds >= 2 ? "cok-kaynak" : "tek-kaynak";
    o.mine = my.has(o.topic); o.src = [...o.src]; return o; });
  return L.sort((a, b) => b.sal - a.sal); }
const STATE = { "teyitli-yukari": "✅ teyitli · yukarı", "teyitli-asagi": "✅ teyitli · aşağı", celiskili: "⚖️ çelişkili", "cok-kaynak": "🔎 birden çok kaynak", "tek-kaynak": "· tek kaynak" };
function topicHtml(o, full) { const it = o.items.slice().sort((a, b) => b.sev - a.sev || b.t - a.t).slice(0, full ? 5 : 2);
  return `<div style="margin:5px 0"><b>${esc(o.topic)}</b>${o.mine ? " <span class=\"pill\">senin</span>" : ""} <span class="sub">${STATE[o.state]} · ${o.src.map(s => SRC[s] || s).join(", ")}</span>${it.map(i => `<div class="sub">${i.dir > 0 ? "▲" : i.dir < 0 ? "▼" : "•"} ${esc(i.txt)}</div>`).join("")}</div>`; }
function voiceOf(L) { const t = L.filter(o => o.state.startsWith("teyitli")), c = L.filter(o => o.state === "celiskili"), f = L[0];
  let cy = f ? `Şu an dikkatimin büyük kısmı ${esc(f.topic)} üzerinde${f.mine ? " (pozisyonun/izlediğin için)" : ""}. ` : "Şu an öne çıkan bir şey yok; sakin bir an. ";
  if (t.length) cy += `${t.map(o => esc(o.topic) + (o.state.endsWith("yukari") ? " yukarı" : " aşağı")).join(", ")} yönünde farklı kaynaklar aynı şeyi söylüyor; buna daha çok güvenirim. `;
  if (c.length) cy += `${c.map(o => esc(o.topic)).join(", ")} tarafında kaynaklar çelişiyor; acele karar vermem, netleşmesini beklerim.`;
  const v = L.find(o => o.src.includes("vega") || o.src.includes("fisilti") || o.src.includes("zincir"));
  const vg = v ? `Hu-hu, ben en çok ${esc(v.topic)} tarafını kolluyorum; ${v.src.includes("fisilti") ? "toplulukta yeni konuşuluyor" : v.src.includes("zincir") ? "zincirde hareket var" : "görevlerimden biri tetiklendi"}. Değişirse ilk Cyra'ya söylerim.` : "Hu-hu, nöbetteyim; şu an kayda değer bir şey yakalamadım.";
  return { cy, vg }; }
async function boardHtml(kind) { await gather(); let L = focus();
  if (kind === "teyit") L = L.filter(o => o.state.startsWith("teyitli")); else if (kind === "celiski") L = L.filter(o => o.state === "celiskili");
  const top = L.slice(0, kind ? 8 : 5), { cy, vg } = voiceOf(focus());
  return `<b>🧠 Ortak pano · ${kind === "teyit" ? "teyitli sinyaller" : kind === "celiski" ? "çelişkili sinyaller" : "dikkat odağımız"}</b><div class="sub">Zincir üstü, fısıltı radarı, sekme nöbeti, Vega'nın görevleri, önemli haberler ve ikimizin görüşü tek yerde; son 24 saat, tazesi ve sana yakın olanı önde.</div>
${top.length ? top.map(o => topicHtml(o, !!kind)).join("") : `<div class="sub" style="margin-top:4px">${kind === "teyit" ? "Şu an iki ayrı kaynağın aynı yönde teyit ettiği bir sinyal yok." : kind === "celiski" ? "Şu an çelişen sinyal yok." : "Panoda öne çıkan bir şey yok."}</div>`}
<div style="margin-top:6px"><b>Cyra:</b> ${cy}</div>${G?.VA ? `<div style="margin-top:4px">${G.VA(vg, "ortak pano")}</div>` : `<div style="margin-top:4px"><b>Vega:</b> ${vg}</div>`}
<div class="sub" style="margin-top:4px">${K.act("Teyitli sinyaller", "cq:teyitli sinyaller")} ${K.act("Çelişkili", "cq:çelişkili sinyaller")} ${K.act("Zincir üstü", "cq:zincir üstü analiz")} ${K.act("Fısıltılar", "cq:fısıltılar")}</div>`; }
function cardHtml() { const L = focus().slice(0, 3); if (!L.length) return "";
  return `<div class="cytsug"><span>🧠</span><div style="flex:1;min-width:0"><b>Dikkat odağımız</b>${L.map(o => `<div class="sub">${esc(o.topic)} · ${STATE[o.state]}${o.mine ? " · senin" : ""}</div>`).join("")}</div><button class="btn sm" data-cytq="ortak pano">Pano</button></div>`; }

/* ---- teyitli konu → tek birleşik mesaj ---- */
async function tick() { if (!WS.on || (document.hidden && st.bg === false)) return; await gather(); const L = focus(), now = Date.now(), day = new Date().toISOString().slice(0, 10);
  if (!WS.init) { for (const o of L) if (o.state.startsWith("teyitli")) WS.al[o.topic + ":" + o.state] = now; WS.init = 1; K.save(); return; }
  for (const o of L) { if (!o.state.startsWith("teyitli") || o.topic === "PİYASA") continue; const key = o.topic + ":" + o.state; if (now - (WS.al[key] || 0) < 12 * 36e5 || (WS.day[day] || 0) >= 4) continue;
    WS.al[key] = now; WS.day[day] = (WS.day[day] || 0) + 1; const up = o.state.endsWith("yukari");
    const msg = `🧠 <b>Teyitli sinyal · ${esc(o.topic)} ${up ? "yukarı" : "aşağı"}</b>${o.mine ? " <span class=\"pill\">senin</span>" : ""}<div class="sub">${o.src.length} ayrı kaynak aynı yönü gösteriyor: ${o.src.map(s => SRC[s] || s).join(", ")}.</div>${o.items.filter(i => i.dir).slice(0, 4).map(i => `<div class="sub">${i.dir > 0 ? "▲" : "▼"} ${esc(i.txt)}</div>`).join("")}
<div style="margin-top:4px"><b>Cyra:</b> Tek bir kaynağa değil, birbirinden bağımsız ${o.src.length} kaynağa dayanıyor; bu yüzden ciddiye alıyorum. Yine de al/sat önerisi değil${o.mine ? ", pozisyonunun stopunu bir gözden geçir" : ""}.</div>
${G?.VA ? `<div style="margin-top:3px">${G.VA(`Hu-hu, ${esc(o.topic)} tarafını sıkı izlemeye devam ediyorum; yön değişirse hemen söylerim.`, "teyit")}</div>` : ""}<div class="sub">${K.act("Ortak pano", "cq:ortak pano")}</div>`;
    K.add("a", msg); WS.nt[o.topic] = now;
    try { await notifyRaw("cyra-ws:" + key, "Cyra · teyitli sinyal", `${o.topic} ${up ? "yukarı" : "aşağı"}: ${o.src.length} ayrı kaynak aynı yönde. Ayrıntı uygulamada.`); } catch { }
    try { G?.memSave?.(`[teyit ${day}] ${o.topic} ${up ? "yukarı" : "aşağı"} · ${o.src.map(s => SRC[s] || s).join(", ")}`); } catch { } }
  for (const k of Object.keys(WS.al)) if (now - WS.al[k] > 7 * 864e5) delete WS.al[k];
  for (const k of Object.keys(WS.day)) if (k < new Date(now - 7 * 864e5).toISOString().slice(0, 10)) delete WS.day[k];
  innerVoice(L); K.save(); }

/* ---- bildirim sadeleştirme: aynı konu 45 dk içinde bir kez telefona ---- */
const URG = /^(cyra-(al|liq|sl|poz|stop)|bot|cbot|hl-|stop|liq)/;
const notifyRaw = PA.notify;
if (typeof PA.notify === "function") PA.notify = async (key, title, body, cd) => { try {
    if (WS.on && !URG.test(String(key)) && /^cyra-(zincir|fisilti|vega|tab|ws|nobet|sinyal|trend)/.test(String(key))) {
      const tp = coinsIn(String(body || "") + " " + String(title || ""))[0] || (String(body || "").match(/“([^”]{2,40})”/) || [])[1];
      if (tp) { const t = WS.nt[tp] || 0; if (Date.now() - t < 45 * 6e4) { WS.sup = (WS.sup || 0) + 1; return; } WS.nt[tp] = Date.now(); } } } catch { }
  return notifyRaw(key, title, body, cd); };

/* ---- iç ses: akşam bir kez ikisinin günlüğüne ---- */
function innerVoice(L) { const d = new Date(), day = d.toISOString().slice(0, 10); if (d.getHours() < 21 || WS.iv === day) return; WS.iv = day;
  const f = L[0], t = L.filter(o => o.state.startsWith("teyitli")).map(o => o.topic), c = L.filter(o => o.state === "celiskili").map(o => o.topic);
  const cy = f ? `Bugün en çok ${f.topic} aklımı meşgul etti${t.length ? `; ${t.join(", ")} için kaynaklar birleşti` : ""}${c.length ? `, ${c.join(", ")} için çelişkiler vardı` : ""}. Yarın ilk iş buna bakacağım.` : "Bugün sakin geçti; dikkatimi dağıtacak bir şey olmadı, böyle günler de lazım.";
  st.self = (Array.isArray(st.self) ? st.self : []).concat({ t: cy.slice(0, 240), at: Date.now() }).slice(-30);
  try { G?.memSave?.(`[iç ses ${day}] ${f ? "Bugün en çok " + f.topic + " tarafını kolladım." : "Sakin bir nöbet geceydi."}`, "Vega"); } catch { } }

setTimeout(() => { tick(); setInterval(tick, 10 * 6e4); }, 120e3);

/* ---- komutlar ---- */
K.HOOKS.unshift(async (q, n) => {
  if (/ortak pano (bildirim|uyari)\w* (kapat|durdur)|teyit bildirim\w* kapat/.test(n)) { WS.on = false; K.save(); K.add("a", "Tamam, teyitli sinyal mesajlarını ve bildirim sadeleştirmeyi kapattım."); return true; }
  if (/ortak pano (bildirim|uyari)\w* (ac|baslat)|teyit bildirim\w* ac/.test(n)) { WS.on = true; K.save(); K.add("a", "Açtım: teyitli sinyalleri tek mesajda söyleriz, aynı konuda üst üste bildirim gelmez."); return true; }
  const kind = /teyitli sinyal|teyit edilen|dogrulanan sinyal/.test(n) ? "teyit" : /celiskili sinyal|celisen sinyal|celiski/.test(n) ? "celiski" : /(neye odakli|neye odaklan|dikkatin nerede|dikkat odag|ortak pano|ortak bilinc|aklindan ne geciyor|aklinda ne var|kafandan ne geciyor|su an ne dusunuyorsun(uz)?|neyle mesgulsun(uz)?)/.test(n) ? "" : null;
  if (kind === null) return false;
  K.add("a", `<span class="sub">panoya bakıyoruz…</span>`); const h = await boardHtml(kind); K.popPh?.(); K.add("a", h); return true; });

/* ---- Claude: iki karakter aynı tabloyla konuşsun ---- */
if (K.XT) { K.XT.tools.push({ name: "workspace", description: "Cyra ve Vega'nın ortak çalışma alanı: zincir üstü, fısıltı, sekme nöbeti, Vega görevleri, önemli haberler ve iki görüşün konu başına birleşimi; dikkat odağı, teyitli (≥2 bağımsız kaynak aynı yönde) ve çelişkili sinyaller.", input_schema: { type: "object", properties: {} } });
  K.XT.run.workspace = async () => { await gather(); return { odak: focus().slice(0, 8).map(o => ({ konu: o.topic, durum: o.state, kaynaklar: o.src, senin: o.mine, sinyaller: o.items.slice(0, 4).map(i => ({ kaynak: i.src, yon: i.dir, metin: i.txt })) })) }; };
  K.XT.stat.workspace = "Ortak panoya bakıyorum"; }
K.SYS = K.SYS || []; K.SYS.push(() => { const L = focus().slice(0, 5); if (!L.length) return "";
  return "ORTAK ÇALIŞMA ALANI (Cyra ve Vega aynı panoyu görür; çelişmeyin): " + L.map(o => `${o.topic} [${o.state}; ${o.src.join("+")}]`).join("; ") + ". Bir konuda yanıt verirken bu panodaki teyit/çelişki durumunu söyle; teyitsiz tek kaynaklı sinyali kesin bilgi gibi sunma. Ayrıntı için workspace aracı."; });
PA.cyraWS = { gather, focus, boardHtml, cardHtml, tick, WS };
})();
