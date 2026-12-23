/* Kart katlama (bütün sekmeler): başlığa dokununca kart kapanır, yeniden dokununca açılır; "Bölüme git" listesinde hepsini kapat / aç.
   Seçim yalnızca bu cihazda (localStorage "pa-pkat": { "sekme|kart": 1 }). İçerik yeniden çizilince sınıf çizimden hemen sonra geri konur. */
(() => {
const PA = window.PA, KEY = "pa-pkat", YOK = ["cyra", "ela", "asli", "ece", "vega", "ayar"], OZEL = { cyPulse: ".cyp-hd b", kuPanel: ".kuh b", ucPanel: ".uch b" };
let D = {}; try { D = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { }
const bas = c => { if (OZEL[c.id]) return c.querySelector(OZEL[c.id]); const f = c.firstElementChild; return !f ? null : f.matches("h2") ? f : /^(DIV|HEADER)$/.test(f.tagName) ? f.querySelector("h2") : null; };
const ad = h => { let t = ""; for (const n of h.childNodes) if (n.nodeType === 3) t += n.data; return t.toLocaleLowerCase("tr").replace(/[^a-zçğıöşü ]/g, "").replace(/\s+/g, " ").trim().slice(0, 32); };
const kok = () => { const t = PA.curTab?.(); return !t || YOK.includes(t) || PA.views?.[t]?.asistan ? null : [t, document.getElementById("t-" + t)]; };
function kartlar() { const k = kok(); if (!k?.[1]) return []; const R = []; for (const c of k[1].querySelectorAll(".card")) { if (c.tagName === "DETAILS" || c.parentElement.closest(".card")) continue; const h = bas(c), a = h && (c.id || ad(h)); if (a) R.push([c, h, k[0] + "|" + a]); } return R; }
function uygula(c, h, k) { const kap = !!D[k]; if (h.dataset.kat !== k) { h.dataset.kat = k; h.tabIndex = 0; h.setAttribute("role", "button"); } if (h.getAttribute("aria-expanded") !== String(!kap)) h.setAttribute("aria-expanded", String(!kap));
  if (kap && !c.classList.contains("kpl")) { const u = c.firstElementChild, y = u.getBoundingClientRect().bottom - c.getBoundingClientRect().top; c.style.maxHeight = Math.min(130, Math.max(46, Math.round(y + 12))) + "px"; c.classList.add("kpl"); } else if (!kap && c.classList.contains("kpl")) { c.classList.remove("kpl"); c.style.maxHeight = ""; } }
function isaret() { if (document.hidden) return; for (const x of kartlar()) uygula(...x); }
const yaz = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch { } isaret(); };
const cevir = (h, kap) => { if (kap) D[h.dataset.kat] = 1; else delete D[h.dataset.kat]; yaz(); };
document.addEventListener("click", e => { const h = e.target.closest?.("[data-kat]"); if (!h || e.target.closest("button,a,input,select,label")) return; e.stopPropagation(); cevir(h, !D[h.dataset.kat]); }, true);
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("[data-kat]")) { e.preventDefault(); cevir(e.target, !D[e.target.dataset.kat]); } });
PA.katAc = h => { const k = h?.dataset?.kat || h?.closest?.(".kpl")?.querySelector("[data-kat]")?.dataset.kat; if (k && D[k]) { delete D[k]; yaz(); } };
PA.panelAc = id => { if (D["panel|" + id]) { delete D["panel|" + id]; yaz(); } };
PA.katHepsi = kap => { for (const [, , k] of kartlar()) if (kap) D[k] = 1; else delete D[k]; yaz(); scrollTo({ top: 0 }); };
const V = PA.views || {}, sar = t => { const f = V[t]; if (typeof f !== "function" || f._kat || f.asistan) return; const g = V[t] = function (...a) { const r = f.apply(this, a); isaret(); return r; }; g._kat = 1; };
setInterval(() => { for (const t in V) sar(t); isaret(); }, 1000); addEventListener("load", () => setTimeout(isaret, 300));
})();
