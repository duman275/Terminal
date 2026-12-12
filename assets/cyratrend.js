/* Cyra · anlatı ve trend radarı (v376, yalnızca sahibin cihazında; PA.cyraTrend). Kripto, ABD hisseleri, BIST, emtia ve makro.
   Veri: data/trend.json (scripts/deep_trend.py, saatlik): haber başlıkları + X paylaşım metinlerinden tema başına bahis sayısı, ısınma (mom =
   son 24 sa ÷ önceki günlerin ortalaması), ton, 30 günlük seri. Tarayıcı vekil varlıkların fiyatına bakar (Hyperliquid ana + trade.xyz,
   BIST İş Yatırım) → evre: erken (konuşuluyor, fiyat henüz tepki vermedi) / ivmede (konuşma + fiyat birlikte) / kalabalık (çok yükseldi) /
   soğuyor. Etki zincirleri (IMP): "petrol yükselirse kime yarar" gibi sorulara sabit bilgi + canlı sürücü fiyatı + şu an ısınan temalar.
   Öngörüler kesin değildir, yatırım tavsiyesi değildir. Emir vermez. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const esc = PA.esc, st = K.st;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : "";
const D = { d: null, at: 0, px: {}, c7: {} };
const MK = { kripto: "Kripto", abd: "ABD hisseleri", bist: "BIST", emtia: "Emtia", makro: "Makro", jeopolitik: "Jeopolitik", siyaset: "Siyaset", ekonomi: "Ekonomi", teknoloji: "Teknoloji, AI, kuantum, gizlilik" };
async function load() { if (D.d && Date.now() - D.at < 10 * 6e4) return D.d;
  try { const r = await fetch("data/trend.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-cache" }); if (r.ok) { D.d = await r.json(); D.at = Date.now(); } } catch { } return D.d; }
const pct = (v, d = 1) => v == null || !isFinite(v) ? "—" : (v >= 0 ? "+" : "−") + "%" + PA.num(Math.abs(v), d);
/* ---- vekil varlık fiyatı: 24 sa + 7 g ---- */
async function ctx(dex) { try { return await PA.hlCtx(dex, 60e3); } catch { return null; } }
async function c7of(coin) { const c = D.c7[coin]; if (c && Date.now() - c.at < 30 * 6e4) return c.v;
  let v = null; try { const r = await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin, interval: "1d", startTime: Date.now() - 9 * 864e5, endTime: Date.now() } }) });
    const a = r.ok ? await r.json() : []; if (a.length >= 7) v = (+a[a.length - 1].c / +a[a.length - 8 < 0 ? 0 : a.length - 8].c - 1) * 100; } catch { }
  D.c7[coin] = { at: Date.now(), v }; return v; }
async function quote(p) { const k = D.px[p]; if (k && Date.now() - k.at < 5 * 6e4) return k.v; let v = null;
  try { if (p.startsWith("bist:")) { const q = await PA.bist?.quote?.(p.slice(5)); if (q?.last && q.prev) v = { lab: p.slice(5), px: q.last, c24: (q.last / q.prev - 1) * 100, c7: null }; }
    else { const dex = p.startsWith("xyz:") ? "xyz" : "", [meta, cx] = (await ctx(dex)) || []; const u = meta?.universe || []; let i = u.findIndex(x => x.name === p); if (i < 0) i = u.findIndex(x => x.name === "k" + p);
      if (i >= 0) { const c = cx[i], px = +(c.midPx || c.markPx), pv = +c.prevDayPx; v = { lab: p.replace(/^xyz:/, ""), px, c24: pv ? (px / pv - 1) * 100 : null, c7: await c7of(u[i].name) }; } } } catch { }
  D.px[p] = { at: Date.now(), v }; return v; }
async function proxies(t, n = 3) { const out = []; for (const p of (t.px || []).slice(0, n)) { const q = await quote(p); if (q) out.push(q); } return out; }
/* ---- evre ---- */
function stage(t, qs) { const mv = qs.map(q => q.c7 ?? q.c24).filter(v => v != null), m = mv.length ? mv[0] : null; /* ana vekil (ilk) */
  const dir = t.tone >= 0 ? 1 : -1, hot = t.mom >= 2 && t.c24 >= 3;
  if (t.c7 < 3) return { k: "sessiz", lab: "sessiz", ic: "·", why: "son 7 günde çok az bahis" };
  if (hot && (m == null || Math.abs(m) < 4)) return { k: "erken", lab: "erken", ic: "🌱", why: `konuşma normalin ~${PA.num(t.mom, 1)} katı, fiyat${m == null ? " verisi yok" : ` henüz az oynadı (${pct(m)})`}`, m };
  if (hot && m != null && m * dir >= 4 && Math.abs(m) < 20) return m > 0 ? { k: "ivme", lab: "ivmede", ic: "🚀", why: `konuşma ve fiyat birlikte yükseliyor (${pct(m)} / 7 g)`, m } : { k: "baski", lab: "baskı altında", ic: "📉", why: `olumsuz haberlerle fiyat düşüyor (${pct(m)} / 7 g)`, m };
  if (m != null && Math.abs(m) >= 20) return { k: "kalabalık", lab: "kalabalık", ic: "⚠️", why: `fiyat 7 günde ${pct(m)}: geç kalınmış olabilir`, m };
  if (t.mom < 0.7 && t.c30 >= 10) return { k: "soguyor", lab: "soğuyor", ic: "🧊", why: "bahisler önceki günlere göre azaldı", m };
  if (hot) return { k: "sicak", lab: "ısınıyor", ic: "🔥", why: `konuşma normalin ~${PA.num(t.mom, 1)} katı`, m };
  return { k: "normal", lab: "normal", ic: "•", why: `günde ~${PA.num(t.c7 / 7, 1)} bahis`, m }; }
