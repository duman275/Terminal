/* Cybernetic – başlık yazımı (v344–345): tüm sekme adları, sekme/kart/alt başlıklar ve kart içi küçük başlıklar "Piyasa ve Oranlar" düzeninde.
   Her kelime büyük harfle başlar (Türkçe: i → İ); bağlaçlar (ve, ile, veya, ya, de/da, ki, mi…) küçük kalır, başta ya da
   ":" "·" "—" sonrasında büyük olur. Zaten büyük harf/rakam/@/nokta içeren kelimelere (BTC, iPhone, trade.xyz, 24s) dokunulmaz.
   Başlık içindeki ikincil öğeler (.sub, small, .pill, düğme, kod) değiştirilmez. Yalnızca görünen metin değişir; veri değişmez. */
"use strict";
(() => {
const SMALL = new Set(["ve", "ile", "veya", "ya", "da", "de", "ki", "mi", "mı", "mu", "mü", "yahut", "ya da", "vs", "vb", "&"]);
const SEL = "h1,h2,h3,.tabhd,nav#tabs button,#botNav button,#tabSheet button";
const SKIP = "button:not(nav#tabs button):not(#botNav button):not(#tabSheet button),select,input,textarea,code,.sub,small,.pill,.muted,.mono,.seg,.cybdg,[data-notc],#homeLink";
const up1 = w => w.charAt(0).toLocaleUpperCase("tr") + w.slice(1);
const KEEP = new Set(["ntfy", "vs", "x"]);
const capPart = p => { const base = p.replace(/['’].*$/, "").replace(/[^a-zçğıöşü0-9]+$/, "");
  if (!/^[a-zçğıöşü]/.test(p) || KEEP.has(base) || /[0-9@._\\]|[A-ZÇĞİÖŞÜ]/.test(base.slice(1))) return p; return up1(p); };
function tc(s, atStart) {
  let start = atStart;
  return s.replace(/([^\s]+)|(\s+)/g, (tok, word) => {
    if (!word) return tok;
    const pre = word.match(/^[("“'‘«\[]*/)[0], core = word.slice(pre.length);
    const bare = core.replace(/[^a-zçğıöşü]+$/, "").toLocaleLowerCase("tr");
    let out = word;
    if (!(SMALL.has(bare) && !start) && (/^[a-zçğıöşü]/.test(core) || /[a-zçğıöşü][\/-]|[\/-][a-zçğıöşü]/.test(core))) out = pre + core.split(/([\/-])/).map((p, i) => i % 2 ? p : capPart(p)).join("");
    start = /[:·|—–]$/.test(word) || word === "-" || word === "·" || word === "—";
    return out; });
}
const done = new WeakMap();
function fixHead(h) {
  if (h.closest("[data-notc]")) return;
  const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT); let n, first = true, prevEnd = "";
  while ((n = w.nextNode())) { const t = n.data; if (!t.trim()) continue;
    const p = n.parentElement; if (p && p !== h && p.closest(SKIP) && h.contains(p.closest(SKIP))) { first = false; prevEnd = t.trim().slice(-1); continue; }
    if (done.get(n) === t) { first = false; prevEnd = t.trim().slice(-1); continue; }
    const v = tc(t, first || /[:·|—–]/.test(prevEnd)); if (v !== t) n.data = v; done.set(n, v);
    first = false; prevEnd = v.trim().slice(-1); }
}
/* Kart içindeki küçük başlıklar (v345): bir satırı başlatan kalın yazı (<b>/<strong>) ve açılır bölüm başlığı (<summary>);
   yalnızca kısa (≤6 kelime, ≤48 harf) ve cümle işareti (. , ! ? ; % $) içermeyenler. Bağlantılar (haber, kişi adı), liste ve
   paragraf içi etiketler, tablolar ve Cyra sohbeti değişmez. */
const SEL2 = ".card b,.card strong,.card summary";
const NOHD = "a,li,p,table,button,label,#cyra,[data-notc]";
function txtOf(h) { let s = ""; const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { const p = n.parentElement; if (p && p !== h && p.closest(SKIP) && h.contains(p.closest(SKIP))) continue; s += n.data; }
  return s.replace(/\s+/g, " ").trim(); }
function small(h) {
  if (h.closest(NOHD)) return false;
  if (h.tagName !== "SUMMARY") { const par = h.parentElement; if (!par || !/^(DIV|SUMMARY)$/.test(par.tagName)) return false;
    for (let x = h.previousSibling; x; x = x.previousSibling) if (x.nodeType === 1 ? x.textContent.trim() && !x.matches("img,svg,.cimg,.livedot,.dot") : x.data.trim()) return false; }
  const t = txtOf(h); return t.length > 1 && t.length <= 48 && t.split(" ").length <= 6 && !/[.,!?;%$]/.test(t) && /[a-zçğıöşü]/.test(t); }
const pend = new Set(); let tmr = 0;
function flush() { tmr = 0; const hs = new Set();
  for (const x of pend) { const el = x.nodeType === 1 ? x : x.parentElement; if (!el || !el.isConnected) continue;
    const c = el.closest(SEL); if (c) hs.add(c);
    const c2 = el.closest("b,strong,summary"); if (c2 && c2.closest(".card")) hs.add(c2);
    if (x.nodeType === 1 && x.querySelectorAll) { for (const h of x.querySelectorAll(SEL)) hs.add(h); for (const h of x.querySelectorAll(SEL2)) hs.add(h); } }
  pend.clear(); for (const h of hs) { try { if (h.matches(SEL) || small(h)) fixHead(h); } catch { } } }
/* tablo hücreleri ve canlı sayılar başlık değildir: onlara hiç bakılmaz (telefonda yük olmasın) */
const NOT = new Set(["TR", "TD", "TH", "TBODY", "TABLE", "OPTION", "CANVAS", "svg", "path", "IMG", "INPUT", "SELECT"]);
const mo = new MutationObserver(ms => { for (const m of ms) { const t = m.target; if (NOT.has(t.nodeName) || t.nodeName === "TD") continue;
    for (const a of m.addedNodes) { if (a.nodeType === 3) { if (/^H[123]$|^B$|^STRONG$|^SUMMARY$|^BUTTON$|^DIV$/.test(t.nodeName)) pend.add(a); } else if (a.nodeType === 1 && !NOT.has(a.nodeName)) pend.add(a); } }
  if (pend.size && !tmr) tmr = setTimeout(flush, 120); });
function init() { if ((PA.lang?.() || "tr") !== "tr") return; pend.add(document.body); flush(); mo.observe(document.body, { childList: true, subtree: true }); }
if (document.body) init(); else document.addEventListener("DOMContentLoaded", init);
PA.titleCase = tc;
})();
