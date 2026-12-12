/* Cyra canlı katman (hepsi cihazda; kayıtlar yalnızca localStorage "pa-cyra"):
   1) kendiliğinden yorum (pozisyon stopa/hedefe yaklaşınca, kâr/zarar eşiği geçince; günlük sınırlı)
   2) akşam özeti (cihaz saatiyle 20:00'den sonra günde bir)
   3) işlem sonrası değerlendirme + ders (pozisyon kapanınca)
   4) "Hey Cyra" ile uyandırma (isteğe bağlı, uygulama açıkken mikrofon dinler)
   5) konuşurken/dinlerken canlanan avatar (yalnızca transform/opacity animasyonu; Ayarlar'dan kapatılır)
   Claude bağlıysa ve Cyra harcama sınırı dolmadıysa 1 ve 3'ü Claude kendi cümleleriyle söyler; değilse yerel metin. Emir vermez. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { esc } = PA, st = K.st, norm = K.norm;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fP = x => x == null || !isFinite(x) ? "—" : x >= 1000 ? PA.num(x, 0) : x >= 1 ? PA.num(x, 2) : PA.num(x, 5);
const usd = (v, d = 2) => (v >= 0 ? "+" : "−") + PA.num(Math.abs(v), d) + " $";
const pc = v => (v >= 0 ? "+" : "−") + PA.num(Math.abs(v), 1) + "%";
const dur = ms => { const m = Math.round(ms / 60e3); return m < 60 ? m + " dk" : m < 1440 ? PA.num(m / 60, 1) + " sa" : PA.num(m / 1440, 1) + " gün"; };
const localDay = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
const chip = (l, q) => `<button type="button" class="btn sm cyact" data-cyq="${esc(q)}">${esc(l)}</button>`;
for (const [k, v] of Object.entries({ pro: true, proMax: 6, eveOn: true, revOn: true, revMem: true, wake: false, anim: true })) if (st[k] == null) st[k] = v;
/* v340: kullanıcı "Hey Cyra"yı istiyor → bir kez açılır (sonra kapatırsa kapalı kalır) */
if (!st.wakeV) { st.wake = true; st.wakeV = 1; try { K.save(); } catch { } }
/* v349: Android'de sürekli mikrofon dinlemesi telefonun ses odağını alıp YouTube/Spotify müziğini durduruyor → bir kez kapatılır; kullanıcı isterse yeniden açar (ayarda uyarı var) */
if (st.wakeV < 2) { st.wake = false; st.wakeV = 2; try { K.save(); } catch { } }
st.lessons = Array.isArray(st.lessons) ? st.lessons.slice(-50) : []; st.proSeen = st.proSeen && typeof st.proSeen === "object" ? st.proSeen : {};
const claudeOk = () => !!PA.claudeReady?.() && !K.clOff?.() && !K.overB?.() && !K.autoOff?.();   /* v432: kredi planı tasarruf modunda kendiliğinden yorum yerel */
const ring = () => { try { K.root.classList.add("cyring"); setTimeout(() => K.root.classList.remove("cyring"), 9000); } catch { } };
const say = (t, priv = true) => { try { if (PA.cyraAudioOk?.() && st.voice !== "kapali" && st.sayAll !== false && !document.hidden) PA.cyraSay?.([{ t, p: priv }]); } catch { } };
/* bildirim metni kilit ekranında görünür: sayı/kişisel ayrıntı yazılmaz */
const tell = (key, title, html, plain, note, speak = true) => { K.add("a", html); ring(); try { if (!K.isOpen() || document.hidden) PA.notify?.("cyra-" + key, "Cyra · " + title, note || title, 0); } catch { } if (speak) say(plain); };
const acct = () => PA.hlAcct?.st || null;
async function ask(system, user, props) { const u0 = PA.usage?.usd || 0;
  try { const { data } = await PA.claudeJSON({ effort: "low", system, user, schema: { type: "object", additionalProperties: false, required: Object.keys(props), properties: props } }); return data; }
  catch { return null; } finally { try { K.addSpend?.(Math.max(0, (PA.usage?.usd || 0) - u0)); } catch { } } }
const PERS = () => `Sen Cyra'sın: kullanıcının Cybernetic kripto uygulamasının içindeki samimi, sıcak, yerinde esprili ama para konusunda ciddi ve analitik arkadaşı. Birinci tekil şahısla, sade Türkçe konuş; metin sesli okunacak: markdown, madde işareti, emoji yığını yok.${st.name ? " Kullanıcının adı " + st.name + "; adıyla hitap edebilirsin." : ""} Emir veremezsin; kesin al/sat deme, riskleri ve seçenekleri söyle. Kullanıcı zarardaysa önce sakinleştir, suçlama.`;

