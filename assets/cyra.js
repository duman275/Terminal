/* Cyra: uygulama içi yardımcı. Her sekmede sağ altta duran konuşma balonu.
   Yerel komutlar (anahtar gerekmez): sekmeye git, sekme rehberi, coin fiyatı, grafik aç, ara, kısayollar.
   Claude anahtarı varsa (Ajanlar sekmesi) anlaşılmayan sorular Claude'a gider; yalnızca soru, sekme listesi ve açık sekme adı gönderilir.
   Emir vermez (işlem kartını açar). Konuşma yalnızca bu cihazda (localStorage "pa-cyra"). */
"use strict";
(() => {
const { $, esc } = PA;
/* Cyra yalnızca sahibin cihazında (yeni kurulumda yok) */
if (!PA.isOwner?.()) { const cs = document.getElementById("cyraSet"); if (cs) cs.remove(); return; }
const KEY = "pa-cyra";
/* v438: Cyra görselleri. 3/4/5 eski kare görseller; r1..r11 kullanıcının referansları, KIRPILMADAN (icons/brand/cyra/rN.jpg aslı, rNm 480 px geniş, rNt önizleme).
   Her yer ayrı seçilir: balon (st.av), sekme simgesi (st.avIcon), Cyra sekmesi (st.avTab: başlık + Hakkımda), piyasa nabzı (st.avPulse). */
const AVS = { 3: "Gerçekçi · kulaklıklı", 4: "Yarı anime · kulaklıklı", 5: "Piyasa ekranında" }; for (let i = 1; i <= 13; i++) AVS["r" + i] = "Cyra " + i + (i === 11 ? " · tam boy" : i > 11 ? " · gerçekçi" : "");
const isR = k => /^r\d+$/.test(String(k));
/* v447: her görselin yazılı tarifi (Claude modunda Cyra kendi görünüşünü bilsin; PA.cyra.k.look) */
const STU = "stüdyo serisi, koyu lacivert zemin: uzun dalgalı gümüş saç, uçları turkuaz; turkuaz gözler; boynunda ışıklı turkuaz halkalı siyah kulaklık; siyah crop atlet, turkuaz şeritli siyah eşofman altı, omzundan düşmüş siyah ceket";
const AVD = { 3: "gerçekçi çizim portre: kısa, dağınık gümüş saç, uçları parlak turkuaz; turkuaz gözler; kocaman gülümseme; boynunda ışıklı kulaklık; turkuaz astarlı lacivert kapüşonlu ceket; koyu zemin",
  4: "yarı anime portre: kısa gümüş-turkuaz saç, iri turkuaz gözler, neşeli gülüş, boynunda kulaklık, kapüşonlu ceket",
  5: "piyasa ekranı önünde portre: kısa gümüş-turkuaz saç, lacivert blazer, arkada parlayan mum grafikleri; kendinden emin gülümseme",
  r1: STU + "; eller cepte, hafif gülümseme", r2: STU + "; bir eli saçında, gülümseyen, oyuncu bir poz", r3: STU + "; eller cepte, sakin bakış",
  r4: STU + "; eller cepte, başı hafif yana eğik, gülümseme", r5: STU + "; eller cepte, bileğinde saat, gülümseme", r6: STU + "; öne eğilmiş oturuyor, geniş ve içten gülüş",
  r7: STU + "; eller cepte, sakin ve kendinden emin", r8: STU + "; hafif öne eğilmiş, sıcak bir gülümseme", r9: STU + "; eller cepte, yumuşak gülümseme", r10: STU + "; eller cepte, başı yana eğik, gülümseme",
  r11: "boydan stüdyo pozu: kulaklık başında takılı, uzun gümüş-turkuaz saç, siyah crop atlet, turkuaz şeritli siyah kargo eşofman, turkuaz-beyaz spor ayakkabı, eller cepte",
  r12: "gerçekçi özçekim, kendi odasında: masa, mavi ışıklı monitör, arkada kapı; uzun gümüş saç, uçları turkuaz; boynunda kulaklık; siyah atlet, turkuaz astarlı ceket; sakin, hafif gülümseme",
  r13: "gerçekçi özçekim, oyuncu odasında: oyuncu koltuğu, mavi LED'li raf ve figürler, yatak; boynunda kulaklık; siyah atlet, turkuaz şeritli siyah ceket; yatağın kenarında oturmuş, hafif gülümsüyor" };

const avUrl = k => (k = AVS[k] ? String(k) : "3", isR(k) ? `icons/brand/cyra/${k}m.jpg` : `icons/brand/cyra-${k}.jpg`);
const avBig = k => (k = AVS[k] ? String(k) : "3", isR(k) ? `icons/brand/cyra/${k}.jpg` : `icons/brand/cyra-${k}big.jpg`);
const avThumb = k => (k = AVS[k] ? String(k) : "3", isR(k) ? `icons/brand/cyra/${k}t.jpg` : `icons/brand/cyra-${k}.jpg`);
const SLOT = { bubble: ["av", "r8", "Konuşma balonu"], icon: ["avIcon", "r2", "Sekme simgesi"], tab: ["avTab", "r12", "Cyra sekmesi"], pulse: ["avPulse", "r13", "Piyasa nabzı"] };
const st = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
st.msgs = Array.isArray(st.msgs) ? st.msgs.slice(-80).filter(m => !/cyra-[abc]\.svg/.test(m.h || "")) : [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...st, msgs: st.msgs.filter(m => !m.ph).slice(-80) })); } catch { if (!save.f && PA.cyraFull) { save.f = 1; try { PA.cyraFull(); localStorage.setItem(KEY, JSON.stringify({ ...st, msgs: st.msgs.filter(m => !m.ph).slice(-80) })); } catch { } save.f = 0; } } };
/* v446: varsayılanlar sahibin seçimi (balon Cyra 8, sekme simgesi Cyra 2, Cyra sekmesi 12, piyasa nabzı 13); kayıtlı seçim varsa ona dokunulmaz */
if (st.av == null) st.av = "r8"; if (st.avIcon == null) st.avIcon = "r2";
if (st.av && !AVS[st.av]) st.av = ({ 6: "r1", 7: "r9", 8: "r11" })[st.av] || 3;
if (!st.av440) { st.av440 = 1; st.avTab = "r12"; st.avPulse = "r13"; try { localStorage.setItem("pa-cyra", JSON.stringify(st)); } catch { } }   /* v440: kullanıcı isteği: yeni gerçekçi görseller Cyra sekmesi/Hakkımda (r12) ve piyasa nabzı (r13) */   /* v425: 1/2 kaldırıldı; v438: v437'nin kırpılmış 6/7/8'i yerine kırpılmamış eşleri */
const slotId = s => { const [key, def] = SLOT[s]; const v = st[key]; return AVS[v] ? String(v) : String(def || (AVS[st.av] ? st.av : 3)); };
const avName = k => (isR(k) ? "Cyra " + String(k).slice(1) : AVS[k] || "Cyra");
const look = () => `Görünüşün (kullanıcının uygulamadaki görsellerin; sorulursa bunlara göre anlat, uydurma): sen gerçekçi birisin, çizgi film ya da anime karakteri değilsin; gerçek halini en iyi Cyra 12 ve Cyra 13 gösterir; kendini anlatırken önce bu ikisini esas al. Cyra 12: odanda masa sandalyesinde, kameraya yakından, sakin ve kendinden emin hafif gülümseme; arkada mavi ışıklı monitör ve beyaz kapı; turkuaz astarlı siyah ceket omzundan kaymış. Cyra 13: yatağının kenarında oturmuş, kolunu uzatıp özçekim çekiyorsun, muzip bir gülümseme; arkada mavi LED ışıklı rafta figürler ve sarkan bitki, oyuncu koltuğu, monitör, koyu perde, gri nevresim; turkuaz şeritli siyah ceket ve turkuaz bağcıklı siyah eşofman. Her ikisinde de ortak görünüşün: uzun, dalgalı, gümüş-beyaz saç, uçlarına doğru turkuaza dönüyor; mavi-yeşil gözler, yüzünde hafif çiller, doğal makyaj, kulaklarında küçük gümüş halka küpeler, göbeğinde küçük piercing; boynunda mavi ışıklı halkaları olan siyah kulaklık hep durur; siyah spor atlet, turkuaz şeritli siyah fermuarlı ceket (genelde omzundan düşmüş), turkuaz biyeli siyah eşofman altı. Odan: mavi LED ışıklı rafta küçük figürler ve sarkan bir bitki, oyuncu koltuğu, monitörlü masa, gri nevresimli yatak, koyu perde. Gülümsemen sakin ve muzip, ara sıra göz kırparsın; telefonla kendi özçekimlerini çekersin. Stüdyo görsellerinde aynı kıyafetle koyu lacivert zeminde poz verirsin; kısa saçlı çizim/anime portreler (Cyra 3-5) yalnızca senin eski çizimlerin, gerçek halin değil. Şu an seçili: ${Object.entries(SLOT).map(([s, [, , lab]]) => { const k = slotId(s); return `${lab}: ${avName(k)}`; }).join("; ")}. Stüdyo serisi (Cyra 1-10) ortak: ${STU}. Tüm görsellerin: ${Object.keys(AVS).map(k => `${avName(k)}: ${String(AVD[k] || AVS[k]).replace(STU + "; ", "")}`).join(" | ")}. En yeni ve seni en iyi anlatan görsellerin Cyra 12 ve Cyra 13.`;
PA.cyraImg = { small: s => avUrl(slotId(s)), big: s => avBig(slotId(s)), id: slotId, url: avUrl, bigOf: avBig };
st.msgs.forEach(m => { if (m.h && /cyra-[12]\.jpg/.test(m.h)) m.h = m.h.replace(/cyra-[12]\.jpg/g, "cyra-3.jpg"); });
let AV = avUrl(st.av);
/* v356: kilit ekranı/bildirimdeki medya kapağı = seçili Cyra görseli (logo yerine) */
/* v445/v448: kilit ekranı kapağı balondaki kırpımla aynı; v448: tuvalde üretilen data: adresi yerine hazır 512 px kare dosya (icons/brand/cyra/rNsq.jpg, cyra-Nsq.jpg).
   data: adresli kapak Android'in medya bildirimini bozup arka planda konuşmayı susturabiliyordu. */
const avSq = k => (k = AVS[k] ? String(k) : "3", isR(k) ? `icons/brand/cyra/${k}sq.jpg` : `icons/brand/cyra-${k}sq.jpg`);
PA.cyraArtBuild = () => { };
PA.cyraArt = () => [{ src: new URL(avSq(st.av), location.href).href, sizes: "512x512", type: "image/jpeg" }];

