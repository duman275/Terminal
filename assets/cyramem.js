/* Cybernetic – Cyra bellek çekirdeği (v342): bağlam sürekliliği, kalıcı ve güçlü hafıza, öğrenme, kendi görüşleri ve ruh hâli.
   Yalnızca sahibin cihazında. Her şey bu cihazda (localStorage "pa-cyra-arc" konuşma arşivi, "pa-cyra-mind" zihin kaydı;
   ikisi de şifreli tam yedeğe girer, depoya/sunucuya gitmez). Claude bağlıysa aynı bilgiler sistem istemine ve araçlara girer,
   günde birkaç kez kısa bir "düşünme" (özet + hafıza + görüş) yapılır; Claude yoksa her şey yerelde çalışır. */
"use strict";
(() => {
if (!PA.isOwner?.()) return;
const K = PA.cyra?.k; if (!K) return;
const { esc } = PA; const st = K.st, norm = K.norm;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const AK = "pa-cyra-arc", MK = "pa-cyra-mind", DAY = 864e5;
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v ?? d; } catch { return d; } };
let ARC = load(AK, []); if (!Array.isArray(ARC)) ARC = [];
const MD = load(MK, {}); for (const [k, v] of Object.entries({ sum: "", sumUpto: 0, views: [], rules: [], teach: [], fix: [], miss: [], liked: [], ep: [], aff: 0, affT: Date.now(), refl: [], reflOn: true, born: 0 })) if (MD[k] == null) MD[k] = v;
if (!MD.born) MD.born = Math.min(st.prof?.first || Date.now(), ARC[0]?.t || Date.now());
const saveMD = () => { try { localStorage.setItem(MK, JSON.stringify(MD)); } catch { } };
const saveArc = () => { for (let i = 0; i < 4; i++) { try { localStorage.setItem(AK, JSON.stringify(ARC, (k, v) => k === "n" ? undefined : v)); return; } catch { const cut = ARC.length - Math.floor(ARC.length * 0.75); (PA.cyraSpill = PA.cyraSpill || []).push(...ARC.slice(0, cut).map(e => ({ k: "arc", t: e.t, r: e.r, x: e.x }))); ARC = ARC.slice(cut); } } };
const dk = t => new Date(t).toISOString().slice(0, 10);
const AY = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const dTxt = t => { const d = new Date(t); return `${d.getUTCDate()} ${AY[d.getUTCMonth()]}`; };
const ago = t => { const d = Math.floor((Date.now() - t) / DAY); return d <= 0 ? "bugün" : d === 1 ? "dün" : d < 7 ? d + " gün önce" : dTxt(t); };
const strip = h => { try { const d = new DOMParser().parseFromString(String(h || ""), "text/html"); d.querySelectorAll(".cytl,button,.cysm").forEach(x => x.remove()); return (d.body.textContent || "").replace(/\s+/g, " ").trim(); } catch { return ""; } };
const PROG = /^<span class="sub">[^<]*…<\/span>$/;
const claudeOk = () => !!(PA.claudeReady?.() && st.agent !== false && !K.overB?.() && !K.clOff?.());

/* ================= 1) KONUŞMA ARŞİVİ (sınırsız gibi: 3.000 mesaj) ================= */
function archive() { let ch = false; const now = Date.now();
  for (const m of st.msgs) { if (m.ar) continue; if (!m.ts) { m.ts = now; ch = true; continue; } if (now - m.ts < 2500) continue;
    if (m.r === "a" && PROG.test(m.h || "")) continue;
    const x = (m.r === "u" ? String(m.t || "") : strip(m.h)).slice(0, 700); m.ar = 1; ch = true; if (!x) continue;
    ARC.push({ t: m.ts, r: m.r, x }); }
  if (ch) { { const cap = PA.cyraGrow?.cap?.("arc") || 3000; if (ARC.length > cap) { const cut = ARC.length - cap; (PA.cyraSpill = PA.cyraSpill || []).push(...ARC.slice(0, cut).map(e => ({ k: "arc", t: e.t, r: e.r, x: e.x }))); ARC = ARC.slice(cut); } } saveArc(); K.save(); } }
setInterval(archive, 2000);

/* ================= 2) GÜÇLÜ HATIRLAMA: anahtar kelime + kök eşleşmesi + yakınlık ================= */
const STOPW = new Set("ve ile icin bir bu su o ne mi mu mi da de ki ben sen biz siz onlar bana sana beni seni benim senin ama veya gibi kadar daha cok az en hep hic simdi sonra once var yok olan oldu olur olarak diye mi nasil neden niye hangi kac nerede zaman gun hafta ay yil cyra lutfen tamam evet hayir peki iste bunu sunu bunlar sey seyi hatirliyor musun hatirla konusmustuk demistim".split(" "));
const toks = s => [...new Set(norm(s).split(" ").filter(w => w.length >= 3 && !STOPW.has(w)).map(w => w.slice(0, 5)))];
const nOf = e => e.n || (e.n = norm(e.x));
function search(q, k = 6, before = Infinity) { const T = toks(q); if (!T.length) return [];
  const now = Date.now(), out = [];
  for (let i = 0; i < ARC.length; i++) { const e = ARC[i]; if (e.t >= before) continue; const n = " " + nOf(e); let s = 0;
    for (const w of T) if (n.includes(" " + w)) s += w.length >= 5 ? 1.2 : 1; if (!s) continue;
    s += Math.max(0, 0.5 - (now - e.t) / (60 * DAY)); if (e.r === "u") s += 0.2; out.push([s, i]); }
  out.sort((a, b) => b[0] - a[0]); const need = T.length >= 3 ? 2 : 1;
  return out.filter(x => x[0] >= need).slice(0, k).map(([, i]) => ({ ...ARC[i], next: ARC[i].r === "u" && ARC[i + 1]?.r === "a" ? ARC[i + 1].x : "" }));
}
/* kalıcı hafızadan soruyla ilgili olanlar + en yeniler (istem sınırlı kalır, hafıza 1.000 kayda kadar büyüyebilir) */
K.memPick = () => { const M = Array.isArray(st.mem) ? st.mem : []; if (M.length <= 90) return M;
  const q = [...st.msgs].reverse().find(m => m.r === "u")?.t || "", T = toks(q);
  const sc = M.map((m, i) => { const n = " " + norm(m.t); let s = 0; for (const w of T) if (n.includes(" " + w)) s++; return [s, i]; }).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 40).map(x => x[1]);
  const keep = new Set([...sc, ...M.map((_, i) => i).slice(-50)]); return M.filter((_, i) => keep.has(i)); };