/* ================= 1) KENDİLİĞİNDEN YORUM ================= */
const proLeft = () => { const d = localDay(); if (!st.proLog || st.proLog.d !== d) st.proLog = { d, n: 0 }; return st.proMax - st.proLog.n; };
const seen = (k, h) => { const t = st.proSeen[k]; if (t && Date.now() - t < h * 36e5) return true; st.proSeen[k] = Date.now(); const cut = Date.now() - 3 * 864e5; for (const x in st.proSeen) if (st.proSeen[x] < cut) delete st.proSeen[x]; K.save(); return false; };
async function comment(key, title, facts, fallback, note) {
  if (!st.pro || proLeft() <= 0) return; st.proLog.n++; K.save();
  let txt = fallback, by = "";
  if (claudeOk()) { const d = await ask(PERS() + " Şimdi kullanıcıya SEN KENDİLİĞİNDEN, sormadan, 1–3 kısa cümlelik bir yorum yapıyorsun: durumu söyle, ne anlama geldiğini açıkla, gerekiyorsa düşünmesi gereken tek bir şeyi öner.", facts, { text: { type: "string" } }); if (d?.text) { txt = d.text; by = `<div class="sub cysm">Claude ile · kendiliğinden</div>`; } }
  tell(key, title, `💬 ${esc(txt)}${by}`, txt, note);
}
const tpslOf = (p, orders) => { const o = (orders || []).filter(x => x.coin === p.coin && x.isTrigger && x.reduceOnly), dir = p.szi > 0 ? 1 : -1;
  const tps = o.filter(x => /take profit/i.test(x.orderType || "")).map(x => +x.triggerPx).sort((a, b) => dir * (a - b));
  const sls = o.filter(x => /stop/i.test(x.orderType || "")).map(x => +x.triggerPx).sort((a, b) => dir * (b - a)); return { tp: tps[0] || null, sl: sls[0] || null }; };
async function proCheck() {
  const S = acct(); if (!st.pro || !S?.positions?.length || proLeft() <= 0) return; const eq = +S.eq || 0;
  for (const p of S.positions) { if (!p.szi) continue; const dir = p.szi > 0 ? 1 : -1, side = dir > 0 ? "long" : "short";
    let px = null; try { px = (await K.price(p.coin))?.px; } catch { } if (!px) continue;
    const { tp, sl } = tpslOf(p, S.orders), up = +p.upnl || 0, sz = Math.abs(p.szi), id = p.coin + ":" + side + ":" + PA.num(p.entry, 6);
    const base = `${p.coin} ${side} · giriş ${fP(p.entry)} · şimdi ${fP(px)} · büyüklük ~${PA.num(sz * px, 0)} $ · kâr/zarar ${usd(up)}${eq ? " (hesabın %" + PA.num(up / eq * 100, 1) + "'i)" : ""}${sl ? " · stop " + fP(sl) : " · stop yok"}${tp ? " · hedef " + fP(tp) : ""}${p.liq ? " · likidasyon " + fP(p.liq) : ""}.`;
    if (sl) { const left = dir * (px - sl) / px * 100, total = Math.abs(p.entry - sl) / p.entry * 100;
      if (left > 0 && (left < 0.8 || (total > 0 && left < total * 0.25)) && !seen("sl:" + id + ":" + sl, 12)) {
        const loss = dir * (sl - p.entry) * sz; await comment("sl-" + p.coin, p.coin + " stopa yaklaştı", `Durum: ${p.coin} ${side} pozisyonu stopa çok yakın (stopa %${PA.num(left, 2)} kaldı; stop olursa yaklaşık ${usd(loss)}). ${base}`,
          `${p.coin} ${side} pozisyonun stopa yaklaştı${nm()}: %${PA.num(left, 2)} kaldı, stop olursa yaklaşık ${usd(loss)}. Stop zaten planın parçası; telaşla stopu uzaklaştırma, karar planına göre olsun.`, `${p.coin} pozisyonun stop seviyesine yaklaştı`); return; } }
    if (tp) { const left = dir * (tp - px) / px * 100;
      if (left > 0 && left < 0.6 && !seen("tp:" + id + ":" + tp, 12)) { const gain = dir * (tp - p.entry) * sz;
        await comment("tp-" + p.coin, p.coin + " hedefe yaklaştı", `Durum: ${p.coin} ${side} hedefe çok yakın (hedefe %${PA.num(left, 2)}; hedef dolarsa yaklaşık ${usd(gain)}). ${base}`,
          `Güzel haber${nm()}: ${p.coin} ${side} hedefe %${PA.num(left, 2)} uzakta, dolarsa yaklaşık ${usd(gain)}. Kalanı için stopu girişe çekmeyi düşünebilirsin.`, `${p.coin} pozisyonun hedefe yaklaştı`); return; } }
    if (eq > 0) { const r = up / eq * 100; for (const th of [10, 5, 2]) { if (Math.abs(r) >= th) { if (!seen("pnl:" + id + ":" + (r > 0 ? "+" : "-") + th, 24)) {
          await comment("pnl-" + p.coin, p.coin + (r > 0 ? " kârda" : " zararda"), `Durum: ${p.coin} ${side} pozisyonu hesabın %${PA.num(Math.abs(r), 1)}'i kadar ${r > 0 ? "kârda" : "zararda"} (eşik %${th} geçildi). ${base}`,
            r > 0 ? `${p.coin} ${side} hesabının %${PA.num(r, 1)}'i kadar kârda${nm()}. ${sl && dir * (sl - p.entry) >= 0 ? "Stop zaten kâr bölgesinde, güzel." : "Kârın bir kısmını korumak için stopu girişe çekmeyi düşünebilirsin."}`
              : `${p.coin} ${side} hesabının %${PA.num(-r, 1)}'i kadar zararda${nm()}. ${sl ? "Stopun yerinde; planın ne diyorsa ona sadık kal." : "Stop yok; zararın nerede duracağını şimdi belirlemek iyi olur."}`, `${p.coin} pozisyonunda önemli kâr/zarar değişimi`); return; } break; } } }
  } }