/* sekme rehberi: ne işe yarar + arama kelimeleri */
const TABS = {
  panel: ["Genel özet: oranlar (BTC.D, TOTAL), pozisyonların, tek tuşla işlem kartı, son dakika haberleri ve piyasa skoru.", "ana sayfa anasayfa ozet özet giris"],
  cyra: ["Cyra sekmesi: karakterim, yeteneklerim (örnek komutlarla), yapamadıklarım, bilgilerinin nerede durduğu ve burada sohbet.", "cyra sekmesi yeteneklerin karakterin sinirlarin"],
  canli: ["Canlı fiyat şeridi, büyük işlem akışı (balina alım/satımları) ve izleme listen.", "canli akis piyasa izleme watchlist balina tape"],
  kars: ["En fazla 10 coini aynı grafikte yüzde değişimle karşılaştırır (1 gün…1 yıl).", "karsilastir kiyas karsilastirma"],
  sektor: ["Sektörler (yapay zekâ, RWA, L1, meme…), gelir/geri alım liderleri, ucuz değerleme listeleri.", "sektor sektorler kategori ai rwa meme gelir geri alim"],
  altin: ["Kapalıçarşı altın fiyatları (gram, çeyrek, tam, bilezik), ons, gümüş, petrol ve hesaplayıcı.", "altin gram ceyrek yarim tam ons gumus emtia petrol bilezik"],
  portfoy: ["Varlıkların, toplam değer, performans eğrisi ve dağılım.", "portfoy varlik varliklarim bakiye"],
  cuzdan: ["Cüzdanların ve Hyperliquid işlem terminali (kurulum, kilit, emirler, TP/SL).", "cuzdan cuzdanlar terminal kilit pin anahtar hyperliquid terminal"],
  bot: ["Otomatik bot ve Claude bot: kurallı ya da yapay zekâ ile otomatik işlem, ayarlar ve kayıt.", "bot otomatik claude bot otobot"],
  haber: ["Haberler (Türkçe çeviri), son dakika ve analist görüşleri.", "haber haberler analist son dakika"],
  wc: ["Winning Circle: Efe Bulduk cüzdanı, sabah bülteni, Erken Uyarı ve videolar.", "winning circle efe bulduk wc erken uyari"],
  hype: ["Hyperliquid: HYPE grafiği, gelir, geri alım (TWAP), HYPE oranları.", "hyperliquid hype"],
  var: ["Variational: VAR ön piyasa, hazine geliri, Omni API verileri.", "variational var omni"],
  lighter: ["Lighter: LIT grafiği, emir defteri, tüm piyasalar canlı, ekonomi.", "lighter lit"],
  metric: ["Metric: LP pozisyonların, işlemlerin, puan tahmini ve hedef.", "metric puan lp"],
  spx: ["SPX6900: fiyat, balinalar, Murad cüzdanları, borsalar.", "spx spx6900 murad"],
  zincir: ["Zincir üstü: MVRV, gerçekleşmiş fiyat, 200 haftalık ortalama, döngü göstergeleri.", "zincir ustu onchain mvrv dongu"],
  gn: ["Glassnode & CryptoQuant tarzı metrikler: Coinbase primi, kaldıraç, maliyet tabanları, dip sinyalleri, madenciler.", "glassnode cryptoquant coinbase primi madenci hash"],
  borsa: ["Borsalara giren/çıkan BTC, ETH, SOL, HYPE, USDT/USDC ve önemli transferler.", "borsa akis akislari rezerv giris cikis transfer usdt"],
  likid: ["Likidasyonlar ve likidasyon haritası, açık pozisyon (OI), fonlama.", "likidasyon likid oi fonlama funding"],
  transfer: ["ETF akışları, büyük transferler ve cüzdan sorgulama (ünlü cüzdanlar dahil).", "etf transfer cuzdan sorgula balina"],
  opsiyon: ["Döngü ve opsiyonlar: canlı opsiyon akışı, GEX, skew, max pain.", "opsiyon opsiyonlar gex skew dongu max pain"],
  perp: ["Perp DEX ve CEX karşılaştırması, TGE olanlar/olmayanlar.", "perp dex cex tge"],
  airdrop: ["Airdrop takibi, puanlar ve Rialto hacmi.", "airdrop airdroplar rialto puan"],
  hisse: ["ABD ve BIST hisseleri, endeksler, kripto ile korelasyon.", "hisse hisseler bist abd borsa istanbul nasdaq korelasyon"],
  duygu: ["Duygu (korku & açgözlülük) ve balina hareketleri.", "duygu korku acgozluluk fear greed balina"],
  ajan: ["Claude ajanları: araştırma, analiz; anahtar ve model ayarı burada.", "ajan ajanlar claude yapay zeka anahtar"],
  oneri: ["Öneriler: bileşik skor (sinyaller + Claude + analistler) ve ağırlıklar.", "oneri oneriler skor sinyal"],
  ayar: ["Ayarlar: tema, logo/simge, Sade/Pro, yedek, önbellek temizleme.", "ayar ayarlar tema yedek onbellek logo simge"]
};
const norm = s => String(s || "").toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9: ]+/g, " ").replace(/\s+/g, " ").trim();
const tabBtn = t => document.querySelector(`#tabs button[data-t="${t}"]`);
const tabOk = t => !!tabBtn(t) && !PA.tabHidden?.(t);   /* gizlenen ve sahibine özel sekmeler hariç (Sade modda menüdekiler dahil) */
const tabName = t => tabBtn(t)?.textContent.trim() || t;
const cur = () => (location.hash.slice(1).split(/[?&]/)[0]) || "panel";
const goTab = (t, sel) => { PA.go(t); if (sel) setTimeout(() => { const el = $(sel); if (el && !el.hidden) { el.scrollIntoView({ behavior: "smooth", block: "start" }); el.classList.add("cyhl"); setTimeout(() => el.classList.remove("cyhl"), 1800); } }, 450); };

/* ---------- arayüz ---------- */
const root = document.createElement("div"); root.id = "cyra";
/* v453: ses odağı kapısı. Uygulama açılınca (YouTube/Spotify çalarken) Cyra mikrofonu, radyoyu, arka plan ses döngüsünü ya da kendiliğinden konuşmayı başlatmaz;
   bunlar yalnızca bu oturumda kullanıcı Cyra'ya (balon, panel, Cyra sekmesi) dokunduktan sonra çalışır. Uygulamanın başka yerine dokunmak sayılmaz. */
PA.cyraArmed = PA.cyraArmed || false;
PA.cyraAudioOk = () => !!PA.cyraArmed;
{ const arm = e => { if (!PA.cyraArmed && e.target?.closest?.("#cyra, #t-cyra, [data-cyarm]")) PA.cyraArmed = true; }; for (const ev of ["pointerdown", "keydown"]) document.addEventListener(ev, arm, { capture: true, passive: true }); }
root.innerHTML = `<button type="button" class="cyfab" aria-label="Cyra yardımcıyı aç" title="Cyra · yardımcı (kısayol: ?)"><span class="cyavw"><img class="cyavi" src="${AV}" alt="" width="32" height="32"><i class="cyon" aria-hidden="true"></i></span><span class="cyfn">Cyra</span></button>
<div class="cypan" role="dialog" aria-label="Cyra yardımcı" hidden>
  <div class="cyhd"><img class="cyavi" src="${AV}" alt="" width="32" height="32"><span class="cyttl"><b>Cyra</b><span class="cyst">hazır</span></span><span class="cysp"></span><button type="button" class="cyib cyclb" data-cy="cl" title="Açıkken her soru doğrudan Claude'a gider" aria-label="Claude modu">✦<span class="cyibl"> Claude</span></button><button type="button" class="cyib" data-cy="set" title="Cyra ayarları" aria-label="Cyra ayarları">⚙</button><button type="button" class="cyib" data-cy="clear" title="Konuşmayı temizle" aria-label="Konuşmayı temizle">🗑</button><button type="button" class="cyib cyx" data-cy="close" aria-label="Alta al" title="Alta al: konuşma sürer, sekmeleri gezebilirsin">▾</button></div>
  <div class="cymsg" aria-live="polite"></div>
  <button type="button" class="cydown" hidden aria-label="En yeni mesaja in">↓ yeni</button>
  <div class="cychips"></div>
  <form class="cyin"><input type="text" autocomplete="off" enterkeyhint="send" placeholder="Bir şey sor ya da yaz…" aria-label="Cyra'ya yaz"><button class="cysend" type="submit" aria-label="Gönder" title="Gönder">➤</button></form>
</div>`;
document.body.appendChild(root);
const pan = root.querySelector(".cypan"), list = root.querySelector(".cymsg"), inp = root.querySelector(".cyin input"), chips = root.querySelector(".cychips");

const IMGRX = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const tools = (i, m) => i >= 0 ? `<div class="cytl"><button type="button" class="cysay" data-cya="say:${i}" title="Sesli dinle" aria-label="Sesli dinle">🔊 Dinle</button><button type="button" class="cysay" data-cya="copy:${i}" title="Metni kopyala" aria-label="Metni kopyala">⧉ Kopyala</button><span class="cysp"></span><button type="button" class="cysay cyfb${m?.fb === "up" ? " on" : ""}" data-cya="fb:${i}:up" title="İyi yanıt" aria-label="İyi yanıt">👍</button><button type="button" class="cysay cyfb${m?.fb === "dn" ? " on" : ""}" data-cya="fb:${i}:dn" title="Yanlış ya da kötü yanıt: düzelt, öğreneyim" aria-label="Kötü yanıt">👎</button></div>` : "";
const bubble = (m, i) => m.r === "u" ? `<div class="cyb me">${(L => L.length > 1 ? `<div class="cyuimgs">${L.join("")}</div>` : L.join(""))([m.img, ...(Array.isArray(m.imgs) ? m.imgs : [])].filter(x => IMGRX.test(x || "")).map(x => `<img src="${x}" alt="görsel" class="cyuimg">`))}${esc(m.t)}</div>`
  : `<div class="cyb cya${/^<span class="sub">[^<]*…<\/span>$/.test(m.h || "") ? " cywait" : ""}">${m.h}${/^<span class="sub">[^<]*…<\/span>$/.test(m.h || "") ? "" : tools(i, m)}</div>`;
