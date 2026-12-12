/* Cyra · verileri koruma (v382, yalnızca sahibin cihazında; PA.cyraSafe).
   Cyra'nın kodu kişisel veri içermez (herkese açık depoda durur, yeni kurulumda Cyra görünmez). Kişisel olan; konuşmalar, hafıza,
   arşiv, alarmlar, rutinler (pa-cyra, pa-cyra-arc, pa-cyra-mind) yalnızca bu cihazdadır. Bu modül onları üç katmanda korur:
   1) Kalıcı depolama: navigator.storage.persist() (tarayıcı yer açarken silmesin).
   2) Cihaz içi kopya: 10 dk'da bir (değiştiyse) IndexedDB "pa-cyra-safe"e son hal + 7 günlük; veriler kaybolursa "geri yükle" önerilir.
   3) Şifreli yedek: kullanıcının parolası (≥10 karakter) → PBKDF2-SHA256 310k + AES-GCM. Anahtar dışa çıkarılamaz CryptoKey olarak
      IndexedDB'de durur (parola saklanmaz). Dosya indirilebilir ve isteğe bağlı olarak kullanıcının GİZLİ (private) GitHub deposuna
      günde bir yüklenir (GitHub contents API; depo herkese açıksa YÜKLENMEZ). Jeton (yalnızca o depoya Contents okuma/yazma) yalnızca
      cihazda localStorage["pa-cyra-gh"] (şifreli tam yedeğe girmez). Geri yükleme parola ister. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K || !PA.isOwner?.()) return;
const esc = PA.esc, st = K.st;
const KEYS = ["pa-cyra", "pa-cyra-arc", "pa-cyra-mind"], GHK = "pa-cyra-gh", PATH = "cyra/yedek.json";
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u => { const a = new Uint8Array(u); let s = ""; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); };
const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const S = { db: null, persisted: null, last: null, lastUp: null, err: "" };
/* ---- IndexedDB ---- */
function db() { if (S.db) return S.db; S.db = new Promise((ok, no) => { const r = indexedDB.open("pa-cyra-safe", 1);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore("snap", { keyPath: "id" }); d.createObjectStore("kv") }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); return S.db; }
async function tx(store, mode, fn) { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(store, mode), s = t.objectStore(store), r = fn(s); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); }); }
const get = (store, k) => tx(store, "readonly", s => s.get(k)), put = (store, v, k) => tx(store, "readwrite", s => k == null ? s.put(v) : s.put(v, k)), del = (store, k) => tx(store, "readwrite", s => s.delete(k));
const all = store => tx(store, "readonly", s => s.getAll());
/* ---- anlık görüntü ---- */
function collect() { K.save?.(); const v = {}; for (const k of KEYS) { const x = localStorage.getItem(k); if (x != null) v[k] = x; } return v; }
const sig = v => { let h = 0; for (const k of KEYS) { const s = v[k] || ""; h = (h * 31 + s.length) >>> 0; for (let i = 0; i < s.length; i += 97) h = (h * 31 + s.charCodeAt(i)) >>> 0; } return h; };
const richness = v => { try { const c = JSON.parse(v["pa-cyra"] || "{}"); return (c.msgs?.length || 0) + (c.mem?.length || 0) * 3 + (c.name ? 20 : 0) + (v["pa-cyra-arc"] || "").length / 2000 + (c.grow?.moved || 0); } catch { return 0; } };
async function snap(force) { try { const v = collect(), h = sig(v), now = Date.now(); const L = await get("snap", "latest");
    if (!force && L && L.h === h) return; const day = new Date(now).toISOString().slice(0, 10);
    await put("snap", { id: "latest", t: now, h, v }); await put("snap", { id: "d-" + day, t: now, h, v });
    const ds = (await all("snap")).filter(x => x.id.startsWith("d-")).sort((a, b) => b.t - a.t); for (const x of ds.slice(7)) await del("snap", x.id);
    S.last = now; } catch (e) { S.err = "kopya: " + (e?.name || e); } }
