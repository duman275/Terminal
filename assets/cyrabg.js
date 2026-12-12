/* Cyra · arka planda çalışma (yalnızca sahibin cihazında; PA.cyraBg):
   - st.bg (varsayılan açık): uygulama arka plandayken de Cyra fiyat alarmlarını, planları, haber/olay alarmlarını, pozisyonları ve
     ani hareketleri kontrol eder; önemli gelişme bildirimle gelir (cyrabrief/cyramind/cyralive/cyraplus döngüleri bu ayara bakar).
   - st.bgKeep (varsayılan açık): Android'de tarayıcı arka plandaki sayfayı birkaç dakika sonra dondurur. Ses çalan sayfa dondurulmadığı için,
     uygulama arka plana geçince duyulmayacak kadar kısık bir ses döngüsü çalınır (Android bildiriminde "Cyra arka planda izliyor"; oradan durdurulur).
     Ses öğesi ilk dokunuşta hazırlanır (telefonlar dokunuşsuz başlayan sesi engeller). Ön plana dönünce durur.
   - iPhone/iPad: Safari arka plandaki web uygulamasını kısa sürede askıya alır; bunu web sayfası aşamaz (yerel uygulama ya da sunucu gerekir).
   Hiçbir veri dışarı gitmez. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { esc } = PA, st = K.st;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const B = PA.cyraBg = PA.cyraBg || { au: null, url: null, on: false, primed: false, stopped: false, since: 0, err: "" };

/* duyulmayacak kadar kısık (±2/32768 ≈ −84 dBFS) 4 sn'lik gürültü: tamamen sıfır olsaydı tarayıcı "sessiz" sayıp sayfayı yine dondurabilirdi */
function wav() { if (B.url) return B.url; const sr = 8000, n = sr * 4, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, (i % 7 < 3 ? 2 : -2), true);
  return (B.url = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }))); }
function el() { if (B.au) return B.au; const a = new Audio(); a.loop = true; a.preload = "auto"; a.setAttribute("playsinline", ""); a.src = wav(); a.volume = 1;
  a.addEventListener("pause", () => { if (B.on && document.hidden) { B.on = false; B.stopped = true; } });
  return (B.au = a); }
/* v349: "Uyanık tut" varsayılan KAPALI ve yalnızca açıkça istenince: sessiz ses döngüsü telefonun ses odağını alıp YouTube/Spotify gibi başka uygulamalardaki müziği durduruyordu */
if (st.bgKeepV !== 1) { st.bgKeep = false; st.bgKeepV = 1; try { K.save(); } catch { } }
/* v352: piyasa radyosu açıkken de (kullanıcı açtı): yoksa telefon sayfayı uyutur ve sıradaki yayın hiç başlamaz */
const radioOn = () => !!st.orc?.radio?.on;
const want = () => !IOS && !!PA.cyraAudioOk?.() && ((st.bg !== false && st.bgKeep === true) || radioOn());
/* ilk dokunuşta hazırla (çal + hemen duraklat): sonra arka planda dokunuşsuz başlayabilir */
function prime() { if (B.primed || !want()) return; const a = el(); B.primed = true; a.play().then(() => { if (!document.hidden && !B.on) a.pause(); setTimeout(() => { if (!document.hidden && !B.on && !a.paused) a.pause(); }, 800); }).catch(e => { B.primed = false; B.err = e?.name || "hata"; }); }
document.addEventListener("pointerdown", prime, true);
function media(on) { try { const ms = navigator.mediaSession; if (!ms) return;
    if (on) { ms.metadata = new MediaMetadata({ title: "Cyra arka planda izliyor", artist: "Cybernetic", album: "Alarmlar, pozisyonlar ve önemli gelişmeler", artwork: PA.cyraArt?.() || [{ src: "icons/brand/cyra-3.jpg", sizes: "192x192", type: "image/jpeg" }] });
      ms.setActionHandler("pause", () => { stop(true); }); ms.setActionHandler("stop", () => { stop(true); }); ms.playbackState = "playing"; }
    else if (ms.metadata?.title === "Cyra arka planda izliyor") { ms.metadata = null; ms.playbackState = "none"; } } catch { } }
