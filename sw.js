/* Quantico service worker: uygulama kabuğunu önbelleğe alır (çevrimdışı açılış),
   günlük veriyi önce ağdan dener, dış API'lere dokunmaz. */
const VERSION = "pa-v1117";
const SHELL = ["./", "index.html", "version.json", "manifest.webmanifest", "assets/screen.js", "assets/boot.js", "assets/tasarruf.js", "assets/core.js", "assets/translate.js", "assets/i18n.js", "assets/mode.js", "assets/ui.js", "assets/titlecase.js", "assets/coinicon.js", "assets/pfcharts.js", "assets/logic.js", "assets/views1.js", "assets/views2.js", "assets/live.js", "assets/flows.js", "assets/strategy.js", "assets/optlive.js", "assets/search.js", "assets/efe.js", "assets/ratios.js", "assets/compare.js", "assets/sectors.js", "assets/altin.js", "assets/cexflow.js", "assets/gncq.js", "icons/brand/dugum.svg", "icons/brand/zemin-aksam.svg", "icons/brand/zemin-saat.svg", "icons/brand/borsa.svg", "assets/livedata.js", "assets/watch.js", "icons/brand/metric.svg", "icons/brand/risex.svg", "icons/brand/wc.svg", "assets/wc.js", "assets/risex.js", "assets/chains.js", "assets/pro.js", "assets/realized.js", "assets/liqmap.js", "assets/aggtape.js", "assets/transfers.js", "assets/metric.js", "assets/livechart.js", "assets/optdeep.js", "assets/deeponchain.js", "assets/deepwhales.js", "assets/deepderivs.js", "assets/livederivs.js", "assets/livemkt.js", "assets/hype.js", "assets/var.js", "assets/rialto.js", "assets/radar.js", "assets/perpecon.js", "assets/lighter.js", "assets/spx.js", "assets/newsfeed.js", "assets/localagent.js", "assets/spx2.js", "assets/spx3.js", "assets/spx4.js", "assets/social.js", "assets/agents.js", "assets/vendor/anthropic-sdk-1.6.0.mjs", "assets/hltrade.js", "assets/hlaccount.js", "assets/hlhist.js", "assets/terminal.js", "assets/autobot.js", "assets/claudebot.js", "assets/quick.js", "assets/panelkat.js", "assets/paneldizi.js", "assets/levels.js", "assets/asset.js", "assets/sondakika.js", "assets/bistlive.js", "assets/ozel.js", "assets/app.js", "assets/backup.js", "assets/hafiza.js", "assets/privload.js", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/favicon-64.png", "icons/cyk-md.png", "icons/cyk-mnk.png", "icons/q-turkuaz.svg", "icons/q-turkuaz-sade.svg", "icons/q-indigo.svg", "icons/q-indigo-sade.svg", "icons/q-eski.png", "manifest-q-indigo.webmanifest", "manifest-q-indigo-sade.webmanifest", "manifest-q-turkuaz.webmanifest", "manifest-q-turkuaz-sade.webmanifest", "manifest-q-eski.webmanifest"];
/* v444: kişisel dosyalar açık depoda yalnızca şifreli (assets/priv/*.bin). İçerik anahtarı yalnızca özel anahtarın bulunduğu cihazda IndexedDB'dedir; yoksa 404. */
const PRIV = /\/(assets\/(?:cyra\w*|v\w+agent)\.js|icons\/brand\/(?:cyra[^/]*|v[^/]*|cyra\/[^/]+))$/;
const pIdb = () => new Promise((res, rej) => { const r = indexedDB.open("pa-priv", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
// Share the connection only across overlapping reads. Never cache a key or a transaction.
let openingDB, activeReads = 0;
async function pRead(name) {
  activeReads++;
  const pending = openingDB ||= pIdb();
  let db;
  try {
    db = await pending;
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("kv"), q = tx.objectStore("kv").get(name);
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve(q.result || null);
    });
  } finally {
    if (--activeReads === 0) { openingDB = null; db?.close(); }
  }
}
const pKey = async () => (await pRead("k"))?.key;
const shellPaths = new Set(SHELL.map(path=>new URL(path,self.registration.scope).pathname));
const pType = p => /\.js$/.test(p) ? "text/javascript; charset=utf-8" : /\.png$/.test(p) ? "image/png" : /\.svg$/.test(p) ? "image/svg+xml" : "image/jpeg";
// Only encrypted bytes are shared. Every request still obtains its own key.
const pendingPrivate = new Map();
// Keep replaceable ciphertext separate from offline scripts and user data.
// At most 1500 small photos (<=128 KiB, usually ~25 KiB) and 500 large photos (<=512 KiB).
// Survives app releases. Raise the number only when the bytes of existing photos change.
const PHOTOS = "pa-foto1";
const photoQueues = new Map();
// Each size bucket has one writer. A reset or overwrite only frees extra slots.
// Recount on first use, at the boundary and after failed storage operations.
const freePhotoSlots = new Map();
function storePhoto(cache, url, raw) {
  const limit = raw.byteLength <= 131072 ? 1500 : 500;
  if (raw.byteLength > 524288) return;
  const previous = photoQueues.get(limit) || Promise.resolve();
  const next = previous.then(async () => {
    let free = freePhotoSlots.get(limit) || 0;
    if (!free) {
      const keys = await cache.keys();
      free = limit - keys.length;
      if (free <= 0) {
        await Promise.all(keys.slice(0, 12 - free).map(k => cache.delete(k)));
        free = 12;
      }
    }
    await cache.put(url, new Response(raw));
    freePhotoSlots.set(limit, free - 1);
  }).catch(() => freePhotoSlots.delete(limit));
  photoQueues.set(limit, next);
  return next;
}
async function photoBytes(bu) {
  const [small, large] = await Promise.all(["-thumb", "-photo"].map(
    suffix => caches.open(PHOTOS + suffix).catch(() => null)
  ));
  const hit = await small?.match(bu).catch(()=>null) || await large?.match(bu).catch(()=>null);
  if (hit) return hit.arrayBuffer();
  const response = await fetch(bu, {cache:"no-store"});
  if (!response.ok) throw Error("photo unavailable");
  const raw = await response.arrayBuffer();
  const cache = raw.byteLength <= 131072 ? small : large;
  if (cache) storePhoto(cache, bu, raw);   // the picture does not wait for the disk
  return raw;
}
/* v1043: güncellemede içeriği değişmeyen modül yeniden inmez. assets/priv/liste.json {v, h: {dosya: SHA-256 ilk 16 hane}};
   yalnızca istenen sürümle aynı numarayı taşıyorsa kullanılır (liste yenilenmemişse her şey ağdan iner), eldeki baytların özeti tutmalı. */
let privList = null;
async function degismeyen(bu, cache) {
  const u = new URL(bu), v = u.searchParams.get("v"); if (!v) return null;
  if (privList?.v !== v) privList = { v, h: fetch(new URL("assets/priv/liste.json?v=" + v, self.registration.scope).href, { cache: "no-cache" }).then(r => r.ok ? r.json() : null).then(j => String(j?.v) === v ? j.h : null).catch(() => null) };
  const want = (await privList.h)?.[u.pathname.split("/").pop()]; if (!want) return null;
  for (const name of await caches.keys()) { if (!/^pa-v\d+$/.test(name)) continue;
    for (const hit of await (await caches.open(name)).matchAll(bu, { ignoreSearch: true })) { const raw = await hit.arrayBuffer();
      const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", raw))].slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
      if (h === want) { await cache?.put(bu, new Response(raw)).catch(() => {}); return raw; } } }
  return null;
}
function encryptedAsset(bu, cacheFirst, photo) {
  if (pendingPrivate.has(bu)) return pendingPrivate.get(bu);
  const job = (async () => {
    if (photo) return photoBytes(bu);
    const cache = await caches.open(VERSION).catch(() => null);
    const hit = cacheFirst && await cache?.match(bu);
    if (hit) return hit.arrayBuffer();
    if (cacheFirst) { const old = await degismeyen(bu, cache).catch(() => null); if (old) return old; }
    let response;
    try { response = await fetch(bu, {cache:"no-cache"}); } catch {}
    if (!response?.ok) {
      const fallback = await cache?.match(bu, {ignoreSearch:true});
      if (!fallback) throw Error("asset unavailable");
      return fallback.arrayBuffer();
    }
    const copy = cache && response.clone();
    const raw = await response.arrayBuffer();
    if (copy) await cache.put(bu, copy).catch(() => {});
    return raw;
  })().finally(() => pendingPrivate.delete(bu));
  pendingPrivate.set(bu, job);
  return job;
}
/* v993: en büyük albüm grubunun orta boyu sitede tutulmaz (yer açmak için); yerine 1024×1536 büyük kare gösterilir (albüm daha net). Büyüğü yoksa eski adres denenir. */
const ORTA = /^(icons\/brand\/cyra\/ge783_\d+)(?:m|sq)\.jpg$/;
async function priv(req, url, rel, asil) {
  rel = rel.replace(/^(icons\/brand\/cyra\/)[er]9(\d{4})((?:m|sq|t)?\.jpg)$/, (x, a, n, z) => a + "ge783_" + Number(n) + z);   /* takma numara: aynı kare, kopya dosya yok */
  const om = !asil && ORTA.exec(rel);
  if (om) { const r = await priv(req, url, om[1] + ".jpg", 1); return r.ok ? r : priv(req, url, rel, 1); }
  try {
    rel = rel.replace(/^(icons\/brand\/cyra\/.+\d)sq\.jpg$/, "$1m.jpg");   /* v942: 341×512 boyu kaldırıldı, bir büyüğü gösterilir */
    const key = await pKey(); if (!key) throw 0;
    const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("cyrapriv|" + rel)))].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 24);
    const bu = new URL("assets/priv/" + h + ".bin" + url.search, self.registration.scope).href;
    // Image URLs usually have no query. VERSION already scopes their cache.
    const buf = new Uint8Array(await encryptedAsset(bu, !!url.search, rel.startsWith("icons/")));
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.subarray(0, 12), additionalData: new TextEncoder().encode(rel) }, key, buf.subarray(12));
    const body = await new Response(new Blob([pt]).stream().pipeThrough(new DecompressionStream("gzip"))).blob();
    const b4 = new Uint8Array(await body.slice(0, 12).arrayBuffer()), webp = b4[0] === 82 && b4[8] === 87 && b4[9] === 69 && b4[10] === 66;   /* RIFF…WEBP: büyük görseller WebP olarak saklanır, adres .jpg kalır */
    return new Response(body, { headers: { "Content-Type": webp ? "image/webp" : pType(rel), "Cache-Control": "no-store" } });
  } catch { return new Response("", { status: 404, headers: {"Cache-Control":"no-store"} }); }
}

