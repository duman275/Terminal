/* Tek tuşla işlem: Panel ve Cüzdanlar sekmelerinde (#qtPanel, #qtCuz).
   Coin, tutar, kaldıraç, stop % (fiyat mesafesi) ve hedef R:R seçilir; LONG / SHORT tek dokunuşla piyasa emri + borsada stop/hedef.
   Ayarlar yalnızca bu cihazda (localStorage "pa-qt"). İşlem anahtarı PA.hlx'te kalır (PIN'li); bu dosya anahtarı görmez.
   Güvenlik: terminalin "onaysız tek tık" ayarına uyar; stop yoksa ya da kayıp hesabın risk sınırını aşarsa her durumda onay ister; emir üst sınırı (maxUsd) X.order'da. */
(() => {
const { $, esc } = PA; const X = PA.hlx || (PA.hlx = {});
const K = "pa-qt";
const ld = () => { try { return JSON.parse(localStorage.getItem(K) || "{}"); } catch { return {}; } };
const Q = { cfg: { coin: "BTC", usd: 25, lev: 5, sl: 3, rr: 3, ...ld() }, px: {}, S: null, sAt: 0, busy: false, msg: null };
const save = () => { try { localStorage.setItem(K, JSON.stringify(Q.cfg)); } catch { } };
const UI = { v: null, at: 0 };
const ui = () => { if (UI.v && Date.now() - UI.at < 2e3) return UI.v; try { UI.v = JSON.parse(localStorage.getItem("pa-hl-ui") || "{}"); } catch { UI.v = {}; } UI.at = Date.now(); return UI.v; };
const COINS = ["BTC", "ETH", "SOL", "HYPE"];
const SIZES = [12, 25, 50, 100, 250, 500];
const LEVS = [1, 2, 3, 5, 10, 20];
const SLS = [[0, "Yok"], [1, "%1"], [2, "%2"], [3, "%3"], [5, "%5"], [8, "%8"]];
const RRS = [[0, "Yok"], [2, "1:2"], [3, "1:3"], [4, "1:4"]];
const FEE = 0.00045 * 2;   // giriş + çıkış (alıcı ücreti, yaklaşık)
const active = () => { const t = PA.curTab?.(); return t === "cuzdan" || t === "panel" && PA.ekranda?.("qtPanel") !== false; };   /* kart ekranda değilse veri de inmez */
const TABEL = { cuzdan: "#qtCuz", panel: "#qtPanel" };
const fp = v => !(v > 0) ? "—" : v >= 1000 ? PA.num(v, 1) : v >= 1 ? PA.num(v, v >= 100 ? 2 : 3) : PA.num(v, 6);
const usd = (v, d = 2) => v == null || !isFinite(v) ? "—" : PA.num(v, d) + " $";
const eqOf = S => S ? (S.equity ?? Math.max(S.eq || 0, 0) + Math.max(S.usdcSpot || 0, 0)) : null;   // tek teminatta yalnızca spot USDC (hltrade X.state)
const posOf = coin => Q.S?.positions?.find(p => p.coin === coin && p.szi) || null;
/* canlı fiyat: Hyperliquid WebSocket bbo (en iyi alış/satış), yalnızca kartın sekmesi açıkken; çıkınca 60 sn sonra kapanır */
const W = { ws: null, coin: null, at: 0, bid: 0, ask: 0, retry: 2, next: 0, closeT: null, ping: null, ctx: {}, ctxAt: 0, last: 0, t: null };
const subMsg = (c, on) => JSON.stringify({ method: on ? "subscribe" : "unsubscribe", subscription: { type: "bbo", coin: c } });
function soon() { if (W.t) return; W.t = setTimeout(() => { W.t = null; W.last = Date.now(); draw(); }, Math.max(0, 300 - (Date.now() - W.last))); }
function wsOn() {
  if (!active() || document.hidden) { const bk = PA.curTab?.() === "panel" && !document.hidden ? 5e3 : 60e3; if (W.ws && !W.closeT) W.closeT = setTimeout(() => { W.closeT = null; const w = W.ws; W.ws = null; W.coin = null; try { w?.close(); } catch { } }, bk); return; }
  clearTimeout(W.closeT); W.closeT = null; const c = Q.cfg.coin;
  /* v455: telefon uykudan dönünce bağlantı "açık görünüp ölü" kalabiliyor (BTC'de saniyede ~10 mesaj gelir): 8 sn sessizse hemen yeniden bağlan */
  if (W.ws && W.ws.readyState === 1 && W.coin === c && W.at && Date.now() - W.at > (c.includes(":") ? 30e3 : 8e3)) { const w = W.ws; W.ws = null; W.coin = null; clearInterval(W.ping); W.retry = 2; W.next = 0; try { w.onclose = null; w.close(); } catch { } }
  if (W.ws && W.ws.readyState === 3) { W.ws = null; W.coin = null; }
  if (W.ws) { if (W.ws.readyState === 1 && W.coin !== c) { if (W.coin) W.ws.send(subMsg(W.coin, false)); W.ws.send(subMsg(c, true)); W.coin = c; } return; }
  if (Date.now() < W.next || typeof WebSocket === "undefined") return;
  const ws = W.ws = new WebSocket("wss://api.hyperliquid.xyz/ws");
  ws.onopen = () => { W.retry = 2; W.coin = Q.cfg.coin; ws.send(subMsg(W.coin, true)); W.ping = setInterval(() => ws.readyState === 1 && ws.send('{"method":"ping"}'), 30e3); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.channel !== "bbo") return;
    const q = m.data?.bbo, c = m.data?.coin; if (c !== Q.cfg.coin || !q?.[0] || !q?.[1]) return;
    W.bid = +q[0].px; W.ask = +q[1].px; Q.px[c] = (W.bid + W.ask) / 2; W.at = Date.now(); soon(); };
  ws.onclose = () => { clearInterval(W.ping); if (W.ws === ws) { W.ws = null; W.coin = null; W.next = Date.now() + W.retry * 1000; W.retry = Math.min(W.retry * 2, 120); } };
}
/* 24 sa değişim ve fonlama: metaAndAssetCtxs (ortak önbellek), 30 sn'de bir */
async function loadCtx(force) {
  if (!force && Date.now() - W.ctxAt < 30e3) return; W.ctxAt = Date.now();
  const c = Q.cfg.coin, dex = c.includes(":") ? c.split(":")[0] : "";
  try { const [m, ctx] = await PA.hlCtx(dex, 30e3); const i = m.universe.findIndex(u => u.name === c || u.name === c.split(":").pop()); if (i >= 0) W.ctx[c] = ctx[i]; } catch { }
}
const say = (m, bad) => { Q.msg = { m, bad, t: Date.now() }; draw(); };

function calc(buy) {
  const c = Q.cfg, p = Q.px[c.coin]; if (!(p > 0)) return null; const d = buy ? 1 : -1, s = c.sl / 100;
  const sl = c.sl ? p * (1 - d * s) : null, tp = c.sl && c.rr ? p * (1 + d * s * c.rr) : null;
  return { p, sl, tp, loss: c.sl ? c.usd * (s + FEE) : null, gain: tp ? c.usd * (s * c.rr - FEE) : null, margin: c.usd / c.lev, liqClose: c.sl && s >= 0.9 / c.lev };
}

const ico = x => PA.coinIcon ? PA.coinIcon({ sym: x.includes(":") ? x.split(":")[1] : x }, 18) : "";
function sel(k, list, cur, custom) {
  const has = list.some(([v]) => String(v) === String(cur));
  return `<select class="qtSel" data-qk="${k}" aria-label="${k}">${has ? "" : `<option value="${esc(String(cur))}" selected>${esc(custom(cur))}</option>`}${list.map(([v, n]) => `<option value="${esc(String(v))}"${String(v) === String(cur) ? " selected" : ""}>${esc(n)}</option>`).join("")}${k === "usd" ? '<option value="x">Başka tutar…</option>' : ""}</select>`;
}

function status() {
  const ag = X.agent?.();
  if (!ag) return `<div class="qtbar"><span class="qtdot off"></span><span>Bu cihazda terminal kurulu değil</span><button class="btn sm" type="button" data-qtsetup>Kur</button></div>`;
  if (!ag.unlocked) return `<div class="qtbar qtpin"><span class="qtdot warn"></span><span>Kilitli</span><input class="qtPin" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="PIN / şifre"><button class="btn pri sm" type="button" data-qtunlock>Aç</button></div>`;
  const left = X.lockLeft?.() || 0, m = Math.ceil(left / 60e3), lk = !left ? "açık" : m >= 518400 ? Math.round(m / 525600) + " yıl" : m >= 129600 ? Math.round(m / 43800) + " ay" : m >= 2880 ? Math.round(m / 1440) + " gün" : m >= 120 ? Math.round(m / 60) + " sa" : m + " dk";
  /* v479: hesapta işlem teminatı (USDC) yoksa emir reddedileceği önceden söylenir */
  const eq = eqOf(Q.S), tot = +Q.S?.total || 0;
  const warn = Q.S && !(eq >= 1) ? `<div class="note warn" style="margin-top:6px;padding:6px 10px">Hesapta işlem teminatı yok (USDC ${usd(eq || 0)}): emir borsada reddedilir.${tot >= 1 ? ` Spot'ta ${usd(tot)} değerinde token var; işlem için USDC gerekir.` : " Hyperliquid hesabına USDC yatır (Cüzdanlar → Terminal → Yatır)."}</div>` : "";
  return `<div class="qtbar"><span class="qtdot on"></span><span>Hazır</span><span class="sub">· ${ui().confirm === false ? "onaysız" : "onaylı"} · kilit ${lk} kaldı</span></div>${warn}`;
}

/* değişen kısımlar (fiyat, özet, pozisyon, mesaj): yerinde yazılır, seçim kutuları bozulmaz */
function dynHtml() {
  const c = Q.cfg, L = calc(true), Sh = calc(false), eq = eqOf(Q.S), p = posOf(c.coin), rm = ui().riskMax ?? 0.03, lim = eq > 0 ? eq * rm : null;
  const px = Q.px[c.coin];
  const price = px > 0 ? `<span class="mono">${fp(px)}</span>` : `<span class="sub">…</span>`;
  const cx = W.ctx[c.coin], prev = +cx?.prevDayPx, ch = px > 0 && prev > 0 ? (px / prev - 1) * 100 : null, fr = cx ? +cx.funding : null;
  const age = W.at && W.coin === c.coin ? (Date.now() - W.at) / 1000 : null;
  Q.dot = age == null || age > 60 ? "livedot off" : age > 15 ? "livedot warn" : "livedot";
  const live = `${age != null && age < 60 ? "canlı" : "gecikmeli"}`
    + (ch != null ? ` · 24 sa <b class="${ch >= 0 ? "pos" : "neg"}">${ch >= 0 ? "+" : ""}${PA.num(ch, 2)}%</b>` : "")
    + (age != null && age < 60 && W.bid ? ` · <span class="mono">${fp(W.bid)} / ${fp(W.ask)}</span>` : "")
    + (fr != null && isFinite(fr) ? ` · fonlama <span class="${fr > 0 ? "neg" : "pos"}">%${PA.num(fr * 100, 4)}/sa</span>` : "");
  const sum = !L ? `<div class="qtstats"><div><span>Fiyat alınıyor…</span></div></div>` : `<div class="qtstats">
      <div><span>Stop olursa</span><b class="neg">${c.sl ? "−" + usd(L.loss) : "sınırsız"}</b>${c.sl && eq > 0 ? `<i>hesabın %${PA.num(L.loss / eq * 100, 1)}</i>` : ""}</div>
      <div><span>Hedef olursa</span><b class="pos">${L.gain != null ? "+" + usd(L.gain) : "—"}</b>${L.gain != null ? `<i>1:${c.rr}</i>` : ""}</div>
      <div><span>Teminat</span><b>${usd(L.margin)}</b><i>${usd(c.usd, 0)} poz.</i></div></div>
    ${L.liqClose ? `<div class="qtwarn">Stop %${c.sl}, ${c.lev}x kaldıraçta likidasyona çok yakın: kaldıracı düşür.</div>` : ""}
    ${!c.sl ? `<div class="qtwarn">Stop yok: zarar likidasyona kadar gidebilir.</div>` : lim && L.loss > lim ? `<div class="qtwarn">Kayıp risk sınırını (%${PA.num(rm * 100, 0)} = ${usd(lim)}) aşıyor; emirde onay istenir.</div>` : ""}`;
  const lvl = !L || !Q.lvOpen ? "" : `<table class="compact qtlv"><tr><th></th><th class="r">Stop</th><th class="r">Hedef</th></tr>
      <tr><td class="pos">LONG</td><td class="r mono">${c.sl ? fp(L.sl) : "—"}</td><td class="r mono">${L.tp ? fp(L.tp) : "—"}</td></tr>
      <tr><td class="neg">SHORT</td><td class="r mono">${c.sl ? fp(Sh.sl) : "—"}</td><td class="r mono">${Sh.tp ? fp(Sh.tp) : "—"}</td></tr></table>`;
  const pos = p ? (() => { const up = px ? p.szi * (px - p.entry) : p.upnl;
    return `<div class="qtpos"><div class="qtposh"><span class="qtside ${p.szi > 0 ? "l" : "s"}">${p.szi > 0 ? "LONG" : "SHORT"} ${p.lev || ""}x</span>
      <span class="mono">${PA.num(Math.abs(p.szi), 4)} ${esc(p.coin)} @ ${fp(p.entry)}</span><b class="${up >= 0 ? "pos" : "neg"}">${up >= 0 ? "+" : ""}${usd(up)}</b></div>
      <div class="qtposb"><button type="button" data-qtclose="1">Kapat</button><button type="button" data-qtclose="0.5">Yarısını kapat</button><button type="button" data-qttpsl>TP/SL</button></div></div>`; })() : "";
  const acct = eq != null ? `${usd(eq)}` : "";
  const msg = Q.msg && Date.now() - Q.msg.t < 120e3 ? `<div class="qtmsg ${Q.msg.bad ? "bad" : ""}">${esc(Q.msg.m)}</div>` : "";
  const gl = L && c.sl ? `stop ${fp(L.sl)}` : "piyasa", gs = Sh && c.sl ? `stop ${fp(Sh.sl)}` : "piyasa";
  const tc = X.tpslCfg?.() || { slLim: false, tpLim: true }, nm = l => l ? "limit" : "piyasa";
  const typ = !c.sl ? `<span class="neg">Stop yok</span> · piyasa emri` : `Giriş: piyasa · Stop: <b>${nm(tc.slLim)}</b>${c.rr ? ` · Hedef: <b>${nm(tc.tpLim)}</b>` : ""}`;
  return { st: status(), price, live, sum, typ, lvl, pos, acct, msg, gl, gs };
}

function shell() {
  const c = Q.cfg; const other = !COINS.includes(c.coin);
  const chips = [...COINS, ...(other ? [c.coin] : [])].map(x => `<button type="button" data-qtc="${esc(x)}" class="${x === c.coin ? "on" : ""}">${ico(x)}<span>${esc(x)}</span></button>`).join("");
  return `<div class="qthd"><h2>Tek tuşla işlem <span class="sub">Hyperliquid</span></h2><div class="qtacct"><span class="sub">Hesap</span> <b data-qd="acct"></b></div></div>
    <div data-qd="st"></div>
    <div class="qtchips">${chips}<button type="button" class="qtmore" data-qtmore aria-label="Başka coin">+<span> Başka</span></button></div>
    <div class="qtcin" hidden><input class="qtCoinIn" placeholder="Coin (ör. AVAX, xyz:GOLD)" autocapitalize="characters"><button class="btn sm" type="button" data-qtcok>Seç</button></div>
    <div class="qtpx"><span class="qtcn">${ico(c.coin)}${esc(c.coin)}</span><b data-qd="price"></b></div><div class="qtlive"><span class="livedot off"></span><span data-qd="live"></span></div>
    <div class="qtgrid">
      <label><span>Tutar</span>${sel("usd", SIZES.map(v => [v, v + " $"]), c.usd, v => v + " $")}</label>
      <label><span>Kaldıraç</span>${sel("lev", LEVS.map(v => [v, v + "x"]), c.lev, v => v + "x")}</label>
      <label><span>Stop</span>${sel("sl", SLS, c.sl, v => "%" + v)}</label>
      <label><span>Hedef</span>${sel("rr", c.sl ? RRS : [[0, "Yok"]], c.sl ? c.rr : 0, v => "1:" + v)}</label></div>
    <div data-qd="sum"></div>
    <div class="qtgos"><button class="qtgo l" type="button" data-qtgo="1"><span>LONG</span><small data-qd="gl"></small></button><button class="qtgo s" type="button" data-qtgo="0"><span>SHORT</span><small data-qd="gs"></small></button></div><div class="qttyp" data-qd="typ"></div>
    <div data-qd="msg"></div><div data-qd="pos"></div>
    <details class="qtdet"><summary>Stop ve hedef fiyatları</summary><div data-qd="lvl"></div>
      <p class="sub">Stop % fiyatın ne kadar ters gideceğidir (teminat değil). Stop ve hedef emirle birlikte borsaya konur. Yatırım tavsiyesi değildir.</p></details>`;
}

function draw() {
  W.last = Date.now();
  const el = $(TABEL[PA.curTab?.()] || "#none"); if (el && !el.hidden && !(el.firstChild && el.id === "qtPanel" && PA.ekranda?.("qtPanel") === false)) {
    const key = JSON.stringify(Q.cfg); if (el._k !== key || !el.firstChild) { const op = el.querySelector(".qtdet")?.open; el._k = key; el.innerHTML = shell(); el._d = {}; if (op) el.querySelector(".qtdet").open = true; }
    const h = dynHtml(); for (const [k, v] of Object.entries(h)) { if (el._d[k] === v) continue; const t = el.querySelector(`[data-qd="${k}"]`);
      if (!t || (k === "st" && document.activeElement?.matches?.(".qtPin") && t.contains(document.activeElement))) continue; t.innerHTML = v; el._d[k] = v;
      /* yanıp sönme: her karede renk animasyonu yerine iki sınıf değişimi (boyama yalnızca değişimde) */
      if (k === "price") { const np = Q.px[Q.cfg.coin]; if (el._lp && np !== el._lp) { t.classList.toggle("up", np > el._lp); t.classList.toggle("dn", np < el._lp); clearTimeout(el._ft); el._ft = setTimeout(() => t.classList.remove("up", "dn"), 900); } el._lp = np; } }
    /* logo adresi sonradan gelirse harf rozeti yerinde logoya döner */
    for (const a of el.querySelectorAll(".qtchips .cav,.qtcn .cav")) { const h = ico(a.closest("[data-qtc]")?.dataset.qtc || Q.cfg.coin); if (h.startsWith("<img")) a.outerHTML = h; }
    const d = el.querySelector(".qtlive>.livedot"); if (d && d.className !== Q.dot) d.className = Q.dot;
    el.querySelectorAll(".qtgo").forEach(b => b.classList.toggle("off", !X.agent?.()?.unlocked || Q.busy)); }
}

async function tick(force) {
  if (!force && (!active() || document.hidden)) return;
  const c = Q.cfg.coin;
  wsOn(); loadCtx(force);
  const uzak = !active() && Q.px[c] > 0 && Date.now() - (W.midAt || 0) < 60e3;   /* kart ekranda değilken liste dakikada birden sık istenmez */
  if (!uzak && !(W.coin === c && Date.now() - W.at < (W.ws?.readyState === 1 ? 20e3 : 5e3))) try   /* bağlantı açıkken sessizlik = fiyat değişmedi; ~30 KB liste boşuna istenmez (emir verirken fiyat yine taze alınır) */
    { Q.px[c] = await X.mid(c); W.midAt = Date.now(); } catch { }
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
  let cy = ""; try { const W = await PA.cyraPre?.({ coin: c.coin, buy, usd: c.usd, lev, slPct: c.sl }); if (W?.length) cy = "\n\nNot:\n• " + W.join("\n• "); } catch { }
  if (u.confirm !== false || risky || cy) {
    const warn = !c.sl ? "\n\n⚠ Stop seçilmedi." : risky ? `\n\n⚠ Kayıp hesabın %${PA.num(v.loss / eq * 100, 1)}'i (sınır %${PA.num((u.riskMax ?? 0.03) * 100, 0)}).` : "";
    if (!confirm(txt + warn + cy + "\n\nGönderilsin mi?")) return; }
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

const setCoin = (v, tam) => { v = String(v || "").trim(); if (!v) return; const up = tam ? v : v.includes(":") ? v.split(":")[0].toLowerCase() + ":" + v.split(":")[1].toUpperCase() : v.toUpperCase();
  if (up === Q.cfg.coin) return; Q.cfg.coin = up; W.at = 0; W.midAt = 0; W.bid = W.ask = 0; save(); draw(); tick(true); };
document.addEventListener("click", e => {
  const t = e.target.closest("[data-qtc],[data-qtgo],[data-qtclose],[data-qtunlock],[data-qtsetup],[data-qttpsl],[data-qtmore],[data-qtcok]"); if (!t || !t.closest("#qtCuz,#qtPanel")) return;
  const d = t.dataset;
  if (d.qtc) return setCoin(d.qtc);
  if (d.qtmore != null) { const b = t.closest(".card").querySelector(".qtcin"); b.hidden = !b.hidden; if (!b.hidden) b.querySelector("input").focus(); return; }
  if (d.qtcok != null) return setCoin(t.previousElementSibling?.value);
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
  if (e.target.matches?.(".qtSel")) { const k = e.target.dataset.qk; let v = e.target.value;
    if (v === "x") { const r = prompt("Tutar ($, en az 10):", Q.cfg.usd); const n = r == null ? NaN : PA.parseNum ? PA.parseNum(r) : parseFloat(String(r).replace(",", "."));
      if (n >= 10) Q.cfg.usd = Math.round(n * 100) / 100; else if (r != null) PA.toast?.("En küçük emir 10 $"); }
    else Q.cfg[k] = +v;
    save(); el0(e.target)._k = null; draw(); }
});
const el0 = t => t.closest("#qtCuz,#qtPanel") || {};
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches?.(".qtCoinIn")) setCoin(e.target.value); });
document.addEventListener("hl-lock", () => draw());
document.addEventListener("toggle", e => { if (e.target.matches?.(".qtdet")) { Q.lvOpen = e.target.open; draw(); } }, true);

