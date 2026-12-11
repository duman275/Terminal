/* Cyra · Spotify (v348, yalnızca sahibin cihazında; PA.cyraSpot):
   Şarkı telefondaki Spotify uygulamasında çalar (Spotify Connect, Web API). Spotify öne gelmez, Cybernetic açık kalır;
   Premium ile reklamsız, ekran kapalıyken de çalar. Giriş: Spotify OAuth "Authorization Code + PKCE" (gizli anahtar yok).
   Kullanıcı Spotify geliştirici panelinde bir kez ücretsiz uygulama kaydı açar, Client ID'yi Ayarlar → Cyra → Müzik'e yazar.
   Client ID ve jetonlar yalnızca bu cihazda: localStorage["pa-spotify"] (şifreli yedeğe de girmez; backup.js SECRET).
   Spotify'a giden: şarkı/sanatçı arama metni ve oynatma komutları. */
"use strict";
(() => {
const K = PA.cyra?.k, M = PA.cyraMusic; if (!K || !M) return;
const { esc } = PA, st = K.st, norm = K.norm, enc = encodeURIComponent;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const LS = "pa-spotify";
const rd = () => { try { return JSON.parse(localStorage.getItem(LS) || "{}") || {}; } catch { return {}; } };
const wr = o => { try { localStorage.setItem(LS, JSON.stringify(o)); } catch { } };
const RED = () => location.origin + location.pathname;
const SCOPES = "user-read-private user-modify-playback-state user-read-playback-state user-read-currently-playing playlist-read-private playlist-read-collaborative user-library-read user-top-read";
const b64u = buf => { let s = ""; for (const x of new Uint8Array(buf)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const rnd = n => b64u(crypto.getRandomValues(new Uint8Array(n)));
const CID = /^[0-9a-f]{32}$/i;
const S = PA.cyraSpot = { last: null, pend: null };
const linked = () => !!rd().ref;
const on = () => st.ytOut === "spotify" && linked();
const act = (l, v) => `<button type="button" class="btn sm cyact" data-cya="${esc(v)}">${esc(l)}</button>`;

/* ---------- giriş (PKCE) ---------- */
async function login() {
  const s = rd(); if (!CID.test(s.cid || "")) { PA.toast?.("Önce Spotify Client ID'yi yaz"); return false; }
  const ver = rnd(48), state = rnd(12), ch = b64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ver)));
  Object.assign(s, { ver, state, ret: location.hash || "", at: Date.now() }); wr(s);
  location.href = "https://accounts.spotify.com/authorize?" + new URLSearchParams({ client_id: s.cid, response_type: "code", redirect_uri: RED(), code_challenge_method: "S256", code_challenge: ch, scope: SCOPES, state });
  return true; }
let refP = null;
async function tok(body) {
  const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body), credentials: "omit" });
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error_description || j.error || ("HTTP " + r.status)); e.code = j.error; throw e; }
  const s = rd(); s.tok = j.access_token; s.exp = Date.now() + (j.expires_in || 3600) * 1000 - 60e3; if (j.refresh_token) s.ref = j.refresh_token; delete s.ver; delete s.state; wr(s); return s; }
async function token() {
  const s = rd(); if (s.tok && s.exp > Date.now()) return s.tok;
  if (!s.ref || !s.cid) { const e = new Error("Spotify bağlı değil"); e.auth = 1; throw e; }
  refP = refP || tok({ grant_type: "refresh_token", refresh_token: s.ref, client_id: s.cid }).finally(() => { refP = null; });
  try { return (await refP).tok; } catch (e) { if (/invalid_grant|revoked|invalid_client/i.test(e.code || e.message)) { const z = rd(); delete z.tok; delete z.ref; wr(z); } e.auth = 1; throw e; } }
