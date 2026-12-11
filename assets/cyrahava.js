/* Cyra · hava durumu (v357, yalnızca sahibin cihazında; PA.cyraHava).
   Konumlar yalnızca cihazda (pa-cyra → st.hava.loc: {n, lat, lon}); kodda/depoda varsayılan konum YOK.
   Veri Open-Meteo (anahtarsız, CORS açık): yer arama geocoding-api.open-meteo.com, tahmin api.open-meteo.com.
   Üst çubukta (sağ üst) küçük rozet: ilk yerin simgesi + sıcaklığı, dokununca tüm yerlerin ayrıntısı (v362); 15 dk'da bir. Saatler Türkiye saati (TSİ, kullanıcı isteği v361). Cyra: "hava durumu", "yarın hava",
   "hava durumu <yer> ekle", "<yer> havasını sil". */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { esc } = PA, st = K.st, norm = K.norm;
const H = st.hava = Object.assign({ loc: [], on: true }, st.hava || {}); if (!Array.isArray(H.loc)) H.loc = [];
const save = () => K.save();
const act = (l, v) => `<button type="button" class="btn sm cyact" data-cya="${esc(v)}">${esc(l)}</button>`;
const WMO = { 0: ["☀️", "açık"], 1: ["🌤️", "az bulutlu"], 2: ["⛅", "parçalı bulutlu"], 3: ["☁️", "kapalı"], 45: ["🌫️", "sisli"], 48: ["🌫️", "kırağılı sis"],
  51: ["🌦️", "hafif çisenti"], 53: ["🌦️", "çisenti"], 55: ["🌦️", "yoğun çisenti"], 56: ["🌧️", "donan çisenti"], 57: ["🌧️", "donan çisenti"],
  61: ["🌧️", "hafif yağmur"], 63: ["🌧️", "yağmur"], 65: ["🌧️", "kuvvetli yağmur"], 66: ["🌧️", "donan yağmur"], 67: ["🌧️", "donan yağmur"],
  71: ["🌨️", "hafif kar"], 73: ["🌨️", "kar"], 75: ["❄️", "yoğun kar"], 77: ["🌨️", "kar taneleri"], 80: ["🌦️", "sağanak"], 81: ["🌧️", "kuvvetli sağanak"], 82: ["⛈️", "şiddetli sağanak"],
  85: ["🌨️", "kar sağanağı"], 86: ["❄️", "yoğun kar sağanağı"], 95: ["⛈️", "gök gürültülü fırtına"], 96: ["⛈️", "dolulu fırtına"], 99: ["⛈️", "dolulu fırtına"] };
