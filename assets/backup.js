/* Cybernetic – şifreli tam yedek (Ayarlar → Veri).
   Ana durum (portfoy-asistani-v2) + bu cihazdaki diğer ayar/kayıtlar (bot, Metric, Rialto, izleme…) tek dosyada,
   kullanıcının parolasıyla şifreli (PBKDF2-SHA256 310k + AES-GCM). Şifreli dosya depoya (yedek/yedek.json) konabilir;
   parola olmadan okunamaz. Gizli anahtarlar ASLA yedeğe girmez: işlem anahtarı, Claude API anahtarı, Variational API
   anahtarı, kendi RPC adresleri (anahtar içerebilir). Önbellekler de alınmaz (yeniden oluşur). */
"use strict";
(() => {
const { $ } = PA;
const SECRET = new Set(["pa-hl-agent", "portfoy-asistani-apikey", "pa-var-api", "pa-mt-bnbrpc", "pa-rh-rpc", "pa-eleven", "pa-spotify", "pa-cyra-gh", "pa-ozel-key"]);
const CACHE = /^(pa-cyrx-cache$|pa-coinimg|pa-tr$|pa-logo-miss|pa-i18n|pa-mt-hist|pa-rialto-lb|pa-transfers|pa-sd-seen|portfoy-asistani-live|portfoy-asistani-primed|portfoy-asistani-v1$)/;
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u => { const a = new Uint8Array(u); let s = ""; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); };
const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
/* v430: derin hafıza (IndexedDB) da şifreli yedeğe girer; sıkıştırma (gzip) dosyayı küçültür */
const DEEP = { open: () => new Promise((ok, no) => { const r = indexedDB.open("pa-cyra-deep", 1); r.onupgradeneeded = () => r.result.createObjectStore("m", { keyPath: "id", autoIncrement: true }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }) };
DEEP.dump = async () => { try { const d = await DEEP.open(); const L = await new Promise((ok, no) => { const q = d.transaction("m").objectStore("m").getAll(); q.onsuccess = () => ok(q.result || []); q.onerror = () => no(q.error); });
  return L.map(({ id, n, ...e }) => e); } catch { return []; } };
DEEP.load = async L => { if (!Array.isArray(L) || !L.length) return 0; const d = await DEEP.open();
  const have = await new Promise((ok, no) => { const q = d.transaction("m").objectStore("m").getAll(); q.onsuccess = () => ok(q.result || []); q.onerror = () => no(q.error); });
  const key = e => e.k + "|" + (e.r || "") + "|" + e.t + "|" + String(e.x) /* metnin tamamı: sonu farklı kayıt tekrar sayılmasın */, seen = new Set(have.map(key)), add = L.filter(e => e && e.x && !seen.has(key(e)));
  await new Promise((ok, no) => { const t = d.transaction("m", "readwrite"), s = t.objectStore("m"); add.forEach(({ id, n, ...e }) => s.add(e)); t.oncomplete = ok; t.onerror = () => no(t.error); }); return add.length; };
const zip = async u8 => { if (!window.CompressionStream) return null; return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()); };
const unzip = async u8 => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
PA.cyraDeepIO = DEEP; PA.bkZip = zip; PA.bkUnzip = unzip;
async function key(pw, salt) {
  const base = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
function collect() {
  try { PA.cyraSaveNow?.(); } catch { }   /* v521: bekleyen yardımcı kaydı önce yazılır */
  const ls = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i);
    if (!k || SECRET.has(k) || CACHE.test(k) || !/^(pa-|portfoy-asistani)/.test(k)) continue;
    const v = localStorage.getItem(k); if (v != null) ls[k] = v; }   /* v913: büyüyen yardımcı kaydı (>3 MB) sessizce yedek dışı kalıyordu */
  PA.save?.(); ls["portfoy-asistani-v2"] = localStorage.getItem("portfoy-asistani-v2") || JSON.stringify(PA.S);
  return { app: "cybernetic", t: Date.now(), ls };
}
async function encrypt(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const o = collect(); o.deep = await DEEP.dump(); let pt = te.encode(JSON.stringify(o)), z = 0; try { const c = await zip(pt); if (c) { pt = c; z = 1; } } catch { }
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(pw, salt), pt);
  return { cyb: 1, ...(z ? { z: 1 } : {}), deep: o.deep.length, kdf: "pbkdf2-sha256-310000", salt: b64(salt), iv: b64(iv), ct: b64(ct), t: new Date().toISOString().slice(0, 10) };
}
async function decrypt(f, pw) {
  let pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: ub64(f.iv) }, await key(pw, ub64(f.salt)), ub64(f.ct)));
  if (f.z) pt = await unzip(pt); return JSON.parse(td.decode(pt));
}
async function restore(d, pw) {
  if (!d?.ls?.["portfoy-asistani-v2"]) throw new Error("yedekte ana veri yok");
  /* unutulanların izi (yalnız özet sayılar) yedekle ezilmez, birleşir: silinen kayıt eski yedekten geri gelmesin */
  for (const U of new Set([...Object.keys(d.ls), ...Object.keys(localStorage)].filter(k => /^pa-[a-z]+-unut$/.test(k)))) { const oku = s => { try { return JSON.parse(s)?.h || []; } catch { return []; } }, L = [...new Set([...oku(d.ls[U]), ...oku(localStorage.getItem(U))])]; if (L.length) d.ls[U] = JSON.stringify({ h: L.slice(-4000) }); }
  for (const [k, v] of Object.entries(d.ls)) if (/^(pa-|portfoy-asistani)/.test(k) && !SECRET.has(k) && typeof v === "string") localStorage.setItem(k, v);
  /* v549: sayfa yenilenene kadar açık modüller geri yüklenen kayıtların üzerine eski veriyi yazmasın */
  window.__cyraNoSave = 1; const keep = new Set(Object.keys(d.ls)), set0 = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, x) { if (this === localStorage && keep.has(k)) return; return set0.call(this, k, x); };
  let dn = 0; try { dn = await DEEP.load(d.deep); } catch { }
  try { await PA.bkRestoreExtra?.(d, pw); } catch { }   /* v549: gizli modül (görseller, toplantı arşivi) */
  PA.toast?.("Yedek geri yüklendi" + (dn ? ` (derin hafıza ${dn} kayıt)` : "") + ", uygulama yenileniyor…"); setTimeout(() => location.reload(), 900);
}
const askPw = (msg, check) => { const pw = prompt(msg); if (pw == null) return null; if (check && pw.length < 10) { alert("Parola en az 10 karakter olmalı (depoya konacak dosya bu parolayla korunur)."); return null; } return pw; };
function download(obj) {
  const b = new Blob([JSON.stringify(obj)], { type: "application/json" }); const a = document.createElement("a");
  a.href = URL.createObjectURL(b); a.download = "yedek.json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function fromFile(file) {
  const f = JSON.parse(await file.text());
  if (f.cyb) { const pw = askPw("Yedeğin parolası:"); if (pw == null) return; await restore(await decrypt(f, pw), pw); }
  else throw new Error("şifreli Cybernetic yedeği değil (eski JSON için 'İçe aktar'ı kullan)");
}
async function privateRepo() {
  const api = PA.cyraSafe;
  if (!PA.isOwner() || !api?.hasRepo()) throw Error("Önce sahip anahtarı ve özel depo bağlantısı gerekli.");
  await api.checkPrivate();
  return api;
}
async function fromRepo() {
  const api = await privateRepo();
  if (PA.bkAutoRestore && await PA.bkAutoRestore()) return;   /* v549: otomatik klasörlü yedek (yedek/oto.json) */
  const f = JSON.parse(await (await api.ghRaw("yedek/yedek.json")).text());
  if (!f?.cyb) throw new Error("depoda yedek bulunamadı (yedek/yedek.json)");
  const pw = askPw(`Depodaki yedek (${f.t || "?"}) bulundu. Parolası:`); if (pw == null) return; await restore(await decrypt(f, pw), pw);
}
PA.bkRules = { SECRET, CACHE }; PA.bkCollect = collect; PA.bkDecrypt = decrypt; PA.bkRestore = restore; PA.bkKey = key;
function mount() {
  const host = $("#expOut"); if (!host || $("#bkBox")) return;
  host.insertAdjacentHTML("afterend", `<div id="bkBox" class="mt"><h3>Şifreli tam yedek</h3>
    <p class="sub">Portföy, cüzdanlar, airdroplar, bot ayarları, Metric/Rialto kayıtları, yerel hafıza kayıtları ve diğer ayarlar tek dosyada (sıkıştırılmış), senin parolanla şifreli. Parola olmadan kimse okuyamaz; yalnızca doğrulanmış özel depoya (<code>yedek/yedek.json</code>) konabilir. İşlem anahtarı, Claude/Variational API anahtarları ve kendi RPC adreslerin yedeğe <b>girmez</b>; yeniden kurulumdan sonra bunları yeniden gir.</p>
    <div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn" id="bkSave">Şifreli yedek indir</button>
      <label class="btn" style="margin:0;cursor:pointer">Yedek dosyasından geri yükle<input type="file" id="bkFile" accept="application/json" hidden></label>
      <button class="btn" id="bkRepo">Özel depodan geri yükle</button></div>
    <p class="sub" id="bkMsg"></p><div id="bkAuto"></div></div>`);
  try { PA.bkAutoMount?.(); } catch { }
  const msg = t => { const m = $("#bkMsg"); if (m) m.textContent = t; };
  let last = null;
  $("#bkSave").onclick = async () => { const pw = askPw("Yedek parolası (en az 10 karakter; unutma, kurtarılamaz):", true); if (pw == null) return;
    if (askPw("Parolayı tekrar yaz:") !== pw) return alert("Parolalar aynı değil.");
    msg("Şifreleniyor…");
    try { const f = await encrypt(pw); last = JSON.stringify(f); showOut(); }
    catch (e) { msg("Yedek alınamadı: " + (e && e.message || e)); } };

  function showOut() {
    const url = URL.createObjectURL(new Blob([last], { type: "application/json" }));
    const box = $("#bkOut") || (() => { $("#bkBox").insertAdjacentHTML("beforeend", '<div id="bkOut" class="mt"></div>'); return $("#bkOut"); })();
    box.innerHTML = `<p class="sub">Şifreli yedek hazır (${Math.round(last.length / 1024)} KB). Kaydetmek için birini seç:</p>
      <div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn" id="bkShare">Paylaş / Dosyalara kaydet</button>
      <a class="btn" id="bkDl" href="${url}" download="yedek.json">İndir</a>
      <button class="btn" id="bkCopy">Metni kopyala</button>
      <button class="btn" id="bkPrivate">Özel depoya kaydet</button></div>
      <p class="sub">Özel depo için önce sahip anahtarını ve özel depo bağlantısını kur. Anahtar yedeklenmez.</p>
      <textarea id="bkTxt" readonly style="width:100%;min-height:70px;font-family:var(--mono);font-size:11px"></textarea>`;
    $("#bkPrivate").onclick = async e => {
      const btn = e.currentTarget; btn.disabled = true;
      try {
        const api = await privateRepo();
        const path = "yedek/yedek.json";
        if (!confirm(api.repo() + " özel deposunda şifreli tam yedeği güncelle?")) return;
        const data = b64(new TextEncoder().encode(last));
        await api.ghPut(path, data, "Şifreli tam yedeği güncelle");
        if ((await (await api.ghRaw(path)).text()) !== last) throw Error("Doğrulama başarısız");
        msg("Özel depoya kaydedildi ve doğrulandı.");
      } catch (err) { msg(err.message); } finally { btn.disabled = false; }
    };
    $("#bkTxt").value = last.length > 200000 ? last.slice(0, 2000) + " … (tamamı için 'Metni kopyala')" : last;
    msg("");
    $("#bkShare").onclick = async () => { try { const file = new File([last], "yedek.json", { type: "application/json" });
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Cybernetic yedek" });
        else { $("#bkDl").click(); } } catch (e) { if (e.name !== "AbortError") msg("Paylaşılamadı: " + e.message + " — 'İndir' ya da 'Metni kopyala'yı dene."); } };
    $("#bkCopy").onclick = async () => { try { await navigator.clipboard.writeText(last); msg("Şifreli metin kopyalandı. Özel tut."); }
      catch { const t = $("#bkTxt"); t.value = last; t.focus(); t.select(); try { document.execCommand("copy"); msg("Kopyalandı."); } catch { msg("Kopyalanamadı; kutudaki metni elle seç."); } } };
  }
  $("#bkFile").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; try { await fromFile(f); } catch (er) { msg("Geri yüklenemedi: " + (er.name === "OperationError" ? "parola yanlış" : er.message)); } };
  $("#bkRepo").onclick = async () => { msg("Depodaki yedek aranıyor…"); try { await fromRepo(); } catch (er) { msg("Geri yüklenemedi: " + (er.name === "OperationError" ? "parola yanlış" : er.message)); } };
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
setTimeout(mount, 1500);
})();
