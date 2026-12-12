/* Cyra & Vega fısıltı radarı (v420, yalnızca sahibin cihazında; PA.cyraWhisper).
   Bir anlatı gündem olmadan önce: sunucu (scripts/deep_whisper.py, saatte bir) Reddit, 4chan /biz/, Hacker News, CoinGecko trend,
   Polymarket yeni piyasaları, X ve haber başlıklarında YENİ konuşulmaya başlanan kelime/öbekleri bulur (önceden tanımlı tema listesi yok).
   Evre: 👂 fısıltı (yalnızca topluluk) → 📣 yayılıyor (haberlere sızdı) → 📰 haberde. Doğrulama 1–3: kaynak türü, ayrı kaynak sayısı, haber teyidi.
   Tarayıcı: coinle eşleşirse fiyat/hacim teyidi (Hyperliquid + data/sectors.json), Vega her yeni fısıltıyı ve her evre değişimini yazar
   (bildirim dahil; ses başlatmaz) ve fısıltı için 3 günlük haber izleme görevi alır (aynı anda en çok 6).
   Komutlar: "fısıltılar", "fısıltı radarı", "erken anlatılar", "neler konuşulmaya başlandı", "kulis", "<terim> fısıltısı",
   "fısıltı bildirimlerini kapat/aç". Claude aracı whispers. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K || !PA.isOwner?.()) return;
const esc = PA.esc, st = K.st, G = PA.cyraVega;
const W = st.whs = st.whs && typeof st.whs === "object" ? st.whs : {}; if (W.on == null) W.on = true; W.seen = W.seen || {};
const num = (x, d = 1) => PA.num ? PA.num(x, d) : (+x).toFixed(d);
const D = { d: null, at: 0, sec: null, sat: 0 };
async function load() { if (D.d && Date.now() - D.at < 10 * 6e4) return D.d;
  try { const r = await fetch("data/whisper.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-cache" }); if (r.ok) D.d = await r.json(), D.at = Date.now(); } catch { } return D.d; }
async function sec() { if (D.sec && Date.now() - D.sat < 30 * 6e4) return D.sec; try { const r = await fetch("data/sectors.json", { cache: "no-cache" }); if (r.ok) { const d = await r.json(); D.sec = d.coins || {}; D.sat = Date.now(); } } catch { } return D.sec || {}; }
const ST = { "fısıltı": "👂 fısıltı", "yayılıyor": "📣 yayılıyor", "haberde": "📰 haberde" };
const DG = ["", "🟡 tek kaynak türü", "🟢 çok kaynaklı", "✅ haberle teyitli"];
const ago = t => { const m = Math.max(1, Math.round((Date.now() / 1000 - t) / 60)); return m < 60 ? m + " dk" : m < 1440 ? Math.round(m / 60) + " sa" : Math.round(m / 1440) + " gün"; };
/* terim → coin (fiyat teyidi): $etiket, Hyperliquid adı ya da CoinGecko adı/sembolü (tam eşleşme) */
async function coinOf(term) { const w = term.replace(/^[$#]/, "").toLowerCase(); if (w.length < 3) return null; const C = await sec();
  for (const c of Object.values(C)) if (String(c.sym || "").toLowerCase() === w && (term.startsWith("$") || w.length >= 4) || String(c.name || "").toLowerCase() === w) return { sym: String(c.sym).toUpperCase(), name: c.name, c24: c.c24, c7: c.c7d, vol: c.vol, mcap: c.mcap };
  return null; }
async function hlPx(sym) { try { const [m, x] = await PA.hlCtx("", 3e4); const i = m.universe.findIndex(u => u.name === sym || u.name === "k" + sym); if (i < 0) return null; const a = x[i]; return { p: +a.markPx, c24: (a.markPx / a.prevDayPx - 1) * 100, vol: +a.dayNtlVlm }; } catch { return null; } }
async function verify(x) { const c = await coinOf(x.k); if (!c) return null; const h = await hlPx(c.sym);
  const c24 = h?.c24 ?? c.c24, vr = c.mcap && c.vol ? c.vol / c.mcap : null;
  return { ...c, c24, hl: !!h, txt: `${c.sym}${c24 != null ? ` 24 sa %${(c24 >= 0 ? "+" : "") + num(c24)}` : ""}${c.c7 != null ? ` · 7 g %${(c.c7 >= 0 ? "+" : "") + num(c.c7)}` : ""}${vr != null ? ` · hacim/PD %${num(vr * 100, 0)}` : ""}`,
    note: c24 != null && Math.abs(c24) >= 8 ? "fiyat da tepki veriyor (konuşma fiyata yansımış olabilir)" : vr != null && vr >= 0.3 ? "hacim olağan üstü yüksek" : "fiyat henüz sakin: konuşma fiyattan önde" }; }
function row(x, v) { const s = x.smp?.find(r => r.u) || x.smp?.[0];
  return `<div style="margin:6px 0"><b>“${esc(x.k)}”</b> <span class="sub">${ST[x.st] || esc(x.st)} · ${DG[x.dg] || ""}</span>
<div class="sub">2 günde ${x.c2} bahis (normalin ~${num(x.nov, 0)}×) · ${x.srcn || "?"} ayrı kaynak: ${esc((x.kinds || []).join(", "))} · ilk ${ago(x.first)} önce</div>
${v ? `<div class="sub">💹 ${esc(v.txt)} — ${esc(v.note)}</div>` : ""}${s ? `<div class="sub">${s.u ? `<a href="${esc(PA.safeUrl ? PA.safeUrl(s.u) : s.u)}" target="_blank" rel="noopener">` : ""}“${esc(s.ti)}”${s.u ? "</a>" : ""} <i>${esc(s.s)}</i></div>` : ""}</div>`; }
async function listHtml(filter) { const d = await load(); if (!d) return "👂 Fısıltı radarı ilk taramasını bekliyor ya da veriye şu an ulaşamadım; sunucu saatte bir tarar, birazdan tekrar sor.";
  let L = (d.list || []).slice(); if (filter) L = L.filter(x => x.k.includes(filter));
  const warm = d.since && Date.now() / 1000 - d.since < 7 * 86400;
  const order = { "fısıltı": 0, "yayılıyor": 1, "haberde": 2 }; L.sort((a, b) => (order[a.st] - order[b.st]) || (b.dg - a.dg) || (b.sc - a.sc)); L = L.slice(0, 12);
  const V = []; for (const x of L) V.push(await verify(x));
  const fs = L.filter(x => x.st === "fısıltı"), up = L.filter(x => x.st === "yayılıyor");
  const ok = Object.entries(d.src || {}).filter(([, n]) => n != null).length;
  return `<b>👂 Fısıltı radarı · gündemden önce</b><div class="sub">Önceden tanımlı konu yok: Reddit, 4chan /biz/, Hacker News, CoinGecko trend, Polymarket, X ve haberlerde aniden konuşulmaya başlanan kelimeler. Güncelleme ${esc(window.trIso && d.asOf ? window.trIso(d.asOf).slice(11, 16) : "?")} (UTC+3) · ${ok} kaynak yanıt verdi.</div>
${warm ? `<div class="sub">⏳ Isınma: ${d.histDays || 0} günlük geçmişim var; 7 gün dolana kadar genel kelimeler de çıkabilir, doğrulama düzeyine bak.</div>` : ""}
${L.length ? L.map((x, i) => row(x, V[i])).join("") : `<div class="sub" style="margin-top:4px">Şu an eşiği geçen yeni fısıltı yok.</div>`}
<div style="margin-top:6px"><b>Cyra:</b> ${fs.length ? `En erken olanlar: ${fs.slice(0, 3).map(x => "“" + esc(x.k) + "”").join(", ")}. Henüz haberlerde yok; bunlar ya ilk sinyal ya da gürültü. Vega haber tarafını izliyor, yayılırsa söyleriz.` : "Şu an yalnızca toplulukta dolaşan yeni bir konu görmüyorum."}${up.length ? ` Haberlere sızmaya başlayanlar: ${up.slice(0, 3).map(x => "“" + esc(x.k) + "”").join(", ")} (teyit güçleniyor).` : ""} Bu bir al/sat önerisi değil; fısıltı doğrulanmadan pozisyon büyütme.</div>
<div class="sub" style="margin-top:4px">${K.act("Yükselen anlatılar", "cq:yükselen trendler")} ${K.act("Gündem", "cq:gündem")} ${K.act("Vega'nın görevleri", "cq:vega görevlerin")}</div>`; }

async function miniHtml() { const d = await load(); const L = (d?.list || []).filter(x => x.st !== "haberde").sort((a, b) => b.dg - a.dg || b.sc - a.sc).slice(0, 4);
  return `<div class="card" style="margin:8px 0;padding:10px"><b>👂 Fısıltılar · gündemden önce</b>${L.length ? L.map(x => `<div class="sub">• “${esc(x.k)}” ${ST[x.st] || ""} · ${DG[x.dg] || ""} · ${x.c2} bahis (~${num(x.nov, 0)}×)</div>`).join("") : `<div class="sub">Şu an yeni fısıltı yok.</div>`}<div class="sub" style="margin-top:3px">${K.act("Ayrıntı ve doğrulama", "cq:fısıltılar")}</div></div>`; }
/* ---- Vega takibi: yeni fısıltı ve evre değişimi ---- */
async function watch() { if (!W.on || (document.hidden && st.bg === false)) return; const d = await load(); if (!d?.list) return;
  const first = !W.init; let n = 0; const day = new Date().toISOString().slice(0, 10); if (W.day !== day) { W.day = day; W.n = 0; }
  for (const x of d.list.slice(0, 20)) { const k = x.k, prev = W.seen[k];
    const isNew = !prev && x.st === "fısıltı" && x.dg >= 2, up = prev && (x.dg > (prev.dg || 0) || x.st !== prev.st) && x.dg >= 2;
    W.seen[k] = { st: x.st, dg: x.dg, t: Date.now() };
    if (first || !(isNew || up) || (W.n || 0) >= 12) continue;
    const v = await verify(x); const head = isNew ? "kulağıma yeni bir fısıltı çalındı" : x.dg === 3 ? "fısıltı doğrulandı, haberler de yazmaya başladı" : "fısıltı yayılıyor";
    const msg = `👂 Hu-hu, ${head}: ${row(x, v)}<div class="sub">${K.act("Tüm fısıltılar", "cq:fısıltılar")}</div>`;
    K.add("a", G?.VA ? G.VA(msg, "fısıltı radarı") : msg); W.n = (W.n || 0) + 1; n++;
    try { PA.notify?.("cyra-fisilti:" + k + ":" + x.dg, isNew ? "Vega · yeni fısıltı" : "Vega · fısıltı doğrulandı", `“${k}” ${isNew ? "konuşulmaya başlandı" : "artık " + (x.dg === 3 ? "haberlerde de geçiyor" : "daha çok kaynakta")}${v ? " · " + v.sym : ""}. Ayrıntı uygulamada.`); } catch { }
    try { G?.memSave?.(`[fısıltı ${day}] “${k}” ${x.st}, doğrulama ${x.dg}, ${x.c2} bahis (${(x.kinds || []).join(", ")})${v ? ", " + v.txt : ""}`); } catch { }
    /* Vega haber izleme görevi (3 gün) */
    try { const T = (G?.V?.tasks || []).filter(t => t.wh); if (G?.add && T.length < 6 && x.k.replace(/^[$#]/, "").length >= 4) { const t = { k: "nw", w: x.k.replace(/^[$#]/, "").slice(0, 30), exp: Date.now() + 3 * 864e5, wh: 1 }; if ((!G.canGive || G.canGive(t)) && G.add(t, "Vega")) K.add("a", `<span class="sub">🦉 “${esc(t.w)}” için 3 gün haber izleme görevi aldım.</span>`); } } catch { } }
  for (const k of Object.keys(W.seen)) if (Date.now() - W.seen[k].t > 14 * 864e5) delete W.seen[k];
  W.init = 1; W.at = Date.now(); K.save(); }
setTimeout(() => { watch(); setInterval(watch, 15 * 6e4); }, 60e3);

/* ---- komutlar ---- */
K.HOOKS.unshift(async (q, n) => {
  if (/fisilti (bildirim|uyari|takib)\w* (kapat|durdur)/.test(n)) { W.on = false; K.save(); K.add("a", "Tamam, fısıltı bildirimlerini kapattım; sen sorunca gösteririm."); return true; }
  if (/fisilti (bildirim|uyari|takib)\w* (ac|baslat)/.test(n)) { W.on = true; K.save(); K.add("a", "Açtım: yeni fısıltıyı ve haberlere sızdığı anı Vega yazar ve bildirir (ses başlatmaz)."); return true; }
  const m = n.match(/^[“"']?(.{3,30}?)[”"']? fisiltisi\??$/);
  if (!m && !/(fisilti|erken anlati|yeni dogan anlati|dogmakta olan|neler konusulmaya basla|ne konusulmaya basla|kulis|whisper|yeni konusulan|daha gundem olmayan|gundemden once)/.test(n)) return false;
  K.add("a", `<span class="sub">kulak kabartıyorum…</span>`); const h = await listHtml(m ? m[1].trim() : ""); K.popPh?.(); K.add("a", h); return true; });

/* ---- Claude ---- */
if (K.XT) { K.XT.tools.push({ name: "whispers", description: "Fısıltı radarı: gündem olmadan önce Reddit, 4chan /biz/, Hacker News, CoinGecko trend, Polymarket, X ve haberlerde aniden konuşulmaya başlanan kelime ve öbekler; evre (fısıltı/yayılıyor/haberde), doğrulama düzeyi (1-3), kaynak sayısı, örnek başlıklar, coinle eşleşiyorsa fiyat teyidi.", input_schema: { type: "object", properties: { term: { type: "string" } } } });
  K.XT.run.whispers = async a => { const d = await load(); const L = (d?.list || []).filter(x => !a?.term || x.k.includes(String(a.term).toLowerCase())).slice(0, 15); const out = [];
    for (const x of L) { const v = await verify(x); out.push({ terim: x.k, evre: x.st, dogrulama: x.dg, bahis_2g: x.c2, normalin_kati: x.nov, kaynaklar: x.kinds, ayri_kaynak: x.srcn, ilk: new Date(x.first * 1000).toISOString(), ornek: (x.smp || []).map(s => s.ti), fiyat: v?.txt || null }); }
    return { guncelleme: d?.asOf, isinma_gun: d?.histDays, liste: out }; };
  K.XT.stat.whispers = "Fısıltılara kulak kabartıyorum"; }
K.SYS = K.SYS || []; K.SYS.push(() => { const L = (D.d?.list || []).filter(x => x.st !== "haberde").slice(0, 6); return "FISILTI RADARI: erken olmak önemli; gündem olmadan önce toplulukta konuşulmaya başlanan konuları whispers aracıyla izle, doğrulama düzeyini ve fiyat teyidini söyle, doğrulanmamış fısıltıyı kesin bilgi gibi sunma." + (L.length ? " Şu anki fısıltılar: " + L.map(x => `“${x.k}” (${x.st}, doğrulama ${x.dg}, ${x.c2} bahis)`).join("; ") + "." : ""); });
PA.cyraWhisper = { load, listHtml, miniHtml, verify, watch, W };
})();
