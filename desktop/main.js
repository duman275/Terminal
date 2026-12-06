/* Cybernetic masaüstü (Windows / macOS / Linux)
   Yayındaki Cybernetic'yu (GitHub Pages) kendi penceresinde açan güvenli bir kabuk.
   - Uygulama kodu her açılışta siteden gelir: güncellemeler otomatik, ayrı kurulum gerekmez.
   - Kişisel veriler (varlıklar, cüzdanlar, işlem anahtarı) yalnızca bu bilgisayarda, uygulamanın kendi
     profilinde (localStorage / IndexedDB) durur; depoya, sunucuya ya da başka bir yere gönderilmez.
   - Sayfa Node.js'e erişemez (contextIsolation + sandbox, preload yok); yalnızca Cybernetic adresinde gezinebilir,
     dış bağlantılar sistem tarayıcısında açılır, kamera/mikrofon/konum gibi izinler kapalıdır. */
"use strict";
const { app, BrowserWindow, shell, session, Menu, dialog, Tray, nativeImage, powerSaveBlocker } = require("electron");
const path = require("path");
const fs = require("fs");

const APP_URL = "https://duman275.github.io/Terminal/";
const ORIGIN = new URL(APP_URL).origin;
const BASE = new URL(APP_URL).pathname; // "/Terminal/"
const PARTITION = "persist:quantico";

/* Sayfa yalnızca Cybernetic'nun kendi adresinde kalabilir */
const isApp = u => { try { const x = new URL(u); return x.origin === ORIGIN && (x.pathname === BASE.slice(0, -1) || x.pathname.startsWith(BASE)); } catch { return false; } };
/* Dışarıya yalnızca https bağlantıları açılır (javascript:, file:, özel şemalar engellenir) */
const openOut = u => { try { if (new URL(u).protocol === "https:") shell.openExternal(u); } catch { } };

/* pencere boyutunu hatırla (yalnızca boyut ve konum) */
const stFile = () => path.join(app.getPath("userData"), "pencere.json");
const readSt = () => { try { return JSON.parse(fs.readFileSync(stFile(), "utf8")); } catch { return { width: 1440, height: 900 }; } };
const saveSt = w => { try { if (!w.isMinimized() && !w.isMaximized()) fs.writeFileSync(stFile(), JSON.stringify(w.getBounds())); } catch { } };

let win = null, tray = null, quitting = false, noted = false;
const show = () => { if (!win) return create(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); };
function trayNote() { if (noted) return; noted = true; try { tray.displayBalloon?.({ title: "Cybernetic", content: "Arka planda çalışmaya devam ediyor (otomatik bot). Tamamen kapatmak için tepsi simgesi → Çık." }); } catch { } }
function makeTray() {
  try { const img = nativeImage.createFromPath(path.join(__dirname, "build", "icon.png")).resize({ width: 16, height: 16 });
    tray = new Tray(img); tray.setToolTip("Cybernetic (arka planda çalışıyor)");
    tray.setContextMenu(Menu.buildFromTemplate([{ label: "Cybernetic'yu göster", click: show }, { type: "separator" }, { label: "Çık", click: () => { quitting = true; app.quit(); } }]));
    tray.on("click", show);
  } catch { tray = null; }
}
function create() {
  const st = readSt();
  win = new BrowserWindow({
    ...st, minWidth: 380, minHeight: 600, show: false, backgroundColor: "#0b0f14", title: "Cybernetic", autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      partition: PARTITION, contextIsolation: true, sandbox: true, nodeIntegration: false, nodeIntegrationInSubFrames: false,
      webSecurity: true, allowRunningInsecureContent: false, webviewTag: false, spellcheck: false, devTools: !app.isPackaged,
      backgroundThrottling: false, // küçültülmüş/gizli pencerede de zamanlayıcılar (otomatik bot) yavaşlamasın
    },
  });
  win.once("ready-to-show", () => win.show());
  win.on("close", e => { saveSt(win); if (!quitting && tray) { e.preventDefault(); win.hide(); trayNote(); } }); // kapatınca tepsiye: bot arka planda çalışır
  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => { if (isApp(url)) wc.loadURL(url); else openOut(url); return { action: "deny" }; });
  wc.on("will-navigate", (e, url) => { if (!isApp(url)) { e.preventDefault(); openOut(url); } });
  wc.on("will-redirect", (e, url) => { if (!isApp(url)) { e.preventDefault(); } });
  wc.on("will-attach-webview", e => e.preventDefault());
  wc.on("did-fail-load", (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return; // -3: iptal (yönlendirme), hata değil
    wc.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(`<!doctype html><meta charset="utf-8"><title>Cybernetic</title>
      <body style="font:15px system-ui;background:#0b0f14;color:#e5e7eb;display:grid;place-items:center;height:100vh;margin:0">
      <div style="max-width:420px;text-align:center"><h2>Bağlantı yok</h2><p>Cybernetic'ya ulaşılamadı (${String(desc).replace(/[<>&"]/g, "")}).
      İnternet bağlantını kontrol et; uygulama yeniden bağlanınca kendini yeniler.</p></div>
      <script>setTimeout(()=>location.replace(${JSON.stringify(APP_URL)}),8000)</script></body>`));
  });
  wc.loadURL(APP_URL);
}

