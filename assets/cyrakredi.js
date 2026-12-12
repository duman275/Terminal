/* v432: Claude kredi planı (yalnızca sahibin cihazında).
   Kullanıcı kredi tutarını ve bitiş tarihini girer (yalnızca cihazda, st.kp). Uygulamadaki TÜM Claude harcaması (Cyra, Vega,
   Claude bot, ajanlar; PA.addUsage) plan başından beri sayılır. Plan dağılımı: otomatik görevler %14, senin soruların %55,
   Claude bot %15, yedek %16. Harcama planın önüne geçerse "tasarruf modu": otomatik Claude işleri (Cyra düşünmesi, canlı yorum,
   Cyra–Vega otomatik sohbet, Vega'nın haftalık/olay araştırmaları) durur, senin soruların sürer. Kredinin sonuna 0,5 $ kalınca
   Claude hiç çağrılmaz (K.overB). Haftalık kontrol: plana göre önde/geride mesajı. Kredi bakiyesi Console'dan okunamaz
   (yönetici anahtarı gerekir); sayaç uygulamanın kendi ölçümüdür, Console'la arada küçük fark olabilir. */
(() => {
const K = PA.cyra?.k; if (!K || !PA.isOwner?.()) return;
const st = K.st, esc = PA.esc, DAY = 864e5, N = (x, d = 2) => PA.num(x, d);
const SPLIT = [["Otomatik görevler (Cyra düşünmesi, canlı yorum, Vega araştırmaları)", 0.14], ["Senin soruların (Cyra + Vega)", 0.55], ["Claude bot (kullanırsan)", 0.15], ["Yedek", 0.16]];
const kp = () => st.kp && st.kp.amt > 0 && st.kp.end ? st.kp : null;
const active = () => { const p = kp(); return !!p && Date.now() < p.end && Date.now() >= p.start; };
/* tüm Claude harcaması plana yazılır */
if (PA.addUsage && !PA.addUsage.kp) { const orig = PA.addUsage;
  PA.addUsage = (u, md) => { const b = PA.usage?.usd || 0; orig(u, md); try { const p = kp(); if (!p || !active()) return; let c = (PA.usage?.usd || 0) - b; if (c < 0 || c > 20) c = 0;
    p.used = (p.used || 0) + c; const d = new Date().toISOString().slice(0, 10); p.days = p.days || {}; p.days[d] = (p.days[d] || 0) + c;
    const ks = Object.keys(p.days).sort(); while (ks.length > 45) delete p.days[ks.shift()]; K.save(); } catch { } };
  PA.addUsage.kp = 1; }
function calc() { const p = kp(); if (!p) return null; const now = Math.min(Date.now(), p.end), tot = Math.max(DAY, p.end - p.start), el = Math.max(0, now - p.start);
  const used = p.used || 0, left = Math.max(0, p.amt - used), dLeft = Math.max(0, (p.end - now) / DAY), exp = p.amt * el / tot;
  const today = (p.days || {})[new Date().toISOString().slice(0, 10)] || 0, daily = dLeft > 0 ? left / dLeft : 0;
  const days = Math.max(1, el / DAY), rate = used / days, runOut = rate > 0 ? p.start + (p.amt / rate) * DAY : 0;
  return { p, used, left, dLeft, exp, today, daily, rate, runOut, ahead: el > DAY / 2 ? used - exp : 0, pct: used / p.amt }; }
/* tasarruf modu: plandan %20 + 2 $ öndeyse ya da bugün günlük hakkın 2 katını geçtiyse otomatik Claude işleri durur */
const saving = () => { if (!active()) return false; const c = calc(); return !!c && (c.ahead > c.exp * 0.2 + 2 || (c.daily > 0 && c.today > c.daily * 2) || c.left < c.p.amt * 0.05); };
K.autoOff = () => saving();
/* kredinin sonu: 0,5 $ kalınca Claude hiç çağrılmaz */
const ob = K.overB; K.overB = () => { try { if (active()) { const c = calc(); if (c && c.left <= 0.5) return true; } } catch { } return ob ? ob() : false; };
const dt = t => new Date(t).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
function html() { const c = calc();
  if (!c) return `<b>💳 Claude kredi planı</b><div class="sub">Plan kurulu değil. Ör. “kredi planı 99,31 dolar 12 ocak 13:05” yaz ya da Ayarlar → Cyra → Harcama'dan gir. Tutar ve tarih yalnızca bu cihazda kalır.</div>`;
  const p = c.p, ended = Date.now() >= p.end, sv = saving();
  const pace = c.ahead > 1 ? `⚠️ plandan <b>${N(c.ahead)} $ öndesin</b>` : c.ahead < -1 ? `✅ plandan ${N(-c.ahead)} $ geridesin (rahat harcayabilirsin)` : "✅ plana uygun";
  const wk = []; for (let t = p.start + 7 * DAY; t < p.end; t += 7 * DAY) wk.push(`${dt(t).replace(/ \d\d:\d\d$/, "")}: ≤ ${N(p.amt * (t - p.start) / (p.end - p.start), 0)} $`);
  return `<b>💳 Claude kredi planı</b> <span class="sub">(bitiş ${dt(p.end)} UTC+3)</span>
<div style="margin-top:4px">Harcanan <b>${N(c.used)} $</b> / ${N(p.amt)} $ · kalan <b>${N(c.left)} $</b> · ${ended ? "süre doldu" : `${N(c.dLeft, 1)} gün kaldı`}</div>
<div class="sub">Bugün ${N(c.today)} $ · günlük hakkın ~${N(c.daily)} $ · ortalama günde ${N(c.rate)} $${c.runOut && c.runOut < p.end ? ` · <b>bu hızla ${dt(c.runOut)} civarı biter</b>` : ""}</div>
<div class="sub">${pace}${sv ? " · <b>tasarruf modu açık</b>: otomatik Claude işleri (Cyra düşünmesi, canlı yorum, otomatik sohbet, Vega'nın kendiliğinden araştırmaları) durdu; senin soruların sürüyor." : ""}</div>
<div class="sub" style="margin-top:4px"><b>Dağılım:</b> ${SPLIT.map(([n, f]) => `${esc(n)} ~${N(p.amt * f, 0)} $`).join(" · ")}</div>
${wk.length ? `<div class="sub"><b>Haftalık kontrol:</b> ${wk.join(" · ")}</div>` : ""}
<div class="sub">Sayaç uygulamanın kendi ölçümü; gerçek bakiye için Console → Faturalandırma. Kalan 0,5 $'a inince Claude'u çağırmam, kendi yeteneklerimle sürerim.</div>`; }
/* "kredi planı 99,31 dolar 12 ocak 13:05" */
const AY = ["ocak", "subat", "mart", "nisan", "mayis", "haziran", "temmuz", "agustos", "eylul", "ekim", "kasim", "aralik"];
function parse(q, n) { const a = q.match(/(\d+(?:[.,]\d+)?)\s*(?:\$|dolar|usd)/i); const m = n.match(/(\d{1,2})\s*(ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik)(?:\s*(\d{4}))?(?:\D+(\d{1,2})[:.](\d{2}))?/);
  if (!a || !m) return null; const amt = parseFloat(a[1].replace(",", ".")); const now = new Date(); let y = m[3] ? +m[3] : now.getUTCFullYear(); const mo = AY.indexOf(m[2]);
  let end = Date.UTC(y, mo, +m[1], (m[4] ? +m[4] : 23) - 3, m[5] ? +m[5] : 59); if (!m[3] && end < Date.now()) end = Date.UTC(y + 1, mo, +m[1], (m[4] ? +m[4] : 23) - 3, m[5] ? +m[5] : 59);
  return amt > 0 && end > Date.now() ? { amt, end } : null; }
function setPlan(amt, end) { st.kp = { amt, start: Date.now(), end, used: 0, days: {}, wk: 0 }; K.save(); }
K.HOOKS.unshift(async (q, n) => {
  if (!/(kredi|harcama plan|butce plan)/.test(n)) return false;
  if (/(kredi|harcama) plan\S*\s+(sil|iptal et|kapat|kaldir)\b|\b(sil|kaldir)\b.*(kredi|harcama) plan/.test(n)) { st.kp = null; K.save(); K.add("a", "Kredi planını kaldırdım. Cyra'nın aylık sınırı (Ayarlar → Cyra → Harcama) yine geçerli."); return true; }
  const r = parse(q, n); if (r && /(plan|kredi(m)? (geldi|yuklendi|var))/.test(n)) { setPlan(r.amt, r.end); K.add("a", `Tamam, kredi planını kurdum: ${N(r.amt)} $, bitiş ${dt(r.end)}.<br>${html()}`); return true; }
  if (/(kredi|harcama plan|butce plan)/.test(n) && /(plan|ne kadar|yeter|kaldi|durum|harcadim|harcadik|nasil gidiyor|takip)/.test(n)) { K.add("a", html()); return true; }
  return false; });
/* haftalık kontrol mesajı (uygulama açıkken, haftada bir) */
setInterval(() => { try { const c = calc(); if (!c || !active() || document.hidden) return; const w = Math.floor((Date.now() - c.p.start) / (7 * DAY)); if (w < 1 || (c.p.wk || 0) >= w) return; c.p.wk = w; K.save();
  K.add("a", `🗓️ <b>Haftalık kredi kontrolü (${w}. hafta)</b><br>${html()}`); } catch { } }, 10 * 6e4);
/* ayarlar */
K.EXTRA = K.EXTRA || []; K.EXTRA.push(() => { const p = kp(); const d = p ? new Date(p.end + 3 * 36e5).toISOString().slice(0, 16) : "";
  return `<h3 class="mt">Claude kredi planı</h3><div id="cyKpBox">${html()}</div>
<div class="cyrow" style="flex-wrap:wrap;gap:6px;margin-top:6px"><label>Kredi ($) <input data-cykp="amt" inputmode="decimal" style="width:80px" value="${p ? p.amt : ""}"></label><label>Bitiş (UTC+3) <input data-cykp="end" type="datetime-local" value="${d}"></label><button class="btn sm" data-cykp="go">${p ? "Planı yenile" : "Planı başlat"}</button>${p ? `<button class="btn sm" data-cykp="del">Kaldır</button>` : ""}</div>
<div class="sub">Plana göre: Cyra aylık sınırı 70 $, Claude bot 15 $/ay ve 1 $/gün, “daha ayrıntılı yanıt” kapalı. Tutar ve tarih yalnızca bu cihazda.</div>`; });
document.addEventListener("click", e => { const b = e.target.closest?.("[data-cykp='go'],[data-cykp='del']"); if (!b) return;
  if (b.dataset.cykp === "del") { st.kp = null; K.save(); K.drawSet?.(); return; }
  const box = b.closest("#cyraBox") || document; const amt = PA.parseNum ? PA.parseNum(box.querySelector("[data-cykp='amt']")?.value) : parseFloat(String(box.querySelector("[data-cykp='amt']")?.value || "").replace(",", "."));
  const v = box.querySelector("[data-cykp='end']")?.value; const end = v ? Date.parse(v + ":00Z") - 3 * 36e5 : 0;
  if (!(amt > 0) || !(end > Date.now())) { PA.toast?.("Kredi tutarı ve gelecekte bir bitiş tarihi gir."); return; }
  const keep = kp(); setPlan(amt, end); if (keep && keep.end === end) { st.kp.start = keep.start; st.kp.used = keep.used; st.kp.days = keep.days; st.kp.wk = keep.wk; K.save(); }
  K.drawSet?.(); PA.toast?.("Kredi planı kaydedildi"); });
/* v432 bir kerelik (kullanıcı: "otomatik ayarı sen ver"): harcama ayarları plana göre (Cyra 70 $/ay, ayrıntılı yanıt kapalı),
   plan kurulu değilse 99 $ · 30,9 gün ile kendiliğinden başlar (Ayarlar → Cyra → Harcama'dan düzeltilir), Claude kapalıyken
   yarım kalan / hata veren Vega işleri (son 14 gün, en çok 10) Claude ile yeniden sıraya alınır. */
if (st.kpV !== 1) { st.kpV = 1; if (!(st.budget >= 70) && st.budget !== 0) st.budget = 70; st.deep = false;
  let auto = false; if (!kp()) { setPlan(99, Date.now() + 30.9 * DAY); auto = true; }
  let rq = 0; try { const V = PA.cyraVega?.V; if (V?.jobs) for (const j of V.jobs) { if (rq >= 10 || j.rq || Date.now() - (j.at || 0) > 14 * DAY) continue;
    if (j.s === "err" || j.s === "run" || (j.s === "done" && !j.cost && /claude olmadan|yapamad|bulamad|kullanılamıyor|sınır/i.test(j.res || ""))) { j.s = "wait"; j.rq = 1; rq++; } } } catch { }
  K.save();
  setTimeout(() => { K.add("a", `💳 Harcamayı 1 aylık plana göre ayarladım: Cyra (Vega dahil) aylık sınır <b>70 $</b>, Claude bot <b>15 $/ay · 1 $/gün</b>, “daha ayrıntılı yanıt” kapalı.${auto ? ` Kredi planını <b>99 $ · ${dt(st.kp.end)}</b> olarak başlattım; tutar ya da tarih farklıysa Ayarlar → Cyra → Harcama'dan düzelt.` : ""} Plandan önde gidersek otomatik Claude işlerini kendim kısarım, kredinin sonunda dururum.${rq ? ` Claude kapalıyken yarım kalan <b>${rq} Vega işini</b> yeniden sıraya aldım; sırayla bitirip sonuçları buraya yazacak.` : ""} ${K.act("Kredi planı", "cq:kredi planı durumu")}`);
    if (rq) PA.cyraVega?.runJobs?.(); }, 9e3); }
PA.cyraKredi = { calc, html, saving, kp };
})();
