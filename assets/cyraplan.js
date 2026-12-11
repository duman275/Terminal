/* Cyra · çalışma planı, "sen yokken" raporu, yaptıklarım, uygulama bakımı (v363; yalnızca sahibin cihazında; PA.cyraPlan).
   - Çalışma planı gerçek saatlerle (Türkiye saati, UTC+3): sunucu nöbeti (derin.yml saatlik, scripts/deep_cyra.py → data/cyra_gece.json:
     piyasa/haber taraması, tahmin defteri, sabah/akşam özeti bildirimi; uygulama kapalıyken de), uygulama içindeki işler (brifing,
     akşam özeti, haftalık değerlendirme, BIST/ABD seansı, Metric dönemi, rutinler, alarmlar, planlar). Her işin durumu: yapıldı / şimdi / sırada.
   - "Sen yokken": uygulama >= 2 saat kapalı kaldıysa açılışta sunucu günlüğünden ne olduğunu ve Cyra'nın ne yaptığını anlatır (rozet + panel).
   - Yaptıklarım: st.plog (≤200, yalnızca cihazda) + sunucu sayaçları. Önemli sonuçlar Cyra hafızasına da yazılır (st.mem).
   - Uygulama bakımı: "uygulamayı optimize et" → depolama, gereksiz önbellek, son 10 sn'deki uzun görevler; onaylı düzeltmeler (önbellek,
     canlı avatar, kendiliğinden yorum, Sade mod) ve hafızaya not. Kod değişikliği uygulama içinden yapılamaz: "geliştirme isteği: …"
     listesi (st.devq) kopyalanıp geliştiriciye (Claude Code) verilir.
   Ses/mikrofon başlatmaz (v349 kuralı). Sunucu dosyası herkese açık piyasa verisidir; kişisel veri yalnızca bu cihazda. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { esc } = PA, st = K.st, norm = K.norm;
st.plog = Array.isArray(st.plog) ? st.plog.slice(-200) : []; st.devq = Array.isArray(st.devq) ? st.devq.slice(-50) : [];
const save = () => K.save();
const act = (l, v) => `<button type="button" class="btn sm cyact" data-cya="${esc(v)}">${esc(l)}</button>`;
const nm = () => (PA.cyraHitap ? PA.cyraHitap() : st.name ? " " + st.name : "");
const TR = 3 * 3600e3;
const trD = (t = Date.now()) => new Date(+t + TR); /* getUTC* → Türkiye saati */
const hm = t => trIso(t).slice(11, 16);
const dayTR = (t = Date.now()) => trIso(t).slice(0, 10);
const t0TR = () => Date.parse(dayTR() + "T00:00:00Z") - TR; /* bugün 00:00 TSİ (ms) */
const at = (h, m = 0) => t0TR() + (h * 60 + m) * 6e4;
const pc = x => x == null || !isFinite(x) ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + "%" + PA.num(Math.abs(x), 1);
const log = (what, t = Date.now()) => { st.plog.push({ t, w: String(what).slice(0, 200) }); st.plog = st.plog.slice(-200); save(); };
PA.cyraLog = log;

/* ---------- sunucu günlüğü ---------- */
let G = null, gAt = 0;
async function gece(force) { if (!force && G && Date.now() - gAt < 10 * 6e4) return G;
  try { await PA.loadDaily(["cyra_gece"]); G = PA.M.cyra_gece || null; gAt = Date.now(); } catch { } return G; }
const isOwnerMetric = () => { try { return !!(PA.S.metric && (PA.S.metric.wallets?.length || PA.S.metric.baseTotal)); } catch { return false; } };
const usOpen = () => { const m = trD().getUTCMonth(); /* ABD yaz saati ~Mart ortası–Kasım başı: 16:30, kışın 17:30 TSİ */ return (m >= 3 && m <= 9) ? [16, 30] : [17, 30]; };

