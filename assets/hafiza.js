/* Cybernetic – Hafıza (Ayarlar → Hafıza, v639).
   Uygulamanın kendi hafızası: telefonun depolamasında kullanıcının seçtiği bir klasöre (File System Access API) şifreli dosyalar.
   Tarayıcı verileri (site verisi) silinse bile klasördeki dosyalar kalır; "Klasörden geri yükle" ile her şey geri gelir.
   Dosyalar elle silinmedikçe saklanır (uygulama yalnızca kendi eski günlük kopyalarını 30 günden sonra kaldırır).
   - Şifreleme: kullanıcının parolası → PBKDF2-SHA256 310k → AES-GCM (backup.js ile aynı biçim; ana.json "Yedek dosyasından geri yükle" ile de açılır).
     Türetilmiş anahtar bu cihazda IndexedDB "pa-hafiza"da dışa çıkarılamaz CryptoKey olarak durur; parola saklanmaz.
   - İçerik: localStorage (pa-*, portfoy-asistani*) + derin hafıza (ana.json) ve uygulamanın IndexedDB veritabanları (idb/…, parçalı).
   - Asla girmez: işlem anahtarı, API anahtarları, RPC adresleri, özel anahtar (backup.js SECRET), işlem oturumu (pa-hl), içerik anahtarı (pa-priv).
   - Hiçbir şey sunucuya, depoya ya da loglara gitmez. */
"use strict";
(() => {
const { $ } = PA, esc = PA.esc || (s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
const DIR = "cybernetic-hafiza", KEEP_DAYS = 30, CHUNK = 6e6;
const SKIP_DB = /^(pa-hl|pa-priv|pa-hafiza|pa-cyra-deep|pa-cyra-safe|pa-ela-safe)$/;   /* gizli ya da başka yolla zaten giren */
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u => { const a = u instanceof Uint8Array ? u : new Uint8Array(u); let s = ""; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); };
const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const H = { busy: false, last: null, err: "", perm: "", lastSig: "", st: null };
const fsOK = () => typeof window.showDirectoryPicker === "function";
const fmtB = n => n >= 1e9 ? (n / 1e9).toFixed(2).replace(".", ",") + " GB" : n >= 1e6 ? (n / 1e6).toFixed(1).replace(".", ",") + " MB" : Math.max(0, Math.round(n / 1e3)) + " KB";
const fmtT = t => t ? new Date(t).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " (UTC+3)" : "—";

/* ---- kendi IndexedDB'si: klasör bağlantısı, anahtar, durum ---- */
let dbp = null;
const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open("pa-hafiza", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const kv = async (k, v) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction("kv", v === undefined ? "readonly" : "readwrite"), s = t.objectStore("kv");
  const q = v === undefined ? s.get(k) : v === null ? s.delete(k) : s.put(v, k); t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); }); };
const state = async () => H.st || (H.st = (await kv("st").catch(() => null)) || {});
const saveSt = async () => { try { await kv("st", H.st || {}); } catch { } };

/* ---- şifreleme (backup.js biçimi: cyb 1) ---- */
const derive = (pw, salt) => PA.bkKey(pw, salt);
async function seal(obj, key, salt) {
  let pt = te.encode(JSON.stringify(obj)), z = 0; try { const c = await PA.bkZip?.(pt); if (c) { pt = c; z = 1; } } catch { }
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, pt);
  return JSON.stringify({ cyb: 1, ...(z ? { z: 1 } : {}), ...(obj.deep ? { deep: obj.deep.length } : {}), kdf: "pbkdf2-sha256-310000", salt: b64(salt), iv: b64(iv), ct: b64(ct), t: new Date().toISOString().slice(0, 10) });
}
async function open(f, key) { let pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: ub64(f.iv) }, key, ub64(f.ct))); if (f.z) pt = await PA.bkUnzip(pt); return JSON.parse(td.decode(pt)); }

/* ---- localStorage + derin hafıza (boyut sınırı yok) ---- */
function collect() {
  try { PA.cyraSaveNow?.(); } catch { } try { PA.save?.(); } catch { }
  const R = PA.bkRules || { SECRET: new Set(), CACHE: /^$/ }, ls = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i);
    if (!k || R.SECRET.has(k) || R.CACHE.test(k) || !/^(pa-|portfoy-asistani)/.test(k)) continue;
    const v = localStorage.getItem(k); if (v != null) ls[k] = v; }
  if (!ls["portfoy-asistani-v2"]) ls["portfoy-asistani-v2"] = JSON.stringify(PA.S || {});
  return { app: "cybernetic", hafiza: 1, t: Date.now(), ls };
}
const sigOf = s => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return s.length + ":" + h; };
const lsSize = () => { let n = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += (k.length + (localStorage.getItem(k) || "").length) * 2; } return n; };