/* müzik ya da Cyra'nın sesi çalıyorsa zaten uyanık: ayrıca çalma */
const busyAudio = () => !!(PA.cyraAnySpeaking || PA.cyraSpeaking)?.() || !!PA.cyraMusic?.playing;
function start() { if (!want() || B.on || B.stopped || busyAudio()) return; const a = el();
  a.play().then(() => { B.on = true; B.since = Date.now(); B.err = ""; media(true); }).catch(e => { B.err = e?.name === "NotAllowedError" ? "tarayıcı dokunuşsuz sesi engelledi" : (e?.name || "hata"); }); }
function stop(user) { if (B.au && !B.au.paused) try { B.au.pause(); } catch { } B.on = false; if (user) B.stopped = true; media(false); }
document.addEventListener("visibilitychange", () => { if (document.hidden) setTimeout(() => { if (document.hidden) start(); }, 1500); else { stop(); B.stopped = false; } });
/* arka plandayken Cyra konuşması/müzik bitince döngüyü yeniden başlat (eskiden yalnızca arka plana geçerken bir kez deneniyordu) */
setInterval(() => { if (document.hidden && !B.on) start(); }, 15e3);
addEventListener("pagehide", () => stop());

/* durum metni */
function status() {
  const watch = [st.alerts?.length ? `${st.alerts.length} fiyat alarmı` : "", st.plans?.length ? `${st.plans.length} plan` : "", st.nalerts?.length ? `${st.nalerts.length} haber alarmı` : "", st.falerts?.length ? `${st.falerts.length} fonlama alarmı` : "",
    PA.hlAcct?.livePositions?.()?.length ? "pozisyonların" : ""].filter(Boolean);
  const perm = "Notification" in window ? Notification.permission : "yok";
  const L = [];
  L.push(st.bg === false ? "Arka planda çalışma <b>kapalı</b>: uygulamadan çıkınca kontrolleri durduruyorum." : `Arka planda çalışma <b>açık</b>: uygulamadan çıksan da ${watch.length ? watch.join(", ") : "ani hareketleri ve önemli haberleri"} izlemeye devam ediyorum; önemli bir şey olunca bildirim gönderirim.`);
  if (IOS) L.push("iPhone'da Safari arka plandaki web uygulamasını kısa süre sonra askıya alıyor; bunu bir web sayfası aşamıyor. Uygulama açıkken her şey çalışır; kapanınca ilk açtığında kaçırdıklarını özetlerim.");
  else if (st.bg !== false) L.push(st.bgKeep !== true ? "“Uyanık tut” kapalı (telefonda çalan müziğini durdurmamak için): telefon bir süre sonra beni uyutabilir; açınca arka plandaki YouTube/Spotify müziği durur." : `“Uyanık tut” açık: arka plana geçince duyulmayacak kadar kısık bir ses döngüsüyle uyanık kalıyorum (bildirim çubuğunda “Cyra arka planda izliyor”; oradan durdurabilirsin).${B.primed ? "" : " Hazırlanmam için ekrana bir kez dokunman yeterli."}${B.err ? ` <span class="sub">Son durum: ${esc(B.err)}.</span>` : ""}`);
  L.push(perm === "granted" ? "Bildirim izni var." : perm === "denied" ? "<b>Bildirim izni kapalı</b>: arka planda haber veremem. Tarayıcı/site ayarlarından bildirimlere izin ver." : `Bildirim izni henüz verilmedi. <button type="button" class="btn sm cyact" data-cya="bgperm:1">Bildirim izni ver</button>`);
  L.push('<span class="sub">Telefon pil tasarrufu bu uygulamayı kısıtlıyorsa (Android: Ayarlar → Uygulamalar → Chrome / Cybernetic → Pil → Kısıtlanmamış) arka planda daha güvenilir çalışırım. Uygulamayı “son kullanılanlar”dan kaydırıp kapatırsan ben de kapanırım.</span>');
  return L.join("<br>"); }
