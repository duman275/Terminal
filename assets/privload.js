/* Cyra/Vega yükleyici (v444). Cyra ve Vega'nın kodu, görselleri ve hikâyesi açık depoda yalnızca şifreli durur (assets/priv/*.bin).
   Yalnızca özel anahtarın (Ayarlar → Özel anahtar, pa-ozel-key) bulunduğu cihazda: data/cyra_k.json'daki içerik anahtarı
   özel anahtardan türetilen X25519 anahtarıyla açılır, IndexedDB'ye dışa çıkarılamaz biçimde konur; service worker dosyaları
   çözüp aynı adreste sunar (CSP script-src 'self' değişmez). Anahtar yoksa hiçbir Cyra dosyası istenmez. */
"use strict";
(() => {
const LIST = ["cyra", "cyrabrief", "cyraplus", "cyramind", "cyraagent", "cyralive", "cyraworld", "cyrahava", "cyracoin", "cyratrend", "cyrapf", "cyramusic", "cyraspot", "cyraradio", "cyrakafa", "cyrabg", "cyrasense", "cyraoracle", "cyramem", "cyrapro", "cyraplan", "cyrasafe", "cyravega", "vegaagent", "cyraduo", "cyrafikir", "cyranobet", "cyrazincir", "cyrafisilti", "cyraws", "cyrascan", "cyragrow", "cyrakredi", "cyrainsan", "cyraindir", "cyrahikaye", "cyraelalider", "cyraela", "cyrakanon", "cyrateam", "cyraekip", "cyraduzen", "cyrabulus", "cyratab", "cyrarules", "cyracenter", "cyradonem", "cyrazeka", "cyrayedek", "cyraelaakil", "cyraelaanla", "cyrasozluk", "cyraelabag", "cyraelaek", "cyraaslilider", "cyraasli", "cyraasliakil", "cyraaslianla", "cyraaslibag", "cyraasliek", "cyraece", "cyraortaktur", "cyraaeplus", "cyraaslizihin", "cyraaslimuhakeme", "cyraaesohbet", "cyraaedost", "cyraaslikasa", "cyraaslihayat","cyraaslifikir", "cyraasligunluk", "cyraaslipratik", "cyraaslirehber", "cyraaslikonus", "cyraaslibaglam", "cyraasligoz", "cyraasliserbest", "cyraaslikopek", "cyraaslibilgi", "cyraaslimantik", "cyraaslibalina", "cyraaslikavram", "cyraaslikavram2", "cyraaslisir", "cyraaslidefter", "cyraasliuslup", "cyraaslikurus", "cyrakurusses", "cyraaslidevriye", "cyrakurusradar", "cyrakuruskart", "cyrakurussekme", "cyraaslimuzik", "cyraasliyavas0", "cyraasliyavas", "cyraaslimorbalina", "cyraaslifener", "cyraasliozel", "cyraasliroman", "cyraaslikarakter", "cyraasliben", "cyraasliromanbellek", "cyraasliekonomi", "cyrakurusoyun", "cyraaslianilar", "cyraasliucumuz", "cyraasliakis", "cyraasliakis2", "cyraasliakis3", "cyraasliakis4", "cyraasliakis5", "cyraaslinezaket", "cyraaslisoz", "cyraasliakis6", "cyraaslidusun", "cyraaslidusun2", "cyraaslidusun3","cyraaslidusun4","cyraaslidusun5","cyraaslidusun6", "cyraaslidusun7", "cyraasliakilyurut", "cyraaslitart", "cyraaslianlayis", "cyraaslioyku", "cyraaslisohbet", "cyraasliiplik", "cyraaslidusun8", "cyraaslisayi", "cyraaslidusun9", "cyraasliilgi", "cyraaslikare", "cyraaslisofra", "cyraaslitge", "cyraaslihaber", "cyraaslidunya","cyraaslicoz","cyraasliinis","cyraaslidenetim", "cyraaslikisi", "cyraasliguc", "cyraaslisade", "cyraasliyay", "cyraaslifirtina", "cyraimport"];
const V = document.querySelector('meta[name="app-version"]')?.content || "";
const okey = () => { try { return localStorage.getItem("pa-ozel-key") || ""; } catch { return ""; } };
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const enc = s => new TextEncoder().encode(s);
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const sha = async u => new Uint8Array(await crypto.subtle.digest("SHA-256", u));
const idb = () => new Promise((res, rej) => { const r = indexedDB.open("pa-priv", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const iget = async k => { const d = await idb(); return new Promise(res => { const q = d.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); };
const iput = async (k, v) => { const d = await idb(); return new Promise(res => { const t = d.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); };
const idel = async k => { const d = await idb(); return new Promise(res => { const t = d.transaction("kv", "readwrite"); t.objectStore("kv").delete(k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); };
const S = PA.priv = { state: "", err: "" };

/* içerik anahtarını aç: özel anahtar → X25519 → ECDH → AES-GCM */
async function unlock(k) {
  let d; try { const r = await fetch("data/cyra_k.json?t=" + Math.floor(Date.now() / 6e4), { cache: "no-cache" }); if (!r.ok) return "yok"; d = await r.json(); } catch { return "ağ"; }
  const tag = d.ct + "|" + (await sha(enc(k))).slice(0, 8).join(".");
  const have = await iget("k"); if (have && have.tag === tag && have.key) return "ok";
  try {
    const seed = await sha(enc("quantico-cyra-x|" + k));
    const pk8 = cat(b64("MC4CAQAwBQYDK2VuBCIEIA=="), seed);   // X25519 PKCS#8 öneki
    const priv = await crypto.subtle.importKey("pkcs8", pk8, { name: "X25519" }, false, ["deriveBits"]);
    const eph = b64(d.eph), ephK = await crypto.subtle.importKey("raw", eph, { name: "X25519" }, true, []);
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "X25519", public: ephK }, priv, 256));
    const kek = await crypto.subtle.importKey("raw", await sha(cat(enc("quantico-cyra-kek|"), shared, eph)), "AES-GCM", false, ["decrypt"]);
    const raw = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(d.iv), additionalData: enc("cyra-k") }, kek, b64(d.ct));
    const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
    return await iput("k", { key, tag }) ? "ok" : "depo";
  } catch (e) { S.err = e?.name || "hata"; await idel("k"); return "anahtar"; }
}
/* service worker sayfayı yönetiyor olmalı (şifreli dosyaları o çözer) */
async function swReady() {
  if (!("serviceWorker" in navigator)) return false;
  if (navigator.serviceWorker.controller) return true;
  try { await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 8e3))]); } catch { }
  if (navigator.serviceWorker.controller) return true;
  await new Promise(r => { navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }); setTimeout(r, 4e3); });
  return !!navigator.serviceWorker.controller;
}
/* v534: özel modüller yalnızca şifreli assets/priv/*.bin üzerinden yüklenir (v517 kararı). v525–v533'teki
   GitHub belirteciyle özel depodan indirme / dosya seçme yolu kaldırıldı; eski paket bir kez silinir. */
