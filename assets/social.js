/* Quantico – analistlerin X paylaşımları ve bildirimler
   X: her analist için X'in resmi zaman akışı yerleştirmesi (widgets.js) + günlük Claude taramasında bulunan paylaşımlar.
   Bildirimler: uygulama açıkken (ya da arka planda canlıyken) tarayıcı bildirimi; fiyat eşikleri, sert hareketler,
   balina yön değişimi, büyük opsiyon işlemleri, yeni günlük rapor, yeni X paylaşımı ve airdrop güncellemeleri. */
"use strict";
(() => {
const { $, esc, S, M } = PA;

/* ================= X paylaşımları ================= */
let xSel = null, wjs = null;
const allPosts = () => { const m = new Map();
  for (const p of [...(M.xfeed?.posts || []), ...(M.intel?.xPosts || [])]) { const k = p.url || p.id || p.handle + p.date + (p.text || "").slice(0, 30); if (!m.has(k)) m.set(k, p); }
  const mine = PA.myHandles(); const cut = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);   /* X'in sunucu akışı bazen aylar önceki paylaşımları verir: 60 günden eskiler gösterilmez */
  return [...m.values()].filter(p => mine.has(String(p.handle || "").toLowerCase()) && String(p.date || "") >= cut).sort((a, b) => String(b.date).localeCompare(String(a.date))); };
PA.xAllPosts = allPosts;
function renderX() {
  const list = S.analysts.filter(a => a.handle);
  if (xSel !== "__all" && !list.find(a => a.handle === xSel)) xSel = "__all";
  $("#xChips").innerHTML = `<button data-xh="__all" class="${xSel === "__all" ? "on" : ""}">Tümü</button>` + list.map(a => `<button data-xh="${esc(a.handle)}" class="${a.handle === xSel ? "on" : ""}">${esc(a.name)}</button>`).join("");
  const all = allPosts(); const posts = xSel === "__all" ? all.slice(0, 40) : all.filter(p => (p.handle || "").toLowerCase() === xSel.toLowerCase());
  const nameOf = h => S.analysts.find(a => (a.handle || "").toLowerCase() === (h || "").toLowerCase())?.name || "@" + h;
  const st = M.alerts_state?.x || {}; const okN = Object.values(st).filter(x => x.ok && (!x.errAt || x.ok > x.errAt)).length;
  $("#xAnalyst").textContent = M.xfeed?.updated ? `otomatik akış ${PA.ago(M.xfeed.updated)} · ${okN}/${list.length} hesap okunabildi` : "";
  $("#xPosts").innerHTML = (posts.length ? posts.map(p => `<div class="news"><div class="flex"><b>${esc(nameOf(p.handle))}</b><span class="sub">@${esc(p.handle)} · ${PA.fmtDate(p.date)}</span></div><div style="white-space:pre-wrap">${esc(p.text)}</div>${p.url ? `<a class="sub" href="${esc(p.url)}" target="_blank" rel="noopener">X'te aç ↗</a>` : ""}</div>`).join("")
    : `<div class="note">Henüz otomatik çekilmiş paylaşım yok. X ücretsiz erişimi kısıtladığı için paylaşımlar şu an yalnızca her sabahki Claude taramasında bulunabildiği kadarıyla geliyor. <b>Her paylaşımı anında görmek</b> için aşağıdaki "X bildirim zili" adımlarını uygula.</div>`) +
    (xSel !== "__all" ? `<div class="row mt"><a class="btn sm" href="https://x.com/${esc(xSel)}" target="_blank" rel="noopener">@${esc(xSel)} profilini aç ↗</a><button class="btn sm" id="xEmbedBtn">X zaman akışını burada göster</button></div><div id="xEmbed" class="mt"></div>` : "");
  $("#xBell").innerHTML = list.map(a => `<a class="chip" href="https://x.com/${esc(a.handle)}" target="_blank" rel="noopener">🔔 @${esc(a.handle)}</a>`).join("");
}
/* Analist görüş özeti ve toplu skor */
function renderAnalystSummary() {
  const c = PA.consensus(); const ids = PA.myAnalystIds(); const tr = (M.intel?.trackRecord || []).filter(t => ids.has(t.analyst)); const posts = allPosts();
  const lbl = v => v == null ? "—" : (PA.STANCES.find(s => s[0] === v) || [, "—"])[1];
  const pill = v => `<span class="pill ${v > 0 ? "good" : v < 0 ? "bad" : ""}">${lbl(v)}</span>`;
  const m = (v, l) => `<div class="mrow"><div class="flex"><span>${l}</span><b class="${PA.cls(v)}">${v == null ? "—" : (v * 100).toFixed(0)}</b></div>${PA.meter(v == null ? null : (v + 1) / 2)}</div>`;
  $("#anSummary").innerHTML = `<div class="grid g2">
    <div>${m(c.all, "<b>Toplu analist skoru</b>")}${m(c.makro, "Makro")}${m(c.dongu, "Döngü")}${m(c.mikro, "Mikro / Teknik")}
      <div class="sub">${c.n}/${c.total} analist için görüş var: ${c.mine} senin işaretlemen, ${c.ai} Claude taramasından. −100 çok ayı, +100 çok boğa; ağırlıklar kartlardan değiştirilebilir.</div></div>
    <div class="scroll"><table><tr><th>Analist</th><th>Claude tespiti</th><th>Senin görüşün</th><th>Kullanılan</th><th class="r">Ağırlık</th><th class="r">İsabet</th><th class="r">Son paylaşım</th></tr>${(() => { const cs = PA.claudeStance?.(); return cs ? `<tr class="hl"><td><b>Claude</b><div class="sub">otomatik</div></td><td>${pill(cs.v)}<div class="sub">${M.intel?.updated ? PA.fmtDate(M.intel.updated.slice(0, 10)) : ""}</div></td><td>—</td><td>${pill(cs.v)}<div class="sub">günlük tarama</div></td><td class="r">—</td><td class="r">—</td><td class="r sub">—</td></tr>` : ""; })()}${S.analysts.map(a => {
      const sc = (M.intel?.analysts || []).find(x => x.id === a.id || x.name === a.name || (x.handle && a.handle && x.handle.toLowerCase() === a.handle.toLowerCase())); const v = PA.analystView(a);
      const recs = [...tr.filter(t => t.analyst === a.id), ...(a.track || [])].filter(t => t.outcome === "hit" || t.outcome === "miss"); const hit = recs.filter(t => t.outcome === "hit").length;
      const lp = posts.find(p => (p.handle || "").toLowerCase() === (a.handle || "").toLowerCase());
      return `<tr><td><b>${esc(a.name)}</b><div class="sub">${PA.TYPE_LBL[a.type] || a.type}</div></td><td>${pill(sc?.stance)}<div class="sub">${sc?.date ? PA.fmtDate(sc.date) : ""}</div></td><td>${pill(a.stance)}</td>
        <td>${pill(v.stance)}<div class="sub">${v.src || ""}</div></td><td class="r">${(+a.weight).toFixed(1)}</td><td class="r">${recs.length ? `${hit}/${recs.length}` : "—"}</td><td class="r sub">${lp ? PA.fmtDate(lp.date) : "—"}</td></tr>`; }).join("")}</table></div></div>`;
}
PA.renderAnalystSummary = renderAnalystSummary;
async function embedX(handle) {   // X zaman akışı: yalnızca X'in kendi alan adındaki çerçeve (widgets.js sayfada çalışmaz)
  const box = $("#xEmbed"); if (!box) return; box.innerHTML = "";
  box.appendChild(PA.frame(`https://syndication.twitter.com/srv/timeline-profile/screen-name/${encodeURIComponent(handle)}?dnt=true&theme=${PA.themeName?.() || "light"}&chrome=noheader%20nofooter&lang=tr`, 640));
  box.insertAdjacentHTML("beforeend", `<div class="sub mt"><a href="https://x.com/${esc(handle)}" target="_blank" rel="noopener">@${esc(handle)} X'te aç ↗</a> · akış görünmüyorsa X yerleştirmeyi kısıtlamış olabilir.</div>`);
}
PA.renderX = renderX;
document.addEventListener("click", e => {
  const c = e.target.closest("[data-xh]"); if (c) { xSel = c.dataset.xh; renderX(); }
  if (e.target.id === "xEmbedBtn") embedX(xSel);
});

/* ================= Bildirimler ================= */
const A = () => (S.settings.alerts = S.settings.alerts || { enabled: false, movePct: 8, memePct: 25, whaleFlip: true, bigOpt: 5e6, newIntel: true, newX: true, airdrop: true, rules: [] });
const FIRED_KEY = "portfoy-asistani-fired";
let fired = (() => { try { return JSON.parse(localStorage.getItem(FIRED_KEY)) || {}; } catch { return {}; } })();
const saveFired = () => { const cut = Date.now() - 3 * 864e5; for (const k in fired) if (fired[k].t < cut) delete fired[k]; try { localStorage.setItem(FIRED_KEY, JSON.stringify(fired)); } catch { } };
PA.alertLog = [];
async function notify(key, title, body, cooldownH = 12) {
  const f = fired[key]; if (f && Date.now() - f.t < cooldownH * 36e5) return;
  fired[key] = { t: Date.now() }; saveFired();
  /* Cyra (yalnızca sahibin cihazında): sessiz saatler / sessize alınan tür → telefon bildirimi yok, uygulama içi uyarı sürer */
  let gate = "ok"; try { gate = PA.notifyGate?.(key, title, body) || "ok"; } catch { }
  if (gate === "drop") return;
  PA.alertLog.unshift({ t: Date.now(), title, body }); PA.alertLog = PA.alertLog.slice(0, 30);
  PA.toast(`🔔 ${title}`);
  if (gate === "quiet" || !("Notification" in window) || Notification.permission !== "granted") return;
  const nu = new URL(location.href.split("#")[0]); nu.searchParams.set("n", String(key).slice(0, 40)); nu.hash = "canli";
  const opts = { body, icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: key, data: { url: nu.href } };
  /* v486: uygulama ekrandayken bildirim sessiz (bildirim sesi telefonda açık YouTube/Spotify sesini kısıyordu; ekranda zaten toast var) */
  if (!document.hidden) opts.silent = true;
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.showNotification(title, opts); else new Notification(title, opts); } catch { try { new Notification(title, opts); } catch { } }
}
PA.notify = notify;
const day = () => new Date().toISOString().slice(0, 10);
function evaluate() {
  const a = A(); if (!a.enabled) return;
  const L = PA.live || {}; const px = s => { const x = L.px?.[s]; return x && Date.now() - x.at < 120000 ? x.p : (PA.liveList?.("majors") || []).find(c => c.sym === s)?.price; };
  // 1) Fiyat eşikleri
  for (const r of a.rules || []) { const p = px(r.sym); if (!p) continue; const hit = r.op === ">" ? p > r.value : p < r.value;
    const k = `rule:${r.sym}:${r.op}:${r.value}`; if (hit && !r.armed) { r.armed = true; notify(k, `${r.sym} ${r.op === ">" ? "üstüne çıktı" : "altına indi"}: ${PA.num(r.value, 6)}`, `Şu an ${PA.num(p, 6)} $`, 1); PA.save(); }
    else if (!hit && r.armed) { r.armed = false; PA.save(); } }
  // 2) Sert hareketler
  for (const c of PA.liveList?.("majors") || []) { const x = L.px?.[c.sym]; const ch = x && Date.now() - x.at < 120000 && Math.abs(x.p / c.price - 1) < 0.2 ? x.c24 : c.c24;
    if (ch != null && Math.abs(ch) >= a.movePct) notify(`move:${c.sym}:${day()}:${ch > 0 ? "u" : "d"}`, `${c.sym} 24 saatte ${PA.pct(ch)}`, `Majörlerde sert hareket. Fiyat ${PA.num(x?.p || c.price, 6)} $`, 24); }
  for (const key of ["memes", "pumpfun", "rhmeme", "stonk", "platform", "virtuals", "pons"]) for (const c of PA.liveList?.(key) || [])
    if (c.c24 != null && Math.abs(c.c24) >= a.memePct && (c.mcap || 0) > 2e6) notify(`meme:${c.id}:${day()}:${c.c24 > 0 ? "u" : "d"}`, `${c.sym} 24 saatte ${PA.pct(c.c24, 0)}`, `${PA.LIVE_TABS ? "" : ""}${c.name} · piyasa değeri ${PA.big(c.mcap)}`, 24);
  // 3) Kazanan balinaların yön değişimi
  if (a.whaleFlip) for (const coin of ["BTC", "ETH", "HYPE", "SOL"]) { const w = PA.whaleNet?.(coin); if (!w) continue; const side = w.ratio > 0.2 ? "long" : w.ratio < -0.2 ? "short" : "nötr";
    const k = `whaleSide:${coin}`; const prev = localStorage.getItem(k); if (prev && prev !== side) notify(`whale:${coin}:${side}:${day()}`, `Kazanan balinalar ${coin}'de ${side === "long" ? "long'a" : side === "short" ? "short'a" : "nötre"} döndü`, `${w.nLong} long / ${w.nShort} short · net ${PA.big(w.netUsd)}`, 6);
    try { localStorage.setItem(k, side); } catch { } }
  // 4) Büyük opsiyon işlemleri
  for (const cur of ["BTC", "ETH"]) for (const b of PA.flows?.opt?.[cur]?.big || []) if (b.ntl >= a.bigOpt && Date.now() - b.ts < 3 * 36e5)
    notify(`opt:${b.inst}:${b.ts}`, `Büyük opsiyon işlemi: ${b.inst}`, `${b.dir === "buy" ? "Alış" : "Satış"} · nominal ${PA.big(b.ntl)} · prim ${PA.big(b.prem)}${b.block ? " · blok" : ""}`, 48);
  // 5) Günlük rapor, X paylaşımları, airdrop güncellemeleri
  const I = M.intel;
  if (I && a.newIntel) notify(`intel:${I.updated}`, "Günlük Claude raporu hazır", (I.summary || "").slice(0, 180), 9999);
  if (a.newX) for (const p of (M.xfeed?.posts || []).filter(p => PA.myHandles().has(String(p.handle || "").toLowerCase())).slice(0, 30)) notify(`x:${p.url || p.id}`, `@${p.handle} yeni paylaşım`, (p.text || "").slice(0, 180), 9999);
  if (I && a.newX) for (const p of (I.xPosts || []).filter(p => PA.myHandles().has(String(p.handle || "").toLowerCase()))) notify(`x:${p.url || p.handle + p.date + (p.text || "").slice(0, 20)}`, `@${p.handle} yeni paylaşım`, (p.text || "").slice(0, 180), 9999);
  if (I && a.airdrop) for (const u of I.airdrops || []) notify(`air:${u.id}:${u.date}:${(u.update || "").length}`, `${u.id === "variational" ? "Variational" : u.id === "metric" ? "Metric" : u.id} airdrop güncellemesi`, (u.update || "").slice(0, 180), 9999);
}
PA.alertsEvaluate = evaluate;

/* İlk açılışta eski haberler için bildirim yağmuru olmasın: mevcut olayları "görüldü" say */
function primeSeen() {
  if (localStorage.getItem("portfoy-asistani-primed")) return;
  const I = M.intel; if (!I) return;
  fired[`intel:${I.updated}`] = { t: Date.now() }; (I.xPosts || []).forEach(p => fired[`x:${p.url || p.handle + p.date + (p.text || "").slice(0, 20)}`] = { t: Date.now() });
  (M.xfeed?.posts || []).forEach(p => fired[`x:${p.url || p.id}`] = { t: Date.now() });
  (I.airdrops || []).forEach(u => fired[`air:${u.id}:${u.date}:${(u.update || "").length}`] = { t: Date.now() }); saveFired();
  try { localStorage.setItem("portfoy-asistani-primed", "1"); } catch { }
}

/* Ayarlar kartı */
function renderAlerts() {
  const a = A(); const perm = "Notification" in window ? Notification.permission : "unsupported";
  $("#alState").innerHTML = !a.enabled ? '<span class="pill">Kapalı</span>' : perm === "granted" ? '<span class="pill good">Açık</span>' : perm === "denied" ? '<span class="pill bad">Tarayıcı izni reddedildi</span>' : perm === "unsupported" ? '<span class="pill warn">Bu tarayıcı desteklemiyor (iPhone\'da ana ekrana ekleyip oradan aç)</span>' : '<span class="pill warn">İzin bekleniyor</span>';
  $("#alToggle").textContent = a.enabled ? "Bildirimleri kapat" : "Bildirimleri aç";
  $("#alMove").value = a.movePct; $("#alMeme").value = a.memePct; $("#alBig").value = a.bigOpt / 1e6;
  ["whaleFlip", "newIntel", "newX", "airdrop"].forEach(k => { $("#al_" + k).checked = !!a[k]; });
  $("#alRules").innerHTML = (a.rules || []).length ? a.rules.map((r, i) => `<span class="chip">${esc(r.sym)} ${r.op === ">" ? "≥" : "≤"} ${PA.num(r.value, 6)} <button class="ghost" data-alrdel="${i}" aria-label="Sil">✕</button></span>`).join("") : '<span class="sub">Fiyat alarmı yok.</span>';
  $("#alLog").innerHTML = PA.alertLog.length ? PA.alertLog.slice(0, 8).map(l => `<div class="sub">${new Date(l.t).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} · <b>${esc(l.title)}</b> ${esc(l.body)}</div>`).join("") : '<div class="sub">Henüz bildirim yok.</div>';
}
PA.renderAlerts = () => { renderAlerts(); renderNtfy(); };
/* v385: bildirim konusu GİZLİ. Depoda (herkese açık data/notify.json) durmaz; yalnızca bu cihazda (localStorage "pa-ntfy", şifreli yedeğe girer)
   ve GitHub'da NTFY_TOPIC gizli ayarında. Konuyu bilen herkes bildirimlerini okuyabilir: kimseyle paylaşma. */
const NK = "pa-ntfy";
PA.ntfyTopic = () => { try { return localStorage.getItem(NK) || ""; } catch { return ""; } };
const newTopic = () => "cyb-" + [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("");
function renderNtfy() {
  const t = PA.ntfyTopic(), el = $("#ntfyBox"); if (!el) return;
  const st = M.alerts_state, repo = PA.GH_REPO || "duman275/Terminal", sec = `https://github.com/${repo}/settings/secrets/actions`;
  el.innerHTML = t ? `<div class="sub" style="margin-bottom:6px">🔒 Gizli bildirim konun bu cihazda kayıtlı. Konuyu bilen herkes bildirimlerini okuyabilir: kimseyle paylaşma, ekran görüntüsüne koyma.</div>
    <ol class="slist">
      <li><b>GitHub'a koy (bir kez):</b> <a href="${sec}/new" target="_blank" rel="noopener">Gizli ayar ekle ↗</a> → Name: <code>NTFY_TOPIC</code>, Secret: aşağıdaki konu. Zaten varsa <a href="${sec}" target="_blank" rel="noopener">listeden</a> NTFY_TOPIC → güncelle.</li>
      <li><b>Telefona abone ol:</b> ücretsiz <b>ntfy</b> uygulamasında <b>+</b> → sunucu ntfy.sh → konu adı:
        <div class="row" style="margin-top:6px;align-items:center;gap:6px"><code class="mono" id="ntfyTopic">${esc(t)}</code><button class="btn sm" id="ntfyCopy">Kopyala</button></div>
        Eski konuya (portfoy-asistani-…) aboneysen ondan çık; o konu herkese açıktı.</li>
      <li>Bitti. Uygulama kapalıyken de bildirim gelir (saatte bir kontrol).</li></ol>
    <div class="sub">Son kontrol: ${st?.lastRun ? PA.ago(st.lastRun) : "henüz yok"}${st?.lastSent?.length ? ` · son ${st.lastSent.length} bildirim` : ""}.</div>
    <details style="margin-top:6px"><summary class="sub">Konuyu değiştir</summary><div class="row" style="gap:6px;margin-top:6px"><input id="ntfyIn" placeholder="başka cihazdaki konuyu yapıştır" style="flex:1;min-width:160px"><button class="btn sm" id="ntfySave">Kaydet</button><button class="btn sm" id="ntfyNew">Yeni konu üret</button></div><div class="sub">Yeni konu üretirsen GitHub'daki NTFY_TOPIC'i ve ntfy aboneliğini de değiştirmen gerekir.</div></details>`
    : `<div class="sub" style="margin-bottom:6px">🔒 Bildirimler gizli bir konu adıyla gelir. Konu yalnızca bu cihazda ve GitHub'daki gizli ayarda durur, depoda yazmaz.</div>
    <div class="row" style="gap:6px"><button class="btn pri" id="ntfyNew">Gizli bildirim konusu oluştur</button></div>
    <div class="row" style="gap:6px;margin-top:6px"><input id="ntfyIn" placeholder="ya da başka cihazdaki konuyu yapıştır" style="flex:1;min-width:160px"><button class="btn sm" id="ntfySave">Kaydet</button></div>`;
  $("#ntfyCopy")?.addEventListener("click", () => { try { navigator.clipboard.writeText(t).then(() => PA.toast("Konu adı kopyalandı")); } catch { const r = document.createRange(); r.selectNode($("#ntfyTopic")); getSelection().removeAllRanges(); getSelection().addRange(r); } });
  $("#ntfyNew")?.addEventListener("click", () => { if (t && !confirm("Yeni konu üretilsin mi? GitHub'daki NTFY_TOPIC ve ntfy aboneliğini de yenisiyle değiştirmen gerekecek.")) return; try { localStorage.setItem(NK, newTopic()); } catch { } renderNtfy(); try { PA.cyraVega?.sync?.(); } catch { } PA.toast?.("Gizli konu oluşturuldu"); });
  $("#ntfySave")?.addEventListener("click", () => { const v = ($("#ntfyIn")?.value || "").trim(); if (!/^[A-Za-z0-9_-]{12,64}$/.test(v)) { PA.toast?.("Konu 12–64 harf/rakam/-/_ olmalı"); return; } try { localStorage.setItem(NK, v); } catch { } renderNtfy(); try { PA.cyraVega?.sync?.(); } catch { } PA.toast?.("Konu kaydedildi"); });
}
$("#alToggle").onclick = async () => { const a = A();
  if (!a.enabled) { if ("Notification" in window && Notification.permission === "default") { try { await Notification.requestPermission(); } catch { } } a.enabled = true; primeSeen(); }
  else a.enabled = false; PA.save(); renderAlerts(); };
$("#alTest").onclick = () => { fired["test"] = null; delete fired["test"]; notify("test:" + Date.now(), "Test bildirimi", "Bildirimler çalışıyor.", 0); setTimeout(renderAlerts, 300); };
["alMove", "alMeme", "alBig"].forEach(id => $("#" + id).addEventListener("change", e => { const a = A(); const v = parseFloat(e.target.value);
  if (id === "alMove" && v > 0) a.movePct = v; if (id === "alMeme" && v > 0) a.memePct = v; if (id === "alBig" && v > 0) a.bigOpt = v * 1e6; PA.save(); }));
["whaleFlip", "newIntel", "newX", "airdrop"].forEach(k => $("#al_" + k).addEventListener("change", e => { A()[k] = e.target.checked; PA.save(); }));
$("#alAdd").onclick = () => { const sym = $("#alSym").value.trim().toUpperCase(), op = $("#alOp").value, value = parseFloat($("#alVal").value);
  if (!sym || !(value > 0)) return PA.toast("Sembol ve fiyat gir."); A().rules.push({ sym, op, value }); PA.save(); $("#alSym").value = ""; $("#alVal").value = ""; renderAlerts(); };
$("#alRules").addEventListener("click", e => { const b = e.target.closest("[data-alrdel]"); if (b) { A().rules.splice(+b.dataset.alrdel, 1); PA.save(); renderAlerts(); } });

PA.alertsStart = () => { setInterval(() => { if (!document.hidden || A().enabled) try { evaluate(); } catch (e) { console.error(e); } }, 15000); };
})();
