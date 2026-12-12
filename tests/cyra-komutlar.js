/* Cyra komut testi (v351): her sürümde komutların doğru modüle gittiğini denetler.
   Çalıştırma: python3 -m http.server 8765 &  →  NODE_PATH=$(npm root -g) node tests/cyra-komutlar.js [--dok]
   Kişisel veri yok: sahte "sahip" kaydı, test adı "Ahmet". Dış istekler (Hyperliquid hariç) engellenir; sonuçlar yanıt metnine göre denetlenir. */
const { chromium, devices } = require("playwright");
const BASE = process.env.BASE || "http://localhost:8765/";
const DUMP = process.argv.includes("--dok");
/* [komut, beklenen yanıt (düzenli ifade), istenmeyen (isteğe bağlı)] */
const CASES = [
  ["merhaba", /Merhaba|Selam/i],
  ["nasılsın", /iyiyim|buradayım|harika|teşekkür|iyi|yolunda|takipte/i],
  ["saat kaç", /UTC/],
  ["kaç yaşındasın", /20/],
  ["hangi burçsun", /terazi/i],
  ["hikayeni anlat", /Boğaz|Möbius/i],
  ["rehber", /Rehber/],
  ["kısayollar", /Kısayollar|kısayol/i],
  ["btc fiyatı", /BTC<\/b> şu an|BTC.*\$/],
  ["eth fiyatı", /ETH/],
  ["altın", /GOLD|Altın/i],
  ["sektörler", /Sektör/i],
  ["borsa akışları", /Borsa akış/i],
  ["önbelleği temizle", /Önbelleği temizle/],
  ["yedek", /yedek/i],
  ["tema", /Tema/],
  ["mvrv ne demek", /MVRV/],
  ["alarmlarım", /alarm/i],
  ["btc 200 bin üstüne çıkınca haber ver", /alarm|haber veririm|kurdum/i],
  ["btc alarmını sil", /sil|kaldır/i],
  ["haber alarmlarım", /haber alarm/i],
  ["planlarım", /plan/i],
  ["risk taraması", /risk|Taranacak/i],
  ["şunu hatırla: test notu", /hatırl/i],
  ["ne hatırlıyorsun", /test notu|hatırl/i],
  ["şunu unut: test notu", /unut|sildim|çıkardım/i],
  ["btc ile eth karşılaştır", /Karşılaştır/i],
  ["piyasa havası", /hava|nabız|−?\d/i],
  ["kral fm aç", /Kral|radyo/i, /YouTube Music'te açılıyor/],
  ["radyolar", /Radyolar/],
  ["radyoyu kapat", /çalan bir radyo yok|kapattım/i],
  ["erken uyarı aç", /Erken Uyarı/],
  ["eğitim bölüm 19'u dinle", /Bölüm 19|bölüm/i],
  ["tarkan kuzu kuzu çal", /Kuzu|şarkı|YouTube/i],
  ["müziği durdur", /durdur|çalmıyor|müzik/i],
  ["fonlama oranları", /fonlama/i, /yatırım turu/i],
  ["yeni yatırım turları", /yatırım tur|Yeni yatırım/i],
  ["tahminlerin", /Tahmin/i],
  ["haberleri yorumla", /haber/i],
  ["btc 4 saatlik analiz", /BTC|analiz/i],
  ["ayda 100 dolar btc alsaydım 1 yıl", /BTC|alsaydın|alım/i],
  ["pozisyon büyüklüğü 1000 dolar hesap %1 risk %3 stop", /risk %1 .*büyüklüğü 333/i],
  ["hesap 2000 risk %1 stop %4", /risk %1 .*stop %4.*büyüklüğü 500/i],
  ["nöbet durumu", /Nöbet/i],
  ["arka plan durumu", /arka plan/i],
  ["ses testi", /ses|Ses/],
  ["uyanma testi", /Hey Cyra|uyan/i],
  ["neler yapabilirsin", /yapabil|yetene/i],
  ["ne öğrendin", /öğren|kural/i],
  ["sağlık kontrolü", /Sağlık kontrolü/],
  ["bildirim ayarları", /Bildirimlerin/],
  ["sessiz saatler 23 ile 7", /23:00–7:00/],
  ["sessiz saatleri kapat", /kapattım/],
  ["rutin ekle: açılışta btc fiyatı, eth fiyatı", /Rutin kuruldu/],
  ["rutinlerim", /Rutinlerin/],
  ["rutin sil 1", /sildim/i],
  ["sanal işlem karnesi", /Sanal işlem|tahmin/i],
  ["duygu karnem", /duygu/i],
  ["pozisyonlarım", /pozisyon/i],
  ["ana ekran kısayolları", /Telefonda hızlı erişim/],
  ["son işlemimi grafikte göster", /[İi]şlem|grafik/i],
  ["gram altın fiyatı", /altın/i],
  ["anthropic hissesi", /ANT|Anthropic/i],
  ["thyao fiyatı", /THYAO/],
  ["yeo teknoloji", /YEOTK/],
  ["yeotk nasıl gidiyor", /YEOTK/],
  ["yo tk fiyatı", /YEOTK/],
  ["ye e o te ke fiyatı", /YEOTK/],
  ["peki grafiğini aç", /YEOTK/],
  ["türk hava yolları fiyatı", /THYAO/, /Hava durumu/],
  ["thy hissesi", /THYAO/],
  ["aselsan", /ASELS/],
  ["bir öncekini göster", /THYAO|YEOTK/],
  ["aynısını yeotk için", /YEOTK/],
  ["anlama hatalarım", /Anlama hatalarım|anlama hatam yok/i],
  ["geliştirme isteklerin ne", /eksikler ve geliştirme önerilerim/],
  ["sende ne eksik", /eksikler/],
  ["rutinleri otomatik doldur", /Hazır rutinleri/],
  ["hype hakkında her şey", /HYPE\) raporu[\s\S]*Tokenomics/],
  ["ethena tokenomics", /Ethena \(ENA\) raporu/],
  ["yükselen trendler", /Yükselen anlatılar/],
  ["bist trendleri", /BIST trendleri/],
  ["petrol yükselirse kime yarar", /Petrol yükselirse: kime yarar/],
  ["faiz inerse kime yarar", /Faiz inerse/],
  ["gizlilik anlatısı", /Gizlilik coinleri anlatısı/],
  ["vega yeteneklerin", /İş yapan ajan/],
  ["vega btc 200 bin üstüne çıkınca haber ver", /BTC 200\.000 \$ üstüne çıkınca/],
  ["vega aynısını eth için de", /ETH için de kurdum|zaten var|hangi fiyat seviyesini/],
  ["vega onu sil", /görevini bıraktım/],
  ["btc analiz et", /kendi görüşlerimiz/],
  ["genel görüşün", /Genel piyasa görüşüm/],
  ["jeopolitik gündem", /Gündem · Jeopolitik/],
  ["savaş tırmanırsa ne olur", /Savaş \/ jeopolitik gerilim tırmanırsa/],
  ["sekme nöbeti", /Sekme nöbeti/],
  ["vega bakım durumu", /bakım/],
  ["vega görev karnesi", /Görev karnem/],
  ["ne öğrendin", /öğrendiklerim/],
  ["vega eth 4 saatlik rsi 30 altına inerse haber ver", /ETH 4h RSI 30/],
  ["vega not al: test notu kırmızı baykuş", /sakladım|zaten depomda/],
  ["vega baykuş hakkında ne biliyorsun", /kırmızı baykuş/],
  ["vega hikayeni anlat", /Uludağ/],
  ["vega nasılsın", /./],
];
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ ...devices["Pixel 7"] });
  await c.addInitScript(() => { if (!localStorage.getItem("portfoy-asistani-v2")) localStorage.setItem("portfoy-asistani-v2", JSON.stringify({ settings: { owner: true } }));
    if (!localStorage.getItem("pa-cyra")) localStorage.setItem("pa-cyra", JSON.stringify({ name: "Ahmet", init: 1, voice: "kapali", wake: false, wakeV: 2 })); });
  await c.route(/^https?:\/\//, r => { const u = r.request().url(); if (u.startsWith(BASE) || /api\.hyperliquid\.xyz/.test(u)) return r.continue(); return r.abort(); });
  const p = await c.newPage(); const err = []; p.on("pageerror", e => err.push(e.message));
  await p.goto(BASE + "#panel"); await p.waitForFunction(() => PA.cyra?.k, null, { timeout: 20000 }); await p.waitForTimeout(3000);
  let fail = 0; const out = [];
  for (const [q, want, not] of CASES) {
    const txt = await p.evaluate(async q => { const K = PA.cyra.k, n0 = K.st.msgs.length; K.st.msgs.push({ r: "u", t: q, at: Date.now() });
      await Promise.race([Promise.resolve(K.answer(q)), new Promise(r => setTimeout(r, 15000))]); try { await K.after?.(n0 + 1, Date.now()); } catch { } await new Promise(r => setTimeout(r, 400));
      return K.st.msgs.slice(n0 + 1).filter(m => m.r === "a").map(m => (m.h || m.t || "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).join(" ¦ "); }, q);
    const okW = want.test(txt), okN = !not || !not.test(txt), ok = okW && okN && txt.length > 0; if (!ok) fail++;
    out.push(`${ok ? "✓" : "✗"} ${q} → ${txt.slice(0, DUMP ? 220 : 120)}`);
  }
  console.log(out.join("\n")); console.log(`\n${CASES.length - fail}/${CASES.length} geçti` + (err.length ? `\nJS hataları: ${err.slice(0, 5).join(" | ")}` : ""));
  await b.close(); process.exit(fail || err.length ? 1 : 0);
})();