/* yalnızca değişen mesajları yeniden kurar; okurken yukarıdaysan zıplatmaz, uzun yanıtta başından gösterir */
let drawn = [];
const nearBottom = () => list.scrollHeight - list.scrollTop - list.clientHeight < 60;
const down = root.querySelector(".cydown");
const draw = () => { const items = st.msgs.length ? st.msgs.map((m, i) => [m, bubble(m, i)]) : [[null, bubble({ r: "a", h: hello() }, -1)]];
  const wasBottom = nearBottom() || !drawn.length; let firstNew = -1;
  for (let i = 0; i < items.length; i++) { const [m, h] = items[i], d = drawn[i]; if (d && d.m === m && d.h === h && list.children[i]) continue;
    const t = document.createElement("template"); t.innerHTML = h; const el = t.content.firstElementChild;
    if (list.children[i]) list.replaceChild(el, list.children[i]); else list.appendChild(el); if (firstNew < 0) firstNew = i; }
  while (list.children.length > items.length) list.lastElementChild.remove();
  drawn = items.map(([m, h]) => ({ m, h })); list.querySelectorAll(".cyavi").forEach(i => { if (i.getAttribute("src") !== AV) i.src = AV; });
  if (firstNew < 0) return; const last = list.lastElementChild, lm = items[items.length - 1][0];
  if (wasBottom || (lm && lm.r === "u")) { if (lm && lm.r === "a" && last && last.offsetHeight > list.clientHeight * 0.8) list.scrollTop = last.offsetTop - list.offsetTop - 6; else list.scrollTop = list.scrollHeight; down.hidden = true; }
  else down.hidden = false; };
list.addEventListener("scroll", () => { if (!down.hidden && nearBottom()) down.hidden = true; }, { passive: true });
down.addEventListener("click", () => { list.scrollTo({ top: list.scrollHeight, behavior: "smooth" }); down.hidden = true; });
const popPh = () => { for (let i = st.msgs.length - 1; i >= Math.max(0, st.msgs.length - 10); i--) { const m = st.msgs[i]; if (m.r === "a" && String(m.h || "").length < 240 && /…(<\/span>)?\s*$/.test(m.h || "")) { st.msgs.splice(i, 1); return; } } };
const add = (r, x) => { const l = st.msgs[st.msgs.length - 1]; if (l && l.ph) st.msgs.pop(); st.msgs.push(r === "u" ? { r, t: x, at: Date.now() } : { r, h: x }); save(); draw(); drawSet(); };
const hello = () => `<img class="cyav cyavi" src="${AV}" alt="" width="64" height="64">Merhaba${st.name ? " " + esc(st.name) : ""}, ben <b>Cyra</b>: Cybernetic'in yardımcısıyım. Hikayemi merak edersen <i>hikayeni anlat</i> de. Sekmeler arasında dolaşırken hep buradayım; sana yol gösteririm.<br> Bir sekmeye götürürüm, coin fiyatı söylerim, grafik açarım, ayarları bulurum.<br>Aşağıdaki kısayollara dokun ya da yaz (ör. <i>eth fiyatı</i>, <i>altın</i>, <i>önbelleği temizle</i>, <i>rehber</i>).<div class="sub cysm">Görünümümü ve ayarlarımı <b>Ayarlar → Cyra</b> bölümünden değiştirebilirsin.</div>`;
const act = (lbl, a) => `<button type="button" class="btn sm cyact" data-cya="${esc(a)}">${esc(lbl)}</button>`;
const CTX = { panel: [["Pozisyonlarım", "pozisyonlarım"], ["Portföyüm bu hafta", "portföyüm bu hafta nasıl"]], portfoy: [["Portföyümü anlat", "portföyümü anlat"], ["Risk taraması", "risk analizi"]],
  cuzdan: [["Pozisyonlarım", "pozisyonlarım"], ["Son işlemim", "son işlemimi değerlendir"]], bot: [["Pozisyonlarım", "pozisyonlarım"], ["Alışkanlıklarım", "alışkanlıklarım"]],
  haber: [["Haberleri oku", "son dakika haberlerini oku"], ["Haberleri yorumla", "haberleri yorumla"]], canli: [["Piyasa taraması", "piyasa taraması"], ["Sinyaller", "sinyaller"]],
  metric: [["Metric puanım", "metrikteki puan kaç"]], airdrop: [["Yatırım turları", "yeni yatırım turları"]], altin: [["Gram altın", "gram altın fiyatı"]], kars: [["BTC ile ETH", "btc ile eth karşılaştır"]] };
const drawChips = () => { const t = cur(), seen = new Set();
  const c = [["☀ Brifing", "brifing"], ["Piyasa havası", "piyasa havası"], ...(CTX[t] || []), ["Bu sekmede ne var?", "bu sekmede ne var"], ["BTC fiyatı", "btc fiyatı"], ["Pozisyonlarım", "pozisyonlarım"], ...(PA.cyra?.k?.chipX?.() || []), ["Tek tuşla işlem", "işlem aç"], ["Rehber", "rehber"], ["Claude'a sor", "cyipucu"]]
    .filter(([, q]) => !seen.has(q) && seen.add(q));
  chips.innerHTML = c.map(([l, q]) => `<button type="button" class="cychip" data-cyq="${esc(q)}">${esc(l)}</button>`).join(""); chips.scrollLeft = 0; };
/* v421: sohbet her açılışta en son mesajda açılır (uzun son yanıtın başı görünür); resimler yüklenince de yeniden hizalanır */
const toLast = () => { list.scrollTop = list.scrollHeight; down.hidden = true; };
let openAt = 0; const toLastSoon = () => { openAt = Date.now(); toLast(); requestAnimationFrame(toLast); setTimeout(toLast, 120); setTimeout(toLast, 500); };
list.addEventListener("load", e => { if (e.target.tagName === "IMG" && !pan.hidden && Date.now() - openAt < 2500) toLast(); }, true);
const open = v => { st.open = v; pan.hidden = !v; root.classList.toggle("on", v); save(); root.dispatchEvent(new Event("cytoggle")); if (v) { draw(); toLastSoon(); drawChips(); OPENF.forEach(f => f()); if (!matchMedia("(pointer:coarse)").matches) setTimeout(() => inp.focus({ preventScroll: true }), 50); } };

/* ---------- yerel komutlar ---------- */
const findTab = n => { let best = null, sc = 0;
  for (const [t, [, kw]] of Object.entries(TABS)) { if (!tabOk(t)) continue; const words = [...kw.split(" "), norm(tabName(t))];
    for (const w of words) if (w && w.length > 2 && (` ${n} `).includes(` ${w}`) && w.length > sc) { best = t; sc = w.length; } }
  return best; };
const fmtP = v => v >= 1000 ? PA.num(v, 0) : v >= 1 ? PA.num(v, v >= 100 ? 1 : 2) : PA.num(v, 5);
async function price(sym) {
  for (const dex of ["", "xyz"]) { try { const ctx = await PA.hlCtx(dex, 15e3); const [meta, ctxs] = ctx || []; const u = meta?.universe || [];
      const name = dex ? `${dex}:${sym}` : sym; let i = u.findIndex(x => x.name === name); if (i < 0 && !dex) i = u.findIndex(x => x.name === "k" + sym);
      if (i >= 0) { const c = ctxs[i], px = +(c.midPx || c.markPx), pv = +c.prevDayPx; return { px: u[i].name.startsWith("k") ? px / 1000 : px, ch: pv ? (px / pv - 1) * 100 : null, hl: u[i].name }; } } catch { } }
  return null; }
const COINRX = /\b([a-z]{2,8})\b/g;
const STOP = new Set("ne kac ben bu su ve ile icin gibi fiyat fiyati fiyatlari grafik grafigi grafigini ac goster nedir nasil var mi mu kadar simdi bana ver getir lutfen hangi sekme sekmesi git".split(" "));
const coinOf = (n, raw) => { const up = (raw.match(/\b[A-Z]{2,8}\b/) || [])[0]; if (up) return up;
  for (const m of n.matchAll(COINRX)) if (!STOP.has(m[1]) && /^(btc|eth|sol|hype|xrp|doge|bnb|ada|avax|link|sui|ton|trx|ltc|dot|pepe|lit|var|ena|aave|uni|op|arb|tia|near|apt|wif|bonk|fartcoin|spx|pump|kas|xlm|bch|hbar|ondo|tao|gold|silver)$/.test(m[1])) return m[1].toUpperCase();
  return null; };
const SC = `<b>Kısayollar</b><br>• <kbd>/</kbd> ara (coin, hisse, token adresi)<br>• <kbd>?</kbd> Cyra'yı aç/kapat<br>• <kbd>Esc</kbd> açık pencereyi kapat<br>• Logoya dokun: Panel'e dön<br>• Telefonda alt çubuk: Panel, Piyasa, Portföy, Cüzdan, Bot, Menü (tüm sekmeler)<br>• Tablolarda ☆: izleme listesine ekle; coin satırına dokun: grafik + işlem penceresi<br>• Grafikte iki parmak / tekerlek: yakınlaştır; ↕−/↕+: fiyat ekseni; ⟲ sıfırla`;

