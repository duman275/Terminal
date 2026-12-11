/* Cybernetic – Borsa akışları (#t-borsa, PA.views.borsa)
   BTC / ETH / SOL / HYPE (VAR: TGE sonrası) için borsa rezervleri + canlı blok blok giriş/çıkış.
   - Rezerv: data/cexflow.json (DefiLlama borsa takibi; sunucu en çok 2 saatte bir) + bu oturumda görülen canlı akış.
   - Canlı akış: data/cexbook.json'daki herkese açık borsa adresleriyle tarayıcıda zincir okunur:
     BTC her yeni blokta tüm işlemler (mempool.space WebSocket blok bildirimi → blockchain.info rawblock, yoksa mempool.space sayfaları),
     ETH her blok (publicnode eth_getBlockByNumber), SOL adres bakiyeleri 10 sn'de bir (publicnode getMultipleAccounts),
     HYPE HyperCore spot bakiyeleri 20 sn'de bir (Hyperliquid info).
   Canlı bağlantılar yalnızca sekme açıkken; çıkınca 60 sn sonra kapanır. Çizim en çok ~1 sn'de bir. Kişisel veri yok. */
"use strict";
(() => {
const { $, esc } = PA;
const COINS = ["BTC", "ETH", "SOL", "HYPE", "USD", "VAR"];
const NAME = c => c === "USD" ? "USDT+USDC" : c;
const DEC = { BTC: 2, ETH: 1, SOL: 0, HYPE: 0, VAR: 0, USD: 0 };
const KEY = "pa-cf-coin";
const F = PA.cflow = { coin: (() => { try { return localStorage.getItem(KEY) || "BTC"; } catch { return "BTC"; } })(),
  res: null, resAt: 0, book: null, bookAt: 0, idx: {}, ent: {}, eidx: {}, wal: {}, px: {}, pxAt: 0, L: {}, dirty: true, raf: 0, stopT: 0 };
const on = () => PA.curTab?.() === "borsa" && !document.hidden;
const nfmt = (v, c) => PA.num(v, Math.abs(v) >= 1000 ? 0 : DEC[c] ?? 2);
const sgn = (v, c) => (v > 0 ? "+" : v < 0 ? "−" : "") + nfmt(Math.abs(v), c);
const usd = (v, c) => F.px[c] ? PA.big(v * F.px[c]) : "";
const tUTC = t => new Date(t).toISOString().slice(11, 19);
/* Tron adresi (T…, base58check) → EVM biçimi "0x" + 20 bayt (TronGrid olaylarındaki biçim) */
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz", TRXRX = /^T[1-9A-HJ-NP-Za-km-z]{33}$/, trxC = new Map();
function trxHex(a) { let h = trxC.get(a); if (h) return h; let n = 0n; for (const ch of a) { const i = B58.indexOf(ch); if (i < 0) return ""; n = n * 58n + BigInt(i); }
  h = "0x" + n.toString(16).padStart(50, "0").slice(2, 42); trxC.set(a, h); return h; }
const isTrx = a => TRXRX.test(String(a || ""));
const norm = (c, a) => c === "BTC" || c === "SOL" ? a : c === "USD" && isTrx(a) ? trxHex(a) : String(a || "").toLowerCase();
const lab = (c, a) => { const k = norm(c, a); const ex = F.idx[c]?.get(k); if (ex) return { n: ex, k: "ex" }; const en = F.eidx[c]?.get(k); return en ? { n: en, k: "ent" } : null; };
const BIGKEY = "pa-cf-big", NTFKEY = "pa-cf-ntf";
const ntfTh = () => { try { return +localStorage.getItem(NTFKEY) || 0; } catch { return 0; } };
const st = c => F.L[c] || (F.L[c] = { blocks: [], since: Date.now(), tin: 0, tout: 0, ex: {}, err: "", src: "", last: 0, bal: {}, busy: false });

/* ---------- veri dosyaları ---------- */
async function loadFiles() {
  const now = Date.now();
  if (now - F.resAt > 10 * 60e3) { try { F.res = await PA.getJSON("data/cexflow.json?t=" + Math.floor(now / 600e3)); F.resAt = now; F.dirty = true; } catch { F.resAt = now - 8 * 60e3; } }
  if (now - F.bookAt > 6 * 3600e3) {
    try { const b = await PA.getJSON("data/cexbook.json?t=" + Math.floor(now / 3600e3)); F.book = b.book || {}; { const U = {}; for (const [ex, l] of Object.entries(F.book.ETH || {})) U[ex] = [...l]; for (const [ex, l] of Object.entries(F.book.TRX || {})) (U[ex] = U[ex] || []).push(...l); F.book.USD = U; } F.bookAt = now; F.ent = b.ent || {}; F.wal = b.wal || {};
      F.idx = {}; for (const [c, m] of Object.entries(F.book)) { const ix = F.idx[c] = new Map(); for (const [ex, lst] of Object.entries(m)) for (const a of lst) ix.set(norm(c, a), ex); }
      F.eidx = {}; for (const [c, l] of Object.entries(F.ent)) { const ix = F.eidx[c] = new Map(); for (const e of l) for (const a of e.a) ix.set(norm(c, a), e.n); }
      F.dirty = true;
    } catch { F.bookAt = now - 5.9 * 3600e3; } }
}
async function loadPx() {
  if (Date.now() - F.pxAt < 30e3) return; F.pxAt = Date.now();
  try { const [m, c] = await PA.hlCtx(null, 15e3); m.universe.forEach((u, i) => { if (["BTC", "ETH", "SOL", "HYPE"].includes(u.name)) F.px[u.name] = +(c[i]?.markPx || 0); }); } catch { }
  const v = PA.varLive?.(); if (v?.px) F.px.VAR = +v.px; F.px.USD = 1;
}

/* ---------- bir işlemin / bloğun borsa akışı ---------- */
/* ins: [[adres, miktar]] (harcanan), outs: [[adres, miktar]] (alınan). Borsa başına net = alınan − harcanan
   (borsanın kendi içindeki aktarım ve para üstü 0 çıkar; borsadan borsaya aktarım birinden çıkış, diğerine giriş). */
function txFlows(c, ins, outs) {
  const ix = F.idx[c]; if (!ix) return null; const key = a => norm(c, a);
  const m = {}; for (const [a, v] of outs) { const ex = ix.get(key(a)); if (ex) m[ex] = (m[ex] || 0) + v; }
  for (const [a, v] of ins) { const ex = ix.get(key(a)); if (ex) m[ex] = (m[ex] || 0) - v; }
  for (const k in m) if (Math.abs(m[k]) < 1e-9) delete m[k];
  return Object.keys(m).length ? m : null;
}
/* ---------- önemli transferler ---------- */
const big = (() => { try { return JSON.parse(localStorage.getItem(BIGKEY) || "{}"); } catch { return {}; } })();
let bigSave = 0;
function pushBig(c, ev) {
  const l = big[c] || (big[c] = []); if (l.some(x => x.id === ev.id)) return;
  l.push(ev); l.sort((a, b) => b.t - a.t); l.length = Math.min(l.length, 40); F.dirty = true;
  const th = ntfTh(), u = ev.v * (F.px[c] || 0);
  if (th && u >= th && Date.now() - ev.t < 30 * 60e3) PA.notify?.("cf:" + ev.id, `${NAME(c)} ${ev.m ? (ev.m === "mint" ? "basıldı" : "yakıldı") : "büyük transfer"}: ${PA.big(u)}`, `${ev.f || (ev.m ? "" : "bilinmeyen")} → ${ev.to || (ev.m ? "" : "bilinmeyen")}`.replace(/^ → | → $/g, ""), 24);
  clearTimeout(bigSave); bigSave = setTimeout(() => { try { localStorage.setItem(BIGKEY, JSON.stringify(big)); } catch { } }, 2000);
}
/* eşik (USD): borsa ya da kurum içeren transfer ≥ 1 Mn $ (kurum ≥ 250 Bin $); sahibi bilinmeyen iki cüzdan arası ≥ 10 Mn $ (BTC) / 5 Mn $ */
const MINC = { BTC: 20, ETH: 700, SOL: 7000, HYPE: 20000, VAR: 1e9, USD: 1e6 };   // fiyat gelmeden önceki yedek eşik (~1 Mn $)
function bigCheck(c, id, v, from, to, t, addr, ch) {
  if (from && to && from.n === to.n) return;   // aynı borsa / kurum içi aktarım
  const px = F.px[c], u = px ? v * px : v / MINC[c] * 1e6;
  const ent = from?.k === "ent" || to?.k === "ent", ex = from?.k === "ex" || to?.k === "ex";
  const need = ent ? 2.5e5 : ex ? 1e6 : c === "USD" ? 2e7 : 5e6;
  if (u >= need) pushBig(c, { id, t, v, f: from?.n || "", fk: from?.k || "", to: to?.n || "", tk: to?.k || "", a: addr ? 1 : 0, ...(ch ? { ch } : {}) });
}
function addBlock(c, b) {   // b: {h, t, n, tx:[{id, ex:{borsa:net}}], src}
  const S = st(c); if (S.blocks.some(x => x.h === b.h && x.src === b.src)) return;
  b.in = 0; b.out = 0; b.ex = {};
  for (const x of b.tx) for (const [ex, v] of Object.entries(x.ex)) { if (v > 0) b.in += v; else b.out -= v; b.ex[ex] = (b.ex[ex] || 0) + v;
    const e = S.ex[ex] || (S.ex[ex] = { in: 0, out: 0 }); if (v > 0) e.in += v; else e.out -= v; }
  S.tin += b.in; S.tout += b.out; S.blocks.unshift(b); S.blocks.sort((x, y) => (y.t - x.t) || (y.h - x.h)); S.blocks.length = Math.min(S.blocks.length, 60);
  S.last = Date.now(); F.dirty = true;
}

/* ---------- BTC: mempool.space blok bildirimi + blok içeriği ---------- */
let btcWs = null, btcBack = 3e3;
function btcSock() {
  if (btcWs && btcWs.readyState <= 1) return; const ws = btcWs = new WebSocket("wss://mempool.space/api/v1/ws");
  ws.onopen = () => { btcBack = 3e3; ws.send(JSON.stringify({ action: "want", data: ["blocks"] })); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } const b = m.block || (Array.isArray(m.blocks) ? null : null);
    if (b?.id) btcBlock(b.id, b.height, b.timestamp * 1000, b.tx_count); };
  ws.onclose = () => { if (btcWs === ws) { btcWs = null; if (on() && F.coin === "BTC") setTimeout(btcSock, btcBack = Math.min(60e3, btcBack * 2)); } };
}
async function btcRaw(hash) {   // blockchain.info: tek istekte tüm blok (girişlerin adresleriyle)
  const d = await PA.getJSON(`https://blockchain.info/rawblock/${hash}?cors=true`);
  return (d.tx || []).map(t => ({ id: t.hash, ins: (t.inputs || []).map(i => [i.prev_out?.addr, (i.prev_out?.value || 0) / 1e8]).filter(x => x[0]), outs: (t.out || []).map(o => [o.addr, (o.value || 0) / 1e8]).filter(x => x[0]) }));
}
async function btcMempool(hash, n) {   // yedek: mempool.space 25'erli sayfalar (4 paralel)
  const pages = []; for (let i = 0; i < n; i += 25) pages.push(i); const out = [];
  for (let k = 0; k < pages.length; k += 4) {
    const r = await Promise.all(pages.slice(k, k + 4).map(async i => { const u = `https://mempool.space/api/block/${hash}/txs/${i}`;
      try { return await PA.getJSON(u); } catch { await new Promise(z => setTimeout(z, 1500)); return PA.getJSON(u).catch(() => []); } }));
    for (const lst of r) for (const t of lst) out.push({ id: t.txid, ins: (t.vin || []).map(i => [i.prevout?.scriptpubkey_address, (i.prevout?.value || 0) / 1e8]).filter(x => x[0]), outs: (t.vout || []).map(o => [o.scriptpubkey_address, (o.value || 0) / 1e8]).filter(x => x[0]) });
    if (!on()) break;
  }
  return out;
}
const btcDone = new Set(); let btcLoading = 0;
async function btcBlock(hash, h, t, n) {
  const S = st("BTC"); if (btcDone.has(hash)) return; btcDone.add(hash);
  let txs = null, src = "blockchain.info"; btcLoading++;
  try {
  try { txs = await btcRaw(hash); } catch { }
  if (!txs || !txs.length) { try { if (!n) n = (await PA.getJSON(`https://mempool.space/api/block/${hash}`)).tx_count; txs = await btcMempool(hash, n); src = "mempool.space"; } catch (e) { S.err = "BTC bloğu okunamadı: " + (e.message || e); btcDone.delete(hash); F.dirty = true; return; } }
  const tx = []; for (const x of txs) { const ex = txFlows("BTC", x.ins, x.outs); if (ex) tx.push({ id: x.id, ex });
    const ia = new Set(x.ins.map(i => i[0])); const mv = x.outs.filter(o => !ia.has(o[0])); const v = mv.reduce((s, o) => s + o[1], 0);
    if (v >= 5) { let fr = null; for (const [a] of x.ins) if ((fr = lab("BTC", a))) break;
      let to = null, tv = 0; for (const [a, w] of mv) { const l = lab("BTC", a); if (l && w > tv) { to = l; tv = w; } }
      bigCheck("BTC", x.id, to && fr ? tv : v, fr, to, t || Date.now()); } }
  S.err = ""; S.src = src; addBlock("BTC", { h, t, n: txs.length, tx, src });
  } finally { btcLoading--; }
}
async function btcStart() {
  btcSock(); const S = st("BTC"); if (S.blocks.length || S.busy) return; S.busy = true;
  try { const bl = await PA.getJSON("https://mempool.space/api/v1/blocks"); for (const b of bl.slice(0, 2).reverse()) await btcBlock(b.id, b.height, b.timestamp * 1000, b.tx_count); }
  catch (e) { S.err = "mempool.space: " + (e.message || e); } S.busy = false; F.dirty = true;
}

/* ---------- ETH: her blok (publicnode) ---------- */
const ETH_RPC = ["https://ethereum-rpc.publicnode.com", "https://eth.llamarpc.com", "https://cloudflare-eth.com"];
let ethRi = 0;
async function ethCall(method, params) {
  let last; for (let k = 0; k < ETH_RPC.length; k++) { const u = ETH_RPC[(ethRi + k) % ETH_RPC.length];
    try { const r = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), cache: "no-store" });
      const j = await r.json(); if (j.error) throw new Error(j.error.message); ethRi = (ethRi + k) % ETH_RPC.length; return j.result; } catch (e) { last = e; } }
  throw last;
}
let ethHead = 0;
async function ethTick() {
  const S = st("ETH"); if (S.busy) return; S.busy = true;
  try { const head = parseInt(await ethCall("eth_blockNumber", []), 16); let from = ethHead ? ethHead + 1 : head - 4; if (head - from > 6) from = head - 6;
    for (let n = from; n <= head; n++) { const b = await ethCall("eth_getBlockByNumber", ["0x" + n.toString(16), true]); if (!b) break;
      const tx = []; for (const x of b.transactions || []) { const v = parseInt(x.value, 16) / 1e18; if (!(v > 0)) continue; const ex = txFlows("ETH", [[x.from, v]], x.to ? [[x.to, v]] : []); if (ex) tx.push({ id: x.hash, ex });
        if (v >= 50) bigCheck("ETH", x.hash, v, lab("ETH", x.from), x.to ? lab("ETH", x.to) : null, parseInt(b.timestamp, 16) * 1000); }
      addBlock("ETH", { h: n, t: parseInt(b.timestamp, 16) * 1000, n: (b.transactions || []).length, tx, src: "Ethereum" }); ethHead = n; }
    S.err = ""; S.src = new URL(ETH_RPC[ethRi]).host; } catch (e) { S.err = "Ethereum RPC: " + (e.message || e); F.dirty = true; }
  S.busy = false;
}

