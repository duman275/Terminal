/* Quantico – Hyperliquid işlem çekirdeği (PA.hlx)
   - Emirler bu cihazda üretilen bir "ajan cüzdan" (API wallet) ile imzalanır. Ajanı ana cüzdanın (MetaMask/Rabby) bir kez onaylar.
     Ajan anahtarı yalnızca bu tarayıcıda (localStorage) durur; para çekemez, yalnızca işlem yapabilir. Depoya ya da sunucuya gitmez.
   - Para çekme, DEX'ler arası transfer ve ajan onayı ana cüzdanla imzalanır (EIP-712).
   - Yatırma: Arbitrum'daki yerel USDC, Hyperliquid Bridge2 sözleşmesine gönderilir (en az 5 USDC; altı kaybolur).
   İmza biçimi resmi hyperliquid-python-sdk ile aynıdır (msgpack + keccak "phantom agent", chainId 1337). */
"use strict";
(() => {
const API = "https://api.hyperliquid.xyz";
const BRIDGE = "0x2df1c51e09aecf9cacb7bc98cb1742757f163df7";
const USDC_ARB = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";
const AK = "pa-hl-agent";
const X = PA.hlx = PA.hlx || {};
/* Fonlama: saatlik oran önbelleği (DEX başına metaAndAssetCtxs, en sık 60 sn) ve pozisyon satırı metni.
   Hyperliquid fonlamayı saat başı öder; ödeme = −büyüklük × işaret fiyatı × oran (pozitif oranda long öder, short alır).
   cumFunding.sinceOpen pozitifse pozisyon açıldığından beri ödenen, negatifse alınan. */
const FR = { r: {}, at: {} };
X.fundRate = coin => FR.r[coin] ?? null;
X.loadFund = async dexs => { let ch = false; await Promise.all([...new Set(dexs || [""])].map(async d => { if (Date.now() - (FR.at[d] || 0) < 60e3) return; FR.at[d] = Date.now(); ch = true;
  try { const [m, c] = await X.info(d ? { type: "metaAndAssetCtxs", dex: d } : { type: "metaAndAssetCtxs" }); m.universe.forEach((u, i) => { const f = c[i]?.funding; if (f != null) FR.r[u.name] = +f; }); } catch { FR.at[d] = 0; } })); return ch; };
/* Diğer borsaların fonlaması, her borsanın KENDİ döneminde (borsada ne yazıyorsa): {borsa: {r: dönem oranı, h: dönem saati, ok: doğrudan mı}}.
   Hyperliquid 1 sa (kendi canlı oranı); Lighter 1 sa (toplu listesi 8 saate çevrili verir → ÷8; fundings geçmişiyle doğrulandı);
   Binance: premiumIndex lastFundingRate + fundingInfo dönem süresi (listede yoksa 8 sa); Bybit: tickers fundingRate + fundingIntervalHour;
   OKX: funding-rate, dönem = sonraki − bu fonlama zamanı. Binance/Bybit doğrudan okunamazsa (bölge engeli) Lighter listesindeki 8 saatlik değer kullanılır (ok: false).
   60 sn önbellek; yalnızca ana Hyperliquid (kripto) coinleri. */
const XF = { open: new Set(), lt: {}, ltAt: 0, at: {}, d: {}, bnInt: null, bnIntAt: 0, fail: {} };
const xBase = c => { const b = String(c).split(":").pop(); return /^k[A-Z]/.test(b) ? "1000" + b.slice(1) : b; };
const jget = u => fetch(u, { cache: "no-store" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
const canTry = k => Date.now() > (XF.fail[k] || 0), failed = k => { XF.fail[k] = Date.now() + 10 * 60e3; };
X.loadXFund = async coins => { coins = [...new Set((coins || []).filter(c => c && !c.includes(":")))]; if (!coins.length) return false; const now = Date.now(); const jobs = [];
  if (now - XF.ltAt > 60e3) { XF.ltAt = now; jobs.push(jget("https://mainnet.zklighter.elliot.ai/api/v1/funding-rates").then(d => { const o = {};
    for (const x of d.funding_rates || []) (o[x.symbol] = o[x.symbol] || {})[x.exchange] = +x.rate; XF.lt = o; }).catch(() => { XF.ltAt = now - 45e3; })); }
  if (canTry("bn") && now - XF.bnIntAt > 6 * 3600e3) { XF.bnIntAt = now; jobs.push(jget("https://fapi.binance.com/fapi/v1/fundingInfo").then(d => { const o = {}; for (const x of d || []) o[x.symbol] = +x.fundingIntervalHours; XF.bnInt = o; }).catch(() => { XF.bnIntAt = 0; failed("bn"); })); }
  for (const c of coins) { const b = xBase(c); if (now - (XF.at[b] || 0) < 60e3) continue; XF.at[b] = now; const d = XF.d[b] = XF.d[b] || {};
    jobs.push(jget(`https://www.okx.com/api/v5/public/funding-rate?instId=${encodeURIComponent(b)}-USDT-SWAP`).then(j => { const f = j?.data?.[0]; d.OKX = f ? { r: +f.fundingRate, h: Math.round((+f.nextFundingTime - +f.fundingTime) / 36e5) || 8, ok: true } : null; }).catch(() => { }));
    if (canTry("bn")) jobs.push(jget(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${encodeURIComponent(b)}USDT`).then(j => { d.Binance = j?.lastFundingRate != null ? { r: +j.lastFundingRate, h: 0, ok: true } : null; })
      .catch(e => { if (e.message !== "400") failed("bn"); d.Binance = null; }));
    if (canTry("by")) jobs.push(jget(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${encodeURIComponent(b)}USDT`).then(j => { const t = j?.result?.list?.[0]; d.Bybit = t && t.fundingRate !== "" ? { r: +t.fundingRate, h: +t.fundingIntervalHour || 8, ok: true } : null; })
      .catch(() => { failed("by"); d.Bybit = null; })); }
  await Promise.all(jobs); return jobs.length > 0; };
document.addEventListener("toggle", e => { const d = e.target; if (d?.dataset?.xf) d.open ? XF.open.add(d.dataset.xf) : XF.open.delete(d.dataset.xf); }, true);
X.xFund = coin => { if (!coin || coin.includes(":")) return null; const b = xBase(coin), l = XF.lt[b] || XF.lt[String(coin)] || {}, d = XF.d[b] || {}, out = {};
  const hl = X.fundRate(coin); if (hl != null) out.Hyperliquid = { r: hl, h: 1, ok: true }; else if (l.hyperliquid != null) out.Hyperliquid = { r: l.hyperliquid / 8, h: 1, ok: true };
  if (d.Binance) out.Binance = { ...d.Binance, h: XF.bnInt?.[b + "USDT"] || 8 }; else if (l.binance != null) out.Binance = { r: l.binance, h: 8, ok: false };
  if (d.Bybit) out.Bybit = d.Bybit; else if (l.bybit != null) out.Bybit = { r: l.bybit, h: 8, ok: false };
  if (d.OKX) out.OKX = d.OKX; if (l.lighter != null) out.Lighter = { r: l.lighter / 8, h: 1, ok: true };
  return Object.keys(out).length > 1 ? out : null; };
/* kıyas metni: her borsanın kendi dönem oranı ("%0,0050 / 4 sa"); renk pozisyon yönüne göre (yeşil = bu yönde fonlama alırsın);
   en iyi borsa saatliğe çevrilmiş oranla seçilir. szi yoksa (pozisyon yok) renk: pozitif yeşil. */
X.xFundHtml = (coin, szi) => { const f = X.xFund(coin); if (!f) return ""; const sgn = szi < 0 ? 1 : szi > 0 ? -1 : 1; const hr = v => v.r / v.h;
  const E = Object.entries(f).filter(([k]) => k !== "Hyperliquid"), best = [...E].sort((a, b) => sgn * hr(b[1]) - sgn * hr(a[1]))[0];
  const one = ([k, v]) => `${k} <span class="${PA.cls(sgn * v.r)}">%${PA.num(v.r * 100, 4)}</span>/${v.h} sa${v.ok ? "" : "*"}`;
  const better = szi && best && sgn * hr(best[1]) > sgn * hr(f.Hyperliquid || { r: -1e9, h: 1 });
  return `<details class="xfund sub" data-xf="${PA.esc(coin)}"${XF.open.has(coin) ? " open" : ""}><summary>${better ? `en iyi ${one(best)}` : `${E.length} borsa`}</summary>${E.map(one).join("<br>")}</details>`; };
X.fundTxt = (p, mark) => { const got = -(p.fund || 0), r = X.fundRate(p.coin), nx = r == null || !mark ? null : -p.szi * mark * r;
  const u = v => (v >= 0 ? "+" : "−") + PA.usd(Math.abs(v), Math.abs(v) < 1 ? 3 : 2);
  const tip = r != null ? `Hyperliquid saatlik %${PA.num(r * 100, 4)} · yıllık %${PA.num(r * 24 * 365 * 100, 1)}${nx != null ? ` · sonraki saat başı ${u(nx)}` : ""} · açılıştan beri ${u(got)}` : `açılıştan beri ${u(got)}`;
  const gotH = `<span class="${PA.cls(got)}" title="${tip}">${u(got)}</span>`, rateH = r != null ? `<span title="${tip}">%${PA.num(r * 100, 4)}/1 sa</span>` : "", xH = X.xFundHtml(p.coin, p.szi);
  return { got, r, nx, gotH, rateH, xH, html: `<div class="nowrap">${gotH}${rateH ? ` <span class="sub">${rateH}</span>` : ""}</div>${xH}` }; };

/* ---- ethers (yalnızca gerekince yüklenir) ---- */
let ethP = null;
X.ethers = () => window.ethers ? Promise.resolve(window.ethers) : (ethP = ethP || new Promise((res, rej) => {
  const s = document.createElement("script"); s.src = "assets/vendor/ethers-6.13.4.umd.min.js"; s.onload = () => res(window.ethers); s.onerror = () => rej(new Error("ethers yüklenemedi")); document.head.appendChild(s); }));

/* ---- msgpack (Python msgpack.packb ile aynı çıktı: str8, en küçük tamsayı biçimi, sıralı sözlük) ---- */
X.pack = obj => {
  const out = []; const te = new TextEncoder();
  const u8 = n => out.push(n & 255); const be = (n, b) => { for (let i = b - 1; i >= 0; i--) out.push(Number((BigInt(n) >> BigInt(8 * i)) & 255n)); };
  const enc = v => {
    if (v === null || v === undefined) return u8(0xc0);
    if (v === true) return u8(0xc3); if (v === false) return u8(0xc2);
    if (typeof v === "number" || typeof v === "bigint") {
      if (typeof v === "number" && !Number.isInteger(v)) throw new Error("msgpack: ondalık sayı desteklenmiyor (metin kullan): " + v);
      const n = BigInt(v);
      if (n >= 0n) { if (n < 128n) return u8(Number(n)); if (n < 256n) { u8(0xcc); return u8(Number(n)); } if (n < 65536n) { u8(0xcd); return be(n, 2); } if (n < 4294967296n) { u8(0xce); return be(n, 4); } u8(0xcf); return be(n, 8); }
      if (n >= -32n) return u8(Number(n) & 255); if (n >= -128n) { u8(0xd0); return u8(Number(n) & 255); } if (n >= -32768n) { u8(0xd1); return be(n & 0xffffn, 2); } if (n >= -2147483648n) { u8(0xd2); return be(n & 0xffffffffn, 4); } u8(0xd3); return be(n & 0xffffffffffffffffn, 8);
    }
    if (typeof v === "string") { const b = te.encode(v); const l = b.length; if (l < 32) u8(0xa0 | l); else if (l < 256) { u8(0xd9); u8(l); } else if (l < 65536) { u8(0xda); be(l, 2); } else { u8(0xdb); be(l, 4); } for (const x of b) out.push(x); return; }
    if (Array.isArray(v)) { const l = v.length; if (l < 16) u8(0x90 | l); else if (l < 65536) { u8(0xdc); be(l, 2); } else { u8(0xdd); be(l, 4); } v.forEach(enc); return; }
    if (typeof v === "object") { const ks = Object.keys(v).filter(k => v[k] !== undefined); const l = ks.length; if (l < 16) u8(0x80 | l); else if (l < 65536) { u8(0xde); be(l, 2); } else { u8(0xdf); be(l, 4); } for (const k of ks) { enc(k); enc(v[k]); } return; }
    throw new Error("msgpack: desteklenmeyen tür " + typeof v);
  };
  enc(obj); return Uint8Array.from(out);
};

/* ---- imzalar ---- */
const DOM712 = [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }, { name: "verifyingContract", type: "address" }];
X.actionHash = async (action, vault, nonce, expiresAfter) => {
  const E = await X.ethers(); const a = X.pack(action); const parts = [a];
  const n = new Uint8Array(8); new DataView(n.buffer).setBigUint64(0, BigInt(nonce)); parts.push(n);
  if (!vault) parts.push(Uint8Array.of(0)); else { parts.push(Uint8Array.of(1)); parts.push(E.getBytes(vault)); }
  if (expiresAfter != null) { parts.push(Uint8Array.of(0)); const e = new Uint8Array(8); new DataView(e.buffer).setBigUint64(0, BigInt(expiresAfter)); parts.push(e); }
  return E.keccak256(E.concat(parts));
};
const split = (E, sig) => { const s = E.Signature.from(sig); return { r: s.r, s: s.s, v: s.v }; };
X.signL1 = async (wallet, action, nonce, vault = null, expiresAfter = null) => {
  const E = await X.ethers(); const h = await X.actionHash(action, vault, nonce, expiresAfter);
  const sig = await wallet.signTypedData({ chainId: 1337, name: "Exchange", verifyingContract: "0x0000000000000000000000000000000000000000", version: "1" },
    { Agent: [{ name: "source", type: "string" }, { name: "connectionId", type: "bytes32" }] }, { source: "a", connectionId: h });
  return split(E, sig);
};
/* kullanıcı imzalı işlemler (ana cüzdan): türler resmi SDK'dan */
X.TYPES = {
  "HyperliquidTransaction:ApproveAgent": [{ name: "hyperliquidChain", type: "string" }, { name: "agentAddress", type: "address" }, { name: "agentName", type: "string" }, { name: "nonce", type: "uint64" }],
  "HyperliquidTransaction:Withdraw": [{ name: "hyperliquidChain", type: "string" }, { name: "destination", type: "string" }, { name: "amount", type: "string" }, { name: "time", type: "uint64" }],
  "HyperliquidTransaction:SendAsset": [{ name: "hyperliquidChain", type: "string" }, { name: "destination", type: "string" }, { name: "sourceDex", type: "string" }, { name: "destinationDex", type: "string" }, { name: "token", type: "string" }, { name: "amount", type: "string" }, { name: "fromSubAccount", type: "string" }, { name: "nonce", type: "uint64" }],
  "HyperliquidTransaction:UserSetAbstraction": [{ name: "hyperliquidChain", type: "string" }, { name: "user", type: "address" }, { name: "abstraction", type: "string" }, { name: "nonce", type: "uint64" }],
};
X.typedUser = (primary, action) => ({ domain: { name: "HyperliquidSignTransaction", version: "1", chainId: parseInt(action.signatureChainId, 16), verifyingContract: "0x0000000000000000000000000000000000000000" },
  types: { [primary]: X.TYPES[primary] }, primaryType: primary, message: action });
/* ana cüzdanla (window.ethereum) imza: domain chainId cüzdanın şu anki ağı olmalı */
X.signUserWallet = async (primary, action) => {
  const E = await X.ethers(); const eth = window.ethereum; if (!eth) throw new Error("Cüzdan bulunamadı: uygulamayı MetaMask/Rabby tarayıcısında aç.");
  const [addr] = await eth.request({ method: "eth_requestAccounts" }); const cid = await eth.request({ method: "eth_chainId" });
  action.signatureChainId = cid; action.hyperliquidChain = "Mainnet";
  const t = X.typedUser(primary, action);
  const payload = JSON.stringify({ ...t, types: { EIP712Domain: DOM712, ...t.types } }, (k, v) => typeof v === "bigint" ? v.toString() : v);
  const sig = await eth.request({ method: "eth_signTypedData_v4", params: [addr, payload] });
  return { sig: split(E, sig), user: addr.toLowerCase() };
};

/* ---- ağ ---- */
/* Hyperliquid istek sınırı (IP başına ~1200 ağırlık/dk): 429 gelirse tüm okumalar kısa süre bekletilir (artan), son veri gösterilmeye devam eder */
let HOLD = 0, holdN = 0;
X.busy = () => Date.now() < HOLD;
X.info = async body => {
  if (Date.now() < HOLD) throw new Error("HL_BUSY");
  try { const d = await PA.getJSON(API + "/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); holdN = Math.max(0, holdN - 1); return d; }
  catch (e) { if (/^429|429/.test(String(e.message || e))) { holdN++; HOLD = Date.now() + Math.min(60e3, 8e3 * 2 ** Math.min(holdN, 3)); throw new Error("HL_BUSY"); } throw e; }
};
let DEXS = { at: 0, list: [] }; const ABS = {};
X.dexList = async () => { if (Date.now() - DEXS.at > 600e3 || !DEXS.list.length) { const d = await X.info({ type: "perpDexs" }); DEXS = { at: Date.now(), list: (d || []).filter(Boolean).map(x => x.name) }; } return DEXS.list; };
X.post = async (action, nonce, signature, vault = null) => {
  const r = await fetch(API + "/exchange", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, nonce, signature, vaultAddress: vault }) });
  const t = await r.text(); let d; try { d = JSON.parse(t); } catch { throw new Error(t || "HTTP " + r.status); }
  if (d.status !== "ok") throw new Error(typeof d.response === "string" ? d.response : JSON.stringify(d.response || d));
  const st = d.response?.data?.statuses; if (st) { const err = st.find(x => x && x.error); if (err) throw new Error(err.error); }
  return d.response;
};
let lastNonce = 0; const nonce = () => (lastNonce = Math.max(Date.now(), lastNonce + 1));

/* ---- ajan cüzdan: PIN ile şifreli (PBKDF2 310k + AES-GCM); açık anahtar yalnızca bellekte, 15 dk kullanılmazsa kilitlenir ---- */
let MEM = null; let fails = 0; const MAXF = 20;
/* kilit süresi (dk): kullanıcı seçer; varsayılan 8 saat. Süre her işlemde yeniden başlar. */
/* v482: kullanıcı isteği: kilit süresi 1 yıl; 7 gün seçili cihazlar bir kez 1 yıla çevrilir (lockV), sonra seçilen kalır */
try { const o = JSON.parse(localStorage.getItem("pa-hl-ui") || "{}"); if ((o.lockV | 0) < 1) { if (o.lockMin === 10080) o.lockMin = 525600; o.lockV = 1; localStorage.setItem("pa-hl-ui", JSON.stringify(o)); } } catch { }
const lockMs = () => { try { return (+(JSON.parse(localStorage.getItem("pa-hl-ui") || "{}").lockMin) || 480) * 60e3; } catch { return 480 * 60e3; } };
/* açık oturumu uygulama kapanıp açılınca da hatırla: anahtar, tarayıcının dışa çıkarılamayan (non-extractable) bir AES anahtarıyla
   şifrelenip IndexedDB'de durur; süre dolunca ya da "Şimdi kilitle"de silinir. Depoda açık metin anahtar yoktur. */
const idb = () => new Promise((res, rej) => { const r = indexedDB.open("pa-hl", 1); r.onupgradeneeded = () => r.result.createObjectStore("s"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbDo = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction("s", mode); const st = tx.objectStore("s"); const q = fn(st); tx.oncomplete = () => res(q?.result); tx.onerror = () => rej(tx.error); }); };
async function sessSave() { try { if (!MEM) return; const ck = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, ck, new TextEncoder().encode(MEM.key)); await idbDo("readwrite", st => st.put({ ck, iv, ct, addr: MEM.addr, exp: Date.now() + lockMs() }, "sess")); MEM.saved = Date.now(); } catch { } }
async function sessTouch(force) { try { if (!MEM || (!force && Date.now() - (MEM.saved || 0) < 60e3)) return; const v = await idbDo("readonly", st => st.get("sess")); if (v) { v.exp = Date.now() + lockMs(); await idbDo("readwrite", st => st.put(v, "sess")); MEM.saved = Date.now(); } } catch { } }
/* v482: kilit süresi değişince açık oturumun bitişi hemen yeni süreye göre yazılır (eskiden ancak bir sonraki işlemde güncelleniyordu) */
X.lockChanged = () => { if (MEM) { MEM.last = Date.now(); sessTouch(true); } };
async function sessClear() { try { await idbDo("readwrite", st => st.delete("sess")); } catch { } }
X.ready = (async () => { try { const v = await idbDo("readonly", st => st.get("sess")); const a = JSON.parse(localStorage.getItem(AK) || "null");
  if (!v || !a || v.addr !== a.addr || Date.now() > v.exp) { if (v) await sessClear(); return; }
  const k = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: v.iv }, v.ck, v.ct)); MEM = { key: k, addr: a.addr, last: Date.now(), saved: Date.now() }; sessTouch(true); document.dispatchEvent(new Event("hl-lock")); } catch { } })();
