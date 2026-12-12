/* Cyra · müzik (yalnızca sahibin cihazında; PA.cyraMusic):
   "candan erçetin gamsız hayat aç", "şarkı aç tarkan kuzu kuzu", "… çal", "müziği durdur", "sonraki şarkı".
   Şarkı YouTube'da aranır (yalnızca şarkı adı gider: Piped / Invidious arama servisleri ya da YouTube arama sayfası herkese açık aracılar üzerinden),
   bulunan video YouTube'un kendi çerçevesinde (youtube-nocookie.com) küçük oynatıcıda açılır. Bulunamazsa YouTube / YouTube Music / Spotify bağlantıları.
   Oynatıcı Cyra panelinden bağımsızdır (panel kapansa da çalar). v346: varsayılan olarak şarkı telefondaki YouTube Music / YouTube uygulamasında açılır (Premium: reklamsız, arka planda); "uygulama içinde çal" ayarıyla eski gömülü oynatıcı. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { esc } = PA, st = K.st, norm = K.norm;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const enc = encodeURIComponent;
const M = PA.cyraMusic = PA.cyraMusic || { q: "", list: [], i: 0, wait: 0, cache: new Map() };

/* ---------- arama ---------- */
const ytParse = html => { const out = [], seen = new Set(), re = /"videoRenderer":\{"videoId":"([\w-]{11})"[\s\S]{0,3000}?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g; let m;
  while ((m = re.exec(html)) && out.length < 8) { if (seen.has(m[1])) continue; seen.add(m[1]); let t = m[2]; try { t = JSON.parse('"' + m[2] + '"'); } catch { } out.push({ id: m[1], title: t }); }
  if (!out.length) { const r2 = /"videoId":"([\w-]{11})"/g; while ((m = r2.exec(html)) && out.length < 5) if (!seen.has(m[1])) { seen.add(m[1]); out.push({ id: m[1], title: "" }); } }
  return out; };
const PIPED = ["https://pipedapi.kavin.rocks", "https://api.piped.private.coffee", "https://pipedapi.adminforge.de"];
const INV = ["https://inv.nadeko.net", "https://invidious.nerdvpn.de", "https://yewtu.be"];
const PROX = [u => "https://api.codetabs.com/v1/proxy?quest=" + enc(u), u => "https://corsproxy.io/?url=" + enc(u), u => "https://api.allorigins.win/raw?url=" + enc(u)];
const get = async (u, type, ms = 9000) => { const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(u, { signal: ac.signal, referrerPolicy: "no-referrer", credentials: "omit" }); if (!r.ok) throw new Error(r.status); return type === "json" ? await r.json() : await r.text(); } finally { clearTimeout(t); } };
async function search(q) {
  const key = norm(q); const c = M.cache.get(key); if (c) return c;
  const yt = "https://www.youtube.com/results?search_query=" + enc(q);
  const tries = [
    ...PIPED.map(b => async () => { const j = await get(`${b}/search?q=${enc(q)}&filter=videos`, "json"); const l = (j?.items || []).filter(x => /watch\?v=/.test(x.url || "")).map(x => ({ id: x.url.split("v=")[1].slice(0, 11), title: x.title || "", dur: x.duration })); if (!l.length) throw 0; return l; }),
    ...INV.map(b => async () => { const j = await get(`${b}/api/v1/search?q=${enc(q)}&type=video`, "json"); const l = (Array.isArray(j) ? j : []).filter(x => x.videoId).map(x => ({ id: x.videoId, title: x.title || "", dur: x.lengthSeconds })); if (!l.length) throw 0; return l; }),
    ...PROX.map(p => async () => { const l = ytParse(await get(p(yt), "text", 12000)); if (!l.length) throw 0; return l; })];
  let list = null; try { list = await Promise.any(tries.map(f => f())); } catch { }
  list = (list || []).filter(x => /^[\w-]{11}$/.test(x.id)).slice(0, 6); if (list.length) { M.cache.set(key, list); if (M.cache.size > 40) M.cache.delete(M.cache.keys().next().value); }
  return list; }

/* ---------- oynatıcı (Cyra panelinden bağımsız) ----------
   kaynak: YouTube (çerçeve, yalnızca ses görünümü varsayılan) ya da kullanıcının kendi dosyası (IndexedDB'de, <audio> ile; internetsiz ve arka planda da çalar).
   görünüm: "bar" (küçük çubuk; varsayılan) · "video" (klip görünür) · "mini" (alta alınmış 🎵 düğmesi) */
const links = q => `<a class="btn sm" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${enc(q)}">YouTube</a> <a class="btn sm" target="_blank" rel="noopener" href="https://music.youtube.com/search?q=${enc(q)}">YouTube Music</a> <a class="btn sm" target="_blank" rel="noopener" href="https://open.spotify.com/search/${enc(q)}">Spotify</a>`;
const ICON_P = "⏸", ICON_R = "▶";
st.pl = Array.isArray(st.pl) ? st.pl : [];   /* oynatma listesi: [{k:"yt", id, t} | {k:"f", fk, t}] yalnızca cihazda */
function box() { let b = document.getElementById("cymus"); if (b) return b;
  b = document.createElement("div"); b.id = "cymus"; b.hidden = true; b.setAttribute("role", "region"); b.setAttribute("aria-label", "Cyra müzik oynatıcısı");
  b.innerHTML = `<button type="button" class="cymfab" data-cym="up" title="Müzik çaları aç" aria-label="Müzik çaları aç">🎵</button>
    <div class="cymh"><span class="cymeq" aria-hidden="true"><i></i><i></i><i></i></span><span class="cymt"></span>
    <button type="button" class="btn sm" data-cym="pp" title="Duraklat / devam" aria-label="Duraklat / devam">${ICON_P}</button>
    <button type="button" class="btn sm" data-cym="next" title="Sonraki" aria-label="Sonraki">⏭</button>
    <button type="button" class="btn sm" data-cym="add" title="Oynatma listesine ekle" aria-label="Oynatma listesine ekle">＋</button>
    <button type="button" class="btn sm" data-cym="min" title="Alta al" aria-label="Alta al">▾</button>
    <button type="button" class="btn sm" data-cym="close" title="Kapat" aria-label="Müziği kapat">✕</button></div>
    <div class="cymv"></div><div class="cyml"></div>`;
  document.body.appendChild(b);
  b.addEventListener("click", e => { const x = e.target.closest("[data-cym]"); if (!x) return; const a = x.dataset.cym;
    if (a === "close") stop(); else if (a === "next") next(); else if (a === "pp") toggle(); else if (a === "add") { if (M.cur?.k === "r") { M.radioFav?.(M.cur); return; } const r = plAdd(M.cur); PA.toast?.(r ? "Oynatma listesine eklendi" : "Zaten listede"); }
    else if (a === "vid") view(st.musView === "video" ? "bar" : "video"); else if (a === "min") view("mini"); else if (a === "up") view(M.lastView || "bar"); });
  return b; }