const toneTxt = v => v > 0.25 ? "olumlu" : v < -0.25 ? "olumsuz" : "karışık";
function spark(s) { const a = (s || []).slice(-14), mx = Math.max(1, ...a); return `<span class="mono" style="letter-spacing:-1px;color:var(--acc)">${a.map(v => "▁▂▃▄▅▆▇█"[Math.min(7, Math.round(v / mx * 7))]).join("")}</span>`; }
function score(t) { return t.c24 * 0.5 + Math.min(6, t.mom) * 2 + t.c7 * 0.05; }
/* ---- etki zincirleri ---- */
const IMP = [
  { id: "savas", re: /(?<!ticaret )savas|catisma|jeopoliti|gerilim|saldiri|isgal|\bwar\b|fuze/, drv: "xyz:GOLD", lab: "Savaş / jeopolitik gerilim", upTxt: "tırmanırsa", downTxt: "yatışırsa (ateşkes, barış)",
    up: { win: ["Altın, dolar, İsviçre frangı, ABD tahvilleri (güvenli liman)", "Savunma şirketleri (LMT, RTX, NOC; BIST: ASELS, SDTTR, OTKAR)", "Petrol ve doğalgaz üreticileri (arz endişesi bölge petrolüyse)", "Siber güvenlik şirketleri"], lose: ["Hisse senetleri genel (risk iştahı düşer), özellikle havayolu ve turizm (THYAO, PGSUS)", "Gelişen piyasalar ve paraları (TL dahil)", "Kripto: ilk tepki genelde satış (risk varlığı gibi davranır), sonra BTC toparlanabilir", "Enerji ithalatçıları (Türkiye)"],
      crypto: "İlk şokta BTC ve altcoinler düşer, kaldıraçlı pozisyonlar tasfiye olur; gerilim uzarsa ve dolar zayıflarsa BTC 'dijital altın' anlatısıyla toparlanabilir.", tr: "Türkiye bölgeye yakın: CDS ve dolar/TL yükselir, BIST'te bankalar ve turizm baskı görür, savunma hisseleri ayrışır." },
    down: { win: ["Hisseler ve risk varlıkları (rahatlama rallisi)", "Havayolu, turizm, gelişen piyasalar", "Kripto (risk iştahı geri gelir)", "Enerji ithalatçısı ülkeler"], lose: ["Altın ve savunma hisseleri (risk primi çıkar)", "Petrol (arz endişesi azalırsa)"], crypto: "Rahatlama genelde kripto için olumlu.", tr: "Risk primi düşer: TL, BIST bankaları ve turizm hisseleri için olumlu." } },
  { id: "enflasyon", re: /enflasyon|tufe|\bcpi\b|\bpce\b|inflation|fiyat artis/, drv: "BTC", lab: "Enflasyon", upTxt: "beklenenden yüksek gelirse", downTxt: "beklenenden düşük gelirse",
    up: { win: ["Dolar ve kısa vadeli faizler (faiz indirimi ertelenir)", "Emtialar ve fiyatlama gücü yüksek şirketler (enerji, temel tüketim)", "Enflasyona endeksli tahviller"], lose: ["Tahviller (faizler yükselir)", "Büyüme/teknoloji hisseleri", "Kripto (Fed daha uzun süre sıkı kalır)", "Tüketici ve perakende (alım gücü düşer)"],
      crypto: "Beklenenden yüksek enflasyon verisi genelde açıklama anında BTC'de sert düşüş yaratır (faiz indirimi beklentisi azalır).", tr: "Türkiye'de yüksek enflasyon TCMB'yi sıkı tutar: faiz yüksek kalır, bankalar ve tüketiciye dayalı şirketler zorlanır, enflasyona karşı koruma talebi (altın, döviz, hisse) artar." },
    down: { win: ["Tahviller, büyüme hisseleri", "Kripto (faiz indirimi umudu)", "Gayrimenkul, inşaat"], lose: ["Dolar", "Enflasyon koruması olarak tutulan emtialar"], crypto: "Düşük enflasyon verisi genelde kripto için olumlu.", tr: "Dezenflasyon TCMB'ye faiz indirimi alanı açar: BIST bankaları ve faize duyarlı sektörler öne çıkar." } },
  { id: "tarife", re: /gumruk|tarife|tariff|ticaret savas|ithalat vergisi/, drv: "xyz:SP500", lab: "Gümrük tarifeleri", upTxt: "artarsa", downTxt: "kaldırılırsa / anlaşma olursa",
    up: { win: ["Yerli üreticiler (korumacılıktan yararlanan)", "Dolar (kısa vadede)", "Tarife dışı ülkelerdeki ikame üreticiler (Türkiye bazı sektörlerde: tekstil, beyaz eşya)"], lose: ["İthal girdiye bağlı şirketler (perakende, otomotiv, elektronik: AAPL, TSLA)", "İhracatçı ülkeler (Çin, Meksika, AB)", "Küresel büyüme ve risk iştahı", "Kripto (risk varlığı)"], crypto: "Tarife şokları kriptoda ani satış ve likidasyon dalgası yaratır (Nisan 2025 örneği).", tr: "Türkiye'ye etkisi karışık: ABD'ye ihracat yapanlar zarar görebilir, Çin'e karşı tarifelerde ikame fırsatı doğabilir." },
    down: { win: ["Küresel ticaret, ihracatçılar", "Hisseler ve kripto (rahatlama)"], lose: ["Korunan yerli üreticiler"], crypto: "Ticaret anlaşmaları risk iştahını ve kriptoyu destekler.", tr: "İhracatçı sanayi için olumlu." } },
  { id: "resesyon", re: /resesyon|recession|durgunluk|isizlik|issizlik|istihdam|unemployment|buyume yavas/, drv: "xyz:SP500", lab: "Resesyon / işsizlik", upTxt: "artarsa (ekonomi yavaşlarsa)", downTxt: "azalırsa (ekonomi güçlenirse)",
    up: { win: ["Tahviller ve altın", "Savunmacı hisseler (sağlık, temel tüketim, kamu hizmetleri)", "Faiz indirimi beklentisi (orta vadede kripto için destek)"], lose: ["Döngüsel hisseler (sanayi, otomotiv, lüks, bankalar)", "Petrol ve bakır (talep düşer)", "Kripto kısa vadede (risk varlığı)"], crypto: "Önce risk satışı, sonra Fed gevşemesiyle likidite artarsa kripto toparlanır.", tr: "Küresel yavaşlama Türkiye ihracatını vurur; ama emtia fiyatları düşerse cari açık ve enflasyon rahatlar." },
    down: { win: ["Döngüsel hisseler, bankalar, emtialar"], lose: ["Tahviller (faiz indirimi beklentisi azalır)"], crypto: "Güçlü ekonomi verisi faiz indirimini erteleyebilir: kripto için karışık.", tr: "İhracat talebi güçlenir." } },
  { id: "kuantum", re: /kuantum|quantum/, drv: "xyz:IONQ", lab: "Kuantum bilişim gelişmesi", upTxt: "hızlanırsa (büyük atılım)", downTxt: "yavaşlarsa",
    up: { win: ["Kuantum şirketleri (IONQ, RGTI, QBTS, Quantinuum; büyük teknoloji: GOOGL, IBM)", "Kuantum sonrası (post-quantum) şifreleme ve siber güvenlik şirketleri", "Kuantuma dayanıklı imzaya geçiş planı olan blokzincirler"], lose: ["Eski tip imza kullanan kripto varlıklar (risk algısı): özellikle açık anahtarı görünür eski BTC adresleri (Satoshi coinleri dahil)", "Şifrelemeye dayanan sistemler (bankalar, devletler) yükseltme maliyeti öder"],
      crypto: "Gerçek bir 'Q-Day' yakın değil ama her atılım haberi BTC'de kuantum riski tartışmasını ısıtır; BIP-360 gibi geçiş önerileri öne çıkar.", tr: "Doğrudan BIST etkisi sınırlı; siber güvenlik ve savunma elektroniği dolaylı." },
    down: { win: ["Kripto (risk anlatısı söner)"], lose: ["Kuantum hisseleri (spekülatif primleri yüksek)"], crypto: "Hafif olumlu.", tr: "Sınırlı." } },
  { id: "gizlilik", re: /gizlilik|privacy|gozetim|surveillance|kisisel veri|sifreleme/, drv: "ZEC", lab: "Gizlilik ve gözetim düzenlemeleri", upTxt: "sıkılaşırsa (gözetim artarsa)", downTxt: "gevşerse",
    up: { win: ["Gizlilik coinleri anlatısı (ZEC, XMR) — talep artar ama delist riski de artar", "Şifreleme, VPN ve siber güvenlik şirketleri", "Merkeziyetsiz/kendi saklamalı çözümler"], lose: ["Reklam ve veriye dayalı iş modelleri (META, GOOGL'a uyum maliyeti)", "Merkezi borsalar (KYC ve raporlama yükü)"], crypto: "Gözetim baskısı gizlilik coinlerinde ilgiyi artırır; aynı anda borsalardan çıkarılma riski taşır.", tr: "KVKK sıkılaşması uyum maliyeti getirir; doğrudan piyasa etkisi sınırlı." },
    down: { win: ["Veri odaklı teknoloji şirketleri"], lose: ["Gizlilik anlatısı zayıflar"], crypto: "Gizlilik coinlerine etkisi karışık.", tr: "Sınırlı." } },
  { id: "kriptoreg", re: /kripto (duzenleme|yasa)|sec\b|crypto bill|mica|stablecoin yasa|duzenleme|regulasyon|etf onay|etf/, drv: "BTC", lab: "Kripto düzenlemesi / ETF", upTxt: "olumlu gelirse (yasa, onay)", downTxt: "sıkılaşırsa (yasak, dava)",
    up: { win: ["BTC, ETH ve ETF'i onaylanan altcoinler", "Borsa ve aracı kurumlar (COIN, HOOD)", "Stablecoin ihraççıları ve RWA projeleri (ONDO, LINK)", "Kurumsal giriş (yeni sermaye)"], lose: ["Düzenlemeye uymayan projeler, gizlilik coinleri (bazı bölgelerde delist riski)"], crypto: "Açık kurallar kurumsal parayı çeker: orta vadede en güçlü olumlu etkenlerden.", tr: "Türkiye'de SPK lisanslı kripto platformlarına güven ve hacim artar." },
    down: { win: ["Merkeziyetsiz alternatifler (DEX'ler, kendi cüzdanı)", "Düzenlemesi daha rahat bölgeler"], lose: ["Merkezi borsalar, ilgili tokenlar", "Stablecoin ve DeFi projeleri"], crypto: "Yasak/dava haberleri ani satış yaratır; çoğu zaman etkisi zamanla azalır.", tr: "Yerli platformlarda hacim düşebilir." } },
  { id: "secim", re: /secim|election|hukumet kapan|shutdown|butce/, drv: "xyz:SP500", lab: "Seçim / hükümet krizi", upTxt: "belirsizlik artarsa", downTxt: "belirsizlik kalkarsa",
    up: { win: ["Altın, dolar, oynaklık (VIX)", "Opsiyon satıcıları değil, alıcıları"], lose: ["Hisseler ve kripto (belirsizlik primi)", "Yerel para (Türkiye seçimlerinde TL, CDS)"], crypto: "Kısa süreli oynaklık; ABD'de kriptoya olumlu aday/yasa beklentisi varsa sonuç yönü belirler.", tr: "Türkiye'de seçim ve siyasi belirsizlik dönemlerinde TL ve BIST bankaları en hassas kalemler." },
    down: { win: ["Hisseler ve kripto (rahatlama)", "Yerel para"], lose: ["Altın, oynaklık"], crypto: "Belirsizliğin kalkması genelde olumlu.", tr: "BIST'te yabancı girişi ve bankalar öne çıkabilir." } },
  { id: "petrol", re: /petrol|brent|wti|ham petrol|\boil\b|opec/, drv: "xyz:BRENTOIL", lab: "Petrol",
    up: { win: ["Petrol üreticileri ve servis şirketleri (ABD: XOM, CVX; XLE enerji fonu)", "Petrol ihracatçısı ülkeler ve paraları (Suudi Arabistan, Norveç kronu, Kanada doları)", "Tanker ve deniz taşımacılığı (navlun artar)", "Rafineriler: marja bağlı (TÜPRAŞ ürün fiyatına yansıtabildiği ölçüde kazanır)", "Alternatif enerji ve elektrikli araç anlatısı (pahalı petrol ilgiyi artırır)"],
      lose: ["Havayolları (yakıt giderin ~%30'u: THYAO, PGSUS, ABD havayolları)", "Kimya/plastik (Petkim gibi ham madde maliyeti)", "Lojistik, kargo, otomotiv talebi", "Petrol ithalatçısı ülkeler: Türkiye'de cari açık büyür, TL baskılanır, enflasyon ve faiz beklentisi yükselir", "Tüketici harcaması (akaryakıt fiyatı)"],
      crypto: "Enflasyon ve faiz beklentisini yukarı iterse risk iştahını azaltır: kripto ve büyüme hisseleri için genelde olumsuz; ani arz şoku altını destekler.",
      tr: "Türkiye net enerji ithalatçısı: petroldeki her 10 $'lık artış yıllık cari açığı kabaca 4–5 Mr $ büyütür, enflasyona da ekler." },
    down: { win: ["Havayolları (THYAO, PGSUS)", "Kimya ve plastik üreticileri", "Türkiye ekonomisi: cari açık daralır, enflasyon ve TL üzerindeki baskı azalır", "Tüketici ve perakende, kargo/lojistik"],
      lose: ["Petrol üreticileri (XOM, CVX), sondaj/servis", "Petrol ihracatçısı ülke paraları ve tahvilleri", "Rafineriler stok zararı yazabilir (TÜPRAŞ)"],
      crypto: "Enflasyon beklentisini düşürür, faiz indirimi umudunu artırır: risk varlıkları için genelde olumlu (talep çöküşünden kaynaklanıyorsa değil).",
      tr: "Ucuz petrol Türkiye için en olumlu dış etkenlerden biri: cari açık ve enflasyon iner, TCMB'nin faiz indirimine alan açılır." } },
  { id: "altin", re: /alt[iı]n|\bgold\b|ons/, drv: "xyz:GOLD", lab: "Altın",
    up: { win: ["Altın madencileri (kaldıraçlı etki)", "Merkez bankası rezervleri", "Türkiye'de altın tutan haneler (servet etkisi), kuyumcular", "Gümüş genelde altını izler"], lose: ["Güçlü dolar ve reel faiz anlatısı", "Takı talebi (pahalı altın talebi düşürür)", "Türkiye'nin altın ithalatı cari açığı büyütür"],
      crypto: "Altın güvenli liman talebiyle yükseliyorsa BTC bazen gecikmeli izler ('dijital altın'); kriz kaynaklıysa önce risk varlıkları satılır.", tr: "Altın ithalatı cari açığın büyük kalemi; altın yükselişi tasarrufu dolardan altına kaydırır." },
    down: { win: ["Dolar ve reel faiz", "Takı talebi"], lose: ["Madenciler", "Altın fonları"], crypto: "Risk iştahı artıyorsa kripto için olumlu olabilir.", tr: "Altın ithalatı azalır, cari açığa olumlu." } },
  { id: "dolar", re: /dolar|\bdxy\b|kur\b|dolar endeks/, drv: "xyz:DXY", lab: "Dolar (DXY)",
    up: { win: ["ABD'ye ithalat yapan şirketler", "Dolar geliri olan ihracatçılar (Türkiye'de ihracatçı sanayi: FROTO, TOASO, ARCLK; turizm)", "Dolar mevduatı"], lose: ["Gelişen piyasalar ve paraları (TL dahil), dolar borçlu şirketler", "Emtialar (dolar cinsinden pahalılaşır)", "ABD çok uluslu şirketlerin yurt dışı kârı"],
      crypto: "Güçlü dolar küresel likiditeyi sıkılaştırır: BTC ve altcoinler için genelde olumsuz.", tr: "TL'de değer kaybı ithal girdili sektörlere ve enflasyona olumsuz; döviz geliri olan ihracatçılara olumlu." },
    down: { win: ["Gelişen piyasalar, emtialar, altın", "Kripto (likidite)", "Dolar borçlu şirketler"], lose: ["Dolar mevduatı tutanlar", "ABD'ye ihracat yapanlar"], crypto: "Zayıf dolar tarihsel olarak kripto için olumlu.", tr: "TL üzerindeki baskı azalır, yabancı girişi BIST'i destekleyebilir." } },
  { id: "faiz", re: /faiz|\bfed\b|tcmb|rate cut|rate hike/, drv: "xyz:TLT", lab: "Faiz", upTxt: "artarsa", downTxt: "inerse (indirim)",
    up: { win: ["Bankalar (net faiz marjı; ancak Türkiye'de mevduat maliyeti önce yükselir)", "Mevduat ve kısa vadeli tahvil sahipleri", "Sigorta şirketleri"], lose: ["Büyüme ve teknoloji hisseleri (gelecek kârın bugünkü değeri düşer)", "Gayrimenkul, GYO, inşaat", "Borçlu şirketler, holdingler", "Kripto ve spekülatif varlıklar"],
      crypto: "Sıkı para politikası kriptoya olumsuz.", tr: "TCMB faiz artırırsa TL desteklenir, BIST'te bankalar kısa vadede baskı görebilir, GYO/inşaat zayıflar." },
    down: { win: ["Büyüme/teknoloji hisseleri", "GYO, inşaat, otomotiv (kredili satış)", "Borçlu şirketler, holdingler", "Kripto, altın (reel faiz düşer)", "Türkiye'de bankalar: mevduat maliyeti düşer, tahvil değerlemesi artar"],
      lose: ["Mevduat getirisi", "Para birimi (TL indirimde zayıflayabilir)"], crypto: "Faiz indirimi döngüsü tarihsel olarak kripto için en güçlü olumlu etkenlerden.", tr: "TCMB indirimi BIST bankalarını ve faize duyarlı sektörleri öne çıkarır." } },
  { id: "bakir", re: /bak[iı]r|copper/, drv: "xyz:COPPER", lab: "Bakır",
    up: { win: ["Madenciler (FCX)", "Elektrifikasyon anlatısının teyidi (talep güçlü)", "Şili, Peru ekonomileri"], lose: ["Kablo, elektrik ekipmanı, inşaat maliyetleri", "Elektrikli araç üreticileri (maliyet)"], crypto: "Bakır küresel büyüme göstergesi: büyüme beklentisiyle yükseliyorsa risk iştahı için olumlu.", tr: "Kablo/metal işleyen BIST şirketlerinde maliyet artar; fiyat yansıtabilenler etkilenmez." },
    down: { win: ["Kablo ve ekipman üreticileri"], lose: ["Madenciler", "Büyüme beklentisi (resesyon sinyali olabilir)"], crypto: "Küresel yavaşlama sinyaliyse risk varlıklarına olumsuz.", tr: "Metal girdili sanayiye olumlu." } },
  { id: "dogalgaz", re: /do[gğ]al ?gaz|natural gas|\blng\b/, drv: "xyz:NATGAS", lab: "Doğalgaz",
    up: { win: ["LNG ihracatçıları, gaz üreticileri", "Kömür ve yenilenebilir enerji (alternatif)"], lose: ["Gübre, cam, seramik, çelik gibi enerji yoğun sanayi", "Elektrik üretim maliyeti", "Türkiye: enerji ithalat faturası ve BOTAŞ zararı büyür"], crypto: "Doğrudan etkisi az; enflasyonu artırırsa olumsuz.", tr: "Türkiye gazın neredeyse tamamını ithal ediyor: cari açık ve enflasyona olumsuz." },
    down: { win: ["Enerji yoğun sanayi (gübre, cam, çelik)", "Türkiye'nin enerji faturası"], lose: ["Gaz üreticileri"], crypto: "Enflasyon düşüşüne katkı: hafif olumlu.", tr: "Cari açığa olumlu." } },
  { id: "yz", re: /yapay zeka|\bai\b|veri merkez|nvidia|çip|chip/, drv: "xyz:NVDA", lab: "Yapay zekâ yatırımları",
    up: { win: ["Çip üreticileri (NVDA, AMD, TSM, Broadcom), bellek (MU, SK Hynix)", "Veri merkezi enerjisi: elektrik şirketleri, nükleer/uranyum, gaz türbinleri (GEV)", "Bakır ve soğutma ekipmanı", "Kripto: yapay zekâ coinleri (TAO, FET, RENDER) ve GPU kiralayan madenciler (IREN, WULF)"],
      lose: ["Yapay zekâdan zarar görecek yazılım/hizmet işleri", "Elektrik fiyatı yükselen tüketiciler"], crypto: "AI anlatısı kriptoda AI tokenlarına ve hesaplama kiralayan BTC madencilerine taşar.", tr: "BIST'te doğrudan karşılığı az; enerji (elektrik üreticileri) ve teknoloji hisseleri dolaylı etkilenir." },
    down: { win: ["Değer hisseleri, savunmacı sektörler"], lose: ["Çip ve veri merkezi hisseleri", "AI coinleri"], crypto: "AI tokenlarında sert düzeltme riski.", tr: "Sınırlı." } },
];
function impFind(n) { const dirDown = /(dus|ucuzl|gerile|azal|inerse|indirim|cut|drop|fall|yatis|ateskes|baris|kalkarsa|kaldirilirsa|gevser|anlasma|yavaslarsa|dusuk gel)/.test(n), dirUp = /(yuksel|artar|artis|artir|pahal|cikarsa|zam|hike|rise|tirman|siddetlen|sikilas|yuksek gel|hizlan|patlak)/.test(n);
  for (const I of IMP) if (I.re.test(n)) return { I, dir: dirDown && !dirUp ? "down" : "up" }; return null; }
