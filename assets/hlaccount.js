/* Quantico – Hyperliquid hesabı canlı (PA.hlAcct)
   Hesap adresi: terminal kuruluysa onun ana cüzdanı, değilse Cüzdanlar'daki ilk EVM adresi (salt okunur).
   Bakiye/pozisyon/emirler doğrudan Hyperliquid'den okunur: işlem nereden yapılırsa yapılsın (Hyperliquid sitesi, trade.xyz,
   Entropi ya da bu terminal) ve yatırma nereden gönderilirse gönderilsin burada görünür.
   - Pozisyonlar 3 sn'de bir, fiyatlar 2 sn'de bir (canlı K/Z ve likidasyona uzaklık).
   - Yatırma/çekme/transfer ve dolumlar WebSocket ile anında gelir: bildirim + hesap yenilenir.
   Ana ekranda "Pozisyonlarım" kartı; Cüzdanlar'daki terminal kartı da aynı veriyi kullanır. */
"use strict";
(() => {
const { $, esc } = PA; const X = PA.hlx;
const A = PA.hlAcct = PA.hlAcct || { st: null, mids: {}, at: 0, user: null, ws: null, events: [] };
const short = a => a ? a.slice(0, 6) + "…" + a.slice(-4) : "";
const dexName = d => ({ "": "Hyperliquid", xyz: "trade[XYZ]", io: "Entropi" }[d] ?? d);
const fmtP = p => p == null || isNaN(p) ? "—" : PA.usd(p, p >= 1000 ? 1 : p >= 1 ? 2 : 5);
/* Hesap seçimi: elle seçilen > terminalin ana cüzdanı > Rabby/MetaMask'ta bağlı cüzdan > Cüzdanlar'daki EVM adreslerinden Hyperliquid bakiyesi olan */
const PICK = "pa-hl-acct"; A.scan = {}; A.connected = null;
const isAddr = a => /^0x[0-9a-fA-F]{40}$/.test(a || "");
A.manual = () => { try { return localStorage.getItem("pa-hl-manual") || null; } catch { return null; } };
A.candidates = () => [...new Set([A.manual(), X.agent()?.user, A.connected, ...(PA.S.wallets || []).map(w => w.address)].filter(isAddr).map(a => a.toLowerCase()))];
/* bu adresi Cüzdanlar'da 1. sıraya al (yoksa "Hyperliquid" etiketiyle en üste ekle) ve hesap olarak seç */
A.makeFirst = a => { a = a.toLowerCase(); const W = PA.S.wallets || (PA.S.wallets = []); const i = W.findIndex(w => (w.address || "").toLowerCase() === a);
  if (i > 0) W.unshift(W.splice(i, 1)[0]); else if (i < 0) W.unshift({ id: "w" + Date.now(), type: "evm", address: a, label: "Hyperliquid", include: true });
  PA.save(); A.pick(a); PA.renderSoon?.(); };
A.userOf = () => { let p = null; try { p = localStorage.getItem(PICK); } catch { } const C = A.candidates();
  if (p && C.includes(p)) return p; if (X.agent()?.user) return X.agent().user; if (A.connected) return A.connected;
  const funded = C.filter(a => (A.scan[a] || 0) > 0.01); return funded[0] || C[0] || null; };   // listedeki sıraya göre: 1. cüzdan önce
A.pick = a => { try { a ? localStorage.setItem(PICK, a) : localStorage.removeItem(PICK); } catch { } A.st = null; load().then(renderAll); };
/* tüm adaylarda hızlı bakiye taraması (perp + spot USDC + HIP-3 DEX'ler) */
async function scanAll() {
  try { const acc = await window.ethereum?.request?.({ method: "eth_accounts" }); if (acc?.[0] && isAddr(acc[0])) A.connected = acc[0].toLowerCase(); } catch { }
  const R = await Promise.all(A.candidates().map(u => X.quick(u)));
  A.diag = R; R.forEach(r => { if (!r.err) A.scan[r.user] = r.total; });
  A.scanAt = Date.now();
}

/* Gösterilen hesaplar: seçili hesap + terminal hesabı + bağlı cüzdan + bakiyesi olan diğer cüzdanlar (en fazla 4).
   Her hesap için dakikada bir tam tarama (hangi DEX'lerde bakiye/pozisyon var), 3 sn'de bir yalnızca o DEX'ler: Hyperliquid istek sınırına takılmaz. */
A.accts = A.accts || {};
A.shown = () => [...new Set([A.userOf(), X.agent()?.user, A.connected, ...A.candidates().filter(a => (A.scan[a] || 0) > 0.01)].filter(Boolean))].slice(0, 4);
const posMap = (dex, s) => (s?.assetPositions || []).map(ap => { const p = ap.position; return { dex, coin: p.coin, szi: +p.szi, entry: +p.entryPx, upnl: +p.unrealizedPnl,
  liq: p.liquidationPx ? +p.liquidationPx : null, lev: p.leverage?.value, cross: p.leverage?.type === "cross", ntl: +p.positionValue, roe: +p.returnOnEquity, fund: +(p.cumFunding?.sinceOpen || 0) }; });
async function loadAcct(u) {
  const a = A.accts[u] = A.accts[u] || { fullAt: 0, dexs: [""], st: null };
  if (!a.st || Date.now() - a.fullAt > 90e3) {
    const st = await X.state(u); a.st = st; a.fullAt = Date.now();
    a.dexs = [...new Set(["", ...st.positions.map(p => p.dex), ...Object.entries(st.perDex).filter(([, v]) => v > 0.01).map(([d]) => d === "hl" ? "" : d)])]; return;
  }
  const [R, sp] = await Promise.all([Promise.all(a.dexs.map(d => X.info(d ? { type: "clearinghouseState", user: u, dex: d } : { type: "clearinghouseState", user: u }).then(s => [d, s]).catch(() => [d, null]))),
    a.st.unified ? X.info({ type: "spotClearinghouseState", user: u }).catch(() => null) : null]);   // tek teminatta hesap değeri spot'ta: o da canlı
  if (R.some(([, s]) => !s)) return;   // hata: önceki veriyi koru
  if (sp) { const sl = await X.spotValue(sp); a.st = { ...a.st, spotList: sl, spotVal: sl.reduce((t, b) => t + b.usd, 0), usdcSpot: +((sp.balances || []).find(b => b.coin === "USDC")?.total || 0) }; }
  const keep = a.st.positions.filter(p => !a.dexs.includes(p.dex));
  a.st = { ...a.st, positions: [...keep, ...R.flatMap(([d, s]) => posMap(d, s))],
    eq: R.reduce((t, [, s]) => t + +(s.marginSummary?.accountValue || 0), 0) + Object.entries(a.st.perDex).filter(([d]) => !a.dexs.includes(d === "hl" ? "" : d)).reduce((t, [, v]) => t + v, 0),
    avail: +(R.find(([d]) => d === "")?.[1]?.withdrawable || a.st.avail) }; a.st = X.sums(a.st);
}
async function load() {
  const u = A.userOf(); if (!u) { A.st = null; return; }
  if (u !== A.user) { A.user = u; A.events = []; connect(); }
  const list = A.shown(); const errs = [];
  await Promise.all(list.map(x => loadAcct(x).catch(e => errs.push(String(e.message || e)))));
  const S = list.map(x => [x, A.accts[x]?.st]).filter(([, st]) => st);
  A.busy = errs.some(e => /HL_BUSY/.test(e)); const realErr = errs.find(e => !/HL_BUSY/.test(e)) || null;
  if (!S.length) { A.err = realErr; return; }
  A.st = { eq: S.reduce((t, [, st]) => t + st.eq, 0), avail: S.reduce((t, [, st]) => t + st.avail, 0), usdcSpot: S.reduce((t, [, st]) => t + st.usdcSpot, 0),
    spotVal: S.reduce((t, [, st]) => t + (st.spotVal || 0), 0), spotList: S.flatMap(([, st]) => st.spotList || []),
    positions: S.flatMap(([x, st]) => st.positions.map(p => ({ ...p, acct: x }))), orders: S.flatMap(([x, st]) => (st.orders || []).map(o => ({ ...o, acct: x }))),
    accts: S.map(([x, st]) => ({ user: x, eq: X.sums(st).total, n: st.positions.length })),
    total: S.reduce((t, [, st]) => t + X.sums(st).total, 0), equity: S.reduce((t, [, st]) => t + X.sums(st).equity, 0), unified: S.some(([, st]) => st.unified) };
  A.at = Date.now(); A.err = realErr;
}
async function mids() {
  const dexs = [...new Set((A.st?.positions || []).map(p => p.dex))]; if (!dexs.length) return; X.loadFund(dexs); X.loadXFund((A.st?.positions || []).map(p => p.coin));
  subBbo(); const t = Date.now();
  await Promise.all(dexs.map(async d => { try { const m = await X.info(d ? { type: "allMids", dex: d } : { type: "allMids" });
    for (const k in m) if (t - (A.bboAt[k] || 0) > 4000) A.mids[k] = m[k]; } catch { } }));   // canlı bbo varsa REST onu ezmez
}
/* canlı fiyat: pozisyon coinleri için Hyperliquid bbo (her değişimde); çizim en çok ~0,8 sn'de bir */
A.bboAt = {}; A.bboSub = new Set();
function subBbo() { const ws = A.ws; if (!ws || ws.readyState !== 1) return;
  const want = new Set(PA.curTab?.() === "panel" && PA.ekranda?.("hlPos") === false ? [] : (A.st?.positions || []).map(p => p.coin));
  for (const c of want) if (!A.bboSub.has(c)) { ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "bbo", coin: c } })); A.bboSub.add(c); }
  for (const c of [...A.bboSub]) if (!want.has(c)) { ws.send(JSON.stringify({ method: "unsubscribe", subscription: { type: "bbo", coin: c } })); A.bboSub.delete(c); } }
