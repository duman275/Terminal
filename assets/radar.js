/* Radar kartı (v368, Airdroplar sekmesi): yeni yatırım turları ve airdrop fırsatları (testnet, puan programı, airdrop/TGE duyurusu).
   Kaynak 1: data/radar.json (scripts/deep_radar.py, sunucuda saatte bir; uygulama kapalıyken de tarar ve ntfy bildirimi atar).
   Kaynak 2: Cyra'nın tarayıcıda topladıkları (PA.cyraOracle.O.fund; yalnızca sahibin cihazında). Hepsi herkese açık haber özetidir.
   Filtre seçimi yalnızca cihazda (pa-radar-f). */
(() => {
const { $, esc } = PA;
const KF = "pa-radar-f";
const R = { d: null, at: 0, busy: false, f: (() => { try { return localStorage.getItem(KF) || "aday"; } catch { return "aday"; } })(), more: false };
const ago = t => { const s = (Date.now() - t) / 1e3; return s < 3600 ? Math.max(1, Math.round(s / 60)) + " dk önce" : s < 86400 ? Math.round(s / 3600) + " sa önce" : Math.round(s / 86400) + " gün önce"; };
const num = (v, d = 0) => Number(v).toLocaleString("tr-TR", { maximumFractionDigits: d, minimumFractionDigits: 0 });
const money = a => a >= 1e9 ? num(a / 1e9, 1) + " Mr $" : num(a / 1e6, a < 1e7 ? 1 : 0) + " Mn $";
const safe = u => /^https?:\/\//i.test(u || "") ? u : "";
async function load(force) {
  if (R.busy || (!force && Date.now() - R.at < 10 * 6e4)) return; R.busy = true;
  try { const r = await fetch("data/radar.json?t=" + Math.floor(Date.now() / 6e4), { cache: "no-cache" }); R.d = r.ok ? await r.json() : { items: [] }; }
  catch { R.d = R.d || { items: [] }; } R.at = Date.now(); R.busy = false; draw(); }
function items() {
  const srv = (R.d?.items || []).map(i => ({ ...i, t: i.t * 1000, from: "sunucu" }));
  const loc = (PA.cyraOracle?.O?.fund || []).map(f => ({ ...f, k: "tur", from: "Cyra" }));
  const all = [];
  for (const i of [...srv, ...loc]) { const key = String(i.name || "").toLowerCase().replace(/[^a-z0-9]/g, ""); if (!key) continue;
    if (all.some(x => x._k === key && Math.abs(x.t - i.t) < 3 * 864e5)) continue; all.push({ ...i, _k: key }); }
  return all.filter(i => Date.now() - i.t < 30 * 864e5).sort((a, b) => b.t - a.t); }
const cand = i => i.k === "erken" ? i.sc >= 7 : i.sc >= 6 || (i.k === "firsat" && i.sc >= 5);
/* v369 erken sinyal: DefiLlama'da tokensiz ama büyüyen projeler (sunucu 6 saatte bir) */
function early() { return (R.d?.early?.list || []).map(e => ({ ...e, k: "erken", t: (e.seen || R.d.early.at || 0) * 1000, src: "DefiLlama" })); }
const pct = v => (v > 0 ? "+" : "") + "%" + num(v, 0);
const RS = { open: {}, d: {} };
function erow(i) {
  const col = i.sc >= 7 ? "#16a34a" : i.sc >= 5 ? "#c58a00" : "#8a94a6";
  const u = safe(i.url), dl = i.slug ? "https://defillama.com/protocol/" + encodeURIComponent(i.slug) : "";
  const m = [i.tvl >= 1e5 ? `TVL ${money(i.tvl)}${Math.abs(i.gt) >= 5 ? ` (${pct(i.gt)} 7g)` : ""}` : "", i.v7 >= 1e5 ? `hacim 7g ${money(i.v7)}${Math.abs(i.gv) >= 5 ? ` (${pct(i.gv)})` : ""}` : "",
    i.f30 >= 1e4 ? `ücret 30g ${money(i.f30)}` : "", i.age != null ? `${i.age} gün önce listelendi` : ""].filter(Boolean).join(" · ");
  const isNew = i.seen && Date.now() / 1e3 - i.seen < 2 * 86400 && R.d?.early?.at && i.seen > (R.d.early.since || 0);
  return `<div class="rdrow" style="padding:9px 0;border-bottom:1px solid var(--line)">
    <div class="flex" style="gap:8px;align-items:flex-start;justify-content:flex-start">
      <span class="mono" style="min-width:38px;text-align:center;font-weight:700;border-radius:8px;padding:2px 4px;border:1px solid ${col};color:${col}" title="Erken airdrop adayı puanı">${num(i.sc, 1)}</span>
      <div style="flex:1;min-width:0">
        <b>${esc(i.name)}</b> <span class="pill">erken sinyal</span> · ${esc(i.cat || "")}${isNew ? ` <span class="pill" style="color:#16a34a">yeni</span>` : ""}
        <div class="sub" style="margin-top:2px">${esc(m)}</div>
        ${(i.chains || []).length ? `<div class="sub">Zincir: ${i.chains.map(esc).join(", ")}</div>` : ""}
        ${(i.raises || []).length ? `<div class="sub">Tur: ${i.raises.map(r => esc([r.round, r.amt ? money(r.amt) : "", r.lead ? "lider " + r.lead : "", r.inv].filter(Boolean).join(" · "))).join(" | ")}</div>` : ""}
        <div class="sub">${esc((i.why || []).join(", "))}</div>
        <div class="sub">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">site</a> · ` : ""}${i.tw ? `<a href="https://x.com/${esc(i.tw)}" target="_blank" rel="noopener">X</a> · ` : ""}${dl ? `<a href="${esc(dl)}" target="_blank" rel="noopener">DefiLlama</a> · ` : ""}<a href="#" data-rdres="${esc(i.id)}">🔎 ${RS.open[i.id] ? "araştırmayı kapat" : "araştır"}</a></div>
        ${RS.open[i.id] ? `<div class="rdres" style="margin-top:6px;padding:8px;border:1px solid var(--line);border-radius:10px">${RS.d[i.id] || `<span class="sub">araştırıyorum…</span>`}</div>` : ""}
      </div></div></div>`; }
/* araştırma: DefiLlama ayrıntısı (TVL geçmişi, zincirler, denetim, turlar) + radardaki haberler + kategoriye göre erken katılım yolu; Cyra varsa Claude ile web araması */
const HOW = { Dexs: "Likidite sağla ya da düzenli takas yap; çoğu DEX puanı hacim + LP süresine göre verir.", Derivatives: "Küçük tutarla düzenli işlem yap (hacim + açık pozisyon süresi); kaldıraç kullanma zorunluluğu yok.",
  Lending: "Küçük bir mevduat yap, mümkünse az borç al; puanlar çoğu zaman tutar × süre.", "Prediction Market": "Birkaç piyasada küçük tutarlı tahmin yap; düzenli kullanım önemli.",
  Bridge: "Farklı zincirler arasında birkaç kez küçük tutarla köprü kullan.", "Cross Chain Bridge": "Farklı zincirler arasında birkaç kez küçük tutarla köprü kullan.",
  Yield: "Kasaya küçük tutar yatır ve bırak; süre puanı artırır.", "Basis Trading": "Getiri tokenını (sentetik dolar vb.) tut; çoğu puan programı tutma süresine bakar.",
  "Liquid Staking": "Az miktar stake et ve likit tokenı DeFi'de kullan.", Launchpad: "Platformda hesap aç, katılım koşullarını oku; ön satışlarda dikkatli ol." };
async function research(i) {
  const out = [];
  try {
    const d = await (await fetch("https://api.llama.fi/protocol/" + encodeURIComponent(i.slug))).json();
    const tv = d.tvl || []; const last = tv.at(-1)?.totalLiquidityUSD || 0, m30 = tv.at(-31)?.totalLiquidityUSD || tv[0]?.totalLiquidityUSD || 0;
    if (last) out.push(`<div>TVL ${money(last)}${m30 ? ` · 30 gün önce ${money(m30)} (${pct((last / m30 - 1) * 100)})` : ""}</div>`);
    if (d.description) out.push(`<div class="sub">${esc(PA.trT ? PA.trT(d.description, 400) : d.description)}</div>`);
    out.push(`<div class="sub">Denetim: ${+d.audits ? d.audits + " denetim kaydı" : "kayıt yok (risk)"}${(d.hacks || []).length ? " · ⚠️ hack geçmişi var" : ""}${(d.github || []).length ? " · GitHub: " + d.github.slice(0, 2).map(g => `<a href="https://github.com/${esc(g)}" target="_blank" rel="noopener">${esc(g)}</a>`).join(", ") : ""}</div>`);
  } catch { out.push(`<div class="sub">DefiLlama ayrıntısı alınamadı.</div>`); }
  const nk = String(i.name || "").toLowerCase(), news = items().filter(x => nk.length >= 4 && (String(x.name || "").toLowerCase().includes(nk) || String(x.title || "").toLowerCase().includes(nk))).slice(0, 4);
  out.push(news.length ? `<div class="sub"><b>Haberlerde:</b> ${news.map(x => `${esc(x.title)}${safe(x.url) ? ` (<a href="${esc(x.url)}" target="_blank" rel="noopener">kaynak</a>)` : ""}`).join(" · ")}</div>` : `<div class="sub">Haber/duyuru akışında henüz geçmiyor: bu, erken olduğunun işareti olabilir.</div>`);
  out.push(`<div class="sub"><b>Erken katılım:</b> ${esc(HOW[i.cat] || "Ürünü küçük tutarla düzenli kullan; resmi X hesabındaki puan/testnet duyurularını takip et.")} Cüzdanı yalnızca resmi siteye bağla (DefiLlama'daki bağlantı), ayrı bir cüzdan kullan.</div>`);
  if (PA.cyra?.ask) out.push(`<button class="btn sm mt" data-rdcy="${esc(i.id)}">✦ Cyra ile derin araştır (web)</button>`);
  RS.d[i.id] = out.join(""); draw(); }
function row(i) {
  const col = i.sc >= 7 ? "#16a34a" : i.sc >= 5 ? "#c58a00" : "#8a94a6";
  const u = safe(i.url);
  return `<div class="rdrow" style="padding:9px 0;border-bottom:1px solid var(--line)">
    <div class="flex" style="gap:8px;align-items:flex-start;justify-content:flex-start">
      <span class="mono" style="min-width:38px;text-align:center;font-weight:700;border-radius:8px;padding:2px 4px;border:1px solid ${col};color:${col}" title="Airdrop adayı puanı">${num(i.sc, 1)}</span>
      <div style="flex:1;min-width:0">
        <b>${esc(i.name || "")}</b> <span class="pill">${i.k === "firsat" ? "fırsat" : "yatırım turu"}</span>
        ${i.amt ? ` · ${money(i.amt)}` : ""}${i.round ? ` · ${esc(i.round)}` : ""}${(i.cat || []).length ? ` · ${i.cat.map(esc).join("/")}` : ""}
        <div class="sub" style="margin-top:2px">${esc(i.title || "")}</div>
        ${i.lead ? `<div class="sub">Lider: ${esc(i.lead)}</div>` : ""}${i.inv ? `<div class="sub">Diğer: ${esc(i.inv)}</div>` : ""}
        <div class="sub">${(i.why || []).length ? esc(i.why.join(", ")) + " · " : ""}${ago(i.t)} · ${esc(i.src || "")}${u ? ` · <a href="${esc(u)}" target="_blank" rel="noopener">kaynak</a>` : ""}</div>
      </div></div></div>`; }
function draw() {
  const box = $("#radarBox"); if (!box) return;
  const all = items(), er = early().sort((a, b) => b.sc - a.sc);
  const F = { aday: [...er.filter(cand), ...all.filter(cand)].sort((a, b) => b.sc - a.sc || b.t - a.t), erken: er, firsat: all.filter(i => i.k === "firsat"), tur: all.filter(i => i.k !== "firsat"), hepsi: [...all, ...er] };
  const L = (F[R.f] || F.aday).slice(0, R.more ? 60 : 12);
  const s = R.d?.src; const asOf = R.d?.asOf ? trIso(R.d.asOf).slice(0, 16).replace("T", " ") + " UTC+3" : null;
  const seg = [["aday", "Adaylar"], ["erken", "Erken sinyal"], ["firsat", "Testnet / puan"], ["tur", "Yatırım turları"], ["hepsi", "Tümü"]].map(([k, l]) => `<button class="btn sm ${R.f === k ? "pri" : ""}" data-rdf="${k}">${l} (${F[k].length})</button>`).join(" ");
  box.innerHTML = `<div class="flex"><h2 style="margin:0">📡 Radar · yeni projeler ve airdrop fırsatları</h2><button class="btn sm" data-rdre>Yenile</button></div>
    <p class="sub" style="margin:4px 0 8px">Sunucu saatte bir haber sitelerini, Google Haberler'i ve X radar hesaplarını tarar; uygulama kapalıyken de çalışır. Yeni aday (tur puanı ≥ 6, testnet/puan fırsatı ≥ 5) çıkınca fiyat alarmlarının geldiği ntfy kanalına bildirim gelir (gece 00–07 arası sabaha bekletilir).
    ${asOf ? `Son tarama ${esc(asOf)}` : "Sunucu henüz taramadı (ilk tur saat başından sonra gelir)"}${s ? ` · kaynak ${s.rss}/${s.rssAll}, X ${s.x}/${s.xAll}` : ""}.</p>
    <div class="seg" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">${seg}</div>
    ${R.f === "erken" ? `<p class="sub" style="margin:2px 0 6px">Haberden önce: DefiLlama'da <b>tokenı olmayan</b> ama yeni listelenen ya da TVL/hacim/ücreti hızla büyüyen projeler (6 saatte bir${R.d?.early?.n ? `, ${R.d.early.n} tokensiz proje tarandı` : ""}). Puan: büyüklük + büyüme + yenilik + kategori + yeni zincir + yatırım turu.</p>` : ""}
    ${L.length ? L.map(i => i.k === "erken" ? erow(i) : row(i)).join("") : `<p class="sub">Bu filtrede kayıt yok. ${R.f === "aday" ? "“Tümü”ne bakabilirsin." : ""}</p>`}
    ${(F[R.f] || []).length > 12 ? `<button class="btn sm mt" data-rdmore>${R.more ? "Daha az" : "Daha fazla"}</button>` : ""}
    <p class="sub mt">Erken sinyal puanı ≥ 7 olan yeni bir proje listeye girince de bildirim gelir. Puan kural tabanlı tahmindir (erken aşama + üst düzey yatırımcı + airdrop yapan kategori + testnet/puan; tokenı varsa düşer). Projeyi kendin doğrula; sahte airdrop sitelerine ve cüzdan bağlatan bağlantılara dikkat.</p>`; }
document.addEventListener("click", async e => { const b = e.target.closest("[data-rdf],[data-rdre],[data-rdmore],[data-rdres],[data-rdcy]"); if (!b || !$("#radarBox")?.contains(b)) return;
  if (b.dataset.rdres || b.dataset.rdcy) { e.preventDefault(); const id = b.dataset.rdres || b.dataset.rdcy, i = early().find(x => x.id === id); if (!i) return;
    if (b.dataset.rdcy) { PA.cyra.ask(`${i.name} projesini derinlemesine araştır (web'de ara). Bilinenler: kategori ${i.cat}, zincirler ${(i.chains || []).join(", ")}, ${i.tvl ? "TVL yaklaşık " + money(i.tvl) + ", " : ""}${i.v7 ? "7 günlük hacim " + money(i.v7) + ", " : ""}DefiLlama'da tokenı görünmüyor. Şunları yaz: 1) tokenı var mı ya da token/TGE planı, 2) puan, testnet ya da airdrop programı var mı ve kuralları, 3) yatırımcılar ve ekip, 4) şimdi erken katılmak için adım adım ne yapmalıyım (yalnızca resmi bağlantılar), 5) riskler ve dolandırıcılık uyarıları, 6) benim için 0-10 öncelik puanı ve gerekçesi.`); return; }
    RS.open[id] = !RS.open[id]; draw(); if (RS.open[id] && !RS.d[id]) research(i); return; }
  if (b.dataset.rdf) { R.f = b.dataset.rdf; try { localStorage.setItem(KF, R.f); } catch { } draw(); return; }
  if (b.hasAttribute("data-rdmore")) { R.more = !R.more; draw(); return; }
  b.disabled = true; b.textContent = "Taranıyor…"; try { await PA.cyraOracle?.funding?.(true); } catch { } await load(true); });
setInterval(() => { if (PA.curTab?.() !== "airdrop" || document.hidden) return; load(false); }, 30e3);
PA.radar = { load, draw };
load(true);
})();