async function impHtml(I, dir) { const s = I[dir], q = await quote(I.drv), d = await load();
  const rel = d?.themes?.filter(t => t.id === I.id || (I.id === "yz" && /ai_|enerji_ai/.test(t.id)) || (I.id === "faiz" && /fed|faiz_tr/.test(t.id)) || (I.id === "dolar" && t.id === "dolar")) || [];
  const word = dir === "up" ? (I.upTxt || "yükselirse") : (I.downTxt || "düşerse");
  return `🔗 <b>${esc(I.lab)} ${word}: kime yarar, kime zarar${nm()}?</b>
    ${q ? `<div class="sub">Şu an ${esc(q.lab)}: ${PA.num(q.px, q.px >= 100 ? 1 : 3)} · 24 sa ${pct(q.c24)}${q.c7 != null ? " · 7 g " + pct(q.c7) : ""}</div>` : ""}
    <div style="margin-top:4px"><b>✅ Yarar</b><ul style="margin:2px 0 4px;padding-left:18px">${s.win.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
    <b>⚠️ Zarar</b><ul style="margin:2px 0 4px;padding-left:18px">${s.lose.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
    <b>₿ Kripto</b>: ${esc(s.crypto)}<br><b>🇹🇷 Türkiye</b>: ${esc(s.tr)}</div>
    ${rel.length ? `<div class="sub" style="margin-top:4px">Haber akışında bu tema: ${rel.map(t => `${esc(t.name)} 24 sa ${t.c24} bahis (normalin ~${PA.num(t.mom, 1)} katı, ton ${toneTxt(t.tone)})`).join(" · ")}</div>` : ""}
    <div class="sub">Genel ilişkiler; şirket bazında etki hedge, borç ve fiyat geçirme gücüne göre değişir. Yatırım tavsiyesi değildir.</div>
    <div style="margin-top:6px">${K.act("✦ Claude ile güncel etki analizi (web)", "tdeep:" + I.lab + " " + word + " bugünkü piyasada kime yarar, kime zarar? Güncel fiyatı ve haberleri web'de ara; ABD hisseleri, BIST hisseleri, emtialar ve kripto için somut şirket/varlık örnekleriyle, kısa/orta vade etkisini ve Türkiye ekonomisine yansımasını anlat.")} ${K.act(dir === "up" ? "Düşerse?" : "Yükselirse?", "cq:" + I.lab.split(" ")[0].toLowerCase() + (dir === "up" ? " düşerse kime yarar" : " yükselirse kime yarar"))}</div>`; }
