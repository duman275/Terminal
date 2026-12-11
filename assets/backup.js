/* Cybernetic – şifreli tam yedek (Ayarlar → Veri).
   Ana durum (portfoy-asistani-v2) + bu cihazdaki diğer ayar/kayıtlar (bot, Metric, Rialto, izleme…) tek dosyada,
   kullanıcının parolasıyla şifreli (PBKDF2-SHA256 310k + AES-GCM). Şifreli dosya depoya (yedek/yedek.json) konabilir;
   parola olmadan okunamaz. Gizli anahtarlar ASLA yedeğe girmez: işlem anahtarı, Claude API anahtarı, Variational API
   anahtarı, kendi RPC adresleri (anahtar içerebilir). Önbellekler de alınmaz (yeniden oluşur). */
"use strict";
(() => {
const { $ } = PA;
const SECRET = new Set(["pa-hl-agent", "portfoy-asistani-apikey", "pa-var-api", "pa-mt-bnbrpc", "pa-rh-rpc", "pa-eleven", "pa-spotify", "pa-cyra-gh"]);
const CACHE = /^(pa-coinimg|pa-tr$|pa-logo-miss|pa-i18n|pa-mt-hist|pa-rialto-lb|pa-transfers|pa-sd-seen|portfoy-asistani-live|portfoy-asistani-primed|portfoy-asistani-v1$)/;
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u => { const a = new Uint8Array(u); let s = ""; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); };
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
  let last = null;
  $("#bkSave").onclick = async () => { const pw = askPw("Yedek parolası (en az 10 karakter; unutma, kurtarılamaz):", true); if (pw == null) return;
    if (askPw("Parolayı tekrar yaz:") !== pw) return alert("Parolalar aynı değil.");
    msg("Şifreleniyor…");
    try { const f = await encrypt(pw); last = JSON.stringify(f); showOut(); }
    catch (e) { msg("Yedek alınamadı: " + (e && e.message || e)); } };
  const repo = PA.GH_REPO || "duman275/Terminal";
  function showOut() {
    const url = URL.createObjectURL(new Blob([last], { type: "application/json" }));
    const box = $("#bkOut") || (() => { $("#bkBox").insertAdjacentHTML("beforeend", '<div id="bkOut" class="mt"></div>'); return $("#bkOut"); })();
    box.innerHTML = `<p class="sub">Şifreli yedek hazır (${Math.round(last.length / 1024)} KB). Kaydetmek için birini seç:</p>
      <div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn" id="bkShare">Paylaş / Dosyalara kaydet</button>
      <a class="btn" id="bkDl" href="${url}" download="yedek.json">İndir</a>
      <button class="btn" id="bkCopy">Metni kopyala</button>
      <a class="btn" href="https://github.com/${repo}/new/main?filename=yedek/yedek.json" target="_blank" rel="noopener">Depoya yapıştır (GitHub)</a></div>
      <p class="sub">Depoya kaydetmek için: "Metni kopyala" → "Depoya yapıştır" → açılan sayfada metni kutuya yapıştır → "Commit changes". Dosya adı yedek/yedek.json olmalı (zaten yazılı gelir). Varsa önce eski yedek/yedek.json'ı sil ya da düzenle.</p>
      <textarea id="bkTxt" readonly style="width:100%;min-height:70px;font-family:var(--mono);font-size:11px"></textarea>`;
    $("#bkTxt").value = last.length > 200000 ? last.slice(0, 2000) + " … (tamamı için 'Metni kopyala')" : last;
    msg("");
    $("#bkShare").onclick = async () => { try { const file = new File([last], "yedek.json", { type: "application/json" });
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Cybernetic yedek" });
        else { $("#bkDl").click(); } } catch (e) { if (e.name !== "AbortError") msg("Paylaşılamadı: " + e.message + " — 'İndir' ya da 'Metni kopyala'yı dene."); } };
    $("#bkCopy").onclick = async () => { try { await navigator.clipboard.writeText(last); msg("Kopyalandı. Şimdi 'Depoya yapıştır'a bas."); }
      catch { const t = $("#bkTxt"); t.value = last; t.focus(); t.select(); try { document.execCommand("copy"); msg("Kopyalandı."); } catch { msg("Kopyalanamadı; kutudaki metni elle seç."); } } };
  }
  $("#bkFile").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; try { await fromFile(f); } catch (er) { msg("Geri yüklenemedi: " + (er.name === "OperationError" ? "parola yanlış" : er.message)); } };
  $("#bkRepo").onclick = async () => { msg("Depodaki yedek aranıyor…"); try { await fromRepo(); } catch (er) { msg("Geri yüklenemedi: " + (er.name === "OperationError" ? "parola yanlış" : er.message)); } };
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
setTimeout(mount, 1500);
})();
