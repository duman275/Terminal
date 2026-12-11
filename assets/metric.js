/* Quantico – Metric (metric.xyz) sekmesi
   - Canlı protokol verisi: Metric'in herkese açık API'si (api.metric.xyz, anahtarsız): TVL, 24s/7g/30g/tüm hacim, ücret,
     swap sayısı, zincir ve kademe dağılımı, havuz tablosu; seçilen havuzda 5 sn'de bir canlı alış/satış fiyatı ve derinlik.
   - Puanlar: Metric puanları yalnızca cüzdan imzasıyla (SIWE) okunabiliyor; bu yüzden toplamı sen girersin, her hafta
     (dönem çarşamba 12:00 UTC biter, dağıtım perşembe) uygulama o haftanın puanını hacim payına göre TAHMİN edip ekler,
     gerçek puanı yazınca tahminin yerini alır.
   - Cüzdanlar: ekle / sil / sorgula. Sorgu: Ethereum'daki Metric swap hacmi (Blockscout) ve topluluk sıralama sitesindeki sıra. */
"use strict";
(() => {
const { $, esc, M } = PA;
const API = "https://api.metric.xyz/public/v1";
const ST = () => { const s = PA.S; s.metric = s.metric || { wallets: [], baseTotal: 0, baseDate: "2026-10-15", weeks: [] };
  // Yalnızca adında "Metric" geçen cüzdan(lar) otomatik izlenir; diğerlerini kullanıcı elle ekler (manual).
  const mw = (s.wallets || []).filter(w => /metric/i.test(w.label || w.name || "") && /^0x[0-9a-fA-F]{40}$/.test((w.address || "").trim()));
  if (!s.metric.onlyMetric) { s.metric.onlyMetric = 1; s.metric.wallets = s.metric.wallets.filter(w => w.manual); }
  for (const w of mw) { const a = w.address.trim().toLowerCase(); if (!s.metric.wallets.some(x => x.address === a)) s.metric.wallets.unshift({ address: a, label: w.label || w.name || "Metric", auto: true }); }
  s.metric.wallets = s.metric.wallets.filter(w => w.manual || mw.some(x => x.address.trim().toLowerCase() === w.address));
  /* aynı adres iki kez (büyük/küçük harf, otomatik + elle) → işlemler iki kez görünüyordu: tekilleştir */
  { const seen = new Set(); s.metric.wallets = s.metric.wallets.filter(w => { w.address = String(w.address || "").trim().toLowerCase(); if (seen.has(w.address)) return false; seen.add(w.address); return true; }); }
  return s.metric; };
const L = PA.mt = PA.mt || { sort: "vol24", chain: "all", sel: null, live: null, q: {} };
const big = v => PA.big(v), pct = (v, d = 1) => PA.pct(v, d), bps = v => v == null ? "—" : PA.num(v / 100, 1) + "%";
const TIER = { green: ["Yeşil", "#16a34a"], yellow: ["Sarı", "#ca8a04"], red: ["Kırmızı", "#dc2626"], unclassified: ["Sınıfsız", "#64748b"] };
const ROUTER = "0x02201e6f13c41506c7bb635d7543f98826229ab7";

/* ---------- haftalar: dönem çarşamba 12:00 UTC'de biter, dağıtım perşembe ---------- */
const weekEnd = t => { const d = new Date(t); const day = d.getUTCDay(); let add = (3 - day + 7) % 7; const e = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + add, 12)); if (e <= d) e.setUTCDate(e.getUTCDate() + 7); return e; };
const isoD = d => d.toISOString().slice(0, 10);
function syncWeeks() {
  const m = ST(); const base = new Date(m.baseDate + "T12:00:00Z"); const now = Date.now();
  let e = weekEnd(base);
  while (e.getTime() + 24 * 3600e3 <= now) { // perşembe 12:00 UTC'den sonra o haftanın puanı eklenir
    const k = isoD(e); if (!m.weeks.some(w => w.end === k)) m.weeks.push({ end: k, pts: estWeek(k), est: true });
    e = new Date(e.getTime() + 7 * 864e5);
  }
  m.weeks.sort((a, b) => a.end < b.end ? -1 : 1);
  const tot = total(); const a = (PA.S.airdrops || []).find(x => x.id === "metric"); if (a && a.points !== tot) a.points = tot;
  PA.save();
}
const total = () => { const m = ST(); return (+m.baseTotal || 0) + m.weeks.reduce((s, w) => s + (+w.pts || 0), 0); };
/* haftanın hacmi: kullanıcının elle düzelttiği değer (BNB geçmişi tarayıcıdan okunamıyor) önceliklidir */
const vOf = end => +(ST().weeks.find(w => w.end === end)?.vol) || L.weekVol?.[end] || 0;
function estWeek(end) { // hacim payı × 1.000.000; hacim yoksa son gerçek haftaların ortalaması
  const m = ST(); const v = vOf(end); const protoWeek = protoVolWeek(end);
  if (v && protoWeek) return Math.round(1e6 * v / protoWeek * (calib() || 1));
  const real = m.weeks.filter(w => !w.est).slice(-4); return real.length ? Math.round(real.reduce((s, w) => s + +w.pts, 0) / real.length) : 0;
}
function calib() { // gerçek puan / hacim payı tahmini oranı (geçmiş haftalardan)
  const m = ST(); const r = m.weeks.filter(w => !w.est && vOf(w.end) && protoVolWeek(w.end)).map(w => +w.pts / (1e6 * vOf(w.end) / protoVolWeek(w.end)));
  return r.length ? PA.median(r) : null;
}
function protoVolWeek(end) { const h = M.metricData?.history || []; const r = h.find(x => x.d >= end) || h[h.length - 1]; return r?.vol7 || M.metricData?.total?.vol7 || null; }

/* ---------- haftalık puan tahmini (veriden çıkarılan model, resmi değil) ----------
   1 Mn puan/hafta, hacim payına göre dağıtılıyor ve tam sayıya yuvarlanıyor gibi görünüyor: 7 günlük protokol hacmi ÷ 1 Mn = puan başına hacim
   (2026-11-29: ~1.770 $); haftalık hacmi ~yarım puanın altında kalan cüzdan 0 alıyor (16.179 puan alan cüzdan = haftalık hacmi ≥ ~1.200 $ olanlar).
   LP katkısı: topluluk tahmini 1.000 $ LP ≈ haftada 40–50 puan; burada varsayılan 30, gerçek haftalarla ayarlanabilir. */
const wkStart = () => { const e = weekEnd(Date.now()); return e.getTime() - 7 * 864e5; };
function weekModel() {
  const lb = M.markets?.metric?.leaderboard; const pv = lb?.scopes?.["0"]?.["7d"]?.totalVolumeUsd || totals()?.vol7 || 0; const ppt = pv ? pv / 1e6 : null;
  const t0 = wkStart(), now = Date.now(), frac = Math.min(1, (now - t0) / (7 * 864e5)); let vol = 0, n = 0, lpUsd = 0;
  for (const w of ST().wallets) for (const id of Object.keys(CH)) { const st = LP[w.address + "@" + id]; if (!st) continue;
    for (const x of st.swaps || []) if (x.t >= t0) { vol += x.usd || 0; n++; } for (const q of Object.values(st.pos || {})) if (q.open) lpUsd += q.usd || 0; }
  let twc = 0, apiLp = 0, useApi = ST().wallets.length && ST().wallets.every(w => apiOk(w.address));
  if (useApi) for (const w of ST().wallets) for (const q of apiPos(w.address)) { twc += q.twc7; apiLp += q.usd; }
  if (useApi) lpUsd = apiLp;
  const kL = +ST().kL || 30; const cf = calib(); const trade = ppt ? vol / ppt : 0, lp = useApi ? twc / 1000 * kL : lpUsd / 1000 * kL * frac;
  let lb7 = 0, lb1 = 0, lbLp = 0, lbOk = false; for (const w of ST().wallets) { const sc = L.q[w.address]?.r?.scopes?.["0"]; if (!sc) continue; lbOk = true; lb7 += +sc.d7?.volumeUsd || 0; lb1 += +sc.d1?.volumeUsd || 0; lbLp += +sc.lp?.activeUsd || 0; }
  const noHist = ST().wallets.some(w => LP[w.address + "@56"]?.noHist);
  /* sıralama sitesi gecikmeli: son kaydından (lastActive) sonra zincirde yakalanan işlemlerini ekle → güncel */
  let lbLast = 0; for (const w of ST().wallets) lbLast = Math.max(lbLast, (+L.q[w.address]?.r?.scopes?.["0"]?.d7?.lastActive || 0) * 1000);
  let fresh = 0; if (lbLast) for (const w of ST().wallets) for (const id of Object.keys(CH)) for (const x of LP[w.address + "@" + id]?.swaps || []) if (x.t > lbLast + 60e3 && x.t >= t0) fresh += x.usd || 0;
  const lbWeek = lbOk ? lb7 * Math.min(1, (now - t0) / (7 * 864e5)) + fresh : 0; const tradeLb = ppt ? lbWeek / ppt : 0; const useLb = tradeLb > trade;
  const f = cf || 1; return { cf, ppt: ppt && ppt / f, vol: useLb ? lbWeek : vol, volSrc: useLb ? `Metric sıralaması (7 g hacmin haftaya düşen payı)${fresh ? " + sonrasında zincirde yakalanan " + PA.big(fresh) : ""}` : "zincir üstü", n, lpUsd, kL, trade: Math.max(trade, tradeLb) * f, lp, est: Math.max(trade, tradeLb) * f + lp, frac, t0, end: t0 + 7 * 864e5, lb7, lb1, lbLp, lbOk, noHist, lbAsOf: M.markets?.metric?.leaderboard?.asOf };
}

/* ---------- canlı protokol verisi ---------- */
async function live() {
  if (L.busy) return; L.busy = true;
  try { const rows = []; let off = 0;
    while (off != null && rows.length < 1500) { const d = await PA.getJSON(`${API}/evm/metadata?chainIds=1,56,4663&include24h=true&sortBy=tvl&count=500&offset=${off}`); rows.push(...(d.data || [])); off = d.nextOffset; }
    const n = x => +x || 0;
    L.live = { at: Date.now(), pools: rows.map(p => { const a = p.analytics24h || {}, vw = p.volumeByWindow || {}; return { pair: p.pair, chain: p.chain, chainId: { ethereum: 1, BSC: 56, Robinhood: 4663 }[p.chain], pool: p.poolAddress, admin: p.adminUsername,
      tier: p.classificationSummary?.tierQualification || "unclassified", apr7: p.aprBps7d, pnlApr7: p.tradingPnlAprBps7d, mk7: p.markoutByWindow?.["7d"]?.byHorizon?.["5m"]?.aprBps, status: p.priceProviderStatus,
      s0: p.token0Symbol, s1: p.token1Symbol, d0: p.token0Decimals, d1: p.token1Decimals, tvl: n(p.tvlFiat), vol24: n(a.volumeFiat), vol7: n(vw["7d"]), vol30: n(vw["30d"]), volAll: n(vw.all),
      fees24: n(a.feesFiat), swaps24: +a.swapTxCount || 0, created: p.createdTimestamp, bin: p.curBinIdx, t0: (p.token0 || "").toLowerCase(), t1: (p.token1 || "").toLowerCase(), px0: +p.token0FiatPrice || null, px1: +p.token1FiatPrice || null, pause: +p.pauseLevel || 0 }; }) };
    watch(); feedMap(); feedStart(); if (!L.lpStarted) { L.lpStarted = 1; lpAll(); }
    L.err = null;
  } catch (e) { L.err = e.message || String(e); }
  L.busy = false; render();
}
const pools = () => L.live?.pools || M.metricData?.pools || [];
function totals() { const P = pools(); if (!L.live) return M.metricData?.total; const t = { pools: P.length }; for (const k of ["tvl", "vol24", "vol7", "vol30", "volAll", "fees24", "swaps24"]) t[k] = P.reduce((s, p) => s + (p[k] || 0), 0); return t; }

async function book() { // seçili havuzun canlı fiyatı
  const p = L.sel; if (!p) return;
  try { const d = await PA.getJSON(`${API}/evm/${p.chainId}/${p.pool}/bid_ask?depth=true`); const sc = 10 ** ((+p.d0 || 18) - (+p.d1 || 18));
    const px = x => Number(BigInt(x)) / 2 ** 64 * sc; const bid = px(d.bidAdj), ask = px(d.askAdj);
    L.book = { at: Date.now(), bid, ask, mid: (bid + ask) / 2, spr: (ask / bid - 1) * 1e4, t0: Number(BigInt(d.totalToken0Available)) / 10 ** (+p.d0 || 18), t1: Number(BigInt(d.totalToken1Available)) / 10 ** (+p.d1 || 18),
      asks: (d.depth?.asks || []).slice(0, 8).map(r => ({ p: px(r.price), v: Number(BigInt(r.cumulativeVolume)) / 10 ** (+p.d0 || 18), imp: +r.priceImpactE6 / 1e4 })),
      bids: (d.depth?.bids || []).slice(0, 8).map(r => ({ p: px(r.price), v: Number(BigInt(r.cumulativeVolume)) / 10 ** (+p.d0 || 18), imp: +r.priceImpactE6 / 1e4 })) };
  } catch (e) { L.book = { err: e.message }; }
  const el = $("#mtBook"); if (el) el.innerHTML = bookHtml();
}
function bookHtml() {
  const p = L.sel, b = L.book; if (!p) return ""; if (!b) return '<div class="sub">Canlı fiyat alınıyor…</div>'; if (b.err) return `<div class="neg">Fiyat alınamadı: ${esc(b.err)}</div>`;
  const f = v => PA.num(v, v < 10 ? 6 : 2);
  return `<div class="grid g4"><div class="stat"><div class="k">Alış (bid)</div><div class="v sm">${f(b.bid)}</div><div class="d">${esc(p.s1)} / ${esc(p.s0)}</div></div><div class="stat"><div class="k">Satış (ask)</div><div class="v sm">${f(b.ask)}</div></div>
    <div class="stat"><div class="k">Fark</div><div class="v sm">${PA.num(b.spr, 2)} bps</div></div><div class="stat"><div class="k">Havuzdaki token</div><div class="v sm">${PA.num(b.t0, 2)} ${esc(p.s0)}</div><div class="d">${PA.num(b.t1, 2)} ${esc(p.s1)}</div></div></div>
    <div class="grid g2 mt"><div><b class="neg">Satış derinliği</b><table class="compact"><tr><th class="r">Fiyat</th><th class="r">Birikimli ${esc(p.s0)}</th><th class="r">Etki</th></tr>${b.asks.map(r => `<tr><td class="r">${f(r.p)}</td><td class="r">${PA.num(r.v, 2)}</td><td class="r">%${PA.num(r.imp, 3)}</td></tr>`).join("")}</table></div>
    <div><b class="pos">Alış derinliği</b><table class="compact"><tr><th class="r">Fiyat</th><th class="r">Birikimli ${esc(p.s0)}</th><th class="r">Etki</th></tr>${b.bids.map(r => `<tr><td class="r">${f(r.p)}</td><td class="r">${PA.num(r.v, 2)}</td><td class="r">%${PA.num(r.imp, 3)}</td></tr>`).join("")}</table></div></div>
    <div class="sub">5 sn'de bir yenilenir · ${new Date(b.at).toLocaleTimeString("tr-TR")} · <a href="https://app.metric.xyz/pool/${p.chainId}/${p.pool}" target="_blank" rel="noopener">Metric'te aç</a></div>`;
}

/* ---------- cüzdan sorgusu: Ethereum'daki Metric swap hacmi ---------- */
const ADDERS = ["0xffc65b3bef0544b2dbfa40deea02c61f60397958", "0x49a0dcb8dbd304b80aa475026cc558d4bae54382", "0x06cb6c245cd9219262442a7730d9484b3cfdd901"];
async function walletVol(addr, pages = 10, days = 120) {
  const poolSet = new Set(M.metricData?.poolAddrs?.["1"] || []); const set = new Set([...poolSet, ROUTER, ...ADDERS]); const a = addr.toLowerCase();
  const rows = []; let next = ""; const since = Date.now() - days * 864e5;
  for (let k = 0; k < pages; k++) { const d = await Promise.race([PA.getJSON(`https://eth.blockscout.com/api/v2/addresses/${addr}/token-transfers${next}`), new Promise(r => setTimeout(() => r(null), 12000))]); if (!d) break;
    for (const t of d.items || []) { const ts = Date.parse(t.timestamp); if (ts < since) { k = 99; break; } const fr = t.from?.hash?.toLowerCase(), to = t.to?.hash?.toLowerCase();
      if (!((fr === a && set.has(to)) || (to === a && set.has(fr)))) continue; const dec = +t.total?.decimals || 18; const amt = +t.total?.value / 10 ** dec; const pr = +t.token?.exchange_rate || (/USD/.test(t.token?.symbol || "") ? 1 : 0);
      rows.push({ t: ts, tx: t.transaction_hash, sym: t.token?.symbol, amt, usd: pr ? amt * pr : null, dir: fr === a ? "out" : "in", cp: fr === a ? to : fr }); }
    if (!d.next_page_params) break; next = "?" + new URLSearchParams(d.next_page_params).toString(); }
  const byTx = {}; for (const r of rows) { const x = byTx[r.tx] = byTx[r.tx] || { t: r.t, out: 0, in: 0, legs: [], pool: null }; x.legs.push(r); if (r.usd) x[r.dir] += r.usd; if (poolSet.has(r.cp)) x.pool = r.cp; }
  const txs = Object.entries(byTx).map(([tx, x]) => { const dirs = new Set(x.legs.map(l => l.dir)); const kind = dirs.size === 2 ? "swap" : dirs.has("out") ? "lpAdd" : "lpRemove";
    return { tx, t: x.t, kind, pool: x.pool, usd: kind === "swap" ? Math.max(x.out, x.in) : x.out + x.in, legs: x.legs }; }).sort((a, b) => b.t - a.t);
  const swaps = txs.filter(x => x.kind === "swap");
  const weeks = {}; for (const s2 of swaps) { const k = isoD(weekEnd(s2.t)); weeks[k] = (weeks[k] || 0) + s2.usd; }
  const lp = {}; for (const x of txs.slice().reverse()) { if (x.kind === "swap" || !x.pool) continue; const q = lp[x.pool] = lp[x.pool] || { net: 0, adds: 0, rems: 0, first: x.t, last: x.t };
    if (x.kind === "lpAdd") { q.net += x.usd; q.adds++; } else { q.net -= x.usd; q.rems++; } q.last = x.t; }
  return { swaps, weeks, txs, lp };
}
async function lb(addr) { // topluluk sıralama sitesi (metric-lb-gilt.vercel.app; gecikmeli olabilir)
  /* sıralama sitesinin adresi günlük piyasa dosyasında: sekme dosyadan önce açılırsa yüklenmesini bekle (en fazla 30 sn) */
  for (let i = 0; i < 60 && !PA.M?.markets?.metric?.leaderboard; i++) await new Promise(r => setTimeout(r, 500));
  for (let k = 0; k < 2; k++) { try { const r = await PA.metricWallet?.(addr, k > 0); if (r) return r; } catch { } await new Promise(r => setTimeout(r, 3000)); }
  return null;
}
/* sıralama verisi boş kaldıysa ya da 10 dk'dan eskiyse yalnızca onu tazele (zincir taraması yeniden başlamaz) */
setInterval(async () => { if (document.hidden) return; for (const w of ST().wallets) { const q = L.q[w.address]; if (q?.loading || (q?.r && Date.now() - (q.at || 0) < 10 * 60e3)) continue;
  const r = await lb(w.address); if (r) { L.q[w.address] = { ...(q || {}), r, at: Date.now() }; if (!$("#t-metric")?.hidden) { render(); renderLp(); } } } }, 60e3);
