# Cybernetic

Kripto, ABD ve BIST portföyü için karar destek paneli. Makro ve mikro analist çerçevelerini, zincir üstü verileri, opsiyon piyasasını, perp DEX/CEX verilerini ve airdrop değerlemesini tek ekranda birleştirir. Kurulum gerekmez; statik bir web sayfasıdır.

## v510
Terminal ana uygulamadır. 30 sekme tanımı vardır. Erişim ve görünüm ayarları görünen sekmeleri belirler. Yeni cihaz boş portföyle başlar. Tam yedek dosyasını özel tutun. Depodan geri yükleme doğrulanmış özel bağlantı ve yedek parolası gerektirir.

## Sekmeler

- **Panel:** portföy değeri, Claude'un günlük özeti, BTC öngörü karşılaştırması (opsiyon piyasası ve Claude senaryosu), piyasa sinyalleri.
- **Canlı:** tüm sekmelerin üstünde canlı fiyat şeridi ve ayrı bir canlı akış sekmesi.
  - Kripto kategorileri: Majörler, Memecoinler, Perp DEX (TGE yapanlar / yapmayanlar), Launchpad (platform tokenları, Pump.fun, Virtuals, Pons), Robinhood Chain (memecoinler, hisse tokenları, ekosistem), Stonk.fun (STONK, ZCAT, MASK ve ekosistem). Fiyatlar Binance WebSocket'inden anlık, Binance'te olmayanlar Hyperliquid'den, en son CoinGecko'dan.
  - ABD: Hyperliquid trade[XYZ] hisse, endeks ve emtia kontratları (birkaç saniyede bir).
  - BIST: TradingView widget'ı (yaklaşık 15 dk gecikmeli), canlı USD/TRY, günlük tablo.
- **Portföy:** alış/satış işlem defteri (ağırlıklı ortalama maliyet, gerçekleşen ve açık K/Z), açılış bakiyeleri; kripto (canlı), ABD ve BIST hisseleri (günlük), diğer varlıklar. USD/TRY gösterimi.
- **Cüzdanlar:** en fazla 10 adres, salt-okunur. MetaMask/Rabby/Trust ve Phantom/Solflare tarayıcısından tek tuşla adres alma.
  - EVM: ETH, Arbitrum, Base, OP, BSC ve Polygon'da yerel token ile USDC/USDT.
  - Solana, Bitcoin.
  - Hyperliquid ve Lighter: hesap değeri ve açık pozisyonlar.
- **Zincir Üstü:** MVRV, Z-skor, gerçekleşmiş fiyat, 200 haftalık SMA, Mayer, Puell, Pi Cycle, Hash Ribbon, borsa bakiyeleri.
- **Döngü & Opsiyon:**
  - 4 yıllık döngü analojisi ve dip penceresi.
  - Ara seçim yılı mevsimselliği.
  - Deribit opsiyonlarından ima edilen fiyat dağılımı (Mart 2027 dahil).
  - Olasılık hesaplayıcı ve opsiyon işlem günlüğü.
- **Perp DEX & CEX:**
  - Hyperliquid, Lighter, Aster, Backpack, edgeX, GRVT, Paradex, Variational ve diğerleri için FDV, hacim, OI, ücret ve değerleme çarpanları.
  - TGE yapmayanlar için emsal değerleme.
  - TGE sonrası token performansı.
  - CEX–DEX karşılaştırması.
- **Airdroplar:**
  - Variational ve Metric puanlarıyla FDV senaryoları ve seyrelme hesabı.
  - TGE stratejileri: HODL, sat→USDC/BTC/ETH, düşmüş perp tokenları ve karma stratejiler.
- **Hisseler & Korelasyon:** ABD ve BIST tabloları; BTC, ETH, S&P 500, Nasdaq, BIST100 ($), altın ve DXY korelasyon matrisi ile kayan korelasyon.
- **Strateji önerileri (her sekmede):** kısa (≈1 ay), orta (≈3 ay), uzun (≈1 yıl) vade için öneri ve olasılıklar.
  - Olasılık kaynakları: Deribit opsiyon ima dağılımı ve bugünkü MVRV / ATH'den düşüşe benzeyen geçmiş günlerin ileri getirileri (CoinMetrics).
  - Opsiyon sekmesinde gerçek Deribit fiyatlarıyla put satışı, put spread, boğa call spread ve tek call önerileri (prim, başabaş, olasılık).
- **Gelir üreten projeler (Perp DEX sekmesi):** Hyperliquid, pump.fun, Lighter, Aster, Uniswap, Venice, Meteora, Derive, Pons, Stonk.fun, Grass için 24s/7g/30g/1y ücret, gelir ve geri alım/yakım (DefiLlama), yıllık geri alım getirisi, P/S ve FDV/gelir.
- **Canlı opsiyon akışı (Döngü & Opsiyon):** Deribit WebSocket ile BTC, ETH, SOL ve HYPE opsiyon işlemleri anında; varlık bazında yön özeti. SOL ve HYPE opsiyon zincirleri (USDC ile işlem gören) de analiz edilir.
- **Portföyde opsiyonlar:** opsiyon günlüğündeki pozisyonlar Deribit işaret fiyatıyla değerlenir; satılan opsiyonlar yükümlülük (eksi değer) olarak görünür.
- **Duygu & Balinalar:** kripto, memecoin, ABD, BIST, airdrop/perp için 0-100 duygu skoru.
  - Bileşenler: Korku & Açgözlülük, fonlama, opsiyon eğimi ve akışı, Binance long/short, CoinGecko oyları, VIX, piyasa genişliği, Claude sosyal medya taraması.
  - Hyperliquid kazanan balinalar: son 30 günün en kârlı 40 hesabı, coin bazında long/short yönü (3 dakikada bir canlı).
  - Deribit opsiyon yönleri: 24 saatlik call/put alım-satım akışı, büyük işlemler, açık pozisyon duvarları.
