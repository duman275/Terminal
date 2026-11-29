# Quantico: çalışma kuralları

## Gizlilik (her değişiklikte geçerli)

Depo herkese açıktır; GitHub Pages sitesi ve `data/` altındaki her dosya herkes tarafından okunabilir. Kopyalayan biri depo sahibinin kişisel bilgilerini almamalıdır.

- **Depoya açık metin olarak asla yazılmaz:** cüzdan adresleri, bakiye/pozisyon/işlem geçmişi, varlık ve portföy bilgileri, airdrop puanları, kullanıcı adları, e-posta, API anahtarları, özel analist adları ve kullanıcı adları, ntfy dışındaki kişisel tanımlayıcılar. Kod içindeki varsayılanlar (`assets/core.js` vb.) boş ya da genel kalır.
- **Kişisel veri nerede durur:**
  - Tarayıcıda: `localStorage` (`portfoy-asistani-v2`). Varlıklar, işlemler, cüzdanlar, airdrop puanları, analist işaretlemeleri burada kalır, depoya gitmez.
  - GitHub gizli ayarlarında: `COINALYZE_KEY`, `RISEX_WALLETS`, `OZEL_ANAHTAR`, `NTFY_TOPIC`.
  - Şifreli dosyalarda: `data/risex.json` → `walletsEnc` (her cüzdan kendi adresinden türetilen anahtarla), `data/ozel.json` (özel analistler; `OZEL_ANAHTAR` ile, `scripts/ozel.py`).
- **Sunucuda kişisel veri üreten yeni bir özellik** eklenirse çıktısı aynı yöntemle şifrelenir (AES-GCM; anahtar gizli ayardan ya da kullanıcının cihazındaki bilgiden), açık metin hiçbir dosyaya, commit mesajına, log çıktısına ya da bildirim başlığına yazılmaz.
- **Özel analist eklemek:** `OZEL_ANAHTAR=... python3 scripts/ozel.py ekle '<json>'`. `assets/core.js` içindeki `DEFAULT_ANALYSTS` yalnızca herkese açık analistleri içerir.
- **İşlem terminali (Hyperliquid):** ajan (işlem) anahtarı yalnızca tarayıcıda `localStorage["pa-hl-agent"]` içinde PIN ile şifreli durur; dışa aktarılan yedeğe, depoya, sunucuya, loglara asla girmez. İmzalar yalnızca `api.hyperliquid.xyz`'ye gönderilir. Ana cüzdan anahtarı uygulamaya hiç gelmez (MetaMask/Rabby imzalar). Test için kullanılan adres/anahtarlar depoya yazılmaz.
- **Commit öncesi kontrol:** `git diff --cached` içinde adres (`0x` + 40 hex), kullanıcı adı ya da özel isim olmadığını doğrula.