/* ---------- çalışma planı ---------- */
async function buildPlan() {
  const g = await gece(), now = Date.now(), d = trD(), wd = d.getUTCDay(), t0 = t0TR();
  const H = (g?.h || []).filter(x => x.t * 1000 >= t0), EV = (g?.ev || []), FC = (g?.fc || []);
  const runsToday = H.length, lastRun = H.length ? H[H.length - 1].t * 1000 : 0;
  const L = [];
  const it = (time, title, who, state, note) => L.push({ time, title, who, state, note });
  const st8 = (tm, done) => done ? "ok" : now >= tm ? "late" : "next";
  /* sunucu nöbeti */
  it(at(0), "Saatlik nöbet: fiyatlar, haberler, sert hareketler, korku endeksi", "sunucu",
    runsToday ? "ok" : "next", `bugün ${runsToday} tur${lastRun ? ", son " + hm(lastRun) : ""}`);
  const mornEv = EV.find(e => e.id === "dg:m:" + dayTR());
  it(at(7), "Sabah özeti bildirimi (gece neler oldu)", "sunucu", st8(at(11), !!mornEv), mornEv ? "gönderildi " + hm(mornEv.t * 1000) : "07:00–11:00 arası ilk turda");
  const fcT = FC.filter(f => f.t * 1000 >= t0);
  it(at(0), "Tahmin defteri: 6 saatte bir 24 sa yön tahmini, 24 sa sonra puanlama", "sunucu", fcT.length ? "ok" : "next",
    `bugün ${fcT.length} tahmin · son 7 günde puanlanan ${FC.filter(f => f.ok != null && now - f.t * 1000 < 7 * 864e5).length}`);
  const dk = (() => { const x = new Date(); return x.getFullYear() + "-" + (x.getMonth() + 1) + "-" + x.getDate(); })();
  it(at(7), "Günün brifingi (uygulamayı açınca)", "uygulama", st.morn === dk ? "ok" : "next", st.morn === dk ? "hazırlandı" : "açılışta hazırlarım");
  if (wd >= 1 && wd <= 5) it(at(9, 50), "Borsa İstanbul seansı takibi", "uygulama", now > at(18, 30) ? "ok" : now >= at(9, 50) ? "now" : "next", "09:50–18:30");
  if (wd >= 1 && wd <= 5) { const [h, m] = usOpen(); it(at(h, m), "ABD borsası açılışı: endeksler, xyz kontratları, haber akışı", "uygulama", now >= at(h, m) + 30 * 6e4 ? "ok" : now >= at(h, m) ? "now" : "next", "açılışta piyasa havasına bakarım"); }
  if (wd === 3 && isOwnerMetric()) it(at(15), "Metric puan dönemi kapanışı", "uygulama", now >= at(15) ? "ok" : "next", "Çarşamba 15:00 (12:00 UTC)");
  it(at(20), "Akşam özeti", "uygulama", st.eve === dayTR() || EV.some(e => e.id === "dg:e:" + dayTR()) ? "ok" : now >= at(20) ? "now" : "next", "20:00'den sonra");
  if (wd === 0) it(at(18), "Haftalık değerlendirme", "uygulama", st.wkv && String(st.wkv).length && now >= at(18) ? "ok" : "next", "Pazar 18:00");
  /* kullanıcının rutinleri */
  for (const r of st.pro?.rt || []) { if (r.when === "open") { it(at(0), "Rutin (açılışta): " + r.cmds.join(" → "), "uygulama", "ok", "her açılışta"); continue; }
    const m = String(r.when).match(/(\d{1,2})[:.](\d{2})/); if (!m) continue; const tm = at(+m[1], +m[2]);
    it(tm, "Rutin: " + r.cmds.join(" → "), "uygulama", now >= tm ? "ok" : "next", r.when); }
  const al = (st.alerts || []).length, pl = (st.plans || []).length, na = (st.nalerts || []).length;
  if (al || pl || na) it(at(0), `Takip: ${al} fiyat alarmı, ${pl} plan, ${na} haber alarmı`, "uygulama", "now", "uygulama açıkken dakikada bir");
  L.sort((a, b) => a.time - b.time);
  const nx = L.find(x => x.state === "next" && x.time > now);
  return { L, nx, g, runsToday }; }