async function api(path, o = {}) {
  const t = await token();
  const r = await fetch("https://api.spotify.com/v1" + path, { method: o.method || "GET", headers: { Authorization: "Bearer " + t, ...(o.body ? { "Content-Type": "application/json" } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined, credentials: "omit" });
  if (r.status === 204 || r.status === 202) return {};
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && !o.re) { const s = rd(); s.exp = 0; wr(s); return api(path, { ...o, re: 1 }); }
  if (!r.ok) { const e = new Error(j.error?.message || ("HTTP " + r.status)); e.status = r.status; e.reason = j.error?.reason; if (r.status === 401) e.auth = 1; throw e; }
  return j; }
/* Spotify'dan dönüş: ?code=…&state=… */
(async () => {
  const p = new URLSearchParams(location.search), state = p.get("state"); if (!state) return;
  const s = rd(); if (!s.state || state !== s.state) return;
  try { history.replaceState(null, "", RED() + (s.ret || "")); } catch { }
  const code = p.get("code"), err = p.get("error");
  const say = h => setTimeout(() => { K.add("a", h); K.open?.(true); }, 1200);
  if (err || !code) { delete s.state; delete s.ver; wr(s); say(`Spotify bağlantısı yapılmadı${nm()} (${esc(err || "izin verilmedi")}).`); return; }
  try { await tok({ grant_type: "authorization_code", code, redirect_uri: RED(), client_id: s.cid, code_verifier: s.ver || "" });
    st.ytOut = "spotify"; K.save(); let who = ""; try { const me = await api("/me"); who = me.product === "premium" ? " Premium hesabın hazır." : me.product ? " Not: hesabın Premium görünmüyor; Spotify uzaktan çalmayı yalnızca Premium'da izin veriyor." : ""; } catch { }
    say(`✅ Spotify bağlandı${nm()}.${who} Artık “<i>tarkan kuzu kuzu çal</i>” dediğinde şarkı telefonundaki Spotify uygulamasında arkada çalar; sen Cybernetic'te kalırsın. Spotify'ı telefonda bir kez açmış olman yeterli.`); }
  catch (e) { say(`Spotify bağlanamadı${nm()}: ${esc(e.message)}. Geliştirici panelindeki “Redirect URI” tam olarak <b>${esc(RED())}</b> olmalı.`); }
})();

/* ---------- çalma ---------- */
async function device() {
  const d = (await api("/me/player/devices")).devices || [], s = rd(), ok = x => !x.is_restricted;
  return d.find(x => x.is_active && ok(x)) || d.find(x => x.id === s.dev && ok(x)) || d.find(x => x.type === "Smartphone" && ok(x)) || d.find(ok) || null; }
async function playBody(body) {
  let d = await device();
  if (!d) { /* cihaz listesi boş: son bilinen cihaza ya da (varsa) etkin cihaza doğrudan dene; Spotify bazen listede göstermeden kabul eder */
    const s0 = rd();
    for (const q of [s0.dev ? `?device_id=${enc(s0.dev)}` : null, ""].filter(x => x != null)) {
      try { await api(`/me/player/play${q}`, { method: "PUT", body }); d = { id: s0.dev || "", name: s0.devName || "Spotify" }; break; }
      catch (e) { if (e.reason === "PREMIUM_REQUIRED" || (e.status === 403 && /premium/i.test(e.message))) return { ok: false, why: "premium" }; } }
    if (!d) return { ok: false, why: "nodev" };
  } else {
    try { await api(`/me/player/play?device_id=${enc(d.id)}`, { method: "PUT", body }); }
    catch (e) { if (e.reason === "PREMIUM_REQUIRED" || (e.status === 403 && /premium/i.test(e.message))) return { ok: false, why: "premium" }; if (e.status === 404) return { ok: false, why: "nodev" }; throw e; } }
  const s = rd(); if (d.id) { s.dev = d.id; s.devName = d.name; } wr(s); S.at = Date.now(); stopWait();
  if (M.playing) M.stop(); /* uygulama içi çalan (radyo/dosya) kapanır, sesler çakışmaz */
  K.quietAt = Date.now(); return { ok: true, dev: d }; }
/* Spotify kapalıysa: çalınacak şeyin Spotify bağlantısı (dokununca Spotify uygulaması o şarkıda açılır) ve geri dönünce kendiliğinden çalma */
const webUrl = b => { const u = (b?.uris?.[0] || b?.context_uri || ""); const m = u.match(/^spotify:(track|album|artist|playlist|episode|show):([A-Za-z0-9]+)$/); return m ? `https://open.spotify.com/${m[1]}/${m[2]}` : "https://open.spotify.com/"; };
let waitT = 0, waitUntil = 0, waitBusy = false;
function stopWait() { clearInterval(waitT); waitT = 0; waitUntil = 0; }
async function waitTick() {
  if (!S.pend || Date.now() > waitUntil) return stopWait(); if (document.hidden || waitBusy) return; waitBusy = true;
  try { const d = await device(); if (d) { const p = S.pend; stopWait(); const r = await playBody(p.body); if (r.ok) { S.pend = null; K.add("a", "✅ Spotify açıldı" + nm() + "; " + p.okMsg(r.dev).replace(/^[^ ]+ /, "")); } } } catch { } finally { waitBusy = false; } }
function startWait() { waitUntil = Date.now() + 3 * 60e3; if (!waitT) waitT = setInterval(waitTick, 3000); }
document.addEventListener("visibilitychange", () => { if (!document.hidden && waitT) setTimeout(waitTick, 800); });
const clean = t => String(t || "").replace(/[([](?:[^)\]]*?)(official|resmi|lyric|lyrics|audio|video|clip|klip|hd|4k|remaster|visualizer|sözleri|sozleri)[^)\]]*[)\]]/gi, " ")
  .replace(/\b(official (music )?video|music video|lyrics?|sözleri|klip|official audio)\b/gi, " ").replace(/\|.*$/, " ").replace(/\s+/g, " ").trim();