/* ---- klasör ---- */
async function perm(h, ask) { if (!h) return "yok"; try { const o = { mode: "readwrite" }; let p = await h.queryPermission(o); if (p !== "granted" && ask) p = await h.requestPermission(o); return p; } catch (e) { return "hata"; } }
async function root(ask) { const h = await kv("dir").catch(() => null); H.perm = await perm(h, ask); await izinIzle(H.perm); if (H.perm !== "granted") return null; return h.getDirectoryHandle(DIR, { create: true }); }
const sub = (d, ...p) => p.reduce(async (a, n) => (await a).getDirectoryHandle(n, { create: true }), Promise.resolve(d));
async function write1(dir, name, text) { const fh = await dir.getFileHandle(name, { create: true }), w = await fh.createWritable(); try { await w.write(new Blob([text], { type: "application/json" })); await w.close(); } catch (e) { try { await w.abort(); } catch { } throw e; } }
const denied = e => /NotAllowed|NoModificationAllowed|Security/.test(e?.name || "") || /permission|denied|not allowed/i.test(e?.message || "");
async function write(dir, name, text) { try { return await write1(dir, name, text); }
  catch (e) { if (!denied(e)) throw e;
    /* v668: Android bazen eski dosyanın üzerine yazmayı reddediyor: dosyayı silip yeniden yaz; yine olmazsa izin düştü say */
    try { await dir.removeEntry(name); return await write1(dir, name, text); }
    catch (e2) { H.perm = "yazılamadı"; const x = new Error("Klasöre yazma izni düştü (" + name + "). “Klasör iznini ver”e dokun; düzelmezse “Klasörü değiştir” ile aynı klasörü yeniden seç."); x.name = "izin"; throw x; } } }
async function read(dir, name) { try { return await (await (await dir.getFileHandle(name)).getFile()).text(); } catch { return null; } }
async function fileSize(dir, name) { try { return (await (await dir.getFileHandle(name)).getFile()).size; } catch { return 0; } }
const findDir = async h => { try { return await h.getDirectoryHandle(DIR); } catch { return h.name === DIR ? h : null; } };

/* ---- IndexedDB veritabanlarını dosyaya (değerlerdeki Blob/ArrayBuffer/Date korunur) ---- */
async function ser(v) {
  if (v == null || typeof v !== "object") return v;
  if (v instanceof Blob) return { __t: "blob", y: v.type, d: b64(await v.arrayBuffer()), ...(v instanceof File ? { n: v.name } : {}) };
  if (v instanceof ArrayBuffer) return { __t: "ab", d: b64(v) };
  if (ArrayBuffer.isView(v)) return { __t: "ta", c: v.constructor.name, d: b64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
  if (v instanceof Date) return { __t: "date", v: v.getTime() };
  if (typeof CryptoKey !== "undefined" && v instanceof CryptoKey) return { __t: "skip" };
  if (Array.isArray(v)) { const o = []; for (const x of v) o.push(await ser(x)); return o; }
  const o = {}; for (const [k, x] of Object.entries(v)) o[k] = await ser(x); return o;
}
function des(v) {
  if (v == null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(des);
  if (v.__t === "blob") { const u = ub64(v.d); return v.n ? new File([u], v.n, { type: v.y }) : new Blob([u], { type: v.y }); }
  if (v.__t === "ab") return ub64(v.d).buffer;
  if (v.__t === "ta") { const u = ub64(v.d), C = window[v.c]; return C && C.BYTES_PER_ELEMENT ? new C(u.buffer, 0, u.byteLength / C.BYTES_PER_ELEMENT) : u; }
  if (v.__t === "date") return new Date(v.v);
  const o = {}; for (const [k, x] of Object.entries(v)) o[k] = des(x); return o;
}
const hasSkip = v => v && typeof v === "object" && (v.__t === "skip" || Object.values(v).some(hasSkip));
const openDb = (name, ver, up) => new Promise((ok, no) => { const r = ver ? indexedDB.open(name, ver) : indexedDB.open(name); let t = setTimeout(() => no(new Error("veritabanı meşgul")), 8000);
  if (up) r.onupgradeneeded = () => up(r.result, r.transaction); r.onblocked = () => { }; r.onsuccess = () => { clearTimeout(t); ok(r.result); }; r.onerror = () => { clearTimeout(t); no(r.error); }; });
const shape = v => { try { return JSON.stringify(v, (k, x) => x instanceof Blob ? "b" + x.size : x instanceof ArrayBuffer ? "a" + x.byteLength : ArrayBuffer.isView(x) ? "t" + x.byteLength : x); } catch { return "?"; } };
async function dbList() { if (!indexedDB.databases) return []; try { return (await indexedDB.databases()).filter(d => d.name && !SKIP_DB.test(d.name)); } catch { return []; } }
async function scanDb(name) {   /* değişiklik imzası (Blob içeriği değil boyutu okunur → ucuz) */
  const d = await openDb(name), stores = [...d.objectStoreNames]; let sig = name + "|" + d.version, n = 0;
  for (const sn of stores) await new Promise((ok, no) => { const q = d.transaction(sn).objectStore(sn).openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return ok();
      n++; sig = sigOf(sig + sn + shape(c.primaryKey) + shape(c.value)); c.continue(); }; q.onerror = () => no(q.error); });
  d.close(); return { sig, n };
}
async function dumpDb(name, dir, key, salt) {
  const d = await openDb(name), meta = { name, version: d.version, stores: [], chunks: 0, n: 0 };
  let buf = [], size = 0;
  const flush = async () => { if (!buf.length) return; await write(dir, "p" + meta.chunks + ".json", await seal({ r: buf }, key, salt)); meta.chunks++; buf = []; size = 0; };
  for (const sn of d.objectStoreNames) {
    const s0 = d.transaction(sn).objectStore(sn);
    meta.stores.push({ name: sn, keyPath: s0.keyPath, autoIncrement: s0.autoIncrement, indexes: [...s0.indexNames].map(i => { const x = s0.index(i); return { name: i, keyPath: x.keyPath, unique: x.unique, multiEntry: x.multiEntry }; }) });
    const rows = await new Promise((ok, no) => { const L = [], q = d.transaction(sn).objectStore(sn).openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return ok(L); L.push([c.primaryKey, c.value]); c.continue(); }; q.onerror = () => no(q.error); });
    for (const [k, v] of rows) { const sv = await ser(v); if (hasSkip(sv)) continue; const j = [sn, await ser(k), sv]; buf.push(j); meta.n++;
      { const z = JSON.stringify(j).length; size += z; meta.b = (meta.b || 0) + z; } if (size > CHUNK) await flush(); }
  }
  await flush(); d.close();
  for (let i = meta.chunks; ; i++) { try { await dir.removeEntry("p" + i + ".json"); } catch { break; } }   /* eskiden kalan fazla parçalar */
  await write(dir, "meta.json", await seal(meta, key, salt)); return meta;
}
async function loadDb(dir, key) {
  const mt = await read(dir, "meta.json"); if (!mt) return 0; const meta = await open(JSON.parse(mt), key);
  let d = await openDb(meta.name, 0, null).catch(() => null);
  const need = meta.stores.filter(s => !d || !d.objectStoreNames.contains(s.name));
  if (need.length) { const v = Math.max(meta.version || 1, (d?.version || 0) + 1); d?.close();
    d = await openDb(meta.name, v, db2 => { for (const s of meta.stores) if (!db2.objectStoreNames.contains(s.name)) { const st = db2.createObjectStore(s.name, { keyPath: s.keyPath ?? undefined, autoIncrement: s.autoIncrement });
      for (const i of s.indexes || []) try { st.createIndex(i.name, i.keyPath, { unique: i.unique, multiEntry: i.multiEntry }); } catch { } } }); }
  const inl = Object.fromEntries(meta.stores.map(s => [s.name, s.keyPath != null])); let n = 0;
  for (let i = 0; i < meta.chunks; i++) { const t = await read(dir, "p" + i + ".json"); if (!t) continue; const { r } = await open(JSON.parse(t), key);
    const sns = [...new Set(r.map(x => x[0]))].filter(s => d.objectStoreNames.contains(s)); if (!sns.length) continue;
    await new Promise((ok, no) => { const tx = d.transaction(sns, "readwrite");
      for (const [sn, k, v] of r) { if (!d.objectStoreNames.contains(sn)) continue; try { inl[sn] ? tx.objectStore(sn).put(des(v)) : tx.objectStore(sn).put(des(v), des(k)); n++; } catch { } }
      tx.oncomplete = ok; tx.onerror = () => no(tx.error); }); }
  d.close(); return n;
}