const b64 = u => btoa(String.fromCharCode(...u)); const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function kdf(pin, salt) { const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
async function seal(pkey, pin) { const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await kdf(pin, salt), new TextEncoder().encode(pkey))); return { salt: b64(salt), iv: b64(iv), ct: b64(ct) }; }
async function open(enc, pin) { const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(enc.iv) }, await kdf(pin, unb64(enc.salt)), unb64(enc.ct)); return new TextDecoder().decode(pt); }
const raw = () => { try { return JSON.parse(localStorage.getItem(AK) || "null"); } catch { return null; } };
/* dışarıya yalnızca açık bilgiler: hesap, ajan adresi, kilit durumu (anahtar asla) */
X.agent = () => { const a = raw(); return a ? { user: a.user, addr: a.addr, at: a.at, sealed: !!a.enc, unlocked: !!MEM && MEM.addr === a.addr } : null; };
X.lock = () => { MEM = null; sessClear(); document.dispatchEvent(new Event("hl-lock")); };
X.unlock = async pin => {
  const a = raw(); if (!a) throw new Error("Terminal kurulmadı");
  if (!a.enc) { MEM = { key: a.key, addr: a.addr, last: Date.now() }; return true; }
  try { const k = await open(a.enc, pin); fails = 0; sessionStorage.removeItem("pa-hl-f"); MEM = { key: k, addr: a.addr, last: Date.now() }; await sessSave(); document.dispatchEvent(new Event("hl-lock")); return true; }
  catch { fails = (+(sessionStorage.getItem("pa-hl-f") || 0)) + 1; sessionStorage.setItem("pa-hl-f", fails);
    /* v479: kullanıcı isteğiyle 20 deneme (eskiden 10); her yanlışta bekleme artar (en çok 8 sn), son 5 denemede uyarı */
    if (fails >= MAXF) { localStorage.removeItem(AK); sessionStorage.removeItem("pa-hl-f"); throw new Error(`${MAXF} yanlış deneme: işlem anahtarı bu cihazdan silindi. Terminali yeniden kur.`); }
    await new Promise(r => setTimeout(r, Math.min(8000, 400 * 2 ** fails))); throw new Error(`Yanlış PIN (${fails}/${MAXF})` + (MAXF - fails <= 5 ? ` · dikkat: ${MAXF - fails} hakkın kaldı, sonra anahtar bu cihazdan silinir` : "")); }
};
/* eski (şifresiz) kaydı PIN ile şifrele */
X.setPin = async pin => { const a = raw(); if (!a) throw new Error("Terminal kurulmadı"); const k = a.enc ? MEM?.key : a.key; if (!k) throw new Error("Önce kilidi aç");
  if (String(pin).length < 6) throw new Error("PIN/parola en az 6 karakter olmalı");
  localStorage.setItem(AK, JSON.stringify({ user: a.user, addr: a.addr, at: a.at, enc: await seal(k, pin) })); MEM = { key: k, addr: a.addr, last: Date.now() }; await sessSave(); };