/* ---------- SOL / HYPE: borsa adreslerinin bakiye değişimi ---------- */
/* Ethereum: izlenen borsa cüzdanlarının canlı bakiyesi (toplu eth_getBalance, 60 sn) */
async function ethBal() {
  const S = st("ETH"); const lst = [...Object.values(F.book?.ETH || {}).flat(), ...(F.ent.ETH || []).flatMap(e => e.a)]; if (!lst.length || S.wbBusy) return; S.wbBusy = true;
  try { const out = {}; for (let i = 0; i < lst.length; i += 100) { const part = lst.slice(i, i + 100);
      const r = await fetch(ETH_RPC[0], { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify(part.map((a, j) => ({ jsonrpc: "2.0", id: j, method: "eth_getBalance", params: [a, "latest"] }))) }).then(r => r.json());
      if (!Array.isArray(r)) throw new Error("toplu istek reddedildi");
      r.forEach(x => { if (x.result) out[part[x.id]] = parseInt(x.result, 16) / 1e18; }); }
    S.wb = out; S.wbT = Date.now(); if (!S.wbBase) S.wbBase = out; F.dirty = true; } catch (e) { S.wbErr = String(e.message || e); }
  S.wbBusy = false;
}
/* Bitcoin: tier-1 borsaların en büyük cüzdanları (sunucu seçer) + kurum cüzdanları, mempool.space adres başına (4 paralel, 3 dk) */
async function btcBal() {
  const S = st("BTC"); if (S.wbBusy || S.busy || btcLoading) return;
  const lst = [...Object.values(F.wal?.BTC || {}).flat().map(x => x[0]), ...(F.ent.BTC || []).flatMap(e => e.a)]; if (!lst.length) return; S.wbBusy = true;
  const out = { ...(S.wb || {}) }; let ok = 0;
  for (let i = 0; i < lst.length; i += 4) { if (!on()) break;
    await Promise.all(lst.slice(i, i + 4).map(async a => { try { const d = (await PA.getJSON("https://mempool.space/api/address/" + a)).chain_stats; out[a] = (d.funded_txo_sum - d.spent_txo_sum) / 1e8; ok++; } catch { } })); }
  if (ok) { const prev = S.wb; S.wb = out; S.wbT = Date.now(); if (!S.wbBase) S.wbBase = { ...out };
    if (prev) for (const e of F.ent.BTC || []) for (const a of e.a) if (a in prev && a in out) { const d = out[a] - prev[a]; if (Math.abs(d) >= 1) bigCheck("BTC", "bal:" + a + ":" + S.wbT, Math.abs(d), d < 0 ? { n: e.n, k: "ent" } : null, d > 0 ? { n: e.n, k: "ent" } : null, S.wbT, true); }
    F.dirty = true; } else S.wbErr = "mempool.space adres sorgusu yanıt vermedi";
  S.wbBusy = false;
}
/* ---------- USDT + USDC (Ethereum): Transfer / Issue / Redeem olayları, her yeni blok ---------- */
const STB = { "0xdac17f958d2ee523a2206206994597c13d831ec7": "USDT", "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": "USDC" };
const T_TR = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", T_IS = "0xcb8241adb0c3fdb35b70c24ce35c5eb0c17af7431c99f827d44a445ca624176a", T_RD = "0x702d5967f45f6513a38ffc42d6ba9bf230bd40e8f53b16363c7eb4fd2deb9a44";
const ZERO = "0x0000000000000000000000000000000000000000";
let usdHead = 0;
async function usdTick() {
  const S = st("USD"); if (S.busy) return; S.busy = true;
  try { const head = parseInt(await ethCall("eth_blockNumber", []), 16); let from = usdHead ? usdHead + 1 : head - 3; if (head - from > 5) from = head - 5;
    if (from <= head) {
      const logs = await ethCall("eth_getLogs", [{ fromBlock: "0x" + from.toString(16), toBlock: "0x" + head.toString(16), address: Object.keys(STB), topics: [[T_TR, T_IS, T_RD]] }]);
      const by = {}; for (const l of logs || []) (by[parseInt(l.blockNumber, 16)] = by[parseInt(l.blockNumber, 16)] || []).push(l);
      for (let n = from; n <= head; n++) { const L = by[n] || []; const tx = []; let t = 0;
        for (const l of L) { if (l.blockTimestamp) t = parseInt(l.blockTimestamp, 16) * 1000; const tk = STB[l.address.toLowerCase()]; const v = Number(BigInt(l.data.slice(0, 66))) / 1e6; if (!(v > 0)) continue;
          const id = l.transactionHash + ":" + parseInt(l.logIndex, 16);
          if (l.topics[0] === T_IS || l.topics[0] === T_RD) { mintEv(S, l.topics[0] === T_IS ? "mint" : "burn", v, tk, l.transactionHash, t); continue; }
          const fr = "0x" + l.topics[1].slice(26), to = "0x" + l.topics[2].slice(26);
          if (fr === ZERO || to === ZERO) { mintEv(S, fr === ZERO ? "mint" : "burn", v, tk, l.transactionHash, t); continue; }
          const ex = txFlows("USD", [[fr, v]], [[to, v]]); if (ex) tx.push({ id: l.transactionHash, ex });
          if (v >= 2.5e5) bigCheck("USD", id, v, lab("USD", fr), lab("USD", to), t || Date.now()); }
        addBlock("USD", { h: n, t: t || Date.now(), n: L.length, tx, src: "Ethereum" }); }
      usdHead = head; }
    S.err = ""; S.src = "Ethereum · " + new URL(ETH_RPC[ethRi]).host; } catch (e) { S.err = "Ethereum RPC: " + (e.message || e); F.dirty = true; }
  S.busy = false;
}
function mintEv(S, k, v, tk, hash, t) {
  S.mint = S.mint || { mint: 0, burn: 0 }; S.mint[k] += v; F.dirty = true;
  if (v >= 1e6) pushBig("USD", { id: hash + ":" + k, t: t || Date.now(), v, f: k === "mint" ? tk + " basımı" : "", to: k === "burn" ? tk + " yakımı" : "", m: k });
}
/* USDT + USDC bakiyeleri: toplu balanceOf (60 sn) */
async function usdBal() {
  const S = st("USD"); const lst = [...Object.values(F.book?.ETH || {}).flat(), ...(F.ent.USD || []).flatMap(e => e.a)]; if (!lst.length || S.wbBusy) return; S.wbBusy = true;
  try { const calls = []; for (const a of lst) for (const tk of Object.keys(STB)) calls.push([a, tk]); const out = {};
    for (let i = 0; i < calls.length; i += 100) { const part = calls.slice(i, i + 100);
      const r = await fetch(ETH_RPC[0], { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify(part.map(([a, tk], j) => ({ jsonrpc: "2.0", id: j, method: "eth_call", params: [{ to: tk, data: "0x70a08231" + a.slice(2).toLowerCase().padStart(64, "0") }, "latest"] }))) }).then(r => r.json());
      if (!Array.isArray(r)) throw new Error("toplu istek reddedildi");
      r.forEach(x => { if (x.result && x.result.length > 2) { const a = part[x.id][0]; out[a] = (out[a] || 0) + Number(BigInt(x.result)) / 1e6; } }); }
    Object.assign(out, T.wb); S.wb = out; S.wbT = Date.now(); if (!S.wbBase) S.wbBase = { ...out }; else for (const a in out) if (!(a in S.wbBase)) S.wbBase[a] = out[a]; F.dirty = true; } catch (e) { S.wbErr = String(e.message || e); }
  S.wbBusy = false;
}
/* ---------- Tron USDT (TRC-20): TronGrid olay akışı (CORS *, anahtarsız) ---------- */
/* Tron'da USDT aktarımı saniyede ~60; her 6 sn'de bir son olaylar (200'lük sayfalar, en çok 3 sayfa) okunur.
   Geride kalınırsa aradaki olaylar atlanır (kartta "örneklem" notu). Basım/yakım (Issue/Redeem) 5 dk'da bir. */
