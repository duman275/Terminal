/* Quantico – görünümler 1: Panel, Portföy, Cüzdanlar, Zincir üstü, Hisseler */
"use strict";
(() => {
const { $, esc, S, M } = PA;
const V = PA.views = {};

const card = (title, body, extra = "") => `<div class="card" ${extra}><h2>${title}</h2>${body}</div>`;
PA.card = card;
const sigRow = s => {
  const sc = s.key === "dom" ? s.altScore : s.score;
  const lbl = s.key === "dom" ? (sc > 0.2 ? "Alt lehine" : sc < -0.2 ? "BTC lehine" : "Nötr") : (sc > 0.2 ? "Pozitif" : sc < -0.2 ? "Negatif" : "Nötr");
  return `<div class="sig"><div><div class="n">${esc(s.name)} <span class="chip">${esc(s.who)}</span>${PA.NOSCORE?.has(s.key) && s.key !== "dom" ? ' <span class="chip" title="Geriye dönük testte sonraki getirilerle ilişkisiz çıktı">skora katılmaz</span>' : ""}</div><div class="x">${s.note}</div></div>
    <div class="sigv"><div>${esc(s.val)}</div><div class="x ${PA.cls(sc)}">${lbl}</div></div></div>`;
};
PA.sigRow = sigRow;

/* -------- Tahmin karşılaştırma tablosu (Claude senaryosu vs opsiyon piyasası vs döngü) -------- */
PA.forecastTable = (asset = "BTC") => {
  const fc = (M.intel?.forecasts || []).filter(f => f.asset === asset);
  const spot = asset === "BTC" ? M.prices.bitcoin?.usd : M.prices.ethereum?.usd;
  const dates = fc.length ? fc.map(f => ({ label: f.horizon, date: f.date, f })) :
    [3, 6].map(m => { const d = new Date(); d.setMonth(d.getMonth() + m); return { label: m + " ay", date: d.toISOString().slice(0, 10) }; });
  const rows = dates.map(({ label, date, f }) => {
    const iv = PA.ivForDate(asset, date);
    const q = z => iv ? PA.lnQuantile(iv.F, iv.iv, iv.T, z) : null;
    return `<tr><td><b>${esc(label)}</b><div class="sub">${PA.fmtDate(date)}</div></td>
      <td class="r">${iv ? PA.usd(q(PA.Z[10])) + " – " + PA.usd(q(PA.Z[90])) : "—"}<div class="sub">medyan ${PA.usd(q(0))} · IV %${iv ? PA.num(iv.iv, 0) : "—"}</div></td>
      <td class="r">${f ? `<span class="neg">${PA.usd(f.bear)}</span> / <b>${PA.usd(f.base)}</b> / <span class="pos">${PA.usd(f.bull)}</span>` : '<span class="sub">günlük güncelleme bekleniyor</span>'}
        ${f ? `<div class="sub">olasılık %${f.pBear}/%${f.pBase}/%${f.pBull}</div>` : ""}</td>
      <td class="r">${f && spot ? PA.pct((f.base / spot - 1) * 100) : "—"}</td></tr>`;
  }).join("");
  return `<div class="scroll"><table><tr><th>Vade</th><th class="r">Opsiyon piyasası (%10–%90)</th><th class="r">Claude senaryosu (ayı / baz / boğa)</th><th class="r">Baz vs spot</th></tr>${rows}</table></div>`;
};

/* ================= PANEL ================= */
V.panel = () => {
  const r = PA.recommend(), h = r.h; const btc = M.prices.bitcoin; const I = M.intel;
  const pnl = h.cost ? (h.total / h.cost - 1) * 100 : null;
  const k = [
    ["Portföy değeri", PA.money(h.total), pnl == null ? "" : `<span class="${PA.cls(pnl)}">${PA.pct(pnl)} maliyete göre</span>`],
    ["Bitcoin", PA.money(btc?.usd ?? M.markets?.onchain?.price), `<span class="${PA.cls(btc?.usd_24h_change)}">${PA.pct(btc?.usd_24h_change)} 24s</span>`],
    ["Ethereum", PA.money(M.prices.ethereum?.usd), `<span class="${PA.cls(M.prices.ethereum?.usd_24h_change)}">${PA.pct(M.prices.ethereum?.usd_24h_change)} 24s</span>`],
    ["BTC dominansı", M.calc?.dom ? "%" + M.calc.dom.toFixed(1) : "—", M.calc?.mc != null ? `Toplam piyasa <span class="${PA.cls(M.calc.mc)}">${PA.pct(M.calc.mc)}</span>` : ""],
    ["Bileşik skor", (r.composite * 100).toFixed(0), r.composite > 0.25 ? '<span class="pos">Risk-açık</span>' : r.composite < -0.25 ? '<span class="neg">Savunmacı</span>' : "Nötr"],
  ];
  $("#kpis").innerHTML = k.map(([a, b, c]) => `<div class="card stat"><div class="k">${a}</div><div class="v">${b}</div><div class="d">${c}</div></div>`).join("");

  $("#intelCard").innerHTML = I ? `<div class="flex"><h2>Claude günlük özeti</h2><span class="sub">${PA.ago(I.updated)} güncellendi</span></div>
      ${I.stance ? `<div class="flex" style="margin:4px 0 8px"><span class="pill ${I.stance.score > 0.15 ? "good" : I.stance.score < -0.15 ? "bad" : ""}">${esc(I.stance.label)}</span><span class="sub">skor ${(I.stance.score * 100).toFixed(0)}</span></div>` : ""}
      <p class="lead">${esc(I.summary || "")}</p>
      ${I.stance?.rationale ? `<p class="sub">${esc(I.stance.rationale)}</p>` : ""}
      ${(I.events || []).length ? `<h3 style="margin-top:12px">Yaklaşan olaylar</h3><div class="evlist">${I.events.slice(0, 6).map(e => `<div><b>${PA.fmtDate(e.date)}</b> ${esc(e.title)}</div>`).join("")}</div>` : ""}`
    : `<h2>Claude günlük özeti</h2><div class="sub">Henüz günlük özet yok. Zamanlanmış Claude görevi her sabah data/intel.json dosyasını günceller.</div>`;

  $("#fcPanel").innerHTML = `<div class="flex"><h2>BTC öngörü karşılaştırması</h2><a href="#opsiyon" class="sub">Döngü & opsiyon →</a></div>${PA.forecastTable("BTC")}`;

  if (M.btc) {
    const data = M.btc.map(p => [p[0], p[1]]); const closes = data.map(d => d[1]); const e = PA.emaSeries(closes, 147);
    const s140 = closes.map((_, i) => i >= 139 ? PA.sma(closes.slice(i - 139, i + 1)) : null);
    const oc = M.markets?.onchain;
    PA.lineChart($("#btcChart"), [
      { data, color: "var(--c1)", dot: true },
      { data: data.map((d, i) => [d[0], s140[i]]), color: "var(--c3)", w: 1.5 },
      { data: data.map((d, i) => [d[0], i >= 139 ? e[i] : null]), color: "var(--c3)", w: 1.5, dash: true },
      ...(oc?.weekly ? [{ data: oc.weekly.filter(w => +new Date(w[0]) >= data[0][0]).map(w => [w[0], w[2]]), color: "var(--c4)", w: 1.5 }] : []),
    ], { fmt: v => "$" + (v / 1000).toFixed(0) + "k", label: "Bitcoin 1 yıllık fiyat, destek bandı ve gerçekleşmiş fiyat" });
  } else $("#btcChart").innerHTML = '<div class="sub">Grafik verisi alınamadı.</div>';

  const groups = {}; r.sigs.forEach(s => (groups[s.group] = groups[s.group] || []).push(s));
  $("#signals").innerHTML = Object.entries(groups).map(([g, a]) => `<div class="glabel">${g}</div>${a.map(sigRow).join("")}`).join("") || '<div class="sub">Yükleniyor…</div>';

  const c = r.c;
  const m = (v, l) => `<div class="mrow"><div class="flex"><span>${l}</span><b class="${PA.cls(v)}">${v == null ? "Girilmedi" : (v * 100).toFixed(0)}</b></div>${PA.meter(v == null ? null : (v + 1) / 2)}</div>`;
  const iu = PA.M?.intel?.updated, iuT = iu ? new Date(iu) : null, iAge = iuT ? (Date.now() - iuT) / 36e5 : null;
  $("#consensus").innerHTML = m(r.market, "Piyasa + zincir üstü sinyaller · canlı") + m(c.all, "Analistler (sen + Claude taraması)") + m(r.live?.makro ?? c.makro, "Makro (analist + Claude)") + m(r.live?.dongu ?? c.dongu, "Döngü (analist + döngü/zincir sinyalleri)") + m(r.live?.mikro ?? c.mikro, "Mikro / Teknik (analist + trend/opsiyon)") + `<div class="mrow"><div class="flex"><span><b>Bileşik skor</b> <span class="sub">sinyal %${r.eff?.market ?? "?"} · analist %${r.eff?.mix ?? "?"} · Claude %${r.eff?.intel ?? "?"}</span></span><b class="${PA.cls(r.composite)}">${(r.composite * 100).toFixed(0)}</b></div>${PA.meter((r.composite + 1) / 2)}</div>` + m(r.ai, "Claude günlük görüşü") +
    `<div class="sub">Canlı satır fiyatla sürekli güncellenir. Analistler: ${c.n}/${c.total} · ${c.mine} senin işaretlemen, ${c.ai} Claude'un taraması (hangisi daha yeniyse o sayılır)${c.last ? ` · en yeni görüş ${esc(c.last)}` : ""}. Claude günlük görüşü ${iuT ? `${PA.fmtDate ? PA.fmtDate(iu) : iu.slice(0, 10)}${iAge > 30 ? ` <span class="pill bad">${Math.round(iAge)} sa önce</span>` : ""}` : "yok"} (günde bir). Makro/Döngü/Mikro analist görüşüyle canlı sinyallerin karışımıdır; analist görüşü eskidikçe canlı sinyalin payı artar, böylece satırlar fiyatla birlikte güncel kalır. <a href="#haber">Güncelle →</a></div>`;

  const byPct = {}; Object.keys(PA.CATS).forEach(k => byPct[k] = h.total ? h.byCat[k] / h.total * 100 : 0);
  $("#allocMini").innerHTML = h.total ? PA.allocBar(byPct) + `<div class="legend" style="margin-top:10px">${Object.keys(PA.CATS).filter(k => byPct[k] > 0).map(k => `<span style="--dot:${PA.CAT_COL[k]}">${PA.CATS[k]} ${byPct[k].toFixed(1)}%</span>`).join("")}</div>`
    : `<div class="sub">Henüz varlık yok. <a href="#portfoy">Portföy ekle →</a> veya <a href="#cuzdan">cüzdan bağla →</a></div>`;
};

/* ================= PORTFÖY ================= */
/* In-memory filters leave source rows, cost calculations and saved preferences untouched. */
const normalizeData = x => String(x??"").toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ı/g,"i").trim();
const wordsMatch = (text,q) => {
  const value=normalizeData(text);
  return normalizeData(q).split(/\s+/).every(word=>value.includes(word));
};
const dataSections=[
  ["Piyasa ve fiyatlar",["canli","kars","sektor","altin","hisse"]],
  ["Portföy ve hesaplar",["portfoy","cuzdan"]],
  ["Zincir üstü ve para akışı",["zincir","gn","borsa","transfer"]],
  ["Türevler ve risk",["likid","opsiyon","perp"]],
  ["Haberler ve görüşler",["haber","duygu","ajan","oneri","wc"]],
  ["Projeler ve airdroplar",["airdrop","hype","var","lighter","metric","spx"]]
];
function initDataIndex(){
  const index=$("#dataIndex"),q=$("#dataQuery"),group=$("#dataGroup"),result=$("#dataResults");
  if(!index)return;
  const catalog=[];
  for(const [title,ids] of dataSections){
    for(const id of ids){
      const tab=document.querySelector('#tabs button[data-t="'+id+'"]'),section=document.getElementById("t-"+id);
      if(!tab||!section)continue;
      const name=tab.textContent.trim(),seen=new Set();
      const items=[];
      for(const h of section.querySelectorAll("h2")){
        if(h.closest("[hidden]:not(section),details,dialog,.modal"))continue;
        const copy=h.cloneNode(true);copy.querySelectorAll("button,select,input,.sub,.pill,.row").forEach(x=>x.remove());
        const title=copy.textContent.replace(/\s+/g," ").trim();
        if(title&&title!==name&&!seen.has(title)){items.push({title,h});seen.add(title);}
      }
      catalog.push({id,name,items,title});
    }
  }
  function show(){
    const permitted=catalog.filter(t=>!PA.tabHidden?.(t.id));
    const active=group.value;
    group.replaceChildren(new Option("Tüm kategoriler",""));
    for(const [name] of dataSections)if(permitted.some(t=>t.title===name))group.add(new Option(name,name));
    group.value=Array.from(group.options).some(o=>o.value===active)?active:"";
    render();
  }
  function render(){
    result.replaceChildren();
    let count=0;
    for(const [category] of dataSections){
      if(group.value&&group.value!==category)continue;
      const block=document.createElement("div");
      const title=document.createElement("h3");title.textContent=category;block.append(title);
      for(const t of catalog){
        if(t.title!==category||PA.tabHidden?.(t.id))continue;
        const prefix=category+" "+t.name;
        const hits=t.items.filter(x=>wordsMatch(prefix+" "+x.title,q.value));
        if(!hits.length&&!wordsMatch(prefix,q.value))continue;
        const add=(parent,label,h)=>{
          const btn=document.createElement("button");btn.type="button";btn.textContent=label;
          btn.onclick=()=>{
            if(PA.tabHidden?.(t.id))return show();
            PA.go(t.id);
            requestAnimationFrame(()=>{
              if(PA.curTab()!==t.id)return;
              const target=h?.isConnected&&h.getClientRects().length?h:document.getElementById("t-"+t.id);
              target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:"start"});
            });
          };
          parent.append(btn);
        };
        if(!hits.length)add(block,t.name);
        else{
          const details=document.createElement("details"),summary=document.createElement("summary");
          summary.textContent=t.name+" · "+hits.length;details.append(summary);
          details.open=!!q.value.trim();
          add(details,t.name+" sekmesini aç");
          for(const x of hits)add(details,x.title,x.h);
          block.append(details);
        }
        count++;
      }
      if(block.children.length>1)result.append(block);
    }
    $("#dataStatus").textContent=count?count+" sekme":"Eşleşme yok. Başka bir başlık dene veya filtreleri temizle.";
  }
  index.addEventListener("toggle",()=>{if(index.open)show();});
  q.oninput=render;group.onchange=render;
  $("#dataClear").onclick=()=>{q.value="";group.value="";show();q.focus();};
  new MutationObserver(()=>{if(index.open)show();}).observe($("#tabs"),{subtree:true,attributes:true,attributeFilter:["class"]});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initDataIndex);else initDataIndex();