X.wallet = async () => {
  const a = raw(); if (!a) throw new Error("Terminal kurulmadı: önce ajan cüzdanı onayla."); await X.ready;
  if (!MEM || MEM.addr !== a.addr || Date.now() - MEM.last > lockMs()) { MEM = null;
    const pin = await (PA.hlAskPin ? PA.hlAskPin(a.enc ? "İşlem için PIN'ini gir" : "Güvenlik için işlem anahtarına bir PIN/parola belirle (en az 6 karakter)", !a.enc) : Promise.resolve(null));
    if (pin == null) throw new Error("İşlem iptal edildi (kilit açılmadı)");
    if (!a.enc) await X.setPin(pin); else await X.unlock(pin); }
  MEM.last = Date.now(); sessTouch(); const E = await X.ethers(); return new E.Wallet(MEM.key);
};
X.setup = async pin => {
  if (!pin || String(pin).length < 6) throw new Error("PIN/parola en az 6 karakter olmalı");
  const E = await X.ethers(); const w = E.Wallet.createRandom(); const n = nonce();
  const action = { type: "approveAgent", signatureChainId: "0x0", hyperliquidChain: "Mainnet", agentAddress: w.address.toLowerCase(), agentName: "Quantico", nonce: n };
  const { sig, user } = await X.signUserWallet("HyperliquidTransaction:ApproveAgent", action);
  await X.post(action, n, sig);
  localStorage.setItem(AK, JSON.stringify({ user, addr: w.address, at: Date.now(), enc: await seal(w.privateKey, pin) }));
  MEM = { key: w.privateKey, addr: w.address, last: Date.now() }; await sessSave();
  return { user, agent: w.address };
};
X.forget = () => { localStorage.removeItem(AK); MEM = null; sessClear(); };
/* Aktarım kodu: Rabby tarayıcısında kurulan terminali başka tarayıcıya (ana ekran uygulaması, Safari, Chrome) taşır.
   Kod yalnızca PIN ile şifreli anahtarı içerir; PIN'siz işe yaramaz. İçe aktarırken PIN ile çözülerek doğrulanır. */
