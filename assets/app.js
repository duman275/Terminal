/* Quantico – olaylar, yönlendirme, açılış */
"use strict";
(() => {
const { $, $$, S, M } = PA; const V = PA.views;
const save = PA.save; const today = () => new Date().toLocaleDateString("tr-TR");
const TABS = ["panel", "canli", "kars", "sektor", "altin", "portfoy", "cuzdan", "bot", "haber", "wc", "hype", "var", "lighter", "metric", "spx", "zincir", "gn", "borsa", "likid", "transfer", "opsiyon", "perp", "airdrop", "hisse", "duygu", "ajan", "oneri", "ayar"];
let tab = "panel";
/* şifreli modüllerin sonradan eklediği sekme (yalnız sahibin cihazında oluşur; açık kodda adı geçmez) */
const ilkHash = location.hash.slice(1);
PA.sekmeListe = TABS;
PA.sekmeEkle = ({ id, ad, renk, gorsel, once, ciz }) => {   /* ciz.asistan: "Bölüme git" ve kart katlama uygulanmaz */
  if (!/^[a-z]{2,12}$/.test(id) || TABS.includes(id)) return null;
  const b0 = document.querySelector(`#tabs button[data-t="${once}"]`), s0 = document.getElementById("t-" + once); if (!b0 || !s0) return null;
  PA.sekmeGorunum?.(id, renk, gorsel, once); PA.sekmeAna?.(id, once); V[id] = ciz;
  const s = document.createElement("section"); s.id = "t-" + id; s.hidden = true; s0.before(s);
  const b = document.createElement("button"); b.dataset.t = id; b.textContent = ad; b0.before(b);
  TABS.splice(TABS.indexOf(once), 0, id); PA.applyMode?.();
  if (ilkHash === id && tab === "panel") setTimeout(() => go(id), 0);
  return s;
};

/* Kullanıcı bir kutuya yazarken sayfayı yeniden çizme (yoksa dokunduğu kutu silinir ve klavye boşa yazar);
   yeniden çizimi kutudan çıkınca yap. */
const editing = PA.editing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !/^(button|range|checkbox|radio|submit)$/.test(a.type) && !!a.closest("section, .modal"); };
let pending = false;
document.addEventListener("focusout", () => setTimeout(() => { if (pending && !editing()) { pending = false; render(); } }, 350));
// Coalesce dashboard refreshes, but leave polling and alert delivery running.
let refreshTimer = null, backgroundDirty = false;
function flushDashboard() {
  refreshTimer = null;
  if (document.hidden) { backgroundDirty = true; return; }
  backgroundDirty = false;
  render();
}
PA.renderSoon = () => {
  if (document.hidden) { backgroundDirty = true; return; }
  if (refreshTimer === null) refreshTimer = setTimeout(flushDashboard, 300);
};
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && backgroundDirty) PA.renderSoon();
});
/* Sekmeye özel kod ve veri yalnızca sekme açılınca yüklenir (açılış hafifler). Sıra index.html'deki eski sırayla aynı. */
const LZ = { zincir: ["chains", "pro", "realized", "deeponchain"], gn: ["gncq"], borsa: ["cexflow"], likid: ["liqmap", "deepderivs", "livederivs"],
  transfer: ["transfers"], opsiyon: ["optdeep"], duygu: ["deepwhales"], sektor: ["sectors"], altin: ["altin"], kars: ["compare"], wc: ["efe", "wc"], haber: ["efe"],
  lighter: ["perpecon", "lighter"], hype: ["perpecon", "hype"], var: ["perpecon", "var"], spx: ["spx", "spx2", "spx3", "spx4"], metric: ["metric"], airdrop: ["rialto", "radar"] };
const LZD = { wc: ["wc", "efe_wallet"], zincir: ["pro"], transfer: ["pro"], spx: ["spx"], hype: ["hype"], var: ["var"], airdrop: ["risex"], ajan: ["spx", "hype", "var", "pro"] };
const VER = document.querySelector('meta[name="app-version"]')?.content || "0";
const got = {}; const loadJs = f => got[f] || (got[f] = new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = `assets/${f}.js?v=${VER}`;
  sc.onload = ok; sc.onerror = () => { delete got[f]; no(new Error(f + ".js yüklenemedi")); }; document.head.appendChild(sc); }));
const lzOk = t => (LZ[t] || []).every(f => got[f]?.done) && (LZD[t] || []).every(n => M[n] || M.loaded?.["_x" + n]);
const lzP = {};
PA.lazyTab = t => lzP[t] || (lzP[t] = (async () => {
  await Promise.all([(async () => { for (const f of LZ[t] || []) { await loadJs(f); got[f].done = true; } })(),
    PA.needData(LZD[t] || []).then(() => (LZD[t] || []).forEach(n => { M.loaded["_x" + n] = 1; }))]);
  for (const k of Object.keys(PA.viewHooks)) if (V[k]) PA.viewHooks[k].splice(0).forEach(f => { try { f(); } catch (e) { console.error(e); } });
})().catch(e => { delete lzP[t]; PA.toast?.("Sekme yüklenemedi: " + e.message); throw e; }));
const render = () => { if (editing()) { pending = true; return; }
  clearTimeout(refreshTimer); refreshTimer = null; backgroundDirty = false; pending = false;
  PA.renderTabFlows?.(tab);
  if (!lzOk(tab)) { const t = tab; PA.lazyTab(t).then(() => { if (tab === t) render(); }, () => { }); if (!V[tab] || LZ[tab]?.length) return; }
  try { V[tab](); if (tab === "haber") { PA.renderAnalystSummary?.(); PA.renderX?.(); } if (tab === "wc") { PA.renderEfe?.(); PA.renderWc?.(); } if (tab === "opsiyon") PA.renderOptLive?.(); if (tab === "ayar") PA.renderAlerts?.(); } catch (e) { console.error(e); } if (tab !== "duygu") PA.renderStrategy?.(tab); };