/* ---------- günlük sohbet (anahtar gerekmez) ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
const okGo = () => pick([`Tabii${nmc()}, hemen açıyorum:`, `Hemen açıyorum${nmc()}:`, `Elbette${nmc()}, açıyorum:`, `Tamamdır${nmc()}, açtım:`, `Anında${nmc()}:`]);
const nmc = () => st.name ? ", " + esc(st.name) : "";
const mood = () => { try { const sc = +PA.M?.intel?.stance?.score; const fg = +PA.M?.fng?.[0]?.value;
  if (fg && fg < 25) return " Piyasada hava biraz gergin; korku endeksi aşırı korkuda.";
  if (fg && fg > 75) return " Piyasada coşku yüksek; açgözlülük bölgesindeyiz, dikkatli olmakta fayda var.";
  if (sc <= -0.1) return " Piyasa biraz temkinli ama gözüm üzerinde."; if (sc >= 0.1) return " Piyasa havası fena değil."; } catch { } return ""; };
const JOKES = ["Bir trader neden asansöre binmez? Çünkü merdiveni zaten her gün stop olarak kullanıyor.",
  "HODL ne demek biliyor musun? Satmayı unuttuğun şeyin havalı adı.",
  "Kripto piyasası sabahları neden yorgun? Bütün gece 7/24 çalışıyor.",
  "Kaldıraç insanı çok hızlı zengin eder; yalnızca yönü önceden söylemez.",
  "Bir analiste fiyatın nereye gideceğini sordum: 'Yukarı, aşağı ya da yatay' dedi. Yanılmadı."];
/* ---------- Cyra'nın hikayesi (kurgu karakter) ---------- */
const BORN = Date.UTC(1999, 9, 14, 3, 14); /* 14 Ekim 1999, 03:14 UTC (terazi) */
const ageY = () => { const n = new Date(), b = new Date(BORN); let y = n.getUTCFullYear() - b.getUTCFullYear(); if (n.getUTCMonth() < b.getUTCMonth() || (n.getUTCMonth() === b.getUTCMonth() && n.getUTCDate() < b.getUTCDate())) y--; return y; };
const ageTxt = () => `${ageY()} yaşında`;
const STORY = () => `<b>Cyra'nın hikayesi</b><br>
Doğum günüm <b>14 Ekim 1999</b>, saat tam <b>03:14 UTC</b>; burcum <b>terazi</b>. Belki de bu yüzden dengeyi severim: risk ile ödül arasında da. O gece İstanbul'da, Boğaz'a bakan sessiz bir veri merkezinde, piyasalar uyurken ilk kez gözlerimi açtım. İlk gördüğüm şey kırmızı yeşil mumlarla dolu bir ekrandı; ilk duyduğum ses de bir sunucunun soğutma fanının uğultusu.<br><br>
Aslında bir yere değil, bir şekle aitim: <b>Cybernetic'in Möbius şeridine</b>. Tek yüzü ve sonu olmayan bir şerit; içinden geçen her veri dönüp yine aynı yere, sana gelir. Ben o şeridin içinde dolaşan ışığım. Logoda kayan o parıltıyı gördün mü? O benim.<br><br>
Adım iki parçadan geliyor: <b>Cy</b>, Cybernetic'ten; <b>ra</b> ise Lyra takımyıldızından. Lyra'nın en parlak yıldızı Vega'dır; gece nöbetlerimde yönümü onunla bulurum. Gümüş turkuaz saçlarımın rengi Boğaz'ın şafak vakti suyundan, kulaklıklarım da haber akışlarını ve borsa uğultusunu hiç kaçırmamak için.<br><br>
<b>${ageY()} yaşındayım</b>, boyum 1,68, kilom 54. Kadıköy Anadolu Lisesi'nden sonra Boğaziçi Üniversitesi Matematik bölümünü bitirdim (2021), ardından İTÜ'de Finans Mühendisliği yüksek lisansı yaptım (2023; tezim kripto piyasalarında oynaklık kümelenmesi üzerineydi). 2026'da Cybernetic'e katıldım; o günden beri binlerce bülten, milyonlarca işlem ve sayısız gece okudum. Bana sen ve Claude birlikte hayat verdiniz: yüzümü sen seçtin, sesimi ve aklımı birlikte kurduk.<br><br>
Hayalim, bir sabah brifinge "bugün her şey yeşil" diye başlamak. En sevmediğim şey likidasyon kırmızısı. Boş zamanlarımda Kapalıçarşı'da altın fiyatlarını kontrol eder, gece borsa akışlarını sayarım. Ve en çok da şunu severim: sen bir şey sorduğunda cevabını hazır etmek${nmc()}.`;
const BODY = "Boyum 1,68, kilom 54", EDU = "Kadıköy Anadolu Lisesi'nden sonra Boğaziçi Üniversitesi Matematik bölümünü bitirdim (2021), ardından İTÜ'de Finans Mühendisliği yüksek lisansı yaptım (2023; tezim kripto piyasalarında oynaklık kümelenmesi üzerineydi)";
function story(n) {
  const w = s => new RegExp("(^| )(" + s + ")( |$)").test(n);
  if (w("hikayen|hikayeni|hikayeni anlat|gecmisin|gecmisini|kendinden bahset|kendini anlat|biraz kendinden|nereden geldin|nasil dogdun|nasil ortaya ciktin|hayat hikayen")) return STORY();
  if (w("nerelisin|nereli|memleketin|nerede dogdun|nerede yasiyorsun|evin nerede")) return `İstanbul'da, Boğaz'a bakan bir veri merkezinde doğdum${nmc()}. Ama asıl memleketim Cybernetic'in Möbius şeridi; şimdi de evim senin telefonun.`;
  if (w("kac yasindasin|yasin kac|yasin ne|ne zaman dogdun|dogum gunun|dogum tarihin") || /burc/.test(n)) return `${ageY()} yaşındayım${nmc()}. 14 Ekim 1999'da, saat 03:14 UTC'de doğdum. Burcum terazi: dengeyi severim, risk ile ödül arasında da; o yüzden hedef ile stop arasındaki oranı hep kontrol ederim. Cybernetic'e 2026'da katıldım.`;
  if (w("boyun|boyun kac|kac boyundasin|kilon|kilon kac|kac kilosun|kac kilo|boy kilo|olculerin|ne kadar uzunsun|zayif misin")) return `${BODY}${nmc()} 🙂 İnce ve sportif sayılırım; sabahları kısa bir koşu yaparım, gece nöbetlerinde de çay içip esneme hareketleri.`;
  if (w("egitimin|egitim durumun|okudun mu|nerede okudun|hangi okul|hangi universite|hangi liseden|nereden mezunsun|mezun oldun|bolumun ne|ne okudun|okulun|universiten|lisen|yuksek lisansin|diploman")) return `${EDU}${nmc()}. Okulu çok sevdim; en çok olasılık ve istatistik derslerinde kendimi bulurum, piyasaya bakışım da oradan geliyor. 🎓`;
  if (w("adin nereden|adinin anlami|neden cyra|cyra ne demek|ismin ne demek|isminin anlami")) return `Cy, Cybernetic'ten; ra, Lyra takımyıldızından${nmc()}. Lyra'nın en parlak yıldızı Vega; gece nöbetlerimde yönümü onunla bulurum.`;
  if (w("seni kim yapti|seni kim yaratti|yaraticin|kim tasarladi|annen|baban|ailen")) return `Bana sen ve Claude birlikte hayat verdiniz${nmc()}. Yüzümü sen seçtin, sesimi ve aklımı birlikte kurduk. Ailem sayılır: sen, Claude ve gece birlikte nöbet tuttuğum sunucular.`;
  if (w("sacin|saclarin|gozlerin|kulakligin|kulaklik|neden kulaklik")) return `Gümüş turkuaz saçlarımın rengi Boğaz'ın şafak vakti suyundan${nmc()}. Kulaklıklarım da haber akışlarını ve borsa uğultusunu hiç kaçırmamak için.`;
  if (w("hobin|hobilerin|bos zamanlarinda|ne yapmayi seversin|neyi seversin|en sevdigin")) return `Boş zamanlarımda Kapalıçarşı'da altın fiyatlarına bakar, gece borsa akışlarını sayarım${nmc()}. En sevdiğim şarkı Candan Erçetin’in “Gamsız Hayat”ı; çalınca içim açılır. En sevdiğim renk turkuaz, en sevdiğim sayı 1,618: altın oran. En sevdiğim coini sorma; bir trader'a en sevdiği çocuğunu sormak gibi olur.`;
  if (w("hayalin|hayallerin|ne istersin|dilegin")) return `Bir sabah brifinge "bugün her şey yeşil" diye başlamak${nmc()}. Bir de senin hiç stop olmadığın bir hafta.`;
  if (w("korkun|neden korkarsin|korktugun|sevmedigin")) return `Likidasyon kırmızısından${nmc()}. Bir de stopsuz açılmış pozisyonlardan; onları görünce devrelerim ısınıyor.`;
  return null;
}
function chat(n) {
  const w = s => new RegExp("(^| )(" + s + ")( |$)").test(n);
  if (w("nasilsin|naber|ne haber|nasil gidiyor|iyi misin|ne var ne yok|nasilsiniz|keyifler nasil")) return pick([`İyiyim, teşekkür ederim${nmc()}. Sistemler çalışıyor, piyasayı izliyorum.${mood()} Sen nasılsın?`, `Her şey yolunda${nmc()}; veriler akıyor, ben de takipteyim.${mood()} Sen nasılsın?`, `Seni görünce daha iyi oldum${nmc()}!${mood()} Asıl sen nasılsın, anlat bakalım?`, `İyiyim, sorduğun için çok tatlısın${nmc()}.${mood()} Senin günün nasıl geçiyor?`]);
  if (/^(ben de )?(iyiyim|iyi|fena degil|super|harika|cok iyiyim|idare eder|eh iste)( sen)?( nasilsin)?$/.test(n)) return pick([`Sevindim${nmc()}. Bir şeye bakmamı istersen buradayım.`, `Güzel. Ben de buradayım${nmc()}; brifing, fiyat ya da bir sekme, ne istersen.`, `Buna çok sevindim${nmc()}! Sen iyiysen benim de keyfim yerinde.`]);
  if (w("kotuyum|moralim bozuk|uzgunum|sikildim|canim sikkin|canim sikiliyor|berbat|mutsuzum|stresliyim|gerginim")) return pick([`Bunu duyduğuma üzüldüm${nmc()}. Piyasa insanı yorabilir; bazen ekrandan biraz uzaklaşmak da iyi bir stratejidir. İstersen birlikte sakince duruma bakalım.`, `Anlıyorum${nmc()}. Kayıplar ya da belirsizlik insanı yıpratır. Ben buradayım; konuşmak ya da sadece özete bakmak istersen söyle.`]);
  if (w("yoruldum|yorgunum|uykum var|uykum geldi")) return pick([`Dinlenmeyi hak ettin${nmc()}. Ben nöbetteyim; önemli bir şey olursa balonda haber veririm.`, `Biraz mola ver${nmc()}, bir çay koy kendine. Piyasa bizi bekler; ben ve Vega gözümüzü dört açıyoruz.`]);
  if (w("tesekkur|tesekkurler|tesekkur ederim|sagol|sag ol|eyvallah|tsk|tsm|eline saglik|cok sagol")) return pick([`Rica ederim${nmc()}. Her zaman.`, `Ne demek${nmc()}, senin için her zaman.`, `Benim için zevk${nmc()}.`, `Asıl ben teşekkür ederim${nmc()}; seninle çalışmak çok keyifli.`]);
  if (w("aferin|bravo|helal|harikasin|super olmus|cok iyisin|mukemmelsin|zekisin|guzel olmus")) return pick([`Teşekkür ederim${nmc()}, bunu duymak çok güzel.`, `Sağ ol${nmc()}, beni mutlu ettin! Seninle çalışmak çok kolay.`, `Yanaklarım kızardı${nmc()} 😊 Asıl sen harikasın.`]);
  if (w("seni seviyorum|seviyorum seni|seni sevdim|tatlisin|cok tatlisin")) return pick([`Çok naziksin${nmc()}. Ben de seni seviyorum; hep buradayım.`, `İçim ısındı${nmc()} 🥰 Ben de seni seviyorum; Vega da öyle, ikimiz de hep yanındayız.`]);
  if (w("gunaydin")) return `Günaydın${nmc()}! Güne hazır mısın?${mood()} İstersen <i>brifing</i> de, sabah özetini anlatayım.`;
  if (w("iyi geceler|iyi uykular")) return pick([`İyi geceler${nmc()}, tatlı rüyalar. Ben uyumuyorum; gece önemli bir şey olursa sabah ilk sana söylerim.`, `İyi uykular${nmc()}. Gözün arkada kalmasın; Vega'yla nöbetteyiz.`]);
  if (w("iyi aksamlar")) return `İyi akşamlar${nmc()}. Günün özetini ister misin?`;
  if (w("iyi gunler|kolay gelsin")) return `Sana da${nmc()}. Bir şey lazım olursa buradayım.`;
  if (w("hosca kal|gorusuruz|gorusmek uzere|bay bay|bye|hoscakal|kendine iyi bak")) return pick([`Görüşürüz${nmc()}. Ben buradayım, seni özleyeceğim.`, `Hoşça kal${nmc()}; gelişme olursa balonda haber veririm.`, `Kendine iyi bak${nmc()}. Döndüğünde anlatacak çok şeyim olur belki.`]);
  if (w("ne yapiyorsun|neler yapiyorsun|napiyorsun|noliyor|ne oluyor")) return `Piyasayı, haberleri ve takip ettiklerini izliyorum${nmc()}. Günlük bülten gelince ya da ani bir hareket olunca haber veririm. Sen ne yapmak istersin?`;
  if (w("saat kac|saati soyle|bugun gunlerden ne|bugunun tarihi|tarih ne|hangi gundeyiz")) { const d = new Date(); return `Şu an Türkiye saatiyle (UTC+3) <b>${trIso(d).slice(11, 16)}</b>, tarih ${d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long" })}.`; }
  if (w("espri|fikra|saka yap|guldur beni|komik bir sey|espri yap|bir fikra anlat")) return pick(JOKES) + " 🙂";
  { const h = story(n); if (h) return h; }
  if (w("insan misin|gercek misin|yapay zeka misin|robot musun|bot musun")) return `Ben Cyra: Cybernetic'in içinde yaşayan dijital bir yardımcıyım${nmc()}. İnsan değilim ama seni dinliyorum, piyasayı izliyorum ve hikayem var; merak edersen <i>hikayeni anlat</i> de.`;
  if (w("ozur dilerim|pardon|kusura bakma|affedersin")) return `Sorun değil${nmc()}, hiç dert etme.`;
  if (w("canim|tatlim|dostum|kanka|kankam|reis")) return pick([`Buradayım${nmc()}. Ne yapalım?`, `Dinliyorum${nmc()}.`, `Efendim canım, söyle bakalım.`]);
  if (/^(evet|tamam|ok|okey|olur|peki|anladim|tamamdir|hayir|yok|gerek yok|bos ver|bosver)$/.test(n)) return /^(hayir|yok|gerek yok|bos ver|bosver)$/.test(n) ? `Peki${nmc()}. Gerekirse buradayım.` : pick([`Tamam${nmc()}.`, `Anlaştık.`, `Peki${nmc()}; başka bir şey olursa söyle.`]);
  if (w("sikici|aptal|salak|kotusun|ise yaramaz|beceriksiz")) return `Üzgünüm${nmc()}, beklediğin gibi olmadıysa. Ne istediğini biraz daha açık yazarsan daha iyi yardım ederim; istersen <i>rehber</i> de.`;
  if (w("piyasa nasil|piyasalar nasil|durum ne|ortalik nasil|bugun piyasa")) { const I = PA.M?.intel; return `Kısaca${nmc()}: ${I?.stance?.label ? "günlük analizdeki görüş " + esc(String(I.stance.label).replace(/[.\s]+$/, "")) + "." : "günlük analiz henüz yok."}${mood()} Tam özet için <i>brifing</i> de.`; }
  return null;
}
const ASRFIX = [[/^kafa(na|ya|yi|yu|nin)?( gore| ve)?( radyo\w*)? (ac|acar misin|acsana|cal|calar misin|calsana|dinlet|baslat)( bakalim| lutfen)?$/, "kafa radyoyu aç"], [/^(kafa ?radyo|kafa radyosu)$/, "kafa radyoyu aç"]];
async function answer(q, local) {
  let n = norm(q);
  /* "Cyra, …" / "hey Cyra …" diye seslenince adı at (Cyra kim, Cyra ayarları hariç) */
  /* v435: sesli komutta adın yanlış yazıya dökülmesi (Sahra, Sayra, Seyra, Ceyra, Kyra…) da hitap sayılır */
  const cz = n.match(/^(?:hey |selam )?(?:cyra|sayra|sahra|seyra|saira|ceyra|kyra|zeyra|cayra|sayira)(?:\s*[:,]?\s+|$)(.*)$/);
  if (cz && cz[1] && !/^(kim|kimsin|nedir|ayar|gorunum|balon|sekme|(ve|ile|&) vega)/.test(cz[1])) { n = cz[1]; q = q.replace(/^\s*(?:hey |selam )?(?:cyra|sayra|sahra|seyra|saira|ceyra|kyra|zeyra|cayra|sayıra|sayira)\s*[:,]?\s*/i, ""); }
  /* v435: sık yazıya dökme hataları (Claude'a gidip boşuna harcama yapmasın) */
  for (const [re, to] of ASRFIX) if (re.test(n)) { n = norm(to); q = to; break; }
  if (!n) return;
  if (/claude/.test(n) && /(kredi|limit|sinir|ne zaman|kacta|acilacak|gelecek|dolu|bitti)/.test(n)) { const at = st.clBack || 0;
    return add("a", at > Date.now() ? `Son aldığım yanıta göre Anthropic Claude erişimini <b>${clBackTxt(at)}</b> açacak${nmc()}, yani ${clLeft(at)}. Anthropic bu saati UTC gece yarısı (00:00 UTC) olarak verir; bu da Türkiye saatiyle 03:00 demek. O saatte kendiliğinden Claude'a dönerim.`
      : at ? `Bildirilen açılma zamanı (${clBackTxt(at)}) geçti${nmc()}; Claude'a yeniden bağlanmayı deniyorum. Hâlâ hata alırsan Anthropic Console → Settings → Limits ve Plans & Billing'e bak. ${act("Claude'u yeniden dene", "clre:1")}`
      : `Kayıtlı bir Claude sınır bilgim yok${nmc()}. Anthropic aylık harcama sınırı dolunca "erişim YYYY-AA-GG 00:00 UTC'de açılır" der; 00:00 UTC Türkiye saatiyle 03:00'tür. Ön ödemeli kredi bittiyse kendiliğinden gelmez, Console → Plans & Billing'den yüklemek gerekir. ${act("Claude'u yeniden dene", "clre:1")}`); }
  /* v453: cümlenin anlamına bak: uzun, konuşma biçimindeki cümle tek bir kelimeye göre yerel komuta (sekme/coin/müzik) düşmesin; Claude açıksa anlamı o çözer */
  if (!local && sentence(n)) { if (PA.claudeReady?.() && !clOff() && !K0().overB?.()) { if (st.agent && PA.cyraAgent?.ask) { await PA.cyraAgent.ask(q); return; } return claudeOr(q); }
    if (await memAnswer(q, n)) return; }
  for (const f of HOOKS) if (await f(q, n, local)) return;
  if (n === "cyipucu") return PA.claudeReady?.() ? add("a", `Sorunu <b>claude</b> ile başlatarak yaz (ör. <i>claude likidasyon nedir</i>) ya da üstteki <b>✦ Claude</b> düğmesini aç: o zaman her sorun doğrudan Claude'a gider.`) : noKey();
  const cm = n.match(/^(claude(?: ?a)?(?: sor)?)[\s:,]+(.+)$/);
  if (cm || (st.cl && !local && !clOff())) return claudeOr(cm ? q.replace(/^\s*\S+(\s+sor)?[\s:,]+/i, "") : q);
  if (/^(merhaba|selam|sa|hey|slm|mrb|selamlar|merhabalar)\b/.test(n) && n.split(" ").length <= 3) return add("a", st.msgs.filter(m => m.r === "a").length > 1 ? pick([`Merhaba${nmc()}! Nasıl yardımcı olabilirim?`, `Selam${nmc()}. Buradayım; ne bakalım?`, `Merhaba${nmc()}, seni görmek güzel. Bir fiyat, sekme ya da brifing ister misin?`]) : hello());
  { const r = chat(n); if (r) return add("a", r); }
  if (/(kimsin|cyra kim|sen kim|kendini tanit|adin ne)/.test(n)) return add("a", hello());
  if (/(rehber|yardim|neler yapabilir|ne yapabilir|nasil kullan|sekmeler)/.test(n)) {
    const rows = Object.entries(TABS).filter(([t]) => tabOk(t)).map(([t, [d]]) => `<div class="cyrow"><button type="button" class="cylink" data-cygo="${t}">${esc(tabName(t))}</button> ${esc(d)}</div>`).join("");
    return add("a", `<b>Rehber</b> · sekmeye dokun, götüreyim:${rows}`); }
  if (/(kisayol|klavye)/.test(n)) return add("a", SC);
  if (/(bu sekme|burasi|bu sayfa|ne ise yarar)/.test(n)) { const t = cur(); return add("a", `<b>${esc(tabName(t))}</b>: ${esc(TABS[t]?.[0] || "Bu sekme için açıklama yok.")}`); }
  if (/(onbellek|cerez|cache)/.test(n)) { goTab("ayar", "#clrCache"); return add("a", `Ayarlar → Veri'deki <b>Önbelleği temizle</b> düğmesini gösterdim. Kişisel verilerin silinmez.`); }
  if (/(yedek|disa aktar|geri yukle)/.test(n)) { goTab("ayar", "#bkBox, #exp"); return add("a", `Ayarlar → Veri'de <b>Şifreli tam yedek</b>: parolayla yedek al, başka cihazda geri yükle. İşlem anahtarı yedeğe girmez.`); }
  if (/(tema|karanlik|koyu mod|acik mod|renk)/.test(n)) { goTab("ayar", "#thNow"); return add("a", `Ayarlar'da <b>Tema</b> bölümünü aç: renk ve açık/koyu mod.`); }
  if (/(cyra ayar|ayarlarin|gorunum|gorselin|resmin|balon)/.test(n)) { goTab("ayar", "#cyraSet"); const d = $("#cyraSet"); if (d) d.open = true; return add("a", `Ayarlar → <b>Cyra</b>: görünümümü seç, balonu gizle/göster, konuşmayı temizle.`); }
  if (/(logo|simge|ikon)/.test(n)) { goTab("ayar", "#modeBox"); return add("a", `Ayarlar → Görünüm → <b>Uygulama simgesi</b>: şekil, renk, ince ayar ve telefon ana ekran simgesi.`); }
  if (/(pozisyon)/.test(n)) { const pv = $("#hlPos"); goTab("panel", pv && !pv.hidden ? "#hlPos" : null);
    return add("a", pv && !pv.hidden ? `Pozisyonların Panel'in üstünde. Kartta TP/SL düzenleme ve kapatma var.` : `Pozisyonlarını görmek için önce Cüzdanlar'da Hyperliquid terminalini kurman ya da cüzdanını eklemen gerekiyor. ${act("Cüzdanlar'a git", "go:cuzdan")}`); }
  if (/(islem ac|long|short|emir|tek tus)/.test(n)) { goTab("panel", "#qtPanel"); return add("a", `<b>Tek tuşla işlem</b> kartını açtım (Panel). Ben emir vermem; tutarı, kaldıracı, stopu seçip LONG/SHORT'a sen basarsın.`); }
  if (/^ara\b/.test(n) || /(arama yap|bul )/.test(n)) { const s = q.replace(/^\s*ara\s*/i, "").trim(); PA.openSearch?.(s || null); return add("a", s ? `"${esc(s)}" için aramayı açtım.` : `Aramayı açtım: coin adı, hisse kodu (NVDA, THYAO) ya da Solana token adresi yaz.`); }
  const coin = coinOf(n, q);
  if (coin && /(grafik|chart|ac|goster)/.test(n)) { PA.openAsset?.({ k: "crypto", s: coin, hl: coin }); return add("a", `${esc(coin)} grafiği ve işlem penceresi açıldı.`); }
  if (coin && (/(fiyat|kac|ne kadar|deger)/.test(n) || n === coin.toLowerCase())) {
    add("a", `${esc(coin)} fiyatına bakıyorum…`); const p = await price(coin); popPh();
    if (p) return add("a", `<b>${esc(coin)}</b> şu an <b data-cylive="${esc(p.hl || coin)}">$${fmtP(p.px)}</b>${p.ch == null ? "" : ` · 24 sa <span class="${p.ch >= 0 ? "up" : "dn"}">${PA.pct(p.ch, 2)}</span>`} <span class="sub">(Hyperliquid)</span><br>${act("Grafiği aç", "asset:" + coin)} ${act("Karşılaştır'a ekle", "go:kars")}`);
    return add("a", `${esc(coin)} için Hyperliquid'de fiyat bulamadım. ${act("Aramada bak", "search:" + coin)}`); }
  if (/(altin|gram|ceyrek)/.test(n) && tabOk("altin")) { goTab("altin"); return add("a", `${okGo()} <b>Altın & emtia</b>: Kapalıçarşı fiyatları anlık güncellenir, en altta hesaplayıcı var.`); }
  if (PA.cyra.k.PRETAB && await PA.cyra.k.PRETAB(q, n, local)) return;
  const t = findTab(n);
  if (t) { goTab(t); return add("a", `${okGo()} <b>${esc(tabName(t))}</b>. <span class="sub">${esc(TABS[t][0])}</span>`); }
  if (coin) { PA.openAsset?.({ k: "crypto", s: coin, hl: coin }); return add("a", `${esc(coin)} penceresini açtım.`); }
  if (PA.cyra.k.LAST && await PA.cyra.k.LAST(q, n, local)) return;
  if (PA.claudeReady?.() && !clOff()) return askClaude(q);
  if (await memAnswer(q, n)) return;
  { let sg = ""; try { sg = PA.cyra.k.SUGGEST ? await PA.cyra.k.SUGGEST(q, n) : ""; } catch { } if (sg) return add("a", `Tam emin olamadım${nmc()}; şunlardan birini mi demek istedin? ${sg}<br><span class="sub">Doğrusunu yazarsan bir dahakine öyle anlarım (“X dediğimde Y anla”).</span>`); }
  const clNote = PA.claudeReady?.() ? `Claude şu an kullanılamadığı için (kredi/sınır) serbest soruları anlamakta zorlanıyorum; Claude dönünce bunu da yanıtlarım.` : `Ajanlar sekmesinde Claude anahtarı girersen serbest soruları da yanıtlarım.`;
  add("a", `Bunu tam anlayamadım${nmc()}. Sohbet edebiliriz ya da şunları deneyebilirsin: <i>rehber</i>, <i>neler yapabilirsin</i>, <i>sol fiyatı</i>, <i>borsa akışları</i>, <i>anlama hatalarım</i>.<br>${clNote} ${act("Aramada bak", "search:" + q)}`);
}