async function snaps() { try { return (await all("snap")).sort((a, b) => b.t - a.t); } catch { return []; } }
async function restoreDeep(d) { try { return await (PA.cyraDeepIO?.load?.(d?.deep) || 0); } catch { return 0; } }
function restoreV(v) { for (const k of KEYS) if (typeof v[k] === "string") localStorage.setItem(k, v[k]); window.__cyraNoSave = 1;
  /* yenilenene kadar çalışan modüller (görünürlük değişiminde kaydedenler) geri yüklenen veriyi ezmesin */
  const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, x) { if (KEYS.includes(k)) return; return o.call(this, k, x); }; PA.toast?.("Cyra'nın verileri geri yüklendi, yenileniyor…"); setTimeout(() => location.reload(), 700); }
/* veriler kaybolduysa (ör. tarayıcı verisi silindi) en zengin kopyayı öner */
async function lossCheck() { const cur = collect(), L = (await snaps()).filter(x => x.id !== "latest"); const best = L.sort((a, b) => richness(b.v) - richness(a.v))[0];
  if (best && richness(best.v) >= 25 && richness(cur) < richness(best.v) * 0.3 && !sessionStorage.getItem("pa-cyra-lossask")) { sessionStorage.setItem("pa-cyra-lossask", "1");
    K.add("a", `🛟 <b>Verilerimin bir kısmı kaybolmuş görünüyor${K.st.name ? ", " + esc(K.st.name) : ""}.</b> Bu cihazda ${new Date(best.t).toLocaleString("tr-TR")} tarihli bir kopyam var (${JSON.parse(best.v["pa-cyra"] || "{}").msgs?.length || 0} mesaj, ${JSON.parse(best.v["pa-cyra"] || "{}").mem?.length || 0} hafıza kaydı).<div style="margin-top:6px">${K.act("🛟 Kopyadan geri yükle", "csres:" + best.id)} ${K.act("Gerek yok", "csno:1")}</div>`); } }
/* ---- şifreleme ---- */
async function kdf(pw, salt) { const base = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
async function setPw() { const a = prompt("Cyra yedek parolası (en az 10 karakter). Bu parola saklanmaz; unutursan şifreli yedek açılamaz."); if (a == null) return false;
  if (a.length < 10) { alert("Parola en az 10 karakter olmalı."); return false; } if (prompt("Parolayı tekrar yaz") !== a) { alert("Parolalar aynı değil."); return false; }
  const salt = crypto.getRandomValues(new Uint8Array(16)), key = await kdf(a, salt); await put("kv", { key, salt: b64(salt), t: Date.now() }, "pw"); PA.toast?.("Yedek parolası kaydedildi"); return true; }
async function encObj() { const p = await get("kv", "pw"); if (!p) throw new Error("önce yedek parolası belirle"); const iv = crypto.getRandomValues(new Uint8Array(12));
  const deep = await (PA.cyraDeepIO?.dump?.() || []); let pt = te.encode(JSON.stringify({ app: "cyra", t: Date.now(), v: collect(), deep })), z = 0;
  try { const c = await PA.bkZip?.(pt); if (c) { pt = c; z = 1; } } catch { }
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, p.key, pt);
  return { cyraSafe: 1, ...(z ? { z: 1 } : {}), deep: deep.length, kdf: "pbkdf2-sha256-310000", salt: p.salt, iv: b64(iv), ct: b64(ct), t: new Date().toISOString().slice(0, 10) }; }
async function decObj(f) { const pw = prompt("Cyra yedek parolası"); if (pw == null) return null;
  try { let pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: ub64(f.iv) }, await kdf(pw, ub64(f.salt)), ub64(f.ct))); if (f.z) pt = await PA.bkUnzip(pt); return JSON.parse(td.decode(pt)); } catch { alert("Parola yanlış ya da dosya bozuk."); return null; } }