PA.curTab = () => tab;
PA.render = render;
PA.go = t => { if (PA.goHold > 0) return; return go(t); };
/* Sayı kutuları: type=number Türkçe klavyedeki virgülü reddediyor → metin + ondalık klavye, virgülü noktaya çevir */
const fixNum = root => (root.querySelectorAll ? root.querySelectorAll('input[type="number"]') : []).forEach(el => {
  el.type = "text"; el.setAttribute("inputmode", "decimal"); el.setAttribute("autocomplete", "off"); el.dataset.num = "1"; });
fixNum(document);
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && (n.matches?.('input[type="number"]') ? fixNum(n.parentNode) : fixNum(n))))).observe(document.body, { childList: true, subtree: true });
document.addEventListener("input", e => { const el = e.target; if (el.dataset?.num && /,/.test(el.value) && !/\./.test(el.value)) { const p = el.selectionStart; el.value = el.value.replace(/,/g, "."); try { el.setSelectionRange(p, p); } catch { } } });
document.addEventListener("focusin", e => { const el = e.target; if (!el.dataset?.num) return; const v0 = el.value;
  try { el.select(); } catch { } setTimeout(() => { if (document.activeElement === el && el.value === v0 && el.selectionStart === el.selectionEnd) try { el.select(); } catch { } }, 30); });
document.addEventListener("click", e => { if (e.target.closest("[data-goefe]")) { e.preventDefault(); go("wc"); setTimeout(() => document.getElementById("efeCard")?.scrollIntoView({ behavior: "smooth" }), 50); } });
/* Başlıklar geç yüklenen modüllerle değişebilir. Sadece açık sekmeyi tara. */
function refreshSections(id){
  if(id!==tab)return;
  const root=document.getElementById("t-"+id);
  if(!root)return;
  for(const b of root.querySelectorAll("[data-section-link]"))b.hidden=!!PA.tabHidden?.(b.dataset.sectionLink);
  if(id==="ayar"||PA.asistanlar?.has(id)||V[id]?.asistan)return;
  relLinks(id,root);
  let guide=root.querySelector(":scope > .sectionGuide");
  if(guide?.contains(document.activeElement))return;
  const items=[];
  for(const h of root.querySelectorAll("h2")){
    if(h.closest("[hidden],dialog,.modal,details:not([open])")||!h.getClientRects().length)continue;
    const copy=h.cloneNode(true);
    copy.querySelectorAll("button,input,select,.sub,.row,.pill").forEach(n=>n.remove());
    const title=copy.textContent.replace(/\s+/g," ").trim();
    if(title)items.push([title,h]);
  }
  const hd=root.querySelector(":scope > .tabhd");
  if(items.length<3){if(guide)guide.hidden=true;hd?.classList.remove("hg");return;}
  if(!guide){
    guide=document.createElement("label");guide.className="sectionGuide";
    guide.innerHTML='<span>Bölüme git</span><select aria-label="Bölüme git"></select>';
    const head=root.querySelector(":scope > .tabhd");
    if(head)head.after(guide);else root.prepend(guide);
  }
  if(guide.hidden)guide.hidden=false;hd?.classList.toggle("hg",hd.nextElementSibling===guide);
  const picker=guide.querySelector("select");
  const names=JSON.stringify(items.map(x=>x[0]));
  if(picker._names!==names){
    picker.replaceChildren(new Option("Bölüme git",""),...(PA.katHepsi?[new Option("▸ Tüm kartları kapat","kapat"),new Option("▾ Tüm kartları aç","ac")]:[]),...items.map(([name],i)=>new Option(name,i)));
    picker._names=names;
  }
  picker.onchange=()=>{
    if(picker.value==="")return;
    const pv=picker.value;if(pv==="kapat"||pv==="ac"){picker.value="";picker.blur();PA.katHepsi(pv==="kapat");return;}
    const h=items[Number(pv)]?.[1];
    if(h)PA.katAc?.(h);
    picker.value="";picker.blur();
    if(h?.isConnected)jumpToSection(h);
    else refreshSections(id);
  };
}
/* v520: benzer veriler başka sekmelerde de varsa sekmenin başında "İlgili veriler" kısayolları (sekme kodları isteğe bağlı yüklendiği için kart taşımak yerine bağlantı) */
const REL={
  gn:[["borsa","Borsa giriş / çıkış ve rezervler"],["zincir","MVRV oranı"],["likid","Türev piyasası"]],
  borsa:[["gn","Borsa giriş/çıkışı (BTC)"],["transfer",""],["zincir",""]],
  zincir:[["gn","Maliyet tabanları"],["borsa",""],["oneri","Bileşik skor"]],
  likid:[["gn","Vadeli: alıcı/satıcı"],["opsiyon","Opsiyon yönleri"],["perp","CEX ve DEX türev piyasası"],["duygu","Hyperliquid kazanan balinaların yönü"]],
  opsiyon:[["likid","Türev piyasası"],["gn","Dip sinyalleri"]],
  perp:[["likid","Türev piyasası"],["sektor",""],["airdrop",""]],
  duygu:[["likid","Binance vadeli: long/short oranları"],["haber","Analist görüşleri"],["gn","Canlı piyasa göstergeleri"]],
  haber:[["wc",""],["duygu","Topluluk duygu durumu"],["oneri","Bileşik skor"]],
  hisse:[["kars",""],["altin",""],["sektor",""]],
  kars:[["hisse","Korelasyon matrisi"],["sektor",""],["canli",""]],
  canli:[["kars",""],["sektor",""],["likid",""]],
  sektor:[["perp","Gelir üreten projeler"],["kars",""],["canli",""]],
  altin:[["hisse","ABD hisseleri ve makro"],["kars",""]],
  transfer:[["borsa","Önemli transferler"],["zincir",""]],
  portfoy:[["cuzdan","Cüzdanlarım"],["oneri","Hedef dağılım"]],
  oneri:[["portfoy",""],["haber","Analist görüşleri"],["zincir",""]],
  airdrop:[["perp","Emsal değerleme"],["metric",""],["var",""]],
  wc:[["haber","Analist görüşleri"]]
};
const tabName=t=>{const b=document.querySelector(`#tabs button[data-t="${t}"]`);return b?(b.querySelector(".lbl")?.textContent||b.textContent).replace(/\s+/g," ").trim():"";};
function relLinks(id,root){
  const L=(REL[id]||[]).filter(([t])=>TABS.includes(t)&&!PA.tabHidden?.(t)&&tabName(t));
  let box=root.querySelector(":scope > .relLinks");
  if(!L.length){if(box)box.remove();return;}
  const key=L.map(x=>x.join(":")).join("|");
  if(box&&box.dataset.k===key)return;
  if(!box){box=document.createElement("div");box.className="relLinks";root.append(box);}else if(root.lastElementChild!==box)root.append(box);
  box.dataset.k=key;
  box.innerHTML='<span>İlgili veriler</span>'+L.map(([t,h])=>`<button type="button" class="btn sm" data-section-link="${t}" data-head="${PA.esc(h)}">${PA.esc(tabName(t))}${h?` <span class="sub">· ${PA.esc(h)}</span>`:""} →</button>`).join("");
}
const headOf=(root,h)=>{const f=x=>x.toLocaleLowerCase("tr").replace(/\s+/g," ").trim(),q=f(h);for(const n of root.querySelectorAll("h2,h3")){if(f(n.textContent).startsWith(q)&&n.getClientRects().length)return n;}return null;};
function jumpToSection(node){
  node.tabIndex=-1;
  node.focus({preventScroll:true});
  node.scrollIntoView({block:"start"});
}
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-section-link]");
  if(!b||b.hidden)return;
  const id=b.dataset.sectionLink;
  if(PA.tabHidden?.(id))return;
  PA.go(id);
  if(tab!==id)return;
  try{await PA.lazyTab(id);}catch{return;}
  if(b.dataset.head!==undefined){const root=document.getElementById("t-"+id);if(!b.dataset.head){window.scrollTo({top:0});return;}
    for(let i=0;i<25&&tab===id;i++){const n=root&&headOf(root,b.dataset.head);if(n){jumpToSection(n);return;}await new Promise(r=>setTimeout(r,200));}return;}
  requestAnimationFrame(()=>{
    const root=document.getElementById("t-"+id),el=document.getElementById(b.dataset.target);
    if(tab===id&&el&&root?.contains(el)&&!PA.tabHidden?.(id))jumpToSection(el);
  });
});

