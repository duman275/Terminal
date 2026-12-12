/* v461: müzik indirme aracı (yalnızca sahibin cihazında).
   Kaynak: Internet Archive (archive.org): yalnızca Creative Commons ya da kamu malı lisanslı ses kayıtları (sesli kitap, podcast, radyo hariç).
   Arama advancedsearch.php, dosyalar metadata/{id}, indirme archive.org/download/{id}/{dosya} (CORS *; ölçüm 2026-12-13).
   İndirilen mp3 Cyra'nın müzik deposuna (cihazdaki IndexedDB "pa-cyra-music", PA.cyraMusic.addAudio) girer: GitHub'a, sunucuya, yedeğe gitmez.
   Gizli GitHub deposuna da yedeklenir (≤10 MB/dosya, toplam ≤500 MB). Telifli/korsan kaynaklardan (YouTube, Spotify, mp3 siteleri) indirme YOK. */
(() => {
const K = PA.cyra?.k; if (!K || !PA.isOwner?.()) return;
const st = K.st, esc = PA.esc, nm = () => (PA.cyraHitap?.() || "");
const IA = "https://archive.org";
const act = (l, v) => K.act ? K.act(l, v) : "";
const LIC = u => { u = String(u || "").toLowerCase(); if (/publicdomain\/zero/.test(u)) return "CC0"; if (/publicdomain/.test(u)) return "kamu malı";
  const m = u.match(/licenses\/([a-z-]+)\/?([\d.]+)?/); return m ? "CC " + m[1].toUpperCase() + (m[2] ? " " + m[2] : "") : ""; };
const okLic = u => /creativecommons\.org|publicdomain/i.test(String(u || ""));
const mmss = s => { s = Math.round(+s || 0); if (!s) return ""; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
const mb = b => (+b || 0) / 1048576;
const D = { res: [], files: {}, busy: 0 };
/* arama sorgusu: kullanıcının kelimeleri + lisans ve tür süzgeci */
const clean = s => String(s || "").replace(/["():\[\]{}\\^~*?!+\-|&]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
async function search(q) { const t = clean(q); if (!t) return [];
  const qq = `(${t}) AND mediatype:audio AND (licenseurl:*creativecommons* OR licenseurl:*publicdomain*) AND -collection:librivoxaudio AND -collection:podcasts AND -collection:radioprograms AND -collection:oldtimeradio`;
  const u = `${IA}/advancedsearch.php?q=${encodeURIComponent(qq)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=licenseurl&fl[]=downloads&sort[]=downloads+desc&rows=15&output=json`;
  const r = await fetch(u, { cache: "no-store" }); if (!r.ok) throw new Error("arama " + r.status); const j = await r.json();
  return (j?.response?.docs || []).filter(d => d.identifier && okLic(d.licenseurl)).map(d => ({ id: String(d.identifier), t: String([].concat(d.title || d.identifier)[0]).slice(0, 120), c: String([].concat(d.creator || "")[0] || "").slice(0, 80), lic: d.licenseurl, dl: +d.downloads || 0 })); }
async function files(id) { if (D.files[id]) return D.files[id];
  const r = await fetch(`${IA}/metadata/${encodeURIComponent(id)}`, { cache: "no-store" }); if (!r.ok) throw new Error("dosyalar " + r.status); const j = await r.json();
  const md = j?.metadata || {}; if (!okLic(md.licenseurl)) return D.files[id] = { lic: "", L: [] };
  const all = (j?.files || []).filter(f => /\.mp3$/i.test(f.name || "") && /mp3/i.test(f.format || "mp3"));
  /* aynı parçanın 64 kbps kopyası varsa VBR olanı tercih */
  const by = new Map(); for (const f of all) { const k = String(f.name).replace(/_64kb\.mp3$/i, ".mp3"); const old = by.get(k); if (!old || /_64kb/i.test(old.name)) by.set(k, f); }
  const L = [...by.values()].slice(0, 40).map(f => ({ n: String(f.name), t: String(f.title || f.name.replace(/\.mp3$/i, "").replace(/_/g, " ")).slice(0, 120), len: +f.length || 0, size: +f.size || 0 }));
  return D.files[id] = { lic: md.licenseurl, c: String([].concat(md.creator || "")[0] || ""), t: String([].concat(md.title || id)[0]), L }; }
const durl = (id, n) => `${IA}/download/${encodeURIComponent(id)}/${n.split("/").map(encodeURIComponent).join("/")}`;
function resHtml(q, R) {
  if (!R.length) return `“${esc(q)}” için serbest lisanslı müzik bulamadım${nm()}. Ünlü şarkılar telifli olduğu için bu kaynakta yok; satın aldığın ya da sende olan bir dosyaysa bana at, müzik depona eklerim. Başka bir tür ya da sanatçı dene (ör. <i>lofi</i>, <i>jazz</i>, <i>piano</i>, <i>chill</i>, <i>klasik</i>). ${act("📁 Dosyalarımdan ekle", "mfile:1")}`;
  return `🔎 “${esc(q)}” · serbest lisanslı ${R.length} sonuç${nm()} <span class="sub">(Internet Archive; yalnızca CC/kamu malı)</span><div class="cypl">${R.map((d, i) => `<div class="cyplr"><span class="n">${i + 1}.</span><span class="t">${esc(d.t)}${d.c ? ` <span class="sub">· ${esc(d.c)}</span>` : ""} <span class="sub">· ${esc(LIC(d.lic))}</span></span>${act("Parçalar", "dlls:" + d.id)}</div>`).join("")}</div><div class="sub">Parçaları aç, istediğini ⬇ ile indir; şarkı müzik depona (yalnızca bu telefon) girer, “mixlerimi çal” deyince çalar.</div>`; }
function filesHtml(id, F) {
  if (!F.L.length) return `Bu kayıtta indirilebilir mp3 bulamadım${nm()}${F.lic ? "" : " (lisansı serbest değil)"}.`;
  const tot = F.L.reduce((a, f) => a + mb(f.size), 0);
  return `🎵 <b>${esc(F.t)}</b>${F.c ? ` · ${esc(F.c)}` : ""} <span class="sub">· ${esc(LIC(F.lic))} · ${F.L.length} parça</span><div class="cypl">${F.L.map((f, i) => `<div class="cyplr"><span class="n">${i + 1}.</span><span class="t">${esc(f.t)} <span class="sub">${[mmss(f.len), f.size ? PA.num(mb(f.size), 1) + " MB" : ""].filter(Boolean).join(" · ")}</span></span>${act("⬇", "dlget:" + id + "|" + i)}</div>`).join("")}</div>` +
    (F.L.length > 1 && F.L.length <= 15 && tot <= 200 ? act(`⬇ Hepsini indir (${PA.num(tot, 0)} MB)`, "dlall:" + id) + " " : "") + `<a href="${esc(IA + "/details/" + encodeURIComponent(id))}" target="_blank" rel="noopener">Kaynak ve lisans</a>`; }
/* indirme: ilerlemeyle, dosya müzik deposuna */
async function get(id, i, quiet) { const F = await files(id), f = F.L[+i]; if (!f) { K.add("a", "Parçayı bulamadım."); return false; }
  const MBs = mb(f.size); if (!quiet && MBs > 80 && !confirm(`Bu parça büyük (${PA.num(MBs, 0)} MB, ${mmss(f.len)}). Yine de indireyim mi?`)) return false;
  const M = PA.cyraMusic; if (!M?.addAudio) { K.add("a", "Müzik deposu hazır değil, birazdan tekrar dene."); return false; }
  try { navigator.storage?.persist?.(); } catch { }
  K.add("a", `<span class="sub">⬇ indiriyorum: ${esc(f.t)} · %0</span>`); const bub = st.msgs[st.msgs.length - 1];
  const url = durl(id, f.n); let lastP = -1;
  try { const r = await fetch(url); if (!r.ok) throw new Error("HTTP " + r.status); const tot = +r.headers.get("content-length") || f.size || 0;
    let blob; if (r.body && tot) { const rd = r.body.getReader(), parts = []; let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; const p = Math.min(99, Math.floor(got * 100 / tot)); if (p >= lastP + 5) { lastP = p; bub.h = `<span class="sub">⬇ indiriyorum: ${esc(f.t)} · %${p}</span>`; K.draw(); } }
      blob = new Blob(parts, { type: "audio/mpeg" }); } else blob = await r.blob();
    const nmF = (`${F.c ? F.c + " - " : ""}${f.t}`).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 110) + ".mp3";
    { const k = st.msgs.indexOf(bub); if (k >= 0) st.msgs.splice(k, 1); }
    const n = await M.addAudio([new File([blob], nmF, { type: "audio/mpeg" })]);
    const rec = { t: nmF, id, file: f.n, c: F.c, lic: LIC(F.lic), licUrl: String(F.lic || ""), size: blob.size, at: Date.now() };
    st.dlLog = (st.dlLog || []).concat(rec).slice(-300); K.save();   /* lisans/kaynak kaydı (atıf için) */
    if (n > 0) ghUp(rec, blob);
    return n > 0; }
  catch (e) { { const k = st.msgs.indexOf(bub); if (k >= 0) st.msgs.splice(k, 1); }
    K.add("a", `İndiremedim${nm()} (${esc(String(e.message || e).slice(0, 60))}). Bağlantını kontrol et ya da dosyayı tarayıcıda aç, inince bana paylaş: müzik depona eklerim. <a href="${esc(url)}" target="_blank" rel="noopener">Dosyayı aç</a>`); return false; } }
/* v461: gizli GitHub deposuna da (Cyra–Vega deposu, PA.cyraSafe; depo herkese açıksa ghPut reddeder) yedek: yalnızca bu araçla inen SERBEST LİSANSLI
   müzikler (kullanıcının kendi dosyaları gitmez), dosya başına ≤ 10 MB (GitHub kuralı: büyük ikili dosya yok), toplam ≤ 500 MB (depo şişmesin).
   Yol cyra/muzik/<ad>.mp3; atıf listesi cyra/muzik/kaynaklar.json. */
const GHMAX = 10 * 1048576, GHTOT = 500 * 1048576;
const slug = t => K.norm(String(t || "").replace(/\.mp3$/i, "")).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "parca";
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
let ghQ = Promise.resolve();
function ghUp(rec, blob) { const G = PA.cyraSafe;
  if (!G?.hasRepo?.()) { if (!st.dlGhTold) { st.dlGhTold = 1; K.save(); K.add("a", `Şarkı telefondaki müzik depona girdi${nm()}. Gizli GitHub depona da kaydetmem için depoyu bir kez ayarlaman gerek. ${act("Gizli depoyu ayarla", "dlghset:1")}`); } return; }
  if (rec.size > GHMAX) { K.add("a", `<span class="sub">“${esc(rec.t)}” ${PA.num(mb(rec.size), 0)} MB; GitHub'a 10 MB üstü dosya koymuyorum (kural), yalnızca telefonda kaldı.</span>`); return; }
  const used = (st.dlLog || []).filter(x => x.gh).reduce((a, x) => a + (x.size || 0), 0);
  if (used + rec.size > GHTOT) { K.add("a", `<span class="sub">Gizli depodaki müzikler 500 MB sınırına geldi; “${esc(rec.t)}” yalnızca telefonda kaldı (depo şişmesin diye).</span>`); return; }
  ghQ = ghQ.then(async () => { try { const path = "cyra/muzik/" + slug(rec.t) + ".mp3";
      await G.ghPut(path, await b64(blob), "Cyra müzik (serbest lisans): " + slug(rec.t));
      rec.gh = path; K.save();
      const L = (st.dlLog || []).filter(x => x.gh).map(x => ({ dosya: x.gh.split("/").pop(), eser: x.t.replace(/\.mp3$/, ""), sanatci: x.c || "", lisans: x.lic, lisansUrl: x.licUrl || "", kaynak: "https://archive.org/details/" + x.id, tarih: new Date(x.at).toISOString().slice(0, 10) }));
      await G.ghPut("cyra/muzik/kaynaklar.json", btoa(unescape(encodeURIComponent(JSON.stringify(L, null, 1)))), "Cyra müzik kaynakları");
      K.add("a", `<span class="sub">☁️ “${esc(rec.t)}” gizli depona da kaydedildi (cyra/muzik).</span>`);
    } catch (e) { K.add("a", `<span class="sub">Gizli depoya yükleyemedim: ${esc(String(e.message || e).slice(0, 120))}. Şarkı telefonda duruyor.</span>`); } }); }
/* depodaki müzikler: liste + telefona geri alma (yeni telefon / silinen şarkı) */
async function ghLs() { const G = PA.cyraSafe; if (!G?.hasRepo?.()) { K.add("a", `Gizli depo ayarlı değil${nm()}. ${act("Gizli depoyu ayarla", "dlghset:1")}`); return; }
  const L = (await G.ghList("cyra/muzik")).filter(x => /\.mp3$/i.test(x.name));
  if (!L.length) { K.add("a", `Gizli depoda henüz müzik yok${nm()}. “müzik indir lofi” gibi bir şeyle başlayabilirsin.`); return; }
  const have = new Set((st.pl || []).filter(x => x.k === "f").map(x => slug(x.t)));
  K.add("a", `☁️ <b>Gizli depodaki müziklerin</b> (${L.length} · ${PA.num(L.reduce((a, x) => a + mb(x.size), 0), 1)} MB)<div class="cypl">${L.slice(0, 60).map((x, i) => `<div class="cyplr"><span class="n">${i + 1}.</span><span class="t">${esc(x.name.replace(/\.mp3$/i, "").replace(/-/g, " "))}${have.has(slug(x.name)) ? ' <span class="sub">· telefonda var</span>' : ""}</span>${have.has(slug(x.name)) ? "" : act("📲", "dlgh:" + x.path)}</div>`).join("")}</div><div class="sub">📲 = telefona geri al (müzik deposuna).</div>`); }
K.ACTS.dlgh = async path => { try { K.add("a", `<span class="sub">depodan alıyorum…</span>`); const blob = await PA.cyraSafe.ghRaw(path); K.popPh?.();
    await PA.cyraMusic.addAudio([new File([blob], path.split("/").pop(), { type: "audio/mpeg" })]); } catch (e) { K.popPh?.(); K.add("a", `Alamadım${nm()} (${esc(String(e.message || e))}).`); } };
K.ACTS = K.ACTS || {};
K.ACTS.dlghset = async () => { try { await PA.cyraSafe?.ghSetup?.(); } catch (e) { K.add("a", "Depo ayarlanamadı: " + esc(e.message || e)); return; }
  if (PA.cyraSafe?.hasRepo?.()) K.add("a", `Tamam${nm()}, bundan sonra indirdiğin serbest lisanslı müzikler gizli depona da (cyra/muzik) gidecek.`); };
K.ACTS.dlls = async id => { try { K.add("a", `<span class="sub">parçalara bakıyorum…</span>`); const F = await files(id); K.popPh?.(); K.add("a", filesHtml(id, F)); } catch (e) { K.popPh?.(); K.add("a", `Parçaları alamadım${nm()} (${esc(String(e.message || e))}).`); } };
K.ACTS.dlget = v => { const [id, i] = String(v).split("|"); return get(id, i); };
K.ACTS.dlall = async id => { if (D.busy) { K.add("a", "Önceki indirme sürüyor."); return; } const F = await files(id); if (!confirm(`${F.L.length} parça indirilsin mi?`)) return; D.busy = 1; let ok = 0;
  try { for (let i = 0; i < F.L.length; i++) if (await get(id, i, true)) ok++; } finally { D.busy = 0; } K.add("a", `⬇ ${ok}/${F.L.length} parça müzik depona eklendi${nm()}. ${act("🎧 Mixlerimi çal", "cq:mixlerimi çal")}`); };
K.ACTS.dlq = q => run(q);
async function run(q) { q = String(q || "").trim(); if (!q) { K.add("a", formHtml()); return; }
  K.add("a", `<span class="sub">serbest lisanslı müzik arıyorum: ${esc(q)}…</span>`);
  try { const R = await search(q); D.res = R; K.popPh?.(); K.add("a", resHtml(q, R)); } catch (e) { K.popPh?.(); K.add("a", `Arama yapamadım${nm()} (${esc(String(e.message || e))}). Biraz sonra tekrar dene.`); } }
function formHtml() { return `🎵 <b>Müzik indir</b>${nm()}: ne aramak istersin? Tür, sanatçı ya da ruh hâli yaz (ör. “<i>lofi indir</i>”, “<i>piano müzik indir</i>”). Yalnızca serbest lisanslı kayıtlar (Internet Archive) gelir; inenler müzik depona girer.
<form class="cydlf" style="display:flex;gap:6px;margin-top:6px"><input name="q" placeholder="ör. lofi, jazz, chill" autocomplete="off" style="flex:1;font-size:16px;padding:6px 10px;border-radius:10px"><button class="btn sm" type="submit">Ara</button></form>
<div style="margin-top:4px">${["lofi", "jazz", "piano", "chill", "ambient", "klasik"].map(x => act(x, "dlq:" + x)).join(" ")}</div>`; }
document.addEventListener("submit", e => { const f = e.target.closest?.("form.cydlf"); if (!f) return; e.preventDefault(); const v = f.querySelector("input[name=q]")?.value || ""; run(v); });
/* komutlar: "müzik indir lofi", "lofi müziği indir", "piano şarkıları indir", "müzik indirme aracı" */
const KW = "(muzik|muzigi|muzikleri|muzigini|sarki|sarkisi|sarkisini|sarkilari|sarkilarini|parca|parcasi|parcalari|mp3)";
K.HOOKS.unshift(async (q, n) => { if (/(depodaki|depomdaki|githubdaki|gizli depodaki) (muzik|sarki|parca)|muzik(lerim)? (depoda|githubda)/.test(n)) { await ghLs(); return true; } return false; });
K.HOOKS.unshift(async (q, n) => {
  if (!/(indir|indirme)/.test(n) || !new RegExp(KW).test(n)) return false;
  if (/(nasil|neden|niye|nereden|yasal mi|indirebilir miyim)/.test(n) && !/^(muzik|sarki|mp3) indir/.test(n)) return false;
  const words = String(q).replace(/[?.!]+$/, "").trim().split(/\s+/), nw = n.split(/\s+/);
  let rest = "";
  const i1 = nw.findIndex((w, i) => new RegExp("^" + KW + "$").test(w) && /^indir/.test(nw[i + 1] || ""));
  if (i1 >= 0) { const before = words.slice(0, i1).join(" "), after = words.slice(i1 + 2).join(" "); rest = (before + " " + after).trim(); }
  else { const ii = nw.findIndex(w => /^indir/.test(w)); rest = words.slice(0, ii).filter(w => !new RegExp("^" + KW + "$").test(K.norm(w))).join(" ") + " " + words.slice(ii + 1).join(" "); }
  rest = rest.replace(/\b(arac[ıi]|aracı|araci|bana|benim için|bul|ara|ve|biraz|birkaç|bir|lütfen|lutfen|yap|aç|ac)\b/gi, " ").replace(/\s+/g, " ").trim();
  await run(rest); return true; });
K.SYS = K.SYS || []; K.SYS.push(() => `Müzik indirme aracın var: kullanıcı müzik indirmek isterse “müzik indir <tür/sanatçı>” komutunu öner ya da düğme ver (${"cq:"}müzik indir …); yalnızca Internet Archive'daki serbest lisanslı (CC/kamu malı) kayıtları indirir, inenler cihazdaki müzik deposuna girer. Telifli şarkıları (YouTube, Spotify, mp3 siteleri) indirmezsin; satın aldığı/elindeki dosyayı sana atarsa depoya eklersin.`);
PA.cyraIndir = { search, files, run, formHtml };
})();