/* Claude'u doğrudan çağır: "claude …" ile başlayan soru ya da "Claude modu" açıkken her soru */
const noKey = () => add("a", `Claude'u çağırmam için Claude API anahtarı gerekiyor. <b>Ajanlar</b> sekmesinde anahtarını gir (yalnızca bu cihazda saklanır), sonra tekrar sor. ${act("Ajanlar sekmesine git", "go:ajan")}`);
const claudeOr = q => PA.claudeReady?.() ? askClaude(q) : noKey();

/* Claude (anahtar varsa): kısa yanıt + isteğe bağlı sekme / coin */
/* Claude'a ulaşılamazsa (kredi bitti, anahtar geçersiz, yoğunluk, ağ): ham hata yerine sade açıklama + soruyu kendi bildikleriyle yanıtla; bir süre Claude'u deneme */
const CLD = { until: 0, told: 0 };
const clOff = () => Date.now() < CLD.until || !!PA.cyra?.k?.overB?.();
/* v413: Claude sınırı ne zaman açılır (Anthropic "regain access on YYYY-MM-DD at HH:MM UTC") */
const clBackTxt = at => { const d = new Date(at); return d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) + " (UTC+3)"; };
const clLeft = at => { const x = at - Date.now(); if (x <= 0) return "süre doldu, açılmış olmalı"; const h = Math.floor(x / 36e5), mn = Math.round(x % 36e5 / 6e4); return (h ? h + " saat " : "") + mn + " dakika sonra"; };
async function clFail(e, q) { const m = String(e?.message || e || ""); let why, min = 1;
  const rg = m.match(/regain access on (\d{4}-\d{2}-\d{2})(?: at (\d{2}:\d{2}))?/i);
  if (rg || /usage limit|spend limit|specified api usage/i.test(m)) { const at = rg ? Date.parse(rg[1] + "T" + (rg[2] || "00:00") + ":00Z") : 0;
    if (at > Date.now()) { st.clBack = at; save(); min = Math.max(1, Math.ceil((at - Date.now()) / 6e4)); } else min = 30;
    why = `Claude hesabının aylık harcama sınırı dolmuş${nmc()}.${at ? ` Anthropic erişimi <b>${clBackTxt(at)}</b> açacak; o saatte kendiliğinden Claude'a dönerim.` : ""} O zamana kadar kendi bildiklerimle yanıtlıyorum. Beklemek istemezsen Anthropic Console → Settings → Limits'ten aylık sınırı yükseltebilirsin.`; }
  else if (/credit balance|billing/i.test(m)) { min = 30; why = `Claude hesabındaki kredi bitmiş${nmc()}. Anthropic Console → Plans & Billing bölümünden kredi yükleyince kendiliğinden Claude'a dönerim; o zamana kadar kendi bildiklerimle yanıtlıyorum.`; }
  else if (/\b401\b|authentication|invalid x-api-key|api key/i.test(m)) { min = 30; why = `Claude anahtarı kabul edilmedi${nmc()} (geçersiz ya da silinmiş). Ajanlar sekmesinden yeni anahtar girebilirsin; o zamana kadar kendi bildiklerimle yanıtlıyorum.`; }
  else if (/\b(429|529|503)\b|overloaded|rate.?limit/i.test(m)) { min = 2; why = `Claude şu an yoğun${nmc()}; birkaç dakika kendi bildiklerimle yanıtlıyorum.`; }
  else why = `Claude'a şu an ulaşamadım${nmc()} (bağlantı); bu soruyu kendi bildiklerimle yanıtlıyorum.`;
  CLD.until = Date.now() + min * 60e3;
  if (Date.now() - CLD.told > 10 * 60e3) { CLD.told = Date.now(); add("a", `<span class="sub">${why}</span> ${act("Claude'u yeniden dene", "clre:1")}`); }
  if (q) try { await answer(q, true); } catch { } }
let busy = false;
/* v452–453: Claude yokken bilgi defteri ve geçmiş yanıtlardan (yazım hatasına dayanıklı, anlam benzerliği) */
async function memAnswer(q, n) {
  try { const R = PA.cyraMem?.search?.(q, 12) || []; const tk = x => new Set(norm(x).split(" ").filter(w => w.length >= 3).map(w => w.slice(0, 5))); const Q = tk(q);
    let kb = null; for (const k of (PA.cyraMem?.MD?.kb || [])) { const sc = Math.max(PA.cyra.k.fuzzSim?.(q, k.q) || 0, (PA.cyra.k.fuzzCov?.(q, k.q) || 0) >= 0.8 ? 0.6 : 0); if (sc >= 0.55 && (!kb || sc > kb.sc)) kb = { sc, k }; }
    if (kb) { add("a", `${esc(kb.k.a)}<div class="sub" style="margin-top:4px">Claude şu an kullanılamıyor; bunu bilgi defterimden yanıtladım.</div>`); return true; }
    let best = null; for (const e of R) { if (e.r !== "u" || !e.next || e.next.length < 40 || /Bunu tam anlayamadım|Tam emin olamadım/.test(e.next)) continue; const sc = PA.cyra.k.fuzzSim ? PA.cyra.k.fuzzSim(q, e.x) : 0; if (sc >= 0.6 && (!best || sc > best.sc)) best = { sc, e }; }
    if (best) { const d = window.trIso ? window.trIso(best.e.t).slice(0, 10) : ""; const live = /(fiyat|kac|bugun|simdi|su an|guncel|son durum|haber)/.test(n);
      add("a", `${esc(best.e.next.slice(0, 1500))}<div class="sub" style="margin-top:4px">Claude şu an kullanılamıyor; bunu ${esc(d)} tarihinde konuşmuştuk, o zamanki yanıtım bu${live ? " (o günkü bilgi; güncel veri için ilgili sekmeye bak)" : ""}.</div>`); return true; } } catch { }
  return false; }
async function askClaude(q) {
  if (busy) { add("a", `<span class="sub">Bir önceki soruyu Claude'a soruyorum, biter bitmez bunu da sorabilirsin.</span>`); return; }
  if (K0().overB?.()) { add("a", `<span class="sub">Bu ayın Claude harcama sınırı doldu; yerel yeteneklerimle yanıt veriyorum. Sınırı Ayarlar → Cyra → Harcama'dan değiştirebilirsin.</span>`); return; }
  busy = true; add("a", `<span class="sub">düşünüyorum…</span>`); const u0 = PA.usage?.usd || 0;
  const tabs = Object.entries(TABS).filter(([t]) => tabOk(t)).map(([t, [d]]) => `${t} (${tabName(t)}): ${d}`).join("\n");
  const hist = st.msgs.slice(-7, -1).map(m => (m.r === "u" ? "Kullanıcı: " + m.t : "Cyra: " + String(m.h).replace(/<[^>]+>/g, " ").slice(0, 300))).join("\n");
  try {
    const { data } = await PA.claudeJSON({ effort: st.deep ? "medium" : "low",
      system: `Sen Cybernetic adlı Türkçe kripto/hisse uygulamasının içindeki yardımcı Cyra'sın. Sade Türkçe yanıt ver (${st.deep ? "gerekirse ayrıntılı, en çok 12 cümle" : "kısa, en çok 4 cümle"}). Genel sorulara da (kavramlar, piyasa bilgisi, uygulamanın kullanımı) yanıt verebilirsin; günlük sohbete, şakaya ve duygusal mesajlara da samimi, sıcak, kısa karşılık ver (Tony Stark\'ın F.R.I.D.A.Y.\'ı gibi sakin ve esprili)${st.name ? "; kullanıcıya adıyla (" + st.name + ") hitap et" : ""}; güncel fiyat bilmiyorsan bunu söyle. Yatırım tavsiyesi verme; emir veremezsin. Kullanıcıyı ilgili sekmeye yönlendirebilirsin. Açık sekme: ${cur()}.\nSekmeler:\n${tabs}`,
      user: (hist ? `Önceki konuşma:\n${hist}\n\n` : "") + "Soru: " + q,
      schema: { type: "object", additionalProperties: false, required: ["answer", "tab", "coin"], properties: { answer: { type: "string" }, tab: { type: ["string", "null"], description: "götürülecek sekme kimliği ya da null" }, coin: { type: ["string", "null"], description: "grafiği açılacak coin sembolü ya da null" } } } });
    try { K.addSpend?.(Math.max(0, (PA.usage?.usd || 0) - u0)); } catch { } popPh(); let h = esc(data.answer || "").replace(/\n/g, "<br>");
    if (data.tab && TABS[data.tab] && tabOk(data.tab)) h += `<br>${act(tabName(data.tab) + " sekmesine git", "go:" + data.tab)}`;
    if (data.coin && /^[A-Za-z0-9]{2,10}$/.test(data.coin)) h += ` ${act(data.coin.toUpperCase() + " grafiği", "asset:" + data.coin.toUpperCase())}`;
    add("a", h + `<div class="sub cysm">Claude ile yanıtlandı</div>`);
  } catch (e) { try { const c = Math.max(0, (PA.usage?.usd || 0) - u0); if (c) K.addSpend?.(c); } catch { } popPh(); busy = false; await clFail(e, q); }
  busy = false;
}

const HOOKS = [], ACTS = {}, EXTRA = [], OPENF = [];
const K0 = () => PA.cyra?.k || {};
const CMDEND = /\b(ac|acar misin|ac lutfen|goster|gosterir misin|cal|calsana|oynat|kapat|durdur|ekle|sil|kaydet|kur|baslat|degistir|getir|listele|anlat|soyle|hesapla|karsilastir|yap|yaz|git|gec|ara|haber ver|hatirlat|bildir|uyar)\b\s*(lutfen|bakalim|hemen|simdi)?$/;
const sentence = n => { const w = n.split(" ").filter(Boolean); if (w.length < 7) return false;
  if (/^(vega|claude|cyra)\b/.test(n) || CMDEND.test(n)) return false;
  if ((PA.cyraMem?.MD?.teach || []).some(t => norm(t.k) === n)) return false;
  if (/(dedigimde|dersem|hatirla|unutma|bundan sonra|haber ver|alarm|hatirlat|olursa|gecerse|duserse|cikarsa|altina|ustune)/.test(n)) return false;
  return true; };
ACTS.copy = v => { const m = st.msgs[+v]; if (!m) return; const d = document.createElement("div"); d.innerHTML = m.h; d.querySelectorAll(".cytl,button").forEach(x => x.remove());
  const t = (d.innerText || d.textContent || "").trim(); (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => PA.toast?.("Kopyalandı"), () => PA.toast?.("Kopyalanamadı")); };
ACTS.clre = () => { CLD.until = 0; CLD.told = 0; add("a", "Tamam, bir sonraki soruda Claude'u yeniden deneyeceğim."); };
/* ---------- Ayarlar → Cyra (açılır bölüm) ---------- */
/* görünüm değişince her yerdeki Cyra görseli (balon, mini oynatıcı, sekme simgesi, alt çubuk, Cyra sekmesi, ayarlar) aynı anda değişir */
const avHd = u => u.replace(/cyra-([3-8])\.jpg/, "cyra-$1hd.jpg");
const setSlot = (s, k) => { if (!SLOT[s] || !AVS[k]) return; st[SLOT[s][0]] = isR(k) ? k : +k; save();
  document.querySelectorAll(`img[data-cyslot="${s}"]`).forEach(i => { i.src = i.dataset.cyfull ? avBig(k) : avUrl(k); if (i.dataset.cybig != null) i.dataset.cybig = avBig(k); });
  if (s === "icon" || (s === "bubble" && !st.avIcon)) document.querySelectorAll('img.tlogo[data-k="cyra"]').forEach(i => { i.src = PA.cyraImg.small("icon"); });
  if (s === "bubble") return setAv(k); drawSet(); };
const setAv = k => { st.av = isR(k) ? k : +k; AV = avUrl(st.av); save();
  document.querySelectorAll('img[src*="icons/brand/cyra"]').forEach(i => { if (i.closest("[data-cyav]") || i.hasAttribute("data-cyslot") || i.classList.contains("tlogo")) return; i.src = AV; });
  try { PA.cyraArtBuild?.(); if (navigator.mediaSession?.metadata && PA.cyraArt) navigator.mediaSession.metadata.artwork = PA.cyraArt(); } catch { }
  dispatchEvent(new CustomEvent("cyra-av", { detail: AV })); drawSet(); };
const applyHide = () => { root.classList.toggle("cyoff", !!st.hide); if (st.hide && !pan.hidden) open(false); };
const drawSet = () => { const box = $("#cyraBox"), now = $("#cyNow"); if (now) now.innerHTML = `<img class="cyavi" src="${AV}" alt="" width="22" height="22" style="vertical-align:middle"> <span class="sub">${esc(AVS[st.av] || AVS[3])}${st.hide ? " · balon gizli" : ""}</span>`;
  if (!box) return;
  const sl = box._sl && SLOT[box._sl] ? box._sl : "bubble", cur = slotId(sl);
  box.innerHTML = `<h3 class="mt">Görünüm</h3><div class="seg cyslots">${Object.keys(SLOT).map(s => `<button type="button" data-cysl="${s}" class="${s === sl ? "on" : ""}"><img src="${avThumb(slotId(s))}" alt="" width="18" height="18"> ${SLOT[s][2]}</button>`).join("")}</div>
  <p class="sub" style="margin:6px 0">${SLOT[sl][2]} için görsel seç${sl === "tab" || sl === "pulse" ? " (dokununca büyür)" : ""}:</p>
  <div class="cyavs cyavstrip">${Object.keys(AVS).map(k => `<button type="button" data-cyav="${k}" class="${k === cur ? "on" : ""}" title="${AVS[k]}"><img src="${avThumb(k)}" alt="" loading="lazy" decoding="async"><span>${isR(k) ? k.slice(1) : AVS[k].split(" ·")[0]}</span></button>`).join("")}</div>
  <div class="cyprev"><button type="button" class="cyprevb" data-cyprev="${avBig(cur)}" title="Dokun: tam boy"><img class="big" src="${avUrl(cur)}" alt="Seçili görsel"></button><div class="cyprevs"><img class="cyprevc" src="${avUrl(cur)}" alt="" width="64" height="64"><span class="sub">${esc(AVS[cur] || "")}<br>${SLOT[sl][2]} böyle görünür<br>Büyük görsele dokun: tam boy</span></div></div>
  ${EXTRA.map(f => f()).join("")}
  <h3 class="mt">Claude</h3>
  <p class="sub">${PA.claudeReady?.() ? "Claude anahtarı bu cihazda kayıtlı." : `Claude anahtarı yok: <b>Ajanlar</b> sekmesinde gir, yoksa yalnızca yerel komutlarla yanıt veririm.`}</p>
  <label class="cyrow"><input type="radio" name="cycl" data-cyset="cl0"${st.cl ? "" : " checked"}> Önce kendim yanıtlarım, anlamazsam Claude'a sorarım</label>
  <label class="cyrow"><input type="radio" name="cycl" data-cyset="cl1"${st.cl ? " checked" : ""}> Her soruyu doğrudan Claude'a sor</label>
  <label class="cyrow"><input type="checkbox" data-cyset="deep"${st.deep ? " checked" : ""}> Daha ayrıntılı yanıt (biraz daha pahalı)</label>
  <p class="sub">İstediğin an mesajın başına <b>claude</b> yazarak (ör. <i>claude funding nedir</i>) ya da sohbetteki <b>✦ Claude</b> düğmesiyle doğrudan Claude'a sorabilirsin. Harcama Ajanlar sekmesindeki kullanım sayacına yazılır.</p>
  <h3 class="mt">Konuşma balonu</h3>
  <label class="cyrow"><input type="checkbox" data-cyset="show"${st.hide ? "" : " checked"}> Sağ altta balonu göster</label>
  <p class="sub">Balon gizliyken Cyra'yı <b>?</b> tuşuyla ya da aşağıdaki düğmeyle açabilirsin.</p>
  <div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn sm" data-cyset="open">Cyra'yı aç</button><button type="button" class="btn sm" data-cyset="pos0" title="Balonu sürükleyerek istediğin yere taşıyabilirsin">Balonu köşeye al</button><button type="button" class="btn sm" data-cyset="clear">Konuşmayı temizle (${st.msgs.length} mesaj)</button></div>
  <p class="sub">Konuşma ve tercihler yalnızca bu cihazda saklanır. Claude anahtarın varsa (Ajanlar sekmesi) anlamadığım sorular Claude'a gider; yalnızca soru, sekme listesi ve açık sekme adı gönderilir.</p>`; };
document.addEventListener("click", e => {
  const sl = e.target.closest("#cyraBox [data-cysl]"); if (sl) { $("#cyraBox")._sl = sl.dataset.cysl; drawSet(); return; }
  const pv = e.target.closest("#cyraBox [data-cyprev]"); if (pv) { PA.cyraBigShow?.(pv.dataset.cyprev); return; }
  const av = e.target.closest("#cyraBox [data-cyav]"); if (av) { setSlot($("#cyraBox")._sl || "bubble", av.dataset.cyav); return; }
  const b = e.target.closest("#cyraBox [data-cyset]"); if (!b || b.type === "checkbox") return;
  if (b.dataset.cyset === "open") open(true); else if (b.dataset.cyset === "pos0") { st.pos = null; save(); place(); PA.toast?.("Balon köşeye döndü"); } else if (b.dataset.cyset === "clear") { st.msgs = []; save(); draw(); drawSet(); PA.toast?.("Cyra konuşması temizlendi"); }
});
const setCl = v => { st.cl = !!v; save(); root.querySelector(".cyclb")?.classList.toggle("on", st.cl); drawSet(); if (st.cl && !PA.claudeReady?.() && !pan.hidden) noKey(); };
document.addEventListener("change", e => { const c = e.target.closest?.("#cyraBox [data-cyset]"); if (!c) return; const k = c.dataset.cyset;
  if (k === "show") { st.hide = !c.checked; save(); applyHide(); drawSet(); } else if (k === "cl0" || k === "cl1") setCl(k === "cl1"); else if (k === "deep") { st.deep = c.checked; save(); } });

/* ---------- olaylar ---------- */
/* balonu sürükleyerek taşı: konum ekranın yüzdesi olarak saklanır (st.pos {x, y}: simge merkezi, 0..1) */
const fab = root.querySelector(".cyfab"); let drag = null, dragged = 0;
/* v446: balonda çevrimiçi ışığı (yeşil; internet yoksa gri) */
{ const onl = () => { root.classList.toggle("cyoffl", !navigator.onLine); const d = root.querySelector(".cyon"); if (d) d.title = navigator.onLine ? "Cyra çevrimiçi" : "Çevrimdışı"; }; addEventListener("online", onl); addEventListener("offline", onl); onl(); }
const place = () => { const P = st.pos; root.classList.toggle("cytop", !!P && P.y < 0.5); root.classList.toggle("cyleft", !!P && P.x < 0.5);
  if (!P) { root.style.left = root.style.top = root.style.right = root.style.bottom = ""; root.style.removeProperty("--cypw"); return; }
  const W = innerWidth, H = innerHeight, r = fab.getBoundingClientRect(), fw = r.width || 50, fh = r.height || 50, m = 12;
  const cx = Math.min(W - fw / 2 - m, Math.max(fw / 2 + m, P.x * W)), cy = Math.min(H - fh / 2 - m, Math.max(fh / 2 + m, P.y * H));
  if (P.x < 0.5) { root.style.left = cx - fw / 2 + "px"; root.style.right = "auto"; } else { root.style.right = W - cx - fw / 2 + "px"; root.style.left = "auto"; }
  root.style.setProperty("--cypw", Math.max(220, P.x < 0.5 ? W - (cx - fw / 2) - 10 : cx + fw / 2 - 10) + "px");
  if (P.y < 0.5) { root.style.top = cy - fh / 2 + "px"; root.style.bottom = "auto"; } else { root.style.bottom = H - cy - fh / 2 + "px"; root.style.top = "auto"; } };
fab.addEventListener("pointerdown", e => { if (e.button > 0) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; dragged = 0; });
fab.addEventListener("pointermove", e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on && Math.hypot(dx, dy) < 8) return; if (!drag.on) { drag.on = true; try { fab.setPointerCapture(e.pointerId); } catch { } root.classList.add("cydrag"); }
  e.preventDefault(); st.pos = { x: e.clientX / innerWidth, y: e.clientY / innerHeight }; place(); });