const arts = t => (t.artists || []).map(a => a.name).join(", ");
async function find(q, type = "track,artist") { const j = await api(`/search?${new URLSearchParams({ q: clean(q), type, limit: "5", market: "from_token" })}`); return { tr: j.tracks?.items || [], ar: j.artists?.items || [], al: j.albums?.items || [], pl: j.playlists?.items?.filter(Boolean) || [] }; }
function fail(e, what = "çalamadım") {
  if (e?.why === "nodev") return `Spotify şu an telefonunda kapalı görünüyor${nm()}; kapalıyken uzaktan başlatamıyorum. Aşağıdaki düğmeye dokun: Spotify bu şarkıda açılır. Sonra Cybernetic'e dönmen yeterli, açıldığını görünce kendiliğinden çalarım (3 dakika boyunca bekliyorum).<br><a class="btn sm" href="${esc(webUrl(S.pend?.body))}" target="_blank" rel="noopener">▶ Spotify'da aç</a> ${act("↻ Tekrar dene", "spre:1")}`;
  if (e?.why === "premium") return `Spotify uzaktan çalmaya yalnızca Premium hesapta izin veriyor${nm()}. Bağlı hesabın Premium değil görünüyor.`;
  if (e?.auth) return `Spotify bağlantım düşmüş${nm()}. Ayarlar → Cyra → Müzik'ten “Spotify'a bağlan”a bir kez daha dokunur musun? ${act("⚙ Ayarları aç", "spset:1")}`;
  if (e?.status === 429) return "Spotify biraz yavaşla dedi (çok istek); bir dakika sonra tekrar dene.";
  return `Spotify'da ${what}${nm()}: ${esc(e?.message || "bilinmeyen hata")}.`; }
async function run(body, okMsg, retry) { S.pend = { body, okMsg }; const r = await playBody(body);
  if (!r.ok) { if (r.why === "nodev") { startWait(); if (retry) { K.add("a", `Spotify'ı hâlâ göremiyorum${nm()}. Spotify uygulaması açık mı? Açıksa içinde bir şarkıya bir kez dokunup durdur, sonra buraya dön; gerisini ben hallederim. <a class="btn sm" href="${esc(webUrl(body))}" target="_blank" rel="noopener">▶ Spotify'da aç</a>`); return false; } } K.add("a", fail(r)); return false; } S.pend = null; K.add("a", okMsg(r.dev)); return true; }