## Güvenlik (hack'e karşı)
- Sayfaya dış kaynaktan JavaScript yüklenmez: `index.html`'deki CSP `script-src 'self'`; satır içi `<script>` ve `onclick=` gibi satır içi olay kodu yazılmaz (gerekirse `assets/` altında dosya).
- TradingView ve X yalnızca kendi alan adlarındaki çerçevede (`PA.tvFrame`, `PA.frame`) açılır; `s3.tradingview.com/...js` ya da `platform.twitter.com/widgets.js` sayfaya eklenmez. Yeni çerçeve alan adı gerekiyorsa CSP `frame-src`'e eklenir.
- Dış veriden gelen her metin `esc()` ile, her bağlantı `https?://` olmalıdır (`PA.safeUrl`); `javascript:` bağlantıları `assets/boot.js`'te ayrıca engellenir.
- İşlem anahtarı PIN ile şifreli (PBKDF2 310k + AES-GCM) saklanır; açık hali bellekte ve (kilit süresi boyunca) IndexedDB'de dışa çıkarılamayan bir AES anahtarıyla şifreli oturumda durur; kullanıcının seçtiği süre (varsayılan 8 sa, her işlemde yeniden başlar) dolunca ya da "Şimdi kilitle"de silinir. `PA.hlx.agent()` anahtarı asla döndürmez. Emir üst sınırı (`maxUsd`) kaldırılmaz.
- Yeni üçüncü taraf kütüphane `assets/vendor/` altına sabit sürümle konur (CDN'den çalışma anında yüklenmez).

## Diğer
- Yanıtlar Türkçe.
- Tüm tarih/saat gösterimleri UTC (`assets/boot.js` varsayılanı UTC yapar; yeni kodda yerel saat dilimi kullanılmaz, gerekirse "UTC" etiketi eklenir).
- `.github/workflows/alerts.yml` kullanıcıya aittir; değiştirme.
- Claude zamanlanmış görevi oluşturma.

## GitHub Actions kuralları (depo engeli sonrası, zorunlu)
Eski depo 2026-11'de GitHub tarafından "Repository access blocked" ile kapatıldı. En olası sebep: `zamanlayici.yml` 5,5 saat çalışıp kendini yeniden tetikleyen 7/24 döngüydü; 5 dakikada bir başka iş akışlarını tetikliyor, günde yüzlerce çalıştırma ve 100+ bot commit'i üretiyordu (Actions'ı sunucu gibi kullanmak, zamanlama sınırını aşmak).
- Kendini ya da başka iş akışını döngüyle tetikleyen (`gh workflow run` döngüsü, `sleep` ile bekleyen uzun iş) iş akışı **yazılmaz**.
- Zamanlanmış iş en sık **saatte bir**, tek iş, birkaç dakika. Yeni zamanlama eklemeden önce mevcutlarla birleştir.
- Saniyelik/dakikalık canlı veri sunucuda değil **tarayıcıda** (WebSocket ya da REST) alınır. Actions yalnızca tarayıcının alamadığı (CORS, anahtar, ağır hesap) veriyi hazırlar.
- Veri için ayrı dala sürekli zorla push (`-f`) yapılmaz; veri ana dalda, yalnızca değiştiyse commit.
- Masaüstü derleme ve sürüm yayınlama yalnızca elle (`workflow_dispatch`).

## Proje hafızası (yeni oturumlar için özet; kişisel veri içermez)
- **Depo ve site:** `duman275/Terminal`, dal `main` (zamanlanmış işler ve Pages varsayılan dalda çalışır). Site: https://duman275.github.io/Terminal/ (Settings → Pages → Deploy from a branch → main / root). Eski depo `duman275/Quantico` (önceki adı Monad) GitHub tarafından engellendi; geçmiş taşınmadı, yeni depo tek temiz başlangıç commit'iyle kuruldu.
- **Zamanlanmış işler (toplam günde ~49 çalıştırma):** `derin.yml` saatte bir (:41; opsiyon derinliği, zincir üstü, haber, borsa saatinde BIST), `gunluk.yml` günde bir (04:23 UTC; piyasa tablosu, Metric, zincirler, BIST günlük, Pro metrikler, OI dağılımı; betik başına süre sınırı, piyasa tablosu 15 dk), `alerts.yml` saatte bir (:08; bildirimler, kullanıcı onayıyla 15 dk'dan indirildi). Gizli ayarlar yeni depoda yeniden girilmeli: COINALYZE_KEY, RISEX_WALLETS, OZEL_ANAHTAR (eskisiyle aynı olmalı, yoksa data/ozel.json açılmaz), NTFY_TOPIC.
- **Ne:** Quantico: Türkçe kripto/hisse portföy ve piyasa PWA'sı (GitHub Pages, statik). Masaüstü: `desktop/` Electron (siteyi kendi penceresinde açar; içerik siteden gelir).
- **Mimari:** Derleme yok; `index.html` + `assets/*.js` (global `PA` ad alanı), `sw.js` önbellek, `data/*.json` (Actions ve günlük görev yazar). Depo adresi kodda sabit değildir: `PA.GH_REPO` sitenin adresinden çıkarılır.
- **Sürüm yayınlama (her değişiklikte):** `index.html` içindeki tüm `?v=N` ve `<meta name="app-version" content="N">`, `sw.js` `pa-vN`, `version.json` `{"v": N}` birlikte artar.
- **Önemli modüller:** `terminal.js` (Hyperliquid işlem paneli, emir defteri, R:R önizleme, Oto TP/SL), `hltrade.js` (imza, emir, TP/SL limit tetik), `levels.js` (seviye planı: ATR, destek/direnç, SL/TP, risk; trend çizgileri uzun/kısa vade), `livechart.js` (`PA.drawCandles`: seviyeler, eğimli çizgiler, zaman yakınlaştırma, fiyat ekseni sürükleme/ölçek, artı imleç), `asset.js` (varlık görünümü), `optlive.js` (canlı opsiyon akışı), `optdeep.js` (GEX, skew), `mode.js` (Sade/Pro, simgeler, gizli sekmeler), `pfcharts.js` (portföy grafikleri), `coinicon.js`, `live.js` (Canlı Akış, kayan fiyat şeridi).
- **Kullanıcı tercihleri:** Yanıtlar Türkçe, sade anlatım. Varlık grafiği açılışta 4 sa. Trend çizgisi yalnızca 4 sa/1 g/1 h (Oto = grafiğin zaman dilimi). Hedef R:R 1:3; "%3–5 stop" fiyat mesafesidir (teminat değil), büyüklük = hesap × risk% ÷ stop%. Oto TP/SL varsayılan "Plana göre". TP/SL emirleri limit. Geniş ekranda solda grafik + işlem kartı, sağda trend çizgileri + seviye planı. Canlı Akış varsayılan BTC 5 dk, en az 25.000 $. Varsayılan simge İndigo (ay noktalı). Emir defteri titrememeli (yerinde güncelleme).
- **Canlı opsiyon akışı:** Deribit WS (`trades.option.*.100ms`), Derive WS `wss://api.derive.xyz/v3/ws` (REST tarayıcıya CORS kapalı; geçmiş de WS JSON-RPC ile), OKX WS 8443 (engellenirse REST 2 sn), Paradex REST 3 sn. Gamma: Black-Scholes, işlemi başlatan müşteri varsayımıyla piyasa yapıcı gamma etkisi.
- **Performans kuralları (telefonda donmasın):** Canlı WebSocket/yoklama yalnızca ilgili sekme açıkken (çıkınca kapanır; ör. opsiyon akışı 60 sn sonra). Ekrana çizim en fazla saniyede ~1 (grafik 800 ms, tablolar 1 sn). Sık çalışan kodda yerleşim ölçümü (`scrollWidth`, `getComputedStyle`) yapılmaz ya da önbelleğe alınır. Ölçüm: Playwright + CDP `Emulation.setCPUThrottlingRate` 6 ve `longtask` gözlemcisi.
- **Kayıtlarda gizlilik:** Actions kayıtları herkese açıktır; betikler adres, etiket, analist adı ya da kişisel değer yazdırmaz (yalnızca sayılar ve hata türü).
- **Test yöntemi:** `python3 -m http.server 8765` ile aynı komutta Playwright (Chromium hazır); işlem ajanı `PA.hlx.agent` sahte döndürülür; ekran görüntüleri scratchpad'e (depoya değil).
- **Gizlilik özeti:** Yukarıdaki "Gizlilik" kuralları; yeni kurulum boş başlar, özel sekmeler (SPX6900, Variational, Metric, Airdroplar) yalnızca sahibin cihazında görünür.

## Özellik envanteri (ne nerede; ayrıntı için kodda ara)
- **Sekmeler (20):** Panel, Canlı Akış, Portföy, Cüzdanlar (Hyperliquid terminali), Haberler & Analistler, Hyperliquid, Variational*, Metric*, SPX6900*, Zincir Üstü, Likidasyonlar, ETF & Transferler, Döngü & Opsiyonlar, Perp DEX & CEX, Airdroplar*, Hisseler & Korelasyon, Duygu & Balinalar, Ajanlar, Öneriler, Ayarlar. (*yalnızca sahibin cihazında: `settings.owner` ya da özel anahtar; yeni kurulumda gizli.) Sade modda 6 ana sekme + "Daha fazla".
- **Varlık görünümü (`asset.js`):** bir coine dokununca; grafik (açılışta 4 sa, zoom, fiyat ekseni sürükleme ↕−/↕+, ⟲), seviye planı (`levels.js`), trend çizgileri kartı (uzun/kısa vade, yalnızca 4 sa/1 g/1 h), işlem kartı (`terminal.js`: emir defteri, piyasa/limit, kaldıraç, TP/SL limit, Oto TP/SL "Plana göre"/"Sabit %", R:R önizleme, pozisyonda canlı "şimdi" fiyatı). Geniş ekranda (kap genişliği ≥700 px) solda grafik+işlem, sağda yapışkan trend+plan.
- **Portföy:** performans eğrisi (1 sa…tümü), tek donut (tür/ürün), küçük bakiye özeti, coin simgeleri (`coinicon.js`), Özet/Ayrıntılı.
- **Canlı Akış:** kayan fiyat şeridi, büyük işlem akışı (`aggtape.js`, varsayılan BTC 5 dk, ≥25.000 $), en hacimli sıralama.
- **İzleme listesi (`watch.js`):** Canlı Akış'ın üstünde Kripto/ABD/BIST sekmeli kart; tablolardaki ☆ ile ekle/çıkar. Liste yalnızca cihazda (`PA.S.watch`, yedekle dışa aktarılır, depoya gitmez). BIST izleme hisseleri tarayıcıdan İş Yatırım'dan sorgulanır; ABD fiyatı Hyperliquid hisse kontratları; listede olmayan kripto Binance 24 sa.
- **Strateji paneli (`strategy.js`):** her sekmenin üstünde (Likidasyonlar/Transfer → piyasa geneli, Hyperliquid → perp, Metric/Variational → airdrop). Açık sekmede dakikada bir canlı fiyatla yeniden hesaplanır; başlıkta hesaplama saati, ayrıntıda veri zamanları. `PA.spotOf` önce canlı fiyatı (2 dk) kullanır.
- **Canlı veri katmanı (`livedata.js`):** günlük/saatlik dosyalardaki fiyata bağlı değerleri tarayıcıda canlı fiyatla günceller: zincir üstü (MVRV, fiyat/gerçekleşmiş, Mayer, 200H oranı, zirveden düşüş), ABD hisseleri/endeksler (Hyperliquid; ^IXIC eşlenmez), perp DEX token fiyat/mcap/FDV. İlk değerler `markets._base`'te. Veri dosyaları 10 dk'da bir yeniden okunur; panel/zincir/hisse/perp/duygu/öneri/airdrop sekmeleri 30 sn'de bir yeniden çizilir.
- **Canlı haberler (`sondakika.js`):** tarayıcıdan CryptoCompare (60 sn) ve RSS (CNBC, Nasdaq, Google Haberler: ABD borsası, Fed, Borsa İstanbul, Cointelegraph; 2 dk; rss2json → allorigins → codetabs sırasıyla). GitHub `news_live.json` ile birleşir, başlık benzerliğiyle tekilleşir, puanlanır (piyasa yapısı/işlem saati haberleri dahil). Panel ve Haberler sekmesinde "Son dakika" kartı: önemli haberler + canlı akış.
- **Hisse logoları (`coinicon.js`):** ABD/BIST için herkese açık logo adresi (financialmodelingprep image-stock; BIST `.IS`), yüklenemezse baş harf rozeti; başarısızlar 7 gün `pa-logo-miss2`'de.
- **Simgeler/temalar:** İndigo/turkuaz (ay noktalı/sade) ve eski simge; göz yormayan temalar (kağıt, adaçayı, loş, gece mavisi).
- **Masaüstü:** `desktop/` Electron, `masaustu.yml` (elle) taslak sürüm, `surum-yayinla.yml` (elle) yayınlar ve eski taslakları siler. Güncel: https://github.com/duman275/Terminal/releases/tag/masaustu-1. Uygulama siteyi açar, içerik güncellemesi için yeniden kurulum gerekmez.
- **Mobil:** ayrı uygulama yok; site PWA olarak ana ekrana eklenir (Android Chrome: Ana ekrana ekle; iPhone Safari: Paylaş → Ana Ekrana Ekle).

## Açık işler / bilinen durumlar (2026-11-29)
- **Gizli ayarlar yeni depoda eksikti:** `COINALYZE_KEY` (coinalyze.net hesabından yeniden alınmalı; depoda hiçbir yerde yok), `RISEX_WALLETS` (kullanıcı ekliyor; biçim serbest: adres + isteğe bağlı etiket, virgül/satır), `OZEL_ANAHTAR` (eskisiyle aynı olmalı; kullanıcının telefonunda `pa-ozel-key` olarak kayıtlı), `NTFY_TOPIC` (gerekmez; `data/notify.json`'da var). Eklendiğini anlamanın yolu: `derin.yml` kaydında "… yok, atlandı" yazmaması.
- **Günlük Claude görevi** (`scripts/DAILY_TASK.md`, `intel.json` analizi) eski depoya yazıyordu; kullanıcı görevini `duman275/Terminal`/`main`'e çevirmeli (Claude zamanlanmış görev oluşturmaz). Sayısal günlük veriler artık `gunluk.yml` ile Actions'ta.
- `pro_metrics.py` (~6 dk), `liqagg.py` (~5,5 dk), `pfcf.py` (~6 dk), `daily_update.py` (~15 dk) herkese açık API hız sınırları yüzünden yavaş; `gunluk.yml`'de süreleri 12/10/15/15 dk (iş 90 dk).
- `COINALYZE_KEY` 2026-11-29'da eklendi (deep_derivs çalışıyor).
- Eski depo (`duman275/Quantico`, önceki adı Monad) erişime kapalı; yerel `/home/user/Monad` kopyasında `yerel-yedek-v146` dalı var, push edilemez. İtiraz için kullanıcı GitHub Support'a başvurabilir.
- **Zamanlanmış işler 2026-11-29 akşamı kendiliğinden çalışmaya başladı** (derin 19:32, bildirimler 20:25; yeni depoda GitHub gecikmesi). Dış zamanlayıcı gerekmedi.
- **Metric (v153):** Ethereum cüzdan taraması Blockscout token transferleri + işlem olaylarıyla (ücretsiz ETH RPC'leri eski bloklarda eth_getLogs vermiyor: "archive requests require a personal token"); BNB publicnode istek başına en fazla 10.000 blok; RPC 429'da yeniden dener; tarama havuz listesi gelmeden başlamaz. Metric sıralama (metric-lb-gilt) dosya adları her gün değişir: 404 olursa tarayıcı `analytics.json`'dan güncel haritayı alır (6 saatte bir en fazla, ~1,8 MB).
- **Metric BNB (v154):** BNB için yedek RPC'ler (publicnode → drpc → 1rpc → bnbchain dataseed); çalışan sunucu hatırlanır; akış tek hatada değil art arda 3 hatada "yeniden bağlanıyor" der. LP bölmeleri göreli (negatif olabilir, ör. −15…14); zincirdeki payı sıfır olan pozisyon kapalı sayılır (kaçmış çekme kaydı yüzünden "0 $ açık LP" görünmez). LP değeri, geçmiş taraması sürerken de 10 sn'de bir okunur. Grafik eksenleri: kısa aralıkta gün+ay, dar ekranda daha az etiket, sol eksen genişliği yazıya göre.
- **Metric LP taraması (v155):** BNB/Robinhood'da LP ekleme/çekme olayları tüm havuzlarda cüzdan adresine göre taranır (eskiden yalnızca en hacimli 10 tokenın transferlerinden havuz tahmin ediliyordu; tek taraflı ya da başka tokenla eklenen pozisyonlar bulunmuyordu). İstekler 3'erli paralel; `st.v` 2 değilse geçmiş bir kez yeniden taranır ve eski hata silinir. LP salt'ları pozisyon başına farklı olduğu için geçmişsiz doğrudan okuma mümkün değil.
- Cüzdan sorgusu: Lighter'da hesabı olmayan adres hata değil ("Lighter hesabı yok"); Jupiter token araması 429'da bekleyip yeniden dener, en fazla 8 istek.
- OKX WebSocket'i 8443 portu engelli ağlarda açılmaz (bu bulut ortamında da kapalı); uygulama REST 2 sn ile canlıya yakın çalışır.

## Değişiklik özeti (v104 → v155)
Terminal ve grafik (canlı emir defteri, artı imleç, zoom, fiyat ekseni sürükleme, seviye planı, trend çizgileri, R:R önizleme, Oto TP/SL, TP/SL limit), portföy grafikleri ve simgeler, Sade/Pro, gizli özel sekmeler, masaüstü uygulaması, canlı opsiyon akışı (Deribit+Derive WS, OKX/Paradex hızlı yoklama, gamma etkisi ve açıklaması), yeni depoya taşıma ve Actions uyumu (v146), hız/gizlilik düzeltmeleri ve günlük veri işi (v147), Airdroplar gizli sekme (v148), izleme listesi ve hisse logoları (v149), tarayıcıdan canlı haberler (v150), her sekmede güncel strateji paneli (v151), canlı veri katmanı (v152), Metric cüzdan taraması ve sıralama düzeltmesi (v153), BNB yedek sunucular ve LP değeri (v154), tüm havuzlarda LP taraması (v155).