async function showPlan() {
  const { L, nx, g } = await buildPlan();
  const ic = { ok: "✅", now: "▶️", next: "⏳", late: "⚠️" };
  const rows = L.map(x => `${ic[x.state]} <b>${x.time > t0TR() + 60e3 ? hm(x.time) : "Gün boyu"}</b> · ${esc(x.title)} <span class="sub">(${x.who === "sunucu" ? "sunucuda, uygulama kapalıyken de" : "uygulamada"}${x.note ? " · " + esc(x.note) : ""})</span>`).join("<br>");
  K.add("a", `🗓️ <b>Bugünkü çalışma planım${nm()}</b> <span class="sub">(Türkiye saati, ${hm(Date.now())})</span><br>${rows}<br>${nx ? `Sıradaki: <b>${hm(nx.time)}</b> ${esc(nx.title)}.<br>` : ""}<span class="sub">${g ? `Sunucu günlüğü ${PA.ago(g.asOf)} güncellendi.` : "Sunucu günlüğü henüz oluşmadı (ilk saatlik turda gelir)."} Uygulama tamamen kapalıyken telefona bildirimler ntfy uygulamasından gelir; ayrıntıyı açınca anlatırım.</span>
    <br>${act("Sen yokken neler oldu?", "away:1")} ${act("Yaptıklarım", "did:1")} ${act("Uygulama bakımı", "opt:1")}`);
  log("Çalışma planını gösterdim"); return true; }

