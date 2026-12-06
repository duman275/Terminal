# Günlük Claude görevi: Portföy Asistanı veri güncellemesi

Bu dosya, her sabah çalışan zamanlanmış Claude görevinin talimatıdır. Görev yalnızca
`data/markets.json`, `data/derive.json`, `data/llama_map.json` ve `data/intel.json` dosyalarını günceller, başka dosyaya dokunmaz.

## Adımlar

1. **Depoyu hazırla**
   - Depo: `duman275/Terminal`, dal: `main`.
   - `git fetch origin <dal> && git checkout <dal> && git pull --ff-only origin <dal>`

2. **Sayısal verileri topla**
   - `python3 scripts/daily_update.py` komutunu çalıştır (2-3 dakika sürer).
   - Çıktıdaki `log` alanında hata varsa not et ama durma; betik başarısız bölümler için önceki veriyi korur.

3. **Veriyi oku.** `data/markets.json` içinden şunlara bak:
   - BTC/ETH fiyatı, zincir üstü (MVRV, gerçekleşmiş fiyat, 200H SMA, Puell)
   - Döngü projeksiyonu, mevsimsellik
   - Opsiyon dağılımları (`options.BTC.expiries[].p`)
   - Perp DEX tablosu, hisseler ve korelasyonlar
   - Metric DEX protokol verisi ve sıralama özeti (`metric`)

4. **İşi uzman ajanlara böl (Agent aracı, paralel).** Aşağıdaki beş uzmanı **aynı yanıtta** ayrı Agent çağrılarıyla başlat. Her birine `data/markets.json` ve `data/intel.json` dosyalarının yolunu, kendi görevini ve aşağıdaki çıktı biçimini ver. Her uzman WebSearch ile son 24-72 saate odaklanır, uydurmaz, her iddiaya kaynak URL'si ve tarih ekler.
   - **makro:** Fed/FOMC, ABD verileri, ETF akışları, likidite, DXY, Nasdaq/S&P. Piyasa yapısı değişiklikleri (işlem saatleri: Nasdaq/NYSE 23/5 ve 24/5, gece seansı, tatil takvimi, yeni kurallar) her gün kontrol edilir; yaklaşan tarihleri `events`'e yazar. Lyn Alden ve Benjamin Cowen'ın son görüşleri.
   - **dongu_opsiyon:** BTC/ETH döngü konumu, ara seçim mevsimselliği, zincir üstü değerleme, Deribit dağılımı. Bu üç vade için BTC ve ETH öngörü taslağı (ayı/baz/boğa + olasılık): 3 ay, Mart 2027 vadesi, 6 ay. Bob Loukas'ın son görüşü.
   - **airdrop_perp:** Variational ($VAR TGE tarihi, FDV beklentisi, puan programı), Metric (metric.xyz), RISEx (puan programı, TGE en geç 2027 Q2 sonu), Hyperliquid, Lighter, Aster, Backpack haberleri ve değerleme yorumu.
   - **hisse:** ABD büyük hisseler, BIST 100, TCMB, USD/TRY; kripto korelasyonundaki değişim.
   - **haber:** sosyal medya ve topluluk duygu durumu (kripto, memecoin, ABD, BIST, airdrop) ile `data/analysts.json` listesindeki analistlerin (ve görev talimatında ayrıca verilen özel analistlerin) X / YouTube / blog paylaşımları ile genel önemli haberler. X içeriği her zaman indekslenmez; bulamazsan bunu açıkça yaz. Ayrıca **SPX6900** topluluğu: $SPX hakkında X'te topluluk görüşleri (boğa/ayı), öne çıkan shitpostlar ve memler, Murad'ın (@MustStopMurad) son paylaşımları, `data/spx.json` içindeki tutucu, elmas el, borsa akışı ve Murad cüzdan verisinin yorumu.

   Her uzmandan şu JSON'u iste (yalnızca JSON döndürsün):
   `{"agent": "<id>", "title": "...", "summary": "3-6 cümle", "bullets": ["..."], "sources": [{"title": "...", "url": "https://..."}], "stance": -2..2 | null, "news": [<haber nesneleri>], "analysts": [<analist güncellemeleri>], "forecasts": [<yalnızca dongu_opsiyon>]}`

   Uzmanlar bitince sonuçları sen birleştir, çelişkileri değerlendir. Bir uzman başarısız olursa o bölüm için kendin kısa bir web taraması yap.

