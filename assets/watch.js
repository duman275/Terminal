/* Quantico – izleme listesi (Kripto / ABD / BIST)
   Liste yalnızca bu cihazda: PA.S.watch (localStorage "portfoy-asistani-v2"); depoya, sunucuya gitmez, yedekle birlikte dışa aktarılır.
   Fiyatlar: kripto Canlı akış verisi (Binance/Hyperliquid/CoinGecko), listede olmayan kripto için Binance 24 sa; ABD Hyperliquid
   hisse kontratları (trade[XYZ]/Entropi); BIST İş Yatırım (bistlive.js, ~15 dk gecikmeli). Her tablodaki ☆ ile eklenir/çıkarılır. */
"use strict";
(() => {
const { $, esc } = PA;
const K = ["crypto", "us", "bist"], NM = { crypto: "Kripto", us: "ABD", bist: "BIST" };
const W = () => { const w = PA.S.watch = PA.S.watch && typeof PA.S.watch === "object" ? PA.S.watch : {}; K.forEach(k => { if (!Array.isArray(w[k])) w[k] = []; }); return w; };
const norm = s => String(s || "").trim().toUpperCase().replace(/^(BIST|XYZ|IO|NASDAQ|NYSE):/, "").replace(/\.IS$/, "").replace(/[^A-Z0-9._-]/g, "").slice(0, 16);
let tab = "crypto";
PA.watch = {
  list: k => W()[k], has: (k, s) => W()[k].includes(norm(s)),
  toggle(k, s) { const w = W(); s = norm(s); if (!s || !w[k]) return null; const i = w[k].indexOf(s); if (i >= 0) w[k].splice(i, 1); else w[k].push(s); PA.save(); render(true); return i < 0; },
};
/* yıldız düğmesi (tablolarda satır içinde) */
PA.watchStar = (k, s) => { const n = norm(s), on = PA.watch.has(k, n);
  return `<button type="button" class="wstar${on ? " on" : ""}" data-wstar="${k}|${esc(n)}" aria-pressed="${on}" aria-label="${on ? "İzleme listesinden çıkar" : "İzleme listesine ekle"}" title="${on ? "İzleme listesinden çıkar" : "İzleme listesine ekle"}">${on ? "★" : "☆"}</button>`; };
/* satır tıklaması (varlık açma) yerine yalnızca yıldız: yakalama aşamasında durdurulur */
window.addEventListener("click", e => { const b = e.target.closest?.("[data-wstar]"); if (!b) return; e.preventDefault(); e.stopPropagation();
  const [k, s] = b.dataset.wstar.split("|"); const added = PA.watch.toggle(k, s); if (added == null) return;
  document.querySelectorAll(`[data-wstar="${CSS.escape(b.dataset.wstar)}"]`).forEach(x => { x.classList.toggle("on", added); x.textContent = added ? "★" : "☆"; x.setAttribute("aria-pressed", added); });
  PA.toast?.(`${s} ${added ? "izleme listesine eklendi" : "izleme listesinden çıkarıldı"} (${NM[k]})`); }, true);

/* ---- fiyatlar ---- */
const BX = {}; let bxAt = 0;
async function binance() {   /* Canlı akış listelerinde olmayan kripto: Binance 24 sa (15 sn'de bir, yalnızca Canlı akış açıkken) */
  const need = W().crypto.filter(s => !cryptoLocal(s)); if (!need.length || Date.now() - bxAt < 15e3) return; bxAt = Date.now();
  await Promise.all(need.map(async s => { try { const d = await PA.getJSON(`https://api.binance.com/api/v3/ticker/24hr?symbol=${s}USDT`); BX[s] = { p: +d.lastPrice, c24: +d.priceChangePercent, src: "Binance" }; } catch { BX[s] = BX[s] || { miss: true }; } }));
  render(true);
}
function cryptoLocal(s) { const L = PA.live; if (!L) return null; const all = [...Object.values(L.crypto || {}).flat(), ...Object.values(L.cat || {}).flatMap(c => c?.rows || [])];
  const c = all.find(x => x?.sym === s); const x = L.px?.[s]; if (x && Date.now() - x.at < 120e3) return { p: x.p, c24: x.c24 ?? c?.c24, img: c?.img, src: "canlı" }; return c ? { p: c.price, c24: c.c24, img: c.img, src: "CoinGecko" } : null; }
const usOf = s => { const r = (PA.live?.us || []).filter(x => x.sym === s).sort((a, b) => (b.vol || 0) - (a.vol || 0))[0]; return r ? { p: r.p, c24: r.c24, coin: r.coin, src: r.dex === "io" ? "Entropi" : "trade[XYZ]" } : null; };
const bistOf = s => { const q = PA.bist?.q?.[s]; if (q?.last) return { p: q.last, c24: q.d1, src: "İş Yatırım" }; const d = (PA.M.markets?.stocks?.bist || []).find(r => r.sym.toUpperCase().replace(/\.IS$/, "") === s); return d ? { p: d.last, c24: d.d1, src: "günlük" } : null; };

/* ---- kart ---- */
function render(force) {
  const box = $("#wlBox"); if (!box || (!force && PA.curTab?.() !== "canli")) return; if (box.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return;
  const list = W()[tab]; if (tab === "crypto") binance();
  const fp = (v, k) => v == null || isNaN(v) ? "—" : k === "bist" ? "₺" + PA.num(v, v >= 100 ? 2 : 3) : PA.usd(v, v >= 1000 ? 1 : v >= 1 ? 2 : 6);
  const rows = list.map(s => { const x = tab === "crypto" ? (cryptoLocal(s) || BX[s]) : tab === "us" ? usOf(s) : bistOf(s);
    const ic = tab === "crypto" ? (x?.img ? `<img class="cimg" src="${esc(x.img)}" alt="" width="20" height="20" loading="lazy" data-sym="${esc(s)}">` : PA.coinIcon({ sym: s, kind: "crypto" }, 20)) : PA.coinIcon({ sym: s, kind: tab }, 20);
    const open = tab === "crypto" ? `data-asset="crypto|${esc(s)}"` : tab === "us" ? `data-asset="us|${esc(s)}|${esc(x?.coin || "")}"` : `data-wlbist="${esc(s)}"`;
    return `<tr ${open} style="cursor:pointer"><td><span class="coin">${ic}<b>${esc(s)}</b></span></td><td class="r">${x && !x.miss ? fp(x.p, tab) : '<span class="sub">' + (tab === "us" ? "Hyperliquid'de yok" : tab === "crypto" ? "bulunamadı" : "bekleniyor") + "</span>"}</td>
      <td class="r ${PA.cls(x?.c24)}"><b>${x?.c24 != null && !x.miss ? PA.pct(x.c24, 2) : "—"}</b></td><td class="sub">${esc(x?.src || "")}</td><td class="r">${PA.watchStar(tab, s)}</td></tr>`; }).join("");
  box.__set = `<div class="flex" style="flex-wrap:wrap;gap:6px"><h2 style="margin:0">İzleme listem</h2><span class="seg seg-sm">${K.map(k => `<button data-wltab="${k}" class="${tab === k ? "on" : ""}">${NM[k]} <span class="sub">${W()[k].length}</span></button>`).join("")}</span></div>
    <div class="row mt" style="gap:6px;flex-wrap:nowrap"><input id="wlIn" placeholder="${tab === "crypto" ? "Sembol ekle: BTC, PEPE…" : tab === "us" ? "Sembol ekle: NVDA, TSLA…" : "Sembol ekle: THYAO, ASELS…"}" autocomplete="off" style="flex:1"><button class="btn" id="wlAdd">Ekle</button></div>
    ${list.length ? `<div class="scroll mt"><table class="compact wltab"><tr><th>Sembol</th><th class="r">Fiyat</th><th class="r">24 sa</th><th>Kaynak</th><th></th></tr>${rows}</table></div>`
      : `<p class="sub mt">${NM[tab]} izleme listen boş. Yukarıdan sembol yaz ya da aşağıdaki tablolarda satırın yanındaki ☆ yıldızına dokun.</p>`}
    <p class="sub" style="margin:6px 0 0">Liste yalnızca bu cihazda saklanır (yedekle birlikte dışa aktarılır), sunucuya gitmez.${tab === "bist" ? " BIST fiyatları ~15 dk gecikmeli." : tab === "us" ? " ABD fiyatları Hyperliquid hisse kontratlarından (7/24)." : ""}</p>`;
}
PA.renderWatch = render;
document.addEventListener("click", e => {
  const t = e.target.closest("[data-wltab]"); if (t) { tab = t.dataset.wltab; render(true); return; }
  if (e.target.closest("#wlAdd")) { const i = $("#wlIn"); const s = norm(i?.value); if (!s) return; if (!PA.watch.has(tab, s)) PA.watch.toggle(tab, s); if (i) i.value = ""; PA.bist?.refresh?.(); return; }
  const b = e.target.closest("[data-wlbist]"); if (b && PA.openStock) PA.openStock(b.dataset.wlbist, "bist");
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "wlIn") { e.preventDefault(); $("#wlAdd")?.click(); } });
setInterval(() => { if (!document.hidden && PA.curTab?.() === "canli") render(); }, 3000);
})();
