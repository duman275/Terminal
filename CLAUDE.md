# Cybernetic: çalışma kuralları

## Kalıcı kural: GitHub ihlali yok (kullanıcının kesin isteği, her işte geçerli; tekrar söylemesine gerek yok)
- GitHub Kabul Edilebilir Kullanım Politikası ve Hizmet Şartları her değişiklikte uygulanır: Actions'ı sunucu gibi kullanma (döngü, kendini tetikleme, saatte birden sık zamanlama yok), zorla push ve geçmiş yeniden yazma yok, spam/toplu otomatik işlem yok, telifli içerik (müzik, video, kitap, lisanssız kod) depoya konmaz, kişisel veri ve gizli anahtar depoya açık metin yazılmaz, büyük ikili dosya (>10 MB) ve depo şişirme yok, kripto madenciliği yok.
- Şüpheli bir işlem varsa önce kullanıcıya sorulur; emin olunmayan işlem yapılmaz.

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

## Kişisel modüller (kesin kural, v1116)
- Uygulamanın kişisel modülleri, adları, kimlikleri, görselleri ve sürüm notları **yalnızca gizli depolarda** durur. Bu depoda adları hiçbir yerde geçmez: kod, yorum, manifest, bildirim başlığı, bu dosya, commit mesajı. Buraya yalnızca şifreli `assets/priv/*.bin` gider.
- Kişisel sekmeler, ayar kartları, CSS ve modül listesi şifreli ilk modülün içindedir; `assets/privload.js` yalnızca onu yükler. Sürüm notunda yalnızca “kişisel modül güncellemesi” yazılır, ayrıntı gizli depoya.

## Güvenlik (hack'e karşı)
- Sayfaya dış kaynaktan JavaScript yüklenmez: `index.html`'deki CSP `script-src 'self'`; satır içi `<script>` ve `onclick=` gibi satır içi olay kodu yazılmaz (gerekirse `assets/` altında dosya).
- TradingView ve X yalnızca kendi alan adlarındaki çerçevede (`PA.tvFrame`, `PA.frame`) açılır; `s3.tradingview.com/...js` ya da `platform.twitter.com/widgets.js` sayfaya eklenmez. Yeni çerçeve alan adı gerekiyorsa CSP `frame-src`'e eklenir.
- Dış veriden gelen her metin `esc()` ile, her bağlantı `https?://` olmalıdır (`PA.safeUrl`); `javascript:` bağlantıları `assets/boot.js`'te ayrıca engellenir.
- İşlem anahtarı PIN ile şifreli (PBKDF2 310k + AES-GCM) saklanır; açık hali bellekte ve (kilit süresi boyunca) IndexedDB'de dışa çıkarılamayan bir AES anahtarıyla şifreli oturumda durur; kullanıcının seçtiği süre (varsayılan 8 sa, her işlemde yeniden başlar) dolunca ya da "Şimdi kilitle"de silinir. `PA.hlx.agent()` anahtarı asla döndürmez. Emir üst sınırı (`maxUsd`) kaldırılmaz.
- Yeni üçüncü taraf kütüphane `assets/vendor/` altına sabit sürümle konur (CDN'den çalışma anında yüklenmez).

## Diğer
- Yanıtlar Türkçe.
- Tüm tarih/saat gösterimleri Türkiye saati UTC+3 (v362, kullanıcı isteği; `assets/boot.js` varsayılanı Europe/Istanbul yapar; elle dilimlenen ISO saatlerde `trIso(t)`; etiket "UTC+3", hava durumunda "TSİ"). Gün sınırına bağlı mantık (bot günlük zarar sınırı, Metric haftası, Rialto "bugün", alışkanlık saat dilimleri) UTC kalır ve "UTC" yazar.
- `.github/workflows/alerts.yml` kullanıcıya aittir; değiştirme.
- Claude zamanlanmış görevi oluşturma.

## GitHub Actions kuralları (zorunlu)
- Kendini ya da başka iş akışını döngüyle tetikleyen, `sleep` ile bekleyen uzun iş akışı **yazılmaz**.
- Zamanlanmış iş en sık **saatte bir**, tek iş, birkaç dakika. Yeni zamanlama eklemeden önce mevcutlarla birleştir.
- Canlı veri sunucuda değil **tarayıcıda** alınır. Actions yalnızca tarayıcının alamadığı veriyi hazırlar.
- Veri ana dalda durur, yalnızca değiştiyse commit edilir; zorla push yapılmaz.
- Masaüstü derleme ve sürüm yayınlama yalnızca elle (`workflow_dispatch`).
- Actions kayıtları herkese açıktır: betikler adres, etiket, özel ad ya da kişisel değer yazdırmaz.

## Mimari
- Derleme yok: `index.html` + `assets/*.js` (global `PA`), `sw.js` önbellek, `data/*.json` (Actions yazar). Sekmeye özel betikler `app.js` `LZ` ile istenince yüklenir. Masaüstü: `desktop/` Electron, siteyi açar.
- **Sürüm (her değişiklikte birlikte artar):** `index.html` içindeki `?v=N` ve `app-version`, `sw.js` `pa-vN`, `version.json`.
- **Hız:** canlı bağlantı yalnızca ilgili sekme açıkken; çizim saniyede en çok ~1; canlı güncellenen sayfada `body:has(...)` yazılmaz.
- **Test:** `python3 -m http.server` + Playwright; `node tests/private-cache.mjs`, `python3 tests/risex_crypto.py`. İşlem ajanı testte sahtedir, gerçek emir gönderilmez.
- Ayrıntılı geliştirme notları gizli depodadır; kişisel tercih, puan, hacim ve kullanım bilgisi bu dosyaya yazılmaz.