/* ---- trend görünümü ---- */
async function rows(list) { const out = []; for (const t of list) { const qs = await proxies(t, 2); out.push({ t, qs, sg: stage(t, qs) }); } return out; }
function rowHtml({ t, qs, sg }) { const a = t.top?.[0];
  return `<div style="padding:5px 0;border-bottom:1px dashed var(--line)"><div class="flex" style="gap:6px;justify-content:flex-start;flex-wrap:wrap"><b>${sg.ic} ${esc(t.name)}</b><span class="pill" style="font-size:11px">${esc(sg.lab)}</span><span class="sub">${esc(MK[t.m] || t.m)}</span></div>
    <div class="sub">24 sa ${t.c24} · 7 g ${t.c7} bahis${t.x7 ? ` (X: ${t.x7})` : ""} · ton ${toneTxt(t.tone)} · ${spark(t.series)} · ${esc(sg.why)}${qs.length ? " · " + qs.map(q => `${esc(q.lab)} ${pct(q.c7 ?? q.c24)}${q.c7 != null ? "/7g" : "/24sa"}`).join(", ") : ""}</div>
    ${a ? `<div class="sub" style="font-size:12px">“${esc(PA.trT ? PA.trT(a.title, 200) : a.title)}”${a.src ? " — " + esc(a.src) : ""}</div>` : ""}</div>`; }
