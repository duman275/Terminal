/* Rialto (Robinhood Chain spot DEX): zincirden swap hacmi. Airdroplar sekmesinde kart.
   Kaynak: Rialto yönlendirici sözleşmelerinin Swap olayı (topic1 gönderen, topic2 alıcı, topic3 giren token;
   veri: çıkan token, giren miktar, çıkan miktar). Rialto sıralama/istatistik API'si Rialto'nun kendi anahtarını
   istediği için kullanılmaz. Cüzdanlar ve tarama kaydı yalnızca bu cihazda (localStorage). */
(() => {
const { $, esc, S } = PA;
const RPC = ["https://rpc.mainnet.chain.robinhood.com"];
const SIG = "0x9a989e5e46c6033afc8355005be1837c4f1d05a2a79acb3d63f7d371d74698f7";
const ROUTERS0 = ["0xc94135b63772b91d79d0a2daab2a8801f32359bd", "0xb63cecf4aa3f0e31bd58496b2487e9ce3521b8b3", "0x9b86f2a57c693d7c3013992cb4d858f4c3dd32f0", "0xf90ee4b4f069bc5ccd6b97fc7005ee735983a7db"];
const REG = "0x71a120cbbf3ce7cd910a3c50ff77afc62735687e";
const ETH = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", WETH = "0x0bd7d308f8e1639fab988df18a8011f41eacad73", USDG = "0x5fc5360d0400a0fd4f2af552add042d716f1d168";
const BT = 0.111, SPAN = 10_000_000, KEEP = 35 * 86400e3, FIRST_DAYS = 30, REF = 10000;
const KS = "pa-rialto-scan", KW = "pa-rialto-w";
const ld = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
let st = ld(KS, {}); if (st.v !== 1) st = { v: 1, w: {} };
const R = { tok: null, tokAt: 0, routers: null, routAt: 0, busy: false, err: "", at: 0, head: 0 };

const post = async body => { let last; for (const u of RPC) { const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 15000);
  try { const r = await fetch(u, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ac.signal });
    if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); } catch (e) { last = e; } finally { clearTimeout(t); } } throw last; };
const rpc = async (m, p) => { const d = await post({ jsonrpc: "2.0", id: 1, method: m, params: p }); if (d.error) throw new Error(d.error.message); return d.result; };
const batch = async calls => { const out = []; for (let i = 0; i < calls.length; i += 40) {
  const r = await post(calls.slice(i, i + 40).map((c, k) => ({ jsonrpc: "2.0", id: k, method: c[0], params: c[1] })));
  const part = new Array(Math.min(40, calls.length - i)).fill(null); if (Array.isArray(r)) for (const x of r) part[x.id] = x.result ?? null; out.push(...part); } return out; };
const big = h => { try { return BigInt(h && h !== "0x" ? h : "0x0"); } catch { return 0n; } };
const num = (h, dec) => Number(big(h)) / 10 ** dec;
const word = (d, i) => "0x" + d.slice(2 + i * 64, 2 + (i + 1) * 64);
const adr = w => ("0x" + w.slice(-40)).toLowerCase();

/* cüzdanlar: Cüzdanlar sekmesindeki EVM adresleri + Metric cüzdanları + burada eklenenler */
const wallets = () => { const m = new Map();
  for (const w of S.wallets || []) { const a = String(w.address || "").trim().toLowerCase(); if (/^0x[0-9a-f]{40}$/.test(a) && (w.type === "evm" || !w.type)) m.set(a, w.label || w.name || ""); }
  for (const w of S.metric?.wallets || []) { const a = String(w.address || "").toLowerCase(); if (/^0x[0-9a-f]{40}$/.test(a) && !m.has(a)) m.set(a, w.label || ""); }
  for (const a of ld(KW, [])) if (!m.has(a)) m.set(a, "Rialto");
  return [...m].map(([address, label]) => ({ address, label })); };
const short = a => a.slice(0, 6) + "…" + a.slice(-4);

/* tokenlar: Rialto herkese açık listesi (CORS açık) + Metric fiyatları */
async function tokens() { if (R.tok && Date.now() - R.tokAt < 30 * 60e3) return R.tok; const t = {};
  try { const d = await PA.getJSON("https://rialto-trade-api.rialto.xyz/tokens"); const L = Array.isArray(d) ? d : d.tokens || d.data || [];
    for (const x of L) { const a = String(x.address || "").toLowerCase(); if (!a) continue;
      t[a] = { sym: x.symbol, dec: +x.decimals || 18, stable: /^stable/i.test(x.type || ""), px: +(x.price_usd ?? x.priceUsd ?? x.price) || null }; }
    R.listN = L.length; } catch { }
  try { const mt = await PA.metricTokens?.(4663) || {}; for (const [a, v] of Object.entries(mt)) { t[a] = t[a] || { sym: v.sym, dec: v.dec }; if (v.px && !t[a].px) t[a].px = v.px; } } catch { }
  t[USDG] = Object.assign(t[USDG] || {}, { sym: "USDG", dec: 6, stable: true }); t[WETH] = Object.assign(t[WETH] || {}, { sym: "WETH", dec: 18 });
  t[ETH] = { sym: "ETH", dec: 18 }; R.tok = t; R.tokAt = Date.now(); return t; }
