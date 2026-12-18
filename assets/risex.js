/* Quantico – RISEx (RISE Chain perp DEX): protokol metrikleri, cüzdan sorgusu, puan ve airdrop değerlemesi.
   Veri: data/risex.json (sunucuda api.rise.trade'den çekilir; RISEx API'si tarayıcıya kapalı). */
"use strict";
(() => {
const { $, esc, S, M } = PA;
const short = a => a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
const dt = ms => new Date(ms).toLocaleString("tr-TR", { day: "2-digit", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });
const R = () => M.risex;
const air = () => S.airdrops.find(a => a.id === "risex");
PA.risexQ = ""; PA.risexMk = "crypto"; PA.risexHist = 40;

/* ---- şifreli cüzdan verisi: özel anahtar ve yerel adres seçimi ---- */
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const sha = async t => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
const hex = u => [...u].map(b => b.toString(16).padStart(2, "0")).join("");
const myAddrs = () => [...new Set([...Object.keys(air()?.walletPts || {}), ...(S.wallets || []).map(w => w.address || w.addr || ""), PA.risexQ]
  .map(a => String(a || "").trim().toLowerCase()).filter(a => /^0x[0-9a-f]{40}$/.test(a)))];
const bytes = t => new TextEncoder().encode(t);
function ownerSecret() {
  try { return localStorage.getItem("pa-ozel-key") || ""; } catch { return ""; }
}
async function openWallets(e, secret, addrs) {
  if (!secret || e.v !== 2) throw Error("Kilitli");
  const api = crypto.subtle, ctx = bytes("cybernetic/risex/wallets/v2");
  const seed = await sha("quantico-cyra-x|" + secret);
  const pk = new Uint8Array([...b64("MC4CAQAwBQYDK2VuBCIEIA=="), ...seed]);
  const priv = await api.importKey("pkcs8", pk, "X25519", false, ["deriveBits"]);
  const eph = b64(e.eph);
  const pub = await api.importKey("raw", eph, "X25519", false, []);
  const shared = await api.deriveBits({name:"X25519", public:pub}, priv, 256);
  const material = await api.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  const key = await api.deriveKey({name:"HKDF", hash:"SHA-256", salt:eph, info:ctx}, material,
    {name:"AES-GCM", length:256}, false, ["decrypt"]);
  const raw = await api.decrypt({name:"AES-GCM", iv:b64(e.iv), additionalData:ctx}, key, b64(e.ct));
  const data = JSON.parse(new TextDecoder().decode(raw));
  if (data.rows) return data.rows.filter(w => addrs.includes(w.address.toLowerCase()));
  // Only accept legacy data inside an authenticated v2 envelope.
  const rows = [];
  for (const a of addrs) {
    const id = hex(await sha("quantico-risex-id|" + a)).slice(0,24);
    const old = data.legacy.find(x => x.id === id);
    if (!old) continue;
    const inner = await api.importKey("raw", await sha("quantico-risex|" + a), "AES-GCM", false, ["decrypt"]);
    const w = JSON.parse(new TextDecoder().decode(await api.decrypt({name:"AES-GCM", iv:b64(old.iv)}, inner, b64(old.ct))));
    if (w.address.toLowerCase() === a) rows.push(w);
  }
  return rows;
}
let unlockSig = "", current, epoch = 0, lockMessage = "";
function clearPrivate() {
  epoch++; unlockSig = ""; lockMessage = "";
  if (current) current.wallets = [];
  if (R()) R().wallets = [];
}
window.addEventListener("storage", e => {
  if (!e.key || e.key === "pa-ozel-key") { clearPrivate(); PA.renderRisex(); }
});
document.addEventListener("click", e => {
  if (e.target.closest?.("#ozelDel,#ozelSave")) {
    clearPrivate(); setTimeout(() => PA.renderRisex(), 0);
  }
}, true);
async function unlock() {
  const r = R(), secret = ownerSecret(), addrs = myAddrs(), e = r.walletsEnc?.[0];
  const sig = JSON.stringify([addrs,e?.iv,e?.eph,!!secret]);
  if (current === r && sig === unlockSig) return false;
  clearPrivate(); current = r; unlockSig = sig;
  const run = epoch;
  if (!e) return false;
  if (!secret) { lockMessage = "Cüzdan ayrıntıları için Ayarlar bölümünden özel anahtarı gir."; return false; }
  try {
    const rows = await openWallets(e, secret, addrs);
    if (run !== epoch || R() !== r || ownerSecret() !== secret) return false;
    for (const w of rows) {
      const label = S.settings.risexLabels?.[w.address.toLowerCase()];
      if (label) w.label = label;
    }
    Object.defineProperty(r, "wallets", {value:rows, enumerable:false, writable:true, configurable:true});
  } catch {
    if (run !== epoch || R() !== r) return false;
    lockMessage = "Cüzdan verisi açılamadı. Özel anahtarı ve tarayıcı desteğini kontrol et.";
  }
  return true;
}

/* ---- puan hesapları ---- */
PA.risexPoints = () => {
  const a = air(); if (!a) return null; const P = R()?.points;
  const wp = a.walletPts || {}; const mine = Object.values(wp).reduce((s, v) => s + (+v || 0), 0) || +a.points || 0;
  const now = P?.distributed || PA.totPts(a);
  const daysLeft = Math.max(0, PA.daysTo(a.tgeDate || P?.tgeLatest || "2027-06-30"));
  const wkLeft = daysLeft / 7; const total = P ? now + (P.weekly || a.weekly) * wkLeft : now + (a.weekly || 0) * wkLeft;
  const myW = +a.myWeekly || 0; const mineT = mine + myW * wkLeft;
  return { a, P, mine, now, total, wkLeft, myW, mineT, shareNow: now ? mine / now : 0, shareT: total ? mineT / total : 0 };
};

function protocol(r) {
  const t = r.totals;
  return `<h3>RISEx protokol verileri <span class="sub">${PA.ago(r.asOf)} · <a href="https://risescreener.com/overview" target="_blank" rel="noopener">RiseScreener</a></span></h3>
  <div class="grid g4">
    <div class="stat"><div class="k">TVL</div><div class="v sm">${PA.big(t.tvl)}</div><div class="d">DefiLlama</div></div>
    <div class="stat"><div class="k">24s hacim</div><div class="v sm">${PA.big(t.vol24h)}</div><div class="d">30g ${PA.big(t.vol30d)} · toplam ${PA.big(t.volAll)}</div></div>
    <div class="stat"><div class="k">Açık pozisyon (OI)</div><div class="v sm">${PA.big(t.oi)}</div><div class="d">OI / TVL ${t.tvl ? PA.num(t.oi / t.tvl, 2) + "x" : "—"}</div></div>
    <div class="stat"><div class="k">Tahmini ücret geliri</div><div class="v sm">${PA.big(t.fees30dEst)} <span class="sub">/ 30g</span></div><div class="d">yıllık ≈ ${PA.big(t.feesAnnEst)} · varsayılan ücret %${PA.num(t.feeRate * 100, 3)}</div></div>
  </div>
  <div class="grid g4 mt">
    <div class="stat"><div class="k">İşlem yapan cüzdan</div><div class="v sm">${PA.num(t.traders, 0)}</div><div class="d">sıralamadaki toplam</div></div>
    <div class="stat"><div class="k">Piyasa</div><div class="v sm">${t.markets}</div><div class="d">${t.crypto} kripto · ${t.rwa} hisse/emtia/endeks</div></div>
    <div class="stat"><div class="k">Hacim / TVL (günlük)</div><div class="v sm">${t.tvl ? PA.num(t.vol24h / t.tvl, 1) + "x" : "—"}</div><div class="d">sermaye verimliliği</div></div>
    <div class="stat"><div class="k">Puan haftası</div><div class="v sm">${esc(r.points?.epoch || "—")}</div><div class="d">${r.points?.distributionAt ? "dağıtım " + dt(r.points.distributionAt * 1000) : ""}</div></div>
  </div>
  <div class="grid mt"><div><div id="rxVolChart"></div></div><div><div id="rxTvlChart"></div></div></div>
  <p class="sub">Gelir tahmininde işlem hacminin %0,02’si ücret kabul edilir. RISEx'in tokeni yok; geri alım/yakım verisi TGE sonrası eklenecek.</p>`;
}

function valuation() {
  const p = PA.risexPoints(); if (!p) return "";
  const { a, P, mine, now, total, wkLeft, myW, mineT } = p;
  const ws = R()?.wallets || [];
  const fees = ws.reduce((s, w) => s + (w.stats?.fees || 0), 0), pnl = ws.reduce((s, w) => s + (w.rank?.pnl || 0), 0), vol = ws.reduce((s, w) => s + (w.stats?.volume || 0), 0);
  const cost = fees + Math.max(0, -pnl); const cpp = mine ? cost / mine : null;
  const v = PA.impliedFdv("RISEx", true);
  const fdvs = [...new Set([...(a.fdvs || []).map(x => x * 1e6), ...(v?.mid ? [Math.round(v.mid)] : [])])].sort((x, y) => x - y);
  const allocs = [5, 10, 15, 20];
  const be = cpp ? cpp * total / (a.allocPct / 100) : null;
  return `<h3 class="mt">Puanların ve airdrop değerlemesi</h3>
  <div class="row">${Object.entries(a.walletPts || {}).map(([ad, pt]) => `<div style="flex:1 1 170px"><label>${esc(short(ad))} puanı <a href="#" data-rxdel="${esc(ad)}" title="Cüzdanı çıkar">✕</a></label><input type="number" step="any" data-rxpt="${esc(ad)}" value="${pt}"></div>`).join("")}
    <div style="flex:1 1 220px"><label>Cüzdanlarım: RISEx adresi ekle</label><div class="row" style="flex-wrap:nowrap"><input id="rxAdd" placeholder="0x…" autocomplete="off"><button class="btn" id="rxAddGo">Ekle</button></div></div>
    <div style="flex:1 1 170px"><label>Haftalık kazancın (tahmin)</label><input type="number" step="any" id="rxMyW" value="${myW || ""}" placeholder="ör. 40"></div>
    <div style="flex:1 1 120px"><label>Airdrop payı (%)</label><input type="number" step="any" id="rxAlloc" value="${a.allocPct}"></div></div>
  <div class="grid g4 mt">
    <div class="stat"><div class="k">Toplam puanın</div><div class="v">${PA.num(mine, 0)}</div><div class="d">TGE'ye kadar ≈ ${PA.num(mineT, 0)}</div></div>
    <div class="stat"><div class="k">Dağıtılan toplam puan</div><div class="v sm">${PA.bigN(now)}</div><div class="d">TGE'de ≈ ${PA.bigN(total)} (${PA.num(wkLeft, 0)} hafta kaldı)</div></div>
    <div class="stat"><div class="k">Payın</div><div class="v sm">%${PA.num(p.shareNow * 100, 4)}</div><div class="d">TGE'de ≈ %${PA.num(p.shareT * 100, 4)}${myW ? "" : " (yeni puan kazanmazsan)"}</div></div>
    <div class="stat"><div class="k">Puan başı maliyetin</div><div class="v sm">${cpp == null ? "—" : PA.usd(cpp, 2)}</div><div class="d">ücret ${PA.usd(fees, 0)} + net zarar ${PA.usd(Math.max(0, -pnl), 0)} · ${PA.big(vol)} hacim</div></div>
  </div>
  ${be ? `<div class="note mt">Başa baş FDV: <b>${PA.big(be)}</b>. RISEx bu değerin üzerinde TGE yaparsa (airdrop payı %${a.allocPct} varsayımıyla) harcadığın ücret ve zarar airdrop'la geri döner.</div>` : ""}
  <div class="scroll mt"><table><tr><th>FDV</th><th class="r">Havuz (%${a.allocPct})</th><th class="r">1 puan</th><th class="r">Bugünkü payınla</th><th class="r">TGE'de (seyrelmeli)</th><th class="r">Maliyete göre</th></tr>${fdvs.map(f => {
    const pool = f * a.allocPct / 100, pp = pool / total, val = pool * p.shareT;
    const isPeer = v?.mid && Math.abs(f - Math.round(v.mid)) < 1;
    return `<tr class="${isPeer ? "hl" : ""}"><td>${PA.big(f)}${isPeer ? ' <span class="pill">emsal değerleme</span>' : ""}</td><td class="r">${PA.big(pool)}</td><td class="r">${PA.usd(pp, 3)}</td>
      <td class="r">${PA.usd(pool * mine / now, 0)}</td><td class="r"><b>${PA.usd(val, 0)}</b></td><td class="r ${PA.cls(val - cost)}">${cost ? PA.num(val / cost, 1) + "x" : "—"}</td></tr>`; }).join("")}</table></div>
  <h3 class="mt">1 puanın değeri: FDV × airdrop payı</h3>
  <div class="scroll"><table><tr><th>FDV</th>${allocs.map(x => `<th class="r">%${x}</th>`).join("")}</tr>${fdvs.map(f => `<tr><td>${PA.big(f)}</td>${allocs.map(x => `<td class="r ${x === +a.allocPct ? "hl" : ""}">${PA.usd(f * x / 100 / total, 3)}</td>`).join("")}</tr>`).join("")}</table></div>
  ${v ? `<p class="sub">Emsal değerleme: RISEx'in OI'si (${PA.big(v.row?.oi)}) ve günlük hacmi (${PA.big(v.row?.vol24h)}), token'ı olan perp DEX'lerin (Hyperliquid hariç) medyan FDV/OI ${PA.num(v.m.fdvOi, 1)}x ve FDV/hacim ${PA.num(v.m.fdvVol, 2)}x çarpanlarıyla çarpıldı → ${PA.big(v.lo)}–${PA.big(v.hi)}, orta ${PA.big(v.mid)}.</p>` : ""}
  <p class="sub">${esc(P?.note || "")} TGE tarihi ekibin verdiği en geç tarih (${PA.fmtDate(a.tgeDate)}). Airdrop payı RISEx tarafından açıklanmadı; "%100 puan kullanıcılara" ifadesi token arzının değil puanların dağılımını anlatır. Puanlar resmi olarak değersizdir ve değiştirilebilir.</p>`;
}

function walletDetail(w) {
  const mk = Object.fromEntries((R()?.markets || []).map(m => [m.sym, m]));
  const pos = (w.positions || []).map(p => { const lp = PA.live?.px?.[p.m]?.p; const mark = lp && Math.abs(lp / p.mark - 1) < .2 ? lp : (mk[p.m]?.px || p.mark);
    const dir = p.side === "LONG" ? 1 : -1; return { ...p, mark, upnl: (mark - p.entry) * p.size * dir, ntl: p.size * mark }; });
  const V = w.volume || {};
  const tr = (w.trades || []).slice(0, PA.risexHist);
  return `<div class="flex mt"><h3 style="margin:0">${esc(w.label || "")} <span class="mono">${esc(short(w.address))}</span> ${w.username ? `<span class="sub">@${esc(w.username)}</span>` : ""}</h3>
      <span class="sub"><a href="https://risescreener.com/address/${esc(w.address)}" target="_blank" rel="noopener">RiseScreener</a> · <a href="https://explorer.risechain.com/address/${esc(w.address)}" target="_blank" rel="noopener">Explorer</a></span></div>
    <div class="grid g4 mt">
      <div class="stat"><div class="k">Hesap değeri</div><div class="v sm">${PA.usd(w.value, 2)}</div><div class="d">yatırılan ${PA.usd(w.transfers?.dep, 0)} · çekilen ${PA.usd(w.transfers?.wd, 0)}</div></div>
      <div class="stat"><div class="k">Toplam K/Z</div><div class="v sm ${PA.cls(w.rank?.pnl)}">${PA.usd(w.rank?.pnl, 0)}</div><div class="d">ROI ${PA.pct(w.rank?.roi, 0)} · K/Z sırası ${PA.num(w.rank?.pnlRank, 0)}</div></div>
      <div class="stat"><div class="k">Hacim (tüm zaman)</div><div class="v sm">${PA.big(V.all_time?.vol)}</div><div class="d">hacim sırası ${PA.num(V.all_time?.rank, 0)} · referans hacmi ${PA.big(w.rank?.refVol)}</div></div>
      <div class="stat"><div class="k">İşlem / başarı</div><div class="v sm">${PA.num(w.stats?.trades, 0)} · %${PA.num(w.stats?.win, 0)}</div><div class="d">ücret ${PA.usd(w.stats?.fees, 0)} · son işlem ${w.stats?.lastTrade ? PA.fmtDate(w.stats.lastTrade) : "—"}</div></div>
    </div>
    <div class="grid g4 mt">${["h24", "d7", "d30"].map(k => `<div class="stat"><div class="k">${{ h24: "24 saat", d7: "7 gün", d30: "30 gün" }[k]} hacim</div><div class="v sm">${PA.big(V[k]?.vol)}</div><div class="d">sıra ${PA.num(V[k]?.rank, 0)}</div></div>`).join("")}
      <div class="stat"><div class="k">Yarışmalar</div><div class="v sm">${(w.competitions || []).length}</div><div class="d">${(w.competitions || []).map(c => `${esc(c.name)} #${esc(c.rank)}`).join(" · ") || "—"}</div></div></div>
    <h3 class="mt">Açık pozisyonlar</h3>
    ${pos.length ? `<div class="scroll"><table><tr><th>Piyasa</th><th>Yön</th><th class="r">Büyüklük</th><th class="r">Giriş</th><th class="r">Güncel</th><th class="r">K/Z</th></tr>${pos.map(p => `<tr><td><b>${esc(p.m)}</b></td>
      <td><span class="pill ${p.side === "LONG" ? "good" : "bad"}">${p.side} ${PA.num(p.lev, 0)}x</span></td><td class="r">${PA.big(p.ntl)}<div class="sub">${PA.num(p.size, 4)}</div></td><td class="r">${PA.usd(p.entry)}</td><td class="r">${PA.usd(p.mark)}</td>
      <td class="r ${PA.cls(p.upnl)}"><b>${PA.usd(p.upnl, 0)}</b></td></tr>`).join("")}</table></div>` : '<p class="sub">Açık pozisyon yok.</p>'}
    ${(w.equity || []).some(x => x[1] > 10) ? `<div id="rxEq_${esc(w.address)}" class="mt"></div>` : ""}
    <details class="mt"><summary><b>İşlem geçmişi</b> <span class="sub">son ${(w.trades || []).length} işlem</span></summary>
      <div class="scroll mt" style="max-height:520px;overflow-y:auto"><table><tr><th>Zaman</th><th>Piyasa</th><th>Yön</th><th class="r">Fiyat</th><th class="r">Adet</th><th class="r">Nominal</th><th class="r">Ücret</th><th class="r">Gerçekleşen K/Z</th></tr>${tr.map(t => `<tr>
        <td class="sub mono">${dt(t.t)}</td><td><b>${esc(t.m)}</b>${t.liq ? ' <span class="pill bad">likidasyon</span>' : ""}</td><td><span class="pill ${t.side === "BUY" ? "good" : "bad"}">${t.side === "BUY" ? "Alış" : "Satış"}${t.lev ? " " + PA.num(t.lev, 0) + "x" : ""}</span> <span class="sub">${t.maker ? "maker" : "taker"}</span></td>
        <td class="r">${PA.usd(t.px)}</td><td class="r">${PA.num(t.size, 4)}</td><td class="r">${PA.big(t.px * t.size)}</td><td class="r">${PA.usd(t.fee, 2)}</td><td class="r ${PA.cls(t.pnl)}">${t.pnl ? PA.usd(t.pnl, 2) : "—"}</td></tr>`).join("")}</table></div>
      ${(w.trades || []).length > PA.risexHist ? `<button class="btn sm mt" data-rxmore>Daha fazla göster</button>` : ""}</details>`;
}

function lookup() {
  const q = PA.risexQ.trim().toLowerCase(); const r = R();
  if (!q) return "";
  if (!/^0x[0-9a-f]{40}$/.test(q)) return '<p class="sub mt">Geçerli bir EVM adresi gir (0x ile başlayan 42 karakter).</p>';
  const w = r.wallets.find(x => x.address === q); if (w) return walletDetail(w);
  const t = (r.topTraders || []).find(x => x.addr.toLowerCase() === q);
  if (t) return `<div class="note mt"><b>#${t.rank} ${esc(t.user || short(t.addr))}</b> · K/Z ${PA.usd(t.pnl, 0)} · ROI %${PA.num(t.roi, 0)} · başarı %${PA.num(t.win, 0)} · hacim ${PA.big(t.vol)}
    <div class="mt">${(t.open || []).map(p => `<span class="pill ${p.side === "LONG" ? "good" : "bad"}">${esc(p.m)} ${p.side} ${PA.num(p.lev, 0)}x ${PA.big(p.ntl)}</span>`).join(" ") || "Açık pozisyon yok"}</div></div>`;
  return `<div class="note mt">Bu adres günlük takip listesinde değil. RISEx verisi tarayıcıya kapalı olduğu için yalnızca takip listesindeki cüzdanların ayrıntısı uygulamada görünür.
    Hemen bakmak için: <a href="https://risescreener.com/address/${esc(q)}" target="_blank" rel="noopener">RiseScreener'da aç</a> · <a href="https://explorer.risechain.com/address/${esc(q)}" target="_blank" rel="noopener">RISE Explorer</a>.
    Kalıcı takip için: aşağıdaki "Cüzdanlarım" alanına ekle ve adresi GitHub deposunda <span class="mono">RISEX_WALLETS</span> gizli ayarına yaz (Settings → Secrets and variables → Actions).
    Cüzdan ayrıntılarını açmak için cihazda özel anahtar gerekir.</div>`;
}

function marketsTbl(r) {
  const isC = PA.risexMk === "crypto"; const list = r.markets.filter(m => (m.cat === "crypto") === isC).slice(0, 30);
  return `<div class="flex mt"><h3 style="margin:0">Piyasalar</h3><div class="seg seg-sm"><button data-rxmk="crypto" class="${isC ? "on" : ""}">Kripto</button><button data-rxmk="rwa" class="${isC ? "" : "on"}">Hisse / emtia / endeks</button></div></div>
  <div class="scroll mt"><table><tr><th>Piyasa</th><th class="r">Fiyat</th><th class="r">24s</th><th class="r">24s hacim</th><th class="r">OI</th><th class="r">Fonlama (yıllık)</th><th class="r">Kaldıraç</th></tr>${list.map(m => `<tr>
    <td><b>${esc(m.sym)}</b> <span class="sub">${esc(m.name)}</span>${m.isNew ? ' <span class="pill">yeni</span>' : ""}</td><td class="r">${PA.usd(m.px)}</td><td class="r ${PA.cls(m.chg24h)}">${PA.pct(m.chg24h)}</td>
    <td class="r">${PA.big(m.vol24h)}</td><td class="r">${PA.big(m.oi)}</td><td class="r ${m.fundAnn > 0 ? "neg" : m.fundAnn < 0 ? "pos" : ""}">%${PA.num(m.fundAnn, 1)}</td><td class="r">${m.maxLev}x</td></tr>`).join("")}</table></div>`;
}

function whalesTbl(r) {
  if (!r.whales?.length) return "";
  return `<h3 class="mt">En kârlı 25 RISEx cüzdanının yönü</h3><div class="scroll"><table><tr><th>Piyasa</th><th class="r">Long</th><th class="r">Short</th><th class="r">Net</th><th>Yön</th></tr>${r.whales.slice(0, 10).map(g => {
    const net = g.long - g.short, tot = g.long + g.short; const s = tot ? net / tot : 0;
    return `<tr><td><b>${esc(g.m)}</b></td><td class="r">${PA.big(g.long)} <span class="sub">${g.nL}</span></td><td class="r">${PA.big(g.short)} <span class="sub">${g.nS}</span></td><td class="r ${PA.cls(net)}">${PA.big(net)}</td>
      <td><span class="pill ${s > .2 ? "good" : s < -.2 ? "bad" : ""}">${s > .2 ? "LONG" : s < -.2 ? "SHORT" : "karışık"}</span></td></tr>`; }).join("")}</table></div>
    <details class="mt"><summary class="sub">Sıralamadaki ilk 25 cüzdan</summary><div class="scroll mt"><table><tr><th>#</th><th>Cüzdan</th><th class="r">K/Z</th><th class="r">ROI</th><th class="r">Başarı</th><th class="r">Hacim</th><th>Açık pozisyonlar</th></tr>${r.topTraders.map(t => `<tr>
      <td>${t.rank}</td><td><a href="#" data-rxq="${esc(t.addr)}">${esc(t.user || short(t.addr))}</a></td><td class="r pos">${PA.big(t.pnl)}</td><td class="r">%${PA.num(t.roi, 0)}</td><td class="r">%${PA.num(t.win, 0)}</td><td class="r">${PA.big(t.vol)}</td>
      <td class="sub">${(t.open || []).slice(0, 3).map(p => `${esc(p.m)} ${p.side === "LONG" ? "L" : "S"} ${PA.big(p.ntl)}`).join(" · ")}</td></tr>`).join("")}</table></div></details>`;
}