async function overview(mk) { const d = await load(); if (!d?.themes?.length) return `Trend verisi henüz yok${nm()}. Sunucu saatte bir haber başlıklarını ve X paylaşımlarını tarıyor; ilk tarama bitince burada olur.`;
  let L = d.themes.filter(t => !mk || t.m === mk); L = L.filter(t => t.c7 >= 2).sort((a, b) => score(b) - score(a)).slice(0, mk ? 8 : 10);
  const R = await rows(L), early = R.filter(r => r.sg.k === "erken" || r.sg.k === "sicak"), cool = d.themes.filter(t => (!mk || t.m === mk) && t.mom < 0.7 && t.c30 >= 10).slice(0, 3);
  return `🔥 <b>${mk ? esc(MK[mk]) + " trendleri" : "Yükselen anlatılar · tüm piyasalar"}${nm()}</b><div class="sub">Haber başlıkları ve X paylaşımlarından, ${d.src?.n || "?"} başlık · ${d.asOf ? "güncelleme " + window.trIso(d.asOf).slice(11, 16) + " UTC+3" : ""}</div>
    ${R.map(rowHtml).join("")}
    ${early.length ? `<div style="margin-top:6px">🔮 <b>Öngörüm:</b> ${(() => { const e = early.filter(r => r.sg.k === "erken").map(r => "<b>" + esc(r.t.name) + "</b>"), h = early.filter(r => r.sg.k !== "erken").map(r => "<b>" + esc(r.t.name) + "</b>"); return (e.length ? `${e.slice(0, 3).join(", ")} konuşulmaya başladı ama fiyat henüz tepki vermedi; anlatı sürerse ilgili varlıklar izlenmeli.` : "") + (h.length ? ` ${h.slice(0, 3).join(", ")} ısınıyor.` : ""); })()} Bir anlatının gerçek olduğunu, bahis sayısının birkaç gün artmayı sürdürmesi ve ilgili varlıkların fiyatla teyit etmesi gösterir.</div>` : ""}
    ${cool.length ? `<div class="sub">Soğuyanlar: ${cool.map(t => esc(t.name)).join(", ")}.</div>` : ""}
    <div class="sub">Evreler: 🌱 erken (konuşma arttı, fiyat az oynadı) · 🚀 ivmede · 📉 baskı altında · ⚠️ kalabalık (fiyat çok oynadı) · 🧊 soğuyor. Kesin değildir; yatırım tavsiyesi değildir.</div>
    <div style="margin-top:6px">${Object.entries(MK).filter(([k]) => k !== mk).map(([k, l]) => K.act(l, "cq:" + l.toLowerCase() + " trendleri")).join(" ")} ${K.act("✦ Claude ile trend öngörüsü (web+X)", "tdeep:" + (mk ? MK[mk] + " için" : "Kripto, ABD hisseleri, BIST ve emtialarda") + " şu an yükselen anlatıları (narrative) web ve X'te araştır. Her biri için: neden yükseliyor, hangi varlıklar/hisseler kazanır, erken mi geç mi (fiyat teyidi), olası katalizörler, riskler. Ardından önümüzdeki 1-3 ayda güçlenebilecek 3 yeni anlatı tahmin et (2025'te gizlilik anlatısıyla Zcash'in yükselişi gibi) ve gerekçesini yaz. Uygulamadaki trend verisi: " + JSON.stringify((d.themes || []).filter(t => !mk || t.m === mk).sort((a, b) => score(b) - score(a)).slice(0, 12).map(t => ({ tema: t.name, piyasa: t.m, bahis24: t.c24, bahis7: t.c7, isinma: t.mom, ton: t.tone }))))}</div>`; }