/* v468: kullanıcının eklediği fotoğraflar: yalnızca bu cihazdaki IndexedDB'den */
async function cyx(id) {
  if (!await pKey()) return new Response("", {status:404});
  try { const d = await new Promise((res, rej) => { const r = indexedDB.open("pa-cyra-img", 1); r.onupgradeneeded = () => r.result.createObjectStore("i"); r.onerror = () => rej(r.error);
      r.onsuccess = () => { try { const q = r.result.transaction("i").objectStore("i").get("av-" + id); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch { res(null); } }; });
    const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(d || ""); if (!m) throw 0;
    const b = atob(m[2]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return new Response(u, { headers: { "Content-Type": m[1], "Cache-Control": "no-store" } });
  } catch { const rel = "icons/brand/cyra/r13m.jpg", fu = new URL(rel, self.registration.scope); return priv(new Request(fu.href), fu, rel); }
}

/* v1011: zayıf bağlantı. Ağ ms içinde cevap vermezse telefondaki kopya verilir; ağ isteği arkada sürer ve kopyayı yeniler. Kopya yoksa ağ beklenir. */
const agYaDaKopya = (e, net, ms, kopya) => { e.waitUntil(net.catch(() => {})); return new Promise(ok => {
  const t = setTimeout(() => kopya().then(m => m && ok(m)).catch(() => {}), ms);
  net.then(x => { clearTimeout(t); ok(x); }, () => { clearTimeout(t); kopya().catch(() => null).then(m => ok(m || Response.error())); }); }); };
const sakla = (r, k) => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(k, c)).catch(() => {}); } return r; };
/* açık dosya: sürüm numaralı adresten iner, yalın adresle saklanır (sayfa ?v=N isteyince aynı kopya verilir, ikinci kez inmez).
   liste.json "s" özetine göre içeriği değişmeyen dosya eski önbellekten taşınır; liste bu sürümün değilse hepsi iner. */