let selectedCategory="";
function filterPositions(rows){
  const filter=$("#pfFilters"),q=$("#pfSearch"),src=$("#pfSource"),list=$("#pfGroups");
  filter.hidden=!rows.length;
  const match=rows.filter(r=>wordsMatch([r.sym,r.name,r.src,PA.CATS[r.cat]].join(" "),q.value)&&
    (!src.value||src.value===(r.kind==="option"?"option":r.wallet?"wallet":"manual")));
  const groups=new Map();
  for(const r of match){
    const key=Object.hasOwn(PA.CATS,r.cat)?r.cat:"diger";
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(r);
  }
  if(!groups.has(selectedCategory))selectedCategory="";
  const shown=selectedCategory?groups.get(selectedCategory):match;
  const subtotal=a=>a.reduce((s,r)=>s+(Number.isFinite(r.value)?r.value:0),0);
  const missing=shown.filter(r=>!Number.isFinite(r.value)).length;
  const controls=[["",match],...groups];
  const prior=list.scrollLeft;
  for(const [i,[key,a]] of controls.entries()){
    const b=list.children[i]||document.createElement("button");
    if(!b.parentNode){b.type="button";b.append(document.createElement("span"),document.createElement("strong"));list.append(b);}
    b.dataset.group=key;b.setAttribute("aria-pressed",String(key===selectedCategory));
    b.firstChild.textContent=(key?PA.CATS[key]:"Tümü")+" · "+a.length;
    b.lastChild.textContent=a.some(x=>Number.isFinite(x.value))?PA.money(subtotal(a)):"—";
  }
  while(list.children.length>controls.length)list.lastChild.remove();
  list.scrollLeft=prior;
  $("#pfMatch").textContent=shown.length?shown.length+" / "+rows.length+" kayıt · "+(missing===shown.length?"Değer yok":"Ara toplam "+PA.money(subtotal(shown)))+(missing?" · "+missing+" fiyat eksik":""):"Varlık bulunamadı.";
  return shown;
}
function filterHistory(trades){
  $("#tradeFilters").hidden=!trades.length;
  const side=$("#tradeSide").value,query=$("#tradeQuery").value;
  return trades.filter(t=>(!side||t.side===side)&&wordsMatch([t.sym,t.note,t.date,t.ccy].join(" "),query));
}
function initFilters(){
  const repaint=()=>{if(PA.curTab?.()==="portfoy")renderPortfolio(true);};
  for(const id of ["#pfSearch","#tradeQuery"])$(id).oninput=repaint;
  for(const id of ["#pfSource","#tradeSide"])$(id).onchange=repaint;
  $("#pfGroups").onclick=e=>{
    const b=e.target.closest("button");if(!b)return;
    selectedCategory=b.dataset.group;repaint();
    b.scrollIntoView({block:"nearest",inline:"nearest"});
  };
  $("#pfClear").onclick=()=>{selectedCategory="";$("#pfSearch").value=$("#pfSource").value="";$("#pfGroups").scrollLeft=0;repaint();};
  $("#tradeClear").onclick=()=>{$("#tradeQuery").value=$("#tradeSide").value="";repaint();};
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initFilters);else initFilters();