const where = d => `telefonundaki Spotify'da (${esc(d?.name || "cihaz")})`;
async function handle(s, n = norm(s)) {
  K.add("a", `🎵 Spotify'da “${esc(s)}” arıyorum…`);
  try {
    const album = /\b(album|albumu|albumunu)\b/.test(n), plist = /(calma listesi|playlist)/.test(n);
    const q = s.replace(/(^|\s)(albümünü|albümü|albümü|albüm|albumunu|albumu|album|çalma listesini|çalma listesi|calma listesini|calma listesi|playlistini|playlisti|playlist)(?=\s|$)/gi, " ").replace(/\s+/g, " ").trim() || s;
    if (album || plist) { const f = await find(q, album ? "album" : "playlist"); const x = (album ? f.al : f.pl)[0];
      if (!x) { K.add("a", `Spotify'da “${esc(q)}” ${album ? "albümünü" : "çalma listesini"} bulamadım.`); return true; }
      return run({ context_uri: x.uri }, d => `💿 <b>${esc(x.name)}</b>${album ? " · " + esc(arts(x)) : ""} ${album ? "albümünü" : "listesini"} ${where(d)} çalıyorum.`), true; }
    const f = await find(q); S.last = { q, tr: f.tr, i: 0 };
    const a = f.ar.find(x => norm(x.name) === norm(q));
    if (a && !(f.tr[0] && norm(f.tr[0].name + " " + arts(f.tr[0])).length > norm(a.name).length && norm(q) !== norm(a.name))) {
      await run({ context_uri: a.uri }, d => `🎤 <b>${esc(a.name)}</b> şarkılarını ${where(d)} çalıyorum${nm()}. Reklamsız ve ekran kapalıyken de çalar; sen Cybernetic'te kalabilirsin.`); return true; }
    const t = f.tr[0]; if (!t) { K.add("a", `Spotify'da “${esc(q)}” bulamadım${nm()}. Sanatçı ve şarkı adını biraz farklı yazar mısın?`); return true; }
    await run({ uris: [t.uri] }, d => `🎵 <b>${esc(t.name)}</b> · ${esc(arts(t))}: ${where(d)} çalıyorum${nm()}. Reklamsız, arka planda çalar; Spotify öne gelmez. Bitince Spotify'ın otomatik çalması benzer şarkılarla sürdürür.${f.tr.length > 1 ? `<br><span class="sub">Yanlış şarkıysa “yanlış şarkı” de: ${f.tr.slice(1, 4).map(x => esc(x.name + " · " + arts(x))).join(" · ")}</span>` : ""}`);
  } catch (e) { K.add("a", fail(e)); }
  return true; }
async function ctl(c) {
  const map = { pause: ["/me/player/pause", "PUT"], play: ["/me/player/play", "PUT"], next: ["/me/player/next", "POST"], prev: ["/me/player/previous", "POST"] };
  const [p, m] = map[c]; await api(p, { method: m }); }
