/* Cyra · Pro katmanı (v351, yalnızca sahibin cihazında; PA.cyraPro). Hepsi Claude gerekmeden çalışır, veriler yalnızca bu cihazda (pa-cyra).
   1) Sağlık kontrolü: ses, mikrofon, bildirim, Claude, Spotify, radyo, Hyperliquid, veri, depolama, arka plan → tek ekranda ✅/⚠️/❌ + çözüm
   2) Ana ekran kısayolları (?cyra=sor|brifing|radyo) ve Paylaş menüsü (?cyt/cyx/cyu: paylaşılan bağlantıyı/metni özetler)
   3) Sessiz saatler (cihaz saatiyle; acil olanlar hariç bildirimler bekletilir, sabah özetlenir) + bildirim öğrenmesi (açılmayan türler sessize alınır)
   4) Rutinler: "açılışta X ve Y", "her gün 09:00'da brifing" (yalnızca uygulama açıkken; rutin sırasında Cyra kendiliğinden konuşmaz)
   5) İşlemi grafikte yeniden göster (dolumlar, ortalama giriş/çıkış, en iyi/en kötü an), kâğıt üstünde (sanal) işlem karnesi, duygu notu
   6) Sohbette canlı kartlar: fiyat ve pozisyon kartları panel açıkken 2 sn'de bir güncellenir.
   Kural: kullanıcı istemeden ses/mikrofon başlatmaz (telefondaki müziği keser). Emir vermez. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { esc } = PA, st = K.st, norm = K.norm;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const act = (l, v) => `<button type="button" class="btn sm cyact" data-cya="${esc(v)}">${esc(l)}</button>`;
const num = (v, d = 2) => PA.num ? PA.num(v, d) : (+v).toFixed(d);
const usd = v => (v < 0 ? "−" : "") + "$" + num(Math.abs(v), Math.abs(v) >= 100 ? 0 : 2);
const pct = v => (v >= 0 ? "+" : "−") + "%" + num(Math.abs(v), 2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const withT = (p, ms) => Promise.race([p, sleep(ms).then(() => { throw new Error("zaman aşımı"); })]);
const P = st.pro = Object.assign({ quiet: { on: false, from: 23, to: 8 }, ntf: {}, q: [], learn: true, rt: [], rtRun: {}, ask: true, notes: [], live: true, pend: null, posKnown: null }, st.pro || {});
P.quiet = Object.assign({ on: false, from: 23, to: 8 }, P.quiet || {});
const save = () => K.save();
const hm = d => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");

/* ================= 1) Sağlık kontrolü ================= */
const ok = (t, d) => ({ s: "ok", t, d }), warn = (t, d, fix) => ({ s: "warn", t, d, fix }), bad = (t, d, fix) => ({ s: "bad", t, d, fix });
const lsSize = k => { try { return (localStorage.getItem(k) || "").length; } catch { return 0; } };
async function health() {
  const R = [];
  R.push(ok("Sürüm", "v" + (document.querySelector('meta[name="app-version"]')?.content || "?") + (PA.isOwner?.() ? " · sahip modu" : "")));
  /* bildirim */
  const np = "Notification" in window ? Notification.permission : "yok";
  R.push(np === "granted" ? ok("Bildirim izni", "verildi") : np === "denied" ? bad("Bildirim izni", "reddedilmiş", "Telefon ayarları → Uygulamalar → Cybernetic (ya da Chrome) → Bildirimler → aç") : np === "yok" ? bad("Bildirim", "bu tarayıcı desteklemiyor") : warn("Bildirim izni", "henüz sorulmadı", act("🔔 İzin ver", "pro:perm")));
  try { const reg = await navigator.serviceWorker?.getRegistration(); R.push(reg ? ok("Arka plan bileşeni (service worker)", "kurulu") : warn("Arka plan bileşeni", "kurulu değil; sayfayı yenile")); } catch { }
  if (P.quiet.on) R.push(ok("Sessiz saatler", `${P.quiet.from}:00–${P.quiet.to}:00 (cihaz saati)`));
  const mut = Object.entries(P.ntf).filter(([, v]) => v.mute).map(([k]) => lbl(k)); if (mut.length) R.push(warn("Sessize alınan bildirimler", mut.join(", "), act("Bildirim ayarları", "pro:ntf")));
  /* ses */
  const ss = window.speechSynthesis; let vs = [];
  if (ss) { vs = ss.getVoices(); if (!vs.length) { await sleep(600); vs = ss.getVoices(); } }
  const tr = vs.filter(v => /^tr/i.test(v.lang));
  const voice = st.voice || "cihaz", elKey = (() => { try { return !!JSON.parse(localStorage.getItem("pa-eleven") || "{}").key; } catch { return false; } })();
  if (!ss) R.push(bad("Cihaz sesi", "bu tarayıcıda konuşma yok", "Chrome kullan; ya da ses olarak Google/ElevenLabs seç"));
  else R.push(tr.length ? ok("Cihaz sesi", `${tr.length} Türkçe ses (${esc(tr[0].name)})`) : warn("Cihaz sesi", `${vs.length} ses var ama Türkçe yok`, "Android: Ayarlar → Erişilebilirlik → Metin okuma → Google → Türkçe ses verisini indir"));
  R.push(voice === "kapali" ? warn("Cyra'nın sesi", "kapalı (Ayarlar → Cyra → Ses)") : voice === "eleven" && !elKey ? warn("Cyra'nın sesi", "ElevenLabs seçili ama anahtar yok; cihaz sesi kullanılır") : ok("Cyra'nın sesi", { cihaz: "cihaz sesi", arka: "Google sesi (arka planda da)", eleven: "ElevenLabs" }[voice] || voice));
  /* mikrofon */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let mic = "bilinmiyor"; try { mic = (await navigator.permissions.query({ name: "microphone" })).state; } catch { }
  R.push(!SR ? bad("Sesli komut (🎤)", "bu tarayıcı konuşma tanımayı desteklemiyor", "Android'de Chrome kullan") : mic === "denied" ? bad("Mikrofon izni", "reddedilmiş", "Site ayarları → Mikrofon → izin ver") : mic === "granted" ? ok("Mikrofon izni", "verildi") : warn("Mikrofon izni", "henüz sorulmadı; 🎤'ya ilk dokunuşta sorulur"));
  R.push(st.wake ? warn("Hey Cyra", "açık: uygulama açıkken mikrofon sürekli dinler ve telefondaki müziği durdurabilir") : ok("Hey Cyra", "kapalı (müziği kesmez)"));
  /* Claude */
  const key = (() => { try { return localStorage.getItem("portfoy-asistani-apikey") || ""; } catch { return ""; } })();
  const off = K.clOff?.();
  R.push(!key ? warn("Claude", "anahtar yok: serbest sorular yerel yeteneklerle yanıtlanır", act("Ajanlar sekmesi", "go:ajan")) : off ? warn("Claude", K.overB?.() ? "aylık harcama sınırı doldu" : "geçici olarak kullanılamıyor (kredi/anahtar/ağ); birazdan yeniden denenir") : ok("Claude", "anahtar kayıtlı" + (st.spend?.usd ? ` · bu ay ≈${num(st.spend.usd, 2)} $` : "")));
  /* Spotify */
  const sp = PA.cyraSpot;
  if (sp?.linked?.()) { try { const me = await withT(sp.api("/me"), 8000); R.push(me?.product === "premium" ? ok("Spotify", "bağlı · Premium") : !me?.product ? ok("Spotify", "bağlı (hesap türü okunamadı; Premium bilgisi için bir kez yeniden bağlan)", act("Yeniden bağlan", "spset:1")) : warn("Spotify", `bağlı ama hesap ${esc(me.product)}: çalma komutları Premium ister`)); } catch (e) { R.push(bad("Spotify", "bağlı ama yanıt yok: " + esc(e.message || e), act("Yeniden bağlan", "spset:1"))); } }
  else R.push(warn("Spotify", "bağlı değil (isteğe bağlı)", act("Ayarlar → Müzik", "spset:1")));
  /* radyo */
  try { await withT(Promise.any(["de1", "fi1", "de2"].map(h => fetch(`https://${h}.api.radio-browser.info/json/stats`, { credentials: "omit" }).then(r => { if (!r.ok) throw 0; return r.json(); }))), 8000); R.push(ok("Radyo dizini", "erişilebilir")); }
  catch { R.push(bad("Radyo dizini", "ulaşılamadı (ağ ya da reklam engelleyici)", "Wi-Fi/mobil veri değiştir; DNS reklam engelleyicide radio-browser.info'ya izin ver")); }
  /* Hyperliquid + veri */
  { const t0 = Date.now(); let ok1 = false, er = "";
    for (const f of [() => PA.hlx?.info ? PA.hlx.info({ type: "allMids" }) : Promise.reject(new Error("yok")), () => fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"type":"allMids"}', cache: "no-store" }).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })]) {
      try { const d = await withT(f(), 12000); if (d && typeof d === "object") { ok1 = true; break; } } catch (e) { er = String(e?.message || e).slice(0, 60); } }
    if (!ok1 && PA.hlAcct?.st?.t && Date.now() - PA.hlAcct.st.t < 120e3) ok1 = true;
    R.push(ok1 ? ok("Hyperliquid (fiyatlar)", `${Date.now() - t0} ms`) : bad("Hyperliquid (fiyatlar)", "ulaşılamadı" + (er ? " · " + esc(er) : ""), "İnternet bağlantını kontrol et; birkaç saniye sonra yeniden dene")); }
  const sdAge = PA.sd?.items?.length ? Math.max(...PA.sd.items.map(x => { const t = +x.t || 0; return t && t < 1e12 ? t * 1000 : t; })) : 0;
  R.push(sdAge ? (Date.now() - sdAge < 6 * 36e5 ? ok("Haber akışı", `${PA.sd.items.length} haber, en yenisi ${Math.round((Date.now() - sdAge) / 6e4)} dk önce`) : warn("Haber akışı", "son haber 6 saatten eski")) : warn("Haber akışı", "henüz haber gelmedi (Panel açıkken dolar)"));
  const intelT = Date.parse(PA.M?.intel?.updated || "") || 0;
  R.push(intelT ? (Date.now() - intelT < 30 * 36e5 ? ok("Günlük bülten", "güncel") : warn("Günlük bülten", `${Math.round((Date.now() - intelT) / 36e5)} saat önce güncellendi`, "Günlük Claude görevi çalışmamış olabilir")) : warn("Günlük bülten", "yüklenmedi"));
  /* hesap */
  R.push(PA.hlAcct?.userOf?.() ? ok("İşlem hesabı", PA.hlAcct?.st ? `${(PA.hlAcct.st.positions || []).length} açık pozisyon okundu` : "tanımlı, okunuyor") : warn("İşlem hesabı", "tanımlı değil (pozisyon kartları ve işlem koçu için Cüzdanlar'da terminal kur)"));
  /* arka plan */
  R.push(st.bg !== false ? ok("Arka planda izleme", "açık (uygulama açıkken; telefon kapatınca durur)") : warn("Arka planda izleme", "kapalı"));
  R.push(st.nobet !== false ? ok("Nöbet", "açık") : warn("Nöbet", "kapalı"));
  /* depolama */
  try { const e = await navigator.storage?.estimate?.(); const kb = Math.round((lsSize("pa-cyra") + lsSize("pa-cyra-arc") + lsSize("pa-cyra-mind")) * 2 / 1024);
    R.push(kb > 3500 ? warn("Cyra'nın kayıtları", `~${kb} KB (tarayıcı sınırına yakın)`, "Ayarlar → Cyra → konuşmayı temizle") : ok("Cyra'nın kayıtları", `~${kb} KB${e?.usage ? ` · site toplam ${Math.round(e.usage / 1048576)} MB` : ""}`)); } catch { }
  try { const vh = PA.cyraVega?.vHealth?.(); if (vh) for (const r of vh) if (r.s !== "ok" || /Sunucu nöbeti|Sesim/.test(r.n)) R.push((r.s === "ok" ? ok : r.s === "warn" ? warn : bad)("Vega · " + r.n, r.d, r.f ? esc(r.f) : undefined)); } catch { }
  R.push(ok("Rutinler", P.rt.length ? `${P.rt.length} rutin` : "yok (“rutin ekle: açılışta btc fiyatı”)"));
  return R;
}
const ICO = { ok: "✅", warn: "⚠️", bad: "❌" };
async function healthMsg() {
  K.add("a", "🩺 Sağlık kontrolü yapıyorum (ses, mikrofon, bildirim, Claude, Spotify, radyo, veri)…");
  let R; try { R = await health(); } catch (e) { R = [bad("Kontrol", "tamamlanamadı: " + esc(e.message || e))]; }
  K.popPh(); const nb = R.filter(r => r.s === "bad").length, nw = R.filter(r => r.s === "warn").length; P.hc = { t: Date.now(), nb, nw }; save();
  K.add("a", `🩺 <b>Sağlık kontrolü</b> · ${nb ? `<span class="dn">${nb} sorun</span>` : "sorun yok"}${nw ? `, ${nw} uyarı` : ""}<div class="cyhc">${R.map(r => `<div class="cyhcr ${r.s}"><span>${ICO[r.s]}</span><div><b>${esc(r.t)}</b> <span class="sub">${r.d || ""}</span>${r.fix ? `<div class="sub">→ ${r.fix}</div>` : ""}</div></div>`).join("")}</div>${act("🔊 Sesi dene", "pro:say")} ${act("🎤 Mikrofonu dene", "pro:mic")} ${act("🔔 Bildirimi dene", "pro:ntest")}<div class="sub mt">Denemeler yalnızca sen dokununca çalışır (ses/mikrofon telefondaki müziği durdurabilir).</div>`);
}
K.ACTS["pro"] = async v => {
  if (v === "perm") { try { const r = await Notification.requestPermission(); K.add("a", r === "granted" ? "Bildirim izni verildi ✅" : "İzin verilmedi; telefon ayarlarından açabilirsin."); } catch { } }
  else if (v === "say") K.answer("ses testi");
  else if (v === "mic") { const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) { K.add("a", "Bu tarayıcıda konuşma tanıma yok."); return; }
    const r = new SR(); r.lang = "tr-TR"; r.maxAlternatives = 1; let got = ""; K.add("a", "🎤 Dinliyorum… bir şey söyle (5 sn).");
    r.onresult = e => { got = e.results[0][0].transcript; }; r.onerror = e => K.add("a", `Mikrofon hatası: <b>${esc(e.error)}</b>${e.error === "not-allowed" ? " (izin verilmemiş)" : e.error === "no-speech" ? " (ses duyulmadı)" : ""}`);
    r.onend = () => { if (got) K.add("a", `Duydum: “${esc(got)}” ✅ Mikrofon çalışıyor.`); }; try { r.start(); setTimeout(() => { try { r.stop(); } catch { } }, 5000); } catch (e) { K.add("a", "Mikrofon açılamadı: " + esc(e.message || e)); } }
  else if (v === "ntest") { if (Notification?.permission !== "granted") { K.add("a", "Önce bildirim iznini ver."); return; } PA.notify?.("cyra-test-" + Date.now(), "Cyra · deneme bildirimi", "Bildirimler çalışıyor.", 0); K.add("a", "Deneme bildirimi gönderdim; gördün mü? (Uygulama öndeyken bazı telefonlar yalnızca küçük uyarı gösterir.)"); }
  else if (v === "ntf") K.add("a", ntfHtml());
  else if (v === "hc") healthMsg();
};

