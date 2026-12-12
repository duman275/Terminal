/* Quantico service worker: uygulama kabuğunu önbelleğe alır (çevrimdışı açılış),
   günlük veriyi önce ağdan dener, dış API'lere dokunmaz. */
const VERSION = "pa-v433";
const SHELL = ["./", "index.html", "version.json", "manifest.webmanifest", "assets/boot.js", "assets/core.js", "assets/translate.js", "assets/i18n.js", "assets/mode.js", "assets/ui.js", "assets/titlecase.js", "assets/coinicon.js", "assets/pfcharts.js", "assets/logic.js", "assets/views1.js", "assets/views2.js", "assets/live.js", "assets/flows.js", "assets/strategy.js", "assets/optlive.js", "assets/search.js", "assets/efe.js", "assets/ratios.js", "assets/compare.js", "assets/sectors.js", "assets/altin.js", "assets/cexflow.js", "assets/gncq.js", "icons/brand/borsa.svg", "assets/livedata.js", "assets/watch.js", "icons/brand/metric.svg", "icons/brand/risex.svg", "icons/brand/wc.svg", "assets/wc.js", "assets/risex.js", "assets/chains.js", "assets/pro.js", "assets/realized.js", "assets/liqmap.js", "assets/aggtape.js", "assets/transfers.js", "assets/metric.js", "assets/livechart.js", "assets/optdeep.js", "assets/deeponchain.js", "assets/deepwhales.js", "assets/deepderivs.js", "assets/livederivs.js", "assets/livemkt.js", "assets/hype.js", "assets/var.js", "assets/rialto.js", "assets/radar.js", "assets/cyratab.js", "assets/cyracoin.js", "assets/cyratrend.js", "assets/perpecon.js", "assets/lighter.js", "assets/spx.js", "assets/newsfeed.js", "assets/localagent.js", "assets/spx2.js", "assets/spx3.js", "assets/spx4.js", "assets/social.js", "assets/agents.js", "assets/vendor/anthropic-sdk-1.6.0.mjs", "assets/hltrade.js", "assets/hlaccount.js", "assets/hlhist.js", "assets/terminal.js", "assets/autobot.js", "assets/claudebot.js", "assets/quick.js", "assets/levels.js", "assets/asset.js", "assets/sondakika.js", "assets/bistlive.js", "assets/ozel.js", "assets/app.js", "assets/backup.js", "assets/cyra.js", "assets/cyrabrief.js", "assets/cyraplus.js", "assets/cyramind.js", "assets/cyraagent.js", "assets/cyralive.js", "assets/cyraworld.js", "assets/cyrahava.js", "assets/cyrapf.js", "assets/cyramusic.js", "assets/cyraspot.js", "assets/cyraradio.js", "assets/cyrakafa.js", "assets/cyrabg.js", "assets/cyrasense.js", "assets/cyraoracle.js", "assets/cyramem.js", "assets/cyrapro.js", "assets/cyraplan.js", "assets/cyrasafe.js", "assets/cyravega.js", "assets/vegaagent.js", "assets/cyraduo.js", "assets/cyrafikir.js", "assets/cyranobet.js", "assets/cyrazincir.js", "assets/cyrafisilti.js", "assets/cyraws.js", "assets/cyrascan.js", "assets/cyragrow.js", "assets/cyrakredi.js", "icons/brand/cyra-3.jpg", "icons/brand/cyra-3hd.jpg",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/favicon-64.png", "icons/cyb.png", "icons/cyb-tq.png", "icons/cyb-bz.png", "icons/cyb-mor.png", "icons/cyb-md.png", "icons/cyb-zm.png", "icons/cyb-apple.png", "manifest-cyb.webmanifest", "icons/q-turkuaz.svg", "icons/q-turkuaz-sade.svg", "icons/q-indigo.svg", "icons/q-indigo-sade.svg", "icons/q-eski.png", "manifest-q-indigo.webmanifest", "manifest-q-indigo-sade.webmanifest", "manifest-q-turkuaz.webmanifest", "manifest-q-turkuaz-sade.webmanifest", "manifest-q-eski.webmanifest"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;           // dış API'ler: doğrudan ağ
  if (url.pathname.includes("/data/")) {                                               // günlük veri: önce ağ, sonra önbellek
    /* sunucuyla doğrula (değişmediyse 304, yeniden inmez); çevrimdışı yedek sorgu parametresiz tek kayıt (eskiden ?t= ile her 10 dk yeni kayıt birikiyordu) */
    const key = url.origin + url.pathname;
    e.respondWith(fetch(e.request.url, { cache: "no-cache" }).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(key, c)); } return r; }).catch(() => caches.match(key, { ignoreSearch: true })));
    return;
  }
  /* sürüm numaralı dosyalar (?v=N): adres her sürümde değiştiği için önce önbellek (her açılışta 60+ doğrulama isteği gitmez) */
  if (/[?&]v=\d+/.test(url.search) && /\/(assets|icons)\//.test(url.pathname)) {
    e.respondWith(caches.open(VERSION).then(x => x.match(e.request).then(m => m || fetch(e.request).then(r => { if (r.ok) x.put(e.request, r.clone()); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })))));
    return;
  }
  e.respondWith(fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return r; })   // kabuk: her seferinde sunucuyla doğrula (eski sürüm kalmasın)
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(m => m || caches.match("index.html"))));
});

/* Bildirime dokununca uygulamayı aç / öne getir */
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = e.notification.data?.url || "./#canli";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    for (const c of cs) { if ("focus" in c) { c.navigate?.(url); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