const TG = "https://api.trongrid.io", TUSDT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
const T = F.trx = { ts: 0, seen: new Set(), busy: false, back: 0, err: "", gap: 0, n: 0, last: 0, mintAt: 0, wb: {}, wbT: 0, wbBusy: false };
/* TronGrid anahtarsız: saniyede ~3 istek üstünde 429 verir (ölçüm) → tüm istekler sıraya, aralarında ≥ 1 sn (sıralı saniyede ~0,7 istekte 80 istekte hata yok, 2026-12-08) */
let tgQ = Promise.resolve(), tgLast = 0;
const tgGet = u => { const job = tgQ.then(async () => { const w = tgLast + 1000 - Date.now(); if (w > 0) await new Promise(z => setTimeout(z, w)); tgLast = Date.now(); return tgFetch(u); }); tgQ = job.catch(() => { }); return job; };
const tgFetch = async u => { const r = await fetch(TG + u, { cache: "no-store" }); if (r.status === 429) throw new Error("TronGrid hız sınırı (429)"); if (!r.ok) throw new Error("TronGrid " + r.status); return r.json(); };
async function trxTick() {
  if (T.busy || Date.now() < T.back) return; T.busy = true; const S = st("USD");
  try { if (!T.ts) T.ts = Date.now() - 6e3;
    let url = `/v1/contracts/${TUSDT}/events?event_name=Transfer&limit=200&order_by=block_timestamp,asc&min_block_timestamp=${T.ts}`; const ev = [];
    for (let p = 0; p < 3 && url; p++) { const d = await tgGet(url); for (const e of d.data || []) ev.push(e);
      const nx = d.meta?.links?.next; url = nx && (d.data || []).length === 200 ? nx.replace(TG, "") : ""; }
    if (url) { T.gap++; }   // 800'den fazla olay: geri kalanı atlanır, bir sonraki tur güncel zamandan devam eder
    const tx = []; let h = 0, t = 0, n = 0;
    for (const e of ev) { const id = e.transaction_id + ":" + e.event_index; if (T.seen.has(id)) continue; T.seen.add(id); n++;
      h = Math.max(h, e.block_number); t = Math.max(t, e.block_timestamp);
      const r = e.result || {}; const v = Number(r.value || r[2] || 0) / 1e6; if (!(v > 0)) continue;
      const fr = String(r.from || r[0] || "").toLowerCase(), to = String(r.to || r[1] || "").toLowerCase();
      const ex = txFlows("USD", [[fr, v]], [[to, v]]); if (ex) tx.push({ id: "tron_" + e.transaction_id, ex });
      if (v >= 2.5e5) bigCheck("USD", "tron_" + id, v, lab("USD", fr), lab("USD", to), e.block_timestamp, false, "Tron"); }
    if (T.seen.size > 20000) T.seen = new Set([...T.seen].slice(-8000));
    if (url && t) T.ts = Date.now() - 6e3; else if (t) T.ts = t;
    T.n += n; T.last = Date.now(); T.err = "";
    if (n) addBlock("USD", { h, t: t || Date.now(), n, tx, src: "Tron" }); else F.dirty = true;
    if (Date.now() - T.mintAt > 5 * 60e3) { T.mintAt = Date.now(); trxMint(); }
  } catch (e) { T.err = String(e.message || e); T.back = Date.now() + (/429/.test(T.err) ? 30e3 : 10e3); F.dirty = true; }
  T.busy = false;
}
async function trxMint() {   // Tron USDT basım/yakım: son 24 sa (önemli transferlere), oturumdakiler toplamlara
  const S = st("USD");
  for (const k of ["Issue", "Redeem"]) { try { const d = await tgGet(`/v1/contracts/${TUSDT}/events?event_name=${k}&limit=20&order_by=block_timestamp,desc&min_block_timestamp=${Date.now() - 864e5}`);
      for (const e of d.data || []) { const id = "tron_" + e.transaction_id; const v = Number(e.result?.amount || e.result?.[0] || 0) / 1e6; if (!(v > 0) || T.seen.has(id + k)) continue; T.seen.add(id + k);
        if (e.block_timestamp >= S.since) mintEv(S, k === "Issue" ? "mint" : "burn", v, "USDT (Tron)", id, e.block_timestamp);
        else if (v >= 1e6) pushBig("USD", { id: id + ":" + k, t: e.block_timestamp, v, f: k === "Issue" ? "USDT (Tron) basımı" : "", to: k === "Redeem" ? "USDT (Tron) yakımı" : "", m: k === "Issue" ? "mint" : "burn" }); } } catch { } }
}
/* Tron borsa cüzdanlarının USDT bakiyesi: sunucunun seçtiği en büyük cüzdanlar + Tether (Tron), 3 dk'da bir (4 paralel) */
async function trxBal() {
  if (T.wbBusy || Date.now() < T.back) return; const lst = [...Object.values(F.wal?.TRX || {}).flat().map(x => x[0]), ...(F.ent.USD || []).flatMap(e => e.a).filter(isTrx)]; if (!lst.length) return; T.wbBusy = true;
  const out = {}; let ok = 0;
  for (let i = 0; i < lst.length; i += 4) { if (!on()) break;
    if (Date.now() < T.back) break;
    await Promise.all(lst.slice(i, i + 4).map(async a => { try { const d = (await tgGet("/v1/accounts/" + a)).data?.[0] || {};
      out[a] = (d.trc20 || []).reduce((s, x) => s + Number(x[TUSDT] || 0), 0) / 1e6; ok++; } catch (e) { if (/429/.test(e.message)) T.back = Date.now() + 30e3; } })); }
  if (ok) { T.wb = { ...T.wb, ...out }; T.wbT = Date.now(); const S = st("USD"); S.wb = { ...(S.wb || {}), ...out }; if (S.wbBase) for (const a in out) if (!(a in S.wbBase)) S.wbBase[a] = out[a]; F.dirty = true; }
  T.wbBusy = false;
}
/* Solana: resmi RPC tek istekte 100 adres; olmazsa publicnode (istek başına en çok 10 adres, 3 paralel) */
const SOL_RPC = [["https://api.mainnet-beta.solana.com", 100], ["https://solana-rpc.publicnode.com", 10]]; let solRi = 0;
const solGet = async (u, part) => { const r = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getMultipleAccounts", params: [part, { encoding: "base64", dataSlice: { offset: 0, length: 0 }, commitment: "confirmed" }] }) }).then(r => r.json());
  if (r.error || !r.result) throw new Error(r.error?.message || "boş yanıt"); return r.result; };
