/* Cyra veri taraması + Vega uygulama taraması ve onarım (v428, yalnızca sahibin cihazında; PA.cyraScan).
   - Cyra verileri tarar: sunucu veri dosyalarının tazeliği (içlerindeki zaman alanına göre), uygulamadaki kopya sunucudakinden eski mi,
     canlı fiyat akışı, Claude günlük analizi, korku endeksi, açık sekmede NaN/undefined.
   - Vega uygulamayı tarar: JavaScript hataları, uzun görevler (donma), depolama, önbellek, service worker / sürüm, görev listesi
     (yinelenen, süresi dolmuş, takılmış işler), Cyra kayıt boyutu, kırık resimler, sunucu eşitlemesi.
   - Vega güvenli sorunları kendisi çözer: eski veriyi yeniden indirir, açık sekmeyi yeniden çizer, önbelleği temizler, yinelenen/
     süresi dolan görevleri kaldırır, takılan işleri yeniden kuyruğa alır, eşitlemeyi yeniler, yeni sürümü indirir, kırık resmi yeniden dener.
     Ayar değiştirmez, kişisel veri silmez; kod hatasını düzeltemez, "geliştirme isteği" olarak not alır.
   - Rutin: 30 dakikada bir sessiz tarama (yalnızca bir şeyi düzelttiyse ya da yeni ciddi sorun varsa yazar); günlük bakım da onarımı çalıştırır.
   - Komutlar: "uygulamayı tara", "cyra ve vega uygulamayı tarasın", "verileri tara", "vega uygulamayı tara / sorunları çöz / onar". */
