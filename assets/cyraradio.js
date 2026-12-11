/* Cyra · radyo (v348, yalnızca sahibin cihazında; PA.cyraRadio):
   "kral fm aç", "power türk çal", "trt fm aç", "pop radyo aç", "radyolar", "radyoyu kapat", "radyoyu favorilere ekle".
   İstasyonlar Radio Browser'dan (herkese açık, anahtarsız topluluk dizini; yalnızca istasyon adı/türü gider) bulunur,
   yayın Cybernetic'in içinde <audio> ile çalar: arka planda ve ekran kapalıyken sürer. Yalnızca https yayınlar (tarayıcı http'yi engeller).
   Favoriler yalnızca cihazda (st.rfav). Not: "piyasa radyosu" (Cyra'nın sesli piyasa yayını) cyraoracle.js'te. */
"use strict";
(() => {
const K = PA.cyra?.k, M = PA.cyraMusic; if (!K || !M) return;
const { esc } = PA, st = K.st, norm = K.norm, enc = encodeURIComponent;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const R = PA.cyraRadio = { cache: new Map() };
st.rfav = Array.isArray(st.rfav) ? st.rfav : [];
const act = (l, v) => `<button type="button" class="btn sm cyact" data-cya="${esc(v)}">${esc(l)}</button>`;
const HOSTS = ["https://de1.api.radio-browser.info", "https://fi1.api.radio-browser.info", "https://de2.api.radio-browser.info"];
const PRE = ["Kral FM", "Kral Pop", "Power FM", "Power Türk", "Virgin Radio", "Joy Türk", "Süper FM", "Metro FM", "Best FM", "Radyo Fenomen", "Number One", "Show Radyo", "Slow Türk", "TRT FM", "TRT Radyo 3", "TRT Türkü", "Radyo Eksen", "Açık Radyo", "Pal Station", "Radyo Seymen", "Alem FM", "Radyo D", "Kafa Radyo"];
/* dizinde https yayını olmazsa yedek adres (istasyonun kendi yayın sunucusu; HLS) */
const DIRECT = { "kafa radyo": [{ t: "Kafa Radyo", url: "https://moondigitaledge.radyotvonline.net/kafaradyo/playlist.m3u8", home: "https://www.kafaradyo.com", hls: true, fm: "Gaziantep FM 102.7" }] };
/* v355: kullanıcı isteğiyle Kafa Radyo (Gaziantep 102.7 FM; Kafa Radyo'nun kendi duyurusu) favorilere bir kez eklenir */
if (!st.rfavKafa) { st.rfavKafa = 1; const k = DIRECT["kafa radyo"][0]; if (!st.rfav.some(f => /kafa/i.test(f.t))) st.rfav.unshift({ t: k.t, url: k.url, home: k.home, fm: k.fm, hls: true }); K.save(); }
const GEN = { pop: "pop", rock: "rock", caz: "jazz", jazz: "jazz", klasik: "classical", "klasik muzik": "classical", turku: "turkish folk", "halk muzigi": "turkish folk", arabesk: "arabesk", rap: "hip hop", "hip hop": "hip hop", hiphop: "hip hop", lounge: "lounge", chill: "chillout", slow: "slow", haber: "news", elektronik: "electronic", dans: "dance", "turk sanat": "turkish classical", "sanat muzigi": "turkish classical", "90lar": "90s", "80ler": "80s" };
const canHls = (() => { try { return !!document.createElement("audio").canPlayType("application/vnd.apple.mpegurl"); } catch { return false; } })();
const getJ = async (u, ms = 8000) => { const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(u, { signal: ac.signal, credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } };
async function search(q, tag) {
  const key = (tag ? "t:" : "n:") + norm(q); const c = R.cache.get(key); if (c && Date.now() - c.t < 6 * 3600e3) return c.l;
  const qs = (cc) => new URLSearchParams({ ...(tag ? { tag } : { name: q }), ...(cc ? { countrycode: "TR" } : {}), hidebroken: "true", order: "clickcount", reverse: "true", limit: "25" });
  const one = cc => Promise.any(HOSTS.map(h => getJ(`${h}/json/stations/search?${qs(cc)}`).then(j => { if (!Array.isArray(j)) throw 0; return j; })));
  let l = []; try { l = await one(true); } catch { }
  if (!l.length && !tag) try { l = await one(false); } catch { }
  const nq = norm(q);
  l = l.map(x => ({ t: String(x.name || "").trim().slice(0, 80), url: String(x.url_resolved || x.url || ""), home: /^https:\/\//.test(x.homepage || "") ? x.homepage : "", hls: !!x.hls || /\.m3u8(\?|$)/i.test(x.url_resolved || ""), ok: x.lastcheckok !== 0, br: +x.bitrate || 0, clicks: +x.clickcount || 0, uuid: x.stationuuid }))
    .filter(x => x.t && /^https:\/\//.test(x.url) && x.ok && (!x.hls || canHls))
    .map(x => ({ ...x, sc: (tag ? 0 : (norm(x.t) === nq ? 3 : norm(x.t).startsWith(nq) ? 2 : norm(x.t).includes(nq) ? 1 : 0)) * 1e6 + x.clicks }))
    .sort((a, b) => b.sc - a.sc);
  if (!tag) for (const [k, v] of Object.entries(DIRECT)) if (nq.includes(k) || k.includes(nq) && nq.length > 3) l.push(...v.filter(x => !x.hls || canHls).map(x => ({ ...x, sc: 0, clicks: 0 })));
  const seen = new Set(); l = l.filter(x => !seen.has(x.url) && seen.add(x.url)).slice(0, 8);
  R.cache.set(key, { t: Date.now(), l }); if (R.cache.size > 60) R.cache.delete(R.cache.keys().next().value); return l; }
const playing = () => !!M.playing && M.cur?.k === "r";
/* çalamazsa sıradaki aday (yayın kapalı / biçim desteklenmiyor) */
function tune(list, i = 0) {
  const x = list[i]; if (!x) return false; R.list = list; R.i = i; R.st = x;
  M.mode = "radyo"; M.playItem({ k: "r", url: x.url, t: "📻 " + x.t, home: x.home }); st.rlast = { t: x.t, url: x.url, home: x.home }; K.save();
  const a = M.au; if (a) { const tok = R.tok = {}; const bad = () => { if (R.tok !== tok || !playing()) return; a.removeEventListener("error", bad); if (list[i + 1]) { PA.toast?.(`${x.t} açılmadı, başka yayın deniyorum`); tune(list, i + 1); } else K.add("a", `“${esc(x.t)}” yayınına bağlanamadım${nm()} (istasyon kapalı ya da yayın adresi değişmiş olabilir).${x.home ? ` <a class="btn sm cyact" href="${esc(x.home)}" target="_blank" rel="noopener">Radyonun sitesi</a>` : ""}`); };
    a.addEventListener("error", bad); setTimeout(() => a.removeEventListener("error", bad), 15000); }
  return true; }
async function play(q, tag) {
  K.add("a", `📻 “${esc(q)}” istasyonunu arıyorum…`);
  const l = await search(q, tag);
  if (!l.length) { K.add("a", `“${esc(q)}” için çalabileceğim bir yayın bulamadım${nm()} (istasyon dizinine ulaşamadım ya da güvenli https yayını yok). ${act("📻 Radyo listesi", "rlist:1")}`); return true; }
  tune(l, 0);
  K.add("a", `📻 <b>${esc(l[0].t)}</b> çalıyor${nm()}. Cybernetic'in içinde çalar; arka plana alsan ya da ekranı kapatsan da sürer. Altta çubuk var (⏸ duraklat, ＋ favorilere ekle, ✕ kapat).${(() => { /* v360: aynı adlı adaylar (aynı istasyonun yedek yayın adresleri) gösterilmez; yayın koparsa kendiliğinden onlara geçilir */
    const nn = x => norm(String(x.t || "").replace(/^📻\s*/, "")).replace(/\b(fm|radyo|radio|canli|live|tr|turkiye)\b/g, "").replace(/\s+/g, " ").trim(), seen = new Set([nn(l[0])]);
    const o = l.map((x, k) => [x, k]).slice(1).filter(([x]) => { const k2 = nn(x); if (seen.has(k2)) return false; seen.add(k2); return true; }).slice(0, 3);
    return o.length ? `<br><span class="sub">Başka istasyon: ${o.map(([x, k]) => act(x.t, "rpick:" + k)).join(" ")}</span>` : ""; })()}`);
  return true; }
function fav(x) { x = x || R.st || st.rlast; if (!x?.url) { PA.toast?.("Çalan radyo yok"); return false; } if (st.rfav.some(f => f.url === x.url)) { PA.toast?.("Zaten favorilerde"); return false; }
  st.rfav.push({ t: String(x.t || "").replace(/^📻\s*/, ""), url: x.url, home: x.home || "", fm: x.fm || "" }); if (st.rfav.length > 30) st.rfav.shift(); K.save(); PA.toast?.("Radyo favorilere eklendi"); return true; }
M.radioFav = fav;
const listHtml = () => `📻 <b>Radyolar</b>${nm()} (Cybernetic'in içinde, arka planda da çalar):` +
  (st.rfav.length ? `<div class="sub mt">Favorilerin</div><div class="cypl">${st.rfav.map((x, i) => `<div class="cyplr"><span class="t">${esc(x.t)}${x.fm ? ` <span class="sub">· ${esc(x.fm)}</span>` : ""}</span>${act("▶", "rfav:" + i)}${act("✕", "rfrm:" + i)}</div>`).join("")}</div>` : "") +
  `<div class="sub mt">Popüler</div><div>${PRE.map(x => act(x, "rq:" + x)).join(" ")}</div>` +
  `<div class="sub mt">Türe göre</div><div>${["pop", "rock", "caz", "klasik", "türkü", "arabesk", "rap", "lounge", "slow", "haber"].map(g => act(g, "rg:" + g)).join(" ")}</div>` +
  `<span class="sub">İstediğin istasyonu adıyla da söyleyebilirsin: “<i>metro fm aç</i>”.</span>`;
K.ACTS.rlist = () => K.add("a", listHtml());
K.ACTS.rq = v => play(v);
K.ACTS.rg = v => play(v + " radyo", GEN[norm(v)] || norm(v));
K.ACTS.rpick = v => { if (R.list?.[+v]) { tune(R.list, +v); K.add("a", `📻 <b>${esc(R.list[+v].t)}</b> çalıyor.`); } };
K.ACTS.rfav = v => { const x = st.rfav[+v]; if (x) { tune([x], 0); K.add("a", `📻 <b>${esc(x.t)}</b> çalıyor.`); } };
K.ACTS.rfrm = v => { const x = st.rfav.splice(+v, 1)[0]; K.save(); K.add("a", x ? `“${esc(x.t)}” favorilerden çıktı.` : "Bulamadım."); };

const PRN = PRE.map(x => [norm(x), x]).sort((a, b) => b[0].length - a[0].length);
const VERB = /(^|\s)(ac|acar misin|acsana|cal|calar misin|calsana|dinlet|dinle|oynat|baslat|koy|koysana|ac bakalim)$/;
K.HOOKS.unshift(async (q, n) => {
  n = n.replace(/\bkafaradyo(yu|u)?\b/g, "kafa radyo").replace(/\bkafa radyoyu\b/g, "kafa radyo");
  if (/(piyasa|cyra|borsa|kripto) radyo/.test(n)) return false;
  const hasR = /\bradyo/.test(n), hasFm = /\bfm\b/.test(n), pre = PRN.find(([k]) => n.includes(k));
  if (!hasR && !hasFm && !pre) return false;
  if (/(kapat|durdur|sustur|bitir|kes)\b/.test(n) && (hasR || hasFm || pre)) { if (!playing()) { if (K.st?.orc?.radio?.on) return false; /* piyasa radyosu → cyraoracle */ K.add("a", "📻 Şu an çalan bir radyo yok."); return true; } M.stop(); K.add("a", "📻 Radyoyu kapattım."); return true; }
  if (/(duraklat|beklet)/.test(n) && playing()) { if (!M.paused) M.toggle(); K.add("a", "⏸ Duraklattım."); return true; }
  if (/favori/.test(n)) { if (/(ekle|kaydet)/.test(n)) { K.add("a", fav() ? `⭐ “${esc((R.st || st.rlast)?.t)}” radyo favorilerine eklendi.` : "Çalan bir radyo yok ya da zaten favorilerde."); return true; } K.add("a", listHtml()); return true; }
  if (/(nedir|ne demek|nasil calis)/.test(n)) return false;
  if (/^(radyo|radyolar|radyo listesi|radyolari goster|radyo ac|radyo dinle|radyo dinlemek istiyorum|radyo cal|bir radyo ac|radyo acar misin|radyoyu ac|radyo dinlet)$/.test(n)) {
    if (st.rlast && /^(radyoyu ac)$/.test(n)) { tune([st.rlast], 0); K.add("a", `📻 Son dinlediğin <b>${esc(st.rlast.t)}</b> çalıyor. ${act("📻 Radyo listesi", "rlist:1")}`); return true; }
    K.add("a", listHtml()); return true; }
  if (/(baska|diger|sonraki) (radyo|istasyon|yayin)/.test(n) && R.list?.length > 1) { const i = (R.i + 1) % R.list.length; tune(R.list, i); K.add("a", `📻 <b>${esc(R.list[i].t)}</b> çalıyor.`); return true; }
  if (!VERB.test(n) && !/dinlemek istiyorum|acsana$/.test(n) && !(pre && n.trim() === pre[0])) return false;
  /* tür: "pop radyo aç", "caz radyosu çal" */
  const g = Object.keys(GEN).sort((a, b) => b.length - a.length).find(k => new RegExp(`(^|\\s)${k} (radyo|radyosu|radyosunu|muzik radyo)`).test(n));
  if (g && !pre) return play(g + " radyo", GEN[g]);
  if (pre) return play(pre[1]);
  const name = q.replace(/^\s*(?:hey |selam )?cyra[\s,:]*/i, "").replace(/\b(radyosunu|radyosu|radyoyu|radyo|açar mısın|acar misin|açsana|acsana|aç|ac|çalar mısın|calar misin|çalsana|calsana|çal|cal|dinlet|dinle|oynat|başlat|baslat|koysana|koy|lütfen|lutfen|bana|bir)\b/gi, " ").replace(/[,.!?]+/g, " ").replace(/\s+/g, " ").trim();
  if (!name || name.length < 2) { K.add("a", listHtml()); return true; }
  return play(name + (hasFm && !/\bfm\b/i.test(name) ? " FM" : "")); });

if (K.XT) { K.XT.tools.push({ name: "radio_station", description: "Müzik radyosu: istasyon adıyla (ör. 'Kral FM', 'TRT FM') ya da türle (pop, rock, caz…) bulup Cybernetic'in içinde çalar (arka planda sürer), kapatır ya da listeyi gösterir. Kullanıcının 'piyasa radyosu' isteği için değil.", input_schema: { type: "object", properties: { action: { type: "string", enum: ["play", "stop", "list"] }, query: { type: "string" }, genre: { type: "string" } }, required: ["action"] } });
  K.XT.run.radio_station = async a => { if (a?.action === "stop") { if (playing()) M.stop(); return { durdu: true }; } if (a?.action === "list") { K.add("a", listHtml()); return { gosterildi: true }; }
    const g = a?.genre && (GEN[norm(a.genre)] || norm(a.genre)); await play(String(a?.query || a?.genre || "radyo"), g || undefined); return { caliyor: playing(), istasyon: R.st?.t || null }; };
  Object.assign(K.XT.stat, { radio_station: "radyoyu ayarlıyorum" }); }
/* v355: aynı istasyonun başka yayın adresine geç (yeniden bağlanma 3 kez tutmazsa cyramusic çağırır) */
R.alt = () => { const l = R.list, i = R.i; if (!l || l.length < 2 || !playing()) return false; const base = norm(R.st?.t || "").split(" ").slice(0, 2).join(" ");
  for (let k = 1; k < l.length; k++) { const j = (i + k) % l.length; if (!base || norm(l[j].t).includes(base) || l[j].t === R.st?.t) { PA.toast?.("Yayın takıldı, aynı radyonun başka yayınına geçiyorum"); tune(l, j); return true; } } return false; };
Object.assign(R, { search, play, tune, fav, playing, PRE });
})();
