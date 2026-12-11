/* Cyra · Kafa Radyo programları (v355, yalnızca sahibin cihazında; PA.cyraKafa):
   Nihat'la Muhabbet, Zekirdek, Nihat'la Sivrisinek, Matrax: yayın saatleri, "şimdi yayında" bilgisi,
   program başlayınca bildirim + Cyra'da tek dokunuşla dinleme, bildirime dokununca doğrudan açılış.
   Saatler Türkiye saatiyle (UTC+3) tutulur, ekranda TSİ ve UTC birlikte yazılır. Varsayılan saatler Kafa Radyo'nun
   yayın akışından (2026-12); radyo değiştirirse kullanıcı "zekirdek saati: pzt-cum 16:00-18:00" diye düzeltir. */
"use strict";
(() => {
const K = PA.cyra?.k, R = PA.cyraRadio, M = PA.cyraMusic; if (!K || !R || !M) return;
const { esc } = PA, st = K.st, norm = K.norm;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const act = (l, v) => `<button type="button" class="btn sm cyact" data-cya="${esc(v)}">${esc(l)}</button>`;
const TR = 3 * 3600e3; /* Türkiye UTC+3, yaz saati yok */
const DEF = [
  { id: "muhabbet", t: "Nihat'la Muhabbet", h: "Nihat Sırdar", k: ["nihatla muhabbet", "nihat la muhabbet", "nihat muhabbet", "muhabbet"], s: [{ d: [1, 2, 3, 4, 5], a: "07:00", b: "09:00" }] },
  { id: "zekirdek", t: "Zekirdek", h: "Zeki Kayahan Coşkun", k: ["zekirdek", "zekirdegi", "zekirdege", "zeki kayahan"], s: [{ d: [1, 2, 3, 4, 5], a: "16:00", b: "18:00" }] },
  { id: "sivrisinek", t: "Nihat'la Sivrisinek", h: "Nihat Sırdar", k: ["nihatla sivrisinek", "nihat la sivrisinek", "sivrisinek", "sivrisinegi"], s: [{ d: [1, 2, 3, 4, 5], a: "18:00", b: "20:00" }, { d: [6], a: "17:00", b: "19:00" }] },
  { id: "matrax", t: "Matrax", h: "Zeki Kayahan Coşkun", k: ["matrax", "matraks", "matrix"], s: [{ d: [1, 2, 3, 4, 5], a: "22:00", b: "01:00" }] }];
const KF = st.kafa = Object.assign({ on: { muhabbet: true, zekirdek: true, sivrisinek: true, matrax: true }, fix: {}, seen: {}, pre: 0 }, st.kafa || {});
const P = () => DEF.map(p => ({ ...p, s: KF.fix[p.id] || p.s }));
const save = () => K.save();
const GUN = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const hm = x => { const [h, m] = String(x).split(":").map(Number); return h * 60 + (m || 0); };
const pad = n => String(n).padStart(2, "0");
const utcOf = x => { const v = (hm(x) - 180 + 1440) % 1440; return `${pad(Math.floor(v / 60))}:${pad(v % 60)}`; };
/* t (ms) için Türkiye saatinde hafta günü ve dakika */
const trNow = (t = Date.now()) => { const d = new Date(t + TR); return { wd: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes(), day0: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - TR }; };
/* programın t anını kapsayan yayını {start, end} (ms) ya da null; gece yarısını aşan yayınlar (22:00–01:00) önceki günden sayılır */
function liveOf(p, t = Date.now()) { const n = trNow(t);
  for (const back of [0, 1]) { const wd = (n.wd - back + 7) % 7, day0 = n.day0 - back * 864e5;
    for (const sl of p.s) { if (!sl.d.includes(wd)) continue; const a = hm(sl.a), b0 = hm(sl.b), b = b0 <= a ? b0 + 1440 : b0;
      const st0 = day0 + a * 60e3, en = day0 + b * 60e3; if (t >= st0 && t < en) return { start: st0, end: en }; } } return null; }
function nextOf(p, t = Date.now()) { const n = trNow(t); let best = null;
  for (let k = 0; k < 8; k++) { const wd = (n.wd + k) % 7, day0 = n.day0 + k * 864e5;
    for (const sl of p.s) { if (!sl.d.includes(wd)) continue; const s0 = day0 + hm(sl.a) * 60e3; if (s0 > t && (!best || s0 < best)) best = s0; } } return best; }
const trTime = t => { const d = new Date(t + TR); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const utcTime = t => { const d = new Date(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const when = t => { const n = trNow(), d = trNow(t), dd = Math.round((d.day0 - n.day0) / 864e5); const g = dd === 0 ? "bugün" : dd === 1 ? "yarın" : GUN[d.wd];
  return `${g} ${trTime(t)} TSİ (${utcTime(t)} UTC)`; };
const daysTxt = d => { const s = [...d].sort().join(""); return s === "12345" ? "hafta içi" : s === "0123456" ? "her gün" : s === "06" ? "hafta sonu" : d.map(x => GUN[x]).join(", "); };
const slotTxt = p => p.s.map(sl => `${daysTxt(sl.d)} ${sl.a}–${sl.b} TSİ (${utcOf(sl.a)}–${utcOf(sl.b)} UTC)`).join("; ");
const kafaOn = () => !!(R.playing?.() && /kafa/i.test(R.st?.t || ""));
/* dinle: Kafa Radyo'yu Cybernetic içinde aç (radyo modülü; Radio Browser + yedek adres) */
async function listen(p) {
  if (kafaOn()) { if (M.paused) M.toggle?.(); K.add("a", `📻 Kafa Radyo zaten açık${nm()}${p ? `; ${esc(p.t)} sürüyor` : ""}.`); return true; }
  await R.play("Kafa Radyo"); if (p) { const l = liveOf(p); if (l) K.add("a", `🎙 <b>${esc(p.t)}</b> (${esc(p.h)}) yayında, ${trTime(l.end)} TSİ'ye kadar. İyi dinlemeler${nm()}!`); }
  return true; }
function card() { const t = Date.now();
  return `📻 <b>Kafa Radyo programların</b>${nm()}:<div class="cypl">${P().map(p => { const l = liveOf(p, t), nx = nextOf(p, t);
    return `<div class="cyplr"><span class="t"><b>${esc(p.t)}</b>${l ? ` <span class="pill up">🔴 yayında · ${trTime(l.end)} TSİ'ye kadar</span>` : ""}<br><span class="sub">${esc(p.h)} · ${esc(slotTxt(p))}${!l && nx ? ` · sıradaki: ${esc(when(nx))}` : ""}</span></span>${act(l ? "▶ Dinle" : "▶ Kafa Radyo", "kfl:" + p.id)}${act(KF.on[p.id] ? "🔔" : "🔕", "kfn:" + p.id)}</div>`; }).join("")}</div>` +
    `<span class="sub">🔔 açıkken program başlayınca bildirim gelir; bildirime ya da Cyra'daki ▶'ye dokununca Kafa Radyo Cybernetic'in içinde açılır (arka planda ve ekran kapalıyken çalar). Saatler Kafa Radyo'nun yayın akışından; değişirse “<i>zekirdek saati: pzt-cum 16:00-18:00</i>” diye düzelt. Bildirimler uygulama açıkken ya da arka plandayken gelir; telefon uygulamayı tamamen kapatırsa gelmez.</span>`; }
const find = n => P().find(p => p.k.some(k => n.includes(k)));
K.ACTS.kfl = id => listen(P().find(p => p.id === id));
K.ACTS.kfn = id => { KF.on[id] = !KF.on[id]; save(); K.add("a", `${KF.on[id] ? "🔔" : "🔕"} ${esc(P().find(p => p.id === id)?.t || "")} bildirimi ${KF.on[id] ? "açık" : "kapalı"}.`); };
K.ACTS.kfc = () => K.add("a", card());
/* "zekirdek saati: pzt-cum 16:00-18:00; cmt 17:00-19:00" */
const DMAP = { pzt: 1, pazartesi: 1, sal: 2, sali: 2, car: 3, carsamba: 3, per: 4, persembe: 4, cum: 5, cuma: 5, cmt: 6, cumartesi: 6, paz: 0, pazar: 0 };
const ORD = [1, 2, 3, 4, 5, 6, 0];
function parseSlots(n) { const out = [];
  for (const part of n.split(/[;,]| ve /)) { const tm = part.match(/(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})/); if (!tm) continue;
    let d = [1, 2, 3, 4, 5]; if (/her gun/.test(part)) d = [0, 1, 2, 3, 4, 5, 6]; else if (/hafta sonu/.test(part)) d = [6, 0]; else if (/hafta ici/.test(part)) d = [1, 2, 3, 4, 5];
    else { const r = part.match(/\b(pzt|pazartesi|sal|sali|car|carsamba|per|persembe|cum|cuma|cmt|cumartesi|paz|pazar)\b\s*(?:-|ile)\s*\b(pzt|pazartesi|sal|sali|car|carsamba|per|persembe|cum|cuma|cmt|cumartesi|paz|pazar)\b/);
      if (r) { const a = ORD.indexOf(DMAP[r[1]]), b = ORD.indexOf(DMAP[r[2]]); d = ORD.slice(a, b + 1); }
      else { const one = [...part.matchAll(/\b(pazartesi|pzt|sali|sal|carsamba|car|persembe|per|cuma|cum|cumartesi|cmt|pazar|paz)\b/g)].map(x => DMAP[x[1]]); if (one.length) d = one; } }
    out.push({ d, a: `${pad(+tm[1])}:${tm[2]}`, b: `${pad(+tm[3])}:${tm[4]}` }); }
  return out; }
K.HOOKS.unshift(async (q, n) => {
  n = n.replace(/\bkafaradyo(yu|u|da)?\b/g, "kafa radyo");
  const p = find(n), prog = /kafa radyo/.test(n) && /(program|yayin akisi|akis)/.test(n);
  if (/kafa radyo/.test(n) && /(frekans|fm|kac mhz|hangi kanal)/.test(n)) { K.add("a", `📻 Kafa Radyo Gaziantep'te <b>102.7 FM</b> (Kafa Radyo'nun kendi duyurusu; İstanbul 89.6). Cybernetic içinde internetten dinlersin: ${act("▶ Kafa Radyo", "kfl:")}`); return true; }
  if (!p && !prog) return false;
  if (prog && !p) { K.add("a", card()); return true; }
  const rw = String(q || "").toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c");
  if (/(saati|saatleri|saatini)\s*[:=]?\s*.*\d{1,2}[:.]\d{2}\s*[-–]/.test(rw)) {
    const sl = parseSlots(rw.replace(/^.*?(saati|saatleri|saatini)\s*[:=]?/, "")); if (!sl.length) return false;
    KF.fix[p.id] = sl; save(); K.add("a", `✅ ${esc(p.t)}: ${esc(slotTxt({ s: sl }))}. Bundan sonra bu saatlere göre haber veririm.`); return true; }
  if (/(saatini sifirla|varsayilan)/.test(n)) { delete KF.fix[p.id]; save(); K.add("a", `${esc(p.t)} saatleri varsayılana döndü: ${esc(slotTxt(DEF.find(x => x.id === p.id)))}.`); return true; }
  if (/(bildirim|haber ver|hatirlat|uyar)/.test(n)) { const off = /(kapat|istemiyorum|verme|sus)/.test(n); KF.on[p.id] = !off; save();
    K.add("a", off ? `🔕 ${esc(p.t)} başlayınca artık haber vermeyeceğim.` : `🔔 Tamam${nm()}, ${esc(p.t)} başlayınca haber veririm (sıradaki: ${esc(when(nextOf(p)))}).`); return true; }
  const l = liveOf(p);
  if (/(ac|cal|dinle|dinlet|baslat|koy)\b/.test(n) && !/(ne zaman|kacta|saat)/.test(n)) {
    if (l) return listen(p);
    const nx = nextOf(p); KF.on[p.id] = true; save();
    K.add("a", `${esc(p.t)} şu an yayında değil${nm()}. Sıradaki yayın ${esc(when(nx))}; başlayınca haber veririm, bildirime dokununca açılır. Şimdi Kafa Radyo'yu açayım mı? ${act("▶ Kafa Radyo'yu aç", "kfl:" + p.id)}`); return true; }
  K.add("a", l ? `🔴 <b>${esc(p.t)}</b> şu an yayında (${esc(p.h)}), ${trTime(l.end)} TSİ'ye kadar. ${act("▶ Dinle", "kfl:" + p.id)}`
    : `🎙 <b>${esc(p.t)}</b> (${esc(p.h)}): ${esc(slotTxt(p))}. Sıradaki yayın ${esc(when(nextOf(p)))}. ${act(KF.on[p.id] ? "🔔 Bildirim açık" : "🔕 Bildirim kapalı", "kfn:" + p.id)}`);
  return true; });

/* program başlangıcı: bildirim + Cyra mesajı (ses başlatmaz; dinlemek tek dokunuş) */
function tick() { const t = Date.now();
  for (const p of P()) { if (!KF.on[p.id]) continue; const l = liveOf(p, t); if (!l) continue;
    const key = p.id + ":" + l.start; if (KF.seen[p.id] === key) continue;
    KF.seen[p.id] = key; save(); if (t - l.start > 20 * 60e3) continue; /* 20 dk'dan geç açıldıysa sessizce geç */
    if (kafaOn()) continue;
    K.add("a", `🔴 <b>${esc(p.t)}</b> başladı${nm()}! ${esc(p.h)}, Kafa Radyo'da ${trTime(l.end)} TSİ'ye kadar. ${act("▶ Dinle", "kfl:" + p.id)}`);
    try { PA.notify?.("kafa-" + p.id, `📻 ${p.t} başladı`, "Kafa Radyo'da şimdi. Dokun, Cybernetic'te dinle.", 3); } catch { } } }
setInterval(() => { if (document.hidden && st.bg === false) return; tick(); }, 30e3); setTimeout(tick, 8000);
/* bildirime dokununca (?n=kafa-<id>): Cyra'yı aç ve yayını başlat (dokunuş kullanıcının isteği) */
try { const nq = new URLSearchParams(location.search).get("n") || ""; const m = nq.match(/^kafa-(\w+)/);
  if (m) setTimeout(() => { const p = P().find(x => x.id === m[1]); K.open(true); listen(p).then(() => setTimeout(() => { if (M.au?.paused || !kafaOn()) K.add("a", `Telefon sesi kendiliğinden başlatmama izin vermedi; bir kez dokunman yeterli: ${act("▶ " + (p?.t || "Kafa Radyo") + " dinle", "kfl:" + (p?.id || ""))}`); }, 2500)); }, 1500); } catch { }
/* Cyra kısayolu: yayında olan program en başta */
K.chipX = () => P().filter(p => liveOf(p)).map(p => ["🔴 " + p.t, p.t.toLowerCase() + " aç"]).concat([["📻 Kafa programları", "kafa radyo programları"]]);
if (K.XT) { K.XT.tools.push({ name: "kafa_radio_shows", description: "Kafa Radyo programları (Nihat'la Muhabbet, Zekirdek, Nihat'la Sivrisinek, Matrax): yayın saatleri, şu an yayında olan, sıradaki yayın; 'listen' ile Kafa Radyo'yu Cybernetic içinde açar.", input_schema: { type: "object", properties: { action: { type: "string", enum: ["list", "listen"] }, show: { type: "string" } } } });
  K.XT.run.kafa_radio_shows = async a => { const p = a?.show ? find(norm(a.show)) : null; if (a?.action === "listen") { await listen(p); return { caliyor: kafaOn() }; }
    return P().map(x => ({ ad: x.t, sunucu: x.h, saat: slotTxt(x), yayinda: !!liveOf(x), siradaki: nextOf(x) ? when(nextOf(x)) : null })); };
  Object.assign(K.XT.stat, { kafa_radio_shows: "Kafa Radyo akışına bakıyorum" }); }
PA.cyraKafa = { P, liveOf, nextOf, listen, card, tick };
})();