"use strict";
(() => {
const K = PA.cyra?.k, G = PA.cyraVega; if (!K || !G || !PA.isOwner?.()) return;
const esc = PA.esc, st = K.st, V = G.V, VA = G.VA, save = () => K.save();
const SC = st.scan = st.scan && typeof st.scan === "object" ? st.scan : {};
/* ---- hata ve donma kaydı (yalnızca bellekte) ---- */
const ERR = [], LT = [];
addEventListener("error", e => { if (e?.target && e.target !== window && e.target.tagName) return; ERR.push({ t: Date.now(), m: String(e?.message || "hata").slice(0, 160), f: String(e?.filename || "").split("/").pop().split("?")[0] + ":" + (e?.lineno || "") }); if (ERR.length > 60) ERR.shift(); });
addEventListener("unhandledrejection", e => { const m = String(e?.reason?.message || e?.reason || ""); if (!m || /abort|Failed to fetch|NetworkError|Load failed|timeout|TimeoutError|\b4\d\d\b|\b5\d\d\b/i.test(m)) return; ERR.push({ t: Date.now(), m: m.slice(0, 160), f: "söz (promise)" }); if (ERR.length > 60) ERR.shift(); });
try { new PerformanceObserver(l => { for (const e of l.getEntries()) { LT.push([Date.now(), e.duration]); if (LT.length > 400) LT.shift(); } }).observe({ type: "longtask", buffered: true }); } catch { }
/* kırık resimler (yakalama aşamasında) */
const BADIMG = new Set(); addEventListener("error", e => { const t = e.target; if (t?.tagName === "IMG" && t.src && !/coingecko|favicon|llamao|financialmodelingprep/.test(t.src)) BADIMG.add(t.src.split("?")[0].replace(location.origin, "")); }, true);

/* ---- veri dosyaları: beklenen en çok yaş (saat) ve zaman alanı ---- */
const FILES = [["news_live", 3, "haber akışı"], ["cyra_gece", 3, "sunucu nöbeti"], ["deep_derivs", 3, "türev verileri"], ["deep_whales", 3, "balinalar"], ["gncq", 3, "Glassnode & CryptoQuant"], ["radar", 3, "radar"], ["trend", 3, "trend radarı"], ["whisper", 3, "fısıltı radarı"], ["optdeep", 3, "opsiyon derinliği"], ["sectors", 5, "sektörler"], ["deep_onchain", 14, "zincir üstü (derin)"], ["markets", 30, "piyasa tablosu (günlük)"], ["metric", 30, "Metric (günlük)"], ["chains", 30, "zincirler (günlük)"], ["pfcf", 30, "perp DEX değerleme (günlük)"], ["liqagg", 30, "likidasyon dağılımı (günlük)"], ["pro", 30, "Pro metrikler (günlük)"], ["categories", 30, "kategoriler"], ["intel", 30, "Claude günlük analizi"], ["hype", 30, "Hyperliquid"], ["var", 30, "Variational"], ["spx", 30, "SPX6900"], ["xfeed", 30, "X paylaşımları (X sunucuyu sık engelliyor)"]];
const tOf = d => { if (!d || typeof d !== "object") return 0; for (const k of ["updated", "asOf", "fetchedAt", "updatedAt", "at"]) { const v = d[k]; if (v == null) continue; const t = typeof v === "number" ? (v > 1e12 ? v : v * 1000) : Date.parse(v); if (t > 0) return t; } return 0; };
const hAgo = t => t ? (Date.now() - t) / 36e5 : Infinity;
const fmtH = h => !isFinite(h) ? "bilinmiyor" : h < 1 ? Math.max(1, Math.round(h * 60)) + " dk" : h < 48 ? Math.round(h) + " sa" : Math.round(h / 24) + " gün";
/* sunucudaki dosyanın zamanı; ETag değişmediyse dosya yeniden ayrıştırılmaz (rutin taramada telefon yorulmasın) */
const ET = {};
async function srvTime(n) { try { const r = await fetch("data/" + n + ".json", { cache: "no-cache", signal: AbortSignal.timeout(12e3) }); if (!r.ok) return null;
  const e = r.headers.get("etag") || r.headers.get("last-modified"); if (e && ET[n]?.e === e) { r.body?.cancel?.().catch?.(() => { }); return ET[n].t; }
  const t = tOf(await r.json()); if (e) ET[n] = { e, t }; return t; } catch { return null; } }

/* ---------------- Cyra: veri taraması ---------------- */
async function dataScan() { const R = [], add = (s, n, d, fix) => R.push({ s, n, d, fix });
  const out = await Promise.all(FILES.map(async ([f, max, lab]) => { const app = PA.M?.[f], ts = await srvTime(f); return { f, max, lab, ta: tOf(app), ts: ts || 0, srv: ts != null, inApp: !!app }; }));
  const stale = [], late = [], ok = [];
  for (const o of out) { if (!o.srv) { if (o.inApp) late.push(o); continue; }
    const hs = hAgo(o.ts); if (hs > o.max * 1.5) stale.push(o);
    else { ok.push(o); if (o.inApp && o.ts - o.ta > 10 * 6e4) late.push(o); } }
  if (stale.length) add(stale.some(o => hAgo(o.ts) > o.max * 3) ? "bad" : "warn", "Sunucu verileri", `${stale.length} dosya beklenenden eski: ${stale.map(o => `${o.lab} (${fmtH(hAgo(o.ts))})`).join(", ")}`, null);
  else add("ok", "Sunucu verileri", `${ok.length} dosya taze (saatlik işler son ${fmtH(Math.max(...ok.filter(o => o.max <= 5).map(o => hAgo(o.ts)), 0))} içinde çalışmış)`);
  if (late.length) add("warn", "Uygulamadaki kopya", `${late.length} dosyanın sunucuda daha yeni hali var: ${late.map(o => o.lab).join(", ")}`, { k: "reload", files: late.map(o => o.f) });
  /* canlı fiyat */
  try { const t0 = performance.now(), c = await Promise.race([PA.hlCtx("", 0), new Promise(r => setTimeout(r, 8000))]); const ms = Math.round(performance.now() - t0);
    c?.[1]?.length ? add(ms > 3000 ? "warn" : "ok", "Canlı fiyat (Hyperliquid)", `${c[1].length} piyasa, yanıt ${ms} ms`) : add("bad", "Canlı fiyat (Hyperliquid)", "yanıt yok: internet ya da Hyperliquid erişimi sorunlu", { k: "live" }); } catch { add("bad", "Canlı fiyat (Hyperliquid)", "hata", { k: "live" }); }
  const rp = PA.ratios?.px; if (rp && PA.curTab?.() === "panel") { const n = Object.keys(rp).length; n ? add("ok", "Panel canlı akışı", `${n} coin canlı`) : add("warn", "Panel canlı akışı", "fiyat akışı boş", { k: "live" }); }
  /* Claude günlük analizi, korku endeksi */
  const ih = hAgo(tOf(PA.M?.intel)); add(ih > 30 ? "warn" : "ok", "Claude günlük analizi", `${fmtH(ih)} önce güncellendi${ih > 30 ? " (günlük görev gecikmiş ya da çalışmamış)" : ""}`);
  const fg = PA.M?.fng?.[0]; fg?.value ? add("ok", "Korku endeksi", `${fg.value} (${hAgo(+fg.timestamp * 1000) < 30 ? "güncel" : "eski"})`) : add("warn", "Korku endeksi", "alınamadı", { k: "market" });
  /* açık sekmede bozuk değer */
  const tab = PA.curTab?.(), el = document.querySelector("#t-" + tab) || document.querySelector("main");
  if (el) { const tx = el.innerText || "", m = tx.match(/\bNaN\b|\bundefined\b|\bInfinity\b|\[object Object\]/g); m ? add("warn", "Ekrandaki değerler", `açık sekmede ${m.length} bozuk değer (${[...new Set(m)].join(", ")})`, { k: "rerender" }) : add("ok", "Ekrandaki değerler", "açık sekmede bozuk değer yok"); }
  return R; }

/* ---------------- Vega: uygulama taraması ---------------- */
const JUNK = /^(pa-coinimg|pa-tr$|pa-logo-miss|pa-i18n|pa-mt-hist|pa-rialto-lb|pa-gn-bg|portfoy-asistani-live$)/;
const kb = n => n > 1048576 ? PA.num(n / 1048576, 1) + " MB" : Math.round(n / 1024) + " KB";
async function appScan() { try { await PA.cyraGrow?.compact?.(); } catch { } const R = [], add = (s, n, d, fix) => R.push({ s, n, d, fix }), now = Date.now();
  const e1 = ERR.filter(e => now - e.t < 36e5 && !e.h), grp = {}; e1.forEach(e => { const k = e.m + "@" + e.f; grp[k] = (grp[k] || 0) + 1; });
  const eg = Object.entries(grp).sort((a, b) => b[1] - a[1]);
  eg.length ? add(eg.some(x => x[1] >= 5) ? "bad" : "warn", "JavaScript hataları", `son 1 saatte ${e1.length} hata: ${eg.slice(0, 3).map(([k, n]) => `${esc(k.split("@")[0].slice(0, 70))} (${n}×)`).join("; ")}`, { k: "rerender", dev: eg.slice(0, 3).map(([k]) => k) }) : add("ok", "JavaScript hataları", "son 1 saatte hata yok");
  const lt = LT.filter(x => now - x[0] < 6e4), busy = lt.reduce((a, x) => a + x[1], 0), worst = lt.reduce((a, x) => Math.max(a, x[1]), 0);
  busy > 6000 ? add("warn", "Akıcılık", `son 1 dk ${PA.num(busy / 1000, 1)} sn meşgul (en uzun ${Math.round(worst)} ms): açık sekmedeki canlı akışlar yoruyor`, { k: "idle" }) : add("ok", "Akıcılık", `son 1 dk ${PA.num(busy / 1000, 1)} sn meşgul${worst ? `, en uzun takılma ${Math.round(worst)} ms` : ""}`);
  let tot = 0, junk = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), n = (localStorage.getItem(k) || "").length * 2; tot += n; if (JUNK.test(k)) junk += n; } } catch { }
  tot > 4.2 * 1048576 ? add("bad", "Depolama", `${kb(tot)} (tarayıcı sınırı ~5 MB'a yakın)`, { k: "junk" }) : junk > 600 * 1024 ? add("warn", "Depolama", `${kb(tot)}, bunun ${kb(junk)}'ı yeniden indirilebilen önbellek`, { k: "junk" }) : add("ok", "Depolama", `${kb(tot)} kullanılıyor`);
  const cy = (localStorage.getItem("pa-cyra") || "").length * 2; add("ok", "Cyra hafızası", `${kb(cy)} hızlı hafıza; eskiler kendiliğinden derin hafızaya taşınır (sınır yok)`);
  try { const cur = +(document.querySelector('meta[name="app-version"]')?.content || 0), r = await fetch("version.json?t=" + now, { cache: "no-store", signal: AbortSignal.timeout(8000) }), v = r.ok ? +(await r.json()).v : 0;
    v > cur ? add("warn", "Sürüm", `yeni sürüm v${v} yayında, bu cihazda v${cur}`, { k: "update", v }) : add("ok", "Sürüm", `v${cur} (en güncel)`); } catch { add("warn", "Sürüm", "denetlenemedi (ağ)"); }
  try { const reg = await navigator.serviceWorker?.getRegistration(); reg?.active ? add("ok", "Çevrimdışı önbellek", "service worker çalışıyor") : add("warn", "Çevrimdışı önbellek", "service worker yok", { k: "sw" }); } catch { }
  const T = V.tasks || [], seen = new Map(), dup = []; T.forEach(t => { const d = G.desc(t); if (seen.has(d)) dup.push(t.id); else seen.set(d, 1); });
  const exp = T.filter(t => t.exp && now > t.exp).length;
  dup.length || exp ? add("warn", "Görev listesi", `${dup.length ? dup.length + " yinelenen" : ""}${dup.length && exp ? ", " : ""}${exp ? exp + " süresi dolmuş" : ""} görev`, { k: "tasks", dup }) : add("ok", "Görev listesi", `${T.length} görev, yineleme yok`);
  const J = V.jobs || [], stuck = J.filter(j => j.s === "run" && now - (j.st || j.at || now) > 30 * 6e4); stuck.length ? add("warn", "Arka plan işleri", `${stuck.length} iş 30 dakikadır takılı`, { k: "jobs" }) : add("ok", "Arka plan işleri", `${J.filter(j => j.s === "wait" || j.s === "run").length} bekleyen/süren`);
  if (localStorage.getItem("pa-ozel-key")) (V.sync && V.sync !== "ok" && V.sync !== "konu") ? add("warn", "Sunucu eşitlemesi", `son deneme: ${esc(String(V.sync))}`, { k: "sync" }) : now - (V.syncAt || 0) > 2 * 864e5 && T.length ? add("warn", "Sunucu eşitlemesi", "2 günden uzun süredir gönderilmedi", { k: "sync" }) : add("ok", "Sunucu eşitlemesi", V.sync === "konu" ? "bildirim konusu yok (Ayarlar → Bildirimler)" : "güncel");
  BADIMG.size ? add("warn", "Resimler", `${BADIMG.size} resim yüklenemedi: ${[...BADIMG].slice(0, 2).map(esc).join(", ")}`, { k: "img" }) : add("ok", "Resimler", "kırık resim yok");
  try { if (navigator.storage?.persisted && !(await navigator.storage.persisted())) add("warn", "Kalıcı depolama", "tarayıcı kayıtları yer daralınca silebilir", { k: "persist" }); } catch { }
  return R; }

