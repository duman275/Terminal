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
const cand = i => i.sc >= 6 || (i.k === "firsat" && i.sc >= 5);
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
  const all = items(); const F = { aday: all.filter(cand), firsat: all.filter(i => i.k === "firsat"), tur: all.filter(i => i.k !== "firsat"), hepsi: all };
  const L = (F[R.f] || F.aday).slice(0, R.more ? 60 : 12);
  const s = R.d?.src; const asOf = R.d?.asOf ? trIso(R.d.asOf).slice(0, 16).replace("T", " ") + " UTC+3" : null;
  const seg = [["aday", "Adaylar"], ["firsat", "Testnet / puan"], ["tur", "Yatırım turları"], ["hepsi", "Tümü"]].map(([k, l]) => `<button class="btn sm ${R.f === k ? "pri" : ""}" data-rdf="${k}">${l} (${F[k].length})</button>`).join(" ");
  box.innerHTML = `<div class="flex"><h2 style="margin:0">📡 Radar · yeni projeler ve airdrop fırsatları</h2><button class="btn sm" data-rdre>Yenile</button></div>
    <p class="sub" style="margin:4px 0 8px">Sunucu saatte bir haber sitelerini, Google Haberler'i ve X radar hesaplarını tarar; uygulama kapalıyken de çalışır. Yeni aday (tur puanı ≥ 6, testnet/puan fırsatı ≥ 5) çıkınca fiyat alarmlarının geldiği ntfy kanalına bildirim gelir (gece 00–07 arası sabaha bekletilir).
    ${asOf ? `Son tarama ${esc(asOf)}` : "Sunucu henüz taramadı (ilk tur saat başından sonra gelir)"}${s ? ` · kaynak ${s.rss}/${s.rssAll}, X ${s.x}/${s.xAll}` : ""}.</p>
    <div class="seg" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">${seg}</div>
    ${L.length ? L.map(row).join("") : `<p class="sub">Bu filtrede kayıt yok. ${R.f === "aday" ? "“Tümü”ne bakabilirsin." : ""}</p>`}
    ${(F[R.f] || []).length > 12 ? `<button class="btn sm mt" data-rdmore>${R.more ? "Daha az" : "Daha fazla"}</button>` : ""}
    <p class="sub mt">Puan kural tabanlı tahmindir (erken aşama + üst düzey yatırımcı + airdrop yapan kategori + testnet/puan; tokenı varsa düşer). Projeyi kendin doğrula; sahte airdrop sitelerine ve cüzdan bağlatan bağlantılara dikkat.</p>`; }
document.addEventListener("click", async e => { const b = e.target.closest("[data-rdf],[data-rdre],[data-rdmore]"); if (!b || !$("#radarBox")?.contains(b)) return;
  if (b.dataset.rdf) { R.f = b.dataset.rdf; try { localStorage.setItem(KF, R.f); } catch { } draw(); return; }
  if (b.hasAttribute("data-rdmore")) { R.more = !R.more; draw(); return; }
  b.disabled = true; b.textContent = "Taranıyor…"; try { await PA.cyraOracle?.funding?.(true); } catch { } await load(true); });
setInterval(() => { if (PA.curTab?.() !== "airdrop" || document.hidden) return; load(false); }, 30e3);
PA.radar = { load, draw };
load(true);
})();