V.portfoy = () => renderPortfolio(false);
function renderPortfolio(filtersOnly){
  const h = PA.holdings();
  const di = $("#dustIn"); if (di && document.activeElement !== di) di.value = PA.dustTh();
  const pnlU = h.unreal, pnlR = h.realized;
  $("#pfTotal").innerHTML = h.total ? `Toplam ${PA.money(h.total)} · Açık K/Z <span class="${PA.cls(pnlU)}">${PA.money(pnlU)}</span> · Gerçekleşen <span class="${PA.cls(pnlR)}">${PA.money(pnlR)}</span>` : "";
  const visibleRows=filterPositions(h.rows);
  if (!h.rows.length) $("#pfTable").innerHTML = '<tr><td class="sub">Henüz varlık yok. Aşağıdan bir işlem veya açılış bakiyesi ekle. Adres bağlamak için Cüzdanlar sekmesini aç.</td></tr>';
  else {
    const rows = visibleRows.slice().sort((a, b) => (b.value || 0) - (a.value || 0)); const th = PA.dustTh();
    /* cüzdandan gelen ve eşiğin altındaki bakiyeler tek özet satırında */
    const dust = rows.filter(r => r.wallet && r.kind !== "option" && (r.value == null || r.value < th)), main = rows.filter(r => !dust.includes(r));
    const dOpen = PA._dustOpen.has("pf"), dVal = dust.reduce((t, r) => t + (r.value || 0), 0);
    const dustRow = dust.length ? `<tr class="dustsum" data-dust="pf" role="button" tabindex="0" aria-expanded="${dOpen}"><td colspan="11"><span class="dcaret">${dOpen ? "▾" : "▸"}</span> <b>Küçük bakiyeler</b> <span class="sub">· ${dust.length} varlık · ${PA.money(dVal)} · ${h.total ? (dVal / h.total * 100).toFixed(2) : "0"}% · eşik ${PA.money(th)} altı ya da fiyatı olmayan cüzdan bakiyeleri</span></td></tr>` : "";
    const ozet = PA.S.settings.pfView !== "detay";
    document.querySelectorAll("[data-pfview]").forEach(b => b.classList.toggle("on", (b.dataset.pfview === "ozet") === ozet));
    if (ozet) {
      const shr = v => h.total && v ? v / h.total * 100 : null;
      const orow = (r, isD) => { const sh = shr(r.value); const S0 = esc((r.sym || "").toUpperCase().replace(/\.IS$/, ""));
        return `<tr${isD ? ` class="dustrow" data-dustof="pf"${dOpen ? "" : " hidden"}` : ""}>
          <td><div class="vcoin">${PA.coinIcon(r, 26)}<div style="min-width:0"><b>${S0}</b><div class="sub ell">${esc(r.name && r.name.toUpperCase() !== S0 ? r.name : r.src || "")}</div></div></div></td>
          <td class="r"><b>${PA.money(r.value)}</b><div class="sub">${PA.num(r.amt, r.amt >= 100 ? 2 : 6)}</div></td>
          <td class="r pcol">${sh != null ? `${sh < 0.1 ? sh.toFixed(2) : sh.toFixed(1)}%<div class="pbar"><i style="width:${Math.min(100, sh).toFixed(1)}%"></i></div>` : "—"}</td>
          <td class="r"><span class="${PA.cls(r.chg)}">${PA.pct(r.chg)}</span>${r.pnl != null ? `<div class="sub ${PA.cls(r.pnl)}">K/Z ${PA.pct(r.pnl)}</div>` : ""}</td></tr>`; };
      $("#pfTable").innerHTML = `<tr><th>Varlık</th><th class="r">Değer</th><th class="r">Pay</th><th class="r">24s</th></tr>` + main.map(r => orow(r, false)).join("") +
        (dust.length ? dustRow.replace('colspan="11"', 'colspan="4"') + dust.map(r => orow(r, true)).join("") : "");
      $("#pfTable").classList.add("pfozet");
    } else {
    $("#pfTable").classList.remove("pfozet");
    $("#pfTable").innerHTML = `<tr><th>Varlık</th><th>Kaynak</th><th>Kategori</th><th class="r">Miktar</th><th class="r">Ort. maliyet</th><th class="r">Fiyat</th><th class="r">24s</th><th class="r">Değer</th><th class="r">Pay</th><th class="r">K/Z</th><th></th></tr>` +
      [...main, null, ...dust].map(r => { if (r === null) return dustRow; const isDust = dust.includes(r);
        const i = r.idx; const man = !r.wallet; const editAmt = man && !r.nTrades; const share = h.total && r.value ? r.value / h.total * 100 : null;
        const needsManual = man && !r.cgId && r.kind !== "us" && r.kind !== "bist";
        return `<tr${isDust ? ` class="dustrow" data-dustof="pf"${dOpen ? "" : " hidden"}` : ""}>
        <td><div class="vcoin">${PA.coinIcon(r, 24)}<div><b>${esc((r.sym || "").toUpperCase().replace(/\.IS$/, ""))}</b><div class="sub">${esc(r.name || "")}</div></div></div></td>
        <td class="sub">${esc(r.src)}${r.nTrades ? `<div>${r.nTrades} işlem</div>` : ""}</td>
        <td>${man ? `<select data-cat="${i}" class="mini" aria-label="Kategori">${["auto", ...Object.keys(PA.CATS)].map(k => `<option value="${k}" ${(r.catRaw || "auto") === k ? "selected" : ""}>${k === "auto" ? "Oto (" + PA.CATS[PA.catOf({ ...r, cat: "auto" })] + ")" : PA.CATS[k]}</option>`).join("")}</select>` : PA.CATS[r.cat]}</td>
        <td class="r">${editAmt ? `<input data-amt="${i}" type="number" step="any" value="${r.amt}" class="mini num" aria-label="Miktar">` : PA.num(r.amt, 6)}</td>
        <td class="r">${r.cost ? PA.money(r.cost) : "—"}</td>
        <td class="r">${needsManual ? `<input data-man="${i}" type="number" step="any" value="${r.manual ?? ""}" placeholder="USD" class="mini num" aria-label="Elle fiyat">` : PA.money(r.price)}</td>
        <td class="r ${PA.cls(r.chg)}">${PA.pct(r.chg)}</td>
        <td class="r">${PA.money(r.value)}</td>
        <td class="r">${share != null ? `${share < 0.1 ? share.toFixed(2) : share.toFixed(1)}%<div class="pbar"><i style="width:${Math.min(100, share).toFixed(1)}%"></i></div>` : "—"}</td>
        <td class="r ${PA.cls(r.pnl)}">${PA.pct(r.pnl)}${r.realized ? `<div class="sub ${PA.cls(r.realized)}">gerç. ${PA.money(r.realized)}</div>` : ""}</td>
        <td class="r">${man ? `<button class="ghost" data-del="${i}" aria-label="Sil">✕</button>` : ""}</td></tr>`; }).join("");
    }
  }
  if(h.rows.length&&!visibleRows.length)$("#pfTable").replaceChildren();
  // İşlem geçmişi
  const T = filterHistory(h.trades).reverse();
  $("#tCount").textContent = h.trades.length ? `${T.length} / ${h.trades.length} işlem` : "";
  $("#tTable").innerHTML = T.length ? `<tr><th>Tarih</th><th>Varlık</th><th>Yön</th><th class="r">Adet</th><th class="r">Birim fiyat</th><th class="r">Tutar</th><th class="r">Ücret</th><th class="r">Gerçekleşen K/Z</th><th>Not</th><th></th></tr>` + T.map(t => {
    const tl = t.ccy === "TRY"; const f = v => tl ? PA.num(v, 2) + " ₺" : PA.usd(v, v < 1 ? 4 : 2);
    return `<tr><td>${PA.fmtDate(t.date)}</td><td><b>${esc(String(t.sym).toUpperCase().replace(/\.IS$/, ""))}</b>${t.orphan ? ' <span class="pill warn">varlık silinmiş</span>' : ""}</td>
      <td><span class="pill ${t.side === "buy" ? "good" : "bad"}">${t.side === "buy" ? "Alış" : "Satış"}</span></td>
      <td class="r">${PA.num(t.qty, 8)}</td><td class="r">${f(t.price)}</td><td class="r">${f(t.price * t.qty)}</td><td class="r">${t.fee ? f(t.fee) : "—"}</td>
      <td class="r ${PA.cls(t.realized)}">${t.side === "sell" ? PA.money(t.realized) + (t.short ? ' <span class="pill warn">eldekinden fazla</span>' : "") : ""}</td>
      <td class="sub">${esc(t.note || "")}</td><td class="r"><button class="ghost" data-tdel="${t.idx}" aria-label="İşlemi sil">✕</button></td></tr>`; }).join("")
    : h.trades.length ? '<tr><td class="sub">Eşleşen işlem yok.</td></tr>' : '<tr><td class="sub">Henüz işlem yok. Aldığın ve sattığın her işlemi yukarıdan ekle; miktar ve ortalama maliyet otomatik hesaplanır.</td></tr>';
  if(!filtersOnly)PA.renderPfViz?.(h);
};

