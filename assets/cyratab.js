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
function sayLast(from) { const k = K(); if (!k) return; const L = k.st.msgs; for (let i = L.length - 1; i >= from; i--) { const m = L[i];
  if (m.r === "a" && !/^<span class="sub">[^<]*…<\/span>$/.test(m.h || "")) { if (!PA.cyraSpeaking?.()) try { k.ACTS.say?.(String(i)); } catch { } return; } } }
function micUi() { const k = K(), m = $("[data-cytmic]"), h = $("[data-cythf]"), vs = $("#cytVs"); if (!m) return;
  const hf = !!k?.HF?.on?.() && !!k?.vt, on = !!k?.micOn?.() && !!k?.vt, sp = !!PA.cyraSpeaking?.();
  const mt = on && !hf ? "■" : "🎤", ht = hf ? "■" : "🎧"; if (m.textContent !== mt) m.textContent = mt; if (h.textContent !== ht) h.textContent = ht;
  m.classList.toggle("pri", on && !hf); h.classList.toggle("pri", hf);
  const t = hf ? (on ? "🎧 Sesli sohbet açık · dinliyorum, konuş…" : sp ? "🎧 Sesli sohbet açık · Cyra konuşuyor…" : "🎧 Sesli sohbet açık · düşünüyorum…") : on ? "🎤 Dinliyorum… konuş" : "";
  if (t) { if (vs.textContent !== t) { vs.dataset.def = vs.dataset.def || vs.innerHTML; vs.textContent = t; } } else if (vs.dataset.def && vs.textContent !== vs.dataset.def) { vs.innerHTML = vs.dataset.def; delete vs.dataset.def; } }
const yes = v => v ? `<span style="color:#16a34a">açık</span>` : `<span class="sub">kapalı</span>`;
const n = a => Array.isArray(a) ? a.length : (a && typeof a === "object" ? Object.keys(a).length : 0);
/* yetenekler: başlık, açıklama, örnek komutlar (dokununca sohbette çalışır) */
const CAPS = [
  ["📈", "Piyasa ve fiyat", "Kripto, ABD ve BIST hisseleri, emtia (Hyperliquid yan borsaları dahil) fiyatı, 24 sa değişim, grafik açma, karşılaştırma, piyasa havası, korku endeksi.",
    ["btc fiyatı", "thyao nasıl gidiyor", "altın fiyatı", "btc ile eth karşılaştır", "piyasa havası", "hype grafiğini aç"]],
  ["📰", "Haber ve yorum", "Son dakika ve konu haberlerini Türkçe okur, olay türüne göre beklenen etkiyi ve geçmişte gerçekleşen fiyat tepkisini söyler, anlatıları (trendleri) çıkarır.",
    ["son dakika haberlerini oku", "haberleri yorumla", "btc neden düştü", "anlatılar"]],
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
  ["Her şeyi Claude'suz anlayamam", "Yüzlerce komutu yerel anlarım; serbest ve karmaşık sorular için Claude API anahtarın (Ajanlar sekmesi) ve kredin gerekir. Kredi biterse sade bir dille söylerim."],
  ["Gerçek bir bilincim yok (en azından emin değilim)", "Hafızam, günlüğüm, görüşlerim ve ruh hâlim süreklilik katmanıdır. Bu konuda dürüst kalırım."],
  ["Yatırım tavsiyesi vermem", "Veriyi, riski ve olasılıkları anlatırım; tahminlerim yanılabilir ve isabetimi açıkça ölçerim."],
  ["Bazı kaynaklara erişemem", "X'i canlı okumak, YouTube'dan indirmek, reklam atlatmak, YouTube Music mixlerini okumak mümkün değil ya da kurallara aykırı."],
  ["Seni sürekli dinlemem", "Mikrofon yalnızca 🎤'ya dokununca ya da açıkça açtığın \"Hey Cyra\" ile çalışır; uygulama ekrandayken."],
];
function status() { const k = K(), s = k?.st || {}; const cl = PA.claudeReady?.();
  const v = { cihaz: "cihaz sesi", arka: "Google sesi", eleven: "ElevenLabs", kapali: "kapalı" }[s.voice] || "cihaz sesi";
  const rows = [["Claude bağlantısı", cl ? `<span style="color:#16a34a">bağlı</span>${s.agent === false ? " (ajan kapalı)" : ""}` : `<span class="sub">yok (Ajanlar sekmesinde anahtar)</span>`],
    ["Ses", esc(v)], ["Her yanıtı sesli okuma", yes(s.sayAll !== false && s.voice !== "kapali")], ["Hey Cyra", yes(!!s.wake)], ["Nöbet", yes(s.nobet !== false)], ["Arka planda çalışma", yes(s.bg !== false)],
    ["Hafıza kaydı", n(s.mem)], ["Ders", n(s.lessons)], ["Fiyat alarmı", n(s.alerts)], ["Haber alarmı", n(s.nalerts)], ["Plan", n(s.plans)], ["Rutin", n(s.pro?.rt)],
    ["Sohbetteki mesaj", n(s.msgs)]];
  return rows.map(([a, b]) => `<div class="flex" style="padding:3px 0;border-bottom:1px dashed var(--line)"><span>${a}</span><b class="mono" style="font-weight:600">${b}</b></div>`).join(""); }