/* ---------------- Vega: onarım ---------------- */
async function fixAll(R, quiet) { const did = [], dev = [];
  for (const r of R) { const f = r.fix; if (!f || r.s === "ok") continue;
    try {
      if (f.k === "reload") { await PA.loadDaily?.(f.files); did.push(`${f.files.length} veri dosyasını sunucudan yeniden indirdim`); PA.renderSoon?.(); }
      else if (f.k === "live") { PA.hlCtx?.("", 0).catch(() => { }); try { PA.ratios?.restart?.(); } catch { } did.push("canlı fiyat bağlantısını yeniledim"); }
      else if (f.k === "market") { await PA.loadMarket?.(); did.push("piyasa verilerini (korku endeksi dahil) yeniden çektim"); }
      else if (f.k === "rerender") { PA.render?.(); did.push("açık sekmeyi yeniden çizdim"); if (f.dev) dev.push(...f.dev); }
      else if (f.k === "junk") { let n = 0; Object.keys(localStorage).filter(k => JUNK.test(k)).forEach(k => { localStorage.removeItem(k); n++; }); did.push(`${n} önbellek kaydını temizledim (gerekince yeniden iner)`); }
      else if (f.k === "cytrim") { const b = (localStorage.getItem("pa-cyra") || "").length; st.msgs = (st.msgs || []).filter(m => !m.ph).slice(-60).map(m => m.h && m.h.length > 6000 ? { ...m, h: m.h.slice(0, 6000) + "…" } : m); save(); did.push(`Cyra kayıtlarını sıkıştırdım (${kb(b * 2)} → ${kb((localStorage.getItem("pa-cyra") || "").length * 2)})`); }
      else if (f.k === "update") { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update?.(); did.push(`yeni sürümü (v${f.v}) indirdim; uygulamayı kapatıp açınca gelir`); SC.upd = f.v; }
      else if (f.k === "sw") { await navigator.serviceWorker?.register?.("sw.js"); did.push("çevrimdışı önbelleği yeniden kurdum"); }
      else if (f.k === "tasks") { const n0 = V.tasks.length, d = new Set(f.dup || []); V.tasks = V.tasks.filter(t => !d.has(t.id) && !(t.exp && Date.now() > t.exp)); if (V.tasks.length < n0) { save(); did.push(`${n0 - V.tasks.length} yinelenen/süresi dolmuş görevi kaldırdım`); try { await G.sync?.(); } catch { } } }
      else if (f.k === "jobs") { let n = 0; (V.jobs || []).forEach(j => { if (j.s === "run" && Date.now() - (j.st || j.at || 0) > 30 * 6e4) { j.s = "wait"; j.st = 0; n++; } }); if (n) { save(); did.push(`takılan ${n} işi yeniden kuyruğa aldım`); try { G.runJobs?.(); } catch { } } }
      else if (f.k === "sync") { await G.sync?.(); did.push(V.sync === "ok" ? "görevleri sunucuyla yeniden eşitledim" : "eşitlemeyi denedim (" + V.sync + ")"); }
      else if (f.k === "img") { let n = 0; document.querySelectorAll("img").forEach(i => { const u = i.src.split("?")[0].replace(location.origin, ""); if (BADIMG.has(u)) { i.src = i.src.split("?")[0] + "?r=" + Date.now(); n++; } }); BADIMG.clear(); did.push(`${n} kırık resmi yeniden yükledim`); }
      else if (f.k === "persist") { if (await navigator.storage.persist?.()) did.push("kalıcı depolama izni aldım"); }
      else if (f.k === "idle") { /* ayar değiştirmez: yalnızca öneri */ }
    } catch (e) { did.push(`⚠️ ${r.n}: düzeltme denemesi başarısız (${String(e?.message || e).slice(0, 40)})`); } }
  /* kod hataları: geliştirme isteği olarak not (Claude Code'a verilmek üzere) */
  if (dev.length) { ERR.forEach(e => { e.h = 1; }); st.devq = Array.isArray(st.devq) ? st.devq : []; for (const d of dev) { const t = "Vega'nın bulduğu hata: " + d.slice(0, 180); if (!st.devq.some(x => (x.t || x) === t)) st.devq.push({ t, at: Date.now(), by: "Vega" }); } st.devq = st.devq.slice(-60); save(); did.push(`kodla ilgili ${dev.length} hatayı “geliştirme isteklerim”e not ettim`); }
  return did; }