let bboT = 0, bboLast = 0;
function onBbo(d) { const q = d?.bbo; if (!d?.coin || !q?.[0] || !q?.[1]) return; A.mids[d.coin] = String((+q[0].px + +q[1].px) / 2); A.bboAt[d.coin] = Date.now();
  if (bboT || !vis() || PA.editing?.()) return; const w = Math.max(0, 800 - (Date.now() - bboLast));
  bboT = setTimeout(() => { bboT = 0; bboLast = Date.now(); if (vis() && !PA.editing?.()) { renderCard(); if (PA.curTab?.() === "cuzdan") PA.hlTermRender?.(); } }, w); }
/* canlı K/Z: son fiyatla yeniden hesap */
const live = p => { const m = +A.mids[p.coin] || null; const mark = m || (p.szi ? p.entry + p.upnl / p.szi : p.entry);
  const upnl = p.szi * (mark - p.entry); const margin = p.ntl / (p.lev || 1); return { ...p, mark, upnl, roe: margin ? upnl / (Math.abs(p.szi) * p.entry / (p.lev || 1)) : p.roe,
    toLiq: p.liq ? (p.szi > 0 ? (mark - p.liq) / mark : (p.liq - mark) / mark) * 100 : null }; };
A.livePositions = () => (A.st?.positions || []).map(live);
/* TP/SL ve beklenen kâr/zarar: (tetik − giriş) × kapanacak miktar, çıkış ücreti (~%0,045) düşülmüş; birden çok TP varsa hepsi dolarsa toplam */
const tpslOf = (coin, acct, p, list) => { const o = (list || A.st?.orders || []).filter(x => x.coin === coin && x.isTrigger && x.reduceOnly && (!acct || x.acct === acct));
  const tps = o.filter(x => /take profit/i.test(x.orderType || "")), sls = o.filter(x => /stop/i.test(x.orderType || ""));
  const r = { tp: tps.length ? +tps[0].triggerPx : null, sl: null, tpPnl: null, slPnl: null };
  if (p && p.szi) { const big = Math.abs(p.szi), dir = p.szi > 0 ? 1 : -1;
    /* SL: pozisyona en yakın (önce tetiklenecek) stop */
    const sl = sls.sort((a, b) => dir * (+b.triggerPx - +a.triggerPx))[0]; if (sl) r.sl = +sl.triggerPx;
    const pnl = x => { const t = +x.triggerPx, q = x.isPositionTpsl || !(+x.sz > 0) ? big : Math.min(+x.sz, big); return { q, v: dir * (t - p.entry) * q - t * q * 0.00045 }; };
    if (sl) r.slPnl = pnl(sl).v;
    if (p.liq > 0) r.liqPnl = dir * (p.liq - p.entry) * big;
    if (tps.length) { tps.sort((a, b) => dir * (+a.triggerPx - +b.triggerPx)); r.tp = +tps[0].triggerPx; let left = big, v = 0;
      for (const x of tps) { if (left <= 0) break; const y = pnl(x); const q = Math.min(y.q, left); v += y.v * q / y.q; left -= q; } r.tpPnl = v; r.tpN = tps.length; } }
  else if (sls[0]) r.sl = +sls[0].triggerPx;
  return r; };