/* ---------- sen yokken ---------- */
const prevSeen = +st.seenAt || 0;
setInterval(() => { if (!document.hidden) { st.seenAt = Date.now(); save(); } }, 60e3);
document.addEventListener("visibilitychange", () => { if (document.hidden) { st.seenAt = Date.now(); save(); } else if (st.seenAt && Date.now() - st.seenAt >= 2 * 36e5) awayCheck(st.seenAt); });
async function awayHtml(since, until = Date.now()) {
  const g = await gece(true); if (!g) return null;
  const s = since / 1000, u = until / 1000, H = (g.h || []).filter(x => x.t >= s - 1800 && x.t <= u), EV = (g.ev || []).filter(e => e.t >= s && e.t <= u);
  const hrs = (until - since) / 36e5, a = H[0], z = H[H.length - 1], o = [], did = [];
  if (a && z && a !== z) o.push("Fiyatlar: " + ["BTC", "ETH", "SOL", "HYPE"].filter(c => a.px[c] && z.px[c]).map(c => `${c} <b>${pc((z.px[c] / a.px[c] - 1) * 100)}</b>`).join(", ") + ".");
  if (a?.fng != null && z?.fng != null && a.fng !== z.fng) o.push(`Korku endeksi ${a.fng} → ${z.fng}.`);
  const mv = EV.filter(e => e.k === "move"); const byC = {}; mv.forEach(e => { const c = e.title.split(" ")[0]; byC[c] = e; });
  Object.values(byC).forEach(e => o.push("⚡ " + esc(e.text)));
  EV.filter(e => e.k === "fng").forEach(e => o.push("🌡️ " + esc(e.text)));
  const nw = EV.filter(e => e.k === "news").sort((x, y) => y.sev - x.sev || y.t - x.t).slice(0, 4);
  nw.forEach(e => { const t = PA.trT ? PA.trT(e.title, 180) : e.title; o.push(`📰 ${e.url ? `<a href="${esc(PA.safeUrl ? PA.safeUrl(e.url) : e.url)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t)} <span class="sub">${hm(e.t * 1000)}</span>`); });
  const runs = H.filter(x => x.t >= s).length, nn = EV.filter(e => e.k === "news").length, dg = EV.filter(e => e.k === "digest");
  const fcs = (g.fc || []).filter(f => f.t >= s && f.t <= u), sc = (g.fc || []).filter(f => f.ok != null && f.t + 86400 >= s && f.t + 86400 <= u + 3600);
  if (runs) did.push(`${runs} kez piyasayı ve haberleri taradım`);
  if (nn) did.push(`${nn} önemli haberi okuyup not aldım`);
  if (fcs.length) did.push(`${fcs.length} yön tahmini yaptım (${fcs.map(f => f.c + (f.dir > 0 ? "↑" : "↓")).join(" ")})`);
  if (sc.length) did.push(`${sc.length} eski tahminimi puanladım: ${sc.filter(f => f.ok).length} tuttu`);
  if (dg.length) did.push(dg.map(e => e.title.toLowerCase()).join(" ve ") + " bildirimini gönderdim");
  const w = g.w || {}; if (sc.length) did.push(`öğrendiklerime göre ağırlıkları güncelledim (ivme ${PA.num(w.mom || 1, 2)}, tepki ${PA.num(w.rev || 1, 2)}, korku ${PA.num(w.fng || 1, 2)})`);
  if (!o.length && !did.length) return null;
  const tt = hrs >= 24 ? PA.num(hrs / 24, 1) + " gün" : Math.round(hrs) + " saat";
  return { short: `Sen yokken (${tt}) ${o.length ? o.length + " gelişme" : "sakin geçti"}; ${did[0] || "piyasayı izledim"}.`,
    html: `🌙 <b>Sen yokken${nm()}</b> <span class="sub">(${tt}: ${esc(trIso(since).slice(5, 16).replace("T", " "))} → ${hm(until)})</span><br>${o.length ? "<b>Neler oldu?</b><br>" + o.join("<br>") : "Piyasa sakin geçti, kayda değer olay yok."}${did.length ? "<br><b>Ben ne yaptım?</b><br>• " + did.join("<br>• ") : ""}<br><span class="sub">Sunucu nöbeti saatte bir çalışır (uygulama kapalıyken de); kişisel verilerin sunucuya gitmez.</span>`,
    did }; }
async function awayCheck(since) { const r = await awayHtml(since); if (!r) return;
  st.awayDue = r.html; save();
  K.pushF?.("away:" + Math.floor(since / 6e4), "bulten", r.short, null, 3); K.badge?.();
  log("Sen yokken raporu hazırladım: " + r.short);
  try { const m = st.mem = Array.isArray(st.mem) ? st.mem : []; m.push({ t: "Cyra (sen yokken): " + r.short.slice(0, 180), at: Date.now(), auto: 1 }); if (m.length > 1000) m.splice(0, m.length - 1000); save(); } catch { } }
K.OPENF.push(() => setTimeout(() => { if (st.awayDue) { const h = st.awayDue; st.awayDue = ""; save(); K.add("a", h); } }, 1600));
if (prevSeen && Date.now() - prevSeen >= 2 * 36e5) setTimeout(() => awayCheck(prevSeen), 7000);
st.seenAt = Date.now(); save();

/* ---------- yaptıklarım ---------- */
async function didReport() { const g = await gece(), day = Date.now() - 864e5, mine = st.plog.filter(x => x.t >= day).slice(-12);
  const D = g?.did || {}, H = (g?.h || []).filter(x => x.t * 1000 >= day);
  K.add("a", `📋 <b>Son 24 saatte yaptıklarım${nm()}</b><br><b>Sunucuda (uygulama kapalıyken de):</b> ${H.length} tarama turu${g ? `; toplamda ${D.runs || 0} tur, ${D.news || 0} önemli haber, ${D.fc || 0} tahmin (${D.hit || 0} doğru), ${D.push || 0} bildirim` : " (günlük henüz yok)"}.
    <br><b>Uygulamada:</b><br>${mine.length ? mine.map(x => `• ${hm(x.t)} ${esc(x.w)}`).join("<br>") : "• Bu cihazda son 24 saatte kayıtlı iş yok."}`); return true; }

/* ---------- uygulama bakımı / optimizasyon ---------- */
const LT = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) { LT.push([performance.now(), e.duration]); if (LT.length > 300) LT.shift(); } }).observe({ type: "longtask", buffered: true }); } catch { }
const JUNK = /^(pa-coinimg|pa-tr$|pa-logo-miss|pa-i18n|pa-mt-hist|pa-rialto-lb|pa-gn-bg|portfoy-asistani-live$)/;
function lsSize() { let tot = 0, junk = 0; const big = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), n = (localStorage.getItem(k) || "").length * 2; tot += n; if (JUNK.test(k)) junk += n; big.push([k, n]); } } catch { } big.sort((a, b) => b[1] - a[1]); return { tot, junk, big: big.slice(0, 4) }; }
const kb = n => n > 1048576 ? PA.num(n / 1048576, 1) + " MB" : Math.round(n / 1024) + " KB";
async function optimize() {
  const s = lsSize(), t1 = performance.now(), lt = LT.filter(x => t1 - x[0] < 60e3), busy = lt.reduce((a, x) => a + x[1], 0), worst = lt.reduce((a, x) => Math.max(a, x[1]), 0);
  const tips = [], acts = [];
  if (s.junk > 300 * 1024) { tips.push(`Yeniden indirilebilen önbellek ${kb(s.junk)} yer kaplıyor.`); acts.push(act("Önbelleği temizle", "optfix:junk")); }
  if (busy > 3000) tips.push(`Son 1 dakikada sayfa ${PA.num(busy / 1000, 1)} sn meşgul kaldı (en uzun ${Math.round(worst)} ms). Açık sekmedeki canlı akışlar yoruyor olabilir; ağır sekmeleri (Canlı akış, Opsiyon, Hyperliquid) kullanmadığında Panel'e dön.`);
  if (st.anim !== false) acts.push(act("Canlı avatarı kapat", "optfix:anim"));
  if ((st.proMax ?? 6) > 3) acts.push(act("Kendiliğinden yorumları azalt", "optfix:pro"));
  if (PA.S?.settings?.mode !== "sade") acts.push(act("Sade moda geç", "optfix:sade"));
  K.add("a", `🛠️ <b>Uygulama bakımı${nm()}</b><br>Depolama: ${kb(s.tot)} (en büyük: ${s.big.map(b => esc(b[0]) + " " + kb(b[1])).join(", ")}).<br>Son 1 dk: ${lt.length} uzun görev, toplam ${PA.num(busy / 1000, 1)} sn${busy < 1500 ? " — gayet iyi." : "."}
    ${tips.length ? "<br>" + tips.map(x => "• " + esc(x)).join("<br>") : "<br>Belirgin bir sorun görmedim."}<br>${acts.join(" ")}
    <br><span class="sub">Ayarları ben değiştirebilirim; kod değişikliği (yeni özellik, hata düzeltme) uygulama içinden yapılamaz. “geliştirme isteği: …” dersen not alırım, listeyi geliştiricine (Claude Code) iletirsin.</span>`);
  log(`Uygulama bakımı yaptım: depolama ${kb(s.tot)}, son 1 dk ${PA.num(busy / 1000, 1)} sn meşgul`); return true; }