const wx = c => WMO[c] || ["🌡️", "—"];
const GUN = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const C = {}; /* anahtar lat,lon → {t, d} */
const key = l => (+l.lat).toFixed(3) + "," + (+l.lon).toFixed(3);
async function getJ(u) { const c = new AbortController(), tm = setTimeout(() => c.abort(), 12000); try { const r = await fetch(u, { signal: c.signal, cache: "no-store" }); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); } finally { clearTimeout(tm); } }
async function geo(q) { const j = await getJ(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=tr&format=json`);
  return (j.results || []).map(r => ({ n: [r.name, r.admin2 && r.admin2 !== r.name ? r.admin2 : "", r.admin1, r.country_code !== "TR" ? r.country : ""].filter(Boolean).join(", "), lat: +r.latitude, lon: +r.longitude })); }
async function fc(l, force) { const k = key(l), c = C[k]; if (c && !force && Date.now() - c.t < 14 * 60e3) return c.d;
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${l.lat}&longitude=${l.lon}&timezone=Europe%2FIstanbul&forecast_days=7&wind_speed_unit=kmh` +
    "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,precipitation,is_day" +
    "&hourly=temperature_2m,precipitation_probability,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset";
  const d = await getJ(u); C[k] = { t: Date.now(), d }; return d; }
const r0 = x => x == null || !isFinite(x) ? "—" : Math.round(x);
const hh = s => String(s).slice(11, 16);
/* v363: küçük pencere: yer başına tek başlık satırı + 6 saatlik dilim (3 sa arayla) + 5 gün tek satır */
function block(l, d) {
  const cu = d.current || {}, [ic, tx] = wx(cu.weather_code), dy = d.daily || {}, hr = d.hourly || {};
  const now = Date.now(); let i0 = (hr.time || []).findIndex(t => Date.parse(t + ":00+03:00") >= now - 30 * 60e3); if (i0 < 0) i0 = 0;
  const hrs = []; for (let i = i0 + 3; i < Math.min(i0 + 19, (hr.time || []).length); i += 3) hrs.push(`<span class="hvh"><i>${hh(hr.time[i])}</i>${wx(hr.weather_code[i])[0]}<b>${r0(hr.temperature_2m[i])}°</b></span>`);
  const days = (dy.time || []).slice(1, 6).map((t, k) => { const i = k + 1, g = new Date(t + "T00:00:00Z").getUTCDay();
    return `<span class="hvh"><i>${GUN[g]}</i>${wx(dy.weather_code[i])[0]}<b>${r0(dy.temperature_2m_max[i])}°</b><i>${r0(dy.temperature_2m_min[i])}°</i></span>`; }).join("");
  const pp = dy.precipitation_probability_max?.[0];
  return `<div class="hvl"><div class="hvtop"><span class="hvic">${ic}</span><b class="hvbig">${r0(cu.temperature_2m)}°</b><div class="hvn"><b>${esc(l.n.split(",")[0])}</b><div class="sub">${esc(tx)} · ${r0(dy.temperature_2m_min?.[0])}/${r0(dy.temperature_2m_max?.[0])}°${pp != null ? ` · yağış %${r0(pp)}` : ""}</div></div></div>
    <div class="hvrow">${hrs.join("")}</div><div class="hvrow">${days}</div></div>`; }
const CSS = `header .row #hvChip,#hvChip{width:auto;min-width:0;padding:0 9px;display:inline-flex;align-items:center;gap:4px;padding:4px 9px;font-size:14px;white-space:nowrap}#hvChip .hvci{font-size:16px;line-height:1}#hvChip b{font-weight:700}
#hvPop{position:fixed;z-index:62;top:54px;right:8px;width:min(290px,calc(100vw - 16px));max-height:60vh;overflow:auto;padding:8px 10px;border-radius:12px;background:var(--card,#fff);border:1px solid var(--line,#8884);box-shadow:0 8px 24px #0005;font-size:13px}
#hvPop .hvhd{display:flex;justify-content:space-between;align-items:center;font-size:13px}#hvPop .hvhd .btn{padding:2px 8px;min-height:0}#hvPop .hvl{padding:5px 0;border-top:1px solid var(--line,#8884)}#hvPop .hvl:first-of-type{border-top:0}
#hvPop .hvtop{display:flex;gap:7px;align-items:center}#hvPop .hvic{font-size:20px;line-height:1}#hvPop .hvbig{font-size:18px}#hvPop .hvn{min-width:0;line-height:1.25}#hvPop .hvn .sub{font-size:11.5px}
#hvPop .hvrow{display:flex;gap:3px;padding-top:4px}#hvPop .hvh{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;font-size:11px;line-height:1.25;padding:2px 0;border-radius:6px;background:var(--bg2,#8881)}#hvPop .hvh i{font-style:normal;opacity:.7;font-size:10.5px}#hvPop .foot{font-size:10.5px;margin-top:3px}`;
let css = false, open = false;
const tsi = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(11, 16);
/* v362: Panel kartı yerine üst çubukta küçük rozet (ilk yer: simge + sıcaklık); dokununca ayrıntı penceresi */
async function chip(force) {
  document.getElementById("cyHava")?.remove();
  let el = document.getElementById("hvChip");
  if (H.on === false || !H.loc.length) { el?.remove(); document.getElementById("hvPop")?.remove(); return; }
  if (!css) { const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); css = true; }
  if (!el) { const at = document.getElementById("searchBtn"); if (!at) return; el = document.createElement("button"); el.type = "button"; el.className = "btn"; el.id = "hvChip";
    el.setAttribute("aria-label", "Hava durumu"); el.innerHTML = `<span class="hvci">🌡️</span><b>—</b>`; at.before(el); el.addEventListener("click", e => { e.stopPropagation(); toggle(); }); }
  try { const l = H.loc[0], d = await fc(l, force), cu = d.current || {};
    el.innerHTML = `<span class="hvci">${wx(cu.weather_code)[0]}</span><b>${r0(cu.temperature_2m)}°</b>`;
    el.title = `${l.n}: ${r0(cu.temperature_2m)}°C, ${wx(cu.weather_code)[1]} · ${tsi()} TSİ`; } catch { }
  if (open) pop(); }