/* mevcut TP/SL kontrolü (v265): stop yok, stop limit, eksik miktar, likidasyon ötesinde stop, ters tarafta tetik */
function tpCheck(p, list) { const o = (list || A.st?.orders || []).filter(x => x.coin === p.coin && x.isTrigger && x.reduceOnly && (!p.acct || !x.acct || x.acct === p.acct));
  const big = Math.abs(p.szi || 0), dir = p.szi > 0 ? 1 : -1, mark = p.mark || p.entry, out = []; if (!big) return out;
  const close = x => dir > 0 ? x.side === "A" : x.side === "B";
  const sls = o.filter(x => /stop/i.test(x.orderType || "") && close(x)), tps = o.filter(x => /take profit/i.test(x.orderType || "") && close(x));
  const cover = L => L.some(x => x.isPositionTpsl || !(+x.sz > 0)) ? 1 : L.reduce((a, x) => a + +x.sz, 0) / big;
  if (!sls.length) out.push({ bad: 1, t: "Stop yok" + (p.liq ? ": fiyat likidasyona giderse zarar ≈ " + PA.usd(Math.abs(dir * (p.liq - p.entry) * big), 0) : "") });
  else { const c = cover(sls); if (c < 0.995) out.push({ bad: 1, t: `Stop pozisyonun yalnızca %${Math.round(c * 100)}'ini kapatıyor` });
    if (sls.some(x => /stop limit/i.test(x.orderType || ""))) out.push({ bad: 1, t: "Stop limit emri: hızlı harekette dolmayabilir (kilit açıkken otomatik piyasa stopuna çevrilir)" });
    const near = sls.map(x => +x.triggerPx).sort((a, b) => dir * (b - a))[0];
    if (p.liq && dir * (near - p.liq) <= 0) out.push({ bad: 1, t: "Stop likidasyon fiyatının ötesinde: önce likidasyon olur" });
    if (dir * (near - mark) >= 0) out.push({ bad: 1, t: "Stop şimdiki fiyatın ters tarafında" }); }
  if (tps.length) { const c = cover(tps); if (c < 0.995) out.push({ t: `TP pozisyonun %${Math.round(c * 100)}'ini kapatıyor (kalanı açık kalır)` }); if (c > 1.005) out.push({ t: `TP'ler toplamı pozisyondan büyük (%${Math.round(c * 100)}); fazlası dolmaz` });
    if (tps.some(x => dir * (+x.triggerPx - mark) <= 0)) out.push({ t: "Bir TP şimdiki fiyatın ters tarafında (hemen tetiklenir)" }); }
  else out.push({ t: "TP yok" });
  const wrong = o.filter(x => !close(x)); if (wrong.length) out.push({ bad: 1, t: `${wrong.length} TP/SL emri pozisyonla aynı yönde (kapatmaz; eski pozisyondan kalmış olabilir)` });
  return out; }
const chkHtml = (p, list) => { const c = tpCheck(p, list); const bad = c.filter(x => x.bad);
  return `<div class="tpchk sub${bad.length ? " bad" : ""}">${bad.length ? "⚠ " : "✓ "}<b>TP/SL kontrolü:</b> ${c.length ? c.map(x => `<span class="${x.bad ? "neg" : ""}">${esc(x.t)}</span>`).join(" · ") : "stop ve TP tüm pozisyonu kapsıyor"}</div>`; };
PA.hlTpCheck = tpCheck; PA.hlTpChkHtml = chkHtml;
const expTxt = v => v == null ? "" : `<i class="${PA.cls(v)}">${v >= 0 ? "+" : "−"}${PA.usd(Math.abs(v), 2)}</i>`;