function download(o) { const b = new Blob([JSON.stringify(o)], { type: "application/json" }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "cyra-yedek-" + o.t + ".json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
/* ---- gizli GitHub deposu ---- */
const gh = () => { try { return JSON.parse(localStorage.getItem(GHK) || "null"); } catch { return null; } };
async function ghApi(path, opt = {}) { const g = gh(); if (!g?.tok || !g?.repo) throw new Error("depo ayarlı değil");
  const r = await fetch("https://api.github.com/repos/" + g.repo + path, { ...opt, headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + g.tok, "X-GitHub-Api-Version": "2022-11-28", ...(opt.body ? { "Content-Type": "application/json" } : {}) }, cache: "no-store" });
  if (r.status === 404 && opt.allow404) return null; if (!r.ok) throw new Error("GitHub " + r.status + (r.status === 401 ? " (jeton geçersiz)" : r.status === 403 ? " (izin yok: jetona bu depoda Contents yazma izni ver)" : r.status === 404 ? " (depo bulunamadı)" : "")); return r.json(); }
async function ghUpload(manual) { const g = gh(); if (!g) throw new Error("depo ayarlı değil");
  const info = await ghApi(""); if (!info.private) { localStorage.removeItem(GHK); throw new Error("bu depo HERKESE AÇIK; Cyra verisi oraya yüklenmez (ayar silindi). Gizli (private) bir depo kullan."); }
  const o = await encObj(), cur = await ghApi("/contents/" + PATH, { allow404: true });
  if (cur?.content && !manual) { try { const old = JSON.parse(atob(cur.content.replace(/\s/g, ""))); if (old.t === o.t && S.upSig === sig(collect())) return "aynı"; } catch { } }
  await ghApi("/contents/" + PATH, { method: "PUT", body: JSON.stringify({ message: "yedek " + o.t, content: btoa(JSON.stringify(o)), ...(cur?.sha ? { sha: cur.sha } : {}) }) });
  S.upSig = sig(collect()); g.at = Date.now(); localStorage.setItem(GHK, JSON.stringify(g)); S.lastUp = g.at; return "ok"; }
/* v457: Cyra'nın yeni pozları gizli depoya (cyra/pozlar/); depo herkese açıksa yüklenmez */
async function ghPut(path, b64, msg) { const g = gh(); if (!g?.tok) throw new Error("gizli GitHub deposu ayarlı değil");
  if (!S.privOk) { const info = await ghApi(""); if (!info.private) { localStorage.removeItem(GHK); throw new Error("bu depo HERKESE AÇIK; görseller oraya yüklenmez (ayar silindi). Gizli (private) bir depo kullan."); } S.privOk = true; }
  const cur = await ghApi("/contents/" + path, { allow404: true });
  await ghApi("/contents/" + path, { method: "PUT", body: JSON.stringify({ message: msg || "Cyra görseli", content: b64, ...(cur?.sha ? { sha: cur.sha } : {}) }) }); return true; }
async function ghList(dir) { const g = gh(); if (!g?.tok) return []; const L = await ghApi("/contents/" + dir, { allow404: true }); return Array.isArray(L) ? L.filter(x => x.type === "file").map(x => ({ name: x.name, path: x.path, size: x.size })) : []; }
async function ghRaw(path) { const g = gh(); if (!g?.tok) throw new Error("depo yok"); const r = await fetch("https://api.github.com/repos/" + g.repo + "/contents/" + path, { headers: { Accept: "application/vnd.github.raw", Authorization: "Bearer " + g.tok, "X-GitHub-Api-Version": "2022-11-28" }, cache: "no-store" }); if (!r.ok) throw new Error("GitHub " + r.status); return r.blob(); }
async function ghRestore() { const cur = await ghApi("/contents/" + PATH, { allow404: true }); if (!cur) throw new Error("depoda Cyra yedeği yok");
  let txt; if (cur.content) txt = td.decode(ub64(cur.content.replace(/\s/g, "")));
  else { const g = gh(); const r = await fetch("https://api.github.com/repos/" + g.repo + "/contents/" + PATH, { headers: { Accept: "application/vnd.github.raw", Authorization: "Bearer " + g.tok, "X-GitHub-Api-Version": "2022-11-28" }, cache: "no-store" }); if (!r.ok) throw new Error("GitHub " + r.status); txt = await r.text(); }   /* 1 MB üstü dosyada içerik boş gelir */
  const f = JSON.parse(txt), d = await decObj(f); if (d?.v) { await restoreDeep(d); restoreV(d.v); } }
async function ghSetup() { const repo = (prompt("Gizli (private) GitHub depon: kullanıcı/depo (ör. adın/cyra-yedek). Depoyu github.com/new'de “Private” seçerek aç.", gh()?.repo || "") || "").trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return false;
  const tok = (prompt("GitHub jetonu (fine-grained): yalnızca bu depo, Contents: Read and write. github.com/settings/personal-access-tokens/new. Jeton yalnızca bu cihazda saklanır, sohbete yazma.") || "").trim();
  if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(tok)) { alert("Jeton biçimi tanınmadı."); return false; }
  localStorage.setItem(GHK, JSON.stringify({ repo, tok, at: 0 }));
  try { const info = await ghApi(""); if (!info.private) { localStorage.removeItem(GHK); alert("Bu depo herkese açık. Cyra verisi yalnızca GİZLİ depoya yüklenir; ayar silindi."); return false; } } catch (e) { localStorage.removeItem(GHK); alert("Depoya ulaşılamadı: " + e.message); return false; }
  return true; }