/* ================= 3) İŞLEM SONRASI DEĞERLENDİRME ================= */
const tripsNow = async (force) => { try { return (await PA.cyraMind?.getTr?.(force ? 0 : 5 * 60e3, force ? 20000 : 8000)) || PA.hlHist?.trips || []; } catch { return PA.hlHist?.trips || []; } };
function observe(t, T) {
  const o = [], closed = T.filter(x => x.t1 && x !== t), W = closed.filter(x => x.net > 0), L = closed.filter(x => x.net <= 0);
  const avg = a => a.length ? a.reduce((s, x) => s + (x.t1 - x.t0), 0) / a.length : 0, aw = avg(W), d = t.t1 - t.t0, gross = Math.abs(t.pnl || 0);
  if (t.liq) o.push({ k: "liq", s: "Pozisyon likide oldu: stop olmadan ya da çok yüksek kaldıraçla girilmiş." });
  const prev = closed.filter(x => x.t1 <= t.t0 && t.t0 - x.t1 < 60 * 60e3).sort((a, b) => b.t1 - a.t1)[0];
  if (prev && prev.net < 0) o.push({ k: "rev", s: `Bu işleme önceki zararlı işlemden (${prev.coin}, ${usd(prev.net)}) ${dur(t.t0 - prev.t1)} sonra girildi; zararı hemen çıkarma isteği olabilir.` });
  if (t.net < 0 && aw && d > aw * 2) o.push({ k: "hold", s: `Zararlı işlem ${dur(d)} açık kaldı; kazandıranlarını ortalama ${dur(aw)} tutuyorsun. Kaybedeni uzun tutma eğilimi olabilir.` });
  if (t.net > 0 && aw && d < aw * 0.3 && W.length >= 5) o.push({ k: "early", s: `Kârlı işlemi ${dur(d)} içinde kapattın; kazananlarını genelde ${dur(aw)} tutuyorsun. Erken kâr almış olabilirsin.` });
  if (gross > 0 && (t.fee || 0) > gross * 0.3) o.push({ k: "fee", s: `Ücretler (${PA.num(t.fee, 2)} $) brüt kâr/zararın %${PA.num(t.fee / gross * 100, 0)}'i kadar; küçük hedefli işlemlerde ücret çok yiyor.` });
  if ((t.fsum || 0) < 0 && gross > 0 && -t.fsum > gross * 0.2) o.push({ k: "fund", s: `Fonlama ödemesi (${PA.num(-t.fsum, 2)} $) belirgin; uzun tutulan işlemlerde fonlama yönüne dikkat.` });
  const sameCoin = closed.filter(x => x.coin === t.coin); if (sameCoin.length >= 5) { const wr = sameCoin.filter(x => x.net > 0).length / sameCoin.length; if (wr < 0.35) o.push({ k: "coin", s: `${t.coin}'de son işlemlerinin yalnızca %${PA.num(wr * 100, 0)}'i kârlı; bu coin sana pek yaramıyor gibi.` }); }
  return o; }