X.exportCode = () => { const a = raw(); if (!a?.enc) throw new Error("Önce terminali kur ve PIN belirle"); return "QNT1." + btoa(JSON.stringify({ u: a.user, a: a.addr, e: a.enc })); };
X.importCode = async (code, pin) => {
  const m = String(code || "").trim().match(/^QNT1\.([A-Za-z0-9+/=]+)$/); if (!m) throw new Error("Geçersiz aktarım kodu");
  let d; try { d = JSON.parse(atob(m[1])); } catch { throw new Error("Aktarım kodu bozuk"); }
  if (!/^0x[0-9a-fA-F]{40}$/.test(d.u || "") || !/^0x[0-9a-fA-F]{40}$/.test(d.a || "") || !d.e?.ct) throw new Error("Aktarım kodu eksik");
  let k; try { k = await open(d.e, pin); } catch { throw new Error("PIN yanlış ya da kod bozuk"); }
  const E = await X.ethers(); if (new E.Wallet(k).address.toLowerCase() !== d.a.toLowerCase()) throw new Error("Kod doğrulanamadı");
  localStorage.setItem(AK, JSON.stringify({ user: d.u.toLowerCase(), addr: d.a, at: Date.now(), enc: d.e })); MEM = { key: k, addr: d.a, last: Date.now() }; await sessSave(); return { user: d.u, agent: d.a };
};
X.hasWallet = () => !!window.ethereum;
setInterval(() => { if (MEM && Date.now() - MEM.last > lockMs()) X.lock(); }, 30e3);
X.lockLeft = () => MEM ? Math.max(0, lockMs() - (Date.now() - MEM.last)) : 0;