/* ---- otomatik ---- */
async function autoUp() { const g = gh(); if (!g || document.hidden) return; if (Date.now() - (g.at || 0) < 20 * 36e5) return; if (!(await get("kv", "pw").catch(() => null))) return;
  try { await ghUpload(false); } catch (e) { S.err = "depo: " + e.message; } }
(async () => { try { if (navigator.storage?.persist) { S.persisted = await navigator.storage.persisted(); if (!S.persisted) S.persisted = await navigator.storage.persist(); } } catch { }
  setTimeout(async () => { await lossCheck(); await snap(); }, 8000); setTimeout(autoUp, 3 * 6e4); })();
setInterval(() => { if (!document.hidden) snap(); }, 10 * 6e4); setInterval(autoUp, 60 * 6e4);
addEventListener("pagehide", () => { if (!window.__cyraNoSave) snap(); });
/* ---- arayüz ---- */
async function panel() { const L = await snaps(), g = gh(), pw = await get("kv", "pw").catch(() => null), lt = L.find(x => x.id === "latest"), ds = L.filter(x => x.id.startsWith("d-"));
  let est = ""; try { const e = await navigator.storage?.estimate?.(); if (e) est = ` · cihaz depolaması ${PA.num((e.usage || 0) / 1048576, 1)} MB kullanılıyor`; } catch { }
  return `🛡️ <b>Verilerini böyle koruyorum${K.st.name ? ", " + esc(K.st.name) : ""}</b>
    <div>• <b>Nerede:</b> konuşmalar, hafıza, alarmlar ve rutinler yalnızca bu cihazda. Depoya, siteye, başkasına gitmez; uygulamayı yeni kuran biri beni hiç görmez. Kodum kişisel veri içermez.</div>
    <div>• <b>Kalıcı depolama:</b> ${S.persisted ? "✅ açık (tarayıcı yer açarken verilerimi silmez)" : "⚠️ tarayıcı onay vermedi; uygulamayı ana ekrana eklemek çoğu zaman bunu açar"}${esc(est)}</div>
    <div>• <b>Cihaz içi kopya:</b> ${lt ? `✅ son ${new Date(lt.t).toLocaleString("tr-TR")} · ${ds.length} günlük kopya` : "henüz yok"} (10 dk'da bir; verilerim silinirse geri getiririm)</div>
    <div>• <b>Şifreli yedek:</b> ${pw ? "✅ parola belirlendi (parolan saklanmaz, yalnızca dışa çıkarılamayan anahtar)" : "⚠️ parola yok"}</div>
    <div>• <b>Gizli depo:</b> ${g ? `✅ ${esc(g.repo)} (private) · son yükleme ${g.at ? new Date(g.at).toLocaleString("tr-TR") : "henüz yok"} · günde bir otomatik` : "ayarlı değil (isteğe bağlı: şifreli yedeğim senin gizli GitHub deponda da durur)"}</div>
    ${S.err ? `<div class="sub">Son hata: ${esc(S.err)}</div>` : ""}
    <div style="margin-top:6px">${pw ? K.act("⬇ Şifreli yedeği indir", "csdl:1") : K.act("🔑 Yedek parolası belirle", "cspw:1")} ${K.act(g ? "☁ Şimdi depoya yedekle" : "☁ Gizli depoya bağla", g ? "csup:1" : "csgh:1")} ${K.act("📂 Dosyadan geri yükle", "csfile:1")} ${g ? K.act("☁ Depodan geri yükle", "csghr:1") + " " + K.act("Depo bağlantısını kaldır", "csghx:1") : ""} ${ds.length ? K.act("🕘 Cihazdaki kopyalar", "cslist:1") : ""}</div>
    <div class="sub" style="margin-top:4px">Yedek dosyası parolanla AES-256 şifrelidir; parolasız açılamaz. GitHub deposu herkese açıksa yükleme yapılmaz. Jeton yalnızca bu cihazda durur.</div>`; }
