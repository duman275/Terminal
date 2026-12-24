/* Quantico – arayüz katmanı: sekme simgeleri, telefonda alt gezinme çubuğu ve "Menü" sayfası.
   Sekme mantığı app.js/mode.js'de kalır; burası yalnızca #tabs düğmelerini yansıtır (tıklama = asıl sekme düğmesine tıklama). */
"use strict";
(() => {
const { $, $$ } = PA;
const P = {
  vega: '<circle cx="7" cy="10" r="4"/><circle cx="17" cy="10" r="4"/><path d="M3 10V4l5 2m13 4V4l-5 2M10 14l2 3 2-3M5 15q7 10 14 0"/>',
  ece: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  asli: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>',
  ela: '<path d="M4 14a8 8 0 0 1 16 0"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  cyra: '<circle cx="12" cy="9" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/><path d="m19 3 .7 1.6L21 5l-1.3.6L19 7l-.7-1.4L17 5l1.3-.4z"/>',
  panel: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  canli: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  kars: '<path d="M3 20h18"/><path d="m4 15 5-6 4 3 7-8"/><path d="m4 18 5-3 4 1 7-5" stroke-dasharray="2 2.5"/>',
  sektor: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><path d="M13 17h8M17 13v8"/>',
  portfoy: '<path d="M21 12a9 9 0 1 1-9-9v9z"/><path d="M15 3.4A9 9 0 0 1 20.6 9H15z"/>',
  cuzdan: '<path d="M4 7.5V18a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-3"/><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3"/><path d="M20 12h-4a2 2 0 0 0 0 4h4z"/>',
  bot: '<rect x="4.5" y="8" width="15" height="11" rx="3"/><path d="M12 4v4M9.5 13h.01M14.5 13h.01M9.5 16h5"/>',
  haber: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2"/><path d="M8 9h5M8 13h5"/>',
  hype: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  var: '<path d="M4 5l8 14 8-14"/>',
  lighter: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  metric: '<path d="M5 20V11M11 20V5M17 20v-6M3 20h18"/>',
  spx: '<path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4l-5.3 3 1.2-6-4.5-4.1 6-.7z"/>',
  zincir: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  likid: '<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 2 1.5 3 2.5 3 0-3-1-5 0-8z"/>',
  transfer: '<path d="M4 8h15l-3.5-3.5M20 16H5l3.5 3.5"/>',
  opsiyon: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
  perp: '<path d="M7 3v4M7 15v6M17 3v7M17 17v4"/><rect x="5" y="7" width="4" height="8" rx="1"/><rect x="15" y="10" width="4" height="7" rx="1"/>',
  airdrop: '<path d="M3 11a9 9 0 0 1 18 0z"/><path d="m3 11 9 8 9-8M12 11v8"/>',
  hisse: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  duygu: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
  ajan: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  oneri: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  ayar: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M2.5 12h3M18.5 12h3M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  wc: '<circle cx="12" cy="12" r="8"/><path d="m8 9 2.5 7L12 11l1.5 5L16 9"/>',
  gn: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/><path d="M3 12h3M18 12h3"/>',
  borsa: '<path d="M4 10 12 5l8 5z"/><path d="M5 20h14M7 12v6M12 12v6M17 12v6"/><path d="M1 15h3M23 15h-3"/>',
  altin: '<path d="M3 18h8l-1.5-5h-5z"/><path d="M13 18h8l-1.5-5h-5z"/><path d="M8 11h8l-1.5-5h-5z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
};
/* her sekmenin kendi rengi (simgeler renkli) */
const COL = { panel: "#6366f1", cyra: "#22c3d6", ela: "#3eb489", asli: "#8b5cf6", ece: "#3b82f6", vega: "#f97316", canli: "#ef4444", kars: "#f43f5e", sektor: "#0ea5e9", altin: "#eab308", portfoy: "#8b5cf6", cuzdan: "#f59e0b", bot: "#14b8a6", haber: "#3b82f6", zincir: "#06b6d4",
  likid: "#f97316", transfer: "#10b981", opsiyon: "#a855f7", perp: "#0ea5e9", airdrop: "#ec4899", hisse: "#22c55e", duygu: "#eab308",
  ajan: "#d946ef", oneri: "#f59e0b", ayar: "#64748b", hype: "#2dd4bf", var: "#3b82f6", lighter: "#a3a3a3", metric: "#38bdf8", spx: "#eab308", wc: "#22c55e", borsa: "#f97316", gn: "#10b981", menu: "currentColor" };
PA.tabColor = k => COL[k] || "#6366f1";
const ico = (k, s = 20) => `<svg class="ti" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${COL[k] || "currentColor"}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k] || P.panel}</svg>`;
PA.ico = ico;
/* platform sekmeleri: kendi logoları. Metric depoda (icons/brand, Metric uygulamasının simgesi); diğerleri CoinGecko'nun herkese açık resim adresi
   (uygulamanın coin simgeleri de buradan gelir). Yüklenemezse sıradaki adres, hiçbiri olmazsa çizgi simge. */
const CG = "https://coin-images.coingecko.com/coins/images/";
const BRAND = {
  hype: ["https://app.hyperliquid.xyz/coins/HYPE.svg", CG + "50882/small/hyperliquid.jpg"],
  var: [CG + "102174412/small/Logo_Black.png", CG + "102180344/small/7.png"],
  lighter: [CG + "71121/small/lighter.png"],
  metric: ["icons/brand/metric.svg"],
  wc: ["icons/brand/wc.svg"],
  get cyra() { let k = "r1"; try { const c = JSON.parse(localStorage.getItem("pa-cyra") || "{}"); k = String(c.avIcon || "r1"); } catch { }   /* v438: sekme simgesi ayrı seçilir; v446: varsayılan Cyra 1 */
    return [/^x\d+-\d+$/.test(k) ? `__cyx/${k}.jpg` : /^r\d+$/.test(k) ? `icons/brand/cyra/${k}m.jpg` : `icons/brand/cyra-${["3", "4", "5"].includes(k) ? k : 3}.jpg`]; },
  vega: ["icons/brand/vega-s.jpg"],
  get asli() { let k = ""; try { const c = JSON.parse(localStorage.getItem("pa-cyra") || "{}"); k = String(c.asli?.slot?.simge || ""); } catch { }   /* Aslı: orijinal fotoğrafları gelene kadar kendi renginde rozet */
    return [/^a\d+$/.test(k) ? `icons/brand/cyra/${k}t.jpg` : "icons/brand/cyraasli.svg"]; },
  get ece() { if(PA.cyraEce?.img)return [PA.cyraEce.img("simge","t")]; let k = ""; try { k = String(JSON.parse(localStorage.getItem("pa-ece") || "{}").simge || ""); } catch { }   /* Ece: 4 saatlik görsel döngüsü (cyraece.js) */
    return [/^b\d+$/.test(k) ? `icons/brand/cyra/${k}t.jpg` : "icons/brand/cyraece.svg"]; },
  get ela() { let k = "e1"; try { const c = JSON.parse(localStorage.getItem("pa-cyra") || "{}"); k = String(c.ela?.slot?.simge || "e1"); } catch { }   /* v503: Ela sekme simgesi kendi fotoğrafı */
    return [/^(e\d+|r\d+)$/.test(k) ? `icons/brand/cyra/${k}t.jpg` : "icons/brand/cyra/e1t.jpg"]; },
  borsa: ["icons/brand/borsa.svg"],
  spx: [CG + "31401/small/centeredcoin_%281%29.png"],
};
const bico = (k, s = 20) => { let L = BRAND[k]; if (!L) return ico(k, s);
  try { const u = /^(?:asli|ela|ece|cyra)$/.test(k) && PA.face810?.(k, "simge", "t"); if (u) L = [u, ...L]; } catch { }   /* menüde o anki sekme görseli; harf rozeti kalmasın */
  return `<img class="ti tlogo${k === "var" || k === "lighter" ? " nobg" : k === "wc" ? " dkinv" : ""}" src="${L[0]}" data-alt="${L.slice(1).join(" ")}" data-k="${k}" width="${s}" height="${s}" alt="" loading="lazy" decoding="async">`; };
document.addEventListener("error", e => { const im = e.target; if (!(im instanceof HTMLImageElement) || !im.classList.contains("tlogo")) return;
  const rest = (im.dataset.alt || "").split(" ").filter(Boolean); if (rest.length) { im.dataset.alt = rest.slice(1).join(" "); im.src = rest[0]; return; }
  const sz = +im.getAttribute("width") || 20; im.outerHTML = ico(im.dataset.k, sz); }, true);
/* telefonda alttaki 5 sekme (+ Menü) */
const BAR = [["panel", "Panel"], ["canli", "Piyasa"], ["portfoy", "Portföy"], ["cuzdan", "Cüzdan"], ["bot", "Bot"]];
const tabs = () => $$("#tabs button[data-t]");
const visible = b => !b.classList.contains("tabhid");
const label = b => b.textContent.trim();

const allowedIcon = id => !["cyra","ela","asli","ece","vega"].includes(id) || PA.isOwner?.();
function decorate() { for (const b of tabs()) if (allowedIcon(b.dataset.t) && !b.querySelector(".ti")) b.insertAdjacentHTML("afterbegin", bico(b.dataset.t, 18)); }

const shortcutKey = "pa-mobile-shortcuts";
const defaults = BAR.slice(1).map(([id])=>id);
const shortNames = new Map([...BAR,["haber","Haber"],["ayar","Ayarlar"],["kars","Kıyas"],["zincir","Zincir"],["altin","Emtia"],["likid","Likid."],["opsiyon","Opsiyon"],["oneri","Öneri"],["hisse","Hisse"],["transfer","Akış"],["borsa","Borsa"],["sektor","Sektör"]]);
function allowedTabs(){
  return new Map(tabs().filter(b=>visible(b)&&!PA.tabHidden?.(b.dataset.t)).map(b=>[b.dataset.t,b]));
}
function readShortcuts(){
  try {
    const a=JSON.parse(localStorage.getItem(shortcutKey));
    if(Array.isArray(a)&&a.length<=4&&a.every(x=>typeof x==="string"))return a;
  } catch {}
  return defaults;
}
const RANK=["asli","ela","ece","cyra","vega"];
function cleanSlots(ids,map){
  const slots=[...new Set(ids.filter(id=>id!=="panel"&&map.has(id)))].slice(0,4);
  const rank=RANK;
  const ordered=rank.filter(id=>slots.includes(id));
  return slots.map(id=>rank.includes(id)?ordered.shift():id);
}
function renderBar(){
  const map=allowedTabs(),ids=["panel",...cleanSlots(readShortcuts(),map)];
  const key=JSON.stringify(ids.map(id=>[id,map.has(id)?label(map.get(id)):""]));
  if(bar.dataset.layout===key)return;
  bar.dataset.layout=key;
  for(const b of bar.querySelectorAll("button:not([aria-haspopup])"))b.remove();
  for(const id of ids){
    const b=document.createElement("button"),name=document.createElement("span");
    const full=map.has(id)?label(map.get(id)):"Panel";
    b.type="button";b.dataset.bn=id;b.setAttribute("aria-label",full);
    name.textContent=shortNames.get(id)||full.split(/\s/)[0];
    b.innerHTML=bico(id,22);b.append(name);
    bar.insertBefore(b,bar.querySelector("[aria-haspopup]"));
  }
}
function editShortcuts(){
  const map=allowedTabs(), current=cleanSlots(readShortcuts(),map);
  const box=sheet.querySelector(".tsbox");
  box.innerHTML='<div class="tshd"><b>Alt menü</b><button type="button" class="btn" data-back>Vazgeç</button></div><div class="tsresults slot-editor"><p class="sub">Panel ve Menü sabit kalır. Dört kısayola kadar seç. Aynı sekmeyi seçersen iki sıra yer değiştirir.</p><div data-slots></div><p role="status"></p></div><div class="slot-actions"><button type="button" class="btn" data-reset>Varsayılan</button><button type="button" class="btn pri" data-save>Kaydet</button></div>';
  const selects=[],info=box.querySelector("[role=status]");
  const names=Array.from(map).filter(([id])=>id!=="panel").sort((a,b)=>label(a[1]).localeCompare(label(b[1]),"tr"));
  const preview=()=>{
    const show=selects.filter(s=>s.value).map(s=>shortNames.get(s.value)||s.selectedOptions[0].text);
    info.textContent=["Panel",...show,"Menü"].join("  ·  ");
  };
  for(let i=0;i<4;i++){
    const line=document.createElement("label"),s=document.createElement("select");
    line.textContent=String(i+1);s.setAttribute("aria-label",(i+1)+". kısayol");
    s.add(new Option("Boş bırak",""));
    for(const [id,b] of names)s.add(new Option(label(b),id));
    s.value=current[i]||"";selects.push(s);
    s.onchange=()=>{
      const j=selects.findIndex(x=>x!==s&&s.value&&x.value===s.value);
      if(j>=0)selects[j].value=current[i]||"";
      selects.forEach((x,k)=>current[k]=x.value);preview();
    };
    line.append(s);box.querySelector("[data-slots]").append(line);
  }
  preview();
  box.querySelector("[data-back]").onclick=()=>{closeSheet();openSheet();};
  box.querySelector("[data-reset]").onclick=()=>{
    const ids=cleanSlots(defaults,allowedTabs());
    selects.forEach((s,i)=>current[i]=s.value=ids[i]||"");preview();
  };
  box.querySelector("[data-save]").onclick=()=>{
    const ids=cleanSlots(selects.map(s=>s.value),allowedTabs());
    try{localStorage.setItem(shortcutKey,JSON.stringify(ids));}
    catch{info.textContent="Depolama kullanılamıyor. Düzen kaydedilmedi.";return;}
    sync();closeSheet();
  };
  box.querySelector("[data-back]").focus({preventScroll:true});
}
window.addEventListener("storage",e=>{if(e.key===shortcutKey&&bar){closeSheet();sync();}});

let bar, sheet;
function build() {
  bar = document.createElement("div"); bar.id = "botNav"; bar.setAttribute("role", "navigation"); bar.setAttribute("aria-label", "Ana sekmeler");
  bar.innerHTML = `<button type="button" data-bn="__menu" aria-haspopup="dialog">${ico("menu", 22)}<span>Menü</span></button>`;
  document.body.appendChild(bar);
  sheet = document.createElement("dialog"); sheet.id = "tabSheet"; sheet.hidden = true; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-label", "Tüm sekmeler");
  sheet.oncancel=e=>{e.preventDefault();closeSheet();};
  document.body.appendChild(sheet);
}
const groups = [
  ["Sık kullanılanlar","panel canli portfoy cuzdan bot ayar"],
  ["Asistanlar","asli ela ece cyra vega ajan"],
  ["Piyasalar","kars sektor altin hisse borsa perp opsiyon"],
  ["Araştırma","haber zincir gn likid transfer duygu oneri airdrop"],
  ["Projeler","wc hype var lighter metric spx"]
];
/* veri rehberi (views1.js) için veri türüne göre gruplar; menü düzeninden ayrı */
PA.dataSections=[
  ["Piyasa ve fiyatlar",["canli","kars","sektor","altin","hisse"]],
  ["Portföy ve hesaplar",["portfoy","cuzdan"]],
  ["Zincir üstü ve para akışı",["zincir","gn","borsa","transfer"]],
  ["Türevler ve risk",["likid","opsiyon","perp"]],
  ["Haberler ve görüşler",["haber","duygu","ajan","oneri","wc"]],
  ["Projeler ve airdroplar",["airdrop","hype","var","lighter","metric","spx"]]
];
PA.sekmeGorunum=(id,renk,gorsel,once)=>{ if(!/^(data:image\/|icons\/)/.test(gorsel||""))return; BRAND[id]=[gorsel]; COL[id]=renk; const i=RANK.indexOf(once); if(i>=0)RANK.splice(i,0,id); const g=groups.find(x=>x[1].split(" ").includes(once)); if(g)g[1]=g[1].split(" ").flatMap(x=>x===once?[id,x]:[x]).join(" "); };
const fold = s => s.toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ı/g,"i").trim();
const matchTab = (b,q) => fold(label(b)+" "+b.dataset.t).includes(fold(q));
function sheetHtml() {
  const cur = PA.curTab?.(), list=[...allowedTabs().values()], used=new Set();
  const sections=[...groups,["Diğer",""]].map(([name,ids])=>{
    const arr=list.filter(b=>!used.has(b)&&(!ids||ids.split(" ").includes(b.dataset.t)));
    if(!arr.length)return "";
    return '<div class="tsgroup"><h3>'+name+'</h3><div class="tsgrid">'+arr.map(b=>{
      used.add(b);
      const id=b.dataset.t;
      return '<button type="button" data-ts="'+id+'" '+(id===cur?'class="on" aria-current="page"':'')+'>'+bico(id,21)+'<span>'+PA.esc(label(b))+'</span></button>';
    }).join("")+'</div></div>';
  }).join("");
  return '<div class="tsbox"><div class="tshd"><b>Sekmeler</b><button type="button" class="btn" data-editbar>Alt menüyü düzenle</button><button type="button" class="btn" data-tsx aria-label="Kapat">✕</button></div><input type="search" placeholder="Sekme ara" aria-label="Sekme ara" enterkeyhint="go"><div class="tsresults">'+sections+'<p role="status" hidden>Uygun sekme bulunamadı.</p></div></div>';
}
function openSheet(){
  sheet.innerHTML=sheetHtml();
  sheet.querySelector("[data-editbar]").onclick=editShortcuts;
  sheet.hidden=false;
  sheet.showModal();
  document.documentElement.classList.add("ts-open");
  bar.querySelector("[aria-haspopup]").setAttribute("aria-expanded","true");
  const input=sheet.querySelector("input"),results=sheet.querySelector(".tsresults");
  input.oninput=()=>{
    const map=new Map(tabs().filter(visible).map(b=>[b.dataset.t,b]));
    for(const b of results.querySelectorAll("[data-ts]")){
      const tab=map.get(b.dataset.ts);
      b.hidden=!tab||!matchTab(tab,input.value);
    }
    for(const g of results.querySelectorAll(".tsgroup"))g.hidden=!g.querySelector("button:not([hidden])");
    results.querySelector("p").hidden=!!results.querySelector("button:not([hidden])");
    results.scrollTop=0;
  };
  input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing)results.querySelector("button:not([hidden])")?.click();};
}
function closeSheet(){
  if(!sheet||sheet.hidden)return;
  sheet.close();sheet.hidden=true;
  document.documentElement.classList.remove("ts-open");
  bar.querySelector("[aria-haspopup]").setAttribute("aria-expanded","false");
}
function desktopSearch(){
  const nav=$("#tabs"), input=document.createElement("input");
  input.type="search";input.id="sideFind";input.placeholder="Sekme ara";input.setAttribute("aria-label","Sekme ara");
  nav.prepend(input);
  const media=matchMedia("(min-width:1100px)");
  const filter=()=>{
    const q=media.matches?input.value:"";
    for(const b of tabs())b.classList.toggle("query-miss",!!q&&!matchTab(b,q));
    nav.classList.toggle("query-active",!!q);
  };
  input.oninput=filter;
  input.onkeydown=e=>{
    if(e.key==="Enter"&&!e.isComposing){
      const found=tabs().find(b=>visible(b)&&matchTab(b,input.value));if(!found)return;
      input.value="";filter();found.click();found.scrollIntoView({block:"nearest"});
    }
    if(e.key==="Escape"){input.value="";filter();}
  };
  media.addEventListener("change",filter);
  matchMedia("(max-width:760px)").addEventListener("change",closeSheet);
}
function go(t) { const b = tabs().find(x => x.dataset.t === t); if (b) b.click(); else PA.go?.(t); scrollTo({ top: 0 }); }
function sync() {
  heads();
  const cur = PA.curTab?.(); if (!bar) return;
  renderBar();
  let inBar = false;
  for (const b of bar.querySelectorAll("[data-bn]")) { const t = b.dataset.bn; if (t === "__menu") continue; const tb = tabs().find(x => x.dataset.t === t);
    const hide=!!tb && !visible(tb); if(b.hidden!==hide)b.hidden=hide; const on = t === cur; b.classList.toggle("on", on); if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current"); if (on) inBar = true; }
  const m = bar.querySelector('[data-bn="__menu"]'); const tb = tabs().find(x => x.dataset.t === cur);
  m.classList.toggle("on", !inBar); if(m.querySelector("span").textContent!=="Menü")m.querySelector("span").textContent="Menü";
  /* platform sekmesi açıksa Menü düğmesinde o sekmenin logosu */
  const mk = !inBar && BRAND[cur] ? cur : "menu";
  if (m.dataset.ik !== mk) { m.dataset.ik = mk; m.querySelector(".ti")?.remove(); m.insertAdjacentHTML("afterbegin", mk === "menu" ? ico("menu", 22) : bico(mk, 22)); }
}
document.addEventListener("click", e => {
  const jump=e.target.closest("[data-pfj]");
  if(jump){
    const target=document.getElementById(jump.dataset.pfj)?.closest(".card");
    if(target){target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:"start"});}
    return;
  }
  const bn = e.target.closest("[data-bn]"); if (bn) { if (bn.dataset.bn === "__menu") { sheet.hidden ? openSheet() : closeSheet(); } else { closeSheet(); if(allowedTabs().has(bn.dataset.bn))go(bn.dataset.bn); } return; }
  const hl = e.target.closest("#homeLink"); if (hl) { e.preventDefault(); closeSheet(); document.querySelectorAll("#sdModal,#assetModal").forEach(m => { if (!m.hidden) m.querySelector("#sdClose,#avClose")?.click(); }); go("panel"); return; }
  const ts = e.target.closest("[data-ts]"); if (ts) { closeSheet(); if(!PA.tabHidden(ts.dataset.ts)) go(ts.dataset.ts); return; }
  if (e.target.closest("[data-tsx]") || e.target === sheet) closeSheet();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && sheet && !sheet.hidden) closeSheet(); });