PA.renderRisex = () => {
  const box = $("#risexBox"); if (!box) return; const r = R();
  if (r) { r.wallets = r.wallets || []; unlock().then(ch => { if (ch) PA.renderRisex(); }); }
  if (!r?.totals) { box.innerHTML = '<div class="sub">RISEx verisi bir sonraki güncellemede gelecek.</div>'; return; }
  box.innerHTML = `${protocol(r)}
    ${valuation()}
    <h3 class="mt">Cüzdan sorgula</h3>
    <div class="sub" role="status">${esc(lockMessage)}</div>
    <div class="row" style="flex-wrap:nowrap"><input id="rxQ" placeholder="0x… RISEx cüzdan adresi" value="${esc(PA.risexQ)}" autocomplete="off" style="flex:1"><button class="btn" id="rxGo">Sorgula</button></div>
    <div class="row mt">${r.wallets.map(w => `<button class="btn sm" data-rxq="${esc(w.address)}">${esc(w.label || short(w.address))}</button>`).join("")}</div>
    <div id="rxLookup">${lookup()}</div>
    ${PA.risexQ ? "" : r.wallets.map(walletDetail).join('<hr style="border:0;border-top:1px solid var(--line);margin:16px 0">')}
    ${marketsTbl(r)}
    ${whalesTbl(r)}`;
  const vh = (r.volumeHistory || []).map(x => [x[0], x[1]]);
  if (vh.length > 5) PA.lineChart($("#rxVolChart"), [{ data: vh, color: "var(--c1)", w: 1.5 }], { fmt: v => PA.big(v), label: "Günlük hacim", h: 200 });
  const th = r.tvlHistory || [];
  if (th.length > 5) PA.lineChart($("#rxTvlChart"), [{ data: th, color: "var(--c2)", w: 2 }], { fmt: v => PA.big(v), label: "TVL", h: 200 });
  for (const w of r.wallets) { const el = document.getElementById("rxEq_" + w.address); if (el) PA.lineChart(el, [{ data: w.equity.filter(x => x[1] > 0), color: "var(--c3)", w: 2 }], { fmt: v => PA.usd(v, 0), label: "Hesap değeri (3 ay)", h: 160 }); }
};