async function pop() {
  let p = document.getElementById("hvPop");
  if (!p) { p = document.createElement("div"); p.id = "hvPop"; p.setAttribute("role", "dialog"); p.addEventListener("click", e => e.stopPropagation()); document.body.appendChild(p);
    p.innerHTML = `<div class="hvhd"><b>🌤️ Hava</b><button type="button" class="btn sm" data-hvx aria-label="Kapat">✕</button></div><div class="hvb sub">yükleniyor…</div>`;
    p.querySelector("[data-hvx]").addEventListener("click", () => toggle(false)); }
  const out = []; for (const l of H.loc) { try { out.push(block(l, await fc(l))); } catch (e) { out.push(`<div class="hvl"><b>${esc(l.n)}</b> <span class="sub">alınamadı (${esc(e.message || "ağ")})</span></div>`); } }
  const b = p.querySelector(".hvb"); if (b) b.outerHTML = `<div class="hvb">${out.join("")}<div class="sub foot">Open-Meteo · TSİ · ${tsi()}</div></div>`; }
function toggle(v) { open = v ?? !open; if (open) pop(); else document.getElementById("hvPop")?.remove(); }
document.addEventListener("click", () => { if (open) toggle(false); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && open) toggle(false); });
const card = chip;
setInterval(() => { if (!document.hidden) chip(); }, 15 * 60e3); setTimeout(chip, 4000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && H.loc.length) { const c = C[key(H.loc[0])]; if (!c || Date.now() - c.t > 15 * 60e3) chip(); } });

async function addPlace(q) {
  let r; try { r = await geo(q); } catch (e) { K.add("a", `Yer arayamadım (${esc(e.message || "ağ")}). İnternet bağlantını kontrol edip tekrar dener misin?`); return true; }
  if (!r.length) { K.add("a", `“${esc(q)}” diye bir yer bulamadım. Örneğin “hava durumu Kadıköy ekle” gibi ilçe ya da şehir adıyla dene.`); return true; }
  const tr = r.filter(x => !/, [A-Z]/.test(x.n)); const pick = (tr.length ? tr : r)[0];
  if (r.length > 1 && !(tr.length === 1)) { K.add("a", `“${esc(q)}” için şunları buldum, hangisi? ${r.slice(0, 5).map((x, i) => act(x.n, "hvadd:" + JSON.stringify(x))).join(" ")}`); return true; }
  return addLoc(pick); }
function addLoc(x) { if (H.loc.some(l => key(l) === key(x))) { K.add("a", `${esc(x.n)} zaten listede.`); return true; }
  H.loc.push({ n: x.n, lat: x.lat, lon: x.lon }); if (H.loc.length > 6) H.loc.shift(); H.on = true; save(); card(true);
  K.add("a", `✅ ${esc(x.n)} eklendi. Sağ üstte küçük hava rozetinde görünecek (dokununca ayrıntı açılır); “hava durumu” dediğinde de anlatırım.`); return true; }
K.ACTS.hvadd = v => { try { addLoc(JSON.parse(v)); } catch { } };
K.ACTS.hvrm = v => { const l = H.loc.splice(+v, 1)[0]; save(); card(); K.add("a", l ? `${esc(l.n)} listeden çıktı.` : "Bulamadım."); };
async function tell(when) {
  if (!H.loc.length) { K.add("a", `Hava durumu için önce yer ekleyelim: “hava durumu &lt;ilçe ya da şehir&gt; ekle” yaz (ör. “hava durumu Çankaya ekle”). Konum yalnızca bu cihazda kalır.`); return true; }
  const parts = []; for (const l of H.loc) { try { const d = await fc(l); const cu = d.current, dy = d.daily, i = when === "yarin" ? 1 : 0;
      if (when === "hafta") { parts.push(`<b>${esc(l.n)}</b>: ` + dy.time.slice(0, 7).map((t, k) => `${k ? GUN[new Date(t + "T00:00:00Z").getUTCDay()] : "bugün"} ${wx(dy.weather_code[k])[0]} ${r0(dy.temperature_2m_min[k])}–${r0(dy.temperature_2m_max[k])}°`).join(", ")); continue; }
      const [ic, tx] = wx(dy.weather_code[i]); const pp = dy.precipitation_probability_max?.[i];
      parts.push(`${ic} <b>${esc(l.n)}</b>: ${i ? "yarın" : `şu an ${r0(cu.temperature_2m)}°C, ${esc(wx(cu.weather_code)[1])} (hissedilen ${r0(cu.apparent_temperature)}°);`} ${i ? "" : "bugün "}${esc(tx)}, en düşük ${r0(dy.temperature_2m_min[i])}°, en yüksek ${r0(dy.temperature_2m_max[i])}°${pp != null ? `, yağış ihtimali %${r0(pp)}` : ""}${pp >= 50 ? " — şemsiyeni unutma" : ""}${dy.temperature_2m_max[i] <= 5 ? " — sıkı giyin" : ""}.`); }
    catch (e) { parts.push(`<b>${esc(l.n)}</b>: alınamadı (${esc(e.message || "ağ")}).`); } }
  K.add("a", parts.join("<br>") + `<br><span class="sub">Open-Meteo tahmini.</span>`); return true; }