/* Yenile düğmesi: telefonda yalnızca simge */
function header() {
  const logo=$("#appLogo");
  if(logo){
    const applyLogo=()=>{logo.closest(".lgw").hidden=!logo.naturalWidth;};
    logo.addEventListener("error",applyLogo);logo.addEventListener("load",applyLogo);
    if(logo.complete)applyLogo();
  }
  const r = $("#refresh"); if (r && !r.querySelector("svg")) { r.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg> <span class="lbl">Verileri yenile</span>`; r.setAttribute("aria-label", "Verileri yenile"); }
  const s = $("#searchBtn"); if (s && !s.querySelector(".lbl")) { const t = [...s.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()); if (t) { const sp = document.createElement("span"); sp.className = "lbl"; sp.textContent = t.textContent.trim(); t.replaceWith(" ", sp); } }
}
/* her sekmenin başında simge/logo + ad (platformlarda logo, diğerlerinde renkli simge) */
function heads() {
  for (const tb of tabs()) { const k = tb.dataset.t; const sec = document.getElementById("t-" + k);
    if (!allowedIcon(k) || !sec || Array.from(sec.children).some(n=>n.classList.contains("tabhd"))) continue;
    const ic = BRAND[k] ? bico(k, 22) : `<span class="tabic" style="--c:${COL[k] || "#6366f1"}">${ico(k, 18)}</span>`;
    sec.insertAdjacentHTML("afterbegin", `<div class="tabhd" style="--c:${COL[k] || "var(--accent)"}">${ic}<b>${PA.esc(label(tb))}</b></div>`); }
}
/* koyu zeminli logolar (.nobg): zemin açık mı koyu mu → kökte lt-bg sınıfı (siyah kare zemin görünmesin) */
function lum() { const c = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [0, 0, 0];
  const L = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; document.documentElement.classList.toggle("lt-bg", L > 0.55); }
function init() {
  decorate(); heads(); requestAnimationFrame(() => setTimeout(lum, 0));   /* v864 (hız): stil ölçümü açılıştaki uzun görevden ayrıldı */
  if(!PA.isOwner?.()) PA.privReady?.then(()=>{decorate(); sync();});
  new MutationObserver(() => setTimeout(lum, 50)).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-accent"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => setTimeout(lum, 50)); header(); build(); desktopSearch(); sync();
  setInterval(() => { if (bar && !bar.isConnected) document.body.appendChild(bar); if (sheet && !sheet.isConnected) document.body.appendChild(sheet); }, 2000);
  const nav = $("#tabs"); if (nav) { let q864 = 0; new MutationObserver(() => { if (q864) return; q864 = requestAnimationFrame(() => { q864 = 0; decorate(); sync(); }); }).observe(nav, { subtree: true, attributes: true, attributeFilter: ["class"], childList: true }); }   /* v864: art arda değişiklikler karede bir kez */
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