const LESSON = { liq: "Her işleme girmeden stop koy; likidasyon stop değildir.", rev: "Zararlı bir işlemden sonra en az bir saat yeni işleme girme.", hold: "Stop seviyeni girişte belirle ve zarardaki işlemi umutla uzatma.", early: "Kâr alırken planındaki hedefe bağlı kal; erken çıkmak istersen yarısını al, stopu girişe çek.", fee: "Hedef mesafesi ücretlerin en az birkaç katı olmayan işlemlerden kaçın.", fund: "Uzun tutacağın işlemde fonlama yönünü girmeden kontrol et.", coin: "Sana yaramayan coinlerde işlem büyüklüğünü küçült ya da ara ver." };
async function review(t, auto) {
  const T = await tripsNow(false), o = observe(t, T), side = t.side > 0 ? "long" : "short", win = t.net > 0;
  const facts = `Kapanan işlem: ${t.coin} ${side}, giriş ortalaması ${fP(t.entry)}${t.exit ? ", çıkış ortalaması " + fP(t.exit) : ""}, süre ${dur(t.t1 - t.t0)}, brüt ${usd(t.pnl || 0)}, ücret ${PA.num(t.fee || 0, 2)} $, fonlama ${usd(t.fsum || 0)}, net ${usd(t.net)}${t.liq ? ", LİKİDASYON" : ""}. Benim gözlemlerim: ${o.map(x => x.s).join(" ") || "belirgin hata yok"}. Daha önce çıkardığımız dersler: ${st.lessons.slice(-5).map(x => x.txt).join(" | ") || "yok"}.`;
  let rv = `${t.coin} ${side} işlemi kapandı${nm()}: net ${usd(t.net)} (${dur(t.t1 - t.t0)}). ${win ? "Tebrikler!" : "Zarar oyunun parçası; önemli olan ondan ne öğrendiğimiz."} ${o.slice(0, 2).map(x => x.s).join(" ")}`.trim(),
    lesson = o.length ? LESSON[o[0].k] : win ? "" : "Her işlemde riski girişten önce belirle ve ona sadık kal.", by = "";
  if (claudeOk()) { const d = await ask(PERS() + " Kullanıcının az önce kapanan işlemini kısa ve dürüst değerlendir (2–4 cümle): ne iyi gitti, ne kötü gitti. Sonra bu işlemden çıkan, uygulanabilir TEK bir dersi tek cümleyle yaz (ders yoksa boş bırak). Önceki derslerden biri tekrar çiğnendiyse bunu nazikçe belirt.", facts, { review: { type: "string" }, lesson: { type: "string" } });
    if (d?.review) { rv = d.review; lesson = (d.lesson || "").trim(); by = `<div class="sub cysm">Claude ile değerlendirildi</div>`; } }
  if (lesson && !st.lessons.some(x => norm(x.txt) === norm(lesson))) { st.lessons.push({ t: Date.now(), coin: t.coin, net: Math.round(t.net * 100) / 100, txt: lesson }); st.lessons = st.lessons.slice(-50);
    if (st.revMem && Array.isArray(st.mem) && !st.mem.some(m => norm(m.t).includes(norm(lesson)))) { st.mem.push({ t: "İşlem dersi: " + lesson, at: Date.now() }); st.mem = st.mem.slice(-300); } }
  st.seenTrip = Math.max(st.seenTrip || 0, t.t1); K.save();
  tell("rev-" + t.coin, "işlem değerlendirmesi", `📋 <b>İşlem değerlendirmesi · ${esc(t.coin)} ${side}</b> <span class="${win ? "good" : "bad"}">${usd(t.net)}</span><br>${esc(rv)}${lesson ? `<br><span class="sub">Ders: ${esc(lesson)}</span>` : ""}${by} ${chip("Derslerim", "derslerim")}`,
    rv + (lesson ? " Ders: " + lesson : ""), `${t.coin} işlemin kapandı; değerlendirmem hazır`, auto !== false);
}
let lastSet = null;
async function closeWatch() { const S = acct(); if (!S || !st.revOn) return; const cur = new Set((S.positions || []).filter(p => p.szi).map(p => p.coin));
  if (lastSet == null) { lastSet = cur; if (!st.seenTrip) { st.seenTrip = Date.now(); K.save(); } return; }
  const gone = [...lastSet].filter(c => !cur.has(c)); lastSet = cur; if (!gone.length) return;
  await sleep(20000); const T = await tripsNow(true);
  for (const c of gone) { const t = T.filter(x => x.coin === c && x.t1 && x.t1 > (st.seenTrip || 0) && Date.now() - x.t1 < 3 * 36e5).sort((a, b) => b.t1 - a.t1)[0]; if (t) await review(t, true); } }

/* ================= 2) AKŞAM ÖZETİ ================= */
async function evening(speak) {
  const o = [], plain = [], D = 864e5, now = Date.now();
  o.push(`🌙 <b>Akşam özeti</b>${nm()}. Günü senin için toparladım:`); plain.push(`Akşam özeti${st.name ? ", " + st.name : ""}. Günü senin için toparladım.`);
  try { const [b, e] = await Promise.all([K.price("BTC"), K.price("ETH")]); if (b?.px) { const s = `Piyasa: BTC ${fP(b.px)} $ (24 sa ${pc(b.ch || 0)})${e?.px ? `, ETH ${fP(e.px)} $ (${pc(e.ch || 0)})` : ""}.`; o.push("• " + s); plain.push(s); } } catch { }
  const T = await tripsNow(false), today = T.filter(x => x.t1 && now - x.t1 < D);
  if (today.length) { const net = today.reduce((s, x) => s + x.net, 0), w = today.filter(x => x.net > 0).length, best = today.slice().sort((a, b) => b.net - a.net)[0], worst = today.slice().sort((a, b) => a.net - b.net)[0];
    const s = `İşlemlerin (son 24 sa): ${today.length} kapanan, ${w} kârlı, net ${usd(net)}${today.length > 1 ? `; en iyisi ${best.coin} ${usd(best.net)}, en kötüsü ${worst.coin} ${usd(worst.net)}` : ""}.`; o.push("• " + s); plain.push(s);
    if (today.length >= 5) { const s2 = `Bugün epey işlem yaptın; yorgunlukla alınan kararlar pahalıya patlayabilir, yarın daha seçici olalım mı?`; o.push("• " + s2); plain.push(s2); } }
  else { o.push("• Son 24 saatte kapanan işlemin yok."); plain.push("Son 24 saatte kapanan işlemin yok."); }
  const S = acct(); if (S?.positions?.length) { const up = S.positions.reduce((s, p) => s + (+p.upnl || 0), 0), ns = S.positions.filter(p => !tpslOf(p, S.orders).sl).map(p => p.coin);
    const s = `Açık pozisyonlar: ${S.positions.length} (${S.positions.map(p => p.coin + " " + (p.szi > 0 ? "long" : "short")).join(", ")}), toplam ${usd(up)}${ns.length ? `; stopsuz: ${ns.join(", ")}` : ""}.`; o.push("• " + s); plain.push(s);
    if (ns.length) { const s2 = "Gece stopsuz pozisyonla uyumak riskli; yatmadan stop koymanı öneririm."; o.push("• " + s2); plain.push(s2); } }
  const L = st.lessons.filter(x => now - x.t < D); if (L.length) { const s = `Bugünün dersi: ${L.at(-1).txt}`; o.push("• " + esc(s)); plain.push(s); }
  const al = (st.alerts || []).length, na = (st.nalerts || []).length, pl = (st.plans || []).length; if (al + na + pl) { const s = `Nöbetteyim: ${al} fiyat alarmı, ${na} haber alarmı, ${pl} plan.`; o.push("• " + s); plain.push(s); }
  const dk = new Date(now).toISOString().slice(0, 10), q = Object.values(st.days || {}).sort((a, b) => b.t - a.t)[0]; if (q?.q?.length && now - q.t < D) { const s = `Bugün benimle ${q.q.length} kez konuştun.`; o.push("• " + s); plain.push(s); }
  try { const tm = new Date(now + D).toISOString().slice(0, 10), ev = (PA.M?.intel?.events || []).filter(e => String(e.date || "").startsWith(tm)).slice(0, 3);
    if (ev.length) { const s = `Yarının takvimi (UTC): ${ev.map(e => e.title).join("; ")}.`; o.push("• " + esc(s)); plain.push(s); } } catch { }
  void dk; o.push(`İyi geceler${nm()}; bir şey olursa buradayım. ${chip("Derslerim", "derslerim")}`); plain.push("İyi geceler; bir şey olursa buradayım.");
  K.add("a", o.join("<br>")); if (speak) say(plain.join(" "));
}