/* ---- piyasa bilgisi: varlık numarası, ondalıklar ---- */
let META = null;
X.meta = async () => {
  if (META && Date.now() - META.at < 600e3) return META;
  const dexs = (await X.info({ type: "perpDexs" })) || [];
  const M = { at: Date.now(), coins: {} };
  const list = [["", 0], ...dexs.slice(1).map((d, i) => d && [d.name, 110000 + i * 10000]).filter(Boolean)];
  await Promise.all(list.map(async ([dex, off]) => { const m = await X.info(dex ? { type: "meta", dex } : { type: "meta" }).catch(() => null);
    (m?.universe || []).forEach((u, i) => { M.coins[u.name] = { asset: off + i, sz: u.szDecimals, maxLev: u.maxLeverage, onlyIso: !!u.onlyIsolated || u.marginMode === "strictIsolated" || u.marginMode === "noCross", dex, delisted: u.isDelisted }; }); }));
  return (META = M);
};
X.dexOf = coin => coin.includes(":") ? coin.split(":")[0] : "";
X.mid = async coin => { const d = await X.info(X.dexOf(coin) ? { type: "allMids", dex: X.dexOf(coin) } : { type: "allMids" }); const p = +d[coin]; if (!p) throw new Error(coin + " fiyatı alınamadı"); return p; };
/* fiyat: 5 anlamlı basamak, en fazla (6 - szDecimals) ondalık; miktar: szDecimals'a aşağı yuvarla */
X.px = (p, sz) => { const d = Math.max(0, 6 - sz); const v = +(+p.toPrecision(5)).toFixed(d); return v; };
X.sz = (s, sz) => Math.floor(s * 10 ** sz + 1e-9) / 10 ** sz;
X.wire = x => { let s = (+x).toFixed(8); if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, ""); return s === "-0" ? "0" : s; };

/* ---- işlemler (ajan imzalı) ---- */
X.l1 = async action => { const w = await X.wallet(); const n = nonce(); const sig = await X.signL1(w, action, n); return X.post(action, n, sig); };
X.leverage = async (coin, lev, cross) => { const m = (await X.meta()).coins[coin]; return X.l1({ type: "updateLeverage", asset: m.asset, isCross: !!cross && !m.onlyIso, leverage: Math.round(lev) }); };
/* TP/SL tetik emri. Varsayılan LİMİT: TP tetik fiyatında limit; SL tetiğin slOff kadar ötesinde limit (hızlı harekette dolabilsin).
   Ayar (Emir ayarları → TP/SL emir türü) "Piyasa" ise tetiklenince piyasa emri (%10 koruma bandı). closeBuy: kapanış emri alış mı. */
/* TP/SL emir türü. Hyperliquid tetiği MARK fiyatına göre verir. Varsayılan "mix": TP limit, SL tetiklenince piyasa
   (stop limit, fiyat limit payını hızla geçerse dolmaz ve pozisyon açık kalır). "limit"/"market" yalnızca kullanıcı seçerse (slVer 1). */
const tpslCfg = () => { let u = {}; try { u = JSON.parse(localStorage.getItem("pa-hl-ui") || "{}"); } catch { }
  const mode = u.tpslType === "market" ? "market" : u.tpslType === "limit" && u.slVer >= 1 ? "limit" : "mix";
  return { mode, tpLim: mode !== "market", slLim: mode === "limit", lim: mode !== "market", off: u.slLimOff != null ? +u.slLimOff : 0.003 }; };