const ethPx = () => PA.spotOf?.("ETH") || R.tok?.[WETH]?.px || null;
function usd(tok, amt) { const t = R.tok?.[tok] || {}; const v = num(amt, t.dec ?? 18);
  if (t.stable) return { v, k: 3 }; if (tok === ETH || tok === WETH) { const p = ethPx(); return p ? { v: v * p, k: 2 } : null; }
  return t.px ? { v: v * t.px, k: 1 } : null; }
/* işlem değeri: önce stabil taraf, sonra ETH, sonra fiyatı bilinen taraf */
const val = s => { const a = usd(s.ti, s.ai), b = usd(s.to, s.ao); const best = [a, b].filter(Boolean).sort((x, y) => y.k - x.k)[0]; return best ? best.v : 0; };
const sym = a => a === ETH ? "ETH" : R.tok?.[a]?.sym || short(a);

/* aktif yönlendiriciler: sabit liste + kayıt defterinde özellik 2 ve 3 (gasless) */
async function routers() { if (R.routers && Date.now() - R.routAt < 6 * 3600e3) return R.routers; const s = new Set(ROUTERS0);
  for (const f of [2, 3]) try { const r = await rpc("eth_call", [{ to: REG, data: "0x6352211e" + f.toString(16).padStart(64, "0") }, "latest"]); const a = adr(r); if (!/^0x0{40}$/.test(a)) s.add(a); } catch { }
  R.routers = [...s]; R.routAt = Date.now(); return R.routers; }

async function scanOne(a, head, rs) { const pad = "0x" + "0".repeat(24) + a.slice(2); const e = st.w[a] = st.w[a] || { last: 0, sw: [] };
  let from = e.last ? e.last + 1 : Math.max(0, head - Math.floor(FIRST_DAYS * 86400 / BT)); if (from > head) return;
  const got = new Map();
  /* kısa aralıkta (≤100 bin blok, ~3 sa) tüm yönlendiriciler tek istekte; uzun aralıkta yönlendirici başına 10 Mn blok */
  const groups = head - from < 99000 ? [rs] : rs;
  for (const r of groups) for (let b = from; b <= head; b += SPAN) { const to = Math.min(head, b + SPAN - 1);
    for (const topics of [[SIG, pad], [SIG, null, pad]]) { const L = await rpc("eth_getLogs", [{ address: r, fromBlock: "0x" + b.toString(16), toBlock: "0x" + to.toString(16), topics }]);
      for (const l of L || []) got.set(l.transactionHash + ":" + l.logIndex, l); } }
  const have = new Set(e.sw.map(s => s.h + ":" + s.i)); const neu = [];
  for (const [k, l] of got) { if (have.has(k)) continue;
    neu.push({ h: l.transactionHash, i: l.logIndex, b: parseInt(l.blockNumber, 16), ti: adr(l.topics[3]), to: adr(word(l.data, 0)), ai: word(l.data, 1), ao: word(l.data, 2), gas: adr(l.topics[1]) !== a }); }
  if (neu.length) { const bl = [...new Set(neu.map(s => s.b))]; let ts = [];
    try { ts = await batch(bl.map(b => ["eth_getBlockByNumber", ["0x" + b.toString(16), false]])); } catch { }
    const tm = new Map(bl.map((b, i) => [b, ts[i]?.timestamp ? parseInt(ts[i].timestamp, 16) * 1000 : 0]));
    for (const s of neu) s.t = tm.get(s.b) || (R.headT ? R.headT - (head - s.b) * BT * 1000 : Date.now() - (head - s.b) * BT * 1000);
    e.sw.push(...neu); e.sw.sort((x, y) => y.b - x.b || y.i - x.i); }
  e.sw = e.sw.filter(s => Date.now() - s.t < KEEP); e.last = head; }

