/* Cyra ↔ Vega sohbeti (v402, yalnızca sahibin cihazında; PA.cyraDuo).
   İkisi kendi aralarında konuşur: Vega gözcü olarak bulduklarını getirir, Cyra yorumlar, soru sorar, karar önerir.
   - Komutlar: "cyra ve vega konuşsun", "vega ile konuşun", "aranızda konuşun", "btc hakkında konuşun / tartışın",
     "konuşmanızı dinle" (son sohbeti iki sesle sırayla okur), "sohbetinizi otomatik aç/kapat".
   - Claude bağlıysa (harcama sınırı içinde) karakterlerine uygun gerçek bir diyalog yazılır (effort low); yoksa elindeki
     verilerden (Vega'nın yakaladıkları, takip edilen projeler, fiyatlar, korku endeksi) yerel diyalog kurulur.
   - Otomatik: Vega son sohbetten sonra en az 2 yeni şey yakaladıysa günde en çok bir kez, YALNIZCA yazılı (ses kendiliğinden başlamaz).
   - Ses yalnızca "Dinle"ye dokununca ya da "dinle" denince: Cyra kendi sesiyle, Vega kendi sesiyle, sırayla. */
"use strict";
(() => {
const K = PA.cyra?.k, G = PA.cyraVega; if (!K || !G || !PA.isOwner?.()) return;
const esc = PA.esc, st = K.st, V = G.V;
st.duo = st.duo || { auto: true, at: 0, n0: 0, last: null };
const D = st.duo;
const strip = h => String(h || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const nm = () => String(PA.cyraHitap ? PA.cyraHitap() : st.name || "").replace(/^,\s*/, "");   /* cyraHitap ", ad" biçiminde döner */
const fx = (v, d) => PA.num ? PA.num(v, d) : (+v).toFixed(d);
const pct = v => (v >= 0 ? "+" : "−") + "%" + fx(Math.abs(v), 1);
const claudeOk = () => !!(PA.claudeReady?.() && st.agent !== false && !K.overB?.() && !K.clOff?.());
const myProj = () => { try { return JSON.parse(localStorage.getItem("pa-radar-my")) || []; } catch { return []; } };

/* ---- konuşmanın malzemesi (kişisel tutar yok: pozisyonlar yalnızca coin ve yön) ---- */
async function facts(topic) {
  const F = { px: [], vega: [], pj: [], fg: null, pos: [], topic: topic || "" };
  for (const c of [...new Set(["BTC", "ETH", "SOL", "HYPE", ...(topic && /^[A-Z0-9]{2,8}$/.test(topic) ? [topic] : [])])]) { try { const p = await K.price?.(c); if (p?.px) F.px.push({ c, px: p.px, ch: p.ch }); } catch { } }
  F.vega = V.log.filter(l => Date.now() - l.t < 3 * 864e5).slice(0, 6).map(l => ({ ne: strip(l.m).slice(0, 220), ne_zaman: window.trIso ? window.trIso(l.t).slice(5, 16).replace("T", " ") : "" }));
  F.pj = V.tasks.filter(t => t.k === "pj").map(t => ({ proje: t.w, son: (t.log || []).slice(0, 2).map(x => `${x.ev} ${String(x.title).slice(0, 110)}`), izlenen: (t.izle || []).slice(0, 4) }));
  const fg = PA.M?.fng?.[0]; if (fg?.value) F.fg = +fg.value;
  try { const P = PA.hlAcct?.st?.positions || []; F.pos = P.slice(0, 6).map(p => `${p.coin} ${+p.szi > 0 ? "long" : "short"}`); } catch { }
  try { const sd = (PA.sdTop?.() || []).filter(x => Date.now() / 1000 - (x.t || 0) < 12 * 3600).slice(0, 2); F.news = sd.map(x => strip(PA.trT ? PA.trT(x.title || x.t2 || "") : x.title || "").slice(0, 140)).filter(Boolean); } catch { F.news = []; }
  try { const w = await Promise.race([PA.cyraWhisper?.load?.(), new Promise(r => setTimeout(r, 2500))]); F.wh = (w?.list || []).filter(x => (x.dg || 0) >= 2).slice(0, 2).map(x => x.k); } catch { F.wh = []; }
  try { const o = await Promise.race([PA.cyraOnchain?.signals?.("BTC"), new Promise(r => setTimeout(r, 3000))]); const S = (o?.S || []).filter(x => x.dir && x.w >= 2); F.oc = S.slice(0, 2).map(x => ({ t: strip(x.t).slice(0, 120), dir: x.dir })); } catch { F.oc = []; }
  try { const FK = PA.cyraFikir?.F?.cur || {}, LB = PA.cyraFikir?.LAB; F.gorus = ["BTC", "ETH"].map(c => FK["c" + c] && LB ? { c, cyra: LB(FK["c" + c].s), vega: FK["v" + c] ? LB(FK["v" + c].s) : null } : null).filter(Boolean); } catch { F.gorus = []; }
  F.saat = window.trIso ? window.trIso(Date.now()).slice(11, 16) : "";
  F.gorev = V.tasks.length; F.gorevler = V.tasks.slice(0, 25).map(t => G.desc(t).slice(0, 90)); F.is = (V.jobs || []).filter(j => j.s === "done" && Date.now() - (j.end || j.at || 0) < 864e5).map(j => String(j.q || "").slice(0, 80)).slice(0, 3);
  return F; }

/* ---- Claude'suz diyalog: veriden kurulur ---- */
/* Aynı cümleler tekrar etmesin: her kalıp grubunda son kullanılanlar hatırlanır (st.duo.u), seçim onlar dışında yapılır */
function pk(key, arr) { const U = D.u = D.u || {}, used = U[key] = Array.isArray(U[key]) ? U[key] : [];
  const free = arr.map((x, i) => i).filter(i => !used.includes(i)), i = (free.length ? free : arr.map((x, j) => j))[Math.floor(Math.random() * (free.length || arr.length))];
  used.push(i); while (used.length > Math.max(1, Math.floor(arr.length * 0.7))) used.shift(); return arr[i]; }
function localDialog(F) { const L = [], C = t => L.push({ s: "cyra", t }), Vg = t => L.push({ s: "vega", t });
  const h = new Date().getHours(), n = String(st.name || "").trim(), wd = new Date().getDay();
  const gr = h < 6 ? "İyi geceler" : h < 11 ? "Günaydın" : h < 17 ? "İyi günler" : h < 22 ? "İyi akşamlar" : "İyi geceler", g = gr.toLowerCase();
  /* 1) gündelik sohbet */
  C(pk("o1", [`${gr} Vega! Nasılsın bakalım, tüylerin yerinde mi?`, `${gr} Vega. Bugün nasıl geçiyor senin için?`, `Vega, ${g}! Nasılsın? Biraz soluklanalım, sonra işe döneriz.`, `Hey Vega, ${g}. Keyfin nasıl?`, `${gr} benim gece kuşum. Nasılsın, uyudun mu biraz?`, `Vega, ${g}! Seni özledim, ne yapıyorsun?`, `${gr} Vega. Bugün halin tavrın nasıl?`, `Vega, buradasın değil mi? ${gr}, nasılsın?`]));
  Vg(pk("o2", [`${gr} Cyra. Sen sordun ya, daha iyi oldum. Gözlerim açık, kanatlarım hazır, hu-hu.`, "Sağ ol Cyra, iyiyim. Seni görünce nöbetin yorgunluğu geçti.", "İyiyim Cyra, teşekkür ederim. Sen nasılsın, yoğun muydu bugün?", "Fena değilim Cyra. Biraz uykum var ama görev başındayım.", "Çok iyiyim Cyra, sormana sevindim. Sen de iyi görünüyorsun.", "Tüylerim kabarık, gözlerim açık: iyiyim Cyra. Senin günün nasıl?", "Hu-hu, iyiyim Cyra. Gece sakin geçti, ben de dinlendim sayılır.", "Sağ olasın Cyra. İyiyim; sen buradayken her şey yolunda gibi geliyor."]));
  C(pk("o3", [h < 11 ? "Ben de iyiyim. Sabah kahvesi olsaydı tam olurdu ama veriler de fena uyandırmıyor." : h >= 22 || h < 6 ? "Ben de iyiyim, biraz uykuluyum ama sen uyanıkken içim rahat." : "Ben iyiyim. Gün yoğun ama keyifli geçiyor.", `Ben de iyiyim. ${n ? n + " de yanımızda, o yüzden keyfim yerinde" : "Bugün güzel bir gün"}.`, "İyiyim, sağ ol. Senin hu-hu'nu duymadan gün başlamış saymıyorum.", wd === 0 || wd === 6 ? "Hafta sonu ya, biraz daha rahatım. Ama piyasa hiç tatil yapmıyor." : wd === 1 ? "Pazartesi enerjisi bende, yeni haftaya hazırım." : wd === 5 ? "Cuma geldi, hafta çabuk geçti değil mi?" : "Ben de iyiyim. Haftanın ortası, tempo yerinde.", "Teşekkürler Vega, iyiyim. Bugün kafam berrak, düşünmesi kolay.", "İyiyim. Biraz düşünceliyim ama seninle konuşunca açılırım."]));
  Vg(pk("o4", ["Dalımda biraz kestirdim, sonra yine nöbete döndüm. Bu sefer rüyamda bile mumlar vardı.", "Uludağ'ı özledim biraz ama buradaki ekranlar da en az yıldızlar kadar parlak.", "Sakin bir an buldum, tüylerimi düzelttim. Şimdi emrindeyim.", "Bu arada gece bir yarasa geçti ekranın önünden; sanırım o da grafiklere bakıyordu.", "Gökyüzü açıktı, Vega yıldızına baktım. Adaşımı görmek iyi geliyor.", "Ben de düşünüyordum: sen konuşmayı seviyorsun, ben dinlemeyi. İyi bir ekibiz.", "Biraz sayı saydım, biraz kanat çırptım. Baykuş işleri işte, hu-hu.", "Kahve içemiyorum ama senin sesin aynı etkiyi yapıyor Cyra."]));
  /* 2) konuyu piyasaya getirme */
  C(pk("t1", ["Hadi bakalım, işe dönelim. Piyasada neler var?", "Neyse, asıl işe gelelim: piyasa ne durumda?", "Tamam, sohbet güzel ama görev görevdir. Rakamları dinleyeyim.", "Şimdi biraz ciddileşelim. Neler gördün?", "Peki, bana son durumu anlatır mısın?", `Saat ${F.saat || "geldi"}, bir durum değerlendirmesi yapalım. Ne var ne yok?`, "Gelelim rakamlara. Bugün piyasa bize ne söylüyor?"]));
  const b = F.px.find(p => p.c === "BTC"), up = F.px.filter(p => p.ch > 0).length, mv = [...F.px].sort((x, y) => Math.abs(y.ch || 0) - Math.abs(x.ch || 0))[0];
  if (b) Vg(pk("p1", [`Hemen söyleyeyim Cyra: BTC ${fx(b.px, 0)} dolar, 24 saatte ${pct(b.ch)}.`, `Az önce baktım: BTC ${fx(b.px, 0)} dolarda, günlük ${pct(b.ch)}.`, `BTC şu an ${fx(b.px, 0)} dolar Cyra; 24 saatlik değişim ${pct(b.ch)}.`, `Rakamlar taze: BTC ${fx(b.px, 0)} dolar, ${pct(b.ch)}.`, `Söyleyeyim: BTC ${pct(b.ch)} ile ${fx(b.px, 0)} dolarda.`])
    + " " + (up === 0 ? "Baktığım coinlerin hiçbiri artıda değil." : up === F.px.length ? "Baktığım coinlerin hepsi artıda." : `Baktığım ${F.px.length} coinden ${up} tanesi artıda.`)
    + (mv && mv.c !== "BTC" && Math.abs(mv.ch) >= 2 ? ` En çok oynayan ${mv.c}: ${pct(mv.ch)}.` : "") + (F.fg != null ? ` Korku endeksi ${F.fg}.` : ""));
  else Vg(pk("p0", ["Şu an fiyatları alamadım Cyra, kusura bakma. Bağlantı gelir gelmez bakarım.", "Fiyat akışına ulaşamadım Cyra; birazdan yeniden denerim."]));
  if (b) C(Math.abs(b.ch) >= 3 ? pk("c1", [`Bu sert bir hareket. ${b.ch > 0 ? "Peşinden koşmak yerine geri çekilme beklemek daha akıllıca" : "Panikle satmak yerine stopların yerinde olup olmadığına bakmak lazım"}.`, b.ch > 0 ? "Güzel bir yükseliş ama heyecana kapılmayalım; böyle günlerden sonra soluklanma gelebilir." : "Sert düşüş. Önce soğukkanlılık, sonra plan: kaldıraçlı pozisyon varsa riski küçültmek lazım.", b.ch > 0 ? "Hareket güçlü. Hacim destekliyorsa devam edebilir ama kovalamak yerine geri çekilmede bakmak daha iyi." : "Bu düşüş can sıkıcı ama paniğin iyi bir danışman olmadığını biliyoruz."])
    : F.fg != null && F.fg <= 25 ? pk("c2", ["Korku bölgesindeyiz; tarihsel olarak sabırlı alıcının işine yarar ama dibi kimse bilemez.", "Herkes korkuyor. Böyle zamanlarda acele etmeden, parça parça düşünmek gerek.", "Korku yüksek ama fiyat çok kıpırdamıyor; bu bazen satıcıların yorulduğunu gösterir."])
    : F.fg != null && F.fg >= 75 ? pk("c3", ["Açgözlülük yüksek; böyle zamanlarda kâr almayı unutmamak gerek.", "Herkes çok iyimser. Ben böyle anlarda biraz temkinli olmayı severim.", "Kalabalık coşkulu; stopları yukarı çekmenin tam zamanı."])
    : pk("c4", ["Piyasa sakin görünüyor. Sakin günler plan yapmak için iyidir.", "Belirgin bir yön yok; bu tür günlerde sabır kazandırır.", "Durgun bir gün. Büyük hamle yerine seviyeleri izlemek daha mantıklı.", "Pek bir şey olmuyor gibi ama sessizlik bazen büyük hareketin habercisi olur."]));
  if (b && Math.abs(b.ch) >= 3) { L.push({ s: "cyra", t: pk("cm", ["Vega, BTC'yi bir süre yakından izle; saatlik %2'lik hareket olursa hemen söyle.", "Vega, senden bir ricam var: BTC'de saatlik %2 hareket olursa hemen haber ver."]), cmd: "btc 1 saatte %2 hareket ederse haber ver" }); Vg(pk("ok1", ["Emredersin Cyra. Gözüm BTC'de, ilk kıpırtıda sana koşarım.", "Başüstüne. BTC'yi bırakmıyorum.", "Tamamdır Cyra, görev bende. Kıpırdarsa ilk sen duyarsın."])); }
  /* değişen konular: her sohbette farklı ikisi */
  const T = [];
  if (F.news?.length) T.push(() => { Vg(pk("n1", ["Bu arada haberlerde gözüme çarpan bir şey var: ", "Bir de şu haber dikkatimi çekti: ", "Haber akışından not ettim: "]) + F.news[0] + "."); C(pk("n2", ["İlginç. Fiyata etkisi olur mu, birlikte izleyelim.", "Bunu not ettim; teyit gelirse daha çok önemser.", "Haber önemli görünüyor ama piyasanın tepkisine bakmadan karar vermeyelim."])); });
  if (F.oc?.length) T.push(() => { Vg(pk("z1", ["Zincir üstünde de bir işaret var: ", "Zincir verisine baktım Cyra: ", "On-chain tarafında şunu gördüm: "]) + F.oc[0].t + "."); C(pk("z2", [F.oc[0].dir > 0 ? "Bu olumlu bir işaret; tek başına yetmez ama fiyatı destekleyebilir." : "Bu biraz temkin gerektiriyor; satış baskısının habercisi olabilir.", "Güzel tespit. Zincir verisi yavaş konuşur ama genelde doğru konuşur."])); });
  if (F.wh?.length) T.push(() => { Vg(pk("w1", ["Topluluklarda yeni bir fısıltı duydum: ", "Forumlarda yükselen bir konu var: ", "Kulağıma bir şey geldi Cyra: "]) + "“" + F.wh.join("”, “") + "”."); C(pk("w2", ["Erken bir sinyal olabilir; doğrulanana kadar sadece izleyelim.", "Not ettim. Haberlere sızarsa bana hemen söyle.", "Fısıltılar bazen trend olur, bazen söner. Takipte kalalım."])); });
  if (F.gorus?.length) T.push(() => { const o = F.gorus[0]; C(pk("g1", [`Benim ${o.c} için görüşüm şu an “${o.cyra}”.`, `${o.c} konusunda ben “${o.cyra}” diyorum.`]) + (o.vega ? " Sen ne düşünüyorsun?" : "")); if (o.vega) Vg(o.vega === o.cyra ? pk("g2", [`Ben de “${o.vega}” görüyorum Cyra; aynı yerdeyiz.`, `Kısa vadede bende de “${o.vega}”. Hemfikiriz.`]) : pk("g3", [`Kısa vadede bende “${o.vega}” çıkıyor Cyra. Ama son karar senin.`, `Saatlik verilerde ben “${o.vega}” görüyorum; senin baktığın vade daha uzun, sana güveniyorum.`])); });
  if (F.vega.length) T.push(() => { Vg(pk("v1", ["Son üç günde yakaladıklarımın en önemlisi şu: ", "Görevlerimden biri öttü Cyra: ", "Kayıtlarıma göre en dikkat çekeni: "]) + F.vega[0].ne); C(pk("v2", ["Güzel yakaladın, not ettim.", "Eline sağlık Vega, bunu kaçırmamak lazımdı.", "Teşekkürler, bunu gerekirse ayrıca hatırlatırım."])); });
  else T.push(() => { Vg(pk("v3", ["Son üç günde görevlerimden hiçbiri tetiklenmedi Cyra. Sessiz geçti, hu-hu.", "Görevlerim sessiz Cyra; hiçbir eşik aşılmadı.", "Ötecek bir şey olmadı; görevlerim bekliyor."])); C(pk("v4", ["Sessizlik de bir bilgi. Görevlerini yerinde tut.", "Sorun değil, sabır da bir görev.", "İyi; gerektiğinde öteceğini biliyorum."])); });
  const act = F.pj.filter(p => p.son.length);
  if (act.length) T.push(() => { Vg(`Takip ettiğimiz projelerde hareket var: ${act.slice(0, 2).map(p => `${p.proje} → ${p.son[0]}`).join("; ")}.`); C(pk("j1", [`${act[0].proje} için resmi kanaldan teyit edelim; sahte bağlantılara dikkat.`, `${act[0].proje} gelişmesi önemli; gerekirse sana derin araştırma veririm.`])); Vg(pk("ok2", ["Sen ne dersen o, Cyra. Hazırım.", "Başüstüne, emrini beklerim.", "Anlaşıldı Cyra."])); });
  else if (F.pj.length && Math.random() < 0.5) T.push(() => { const q = F.pj.find(p => p.izlenen?.length); Vg(pk("j2", ["Takip ettiğimiz projelerde yeni duyuru yok.", `${F.pj.length} projeyi izliyorum; şimdilik sessizler.`, "Projeler cephesinde sessizlik var Cyra."])); if (q) { C(`${q.proje} için “${q.izlenen[0]}” çıkarsa ilk sen haber ver.`); Vg(pk("ok3", ["Çıktığı an önce sana söylerim.", "Emredersin, gözüm orada.", "Başüstüne Cyra."])); } });
  T.sort(() => Math.random() - 0.5).slice(0, 2).forEach(f => f());
  if (F.pos.length) { C(pk("ps", [`Bu arada açık pozisyonlar var: ${F.pos.join(", ")}. Stoplarını da gözünün ucuyla izle.`, `Açık pozisyonları unutmayalım: ${F.pos.join(", ")}. Stopa yaklaşan olursa söyle.`])); Vg(pk("ok4", ["Başüstüne. Stopa yaklaşan olursa önce sana söylerim, kararı sen verirsin.", "Emredersin Cyra, hepsi gözümün önünde.", "Tamam Cyra, izliyorum; karar senin."])); }
  /* 3) vedalaşma */
  C(pk("e1", ["Tamam Vega, teşekkürler. Sen nöbete, ben sohbete dönüyorum.", "Güzel toplantıydı. Bir şey olursa haber ver, hu-hu'nu bekliyorum.", `Anlaştık Vega. Kendine iyi bak, yorulursan söyle.${n ? " " + n + ", soracağın bir şey varsa araya girebilirsin." : ""}`, "Bugünlük bu kadar Vega. İyi iş çıkardın.", "Teşekkür ederim Vega. Seninle çalışmak hep kolay.", "Tamamdır. Sen gözünü dört aç, ben yorumları hazırlarım."]));
  Vg(pk("e2", ["Sağ ol Cyra. Görevlerim bende, son söz sende. Nöbetteyim, hu-hu.", "Emrin olur Cyra. Sen yorumla, ben gözlerim. Görüşürüz.", "Teşekkür ederim Cyra. Bir şey kıpırdarsa ilk sana gelirim. Hoşça kal.", "Ben de teşekkür ederim. Dalıma dönüyorum ama bir gözüm hep açık.", "Görüşmek üzere Cyra. Görevleri aldım, merak etme.", "Hu-hu, nöbetteyim. Bir ses ver, hemen gelirim."]));
  return L; }

/* ---- Claude ile gerçek diyalog ---- */
async function claudeDialog(F, topic) {
  const sys = `İki karakterin kendi aralarındaki kısa sohbetini yazıyorsun (Türkçe, doğal, samimi, esprili ama bilgilendirici; yatırım tavsiyesi değil).
CYRA: Cybernetic uygulamasının içinde yaşayan, ${(PA.cyra?.k?.ageY?.() ?? 27)} yaşında, terazi burcu, duygulu, analitik, kendi görüşü olan yardımcı; yönetir, yorumlar, karar önerir, soru sorar.
VEGA: Cyra'nın yol arkadaşı bilge baykuş (kurgu), gözcü ajan; az konuşur, sayılarla konuşur, kuru mizah, ara sıra "hu-hu"; izler, tarar, bulgu getirir, hafıza deposudur. ${String(G.VPERSONA || "").slice(0, 600)}
İLİŞKİ: Cyra ile Vega birbirini sever, dilleri samimi ve sıcak. Ama Cyra yöneticidir: Vega ona saygı duyar, emir aldığını bilir ("emredersin", "başüstüne", "kararı sen verirsin" gibi, abartmadan), Cyra'nın sözünü kesmez, kendi yerini bilir; görüşünü sorulunca ya da kısa not olarak söyler. Cyra da Vega'ya nazik ve teşekkür eden bir lider gibi davranır.
AKIŞ (bu sırayla): 1) Selamlaşma ve 2–3 replik gündelik sohbet (nasılsın, günün saati, Vega'nın nöbeti, küçük bir espri; piyasadan söz etmeden). 2) Cyra konuyu piyasaya/işe getirir; verilere dayanarak konuşurlar. 3) Kısa vedalaşma: Cyra teşekkür eder, Vega görevi aldığını ve nöbete döndüğünü söyleyerek ayrılır.
Her sohbette farklı cümleler, farklı gündelik konu (hava, gün, Vega'nın nöbeti, Uludağ, yıldızlar, bir anı, küçük bir espri…) kullan; kalıplaşmış ifadeleri tekrar etme. Veriler şu ana ait (saat alanı); hepsini değil, en ilginç 2–3 tanesini konuş.
Kurallar: yalnızca verilen verilere dayan, uydurma rakam/haber yok; veri yoksa "bilmiyorum, bakarım" de. Kullanıcı ("${st.name || "kullanıcı"}") dinliyor; ona gerekirse doğrudan seslenebilirsiniz. Kişisel tutar (bakiye, kâr/zarar dolar) söyleme. 9–13 replik, her biri en çok 2 cümle. Sohbet sırasında Cyra, Vega'ya gerçekten işe yarayacak izleme görevleri verebilir (cmd alanı; en çok 2, Vega'nın zaten izlediklerini tekrarlama: veride "gorevler" listesi); Vega bir sonraki replikte görevi aldığını söyler. Kullanıcı konu olarak bir istek verdiyse (ör. "şunu izlesin") onu mutlaka cmd ile Vega'ya ver. Son replikte birlikte vardıkları sonuç ya da bir sonraki adım olsun.`;
  const prev = (D.last?.L || []).map(x => x.t).slice(0, 14).join(" | ").slice(0, 1500);
  const user = `${prev ? `Önceki sohbetiniz (bu cümleleri ve kalıpları TEKRAR ETME; selamlaşma, sohbet konusu ve vedalaşma farklı olsun): ${prev}\n` : ""}Konu: ${topic || "son durum: Vega'nın yakaladıkları, piyasa, takip edilen airdrop projeleri"}\nVeriler (JSON): ${JSON.stringify(F).slice(0, 5500)}`;
  const u0 = PA.usage?.usd || 0;
  const r = await PA.claudeJSON({ system: sys, user, effort: "low", schema: { type: "object", additionalProperties: false, required: ["lines"], properties: { lines: { type: "array", items: { type: "object", additionalProperties: false, required: ["s", "t", "cmd"], properties: { s: { type: "string", enum: ["cyra", "vega"] }, t: { type: "string" }, cmd: { type: "string", description: "Yalnızca Cyra repliğinde ve gerçekten gerekiyorsa: Vega'ya verilen GERÇEK izleme görevi, Türkçe kısa komut (ör. \"btc 90 bin altına inerse haber ver\", \"eth %5 hareket ederse haber ver\", \"hype fonlama %50 geçerse haber ver\", \"loaf projesini izle\", \"hyperliquid haberi çıkınca haber ver\"). Gerek yoksa boş dize." } } } } } } });
  try { K.addSpend?.(Math.max(0, (PA.usage?.usd || 0) - u0)); } catch { }
  const L = (r?.lines || []).filter(x => x && (x.s === "cyra" || x.s === "vega") && x.t).slice(0, 14).map(x => ({ s: x.s, t: String(x.t).slice(0, 400), ...(x.s === "cyra" && x.cmd ? { cmd: String(x.cmd).slice(0, 140) } : {}) }));
  if (L.length < 2) throw new Error("boş diyalog"); return L; }

/* ---- konuşma içinde verilen görevler: Vega'nın kendi ayrıştırıcısıyla gerçek görev olur (aynısı varsa tekrar kurulmaz) ---- */
function runCmd(cmd, by) { const txt = String(cmd || "").trim(); if (txt.length < 4) return null;
  let t = null; try { t = G.parse(txt, K.norm ? K.norm(txt) : txt.toLowerCase()); } catch { }
  if (!t) return { ok: false, m: `“${txt}” görevini anlayamadım` };
  const a = G.add(t, by || "Cyra"); return a ? { ok: true, m: G.desc(a) } : { ok: true, m: "zaten izliyorum: " + G.desc(t), old: 1 }; }
function applyCmds(L, by) { let n = 0; for (let i = 0; i < L.length; i++) { const x = L[i]; if (x.s !== "cyra" || !x.cmd || n >= 3) continue; n++;
    const r = runCmd(x.cmd, by); x.res = r; } return L; }

/* ---- gösterim ---- */
const VIMG = "icons/brand/vega-s.jpg";
function html(L, topic, via) { const ca = K.av?.() || "";
  return `<div class="cyduo"><b>💬 Cyra ↔ Vega</b>${topic ? ` <span class="sub">· ${esc(topic)}</span>` : ""}
${L.map(x => `<div style="display:flex;gap:8px;align-items:flex-start;margin:7px 0${x.s === "vega" ? ";padding-left:14px" : ""}"><img src="${esc(x.s === "vega" ? VIMG : ca)}" alt="" width="26" height="26" style="border-radius:${x.s === "vega" ? "8px" : "50%"};flex:none;object-fit:cover"><div><b style="color:${x.s === "vega" ? "#22d3ee" : "var(--accent)"}">${x.s === "vega" ? "Vega" : "Cyra"}</b> ${esc(x.t)}${x.res ? `<div class="sub">${x.res.ok ? "✅ Vega'ya görev" : "⚠️"} ${esc(x.res.m)}</div>` : ""}</div></div>`).join("")}
<div style="margin-top:6px"><button class="btn sm" data-cya="duosay">🔊 Dinle (iki ses)</button> <button class="btn sm" data-cya="duomore">↻ Devam etsinler</button></div>
<div class="sub">${via === "claude" ? "Claude ile yazıldı" : "Vega'nın verilerinden"} · araya girmek için yazman yeterli.</div></div>`; }

let busy = false;
async function talk(topic, why) { if (busy) return false; busy = true;
  try { const F = await facts(topic); let L, via = "yerel";
    if (claudeOk()) { try { L = await claudeDialog(F, topic); via = "claude"; } catch { L = null; } }
    if (!L) L = localDialog(F);
    applyCmds(L, "Cyra");
    D.last = { L, topic: topic || "", t: Date.now() }; D.at = Date.now(); D.n0 = V.n || 0; K.save();
    K.add("a", html(L, topic || (why === "auto" ? "Vega yeni şeyler yakaladı" : ""), via)); return true; }
  finally { busy = false; } }

/* iki sesle sırayla okuma: Cyra → cyraSay, Vega → vegaSay; her repliğin bitmesi beklenir */
let playGen = 0;
async function play() { const L = D.last?.L; if (!L?.length) return K.add("a", "Henüz Vega'yla konuşmadık. “Cyra ve Vega konuşsun” de."); const g = ++playGen;
  const old = st.voice, wasOff = st.voice === "kapali"; if (wasOff) st.voice = "cihaz";
  const busyOf = s => s === "vega" ? !!G.vegaSay?.busy?.() : !!PA.cyraSpeaking?.();
  try { for (const x of L) { if (g !== playGen) return;
      if (x.s === "vega") { G.vegaSay.force = 1; G.vegaSay(x.t); } else { PA.cyraSay?.([{ t: x.t, p: false }]); }
      const t0 = Date.now(); let idle = 0; await new Promise(r => setTimeout(r, 400));
      while (g === playGen && Date.now() - t0 < 60e3) { await new Promise(r => setTimeout(r, 250)); if (busyOf(x.s)) idle = 0; else if ((idle += 250) >= 900) break; } } }
  finally { if (wasOff) st.voice = old; } }
const stopPlay = () => { playGen++; try { PA.cyraStop?.(); G.vegaSay?.stop?.(); } catch { } };

K.ACTS.duosay = () => play();
K.ACTS.duomore = () => talk(D.last?.topic ? D.last.topic + " (devam: önceki konuşmanın üstüne)" : "devam: yeni bir açıdan", "more");

/* ---- komutlar ---- */
K.HOOKS.unshift(async (q, n) => {
  if (/(konusmanizi|sohbetinizi|aranizdaki konusmayi)\s*(dinle|oku|sesli)|ikinizi dinle/.test(n)) { play(); return true; }
  if (/((cyra|vega).*|^)(sohbet|konusma)\w*.*(otomatik).*(kapat|durdur)|aranizda konusmayi kapat/.test(n)) { D.auto = false; K.save(); K.add("a", "Tamam, Vega'yla kendiliğimizden konuşmayacağız; sen istersen konuşuruz."); return true; }
  if (/((cyra|vega).*|^)(sohbet|konusma)\w*.*(otomatik).*(ac|baslat)/.test(n)) { D.auto = true; K.save(); K.add("a", "Açtım: Vega yeni şeyler yakalayınca günde en çok bir kez kendi aramızda konuşup sana yazarız (ses kendiliğinden başlamaz)."); return true; }
  const pair = /(cyra\s*(ve|ile|&)\s*vega|vega\s*(ve|ile|&)\s*cyra|ikiniz|aranizda|kendi aranizda|birbirinizle)/.test(n), verb = /(konus|sohbet|tartis|muhabbet|toplanti|istisare|fikir alisverisi)/.test(n);
  const vegaWith = /vega\s*(ile|yla|la)\b.{0,60}(konus|sohbet|tartis)/.test(n) && !/benimle/.test(n);
  if (!(pair && verb) && !vegaWith) return false;
  const tm = q.match(/(?:hakkında|üzerine|konusunda|ile ilgili)\s*/i) ? q.replace(/^(?:hey\s+)?cyra[,\s]*/i, "").match(/(.{2,60}?)\s+(?:hakkında|üzerine|konusunda|ile ilgili)/i)?.[1] : null;
  const topic = tm ? tm.replace(/^(cyra|vega)\s*(ve|ile)\s*(cyra|vega)\s*/i, "").trim() : "";
  const sym = (topic.match(/\b[A-Z]{2,6}\b/) || [])[0] || ({ bitcoin: "BTC", ethereum: "ETH", solana: "SOL", hype: "HYPE", hyperliquid: "HYPE" })[topic.toLowerCase()] || "";
  K.add("a", `<span class="sub">Vega'yı çağırıyorum, hu-hu…</span>`);
  await talk(sym || topic, "user"); return true; });

/* "Cyra, Vega'ya söyle … / Vega'ya ilet … / Vega'ya de ki …": Cyra iletir, Vega görevi kurar ya da yanıtlar (sohbet biçiminde) */
K.HOOKS.unshift(async (q, n) => { const m = n.match(/vega(?:ya|'ya)?\s*(?:soyle|soyler misin|ilet|iletir misin|de ki|deki|haber ver|gorev ver|sor\b|sorar misin)\s*(?:ki\s*)?(.{3,})$/) || n.match(/^(.{3,}?)\s+(?:diye\s+)?vega(?:ya)?\s*(?:soyle|ilet|soyler misin|iletir misin)$/);
  if (!m) return false; const raw = q.replace(/^\s*(?:hey\s+)?cyra[,:]?\s*/i, ""); const rest = (raw.match(/vega(?:'?ya)?\s*(?:söyle|söyler misin|ilet|iletir misin|de ki|deki|haber ver|görev ver|sor)\s*(?:ki\s*)?(.+)$/i)?.[1] || raw.match(/^(.+?)\s+(?:diye\s+)?vega(?:'?ya)?\s*(?:söyle|ilet|söyler misin|iletir misin)\s*$/i)?.[1] || m[1]).trim();
  const r = runCmd(rest, "sen");
  if (r?.ok) { const L = [{ s: "cyra", t: `Vega, ${rest.replace(/[.!]+$/, "")}. ${nm() ? nm() + " istiyor." : "Kullanıcımız istiyor."}`, res: r }, { s: "vega", t: r.old ? "Hu-hu, bunu zaten izliyorum; gözüm açık." : `Aldım: ${r.m}. Olunca önce Cyra'ya, sonra sana haber veririm.` }];
    D.last = { L, topic: "görev", t: Date.now() }; K.save(); K.add("a", html(L, "görev", "yerel")); return true; }
  K.add("a", `Vega'ya ilettim: “${esc(rest)}”.`); await K.answer("vega " + rest); return true; });

/* Claude aracı: Cyra kendi isteğiyle Vega'yla konuşabilir */
if (K.XT) { K.XT.tools.push({ name: "talk_with_vega", description: "Vega ile kullanıcının da göreceği kısa bir karşılıklı sohbet yap (Vega bulgularını getirir, sen yorumlarsın). Kullanıcı 'Vega ile konuşun / aranızda konuşun' derse ya da bir konuda Vega'nın gözlemini birlikte tartışmak istersen kullan.", input_schema: { type: "object", properties: { topic: { type: "string" } } } });
  K.XT.run.talk_with_vega = async a => { await talk(a.topic || "", "tool"); return { tamam: true, replik: D.last?.L?.length || 0, not: "Sohbet kullanıcıya gösterildi; tekrar etme, kısa bir yorum ekleyebilirsin." }; };
  K.XT.stat.talk_with_vega = "Vega'yla konuşuyorum"; }

/* otomatik: Vega son sohbetten sonra ≥2 yeni şey yakaladıysa, günde en çok bir kez, sayfa görünürken, yalnızca yazılı */
setInterval(() => { try { if (!D.auto || document.hidden || busy || K.autoOff?.()) return; const day = new Date().toISOString().slice(0, 10);
  if (D.day === day || (V.n || 0) - (D.n0 || 0) < 2 || new Date().getHours() < 9) return; D.day = day; K.save(); talk("", "auto"); } catch { } }, 5 * 6e4);

PA.cyraDuo = { talk, play, stop: stopPlay, facts, localDialog, D };
})();