async function themeHtml(t) { const qs = await proxies(t, 4), sg = stage(t, qs);
  return `${sg.ic} <b>${esc(t.name)} anlatısı${nm()}</b> <span class="pill">${esc(sg.lab)}</span>
    <div class="sub">${esc(MK[t.m] || t.m)} · 24 sa ${t.c24}, 7 g ${t.c7}, 30 g ${t.c30} bahis · ısınma ~${PA.num(t.mom, 1)}× · ton ${toneTxt(t.tone)} · son 14 gün ${spark(t.series)}</div>
    <div>${esc(sg.why)}.</div>
    ${qs.length ? `<div style="margin-top:4px"><b>Fiyat teyidi</b>: ${qs.map(q => `${esc(q.lab)} ${PA.num(q.px, q.px >= 100 ? 1 : 3)} (24 sa ${pct(q.c24)}${q.c7 != null ? ", 7 g " + pct(q.c7) : ""})`).join(" · ")}</div>` : ""}
    ${(t.top || []).length ? `<div style="margin-top:4px"><b>Son başlıklar</b>${t.top.map(a => `<div class="sub">• ${a.url && /^https?:\/\//.test(a.url) ? `<a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(PA.trT ? PA.trT(a.title, 200) : a.title)}</a>` : esc(PA.trT ? PA.trT(a.title, 200) : a.title)}${a.src ? " — " + esc(a.src) : ""}</div>`).join("")}</div>` : ""}
    <div style="margin-top:6px">${(t.px || []).filter(p => !p.startsWith("bist:")).slice(0, 2).map(p => K.act("Grafik " + p.replace(/^xyz:/, ""), "cq:" + p.replace(/^xyz:/, "").toLowerCase() + " grafiğini aç")).join(" ")} ${K.act("✦ Claude ile derinleştir (web+X)", "tdeep:" + t.name + " anlatısını web ve X'te araştır: neden konuşuluyor, kim kazanır (somut varlık/hisse), fiyat bunu yansıttı mı, katalizörler, riskler, 1-3 ay öngörü. Uygulama verisi: 24 sa " + t.c24 + " bahis, ısınma " + t.mom + "x, ton " + t.tone + ".")}</div>`; }