/* sekme açılınca kartı en üstte tut ve hemen yenile */
const wrap = (k, id) => { const v = PA.views[k]; PA.views[k] = (...a) => { const r = v?.(...a); const el = $("#" + id), sec = $("#t-" + k);
  if (el && sec) { const first = k === "cuzdan" ? $("#st-cuzdan") : null; if (first ? first.nextElementSibling !== el : sec.firstElementChild !== el) first ? first.after(el) : sec.prepend(el); }
  draw(); tick(true); return r; }; };
wrap("cuzdan", "qtCuz");
/* Panel: oranlar satırının (ve pozisyonların) hemen altında */
const pv = PA.views.panel; PA.views.panel = (...a) => { const r = pv?.(...a); const el = $("#qtPanel"), sd = $("#sdBox");
  if (el && sd && el.nextElementSibling !== sd) sd.before(el); draw(); tick(true); return r; };
document.addEventListener("visibilitychange", () => { if (!document.hidden) { W.next = 0; W.retry = 2; if (W.at && Date.now() - W.at > 5e3) W.at = 1; tick(true); } else wsOn(); });
setInterval(() => { wsOn(); tick(); }, 3000);
setInterval(() => { if (!document.hidden && active()) wsOn(); }, 1000);   /* ölü bağlantı bekçisi */
/* başka karttan "işlem" düğmesi: coini seçer, Panel'deki karta götürür; emir vermez */
document.addEventListener("DOMContentLoaded", () => PA.ekranaGelince?.("qtPanel", () => { W.next = 0; W.retry = 2; draw(); tick(true); }, wsOn));
PA.quickTrade = { draw, tick, Q, open(c) { if (!c) return; setCoin(c, true); PA.go?.("panel"); PA.panelAc?.("qtPanel");
  setTimeout(() => { const e = $("#qtPanel"); if (!e) return; e.scrollIntoView({ block: "start", behavior: "smooth" }); e.classList.add("qtvur"); setTimeout(() => e.classList.remove("qtvur"), 1800); }, 250); } };
})();