5. **`data/intel.json` dosyasını yeniden yaz.** Şema aşağıda. Kurallar:
   - Dil Türkçe olsun, sade ve somut yaz.
   - Her haber ve analist özeti gerçek bir kaynağa (URL) dayanmalı. Kaynağı olmayan iddia yazma.
   - Analist görüşü (`stance`) yalnızca kaynakta açıkça görülüyorsa ver, yoksa `null` bırak.
   - **Güncellik (zorunlu):** her analist için her gün son 72 saatin paylaşımlarını ayrı ayrı ara (ör. `"<ad>" site:x.com`, `from:<kullanıcı adı>`, X'teki son gönderi bağlantıları, YouTube/blog son içerik, haberlerde alıntılar). `date` alanı bulunan EN YENİ paylaşımın tarihidir; önceki günün özetini tarihini yenileyerek kopyalama. Yeni paylaşım bulunamazsa önceki özeti ve tarihini koru, özetin başına "Son 72 saatte erişilebilir yeni paylaşım bulunamadı." yaz. Kullanıcı analistlerin sık paylaşım yaptığını söylüyor; tek aramayla yetinme, en az iki farklı sorgu dene.
   - **Claude görüşü:** `stance.score` (−1..+1), `stance.label` ve `stance.rationale` her gün yeniden hesaplanır; uygulama bunu analist kartlarının başında "Claude · otomatik görüş" kartı ve toplu tabloda bir satır olarak gösterir (−1 çok ayı, +1 çok boğa). Gerekçede analistlerin son görüşlerine ve piyasa verisine açıkça değin.
   - Öngörüleri (`forecasts`) her gün yeniden değerlendir. BTC ve ETH için şu vadeleri kullan:
     - 3 ay
     - Mart 2027 Deribit vadesi (2027-03-26; geçtiyse bir sonraki çeyreklik vade)
     - 6 ay

     Her biri için ayı/baz/boğa fiyatı ve olasılıkları ver (toplam 100). Gerekçede şunları birleştir:
     - opsiyon ima dağılımı
     - döngü analojisi
     - ara seçim mevsimselliği
     - zincir üstü değerleme
     - analist görüşleri
   - `trackRecord`: açık (`open`) öngörülerden sonucu netleşenleri `hit`/`miss` yap. Analistlerin yeni, ölçülebilir öngörülerini `open` olarak ekle.
   - `variational`: Variational'ın son iki haftalık raporu (Omni brüt spread geliri `grossSpread`, hazineye giden `treasuryIn`, `periodDays`, hazine bakiyesi `treasuryBal`, geri alım/yakım politikası `policy` ve `status`, `sources`). Yeni rapor yoksa önceki değerleri koru.
   - `airdrops`: Variational ve Metric için son durum (TGE tarihi, puan dağıtımı, tokenomik değişiklikleri).
   - `events`: önümüzdeki 30-120 gün içindeki önemli tarihler. Kesin olmayan tarihleri "(doğrula)" diye işaretle.
   - Haberleri en yeniden eskiye sırala, 8-15 haber tut.
   - `xPosts`: haber ajanının bulduğu analist X paylaşımları (en yeniden eskiye, analist başına en fazla 5). Her biri `{"handle": "Efloud", "date": "YYYY-AA-GG", "text": "paylaşımın kısa özeti ya da alıntısı", "url": "https://x.com/..."}`. Yalnızca gerçekten bulunan, bağlantısı olan paylaşımları yaz.
   - `sentiment`: haber ajanının sosyal medya (X, Reddit, Türk kripto toplulukları) ve haber tonu taraması. Anahtarlar: `kripto`, `memecoin`, `abd`, `bist`, `airdrop`. Her biri için `score` (-1 aşırı korku/ayı … +1 aşırı açgözlülük/boğa), kısa `label` ("Korku", "Temkinli iyimser" gibi), 1-2 cümlelik `summary` ve `sources`. Uygulamanın Duygu sekmesinde ölçülen verilerle (Korku & Açgözlülük, fonlama, opsiyon akışı, balina yönü) birlikte gösterilir.
   - `spx`: SPX6900 topluluk özeti. `{"date": "YYYY-AA-GG", "score": -1..1, "label": "…", "summary": "3-5 cümle", "bulls": ["boğa görüşü + kaynak"], "bears": ["ayı görüşü + kaynak"], "shitposts": [{"handle": "…", "date": "YYYY-AA-GG", "text": "kısa alıntı/özet", "url": "https://x.com/..."}], "murad": [{"date": "YYYY-AA-GG", "text": "…", "url": "https://x.com/MustStopMurad/..."}], "targets": [{"who": "kaynak", "when": "tarih", "price": 0.0 | null, "mcap": 0 | null, "note": "değerlendirme", "url": "…"}], "sources": [{"title": "…", "url": "…"}]}`. Yalnızca gerçekten bulunan, bağlantılı paylaşımlar; shitpost en fazla 8.
   - `agentReports`: her uzmanın `agent`, `title`, `summary`, `bullets`, `sources` alanlarını ve bugünün tarihini (`date`) içeren rapor listesi. Uygulamanın Ajanlar sekmesinde gösterilir.

6. **Doğrula:** `python3 scripts/validate_intel.py` hatasız geçmeli.

6b. **Özel analistler (görev talimatında anahtar verildiyse):** talimattaki özel analistlerin özetlerini, isabet karnesini ve paylaşımlarını da `data/intel.json`'a normal şekilde yaz; ardından `pip install -q cryptography` ve `OZEL_ANAHTAR=<talimattaki anahtar> python3 scripts/ozel.py ayikla` çalıştır. Bu adım onları `data/intel.json`'dan çıkarıp şifreli `data/ozel.json`'a taşır. Anahtarı ve özel analist adlarını hiçbir dosyaya, commit mesajına ya da son özete yazma.

7. **Kaydet ve gönder**
   - `git add data/ozel.json data/markets.json data/derive.json data/llama_map.json data/efe_wallet.json data/risex.json data/spx.json data/pfcf.json data/chains.json data/pro.json data/hype.json data/var.json data/bist.json data/metric.json data/intel.json`
   - `git commit -m "Günlük veri güncellemesi YYYY-MM-DD"`
   - `git pull --rebase origin <dal>` (15 dakikalık bildirim görevi de bu dala `data/xfeed.json` ve `data/alerts_state.json` yazar; çakışma olursa onların sürümünü koru)
   - `git push origin <dal>` (ağ hatasında 4 kez artan beklemeyle tekrar dene)
   - Başka dal, PR veya dosya değişikliği yapma.

8. Son mesajda tek paragrafta özetle: piyasa durumu, öngörülerde değişen ne oldu, airdrop haberleri.

## intel.json şeması

```json
{
  "updated": "2026-11-21T07:45:00+03:00",
  "summary": "3-5 cümlelik günlük özet",
  "stance": {"score": 0.1, "label": "Kademeli birikim", "rationale": "gerekçe"},
  "forecasts": [
    {"asset": "BTC", "horizon": "3 ay", "date": "2027-02-21",
     "bear": 45000, "base": 62000, "bull": 78000,
     "pBear": 25, "pBase": 50, "pBull": 25, "note": "gerekçe"}
  ],
  "analysts": [
    {"id": "cowen", "name": "Benjamin Cowen", "date": "2026-11-09", "stance": 0,
     "summary": "...", "sources": [{"title": "...", "url": "https://..."}]}
  ],
  "trackRecord": [
    {"analyst": "cowen", "date": "2025-09", "call": "...", "outcome": "hit|miss|open", "source": "https://..."}
  ],
  "news": [
    {"title": "...", "url": "https://...", "source": "...", "date": "2026-11-20",
     "tags": ["kripto|makro|abd|bist|airdrop|perp"], "summary": "..."}
  ],
  "airdrops": [
    {"id": "variational", "date": "2026-11-21", "update": "...", "sources": [{"title": "...", "url": "https://..."}]}
  ],
  "events": [{"date": "2026-12-09", "title": "..."}],
  "sentiment": {
    "kripto": {"score": -0.4, "label": "Korku", "summary": "...", "sources": [{"title": "...", "url": "https://..."}]},
    "memecoin": {"score": -0.6, "label": "...", "summary": "...", "sources": []},
    "abd": {"score": -0.5, "label": "...", "summary": "...", "sources": []},
    "bist": {"score": -0.1, "label": "...", "summary": "...", "sources": []},
    "airdrop": {"score": 0.1, "label": "...", "summary": "...", "sources": []}
  },
  "agentReports": [
    {"agent": "makro", "date": "2026-11-22", "title": "...", "summary": "...", "bullets": ["..."], "sources": [{"title": "...", "url": "https://..."}]}
  ]
}
```

`stance.score` -1 (savunmacı) ile +1 (risk-açık) arasındadır. Analist `stance` değeri -2..2 veya `null` olur.