/* ---- anlık olaylar (WebSocket) ---- */
function connect() {
  try { A.ws?.close(); } catch { } const u = A.user; if (!u) return;
  const ws = A.ws = new WebSocket("wss://api.hyperliquid.xyz/ws");
  ws.onopen = () => { ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "userNonFundingLedgerUpdates", user: u } }));
    ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "userFills", user: u, aggregateByTime: true } }));
    ws._p = setInterval(() => { try { ws.send('{"method":"ping"}'); } catch { } }, 30000); A.bboSub = new Set(); subBbo(); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } const d = m.data || {};
    if (m.channel === "bbo") { A.bboLast = Date.now(); return onBbo(d); } if (m.channel === "pong" || m.channel === "subscriptionResponse") return; if (d.isSnapshot || d.user && d.user.toLowerCase() !== u) return;
    if (m.channel === "userNonFundingLedgerUpdates") for (const x of d.nonFundingLedgerUpdates || []) { const t = x.delta || {}; const amt = +(t.usdc || t.amount || 0);
      const lbl = { deposit: "Yatırma geldi", withdraw: "Çekim gönderildi", accountClassTransfer: "Hesap içi transfer", send: "USDC transferi", internalTransfer: "USDC transferi", subAccountTransfer: "Alt hesap transferi", spotTransfer: "Spot transfer" }[t.type] || t.type;
      note(`${lbl}: ${amt ? PA.usd(Math.abs(amt), 2) : ""}`, "hl-l-" + x.hash); }
    if (m.channel === "userFills") for (const f of d.fills || []) note(`${f.coin} ${f.dir || (f.side === "B" ? "Alış" : "Satış")}: ${f.sz} @ ${fmtP(+f.px)}${+f.closedPnl ? ` · K/Z ${PA.usd(+f.closedPnl, 2)}` : ""}`, "hl-f-" + f.hash + f.oid);
    if (m.channel === "userFills" && (d.fills || []).length) PA.hlHist?.refresh?.();
    clearTimeout(A._t); A._t = setTimeout(() => load().then(renderAll), 700); };
  ws.onclose = () => { clearInterval(ws._p); if (A.ws === ws) setTimeout(() => { if (A.ws === ws) connect(); }, 5000); };
}
/* v455: ölü bağlantı bekçisi: telefon uykudan dönünce WebSocket "açık görünüp" mesaj getirmeyebiliyor → canlı fiyat donuyordu.
   Pozisyon coini varken 10 sn bbo gelmezse (ya da sayfaya dönüşte) hemen yeniden bağlanır. */
A.bboLast = 0;
const wsStale = () => A.ws && A.ws.readyState === 1 && A.bboSub?.size && A.bboLast && Date.now() - A.bboLast > 10e3;
setInterval(() => { if (!document.hidden && wsStale()) { A.bboLast = Date.now(); connect(); } }, 2000);
document.addEventListener("visibilitychange", () => { if (document.hidden || !A.user) return; if (!A.ws || A.ws.readyState > 1 || (A.bboSub?.size && Date.now() - (A.bboLast || 0) > 5e3)) { A.bboLast = Date.now(); connect(); } });
function note(txt, id) { A.events.unshift({ t: Date.now(), txt }); A.events.length = Math.min(A.events.length, 20); PA.toast?.(txt); PA.notify?.(id, "Hyperliquid", txt, 6); }

/* telefonda pozisyon kartları (tablo yerine); Cüzdanlar terminali de kullanır */
function posCards(P, attr, canClose) { return `<div class="poscards mt">${P.map(p => { const ts = tpslOf(p.coin, p.acct, p); const danger = p.toLiq != null && p.toLiq < 10; const f = X.fundTxt(p, p.mark);
        return `<div class="pcard"><div class="flex" style="flex-wrap:nowrap"><a href="#" class="vcoin" style="display:inline-flex;min-width:0" data-asset="${p.dex ? "us" : "crypto"}|${esc(p.coin.split(":").pop())}|${esc(p.dex ? p.coin : "")}">${PA.hlIcon ? PA.hlIcon(p.coin, 22) : ""}<b>${esc(p.coin.split(":").pop())}</b></a>
          <span class="pill ${p.szi > 0 ? "good" : "bad"}">${p.szi > 0 ? "LONG" : "SHORT"} ${p.lev || ""}x</span>${!p.dex && PA.bot?.st?.owned?.[p.coin] ? '<span class="pill good">bot</span>' : ""}<span style="flex:1"></span>
          <span class="r ${PA.cls(p.upnl)}" style="text-align:right"><b class="mono">${PA.usd(p.upnl, 2)}</b> <span class="sub ${PA.cls(p.upnl)}">${PA.pct(p.roe * 100, 1)}</span></span></div>
          <div class="pkv"><div><span>Büyüklük</span><b>${PA.usd(Math.abs(p.szi) * p.mark, 0)}</b></div><div><span>Giriş</span><b>${fmtP(p.entry)}</b></div><div><span>Şimdi</span><b>${fmtP(p.mark)}</b></div>
            <div><span>Likidasyon</span><b class="${danger ? "neg" : ""}">${fmtP(p.liq)}</b>${p.toLiq != null ? `<i>%${PA.num(p.toLiq, 1)} uzakta</i>` : ""}${expTxt(ts.liqPnl)}</div><div><span>TP${ts.tpN > 1 ? " (" + ts.tpN + ")" : ""}</span><b class="pos">${ts.tp ? fmtP(ts.tp) : "—"}</b>${expTxt(ts.tpPnl)}</div><div><span>SL</span><b class="neg">${ts.sl ? fmtP(ts.sl) : "—"}</b>${expTxt(ts.slPnl)}</div></div>
          ${ts.tpPnl != null || ts.slPnl != null ? `<div class="pexp sub" title="Tetik fiyatından kapanırsa, çıkış ücreti (~%0,045) düşülmüş tahmin. Stop piyasa emriyse kayma olabilir.">Beklenen: ${ts.tpPnl != null ? `TP'de <b class="pos">+${PA.usd(Math.abs(ts.tpPnl), 2)}</b>` : "TP yok"} · ${ts.slPnl != null ? `SL'de <b class="${PA.cls(ts.slPnl)}">${ts.slPnl >= 0 ? "+" : "−"}${PA.usd(Math.abs(ts.slPnl), 2)}</b>` : "SL yok"}${ts.tpPnl != null && ts.slPnl < 0 ? ` · R:R 1:${PA.num(ts.tpPnl / -ts.slPnl, 1)}` : ""}${ts.liqPnl != null ? ` · likidasyonda <b class="neg">−${PA.usd(Math.abs(ts.liqPnl), 2)}</b>${p.cross ? `<div class="sub" style="margin-top:3px">Çapraz teminat: likidasyondaki kayıp ≈ hesaptaki serbest teminat. Pozisyonu küçültmek likidasyon fiyatını uzaklaştırır, bu tutarı pek azaltmaz; kaybı sınırlayan stoptur.</div>` : ""}` : ""}</div>` : ts.liqPnl != null ? `<div class="pexp sub">Stop yok: likidasyona kadar zarar <b class="neg">−${PA.usd(Math.abs(ts.liqPnl), 2)}</b></div>` : ""}
          ${chkHtml(p)}
          ${canClose(p) ? `<button class="btn sm" style="width:100%;margin-top:8px" data-hltpe="${esc(p.coin)}">${ts.tp || ts.sl ? "TP/SL düzenle" : "TP/SL ekle"}</button>` : ""}
          <div class="pfund"><span class="sub">Fonlama</span> ${f.gotH}${f.rateH ? ` <span class="sub">${f.rateH}</span>` : ""}${f.xH}</div>
          ${canClose(p) ? `<button class="btn sm" style="width:100%;margin-top:8px" ${attr}="${esc(p.coin)}">Kapat</button>` : ""}</div>`; }).join("")}</div>`; }