const ICO = { ok: "✅", warn: "⚠️", bad: "❌" };
const rows = R => R.map(r => `<div class="sub">${ICO[r.s]} <b>${esc(r.n)}</b>: ${r.d}</div>`).join("");
const sum = R => { const b = R.filter(r => r.s === "bad").length, w = R.filter(r => r.s === "warn").length; return b ? `${b} ciddi sorun, ${w} uyarı` : w ? `${w} uyarı` : "her şey yolunda"; };

/* tam tarama: Cyra verileri, Vega uygulamayı ayrı ayrı tarar; Vega onarır ve bakım yapar; Cyra sonucu kontrol eder */
let busy = false;
async function full(opts = {}) { if (busy) return; busy = true;
  try {
    K.add("a", "🔎 <b>Veri taraması</b> başlıyor. Ben verileri tarıyorum, Vega da uygulamayı; sonra sonuçları birleştiririz.");
    const D = await dataScan();
    K.add("a", `🔎 <b>Cyra · veri taraması</b> · ${sum(D)}${rows(D)}`);
    const A = await appScan();
    K.add("a", VA(`<b>🛠️ Uygulama taraması</b> · ${sum(A)}${rows(A)}`, "uygulama taraması"));
    const did = await fixAll([...D, ...A]);
    if (opts.maint !== false && G.maint) { try { await G.maint(true, { noScan: 1 }); } catch { } }
    const D2 = await dataScan(), A2 = await appScan(), left = [...D2, ...A2].filter(r => r.s !== "ok");
    K.add("a", VA(`<b>🧰 Onarım</b>${did.length ? "<br>" + did.map(x => "• " + esc(x)).join("<br>") : "<br>• Düzeltilecek bir şey çıkmadı, hu-hu."}`, "onarım")
      + `<div style="margin-top:6px"><b>Cyra:</b> ${left.length ? `Vega'nın onarımından sonra yeniden baktım; kalanlar: ${left.map(r => esc(r.n)).join(", ")}. ${left.some(r => /Sunucu verileri|Claude günlük/.test(r.n)) ? "Sunucu tarafındaki gecikmeleri uygulamadan düzeltemeyiz; GitHub işleri bir sonraki saatte yeniden dener." : ""}${left.some(r => /Sürüm/.test(r.n)) ? " Yeni sürüm için uygulamayı kapatıp aç." : ""}` : "Vega'nın onarımından sonra yeniden baktım: her şey yolunda. Eline sağlık Vega."}</div>`);
    SC.at = Date.now(); SC.last = { d: sum(D2), a: sum(A2), did: did.length, left: left.map(r => r.n) }; save();
    try { PA.cyraPlan?.log?.(`Tam tarama: veriler ${sum(D2)}, uygulama ${sum(A2)}; Vega ${did.length} düzeltme yaptı`); } catch { }
    try { G.memSave?.(`Uygulama taraması: ${did.length} düzeltme; kalan: ${left.map(r => r.n).join(", ") || "yok"}`, "Vega"); } catch { }
  } finally { busy = false; } }

/* rutin: 30 dk'da bir sessiz tarama + onarım; yalnızca bir şey düzelttiyse ya da yeni ciddi sorun varsa yazar */
async function routine() { if (busy || document.hidden) return; busy = true;
  try { const D = await dataScan(), A = await appScan(), all = [...D, ...A];
    const safe = all.filter(r => r.fix && r.s !== "ok" && !["update", "rerender"].includes(r.fix.k) || r.fix?.k === "rerender" && r.n === "Ekrandaki değerler");
    const did = await fixAll(safe, true), bad = all.filter(r => r.s === "bad").map(r => r.n), prev = new Set(SC.bad || []), fresh = bad.filter(n => !prev.has(n));
    SC.rt = Date.now(); SC.bad = bad; save();
    if (did.length || fresh.length) K.add("a", VA(`<b>🔁 Rutin tarama</b>${did.length ? "<br>" + did.map(x => "• " + esc(x)).join("<br>") : ""}${fresh.length ? `<br>❌ Yeni sorun: ${fresh.map(esc).join(", ")}` : ""}<div class="sub">Ayrıntı için “uygulamayı tara” de.</div>`, "rutin tarama"));
    if (fresh.length) try { PA.notify?.("cyra-tarama", "Vega: rutin tarama", "Uygulamada yeni bir sorun buldum; ayrıntı uygulamada.", 120); } catch { }
  } catch { } finally { busy = false; } }
setTimeout(routine, 4 * 6e4); setInterval(routine, 30 * 6e4);
/* güncellemeden sonra bir kez tam tarama (kullanıcı isteği: "şimdi tarasınlar") */
if (!SC.v428) setTimeout(() => { if (document.hidden) return; SC.v428 = 1; save(); full(); }, 75e3);

K.HOOKS.unshift(async (q, n) => {
  if (/(uygulama(yi)? (tara|kontrol et|incele)|verileri (tara|kontrol et)|tam tarama|(cyra (ve|ile) vega|ikiniz).*(tara|kontrol)|sorun(lari|u)? (coz|bul|duzelt)|uygulama(yi)? onar|hata(lari)? (bul|duzelt|coz)|tarama yap|vega.*(optimize|bakim yap|onar)|optimize.*bakim|bakim.*optimize)/.test(n) && !/btc|eth|portfoy|piyasa(yi)? tara/.test(n)) { full(); return true; }
  if (/(son tarama|tarama sonuc|tarama durum)/.test(n)) { const L = SC.last; K.add("a", L ? `Son tam tarama ${new Date(SC.at).toLocaleString("tr-TR")}: veriler ${esc(L.d)}, uygulama ${esc(L.a)}; Vega ${L.did} düzeltme yaptı.${L.left.length ? " Kalanlar: " + esc(L.left.join(", ")) + "." : ""} Rutin tarama 30 dakikada bir sessizce çalışır. ${K.act("Şimdi tara", "cyscan:run")}` : `Henüz tam tarama yapmadık. ${K.act("Şimdi tara", "cyscan:run")}`); return true; }
  return false; });
K.ACTS.cyscan = () => full();
if (K.XT) { K.XT.tools.push({ name: "app_scan", description: "Cyra verileri (sunucu dosyalarının tazeliği, canlı fiyat, Claude analizi), Vega uygulamayı (hatalar, donma, depolama, sürüm, görevler, eşitleme) ayrı ayrı tarar; Vega güvenli sorunları düzeltir ve günlük bakımı çalıştırır. Sonuç sohbete yazılır.", input_schema: { type: "object", properties: {} } });
  K.XT.run.app_scan = async () => { await full(); return SC.last || {}; }; K.XT.stat.app_scan = "Cyra ve Vega uygulamayı tarıyor"; }
PA.cyraScan = { dataScan, appScan, fixAll, full, routine, ERR, SC };
})();
