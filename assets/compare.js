/* Cybernetic – Karşılaştır sekmesi: kullanıcının seçtiği coinleri (en fazla 10) tek grafikte % değişimle ve ayrı ayrı fiyat grafikleriyle gösterir.
   Kaynak: Hyperliquid (ana perp'ler + yan borsalar, ör. para:VAR); orada yoksa OKX spot (COIN-USDT).
   Canlı: Hyperliquid WebSocket allMids (ana + gereken yan borsalar), OKX için 3 sn'de bir ticker. Bağlantı yalnızca sekme açıkken; çıkınca 60 sn sonra kapanır.
   Mumlar: aralığa göre 5 dk / 1 sa / 4 sa / 1 g, dakikada bir yenilenir. Çizim en fazla 1,5 sn'de bir. Seçim yalnızca bu cihazda (pa-cmp). */
"use strict";
(() => {
const { $, esc } = PA;
const HL = "https://api.hyperliquid.xyz/info", WSU = "wss://api.hyperliquid.xyz/ws", OKX = "https://www.okx.com/api/v5/market";
const KEY = "pa-cmp", MAX = 10;
const COLS = ["#f59e0b", "#6366f1", "#14b8a6", "#ec4899", "#22c55e", "#ef4444", "#0ea5e9", "#a855f7", "#eab308", "#64748b"];
const TF = { "1g": { iv: "5m", ok: "5m", ms: 300e3, d: 1, n: "1 gün" }, "1h": { iv: "1h", ok: "1H", ms: 3600e3, d: 7, n: "1 hafta" }, "1a": { iv: "4h", ok: "4H", ms: 4 * 3600e3, d: 30, n: "1 ay" },
  "3a": { iv: "1d", ok: "1D", ms: 864e5, d: 90, n: "3 ay" }, "1y": { iv: "1d", ok: "1D", ms: 864e5, d: 365, n: "1 yıl" } };
const PRESETS = [["Majörler", ["BTC", "ETH", "SOL", "HYPE"]], ["HYPE · LIT · VAR", ["HYPE", "LIT", "VAR"]], ["L1'ler", ["ETH", "SOL", "AVAX", "SUI", "APT"]], ["Memeler", ["DOGE", "PEPE", "WIF", "BONK"]]];

const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || "{}"); return { coins: Array.isArray(s.coins) && s.coins.length ? s.coins.slice(0, MAX) : ["BTC", "ETH", "SOL", "HYPE"], tf: TF[s.tf] ? s.tf : "1h" }; } catch { return { coins: ["BTC", "ETH", "SOL", "HYPE"], tf: "1h" }; } };
const C = Object.assign(load(), { res: {}, cd: {}, cdAt: {}, px: {}, pxAt: {}, prev: {}, prevAt: 0, main: null, dex: {}, dexAt: 0, ws: null, subs: new Set(), bboAt: {}, shown: {}, fc: {}, fails: 0, away: 0, dirty: false, lastDraw: 0, err: {} });
PA.cmp = C;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ coins: C.coins, tf: C.tf })); } catch { } };
const post = b => fetch(HL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b), signal: AbortSignal.timeout(10000) }).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
const getj = u => fetch(u, { signal: AbortSignal.timeout(10000) }).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
const on = () => PA.curTab?.() === "kars" && !document.hidden;
const sig = v => { if (v == null || !isFinite(v)) return "—"; const d = Math.max(0, Math.min(8, 4 - Math.floor(Math.log10(Math.abs(v) || 1)))); return v.toLocaleString("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d }); };
const pc = v => v == null || !isFinite(v) ? "—" : PA.pct(v);
const cls = v => v == null ? "" : v >= 0 ? "good" : "bad";
const col = s => COLS[C.coins.indexOf(s) % COLS.length];
const clean = s => String(s || "").trim().toUpperCase().replace(/[-/ ]?(USDT|USDC|USD|PERP)$/i, "").replace(/[^A-Z0-9:]/g, "").slice(0, 20);

/* Hyperliquid listeleri: ana perp'ler (saatte bir) + yan borsalar (ör. para:VAR) */
async function lists() {
  if (C.main && Date.now() - C.dexAt < 3600e3) return;
  try { const [meta, ctx] = await post({ type: "metaAndAssetCtxs" }); C.main = new Set(meta.universe.filter(u => !u.isDelisted).map(u => u.name));
    meta.universe.forEach((u, i) => { C.prev[u.name] = +ctx[i].prevDayPx; if (!C.px[u.name]) C.px[u.name] = +ctx[i].midPx || +ctx[i].markPx; });
    const dexs = (await post({ type: "perpDexs" }) || []).filter(Boolean).map(d => d.name).slice(0, 12);
    await Promise.all(dexs.map(async dx => { try { const [m, cx] = await post({ type: "metaAndAssetCtxs", dex: dx });
      m.universe.forEach((u, i) => { if (u.isDelisted) return; const nm = u.name.includes(":") ? u.name : dx + ":" + u.name; const b = nm.split(":")[1];
        if (!C.dex[b] || dx === "para") C.dex[b] = nm; C.prev[nm] = +cx[i].prevDayPx; if (!C.px[nm]) C.px[nm] = +cx[i].midPx || +cx[i].markPx; }); } catch { } }));
    C.dexAt = C.prevAt = Date.now();
  } catch { C.dexAt = Date.now() - 3540e3; }
}
async function prevs() { if (Date.now() - C.prevAt < 300e3) return; C.prevAt = Date.now();
  const dexs = new Set(C.coins.map(s => C.res[s]).filter(r => r?.src === "hl").map(r => r.id.includes(":") ? r.id.split(":")[0] : ""));
  await Promise.all([...dexs].map(async dx => { try { const [m, cx] = await post(dx ? { type: "metaAndAssetCtxs", dex: dx } : { type: "metaAndAssetCtxs" });
    m.universe.forEach((u, i) => { const nm = dx && !u.name.includes(":") ? dx + ":" + u.name : u.name; C.prev[nm] = +cx[i].prevDayPx; }); } catch { } })); }

/* sembol → kaynak: Hyperliquid ana → kPEPE gibi binlik → yan borsa → OKX spot */
async function resolve(s) {
  if (C.res[s]) return C.res[s]; await lists();
  let r = null;
  if (s.includes(":")) { const b = s.split(":")[1]; if (C.dex[b] === s || C.px[s]) r = { src: "hl", id: s }; }
  else if (C.main?.has(s)) r = { src: "hl", id: s };
  else if (C.main?.has("k" + s)) r = { src: "hl", id: "k" + s, k: 1000 };
  else if (C.dex[s]) r = { src: "hl", id: C.dex[s] };
  if (!r) { try { const d = await getj(`${OKX}/ticker?instId=${encodeURIComponent(s)}-USDT`); const t = d.data?.[0];
    if (t) { r = { src: "okx", id: s + "-USDT" }; C.px[r.id] = +t.last; C.prev[r.id] = +t.open24h; } } catch { } }
  if (r) C.res[s] = r; return r;
}

async function candles(s, force) {
  const r = C.res[s]; if (!r) return; const tf = TF[C.tf], k = s + "|" + C.tf;
  if (!force && C.cd[k] && Date.now() - C.cdAt[k] < (C.tf === "1g" ? 60e3 : 300e3)) return;
  C.cdAt[k] = Date.now();
  try { let L;
    if (r.src === "hl") { const end = Date.now(); const d = await post({ type: "candleSnapshot", req: { coin: r.id, interval: tf.iv, startTime: Math.floor(end - tf.d * 864e5), endTime: Math.floor(end) } });
      L = d.map(c => [c.t, +c.c]); }
    else { const d = await getj(`${OKX}/candles?instId=${r.id}&bar=${tf.ok}&limit=300`); L = (d.data || []).map(c => [+c[0], +c[4]]).reverse().filter(c => c[0] >= Date.now() - tf.d * 864e5); }
    if (L.length) { C.cd[k] = L; delete C.err[s]; C.dirty = true; } else C.err[s] = "mum verisi yok";
  } catch (e) { C.err[s] = "grafik alınamadı (" + (e.message || "ağ") + ")"; C.cdAt[k] = Date.now() - 240e3; }
}

/* canlı fiyat: Hyperliquid coin başına bbo (en iyi alış/satış; her değişimde, saniyede birkaç kez) + allMids yedek (ana + yan borsalar; ~12 sn'de bir) */
function wsNeed() { const n = new Set(); for (const s of C.coins) { const r = C.res[s]; if (r?.src === "hl") { n.add("m:" + (r.id.includes(":") ? r.id.split(":")[0] : "")); n.add("b:" + r.id); } } return n; }
function sub(ws, k) { const t = k.slice(0, 1), v = k.slice(2);
  ws.send(JSON.stringify({ method: "subscribe", subscription: t === "b" ? { type: "bbo", coin: v } : v ? { type: "allMids", dex: v } : { type: "allMids" } })); C.subs.add(k); }
const setPx = (id, v, t, bbo) => { if (!(v > 0)) return; if (!bbo && t - (C.bboAt[id] || 0) < 5000) return;   // bbo canlıyken yavaş toplu akış üzerine yazmaz
  if (bbo) C.bboAt[id] = t; C.px[id] = v; C.pxAt[id] = t; C.dirty = true; C.qdirty = true; };
function wsOpen() {
  const need = wsNeed(); if (!need.size) return;
  if (C.ws && C.ws.readyState <= 1) { if (C.ws.readyState === 1) for (const k of need) if (!C.subs.has(k)) sub(C.ws, k); return; }
  try { const ws = C.ws = new WebSocket(WSU); C.subs = new Set();
    ws.onopen = () => { C.fails = 0; for (const k of wsNeed()) sub(ws, k); ws._p = setInterval(() => { try { ws.send('{"method":"ping"}'); } catch { } }, 30e3); };
    ws.onmessage = m => { if (ws !== C.ws) return; let d; try { d = JSON.parse(m.data); } catch { return; } const t = Date.now();
      if (d.channel === "bbo") { const q = d.data?.bbo; if (q?.[0] && q?.[1]) setPx(d.data.coin, (+q[0].px + +q[1].px) / 2, t, true); return; }
      if (d.channel !== "allMids") return;
      const mids = d.data?.mids || {}; for (const s of C.coins) { const r = C.res[s]; if (r?.src === "hl" && mids[r.id] != null) setPx(r.id, +mids[r.id], t, false); } };
    ws.onclose = () => { clearInterval(ws._p); if (C.ws !== ws) return; C.ws = null; C.fails++; setTimeout(() => { if (on()) wsOpen(); }, Math.min(60e3, 2000 * 2 ** Math.min(5, C.fails))); };
  } catch { } }
function wsClose() { const w = C.ws; C.ws = null; try { clearInterval(w?._p); w?.close(); } catch { } }
let okxAt = 0;
async function okxPoll() { if (Date.now() - okxAt < 3000) return; okxAt = Date.now();
  await Promise.all(C.coins.map(s => C.res[s]).filter(r => r?.src === "okx").map(async r => { try { const t = (await getj(`${OKX}/ticker?instId=${r.id}`)).data?.[0];
    if (t) { C.px[r.id] = +t.last; C.pxAt[r.id] = Date.now(); C.prev[r.id] = +t.open24h; C.dirty = true; C.qdirty = true; } } catch { } })); }

/* seriler: mum kapanışları + şimdiki canlı fiyat */
function series(s) { const r = C.res[s]; if (!r) return null; const L = C.cd[s + "|" + C.tf]; if (!L?.length) return null;
  const px = C.px[r.id]; const out = L.slice(); if (px) out.push([Date.now(), px]);
  return out; }
const disp = (s, v) => v;   // kPEPE gibi binlik kontratlar: Hyperliquid fiyatı 1000 adet içindir, olduğu gibi gösterilir

/* ---- hızlı yol: fiyat, aralık % ve 24 sa hücreleri saniyede ~4 kez yerinde (grafikler 2 sn'de bir) ---- */
const FLASH = { up: [{ background: "rgba(22,163,74,.38)" }, { background: "transparent" }], dn: [{ background: "rgba(220,38,38,.38)" }, { background: "transparent" }] };
function quick() {
  C.qdirty = false; const box = $("#t-kars"); if (!box) return;
  for (const s of C.coins) { const r = C.res[s]; if (!r) continue; const px = C.px[r.id]; if (!px) continue;
    const L = C.cd[s + "|" + C.tf], base = L?.[0]?.[1], p24 = C.prev[r.id];
    const txt = "$" + sig(disp(s, px)), o = C.shown[s]; const dir = o && o.txt !== txt ? (px > o.px ? "up" : "dn") : null; C.shown[s] = { txt, px };
    const chg = base ? (px / base - 1) * 100 : null, c24 = p24 ? (px / p24 - 1) * 100 : null;
    box.querySelectorAll(`[data-cpx="${CSS.escape(s)}"]`).forEach(el => { if (el.textContent !== txt) { el.textContent = txt; if (dir) el.animate?.(FLASH[dir], { duration: 900, easing: "ease-out" }); } });
    for (const [a, v] of [["cch", chg], ["c24", c24]]) box.querySelectorAll(`[data-${a}="${CSS.escape(s)}"]`).forEach(el => { const t = pc(v); if (el.textContent !== t) { el.textContent = t; el.classList.toggle("good", v != null && v >= 0); el.classList.toggle("bad", v != null && v < 0); } }); }
}
/* ---- çizim ---- */
function ctlHtml() {
  const chips = C.coins.map(s => { const r = C.res[s]; const nm = r?.id?.includes(":") ? r.id : s;
    return `<span class="cmpchip" style="--c:${col(s)}"><i></i>${PA.hlIcon ? PA.hlIcon(r?.id || s, 16) : ""}<b>${esc(nm)}</b>${r?.src === "okx" ? '<span class="sub">OKX</span>' : ""}<button type="button" data-cmprm="${esc(s)}" aria-label="${esc(s)} çıkar">×</button></span>`; }).join("");
  const opts = [...(C.main || [])].concat(Object.values(C.dex)).slice(0, 600).map(x => `<option value="${esc(x.replace(/^k(?=[A-Z]{2,})/, ""))}">`).join("");
  return `<div class="cmpchips">${chips || '<span class="sub">Henüz coin yok; aşağıdan ekle.</span>'}</div>
    <div class="flex mt" style="gap:6px;flex-wrap:wrap;justify-content:flex-start"><input id="cmpIn" list="cmpList" placeholder="Coin ekle: ör. BTC, LIT, VAR" autocomplete="off" style="flex:1 1 180px;min-width:0;max-width:260px" ${C.coins.length >= MAX ? "disabled" : ""}><datalist id="cmpList">${opts}</datalist>
      <button type="button" class="btn" id="cmpAdd" ${C.coins.length >= MAX ? "disabled" : ""}>Ekle</button>${C.coins.length ? '<button type="button" class="btn ghost" id="cmpClr">Temizle</button>' : ""}<span class="sub" id="cmpMsg"></span></div>
    <div class="flex mt" style="gap:6px;flex-wrap:wrap;justify-content:flex-start"><span class="sub">Hazır:</span>${PRESETS.map(([n], i) => `<button type="button" class="btn sm ghost" data-cmpset="${i}">${esc(n)}</button>`).join("")}</div>
    <div class="seg seg-sm mt">${Object.entries(TF).map(([k, v]) => `<button type="button" data-cmptf="${k}" class="${C.tf === k ? "on" : ""}">${v.n}</button>`).join("")}</div>
    <p class="sub mt">Coin yazıp Ekle'ye bas (virgülle birden fazla: <b>HYPE, LIT, VAR</b>). En fazla ${MAX}. Seçim yalnızca bu cihazda saklanır.</p>`;
}
function ctl() { const el = $("#cmpCtl"); if (el) el.innerHTML = ctlHtml(); }

function draw() {
  C.lastDraw = Date.now(); C.dirty = false;
  const all = $("#cmpAll"), grid = $("#cmpGrid"), tb = $("#cmpTbl"); if (!all) return;
  const tf = TF[C.tf]; const rows = [];
  const S = C.coins.map(s => { const d = series(s); const r = C.res[s]; const px = r ? C.px[r.id] : null;
    const base = d?.[0]?.[1]; const chg = base && px ? (px / base - 1) * 100 : null; const p24 = r ? C.prev[r.id] : null; const c24 = p24 && px ? (px / p24 - 1) * 100 : null;
    const hi = d ? Math.max(...d.map(x => x[1])) : null, lo = d ? Math.min(...d.map(x => x[1])) : null;
    const age = r ? (Date.now() - (C.pxAt[r.id] || 0)) / 1000 : null;
    rows.push({ s, r, px, chg, c24, hi, lo, age }); return { s, d, base }; });
  /* birlikte: % değişim */
  const ser = S.filter(x => x.d && x.base).map(x => ({ name: x.s, color: col(x.s), w: 1.9, data: x.d.map(p => [p[0], (p[1] / x.base - 1) * 100]) }));
  if (ser.length) { const x1 = Date.now(), x0 = x1 - tf.d * 864e5;
    PA.lineChart(all, [...ser, { name: "", color: "var(--muted)", w: 1, dash: true, data: [[x0, 0], [x1, 0]] }], { fmt: v => (v > 0 ? "+" : "") + PA.num(v, Math.abs(v) < 10 ? 1 : 0) + "%", h: 300, endLabels: true, hover: true, hfmt: v => (v > 0 ? "+" : "") + PA.num(v, 2) + "%", x0, x1, label: "Coin karşılaştırma, yüzde değişim" }); }
  else all.innerHTML = `<p class="sub">${C.coins.length ? "Grafik yükleniyor…" : "Karşılaştırmak için coin ekle."}</p>`;
  /* tablo */
  rows.sort((a, b) => (b.chg ?? -1e9) - (a.chg ?? -1e9));
  tb.innerHTML = rows.length ? `<div class="tblwrap scroll"><table><thead><tr><th>Coin</th><th class="r">Fiyat</th><th class="r">${esc(tf.n)}</th><th class="r">24 sa</th><th class="r">Aralık düşük / yüksek</th></tr></thead><tbody>${rows.map(x =>
    `<tr><td><span class="cmpdot" style="background:${col(x.s)}"></span><a href="#" class="vcoin" style="display:inline-flex" data-asset="crypto|${esc(x.s.split(":").pop())}|${esc(x.r?.id?.includes(":") ? x.r.id : "")}">${PA.hlIcon ? PA.hlIcon(x.r?.id || x.s, 16) : ""}<b>${esc(x.s)}</b></a>${C.err[x.s] && !x.px ? ` <span class="sub bad">${esc(C.err[x.s])}</span>` : ""}</td>
      <td class="r"><span data-cpx="${esc(x.s)}">${x.px ? "$" + sig(disp(x.s, x.px)) : "—"}</span> <span class="livedot${x.age == null || x.age > 30 ? " off" : x.age > 10 ? " warn" : ""}"></span></td><td class="r ${cls(x.chg)}" data-cch="${esc(x.s)}">${pc(x.chg)}</td><td class="r ${cls(x.c24)}" data-c24="${esc(x.s)}">${pc(x.c24)}</td>
      <td class="r sub">${x.lo ? "$" + sig(disp(x.s, x.lo)) + " / $" + sig(disp(x.s, x.hi)) : "—"}</td></tr>`).join("")}</tbody></table></div>` : "";
  /* ayrı ayrı fiyat grafikleri */
  const want = C.coins.join(",");
  if (grid.dataset.k !== want) { grid.dataset.k = want;
    grid.innerHTML = C.coins.map((s, i) => `<div class="cmpc"><div class="flex" style="justify-content:space-between;flex-wrap:nowrap;gap:6px"><span style="display:inline-flex;align-items:center;gap:6px;min-width:0"><span class="cmpdot" style="background:${col(s)}"></span>${PA.hlIcon ? PA.hlIcon(C.res[s]?.id || s, 18) : ""}<b>${esc(s)}</b></span><span id="cmpH${i}" class="sub"></span></div><div id="cmpG${i}" class="mt"></div></div>`).join(""); }
  S.forEach((x, i) => { const h = $("#cmpH" + i), g = $("#cmpG" + i); const rw = rows.find(r => r.s === x.s);
    if (h) h.innerHTML = rw?.px ? `<b data-cpx="${esc(x.s)}">$${sig(disp(x.s, rw.px))}</b> <span class="${cls(rw.chg)}" data-cch="${esc(x.s)}">${pc(rw.chg)}</span>` : "";
    if (g) { if (x.d) PA.lineChart(g, [{ name: x.s, color: col(x.s), w: 1.8, data: x.d.map(p => [p[0], disp(x.s, p[1])]) }], { fmt: v => sig(v), hfmt: v => "$" + sig(v), hover: true, h: 160, x0: Date.now() - tf.d * 864e5, x1: Date.now(), label: x.s + " fiyat" });
      else g.innerHTML = `<p class="sub">${esc(C.err[x.s] || "yükleniyor…")}</p>`; } });
  quick();
  const st = $("#cmpSt"); if (st) { const live = rows.filter(r => r.age != null && r.age < 30).length;
    st.innerHTML = `<span class="livedot${live ? "" : " off"}"></span> ${live}/${rows.length} canlı · ${esc(tf.n)} · mum ${tf.iv}`; }
}

async function refresh(force) {
  await Promise.all(C.coins.map(resolve));
  await Promise.all(C.coins.map(s => candles(s, force)));
  prevs(); okxPoll(); wsOpen(); draw();
}

async function add(txt) {
  const msg = $("#cmpMsg"); const L = String(txt || "").split(/[,\s]+/).map(clean).filter(Boolean); if (!L.length) return;
  const bad = [];
  for (const s of L) { if (C.coins.includes(s)) continue; if (C.coins.length >= MAX) { bad.push(s + " (en fazla " + MAX + ")"); continue; }
    if (msg) msg.textContent = s + " aranıyor…"; const r = await resolve(s); if (r) C.coins.push(s); else bad.push(s); }
  save(); ctl(); const m2 = $("#cmpMsg"); if (m2) m2.innerHTML = bad.length ? `<span class="bad">Bulunamadı: ${esc(bad.join(", "))}</span>` : "";
  refresh();
}

PA.views = PA.views || {};
PA.views.kars = async () => { if (!$("#cmpCtl").innerHTML) ctl(); await lists(); ctl(); await refresh(); };

document.addEventListener("click", e => {
  if (!e.target.closest("#t-kars")) return;
  const rm = e.target.closest("[data-cmprm]"); if (rm) { C.coins = C.coins.filter(s => s !== rm.dataset.cmprm); save(); ctl(); draw(); wsOpen(); return; }
  const tf = e.target.closest("[data-cmptf]"); if (tf) { C.tf = tf.dataset.cmptf; save(); ctl(); $("#cmpAll").innerHTML = '<p class="sub">Grafik yükleniyor…</p>'; refresh(); return; }
  const ps = e.target.closest("[data-cmpset]"); if (ps) { C.coins = []; add(PRESETS[+ps.dataset.cmpset][1].join(",")); return; }
  if (e.target.closest("#cmpAdd")) { const i = $("#cmpIn"); add(i.value); i.value = ""; return; }
  if (e.target.closest("#cmpClr")) { C.coins = []; save(); ctl(); draw(); }
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "cmpIn") { e.preventDefault(); add(e.target.value); e.target.value = ""; } });

/* canlı döngü: çizim ≤ 1,5 sn'de bir; mumlar dakikada bir; sekmeden çıkınca 60 sn sonra bağlantı kapanır */
setInterval(() => {
  if (on()) { C.away = 0; if (!C.ws) wsOpen(); okxPoll(); if (C.dirty && Date.now() - C.lastDraw > 1900) draw();
    for (const s of C.coins) { const k = s + "|" + C.tf; if (C.res[s] && (!C.cdAt[k] || Date.now() - C.cdAt[k] > (C.tf === "1g" ? 60e3 : 300e3))) candles(s); }
    prevs(); }
  else if (C.ws) { C.away = C.away || Date.now(); if (Date.now() - C.away > 60e3) wsClose(); }
}, 1000);
setInterval(() => { if (C.qdirty && on()) quick(); }, 250);
})();
