/* Cybernetic – şifreli tam yedek (Ayarlar → Veri).
   Ana durum (portfoy-asistani-v2) + bu cihazdaki diğer ayar/kayıtlar (bot, Metric, Rialto, izleme…) tek dosyada,
   kullanıcının parolasıyla şifreli (PBKDF2-SHA256 310k + AES-GCM). Şifreli dosya depoya (yedek/yedek.json) konabilir;
   parola olmadan okunamaz. Gizli anahtarlar ASLA yedeğe girmez: işlem anahtarı, Claude API anahtarı, Variational API
   anahtarı, kendi RPC adresleri (anahtar içerebilir). Önbellekler de alınmaz (yeniden oluşur). */
"use strict";
(() => {
const { $ } = PA;
const SECRET = new Set(["pa-hl-agent", "portfoy-asistani-apikey", "pa-var-api", "pa-mt-bnbrpc", "pa-rh-rpc"]);
const CACHE = /^(pa-coinimg|pa-tr$|pa-logo-miss|pa-i18n|pa-mt-hist|pa-rialto-lb|pa-transfers|pa-sd-seen|portfoy-asistani-live|portfoy-asistani-primed|portfoy-asistani-v1$)/;
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function key(pw, salt) {
  const base = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
function collect() {
  const ls = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i);
    if (!k || SECRET.has(k) || CACHE.test(k) || !/^(pa-|portfoy-asistani)/.test(k)) continue;
    const v = localStorage.getItem(k); if (v != null && v.length < 3e6) ls[k] = v; }
  PA.save?.(); ls["portfoy-asistani-v2"] = localStorage.getItem("portfoy-asistani-v2") || JSON.stringify(PA.S);
  return { app: "cybernetic", t: Date.now(), ls };
}
async function encrypt(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(pw, salt), te.encode(JSON.stringify(collect())));
  return { cyb: 1, kdf: "pbkdf2-sha256-310000", salt: b64(salt), iv: b64(iv), ct: b64(ct), t: new Date().toISOString().slice(0, 10) };
}
async function decrypt(f, pw) {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: ub64(f.iv) }, await key(pw, ub64(f.salt)), ub64(f.ct));
  return JSON.parse(td.decode(pt));
}
function restore(d) {
  if (!d?.ls?.["portfoy-asistani-v2"]) throw new Error("yedekte ana veri yok");
  for (const [k, v] of Object.entries(d.ls)) if (!SECRET.has(k) && typeof v === "string") localStorage.setItem(k, v);
  PA.toast?.("Yedek geri yüklendi, uygulama yenileniyor…"); setTimeout(() => location.reload(), 900);
}
const askPw = (msg, check) => { const pw = prompt(msg); if (pw == null) return null; if (check && pw.length < 10) { alert("Parola en az 10 karakter olmalı (depoya konacak dosya bu parolayla korunur)."); return null; } return pw; };
function download(obj) {
  const b = new Blob([JSON.stringify(obj)], { type: "application/json" }); const a = document.createElement("a");
  a.href = URL.createObjectURL(b); a.download = "yedek.json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function fromFile(file) {
  const f = JSON.parse(await file.text());
  if (f.cyb) { const pw = askPw("Yedeğin parolası:"); if (pw == null) return; restore(await decrypt(f, pw)); }
  else throw new Error("şifreli Cybernetic yedeği değil (eski JSON için 'İçe aktar'ı kullan)");
}
async function fromRepo() {
  const base = PA.GH_REPO ? `https://raw.githubusercontent.com/${PA.GH_REPO}/main/` : "";
  let f = null; for (const u of [base && base + "yedek/yedek.json", "yedek/yedek.json"].filter(Boolean)) { try { const r = await fetch(u + "?t=" + Date.now(), { cache: "no-store" }); if (r.ok) { f = await r.json(); break; } } catch { } }
  if (!f?.cyb) throw new Error("depoda yedek bulunamadı (yedek/yedek.json)");
  const pw = askPw(`Depodaki yedek (${f.t || "?"}) bulundu. Parolası:`); if (pw == null) return; restore(await decrypt(f, pw));
}
function mount() {
  const host = $("#expOut"); if (!host || $("#bkBox")) return;
  host.insertAdjacentHTML("afterend", `<div id="bkBox" class="mt"><h3>Şifreli tam yedek</h3>
    <p class="sub">Portföy, cüzdanlar, airdroplar, bot ayarları, Metric/Rialto kayıtları ve diğer ayarlar tek dosyada, senin parolanla şifreli. Parola olmadan kimse okuyamaz; bu yüzden depoya (<code>yedek/yedek.json</code>) konabilir. İşlem anahtarı, Claude/Variational API anahtarları ve kendi RPC adreslerin yedeğe <b>girmez</b>; yeniden kurulumdan sonra bunları yeniden gir.</p>
    <div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn" id="bkSave">Şifreli yedek indir</button>
      <label class="btn" style="margin:0;cursor:pointer">Yedek dosyasından geri yükle<input type="file" id="bkFile" accept="application/json" hidden></label>
      <button class="btn" id="bkRepo">Depodaki yedekten geri yükle</button></div>
    <p class="sub" id="bkMsg"></p></div>`);
  const msg = t => { const m = $("#bkMsg"); if (m) m.textContent = t; };
  $("#bkSave").onclick = async () => { const pw = askPw("Yedek parolası (en az 10 karakter; unutma, kurtarılamaz):", true); if (pw == null) return;
    if (askPw("Parolayı tekrar yaz:") !== pw) return alert("Parolalar aynı değil.");
    try { const f = await encrypt(pw); download(f); msg(`yedek.json indirildi (${Math.round(JSON.stringify(f).length / 1024)} KB). Depoya koymak için: github.com/${PA.GH_REPO || "duman275/Terminal"} → Add file → Upload files → klasör "yedek", dosya adı yedek.json.`); }
    catch (e) { msg("Yedek alınamadı: " + e.message); } };
  $("#bkFile").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; try { await fromFile(f); } catch (er) { msg("Geri yüklenemedi: " + (er.name === "OperationError" ? "parola yanlış" : er.message)); } };
  $("#bkRepo").onclick = async () => { msg("Depodaki yedek aranıyor…"); try { await fromRepo(); } catch (er) { msg("Geri yüklenemedi: " + (er.name === "OperationError" ? "parola yanlış" : er.message)); } };
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
setTimeout(mount, 1500);
})();
