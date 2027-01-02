/* Quantico – cüzdanlar, portföy, sinyaller, öneri motoru, değerleme */
"use strict";
(() => {
const { S, M, clamp, sma, getJSON } = PA;

/* ================= CÜZDANLAR (salt-okunur, adres ile) ================= */
PA.WALLET_TYPES = { evm: "EVM (+ Hyperliquid ve Lighter hesabı)", sol: "Solana", btc: "Bitcoin", hl: "Hyperliquid", lighter: "Lighter" };
const PN = c => `https://${c}-rpc.publicnode.com`;
/* her zincir: birkaç anahtarsız sunucu (biri yanıt vermezse sıradaki); metric: Metric havuzlarındaki tüm tokenlar da okunur (fiyat Metric'ten) */
const EVM = [
  { id: "eth", name: "Ethereum", metric: 1, rpc: [PN("ethereum"), "https://eth.llamarpc.com", "https://1rpc.io/eth", "https://eth.drpc.org"], native: ["ETH", "ethereum"], tokens: [
    ["USDC", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", 6], ["USDT", "0xdAC17F958D2ee523a2206206994597C13D831ec7", 6]] },
  { id: "arb", name: "Arbitrum", rpc: [PN("arbitrum-one"), "https://arb1.arbitrum.io/rpc", "https://1rpc.io/arb", "https://arbitrum.drpc.org"], native: ["ETH", "ethereum"], tokens: [
    ["USDC", "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", 6], ["USDT", "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", 6]] },
  { id: "base", name: "Base", rpc: [PN("base"), "https://mainnet.base.org", "https://1rpc.io/base", "https://base.drpc.org"], native: ["ETH", "ethereum"], tokens: [
    ["USDC", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", 6]] },
  { id: "op", name: "Optimism", rpc: [PN("optimism"), "https://mainnet.optimism.io", "https://1rpc.io/op", "https://optimism.drpc.org"], native: ["ETH", "ethereum"], tokens: [
    ["USDC", "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", 6]] },
  { id: "bsc", name: "BSC", metric: 56, rpc: [PN("bsc"), "https://bsc-dataseed.bnbchain.org", "https://1rpc.io/bnb", "https://bsc.drpc.org"], native: ["BNB", "binancecoin"], tokens: [
    ["USDT", "0x55d398326f99059fF775485246999027B3197955", 18], ["USDC", "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", 18]] },
  { id: "polygon", name: "Polygon", rpc: [PN("polygon-bor"), "https://polygon-rpc.com", "https://1rpc.io/matic", "https://polygon.drpc.org"], native: ["POL", "polygon-ecosystem-token"], tokens: [
    ["USDC", "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", 6]] },
  { id: "rh", name: "Robinhood", metric: 4663, rpc: ["https://rpc.mainnet.chain.robinhood.com", "https://robinhood.drpc.org", "https://robinhood-rpc.publicnode.com"], native: ["ETH", "ethereum"], tokens: [
    ["USDG", "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168", 6]] },
];
/* 6 sn zaman aşımlı, önbelleksiz istek (tarayıcı eski bakiyeyi önbellekten vermesin) */
const post6 = (url, body) => { const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 6000);
  return getJSON(url, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ac.signal }).finally(() => clearTimeout(t)); };
const rpc = (url, method, params) => post6(url, { jsonrpc: "2.0", id: 1, method, params }).then(d => { if (d.error) throw new Error(d.error.message); return d.result; });
/* zincirin sunucularını sırayla dene; çalışanı hatırla */
async function rpcAny(ch, method, params) { const L = ch.rpc; let last; for (let k = 0; k < L.length; k++) { const i = ((ch.ok || 0) + k) % L.length;
  try { const r = await rpc(L[i], method, params); ch.ok = i; return r; } catch (e) { last = e; } } throw last; }
/* toplu sorgu (JSON-RPC dizi): 40'arlı parça; desteklemeyen sunucuda tek tek */
async function rpcBatch(ch, calls) { const out = new Array(calls.length).fill(null);
  for (let i = 0; i < calls.length; i += 40) { const part = calls.slice(i, i + 40).map((c, k) => ({ jsonrpc: "2.0", id: i + k, method: c[0], params: c[1] }));
    let done = false; for (let k = 0; k < ch.rpc.length && !done; k++) { const u = ch.rpc[((ch.ok || 0) + k) % ch.rpc.length];
      try { const r = await post6(u, part); if (!Array.isArray(r)) throw 0; for (const x of r) out[x.id] = x.result ?? null; done = true; } catch { } } }
  return out; }
const hexToNum = (h, dec) => { try { return Number(BigInt(h && h !== "0x" ? h : "0x0")) / 10 ** dec; } catch { return 0; } };
/* Metric havuzlarındaki tokenlar (adres, sembol, ondalık, fiyat): zincir başına 30 dk önbellek */
const MT = {};
function metricTokens(cid) { const c = MT[cid]; if (c && Date.now() - c.at < 30 * 60e3) return c.p;   /* aynı anda taranan cüzdanlar tek isteği paylaşır */
  const p = metricTokens0(cid); MT[cid] = { at: Date.now(), p }; return p; }
async function metricTokens0(cid) { const m = {};
  try { let off = 0; for (let n = 0; n < 4 && off != null; n++) { const d = await getJSON(`https://api.metric.xyz/public/v1/evm/metadata?chainIds=${cid}&include24h=false&sortBy=tvl&count=500&offset=${off}`);
      for (const p of d.data || []) for (const k of [0, 1]) { const a = (p["token" + k] || "").toLowerCase(); if (!a || m[a]) continue; m[a] = { sym: p[`token${k}Symbol`], dec: +p[`token${k}Decimals`] || 18, px: +p[`token${k}FiatPrice`] || null, img: p[`token${k}LogoUrl`] }; }
      off = d.nextOffset ?? null; } } catch { }
  if (!Object.keys(m).length) setTimeout(() => { if (MT[cid]?.at < Date.now() - 60e3) delete MT[cid]; }, 120e3);   /* boş geldiyse 2 dk sonra yeniden denenebilir */
  return m; }
const STB = new Set(["USDC", "USDT", "USDG", "USD1", "USDE", "DAI", "FDUSD", "PYUSD", "USDS", "USDT0"]);

PA.metricTokens = metricTokens;
PA.validAddress = (type, a) => ({
  evm: /^0x[0-9a-fA-F]{40}$/, hl: /^0x[0-9a-fA-F]{40}$/, lighter: /^0x[0-9a-fA-F]{40}$/,
  sol: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/, btc: /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/ }[type] || /./).test(a);

async function scanEvm(addr) {
  const items = []; const data = "0x70a08231" + addr.slice(2).toLowerCase().padStart(64, "0");
  await Promise.all(EVM.map(async ch => {
    try {
      const bal = hexToNum(await rpcAny(ch, "eth_getBalance", [addr, "latest"]), 18);
      if (bal > 1e-6) items.push({ sym: ch.native[0], cgId: ch.native[1], amt: bal, chain: ch.name });
      const seen = new Set();
      await Promise.all(ch.tokens.map(async ([sym, ca, dec]) => { seen.add(ca.toLowerCase());
        const v = hexToNum(await rpcAny(ch, "eth_call", [{ to: ca, data }, "latest"]), dec);
        if (v > 0.01) items.push({ sym, cgId: null, amt: v, price: 1, chain: ch.name, cat: "stable" });
      }));
      if (ch.metric) { const mt = await metricTokens(ch.metric); const list = Object.entries(mt).filter(([a]) => !seen.has(a));
        const res = await rpcBatch(ch, list.map(([a]) => ["eth_call", [{ to: a, data }, "latest"]]));
        list.forEach(([a, t], k) => { const v = hexToNum(res[k], t.dec); if (!(v > 0)) return; const st = STB.has((t.sym || "").toUpperCase()); const px = st ? 1 : t.px;
          if (px == null ? v < 1e-9 : v * px < 0.5) return;   /* 0,5 $ altı kırıntı */
          items.push({ sym: t.sym, amt: v, price: px ?? undefined, chain: ch.name, cat: st ? "stable" : t.sym === "WETH" ? "eth" : "alt", img: t.img, src: "Metric fiyatı" }); }); }
    } catch (e) { items.push({ sym: "?", chain: ch.name, err: "okunamadı (sunucular yanıt vermedi)" }); }
  }));
  /* Metric LP pozisyonları (havuzdaki para cüzdanda token olarak görünmez): Metric API'sinin güncel değeri */
  await Promise.all([1, 56, 4663].map(async cid => { try { const d = await getJSON(`https://api.metric.xyz/public/v1/evm/${cid}/positions/${addr.toLowerCase()}?contract_version=v1&fiat=USD&periods=24h`, { cache: "no-store" });
    for (const q of Array.isArray(d) ? d : []) { const v = +q.performance?.currentValueFiat || 0; if (v < 0.5) continue; const mt = MT[cid]?.m || {}; const s0 = mt[(q.token0 || "").toLowerCase()]?.sym || "?", s1 = mt[(q.token1 || "").toLowerCase()]?.sym || "?";
      items.push({ sym: `LP ${s0}/${s1}`, amt: 1, price: v, chain: { 1: "Ethereum", 56: "BSC", 4663: "Robinhood" }[cid] + " · Metric LP", cat: "alt", src: "Metric API" }); } } catch { } }));
  // Aynı adresin Hyperliquid ve Lighter hesapları (varsa)
  const positions = [];
  const [hl, li] = await Promise.allSettled([scanHl(addr), scanLighter(addr)]);
  for (const r of [hl, li]) if (r.status === "fulfilled") { items.push(...r.value.items); positions.push(...(r.value.positions || [])); }
  return { items, positions };
}
/* Solana: her istek için RPC'ler arasında otomatik geçiş (publicnode token listesini, mainnet-beta bakiyeyi zaman zaman reddediyor),
   klasik SPL + Token-2022 tokenları; sembol, ad ve fiyat Jupiter'den (tek istekte 50 token). */
const SOL_RPC = ["https://solana-rpc.publicnode.com", "https://api.mainnet-beta.solana.com"];
async function solRpc(method, params, order = SOL_RPC) { let last; for (const u of order) { try { return await rpc(u, method, params); } catch (e) { last = e; } } throw last; }
const SOL_STABLE = new Set(["USDC", "USDT", "USDS", "PYUSD", "USDG", "USD1", "USDE", "FDUSD", "EURC"]);
async function scanSol(addr) {
  const items = [], notes = [];
  const bal = {}; let okProg = 0, solDone = false;
  /* 1) Jupiter bakiye uç noktası: SOL + tüm SPL/Token-2022 tokenları tek istekte, tarayıcıdan erişilebilir */
  try { const j = await getJSON(`https://lite-api.jup.ag/ultra/v1/balances/${addr}`, { cache: "no-store" });
    for (const [m, v] of Object.entries(j || {})) { const amt = +v?.uiAmount; if (!(amt > 0)) continue;
      if (m === "SOL") { items.push({ sym: "SOL", cgId: "solana", amt, chain: "Solana" }); solDone = true; } else bal[m] = (bal[m] || 0) + amt; }
    okProg = 2; solDone = true; } catch { }
  /* 2) Yedek: Solana RPC'leri */
  if (!solDone) try { const lam = await solRpc("getBalance", [addr]); const sol = (lam?.value ?? lam) / 1e9; if (sol > 1e-6) items.push({ sym: "SOL", cgId: "solana", amt: sol, chain: "Solana" }); }
    catch { notes.push("SOL bakiyesi okunamadı"); }
  if (!okProg) for (const prog of ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]) {
    try { const r = await solRpc("getTokenAccountsByOwner", [addr, { programId: prog }, { encoding: "jsonParsed" }], [SOL_RPC[1], SOL_RPC[0]]); okProg++;
      for (const a of r?.value || []) { const info = a.account?.data?.parsed?.info; const amt = info?.tokenAmount?.uiAmount; if (amt > 0) bal[info.mint] = (bal[info.mint] || 0) + amt; } }
    catch { }
  }
  if (!okProg) notes.push("token listesi okunamadı (Solana sunucuları yanıt vermedi, birazdan Tara'ya bas)");
  const mints = Object.keys(bal); const meta = {};
  for (let i = 0; i < Math.min(mints.length, 400); i += 50) {   /* en fazla 8 istek (spam token yığınlarında hız sınırına takılmasın) */
    for (let k = 0; k < 3; k++) { try { const d = await getJSON("https://lite-api.jup.ag/tokens/v2/search?query=" + mints.slice(i, i + 50).join(",")); for (const t of d || []) meta[t.id] = t; break; }
      catch (e) { if (!/^429/.test(e.message || "")) break; await new Promise(r => setTimeout(r, 1500 * (k + 1))); } }   /* hız sınırı: bekleyip yeniden dene */
  }
  let dust = 0, spam = 0;
  for (const m of mints) {
    const t = meta[m]; const sym = (t?.symbol || m.slice(0, 4) + "…" + m.slice(-3)).toUpperCase();
    const stable = SOL_STABLE.has(sym); const price = t?.usdPrice ?? (stable ? 1 : undefined);
    if (price != null && price * bal[m] < 0.5 && !stable) { dust++; continue; }               // 0,5 $ altı tozları gizle
    if (price == null && !t?.isVerified) { spam++; continue; }                                 // fiyatı olmayan, doğrulanmamış (çoğu spam) tokenlar
    items.push({ sym, name: t?.name, amt: bal[m], price, cat: stable ? "stable" : "alt", chain: "Solana", mint: m, img: t?.icon, unverified: t ? !t.isVerified : true });
  }
  const unpriced = items.filter(x => x.price == null && x.sym !== "SOL").length;
  if (dust) notes.push(`${dust} küçük token (0,5 $ altı) gizlendi`);
  if (spam) notes.push(`${spam} fiyatsız/doğrulanmamış token gizlendi`);
  if (unpriced) notes.push(`${unpriced} tokenın fiyatı bulunamadı`);
  if (!items.length && !notes.length) notes.push("Bu adreste SOL ya da token bulunamadı");
  return { items, note: notes.join(" · ") };
}
async function scanBtc(addr) {
  const d = await getJSON(`https://mempool.space/api/address/${addr}`);
  const sats = (d.chain_stats.funded_txo_sum - d.chain_stats.spent_txo_sum) + (d.mempool_stats.funded_txo_sum - d.mempool_stats.spent_txo_sum);
  return { items: [{ sym: "BTC", cgId: "bitcoin", amt: sats / 1e8, chain: "Bitcoin" }] };
}
/* birden çok cüzdan aynı anda taranırken fiyat listesi bir kez iner */
let HM = { at: 0, p: null }; const hlMids = post => { if (!HM.p || Date.now() - HM.at > 15e3) { const p = post({ type: "allMids" }); HM = { at: Date.now(), p }; p.catch(() => { if (HM.p === p) HM.p = null; }); } return HM.p; };
async function scanHl(addr) {
  const post = body => getJSON("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const [perp, spot, mids, ab] = await Promise.all([post({ type: "clearinghouseState", user: addr }), post({ type: "spotClearinghouseState", user: addr }), hlMids(post), post({ type: "userAbstraction", user: addr }).catch(() => null)]);
  const items = [];
  /* tek teminat (unified/portfolio): perp hesap değeri spot USDC'nin içindedir; eklenirse pozisyon teminatı iki kez sayılır */
  const uni = /unified|portfolio|^[up]$/i.test(typeof ab === "string" ? ab : JSON.stringify(ab || ""));
  const acct = uni ? 0 : +perp.marginSummary?.accountValue || 0;
  if (acct) items.push({ sym: "USDC", amt: acct, price: 1, cat: "stable", chain: "Hyperliquid perp hesabı" });
  for (const b of spot.balances || []) {
    const amt = +b.total; if (!amt) continue;
    const coin = b.coin.replace(/^U(?=(BTC|ETH|SOL)$)/, "");
    const stable = ["USDC", "USDT0", "USDH", "USDE"].includes(b.coin);
    const px = stable ? 1 : +(mids[coin] || mids[b.coin] || 0) || undefined;
    items.push({ sym: b.coin, amt, price: px, cat: stable ? "stable" : coin === "BTC" ? "btc" : coin === "ETH" ? "eth" : "alt", chain: "Hyperliquid spot" });
  }
  const positions = (perp.assetPositions || []).map(p => p.position).map(p => ({ coin: p.coin, size: +p.szi, entry: +p.entryPx, pnl: +p.unrealizedPnl,
    lev: p.leverage?.value, liq: p.liquidationPx ? +p.liquidationPx : null, value: +p.positionValue, src: "hl", fund: +(p.cumFunding?.sinceOpen || 0) }));
  return { items, positions };
}
async function scanLighter(addr) {
  const r = await fetch(`https://mainnet.zklighter.elliot.ai/api/v1/account?by=l1_address&value=${addr}`); const d = await r.json().catch(() => ({}));
  if (!r.ok) { if (/not found/i.test(d?.message || "")) return { items: [], positions: [], note: "Lighter hesabı yok" }; throw new Error(r.status + " Lighter"); }
  const accts = d.accounts || (d.account ? [d.account] : []);
  const total = accts.reduce((s, a) => s + (+a.total_asset_value || +a.collateral || 0), 0);
  const positions = accts.flatMap(a => (a.positions || []).filter(p => +p.position).map(p => ({ coin: p.symbol, size: +p.position * (p.sign === -1 ? -1 : 1),
    entry: +p.avg_entry_price, pnl: +p.unrealized_pnl, value: +p.position_value, src: "lighter" })));
  return { items: total ? [{ sym: "USDC", amt: total, price: 1, cat: "stable", chain: "Lighter hesabı" }] : [], positions };
}
PA.scanWallet = async w => {
  const fn = { evm: scanEvm, sol: scanSol, btc: scanBtc, hl: scanHl, lighter: scanLighter }[w.type];
  try { const r = await fn(w.address.trim()); M.wallets[w.id] = { ...r, at: new Date().toISOString() }; }
  catch (e) { M.wallets[w.id] = { items: [], err: "Okunamadı: " + (e.message || e), at: new Date().toISOString() }; }
};
PA.scanAllWallets = async () => { await Promise.all(S.wallets.map(PA.scanWallet)); };

/* ================= PORTFÖY ================= */
const stockLookup = sym => {
  const st = M.markets?.stocks; if (!st) return null;
  const s = sym.toUpperCase();
  return [...(st.us || []), ...(st.bist || [])].find(x => x.sym.toUpperCase() === s || x.sym.toUpperCase() === s + ".IS");
};
PA.stockLookup = stockLookup;
const catOf = PA.catOf = a => {
  if (a.cat && a.cat !== "auto") return a.cat;
  if (a.kind === "us" || a.kind === "bist") return "hisse";
  if (a.cgId === "bitcoin") return "btc";
  if (a.cgId === "ethereum") return "eth";
  if (PA.STABLES.includes((a.sym || "").toLowerCase())) return "stable";
  return a.cgId ? "alt" : "diger";
};
const priceOf = PA.priceOf = a => {
  if (a.kind === "us" || a.kind === "bist") {
    const q = stockLookup(a.sym);
    if (q) return q.ccy === "TRY" ? (M.usdtry ? q.last / M.usdtry : null) : q.last;
    return a.manual ?? null;
  }
  if (a.cgId && M.prices[a.cgId]?.usd != null) return M.prices[a.cgId].usd;
  if (a.price != null) return a.price;
  return a.manual ?? null;
};
/* İşlem defteri: açılış bakiyeleri (S.assets) + alış/satış işlemleri (S.trades) → güncel pozisyonlar.
   Maliyet ağırlıklı ortalama yöntemiyle; satışta gerçekleşen K/Z hesaplanır. */
PA.posKey = (kind, sym) => (kind || "crypto") + ":" + String(sym || "").toUpperCase();
PA.positions = () => {
  const pos = S.assets.map((a, i) => ({ ...a, idx: i, amt0: +a.amt || 0, amt: +a.amt || 0, cost: a.cost ?? null, realized: 0, nTrades: 0, bought: 0, sold: 0 }));
  const map = new Map(pos.map(p => [PA.posKey(p.kind, p.sym), p]));
  const trades = (S.trades || []).map((t, i) => ({ ...t, idx: i })).sort((a, b) => (a.date || "").localeCompare(b.date || "") || a.idx - b.idx);
  for (const t of trades) {
    const p = map.get(PA.posKey(t.kind, t.sym)); if (!p) { t.orphan = true; continue; }
    const px = +t.priceUsd || 0, fee = +t.feeUsd || 0; p.nTrades++;
    if (t.side === "buy") {
      const n = p.amt + t.qty; const prev = p.cost ?? px;
      p.cost = n > 0 ? (p.amt * prev + t.qty * px + fee) / n : px; p.amt = n; p.bought += t.qty * px + fee;
    } else {
      const q = Math.min(t.qty, p.amt); const base = p.cost ?? px;
      t.realized = (px - base) * q - fee; t.short = t.qty - q > 1e-12; p.realized += t.realized; p.amt -= q; p.sold += q * px - fee;
    }
  }
  return { pos, trades, realized: pos.reduce((s, p) => s + p.realized, 0) };
};
PA.holdings = () => {
  const P = PA.positions();
  const manual = P.pos.filter(p => p.amt > 1e-12 || p.nTrades === 0).map(p => ({ ...p, src: p.nTrades ? "İşlem defteri" : "Manuel" }));
  const fromW = S.wallets.filter(w => w.include !== false).flatMap(w => (M.wallets[w.id]?.items || []).filter(i => !i.err && i.amt)
    .map(i => ({ ...i, name: i.chain, src: w.label || PA.WALLET_TYPES[w.type], wallet: true })));
  const rows = [...manual, ...fromW].map(a => {
    const p = priceOf(a); const v = p == null ? null : p * a.amt; const q = (a.kind === "us" || a.kind === "bist") ? stockLookup(a.sym) : null;
    return { ...a, price: p, value: v, cat: catOf(a), chg: q ? q.d1 : M.prices[a.cgId]?.usd_24h_change, pnl: a.cost && p ? (p / a.cost - 1) * 100 : null };
  });
  /* Opsiyon günlüğündeki pozisyonlar: Deribit işaret fiyatıyla değerlenir; satılan opsiyon eksi değer (yükümlülük) olarak görünür */
  (S.options || []).forEach((t, i) => {
    const e = PA.optionsFor(t.cur)?.expiries?.find(x => x.exp === t.exp); const leg = e?.rows?.find(r => r.k === +t.strike)?.[t.type];
    const mark = leg ? leg.mark * e.F : null; const sgn = t.side === "long" ? 1 : -1;
    rows.push({ sym: `${t.cur}-${t.exp}-${t.strike}-${t.type}`, name: `${t.side === "long" ? "Alış" : "Satış"} ${t.type === "C" ? "call" : "put"} · ${e ? Math.round(e.T * 365) + " gün" : "vade?"}`,
      kind: "option", cat: "opsiyon", src: "Opsiyon günlüğü", wallet: true, amt: t.qty * sgn, price: mark, cost: +t.premium, value: mark == null ? null : mark * t.qty * sgn,
      pnl: mark != null && t.premium ? (mark / t.premium - 1) * 100 * sgn : null, chg: null, optIdx: i });
  });
  const total = rows.reduce((s, r) => s + (r.value || 0), 0);
  const byCat = {}; Object.keys(PA.CATS).forEach(k => byCat[k] = 0); rows.forEach(r => byCat[r.cat] += r.value || 0);
  const cost = rows.reduce((s, r) => s + (r.cost ? r.cost * r.amt : r.value || 0), 0);
  const unreal = rows.reduce((s, r) => s + (r.cost && r.value != null ? r.value - r.cost * r.amt : 0), 0);   // opsiyonlarda amt işaretli: (mark − prim) × adet × yön
  return { rows, total, byCat, cost, unreal, realized: P.realized, trades: P.trades };
};

/* ================= SİNYALLER ================= */
PA.NOSCORE = new Set(["dom", "season", "fng"]);
PA.computeSignals = () => {
  const sig = []; const oc = M.markets?.onchain; const cyc = M.markets?.cycle?.projection;
  const btcP = M.prices.bitcoin?.usd ?? oc?.price;
  M.calc = M.calc || {};
  if (M.btc && M.btc.length > 150) {
    const closes = M.btc.map(p => p[1]); const last = btcP ?? closes.at(-1);
    const wk = []; for (let i = closes.length - 1; i >= 0; i -= 7) wk.unshift(closes[i]);
    const sma20 = sma(wk.slice(-20)), ema21 = PA.emaSeries(wk, 21).at(-1);
    const lo = Math.min(sma20, ema21), hi = Math.max(sma20, ema21); const dist = (last / hi - 1) * 100;
    const s = last > hi ? clamp(dist / 20, 0.2, 1) : last < lo ? clamp((last / lo - 1) * 100 / 20, -1, -0.2) : 0;
    sig.push({ key: "bmsb", group: "Trend", name: "Boğa piyasası destek bandı", who: "Cowen · teknik", score: s,
      val: last > hi ? "Bandın üzerinde" : last < lo ? "Bandın altında" : "Bandın içinde", note: `20H SMA ${PA.usd(sma20)} · 21H EMA ${PA.usd(ema21)} · fark ${PA.pct(dist)}` });
    Object.assign(M.calc, { sma20, ema21 });
  }
  if (oc) {
    // Değerleme: MVRV, gerçekleşmiş fiyat, Mayer, 200H SMA, Puell. Düşük → birikim (pozitif)
    const mv = oc.mvrv; const mvS = mv == null ? 0 : clamp((1.8 - mv) / 1.2, -1, 1);
    sig.push({ key: "mvrv", group: "Zincir üstü", name: "MVRV oranı", who: "Zincir üstü değerleme", score: mvS, val: PA.num(mv, 2),
      note: `Z-skor ${PA.num(oc.mvrvZ, 2)} · <1 tarihsel dip bölgesi, >3.5 tepe bölgesi` });
    sig.push({ key: "realized", group: "Zincir üstü", name: "Gerçekleşmiş fiyat", who: "Ortalama maliyet tabanı", score: clamp((1.3 - oc.priceToRealized) / 0.5, -1, 1),
      val: PA.usd(oc.realizedPrice), note: `Fiyat / gerçekleşmiş ${PA.num(oc.priceToRealized, 2)}x · ayı piyasası dipleri genelde bu seviyenin altında oluşur` });
    sig.push({ key: "w200", group: "Zincir üstü", name: "200 haftalık ortalama", who: "Uzun vadeli taban", score: clamp((1.25 - oc.priceTo200w) / 0.5, -1, 1),
      val: PA.usd(oc.sma200w), note: `Fiyat / 200H SMA ${PA.num(oc.priceTo200w, 2)}x · Mayer çarpanı ${PA.num(oc.mayer, 2)}` });
    sig.push({ key: "puell", group: "Zincir üstü", name: "Puell çarpanı", who: "Madenci geliri", score: clamp((1 - oc.puell) / 0.6, -1, 1),
      val: PA.num(oc.puell, 2), note: `${oc.hashRibbon?.state || ""} · borsalardaki BTC 30g ${PA.pct(oc.exchangeSupply30dChg)}` });
  }
  if (cyc) {
    const d = cyc.daysSinceTop; const [w0, w1] = cyc.bottomWindow.map(x => (new Date(x) - new Date(M.markets.cycle.cycles.at(-1).top)) / 864e5);
    let cs, txt;
    if (d < 250) { cs = -0.5; txt = "Tepe sonrası erken ayı fazı"; }
    else if (d < w0 - 30) { cs = -0.2; txt = "Ayı fazı, dip penceresine yaklaşılıyor"; }
    else if (d <= w1 + 60) { cs = 0.5; txt = "Tarihsel dip penceresi"; }
    else if (d <= 900) { cs = 0.7; txt = "Dip sonrası birikim / erken boğa"; }
    else { cs = 0.3; txt = "Döngü ortası"; }
    sig.push({ key: "cycle", group: "Döngü", name: "4 yıllık döngü konumu", who: "Loukas · döngü", score: cs, val: txt,
      note: `Tepeden (${PA.fmtDate(M.markets.cycle.cycles.at(-1).top)}) ${d} gün · geçmiş dipler tepeden ${cyc.pastDaysTopToBottom.join(" / ")} gün sonra · düşüş şu an ${PA.pct(cyc.drawdownNow)}` });
  }
  const se = M.markets?.seasonality;
  if (se) {
    const m = new Date().getUTCMonth(), y = new Date().getUTCFullYear(); const mid = y % 4 === 2, post = y % 4 === 3;
    const vals = Object.entries(se.monthly).filter(([yy]) => +yy >= 2013 && +yy < y).map(([, a]) => a[m]).filter(x => x != null);
    const med = PA.median(vals); const pos = vals.filter(x => x > 0).length / (vals.length || 1);
    sig.push({ key: "season", group: "Döngü", name: "Mevsimsellik", who: "Cowen · ara seçim yılı", score: clamp((med || 0) / 15, -0.6, 0.6),
      val: `${["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"][m]} medyanı ${PA.pct(med)}`,
      note: `Pozitif kapanış oranı %${(pos * 100).toFixed(0)}${mid ? ` · ara seçim yılı Q4 geçmişi: ${Object.entries(se.midtermQ4).filter(([k, v]) => v != null && +k > 2012).map(([k, v]) => k + " " + PA.pct(v, 0)).join(", ")}` : ""}${post ? " · ara seçim sonrası Q1 geçmişi: " + Object.entries(se.q1AfterMidterm).filter(([k, v]) => v != null && +k > 2012).map(([k, v]) => k + " " + PA.pct(v, 0)).join(", ") : ""}` });
  }
  if (M.global) {
    const dom = M.global.market_cap_percentage?.btc; let trend = null;
    if (M.ethbtc && M.ethbtc.length > 40) { const e = M.ethbtc.map(p => p[1]); trend = (e.at(-1) / sma(e.slice(-60)) - 1) * 100; }
    const altS = trend == null ? 0 : clamp(trend / 15, -1, 1);
    sig.push({ key: "dom", group: "Rotasyon", name: "BTC dominansı & ETH/BTC", who: "Cowen · altcoin rotasyonu", score: 0, altScore: altS, val: `Dominans %${dom?.toFixed(1)}`,
      note: trend == null ? "ETH/BTC verisi yok" : `ETH/BTC 60g ortalamaya göre ${PA.pct(trend)} → ${altS > 0.2 ? "altcoinler göreli güçlü" : altS < -0.2 ? "BTC göreli güçlü, altcoin payını sınırla" : "belirgin rotasyon yok"}` });
    Object.assign(M.calc, { dom, mcap: M.global.total_market_cap?.usd, mc: M.global.market_cap_change_percentage_24h_usd });
  }
  if (M.fng?.length) {
    const v = +M.fng[0].value, avg = sma(M.fng.map(x => +x.value));
    sig.push({ key: "fng", group: "Duyarlılık", name: "Korku & Açgözlülük", who: "Karşıt okuma", score: clamp((50 - v) / 40, -1, 1),
      val: `${v} · ${PA.trFng(M.fng[0].value_classification)}`, note: `30 günlük ortalama ${avg.toFixed(0)}` });
  }
  const opt = PA.optionsFor("BTC");
  if (opt) {
    const e = opt.expiries.find(x => x.T > 0.05 && x.pcRatio != null) || opt.expiries[0];
    if (e) sig.push({ key: "opt", group: "Duyarlılık", name: "Opsiyon piyasası", who: "Deribit · eğim ve P/C", score: clamp((e.skew90_110 - 8) / 20, -0.5, 0.5),
      val: `IV %${PA.num(e.atmIV, 0)} · P/C ${PA.num(e.pcRatio, 2)}`, note: `${e.exp}: put eğimi ${PA.num(e.skew90_110, 1)} puan (yüksek eğim = korku, karşıt okumada pozitif) · max pain ${PA.usd(e.maxPain)}` });
  }
  return sig;
};
PA.trFng = c => ({ "Extreme Fear": "Aşırı korku", "Fear": "Korku", "Neutral": "Nötr", "Greed": "Açgözlülük", "Extreme Greed": "Aşırı açgözlülük" }[c] || c);

/* Analistin geçerli görüşü: senin işaretlemen varsa o, yoksa Claude'un kaynaklı taramasında tespit edilen görüş */
PA.analystView = a => { const sc = (M.intel?.analysts || []).find(x => x.id === a.id || x.name === a.name || (x.handle && a.handle && x.handle.toLowerCase() === a.handle.toLowerCase()));
  /* v422: kendi işaretlemen Claude'un daha yeni taramasını sonsuza kadar ezmesin: hangisi daha yeniyse o sayılır (eşitse senin) */
  const d = x => { const t = Date.parse(String(x || "").slice(0, 10)); return isNaN(t) ? 0 : t; };
  if (a.stance != null && !(sc?.stance != null && d(sc.date) > d(a.updated))) return { stance: a.stance, src: "sen", date: a.updated };
  return sc?.stance != null ? { stance: sc.stance, src: "Claude", date: sc.date } : a.stance != null ? { stance: a.stance, src: "sen", date: a.updated } : { stance: null, src: null, date: sc?.date }; };
PA.consensus = () => {
  const groups = { makro: [0, 0], dongu: [0, 0], mikro: [0, 0] }; let tw = 0, ts = 0, n = 0, mine = 0, ai = 0, last = "";
  S.analysts.forEach(a => { const v = PA.analystView(a); if (v.stance == null) return; const w = +a.weight || 0; const g = groups[a.type] || groups.mikro;
    g[0] += v.stance * w; g[1] += w; ts += v.stance * w; tw += w; n++; if (v.src === "sen") mine++; else ai++; const dt = String(v.date || "").slice(0, 10); if (dt > last) last = dt; });
  const f = g => g[1] ? g[0] / g[1] / 2 : null;
  return { all: tw ? ts / tw / 2 : null, makro: f(groups.makro), dongu: f(groups.dongu), mikro: f(groups.mikro), n, mine, ai, last, total: S.analysts.length };
};
PA.intelScore = () => { const v = M.intel?.stance?.score; return v == null ? null : clamp(v, -1, 1); };

/* ================= ÖNERİ ================= */
PA.recommend = () => {
  const sigs = PA.computeSignals();
  /* 2015–2026 geriye dönük test (v233): mevsimsellik ve Korku & Açgözlülük sonraki 1–12 ay getirisiyle ilişkisiz/ters → skora katılmaz (bilgi olarak gösterilir) */
  const ms = sigs.filter(s => !PA.NOSCORE.has(s.key)).map(s => s.score);
  const market = ms.length ? sma(ms) : 0;
  const c = PA.consensus(); const ai = PA.intelScore();
  /* v422: oranlar tazeliğe göre — eski analist görüşü ve eski Claude görüşü ağırlığını kaybeder, kalan pay canlı sinyallere geçer (skor sürekli güncel) */
  const ageD = x => { const t = Date.parse(String(x || "").slice(0, 10)); return isNaN(t) ? 99 : (Date.now() - t) / 864e5; };
  const fA = c.n ? Math.max(0.25, Math.min(1, 1 - (ageD(c.last) - 4) / 14)) : 0;
  const iu = M.intel?.updated ? (Date.now() - new Date(M.intel.updated)) / 36e5 : 999; const fI = ai == null ? 0 : iu <= 30 ? 1 : Math.max(0.3, 1 - (iu - 30) / 72);
  const wA = S.settings.mix / 100 * fA, wI = S.settings.intelW / 100 * fI, wM = Math.max(0, 1 - wA - wI);
  const eff = { market: Math.round(wM * 100), mix: Math.round(wA * 100), intel: Math.round(wI * 100), fA, fI, intelAgeH: iu };
  const parts = [[market, wM], [c.all, wA], [ai, wI]].filter(p => p[0] != null && p[1] > 0);
  const tw = parts.reduce((s, p) => s + p[1], 0) || 1;
  const composite = parts.reduce((s, p) => s + p[0] * p[1], 0) / tw;
  const altSig = sigs.find(s => s.key === "dom")?.altScore ?? 0;
  const h = PA.holdings();
  const base = { ...PA.RISK[S.settings.risk].base };
  if (!h.byCat.hisse && !S.assets.some(a => a.kind === "us" || a.kind === "bist")) { base.btc += base.hisse * 0.6; base.stable += base.hisse * 0.4; base.hisse = 0; }
  if (!h.byCat.diger) { base.btc += base.diger; base.diger = 0; }
  const t = { ...base };
  t.stable = clamp(base.stable - composite * 12, 3, 60);
  const freed = base.stable - t.stable; t.btc += freed * 0.5; t.eth += freed * 0.25; t.alt += freed * 0.25;
  const altTilt = clamp(altSig * 0.6 + (c.mikro ?? 0) * 0.4, -1, 1);
  const altMove = clamp(altTilt * t.alt * 0.4, -t.alt * 0.6, 10); t.alt += altMove; t.btc -= altMove * 0.7; t.eth -= altMove * 0.3;
  Object.keys(t).forEach(k => t[k] = Math.max(0, t[k]));
  const optShare = h.total ? Math.max(0, (h.byCat.opsiyon || 0) / h.total * 100) : 0;   // opsiyonlar dengelemeye dahil edilmez
  const sum = Object.values(t).reduce((a, b) => a + b, 0); Object.keys(t).forEach(k => t[k] = t[k] / sum * (100 - optShare));
  t.opsiyon = optShare;
  /* Görüş özeti için canlı karışım: kategori = analist (tazeliğe göre) + ilgili canlı sinyaller */
  const sv = ks => { const a = sigs.filter(x => ks.includes(x.key) && x.score != null).map(x => x.score); return a.length ? sma(a) : null; };
  const mixv = (an, live, wl) => an == null ? live : live == null ? an : an * (1 - wl) + live * wl;
  const wl = 1 - fA * 0.5;
  const live = { dongu: mixv(c.dongu, sv(["cycle", "mvrv", "realized", "w200", "puell"]), wl), mikro: mixv(c.mikro, sv(["bmsb", "opt", "dom"]), wl), makro: mixv(c.makro, ai, 1 - fA * 0.5) };
  return { sigs, market, c, ai, composite, t, altTilt, h, eff, live };
};

/* ================= PERP DEX DEĞERLEME ================= */
PA.peerMultiples = (excludeHL = true) => {
  const rows = (M.markets?.perps || []).filter(p => p.fdv && (!excludeHL || p.name !== "Hyperliquid"));
  return { fdvOi: PA.median(rows.map(r => r.fdvOi)), fdvVol: PA.median(rows.map(r => r.fdvVol)), fdvFees: PA.median(rows.map(r => r.fdvFees)), n: rows.length,
    q25Oi: PA.quantile(rows.map(r => r.fdvOi), .25), q75Oi: PA.quantile(rows.map(r => r.fdvOi), .75),
    q25Vol: PA.quantile(rows.map(r => r.fdvVol), .25), q75Vol: PA.quantile(rows.map(r => r.fdvVol), .75) };
};
PA.impliedFdv = (name, excludeHL = true) => {
  const t = M.risex?.totals;
  const p = (M.markets?.perps || []).find(x => x.name === name) || (name === "RISEx" && t ? { name, oi: t.oi, vol24h: t.vol24h, feesAnn: t.feesAnnEst } : null); if (!p) return null;
  const m = PA.peerMultiples(excludeHL);
  const byOi = p.oi && m.fdvOi ? p.oi * m.fdvOi : null, byVol = p.vol24h && m.fdvVol ? p.vol24h * m.fdvVol : null;
  const lo = [p.oi && m.q25Oi ? p.oi * m.q25Oi : null, p.vol24h && m.q25Vol ? p.vol24h * m.q25Vol : null].filter(Boolean);
  const hi = [p.oi && m.q75Oi ? p.oi * m.q75Oi : null, p.vol24h && m.q75Vol ? p.vol24h * m.q75Vol : null].filter(Boolean);
  return { byOi, byVol, mid: PA.median([byOi, byVol]), lo: lo.length ? PA.median(lo) : null, hi: hi.length ? PA.median(hi) : null, row: p, m };
};
/* ================= METRIC (metric.xyz) cüzdan sıralaması =================
   Günlük betik, sıralama sitesinin cüzdan dosya haritasını markets.json'a yazar;
   tarayıcı her EVM cüzdanı için ilgili küçük dosyayı doğrudan indirir (CORS açık). */
PA.metricCache = {};
let lbFresh = null, lbAt = 0;
async function lbFiles(force) { const lb = M.markets?.metric?.leaderboard; if (!lb) return null;
  if (lbFresh && (!force || Date.now() - lbAt < 6 * 3600e3)) return { ...lb, files: lbFresh };
  const stale = !lb.generatedAt || Date.now() / 1000 - lb.generatedAt > 12 * 3600;   /* günlük dosyadaki harita 12 saatten eskiyse sıralama da eskidir: güncelini al */
  if (!force && !stale) return lb; if (Date.now() - lbAt < 6 * 3600e3 && !lbFresh && !force) return lb; lbAt = Date.now();
  try { const an = await getJSON(lb.base + "/analytics.json"); const f = an?.walletLookup?.files; if (f) lbFresh = f; } catch { }
  return lbFresh ? { ...lb, files: lbFresh } : lb; }
PA.metricWallet = async (addr, retry) => {
  const lb = await lbFiles(retry); if (!lb?.files) return null; let miss = 0;
  const a = addr.toLowerCase(); const pre = a.slice(2, 4);
  const out = { address: a, scopes: {} };
  await Promise.all(Object.keys(lb.files).map(async sc => {
    const f = lb.files[sc]?.[pre]; if (!f) return;
    const url = lb.base + "/" + f;
    try {
      const j = PA.metricCache[url] || (PA.metricCache[url] = await getJSON(url).catch(e => { miss++; throw e; }));
      const w = j.wallets?.[a]; if (!w) return;
      const map = arr => arr && Object.fromEntries(lb.fields.map((k, i) => [k, arr[i]]));
      out.scopes[sc] = { all: map(w.trading?.all), d7: map(w.trading?.["7d"]), d1: map(w.trading?.["24h"]), lp: w.lp || null };
    } catch { }
  }));
  if (miss && !retry) return PA.metricWallet(addr, true);   /* dosya adı değişmiş: güncel haritayla bir kez daha */
  return Object.keys(out.scopes).length ? out : { address: a, scopes: {}, none: true };
};
PA.metricWallets = async () => {
  const evm = S.wallets.filter(w => w.type === "evm" || w.type === "hl" || w.type === "lighter").map(w => w.address.toLowerCase());
  const uniq = [...new Set(evm)];
  M.metric = await Promise.all(uniq.map(PA.metricWallet));
  return M.metric;
};
/* Metric için otomatik toplam puan: başlangıçtan bu yana hafta × haftalık puan */
PA.autoTotalPoints = a => { if (a.id === "risex" && M.risex?.points?.distributed) return M.risex.points.distributed;
  if (!a.start || !a.weekly) return null; const w = Math.max(0, (Date.now() - new Date(a.start)) / (7 * 864e5)); return Math.round((a.base || 0) + w * a.weekly); };

/* TGE sonrası getiri dağılımı (emsaller) */
PA.tgeReturns = key => (M.markets?.tgePerformance || []).map(r => r[key]).filter(x => x != null);
})();