function view(v) { const b = box(); if (v === "video") v = "bar"; /* v347: klip gösterilmez (kullanıcı isteği) */ b.classList.remove("cymv-bar", "cymv-video", "cymv-mini"); b.classList.add("cymv-" + v);
  if (v !== "mini") { M.lastView = v; st.musView = v; K.save(); } else M.lastView = st.musView || "bar"; }
/* YouTube çerçevesine komut ve olay dinleme (enablejsapi=1; ayrı betik yüklenmez) */
const YTO = "https://www.youtube-nocookie.com";
const ifr = () => document.querySelector("#cymus iframe");
const cmd = f => { try { ifr()?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: f, args: "" }), YTO); } catch { } };
addEventListener("message", e => { if (e.origin !== YTO || !M.playing || M.cur?.k !== "yt") return; let d; try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
  const ps = d?.event === "onStateChange" ? d.info : d?.event === "infoDelivery" ? d.info?.playerState : undefined; if (ps == null) return;
  if (M.duck && ps !== 0) return;
  if (ps === 0) ended(); else if (ps === 1 && M.paused) { M.paused = false; setPP(); } else if (ps === 2 && !M.paused) { M.paused = true; setPP(); } });
function setPP() { const b = document.querySelector('#cymus [data-cym="pp"]'); if (b) b.textContent = M.paused ? ICON_R : ICON_P; document.getElementById("cymus")?.classList.toggle("cympaused", !!M.paused); }
function toggle() { M.paused = !M.paused; M.userPause = M.paused ? Date.now() : 0; if (M.cur?.k !== "yt") { if (M.paused) M.au?.pause(); else M.au?.play().catch(() => { }); } else cmd(M.paused ? "pauseVideo" : "playVideo"); setPP(); }
const audio = () => { if (M.au) return M.au; const a = M.au = new Audio(); a.preload = "auto"; a.setAttribute("playsinline", "");
  a.addEventListener("ended", () => ended()); a.addEventListener("pause", () => { if (M.cur?.k !== "yt" && !a.ended && !M.paused && !M.duck) {
    /* v355: canlı yayında veri bitince (çekim zayıf, ağ değişti) tarayıcı kendisi duraklatır → duraklatılmış sayma, bekçi yeniden bağlar.
       Veri varken gelen duraklatma (kulaklık çıkarıldı, telefon araması) gerçek duraklatmadır: hoparlörden kendiliğinden çalmayız. */
    if (M.cur?.k === "r" && a.readyState < 3) { M.netPause = Date.now(); return; }
    /* v439: kendi yaptığımız duraklatma (yeniden bağlanma, geçiş) sayılmaz */
    if (Date.now() - (M.selfPause || 0) < 2500) return;
    /* v439: kulaklık çıkarıldıysa (aygıt değişti) gerçek duraklatma: hoparlörden kendiliğinden çalmayız */
    if (Date.now() - (M.devAt || 0) < 4e3) { M.paused = true; setPP(); return; }
    /* v439: sistem ses odağını aldı (Cyra/Vega konuşması, bildirim, kısa ses, arama): kullanıcı durdurmadı → kendiliğinden devam */
    M.intAt = Date.now(); resumeSoon(); } });
  a.addEventListener("playing", () => { M.netPause = 0; M.live = Date.now(); });
  a.addEventListener("waiting", () => { if (M.cur?.k === "r") M.waitAt = Date.now(); });
  a.addEventListener("play", () => { if (M.paused) { M.paused = false; setPP(); } });
  a.addEventListener("error", () => { if (M.cur?.k === "r" && M.playing && !M.paused && Date.now() - (M.playing || 0) > 15e3) ended(); });   /* v352: yayın hatası → yeniden bağlan */
  return a; };
let resT = 0;
function resumeSoon(n = 0) { clearTimeout(resT); const W = [1500, 4e3, 8e3, 15e3, 30e3, 60e3, 90e3, 120e3, 180e3, 240e3]; if (n >= W.length) return;
  resT = setTimeout(() => { const a = M.au; if (!a || !M.playing || M.paused || M.cur?.k === "yt" || !a.paused) return;
    if ((PA.cyraAnySpeaking || PA.cyraSpeaking)?.()) return resumeSoon(n);   /* konuşma sürüyor: bitmesini bekle (sesi zaten kısık) */
    a.play().then(() => { M.intAt = 0; }).catch(() => { if (M.cur?.k === "r" && n >= 1) reconnect("kesinti"); resumeSoon(n + 1); }); }, W[n]); }
try { navigator.mediaDevices?.addEventListener?.("devicechange", () => { M.devAt = Date.now(); }); } catch { }
function media(t) { try { const ms = navigator.mediaSession; if (!ms) return; ms.metadata = new MediaMetadata({ title: "∞ " + String(t || "").replace(/^\s*(?:📻|🎵|🎶|🎧|▶️?|∞)\s*/u, ""), artist: "Cybernetic", album: "Cyra", artwork: PA.cyraArt?.() || [] });
    ms.setActionHandler("play", () => { if (M.paused) toggle(); }); ms.setActionHandler("pause", () => { if (!M.paused) toggle(); }); ms.setActionHandler("nexttrack", () => next()); ms.setActionHandler("stop", () => stop()); } catch { } }
/* v346: YouTube Premium'da reklamsız ve arka planda çalma yalnızca YouTube'un kendi uygulamasında olur (gömülü oynatıcı oturum açmaz).
   st.ytOut: "music" (YouTube Music uygulaması, varsayılan) | "yt" (YouTube uygulaması) | "in" (uygulama içi oynatıcı). */
const UA = navigator.userAgent || "", AND = /Android/i.test(UA);
const OUT = () => { const o = st.ytOut || "music"; return o === "spotify" ? "music" : o; };   /* v348: "spotify" → cyraspot.js (bağlı değilse YouTube Music) */
const ext = () => OUT() !== "in";
function extUrl(ids, tgt = OUT()) {
  ids = ids.filter(x => /^[\w-]{11}$/.test(x)).slice(0, 50); if (!ids.length) return null;
  const one = ids.length === 1, mus = tgt === "music" && one;
  const web = mus ? `https://music.youtube.com/watch?v=${ids[0]}` : one ? `https://www.youtube.com/watch?v=${ids[0]}` : `https://www.youtube.com/watch_videos?video_ids=${ids.join(",")}`;
  return { web, href: web }; }