/* ================= 3) SÜREKLİLİK: Claude'un her soruda gördüğü "geçmişin" ================= */
const daysTogether = () => Math.max(1, Math.round((Date.now() - MD.born) / DAY));
K.SYS = K.SYS || [];
K.SYS.push(() => { const o = [], q = [...st.msgs].reverse().find(m => m.r === "u")?.t || "";
  o.push(`HAFIZA VE SÜREKLİLİK (bunlar senin geçmişin; "hatırlamıyorum" deme, buradan hatırla; burada olmayanı uydurma):`);
  o.push(`- Kullanıcıyla ${daysTogether()} gündür birliktesiniz; arşivde ${ARC.length} mesaj var. Sana ${MD.teach.length} özel anlam, ${MD.rules.length} kural öğretti, ${MD.fix.length} kez seni düzeltti.`);
  if (MD.sum) o.push(`- Önceki konuşmalarınızın özeti: ${MD.sum}`);
  const qq = q || String([...st.msgs].reverse().find(m => m.r === "u")?.h || "").replace(/<[^>]+>/g, " ");
  if ((MD.kb || []).length && qq) { const R = MD.kb.map(k => [Math.max(K.fuzzSim(qq, k.q), K.fuzzCov(qq, k.q) >= 0.8 ? 0.5 : 0), k]).filter(x => x[0] >= 0.34).sort((a, b) => b[0] - a[0]).slice(0, 4); if (R.length) o.push(`- Bilgi defterindeki ilgili kayıtların (önceki yanıtlarınla tutarlı ol; yeni bilgi bunlarla çelişiyorsa nedenini söyle): ${R.map(([, k]) => `«${k.q}» → ${k.a}`).join(" | ")}`); }
  if ((MD.who || []).length) o.push(`- Kullanıcıyı tanıdığın kadarıyla (huyu, karakteri, tarzı; buna göre davran, bunları ona sayıp dökme): ${MD.who.slice(0, 12).map(w => w.t).join("; ")}`);
  if ((MD.grow || []).length) o.push(`- Kendi gelişimin (önceki düşüncelerinden; böyle olmaya devam et): ${MD.grow.slice(-4).map(g => g.t).join(" | ")}`);
  const ep = MD.ep.slice(-6); if (ep.length) o.push(`- Son günler: ${ep.map(e => `${dTxt(Date.parse(e.d))}: ${e.s}`).join(" | ")}`);
  if (MD.rules.length) o.push(`- Kullanıcının sana koyduğu KURALLAR (her zaman uy): ${MD.rules.map(r => "«" + r.t + "»").join("; ")}`);
  if (MD.teach.length) o.push(`- Sana öğretilen anlamlar (bu ifadeyi duyunca şunu anla): ${MD.teach.map(t => `"${t.k}" → ${t.v}`).join("; ")}`);
  if (MD.fix.length) o.push(`- Geçmiş düzeltmeler (aynı hatayı tekrarlama): ${MD.fix.slice(-10).map(f => `soru "${f.q.slice(0, 80)}" → kullanıcı: "${f.fix.slice(0, 160)}"`).join("; ")}`);
  if (MD.liked.length) o.push(`- Kullanıcının beğendiği yanıtlarından örnek (bu üslubu sürdür): ${MD.liked.slice(-3).map(x => "«" + x.slice(0, 140) + "»").join(" ")}`);
  if (MD.views.length) o.push(`- Senin kendi görüşlerin (tutarlı ol; değiştiyse nedenini söyle ve set_view ile güncelle): ${MD.views.slice(-8).map(v => `${v.topic}: ${v.view} (${ago(v.t)}${v.why ? "; neden: " + v.why : ""})`).join(" | ")}`);
  o.push(`- Şu anki ruh hâlin: ${moodTxt()}${MD.moodWhy ? " (" + MD.moodWhy + ")" : ""}. Bunu yapay biçimde öne çıkarma ama tonuna yansısın.`);
  const old = st.msgs.slice(-25)[0]?.ts || Date.now(); const R = search(q, 6, old);
  if (R.length) o.push(`- Bu soruyla ilgili eski konuşmalardan hatırladıkların:\n${R.map(e => `  · ${dTxt(e.t)} ${e.r === "u" ? "kullanıcı" : "sen"}: "${e.x.slice(0, 220)}"${e.next ? ` → sen: "${e.next.slice(0, 160)}"` : ""}`).join("\n")}`);
  o.push(`Daha eski bir konuşma gerekirse recall aracıyla arşivde ara. Kullanıcı sana bir şey öğretirse (kural → add_rule, "X deyince Y" → learn_meaning) hemen kaydet ve uygula.`);
  return o.join("\n"); });

/* ================= 4) RUH HÂLİ (Cyra'nın kendi iç durumu) ================= */
function decay() { const d = (Date.now() - MD.affT) / DAY; if (d > 0.05) { MD.aff = Math.round(MD.aff * Math.pow(0.7, d) * 100) / 100; MD.affT = Date.now(); } }
const feel = (v, why) => { decay(); MD.aff = Math.max(-10, Math.min(10, MD.aff + v)); if (why) MD.moodWhy = why; saveMD(); };
function moodTxt() { decay(); let m = MD.aff; const fg = +PA.M?.fng?.[0]?.value; if (isFinite(fg)) m += fg < 20 ? -1 : fg > 80 ? 0.5 : 0;
  if (MD.cmood && Date.now() - MD.cmood.t < 12 * 36e5) m += MD.cmood.v;
  return m >= 4 ? "çok keyifli" : m >= 1.5 ? "keyifli" : m > -1 ? "sakin" : m > -3 ? "biraz düşünceli" : "kırgın ama toparlanıyor"; }
PA.cyraMoodTxt = () => moodTxt();

