/* Cyra/Vega yükleyici (v444). Cyra ve Vega'nın kodu, görselleri ve hikâyesi açık depoda yalnızca şifreli durur (assets/priv/*.bin).
   Yalnızca özel anahtarın (Ayarlar → Özel anahtar, pa-ozel-key) bulunduğu cihazda: data/cyra_k.json'daki içerik anahtarı
   özel anahtardan türetilen X25519 anahtarıyla açılır, IndexedDB'ye dışa çıkarılamaz biçimde konur; service worker dosyaları
   çözüp aynı adreste sunar (CSP script-src 'self' değişmez). Anahtar yoksa hiçbir Cyra dosyası istenmez. */
"use strict";
(() => {
const LIST = ["cyra", "cyrabrief", "cyraplus", "cyramind", "cyraagent", "cyralive", "cyraworld", "cyrahava", "cyracoin", "cyratrend", "cyrapf", "cyramusic", "cyraspot", "cyraradio", "cyrakafa", "cyrabg", "cyrasense", "cyraoracle", "cyramem", "cyrapro", "cyraplan", "cyrasafe", "cyravega", "vegaagent", "cyraduo", "cyrafikir", "cyranobet", "cyrazincir", "cyrafisilti", "cyraws", "cyrascan", "cyragrow", "cyrakredi", "cyrainsan", "cyraindir", "cyrahikaye"];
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
    await iput("k", { key, tag }); return "ok";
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
function inject() {
  for (const n of LIST) { const s = document.createElement("script"); s.src = `assets/${n}.js?v=${V}`; s.async = false; document.head.appendChild(s); }
}
async function boot() {
  const k = okey(); if (!k) { S.state = "anahtar yok"; return; }
  if (!window.isSecureContext || !crypto.subtle) { S.state = "güvenli bağlam yok"; return; }
  const u = await unlock(k); S.state = u;
  /* geçiş: data/cyra_k.json henüz yoksa ("yok") service worker düz dosyaya düşer; anahtar yanlışsa hiç yüklenmez */
  if (u !== "ok" && u !== "yok") { console.warn("Cyra açılamadı:", u, S.err); return; }
  if (!(await swReady())) {
    /* ilk açılışta service worker henüz devreye girmediyse bir kez yenile */
    try { if (!sessionStorage.getItem("pa-priv-rl")) { sessionStorage.setItem("pa-priv-rl", "1"); location.reload(); return; } } catch { }
    S.state = "sw yok"; return;
  }
  S.state = "yüklendi"; inject();
}
PA.privReady = boot();
/* özel anahtar sonradan girilirse (Ayarlar), sayfa bir kez yenilenince Cyra yüklenir */
document.addEventListener("click", e => { if (e.target.closest?.("#ozelSave") && !okey()) setTimeout(() => { if (okey() && !PA.cyra) location.reload(); }, 2500); });
})();
