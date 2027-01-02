/* Cybernetic – Hyperliquid işlem geçmişi (PA.hlHist)
   "Pozisyonlarım" kartının altında. Dolumlar (userFillsByTime) pozisyon turlarına ayrılır: açılıştan pozisyon sıfırlanana kadar bir işlem.
   Her işlemde: brüt K/Z (borsanın closedPnl'i), ücret (fee; aracı/builder ücreti dahil), fonlama (userFunding, işlem süresince o coin), net.
   Tıklayınca ayrıntı: her dolum (saat UTC+3, yön, miktar, fiyat, tutar, yapıcı/alıcı, ücret, K/Z), fonlama ödemeleri, süre, işlem bağlantısı.
   Yalnızca okunur; veri cihazda bellekte tutulur, hiçbir yere yazılmaz. */
"use strict";
(() => {
const { esc } = PA; const X = PA.hlx;
const H = PA.hlHist = { user: null, days: 30, at: 0, trips: [], fund: [], err: null, open: new Set(), more: false, busy: false };
const fmtP = p => p == null || isNaN(p) ? "—" : PA.usd(p, p >= 1000 ? 1 : p >= 1 ? 2 : 5);
const sg = (v, d = 2) => (v >= 0 ? "+" : "−") + PA.usd(Math.abs(v), d);
const tm = t => new Date(t).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
const tms = t => new Date(t).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Istanbul" });
const dur = ms => { const m = Math.round(ms / 6e4); return m < 60 ? m + " dk" : m < 1440 ? PA.num(m / 60, 1) + " sa" : PA.num(m / 1440, 1) + " gün"; };
const DIR = { "Open Long": "Long aç", "Close Long": "Long kapat", "Open Short": "Short aç", "Close Short": "Short kapat", "Long > Short": "Long → Short", "Short > Long": "Short → Long" };
const EPS = 1e-9;

/* dolumları pozisyon turlarına ayır */
function trips(fills, fund) {
  const F = fills.filter(f => !f.coin.startsWith("@") && !f.coin.includes("/")).sort((a, b) => a.time - b.time || a.tid - b.tid);
  const cur = {}, out = [];
  const mk = (coin, f, start) => ({ id: coin + "-" + f.tid, coin, side: 0, t0: f.time, t1: null, fills: [], pnl: 0, fee: 0, bfee: 0, oq: 0, on: 0, cq: 0, cn: 0, max: 0, part: Math.abs(start) > EPS, liq: false });
  for (const f of F) {
    const sz = +f.sz, sgn = f.side === "B" ? 1 : -1, start = +f.startPosition, end = start + sgn * sz;
    let T = cur[f.coin];
    if (!T || Math.abs(start) < EPS) { T = cur[f.coin] = mk(f.coin, f, start); T.side = Math.abs(start) > EPS ? Math.sign(start) : sgn; }
    T.fills.push(f); T.pnl += +f.closedPnl || 0; T.fee += +f.fee || 0; T.bfee += +(f.builderFee || 0); if (f.liquidation) T.liq = true;
    const flip = Math.abs(start) > EPS && Math.abs(end) > EPS && Math.sign(end) !== Math.sign(start);
    /* açan kısım / kapatan kısım (ortalama giriş ve çıkış fiyatı için) */
    const closeQ = Math.abs(start) > EPS && Math.sign(sgn) !== Math.sign(start) ? Math.min(sz, Math.abs(start)) : 0, openQ = sz - closeQ;
    if (closeQ) { T.cq += closeQ; T.cn += closeQ * +f.px; }
    if (openQ && !flip) { T.oq += openQ; T.on += openQ * +f.px; }
    T.max = Math.max(T.max, Math.abs(end));
    if (Math.abs(end) < EPS || flip) { T.t1 = f.time; out.push(T); delete cur[f.coin];
      if (flip) { const N = cur[f.coin] = mk(f.coin, f, 0); N.id += "f"; N.side = Math.sign(end); N.oq = Math.abs(end); N.on = Math.abs(end) * +f.px; N.max = Math.abs(end); N.flipIn = f; } }
  }
  for (const T of Object.values(cur)) out.push(T);   // hâlâ açık
  for (const T of out) {
    T.entry = T.oq ? T.on / T.oq : null; T.exit = T.cq ? T.cn / T.cq : null;
    T.fund = fund.filter(x => x.delta?.coin === T.coin && x.time >= T.t0 && x.time <= (T.t1 || Date.now()) + 1).map(x => ({ t: x.time, usdc: +x.delta.usdc, rate: +x.delta.fundingRate, szi: +x.delta.szi }));
    T.fsum = T.fund.reduce((a, x) => a + x.usdc, 0); T.net = T.pnl - T.fee + T.fsum; T.last = T.t1 || T.fills.at(-1).time;
  }
  return out.sort((a, b) => b.last - a.last);
}

async function load(force) {
  const u = PA.hlAcct?.userOf?.(); if (!u || H.busy) return; if (!force && u === H.user && Date.now() - H.at < 60e3) return;
  if (X.busy?.()) return; H.busy = true;
  const now = Date.now(), st = Math.floor(now - H.days * 864e5);
  try {
    let fills = [], t = st;   // en fazla 2000 dolum/istek: gerekirse sayfalara böl
    for (let i = 0; i < 5; i++) { const d = await X.info({ type: "userFillsByTime", user: u, startTime: t, endTime: now, aggregateByTime: true }); fills = fills.concat(d || []);
      if (!d || d.length < 2000) break; t = Math.max(...d.map(x => x.time)) + 1; }
    const seen = new Set(); fills = fills.filter(f => { const k = f.tid + "|" + f.hash; if (seen.has(k)) return false; seen.add(k); return true; });
    let fund = []; try { fund = await X.info({ type: "userFunding", user: u, startTime: st, endTime: now }) || []; } catch { }
    if (u !== H.user) H.open.clear();
    H.user = u; H.trips = trips(fills, fund); H.nf = fills.length; H.fundAll = fund.reduce((a, x) => a + +(x.delta?.usdc || 0), 0); H.at = Date.now(); H.err = null;
  } catch (e) { H.err = String(e.message || e); }
  H.busy = false; render();
}

function detail(T) {
  const rows = (T.flipIn ? [T.flipIn, ...T.fills] : T.fills).map(f => { const n = +f.px * +f.sz;
    return `<tr><td class="sub">${tms(f.time)}</td><td>${esc(DIR[f.dir] || f.dir || (f.side === "B" ? "Alış" : "Satış"))}${f.liquidation ? ' <span class="pill bad">likidasyon</span>' : ""}${f.twapId ? ' <span class="pill">TWAP</span>' : ""}${f === T.flipIn ? ' <span class="sub">(bu dolum önceki işlemi kapatıp bunu açtı; ücreti ve K/Z\'si önceki işlemde)</span>' : ""}</td>
      <td class="r mono">${esc(f.sz)}</td><td class="r mono">${fmtP(+f.px)}</td><td class="r">${PA.usd(n, 2)}</td>
      <td class="r sub" title="${f.crossed ? "Alıcı (taker): emir defterindeki emri aldı" : "Yapıcı (maker): emri deftere koydu"}">${f.crossed ? "taker" : "maker"}</td>
      <td class="r ${+f.fee < 0 ? "pos" : ""}" title="${+f.builderFee ? "Aracı (builder) ücreti dahil: " + PA.usd(+f.builderFee, 4) : ""}">${+f.fee < 0 ? "+" + PA.usd(-f.fee, 4) : "−" + PA.usd(+f.fee, 4)}${+f.builderFee ? '<div class="sub">aracı ' + PA.usd(+f.builderFee, 3) + "</div>" : ""}</td>
      <td class="r ${PA.cls(+f.closedPnl)}">${+f.closedPnl ? sg(+f.closedPnl) : "—"}</td>
      <td>${/^0x[0-9a-f]{64}$/i.test(f.hash) && !/^0x0+$/.test(f.hash) ? `<a href="https://app.hyperliquid.xyz/explorer/tx/${esc(f.hash)}" target="_blank" rel="noopener">↗</a>` : ""}</td></tr>`; }).join("");
  const fr = T.fund.length ? `<div class="sub mt">Fonlama: ${T.fund.length} ödeme · ${T.fsum >= 0 ? "alınan" : "ödenen"} <b class="${PA.cls(T.fsum)}">${sg(T.fsum, 4)}</b> · ortalama oran %${PA.num(T.fund.reduce((a, x) => a + x.rate, 0) / T.fund.length * 100, 4)}/sa</div>
    <details class="mt"><summary class="sub">Fonlama ödemeleri</summary><div class="scroll" style="max-height:220px;overflow:auto"><table class="compact"><tr><th>Saat (UTC+3)</th><th class="r">Oran/sa</th><th class="r">Pozisyon</th><th class="r">Tutar</th></tr>
      ${T.fund.slice().reverse().map(x => `<tr><td class="sub">${tm(x.t)}</td><td class="r">%${PA.num(x.rate * 100, 4)}</td><td class="r mono">${PA.num(x.szi, 4)}</td><td class="r ${PA.cls(x.usdc)}">${sg(x.usdc, 4)}</td></tr>`).join("")}</table></div></details>` : '<div class="sub mt">Bu işlemde fonlama ödemesi yok.</div>';
  const roi = T.entry && T.max ? T.net / (T.entry * T.max) * 100 : null;
  return `<div class="hhdet">
    <div class="grid g4 mt"><div class="stat"><div class="k">Brüt K/Z</div><div class="v sm ${PA.cls(T.pnl)}">${sg(T.pnl)}</div><div class="d">fiyat farkından</div></div>
      <div class="stat"><div class="k">Ücret</div><div class="v sm ${T.fee > 0 ? "neg" : "pos"}">${T.fee > 0 ? "−" : "+"}${PA.usd(Math.abs(T.fee), 2)}</div><div class="d">${T.bfee ? "aracı payı " + PA.usd(T.bfee, 2) + " · " : ""}${T.fills.length} dolum</div></div>
      <div class="stat"><div class="k">Fonlama</div><div class="v sm ${PA.cls(T.fsum)}">${sg(T.fsum)}</div><div class="d">${T.fund.length} saatlik ödeme</div></div>
      <div class="stat"><div class="k">Net</div><div class="v sm ${PA.cls(T.net)}">${sg(T.net)}</div><div class="d">${roi != null ? "en büyük pozisyona göre " + PA.pct(roi, 2) : ""}</div></div></div>
    <div class="sub mt">Giriş ort. <b class="mono">${fmtP(T.entry)}</b> · çıkış ort. <b class="mono">${fmtP(T.exit)}</b> · en büyük pozisyon ${PA.num(T.max, 6)} ${esc(T.coin.split(":").pop())}${T.entry ? " (" + PA.usd(T.max * T.entry, 0) + ")" : ""} · süre ${dur((T.t1 || Date.now()) - T.t0)}${T.part ? " · <b>seçilen aralıktan önce açılmış</b> (giriş ve K/Z yalnızca aralıktaki dolumlar)" : ""}${T.flipIn ? " · önceki işlemden yön değiştirerek açıldı" : ""}</div>
    <div class="scroll mt"><table class="compact" style="min-width:640px"><tr><th>Saat (UTC+3)</th><th>İşlem</th><th class="r">Miktar</th><th class="r">Fiyat</th><th class="r">Tutar</th><th class="r">Tür</th><th class="r">Ücret</th><th class="r">K/Z</th><th></th></tr>${rows}</table></div>
    ${fr}<p class="sub mt">Net = brüt K/Z − ücret + fonlama. Ücrete aracı (builder) ücreti dahildir; eksi ücret = yapıcı iadesi.</p></div>`;
}

function render() {
  const el = document.getElementById("hlHist"); if (!el) return; const u = PA.hlAcct?.userOf?.();
  if (!u) { el.innerHTML = ""; return; }
  const T = H.user === u ? H.trips : []; const closed = T.filter(x => x.t1);
  const sum = k => closed.reduce((a, x) => a + x[k], 0); const win = closed.filter(x => x.net > 0).length;
  const list = H.more ? T : T.slice(0, 15);
  const head = `<summary class="hhsec"><b>İşlem geçmişi</b><span class="sub">${H.user === u && T.length ? `${H.days} gün · ${closed.length} kapanan · net <b class="${PA.cls(sum("net"))}">${sg(sum("net"))}</b>` : "K/Z, ücret, fonlama"}</span><span class="hhcar">▸</span></summary>`;
  if (!H.secOpen) { PA.setHTML(el, `<details class="hhwrap mt">${head}</details>`); return; }
  const html = `<details class="hhwrap mt" open>${head}<div class="flex mt" style="gap:6px;flex-wrap:wrap"><span style="flex:1"></span>
      <span class="seg seg-sm">${[7, 30, 90].map(d => `<button data-hhd="${d}" class="${H.days === d ? "on" : ""}">${d} gün</button>`).join("")}</span><button class="btn sm" data-hhr>Yenile</button></div>
    ${H.err ? `<p class="neg sub">Geçmiş okunamadı: ${esc(H.err)}</p>` : ""}
    ${H.user !== u ? '<p class="sub mt">Yükleniyor…</p>' : !T.length ? `<p class="sub mt">Son ${H.days} günde işlem yok.</p>` : `
    <div class="grid g4 mt"><div class="stat"><div class="k">Net (kapanan ${closed.length})</div><div class="v sm ${PA.cls(sum("net"))}">${sg(sum("net"))}</div><div class="d">${closed.length ? `kazanan ${win}/${closed.length} (%${Math.round(win / closed.length * 100)})` : ""}</div></div>
      <div class="stat"><div class="k">Brüt K/Z</div><div class="v sm ${PA.cls(sum("pnl"))}">${sg(sum("pnl"))}</div><div class="d">fiyat farkından</div></div>
      <div class="stat"><div class="k">Ücret</div><div class="v sm neg">−${PA.usd(sum("fee"), 2)}</div><div class="d">kapanan işlemlerde</div></div>
      <div class="stat"><div class="k">Fonlama</div><div class="v sm ${PA.cls(sum("fsum"))}">${sg(sum("fsum"))}</div><div class="d">tüm hesap ${H.days} gün: ${sg(H.fundAll || 0)}</div></div></div>
    <div class="hhlist mt">${list.map(x => `<details class="hhrow" data-hhid="${esc(x.id)}" ${H.open.has(x.id) ? "open" : ""}><summary>
      <span class="hhl">${PA.hlIcon ? PA.hlIcon(x.coin, 20) : ""}<b>${esc(x.coin.split(":").pop())}</b> <span class="pill ${x.side > 0 ? "good" : "bad"}">${x.side > 0 ? "LONG" : "SHORT"}</span>${x.t1 ? "" : ' <span class="pill">açık</span>'}${x.liq ? ' <span class="pill bad">likidasyon</span>' : ""}
        <span class="sub">${tm(x.t0)}${x.t1 ? " → " + tm(x.t1) : ""} UTC+3</span></span>
      <span class="hhr"><b class="${PA.cls(x.net)}">${sg(x.net)}</b><span class="sub">${x.t1 ? "" : "kapanan kısım · "}K/Z ${sg(x.pnl)} · ücret −${PA.usd(Math.abs(x.fee), 2)}${x.fund.length ? " · fonl. " + sg(x.fsum) : ""}</span></span></summary>${H.open.has(x.id) ? detail(x) : ""}</details>`).join("")}</div>
    ${T.length > 15 ? `<button class="btn sm mt" data-hhm>${H.more ? "Daha az göster" : `Tümünü göster (${T.length})`}</button>` : ""}
    <p class="sub mt">Her satır bir işlem: pozisyon açılışından sıfırlanana kadar. Dokununca dolumlar, ücretler ve fonlama ayrıntısı açılır. ${H.nf >= 10000 ? "En fazla 10.000 dolum gösterilir." : ""}</p>`}`;
  PA.setHTML(el, html + "</details>");
}

document.addEventListener("toggle", e => { if (e.target.matches?.("details.hhwrap")) { if (H.secOpen === e.target.open) return; H.secOpen = e.target.open; try { localStorage.setItem("pa-hh-open", H.secOpen ? "1" : ""); } catch { } render(); if (H.secOpen) load(false); } }, true);
document.addEventListener("toggle", e => { const d = e.target; if (!d.matches?.("details.hhrow")) return; const id = d.dataset.hhid;
  if (d.open) { H.open.add(id); const T = H.trips.find(x => x.id === id); if (T && !d.querySelector(".hhdet")) d.insertAdjacentHTML("beforeend", detail(T)); } else H.open.delete(id);
  const el = document.getElementById("hlHist"); if (el) el._h = null; }, true);
document.addEventListener("click", e => {
  const b = e.target.closest("[data-hhd]"); if (b) { H.days = +b.dataset.hhd; H.trips = []; H.user = null; render(); load(true); return; }
  if (e.target.closest("[data-hhr]")) { load(true); return; }
  if (e.target.closest("[data-hhm]")) { H.more = !H.more; render(); }
});
/* Pozisyonlarım kartı çizildikçe: gerekirse yükle (60 sn'de bir), yeni dolumda hemen */
try { H.secOpen = localStorage.getItem("pa-hh-open") === "1"; } catch { }
H.tick = () => { if (document.getElementById("hlHist")?.innerHTML === "" || H.user !== PA.hlAcct?.userOf?.()) render(); if (H.secOpen) load(false); };
H.refresh = () => { H.at = 0; if (H.secOpen) setTimeout(() => load(true), 1500); };
H.render = render; H.load = load;
})();