function chatHtml() { const k = K(); if (!k) return ""; const M = k.st.msgs.slice(-30), off = k.st.msgs.length - M.length;
  return M.length ? M.map((m, j) => k.bubble(m, off + j)).join("") : k.bubble({ r: "a", h: k.hello() }, -1); }
function drawChat(force) { const box = $("#cytChat"); const k = K(); if (!box || !k) return;
  const l = k.st.msgs.at(-1); const sig = k.st.msgs.length + "|" + (l?.h || l?.t || "").length + "|" + (l?.fb || "");
  if (!force && sig === T.sig) return; T.sig = sig; const bottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  box.innerHTML = chatHtml(); if (bottom || force) box.scrollTop = box.scrollHeight; }
/* v372 düzen: sohbet öncelikli. Üstte küçük başlık + durum çipleri, altında bölmeler: Sohbet (varsayılan) · Yetenekler (aranabilir) · Hakkımda · Durum.
   Geniş ekranda solda sohbet, sağda diğer bölme. Seçili bölme yalnızca cihazda (pa-cyt-v). */
const QUICK = [["☀ Brifing", "brifing"], ["🌡 Piyasa havası", "piyasa havası"], ["💼 Pozisyonlarım", "pozisyonlarım"], ["₿ BTC", "btc fiyatı"], ["📰 Haberleri yorumla", "haberleri yorumla"],
  ["🛡 Risk taraması", "risk taraması"], ["🔮 Tahminlerin", "tahminlerin"], ["🔔 Alarmlarım", "alarmlarım"], ["🪂 Airdrop adayları", "airdrop adayı projeler"], ["🌙 Akşam özeti", "akşam özeti"]];
const VK = "pa-cyt-v"; T.v = (() => { try { return localStorage.getItem(VK) || "sohbet"; } catch { return "sohbet"; } })(); T.q = "";
const wide = () => matchMedia("(min-width:900px)").matches;
function chips() { const k = K(), s = k.st, cl = PA.claudeReady?.();
  const c = (on, t, tip) => `<span class="cytchip${on ? " on" : ""}" title="${esc(tip)}">${t}</span>`;
  return c(cl, cl ? "✦ Claude bağlı" : "✦ Claude yok", cl ? "Serbest sorular Claude'a gider" : "Ajanlar sekmesinde anahtar gir") + c(s.voice !== "kapali", s.voice === "kapali" ? "🔇 ses kapalı" : "🔊 ses açık", "Ayarlar → Cyra → Ses")
    + c(s.nobet !== false, "🛡 nöbet", "Ani hareket ve önemli haber izleme") + c(!!s.wake, "👂 Hey Cyra", "Uyandırma sözü"); }