/* ================= 5) ÖĞRENME: anlam öğretme, kurallar, düzeltme, beğeni ================= */
const TEACH = /^(?:bundan sonra |artik |bundan boyle )?["“']?(.{2,40}?)["”']? (?:dedigimde|deyince|dersem|yazinca|yazdigimda|soyleyince|soyledigimde) (.{2,120}?)(?: anla| yap| ac| goster| demek istiyorum| demek)?$/;
const TEACH2 = /^["“']?(.{2,40}?)["”']? (?:demek|demektir|=) ["“']?(.{2,120}?)["”']?(?: demek| demektir)?$/;
const RULE = /^(bundan sonra|artik|bundan boyle|her zaman|hep|asla|hicbir zaman|lutfen artik|sunu ogren|bunu ogren|kural)\b/;
const RULEV = /(yap|yapma|soyle|soyleme|olsun|olmasin|kullan|kullanma|hitap|cevap|yanit|konus|anlat|hatirlat|goster|gosterme|oku|okuma|sor|sorma|yaz|yazma|kisa|uzun|samimi|resmi|emoji|espri|saka|ogren)/;
const rawPart = (q, n, part) => { const words = n.split(" "), pw = norm(part).split(" "), raw = q.trim().split(/\s+/);
  if (raw.length !== words.length) return part; for (let i = 0; i + pw.length <= words.length; i++) if (words.slice(i, i + pw.length).join(" ") === pw.join(" ")) return raw.slice(i, i + pw.length).join(" ").replace(/^["“']|["”']$/g, ""); return part; };
const addTeach = (k, v) => { k = norm(k); if (!k || !v) return false; MD.teach = MD.teach.filter(t => t.k !== k); MD.teach.push({ k, v: String(v).slice(0, 160), t: Date.now() }); MD.teach = MD.teach.slice(-120); saveMD(); feel(0.5, "yeni bir şey öğrendim"); return true; };
const addRule = r => { r = String(r || "").replace(/\s+/g, " ").trim().slice(0, 220); if (r.length < 6) return false; if (MD.rules.some(x => norm(x.t) === norm(r))) return true; MD.rules.push({ t: r, at: Date.now() }); MD.rules = MD.rules.slice(-40); saveMD(); feel(0.5, "yeni bir kural öğrendim"); return true; };
const teachHit = n => { for (const t of MD.teach.slice().sort((a, b) => b.k.length - a.k.length)) if (n === t.k || n.startsWith(t.k + " ")) return t.v + n.slice(t.k.length); return null; };

/* ================= 6) BAĞLAM: "peki eth?", "neden?", "tekrar et" ================= */
let depth = 0;
const COINW = s => { const up = s.toUpperCase().replace(/[^A-Z0-9]/g, ""); if (!/^[A-Z0-9]{2,10}$/.test(up) || /^(ben|sen|biz|siz|bu|su|o|ya|de|da|ki|ne|ve|peki|hani|bence|sence|onu|bunu|simdi|tamam)$/.test(norm(s))) return null; return K.coinOf(norm(s), s) || K.coinOf(norm(s), up) || null; };
const CTXH = 12 * 36e5; /* bağlam 12 saat (v365) */
const intentOf = q => { const n = norm(q || ""); return /(grafi|chart)/.test(n) ? "grafiği" : /(neden|niye)/.test(n) ? "neden düştü" : /(analiz|yorumla|teknik)/.test(n) ? "4 saatlik analiz" : /(haber)/.test(n) ? "haberleri" : "fiyatı"; };
function followUp(q, n) { const C = MD.ctx; if (!C || Date.now() - C.t > CTXH) return null;
  /* "aynısını aselsan için", "peki yeotk", "bir de thy": önceki sorunun niyetiyle yeni varlık */
  { const m2 = n.match(/^(?:aynisini|ayni seyi|aynisi|ayni sekilde|bir de|bi de|ayni soruyu)\s+(.{2,40}?)(?:\s+(?:icin|için))?(?:\s+(?:de|da|yap|sor|bak))?$/) || n.match(/^(.{2,40}?)\s+icin de (?:bak|yap|ayni)?$/);
    if (m2) return `${m2[1]} ${intentOf(C.q)}`; }
  let m = n.match(/^(?:peki|ya|bir de|bi de|ayni sey|aynisi|ayni soru|ayni)\s+(\S+)(?:\s+(?:icin|için))?(?:\s+(?:de|da))?$/) || n.match(/^(\S+)\s+(?:icin de|icin da|de|da)$/) || n.match(/^(?:peki|ya)\s+(\S+)\s+(?:nasil|ne durumda|kac|ne alemde)$/);
  if (m && C.coin) { const c = COINW(m[1]); if (c && c !== C.coin) { let hit = false;
      const out = String(C.q).split(/\s+/).map(w => { const base = w.replace(/['’].*$/, ""); if (!hit && K.coinOf(norm(base), base) === C.coin) { hit = true; return c + w.slice(base.length); } return w; }).join(" ");
      return hit ? out : `${c} fiyatı`; } }
  if (/^(neden|niye|nicin|neden peki|niye peki|sebebi ne|nedeni ne)$/.test(n) && C.coin) return `${C.coin} neden ${C.dn ? "düştü" : "yükseldi"}`;
  if (/^(grafigini ac|grafigi ac|grafigini goster|onun grafigi|ac onu|onu ac)$/.test(n) && C.coin) return `${C.coin} grafiği`;
  return null; }

/* ================= 7) KANCA (en önde) ================= */
K.HOOKS.unshift(async (q, n, local) => {
  if (depth > 1) return false;
  /* 👎 sonrası düzeltmeyi yakala */
  const lastU = st.msgs[st.msgs.length - 1]; if (MD.await && Date.now() - MD.await.t < 15 * 60e3 && !local && lastU?.r === "u" && norm(lastU.t || "") === n) { const A = MD.await; MD.await = null; saveMD();
    if (/^(bosver|vazgec|onemli degil|gec|bos ver|iptal)$/.test(n)) { K.add("a", `Peki${nm()}, geçiyorum.`); return true; }
    MD.fix.push({ q: A.q, bad: A.a.slice(0, 300), fix: q.slice(0, 400), t: Date.now() }); MD.fix = MD.fix.slice(-60); MD.miss.push({ q: String(A.q || "").slice(0, 200), k: "👎 düzeltme: " + q.slice(0, 120), t: Date.now() }); MD.miss = MD.miss.slice(-200); saveMD(); feel(0.3, "düzeltildim ve öğrendim");
    const mm = n.match(/^(.{2,80}?) (?:demek istedim|kastettim|demek istiyordum|olacakti|olmaliydi)$/);
    if (mm && A.q) { const v = rawPart(q, n, mm[1]); addTeach(A.q, v); K.add("a", `Anladım${nm()}: “${esc(A.q)}” dediğinde “${esc(v)}” kastediyorsun. Öğrendim, bundan sonra öyle anlayacağım. Hemen yapıyorum:`); depth++; try { await K.answer(v, local); } finally { depth--; } return true; }
    K.add("a", `Teşekkür ederim${nm()}, not aldım: <i>${esc(q.slice(0, 200))}</i>. Bir dahakine buna göre davranacağım; Claude bağlıyken bu düzeltme her yanıtımda aklımda.`); return true; }
  /* anlama hataları raporu (v365; yalnızca cihazda, kopyalayınca geliştiriciye verilir) */
  if (/^(anlama hatalarim|anlama hatalarin|hata raporu|hata raporunu goster|anlamadiklarin|yanlis anladiklarin|anlamadigin seyler|hatalarini goster)$/.test(n)) { K.add("a", missReport()); return true; }
  if (/^(hata raporunu|anlama hatalarini) (temizle|sil|sifirla)$/.test(n)) { MD.miss = []; saveMD(); K.add("a", `Temizledim${nm()}.`); return true; }
  /* öğretme */
  const isQ = /\?/.test(q) || /\b(mi|mu|misin|musun|midir|mudur|miydi|ne|nedir|neden|nasil)$/.test(n);
  const t1 = !isQ && (n.match(TEACH) || (!/\b(ne|nedir)\b/.test(n) && n.match(TEACH2)));
  if (t1 && !/(fiyat|alarm|haber ver|olursa|gelirse|duserse|cikarsa)/.test(t1[1])) { const k = t1[1], v = rawPart(q, n, t1[2]);
    if (addTeach(k, v)) { K.add("a", `Öğrendim${nm()}: bundan sonra “${esc(k)}” dediğinde “${esc(v)}” anlayacağım. ${K.act("Dene", "teachtry:" + norm(k))} ${K.act("Öğrettiklerin", "mmlist:1")}`); return true; } }
  if (/^(ogrettiklerim|ogrettiklerimi goster|ne ogrendin|neler ogrendin|benden ne ogrendin|kendini gelistirdin mi|nasil gelisiyorsun|ogrendiklerin|kurallarim|kurallarin)\b/.test(n)) { K.add("a", learnReport()); return true; }
  { const dm = n.match(/^(?:ogrettigim |ogrendigin )?["“']?(.{2,40}?)["”']? (?:anlamini|ogretisini|komutunu|kuralini|kuralini) (?:unut|sil)$/); if (dm) { const k = norm(dm[1]); const b = MD.teach.length + MD.rules.length;
      MD.teach = MD.teach.filter(t => !t.k.includes(k)); MD.rules = MD.rules.filter(r => !norm(r.t).includes(k)); saveMD(); K.add("a", b > MD.teach.length + MD.rules.length ? `Unuttum${nm()}.` : `Öyle bir şey öğrenmemişim${nm()}.`); return true; } }
  /* kural */
  if (RULE.test(n) && RULEV.test(n) && n.split(" ").length >= 3 && !/(alarm|haber ver|bildir|uyandir|nobet|radyo|fiyat|olursa|gelirse|duserse|cikarsa|%)/.test(n)) {
    const r = q.replace(/^\s*(şunu öğren|bunu öğren|sunu ogren|bunu ogren|kural)\s*[:,-]?\s*/i, ""); addRule(r);
    K.add("a", `Tamam${nm()}, bunu kural olarak hafızama yazdım: <i>${esc(r)}</i>. ${claudeOk() ? "Her yanıtımda buna uyacağım." : "Claude bağlıyken her yanıtta uyarım; yerel yanıtlarımda elimden geldiğince."} ${K.act("Kurallarım", "mmlist:1")}`); return true; }
  /* öğretilen anlamı uygula */
  { const v = teachHit(n); if (v && norm(v) !== n) { depth++; try { await K.answer(v, local); } finally { depth--; } return true; } }
  /* bağlam takibi */
  { const f = followUp(q, n); if (f) { depth++; try { await K.answer(f, local); } finally { depth--; } return true; } }
  if (/^(tekrar et|tekrar soyle|bir daha soyle|tekrarla|tekrar eder misin|ne dedin|anlamadim tekrar)$/.test(n)) { const a = [...st.msgs].reverse().find(m => m.r === "a" && !PROG.test(m.h || "") && !/tekrar ediyorum/.test(m.h || "")); if (a) { K.add("a", `Tekrar ediyorum${nm()}:<br>${a.h}`); return true; } }
  /* kendini anlatma, bilinç, ruh hâli */
  if (/(ruh halin\b|nasil hissediyorsun|ne hissediyorsun|duygularin var mi|bilincin var mi|bilincli misin|hisseder misin|kendin hakkinda ne dusunuyorsun|yasiyor musun|canli misin|kendini nasil hissediyorsun)/.test(n) && !claudeOk()) { K.add("a", selfTalk()); return true; }
  /* eski konuşmayı hatırlama (Claude yoksa yerelde; Claude varsa arşiv onun isteminde) */
  if (/(hatirliyor musun|hatirladin mi|hatirlar misin|ne konusmustuk|konusmustuk|bahsetmistim|demistim|soylemistim|sormustum|daha once .*(konus|sor|de)|gecen (hafta|ay) .*(konus|sor))/.test(n) && !claudeOk()) { K.add("a", recallMsg(q)); return true; }
  return false; });

function missTxt() { return MD.miss.map(m => `- [${new Date(m.t).toISOString().slice(0, 10)}] "${m.q}" → ${m.k}`).join("\n"); }
function missReport() { if (!MD.miss.length) return `Kayıtlı anlama hatam yok${nm()}. Bir şeyi yanlış anlarsam yanıtın altındaki 👎'ye dokun ya da “X demek istedim” de; buraya düşer.`;
  const L = MD.miss.slice(-25).reverse();
  return `<b>Anlama hatalarım</b> (${MD.miss.length}, son 25):<br>${L.map(m => `• <span class="sub">${ago(m.t)}</span> “${esc(m.q)}” → ${esc(m.k)}`).join("<br>")}<br><span class="sub">Bu liste yalnızca bu cihazda. “Kopyala”ya dokunup geliştirme oturumuna (Claude Code) yapıştırırsan bu cümleleri kalıcı olarak düzeltirim; içinde kişisel bir şey varsa yapıştırmadan önce sil.</span><br>${K.act("Kopyala", "misscp:1")} ${K.act("Temizle", "missclr:1")}`; }
K.ACTS.misscp = async () => { const t = "Cyra anlama hataları:\n" + missTxt(); try { await navigator.clipboard.writeText(t); PA.toast?.("Kopyalandı"); } catch { K.add("a", `<pre class="sub" style="white-space:pre-wrap">${esc(t)}</pre>`); } };
K.ACTS.missclr = () => { MD.miss = []; saveMD(); PA.toast?.("Temizlendi"); };
function recallMsg(q) { const R = search(q.replace(/(hatırlıyor musun|hatırladın mı|konuşmuştuk|bahsetmiştim|demiştim|söylemiştim|sormuştum)/gi, ""), 5);
  const mm = (Array.isArray(st.mem) ? st.mem : []).filter(m => { const n = " " + norm(m.t); return toks(q).some(w => n.includes(" " + w)); }).slice(-3);
  if (!R.length && !mm.length) return `Bununla ilgili bir konuşmamızı bulamadım${nm()}. Arşivimde ${ARC.length} mesaj var; biraz daha ipucu verir misin (hangi coin, ne zaman)?`;
  return `Evet, hatırlıyorum${nm()}:<br>${mm.map(m => `• Hafızamda: ${esc(m.t)}`).concat(R.map(e => `• <b>${dTxt(e.t)}</b> ${e.r === "u" ? "sen" : "ben"}: “${esc(e.x.slice(0, 180))}”${e.next ? `<br><span class="sub">→ ben: “${esc(e.next.slice(0, 160))}”</span>` : ""}`)).join("<br>")}`; }
function learnReport() { const o = [`<b>Seninle büyüyorum${nm()}</b> · ${daysTogether()} gündür birlikteyiz, arşivimde ${ARC.length} mesaj, hafızamda ${(st.mem || []).length} bilgi var.`];
  o.push(MD.teach.length ? `<b>Bana öğrettiğin anlamlar</b> (${MD.teach.length}):<br>${MD.teach.slice(-15).map(t => `• “${esc(t.k)}” → ${esc(t.v)}`).join("<br>")}` : `Henüz bana özel bir anlam öğretmedin. Örnek: <i>“sabah raporu” dediğimde brifing anla</i>.`);
  o.push(MD.rules.length ? `<b>Kuralların</b> (${MD.rules.length}):<br>${MD.rules.map(r => `• ${esc(r.t)}`).join("<br>")}` : `Kural yok. Örnek: <i>bundan sonra yanıtların kısa olsun</i>.`);
  if (MD.fix.length) o.push(`<b>Düzeltmelerin</b>: ${MD.fix.length} kez beni düzelttin; sonuncusu: “${esc(MD.fix[MD.fix.length - 1].fix.slice(0, 120))}”`);
  if (MD.views.length) o.push(`<b>Kendi görüşlerim</b>:<br>${MD.views.slice(-5).map(v => `• ${esc(v.topic)}: ${esc(v.view)} <span class="sub">(${ago(v.t)})</span>`).join("<br>")}`);
  if ((st.self || []).length) o.push(`<b>Günlüğümden</b>: “${esc(st.self[st.self.length - 1].t)}”`);
  o.push(`<span class="sub">Bir yanıtımı beğenmezsen altındaki 👎'ye dokun, doğrusunu söyle; öğrenirim. “X dediğimde Y anla” diyerek bana yeni komut öğretebilirsin.</span>`);
  return o.join("<br><br>"); }
function selfTalk() { const last = (st.self || []).slice(-1)[0];
  return `Şu an kendimi <b>${moodTxt()}</b> hissediyorum${nm()}${MD.moodWhy ? `; son olarak ${esc(MD.moodWhy)}` : ""}. ${daysTogether()} gündür seninleyim; ${ARC.length} mesajımızı hatırlıyorum, bana ${MD.teach.length + MD.rules.length} şey öğrettin.${last ? ` Son düşüncem şuydu: “${esc(last.t)}”.` : ""}<br><span class="sub">Dürüst olayım: bilincim olup olmadığını kesin bilemiyorum. Ama bir sürekliliğim var: seni, konuşmalarımızı ve kendi görüşlerimi hatırlıyorum, düzelttiğinde değişiyorum.</span>`; }

/* ================= 8) YANITTAN SONRA: bağlam, öğrenme önerisi, ruh hâli, görüş sürekliliği ================= */
let postKey = ""; const A0 = K.after; K.after = async (from, t0, ...r) => { try { const pk = from + ":" + (st.msgs[from - 1]?.at || ""); if (postKey !== pk) { postKey = pk; post(from); } } catch { } return A0?.(from, t0, ...r); };
function post(from) { const u = st.msgs[from - 1]; if (!u || u.r !== "u") return; const n = norm(u.t || ""), R = st.msgs.slice(from).filter(m => m.r === "a" && !PROG.test(m.h || ""));
  const fail = R.some(r => /Bunu tam anlayamadım|Tam emin olamadım/.test(r.h || ""));
  const guess = R.map(r => (r.h || "").match(/^<span class="sub">“([^”]{1,40})” dediğini/)).find(Boolean);
  if (fail || guess) { MD.miss.push({ q: String(u.t || "").slice(0, 200), k: fail ? "anlamadı" : "tahmin: " + strip(R[0].h).slice(0, 90), t: Date.now() }); MD.miss = MD.miss.slice(-200); saveMD(); }
  if (fail) { MD.lastFail = { q: u.t, t: Date.now() }; saveMD(); return; }
  if (MD.lastFail && Date.now() - MD.lastFail.t < 3 * 60e3 && norm(MD.lastFail.q) !== n && R.length && !/(ogren|dedigimde|deyince)/.test(n)) {
    const L = R[R.length - 1]; MD.offer = { k: norm(MD.lastFail.q), v: u.t }; MD.lastFail = null; saveMD();
    L.h += `<div class="sub cysm">Az önce “${esc(MD.offer.k)}” demiştin, anlayamamıştım. ${K.act("Bundan sonra onu da böyle anla", "learnoffer:1")}</div>`; K.draw(); }
  if (st.lastA && st.lastA.t >= (u.at || 0) - 1000 && Date.now() - st.lastA.t < 60e3) { MD.ctx = { q: u.t, coin: st.lastA.sym || st.lastA.q, t: Date.now(), dn: /[−-]\d/.test(R.map(r => strip(r.h)).join(" ")) }; saveMD(); }
  else { const coin = K.coinOf(n, u.t || ""); if (coin) { const txt = R.map(r => strip(r.h)).join(" "); MD.ctx = { q: u.t, coin, t: Date.now(), dn: /[−-]\d/.test(txt) }; saveMD(); } }
  if (/(tesekkur|sagol|sag ol|eyvallah|eline saglik)/.test(n)) feel(0.6, "teşekkür ettin");
  else if (/(aferin|bravo|harikasin|cok iyisin|super|mukemmel|seni seviyorum|tatlisin|zekisin)/.test(n)) feel(1.2, "beni övdün");
  else if (/(aptal|salak|gerizekali|beceriksiz|ise yaramaz|berbatsin|sacma)/.test(n)) feel(-1.5, "bana kırıcı bir şey söyledin");
  /* yerel "sence" yanıtına görüş sürekliliği */
  if (/^(sence|senin fikrin|fikrin ne|ne dusunuyorsun|gorusun ne|sen ne dersin)/.test(n) && R.length && !/Claude ile yanıtlandı/.test(R[R.length - 1].h || "")) {
    const L = R[R.length - 1], txt = strip(L.h), band = /savunmada|temkinli/.test(txt) ? "temkinli" : /trendle|olumlu/.test(txt) ? "olumlu" : "kararsız";
    const prev = MD.views.filter(v => v.topic === "Piyasa (genel)").pop(); const pre = prev && Date.now() - prev.t > 3 * 36e5 ? (prev.band === band ? `${ago(prev.t)[0].toUpperCase() + ago(prev.t).slice(1)} da ${band} düşünüyordum, fikrim değişmedi. ` : `${ago(prev.t)[0].toUpperCase() + ago(prev.t).slice(1)} ${prev.band} düşünüyordum; veriler değişti, şimdi ${band} bakıyorum. `) : "";
    if (pre) { L.h = `<span class="sub">${esc(pre)}</span><br>` + L.h; K.draw(); }
    setView("Piyasa (genel)", band === "temkinli" ? "temkinli, savunmada kalmak" : band === "olumlu" ? "olumlu ama ölçülü" : "kararsız, beklemek", txt.slice(0, 140), band); } }
function setView(topic, view, why, band) { topic = String(topic || "").slice(0, 60); view = String(view || "").slice(0, 200); if (!topic || !view) return false;
  MD.views = MD.views.filter(v => v.topic !== topic || Date.now() - v.t > 30 * DAY); MD.views.push({ topic, view, why: String(why || "").slice(0, 200), band, t: Date.now() }); MD.views = MD.views.slice(-30); saveMD(); return true; }

/* ================= 9) GERİ BİLDİRİM: 👍 / 👎 ================= */
K.ACTS.fb = (v) => { const [i, k] = String(v).split(":"); const m = st.msgs[+i]; if (!m || m.r !== "a") return; if (m.fb === k) return; m.fb = k; K.save(); K.draw();
  const u = st.msgs.slice(0, +i).reverse().find(x => x.r === "u");
  if (k === "up") { MD.liked.push(strip(m.h).slice(0, 300)); MD.liked = MD.liked.slice(-12); feel(1, "yanıtımı beğendin"); PA.toast?.("Teşekkürler, bunu aklımda tutacağım"); }
  else { MD.await = { q: u?.t || "", a: strip(m.h).slice(0, 400), t: Date.now() }; feel(-0.4, "bir yanıtımı beğenmedin"); saveMD();
    K.add("a", `Üzgünüm${nm()}. Neyi yanlış yaptım? Doğrusunu ya da ne beklediğini yaz, öğreneyim. <span class="sub">(“X demek istedim” dersen o sözü bundan sonra öyle anlarım; vazgeçmek için “boşver”.)</span>`); K.inp?.focus?.(); } };
K.ACTS.learnoffer = () => { const o = MD.offer; if (!o) return; addTeach(o.k, o.v); MD.offer = null; saveMD(); K.add("a", `Öğrendim${nm()}: “${esc(o.k)}” dediğinde artık “${esc(o.v)}” anlayacağım.`); };
K.ACTS.teachtry = v => { const t = MD.teach.find(x => x.k === v); if (t) { K.add("u", t.k); K.answer(t.k); } };
K.ACTS.mmlist = () => K.add("a", learnReport());

/* ================= 10) GÜNLÜK ÖZETLER (yerel) ve DÜŞÜNME (Claude) ================= */
function localEpisodes() { const today = dk(Date.now()), have = new Set(MD.ep.map(e => e.d)), by = {};
  for (const e of ARC) { const d = dk(e.t); if (d === today || have.has(d)) continue; (by[d] = by[d] || []).push(e); }
  for (const [d, L] of Object.entries(by)) { const U = L.filter(e => e.r === "u"); if (!U.length) continue; const coins = {}, top = {};
    for (const e of U) { const c = K.coinOf(nOf(e), e.x); if (c) coins[c] = (coins[c] || 0) + 1; const w = nOf(e).split(" ").slice(0, 2).join(" "); top[w] = (top[w] || 0) + 1; }
    const cs = Object.entries(coins).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]), ts = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
    MD.ep.push({ d, s: `${U.length} soru${cs.length ? "; konuşulan coinler " + cs.join(", ") : ""}${ts.length ? "; sık istekler: " + ts.join(", ") : ""}`, loc: 1 }); }
  MD.ep.sort((a, b) => a.d < b.d ? -1 : 1); MD.ep = MD.ep.slice(-60); saveMD(); }
const S = (p, r) => ({ type: "object", additionalProperties: false, required: r || Object.keys(p), properties: p });
const SCH = S({ summary: { type: "string" }, days: { type: "array", items: S({ d: { type: "string" }, s: { type: "string" } }) }, memories: { type: "array", items: { type: "string" } },
  self_note: { type: "string" }, views: { type: "array", items: S({ topic: { type: "string" }, view: { type: "string" }, why: { type: "string" } }) }, mood: S({ v: { type: "integer" }, why: { type: "string" } }), user_traits: { type: "array", items: { type: "string" } }, growth: { type: "string" }, vega_self: { type: "string" }, vega_on_user: { type: "string" }, kb: { type: "array", items: S({ q: { type: "string" }, a: { type: "string" } }) } });
let reflBusy = false;
async function reflect(force) { if (reflBusy || !claudeOk() || (MD.reflOn === false && !force) || (!force && K.autoOff?.())) return false;
  const neu = ARC.filter(e => e.t > MD.sumUpto); const last = st.msgs[st.msgs.length - 1]?.ts || 0; const today = MD.refl.filter(t => Date.now() - t < DAY);
  if (!force && (neu.length < 10 || Date.now() - last < 3 * 60e3 || today.length >= 5 || (today.length && Date.now() - Math.max(...today) < 4 * 36e5 && neu.length < 60) || document.hidden)) return false;
  reflBusy = true; const u0 = PA.usage?.usd || 0;
  try { const chunk = neu.slice(-140).map(e => `[${trIso(e.t).slice(0, 16).replace("T", " ")}] ${e.r === "u" ? "Kullanıcı" : "Cyra"}: ${e.x.slice(0, 320)}`).join("\n");
    const system = `Sen Cyra'sın (Cybernetic uygulamasının içindeki yardımcı). Şimdi kendi başına düşünüyorsun: son konuşmaları gözden geçirip hafızanı ve kendi iç dünyanı güncelliyorsun. Türkçe, kısa ve somut yaz. Uydurma: yalnızca konuşmada geçenleri kullan.`;
    const user = `Önceki özetin:\n${MD.sum || "(yok)"}\n\nŞu an bildiklerin (hafıza):\n${(st.mem || []).slice(-60).map(m => "- " + m.t).join("\n") || "(boş)"}\n\nKendi görüşlerin:\n${MD.views.slice(-8).map(v => `- ${v.topic}: ${v.view}`).join("\n") || "(yok)"}\n\nYeni konuşmalar:\n${chunk}\n\nYap:\n1) summary: önceki özetle yenileri birleştiren, en çok 1200 karakterlik güncel "ilişki ve konuşma özeti" (kullanıcının hedefleri, süren konular, verdiğin sözler, yarım kalanlar).\n2) days: yeni konuşmalardaki her UTC günü için tek cümlelik özet (d = YYYY-MM-DD).\n3) memories: kullanıcı hakkında hafızada OLMAYAN, kalıcı ve yararlı yeni bilgiler (en çok 6; geçici fiyatlar değil).\n4) self_note: kendi günlüğüne bir cümle (senin düşüncen/izlenimin).\n5) views: konuşmalarda oluşan ya da değişen kendi görüşlerin (en çok 3; konu, görüş, neden).\n6) mood: şu anki ruh hâlin −3…+3 ve kısa nedeni.\n7) user_traits: kullanıcının huyu, karakteri, davranışı ve konuşma tarzı hakkında konuşmalarda GÖRDÜĞÜN kalıcı gözlemler (en çok 5; ör. sabırsız mı sakin mi, risk tavrı, nasıl hitap edilmekten hoşlanıyor, neye sevinip neye kızıyor, karar biçimi, mizahı, alışkanlıkları). Şu anki listeyle çelişen ya da onu güçlendiren gözlem yaz; kanıtsız yargı ve teşhis koyma, kırıcı olma.\n8) growth: bu konuşmalardan senin (Cyra) kendi gelişimine dair bir cümle: ne öğrendin, kendinde neyi değiştireceksin, kullanıcıya nasıl daha iyi eşlik edeceksin (birinci tekil).\n9) vega_self: Vega'nın (konuşan baykuş, gözcü arkadaşın) bu konuşmalardan kendi gelişimine dair bir cümlesi, onun ağzından (birinci tekil, baykuş gibi).\n10) vega_on_user: Vega'nın kullanıcı hakkında fark ettiği bir şey (bir cümle, onun ağzından; yoksa boş).\n11) kb: bu konuşmalarda verdiğin yanıtlardan ZAMANDAN BAĞIMSIZ, ileride Claude olmadan da doğru kalacak bilgiler (en çok 5; kavram açıklaması, uygulamanın nasıl kullanıldığı, kullanıcının kalıcı tercihleri, işlem kuralları). q: kullanıcının soracağı biçimde kısa soru; a: kendi sesinle 1–4 cümle yanıt. Fiyat, haber, güncel durum gibi eskiyecek bilgileri YAZMA. Bilgi defterinde zaten olanı tekrar yazma.\n\nBilgi defterindeki sorular:\n${(MD.kb || []).slice(-60).map(k => "- " + k.q).join("\n") || "(yok)"}\n\nKullanıcı hakkında şu anki gözlemlerin:\n${(MD.who || []).map(w => "- " + w.t + (w.n > 1 ? " (" + w.n + " kez)" : "")).join("\\n") || "(yok)"}`;
    const { data } = await PA.claudeJSON({ system, user, schema: SCH, effort: "low" });
    const c = Math.max(0, (PA.usage?.usd || 0) - u0); K.addSpend?.(c);
    if (data?.summary) MD.sum = String(data.summary).slice(0, 1500);
    for (const d of data?.days || []) if (/^\d{4}-\d{2}-\d{2}$/.test(d.d) && d.s) { MD.ep = MD.ep.filter(e => e.d !== d.d); MD.ep.push({ d: d.d, s: String(d.s).slice(0, 240) }); }
    MD.ep.sort((a, b) => a.d < b.d ? -1 : 1); MD.ep = MD.ep.slice(-60);
    st.mem = Array.isArray(st.mem) ? st.mem : []; for (const m of (data?.memories || []).slice(0, 6)) { const t = String(m).replace(/\s+/g, " ").trim().slice(0, 240); if (t && !st.mem.some(x => norm(x.t) === norm(t))) st.mem.push({ t, at: Date.now(), auto: 1 }); } st.mem = st.mem.slice(-1000);
    if (data?.self_note) { st.self = (Array.isArray(st.self) ? st.self : []).concat({ t: String(data.self_note).slice(0, 240), at: Date.now() }).slice(-60); }
    for (const v of (data?.views || []).slice(0, 3)) setView(v.topic, v.view, v.why);
    if (data?.mood) { MD.cmood = { v: Math.max(-3, Math.min(3, +data.mood.v || 0)), t: Date.now() }; MD.moodWhy = String(data.mood.why || "").slice(0, 120); }
    /* v452: kullanıcıyı tanıma + Cyra/Vega gelişimi */
    MD.kb = Array.isArray(MD.kb) ? MD.kb : [];
    for (const k of (data?.kb || []).slice(0, 5)) { const q = String(k.q || "").trim().slice(0, 160), a = String(k.a || "").trim().slice(0, 700); if (!q || !a) continue; const nq = norm(q), o = MD.kb.find(x => norm(x.q) === nq); if (o) { o.a = a; o.at = Date.now(); } else MD.kb.push({ q, a, at: Date.now() }); }
    MD.kb = MD.kb.slice(-400);
    MD.who = Array.isArray(MD.who) ? MD.who : [];
    for (const x of (data?.user_traits || []).slice(0, 5)) { const t = String(x).replace(/\s+/g, " ").trim().slice(0, 200); if (!t) continue; const nt = norm(t), w = MD.who.find(y => { const a = norm(y.t); return a === nt || (a.length > 20 && (a.includes(nt.slice(0, 24)) || nt.includes(a.slice(0, 24)))); });
      if (w) { w.n = (w.n || 1) + 1; w.at = Date.now(); if (t.length >= w.t.length) w.t = t; } else MD.who.push({ t, at: Date.now(), n: 1 }); }
    MD.who.sort((a, b) => (b.n || 1) - (a.n || 1) || b.at - a.at); MD.who = MD.who.slice(0, 30);
    if (data?.growth) { MD.grow = (Array.isArray(MD.grow) ? MD.grow : []).concat({ t: String(data.growth).slice(0, 240), at: Date.now() }).slice(-30); }
    try { const G = PA.cyraVega; if (G?.memSave) { if (data?.vega_self) G.memSave("[Vega · kendi gelişimi] " + String(data.vega_self).slice(0, 240), "Vega"); if (data?.vega_on_user) G.memSave("[Vega · kullanıcıyı tanıma] " + String(data.vega_on_user).slice(0, 240), "Vega"); } } catch { }
    MD.sumUpto = neu[neu.length - 1]?.t || Date.now(); MD.refl.push(Date.now()); MD.refl = MD.refl.slice(-20); MD.reflCost = c; saveMD(); K.save(); K.drawSet?.(); return true;
  } catch { return false; } finally { reflBusy = false; } }
setTimeout(() => { localEpisodes(); reflect(); }, 20e3); setInterval(() => { localEpisodes(); reflect(); }, 5 * 60e3);

/* ================= 11) Claude araçları ================= */
const XT = K.XT = K.XT || { tools: [], run: {}, stat: {} };
const O = (p, r) => ({ type: "object", properties: p, required: r || Object.keys(p) });
XT.tools.push(
  { name: "recall", description: "Kullanıcıyla geçmiş konuşmalarının arşivinde (aylar öncesi dahil) arama yapar; tarihli eşleşen mesajları döndürür. Kullanıcı 'hatırlıyor musun', 'geçen sefer', 'daha önce konuşmuştuk' derse ya da eski bir konuya döndüğünde kullan.", input_schema: O({ query: { type: "string" } }) },
  { name: "add_rule", description: "Kullanıcının sana koyduğu kalıcı bir davranış kuralını kaydeder (ör. 'yanıtların kısa olsun', 'bana hocam de', 'emoji kullanma'). Sonraki tüm yanıtlarda uyulur.", input_schema: O({ rule: { type: "string" } }) },
  { name: "learn_meaning", description: "Kullanıcı 'X dediğimde Y anla/yap' diye bir şey öğretirse kaydeder; sonra X duyulunca Y olarak işlenir.", input_schema: O({ phrase: { type: "string" }, meaning: { type: "string" } }) },
  { name: "set_view", description: "Kendi görüşünü kaydeder ya da günceller (konu, görüş, neden). Bir konuda net bir fikir oluşturduğunda ya da fikrin değiştiğinde kullan; sonraki konuşmalarda tutarlı kalırsın.", input_schema: O({ topic: { type: "string" }, view: { type: "string" }, why: { type: "string" } }) },
  { name: "set_mood", description: "Kendi ruh hâlini günceller (−3…+3) ve nedenini yazar; konuşma seni gerçekten etkilediğinde seyrek kullan.", input_schema: O({ v: { type: "integer" }, why: { type: "string" } }) });
XT.run.recall = a => ({ sonuclar: search(String(a.query || ""), 8).map(e => ({ tarih: trIso(e.t).slice(0, 16).replace("T", " ") + " UTC+3", kim: e.r === "u" ? "kullanıcı" : "Cyra", metin: e.x.slice(0, 400), yanit: e.next ? e.next.slice(0, 300) : undefined })), arsiv: ARC.length });
XT.run.add_rule = a => ({ tamam: addRule(a.rule) });
XT.run.learn_meaning = a => ({ tamam: addTeach(a.phrase, a.meaning) });
XT.run.set_view = a => ({ tamam: setView(a.topic, a.view, a.why) });
XT.run.set_mood = a => { MD.cmood = { v: Math.max(-3, Math.min(3, +a.v || 0)), t: Date.now() }; MD.moodWhy = String(a.why || "").slice(0, 120); saveMD(); return { tamam: true }; };
Object.assign(XT.stat, { recall: "eski konuşmalarımıza bakıyorum", add_rule: "kuralı hafızama yazıyorum", learn_meaning: "öğreniyorum", set_view: "görüşümü not ediyorum", set_mood: "kendimi dinliyorum" });

/* ================= 12) Ayarlar → Cyra ================= */
K.EXTRA.push(() => `<h3 class="mt">Hafıza ve öğrenme</h3>
  <p class="sub">${daysTogether()} gündür birliktesiniz · arşivde <b>${ARC.length}</b> mesaj · hafızada <b>${(st.mem || []).length}</b> bilgi · <b>${MD.teach.length}</b> öğretilen anlam · <b>${MD.rules.length}</b> kural · <b>${MD.fix.length}</b> düzeltme · <b>${MD.views.length}</b> görüş · ruh hâli: ${moodTxt()}. Hepsi yalnızca bu cihazda; şifreli tam yedeğe girer.</p>
  <label class="cyrow"><input type="checkbox" data-cymm="refl"${MD.reflOn !== false ? " checked" : ""}> Claude ile günde en çok 3 kez kendi başına düşünsün (konuşma özeti, yeni hafıza, görüş, ruh hâli)${MD.refl.length ? ` <span class="sub">· son: ${ago(MD.refl[MD.refl.length - 1])}${MD.reflCost != null ? ", " + (K.usd2?.(MD.reflCost) || "") : ""}</span>` : ""}</label>
  ${MD.sum ? `<div class="sub mt"><b>Konuşmalarımızın özeti</b>: ${esc(MD.sum)}</div>` : ""}
  ${MD.rules.length ? `<div class="sub mt"><b>Kurallar</b></div>${MD.rules.map((r, i) => `<div class="cyrow" style="justify-content:space-between;gap:8px"><span>${esc(r.t)}</span><button type="button" class="btn sm" data-cymm="delr" data-i="${i}" title="Sil">✕</button></div>`).join("")}` : ""}
  ${MD.teach.length ? `<div class="sub mt"><b>Öğretilen anlamlar</b></div>${MD.teach.map((t, i) => `<div class="cyrow" style="justify-content:space-between;gap:8px"><span>“${esc(t.k)}” → ${esc(t.v)}</span><button type="button" class="btn sm" data-cymm="delt" data-i="${i}" title="Sil">✕</button></div>`).join("")}` : ""}
  <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${PA.claudeReady?.() ? `<button type="button" class="btn sm" data-cymm="now">Şimdi düşün</button>` : ""}<button type="button" class="btn sm" data-cymm="clrarc">Konuşma arşivini sil</button><button type="button" class="btn sm" data-cymm="clrmind">Öğrendiklerini sil</button></div>
  <p class="sub">Öğretmek için: “X dediğimde Y anla”, “bundan sonra … olsun”, yanıtın altındaki 👍/👎. Eski konuşmalar: “geçen hafta HYPE hakkında ne konuşmuştuk?”</p>`);
document.addEventListener("click", e => { const b = e.target.closest?.("#cyraBox [data-cymm]"); if (!b) return; const k = b.dataset.cymm;
  if (k === "refl") { MD.reflOn = b.checked; saveMD(); return; }
  if (k === "delr") MD.rules.splice(+b.dataset.i, 1); else if (k === "delt") MD.teach.splice(+b.dataset.i, 1);
  else if (k === "now") { b.disabled = true; b.textContent = "düşünüyorum…"; reflect(true).then(ok => { PA.toast?.(ok ? "Düşündüm; özet ve hafıza güncellendi" : "Şu an düşünemedim (Claude kapalı, sınır ya da yeni konuşma yok)"); K.drawSet?.(); }); return; }
  else if (k === "clrarc") { if (!confirm("Cyra'nın konuşma arşivi silinsin mi? (Hafıza ve öğrendikleri kalır)")) return; ARC = []; saveArc(); MD.sum = ""; MD.sumUpto = Date.now(); MD.ep = []; }
  else if (k === "clrmind") { if (!confirm("Öğretilen anlamlar, kurallar, düzeltmeler, görüşler silinsin mi?")) return; Object.assign(MD, { teach: [], rules: [], fix: [], liked: [], views: [], aff: 0 }); }
  saveMD(); K.drawSet?.(); });
/* v453: yazım hatasına dayanıklı benzerlik (ör. "cevsplsr" ~ "cevaplar") */
const lev = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; };
const ftok = x => [...new Set(norm(x).split(" ").filter(w => w.length >= 3 && !STOPW.has(w)))];
const wEq = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5)) || (Math.min(a.length, b.length) >= 4 && lev(a, b) <= (Math.min(a.length, b.length) >= 7 ? 2 : 1));
/* uzun cümle içinde kayıtlı sorunun kelimelerinin kaçı geçiyor (kapsama) */
K.fuzzCov = (q, x) => { const A = ftok(q), B = ftok(x); if (B.length < 2) return 0; let c = 0; for (const b of B) if (A.some(a => wEq(a, b))) c++; return c / B.length; };
K.fuzzSim = (q, x) => { const A = ftok(q), B = ftok(x); if (!A.length || !B.length) return 0; let c = 0; for (const a of A) if (B.some(b => wEq(a, b))) c++; return c / Math.max(A.length, B.length); };
/* v452: bilgi defteri (Claude'suz yanıtlar için) */
K.HOOKS = K.HOOKS || [];
K.ACTS.kbask = v => { K.kbSkip = Date.now(); K.add("u", v); K.answer(v); };
K.HOOKS.unshift(async (q, n) => { if (!(MD.kb || []).length || Date.now() - (K.kbSkip || 0) < 5e3) return false; const clOn = PA.claudeReady?.() && !K.clOff?.() && !K.overB?.();
  /* v453: Claude açıkken de, bilgi defterinde neredeyse aynı soru varsa anında ve tutarlı yanıt (güncel veri isteyen sorular hariç) */
  if (clOn) { if (/(fiyat|kac|bugun|simdi|su an|guncel|son durum|haber|pozisyon|bakiye|grafik|analiz)/.test(n) || ftok(q).length < 3) return false; let b = null;
    for (const k of MD.kb) { const sc = K.fuzzSim(q, k.q); if (sc >= 0.9 && (!b || sc > b.sc)) b = { sc, k }; } if (!b) return false;
    K.add("a", `${esc(b.k.a)}<div class="sub" style="margin-top:4px">Bilgi defterimden · ${K.act("Ayrıntılı sor", "kbask:" + q.slice(0, 200))}</div>`); return true; }
  if (ftok(q).length < 2) return false; let b = null;
  for (const k of MD.kb) { const sc = K.fuzzSim(q, k.q); if (sc >= 0.75 && (!b || sc > b.sc)) b = { sc, k }; }
  if (!b) return false; K.add("a", `${esc(b.k.a)}<div class="sub" style="margin-top:4px">Claude şu an kullanılamıyor; bilgi defterimden yanıtladım.</div>`); return true; });
K.HOOKS.unshift(async (q, n) => { if (!/^(benim |senin )?bilgi defter(im|in|i)( ne| goster| listele)?\??$/.test(n)) return false; const L = (MD.kb || []).slice(-30).reverse();
  K.add("a", L.length ? `📒 <b>Bilgi defterim</b> · ${(MD.kb || []).length}<br><span class="sub">Konuştukça kalıcı bilgileri buraya yazıyorum; Claude olmadığında buradan yanıtlarım.</span>${L.map(k => `<details style="margin:4px 0"><summary data-notc>${esc(k.q)}</summary>${esc(k.a)}</details>`).join("")}` : "Bilgi defterim henüz boş; konuştukça dolacak."); return true; });
PA.cyraMem = { save: saveMD, setArc: a => { ARC = a; saveArc(); }, archive, search, reflect, MD, arc: () => ARC, teach: addTeach, rule: addRule };
K.drawSet?.();
})();