/* ---- komutlar ---- */
const MKW = [["kripto", /kripto|crypto|coin/], ["bist", /bist|borsa istanbul|turk hisse|turkiye hisse/], ["abd", /abd|amerika|nasdaq|\bus\b|wall street|abd hisse/], ["emtia", /emtia|commodit/], ["makro", /makro|macro/], ["jeopolitik", /jeopoliti|savas|catisma|orta dogu|ukrayna|tayvan/], ["siyaset", /siyase|siyasi|politi|secim/], ["ekonomi", /ekonomi|enflasyon|istihdam|bilanco/], ["teknoloji", /teknoloji|yapay zek|\bai\b|kuantum|quantum|gizlilik|privacy/]];
const TRW = /(trend|anlati|narrative|narativ|anlatisi|yukselen tema|hangi tema|ne konusuluyor|gundem ne|ne populer|hype ne|isinan)/;
async function hook(q, n) {
  const im = /(kime|neye|kimlere|kim) (yarar|kazanir|zarar)|etkisi ne|etkiler|ne olur|neyi etkiler|neye yol acar|neye fayda|neye neden olur|nasil etkiler|ne anlama gelir|kazananlar|kaybedenler/.test(n) ? impFind(n) : null;
  if (im) { K.add("a", await impHtml(im.I, im.dir)); return true; }
  if (!TRW.test(n)) return false;
  const d = await load(); if (d?.themes) { for (const t of d.themes) { const tn = K.norm(t.name).replace(/[()]/g, ""), w = tn.split(" ").filter(x => x.length >= 4);
      if ((n.includes(tn) || w.some(x => n.includes(x.slice(0, 6)))) && /anlati|trend|narrative/.test(n) && !/trendler|anlatilar/.test(n)) { K.add("a", await themeHtml(t)); return true; } } }
  const mk = (MKW.find(([, r]) => r.test(n)) || [])[0]; K.add("a", `<span class="sub">Anlatıları tarıyorum…</span>`); const h = await overview(mk);
  const L = st.msgs; if (L.length && /Anlatıları tarıyorum…/.test(L[L.length - 1].h || "")) L.pop(); K.add("a", h); return true; }