function capsHtml() { const q = k2n(T.q);
  const L = CAPS.map(([ic, t, d, ex], i) => [ic, t, d, ex, i]).filter(([, t, d, ex]) => !q || k2n(t + " " + d + " " + ex.join(" ")).includes(q));
  return `<input id="cytCapQ" type="search" placeholder="Yetenek ara (ör. alarm, haber, ses)…" value="${esc(T.q)}" style="width:100%;font-size:16px;border-radius:12px;padding:8px 12px;margin-bottom:8px">
    <div class="cytcaps">${L.length ? L.map(([ic, t, d, ex, i]) => `<div class="cytcap"><b>${ic} ${esc(t)}</b><div class="sub" style="margin:3px 0 6px">${esc(d)}</div>
      <div class="cytex">${ex.map(x => `<button class="btn sm" data-cytq="${esc(x)}">${esc(x)}</button>`).join("")}</div></div>`).join("") : `<p class="sub">Eşleşen yetenek yok. Sohbete doğrudan yazabilirsin.</p>`}</div>
    <p class="sub" style="margin:8px 0 0">Örneğe dokununca sohbette hemen çalışır. Tam liste için sohbette “neler yapabilirsin” de.</p>`; }
const k2n = t => String(t || "").toLocaleLowerCase("tr").replace(/[ıi̇]/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function aboutHtml() { const k = K();
  return `<div class="cytsec"><h3>Karakterim</h3><p style="margin:0 0 6px">Sıcakkanlı, esprili ve analitik bir arkadaş gibi konuşurum: verilere dayanırım ama kendi görüşümü de söylerim. Moralin bozuksa önce seni dinlerim. Dengeyi severim (terazi burcuyum, risk ile ödül arasında da).</p>
    <ul style="margin:4px 0"><li>Adınla hitap ederim, ara sıra “canım”, “dostum” derim (istemezsen “bana canım deme”).</li><li>Sevdiğim renk turkuaz, sayım 1,618; sevmediğim şey likidasyon kırmızısı ve stopsuz pozisyon.</li><li>Hayalim: bir sabah brifinge “bugün her şey yeşil” diye başlamak.</li></ul>
    <button class="btn sm" data-cytq="hikayeni anlat">Hikâyemi anlat</button></div>
   <div class="cytsec"><h3>Neleri yapamam?</h3>${CANT.map(([a, b]) => `<details><summary><b>${esc(a)}</b></summary><div class="sub" style="margin:2px 0 6px">${esc(b)}</div></details>`).join("")}</div>
   <div class="cytsec"><h3>Bilgilerin nerede duruyor?</h3><ul style="margin:4px 0"><li>Konuşmalar, hafıza, alarmlar, rutinler yalnızca <b>bu cihazda</b>; depoya, siteye ya da başkasına gitmez.</li>
    <li>Ben ve bu sekme yalnızca senin cihazında görünürüz; uygulamayı yeni kuran biri görmez.</li><li>Claude'a soru yalnızca <b>senin anahtarınla</b> Anthropic'e gider.</li>
    <li>Sesli okumada “Gizli kalsın” açıkken adın ve pozisyon cümlelerin dış ses servislerine gitmez.</li><li>Şifreli tam yedek (Ayarlar → Veri) beni de taşır; API anahtarları yedeğe girmez.</li></ul></div>`; }
function paneHtml(v) { return v === "yetenek" ? capsHtml() : v === "hakkimda" ? aboutHtml() : v === "durum" ? `<div id="cytSt">${status()}</div><p class="sub" style="margin:8px 0 0"><a href="#" data-cytset>Ayarlar → Cyra</a>'dan değiştirebilirsin.</p>` : ""; }
function chatCard() { return `<div class="card cytchat"><div id="cytChat"></div>
    <div class="cytquick">${QUICK.map(([l, q]) => `<button class="btn sm" data-cytq="${esc(q)}">${esc(l)}</button>`).join("")}</div>
    <form id="cytForm" class="cytform"><input id="cytIn" autocomplete="off" enterkeyhint="send" placeholder="Cyra'ya yaz ya da 🎤 ile konuş…">${SRok ? `<button class="btn" type="button" data-cytmic title="Sesli sor: dokun, söyle; yanıt sesli okunur" aria-label="Sesli sor">🎤</button><button class="btn" type="button" data-cythf title="Sesli sohbet (eller serbest): yanıtlayınca yeniden dinler; bitirmek için “tamam Cyra”" aria-label="Sesli sohbet">🎧</button>` : ""}<button class="btn pri" type="submit" aria-label="Gönder">➤</button></form>
    <div class="sub" id="cytVs">${SRok ? "🎤 tek soru · 🎧 sesli sohbet (bitirmek için “tamam Cyra”). Mikrofon yalnızca dokununca açılır." : "Bu tarayıcı konuşma tanımayı desteklemiyor; yazarak konuşabilir, yanıtları 🔊 ile dinleyebilirsin."}</div></div>`; }
function draw() { const el = $("#cyraTab"); if (!el) return; const k = K();
  if (!k) { el.innerHTML = `<div class="card"><p class="sub">Cyra bu cihazda kurulu değil.</p></div>`; return; }
  const w = wide(); if (w && T.v === "sohbet") T.v = "yetenek";
  const segs = [...(w ? [] : [["sohbet", "💬 Sohbet"]]), ["yetenek", "✨ Yetenekler"], ["hakkimda", "🙂 Hakkımda"], ["durum", "📊 Durum"]];
  el.innerHTML = `<div class="cythead"><img src="${esc(k.av())}" alt="Cyra" width="48" height="48">
      <div style="min-width:0;flex:1"><div class="flex" style="justify-content:flex-start;gap:6px"><b style="font-size:17px">Cyra</b><span class="sub">${k.ageY()} yaşında · terazi</span></div>
        <div class="cytchips" id="cytChips">${chips()}</div></div>
      <button class="btn sm" data-cytset title="Cyra ayarları" aria-label="Cyra ayarları">⚙</button></div>
    <div class="seg cytseg">${segs.map(([v, l]) => `<button class="btn sm${T.v === v ? " pri" : ""}" data-cytv="${v}">${l}</button>`).join("")}</div>
    <div class="cytgrid${w ? " w" : ""}">${w || T.v === "sohbet" ? chatCard() : ""}${T.v !== "sohbet" ? `<div class="card cytpane" id="cytPane">${paneHtml(T.v)}</div>` : ""}</div>`;
  T.sig = ""; drawChat(true); micUi(); fit(); }
/* sohbet kutusu ekrana sığsın: giriş satırı ilk bakışta görünür (yalnızca çizimde ve boyut değişince ölçülür) */
function fit() { const c = $(".cytchat"); if (!c) return; const nav = $("#botNav"), nh = nav && nav.getClientRects().length && getComputedStyle(nav).display !== "none" ? nav.offsetHeight : 0;
  const r = c.getBoundingClientRect(), top = r.top + scrollY; let h = Math.max(340, Math.min(900, innerHeight - top - nh - 14));
  /* balon (yerinden oynatılmaz) sohbetin sağ altındaysa giriş satırı balonun üstünde biter */
  const f = $("#cyra .cyfab"); if (f && f.getClientRects().length && !$("#cyra")?.classList.contains("cyoff")) { const fr = f.getBoundingClientRect(), bot = top + h;
    if (fr.left < r.right && fr.right > r.left && fr.top + scrollY < bot && fr.bottom + scrollY > bot - 60) h = Math.max(300, fr.top + scrollY - top - 8); }
  c.style.height = h + "px"; const pn = $(".cytgrid.w .cytpane"); if (pn) { pn.style.maxHeight = h + "px"; pn.style.overflowY = "auto"; } }
setInterval(() => { if (PA.curTab?.() === "cyra" && !document.hidden && !$("#cytCapQ:focus")) { const p = JSON.stringify(K()?.st?.pos || 0); if (p !== T.pos) { T.pos = p; fit(); } } }, 1000);
addEventListener("resize", () => { if (PA.curTab?.() !== "cyra") return; const w = wide(); if (w !== T.w) { T.w = w; draw(); } else fit(); });
document.addEventListener("input", e => { if (e.target.id !== "cytCapQ") return; T.q = e.target.value; const box = $(".cytcaps"), tmp = document.createElement("div"); tmp.innerHTML = capsHtml(); const nb = tmp.querySelector(".cytcaps"); if (box && nb) box.replaceWith(nb); });
function send(q, voice) { const k = K(); if (!k || !q) return; k.prime?.(q); k.add("u", q); const from = k.st.msgs.length, t0 = Date.now(); drawChat(true);
  const ph = setTimeout(() => { if (k.st.msgs.length === from) { k.st.msgs.push({ r: "a", h: `<span class="sub">bakıyorum…</span>`, ph: 1 }); drawChat(true); } }, 300);
  Promise.resolve(k.answer(q)).finally(() => { clearTimeout(ph); const i = k.st.msgs.findIndex(m => m.ph); if (i >= 0) k.st.msgs.splice(i, 1); Promise.resolve(k.after?.(from, t0)).catch(() => { }).finally(() => { if (voice) sayLast(from); }); drawChat(true); }); }
document.addEventListener("submit", e => { if (e.target.id !== "cytForm") return; e.preventDefault(); const i = $("#cytIn"); const q = i.value.trim(); i.value = "";
  const k = K(); const voice = !!k?.vt && (k.HF?.on?.() || (Date.now() - T.vAt < 60e3 && !T.typed)); T.typed = false; send(q, voice); });
document.addEventListener("input", e => { if (e.target.id === "cytIn" && e.isTrusted) T.typed = true; });
document.addEventListener("toggle", e => { const d = e.target; if (d.dataset?.cyti != null) T.open[d.dataset.cyti] = d.open; }, true);
document.addEventListener("click", e => { const box = $("#cyraTab"); if (!box || !box.contains(e.target)) return; const k = K();
  const sv = e.target.closest("[data-cytv]"); if (sv) { T.v = sv.dataset.cytv; try { localStorage.setItem(VK, T.v); } catch { } draw(); return; }
  const q = e.target.closest("[data-cytq]"); if (q) { e.preventDefault(); if (!wide() && T.v !== "sohbet") { T.v = "sohbet"; try { localStorage.setItem(VK, T.v); } catch { } draw(); } send(q.dataset.cytq); return; }
  if (e.target.closest("[data-cytset]")) { e.preventDefault(); k?.goTab?.("ayar", "#cyraSet"); setTimeout(() => { const d = $("#cyraSet"); if (d) d.open = true; }, 500); return; }
  /* sohbetteki düğmeler (🔊 Dinle, Kopyala, 👍/👎, eylem ve kısayollar): balondakiyle aynı işler */
  const a = e.target.closest("[data-cya]"); if (a && k) { e.preventDefault(); const [kk, v] = a.dataset.cya.split(/:(.*)/s);
    if (kk === "go") k.goTab(v); else if (kk === "asset") PA.openAsset?.({ k: "crypto", s: v, hl: v }); else if (kk === "search") PA.openSearch?.(v); else k.ACTS[kk]?.(v, a); setTimeout(() => drawChat(true), 300); return; }
  if (e.target.closest("[data-cytmic]")) { e.preventDefault(); if (!k?.listenTo) return; T.vAt = Date.now(); T.typed = false; k.listenTo(VT()); setTimeout(micUi, 50); return; }
  if (e.target.closest("[data-cythf]")) { e.preventDefault(); if (!k?.HF?.toggle) return; T.vAt = Date.now(); T.typed = false; k.HF.toggle(VT()); setTimeout(micUi, 50); return; }
  const c = e.target.closest("[data-cyq]"); if (c) { e.preventDefault(); send(c.dataset.cyq); return; }
  const g = e.target.closest("[data-cygo]"); if (g && k) { e.preventDefault(); k.goTab(g.dataset.cygo); } });
/* sohbet balondan da sürebilir: sekme açıkken değişiklikleri 400 ms'de bir yansıt (yalnızca değişince çizer) */
let stT = 0;
setInterval(() => { if (document.hidden || PA.curTab?.() !== "cyra") { const k = K(); if (k?.vt && k.HF?.on?.() && PA.curTab?.() !== "cyra") k.HF.toggle?.(k.vt); return; } drawChat(false); micUi();
  if (Date.now() - stT > 5000) { stT = Date.now(); const ch = $("#cytChips"); if (ch) { const h = chips(); if (ch._h !== h) { ch._h = h; ch.innerHTML = h; } } const b = $("#cytSt"); if (b) { const h = status(); if (b._h !== h) { b._h = h; b.innerHTML = h; } } } }, 400);
PA.views.cyra = draw;
})();
