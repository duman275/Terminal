/* Quantico – perp DEX ekonomisi: Hyperliquid, Variational, Lighter
   Gelir, token sahiplerine giden gelir (geri alım), hazine, dolaşım arzı, geri alım hızı, hacim/OI ve F/K kıyası.
   Kaynaklar (tarayıcıdan, anahtarsız): DefiLlama ücret/gelir, Hyperliquid API, Lighter API (hazine = hesap #0, geri alım serisi),
   CoinGecko (LIT arzı), Arbitrum (Variational hazinesi, USDC), Hypurrscan (HYPE TWAP). Sunucu dosyaları yedek: data/hype.json, data/var.json. */
"use strict";
(() => {
const { $, esc, M } = PA;
const n = (v, d = 1) => v == null || isNaN(v) ? "—" : PA.num(v, d), b = v => v == null || isNaN(v) || !isFinite(v) ? "—" : PA.big(v), u = v => PA.usd(v);
const x = v => v == null || !isFinite(v) || v <= 0 ? "—" : n(v, 1) + "x";
const stat = (k, v, d, ex, cls) => `<div class="stat"><div class="k">${k}</div><div class="v sm ${cls || ""}">${v}</div><div class="d">${d || ""}</div>${ex ? `<p class="sub" style="margin:6px 0 0">${ex}</p>` : ""}</div>`;
const dot = age => `<span class="livedot${age == null || age > 300 ? " off" : age > 90 ? " warn" : ""}"></span>`;
const E = PA.econ = PA.econ || { L: {}, at: {}, live: {} };
const LTA = "https://mainnet.zklighter.elliot.ai/api/v1";
const VTRE = "0x5e91b40467fb8902c46a7b6cb90482363188d645", USDC_ARB = "0xaf88d065e77c8cc2239327c5edb3a432268e5831";
const ARB = ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com", "https://arbitrum.drpc.org", "https://arbitrum-one.public.blastapi.io", "https://arb-pokt.nodies.app"];
const post = (url, body) => PA.getJSON(url, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const fresh = (k, ms) => E.at[k] && Date.now() - E.at[k] < ms;
const day = t => new Date(t).toISOString().slice(0, 10);

/* DefiLlama: günlük ücret / protokol geliri / token sahibi geliri (geri alım) */
async function llama(slug) { if (fresh("ll:" + slug, 10 * 60e3)) return E.L[slug];
  const one = async dt => { try { const d = await PA.getJSON(`https://api.llama.fi/summary/fees/${slug}?dataType=${dt}&excludeTotalDataChartBreakdown=true`);
    const ch = (d.totalDataChart || []).map(([t, v]) => [t * 1000, +v]); return { d1: +d.total24h || null, d30: +d.total30d || null, ch: ch.slice(-120) }; } catch { return null; } };
  const [fees, rev, hold] = await Promise.all([one("dailyFees"), one("dailyRevenue"), one("dailyHoldersRevenue")]);
  E.L[slug] = { fees, rev, hold }; E.at["ll:" + slug] = Date.now(); return E.L[slug]; }

/* ---------- Hyperliquid ---------- */
async function hlLive() { if (fresh("hl", 60e3)) return; E.at.hl = Date.now();
  try { const m = await post("https://api.hyperliquid.xyz/info", { type: "metaAndAssetCtxs" }); let oi = 0, vol = 0;
    m[0].universe.forEach((a, i) => { const c = m[1][i]; const p = +c.markPx || 0; oi += (+c.openInterest || 0) * p; vol += +c.dayNtlVlm || 0; });
    E.live.hl = { oi, vol, at: Date.now() }; } catch { } }
async function hlTwap() { if (fresh("twap", 3 * 60e3)) return; E.at.twap = Date.now();
  try { const L = await PA.getJSON("https://api.hypurrscan.io/twap/HYPE"); E.live.twap = twapSum(L); E.live.twap.src = "Hypurrscan · canlı"; }
  catch { E.live.twap = M.hype?.twap ? { ...M.hype.twap, src: "saatlik sunucu verisi" } : { none: true }; } }
/* TWAP emirleri: süresi dolmamış olanlar aktif; spot HYPE (10107) ve HYPE perp */
/* Destek Fonu'nun zincirdeki gerçek HYPE alımları (userFillsByTime, UTC gün başına; 10 dk) — DefiLlama ile karşılaştırma için */
const AF = "0xfefefefefefefefefefefefefefefefefefefefe";
async function hlAf() { if (fresh("af", 10 * 60e3)) return; E.at.af = Date.now();
  const now = Date.now(), d0 = now - now % 864e5, st = d0 - 7 * 864e5; const by = {}; let cur = st, guard = 0;
  try { while (cur < now && guard++ < 25) { const f = await post("https://api.hyperliquid.xyz/info", { type: "userFillsByTime", user: AF, startTime: cur, endTime: now });
      for (const z of f || []) { if (z.side !== "B") continue; const d = day(z.time); const r = by[d] || (by[d] = { usd: 0, tok: 0, n: 0 }); r.usd += +z.px * +z.sz; r.tok += +z.sz; r.n++; }
      if (!f || f.length < 2000) break; cur = Math.max(...f.map(z => z.time)) + 1; }
    E.live.af = { by, at: Date.now() }; } catch { } }
function afHtml() { const A = E.live.af; const L = E.L.hyperliquid || {}; if (!A) return '<p class="sub mt">Destek Fonu alımları yükleniyor…</p>';
  const ll = ch => Object.fromEntries((ch || []).map(([t, v]) => [day(t), v])); const fe = ll(L.fees?.ch), rv = ll(L.hold?.ch || L.rev?.ch);
  const days = Object.keys(A.by).sort().reverse().slice(0, 8); const today = day(Date.now());
  const s7 = days.filter(d => d !== today).slice(0, 7); const sum = o => s7.reduce((a, d) => a + (o[d] || 0), 0); const afs = s7.reduce((a, d) => a + A.by[d].usd, 0);
  return `<h3 class="mt">Günlük gelir kontrolü: DefiLlama ↔ Destek Fonu alımı (zincir)</h3><div class="scroll"><table class="compact"><tr><th>Gün (UTC)</th><th class="r">Ücret (DefiLlama)</th><th class="r">Gelir (DefiLlama)</th><th class="r">Destek Fonu alımı</th><th class="r">HYPE</th></tr>
    ${days.map(d => `<tr><td>${d.slice(5)}${d === today ? " (bugün, sürüyor)" : ""}</td><td class="r">${b(fe[d])}</td><td class="r">${b(rv[d])}</td><td class="r pos">${b(A.by[d].usd)}</td><td class="r">${n(A.by[d].tok / 1e3, 1)} Bin</td></tr>`).join("")}
    <tr><th>Son 7 gün</th><th class="r">${b(sum(fe))}</th><th class="r">${b(sum(rv))}</th><th class="r">${b(afs)}</th><th class="r">ort. ${b(afs / (s7.length || 1))}/gün</th></tr></table></div>
    <p class="sub">Destek Fonu ücretleri USDC olarak biriktirip piyasadan parça parça HYPE alır; alım günü ücretin oluştuğu günden kayabilir (bazı günler birikmiş tutar topluca alınır), bu yüzden tek gün farklı, haftalık toplam daha anlamlıdır. Ücret = kullanıcıların ödediği toplam; gelir = Destek Fonu'na giden kısım (DefiLlama).</p>`; }
function twapSum(L) { const now = Date.now(); const out = { act: [], buy: 0, sell: 0, nb: 0, ns: 0, recent: [] };
  for (const r of L || []) { const tw = r.action?.twap; if (!tw || r.error) continue; const end = r.time + (+tw.m || 0) * 60e3; const sz = +tw.s || 0;
    const o = { t: r.time, end, buy: !!tw.b, sz, min: +tw.m, spot: +tw.a >= 10000, user: r.user };
    if (end > now) { out.act.push(o); const left = sz * (end - now) / ((+tw.m || 1) * 60e3); if (o.buy) { out.buy += left; out.nb++; } else { out.sell += left; out.ns++; } }
    out.recent.push(o); }
  out.recent.sort((a, c) => c.t - a.t); out.recent = out.recent.slice(0, 12); out.at = now; return out; }

/* ---------- Lighter ---------- */
async function litLive() { if (fresh("lit", 60e3)) return; E.at.lit = Date.now();
  try { const [ob, acc] = await Promise.all([PA.getJSON(`${LTA}/orderBookDetails`), PA.getJSON(`${LTA}/account?by=index&value=0`)]);
    const L = ob.order_book_details || []; let oi = 0, vol = 0; let litPx = null;
    for (const m of L) { vol += +m.daily_quote_token_volume || 0; if (m.market_type === "perp") oi += (+m.open_interest || 0) * (+m.last_trade_price || 0);   /* tek taraf, Hyperliquid ile aynı ölçü */ if (m.symbol === "LIT" && m.market_type === "perp") litPx = +m.last_trade_price; }
    const a = acc.accounts?.[0] || {}; const as = Object.fromEntries((a.assets || []).map(z => [z.symbol, +z.balance]));
    E.live.lit = { oi, vol, px: litPx, tLit: as.LIT || 0, tUsdc: as.USDC || 0, tOther: +a.total_asset_value || 0, markets: L, at: Date.now() }; } catch { } }
async function litSlow() { if (fresh("lits", 10 * 60e3)) return; E.at.lits = Date.now();
  try { const c = await PA.getJSON("https://api.coingecko.com/api/v3/coins/lighter?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false"); const md = c.market_data || {};
    E.live.litCg = { px: md.current_price?.usd, circ: md.circulating_supply, total: md.total_supply, max: md.max_supply, chg7: md.price_change_percentage_7d, chg30: md.price_change_percentage_30d }; } catch { }
  try { const m = await PA.getJSON(`${LTA}/exchangeMetrics?period=all&kind=buyback`); E.live.litBb = (m.metrics || []).map(z => [z.timestamp * 1000, +z.data]).slice(-120); } catch { } }

/* ---------- Variational ---------- */
async function varLive() { if (fresh("var", 60e3)) return; E.at.var = Date.now();
  for (const url of ARB) try { const r = await post(url, { jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: USDC_ARB, data: "0x70a08231" + "0".repeat(24) + VTRE.slice(2) }, "latest"] });
    if (r.result) { E.live.vt = { bal: Number(BigInt(r.result)) / 1e6, at: Date.now() }; break; } } catch { } }

/* ---------- ortak model ---------- */
const ann30 = v => v == null ? null : v * 365 / 30;
function model(k) {
  if (k === "hype") { const D = M.hype || {}; const S = D.supply || {}; const L = E.L.hyperliquid || {}; const lv = E.live.hl || {};
    const px = PA.hypeMkt?.price?.() || PA.live?.px?.HYPE?.p || D.price; const circ = S.circ, tot = S.total;
    const hold30 = L.hold?.d30 ?? D.buyback?.d30, hold1 = L.hold?.d1 ?? D.buyback?.d1;
    return { k, name: "Hyperliquid", tok: "HYPE", px, circ, tot, max: S.max, mcap: px * circ, fdv: px * tot, fees1: L.fees?.d1, fees30: L.fees?.d30 ?? D.buyback?.fees30, rev1: L.rev?.d1, rev30: L.rev?.d30,
      hold1, hold30, holdCh: L.hold?.ch || (D.buyback?.daily || []).map(([d, v]) => [Date.parse(d), v]), revCh: L.rev?.ch,
      bbTok1: hold1 && px ? hold1 / px : null, bbTok30: hold30 && px ? hold30 / px : null, bbNote: "Destek Fonu (AF) her gün ücretlerle piyasadan HYPE alır",
      tre: [["Destek Fonu (HYPE)", (D.af?.balance || 0) * px], ["HLP kasası (USDC)", D.hlp?.tvl]], treTok: D.af?.balance,
      vol: lv.vol ?? D.platform?.vol, oi: lv.oi ?? D.platform?.oi, liveAt: lv.at, em30: D.unlock?.em30, src: "DefiLlama · Hyperliquid API" }; }
  if (k === "lit") { const L = E.L.lighter || {}; const lv = E.live.lit || {}; const cg = E.live.litCg || {}; const bb = E.live.litBb || [];
    const px = lv.px || cg.px; const circ = cg.circ, tot = cg.total; const bbTok1 = bb.length ? bb[bb.length - 1][1] : null; const bbTok30 = bb.slice(-30).reduce((s, z) => s + z[1], 0) || null;
    return { k, name: "Lighter", tok: "LIT", px, circ, tot, max: cg.max, mcap: px && circ ? px * circ : null, fdv: px && tot ? px * tot : null, fees1: L.fees?.d1, fees30: L.fees?.d30, rev1: L.rev?.d1, rev30: L.rev?.d30,
      hold1: L.hold?.d1 ?? (bbTok1 && px ? bbTok1 * px : null), hold30: L.hold?.d30 ?? (bbTok30 && px ? bbTok30 * px : null), holdCh: L.hold?.ch || bb.map(([t, v]) => [t, v * (px || 0)]), revCh: L.rev?.ch,
      bbTok1, bbTok30, bbNote: "Hazine (hesap #0) ücretlerle LIT alır; Lighter'ın açıkladığı günlük geri alım serisi",
      tre: [["Hazine LIT", (lv.tLit || 0) * (px || 0)], ["Hazine USDC", lv.tUsdc]], treTok: lv.tLit, vol: lv.vol, oi: lv.oi, liveAt: lv.at, src: "DefiLlama · Lighter API · CoinGecko" }; }
  if (k === "var") { const T = M.var?.treasury || {}; const vt = E.live.vt; const om = PA.vom?.d || M.var?.api || {}; const tk = M.var?.token || {};
    const px = PA.varLive?.()?.px || tk.price || tk.lighter?.price; const tot = tk.total || 1e9; const circ = tk.circ || null;
    const daily = (T.daily || []).map(([d, v]) => [Date.parse(d), v]); const eod = T.eod || [];
    const yEod = eod.filter(z => z[0] < day(Date.now())).slice(-1)[0]?.[1]; const bal = vt?.bal ?? T.bal;
    const today = vt && yEod != null ? vt.bal - yEod : T.today; const full = daily.filter(z => day(z[0]) < day(Date.now()));
    let last = full.slice(-1)[0]?.[1] ?? null; const nd = full.slice(-30).length; let d30 = nd ? full.slice(-30).reduce((s, z) => s + z[1], 0) / nd * 30 : null; let est = false; const w7 = full.slice(-7); const t7 = w7.length ? w7.reduce((s, z) => s + z[1], 0) / w7.length : null;
    if (last == null && today != null && today > 0) { const h = (Date.now() - Date.parse(day(Date.now()))) / 3600e3; if (h >= 1) { last = today / h * 24; d30 = last * 30; est = true; } }   /* tam gün yoksa bugünkü hızdan tahmin */   /* 30 günden az veri varsa ortalama × 30 */ const share = T.share || 0.2;
    return { k, name: "Variational", tok: "VAR", px, circ, tot, mcap: circ && px ? circ * px : null, fdv: px ? px * tot : null, pre: !tk.listed,
      fees1: t7 != null ? t7 / share : null, fees30: t7 != null ? t7 / share * 30 : null, t7, rev1: last != null ? last / share : null, rev30: d30 ? d30 / share : null, hold1: last, hold30: d30, today, todayGross: today != null ? today / share : null,
      est, holdCh: daily, revCh: daily, bbTok1: last && px ? last / px : null, bbTok30: d30 && px ? d30 / px : null, nd, bbNote: `Hazine girişinin %100'ü VAR geri alım + yakım için ayrılıyor (TGE sonrası; henüz uygulanmadı). Hazine = işlem makasının %${Math.round(share * 100)}'i`,
      tre: [["Protokol hazinesi (USDC)", bal]], vol: om.vol24 ?? M.var?.omni?.vol24, oi: om.oi ?? M.var?.omni?.oi, liveAt: vt?.at, src: "Arbitrum hazine cüzdanı · Variational API" }; }
}
async function load(k) { const jobs = [];
  if (k === "hype" || k === "all") jobs.push(llama("hyperliquid"), hlLive(), hlTwap(), hlAf());
  if (k === "lit" || k === "all") jobs.push(llama("lighter"), litLive(), litSlow());
  if (k === "var" || k === "all") jobs.push(varLive(), PA.vomFetch?.());
  await Promise.all(jobs); }

/* ---------- çizim ---------- */
/* geri alım aynı günün gelirini aşarsa açıkla (TWAP + hazinede birikmiş USDC), 30 günlük geri alım / gelir oranı */
function bbExtra(k, m) { if (k === "var") return ""; let s = "";
  if (m.hold1 && m.rev1 && m.hold1 > m.rev1 * 1.05) s += `<br><b>Bugünkü geri alım (${b(m.hold1)}) o günün gelirini (${b(m.rev1)}) aşıyor:</b> geri alım günlere yayılan TWAP'larla ve hazinede birikmiş USDC ile yapılıyor; fark hazineden harcanıyor (DefiLlama'da "protokol geliri" o gün negatif).`;
  if (m.hold30 && m.rev30) s += `<br>Son 30 günde geri alım, gelirin %${n(m.hold30 / m.rev30 * 100, 0)}'i.`;
  return s; }
function card(k) { const m = model(k); if (!m) return ""; const px = m.px;
  const yr = ann30(m.hold30), rv = ann30(m.rev30), fe = ann30(m.fees30); const treT = m.tre.some(z => z[1] != null) ? m.tre.reduce((s, z) => s + (+z[1] || 0), 0) : null;
  const val = m.mcap || m.fdv; const valLbl = m.mcap ? "piyasa değeri" : "FDV";
  const pe = val && yr ? val / yr : null, ps = val && rv ? val / rv : null, pt = val && treT ? val / treT : null;
  const bbPctYr = m.bbTok30 && m.circ ? m.bbTok30 * 365 / 30 / m.circ * 100 : null; const daysPct1 = m.bbTok1 && m.circ ? m.circ * 0.01 / m.bbTok1 : null;
  const age = m.liveAt ? (Date.now() - m.liveAt) / 1000 : null;
  return `<div class="flex"><h2 style="margin:0">${dot(age)}${esc(m.name)} · gelir, hazine ve geri alım</h2><span class="sub">${esc(m.src)}${age != null ? ` · ${Math.round(age)} sn önce` : ""}</span></div>
    <div class="grid g4 mt">
      ${stat(k === "var" ? "Günlük gelir (toplam işlem makası)" : "Günlük gelir (protokol)", b(m.rev1), `${m.est ? "bugünkü hızdan tahmin · " : ""}30 gün ${b(m.rev30)} · yıllık ≈ ${b(rv)}`, null, "pos")}
      ${k === "var" ? stat("Son 7 gün ortalaması", b(m.fees1) + "/gün", `makas · yıllık ≈ ${b(m.fees1 != null ? m.fees1 * 365 : null)}<br>hazineye ${b(m.t7)}/gün · yıllık ≈ ${b(m.t7 != null ? m.t7 * 365 : null)}`, null, "pos") : stat("Günlük ücret", b(m.fees1), `30 gün ${b(m.fees30)} · yıllık ≈ ${b(fe)}`)}
      ${stat(k === "var" ? "Hazineye giden (%20 · geri alım)" : "Token sahiplerine (geri alım)", b(m.hold1), `30 gün ${b(m.hold30)} · yıllık ≈ ${b(yr)}`, esc(m.bbNote) + bbExtra(k, m))}
      ${stat("Hazine", b(treT), m.tre.map(z => `${esc(z[0])} ${b(z[1])}`).join(" · "))}
    </div>
    ${k === "var" ? `<p class="sub mt">${m.today != null ? `Bugün (UTC, şu ana kadar) hazineye giriş <b>${b(m.today)}</b> · ima edilen işlem makası ${b(m.todayGross)}. ` : ""}Hazine bakiyesi canlı (Arbitrum, 60 sn). Hazineye giden = hazinenin UTC gün sonu bakiye farkı; toplam işlem makası = bunun 5 katı (hazine makasın %20'sini alır, gerisi OLP kasasına). ${m.nd != null && m.nd < 30 ? `şimdilik ${m.nd} günlük veri var (herkese açık Arbitrum sunucusu yalnızca son ~2 günün geçmiş bakiyesini veriyor), 30 gün değerleri bu günlerin ortalamasından. Seri her gün uzar.` : "son 30 gün."}</p>` : ""}
    <div class="grid g4 mt">
      ${stat("24 sa hacim", b(m.vol), m.vol && val ? `${valLbl === "FDV" ? "FDV'nin" : "piyasa değerinin"} %${n(m.vol / val * 100, 1)}'i` : "")}
      ${stat("Açık pozisyon (OI)", b(m.oi), m.oi && m.vol ? `OI/hacim ${n(m.oi / m.vol, 2)}` : "")}
      ${stat("Dolaşım arzı", m.circ ? n(m.circ / 1e6, 0) + " Mn " + m.tok : m.pre ? "TGE öncesi" : "—", m.tot ? `toplam ${n(m.tot / 1e6, 0)} Mn${m.circ ? ` · dolaşım %${n(m.circ / m.tot * 100, 0)}` : ""}${m.em30 ? ` · 30 gün açılım ${n(m.em30 / 1e6, 1)} Mn` : ""}` : "")}
      ${stat("Geri alım hızı", m.bbTok1 ? n(m.bbTok1 / 1e3, 0) + " Bin " + m.tok + "/gün" : "—", `${bbPctYr ? `yılda dolaşımın %${n(bbPctYr, 1)}'i` : ""}${daysPct1 ? ` · dolaşımın %1'i ${n(daysPct1, 0)} günde` : ""}${m.treTok ? ` · hazinede ${n(m.treTok / 1e6, 1)} Mn ${m.tok}` : ""}`)}
    </div>
    <div class="grid g4 mt">
      ${stat("F/K", x(pe), `${valLbl} ÷ yıllık token sahibi geliri`, null, pe && pe < 15 ? "pos" : "")}
      ${stat("PD/Gelir", x(ps), `${valLbl} ÷ yıllık protokol geliri`)}
      ${stat("PD/Hazine", x(pt), "≈ PD/DD: değerleme ÷ hazine")}
      ${stat("Geri alım getirisi", yr && val ? "%" + n(yr / val * 100, 1) : "—", `yıllık geri alım ÷ ${valLbl}`, null, "pos")}
    </div>
    ${k === "hype" ? afHtml() + twapHtml() : ""}
    <div class="ecoCh mt" data-k="${k}"></div>
    <h3 class="mt">Kıyas: Hyperliquid · Variational · Lighter</h3><div class="ecoCmp"></div>`; }
function twapHtml() { const t = E.live.twap; if (!t) return '<p class="sub mt">HYPE TWAP verisi yükleniyor…</p>';
  if (t.none) return '<p class="sub mt">HYPE TWAP verisine (Hypurrscan) bu cihazdan erişilemedi; saatlik sunucu verisi bir sonraki güncellemede gelecek.</p>';
  const net = t.buy - t.sell; const px = model("hype").px || 0;
  return `<h3 class="mt">HYPE TWAP durumu <span class="sub">(${esc(t.src || "")})</span></h3><div class="grid g4">
    ${stat("Aktif alım TWAP", `${t.nb} emir`, `kalan ${n(t.buy / 1e3, 1)} Bin HYPE · ${b(t.buy * px)}`, null, "pos")}
    ${stat("Aktif satış TWAP", `${t.ns} emir`, `kalan ${n(t.sell / 1e3, 1)} Bin HYPE · ${b(t.sell * px)}`, null, "neg")}
    ${stat("Net TWAP baskısı", (net >= 0 ? "+" : "") + n(net / 1e3, 1) + " Bin HYPE", net >= 0 ? "alım ağırlıklı" : "satış ağırlıklı", null, net >= 0 ? "pos" : "neg")}
    ${stat("Son TWAP", t.recent[0] ? PA.ago(new Date(t.recent[0].t).toISOString()) : "—", t.recent[0] ? `${t.recent[0].buy ? "alım" : "satış"} ${n(t.recent[0].sz, 0)} HYPE · ${t.recent[0].min} dk` : "")}</div>
    <details class="mt"><summary class="sub">Son TWAP emirleri</summary><div class="scroll"><table><tr><th>Zaman (UTC)</th><th>Yön</th><th class="r">Miktar</th><th class="r">Süre</th><th>Piyasa</th><th>Durum</th></tr>
      ${t.recent.map(o => `<tr><td>${new Date(o.t).toISOString().slice(5, 16).replace("T", " ")}</td><td><span class="pill ${o.buy ? "good" : "bad"}">${o.buy ? "ALIM" : "SATIŞ"}</span></td><td class="r">${n(o.sz, 0)} HYPE<div class="sub">${b(o.sz * px)}</div></td><td class="r">${o.min} dk</td><td>${o.spot ? "spot" : "perp"}</td><td>${o.end > Date.now() ? "aktif" : "bitti"}</td></tr>`).join("")}</table></div></details>`; }
function compare() { const rows = ["hype", "var", "lit"].map(model).filter(Boolean);
  const f = (m, fn) => { try { return fn(m); } catch { return null; } };
  const cols = [["Fiyat", m => m.px ? u(m.px) : "—"], ["Piyasa değeri", m => m.mcap ? b(m.mcap) : m.pre ? "TGE öncesi" : "—"], ["FDV", m => b(m.fdv)],
    ["Yıllık gelir", m => b(ann30(m.rev30))], ["Yıllık geri alım", m => b(ann30(m.hold30))],
    ["F/K", m => x((m.mcap || m.fdv) / ann30(m.hold30))], ["FDV/K", m => x(m.fdv / ann30(m.hold30))], ["PD/Gelir", m => x((m.mcap || m.fdv) / ann30(m.rev30))],
    ["Hazine", m => m.tre.some(z => z[1] != null) ? b(m.tre.reduce((s, z) => s + (+z[1] || 0), 0)) : "—"], ["Geri alım getirisi", m => { const v = (m.mcap || m.fdv); const y = ann30(m.hold30); return v && y ? "%" + n(y / v * 100, 1) : "—"; }],
    ["Dolaşım", m => m.circ && m.tot ? "%" + n(m.circ / m.tot * 100, 0) : "—"], ["24 sa hacim", m => b(m.vol)], ["OI", m => b(m.oi)]];
  return `<div class="scroll"><table><tr><th></th>${rows.map(m => `<th class="r">${esc(m.name)}<div class="sub">${m.tok}</div></th>`).join("")}</tr>
    ${cols.map(([l, fn]) => `<tr><td>${l}</td>${rows.map(m => `<td class="r">${f(m, fn) ?? "—"}</td>`).join("")}</tr>`).join("")}</table></div>
    <p class="sub">F/K = değerleme ÷ son 30 günün yıllıklandırılmış token sahibi geliri (geri alım). Düşük F/K, gelirine göre daha ucuz demektir. Variational TGE öncesi olduğu için ön piyasa fiyatı × 1 Mr arz (FDV) kullanılır; dolaşım arzı açıklanınca piyasa değeri devreye girer. Variational geliri = Arbitrum'daki hazine cüzdanına günlük net USDC girişi (UTC gün); para çekme/iç transferler de bakiyeyi etkileyebilir.</p>`; }
function chart(el, k) { const m = model(k); const s = (m.holdCh || []).slice(-90).filter(z => z[1] != null); if (s.length < 3 || !PA.lineChart) { el.innerHTML = s.length ? `<p class="sub">Grafik için en az 3 günlük veri gerekiyor (şimdi ${s.length}).</p>` : ""; return; }
  PA.lineChart(el, [{ data: s.map(z => [day(z[0]), z[1]]), color: "var(--c2)", w: 1.5 }], { fmt: v => PA.big(v), label: k === "var" ? "Günlük hazine girişi ($, UTC)" : "Günlük geri alım / token sahibi geliri ($)", h: 170 }); }

PA.econRender = async (k, el) => { if (!el) return; if (!el.innerHTML) el.innerHTML = `<h2>Gelir ve hazine</h2><p class="sub">Yükleniyor…</p>`;
  await load("all"); el.innerHTML = card(k); el.querySelector(".ecoCmp").innerHTML = compare(); chart(el.querySelector(".ecoCh"), k); };
/* açık sekmede 60 sn'de bir tazele */
const TABK = { hype: "hype", var: "var", lighter: "lit" };
setInterval(() => { if (document.hidden) return; const t = PA.curTab?.(); const k = TABK[t]; if (!k) return; PA.econRender(k, $("#econ-" + k)); }, 60e3);
})();