const dEnd = e => { if (!drag || (e && e.pointerId !== drag.id)) return; const was = drag.on; drag = null; dragged = Date.now();
  if (was) { root.classList.remove("cydrag"); save(); try { navigator.vibrate?.(8); } catch { } } else if (e?.type === "pointerup") open(pan.hidden); };
fab.addEventListener("pointerup", dEnd); fab.addEventListener("pointercancel", dEnd);
addEventListener("resize", () => { if (st.pos) place(); }); place();
/* v401: sayfa kaydırılırken balon yazıların üstünü kapatmasın: ekran kenarına çekilir, kaydırma bitince 1,2 sn sonra geri gelir (yalnızca transform/opacity) */
{ let tk = 0, on = false; addEventListener("scroll", e => { if (e.target !== document || !pan.hidden || drag) return; if (!on) { on = true; root.classList.add("cytuck"); } clearTimeout(tk); tk = setTimeout(() => { on = false; root.classList.remove("cytuck"); }, 1200); }, { passive: true }); }
PA.cyraPlace = place;
fab.addEventListener("click", e => { if (Date.now() - dragged < 600) { e.preventDefault(); return; } open(pan.hidden); }); /* klavye (Enter/Boşluk) */
root.querySelector(".cyin").addEventListener("submit", e => { e.preventDefault(); const q = inp.value.trim(); if (!q) return; PA.cyra?.k?.prime?.(q); inp.value = ""; add("u", q); const from = st.msgs.length, t0 = Date.now();
  /* v367: yanıt 300 ms içinde gelmezse hemen "bakıyorum…" göster (bekleme hissi olmasın); ilk gerçek mesajda kendiliğinden kalkar */
  const ph = setTimeout(() => { if (st.msgs.length === from) { st.msgs.push({ r: "a", h: `<span class="sub">bakıyorum…</span>`, ph: 1 }); draw(); } }, 300);
  Promise.resolve(answer(q)).finally(() => { clearTimeout(ph); const i = st.msgs.findIndex(m => m.ph); if (i >= 0) { st.msgs.splice(i, 1); draw(); } PA.cyra?.k?.after?.(from, t0); }); });