/* ---- ayrı klasörler (v914): PA.hafizaEk = [{ ad, al }] → <ad>/hafiza.json + <ad>/gunluk/ (30 gün) ---- */
async function ekYaz(dir, key, salt, st, full) {
  let n = 0; for (const { ad, al } of PA.hafizaEk || []) { try { if (!/^[a-z]{2,20}$/.test(ad)) continue;
      const o = await al(); if (!o) continue; const raw = JSON.stringify(o), sig = sigOf(raw), e = (st.ek = st.ek || {})[ad] || {}; if (sig === e.sig && !full) continue;
      const d = await sub(dir, ad), old = await fileSize(d, "hafiza.json");
      if (old > 20e3 && raw.length < old && !full) { H.err = ad + ": bu cihazdaki kayıt klasördekinden çok az, üzerine yazılmadı."; continue; }
      const txt = await seal({ app: "cybernetic", ek: ad, t: Date.now(), v: o }, key, salt); await write(d, "hafiza.json", txt);
      const g = await sub(d, "gunluk"); await write(g, ad + "-" + new Date().toISOString().slice(0, 10) + ".json", txt);
      const lim = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10), eski = [];
      for await (const [f] of g.entries()) { const m = /-(\d{4}-\d\d-\d\d)\.json$/.exec(f); if (m && m[1] < lim) eski.push(f); }
      for (const f of eski) await g.removeEntry(f);
      st.ek[ad] = { sig, at: Date.now(), size: txt.length }; n++; } catch (x) { H.err = ad + ": " + (x.message || x); } }
  return n;
}
async function ekOku(ad) { const dir = await root(true); if (!dir) return null; let d; try { d = await dir.getDirectoryHandle(ad); } catch { return null; }
  const t = await read(d, "hafiza.json"); if (!t) return null; const f = JSON.parse(t); let k = (await state()).salt === f.salt ? await kv("key").catch(() => null) : null;
  if (!k) { const pw = askPw("Hafıza parolası:"); if (pw == null) return null; k = await derive(pw, ub64(f.salt)); }
  const o = await open(f, k); return o?.ek === ad ? { t: o.t, v: o.v } : null; }

/* ---- takip (v989, kullanıcı isteği): her kaydın süresi ve boyutu, iznin ne zaman kapandığı; yalnızca bu cihazda, içerik yok ---- */
const fmtS = ms => ms < 6e4 ? "1 dk’dan az" : ms < 36e5 ? Math.round(ms / 6e4) + " dk" : ms < 864e5 ? (h => h + " sa" + (m => m ? " " + m + " dk" : "")(Math.floor(ms % 36e5 / 6e4)))(Math.floor(ms / 36e5)) : (g => g + " gün" + (s => s ? " " + s + " sa" : "")(Math.floor(ms % 864e5 / 36e5)))(Math.floor(ms / 864e5));
const kay = (st, o) => { (st.log = st.log || []).unshift({ t: Date.now(), ...o }); st.log.length = Math.min(st.log.length, 200); };
/* izin değişimini bir kez yazar: kapandı (en son ne zaman açık görüldü, ne kadar açık kaldı) / yeniden açıldı */
async function izinIzle(p) { const st = await state(); if (!st.salt || p === "yok" || p === "hata") return; const now = Date.now(), ac = p === "granted";
  if (ac) { if (!st.pOn) { st.pOn = now; if (st.pOff) { kay(st, { k: "acildi", s: now - st.pOff }); st.pOff = 0; } } const eski = st.pSon || 0; st.pSon = now; if (now - eski > 6e4) await saveSt(); }
  else if (!st.pOff) { st.pOff = now; const son = st.pSon || st.at || 0; kay(st, { k: "kapandi", son, s: st.pOn && son > st.pOn ? son - st.pOn : 0 }); st.pOn = 0; await saveSt(); }
  uyar(st, ac); }