async function solTick() {
  const S = st("SOL"); const lst = [...Object.values(F.book?.SOL || {}).flat(), ...(F.ent.SOL || []).flatMap(e => e.a)]; if (!lst.length || S.busy) return; S.busy = true;
  let lastE;
  for (let k = 0; k < SOL_RPC.length; k++) { const [u, per] = SOL_RPC[(solRi + k) % SOL_RPC.length];
    try { const cur = {}; let slot = 0; const parts = []; for (let i = 0; i < lst.length; i += per) parts.push(lst.slice(i, i + per));
      for (let i = 0; i < parts.length; i += 3) { const rs = await Promise.all(parts.slice(i, i + 3).map(p => solGet(u, p)));
        rs.forEach((r, j) => { const part = parts[i + j]; slot = Math.max(slot, r.context.slot); r.value.forEach((v, q) => { cur[part[q]] = (v?.lamports || 0) / 1e9; }); }); }
      solRi = (solRi + k) % SOL_RPC.length; S.src = new URL(u).host; diffBlock("SOL", cur, slot, "Solana"); S.err = ""; lastE = null; break;
    } catch (e) { lastE = e; } }
  if (lastE) { S.err = "Solana RPC: " + (lastE.message || lastE); F.dirty = true; }
  S.busy = false;
}
async function hypeTick() {
  const S = st("HYPE"); const lst = [...Object.values(F.book?.HYPE || {}).flat(), ...(F.ent.HYPE || []).flatMap(e => e.a)]; if (!lst.length || S.busy) return; S.busy = true;
  try { const cur = {};
    for (let i = 0; i < lst.length; i += 5) await Promise.all(lst.slice(i, i + 5).map(async a => { const r = await PA.getJSON("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "spotClearinghouseState", user: a }) });
      cur[a] = +((r.balances || []).find(b => b.coin === "HYPE")?.total || 0); }));
    diffBlock("HYPE", cur, Date.now(), "HyperCore"); S.err = ""; S.src = "Hyperliquid"; } catch (e) { S.err = "Hyperliquid: " + (e.message || e); F.dirty = true; }
  S.busy = false;
}
function diffBlock(c, cur, h, src) {   // önceki okumaya göre değişen bakiyeler = o aralıktaki net akış
  const S = st(c); const ix = F.idx[c]; const prev = S.bal; S.bal = cur; if (!Object.keys(prev).length) { S.last = Date.now(); S.base = cur; F.dirty = true; return; }
  const tx = []; for (const a in cur) { if (!(a in prev)) continue; const d = cur[a] - prev[a]; if (Math.abs(d) < (c === "SOL" ? 0.5 : 0.5)) continue; const ex = ix?.get(c === "SOL" ? a : a.toLowerCase()); if (ex) tx.push({ id: a, ex: { [ex]: d }, addr: true });
    const l = lab(c, a); if (l) bigCheck(c, "bal:" + a + ":" + h, Math.abs(d), d < 0 ? l : null, d > 0 ? l : null, Date.now(), true); }
  if (tx.length) addBlock(c, { h, t: Date.now(), n: Object.keys(cur).length, tx, src, bal: true }); else { S.last = Date.now(); F.dirty = true; }
}

/* ---------- yaşam döngüsü ---------- */
let timer = 0;
function start() {
  clearTimeout(F.stopT); if (timer) return;
  const tick = async () => { if (!on()) return; await loadFiles(); loadPx();
    const c = F.coin; if (c === "BTC") btcStart(); else if (c === "ETH") ethTick(); else if (c === "SOL") solTick(); else if (c === "HYPE") hypeTick(); else if (c === "USD") { usdTick(); trxTick(); } };
  tick(); let n = 0;
  timer = setInterval(() => { if (!on()) return; n++; const c = F.coin;
    if (c === "ETH" && n % 4 === 0) ethTick(); if (c === "USD" && n % 6 === 0) usdTick(); if (c === "USD" && n % 6 === 2) trxTick(); if (c === "USD" && (n % 180 === 11 || (!T.wbT && n % 15 === 11))) trxBal(); if (c === "USD" && (n % 60 === 7 || (!st("USD").wbT && n % 10 === 7))) usdBal(); if (c === "ETH" && (n % 60 === 3 || !st("ETH").wbT) && n % 5 === 3) ethBal(); if (c === "SOL" && n % 15 === 0) solTick(); if (c === "HYPE" && n % 20 === 0) hypeTick(); if (c === "BTC") { btcSock(); if (n % 180 === 5 || (!st("BTC").wbT && n % 20 === 5)) btcBal(); }
    if (n % 60 === 0) { loadFiles(); loadPx(); } if (F.dirty) draw(); }, 1000);
}
function stop() { clearInterval(timer); timer = 0; if (btcWs) { const w = btcWs; btcWs = null; try { w.close(); } catch { } } }
document.addEventListener("visibilitychange", () => { if (!document.hidden && on()) start(); });

/* ---------- çizim ---------- */
const near = (ser, t) => { let best = null; for (const p of ser) if (p[0] <= t) best = p; return best; };
function resRows(c) {
  const R = F.res?.cex || []; const rows = []; const S = st(c);
  for (const r of R) { const s = r.tok?.[c]; if (!s || !s.length) continue; const last = s.at(-1); const now = last[1]; if (!(now > 0)) continue;
    const at = k => { const p = near(s, last[0] - k * 86400); return p ? now - p[1] : null; };
    const live = S.ex[r.n] ? S.ex[r.n].in - S.ex[r.n].out : null;
    rows.push({ n: r.n, now, d1: at(1), d7: at(7), d30: at(30), ser: s.map(p => p[1]), t: last[0], live }); }
  return rows.sort((a, b) => b.now - a.now);
}
function cell(v, c, base) { if (v == null) return '<td class="r sub">—</td>'; const p = base ? v / (base - v) * 100 : null;
  return `<td class="r ${v > 0 ? "neg" : v < 0 ? "pos" : ""}" title="${v > 0 ? "borsaya net giriş" : v < 0 ? "borsadan net çıkış" : ""}">${sgn(v, c)}${p != null && isFinite(p) ? `<div class="sub">${PA.pct(p, 2)}</div>` : ""}</td>`; }
function resVerdict(c, t) {
  const p = (x) => t.now ? (x / (t.now - x) * 100) : 0; const f = v => (v > 0 ? "+" : "") + PA.num(v, 2) + "%";
  const d7 = p(t.d7), d30 = p(t.d30);
  if (c === "USD") return (d30 > 2 ? "30 günde borsalardaki stabil para (USDT+USDC) <b>arttı</b> (" + f(d30) + "): kenarda bekleyen alım gücü büyüyor, genelde olumlu." :
    d30 < -2 ? "30 günde borsalardaki stabil para <b>azaldı</b> (" + f(d30) + "): alım gücü borsalardan çekiliyor (ya da coine dönüştü), genelde olumsuz." :
    "30 günde borsalardaki stabil para yatay (" + f(d30) + ").") + (Math.sign(t.d7) !== Math.sign(t.d30) && Math.abs(d7) > 0.5 ? ` Son 7 gün ters yönde (${f(d7)}).` : "") +
    ' <span class="sub">Stabil parada renkler terstir: borsaya giriş = alım gücü (yeşil), çıkış = kırmızı.</span>';
  const tr = d30 > 2 ? "30 günde borsalardaki " + c + " belirgin <b>arttı</b> (" + f(d30) + "): satılmaya hazır arz büyüyor, genelde olumsuz." :
    d30 < -2 ? "30 günde borsalardaki " + c + " belirgin <b>azaldı</b> (" + f(d30) + "): coinler cüzdanlara çekiliyor, genelde olumlu (birikim)." :
    "30 günde rezerv yatay (" + f(d30) + "): belirgin birikim ya da dağıtım yok.";
  const sh = Math.sign(t.d7) !== Math.sign(t.d30) && Math.abs(d7) > 0.5 ? ` Son 7 gün ters yönde (${f(d7)}): eğilim değişiyor olabilir.` : "";
  return tr + sh + ' <span class="sub">Tek başına al/sat sinyali değildir; borsa içi cüzdan değişiklikleri de rezervi oynatabilir.</span>';
}
function drawRes(c) {
  const el = $("#cfRes"); if (!el) return; const rows = resRows(c);
  if (!rows.length) { el.innerHTML = `<p class="sub">${c === "VAR" ? "VAR henüz TGE yapmadı; borsalarda token yok. TGE sonrası borsalar VAR tutmaya başlayınca rezervler ve akışlar burada kendiliğinden görünür." : F.res ? "Bu coin için borsa rezervi verisi yok." : "Rezerv verisi yükleniyor…"}</p>`; return; }
  const tot = { now: 0, d1: 0, d7: 0, d30: 0, live: 0 }; for (const r of rows) for (const k in tot) tot[k] += r[k] || 0;
  const t = Math.max(...rows.map(r => r.t)) * 1000;
  PA.setHTML(el, `<div class="statgrid">
      <div class="stat"><div class="k">Toplam borsa rezervi</div><div class="v">${nfmt(tot.now, c)} ${c}</div><div class="sub">${usd(tot.now, c)} · ${rows.length} borsa</div></div>
      <div class="stat"><div class="k">24 saat net</div><div class="v ${PA.cls(-tot.d1)}">${sgn(tot.d1, c)}</div><div class="sub">${c === "USD" ? (tot.d1 > 0 ? "borsalara stabil para girişi (alım gücü)" : "borsalardan stabil para çıkışı") : tot.d1 > 0 ? "borsalara giriş (satış baskısı olabilir)" : "borsalardan çıkış (birikim)"} · ${usd(Math.abs(tot.d1), c)}</div></div>
      <div class="stat"><div class="k">7 gün net</div><div class="v ${PA.cls(-tot.d7)}">${sgn(tot.d7, c)}</div><div class="sub">${usd(Math.abs(tot.d7), c)}</div></div>
      <div class="stat"><div class="k">30 gün net</div><div class="v ${PA.cls(-tot.d30)}">${sgn(tot.d30, c)}</div><div class="sub">${usd(Math.abs(tot.d30), c)}</div></div>
    </div>
    <div class="note mt">${resVerdict(c, tot)}</div>
    <div class="scroll mt"><table class="tbl"><thead><tr><th>Borsa</th><th class="r">Rezerv</th><th class="r">24 sa</th><th class="r">7 gün</th><th class="r">30 gün</th><th class="r" title="Bu sayfayı açtığından beri zincirde görülen net akış (yalnızca adresi bilinen borsalar)">Canlı (oturum)</th><th>30 gün</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${PA.exDot(r.n)}<b>${esc(r.n)}</b></td><td class="r">${nfmt(r.now, c)}<div class="sub">${usd(r.now, c)}</div></td>${cell(r.d1, c, r.now)}${cell(r.d7, c, r.now)}${cell(r.d30, c, r.now)}${r.live == null ? '<td class="r sub">—</td>' : cell(r.live, c)}<td>${PA.spark(r.ser, 80, 22)}</td></tr>`).join("")}
    </tbody></table></div>
    <p class="sub">Rezerv: DefiLlama borsa takibi (borsaların açıkladığı ve etiketlenmiş cüzdanlar) · son ölçüm ${new Date(t).toISOString().slice(0, 16).replace("T", " ")} UTC.${c === "ETH" ? " ETH = yerel ETH + sarılı ETH (tüm zincirler)." : c === "USD" ? " USDT + USDC + USDT0 + FDUSD, tüm zincirler." : ""} ${c === "USD" ? "Yeşil = borsaya stabil para girişi, kırmızı = çıkış." : "Kırmızı = borsaya net giriş, yeşil = borsadan net çıkış."}</p>`);
  const ch = $("#cfChart"); if (ch) { const ser = {}; for (const r of F.res.cex) { const s = r.tok?.[c]; if (!s) continue; for (const [d, v] of s) { const k = d >= (r.tok[c].at(-1)[0]) ? "now" : d; ser[k] = (ser[k] || 0) + v; } }
    const pts = Object.entries(ser).filter(([k]) => k !== "now").map(([k, v]) => [+k * 1000, v]).sort((a, b) => a[0] - b[0]); if (ser.now) pts.push([t, ser.now]);
    if (pts.length > 2) PA.lineChart(ch, [{ name: c + " rezervi", color: "#f97316", w: 2, data: pts }], { fmt: v => PA.bigN(v), hfmt: v => nfmt(v, c) + " " + c, hover: true, h: 180, label: "Toplam borsa rezervi" }); }
}
function drawLive(c) {
  const el = $("#cfLive"); if (!el) return; const S = st(c);
  if (c === "VAR") { el.innerHTML = '<p class="sub">VAR canlı akışı TGE sonrası açılır: borsaların VAR cüzdanları belli olunca adres defterine eklenir.</p>'; return; }
  const nAddr = Object.values(F.book?.[c] || {}).reduce((s, l) => s + l.length, 0); const exs = Object.keys(F.book?.[c] || {});
  const how = { BTC: "Her yeni Bitcoin bloğundaki tüm işlemler taranır (~10 dk'da bir blok).", ETH: "Her Ethereum bloğundaki (12 sn) ETH aktarımları taranır.", SOL: "Borsa adreslerinin bakiyesi 15 sn'de bir okunur; değişim = net akış.", HYPE: "Kurum cüzdanlarının HyperCore spot HYPE bakiyesi 20 sn'de bir okunur; değişim = net akış.", USD: "Ethereum'daki her yeni bloğun USDT ve USDC aktarımları ile basım/yakım olayları ve Tron'daki USDT (TRC-20) aktarımları (TronGrid, 6 sn'de bir) taranır. Diğer zincirler dahil değil." }[c];
  const net = S.tin - S.tout; const mins = Math.max(1, Math.round((Date.now() - S.since) / 60e3));
  const blocks = S.blocks.slice(0, 25);
  const exNet = Object.entries(S.ex).map(([k, v]) => [k, v.in - v.out, v]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  PA.setHTML(el, `<div class="flex"><div class="sub">${how} ${nAddr} adres · ${exs.length} borsa (${esc(exs.join(", "))}).</div><span class="sub">${S.last ? `<span class="livedot"></span> son okuma ${tUTC(S.last)} UTC` : "bağlanıyor…"}</span></div>
    ${S.err ? `<div class="note warn mt">${esc(S.err)}</div>` : ""}
    ${c === "USD" ? trxNote(S) : ""}
    <div class="note mt">${liveVerdict(c, S)}</div>
    <div class="statgrid mt">
      <div class="stat"><div class="k">Giriş (${mins} dk)</div><div class="v neg">${nfmt(S.tin, c)}</div><div class="sub">${usd(S.tin, c)}</div></div>
      <div class="stat"><div class="k">Çıkış (${mins} dk)</div><div class="v pos">${nfmt(S.tout, c)}</div><div class="sub">${usd(S.tout, c)}</div></div>
      <div class="stat"><div class="k">Net</div><div class="v ${PA.cls(-net)}">${sgn(net, c)}</div><div class="sub">${net > 0 ? "net giriş" : net < 0 ? "net çıkış" : "—"}</div></div>
      ${c === "USD" ? `<div class="stat"><div class="k">Basılan / yakılan (${mins} dk)</div><div class="v"><span style="color:var(--good)">+${PA.bigN(S.mint?.mint || 0)}</span> / <span style="color:var(--bad)">−${PA.bigN(S.mint?.burn || 0)}</span></div><div class="sub">yeni basım = piyasaya yeni para</div></div>` : ""}
      <div class="stat"><div class="k">Taranan ${c === "SOL" || c === "HYPE" ? "okuma" : "blok"}</div><div class="v">${S.blocks.length}</div><div class="sub">${esc(S.src || "")}</div></div>
    </div>
    ${exNet.length ? `<div class="mt">${exNet.map(([k, n, v]) => `<span class="pill ${n > 0 ? "bad" : n < 0 ? "good" : ""}" title="giriş ${nfmt(v.in, c)} · çıkış ${nfmt(v.out, c)}">${esc(k)} ${sgn(n, c)}</span>`).join(" ")}</div>` : ""}
    <h3 class="mt">${c === "SOL" || c === "HYPE" ? "Okuma okuma" : "Blok blok"} giriş / çıkış</h3>
    ${blocks.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>${c === "SOL" ? "Yuva" : c === "HYPE" ? "Saat" : "Blok"}</th><th>Saat (UTC)</th><th class="r">Giriş</th><th class="r">Çıkış</th><th class="r">Net</th><th>Borsalar</th></tr></thead><tbody>
      ${blocks.map(b => { const top = Object.entries(b.ex).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 4);
        return `<tr><td class="mono">${c === "HYPE" ? "—" : esc(PA.num(b.h, 0))}${c === "USD" ? `<div class="sub">${esc(b.src)}</div>` : ""}</td><td class="mono">${tUTC(b.t)}</td><td class="r ${b.in ? "neg" : "sub"}">${b.in ? nfmt(b.in, c) : "0"}</td><td class="r ${b.out ? "pos" : "sub"}">${b.out ? nfmt(b.out, c) : "0"}</td><td class="r ${PA.cls(-(b.in - b.out))}">${sgn(b.in - b.out, c)}<div class="sub">${usd(Math.abs(b.in - b.out), c)}</div></td>
          <td>${top.length ? top.map(([k, v]) => `<span class="sub" style="white-space:nowrap">${PA.exDot(k)}${esc(k)} <span class="${v > 0 ? "neg" : "pos"}">${sgn(v, c)}</span></span>`).join(" · ") : '<span class="sub">borsa hareketi yok</span>'}${b.tx.length ? `<details class="sub"><summary>${b.tx.length} ${b.bal ? "adres" : "işlem"}</summary>${b.tx.slice().sort((x, y) => Math.max(...Object.values(y.ex).map(Math.abs)) - Math.max(...Object.values(x.ex).map(Math.abs))).slice(0, 15).map(x => `<div style="margin:4px 0"><span class="mono">${Object.entries(x.ex).map(([k, v]) => `${esc(k)} <span class="${v > 0 ? "neg" : "pos"}">${sgn(v, c)}</span>`).join(", ")} · ${link(c, x)}</span><div class="sub">→ ${meaning(x, c, b.bal)}</div></div>`).join("")}</details>` : ""}</td></tr>`; }).join("")}
      </tbody></table></div>` : `<p class="sub">${S.busy || !S.last ? "İlk blok okunuyor…" : c === "BTC" ? "Yeni blok bekleniyor." : "Henüz değişim yok."}</p>`}`);
}
function trxNote(S) {   // Ethereum ve Tron ayrı ayrı: giriş/çıkış ve son okuma
  const by = { Ethereum: { in: 0, out: 0, n: 0 }, Tron: { in: 0, out: 0, n: 0 } };
  for (const b of S.blocks) { const k = b.src === "Tron" ? "Tron" : "Ethereum"; by[k].in += b.in; by[k].out += b.out; by[k].n++; }
  const row = k => { const x = by[k], net = x.in - x.out; return `<span class="pill ${net > 0 ? "bad" : net < 0 ? "good" : ""}">${k}: giriş ${PA.bigN(x.in)} · çıkış ${PA.bigN(x.out)} · net ${net >= 0 ? "+" : "−"}${PA.bigN(Math.abs(net))}</span>`; };
  return `<div class="mt">${row("Ethereum")} ${row("Tron")} <span class="sub">(son ${S.blocks.length} kayıt)</span></div>
    <div class="sub mt">Tron: ${T.last ? `<span class="livedot"></span> son okuma ${tUTC(T.last)} UTC · ${PA.num(T.n, 0)} USDT aktarımı tarandı` : "bağlanıyor…"}${T.gap ? ` · yoğunlukta ${T.gap} kez olayların bir kısmı atlandı (örneklem)` : ""}${T.err ? ` · <span class="neg">${esc(T.err)}</span>` : ""}</div>`;
}
/* bir işlemin anlamı */
function meaning(x, c, bal) {
  const e = Object.entries(x.ex).filter(([, v]) => v); const pos = e.filter(([, v]) => v > 0), neg = e.filter(([, v]) => v < 0);
  if (c === "USD") { if (pos.length && neg.length) return `<b>borsalar arası aktarım</b> (${esc(neg[0][0])} → ${esc(pos[0][0])})`;
    if (pos.length) return `<b>${esc(pos[0][0])}'a stabil para yatırma</b>: coin almak ya da teminat için → alım gücü artar`;
    if (neg.length) return `<b>${esc(neg[0][0])}'tan stabil para çekme</b>: kâr alma sonrası çıkış, DeFi ya da saklama → borsadaki alım gücü azalır`; return ""; }
  if (bal) return pos.length ? `${esc(pos[0][0])} cüzdanının bakiyesi arttı: borsaya ${c} geldi (yatırma ya da borsanın kendi cüzdanları arası aktarım)` : `${esc(neg[0][0])} cüzdanından ${c} çıktı (müşteri çekimi ya da borsa içi aktarım)`;
  if (pos.length && neg.length) return `<b>borsalar arası aktarım</b> (${esc(neg[0][0])} → ${esc(pos[0][0])}): piyasa etkisi zayıf`;
  if (pos.length) return `<b>${esc(pos[0][0])} borsasına yatırma</b>: genelde satmak ya da teminat için yapılır → olası satış baskısı`;
  if (neg.length) return `<b>${esc(neg[0][0])} borsasından çekme</b>: kişisel cüzdana / saklamaya → arz azalır, genelde birikim`;
  return "";
}
function liveVerdict(c, S) {
  const net = S.tin - S.tout, tot = S.tin + S.tout; if (!tot) return "Henüz borsa hareketi görülmedi.";
  const r = net / tot, u = Math.abs(net) * (F.px[c] || 0);
  const big = u > 5e6 ? "büyük" : u > 1e6 ? "orta" : "küçük";
  if (Math.abs(r) < 0.15) return `Giriş ve çıkış dengeli: belirgin bir yön yok.`;
  if (c === "USD") return net > 0 ? `Borsalara <b>net stabil para girişi</b> (${big}, ${usd(net, c)}): alım gücü artıyor; genelde olumlu.` : `Borsalardan <b>net stabil para çıkışı</b> (${big}, ${usd(-net, c)}): borsadaki alım gücü azalıyor.`;
  return net > 0 ? `Borsalara <b>net giriş</b> (${big}, ${usd(net, c)}): satılabilir arz artıyor; kısa vadede satış baskısı ihtimali.`
    : `Borsalardan <b>net çıkış</b> (${big}, ${usd(-net, c)}): coin cüzdanlara çekiliyor; arz azalır, genelde birikim işareti.`;
}
const link = (c, x) => { let id = String(x.id || "").split(":")[0];
  if (id.startsWith("tron_")) { id = id.slice(5); return `<a href="${esc("https://tronscan.org/#/transaction/" + id)}" target="_blank" rel="noopener">${esc(id.slice(0, 8) + "…" + id.slice(-4))}</a> <span class="pill">Tron</span>`; }
  const short = id.slice(0, 8) + "…" + id.slice(-4);
  const u = x.addr ? { SOL: "https://solscan.io/account/", HYPE: "https://app.hyperliquid.xyz/explorer/address/" }[c] : { BTC: "https://mempool.space/tx/", ETH: "https://etherscan.io/tx/", USD: "https://etherscan.io/tx/" }[c];
  return u ? `<a href="${esc(u + id)}" target="_blank" rel="noopener">${esc(short)}</a>` : esc(short); };
