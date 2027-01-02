/* Quantico – Transferler sekmesi
   1) ABD spot BTC ETF giriş/çıkışları (BGeometrics, günlük; data/pro.json → etf)
   2) Canlı balina transferleri: BTC (blockchain.info akışı), ETH ve ERC-20 (USDT, USDC, DAI, USDe, WETH, WBTC, cbBTC; Blockscout RPC).
      Gönderen/alıcı borsa, DEX, köprü etiketiyle sınıflanır: borsaya giriş, borsadan çıkış, borsalar arası, cüzdanlar arası, DEX, basım/yakım.
   3) Cüzdan sorgulama: EVM (Ethereum, Base, Arbitrum + Hyperliquid/Lighter), Bitcoin, Solana adresleri. */
"use strict";
(() => {
const { $, esc, M } = PA;
const T = PA.tr = PA.tr || { ev: [], st: {}, min: 1e6, f: "all", chain: "all", lab: {} };
const KEY = "pa-transfers";
try { const s = JSON.parse(localStorage.getItem(KEY) || "{}"); if (s.ev) T.ev = s.ev.filter(e => Date.now() - e.t < 24 * 3600e3); if (s.lab) T.lab = s.lab; if (s.min) T.min = s.min; } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ev: T.ev.slice(0, 400), lab: T.lab, min: T.min })); } catch { } };

/* ---------- Etiketler (herkese açık, sık kullanılan adresler; eksik olabilir) ---------- */
const L = (o, kind) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), [v, kind]]));
const LABEL = {
  ...L({ "0x28C6c06298d514Db089934071355E5743bf21d60": "Binance 14", "0x21a31Ee1afC51d94C2eFcCAa2092aD1028285549": "Binance 15", "0xDFd5293D8e347dFe59E90eFd55b2956a1343963d": "Binance 16",
    "0xBE0eB53F46cd790Cd13851d5EFf43D12404d33E8": "Binance 7", "0xF977814e90dA44bFA03b6295A0616a897441aceC": "Binance 8", "0x5a52E96BAcdaBb82fd05763E25335261B270Efcb": "Binance",
    "0x9696f59E4d72E237BE84fFD425DCaD154Bf96976": "Binance 18", "0x4976A4A02f38326660D17bf34b431dC6e2eb2327": "Binance",
    "0x71660c4005BA85c37ccec55d0C4493E66Fe775d3": "Coinbase 1", "0x503828976D22510aad0201ac7EC88293211D23Da": "Coinbase 2", "0xddfAbCdc4D8FfC6d5beaf154f18B778f892A0740": "Coinbase 3",
    "0xA9D1e08C7793af67e9d92fe308d5697FB81d3E43": "Coinbase 10", "0x3cD751E6b0078Be393132286c442345e5DC49699": "Coinbase 4", "0xb5d85CBf7cB3EE0D56b3bB207D5Fc4B82f43F511": "Coinbase 5",
    "0x2910543Af39abA0Cd09dBb2D50200b3E800A63D2": "Kraken", "0xDA9dfA130Df4dE4673b89022EE50ff26f6EA73Cf": "Kraken 13", "0x0A869d79a7052C7f1b55a8EbAbbEa3420F0D1E13": "Kraken",
    "0x6cC5F688a315f3dC28A7781717a9A798a59fDA7b": "OKX", "0x98EC059Dc3aDFBdd63429454aEB0c990FBA4A128": "OKX", "0x5041ed759Dd4aFc3a72b8192C143F72f4724081A": "OKX",
    "0xf89d7b9c864f589bbF53a82105107622B35EaA40": "Bybit", "0x1Db92e2EeBC8E0c075a02BeA49a2935BcD2dFCF4": "Bybit",
    "0x77134cbC06cB00b66F4c7e623D5fdBF6777635EC": "Bitfinex", "0x742d35Cc6634C0532925a3b844Bc454e4438f44e": "Bitfinex",
    "0xd24400ae8BfEBb18cA49Be86258a3C749cf46853": "Gemini", "0x40B38765696e3d5d8d9d834D8AaD4bB6e418E489": "Robinhood",
    "0x6262998Ced04146fA42253a5C0AF90CA02dfd2A3": "Crypto.com", "0x46340b20830761efd32832A74d7169B29FEB9758": "Crypto.com",
    "0xD6216fC19DB775Df9774a6E33526131dA7D19a2c": "KuCoin", "0xab5C66752a9e8167967685F1450532fB96d5d24f": "HTX", "0x0D0707963952f2fBA59dD06f2b425ace40b492Fe": "Gate",
    "0x75e89d5979E4f6Fba9F97c104c2F0AFB3F1dcB88": "MEXC", "0x1AB4973a48dc892Cd9971ECE8e01DcC7688f8F23": "Bitget" }, "cex"),
  ...L({ "0x3fC91A3afd70395Cd496C647d5a6CC9D4B2b7FAD": "Uniswap Universal Router", "0x66a9893cC07D91D95644AEDD05D03f95e1dBA8Af": "Uniswap Universal Router v4", "0x000000000004444c5dc75cB358380D2e3dE08A90": "Uniswap v4",
    "0xE592427A0AEce92De3Edee1F18E0157C05861564": "Uniswap v3 Router", "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45": "Uniswap Router 2", "0x111111125421cA6dc452d289314280a0f8842A65": "1inch",
    "0x9008D19f58AAbD9eD0D60971565AA8510560ab41": "CoW Protocol", "0xDef1C0ded9bec7F1a1670819833240f027b25EfF": "0x Protocol", "0xBA12222222228d8Ba445958a75a0704d566BF2C8": "Balancer",
    "0xbEbc44782C7dB0a1A60Cb6fe97d0b483032FF1C7": "Curve 3pool", "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5": "KyberSwap", "0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2": "Aave v3" }, "dex"),
  ...L({ "0x8315177aB297bA92A06054cE80a67Ed4DBd7ed3a": "Arbitrum köprüsü", "0x49048044D57e1C92A77f79988d21Fa8fAF74E97e": "Base köprüsü", "0x99C9fc46f92E8a1c0deC1b1747d010903E884bE1": "Optimism köprüsü",
    "0x40ec5B33f54e0E8A33A975908C5BA1c14e5BbbDf": "Polygon köprüsü", "0x5c7BCd6E7De5423a257D81B442095A1a6ced35C5": "Across" }, "bridge"),
  ...L({ "34xp4vRoCGJym3xR7yCVPFHoCNxv4Twseo": "Binance soğuk", "bc1qm34lsc65zpw79lxes69zkqmk6ee3ewf0j77s3h": "Binance", "3M219KR5vEneNb47ewrPfWyb5jQ2DjxRP6": "Binance",
    "bc1qgdjqv0av3q56jvd82tkdjpy7gdp9ut8tlqmgrpmv24sq90ecnvqqjwvw97": "Bitfinex soğuk", "bc1ql49ydapnjafl5t2cp9zqpjwe6pdgmxy98859v2": "Robinhood" }, "cex"),
};
const lab = a => { if (!a) return null; const k = a.toLowerCase(); return LABEL[k] || T.lab[k] || null; };
async function lookup(a) { // Blockscout herkese açık etiketleri (bilinmeyen EVM adresleri için, önbellekli)
  const k = a.toLowerCase(); if (LABEL[k] || k in T.lab || !/^0x/.test(k)) return;
  T.lab[k] = null;
  try { const d = await Promise.race([PA.getJSON(`https://eth.blockscout.com/api/v2/addresses/${a}`), new Promise(r => setTimeout(() => r(null), 6000))]); if (!d) { delete T.lab[k]; return; }
    const tags = [...(d.metadata?.tags || []).map(t => t.name), ...(d.public_tags || []).map(t => t.display_name || t.label)].filter(Boolean);
    const nm = tags[0] || d.name || d.ens_domain_name; if (!nm) return;
    const kind = /binance|coinbase|kraken|okx|bybit|bitfinex|gemini|kucoin|htx|huobi|gate|mexc|bitget|crypto\.com|robinhood|upbit|bithumb|exchange|deposit/i.test(tags.join(" ") + " " + nm) ? "cex"
      : /uniswap|curve|balancer|1inch|cow|router|swap|aave|pool|vault|lido|morpho|pendle/i.test(nm) ? "dex" : /bridge|köprü|portal/i.test(nm) ? "bridge" : "tag";
    T.lab[k] = [nm, kind]; save();
  } catch { delete T.lab[k]; }
}
function classify(from, to, mint, burn) {
  if (mint) return ["mint", "Basım"]; if (burn) return ["burn", "Yakım"];
  const a = lab(from)?.[1], b = lab(to)?.[1];
  if (a === "cex" && b === "cex") return ["cex2cex", "Borsalar arası"];
  if (b === "cex") return ["in", "Borsaya giriş"]; if (a === "cex") return ["out", "Borsadan çıkış"];
  if (a === "dex" || b === "dex") return ["dex", "DEX / DeFi"]; if (a === "bridge" || b === "bridge") return ["bridge", "Köprü"];
  return ["w2w", "Cüzdanlar arası"];
}
const KIND = { stake: ["Stake", "#0ea5e9"], unstake: ["Stake çözme", "#f97316"], in: ["Borsaya giriş", "#ef4444"], out: ["Borsadan çıkış", "#16a34a"], cex2cex: ["Borsalar arası", "#f59e0b"], w2w: ["Cüzdanlar arası", "#64748b"],
  dex: ["DEX / DeFi", "#8b5cf6"], bridge: ["Köprü", "#0ea5e9"], mint: ["Basım", "#22c55e"], burn: ["Yakım", "#dc2626"], batch: ["Toplu ödeme (borsa çekimi?)", "#16a34a"], cons: ["Birleştirme", "#64748b"] };