const depoAt = () => { try { const m = JSON.parse(localStorage.getItem("pa-yedek-oto") || "null"); return m && { at: m.at || 0, on: !!m.on, err: m.err || "" }; } catch { return null; } };
function takipHtml(st) { const L = st.log || [], ok = L.filter(x => x.k === "ok"), gun = Date.now() - 864e5, b = ok.filter(x => x.t > gun), ort = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, sn = ms => (ms / 1000).toFixed(1).replace(".", ",") + " sn";
  const kap = L.filter(x => x.k === "kapandi" && x.s), d = depoAt(), sat = (a, v) => `<tr><td>${a}</td><td>${v}</td></tr>`;
  const izin = st.pOff ? `<span style="color:var(--warn)">kapalı</span> · ${fmtS(Date.now() - st.pOff)} önce fark edildi` : st.pOn ? `<span style="color:var(--good)">açık</span> · ${fmtS(Date.now() - st.pOn)}` : "—";
  return `<details class="mt" id="hfTakip"${H.tk ? " open" : ""}><summary style="cursor:pointer;min-height:44px;line-height:44px"><b>📡 Takip</b> <span class="sub">son kayıt ${st.at ? fmtS(Date.now() - st.at) + " önce" : "yok"}</span></summary>
    <table class="tbl" style="width:100%"><tbody>${sat("Klasör izni", izin)}${sat("İzin ortalama ne kadar açık kalıyor", kap.length ? `${fmtS(ort(kap.map(x => x.s)))} (${kap.length} kapanma)` : "henüz kapanma görülmedi")}${sat("Son 24 saatte", b.length ? `${b.length} kayıt · ${fmtB(b.reduce((x, y) => x + (y.b || 0), 0))}` : "kayıt yok")}${sat("Bir kayıt ne kadar sürüyor", ok.length ? `ortalama ${sn(ort(ok.map(x => x.ms)))} · en uzun ${sn(Math.max(...ok.map(x => x.ms)))}` : "—")}${sat("Gizli depo yedeği", !d || !d.at ? `<span style="color:var(--warn)">hiç gitmemiş</span>` : `${fmtS(Date.now() - d.at)} önce${d.on ? "" : " · kapalı"}${d.err ? ` · <span style="color:var(--warn)">${esc(d.err)}</span>` : ""}`)}</tbody></table>
    <div class="sub" style="margin:6px 0">Uygulama kapalıyken tarayıcı kod çalıştırmaz; iznin kapandığı, uygulamayı bir sonraki açışında fark edilir.</div>
    ${L.length ? `<ul style="margin:0;padding-left:18px">${L.slice(0, 25).map(x => `<li class="sub">${fmtT(x.t).replace(" (UTC+3)", "")} · ${x.k === "ok" ? `kaydedildi, ${fmtB(x.b || 0)}, ${sn(x.ms)}${x.w ? " (" + esc((WHY[x.w] || x.w).replace(/ kaydedildi$/, "")) + ")" : ""}` : x.k === "kapandi" ? `<b style="color:var(--warn)">izin kapandı</b>${x.s ? `, ${fmtS(x.s)} açık kalmıştı` : ""}${x.son ? `; son açık görülme ${fmtT(x.son).replace(" (UTC+3)", "")}` : ""}` : x.k === "acildi" ? `<b style="color:var(--good)">izin yeniden açıldı</b>, ${fmtS(x.s)} kapalı kaldı` : x.k === "depo" ? "gizli depoya yedeklendi" : `<b style="color:var(--bad)">hata</b>: ${esc(x.e || "")}`}</li>`).join("")}</ul>` : `<div class="sub">Takip bu sürümle başladı, kayıtlar burada birikecek.</div>`}</details>`; }
/* izin kapalıysa Panel'de tek dokunuşla açtıran kart (sessizce durmasın) */
function uyar(st, ac) { const e = document.getElementById("hfUyari"); if (ac) return e?.remove(); let sus = 0; try { sus = +localStorage.getItem("pa-hf-sus") || 0; } catch { } if (e || Date.now() < sus) return; const host = document.querySelector("#t-panel"); if (!host) return;
  const d = document.createElement("div"); d.id = "hfUyari"; d.className = "card"; d.style.cssText = "margin-bottom:12px;order:-1;border-left:3px solid var(--warn)";
  d.innerHTML = `<b>Hafıza kaydı durdu</b><div class="sub" style="margin-top:4px">Telefon klasörünün izni kapanmış. Son kayıt: ${fmtT(st.at)}. Tarayıcı sorarsa “Her ziyarette izin ver”i seç.</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn" data-u="ac">İzni ver ve kaydet</button><button class="btn" data-u="sus">Yarın hatırlat</button></div>`;
  d.onclick = async x => { const u = x.target.closest("[data-u]")?.dataset.u; if (u === "sus") { try { localStorage.setItem("pa-hf-sus", String(Date.now() + 864e5)); } catch { } d.remove(); }
    else if (u === "ac") { H.perm = await perm(await kv("dir").catch(() => null), true); if (H.perm === "granted") { const q = await run("izin", false); PA.toast?.(q.r === "ok" || q.r === "aynı" ? "Hafıza kaydı yeniden başladı." : "Kaydedilemedi: " + (q.e || q.r)); } else PA.toast?.("İzin verilmedi."); } };
  host.prepend(d); }