/* ================= 4) "HEY CYRA" UYANDIRMA ================= */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let wr = null, wOn = false, wFail = 0, wPause = false, wUntil = 0;
const W = { heard: [], err: "", starts: 0, last: 0, perm: "?" };
/* telefonun yazıya döktüğü olası biçimler: güçlü adlar tek başına, belirsizler yalnızca "hey" ile */
/* v341: yalnızca açık "Hey Cyra" ile uyanır. Önde mutlaka "hey/hay/hei/hej" olmalı (tek başına ad, "ey/ay/he" ya da sıradan kelimeler uyandırmaz),
   yalnızca kesinleşmiş (son) sonuçta, yalnızca en olası 1-2 yazımda. Yakın yazım: yalnızca "hey" + adın 1 harf farklı hali (Ceyra, Kyra, Sahra…). */
const STRONG = "cyra|sayra|saira|sayira|seyra|saera|seira|cayra|ceyra|ciyra|saiyra";
const WAKE = new RegExp(`(?:^|\\s)(?:hey|hay|hei|hej)\\s*(?:${STRONG})\\b[\\s,.!?]*(.*)$`);
const ROOTS = ["cyra", "sayra", "seyra", "saira"], HEYS = new Set(["hey", "hay", "hei", "hej"]);
/* gerçek ad ya da sık kelime olan yakın yazımlar asla uyandırmaz */
const DENY = new Set(["sara", "sera", "sira", "kira", "kayra", "zara", "zehra", "saray", "seyri", "sayi", "sayin", "saygi", "cira", "dayi", "para", "kara"]);
const lev = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
const near = w => w.length >= 4 && w.length <= 6 && !DENY.has(w) && ROOTS.some(r => lev(w, r) <= 1);
function wakeHit(t, strict) { const n = norm(t), m = n.match(WAKE); if (m) return { cmd: (m[1] || "").trim() }; if (strict) return null; const w = n.split(" ");
  for (let i = 0; i < w.length; i++) { if (HEYS.has(w[i]) && w[i + 1] && near(w[i + 1])) return { cmd: w.slice(i + 2).join(" ") };
    const g = w[i].match(/^(hey|hay)(.{4,6})$/); if (g && near(g[2])) return { cmd: w.slice(i + 1).join(" ") }; }
  return null; }
const NAMES = new RegExp(`^.*?(?:hey|hay|hei|hej)\\s*(?:${STRONG})[\\s,.!?]*`, "i");
navigator.permissions?.query?.({ name: "microphone" }).then(p => { W.perm = p.state; p.onchange = () => { W.perm = p.state; }; }).catch(() => { });
K.wakeStop = () => { if (wr) { try { wr.onend = null; wr.onresult = null; wr.abort(); } catch { } } wr = null; wOn = false; };
function fire(raw, cmd) { K.wakeStop(); wFail = 0; try { navigator.vibrate?.([20, 40, 20]); } catch { } if (!K.isOpen()) K.open(true);
  if (cmd && cmd.length > 2) { const tail = NAMES.test(String(raw)) ? (String(raw).replace(NAMES, "") || cmd) : cmd; if (K.inp) { K.inp.value = tail; const f = K.root.querySelector(".cyin"); f?.requestSubmit ? f.requestSubmit() : f?.dispatchEvent(new Event("submit", { cancelable: true })); } }
  else { K.add("a", `Buradayım${nm()}, dinliyorum…`); setTimeout(() => K.listen?.(), 300); } }
