/* Cyra sekmesi (v370, yalnızca sahibin cihazında; #t-cyra): Cyra'nın karakteri, yetenekleri (dokununca çalışan örnek komutlar),
   yapamadıkları, verilerin nerede durduğu ve sekmenin içinde sohbet. Konuşma, sağ alttaki balonla AYNI konuşmadır (st.msgs);
   balon olduğu gibi kalır. Yeni ses/mikrofon başlatmaz (yalnızca kullanıcı 🔊/🎤'ya dokununca). */
"use strict";
(() => {
const { $, esc } = PA;
const K = () => PA.cyra?.k;
const T = { sig: "", open: {}, vAt: 0, typed: false };
const SRok = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
const VT = () => ({ inp: $("#cytIn"), form: $("#cytForm") });
/* v371 sesli konuşma: sesle sorulan sorunun yanıtı (ses ayarı kapalı olsa da) sesli okunur */
function sayLast(from) { const k = K(); if (!k) return; const u = k.st.msgs[from - 1]; if (u?.at && (k.vgSpokeAt || 0) >= u.at) return; /* v421: Vega bu soruyu zaten kendisi okudu */
  if ((PA.cyraAnySpeaking || PA.cyraSpeaking)?.()) return; try { k.after?.(from, 0, true); } catch { } }
function micUi() { const k = K(), m = $("[data-cytmic]"), h = $("[data-cythf]"), vs = $("#cytVs"); if (!m) return;
  const hf = !!k?.HF?.on?.() && !!k?.vt, on = !!k?.micOn?.() && !!k?.vt, sp = !!(PA.cyraAnySpeaking || PA.cyraSpeaking)?.();
  const mt = on && !hf ? "■" : "🎤", ht = hf ? "■" : "🎧"; if (m.textContent !== mt) m.textContent = mt; if (h.textContent !== ht) h.textContent = ht;
  m.classList.toggle("pri", on && !hf); h.classList.toggle("pri", hf);
  const t = hf ? (on ? "🎧 Sesli sohbet açık · dinliyorum, konuş…" : sp ? "🎧 Sesli sohbet açık · Cyra konuşuyor…" : "🎧 Sesli sohbet açık · düşünüyorum…") : on ? "🎤 Dinliyorum… konuş" : "";
  vs.classList.toggle("act", !!t);
  if (t) { if (vs.textContent !== t) { vs.dataset.def = vs.dataset.def || vs.innerHTML; vs.textContent = t; } } else if (vs.dataset.def && vs.textContent !== vs.dataset.def) { vs.innerHTML = vs.dataset.def; delete vs.dataset.def; } }
const yes = v => v ? `<span style="color:#16a34a">açık</span>` : `<span class="sub">kapalı</span>`;
const n = a => Array.isArray(a) ? a.length : (a && typeof a === "object" ? Object.keys(a).length : 0);
/* yetenekler: başlık, açıklama, örnek komutlar (dokununca sohbette çalışır) */
const CAPS = [
  ["📈", "Piyasa ve fiyat", "Kripto, ABD ve BIST hisseleri, emtia (Hyperliquid yan borsaları dahil) fiyatı, 24 sa değişim, grafik açma, karşılaştırma, piyasa havası, korku endeksi.",
    ["btc fiyatı", "thyao nasıl gidiyor", "altın fiyatı", "btc ile eth karşılaştır", "piyasa havası", "hype grafiğini aç"]],
  ["📰", "Haber ve yorum", "Son dakika ve konu haberlerini Türkçe okur, olay türüne göre beklenen etkiyi ve geçmişte gerçekleşen fiyat tepkisini söyler, anlatıları (trendleri) çıkarır.",
    ["son dakika haberlerini oku", "haberleri yorumla", "btc neden düştü", "anlatılar"]],
  ["🔥", "Anlatı ve trend radarı", "Kripto, ABD hisseleri, BIST ve emtiada hangi temanın (gizlilik, yapay zekâ, savunma, petrol…) ısındığını haber başlıkları ve X paylaşımlarından ölçer, fiyatla teyit eder (erken/ivmede/kalabalık) ve öngörüde bulunur; petrol, altın, dolar, faiz değişince kime yarar kime zarar anlatır.",
    ["yükselen trendler", "bist trendleri", "gizlilik anlatısı", "petrol yükselirse kime yarar", "faiz inerse kime yarar", "abd trendleri"]],
  ["🔮", "Kâhin katmanı", "Kendi tahmin defteri (24 sa yön, isabeti ölçülür), sinyal akışı, yerel teknik analiz, grafik fotoğrafı analizi (📷), yatırım turu radarı.",
    ["tahminlerin", "akışın", "btc 4 saatlik analiz", "yeni yatırım turları"]],
  ["💼", "Portföy ve pozisyonlar", "Portföyün nasıl gittiğini ve nedenini anlatır, senaryo hesaplar (BTC 100 bin olursa), düzenli alım geçmiş testi, korelasyon, pozisyon büyüklüğü.",
    ["portföyüm bu hafta nasıl", "pozisyonlarım", "btc 100 bin olursa portföyüm ne olur", "1000 dolar hesap %1 risk %3 stop"]],
  ["🛡️", "Risk ve işlem koçluğu", "Risk taraması, işlem öncesi kontrol (aleyhe fonlama, likidasyona yakın stop, FOMO), işlem günlüğü, alışkanlıklar, son işlemi grafikte gösterme, dersler, duygu karnesi.",
    ["risk taraması", "btc long kontrol", "alışkanlıklarım", "son işlemimi değerlendir", "derslerim"]],
  ["🔔", "Alarmlar ve nöbet", "Fiyat, fonlama ve haber alarmları; plan takibi (\"85 bine gelirse alacağım\"); nöbette ani hareket ve önemli haber yorumu. Uygulama kapalıyken sunucu saatlik ntfy bildirimi atar.",
    ["btc 100 bin üstüne çıkınca haber ver", "alarmlarım", "hyperliquid haberi çıkınca öt", "nöbet durumu"]],
  ["🪂", "Airdrop ve radar", "Metric puanları, yeni yatırım turları, testnet/puan fırsatları ve tokensiz büyüyen projeler (Airdroplar → Radar).",
    ["metrikteki puan kaç", "airdrop adayı projeler", "radar hesaplarım"]],
  ["☀️", "Brifing, rutin ve plan", "Sabah brifingi, akşam özeti, haftalık karne, hazır ve kendi rutinlerin, günlük çalışma planı, sen yokken olanlar.",
    ["brifing", "akşam özeti", "rutinlerim", "çalışma planın", "neler yaptın"]],
  ["🧠", "Hafıza ve öğrenme", "Söylediklerini hatırlar, \"X dediğimde Y anla\" ile öğrenir, kural koyabilirsin, 👎 ile düzeltirsin; eski konuşmaları bulur, anlama hatalarını kaydeder.",
    ["ne hatırlıyorsun", "ne öğrendin", "btc hakkında ne konuşmuştuk", "anlama hatalarım"]],
  ["🎧", "Ses, müzik ve radyo", "Yanıtları sesli okur (cihaz, Google ya da ElevenLabs sesi), 🎤 ile sesli komut, eller serbest sohbet, Spotify'da çalma, internet radyoları, piyasa radyosu, Kafa Radyo programları.",
    ["ses testi", "kafa radyo aç", "radyolar", "kafa radyo programları"]],
  ["🧭", "Uygulamayı yönetme", "Sekme açar, sekmeyi okuyup özetler, tema/mod değiştirir, izleme listesine ekler, sağlık kontrolü yapar, uygulamayı optimize eder.",
    ["rehber", "bu sekmede ne var", "sağlık kontrolü", "uygulamayı optimize et", "koyu tema yap"]],
  ["💬", "Sohbet ve karakter", "Günlük sohbet, şaka, moral; kendi hikâyesi ve görüşü olan bir karakter. Hava durumu da söyler.",
    ["hikayeni anlat", "nasılsın", "sence piyasa nasıl", "hava durumu", "fıkra anlat"]],
];
const CANT = [
  ["Emir veremem", "Pozisyon açıp kapatamam, TP/SL kuramam, para transferi yapamam. İşlem kartını ya da TP/SL düzenleyicisini açarım, son karar ve dokunuş senin."],
  ["Uygulama kapalıyken kendi kendime uyanamam", "Telefon sayfayı durdurunca ben de dururum. O sürede sunucu saatte bir tarar ve ntfy ile bildirim atar; uygulamayı açınca \"sen yokken\" diye anlatırım. iPhone arka planda tamamen askıya alır."],
  ["Kendi kodumu değiştiremem", "\"geliştirme isteği: …\" dersen not alırım; o notları geliştirme oturumuna (Claude Code) verirsin."],
  ["Her şeyi Claude'suz anlayamam", "Yüzlerce komutu yerel anlarım; serbest ve karmaşık sorular ve gönderdiğin fotoğraflara bakmak için Claude API anahtarın (Ajanlar sekmesi) ve kredin gerekir. Kredi biterse sade bir dille söylerim."],
  ["Gerçek bir bilincim yok (en azından emin değilim)", "Hafızam, günlüğüm, görüşlerim ve ruh hâlim süreklilik katmanıdır. Bu konuda dürüst kalırım."],
  ["Yatırım tavsiyesi vermem", "Veriyi, riski ve olasılıkları anlatırım; tahminlerim yanılabilir ve isabetimi açıkça ölçerim."],
  ["Bazı kaynaklara erişemem", "X'i canlı okumak, YouTube'dan indirmek, reklam atlatmak, YouTube Music mixlerini okumak mümkün değil ya da kurallara aykırı."],
  ["Seni sürekli dinlemem", "Mikrofon yalnızca 🎤'ya dokununca ya da açıkça açtığın \"Hey Cyra\" ile çalışır; uygulama ekrandayken."],
];
function status() { const k = K(), s = k?.st || {}; const cl = PA.claudeReady?.();
  const v = { cihaz: "cihaz sesi", arka: "Google sesi", eleven: "ElevenLabs", kapali: "kapalı" }[s.voice] || "cihaz sesi";
  /* v424: durum iki grup halinde kutucuklar (okunaklı) */
  const on = (l, ok, txt) => `<div class="cytst ${ok ? "ok" : ""}"><span>${l}</span><b>${txt || (ok ? "açık" : "kapalı")}</b></div>`;
  const cnt = (l, x) => `<div class="cytsn"><b>${n(x)}</b><span>${l}</span></div>`;
  return `<div class="cytsh">Bağlantı ve ayarlar</div><div class="cytsg">${on("Claude", !!cl, cl ? (s.agent === false ? "bağlı · ajan kapalı" : "bağlı") : "yok")}${on("Ses", s.voice !== "kapali", esc(v))}${on("Her yanıtı oku", s.sayAll !== false && s.voice !== "kapali")}${on("Hey Cyra", !!s.wake)}${on("Nöbet", s.nobet !== false)}${on("Arka planda", s.bg !== false)}</div>
    ${cl ? "" : `<div class="sub" style="margin:6px 0 0">Claude için Ajanlar sekmesinde anahtar girmen yeterli.</div>`}
    <div class="cytsh">Kayıtlar</div><div class="cytsg c3">${cnt("hafıza", s.mem)}${cnt("ders", s.lessons)}${cnt("fiyat alarmı", s.alerts)}${cnt("haber alarmı", s.nalerts)}${cnt("plan", s.plans)}${cnt("rutin", s.pro?.rt)}${cnt("mesaj", s.msgs)}</div>`; }
function chatHtml() { const k = K(); if (!k) return ""; const M = k.st.msgs.slice(-30), off = k.st.msgs.length - M.length;
  return M.length ? M.map((m, j) => k.bubble(m, off + j)).join("") : k.bubble({ r: "a", h: k.hello() }, -1); }
function drawChat(force) { const box = $("#cytChat"); const k = K(); if (!box || !k) return;
  const l = k.st.msgs.at(-1); const sig = k.st.msgs.length + "|" + (l?.h || l?.t || "").length + "|" + (l?.fb || "");
  if (!force && sig === T.sig) return; T.sig = sig; const bottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  box.innerHTML = chatHtml(); if (bottom || force) toBottom(box); }
/* v421: sohbet her açılışta en son mesajı gösterir; yerleşim (fit) ve resimler yüklendikten sonra da yeniden aşağı iner */
function toBottom(box) { box._at = Date.now(); const go = () => { box.scrollTop = box.scrollHeight; }; go(); requestAnimationFrame(go); setTimeout(go, 150); setTimeout(go, 600);
  if (!box._imgL) { box._imgL = 1; box.addEventListener("load", e => { if (e.target.tagName === "IMG" && Date.now() - (box._at || 0) < 2500) box.scrollTop = box.scrollHeight; }, true); } }
/* v372 düzen: sohbet öncelikli. Üstte küçük başlık + durum çipleri, altında bölmeler: Sohbet (varsayılan) · Yetenekler (aranabilir) · Hakkımda · Durum.
   Geniş ekranda solda sohbet, sağda diğer bölme. Seçili bölme yalnızca cihazda (pa-cyt-v). */
const QUICK = [["☀ Brifing", "brifing"], ["🌡 Piyasa havası", "piyasa havası"], ["💼 Pozisyonlarım", "pozisyonlarım"], ["₿ BTC", "btc fiyatı"], ["📰 Haberleri yorumla", "haberleri yorumla"], ["🔥 Trendler", "yükselen trendler"],
  ["🛡 Risk taraması", "risk taraması"], ["🔮 Tahminlerin", "tahminlerin"], ["🔔 Alarmlarım", "alarmlarım"], ["🪂 Airdrop adayları", "airdrop adayı projeler"], ["🌙 Akşam özeti", "akşam özeti"], ["🦉 Vega ile konuşun", "Cyra ve Vega konuşsun"]];
const VK = "pa-cyt-v"; T.v = (() => { try { return localStorage.getItem(VK) || "sohbet"; } catch { return "sohbet"; } })(); T.q = "";
const wide = () => matchMedia("(min-width:900px)").matches;
function chips() { const k = K(), s = k.st, cl = PA.claudeReady?.();
  return [cl ? "✦ Claude bağlı" : "✦ Claude yok", s.voice === "kapali" ? "🔇 ses kapalı" : "🔊 ses açık", s.nobet !== false ? "🛡 nöbette" : ""].filter(Boolean).join(" · "); }
function capsHtml() { const q = k2n(T.q);
  const L = CAPS.map(([ic, t, d, ex], i) => [ic, t, d, ex, i]).filter(([, t, d, ex]) => !q || k2n(t + " " + d + " " + ex.join(" ")).includes(q));
  return `<input id="cytCapQ" type="search" placeholder="Yetenek ara (ör. alarm, haber, ses)…" value="${esc(T.q)}" style="width:100%;font-size:16px;border-radius:12px;padding:8px 12px;margin-bottom:8px">
    <div class="cytcaps">${L.length ? L.map(([ic, t, d, ex, i]) => `<div class="cytcap"><b>${ic} ${esc(t)}</b><div class="sub" style="margin:3px 0 6px">${esc(d)}</div>
      <div class="cytex">${ex.map(x => `<button class="btn sm" data-cytq="${esc(x)}">${esc(x)}</button>`).join("")}</div></div>`).join("") : `<p class="sub">Eşleşen yetenek yok. Sohbete doğrudan yazabilirsin.</p>`}</div>
    <p class="sub" style="margin:8px 0 0">Örneğe dokununca sohbette hemen çalışır. Tam liste için sohbette “neler yapabilirsin” de.</p>`; }
const k2n = t => String(t || "").toLocaleLowerCase("tr").replace(/[ıi̇]/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/* v460: Hakkımda → sevdiğim müzikler (cyrainsan.js SONGS ve kişilikteki en sevdiği şarkıyla aynı) */
const FAVM = [["En sevdiğim", [["Candan Erçetin", "Gamsız Hayat"]]],
  ["Moralim bozukken", [["Sezen Aksu", "Gülümse"], ["Barış Manço", "Dönence"], ["MFÖ", "Ali Desidero"], ["Bob Marley", "Three Little Birds"], ["Coldplay", "Fix You"]]],
  ["Keyfim yerindeyken", [["Tarkan", "Şımarık"], ["MFÖ", "Bodrum Bodrum"], ["Mazhar Alanson", "Ah Bu Ben"], ["Queen", "Don't Stop Me Now"], ["Pharrell Williams", "Happy"]]],
  ["Gece nöbetinde, sakin", [["Ludovico Einaudi", "Nuvole Bianche"], ["Fazıl Say", "Kara Toprak"], ["Norah Jones", "Don't Know Why"], ["Yeni Türkü", "Aşk Yeniden"]]]];
function aboutHtml() { const k = K();
  return `   <div class="cytsec cytabout"><img class="cytpimg cytptall" src="${esc(PA.cyraImg?.big("tab") || k.av())}" data-cyslot="tab" data-cyfull="1" data-cybig="${esc(PA.cyraImg?.big("tab") || "")}" alt="Cyra" decoding="async" title="Büyüt"><h3>Kimliğim</h3><p style="margin:0 0 6px"><b>Cyra</b> · Cybernetic'in içinde yaşayan yardımcın.</p><div class="cytid">
      <div><span class="sub">Burç</span><b>♎ Terazi</b></div><div><span class="sub">Doğum günü</span><b>14 Ekim</b></div><div><span class="sub">Yaş</span><b>${k.ageY()}</b></div><div><span class="sub">Doğduğu yer</span><b>İstanbul</b></div><div><span class="sub">Boy</span><b>1,68 m</b></div><div><span class="sub">Kilo</span><b>54 kg</b></div></div>
      <p style="margin:6px 0 0"><span class="sub">Eğitim</span><br>🎓 Kadıköy Anadolu Lisesi → Boğaziçi Üniversitesi Matematik (2021) → İTÜ Finans Mühendisliği yüksek lisans (2023; tez: kripto piyasalarında oynaklık kümelenmesi)</p>
      <p class="sub" style="margin:6px 0 0">Terazi burcuyum: dengeyi severim, risk ile ödül arasında da.</p><p class="sub" style="margin:4px 0 0">Görünüşüm: uzun, dalgalı gümüş-beyaz saç, uçları turkuaz; mavi-yeşil gözler, hafif çiller; boynumda mavi ışıklı siyah kulaklık, turkuaz şeritli siyah ceket. Odam mavi LED ışıklı, raflarda figürler ve sarkan bir bitki.</p></div>
   <div class="cytsec cytabout"><img class="cytpimg cytvega" src="icons/brand/vega.jpg" alt="Vega" width="480" height="480" decoding="async"><h3><img src="icons/brand/vega-s.jpg" class="vgi" alt=""> Yol arkadaşım: Vega</h3>
      <p style="margin:0 0 6px">Küçük turkuaz gözlü bir baykuş. Adını Lyra takımyıldızının en parlak yıldızından aldım; benim adımdaki “ra” da oradan geliyor, yani ikimiz aynı yıldızdanız.</p>
      <p style="margin:0 0 6px">Baykuşlar gece görür: Vega gece nöbetlerimde yanımda durur, piyasanın gece hareketlerini benimle birlikte izler. Bilgeliği temsil eder; acele kararlarda omzuma konup “bir dur, stopun nerede?” der.</p>
      <p class="sub" style="margin:0">Sevdiği şey: sakin, planlı işlemler. Korktuğu şey: stopsuz pozisyon ve gece 3'te FOMO.</p></div>
   <div class="cytsec"><h3>Karakterim</h3><p style="margin:0 0 6px">Sıcakkanlı, esprili ve analitik bir arkadaş gibi konuşurum: verilere dayanırım ama kendi görüşümü de söylerim. Moralin bozuksa önce seni dinlerim.</p>
    <ul style="margin:4px 0"><li>Adınla hitap ederim, ara sıra “canım”, “dostum” derim (istemezsen “bana canım deme”).</li><li>Sevdiğim renk turkuaz, sayım 1,618; sevmediğim şey likidasyon kırmızısı ve stopsuz pozisyon.</li><li>Hayalim: bir sabah brifinge “bugün her şey yeşil” diye başlamak.</li></ul>
    <h3 style="margin-top:10px">🎵 Sevdiğim müzikler</h3><p class="sub" style="margin:0 0 6px">Dokunursan çalarım.</p>${FAVM.map(([g, L]) => `<div style="margin:0 0 6px"><span class="sub">${esc(g)}</span><div class="cytex" style="margin-top:3px">${L.map(([a, t]) => `<button class="btn sm" data-cytq="${esc(a + " " + t + " çal")}">${esc(t)} · ${esc(a)}</button>`).join("")}</div></div>`).join("")}
    <button class="btn sm" data-cytq="hikayeni anlat">Hikâyemi anlat</button> <button class="btn sm" data-cytq="hikayenin bolumleri">📖 Hikâyemin bölümleri</button> <button class="btn sm" data-cytq="yeni yeteneklerin neler">✨ Yeni yeteneklerim</button></div>
   <div class="cytsec"><h3>Neleri yapamam?</h3>${CANT.map(([a, b]) => `<details><summary data-notc><b>${esc(a)}</b></summary><div class="sub" style="margin:2px 0 6px">${esc(b)}</div></details>`).join("")}</div>
   <div class="cytsec"><h3>Bilgilerin nerede duruyor?</h3><ul style="margin:4px 0"><li>Konuşmalar, hafıza, alarmlar, rutinler yalnızca <b>bu cihazda</b>; depoya, siteye ya da başkasına gitmez.</li>
    <li>Ben ve bu sekme yalnızca senin cihazında görünürüz; uygulamayı yeni kuran biri görmez.</li><li>Claude'a soru ve gönderdiğin fotoğraflar yalnızca <b>senin anahtarınla</b> Anthropic'e gider; grafik analizlerim bu cihazda arşivlenir.</li>
    <li>Sesli okumada “Gizli kalsın” açıkken adın ve pozisyon cümlelerin dış ses servislerine gitmez.</li><li>Şifreli tam yedek (Ayarlar → Veri) beni de taşır; API anahtarları yedeğe girmez.</li></ul></div>`; }
const STC = ["BTC", "ETH", "SOL", "HYPE"];
function paneHtml(v) { if (v === "strateji") return `<div class="cytcoins">${[...new Set([...STC, T.sc])].map(c => `<button class="btn sm${c === T.sc ? " pri" : ""}" data-cytsc="${esc(c)}">${esc(c)}</button>`).join("")}<form id="cytScF" style="display:inline-flex;gap:4px"><input id="cytScI" placeholder="Başka coin (ör. LIT)" autocomplete="off" style="width:150px;font-size:16px;padding:5px 10px;border-radius:10px"><button class="btn sm" type="submit">Hesapla</button></form></div><div id="cytAsync"><p class="sub">Hesaplıyorum…</p></div>`;
  if (v === "muzik") return `<div id="cytMus">${musicHtml()}</div>`;
  if (v === "vega") return `<div id="cytVg">${vegaHtml()}</div>`;
  if (v === "oneri" || v === "plan" || v === "trend") return `<div id="cytAsync">${v === "plan" ? planHtml() : `<p class="sub">Hazırlıyorum…</p>`}</div>`;
  return v === "yetenek" ? capsHtml() : v === "hakkimda" ? aboutHtml() : v === "durum" ? `<div class="cytsec" id="cytGrow" style="padding-top:0"><span class="sub">Gelişim hesaplanıyor…</span></div><div id="cytSt">${status()}</div><p class="sub" style="margin:8px 0 0"><a href="#" data-cytset>Ayarlar → Cyra</a>'dan değiştirebilirsin.</p>` : ""; }
/* 🎵 müzik ve radyo bölmesi: düğmeler Cyra komutlarını çalıştırır (yanıt sohbete düşer, bölme yerinde kalır) */
const RPOP = [["Kafa Radyo", "kafa radyo aç"], ["Kral FM", "kral fm aç"], ["Kral Pop", "kral pop aç"], ["Power FM", "power fm aç"], ["Joy FM", "joy fm aç"], ["Virgin Radio", "virgin radio aç"], ["Radyo Eksen", "radyo eksen aç"], ["TRT FM", "trt fm aç"], ["Metro FM", "metro fm aç"], ["Lofi", "lofi radyo aç"]];
let vgHeOpen = false;
const vgHeSum = G => { const R = G.vHealth(), b = R.filter(r => r.s === "bad").length, w = R.filter(r => r.s === "warn").length; return b ? "❌ " + b + " sorun" : w ? "⚠️ " + w + " uyarı" : "✅ her şey yolunda"; };
setInterval(() => { const G = PA.cyraVega, e = document.getElementById("cytVgHeS"); if (!G?.vHealth || !e || document.hidden) return; try { e.textContent = vgHeSum(G); const bd = document.getElementById("cytVgHeB"); if (bd && bd.closest("details")?.open) bd.innerHTML = G.healthHtml(); } catch { } }, 10e3);
document.addEventListener("toggle", e => { if (e.target?.id === "cytVgHe") vgHeOpen = e.target.open; }, true);
const run = (l, c) => `<button class="btn sm" data-cytrun="${esc(c)}">${esc(l)}</button>`;
function musicHtml() { const k = K(), st = k?.st || {}, M = PA.cyraMusic || {}, cur = M.playing && M.cur ? M.cur : null;
  const fav = (st.rfav || []).slice(0, 12), pl = st.pl || [], sp = PA.cyraSpot, spOn = !!sp?.linked?.(), pr = st.orc?.radio?.on;
  const out = st.ytOut === "spotify" ? "Spotify" : st.ytOut === "yt" ? "YouTube uygulaması" : st.ytOut === "in" ? "uygulama içi oynatıcı" : "YouTube Music";
  return `<div class="cytsec"><h3>${cur ? "🎶 Şu an çalıyor" : "🎶 Çalan yok"}</h3>${cur ? `<p style="margin:0 0 6px"><b>${esc(cur.t || "")}</b> <span class="sub">${cur.k === "r" ? "radyo" : cur.k === "f" ? "telefondaki dosya" : "YouTube"}${M.paused ? " · duraklatıldı" : ""}</span></p>
      <div class="cytcoins">${run(M.paused ? "▶ Devam" : "⏸ Duraklat", M.paused ? "müziğe devam" : "müziği duraklat")}${cur.k !== "r" ? run("⏭ Sonraki", "sonraki şarkı") : run("🔀 Başka istasyon", "başka radyo")}${run("⏹ Durdur", "müziği durdur")}</div>` : `<p class="sub" style="margin:0">Bir radyo seç ya da sohbete “<i>şarkı adı aç</i>” yaz. Şarkılar ${esc(out)} ile açılır (Ayarlar → Cyra → Müzik).</p>`}</div>
    <div class="cytsec"><h3>📻 Radyolar</h3>${fav.length ? `<div class="sub">Favorilerin</div><div class="cytcoins">${fav.map(f => run("★ " + (f.t || "").slice(0, 26), (f.t || "") + " aç")).join("")}</div>` : ""}
      <div class="sub">Popüler</div><div class="cytcoins">${RPOP.map(([l, c]) => run(l, c)).join("")}</div>
      <div class="cytcoins">${run("📋 Radyolar ve favoriler", "radyolar")}${run("🎙 Kafa Radyo programları", "kafa radyo programları")}${run(pr ? "⏹ Piyasa radyosunu kapat" : "📈 Piyasa radyosu", pr ? "piyasa radyosunu kapat" : "piyasa radyosunu aç")}</div>
      <p class="sub" style="margin:4px 0 0">Radyolar Cybernetic'in içinde çalar; uygulamadan çıkınca ve ekran kapalıyken de sürer (Android).</p></div>
    <div class="cytsec"><h3>🎵 Oynatma listem <span class="sub">(${pl.length})</span></h3>${pl.length ? `<ol style="margin:2px 0 6px;padding-left:20px">${pl.slice(0, 8).map(x => `<li>${esc(x.t || "")}${x.k === "f" ? ' <span class="sub">dosya</span>' : ""}</li>`).join("")}</ol>${pl.length > 8 ? `<div class="sub">… ve ${pl.length - 8} şarkı daha</div>` : ""}<div class="cytcoins">${run("▶ Listemi çal", "listemi çal")}${run("🔀 Karışık çal", "karışık çal")}${run("Listemi göster", "listemi göster")}</div>` : `<p class="sub" style="margin:0">Liste boş. “<i>Candan Erçetin Gamsız Hayat listeye ekle</i>” de ya da telefondaki müzik dosyalarını ekle.</p>`}</div>
    <div class="cytsec"><h3>⬇ Müzik indir</h3><p class="sub" style="margin:0 0 6px">Serbest lisanslı müzik (Internet Archive) ara, indir: telefondaki müzik depona ve gizli GitHub depona (≤10 MB) gider.</p>
      <div class="cytcoins">${run("🔎 Ara ve indir", "müzik indir")}${run("Lofi", "lofi müzik indir")}${run("Piano", "piano müzik indir")}${run("Jazz", "jazz müzik indir")}${run("☁️ Depodaki müziklerim", "depodaki müziklerim")}${run("🎧 Mixlerimi çal", "mixlerimi çal")}</div></div>
    <div class="cytsec"><h3>🟢 Spotify</h3><p style="margin:0 0 6px">${spOn ? "Bağlı: şarkılar Spotify uygulamasında arkada çalar, Cybernetic önde kalır." : "Bağlı değil. Bağlarsan şarkı istediğinde Spotify uygulamasında çalar (Premium gerekir)."}</p>
      <div class="cytcoins">${spOn ? run("Mixlerim ve listelerim", "mixlerim") + run("Ne çalıyor?", "ne çalıyor") : `<button class="btn sm" data-cytset>Ayarlar → Müzik</button>`}</div></div>
    <div class="cytsec"><h3>🎧 Winning Circle</h3><div class="cytcoins">${run("Erken Uyarı son bölüm", "erken uyarı dinle")}${run("Tüm Erken Uyarılar", "tüm erken uyarıları dinle")}</div></div>`; }
/* Vega bölmesi: gözcünün görevleri, bulguları, durumu; buradan görev verilir ya da Vega ile konuşulur */
const VQ = [["☀ Sabah raporu", "vega raporu"], ["🔎 Piyasayı tara", "vega piyasayı tara %12"], ["🆕 Yeni listelemeler", "vega yeni listelemeleri izle"], ["🛰 Radar", "vega radar 7 puan"], ["🌙 Gece nöbeti", "vega gece nöbeti tut"], ["💼 Pozisyonlarım", "vega pozisyonlarımı izle"], ["📅 Takvim", "vega takvimi izle"], ["✨ Yetenekleri", "vega yeteneklerin"], ["💬 Nasılsın?", "vega nasılsın"]];
let VGV = (() => { try { return localStorage.getItem("pa-cyt-vg") || "konus"; } catch { return "konus"; } })();
function vegaHtml() { const G = PA.cyraVega; if (!G) { setTimeout(() => { const g = document.querySelector("#cytVg"); if (g && PA.cyraVega) g.innerHTML = vegaHtml(); }, 1200); return `<p class="sub">Vega uyanıyor… hu-hu</p>`; } const V = G.V, T = V.tasks || [], L = V.log || [], ago = t => t ? Math.max(1, Math.round((Date.now() - t) / 6e4)) + " dk önce" : "—";
  const J = V.jobs || [], jRun = J.filter(j => j.s === "run" || j.s === "wait").length, sy = V.sync === "ok" ? "☁ kapalıyken de izliyor" : V.sync === "yok" ? "⚠️ kapalıyken izlemiyor" : "☁ eşitleniyor";
  let hs = ""; try { hs = vgHeSum(G); } catch { }
  const SUBS = [["konus", "Konuş"], ["gorev", `Görevler <span class="n">${T.length}</span>`], ["is", `İşler${jRun ? ` <span class="n">${jRun}</span>` : ""}`], ["hak", "Hakkında"]];
  if (!SUBS.some(x => x[0] === VGV)) VGV = "konus";
  const head = `<div class="cytvgh"><img src="icons/brand/vega-s.jpg" alt="Vega" width="40" height="40"><div style="min-width:0;flex:1"><b>Vega</b> <span class="sub">Cyra'nın gözcüsü · ${G.vAge()} yaşında <span style="white-space:nowrap">· <span id="cytRkV" title="Gelişim unvanı ve seviye">${esc(PA.cyraGrow?.rank?.("v") || "")}</span></span></span>
      <div class="sub cytvgs">🔔 ${Math.max(V.n || 0, L.length)} yakalama · ${sy}${hs ? " · " + hs : ""}</div></div></div>
    <div class="cytsub cytvsub">${SUBS.map(([v, l]) => `<button type="button" class="${VGV === v ? "on" : ""}" data-cytvgv="${v}">${l}</button>`).join("")}</div>`;
  let body = "";
  if (VGV === "konus") body = `<form id="cytVgF" class="cytform" style="margin:0 0 6px"><input id="cytVgI" autocomplete="off" enterkeyhint="send" placeholder="Vega'ya görev ver ya da konuş…">${SRok ? `<button class="btn" type="button" data-cytvgmic title="Vega'ya sesle söyle; yanıtı kendi sesiyle okur" aria-label="Vega'ya sesle söyle">🎤</button>` : ""}<button class="btn pri" type="submit" aria-label="Gönder">➤</button></form>
    <div class="cytquick">${VQ.map(([l, c]) => run(l, c)).join("")}</div>
    <div id="cytVgC" data-notc>${vegaTalkHtml() || `<p class="sub" style="margin:8px 0 0">Örnek: “<i>btc 100 bin üstüne çıkınca haber ver</i>”, “<i>eth 4 saatlik rsi 30 altına inerse söyle</i>”, “<i>hype için araştır ve rapor hazırla</i>”.</p>`}</div>
    ${L.length ? `<div class="cytsec"><h3>🔔 Son yakaladığı</h3><div style="padding:3px 0"><span class="sub">${new Date(L[0].t).toLocaleString("tr-TR")}${L[0].srv ? " · uygulama kapalıyken" : ""}</span><br>${esc(L[0].m)}</div>${L.length > 1 ? `<button class="btn sm" data-cytvgv="gorev">Tümü (${L.length})</button>` : ""}</div>` : ""}`;
  else if (VGV === "gorev") body = `<div class="cytsec" style="padding-top:0"><h3>📋 İzlediği görevler</h3>${T.length ? T.map(t => `<div class="cytvtk"><span><span class="d">${esc(G.desc(t))}</span><span class="sub">veren: ${esc(t.by || "sen")}${t.f ? " · son yakalama " + ago(t.f) : ""}${t.exp ? " · " + Math.max(0, Math.round((t.exp - Date.now()) / 864e5)) + " gün kaldı" : ""}</span></span><button class="btn sm" data-cytvgdel="${esc(t.id)}" aria-label="Görevi sil">✕</button></div>`).join("") : `<p class="sub" style="margin:0">Görevi yok. “Konuş”tan ver ya da “vega varsayılan görevler” de.</p>`}<div class="cytcoins" style="margin-top:6px">${run("➕ Varsayılan görevler", "vega varsayılan görevler")}${run("📊 Görev karnesi", "vega görev karnesi")}${run("🦉 Kendi görevleri", "vega kendi görevlerin")}</div></div>
    <div class="cytsec"><h3>🔔 Son yakaladıkları</h3>${L.length ? L.slice(0, 10).map(l => `<div style="padding:4px 0;border-bottom:1px dashed var(--line)"><span class="sub">${new Date(l.t).toLocaleString("tr-TR")}${l.srv ? " · uygulama kapalıyken" : ""}</span><br>${esc(l.m)}</div>`).join("") : `<p class="sub" style="margin:0">Henüz bir şey yakalamadı.</p>`}</div>`;
  else if (VGV === "is") body = `<div class="cytsec" style="padding-top:0"><h3>🧠 Arka plan işleri</h3>${G.jobsHtml ? G.jobsHtml() : ""}<div class="cytcoins" style="margin-top:4px">${run("🔎 HYPE araştır, rapor hazırla", "vega hype için araştır ve kısa rapor hazırla")}${run("📊 Piyasayı özetle", "vega bugünkü piyasayı incele ve özetle")}</div></div>
    <div class="cytsec"><h3>🗄️ Hafıza deposu <span class="sub">(${(V.mem || []).length} not)</span></h3>${(V.mem || []).length ? V.mem.slice(-6).reverse().map(m => `<div class="sub" style="padding:2px 0">• ${new Date(m.t).toLocaleDateString("tr-TR")}: ${esc(m.x.slice(0, 140))}</div>`).join("") : `<p class="sub" style="margin:0">“vega not al: …” de; ben saklarım, Cyra gerektiğinde bakar.</p>`}<div class="cytcoins" style="margin-top:4px">${run("🗄️ Tüm notlar", "vega notlarım")}${run("🧹 Bakım durumu", "vega bakım durumu")}</div></div>`;
  else body = `<details class="cytsec" id="cytVgHe"${vgHeOpen ? " open" : ""} style="padding-top:0"><summary><b>🩺 Sağlık durumu</b> <span class="sub" id="cytVgHeS">${hs}</span></summary><div id="cytVgHeB" style="margin-top:6px">${G.healthHtml ? G.healthHtml() : ""}</div><div class="cytcoins" style="margin-top:4px">${run("🩺 Yeniden kontrol et", "vega sağlık durumun")}</div></details>
    ${vVoiceHtml(G)}
    <details class="cytsec cytabout"><summary><b>🌠 Hikâyesi ve karakteri</b> <span class="sub">Uludağ doğumlu baykuş</span></summary><img class="cytpimg cytvega" src="icons/brand/vega.jpg" alt="Vega" width="480" height="480" loading="lazy" decoding="async"><p style="margin:6px 0">${G.VSTORY.hikaye()}</p><p style="margin:6px 0">${G.VSTORY.karakter()}</p></details>
    <details class="cytsec"><summary><b>ℹ️ İş bölümü ve gizlilik</b></summary><p style="margin:6px 0"><b>Cyra</b> yönetir: konuşur, analiz eder, strateji kurar ve Vega'ya görev verir. <b>Vega</b> izler, tarar, verdiğin işleri (araştırma, rapor, karşılaştırma) kendi araçlarıyla yapar ve notlarını saklar; bulduğunu getirir, Cyra yorumlar. Konuşma kopmaz: “peki eth”, “aynısını sol için”, “onu sil”. Vega'nın 3 dakikada bir hazırladığı veri paketi Cyra'yı hızlandırır.</p>
      <ul style="margin:4px 0;padding-left:18px"><li>Notlar, işler ve konuşma yalnızca bu cihazda durur; sunucuya ve depoya gitmez.</li><li>Uygulama kapalıyken yalnızca piyasa izleme görevleri, cihazındaki özel anahtarla şifrelenip sunucuya gider (notların, pozisyonların ve araştırma konuların gitmez); sunucu saatte bir bakar.</li><li>Bildirim kanalı herkese açık olduğu için kişisel görevlerin (fiyat seviyesi, coin, anahtar kelime) ayrıntısı bildirime yazılmaz; ayrıntı uygulamada görünür.</li><li>Vega emir veremez. Arka plan işinde web'den okuduğu metni talimat saymaz; görev, ayar ve Cyra'nın hafızasını değiştiremez.</li></ul></details>`;
  return head + body; }
document.addEventListener("click", e => { const b = e.target.closest?.("#cytVg [data-cytvgv]"); if (!b) return; e.preventDefault(); VGV = b.dataset.cytvgv; try { localStorage.setItem("pa-cyt-vg", VGV); } catch { } const g = $("#cytVg"); if (g) { g.innerHTML = vegaHtml(); g.scrollIntoView?.({ block: "nearest" }); } });
/* Vega'nın sesi ayarları */
function vVoiceHtml(G) { const VV = G.VV || {}, el = (() => { try { return !!JSON.parse(localStorage.getItem("pa-eleven") || "{}").key; } catch { return false; } })(), b = (l, v, on) => `<button class="btn sm${on ? " pri" : ""}" data-cya="vgvoice:${v}">${l}</button>`;
  const dv = "speechSynthesis" in window ? speechSynthesis.getVoices().filter(v => /^tr/i.test(v.lang)) : [], best = G.vBest ? G.vBest() : null;
  return `<details class="cytsec" id="cytVgVo"><summary><b>🔊 Vega'nın sesi</b> <span class="sub">${el && VV.mode !== "cihaz" ? "ElevenLabs · " + esc(VV.name || "Liam") : "cihaz sesi" + (best ? " · " + esc(best.name) : "")}</span></summary>
    <div class="cytcoins" style="margin:6px 0">${b("Otomatik (ElevenLabs varsa)", "mode=oto", VV.mode !== "cihaz")}${b("Yalnızca cihaz sesi", "mode=cihaz", VV.mode === "cihaz")}</div>
    ${el ? `<form id="cytVgVoF" class="cytform" style="margin:4px 0"><input id="cytVgVoN" value="${esc(VV.name || "Liam")}" placeholder="ElevenLabs ses adı (ör. Liam, Charlie, Jessica)"><button class="btn" type="submit">Kaydet</button></form><p class="sub" style="margin:2px 0 6px">Cyra'dan farklı bir ses seç; hazır sesler (Liam, Charlie, Callum, Jessica, Lily…) her hesapta var. ElevenLabs anahtarı Cyra ile ortak (Ayarlar → Cyra → Ses).</p>`
      : `<p class="sub" style="margin:2px 0 6px">En doğal ses için ElevenLabs anahtarını Ayarlar → Cyra → Ses'e gir; Vega orada kendi sesini kullanır. Anahtar yoksa telefondaki en doğal Türkçe ses seçilir (Android: Ayarlar → Metin okuma → Google Konuşma Hizmetleri → Türkçe ses verilerini indir; iPhone: Yelda Geliştirilmiş).</p>`}
    ${dv.length > 1 ? `<label class="sub">Cihaz sesi <select id="cytVgVoD"><option value="">Otomatik (en doğal)</option>${dv.map(v => `<option${VV.dev === v.name ? " selected" : ""}>${esc(v.name)}</option>`).join("")}</select></label>` : ""}
    <div class="cytcoins" style="margin:6px 0">${b("Ton: derin (baykuş)", "pitch=0.62", !VV.pitch || VV.pitch === 0.62)}${b("Ton: tok", "pitch=0.8", VV.pitch === 0.8)}${b("Ton: doğal", "pitch=1", VV.pitch === 1)}${b("Ton: genç", "pitch=1.12", VV.pitch === 1.12)}${b("Yavaş", "rate=0.9", !VV.rate || VV.rate === 0.9)}${b("Normal", "rate=1", VV.rate === 1)}${b("Hızlı", "rate=1.1", VV.rate === 1.1)}</div>
    ${(() => { const cy = PA.cyraVoiceName?.() || ""; return !(el && VV.mode !== "cihaz") && best && cy && best.name === cy ? `<p class="sub" style="margin:0 0 6px">Telefonun tarayıcıya yalnızca tek bir Türkçe ses veriyor (Cyra da onu kullanıyor), o yüzden Vega gerçek bir erkek sesi değil; aynı sesi kalın ton ve yavaş hızla okuyorum. Telefonun sesini değiştirirsen Cyra'nınki de değişir. Gerçek, ayrı bir erkek sesi için ElevenLabs anahtarı gerekir (Vega orada “Liam” sesiyle konuşur).</p>` : `<p class="sub" style="margin:0 0 6px">Vega, Cyra'dan farklı bir ses ve daha derin bir tonla konuşur.</p>`; })()}
    ${G.V.voiceErr ? `<p class="sub" style="margin:0">Son hata: ${esc(G.V.voiceErr)} (cihaz sesine geçtim)</p>` : ""}${b("▶ Dene", "mode=" + (VV.mode || "oto"), false)}</details>`; }
/* Vega ile son konuşma (ana sohbetteki Vega mesajları; sekmeden çıkmadan yanıtı gör) */
function vegaTalkHtml() { const k = K(); if (!k) return ""; const M = k.st.msgs || [], out = [];
  for (let i = M.length - 1; i >= 0 && out.length < 4; i--) { const m = M[i]; const vg = m.r !== "u" && /vega-s\.jpg/.test(m.h || ""); const uv = m.r === "u" && /\bvega\b/i.test(m.t || "");
    if (vg) out.unshift(`<div class="cytvgm">${String(m.h).replace(/<img[^>]*vega-s\.jpg[^>]*>/, "")}</div>`); else if (uv) out.unshift(`<div class="cytvgu">${esc(String(m.t).slice(0, 200))}</div>`); }
  return out.length ? `<div class="cytsec" style="padding-top:4px"><h3>💬 Son konuşma</h3>${out.join("")}</div>` : ""; }
setInterval(() => { if (document.hidden || PA.curTab?.() !== "cyra") return; const c = $("#cytVgC"); if (!c) return; const h = vegaTalkHtml(); if (!h) return; if (c._h !== h) { c._h = h; c.innerHTML = h; } }, 1500);
function chatCard() { return `<div class="card cytchat"><div id="cytChat"></div>
    <div class="cytquick">${QUICK.map(([l, q]) => `<button class="btn sm" data-cytq="${esc(q)}">${l.startsWith("🦉 ") ? '<img src="icons/brand/vega-s.jpg" class="vgi" alt="Vega"> ' + esc(l.slice(3)) : esc(l)}</button>`).join("")}</div>
    <form id="cytForm" class="cytform"><input id="cytIn" autocomplete="off" enterkeyhint="send" placeholder="Cyra'ya yaz…"><button class="btn" type="button" data-cytimg title="Grafik fotoğrafı gönder: Cyra yorumlasın (yazdığın not da gider)" aria-label="Grafik fotoğrafı">📷</button>${SRok ? `<button class="btn" type="button" data-cytmic title="Sesli sor: dokun, söyle; yanıt sesli okunur" aria-label="Sesli sor">🎤</button><button class="btn" type="button" data-cythf title="Sesli sohbet (eller serbest): yanıtlayınca yeniden dinler; bitirmek için “tamam Cyra”" aria-label="Sesli sohbet">🎧</button>` : ""}<button class="btn pri" type="submit" aria-label="Gönder">➤</button></form>
    <div class="sub" id="cytVs">${SRok ? "📷 grafik fotoğrafı · 🎤 tek soru · 🎧 sesli sohbet (bitirmek için “tamam Cyra”). Mikrofon yalnızca dokununca açılır." : "Bu tarayıcı konuşma tanımayı desteklemiyor; yazarak konuşabilir, yanıtları 🔊 ile dinleyebilirsin."}</div></div>`; }
function draw() { const el = $("#cyraTab"); if (!el) return; const k = K();
  if (!k) { el.innerHTML = `<div class="card"><p class="sub">Cyra bu cihazda kurulu değil.</p></div>`; return; }
  const w = wide(); if (w && T.v === "sohbet") T.v = "oneri";
  /* v424: 10 sekmelik şerit yerine 5 ana düğme + gerekirse alt seçim (daha anlaşılır) */
  const vgI = `<img class="cytsegi" src="icons/brand/vega-s.jpg" alt="" width="22" height="22">`;
  const GR = [["sohbet", "💬", "Sohbet", ["sohbet"]], ["bugun", "☀️", "Bugün", ["oneri", "plan"]], ["piyasa", "📈", "Piyasa", ["trend", "strateji"]], ["vega", vgI, "Vega", ["vega"]], ["diger", "⋯", "Diğer", ["muzik", "yetenek", "hakkimda", "durum"]]].filter(g => !(w && g[0] === "sohbet"));
  const SUBL = { oneri: "💡 Öneriler", plan: "📋 Planlar", trend: "🔥 Trendler", strateji: "🧭 Strateji", muzik: "🎵 Müzik", yetenek: "✨ Yetenekler", hakkimda: "🙂 Hakkımda", durum: "📊 Durum" };
  const cg = GR.find(g => g[3].includes(T.v)) || GR[0];
  el.classList.toggle("cytchatmode", !w && T.v === "sohbet");
  const cl = PA.claudeReady?.(), st0 = k.st;
  const stat = [cl ? "✦ Claude bağlı" : "✦ Claude yok", st0.voice === "kapali" ? "🔇 ses kapalı" : "🔊 ses açık", st0.nobet !== false ? "🛡 nöbette" : ""].filter(Boolean).join(" · ");
  el.innerHTML = `<div class="cythead"><img src="${esc(PA.cyraImg?.small("tab") || k.av())}" data-cyslot="tab" data-cybig="${esc(PA.cyraImg?.big("tab") || "")}" alt="Cyra" width="40" height="40">
      <div class="cytht"><div class="cytnm"><b>Cyra</b><span class="sub cytrk" id="cytRkC" title="Gelişim unvanı ve seviye">${esc(PA.cyraGrow?.rank?.("c") || "")}</span></div><span class="sub" id="cytChips">${stat}</span></div>
      ${T.v === "sohbet" || w ? `<button class="btn sm cyticb" data-cytclr title="Sohbeti sil" aria-label="Sohbeti sil">🗑</button>` : ""}<button class="btn sm cyticb" data-cytset title="Cyra ayarları" aria-label="Cyra ayarları">⚙</button></div>
    <nav class="cytnav" style="grid-template-columns:repeat(${GR.length},1fr)">${GR.map(([g, ic, l, vs]) => `<button type="button" class="${cg[0] === g ? "on" : ""}" data-cytv="${vs.includes(T.v) ? T.v : vs[0]}"><span class="i">${ic}</span><span>${l}</span></button>`).join("")}</nav>
    ${cg[3].length > 1 ? `<div class="cytsub">${cg[3].map(v => `<button type="button" class="${T.v === v ? "on" : ""}" data-cytv="${v}">${SUBL[v]}</button>`).join("")}</div>` : ""}
    <div class="cytgrid${w ? " w" : ""}">${w || T.v === "sohbet" ? chatCard() : ""}${T.v !== "sohbet" ? `<div class="card cytpane" id="cytPane">${paneHtml(T.v)}</div>` : ""}</div>`;
  T.sig = ""; drawChat(true); micUi(); fit(); fillAsync(); }
async function fillAsync() { const v = T.v, box = $("#cytAsync"); if (!box) return; const tok = (T.tok = (T.tok || 0) + 1);
  let h = ""; try { h = v === "trend" ? (PA.cyraTrend ? await PA.cyraTrend.paneHtml(T.tm || "") : "<p class=\"sub\">Trend modülü yüklenmedi.</p>") : v === "strateji" ? await stratHtml() : v === "oneri" ? await sugHtml() : v === "plan" ? planHtml() : ""; } catch (e) { h = `<p class="sub">Hazırlanamadı: ${esc(e.message)}</p>`; }
  if (tok !== T.tok || T.v !== v) return; const b = $("#cytAsync"); if (b) b.innerHTML = h; if (v === "plan") planDist(); }
/* sohbet kutusu ekrana sığsın: giriş satırı ilk bakışta görünür (yalnızca çizimde ve boyut değişince ölçülür) */
function fit() { const c = $(".cytchat"); if (!c) return; const nav = $("#botNav"), nh = nav && nav.getClientRects().length && getComputedStyle(nav).display !== "none" ? nav.offsetHeight : 0;
  const r = c.getBoundingClientRect(), top = r.top + scrollY; let h = Math.max(340, Math.min(900, innerHeight - top - nh - 14));
  /* balon (yerinden oynatılmaz) giriş satırının üstüne denk gelirse kutu kısalmaz; yalnızca giriş satırı balonun solunda biter (mesaj alanı büyük kalır) */
  c.style.height = h + "px"; const fm = $("#cytForm"); if (fm) { fm.style.paddingRight = ""; const f = $("#cyra .cyfab");
    if (f && f.getClientRects().length && !$("#cyra")?.classList.contains("cyoff")) { const fr = f.getBoundingClientRect(), mr = fm.getBoundingClientRect();
      if (fr.left < mr.right && fr.right > mr.left && fr.top < mr.bottom + 4 && fr.bottom > mr.top - 4) fm.style.paddingRight = Math.ceil(mr.right - fr.left + 6) + "px"; } } const pn = $(".cytgrid.w .cytpane"); if (pn) { pn.style.maxHeight = h + "px"; pn.style.overflowY = "auto"; } }
setInterval(() => { document.body.classList.toggle("cytab-on", PA.curTab?.() === "cyra"); if (PA.curTab?.() === "cyra" && !document.hidden && !$("#cytCapQ:focus")) { const p = JSON.stringify(K()?.st?.pos || 0); if (p !== T.pos) { T.pos = p; fit(); } } }, 1000);
addEventListener("resize", () => { if (PA.curTab?.() !== "cyra") return; const w = wide(); if (w !== T.w) { T.w = w; draw(); } else fit(); });
document.addEventListener("submit", e => { if (e.target.id !== "cytScF") return; e.preventDefault(); const v = ($("#cytScI")?.value || "").trim().toUpperCase().replace(/[^A-Z0-9:]/g, ""); if (!v) return; T.sc = v; try { localStorage.setItem(SK, T.sc); } catch { } draw(); });
document.addEventListener("input", e => { if (e.target.id !== "cytCapQ") return; T.q = e.target.value; const box = $(".cytcaps"), tmp = document.createElement("div"); tmp.innerHTML = capsHtml(); const nb = tmp.querySelector(".cytcaps"); if (box && nb) box.replaceWith(nb); });
/* ---------- v373: Strateji (kısa / orta / uzun vade), Planlar, Öneriler ---------- */
/* Hyperliquid mumlarından: trend (EMA), RSI, ATR, destek/direnç; her vade için yön, giriş bölgesi, stop, 1R/2R/3R hedef (kullanıcı tercihi R:R 1:3).
   Yalnızca yerel hesap (Claude gerekmez); "Claude ile derinleştir" sohbete ayrıntılı soru gönderir. Yatırım tavsiyesi değildir. */
const SK = "pa-cyt-s"; T.sc = (() => { try { return localStorage.getItem(SK) || "BTC"; } catch { return "BTC"; } })();
const HZ = [["kisa", "Kısa vade", "1–3 gün", "1h", 300, 20, 50], ["orta", "Orta vade", "1–4 hafta", "4h", 300, 20, 50], ["uzun", "Uzun vade", "1–6 ay", "1d", 400, 50, 200]];
const CC = {};
async function candles(coin, iv, n) { const key = coin + iv, c = CC[key]; if (c && Date.now() - c.at < 5 * 6e4) return c.d;
  const ms = { "1h": 36e5, "4h": 144e5, "1d": 864e5 }[iv]; const now = Date.now();
  const r = await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin, interval: iv, startTime: Math.floor(now - n * ms), endTime: Math.floor(now) } }) });
  if (!r.ok) throw new Error("mum verisi alınamadı"); const d = (await r.json()).map(x => ({ t: x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c })); CC[key] = { at: Date.now(), d }; return d; }
const ema = (a, p) => { const k = 2 / (p + 1); let e = a[0]; return a.map(v => (e = v * k + e * (1 - k))); };
function rsi(c, p = 14) { let g = 0, l = 0; for (let i = 1; i <= p; i++) { const d = c[i] - c[i - 1]; d > 0 ? (g += d) : (l -= d); } g /= p; l /= p;
  for (let i = p + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (p - 1) + Math.max(d, 0)) / p; l = (l * (p - 1) + Math.max(-d, 0)) / p; } return l ? 100 - 100 / (1 + g / l) : 100; }
function atr(d, p = 14) { let a = 0; const tr = d.map((x, i) => i ? Math.max(x.h - x.l, Math.abs(x.h - d[i - 1].c), Math.abs(x.l - d[i - 1].c)) : x.h - x.l);
  a = tr.slice(0, p).reduce((s, v) => s + v, 0) / p; for (let i = p; i < tr.length; i++) a = (a * (p - 1) + tr[i]) / p; return a; }
const fx = v => { const a = Math.abs(v); return "$" + Number(v).toLocaleString("tr-TR", { maximumFractionDigits: a >= 1000 ? 0 : a >= 10 ? 2 : a >= 1 ? 3 : 5 }); };
const pc = v => (v >= 0 ? "+" : "−") + "%" + Math.abs(v).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
async function horizon(coin, h) { const [k, name, span, iv, n, f, s] = h; const d = await candles(coin, iv, n); if (d.length < s + 5) return { k, name, span, err: "yeterli geçmiş yok" };
  const c = d.map(x => x.c), px = c.at(-1), ef = ema(c, f), es = ema(c, s), R = rsi(c), A = atr(d), lb = k === "uzun" ? 120 : 40;
  const win = d.slice(-lb), lo = Math.min(...win.map(x => x.l)), hi = Math.max(...win.map(x => x.h)), pos = hi > lo ? (px - lo) / (hi - lo) : 0.5;
  let sc = 0; sc += px > ef.at(-1) ? 1 : -1; sc += ef.at(-1) > es.at(-1) ? 1 : -1; sc += es.at(-1) > es.at(-11) ? 1 : -1; sc += R > 55 ? 1 : R < 45 ? -1 : 0;
  const bias = sc >= 2 ? "up" : sc <= -2 ? "down" : "range"; const m = { kisa: 1.5, orta: 2, uzun: 2.5 }[k];
  let side, e1, e2, sl, why;
  if (k === "uzun" && bias === "down") { side = "long"; e1 = Math.max(lo - 0.3 * A, px - 1.5 * A); e2 = px; if (e2 - e1 < 0.3 * A) e1 = e2 - 0.5 * A; sl = Math.min(e1, lo) - 1.0 * A;
    why = `Uzun vadede trend aşağı (fiyat ${f} ve ${s} günlük ortalamanın altında). Spot yatırımcı için short yerine: bekle ya da çok küçük kademeli birikim; ana stop son dibin (${fx(lo)}) altında.`; }
  else if (bias === "up") { side = "long"; e1 = Math.max(ef.at(-1) - 0.3 * A, lo, px - 1.5 * A); e2 = px; if (e2 - e1 < 0.2 * A) e1 = e2 - 0.3 * A; sl = Math.min(e1 - m * A, Math.min(...d.slice(-12).map(x => x.l)) - 0.2 * A);
    why = `Fiyat ${f} ve ${s} ortalamanın üstünde, eğim yukarı. Geri çekilmede kademeli alım; yükselişin peşinden koşma.`; }
  else if (bias === "down") { side = "short"; e1 = px; e2 = Math.min(ef.at(-1) + 0.3 * A, hi, px + 1.5 * A); if (e2 - e1 < 0.2 * A) e2 = e1 + 0.3 * A; sl = Math.max(e2 + m * A, Math.max(...d.slice(-12).map(x => x.h)) + 0.2 * A);
    why = `Fiyat ortalamaların altında, eğim aşağı. Yeni long açma; tepkide azalt ya da (deneyimliysen) küçük short.`; }
  else { const nearLo = pos < 0.5; side = nearLo ? "long" : "short"; const band = (hi - lo) * 0.15;
    if (nearLo) { e1 = lo; e2 = lo + band; sl = lo - m * 0.6 * A; } else { e1 = hi - band; e2 = hi; sl = hi + m * 0.6 * A; }
    why = `Belirgin trend yok; ${fx(lo)}–${fx(hi)} aralığında. Alt bantta al, üst bantta sat; aralık kırılırsa planı bırak.`; }
  const en = (e1 + e2) / 2, risk = Math.abs(en - sl), dir = side === "long" ? 1 : -1, tps = [1, 2, 3].map(r => en + dir * r * risk), slp = risk / en * 100;
  return { k, name, span, iv, px, bias, side, e1, e2, en, sl, slp, tps, R, A, lo, hi, pos, ef: ef.at(-1), es: es.at(-1), f, s, why }; }
function longCtx() { const M = PA.M || {}; const o = []; const fg = +M.fng?.[0]?.value; if (isFinite(fg)) o.push(`korku endeksi ${fg} (${fg < 25 ? "aşırı korku: uzun vadede tarihsel olarak iyi birikim bölgesi" : fg > 75 ? "aşırı açgözlülük: yeni alımda temkin" : "nötr bölge"})`);
  const st = +M.intel?.stance?.score; if (isFinite(st)) o.push(`günlük analiz görüşü ${st > 0.2 ? "olumlu" : st < -0.2 ? "olumsuz" : "nötr"}`); return o.join(" · "); }
function hzHtml(r, coin) { if (r.err) return `<div class="cytsec"><h3>${r.name} <span class="sub">${r.span}</span></h3><p class="sub">${esc(r.err)}</p></div>`;
  const col = r.bias === "up" ? "#16a34a" : r.bias === "down" ? "#dc2626" : "#c58a00", bl = { up: "▲ yükseliş", down: "▼ düşüş", range: "◆ yatay" }[r.bias];
  const lt = r.k === "uzun" ? (r.bias === "up" ? `<b>Uzun vadeli yatırımcı için:</b> kademeli birikim (DCA). Fiyat ${r.s} günlük ortalamanın üstünde; %10–20 düşüşler ek alım fırsatı. Ana stop yerine ${fx(r.es)} (${r.s}G ort.) altında haftalık kapanışı izle.` : r.bias === "down" ? `<b>Uzun vadeli yatırımcı için:</b> acele etme; ${r.s} günlük ortalamanın (${fx(r.es)}) altında. Küçük kademeli alımlar ya da nakitte bekleyip ortalamanın geri alınmasını gör.` : `<b>Uzun vadeli yatırımcı için:</b> aralığın alt yarısında küçük kademeli alım, üst yarısında bekle.`) + (longCtx() ? `<div class="sub">Bağlam: ${esc(longCtx())}</div>` : "") : "";
  const lev = r.k === "kisa" ? "kaldıraç ≤ 3x" : r.k === "orta" ? "kaldıraç ≤ 2x" : "kaldıraçsız (spot)";
  return `<div class="cytsec cyths"><div class="flex"><h3 style="margin:0">${r.name} <span class="sub">${r.span} · ${r.iv} mum</span></h3><span class="pill" style="color:${col};border-color:${col}">${bl}</span></div>
    <p style="margin:4px 0">${esc(r.why)}</p>
    <div class="cytlv"><div><span class="sub">Yön</span><b style="color:${r.side === "long" ? "#16a34a" : "#dc2626"}">${r.k === "uzun" ? (r.bias === "down" ? "BEKLE · küçük birikim" : r.side === "long" ? "BİRİKİM" : "KÂR AL / BEKLE") : r.side.toUpperCase()}</b></div><div><span class="sub">Giriş bölgesi</span><b>${fx(r.e1)} – ${fx(r.e2)}</b></div>
      <div><span class="sub">Stop</span><b>${fx(r.sl)} <small>(−%${r.slp.toLocaleString("tr-TR", { maximumFractionDigits: 1 })})</small></b></div><div><span class="sub">Hedef 1R · 2R · 3R</span><b>${r.tps.map(fx).join(" · ")}</b></div></div>
    <div class="sub" style="margin-top:4px">Şimdi ${fx(r.px)} · RSI ${r.R.toFixed(0)} · ATR ${fx(r.A)} · ${r.f}/${r.s} ort. ${fx(r.ef)} / ${fx(r.es)} · ${lev}. Büyüklük: 1.000 $ hesapta %1 risk → ≈ ${fx(10 / (r.slp / 100))} pozisyon.</div>
    ${lt ? `<p style="margin:6px 0 0">${lt}</p>` : ""}
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button class="btn sm" data-cytplan="${esc(coin)}|${r.k}">📋 Planı kaydet (giriş ${fx(r.en)})</button><button class="btn sm" data-cytq="${esc(coin.toLowerCase())} ${r.k === "kisa" ? "1 saatlik" : r.k === "orta" ? "4 saatlik" : "günlük"} analiz">📈 Teknik analiz</button></div></div>`; }
async function stratHtml() { const coin = T.sc; let rs;
  try { rs = await Promise.all(HZ.map(h => horizon(coin, h).catch(e => ({ k: h[0], name: h[1], span: h[2], err: e.message })))); } catch (e) { return `<p class="sub">Hesaplanamadı: ${esc(e.message)}</p>`; }
  T.lastS = { coin, rs }; const ok = rs.filter(r => !r.err), agree = ok.length === 3 && ok.every(r => r.bias === ok[0].bias);
  const sum = !ok.length ? "" : agree ? `Üç vade de aynı yönde (${{ up: "yükseliş", down: "düşüş", range: "yatay" }[ok[0].bias]}): sinyal güçlü, ama girişte acele etme.` : `Vadeler ayrışıyor: ${ok.map(r => r.name.toLowerCase() + " " + { up: "yukarı", down: "aşağı", range: "yatay" }[r.bias]).join(", ")}. Hangi vadede işlem yaptığına karar ver; kısa vadeli işlemi uzun vadeli görüşle karıştırma.`;
  return `<div class="cytsec"><b>🧭 Cyra'nın ${esc(coin)} stratejisi</b><p style="margin:4px 0">${esc(sum)}</p></div>${rs.map(r => hzHtml(r, coin)).join("")}
    <div class="cytsec"><button class="btn sm pri" data-cytdeep>✦ Claude ile derinleştir</button> <span class="sub">Haber, fonlama, zincir verisi ve portföyünle birlikte yorumlar (Claude anahtarı gerekir).</span>
    <p class="sub" style="margin:6px 0 0">Kurallı hesap: ${HZ.map(h => h[3]).join(" / ")} mumları, EMA, RSI, ATR, son aralık. Hedefler 1R/2R/3R (R:R 1:3). Yatırım tavsiyesi değildir; stopu emirle birlikte koy.</p></div>`; }
function planHtml() { const k = K(), P = k?.st?.plans || [];
  return `<div class="cytsec"><h3>📋 Planların (${P.length})</h3>${P.length ? P.map(a => `<div class="flex" style="padding:5px 0;border-bottom:1px dashed var(--line)"><span><b>${esc(a.coin)}</b> ${fx(a.px)} ${a.op === ">" ? "üstüne çıkınca" : "altına inince"}<div class="sub">${esc(a.note || "")}</div></span><span class="flex" style="gap:6px"><span class="sub mono" data-cytpd="${esc(a.coin)}|${a.px}"></span><button class="btn sm" data-cytpdel="${esc(a.id)}" title="Sil">✕</button></span></div>`).join("") : `<p class="sub">Henüz plan yok. Strateji bölmesinde “Planı kaydet”e dokun ya da sohbette “btc 85 bine gelirse alacağım” de.</p>`}
    <p class="sub" style="margin:6px 0 0">Fiyat plana gelince o anki koşullarla hatırlatırım (uygulama açıkken; arka plan izni varsa arka planda da). Emir vermem.</p></div>
    <div class="cytsec"><h3>🗓 Bugünkü çalışma planım</h3><button class="btn sm" data-cytq="çalışma planın">Planımı göster</button> <button class="btn sm" data-cytq="rutinlerim">Rutinlerim</button> <button class="btn sm" data-cytq="neler yaptın">Neler yaptın?</button></div>`; }
async function planDist() { const els = [...document.querySelectorAll("[data-cytpd]")]; for (const e of els) { const [c, p] = e.dataset.cytpd.split("|"); try { const q = await K().price(c); if (q?.px) e.textContent = "şimdi " + fx(q.px) + " · " + pc((+p / q.px - 1) * 100); } catch { } } }
let radarD = null, radarAt = 0;
async function sugHtml() { const k = K(), s = k.st, o = [], add = (ic, t, btn) => o.push(`<div class="cytsug"><span>${ic}</span><div style="flex:1;min-width:0">${t}</div>${btn || ""}</div>`);
  const q = (l, c) => `<button class="btn sm" data-cytq="${esc(c)}">${esc(l)}</button>`, go = (l, t) => `<button class="btn sm" data-cygo="${esc(t)}">${esc(l)}</button>`;
  try { if (PA.cyraWS && !PA.cyraWS.focus().length) await PA.cyraWS.gather(); const wc = PA.cyraWS?.cardHtml?.(); if (wc) o.push(wc); } catch { }
  const h = new Date().getHours(), dow = new Date().getDay();
  if (s.mornDue || (h >= 5 && h < 12)) add("☀️", "<b>Günün brifingi</b>: piyasa, takvim, haberler ve pozisyonların tek özette.", q("Brifing", "brifing"));
  if (h >= 19) add("🌙", "<b>Akşam özeti</b>: bugün ne oldu, işlemlerin, yarının takvimi.", q("Akşam özeti", "akşam özeti"));
  if (dow === 0) add("📒", "<b>Haftalık karne</b>: haftanın işlemleri ve dersleri.", q("Haftalık karne", "haftalık karne"));
  const ps = PA.hlAcct?.st?.assetPositions || []; if (ps.length) add("🛡️", `<b>${ps.length} açık pozisyonun var.</b> Stop ve likidasyon uzaklığını kontrol edelim.`, q("Risk taraması", "risk taraması"));
  try { if (!radarD || Date.now() - radarAt > 10 * 6e4) { radarAt = Date.now(); radarD = await (await fetch("data/radar.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-cache" })).json(); } } catch { }
  const er = (radarD?.early?.list || []).filter(e => e.sc >= 6).slice(0, 2); er.forEach(e => add("🪂", `<b>Radar: ${esc(e.name)}</b> (${esc(e.cat)}, puan ${e.sc}) tokensiz ve büyüyor: ${esc((e.why || []).slice(1, 3).join(", "))}.`, go("Radara bak", "airdrop")));
  if (!(s.alerts || []).length) add("🔔", "<b>Fiyat alarmın yok.</b> Önemli bir seviyeye alarm kurarsan kaçırmazsın.", q("Örnek alarm", "btc %5 düşerse uyar"));
  if (!(s.plans || []).length) add("📋", "<b>Planın yok.</b> Strateji bölmesinden bir giriş planı kaydedebilirsin.", `<button class="btn sm" data-cytv="strateji">Strateji</button>`);
  if (!PA.claudeReady?.()) add("✦", "<b>Claude bağlı değil.</b> Serbest sorular ve derin araştırma için Ajanlar sekmesinde anahtar gir.", go("Ajanlar", "ajan"));
  if (!(s.pro?.rt || []).length) add("⏰", "<b>Rutin yok.</b> Hazır rutinlerle sabah ve akşam işlerini ben yaparım.", q("Hazır rutinler", "rutinleri otomatik doldur"));
  if (typeof Notification !== "undefined" && Notification.permission === "default") add("🔔", "<b>Bildirim izni verilmemiş.</b> Alarm ve planlar için gerekli.", `<button class="btn sm" data-cya="bgperm">İzin ver</button>`);
  if (!(s.hava?.loc || []).length) add("🌤", "<b>Hava durumu yeri ekli değil.</b> “hava durumu &lt;şehir&gt; ekle” de.", "");
  add("📰", "<b>Haberlerin piyasaya etkisi</b>: son haberleri olay türüne göre yorumlarım.", q("Yorumla", "haberleri yorumla"));
  add("🔮", "<b>Tahmin defterim</b>: 24 saatlik yön tahminlerim ve isabetim.", q("Tahminlerin", "tahminlerin"));
  add('<img src="icons/brand/vega-s.jpg" class="vgi" alt="Vega">', "<b>Vega ile ben konuşalım</b>: Vega bulduklarını anlatsın, ben yorumlayayım; sen de dinle ya da araya gir.", q("Konuşun", "Cyra ve Vega konuşsun"));
  add("🛠️", "<b>Kendimde gördüğüm eksikler</b> ve geliştirme önerilerim.", q("Göster", "sende ne eksik"));
  return `<div class="cytsec">${o.join("")}</div>`; }

function send(q, voice) { const k = K(); if (!k || !q) return; k.prime?.(q); k.add("u", q); const from = k.st.msgs.length, t0 = Date.now(); drawChat(true);
  const ph = setTimeout(() => { if (k.st.msgs.length === from) { k.st.msgs.push({ r: "a", h: `<span class="sub">bakıyorum…</span>`, ph: 1 }); drawChat(true); } }, 300);
  Promise.resolve(k.answer(q)).finally(() => { clearTimeout(ph); const i = k.st.msgs.findIndex(m => m.ph); if (i >= 0) k.st.msgs.splice(i, 1); Promise.resolve(k.after?.(from, t0)).catch(() => { }).finally(() => { if (voice) sayLast(from); }); drawChat(true); }); }
document.addEventListener("submit", e => { if (e.target.id !== "cytVgVoF") return; e.preventDefault(); const G = PA.cyraVega; if (!G) return; const n = ($("#cytVgVoN")?.value || "").trim().slice(0, 40); if (n) { G.VV.name = n; delete G.VV.fid; delete G.V.voiceErr; K()?.save(); } K()?.ACTS.vgvoice("mode=oto"); });
document.addEventListener("change", e => { if (e.target.id !== "cytVgVoD") return; const G = PA.cyraVega; if (!G) return; G.VV.dev = e.target.value || ""; K()?.save(); K()?.ACTS.vgvoice("mode=cihaz"); });
document.addEventListener("submit", e => { if (e.target.id !== "cytVgF") return; e.preventDefault(); const i = $("#cytVgI"), k = K(); let q = (i?.value || "").trim(); if (!q || !k) return; i.value = ""; if (!/^vega/i.test(q)) q = "vega " + q;
  k.add("u", q); Promise.resolve(k.answer(q)).finally(() => setTimeout(() => { const g = $("#cytVg"); if (g) g.innerHTML = vegaHtml(); }, 500)); PA.toast?.("Vega'ya iletildi"); });
document.addEventListener("submit", e => { if (e.target.id !== "cytForm") return; e.preventDefault(); const i = $("#cytIn"); const q = i.value.trim(); i.value = "";
  const k = K(); const voice = !!k?.vt && (k.HF?.on?.() || (Date.now() - T.vAt < 60e3 && !T.typed)); T.typed = false; send(q, voice); });
document.addEventListener("input", e => { if (e.target.id === "cytIn" && e.isTrusted) T.typed = true; });
document.addEventListener("paste", e => { if (e.target.id !== "cytIn") return; const its = [...(e.clipboardData?.items || [])].filter(i => /^image\//.test(i.type)); if (!its.length) return; e.preventDefault(); const note = e.target.value.trim(); e.target.value = ""; Promise.resolve(PA.cyraOracle?.chartImage?.(its.map(i => i.getAsFile()), note)).finally(() => drawChat(true)); });
document.addEventListener("toggle", e => { const d = e.target; if (d.dataset?.cyti != null) T.open[d.dataset.cyti] = d.open; }, true);
document.addEventListener("click", async e => { const box = $("#cyraTab"); if (!box || !box.contains(e.target)) return; const k = K();
  if (e.target.closest("[data-cytclr]")) { const k = K(); if (k && k.st.msgs.length && confirm("Cyra ile konuşma silinsin mi? (balondaki konuşma da aynı, o da silinir)")) { k.st.msgs = []; k.save(); try { PA.cyra.k.draw?.(); } catch { } T.sig = ""; drawChat(true); PA.toast?.("Sohbet silindi"); } return; }
  const rn = e.target.closest("[data-cytrun]"); if (rn && K()) { e.preventDefault(); const k = K(), c = rn.dataset.cytrun; k.add("u", c); Promise.resolve(k.answer(c)).finally(() => { setTimeout(() => { const m = $("#cytMus"); if (m) m.innerHTML = musicHtml(); const g = $("#cytVg"); if (g) g.innerHTML = vegaHtml(); }, 800); }); PA.toast?.("▶ " + c); return; }
  const vd = e.target.closest("[data-cytvgdel]"); if (vd && PA.cyraVega) { PA.cyraVega.del(vd.dataset.cytvgdel); const b = $("#cytVg"); if (b) b.innerHTML = vegaHtml(); return; }
  const tmb = e.target.closest("[data-cyttm]"); if (tmb) { T.tm = tmb.dataset.cyttm; draw(); return; }
  const scb = e.target.closest("[data-cytsc]"); if (scb) { T.sc = scb.dataset.cytsc; try { localStorage.setItem(SK, T.sc); } catch { } draw(); return; }
  const pl = e.target.closest("[data-cytplan]"); if (pl) { e.preventDefault(); const [coin, hk] = pl.dataset.cytplan.split("|"); const r = T.lastS?.coin === coin && T.lastS.rs.find(x => x.k === hk); if (!r || r.err) return;
    const px = r.en, note = `${r.name} ${r.side.toUpperCase()} planı: giriş ${fx(r.e1)}–${fx(r.e2)}, stop ${fx(r.sl)}, hedefler ${r.tps.map(fx).join(" / ")}`;
    pl.disabled = true; const res = await PA.cyraMind?.addPlan?.(coin, px, note).catch(e => ({ hata: e.message }));
    pl.textContent = res?.tamam ? "✓ Kaydedildi: fiyat " + fx(px) + (res.kosul ? " " + res.kosul : "") + " hatırlatırım" : "Kaydedilemedi: " + (res?.hata || "bilinmeyen hata"); return; }
  const pdl = e.target.closest("[data-cytpdel]"); if (pdl && k) { k.st.plans = (k.st.plans || []).filter(a => a.id !== pdl.dataset.cytpdel); k.save(); fillAsync(); return; }
  if (e.target.closest("[data-cytdeep]")) { const L = T.lastS; if (!L) return; const sm = L.rs.filter(r => !r.err).map(r => `${r.name}: ${{ up: "yükseliş", down: "düşüş", range: "yatay" }[r.bias]}, ${r.side} giriş ${fx(r.e1)}-${fx(r.e2)}, stop ${fx(r.sl)}, hedef ${r.tps.map(fx).join("/")}, RSI ${r.R.toFixed(0)}`).join("; ");
    if (!wide()) { T.v = "sohbet"; try { localStorage.setItem(VK, T.v); } catch { } draw(); }
    send(`${L.coin} için kısa, orta ve uzun vadeli strateji kur. Kurallı hesabım: ${sm}. Güncel haberleri, fonlamayı, piyasa havasını, zincir verisini ve portföyümdeki/pozisyonlarımdaki ${L.coin} durumunu da dikkate al. Her vade için yön, giriş, stop, hedef, pozisyon büyüklüğü ve planı bozacak koşulu yaz; sonunda hangi vadeyi önerdiğini söyle.`); return; }
  const sv = e.target.closest("[data-cytv]"); if (sv) { T.v = sv.dataset.cytv; try { localStorage.setItem(VK, T.v); } catch { } draw(); return; }
  const q = e.target.closest("[data-cytq]"); if (q) { e.preventDefault(); if (!wide() && T.v !== "sohbet") { T.v = "sohbet"; try { localStorage.setItem(VK, T.v); } catch { } draw(); } send(q.dataset.cytq); return; }
  if (e.target.closest("[data-cytset]")) { e.preventDefault(); k?.goTab?.("ayar", "#cyraSet"); setTimeout(() => { const d = $("#cyraSet"); if (d) d.open = true; }, 500); return; }
  /* sohbetteki düğmeler (🔊 Dinle, Kopyala, 👍/👎, eylem ve kısayollar): balondakiyle aynı işler */
  const a = e.target.closest("[data-cya]"); if (a && k) { e.preventDefault(); const [kk, v] = a.dataset.cya.split(/:(.*)/s);
    if (kk === "go") k.goTab(v); else if (kk === "asset") PA.openAsset?.({ k: "crypto", s: v, hl: v }); else if (kk === "search") PA.openSearch?.(v); else k.ACTS[kk]?.(v, a); setTimeout(() => drawChat(true), 300); return; }
  if (e.target.closest("[data-cytimg]")) { e.preventDefault(); let fi = $("#cytFile"); if (!fi) { fi = document.createElement("input"); fi.type = "file"; fi.accept = "image/*,audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac"; fi.multiple = true; fi.id = "cytFile"; fi.hidden = true; document.body.appendChild(fi);
      fi.addEventListener("change", () => { const f = [...(fi.files || [])]; fi.value = ""; if (!f.length) return; if (f.length > 10) PA.toast?.("En çok 10 görsel; ilk 10'unu gönderiyorum"); const i = $("#cytIn"), note = (i?.value || "").trim(); if (i) i.value = "";
        if (!wide() && T.v !== "sohbet") { T.v = "sohbet"; draw(); } Promise.resolve(PA.cyraOracle?.chartImage?.(f, note)).finally(() => drawChat(true)); setTimeout(() => drawChat(true), 300); }); }
    fi.click(); return; }
  if (e.target.closest("[data-cytvgmic]")) { e.preventDefault(); if (!k?.listenTo || !PA.cyraVega) return; PA.cyraVega.V.micAt = Date.now(); k.listenTo({ inp: $("#cytVgI"), form: $("#cytVgF") }); PA.toast?.("🎤 Vega dinliyor…"); return; }
  if (e.target.closest("[data-cytmic]")) { e.preventDefault(); if (!k?.listenTo) return; T.vAt = Date.now(); T.typed = false; k.listenTo(VT()); setTimeout(micUi, 50); return; }
  if (e.target.closest("[data-cythf]")) { e.preventDefault(); if (!k?.HF?.toggle) return; T.vAt = Date.now(); T.typed = false; k.HF.toggle(VT()); setTimeout(micUi, 50); return; }
  const c = e.target.closest("[data-cyq]"); if (c) { e.preventDefault(); send(c.dataset.cyq); return; }
  const g = e.target.closest("[data-cygo]"); if (g && k) { e.preventDefault(); k.goTab(g.dataset.cygo); } });
/* sohbet balondan da sürebilir: sekme açıkken değişiklikleri 400 ms'de bir yansıt (yalnızca değişince çizer) */
let stT = 0;
setInterval(() => { if (document.hidden || PA.curTab?.() !== "cyra") { const k = K(); if (k?.vt && k.HF?.on?.() && PA.curTab?.() !== "cyra") k.HF.toggle?.(k.vt); return; } drawChat(false); micUi();
  if (Date.now() - stT > 5000) { stT = Date.now(); const ch = $("#cytChips"); if (ch) { const h = chips(); if (ch._h !== h) { ch._h = h; ch.innerHTML = h; } } const gw = $("#cytGrow"); if (gw && PA.cyraGrow?.growHtml && Date.now() - (gw._t || 0) > 60e3) { gw._t = Date.now(); PA.cyraGrow.growHtml().then(h => { if (gw._h !== h) { gw._h = h; gw.innerHTML = h; } }).catch(() => { }); } for (const [id, w] of [["#cytRkC", "c"], ["#cytRkV", "v"]]) { const r = $(id); if (r) { const t = PA.cyraGrow?.rank?.(w) || ""; if (r.textContent !== t) r.textContent = t; } } const b = $("#cytSt"); if (b) { const h = status(); if (b._h !== h) { b._h = h; b.innerHTML = h; } } } }, 400);
PA.views.cyra = draw; if (PA.cyraVega) PA.cyraVega.paneHtml = vegaHtml; else setTimeout(() => { if (PA.cyraVega) PA.cyraVega.paneHtml = vegaHtml; }, 3000);
})();
