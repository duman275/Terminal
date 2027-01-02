/* Quantico – genel arama: herhangi bir coin ya da hisse.
   Coin: CoinGecko (fiyat, arz, değerleme) + zincir üstü arz enflasyonu (piyasa değeri ÷ fiyat) +
         DefiLlama kilit açılım takvimi ve dağılım + DefiLlama gelir / geri alım + opsiyon ve Hyperliquid perp verisi.
   Solana mint adresi: Jupiter. Hisse: TradingView (fiyat, grafik, bilanço) + Hyperliquid trade[XYZ] + günlük veri. */
"use strict";
(() => {
const { $, esc, M } = PA;
const DS = "https://defillama-datasets.llama.fi";
const LL = "https://api.llama.fi";
const cache = new Map();
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* CoinGecko ücretsiz katmanı dakikada birkaç istekle sınırlı: 429 gelirse artan aralıklarla yeniden dene */
const fetchRetry = async url => { for (let i = 0; ; i++) { try { return await PA.getJSON(url); } catch (e) { if (!/^429/.test(e.message) || i >= 3) throw e; status(`Veri kaynağı yoğun, ${[3, 8, 15][i]} sn sonra yeniden deneniyor…`); await sleep([3, 8, 15][i] * 1000); } } };
const status = m => { const el = $("#srStatus"); if (el) el.textContent = m; };
const get = (url, ttl = 3e5) => { const c = cache.get(url); if (c && Date.now() - c.at < ttl) return c.p;
  const p = fetchRetry(url); cache.set(url, { at: Date.now(), p }); p.catch(() => cache.delete(url)); return p; };
let llamaMap = null;
const loadMap = async () => { if (llamaMap) return llamaMap; for (const b of ["data/", PA.S.settings.dataUrl].filter(Boolean)) { try { llamaMap = await PA.getJSON(b.replace(/\/?$/, "/") + "llama_map.json"); return llamaMap; } catch { } } return (llamaMap = {}); };
const slugify = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const fmtN = v => v == null || isNaN(v) ? "—" : PA.bigN(v);
const pct = (v, d = 1) => v == null || isNaN(v) ? "—" : PA.pct(v, d);
const isSolMint = q => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q);
const isTicker = q => /^[A-Za-z][A-Za-z0-9.]{0,9}$/.test(q);

/* ---------- arayüz ---------- */
const box = $("#srch"), inp = $("#srchIn"), res = $("#srchRes"), det = $("#srchDet");
let last = null;
function open(q) { box.hidden = false; document.body.style.overflow = "hidden"; if (q != null) inp.value = q; inp.focus(); inp.select(); if (!det.innerHTML) hint(); }
function close() { box.hidden = true; document.body.style.overflow = ""; }
const hint = () => { res.innerHTML = `<div class="sub">Coin adı ya da sembolü (ör. HYPE, pump, Venice), hisse kodu (ör. NVDA, THYAO) veya Solana token adresi yaz. Sekme adı da yazabilirsin (ör. Altın, Bot).</div>`; };
PA.openSearch = open;
PA.openStock = (sym, mkt) => { open(); showStock(String(sym).toUpperCase(), mkt); };
document.addEventListener("click", e => { if (e.target.closest("#searchBtn")) PA.loadBist?.(); });
$("#searchBtn")?.addEventListener("click", () => open());
$("#srchClose")?.addEventListener("click", close);
box?.addEventListener("click", e => { if (e.target === box) close(); });
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !box.hidden) close();
  if (e.key === "/" && box.hidden && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); open(); }
});
let tmr = 0;
inp?.addEventListener("input", () => { clearTimeout(tmr); tmr = setTimeout(() => search(inp.value.trim()), 350); });
inp?.addEventListener("keydown", e => { if (e.key === "Enter") { clearTimeout(tmr); search(inp.value.trim(), true); } });

/* ---------- arama ---------- */
PA.loadBist = async () => { if (M.bist || PA._bistP) return PA._bistP; PA._bistP = PA.getJSON("data/bist.json?t=" + Math.floor(Date.now() / 36e5)).then(d => { M.bist = d; }).catch(() => { PA._bistP = null; }); return PA._bistP; };
const trU = s => String(s || "").toLocaleUpperCase("tr-TR");
function stockHits(q) {
  const u = q.toUpperCase(); const out = [];
  for (const [code, c] of Object.entries(M.bist?.companies || {})) if (code.startsWith(u) || trU(c.name).includes(trU(q))) out.push({ t: "stock", mkt: "bist", sym: code, name: `${c.name} · ${c.sector}`, p: c.close, ccy: "TRY", lbl: "BIST", mc: c.mcapTl });
  out.sort((a, b) => (b.sym === u) - (a.sym === u) || (b.mc || 0) - (a.mc || 0));
  for (const [grp, lbl] of [["us", "ABD"], ["bist", "BIST"]]) for (const s of M.markets?.stocks?.[grp] || []) {
    const sym = s.sym.replace(/\.IS$/, "").replace(/^\^/, "");
    if ((sym.startsWith(u) || (s.name || "").toUpperCase().includes(u)) && !out.some(o => o.sym === sym)) out.push({ t: "stock", mkt: grp, sym, name: s.name, p: s.last, c: s.d1, ccy: s.ccy, lbl });
  }
  for (const s of PA.live?.us || []) if (s.sym.startsWith(u) && !out.some(o => o.sym === s.sym)) out.push({ t: "stock", mkt: "us", sym: s.sym, name: "Hyperliquid trade[XYZ]", p: s.p, c: s.c24, ccy: "USD", lbl: "ABD" });
  return out.slice(0, 8);
}
/* v519: ek sonuç sağlayıcıları (ör. yalnızca sahibin cihazında yüklenen modüller): PA.searchProviders.push(q => [{ sym, name, sub, run }]).
   Sonuçlar yerelde hesaplanır, hiçbir sunucuya gönderilmez; tıklanınca arama kapanır ve run() çalışır. Ayrıca eşleşen sekmeler listelenir. */