X.tpslCfg = tpslCfg;
function trigOrder(m, px, tpsl, closeBuy, size) {
  const c = tpslCfg(); const t = X.px(px, m.sz);
  if (!(tpsl === "sl" ? c.slLim : c.tpLim)) return { a: m.asset, b: closeBuy, p: X.wire(X.px(t * (closeBuy ? 1.1 : 0.9), m.sz)), s: X.wire(size), r: true, t: { trigger: { isMarket: true, triggerPx: X.wire(t), tpsl } } };
  const lp = tpsl === "sl" ? X.px(t * (closeBuy ? 1 + c.off : 1 - c.off), m.sz) : t;
  return { a: m.asset, b: closeBuy, p: X.wire(lp), s: X.wire(size), r: true, t: { trigger: { isMarket: false, triggerPx: X.wire(t), tpsl } } };
}
/* o: { coin, buy, usd? | size?, kind: "market"|"limit", price?, slip(0.01), tp?, sl?, reduce? } */
X.order = async o => {
  const M = await X.meta(); const m = M.coins[o.coin]; if (!m || m.delisted) throw new Error(o.coin + " Hyperliquid'de işlem görmüyor");
  const mid = await X.mid(o.coin); const ref = o.kind === "limit" ? +o.price : mid; if (!(ref > 0)) throw new Error("Geçerli fiyat gir");
  const size = X.sz(o.size || o.usd / ref, m.sz); if (!(size > 0)) throw new Error("Miktar çok küçük");
  const cap = +(JSON.parse(localStorage.getItem("pa-hl-ui") || "{}").maxUsd || 60000); if (!o.reduce && size * ref > cap * 1.001) throw new Error(`Emir üst sınırı ${cap.toLocaleString("tr-TR")} $ (Cüzdanlar → Terminal → Güvenlik'ten değiştir)`);
  const slip = o.slip ?? 0.01;
  const p = o.kind === "limit" ? X.px(o.price, m.sz) : X.px(mid * (o.buy ? 1 + slip : 1 - slip), m.sz);
  const main = { a: m.asset, b: !!o.buy, p: X.wire(p), s: X.wire(size), r: !!o.reduce, t: { limit: { tif: o.kind === "limit" ? (o.tif || "Gtc") : "Ioc" } } };
  const orders = [main]; const trig = (px, tpsl) => trigOrder(m, px, tpsl, !o.buy, size);
  if (o.tp) orders.push(trig(o.tp, "tp")); if (o.sl) orders.push(trig(o.sl, "sl"));
  const res = await X.l1({ type: "order", orders, grouping: orders.length > 1 ? "normalTpsl" : "na" });
  return { res, size, price: p, mid };
};
X.cancel = async (coin, oid) => { const m = (await X.meta()).coins[coin]; return X.l1({ type: "cancel", cancels: [{ a: m.asset, o: oid }] }); };
X.close = async (coin, frac = 1, slip = 0.01) => {
  const st = await X.state(X.agent()?.user); const p = st.positions.find(x => x.coin === coin); if (!p) throw new Error("Açık pozisyon yok");
  const m = (await X.meta()).coins[coin]; const size = X.sz(Math.abs(p.szi) * frac, m.sz) || Math.abs(p.szi);
  return X.order({ coin, buy: p.szi < 0, size, kind: "market", slip, reduce: true });
};
/* pozisyona sonradan TP/SL ekle */
X.tpsl = async (coin, tp, sl) => {
  const st = await X.state(X.agent()?.user); const p = st.positions.find(x => x.coin === coin); if (!p) throw new Error("Açık pozisyon yok");
  const m = (await X.meta()).coins[coin]; const buy = p.szi > 0; const size = Math.abs(p.szi); const orders = [];
  const trig = (px, tpsl) => trigOrder(m, px, tpsl, !buy, size);
  if (tp) orders.push(trig(tp, "tp")); if (sl) orders.push(trig(sl, "sl")); if (!orders.length) throw new Error("TP ya da SL gir");
  return X.l1({ type: "order", orders, grouping: "positionTpsl" });
};
/* pozisyona elle TP/SL (Hyperliquid "TP/SL ekle" gibi; v264). frac 1 = tüm pozisyon (positionTpsl, büyüklük değişse de geçerli),
   daha azı = o miktarda ayrı tetik emirleri. replace: önce yeniler konur, sonra bu coinin aynı türdeki (TP ve/veya SL) eski emirleri iptal edilir. */
X.setTpsl = async (coin, { tp, sl, frac = 1, replace = true } = {}) => {
  const u = X.agent()?.user; if (!u) throw new Error("Terminal kurulmadı"); if (!tp && !sl) throw new Error("TP ya da SL fiyatı gir");
  const m = (await X.meta()).coins[coin]; if (!m) throw new Error(coin + " bulunamadı");
  const st = await X.state(u); const p = st.positions.find(x => x.coin === coin); if (!p) throw new Error("Açık pozisyon yok");
  const oo = await X.info(m.dex ? { type: "frontendOpenOrders", user: u, dex: m.dex } : { type: "frontendOpenOrders", user: u }).catch(() => []);
  const old = (oo || []).filter(o => o.coin === coin && o.isTrigger && o.reduceOnly && (tp && /take profit/i.test(o.orderType || "") || sl && /stop/i.test(o.orderType || ""))).map(o => o.oid);
  const buy = p.szi > 0, big = Math.abs(p.szi);
  if (frac >= 0.999) await X.tpsl(coin, tp || null, sl || null);
  else { const size = X.sz(big * frac, m.sz); if (!(size > 0)) throw new Error("Miktar çok küçük"); const orders = [];
    if (tp) orders.push(trigOrder(m, tp, "tp", !buy, size)); if (sl) orders.push(trigOrder(m, sl, "sl", !buy, size));
    await X.l1({ type: "order", orders, grouping: "na" }); }
  let n = 0; if (replace) for (const oid of old) { try { await X.cancel(coin, oid); n++; } catch { } }
  return { old: old.length, canceled: n };
};
/* tek teminat: tüm DEX'lerde (trade[XYZ], Entropi…) aynı USDC bakiyesi */
X.unify = async () => {
  /* önce işlem anahtarıyla (agentSetAbstraction "u"); borsa reddederse ve tarayıcıda cüzdan varsa ana cüzdan imzasıyla (userSetAbstraction "unifiedAccount") */
  try { return await X.l1({ type: "agentSetAbstraction", abstraction: "u" }); }
  catch (e) {
    if (!window.ethereum) throw new Error(`Borsa işlem anahtarıyla değiştirmeye izin vermedi (${e.message || e}). Ana cüzdan imzası gerekiyor: uygulamayı Rabby/MetaMask tarayıcısında aç ya da Hyperliquid sitesinde Portfolio → Transfer ile USDC'yi Spot → Perps aktar.`);
    const n = Date.now(); const [addr] = await window.ethereum.request({ method: "eth_requestAccounts" });
    const action = { type: "userSetAbstraction", signatureChainId: "0x0", hyperliquidChain: "Mainnet", user: addr.toLowerCase(), abstraction: "unifiedAccount", nonce: n };
    const { sig } = await X.signUserWallet("HyperliquidTransaction:UserSetAbstraction", action); return X.post(action, n, sig);
  }
};

