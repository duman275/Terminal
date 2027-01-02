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
const SHAPES = [["cyk", "Üçlü düğüm (şirket logosu)"], ["cyb", "Möbius"], ["cyh", "Altıgen"], ["cyt", "Möbius üçgen"], ["cys", "Sonsuzluk"]];
const COLORS = [["", "Camgöbeği-navi"], ["-tq", "Turkuaz"], ["-bz", "Buz mavisi"], ["-mor", "Mor"], ["-md", "Mürdüm"], ["-zm", "Zümrüt"]];
const OLD = [["q-turkuaz", "Turkuaz"], ["q-turkuaz-sade", "Turkuaz, sade"], ["q-indigo", "İndigo"], ["q-indigo-sade", "İndigo, sade"], ["q-eski", "Eski Quantico", "png"]];
const LOGOS = [...SHAPES.flatMap(([sh, st]) => COLORS.map(([c, ct]) => [sh + c, st + " · " + ct, "png"])), ...OLD];
/* telefon ana ekran simgesi: logodan ayrı seçilir; varsayılan Üçlü düğüm · Mürdüm */
const HOME0 = "cyk-md";
const home = () => { const h = S.settings.homeIcon; return h === "logo" ? logo() : (LOGOS.some(l => l[0] === h) ? h : HOME0); };
const shapeOf = k => (SHAPES.find(([sh]) => k === sh || k.startsWith(sh + "-")) || [null])[0];
const colorOf = k => { const sh = shapeOf(k); return sh ? k.slice(sh.length) : ""; };
/* renk/şeffaflık ince ayarı: uygulama içindeki logo ve sekme simgesi (ana ekran simgesi seçilen hazır renkte kalır) */
const FX0 = { h: 0, s: 100, b: 100, o: 100 };
const fx = () => ({ ...FX0, ...(S.settings.logoFx || {}) });
const fxCss = f => (f.h ? `hue-rotate(${f.h}deg) ` : "") + (f.s !== 100 ? `saturate(${f.s}%) ` : "") + (f.b !== 100 ? `brightness(${f.b}%) ` : "") + (f.o !== 100 ? `opacity(${f.o}%)` : "");
let favTok = 0;
function fxFav(src, fav) {
  const f = fx(), css = fxCss(f).trim(); if (!css) { fav.href = src; return; }
  const tok = ++favTok, im = new Image();
  im.onload = () => { if (tok !== favTok) return; try { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); if (!("filter" in x)) { fav.href = src; return; } x.filter = css; x.drawImage(im, 0, 0, 64, 64); fav.type = "image/png"; fav.href = c.toDataURL("image/png"); } catch { fav.href = src; } };
  im.onerror = () => { fav.href = src; }; im.src = src;
}
const logoSrc = k => "icons/" + k + "." + ((LOGOS.find(l => l[0] === k) || [])[2] || "svg");
const logo = () => LOGOS.some(l => l[0] === S.settings.logo) ? S.settings.logo : "cyk-md";
function applyLogo() {
  const src = logoSrc(logo()); { const sl = $("#setLogo"); if (sl) { sl.src = src; sl.style.filter = fxCss(fx()).trim(); } }   /* Ayarlar → Görünüm başlığında uygulama logosu */
  const im = $("#appLogo"); if (im) { im.src = src; im.style.filter = fxCss(fx()).trim(); const sh = im.parentNode?.querySelector(".lgsh"); if (sh) { const u = `url("${src}")`; sh.style.webkitMaskImage = u; sh.style.maskImage = u; sh.classList.toggle("on", !!(sh.style.maskImage || sh.style.webkitMaskImage)); }   /* maske yoksa ışık hiç görünmez (logo dışına taşmasın) */ }
  let fav = document.querySelector('link[rel="icon"][data-secim]');
  if (!fav) { fav = document.createElement("link"); fav.rel = "icon"; fav.dataset.secim = "1"; document.head.prepend(fav); }
  fav.type = src.endsWith(".png") ? "image/png" : "image/svg+xml"; fxFav(src, fav);
  /* ana ekran simgesi: seçilen simgenin uygulama tanımı (manifest) ve iPhone simgesi; telefon bunları uygulama eklenirken/güncellenirken okur */
  const hk = home();
  const mf = document.querySelector('link[rel="manifest"]'); if (mf) mf.href = hk === HOME0 ? "manifest.webmanifest" : "manifest-" + hk + ".webmanifest";   /* varsayılanda adres sabit: Android ana ekran simgesini aynı adresten günceller */
  const ap = document.querySelector('link[rel="apple-touch-icon"]'); if (ap) ap.href = hk === HOME0 ? "icons/apple-touch-icon.png" : "icons/" + hk + "-apple.png";
}
/* gizlenebilir sekmeler (Panel ve Ayarlar hep görünür); seçim yalnızca bu cihazda */
/* kişisel sekmeler: sahip olmayan cihazda hiçbir yoldan görünmez (Ayarlar listesinde de yok) */
PA.sekmeAna = (id, once) => { const i = CORE.indexOf(once); if (!CORE.includes(id)) CORE.splice(i < 0 ? CORE.length : i, 0, id); };
const PRIV = ["hype", "spx", "var", "metric", "airdrop"];   /* yalnızca sahibin cihazında görünen sekmeler (yeni kurulumda gizli) */
PA.modKayit = { CORE, PRIV };
const bekle = () => (PA.sekmeBekle || []).filter(k => !PA.views?.[k]);   /* görünümü henüz yüklenmemiş sekmeler */
const owner = () => PA.isOwner();
const hidden = () => { const h = Array.isArray(S.settings.hideTabs) ? S.settings.hideTabs : []; return owner() ? [...h, ...bekle()] : [...new Set([...h, ...PRIV])]; };
PA.tabHidden = t => hidden().includes(t);
const tabList = () => $$("#tabs button[data-t]").map(b => [b.dataset.t, b.textContent.trim()]).filter(([k]) => k !== "panel" && k !== "ayar" && !bekle().includes(k) && (owner() || !PRIV.includes(k)));
/* Ayarlar → Görünüm kartı */
function renderBox() {
  const el = $("#modeBox"); if (!el) return; const m = mode();
  el.innerHTML = `<details class="lgbox mdbox"${mdOpen ? " open" : ""}><summary><b>Sade / Pro, panel kartları ve sekmeler</b> <span class="sub">· şu an ${m === "sade" ? "Sade" : "Pro"}</span></summary>
    <div class="seg"><button data-setmode="sade" class="${m === "sade" ? "on" : ""}">Sade</button><button data-setmode="pro" class="${m === "pro" ? "on" : ""}">Pro</button></div>
    <p class="sub">${m === "sade" ? "Sade: 6 ana sekme (diğerleri \"Daha fazla\"da), Panel'de az kart. İlk kez kullananlar için." : "Pro: tüm sekmeler ve tüm Panel kartları."}</p>
    <h3 class="mt">Panelde gösterilecek kartlar <span class="sub">(${m === "sade" ? "Sade" : "Pro"} mod için)</span></h3>
    <div class="pcl">${CARDS.map(([k, t]) => `<label class="pci"><input type="checkbox" data-pc="${k}" ${shown(k) ? "checked" : ""}> ${esc(t)}</label>`).join("")}</div>
    <button class="btn sm mt" data-pcreset>Varsayılana dön</button>
    <h3 class="mt">Sekmeler</h3>
    <div class="pcl">${tabList().map(([k, t]) => `<label class="pci"><input type="checkbox" data-tabshow="${esc(k)}" ${hidden().includes(k) ? "" : "checked"}> ${esc(t)}</label>`).join("")}</div>
    <p class="sub">İşareti kaldırılan sekme bu cihazda gizlenir.</p>
    </details>
    <details class="mt lgbox"${lgOpen ? " open" : ""}><summary><b>Uygulama simgesi</b> <img src="${logoSrc(logo())}" alt="" width="22" height="22" style="vertical-align:middle;border-radius:6px"> <img src="icons/${home()}-192.png" alt="" width="22" height="22" style="vertical-align:middle;border-radius:6px"> <span class="sub">logo · ana ekran</span></summary>
    ${logoUi()}</details>`;
}
let lgOpen = false, mdOpen = false;
document.addEventListener("toggle", e => { const c = e.target.classList; if (!c?.contains("lgbox") || !e.target.closest("#modeBox")) return; if (c.contains("mdbox")) mdOpen = e.target.open; else lgOpen = e.target.open; }, true);
function logoUi() {
  const k = logo(), sh = shapeOf(k), co = colorOf(k), f = fx(), css = fxCss(f).trim();
  const btn = (key, t, on, img, fxOn) => `<button data-logo="${key}" class="${on ? "on" : ""}" aria-label="${esc(t)}"><img src="${img}" alt="" width="44" height="44"${css && fxOn ? ` style="filter:${css}"` : ""}><span>${esc(t)}</span></button>`;
  const sl = (id, t, min, max, unit) => `<label class="lgfx"><span>${t}</span><input type="range" data-lgfx="${id}" min="${min}" max="${max}" value="${f[id]}"><b data-lgv="${id}">${f[id]}${unit}</b></label>`;
  return `<p class="sub">Şekil</p><div class="logos lgshp">${SHAPES.map(([s1, t]) => btn(s1 + (sh ? co : ""), t, sh === s1, logoSrc(s1 + (sh ? co : "")), !!sh)).join("")}</div>
    <p class="sub mt">Renk</p><div class="logos">${COLORS.map(([c, t]) => btn((sh || "cyb") + c, t, !!sh && co === c, logoSrc((sh || "cyb") + c))).join("")}</div>
    <p class="sub mt">Renk ve şeffaflık ince ayarı <span class="sub">(uygulama içindeki logo ve tarayıcı sekmesi)</span></p>
    <div class="lgfxw">${sl("h", "Renk tonu", -180, 180, "°")}${sl("s", "Doygunluk", 0, 200, "%")}${sl("b", "Parlaklık", 50, 150, "%")}${sl("o", "Opaklık", 20, 100, "%")}</div>
    <button class="btn sm mt" data-lgfx0>İnce ayarı sıfırla</button>
    <p class="sub mt">Telefon ana ekran simgesi</p>
    <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><img src="icons/${home()}-192.png" alt="" width="52" height="52" style="border-radius:12px">
      <select data-home="sh">${SHAPES.map(([s1, t]) => `<option value="${s1}" ${shapeOf(home()) === s1 ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
      <select data-home="co">${COLORS.map(([c, t]) => `<option value="${c}" ${colorOf(home()) === c ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
      <label class="pci"><input type="checkbox" data-home="logo" ${S.settings.homeIcon === "logo" ? "checked" : ""}> Logoyla aynı olsun</label></div>
    <details class="mt"><summary class="sub">Eski simgeler</summary><div class="logos">${OLD.map(([k1, t]) => btn(k1, t, k === k1, logoSrc(k1))).join("")}</div></details>
    <p class="sub">Logo ve sekme simgesi seçtiğin şekil ve renge göre ayarlanır; telefon ana ekran simgesi ayrı seçilir (varsayılan Üçlü düğüm · Mürdüm). İnce ayar (ton, doygunluk, parlaklık, opaklık) yalnızca uygulama içindeki logoya ve tarayıcı sekmesine uygulanır; ana ekran simgesi hazır renkte kalır. Ana ekrandaki simgeyi telefon kendisi günceller: Android'de genellikle uygulamayı birkaç kez açtıktan sonra (bir iki gün sürebilir), iPhone'da ise yalnızca uygulamayı ana ekrandan kaldırıp yeniden ekleyince. Verilerin silinmez.</p>`;
}
PA.renderModeBox = renderBox;

document.addEventListener("click", e => {
  const mb = e.target.closest("#tabsMore"); if (mb) { $("#tabs").classList.toggle("more"); apply(); return; }
  const tb = e.target.closest("#tabs button[data-t]"); if (tb && mode() === "sade" && !CORE.includes(tb.dataset.t)) { /* seçilen ek sekme görünür kalır, liste kapanır */ setTimeout(() => { $("#tabs").classList.remove("more"); apply(); }, 0); }
  const md = e.target.closest("[data-setmode]"); if (md) { S.settings.mode = md.dataset.setmode; PA.save(); $("#tabs")?.classList.remove("more"); apply(); renderBox(); if (mode() === "sade" && !CORE.includes(PA.curTab?.())) PA.go?.("ayar"); return; }
  const lg = e.target.closest("[data-logo]"); if (lg) { S.settings.logo = lg.dataset.logo; PA.save(); applyLogo(); renderBox(); return; }
  if (e.target.closest("[data-lgfx0]")) { delete S.settings.logoFx; PA.save(); applyLogo(); renderBox(); return; }
  if (e.target.closest("[data-pcreset]")) { if (S.settings.pcShow) delete S.settings.pcShow[mode()]; PA.save(); apply(); renderBox(); }
});
document.addEventListener("input", e => {
  const r = e.target.closest?.("[data-lgfx]"); if (!r) return;
  const f = fx(); f[r.dataset.lgfx] = +r.value; S.settings.logoFx = f;
  const u = { h: "°", s: "%", b: "%", o: "%" }[r.dataset.lgfx], v = document.querySelector(`[data-lgv="${r.dataset.lgfx}"]`); if (v) v.textContent = r.value + u;
  const css = fxCss(f).trim(); document.querySelectorAll("#modeBox .lgshp img").forEach(im => { im.style.filter = css; });
  const im = $("#appLogo"); if (im) im.style.filter = css; { const sl = $("#setLogo"); if (sl) sl.style.filter = css; }
  clearTimeout(fxT); fxT = setTimeout(() => { PA.save(); applyLogo(); }, 250);
});
let fxT = 0;
document.addEventListener("change", e => {
  const hm = e.target.closest?.("[data-home]");
  if (hm) {
    if (hm.dataset.home === "logo") S.settings.homeIcon = hm.checked ? "logo" : HOME0;
    else { const sh = $('[data-home="sh"]').value, co = $('[data-home="co"]').value; S.settings.homeIcon = sh + co; }
    PA.save(); applyLogo(); renderBox(); return;
  }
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