function wakeStart(gesture) {
  if (!SR || !st.wake || !PA.cyraAudioOk?.() || wOn || document.hidden || (PA.cyraAnySpeaking || PA.cyraSpeaking)?.() || K.listening?.() || (wPause && !gesture) || Date.now() < wUntil) return;
  try { const r = new SR(); wr = r; r.lang = "tr-TR"; r.continuous = true; r.interimResults = true; r.maxAlternatives = 2; wOn = true; W.starts++; W.last = Date.now();
    r.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) { const res = e.results[i]; if (!res.isFinal) continue; /* ara sonuçlarla asla uyanmaz */
        const alts = [...res].slice(0, 2).map(a => String(a.transcript || "")); if (alts[0] && /\b(hey|hay|hei|hej)/i.test(norm(alts[0]))) { W.heard.unshift(alts[0].slice(0, 80)); W.heard = W.heard.slice(0, 6); }
        for (let j = 0; j < alts.length; j++) { const m = wakeHit(alts[j], j > 0); if (m) return fire(alts[j], m.cmd); } } };
    r.onerror = e => { W.err = e.error + " · " + trIso().slice(11, 19) + " UTC+3";
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { wOn = false;
        if (W.perm === "denied") { st.wake = false; st.wakeOff = { t: Date.now(), why: "mikrofon izni kapalı" }; K.save(); K.add("a", `<span class="sub">“Hey Cyra” için mikrofon izni kapalı; özelliği kapattım. Telefonun ayarlarından tarayıcıya (ya da ana ekrana eklediğin uygulamaya) mikrofon izni verip Ayarlar → Cyra'dan yeniden açabilirsin.</span>`); K.drawSet?.(); }
        else wPause = true; /* izin var ama telefon arka arkaya açmaya izin vermedi: ilk dokunuşta yeniden başlar */ }
      else if (e.error !== "no-speech" && e.error !== "aborted") { wFail++; if (wFail >= 4) wUntil = Date.now() + Math.min(60e3, 5e3 * wFail); } };
    r.onend = () => { wOn = false; wr = null; };
    r.start();
  } catch (x) { wOn = false; wr = null; wFail++; W.err = String(x?.name || x).slice(0, 40); } }
/* telefon izin vermediyse ekrana ilk dokunuşta yeniden başlat (dokunuş = kullanıcı hareketi) */
document.addEventListener("pointerdown", () => { if (st.wake && PA.cyraAudioOk?.() && (wPause || !wOn)) { wPause = false; wUntil = 0; setTimeout(() => wakeStart(true), 50); } }, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) K.wakeStop(); });
setInterval(() => { if (wOn && (!st.wake || (PA.cyraAnySpeaking || PA.cyraSpeaking)?.())) { K.wakeStop(); return; } if (st.wake && !wOn) wakeStart(); }, 1500);
setInterval(() => { if (wFail) wFail = Math.max(0, wFail - 1); }, 60e3);
function wakeDiag() {
  const o = [`🎙 <b>“Hey Cyra” durumu${nm()}</b>`];
  o.push(`• Ayar: ${st.wake ? "<b>açık</b>" : "<b class='bad'>kapalı</b>"} ${st.wake ? "" : act0("Şimdi aç", "wakeon")}`);
  if (!st.wake && st.wakeOff?.t) o.push(`• Son kapanma: ${esc(st.wakeOff.why)} · ${new Date(st.wakeOff.t).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })} (UTC+3)`);
  o.push(`• Tarayıcı desteği: ${SR ? "var" : "<b class='bad'>yok</b> (bu tarayıcı konuşma tanımayı desteklemiyor; Android'de Chrome kullan. iPhone'da ana ekrana eklenen uygulamada çalışmayabilir)"}`);
  o.push(`• Mikrofon izni: ${{ granted: "verilmiş", denied: "<b class='bad'>reddedilmiş</b>", prompt: "henüz sorulmadı" }[W.perm] || "bilinmiyor"}`);
  o.push(`• Şu an dinliyor mu: ${wOn ? "<b>evet</b>" : wPause ? "duraklatıldı (ekrana bir kez dokun, yeniden başlar)" : "hayır"} · ${W.starts} kez başlatıldı`);
  if (W.err) o.push(`• Son hata: ${esc(W.err)}`);
  o.push(W.heard.length ? `• “Hey” ile başlayan son duyduklarım (yalnızca bellekte, hiçbir yere kaydedilmez): ${W.heard.map(x => "“" + esc(x) + "”").join(", ")}` : "• Henüz “hey” ile başlayan bir şey duymadım. Başka konuşmaları hiç tutmam.");
  o.push(`<span class="sub">İpucu: “Hey Cyra” dedikten sonra yarım saniye durup komutu söyle ya da tek cümlede “Hey Cyra, BTC fiyatı” de. Duyduklarım listesinde adım farklı yazılıyorsa (ör. “Sayra”, “Kayra”) bana yaz, onu da ekleyeyim. Uygulama açık ve ekran açıkken dinlerim; telefon kilitliyken ya da başka uygulamadayken dinleyemem.</span>`);
  K.add("a", o.join("<br>")); return true; }