const appName = (n = 1) => OUT() === "music" && n === 1 ? "YouTube Music" : "YouTube";
const extBtn = (x, n = 1) => x ? `<a class="btn sm cyact" href="${esc(x.href)}" target="_blank" rel="noopener">▶ ${appName(n)} uygulamasında çal</a>` : "";
function openExt(ids, t) {
  const x = extUrl(ids); if (!x) return null; M.ext = { x, n: ids.length, t }; K.quietAt = Date.now();
  if (M.playing) stop();
  /* v347: Cybernetic'in kendi penceresi asla YouTube'a gitmez (eskiden uygulama açılamayınca YouTube Music sitesi pencereyi kaplıyordu).
     Yalnızca yeni pencere/uygulama: dokunuş süresi geçmişse tarayıcı engeller, o zaman mesajdaki düğme açar. */
  try { if (navigator.userActivation?.isActive !== false) window.open(x.href, "_blank", "noopener"); } catch { }
  return x; }
async function playItem(it) {
  if (!it) return false;
  if (it.k === "yt" && ext()) return !!openExt([it.id], it.t);
  if (it.k === "yt") M.alt?.pause?.();
  const b = box(); b.hidden = false; M.cur = it; M.paused = false;
  b.querySelector(".cymt").textContent = it.t || M.q || "Müzik";
  M.playing = Date.now(); M.duck = false;
  if (it.k === "r") { /* v348 radyo: canlı yayın <audio> ile (arka planda / ekran kapalıyken çalar) */
    M.alt?.pause?.(); b.querySelector(".cymv").innerHTML = ""; b.querySelector(".cyml").innerHTML = it.home ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(it.home)}">Radyonun sitesi</a>` : ""; view(st.musView === "mini" ? "mini" : "bar");
    const a = audio(); if (M.url) { URL.revokeObjectURL(M.url); M.url = null; } M.rtry = 0; a.src = it.url; a.play().catch(() => { M.paused = true; setPP(); });
  } else if (it.k === "f") {
    M.alt?.pause?.(); b.querySelector(".cymv").innerHTML = ""; b.querySelector(".cyml").innerHTML = ""; view(st.musView === "mini" ? "mini" : "bar");
    const blob = await idb("get", it.fk).catch(() => null); if (!blob) { PA.toast?.("Dosya bu cihazda bulunamadı"); M.miss = (M.miss || 0) + 1; if (M.mode !== "liste" || M.miss >= (M.order?.length || 1)) { M.miss = 0; stop(); return; } return ended(); }
    M.miss = 0;
    const a = audio(); if (M.url) URL.revokeObjectURL(M.url); M.url = URL.createObjectURL(blob); a.src = M.url; a.play().catch(() => { M.paused = true; setPP(); });
  } else {
    if (M.au && !M.au.paused) { M.selfPause = Date.now(); M.au.pause(); }
    view(st.musView === "mini" ? "mini" : "bar");
    b.querySelector(".cymv").innerHTML = `<iframe src="${YTO}/embed/${it.id}?autoplay=1&playsinline=1&rel=0&modestbranding=1&enablejsapi=1&origin=${enc(location.origin)}" title="${esc(it.t || M.q)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="eager"></iframe>`;
    /* olayları dinlemek için çerçeveye kayıt mesajı (biten şarkıdan sonra listede sıradakine geçmek için) */
    const f = ifr(); f?.addEventListener("load", () => { for (const ms of [300, 1500, 4000]) setTimeout(() => { try { f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), YTO); } catch { } }, ms); }, { once: true });
    b.querySelector(".cyml").innerHTML = `<a class="btn sm" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${it.id}">YouTube'da aç</a> <a class="btn sm" target="_blank" rel="noopener" href="https://music.youtube.com/watch?v=${it.id}">YouTube Music</a>`; }
  setPP(); media(it.t || "Müzik"); return true; }
function play(i) { const it = M.list[i]; if (!it) return false; M.i = i; M.mode = "ara"; playItem({ k: "yt", id: it.id, t: it.title || M.q }); return true; }
function stop() { const b = document.getElementById("cymus"); if (b) { b.querySelector(".cymv").innerHTML = ""; b.hidden = true; } if (M.au) { M.au.pause(); M.au.removeAttribute("src"); } if (M.url) { URL.revokeObjectURL(M.url); M.url = null; }
  M.playing = 0; M.paused = false; M.mode = null; try { if (navigator.mediaSession) navigator.mediaSession.metadata = null; } catch { } }
/* Cyra konuşurken müzik duraklar, susunca kaldığı yerden sürer (sesler çakışmaz); elle duraklatılmışsa dokunulmaz */
const rawPause = () => { if (M.cur?.k !== "yt") { M.selfPause = Date.now(); M.au?.pause(); } else cmd("pauseVideo"); };
const rawPlay = () => { if (M.cur?.k !== "yt") M.au?.play().catch(() => { }); else cmd("playVideo"); };
/* v352: radyo ve dosyalarda duraklatma yerine ses kısılır (duraklatılan canlı yayın arka planda geri gelmiyordu; Android sayfayı da uyutuyordu).
   YouTube çerçevesinde ses ayarı olmadığı için orada eskisi gibi duraklatılır. Cyra 2 dakikadan uzun "konuşuyor" görünürse (takılan ses motoru) kısma bırakılır. */
const lowVol = on => { if (M.au) try { M.au.volume = on ? 0.15 : 1; } catch { } };
setInterval(() => { if (!M.playing) { if (M.duck) lowVol(false); M.duck = false; return; } const sp = !!(PA.cyraAnySpeaking || PA.cyraSpeaking)?.() && Date.now() - (M.duckAt || Date.now()) < 120e3, yt = M.cur?.k === "yt";
  if (sp && !M.duck && !M.paused) { M.duck = true; M.duckAt = Date.now(); if (yt) rawPause(); else lowVol(true); document.getElementById("cymus")?.classList.add("cymduck"); }
  else if (!sp && M.duck) { M.duck = false; M.duckAt = 0; document.getElementById("cymus")?.classList.remove("cymduck"); if (!yt) lowVol(false); else if (!M.paused) setTimeout(() => { if (!M.duck && !M.paused && !PA.cyraSpeaking?.()) rawPlay(); }, 400); }
  else if (!sp && !M.duck) M.duckAt = 0; }, 300);
/* v352: canlı yayın bekçisi: akış kopar/takılırsa (wifi-mobil geçişi, ekran kapanınca ağ uykusu) kendiliğinden yeniden bağlanır; arka planda da çalışır */
let wdT = 0, wdP = -1;
function reconnect(why) { const a = M.au, u = M.cur?.url; if (!a || !u || M.cur?.k !== "r") return; M.recon = (M.recon || 0) + 1; M.lastRecon = Date.now();
  /* aynı adres 3 kez tutmazsa istasyonun başka yayınına geç (cyraradio) */
  if (M.recon > 3 && PA.cyraRadio?.alt?.()) { M.recon = 0; return; }
  try { M.selfPause = Date.now(); a.pause(); a.removeAttribute("src"); a.load(); a.src = u; a.load(); a.play().catch(() => { }); } catch { } }