const say = async () => K.add("a", await panel());
K.ACTS.cspw = async () => { if (await setPw()) say(); };
K.ACTS.csdl = async () => { try { download(await encObj()); } catch (e) { K.add("a", "Yedek alınamadı: " + esc(e.message)); } };
K.ACTS.csgh = async () => { if (!(await get("kv", "pw").catch(() => null)) && !(await setPw())) return; if (await ghSetup()) { try { await ghUpload(true); K.add("a", "☁ Şifreli yedeğimi gizli deponun <b>" + PATH + "</b> dosyasına koydum. Bundan sonra günde bir güncellerim."); } catch (e) { K.add("a", "Yükleme olmadı: " + esc(e.message)); } } };
K.ACTS.csup = async () => { try { if (!(await get("kv", "pw").catch(() => null)) && !(await setPw())) return; await ghUpload(true); K.add("a", "☁ Gizli depoya yedekledim."); } catch (e) { K.add("a", "Yükleme olmadı: " + esc(e.message)); } };
K.ACTS.csghr = async () => { if (!confirm("Depodaki Cyra yedeği bu cihazdakinin yerine yüklensin mi?")) return; try { await ghRestore(); } catch (e) { K.add("a", "Geri yüklenemedi: " + esc(e.message)); } };
K.ACTS.csghx = () => { if (confirm("Depo bağlantısı (jeton) bu cihazdan silinsin mi? Depodaki dosya yerinde kalır.")) { localStorage.removeItem(GHK); say(); } };
K.ACTS.csfile = () => { const fi = document.createElement("input"); fi.type = "file"; fi.accept = "application/json,.json"; fi.onchange = async () => { const f = fi.files?.[0]; if (!f) return;
    try { const o = JSON.parse(await f.text()); if (!o.cyraSafe) throw new Error("bu bir Cyra yedeği değil"); const d = await decObj(o); if (d?.v && confirm("Yedekteki veriler bu cihazdakinin yerine yüklensin mi?")) { await restoreDeep(d); restoreV(d.v); } } catch (e) { K.add("a", "Dosya açılamadı: " + esc(e.message)); } }; fi.click(); };