function weekVols() { // haftalık swap hacmi (tüm cüzdanlar, tüm zincirler) → puan tahmini için
  const wv = {}; for (const [k, st] of Object.entries(LP)) { if (!ST().wallets.some(w => k.startsWith(w.address))) continue; for (const x of st.swaps || []) { const e = isoD(weekEnd(x.t)); wv[e] = (wv[e] || 0) + (x.usd || 0); } }
  L.weekVol = wv;
}
async function ready() { for (let i = 0; i < 40 && !(L.live && F.pmap); i++) { if (!L.busy && !L.live) live(); await new Promise(r => setTimeout(r, 500)); } if (!F.pmap) feedMap(); }
async function query(addr) {
  addr = (addr || "").trim().toLowerCase(); if (!/^0x[0-9a-f]{40}$/.test(addr)) { PA.toast?.("Geçerli bir EVM adresi gir (0x…)"); return; }
  L.q[addr] = { loading: true }; render(); apiPositions(addr, true).then(() => renderLp()).catch(() => { });
  const r = await lb(addr); L.q[addr] = { r, at: Date.now() }; render();
  await ready();
  if (!L.lpBusy) { L.lpBusy = true; try { await walletScan(addr); await posValue(addr); await posFlow(addr); } catch { } L.lpBusy = false; }
  weekVols(); ST().weeks.forEach(w => { if (w.est) w.pts = estWeek(w.end); }); syncWeeks(); render();
}

/* ---------- canlı işlem akışı (metricscan benzeri): zincir üstü Swap olayları ----------
   Swap(sender indexed, recipient indexed, details, amountDeltas, platformFees); amountDeltas = [yüksek 128 bit token0 | düşük 128 bit token1],
   havuz açısından işaretli (havuza giren +). Ethereum: Blockscout RPC (konu filtresi, tüm havuzlar); Robinhood: resmi RPC;
   BNB: publicnode (istek başına en fazla 10 havuz → hacimce en büyük 20 havuz). */
const SWAP = "0x9734819749a91fc3be03ea83205f924ee08479bd3f0da48efc91d94d050cac1e";
// maxAddr: istek başına havuz adresi sınırı (0 = adres filtresi gerekmiyor); span: istek başına blok sınırı; bt: blok süresi (sn)
const CH = { 1: { name: "Ethereum", rpc: ["https://ethereum-rpc.publicnode.com"], ex: "https://etherscan.io", every: 12e3, maxAddr: 10, span: 50000, bt: 12 },
  56: { name: "BNB", rpc: ["https://bsc-rpc.publicnode.com", "https://bsc.drpc.org", "https://1rpc.io/bnb", "https://bsc-dataseed.bnbchain.org"], ex: "https://bscscan.com", every: 4e3, maxAddr: 10, span: 10000, bt: 0.45, feedTop: 30 },
  4663: { name: "Robinhood", rpc: ["https://rpc.mainnet.chain.robinhood.com"], ex: "https://robinhoodchain.blockscout.com", every: 4e3, maxAddr: 500, span: 100000, bt: 0.111 } };
/* Kullanıcının kendi (ücretsiz anahtarlı) BNB RPC adresi: yalnızca bu cihazda (localStorage "pa-mt-bnbrpc"), yedeğe/depoya girmez.
   Anahtarsız ücretsiz BNB sunucuları geçmiş kayıt vermiyor (2026-11-30 testi: publicnode birkaç saat, drpc/1rpc/dataseed limit, ankr anahtar istiyor). */
