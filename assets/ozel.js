/* Quantico – özel analistler. data/ozel.json şifrelidir; Ayarlar'a girilen özel anahtarla yalnızca bu cihazda çözülür.
   Çözülen analistler listeye eklenir, paylaşımları ve günlük özetleri ilgili verilere katılır. Anahtar dışa aktarılan yedeğe girmez. */
"use strict";
(() => {
const { $, M } = PA;
const LK = "pa-ozel-key";
const getKey = () => { try { return localStorage.getItem(LK) || ""; } catch { return ""; } };
let P = null, status = "";
/* özel anahtar doğruysa bu cihaz sahibin cihazı sayılır (kişisel sekmeler açılır) */
PA.ozelOpen = () => !!P;
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function load() {
  const k = getKey(); if (!k) { P = null; status = ""; return; }
  try {
    const d = await PA.getJSON("data/ozel.json?t=" + Math.floor(Date.now() / 3e5));
    const key = await crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode("quantico-ozel|" + k)), "AES-GCM", false, ["decrypt"]);
    P = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(d.iv) }, key, b64(d.ct))));
    status = `Açık: ${P.analysts?.length || 0} özel analist, ${P.posts?.length || 0} paylaşım`;
  } catch { P = null; status = "Anahtar çözmedi (yanlış anahtar ya da veri henüz yok)"; }
}
function merge() {
  if (!P) return false; let ch = false;
  const S = PA.S; S.settings.ozelAdded = S.settings.ozelAdded || [];
  for (const a of P.analysts || []) if (!S.analysts.some(x => x.id === a.id) && !S.settings.ozelAdded.includes(a.id)) {
    S.analysts.push({ ...a, stance: null, note: "", source: "", updated: "", track: [] }); S.settings.ozelAdded.push(a.id); ch = true; }
  if (ch) PA.save();
  const dd = (arr, add, k = x => x.id || x.url) => { const seen = new Set(arr.map(k)); let n = 0; for (const x of add || []) if (!seen.has(k(x))) { arr.push(x); n++; } return n; };
  if (M.xfeed && M.xfeed._oz !== P) { M.xfeed.posts = M.xfeed.posts || []; dd(M.xfeed.posts, P.posts); M.xfeed.posts.sort((a, b) => String(b.date).localeCompare(String(a.date))); M.xfeed._oz = P; ch = true; }
  if (M.intel && M.intel._oz !== P) { const I = P.intel || {};
    M.intel.analysts = M.intel.analysts || []; dd(M.intel.analysts, I.analysts, x => x.id);
    M.intel.trackRecord = M.intel.trackRecord || []; dd(M.intel.trackRecord, I.trackRecord, x => x.analyst + "|" + x.date + "|" + x.call);
    M.intel.xPosts = M.intel.xPosts || []; dd(M.intel.xPosts, I.xPosts, x => x.url || x.handle + x.date);
    M.intel._oz = P; ch = true; }
  return ch;
}
function ui() {
  const box = $("#ozelBox"); if (!box || box.dataset.done) { if (box) $("#ozelSt").textContent = status; return; } box.dataset.done = 1;
  box.innerHTML = `<div class="row" style="flex-wrap:wrap;gap:6px"><input id="ozelKey" style="flex:1;min-width:150px" type="password" autocomplete="off" placeholder="Özel anahtar" value="${getKey() ? "••••••••" : ""}"><button class="btn" id="ozelSave">Kaydet</button>${getKey() ? '<button class="btn" id="ozelShow">Göster</button><button class="btn" id="ozelCopy">Kopyala</button><button class="btn" id="ozelDel">Kaldır</button>' : ""}</div>
    <p class="sub" id="ozelSt">${status}</p>`;
}
document.addEventListener("click", async e => {
  if (e.target.closest("#ozelSave")) { const v = $("#ozelKey").value.trim(); if (!v || v.startsWith("•")) return; try { localStorage.setItem(LK, v); } catch { }
    await load(); merge(); if (P) { PA.S.settings.owner = true; PA.save(); } const b = $("#ozelBox"); if (b) delete b.dataset.done; ui(); PA.applyMode?.(); PA.renderModeBox?.(); PA.toast?.(P ? "Özel analistler ve kişisel sekmeler açıldı" : "Anahtar çözmedi"); PA.renderSoon?.(); }
  /* v386: anahtarı yalnızca bu cihazda göster/kopyala (GitHub OZEL_ANAHTAR'a aynısını koymak için); 30 sn sonra yeniden gizlenir */
  if (e.target.closest("#ozelShow")) { const i = $("#ozelKey"), k = getKey(); if (!i || !k) return; if (i.type === "password") { i.type = "text"; i.value = k; e.target.textContent = "Gizle"; clearTimeout(PA._ozT); PA._ozT = setTimeout(() => { i.type = "password"; i.value = "••••••••"; const b = $("#ozelShow"); if (b) b.textContent = "Göster"; }, 30e3); } else { i.type = "password"; i.value = "••••••••"; e.target.textContent = "Göster"; } return; }
  if (e.target.closest("#ozelCopy")) { const k = getKey(); if (!k) return; try { await navigator.clipboard.writeText(k); PA.toast?.("Özel anahtar kopyalandı"); } catch { PA.toast?.("Kopyalanamadı; Göster'e basıp elle seç"); } return; }
  if (e.target.closest("#ozelDel")) { try { localStorage.removeItem(LK); } catch { } P = null; status = ""; PA.applyMode?.(); const b = $("#ozelBox"); if (b) delete b.dataset.done; ui(); PA.toast?.("Özel anahtar kaldırıldı"); }
});
let last = 0;
setInterval(async () => {
  if (!getKey()) return; if (Date.now() - last > (P ? 10 : 2) * 60e3) {   /* v521: anahtar çözmezse 3 sn'de bir değil 2 dk'da bir yeniden dener (kayıt anında load() zaten hemen çalışır) */ last = Date.now(); await load(); if (P && PA.S.settings.owner !== true) { PA.S.settings.owner = true; PA.save(); PA.applyMode?.(); } }
  if (merge()) PA.renderSoon?.(); ui();
}, 3000);
const base = PA.views.ayar; if (base) PA.views.ayar = () => { base(); ui(); };
})();