K.ACTS.cslist = async () => { const ds = (await snaps()).filter(x => x.id.startsWith("d-")); K.add("a", `🕘 <b>Cihazdaki kopyalar</b>${ds.map(x => { let c = {}; try { c = JSON.parse(x.v["pa-cyra"] || "{}"); } catch { } return `<div class="flex" style="gap:6px;padding:2px 0"><span>${new Date(x.t).toLocaleString("tr-TR")} · ${c.msgs?.length || 0} mesaj, ${c.mem?.length || 0} hafıza</span>${K.act("Geri yükle", "csres:" + x.id)}</div>`; }).join("")}`); };
K.ACTS.csres = async id => { const x = await get("snap", id); if (x?.v && confirm("Bu kopya geri yüklensin mi? (Şu anki konuşma bu kopyayla değişir)")) restoreV(x.v); };
K.ACTS.csno = () => K.add("a", "Tamam, olduğu gibi devam ediyorum.");
K.HOOKS.unshift(async (q, n) => { if (!/(cyra|verilerim|konusmalarim|hafizam|yedeg|yedek)/.test(n) || !/(koru|sakla|yedek|gizli depo|guvende|kaybolma|silinme|nerede duruyor)/.test(n)) return false; if (/tam yedek/.test(n)) return false; await say(); return true; });
K.EXTRA.push(() => `<h3 class="mt">Verilerimi koru</h3><p class="sub" style="margin:0 0 6px">Konuşmalarım ve hafızam yalnızca bu cihazda; 10 dk'da bir cihaz içi kopya, isteğe bağlı şifreli yedek ve gizli GitHub deposu.</p><button type="button" class="btn sm" data-cyset="safe">🛡️ Koruma durumunu göster</button>`);
document.addEventListener("click", e => { if (e.target.closest('[data-cyset="safe"]')) { K.open?.(true); say(); } });
/* ---- Vega: Cyra'nın yol arkadaşı baykuş (kurgu) ---- */
const VEGA = () => `<div style="display:flex;gap:10px;align-items:flex-start"><img src="icons/brand/vega-s.jpg" alt="Vega" width="72" height="72" style="border-radius:14px;flex:none"><div><b>Vega</b>, benim yol arkadaşım${K.st.name ? ", " + esc(K.st.name) : ""}! Küçük, turkuaz gözlü bir baykuş. Adını Lyra takımyıldızının en parlak yıldızından aldı; benim adımdaki “ra” da oradan, yani ikimiz aynı yıldızdanız. Baykuşlar gece görür: gece nöbetlerimde yanımda durur, piyasanın gece hareketlerini benimle izler. Acele bir işleme girmek üzereysen omzuma konup “bir dur, stopun nerede?” der. En sevdiği şey sakin, planlı işlemler; en korktuğu şey stopsuz pozisyon ve gece 3'te FOMO.</div></div>`;
K.HOOKS.unshift(async (q, n) => { if (!/\bvega\b|baykus|hayvanin|evcil hayvan|yol arkadas|yardimci hayvan/.test(n) || /(coin|token|fiyat|grafik|yildiz takim)/.test(n)) return false; K.add("a", VEGA()); return true; });
K.SYS = K.SYS || []; K.SYS.push(() => "Cyra'nın yol arkadaşı Vega adında küçük, turkuaz gözlü bir baykuş (kurgu): adını Lyra takımyıldızının en parlak yıldızından alır (Cyra'nın adındaki 'ra' da Lyra'dan), gece nöbetlerinde Cyra'nın yanındadır, bilgeliği ve sabrı temsil eder, acele işlemlerde 'bir dur, stopun nerede?' der. Uygun yerlerde (gece, nöbet, acele/FOMO uyarısı) Vega'dan kısaca ve tatlı bir dille bahsedebilirsin; abartma.");
PA.cyraSafe = { ghPut, ghSetup, ghList, ghRaw, hasRepo: () => !!gh()?.tok, repo: () => gh()?.repo || "", snap, snaps, panel, say, status: () => ({ persisted: S.persisted, last: S.last, repo: gh()?.repo || null, err: S.err }) };
})();