async function scan(force) { if (R.busy) return; R.busy = true;
  try { await tokens(); const rs = await routers(); const hb = await rpc("eth_getBlockByNumber", ["latest", false]);
    const head = parseInt(hb.number, 16); R.head = head; R.headT = parseInt(hb.timestamp, 16) * 1000;
    const W = wallets(); for (const w of W) { if (force) delete st.w[w.address]; await scanOne(w.address, head, rs); }
    for (const a of Object.keys(st.w)) if (!W.some(w => w.address === a)) delete st.w[a];
    st.rs = rs.length; sv(KS, st); R.err = ""; R.at = Date.now(); }
  catch (e) { R.err = String(e.message || e).slice(0, 140); }
  R.busy = false; draw(); }

const fmt = t => new Date(t).toLocaleString("tr-TR", { timeZone: "UTC", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const ago = t => { const s = (Date.now() - t) / 1000; return s < 90 ? Math.round(s) + " sn" : s < 5400 ? Math.round(s / 60) + " dk" : s < 172800 ? Math.round(s / 3600) + " sa" : Math.round(s / 86400) + " g"; };
const dot = age => `<span class="livedot${age == null || age > 300 ? " off" : age > 120 ? " warn" : ""}"></span>`;
function sums(sw) { const n = Date.now(), o = { d1: 0, d7: 0, d30: 0, c1: 0, c7: 0, c30: 0, today: 0, last: 0 };
  const t0 = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
  for (const s of sw) { const v = val(s), age = n - s.t; o.last = Math.max(o.last, s.t); if (s.t >= t0) o.today += v;
    if (age < 86400e3) { o.d1 += v; o.c1++; } if (age < 7 * 86400e3) { o.d7 += v; o.c7++; } if (age < 30 * 86400e3) { o.d30 += v; o.c30++; } } return o; }

function draw() { const box = $("#rialtoBox"); if (!box) return;
  const W = wallets(); const all = W.flatMap(w => (st.w[w.address]?.sw || []).map(s => Object.assign({ w: w.address }, s)));
  const T = sums(all); const age = R.at ? (Date.now() - R.at) / 1000 : null;
  const days = []; for (let k = 13; k >= 0; k--) { const d0 = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() - k); days.push({ d0, v: 0, c: 0 }); }
  for (const s of all) { const d = days.find(x => s.t >= x.d0 && s.t < x.d0 + 86400e3); if (d) { d.v += val(s); d.c++; } }
  const mx = Math.max(1, ...days.map(d => d.v)); const refPct = Math.min(100, T.d30 / REF * 100);
  box.innerHTML = `<div class="flex"><div><h2 style="margin:0">${dot(age)}Rialto · Robinhood Chain</h2><div class="sub">Puan sistemi yok; yalnızca swap hacmi. Hacim zincirden, Rialto yönlendiricisinin swap kayıtlarından (${st.rs || 4} sözleşme) hesaplanır. Saatler UTC.</div></div>
    <span><button class="btn sm" data-rl="scan">${R.busy ? "Taranıyor…" : "Yenile"}</button> <a class="btn sm" href="https://app.rialto.xyz/leaderboard" target="_blank" rel="noopener">Sıralama ↗</a></span></div>
    ${R.err ? `<p class="neg sub">Zincir okunamadı: ${esc(R.err)} · 1 dk sonra yeniden denenecek</p>` : ""}
    ${!W.length ? '<p class="sub mt">EVM cüzdanı yok. Aşağıdan ekle ya da Cüzdanlar sekmesine EVM adresini gir.</p>' : `
    <div class="grid g4 mt">
      <div class="stat"><div class="k">Bugün (UTC)</div><div class="v sm">${PA.usd(T.today)}</div><div class="d">son 24 sa ${PA.usd(T.d1)} · ${T.c1} swap</div></div>
      <div class="stat"><div class="k">7 gün</div><div class="v sm">${PA.usd(T.d7)}</div><div class="d">${T.c7} swap</div></div>
      <div class="stat"><div class="k">30 gün</div><div class="v sm">${PA.usd(T.d30)}</div><div class="d">${T.c30} swap</div></div>
      <div class="stat"><div class="k">Son swap</div><div class="v sm">${T.last ? ago(T.last) + " önce" : "—"}</div><div class="d">${T.last ? fmt(T.last) + " UTC" : "30 günde yok"}</div></div></div>
    <div class="mt"><div class="sub">Referans ücret payı eşiği (10.000 $ hacim): ${PA.usd(T.d30)} / ${PA.usd(REF)} · %${refPct.toFixed(1)} <span class="sub">(son 30 gün; daha eski hacim taranmaz)</span></div>
      <div style="height:8px;border-radius:4px;background:var(--line,#8883);overflow:hidden;margin-top:4px"><div style="height:100%;width:${refPct}%;background:#22c55e"></div></div></div>
    <div class="scroll mt"><table><tr><th>Cüzdan</th><th class="r">24 sa</th><th class="r">7 gün</th><th class="r">30 gün</th><th class="r">Swap (30 g)</th><th class="r">Son swap</th></tr>
      ${W.map(w => { const o = sums(st.w[w.address]?.sw || []); return `<tr><td>${esc(w.label ? w.label + " · " : "")}<span class="mono">${short(w.address)}</span></td><td class="r">${PA.usd(o.d1)}</td><td class="r">${PA.usd(o.d7)}</td><td class="r"><b>${PA.usd(o.d30)}</b></td><td class="r">${o.c30}</td><td class="r">${o.last ? ago(o.last) : st.w[w.address] ? "yok" : "taranıyor"}</td></tr>`; }).join("")}</table></div>
    <h3 class="mt">Gün gün (UTC, son 14 gün)</h3>
    <div style="display:flex;align-items:flex-end;gap:3px;height:70px">${days.map(d => `<div title="${new Date(d.d0).toISOString().slice(5, 10)}: ${PA.usd(d.v)} · ${d.c} swap" style="flex:1;background:${d.v ? "#6366f1" : "var(--line,#8883)"};height:${Math.max(3, d.v / mx * 100)}%;border-radius:2px"></div>`).join("")}</div>
    <div class="flex sub"><span>${new Date(days[0].d0).toISOString().slice(5, 10)}</span><span>bugün</span></div>
    ${all.length ? `<h3 class="mt">Son swaplar</h3><div class="scroll"><table><tr><th>Zaman (UTC)</th><th>Cüzdan</th><th>Swap</th><th class="r">Tutar</th></tr>
      ${all.sort((x, y) => y.t - x.t).slice(0, 15).map(s => `<tr${Date.now() - s.t < 600e3 ? ' class="hl"' : ""}><td>${fmt(s.t)}</td><td class="mono">${short(s.w)}</td><td>${esc(sym(s.ti))} → ${esc(sym(s.to))}${s.gas ? ' <span class="pill">gasless</span>' : ""}</td><td class="r">${PA.usd(val(s))}</td></tr>`).join("")}</table></div>` : ""}
    <p class="sub mt"><b>Sıralamada neden görünmüyorum?</b> Rialto sıralaması yalnızca <b>Rialto uygulamasından</b> (app.rialto.xyz) yapılan swapları sayar. Metric'in kendi arayüzünden ya da başka bir yönlendiriciden yapılan swaplar aynı havuzlardan geçse bile Rialto hacmine girmez. Sıralama dönemlik (günlük/haftalık) ve ilk sıralar yüksek hacim ister. Rialto'nun sıralama verisi yalnızca kendi anahtarıyla okunabildiği için burada sıra numarası yok; hacim zincirden birebir hesaplanır.</p>`}
    <div class="flex mt" style="gap:6px"><input id="rlAdd" placeholder="Rialto için EVM adresi ekle (0x…)" style="flex:1"><button class="btn sm" data-rl="add">Ekle</button></div>
    ${ld(KW, []).length ? `<div class="sub">Burada eklenenler: ${ld(KW, []).map(a => `<span class="mono">${short(a)}</span> <button class="btn sm" data-rldel="${a}">×</button>`).join(" ")}</div>` : ""}
    <p class="sub">${R.listN ? `Rialto'da ${R.listN} token listeleniyor. ` : ""}Adresler yalnızca bu cihazda tutulur.${age != null ? ` Son tarama ${Math.round(age)} sn önce.` : ""}</p>`; }

document.addEventListener("click", e => { const b = e.target.closest("[data-rl],[data-rldel]"); if (!b || !$("#rialtoBox")?.contains(b)) return;
  if (b.dataset.rldel) { sv(KW, ld(KW, []).filter(a => a !== b.dataset.rldel)); draw(); return; }
  if (b.dataset.rl === "scan") scan(false);
  if (b.dataset.rl === "add") { const a = ($("#rlAdd").value || "").trim().toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(a)) { PA.toast("Geçerli bir EVM adresi gir (0x + 40 karakter)"); return; }
    const L = ld(KW, []); if (!L.includes(a)) L.push(a); sv(KW, L); $("#rlAdd").value = ""; scan(false); } });

/* yalnızca Airdroplar sekmesi açıkken: 30 sn'de bir yeni bloklar, 5 sn'de bir yeniden çizim */
PA.renderRialto = () => { draw(); if (!R.at || Date.now() - R.at > 25e3) scan(false); };
setInterval(() => { if (PA.curTab?.() !== "airdrop" || document.hidden || !$("#rialtoBox")) return; if (Date.now() - R.at > 30e3) scan(false); else draw(); }, 5000);
})();