/* ================= 3) Sessiz saatler + bildirim öğrenmesi ================= */
const typ = k => { const m = String(k).match(/^(cyra-[a-z]+|mt-[a-z]+|cf|sd|[a-z]+)/i); return m ? m[1].toLowerCase() : "diger"; };
const LBL = { "cyra-ani": "Ani fiyat hareketi", "cyra-n": "Önemli haber (Cyra)", "cyra-intel": "Günlük bülten", "cyra-sabah": "Sabah brifingi", "cyra-po": "Pozisyon açıldı", "cyra-pc": "Pozisyon kapandı", "cyra-liq": "Likidasyona yakın", "cyra-sl": "Stopa yakın", "cyra-tp": "Hedefe yakın", "cyra-pnl": "Kâr/zarar eşiği",
  "cyra-al": "Fiyat alarmı", "cyra-nb": "Nöbet", "cyra-sig": "Cyra sinyali", "cyra-fund": "Yatırım turu", "cyra-wk": "Haftalık değerlendirme", "cyra-plan": "Plan fiyatı", "cyra-na": "Haber alarmı", "cyra-fon": "Fonlama", "cyra-fal": "Fonlama alarmı", "cyra-fng": "Korku endeksi", "cyra-hab": "Coin haberi",
  "cyra-metric": "Metric dönem sonu", "cyra-hafta": "Haftalık karne", "cyra-eve": "Akşam özeti", "cyra-rev": "İşlem değerlendirmesi", "cyra-d": "Günlük hareket", sd: "Son dakika", news: "Haber akışı", cf: "Borsa akışları", whale: "Balina transferi", bot: "Otomatik bot", cbot: "Claude bot", stoplar: "Stop düzeltme",
  "mt-tx": "Metric işlemin", "mt-my": "Metric işlemin", "mt-whale": "Metric balina", "mt-oor": "Metric LP aralık dışı", "mt-inr": "Metric LP aralıkta", "mt-bin": "Metric bölme", "mt-st": "Metric durum", "mt-pause": "Metric duraklama", "mt-tier": "Metric seviye", "mt-px": "Metric fiyat", "var": "Variational", "cyra-test": "Deneme" };