const acikList = {};
const ayniKopya = async (key, v) => {
  const path = key.slice(self.registration.scope.length) || "./";
  acikList[v] ||= fetch(new URL("assets/priv/liste.json?v=" + v, self.registration.scope).href, { cache: "no-cache" }).then(r => r.ok ? r.json() : null).then(j => String(j?.v) === v && j.s || {}).catch(() => { delete acikList[v]; return {}; });
  const want = (await acikList[v])[path]; if (!want) return null;
  for (const name of await caches.keys()) { if (!/^pa-v\d+$/.test(name)) continue;
    const hit = await (await caches.open(name)).match(key).catch(() => null); if (!hit) continue; const raw = await hit.clone().arrayBuffer();
    const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", raw))].slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
    if (h === want) return hit; }
  return null;
};
const kabukKoy = async (c, path) => {
  const v = VERSION.slice(4), key = new URL(path, self.registration.scope).href;
  const eski = await ayniKopya(key, v).catch(() => null); if (eski) { await c.put(key, eski); return; }
  const r = await fetch(key + "?v=" + v, { cache: "reload" }); if (!r.ok) throw Error("kabuk " + r.status); await c.put(key, r);
};
/* v1043: İLK kurulumda yalnızca açılış sayfası beklenir (eskiden 100+ dosya inene kadar yardımcılar başlamıyordu), gerisi doldur() ile arkadan iner.
   Güncellemede eskisi gibi hepsi inmeden yeni sürüm devreye girmez. */
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => Promise.all((self.registration.active ? SHELL : SHELL.slice(0, 4)).map(p => kabukKoy(c, p)))).then(() => self.skipWaiting())); });
let dolu = null;
const doldur = () => dolu ||= (async () => { await new Promise(r => setTimeout(r, 4000)); const c = await caches.open(VERSION);
  const q = []; for (const p of SHELL) if (!await c.match(new URL(p, self.registration.scope).href)) q.push(p);
  const is = async () => { for (let p; (p = q.shift());) { await kabukKoy(c, p); } };
  await Promise.all([is(), is(), is()]); })().catch(() => { dolu = null; });