K.ACTS.optfix = v => {
  if (v === "junk") { let n = 0; try { Object.keys(localStorage).filter(k => JUNK.test(k)).forEach(k => { localStorage.removeItem(k); n++; }); } catch { } K.add("a", `🧹 ${n} önbellek kaydını sildim; gerektikçe yeniden indirilir.`); log("Önbelleği temizledim (" + n + " kayıt)"); }
  else if (v === "anim") { st.anim = false; save(); K.add("a", "Canlı avatar animasyonunu kapattım."); log("Canlı avatarı kapattım (performans)"); }
  else if (v === "pro") { st.proMax = 3; save(); K.add("a", "Kendiliğinden yorumları günde en çok 3'e indirdim."); log("Kendiliğinden yorum sınırını 3 yaptım"); }
  else if (v === "sade") { try { const b = document.createElement("button"); b.dataset.setmode = "sade"; b.hidden = true; document.body.appendChild(b); b.click(); b.remove(); } catch { } K.add("a", "Sade moda geçtim (Ayarlar → Görünüm'den geri alabilirsin)."); log("Sade moda geçtim"); }
  try { const m = st.mem = Array.isArray(st.mem) ? st.mem : []; m.push({ t: "Uygulama ayarı (Cyra yaptı): " + ({ junk: "önbellek temizlendi", anim: "canlı avatar kapatıldı", pro: "kendiliğinden yorum sınırı 3", sade: "Sade moda geçildi" }[v] || v), at: Date.now(), auto: 1 }); save(); } catch { } };