/* ---- kaydet ---- */
const WHY = { kurulum: "kurulumda kaydedildi", elle: "elle kaydedildi", izin: "izin verilince kaydedildi", "açılış": "açılışta kaydedildi", "düzenli": "otomatik kaydedildi", "çıkış": "çıkarken kaydedildi" };
async function run(why, full) {
  if (H.busy) return { r: "meşgul" }; H.busy = true; const t0 = Date.now(); let bayt = 0;
  try {
    const st = await state(), key = await kv("key").catch(() => null); if (!key || !st.salt) return { r: "kurulu değil" };
    const dir = await root(false); if (!dir) return { r: "izin" };
    const salt = ub64(st.salt), o = collect(), raw = JSON.stringify(o.ls), sig = sigOf(raw);
    let wrote = 0;
    if (sig !== st.sig || full) {
      const prev = await fileSize(dir, "ana.json");
      if (prev > 200e3 && raw.length * 4 < prev && !full)   /* boş görünen cihaz dolu dosyanın üzerine kendiliğinden yazmaz */
        { H.err = "Bu cihazdaki veri klasördekinden çok az: üzerine yazılmadı. Önce geri yükle ya da 'Şimdi kaydet'."; return { r: "korundu" }; }
      o.deep = await (PA.cyraDeepIO?.dump?.() || []);
      const txt = await seal(o, key, salt); await write(dir, "ana.json", txt); wrote += txt.length; bayt += txt.length;
      const day = new Date().toISOString().slice(0, 10); await write(await sub(dir, "gunluk"), "ana-" + day + ".json", txt);
      st.sig = sig; st.at = Date.now(); st.size = txt.length;
    }
    wrote += await ekYaz(dir, key, salt, st, full); for (const e of Object.values(st.ek || {})) if (e.at >= t0) bayt += e.size || 0;
    const due = full || !st.idbAt || Date.now() - st.idbAt > 6 * 36e5;
    if (due) { st.dbs = st.dbs || {}; const idb = await sub(dir, "idb");
      for (const { name } of await dbList()) { try { const s = await scanDb(name); if (!full && st.dbs[name]?.sig === s.sig) continue;
          const m = await dumpDb(name, await sub(idb, encodeURIComponent(name)), key, salt); st.dbs[name] = { sig: s.sig, n: m.n, at: Date.now() }; wrote++; bayt += m.b || 0; } catch (e) { H.err = name + ": " + (e.message || e); } }
      st.idbAt = Date.now(); }
    if (due) { try { const g = await sub(dir, "gunluk"), lim = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
        const old = []; for await (const [n] of g.entries()) { const m = /^ana-(\d{4}-\d\d-\d\d)\.json$/.exec(n); if (m && m[1] < lim) old.push(n); }
        for (const n of old) await g.removeEntry(n); } catch { } }
    try { await write(dir, "BENIOKU.txt", "Cybernetic uygulamasının hafızası (şifreli). Silme. Geri yüklemek için: Cybernetic → Ayarlar → Hafıza → Klasörden geri yükle.\nDosyalar parolan olmadan açılamaz.\n"); } catch { }
    if (wrote) kay(st, { k: "ok", ms: Date.now() - t0, b: bayt, w: why }); { const d = depoAt(); if (d?.at && st.depo !== d.at) { if (st.depo !== undefined || d.at > t0 - 864e5) kay(st, { k: "depo", t: d.at }); st.depo = d.at; } }
    st.why = why; H.last = Date.now(); if (wrote) H.err = ""; await saveSt(); return { r: wrote ? "ok" : "aynı" };
  } catch (e) { H.err = e.message || String(e); try { const st = await state(); if (st.log?.[0]?.e !== H.err) kay(st, { k: "hata", e: H.err }); await saveSt(); } catch { } return { r: "hata", e: H.err }; }
  finally { H.busy = false; draw(); }
}
PA.hafiza = { run, state, ekOku, restore: () => restoreFrom() };

