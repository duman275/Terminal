/* Quantico – Variational (Omni) ve VAR tokeni sekmesi
   TGE öncesi: Omni hacim/OI, gelir ve hazine, onaylı geri alım, tokenomik, puanlarının airdrop değeri, emsal değerleme.
   TGE sonrası (data/var.json → token.listed): canlı fiyat/işlem/emir defteri (Hyperliquid'de listelenirse), piyasa değeri, FDV,
   arz, fiyat geçmişi, airdrop'unun canlı değeri, geri alım getirisi ve P/FCFt. */
"use strict";
(() => {
const { $, esc, M, S } = PA;
const n = (v, d = 2) => PA.num(v, d), b = v => PA.big(v), u = v => PA.usd(v), p = (v, d = 1) => v == null ? "—" : PA.pct(v, d);
const stat = (k, v, d, ex, cls) => `<div class="stat"><div class="k">${k}</div><div class="v sm ${cls || ""}">${v}</div><div class="d">${d || ""}</div>${ex ? `<p class="sub" style="margin:6px 0 0">${ex}</p>` : ""}</div>`;
let mk = null;
const air = () => S.airdrops.find(a => a.id === "variational") || {};

function render() {
  const el = $("#varBody"); if (!el) return;
  const D = M.var || {}; const T = D.token || {}; const O = D.omni || {}; const I = M.intel?.variational; const a = air();
  const perp = (M.markets?.perps || []).find(x => x.name === "Variational") || {};
  const vol = O.vol24 || perp.vol24h, oi = O.oi || perp.oi;
  const listed = !!T.listed;
  const days = a.tgeDate ? PA.daysTo(a.tgeDate) : null;
  const pts = +a.points || 0, tot = PA.totPts(a) || 0; const share = tot ? pts / tot : 0;
  const v = PA.impliedFdv("Variational", true);
  const annBB = I ? I.treasuryIn * 365 / I.periodDays : null;
  const peers = (M.markets?.perps || []).filter(x => x.fdv && x.name !== "Variational");
  const fdvs = [1e9, 1.5e9, 2e9, 2.5e9, 3e9, ...(v?.mid ? [v.mid] : []), ...(listed && T.fdv ? [T.fdv] : [])].sort((x, y) => x - y);
  let h = "";
  /* ---- durum ve TGE ---- */
  h += `<div class="card"><div class="flex"><h2 style="margin:0">${listed ? "VAR tokeni işlemde" : "TGE bekleniyor"}</h2><span class="pill ${listed ? "good" : "warn"}">${listed ? "TGE yapıldı" : days != null ? `≈ ${days} gün (tahmini ${PA.fmtDate(a.tgeDate)})` : "Q4 2026"}</span></div>
    ${listed ? `<div id="vrPx" class="mt"></div>` : `<p class="sub mt">${esc(a.status || "TGE Q4 2026 hedefinde, kesin tarih açıklanmadı.")} VAR CoinGecko'da ön listelemede (${n(T.watch, 0)} kişi izliyor). Fiyat oluştuğu gün bu sekme kendiliğinden canlı piyasa moduna geçer.</p>`}</div>`;
  /* ---- Lighter ön piyasa (TGE öncesi VAR perp) ---- */
  h += `<div class="card mt"><div class="flex"><h2 style="margin:0">Lighter ön piyasa: VARIATIONAL perp</h2><span id="vrLtSt" class="sub"></span></div><div id="vrLt" class="mt"><div class="sub">Yükleniyor…</div></div></div>`;
  /* ---- canlı piyasa (TGE sonrası) ---- */
  if (listed) {
    h += `<div class="card mt"><div class="flex"><h2 style="margin:0">Canlı işlem akışı ve emir defteri</h2><span id="vrSt" class="sub"></span></div>
      ${T.hlPerp || T.hlSpot ? `<div id="vrAgg" class="mt"></div><div class="scroll mt" style="max-height:440px;overflow-y:auto"><table id="vrTape"></table></div><div id="vrBook" class="mt"></div>` : '<p class="sub">VAR henüz Hyperliquid\'de listelenmedi; listelenince canlı işlemler ve emir defteri burada görünür. Fiyat CoinGecko\'dan gelir.</p>'}</div>
      <div class="card mt"><h2>VAR piyasa verisi</h2><div class="grid g4">
        ${stat("Piyasa değeri / FDV", `${b(T.mcap)} / ${b(T.fdv)}`, `dolaşım ${n(T.circ / 1e6, 0)} Mn / toplam ${n(T.total / 1e6, 0)} Mn VAR`, "TGE'de dolaşım = genesis airdrop (%32) + açılan ekosistem payı; ekip ve yatırımcı payı (%50) 12 ay kilitli.")}
        ${stat("24s hacim", b(T.vol24), `24s ${p(T.chg24)} · 7g ${p(T.chg7d)}`)}
        ${stat("Zirve / dip", `${u(T.ath)} / ${u(T.atl)}`, T.listedSince ? `işlemde ${T.listedSince}'den beri` : "")}
        ${stat("Senin airdrop'un (canlı)", b(T.fdv ? T.fdv * 0.32 * share : null), `${n(pts, 0)} puan · havuzun %${n(share * 100, 4)}'i`, "Genesis airdrop'u (%32) puan payınla çarpılır; kesin token sayısı claim ekranında görünür.", "pos")}
      </div><div id="vrChart" class="mt"></div></div>`;
  }
  /* ---- Omni ---- */
  h += `<div class="card mt"><h2>Omni borsası</h2><div class="grid g4">
    ${stat("24s hacim", b(vol), `${O.pairs || perp.pairs || "—"} perp piyasası`, "Omni sıfır ücretli RFQ borsası; tüm işlemlerin karşı tarafı OLP (Omni Likidite Sağlayıcı).")}
    ${stat("Açık pozisyon", b(oi), "DefiLlama")}
    ${stat("Hacim / OI", n(vol / oi, 1) + "x", "günlük devir hızı")}
    ${stat("Emsal değerleme (FDV)", b(v?.mid), v ? `${b(v.lo)} – ${b(v.hi)}` : "", "Token'ı olan perp DEX'lerin (Hyperliquid hariç) medyan FDV/OI ve FDV/hacim çarpanlarının Omni'ye uygulanması.")}
  </div><div id="vrOi" class="mt"></div>
  <div class="scroll mt"><table><tr><th>Borsa</th><th class="r">FDV</th><th class="r">24s hacim</th><th class="r">OI</th><th class="r">FDV/OI</th><th class="r">FDV/hacim</th></tr>
    <tr class="hl"><td><b>Variational</b></td><td class="r">${listed ? b(T.fdv) : "TGE öncesi"}</td><td class="r">${b(vol)}</td><td class="r">${b(oi)}</td><td class="r">${listed && T.fdv ? n(T.fdv / oi, 1) : "—"}</td><td class="r">${listed && T.fdv ? n(T.fdv / vol, 2) : "—"}</td></tr>
    ${peers.map(x => `<tr><td>${esc(x.name)}</td><td class="r">${b(x.fdv)}</td><td class="r">${b(x.vol24h)}</td><td class="r">${b(x.oi)}</td><td class="r">${n(x.fdvOi, 1)}</td><td class="r">${n(x.fdvVol, 2)}</td></tr>`).join("")}</table></div></div>`;
  /* ---- gelir, hazine, geri alım ---- */
  if (I) h += `<div class="card mt"><h2>Gelir, hazine ve geri alım</h2><div class="grid g4">
    ${stat("Brüt spread geliri", b(I.grossSpread), `${esc(I.period)} · yıllık ≈ ${b(I.grossSpread * 365 / I.periodDays)}`)}
    ${stat("Hazineye giden", b(I.treasuryIn), `spread'in %20'si · yıllık ≈ ${b(annBB)}`, null, "pos")}
    ${stat("Hazine bakiyesi", b(I.treasuryBal), I.treasuryBalPrev ? `${PA.fmtDate(I.treasuryBalPrev.date)}: ${b(I.treasuryBalPrev.value)}` : "")}
    ${stat("Geri alım getirisi", listed && T.mcap ? "%" + n(annBB / T.mcap * 100, 1) : "TGE sonrası", listed && T.mcap ? `P/FCFt ${n(T.mcap / annBB, 0)}x (dolaşımdaki piyasa değeriyle)` : "aşağıda FDV senaryoları")}
  </div><p class="sub">${esc(I.policy)} ${esc(I.status)} ${esc(I.mechanics || "")}</p>
  <div class="scroll"><table><tr><th>FDV</th><th class="r">Dolaşım (%32)</th><th class="r">Geri alım getirisi</th><th class="r">P/FCFt (FDV)</th><th class="r">P/FCFt (dolaşım)</th></tr>${fdvs.map(f => `<tr class="${listed && Math.abs(f - T.fdv) < 1 ? "hl" : ""}"><td>${b(f)}${v?.mid && Math.abs(f - v.mid) < 1 ? ' <span class="pill">emsal</span>' : ""}${listed && Math.abs(f - T.fdv) < 1 ? ' <span class="pill good">bugün</span>' : ""}</td>
    <td class="r">${b(f * 0.32)}</td><td class="r">%${n(annBB / (f * 0.32) * 100, 1)}</td><td class="r">${n(f / annBB, 0)}x</td><td class="r"><b>${n(f * 0.32 / annBB, 0)}x</b></td></tr>`).join("")}</table></div>
  <p class="sub">Kıyas: HYPE ${n((M.pfcf?.rows || []).find(r => r.sym === "HYPE")?.pf, 0)}x, LIT ${n((M.pfcf?.rows || []).find(r => r.sym === "LIT")?.pf, 0)}x, ASTER ${n((M.pfcf?.rows || []).find(r => r.sym === "ASTER")?.pf, 0)}x (P/FCFt, Perp sekmesi). Kaynak: ${(I.sources || []).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join(" · ")}</p></div>`;
  /* ---- tokenomik ve airdrop'un ---- */
  h += `<div class="card mt"><h2>Tokenomik ve senin airdrop'un</h2><div class="grid g4">
    ${stat("Genesis airdrop", "%32", "TGE'de tamamen açık", "En az 1 puanı olan herkese puan payıyla dağıtılır; açılmayan pay yakılır.")}
    ${stat("Ekosistem rezervi", "%18", "teşvik ve büyüme")}
    ${stat("Ekip ve yatırımcılar", "%50", "12 ay kilitli, ardından en az 3 yıl vesting", "TGE'den 12 ay sonra ilk açılım başlar; o tarih önemli satış baskısı riskidir.")}
    ${stat("Puanın", n(pts, 0), `toplam puan ${n(tot / 1e6, 1)} Mn (tahmin) · payın %${n(share * 100, 4)}`, "Airdrop sekmesinden puanını ve toplam puan tahminini güncelleyebilirsin.")}
  </div>
  <div class="scroll mt"><table><tr><th>TGE FDV</th><th class="r">Airdrop havuzu (%32)</th><th class="r">Senin payın</th><th class="r">1 puan</th></tr>${fdvs.map(f => `<tr class="${listed && Math.abs(f - T.fdv) < 1 ? "hl" : ""}"><td>${b(f)}</td><td class="r">${b(f * 0.32)}</td><td class="r"><b>${u(f * 0.32 * share)}</b></td><td class="r">${u(tot ? f * 0.32 / tot : null)}</td></tr>`).join("")}</table></div>
  <p class="sub">${esc(a.note || "")} TGE sonrası "tut mu sat mı" senaryoları için Airdrop sekmesindeki Strateji düğmesini kullan.</p></div>`;
  el.innerHTML = h;
  const oh = O.oiHist || []; if (oh.length > 5) PA.lineChart($("#vrOi"), [{ data: oh, color: "var(--c2)", w: 1.6 }], { fmt: v => PA.big(v), label: "Omni açık pozisyon", h: 180 });
  if (listed) {
    if ((T.history || []).length > 1) PA.lineChart($("#vrChart"), [{ data: T.history, color: "var(--c1)", w: 1.6 }], { fmt: v => PA.usd(v), label: "VAR fiyatı", h: 200 });
    if ((T.hlPerp || T.hlSpot) && !mk) mk = PA.liveMarket({ key: "vr", tab: "var", perp: T.hlPerp ? "VAR" : null, spot: T.hlSpot, bybit: "VARUSDT", okx: "VAR-USDT", whale: 5e4, block: 5e5, min: 10000, ids: { status: "#vrSt", tape: "#vrTape", agg: "#vrAgg", book: "#vrBook" } });
    if (mk) { mk.start(); mk.renderTape(); mk.renderBook(); }
    const px = mk?.price() || T.price;
    $("#vrPx").innerHTML = `<div class="grid g3">${stat("VAR fiyatı (canlı)", u(px), mk?.S.src || "CoinGecko")}${stat("Hyperliquid perp", T.hlPerp ? `fonlama %${n(T.hlPerp.funding, 1)}` : "listelenmedi", T.hlPerp ? `OI ${b(T.hlPerp.oi)}` : "")}${stat("Airdrop değerin", u((T.total || T.max) ? px * (T.total || T.max) * 0.32 * share : T.fdv * 0.32 * share), `≈ ${n((T.total || T.max || 0) * 0.32 * share, 0)} VAR · canlı fiyatla`)}</div>`;
  }
}
/* Lighter ön piyasa: 5 sn'de bir REST (CORS açık); fiyat token başına, FDV için 1 milyar arz varsayılır (resmi arz açıklanmadı) */
const LT = "https://mainnet.zklighter.elliot.ai/api/v1"; let ltTimer = 0, ltHist = [];
/* Lighter ön piyasa mum grafiği: /candles (1 dk…1 gün), son mum 5 sn'de bir son işlem fiyatıyla canlı güncellenir */
const LC = PA.ltc = PA.ltc || { res: "15m", c: [], at: 0 };
const RES = { "1m": [60e3, "1 dk", 2], "5m": [300e3, "5 dk", 2], "15m": [900e3, "15 dk", 5], "1h": [3600e3, "1 saat", 20], "4h": [14400e3, "4 saat", 80], "1d": [864e5, "1 gün", 400] };
async function ltCandles(force) {
  if (!force && Date.now() - LC.at < 60e3 && LC.c.length) return; const [ms, , days] = RES[LC.res]; const now = Math.floor(Date.now() / 1000);
  try { const d = await PA.getJSON(`${LT}/candles?market_id=4098&resolution=${LC.res}&start_timestamp=${now - days * 86400}&end_timestamp=${now}&count_back=300`);
    LC.c = (d.c || []).map(x => ({ t: x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.V || 0 })).slice(-240); LC.at = Date.now(); LC.err = null; } catch (e) { LC.err = e.message; }
}
function ltLive(px, vol) { // son mumu canlı fiyatla güncelle / yeni mum aç
  if (!px || !LC.c.length) return; const ms = RES[LC.res][0]; const t0 = Math.floor(Date.now() / ms) * ms; let k = LC.c[LC.c.length - 1];
  if (k.t < t0) { k = { t: t0, o: k.c, h: px, l: px, c: px, v: 0 }; LC.c.push(k); if (LC.c.length > 240) LC.c.shift(); }
  k.h = Math.max(k.h, px); k.l = Math.min(k.l, px); k.c = px;
}
function ltDraw() {
  const cv = $("#vrLtCv"); if (!cv || !PA.drawCandles) return; const C = LC.c; if (C.length < 2) return;
  PA.drawCandles(cv, C, { digits: 4, res: LC.res });
  const vis = C.slice(-150), last = C[C.length - 1].c, ch = (last / vis[0].o - 1) * 100; const hiA = Math.max(...vis.map(k => k.h)), loA = Math.min(...vis.map(k => k.l));
  const info = $("#vrLtInfo"); if (info) info.innerHTML = `Görünen aralıkta: <b class="${ch >= 0 ? "pos" : "neg"}">${ch >= 0 ? "+" : ""}${PA.num(ch, 1)}%</b> · en yüksek ${PA.usd(hiA, 4)} · en düşük ${PA.usd(loA, 4)} · hacim ${PA.big(vis.reduce((a2, k) => a2 + k.v, 0))}`;
}
setTimeout(() => PA.onInd?.(() => ltDraw()), 0);
document.addEventListener("click", async e => { const r = e.target.closest("[data-ltr]"); if (!r) return; LC.res = r.dataset.ltr; document.querySelectorAll("[data-ltr]").forEach(x => x.classList.toggle("on", x === r)); await ltCandles(true); ltDraw(); });
/* Lighter: anlık WebSocket (emir defteri, işlemler, piyasa istatistikleri); açılamazsa 2 sn'de bir REST */
const LS = PA.lts = PA.lts || { bids: new Map(), asks: new Map(), trades: [], stats: null, ws: null, last: 0 };
const mapTrade = t => ({ id: t.trade_id || t.trade_id_str, t: (t.timestamp > 1e12 ? t.timestamp : t.timestamp * 1000) || Date.now(), px: +t.price, sz: +t.size, usd: +t.usd_amount || (+t.price * +t.size), side: t.is_maker_ask ? "buy" : "sell" });
function addTrades(list) { const seen = new Set(LS.trades.map(t => t.id)); for (const t of list.map(mapTrade)) if (!seen.has(t.id)) { LS.trades.push(t); LS.last = t.px; } LS.trades.sort((a1, b1) => b1.t - a1.t); LS.trades.length = Math.min(LS.trades.length, 60); }
function setBook(ob, reset) { if (reset) { LS.bids.clear(); LS.asks.clear(); }
  for (const o of ob.bids || []) LS.bids.set(String(+o.price), +(o.size ?? o.remaining_base_amount)); for (const o of ob.asks || []) LS.asks.set(String(+o.price), +(o.size ?? o.remaining_base_amount)); }
let ltRaf = 0; const ltSoon = () => { if (ltRaf) return; ltRaf = setTimeout(() => { ltRaf = 0; renderLt(); }, 200); };
function ltWs() {
  if (LS.sock && LS.sock.readyState <= 1) return;
  try { const ws = LS.sock = new WebSocket("wss://mainnet.zklighter.elliot.ai/stream?readonly=true");
    ws.onopen = () => { LS.ws = "ok"; LS.fails = 0; for (const ch of ["order_book/4098", "trade/4098", "market_stats/4098"]) ws.send(JSON.stringify({ type: "subscribe", channel: ch })); };
    ws.onmessage = m => { let d; try { d = JSON.parse(m.data); } catch { return; } const ty = d.type || "";
      if (ty === "ping") { ws.send(JSON.stringify({ type: "pong" })); return; }
      if (d.order_book) setBook(d.order_book, /subscribed/.test(ty));
      if (d.trades) addTrades(d.trades);
      if (d.market_stats) { LS.stats = { ...(LS.stats || {}), ...d.market_stats }; }
      ltSoon(); };
    ws.onerror = () => { LS.ws = "fail"; };
    ws.onclose = () => { if (LS.sock === ws) { LS.sock = null; if (LS.ws === "ok") LS.ws = "closed"; LS.fails = (LS.fails || 0) + 1; setTimeout(() => { if (PA.curTab?.() === "var" && !document.hidden) ltWs(); }, Math.min(60000, 3000 * 2 ** Math.min(5, LS.fails - 1))); } };   /* artan bekleme: 3, 6, 12 … 60 sn */
  } catch { LS.ws = "fail"; }
}
async function ltRest() { // ilk görüntü ve WebSocket yoksa yedek
  try { const [d, tr, ob] = await Promise.all([PA.getJSON(`${LT}/orderBookDetails?market_id=4098`), PA.getJSON(`${LT}/recentTrades?market_id=4098&limit=40`), LS.ws === "ok" && LS.bids.size ? null : PA.getJSON(`${LT}/orderBookOrders?market_id=4098&limit=40`)]);
    LS.stats = { ...(LS.stats || {}), ...(d.order_book_details?.[0] || {}) }; addTrades(tr.trades || []);
    if (ob) { // emirleri fiyat seviyesinde topla
      LS.bids.clear(); LS.asks.clear(); for (const o of ob.bids || []) LS.bids.set(String(+o.price), (LS.bids.get(String(+o.price)) || 0) + +o.remaining_base_amount);
      for (const o of ob.asks || []) LS.asks.set(String(+o.price), (LS.asks.get(String(+o.price)) || 0) + +o.remaining_base_amount); }
  } catch { $("#vrLtSt") && ($("#vrLtSt").innerHTML = '<span class="pill bad">Lighter\'a erişilemedi</span>'); }
}
function renderLt() {
  const box = $("#vrLt"); if (!box || PA.curTab?.() !== "var") return;
  if (!$("#vrLtCv")) box.innerHTML = `<div class="flex" style="flex-wrap:wrap;gap:6px"><div class="seg seg-sm">${Object.entries(RES).map(([k, v]) => `<button data-ltr="${k}" class="${LC.res === k ? "on" : ""}">${v[1]}</button>`).join("")}</div><span class="sub" id="vrLtInfo"></span></div>
    <div class="mt">${PA.indBar ? PA.indBar("lt") : ""}</div><canvas id="vrLtCv" class="mt" style="width:100%;display:block"></canvas><div id="vrLtBody" class="mt"></div>`;
  const el = $("#vrLtBody"); if (!el) return;
    const x = LS.stats || {}; const px = +x.last_trade_price || LS.last || 0; if (!px) return; const a = air(); const tot = PA.totPts(a) || 0; const share = tot ? (+a.points || 0) / tot : 0;
    const SUP = 1e9; const fdv = px * SUP; ltLive(px); ltDraw();
    const trades = LS.trades;
    const bids = [...LS.bids.entries()].map(([k, v]) => [+k, v]).filter(o => o[1] > 0).sort((a1, b1) => b1[0] - a1[0]).slice(0, 12), asks = [...LS.asks.entries()].map(([k, v]) => [+k, v]).filter(o => o[1] > 0).sort((a1, b1) => a1[0] - b1[0]).slice(0, 12);
    const bd = bids.reduce((s_, o) => s_ + o[0] * o[1], 0), ad = asks.reduce((s_, o) => s_ + o[0] * o[1], 0);
    $("#vrLtSt").innerHTML = LS.ws === "ok" ? '<span class="pill good">● anlık (WebSocket)</span>' : '<span class="pill">● 2 sn\'de bir (REST)</span>';
    el.innerHTML = `<div class="grid g4">
      ${stat("Ön piyasa fiyatı", u(px), `24s ${p(+x.daily_price_change)} · hacim ${b(+x.daily_quote_token_volume)}`)}
      ${stat("İma edilen FDV", b(fdv), "1 milyar arz varsayımıyla", "VAR'ın toplam arzı henüz açıklanmadı; ön piyasa fiyatı genelde 1 milyar arz varsayımıyla işlem görür. Arz farklı çıkarsa FDV aynı oranda değişir.")}
      ${stat("Açık pozisyon", n(+x.open_interest / 1e3, 0) + " Bin VAR", b(+x.open_interest * px))}
      ${stat("Airdrop'un bu fiyattan", u(fdv * 0.32 * share), `${n(+a.points || 0, 0)} puan · ${n(SUP * 0.32 * share, 0)} VAR`, null, "pos")}
    </div>
    <div class="grid mt"><div><h3>Emir defteri</h3><table class="compact"><tr><th>Satış</th><th class="r">VAR</th></tr>${asks.slice(0, 6).reverse().map(o => `<tr><td class="neg mono">${PA.usd(o[0], 4)}</td><td class="r">${n(o[1], 0)}</td></tr>`).join("")}<tr><th>Alış</th><th></th></tr>${bids.slice(0, 6).map(o => `<tr><td class="pos mono">${PA.usd(o[0], 4)}</td><td class="r">${n(o[1], 0)}</td></tr>`).join("")}</table>
      <p class="sub">İlk 12 seviyede alış ${b(bd)} · satış ${b(ad)}</p></div><div><h3>Son işlemler</h3><div class="scroll" style="max-height:300px;overflow-y:auto"><table class="compact"><tr><th>Saat</th><th>Yön</th><th class="r">Fiyat</th><th class="r">Tutar</th></tr>${trades.slice(0, 25).map(t => `<tr class="${t.usd >= 10000 ? "hl" : ""}"><td class="sub mono">${t.t ? new Date(t.t).toLocaleTimeString("tr-TR") : ""}</td><td><span class="pill ${t.side === "buy" ? "good" : "bad"}">${t.side === "buy" ? "Alış" : "Satış"}</span></td><td class="r">${PA.usd(t.px, 4)}</td><td class="r">${t.usd < 1000 ? PA.usd(t.usd, 2) : b(t.usd)}</td></tr>`).join("")}</table></div></div>
      </div>
    <p class="sub">Grafik: Lighter mumları (seçtiğin çözünürlükte, dakikada bir yenilenir), son mum her yeni işlemde anlık güncellenir; altta hacim çubukları. Lighter'da TGE öncesi işlem gören VAR perp'i (ön piyasa). Fiyat piyasanın TGE beklentisini gösterir ama likidite düşüktür; büyük emirler fiyatı kolayca oynatabilir. TGE'de bu kontrat gerçek VAR fiyatına bağlanır.</p>`;
}
async function lighter() {
  const box = $("#vrLt"); if (!box || PA.curTab?.() !== "var") { clearInterval(ltTimer); ltTimer = 0; if (LS.sock) { const w = LS.sock; LS.sock = null; try { w.close(); } catch { } } return; }
  await ltCandles(); ltWs(); if (LS.ws !== "ok" || !LS.stats) await ltRest(); else if (Date.now() - (LS.restAt || 0) > 30e3) { LS.restAt = Date.now(); ltRest(); }
  renderLt();
}
PA.views.var = () => { render(); lighter(); if (!ltTimer) ltTimer = setInterval(() => { if (!document.hidden) lighter(); }, 2000); };
})();