/* Tek pencere: ikinci kez açılırsa mevcut pencere öne gelir */
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", show);
  app.on("before-quit", () => { quitting = true; });
  app.whenReady().then(() => {
    const ses = session.fromPartition(PARTITION);
    /* izinler: yalnızca bildirim ve panoya yazma; kamera, mikrofon, konum, USB vb. kapalı */
    const ALLOW = new Set(["notifications", "clipboard-sanitized-write"]);
    ses.setPermissionRequestHandler((wc, perm, cb, details) => cb(ALLOW.has(perm) && isApp(details.requestingUrl || wc.getURL())));
    ses.setPermissionCheckHandler((wc, perm, origin) => ALLOW.has(perm) && origin === ORIGIN);
    /* indirmeler (ör. yedek dışa aktarma): kullanıcıya nereye kaydedileceği sorulur */
    ses.on("will-download", item => item.setSaveDialogOptions({ title: "Kaydet" }));
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform === "darwin" ? [{ role: "appMenu" }] : []),
      { label: "Düzen", submenu: [{ role: "undo", label: "Geri al" }, { role: "redo", label: "Yinele" }, { type: "separator" }, { role: "cut", label: "Kes" }, { role: "copy", label: "Kopyala" }, { role: "paste", label: "Yapıştır" }, { role: "selectAll", label: "Tümünü seç" }] },
      { label: "Görünüm", submenu: [{ role: "reload", label: "Yenile" }, { role: "forceReload", label: "Önbelleksiz yenile" }, { type: "separator" }, { role: "resetZoom", label: "Gerçek boyut" }, { role: "zoomIn", label: "Yakınlaştır" }, { role: "zoomOut", label: "Uzaklaştır" }, { type: "separator" }, { role: "togglefullscreen", label: "Tam ekran" }] },
      { label: "Yardım", submenu: [{ label: "Cybernetic hakkında", click: () => dialog.showMessageBox({ type: "info", title: "Cybernetic", message: "Cybernetic masaüstü " + app.getVersion(), detail: "Kişisel verilerin yalnızca bu bilgisayarda saklanır.\nUygulama içeriği: " + APP_URL }) }] },
    ]));
    create(); makeTray(); powerSaveBlocker.start("prevent-app-suspension"); // uyku dışında uygulama askıya alınmaz
    app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) create(); });
  });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
  /* başka hiçbir yerden yeni pencere/webview açılamaz */
  app.on("web-contents-created", (_e, c) => { c.on("will-attach-webview", e => e.preventDefault()); });
}