const BK = "pa-mt-bnbrpc"; const myRpc = () => { try { const u = localStorage.getItem(BK) || ""; return /^https:\/\/[^\s"'<>]+$/.test(u) ? u : ""; } catch { return ""; } };
if (myRpc()) CH[56].rpc = [myRpc(), ...CH[56].rpc.filter(u => u !== myRpc())];
const F = PA.mtFeed = PA.mtFeed || { trades: [], last: {}, st: {}, min: 1000, ch: "all", busy: {}, seen: new Set() };
const s128 = x => x >= (1n << 127n) ? x - (1n << 128n) : x;
async function chainLogs(id, from, to, topics, addrs) { // adres sınırına ve blok aralığı sınırına göre böler
  const c = CH[id]; const out = []; const list = addrs || pools().filter(p => p.chainId === id).map(p => p.pool);
  if (id !== 1) { /* BNB/Robinhood: istekler 3'erli paralel (BNB'de istek başına 10 adres, 10.000 blok sınırı) */
    const qs = []; for (let a = from; a <= to; a += c.span) { const b = Math.min(to, a + c.span - 1); for (let i = 0; i < list.length; i += c.maxAddr) qs.push({ fromBlock: "0x" + a.toString(16), toBlock: "0x" + b.toString(16), address: list.slice(i, i + c.maxAddr), topics }); }
    const recent = (HEAD[id]?.n || 0) - Math.round((id === 56 ? 30 * 3600 : 1.5 * 86400) / c.bt);   /* BNB publicnode 2026-12-01 ölçümü: ≥24 sa geçmiş veriyor (48 sa boş) → 30 sa güvenli */ const hist = id === 56 && parseInt(qs[0]?.fromBlock || "0x0", 16) < recent ? await histRpc(id) : null;
    if (id === 56 && parseInt(qs[0]?.fromBlock || "0x0", 16) < recent && !hist) throw new Error("NOHIST");
    let k = 0; await Promise.all(Array.from({ length: Math.min(qs.length, id === 56 ? 3 : 2) }, async () => { while (k < qs.length) { const q = qs[k++]; out.push(...(await logsSplit(id, q, parseInt(q.toBlock, 16) < recent || id === 56 && myRpc() ? hist || myRpc() || null : null))); if (id === 56) await new Promise(r => setTimeout(r, 60)); } }));
    return out; }
  for (let a = from; a <= to; a += c.span) { const b = Math.min(to, a + c.span - 1);
    for (let i = 0; i < list.length; i += c.maxAddr) { const q = { fromBlock: "0x" + a.toString(16), toBlock: "0x" + b.toString(16), address: list.slice(i, i + c.maxAddr), topics };
      try { out.push(...(await crpc(id, "eth_getLogs", [q]) || [])); }
      catch (e) { if (id !== 1 || !/archive|personal token|range/i.test(e.message)) throw e; // Ethereum geçmişi: Blockscout (tek adres/istek)
        for (const ad of q.address) { let tries = 0; while (true) { try { const j = await fetch("https://eth.blockscout.com/api/eth-rpc", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getLogs", params: [{ ...q, address: ad }] }) }).then(r => r.json());
              if (j.error) throw new Error(j.error.message); out.push(...(j.result || [])); break; } catch (e2) { if (++tries > 3) throw e2; await new Promise(r => setTimeout(r, 1500 * tries)); } } await new Promise(r => setTimeout(r, 250)); } } } }
  return out;
}
/* BNB: ücretsiz publicnode yalnızca son ~2,5 günün kayıtlarını veriyor (eskisi için hata vermeden boş döner).
   Yedek sunucular, en hacimli havuzda 10 gün önceki bir aralıkla yoklanır; kayıt döndüren ilk sunucu geçmiş için kullanılır (1 gün hatırlanır). */
const HK = "pa-mt-hist";
async function histRpc(id) { const c = CH[id]; if (c.hist !== undefined && Date.now() - (c.histAt || 0) < 6 * 3600e3) return c.hist;
  try { const m = JSON.parse(localStorage.getItem(HK) || "{}")[id]; if (m && Date.now() - m.at < 864e5 && c.rpc.includes(m.u) && (!myRpc() || m.u === myRpc())) { c.hist = m.u; c.histAt = m.at; return c.hist; } } catch { }
  const busy = pools().filter(p => p.chainId === id).sort((a, b) => b.vol24 - a.vol24).slice(0, 10).map(p => p.pool); const head = HEAD[id]?.n || await headOf(id);
  const a = head - Math.round(10 * 86400 / c.bt); let found = null;
  for (const u of [...new Set([myRpc(), ...c.rpc].filter(Boolean))]) { try { const r = await crpc(id, "eth_getLogs", [{ fromBlock: "0x" + a.toString(16), toBlock: "0x" + (a + 1500).toString(16), address: busy, topics: [SWAP] }], u); if (r?.length) { found = u; break; } } catch { } }
  c.hist = found; c.histAt = Date.now(); if (found) try { const m = JSON.parse(localStorage.getItem(HK) || "{}"); m[id] = { u: found, at: Date.now() }; localStorage.setItem(HK, JSON.stringify(m)); } catch { }
  return found; }
async function logsSplit(id, q, only, depth = 0) {   /* sunucunun blok aralığı sınırı küçükse aralığı ikiye bölerek dene */
  try { return await crpc(id, "eth_getLogs", [q], only) || []; }
  catch (e) { const a = parseInt(q.fromBlock, 16), b = parseInt(q.toBlock, 16); if (depth > 4 || b - a < 50 || !/range|limit|exceed|too many|large|block/i.test(e.message || "")) throw e;
    const m = Math.floor((a + b) / 2); return [...await logsSplit(id, { ...q, toBlock: "0x" + m.toString(16) }, only, depth + 1), ...await logsSplit(id, { ...q, fromBlock: "0x" + (m + 1).toString(16) }, only, depth + 1)]; } }
async function crpc(id, method, params, only) { let err; const L2 = only ? [only] : CH[id].rpc, s0 = only ? 0 : CH[id].ok || 0; for (const u of [...L2.slice(s0), ...L2.slice(0, s0)]) for (let k = 0; k < (L2.length > 1 ? 2 : 3); k++) { if (k) await new Promise(r => setTimeout(r, 1200 * k)); try { const j = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then(r => r.json()); if (j.error) throw new Error(j.error.message); if (!only) CH[id].ok = L2.indexOf(u); return j.result; } catch (e) { err = e; if (!/429|many|rate|limit|fetch|network/i.test(e.message || "")) break; } } throw err; }
const HEAD = PA.mtHead = PA.mtHead || {}; // zincir başına son blok ve zaman damgası (log zamanını tahmin için)
const tsOf = (id, lg) => parseInt(lg.blockTimestamp || "0x0", 16) > 1.6e9 ? parseInt(lg.blockTimestamp, 16) * 1000 : HEAD[id] ? HEAD[id].t - (HEAD[id].n - parseInt(lg.blockNumber, 16)) * CH[id].bt * 1000 : Date.now();
async function headOf(id) { const b = await crpc(id, "eth_getBlockByNumber", ["latest", false]); HEAD[id] = { n: parseInt(b.number, 16), t: parseInt(b.timestamp, 16) * 1000, at: Date.now() };
  if (!CH[id].btOk) { CH[id].btOk = 1; try { const o = await crpc(id, "eth_getBlockByNumber", ["0x" + (HEAD[id].n - 100000).toString(16), false]);   /* blok süresini zincirden ölç (ağ güncellemeleriyle değişiyor) */
    const bt = (HEAD[id].t / 1000 - parseInt(o.timestamp, 16)) / 100000; if (bt > 0.02 && bt < 60) CH[id].bt = bt; } catch { CH[id].btOk = 0; } }
  return HEAD[id].n; }
function decode(id, lg) {
  const pmap = F.pmap || {}; const p = pmap[lg.address.toLowerCase()]; if (!p) return null;
  const d = lg.data.slice(2); const deltas = BigInt("0x" + d.slice(64, 128)); const a0 = s128(deltas >> 128n), a1 = s128(deltas & ((1n << 128n) - 1n));
  const n0 = Number(a0) / 10 ** (+p.d0 || 18), n1 = Number(a1) / 10 ** (+p.d1 || 18);
  const usd = p.px1 ? Math.abs(n1) * p.px1 : p.px0 ? Math.abs(n0) * p.px0 : null;
  const trader = lg.topics[2] ? "0x" + lg.topics[2].slice(26) : null;
  return { id: lg.transactionHash + ":" + parseInt(lg.logIndex, 16), chain: id, pair: p.pair, s0: p.s0, s1: p.s1, pool: p.pool, buy: a0 < 0n, base: Math.abs(n0), quote: Math.abs(n1),
    px: n0 ? Math.abs(n1 / n0) : null, usd, trader, tx: lg.transactionHash, t: tsOf(id, lg), block: parseInt(lg.blockNumber, 16) };
}
async function pullChain(id) {
  if (F.busy[id]) return; F.busy[id] = true; const c = CH[id];
  try { const head = (await headOf(id)) - (id === 4663 ? 3 : 0);
    const seed = Math.round(30 * 60 / c.bt); let from = F.last[id] ? F.last[id] + 1 : head - seed; if (head - from > seed) from = head - seed;
    if (from <= head) { const addrs = c.feedTop ? pools().filter(p => p.chainId === id).sort((a, b) => b.vol24 - a.vol24).slice(0, c.feedTop).map(p => p.pool) : null;
      const logs = await chainLogs(id, from, head, [SWAP], addrs);
      const mine = new Set(ST().wallets.map(w => w.address)); const fresh = [];
      for (const lg of logs) { const r = decode(id, lg); if (!r || F.seen.has(r.id)) continue; F.seen.add(r.id); fresh.push(r);
        if (F.last[id] && r.trader && mine.has(r.trader)) PA.notify?.("mt-my-" + r.id, `Metric: senin işlemin ${r.buy ? "alış" : "satış"}`, `${r.pair} · ${PA.big(r.usd)}`, 48);
        if (F.last[id] && r.usd >= (W.whale || 250000)) PA.notify?.("mt-whale-" + r.id, `Metric balina işlemi ${PA.big(r.usd)}`, `${c.name} · ${r.pair} · ${r.buy ? "alış" : "satış"}`, 1); }
      F.trades.push(...fresh); F.trades.sort((a, b) => b.t - a.t || b.block - a.block);
      F.last[id] = head; { const cnt = {}; F.trades = F.trades.filter(t => (cnt[t.chain] = (cnt[t.chain] || 0) + 1) <= (t.chain === 56 ? 1500 : 800)); } if (F.seen.size > 8000) F.seen = new Set(F.trades.map(t => t.id)); }
    F.st[id] = "canlı"; F.fail = F.fail || {}; F.fail[id] = 0;
  } catch (e) { F.fail = F.fail || {}; F.fail[id] = (F.fail[id] || 0) + 1; if (F.fail[id] >= 3 || !F.st[id]) F.st[id] = "yeniden bağlanıyor"; F.err = F.err || {}; F.err[id] = e.message;
    if (F.fail[id] >= 2 && CH[id].rpc.length > 1) CH[id].ok = ((CH[id].ok || 0) + 1) % CH[id].rpc.length; }
  F.busy[id] = false; feedSoon(F.trades.length + "|" + (F.trades[0]?.id || "") + "|" + Object.values(F.st).join());
}
/* akış tablosu: yalnızca yeni işlem / durum değişince ve en fazla 2 sn'de bir yeniden çizilir (telefonda takılmasın) */
let fdSig = "", fdT = 0, fdAt = 0;
function feedSoon(sig) { if (sig === fdSig) return; fdSig = sig; if (fdT) return; const w = Math.max(0, 2000 - (Date.now() - fdAt)); fdT = setTimeout(() => { fdT = 0; fdAt = Date.now(); feedDraw(); }, w); }
function feedStart() {
  if (F.timers) return; F.timers = Object.entries(CH).map(([id, c]) => setInterval(() => { if (!document.hidden && !$("#t-metric")?.hidden) pullChain(+id); }, c.every));
  for (const id of Object.keys(CH)) pullChain(+id);
}
function feedMap() { const m = {}; for (const p of pools()) m[p.pool.toLowerCase()] = p; F.pmap = m; }
/* canlı ışığı: yeşil (taze), sarı (gecikmeli), kırmızı (kopuk) — yaş sn cinsinden */
const dot = (age, warn = 30, off = 120) => `<span class="livedot${age == null || age > off ? " off" : age > warn ? " warn" : ""}" title="${age == null ? "veri yok" : Math.round(age) + " sn önce"}"></span>`;
const chainAge = () => { const a = Object.keys(CH).map(id => HEAD[id] ? (Date.now() - HEAD[id].t) / 1000 : null).filter(x => x != null); return a.length ? Math.max(...a) : null; };
setInterval(() => { if (document.hidden || $("#t-metric")?.hidden) return; const ca = chainAge();   /* başlıklardaki ışıklar 3 sn'de bir */
  for (const [id, age] of [["mtDotMine", ca], ["mtDotLp", ca == null ? null : Math.max(ca, (Date.now() - Math.max(0, ...Object.values(AP).map(x => x.at || 0))) / 1000)], ["mtDotFeed", ca], ["mtDotProto", L.live ? (Date.now() - L.live.at) / 1000 : null]]) { const e = document.getElementById(id); if (e) e.outerHTML = dot(age, id === "mtDotProto" ? 45 : 30, id === "mtDotProto" ? 180 : 120).replace('class="livedot', `id="${id}" class="livedot`); } }, 3e3);
/* senin işlemlerin: canlı akış (her blok) + cüzdan taraması (tüm havuzlar, 20 sn), tekilleştirilmiş */
function myTrades() { const ws = ST().wallets.map(w => w.address), seen = new Set(), out = [];
  for (const t of [...F.trades.filter(t => t.trader && ws.includes(t.trader)), ...ws.flatMap(a => walletStats(a).sw.map(x => ({ ...x, trader: a })))]) { const k = t.id ? String(t.id).toLowerCase() : String(t.tx || "").toLowerCase() + "|" + Math.round(t.usd || 0); if (seen.has(k)) continue; seen.add(k); out.push(t); }
  return out.sort((a, b) => b.t - a.t); }
/* sayfanın en üstündeki "Benim işlemlerim · canlı" kartı */
function mineDraw(all) {
  const el = $("#mtMine"); if (!el) return; all = all || myTrades(); const now = Date.now();
  const sum = ms => { const a = all.filter(t => now - t.t < ms); return [a.length, a.reduce((s2, t) => s2 + (t.usd || 0), 0)]; };
  const [n1, v1] = sum(3600e3), [n24, v24] = sum(864e5), [n7, v7] = sum(7 * 864e5);
  const blk = Object.entries(CH).map(([id, c]) => `${c.name} ${HEAD[id] ? Math.max(0, Math.round((now - HEAD[id].t) / 1000)) + " sn" : "—"}`).join(" · ");
  const at = $("#mtMineAt"); if (at) at.textContent = `güncellendi ${new Date().toLocaleTimeString("tr-TR")} UTC+3 · son blok: ${blk}`;
  el.innerHTML = !ST().wallets.length ? '<p class="sub">Aşağıdaki "Metric cüzdanlarım" bölümünden cüzdan adresini ekle; işlemlerin burada anında görünür.</p>' : `
    <div class="grid g4"><div class="stat"><div class="k">Son işlemin</div><div class="v sm">${all[0] ? (() => { const m = Math.round((now - all[0].t) / 60e3); return m < 1 ? "az önce" : m < 60 ? m + " dk önce" : m < 1440 ? Math.round(m / 60) + " sa önce" : Math.round(m / 1440) + " gün önce"; })() : "—"}</div><div class="d">${all[0] ? esc(all[0].pair || "") + " · " + CH[all[0].chain]?.name : "henüz yakalanmadı"}</div></div>
      <div class="stat"><div class="k">Son 1 saat</div><div class="v sm">${PA.big(v1)}</div><div class="d">${n1} işlem</div></div>
      <div class="stat"><div class="k">Son 24 saat</div><div class="v sm">${PA.big(v24)}</div><div class="d">${n24} işlem</div></div>
      <div class="stat"><div class="k">Son 7 gün (zincirden)</div><div class="v sm">${PA.big(v7)}</div><div class="d">${n7} işlem · BNB'de ~1 güne kadar</div></div></div>
    <div class="scroll mt" style="max-height:360px;overflow:auto"><table class="compact" style="min-width:520px"><tr><th>Zaman (UTC+3)</th><th>Zincir</th><th>Havuz</th><th>Yön</th><th class="r">Tutar</th><th></th></tr>
      ${[...all, ...(L.lpEv || [])].sort((a, b) => b.t - a.t).slice(0, 50).map(t => `<tr${now - t.t < 600e3 ? ' style="background:rgba(37,99,235,.12)"' : ""}><td class="sub">${new Date(t.t).toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td><td class="sub">${CH[t.chain]?.name || ""}</td><td><b>${esc(t.pair || "")}</b></td>
        <td>${t.k ? `<span class="pill" style="background:${KIND[t.k][1]}22;color:${KIND[t.k][1]}">${KIND[t.k][0]}</span> <span class="sub">bölme ${t.bins?.[0]}…${t.bins?.[1]}</span>` : `<span class="${t.buy ? "pos" : "neg"}">${t.buy ? "Al" : "Sat"} ${esc(t.s0 || "")}</span>`}</td><td class="r">${t.usd != null ? PA.big(t.usd) : ""}</td><td>${t.tx ? `<a href="${CH[t.chain]?.ex}/tx/${esc(t.tx)}" target="_blank" rel="noopener" class="sub">tx</a>` : ""}</td></tr>`).join("") || '<tr><td colspan="6" class="sub">Cüzdan taranıyor… (ilk açılışta 1–2 dk)</td></tr>'}</table></div>
    <p class="sub">Yeni işlemin her blokta (BNB/Robinhood ~4 sn, Ethereum ~12 sn) canlı akıştan, küçük havuzlardakiler cüzdan taramasından ~20 sn içinde düşer. Son 10 dakikadakiler mavi.</p>`;
}
function feedDraw() {
  const el = $("#mtFeed"); if (!el) return; const now = Date.now();
  /* "Benim işlemlerim": canlı akıştaki senin işlemlerin + cüzdan taramasından (tüm havuzlar, 20 sn'de bir) gelenler, tekilleştirilmiş */
  const myAll = myTrades(); mineDraw(myAll); F.me = false;
  const tr = (F.me ? myAll : F.trades).filter(t => (F.ch === "all" || t.chain === +F.ch) && (F.me || (t.usd || 0) >= F.min));   /* kendi işlemlerinde tutar filtresi yok */
  const h1 = F.trades.filter(t => now - t.t < 3600e3); const vol = h1.reduce((s, t) => s + (t.usd || 0), 0);
  const byCh = {}; for (const t of h1) { const c = byCh[t.chain] = byCh[t.chain] || { n: 0, v: 0 }; c.n++; c.v += t.usd || 0; }
  const byTr = {}; for (const t of F.trades) if (t.trader) { const x = byTr[t.trader] = byTr[t.trader] || { n: 0, v: 0, ch: t.chain }; x.n++; x.v += t.usd || 0; }
  const byPool = {}; for (const t of h1) { const x = byPool[t.pair + "|" + t.chain] = byPool[t.pair + "|" + t.chain] || { n: 0, v: 0 }; x.n++; x.v += t.usd || 0; }
  const mine = new Set(ST().wallets.map(w => w.address));
  const lastT = id => F.trades.find(t => t.chain === +id)?.t;
  el.innerHTML = `<div class="sub">${Object.entries(CH).map(([id, c]) => `${c.name}: <b class="${F.st[id] === "canlı" ? "pos" : "neg"}" title="${esc(F.st[id] === "canlı" ? "" : F.err?.[id] || "")}">${F.st[id] || "bağlanıyor"}</b>${c.rpc.length > 1 && F.st[id] === "canlı" ? ` <span class="sub">(${esc(new URL(c.rpc[c.ok || 0]).hostname.split(".").slice(-2, -1)[0])})</span>` : ""}${HEAD[id] ? ` <span class="sub">(blok ${Math.max(0, Math.round((Date.now() - HEAD[id].t) / 1000))} sn önce${lastT(id) ? ", son işlem " + Math.max(0, Math.round((Date.now() - lastT(id)) / 1000)) + " sn" : ""})</span>` : ""}`).join(" · ")} · son 30 dk + canlı, ${F.trades.length} işlem</div>
    <div class="grid g4 mt"><div class="stat"><div class="k">Son 1 saat işlem</div><div class="v sm">${h1.length}</div><div class="d">${Object.entries(byCh).map(([k, c]) => CH[k].name + " " + c.n).join(" · ")}</div></div>
      <div class="stat"><div class="k">Son 1 saat hacim</div><div class="v sm">${PA.big(vol)}</div><div class="d">yakalanan işlemlerden</div></div>
      <div class="stat"><div class="k">En büyük işlem</div><div class="v sm">${F.trades.length ? PA.big(Math.max(...F.trades.map(t => t.usd || 0))) : "—"}</div></div>
      <div class="stat"><div class="k">Aktif cüzdan</div><div class="v sm">${Object.keys(byTr).length}</div><div class="d">yakalanan işlemlerde</div></div>
</div>
    <div class="flex mt" style="flex-wrap:wrap;gap:6px"><div class="seg seg-sm">${[["all", "Tümü"], ["1", "Ethereum"], ["56", "BNB"], ["4663", "Robinhood"]].map(([k, l]) => `<button data-mtfc="${k}" class="${F.ch === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="seg seg-sm">${[[0, "Tümü"], [1000, "≥1 Bin $"], [10000, "≥10 Bin $"], [100000, "≥100 Bin $"]].map(([v, l]) => `<button data-mtfm="${v}" class="${F.min === v ? "on" : ""}">${l}</button>`).join("")}</div></div>
    <div class="mt" style="max-height:520px;overflow:auto"><table class="compact" style="min-width:560px"><tr><th>Zaman</th><th>Zincir</th><th>Havuz</th><th>Yön</th><th class="r">Miktar</th><th class="r">Fiyat</th><th class="r">Tutar</th><th>Cüzdan</th></tr>
    ${tr.slice(0, 80).map(t => `<tr style="${mine.has(t.trader) ? "background:rgba(37,99,235,.12)" : (t.usd || 0) >= 100000 ? "background:rgba(234,179,8,.12)" : ""}"><td class="sub">${new Date(t.t).toLocaleTimeString("tr-TR")}</td><td class="sub">${CH[t.chain].name}</td><td><b>${esc(t.pair)}</b></td>
      <td class="${t.buy ? "pos" : "neg"}">${t.buy ? "Al" : "Sat"} ${esc(t.s0)}</td><td class="r">${PA.num(t.base, t.base < 10 ? 4 : 2)}</td><td class="r">${t.px ? PA.num(t.px, t.px < 10 ? 5 : 2) : "—"}</td>
      <td class="r"><a href="${CH[t.chain].ex}/tx/${esc(t.tx)}" target="_blank" rel="noopener">${t.usd != null ? PA.big(t.usd) : "—"}</a></td>
      <td>${t.trader ? `<a href="${CH[t.chain].ex}/address/${esc(t.trader)}" target="_blank" rel="noopener" class="sub">${mine.has(t.trader) ? "<b>sen</b>" : esc(t.trader.slice(0, 6) + "…" + t.trader.slice(-4))}</a>` : "—"}</td></tr>`).join("") || '<tr><td colspan="8" class="sub">İşlem bekleniyor…</td></tr>'}</table></div>
    <div class="grid g2 mt"><div><h3>Son 1 saatin en hareketli havuzları</h3><table class="compact"><tr><th>Havuz</th><th class="r">İşlem</th><th class="r">Hacim</th></tr>${Object.entries(byPool).sort((a, b) => b[1].v - a[1].v).slice(0, 8).map(([k, x]) => { const [pr, ch] = k.split("|"); return `<tr><td><b>${esc(pr)}</b> <span class="sub">${CH[ch].name}</span></td><td class="r">${x.n}</td><td class="r">${PA.big(x.v)}</td></tr>`; }).join("")}</table></div>
      <div><h3>En aktif cüzdanlar (yakalanan)</h3><table class="compact"><tr><th>Cüzdan</th><th class="r">İşlem</th><th class="r">Hacim</th></tr>${Object.entries(byTr).sort((a, b) => b[1].v - a[1].v).slice(0, 8).map(([a, x]) => `<tr><td><a href="#" data-mtqa="${esc(a)}" class="sub">${mine.has(a) ? "<b>sen</b>" : esc(a.slice(0, 6) + "…" + a.slice(-4))}</a> <span class="sub">${CH[x.ch].name}</span></td><td class="r">${x.n}</td><td class="r">${PA.big(x.v)}</td></tr>`).join("")}</table></div></div>
    <p class="sub">Açılışta son 30 dakika yüklenir, sonra her yeni blokta Metric havuzlarının Swap olayları okunur: Ethereum ~12 sn, BNB ~4 sn, Robinhood ~4 sn'de bir. Sarı satır ≥100 Bin $, mavi satır senin işlemin. BNB'de ücretsiz RPC sınırı yüzünden yalnızca hacimce en büyük 30 havuz izlenir (BNB hacminin büyük kısmı). Tutar, havuzun güncel token fiyatıyla hesaplanır. Bir cüzdana dokununca Metric cüzdan sorgusuna eklenir.</p>`;
}

/* ---------- cüzdanların: üç zincirde swaplar ve LP pozisyonları (zincir üstü, canlı) ----------
   LiquidityAdded/Removed(provider, salt, int256[] bins, (int256,int256)[] deltas, uint256[] shares) ve Swap(sender, recipient=cüzdan) olayları
   cüzdan adresine göre taranır. İlk tarama son 14 gün (yeniden eskiye), sonra her dakika yeni bloklar, arka planda Metric'in başlangıcına (15 Eki) kadar geri.
   Değer: DataProvider positionBinShares / binTotalShares / binState; aralık: havuzun aktif bölmesi (slot0) bölmelerinin içinde mi.
   LP hacmi: BinSwapped olaylarından senin bölmelerinden geçen hacim × payın, LP ücreti. */
const DP = "0x83d66c5934b1525ee82e6e772c76c7acc778bbb7";
const EV_ADD = "0xa55772434bee2a347743b1e8086fa44bac69a060e124ec92ab6b9cc7fc5268af", EV_REM = "0xf53d04bdbda6d88dd536895ec533833d3e09d0cbe2474fae32a368c5f83fc610";
const EV_BIN = "0xcad09799f755048f0fd388c6b2fcc8e0cebefd15756c6903522cc2a95f661f70";
const START = Date.parse("2026-10-14T00:00:00Z");
const LKEY = "pa-metric-lp2"; const LP = PA.mtLp = PA.mtLp || (() => { try { return JSON.parse(localStorage.getItem(LKEY) || "{}"); } catch { return {}; } })();
const lsave = () => { try { localStorage.setItem(LKEY, JSON.stringify(LP)); } catch { } };
for (const st of Object.values(LP)) if (st && st.err === "NOHIST") { st.err = null; st.noHist = true; }   /* eski sürümün kaydettiği "NOHIST" hatası: hata değil, BNB geçmiş sınırı */
const W256 = x => (BigInt.asUintN(256, BigInt(x))).toString(16).padStart(64, "0");
const AD = a => a.toLowerCase().replace(/^0x/, "").padStart(64, "0");
const sInt = h => BigInt.asIntN(256, BigInt("0x" + (h || "0")));
function arr(data, offWord) { const d = data.slice(2); const off = Number(BigInt("0x" + d.slice(offWord * 64, offWord * 64 + 64))) * 2; const n = Number(BigInt("0x" + d.slice(off, off + 64))); const out = []; for (let i = 0; i < n; i++) out.push(d.slice(off + 64 + i * 64, off + 128 + i * 64)); return out; }
async function callBatch(id, calls) {
  try { const body = calls.map((c, i) => ({ jsonrpc: "2.0", id: i, method: "eth_call", params: [{ to: DP, data: c }, "latest"] }));
    const r = await fetch(CH[id].rpc[CH[id].ok || 0], { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(x => x.json());
    if (Array.isArray(r)) { const m = {}; for (const x of r) m[x.id] = x.result; return calls.map((_, i) => m[i]); } } catch { }
  const out = []; for (const c of calls) out.push(await crpc(id, "eth_call", [{ to: DP, data: c }, "latest"]).catch(() => null)); return out;
}
const day = t => new Date(t).toISOString().slice(0, 10);
const stOf = (w, id) => { const k = w.toLowerCase() + "@" + id; return LP[k] = LP[k] || { hi: 0, lo: 0, pos: {}, swaps: [] }; };
function applyLogs(st, id, logs, w) {
  for (const lg of logs) {
    if (lg.topics[0] === SWAP) { const r = decode(id, lg); if (r && !st.swaps.some(x => x.id === r.id)) st.swaps.push({ id: r.id, t: r.t, pair: r.pair, s0: r.s0, buy: r.buy, usd: r.usd, base: r.base, tx: r.tx, chain: id }); continue; }
    const pool = lg.address.toLowerCase(); const salt = lg.topics[2]; const k = pool + "|" + salt; const add = lg.topics[0] === EV_ADD;
    const bins = arr(lg.data, 0).map(h => Number(sInt(h))); const sh = arr(lg.data, 2).map(h => BigInt("0x" + h));
    const q = st.pos[k] = st.pos[k] || { pool, salt, chain: id, bins: {}, t0: null, adds: 0, rems: 0, ev: [] }; const ts = tsOf(id, lg);
    if (q.ev.some(e => e.id === lg.transactionHash + lg.logIndex)) continue;
    bins.forEach((bn, j) => { const cur = BigInt(q.bins[bn] || "0"); q.bins[bn] = (add ? cur + sh[j] : cur - sh[j]).toString(); });
    if (add) { q.adds++; q.t0 = Math.min(q.t0 || ts, ts); } else q.rems++;
    q.ev.push({ id: lg.transactionHash + lg.logIndex, t: ts, add, bins: [Math.min(...bins), Math.max(...bins)], tx: lg.transactionHash });
  }
}
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
async function poolsOf(w, id, from, to) { // cüzdanın bu aralıkta token alıp verdiği Metric havuzları
  const ps = pools().filter(p => p.chainId === id); if (CH[id].maxAddr >= ps.length) return ps.map(p => p.pool);
  const set = new Map(ps.map(p => [p.pool.toLowerCase(), p.pool])); const freq = {};
  for (const p of ps) for (const t of [p.t0, p.t1]) if (t) freq[t] = (freq[t] || 0) + (p.vol24 || 0) + 1;
  const toks = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t]) => t); const wt = "0x" + AD(w); const hit = new Set();
  const logs = [...await chainLogs(id, from, to, [TRANSFER, wt], toks), ...await chainLogs(id, from, to, [TRANSFER, null, wt], toks)];
  for (const lg of logs) for (const tp of [lg.topics[1], lg.topics[2]]) { const a = "0x" + (tp || "").slice(26); if (set.has(a)) hit.add(set.get(a)); }
  return [...hit];
}
async function scanRange(w, id, from, to) {
  const st = stOf(w, id); const wt = "0x" + AD(w);
  const known = Object.values(st.pos).map(q => q.pool); const found = await poolsOf(w, id, from, to);
  const addrs = [...new Set([...found, ...known].map(a => a.toLowerCase()))];
  /* LP ekleme/çekme: tüm havuzlarda cüzdan adresine göre (tek taraflı, listede olmayan tokenla eklenen pozisyonlar da bulunur) */
  const lp = await chainLogs(id, from, to, [[EV_ADD, EV_REM], wt], pools().filter(p => p.chainId === id).map(p => p.pool.toLowerCase()));
  for (const lg of lp) if (!addrs.includes(lg.address.toLowerCase())) addrs.push(lg.address.toLowerCase());
  if (!addrs.length) { applyLogs(st, id, lp, w); return; } const sw = await chainLogs(id, from, to, [SWAP, null, wt], addrs);
  applyLogs(st, id, [...lp, ...sw], w);
}
/* Ethereum geçmişi: Blockscout cüzdan token transferleri (yeniden eskiye, sayfa sayfa) → Metric havuzu/yönlendiricisiyle olan işlemler →
   işlemin olayları (Swap, LiquidityAdded/Removed) okunur. Ücretsiz Ethereum RPC'leri eski bloklarda eth_getLogs vermiyor. */
const BS = "https://eth.blockscout.com/api/v2";
const bsLog = (l, ts) => ({ address: (l.address?.hash || l.address || "").toLowerCase(), topics: (l.topics || []).filter(Boolean).map(x => x.toLowerCase()), data: l.data || "0x",
  transactionHash: l.transaction_hash, logIndex: "0x" + (+l.index || 0).toString(16), blockNumber: "0x" + (+l.block_number || 0).toString(16), blockTimestamp: "0x" + Math.floor(Date.parse(l.block_timestamp || ts) / 1000).toString(16) });
async function ethScan(w, st) {
  const a = w.toLowerCase(), wt = "0x" + AD(a);
  const poolSet = new Set([...pools().filter(p => p.chainId === 1).map(p => p.pool.toLowerCase()), ...(M.metricData?.poolAddrs?.["1"] || []).map(x => x.toLowerCase())]);
  const touch = new Set([...poolSet, ROUTER, ...ADDERS]);
  const bs = st.bs = st.bs || { top: 0, next: null, done: false, q: [], seen: [] }; const seen = new Set(bs.seen);
  const page = async np => { const d = await Promise.race([PA.getJSON(`${BS}/addresses/${a}/token-transfers${np ? "?" + new URLSearchParams(np) : ""}`), new Promise((_, r) => setTimeout(() => r(new Error("Blockscout zaman aşımı")), 20000))]); return d; };
  const take = it => { const ts = Date.parse(it.timestamp); const fr = it.from?.hash?.toLowerCase(), to = it.to?.hash?.toLowerCase();
    if ((fr === a && touch.has(to)) || (to === a && touch.has(fr))) { const h = it.transaction_hash; if (!seen.has(h) && !bs.q.some(x => x.h === h)) bs.q.push({ h, ts: it.timestamp }); } return ts; };
  /* 1) yeni transferler (en üstten, daha önce görülen bloğa kadar) */
  let np = null, newest = 0;
  for (let k = 0; k < 6; k++) { const d = await page(np); let stop = false;
    for (const it of d.items || []) { const b = +it.block_number || 0; newest = Math.max(newest, b); if (bs.top && b <= bs.top) { stop = true; break; } take(it); }
    if (!bs.top && !bs.next) bs.next = d.next_page_params || null, bs.done = !d.next_page_params;   /* ilk açılış: geçmişe buradan devam */
    if (stop || !d.next_page_params) break; np = d.next_page_params; if (!bs.top) break; }
  if (newest) bs.top = Math.max(bs.top, newest);
  /* 2) geçmiş (Metric başlangıcına kadar, çağrı başına birkaç sayfa) */
  for (let k = 0; k < 6 && !bs.done && bs.next; k++) { const d = await page(bs.next); let old = false;
    for (const it of d.items || []) if (take(it) < START) { old = true; break; }
    const last = (d.items || []).slice(-1)[0]; if (last) bs.oldest = Date.parse(last.timestamp);
    bs.next = d.next_page_params || null; if (old || !bs.next) { bs.done = true; bs.oldest = START; } }
  /* 3) bulunan işlemlerin olayları (çağrı başına en fazla 40, 4'erli) */
  const todo = bs.q.splice(0, 40);
  for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(async x => {
    try { const d = await PA.getJSON(`${BS}/transactions/${x.h}/logs`);
      const logs = (d.items || []).map(l => bsLog(l, x.ts)).filter(l => poolSet.has(l.address) && ((l.topics[0] === SWAP && l.topics[2] === wt) || ((l.topics[0] === EV_ADD || l.topics[0] === EV_REM) && l.topics[1] === wt)));
      applyLogs(st, 1, logs, w); seen.add(x.h); } catch { bs.q.push(x); } }));
  bs.seen = [...seen].slice(-3000);
  const head = HEAD[1]?.n || await headOf(1); st.hi = head; st.lo = head;
  st.cover = Math.max(0, Date.now() - (bs.done ? START : bs.oldest || Date.now())); st.err = null;
  if (bs.q.length) st.pending = bs.q.length; else delete st.pending;
}
async function walletScan(w) { // yeni bloklar + geriye doğru doldurma (her çağrıda sınırlı)
  for (const id of Object.keys(CH).map(Number)) { const c = CH[id]; const st = stOf(w, id);
    if (id === 1) { try { await ethScan(w, st); } catch (e) { st.err = e.message; } st.swaps = st.swaps.sort((a, b) => b.t - a.t).slice(0, 2000); renderLp(); continue; }
    if (st.swaps?.some(x => x.t < 1.6e12)) st.swaps = st.swaps.filter(x => x.t >= 1.6e12);   /* sıfır zaman damgasıyla kaydedilmiş eski swaplar */
    if (st.v !== 3) { st.v = 3; st.hi = 0; st.lo = 0; st.err = null; st.swaps = []; st.pos = {}; }   /* v155: LP taraması tüm havuzlara genişledi; geçmiş bir kez yeniden taranır (bulunanlar korunur) */
    try { const head = (await headOf(id)) - (id === 4663 ? 3 : 0); const chunk = c.span * (id === 56 ? 8 : id === 4663 ? 4 : 2);
      if (!st.hi) { st.hi = head; st.lo = head + 1; }
      if (head > st.hi) {   /* uzun aradan sonra açılışta: BNB ücretsiz sunucusu ~1 günden eskisini vermez → ileri taramayı son 28 saatle sınırla (önceki kısım sıralama sitesinden) */
        const from = id === 56 && !myRpc() ? Math.max(st.hi + 1, head - Math.round(28 * 3600 / c.bt)) : st.hi + 1;
        try { await scanRange(w, id, from, head); } catch (e) { if (e.message !== "NOHIST") throw e; st.noHist = true; } st.hi = head; }
      const target = head - Math.round((Date.now() - START) / 1000 / c.bt);
      const minLo = head - Math.round(14 * 86400 / c.bt); // ilk 14 gün hızlı, sonrası arka planda
      let budget = st.lo > minLo ? 8 : 3;
      while (st.lo > target && budget-- > 0) { const a = Math.max(target, st.lo - chunk);
        try { await scanRange(w, id, a, st.lo - 1); } catch (e) { if (e.message !== "NOHIST") throw e; st.noHist = true; break; } st.noHist = false; st.lo = a; L.lpProg = { id, pct: Math.min(100, Math.round((head - st.lo) / (head - target) * 100)) }; renderLp(); }
      st.cover = Math.round((head - st.lo) * c.bt * 1000); st.err = null;
    } catch (e) { if (e.message === "NOHIST") { st.noHist = true; st.err = null; } else st.err = e.message; }
    st.swaps = st.swaps.sort((a, b) => b.t - a.t).slice(0, 2000); }
  L.lpProg = null; lsave();
}
async function posValue(w) {
  for (const id of Object.keys(CH).map(Number)) { const st = stOf(w, id);
    for (const q of Object.values(st.pos)) {
      const bins = Object.entries(q.bins).filter(([, v]) => BigInt(v) > 0n).map(([b]) => +b).sort((a, b) => a - b);
      const p = pools().find(x => x.pool.toLowerCase() === q.pool) || {}; q.pair = p.pair || q.pair; q.s0 = p.s0 || q.s0; q.s1 = p.s1 || q.s1;
      if (!bins.length) { q.open = false; continue; } q.open = true;
      const calls = ["0x614937d4" + AD(q.pool)];
      for (const bn of bins) calls.push("0x2875de46" + AD(q.pool) + AD(w) + W256(BigInt(q.salt)) + W256(bn), "0x7b06033b" + AD(q.pool) + W256(bn), "0x5d6dc217" + AD(q.pool) + W256(bn));
      const res = await callBatch(id, calls); const s0 = (res[0] || "").slice(2); if (!s0) continue; const cur = Number(sInt(s0.slice(64, 128))); q.cur = cur;
      /* zincirdeki payın tamamen sıfırsa pozisyon kapanmış demektir (çekme kaydı kaçmış olabilir): açık sayılmaz */
      if (bins.every((_, i) => res[1 + i * 3] != null) && bins.every((_, i) => BigInt(res[1 + i * 3] || "0x0") === 0n)) { q.open = false; q.usd = 0; q.inRange = null; continue; }
      const sc0 = 10 ** Math.max(0, 18 - (+p.d0 || 18)), sc1 = 10 ** Math.max(0, 18 - (+p.d1 || 18)); let t0 = 0, t1 = 0; const per = [];
      bins.forEach((bn, i) => { const my = BigInt(res[1 + i * 3] || "0x0"), tot = BigInt(res[2 + i * 3] || "0x0"), bs = (res[3 + i * 3] || "0x").slice(2);
        const b0 = Number(BigInt("0x" + (bs.slice(0, 64) || "0"))) / sc0 / 10 ** (+p.d0 || 18), b1 = Number(BigInt("0x" + (bs.slice(64, 128) || "0"))) / sc1 / 10 ** (+p.d1 || 18);
        const sh = tot > 0n ? Number(my * 1000000n / tot) / 1e6 : 0; t0 += b0 * sh; t1 += b1 * sh; per.push({ bin: bn, share: sh }); });
      q.amt0 = t0; q.amt1 = t1; q.per = per; q.usd = t0 * (p.px0 || 0) + t1 * (p.px1 || 0); q.lo = bins[0]; q.hi = bins[bins.length - 1];
      const inR = cur >= q.lo && cur <= q.hi; const was = q.inRange; q.inRange = inR; q.at = Date.now();
      if (was === true && !inR) PA.notify?.(`mt-oor-${q.pool}-${cur}`, `Metric LP aralık dışı: ${q.pair || "havuz"}`, `${CH[id].name} · aktif bölme ${cur}, senin bölmelerin ${q.lo}…${q.hi}. Likiditen işlem görmüyor (ücret ve muhtemelen puan kazanmaz).`, 2);
      if (was === false && inR) PA.notify?.(`mt-inr-${q.pool}-${cur}`, `Metric LP tekrar aralıkta: ${q.pair || "havuz"}`, `${CH[id].name} · aktif bölme ${cur}.`, 2);
    } }
  lsave();
}
async function posFlow(w) { // açık pozisyonların bölmelerinden geçen hacim ve LP ücreti, günlük kova
  for (const id of Object.keys(CH).map(Number)) { const st = stOf(w, id); const head = HEAD[id]?.n || await headOf(id); const c = CH[id];
    for (const q of Object.values(st.pos)) { if (!q.open || !q.per) continue; const p = pools().find(x => x.pool.toLowerCase() === q.pool) || {};
      const startT = Math.max(q.t0 || 0, Date.now() - 30 * 864e5); const fromB = q.flowLast ? q.flowLast + 1 : head - Math.round((Date.now() - startT) / 1000 / c.bt);
      if (q.fdv !== 2) { q.fd = {}; q.flowLast = 0; q.fdv = 2; }               /* v2: eski hatalı (aşırı büyük) LP hacmi kayıtlarını sil */
      const share = Object.fromEntries(q.per.map(x => [x.bin, Math.min(1, Math.max(0, +x.share || 0))])); q.fd = q.fd || {};
      let logs = []; try { logs = await chainLogs(id, Math.max(fromB, head - Math.round(30 * 86400 / c.bt)), head, [EV_BIN], [q.pool]); } catch { continue; }
      for (const lg of logs) { const d = lg.data.slice(2); const bn = Number(sInt(d.slice(0, 64))); const sh = share[bn]; if (!sh) continue;
        const dl = BigInt("0x" + d.slice(64, 128)); const d0 = Number(BigInt.asIntN(128, dl >> 128n)) / 10 ** (+p.d0 || 18), d1 = Number(BigInt.asIntN(128, dl & ((1n << 128n) - 1n))) / 10 ** (+p.d1 || 18);
        const fLp = Number(BigInt("0x" + d.slice(128, 192)) >> 128n); const in0 = d0 > 0;
        const usd = in0 ? Math.abs(d0) * (p.px0 || 0) : Math.abs(d1) * (p.px1 || 0); const fee = in0 ? fLp / 10 ** (+p.d0 || 18) * (p.px0 || 0) : fLp / 10 ** (+p.d1 || 18) * (p.px1 || 0);
        if (!isFinite(usd) || !isFinite(fee) || usd > 5e7 || fee > usd * 0.05) continue;   /* bozuk/yanlış ölçekli kayıt */
        const k = day(tsOf(id, lg)); const x = q.fd[k] = q.fd[k] || { n: 0, v: 0, f: 0 }; x.n++; x.v += usd * sh; x.f += fee * sh; }
      q.flowLast = head; } }
  lsave();
}
async function lpQuick() { for (const w of ST().wallets) apiPositions(w.address).then(() => renderLp()).catch(() => { }); if (L.qBusy) return;   /* değer okuma salt okunur: geçmiş taraması sürerken de çalışır */ L.qBusy = true; try { for (const w of ST().wallets) await posValue(w.address); } catch { } L.qBusy = false; renderLp(); }
async function lpAll() { if (L.lpBusy) return; L.lpBusy = true;
  try { await ready(); for (const w of ST().wallets) { await walletScan(w.address); await posValue(w.address); renderLp(); await posFlow(w.address); renderLp(); } } catch (e) { L.lpErr = e.message; }
  L.lpBusy = false; renderLp(); }
/* ---------- Metric'in kendi API'sinden LP pozisyonları (herkese açık, CORS açık; zincir geçmişi gerekmez) ----------
   GET /public/v1/evm/{zincir}/positions/{adres}: havuz, bölmeler/paylar, token miktarları, değer, ücret, APR, PnL, markout, zaman ağırlıklı sermaye. */
const AP = PA.mtApi = PA.mtApi || {};
async function apiPositions(addr, force) { const a = addr.toLowerCase(); if (!force && AP[a] && Date.now() - AP[a].at < 15e3) return AP[a];
  let ok = 0; const list = [];
  await Promise.all(Object.keys(CH).map(async id => { try { const d = await PA.getJSON(`${API}/evm/${id}/positions/${a}?contract_version=v1&fiat=USD&periods=24h,7d,30d,all`); ok++; for (const p of Array.isArray(d) ? d : []) list.push({ ...p, chain: +id }); } catch { } }));
  if (ok) AP[a] = { at: Date.now(), ok, list }; return AP[a]; }
const apiOk = a => !!AP[a.toLowerCase()]?.ok;
function apiPos(addr) { const a = addr.toLowerCase();
  return (AP[a]?.list || []).map(p => { const pl = pools().find(x => x.pool.toLowerCase() === String(p.poolAddress).toLowerCase()) || {}; const pf = p.performance || {};
    const bins = (p.bins || []).filter(b => { try { return BigInt(b.shares || "0") > 0n; } catch { return false; } }).map(b => +b.binIdx).sort((x, y) => x - y);
    const d0 = +pl.d0 || 18, d1 = +pl.d1 || 18; const big0 = x => { try { return Number(BigInt(x || "0")); } catch { return 0; } }; const cur = pl.bin != null ? +pl.bin : null;
    return { api: true, pool: String(p.poolAddress).toLowerCase(), chain: p.chain, pair: pl.pair || (String(p.poolAddress).slice(0, 8) + "…"), s0: pl.s0 || "", s1: pl.s1 || "", usd: +pf.currentValueFiat || 0,
      amt0: big0(p.token0Amount) / 10 ** d0, amt1: big0(p.token1Amount) / 10 ** d1, lo: bins[0], hi: bins[bins.length - 1], cur, inRange: cur != null && bins.length ? cur >= bins[0] && cur <= bins[bins.length - 1] : null,
      t0: (+pf.openedAtTimestamp || +p.lastDepositTimestamp || 0) * 1000, tMod: (+p.lastModifiedTimestamp || 0) * 1000, fees: +pf.feesEarnedFiat || 0, pnlAll: +(pf.pnlByPeriod?.all ?? pf.pnlByPeriod?.["7d"] ?? 0),
      lv: { d1: +pf.volumeByPeriod?.["24h"] || 0, d7: +pf.volumeByPeriod?.["7d"] || 0, d30: +pf.volumeByPeriod?.["30d"] || +pf.volumeByPeriod?.["7d"] || 0, all: +pf.volumeByPeriod?.all || +pf.volumeByPeriod?.["30d"] || +pf.volumeByPeriod?.["7d"] || 0 }, apr7: pf.aprByPeriod?.["7d"]?.apr, pnl: pf.pnlByPeriod?.all, twc7: +pf.aprByPeriod?.["7d"]?.timeWeightedCapitalFiat || 0,
      tier: p.classificationSummary?.tierQualification, open: bins.length > 0, at: AP[a].at, ev: [], fd: {} }; }).filter(q => q.open); }
function walletStats(w) { // 24s / 7g / 30g / toplam: swap sayısı ve hacmi, LP hacmi ve ücreti
  const now = Date.now(); const win = { "24 saat": 864e5, "7 gün": 7 * 864e5, "30 gün": 30 * 864e5, "Toplam": Infinity };
  const sw = [], pos = []; let cover = Infinity;
  for (const id of Object.keys(CH)) { const st = LP[w.toLowerCase() + "@" + id]; if (!st) continue; sw.push(...st.swaps); pos.push(...Object.values(st.pos)); cover = Math.min(cover, st.cover || 0); }
  const out = {}; for (const [k, ms] of Object.entries(win)) { const s = sw.filter(x => now - x.t < ms); let lv = 0, lf = 0, ln = 0;
    for (const q of pos) for (const [d, x] of Object.entries(q.fd || {})) if (now - Date.parse(d + "T12:00:00Z") < ms + 432e5) { lv += x.v; lf += x.f; ln += x.n; }
    out[k] = { n: s.length, v: s.reduce((a, x) => a + (x.usd || 0), 0), lv, lf, ln }; }
  /* BNB geçmişi tarayıcıda okunamayabildiği için 24 sa/7 g swap sayısı ve hacmi Metric sıralama sitesindeki değerle tamamlanır (büyük olan) */
  /* LP hacmi: Metric API'si varsa onun değeri esas (zincir hesabı yalnızca yedek); ücret hacmin %5'ini geçemez */
  if (apiOk(w)) { const ap = apiPos(w); for (const [k, f] of [["24 saat", "d1"], ["7 gün", "d7"], ["30 gün", "d30"], ["Toplam", "all"]]) { const av = ap.reduce((a2, q) => a2 + (q.lv?.[f] || 0), 0); if (av > 0 || out[k].lv > 1e7) out[k].lv = av; } }
  for (const x of Object.values(out)) x.lf = Math.min(x.lf, x.lv * 0.05);
  /* zincir taraması tüm zincirlerde ≥24 sa kapsıyorsa 24 sa canlı zincir verisi esas (sıralama sitesi 13–20 sa gecikmeli) */
  /* Zincir zincir birleştirme (anlık): zincir taraması pencereyi kapsıyorsa o zincirin değeri doğrudan zincirden (canlı);
     kapsamıyorsa (BNB'de ~1 günden eskisi) sıralama sitesinin o zincir değeri + sitenin son kaydından sonra zincirde yakalanan işlemler. */
  const sc = L.q[w.toLowerCase()]?.r?.scopes || {}; const src = {};
  for (const [k, ms, f] of [["24 saat", 864e5, "d1"], ["7 gün", 7 * 864e5, "d7"], ["Toplam", Infinity, "all"]]) {
    let n = 0, v = 0, lbUsed = false;
    for (const id of Object.keys(CH)) { const st = LP[w.toLowerCase() + "@" + id]; const cs = (st?.swaps || []).filter(x => now - x.t < ms); const cov = st?.cover || 0;
      const d = sc[id]?.[f]; const cn = cs.length, cv = cs.reduce((a, x) => a + (x.usd || 0), 0);
      if (cov >= ms || !d) { n += cn; v += cv; continue; }
      const last = (+d.lastActive || 0) * 1000; const fr = cs.filter(x => x.t > last + 60e3);
      const ln = (+d.swaps || 0) + fr.length, lv = (+d.volumeUsd || 0) + fr.reduce((a, x) => a + (x.usd || 0), 0);
      if (k === "24 saat" && cov >= 6 * 3600e3) { n += cn; v += cv; continue; }   /* sitenin "24 saat"i dünkü: zincirde ≥6 sa varsa zinciri kullan */
      if (lv > cv) { n += ln; v += lv; lbUsed = true; } else { n += cn; v += cv; } }
    if (k !== "Toplam" || v > out[k].v) { out[k].n = Math.max(k === "Toplam" ? out[k].n : 0, n); out[k].v = Math.max(k === "Toplam" ? out[k].v : 0, v); }
    src[k] = lbUsed ? "zincir (canlı) + BNB'nin eski kısmı sıralama sitesinden" : "zincir (canlı)"; }
  { let n = 0, v = 0; for (const id of Object.keys(CH)) { const cs = (LP[w.toLowerCase() + "@" + id]?.swaps || []).filter(x => now - x.t < 30 * 864e5); n += cs.length; v += cs.reduce((a, x) => a + (x.usd || 0), 0); } out["30 gün"].n = n; out["30 gün"].v = v; src["30 gün"] = "zincir (canlı)"; }
  for (const [a2, b2] of [["7 gün", "24 saat"], ["30 gün", "7 gün"], ["Toplam", "30 gün"]]) { out[a2].v = Math.max(out[a2].v, out[b2].v); out[a2].n = Math.max(out[a2].n, out[b2].n); }   /* uzun dönem kısa dönemden küçük olamaz */
  if (out["30 gün"].v <= out["7 gün"].v) src["30 gün"] = src["7 gün"];
  return { out, sw, pos, cover, src };
}
const amtF = v => { v = +v || 0; const a = Math.abs(v); return PA.num(v, a === 0 ? 0 : a < 0.001 ? 6 : a < 1 ? 4 : 2); };
function renderLp() {
  const el = $("#mtLp"); if (!el) return; const now = Date.now();
  const dur = t => { if (!t) return "—"; const h = (now - t) / 36e5; return h < 1 ? Math.max(1, Math.round(h * 60)) + " dk" : h < 48 ? PA.num(h, 0) + " saat" : PA.num(h / 24, 1) + " gün"; };
  const allSw = [], open = [], closed = []; let html = "";
  for (const w of ST().wallets) { const S2 = walletStats(w.address); allSw.push(...S2.sw.map(x => ({ ...x, w })));
    if (apiOk(w.address)) { apiPos(w.address).forEach(q => open.push({ ...q, w })); S2.pos.forEach(q => { if (!q.open) closed.push({ ...q, w }); }); }
    else S2.pos.forEach(q => (q.open ? open : closed).push({ ...q, w }));
    html += `<h3 class="mt">${esc(w.label || "Cüzdan")} <span class="sub">${esc(w.address.slice(0, 6) + "…" + w.address.slice(-4))} · taranan geçmiş ${S2.cover && S2.cover < Infinity ? PA.num(Math.max(0, S2.cover) / 864e5, 0) + " gün" : "…"}</span></h3>
      <div class="scroll"><table class="compact"><tr><th></th>${Object.keys(S2.out).map(k => `<th class="r">${k}</th>`).join("")}</tr>
      <tr><td>Swap sayısı</td>${Object.values(S2.out).map(x => `<td class="r">${x.n}</td>`).join("")}</tr>
      <tr><td>Swap hacmi</td>${Object.values(S2.out).map(x => `<td class="r"><b>${PA.big(x.v)}</b></td>`).join("")}</tr>
      <tr><td>LP hacmi (bölmelerinden geçen)</td>${Object.values(S2.out).map(x => `<td class="r">${PA.big(x.lv)}</td>`).join("")}</tr>
      <tr><td>LP ücreti</td>${Object.values(S2.out).map(x => `<td class="r pos">${PA.big(x.lf)}</td>`).join("")}</tr>
      <tr><td class="sub">Kaynak</td>${Object.keys(S2.out).map(k => `<td class="r sub" style="white-space:normal;font-size:11px">${esc(S2.src?.[k] || "zincir (canlı)")}</td>`).join("")}</tr>
      <tr><td>Toplam hacim (swap + LP)</td>${Object.values(S2.out).map(x => `<td class="r"><b>${PA.big(x.v + x.lv)}</b></td>`).join("")}</tr></table></div>
      <div class="scroll mt"><table class="compact"><tr><th>Zincir</th><th class="r">Taranan</th><th class="r">Swap 7g</th><th class="r">Swap 30g</th><th class="r">Hacim 30g</th><th class="r">Açık LP</th><th class="r">LP değeri</th><th>Durum</th></tr>
      ${Object.entries(CH).map(([id, c]) => { const st = LP[w.address.toLowerCase() + "@" + id]; if (!st) return `<tr><td><b>${c.name}</b></td><td colspan="7" class="sub">taranıyor…</td></tr>`;
        const s7 = st.swaps.filter(x => now - x.t < 7 * 864e5), s30 = st.swaps.filter(x => now - x.t < 30 * 864e5); const op = Object.values(st.pos).filter(q => q.open);
        return `<tr><td><b>${c.name}</b></td><td class="r">${st.cover ? PA.num(Math.max(0, st.cover) / 864e5, 1) + " gün" : "…"}</td><td class="r">${s7.length}</td><td class="r">${s30.length}</td><td class="r">${PA.big(s30.reduce((a2, x) => a2 + (x.usd || 0), 0))}</td>
          <td class="r">${op.length}</td><td class="r">${PA.big(op.reduce((a2, q) => a2 + (q.usd || 0), 0))}</td><td class="${st.err ? "neg" : "pos"} sub" style="white-space:nowrap" title="${esc(st.err || "")}">${st.err ? "hata, yeniden denenecek" + `<div class="sub" style="white-space:normal;max-width:220px">${esc(String(st.err).slice(0, 80))}</div>` : st.pending ? "taranıyor (" + st.pending + " işlem)" : st.noHist ? '<span class="pos">canlı · son ~1 gün</span><div class="sub" style="white-space:normal;max-width:220px">ücretsiz BNB sunucusu yalnızca son ~1 günü veriyor (daha eskisi sıralama sitesinden); aşağıdaki "BNB geçmişi için kendi sunucun" ayarına ücretsiz bir adres ekle</div>' : "tamam"}</td></tr>`; }).join("")}</table></div>`; }
  allSw.sort((a, b) => b.t - a.t);
  L.lpEv = [...new Map(open.concat(closed).flatMap(q => (q.ev || []).map(e => ({ t: e.t, chain: q.chain, pair: q.pair, k: e.add ? "lpAdd" : "lpRemove", tx: e.tx, bins: e.bins }))).map(e => [String(e.tx).toLowerCase() + e.k + e.bins, e])).values()];   /* en üstteki karta (tekil) */
  el.innerHTML = `${L.lpProg ? `<div class="note">${CH[L.lpProg.id].name} geçmişi taranıyor: %${L.lpProg.pct}…</div>` : ""}
    <div class="grid g4"><div class="stat"><div class="k">Açık LP pozisyonu</div><div class="v sm">${open.length}</div><div class="d">${PA.big(open.reduce((s, q) => s + (q.usd || 0), 0))}</div></div>
      <div class="stat"><div class="k">Aralıkta</div><div class="v sm ${open.some(q => q.inRange === false) ? "neg" : "pos"}">${open.filter(q => q.inRange).length} / ${open.length}</div><div class="d">aralık dışıysa bildirim gelir</div></div>
      ${(() => { /* son etkinlik: zincirde görülen swap, Metric API'deki LP ekleme/değişiklik, sıralama sitesinin "son aktif" zamanı (BNB geçmişi tarayıcıda okunamayabildiği için) */
        const c = []; if (allSw[0]) c.push({ t: allSw[0].t, l: `${allSw[0].pair} swap · ${CH[allSw[0].chain].name}` });
        for (const q of open) if (q.api && (q.tMod || q.t0)) c.push({ t: q.tMod || q.t0, l: `${q.pair} LP · ${CH[q.chain].name}` });
        for (const w of ST().wallets) { const la = +L.q[w.address]?.r?.scopes?.["0"]?.all?.lastActive; if (la) c.push({ t: la * 1000, l: "swap (Metric sıralaması)" }); }
        const x = c.sort((m, n) => n.t - m.t)[0];
        return `<div class="stat"><div class="k">Son işlem</div><div class="v sm">${x ? dur(x.t) + " önce" : "—"}</div><div class="d">${x ? esc(x.l) : ""}</div></div>`; })()}
      <div class="stat"><div class="k">Zincirler</div><div class="v sm">${Object.values(CH).map(c => c.name).join(", ")}</div><div class="d">değer 10 sn, yeni işlemler 10 sn</div></div></div>
    <h3 class="mt">Açık LP pozisyonların · zincir zincir</h3>
    ${Object.entries(CH).map(([id, c]) => { const list = open.filter(q => q.chain === +id); const anySt = ST().wallets.some(w => LP[w.address + "@" + id]);
      const tot = list.reduce((a2, q) => a2 + (q.usd || 0), 0);
      const head = `<div class="flex mt" style="border-bottom:1px solid var(--line);padding-bottom:3px"><b>${c.name}</b><span class="sub">${list.length ? `${list.length} pozisyon · ${PA.big(tot)} · ${list.filter(q => q.inRange).length} aralıkta` : anySt ? "açık LP yok" : "taranıyor…"}${HEAD[id] ? ` · blok ${Math.max(0, Math.round((now - HEAD[id].t) / 1000))} sn önce` : ""}</span></div>`;
      if (!list.length) { if (+id === 56 && ST().wallets.some(w => LP[w.address + "@56"]?.noHist) && !ST().wallets.every(w => apiOk(w.address))) { const lbLp = ST().wallets.reduce((s2, w) => s2 + (+L.q[w.address]?.r?.scopes?.["56"]?.lp?.activeUsd || 0), 0), n = ST().wallets.reduce((s2, w) => s2 + (+L.q[w.address]?.r?.scopes?.["56"]?.lp?.openPositions || 0), 0);
        return head + `<div class="note">BNB zincir geçmişi bu cihazda okunamıyor (anahtarsız sunucular yalnızca birkaç saat tutuyor). Metric sıralamasına göre BNB'de <b>${n} açık LP, ${big(lbLp)}</b>. Pozisyon ayrıntısı için sayfanın altındaki "BNB geçmişi için kendi sunucun" ayarına ücretsiz bir adres ekle.</div>`; } return head; }
      return head + `<div class="scroll"><table class="compact" style="min-width:680px"><tr><th>Havuz</th><th class="r">Değer</th><th>Tokenlar</th><th>Bölmeler / aktif</th><th>Durum</th><th class="r">Süre</th><th class="r">LP hacmi 24s / 7g</th><th class="r">Ücret 7g</th></tr>
      ${list.map(q => { const v = k => Object.entries(q.fd || {}).filter(([d]) => now - Date.parse(d + "T12:00:00Z") < k + 432e5).reduce((a, [, x]) => ({ v: a.v + x.v, f: a.f + x.f }), { v: 0, f: 0 });
        const d1 = v(864e5), d7 = v(7 * 864e5);
        return `<tr><td><b>${esc(q.pair || q.pool.slice(0, 10))}</b> <span class="sub">${esc(q.w.label || q.w.address.slice(0, 6))}</span><div class="sub">${q.api ? "Metric API · " : ""}güncel: ${q.at ? Math.max(0, Math.round((now - q.at) / 1000)) + " sn önce" : "—"}</div></td><td class="r"><b>${PA.big(q.usd)}</b></td>
        <td class="sub">${amtF(q.amt0)} ${esc(q.s0 || "")}<br>${amtF(q.amt1)} ${esc(q.s1 || "")}</td><td>${q.lo}…${q.hi} / <b>${q.cur ?? "—"}</b></td>
        <td class="${q.inRange ? "pos" : "neg"}"><b>${q.inRange == null ? "—" : q.inRange ? "Aralıkta" : q.cur > q.hi ? "Aralık dışı (üstte)" : "Aralık dışı (altta)"}</b></td><td class="r">${dur(q.t0)}</td>
        <td class="r">${q.api ? `${PA.big(q.lv?.d1 || 0)} / ${PA.big(q.lv?.d7 || 0)}` : `${PA.big(d1.v)} / ${PA.big(d7.v)}`}</td><td class="r pos">${q.api ? `${PA.big(q.fees)} <span class="sub">${q.pnlAll ? `K/Z <span class="${PA.cls(q.pnlAll)}">${PA.big(q.pnlAll)}</span>` : "toplam"}${q.apr7 != null ? " · APR %" + PA.num(q.apr7 * 100, 0) : ""}</span>` : PA.big(d7.f)}</td></tr>`; }).join("")}</table></div>`; }).join("")}
    ${html}
    ${closed.length ? `<details class="mt"><summary>Kapanmış pozisyonlar (${closed.length})</summary>${closed.map(q => `<div class="sub">${esc(q.pair || q.pool.slice(0, 10))} · ${CH[q.chain].name} · ${q.adds} ekleme, ${q.rems} çekme · açılış ${q.t0 ? new Date(q.t0).toLocaleDateString("tr-TR") : "—"}</div>`).join("")}</details>` : ""}
    <p class="sub">Hepsi zincir üstünden: Ethereum, BNB ve Robinhood'daki Metric swapların ve LP ekleme/çekme kayıtların cüzdan adresine göre taranır (ilk açılışta son 14 gün, sonra arka planda Metric'in başlangıcına kadar; "taranan geçmiş" bunu gösterir). LP hacmi: senin bölmelerinden geçen swap hacmi × bölmedeki payın (son 30 gün, günlük). Pozisyon değeri ve aralık 10 sn'de, yeni işlemler 10 sn'de bir güncellenir; aralık dışı olunca bildirim gelir.${L.lpErr ? ` <span class="neg">Hata: ${esc(L.lpErr)}</span>` : ""}</p>`;
}

/* ---------- haberler ve paylaşımlar ---------- */
const MN = PA.mtNews = PA.mtNews || { items: [], at: 0, ok: null };
const MFEEDS = [["Google Haberler", "https://news.google.com/rss/search?q=%22metric.xyz%22+OR+metricxyz+OR+%22Metric+DEX%22+OR+%22Metric+points%22&hl=en-US&gl=US&ceid=US:en"],
  ["Google Haberler TR", "https://news.google.com/rss/search?q=%22Metric%22+DEX+OR+%22metric.xyz%22&hl=tr&gl=TR&ceid=TR:tr"],
  ["Bing Haberler", "https://www.bing.com/news/search?q=%22metric.xyz%22+OR+metricxyz+OR+%22Metric+DEX%22&format=rss"]];
async function liveNews() {   /* tarayıcıdan, sekme açıkken 5 dk'da bir */
  if (!PA.fetchRss || Date.now() - MN.at < 5 * 60e3) return; MN.at = Date.now(); let ok = 0;
  const all = (await Promise.all(MFEEDS.map(async ([n, u]) => { const L = await PA.fetchRss(u, n).catch(() => []); if (L.length) ok++; return L; }))).flat();
  const seen = new Set(); MN.items = all.filter(i => i.t && Date.now() / 1000 - i.t < 14 * 86400 && /metric/i.test(i.title + " " + (i.desc || "")) && !seen.has(i.title) && seen.add(i.title)).sort((a, b) => b.t - a.t).slice(0, 20);
  MN.ok = ok; MN.okAt = Date.now(); const nh = $("#mtNews"); if (nh) nh.innerHTML = newsHtml(); }
function newsHtml() {
  const isM = t => /metric\.xyz|metricxyz|@metric|metric dex|metric'?s? (points|pools?|lp|amm)|oracle-guided amm/i.test(t || "");
  const su = new Set(); const items = [...MN.items.map(i => ({ ...i, src: i.src + " · canlı" })), ...(M.xfeed?.news?.items || []).filter(i => (i.tags || []).includes("Metric") || isM(i.title + " " + (i.desc || "")))]
    .filter(i => { const k = String(i.title).toLowerCase().slice(0, 60); return !su.has(k) && su.add(k); }).sort((a, b) => b.t - a.t).slice(0, 20);
  const seenU = new Set();
  const xp = [...(M.xfeed?.posts || []).filter(x => /^metricxyz$/i.test(x.handle || "") || isM(x.text)).map(x => ({ ...x, src: "canlı" })),
    ...(M.intel?.xPosts || []).filter(x => /metric/i.test(x.handle || "") || isM(x.text)).map(x => ({ ...x, src: "günlük tarama" }))]
    .filter(x => x.url && !seenU.has(x.url) && seenU.add(x.url)).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 20);
  const age = d => { const t = typeof d === "number" ? d * 1000 : Date.parse(d); if (!t) return ""; const m = (Date.now() - t) / 60e3; return m < 60 ? Math.round(m) + " dk" : m < 1440 ? Math.round(m / 60) + " sa" : Math.round(m / 1440) + " g"; };
  const tone = t => /bull|bullish|airdrop|tge|launch|record|ath|partnership|integrat|listing|yükseliş/i.test(t) ? '<span class="pill good">olumlu</span>' : /hack|exploit|paus|bug|rug|delist|dump|scam|düşüş/i.test(t) ? '<span class="pill bad">olumsuz</span>' : "";
  const upd = M.xfeed?.news?.updated; const lastX = xp[0]?.date;
  return `<div class="card mt"><div class="flex"><h2 style="margin:0">Metric haberleri, X ve CT görüşleri</h2><span class="sub">${MN.okAt ? `canlı haber: ${MN.ok}/${MFEEDS.length} kaynak, ${PA.ago(new Date(MN.okAt).toISOString())}` : "canlı haber yükleniyor…"}${upd ? " · sunucu " + PA.ago(upd) : ""}</span></div>
    <div class="grid g2 mt"><div><h3>X paylaşımları (@metricxyz ve CT)</h3>
      ${lastX && Date.now() - Date.parse(lastX) > 2 * 864e5 ? `<p class="sub">Sunucu X'ten paylaşım çekemiyor (X engelliyor); aşağıdakiler en son ${PA.fmtDate ? PA.fmtDate(lastX) : esc(String(lastX).slice(0, 10))} tarihine kadar yakalananlar. Güncel paylaşımlar için sayfanın altındaki "@metricxyz canlı akışı"nı aç.</p>` : ""}
      ${xp.length ? xp.map(x => `<div style="padding:7px 0;border-bottom:1px solid var(--line)"><div class="flex"><b>@${esc(x.handle)}</b><span class="sub">${age(x.date)} önce · ${esc(x.src)}</span></div><div style="white-space:pre-wrap">${esc((x.text || "").slice(0, 400))}</div><div>${tone(x.text || "")} <a class="sub" href="${esc(x.url)}" target="_blank" rel="noopener">X'te aç</a></div></div>`).join("")
        : '<p class="sub">Henüz yakalanmış paylaşım yok; @metricxyz zaman tüneli her 15 dakikalık turda deneniyor (X bazen erişimi kısıtlar).</p>'}</div>
      <div><h3>Haberler ve topluluk (Google, Bing, Reddit)</h3>
      ${items.length ? items.map(i => `<div style="padding:7px 0;border-bottom:1px solid var(--line)"><a href="${esc(i.url)}" target="_blank" rel="noopener"><b>${esc(PA.trT(i.title))}</b></a><div class="sub">${esc(i.src)} · ${age(i.t)} önce ${tone(i.title + " " + (i.desc || ""))}</div>${i.desc ? `<div class="sub">${esc(PA.trT(i.desc.slice(0, 220)))}</div>` : ""}</div>`).join("")
        : '<p class="sub">Son 14 günde Metric haberi bulunamadı (Metric hakkında haber sitelerinde az yazı çıkıyor; duyurular çoğunlukla X\'te).</p>'}</div></div>
        <h3 class="mt">CT ve araştırma görüşleri</h3><ul style="margin:4px 0 0 18px" class="sub">
      <li>Erken dönem tahmini: puan başına ~1.300–3.000 $ swap hacmi (topluluk hesabı; bugünkü protokol oranı ${PA.big((totals()?.vol7 || 0) / 1e6)}). <a href="https://usethebitcoin.com/airdrop/metric-airdrop-guide/" target="_blank" rel="noopener">usethebitcoin</a></li>
      <li>"LVR yok ama geçici kayıp devam ediyor; sıradan kullanıcılar için Metric'te LP ve işlem öneriliyor." <a href="https://castlelabs.io/research/metric-the-next-gen-dex" target="_blank" rel="noopener">Castle Labs</a></li>
      <li>"Aylık 7,3 Mr $ hacim, ~21 Mn $ TVL: hacim/TVL ~342x, sermaye verimliliği oyunu." <a href="https://x.com/Nick_Researcher/status/2121099270111772774" target="_blank" rel="noopener">@Nick_Researcher</a></li>
      <li>"Uniswap V3 benzeri ama aralık referans fiyatla kayıyor; yeni puan programı, token öncesi." <a href="https://x.com/AzFlin/status/2121942087788871919" target="_blank" rel="noopener">@AzFlin</a></li>
      <li>İlk ayda 8 Mr $ üstü hacim. <a href="https://www.tokenpost.com/news/investing/59274" target="_blank" rel="noopener">TokenPost</a> · Token/airdrop resmi olarak açıklanmadı; puanların tokene dönüşümü garanti değil.</li></ul>
    <p class="sub">Haberler sekme açıkken 5 dakikada bir doğrudan telefonundan (Google Haberler, Bing) çekilir; sunucu ayrıca saatte bir tarar. @metricxyz canlı akışı X'in kendi çerçevesinde açılır; CT görüşleri her sabahki günlük görevde toplanır. Yeni Metric haberi ve @metricxyz paylaşımında telefona bildirim gelir. Anlık takip için <a href="https://x.com/metricxyz" target="_blank" rel="noopener">@metricxyz</a> bildirim zilini de açabilirsin.</p></div>`;
}

/* ---------- canlı izleme ve bildirimler ---------- */
const WKEY = "pa-metric-watch"; const W = (() => { try { return JSON.parse(localStorage.getItem(WKEY) || "{}"); } catch { return {}; } })();
const wsave = () => { try { localStorage.setItem(WKEY, JSON.stringify(W)); } catch { } };
W.th = W.th || 5; W.pools = W.pools || {}; W.seen = W.seen || {};
const KIND = { swap: ["Swap", "#2563eb"], lpAdd: ["LP ekleme", "#16a34a"], lpRemove: ["LP çekme", "#dc2626"] };
function myLpPools() { const out = {}; for (const [k, st] of Object.entries(LP)) { if (!ST().wallets.some(w => k.startsWith(w.address))) continue; for (const q of Object.values(st.pos || {})) if (q.open) out[q.pool] = (out[q.pool] || 0) + (q.usd || 0); } return out; }
function watch() { // havuz durumu değişince bildir
  const mine = myLpPools(); const pools = L.live?.pools || [];
  for (const p of pools) { const key = p.pool.toLowerCase(); const isMine = !!mine[key]; const big = p.vol24 > 1e6 || isMine; if (!big) continue;
    const prev = W.pools[key];
    if (prev) {
      const name = `${p.pair} (${p.chain})`;
      if (isMine && p.bin != null && prev.bin != null && Math.abs(p.bin - prev.bin) >= 3) PA.notify?.(`mt-bin-${key}-${p.bin}`, `Metric LP: ${name} aktif aralık kaydı`, `Aktif bölme ${prev.bin} → ${p.bin}. Likiditen işlem görmeyen bölmelerde kalmış olabilir (aralık dışı); pozisyonunu kontrol et.`, 6);
      if (isMine && p.status && p.status !== "healthy" && prev.status === "healthy") PA.notify?.(`mt-st-${key}-${p.status}`, `Metric LP: ${name} fiyat sağlayıcı sorunu`, `Durum: ${p.status}. Havuz işlem kabul etmiyor olabilir.`, 6);
      if (isMine && p.pause > 0 && !prev.pause) PA.notify?.(`mt-pause-${key}`, `Metric LP: ${name} durduruldu`, `Duraklatma seviyesi ${p.pause}.`, 6);
      if (isMine && p.tier === "red" && prev.tier !== "red") PA.notify?.(`mt-tier-${key}`, `Metric LP: ${name} kırmızı kademeye düştü`, `Metric bu havuzu riskli olarak sınıfladı.`, 24);
      if (p.px0 && prev.px0) { const ch = (p.px0 / prev.px0 - 1) * 100; if (Math.abs(ch) >= W.th) { PA.notify?.(`mt-px-${key}-${Math.round(Date.now() / 36e5)}`, `${p.s0} ${ch > 0 ? "yükseliş" : "düşüş"} %${PA.num(Math.abs(ch), 1)}`, `${name} · ${PA.usd(prev.px0)} → ${PA.usd(p.px0)}${isMine ? " · bu havuzda LP'in var" : ""}`, 1); W.pools[key].px0 = p.px0; } }
    }
    W.pools[key] = { bin: p.bin, status: p.status, pause: p.pause, tier: p.tier, px0: prev?.px0 && Math.abs(p.px0 / prev.px0 - 1) * 100 < W.th ? prev.px0 : p.px0, t: Date.now() };
  }
  wsave();
}
async function pollWallets() {
  if (!M.metricData) await loadSnap(); // cüzdanlarındaki yeni Metric işlemleri
  for (const w of ST().wallets) { let r; try { r = await walletVol(w.address, 1, 3); } catch { continue; }
    for (const x of r.txs) { if (W.seen[x.tx]) continue; W.seen[x.tx] = Date.now();
      if (Date.now() - x.t < 30 * 60e3) PA.notify?.(`mt-tx-${x.tx}`, `Metric: ${KIND[x.kind][0]} ${PA.big(x.usd)}`, `${w.label || w.address.slice(0, 8)} · ${x.legs.map(l => (l.dir === "in" ? "+" : "−") + PA.num(l.amt, 4) + " " + (l.sym || "")).join(" ")}`, 48);
      const q = L.q[w.address]; if (q?.v?.txs && !q.v.txs.some(t => t.tx === x.tx)) q.v.txs.unshift(x); }
  }
  for (const k of Object.keys(W.seen)) if (Date.now() - W.seen[k] > 30 * 864e5) delete W.seen[k];
  wsave(); render();
}

/* ---------- strateji: puan başı maliyet ve değer (canlı) ---------- */
function strategy() {
  const P = pools(); const T = totals(); if (!T?.vol7) return "";
  const perPt = T.vol7 / 1e6; const cal = calib(); const myPerPt = cal ? perPt / cal : null;
  const cand = P.filter(p => p.vol24 > 2e5 && p.tvl > 5e4 && p.fees24 > 0).map(p => ({ ...p, cost: p.fees24 / p.vol24 * 1e4 })).sort((a, b) => a.cost - b.cost);
  const cheap = cand.filter(p => p.chain !== "ethereum").slice(0, 5).concat(cand.filter(p => p.chain === "ethereum").slice(0, 2));
  const best = cand.filter(p => p.chain !== "ethereum")[0];
  const a = (PA.S.airdrops || []).find(x => x.id === "metric") || { allocPct: 10, fdvs: [50, 100, 200, 400, 800] };
  const dist = Math.max(1, (Date.now() - Date.parse("2026-10-15T12:00:00Z")) / (7 * 864e5)) * 1e6; const tge = dist + 26e6;
  const valPt = f => f * 1e6 * (a.allocPct || 10) / 100 / tge;
  const costPt = best ? (myPerPt || perPt) * best.cost / 1e4 : null;
  const lpc = P.filter(p => (p.tier === "green" || p.tier === "yellow") && p.tvl > 1e5 && p.vol24 > 1e5 && p.mk7 != null).sort((x, y) => (y.mk7 || 0) - (x.mk7 || 0)).slice(0, 6);
  const gas = { ethereum: "yüksek (1–5 $)", BSC: "çok düşük (<0,05 $)", Robinhood: "çok düşük" };
  return `<div class="card mt"><h2>Puan stratejisi · canlı</h2>
    <div class="grid g4"><div class="stat"><div class="k">1 puan için hacim (protokol)</div><div class="v sm">${PA.big(perPt)}</div><div class="d">son 7 gün hacmi ÷ 1 Mn puan (üst sınır)</div></div>
      <div class="stat"><div class="k">Senin gerçekleşen oranın</div><div class="v sm">${myPerPt ? PA.big(myPerPt) : "—"}</div><div class="d">${myPerPt ? "gerçek puan ÷ hacmin" : "haftalık gerçek puan girince hesaplanır"}</div></div>
      <div class="stat"><div class="k">En ucuz swap maliyeti</div><div class="v sm">${best ? PA.num(best.cost, 2) + " bps" : "—"}</div><div class="d">${best ? esc(best.pair) + " · " + esc(best.chain) : ""}</div></div>
      <div class="stat"><div class="k">Puan başı maliyet (swap)</div><div class="v sm">${costPt != null ? PA.usd(costPt) : "—"}</div><div class="d">gaz hariç · değer: ${(a.fdvs || []).slice(0, 3).map(f => `${PA.big(f * 1e6)} FDV ${PA.usd(valPt(f))}`).join(" · ")}</div></div></div>
    <p class="mt"><b>Şu anki tablo:</b> ${costPt != null ? (costPt < valPt((a.fdvs || [100])[1] || 100) ? `Ucuz stabil havuzlarda swap ile puan başı maliyet (~${PA.usd(costPt)}) orta FDV senaryosundaki puan değerinin (~${PA.usd(valPt((a.fdvs || [100])[1] || 100))}) altında; düşük gazlı zincirde (BNB, Robinhood) stabil çift döngüsü en verimli yol görünüyor.` : `Puan başı maliyet (~${PA.usd(costPt)}) orta FDV senaryosundaki değerin üstünde; hacim kasmak şu an pahalı, LP ve davet daha mantıklı.`) : "Veri bekleniyor."}
      LP tarafında puanın yanında ücret de kazanılır ama tüm mevduatı kaybetme riski var; en iyi adaylar aşağıda (yeşil/sarı kademe, 7 günlük markout'u pozitif).</p>
    <div class="grid g2 mt"><div><h3>Swap için en ucuz havuzlar</h3><table class="compact"><tr><th>Havuz</th><th class="r">Maliyet</th><th class="r">24s hacim</th><th>Gaz</th></tr>${cheap.map(p => `<tr><td><b>${esc(p.pair)}</b> <span class="sub">${esc(p.chain)}</span></td><td class="r">${PA.num(p.cost, 2)} bps</td><td class="r">${PA.big(p.vol24)}</td><td class="sub">${gas[p.chain] || ""}</td></tr>`).join("")}</table>
      <p class="sub">Maliyet = havuzun 24 saatte işlemcilerden aldığı ücret ÷ hacim (spread dahil gerçek ödenen). Gidiş-dönüş için ×2 düşün.</p></div>
      <div><h3>LP için adaylar</h3><table class="compact"><tr><th>Havuz</th><th class="r">Markout APR 7g</th><th class="r">Hacim/TVL</th><th>Kademe</th></tr>${lpc.map(p => `<tr><td><b>${esc(p.pair)}</b> <span class="sub">${esc(p.chain)}</span></td><td class="r ${PA.cls(p.mk7)}">${bps(p.mk7)}</td><td class="r">${PA.num(p.vol24 / p.tvl, 1)}x</td><td><span class="pill" style="background:${TIER[p.tier][1]}22;color:${TIER[p.tier][1]}">${TIER[p.tier][0]}</span></td></tr>`).join("")}</table>
      <p class="sub">Markout: LP'nin işlemlerden 5 dk sonra kâr/zararı. Pozitif ve yüksek hacim/TVL = likiditen gerçekten kullanılıyor (kullanılmayan likidite ücret kazanmaz).</p></div></div>
    <h3 class="mt">Senin için öneriler</h3><ul style="margin:4px 0 0 18px">${recs(perPt, myPerPt, best, costPt, valPt((a.fdvs || [100])[1] || 100)).map(x => `<li>${x}</li>`).join("")}</ul>
    <h3 class="mt">Strateji özeti</h3><ul style="margin:4px 0 0 18px">
      <li><b>Swap (düşük risk):</b> Yalnız Metric uygulamasında "Earns Metric points" rozeti olan işlemler sayılıyor. Düşük gazlı zincirde stabil çift (USDC/USDT) gidiş-dönüş en ucuz hacim; büyük tek işlem yerine birkaç orta boy işlem (organik görünüm) yap.</li>
      <li><b>LP (yüksek risk, ek gelir):</b> Puanla birlikte spread geliri; Castle Labs ölçümünde Metric LP'leri ~+78 bps, Uniswap LP'leri −5 bps. Yalnız yeşil kademe, doğrulanmış küratör, pozitif markout. Bölmeleri aktif bölmeye yakın seç; işlem görmeyen bölme ne ücret ne (muhtemelen) puan getirir.</li>
      <li><b>Davet:</b> 2.000 puanda Diamond (%10 bonus, davet edilene %7), 10.000'de Aether (%12 / %10). Davet bağlantını app.metric.xyz/points'ten al.</li>
      <li><b>Hafta düzeni:</b> Dönem çarşamba 15:00 (TSİ) kapanır; dağıtım perşembe. Hacmi haftaya yay, dağıtımdan sonra gerçek puanını buraya yaz ki uygulama senin gerçek $/puan oranını öğrensin.</li></ul>
</div>`;
}

function recs(perPt, myPerPt, best, costPt, vMid) {
  const out = []; const ratio = myPerPt || perPt; const tot = total();
  const opens = []; for (const [k, st] of Object.entries(LP)) { if (!ST().wallets.some(w => k.startsWith(w.address))) continue; opens.push(...Object.values(st.pos || {}).filter(q => q.open)); }
  for (const q of opens.filter(q => q.inRange === false)) out.push(`<b class="neg">${esc(q.pair || "LP")} (${CH[q.chain].name}) aralık dışı</b>: aktif bölme ${q.cur}, seninkiler ${q.lo}…${q.hi}. Likiditen işlem görmüyor; pozisyonu çekip aktif bölmenin (${q.cur}) çevresine yeniden ekle, yoksa ücret ve LP puanı kazanmazsın.`);
  for (const q of opens.filter(q => q.inRange)) { const p = pools().find(x => x.pool.toLowerCase() === q.pool) || {};
    if (q.cur != null && (q.cur - q.lo <= 1 || q.hi - q.cur <= 1)) out.push(`${esc(q.pair || "LP")}: aktif bölme aralığının kenarında (${q.lo}…${q.hi}, aktif ${q.cur}); kısa sürede aralık dışına çıkabilir.`);
    if (p.mk7 != null && p.mk7 < 0) out.push(`${esc(q.pair || "LP")}: havuzun 7 günlük markout'u negatif (${bps(p.mk7)}); LP'ler bilgili işlemcilere kaybediyor, pozisyonunu küçültmeyi düşün.`); }
  const wk = Object.values(L.weekVol || {}); const lastW = L.weekVol?.[isoD(weekEnd(Date.now()))] || 0;
  if (ratio) { const target = Math.max(100, Math.round(tot * 0.5)); out.push(`Bu hafta şimdiye kadar swap hacmin ${PA.big(lastW)} ≈ ${PA.num(lastW / ratio, 1)} puan. ${PA.num(target, 0)} puan için gereken ek hacim ~${PA.big(Math.max(0, target * ratio - lastW))}${best ? ` (en ucuz yol ${esc(best.pair)} · ${esc(best.chain)}, maliyet ~${PA.usd(target * ratio * best.cost / 1e4)} + gaz)` : ""}.`); }
  if (costPt != null && vMid) out.push(costPt < vMid / 3 ? `Puan başı maliyet (${PA.usd(costPt)}) orta senaryodaki değerin (${PA.usd(vMid)}) çok altında: düşük gazlı zincirde stabil çift swap'ı verimli.` : `Puan başı maliyet (${PA.usd(costPt)}) değere (${PA.usd(vMid)}) yakın: hacmi zorlamak yerine LP ve davete ağırlık ver.`);
  if (tot < 2000) out.push(`Davet: ${PA.num(2000 - tot, 0)} puan daha topladığında Diamond seviyesine çıkarsın (%10 davet bonusu, davet ettiklerine %7). Bağlantını app.metric.xyz/points'ten paylaş.`);
  const day = new Date().getUTCDay(); if (day === 2 || (day === 3 && new Date().getUTCHours() < 12)) out.push("Haftalık dönem çarşamba 15:00 (TSİ) kapanıyor: bu haftaki hedef hacmini o saatten önce tamamla.");
  if (!opens.length) out.push("Açık LP'n yok: puan çeşitlendirmek için yeşil kademeli, markout'u pozitif bir havuzda küçük bir LP pozisyonu açmayı düşün (yukarıdaki adaylar).");
  return out.length ? out : ["Her şey yolunda görünüyor; haftalık hacmini koru ve gerçek puanını perşembe günü gir."];
}
PA.metricRecs = () => { try { const P = pools(); const T = totals(); if (!T?.vol7) return []; const perPt = T.vol7 / 1e6; const cal = calib();
  const cand = P.filter(p => p.vol24 > 2e5 && p.tvl > 5e4 && p.fees24 > 0 && p.chain !== "ethereum").map(p => ({ ...p, cost: p.fees24 / p.vol24 * 1e4 })).sort((a, b) => a.cost - b.cost);
  const a = (PA.S.airdrops || []).find(x => x.id === "metric") || { allocPct: 10, fdvs: [50, 100] }; const dist = Math.max(1, (Date.now() - Date.parse("2026-10-15T12:00:00Z")) / (7 * 864e5)) * 1e6;
  const vMid = ((a.fdvs || [100])[1] || 100) * 1e6 * (a.allocPct || 10) / 100 / (dist + 26e6); const my = cal ? perPt / cal : null;
  return recs(perPt, my, cand[0], cand[0] ? (my || perPt) * cand[0].cost / 1e4 : null, vMid); } catch { return []; } };

/* ---------- görünüm ---------- */
function render() {
  const el = $("#mtBox"); if (!el) return; if (PA.editing?.()) return;
  syncWeeks(); const D = M.metricData; const T = totals(); const m = ST();
  const P = pools().filter(p => L.chain === "all" || p.chain === L.chain).slice().sort((a, b) => (b[L.sort] || 0) - (a[L.sort] || 0)).slice(0, 40);
  const tot = total(); const weeksSince = Math.max(1, (Date.now() - Date.parse("2026-10-15T12:00:00Z")) / (7 * 864e5)); const dist = Math.round(weeksSince * 1e6);
  const a = (PA.S.airdrops || []).find(x => x.id === "metric") || { allocPct: 10, fdvs: [50, 100, 200, 400, 800] };
  const share = tot / dist; const nextDist = new Date(weekEnd(Date.now()).getTime() + 864e5);
  const byC = {}; for (const p of pools()) { const c = byC[p.chain] = byC[p.chain] || { tvl: 0, vol24: 0, volAll: 0, n: 0 }; c.tvl += p.tvl; c.vol24 += p.vol24; c.volAll += p.volAll; c.n++; }
  const byT = {}; for (const p of pools()) { const c = byT[p.tier] = byT[p.tier] || { tvl: 0, vol24: 0, n: 0 }; c.tvl += p.tvl; c.vol24 += p.vol24; c.n++; }
  el.innerHTML = `
  <div class="card mt" id="mtMineCard" data-mtord="2"><div class="flex"><h2 style="margin:0"><span id="mtDotMine" class="livedot"></span>İşlemlerim · canlı</h2><span class="sub" id="mtMineAt"></span></div><div id="mtMine" class="mt"></div></div>
  <div class="card mt" data-mtord="9"><div class="flex"><h2 style="margin:0"><span id="mtDotProto" class="livedot"></span>Metric protokolü · canlı</h2><span class="sub">${L.live ? "canlı · " + new Date(L.live.at).toLocaleTimeString("tr-TR") + " · 30 sn'de bir yenilenir" : D ? "günlük kayıt · " + PA.ago(D.updated) : "yükleniyor…"}${L.err ? ` · <span class="neg">${esc(L.err)}</span>` : ""}</span></div>
    ${T ? `<div class="grid g4 mt">
      <div class="stat"><div class="k">TVL</div><div class="v sm">${big(T.tvl)}</div><div class="d">${T.pools} aktif havuz</div></div>
      <div class="stat"><div class="k">24 saat hacim</div><div class="v sm">${big(T.vol24)}</div><div class="d">${PA.num(T.swaps24, 0)} swap · ücret ${big(T.fees24)}</div></div>
      <div class="stat"><div class="k">7 gün / 30 gün hacim</div><div class="v sm">${big(T.vol7)}</div><div class="d">${big(T.vol30)}</div></div>
      <div class="stat"><div class="k">Tüm zamanlar hacmi</div><div class="v sm">${big(T.volAll)}</div><div class="d">hacim/TVL ${PA.num(T.vol24 / T.tvl, 1)}x (günlük)</div></div></div>` : ""}
    <div class="grid g2 mt"><div><h3>Zincirler</h3><table class="compact"><tr><th>Zincir</th><th class="r">TVL</th><th class="r">24s hacim</th><th class="r">Tüm hacim</th><th class="r">Havuz</th></tr>${Object.entries(byC).sort((a, b) => b[1].vol24 - a[1].vol24).map(([k, c]) => `<tr><td><b>${esc(k)}</b></td><td class="r">${big(c.tvl)}</td><td class="r">${big(c.vol24)}</td><td class="r">${big(c.volAll)}</td><td class="r">${c.n}</td></tr>`).join("")}</table></div>
      <div><h3>Havuz kademeleri</h3><table class="compact"><tr><th>Kademe</th><th class="r">Havuz</th><th class="r">TVL</th><th class="r">24s hacim</th></tr>${Object.entries(byT).map(([k, c]) => `<tr><td><span class="pill" style="background:${TIER[k]?.[1] || "#64748b"}22;color:${TIER[k]?.[1] || "#64748b"}">${TIER[k]?.[0] || esc(k)}</span></td><td class="r">${c.n}</td><td class="r">${big(c.tvl)}</td><td class="r">${big(c.vol24)}</td></tr>`).join("")}</table>
      <p class="sub">Yeşil: Metric'in önerdiği sağlam havuzlar; sarı: dikkatli; kırmızı: riskli (fiyat sağlayıcı, sahiplik ya da likidite sorunu).</p></div></div>
    <div id="mtHist" class="mt"></div></div>

  <div class="card" data-mtord="1"><h2><span id="mtDotLp" class="livedot"></span>LP pozisyonlarım ve hacimlerim · canlı</h2><div id="mtLp"></div></div>
  <div class="card mt" data-mtord="7"><h2><span id="mtDotFeed" class="livedot"></span>Canlı işlem akışı (tüm Metric)</h2><div id="mtFeed"></div></div>
  <div id="mtNews" data-mtord="10"></div>
  ${strategy()}
  <div class="card mt" data-mtord="3"><h2>Puanlarım</h2>
    <div class="grid g4"><div class="stat"><div class="k">Toplam puan</div><div class="v">${PA.num(tot, 0)}</div><div class="d">${m.weeks.some(w => w.est) ? "tahmini haftalar dahil" : "girdiğin değerler"}</div></div>
      <div class="stat"><div class="k">Dağıtılan toplam</div><div class="v sm">${PA.num(dist / 1e6, 2)} Mn</div><div class="d">15 Eki'den beri haftada 1 Mn</div></div>
      <div class="stat"><div class="k">Payın</div><div class="v sm">%${PA.num(share * 100, 5)}</div><div class="d">1 milyonda ${PA.num(share * 1e6, 1)}</div></div>
      <div class="stat"><div class="k">Sonraki dağıtım</div><div class="v sm">${nextDist.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "short" })}</div><div class="d">dönem çarşamba 15:00'te (TSİ) kapanır</div></div></div>
    ${(() => { const q = weekModel(); const need = q.ppt ? Math.max(0, (Math.ceil(q.est + 0.5) - 0.5 - q.est) * q.ppt) : null; const left = Math.max(0, q.end - Date.now());
      return `<h3 class="mt">Bu haftanın puan tahmini <span class="sub">(${PA.fmtDate(new Date(q.t0).toISOString())} → ${PA.fmtDate(new Date(q.end).toISOString())} 12:00 UTC, kalan ${PA.num(left / 36e5, 0)} sa)</span></h3>
      <div class="grid g4"><div class="stat"><div class="k">Tahmini puan</div><div class="v ${q.est >= 0.5 ? "pos" : "neg"}">${q.est < 0.5 ? "0" : PA.num(Math.round(q.est), 0)}</div><div class="d">işlem ${PA.num(q.trade, 1)} + LP ${PA.num(q.lp, 1)} · ham ${PA.num(q.est, 2)}${q.cf ? ` · kalibrasyon ×${PA.num(q.cf, 2)}` : ""}</div></div>
        <div class="stat"><div class="k">Bu haftaki swap hacmin</div><div class="v sm">${big(q.vol)}</div><div class="d">${esc(q.volSrc)}</div></div>
        <div class="stat"><div class="k">1 puan için hacim</div><div class="v sm">${q.ppt ? big(q.ppt) : "—"}</div><div class="d">7 günlük protokol hacmi ÷ 1 Mn${q.cf ? " ÷ kalibrasyon" : ""}</div></div>
        <div class="stat"><div class="k">Sonraki puana</div><div class="v sm">${need != null ? "+" + big(need) : "—"}</div><div class="d">ek hacim (yuvarlama eşiği)</div></div></div>
      ${q.lbOk ? `<p class="sub"><b>Metric sıralama sitesine göre</b> (tüm zincirler, kendi dizinleyicisi; tarayıcının göremediği BNB geçmişi dahil): son 7 gün ${big(q.lb7)}${q.ppt ? ` ≈ ${PA.num(q.lb7 / q.ppt, 1)} puan` : ""} · son 24 saat ${big(q.lb1)}${q.lpUsd > 0 ? "" : " · açık LP " + big(q.lbLp)} <span class="sub">(sıralama sitesi ~13–20 saat gecikmeli)</span>.${q.noHist ? ' BNB\'de zincirden yalnızca son ~1 gün okunabildiği için haftalık hacimde bu satır esas alınır; son işlemlerin en üstteki "Benim işlemlerim" kartında canlı.' : ""}</p>` : ""}
      ${(() => { const g = ST().goal || {}; const target = +g.pts || 0, tge = g.tge || ""; const have = total(); const wl = tge ? Math.max(1, Math.floor((Date.parse(tge + "T12:00:00Z") - Date.now()) / (7 * 864e5))) : null;
        const perW = target && wl ? Math.max(0, target - have) / wl : null; const volW = perW != null && q.ppt ? perW * q.ppt : null; const pct = volW ? Math.min(100, q.vol / volW * 100) : 0;
        return `<h3 class="mt">Hedefim</h3><div class="row" style="gap:8px;flex-wrap:wrap;align-items:end"><label class="sub">Hedef toplam puan<input id="mtGoal" data-num inputmode="decimal" value="${target || ""}" placeholder="2500" style="width:90px"></label><label class="sub">Tahmini TGE<input id="mtTge" type="date" value="${esc(tge)}" style="width:150px"></label></div>
        ${perW != null ? `<div class="grid g4 mt"><div class="stat"><div class="k">Kalan</div><div class="v sm">${PA.num(Math.max(0, target - have), 0)} puan</div><div class="d">${wl} hafta · şu an ${PA.num(have, 0)}</div></div>
          <div class="stat"><div class="k">Haftalık hedef</div><div class="v sm">${PA.num(perW, 0)} puan</div><div class="d">≈ ${volW ? big(volW) : "—"} hacim/hafta</div></div>
          <div class="stat"><div class="k">Bu hafta</div><div class="v sm ${pct >= 100 ? "pos" : ""}">%${PA.num(pct, 0)}</div><div class="d">${big(q.vol)} / ${volW ? big(volW) : "—"}</div></div>
          <div class="stat"><div class="k">Günlük tempo</div><div class="v sm">${volW ? big(volW / 7) : "—"}</div><div class="d">bu haftadan kalan ${volW ? big(Math.max(0, volW - q.vol)) : "—"}</div></div></div>
          <div style="height:6px;background:var(--line);border-radius:3px;margin-top:6px"><div style="height:6px;width:${pct}%;background:var(--c1,#2563eb);border-radius:3px"></div></div>
          <p class="sub">Hesap: (hedef − şu anki toplam) ÷ kalan hafta × 1 puan için hacim. Toplamını yukarıdaki "Toplam puanım"a ve haftaları tabloya yazdıkça güncellenir. TGE tarihi resmi değil; puan başına hacim protokol büyüdükçe artabilir.</p>` : '<p class="sub">Hedef puanını ve tahmini TGE tarihini yaz; haftalık ve günlük gereken hacmi hesaplayayım.</p>'}`; })()}
      <p class="sub">Model (resmi değil, veriden çıkarıldı): puan ≈ senin hacmin ÷ (protokol hacmi ÷ 1 Mn) + açık LP × ${q.kL} puan/1.000 $/hafta, tam sayıya yuvarlanır; ~0,5 puanın altı 0 olur. LP katsayısı <input id="mtKL" data-num inputmode="decimal" value="${q.kL}" style="width:56px"> (topluluk tahmini 40–50). Gerçek puanını (ve gerekirse o haftanın hacmini) aşağıdaki tabloya yazınca tahmin <b>kalibre olur</b>: oran = gerçek puan ÷ hacimden beklenen puan (geçmiş haftaların ortancası)${q.cf ? `; şu an ×${PA.num(q.cf, 2)} — yani hacminin yaklaşık %${PA.num(q.cf * 100, 0)}'i puana dönüşüyor` : ""}. Yalnızca Metric uygulamasında puan rozetli rota sayılır; aggregator (0x, Kyber, OKX) rotası sayılmayabilir. BNB geçmişi anahtarsız sunucularda yalnızca birkaç saat; eksikse alttaki Metric sıralaması satırını esas al.</p>`; })()}
    <div class="row mt" style="align-items:end;flex-wrap:wrap;gap:8px"><label class="sub">Toplam puanım (${esc(m.baseDate)} itibarıyla)<input id="mtBase" data-num inputmode="decimal" value="${m.baseTotal}" style="width:110px"></label>
      <label class="sub">Tarih<input id="mtBaseDate" type="date" value="${esc(m.baseDate)}" style="width:150px"></label></div>
    ${m.weeks.length ? `<table class="compact mt"><tr><th>Hafta (bitiş)</th><th class="r">Puan</th><th>Durum</th><th class="r">Swap hacmin ($)</th></tr>${m.weeks.slice().reverse().map(w => `<tr><td>${PA.fmtDate(w.end)}</td>
      <td class="r"><input data-mtw="${esc(w.end)}" data-num inputmode="decimal" value="${w.pts}" style="width:90px;text-align:right"></td><td class="sub">${w.est ? "tahmini · gerçeği yaz" : "gerçek"}</td><td class="r"><input data-mtwv="${esc(w.end)}" data-num inputmode="decimal" value="${w.vol ? Math.round(w.vol) : ""}" placeholder="${L.weekVol?.[w.end] ? Math.round(L.weekVol[w.end]) : "—"}" style="width:90px;text-align:right" title="Boşsa zincir taramasından (BNB geçmişi eksik olabilir); düzeltmek için yaz"></td></tr>`).join("")}</table>` : `<p class="sub mt">Bu haftanın puanı perşembe dağıtımdan sonra otomatik eklenecek (önce tahmini olarak; gerçek değeri yazınca güncellenir).</p>`}
    <h3 class="mt">Airdrop değerleme senaryoları</h3>
    <div class="seg seg-sm"><button data-mtvh="now" class="${(L.vh || "now") === "now" ? "on" : ""}">Program bugün biterse</button><button data-mtvh="6m" class="${L.vh === "6m" ? "on" : ""}">6 ay daha sürerse</button></div>
    <div class="scroll mt"><table class="compact"><tr><th>Airdrop payı \ FDV</th>${(a.fdvs || []).map(f => `<th class="r">${big(f * 1e6)}</th>`).join("")}</tr>
      ${[10, 15, 20, 25, 30].map(al => `<tr${al === (a.allocPct || 10) ? ' style="background:rgba(37,99,235,.08)"' : ""}><td><b>%${al}</b></td>${(a.fdvs || []).map(f => { const sh = L.vh === "6m" ? tot / (dist + 26e6) : share; return `<td class="r">${big(f * 1e6 * al / 100 * sh)}</td>`; }).join("")}</tr>`).join("")}</table></div>
    <p class="sub">Senin puanının (${PA.num(tot, 0)}) değeri: satır airdrop'a ayrılan token payı, sütun tam seyreltilmiş değerleme (FDV). "6 ay daha sürerse" puanın aynı kalıp toplam dağıtım ${PA.num((dist + 26e6) / 1e6, 0)} Mn olduğunda payının seyrelmesini gösterir. Mavi satır Airdrop sekmesindeki varsayımın (%${a.allocPct || 10}).</p>
    <p class="sub"><b>Neden otomatik okunamıyor:</b> Metric puanlarını yalnızca cüzdanınla imzalayıp giriş yaptığında gösteriyor (herkese açık puan API'si yok). Bu yüzden toplamını sen giriyorsun; uygulama her perşembe dağıtımından sonra o haftanın puanını üç zincirdeki swap hacminin protokol hacmine oranıyla (1 Mn × pay, yukarıdaki model) tahmin edip ekler. Gerçek puanları yazdıkça tahmin bu oranla kalibre olur. Puanlar likidite, havuz yönetimi ve davetten de geldiği için tahmin kabadır. Token ve airdrop henüz açıklanmadı; oran ve FDV varsayımdır (Airdrop sekmesinden değiştirebilirsin).</p></div>

  <div class="card mt" data-mtord="5"><h2>Metric cüzdanlarım</h2>
    <div class="row" style="flex-wrap:nowrap;gap:6px"><input id="mtAddr" placeholder="0x… cüzdan adresi" style="flex:1" autocomplete="off" spellcheck="false"><input id="mtLabel" placeholder="Ad (isteğe bağlı)" style="width:120px"><button class="btn pri" id="mtAdd">Ekle</button></div>
    <div class="scroll mt"><table class="compact" style="min-width:560px"><tr><th>Cüzdan</th><th class="r">Swap 24s</th><th class="r">Swap 7g</th><th class="r">Swap 30g</th><th class="r">LP hacmi 7g</th><th class="r">Açık LP</th><th>Sıralama</th><th></th></tr>
    ${m.wallets.map(w => { const S2 = walletStats(w.address).out; const q = L.q[w.address]; const r = q?.r?.scopes?.["0"]?.all || q?.r?.scopes?.["1"]?.all;
      const op = apiOk(w.address) ? apiPos(w.address).length : Object.keys(CH).reduce((n, id) => n + Object.values(LP[w.address + "@" + id]?.pos || {}).filter(x => x.open).length, 0);
      const s0 = q?.r?.scopes?.["0"]; if (s0?.d1) { S2["24 saat"] = { ...S2["24 saat"], v: Math.max(S2["24 saat"].v, +s0.d1.volumeUsd || 0), n: Math.max(S2["24 saat"].n, +s0.d1.swaps || 0) }; }
      if (s0?.d7) { S2["7 gün"] = { ...S2["7 gün"], v: Math.max(S2["7 gün"].v, +s0.d7.volumeUsd || 0), n: Math.max(S2["7 gün"].n, +s0.d7.swaps || 0) }; }
      return `<tr><td><b>${esc(w.label || "")}</b> <span class="sub">${esc(w.address.slice(0, 6) + "…" + w.address.slice(-4))}</span></td><td class="r">${PA.big(S2["24 saat"].v)} <span class="sub">${S2["24 saat"].n}</span></td>
        <td class="r">${PA.big(S2["7 gün"].v)} <span class="sub">${S2["7 gün"].n}</span></td><td class="r">${PA.big(S2["30 gün"].v)} <span class="sub">${S2["30 gün"].n}</span></td><td class="r">${PA.big(S2["7 gün"].lv)}</td><td class="r">${op}${apiOk(w.address) ? ` <span class="sub">${big(apiPos(w.address).reduce((s3, x) => s3 + x.usd, 0))}</span>` : ""}</td>
        <td class="sub">${r ? `#${PA.num(r.rank, 0)} · ${big(r.volumeUsd)}` : q?.r?.none ? "listede yok" : "—"}</td>
        <td style="white-space:nowrap"><button class="btn sm" data-mtq="${esc(w.address)}">Sorgula</button> <button class="btn sm" data-mtdel="${esc(w.address)}" title="Sil">✕</button></td></tr>`; }).join("") || '<tr><td colspan="8" class="sub">Henüz cüzdan yok. Yukarıdan ekle.</td></tr>'}</table></div>
    <p class="sub">Otomatik olarak yalnızca Cüzdanlar sekmesinde adında "Metric" geçen cüzdan izlenir; başka adresleri buradan elle ekleyebilir, ✕ ile silebilirsin. Ayrıntılar (her zincirde işlem listesi, LP pozisyonları, 24s/7g/30g/toplam hacim) yukarıdaki "Cüzdanlarım" kartında. Sıralama topluluk sitesinden, gecikmeli olabilir.</p>
    <div class="row mt" style="align-items:end;gap:8px"><label class="sub">Fiyat uyarı eşiği %<input id="mtTh" data-num inputmode="decimal" value="${W.th}" style="width:70px"></label><span class="sub">Büyük havuzlarda ve LP'in olan havuzlarda token fiyatı bu kadar oynarsa, LP'inin olduğu havuzda aktif bölme kayarsa (aralık dışı riski), fiyat sağlayıcı bozulur ya da havuz durdurulursa bildirim gelir. Cüzdanların her dakika taranır; yeni Metric işleminde bildirim gelir (uygulama açıkken).</span></div>

  <div class="card mt" data-mtord="8"><div class="flex"><h2 style="margin:0">Havuzlar</h2><div class="seg seg-sm">${[["all", "Tümü"], ["ethereum", "Ethereum"], ["BSC", "BNB"], ["Robinhood", "Robinhood"]].map(([k, l]) => `<button data-mtc="${k}" class="${L.chain === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
    <div class="seg seg-sm mt">${[["vol24", "24s hacim"], ["vol7", "7g hacim"], ["tvl", "TVL"], ["apr7", "APR 7g"], ["fees24", "Ücret"]].map(([k, l]) => `<button data-mts="${k}" class="${L.sort === k ? "on" : ""}">${l}</button>`).join("")}</div>
    ${L.sel ? `<div class="note mt"><div class="flex"><b>${esc(L.sel.pair)} · ${esc(L.sel.chain)} · canlı fiyat</b><a href="#" data-mtsel="">kapat</a></div><div id="mtBook" class="mt">${bookHtml()}</div></div>` : ""}
    <div class="scroll mt" style="max-height:560px;overflow-y:auto"><table class="compact"><tr><th>Havuz</th><th class="r">TVL</th><th class="r">24s hacim</th><th class="r">7g hacim</th><th class="r">APR 7g</th><th class="r">Markout 7g</th><th>Kademe</th></tr>
    ${P.map(p => `<tr><td><a href="#" data-mtsel="${esc(p.pool)}"><b>${esc(p.pair)}</b></a> <span class="sub">${esc(p.chain)}${p.admin ? " · " + esc(p.admin) : ""}</span></td><td class="r">${big(p.tvl)}</td><td class="r">${big(p.vol24)}</td><td class="r">${big(p.vol7)}</td>
      <td class="r ${PA.cls(p.apr7)}">${bps(p.apr7)}</td><td class="r ${PA.cls(p.mk7)}">${bps(p.mk7)}</td><td><span class="pill" style="background:${TIER[p.tier]?.[1] || "#64748b"}22;color:${TIER[p.tier]?.[1] || "#64748b"}">${TIER[p.tier]?.[0] || esc(p.tier)}</span></td></tr>`).join("")}</table></div>
    <p class="sub">APR: likidite sağlayıcıların son 7 gündeki ücret getirisi (yıllık). Markout: işlemlerden 5 dk sonraki fiyata göre LP'nin kâr/zararı (yıllık); negatifse LP'ler bilgili işlemcilere karşı kaybediyor. Havuza dokununca canlı alış/satış fiyatı ve derinlik açılır. Kaynak: Metric herkese açık API'si.</p></div>`;
  /* önem sırası: LP pozisyonlarım → işlemlerim → puanlar → puan stratejisi → cüzdanlar → canlı akış → havuzlar → protokol → haberler */
  [...el.children].forEach(c => { if (!c.dataset.mtord && /Puan stratejisi/.test(c.querySelector("h2")?.textContent || "")) c.dataset.mtord = "4"; });
  [...el.children].sort((a, b) => (+a.dataset.mtord || 6) - (+b.dataset.mtord || 6)).forEach(c => el.appendChild(c));
  hist(); feedDraw(); renderLp(); mineDraw();
  const nh = $("#mtNews"); if (nh) nh.innerHTML = newsHtml();
}
function myTxs() {
  const all = []; for (const [ad, q] of Object.entries(L.q)) for (const x of q.v?.txs || []) all.push({ ...x, ad });
  all.sort((a, b) => b.t - a.t); if (!all.length) return "";
  const pn = a => { const p = pools().find(x => x.pool.toLowerCase() === a); return p ? `${p.pair} · ${p.chain}` : a ? a.slice(0, 8) + "…" : "—"; };
  return `<h3 class="mt">Son Metric işlemlerin (canlı)</h3><div class="scroll" style="max-height:340px;overflow-y:auto"><table class="compact"><tr><th>Zaman</th><th>Tür</th><th>Havuz</th><th>Tokenlar</th><th class="r">Tutar</th></tr>
    ${all.slice(0, 40).map(x => `<tr><td class="sub">${new Date(x.t).toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td><td><span class="pill" style="background:${KIND[x.kind][1]}22;color:${KIND[x.kind][1]}">${KIND[x.kind][0]}</span></td><td class="sub">${esc(pn(x.pool))}</td>
      <td>${x.legs.map(l => `<span class="${l.dir === "in" ? "pos" : "neg"}">${l.dir === "in" ? "+" : "−"}${PA.num(l.amt, 4)} ${esc(l.sym || "")}</span>`).join(" ")}</td><td class="r"><a href="https://etherscan.io/tx/${esc(x.tx)}" target="_blank" rel="noopener">${PA.big(x.usd)}</a></td></tr>`).join("")}</table></div>`;
}
function myLp() {
  const mine = myLpPools(); const ks = Object.keys(mine); if (!ks.length) return `<p class="sub mt">Ethereum'da açık Metric LP pozisyonu bulunamadı (son 120 gün).</p>`;
  return `<h3 class="mt">LP pozisyonların (tahmini)</h3><table class="compact"><tr><th>Havuz</th><th class="r">Net yatırılan</th><th class="r">Havuz TVL</th><th class="r">Markout 7g</th><th>Aktif bölme</th><th>Durum</th></tr>
    ${ks.map(k => { const p = pools().find(x => x.pool.toLowerCase() === k) || {}; const w = W.pools[k];
      return `<tr><td><a href="#" data-mtsel="${esc(p.pool || "")}"><b>${esc(p.pair || k.slice(0, 10))}</b></a> <span class="sub">${esc(p.chain || "")}</span></td><td class="r">${PA.big(mine[k])}</td><td class="r">${PA.big(p.tvl)}</td><td class="r ${PA.cls(p.mk7)}">${bps(p.mk7)}</td>
        <td>${p.bin ?? "—"}${w?.bin != null && p.bin != null && w.bin !== p.bin ? ` <span class="sub">(önce ${w.bin})</span>` : ""}</td><td class="${p.status === "healthy" && !p.pause ? "pos" : "neg"}">${p.pause ? "durduruldu" : esc(p.status || "—")} · ${TIER[p.tier]?.[0] || ""}</td></tr>`; }).join("")}</table>
    <p class="sub">Net yatırılan: havuza gönderdiğin token değeri eksi çektiklerin (yatırma anındaki fiyatla). Bölme bazında kesin pozisyonunu ve aralık içinde olup olmadığını Metric uygulamasındaki "My performance" ekranı gösterir.</p>`;
}
function hist() {
  const el = $("#mtHist"); const h = M.metricData?.history || []; if (!el || h.length < 2) { if (el) el.innerHTML = '<p class="sub">Günlük TVL/hacim geçmişi her gün birikiyor; birkaç gün sonra grafik burada görünür.</p>'; return; }
  PA.lineChart(el, [{ name: "TVL", data: h.map(r => [r.d, r.tvl]), color: "var(--c1)", w: 2 }, { name: "24s hacim", data: h.map(r => [r.d, r.vol24]), color: "var(--c3)", w: 1.6 }], { fmt: v => PA.big(v), label: "Metric TVL ve günlük hacim", h: 200, endLabels: true });
}
document.addEventListener("click", e => {
  const t = e.target;
  if (t.closest("#mtRpcSave") || t.closest("#mtRpcDel")) { const del = !!t.closest("#mtRpcDel"); let v = del ? "" : ($("#mtRpcIn")?.value || "").trim();
    if (/^[0-9a-f]{32}$/i.test(v)) v = "https://bsc-mainnet.nodereal.io/v1/" + v;   /* yalnızca NodeReal anahtarı yapıştırıldıysa tam adrese çevir */ const st = $("#mtRpcSt");
    if (!del && !/^https:\/\/[^\s"'<>]+$/.test(v)) { if (st) st.textContent = "Geçerli bir https:// adresi gir."; return; }
    try { if (del) localStorage.removeItem(BK); else localStorage.setItem(BK, v); localStorage.removeItem(HK); } catch { }
    CH[56].rpc = [...(del ? [] : [v]), ...CH[56].rpc.filter(u => u !== v && !/nodereal|ankr|infura|alchemy|quiknode|chainstack|getblock/i.test(u))]; CH[56].hist = undefined; CH[56].ok = 0;
    for (const k of Object.keys(LP)) if (k.endsWith("@56")) { LP[k].hi = 0; LP[k].lo = 0; LP[k].noHist = false; } lsave();
    if ($("#mtRpcIn")) $("#mtRpcIn").value = ""; if (st) st.textContent = del ? "Silindi." : "Kaydedildi; BNB geçmişi yeniden taranıyor…"; if (!del) histRpc(56).then(u => { if (st) st.textContent = u ? "Bu sunucu BNB geçmişini veriyor; tarama sürüyor." : "Bu sunucu geçmiş kaydı döndürmedi (anahtarı ya da planı kontrol et)."; lpAll(); }); return; }
  if (t.closest("#mtAdd")) { const a = $("#mtAddr").value.trim().toLowerCase(); if (!/^0x[0-9a-f]{40}$/.test(a)) { PA.toast?.("Geçerli bir EVM adresi gir"); return; } const m = ST(); if (!m.wallets.some(w => w.address === a)) m.wallets.push({ address: a, label: $("#mtLabel").value.trim(), manual: true }); PA.save(); render(); query(a); return; }
  const vh = t.closest("[data-mtvh]"); if (vh) { L.vh = vh.dataset.mtvh; render(); return; }
  const fc = t.closest("[data-mtfc]"); if (fc) { F.ch = fc.dataset.mtfc; feedDraw(); return; }
  const fme = t.closest("[data-mtfme]"); if (fme) { F.me = fme.dataset.mtfme === "1"; feedDraw(); return; }
  const fm = t.closest("[data-mtfm]"); if (fm) { F.min = +fm.dataset.mtfm; feedDraw(); return; }
  const qa = t.closest("[data-mtqa]"); if (qa) { e.preventDefault(); const a = qa.dataset.mtqa; const m = ST(); if (!m.wallets.some(w => w.address === a)) m.wallets.push({ address: a, label: "izlenen", manual: true }); PA.save(); query(a); return; }
  const q = t.closest("[data-mtq]"); if (q) { query(q.dataset.mtq); return; }
  const d = t.closest("[data-mtdel]"); if (d) { if (!confirm("Bu cüzdan Metric listesinden silinsin mi?")) return; const m = ST(); m.wallets = m.wallets.filter(w => w.address !== d.dataset.mtdel); delete L.q[d.dataset.mtdel]; PA.save(); render(); return; }
  const c = t.closest("[data-mtc]"); if (c) { L.chain = c.dataset.mtc; render(); return; }
  const s = t.closest("[data-mts]"); if (s) { L.sort = s.dataset.mts; render(); return; }
  const p = t.closest("[data-mtsel]"); if (p) { e.preventDefault(); L.sel = pools().find(x => x.pool === p.dataset.mtsel) || null; L.book = null; render(); book(); return; }
});
document.addEventListener("toggle", e => { if (e.target?.id !== "mtXLive" || !e.target.open) return; const box = $("#mtXFrame"); if (!box || box.firstChild) return;
  box.appendChild(PA.frame(`https://syndication.twitter.com/srv/timeline-profile/screen-name/metricxyz?dnt=true&theme=${PA.themeName?.() || "light"}&chrome=noheader%20nofooter&lang=tr`, 560));
  box.insertAdjacentHTML("beforeend", '<div class="sub mt"><a href="https://x.com/metricxyz" target="_blank" rel="noopener">@metricxyz X\'te aç ↗</a> · akış boş görünürse X oturum açmadan göstermeyi kısıtlamış olabilir; bağlantıdan aç.</div>'); }, true);
document.addEventListener("change", e => {
  const m = ST();
  if (e.target.id === "mtTh") { const v = PA.parseNum(e.target.value); if (v > 0) { W.th = v; wsave(); } }
  if (e.target.id === "mtGoal" || e.target.id === "mtTge") { m.goal = m.goal || {}; if (e.target.id === "mtGoal") { const v = PA.parseNum(e.target.value); m.goal.pts = v > 0 ? v : 0; } else m.goal.tge = e.target.value; PA.save(); render(); }
  if (e.target.id === "mtKL") { const v = PA.parseNum(e.target.value); if (v >= 0) { m.kL = v; PA.save(); render(); } }
  if (e.target.id === "mtBase") { const v = PA.parseNum(e.target.value); if (v >= 0) { m.baseTotal = v; PA.save(); render(); } }
  if (e.target.id === "mtBaseDate" && e.target.value) { m.baseDate = e.target.value; m.weeks = m.weeks.filter(w => w.end > m.baseDate); PA.save(); render(); }
  const wv = e.target.closest?.("[data-mtwv]"); if (wv) { const x = m.weeks.find(k => k.end === wv.dataset.mtwv); const v = PA.parseNum(wv.value); if (x) { x.vol = v > 0 ? v : 0; m.weeks.forEach(k => { if (k.est) k.pts = estWeek(k.end); }); PA.save(); render(); } return; }
  const w = e.target.closest?.("[data-mtw]"); if (w) { const x = m.weeks.find(k => k.end === w.dataset.mtw); const v = PA.parseNum(w.value); if (x && v >= 0) { x.pts = v; x.est = false; PA.save(); render(); } }
});
async function loadSnap() { try { M.metricData = await PA.getJSON("data/metric.json?t=" + Math.floor(Date.now() / 6e5)); } catch { } }
PA.views.metric = () => { setTimeout(liveNews, 1500); const xc = $("#mtXCard"); if (xc && !xc.firstChild) xc.innerHTML = '<details id="mtRpc"><summary><b>BNB geçmişi için kendi sunucun</b> <span class="sub">(isteğe bağlı, ücretsiz)</span></summary><p class="sub">Anahtarsız ücretsiz BNB sunucuları yalnızca son birkaç saatin kayıtlarını veriyor; bu yüzden eski BNB işlemlerin ve LP pozisyonların görünmeyebilir. NodeReal (nodereal.io → MegaNode, ücretsiz plan) ya da Ankr (ankr.com → RPC, ücretsiz anahtar) hesabından BNB Chain için aldığın <b>https://…</b> RPC adresini yapıştır. Adres yalnızca bu cihazda saklanır; yedeğe, depoya, sunucuya gitmez.</p><div class="row" style="gap:6px;flex-wrap:nowrap"><input id="mtRpcIn" type="password" autocomplete="off" placeholder="NodeReal anahtarı ya da https://… adresi" style="flex:1"><button class="btn" id="mtRpcSave">Kaydet</button><button class="btn" id="mtRpcDel">Sil</button></div><p class="sub" id="mtRpcSt"></p></details><details id="mtXLive"><summary><b>@metricxyz canlı akışı</b> <span class="sub">(doğrudan X\'ten, telefonunda yüklenir; sayfa yenilense de açık kalır)</span></summary><div id="mtXFrame" class="mt"></div></details>'; if (!L.started) { L.started = 1; loadSnap().then(render); live(); ST().wallets.forEach(w => query(w.address)); } render(); };
let tick = 0; setInterval(() => { tick++; if (!document.hidden && (!$("#t-metric")?.hidden || tick % 16 === 0)) live(); }, 15e3);
setTimeout(() => { loadSnap(); }, 4000);
let lpN = 0; setInterval(() => { lpN++; if (!document.hidden && L.lpStarted && (!$("#t-metric")?.hidden || lpN % 30 === 0)) lpAll(); }, 10e3);
setInterval(() => { if (!document.hidden && L.lpStarted && !$("#t-metric")?.hidden) lpQuick(); }, 10e3);
setInterval(() => { if (!document.hidden && !$("#t-metric")?.hidden) mineDraw(); }, 5e3);   /* "Benim işlemlerim" kartı 5 sn'de bir */
setInterval(() => { if (!document.hidden && !$("#t-metric")?.hidden && L.sel) book(); }, 5e3);
setInterval(() => { try { syncWeeks(); } catch { } }, 3600e3);
setInterval(async () => { if (document.hidden || $("#t-metric")?.hidden) return; try { M.xfeed = await PA.getJSON("data/xfeed.json?t=" + Date.now()); } catch { } liveNews(); const nh = $("#mtNews"); if (nh) nh.innerHTML = newsHtml(); }, 3 * 60e3);
PA.metricTotal = total;
const baseOneri = PA.views.oneri;
PA.views.oneri = () => { baseOneri(); const el = $("#mtRecs"); if (!el) return; if (!L.live && !L.started) { L.started = 1; loadSnap().then(() => live()); ST().wallets.forEach(w => query(w.address)); }
  const r = PA.metricRecs(); el.innerHTML = r.length ? `<ul style="margin:0 0 0 18px">${r.map(x => `<li>${x}</li>`).join("")}</ul><p class="sub">Ayrıntılar ve canlı veriler Metric sekmesinde.</p>` : '<p class="sub">Metric verisi yükleniyor…</p>'; };
})();