function go(t, push = true, gec = false) {
  if (!TABS.includes(t) || (PA.tabHidden ? PA.tabHidden(t) : (S.settings.hideTabs || []).includes(t))) t = "panel"; tab = t;
  const nav = $("#tabs");
  const active = nav.querySelector('button[data-t="'+t+'"]');
  for (const b of nav.querySelectorAll("button.on")) if(b!==active)b.classList.remove("on");
  active?.classList.add("on");
  $$("section[id^=t-]").forEach(s => { const hide = s.id !== "t-" + t; if (s.hidden !== hide) s.hidden = hide; });
  if (push && location.hash !== "#" + t) history.replaceState(null, "", "#" + t);
  /* v915 (donma): dokunuşta sekme hemen değişir, içerik bir kare sonra çizilir (eskiden çizim bitene kadar dokunuş donuk kalıyordu) */
  if (gec) requestAnimationFrame(() => setTimeout(() => { if (tab === t) render(); }, 0)); else render();
  requestAnimationFrame(()=>{
    if(tab!==t)return;
    if(active && innerWidth>760 && nav.scrollWidth>nav.clientWidth)active.scrollIntoView({block:"nearest",inline:"nearest"});
    refreshSections(t);
  });
  if(!lzOk(t))PA.lazyTab(t).then(()=>requestAnimationFrame(()=>refreshSections(t)),()=>{});
}
const ACCENTS = [["murdum", "Mürdüm lacivert (göz dostu)", "linear-gradient(135deg,#232a48,#8f5a80)"], ["", "Turkuaz", "#14b8a6"], ["mor", "Mor", "#8b5cf6"], ["civit", "Çivit mavisi", "#4f46e5"], ["mavi", "Mavi (Variational)", "#3d7bff"], ["turuncu", "Turuncu", "#f97316"], ["yesil", "Yeşil", "#22c55e"], ["siyah", "Siyah", "#000"], ["beyaz", "Beyaz", "#fff"], ["fume", "Füme", "#4b5058"], ["gece", "Gece baskısı", "#2dd4bf"], ["kagit", "Kâğıt (göz dostu)", "#e9dcc0"], ["adacayi", "Adaçayı (göz dostu)", "#a9c2a4"], ["los", "Loş (göz dostu)", "#3a4049"], ["gecemavi", "Gece mavisi (göz dostu)", "#2f3d57"]];
const backgrounds = [
  ["","Varsayılan"],["aurora","Kuzey ışıkları"],["tide","Okyanus"],
  ["sunset","Gün batımı"],["sage","Adaçayı"],["grid","Izgara"],["evening","Moda akşamı"],["clocks","Saatçi"]
];
const sceneChoices=$("#sceneChoices"),sceneRange=$("#sceneRange");
function paintScene(){
  const root=document.documentElement;
  const name=backgrounds.find(([id])=>id===S.settings.background)?.[0]||"";
  const strength=Number.isFinite(S.settings.backgroundStrength)?Math.max(5,Math.min(30,S.settings.backgroundStrength)):16;
  if(name)root.dataset.scene=name;else delete root.dataset.scene;
  root.style.setProperty("--scene-strength",String(strength/100));
  sceneRange.value=String(strength);
  $("#scenePercent").textContent="%"+strength;
  $("#sceneLevel").hidden=!name;
  for(const b of sceneChoices.children)b.setAttribute("aria-pressed",String((b.dataset.scene||"")===name));
}
for(const [id,title] of backgrounds){
  const b=document.createElement("button"),label=document.createElement("span");
  b.type="button";if(id)b.dataset.scene=id;
  label.textContent=title;b.append(label);
  b.onclick=()=>{S.settings.background=id;paintScene();save();};
  sceneChoices.append(b);
}
sceneRange.oninput=()=>{S.settings.backgroundStrength=Number(sceneRange.value);paintScene();};
sceneRange.onchange=()=>save();