K.ACTS.away = async () => { const r = await awayHtml(prevSeen && Date.now() - prevSeen > 36e5 ? prevSeen : Date.now() - 12 * 36e5); K.add("a", r ? r.html : "Son saatlerde sunucu günlüğünde kayda değer bir şey yok (ya da günlük henüz oluşmadı)."); };
K.ACTS.did = () => didReport(); K.ACTS.opt = () => optimize(); K.ACTS.plan = () => showPlan();
/* Cyra'nın kendi geliştirme önerileri (v366): gerçek durumdan çıkarılır */
function ideas() { const o = []; let MD = {}; try { MD = JSON.parse(localStorage.getItem("pa-cyra-mind") || "{}"); } catch { }
  const miss = (MD.miss || []).filter(m => Date.now() - m.t < 30 * 864e5);
  if (miss.length) o.push(`Son 30 günde ${miss.length} cümleni anlayamadım ya da tahmin ettim (ör. ${miss.slice(-3).map(m => "“" + m.q.slice(0, 40) + "”").join(", ")}). Bu cümleleri kalıcı olarak öğrenmem gerekiyor.`);
  if (PA.claudeReady?.() && K.clOff?.()) o.push("Claude kredim bitti ya da sınırda; serbest soruları anlamam için kredi gerekiyor.");
  else if (!PA.claudeReady?.()) o.push("Claude anahtarı yok; karmaşık soruları anlamam için Ajanlar sekmesinden anahtar girilmeli.");
  if ("Notification" in window && Notification.permission !== "granted") o.push("Bildirim izni yok; uygulama arka plandayken sana haber veremiyorum.");
  if (!(st.hava?.loc || []).length) o.push("Hava durumu için kayıtlı yerin yok (“hava durumu <yer> ekle”).");
  if (!(st.alerts || []).length) o.push("Kurulu fiyat alarmın yok; önemli seviyeleri söylersen izlerim.");
  if (!(st.rt || st.pro?.rt || []).length) o.push("Rutin yok; örn. “rutin ekle: açılışta brifing” dersen her açılışta kendim yaparım.");
  o.push("Uygulama kapalıyken yalnızca saatlik sunucu nöbetim çalışıyor; daha sık izleme telefonda uygulama açıkken mümkün.");
  o.push("Sesli komutta telefonun yazıya dökmesi hisse kodlarını bozabiliyor; sık kullandığın kodları “X dediğimde Y anla” ile öğretebilirsin.");
  return o; }
function ownIdeas() { const I = ideas();
  return `🛠️ <b>Kendimde gördüğüm eksikler ve geliştirme önerilerim</b>${nm()}:<br>${I.map((x, i) => `${i + 1}. ${esc(x)}`).join("<br>")}` +
    (st.devq.length ? `<br><br>📝 <b>Senin not ettiğin istekler</b> (${st.devq.length}):<br>${st.devq.map((x, i) => `${i + 1}. ${esc(x.x)}`).join("<br>")}` : `<br><br><span class="sub">Yeni bir istek için “geliştirme isteği: …” yaz.</span>`) +
    `<br><span class="sub">Kendi kodumu değiştiremem; “Kopyala” ile hepsini alıp Claude Code'a verirsen geliştirilir.</span><br>${act("Hepsini kopyala", "devall:1")} <button type="button" class="btn sm cyact" data-cyq="anlama hatalarım">Anlama hatalarım</button>`; }