M.reconnect = reconnect;
setInterval(() => { const a = M.au; if (!a || M.cur?.k !== "r" || !M.playing || M.paused) { wdT = 0; wdP = -1; return; }
  if (M.duck && (PA.cyraAnySpeaking || PA.cyraSpeaking)?.()) { wdT = Date.now(); return; }
  const t = a.currentTime; if (t !== wdP && !a.paused) { wdP = t; wdT = Date.now(); if (t > 30) { M.rtry = 0; M.recon = 0; } return; }
  if (!wdT) wdT = Date.now();
  if (Date.now() - wdT > 12e3) { wdT = Date.now(); reconnect("takıldı"); } }, 4e3);
/* ağ geri gelince / wifi-mobil değişince hemen yeniden bağlan */
const netKick = () => { if (M.cur?.k === "r" && M.playing && !M.paused && (M.au?.paused || M.netPause || Date.now() - (M.waitAt || 0) < 15e3)) setTimeout(() => reconnect("ağ"), 800); };
addEventListener("online", netKick);
try { navigator.connection?.addEventListener?.("change", netKick); } catch { }
document.addEventListener("visibilitychange", () => { if (!document.hidden && M.cur?.k === "r" && M.playing && !M.paused && M.au?.paused) reconnect("dönüş"); });
function next() { if (ext() && M.ext && M.list.length > 1) { M.i = (M.i + 1) % M.list.length; const it = M.list[M.i]; return !!openExt([it.id], it.title); }
  if (M.mode === "liste") return plNext(); if (M.list.length < 2) return false; return play((M.i + 1) % M.list.length); }
function ended() { if (M.cur?.k === "r" && M.playing && (M.rtry = (M.rtry || 0) + 1) <= 60) { const u = M.cur.url; setTimeout(() => { if (M.cur?.k === "r" && M.cur.url === u && M.playing && !M.paused) reconnect("koptu"); }, Math.min(30e3, 1500 * M.rtry)); return false; } /* yayın koptu: yeniden bağlan */
  if (M.mode === "liste") { if (!plNext(true)) { M.paused = true; setPP(); } } else { M.paused = true; setPP(); } return false; }

/* ---------- oynatma listesi ---------- */
const same = (a, b) => a && b && a.k === b.k && (a.k === "yt" ? a.id === b.id : a.fk === b.fk);
function plAdd(it) { if (!it || (!it.id && !it.fk)) return false; if (st.pl.some(x => same(x, it))) return false; st.pl.push({ k: it.k || "yt", id: it.id, fk: it.fk, t: String(it.t || "").slice(0, 120) }); if (st.pl.length > 300) st.pl.shift(); K.save(); return true; }
function plPlay(start = 0, shuffle = false) { if (!st.pl.length) return false; const idx = st.pl.map((_, i) => i);
  if (shuffle) for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  else { const s = Math.max(0, Math.min(start, idx.length - 1)); idx.push(...idx.splice(0, s)); }
  if (ext() && st.pl.some(x => x.k !== "f")) { const ids = idx.map(i => st.pl[i]).filter(x => x.k !== "f").map(x => x.id); M.order = idx; M.pi = 0; return !!openExt(ids, "liste"); }
  M.order = idx; M.pi = 0; M.mode = "liste"; M.shuffle = shuffle; K.quietAt = Date.now(); playItem(st.pl[idx[0]]); return true; }
/* v452: kendi mixim: yalnızca cihazdaki müzik deposundan karışık (internetsiz, Spotify/YouTube gerekmez) */
function localMix() { const idx = st.pl.map((x, i) => x.k === "f" ? i : -1).filter(i => i >= 0); if (!idx.length) return false;
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  M.order = idx; M.pi = 0; M.mode = "liste"; M.shuffle = true; K.quietAt = Date.now(); playItem(st.pl[idx[0]]); return idx.length; }
function plNext(auto) { if (!M.order?.length) return false; M.pi++; if (M.pi >= M.order.length) { if (auto && !st.plLoop) return false; M.pi = 0; }
  const it = st.pl[M.order[M.pi]]; if (!it) return false; playItem(it); return true; }
async function plRemove(i) { const it = st.pl[i]; if (!it) return false; st.pl.splice(i, 1); K.save();
  if (M.order?.length) { const cur = M.order[M.pi]; M.order = M.order.filter(x => x !== i).map(x => x > i ? x - 1 : x); M.pi = cur === i ? M.pi - 1 : M.order.indexOf(cur > i ? cur - 1 : cur); } if (it.k === "f" && !st.pl.some(x => x.fk === it.fk)) idb("del", it.fk).catch(() => { }); return it; }
function plHtml() {
  if (!st.pl.length) return `Oynatma listen boş${nm()}. Çalan şarkıyı çubuktaki <b>＋</b> ile ekleyebilir, “<i>tarkan kuzu kuzu listeye ekle</i>” yazabilir ya da telefonundaki müzik dosyalarını ekleyebilirsin. ${act("📁 Dosyalarımdan ekle", "mfile:1")}`;
  return `🎶 <b>Oynatma listen</b> (${st.pl.length} şarkı)${nm()}:<div class="cypl">${st.pl.map((x, i) => `<div class="cyplr"><span class="n">${i + 1}.</span><span class="t">${x.k === "f" ? "📁 " : ""}${esc(x.t || "şarkı")}</span>${act("▶", "mplay:" + i)}${act("✕", "mrm:" + i)}</div>`).join("")}</div>` +
    `${act("▶ Listeyi çal", "mplay:0")} ${act("🔀 Karışık çal", "mshuf:1")} ${act(st.plLoop ? "🔁 Tekrar: açık" : "🔁 Tekrar: kapalı", "mloop:1")} ${act("📁 Dosyalarımdan ekle", "mfile:1")} ${act("Listeyi temizle", "mclr:1")}`; }
