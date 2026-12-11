/* Quantico açılış: tema/renk ilk boyamadan önce + güvenlik (başka sitenin çerçevesi içinde çalışmayı reddet, javascript: bağlantılarını engelle) */
"use strict";
/* Tüm tarih/saat gösterimleri Türkiye saati (UTC+3, kullanıcı isteği v362): saat dilimi belirtilmemiş her toLocale*String çağrısı Europe/Istanbul kullanır */
/* Türkiye saati (UTC+3) ISO metni: elle dilimlenen saat gösterimleri için (yaz saati yok) */
window.trIso = function (t) { var d = t == null ? new Date() : new Date(t); return new Date(d.getTime() + 108e5).toISOString(); };
(function () { var D = Intl.DateTimeFormat, C = new Map();
  /* biçimlendiriciler önbellekte: her çağrıda yeni Intl.DateTimeFormat kurmak telefonda pahalı (canlı tablolar) */
  var TF = ["hour", "minute", "second", "dayPeriod", "fractionalSecondDigits", "timeStyle"], DF = ["weekday", "year", "month", "day", "dateStyle", "era"];
  var has = function (x, ks) { for (var i = 0; i < ks.length; i++) if (x[ks[i]] !== undefined) return true; return false; };
  [["toLocaleString", 3], ["toLocaleDateString", 1], ["toLocaleTimeString", 2]].forEach(function (a) { var n = a[0], need = a[1], o = Date.prototype[n];
    Date.prototype[n] = function (loc, opt) { var t = this.getTime(); var x = Object.assign({}, opt || {}); if (!x.timeZone) x.timeZone = "Europe/Istanbul";
      if (t !== t) return o.call(this, loc, x);
      var k; try { k = n + "|" + (Array.isArray(loc) ? loc.join(",") : loc || "") + "|" + JSON.stringify(x); } catch (e) { return o.call(this, loc, x); }
      var f = C.get(k);
      if (!f) { var y = Object.assign({}, x), d = has(y, DF), tm = has(y, TF);
        if (need === 1 && !d && !(y.timeStyle)) { y.year = "numeric"; y.month = "numeric"; y.day = "numeric"; }
        else if (need === 2 && !tm && !(y.dateStyle)) { y.hour = "numeric"; y.minute = "numeric"; y.second = "numeric"; }
        else if (need === 3 && !d && !tm) { y.year = "numeric"; y.month = "numeric"; y.day = "numeric"; y.hour = "numeric"; y.minute = "numeric"; y.second = "numeric"; }
        try { f = new D(loc, y); } catch (e) { return o.call(this, loc, x); } if (C.size > 200) C.clear(); C.set(k, f); }
      return f.format(t); }; }); var W = function (loc, opt) { var x = Object.assign({}, opt || {}); if (!x.timeZone) x.timeZone = "Europe/Istanbul"; return new D(loc, x); };
  W.prototype = D.prototype; W.supportedLocalesOf = D.supportedLocalesOf; try { Intl.DateTimeFormat = W; } catch (e) { } })();
if (window.top !== window.self) { document.documentElement.style.display = "none"; try { window.top.location = window.self.location.href; } catch (e) { } }
try{var _s=JSON.parse(localStorage.getItem("portfoy-asistani-v2")||"{}").settings||{};if(_s.theme)document.documentElement.dataset.theme=_s.theme;if(_s.accent)document.documentElement.dataset.accent=_s.accent;/* seçilen uygulama simgesi: ana ekran tanımı ve iPhone simgesi en baştan doğru olsun (yalnızca bilinen adlar) */if(/^q-(indigo|turkuaz)(-sade)?$|^q-eski$|^cyb(-tq|-bz|-mor|-md|-zm)?$/.test(_s.logo||"")){var _m=document.querySelector('link[rel="manifest"]');if(_m)_m.href="manifest-"+_s.logo+".webmanifest";var _a=document.querySelector('link[rel="apple-touch-icon"]');if(_a)_a.href="icons/"+_s.logo+"-apple.png";}}catch(e){}
document.addEventListener("click", function (e) { var a = e.target && e.target.closest && e.target.closest("a[href]"); if (!a) return;
  var h = (a.getAttribute("href") || "").trim().toLowerCase(); if (/^(javascript|data|vbscript):/.test(h)) { e.preventDefault(); e.stopPropagation(); } }, true);
/* Hyperliquid herkese açık okuma sorguları paylaşılır: aynı sorgu (ör. metaAndAssetCtxs, ~70 KB) birkaç modülden
   art arda istendiğinde 3 sn içinde tek istek gider, yanıtın kopyası herkese verilir. Emir/imza uçları (exchange) etkilenmez. */
(function () { var of = window.fetch; if (!of) return; var C = new Map();
  /* Hyperliquid salt-okuma: yalnızca AYNI ANDA uçuşta olan aynı istek tekilleşir (önbellek yok: fiyat bayatlamaz) */
  var RE = /^\{"type":"(metaAndAssetCtxs|spotMetaAndAssetCtxs|meta|spotMeta|perpDexs)"(,"dex":"[^"]*")?\}$/;
  window.fetch = function (u, o) {
    if (o && o.method === "POST" && !o.signal && typeof u === "string" && u.indexOf("https://api.hyperliquid.xyz/info") === 0 && typeof o.body === "string" && RE.test(o.body)) {
      var k = o.body, c = C.get(k); if (c) return c.then(function (r) { return r.clone(); });
      var p = of.call(window, u, o); C.set(k, p);
      p.then(function () { C.delete(k); }, function () { C.delete(k); });
      return p.then(function (r) { return r.clone(); });
    }
    return of.apply(window, arguments); }; })();