function addEv(e) {
  if (!(e.usd >= T.min) && !(e.usd >= 250e3 && (e.k === "mint" || e.k === "burn"))) return;
  if (T.ev.some(x => x.id === e.id)) return;
  const tx = e.id.split(":")[0]; const twin = T.ev.find(x => x.id.split(":")[0] === tx && x.sym === e.sym && Math.abs(x.amt - e.amt) / e.amt < 0.02);
  if (twin) { const rank = k => ({ in: 5, out: 5, cex2cex: 5, mint: 4, burn: 4, bridge: 3, dex: 2 })[k] || 0; if (rank(e.k) > rank(twin.k)) Object.assign(twin, e); T.dirty = true; return; }
  T.ev.unshift(e); if (T.ev.length > 600) T.ev.length = 600; T.dirty = true; save();
  if (e.usd >= 50e6) PA.notify?.("whale:" + e.id, `🐋 ${e.sym} ${KIND[e.k]?.[0] || ""}`, `${PA.big(e.usd)} · ${e.fromL || short(e.from)} → ${e.toL || short(e.to)}`, 24);
  for (const a of [e.from, e.to]) if (a && /^0x/.test(a) && !lab(a)) lookup(a).then(() => { const f = lab(e.from), t = lab(e.to); if (f || t) { e.fromL = f?.[0]; e.toL = t?.[0]; const [k] = classify(e.from, e.to, e.k === "mint", e.k === "burn"); e.k = k; T.dirty = true; } });
}
const tget = (u, ms = 12000) => Promise.race([PA.getJSON(u), new Promise(r => setTimeout(() => r(null), ms))]).catch(() => null);
const short = a => a ? a.slice(0, 6) + "…" + a.slice(-4) : "?";

/* ---------- Ethereum: Blockscout RPC ile yeni bloklar ---------- */
const RPC = "https://eth.blockscout.com/api/eth-rpc";
const TOK = { "0xdac17f958d2ee523a2206206994597c13d831ec7": ["USDT", 6, "usd"], "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": ["USDC", 6, "usd"], "0x6b175474e89094c44da98b954eedeac495271d0f": ["DAI", 18, "usd"],
  "0x4c9edd5852cd905f086c759e8383e09bff1e68b3": ["USDe", 18, "usd"], "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2": ["WETH", 18, "ETH"], "0x2260fac5e5542a773aa44fbcfedf7c193bc2c599": ["WBTC", 8, "BTC"],
  "0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf": ["cbBTC", 8, "BTC"] };
const TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", ZERO = "0x0000000000000000000000000000000000000000";
const rpc0 = async (method, params) => { const r = await fetch(RPC, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }); const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result; };
const pxOf = u => u === "usd" ? 1 : PA.spotOf(u) || (u === "BTC" ? 60000 : u === "ETH" ? 2000 : 0);
const RPCS = ["https://ethereum-rpc.publicnode.com", RPC, "https://eth.llamarpc.com"]; // blockscout sık 429 veriyor: yedekte
async function rpcAny(method, params) { let err; for (let k = 0; k < RPCS.length; k++) { const u = RPCS[((T.rpcI || 0) + k) % RPCS.length];
  try { const r = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }); const j = await r.json(); if (j.error) throw new Error(j.error.message); T.rpcI = RPCS.indexOf(u); return j.result; }
  catch (e) { err = e; } } throw err; }
async function ethRange(a, b) {
  const ep = pxOf("ETH"); const ts = Date.now();
  for (let n = a; n <= b; n++) { const blk = await rpcAny("eth_getBlockByNumber", ["0x" + n.toString(16), true]).catch(() => null); if (!blk) continue; const bt = parseInt(blk.timestamp, 16) * 1000;
    for (const tx of blk.transactions || []) { const v = parseInt(tx.value, 16) / 1e18; if (v * ep >= T.min) { const [k] = classify(tx.from, tx.to);
      addEv({ id: tx.hash, chain: "ETH", sym: "ETH", amt: v, usd: v * ep, from: tx.from, to: tx.to, fromL: lab(tx.from)?.[0], toL: lab(tx.to)?.[0], k, t: bt, url: `https://etherscan.io/tx/${tx.hash}` }); } } }
  const fb = "0x" + a.toString(16), tb = "0x" + b.toString(16);
  for (const [addr, [sym, dec, u]] of Object.entries(TOK)) {
    const logs = await rpcAny("eth_getLogs", [{ fromBlock: fb, toBlock: tb, address: addr, topics: [TOPIC] }]).catch(() => []);
    for (const lg of logs || []) { if (lg.topics.length < 3) continue; const from = "0x" + lg.topics[1].slice(26), to = "0x" + lg.topics[2].slice(26);
      const amt = Number(BigInt(lg.data === "0x" ? 0 : lg.data)) / 10 ** dec; const usd = amt * pxOf(u); const mint = from === ZERO, burn = to === ZERO;
      if (usd < Math.min(T.min, 250e3)) continue; const [k] = classify(from, to, mint, burn);
      addEv({ id: lg.transactionHash + ":" + parseInt(lg.logIndex, 16), chain: "ETH", sym, amt, usd, from, to, fromL: mint ? sym + " ihraççısı" : lab(from)?.[0], toL: burn ? "yakım" : lab(to)?.[0], k, t: lg.blockTimestamp ? parseInt(lg.blockTimestamp, 16) * 1000 : ts, url: `https://etherscan.io/tx/${lg.transactionHash}` }); }
  }
}
async function ethLoop() {
  if (T.ethBusy || $("#t-transfer")?.hidden) return; T.ethBusy = true;
  try { const head = parseInt(await rpcAny("eth_blockNumber", []), 16); T.st.Ethereum = "bağlı";
    let from = T.ethLast ? T.ethLast + 1 : head - 25; if (head - from > 30) from = head - 30;
    if (from <= head) { await ethRange(from, head); T.ethLast = head; }
  } catch (e) { T.st.Ethereum = "hata, yeniden denenecek"; }
  T.ethBusy = false; draw();
}