const applyTheme = () => { paintScene(); const r = document.documentElement; if (S.settings.theme) r.dataset.theme = S.settings.theme; else delete r.dataset.theme;
  if (S.settings.accent) r.dataset.accent = S.settings.accent; else delete r.dataset.accent;
  const tc = { murdum: "#171829", mavi: "#070b16", gece: "#081214", kagit: "#f3ecdc", adacayi: "#e6ece4", los: "#1d2126", gecemavi: "#18202e", siyah: "#000000", beyaz: "#ffffff", fume: "#24272c", mor: "#6d28d9", civit: "#3730a3", turuncu: "#c2410c", yesil: "#15803d" }[S.settings.accent] || "#0f766e";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tc);
  const tn = $("#thNow"); if (tn) { const a = ACCENTS.find(x => x[0] === (S.settings.accent || "")); tn.innerHTML = `<i style="display:inline-block;width:12px;height:12px;border-radius:50%;vertical-align:middle;border:1px solid var(--line);background:${a ? a[2] : "#14b8a6"}"></i> ${PA.esc(a ? a[1] : "Turkuaz")} · ${({ light: "Açık", dark: "Koyu" })[S.settings.theme] || "Sistem"}`; }
  const box = $("#accents"); if (box) box.innerHTML = ACCENTS.map(([k, n, c]) => `<button data-acc="${k}" class="${(S.settings.accent || "") === k ? "on" : ""}"><i style="background:${c}"></i>${n}</button>`).join("");
  const sel = $("#theme"); if (sel) sel.disabled = ["murdum", "siyah", "beyaz", "fume", "mavi", "gece", "kagit", "adacayi", "los", "gecemavi"].includes(S.settings.accent); };
document.addEventListener("click", e => { const b = e.target.closest("[data-acc]"); if (!b) return; S.settings.accent = b.dataset.acc; save(); applyTheme(); render(); });

$("#tabs").addEventListener("click", e => { const b = e.target.closest("button[data-t]"); if (b) go(b.dataset.t, true, true); /* "Daha fazla" gibi sekme olmayan düğmeler sekmeyi değiştirmez */ });
window.addEventListener("hashchange", () => { document.querySelectorAll("#sdModal,#assetModal").forEach(m => { if (!m.hidden) m.querySelector("#sdClose,#avClose")?.click(); }); go(location.hash.slice(1), false); });
$("#refresh").onclick = async () => { const rb = $("#refresh"), rl = () => rb.querySelector(".lbl") || rb; rb.disabled = true; rb.classList.add("spin"); rl().textContent = "Yenileniyor…";
  await Promise.all([PA.loadDaily(), PA.loadMarket(), PA.scanAllWallets()]); await PA.loadMarket();
  rb.disabled = false; rb.classList.remove("spin"); rl().textContent = "Verileri yenile"; stamp(); render(); };
$("#ccy").onchange = e => { S.settings.ccy = e.target.value; save(); render(); };
const stamp = () => { $("#stamp").textContent = `Canlı: ${new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} UTC+3 · Günlük: ${M.markets ? PA.ago(M.markets.updated) : "—"}`; };

/* ---- Portföy ---- */
/* Sembolden varlık kaydı bul ya da oluştur (kripto için CoinGecko araması) */
async function resolveAsset(kind, q) {
  let sym = q.trim().toUpperCase();
  if (kind === "bist") sym = sym.replace(/\.IS$/, "") + ".IS";
  if (kind === "us") sym = sym.replace(/\.IS$/, "");
  const found = S.assets.find(a => PA.posKey(a.kind, a.sym) === PA.posKey(kind, sym)) ||
    (kind === "crypto" ? S.assets.find(a => (a.kind || "crypto") === "crypto" && (a.cgId === q.toLowerCase() || (a.name || "").toUpperCase() === sym)) : null);
  if (found) return found;
  const asset = { sym, name: "", cgId: null, amt: 0, kind, cat: "auto", catRaw: "auto" };
  if (kind === "crypto") {
    if (["TRY", "TL", "USD"].includes(sym)) { asset.kind = "other"; asset.manual = sym === "USD" ? 1 : (M.usdtry ? 1 / M.usdtry : null); asset.cat = asset.catRaw = "stable"; }
    else try { const d = await PA.getJSON(`${PA.CG}/search?query=${encodeURIComponent(q)}`);
      const hit = d.coins.find(c => c.symbol.toLowerCase() === q.toLowerCase()) || d.coins.find(c => c.id === q.toLowerCase()) || d.coins[0];
      if (hit) { asset.cgId = hit.id; asset.name = hit.name; asset.sym = hit.symbol.toUpperCase();
        const again = S.assets.find(a => PA.posKey(a.kind, a.sym) === PA.posKey("crypto", asset.sym)); if (again) return again; } }
    catch { PA.toast("CoinGecko'ya ulaşılamadı; fiyatı elle girebilirsin."); }
  } else if (kind === "us" || kind === "bist") {
    const st = PA.stockLookup(sym); asset.name = st?.name || (kind === "bist" ? "BIST" : "ABD hissesi");
    if (!st) PA.toast("Bu sembol günlük listede yok; fiyatı tabloda elle gir veya data/watchlist.json'a ekle.");
  } else asset.cat = asset.catRaw = "diger";
  S.assets.push(asset);
  return asset;
}
const tKindUpd = () => { const tl = $("#tKind").value === "bist"; $("#tPriceL").textContent = `Birim fiyat (${tl ? "TL" : "USD"})`; $("#tFeeL").textContent = `Komisyon (${tl ? "TL" : "USD"})`;
  $("#symList").innerHTML = S.assets.filter(a => (a.kind || "crypto") === $("#tKind").value).map(a => `<option value="${PA.esc(a.sym.replace(/\.IS$/, ""))}">`).join(""); };