K.HOOKS.unshift(async (q, n) => {
  if (!/\b(hava|havasi|havalar|weather|yagmur yagacak|kar yagacak|sicaklik kac|kac derece)\b/.test(n) || /hava ?(sahasi|yolu|yollari|yollarinin|yollarini|kuvvet|limani|kirliligi)|piyasa havasi|havasi nasil (btc|eth|piyasa)/.test(n)) return false;
  const rm = n.match(/^(.+?) hava(?:si|sini)? (?:durumunu )?(?:sil|kaldir|cikar)$/) || n.match(/hava durumu(?:ndan)? (.+?) (?:sil|kaldir|cikar)$/);
  if (rm) { const i = H.loc.findIndex(l => norm(l.n).includes(rm[1].trim())); if (i < 0) { K.add("a", "O yer listende yok."); return true; } return K.ACTS.hvrm(i), true; }
  const ad = n.match(/hava(?: durumu)?(?:na|ya)? (.+?) (?:ekle|kaydet)$/) || n.match(/^(.+?) (?:icin )?hava durumu(?:nu)? (?:ekle|kaydet)$/);
  if (ad) { const raw = String(q).replace(/^.*?hava(?:\s+durumu)?(?:na|ya)?\s+/i, "").replace(/\s+(için\s+)?(ekle|kaydet)\s*$/i, "").replace(/\s*hava durumu(nu)?\s*/i, " ").trim() || ad[1];
    for (const p of raw.split(/\s*(?:\/|,| ve )\s*/).filter(Boolean)) await addPlace(p); return true; }
  if (/(konumlar|yerler|listem)/.test(n) && /hava/.test(n)) { K.add("a", H.loc.length ? "Hava durumu yerlerin: " + H.loc.map((l, i) => `${esc(l.n)} ${act("✕", "hvrm:" + i)}`).join(" · ") : "Henüz yer eklemedin."); return true; }
  return tell(/yarin/.test(n) ? "yarin" : /(hafta|7 gun|bes gun|5 gun)/.test(n) ? "hafta" : ""); });
if (K.XT) { K.XT.tools.push({ name: "weather", description: "Kullanıcının cihazına kaydettiği yerler için hava durumu (şu an, bugün, yarın, 7 gün). add ile yeni yer ekler.", input_schema: { type: "object", properties: { when: { type: "string", enum: ["now", "tomorrow", "week"] }, add: { type: "string" } } } });
  K.XT.run.weather = async a => { if (a?.add) await addPlace(a.add); const out = []; for (const l of H.loc) { try { const d = await fc(l); out.push({ yer: l.n, simdi: d.current, gunluk: d.daily }); } catch (e) { out.push({ yer: l.n, hata: e.message }); } } return out; };
  Object.assign(K.XT.stat, { weather: "Hava durumuna bakıyorum" }); }
K.EXTRA?.push?.(() => `<div class="mt"><b>Hava durumu</b><div class="sub">${H.loc.length ? H.loc.map((l, i) => `${esc(l.n)} ${act("✕", "hvrm:" + i)}`).join(" · ") : "Yer yok."} Eklemek için Cyra'ya “hava durumu &lt;yer&gt; ekle” yaz. Konum yalnızca bu cihazda.</div></div>`);
PA.cyraHava = { H, card, tell, addPlace, fc, geo };
})();