const act = (l, v) => `<button type="button" class="btn sm cyact" data-cya="${esc(v)}">${esc(l)}</button>`;
const extMsg = () => { const nYt = st.pl.filter(x => x.k !== "f").length, nF = st.pl.length - nYt; K.add("a", `▶ Listendeki ${nYt} şarkıyı YouTube uygulamasında sırayla açıyorum (Premium: reklamsız, arka planda çalar).${nF ? ` Telefonundaki ${nF} dosya orada çalmaz; onlar için ayarlardan “uygulama içinde çal”ı seç.` : ""} Açılmadıysa: ${extBtn(M.ext?.x, M.ext?.n)}`); };
K.ACTS.mplay = v => { if (ext() && st.pl.some(x => x.k !== "f")) { if (plPlay(+v || 0)) extMsg(); return; } if (plPlay(+v || 0)) K.add("a", `▶ Listeyi çalıyorum: <b>${esc(st.pl[M.order[0]].t)}</b>${st.pl.length > 1 ? ` ve ardından ${st.pl.length - 1} şarkı daha` : ""}.`); };
K.ACTS.mshuf = () => { if (ext() && st.pl.some(x => x.k !== "f")) { if (plPlay(0, true)) extMsg(); return; } if (plPlay(0, true)) K.add("a", `🔀 Karışık çalıyorum: <b>${esc(st.pl[M.order[0]].t)}</b>.`); };
K.ACTS.mloop = () => { st.plLoop = !st.plLoop; K.save(); K.add("a", st.plLoop ? "🔁 Liste bitince başa döneceğim." : "Liste bitince duracağım."); };
K.ACTS.mrm = async v => { const it = await plRemove(+v); K.add("a", it ? `“${esc(it.t)}” listeden çıktı.` : "Bulamadım."); };
K.ACTS.mclr = () => { if (!confirm("Oynatma listesi temizlensin mi? (Eklediğin dosyalar da bu cihazdan silinir)")) return; const fs = st.pl.filter(x => x.k === "f").map(x => x.fk); st.pl = []; K.save(); fs.forEach(k => idb("del", k).catch(() => { })); K.add("a", "Oynatma listesini temizledim."); };
/* kendi dosyaların: yalnızca bu cihazda (IndexedDB), hiçbir yere gönderilmez */
const DBN = "pa-cyra-music";
const idb = (op, key, val) => new Promise((res, rej) => { const rq = indexedDB.open(DBN, 1); rq.onupgradeneeded = () => rq.result.createObjectStore("f"); rq.onerror = () => rej(rq.error);
  rq.onsuccess = () => { const db = rq.result, tx = db.transaction("f", op === "get" ? "readonly" : "readwrite"), s = tx.objectStore("f");
    const r = op === "get" ? s.get(key) : op === "put" ? s.put(val, key) : s.delete(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); tx.oncomplete = () => db.close(); }; });