/* ---------- Bitcoin: mempool.space canlı mempool akışı (bir sonraki blok adayları; ilk mesajda ~3000 işlem) ---------- */
async function btcTx(txid) {
  if (T.ev.some(e => e.id === txid) || T.seenBtc?.has(txid)) return; (T.seenBtc = T.seenBtc || new Set()).add(txid);
  try { const x = await PA.getJSON(`https://mempool.space/api/tx/${txid}`); const px = pxOf("BTC");
    const ins = x.vin.map(i => i.prevout).filter(Boolean); const inAddr = [...new Set(ins.map(i => i.scriptpubkey_address).filter(Boolean))];
    const sent = x.vout.filter(o => o.value > 0 && !inAddr.includes(o.scriptpubkey_address)); const amt = sent.reduce((s, o) => s + o.value, 0) / 1e8; const usd = amt * px; if (usd < T.min) return;
    const big = sent.slice().sort((a, b) => b.value - a.value)[0]; const from = inAddr[0], to = big?.scriptpubkey_address;
    let [k] = classify(from, to); if (k === "w2w" && sent.length >= 20) k = "batch"; else if (k === "w2w" && ins.length >= 20 && sent.length <= 2) k = "cons";
    addEv({ id: txid, chain: "BTC", sym: "BTC", amt, usd, from, to, fromL: lab(from)?.[0] || (inAddr.length > 1 ? `${inAddr.length} adres` : null), toL: lab(to)?.[0] || (sent.length > 1 ? `${sent.length} çıktı` : null), k, t: (x.status?.block_time || Date.now() / 1000) * 1000, url: `https://mempool.space/tx/${txid}` });
  } catch { T.seenBtc.delete(txid); }
}
function btcStart() {
  if (T.btc && T.btc.readyState <= 1) return;
  try { const ws = T.btc = new WebSocket("wss://mempool.space/api/v1/ws"); T.st.Bitcoin = "bağlanıyor";
    ws.onopen = () => { T.st.Bitcoin = "bağlı"; ws.send(JSON.stringify({ action: "want", data: ["blocks"] })); ws.send(JSON.stringify({ "track-mempool-block": 0 })); draw(); };
    ws.onerror = () => { T.st.Bitcoin = "erişilemedi"; draw(); };
    ws.onclose = () => { if (T.btc === ws) { T.btc = null; setTimeout(() => { if (!$("#t-transfer")?.hidden) btcStart(); }, 10000); } };
    ws.onmessage = m => { try { const d = JSON.parse(m.data); const p = d["projected-block-transactions"]; if (!p) return;
      const list = p.blockTransactions || p.delta?.added || []; const px = pxOf("BTC");
      // [txid, ücret, vboyut, toplam çıktı (sat), ...] → toplam çıktı eşik üstündeyse ayrıntı çek (para üstü düşülerek kesin tutar hesaplanır)
      list.filter(t => t[3] / 1e8 * px >= T.min).sort((a, b) => b[3] - a[3]).slice(0, 25).forEach((t, i) => setTimeout(() => btcTx(t[0]), i * 350));
    } catch { } };
  } catch { T.st.Bitcoin = "erişilemedi"; }
}

/* ---------- Solana: bilinen borsa cüzdanlarının işlemleri (publicnode RPC) ----------
   Her borsa cüzdanının yeni imzaları 20 sn'de bir alınır; her işlemde o cüzdanın SOL / USDC / USDT değişimi ve
   karşı taraf (ters yönde en çok değişen hesap) hesaplanır. Bakiyeler doğrulandı: Binance ~9,3 Mn SOL, Crypto.com, Bybit, Coinbase… */
const SOLX = { "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM": "Binance", "H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS": "Coinbase", "2AQdpHJ2JpcEgPiATUXjQxA8QmafFegfQwSLWSprPicm": "Coinbase 2",
  "GJRs4FwHtemZ5ZE9x3FNvJ8TMwitKTh21yxdRPqn7npE": "Coinbase hot", "AC5RDfQFmDS1deWZos921JfqscXdByf8BKHs5ACWjtW2": "Bybit", "6FEVkH17P9y8Q9aCkDdPcMDjvj7SVxrTETaYEm8f51Jy": "Crypto.com",
  "u6PJ8DtQuPFnfmwHbGFULQ4u4EgjDiyYKjVEsynXq2w": "Gate", "A77HErqtfN1hLLpvZ9pCtu66FEtM8BveoaKbbMoZ4RiR": "Bitget", "ASTyfSima4LLAdDgoFGkgqoKowG1LZFDr9fAQrg7iaJZ": "MEXC",
  "BmFdpraQhkiDQE6SnfG5omcA1VwzqfXrwtNYBwWTymy6": "KuCoin" };
for (const [a, n] of Object.entries(SOLX)) LABEL[a.toLowerCase()] = [n, "cex"];
const SPL = { "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v": "USDC", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB": "USDT" };
const SRPC = ["https://solana-rpc.publicnode.com", "https://api.mainnet-beta.solana.com"];
async function srpc(method, params) { let err; for (const u of SRPC) { try { const j = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then(r => r.json()); if (j.error) throw new Error(j.error.message); return j.result; } catch (e) { err = e; } } throw err; }
T.solSeen = T.solSeen || {};
async function solTx(sig, wallet) {
  const tx = await srpc("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }]); if (!tx || tx.meta?.err) return;
  const keys = tx.transaction.message.accountKeys.map(k => k.pubkey || k); const pre = tx.meta.preBalances, post = tx.meta.postBalances; const t = (tx.blockTime || Date.now() / 1000) * 1000;
  const me = keys.indexOf(wallet); const deltas = keys.map((k, i) => [k, (post[i] - pre[i]) / 1e9]);
  const emit = (sym, amt, cpt, px) => { const usd = Math.abs(amt) * px; if (usd < T.min) return; const out = amt < 0; const other = cpt || null;
    const from = out ? wallet : other, to = out ? other : wallet; let [k] = classify(from, to);
    addEv({ id: sig + ":" + sym + ":" + wallet.slice(0, 6), chain: "SOL", sym, amt: Math.abs(amt), usd, from, to, fromL: lab(from)?.[0], toL: lab(to)?.[0], k, t, url: `https://solscan.io/tx/${sig}` }); };
  if (me >= 0) { const d = deltas[me][1]; if (Math.abs(d) * pxOf("SOL") >= T.min) { const cp = deltas.filter(([k, v]) => k !== wallet && Math.sign(v) === -Math.sign(d)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]; emit("SOL", d, cp?.[0], pxOf("SOL")); } }
  const tb = (arr, owner, mint) => (arr || []).filter(b => b.owner === owner && b.mint === mint).reduce((s, b) => s + (+b.uiTokenAmount.uiAmount || 0), 0);
  for (const [mint, sym] of Object.entries(SPL)) { const d = tb(tx.meta.postTokenBalances, wallet, mint) - tb(tx.meta.preTokenBalances, wallet, mint); if (Math.abs(d) < T.min) continue;
    const owners = [...new Set([...(tx.meta.postTokenBalances || []), ...(tx.meta.preTokenBalances || [])].filter(b => b.mint === mint && b.owner !== wallet).map(b => b.owner))];
    const cp = owners.map(o => [o, tb(tx.meta.postTokenBalances, o, mint) - tb(tx.meta.preTokenBalances, o, mint)]).filter(([, v]) => Math.sign(v) === -Math.sign(d)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    emit(sym, d, cp?.[0], 1); }
}
async function solLoop() {
  if (T.solBusy || $("#t-transfer")?.hidden) return; T.solBusy = true; let ok = 0;
  for (const w of Object.keys(SOLX)) {
    try { const sigs = await srpc("getSignaturesForAddress", [w, { limit: T.solSeen[w] ? 25 : 8 }]); ok++;
      const fresh = []; for (const x of sigs || []) { if (x.signature === T.solSeen[w]) break; if (!x.err) fresh.push(x.signature); }
      if (sigs?.length) T.solSeen[w] = sigs[0].signature;
      for (const sg of fresh.slice(0, 12)) { await solTx(sg, w).catch(() => { }); }
    } catch { }
  }
  T.st.Solana = ok ? "bağlı" : "erişilemedi"; T.solBusy = false; draw();
}

/* ---------- Hyperliquid: L1 işlem akışı (rpc.hyperliquid.xyz explorerTxs) ----------
   HYPE gönderimleri (spotSend / sendAsset), stake yatırma/çekme ve delegasyon, USDC gönderimi ve Arbitrum'a çekim. */
const HLX = { "0x2222222222222222222222222222222222222222": ["HyperEVM köprüsü", "bridge"], "0x2df1c51e09aecf9cacb7bc98cb1742757f163df7": ["Arbitrum köprüsü", "bridge"] };
for (const [a, v] of Object.entries(HLX)) LABEL[a] = v;
function hypeStart() {
  if (T.hl && T.hl.readyState <= 1) return;
  try { const ws = T.hl = new WebSocket("wss://rpc.hyperliquid.xyz/ws"); T.st.Hyperliquid = "bağlanıyor";
    ws.onopen = () => { T.st.Hyperliquid = "bağlı"; ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "explorerTxs" } })); draw(); };
    ws.onerror = () => { T.st.Hyperliquid = "erişilemedi"; draw(); };
    ws.onclose = () => { if (T.hl === ws) { T.hl = null; setTimeout(() => { if (!$("#t-transfer")?.hidden) hypeStart(); }, 10000); } };
    ws.onmessage = m => { try { const d = JSON.parse(m.data); const list = Array.isArray(d) ? d : Array.isArray(d.data) ? d.data : []; const hp = pxOf("HYPE");
      for (const x of list) { if (x.error) continue; const a = x.action || {}; const ty = a.type; const user = x.user; const t = x.time || Date.now();
        let sym = null, amt = 0, from = user, to = null, k = null, note = null;
        if ((ty === "spotSend" || ty === "sendAsset") && /^HYPE[:]/.test(a.token || "")) { sym = "HYPE"; amt = +a.amount; to = a.destination; }
        else if ((ty === "spotSend" || ty === "sendAsset") && /^(USDC|USDT0|USDH)[:]/.test(a.token || "")) { sym = a.token.split(":")[0]; amt = +a.amount; to = a.destination; }
        else if (ty === "usdSend") { sym = "USDC"; amt = +a.amount; to = a.destination; }
        else if (ty === "withdraw3") { sym = "USDC"; amt = +a.amount; to = "0x2df1c51e09aecf9cacb7bc98cb1742757f163df7"; note = "Arbitrum'a çekim"; }
        else if (ty === "cDeposit" || ty === "cWithdraw") { sym = "HYPE"; amt = +a.wei / 1e8; k = ty === "cDeposit" ? "stake" : "unstake"; }
        else if (ty === "tokenDelegate") { sym = "HYPE"; amt = +a.wei / 1e8; k = a.isUndelegate ? "unstake" : "stake"; to = a.validator; note = a.isUndelegate ? "delegasyondan çekildi" : "validatöre delege edildi"; }
        if (!sym || !(amt > 0)) continue; const usd = amt * (sym === "HYPE" ? hp : 1); if (usd < T.min) continue;
        if (!k) [k] = classify(from, to);
        addEv({ id: x.hash || (user + t + ty), chain: "HYPE", sym, amt, usd, from, to, fromL: lab(from)?.[0], toL: note || lab(to)?.[0], k, t, url: `https://hypurrscan.io/tx/${x.hash}` }); }
    } catch { } };
  } catch { T.st.Hyperliquid = "erişilemedi"; }
}