const go = q => { PA.risexQ = q; PA.renderRisex(); $("#rxLookup")?.scrollIntoView({ block: "nearest" }); };
document.addEventListener("click", e => {
  const q = e.target.closest("[data-rxq]"); if (q) { e.preventDefault(); go(q.dataset.rxq); return; }
  if (e.target.closest("#rxGo")) { go($("#rxQ").value.trim()); return; }
  if (e.target.closest("#rxAddGo")) { const v = ($("#rxAdd").value || "").trim().toLowerCase(); const a = air(); if (!a || !/^0x[0-9a-f]{40}$/.test(v)) { PA.toast?.("Geçerli bir EVM adresi gir"); return; }
    a.walletPts = { ...(a.walletPts || {}), [v]: (a.walletPts || {})[v] || 0 }; PA.save(); unlockSig = ""; PA.renderSoon(); return; }
  const dl = e.target.closest("[data-rxdel]"); if (dl) { e.preventDefault(); const a = air(); if (!a) return; const w = { ...(a.walletPts || {}) }; delete w[dl.dataset.rxdel]; a.walletPts = w;
    a.points = Object.values(w).reduce((s, v) => s + v, 0); PA.save(); unlockSig = ""; PA.renderSoon(); return; }
  const m = e.target.closest("[data-rxmk]"); if (m) { PA.risexMk = m.dataset.rxmk; PA.renderRisex(); return; }
  if (e.target.closest("[data-rxmore]")) { PA.risexHist += 100; PA.renderRisex(); const d = $("#risexBox details"); if (d) d.open = true; }
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "rxQ") go(e.target.value.trim()); });
document.addEventListener("change", e => {
  const a = air(); if (!a) return;
  const pt = e.target.closest("[data-rxpt]");
  if (pt) { a.walletPts = { ...(a.walletPts || {}), [pt.dataset.rxpt]: PA.parseNum(pt.value) || 0 }; a.points = Object.values(a.walletPts).reduce((s, v) => s + v, 0); }
  else if (e.target.id === "rxMyW") a.myWeekly = PA.parseNum(e.target.value) || 0;
  else if (e.target.id === "rxAlloc") a.allocPct = PA.parseNum(e.target.value) || a.allocPct;
  else return;
  PA.save(); PA.renderSoon();
});
})();