const exLink = (c, a) => isTrx(a) ? "https://tronscan.org/#/address/" + a : ({ BTC: "https://mempool.space/address/", ETH: "https://etherscan.io/address/", USD: "https://etherscan.io/address/", SOL: "https://solscan.io/account/", HYPE: "https://app.hyperliquid.xyz/explorer/address/" }[c] || "") + a;
const balOf = c => { const S = st(c); return c === "BTC" || c === "ETH" || c === "USD" ? [S.wb, S.wbBase, c === "BTC" ? S.wbT : S.wbT] : [S.bal, S.base, S.last]; };
function drawWal(c) {
  const el = $("#cfWal"); if (!el) return; const S = st(c);
  if (c === "VAR") { el.innerHTML = '<p class="sub">TGE sonrası.</p>'; return; }
  const [bal, base, t] = balOf(c); const ix = F.idx[c];
  const lst = Object.entries(bal || {}).filter(([a]) => ix?.has(norm(c, a)));
  if (!lst.length) { el.innerHTML = `<p class="sub">${c === "HYPE" ? "Tier-1 borsaların HyperCore HYPE cüzdanları herkese açık değil (Bybit ~2,8 Mn HYPE tutuyor ama adresleri yayımlanmıyor). HYPE için kurum cüzdanları aşağıda." : S.wbErr ? esc(S.wbErr) : "Cüzdan bakiyeleri okunuyor…"}</p>`; return; }
  const by = {}; for (const [a, v] of lst) { const ex = ix.get(norm(c, a)); (by[ex] = by[ex] || { s: 0, n: 0, l: [], d: 0 }); by[ex].s += v; by[ex].n++; by[ex].l.push([a, v]); if (base && a in base) by[ex].d += v - base[a]; }
  const rows = Object.entries(by).sort((a, b) => b[1].s - a[1].s); const tot = rows.reduce((s, [, v]) => s + v.s, 0);
  const every = { BTC: "3 dk", ETH: "60 sn", SOL: "15 sn", HYPE: "20 sn", USD: "60 sn (Tron 3 dk)" }[c];
  PA.setHTML(el, `<p class="sub">Tier-1 borsaların adresi herkesçe bilinen cüzdanlarının şu anki bakiyesi (zincirden, ${every}'da bir${c === "BTC" ? "; her borsanın en büyük 20 cüzdanı" : ""}). Toplam rezervin bir kısmıdır.${t ? ` Son okuma ${tUTC(t)} UTC.` : ""}</p>
    <div class="statgrid"><div class="stat"><div class="k">İzlenen borsa cüzdanlarında</div><div class="v">${nfmt(tot, c)} ${c}</div><div class="sub">${usd(tot, c)} · ${lst.length} cüzdan</div></div></div>
    <div class="scroll mt"><table class="tbl"><thead><tr><th>Borsa</th><th class="r">Cüzdan</th><th class="r">Bakiye</th><th class="r" title="Sayfayı açtığından beri">Değişim</th><th>En büyük cüzdanlar</th></tr></thead><tbody>
    ${rows.map(([ex, v]) => `<tr><td>${PA.exDot(ex)}<b>${esc(ex)}</b></td><td class="r">${v.n}</td><td class="r">${nfmt(v.s, c)}<div class="sub">${usd(v.s, c)}</div></td><td class="r ${PA.cls(-v.d)}">${Math.abs(v.d) > 1e-6 ? sgn(v.d, c) : "0"}</td>
      <td class="sub">${v.l.sort((a, b) => b[1] - a[1]).slice(0, 3).filter(x => x[1] > 0).map(([a, b]) => `<a href="${esc(exLink(c, a))}" target="_blank" rel="noopener" class="mono">${esc(a.slice(0, 6) + "…" + a.slice(-4))}</a> ${nfmt(b, c)}`).join(" · ")}</td></tr>`).join("")}
    </tbody></table></div>`);
}
let sato = null;
function drawEnt(c) {
  const el = $("#cfEnt"); if (!el) return;
  if (c === "VAR") { el.innerHTML = '<p class="sub">VAR TGE yapınca Variational hazinesi ve büyük sahipler buraya eklenir.</p>'; return; }
  const E = F.ent[c] || []; const [bal, base, t] = balOf(c);
  if (c === "BTC" && !sato) { sato = { u: 0 }; PA.getJSON("data/satoshi.json").then(d => { sato = { u: d.unspentBtc, n: d.n, asOf: d.asOf }; F.dirty = true; }).catch(() => { sato = null; }); }
  const rows = E.map(e => { const have = e.a.some(a => bal && a in bal); const v = e.a.reduce((s, a) => s + (bal?.[a] || 0), 0); const d = e.a.reduce((s, a) => s + (base && a in base && bal && a in bal ? bal[a] - base[a] : 0), 0); return { e, v, d, have }; }).sort((a, b) => b.v - a.v);
  if (!E.length && c !== "BTC") { el.innerHTML = `<p class="sub">${c === "SOL" ? "Solana'da kurum cüzdanları için doğrulanmış (resmi kaynakta geçen) adres bulunamadı; tahmini etiketler eklenmedi." : "—"}</p>`; return; }
  PA.setHTML(el, `<p class="sub">Herkese açık, haberlerde ya da kurumun kendi açıklamasında geçen cüzdanlar. Bakiye zincirden${t ? `, son okuma ${tUTC(t)} UTC` : ""}; "değişim" sayfayı açtığından beri.</p>
    <div class="scroll"><table class="tbl"><thead><tr><th>Kurum / kişi</th><th class="r">Bakiye</th><th class="r">Değişim</th><th>Adres</th></tr></thead><tbody>
    ${rows.map(({ e, v, d, have }) => `<tr><td style="min-width:170px"><b>${esc(e.n)}</b><div class="sub">${esc(e.d || "")}</div></td><td class="r">${have ? `${nfmt(v, c)}<div class="sub">${usd(v, c)}</div>` : '<span class="sub">okunuyor…</span>'}</td><td class="r ${PA.cls(d)}">${Math.abs(d) > 1e-6 ? sgn(d, c) : "0"}</td>
      <td class="sub">${e.a.map(a => `<a href="${esc(exLink(c, a))}" target="_blank" rel="noopener" class="mono">${esc(a.slice(0, 6) + "…" + a.slice(-4))}</a>`).join(" ")}</td></tr>`).join("")}
    ${c === "BTC" && sato?.u ? `<tr><td style="min-width:170px"><b>Satoshi Nakamoto (Patoshi)</b><div class="sub">${PA.num(sato.n, 0)} erken blok ödülü, binlerce adreste; ${esc(sato.asOf)} kontrolü</div></td><td class="r">${nfmt(sato.u, c)}<div class="sub">${usd(sato.u, c)}</div></td><td class="r sub">hiç hareket etmedi</td><td class="sub">çok adres</td></tr>` : ""}
    </tbody></table></div>
    <p class="sub">MicroStrategy (Strategy), ETF'ler (BlackRock, Fidelity) ve çoğu kurum adreslerini açıklamıyor; saklayıcı (Coinbase Prime vb.) cüzdanlarında dururlar, bu yüzden listede yoklar.</p>`);
}
const kindTxt = (e, c) => {
  if (e.m) return e.m === "mint" ? "<b>yeni stabil para basıldı</b>: piyasaya taze likidite (genelde borsalara ve kurumlara dağıtılır; olumlu)" : "<b>stabil para yakıldı</b>: geri ödeme / piyasadan likidite çıkışı";
  if (c === "USD" && !e.a) { if (e.fk === "ex" && e.tk === "ex") return "borsalar arası stabil para aktarımı";
    if (e.tk === "ex") return `<b>${esc(e.to)}'a stabil para girişi</b>: coin alımı ya da teminat için → alım gücü`;
    if (e.fk === "ex") return `<b>${esc(e.f)}'tan stabil para çıkışı</b>: borsadaki alım gücü azalır`; }
  if (e.a) return e.tk === "ent" ? `${esc(e.to)} bakiyesi arttı` : e.fk === "ent" ? `${esc(e.f)} bakiyesi azaldı` : e.tk ? `${esc(e.to)} cüzdanına geldi` : `${esc(e.f)} cüzdanından çıktı`;
  if (e.fk === "ex" && e.tk === "ex") return "borsalar arası aktarım: arz değişmez";
  if (e.tk === "ex") return `<b>${esc(e.to)}'a yatırma</b>: satış ya da teminat için olabilir → satış baskısı ihtimali`;
  if (e.fk === "ex") return `<b>${esc(e.f)}'tan çekme</b>: cüzdana / saklamaya → arz azalır`;
  if (e.tk === "ent" || e.fk === "ent") return `<b>kurum hareketi</b>: ${e.fk === "ent" ? esc(e.f) + " gönderdi" : ""}${e.fk === "ent" && e.tk === "ent" ? ", " : ""}${e.tk === "ent" ? esc(e.to) + " aldı" : ""}`;
  return "sahibi bilinmeyen büyük transfer (balina, saklayıcı ya da OTC)";
};
function drawBig(c) {
  const el = $("#cfBig"); if (!el) return; const l = big[c] || [];
  if (c === "VAR") { el.innerHTML = '<p class="sub">TGE sonrası.</p>'; return; }
  const th = { BTC: "≥ 1 Mn $ borsa/kurum işlemleri, ≥ 5 Mn $ diğer", ETH: "≥ 1 Mn $ borsa/kurum, ≥ 5 Mn $ diğer", SOL: "tier-1 borsa ve kurum cüzdanlarında ≥ 1 Mn $ değişim", HYPE: "kurum cüzdanlarında ≥ 250 Bin $ değişim", USD: "≥ 1 Mn $ borsa/ihraççı aktarımları, ≥ 1 Mn $ basım/yakım, ≥ 20 Mn $ diğer (Ethereum + Tron)" }[c];
  const nt = ntfTh(); const ntf = `<div class="flex mt" style="gap:6px;flex-wrap:wrap"><span class="sub">Bildirim:</span>${[[0, "kapalı"], [1e6, "≥ 1 Mn $"], [5e6, "≥ 5 Mn $"], [2e7, "≥ 20 Mn $"], [5e7, "≥ 50 Mn $"]].map(([v, t]) => `<button class="btn sm ${nt === v ? "on" : ""}" data-cfntf="${v}">${t}</button>`).join("")}</div>
    <p class="sub">Bildirim, sekme açıkken (ya da 60 sn içinde) görülen transferler için gelir; tüm coinlerde aynı eşik.</p>`;
  PA.setHTML(el, `<p class="sub">${th}. Bu cihazda, sekme açıkken görülenler (son 40). Aynı borsa/kurum içindeki aktarımlar gösterilmez.</p>${ntf}
    ${l.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Saat (UTC)</th><th class="r">Miktar</th><th>Kimden → kime</th></tr></thead><tbody>
    ${l.map(e => `<tr><td class="mono">${new Date(e.t).toISOString().slice(5, 16).replace("T", " ")}</td><td class="r"><b>${c === "USD" ? PA.big(e.v) : nfmt(e.v, c) + " " + c}</b><div class="sub">${c === "USD" ? "" : usd(e.v, c)}</div></td>
      <td>${e.a || e.m ? (e.m ? `<span class="${e.m === "mint" ? "pos" : "neg"}">${esc(e.f || e.to)}</span> · ${link(c, { id: e.id })}` : "") : `<span class="${e.fk === "ex" ? "pos" : ""}">${esc(e.f || "bilinmeyen")}</span> → <span class="${e.tk === "ex" ? "neg" : ""}">${esc(e.to || "bilinmeyen")}</span> · `}${e.a || e.m ? "" : link(c, { id: e.id })}<div class="sub">→ ${kindTxt(e, c)}</div></td></tr>`).join("")}
    </tbody></table></div>` : `<p class="sub">${c === "BTC" ? "Yeni blok taranınca büyük transferler burada görünür (~10 dk'da bir blok)." : "Henüz eşiği aşan transfer yok."}</p>`}`);
}
function ctl() {
  const el = $("#cfCtl"); if (!el) return;
  el.innerHTML = `<div class="seg">${COINS.map(c => `<button data-cfc="${c}" class="${F.coin === c ? "on" : ""}">${PA.coinIcon({ sym: c === "USD" ? "USDT" : c }, 16)} ${NAME(c)}${c === "VAR" ? ' <span class="sub">TGE</span>' : ""}</button>`).join("")}</div>`;
}
function draw() { F.dirty = false; if (!on()) return; const c = F.coin; $("#t-borsa")?.classList.toggle("cfinv", c === "USD"); drawSum(); drawRes(c); drawBig(c); drawEnt(c); drawWal(c); drawLive(c); const s = $("#cfSt"); if (s) s.textContent = F.px[c] && c !== "USD" ? `1 ${c} = ${PA.usd(F.px[c])}` : ""; }
/* genel görünüm: tüm coinlerde tier-1 rezerv değişimi + oturumdaki canlı net */
function drawSum() {
  const el = $("#cfSum"); if (!el || !F.res) return; let score = 0, n = 0;
  const rows = ["BTC", "ETH", "SOL", "HYPE", "USD"].map(c => { const r = resRows(c); if (!r.length) return "";
    const t = { now: 0, d1: 0, d7: 0 }; for (const x of r) for (const k in t) t[k] += x[k] || 0;
    const p1 = t.now ? t.d1 / (t.now - t.d1) * 100 : 0, p7 = t.now ? t.d7 / (t.now - t.d7) * 100 : 0;
    const good = c === "USD" ? p7 > 0 : p7 < 0; if (Math.abs(p7) > 0.3) { score += good ? 1 : -1; n++; }
    const cl = v => (c === "USD" ? v > 0 : v < 0) ? "pos" : v === 0 ? "" : "neg"; const S = F.L[c]; const lv = S ? S.tin - S.tout : 0;
    return `<tr data-cfc="${c}" style="cursor:pointer"><td>${PA.coinIcon({ sym: c === "USD" ? "USDT" : c }, 16)} <b>${NAME(c)}</b></td><td class="r ${cl(p1)}">${(p1 > 0 ? "+" : "") + PA.num(p1, 2)}%</td><td class="r ${cl(p7)}">${(p7 > 0 ? "+" : "") + PA.num(p7, 2)}%<div class="sub">${PA.big(Math.abs(t.d7) * (F.px[c] || 0))}</div></td><td class="r ${lv ? cl(lv) : "sub"}">${lv ? sgn(lv, c) : "—"}</td><td class="sub">${good ? (c === "USD" ? "alım gücü artıyor" : "borsadan çıkış (birikim)") : (c === "USD" ? "alım gücü azalıyor" : "borsaya giriş (arz artıyor)")}</td></tr>`; }).join("");
  const v = !n ? "" : score >= 2 ? "Genel tablo <b>olumlu</b>: coinler borsalardan çekiliyor ve/veya stabil para borsalara giriyor." : score <= -2 ? "Genel tablo <b>olumsuz</b>: coinler borsalara giriyor ve/veya stabil para borsalardan çıkıyor." : "Genel tablo <b>karışık</b>: coinler arasında yön birliği yok.";
  PA.setHTML(el, `<div class="scroll"><table class="tbl"><thead><tr><th>Varlık</th><th class="r">24 sa rezerv</th><th class="r">7 gün rezerv</th><th class="r" title="Bu oturumda canlı zincirden görülen net">Canlı net</th><th>Anlamı (7 gün)</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${v ? `<div class="note mt">${v} <span class="sub">Tier-1 borsalar, DefiLlama rezervi; yatırım tavsiyesi değildir.</span></div>` : ""}`);
}

PA.views.borsa = async () => { ctl(); start(); await loadFiles(); await loadPx(); draw(); };
document.addEventListener("click", e => { const nb = e.target.closest("[data-cfntf]");
  if (nb) { const v = +nb.dataset.cfntf; try { localStorage.setItem(NTFKEY, String(v)); } catch { } if (v && "Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => { }); F.dirty = true; draw(); return; } });
document.addEventListener("click", e => { const b = e.target.closest("[data-cfc]"); if (!b) return;
  F.coin = b.dataset.cfc; try { localStorage.setItem(KEY, F.coin); } catch { } if (btcWs && F.coin !== "BTC") { const w = btcWs; btcWs = null; try { w.close(); } catch { } }
  ctl(); draw(); const c = F.coin; if (c === "BTC") btcStart(); else if (c === "ETH") ethTick(); else if (c === "SOL") solTick(); else if (c === "HYPE") hypeTick(); else if (c === "USD") { usdTick(); trxTick(); } });
/* sekmeden çıkınca 60 sn sonra kapanır */
setInterval(() => { if (!on() && timer && !F.stopT) F.stopT = setTimeout(() => { F.stopT = 0; if (!on()) stop(); }, 60e3); if (on()) { clearTimeout(F.stopT); F.stopT = 0; if (!timer) start(); } }, 5000);
})();
