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
/* kaynak: "hl" = yalnızca Hyperliquid (varsayılan), "both" = Hyperliquid + Lighter; yalnızca bu cihazda */
const SRC = () => { try { return localStorage.getItem("pa-var-src") === "both" ? "both" : "hl"; } catch { return "hl"; } };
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
  /* ---- Hyperliquid para:VAR ön piyasa (TGE öncesi VAR perp) ---- */
  h += `<div class="card"><div class="flex"><h2 style="margin:0">VAR canlı · ${SRC() === "both" ? "Hyperliquid + Lighter" : "Hyperliquid"}</h2><span id="vrLtSt" class="sub"></span></div>
    <div class="seg seg-sm mt"><button data-varsrc="hl" class="${SRC() === "hl" ? "on" : ""}">Yalnızca Hyperliquid</button><button data-varsrc="both" class="${SRC() === "both" ? "on" : ""}">Hyperliquid + Lighter</button></div><div id="vrLt" class="mt"><div class="sub">Yükleniyor…</div></div></div>`;
  h += `<div class="card mt" id="econ-var"></div>`;   /* gelir, hazine, F/K (perpecon.js); yeniden çizimde içerik korunur */
  /* ---- durum ve TGE ---- */
  h += `<div class="card mt"><div class="flex"><h2 style="margin:0">${listed ? "VAR tokeni işlemde" : "TGE bekleniyor"}</h2><span class="pill ${listed ? "good" : "warn"}">${listed ? "TGE yapıldı" : days != null ? `≈ ${days} gün (tahmini ${PA.fmtDate(a.tgeDate)})` : "Q4 2026"}</span></div>
    ${listed ? `<div id="vrPx" class="mt"></div>` : `<p class="sub mt">${esc(a.status || "TGE Q4 2026 hedefinde, kesin tarih açıklanmadı.")} VAR CoinGecko'da ön listelemede (${n(T.watch, 0)} kişi izliyor). Fiyat oluştuğu gün bu sekme kendiliğinden canlı piyasa moduna geçer.</p>`}</div>`;
  h += `<div class="card mt" id="vrOmniCard"><div class="sub">Variational Omni verisi yükleniyor…</div></div>`;
  h += `<div class="card mt" id="vrApiCard"><div class="sub">Variational API durumu kontrol ediliyor…</div></div>`;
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
  if (I) h += `<div class="card mt"><h2>Dönem özeti · gelir, hazine ve geri alım</h2><div class="grid g4">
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
  const econPrev = $("#econ-var")?.innerHTML || ""; el.innerHTML = h; if (econPrev) $("#econ-var").innerHTML = econPrev;
  const oh = O.oiHist || []; if (oh.length > 5) PA.lineChart($("#vrOi"), [{ data: oh, color: "var(--c2)", w: 1.6 }], { fmt: v => PA.big(v), label: "Omni açık pozisyon", h: 180 });
  if (listed) {
    if ((T.history || []).length > 1) PA.lineChart($("#vrChart"), [{ data: T.history, color: "var(--c1)", w: 1.6 }], { fmt: v => PA.usd(v), label: "VAR fiyatı", h: 200 });
    if ((T.hlPerp || T.hlSpot) && !mk) mk = PA.liveMarket({ key: "vr", tab: "var", perp: T.hlPerp ? "VAR" : null, spot: T.hlSpot, bybit: SRC() === "both" ? "VARUSDT" : null, okx: SRC() === "both" ? "VAR-USDT" : null, whale: 5e4, block: 5e5, min: 10000, ids: { status: "#vrSt", tape: "#vrTape", agg: "#vrAgg", book: "#vrBook" } });
    if (mk) { mk.start(); mk.renderTape(); mk.renderBook(); }
    const px = mk?.price() || T.price;
    $("#vrPx").innerHTML = `<div class="grid g3">${stat("VAR fiyatı (canlı)", u(px), mk?.S.src || "CoinGecko")}${stat("Hyperliquid perp", T.hlPerp ? `fonlama %${n(T.hlPerp.funding, 1)}` : "listelenmedi", T.hlPerp ? `OI ${b(T.hlPerp.oi)}` : "")}${stat("Airdrop değerin", u((T.total || T.max) ? px * (T.total || T.max) * 0.32 * share : T.fdv * 0.32 * share), `≈ ${n((T.total || T.max || 0) * 0.32 * share, 0)} VAR · canlı fiyatla`)}</div>`;
  }
}
/* VAR canlı verisi: Hyperliquid "para" piyasası (para:VAR, TGE öncesi perp). WebSocket: emir defteri, işlemler, piyasa durumu (fiyat, fonlama, OI, hacim);
   açılamazsa 2 sn'de bir REST. FDV için 1 milyar arz varsayılır (resmi arz açıklanmadı). */
const HLI = "https://api.hyperliquid.xyz/info"; let VC = "para:VAR", LM = 4098; let ltTimer = 0;
const hlPost = body => PA.getJSON(HLI, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
/* TGE'de piyasa değişebilir: açılışta ve 10 dk'da bir doğru piyasayı bul.
   Hyperliquid: ana listede "VAR" perp → yan borsalarda "<dex>:VAR" → spot VAR (@çift); kapanmış (isDelisted) atlanır. Lighter: VARIATIONAL/VAR aktif piyasa. */
const MK = PA.varMk = PA.varMk || { at: 0, hl: "para:VAR", hlName: "para:VAR (ön piyasa)", lt: 4098, ltName: "VARIATIONAL" };
async function discover() {
  if (Date.now() - MK.at < 10 * 60e3) return; MK.at = Date.now(); let hl = null, name = "";
  try { const m = await hlPost({ type: "meta" }); const u = (m?.universe || []).find(x => x.name === "VAR" && !x.isDelisted); if (u) { hl = "VAR"; name = "VAR perp (ana liste)"; } } catch { }
  if (!hl) try { const dx = (await hlPost({ type: "perpDexs" }) || []).filter(Boolean).map(d => d.name);
    for (const d of ["para", ...dx.filter(x => x !== "para")]) { const m = await hlPost({ type: "meta", dex: d }).catch(() => null); const u = (m?.universe || []).find(x => x.name === d + ":VAR" && !x.isDelisted); if (u) { hl = u.name; name = `${u.name} (${d === "para" ? "ön piyasa" : d + " borsası"})`; break; } } } catch { }
  if (!hl) try { const sm = await hlPost({ type: "spotMeta" }); const tk = (sm?.tokens || []).find(t => t.name === "VAR"); const pr = tk && (sm.universe || []).find(x => x.tokens?.[0] === tk.index); if (pr) { hl = pr.name; name = "VAR spot"; } } catch { }
  try { const ob = await PA.getJSON("https://mainnet.zklighter.elliot.ai/api/v1/orderBooks"); const L2 = (ob?.order_books || ob || []).filter(o => /^(VARIATIONAL|VAR)$/i.test(o.symbol || "") && o.status === "active").sort((a, b) => (a.market_type === "perp" ? 0 : 1) - (b.market_type === "perp" ? 0 : 1))[0];
    if (L2 && L2.market_id !== MK.lt) { MK.lt = L2.market_id; MK.ltName = L2.symbol; LM = MK.lt; if (PA.ltl?.sock) { try { PA.ltl.sock.close(); } catch { } } } } catch { }
  if (hl && hl !== MK.hl) { MK.hl = hl; MK.hlName = name; VC = hl; LS.bids = []; LS.asks = []; LS.trades = LS.trades.filter(t => t.ex !== "HL"); LS.ctx = null; LC.c = []; LC.at = 0; if (LS.sock) { try { LS.sock.close(); } catch { } } PA.toast?.("VAR canlı verisi yeni piyasaya geçti: Hyperliquid " + name); }
  else if (hl) { MK.hlName = name; } VC = MK.hl; LM = MK.lt;
}
/* mum grafiği: candleSnapshot (1 dk…1 gün), son mum her işlemde anlık güncellenir */
const LC = PA.ltc = PA.ltc || { res: "15m", c: [], at: 0 };
const RES = { "1m": [60e3, "1 dk", 2], "5m": [300e3, "5 dk", 2], "15m": [900e3, "15 dk", 5], "1h": [3600e3, "1 saat", 20], "4h": [14400e3, "4 saat", 80], "1d": [864e5, "1 gün", 400] };
async function ltCandles(force) {
  if (!force && Date.now() - LC.at < 60e3 && LC.c.length) return; const [, , days] = RES[LC.res]; const now = Date.now();
  try { const d = await hlPost({ type: "candleSnapshot", req: { coin: VC, interval: LC.res, startTime: Math.floor(now - days * 864e5), endTime: now } });
    LC.c = (d || []).map(x => ({ t: +x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v * +x.c })).slice(-240); LC.at = Date.now(); LC.err = null; } catch (e) { LC.err = e.message; }
}
function ltLive(px) { // son mumu canlı fiyatla güncelle / yeni mum aç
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
document.addEventListener("click", e => { const v = e.target.closest("[data-varsrc]"); if (!v) return; try { localStorage.setItem("pa-var-src", v.dataset.varsrc); } catch { } if (mk) { try { mk.stop?.(); } catch { } mk = null; } render(); lighter(); });
document.addEventListener("click", async e => { const r = e.target.closest("[data-ltr]"); if (!r) return; LC.res = r.dataset.ltr; document.querySelectorAll("[data-ltr]").forEach(x => x.classList.toggle("on", x === r)); await ltCandles(true); ltDraw(); });
const LS = PA.lts = PA.lts || { bids: [], asks: [], trades: [], ctx: null, ws: null, last: 0, at: 0 };
function addTrades(list) { const seen = new Set(LS.trades.map(t => t.id));
  for (const t of list || []) { const id = t.tid ?? t.hash + t.time; if (seen.has(id)) continue; seen.add(id); const px = +t.px, sz = +t.sz; LS.trades.push({ id: "h" + id, ex: "HL", t: +t.time, px, sz, usd: px * sz, side: t.side === "B" ? "buy" : "sell" }); if (+t.time >= (LS.lastT || 0)) { LS.last = px; LS.lastT = +t.time; } }
  LS.trades.sort((a1, b1) => b1.t - a1.t); LS.trades.length = Math.min(LS.trades.length, 300); LS.at = Date.now(); }
function setBook(lv) { if (!lv) return; LS.bids = (lv[0] || []).map(o => [+o.px, +o.sz]); LS.asks = (lv[1] || []).map(o => [+o.px, +o.sz]); LS.at = Date.now(); }
let ltRaf = 0; const ltSoon = () => { if (ltRaf) return; ltRaf = setTimeout(() => { ltRaf = 0; renderLt(); }, 300); };
function ltWs() {
  if (LS.sock && LS.sock.readyState <= 1) return;
  try { const ws = LS.sock = new WebSocket("wss://api.hyperliquid.xyz/ws");
    ws.onopen = () => { LS.ws = "ok"; LS.fails = 0; for (const type of ["l2Book", "trades", "activeAssetCtx"]) ws.send(JSON.stringify({ method: "subscribe", subscription: { type, coin: VC } }));
      clearInterval(ws._p); ws._p = setInterval(() => { try { ws.send('{"method":"ping"}'); } catch { } }, 30e3); };
    ws.onmessage = m => { let d; try { d = JSON.parse(m.data); } catch { return; }
      if (d.channel === "l2Book") setBook(d.data?.levels);
      else if (d.channel === "trades") addTrades(d.data);
      else if (d.channel === "activeAssetCtx") { LS.ctx = d.data?.ctx || LS.ctx; LS.at = Date.now(); }
      else return; ltSoon(); };
    ws.onerror = () => { LS.ws = "fail"; };
    ws.onclose = () => { clearInterval(ws._p); if (LS.sock === ws) { LS.sock = null; if (LS.ws === "ok") LS.ws = "closed"; LS.fails = (LS.fails || 0) + 1; setTimeout(() => { if (PA.curTab?.() === "var" && !document.hidden) ltWs(); }, Math.min(60000, 3000 * 2 ** Math.min(5, LS.fails - 1))); } };   /* artan bekleme: 3, 6, 12 … 60 sn */
  } catch { LS.ws = "fail"; }
}
async function ltRest() { // ilk görüntü ve WebSocket yoksa yedek
  try { const [mc, ob] = await Promise.all([hlPost(VC.includes(":") ? { type: "metaAndAssetCtxs", dex: VC.split(":")[0] } : { type: VC.startsWith("@") ? "spotMetaAndAssetCtxs" : "metaAndAssetCtxs" }), LS.ws === "ok" && LS.bids.length ? null : hlPost({ type: "l2Book", coin: VC })]);
    const k = (mc?.[0]?.universe || []).findIndex(x => x.name === VC); if (k >= 0) LS.ctx = mc[1][k];
    if (ob) setBook(ob.levels); LS.at = Date.now();
  } catch { $("#vrLtSt") && ($("#vrLtSt").innerHTML = '<span class="pill bad">Hyperliquid\'e erişilemedi</span>'); }
}
/* ikinci taraf: Lighter VAR (market 4098) — işlemler ve piyasa durumu WebSocket'ten, aynı akışa "LT" rozetiyle */
const LTA = "https://mainnet.zklighter.elliot.ai/api/v1"; const LL = PA.ltl = PA.ltl || { stats: null, ws: null, last: 0, at: 0 };
function ltAdd(list) { const seen = new Set(LS.trades.map(t => t.id));
  for (const t of list || []) { const id = "l" + (t.trade_id ?? t.trade_id_str ?? t.tx_hash); if (seen.has(id)) continue; seen.add(id); const px = +t.price, sz = +t.size, tt = (t.timestamp > 1e12 ? t.timestamp : t.timestamp * 1000) || Date.now();
    LS.trades.push({ id, ex: "LT", t: tt, px, sz, usd: +t.usd_amount || px * sz, side: t.is_maker_ask ? "buy" : "sell" }); if (tt >= (LL.lastT || 0)) { LL.last = px; LL.lastT = tt; } }
  LS.trades.sort((a1, b1) => b1.t - a1.t); LS.trades.length = Math.min(LS.trades.length, 300); LL.at = Date.now(); }
function ltlWs() {
  if (LL.sock && LL.sock.readyState <= 1) return;
  try { const ws = LL.sock = new WebSocket("wss://mainnet.zklighter.elliot.ai/stream?readonly=true");
    ws.onopen = () => { LL.ws = "ok"; LL.fails = 0; for (const ch of ["trade/" + LM, "market_stats/" + LM]) ws.send(JSON.stringify({ type: "subscribe", channel: ch })); };
    ws.onmessage = m => { let d; try { d = JSON.parse(m.data); } catch { return; } if (d.type === "ping") { ws.send('{"type":"pong"}'); return; }
      if (d.trades) ltAdd(d.trades); if (d.market_stats) { LL.stats = { ...(LL.stats || {}), ...d.market_stats }; LL.at = Date.now(); } ltSoon(); };
    ws.onerror = () => { LL.ws = "fail"; };
    ws.onclose = () => { if (LL.sock === ws) { LL.sock = null; LL.fails = (LL.fails || 0) + 1; setTimeout(() => { if (PA.curTab?.() === "var" && !document.hidden) ltlWs(); }, Math.min(60000, 3000 * 2 ** Math.min(5, LL.fails - 1))); } };
  } catch { LL.ws = "fail"; }
}
async function ltlRest() { try { const [d, tr] = await Promise.all([PA.getJSON(`${LTA}/orderBookDetails?market_id=${LM}`), PA.getJSON(`${LTA}/recentTrades?market_id=${LM}&limit=40`)]); LL.stats = { ...(LL.stats || {}), ...(d.order_book_details?.[0] || {}) }; ltAdd(tr.trades || []); LL.at = Date.now(); } catch { } }
/* Canlı akış tarzı birleşik işlem akışı: rozet (HL/LT), fiyat, tutar, yaş; yeşil alış, kırmızı satış, büyüdükçe koyu ve kalın */
const VEX = { HL: ["HL", "#97fce4", "Hyperliquid para:VAR"], LT: ["LT", "#4f46e5", "Lighter"] };
function tapeHtml() { const now = Date.now(), MIN = 10, BIG = 5000;
  const TR = SRC() === "both" ? LS.trades : LS.trades.filter(t => t.ex === "HL");
  const rows = TR.slice(0, 60).map(r => { const k = Math.min(1, Math.log10(Math.max(r.usd, MIN) / MIN) / Math.log10(BIG / MIN * 2));
    const bg = r.side === "buy" ? `rgba(34,197,94,${0.18 + k * 0.7})` : `rgba(239,68,68,${0.18 + k * 0.7})`; const [ab, col, nm] = VEX[r.ex] || ["?", "#999", ""]; const ag = Math.round((now - r.t) / 1000);
    return `<div style="display:grid;grid-template-columns:30px 1fr 1fr 40px;align-items:center;padding:3px 8px;background:${bg};color:#fff;font:${r.usd >= BIG ? "700 14px" : "500 12.5px"} ui-monospace,monospace;border-bottom:1px solid rgba(0,0,0,.15)">
      <span title="${nm}" style="display:inline-block;min-width:22px;text-align:center;border-radius:4px;font-size:9.5px;font-weight:700;padding:1px 2px;background:${col};color:${r.ex === "HL" ? "#000" : "#fff"}">${ab}</span>
      <span>${PA.num(r.px, 4)}</span><span>${r.usd < 1000 ? PA.usd(r.usd, 0) : PA.big(r.usd)}</span><span style="opacity:.7;text-align:right;font-size:10px">${ag < 60 ? ag + "s" : ag < 3600 ? Math.round(ag / 60) + "dk" : Math.round(ag / 3600) + "sa"}</span></div>`; }).join("");
  const win = ms => { const w = TR.filter(t => now - t.t < ms); const bb = w.filter(t => t.side === "buy").reduce((x, t) => x + t.usd, 0), ss = w.filter(t => t.side === "sell").reduce((x, t) => x + t.usd, 0); return [bb, ss]; };
  const st = [[5 * 60e3, "5 dk"], [3600e3, "1 saat"], [864e5, "24 saat"]].map(([ms, l]) => { const [bb, ss] = win(ms); return `<span>${l}: <b class="pos">${PA.big(bb)}</b> / <b class="neg">${PA.big(ss)}</b> · delta <b class="${PA.cls(bb - ss)}">${PA.big(bb - ss)}</b></span>`; }).join("");
  return `<div class="flex sub" style="flex-wrap:wrap;gap:10px">${st}<span>(yakalanan işlemler)</span></div>
    <div class="mt" style="height:300px;overflow-y:auto;border-radius:8px;background:#1a1a4a">${rows || '<div class="sub" style="padding:10px">İşlem bekleniyor…</div>'}</div>`; }
/* ---- Variational Omni resmi API'si (anahtarsız, salt okunur): /metadata/v2/stats (yoksa v1); tarayıcı engellerse aracılar, o da olmazsa saatlik sunucu verisi (data/var.json → api) ---- */
const VAPI = "https://omni-client-api.prod.ap-northeast-1.variational.io";
const OM = PA.vom = PA.vom || { d: null, at: 0, src: "", busy: false, q: "", sort: "v" };
const nm = x => { const v = parseFloat(x); return isFinite(v) ? v : null; };
function omniNorm(d) { if (!d || typeof d !== "object") return null; let oi = d.open_interest; if (oi && typeof oi === "object") oi = (nm(oi.long_open_interest) || 0) + (nm(oi.short_open_interest) || 0);
  const rows = (d.listings || d.markets || []).map(x => { const o = x.open_interest || {}, f = x.funding || {}, last = f.last || {}, q = x.quotes || {}, q1 = q.size_1k || q["1k"] || {}; const mp = nm(x.mark_price ?? x.price); const bid = nm(q1.bid), ask = nm(q1.ask);
    return { t: x.ticker || x.symbol, n: x.name, px: mp, v: nm(x.volume_24h), ol: nm(o.long_open_interest), os: nm(o.short_open_interest), f: nm(last.annualized_rate) ?? nm(x.funding_rate), sp: bid && ask && mp ? (ask - bid) / mp * 1e4 : null, k: x.market_type || x.type }; });
  const lr = d.loss_refund || {}; return { vol24: nm(d.total_volume_24h ?? d.volume_24h), cum: nm(d.cumulative_volume ?? d.total_volume), tvl: nm(d.tvl), oi: nm(oi), n: d.num_markets || rows.length, refundPool: nm(lr.pool_size), refund24: nm(lr.refunded_24h), top: rows.sort((a1, b1) => (b1.v || 0) - (a1.v || 0)) }; }
async function omniFetch() { if (OM.busy || Date.now() - OM.at < 30e3) return; OM.busy = true;
  const tries = [[VAPI + "/metadata/v2/stats", "API v2 (doğrudan)"], [VAPI + "/metadata/stats", "API v1 (doğrudan)"],
    ["https://api.allorigins.win/raw?url=" + encodeURIComponent(VAPI + "/metadata/v2/stats"), "API v2 (aracı)"], ["https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(VAPI + "/metadata/v2/stats"), "API v2 (aracı 2)"]];
  try { for (const [u, l] of OM.via != null ? [tries[OM.via], ...tries.filter((_, i) => i !== OM.via)] : tries) { try { const r = omniNorm(await PA.getJSON(u, { cache: "no-store" })); if (r && (r.top.length || r.vol24)) { OM.d = r; OM.at = Date.now(); OM.src = l; OM.via = tries.findIndex(t => t[0] === u); return; } } catch { } }
    const sv = M.var?.api; if (sv) { OM.d = sv; OM.at = Date.parse(sv.at) || 0; OM.src = "saatlik sunucu verisi"; } else OM.src = "erişilemedi"; } finally { OM.busy = false; omniDraw(); } }
PA.vomFetch = omniFetch;
function omniDraw() { const el = $("#vrOmniCard"); if (!el) return; const d = OM.d; const age = OM.at ? Math.round((Date.now() - OM.at) / 1000) : null;
  if (!d) { el.innerHTML = `<h2>Variational Omni · resmi API</h2><p class="sub">${OM.src === "erişilemedi" ? "Variational API'sine bu cihazdan erişilemedi; saatlik sunucu verisi de henüz yok." : "Yükleniyor…"}</p>`; return; }
  if (el.contains(document.activeElement) && document.activeElement.id === "vrOmQ") return;
  const q = OM.q.trim().toUpperCase(); const list = d.top.filter(r => !q || String(r.t || "").toUpperCase().includes(q) || String(r.n || "").toUpperCase().includes(q));
  const srt = { v: (a1, b1) => (b1.v || 0) - (a1.v || 0), oi: (a1, b1) => ((b1.ol || 0) + (b1.os || 0)) - ((a1.ol || 0) + (a1.os || 0)), f: (a1, b1) => Math.abs(b1.f || 0) - Math.abs(a1.f || 0) }[OM.sort];
  const L = list.slice().sort(srt).slice(0, 40); const tot = d.top.reduce((a1, r) => a1 + (r.v || 0), 0);
  el.innerHTML = `<div class="flex"><h2 style="margin:0"><span class="livedot${age == null || age > 600 ? " off" : age > 90 ? " warn" : ""}"></span>Variational Omni · resmi API</h2><span class="sub">${esc(OM.src)} · ${age != null ? (age < 60 ? age + " sn" : Math.round(age / 60) + " dk") + " önce" : ""}</span></div>
    <div class="grid g4 mt">${stat("24 saat hacim", b(d.vol24), `${n(d.n, 0)} piyasa`)}${stat("Toplam hacim", b(d.cum), "Omni'nin başından beri")}${stat("TVL", b(d.tvl), "kasadaki teminat")}${stat("Açık pozisyon", b(d.oi), "long + short, USDC")}
      ${d.refundPool != null ? stat("Zarar iadesi havuzu", b(d.refundPool), d.refund24 != null ? `son 24 sa iade ${b(d.refund24)}` : "") : ""}</div>
    <div class="flex mt" style="flex-wrap:wrap;gap:6px"><input id="vrOmQ" placeholder="Piyasa ara (BTC, ETH…)" value="${esc(OM.q)}" style="max-width:220px"><div class="seg seg-sm">${[["v", "Hacim"], ["oi", "Açık poz."], ["f", "Fonlama"]].map(([k, l]) => `<button data-vromsort="${k}" class="${OM.sort === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
    <div class="scroll mt" style="max-height:480px;overflow:auto"><table class="compact" style="min-width:600px"><tr><th>Piyasa</th><th class="r">Fiyat</th><th class="r">24s hacim</th><th class="r">Pay</th><th class="r">Long / short OI</th><th class="r">Fonlama (yıllık)</th><th class="r">Makas 1 Bin $</th></tr>
      ${L.map(r => `<tr><td><span class="coin">${PA.coinIcon({ sym: String(r.t || "").replace(/-PERP$/i, ""), kind: "crypto" }, 18)}<b>${esc(r.t || "?")}</b></span> <span class="sub">${esc(r.n || "")}${r.k ? " · " + esc(r.k) : ""}</span></td><td class="r">${r.px != null ? PA.usd(r.px, r.px < 1 ? 5 : r.px < 100 ? 3 : 2) : "—"}</td><td class="r">${b(r.v)}</td><td class="r sub">${tot && r.v ? "%" + n(r.v / tot * 100, 1) : ""}</td>
        <td class="r">${r.ol != null ? b(r.ol) + " / " + b(r.os) : "—"}${r.ol && r.os ? ` <span class="sub">(%${n(r.ol / (r.ol + r.os) * 100, 0)} long)</span>` : ""}</td><td class="r ${PA.cls(r.f)}">${r.f != null ? "%" + n(r.f * 100, 1) : "—"}</td><td class="r">${r.sp != null ? n(r.sp, 1) + " bps" : "—"}</td></tr>`).join("") || '<tr><td colspan="7" class="sub">Eşleşen piyasa yok</td></tr>'}</table></div>
    <p class="sub">Kaynak: Variational'ın anahtarsız, salt okunur API'si (Omni'nin kendi verisi). Sekme açıkken 30 sn'de bir yenilenir; telefonun erişemezse saatlik sunucu verisi gösterilir. Fonlama yıllık oran; long/short OI yalnızca kullanıcı pozisyonları (USDC). Makas: 1 Bin $'lık alış-satış teklifleri arası fark.</p>`; }
document.addEventListener("input", e => { if (e.target.id === "vrOmQ") { OM.q = e.target.value; clearTimeout(OM.qt); OM.qt = setTimeout(() => { const pos = e.target.selectionStart; e.target.blur(); omniDraw(); const i2 = $("#vrOmQ"); if (i2) { i2.focus(); try { i2.setSelectionRange(pos, pos); } catch { } } }, 400); } });
document.addEventListener("click", e => { const s2 = e.target.closest("[data-vromsort]"); if (s2) { OM.sort = s2.dataset.vromsort; omniDraw(); } });
/* ---- Variational yeni API (Omni API, /v1): her istek Ed25519 ile imzalanır (x-variational-key, x-request-timestamp-ms, x-variational-signature).
   İmza dizesi: "variational-omni-api/v1\n<ortam>\n<açık anahtar>\n<ms>\n<METOT>\n<yol+sorgu>\n<gövdenin SHA-256'sı>". Gizli anahtar YALNIZCA bu cihazda
   (localStorage "pa-var-api"), yalnızca api.omni[.testnet].variational.io'ya imza gönderilir; depoya, yedeğe, sunucuya gitmez. Durum 10 dk'da bir izlenir. ---- */
const VK = "pa-var-api"; const VH = { mainnet: "https://api.omni.variational.io", testnet: "https://api.omni.testnet.variational.io" };
const VA = PA.vapi = PA.vapi || { st: {}, stAt: 0, d: null, at: 0, err: null, busy: false, off: 0 };
const vKey = () => { try { const k = JSON.parse(localStorage.getItem(VK) || "null"); return k && /^0x[0-9a-f]{64}$/.test(k.pub) && /^[0-9a-f]{64}$/.test(k.seed) ? k : null; } catch { return null; } };
const hexB = h => Uint8Array.from(h.match(/../g).map(x => parseInt(x, 16))); const bHex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
async function vSign(k, method, pq, body) { const ts = Date.now() + (VA.off || 0); const sha = bHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body || "")));
  const msg = ["variational-omni-api/v1", k.env, k.pub, String(ts), method.toUpperCase(), pq, sha].join("\n");
  const pk = await crypto.subtle.importKey("pkcs8", hexB("302e020100300506032b657004220420" + k.seed), { name: "Ed25519" }, false, ["sign"]);   /* 32 baytlık tohum → PKCS#8 */
  const sig = await crypto.subtle.sign({ name: "Ed25519" }, pk, new TextEncoder().encode(msg)); return { ts, sig: "0x" + bHex(sig) }; }