K.ACTS.devall = async () => { let MD = {}; try { MD = JSON.parse(localStorage.getItem("pa-cyra-mind") || "{}"); } catch { }
  const t = "Cyra geliştirme notları:\n" + ideas().map((x, i) => `${i + 1}. ${x}`).join("\n") + (st.devq.length ? "\n\nKullanıcı istekleri:\n" + st.devq.map((x, i) => `${i + 1}. ${x.x}`).join("\n") : "") + ((MD.miss || []).length ? "\n\nAnlama hataları:\n" + MD.miss.slice(-40).map(m => `- "${m.q}" → ${m.k}`).join("\n") : "");
  try { await navigator.clipboard.writeText(t); PA.toast?.("Kopyalandı"); } catch { K.add("a", `<pre class="sub" style="white-space:pre-wrap">${esc(t)}</pre>`); } };
K.ACTS.devcp = async () => { const t = st.devq.map((x, i) => `${i + 1}. ${x.x}`).join("\n"); try { await navigator.clipboard.writeText(t); K.add("a", "Geliştirme isteklerini kopyaladım; Claude Code'a yapıştırabilirsin."); } catch { K.add("a", "Kopyalayamadım; listeyi elle seçebilirsin."); } };
K.ACTS.devclr = () => { st.devq = []; save(); K.add("a", "Geliştirme istekleri listesini temizledim."); };

/* ---------- komutlar ---------- */
K.HOOKS.unshift(async (q, n) => {
  if (/^(calisma plan(in|ini|in ne|ini goster)?|planin(i goster| ne)?|bugun ne yapacaksin|programin( ne)?|gunluk planin|ajandan|bugunku planin)\b/.test(n) || /cyra(nin)? (calisma )?plani/.test(n)) return showPlan();
  if (/(sen yokken|ben yokken|ben yokken neler|ben uyurken|gece neler oldu|ben yokken ne yaptin|yokken ne oldu|neler kacirdim)/.test(n)) { await K.ACTS.away(); return true; }
  if (/^(neler yaptin|ne yaptin|yaptiklarin|yaptiklarini (goster|soyle)|bugun ne yaptin|son 24 saatte ne yaptin)/.test(n)) return didReport();
  if (/(uygulamayi |uygulama )?(optimize et|hizlandir|bakim yap|performans(ini)? (kontrol|iyilestir)|uygulama yavas|kasiyor|donuyor)/.test(n) && !/btc|eth|portfoy/.test(n)) return optimize();
  const dv = String(q).match(/^\s*(?:geliştirme|gelistirme|özellik|ozellik)\s+(?:isteği|istegi|önerisi|onerisi)\s*[:\-]\s*(.{4,500})$/i);
  if (dv) { st.devq.push({ t: Date.now(), x: dv[1].trim() }); save(); log("Geliştirme isteği not aldım");
    K.add("a", `📝 Not aldım (${st.devq.length}. istek). Uygulamanın kodunu ben değiştiremem; “geliştirme isteklerim” deyince listeyi kopyalayıp Claude Code'a verebilirsin.`); return true; }
  if (/(gelistirme|ozellik|iyilestirme|yenilik) (isteklerin|istegin|onerilerin|onerin|fikirlerin|planin)|kendini nasil gelistir|neyi gelistirelim|ne(ler)? eksik|sende ne eksik|nasil daha iyi olursun|eksiklerin ne/.test(n)) { K.add("a", ownIdeas()); return true; }
  if (/^(gelistirme isteklerim|ozellik isteklerim|gelistirme listesi|gelistirme istekleri\b)/.test(n)) { K.add("a", st.devq.length ? `📝 <b>Geliştirme isteklerin</b><br>${st.devq.map((x, i) => `${i + 1}. ${esc(x.x)} <span class="sub">${esc(trIso(x.t).slice(5, 10))}</span>`).join("<br>")}<br>${act("Kopyala", "devcp:1")} ${act("Listeyi temizle", "devclr:1")}` : "Henüz geliştirme isteği yok. “geliştirme isteği: …” diye yaz."); return true; }
  if (/(7 ?\/ ?24|uygulama kapaliyken|ben uyurken|kapaliyken de) .*(calis|takip|izle)|nobet(in)? nasil calisiyor/.test(n)) {
    const g = await gece(); K.add("a", `🌙 Uygulama açıkken her şeyi canlı izlerim. Uygulama kapalıyken telefon sayfayı durdurur; o zaman sunucudaki nöbetim devrede: <b>saatte bir</b> fiyatları, haberleri, korku endeksini tarıyor, sert hareketleri ve önemli haberleri günlüğe yazıyor, kendi tahminlerimi yapıp puanlıyor ve sabah/akşam özetini <b>ntfy</b> bildirimiyle gönderiyorum. Uygulamayı açınca “sen yokken” raporunu anlatırım.${g ? ` Son tur ${PA.ago(g.asOf)}.` : " (İlk tur bir sonraki saatlik çalışmada.)"}<br><span class="sub">Saniyelik izleme sunucuda yapılamaz (GitHub kuralları: en sık saatte bir). Kişisel verilerin (pozisyon, portföy) sunucuya gitmez; onları yalnızca uygulama açıkken izlerim.</span><br>${act("Çalışma planım", "plan:1")}`); return true; }
  return false; });