/* ---- hesap durumu (tüm DEX'ler) ---- */
X.isUni = ab => /unified|portfolio|^[up]$/i.test(typeof ab === "string" ? ab : JSON.stringify(ab || ""));
X.sums = st => { const u = !!st.unified; return { ...st, equity: u ? st.usdcSpot : st.eq + st.usdcSpot, total: u ? (st.spotVal || 0) : st.eq + (st.spotVal || 0) }; };
X.state = async user => {
  if (!user) throw new Error("Hesap yok");
  const dexs = await X.dexList();
  const [main, spot, ...others] = await Promise.all([X.info({ type: "clearinghouseState", user }), X.info({ type: "spotClearinghouseState", user }).catch(() => null),
    ...dexs.map(d => X.info({ type: "clearinghouseState", user, dex: d }).catch(() => null))]);   // ağırlık 2'şer
  if (!ABS[user] || Date.now() - ABS[user].at > 600e3) ABS[user] = { at: Date.now(), v: await X.info({ type: "userAbstraction", user }).catch(() => ABS[user]?.v ?? null) };
  const all = [["", main], ...dexs.map((d, i) => [d, others[i]])];
  const positions = []; let eq = 0, avail = 0, ntl = 0;
  for (const [dex, s] of all) { if (!s) continue; eq += +(s.marginSummary?.accountValue || 0); avail += +(s.withdrawable || 0); ntl += +(s.marginSummary?.totalNtlPos || 0);
    for (const ap of s.assetPositions || []) { const p = ap.position; positions.push({ dex, coin: p.coin, szi: +p.szi, entry: +p.entryPx, upnl: +p.unrealizedPnl, liq: p.liquidationPx ? +p.liquidationPx : null, lev: p.leverage?.value, ntl: +p.positionValue, roe: +p.returnOnEquity, fund: +(p.cumFunding?.sinceOpen || 0) }); } }
  const usdcSpot = +((spot?.balances || []).find(b => b.coin === "USDC")?.total || 0);
  const spotList = await X.spotValue(spot); const spotVal = spotList.reduce((a, b) => a + b.usd, 0);
  /* açık emirler (ağırlık 20): yalnızca bakiyesi ya da pozisyonu olan DEX'ler */
  const active = all.filter(([d, s]) => s && (d === "" || +(s.marginSummary?.accountValue || 0) > 0.01 || (s.assetPositions || []).length)).map(([d]) => d);
  const oo = (await Promise.all(active.map(d => X.info(d ? { type: "frontendOpenOrders", user, dex: d } : { type: "frontendOpenOrders", user }).catch(() => [])))).flat();
  /* tek teminat (unified/portfolio): perp hesap değeri spot USDC'nin bir parçasıdır (aynı para; ölçüm 2026-12-08: pozisyon yokken perp 0, varken perp ≈ spot USDC'nin teminat kısmı).
     Toplam = yalnızca spot; ayrı modda perp + spot. equity = işlem teminatı (USDC), total = hesap değeri (spot tokenlar dahil). */
  const unified = X.isUni(ABS[user]?.v);
  return { eq, avail, ntl, usdcSpot, spotVal, spotList, unified, equity: unified ? usdcSpot : eq + usdcSpot, total: unified ? spotVal : eq + spotVal, positions, orders: oo, abstraction: ABS[user]?.v, perDex: Object.fromEntries(all.filter(([, s]) => s).map(([d, s]) => [d || "hl", +(s.marginSummary?.accountValue || 0)])) };
};

/* spot bakiyeleri dolar değeriyle (USDC/stabil = 1, diğerleri Hyperliquid orta fiyatı ya da maliyet) */
let MIDS = { at: 0, d: {} };
X.spotValue = async spot => {
  const B = (spot?.balances || []).filter(b => +b.total > 0); if (!B.length) return [];
  if (Date.now() - MIDS.at > 30e3) { try { MIDS = { at: Date.now(), d: await X.info({ type: "allMids" }) }; } catch { } }
  return B.map(b => { const t = +b.total; const st = /^(USDC|USDT0?|USDH|USDE|FDUSD)$/i.test(b.coin); const m = +MIDS.d[b.coin] || +MIDS.d["U" + b.coin] || 0;
    return { coin: b.coin, total: t, usd: st ? t : m ? t * m : +(b.entryNtl || 0) }; });
};
/* hızlı hesap özeti (tarama ve tanılama için) */
X.quick = async user => {
  const r = { user, perp: 0, xyz: 0, io: 0, spot: [], spotVal: 0, total: 0, err: null };
  try { const [p, sp, x, io] = await Promise.all([X.info({ type: "clearinghouseState", user }), X.info({ type: "spotClearinghouseState", user }),
      X.info({ type: "clearinghouseState", user, dex: "xyz" }).catch(() => null), X.info({ type: "clearinghouseState", user, dex: "io" }).catch(() => null)]);
    r.perp = +(p?.marginSummary?.accountValue || 0); r.xyz = +(x?.marginSummary?.accountValue || 0); r.io = +(io?.marginSummary?.accountValue || 0);
    r.spot = await X.spotValue(sp); r.spotVal = r.spot.reduce((a, b) => a + b.usd, 0);
    r.unified = X.isUni(await X.info({ type: "userAbstraction", user }).catch(() => null)); r.total = r.unified ? r.spotVal : r.perp + r.xyz + r.io + r.spotVal;
  } catch (e) { r.err = String(e.message || e); }
  return r;
};