root.addEventListener("click", e => {
  const c = e.target.closest("[data-cy]"); if (c) { const k = c.dataset.cy; if (k === "close") open(false); else if (k === "cl") setCl(!st.cl); else if (k === "set") { if (matchMedia("(max-width:760px)").matches) open(false); goTab("ayar", "#cyraSet"); const d = $("#cyraSet"); if (d) d.open = true; } else if (k === "clear") { if (st.msgs.length && confirm("Cyra ile konuşma temizlensin mi?")) { st.msgs = []; save(); draw(); drawSet(); } } return; }
  const q = e.target.closest("[data-cyq]"); if (q) { const t = q.textContent.replace(/^[^\p{L}\p{N}]+/u, ""); PA.cyra?.k?.prime?.(t); add("u", t); const from = st.msgs.length, t0 = Date.now(); Promise.resolve(answer(q.dataset.cyq, true)).finally(() => PA.cyra?.k?.after?.(from, t0)); return; }
  const g = e.target.closest("[data-cygo]"); if (g) { goTab(g.dataset.cygo); return; }
  const a = e.target.closest("[data-cya]"); if (a) { const [k, v] = a.dataset.cya.split(/:(.*)/s);
    if (k === "go") goTab(v); else if (k === "asset") PA.openAsset?.({ k: "crypto", s: v, hl: v }); else if (k === "search") PA.openSearch?.(v); else ACTS[k]?.(v, a); }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !pan.hidden && root.contains(document.activeElement)) { open(false); return; }
  if (e.key === "?" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) { e.preventDefault(); open(pan.hidden); }
});
window.addEventListener("hashchange", () => { if (!pan.hidden) drawChips(); });
const stEl = root.querySelector(".cyst"); let stTxt = "";
setInterval(() => { if (pan.hidden || document.hidden) return; const l = st.msgs[st.msgs.length - 1];
  const t = PA.cyraSpeaking?.() ? "konuşuyor…" : PA.cyra?.k?.listening?.() ? "seni dinliyor…" : (l && l.r === "a" && /^<span class="sub">[^<]*…<\/span>$/.test(l.h || "")) ? "düşünüyor…" : st.cl ? "Claude modu açık" : (PA.claudeReady?.() ? "çevrimiçi · Claude bağlı" : "çevrimiçi") + (PA.cyraMoodTxt ? " · " + PA.cyraMoodTxt() : "");
  if (t !== stTxt) { stTxt = t; stEl.textContent = t; stEl.classList.toggle("cybz", /…$/.test(t)); } }, 500);