async function now() { const j = await api("/me/player/currently-playing?market=from_token"); const t = j?.item; return t ? { t: t.name, a: arts(t), playing: !!j.is_playing } : null; }
const sh = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/* Cyra oynatma listesindeki (YouTube başlıkları) şarkıları Spotify'da bulup sırayla çalar */
async function playPl(start, shuffle) {
  let items = st.pl.filter(x => x.k !== "f"); if (!items.length) return false;
  if (shuffle) sh(items); else { const s0 = Math.max(0, Math.min(start, items.length - 1)); items = items.slice(s0).concat(items.slice(0, s0)); }
  items = items.slice(0, 40); K.add("a", `🎶 Listendeki ${items.length} şarkıyı Spotify'da buluyorum…`);
  const uris = []; let miss = 0;
  for (let i = 0; i < items.length; i += 4) await Promise.all(items.slice(i, i + 4).map(async (x, k) => { try { const f = await find(x.t, "track"); if (f.tr[0]) uris[i + k] = f.tr[0].uri; else miss++; } catch { miss++; } }));
  const u = uris.filter(Boolean); if (!u.length) { K.add("a", "Listendeki şarkıları Spotify'da bulamadım."); return true; }
  await run({ uris: u }, d => `▶ Listenden ${u.length} şarkıyı ${where(d)} ${shuffle ? "karışık " : ""}çalıyorum.${miss ? ` ${miss} şarkıyı Spotify'da bulamadım.` : ""}`); return true; }
async function mine() {
  K.add("a", "🎧 Spotify kitaplığına bakıyorum…");
  try { const pl = (await api("/me/playlists?limit=30")).items?.filter(Boolean) || []; S.pls = pl;
    K.add("a", `🎧 <b>Spotify'daki listelerin</b>${nm()}:<div class="cypl">${act("❤ Beğenilen şarkılarım", "slike:1")} ${act("⭐ En çok dinlediklerim", "stopt:1")}${pl.map((x, i) => `<div class="cyplr"><span class="t">${esc(x.name)}</span>${act("▶", "spl:" + i)}</div>`).join("")}</div><span class="sub">Spotify'ın sana özel hazırladığı Daily Mix ve Haftalık Keşif listelerini Spotify, dış uygulamalara göstermiyor (2024'ten beri kapalı). Onlar için Spotify'ı aç; ya da beğendiklerin / en çok dinlediklerin üstteki düğmelerde.</span>`); }
  catch (e) { K.add("a", fail(e, "listelerine ulaşamadım")); } }
K.ACTS.spre = () => { if (S.pend) run(S.pend.body, S.pend.okMsg, true).catch(e => K.add("a", fail(e))); else K.add("a", "Tekrar çalınacak bir şey yok; şarkı adını söyle."); };
K.ACTS.spl = v => { const x = S.pls?.[+v]; if (x) run({ context_uri: x.uri }, d => `▶ <b>${esc(x.name)}</b> listesini ${where(d)} çalıyorum.`).catch(e => K.add("a", fail(e))); };
K.ACTS.slike = async () => { try { const u = sh(((await api("/me/tracks?limit=50&market=from_token")).items || []).map(x => x.track?.uri).filter(Boolean)); if (!u.length) return K.add("a", "Beğenilen şarkın görünmüyor."); await run({ uris: u }, d => `❤ Beğendiğin ${u.length} şarkıyı ${where(d)} karışık çalıyorum.`); } catch (e) { K.add("a", fail(e)); } };
K.ACTS.stopt = async () => { try { const u = sh(((await api("/me/top/tracks?limit=50&time_range=short_term")).items || []).map(x => x.uri)); if (!u.length) return K.add("a", "Henüz yeterli dinleme geçmişin görünmüyor."); await run({ uris: u }, d => `⭐ Son haftalarda en çok dinlediğin ${u.length} şarkıyı ${where(d)} karışık çalıyorum.`); } catch (e) { K.add("a", fail(e)); } };
K.ACTS.spset = () => { PA.go?.("ayar"); setTimeout(() => { const d = document.getElementById("cyraSet"); if (d) { d.open = true; d.querySelectorAll("details.cyel").forEach(x => { if (/Spotify/.test(x.querySelector("summary")?.textContent || "")) x.open = true; }); d.scrollIntoView({ behavior: "smooth", block: "start" }); } }, 450); };
const pm = K.ACTS.mplay, ps = K.ACTS.mshuf;
K.ACTS.mplay = v => on() && st.pl.some(x => x.k !== "f") ? playPl(+v || 0, false) : pm(v);
K.ACTS.mshuf = v => on() && st.pl.some(x => x.k !== "f") ? playPl(0, true) : ps(v);

/* komutlar (cyramusic'in kancasından önce çalışır; şarkı isteğini cyramusic → M.alt.handle bize verir) */
K.HOOKS.unshift(async (q, n) => {
  if (!/spotify/.test(n) && !on()) return false;
  if (/spotify/.test(n) && /(bagla|baglan|kur|ayar|nasil)/.test(n) && !linked()) { K.add("a", `Spotify'ı bağlamak için Ayarlar → Cyra → Müzik'teki adımları izle${nm()} (2 dakika, bir kez). ${act("⚙ Ayarları aç", "spset:1")}`); return true; }
  if (!linked()) return false;
  try {
    if (/(mix|mixler|mixlerim|listelerim|calma listelerim|kitaplig|spotify listelerim|bana ozel)/.test(n) && !/(oynatma listem|listeye|listeme|listeden)/.test(n)) { await mine(); return true; }
    if (/(begendi(gim|klerim)|begenilen)/.test(n) && /(cal|ac|oynat|dinlet)/.test(n)) { await K.ACTS.slike(); return true; }
    if (/(en cok dinlediklerim|en cok dinledigim)/.test(n)) { await K.ACTS.stopt(); return true; }
    if (M.playing) return false; /* uygulama içinde radyo/dosya çalıyorsa denetimler onlara */
    if (/^(ne calisiyor|ne caliyor|bu ne sarki|bu sarki ne|calan sarki ne|hangi sarki)/.test(n)) { const x = await now(); K.add("a", x ? `🎵 ${x.playing ? "Şu an çalıyor" : "Duraklatıldı"}: <b>${esc(x.t)}</b> · ${esc(x.a)}` : "Spotify'da şu an çalan bir şey yok."); return true; }
    if (/^(muzigi|sarkiyi|spotifyi|spotify)?\s*(durdur|duraklat|kapat|sustur|beklet|kes)$|^(muzigi|sarkiyi|spotifyi) (durdur|duraklat|kapat|sustur)/.test(n)) { await ctl("pause"); K.add("a", "⏸ Spotify'ı duraklattım."); return true; }
    if (/^(muzige|sarkiya|spotifya)? ?devam( et)?$|^(muzigi|sarkiyi|spotifyi) (devam ettir|surdur|baslat)/.test(n)) { await ctl("play"); K.add("a", "▶ Devam ediyor."); return true; }
    if (/^(yanlis sarki|bu degil)/.test(n) && !(S.last?.tr?.length > 1)) { K.add("a", "Başka sonuç yok; şarkıyı sanatçı adıyla birlikte söyler misin?"); return true; }
    if (/^(yanlis sarki|bu degil)/.test(n) && S.last?.tr?.length > 1) { S.last.i = (S.last.i + 1) % S.last.tr.length; const t = S.last.tr[S.last.i]; await run({ uris: [t.uri] }, () => `🎵 Bunu çalıyorum: <b>${esc(t.name)}</b> · ${esc(arts(t))}.`); return true; }
    if (/^(sonraki|baska|diger|siradaki) (sarki|parca)|^(sonraki|gec|atla)$/.test(n)) { await ctl("next"); K.add("a", "⏭ Sıradaki şarkı."); return true; }
    if (/^(onceki|geri) (sarki|parca)|^onceki$/.test(n)) { await ctl("prev"); K.add("a", "⏮ Önceki şarkı."); return true; }
  } catch (e) { K.add("a", fail(e, "bunu yapamadım")); return true; }
  return false; });

/* ayarlar */
K.EXTRA.push(() => { const s = rd();
  return `<details class="cyel"${!s.ref && st.ytOut === "spotify" ? " open" : ""}><summary>Spotify · ${s.ref ? `bağlı${s.devName ? " · son cihaz: " + esc(s.devName) : ""}` : "bağlı değil"}</summary>
  <p class="sub">Şarkılar telefonundaki Spotify uygulamasında arkada çalar (Premium: reklamsız, ekran kapalıyken de). Bir kez kurulur:</p>
  <ol class="sub" style="margin:4px 0 8px 18px;padding:0">
    <li><a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">developer.spotify.com/dashboard</a>'a Spotify hesabınla gir, <b>Create app</b>'e dokun.</li>
    <li>Ad ve açıklama istediğin gibi (ör. “Cyra”). <b>Redirect URI</b> kutusuna tam olarak şunu yaz ve <b>Add</b>: <code>${esc(RED())}</code> <button type="button" class="btn sm" data-cysp="cp">Kopyala</button></li>
    <li>“Which API/SDKs” bölümünde <b>Web API</b>'yi işaretle, kuralları onayla, <b>Save</b>.</li>
    <li>Açılan sayfadaki <b>Client ID</b>'yi kopyalayıp aşağıya yapıştır, “Spotify'a bağlan”a dokun ve izin ver.</li></ol>
  <div class="row" style="gap:8px;flex-wrap:wrap"><input type="text" data-cysp="cid" maxlength="40" autocomplete="off" spellcheck="false" placeholder="Client ID (32 karakter)" value="${esc(s.cid || "")}" style="flex:1;min-width:200px"></div>
  <div class="row mt" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn sm" data-cysp="go">${s.ref ? "Yeniden bağlan" : "Spotify'a bağlan"}</button>${s.ref ? `<button type="button" class="btn sm" data-cysp="test">Dene</button><button type="button" class="btn sm" data-cysp="off">Bağlantıyı kes</button>` : ""}</div>
  <p class="sub">Client ID ve giriş jetonu yalnızca bu cihazda saklanır, yedeğe de girmez. Spotify'a yalnızca aradığın şarkı adı ve çal/duraklat komutları gider. Spotify'ı telefonda bir kez açmış olman gerekir (kapalıyken cihaz görünmez).</p></details>`; });
document.addEventListener("click", async e => {
  const b = e.target.closest?.("#cyraBox [data-cysp]"); if (!b || b.tagName === "INPUT") return; const k = b.dataset.cysp;
  if (k === "cp") { try { await navigator.clipboard.writeText(RED()); PA.toast?.("Kopyalandı"); } catch { PA.toast?.(RED()); } return; }
  if (k === "go") { const v = (document.querySelector('#cyraBox [data-cysp="cid"]')?.value || "").trim(); if (!CID.test(v)) { PA.toast?.("Client ID 32 karakterlik harf/rakam olmalı"); return; } const s = rd(); if (s.cid !== v) { delete s.tok; delete s.ref; } s.cid = v; wr(s); st.ytOut = "spotify"; K.save(); login(); return; }
  if (k === "off") { if (!confirm("Spotify bağlantısı kesilsin mi?")) return; const s = rd(); delete s.tok; delete s.ref; delete s.exp; wr(s); if (st.ytOut === "spotify") st.ytOut = "music"; K.save(); PA.toast?.("Spotify bağlantısı kesildi"); K.add("a", "Spotify bağlantısını kestim; şarkılar yine YouTube Music'te açılacak."); return; }
  if (k === "test") { try { const d = await device(); PA.toast?.(d ? `Spotify hazır: ${d.name}` : "Bağlı, ama Spotify telefonda açık değil"); } catch (er) { PA.toast?.(er.auth ? "Bağlantı düşmüş, yeniden bağlan" : er.message); } } });

/* Claude aracı */
if (K.XT) { K.XT.tools.push({ name: "spotify", description: "Kullanıcının Spotify hesabını (bağlıysa) yönetir: şarkı/sanatçı/albüm çalar (telefonundaki Spotify uygulamasında, arka planda), duraklatır, devam ettirir, sonraki/önceki, şu an çalanı söyler, listelerini gösterir.", input_schema: { type: "object", properties: { action: { type: "string", enum: ["play", "pause", "resume", "next", "prev", "now", "playlists"] }, query: { type: "string" } }, required: ["action"] } });
  K.XT.run.spotify = async a => { if (!linked()) return { bagli: false, not: "Ayarlar → Cyra → Müzik'ten bağlanmalı" };
    try { const x = a?.action; if (x === "play") { await handle(String(a.query || "")); return { istendi: true }; } if (x === "now") return { calan: await now() }; if (x === "playlists") { await mine(); return { gosterildi: true }; }
      await ctl({ pause: "pause", resume: "play", next: "next", prev: "prev" }[x] || "pause"); return { tamam: true }; } catch (e) { return { hata: e.message }; } };
  Object.assign(K.XT.stat, { spotify: "Spotify'a bakıyorum" }); }

M.alt = { on, handle, pause: () => { if (linked() && S.at) ctl("pause").catch(() => { }); S.at = 0; } };
Object.assign(S, { on, linked, handle, api, device, login, find, clean });
})();