/* ================= CÜZDANLAR ================= */
PA._wOpen = PA._wOpen || new Set();
document.addEventListener("toggle", e => { const d = e.target; if (!d.matches?.("[data-wopen]")) return; d.open ? PA._wOpen.add(d.dataset.wopen) : PA._wOpen.delete(d.dataset.wopen);
  const sm = d.querySelector("summary .sub:last-child"); if (sm) sm.textContent = sm.textContent.replace(/(gizle ▴|ayrıntı ▾)$/, d.open ? "gizle ▴" : "ayrıntı ▾"); }, true);
document.addEventListener("click", e => { const b = e.target.closest("[data-wfirst]"); if (!b) return; const i = +b.dataset.wfirst; S.wallets.unshift(S.wallets.splice(i, 1)[0]); PA.save(); V.cuzdan(); });
V.cuzdan = () => {
  $("#wCount").textContent = `${S.wallets.length}/10 cüzdan`;
  $("#wAdd").disabled = S.wallets.length >= 10;
  if (!S.wallets.length) { $("#wList").innerHTML = `<div class="card sub">Henüz cüzdan bağlanmadı. Adres eklediğinde bakiyeler herkese açık blokzincir verisinden salt-okunur olarak okunur; özel anahtar veya imza istenmez.</div>`; return; }
  $("#wList").innerHTML = S.wallets.map((w, i) => {
    const d = M.wallets[w.id]; const items = (d?.items || []).filter(x => !x.err);
    const val = items.reduce((s, x) => { const p = PA.priceOf(x); return s + (p ? p * x.amt : 0); }, 0);
    const errs = (d?.items || []).filter(x => x.err).map(x => x.chain);
    return `<details class="card" data-wopen="${esc(w.id)}" ${PA._wOpen?.has(w.id) ? "open" : ""}><summary style="cursor:pointer;list-style:none">
      <div class="flex"><div><h3 style="margin:0">${i === 0 ? "★ " : ""}${esc(w.label || "Cüzdan " + (i + 1))}</h3><div class="sub mono">${esc(PA.WALLET_TYPES[w.type])} · ${esc(w.address.slice(0, 8))}…${esc(w.address.slice(-6))}</div></div>
        <div style="text-align:right"><div class="v2">${d ? PA.money(val) : "—"}</div><div class="sub">${d ? PA.ago(d.at) : "taranmadı"} · ${PA._wOpen?.has(w.id) ? "gizle ▴" : "ayrıntı ▾"}</div></div></div></summary>
      ${d?.err ? `<div class="note bad" style="margin-top:8px">${esc(d.err)}</div>` : ""}
      ${items.length ? (() => { const th = PA.dustTh(), key = "w:" + w.id, open = PA._dustOpen.has(key);
        const L = items.map(x => { const p = PA.priceOf(x); return { x, p, v: p ? p * x.amt : null }; }).sort((a, b) => (b.v ?? -1) - (a.v ?? -1));
        const dust = L.filter(o => o.v == null || o.v < th), main = L.filter(o => !dust.includes(o)), dv = dust.reduce((t, o) => t + (o.v || 0), 0);
        const row = (o, isD) => { const sh = val && o.v ? o.v / val * 100 : null;
          return `<tr${isD ? ` class="dustrow" data-dustof="${esc(key)}"${open ? "" : " hidden"}` : ""}><td><div class="vcoin">${PA.coinIcon(o.x, 22)}<b>${esc(o.x.sym)}</b></div></td><td class="sub">${esc(o.x.chain)}</td><td class="r">${PA.num(o.x.amt, 6)}</td><td class="r">${o.p ? PA.money(o.v) : '<span class="sub">fiyat yok</span>'}</td>
            <td class="r">${sh != null ? `${sh < 0.1 ? sh.toFixed(2) : sh.toFixed(1)}%<div class="pbar"><i style="width:${Math.min(100, sh).toFixed(1)}%"></i></div>` : "—"}</td></tr>`; };
        return `<div class="scroll"><table style="margin-top:8px"><tr><th>Varlık</th><th>Ağ</th><th class="r">Miktar</th><th class="r">Değer</th><th class="r">Pay</th></tr>${main.map(o => row(o, false)).join("")}
          ${dust.length ? `<tr class="dustsum" data-dust="${esc(key)}" role="button" tabindex="0" aria-expanded="${open}"><td colspan="5"><span class="dcaret">${open ? "▾" : "▸"}</span> <b>Küçük bakiyeler</b> <span class="sub">· ${dust.length} varlık · ${PA.money(dv)}${val ? " · " + (dv / val * 100).toFixed(2) + "%" : ""} · eşik ${PA.money(th)} altı ya da fiyatı yok</span></td></tr>${dust.map(o => row(o, true)).join("")}` : ""}</table></div>`; })() : d && !d.err ? '<div class="sub" style="margin-top:8px">Bakiye bulunamadı.</div>' : ""}
      ${(d?.positions || []).length ? `<h3 style="margin-top:10px">Açık pozisyonlar</h3><div class="scroll"><table><tr><th>Piyasa</th><th class="r">Boyut</th><th class="r">Giriş</th><th class="r">Kaldıraç</th><th class="r">Likidasyon</th><th class="r">K/Z</th><th class="r">Fonlama</th></tr>${PA.wFundLoad(d.positions)}${d.positions.map(p =>
        `<tr><td>${esc(p.coin)} <span class="pill ${p.size > 0 ? "good" : "bad"}">${p.size > 0 ? "Long" : "Short"}</span></td><td class="r">${PA.num(Math.abs(p.size), 4)}</td><td class="r">${PA.usd(p.entry, 2)}</td><td class="r">${p.lev ? p.lev + "x" : "—"}</td><td class="r">${p.liq ? PA.usd(p.liq, 2) : "—"}</td><td class="r ${PA.cls(p.pnl)}">${PA.usd(p.pnl, 2)}</td><td class="r" >${PA.wFundCell(p)}</td></tr>`).join("")}</table></div>` : ""}
      ${d?.note ? `<div class="sub" style="margin-top:6px">${esc(d.note)}</div>` : ""}
      ${errs.length ? `<div class="sub" style="margin-top:6px">Okunamayan ağlar: ${esc(errs.join(", "))}</div>` : ""}
      <div class="flex" style="margin-top:10px"><label class="check"><input type="checkbox" data-winc="${i}" ${w.include !== false ? "checked" : ""}> Portföye dahil et</label>
        <span>${i > 0 ? `<button class="btn sm" data-wfirst="${i}">1. yap</button> ` : ""}<button class="btn sm" data-wscan="${i}">Tara</button> <button class="btn sm" data-wdel="${i}">Kaldır</button></span></div>
    </details>`; }).join("");
};

