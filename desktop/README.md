# Quantico masaüstü

Quantico'nun Windows, macOS ve Linux uygulaması. Yayındaki Quantico'yu (GitHub Pages) kendi penceresinde açar; uygulama içeriği her açılışta siteden geldiği için ayrıca güncelleme gerekmez.

## İndirme
1. GitHub → **Actions** → **masaustu** → **Run workflow**.
2. Bitince **Releases** altında bir **taslak (Draft)** sürüm oluşur. Taslağı yalnızca depo sahibi görür; "Publish" denene kadar kimse indiremez.
   - Windows: `Quantico-Kurulum-*.exe` (kurulum) ya da `Quantico-Tasinabilir-*.exe` (kurulumsuz)
   - macOS: `Quantico-*-mac.dmg`
   - Linux: `Quantico-*-linux.AppImage`
3. Uygulama imzasız: ilk açılışta Windows "Bilinmeyen yayıncı" (Ek bilgi → Yine de çalıştır), macOS "geliştirici doğrulanamadı" (Sağ tık → Aç) uyarısı verir.

## Gizlilik ve güvenlik
- Kişisel veriler (varlıklar, cüzdanlar, airdrop puanları, işlem anahtarı) yalnızca kurulduğu bilgisayarda, uygulamanın kendi profilinde durur. Paketlerde ve depoda kişisel veri yoktur.
- Sayfa bilgisayara (Node.js, dosyalar) erişemez: `contextIsolation`, `sandbox`, preload yok.
- Yalnızca Quantico adresinde gezinir; dış bağlantılar sistem tarayıcısında açılır, yeni pencere ve webview açılamaz.
- Kamera, mikrofon, konum, USB gibi izinler kapalı; yalnızca bildirim açık.
- Electron sigortaları: Node modu, `NODE_OPTIONS`, hata ayıklayıcı bağlantısı kapalı; asar bütünlük denetimi açık.
- İşlem anahtarı PIN ile şifreli kalır (sitedeki kurallar aynen geçerli). Masaüstü uygulamasında cüzdan eklentisi (Rabby) olmadığı için terminal, Rabby'de kurulan anahtarın **aktarım kodu** (QNT1…) ile eklenir.

## Geliştirme
```
cd desktop
npm ci
npm start          # geliştirme penceresi
npm run dist       # bu işletim sistemi için paket (dist/)
```