const act0 = (l, v) => `<button type="button" class="btn sm cyact" data-cya="${v}:1">${esc(l)}</button>`;
K.ACTS.wakeon = () => { st.wake = true; wPause = false; wUntil = 0; wFail = 0; K.save(); K.drawSet?.(); wakeStart(true); K.add("a", `Açtım${nm()}: şimdi “Hey Cyra” diyebilirsin. Yalnızca “Hey Cyra” ile uyanırım; başka hiçbir şeye tepki vermem, duyduklarımı kaydetmem.`); };
PA.cyraWake = { diag: () => ({ ...W, on: wOn, pause: wPause, wake: st.wake, sr: !!SR }), WAKE };

/* ================= 5) CANLANAN AVATAR ================= */
const AN = { s: "" };
const wave = () => `<span class="cywave" aria-hidden="true"><i></i><i></i><i></i></span>`;
function animTick() { const R = K.root; if (!R || document.hidden) return;
  if (st.anim) { for (const b of R.querySelectorAll(".cyfab, .cyhd")) if (!b.querySelector(".cywave")) { const im = b.querySelector(".cyavi"); im?.insertAdjacentHTML("afterend", wave()); } }
  const s = !st.anim ? "" : PA.cyraSpeaking?.() ? "cyspk" : K.listening?.() ? "cylis" : wOn ? "cywk" : "";
  if (s === AN.s) return; R.classList.remove("cyspk", "cylis", "cywk"); if (s) R.classList.add(s); AN.s = s; }
setInterval(animTick, 300);

/* ================= döngü + açılış ================= */
async function loop() { if (document.hidden && st.bg === false) return;
  try { await closeWatch(); } catch { } try { await proCheck(); } catch { }
  if (st.eveOn && new Date().getHours() >= 20 && st.eve !== localDay()) { st.eve = localDay(); st.eveDue = true; K.save();
    tell("eve", "akşam özeti", `🌙 Akşam özetin hazır${nm()}. ${chip("Anlat", "akşam özeti")}`, "", "Akşam özetin hazır", false); } }
setTimeout(loop, 15e3); setInterval(loop, 60e3);
K.OPENF.push(() => { if (st.eveDue) { st.eveDue = false; K.save(); setTimeout(() => evening(true), 400); } });

/* ================= komutlar ================= */
K.HOOKS.unshift(async (q, n) => {
  if (/^(aksam ozeti|aksam ozetini|gunun ozeti|gun sonu ozeti|gun sonu|bugun nasil gecti|bugunu ozetle)/.test(n)) { st.eveDue = false; await evening(true); return true; }
  if (/^(son islemimi degerlendir|son islemi degerlendir|islemimi degerlendir|son islem nasildi)/.test(n)) { const T = (await tripsNow(true)).filter(x => x.t1).sort((a, b) => b.t1 - a.t1);
    if (!T.length) { K.add("a", `Değerlendirecek kapanmış bir işlemin bulamadım${nm()} (terminal kurulu ve Hyperliquid hesabın bağlı olmalı).`); return true; } await review(T[0], false); return true; }
  if (/^(derslerim|derslerimi goster|ogrendiklerimiz|islem derslerim)/.test(n)) { K.add("a", st.lessons.length ? `İşlemlerinden çıkardığımız dersler${nm()}:<br>${st.lessons.slice(-12).reverse().map(x => `• ${esc(x.txt)} <span class="sub">(${esc(x.coin)} ${usd(x.net || 0)}, ${new Date(x.t).toISOString().slice(5, 10)})</span>`).join("<br>")}` : `Henüz ders yok${nm()}. Bir pozisyon kapanınca değerlendirip buraya yazacağım.`); return true; }
  if (/(uyanma testi|uyandirma testi|hey cyra (testi|durumu|calismiyor)|uyanmadi|uyanmiyor|uyanmadin|neden uyanmadin|beni duymadin|duymuyorsun|duymadin)/.test(norm(q))) return wakeDiag();
  if (/^(hey cyra(yi)? ac|uyandirmayi ac|beni dinle hep)/.test(norm(q)) || /^(uyandirmayi ac)/.test(n)) { st.wake = true; K.save(); wFail = 0; wPause = false; wUntil = 0; wakeStart(true); K.add("a", `Tamam${nm()}: uygulama açıkken “Hey Cyra” dediğinde uyanırım. <span class="sub">Yalnızca “Hey Cyra” ile açılırım. Telefonun mikrofon simgesi ve bip sesi sistemden gelir, gizlenemez. Dikkat: dinlerken Android, telefonda çalan YouTube/Spotify müziğini durdurur; müzik dinlerken “uyandırmayı kapat” de.</span>`); return true; }
  if (/^(hey cyra(yi)? kapat|uyandirmayi kapat|dinlemeyi birak)/.test(norm(q)) || /^(uyandirmayi kapat|dinlemeyi birak)/.test(n)) { st.wake = false; st.wakeOff = { t: Date.now(), why: "komutla kapatıldı" }; K.save(); K.wakeStop(); K.add("a", "Uyandırmayı kapattım; artık arka planda dinlemiyorum."); return true; }
  return false;
});