PA.hlPosCards = (P, attr, canClose) => posCards(P.map(live), attr, canClose || (() => true));
/* ---- elle TP/SL (Hyperliquid "TP/SL ekle" gibi): fiyat ya da kâr/zarar % (teminata göre, kaldıraçlı), miktar, önizleme ---- */
function tpEdit(coin, P1, list) {
  const P0 = P1 || (A.st?.positions || []).find(x => x.coin === coin); if (!P0) { PA.toast?.("Pozisyon bulunamadı"); return; }
  const p = P1 ? { ...P1, coin, mark: P1.mark || +A.mids[coin] || P1.entry } : live(P0), ts = tpslOf(coin, p.acct, p, list), dir = p.szi > 0 ? 1 : -1, big = Math.abs(p.szi), lev = +p.lev || 1;
  let md = $("#tpEd"); if (!md) { md = document.createElement("div"); md.id = "tpEd"; md.className = "modal"; md.setAttribute("role", "dialog"); md.setAttribute("aria-modal", "true"); document.body.appendChild(md); }
  const nm = esc(coin.split(":").pop());
  md.innerHTML = `<div class="mbox tpbox"><div class="flex"><b>${nm} ${dir > 0 ? "LONG" : "SHORT"} ${lev}x · TP/SL</b><span style="flex:1"></span><button class="btn sm" data-tpx>✕</button></div>
    <div class="sub mt">Giriş <b class="mono">${fmtP(p.entry)}</b> · şimdi (mark) <b class="mono">${fmtP(p.mark)}</b> · büyüklük ${PA.usd(big * p.mark, 0)}${p.liq ? ` · likidasyon ${fmtP(p.liq)}` : ""}</div>
    <div class="tpgrid mt"><label>TP fiyatı<input id="tpP" inputmode="decimal" autocomplete="off" value="${ts.tp ?? ""}"></label><label>Kâr %<input id="tpR" inputmode="decimal" autocomplete="off"></label>
      <label>SL fiyatı<input id="slP" inputmode="decimal" autocomplete="off" value="${ts.sl ?? ""}"></label><label>Zarar %<input id="slR" inputmode="decimal" autocomplete="off"></label></div>
    <div class="row mt" style="gap:6px;align-items:center;flex-wrap:wrap"><span class="sub">Miktar</span>${[25, 50, 75, 100].map(v => `<button class="btn sm${v === 100 ? " on" : ""}" data-tpf="${v}">%${v}</button>`).join("")}</div>
    <label class="mt" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" id="tpRep" checked style="width:auto;flex:none;margin-top:3px"><span class="sub">Mevcut TP/SL emirlerini değiştir (girdiğin türdeki eski emirler iptal edilir)</span></label>
    <div id="tpPrev" class="note mt"></div><div class="row mt" style="gap:6px"><button class="btn pri" id="tpGo" style="flex:1">Kaydet</button><button class="btn" data-tpx>Vazgeç</button></div>
    <p class="sub mt">Tetik MARK fiyatına göredir. TP limit, SL tetiklenince ${X.tpslCfg().slLim ? "limit" : "piyasa"} emri olur (Terminal → Emir ayarları). Kâr/zarar % teminata göredir: fiyat değişimi × kaldıraç (Hyperliquid'deki gibi). %100 seçiliyse pozisyon büyüyüp küçülse de tümünü kapatır.</p></div>`;
  md.hidden = false; let frac = 1;
  const num = id => { const v = parseFloat(String($("#" + id).value).replace(/\s/g, "").replace(",", ".")); return isFinite(v) && v > 0 ? v : null; };
  const pxOfR = (r, sgn) => p.entry * (1 + sgn * dir * r / 100 / lev), rOfPx = (x, sgn) => sgn * dir * (x - p.entry) / p.entry * lev * 100;
  const pnl = x => { const q = big * frac; return dir * (x - p.entry) * q - x * q * 0.00045; };
  const prev = () => { const tp = num("tpP"), sl = num("slP"), out = [], warn = [];
    if (tp) { out.push(`TP'de <b class="pos">${pnl(tp) >= 0 ? "+" : "−"}${PA.usd(Math.abs(pnl(tp)), 2)}</b>`); if (dir * (tp - p.mark) <= 0) warn.push("TP şimdiki fiyatın " + (dir > 0 ? "altında" : "üstünde") + ": hemen tetiklenir"); }
    if (sl) { out.push(`SL'de <b class="neg">${pnl(sl) >= 0 ? "+" : "−"}${PA.usd(Math.abs(pnl(sl)), 2)}</b>`); if (dir * (sl - p.mark) >= 0) warn.push("SL şimdiki fiyatın " + (dir > 0 ? "üstünde" : "altında") + ": hemen tetiklenir");
      if (p.liq && dir * (sl - p.liq) <= 0) warn.push("SL likidasyon fiyatının ötesinde: önce likidasyon olur"); }
    if (tp && sl && pnl(sl) < 0) out.push(`R:R 1:${PA.num(pnl(tp) / -pnl(sl), 1)}`);
    $("#tpPrev").innerHTML = (out.length ? `Beklenen (${frac < 1 ? "%" + Math.round(frac * 100) + " · " : ""}ücret düşülmüş): ${out.join(" · ")}` : "TP ya da SL fiyatı gir") + warn.map(w => `<div class="neg">⚠ ${w}</div>`).join(""); };
  const sync = (src) => { const tp = num("tpP"), sl = num("slP"), tr = num("tpR"), sr = num("slR");
    if (src === "tpP") $("#tpR").value = tp ? PA.num(rOfPx(tp, 1), 1) : ""; if (src === "slP") $("#slR").value = sl ? PA.num(-rOfPx(sl, 1), 1) : "";
    if (src === "tpR") $("#tpP").value = tr ? String(X.px(pxOfR(tr, 1), M.sz ?? 4)) : ""; if (src === "slR") $("#slP").value = sr ? String(X.px(pxOfR(sr, -1), M.sz ?? 4)) : "";
    prev(); };
  let M = {}; X.meta().then(mm => { M = mm.coins[coin] || {}; }).catch(() => { });
  sync("tpP"); sync("slP");
  md.oninput = e => { if (e.target.id) sync(e.target.id); };
  md.onclick = async e => {
    if (e.target === md || e.target.closest("[data-tpx]")) { md.hidden = true; return; }
    const f = e.target.closest("[data-tpf]"); if (f) { frac = +f.dataset.tpf / 100; md.querySelectorAll("[data-tpf]").forEach(b => b.classList.toggle("on", b === f)); prev(); return; }
    if (!e.target.closest("#tpGo")) return;
    const tp = num("tpP"), sl = num("slP"); if (!tp && !sl) { PA.toast?.("TP ya da SL fiyatı gir"); return; }
    if (tp && dir * (tp - p.mark) <= 0 && !confirm("TP şimdiki fiyatın ters tarafında, hemen tetiklenir. Yine de gönderilsin mi?")) return;
    if (sl && dir * (sl - p.mark) >= 0 && !confirm("SL şimdiki fiyatın ters tarafında, hemen tetiklenir (pozisyon kapanır). Yine de gönderilsin mi?")) return;
    if (sl && ts.sl && dir * (ts.sl - sl) > 0 && $("#tpRep").checked && !confirm(`⚠ Stop UZAKLAŞIYOR: ${fmtP(ts.sl)} → ${fmtP(sl)}\nKayıp ≈ ${PA.usd(Math.abs(pnl(ts.sl)), 2)} → ${PA.usd(Math.abs(pnl(sl)), 2)}. Devam edilsin mi?`)) return;
    const b = $("#tpGo"); b.disabled = true; b.textContent = "Gönderiliyor…";
    try { const r = await X.setTpsl(coin, { tp, sl, frac, replace: $("#tpRep").checked }); md.hidden = true;
      PA.toast?.(`${nm} TP/SL kuruldu${r.canceled ? ` (${r.canceled} eski emir iptal)` : ""}`); }
    catch (er) { b.disabled = false; b.textContent = "Kaydet"; PA.toast?.("Hata: " + (er.message || er)); $("#tpPrev").insertAdjacentHTML("beforeend", `<div class="neg">Hata: ${esc(er.message || er)}</div>`); return; }
    load().then(renderAll); };
}
PA.hlTpEdit = tpEdit;
/* ---- ana ekran: Pozisyonlarım ---- */
/* kart iki bölüm: üstte pozisyonlar (sık yeniden çizilir), altta işlem geçmişi (hlhist.js, ayrı çizilir) */
const slot = el => { let m = el.querySelector(":scope > #hlPosMain"); if (!m) { el.innerHTML = '<div id="hlPosMain"></div><div id="hlHist"></div>'; m = el.firstChild; } return m; };
let renderCard = function () {
  const el = $("#hlPos"); if (!el) return; const u = A.userOf(); const s = A.st;
  if (!u) { el.hidden = false; slot(el).innerHTML = `<h2 style="margin:0">Pozisyonlarım</h2><p class="sub mt">Hyperliquid hesabının adresini yapıştır (ya da uygulamayı Rabby tarayıcısında aç); bakiye ve pozisyonlar otomatik görünür.</p>
    <div class="row mt" style="gap:6px;flex-wrap:nowrap"><input id="hlManual" class="notranslate" placeholder="0x… Hyperliquid adresi" autocomplete="off" style="flex:1"><button class="btn sm" id="hlManualGo">Ekle ve 1. yap</button></div>`; return; } el.hidden = false;
  const P = (s?.positions || []).map(live); const tot = P.reduce((a, p) => a + p.upnl, 0); const ro = !X.agent();
  const C = A.candidates(); const wasOpen = !!el.querySelector("#hlAcctBox")?.open;
  PA.setHTML(slot(el), `<div class="flex"><h2 style="margin:0">Pozisyonlarım</h2><span class="sub">${ro ? "salt okunur · " : ""}<a href="https://app.hyperliquid.xyz/portfolio" target="_blank" rel="noopener">Hyperliquid'de aç ↗</a></span></div>
    ${s ? `<div class="grid g4 mt"><div class="stat"><div class="k">Hesap değeri${s.unified ? "" : " (perp + spot)"}</div><div class="v sm">${PA.usd(s.total ?? s.eq + (s.spotVal ?? s.usdcSpot), 2)}</div><div class="d">${s.unified ? `<span title="Tek teminat: pozisyon teminatı ${PA.usd(s.eq, 2)} spot bakiyenin içinde, iki kez sayılmaz">tek teminat</span>` : `perp ${PA.usd(s.eq, 2)} · spot ${PA.usd(s.spotVal ?? s.usdcSpot, 2)}`}${(s.spotList || []).filter(b => b.usd > 0.01).length ? " (" + s.spotList.filter(b => b.usd > 0.01).map(b => `${PA.num(b.total, 4)} ${esc(b.coin)}`).join(", ") + ")" : ""} · kullanılabilir ${PA.usd(s.avail, 2)}</div></div>
      <div class="stat"><div class="k">Açık K/Z (canlı)</div><div class="v sm ${PA.cls(tot)}">${PA.usd(tot, 2)}</div><div class="d">${P.length} pozisyon${(s.accts || []).length > 1 ? " · " + s.accts.length + " hesap" : ""} · ${PA.big(P.reduce((a, p) => a + Math.abs(p.szi) * p.mark, 0))}</div></div>
      <div class="stat"><div class="k">Kaldıraç (hesap)</div><div class="v sm">${(s.total ?? s.eq) > 0 ? PA.num(P.reduce((a, p) => a + Math.abs(p.szi) * p.mark, 0) / (s.total ?? s.eq), 2) + "x" : "—"}</div><div class="d">pozisyon ÷ hesap değeri</div></div>
      <div class="stat"><div class="k">Açık emir</div><div class="v sm">${s.orders.length}</div><div class="d">${A.busy || X.busy() ? "Hyperliquid yoğun, kısa süre bekleniyor · " : ""}güncelleme ${(() => { const s2 = Math.max(0, Math.round((Date.now() - A.at) / 1000)); return s2 < 10 ? "az önce" : Math.round(s2 / 10) * 10 + " sn önce"; })()}</div></div></div>` : `<p class="sub mt">${A.err ? "Okunamadı: " + esc(A.err) : X.busy() ? "Hyperliquid yoğun; birkaç saniye içinde yeniden denenecek…" : "Hesap yükleniyor…"}</p>`}
    ${P.length ? posCards(P, "data-hpclose", p => X.agent()?.user === p.acct) : ""}
    ${P.length ? `<div class="scroll mt"><table class="compact" style="min-width:660px"><tr><th>Varlık</th><th>Yön</th><th class="r">Büyüklük</th><th class="r">Giriş / şimdi</th><th class="r">K/Z</th><th class="r" title="Açılıştan beri alınan (+) / ödenen (−) fonlama; saatlik oran ve bir sonraki saat başı tahmini">Fonlama</th><th class="r">Likidasyon</th><th class="r" title="Tetik fiyatı ve oradan kapanırsa beklenen kâr/zarar (ücret düşülmüş)">TP / SL · beklenen</th><th></th></tr>
      ${P.map(p => { const ts = tpslOf(p.coin, p.acct, p); const danger = p.toLiq != null && p.toLiq < 10;
        return `<tr><td><a href="#" class="vcoin" style="display:inline-flex" data-asset="${p.dex ? "us" : "crypto"}|${esc(p.coin.split(":").pop())}|${esc(p.dex ? p.coin : "")}">${PA.hlIcon ? PA.hlIcon(p.coin, 18) : ""}<b>${esc(p.coin.split(":").pop())}</b></a> ${!p.dex && PA.bot?.st?.owned?.[p.coin] ? '<span class="pill good">bot</span> ' : ""}<span class="sub">${dexName(p.dex)}${(s.accts || []).length > 1 ? " · " + short(p.acct) : ""}</span></td>
          <td class="${p.szi > 0 ? "pos" : "neg"}"><b>${p.szi > 0 ? "LONG" : "SHORT"}</b> ${p.lev || ""}x</td><td class="r">${PA.usd(Math.abs(p.szi) * p.mark, 0)}<div class="sub">${Math.abs(p.szi)}</div></td>
          <td class="r">${fmtP(p.entry)}<div class="sub">${fmtP(p.mark)}</div></td>
          <td class="r ${PA.cls(p.upnl)}"><b>${PA.usd(p.upnl, 2)}</b><div>${PA.pct(p.roe * 100, 1)}</div></td>
          <td class="r" >${X.fundTxt(p, p.mark).html}</td>
          <td class="r ${danger ? "neg" : ""}">${fmtP(p.liq)}<div class="sub">${p.toLiq != null ? "%" + PA.num(p.toLiq, 1) + " uzakta" : "—"}${ts.liqPnl != null ? ` <span class="neg">−${PA.usd(Math.abs(ts.liqPnl), 0)}</span>` : ""}</div></td>
          <td class="r sub">${ts.tp ? fmtP(ts.tp) : "—"}${ts.tpPnl != null ? ` <span class="pos">+${PA.usd(Math.abs(ts.tpPnl), 2)}</span>` : ""}<div>${ts.sl ? fmtP(ts.sl) : "—"}${ts.slPnl != null ? ` <span class="${PA.cls(ts.slPnl)}">${ts.slPnl >= 0 ? "+" : "−"}${PA.usd(Math.abs(ts.slPnl), 2)}</span>` : ""}</div></td>
          <td>${X.agent()?.user === p.acct ? `<button class="btn sm" data-hltpe="${esc(p.coin)}">TP/SL</button> <button class="btn sm" data-hpclose="${esc(p.coin)}">Kapat</button>` : ""}</td></tr>`; }).join("")}</table></div>`
      : s ? '<p class="sub mt">Açık pozisyon yok. Bir habere ya da varlığa dokunup grafiğin altından işlem açabilirsin.</p>' : ""}
    ${A.events.length ? `<div class="sub mt">Son olaylar: ${A.events.slice(0, 3).map(e => `${new Date(e.t).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} ${esc(e.txt)}`).join(" · ")}</div>` : ""}
    <details class="mt" id="hlAcctBox"><summary class="sub">Hesap ayarları: ${short(u)} · hesap değiştir, adres ekle, tanılama</summary>${ro ? '<p class="sub mt">Bu, Cüzdanlar\'daki adresinin Hyperliquid hesabı (salt okunur). İşlem için Cüzdanlar → Hyperliquid işlem terminali → "Terminali kur".</p>' : ""}
    <div class="row mt" style="gap:6px;align-items:center;flex-wrap:wrap"><span class="sub">Hesap</span><select id="hlAcctSel" class="notranslate" style="width:auto;max-width:100%">${C.map(a => `<option value="${a}" ${a === u ? "selected" : ""}>${short(a)}${A.scan[a] != null ? " · " + PA.usd(A.scan[a], 2) : ""}${a === A.connected ? " (bağlı cüzdan)" : ""}${a === X.agent()?.user ? " (terminal)" : ""}</option>`).join("")}</select><button class="btn sm" id="hlRescan">Yenile</button>${u && (PA.S.wallets || [])[0]?.address?.toLowerCase() !== u ? `<button class="btn sm" id="hlFirst">Bu hesabı 1. cüzdan yap</button>` : ""}</div>
    <div class="row mt" style="gap:6px;flex-wrap:nowrap"><input id="hlManual" class="notranslate" placeholder="Hyperliquid adresini yapıştır (0x…)" autocomplete="off" style="flex:1"><button class="btn sm" id="hlManualGo">Ekle ve 1. yap</button></div>
    <details class="mt"><summary class="sub">Hesap tanılama</summary><div class="sub mt">${(A.diag || []).map(r => `<div><b class="mono">${short(r.user)}</b>${r.user === u ? " (seçili)" : ""}: ${r.err ? '<span class="neg">okunamadı: ' + esc(r.err) + "</span>" : `toplam ${PA.usd(r.total, 2)} · perp ${PA.usd(r.perp, 2)} · trade[XYZ] ${PA.usd(r.xyz, 2)} · Entropi ${PA.usd(r.io, 2)} · spot ${PA.usd(r.spotVal, 2)}${r.spot.length ? " [" + r.spot.map(b => `${PA.num(b.total, 4)} ${esc(b.coin)}`).join(", ") + "]" : ""}`}</div>`).join("") || "Tarama bekleniyor"}
      <div class="mt">Sürüm ${esc(document.querySelector('meta[name="app-version"]')?.content || "?")} · terminal ${X.agent() ? "kurulu (" + short(X.agent().user) + ")" : "kurulu değil"} · bağlı cüzdan ${A.connected ? short(A.connected) : "yok"}</div></div></details>
    </details>`);
}
const _rc = renderCard;
renderCard = function () { const el = $("#hlPos"); if (el?.firstChild && PA.curTab?.() === "panel" && PA.ekranda?.("hlPos") === false) return; const was = !!el?.querySelector("#hlAcctBox")?.open; _rc(); if (was) { const d = el?.querySelector("#hlAcctBox"); if (d) d.open = true; } PA.hlHist?.tick?.(); };
function renderAll() { renderCard(); if (PA.curTab?.() === "cuzdan") PA.hlTermRender?.(); }
document.addEventListener("change", e => { if (e.target.id === "hlAcctSel") A.pick(e.target.value); });
document.addEventListener("click", async e => {
  if (e.target.closest("#hlFirst")) { A.makeFirst(A.userOf()); PA.toast?.("Hyperliquid hesabı 1. cüzdan yapıldı"); return; }
  if (e.target.closest("#hlManualGo")) { const v = ($("#hlManual")?.value || "").trim(); if (!isAddr(v)) { PA.toast?.("Geçerli bir 0x adresi yapıştır"); return; }
    try { localStorage.setItem("pa-hl-manual", v.toLowerCase()); } catch { } A.makeFirst(v); await scanAll(); await load(); renderAll(); PA.toast?.("Hyperliquid hesabı eklendi"); return; }
  if (e.target.closest("#hlRescan")) { await scanAll(); await load(); renderAll(); PA.toast?.("Hyperliquid hesapları tarandı"); return; }
  const te = e.target.closest("[data-hltpe]"); if (te) { tpEdit(te.dataset.hltpe); return; }
  const c = e.target.closest("[data-hpclose]"); if (!c) return; if (!confirm(c.dataset.hpclose + " pozisyonu piyasadan kapatılsın mı?")) return;
  try { await X.close(c.dataset.hpclose, 1); PA.toast?.(c.dataset.hpclose + " kapatma emri gönderildi"); } catch (er) { PA.toast?.("Hata: " + (er.message || er)); } load().then(renderAll);
});
const vis = () => { const t = PA.curTab?.(); return !document.hidden && (t === "cuzdan" || t === "bot" || t === "panel" && PA.ekranda?.("hlPos") !== false); };   /* kart ekranda değilse canlı fiyat da inmez; dolum ve yatırma bildirimleri sürer */
let n = 0;
setInterval(() => { if (!document.hidden && PA.curTab?.() === "cuzdan" && A.st) PA.renderStrategy?.("cuzdan"); }, 10e3);
setInterval(async () => { if (!vis() || !A.userOf() || X.busy()) return; n++; await mids(); if (n % 2 === 0 || A.userOf() !== A.user) await load(); if (!PA.editing?.()) renderCard(); }, 2000);
const base = PA.views.panel; if (base) PA.views.panel = () => { base(); renderCard(); if (Date.now() - A.at > 5000) load().then(renderAll); };
document.addEventListener("DOMContentLoaded", () => PA.ekranaGelince?.("hlPos", () => { renderCard(); subBbo(); load().then(renderAll); }, subBbo));
PA.hlPosRender = () => { renderCard(); if (Date.now() - A.at > 5000) load().then(renderAll); };
setTimeout(async () => { await scanAll(); if (A.userOf()) load().then(renderAll); else renderCard(); }, 2500);
setInterval(() => { if (!document.hidden && Date.now() - (A.scanAt || 0) > (vis() ? 60e3 : 3e5)) scanAll();   /* v915: pozisyon sekmeleri kapalıyken 5 dk'da bir */ }, 30e3);
})();