/* ================= ZİNCİR ÜSTÜ ================= */
V.zincir = () => {
  const oc = M.markets?.onchain;
  if (!oc) { $("#ocTiles").innerHTML = '<div class="card sub">Günlük veri dosyası (data/markets.json) yüklenemedi.</div>'; return; }
  const zone = (v, lo, hi, inv) => v == null ? "" : (inv ? v > hi : v < lo) ? '<span class="pill good">Dip bölgesi</span>' : (inv ? v < lo : v > hi) ? '<span class="pill bad">Tepe bölgesi</span>' : '<span class="pill">Nötr</span>';
  const tiles = [
    ["MVRV", PA.num(oc.mvrv, 2), "< 1 dip, > 3.5 tepe", zone(oc.mvrv, 1, 3.5)],
    ["MVRV Z-skor", PA.num(oc.mvrvZ, 2), "< 0 dip, > 7 tepe", zone(oc.mvrvZ, 0, 7)],
    ["Gerçekleşmiş fiyat", PA.usd(oc.realizedPrice), `Fiyat / gerçekleşmiş ${PA.num(oc.priceToRealized, 2)}x`, zone(oc.priceToRealized, 1, 2.5)],
    ["200 haftalık SMA", PA.usd(oc.sma200w), `Fiyat / 200H ${PA.num(oc.priceTo200w, 2)}x`, zone(oc.priceTo200w, 1, 3)],
    ["Mayer çarpanı", PA.num(oc.mayer, 2), `200 günlük SMA ${PA.usd(oc.sma200d)}`, zone(oc.mayer, 0.8, 2.4)],
    ["Puell çarpanı", PA.num(oc.puell, 2), "< 0.5 dip, > 4 tepe", zone(oc.puell, 0.5, 4)],
    ["Pi Cycle", PA.pct(oc.piCycle?.gapPct), `111G ${PA.usd(oc.piCycle?.ma111)} · 350G×2 ${PA.usd(oc.piCycle?.ma350x2)}`, oc.piCycle?.gapPct > -3 ? '<span class="pill bad">Kesişme yakın</span>' : '<span class="pill">Uzak</span>'],
    ["Hash Ribbon", oc.hashRibbon?.ma30 > oc.hashRibbon?.ma60 ? "30G > 60G" : "30G < 60G", oc.hashRibbon?.state, oc.hashRibbon?.ma30 > oc.hashRibbon?.ma60 ? '<span class="pill good">Sağlıklı</span>' : '<span class="pill warn">Teslimiyet</span>'],
    ["Borsalardaki BTC", PA.num(oc.exchangeSupply, 0), `30g ${PA.pct(oc.exchangeSupply30dChg)}`, oc.exchangeSupply30dChg < 0 ? '<span class="pill good">Çıkış</span>' : '<span class="pill warn">Giriş</span>'],
    ["Aktif adres", PA.num(oc.activeAddr, 0), `30g ort. değişim ${PA.pct(oc.activeAddr30dChg)}`, ""],
    ["ATH'den düşüş", PA.pct(oc.drawdownFromAth), `ATH ${PA.usd(oc.ath)} · ${PA.fmtDate(oc.athDate)}`, ""],
    ["ETH MVRV", PA.num(oc.eth?.mvrv, 2), `ETH ${PA.usd(oc.eth?.price, 0)}`, zone(oc.eth?.mvrv, 0.9, 3)],
  ];
  const EX = {
    "MVRV": "Piyasa değeri ÷ gerçekleşmiş değer (tüm BTC'lerin son el değiştirdiği fiyattan toplam maliyet). 1 altı: ortalama tutucu zararda, tarihsel dip bölgesi.",
    "MVRV Z-skor": "MVRV'nin tarihsel ortalamadan kaç standart sapma uzak olduğu. 0 altı derin değer, 7 üstü balon bölgesi.",
    "Gerçekleşmiş fiyat": "Tüm BTC'lerin ortalama maliyeti. Fiyat bunun altına indiğinde piyasanın çoğu zararda olur; ayı piyasası dipleri genelde burada oluşur.",
    "200 haftalık SMA": "Yaklaşık 4 yıllık ortalama; döngünün taban çizgisi. Altına iniş tarihsel olarak en iyi alım bölgeleriydi.",
    "Mayer çarpanı": "Fiyat ÷ 200 günlük ortalama. 0,8 altı ucuz, 2,4 üstü aşırı ısınma.",
    "Puell çarpanı": "Madencilerin günlük geliri ÷ yıllık ortalaması. 0,5 altı madenci teslimiyeti (dip), 4 üstü madenci kâr satışı (tepe).",
    "Pi Cycle": "111 günlük ortalama, 350 günlük ortalamanın 2 katını yukarı kestiğinde geçmiş döngü tepeleri birkaç gün içinde oluştu. Fark açıksa tepe sinyali yok.",
    "Hash Ribbon": "Hash oranının 30 ve 60 günlük ortalamaları. 30G'nin 60G'nin altına inmesi madencilerin makine kapattığını gösterir; yeniden yukarı kesişme tarihsel alım sinyali.",
    "Borsalardaki BTC": "Borsa cüzdanlarındaki BTC. Azalması (çıkış) satılabilir arzın küçüldüğünü, artması satış hazırlığını gösterir.",
    "Aktif adres": "Günlük işlem yapan benzersiz adres sayısı; ağ kullanımı ve yeni katılım.",
    "ATH'den düşüş": "Zirveden uzaklık. BTC ayı piyasalarında dip genelde %75–85 düşüşle ve zirveden ~1 yıl sonra geldi.",
    "ETH MVRV": "ETH için piyasa değeri ÷ ortalama maliyet. 0,9 altı tarihsel dip bölgesi, 3 üstü tepe bölgesi." };
  $("#ocTiles").innerHTML = tiles.map(([k, v, d, z]) => `<div class="card stat"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d}</div><div style="margin-top:6px">${z}</div>${EX[k] ? `<p class="sub" style="margin:6px 0 0">${EX[k]}</p>` : ""}</div>`).join("");
  const w = oc.weekly.map(r => Object.fromEntries(oc.weeklyCols.map((c, i) => [c, r[i]])));
  PA.lineChart($("#ocChart"), [
    { name: "BTC", data: w.map(r => [r.date, r.price]), color: "var(--c1)", dot: true },
    { name: "Gerçekleşmiş", data: w.map(r => [r.date, r.realized]), color: "var(--c4)", w: 1.6 },
    { name: "200H", data: w.map(r => [r.date, r.sma200w]), color: "var(--c3)", w: 1.6 },
    { name: "200G", data: w.map(r => [r.date, r.sma200d]), color: "var(--c2)", w: 1.2, dash: true },
  ], { log: true, endLabels: true, fmt: v => v >= 1000 ? "$" + (v / 1000).toFixed(0) + "k" : "$" + v.toFixed(0), label: "BTC fiyatı, gerçekleşmiş fiyat ve ortalamalar (log)" });
  PA.lineChart($("#mvrvChart"), [{ data: w.map(r => [r.date, r.mvrv]), color: "var(--c2)", dot: true }, { data: w.map(r => [r.date, 1]), color: "var(--good)", w: 1, dash: true }, { data: w.map(r => [r.date, 3.5]), color: "var(--bad)", w: 1, dash: true }],
    { fmt: v => v.toFixed(1), label: "MVRV oranı" });
  $("#ocAsOf").textContent = `Veri: CoinMetrics, ${PA.fmtDate(oc.asOf)}`;
};

