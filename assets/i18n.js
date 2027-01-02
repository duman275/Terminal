/* Quantico – dil seçenekleri. Uygulama Türkçe yazılır; başka dil seçilince ekrandaki tüm metinler
   otomatik çevrilir (Google Çeviri), sonuçlar cihazda önbelleğe alınır. Sayılar çeviriye gönderilmez:
   "{0}" yer tutucularıyla şablon çevrilir, sayılar geri yerleştirilir; canlı değişen değerler yeni istek üretmez.
   Uzun metinler cümlelere bölünür; başarısız istekler önbelleğe yazılmaz, sonra yeniden denenir. */
"use strict";
(() => {
const LANGS = [["tr", "Türkçe"], ["en", "English"], ["de", "Deutsch"], ["es", "Español"], ["fr", "Français"], ["it", "Italiano"], ["pt", "Português"], ["nl", "Nederlands"],
  ["pl", "Polski"], ["ru", "Русский"], ["uk", "Українська"], ["az", "Azərbaycanca"], ["ar", "العربية"], ["fa", "فارسی"], ["hi", "हिन्दी"], ["id", "Bahasa Indonesia"],
  ["vi", "Tiếng Việt"], ["zh-CN", "中文"], ["ja", "日本語"], ["ko", "한국어"]];
const TV = { tr: "tr", en: "en", de: "de_DE", es: "es", fr: "fr", it: "it", pt: "br", nl: "nl_NL", pl: "pl", ru: "ru", uk: "ru", az: "tr", ar: "ar_AE", fa: "fa_IR", hi: "in", id: "id", vi: "vi_VN", "zh-CN": "zh_CN", ja: "ja", ko: "kr" };
const KEY = "portfoy-asistani-v2";
let lang = "tr"; try { lang = (JSON.parse(localStorage.getItem(KEY) || "{}").settings || {}).lang || "tr"; } catch { }
PA.lang = () => lang; PA.tvLocale = () => TV[lang] || "en";
function fill() {
  document.querySelectorAll("select[data-lang]").forEach(s => { if (!s.options.length) s.innerHTML = LANGS.map(([k, n]) => `<option value="${k}">${n}</option>`).join(""); s.value = lang; });
}
document.addEventListener("change", e => { const s = e.target.closest?.("select[data-lang]"); if (!s) return;
  try { const d = JSON.parse(localStorage.getItem(KEY) || "{}"); d.settings = { ...(d.settings || {}), lang: s.value }; localStorage.setItem(KEY, JSON.stringify(d)); } catch { }
  if (PA.S?.settings) { PA.S.settings.lang = s.value; PA.save(); }
  location.reload(); });
document.addEventListener("DOMContentLoaded", fill); setTimeout(fill, 0);
// eski (bozuk girişler içerebilen) önbellekleri temizle
try { Object.keys(localStorage).filter(k => k.startsWith("pa-i18n-")).forEach(k => localStorage.removeItem(k)); } catch { }
if (lang === "tr") return;

document.documentElement.lang = lang;
const CK = "pa-i18n3-" + lang; let cache = {}; try { cache = JSON.parse(localStorage.getItem(CK) || "{}"); } catch { }
let dirty = 0; const persist = () => { if (dirty++ === 0) setTimeout(() => { dirty = 0; try { const k = Object.keys(cache); if (k.length > 8000) k.slice(0, k.length - 6500).forEach(x => delete cache[x]); localStorage.setItem(CK, JSON.stringify(cache)); } catch { } }, 2000); };
const NUM = /[-+−]?[$₺€]?\d[\d.,:]*%?/g;
const SKIP = new Set(["SCRIPT", "STYLE", "CODE", "PRE", "TEXTAREA", "NOSCRIPT"]);
const hasWords = t => /[a-zçğıöşüâîû]{2,}/i.test(t) && /[a-zçğıöşü]/.test(t);
const tpl = t => { const nums = []; const s = t.replace(NUM, m => { nums.push(m); return "{" + (nums.length - 1) + "}"; }); return [s, nums]; };
const put = (s, nums) => s.replace(/\{\s*(\d+)\s*\}/g, (m, i) => nums[+i] ?? m);
const split = t => t.length <= 450 ? [t] : t.match(/[^.!?…]+(?:[.!?…]+["')\]]*\s*|$)/g)?.filter(Boolean) || [t];
/* Metni çevirir: hazırsa sonucu döndürür; değilse eksik parçaları kuyruğa koyar, hazır olunca cb'yi çağırır ve null döner. */
function tr(t, cb) {
  const parts = split(t); const res = []; let miss = 0;
  for (const p of parts) { const lead = p.match(/^\s*/)[0], trail = p.match(/\s*$/)[0], core = p.trim();
    if (!core || !hasWords(core)) { res.push(p); continue; }
    const [s, nums] = tpl(core); const c = cache[s];
    if (c != null) res.push(lead + put(c, nums) + trail); else { miss++; queue(s, cb); } }
  return miss ? null : res.join("");
}
const outv = new WeakMap();
function skipEl(el) { for (let e = el; e && e !== document.body; e = e.parentElement) { if (SKIP.has(e.tagName) || e.classList?.contains("notranslate") || e.isContentEditable || e.getAttribute?.("translate") === "no") return true; } return false; }
function handleText(n) {
  const v = n.nodeValue; if (!v || v === outv.get(n)) return; const t = v.trim(); if (t.length < 2 || !hasWords(t)) return;
  if (n.parentElement && skipEl(n.parentElement)) return;
  const done = o => { outv.set(n, o); n.nodeValue = o; };
  const o = tr(t, () => { if (n.nodeValue !== v) return; const r = tr(t, () => { }); if (r != null) done(v.replace(t, r)); });
  if (o != null) done(v.replace(t, o));
}
const ATTR = ["placeholder", "title", "aria-label"];
function handleAttrs(el) {
  if (el.closest?.(".notranslate")) return;
  for (const a of ATTR) { const v = el.getAttribute(a); if (!v || v === el["_i18n_" + a] || !hasWords(v)) continue;
    const set = r => { el["_i18n_" + a] = r; el.setAttribute(a, r); };
    const o = tr(v, () => { if (el.getAttribute(a) !== v) return; const r = tr(v, () => { }); if (r != null) set(r); }); if (o != null) set(o); }
}
function walk(root) {
  if (root.nodeType === 3) return handleText(root); if (root.nodeType !== 1 || SKIP.has(root.tagName) || root.classList?.contains("notranslate")) return;
  handleAttrs(root); root.querySelectorAll?.("[placeholder],[title],[aria-label]").forEach(handleAttrs);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; const list = []; while ((n = w.nextNode())) list.push(n); list.forEach(handleText);
}
// toplu istek
const pend = new Map(); let timer = 0, busy = 0, fails = 0;
function queue(s, cb) { if (!pend.has(s)) pend.set(s, new Set()); pend.get(s).add(cb); if (!timer) timer = setTimeout(flush, 100); }
async function req(batch) {
  const u = "https://translate.googleapis.com/translate_a/t?client=gtx&sl=tr&tl=" + encodeURIComponent(lang) + "&" + batch.map(s => "q=" + encodeURIComponent(s)).join("&");
  const r = await fetch(u); if (!r.ok) throw new Error(r.status); let d = await r.json();
  if (batch.length === 1) d = [Array.isArray(d) ? d[0] : d]; return d.map(x => Array.isArray(x) ? x[0] : x);
}
async function req1(s) {   // yedek uç nokta (tek metin)
  const u = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=tr&tl=" + encodeURIComponent(lang) + "&dt=t&q=" + encodeURIComponent(s);
  const r = await fetch(u); if (!r.ok) throw new Error(r.status); const d = await r.json(); return (d[0] || []).map(x => x[0]).join("");
}
async function flush() {
  timer = 0; if (busy >= 3) { timer = setTimeout(flush, 250); return; }
  const batch = []; let len = 0;
  for (const s of pend.keys()) { if (s in cache) { run(s); continue; } const l = encodeURIComponent(s).length + 3; if (batch.length && len + l > 3000) break; batch.push(s); len += l; if (batch.length >= 50) break; }
  if (!batch.length) return; busy++;
  try {
    let out; try { out = await req(batch); } catch (e) { if (batch.length > 1 && !/429/.test(e.message)) out = await Promise.all(batch.map(req1)); else throw e; }
    batch.forEach((s, i) => { const o = typeof out[i] === "string" ? out[i] : null; if (o == null) return;
      const need = (s.match(/\{\d+\}/g) || []).length, got = (o.match(/\{\s*\d+\s*\}/g) || []).length;
      cache[s] = need === got ? o : s; run(s); });
    persist(); fails = 0;
  } catch { fails++; }   // başarısızlık önbelleğe yazılmaz; bekleyip yeniden denenir
  busy--; if (pend.size) timer = setTimeout(flush, fails ? Math.min(60000, 1000 * 2 ** fails) : 40);
}
function run(s) { const cbs = pend.get(s); pend.delete(s); (cbs || []).forEach(f => { try { f(); } catch { } }); }
// tarayıcı pencereleri (alert/confirm/prompt): önbellekte varsa çevrilmiş metin
for (const f of ["alert", "confirm", "prompt"]) { const o = window[f].bind(window); window[f] = (m, ...a) => { const r = typeof m === "string" ? tr(m, () => { }) : null; return o(r ?? m, ...a); }; }
// gözlemci
const mo = new MutationObserver(ms => { for (const m of ms) { if (m.type === "characterData") handleText(m.target); else if (m.type === "attributes") handleAttrs(m.target); else m.addedNodes.forEach(walk); } });
function start() { walk(document.body); mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR }); }
if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
// gizli kalan sekmeler de önceden çevrilsin: periyodik tam tarama (önbellekten, ucuz)
setInterval(() => { if (!document.hidden) walk(document.body); }, 15000);
})();