/* eski önbellek silinmeden önce, yeni sürüm adresiyle (?v=) zaten inmiş ya da içeriği aynı kalan şifreli modüller yeni önbelleğe taşınır */
async function tasi(old) { const v = VERSION.slice(4), nw = await caches.open(VERSION), c = await caches.open(old);
  for (const r of await c.keys()) { const u = new URL(r.url); if (!u.pathname.includes("/assets/priv/")) continue;
    if (u.searchParams.get("v") === v) { if (!await nw.match(r)) { const x = await c.match(r); if (x) await nw.put(r, x); } }
    else { u.search = "?v=" + v; if (!await nw.match(u.href) && !await c.match(u.href)) await degismeyen(u.href, nw).catch(() => null); } } }
self.addEventListener("activate", e => { e.waitUntil((async () => { const ks = await caches.keys(), eski = ks.filter(k => /^pa-v\d+(-(thumb|photo))?$/.test(k) && parseInt(k.slice(4), 10) < Number(VERSION.slice(4)) || /^pa-v\d+-(thumb|photo)$/.test(k) || /^pa-foto\d+-/.test(k) && !k.startsWith(PHOTOS + "-"));
  for (const k of eski) if (/^pa-v\d+$/.test(k)) await tasi(k).catch(() => {});
  await Promise.all(eski.map(k => caches.delete(k))); await self.clients.claim(); })()); });
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  /* v457: Paylaş menüsünden görsel (ör. ChatGPT'de üretilen) → yalnızca bu cihazdaki önbelleğe, sonra uygulama açılır */
  if (e.request.method === "POST" && url.origin === location.origin && url.searchParams.has("share-target")) { e.respondWith((async () => {
    const q = new URLSearchParams(); let n = 0;
    try { const fd = await e.request.formData(); for (const k of ["cyt", "cyx", "cyu"]) { const v = fd.get(k); if (v) q.set(k, String(v).slice(0, 2000)); }
      const c = await caches.open("pa-share"); for (const k of await c.keys()) await c.delete(k);
      for (const f of fd.getAll("cyf").slice(0, 10)) { if (f && /^image\//.test(f.type || "")) await c.put(`./__share/${n++}`, new Response(f, { headers: { "Content-Type": f.type, "X-Name": encodeURIComponent(f.name || "gorsel") } })); }
    } catch { }
    if (n) q.set("cyimg", String(n));
    return Response.redirect("./?" + q.toString() + "#panel", 303); })()); return; }
  if (!dolu) e.waitUntil(doldur());
  if (e.request.method !== "GET" || url.origin !== location.origin) return;           // dış API'ler: doğrudan ağ
  if (url.pathname.endsWith("/version.json")) {
    e.respondWith(fetch(e.request).catch(() => caches.match("version.json")));
    return;
  }
  // The installed shell already contains the unversioned copy for this release.
  if (url.search === "?v=" + VERSION.slice(4) && shellPaths.has(url.pathname)) {
    e.respondWith(caches.open(VERSION).then(async c => (await c.match(url.origin+url.pathname)) || fetch(e.request)));
    return;
  }
  const cx = url.pathname.match(/\/__cyx\/(x\d+-\d+t?)\.jpg$/);
  if (cx) { e.respondWith(cyx(cx[1])); return; }
  const pm = url.pathname.match(PRIV);
  if (pm) { e.respondWith(priv(e.request, url, pm[1])); return; }                     // şifreli dosyadan çöz (yalnızca anahtarlı cihaz)
  if (url.pathname.includes("/data/")) {                                               // günlük veri: önce ağ, sonra önbellek
    /* sunucuyla doğrula (değişmediyse 304, yeniden inmez); çevrimdışı yedek sorgu parametresiz tek kayıt (eskiden ?t= ile her 10 dk yeni kayıt birikiyordu) */
    const key = url.origin + url.pathname;
    e.respondWith(agYaDaKopya(e, fetch(e.request.url, { cache: "no-cache" }).then(r => sakla(r, key)), 4000, () => caches.match(key, { ignoreSearch: true })));
    return;
  }
  /* yeni sürümün sayfası, eski service worker hâlâ iş başındayken açılırsa: içeriği değişmeyen dosya yine telefondan verilir */
  if (/^\?v=\d+$/.test(url.search) && shellPaths.has(url.pathname)) {
    e.respondWith(ayniKopya(url.origin + url.pathname, url.search.slice(3)).catch(() => null).then(m => m || fetch(e.request)));
    return;
  }
  /* sürüm numaralı dosyalar (?v=N): adres her sürümde değiştiği için önce önbellek (her açılışta 60+ doğrulama isteği gitmez) */
  if (/[?&]v=\d+/.test(url.search) && /\/(assets|icons)\//.test(url.pathname)) {
    e.respondWith(caches.open(VERSION).then(x => x.match(e.request).then(m => m || fetch(e.request).then(r => { if (r.ok) x.put(e.request, r.clone()); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })))));
    return;
  }
  /* cihazda yazı okuyucu (~6 MB): bir kez iner, sürüm değişince yeniden inmez; dosyalar değişirse ad (pa-ocr1) artırılır */
  if (/\/assets\/vendor\/ocr\//.test(url.pathname)) {
    e.respondWith(caches.open("pa-ocr1").then(x => x.match(e.request, { ignoreSearch: true }).then(m => m || fetch(e.request).then(r => { if (r.ok) x.put(e.request, r.clone()).catch(() => {}); return r; }))));
    return;
  }
  /* cihazda görüntü tanıma (~10 MB, yalnız görsel gelince iner): aynı kural; dosyalar değişirse ad (pa-gor1) artırılır */
  if (/\/assets\/vendor\/gor\//.test(url.pathname)) {
    e.respondWith(caches.open("pa-gor1").then(x => x.match(e.request, { ignoreSearch: true }).then(m => m || fetch(e.request).then(r => { if (r.ok) x.put(e.request, r.clone()).catch(() => {}); return r; }))));
    return;
  }
  if (url.search) {
    e.respondWith(agYaDaKopya(e, fetch(e.request), e.request.mode === "navigate" ? 2500 : 15000, async () => (await caches.match(e.request,{ignoreSearch:true})) || (e.request.mode==="navigate" ? caches.match("index.html") : null)));
    return;
  }
  /* kabuk: her seferinde sunucuyla doğrula (eski sürüm kalmasın); 2,5 sn'de cevap yoksa telefondaki kopya */
  e.respondWith(agYaDaKopya(e, fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }).then(r => sakla(r, e.request)), 2500, () => caches.match(e.request, { ignoreSearch: true }).then(m => m || (e.request.mode === "navigate" ? caches.match("index.html") : null))));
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