/* ================= HİSSELER & KORELASYON ================= */
V.hisse = () => {
  const st = M.markets?.stocks; const cr = M.markets?.correlations;
  if (!st) { $("#stUS").innerHTML = '<div class="sub">Günlük veri yüklenemedi.</div>'; return; }
  const tbl = (list, kind) => `<div class="scroll"><table><tr><th>Sembol</th><th class="r">Son</th><th class="r">1G</th><th class="r">1H</th><th class="r">1A</th><th class="r">3A</th><th class="r">YB</th><th class="r">90 gün</th></tr>${list.map(s =>
    `<tr><td><div class="vcoin">${PA.coinIcon({ sym: kind === "crypto" ? s.sym.replace(/-USD$/, "") : s.sym.replace(/^\^/, "").replace(/=.*$|\..*$|-.*$/, ""), kind }, 22)}<div style="min-width:0"><b>${esc(s.sym.replace(".IS", ""))}</b><div class="sub">${esc(s.name)}</div></div></div></td><td class="r">${s.ccy === "USD" ? PA.usd(s.last, 2) : PA.num(s.last, 2) + ` <span class="sub">${s.ccy === "TRY" ? "₺" : ""}</span>`}</td>
    ${["d1", "w1", "m1", "m3", "ytd"].map(k => `<td class="r ${PA.cls(s[k])}">${PA.pct(s[k])}</td>`).join("")}<td class="r">${PA.spark(s.spark)}</td></tr>`).join("")}</table></div>`;
  $("#stUS").innerHTML = tbl(st.us, "us"); $("#stBIST").innerHTML = tbl(st.bist, "bist"); $("#stCrypto").innerHTML = tbl(st.crypto || [], "crypto");
  $("#stAsOf").textContent = `Yahoo Finance · ${PA.ago(M.markets.updated)} güncellendi`;
  if (cr) {
    const win = $("#corrWin").value; const c = cr.windows[win];
    $("#corrMat").innerHTML = `<div class="scroll"><table class="heat"><tr><th></th>${c.keys.map(k => `<th class="r">${esc(k)}</th>`).join("")}</tr>${c.keys.map((a, i) =>
      `<tr><th>${esc(a)}</th>${c.m[i].map((v, j) => `<td class="r" style="${i === j ? "" : PA.heat(v)}">${i === j ? "—" : PA.num(v, 2)}</td>`).join("")}</tr>`).join("")}</table></div>
      <div class="sub" style="margin-top:6px">${c.n} ortak işlem günü, günlük log getiriler. BIST100 ($) = BIST100 / USDTRY.</div>`;
    const cols = ["var(--c1)", "var(--c6)", "var(--c3)", "var(--c5)"];
    const ser = Object.entries(cr.rolling60).map(([k, pts], i) => ({ data: pts, color: cols[i % 4], name: k }));
    PA.lineChart($("#corrRoll"), ser.map(s => ({ ...s, w: 1.8 })), { fmt: v => v.toFixed(1), label: "BTC ile 60 günlük kayan korelasyon" });
    $("#corrLegend").innerHTML = ser.map(s => `<span style="--dot:${s.color}">BTC × ${esc(s.name)}</span>`).join("");
    const btcRow = c.keys.indexOf("BTC"); const g = (n) => c.m[btcRow]?.[c.keys.indexOf(n)];
    $("#corrNote").innerHTML = `<p>Son ${win} günde BTC'nin S&P 500 ile korelasyonu <b>${PA.num(g("S&P500"), 2)}</b>, Nasdaq ile <b>${PA.num(g("Nasdaq"), 2)}</b>, BIST100 ($) ile <b>${PA.num(g("BIST100 ($)"), 2)}</b>, altın ile <b>${PA.num(g("Altın"), 2)}</b>, DXY ile <b>${PA.num(g("DXY"), 2)}</b>.</p>
      <p class="sub">0.5 üzeri korelasyon çeşitlendirme faydasının sınırlı olduğunu, 0.2 altı ise bağımsız hareketi gösterir. BIST'in kriptoyla düşük korelasyonu, TL bazlı yatırımcı için portföy riskini dağıtabilir; ancak kur etkisi ayrıca izlenmeli.</p>`;
  }
};
})();
/* Cüzdanlar: cüzdan pozisyonlarında fonlama (Hyperliquid: açılıştan beri + saatlik oran; Lighter ve diğerleri: borsalar arası kıyas). Veri hltrade.js'den, 60 sn önbellek. */
PA.wFundLoad = P => { const X = PA.hlx; if (!X?.loadXFund) return ""; Promise.all([X.loadFund([""]), X.loadXFund(P.map(p => p.coin))]).then(r => { if (r.some(Boolean) && PA.curTab?.() === "cuzdan") setTimeout(() => PA.renderSoon?.(), 1500); }).catch(() => { }); return ""; };
PA.wFundCell = p => { const X = PA.hlx; if (!X?.fundTxt) return "—"; const mk = p.value && p.size ? Math.abs(p.value / p.size) : p.entry;
  if (p.src === "hl") return X.fundTxt({ coin: p.coin, szi: p.size, fund: p.fund }, mk).html;
  return (p.src === "lighter" ? '<span class="sub">Lighter</span>' : "") + (X.xFundHtml(p.coin, p.size).replace(/^<div class="sub"/, '<div class="sub"') || "—"); };
