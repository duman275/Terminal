/* Tek tuşla işlem: Cüzdanlar ve Otomatik Bot sekmelerinin en üstünde (#qtCuz, #qtBot).
   Coin, tutar, kaldıraç, stop % (fiyat mesafesi) ve hedef R:R seçilir; LONG / SHORT tek dokunuşla piyasa emri + borsada stop/hedef.
   Ayarlar yalnızca bu cihazda (localStorage "pa-qt"). İşlem anahtarı PA.hlx'te kalır (PIN'li); bu dosya anahtarı görmez.
   Güvenlik: terminalin "onaysız tek tık" ayarına uyar; stop yoksa ya da kayıp hesabın risk sınırını aşarsa her durumda onay ister; emir üst sınırı (maxUsd) X.order'da. */
(() => {
const { $, esc } = PA; const X = PA.hlx || (PA.hlx = {});
const K = "pa-qt";
const ld = () => { try { return JSON.parse(localStorage.getItem(K) || "{}"); } catch { return {}; } };
const Q = { cfg: { coin: "BTC", usd: 25, lev: 5, sl: 3, rr: 3, ...ld() }, px: {}, S: null, sAt: 0, busy: false, msg: null };
const save = () => { try { localStorage.setItem(K, JSON.stringify(Q.cfg)); } catch { } };
const ui = () => { try { return JSON.parse(localStorage.getItem("pa-hl-ui") || "{}"); } catch { return {}; } };
const COINS = ["BTC", "ETH", "SOL", "HYPE", "XRP", "DOGE"];
const SIZES = [12, 25, 50, 100, 250, 500];
const LEVS = [1, 2, 3, 5, 10, 20];
const SLS = [[0, "Yok"], [1, "%1"], [2, "%2"], [3, "%3"], [5, "%5"], [8, "%8"]];
const RRS = [[0, "Yok"], [2, "1:2"], [3, "1:3"], [4, "1:4"]];
const FEE = 0.00045 * 2;   // giriş + çıkış (alıcı ücreti, yaklaşık)
const active = () => ["cuzdan", "bot"].includes(PA.curTab?.());
const fp = v => !(v > 0) ? "—" : v >= 1000 ? PA.num(v, 1) : v >= 1 ? PA.num(v, v >= 100 ? 2 : 3) : PA.num(v, 6);
const usd = (v, d = 2) => v == null || !isFinite(v) ? "—" : PA.num(v, d) + " $";
const eqOf = S => S ? Math.max(S.eq || 0, 0) + Math.max(S.usdcSpot || 0, 0) : null;
const posOf = coin => Q.S?.positions?.find(p => p.coin === coin && p.szi) || null;
const say = (m, bad) => { Q.msg = { m, bad, t: Date.now() }; draw(); };

function calc(buy) {
  const c = Q.cfg, p = Q.px[c.coin]; if (!(p > 0)) return null; const d = buy ? 1 : -1, s = c.sl / 100;
  const sl = c.sl ? p * (1 - d * s) : null, tp = c.sl && c.rr ? p * (1 + d * s * c.rr) : null;
  return { p, sl, tp, loss: c.sl ? c.usd * (s + FEE) : null, gain: tp ? c.usd * (s * c.rr - FEE) : null, margin: c.usd / c.lev, liqClose: c.sl && s >= 0.9 / c.lev };
}

function seg(attr, list, cur) { return `<div class="seg seg-sm">${list.map(([v, n]) => `<button type="button" data-${attr}="${esc(String(v))}" class="${String(v) === String(cur) ? "on" : ""}">${esc(n)}</button>`).join("")}</div>`; }

function status() {
  const ag = X.agent?.();
  if (!ag) return `<div class="note">Bu cihazda işlem terminali kurulu değil (anahtar her cihazda ayrı durur). <button class="btn sm" type="button" data-qtsetup>Terminali kur</button></div>`;
  if (!ag.unlocked) return `<div class="row qtpin" style="gap:6px;align-items:center;flex-wrap:wrap"><span class="pill bad">kilitli</span><input class="qtPin" type="password" inputmode="numeric" autocomplete="off" placeholder="PIN" style="width:110px"><button class="btn pri sm" type="button" data-qtunlock>Kilidi aç</button></div>`;
  const left = X.lockLeft?.() || 0;
  return `<span class="pill good">hazır</span> <span class="sub">kilit ${left ? Math.ceil(left / 60e3) + " dk sonra" : "açık"} · ${ui().confirm === false ? "onaysız tek tık açık" : "her emirde onay sorar"}</span>`;
}

/* değişen kısımlar (fiyat, özet, pozisyon, mesaj): yerinde yazılır, yazı kutuları bozulmaz */
function dynHtml() {
  const c = Q.cfg, L = calc(true), Sh = calc(false), eq = eqOf(Q.S), p = posOf(c.coin), lim = eq > 0 ? eq * (ui().riskMax ?? 0.03) : null;
  const px = Q.px[c.coin];
  const sum = !L ? `<span class="sub">${esc(c.coin)} fiyatı alınıyor…</span>` : `
    <table class="compact"><tr><td>Fiyat</td><td class="r"><b class="mono">${fp(px)}</b></td></tr>
    <tr><td>Büyüklük</td><td class="r">${usd(c.usd, 0)} · ${c.lev}x · teminat ~${usd(L.margin)}</td></tr>
    ${c.sl ? `<tr><td>Stop olursa</td><td class="r neg">−${usd(L.loss)}${eq > 0 ? ` <span class="sub">(hesabın %${PA.num(L.loss / eq * 100, 1)})</span>` : ""}</td></tr>` : `<tr><td>Stop</td><td class="r neg">yok — zarar sınırsız (likidasyona kadar)</td></tr>`}
    ${L.gain != null ? `<tr><td>Hedef olursa</td><td class="r pos">+${usd(L.gain)}</td></tr>` : ""}
    ${c.sl ? `<tr><td>LONG stop / hedef</td><td class="r mono">${fp(L.sl)} / ${L.tp ? fp(L.tp) : "—"}</td></tr><tr><td>SHORT stop / hedef</td><td class="r mono">${fp(Sh.sl)} / ${Sh.tp ? fp(Sh.tp) : "—"}</td></tr>` : ""}</table>
    ${L.liqClose ? `<div class="note neg">Stop %${c.sl}, ${c.lev}x kaldıraçta likidasyona çok yakın: kaldıracı düşür.</div>` : ""}
    ${lim && L.loss > lim ? `<div class="note">Kayıp risk sınırını (%${PA.num((ui().riskMax ?? 0.03) * 100, 0)} = ${usd(lim)}) aşıyor; emirde ayrıca onay istenir.</div>` : ""}`;
  const pos = p ? (() => { const up = px ? p.szi * (px - p.entry) : p.upnl;
    return `<div class="stat mt"><div class="k">Açık pozisyon · ${esc(p.coin)}</div><div class="v sm"><span class="pill ${p.szi > 0 ? "good" : "bad"}">${p.szi > 0 ? "LONG" : "SHORT"} ${p.lev || ""}x</span>
      ${PA.num(Math.abs(p.szi), 4)} @ ${fp(p.entry)} · <b class="${up >= 0 ? "pos" : "neg"}">${up >= 0 ? "+" : ""}${usd(up)}</b></div>
      <div class="row" style="gap:6px;margin-top:6px"><button class="btn sm" type="button" data-qtclose="1">Tamamını kapat</button><button class="btn sm" type="button" data-qtclose="0.5">Yarısını kapat</button><button class="btn sm" type="button" data-qttpsl>TP/SL düzenle</button></div></div>`; })() : "";
  const acct = eq != null ? `<span class="sub">Hesap: ${usd(eq)}${Q.S?.positions?.length ? ` · ${Q.S.positions.length} açık pozisyon` : ""}</span>` : "";
  const msg = Q.msg && Date.now() - Q.msg.t < 120e3 ? `<div class="note ${Q.msg.bad ? "neg" : ""}">${esc(Q.msg.m)}</div>` : "";
  const line = L ? `<b>${esc(c.coin)}</b> <b class="mono">${fp(px)}</b> · ${usd(c.usd, 0)} · ${c.lev}x · ${c.sl ? `stop %${c.sl} <span class="neg">−${usd(L.loss)}</span>` : '<span class="neg">stop yok</span>'}${L.gain != null ? ` · hedef 1:${c.rr} <span class="pos">+${usd(L.gain)}</span>` : ""}` : `<span class="sub">${esc(c.coin)} fiyatı alınıyor…</span>`;
  return { st: status(), line, sum, pos, acct, msg };
}

function shell() {
  const c = Q.cfg; const other = !COINS.includes(c.coin);
  return `<div class="flex"><h2 style="margin:0">Tek tuşla işlem <span class="sub">Hyperliquid</span></h2><span data-qd="acct"></span></div>
    <div class="mt" data-qd="st"></div>
    <div class="qtrow mt"><span class="k">Coin</span>${seg("qtc", COINS.map(x => [x, x]), c.coin)}
      <input class="qtCoinIn" placeholder="Başka (ör. AVAX)" value="${other ? esc(c.coin) : ""}" autocapitalize="characters" style="width:130px"></div>
    <div class="qtline mt" data-qd="line"></div>
    <div class="row qtgos mt"><button class="qtgo l" type="button" data-qtgo="1">LONG<small>${esc(c.coin)} al</small></button><button class="qtgo s" type="button" data-qtgo="0">SHORT<small>${esc(c.coin)} sat</small></button></div>
    <div data-qd="msg"></div><div data-qd="pos"></div>
    <div class="qtrow"><span class="k">Tutar</span>${seg("qtu", SIZES.map(v => [v, v + " $"]), c.usd)}
      <input class="qtUsdIn" data-num inputmode="decimal" placeholder="$" value="${SIZES.includes(c.usd) ? "" : c.usd}" style="width:80px"></div>
    <div class="qtrow"><span class="k">Kaldıraç</span>${seg("qtl", LEVS.map(v => [v, v + "x"]), c.lev)}</div>
    <div class="qtrow"><span class="k">Stop</span>${seg("qts", SLS, c.sl)}<span class="sub">fiyat mesafesi</span></div>
    <div class="qtrow"><span class="k">Hedef</span>${seg("qtr", c.sl ? RRS : [[0, "Yok"]], c.sl ? c.rr : 0)}<span class="sub">kâr : risk</span></div>
    <div class="mt" data-qd="sum"></div>
    <p class="sub mt">Piyasa emri; stop ve hedef emirle birlikte borsaya konur. Stop % fiyatın ne kadar ters gideceğidir (teminat değil). Yatırım tavsiyesi değildir.</p>`;
}

function draw() {
  for (const el of [$("#qtCuz"), $("#qtBot")]) { if (!el || el.offsetParent === null) continue;
    const key = JSON.stringify(Q.cfg); if (el._k !== key || !el.firstChild) { el._k = key; el.innerHTML = shell(); el._d = {}; }
    const h = dynHtml(); for (const [k, v] of Object.entries(h)) { if (el._d[k] === v) continue; const t = el.querySelector(`[data-qd="${k}"]`);
      if (!t || (k === "st" && document.activeElement?.matches?.(".qtPin") && t.contains(document.activeElement))) continue; t.innerHTML = v; el._d[k] = v; }
    el.querySelectorAll(".qtgo").forEach(b => b.classList.toggle("off", !X.agent?.()?.unlocked || Q.busy)); }
}

async function tick(force) {
  if (!force && (!active() || document.hidden)) return;
  const c = Q.cfg.coin;
  try { Q.px[c] = await X.mid(c); } catch { }
  const ag = X.agent?.();
  if (ag && (force || Date.now() - Q.sAt > 12e3)) { Q.sAt = Date.now(); try { Q.S = await X.state(ag.user); } catch { } }
  draw();
}

async function go(buy) {
  const ag = X.agent?.();
  if (!ag) { alert("Bu cihazda işlem terminali kurulu değil.\nİşlem anahtarı her cihazda ayrı durur: Cüzdanlar → Hyperliquid işlem terminali → Terminali kur (ya da başka cihazdaki aktarım koduyla)."); return; }
  if (!ag.unlocked) { alert("Terminal kilitli.\nKarttaki PIN kutusuna PIN'ini yaz ve \"Kilidi aç\"a dokun."); document.querySelector(".qtPin")?.focus(); return; }
  if (Q.busy) return;
  const c = { ...Q.cfg }, u = ui();
  let M; try { M = (await X.meta()).coins[c.coin]; Q.px[c.coin] = await X.mid(c.coin); } catch (e) { say("Fiyat alınamadı: " + (e.message || e), true); return; }
  if (!M || M.delisted) { say(`${c.coin} Hyperliquid'de işlem görmüyor`, true); return; }
  const lev = Math.min(c.lev, M.maxLev || c.lev); if (lev !== c.lev) Q.cfg.lev = lev;
  const v = calc(buy); if (!v) { say("Fiyat yok", true); return; }
  const eq = eqOf(Q.S), lim = eq > 0 ? eq * (u.riskMax ?? 0.03) : null, risky = !c.sl || (lim != null && v.loss > lim);
  const txt = [`${c.coin} ${buy ? "LONG" : "SHORT"} · piyasa emri`, `Büyüklük ${usd(c.usd, 0)} · ${lev}x · teminat ~${usd(c.usd / lev)}`,
    c.sl ? `Stop ${fp(v.sl)} (%${c.sl}) → kayıp ~${usd(v.loss)}` : "STOP YOK: zarar sınırsız (likidasyona kadar)", v.tp ? `Hedef ${fp(v.tp)} → kâr ~${usd(v.gain)}` : "Hedef yok"].join("\n");
  if (u.confirm !== false || risky) {
    const warn = !c.sl ? "\n\n⚠ Stop seçilmedi." : risky ? `\n\n⚠ Kayıp hesabın %${PA.num(v.loss / eq * 100, 1)}'i (sınır %${PA.num((u.riskMax ?? 0.03) * 100, 0)}).` : "";
    if (!confirm(txt + warn + "\n\nGönderilsin mi?")) return; }
  Q.busy = true; say("Gönderiliyor…");
  try {
    await X.leverage(c.coin, lev, (u.cross ?? true) && !M.onlyIso).catch(() => { });
    const r = await X.order({ coin: c.coin, buy, usd: c.usd, kind: "market", slip: u.slip ?? 0.01, tp: v.tp || undefined, sl: v.sl || undefined });
    const f = r.res?.data?.statuses?.[0]?.filled;
    const m = f ? `Gerçekleşti: ${buy ? "LONG" : "SHORT"} ${f.totalSz} ${c.coin} @ ${fp(+f.avgPx)}${v.sl ? " · stop" : ""}${v.tp ? " + hedef kuruldu" : ""}` : "Emir gönderildi (dolum bekleniyor)";
    say(m); PA.toast?.(m);
  } catch (e) { const t = String(e.message || e); say("HATA: " + t + (/margin|insufficient/i.test(t) ? " — teminat yetersiz: tutarı düşür ya da kaldıracı artır; para spot'taysa Cüzdanlar'dan Perps'e aktar." : /API Wallet|does not exist/i.test(t) ? " — işlem anahtarı borsada onaylı değil: Cüzdanlar → Güvenlik → Anahtarı borsada kontrol et." : ""), true); }
  finally { Q.busy = false; Q.sAt = 0; tick(true); }
}

async function closePos(frac) {
  const p = posOf(Q.cfg.coin); if (!p) return; const ag = X.agent?.(); if (!ag?.unlocked) { alert("Terminal kilitli: önce PIN ile aç."); return; }
  if (!confirm(`${p.coin} ${p.szi > 0 ? "LONG" : "SHORT"} pozisyonunun ${frac >= 1 ? "tamamı" : "yarısı"} piyasa emriyle kapatılsın mı?`)) return;
  Q.busy = true; say("Kapatılıyor…");
  try { const r = await X.close(p.coin, frac, ui().slip ?? 0.01); const f = r.res?.data?.statuses?.[0]?.filled; const m = f ? `Kapatıldı: ${f.totalSz} @ ${fp(+f.avgPx)}` : "Kapatma emri gönderildi"; say(m); PA.toast?.(m); }
  catch (e) { say("HATA: " + (e.message || e), true); } finally { Q.busy = false; Q.sAt = 0; tick(true); }
}

const setCoin = v => { v = String(v || "").trim(); if (!v) return; const up = v.includes(":") ? v.split(":")[0].toLowerCase() + ":" + v.split(":")[1].toUpperCase() : v.toUpperCase();
  if (up === Q.cfg.coin) return; Q.cfg.coin = up; save(); draw(); tick(true); };
document.addEventListener("click", e => {
  const t = e.target.closest("[data-qtc],[data-qtu],[data-qtl],[data-qts],[data-qtr],[data-qtgo],[data-qtclose],[data-qtunlock],[data-qtsetup],[data-qttpsl]"); if (!t || !t.closest("#qtCuz,#qtBot")) return;
  const d = t.dataset;
  if (d.qtc) return setCoin(d.qtc);
  if (d.qtu) { Q.cfg.usd = +d.qtu; save(); return draw(); }
  if (d.qtl) { Q.cfg.lev = +d.qtl; save(); return draw(); }
  if (d.qts != null) { Q.cfg.sl = +d.qts; save(); return draw(); }
  if (d.qtr != null) { Q.cfg.rr = +d.qtr; save(); return draw(); }
  if (d.qtgo != null) return go(d.qtgo === "1");
  if (d.qtclose) return closePos(+d.qtclose);
  if (d.qttpsl != null) { const p = posOf(Q.cfg.coin); if (p && PA.hlTpEdit) PA.hlTpEdit(p.coin, p, (Q.S?.orders || []).filter(o => o.coin === p.coin)); return; }
  if (d.qtsetup != null) { location.hash = "#cuzdan"; setTimeout(() => $("#hlTermTop")?.closest(".card")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300); return; }
  if (d.qtunlock != null) { const inp = t.closest(".qtpin")?.querySelector(".qtPin"); const pin = inp?.value || ""; if (!pin) { inp?.focus(); return; }
    t.disabled = true; X.unlock(pin).then(() => { say("Kilit açıldı"); PA.render?.(); }).catch(er => say(String(er.message || er), true)).finally(() => { t.disabled = false; if (inp) inp.value = ""; draw(); }); }
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches?.(".qtPin")) e.target.closest(".qtpin")?.querySelector("[data-qtunlock]")?.click(); });
document.addEventListener("change", e => {
  if (e.target.matches?.(".qtCoinIn")) return setCoin(e.target.value);
  if (e.target.matches?.(".qtUsdIn")) { const v = PA.parseNum ? PA.parseNum(e.target.value) : parseFloat(e.target.value); if (v >= 10) { Q.cfg.usd = Math.round(v * 100) / 100; save(); draw(); } else PA.toast?.("En küçük emir 10 $"); }
});
document.addEventListener("hl-lock", () => draw());

/* sekme açılınca kartı en üstte tut ve hemen yenile */
const wrap = (k, id) => { const v = PA.views[k]; PA.views[k] = (...a) => { const r = v?.(...a); const el = $("#" + id), sec = $("#t-" + k);
  if (el && sec) { const first = k === "cuzdan" ? $("#st-cuzdan") : null; if (first ? first.nextElementSibling !== el : sec.firstElementChild !== el) first ? first.after(el) : sec.prepend(el); }
  draw(); tick(true); return r; }; };
wrap("cuzdan", "qtCuz"); wrap("bot", "qtBot");
setInterval(() => tick(), 3000);
PA.quickTrade = { draw, tick, Q };
})();