const lbl = t => LBL[t] || t;
const URG = /^(bot|cbot|stoplar|cyra-al|cyra-liq|cyra-sl|cyra-test)$/;
const inQuiet = (d = new Date()) => { if (!P.quiet.on) return false; const h = d.getHours(), a = +P.quiet.from, b = +P.quiet.to; return a === b ? false : a < b ? h >= a && h < b : h >= a || h < b; };
PA.notifyGate = (key, title, body) => {
  const t = typ(key), r = P.ntf[t] = P.ntf[t] || { n: 0, c: 0 }; r.n++; r.last = Date.now(); r.k = r.k || 0;
  let g = "ok";
  if (!URG.test(t)) {
    if (r.mute) g = "quiet";
    else if (inQuiet()) { g = "quiet"; P.q.push({ t: Date.now(), ty: t, title: String(title).slice(0, 120) }); P.q = P.q.slice(-40); }
    /* öğrenme: son 30 günde ≥10 kez gösterilmiş, hiç açılmamış → sessize al (uygulama içi uyarı sürer) */
    else if (P.learn && r.n >= 10 && !r.c && !r.keep && !r.auto) { r.mute = 1; r.auto = Date.now(); setTimeout(() => K.add("a", `🔕 <b>${esc(lbl(t))}</b> bildirimlerinden ${r.n} tane geldi, hiçbirini açmadın${nm()}; telefon bildirimini sessize aldım (uygulama içinde görmeye devam edersin). ${act("Geri aç", "ntfon:" + t)}`), 50); }
  }
  save(); return g;
};
/* sayaçlar 30 günde bir yarıya iner (eski alışkanlık silinir) */
if (!P.ntfAt) { P.ntfAt = Date.now(); save(); } else if (Date.now() - P.ntfAt > 30 * 864e5) { for (const r of Object.values(P.ntf)) { r.n = Math.floor(r.n / 2); r.c = Math.floor((r.c || 0) / 2); } P.ntfAt = Date.now(); save(); }
/* bildirime dokunulunca (?n=anahtar) → o tür "ilgi çekti" sayılır */
const urlp = new URLSearchParams(location.search);
if (urlp.get("n")) { const t = typ(urlp.get("n")); const r = P.ntf[t] = P.ntf[t] || { n: 0, c: 0 }; r.c = (r.c || 0) + 1; if (r.auto) { delete r.mute; delete r.auto; } save(); }
function ntfHtml() {
  const E = Object.entries(P.ntf).filter(([t]) => t !== "cyra-test").sort((a, b) => b[1].n - a[1].n);
  return `🔔 <b>Bildirimlerin</b>${P.quiet.on ? ` · sessiz saatler ${P.quiet.from}:00–${P.quiet.to}:00` : ""}<br>${E.length ? E.map(([t, r]) => `${r.mute ? "🔕" : "🔔"} ${esc(lbl(t))} <span class="sub">${r.n} geldi, ${r.c || 0} açıldı</span> ${act(r.mute ? "Aç" : "Sessize al", (r.mute ? "ntfon:" : "ntfoff:") + t)}`).join("<br>") : "Henüz bildirim gelmedi."}<br><span class="sub">Sessize alınan tür telefona bildirim olarak gelmez, uygulama içinde görünür. Fiyat alarmı, likidasyon/stop yakınlığı ve bot uyarıları hiçbir zaman susturulmaz. ${P.learn ? "Hiç açmadığın türleri kendim sessize alıyorum." : "Otomatik sessize alma kapalı."}</span>`; }
K.ACTS.ntfon = t => { const r = P.ntf[t] = P.ntf[t] || { n: 0, c: 0 }; delete r.mute; delete r.auto; r.keep = 1; save(); K.add("a", `🔔 ${esc(lbl(t))} bildirimleri yeniden açık.`); };
K.ACTS.ntfoff = t => { const r = P.ntf[t] = P.ntf[t] || { n: 0, c: 0 }; r.mute = 1; delete r.keep; save(); K.add("a", `🔕 ${esc(lbl(t))} bildirimlerini sessize aldım.`); };
/* sessiz saatler bitince: bekletilenleri özetle */
function quietDigest() { if (inQuiet() || !P.q.length) return; const Q = P.q; P.q = []; save();
  const by = {}; Q.forEach(x => (by[x.ty] = by[x.ty] || []).push(x));
  K.add("a", `🌙 Sessiz saatlerde ${Q.length} bildirimi beklettim${nm()}:<br>${Object.entries(by).map(([t, L]) => `• <b>${esc(lbl(t))}</b> (${L.length}): ${L.slice(-3).map(x => esc(x.title.replace(/^Cyra · /, ""))).join(" · ")}`).join("<br>")}`);
  try { K.root.classList.add("cyring"); setTimeout(() => K.root.classList.remove("cyring"), 9000); } catch { } }