- **Bildirimler (Ayarlar):** fiyat alarmları, sert hareketler (majör ve meme/launchpad/Robinhood/Stonk), kazanan balina yön değişimi, büyük opsiyon işlemleri, günlük rapor, yeni X paylaşımı, airdrop güncellemesi. Uygulama açıkken ya da arka planda yeni kapatılmışken çalışır.
- **Haberler & Analistler:**
  - Claude'un günlük haber ve analist taraması; analistlerin X paylaşımları (günlük tarama + X'in resmi zaman akışı yerleştirmesi).
  - Analist isabet karnesi.
  - Senin görüş işaretlemen.
- **Ajanlar:** Claude API anahtarınla uygulama içinde çalışan 7 ajan.
  - Koordinatör: işi uzmanlara dağıtır, yanıtları tek plana dönüştürür.
  - Uzmanlar: Makro, Döngü & Opsiyon, Airdrop & Perp DEX, ABD & BIST, Risk, Haber & X.
  - Ajanlar uygulama verisini araçlarla okur (portföy, piyasa, opsiyon, airdrop, hisse, günlük tarama); web'de arama yapabilir.
  - Resmi Anthropic SDK'sı (1.6.0) `assets/vendor/` altında tek dosya olarak paketli. Anahtar yalnızca tarayıcıda saklanır.
  - Her sabahki Claude görevinin uzman ajan raporları da bu sekmede.
- **Öneri:** bileşik skor, risk profiline göre hedef dağılım, yeniden dengeleme adımları.

## Veri akışı

| Kaynak | Ne zaman | Nerede |
|---|---|---|
| CoinGecko, Deribit, alternative.me, Hyperliquid, açık RPC'ler, mempool.space | Canlı, tarayıcıdan (5 dk) | `assets/core.js`, `assets/logic.js` |
| Yahoo Finance, DefiLlama, CoinGecko türevleri, CoinMetrics, Deribit özeti | Günlük | `scripts/daily_update.py` → `data/markets.json` |
| Haberler, analist taraması, öngörüler, airdrop güncellemeleri | Günlük, zamanlanmış Claude görevi | `scripts/DAILY_TASK.md` → `data/intel.json` |

Portföy, cüzdan adresleri ve notlar yalnızca tarayıcının `localStorage` alanında tutulur, depoya yazılmaz. Ayarlar'dan JSON olarak dışa/içe aktarılabilir.

## Telefona yükleme

Uygulama bir PWA'dır (yüklenebilir web uygulaması).

- **Android (Chrome):** üstteki "Telefona yükle" düğmesi ya da menü → "Ana ekrana ekle".
- **iPhone (Safari):** Paylaş → "Ana Ekrana Ekle".

Telefon ve bilgisayardaki veriler ayrı tutulur; taşımak için Ayarlar → Dışa/İçe aktar.

## Çalıştırma

- Yerelde: `python3 -m http.server` ve ardından `http://localhost:8000`.
- GitHub Pages: depo Settings → Pages → "Deploy from a branch" ile bu dalı seç.
- Günlük veri elle: `python3 scripts/daily_update.py`.
- Analist X kullanıcı adları: `data/analysts.json`.
- Ek hisse sembolleri: `data/watchlist.json` (`{"symbols": ["PLTR", "TOASO.IS"]}`).

> Bu uygulama bir karar destek aracıdır, yatırım tavsiyesi değildir.


## Kendi kurulumun (fork / kopya)

Depoyu kopyalayan herkes boş bir uygulamayla başlar; başkasının cüzdanı, varlıkları ya da airdrop puanları görünmez.

- **Kişisel veriler yalnızca senin tarayıcında durur:** portföy varlıkları, işlemler, cüzdan adresleri, airdrop puanları, analist işaretlemeleri ve ayarlar tarayıcının yerel deposunda (localStorage) saklanır, depoya ya da sunucuya gönderilmez. Başka cihaza taşımak için Ayarlar → Dışa aktar / İçe aktar.
- **RISEx cüzdan gizliliği.** Takip listesi GitHub gizli ayarında (`RISEX_WALLETS`) tutulur. v781 ile sonuçlar tek pakette X25519, HKDF-SHA256 ve AES-256-GCM ile korunur. Cihazda Ayarlar bölümündeki mevcut özel anahtar gerekir. Adresler yalnızca gösterilecek cüzdanları seçer. Eski Git geçmişi ve indirilmiş kopyalar bu korumaya dahil değildir.
- **İsteğe bağlı gizli ayarlar** (Settings → Secrets and variables → Actions):
  - `COINALYZE_KEY`: türev verileri (açık pozisyon, fonlama, likidasyon geçmişi).
  - `RISEX_WALLETS`: `0xadres:etiket, 0xadres2:etiket2` biçiminde takip edilecek RISEx cüzdanları.
- **Bildirimler:** `data/notify.json` içindeki ntfy konusunu kendine özgü rastgele bir adla değiştir; aksi halde bildirimler depo sahibinin konusuna gider.
- **GitHub Pages:** Settings → Pages → kaynak olarak varsayılan dalı seç. Zamanlanmış veri işleri için Actions'ı etkinleştir ve `zamanlayici` iş akışını bir kez elle çalıştır.