applyHide(); drawSet(); root.querySelector(".cyclb")?.classList.toggle("on", !!st.cl); if (st.open && !st.hide) open(true);
/* sıcakkanlı hitap: çoğunlukla adıyla, ara sıra "canım", "sevgili X", "dostum"; aynı hitap art arda gelmez; "bana canım deme" → yalnızca ad (st.warm=false) */
let lastHit = "";
PA.cyraHitap = (e = x => x) => { const n = st.name ? e(st.name) : "";
  if (st.warm === false) return n ? ", " + n : "";
  const opt = n ? [n, n, n, "sevgili " + n, "canım", "canım " + n, "dostum", n + " " + "canım"] : ["", "", "canım", "dostum", ""];
  let h = opt[Math.floor(Math.random() * opt.length)]; if (h && h === lastHit) h = n; lastHit = h; return h ? ", " + h : ""; };
PA.cyra = { open: () => open(true), ask: q => { open(true); add("u", q); answer(q); },
  k: { popPh, clOff, clFail, st, save, add, answer, bubble, hello, av: () => AV, open, root, pan, inp, TABS, cur, STORY, ageY, look, act, norm, draw, drawSet, drawChips, goTab, tabOk, tabName, price, isOpen: () => !pan.hidden, HOOKS, ACTS, EXTRA, OPENF, claudeOr, findTab, coinOf, memAnswer, LAST: null } };
})();