/* ================= 4) Rutinler ================= */
const splitCmds = s => s.split(/\s*(?:,|;|\bve sonra\b|\bsonra\b|\bardından\b|\bve\b)\s*/i).map(x => x.trim()).filter(x => x.length > 1).slice(0, 6);
function parseRt(q) {
  let s = q.replace(/^\s*(cyra[,]?\s*)?rutin (ekle|kur|olustur|oluştur)\s*[:\-]?\s*/i, "").trim();
  let when = null, m;
  if ((m = s.match(/^(her\s+)?(gün\s+|sabah\s+|akşam\s+)?(saat\s+)?(\d{1,2})[:.](\d{2})\s*['’]?\s*(da|de|ta|te)?\s*[:,]?\s*/i))) { when = String(+m[4]).padStart(2, "0") + ":" + m[5]; s = s.slice(m[0].length); }
  else if ((m = s.match(/^(her\s+)?(gün\s+)?saat\s+(\d{1,2})\s*['’]?\s*(da|de|ta|te)?\s*[:,]?\s*/i))) { when = String(+m[3]).padStart(2, "0") + ":00"; s = s.slice(m[0].length); }
  else if ((m = s.match(/^(her\s+)?(uygulamayı\s+)?(açılışta|açınca|açtığımda|açılırken)\s*[:,]?\s*/i))) { when = "open"; s = s.slice(m[0].length); }
  if (!when || +when.slice(0, 2) > 23) return null;
  const cmds = splitCmds(s.replace(/\s*(söyle|göster|anlat|ver)$/i, m0 => m0)); return cmds.length ? { when, cmds } : null; }
async function runRt(r, why) {
  K.muteTill = Date.now() + 25e3;   /* rutin kendiliğinden konuşmaz (müziği kesmesin); okumak istersen 🔊 */
  K.add("a", `⏰ <b>Rutin</b> (${why}): ${r.cmds.map(esc).join(" → ")}`);
  /* v370: rutin kullanıcının açık sekmesini değiştirmez ("pozisyonlarım" Panel'e atıyordu; uygulama hangi sekmede açılırsa açılsın Panel'e geçiliyordu) */
  PA.goHold = (PA.goHold || 0) + 1;
  try { for (const c of r.cmds) { try { await withT(Promise.resolve(K.answer(c)), 20000); } catch { } await sleep(400); } } finally { PA.goHold = Math.max(0, PA.goHold - 1); }
  K.muteTill = Date.now() + 1500;
  if (!K.isOpen()) try { K.root.classList.add("cyring"); setTimeout(() => K.root.classList.remove("cyring"), 9000); } catch { } }
const rtList = () => P.rt.length ? P.rt.map((r, i) => `${i + 1}. <b>${r.when === "open" ? "Açılışta" : "Her gün " + r.when}</b>: ${r.cmds.map(esc).join(" → ")} ${act("Sil", "rtdel:" + i)} ${act("Şimdi çalıştır", "rtrun:" + i)}`).join("<br>") : "Henüz rutinin yok.";
K.ACTS.rtdel = i => { const r = P.rt.splice(+i, 1)[0]; save(); K.add("a", r ? "Rutini sildim." : "Bulamadım."); };
K.ACTS.rtrun = i => { const r = P.rt[+i]; if (r) runRt(r, "elle"); };
const today = () => new Date().toISOString().slice(0, 10);
/* v367: hazır rutinler (Cyra'nın günlük işleri; kullanıcı sonra ekler/çıkarır). Sabah brifingi ve akşam özeti zaten kendiliğinden geldiği için burada yok. */
const DEFRT = () => [{ when: "open", cmds: ["piyasa havası", "pozisyonlarım"] }, { when: "09:15", cmds: ["haberleri yorumla", "sinyaller"] },
  { when: "16:15", cmds: ["piyasa havası", "fonlama oranları"] }, { when: "22:00", cmds: ["risk taraması", "tahminlerin"] }];
const rtDefault = replace => { const add = DEFRT().filter(d => replace || !P.rt.some(r => r.when === d.when && r.cmds.join() === d.cmds.join()));
  if (replace) P.rt = []; P.rt.push(...add); P.rt = P.rt.slice(-12); const now = new Date(), d = today(), t = hm(now);
  P.rt.forEach((r, i) => { if (r.when !== "open" && r.when <= t) P.rtRun[i + "|" + r.when + "|" + r.cmds.join(",")] = d; }); P.rtDef = 1; save(); return add.length; };
if (!P.rtDef) { if (!P.rt.length) { rtDefault(false); P.rtNew = 1; } else { P.rtDef = 1; } save(); }
function rtTick() { const now = new Date(), d = today(), t = hm(now);
  P.rt.forEach((r, i) => { if (r.when === "open" || r.when > t) return; const k = i + "|" + r.when + "|" + r.cmds.join(","); if (P.rtRun[k] === d) return;
    /* 2 saatten fazla geçtiyse kaçırılmış sayılır, çalıştırılmaz */ const [h, mi] = r.when.split(":").map(Number); const due = new Date(now); due.setHours(h, mi, 0, 0);
    P.rtRun[k] = d; save(); if (now - due < 2 * 36e5) runRt(r, "saat " + r.when); });
  quietDigest(); }

/* ================= 5a) İşlemi grafikte yeniden göster ================= */
async function candles(coin, t0, t1) {
  const dur = Math.max(1, t1 - t0), iv = dur < 3 * 36e5 ? "5m" : dur < 18 * 36e5 ? "15m" : dur < 3 * 864e5 ? "1h" : dur < 12 * 864e5 ? "4h" : "1d";
  const ms = { "5m": 3e5, "15m": 9e5, "1h": 36e5, "4h": 144e5, "1d": 864e5 }[iv], pad = Math.max(dur * 0.25, ms * 12);
  const r = await withT(fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin, interval: iv, startTime: Math.floor(t0 - pad), endTime: Math.floor(Math.min(Date.now(), t1 + pad)) } }) }), 12000);
  const j = await r.json(); return { iv, c: (Array.isArray(j) ? j : []).map(x => ({ t: x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c })) }; }
function tradeSvg(T, C) {
  const W = 640, H = 260, L = 6, R = 58, Tp = 10, B = 22, xs = C.c.length; if (!xs) return "";
  const fx = T.fills.map(f => +f.px), hi = Math.max(...C.c.map(c => c.h), ...fx), lo = Math.min(...C.c.map(c => c.l), ...fx), rg = (hi - lo) || hi * 0.01;
  const X = i => L + (i + 0.5) * (W - L - R) / xs, Y = p => Tp + (hi - p) / rg * (H - Tp - B), bw = Math.max(1, (W - L - R) / xs * 0.65);
  const ti = t => { let i = C.c.findIndex(c => c.t > t) - 1; if (i < 0) i = t < C.c[0].t ? 0 : xs - 1; return i; };
  const css = getComputedStyle(document.body), up = "#16a34a", dn = "#dc2626", mut = css.getPropertyValue("--muted") || "#8892a6";
  let s = `<svg class="cytrsvg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(T.coin)} işlem grafiği">`;
  /* tur aralığı */ const a = X(ti(T.t0)), b = X(ti(T.t1 || Date.now())); s += `<rect x="${a.toFixed(1)}" y="${Tp}" width="${Math.max(2, b - a).toFixed(1)}" height="${H - Tp - B}" fill="${T.side > 0 ? up : dn}" opacity=".07"/>`;
  C.c.forEach((c, i) => { const col = c.c >= c.o ? up : dn, x = X(i); s += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${Y(c.h).toFixed(1)}" y2="${Y(c.l).toFixed(1)}" stroke="${col}" stroke-width="1"/><rect x="${(x - bw / 2).toFixed(1)}" y="${Y(Math.max(c.o, c.c)).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, Math.abs(Y(c.o) - Y(c.c))).toFixed(1)}" fill="${col}"/>`; });
  const hl = (p, col, t) => p ? `<line x1="${L}" x2="${W - R}" y1="${Y(p).toFixed(1)}" y2="${Y(p).toFixed(1)}" stroke="${col}" stroke-dasharray="4 3" stroke-width="1.2"/><text x="${W - R + 3}" y="${(Y(p) + 4).toFixed(1)}" font-size="11" fill="${col}">${esc(t)}</text>` : "";
  s += hl(T.entry, "#3b82f6", "giriş") + hl(T.exit, "#f59e0b", "çıkış");
  T.fills.forEach(f => { const x = X(ti(f.time)), y = Y(+f.px), buy = f.side === "B"; s += buy ? `<path d="M${x.toFixed(1)} ${(y + 2).toFixed(1)} l-5 9 h10 z" fill="${up}" stroke="#fff" stroke-width=".6"/>` : `<path d="M${x.toFixed(1)} ${(y - 2).toFixed(1)} l-5 -9 h10 z" fill="${dn}" stroke="#fff" stroke-width=".6"/>`; });
  const fp = v => num(v, v >= 1000 ? 0 : v >= 1 ? 2 : 5);
  const far = y => [T.entry, T.exit].every(p => !p || Math.abs(Y(p) - y) > 13); /* giriş/çıkış etiketine binmesin */
  if (far(Tp + 4)) s += `<text x="${W - R + 3}" y="${Tp + 8}" font-size="10" fill="${mut}">${fp(hi)}</text>`; if (far(H - B - 4)) s += `<text x="${W - R + 3}" y="${H - B}" font-size="10" fill="${mut}">${fp(lo)}</text>`;
  const dt = t => { const d = new Date(+new Date(t) + 108e5); return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };
  s += `<text x="${L}" y="${H - 6}" font-size="10" fill="${mut}">${dt(C.c[0].t)} UTC+3</text><text x="${W - R}" y="${H - 6}" font-size="10" fill="${mut}" text-anchor="end">${dt(C.c[xs - 1].t)}</text></svg>`;
  return s; }
const dur = ms => ms < 36e5 ? Math.round(ms / 6e4) + " dk" : ms < 864e5 ? num(ms / 36e5, 1) + " sa" : num(ms / 864e5, 1) + " gün";
async function replay(coinQ, idx = 0) {
  const T0 = await PA.cyraMind?.getTr?.(5 * 60e3, 15000); if (!T0?.length) return `İşlem geçmişini okuyamadım${nm()} (Cüzdanlar'da terminal kurulu mu?).`;
  let L = T0.filter(x => x.t1 && x.entry); if (coinQ) L = L.filter(x => x.coin.replace(/^k|^[a-z]+:/, "").toUpperCase() === coinQ);
  const T = L[L.length - 1 - idx]; if (!T) return coinQ ? `${esc(coinQ)} için kapanmış işlem bulamadım.` : "Kapanmış işlem bulamadım.";
  let C; try { C = await candles(T.coin, T.t0, T.t1); } catch { return "Grafik verisini alamadım (Hyperliquid)."; }
  const In = C.c.filter(c => c.t + 1 >= T.t0 - 1 && c.t <= T.t1), s = T.side;
  const best = In.length ? (s > 0 ? Math.max(...In.map(c => c.h)) : Math.min(...In.map(c => c.l))) : null, worst = In.length ? (s > 0 ? Math.min(...In.map(c => c.l)) : Math.max(...In.map(c => c.h))) : null;
  const mfe = best ? s * (best / T.entry - 1) * 100 : null, mae = worst ? s * (worst / T.entry - 1) * 100 : null, got = T.exit ? s * (T.exit / T.entry - 1) * 100 : null;
  const after = C.c.filter(c => c.t > T.t1), post = after.length ? s * (after[after.length - 1].c / T.exit - 1) * 100 : null;
  const notes = [];
  if (mfe != null && got != null && mfe > 0.5) { const cap = got / mfe; notes.push(cap < 0.3 && got > 0 ? `Fiyat lehine en fazla ${pct(mfe)} gitti, sen ${pct(got)} aldın: kârın çoğunu masada bıraktın (iz süren stop ya da kademeli kâr al işe yarardı).` : cap >= 0.7 ? `Lehine hareketin %${num(cap * 100, 0)}'ini aldın; iyi çıkış.` : got < 0 ? `Fiyat önce lehine ${pct(mfe)} gitti ama zararla kapandı: kâra geçince stopu girişe çekmek bunu önlerdi.` : `Lehine hareketin %${num(cap * 100, 0)}'ini aldın.`); }
  if (mae != null && mae < -0.5) notes.push(`İşlem boyunca aleyhine en fazla ${pct(mae)} gitti${got != null && got > 0 ? "; sabrın karşılığını aldın ama bu, stopa ne kadar yaklaştığını gösterir" : ""}.`);
  if (post != null && Math.abs(post) > 1) notes.push(post > 0 ? `Çıktıktan sonra fiyat aynı yönde ${pct(post)} daha gitti.` : `Çıktıktan sonra fiyat ${pct(post)} ters döndü: çıkış zamanlaman iyiydi.`);
  if (T.liq) notes.push("⚠️ Bu işlem likidasyonla kapandı.");
  const nt = (P.notes || []).find(x => x.c === T.coin && Math.abs(x.t - T.t0) < 30 * 6e4); if (nt) notes.push(`O an notun: ${esc(MOOD[nt.m] || nt.m)}${nt.w ? " · “" + esc(nt.w) + "”" : ""}`);
  const name = T.coin.replace(/^k/, "");
  return `📈 <b>${esc(name)} ${s > 0 ? "LONG" : "SHORT"}</b> · ${dur(T.t1 - T.t0)} · net <b class="${T.net >= 0 ? "up" : "dn"}">${usd(T.net)}</b><br>${tradeSvg(T, C)}<div class="sub">▲ alış ▼ satış · mavi giriş ${num(T.entry, 4)} · turuncu çıkış ${T.exit ? num(T.exit, 4) : "—"} · mum ${C.iv} · gölgeli alan işlem süresi</div>${notes.length ? "• " + notes.join("<br>• ") : ""}<br>${act("Bir önceki işlem", `rpl:${coinQ || ""}|${idx + 1}`)} ${act("Grafiği aç", "asset:" + name)}<div class="sub">Geçmiş stop emirleri borsadan okunamadığı için grafikte yalnızca dolumlar var.</div>`; }
K.ACTS.rpl = v => { const [c, i] = v.split("|"); K.add("a", "Grafiği hazırlıyorum…"); replay(c || null, +i || 0).then(h => { K.popPh(); K.add("a", h); }); };

/* ================= 5b) Kâğıt üstünde (sanal) işlem karnesi: Cyra'nın kendi tahminleri, her biri 100 $ ================= */
async function paper() {
  const O = st.orc; const L = (O?.pr || []).filter(p => p.dir); if (!L.length) return `Henüz yön verdiğim bir tahmin yok${nm()}. Tahmin defterim 6 saatte bir (uygulama açıkken) BTC/ETH/SOL/HYPE için tahmin üretir; yön verdiklerimi 100 $'lık sanal işlem sayıyorum.`;
  const FEE = 0.09, done = L.filter(p => p.res), open = L.filter(p => !p.res && Date.now() - p.t0 < 30 * 36e5);
  const pnl = p => p.dir * p.res.ret - FEE; const tot = done.reduce((a, p) => a + pnl(p), 0), w = done.filter(p => pnl(p) > 0).length;
  let eq = 0; const curve = done.sort((a, b) => a.t0 - b.t0).map(p => (eq += pnl(p)));
  const by = {}; done.forEach(p => { const b = by[p.c] = by[p.c] || { n: 0, v: 0 }; b.n++; b.v += pnl(p); });
  let openTxt = ""; for (const p of open.slice(-6)) { let cur = null; try { cur = (await withT(K.price(p.c), 5000))?.px; } catch { } const r = cur ? p.dir * (cur / p.p0 - 1) * 100 - FEE : null; openTxt += `<br>• ${esc(p.c)} ${p.dir > 0 ? "▲ long" : "▼ short"} ${num(p.p0, 4)} → ${cur ? num(cur, 4) : "?"} ${r == null ? "" : `<span class="${r >= 0 ? "up" : "dn"}">${usd(r)}</span>`} <span class="sub">güven %${num((p.conf || 0) * 100, 0)}</span>`; }
  const sp = curve.length > 1 ? (() => { const W = 300, H = 60, mx = Math.max(0, ...curve), mn = Math.min(0, ...curve), rg = (mx - mn) || 1; const pts = [0, ...curve].map((v, i) => `${(i / curve.length * W).toFixed(1)},${(H - (v - mn) / rg * H).toFixed(1)}`).join(" ");
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" class="cypfsp"><line x1="0" x2="${W}" y1="${(H - (0 - mn) / rg * H).toFixed(1)}" y2="${(H - (0 - mn) / rg * H).toFixed(1)}" stroke="currentColor" opacity=".25" stroke-dasharray="3 3"/><polyline fill="none" stroke="${tot >= 0 ? "#16a34a" : "#dc2626"}" stroke-width="2" points="${pts}"/></svg>`; })() : "";
  return `🧪 <b>Sanal işlem karnem</b> (gerçek para yok; her tahminim 100 $, 24 saat, ücret dahil)<br>${done.length ? `Kapanan: <b>${done.length}</b> · kazanan %${num(w / done.length * 100, 0)} · toplam <b class="${tot >= 0 ? "up" : "dn"}">${usd(tot)}</b> · ortalama ${usd(tot / done.length)}<br>${sp}Coinlere göre: ${Object.entries(by).map(([c, b]) => `${esc(c)} ${b.n} işlem ${usd(b.v)}`).join(" · ")}` : "Henüz kapanan sanal işlem yok."}${open.length ? `<br><b>Açık</b>:${openTxt}` : ""}<br><span class="sub">Bu karne bana ne kadar güvenebileceğini görmen için. Az sayıda işlemde şans payı büyüktür; en az 30 işlemden sonra anlamlı olur. Yatırım tavsiyesi değildir.</span>`; }

/* ================= 5c) Duygu notu ================= */
const MOOD = { plan: "📋 plana uygun", sakin: "😌 sakin", gergin: "😬 gergin", fomo: "🤑 FOMO (kaçırma korkusu)", intikam: "😤 zararı çıkarmak için", sikilma: "🥱 canım sıkıldı" };
function posTick() {
  if (!P.ask) return; const S = PA.hlAcct?.st; if (!S?.positions) return;
  const now = (S.positions || []).map(p => p.coin + "|" + (p.szi > 0 ? 1 : -1));
  if (P.posKnown == null) { P.posKnown = now; save(); return; }
  const fresh = now.filter(x => !P.posKnown.includes(x)); P.posKnown = now; save();
  for (const f of fresh.slice(0, 2)) { const [c, d] = f.split("|"); const id = Date.now().toString(36) + c; P.pend = { id, c, d: +d, t: Date.now() }; save();
    K.add("a", `📝 <b>${esc(c.replace(/^k/, ""))} ${+d > 0 ? "long" : "short"}</b> açtın${nm()}. Kısa bir not alayım mı: şu an nasılsın?<br>${Object.entries(MOOD).map(([k, v]) => act(v, `tnote:${id}|${k}`)).join(" ")}<div class="sub">İstersen neden açtığını da yaz (ör. “not: destekten dönüş”). Haftalık karnede duygularınla sonuçlarını karşılaştırırım.</div>`);
    try { K.root.classList.add("cyring"); setTimeout(() => K.root.classList.remove("cyring"), 9000); } catch { } } }
K.ACTS.tnote = v => { const [id, m] = v.split("|"); const pd = P.pend && P.pend.id === id ? P.pend : null; const n = { id, c: pd?.c || "?", d: pd?.d || 0, t: pd?.t || Date.now(), m, w: "" };
  P.notes = (P.notes || []).filter(x => x.id !== id).concat(n).slice(-300); save(); K.add("a", `Not aldım: ${esc(MOOD[m] || m)}. ${m === "intikam" || m === "fomo" || m === "sikilma" ? "Bu durumda pozisyonu küçük tutmak ve stopu kesin koymak iyi olur." : "İyi işlemler."}`); };
async function moodCard() {
  const N = (P.notes || []).filter(x => x.m); if (!N.length) return `Henüz duygu notun yok${nm()}. Yeni bir pozisyon açtığında sana kısa bir soru soracağım.`;
  const T = (await PA.cyraMind?.getTr?.(10 * 60e3, 12000)) || []; const by = {};
  for (const n of N) { const tr = T.find(x => x.t1 && x.coin === n.c && Math.abs(x.t0 - n.t) < 45 * 6e4); const b = by[n.m] = by[n.m] || { n: 0, done: 0, w: 0, v: 0 }; b.n++; if (tr) { b.done++; b.v += tr.net; if (tr.net > 0) b.w++; } }
  const rows = Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([m, b]) => `${esc(MOOD[m] || m)}: ${b.n} işlem${b.done ? ` · kazanan %${num(b.w / b.done * 100, 0)} · net <span class="${b.v >= 0 ? "up" : "dn"}">${usd(b.v)}</span>` : " · henüz kapanmadı"}`);
  const bad = Object.entries(by).filter(([m, b]) => ["fomo", "intikam", "sikilma", "gergin"].includes(m) && b.done >= 2 && b.v < 0).map(([m]) => MOOD[m]);
  return `🧠 <b>Duygu karnem</b><br>${rows.join("<br>")}${bad.length ? `<br><b>Gözlem:</b> ${bad.map(esc).join(", ")} işlemlerin zararda. Bu hissi fark ettiğinde işlemi küçültmek ya da beklemek senin için işe yarayabilir.` : ""}`; }

/* ================= 6) Sohbette canlı kartlar ================= */
let liveBusy = 0;
async function liveTick() {
  if (!P.live || liveBusy || document.hidden || !K.isOpen()) return;
  const els = [...K.root.querySelectorAll("[data-cylive]")].slice(-12); if (!els.length) return;
  liveBusy = 1; try {
    const dexes = new Set(els.map(e => e.dataset.cylive.includes(":") ? e.dataset.cylive.split(":")[0] : ""));
    const mids = {}; for (const d of dexes) { try { const r = await withT(fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(d ? { type: "allMids", dex: d } : { type: "allMids" }) }), 5000); Object.assign(mids, await r.json()); } catch { } }
    for (const e of els) { const c = e.dataset.cylive, m = +mids[c] || +mids[c.toUpperCase()]; if (!m) continue; const old = +e.dataset.v || 0; e.dataset.v = m;
      e.textContent = "$" + num(m, m >= 1000 ? 1 : m >= 1 ? 3 : 6);
      if (old && old !== m) { e.classList.remove("up", "dn"); void e.offsetWidth; e.classList.add(m > old ? "up" : "dn"); }
      const card = e.closest(".cypc"); const pe = card?.querySelector("[data-cypnl]"); if (pe) { const en = +pe.dataset.e, z = +pe.dataset.z, v = (m - en) * z; pe.textContent = usd(v); pe.className = v >= 0 ? "up" : "dn"; } }
  } finally { liveBusy = 0; } }
function posCards() {
  const L = PA.hlAcct?.livePositions?.() || []; if (!PA.hlAcct?.userOf?.()) return null;
  if (!L.length) return `Açık pozisyonun yok${nm()}.`;
  const tot = L.reduce((a, p) => a + (p.upnl || 0), 0);
  return `📊 <b>Pozisyonların</b> · ${L.length} açık · toplam <span class="${tot >= 0 ? "up" : "dn"}">${usd(tot)}</span> <span class="sub">(canlı)</span><div class="cypcs">${L.map(p => { const c = p.coin, nmC = c.replace(/^k/, ""), s = p.szi > 0;
    return `<div class="cypc"><div class="cypch"><b>${esc(nmC)}</b> <span class="pill ${s ? "up" : "dn"}">${s ? "LONG" : "SHORT"} ${p.lev ? num(p.lev, 0) + "x" : ""}</span></div><div class="cypcg"><span class="sub">Şimdi</span><b data-cylive="${esc(c)}">$${num(p.mark, 4)}</b><span class="sub">Giriş</span><span>$${num(p.entry, 4)}</span><span class="sub">K/Z</span><b data-cypnl data-e="${p.entry}" data-z="${p.szi}" class="${p.upnl >= 0 ? "up" : "dn"}">${usd(p.upnl)}</b><span class="sub">Likidasyona</span><span>${p.toLiq == null ? "—" : "%" + num(p.toLiq, 1)}</span></div><div>${act("Grafik", "asset:" + nmC)} ${act("TP/SL", "pctp:" + c)} ${act("Grafikte geçmiş", "rpl:" + nmC.toUpperCase() + "|0")}</div></div>`; }).join("")}</div><span class="sub">Kartlar panel açıkken 2 sn'de bir güncellenir. Kapatma ve TP/SL değişikliğini sen onaylarsın; ben emir vermem.</span>`; }
K.ACTS.pctp = c => { const S = PA.hlAcct?.st; const p = (S?.positions || []).find(x => x.coin === c); if (p && PA.hlTpEdit) PA.hlTpEdit(c, p, S.orders); else K.add("a", "TP/SL düzenleyiciyi açamadım; Panel'deki pozisyon kartından aç."); };

/* ================= 2) Ana ekran kısayolları ve Paylaş menüsü ================= */
async function summarizeShared(title, text, url) {
  const u = /^https?:\/\//i.test(url || "") ? url : ((text || "").match(/https?:\/\/\S+/) || [""])[0];
  const body = [title, text].filter(Boolean).join(" — ").replace(u, "").trim();
  K.add("u", `📤 Paylaşıldı: ${[title, u || text].filter(Boolean).join(" · ").slice(0, 300)}`);
  if (/(x|twitter)\.com\//i.test(u) && !body) { K.add("a", `X paylaşımlarını X açmadan okuyamıyorum${nm()} (giriş ister). Paylaşımın metnini kopyalayıp bana yapıştırırsan özetler, yorumlarım. ${u ? `<a class="btn sm cyact" href="${esc(u)}" target="_blank" rel="noopener">X'te aç</a>` : ""}`); return; }
  /* Claude bağlıysa ona ver (web okuyabilir) */
  const key = (() => { try { return localStorage.getItem("portfoy-asistani-apikey"); } catch { return ""; } })();
  if (key && !K.clOff?.() && st.agent !== false) { K.answer(`Bunu benim için Türkçe özetle ve piyasa/portföy açısından ne anlama geldiğini kısaca yorumla${u ? `: ${u}` : ""}${body ? `\nMetin: ${body.slice(0, 3000)}` : ""}`); return; }
  /* yerel: sayfayı aracılarla oku, başlık/açıklama/ilk paragraflar */
  let page = null; if (u) { K.add("a", "Sayfayı okuyorum…"); try { page = await withT(Promise.any([`https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`, `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(u)}`].map(p => fetch(p).then(r => { if (!r.ok) throw 0; return r.text(); }))), 12000); } catch { } K.popPh(); }
  let h = "", d = "", paras = [];
  if (page) { try { const doc = new DOMParser().parseFromString(page, "text/html"); h = doc.querySelector('meta[property="og:title"]')?.content || doc.title || ""; d = doc.querySelector('meta[property="og:description"],meta[name="description"]')?.content || "";
    paras = [...doc.querySelectorAll("article p, main p, p")].map(p => p.textContent.trim().replace(/\s+/g, " ")).filter(x => x.length > 80).slice(0, 4); } catch { } }
  const all = [h || title, d, ...paras, body].filter(Boolean).join(" ");
  if (!all) { K.add("a", `Bu bağlantının içeriğini okuyamadım${nm()} (site dışarıdan okumaya izin vermiyor). ${u ? `<a class="btn sm cyact" href="${esc(u)}" target="_blank" rel="noopener">Bağlantıyı aç</a>` : ""}`); return; }
  const tone = PA.newsTone ? PA.newsTone(h || title || "", [d, ...paras].join(" ")) : null;
  const sum = [d, ...paras].filter(Boolean).join(" ").split(/(?<=[.!?])\s+/).slice(0, 4).join(" ");
  const trS = PA.trT ? PA.trT(sum.slice(0, 900), 900) : sum, trH = PA.trT ? PA.trT((h || title || "").slice(0, 200), 200) : (h || title);
  K.add("a", `📰 <b>${esc(trH || "Paylaşılan içerik")}</b><br>${esc(trS || body).slice(0, 1100)}${tone && PA.tonePill ? "<br>" + PA.tonePill(tone) : ""}<br>${u ? `<a class="btn sm cyact" href="${esc(u)}" target="_blank" rel="noopener">Kaynağı aç</a>` : ""}<div class="sub">Yerel özet (ilk paragraflar${PA.trT ? ", Türkçe çeviri birazdan gelebilir" : ""}). Claude bağlıysa daha iyi özetlerim.</div>`); }
function boot() {
  const p = new URLSearchParams(location.search), c = p.get("cyra"), sh = p.get("cyt") || p.get("cyx") || p.get("cyu");
  const clean = () => { const u = new URL(location.href); ["cyra", "cyt", "cyx", "cyu", "n", "cyimg"].forEach(k => u.searchParams.delete(k)); history.replaceState(null, "", u.pathname + u.search + u.hash); };
  if (c || sh || p.get("n") || p.get("cyimg")) clean();
  /* v457: paylaşılan görsel(ler) → Cyra (yeni poz bekleniyorsa ya da kullanıcı onaylarsa poz hafızasına) */
  if (p.get("cyimg")) { setTimeout(() => { K.open(true); PA.cyraInsan?.sharedIn?.(p.get("cyx") || p.get("cyt") || ""); }, 1500); return true; }
  if (sh) { setTimeout(() => { K.open(true); summarizeShared(p.get("cyt") || "", p.get("cyx") || "", p.get("cyu") || ""); }, 1500); return true; }
  if (c === "sor") { setTimeout(() => { K.open(true); try { K.inp.focus(); } catch { } }, 900); return true; }
  if (c === "brifing") { setTimeout(() => PA.cyra.ask("brifing"), 1500); return true; }
  if (c === "radyo") { setTimeout(() => { K.open(true); const R = PA.cyraRadio; if (st.rlast?.url && R) PA.cyra.ask(st.rlast.t + " aç"); else PA.cyra.ask("radyolar"); }, 1500); return true; }
  if (c === "nabiz") { setTimeout(() => PA.cyra.ask("piyasa havası"), 1500); return true; }
  return false; }

/* ================= komutlar ================= */
K.HOOKS.unshift(async (q, n) => {
  if (/^(saglik kontrolu|saglik testi|sistem kontrolu|her sey calisiyor mu|cyra kontrol|durum kontrolu|test et kendini|kendini test et|cyra saglik)/.test(n)) { await healthMsg(); return true; }
  if (/^(bildirim ayarlari|bildirimlerim|bildirim turleri|hangi bildirimler)/.test(n)) { K.add("a", ntfHtml()); return true; }
  if (/(sessiz saat|rahatsiz etme|gece bildirim)/.test(n)) {
    const m = n.match(/(\d{1,2})\s*(?:[:.]00)?\s*(?:ile|-|ila|den|dan|ten|tan)?\s*(\d{1,2})/);
    if (/(kapat|kaldir|iptal|istemiyorum)/.test(n)) { P.quiet.on = false; save(); K.add("a", "🌙 Sessiz saatleri kapattım; bildirimler her saatte gelir."); return true; }
    if (m && +m[1] < 24 && +m[2] < 24) { P.quiet = { on: true, from: +m[1], to: +m[2] }; save(); }
    else if (/(ac|kur|baslat|istiyorum)/.test(n)) { P.quiet.on = true; save(); }
    K.add("a", P.quiet.on ? `🌙 Sessiz saatler açık: <b>${P.quiet.from}:00–${P.quiet.to}:00</b> (cihaz saati). Bu arada gelen bildirimleri bekletip sonra özetlerim; fiyat alarmı, likidasyon/stop yakınlığı ve bot uyarıları yine gelir. Değiştirmek için: “sessiz saatler 0 ile 7”.` : `Sessiz saatler kapalı. Açmak için: “sessiz saatler 23 ile 8”.`); return true; }
  if (/^(rutin|rutinler|rutinlerim)( listesi| neler| goster)?$/.test(n)) { K.add("a", `⏰ <b>Rutinlerin</b><br>${rtList()}<br><span class="sub">Eklemek için: “rutin ekle: açılışta btc fiyatı, metric puanım” ya da “rutin ekle: 09:00'da brifing”. Rutinler yalnızca uygulama açıkken çalışır ve kendiliğinden sesli okumaz.</span>`); return true; }
  if (/^(varsayilan|hazir|onerilen|otomatik) rutin|rutin(leri)?(mi)? (otomatik )?(doldur|hazirla|yukle|sifirla)/.test(n)) { const k = rtDefault(/sifirla/.test(n)); K.add("a", `⏰ Hazır rutinleri ${/sifirla/.test(n) ? "baştan kurdum" : k ? k + " rutin ekleyerek doldurdum" : "zaten kurulu buldum"}${nm()}.<br>${rtList()}<br><span class="sub">Eklemek: “rutin ekle: 12:00'de btc fiyatı”. Çıkarmak: “rutin sil 2” ya da yanındaki Sil.</span>`); return true; }
  if (/^rutin(leri)? (temizle|sil hepsini|hepsini sil)/.test(n)) { P.rt = []; save(); K.add("a", "Tüm rutinleri sildim."); return true; }
  if (/^rutin sil\s*(\d+)/.test(n)) { K.ACTS.rtdel(+n.match(/(\d+)/)[1] - 1); return true; }
  if (/^(cyra )?rutin (ekle|kur|olustur)/.test(n) || /^(her (gun|sabah|aksam) )?(saat )?\d{1,2}[:.]\d{2}\s*['’]?\s*(da|de|ta|te)\b.*(soyle|goster|anlat|oku|ver|ac)/.test(n) || /^her acilista\b/.test(n)) {
    const r = parseRt(/^rutin/i.test(q.trim()) ? q : "rutin ekle: " + q); if (!r) { K.add("a", `Rutini anlayamadım${nm()}. Örnek: “rutin ekle: açılışta btc fiyatı, metric puanım” ya da “rutin ekle: 21:30'da akşam özeti”.`); return true; }
    P.rt.push(r); P.rt = P.rt.slice(-12); save(); K.add("a", `⏰ Rutin kuruldu: <b>${r.when === "open" ? "her açılışta" : "her gün " + r.when + " (cihaz saati)"}</b> → ${r.cmds.map(esc).join(" → ")}.<br><span class="sub">Uygulama açıkken çalışır; kapalıyken kaçırılırsa (2 saatten fazla geçtiyse) atlanır. ${act("Şimdi dene", "rtrun:" + (P.rt.length - 1))}</span>`); return true; }
  if (/(saglik|sistem).*(kontrol|test)/.test(n)) { await healthMsg(); return true; }
  /* işlemi grafikte göster */
  if (/(grafikte|grafik uzerinde|tekrar oynat|yeniden oynat|replay)/.test(n) && /(islem|pozisyon|trade)/.test(n)) {
    const cm = q.match(/\b([A-Z]{2,10})\b/); const c = cm && !/^(LONG|SHORT|BTCD)$/.test(cm[1]) ? cm[1] : (K.coinOf?.(n, q) || null);
    K.add("a", "Grafiği hazırlıyorum…"); const h = await replay(c && c.toUpperCase(), /onceki|bir onceki/.test(n) ? 1 : 0); K.popPh(); K.add("a", h); return true; }
  if (/(sanal (islem|portfoy|karne)|kagit (ustu|islem)|paper|cyranin performansi|senin performansin|tahminlerinle islem|sanal karne)/.test(n)) { K.add("a", await paper()); return true; }
  if (/(duygu karne|duygularim|duygu notlarim|duygu raporu|ruh halim ve islem|hislerim)/.test(n)) { K.add("a", await moodCard()); return true; }
  if (/^not\s*[:\-]/.test(n) || /^(neden actim|actim cunku)/.test(n)) { const w = q.replace(/^\s*not\s*[:\-]\s*/i, "").trim().slice(0, 200);
    const last = (P.notes || []).slice(-1)[0], pd = P.pend; if (pd && Date.now() - pd.t < 30 * 6e4) { const ex = (P.notes || []).find(x => x.id === pd.id); if (ex) ex.w = w; else P.notes.push({ id: pd.id, c: pd.c, d: pd.d, t: pd.t, m: "", w }); save(); K.add("a", `Notunu ${esc(pd.c.replace(/^k/, ""))} işlemine ekledim.`); return true; }
    if (last && Date.now() - last.t < 6 * 36e5) { last.w = w; save(); K.add("a", "Notunu son işlemine ekledim."); return true; } return false; }
  if (/^(pozisyonlarim|pozisyonlarimi goster|acik pozisyonlarim|pozisyonlar|pozisyon kartlari|pozisyonlarim nasil)$/.test(n)) { const h = posCards(); if (h) { K.add("a", h); return true; } return false; }
  if (/^(ana ekran kisayol|telefon(da)? kisayol|uygulama kisayol|uzun bas|paylas menusu|paylasim menusu)/.test(n)) { K.add("a", `📱 <b>Telefonda hızlı erişim</b><br>• Uygulama simgesine <b>uzun bas</b>: “Cyra'ya sor”, “Brifing”, “Radyo”, “Piyasa nabzı”.<br>• Bir haberi, bağlantıyı ya da metni telefonun <b>Paylaş</b> menüsünden <b>Cybernetic</b>'e gönder: özetler, yorumlarım.<br><span class="sub">İkisi de uygulamayı ana ekrana ekleyince çalışır; eski kurulumda simge güncellenmezse bir kez kaldırıp yeniden ekle.</span>`); return true; }
  return false;
});

/* ================= Claude araçları ================= */
const O = (p, r = []) => ({ type: "object", properties: p, required: r });
if (K.XT) { K.XT.tools.push(
  { name: "health_check", description: "Cyra'nın ve uygulamanın sağlık kontrolü: ses, mikrofon, bildirim izni, Claude, Spotify, radyo, Hyperliquid, haber, depolama.", input_schema: O({}) },
  { name: "replay_trade", description: "Kapanmış bir işlemi mum grafiğinde dolumlarıyla gösterir ve en iyi/en kötü anı, çıkış kalitesini anlatır. coin boşsa son işlem.", input_schema: O({ coin: { type: "string" }, index: { type: "integer", description: "0 = en son" } }) },
  { name: "paper_trading", description: "Cyra'nın kendi tahminleriyle yaptığı sanal (100 $) işlemlerin karnesi.", input_schema: O({}) },
  { name: "mood_report", description: "Kullanıcının işlem açarken aldığı duygu notları ile işlem sonuçlarının karşılaştırması.", input_schema: O({}) },
  { name: "routines", description: "Rutinleri listele/ekle/sil. action: list|add|remove. add için text: 'açılışta btc fiyatı, metric puanım' ya da '09:00'da brifing'.", input_schema: O({ action: { type: "string", enum: ["list", "add", "remove"] }, text: { type: "string" }, index: { type: "integer" } }, ["action"]) },
  { name: "quiet_hours", description: "Sessiz saatleri ayarla (cihaz saati). on=false kapatır.", input_schema: O({ on: { type: "boolean" }, from: { type: "integer" }, to: { type: "integer" } }, ["on"]) });
  const strip = h => String(h).replace(/<svg[\s\S]*?<\/svg>/g, "[grafik]").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  Object.assign(K.XT.run, {
    health_check: async () => (await health()).map(r => `${r.s}: ${r.t} — ${strip(r.d || "")}${r.fix ? " → " + strip(r.fix) : ""}`).join("\n"),
    replay_trade: async a => { const h = await replay(a?.coin ? String(a.coin).toUpperCase() : null, +a?.index || 0); K.add("a", h); return strip(h) + " (grafik sohbete eklendi)"; },
    paper_trading: async () => strip(await paper()),
    mood_report: async () => strip(await moodCard()),
    routines: async a => { if (a.action === "add") { const r = parseRt("rutin ekle: " + (a.text || "")); if (!r) return "anlaşılamadı"; P.rt.push(r); save(); return "eklendi: " + JSON.stringify(r); } if (a.action === "remove") { const r = P.rt.splice(+a.index, 1)[0]; save(); return r ? "silindi" : "yok"; } return JSON.stringify(P.rt); },
    quiet_hours: async a => { P.quiet = { on: !!a.on, from: a.from ?? P.quiet.from, to: a.to ?? P.quiet.to }; save(); return JSON.stringify(P.quiet); } }); }

/* ================= Ayarlar ================= */
const hs = (k, v) => `<select data-cypro="${k}" style="width:auto;display:inline-block;padding:4px 6px">${Array.from({ length: 24 }, (_, h) => `<option value="${h}"${+v === h ? " selected" : ""}>${String(h).padStart(2, "0")}:00</option>`).join("")}</select>`;
K.EXTRA.push(() => `<h3 class="mt">Bildirimler, rutinler ve koçluk</h3>
  <label class="cyrow"><input type="checkbox" data-cypro="qon"${P.quiet.on ? " checked" : ""}> Sessiz saatler</label><div class="sub" style="margin:2px 0 6px 26px">${hs("qf", P.quiet.from)} – ${hs("qt", P.quiet.to)} (cihaz saati; acil uyarılar yine gelir)</div>
  <label class="cyrow"><input type="checkbox" data-cypro="learn"${P.learn ? " checked" : ""}> Hiç açmadığım bildirim türlerini kendin sessize al</label>
  <label class="cyrow"><input type="checkbox" data-cypro="ask"${P.ask ? " checked" : ""}> Yeni pozisyonda duygu notu sor</label>
  <label class="cyrow"><input type="checkbox" data-cypro="live"${P.live ? " checked" : ""}> Sohbetteki fiyat/pozisyon kartları canlı güncellensin</label>
  <div class="sub mt">Rutinler: ${P.rt.length ? P.rt.map((r, i) => `${i + 1}) ${r.when === "open" ? "açılışta" : r.when}: ${r.cmds.map(esc).join(" → ")}`).join(" · ") : "yok"} · Cyra'ya “rutinlerim” de.</div>
  <div class="row mt" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn sm" data-cypro="hc">🩺 Sağlık kontrolü</button><button type="button" class="btn sm" data-cypro="ntf">🔔 Bildirim türleri</button></div>`);
document.addEventListener("change", e => { const el = e.target.closest?.("#cyraBox [data-cypro]"); if (!el) return; const k = el.dataset.cypro;
  if (k === "qon") P.quiet.on = el.checked; else if (k === "qf") P.quiet.from = +el.value; else if (k === "qt") P.quiet.to = +el.value; else if (k === "learn") P.learn = el.checked; else if (k === "ask") P.ask = el.checked; else if (k === "live") P.live = el.checked; save(); });
document.addEventListener("click", e => { const b = e.target.closest?.("#cyraBox button[data-cypro]"); if (!b) return; K.open(true); K.ACTS.pro(b.dataset.cypro); });

/* ================= çalıştır ================= */
/* 🔊 düğmesi rutin susturmasını kaldırır (kullanıcı kendisi istedi) */
document.addEventListener("pointerdown", e => { if (e.target.closest?.('#cyra [data-cya^="say:"]')) K.muteTill = 0; }, true);
const booted = boot();
/* açılış rutinleri: paylaşım/kısayolla açılmadıysa, 8 sn sonra bir kez */
setTimeout(() => { if (booted) return; const L = P.rt.filter(r => r.when === "open"); (async () => { for (const r of L) await runRt(r, "açılış"); })(); }, 8000);
/* hitap tercihi */
K.HOOKS.unshift(q => { const n = K.norm(q);
  if (/^((bana )?(canim|dostum|sevgili) (deme|demeyi birak)|sadece adimla (hitap|seslen)|resmi konus)( lutfen)?$/.test(n)) { st.warm = false; save(); K.add("a", `Tamam, bundan sonra sana yalnızca adınla seslenirim${st.name ? ", " + esc(st.name) : ""}.`); return true; }
  if (/^((bana )?(canim|dostum) de|sicak(kanli)? (hitap et|konus)|samimi konus)( lutfen)?$/.test(n)) { st.warm = true; save(); K.add("a", `Seve seve canım${st.name ? " " + esc(st.name) : ""} 💙 Bundan sonra daha içten konuşacağım.`); return true; }
});
/* bildirim izni sorulmamışsa panel açılınca bir kez (3 günde bir) düğmeyle iste: izin penceresi yalnızca kullanıcı dokununca açılır */
K.OPENF.push(() => setTimeout(() => { try { if (!("Notification" in window) || Notification.permission !== "default") return; if (Date.now() - (P.permAt || 0) < 3 * 864e5) return; P.permAt = Date.now(); save();
  K.add("a", `🔔 Fiyat alarmları, nöbet uyarıları ve brifing bildirimi telefonuna gelebilsin diye bildirim izni gerekiyor${nm()}. Dokununca telefon soracak, “İzin ver” demen yeterli.<br>${act("🔔 Bildirimlere izin ver", "pro:perm")}`); } catch { } }, 1500));
setInterval(() => { try { rtTick(); } catch { } try { posTick(); } catch { } }, 30e3);
setTimeout(() => { try { posTick(); quietDigest(); } catch { } }, 6000);
setInterval(() => { liveTick().catch(() => { }); }, 2000);
PA.cyraPro = { health, healthMsg, replay, paper, moodCard, posCards, parseRt, runRt, inQuiet, typ, summarizeShared, P };
/* v367: hazır rutinler kurulduysa panel ilk açıldığında bir kez söyle */
K.OPENF.push(() => { if (!P.rtNew) return; P.rtNew = 0; save(); setTimeout(() => K.add("a", `⏰ Günlük işlerimi rutin olarak kurdum${nm()}; istediğini çıkarır ya da eklersin:<br>${rtList()}<br><span class="sub">Rutinler uygulama açıkken çalışır, kendiliğinden sesli okumaz. Sabah brifingi ve akşam özeti zaten ayrıca geliyor. Ekle: “rutin ekle: 12:00'de btc fiyatı” · Hepsini sil: “rutinleri temizle”.</span>`), 600); });
})();