function inject() {
  idel("private-release").catch(() => {});
  if (window.MediaSource) { const lib = document.createElement("script"); lib.async = false; lib.src = "assets/vendor/hls.light-1.6.15.min.js?v=" + V; document.head.appendChild(lib); }
  for (const n of LIST) { const s = document.createElement("script"); s.src = `assets/${n}.js?v=${V}`; s.async = false; document.head.appendChild(s); }
}
let verifiedKey = null;
S.verified = () => !!verifiedKey && verifiedKey === okey();
async function lock() {
  verifiedKey = null;
  document.documentElement.classList.remove("private-ready");
  PA.applyMode?.();
  await idel("k").catch(() => {});
}
async function boot() {
  const k = okey(); if (!k) { S.state = "anahtar yok"; return lock(); }
  if (!window.isSecureContext || !crypto.subtle) { S.state = "güvenli bağlam yok"; return; }
  const u = await unlock(k); S.state = S.unl = u;
  if (u !== "ok" || okey() !== k) return lock();
  if (!(await swReady())) {
    /* ilk açılışta service worker henüz devreye girmediyse bir kez yenile */
    try { if (!sessionStorage.getItem("pa-priv-rl")) { sessionStorage.setItem("pa-priv-rl", "1"); location.reload(); return; } } catch { }
    S.state = "sw yok"; return;
  }
  if (okey() !== k) return lock();
  verifiedKey = k;
  S.state = "yüklendi";
  document.documentElement.classList.add("private-ready");
  PA.applyMode?.(); PA.renderModeBox?.();
  inject(); selfTest();
}
/* v464: şifreli dosya gerçekten açılıyor mu (sayfada, service worker'dan bağımsız): Ayarlar → Özel anahtar altında gösterilir */
async function selfTest() { try {
  const rel = "assets/cyra.js", h = [...(await sha(enc("cyrapriv|" + rel)))].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 24);
  const r = await fetch("assets/priv/" + h + ".bin?v=" + V, { cache: "no-cache" }); if (!r.ok) throw new Error("dosya " + r.status);
  const buf = new Uint8Array(await r.arrayBuffer()), key = (await iget("k"))?.key; if (!key) throw new Error("anahtar yok");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(0, 12), additionalData: enc(rel) }, key, buf.slice(12));
  const txt = await new Response(new Blob([pt]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  S.dec = /PA\.cyra/.test(txt) ? "ok" : "bozuk"; } catch (e) { S.dec = "hata: " + (e?.message || e?.name || "?"); } }
const stTxt = () => { const u = S.unl || S.state, d = S.dec;
  if (!okey()) return ""; if (d === "ok") return "🔒 Cyra şifreli dosyaları bu cihazda açılıyor ✓";
  if (d) return "⚠️ Cyra şifreli dosyaları açılamadı (" + d + ")";
  if (u === "yok") return "Cyra şifreli dosya anahtarı henüz sunucudan gelmedi; Cyra açılamıyor";
  if (u === "anahtar") return "⚠️ Cyra şifreli dosyaları bu cihazın özel anahtarıyla açılamadı (GitHub'daki OZEL_ANAHTAR ile aynı olmalı)";
  return u ? "Cyra: " + u : ""; };
setInterval(() => { const b = document.getElementById("ozelBox"); if (!b) return; let p = document.getElementById("privSt");
  const t = stTxt(); if (!t) return; if (!p) { p = document.createElement("p"); p.id = "privSt"; p.className = "sub"; b.appendChild(p); } if (p.textContent !== t) p.textContent = t; }, 2000);
PA.privReady = boot().catch(lock);
const initial = okey();
let changing = false;
function changed() {
  if (changing || initial === okey()) return;
  changing = true;
  lock().finally(() => location.reload());
}
window.addEventListener("storage", changed);
document.addEventListener("click", e => {
  if (e.target.closest?.("#ozelSave,#ozelDel")) setTimeout(changed, 0);
}, true);
})();