/* Claude araçları */
if (K.XT) { K.XT.tools.push(
  { name: "work_plan", description: "Cyra'nın bugünkü çalışma planı (Türkiye saati): sunucu nöbeti, brifing, seanslar, rutinler; her işin durumu.", input_schema: { type: "object", properties: {} } },
  { name: "away_report", description: "Kullanıcı uygulamada yokken (son N saat) piyasada olanlar ve Cyra'nın sunucuda yaptıkları.", input_schema: { type: "object", properties: { hours: { type: "number" } } } },
  { name: "app_maintenance", description: "Uygulama depolama/performans kontrolü ve önerilen ayar düzeltmeleri (kullanıcıya düğmeyle sunulur).", input_schema: { type: "object", properties: {} } });
  K.XT.run.work_plan = async () => { const { L } = await buildPlan(); return L.map(x => ({ saat: hm(x.time), is: x.title, nerede: x.who, durum: x.state, not: x.note })); };
  K.XT.run.away_report = async a => { const r = await awayHtml(Date.now() - (Math.min(72, +a?.hours || 12)) * 36e5); return r ? { ozet: r.short, metin: r.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 2500) } : { ozet: "kayda değer olay yok" }; };
  K.XT.run.app_maintenance = async () => { await optimize(); return { ok: true, not: "Kullanıcıya bakım raporu ve düğmeler gösterildi." }; };
  Object.assign(K.XT.stat, { work_plan: "Çalışma planıma bakıyorum", away_report: "Sen yokken olanlara bakıyorum", app_maintenance: "Uygulamayı kontrol ediyorum" }); }
K.EXTRA?.push?.(() => `<div class="mt"><b>Çalışma planı ve nöbet</b><div class="sub">Sunucu nöbeti saatte bir (uygulama kapalıyken de), “sen yokken” raporu açılışta. ${act("Planımı göster", "plan:1")} ${act("Yaptıklarım", "did:1")} ${act("Uygulama bakımı", "opt:1")}</div></div>`);
setInterval(() => { if (!document.hidden) gece(true); }, 15 * 6e4);
PA.cyraPlan = { buildPlan, showPlan, awayHtml, awayCheck, didReport, optimize, gece, log };
})();