/* ================= Claude araçları ================= */
if (K.XT) { const O = (p, r = []) => ({ type: "object", properties: p, required: r });
  K.XT.tools.push({ name: "evening_summary", description: "Kullanıcıya günün akşam özetini (piyasa, son 24 saatteki işlemleri, açık pozisyonlar, dersler, yarının takvimi) sohbet ekranına yazar ve sesli okur.", input_schema: O({}) },
    { name: "review_last_trade", description: "Kullanıcının son kapanan işlemini değerlendirir ve çıkan dersi kaydeder.", input_schema: O({}) },
    { name: "list_lessons", description: "Kullanıcının işlemlerinden çıkarılmış dersleri listeler.", input_schema: O({}) });
  Object.assign(K.XT.run, { evening_summary: async () => { await evening(false); return { tamam: true, not: "Özet ekrana yazıldı; tekrar etme, kısa bir kapanış cümlesi yeter." }; },
    review_last_trade: async () => { const T = (await tripsNow(true)).filter(x => x.t1).sort((a, b) => b.t1 - a.t1); if (!T.length) return { hata: "kapanmış işlem yok" }; await review(T[0], false); return { tamam: true, not: "Değerlendirme ekrana yazıldı; tekrar etme." }; },
    list_lessons: () => ({ dersler: st.lessons.slice(-20).map(x => ({ ders: x.txt, coin: x.coin, net: x.net, tarih: new Date(x.t).toISOString().slice(0, 10) })) }) });
  Object.assign(K.XT.stat, { evening_summary: "günü topluyorum", review_last_trade: "işlemine bakıyorum", list_lessons: "derslere bakıyorum" }); }
K.SYS = K.SYS || []; K.SYS.push(() => st.lessons.length ? "Kullanıcının işlemlerinden çıkardığınız dersler (gerekirse hatırlat): " + st.lessons.slice(-6).map(x => x.txt).join(" | ") : "");

/* ================= Ayarlar ================= */
K.EXTRA.push(() => `<h3 class="mt">Canlı Cyra</h3>
  <label class="cyrow"><input type="checkbox" data-cylv="pro"${st.pro ? " checked" : ""}> Önemli bir şey olunca kendiliğinden yorum yapsın (pozisyon stopa/hedefe yaklaşınca, kâr/zarar eşiği geçince)</label>
  <label class="cyrow">Günde en çok <select data-cylv="proMax">${[2, 4, 6, 10].map(v => `<option value="${v}"${v === st.proMax ? " selected" : ""}>${v}</option>`).join("")}</select> kendiliğinden yorum <span class="sub">(Claude bağlıysa her biri ~bir soru maliyetinde)</span></label>
  <label class="cyrow"><input type="checkbox" data-cylv="eveOn"${st.eveOn ? " checked" : ""}> Akşam özeti (cihaz saatiyle 20:00'den sonra, günde bir)</label>
  <label class="cyrow"><input type="checkbox" data-cylv="revOn"${st.revOn ? " checked" : ""}> Pozisyon kapanınca işlemi değerlendirsin</label>
  <label class="cyrow"><input type="checkbox" data-cylv="revMem"${st.revMem ? " checked" : ""}> Çıkan dersleri hafızaya da yazsın</label>
  <label class="cyrow"><input type="checkbox" data-cylv="wake"${st.wake ? " checked" : ""}${SR ? "" : " disabled"}> “Hey Cyra” deyince uyansın ${SR ? `<span class="sub">(uygulama açıkken mikrofon dinler, pil harcar; Android'de her yeniden başlamada kısa bir ses çıkabilir. Dikkat: açıkken telefonda çalan YouTube/Spotify müziği durur, çünkü Android mikrofon açılınca müziği duraklatır)</span>` : `<span class="sub">(bu tarayıcı desteklemiyor)</span>`}</label>
  <label class="cyrow"><input type="checkbox" data-cylv="anim"${st.anim ? " checked" : ""}> Konuşurken ve dinlerken avatar canlansın</label>
  <p class="sub">${st.lessons.length} ders kayıtlı. ${st.lessons.length ? `<button type="button" class="btn sm" data-cylv="clrles">Dersleri sil</button>` : ""}</p>`);
document.addEventListener("change", e => { const c = e.target.closest?.("#cyraBox [data-cylv]"); if (!c) return; const k = c.dataset.cylv;
  if (k === "proMax") st.proMax = +c.value; else st[k] = c.checked; K.save();
  if (k === "wake") { if (!st.wake) st.wakeOff = { t: Date.now(), why: "ayardan kapatıldı" }; if (st.wake) { wFail = 0; wPause = false; wUntil = 0; wakeStart(true); } else K.wakeStop(); }
  if (k === "anim" && !st.anim) { K.root?.classList.remove("cyspk", "cylis", "cywk"); K.root?.querySelectorAll(".cywave").forEach(x => x.remove()); AN.s = ""; } });
document.addEventListener("click", e => { const b = e.target.closest?.("#cyraBox button[data-cylv='clrles']"); if (b && confirm("İşlem dersleri silinsin mi?")) { st.lessons = []; K.save(); K.drawSet?.(); } });
K.drawSet?.();
PA.cyraLive = { evening, review, proCheck, closeWatch, wakeStart, observe };
})();