let finp = null;
async function addAudio(list) { const fs = [...list].filter(f => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(f.name)); let n = 0, err = 0;
      for (const f of fs.slice(0, 50)) { try { const fk = "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); await idb("put", fk, f); if (plAdd({ k: "f", fk, t: f.name.replace(/\.[a-z0-9]+$/i, "") })) n++; } catch { err++; } }
      K.add("a", n ? `📁 ${n} dosya oynatma listene eklendi (yalnızca bu cihazda saklanır; internetsiz ve arka planda da çalar).${err ? ` ${err} dosya kaydedilemedi (yer kalmamış olabilir).` : ""} ${act("▶ Listeyi çal", "mplay:0")} ${act("Listeyi göster", "mshow:1")}` : "Müzik dosyası seçilmedi."); return n; }
K.ACTS.mfile = () => { if (!finp) { finp = document.createElement("input"); finp.type = "file"; finp.accept = "audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac"; finp.multiple = true; finp.hidden = true; document.body.appendChild(finp);
    finp.addEventListener("change", async () => { const L = [...finp.files]; finp.value = ""; await addAudio(L); }); }
  finp.click(); };
K.ACTS.mshow = () => K.add("a", plHtml());
K.ACTS.mnext = () => { if (!plNext(false)) K.add("a", "Listenin sonuna geldik."); };
K.ACTS.mytm = () => { try { window.open("https://music.youtube.com/", "_blank", "noopener"); } catch { } };
M.addAudio = addAudio; /* v452: sohbete atılan ses dosyaları müzik deposuna */

async function open(q) {
  q = String(q || "").replace(/\s+/g, " ").trim().slice(0, 120); if (!q) return null;
  M.q = q; K.quietAt = Date.now();
  const l = await search(q); M.list = l; M.i = 0;
  if (!l.length) return { ok: false };
  play(0); st.music = Object.assign(st.music || {}, { last: q, n: ((st.music || {}).n || 0) + 1 }); K.save(); return { ok: true, title: l[0].title, others: l.slice(1, 4).map(x => x.title) }; }

/* ---------- komutlar ---------- */
const VERB = /(?:^|\s)(ac|acar misin|acsana|acabilir misin|cal|calar misin|calsana|cal bakalim|oynat|baslat|dinlet|dinletir misin|koy|koyar misin|koysana)$/;
const MUSW = /(sarki|sarkisi|sarkisini|sarkiyi|sarkilar|muzik|muzigi|parca|parcasi|parcasini|klip|klibi|klibini|youtube|spotify|dinlemek istiyorum|dinleyelim|dinle$)/;
function query(q) {
  let s = String(q).replace(/^\s*(?:hey |selam )?cyra[\s,:]*/i, "");
  const W = ["şarkısını", "şarkısı", "şarkıyı", "şarkı", "sarkisini", "sarkisi", "sarkiyi", "sarki", "müziğini", "müziği", "müzik", "muzik", "parçasını", "parçası", "parça", "klibini", "klibi", "klip", "youtube'dan", "youtubedan", "youtube’dan", "youtube", "spotify'dan", "spotifydan", "spotify",
    "açar mısın", "acar misin", "açabilir misin", "açsana", "acsana", "çalar mısın", "çalsana", "çal bakalım", "dinletir misin", "koyar mısın", "koysana", "dinlemek istiyorum", "dinleyelim", "aç", "ac", "çal", "cal", "oynat", "başlat", "baslat", "dinlet", "koy", "dinle",
    "oynatma listesine", "oynatma listeme", "listeye", "listeme", "ekle", "ekler misin", "eklesene",
    "lütfen", "lutfen", "bana", "bir", "bize", "şu", "bu", "benim için", "icin", "için", "bakalım", "hadi", "şimdi"];
  for (const w of W) s = s.replace(new RegExp(`(^|[\\s,.!?])${w.replace(/[.*+?^${}()|[\]\\']/g, "\\$&")}(?=$|[\\s,.!?])`, "gi"), " ");
  return s.replace(/[,.!?"“”]+/g, " ").replace(/\s+/g, " ").trim(); }
async function handle(q) {
  const s = query(q);
  if (s && M.alt?.on?.()) return M.alt.handle(s, norm(q));
  if (!s) { M.wait = Date.now(); K.add("a", `Hangi şarkıyı açayım${nm()}? Sanatçı ve şarkı adını yaz ya da söyle (ör. <i>Candan Erçetin Gamsız Hayat</i>).${st.music?.last ? " " + `<button type="button" class="btn sm cyact" data-cyq="${esc(st.music.last + " aç")}">${esc(st.music.last)}</button>` : ""}${st.pl.length ? " " + act("▶ Listemi çal", "mplay:0") : ""}`); return true; }
  K.add("a", `🎵 “${esc(s)}” arıyorum…`);
  const r = await open(s);
  if (!r) return true;
  if (!r.ok) { K.add("a", `Şarkıyı uygulamanın içinden bulamadım${nm()} (arama servislerine şu an ulaşamadım). Buradan tek dokunuşla açabilirsin:<br>${links(s)}`); return true; }
  if (ext()) { K.add("a", `🎵 Buldum${nm()}: <b>${esc(r.title || s)}</b>. ${appName()} uygulamasında açıyorum; Premium üyeliğinle reklamsız ve ekran kapalıyken de çalar. Açılınca geri tuşuyla Cybernetic'e dön; müzik arkada çalmaya devam eder (YouTube Music'te üstteki “Şarkı” seçiliyse klip değil yalnızca ses). Açılmadıysa: ${extBtn(M.ext?.x)}${r.others.length ? `<br><span class="sub">Yanlış şarkıysa “sonraki şarkı” de: ${r.others.map(esc).join(" · ")}</span>` : ""}`); return true; }
  K.add("a", `🎵 Açtım${nm()}: <b>${esc(r.title || s)}</b>. Yalnızca sesi çalıyorum; altta küçük müzik çubuğu var (⏸ duraklat, ⏭ sonraki, ＋ listeye ekle, ▾ alta al).${r.others.length ? `<br><span class="sub">Yanlış şarkıysa ⏭ ile sıradaki sonuca geç: ${r.others.map(esc).join(" · ")}</span>` : ""}`);
  return true; }
const DL = /(indir|kaydet|cevrimdisi|internetsiz|offline)/;
const looksAsset = q => { const w = String(q).replace(/\s*(listeme|listeye)\s+ekle.*$/i, "").replace(/['’](y?[ıiuü]|n[ıiuü]n)$/i, "").trim(); return /^[A-Z0-9:]{2,12}$/.test(w) || /^(btc|eth|sol|hype|xrp|doge|bnb|sui|avax|link|ada|ton|pepe|lit|spx|ena|aave|bitcoin|ethereum|solana|altın|altin)$/i.test(w); };
/* Winning Circle: Erken Uyarı ve eğitim videoları → YouTube Music (Premium'la reklamsız, arka planda). Spotify'da bu yayınlar yok. */
K.HOOKS.unshift(async (q, n) => {
  const isEU = /erken uyari/.test(n), isWC = /(winning ?circle|\bwc\b|winc|efe gencelli|efe bulduk)/.test(n) && /(egitim|video|podcast|yayin|bolum|program|dinle|ac|cal|izle)/.test(n);
  const isEd = /egitim (serisi|videosu|videolari|bolum)/.test(n) || /(teknik|temel) analiz egitimi/.test(n);
  if (!isEU && !isWC && !isEd) return false;
  if (!/(ac|cal|dinle|izle|oynat|baslat|son|bolum|#|\d)/.test(n)) return false;
  try { await PA.needData(["wc"]); } catch { }
  const W = PA.M?.wc || {}, num = (n.match(/(?:#|bolum|no)\s*(\d{1,3})/) || n.match(/\b(\d{1,3})\b/) || [])[1];
  const open = href => { try { if (navigator.userActivation?.isActive !== false) window.open(href, "_blank", "noopener"); } catch { } };
  const btn = (href, l) => `<a class="btn sm cyact" href="${href}" target="_blank" rel="noopener">${l}</a>`;
  const ym = id => `https://music.youtube.com/watch?v=${encodeURIComponent(id)}`;
  const tail = `YouTube Music'te açılıyor${nm()}: Premium'la reklamsız ve ekran kapalıyken de çalar; geri tuşuyla Cybernetic'e dönersin. (Winning Circle yayınları Spotify'da yok, o yüzden YouTube Music.)`;
  const pick = (L, re) => num ? L.find(x => new RegExp(re.replace("N", num)).test(x.t)) : L[0];
  let x, all;
  if (isEU) { x = pick(W.eu || [], "#N\\b"); all = "https://music.youtube.com/playlist?list=PLb1zRcfEhPW8";
    if (/(tum|hepsi|butun|sirayla|liste)/.test(n) || !x) { open(all); K.add("a", `🎧 ${num && !x ? `Erken Uyarı #${esc(num)} listede bulunamadı; ` : ""}Erken Uyarı oynatma listesini açıyorum. ${tail} ${btn(all, "▶ Erken Uyarı listesi")}`); return true; } }
  else { x = pick(W.yt || [], "B[öo]l[üu]m 0*N\\b"); all = "https://music.youtube.com/channel/UC_1JvKdZlMvfCurbnUHVIHQ";
    if (/(gencelli|podcast)/.test(n) && !num) { x = (W.yt || []).find(v => /gen[cç]elli|podcast/i.test(v.t));
      if (!x) { const u = "https://music.youtube.com/search?q=" + encodeURIComponent(/gencelli/.test(n) ? "Efe Gençelli podcast" : "Winning Circle podcast"); open(u); K.add("a", `🎧 Son videolar arasında podcast yok; YouTube Music'te arıyorum. ${tail} ${btn(u, "▶ YouTube Music'te ara")}`); return true; } }
    if (!x) { open(all); K.add("a", `🎧 ${num ? `Bölüm ${esc(num)} son videolarda yok; ` : ""}Winning Circle kanalını açıyorum. ${tail} ${btn(all, "▶ Kanalı aç")}`); return true; } }
  open(ym(x.id));
  K.add("a", `🎧 <b>${esc(x.t)}</b> — ${tail} ${btn(ym(x.id), "▶ YouTube Music'te dinle")} ${btn(all, isEU ? "Tüm bölümler" : "Kanal")}`);
  return true;
});
K.HOOKS.unshift(async (q, n) => {
  /* YouTube Music'in sana özel mixleri (dinleme geçmişinden): Cyra okuyamaz (YouTube bunlar için herkese açık API vermez), YouTube Music'te açar */
  if ((/\b(mix|mixler|mixlerim|mixlerimi|mixleri|miks|miksler|kendi mixim)\b/.test(n) || /(muzik depo|depodaki (muzik|sarki)|dosyalarimdaki (muzik|sarki))/.test(n)) && !/(youtube|spotify|supermix|super mix)/.test(n) && st.pl.some(x => x.k === "f")) {
    const c = localMix(); if (c) { K.add("a", `🎧 Müzik depondan karışık çalıyorum${nm()}: <b>${esc(st.pl[M.order[0]].t)}</b> ve ${c - 1} şarkı daha. İnternetsiz, ekran kapalıyken de çalar. ${act("⏭ Sonraki", "mnext:1")} ${act("Listeyi göster", "mshow:1")} ${act("YouTube Music mixlerim", "mytm:1")}`); return true; } }
  if (/\b(mix|mixler|mixlerim|mixlerimi|mixleri|miks|miksler|supermix|super mix)\b/.test(n) || /(bana ozel|benim icin) (muzik|sarki|liste)/.test(n)) {
    const x = { href: "https://music.youtube.com/" }; try { if (navigator.userActivation?.isActive !== false) window.open(x.href, "_blank", "noopener"); } catch { }
    K.add("a", `🎧 Sana özel mixlerin (“Senin için karıştırılanlar”, Supermix, Keşif mixi…) YouTube Music ana sayfasında${nm()}; dinleme geçmişinden YouTube hazırlıyor. Onları ben okuyamıyorum (YouTube bu listeler için dışarıya erişim vermiyor), ama YouTube Music'i açıyorum: istediğin mixe dokun, sonra geri tuşuyla Cybernetic'e dön; Premium'la reklamsız ve arkada çalar. Açılmadıysa: <a class="btn sm cyact" href="${x.href}" target="_blank" rel="noopener">▶ YouTube Music'i aç</a>`); return true; }
  /* oynatma listesi */
  const LST = /(oynatma listesi|oynatma listem|calma listesi|calma listem|listemi|listem\b|listeme|listeye|listeyi|listeden|sarki listesi|sarki listem)/;
  if (/^(karisik|rastgele|shuffle)( (cal|calsana|ac|oynat|baslat))?$/.test(n)) { if (!st.pl.length) { K.add("a", plHtml()); return true; } K.ACTS.mshuf(); return true; }
  if (LST.test(n) && !/(izleme|takip|alarm|izlenen|watch)/.test(n) && !(/(listeme|listeye) ekle/.test(n) && !/(sarki|muzik|parca|oynatma|calma)/.test(n) && looksAsset(q))) {
    if (DL.test(n) && /(sarki|muzik|youtube|liste)/.test(n) && !/dosya/.test(n)) { K.add("a", `YouTube'dan şarkı indirmek YouTube'un kurallarına ve telif hakkına aykırı, onu yapamam${nm()}. İki yasal yol var: telefonundaki kendi müzik dosyalarını (MP3, M4A…) listene ekle; cihazda saklanır, internetsiz ve arka planda da çalar. Ya da YouTube Music Premium / Spotify'ın kendi çevrimdışı indirmesini kullan. ${act("📁 Dosyalarımdan ekle", "mfile:1")}`); return true; }
    if (/(temizle|bosalt|hepsini sil|tamamen sil)/.test(n)) { K.ACTS.mclr(); return true; }
    const rm = n.match(/listeden (.+?) (cikar|sil|kaldir)/); if (rm) { const w = rm[1]; const i = /^\d+$/.test(w) ? +w - 1 : st.pl.findIndex(x => norm(x.t).includes(w)); const it = i >= 0 ? await plRemove(i) : null; K.add("a", it ? `“${esc(it.t)}” listeden çıktı.` : `Listede “${esc(w)}” bulamadım.`); return true; }
    if (/(dosya|mp3|telefonumdaki|kendi (muzik|sarki))/.test(n)) { K.add("a", `Telefonundaki müzik dosyalarını seç${nm()}; yalnızca bu cihazda saklanır. ${act("📁 Dosyalarımdan ekle", "mfile:1")}`); return true; }
    if (/(ekle)/.test(n)) { const curWant = /^(bu|su|calan|simdi calan|su an calan) (sarki|sarkiyi|parca|parcayi)\b|^(bunu|bunu da|calani|bu sarkiyi|su sarkiyi)\b/.test(n); const s = curWant ? "" : query(q);
      if (!s || curWant) { if (!M.cur) { K.add("a", "Şu an çalan bir şarkı yok; eklemek istediğin şarkının adını yaz (ör. “tarkan kuzu kuzu listeye ekle”)."); return true; } K.add("a", plAdd(M.cur) ? `＋ “${esc(M.cur.t)}” listene eklendi (${st.pl.length} şarkı).` : "Bu şarkı zaten listende."); return true; }
      K.add("a", `🎵 “${esc(s)}” arıyorum…`); const l = await search(s); if (!l.length) { K.add("a", `Bulamadım (arama servislerine ulaşamadım). Şarkıyı açıp çubuktaki ＋ ile de ekleyebilirsin.`); return true; }
      K.add("a", plAdd({ k: "yt", id: l[0].id, t: l[0].title || s }) ? `＋ <b>${esc(l[0].title || s)}</b> listene eklendi (${st.pl.length} şarkı). ${act("▶ Listeyi çal", "mplay:0")}` : "Bu şarkı zaten listende."); return true; }
    if (/(karisik|rastgele|shuffle)/.test(n)) { if (!st.pl.length) { K.add("a", plHtml()); return true; } K.ACTS.mshuf(); return true; }
    if (/(cal|ac|baslat|oynat|dinlet|calistir)\b/.test(n) && !/goster/.test(n)) { if (!st.pl.length) { K.add("a", plHtml()); return true; } K.ACTS.mplay(0); return true; }
    K.add("a", plHtml()); return true; }
  if (DL.test(n) && /(sarki|muzik|youtube|mp3)/.test(n)) { K.add("a", `YouTube'dan şarkı indirmek YouTube'un kurallarına ve telif hakkına aykırı, onu yapamam${nm()}. Yasal yol: telefonundaki kendi müzik dosyalarını oynatma listene ekle (cihazda kalır, internetsiz ve arka planda çalar) ya da YouTube Music Premium / Spotify'ın çevrimdışı indirmesi. ${act("📁 Dosyalarımdan ekle", "mfile:1")}`); return true; }
  if (/^(muzigi|sarkiyi|muzik|sarki|videoyu)\s*(durdur|kapat|sustur|bitir|kes)|^(muzigi |sarkiyi )?(durdur|kapat) (muzigi|sarkiyi)$|^(sus muzik|muzik yeter)/.test(n)) { if (!M.playing) { K.add("a", "Şu an çalan bir müzik yok."); return true; } stop(); K.add("a", "Müziği kapattım."); return true; }
  if (/^(muzigi|sarkiyi)?\s*(duraklat|beklet)|^(muzigi|sarkiyi) (devam ettir|surdur)|^(muzige|sarkiya) devam/.test(n)) { if (!M.playing) return false; const want = /(duraklat|beklet)/.test(n); if (want !== !!M.paused) toggle(); K.add("a", want ? "Duraklattım." : "Devam ediyor."); return true; }
  if (/^(klibi|videoyu) (goster|ac)|^(klibi|videoyu) (gizle|kapat)|^(muzik calari|muzigi|oynaticiyi) (alta al|kucult|gizle)/.test(n)) { if (!M.playing) return false; if (/alta al|kucult|gizle$/.test(n) && /oynatici|muzik|muzigi/.test(n)) view("mini"); else view("bar"); K.add("a", /goster|ac/.test(n) ? "Klip göstermiyorum, yalnızca sesi çalıyorum." : "Tamam."); return true; }
  if (/^(sonraki|baska|diger|siradaki) (sarki|sonuc|video|parca)|^(yanlis sarki|bu degil)|^(sonraki|gec|atla)$/.test(n)) { if (ext() && M.ext && M.list.length > 1) { next(); K.add("a", `Sıradaki sonucu ${appName()} uygulamasında açıyorum: <b>${esc(M.list[M.i]?.title || M.q)}</b>. Açılmadıysa: ${extBtn(M.ext?.x)}`); return true; }
    if (!M.playing) { K.add("a", `Şu an çalan bir şarkı yok${nm()}. “şarkı aç …” diye iste.`); return true; } if (next()) K.add("a", `Sıradakini açtım: <b>${esc(M.cur?.t || M.q)}</b>.`); else K.add("a", "Başka sonuç yok; şarkı adını biraz farklı yazabilir misin?"); return true; }
  if (M.wait && Date.now() - M.wait < 120e3 && /^(bosver|vazgec|iptal|gerek yok|hayir|yok|tesekkur|sagol|iyi geceler|tamam)/.test(n)) { M.wait = 0; K.add("a", "Tamam, açmıyorum."); return true; }
  if (M.wait && Date.now() - M.wait < 120e3 && n.split(" ").length <= 9 && !/(fiyat|grafik|haber|portfoy|pozisyon|alarm|nasil|neden|nedir|kac )/.test(n)) { M.wait = 0; return handle(q + " aç"); }
  const music = MUSW.test(n) && (VERB.test(n) || /(sarki|muzik|parca) (ac|cal|oynat|baslat|koy)/.test(n) || /dinlemek istiyorum|dinleyelim/.test(n));
  const playVerb = /\s(cal|calar misin|calsana|oynat|dinlet)$/.test(n) && !/(alarm|bot|islem|emir)/.test(n);
  if (!music && !playVerb) return false;
  M.wait = 0; return handle(q);
});

/* son çare: hiçbir komuta uymayan "… aç / çal / oynat" isteği büyük olasılıkla şarkıdır ("candan erçetin gamsız hayat aç") */
const prevLast = K.LAST;
K.LAST = async (q, n, local) => {
  const m = n.match(/^(.{3,80}?)\s+(ac|acar misin|acsana|acabilir misin|cal|calar misin|calsana|oynat|dinlet|koy|koysana|koyar misin)$/);
  if (m && !/(sekme|grafik|grafigi|grafigini|ayar|tema|menu|panel|portfoy|pozisyon|alarm|bot|terminal|islem|emir|cuzdan|haber|bulten|brifing|isik|bildirim|mod|stop|\btp\b|\bsl\b|uyari|plan|not\b|nobet|hedef|kaldirac|long|short)/.test(m[1]) && /[a-z]{3}/.test(m[1])) return handle(q);
  return prevLast ? prevLast(q, n, local) : false; };

K.EXTRA.push(() => `<h3 class="mt">Müzik</h3>
  <label class="cyrow"><input type="radio" name="cyytout" data-cyyt="spotify"${st.ytOut === "spotify" ? " checked" : ""}> Spotify uygulamasında çal (Premium: reklamsız, arka planda; Cybernetic öne kalır, aşağıdan bağlan)</label>
  <label class="cyrow"><input type="radio" name="cyytout" data-cyyt="music"${(st.ytOut || "music") === "music" ? " checked" : ""}> YouTube Music uygulamasında aç (Premium: reklamsız, arka planda çalar)</label>
  <label class="cyrow"><input type="radio" name="cyytout" data-cyyt="yt"${OUT() === "yt" ? " checked" : ""}> YouTube uygulamasında aç (Premium: reklamsız, arka planda çalar)</label>
  <label class="cyrow"><input type="radio" name="cyytout" data-cyyt="in"${OUT() === "in" ? " checked" : ""}> Cybernetic'in içinde çal (reklam çıkabilir, ekran kapanınca durur)</label>
  <p class="sub">Premium avantajları yalnızca YouTube'un kendi uygulamasında geçerlidir; uygulama içi oynatıcıda YouTube hesabına giriş yapılmış olmaz. Telefonundaki müzik dosyaların her zaman Cybernetic'in içinde çalar.</p>`);
document.addEventListener("change", e => { const c = e.target.closest?.("#cyraBox [data-cyyt]"); if (!c || !c.checked) return; st.ytOut = c.dataset.cyyt; K.save(); });

/* Claude aracı */
if (K.XT) { K.XT.tools.push({ name: "play_music", description: "Kullanıcının istediği şarkıyı/müziği YouTube'da bulur ve kullanıcının ayarına göre YouTube Music / YouTube uygulamasında (varsayılan; Premium: reklamsız, arka planda) ya da uygulama içi oynatıcıda açar. Kullanıcı şarkı, müzik, klip açmanı ya da çalmanı isterse kullan.", input_schema: { type: "object", properties: { query: { type: "string", description: "Sanatçı ve şarkı adı (ör. 'Candan Erçetin Gamsız Hayat')" } }, required: ["query"] } },
    { name: "stop_music", description: "Çalan müziği durdurur.", input_schema: { type: "object", properties: {} } },
    { name: "playlist", description: "Kullanıcının oynatma listesi: listeler, şarkı ekler (YouTube'da arayıp), listeyi sırayla ya da karışık çalar. İndirme yapılamaz (YouTube kuralları).", input_schema: { type: "object", properties: { action: { type: "string", enum: ["list", "add", "play", "shuffle"] }, query: { type: "string" } }, required: ["action"] } });
  K.XT.run.play_music = async a => { const r = await open(a?.query); return r?.ok ? { acildi: true, baslik: r.title, nerede: ext() ? appName() + " uygulaması (açılmazsa sohbetteki düğme)" : "uygulama içi oynatıcı" } : { acildi: false, not: "arama servislerine ulaşılamadı; kullanıcıya 'şarkı aç <ad>' yazmasını önerebilirsin" }; };
  K.XT.run.stop_music = async () => { stop(); return { durdu: true }; };
  K.XT.run.playlist = async a => { const act0 = a?.action;
    if (act0 === "add") { const l = await search(String(a.query || "")); if (!l.length) return { eklendi: false }; return { eklendi: plAdd({ k: "yt", id: l[0].id, t: l[0].title || a.query }), baslik: l[0].title, toplam: st.pl.length }; }
    if (act0 === "play" || act0 === "shuffle") return { caliyor: plPlay(0, act0 === "shuffle"), toplam: st.pl.length };
    return { liste: st.pl.map(x => x.t), toplam: st.pl.length }; };
  Object.assign(K.XT.stat, { play_music: "şarkıyı arıyorum", stop_music: "müziği durduruyorum", playlist: "oynatma listene bakıyorum" }); }

M.remedia = () => { if (M.playing && M.cur?.k !== "yt") { media(M.cur?.t || "Müzik"); try { navigator.mediaSession.playbackState = M.paused ? "paused" : "playing"; } catch { } } };
Object.assign(M, { handle, search, open, play, playItem, stop, next, toggle, view, query, ytParse, plAdd, plPlay, plNext, plRemove, plHtml, idb });
})();