$("#tKind").onchange = tKindUpd;
const localDate = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
$("#tDate").value = localDate();
$("#tAdd").onclick = async () => {
  const kind = $("#tKind").value, side = $("#tSide").value, q = $("#tSym").value.trim(), qty = parseFloat($("#tQty").value);
  if (!q || !(qty > 0)) return PA.toast("Sembol ve adet gir.");
  const exists = S.assets.find(a => PA.posKey(a.kind, a.sym) === PA.posKey(kind, kind === "bist" ? q.toUpperCase().replace(/\.IS$/, "") + ".IS" : q));
  if (side === "sell" && !exists) return PA.toast("Bu varlık portföyünde yok; önce alış veya açılış bakiyesi ekle.");
  $("#tAdd").disabled = true;
  try {
    const asset = await resolveAsset(kind, q);
    if (asset.cgId && !M.prices[asset.cgId]) await PA.loadMarket();
    const tl = kind === "bist"; const rate = tl ? M.usdtry : 1;
    let price = parseFloat($("#tPrice").value);
    if (!(price > 0)) { const cur = PA.priceOf(asset); if (!cur) { PA.toast("Güncel fiyat bulunamadı; birim fiyatı yaz."); return; } price = tl ? cur * M.usdtry : cur; }
    if (tl && !rate) { PA.toast("USD/TRY kuru alınamadı; biraz sonra tekrar dene."); return; }
    const fee = parseFloat($("#tFee").value) || 0;
    const pos = PA.positions().pos.find(p => p.idx === S.assets.indexOf(asset));
    if (side === "sell" && pos && qty > pos.amt + 1e-12) PA.toast(`Uyarı: elindeki ${PA.num(pos.amt, 8)} adetten fazlasını satıyorsun; fazlası hesaba katılmaz.`);
    S.trades.push({ id: "t" + Date.now(), date: $("#tDate").value || localDate(), kind: asset.kind || kind, sym: asset.sym, side, qty,
      price, ccy: tl ? "TRY" : "USD", priceUsd: price / (rate || 1), fee, feeUsd: fee / (rate || 1), note: $("#tNote").value.trim() });
    save(); ["#tSym", "#tQty", "#tPrice", "#tFee", "#tNote"].forEach(x => $(x).value = "");
    PA.toast(`${side === "buy" ? "Alış" : "Satış"} kaydedildi: ${PA.num(qty, 8)} ${asset.sym.replace(/\.IS$/, "")}`); tKindUpd(); render();
  } finally { $("#tAdd").disabled = false; }
};
$("#tTable").addEventListener("click", e => { const b = e.target.closest("[data-tdel]"); if (!b) return;
  if (!b.dataset.confirm) { b.dataset.confirm = 1; b.textContent = "Sil?"; b.classList.add("danger"); setTimeout(() => { if (b.isConnected) { delete b.dataset.confirm; b.textContent = "✕"; b.classList.remove("danger"); } }, 3000); return; }
  S.trades.splice(+b.dataset.tdel, 1); save(); render(); PA.toast("İşlem silindi"); });
$("#aKind").onchange = () => { const k = $("#aKind").value; $("#aSymL").textContent = k === "us" ? "Hisse sembolü (NVDA, AAPL…)" : k === "bist" ? "BIST sembolü (THYAO, ASELS…)" : k === "other" ? "Varlık adı (Altın, nakit TL…)" : "Kripto (BTC, ETH, SOL, USDT…)";
  $("#aCostL").textContent = k === "bist" ? "Ortalama maliyet (TL, isteğe bağlı)" : "Ortalama maliyet (USD, isteğe bağlı)"; };
$("#addAsset").onclick = async () => {
  const kind = $("#aKind").value, q = $("#aSym").value.trim(), amt = parseFloat($("#aAmt").value); let cost = parseFloat($("#aCost").value);
  if (!q || !(amt > 0)) return PA.toast("Varlık ve miktar gir.");
  const asset = await resolveAsset(kind, q);
  asset.amt = (+asset.amt || 0) + amt;
  if (cost > 0) { if (kind === "bist" && M.usdtry) cost = cost / M.usdtry; asset.cost = asset.cost && asset.amt > amt ? ((asset.amt - amt) * asset.cost + amt * cost) / asset.amt : cost; }
  save(); ["#aSym", "#aAmt", "#aCost"].forEach(x => $(x).value = "");
  if (asset.cgId && !M.prices[asset.cgId]) await PA.loadMarket();
  PA.toast(`${asset.sym.replace(/\.IS$/, "")} eklendi`); tKindUpd(); render();
};
$("#pfTable").addEventListener("change", e => { const t = e.target;
  if (t.dataset.amt) S.assets[t.dataset.amt].amt = parseFloat(t.value) || 0;
  if (t.dataset.man) S.assets[t.dataset.man].manual = parseFloat(t.value) || null;
  if (t.dataset.cat) S.assets[t.dataset.cat].cat = S.assets[t.dataset.cat].catRaw = t.value;
  save(); render(); });
$("#pfTable").addEventListener("click", e => { const b = e.target.closest("[data-del]"); if (!b) return;
  const i = +b.dataset.del; if (b.dataset.confirm) { const a = S.assets[i]; const k = PA.posKey(a.kind, a.sym);
    S.trades = S.trades.filter(t => PA.posKey(t.kind, t.sym) !== k); S.assets.splice(i, 1); save(); render(); PA.toast("Varlık ve işlemleri silindi"); }
  else { const n = S.trades.filter(t => PA.posKey(t.kind, t.sym) === PA.posKey(S.assets[i].kind, S.assets[i].sym)).length; b.dataset.confirm = 1; b.textContent = n ? `Sil? (${n} işlem)` : "Sil?"; b.classList.add("danger"); setTimeout(() => { if (b.isConnected) { delete b.dataset.confirm; b.textContent = "✕"; b.classList.remove("danger"); } }, 3000); } });