K.ACTS.bgperm = async () => { try { const r = await Notification.requestPermission(); K.add("a", r === "granted" ? "Bildirim izni verildi; arka planda haber verebilirim." : "Bildirim izni verilmedi."); } catch { K.add("a", "Bu tarayıcı bildirim iznini desteklemiyor."); } };

K.HOOKS.unshift(async (q, n) => {
  if (/(arka ?plan(da)? (calis|calisma|durum|ac|kapat|izle|devam)|arka planda (da )?(calis|devam et|calismaya devam)|kapatinca (da )?calis|cikinca (da )?calis|uygulamadan cikinca|uyanik tut)/.test(n)) {
    if (/(kapat|calisma(sin|)$|durdur|istemiyorum)/.test(n) && !/(kapatinca|kapattigimda)/.test(n)) { st.bg = false; K.save(); stop(true); K.add("a", `Tamam${nm()}, arka planda çalışmayı kapattım; uygulamadan çıkınca kontrolleri durduracağım.`); return true; }
    const ask0 = /(durum|mi\b|mu\b|mi$|mu$|musun|misin|geliyor mu|nasil)/.test(n) && !/(ac\b|calis(sin|)$|devam et|izle$|tut$)/.test(n);
    if (!ask0 && (st.bg === false || (/uyanik tut/.test(n) && st.bgKeep !== true))) { st.bg = true; if (/uyanik tut/.test(n)) { st.bgKeep = true; prime(); } K.save(); }
    K.add("a", `👍 Tamam${nm()}. ${status()}`); return true; }
  return false; });

K.EXTRA.push(() => `<h3 class="mt">Arka planda çalışma</h3>
  <label class="cyrow"><input type="checkbox" data-cybg="bg"${st.bg !== false ? " checked" : ""}> Uygulama arka plandayken de izle ve bildirim gönder</label>
  <label class="cyrow"><input type="checkbox" data-cybg="bgKeep"${st.bgKeep === true ? " checked" : ""}${IOS ? " disabled" : ""}> Uyanık tut (Android; kısık ses döngüsüyle telefonun beni uyutmasını engeller) <span class="sub">— dikkat: açıkken YouTube, Spotify gibi uygulamalarda çalan müzik durur</span></label>
  <p class="sub">${IOS ? "iPhone'da Safari arka plandaki web uygulamasını askıya alır; Cyra yalnızca uygulama açıkken çalışır." : "Bildirim çubuğunda “Cyra arka planda izliyor” görünür; oradan durdurabilirsin. Pil kullanımı biraz artar."} “arka plan durumu” yazarak kontrol edebilirsin.</p>`);
document.addEventListener("change", e => { const c = e.target.closest?.("#cyraBox [data-cybg]"); if (!c) return; st[c.dataset.cybg] = c.checked; K.save(); if (!c.checked) stop(true); else prime(); });

if (K.XT) { K.XT.tools.push({ name: "background_status", description: "Cyra'nın uygulama arka plandayken çalışma durumu (açık/kapalı, uyanık tut, bildirim izni, izlenenler). Kullanıcı arka planda çalışmayı sorarsa ya da açmanı isterse kullan.", input_schema: { type: "object", properties: { enable: { type: "boolean" } } } });
  K.XT.run.background_status = async a => { if (a?.enable === true) { st.bg = true; K.save(); } else if (a?.enable === false) { st.bg = false; K.save(); stop(true); }
    return { durum: status().replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() }; };
  K.XT.stat.background_status = "arka plan durumuna bakıyorum"; }

B.remedia = () => { if (B.on) media(true); };
Object.assign(B, { start, stop, prime, status });
})();
