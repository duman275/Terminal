/* Haber başlıkları/özetleri Türkçeye: PA.trT(metin) önbellekte çevirisi varsa onu, yoksa orijinali döndürür ve çeviri kuyruğuna ekler.
   Çeviri tarayıcıdan Google'ın anahtarsız çeviri adresiyle toplu yapılır (yalnızca herkese açık haber metni gider, kişisel veri gitmez);
   sonuç cihazda önbellekte (pa-tr), çeviri gelince açık sekme yeniden çizilir. Zaten Türkçe olan metne dokunulmaz. */
"use strict";
(function () {
const K = "pa-tr", MAX = 2500;
let C = {}; try { C = JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch { C = {}; }
const h = s => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0).toString(36) + s.length; };
const off = () => { try { return localStorage.getItem("pa-tr-off") === "1"; } catch { return false; } };
/* Türkçe mi? Türkçe harf ya da sık Türkçe kelime varsa çevirme; çok kısa/sayısal metni de çevirme */
const TRW = /\b(ve|bir|ile|için|bu|da|de|olarak|oldu|yüzde|milyon|milyar|borsa|piyasa|faiz|dolar|hisse|fiyat|yükseldi|düştü|açıklandı)\b/i;
const isTr = s => /[çğıöşüÇĞİÖŞÜ]/.test(s) || TRW.test(s);
const want = s => typeof s === "string" && s.length >= 12 && /[a-z]{3,}/i.test(s) && !isTr(s);
let Q = new Map(), busy = false, failUntil = 0, timer = 0, dirty = false, saveT = 0;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { const ks = Object.keys(C); if (ks.length > MAX) for (const k of ks.slice(0, ks.length - MAX)) delete C[k]; localStorage.setItem(K, JSON.stringify(C)); } catch { } }, 1500); };
const clean = s => s.replace(/\s+/g, " ").trim();
PA.trT = (s, max) => { if (!s || off()) return s; s = clean(String(s)); if (max && s.length > max) s = s.slice(0, max); if (!want(s)) return s;
  const k = h(s); const v = C[k]; if (v) return v; if (Date.now() > failUntil && !Q.has(k)) { Q.set(k, s); kick(); } return s; };
/* orijinal metin (üzerine gelince görünür) */
PA.trOrig = s => { if (!s || off()) return ""; const t = clean(String(s)); return C[h(t)] ? t : ""; };
function kick() { if (!timer) timer = setTimeout(run, 400); }
async function gtx(texts) {
  const body = new URLSearchParams({ q: texts.join("\n") });
  const r = await fetch("https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=tr&dt=t", { method: "POST", body, cache: "no-store" });
  if (!r.ok) throw new Error("çeviri " + r.status); const d = await r.json();
  const out = (d?.[0] || []).map(x => x?.[0] || "").join("").split("\n").map(x => x.trim());
  if (out.length !== texts.length) throw new Error("satır sayısı tutmadı"); return out; }
async function run() {
  timer = 0; if (busy || !Q.size || Date.now() < failUntil || document.hidden) { if (Q.size && !busy) timer = setTimeout(run, 5000); return; }
  busy = true; const batch = []; let len = 0;
  for (const [k, s] of Q) { if (batch.length && len + s.length > 3500) break; batch.push([k, s.replace(/\n/g, " ")]); len += s.length + 1; if (batch.length >= 40) break; }
  try { let out; try { out = await gtx(batch.map(b => b[1])); }
    catch (e) { if (batch.length === 1) throw e; out = []; for (const b of batch.slice(0, 8)) out.push((await gtx([b[1]]))[0]); batch.length = out.length; }
    batch.forEach(([k], i) => { let t = out[i]; if (t && /\bVariational\b/.test(batch[i][1]) && !/Variational/.test(t)) t = t.replace(/(?:Varyasyonel|Değişken|Değişimsel)(?=\P{L}|$)/iu, "Variational"); if (t) C[k] = t;   /* proje adı çevrilmesin */ Q.delete(k); }); dirty = true; save();
  } catch { failUntil = Date.now() + 10 * 60e3; Q.clear(); }
  busy = false;
  if (dirty) { dirty = false; if (!PA.editing?.()) { PA.renderSoon?.(); PA.sdRender?.(); document.dispatchEvent(new Event("pa-tr")); } }
  if (Q.size) timer = setTimeout(run, 1500);
}
})();