/* ---- Cüzdanlar ---- */
$("#wAdd").onclick = async () => {
  if (S.wallets.length >= 10) return PA.toast("En fazla 10 cüzdan bağlanabilir.");
  const type = $("#wType").value, address = $("#wAddr").value.trim(), label = $("#wLabel").value.trim();
  if (!PA.validAddress(type, address)) return PA.toast("Adres biçimi bu ağ için geçersiz.");
  if (S.wallets.some(w => w.address.toLowerCase() === address.toLowerCase() && w.type === type)) return PA.toast("Bu cüzdan zaten ekli.");
  const w = { id: "w" + Date.now(), type, address, label, include: true }; S.wallets.push(w); save();
  $("#wAddr").value = ""; $("#wLabel").value = ""; render(); PA.toast("Taranıyor…");
  await PA.scanWallet(w); await PA.loadMarket(); render();
};
$("#wList").addEventListener("click", async e => { const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.wscan) { b.textContent = "Taranıyor…"; await PA.scanWallet(S.wallets[b.dataset.wscan]); await PA.loadMarket(); render(); }
  if (b.dataset.wdel) { if (!b.dataset.confirm) { b.dataset.confirm = 1; b.textContent = "Emin misin?"; return; } const w = S.wallets.splice(b.dataset.wdel, 1)[0]; delete M.wallets[w.id]; save(); render(); } });
$("#wList").addEventListener("change", e => { if (e.target.dataset.winc) { S.wallets[e.target.dataset.winc].include = e.target.checked; save(); } });
async function addWallets(type, addrs, label) {
  let added = 0;
  for (const address of addrs) {
    if (S.wallets.length >= 10) { PA.toast("10 cüzdan sınırına ulaşıldı."); break; }
    if (S.wallets.some(w => w.address.toLowerCase() === address.toLowerCase() && w.type === type)) continue;
    const w = { id: "w" + Date.now() + added, type, address, label: label + (addrs.length > 1 ? " " + (added + 1) : ""), include: true };
    S.wallets.push(w); added++;
  }
  save(); render(); if (!added) return PA.toast("Yeni adres bulunamadı (zaten ekli olabilir).");
  PA.toast(`${added} adres eklendi, taranıyor…`); await PA.scanAllWallets(); await PA.loadMarket(); render();
}
$("#wConnEvm").onclick = async () => {
  const eth = window.ethereum; if (!eth) return PA.toast("Bu tarayıcıda EVM cüzdanı yok. Sayfayı MetaMask/Rabby/Trust uygulamasının tarayıcısında aç veya adresi elle yapıştır.");
  try { const accts = await eth.request({ method: "eth_requestAccounts" }); await addWallets("evm", accts || [], eth.isRabby ? "Rabby" : eth.isMetaMask ? "MetaMask" : eth.isTrust ? "Trust" : "EVM cüzdan"); }
  catch (e) { PA.toast("Cüzdan bağlantısı reddedildi."); }
};
$("#wConnSol").onclick = async () => {
  const sol = window.phantom?.solana || window.solflare || window.solana; if (!sol) return PA.toast("Bu tarayıcıda Solana cüzdanı yok. Sayfayı Phantom/Solflare uygulamasının tarayıcısında aç veya adresi elle yapıştır.");
  try { const r = await sol.connect(); const pk = (r?.publicKey || sol.publicKey)?.toString(); if (pk) await addWallets("sol", [pk], sol.isPhantom ? "Phantom" : "Solana cüzdan"); }
  catch { PA.toast("Cüzdan bağlantısı reddedildi."); }
};
$("#wScanAll").onclick = async () => { $("#wScanAll").disabled = true; await PA.scanAllWallets(); await PA.loadMarket(); $("#wScanAll").disabled = false; render(); };

/* ---- Döngü & opsiyon ---- */
$("#optCur").onchange = () => { $("#ojCur").value = $("#optCur").value; render(); };
["#pDate", "#pTarget"].forEach(s => $(s).addEventListener("input", PA.calcProb));
$("#ojCur").onchange = () => V.optJournal();
$("#ojAdd").onclick = () => {
  const t = { cur: $("#ojCur").value, type: $("#ojType").value, side: $("#ojSide").value, exp: $("#ojExp").value, strike: +$("#ojK").value, qty: +$("#ojQty").value, premium: +$("#ojPrem").value };
  if (!t.exp || !(t.strike > 0) || !(t.qty > 0) || !(t.premium >= 0)) return PA.toast("Vade, kullanım fiyatı, adet ve prim gir.");
  const e = PA.optionsFor(t.cur)?.expiries.find(x => x.exp === t.exp);
  if (e?.rows?.length && !e.rows.some(r => r.k === t.strike)) PA.toast("Uyarı: bu kullanım fiyatı Deribit'te listelenmiyor; güncel değer hesaplanamaz.");
  S.options.push(t); save(); ["#ojK", "#ojQty", "#ojPrem"].forEach(s => $(s).value = ""); V.optJournal(); };
$("#ojTable").addEventListener("click", e => { const b = e.target.closest("[data-ojdel]"); if (b) { S.options.splice(+b.dataset.ojdel, 1); save(); V.optJournal(); } });

/* ---- Perp ---- */
$("#exHL").onchange = render;

/* ---- Airdrop ---- */
$("#t-airdrop").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.adsim != null) { PA.adSimIdx = +b.dataset.adsim; V.adSim(); $("#adSimCard").scrollIntoView({ behavior: "smooth" }); }
  if (b.dataset.adedit != null) PA.adEditForm(+b.dataset.adedit);
  if (b.id === "adAdd") PA.adEditForm(-1);
  if (b.dataset.adcancel != null) render();
  if (b.dataset.addel != null) { if (!b.dataset.confirm) { b.dataset.confirm = 1; b.textContent = "Emin misin?"; return; } S.airdrops.splice(+b.dataset.addel, 1); save(); render(); }
  if (b.dataset.adsave != null) {
    const i = +b.dataset.adsave; const g = k => $("#ad_" + k).value;
    const a = i >= 0 ? S.airdrops[i] : { id: "a" + Date.now(), kind: "perp", url: "" };
    Object.assign(a, { name: g("name") || "Airdrop", status: g("status"), points: +g("points") || 0, totalPoints: +g("totalPoints") || 0, weekly: +g("weekly") || 0,
      allocPct: +g("allocPct") || 0, tgeDate: g("tgeDate"), peer: g("peer"), note: g("note"),
      fdvs: g("fdvs").split(",").map(x => parseFloat(x)).filter(x => x > 0) });
    if (i < 0) S.airdrops.push(a); save(); render(); PA.toast("Kaydedildi"); }
});
$("#t-airdrop").addEventListener("change", e => { if (e.target.id === "simFarm") { PA.adSimIdx = +e.target.value; V.adSim(); } if (["simFdv", "simH"].includes(e.target.id)) V.adSim(); });

