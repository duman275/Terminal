/* Cyra/Vega yükleyici (v444). Cyra ve Vega'nın kodu, görselleri ve hikâyesi açık depoda yalnızca şifreli durur (assets/priv/*.bin).
   Yalnızca özel anahtarın (Ayarlar → Özel anahtar, pa-ozel-key) bulunduğu cihazda: data/cyra_k.json'daki içerik anahtarı
   özel anahtardan türetilen X25519 anahtarıyla açılır, IndexedDB'ye dışa çıkarılamaz biçimde konur; service worker dosyaları
   çözüp aynı adreste sunar (CSP script-src 'self' değişmez). Anahtar yoksa hiçbir Cyra dosyası istenmez. */
"use strict";
(() => {
const LIST = ["cyra", "cyrabrief", "cyraplus", "cyramind", "cyraagent", "cyralive", "cyraworld", "cyrahava", "cyracoin", "cyratrend", "cyrapf", "cyramusic", "cyraspot", "cyraradio", "cyrakafa", "cyrabg", "cyrasense", "cyraoracle", "cyramem", "cyrapro", "cyraplan", "cyrasafe", "cyravega", "vegaagent", "cyraduo", "cyrafikir", "cyranobet", "cyrazincir", "cyrafisilti", "cyraws", "cyrascan", "cyragrow", "cyrakredi", "cyrainsan", "cyraindir", "cyrahikaye", "cyraela", "cyrateam", "cyraekip", "cyraduzen", "cyrabulus", "cyratab", "cyrarules", "cyracenter"];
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
  const have = await iget("k"); if (have && have.tag === tag && have.key?.usages.includes("encrypt")) return "ok";
  try {
    const seed = await sha(enc("quantico-cyra-x|" + k));
    const pk8 = cat(b64("MC4CAQAwBQYDK2VuBCIEIA=="), seed);   // X25519 PKCS#8 öneki
    const priv = await crypto.subtle.importKey("pkcs8", pk8, { name: "X25519" }, false, ["deriveBits"]);
    const eph = b64(d.eph), ephK = await crypto.subtle.importKey("raw", eph, { name: "X25519" }, true, []);
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "X25519", public: ephK }, priv, 256));
    const kek = await crypto.subtle.importKey("raw", await sha(cat(enc("quantico-cyra-kek|"), shared, eph)), "AES-GCM", false, ["decrypt"]);
    const raw = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(d.iv), additionalData: enc("cyra-k") }, kek, b64(d.ct));
    const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt","decrypt"]);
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
/* Özel sürüm yalnızca doğrulanmış cihazda, sabit sürüm ve SHA-256 denetimiyle yüklenir. */
const revision = "748000be9307db286a3e49c3f35c86ad0acb9814";
const digests = {
  "assets/cyratab.js": "wxqnsqFwDbJ/YM66dPeQ+l6JfvzGePzcjj2XwS16jTc=",
  "assets/cyraela.js": "JuKlIQTZE2z/UsBHeWKd3HORsk8MGi9HT49OAX6Yn5g=",
  "assets/cyravega.js": "s8216OjZJNcjwQPCxY+aBLSODK8gwYNbBKk4RoMcSMQ=",
  "assets/cyrabulus.js": "nAWHSRd1kOqyyrRvsM3lSSFA8Icgz8eH1jBPQ2gQITA=",
  "assets/cyrateam.js": "n69C6QerFT5gtCFd7lpHxULIRaX1pIB2BkeD8vw/+LE=",
  "assets/cyraradio.js": "LoNBjZLL6PFx0G/s7RQw/Bgjrau0vg9cXmOxzUiWKUs=",
  "assets/cyramusic.js": "xyXFAi4lMwXYLrApXHKnvR5/AI/f4iIlgtUxTn8w8Zs=",
  "assets/cyrakafa.js": "KNr62vdYLUSt2x0cAiGGXhsXpDYmvx4lwIaTuzk1tQg=",
  "assets/cyraagent.js": "UJy3PJt6rIcnxYYRjzNgw8IV0sNm+2xAQnWtheBxy40=",
  "assets/cyralive.js": "zMXI5DxBo5bbkrZLA1Qz5ULEDcl8JNm2ONTiy77/ufQ=",
  "assets/cyraekip.js": "igkRv6SD9GZgr12FAdMGDEM2vwk36QyNOjM17S6QUF4=",
  "assets/cyracenter.js": "Jwlmzva6SDPZdDtw7JYYYS08/PQqAOLokXzI94mzNB0=",
  "assets/cyrarules.js": "CHCEPQIgo0lTgoxK29Yjvq3VgLBMdIAUd/3NmJ4ZgWQ="
};
async function installPrivate(auth, files) {
  const {key,tag} = await iget("k");
  const bundle = {revision,tag,parts:{}};
  const api = "https://api.github.com/repos/duman275/Cyra-Vega";
  async function request(path) {
    const r = await fetch(api+path, {headers:{Authorization:"Bearer "+auth,Accept:path?"application/vnd.github.raw+json":"application/vnd.github+json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(!r.ok) throw Error("Özel depo erişimi yok");
    return r;
  }
  if (!files) {
    const info=await (await request("")).json();
    if (info.private!==true || info.full_name.toLowerCase()!=="duman275/cyra-vega") throw Error("Özel depo doğrulanamadı");
  }
  const previous=await iget("private-release");
  const jobs=Object.entries(digests);
  async function installPart([rel,digest]) {
    if (!S.verified()) throw Error("Kilitli");
    const bytes=previous?.parts?.[rel];
    if(!files && previous?.tag===tag && bytes && bytes.byteLength<3e6){
      try{
        const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:enc(rel)},key,bytes.slice(12));
        const raw=await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
        if(btoa(String.fromCharCode(...await sha(raw)))===digest){bundle.parts[rel]=bytes;return}
      }catch{ /* Şifreli önbellek okunamadıysa doğrulanmış kaynaktan al. */ }
    }
    const file=files ? files.find(f=>f.name===rel.split("/").pop()) : await request("/contents/"+rel+"?ref="+revision);
    if(!file) throw Error("Eksik dosya");
    const raw=await file.arrayBuffer();
    if(btoa(String.fromCharCode(...await sha(raw)))!==digest) throw Error("Dosya doğrulanamadı");
    const gzip=await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const ct=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc(rel)},key,gzip);
    bundle.parts[rel]=cat(iv,new Uint8Array(ct));
  }
  for(let i=0;i<jobs.length;i+=2)await Promise.all(jobs.slice(i,i+2).map(installPart));
  if(!S.verified() || !await iput("private-release",bundle)) throw Error("Kayıt başarısız");
}
async function loadRelease(){
  const pack=await iget("private-release"), current=await iget("k");
  if(pack?.revision===revision && pack.tag===current?.tag && Object.keys(digests).every(p=>pack.parts?.[p])) return true;
  try {
    const g=JSON.parse(localStorage.getItem("pa-cyra-gh")||"null");
    if(g?.tok && g.repo?.toLowerCase()==="duman275/cyra-vega"){
      await installPrivate(g.tok);return true;
    }
  } catch {}
  const box=document.createElement("details");box.className="card";
  box.innerHTML='<summary>Özel güncelleme · v533</summary><p>Önceki sürüm etkin. Özel depo bağlantını ayarlayıp sayfayı yenile veya aşağıdaki dosyaları özel sürümden seç.</p><p class="sub"></p><input type="file" multiple accept=".js"><p role="status"></p>';
  box.querySelector(".sub").textContent=Object.keys(digests).join(", ");
  box.querySelector("input").onchange=async e=>{
    try{await installPrivate(null,Array.from(e.target.files));location.reload();}
    catch{box.querySelector("[role=status]").textContent="Dosya seti doğrulanamadı. Güncelleme uygulanmadı.";}
  };
  document.querySelector("#t-panel")?.prepend(box);
  return false;
}
function inject(ready) {
  if (ready && window.MediaSource) {
    const lib = document.createElement("script");
    lib.async = false;
    lib.src = "assets/hls.light.min.js?v="+V;
    document.head.appendChild(lib);
  }
  for (const n of LIST) {
    if(!ready && ["cyrarules","cyracenter"].includes(n))continue;

    const s=document.createElement("script"), rel="assets/"+n+".js";
    s.src=rel+"?v="+V;
    if(ready && digests[rel]){s.src+="&release="+revision;s.integrity="sha256-"+digests[rel];}
    s.async=false;document.head.appendChild(s);
  }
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
  const ready=await loadRelease();
  if(!S.verified()) return lock();
  inject(ready); selfTest();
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