async function vGet(k, pq) { const { ts, sig } = await vSign(k, "GET", pq, "");
  const r = await fetch(VH[k.env] + pq, { cache: "no-store", headers: { "x-variational-key": k.pub, "x-request-timestamp-ms": String(ts), "x-variational-signature": sig } });
  const j = await r.json().catch(() => ({})); if (!r.ok) { if (j.server_time_ms) VA.off = j.server_time_ms - Date.now(); throw new Error(`${r.status} ${j.error_code || ""} ${j.error_message || ""}`.trim()); } return j; }
async function vStatus() { if (Date.now() - VA.stAt < 10 * 60e3) return; VA.stAt = Date.now();
  for (const env of ["mainnet", "testnet"]) { try { const r = await fetch(VH[env] + "/v1/tickers", { cache: "no-store" }); const j = await r.json().catch(() => ({}));
      VA.st[env] = j.error_code === "ip_not_allowed" ? "beta: yalnızca izin listesi" : j.error_code === "missing_credentials" || r.ok ? "açık (anahtarla)" : `${r.status} ${j.error_code || ""}`; }
    catch { VA.st[env] = "tarayıcıdan erişilemedi (CORS/ağ)"; } }
  if (VA.st.mainnet === "açık (anahtarla)" && !VA.notified) { VA.notified = true; PA.notify?.("var-api-open", "Variational API ana ağda açıldı", "Variational sekmesinde anahtarını girersen hesabın ve pozisyonların canlı gelir.", 72); } }
