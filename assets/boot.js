/* Quantico açılış: tema/renk ilk boyamadan önce + güvenlik (başka sitenin çerçevesi içinde çalışmayı reddet, javascript: bağlantılarını engelle) */
"use strict";
/* Tüm tarih/saat gösterimleri UTC: saat dilimi belirtilmemiş her toLocale*String çağrısı UTC kullanır */
(function () { ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"].forEach(function (n) { var o = Date.prototype[n];
  Date.prototype[n] = function (loc, opt) { var x = Object.assign({}, opt || {}); if (!x.timeZone) x.timeZone = "UTC"; return o.call(this, loc, x); }; });
  var D = Intl.DateTimeFormat; var W = function (loc, opt) { var x = Object.assign({}, opt || {}); if (!x.timeZone) x.timeZone = "UTC"; return new D(loc, x); };
  W.prototype = D.prototype; W.supportedLocalesOf = D.supportedLocalesOf; try { Intl.DateTimeFormat = W; } catch (e) { } })();
if (window.top !== window.self) { document.documentElement.style.display = "none"; try { window.top.location = window.self.location.href; } catch (e) { } }
try{var _s=JSON.parse(localStorage.getItem("portfoy-asistani-v2")||"{}").settings||{};if(_s.theme)document.documentElement.dataset.theme=_s.theme;if(_s.accent)document.documentElement.dataset.accent=_s.accent;/* seçilen uygulama simgesi: ana ekran tanımı ve iPhone simgesi en baştan doğru olsun (yalnızca bilinen adlar) */if(/^q-(indigo|turkuaz)(-sade)?$|^q-eski$/.test(_s.logo||"")){var _m=document.querySelector('link[rel="manifest"]');if(_m)_m.href="manifest-"+_s.logo+".webmanifest";var _a=document.querySelector('link[rel="apple-touch-icon"]');if(_a)_a.href="icons/"+_s.logo+"-apple.png";}}catch(e){}
document.addEventListener("click", function (e) { var a = e.target && e.target.closest && e.target.closest("a[href]"); if (!a) return;
  var h = (a.getAttribute("href") || "").trim().toLowerCase(); if (/^(javascript|data|vbscript):/.test(h)) { e.preventDefault(); e.stopPropagation(); } }, true);