/* ---- yatırma / çekme / transfer (ana cüzdan) ---- */
X.deposit = async amount => {
  if (!(amount >= 6)) throw new Error("En az 6 USDC yatır (5 USDC altı köprüde kaybolur).");
  const eth = window.ethereum; if (!eth) throw new Error("Cüzdan bulunamadı");
  const [from] = await eth.request({ method: "eth_requestAccounts" });
  try { await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0xa4b1" }] }); } catch (e) { throw new Error("Cüzdanı Arbitrum ağına geçir: " + (e.message || e)); }
  const amt = BigInt(Math.round(amount * 1e6)); const data = "0xa9059cbb" + BRIDGE.slice(2).padStart(64, "0") + amt.toString(16).padStart(64, "0");
  return eth.request({ method: "eth_sendTransaction", params: [{ from, to: USDC_ARB, data, value: "0x0" }] });
};
X.withdraw = async (amount, destination) => {
  const n = Date.now(); const action = { type: "withdraw3", signatureChainId: "0x0", hyperliquidChain: "Mainnet", destination: destination.toLowerCase(), amount: X.wire(amount), time: n };
  const { sig, user } = await X.signUserWallet("HyperliquidTransaction:Withdraw", action);
  if (destination.toLowerCase() !== user) throw new Error("Çekim yalnızca bağlı cüzdanın kendi adresine yapılabilir.");
  return X.post(action, n, sig);
};
X.sendAsset = async (fromDex, toDex, amount) => {
  const n = Date.now(); const eth = window.ethereum; const [addr] = await eth.request({ method: "eth_requestAccounts" });
  const action = { type: "sendAsset", signatureChainId: "0x0", hyperliquidChain: "Mainnet", destination: addr.toLowerCase(), sourceDex: fromDex, destinationDex: toDex, token: "USDC", amount: X.wire(amount), fromSubAccount: "", nonce: n };
  const { sig } = await X.signUserWallet("HyperliquidTransaction:SendAsset", action); return X.post(action, n, sig);
};
/* ---- eski stop limit emirlerini piyasa stopuna çevir (v262) ----
   Aynı tetik fiyatı ve miktar; önce yeni piyasa stopu konur, sonra eski emir iptal edilir (pozisyon hiç stopsuz kalmaz).
   Eski stop limit elle iptal edildiyse (son 3 gün, pozisyon hâlâ açık ve stopsuz) aynı tetik fiyatıyla piyasa stopu olarak geri kurulur.
   Her eski emir bir kez işlenir (pa-hl-slfix, yalnızca cihazda). "İkisi limit" seçiliyse hiçbir şey yapmaz. */
const FXK = "pa-hl-slfix"; let FX_RUN = false;
X.fixStops = async () => {
  const ag = X.agent(); if (FX_RUN || !ag?.unlocked || !ag.user || X.lockLeft() < 60e3 || tpslCfg().mode === "limit" || X.busy()) return null;
  FX_RUN = true; let done = {}; try { done = JSON.parse(localStorage.getItem(FXK) || "{}"); } catch { }
  const save = () => { const k = Object.keys(done); if (k.length > 300) k.slice(0, k.length - 300).forEach(x => delete done[x]); try { localStorage.setItem(FXK, JSON.stringify(done)); } catch { } };
  const out = { conv: 0, back: 0, err: [] };
  try {
    const st = await X.state(ag.user); const M = await X.meta(); const mids = await X.info({ type: "allMids" }).catch(() => ({}));
    const pos = {}; st.positions.forEach(p => { if (p.szi) pos[p.coin] = p; });
    const oldSl = o => o && o.isTrigger && o.reduceOnly && /^stop limit$/i.test(o.orderType || "") && +o.triggerPx > 0;
    const hasSl = c => (st.orders || []).some(o => o.coin === c && o.isTrigger && /^stop/i.test(o.orderType || ""));
    const mkt = (o, size) => { const m = M.coins[o.coin]; const b = o.side === "B"; const t = +o.triggerPx;
      return { a: m.asset, b, p: X.wire(X.px(t * (b ? 1.1 : 0.9), m.sz)), s: X.wire(X.sz(size, m.sz)), r: true, t: { trigger: { isMarket: true, triggerPx: X.wire(t), tpsl: "sl" } } }; };
    /* pozisyonu kapatan yönde mi: long → satış (A), short → alış (B) */
    const fits = (o, p) => p && M.coins[o.coin] && (p.szi > 0 ? o.side === "A" : o.side === "B");
    const sizeOf = (o, p) => o.isPositionTpsl || !(+o.sz > 0) ? Math.abs(p.szi) : Math.min(+o.sz, Math.abs(p.szi));
    /* 1) borsada duran stop limitler */
    for (const o of (st.orders || []).filter(oldSl)) {
      const p = pos[o.coin]; if (!fits(o, p) || done[o.oid]) continue;
      try { await X.l1({ type: "order", orders: [mkt(o, sizeOf(o, p))], grouping: o.isPositionTpsl ? "positionTpsl" : "na" });
        done[o.oid] = Date.now(); save();
        try { await X.cancel(o.coin, o.oid); } catch (e) { if (!/cancel|filled|never placed/i.test(String(e.message || e))) out.err.push(o.coin + ": eski emir iptal edilemedi (" + (e.message || e) + ")"); }
        out.conv++; }
      catch (e) { out.err.push(o.coin + ": " + (e.message || e)); }
    }
    /* 2) elle iptal edilmiş stop limitler: aynı fiyatla geri kur */
    const H = await X.info({ type: "historicalOrders", user: ag.user }).catch(() => []);
    const lim = Date.now() - 3 * 864e5, best = {};
    for (const h of H || []) { const o = h.order || h; const ts = +(h.statusTimestamp || o.timestamp || 0);
      if (h.status !== "canceled" || ts < lim || !oldSl(o) || done[o.oid]) continue;
      if (!best[o.coin] || ts > best[o.coin].ts) best[o.coin] = { o, ts }; }
    for (const c in best) { const { o } = best[c]; const p = pos[c]; if (!fits(o, p) || hasSl(c)) continue;
      const mid = +mids[c] || 0, t = +o.triggerPx;
      if (mid && (p.szi > 0 ? t >= mid : t <= mid)) { done[o.oid] = Date.now(); save(); out.err.push(c + ": eski stop fiyatı geçilmiş, geri kurulmadı"); continue; }
      try { await X.l1({ type: "order", orders: [mkt(o, sizeOf(o, p))], grouping: o.isPositionTpsl ? "positionTpsl" : "na" }); done[o.oid] = Date.now(); save(); out.back++; }
      catch (e) { out.err.push(c + ": " + (e.message || e)); }
    }
  } catch (e) { if (!/HL_BUSY/.test(String(e.message || e))) out.err.push(String(e.message || e)); }
  finally { FX_RUN = false; }
  X.fixLast = { at: Date.now(), ...out };
  if (out.conv || out.back) { const m = [out.conv && `${out.conv} stop limit emri piyasa stopuna çevrildi`, out.back && `${out.back} iptal edilmiş stop aynı fiyatla piyasa stopu olarak geri kuruldu`].filter(Boolean).join(", ") + " (tetik fiyatları aynı).";
    PA.toast?.(m); try { PA.notify?.("Stoplar güncellendi", m); } catch { } }
  if (out.err.length) console.warn("fixStops", out.err.length + " hata");
  return out;
};
setTimeout(() => { X.fixStops(); setInterval(() => X.fixStops(), 120e3); }, 15e3);
})();