/* ---------- ETF ---------- */
function etf() {
  const E = M.pro?.etf; if (!E?.flows?.length) return '<p class="sub">ETF verisi günlük güncellemeyle gelir.</p>';
  const px = new Map((M.pro?.realized?.btc?.series || []).map(r => [r[0], r[1]])); const sp = PA.spotOf("BTC") || 0;
  const usd = (d, b) => b * (px.get(d) || sp); const F = E.flows; const last = F[F.length - 1];
  const sum = n => F.slice(-n).reduce((s, r) => s + r[1], 0), sumU = n => F.slice(-n).reduce((s, r) => s + usd(r[0], r[1]), 0);
  let streak = 0; const sg = Math.sign(last[1]); for (let i = F.length - 1; i >= 0 && Math.sign(F[i][1]) === sg; i--) streak++;
  const tot = E.total?.[E.total.length - 1];
  return `<div class="grid g4">
    <div class="stat"><div class="k">Son gün (${PA.fmtDate(last[0])})</div><div class="v sm ${PA.cls(last[1])}">${last[1] > 0 ? "+" : ""}${PA.num(last[1], 0)} BTC</div><div class="d">${PA.big(usd(last[0], last[1]))} · ${streak} gündür ${sg > 0 ? "giriş" : "çıkış"}</div></div>
    <div class="stat"><div class="k">Son 5 işlem günü</div><div class="v sm ${PA.cls(sum(5))}">${PA.num(sum(5), 0)} BTC</div><div class="d">${PA.big(sumU(5))}</div></div>
    <div class="stat"><div class="k">Son 20 işlem günü</div><div class="v sm ${PA.cls(sum(20))}">${PA.num(sum(20), 0)} BTC</div><div class="d">${PA.big(sumU(20))}</div></div>
    <div class="stat"><div class="k">ETF'lerin tuttuğu BTC</div><div class="v sm">${tot ? PA.num(tot[1], 0) : "—"}</div><div class="d">${tot ? PA.big(tot[1] * sp) + " · arzın %" + PA.num(tot[1] / 19.95e6 * 100, 1) : ""}</div></div></div>
    <div id="etfChart" class="mt"></div>
    <p class="sub">ABD spot Bitcoin ETF'lerinin (IBIT, FBTC, GBTC, ARKB, BITB…) günlük net giriş/çıkışı, BTC cinsinden; dolar karşılığı o günün kapanışıyla. Kaynak: BGeometrics (ücretsiz). Kurumsal talebin en net göstergesi: art arda girişler boğa piyasalarını, art arda çıkışlar düzeltmeleri besledi. ETH ve SOL ETF'leri için ücretsiz, anahtarsız ve erişilebilir bir kaynak bulunamadı (Farside Cloudflare ile engelli).</p>`;
}
function etfChart() {
  const el = $("#etfChart"); const F = M.pro?.etf?.flows; if (!el || !F) return; const d = F.slice(-60); const W = el.clientWidth || 600, H = 170, P = { l: 46, r: 6, t: 8, b: 18 };
  const mx = Math.max(...d.map(r => Math.abs(r[1]))) || 1; const bw = (W - P.l - P.r) / d.length; const y0 = P.t + (H - P.t - P.b) / 2; const sc = (H - P.t - P.b) / 2 / mx;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Son 60 gün ETF akışı">
    <line x1="${P.l}" x2="${W - P.r}" y1="${y0}" y2="${y0}" stroke="var(--line)"/>
    <text x="${P.l - 4}" y="${P.t + 8}" text-anchor="end" style="fill:var(--muted);font-size:10px">+${PA.num(mx, 0)}</text><text x="${P.l - 4}" y="${H - P.b}" text-anchor="end" style="fill:var(--muted);font-size:10px">−${PA.num(mx, 0)}</text>
    ${d.map((r, i) => `<rect x="${P.l + i * bw + 1}" y="${r[1] >= 0 ? y0 - r[1] * sc : y0}" width="${Math.max(1, bw - 2)}" height="${Math.abs(r[1]) * sc}" fill="${r[1] >= 0 ? "var(--good,#16a34a)" : "var(--bad,#dc2626)"}"><title>${r[0]}: ${PA.num(r[1], 0)} BTC</title></rect>`).join("")}
    <text x="${P.l}" y="${H - 4}" style="fill:var(--muted);font-size:10px">${d[0][0]}</text><text x="${W - P.r}" y="${H - 4}" text-anchor="end" style="fill:var(--muted);font-size:10px">${d[d.length - 1][0]}</text></svg>`;
}

/* ---------- Canlı transfer listesi ---------- */
function draw() {
  const el = $("#trLive"); if (!el) return; T.dirty = false;
  const ev = T.ev.filter(e => (T.chain === "all" || (T.chain === "stable" ? ["USDT", "USDC", "DAI", "USDe", "USDT0", "USDH"].includes(e.sym) : e.chain === T.chain))
    && (T.f === "all" || e.k === T.f || (T.f === "cexflow" && ["in", "out", "cex2cex"].includes(e.k))) && e.usd >= T.min);
  const now = Date.now(); const agg = {}; for (const e of T.ev) { if (now - e.t > 24 * 3600e3) continue; const g = agg[e.sym] = agg[e.sym] || { in: 0, out: 0, n: 0 }; g.n++; if (e.k === "in") g.in += e.usd; if (e.k === "out") g.out += e.usd; }
  el.innerHTML = `<div class="sub">${Object.entries(T.st).map(([k, v]) => `${esc(k)}: <b class="${v === "bağlı" ? "pos" : "neg"}">${esc(v)}</b>`).join(" · ")} · son 24 saatte bu cihazda yakalanan ${T.ev.length} transfer</div>
    <div class="scroll mt"><table class="compact"><tr><th>Varlık</th><th class="r">Borsaya giriş</th><th class="r">Borsadan çıkış</th><th class="r">Net</th><th class="r">Adet</th></tr>
    ${Object.entries(agg).sort((a, b) => (b[1].in + b[1].out) - (a[1].in + a[1].out)).map(([s, g]) => `<tr><td><b>${esc(s)}</b></td><td class="r neg">${PA.big(g.in)}</td><td class="r pos">${PA.big(g.out)}</td>
      <td class="r ${PA.cls(g.out - g.in)}">${g.out - g.in >= 0 ? "çıkış " : "giriş "}${PA.big(Math.abs(g.out - g.in))}</td><td class="r">${g.n}</td></tr>`).join("") || '<tr><td colspan="5" class="sub">Henüz veri yok</td></tr>'}</table></div>
    <div class="mt" style="max-height:620px;overflow-y:auto">${ev.slice(0, 120).map(e => { const [kn, col] = KIND[e.k] || ["", "#999"]; return `<div style="display:grid;grid-template-columns:1fr auto;gap:2px 8px;padding:7px 4px 7px 8px;border-left:4px solid ${col};border-bottom:1px solid var(--line)">
      <div><b>${PA.num(e.amt, e.amt < 10 ? 2 : 0)} ${esc(e.sym)}</b> <span class="sub">(${PA.big(e.usd)})</span> <span class="pill" style="background:${col}22;color:${col}">${kn}</span></div>
      <div class="sub" style="text-align:right">${new Date(e.t).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} · <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.chain)}</a></div>
      <div class="sub" style="grid-column:1/3">${who(e.from, e.fromL)} → ${who(e.to, e.toL)}</div></div>`; }).join("") || '<div class="sub mt">Eşleşen transfer yok; akış açıkken yeni büyük transferler burada görünür.</div>'}</div>`;
}
const who = (a, l) => a ? `<a href="#" data-trq="${esc(a)}" title="Cüzdanı sorgula">${l ? `<b>${esc(l)}</b>` : esc(short(a))}</a>` : esc(l || "?");

/* ---------- Cüzdan sorgulama ---------- */
const typeOf = a => /^0x[0-9a-fA-F]{40}$/.test(a) ? "evm" : /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(a) ? "btc" : /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) ? "sol" : null;
async function query(addr) {
  addr = addr.trim(); const out = $("#trQOut"); if (!out) return; const ty = typeOf(addr);
  if (!ty) { out.innerHTML = '<p class="neg">Adres tanınmadı. EVM (0x…), Bitcoin (bc1…/1…/3…) veya Solana adresi gir.</p>'; return; }
  T.q = addr; out.innerHTML = `<div class="sub">${esc(addr)} sorgulanıyor…</div>`; const l = lab(addr);
  const parts = []; const head = `<div class="flex"><div><b style="word-break:break-all">${esc(addr)}</b>${l ? ` <span class="pill">${esc(l[0])}</span>` : ""}</div>
    <div class="sub">${ty === "evm" ? `<a href="https://etherscan.io/address/${addr}" target="_blank" rel="noopener">Etherscan</a> · <a href="https://intel.arkm.com/explorer/address/${addr}" target="_blank" rel="noopener">Arkham</a> · <a href="https://debank.com/profile/${addr}" target="_blank" rel="noopener">DeBank</a> · <a href="https://hypurrscan.io/address/${addr}" target="_blank" rel="noopener">Hypurrscan</a>`
      : ty === "btc" ? `<a href="https://mempool.space/address/${addr}" target="_blank" rel="noopener">mempool</a> · <a href="https://intel.arkm.com/explorer/address/${addr}" target="_blank" rel="noopener">Arkham</a>`
      : `<a href="https://solscan.io/account/${addr}" target="_blank" rel="noopener">Solscan</a> · <a href="https://intel.arkm.com/explorer/address/${addr}" target="_blank" rel="noopener">Arkham</a>`}</div></div>`;
  const scan = async type => { const id = "trq-" + type; delete M.wallets[id]; await Promise.race([PA.scanWallet({ id, type, address: addr }), new Promise(r => setTimeout(r, 12000))]); return M.wallets[id]; };
  const bal = (r, title) => { if (!r || r.err || !r.items?.length && !r.positions?.length) return ""; const tot = r.items.reduce((s, i) => s + (i.price ? i.amt * i.price : 0), 0);
    return `<h3 class="mt">${title} <span class="sub">${PA.big(tot)}</span></h3><div class="scroll"><table class="compact"><tr><th>Varlık</th><th class="r">Miktar</th><th class="r">Değer</th><th>Yer</th></tr>${r.items.filter(i => !i.price || i.amt * i.price > 1).sort((a, b) => (b.amt * (b.price || 0)) - (a.amt * (a.price || 0))).slice(0, 25).map(i => `<tr><td><b>${esc(i.sym)}</b></td><td class="r">${PA.num(i.amt, i.amt < 1 ? 4 : 2)}</td><td class="r">${i.price ? PA.big(i.amt * i.price) : "—"}</td><td class="sub">${esc(i.chain || "")}</td></tr>`).join("")}</table></div>
    ${r.positions?.length ? `<h3 class="mt">Açık pozisyonlar</h3><div class="scroll"><table class="compact"><tr><th>Coin</th><th class="r">Büyüklük</th><th class="r">Giriş</th><th class="r">Değer</th><th class="r">K/Z</th><th class="r">Likidasyon</th></tr>${r.positions.map(p => `<tr><td><b>${esc(p.coin)}</b> <span class="${p.size > 0 ? "pos" : "neg"}">${p.size > 0 ? "long" : "short"}${p.lev ? " " + p.lev + "x" : ""}</span></td><td class="r">${PA.num(Math.abs(p.size), 4)}</td><td class="r">${PA.usd(p.entry)}</td><td class="r">${PA.big(Math.abs(p.value))}</td><td class="r ${PA.cls(p.pnl)}">${PA.big(p.pnl)}</td><td class="r">${p.liq ? PA.usd(p.liq) : "—"}</td></tr>`).join("")}</table></div>` : ""}`; };
  if (addr === "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa") parts.push('<div id="satBox" class="mt"><div class="sub">Satoshi varlığı yükleniyor…</div></div>'), setTimeout(satRender, 300);
  try {
    if (ty === "evm") {
      const bs = `https://eth.blockscout.com/api/v2/addresses/${addr}`;
      const [ev, info, toks, txs, tts] = await Promise.all([scan("evm"), tget(bs), tget(bs + "/tokens?type=ERC-20"), tget(bs + "/transactions"), tget(bs + "/token-transfers")]);
      const tg = [...(info?.metadata?.tags || []).map(t => t.name), info?.ens_domain_name, info?.name].filter(Boolean); if (tg.length && !l) T.lab[addr.toLowerCase()] = [tg[0], "tag"];
      const ethItems = []; const eb = +info?.coin_balance / 1e18; if (eb > 1e-6) ethItems.push({ sym: "ETH", amt: eb, price: pxOf("ETH"), chain: "Ethereum" });
      for (const t of toks?.items || []) { const dec = +t.token?.decimals || 18; const amt = +t.value / 10 ** dec; const pr = +t.token?.exchange_rate || 0; if (pr && amt * pr > 1) ethItems.push({ sym: t.token.symbol, amt, price: pr, chain: "Ethereum" }); }
      const isHL = i => /^(Hyperliquid|Lighter)/.test(i.chain || "");
      const other = (ev?.items || []).filter(i => i.sym !== "?" && !isHL(i) && i.chain !== "Ethereum").map(i => ({ ...i, price: i.price ?? (i.sym === "ETH" ? pxOf("ETH") : undefined) }));
      parts.push(tg.length ? `<div class="sub mt">Etiketler: ${tg.map(x => `<span class="pill">${esc(x)}</span>`).join(" ")}</div>` : "",
        bal({ items: [...ethItems, ...other] }, "Zincir üstü bakiyeler (Ethereum ve L2'ler)"), bal({ items: (ev?.items || []).filter(isHL), positions: ev?.positions || [] }, "Hyperliquid ve Lighter"));
      const lo = addr.toLowerCase(); const rows = [];
      for (const t of txs?.items || []) { const v = +t.value / 1e18; if (!v) continue; rows.push({ t: Date.parse(t.timestamp), dir: t.from?.hash?.toLowerCase() === lo ? "out" : "in", sym: "ETH", amt: v, usd: v * pxOf("ETH"), cp: t.from?.hash?.toLowerCase() === lo ? t.to : t.from, h: t.hash }); }
      for (const t of tts?.items || []) { const dec = +t.total?.decimals || 18; const amt = +t.total?.value / 10 ** dec; const sym = t.token?.symbol || "?"; const p = +t.token?.exchange_rate || (TOK[t.token?.address?.toLowerCase()] ? pxOf(TOK[t.token.address.toLowerCase()][2]) : 0);
        rows.push({ t: Date.parse(t.timestamp), dir: t.from?.hash?.toLowerCase() === lo ? "out" : "in", sym, amt, usd: p ? amt * p : null, cp: t.from?.hash?.toLowerCase() === lo ? t.to : t.from, h: t.transaction_hash }); }
      rows.sort((a, b) => b.t - a.t);
      parts.push(`<h3 class="mt">Son transferler (Ethereum)</h3>${hist(rows)}`);
    } else if (ty === "btc") {
      const [r, st, txs] = await Promise.all([scan("btc"), tget(`https://mempool.space/api/address/${addr}`), tget(`https://mempool.space/api/address/${addr}/txs`)]);
      const c = st?.chain_stats; if (c) parts.push(`<div class="grid g4 mt"><div class="stat"><div class="k">Bakiye</div><div class="v sm">${PA.num((c.funded_txo_sum - c.spent_txo_sum) / 1e8, 4)} BTC</div><div class="d">${PA.big((c.funded_txo_sum - c.spent_txo_sum) / 1e8 * pxOf("BTC"))}</div></div>
        <div class="stat"><div class="k">Toplam alınan</div><div class="v sm">${PA.num(c.funded_txo_sum / 1e8, 2)} BTC</div></div><div class="stat"><div class="k">Toplam gönderilen</div><div class="v sm">${PA.num(c.spent_txo_sum / 1e8, 2)} BTC</div></div><div class="stat"><div class="k">İşlem sayısı</div><div class="v sm">${PA.num(c.tx_count, 0)}</div></div></div>`);
      const rows = (txs || []).map(t => { const inn = t.vout.filter(o => o.scriptpubkey_address === addr).reduce((s, o) => s + o.value, 0), outt = t.vin.filter(i => i.prevout?.scriptpubkey_address === addr).reduce((s, i) => s + i.prevout.value, 0);
        const net = (inn - outt) / 1e8; return { t: (t.status?.block_time || Date.now() / 1000) * 1000, dir: net >= 0 ? "in" : "out", sym: "BTC", amt: Math.abs(net), usd: Math.abs(net) * pxOf("BTC"), cp: null, h: t.txid, btc: 1 }; });
      const dust = rows.filter(r => r.amt < 0.001).length;
      parts.push(`<h3 class="mt">Son işlemler</h3>${dust ? `<div class="sub">${dust} toz (0,001 BTC altı, çoğu spam/adres zehirleme) işlem gizlendi.</div>` : ""}${hist(rows.filter(r => r.amt >= 0.001))}`);
    } else {
      const [r, sig] = await Promise.all([scan("sol"), fetch("https://solana-rpc.publicnode.com", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getSignaturesForAddress", params: [addr, { limit: 20 }] }) }).then(x => x.json()).catch(() => null)]);
      parts.push(bal(r, "Bakiyeler"));
      parts.push(`<h3 class="mt">Son işlemler</h3><div class="scroll"><table class="compact"><tr><th>Zaman</th><th>İmza</th><th>Durum</th></tr>${(sig?.result || []).map(s => `<tr><td>${s.blockTime ? new Date(s.blockTime * 1000).toLocaleString("tr-TR") : "—"}</td><td><a href="https://solscan.io/tx/${esc(s.signature)}" target="_blank" rel="noopener">${esc(s.signature.slice(0, 16))}…</a></td><td class="${s.err ? "neg" : "pos"}">${s.err ? "hata" : "ok"}</td></tr>`).join("")}</table></div>`);
    }
    const mine = T.ev.filter(e => [e.from, e.to].some(a => a && a.toLowerCase() === addr.toLowerCase()));
    if (mine.length) parts.push(`<h3 class="mt">Bu cihazın yakaladığı büyük transferleri</h3>${mine.slice(0, 20).map(e => `<div class="sub">${new Date(e.t).toLocaleString("tr-TR")} · ${PA.num(e.amt, 2)} ${esc(e.sym)} (${PA.big(e.usd)}) · ${esc(KIND[e.k]?.[0] || "")}</div>`).join("")}`);
  } catch (e) { parts.push(`<p class="neg">Sorgu hatası: ${esc(e.message || e)}</p>`); }
  if (T.q !== addr) return;
  out.innerHTML = head + (parts.filter(Boolean).join("") || '<p class="sub">Bu adreste bakiye veya işlem bulunamadı.</p>');
}
function hist(rows) {
  if (!rows.length) return '<p class="sub">İşlem bulunamadı.</p>';
  const inn = rows.filter(r => r.dir === "in" && r.usd).reduce((s, r) => s + r.usd, 0), out = rows.filter(r => r.dir === "out" && r.usd).reduce((s, r) => s + r.usd, 0);
  return `<div class="sub">Listelenen işlemlerde giriş <b class="pos">${PA.big(inn)}</b> · çıkış <b class="neg">${PA.big(out)}</b></div><div class="scroll" style="max-height:420px;overflow-y:auto"><table class="compact"><tr><th>Zaman</th><th>Yön</th><th class="r">Miktar</th><th class="r">Değer</th><th>Karşı taraf</th></tr>
    ${rows.slice(0, 50).map(r => { const cp = r.cp?.hash; const nm = r.cp?.name || r.cp?.metadata?.tags?.[0]?.name || (cp && lab(cp)?.[0]);
      return `<tr><td class="sub">${new Date(r.t).toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td><td class="${r.dir === "in" ? "pos" : "neg"}">${r.dir === "in" ? "giriş" : "çıkış"}</td>
      <td class="r"><a href="${r.btc ? "https://mempool.space/tx/" : "https://etherscan.io/tx/"}${esc(r.h)}" target="_blank" rel="noopener">${PA.num(r.amt, r.amt < 1 ? 4 : 2)} ${esc(r.sym)}</a></td><td class="r">${r.usd ? PA.big(r.usd) : "—"}</td><td>${cp ? who(cp, nm) : "—"}</td></tr>`; }).join("")}</table></div>`;
}

/* ---------- Hızlı sorgu: ünlü cüzdanlar (herkese açık, kaynakla doğrulanmış) + kullanıcının kendi listesi (yalnızca cihazda, pa-trq-fav) ---------- */
const FAMOUS = [["Satoshi Nakamoto (toplu)", "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa"], ["vitalik.eth", "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"],
  ["Loracle (Hyperliquid)", "0x8def9f50456c6c4e37fa5d3d57f108ed23992dae"],
  /* @dimethyeth (X): ETH adresi paylaştığı cüzdan ekran görüntüsündeki birebir WOJAK miktarıyla (3.396.962.131.124,749) zincirde eşleştirildi (2026-12-06); Solana adresi kullanıcı verdi */
  ["dimethyeth · ETH", "0x4a2C786651229175407d3A2D405d1998bcf40614"], ["dimethyeth · Solana", "4J5rDTvRbzjuKkB4B9rvNEvDz6f1BEBzUVT5mdctKHoT"],
  ["an0n (7bfee.eth)", "0x7bfee91193d9df2ac0bfe90191d40f23c773c060"],   /* kullanıcı verdi (DeBank profili); ENS 7bfee.eth */
  /* Murad Mahmudov: ZachXBT (Ekim 2024) + Arkham "Muststopmurad"; data/spx.json murad.wallets ile aynı */
  ["Murad 1 (MustStopMurad)", "0x6b411100c72ba2445e50ffd20839c28b3546de7c"], ["Murad 2", "0x13fc38ec99a8217a06d1dc6db8c0bf0ee97ebf7f"], ["Murad 3", "0xcbd0dee0c3eed152c3398b062361becc4a15522b"], ["Murad 4", "0x52ba2171d6d0aaf6e817769b9d54576e79a98d1a"], ["Binance 8", "0xF977814e90dA44bFA03b6295A0616a897441aceC"], ["Binance soğuk BTC", "34xp4vRoCGJym3xR7yCVPFHoCNxv4Twseo"]];
const FK = "pa-trq-fav";
const favs = () => { try { const a = JSON.parse(localStorage.getItem(FK) || "[]"); return Array.isArray(a) ? a.filter(x => Array.isArray(x) && x[1]) : []; } catch { return []; } };
const favSave = a => { try { localStorage.setItem(FK, JSON.stringify(a)); } catch { } };
function favHtml() {
  const link = ([n, a], i) => `<a href="#" data-trq="${esc(a)}" title="${esc(a)}">${esc(n)}</a>${i != null ? ` <a href="#" data-trfdel="${i}" title="Listemden çıkar" aria-label="Çıkar">×</a>` : ""}`;
  const mine = favs(), own = (PA.S.wallets || []).slice(0, 4).map(w => [w.name || w.label || "Cüzdanım", w.address]);
  return `<div><b>Ünlü cüzdanlar:</b> ${FAMOUS.map(x => link(x)).join(" · ")}</div>
    <div class="mt"><b>Listem:</b> ${mine.length ? mine.map((x, i) => link(x, i)).join(" · ") : '<span class="sub">boş — sorguladığın adresi aşağıdan ad vererek ekle</span>'}${own.length ? " · " + own.map(x => link(x)).join(" · ") : ""}</div>
    <div class="row mt" style="gap:6px;flex-wrap:wrap"><input id="trFavName" placeholder="Ad (ör. dimethylether)" style="width:170px" autocomplete="off"><button class="btn sm" id="trFavAdd">Kutudaki adresi listeme ekle</button></div>`;
}
document.addEventListener("click", e => {
  if (e.target.closest("#trFavAdd")) { const a = ($("#trQ")?.value || "").trim(), n = ($("#trFavName")?.value || "").trim();
    if (!/^(0x[0-9a-fA-F]{40}|bc1[0-9a-z]{20,90}|[13][1-9A-HJ-NP-Za-km-z]{25,34}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(a)) return PA.toast?.("Önce üstteki kutuya geçerli bir adres yaz");
    const l = favs().filter(x => x[1].toLowerCase() !== a.toLowerCase()); l.push([n || a.slice(0, 6) + "…" + a.slice(-4), a]); favSave(l.slice(-30)); const f = $("#trFav"); if (f) f.innerHTML = favHtml(); return; }
  const d = e.target.closest("[data-trfdel]"); if (d) { e.preventDefault(); const l = favs(); l.splice(+d.dataset.trfdel, 1); favSave(l); const f = $("#trFav"); if (f) f.innerHTML = favHtml(); }
});
/* ---------- Satoshi Nakamoto: Arkham benzeri toplu varlık görünümü (data/satoshi.json) ----------
   21.953 "Patoshi" bloğu (Jameson Lopp 2022 listesi, bensig/patoshi-addresses; Lerner 2013 yönteminin ayıklanmış hali); her bloğun coinbase ödülünün harcanıp harcanmadığı mempool.space'ten. */
const SAT = { d: null, page: 0, f: "all" };
async function satRender(n = 0) {
  const el = $("#satBox"); if (!el) { if (n < 40) setTimeout(() => satRender(n + 1), 250); return; }
  try { SAT.d = SAT.d || await PA.getJSON("data/satoshi.json"); } catch { el.innerHTML = '<p class="sub">Satoshi toplu verisi hazırlanıyor. Kısaca: ~1,1 Mn BTC tek adreste değil, 2009–2010 kazılan ~22.000 bloğun ödüllerine dağılmış; bu genesis adresi yalnızca ilk blok + bağışlardır.</p>'; return; }
  const d = SAT.d, px = pxOf("BTC") || 0; let h = 0; const H = (d.hd || []).map(x => h += x); const sp = new Set(d.spentHeights || []);
  const list = H.filter(x => SAT.f === "all" || (SAT.f === "spent" ? sp.has(x) : !sp.has(x))); const per = 50, pages = Math.max(1, Math.ceil(list.length / per)); SAT.page = Math.min(SAT.page, pages - 1);
  const mo = Object.entries(d.months || {}); const mx = Math.max(1, ...mo.map(x => x[1]));
  el.innerHTML = `<div class="card" style="margin:0"><div class="flex"><h3 style="margin:0">Satoshi Nakamoto <span class="pill">varlık · ${PA.num(d.n, 0)} çıktı</span></h3><span class="sub">kontrol: ${esc(PA.fmtDate(d.asOf))}</span></div>
    <div class="grid g4 mt"><div class="stat"><div class="k">Toplam bakiye</div><div class="v">${PA.num(d.unspentBtc, 0)} BTC</div><div class="d">${px ? "≈ " + PA.big(d.unspentBtc * px) : ""}</div></div>
      <div class="stat"><div class="k">Kazılan blok</div><div class="v sm">${PA.num(d.n, 0)}</div><div class="d">${esc(d.first || "")} → ${esc(d.last || "")}</div></div>
      <div class="stat"><div class="k">Hareket eden</div><div class="v sm ${d.spentN ? "neg" : "pos"}">${PA.num(d.spentN, 0)} çıktı</div><div class="d">${PA.num(d.spentBtc || 0, 0)} BTC</div></div>
      <div class="stat"><div class="k">BTC arzındaki payı</div><div class="v sm">%${PA.num(d.unspentBtc / 19.96e6 * 100, 2)}</div><div class="d">dolaşımdaki ~19,96 Mn BTC</div></div></div>
    <h3 class="mt">Aylara göre kazılan bloklar</h3><div style="display:flex;align-items:flex-end;gap:3px;height:90px">${mo.map(([k, v]) => `<div title="${esc(k)}: ${v} blok" style="flex:1;background:var(--c1,#2563eb);opacity:.8;height:${Math.max(2, v / mx * 100)}%;border-radius:2px 2px 0 0"></div>`).join("")}</div>
    <div class="flex sub"><span>${esc(mo[0]?.[0] || "")}</span><span>${esc(mo.at(-1)?.[0] || "")}</span></div>
    <div class="flex mt" style="flex-wrap:wrap;gap:6px"><div class="seg seg-sm">${[["all", "Tümü"], ["unspent", "Hiç hareket etmeyen"], ["spent", "Harcanmış"]].map(([k, l]) => `<button data-satf="${k}" class="${SAT.f === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <span class="sub">${PA.num(list.length, 0)} çıktı · sayfa ${SAT.page + 1}/${pages} <button class="btn sm" data-satp="-1">‹</button> <button class="btn sm" data-satp="1">›</button></span></div>
    <div class="scroll mt"><table class="compact"><tr><th>Blok</th><th class="r">Miktar</th><th>Durum</th><th>Bağlantı</th></tr>${list.slice(SAT.page * per, SAT.page * per + per).map(x => `<tr><td class="mono">${x}</td><td class="r">50 BTC</td><td class="${sp.has(x) ? "neg" : "pos"}">${sp.has(x) ? "harcanmış" : "hiç hareket etmedi"}</td><td><a href="https://mempool.space/block/${x}" target="_blank" rel="noopener">mempool ↗</a></td></tr>`).join("")}</table></div>
    <p class="sub">Nasıl hesaplandı: Satoshi'ye atfedilen bloklar Sergio Lerner'in 2013'te bulduğu "Patoshi" madencilik izine dayanır (nonce ve extraNonce deseni). Liste, Jameson Lopp'un 2022'de bu izi ayıklayarak yayımladığı 21.953 bloktur (2009 – Nisan 2010, en son ${PA.num(d.maxHeight || 49973, 0)}. blok). Bu bir istatistiksel tahmindir, Satoshi doğrulamadı; Arkham ve diğer analiz şirketleri de benzer yöntem kullanır. Her bloğun 50 BTC'lik ödülünün harcanıp harcanmadığı mempool.space'ten kontrol edildi (${esc(PA.fmtDate(d.asOf))}). Paraların çoğu eski tip (P2PK) çıktıda durduğu için tek bir adresle görünmez. Genesis adresi (1A1zP1…) yalnızca ilk blok + bağışlardır.</p>
    <div class="sub"><a href="https://intel.arkm.com/explorer/entity/satoshi-nakamoto" target="_blank" rel="noopener">Arkham'da aç ↗</a></div></div>`;
}
document.addEventListener("click", e => { const f = e.target.closest("[data-satf]"); if (f) { SAT.f = f.dataset.satf; SAT.page = 0; satRender(); return; }
  const p = e.target.closest("[data-satp]"); if (p) { SAT.page = Math.max(0, SAT.page + +p.dataset.satp); satRender(); } });
/* ---------- Sekme ---------- */
function render() {
  const el = $("#trBox"); if (!el) return;
  if (!el.dataset.ok) { el.dataset.ok = 1;
    el.innerHTML = `<div class="card"><h2>ETF giriş ve çıkışları</h2><div id="trEtf"></div></div>
      <div class="card mt"><h2>Cüzdan sorgula</h2>
        <div class="row" style="flex-wrap:nowrap"><input id="trQ" placeholder="EVM 0x…, Bitcoin bc1…/1…/3… veya Solana adresi" style="flex:1" autocomplete="off" spellcheck="false"><button class="btn pri" id="trQBtn">Sorgula</button></div>
        <div class="sub mt" id="trFav">${favHtml()}</div>
        <div id="trQOut" class="mt"></div>
        <p class="sub">EVM adreslerinde Ethereum bakiyeleri ve transfer geçmişi (Blockscout), Hyperliquid ve Lighter pozisyonları; Bitcoin'de mempool.space; Solana'da bakiyeler ve son işlemler gösterilir. Listedeki herhangi bir adrese dokununca o cüzdan sorgulanır.</p></div>
      <div class="card mt"><div class="flex"><h2 style="margin:0">Balina transferleri (canlı)</h2><button class="btn sm" id="trClear">Temizle</button></div>
        <div class="flex mt" style="flex-wrap:wrap;gap:6px">
          <div class="seg seg-sm">${[["all", "Tümü"], ["BTC", "BTC"], ["ETH", "Ethereum"], ["SOL", "Solana"], ["HYPE", "Hyperliquid"], ["stable", "Stablecoin"]].map(([k, l]) => `<button data-trc="${k}" class="${T.chain === k ? "on" : ""}">${l}</button>`).join("")}</div>
          <label class="sub">En az $<input id="trMin" data-num inputmode="decimal" style="width:100px" value="${T.min}"></label></div>
        <div class="seg seg-sm mt" style="flex-wrap:wrap">${[["all", "Tüm türler"], ["cexflow", "Borsa akışları"], ["in", "Borsaya giriş"], ["out", "Borsadan çıkış"], ["cex2cex", "Borsalar arası"], ["w2w", "Cüzdanlar arası"], ["dex", "DEX"], ["bridge", "Köprü"], ["mint", "Basım"], ["burn", "Yakım"]].map(([k, l]) => `<button data-trf="${k}" class="${T.f === k ? "on" : ""}">${l}</button>`).join("")}</div>
        <div id="trLive" class="mt"></div>
        <p class="sub"><b>Nasıl okunur:</b> Borsaya giriş (kırmızı) genelde satış hazırlığıdır; borsadan çıkış (yeşil) soğuk cüzdana çekme, yani birikim sinyalidir. Stablecoin'in borsaya girişi ise alım gücü getirir. Basım (mint) yeni stablecoin likiditesidir.
        <b>Solana:</b> Binance, Coinbase, Bybit, Crypto.com, Gate, Bitget, MEXC ve KuCoin'in bilinen cüzdanlarındaki SOL/USDC/USDT hareketleri (borsaya giriş/çıkış). <b>Hyperliquid:</b> L1 işlem akışından HYPE gönderimleri, stake/delegasyon, USDC gönderimi ve Arbitrum'a çekimler. <b>Kaynak:</b> Bitcoin işlemleri mempool.space canlı akışından (sıradaki blok adayları, para üstü düşülmüş net tutar); Ethereum ve ERC-20 transferleri her yeni blokta Blockscout'tan. Etiketler bilinen borsa/DEX/köprü adresleri ve Blockscout'un herkese açık etiketleridir; her adres etiketli değildir, etiketsizler "cüzdanlar arası" görünür. Akış sekme açıkken çalışır; yakalananlar bu cihazda 24 saat saklanır. 50 milyon $ üstü transferlerde bildirim gelir.</p></div>`;
  }
  const e = $("#trEtf"); if (e) { e.innerHTML = etf(); etfChart(); }
  draw(); btcStart(); ethLoop(); solLoop(); hypeStart();
}
document.addEventListener("click", e => {
  const q = e.target.closest("[data-trq]"); if (q) { e.preventDefault(); if (!$("#trQ")) { location.hash = "#transfer"; } setTimeout(() => { const i = $("#trQ"); if (i) i.value = q.dataset.trq; query(q.dataset.trq); $("#trQOut")?.closest(".card")?.scrollIntoView({ behavior: "smooth" }); }, 60); return; }
  if (e.target.closest("#trQBtn")) { query($("#trQ").value); return; }
  const c = e.target.closest("[data-trc]"); if (c) { T.chain = c.dataset.trc; document.querySelectorAll("[data-trc]").forEach(x => x.classList.toggle("on", x === c)); draw(); return; }
  const f = e.target.closest("[data-trf]"); if (f) { T.f = f.dataset.trf; document.querySelectorAll("[data-trf]").forEach(x => x.classList.toggle("on", x === f)); draw(); return; }
  if (e.target.closest("#trClear")) { T.ev = []; save(); draw(); }
});
document.addEventListener("keydown", e => { if (e.target.id === "trQ" && e.key === "Enter") query(e.target.value); });
document.addEventListener("change", e => { if (e.target.id === "trMin") { const v = PA.parseNum(e.target.value); if (v > 0) { T.min = v; save(); draw(); } } });
setInterval(() => { if (!document.hidden && !$("#t-transfer")?.hidden) ethLoop(); }, 12000);
setInterval(() => { if (!document.hidden && !$("#t-transfer")?.hidden) solLoop(); }, 20000);
setInterval(() => { if (T.dirty && !$("#t-transfer")?.hidden) draw(); }, 1500);
setInterval(() => { if ($("#t-transfer")?.hidden && T.btc) { const w = T.btc; T.btc = null; try { w.close(); } catch { } T.st.Bitcoin = "duraklatıldı"; } if ($("#t-transfer")?.hidden && T.hl) { const w = T.hl; T.hl = null; try { w.close(); } catch { } T.st.Hyperliquid = "duraklatıldı"; } }, 5000);
PA.transferQuery = query;
PA.views.transfer = render;
})();
