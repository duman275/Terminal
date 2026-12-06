/* Quantico – görünüm modu (Sade / Pro) ve Panel kart seçimi.
   Sade: 6 ana sekme + "Daha fazla", Panel'de 4 kart, üstteki açıklama satırı gizli.
   Pro: her şey açık. Seçimler yalnızca bu cihazda (localStorage) durur, depoya gitmez. */
"use strict";
(() => {
const { $, $$, S, esc } = PA;
const CORE = ["panel", "canli", "kars", "portfoy", "cuzdan", "bot", "haber", "ayar"];
/* Panel kartları: anahtar → [başlık, öğeyi bulan seçici, Sade'de varsayılan açık mı] */
const CARDS = [
  ["pos", "Pozisyonlarım", "#hlPos", true],
  ["sd", "Son dakika", "#sdBox", true],
  ["strat", "Strateji önerileri", "#st-panel", false],
  ["kpi", "Özet göstergeler", "#kpis", false],
  ["intel", "Claude günlük özeti", "#intelCard", false],
  ["fc", "BTC öngörü karşılaştırması", "#fcPanel", false],
  ["btc", "Bitcoin grafiği", "#btcChart", true],
  ["sig", "Piyasa sinyalleri", "#signals", false],
  ["cons", "Görüş özeti", "#consensus", false],
  ["alloc", "Portföy dağılımı", "#allocMini", true],
];
const node = sel => { const e = $(sel); if (!e) return null; return e.classList.contains("card") || e.classList.contains("grid") || e.classList.contains("stwrap") || e.parentElement?.id === "t-panel" ? e : e.closest(".card") || e; };
const mode = () => S.settings.mode === "pro" ? "pro" : "sade";
const shown = k => { const o = S.settings.pcShow?.[mode()]?.[k]; if (o != null) return !!o; return mode() === "pro" || !!CARDS.find(c => c[0] === k)?.[3]; };

function apply() {
  const r = document.documentElement; r.dataset.mode = mode();
  for (const [k, , sel] of CARDS) { const n = node(sel); if (n) n.classList.toggle("pc-off", !shown(k)); }
  /* bir satırdaki iki kartın ikisi de gizliyse boş satır boşluğu kalmasın */
  $$("#t-panel > .grid:not(#kpis)").forEach(g => g.classList.toggle("pc-off", [...g.children].every(c => c.classList.contains("pc-off"))));
  const nav = $("#tabs"); if (!nav) return;
  const hid = hidden(); $$("#tabs button[data-t]").forEach(b => { b.classList.toggle("core", CORE.includes(b.dataset.t)); b.classList.toggle("tabhid", hid.includes(b.dataset.t)); });
  if (hid.includes(PA.curTab?.())) setTimeout(() => PA.go?.("panel"), 0);
  let more = $("#tabsMore");
  if (!more) { more = document.createElement("button"); more.id = "tabsMore"; more.className = "morebtn"; more.type = "button"; nav.appendChild(more); }
  const n = $$("#tabs button[data-t]").filter(b => !CORE.includes(b.dataset.t) && !hid.includes(b.dataset.t)).length;
  more.textContent = nav.classList.contains("more") ? "Daha az ▴" : `Daha fazla (${n}) ▾`;
  more.setAttribute("aria-expanded", nav.classList.contains("more") ? "true" : "false");
}
PA.applyMode = apply;

/* uygulama simgesi (logo + sekme simgesi); yalnızca bu cihazda saklanır */
const LOGOS = [["cyb", "Camgöbeği-navi", "png"], ["cyb-tq", "Turkuaz", "png"], ["cyb-bz", "Buz mavisi", "png"], ["cyb-mor", "Mor", "png"], ["cyb-md", "Mürdüm", "png"], ["cyb-zm", "Zümrüt", "png"], ["q-turkuaz", "Turkuaz"], ["q-turkuaz-sade", "Turkuaz, sade"], ["q-indigo", "İndigo"], ["q-indigo-sade", "İndigo, sade"], ["q-eski", "Eski Quantico", "png"]];
const logoSrc = k => "icons/" + k + "." + ((LOGOS.find(l => l[0] === k) || [])[2] || "svg");
const logo = () => LOGOS.some(l => l[0] === S.settings.logo) ? S.settings.logo : "cyb";
function applyLogo() {
  const src = logoSrc(logo()); const im = $("#appLogo"); if (im) im.src = src;
  let fav = document.querySelector('link[rel="icon"][data-secim]');
  if (!fav) { fav = document.createElement("link"); fav.rel = "icon"; fav.dataset.secim = "1"; document.head.prepend(fav); }
  fav.type = src.endsWith(".png") ? "image/png" : "image/svg+xml"; fav.href = src;
  /* ana ekran simgesi: seçilen simgenin uygulama tanımı (manifest) ve iPhone simgesi; telefon bunları uygulama eklenirken/güncellenirken okur */
  const mf = document.querySelector('link[rel="manifest"]'); if (mf) mf.href = "manifest-" + logo() + ".webmanifest";
  const ap = document.querySelector('link[rel="apple-touch-icon"]'); if (ap) ap.href = "icons/" + logo() + "-apple.png";
}
/* gizlenebilir sekmeler (Panel ve Ayarlar hep görünür); seçim yalnızca bu cihazda */
/* kişisel sekmeler: sahip olmayan cihazda hiçbir yoldan görünmez (Ayarlar listesinde de yok) */
const PRIV = ["hype", "spx", "var", "metric", "airdrop"];   /* yalnızca sahibin cihazında görünen sekmeler (yeni kurulumda gizli) */
const owner = () => S.settings.owner === true || !!PA.ozelOpen?.();
const hidden = () => { const h = Array.isArray(S.settings.hideTabs) ? S.settings.hideTabs : []; return owner() ? h : [...new Set([...h, ...PRIV])]; };
PA.tabHidden = t => hidden().includes(t);
const tabList = () => $$("#tabs button[data-t]").map(b => [b.dataset.t, b.textContent.trim()]).filter(([k]) => k !== "panel" && k !== "ayar" && (owner() || !PRIV.includes(k)));
/* Ayarlar → Görünüm kartı */
function renderBox() {
  const el = $("#modeBox"); if (!el) return; const m = mode();
  el.innerHTML = `<h2>Görünüm</h2>
    <div class="seg"><button data-setmode="sade" class="${m === "sade" ? "on" : ""}">Sade</button><button data-setmode="pro" class="${m === "pro" ? "on" : ""}">Pro</button></div>
    <p class="sub">${m === "sade" ? "Sade: 6 ana sekme (diğerleri \"Daha fazla\"da), Panel'de az kart. İlk kez kullananlar için." : "Pro: tüm sekmeler ve tüm Panel kartları."}</p>
    <h3 class="mt">Panelde gösterilecek kartlar <span class="sub">(${m === "sade" ? "Sade" : "Pro"} mod için)</span></h3>
    <div class="pcl">${CARDS.map(([k, t]) => `<label class="pci"><input type="checkbox" data-pc="${k}" ${shown(k) ? "checked" : ""}> ${esc(t)}</label>`).join("")}</div>
    <button class="btn sm mt" data-pcreset>Varsayılana dön</button>
    <h3 class="mt">Sekmeler</h3>
    <div class="pcl">${tabList().map(([k, t]) => `<label class="pci"><input type="checkbox" data-tabshow="${esc(k)}" ${hidden().includes(k) ? "" : "checked"}> ${esc(t)}</label>`).join("")}</div>
    <p class="sub">İşareti kaldırılan sekme bu cihazda gizlenir.</p>
    <h3 class="mt">Uygulama simgesi</h3>
    <div class="logos">${LOGOS.map(([k, t]) => `<button data-logo="${k}" class="${logo() === k ? "on" : ""}" aria-label="${esc(t)}"><img src="${logoSrc(k)}" alt="" width="44" height="44"><span>${esc(t)}</span></button>`).join("")}</div>
    <p class="sub">Logo, sekme simgesi ve ana ekran simgesi seçtiğine göre ayarlanır. Ana ekrandaki simgeyi telefon kendisi günceller: Android'de genellikle uygulamayı birkaç kez açtıktan sonra (bir iki gün sürebilir), iPhone'da ise yalnızca uygulamayı ana ekrandan kaldırıp yeniden ekleyince. Verilerin silinmez.</p>`;
}
PA.renderModeBox = renderBox;

document.addEventListener("click", e => {
  const mb = e.target.closest("#tabsMore"); if (mb) { $("#tabs").classList.toggle("more"); apply(); return; }
  const tb = e.target.closest("#tabs button[data-t]"); if (tb && mode() === "sade" && !CORE.includes(tb.dataset.t)) { /* seçilen ek sekme görünür kalır, liste kapanır */ setTimeout(() => { $("#tabs").classList.remove("more"); apply(); }, 0); }
  const md = e.target.closest("[data-setmode]"); if (md) { S.settings.mode = md.dataset.setmode; PA.save(); $("#tabs")?.classList.remove("more"); apply(); renderBox(); if (mode() === "sade" && !CORE.includes(PA.curTab?.())) PA.go?.("ayar"); return; }
  const lg = e.target.closest("[data-logo]"); if (lg) { S.settings.logo = lg.dataset.logo; PA.save(); applyLogo(); renderBox(); return; }
  if (e.target.closest("[data-pcreset]")) { if (S.settings.pcShow) delete S.settings.pcShow[mode()]; PA.save(); apply(); renderBox(); }
});
document.addEventListener("change", e => {
  const tb = e.target.closest?.("[data-tabshow]"); if (tb) { const k = tb.dataset.tabshow; const h = new Set(hidden()); tb.checked ? h.delete(k) : h.add(k); S.settings.hideTabs = [...h]; PA.save(); apply(); return; }
  const c = e.target.closest?.("[data-pc]"); if (!c) return;
  const p = S.settings.pcShow = S.settings.pcShow || {}; (p[mode()] = p[mode()] || {})[c.dataset.pc] = c.checked; PA.save(); apply();
});
apply(); applyLogo();
/* bilgisayarda yükle düğmesinin adı */
const ib = $("#installBtn"); if (ib && matchMedia("(pointer:fine) and (min-width:900px)").matches) ib.textContent = "Bilgisayara yükle";
/* Ayarlar sekmesi açılınca kutuyu çiz */
new MutationObserver(() => { const a = $("#t-ayar"); if (a && !a.hidden && !$("#modeBox")?.childElementCount) renderBox(); }).observe($("#t-ayar") || document.body, { attributes: true, attributeFilter: ["hidden"] });
renderBox();
})();