/* ---- kurulum / geri yükleme ---- */
const askPw = (m, min) => { const p = prompt(m); if (p == null) return null; if (min && p.length < 8) { alert("Parola en az 8 karakter olmalı."); return null; } return p; };
async function setup() {
  if (!fsOK()) return alert("Bu tarayıcı klasöre yazmayı desteklemiyor. Android'de Chrome'un güncel sürümünü kullan ya da 'Hafıza dosyasını kaydet' ile elle kaydet.");
  let h; try { h = await window.showDirectoryPicker({ id: "cyb-hafiza", mode: "readwrite", startIn: "documents" }); } catch (e) { if (e.name !== "AbortError") msg("Klasör seçilemedi: " + e.message); return; }
  const old = await findDir(h), had = old && await read(old, "ana.json");
  if (had && confirm("Bu klasörde önceki bir Cybernetic hafızası var. Önce onu geri yükleyeyim mi? (Hayır dersen bu cihazdaki veriler üzerine yazılır.)")) return restoreFrom(h);
  const pw = askPw("Hafıza parolası (en az 8 karakter). Bu parola olmadan dosyalar açılamaz; unutma:", true); if (pw == null) return;
  if (askPw("Parolayı tekrar yaz:") !== pw) return alert("Parolalar aynı değil.");
  const salt = crypto.getRandomValues(new Uint8Array(16)), key = await derive(pw, salt);
  await kv("dir", h); await kv("key", key); H.st = { salt: b64(salt), since: Date.now() }; await saveSt();
  try { await navigator.storage?.persist?.(); } catch { }
  msg("Kaydediliyor…"); const r = await run("kurulum", true); msg(r.r === "ok" ? "Hafıza klasörü kuruldu, ilk kayıt alındı." : "Kurulum: " + (r.e || r.r));
}
async function restoreFrom(h) {
  try {
    if (!h) { if (!fsOK()) return alert("Bu tarayıcı klasör okumayı desteklemiyor. ana.json dosyasını Veri ve yedek → 'Yedek dosyasından geri yükle' ile açabilirsin.");
      try { h = await window.showDirectoryPicker({ id: "cyb-hafiza", mode: "readwrite", startIn: "documents" }); } catch (e) { if (e.name !== "AbortError") msg(e.message); return; } }
    const dir = await findDir(h); const t = dir && await read(dir, "ana.json"); if (!t) return msg("Bu klasörde Cybernetic hafızası (" + DIR + "/ana.json) yok.");
    const f = JSON.parse(t), pw = askPw("Hafıza parolası:"); if (pw == null) return;
    const salt = ub64(f.salt), key = await derive(pw, salt); let d;
    try { d = await open(f, key); } catch { return msg("Parola yanlış."); }
    msg("Geri yükleniyor…"); let n = 0;
    try { const idb = await dir.getDirectoryHandle("idb"); for await (const [, x] of idb.entries()) if (x.kind === "directory") { try { n += await loadDb(x, key); } catch (e) { console.warn("hafıza idb", e); } } } catch { }
    await kv("dir", h); await kv("key", key); H.st = { salt: f.salt, since: Date.now(), sig: "", restAt: Date.now(), restOf: f.t || "" }; await saveSt();
    try { await navigator.storage?.persist?.(); } catch { }
    if (n) PA.toast?.(`Veritabanları geri yüklendi (${n} kayıt)`);
    await PA.bkRestore(d, pw);   /* localStorage + derin hafıza, sonra sayfa yenilenir */
  } catch (e) { msg("Geri yüklenemedi: " + (e.message || e)); }
}
async function manualSave() {
  const st = await state(), key = await kv("key").catch(() => null); let k = key, salt = st.salt && ub64(st.salt);
  if (!k) { const pw = askPw("Dosya parolası (en az 8 karakter):", true); if (pw == null) return; salt = crypto.getRandomValues(new Uint8Array(16)); k = await derive(pw, salt); }
  const o = collect(); o.deep = await (PA.cyraDeepIO?.dump?.() || []); const txt = await seal(o, k, salt), name = "cybernetic-hafiza-" + new Date().toISOString().slice(0, 10) + ".json";
  const file = new File([txt], name, { type: "application/json" });
  st.manAt = Date.now(); H.st = st; await saveSt();
  /* v668: şifreleme saniyeler sürebilir; telefon paylaşım penceresini yalnızca taze dokunuşla açar ("Permission denied").
     Dosya hazır olunca kendi düğmeleri çıkar: dokununca hemen paylaşılır/indirilir. */
  H.file = file; draw(); readyFile();
}
function dl(file) { const a = document.createElement("a"), u = URL.createObjectURL(file); a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60e3); }
function readyFile() { const f = H.file, box = $("#hfFile"); if (!box) return; if (!f) { box.innerHTML = ""; return; }
  const canSh = !!navigator.canShare?.({ files: [f] });
  box.innerHTML = `<div class="sub" style="color:var(--good)">Dosya hazır: ${esc(f.name)} (${fmtB(f.size)}). Kaydetmek için dokun:</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">${canSh ? `<button class="btn" id="hfShare">Paylaş / Dosyalara kaydet</button>` : ""}<button class="btn" id="hfDl">İndir</button></div>`;
  const sh = $("#hfShare"); if (sh) sh.onclick = async () => { try { await navigator.share({ files: [f], title: "Cybernetic hafıza" }); msg("Paylaşıldı: " + f.name); }
    catch (e) { if (e.name === "AbortError") return; dl(f); msg("Paylaşım açılamadı (" + (e.name === "NotAllowedError" ? "telefon izin vermedi" : e.message) + "); dosya indirildi: İndirilenler klasörü."); } };
  const d = $("#hfDl"); if (d) d.onclick = () => { dl(f); msg("İndirildi: " + f.name + " (İndirilenler klasörü)."); }; }
async function wipeAll() {
  const w = prompt("Bu telefondaki TÜM uygulama verileri silinecek (portföy, ayarlar, botlar, işlem anahtarı, yardımcı hafızaları, veritabanları). Geri alınamaz.\nOnaylamak için SİL yaz:");
  if ((w || "").trim().toLocaleUpperCase("tr") !== "SİL") return msg("Silme iptal edildi.");
  const h = await kv("dir").catch(() => null);
  let alsoFolder = false; if (h && await perm(h, true) === "granted") alsoFolder = confirm("Klasördeki hafıza dosyaları (" + DIR + ") da silinsin mi?\nTamam = onlar da silinir · İptal = klasör kalır (sonra geri yükleyebilirsin)");
  if (alsoFolder) { try { await h.removeEntry(DIR, { recursive: true }); } catch (e) { alert("Klasör silinemedi: " + e.message); } }
  window.__cyraNoSave = 1; Storage.prototype.setItem = function () { };
  try { localStorage.clear(); } catch { } try { sessionStorage.clear(); } catch { }
  try { dbp && (await dbp).close(); } catch { }
  try { await Promise.all((await indexedDB.databases()).filter(d => d.name).map(d => new Promise(ok => { const r = indexedDB.deleteDatabase(d.name); r.onsuccess = r.onerror = r.onblocked = ok; setTimeout(ok, 3000); }))); } catch { }
  try { for (const k of await caches.keys()) await caches.delete(k); } catch { }
  alert("Uygulama verileri silindi. Sayfa yenileniyor."); location.reload();
}