async function vPoll() { const k = vKey(); if (!k || VA.busy || Date.now() - VA.at < 15e3) return; VA.busy = true;
  try { const [acc, pos, fills, tk] = await Promise.all([vGet(k, "/v1/account"), vGet(k, "/v1/positions"), vGet(k, "/v1/fills?limit=20").catch(() => null), vGet(k, "/v1/tickers").catch(() => null)]);
    VA.d = { acc, pos, fills, tk }; VA.at = Date.now(); VA.err = null; } catch (e) { VA.err = String(e.message || e); } finally { VA.busy = false; apiDraw(); } }
const arr = x => Array.isArray(x) ? x : x?.data || x?.positions || x?.fills || x?.tickers || x?.items || [];
function apiDraw() { const el = $("#vrApiCard"); if (!el || el.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return; const k = vKey(); const d = VA.d; const age = VA.at ? Math.round((Date.now() - VA.at) / 1000) : null;
  const a = d?.acc || {}; const P = arr(d?.pos); const Fl = arr(d?.fills); const f = (v, dg = 2) => v == null || v === "" ? "—" : PA.usd(+v, dg);
  el.innerHTML = `<div class="flex"><h2 style="margin:0">${k && d ? `<span class="livedot${age > 60 ? " warn" : ""}"></span>` : ""}Variational API · hesabım</h2><span class="sub">ana ağ: <b>${esc(VA.st.mainnet || "…")}</b> · testnet: ${esc(VA.st.testnet || "…")}</span></div>
    ${k ? `${VA.err ? `<p class="neg mt">Hata: ${esc(VA.err)}${/ip_not_allowed/.test(VA.err) ? " — ana ağ API'si henüz herkese açık değil; açılınca kendiliğinden bağlanır." : /Ed25519|NotSupported|algorithm/i.test(VA.err) ? " — bu tarayıcı Ed25519 imzasını desteklemiyor (Chrome/Safari'yi güncelle)." : /Failed to fetch|NetworkError/i.test(VA.err) ? " — tarayıcı erişimine (CORS) izin verilmiyor olabilir." : ""}</p>` : ""}
      ${d ? `<div class="grid g4 mt">${stat("Hesap değeri", f(a.equity ?? a.total_equity ?? a.account_value), `${k.env}`)}${stat("Gerçekleşmemiş K/Z", f(a.unrealized_pnl ?? a.upnl), "", null, PA.cls(+(a.unrealized_pnl ?? a.upnl)))}${stat("Kullanılan teminat", f(a.margin_used ?? a.initial_margin ?? a.used_margin), a.margin_usage != null ? "%" + n(+a.margin_usage * 100, 1) : "")}${stat("Açık pozisyon", String(P.length), `${f(P.reduce((s3, p) => s3 + Math.abs(+(p.notional ?? p.value ?? 0)), 0), 0)} büyüklük`)}</div>
        ${P.length ? `<div class="scroll mt"><table class="compact" style="min-width:560px"><tr><th>Piyasa</th><th>Yön</th><th class="r">Büyüklük</th><th class="r">Giriş</th><th class="r">K/Z</th><th class="r">Likidasyon</th><th class="r">Kaldıraç</th></tr>${P.map(p => { const sz = +(p.size ?? p.qty ?? 0); return `<tr><td><b>${esc(p.symbol || p.instrument || "")}</b></td><td class="${sz >= 0 && p.side !== "sell" && p.side !== "short" ? "pos" : "neg"}">${esc(p.side || (sz >= 0 ? "long" : "short"))}</td><td class="r">${n(Math.abs(sz), 4)}</td><td class="r">${f(p.entry_price ?? p.avg_entry_price, 4)}</td><td class="r ${PA.cls(+(p.unrealized_pnl ?? p.upnl))}">${f(p.unrealized_pnl ?? p.upnl)}</td><td class="r">${f(p.liquidation_price ?? p.estimated_liquidation_price, 4)}</td><td class="r">${p.leverage != null ? n(+p.leverage, 1) + "x" : "—"}</td></tr>`; }).join("")}</table></div>` : '<p class="sub mt">Açık pozisyon yok.</p>'}
        ${Fl.length ? `<h3 class="mt">Son işlemlerin</h3><div class="scroll"><table class="compact"><tr><th>Zaman (UTC+3)</th><th>Piyasa</th><th>Yön</th><th class="r">Fiyat</th><th class="r">Büyüklük</th></tr>${Fl.slice(0, 20).map(x => `<tr><td class="sub">${esc(String(x.created_at || x.time || x.timestamp || "").replace("T", " ").slice(0, 19))}</td><td>${esc(x.symbol || "")}</td><td class="${x.side === "buy" ? "pos" : "neg"}">${esc(x.side || "")}</td><td class="r">${f(x.price, 4)}</td><td class="r">${n(+(x.size ?? x.qty ?? 0), 4)}</td></tr>`).join("")}</table></div>` : ""}
        <p class="sub">${age != null ? `${age} sn önce · ` : ""}15 sn'de bir, imzalı istekle. ${arr(d.tk).length ? arr(d.tk).length + " piyasanın fiyatı alındı." : ""}</p>` : !VA.err ? '<p class="sub mt">Bağlanıyor…</p>' : ""}
      <div class="row mt" style="gap:6px"><span class="sub">Anahtar: ${esc(k.pub.slice(0, 10))}…${esc(k.pub.slice(-6))} · ${esc(k.env)}</span><button class="btn sm" id="vrKeyDel">Anahtarı bu cihazdan sil</button></div>`
    : `<p class="sub mt">Variational'ın yeni API'si her isteği senin anahtarınla imzalatıyor. Omni uygulamasında (Ayarlar → API) <b>yalnızca "read" yetkili</b> bir anahtar oluştur; açık anahtarı (0x + 64 hane) ve gizli anahtarı (64 hane) buraya gir. Gizli anahtar <b>yalnızca bu cihazda</b> saklanır, istekleri telefonun imzalar; hiçbir sunucuya, yedeğe ya da depoya gönderilmez. Ana ağ API'si herkese açılınca kendiliğinden bağlanır, açıldığında bildirim gelir.</p>
      <div class="row mt" style="gap:6px;flex-wrap:wrap"><input id="vrKeyPub" placeholder="Açık anahtar 0x…" autocomplete="off" spellcheck="false" style="flex:2;min-width:200px"><input id="vrKeySeed" type="password" placeholder="Gizli anahtar (64 hane)" autocomplete="off" style="flex:2;min-width:200px">
        <select id="vrKeyEnv" style="width:auto"><option value="mainnet">Ana ağ</option><option value="testnet">Testnet</option></select><button class="btn pri" id="vrKeySave">Kaydet</button></div>`}`; }
document.addEventListener("click", e => {
  if (e.target.closest("#vrKeySave")) { const pub = ($("#vrKeyPub")?.value || "").trim().toLowerCase(); const seed = ($("#vrKeySeed")?.value || "").trim().toLowerCase().replace(/^0x/, ""); const env = $("#vrKeyEnv")?.value || "mainnet";
    if (!/^0x[0-9a-f]{64}$/.test(pub)) return PA.toast?.("Açık anahtar 0x + 64 hane olmalı"); if (!/^[0-9a-f]{64}$/.test(seed)) return PA.toast?.("Gizli anahtar 64 onaltılık hane olmalı (32 bayt)");
    try { localStorage.setItem(VK, JSON.stringify({ pub, seed, env })); } catch { } VA.at = 0; VA.err = null; PA.toast?.("Anahtar bu cihaza kaydedildi"); apiDraw(); vPoll(); return; }
  if (e.target.closest("#vrKeyDel")) { if (!confirm("Variational API anahtarı bu cihazdan silinsin mi?")) return; try { localStorage.removeItem(VK); } catch { } VA.d = null; VA.err = null; apiDraw(); }
});
PA.varLive = () => { const c = LS.ctx; const px = LS.last || +c?.markPx || 0; return px ? { px, ctx: c, at: LS.at } : null; };   /* üstteki fiyat kutusu ve diğer modüller için */
function renderLt() {
  const box = $("#vrLt"); if (!box || PA.curTab?.() !== "var") return;
  if (!$("#vrLtCv")) box.innerHTML = `<div class="flex" style="flex-wrap:wrap;gap:6px"><div class="seg seg-sm">${Object.entries(RES).map(([k, v]) => `<button data-ltr="${k}" class="${LC.res === k ? "on" : ""}">${v[1]}</button>`).join("")}</div><span class="sub" id="vrLtInfo"></span></div>
    <div class="mt">${PA.indBar ? PA.indBar("lt") : ""}</div><canvas id="vrLtCv" class="mt" style="width:100%;display:block"></canvas><div id="vrLtBody" class="mt"></div>`;
  const el = $("#vrLtBody"); if (!el) return;
  const x = LS.ctx || {}; const px = LS.last || +x.markPx || 0; if (!px) return; const a = air(); const tot = PA.totPts(a) || 0; const share = tot ? (+a.points || 0) / tot : 0;
  const SUP = 1e9; const fdv = px * SUP; ltLive(px); ltDraw();
  const chg = +x.prevDayPx ? (px / +x.prevDayPx - 1) * 100 : null; const fund = +x.funding || 0;
  const bids = LS.bids.slice(0, 12), asks = LS.asks.slice(0, 12);
  const bd = bids.reduce((s_, o) => s_ + o[0] * o[1], 0), ad = asks.reduce((s_, o) => s_ + o[0] * o[1], 0);
  const age = LS.at ? Math.round((Date.now() - LS.at) / 1000) : null;
  $("#vrLtSt").innerHTML = `<span class="livedot${age == null || age > 120 ? " off" : age > 30 ? " warn" : ""}"></span>` + (LS.ws === "ok" ? '<span class="pill good">anlık (Hyperliquid WebSocket)</span>' : '<span class="pill">2 sn\'de bir (REST)</span>');
  const y = LL.stats || {}; const lpx = LL.last || +y.last_trade_price || 0; const diff = lpx ? (px / lpx - 1) * 100 : null; const lage = LL.at ? Math.round((Date.now() - LL.at) / 1000) : null;
  el.innerHTML = `<div class="grid g2">
      <div class="stat"><div class="k"><span class="livedot${age == null || age > 120 ? " off" : age > 30 ? " warn" : ""}"></span>Hyperliquid · ${esc(MK.hlName)}</div><div class="v sm">${PA.usd(px, 4)}</div><div class="d">24s ${chg == null ? "—" : p(chg)} · hacim ${b(+x.dayNtlVlm)} · OI ${b(+x.openInterest * px)} · fonlama %${n(fund * 100, 4)}/sa</div></div>
      ${SRC() !== "both" ? `<div class="stat"><div class="k">Fonlama ve açık pozisyon</div><div class="v sm">%${n(fund * 100, 4)}/sa</div><div class="d">yıllık %${n(fund * 24 * 365 * 100, 0)} · OI ${n(+x.openInterest / 1e3, 1)} Bin VAR (${b(+x.openInterest * px)}) · makas ${LS.bids[0] && LS.asks[0] ? "%" + n((LS.asks[0][0] / LS.bids[0][0] - 1) * 100, 2) : "—"}</div></div>` : `<div class="stat"><div class="k"><span class="livedot${lage == null || lage > 120 ? " off" : lage > 30 ? " warn" : ""}"></span>Lighter · ${esc(MK.ltName)}</div><div class="v sm">${lpx ? PA.usd(lpx, 4) : "—"}</div><div class="d">${lpx ? `24s ${p(+y.daily_price_change)} · hacim ${b(+y.daily_quote_token_volume)} · OI ${b(+y.open_interest * lpx)}` : "bağlanıyor…"}${diff != null ? ` · HL farkı <b class="${PA.cls(diff)}">${diff >= 0 ? "+" : ""}${n(diff, 2)}%</b>` : ""}</div></div>`}</div>
    <h3 class="mt">Canlı işlem akışı · ${SRC() === "both" ? "iki borsa" : "Hyperliquid"}</h3>${tapeHtml()}
    <div class="grid g4 mt">
      ${stat("VAR fiyatı (Hyperliquid)", PA.usd(px, 4), `24s ${chg == null ? "—" : p(chg)} · hacim ${b(+x.dayNtlVlm)}`)}
      ${stat("İma edilen FDV", b(fdv), "1 milyar arz varsayımıyla", "VAR'ın toplam arzı henüz açıklanmadı; ön piyasa fiyatı genelde 1 milyar arz varsayımıyla işlem görür. Arz farklı çıkarsa FDV aynı oranda değişir.")}
      ${stat("Açık pozisyon", n(+x.openInterest / 1e3, 1) + " Bin VAR", `${b(+x.openInterest * px)} · fonlama %${n(fund * 100, 4)}/sa (yıllık %${n(fund * 24 * 365 * 100, 0)})`)}
      ${stat("Airdrop'un bu fiyattan", u(fdv * 0.32 * share), `${n(+a.points || 0, 0)} puan · ${n(SUP * 0.32 * share, 0)} VAR`, null, "pos")}
    </div>
    <div class="grid mt"><div><h3>Emir defteri</h3><table class="compact"><tr><th>Satış</th><th class="r">VAR</th></tr>${asks.slice(0, 6).reverse().map(o => `<tr><td class="neg mono">${PA.usd(o[0], 4)}</td><td class="r">${n(o[1], 0)}</td></tr>`).join("")}<tr><th>Alış</th><th></th></tr>${bids.slice(0, 6).map(o => `<tr><td class="pos mono">${PA.usd(o[0], 4)}</td><td class="r">${n(o[1], 0)}</td></tr>`).join("")}</table>
      <p class="sub">İlk 12 seviyede alış ${b(bd)} · satış ${b(ad)}${bids[0] && asks[0] ? ` · makas %${n((asks[0][0] / bids[0][0] - 1) * 100, 2)}` : ""}</p></div><div></div>
      </div>
    <p class="sub">Kaynak: Hyperliquid <b>${esc(MK.hlName)}</b>${SRC() === "both" ? " ve Lighter VAR perp'i (işlem akışında HL ve LT rozetleriyle); emir defteri ve grafik Hyperliquid'den" : "; tüm veriler (fiyat, akış, grafik, emir defteri, fonlama, açık pozisyon) yalnızca Hyperliquid'den, anlık"}. TGE'de piyasa değişirse otomatik geçilir. Emir defteri, işlemler, fiyat, fonlama ve açık pozisyon WebSocket ile anlık; grafik mumları dakikada bir yenilenir, son mum her işlemde güncellenir. Fiyat piyasanın TGE beklentisini gösterir; likidite düşük olduğundan büyük emirler fiyatı kolayca oynatabilir.</p>`;
}
async function lighter() {
  const box = $("#vrLt"); if (!box || PA.curTab?.() !== "var") { clearInterval(ltTimer); ltTimer = 0; if (LS.sock) { const w = LS.sock; LS.sock = null; try { clearInterval(w._p); w.close(); } catch { } } if (LL.sock) { const w = LL.sock; LL.sock = null; try { w.close(); } catch { } } return; }
  omniFetch(); if (!$("#vrOmniCard")?.querySelector("table") && OM.d) omniDraw();
  vStatus().then(() => { if (!$("#vrApiCard")?.querySelector("h2")) apiDraw(); }); vPoll(); if ($("#vrApiCard") && !$("#vrApiCard").querySelector("h2")) apiDraw();
  await discover(); await ltCandles(); ltWs();
  if (SRC() === "both") { ltlWs(); if (!LL.stats) ltlRest(); } else if (LL.sock) { const w = LL.sock; LL.sock = null; try { w.close(); } catch { } } if (LS.ws !== "ok" || !LS.ctx) await ltRest(); else if (Date.now() - (LS.restAt || 0) > 30e3) { LS.restAt = Date.now(); ltRest(); }
  renderLt();
}
PA.views.var = () => { try { render(); } catch (e) { console.error(e); const el = $("#varBody"); if (el && !el.innerHTML) el.innerHTML = `<div class="card"><p class="sub">Variational sekmesi çizilemedi: ${esc(String(e?.message || e))}</p><div id="vrLt"></div></div><div class="card mt" id="econ-var"></div>`; } lighter(); PA.econRender?.("var", $("#econ-var")); if (!ltTimer) ltTimer = setInterval(() => { if (!document.hidden) lighter(); }, 2000); };
})();