/* ---- Haberler & analistler ---- */
$("#newsTag").onchange = render; $("#aFilter").onchange = render;
$("#analystList").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.st) { const a = S.analysts[b.dataset.st]; a.stance = +b.dataset.v; a.updated = today(); save(); render(); }
  if (b.dataset.adopt) { const a = S.analysts[b.dataset.adopt]; a.stance = +b.dataset.v; a.updated = today() + " (Claude)"; save(); render(); }
  if (b.dataset.clr) { const a = S.analysts[b.dataset.clr]; a.stance = null; a.note = ""; a.updated = ""; save(); render(); }
  if (b.dataset.edit) PA.anEditForm(+b.dataset.edit);
  if (b.dataset.anrm != null) { if (!b.dataset.confirm) { b.dataset.confirm = 1; b.textContent = "Kaldırılsın mı? Tekrar bas"; b.classList.add("danger"); setTimeout(() => { if (b.isConnected) { delete b.dataset.confirm; b.textContent = "Kaldır"; b.classList.remove("danger"); } }, 3500); return; }
    const a = S.analysts.splice(+b.dataset.anrm, 1)[0]; save(); render(); PA.toast(`${a.name} kaldırıldı`); }
  if (b.dataset.tradd) { const i = +b.dataset.tradd; const call = $("#trc" + i).value.trim(); if (!call) return;
    S.analysts[i].track.push({ call, date: $("#trd" + i).value, outcome: $("#tro" + i).value }); save(); render(); }
  if (b.dataset.trdel) { const [i, j] = b.dataset.trdel.split(":").map(Number); if (j >= 0) { S.analysts[i].track.splice(j, 1); save(); render(); } }
});
$("#t-haber").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
  if (b.id === "addAnalyst") PA.anEditForm(-1);
  if (b.dataset.ancancel != null) render();
  if (b.dataset.andel != null) { if (!b.dataset.confirm) { b.dataset.confirm = 1; b.textContent = "Emin misin?"; return; } S.analysts.splice(+b.dataset.andel, 1); save(); render(); }
  if (b.dataset.ansave != null) { const i = +b.dataset.ansave; const g = k => $("#an_" + k).value.trim();
    const nh = g("handle").replace(/^@/, "").toLowerCase(), nn = g("name").toLowerCase();
    const dup = S.analysts.find((x, j) => j !== i && ((nh && (x.handle || "").toLowerCase() === nh) || (nn && (x.name || "").toLowerCase() === nn)));
    if (dup) return PA.toast(`${dup.name}${dup.handle ? " (@" + dup.handle + ")" : ""} zaten ekli.`);
    const a = i >= 0 ? S.analysts[i] : { id: "a" + Date.now(), weight: 1, stance: null, note: "", source: "", updated: "", track: [] };
    Object.assign(a, { name: g("name") || "Analist", handle: g("handle").replace(/^@/, ""), type: g("type"), horizon: g("horizon"), focus: g("focus"), method: g("method"),
      indicators: g("indicators").split(",").map(s => s.trim()).filter(Boolean) });
    if (i < 0) S.analysts.push(a); save(); render(); PA.toast("Kaydedildi"); } });
$("#analystList").addEventListener("change", e => { const t = e.target;
  if (t.dataset.note) { S.analysts[t.dataset.note].note = t.value; S.analysts[t.dataset.note].updated = today(); }
  if (t.dataset.src) S.analysts[t.dataset.src].source = t.value.trim();
  if (t.dataset.w) { S.analysts[t.dataset.w].weight = +t.value; render(); }
  save(); });