K.HOOKS.unshift(async (q, n) => { try { return await hook(q, n); } catch { return false; } });
K.ACTS.tdeep = v => { K.add("u", v.length > 160 ? v.slice(0, 160) + "…" : v); Promise.resolve(K.answer("claude " + v)); };
if (!K.ACTS.cq) K.ACTS.cq = v => { K.add("u", v); Promise.resolve(K.answer(v)); };
/* Claude araçları */
if (K.XT) { K.XT.tools.push({ name: "narratives", description: "Haber başlıkları ve X paylaşımlarından ölçülen yükselen anlatılar/temalar (kripto, ABD hisseleri, BIST, emtia, makro): bahis sayısı, ısınma, ton, vekil varlık fiyat teyidi ve evre (erken/ivmede/kalabalık/soğuyor).", input_schema: { type: "object", properties: { market: { type: "string", enum: ["kripto", "abd", "bist", "emtia", "makro", "hepsi"] } } } },
    { name: "impact_chain", description: "Bir gelişmenin (petrol, altın, dolar, faiz artırımı/indirimi, enflasyon, savaş/jeopolitik gerilim, gümrük tarifesi, resesyon/işsizlik, kuantum, kripto düzenlemesi/ETF, gizlilik düzenlemesi, seçim/hükümet krizi, bakır, doğalgaz, yapay zekâ) yükselmesi/düşmesi kime yarar, kime zarar: sektörler, hisseler, kripto, Türkiye. Listede olmayan konularda kendi bilginle aynı çerçeveyi kur (birinci ve ikinci derece etkiler, kazananlar/kaybedenler, kripto, Türkiye, geçmiş örnek).", input_schema: { type: "object", properties: { driver: { type: "string" }, dir: { type: "string", enum: ["up", "down"] } }, required: ["driver"] } });
  K.XT.run.narratives = async a => { const d = await load(); if (!d?.themes) return { hata: "veri yok" }; const L = d.themes.filter(t => !a.market || a.market === "hepsi" || t.m === a.market).sort((x, y) => score(y) - score(x)).slice(0, 12);
    const R = await rows(L.slice(0, 8)); return { guncelleme: d.asOf, temalar: L.map(t => { const r = R.find(x => x.t === t); return { tema: t.name, piyasa: t.m, bahis24: t.c24, bahis7: t.c7, isinma: t.mom, ton: t.tone, evre: r?.sg.lab, fiyat: r?.qs.map(q => ({ varlik: q.lab, d24: q.c24, d7: q.c7 })), baslik: t.top?.[0]?.title }; }) }; };
  K.XT.run.impact_chain = async a => { const f = impFind(K.norm(String(a.driver || ""))); if (!f) return { hata: "bilinmeyen sürücü" }; const I = f.I, s = I[a.dir === "down" ? "down" : "up"]; return { surucu: I.lab, yon: a.dir || "up", yarar: s.win, zarar: s.lose, kripto: s.crypto, turkiye: s.tr, fiyat: await quote(I.drv) }; };
  K.XT.stat.narratives = "anlatıları tarıyorum"; K.XT.stat.impact_chain = "etki zincirine bakıyorum"; }
/* Cyra sekmesi bölmesi */
async function paneHtml(mk) { const d = await load(); const bar = `<div class="cytcoins">${[["", "Hepsi"], ...Object.entries(MK)].map(([k, l]) => `<button class="btn sm${(mk || "") === k ? " pri" : ""}" data-cyttm="${k}">${esc(l)}</button>`).join("")}</div>`;
  const wh = PA.cyraWhisper?.miniHtml ? await PA.cyraWhisper.miniHtml().catch(() => "") : ""; /* v420: fısıltılar en üstte */
  if (!d?.themes?.length) return bar + wh + `<p class="sub">Trend verisi henüz yok; sunucu saatte bir tarıyor.</p>`;
  const L = d.themes.filter(t => (!mk || t.m === mk) && t.c7 >= 2).sort((a, b) => score(b) - score(a)).slice(0, 12), R = await rows(L);
  return bar + wh + `<div class="sub">${d.src?.n || "?"} başlık (haber + X) · ${d.asOf ? (t => t.slice(8, 10) + "." + t.slice(5, 7) + " " + t.slice(11, 16))(window.trIso(d.asOf)) + " UTC+3" : ""}</div>${R.map(rowHtml).join("")}
    <div style="margin-top:8px"><b>🔗 Etki zincirleri</b><div class="cytcoins">${IMP.map(I => `<button class="btn sm" data-cytq="${esc(I.lab.split(" ")[0].toLowerCase())} yükselirse kime yarar">${esc(I.lab)} ↑</button>`).join("")}</div></div>
    <div class="sub" style="margin-top:6px">Evreler: 🌱 erken · 🔥 ısınıyor · 🚀 ivmede · 📉 baskı altında · ⚠️ kalabalık · 🧊 soğuyor. Yatırım tavsiyesi değildir.</div>`; }
PA.cyraTrend = { load, overview, themeHtml, impHtml, impFind, paneHtml, stage, IMP };
})();