PA.searchProviders = PA.searchProviders || [];
let xHits = [];
function localHits(q) { const n = s => String(s || "").toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").trim(); const x = n(q); xHits = [];
  if (x.length >= 2) {
    for (const b of document.querySelectorAll("#tabs button[data-t]")) { const t = b.dataset.t; if (PA.tabHidden?.(t) || b.hidden) continue;   /* Sade modda şeritte gizli sekmeler de Menü'de açılabildiği için listelenir */ const l = (b.textContent || "").trim(); if (n(l).includes(x)) xHits.push({ sym: "Sekme", name: l, sub: "aç", run: () => PA.go?.(t) }); if (xHits.length >= 5) break; }
    for (const p of PA.searchProviders) { try { for (const h of (p(q) || []).slice(0, 8)) if (h && typeof h.run === "function") xHits.push(h); } catch { } }
  }
  return xHits.length ? `<h3>Sekmeler ve komutlar</h3>` + xHits.slice(0, 12).map((h, i) => `<button class="sres" data-sx="${i}"><span class="sres-ph">${esc(String(h.sym || "?").slice(0, 2))}</span><span class="sres-t"><b>${esc(h.name || "")}</b></span><span class="sub">${esc(h.sub || "")}</span></button>`).join("") : ""; }
async function search(q, enter) {
  if (!q) { hint(); return; }
  const loc = localHits(q);
  if (loc) res.innerHTML = loc + '<div class="sub">Aranıyor…</div>';
  await PA.loadBist();
  const my = last = q; det.innerHTML = "";
  const rows = []; const stocks = stockHits(q);
  if (loc) rows.push(loc);
  res.innerHTML = (loc || "") + '<div class="sub">Aranıyor…</div>';
  let coins = [], jup = [];
  try {
    if (isSolMint(q)) jup = await get(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(q)}`);
    else coins = (await get(`${PA.CG}/search?query=${encodeURIComponent(q)}`)).coins || [];
  } catch (e) { rows.push(`<div class="sub">Coin araması şu an yapılamadı (${esc(e.message)}). Biraz sonra tekrar dene.</div>`); }
  if (my !== last) return;
  const stockFirst = stocks.length > 0;
  if (stockFirst) rows.push(`<h3>Hisseler</h3>` + stocks.map(s => item({ t: "stock", id: s.sym, mkt: s.mkt, sym: s.sym, name: s.name, sub: `${s.lbl} · ${s.ccy === "TRY" ? "₺" + PA.num(s.p, 2) : PA.usd(s.p)} ${s.c != null ? `<span class="${PA.cls(s.c)}">${PA.pct(s.c)}</span>` : ""}` })).join(""));
  if (jup.length) rows.push(`<h3>Solana token</h3>` + jup.slice(0, 5).map(t => item({ t: "jup", id: t.id, sym: t.symbol, name: t.name, img: t.icon, sub: `${PA.usd(t.usdPrice)} · ${t.holderCount ? fmtN(t.holderCount) + " sahip" : ""}` })).join(""));
  if (coins.length) rows.push(`<h3>Coinler</h3>` + coins.slice(0, 10).map(c => item({ t: "coin", id: c.id, sym: c.symbol, name: c.name, img: c.thumb, sub: c.market_cap_rank ? "#" + c.market_cap_rank : "" })).join(""));
  if (isTicker(q)) { const u = q.toUpperCase();
    rows.push(`<h3>Hisse olarak aç</h3>` + item({ t: "stock", id: u, mkt: "us", sym: u, name: "ABD borsası (NYSE / NASDAQ)", sub: "TradingView" }) + item({ t: "stock", id: u, mkt: "bist", sym: u, name: "Borsa İstanbul", sub: "TradingView" })); }
  res.innerHTML = rows.join("") || '<div class="sub">Sonuç yok.</div>';
  if (enter) res.querySelector("[data-sr]")?.click();
}
const item = o => `<button class="sres" data-sr="${esc(o.t)}" data-id="${esc(o.id)}" data-mkt="${esc(o.mkt || "")}">
  ${o.img ? `<img src="${esc(o.img)}" alt="" width="22" height="22" loading="lazy">` : `<span class="sres-ph">${esc((o.sym || "?").slice(0, 2))}</span>`}
  <span class="sres-t"><b>${esc(String(o.sym || "").toUpperCase())}</b> <span class="sub">${esc(o.name || "")}</span></span><span class="sub">${o.sub || ""}</span></button>`;
res?.addEventListener("click", e => { const x = e.target.closest("[data-sx]"); if (x) { const h = xHits[+x.dataset.sx]; if (h) { close(); try { h.run(); } catch { } } return; } });
res?.addEventListener("click", e => { const b = e.target.closest("[data-sr]"); if (!b) return; const { sr, id, mkt } = b.dataset;
  res.innerHTML = `<button class="btn sm" id="srBack">← Sonuçlar</button>`; $("#srBack").onclick = () => search(inp.value.trim());
  if (sr === "coin") showCoin(id); else if (sr === "jup") showJup(id); else showStock(id, mkt); });
document.addEventListener("click", e => { const b = e.target.closest("[data-open-coin]"); if (b) { open(""); res.innerHTML = ""; showCoin(b.dataset.openCoin); } });

/* ---------- coin ayrıntısı ---------- */
async function showCoin(id) {
  det.innerHTML = '<div class="sub" id="srStatus">Yükleniyor…</div>';
  let c, ch;
  try { [c, ch] = await Promise.all([get(`${PA.CG}/coins/${id}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false`, 6e5),
    get(`${PA.CG}/coins/${id}/market_chart?vs_currency=usd&days=365&interval=daily`, 6e5).catch(() => null)]); }
  catch (e) { det.innerHTML = `<div class="sub">CoinGecko verisi alınamadı (${esc(e.message.slice(0, 40))}). Ücretsiz katmanın dakikalık sınırı dolmuş olabilir.</div><button class="btn sm mt" id="srRetry">Tekrar dene</button>`;
    $("#srRetry").onclick = () => showCoin(id); return; }
  const m = c.market_data || {}; const sym = (c.symbol || "").toUpperCase();
  const price = m.current_price?.usd, mc = m.market_cap?.usd, fdv = m.fully_diluted_valuation?.usd;
  const circ = m.circulating_supply, tot = m.total_supply, max = m.max_supply;
  const sup = supplySeries(ch);
  const infl = d => { if (sup.length < 2) return null; const now = sup[sup.length - 1]; const t = now[0] - d * 864e5; const then = sup.find(x => x[0] >= t); return then && then[0] > now[0] - d * 0.6 * 864e5 ? null : then ? (now[1] / then[1] - 1) * 100 : null; };
  const i30 = infl(30), i90 = infl(90), i365 = infl(365);
  const a90 = i90 != null ? (Math.pow(1 + i90 / 100, 365 / 90) - 1) * 100 : null;
  const annual = i365 ?? a90; const jumpy = [i30, i90].some(v => v != null && Math.abs(v) > 15);
  const hl = PA.live?.hl?.[sym]; const fund = hl ? hl.funding * 24 * 365 * 100 : null;
  const opt = PA.optionsFor(sym); const e30 = opt?.expiries?.reduce((b, e) => Math.abs(e.T * 365 - 30) < Math.abs(b.T * 365 - 30) ? e : b, opt.expiries[0]);
  const desc = (c.description?.en || "").replace(/<[^>]+>/g, "").split(/\n/)[0].slice(0, 420);
  det.innerHTML = `
  <div class="flex"><div class="coin" style="gap:10px">${c.image?.small ? `<img src="${esc(c.image.small)}" alt="" width="34" height="34">` : ""}<div><h2 style="margin:0">${esc(c.name)} <span class="sub">${esc(sym)}${c.market_cap_rank ? " · #" + c.market_cap_rank : ""}</span></h2>
    <div class="sub">${(c.categories || []).slice(0, 4).map(esc).join(" · ")}</div></div></div>
    <div class="row"><button class="btn sm" id="srTrade">Portföye işlem ekle</button>${c.links?.homepage?.[0] ? `<a class="btn sm" href="${esc(c.links.homepage[0])}" target="_blank" rel="noopener">Site</a>` : ""}${c.links?.twitter_screen_name ? `<a class="btn sm" href="https://x.com/${esc(c.links.twitter_screen_name)}" target="_blank" rel="noopener">X</a>` : ""}</div></div>
  <div class="grid g4 mt">
    <div class="stat"><div class="k">Fiyat</div><div class="v">${PA.usd(price)}</div><div class="d"><span class="${PA.cls(m.price_change_percentage_24h)}">24s ${pct(m.price_change_percentage_24h)}</span> · 7g ${pct(m.price_change_percentage_7d)} · 30g ${pct(m.price_change_percentage_30d)} · 1y ${pct(m.price_change_percentage_1y)}</div></div>
    <div class="stat"><div class="k">Piyasa değeri / FDV</div><div class="v sm">${PA.big(mc)} / ${PA.big(fdv)}</div><div class="d">MC/FDV ${mc && fdv ? "%" + PA.num(mc / fdv * 100, 0) : "—"} · 24s hacim ${PA.big(m.total_volume?.usd)}</div></div>
    <div class="stat"><div class="k">Zirveden</div><div class="v sm neg">${pct(m.ath_change_percentage?.usd, 0)}</div><div class="d">Zirve ${PA.usd(m.ath?.usd)} · ${m.ath_date?.usd ? PA.fmtDate(m.ath_date.usd.slice(0, 10)) : ""}</div></div>
    <div class="stat"><div class="k">Türev piyasası</div><div class="v sm">${fund != null ? `HL fonlama <span class="${PA.cls(fund)}">%${PA.num(fund, 1)}</span>` : "HL perp yok"}</div><div class="d">${hl ? `HL açık pozisyon ${PA.big(hl.oi)} · ` : ""}${e30 ? `${opt.src || "Deribit"} ~30g IV %${PA.num(e30.atmIV, 0)}` : "Opsiyon piyasası yok"}</div></div>
  </div>
  ${desc ? `<p class="sub mt">${esc(desc)}</p>` : ""}
  <div class="card mt"><h2>Tokenomik</h2>
    <div class="grid g4">
      <div class="stat"><div class="k">Dolaşımdaki arz</div><div class="v sm">${fmtN(circ)}</div><div class="d">${max ? `azami arzın %${PA.num(circ / max * 100, 1)}'i` : tot ? `toplam arzın %${PA.num(circ / tot * 100, 1)}'i` : ""}</div></div>
      <div class="stat"><div class="k">Toplam / azami arz</div><div class="v sm">${fmtN(tot)} / ${max ? fmtN(max) : "sınırsız"}</div><div class="d">${max ? `kalan ${fmtN(max - circ)} adet (${PA.big((max - circ) * price)})` : "Azami arz tanımsız: enflasyonist olabilir"}</div></div>
      <div class="stat"><div class="k">Arz değişimi (30g / 90g / 1y)</div><div class="v sm">${pct(i30)} / ${pct(i90)} / ${pct(i365)}</div><div class="d">Piyasa değeri ÷ fiyattan hesaplanan dolaşım arzı</div></div>
      <div class="stat"><div class="k">Yıllık arz enflasyonu</div><div class="v sm ${annual > 0.5 ? "neg" : annual < -0.5 ? "pos" : ""}">${pct(annual)}</div><div class="d">${annual == null ? "Yeterli veri yok" : annual < -0.5 ? "Arz azalıyor (yakım / geri alım ya da veri düzeltmesi)" : annual < 2 ? "Düşük seyreltme" : annual < 10 ? "Orta seyreltme" : "Yüksek seyreltme: fiyata baskı"}${a90 != null && i365 != null ? ` · son 90 günün hızıyla ${pct(a90)}` : ""}</div></div>
    </div>
    <p class="sub">Arz değişimi CoinGecko'nun bildirdiği dolaşım arzından hesaplanır; CoinGecko arz tanımını düzelttiğinde sıçrama görülebilir${jumpy ? ". <b>Bu coinde kısa sürede %15'ten büyük değişim var; veri düzeltmesi olabilir, kilit açılım takvimiyle karşılaştır.</b>" : "."}</p>
    <div id="srSupChart" class="mt"></div>
    <div id="srUnlock" class="mt"><div class="sub">Kilit açılım takvimi aranıyor…</div></div>
    <div id="srRev" class="mt"></div>
  </div>
  <div class="card mt"><h2>Fiyat (1 yıl)</h2><div id="srPxChart"></div></div>`;
  $("#srTrade").onclick = () => tradeFor("crypto", sym);
  if (sup.length > 10) PA.lineChart($("#srSupChart"), [{ data: sup, color: "var(--c2)", w: 2 }], { fmt: v => fmtN(v), label: "Dolaşımdaki arz (1 yıl)", h: 180 });
  if (ch?.prices?.length) PA.lineChart($("#srPxChart"), [{ data: ch.prices, color: "var(--c1)", w: 2 }], { fmt: v => PA.usd(v), label: "Fiyat", log: true });
  const slugs = await candidates(c);
  const [un, rv] = await Promise.all([unlocks(slugs, c, price, circ), revenue(slugs)]);
  if (!det.contains($("#srUnlock"))) return;
  $("#srUnlock").innerHTML = un;
  $("#srRev").innerHTML = rv(mc, fdv, un.annualUnlockUsd);
}
function supplySeries(ch) {
  if (!ch?.prices?.length || !ch?.market_caps?.length) return [];
  const p = new Map(ch.prices.map(x => [Math.round(x[0] / 864e5), x[1]]));
  const out = ch.market_caps.map(x => { const pr = p.get(Math.round(x[0] / 864e5)); return pr > 0 && x[1] > 0 ? [x[0], x[1] / pr] : null; }).filter(Boolean);
  // ani sıçramaları (veri hatası) yumuşat: komşu günlerin medyanı
  return out.map((x, i) => { const w = out.slice(Math.max(0, i - 2), i + 3).map(y => y[1]).sort((a, b) => a - b); return [x[0], w[Math.floor(w.length / 2)]]; });
}
async function candidates(c) {
  const map = await loadMap();
  return [...new Set([map[c.id], c.id, slugify(c.name), slugify(c.name.split(" ")[0])].filter(Boolean))];
}
async function firstOk(slugs, f) { for (const s of slugs) { try { const r = await f(s); if (r) return { slug: s, r }; } catch { } } return null; }

/* DefiLlama kilit açılım takvimi */
async function unlocks(slugs, c, price, circ) {
  const hit = await firstOk(slugs, s => get(`${DS}/emissions/${s}`, 36e5).then(d => (d.documentedData?.data?.length || d.realTimeData?.data?.length) ? d : null));
  if (!hit) { const s = new String('<div class="sub">Bu coin için DefiLlama\'da kilit açılım takvimi yok (tamamı dolaşımda, madencilik/stake ödülüyle çıkan ya da takip edilmeyen bir coin olabilir). Yukarıdaki arz değişimi gerçekleşen seyreltmeyi gösterir.</div>'); return s; }
  const d = hit.r; const src = d.documentedData?.data?.length ? d.documentedData : d.realTimeData;
  const secs = src.data.filter(s => s.data?.length);
  const at = t => secs.reduce((sum, s) => { let v = 0; for (const p of s.data) { if (p.timestamp * 1000 > t) break; v = p.unlocked || 0; } return sum + v; }, 0);
  const now = Date.now(), u0 = at(now);
  const comp = typeof d.componentData === "object" ? d.componentData?.sections || {} : {};
  const e30 = Object.values(comp).reduce((t, x) => t + (+x.emission30d || 0), 0);
  const fut = [30, 90, 365].map(dd => { const u = at(now + dd * 864e5) - u0; return { dd, u, pc: circ ? u / circ * 100 : null, usd: price ? u * price : null }; });
  const meta = typeof d.metadata === "string" ? (() => { try { return JSON.parse(d.metadata); } catch { return {}; } })() : d.metadata || {};
  const sm = typeof d.supplyMetrics === "object" ? d.supplyMetrics : {};
  const evs = (meta.events || []).filter(e => e.timestamp * 1000 > now).sort((a, b) => a.timestamp - b.timestamp).slice(0, 8);
  const evTxt = e => esc(String(e.description || "").replace(/\{tokens\[(\d)\]\}/g, (_, i) => fmtN(e.noOfTokens?.[+i])).replace("{timestamp}", PA.fmtDate(new Date(e.timestamp * 1000).toISOString().slice(0, 10))));
  const al = src.tokenAllocation?.bySection?.final || src.tokenAllocation?.final || {};
  const alC = src.tokenAllocation?.bySection?.current || src.tokenAllocation?.current || {};
  const alRows = Object.entries(al).sort((a, b) => b[1] - a[1]);
  const TR = { insiders: "İçerdekiler", privateSale: "Özel satış", publicSale: "Halka satış", airdrop: "Airdrop", farming: "Teşvik / farming", noncirculating: "Dolaşım dışı", liquidity: "Likidite", staking: "Stake ödülü", team: "Ekip", investors: "Yatırımcılar", community: "Topluluk", advisors: "Danışmanlar", treasury: "Hazine", ecosystem: "Ekosistem", foundation: "Vakıf" };
  const lbl = k => TR[k] || TR[k.toLowerCase()] || k;
  const html = `<h3>Kilit açılımları <span class="sub">DefiLlama · ${esc(d.name || hit.slug)}</span></h3>
    <div class="grid g3">${fut.map(f => `<div class="stat"><div class="k">Önümüzdeki ${f.dd === 365 ? "1 yıl" : f.dd + " gün"}</div><div class="v sm ${f.pc > 5 ? "neg" : ""}">${fmtN(f.u)} <span class="sub">adet</span></div>
      <div class="d">${f.pc != null ? "dolaşımın %" + PA.num(f.pc, 1) + "'i" : ""}${f.usd ? " · " + PA.big(f.usd) : ""}</div></div>`).join("")}</div>
    ${e30 > 0 ? `<p class="sub">Son 30 günde gerçekleşen dağıtım: <b>${fmtN(e30)}</b> adet${circ ? ` (dolaşımın %${PA.num(e30 / circ * 100, 2)}'i, yıllık hızla ~%${PA.num(e30 * 12 / circ * 100, 1)})` : ""}${price ? ` · ${PA.big(e30 * price)}` : ""}. Takvimde zamanı belirsiz kısım bu hızla açılıyor olabilir.</p>` : ""}
    ${sm.maxSupply ? `<p class="sub">Takvime göre açılmış: ${fmtN(u0)} / ${fmtN(sm.maxSupply)} (%${PA.num(u0 / sm.maxSupply * 100, 1)})${sm.tbdAmount ? ` · zamanı belirsiz ${fmtN(sm.tbdAmount)}` : ""}</p>` : ""}
    ${evs.length ? `<div class="scroll"><table><tr><th>Tarih</th><th>Olay</th></tr>${evs.map(e => `<tr><td class="mono">${PA.fmtDate(new Date(e.timestamp * 1000).toISOString().slice(0, 10))}</td><td>${evTxt(e)}</td></tr>`).join("")}</table></div>` : '<p class="sub">Yakın tarihli planlı açılım yok.</p>'}
    ${alRows.length ? `<h3 class="mt">Token dağılımı</h3><div class="alloc">${alRows.map(([k, v]) => `<div class="alloc-r"><span>${esc(lbl(k))}</span><span class="alloc-b"><i style="width:${PA.clamp(v, 0, 100)}%"></i></span><span class="mono">%${PA.num(v, 1)}${alC[k] != null && Math.abs(alC[k] - v) > 0.5 ? ` <span class="sub">(şu an %${PA.num(alC[k], 1)})</span>` : ""}</span></div>`).join("")}</div>` : ""}`;
  const s = new String(html); s.annualUnlockUsd = fut[2].usd; return s;
}

/* DefiLlama gelir ve geri alım */
async function revenue(slugs) {
  const q = t => s => get(`${LL}/summary/fees/${s}?dataType=${t}&excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true`, 36e5).then(d => d.total30d != null || d.total24h != null ? d : null);
  const fees = await firstOk(slugs, q("dailyFees"));
  if (!fees) return () => "";
  const s = [fees.slug];
  const [rev, hold] = await Promise.all([firstOk(s, q("dailyRevenue")), firstOk(s, q("dailyHoldersRevenue"))]);
  return (mc, fdv, unlockUsd) => {
    const R = rev?.r, H = hold?.r, F = fees.r;
    const ann = x => x?.total30d != null ? x.total30d * 12 : null;
    const holdY = ann(H) != null && mc ? ann(H) / mc * 100 : null;
    const net = ann(H) != null && unlockUsd != null ? ann(H) - unlockUsd : null;
    const row = (n, x) => `<tr><td>${n}</td><td class="r">${PA.big(x?.total24h)}</td><td class="r">${PA.big(x?.total7d)}</td><td class="r">${PA.big(x?.total30d)}</td><td class="r">${PA.big(x?.total1y)}</td><td class="r">${PA.big(x?.totalAllTime)}</td></tr>`;
    return `<h3>Gelir ve geri alım <span class="sub">DefiLlama · ${esc(F.name || fees.slug)}</span></h3>
      <div class="scroll"><table><tr><th></th><th class="r">24 saat</th><th class="r">7 gün</th><th class="r">30 gün</th><th class="r">1 yıl</th><th class="r">Tüm zaman</th></tr>
      ${row("Ücret", F)}${R ? row("Protokol geliri", R) : ""}${H ? row("Sahiplere dönen (geri alım / yakım / dağıtım)", H) : ""}</table></div>
      <div class="grid g4 mt">
        <div class="stat"><div class="k">P/S (piyasa değeri / yıllık gelir)</div><div class="v sm">${ann(R) && mc ? PA.num(mc / ann(R), 1) + "x" : "—"}</div><div class="d">FDV / gelir ${ann(R) && fdv ? PA.num(fdv / ann(R), 1) + "x" : "—"}</div></div>
        <div class="stat"><div class="k">Yıllık geri alım getirisi</div><div class="v sm ${holdY > 5 ? "pos" : ""}">${holdY == null ? "—" : "%" + PA.num(holdY, 1)}</div><div class="d">Son 30 gün × 12 ÷ piyasa değeri</div></div>
        <div class="stat"><div class="k">Yıllık açılım değeri</div><div class="v sm ${unlockUsd > 0 ? "neg" : ""}">${PA.big(unlockUsd)}</div><div class="d">Bugünkü fiyatla önümüzdeki 1 yılın açılımları</div></div>
        <div class="stat"><div class="k">Net arz baskısı</div><div class="v sm ${net == null ? "" : net >= 0 ? "pos" : "neg"}">${net == null ? "—" : (net >= 0 ? "Geri alım baskın " : "Açılım baskın ") + PA.big(Math.abs(net))}</div><div class="d">Yıllık geri alım − yıllık açılım</div></div>
      </div>`;
  };
}

/* ---------- Solana token (Jupiter) ---------- */
async function showJup(mint) {
  det.innerHTML = '<div class="sub">Yükleniyor…</div>';
  let t; try { t = (await get(`https://lite-api.jup.ag/tokens/v2/search?query=${mint}`))[0]; } catch { }
  if (!t) { det.innerHTML = '<div class="sub">Token bulunamadı.</div>'; return; }
  const s = t.stats24h || {};
  det.innerHTML = `<div class="flex"><div class="coin" style="gap:10px">${t.icon ? `<img src="${esc(t.icon)}" alt="" width="34" height="34">` : ""}<div><h2 style="margin:0">${esc(t.name)} <span class="sub">${esc(t.symbol)}</span></h2><div class="sub mono">${esc(mint)}</div></div></div>
    <div class="row"><button class="btn sm" id="srTrade">Portföye işlem ekle</button><a class="btn sm" href="https://jup.ag/tokens/${esc(mint)}" target="_blank" rel="noopener">Jupiter</a></div></div>
  <div class="grid g4 mt">
    <div class="stat"><div class="k">Fiyat</div><div class="v">${PA.usd(t.usdPrice)}</div><div class="d">24s ${pct(s.priceChange)}</div></div>
    <div class="stat"><div class="k">Piyasa değeri / FDV</div><div class="v sm">${PA.big(t.mcap)} / ${PA.big(t.fdv)}</div><div class="d">Likidite ${PA.big(t.liquidity)}</div></div>
    <div class="stat"><div class="k">Dolaşım / toplam arz</div><div class="v sm">${fmtN(t.circSupply)} / ${fmtN(t.totalSupply)}</div><div class="d">${t.circSupply && t.totalSupply ? "%" + PA.num(t.circSupply / t.totalSupply * 100, 1) + " dolaşımda" : ""}</div></div>
    <div class="stat"><div class="k">Sahip sayısı</div><div class="v sm">${fmtN(t.holderCount)}</div><div class="d">${t.audit?.mintAuthorityDisabled === false ? '<span class="neg">Basım yetkisi açık: yeni token basılabilir</span>' : t.audit?.mintAuthorityDisabled ? "Basım yetkisi kapalı (sabit arz)" : ""}</div></div>
  </div>
  <div class="grid g3 mt"><div class="stat"><div class="k">24s alım / satım hacmi</div><div class="v sm">${PA.big(s.buyVolume)} / ${PA.big(s.sellVolume)}</div></div>
    <div class="stat"><div class="k">Organik skor</div><div class="v sm">${t.organicScore != null ? PA.num(t.organicScore, 0) + " / 100" : "—"}</div><div class="d">${esc(t.organicScoreLabel || "")}</div></div>
    <div class="stat"><div class="k">İlk 10 cüzdan payı</div><div class="v sm">${t.audit?.topHoldersPercentage != null ? "%" + PA.num(t.audit.topHoldersPercentage, 1) : "—"}</div><div class="d">${t.isVerified ? "Jupiter doğrulanmış" : "Doğrulanmamış token"}</div></div></div>`;
  $("#srTrade").onclick = () => tradeFor("crypto", t.symbol);
}

/* ---------- hisse ---------- */
function tv(kind, cfg, h) {   // TradingView: yalnızca kendi alan adındaki çerçeve (sayfada dış kod çalışmaz)
  const wrap = document.createElement("div"); wrap.appendChild(PA.tvFrame(kind, { colorTheme: PA.themeName(), isTransparent: true, ...cfg }, h || cfg.height || 400)); return wrap;
}
function showStock(sym, mkt) {
  const bist = mkt === "bist"; const tvSym = bist ? "BIST:" + sym : sym;
  const daily = (M.markets?.stocks?.[mkt] || []).find(s => s.sym.replace(/\.IS$/, "").replace(/^\^/, "") === sym);
  const hl = (PA.live?.us || []).find(s => s.sym === sym);
  det.innerHTML = `<div class="flex"><h2 style="margin:0">${esc(sym)} <span class="sub">${bist ? "Borsa İstanbul" : "ABD"}</span></h2>
      <div class="row"><button class="btn sm" id="srTrade">Portföye işlem ekle</button><a class="btn sm" href="https://www.tradingview.com/symbols/${esc(tvSym.replace(":", "-"))}/" target="_blank" rel="noopener">TradingView</a></div></div>
    ${daily || hl ? `<div class="grid g4 mt">${daily ? `<div class="stat"><div class="k">Son kapanış</div><div class="v sm">${bist ? "₺" + PA.num(daily.last, 2) : PA.usd(daily.last)}</div><div class="d">1g ${pct(daily.d1)} · 1a ${pct(daily.m1)} · 1y ${pct(daily.y1)}</div></div>
      <div class="stat"><div class="k">52 hafta</div><div class="v sm">${PA.num(daily.lo52, 2)} – ${PA.num(daily.hi52, 2)}</div><div class="d">Yılbaşından ${pct(daily.ytd)}</div></div>` : ""}
      ${hl ? `<div class="stat"><div class="k">7/24 fiyat (Hyperliquid)</div><div class="v sm">${PA.usd(hl.p)}</div><div class="d">24s <span class="${PA.cls(hl.c24)}">${pct(hl.c24)}</span> · OI ${PA.big(hl.oi)}</div></div>` : ""}</div>` : ""}
    ${bist ? `<div class="card mt" id="srBc"><div class="flex"><h3 style="margin:0">${esc(sym)} grafiği <span class="sub" id="srBcSt">yükleniyor…</span></h3>
        </div><div class="seg mt" id="srBcTf">${TFS.map(([k, l]) => `<button data-bctf="${k}">${l}</button>`).join("")}</div>
        <div id="srBcQ" class="grid g4 mt"></div><canvas id="srBcCv" style="width:100%;display:block" class="mt"></canvas>
        <p class="sub">Mumlar Yahoo Finance'ten (15 dk: son 60 gün, 1 sa ve 4 sa: son 2 yıl); Yahoo açılmazsa gün/hafta/ay/yıl İş Yatırım'dan (açılış verilmez, gövde önceki kapanıştan başlar). Son fiyat İş Yatırım, borsa açıkken 30 sn'de bir. Ücretsiz BIST verisi ~15 dk gecikmelidir. Saatler UTC.</p></div>` : `
    <div id="srTvInfo" class="mt"></div><div id="srTvChart" class="mt" style="height:420px"></div><div id="srTvFin" class="mt"></div>
    <p class="sub">Fiyat, grafik ve bilanço verisi TradingView'dan gelir.</p>`}
    ${bist ? '<div id="srBist" class="mt"><div class="sub">Finansallar yükleniyor…</div></div>' : ""}`;
  if (!bist) {
    $("#srTvInfo").appendChild(tv("symbol-info", { symbol: tvSym }));
    $("#srTvChart").appendChild(tv("advanced-chart", { symbol: tvSym, interval: "D", height: 420, autosize: false, allow_symbol_change: false, hide_side_toolbar: true, timezone: "Europe/Istanbul" }, 420));
    $("#srTvFin").appendChild(tv("financials", { symbol: tvSym, displayMode: "regular", height: 560 }, 560));
  }
  $("#srTrade").onclick = () => tradeFor(bist ? "bist" : "us", sym);
  if (bist) { bistChart(sym); PA.loadBist().then(() => bistBox(sym)); }
}
/* BIST grafiği: Yahoo (15 dk / 1 sa / 4 sa / gün / hafta / ay / yıl) + İş Yatırım (günlük yedek, canlı kotasyon); kendi mum grafiğimiz
   (TradingView gömülü grafiği BIST'i göstermiyor). Kaynaklar tarayıcıya CORS izni vermediği için PA.bist.fetchJSON (kendi aracımız → doğrudan → aracılar). */
const TFS = [["15m", "15 dk", "15m", "60d"], ["1h", "1 sa", "60m", "730d"], ["4h", "4 sa", "60m", "730d"], ["1d", "Gün", "1d", "5y"], ["1w", "Hafta", "1wk", "10y"], ["1M", "Ay", "1mo", "max"], ["1y", "Yıl", "1mo", "max"]];
const BC = { sym: null, tf: "4h", cache: {}, q: null, tmr: 0, src: "" };
try { const t = localStorage.getItem("pa-bist-tf"); if (TFS.some(x => x[0] === t)) BC.tf = t; } catch { }
const tl2 = v => "₺" + PA.num(v, v >= 1 ? 2 : 4);
/* mumları büyük aralığa topla (4 sa: UTC 4 saatlik pencere; yıl: takvim yılı) */
function agg(bars, keyOf) { const out = []; for (const b of bars) { const k = keyOf(b.t); const x = out[out.length - 1];
  if (x && x.k === k) { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v || 0; } else out.push({ k, t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }); } return out; }
const keyOf = tf => tf === "4h" ? t => Math.floor(t / 144e5) : tf === "1y" ? t => new Date(t).getUTCFullYear() : tf === "1w" ? t => Math.floor((t / 864e5 + 3) / 7) : tf === "1M" ? t => { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); } : null;
async function yahoo(sym, tf) {
  const T = TFS.find(x => x[0] === tf); const host = ["query1", "query2"];
  for (const h of host) { try { const d = await PA.bist.fetchJSON(`https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}.IS?range=${T[3]}&interval=${T[2]}&includePrePost=false`, 15000);
      const r = d?.chart?.result?.[0]; const ts = r?.timestamp || [], q = r?.indicators?.quote?.[0] || {}; const out = [];
      ts.forEach((t, i) => { const c = q.close?.[i]; if (c == null) return; const o = q.open?.[i] ?? c; out.push({ t: t * 1000, o, h: Math.max(q.high?.[i] ?? c, o, c), l: Math.min(q.low?.[i] ?? c, o, c), c, v: q.volume?.[i] || 0 }); });
      if (out.length > 1) return out; } catch { } }
  return null;
}
async function loadTf(sym, tf) {
  const k = sym + "|" + tf; if (BC.cache[k]) return BC.cache[k];
  let bars = await yahoo(sym, tf), src = "Yahoo";
  if (!bars && !["15m", "1h", "4h"].includes(tf)) { const h = await PA.bist.hist(sym, 3650).catch(() => null); if (h?.length) { bars = h; src = "İş Yatırım"; } }
  if (!bars) return null;
  const kf = keyOf(tf); if (kf && (tf === "4h" || tf === "1y" || src === "İş Yatırım")) bars = agg(bars, kf);
  return (BC.cache[k] = { bars, src, at: Date.now() });
}
function bcDraw() {
  const cv = $("#srBcCv"); const D = BC.cache[BC.sym + "|" + BC.tf]; if (!cv || !D) return;
  const bars = D.bars.map(b => ({ ...b })); const q = BC.q; const L = bars[bars.length - 1];
  if (q?.last && L && Math.abs(q.last / L.c - 1) < 0.12) { L.c = q.last; L.h = Math.max(L.h, q.last); L.l = Math.min(L.l, q.last); }   /* son mum İş Yatırım kotasyonuyla (gecikmeli) */
  PA.drawCandles(cv, bars, { digits: L.c < 1 ? 4 : 2, res: BC.tf === "15m" ? "15m" : BC.tf, show: BC.tf === "1y" ? 30 : 120, h: cv.clientWidth > 540 ? 340 : 270, pf: (v, d) => "₺" + PA.num(v, d) });
  const p = q?.last || L.c; const prev = q?.prev; const ch = prev ? (p / prev - 1) * 100 : null;
  const vis = bars.slice(-120); const first = vis[0]?.c; const st = (k, v, d) => `<div class="stat"><div class="k">${k}</div><div class="v sm">${v}</div><div class="d">${d || ""}</div></div>`;
  const qb = $("#srBcQ"); if (qb) qb.innerHTML = st("Fiyat", tl2(p), `${ch != null ? `<span class="${PA.cls(ch)}">${PA.pct(ch)}</span> bugün` : ""}${q?.bid ? ` · alış ${tl2(q.bid)} / satış ${tl2(q.ask)}` : ""}`)
    + st("Bugün", q?.low ? `${tl2(q.low)} – ${tl2(q.high)}` : "—", q?.vol ? "hacim ₺" + PA.bigN(q.vol) : "")
    + st("52 hafta", q?.yl ? `${tl2(q.yl)} – ${tl2(q.yh)}` : "—", q?.yh ? `zirveden ${PA.pct((p / q.yh - 1) * 100)}` : "")
    + st("Görünen aralık", first ? `<span class="${PA.cls(p / first - 1)}">${PA.pct((p / first - 1) * 100)}</span>` : "—", `${vis.length} mum · ${esc(TFS.find(x => x[0] === BC.tf)[1])}`);
  const s = $("#srBcSt"); if (s) s.textContent = `${D.src}${q?.upd ? ` · son fiyat ${String(q.upd).slice(11, 16)} TSİ (~15 dk gecikmeli)` : ""}`;
}
async function showTf(sym, tf) {
  BC.tf = tf; try { localStorage.setItem("pa-bist-tf", tf); } catch { }
  for (const x of $("#srBcTf")?.children || []) x.classList.toggle("on", x.dataset.bctf === tf);
  const s = $("#srBcSt"); if (!BC.cache[sym + "|" + tf] && s) s.textContent = "yükleniyor…";
  const D = await loadTf(sym, tf); if (BC.sym !== sym || BC.tf !== tf) return;
  if (!D) { if (s) s.innerHTML = `veri alınamadı (${["15m", "1h", "4h"].includes(tf) ? "gün içi veri yalnızca Yahoo'da" : "Yahoo ve İş Yatırım"}; tarayıcı bu sitelere doğrudan bağlanamıyor, aracı sunucular cevap vermedi)`; return; }
  bcDraw();
}
async function bistChart(sym) {
  BC.sym = sym; BC.q = null; clearInterval(BC.tmr);
  if (!PA.bist?.fetchJSON) { const s = $("#srBcSt"); if (s) s.textContent = "veri modülü yok"; return; }
  $("#srBcTf")?.addEventListener("click", e => { const b = e.target.closest("[data-bctf]"); if (b) showTf(sym, b.dataset.bctf); });
  showTf(sym, BC.tf);
  const tick = async () => { if (BC.sym !== sym || !$("#srBcCv")) { clearInterval(BC.tmr); return; } try { const q = await PA.bist.quote(sym); if (q && BC.sym === sym) { BC.q = q; bcDraw(); } } catch { } };
  tick(); BC.tmr = setInterval(tick, 30e3);
}
/* BIST: İş Yatırım finansalları, sektör karşılaştırması, takas/sahiplik ve Fintables bağlantıları */
function bistBox(sym) {
  const el = $("#srBist"); if (!el) return; const C = M.bist?.companies || {}; const c = C[sym];
  const links = `<div class="row mt">${[["Fintables şirket", `https://fintables.com/sirketler/${sym}`], ["Fintables oran analizi", `https://fintables.com/sirketler/${sym}/oran-analizi/rasyo-analiz-tablosu`],
      ["Fintables aracı kurum dağılımı", "https://fintables.com/araci-kurumlar/araci-kurum-dagilimi"], ["Fintables takas analizi", "https://fintables.com/araci-kurumlar/takas-analizi"],
      ["İş Yatırım şirket kartı", `https://www.isyatirim.com.tr/tr-tr/analiz/hisse/Sayfalar/sirket-karti.aspx?hisse=${sym}`], ["KAP bildirimleri", `https://www.kap.org.tr/tr/bildirim-sorgu?srcbar=Y&cmp=Y&cat=4&slf=ALL&q=${sym}`]]
      .map(([t, h]) => `<a class="btn sm" href="${esc(h)}" target="_blank" rel="noopener">${t}</a>`).join("")}</div>`;
  if (!c) { el.innerHTML = `<p class="sub">Bu kod için İş Yatırım verisi bulunamadı.</p>${links}`; return; }
  const bank = c.group === "UFRS"; const tl = v => v == null ? "—" : "₺" + PA.bigN(v); const x = (v, d = 1) => v == null ? "—" : PA.num(v, d) + "x"; const pc = v => v == null ? "—" : "%" + PA.num(v, 1);
  const peers = Object.entries(C).filter(([k, v]) => v.sector === c.sector && k !== sym && v.pe);
  const med = k => PA.median(peers.map(([, v]) => v[k]).filter(v => v != null && v > 0 && v < 200));
  const cmp = (k, lowGood = true) => { const m = med(k); if (m == null || c[k] == null) return ""; const cheap = lowGood ? c[k] < m : c[k] > m; return `<span class="pill ${cheap ? "good" : "warn"}">sektör medyanı ${PA.num(m, 1)}</span>`; };
  const stat = (k, v, d, ex) => `<div class="stat"><div class="k">${k}</div><div class="v sm">${v}</div><div class="d">${d}</div>${ex ? `<p class="sub" style="margin:6px 0 0">${ex}</p>` : ""}</div>`;
  el.innerHTML = `<h3>Temel veriler <span class="sub">${esc(c.name)} · ${esc(c.sector)} · son bilanço ${esc(c.period || "—")} · ${PA.ago(M.bist.asOf)}</span></h3>
    <div class="grid g4">
      ${stat("Kapanış", "₺" + PA.num(c.close, 2), `piyasa değeri ${tl(c.mcapTl)} · ${PA.big(c.mcapUsd)}`)}
      ${stat("F/K", x(c.pe), cmp("pe"), "Fiyat ÷ son 12 ay net kâr. Kaç yıllık kârla şirketin bugünkü değerini geri kazanacağını gösterir; düşük olan ucuzdur.")}
      ${stat("PD/DD", x(c.pb, 2), cmp("pb"), "Piyasa değeri ÷ özkaynak. 1'in altı şirketin defter değerinin altında işlem gördüğü anlamına gelir; bankalarda ROE ile birlikte okunur.")}
      ${bank ? stat("Özkaynak kârlılığı (ROE)", pc(c.roe), cmp("roe", false), "Net kâr ÷ özkaynak. Bankalar için en önemli kârlılık ölçüsü; enflasyonun üzerinde olması reel değer yaratıldığını gösterir.")
        : stat("FD/FAVÖK", x(c.evEbitda), cmp("evEbitda"), "Firma değeri (piyasa değeri + net borç) ÷ faiz, amortisman ve vergi öncesi kâr. Borçluluk farkını da hesaba katan değerleme oranı.")}
    </div>
    <div class="grid g4 mt">
      ${stat(bank ? "Gelirler (12 ay)" : "Satışlar (12 ay)", tl(c.salesTtm), `son çeyrek yıllık ${pc(c.salesYoy)}`)}
      ${stat("Net kâr (12 ay)", tl(c.netTtm), `son çeyrek yıllık ${pc(c.netYoy)}${bank ? "" : " · net marj " + pc(c.netM)}`)}
      ${bank ? stat("Toplam varlık", tl(c.assets), `özkaynak ${tl(c.equity)}`) : stat("FAVÖK (12 ay)", tl(c.ebitdaTtm), `FAVÖK marjı ${pc(c.ebitdaM)} · brüt marj ${pc(c.grossM)}`)}
      ${bank ? stat("Halka açıklık", pc(c.float), "borsada serbest dolaşan pay") : stat("Net borç / FAVÖK", x(c.ndEbitda), `net borç ${tl(c.netDebt)} · ROE ${pc(c.roe)}`, "3x üzeri yüksek borçluluk; eksi değer şirketin net nakitte olduğunu gösterir.")}
    </div>
    ${!bank && c.fx != null ? `<p class="sub">Net döviz pozisyonu: ${tl(c.fx)} ${c.fx < 0 ? "(açık pozisyon: TL değer kaybı bilançoyu olumsuz etkiler)" : "(fazla: TL değer kaybından olumlu etkilenir)"} · işletme nakit akışı (12 ay) ${tl(c.cfoTtm)}</p>` : ""}
    ${(c.quarters || []).length ? `<div class="scroll mt"><table><tr><th>Çeyrek</th><th class="r">${bank ? "Gelir" : "Satış"}</th>${bank ? "" : '<th class="r">Faaliyet kârı</th>'}<th class="r">Net kâr</th></tr>${c.quarters.map(q => `<tr><td>${esc(q.p)}</td><td class="r">${tl(q.sales)}</td>${bank ? "" : `<td class="r">${tl(q.ebit)}</td>`}<td class="r ${PA.cls(q.net)}">${tl(q.net)}</td></tr>`).join("")}</table></div>` : ""}
    <h3 class="mt">Takas ve sahiplik</h3>
    <div class="grid g3">
      ${stat("Halka açıklık oranı", pc(c.float), `ödenmiş sermaye ${tl(c.capital)}`, "Borsada serbestçe işlem gören payların oranı. Düşükse hisse az lotla sert hareket edebilir; büyük yatırımcılar için likidite sınırlıdır.")}
      ${stat("Sektördeki sıra", `${1 + Object.values(C).filter(v => v.sector === c.sector && (v.mcapTl || 0) > (c.mcapTl || 0)).length} / ${Object.values(C).filter(v => v.sector === c.sector).length}`, `${esc(c.sector)} sektörü, piyasa değerine göre`)}
      ${stat("Takas analizi", "Fintables'ta", "aracı kurum bazında pay dağılımı ve değişimi", "Takas analizi, hisselerin hangi aracı kurumlarda saklandığını ve bunun nasıl değiştiğini gösterir; büyük kurumların (ör. yabancı ağırlıklı aracı kurumlar) payını artırması birikim işareti sayılır. Veri MKK lisanslı olduğu için Fintables'ta üyelikle açılır; uygulamaya otomatik çekilemiyor.")}
    </div>
    ${links}
    <p class="sub">Finansallar İş Yatırım'ın herkese açık mali tablo verisinden (TL, son 12 ay = son 4 çeyreğin toplamı). Fintables, otomatik erişimi engellediği (Cloudflare) için doğrudan okunamıyor; bağlantılar Fintables'taki ilgili sayfaları açar.</p>`;
}

function tradeFor(kind, sym) {
  close(); PA.go?.("portfoy");
  setTimeout(() => { const k = $("#tKind"); if (k) { k.value = kind; k.dispatchEvent(new Event("change")); } const s = $("#tSym"); if (s) s.value = String(sym).toUpperCase(); $("#tQty")?.focus(); }, 60);
}
})();