/* ---- Ayarlar ---- */
$("#risk").onchange = e => { S.settings.risk = e.target.value; save(); render(); };
$("#wMix").oninput = e => { S.settings.mix = +e.target.value; if (S.settings.mix + S.settings.intelW > 100) S.settings.intelW = 100 - S.settings.mix; save(); render(); };
$("#wInt").oninput = e => { S.settings.intelW = +e.target.value; if (S.settings.mix + S.settings.intelW > 100) S.settings.mix = 100 - S.settings.intelW; save(); render(); };
$("#th").oninput = e => { S.settings.th = +e.target.value; save(); render(); };
$("#theme").onchange = e => { S.settings.theme = e.target.value; save(); applyTheme(); };
$("#dataUrl").onchange = async e => { S.settings.dataUrl = e.target.value.trim(); save(); await PA.loadDaily(); render(); };
$("#exp").onclick = () => { const out = $("#expOut"); out.hidden = false; out.value = JSON.stringify(S, null, 1); out.select();
  try { navigator.clipboard.writeText(out.value).then(() => PA.toast("Panoya kopyalandı"), () => PA.toast("Metni seçip kopyala")); } catch { }
  try { const b = new Blob([out.value], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "portfoy-asistani.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); } catch { } };
$("#imp").onchange = async e => { const f = e.target.files[0]; if (!f) return;
  try { const d = JSON.parse(await f.text()); if (!Array.isArray(d.assets)) throw 0; Object.keys(S).forEach(k => delete S[k]); Object.assign(S, PA.defaultState(), d);
    S.settings = { ...PA.defaultState().settings, ...(d.settings || {}) }; save(); applyTheme(); await PA.scanAllWallets(); await PA.loadMarket(); PA.toast("İçe aktarıldı"); render(); }
  catch { PA.toast("Geçersiz dosya"); } e.target.value = ""; };
$("#reset").onclick = e => { const b = e.target; if (!b.dataset.confirm) { b.dataset.confirm = 1; b.textContent = "Tüm veriler silinsin mi? Tekrar tıkla"; return; }
  const fresh = PA.defaultState(); Object.keys(S).forEach(k => delete S[k]); Object.assign(S, fresh); save(); applyTheme(); b.textContent = "Sıfırla"; delete b.dataset.confirm; render(); };

/* ---- Önbelleği temizle: yalnızca yeniden indirilebilen veriler (kişisel veri, ayar, bot, işlem anahtarı kalır) ---- */
const JUNK = /^(pa-cyrx-cache$|pa-coinimg|pa-tr$|pa-logo-miss|pa-i18n|pa-mt-hist|pa-rialto-lb|pa-gn-bg|portfoy-asistani-live$)/;
const junkKeys = () => { try { return Object.keys(localStorage).filter(k => JUNK.test(k) || (k === "portfoy-asistani-v1" && localStorage.getItem("portfoy-asistani-v2"))); } catch { return []; } };
async function cacheInfo() { const el = $("#clrInfo"); if (!el) return; let b = 0; for (const k of junkKeys()) b += (k.length + (localStorage.getItem(k) || "").length) * 2;
  let sw = 0; try { const e = await navigator.storage?.estimate?.(); sw = e?.usageDetails?.caches || 0; } catch { }
  el.textContent = `önbellek ~${PA.num((b + sw) / 1048576, 1)} MB`; }
// Only discard replaceable application caches. Preserve sessions, shares and private keys.
async function cleanTemporary(manual) {
  const names = globalThis.caches ? await caches.keys().catch(() => []) : [];
  for (const name of names) {
    const match = /^pa-v(\d+)(-photo|-thumb)?$/.exec(name);
    if (match && (+match[1] < MY_V || (manual && +match[1] === MY_V && match[2])))
      await caches.delete(name);
    if (manual && /^pa-(?:foto\d+-|ocr\d)/.test(name)) await caches.delete(name);
  }
  for (const pair of document.cookie.split(";")) {
    const name = pair.split("=")[0].trim();
    if (!/^pa-(?:coinimg|logo-miss|i18n|cyrx-cache|tr)(?:-[\w-]+)?$/.test(name)) continue;
    for (const path of new Set(["/",new URL(".",location.href).pathname]))
      document.cookie = name+"=; Max-Age=0; Path="+path;
  }
}
if ($("#clrCache")) { $("#clrCache").onclick = async e => {
    const btn=e.currentTarget;
    btn.disabled=true;
    try {
      const keys=junkKeys();
      for (const k of keys) localStorage.removeItem(k);
      await cleanTemporary(true);
      await cacheInfo();
      PA.toast("Geçici görseller ve önbellek temizlendi.");
    } catch { PA.toast("Bazı geçici dosyalar temizlenemedi."); }
    finally {btn.disabled=false;}
  };
  document.addEventListener("click", e => { if (e.target.closest('[data-tab="ayar"]')) setTimeout(cacheInfo, 300); }); setTimeout(cacheInfo, 3000); }

/* ---- Sürüm kontrolü: yeni sürüm yayınlanınca uyar, bir kez kendiliğinden yenile ---- */
const MY_V = +document.querySelector('meta[name="app-version"]')?.content || 0;
/* v1043: 4,5 sn idi; service worker değişmeyen modülleri yeni önbelleğe taşımadan eskisini siliyordu (sw.js tasi, o da taşıyınca siler) */
setTimeout(()=>cleanTemporary(false).catch(()=>{}),90e3);
async function hardReload() {
  try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch { }

  location.reload();
}
async function checkVersion() {
  try { const v = (await (await fetch("version.json?t=" + Date.now(), { cache: "no-store" })).json()).v;
    if (v > MY_V) { if (!sessionStorage.getItem("pa-reloaded-" + v)) { sessionStorage.setItem("pa-reloaded-" + v, "1"); return hardReload(); } $("#updBar").hidden = false; } } catch { }
}
$("#updBtn").onclick = hardReload;
checkVersion(); setInterval(checkVersion, 5 * 60e3); document.addEventListener("visibilitychange", () => { if (!document.hidden) checkVersion(); });
["#appVer", "#appVer2"].forEach(id => { const el = $(id); if (el) el.textContent = "sürüm " + MY_V; });

/* ---- Telefona yükleme (PWA) ---- */
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredPrompt = e; $("#installBtn").hidden = false; });
$("#installBtn").onclick = async () => { if (!deferredPrompt) return go("ayar"); deferredPrompt.prompt(); const r = await deferredPrompt.userChoice; deferredPrompt = null; $("#installBtn").hidden = true; if (r.outcome === "accepted") PA.toast("Uygulama yükleniyor"); };
window.addEventListener("appinstalled", () => { $("#installBtn").hidden = true; PA.toast("Uygulama ana ekrana eklendi"); });
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => { });
// Keyboard and address bar motion change height on mobile, not layout width.
let rz, layoutWidth=innerWidth;
window.addEventListener("resize", () => {
  clearTimeout(rz);
  if (innerWidth !== layoutWidth) rz=setTimeout(()=>{layoutWidth=innerWidth;PA.renderSoon();},250);
});
/* ---- Açılış ---- */
(() => { const d = new Date(); d.setMonth(2); d.setDate(26); if (d < new Date()) d.setFullYear(d.getFullYear() + 1); $("#pDate").value = d.toISOString().slice(0, 10); })();
applyTheme(); $("#ccy").value = S.settings.ccy; tKindUpd(); PA.liveStart(); PA.flowsStart(); PA.alertsStart(); PA.optLiveStart?.(); go(location.hash.slice(1) || "panel", false);
(async () => {
  await PA.loadDaily(); render();
  await Promise.all([PA.loadMarket(), PA.scanAllWallets()]);
  if (S.wallets.length) await PA.loadMarket();
  stamp(); render();
  if (!$("#pTarget").value) { const p = M.prices.bitcoin?.usd; if (p) { $("#pTarget").value = Math.round(p * 1.25 / 1000) * 1000; if (tab === "opsiyon") PA.calcProb(); } }
})();
setInterval(async () => { await PA.loadMarket(); stamp(); PA.renderSoon(); }, 5 * 60 * 1000);
setInterval(async () => { await PA.scanAllWallets(); PA.renderSoon(); }, 15 * 60 * 1000);
setInterval(async () => { await PA.loadDaily(); PA.renderSoon(); }, 60 * 60 * 1000);
})();