/* ---- arayüz ---- */
const msg = t => { H.msg = t || ""; const m = $("#hfMsg"); if (m) m.textContent = H.msg; };
async function draw() {
  const box = $("#hfBody"); if (!box) return;
  const st = await state(), h = await kv("dir").catch(() => null), on = !!(h && st.salt);
  if (on) { H.perm = await perm(h, false); await izinIzle(H.perm); }
  let est = {}; try { est = await navigator.storage?.estimate?.() || {}; } catch { }
  let pers = null; try { pers = await navigator.storage?.persisted?.(); } catch { }
  const ud = est.usageDetails || {}, dbs = await dbList();
  const stat = on ? (H.perm === "granted" ? `<span class="pill" style="color:var(--good)">● Açık</span> ${esc(h.name)}/${DIR}` : `<span class="pill" style="color:var(--warn)">● İzin gerekli</span> ${esc(h.name)}/${DIR}`) : `<span class="pill">○ Kurulmadı</span>`;
  const now = $("#hfNow"); if (now) now.textContent = on ? (H.perm === "granted" ? "klasöre kaydediyor" : "izin gerekli") : (pers ? "kalıcı depolama açık" : "kurulmadı");
  box.innerHTML = `
    <div class="sub">Uygulamanın kendi hafızası telefonun depolamasında, senin seçtiğin klasörde durur. Tarayıcı verileri silinse bile bu klasördeki dosyalar kalır; <b>Klasörden geri yükle</b> ile her şey geri gelir. Dosyalar parolanla şifrelidir, elle silmedikçe saklanır.</div>
    <h3 class="mt">Uygulama hafızası (klasör)</h3>
    <div class="row" style="align-items:center;gap:8px;flex-wrap:wrap">${stat}</div>
    ${on && st.restAt && (!st.at || st.at < st.restAt) ? `<div class="sub" style="margin-top:6px;color:var(--good)">✓ Klasörden geri yüklendi: <b>${fmtT(st.restAt)}</b>${st.restOf ? " (dosya tarihi " + esc(st.restOf) + ")" : ""}. Kayıt birkaç saniye içinde yeniden başlar.</div>` : ""}
    ${on ? `<div class="sub" style="margin-top:6px">Son kayıt: <b>${fmtT(st.at)}</b>${st.size ? " · ana dosya " + fmtB(st.size) : ""} · veritabanları: ${Object.keys(st.dbs || {}).length} (${fmtT(st.idbAt)})${st.why ? " · " + esc(WHY[st.why] || st.why) : ""}</div>
      <div class="sub">Değişiklik oldukça birkaç dakikada bir ve uygulamadan çıkarken kaydeder; veritabanları (fotoğraf, müzik, belgeler) 6 saatte bir. Her günün kopyası <code>gunluk/</code> klasöründe ${KEEP_DAYS} gün durur.${Object.keys(st.ek || {}).length ? ` Ayrı klasörler: ${Object.entries(st.ek).map(([a, e]) => `<code>${esc(a)}/</code> (${fmtT(e.at)})`).join(", ")}.` : ""}</div>` : ""}
    ${H.err ? `<div class="sub" style="color:var(--warn)">${esc(H.err)}</div>` : ""}
    <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:8px">
      ${on ? `${H.perm !== "granted" ? `<button class="btn" id="hfPerm">Klasör iznini ver</button>` : `<button class="btn" id="hfNowBtn">Şimdi kaydet</button>`}<button class="btn" id="hfSet">Klasörü değiştir</button>`
        : `<button class="btn" id="hfSet">${fsOK() ? "Klasör seç ve hafızayı aç" : "Klasör (bu tarayıcıda yok)"}</button>`}
      <button class="btn" id="hfRes">Klasörden geri yükle</button>
      <button class="btn" id="hfMan">Hafıza dosyasını kaydet</button></div>
    ${!fsOK() ? `<div class="sub" style="margin-top:6px">Bu tarayıcı klasöre otomatik yazmayı desteklemiyor (Android'de güncel Chrome destekler). Bu durumda <b>Hafıza dosyasını kaydet</b> ile dosyayı telefona kaydet${st.manAt ? " (son: " + fmtT(st.manAt) + ")" : ""}; geri yüklemek için Veri ve yedek → "Yedek dosyasından geri yükle".</div>` : ""}
    <div class="sub" style="margin-top:6px">Öneri: telefonda <code>Belgeler</code> (Documents) içinde yeni bir klasör seç. Tarayıcı verileri silinirse uygulamayı aç → Ayarlar → Hafıza → <b>Klasörden geri yükle</b> → aynı klasör → parola.</div>
    ${on ? takipHtml(st) : ""}
    <h3 class="mt">Tarayıcı depolaması</h3>
    <table class="tbl" style="width:100%"><tbody>
      <tr><td>Kalıcı depolama</td><td>${pers == null ? "bilinmiyor" : pers ? `<span style="color:var(--good)">açık</span> (telefon yer açmak için silmez)` : `kapalı <button class="btn sm" id="hfPers">İste</button>`}</td></tr>
      <tr><td>Kullanılan / ayrılan</td><td>${est.usage != null ? fmtB(est.usage) + " / " + fmtB(est.quota || 0) : "—"}</td></tr>
      ${ud.indexedDB != null ? `<tr><td>Veritabanları</td><td>${fmtB(ud.indexedDB)}</td></tr>` : ""}
      ${ud.caches != null ? `<tr><td>Önbellek (uygulama dosyaları)</td><td>${fmtB(ud.caches)}</td></tr>` : ""}
      <tr><td>Ayarlar ve kayıtlar</td><td>${fmtB(lsSize())} · ${localStorage.length} kayıt</td></tr>
      <tr><td>Yedeklenen veritabanı</td><td>${dbs.length}</td></tr></tbody></table>
    <div class="sub">Not: kalıcı depolama yalnızca telefonun yer açarken silmesini önler; "tarayıcı verilerini sil" yapılırsa tarayıcıdaki her şey gider. Bu yüzden asıl koruma yukarıdaki klasördür.</div>
    <div class="sub">Hafızaya <b>girmeyenler</b> (güvenlik): işlem anahtarı, Claude/Variational API anahtarları, kendi RPC adreslerin, özel anahtar. Geri yüklemeden sonra bunları yeniden gir.</div>
    <h3 class="mt">Elle silme</h3>
    <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn" id="hfWipe" style="color:var(--bad)">Tüm uygulama verilerini sil</button></div>
    <div class="sub">Veriler yalnızca sen bu düğmeyle (ya da klasördeki dosyaları dosya yöneticisinden) silersen gider.</div>
    <div id="hfFile"></div><p class="sub" id="hfMsg">${esc(H.msg || "")}</p>`;
  { const k = $("#hfTakip"); if (k) k.ontoggle = () => { H.tk = k.open; }; }
  const b = (id, f) => { const e = $(id); if (e) e.onclick = f; };
  b("#hfSet", setup); b("#hfRes", () => restoreFrom()); b("#hfMan", manualSave); b("#hfWipe", wipeAll);
  b("#hfNowBtn", async () => { await perm(h, true); msg("Kaydediliyor…"); const r = await run("elle", true); msg(r.r === "ok" ? "Kaydedildi." : r.r === "aynı" ? "Değişiklik yok, güncel." : "Kaydedilemedi: " + (r.e || r.r)); });
  b("#hfPerm", async () => { H.perm = await perm(h, true); if (H.perm === "granted") { msg("İzin verildi, kaydediliyor…"); await run("izin", false); } else draw(); });
  readyFile();
  b("#hfPers", async () => { try { const ok = await navigator.storage.persist(); msg(ok ? "Kalıcı depolama açıldı." : "Tarayıcı şimdilik vermedi (uygulamayı ana ekrana ekleyince genelde verir)."); } catch { } draw(); });
}

/* ---- zamanlama ---- */
async function tick(why) { const st = await state(); if (!st.salt || document.hidden && why !== "çıkış") return; await run(why, false); }
function start() {
  const host = $("#hafizaSet"); if (host) host.addEventListener("toggle", () => { if (host.open) draw(); });
  draw();
  /* Chromium: kalıcı depolamayı sessizce iste (izin penceresi açmaz; Firefox'ta yalnızca düğmeyle) */
  try { if (navigator.userAgentData && navigator.storage?.persist) navigator.storage.persisted().then(p => p || navigator.storage.persist()); } catch { }
  setTimeout(() => tick("açılış"), 20e3);
  setInterval(() => tick("düzenli"), 4 * 60e3);
  document.addEventListener("visibilitychange", () => { if (document.hidden) tick("çıkış"); });
  const bak = async () => { const st = await state(); if (!st.salt) return; H.perm = await perm(await kv("dir").catch(() => null), false); await izinIzle(H.perm); draw(); };
  setTimeout(bak, 5e3); document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(bak, 1500); });
}
/* v913: tarayıcı verileri silindiyse uygulama boş açılır; geri yükleme yolunu Panel'de göster (bir kez kapatılabilir) */
async function bosMu() {
  try { if (localStorage.getItem("pa-hf-bos") || localStorage.getItem("pa-ozel-key") || localStorage.getItem("pa-cyra")) return; } catch { return; }
  const st = await state(), S = PA.S || {}; if (st.salt || (S.assets || []).length || (S.wallets || []).length || (S.trades || []).length || document.getElementById("hfBos")) return;
  const host = document.querySelector("#t-panel"); if (!host) return;
  const d = document.createElement("div"); d.id = "hfBos"; d.className = "card"; d.style.marginBottom = "12px";
  d.innerHTML = `<b>Daha önce kullandın mı?</b><div class="sub" style="margin-top:4px">Tarayıcı verileri silindiyse kayıtların telefonundaki klasörden ya da yedek dosyasından geri gelir.</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px">${fsOK() ? `<button class="btn" data-b="k">Klasörden geri yükle</button>` : ""}<button class="btn" data-b="a">Diğer yollar</button><button class="btn" data-b="x">Yeni başlıyorum</button></div>`;
  d.onclick = e => { const b = e.target.closest("[data-b]")?.dataset.b; if (!b) return; if (b === "k") restoreFrom();
    else if (b === "a") { document.querySelector('#tabs [data-t="ayar"],#tabs [data-tab="ayar"]')?.click(); setTimeout(() => { const h = $("#hafizaSet"); if (h) { h.open = true; h.scrollIntoView({ block: "start" }); } }, 500); }
    else { try { localStorage.setItem("pa-hf-bos", "1"); } catch { } d.remove(); } };
  host.prepend(d);
}
setTimeout(() => bosMu().catch(() => { }), 1500);
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
