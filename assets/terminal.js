/* Quantico – Hyperliquid işlem terminali (arayüz)
   PA.tradePanel(el, markets[{coin, name}]): grafiğin altında hızlı long/short (1k/5k/10k/50k), piyasa/limit, kaldıraç, TP/SL,
   bu varlıktaki pozisyon ve açık emirler. Cüzdanlar sekmesinde terminal kartı: kurulum (ajan onayı), tek teminat, hesap özeti,
   tüm pozisyonlar, yatırma (Arbitrum USDC), çekme, DEX'ler arası transfer. İmzalar PA.hlx (assets/hltrade.js). */
"use strict";
(() => {
const { $, esc } = PA; const X = PA.hlx;
const UK = "pa-hl-ui";
const U = (() => { try { return { lev: {}, cross: true, confirm: true, slip: 0.01, maxSpread: 0.005, tif: "Gtc", maxUsd: 60000, sizes: [1000, 5000, 10000, 50000], ...JSON.parse(localStorage.getItem(UK) || "{}") }; } catch { return { lev: {}, cross: true, confirm: true, slip: 0.01, sizes: [1000, 5000, 10000, 50000] }; } })();
const PLK = ["riskPct", "minRR", "maxStop", "slMode", "trendTf", "trendVd"];
/* v482: kalan kilit süresi okunur (ay/gün/sa/dk) */
const lkTxt = ms => { const m = Math.ceil(ms / 60e3); return m >= 518400 ? Math.round(m / 525600) + " yıl" : m >= 129600 ? Math.round(m / 43800) + " ay" : m >= 2880 ? Math.round(m / 1440) + " gün" : m >= 120 ? Math.round(m / 60) + " sa" : m + " dk"; };
const saveU = () => { try { const old = JSON.parse(localStorage.getItem(UK) || "{}"); const u = { ...U }; PLK.forEach(k => delete u[k]); localStorage.setItem(UK, JSON.stringify({ ...old, ...u })); } catch { } };
/* Koruma: tek işlemde kayıp sınırı (hesabın %'si) ve stop uzaklaştırma uyarısı. Hesap = perp + spot USDC (tek teminatta spot da teminattır). */
let eqC = { t: 0, v: 0 };
async function totalEq() { if (Date.now() - eqC.t < 20e3 && eqC.v > 0) return eqC.v; const ag = X.agent(); if (!ag?.user) return 0;
  const [p, s, ab] = await Promise.all([X.info({ type: "clearinghouseState", user: ag.user }).catch(() => null), X.info({ type: "spotClearinghouseState", user: ag.user }).catch(() => null), X.info({ type: "userAbstraction", user: ag.user }).catch(() => null)]);
  const usdc = +((s?.balances || []).find(b => b.coin === "USDC")?.total || 0);   // tek teminatta perp değeri spot USDC'nin içinde: iki kez sayılmaz
  const v = X.isUni(ab) ? usdc : +(p?.marginSummary?.accountValue || 0) + usdc; eqC = { t: Date.now(), v }; return v; }
const riskMax = () => U.riskMax ?? 0.03;
/* sınır aşılırsa "onaysız tek tık" açık olsa bile ayrıca sorar; stop yoksa da sorar */
async function riskOk(loss, what, hint) { const eq = await totalEq().catch(() => 0); if (!(eq > 0)) return true; const lim = eq * riskMax();
  if (loss == null) return confirm(`⚠ ${what}\nSTOP YOK: fiyat ters giderse kayıp likidasyona kadar büyüyebilir (hesap ~${PA.usd(eq, 0)}).\n\nYine de gönderilsin mi?`);
  if (loss <= lim) return true;
  return confirm(`⚠ Risk sınırı aşılıyor\n${what}\nStop olursa kayıp ≈ ${PA.usd(loss, 2)} = hesabın %${PA.num(loss / eq * 100, 1)}'i\nSınır: %${PA.num(riskMax() * 100, 1)} = ${PA.usd(lim, 2)}${hint ? "\n" + hint(lim) : ""}\n\nYine de gönderilsin mi?`); }
const isStop = o => !!o && /stop/i.test(o.orderType || "");
const short = a => a ? a.slice(0, 6) + "…" + a.slice(-4) : "";
const k = n => n >= 1000 ? (n / 1000) + "k" : String(n);
const dexName = d => ({ "": "Hyperliquid", xyz: "trade[XYZ]", io: "Entropi" }[d] ?? d);
const fmtP = p => p == null || isNaN(p) ? "—" : PA.usd(p, p >= 1000 ? 1 : p >= 1 ? 2 : 5);
/* pozisyonun güncel fiyatı: canlı orta fiyat (defter ya da allMids), yoksa K/Z'den türetilen işaret fiyatı */
const markOf = (p, mid) => +mid || +PA.hlAcct?.mids?.[p.coin] || (p.szi ? p.entry + p.upnl / p.szi : p.entry);
/* "5%" → girişe göre yüzde, "180" → fiyat */
/* R/R hesabı: büyüklük (usd), giriş, TP, SL, kaldıraç; ücret taker ~%0,045 giriş + çıkış; likidasyon ≈ (bakım teminatı ≈ 1/(2×maks. kaldıraç)) */
const TAKER = 0.00045;
function rrCalc(buy, usd, ref, tp, sl, lev, maxLev, eq) {
  const d = buy ? 1 : -1, mm = 1 / (2 * (maxLev || 50)); const fee = usd * TAKER * 2;
  const liq = lev > 0 ? ref * (1 - d * (1 / lev - mm)) : null;
  const loss = sl ? usd * Math.abs(ref - sl) / ref + fee : null, gain = tp ? usd * Math.abs(tp - ref) / ref - fee : null;
  const rr = loss && gain != null ? gain / loss : null;
  return { d, fee, liq, loss, gain, rr, slPct: sl ? (sl / ref - 1) * 100 : null, tpPct: tp ? (tp / ref - 1) * 100 : null, riskEq: loss && eq ? loss / eq * 100 : null,
    win: rr ? 100 / (1 + rr) : null, slPastLiq: sl && liq ? (buy ? sl <= liq : sl >= liq) : false, liqLoss: liq ? usd * Math.abs(ref - liq) / ref : null };
}
const lvl = (txt, ref, buy, isTp) => { const t = String(txt || "").trim().replace(",", "."); if (!t) return null;
  if (t.endsWith("%") || t.startsWith("%")) { const p = parseFloat(t.replace(/%/g, "")) / 100; if (!(p > 0)) return null; return ref * (isTp === buy ? 1 + p : 1 - p); } const v = parseFloat(t); return v > 0 ? v : null; };

/* ---------------- PIN penceresi (gizli giriş) ve kurulum ---------------- */
PA.hlAskPin = (msg, isNew) => new Promise(res => {
  let m = $("#pinModal"); if (!m) { m = document.createElement("div"); m.className = "modal"; m.id = "pinModal"; m.style.zIndex = 80; document.body.appendChild(m); }
  m.innerHTML = `<div class="mbox" style="max-width:380px"><b>🔒 ${esc(msg)}</b>
    <input id="pinIn" type="password" class="mt" autocomplete="${isNew ? "new-password" : "current-password"}" inputmode="text" placeholder="PIN / parola" style="width:100%">
    <p class="sub">İşlem anahtarı bu PIN ile şifreli saklanır; PIN hiçbir yere gönderilmez ve kaydedilmez. Bir kez girince Kilit süresi boyunca tekrar sorulmaz. 20 yanlış denemede anahtar bu cihazdan silinir.</p>
    <div class="row"><button class="btn pri" id="pinOk">Tamam</button><button class="btn" id="pinNo">İptal</button></div></div>`;
  m.hidden = false; const inp = m.querySelector("#pinIn"); setTimeout(() => inp.focus(), 50);
  const done = v => { m.hidden = true; m.innerHTML = ""; res(v); };
  m.querySelector("#pinOk").onclick = () => done(inp.value || null); m.querySelector("#pinNo").onclick = () => done(null);
  inp.onkeydown = e => { if (e.key === "Enter") done(inp.value || null); if (e.key === "Escape") done(null); };
});
const NOWALLET = "Bu tarayıcıda cüzdan yok. Terminali Rabby (ya da MetaMask) uygulamasının içindeki tarayıcıda bu siteyi açıp kur; sonra Cüzdanlar → Terminal → Güvenlik → \"Başka tarayıcıya aktar\" ile kodu kopyala ve burada \"Aktarım kodu ile ekle\"ye yapıştır.";
PA.hlSetupFlow = async () => {
  if (!X.hasWallet()) throw new Error(NOWALLET);
  const p1 = await PA.hlAskPin("İşlem anahtarı için bir PIN/parola belirle (en az 6 karakter)", true); if (!p1) return null;
  if (p1.length < 6) throw new Error("PIN/parola en az 6 karakter olmalı");
  const p2 = await PA.hlAskPin("PIN/parolayı tekrar gir", true); if (p1 !== p2) throw new Error("PIN'ler eşleşmedi");
  return X.setup(p1);
};

/* ---------------- grafiğin altındaki işlem paneli ---------------- */
PA.tradePanel = (el, markets) => {
  if (!markets?.length) return { close() { } };
  const S = { coin: markets[0].coin, kind: "market", busy: false, dead: false, pos: null, orders: [], eq: null, avail: null, msg: "", tm: 0 };
  const ag = X.agent();
  const keep = () => { for (const [id, k2] of [["tTp", "tp"], ["tSl", "sl"], ["tPx", "lpx"], ["tUsd", "usdTxt"]]) { const i = el.querySelector("#" + id); if (i) S[k2] = i.value; } S.setOpen = !!el.querySelector("#tSet")?.open; const od = el.querySelector("#tObD"); if (od) S.obOpen = od.open; };
  const sprd = () => S.book && S.book.bid && S.book.ask ? (S.book.ask - S.book.bid) / ((S.book.ask + S.book.bid) / 2) : null;
  function render() { const ob0 = el.querySelector("#tOb"), kept = ob0 ? [...ob0.childNodes] : [];
    renderBase(); const ob1 = el.querySelector("#tOb"); if (ob1 && ob1 !== ob0 && !ob1.firstChild && kept[0]?.dataset?.coin === S.coin) ob1.append(...kept);
    autoFill?.(); drawBook?.(); rrLine?.(); }
  function renderBase() {
    if (S.dead) return; keep(); const lev = U.lev[S.coin] || 5; const sp = sprd();
    /* terminal kurulu değilse de defter, grafik planı, TP/SL ve R:R görünür; yalnızca emir gönderme kurulum ister */
    const setupBox = ag ? "" : `<div class="note" style="margin-bottom:8px"><b>Tek tıkla işlem (Hyperliquid perp)</b><br>Bu cihazda işlem terminali kurulu değil. Kurulum bir kez yapılır: cüzdanın (MetaMask/Rabby) bu cihaz için bir işlem anahtarını onaylar; anahtar para çekemez, yalnızca işlem açıp kapatır.
      <div class="row mt">${X.hasWallet() ? '<button class="btn pri" data-tset>Terminali kur</button>' : ""}<a class="btn ${X.hasWallet() ? "" : "pri"}" href="#cuzdan">${X.hasWallet() ? "Cüzdanlar → Terminal" : "Aktarım kodu ile ekle"}</a></div>${X.hasWallet() ? "" : '<p class="sub">Bu tarayıcıda cüzdan yok: terminali Rabby tarayıcısında kurup aktarım koduyla buraya taşı.</p>'}</div>`;
    const p = S.pos;
    el.__set = `${setupBox}<div class="flex" style="flex-wrap:wrap;gap:6px"><b>İşlem · ${esc(S.coin)}</b><span class="sub">${ag ? short(ag.user) : "terminal kurulu değil: emir gönderilemez"}${S.eq != null ? ` · hesap ${PA.usd(S.eq, 0)} · kullanılabilir ${PA.usd(S.avail, 0)}` : ""}</span></div>
      ${markets.length > 1 ? `<div class="seg seg-sm mt">${markets.map(m => `<button data-tmk="${esc(m.coin)}" class="${S.coin === m.coin ? "on" : ""}">${esc(m.name)}</button>`).join("")}</div>` : ""}
      <div class="row mt" style="align-items:center;flex-wrap:wrap;gap:6px">
        <div class="seg seg-sm"><button data-tkind="market" class="${S.kind === "market" ? "on" : ""}">Piyasa</button><button data-tkind="limit" class="${S.kind === "limit" ? "on" : ""}">Limit</button></div>
        ${S.kind === "limit" ? `<input id="tPx" inputmode="decimal" placeholder="Limit fiyatı" style="width:120px" value="${esc(S.lpx || "")}">
          <span class="seg seg-sm"><button data-tpx="bid" title="En iyi alış">Alış</button><button data-tpx="mid">Orta</button><button data-tpx="ask" title="En iyi satış">Satış</button><button data-tpx="-0.005">−%0,5</button><button data-tpx="0.005">+%0,5</button></span>` : ""}
        <span class="sub">Kaldıraç</span><button class="btn sm" data-tlev="-1">−</button><b>${lev}x</b><button class="btn sm" data-tlev="1">+</button>
        <div class="seg seg-sm"><button data-tcross="1" class="${U.cross ? "on" : ""}">Çapraz</button><button data-tcross="0" class="${!U.cross ? "on" : ""}">İzole</button></div></div>
      <div class="sub mt" id="tBbo"><span id="tBboP">Emir defteri yükleniyor…</span> · kayma %${PA.num(U.slip * 100, 2)} · ${S.kind === "limit" ? { Gtc: "GTC", Alo: "Post-only", Ioc: "IOC" }[U.tif] : "piyasa"}</div>
      <details class="mt tobw" id="tObD" ${S.obOpen ? "open" : ""}><summary class="sub">Emir defteri <span id="tObSt"></span></summary><div id="tOb" class="tob"></div></details>
      <details class="mt" id="tSet" ${S.setOpen ? "open" : ""}><summary class="sub">Gelişmiş emir ayarları</summary>
        <div class="row mt" style="gap:6px;align-items:center;flex-wrap:wrap">
          <span class="sub">Kayma (piyasa)</span><input id="tSlip" inputmode="decimal" style="width:70px" value="${PA.num(U.slip * 100, 2)}"><span class="sub">%</span>
          <span class="sub">Maks. spread</span><input id="tMaxSp" inputmode="decimal" style="width:70px" value="${PA.num(U.maxSpread * 100, 2)}"><span class="sub">%</span>
          <span class="sub">Limit türü</span><div class="seg seg-sm">${[["Gtc", "GTC"], ["Alo", "Post-only"], ["Ioc", "IOC"]].map(([k2, l]) => `<button data-ttif="${k2}" class="${U.tif === k2 ? "on" : ""}">${l}</button>`).join("")}</div>
          <span class="sub">TP/SL emri</span><div class="seg seg-sm"><button data-ttpt="mix" class="${X.tpslCfg().mode === "mix" ? "on" : ""}" title="Stop tetiklenince piyasa emriyle kesin kapanır; TP limitle (ücret düşük)">TP limit · SL piyasa (önerilen)</button><button data-ttpt="limit" class="${X.tpslCfg().mode === "limit" ? "on" : ""}" title="Hızlı harekette stop limiti dolmayabilir">İkisi limit</button><button data-ttpt="market" class="${X.tpslCfg().mode === "market" ? "on" : ""}">İkisi piyasa</button></div>
          ${X.tpslCfg().mode === "limit" ? `<span class="sub">SL limit payı</span><input id="tSlOff" inputmode="decimal" style="width:60px" value="${PA.num((U.slLimOff ?? 0.003) * 100, 2)}"><span class="sub">%</span>` : ""}</div>
        <p class="sub">Kayma: piyasa emrinin en kötü dolum fiyatı (orta fiyattan ± %). Maks. spread: alış-satış farkı bunu aşarsa piyasa emri gönderilmez (ince likiditede kötü dolumu önler). GTC: iptal edilene kadar defterde; Post-only: yalnızca yapıcı (anında dolacaksa iptal, düşük ücret); IOC: hemen dolan kısım, kalanı iptal. TP/SL Limit: tetiklenince limit emir girer (TP tetik fiyatında; SL tetiğin "SL limit payı" kadar ötesinde, hızlı harekette dolabilsin). Pay 0 olursa SL tam tetik fiyatında bekler; fiyat hızla geçerse dolmayabilir.</p></details>
      <div class="tauto mt" id="tAutoBox">${autoRow()}</div>
      <div class="row mt" style="gap:6px"><input id="tTp" aria-label="Kâr al (TP)" placeholder="Fiyat veya %" style="flex:1" value="${esc(S.tp || "")}"><input id="tSl" aria-label="Zarar durdur (SL)" placeholder="Fiyat veya %" style="flex:1" value="${esc(S.sl || "")}"></div>
      <div class="sub" id="tRR" style="margin-top:4px"></div>
      ${S.pv ? pvCard() : ""}
      <div class="tq mt"><span class="sub">Long · Tutar ($)</span>${U.sizes.map(n => `<button class="tqb tqL" data-tgo="1|${n}" ${S.busy ? "disabled" : ""}>${k(n)}</button>`).join("")}</div>
      <div class="tq mt"><span class="sub">Short · Tutar ($)</span>${U.sizes.map(n => `<button class="tqb tqS" data-tgo="0|${n}" ${S.busy ? "disabled" : ""}>${k(n)}</button>`).join("")}</div>
      <div class="row mt" style="gap:6px;align-items:center"><input id="tUsd" inputmode="decimal" placeholder="Özel tutar $" style="width:110px;padding:5px 8px" value="${esc(S.usdTxt || "")}"><button class="tqb tqL" data-tgo="1|x">Long</button><button class="tqb tqS" data-tgo="0|x">Short</button>
        <label class="sub" style="display:flex;gap:4px;align-items:center;margin-left:auto"><input type="checkbox" id="tOne" style="width:auto" ${U.confirm ? "" : "checked"}> onaysız tek tık</label></div>
      <p class="sub">Tutarlar pozisyon büyüklüğüdür (teminat = tutar ÷ kaldıraç; 10k @ ${lev}x ≈ ${PA.usd(10000 / lev, 0)} teminat). TP/SL "%5" yazarsan giriş fiyatına göre hesaplanır; Hyperliquid TP/SL'yi <b>mark fiyatına</b> göre tetikler (son işlem fiyatına değil; kısa iğneler mark'a yansımayabilir). Tetiklenince ${({ mix: "TP limit emirle, SL piyasa emriyle", limit: "ikisi de limit emirle (hızlı harekette SL dolmayabilir!)", market: "ikisi de piyasa emriyle" })[X.tpslCfg().mode]} kapanır.</p>
      ${S.msg ? `<div class="note mt">${S.msg}</div>` : ""}
      ${p ? `<div class="mt"><b>Pozisyon</b> <span class="pill ${p.szi > 0 ? "good" : "bad"}">${p.szi > 0 ? "LONG" : "SHORT"} ${p.lev || ""}x</span>
        ${(() => { const mk = markOf(p, S.book?.bid && S.book?.ask ? (S.book.bid + S.book.ask) / 2 : null), up = p.szi * (mk - p.entry), roe = p.entry && p.lev ? up / (Math.abs(p.szi) * p.entry / p.lev) : p.roe;
          return `<div class="sub">${Math.abs(p.szi)} · ${PA.usd(Math.abs(p.szi) * mk, 0)} · giriş ${fmtP(p.entry)} · <b>şimdi ${fmtP(mk)}</b> · K/Z <span class="${PA.cls(up)}">${PA.usd(up, 2)} (${PA.pct(roe * 100, 1)})</span> · likidasyon ${fmtP(p.liq)}</div><div class="sub">Fonlama ${(() => { const f = X.fundTxt(p, mk); return f.gotH + (f.rateH ? " · " + f.rateH : "") + " " + f.xH.replace("<details class=\"xfund sub\"", "<details style=\"display:inline-block;vertical-align:top\" class=\"xfund sub\"") + "</div>"; })()}`; })()}
        <div class="row mt" style="gap:6px"><button class="btn" data-tclose="1">Kapat</button><button class="btn" data-tclose="0.5">%50 kapat</button><button class="btn" data-ttpsl title="Yukarıdaki TP/SL kutularındaki değerlerle">TP/SL ekle</button><button class="btn pri" data-ttpe>TP/SL düzenle</button></div>
        ${PA.hlTpChkHtml ? PA.hlTpChkHtml({ ...p, coin: S.coin, mark: markOf(p, S.book?.bid && S.book?.ask ? (S.book.bid + S.book.ask) / 2 : null) }, S.orders) : ""}
        ${(() => { const tr = (S.orders || []).filter(o => o.isTrigger && o.reduceOnly); if (!tr.length) return ""; const dir = p.szi > 0 ? 1 : -1, big = Math.abs(p.szi);
          return `<div class="sub mt">${tr.map(o => { const t = +o.triggerPx, q = o.isPositionTpsl || !(+o.sz > 0) ? big : Math.min(+o.sz, big), v = dir * (t - p.entry) * q - t * q * 0.00045, tp = /take profit/i.test(o.orderType || "");
            return `<div><span class="${tp ? "pos" : "neg"}">${tp ? "TP" : "SL"}</span> ${fmtP(t)} · ${o.isPositionTpsl || !(+o.sz > 0) ? "tüm pozisyon" : o.sz} · ${esc(o.orderType || "")} → <b class="${PA.cls(v)}">${v >= 0 ? "+" : "−"}${PA.usd(Math.abs(v), 2)}</b></div>`; }).join("")}</div>`; })()}</div>` : ""}
      ${S.orders.length ? `<div class="mt"><b>Açık emirler</b>${S.orders.map(o => `<div class="flex sub" style="padding:3px 0"><span>${o.side === "B" ? "Al" : "Sat"} ${o.sz} @ ${o.isTrigger ? "tetik " + o.triggerPx : o.limitPx} ${o.orderType || ""}${o.reduceOnly ? " · azaltma" : ""}</span><button class="btn sm" data-tcan="${o.oid}">İptal</button></div>`).join("")}</div>` : ""}`;
  }
  /* ---- Oto TP/SL: yüzdeler pozisyon büyüklüğüne (fiyat mesafesine) göre; "%3" kutuda yöne göre doğru tarafa uygulanır ---- */
  /* kaynak "plan": Seviye planındaki SL ve TP1 mesafesi (aynı R:R); "sabit": SL % elle, TP = SL × hedef R:R (planla ortak ayar) */
  const tfAd = { "4h": "4 sa", "1d": "1 g", "1w": "1 h" };
  function AT() { const a = U.autoTpsl || {}; const rr = PA.riskCfg?.().rr || 3; const sl = a.sl > 0 ? +a.sl : 3; const pl = PA.curPlan?.();
    const src = a.src === "sabit" || !pl ? "sabit" : "plan";
    return src === "plan" ? { on: !!a.on, src, sl: pl.sl, tp: pl.tp, rr: pl.r, pl, rrT: rr, hasPlan: true } : { on: !!a.on, src, sl, tp: sl * rr, rr, rrT: rr, hasPlan: !!pl }; }
  function autoRow() { const a = AT(); const r2 = x => PA.num(x, 2);
    return `<label class="sub"><input type="checkbox" id="tAuto" ${a.on ? "checked" : ""}> Oto TP/SL</label>${a.on ? `
      ${a.hasPlan ? `<span class="seg seg-sm"><button data-tausrc="plan" class="${a.src === "plan" ? "on" : ""}">Plana göre</button><button data-tausrc="sabit" class="${a.src === "sabit" ? "on" : ""}">Sabit %</button></span>` : ""}
      ${a.src === "plan" ? `<span class="sub">SL <b>%${r2(a.sl)}</b> · TP <b>%${r2(a.tp)}</b> · <b>1 : ${PA.num(a.rr, 1)}</b> <span class="sub">(${tfAd[a.pl.tf] || ""} ${a.pl.side === "long" ? "long" : "short"} planı: SL ve TP1)</span></span>`
        : `<label class="sub">SL %<input id="tAuSl" inputmode="decimal" value="${r2(a.sl)}"></label><label class="sub">R:R 1 :<input id="tAuRr" inputmode="decimal" value="${PA.num(a.rr, 1)}"></label><span class="sub">→ TP <b>%${r2(a.tp)}</b></span>
        <span class="seg seg-sm">${[2, 3, 5].map(x => `<button data-taut="${x}" class="${Math.abs(a.sl - x) < 1e-9 ? "on" : ""}">SL %${x}</button>`).join("")}</span>`}` : ""}`; }
  /* plan değişince (zaman dilimi, yön, ayar, canlı fiyat) kutular ve satır güncellensin */
  const onPlan = () => { if (S.dead || (PA.editing?.() && el.contains(document.activeElement))) return; const b = el.querySelector("#tAutoBox"); if (b) b.innerHTML = autoRow(); autoFill(); rrLine(); };
  document.addEventListener("pa-plan", onPlan); S.offPlan = () => document.removeEventListener("pa-plan", onPlan);
  function autoFill(force) { const a = AT(); if (!a.on) return; const tp = el.querySelector("#tTp"), sl = el.querySelector("#tSl"); if (!tp || !sl) return;
    const tv = `%${PA.num(a.tp, 2)}`, sv = `%${PA.num(a.sl, 2)}`;
    /* boşsa ya da önceki otomatik değerse doldur; elle yazdığın fiyata dokunma */
    if (force || !tp.value || tp.value === S.autoTp) { tp.value = tv; S.tp = tv; } if (force || !sl.value || sl.value === S.autoSl) { sl.value = sv; S.sl = sv; } S.autoTp = tv; S.autoSl = sv; }
  const setAT = patch => { const o = U.autoTpsl || {}; U.autoTpsl = { on: !!o.on, src: o.src, sl: o.sl, ...patch }; saveU(); keep(); render(); autoFill(true); rrLine(); };
  el.addEventListener("click", e => { const b = e.target.closest("[data-taut]"); if (b) { setAT({ on: true, src: "sabit", sl: +b.dataset.taut }); return; }
    const sr = e.target.closest("[data-tausrc]"); if (sr) setAT({ src: sr.dataset.tausrc }); });
  /* ---- R/R önizlemesi ---- */
  const curRef = () => { const b = S.book; return S.kind === "limit" ? parseFloat(String(el.querySelector("#tPx")?.value || S.lpx || "").replace(",", ".")) || null : b?.bid && b?.ask ? (b.bid + b.ask) / 2 : null; };
  function pvCard() { const v = S.pv; if (!v) return ""; const c = v.c, f = fmtP, $ = x => PA.usd(x, Math.abs(x) < 100 ? 2 : 0);
    const segs = c.loss && c.gain ? (() => { const t = c.loss + Math.max(0, c.gain); const lw = c.loss / t * 100; return `<div class="rrbar"><i class="rl" style="width:${lw.toFixed(1)}%"></i><i class="rg" style="width:${(100 - lw).toFixed(1)}%"></i></div><div class="flex sub" style="font-size:11px"><span>SL ${f(v.sl)}</span><span>giriş ${f(v.ref)}</span><span>TP ${f(v.tp)}</span></div>`; })() : "";
    return `<div class="card mt rrcard ${v.buy ? "rrL" : "rrS"}" style="padding:10px">
      <div class="flex"><b>${v.buy ? "LONG" : "SHORT"} önizleme · ${esc(S.coin)}</b><span class="pill ${c.rr == null ? "" : c.rr >= (PA.riskCfg?.().rr || 3) * 0.95 ? "good" : c.rr >= 2 ? "warn" : "bad"}">${c.rr == null ? "R:R —" : "R:R 1 : " + PA.num(c.rr, 2)}</span></div>
      ${segs}
      <table class="compact mt"><tr><td>Büyüklük</td><td class="r">${PA.usd(v.usd, 0)} · ${v.lev}x · teminat ${PA.usd(v.usd / v.lev, 0)}</td></tr>
        <tr><td>Giriş</td><td class="r">${v.kind === "limit" ? "limit " : "piyasa ~"}${f(v.ref)}</td></tr>
        ${v.sl ? `<tr><td>Stop mesafesi</td><td class="r">fiyatın %${PA.num(Math.abs(c.slPct), 2)} · ${v.lev}x'te teminatın %${PA.num(Math.abs(c.slPct) * v.lev, 1)}'i</td></tr>` : ""}
        <tr><td class="neg">Zarar (SL'de)</td><td class="r neg">${v.sl ? `${f(v.sl)} · ${PA.pct(c.slPct, 2)} · −${$(c.loss)}${c.riskEq != null ? ` · hesabın %${PA.num(c.riskEq, 2)}'i` : ""}` : "SL yok"}</td></tr>
        <tr><td class="pos">Kâr (TP'de)</td><td class="r pos">${v.tp ? `${f(v.tp)} · ${PA.pct(c.tpPct, 2)} · +${$(c.gain)}` : "TP yok"}</td></tr>
        <tr><td>Başa baş isabet</td><td class="r">${c.win != null ? `%${PA.num(c.win, 0)} (her ${PA.num(100 / c.win, 1)} işlemden 1'i tutmalı)` : "—"}</td></tr>
        <tr><td>TP/SL emri (mark fiyatı tetikler)</td><td class="r">${({ mix: "TP limit · SL piyasa", market: "ikisi piyasa", limit: `ikisi limit (SL payı %${PA.num((U.slLimOff ?? 0.003) * 100, 2)})` })[X.tpslCfg().mode]}</td></tr>
        <tr><td>Tahmini ücret</td><td class="r">${$(c.fee)} (giriş + çıkış)</td></tr>
        <tr><td>Tahmini likidasyon</td><td class="r">≈ ${f(c.liq)}${!v.sl && c.liqLoss ? ` · SL yoksa zarar ~${$(c.liqLoss)}` : ""}</td></tr></table>
      ${!v.sl ? '<div class="note warn mt" style="padding:6px 10px">SL yok: zarar likidasyona kadar açık. Seviye planından SL eklemen önerilir.</div>' : ""}
      ${c.slPastLiq ? '<div class="note warn mt" style="padding:6px 10px">SL tahmini likidasyonun ötesinde: SL tetiklenmeden likide olabilirsin. Kaldıracı düşür.</div>' : ""}
      ${c.rr != null && c.rr < (PA.riskCfg?.().rr || 3) * 0.95 ? `<div class="note warn mt" style="padding:6px 10px">R:R 1 : ${PA.num(c.rr, 2)}, hedefin (1 : ${PA.num(PA.riskCfg?.().rr || 3, 1)}) altında. TP'yi uzat ya da SL'yi daha yakın bir yapıya taşı.</div>` : ""}
      ${(() => { const rp = PA.riskCfg?.().risk || 1; const sz = v.sl ? PA.riskSize?.(Math.abs(c.slPct), rp) : null; return sz ? `<div class="sub mt">Hesabın %${PA.num(rp, 2)}'i riskte olacak şekilde önerilen büyüklük: <b>${PA.usd(sz, 0)}</b> ${Math.abs(sz - v.usd) / v.usd > 0.15 ? `<button class="btn sm" data-tpvsize="${Math.round(sz)}">Bu büyüklükle önizle</button>` : "(şu anki tutara yakın)"}</div>` : ""; })()}
      ${c.riskEq != null && c.riskEq > 2 ? `<div class="note warn mt" style="padding:6px 10px">Bu işlem hesabının %${PA.num(c.riskEq, 1)}'ini riske atıyor (önerilen %0,5–1). Tutarı küçült.</div>` : ""}
      <div class="row mt" style="gap:6px"><button class="btn pri" data-tpvok ${S.busy ? "disabled" : ""}>Onayla ve gönder</button><button class="btn" data-tpvno>Vazgeç</button></div>
      <p class="sub" style="margin:6px 0 0">Ücret ve likidasyon tahminidir; gerçek dolum fiyatı kaymaya göre değişebilir.</p></div>`; }
  /* TP/SL yazarken canlı R/R (özel tutar ya da 10k üzerinden) */
  function rrLine() { const box = el.querySelector("#tRR"); if (!box) return; const ref = curRef(); const tpT = el.querySelector("#tTp")?.value, slT = el.querySelector("#tSl")?.value;
    if (!ref || (!tpT && !slT)) { box.textContent = ""; return; } const usd = PA.parseNum ? PA.parseNum(el.querySelector("#tUsd")?.value) || 10000 : 10000; const lev = U.lev[S.coin] || 5;
    const one = buy => { const tp = lvl(tpT, ref, buy, true), sl = lvl(slT, ref, buy, false); if ((tp && (buy ? tp <= ref : tp >= ref)) || (sl && (buy ? sl >= ref : sl <= ref))) return null;
      const c = rrCalc(buy, usd, ref, tp, sl, lev, null, S.eq); const tg = (PA.riskCfg?.().rr || 3) * 0.95; const g = tp && sl ? Math.abs(tp - ref) / Math.abs(ref - sl) : null;
      return `<div class="rrln"><b class="${buy ? "pos" : "neg"}">${buy ? "Long" : "Short"}</b> ${g != null ? `<b class="${g >= tg ? "pos" : g >= 2 ? "" : "neg"}">1 : ${PA.num(g, 2)}</b> <span class="sub">ücret sonrası 1 : ${PA.num(c.rr, 2)}</span>` : "R:R —"}
        ${sl ? `<span>SL ${fmtP(sl)} <span class="neg">−${PA.usd(c.loss, 0)}</span></span>` : ""}${tp ? `<span>TP ${fmtP(tp)} <span class="pos">+${PA.usd(c.gain, 0)}</span></span>` : ""}${c.riskEq != null ? `<span class="sub">hesabın %${PA.num(c.riskEq, 2)}'i</span>` : ""}</div>`; };
    const L = one(true), Sh = one(false); box.innerHTML = [L, Sh].filter(Boolean).join("") + `<div class="sub">${PA.usd(usd, 0)} pozisyon için (tutar kutusu boşsa 10.000 $); kaldıraçtan bağımsız. R:R planla aynı ölçüdür (fiyat mesafesi); $ tutarlar ücret dahil.</div>`; }
  el.addEventListener("input", e => { if (/^(tTp|tSl|tUsd|tPx)$/.test(e.target.id)) rrLine(); });
  async function refresh() {
    if (S.dead || !ag) return;
    if (X.busy()) return; S.n = (S.n || 0) + 1;
    try { const dex = X.dexOf(S.coin); const wantO = S.n % 3 === 1; const [st, oo] = await Promise.all([X.info(dex ? { type: "clearinghouseState", user: ag.user, dex } : { type: "clearinghouseState", user: ag.user }),
        wantO ? X.info(dex ? { type: "frontendOpenOrders", user: ag.user, dex } : { type: "frontendOpenOrders", user: ag.user }) : Promise.resolve(null)]);
      S.eq = eqC.v > 0 ? eqC.v : +(st.marginSummary?.accountValue || 0); if (Date.now() - eqC.t > 20e3) totalEq().catch(() => { }); S.avail = +(st.withdrawable || 0);
      const ap = (st.assetPositions || []).map(x => x.position).find(x => x.coin === S.coin);
      S.pos = ap ? { szi: +ap.szi, entry: +ap.entryPx, upnl: +ap.unrealizedPnl, liq: ap.liquidationPx ? +ap.liquidationPx : null, lev: ap.leverage?.value, ntl: +ap.positionValue, roe: +ap.returnOnEquity, fund: +(ap.cumFunding?.sinceOpen || 0), coin: ap.coin } : null; if (S.pos) { X.loadFund([dex || ""]); X.loadXFund([S.coin]); }
      if (oo) S.orders = oo.filter(o => o.coin === S.coin); if (!PA.editing?.()) render(); } catch { }
  }
  const say = (m, ok) => { S.msg = `<span class="${ok ? "pos" : "neg"}">${m}</span>`; render(); };
  async function go(buy, usd) {
    const lev = U.lev[S.coin] || 5; const tpT = el.querySelector("#tTp")?.value, slT = el.querySelector("#tSl")?.value; S.tp = tpT; S.sl = slT;
    const lpx = S.kind === "limit" ? parseFloat((el.querySelector("#tPx")?.value || "").replace(",", ".")) : null; S.lpx = el.querySelector("#tPx")?.value;
    if (S.kind === "limit" && !(lpx > 0)) return say("Limit fiyatı gir");
    if (!(usd >= 10)) return say("Tutar en az 10 $ olmalı");
    const ref = lpx || await X.mid(S.coin).catch(() => null); if (!ref) return say("Fiyat alınamadı");
    const tp = lvl(tpT, ref, buy, true), sl = lvl(slT, ref, buy, false);
    if (tp && (buy ? tp <= ref : tp >= ref)) return say("TP, " + (buy ? "long için girişin üstünde" : "short için girişin altında") + " olmalı");
    if (sl && (buy ? sl >= ref : sl <= ref)) return say("SL, " + (buy ? "long için girişin altında" : "short için girişin üstünde") + " olmalı");
    if (S.kind === "market") { const sp = sprd(); if (sp != null && sp > U.maxSpread) return say(`Spread %${PA.num(sp * 100, 3)}, sınır %${PA.num(U.maxSpread * 100, 2)}: piyasa emri gönderilmedi. Limit emir kullan ya da Emir ayarları'ndan sınırı yükselt.`); }
    const txt = `${buy ? "LONG" : "SHORT"} ${S.coin} · ${PA.usd(usd, 0)} (${lev}x, ${U.cross ? "çapraz" : "izole"}) · ${S.kind === "limit" ? "limit " + { Gtc: "GTC", Alo: "Post-only", Ioc: "IOC" }[U.tif] + " " + fmtP(lpx) : "piyasa ~" + fmtP(ref) + " (kayma %" + PA.num(U.slip * 100, 2) + ")"}${tp ? " · TP " + fmtP(tp) : ""}${sl ? " · SL " + fmtP(sl) : ""}`;
    if (U.confirm && !S.pvOk) { const m0 = (await Promise.race([X.meta().catch(() => null), new Promise(r => setTimeout(() => r(null), 400))]))?.coins?.[S.coin]; S.pv = { buy, usd, ref, tp, sl, lev, kind: S.kind, c: rrCalc(buy, usd, ref, tp, sl, lev, m0?.maxLev, S.eq) }; render(); el.querySelector(".rrcard")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
    S.pv = null; S.pvOk = false; if (!ag) { say("Emir göndermek için önce bu cihazda terminali kur (paneldeki üst kutu: Terminali kur ya da Aktarım kodu ile ekle)."); return; }
    { const d = sl ? Math.abs(ref - sl) / ref : null;
      if (!(await riskOk(d == null ? null : usd * d + usd * 0.0009, txt, d ? lim => `Bu stop mesafesiyle (%${PA.num(d * 100, 1)}) sınıra uyan büyüklük ≈ ${PA.usd(lim / d, 0)}` : null))) return say("Emir gönderilmedi (risk sınırı)"); }
    S.busy = true; say("Gönderiliyor… " + esc(txt), true);
    try {
      const m = (await X.meta()).coins[S.coin]; if (S.levSet !== `${S.coin}|${lev}|${U.cross}`) { await X.leverage(S.coin, Math.min(lev, m.maxLev || lev), U.cross); S.levSet = `${S.coin}|${lev}|${U.cross}`; }
      const r = await X.order({ coin: S.coin, buy, usd, kind: S.kind, price: lpx, slip: U.slip, tif: U.tif, tp, sl });
      const st = r.res?.data?.statuses?.[0]; const f = st?.filled; say(f ? `Gerçekleşti: ${f.totalSz} @ ${fmtP(+f.avgPx)}${tp || sl ? " · TP/SL kuruldu" : ""}` : st?.resting ? `Emir defterde (no ${st.resting.oid})` : "Gönderildi", true);
    } catch (e) { const t = String(e.message || e); say("Hata: " + esc(t) + (/insufficient|margin/i.test(t) && X.dexOf(S.coin) ? " · trade[XYZ]/Entropi için Cüzdanlar → Terminal'de \"Tek teminat\"ı aç ya da USDC aktar." : "")); }
    S.busy = false; refresh();
  }
  el.addEventListener("click", e => { const tt = e.target.closest("[data-ttpt]"); if (tt) { U.tpslType = tt.dataset.ttpt; U.slVer = 1; saveU(); keep(); render(); return; } });
  el.addEventListener("click", e => { const z = e.target.closest("[data-tpvsize]"); if (z && S.pv) { const v = S.pv; S.pv = null; go(v.buy, +z.dataset.tpvsize); } });
  el.addEventListener("click", e => { if (e.target.closest("[data-tpvno]")) { S.pv = null; render(); } else if (e.target.closest("[data-tpvok]") && S.pv) { const v = S.pv; S.pvOk = true; go(v.buy, v.usd); } });
  el.onclick = async e => {
    const t = e.target;
    if (t.closest("[data-tset]")) { try { if (await PA.hlSetupFlow()) location.reload(); } catch (er) { say("Kurulum: " + esc(er.message || er)); } return; }
    const mk = t.closest("[data-tmk]"); if (mk) { S.coin = mk.dataset.tmk; S.pos = null; S.orders = []; S.book = null; S.obSub?.(S.coin); book(); render(); refresh(); return; }
    const kd = t.closest("[data-tkind]"); if (kd) { S.kind = kd.dataset.tkind; if (S.kind === "limit" && !S.lpx) S.lpx = String(await X.mid(S.coin).catch(() => "")); render(); return; }
    const lv = t.closest("[data-tlev]"); if (lv) { const m = (await X.meta()).coins[S.coin]; U.lev[S.coin] = Math.max(1, Math.min(m?.maxLev || 50, (U.lev[S.coin] || 5) + +lv.dataset.tlev)); saveU(); render(); return; }
    const tp2 = t.closest("[data-tpx]"); if (tp2) { const v = tp2.dataset.tpx; const b = S.book; const mid = b ? (b.bid + b.ask) / 2 : await X.mid(S.coin).catch(() => null); const cur = parseFloat((el.querySelector("#tPx")?.value || "").replace(",", ".")) || mid;
      const m = (await X.meta()).coins[S.coin]; const np = v === "bid" ? b?.bid : v === "ask" ? b?.ask : v === "mid" ? mid : cur * (1 + +v); if (np) { const i = el.querySelector("#tPx"); if (i) i.value = String(X.px(np, m?.sz ?? 2)); } return; }
    const tf = t.closest("[data-ttif]"); if (tf) { U.tif = tf.dataset.ttif; saveU(); render(); return; }
    const cr = t.closest("[data-tcross]"); if (cr) { U.cross = cr.dataset.tcross === "1"; saveU(); render(); return; }
    const g = t.closest("[data-tgo]"); if (g) { const [b, n] = g.dataset.tgo.split("|"); const usd = n === "x" ? parseFloat((el.querySelector("#tUsd")?.value || "").replace(",", ".")) : +n; go(b === "1", usd); return; }
    const cl = t.closest("[data-tclose]"); if (cl) { if (U.confirm && !confirm(`${S.coin} pozisyonunun %${+cl.dataset.tclose * 100}'i piyasadan kapatılsın mı?`)) return;
      try { const r = await X.close(S.coin, +cl.dataset.tclose, U.slip); const f = r.res?.data?.statuses?.[0]?.filled; say(f ? `Kapatıldı: ${f.totalSz} @ ${fmtP(+f.avgPx)}` : "Kapatma emri gönderildi", true); } catch (er) { say("Hata: " + esc(er.message || er)); } refresh(); return; }
    if (t.closest("[data-ttpsl]")) { const ref = S.pos?.entry; const tp = lvl(el.querySelector("#tTp")?.value, ref, S.pos?.szi > 0, true), sl = lvl(el.querySelector("#tSl")?.value, ref, S.pos?.szi > 0, false);
      if (!tp && !sl) return say("Önce TP ve/veya SL kutusunu doldur");
      if (sl && S.pos) { const long = S.pos.szi > 0, sz = Math.abs(S.pos.szi), lossAt = px => (long ? S.pos.entry - px : px - S.pos.entry) * sz; const dex = X.dexOf(S.coin);
        const oo = await X.info(dex ? { type: "frontendOpenOrders", user: X.agent()?.user, dex } : { type: "frontendOpenOrders", user: X.agent()?.user }).catch(() => []);
        const stops = (oo || []).filter(o => o.coin === S.coin && isStop(o)).map(o => +o.triggerPx).filter(x => x > 0);
        const cur = stops.length ? (long ? Math.max(...stops) : Math.min(...stops)) : null;   /* en yakın (koruyan) stop */
        if (cur != null && (long ? sl < cur : sl > cur)) {
          if (!confirm(`⚠ Stop UZAKLAŞIYOR\n${S.coin} ${long ? "LONG" : "SHORT"} · giriş ${fmtP(S.pos.entry)}\nŞimdiki stop ${fmtP(cur)} → kayıp ≈ ${PA.usd(Math.max(0, lossAt(cur)), 2)}\nYeni stop ${fmtP(sl)} → kayıp ≈ ${PA.usd(Math.max(0, lossAt(sl)), 2)} (${PA.usd(lossAt(sl) - lossAt(cur), 2)} daha fazla)\n\nZararda olan pozisyonda stop'u uzaklaştırmak kaybı büyütür. Yine de değiştirilsin mi?`)) return say("Stop değiştirilmedi");
        } else if (!(await riskOk(Math.max(0, lossAt(sl)), `${S.coin} ${long ? "LONG" : "SHORT"} · yeni stop ${fmtP(sl)}`))) return say("Stop değiştirilmedi"); }
      try { await X.tpsl(S.coin, tp, sl); say(`TP/SL kuruldu${tp ? " · TP " + fmtP(tp) : ""}${sl ? " · SL " + fmtP(sl) : ""}`, true); } catch (er) { say("Hata: " + esc(er.message || er)); } refresh(); return; }
    if (t.closest("[data-ttpe]")) { if (S.pos && PA.hlTpEdit) PA.hlTpEdit(S.coin, { ...S.pos, coin: S.coin, mark: markOf(S.pos, S.book?.bid && S.book?.ask ? (S.book.bid + S.book.ask) / 2 : null) }, S.orders); return; }
    const cn = t.closest("[data-tcan]"); if (cn) { const o = (S.orders || []).find(x => x.oid === +cn.dataset.tcan);
      if (S.pos && isStop(o) && (S.orders || []).filter(isStop).length <= 1 && !confirm(`⚠ Bu, ${S.coin} pozisyonunun tek stop emri. Silinirse pozisyon korumasız kalır.\nSilinsin mi?`)) return;
      try { await X.cancel(S.coin, +cn.dataset.tcan); say("Emir iptal edildi", true); } catch (er) { say("Hata: " + esc(er.message || er)); } refresh(); }
  };
  el.onchange = e => { const id = e.target.id; const v = parseFloat(String(e.target.value || "").replace(",", "."));
    if (id === "tOne") { U.confirm = !e.target.checked; saveU(); }
    if (id === "tAuto") { U.autoTpsl = { ...(U.autoTpsl || {}), on: e.target.checked }; saveU(); if (!e.target.checked) { const tp = el.querySelector("#tTp"), sl = el.querySelector("#tSl"); if (tp?.value === S.autoTp) S.tp = ""; if (sl?.value === S.autoSl) S.sl = ""; } render(); }
    if (id === "tAuSl") { if (v > 0 && v <= 50) setAT({ sl: v }); else say("SL yüzdesi 0 ile 50 arasında olmalı"); }
    if (id === "tAuRr") { if (v >= 1 && v <= 10) { PA.setRiskCfg?.({ minRR: v }); setAT({}); document.dispatchEvent(new Event("pa-plan-cfg")); } else say("R:R 1 ile 10 arasında olmalı"); }
    if (id === "tSlOff") { if (v >= 0 && v <= 5) { U.slLimOff = v / 100; saveU(); } else say("SL limit payı %0 ile %5 arasında olmalı"); render(); }
    if (id === "tSlip") { if (v > 0 && v <= 10) { U.slip = v / 100; saveU(); } else say("Kayma %0,01 ile %10 arasında olmalı"); render(); }
    if (id === "tMaxSp") { if (v > 0 && v <= 20) { U.maxSpread = v / 100; saveU(); } else say("Maks. spread %0,01 ile %20 arasında olmalı"); render(); } };
  /* ---- emir defteri ---- */
  const N = 8; let obRaf = 0, obTm = 0, obT = 0;
  const schedBook = () => { if (obRaf || obTm) return; const w = 300 - (Date.now() - obT); if (w > 0) obTm = setTimeout(() => { obTm = 0; schedBook(); }, w); else obRaf = requestAnimationFrame(() => { obRaf = 0; obT = Date.now(); drawBook(); }); };
  function setBook(levels, live) { const bids = (levels?.[0] || []).map(l => [+l.px, +l.sz]), asks = (levels?.[1] || []).map(l => [+l.px, +l.sz]);
    if (!bids.length || !asks.length) return; const first = !S.book; S.book = { bid: bids[0][0], ask: asks[0][0], bids, asks, live, at: Date.now() };
    if (first && !PA.editing?.()) render(); else schedBook(); }
  function setBbo(bb) { const B = S.book; if (!B?.bids || !Array.isArray(bb)) return; const [b, a] = bb; let ch = false;
    /* en iyi fiyat defterin derinliğini aşacak kadar sıçradıysa satırları boşaltma: tam defterin gelmesini (~0,5 sn) bekle */
    if (b?.px) { const p = +b.px, z = +b.sz; const L = B.bids.filter(([x]) => x < p); if (L.length >= N - 1) { B.bids = [[p, z], ...L]; B.bid = p; ch = true; } }
    if (a?.px) { const p = +a.px, z = +a.sz; const L = B.asks.filter(([x]) => x > p); if (L.length >= N - 1) { B.asks = [[p, z], ...L]; B.ask = p; ch = true; } }
    if (ch) { B.at = Date.now(); B.live = true; schedBook(); } }
  function drawBook() {
    const box = el.querySelector("#tOb"), bbo = el.querySelector("#tBbo"), st = el.querySelector("#tObSt"); const B = S.book; if (!box || !B?.bids) return;
    const sp = sprd(); const bp = el.querySelector("#tBboP"); if (bp) { const nh = `Alış <b class="pos">${fmtP(B.bid)}</b> · Satış <b class="neg">${fmtP(B.ask)}</b> · Spread <b class="${sp > U.maxSpread ? "neg" : ""}">%${PA.num(sp * 100, 3)}</b>`; if (bp._h !== nh) { bp.innerHTML = nh; bp._h = nh; } }
    if (st) st.textContent = B.live ? "· canlı" : "· 3 sn'de bir";
    const cum = a => { let t = 0; return a.slice(0, N).map(([p, z]) => [p, z, t += z]); };
    const A = cum(B.asks), Bd = cum(B.bids); const mx = Math.max(A.at(-1)?.[2] || 0, Bd.at(-1)?.[2] || 0) || 1;
    const fz = z => z >= 1e6 ? PA.num(z / 1e6, 2) + " Mn" : z >= 1e3 ? PA.num(z / 1e3, 1) + " B" : PA.num(z, z >= 10 ? 1 : 4);
    let tb = box.querySelector("table.obt");
    if (!tb || tb.dataset.coin !== S.coin) { const sk = side => `<tr data-obpx="" title="Limit fiyatı olarak kullan"><td class="${side === "a" ? "neg" : "pos"}"></td><td class="r"></td><td class="r sub"></td><td class="obbar ${side}"><i></i></td></tr>`;
      box.innerHTML = `<table class="compact obt"><colgroup><col style="width:30%"><col style="width:20%"><col style="width:20%"><col style="width:30%"></colgroup><tr><th>Fiyat</th><th class="r">Miktar</th><th class="r">Toplam</th><th></th></tr>${sk("a").repeat(N)}
        <tr class="obmid"><td colspan="4"></td></tr>${sk("b").repeat(N)}</table>
        <p class="sub" style="margin:4px 0 0">Miktar ${esc(S.coin.split(":").pop())} cinsinden. Fiyata dokununca limit emrine yazılır.</p>`; tb = box.querySelector("table.obt"); tb.dataset.coin = S.coin; }
    const tx = (td, v) => { if (td.textContent !== v) td.textContent = v; };
    const put = (tr, r) => { if (!r) { tr.style.visibility = "hidden"; return; } tr.style.visibility = ""; const [p, z, c] = r; tr.dataset.obpx = p; const d = tr.children; tx(d[0], fmtP(p)); tx(d[1], fz(z)); tx(d[2], fz(c)); const w = (c / mx * 100).toFixed(1) + "%"; if (d[3].firstChild.style.width !== w) d[3].firstChild.style.width = w; };
    const ra = tb.querySelectorAll("tr[data-obpx]"); const Ar = A.slice().reverse(); for (let i = 0; i < N; i++) { put(ra[i], Ar[i - (N - Ar.length)]); put(ra[N + i], Bd[i]); }
    tx(tb.querySelector(".obmid td"), `Spread ${fmtP(B.ask - B.bid)} · %${PA.num(sp * 100, 3)} · orta ${fmtP((B.ask + B.bid) / 2)}`); }
  async function book() { if (S.dead || document.hidden) return; if (S.ws?.readyState === 1 && S.book?.live && Date.now() - S.book.at < 3e3) return; if (X.busy()) return;
    try { const d = await X.info({ type: "l2Book", coin: S.coin }); setBook(d.levels, false); } catch { } }
  /* canlı akış: Hyperliquid WebSocket l2Book (istek sınırına yük bindirmez); kopunca yoklama devam eder */
  function obWs() { if (S.dead) return; try { const ws = S.ws = new WebSocket("wss://api.hyperliquid.xyz/ws"); let sub = null;
      /* fast: true → defter ~0,5 sn'de bir (varsayılan yavaş mod ~10-12 sn); bbo → en iyi alış/satış ~0,1 sn'de bir */
      const subs = c => [{ type: "l2Book", coin: c, fast: true }, { type: "bbo", coin: c }];
      const subTo = c => { if (ws.readyState !== 1) return; if (sub) subs(sub).forEach(x => ws.send(JSON.stringify({ method: "unsubscribe", subscription: x }))); sub = c; subs(c).forEach(x => ws.send(JSON.stringify({ method: "subscribe", subscription: x }))); };
      S.obSub = subTo;
      ws.onopen = () => { subTo(S.coin); ws._p = setInterval(() => { try { ws.send('{"method":"ping"}'); } catch { } }, 30e3); };
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.channel === "l2Book" && m.data?.coin === S.coin) setBook(m.data.levels, true);
        else if (m.channel === "bbo" && m.data?.coin === S.coin) setBbo(m.data.bbo); };
      ws.onclose = () => { clearInterval(ws._p); if (S.ws === ws) { S.ws = null; if (S.book) S.book.live = false; if (!S.dead) setTimeout(obWs, 4000); } };
    } catch { } }
  el.addEventListener("click", e => { const r = e.target.closest("[data-obpx]"); if (!r) return; S.kind = "limit"; S.lpx = String(+r.dataset.obpx); render(); const i = el.querySelector("#tPx"); if (i) { i.value = S.lpx; i.focus(); } });
  el.addEventListener("toggle", e => { if (e.target.id === "tObD") { S.obOpen = e.target.open; if (e.target.open) drawBook(); } }, true);
  S.bt = setInterval(book, 3000); book(); obWs();
  render(); refresh(); S.tm = setInterval(refresh, 5000);
  return { close() { S.dead = true; S.offPlan?.(); clearTimeout(obTm); clearInterval(S.tm); clearInterval(S.bt); const w = S.ws; S.ws = null; if (w) { w.onclose = null; try { w.close(); } catch { } } } };
};

/* ---------------- Cüzdanlar sekmesi: terminal kartı ---------------- */
const T = { st: null, msg: "", at: 0 };
async function loadState() {   // ana ekran hesabı zaten okunuyorsa onu kullan (çift sorgu yok)
  const u = X.agent()?.user || PA.hlAcct?.userOf?.(); if (!u) return; const A = PA.hlAcct?.accts?.[u];
  if (A?.st && Date.now() - (PA.hlAcct.at || 0) < 10e3) { T.st = A.st; T.at = PA.hlAcct.at; return; }
  try { T.st = await X.state(u); T.at = Date.now(); T.msg = ""; } catch (e) { if (!/HL_BUSY/.test(String(e.message))) T.msg = "Hesap okunamadı: " + esc(e.message || e); } }
function renderCard() {
  const el = $("#hlTerm"); if (!el) return; const a = X.agent(); const s = T.st;
  if (!a) { const tp0 = $("#hlTermTop"); if (tp0) tp0.__set = ""; const u = PA.hlAcct?.userOf?.(); el.innerHTML = (u && s ? `<div class="note">Cüzdanlar'daki adresin <b class="mono">${short(u)}</b> Hyperliquid hesabı (salt okunur): hesap değeri <b>${PA.usd(s.eq, 2)}</b>, kullanılabilir ${PA.usd(s.avail, 2)}, ${s.positions.length} açık pozisyon. Hyperliquid sitesinden yatırdığın USDC ve açtığın pozisyonlar burada ve ana ekrandaki "Pozisyonlarım"da otomatik görünür.</div>` : "") + `<p>Hyperliquid'de (ana perp, trade[XYZ], Entropi) uygulamadan tek tıkla işlem yapmak için terminali bu cihazda bir kez kur.</p>
    <ol class="sub" style="margin:6px 0 0 18px"><li>Uygulamayı cüzdanının tarayıcısında aç (MetaMask, Rabby, Trust → tarayıcı → bu site).</li><li>"Terminali kur"a bas, cüzdanın imza isteğini onayla (ücretsiz, işlem değil).</li>
      <li>Bu cihazda bir işlem anahtarı oluşur; yalnızca işlem açıp kapatabilir, para çekemez. Anahtar bu tarayıcıda senin belirleyeceğin PIN ile şifreli kalır, hiçbir yere gönderilmez.</li></ol>
    <div class="row mt"><button class="btn pri" id="hlSetup" ${X.hasWallet() ? "" : "disabled"}>Terminali kur</button>${X.hasWallet() ? "" : '<span class="sub">bu tarayıcıda cüzdan yok</span>'}</div>
    <h3 class="mt">Rabby'de kurduysan: aktarım kodu ile ekle</h3>
    <p class="sub">Ana ekran uygulamasında ve normal tarayıcıda cüzdan olmadığı için kurulum orada yapılamaz. Rabby tarayıcısında kur → Cüzdanlar → Terminal → Güvenlik → "Başka tarayıcıya aktar" → kodu kopyala → buraya yapıştır ve aynı PIN'i gir.</p>
    <div class="row" style="gap:6px;flex-wrap:nowrap"><input id="hlImp" class="notranslate" placeholder="QNT1.… aktarım kodu" autocomplete="off" spellcheck="false" style="flex:1" value="${esc(T.imp || "")}"><button class="btn" id="hlImpGo">Ekle</button></div>
    ${T.msg ? `<div class="note mt">${T.msg}</div>` : ""}`; return; }
  const ab = s?.abstraction; const unified = /unified|portfolio|^[up]$/i.test(typeof ab === "string" ? ab : JSON.stringify(ab || ""));
  const top = $("#hlTermTop"); if (top) top.__set = `<div class="flex"><span>Hesap <b class="mono">${short(a.user)}</b> · işlem anahtarı ${short(a.addr)}</span><button class="btn sm" id="hlRefresh">Yenile</button></div>
    ${s ? `<div class="grid g4 mt"><div class="stat"><div class="k">Toplam hesap değeri</div><div class="v sm">${PA.usd(s.total ?? s.eq, 2)}</div><div class="d">${s.unified ? `tek teminat: spot ${PA.usd(s.spotVal ?? s.usdcSpot, 2)} · pozisyon teminatı ${PA.usd(s.eq, 2)} içinde · ` : ""}${Object.entries(s.perDex || {}).filter(([, v]) => v > 0.01).map(([d, v]) => `${dexName(d === "hl" ? "" : d)} ${PA.usd(v, 0)}`).join(" · ") || "perp bakiyesi yok"}</div></div>
      <div class="stat"><div class="k">Çekilebilir (perp)</div><div class="v sm">${PA.usd(s.avail, 2)}</div><div class="d">spot USDC ${PA.usd(s.usdcSpot, 2)}</div></div>
      <div class="stat"><div class="k">Açık pozisyon</div><div class="v sm">${s.positions.length}</div><div class="d">toplam ${PA.big(s.ntl)}</div></div>
      <div class="stat"><div class="k">Teminat modu</div><div class="v sm">${unified ? "Tek teminat" : "Ayrı"}</div><div class="d">${unified ? "tüm DEX'ler aynı USDC" : "trade[XYZ]/Entropi için USDC aktarmalı"}</div></div></div>` : '<p class="sub mt">Hesap yükleniyor…</p>'}
    ${s && !unified ? `<div class="note mt">trade[XYZ] ve Entropi (hisse, emtia) kendi teminatıyla çalışır. "Tek teminat"ı açarsan ana hesaptaki USDC tüm DEX'lerde kullanılır. <button class="btn sm pri" id="hlUnify">Tek teminatı aç</button></div>` : ""}
    ${s?.positions.length ? `<h3 class="mt">Pozisyonlar <span class="sub">${s.positions.length}</span></h3>${PA.hlPosCards ? PA.hlPosCards(s.positions, "data-hlclose") : ""}<div class="scroll" style="max-height:300px;overflow:auto"><table class="compact" style="min-width:680px"><tr><th>Varlık</th><th>Yön</th><th class="r">Büyüklük</th><th class="r">Giriş</th><th class="r">Şimdi</th><th class="r">K/Z</th><th class="r">Fonlama</th><th class="r">Likidasyon</th><th></th></tr>
      ${s.positions.map(p => `<tr><td><a href="#" class="vcoin" style="display:inline-flex" data-asset="${p.dex ? "us" : "crypto"}|${esc(p.coin.split(":").pop())}|${esc(p.dex ? p.coin : "")}">${PA.hlIcon ? PA.hlIcon(p.coin, 18) : ""}<b>${esc(p.coin)}</b></a> <span class="sub">${dexName(p.dex)}</span></td><td class="${p.szi > 0 ? "pos" : "neg"}">${p.szi > 0 ? "LONG" : "SHORT"} ${p.lev || ""}x</td>
        <td class="r">${PA.usd(p.ntl, 0)}</td><td class="r">${fmtP(p.entry)}</td><td class="r"><b>${fmtP(markOf(p))}</b></td><td class="r ${PA.cls(p.upnl)}">${PA.usd(p.upnl, 2)}</td><td class="r" >${X.fundTxt(p, markOf(p)).html}</td><td class="r">${fmtP(p.liq)}</td><td><button class="btn sm" data-hlclose="${esc(p.coin)}">Kapat</button></td></tr>`).join("")}</table></div>` : ""}
    ${s?.orders.length ? `<h3 class="mt">Açık emirler <span class="sub">${s.orders.length}</span></h3><div style="max-height:180px;overflow:auto">${s.orders.map(o => `<div class="flex sub"><span>${esc(o.coin)} ${o.side === "B" ? "Al" : "Sat"} ${o.sz} @ ${o.isTrigger ? "tetik " + o.triggerPx : o.limitPx} ${o.orderType || ""}</span><button class="btn sm" data-hlcan="${esc(o.coin)}|${o.oid}">İptal</button></div>`).join("")}</div>` : ""}
`;
  el.__set = `<details class="mt"${T.moreOpen ? " open" : ""} id="hlMore"><summary><b>Para yatır / çek · DEX'ler arası aktarım · güvenlik</b></summary>
    <h3 class="mt">Para yatır / çek</h3>${X.hasWallet() ? "" : '<p class="note">Bu tarayıcıda cüzdan yok: yatırma, çekme ve DEX\'ler arası aktarım cüzdan imzası ister. Bunları Rabby tarayıcısında ya da Hyperliquid sitesinden yap; bakiye burada otomatik görünür. İşlem açıp kapatma burada çalışır.</p>'}
    <div class="row" style="gap:6px;flex-wrap:wrap"><input id="hlDep" inputmode="decimal" placeholder="USDC (Arbitrum)" style="width:140px"><button class="btn" ${X.hasWallet() ? "" : "disabled"} id="hlDepGo">Yatır</button>
      <input id="hlWd" inputmode="decimal" placeholder="USDC" style="width:110px"><button class="btn" ${X.hasWallet() ? "" : "disabled"} id="hlWdGo">Çek</button></div>
    <p class="sub">Yatırma: cüzdandaki Arbitrum ağındaki <b>yerel USDC</b> (USDC.e değil) Hyperliquid köprüsüne gönderilir, ~1 dakikada hesaba geçer; en az 6 USDC (5 altı kaybolur). Çekme: ana cüzdanın imzasıyla aynı adrese, Arbitrum'a; Hyperliquid 1 USDC ücret keser, birkaç dakika sürer.</p>
    <h3 class="mt">DEX'ler arası USDC aktar</h3>
    <div class="row" style="gap:6px;flex-wrap:wrap"><select id="hlFrom" style="width:auto"><option value="">Hyperliquid</option><option value="xyz">trade[XYZ]</option><option value="io">Entropi</option></select> →
      <select id="hlTo" style="width:auto"><option value="xyz">trade[XYZ]</option><option value="io">Entropi</option><option value="">Hyperliquid</option></select><input id="hlSa" inputmode="decimal" placeholder="USDC" style="width:100px"><button class="btn" ${X.hasWallet() ? "" : "disabled"} id="hlSaGo">Aktar</button></div>
    ${T.msg ? `<div class="note mt">${T.msg}</div>` : ""}
    <h3 class="mt">Güvenlik</h3>
    <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><span class="pill ${a.unlocked ? "warn" : "good"}">${a.unlocked ? `🔓 kilit açık · ${lkTxt(X.lockLeft())} kaldı` : "🔒 kilitli"}</span>
      ${a.unlocked ? '<button class="btn sm" id="hlLock">Şimdi kilitle</button>' : '<button class="btn sm" id="hlUnlock">Kilidi aç</button>'}<button class="btn sm" id="hlPinSet">${a.sealed ? "PIN değiştir" : "PIN belirle"}</button>
      <button class="btn sm" id="hlExp">Başka tarayıcıya aktar</button>
      <span class="sub">Kilit süresi</span><select id="hlLockMin" style="width:auto">${[[15, "15 dk"], [60, "1 saat"], [480, "8 saat"], [1440, "24 saat"], [10080, "7 gün"], [43200, "30 gün"], [129600, "3 ay"], [262800, "6 ay"], [525600, "1 yıl"]].map(([v, l]) => `<option value="${v}" ${(U.lockMin || 480) === v ? "selected" : ""}>${l}</option>`).join("")}</select>
      <span class="sub">Tek işlemde en fazla kayıp</span><select id="hlRisk" style="width:auto">${[0.01, 0.02, 0.03, 0.05, 0.1].map(v => `<option value="${v}" ${riskMax() === v ? "selected" : ""}>hesabın %${v * 100}'i</option>`).join("")}</select>
      <span class="sub">Emir üst sınırı</span><input id="hlCap" inputmode="decimal" style="width:100px" value="${U.maxUsd || 60000}"><button class="btn sm" id="hlCapSet">Kaydet</button></div>
    <div class="mt"><b>Anahtarı aktarım koduyla değiştir</b> <span class="sub">(başka cihazda terminali yeniden kurduysan: oradan aldığın QNT1… kodunu yapıştır, o cihazdaki PIN'i gir; buradaki eski anahtarın yerini alır)</span>
      <div class="row mt" style="gap:6px;flex-wrap:nowrap"><input id="hlImp" class="notranslate" placeholder="QNT1.… aktarım kodu" autocomplete="off" spellcheck="false" style="flex:1" value="${esc(T.imp || "")}"><button class="btn pri" id="hlImpGo">Değiştir</button></div></div>
    <div class="mt"><button class="btn sm" id="hlAgChk">Anahtarı borsada kontrol et</button> <span class="sub">Hyperliquid'de bu hesaba onaylı işlem anahtarlarını listeler.</span>${T.agChk ? `<div class="note mt">${T.agChk}</div>` : ""}</div>
    <p class="sub">İşlem anahtarı bu cihazda PIN ile şifreli (PBKDF2 + AES-256); bir kez PIN girince seçtiğin kilit süresi boyunca (her işlemde yeniden başlar) tekrar sorulmaz; uygulamayı kapatıp açsan da süre içinde açık kalır (tarayıcının dışa çıkarılamayan anahtarıyla şifreli oturum). "Şimdi kilitle" oturumu hemen siler. Anahtar para çekemez; çekim ve transfer her seferinde ana cüzdan imzası ister. Yedeklere, depoya, sunucuya gitmez.</p>
    <details class="mt"><summary class="sub">Telefonu kaybedersen / anahtarı kaldır</summary><p class="sub">Hyperliquid → More → API sayfasından "Quantico" anahtarını iptal et (Revoke); anahtar anında geçersiz olur. Bu cihazdan silmek için:</p><button class="btn sm" id="hlForget">İşlem anahtarını bu cihazdan sil</button></details></details>`;
}
PA.hlTermRender = () => { const u = X.agent()?.user || PA.hlAcct?.userOf?.(); const st = PA.hlAcct?.accts?.[u]?.st; if (st) { T.st = st; T.at = PA.hlAcct.at; } renderCard(); };
const say = (m, ok) => { T.msg = `<span class="${ok ? "pos" : "neg"}">${m}</span>`; renderCard(); };
document.addEventListener("toggle", e => { if (e.target.id === "hlMore") T.moreOpen = e.target.open; }, true);
document.addEventListener("change", e => { if (e.target.id === "hlLockMin") { U.lockMin = +e.target.value; saveU(); X.lockChanged?.(); PA.toast?.("Kilit süresi kaydedildi: " + (e.target.selectedOptions?.[0]?.text || "")); renderCard(); }
  if (e.target.id === "hlRisk") { U.riskMax = +e.target.value; saveU(); PA.toast?.(`Kayıp sınırı: hesabın %${U.riskMax * 100}'i`); } });
document.addEventListener("click", async e => {
  const t = e.target; if (!t.closest("#hlTerm, #hlTermTop")) return; const num = id => parseFloat(($(id)?.value || "").replace(",", "."));
  try {
    if (t.closest("#hlSetup")) { const r = await PA.hlSetupFlow(); if (r) { say(`Terminal kuruldu: hesap ${short(r.user)}`, true); await loadState(); renderCard(); } return; }
    if (t.closest("#hlImpGo")) { const c = ($("#hlImp")?.value || "").trim(); T.imp = c; if (!c) return say("Aktarım kodunu yapıştır"); const p = await PA.hlAskPin("Rabby'de belirlediğin PIN'i gir", false); if (!p) return;
      const r = await X.importCode(c, p); T.imp = ""; say(`Terminal bu tarayıcıya eklendi: hesap ${short(r.user)}`, true); await loadState(); renderCard(); return; }
    if (t.closest("#hlExp")) { if (!confirm("Aktarım kodu PIN'inle şifreli işlem anahtarını içerir. Yalnızca kendi cihazına aktar, kimseyle paylaşma. Gösterilsin mi?")) return;
      const code = X.exportCode(); try { await navigator.clipboard.writeText(code); } catch { }
      T.msg = `<b>Aktarım kodu</b> (panoya kopyalandı): <textarea class="notranslate mono" readonly rows="3" style="width:100%;font-size:11px">${esc(code)}</textarea><span class="sub">Ana ekran uygulamasında Cüzdanlar → Terminal → "Aktarım kodu ile ekle"ye yapıştır ve aynı PIN'i gir. Kodu kimseyle paylaşma.</span>`; renderCard(); return; }
    if (t.closest("#hlLock")) { X.lock(); say("Kilitlendi", true); return; }
    if (t.closest("#hlUnlock")) { const p = await PA.hlAskPin("PIN'ini gir", false); if (p) { await X.unlock(p); say("Kilit açıldı (15 dk)", true); } return; }
    if (t.closest("#hlPinSet")) { const p1 = await PA.hlAskPin("Yeni PIN/parola (en az 6 karakter)", true); if (!p1) return; const p2 = await PA.hlAskPin("Yeni PIN'i tekrar gir", true); if (p1 !== p2) return say("PIN'ler eşleşmedi"); if (!X.agent().unlocked) { const o = await PA.hlAskPin("Mevcut PIN'ini gir", false); if (!o) return; await X.unlock(o); } await X.setPin(p1); say("PIN güncellendi", true); return; }
    if (t.closest("#hlCapSet")) { const v = parseFloat(($("#hlCap")?.value || "").replace(",", ".")); if (!(v >= 10)) return say("Geçerli bir tutar gir"); U.maxUsd = v; saveU(); say(`Emir üst sınırı ${PA.usd(v, 0)}`, true); return; }
    if (t.closest("#hlAgChk")) { const ag = X.agent(); if (!ag) return say("Terminal kurulu değil");
      const L = await X.info({ type: "extraAgents", user: ag.user }).catch(e => { throw new Error("Borsa sorgusu: " + (e.message || e)); });
      const mine = (L || []).find(x => String(x.address).toLowerCase() === String(ag.addr).toLowerCase());
      T.agChk = `Hesap <b class="mono">${short(ag.user)}</b> · bu cihazdaki anahtar <b class="mono">${short(ag.addr)}</b><br>` +
        (mine ? `<b class="pos">Borsada onaylı</b> (ad: ${esc(mine.name || "—")}${mine.validUntil ? ", geçerlilik: " + trIso(+mine.validUntil).slice(0, 16).replace("T", " ") + " UTC+3" : ""}).`
              : `<b class="neg">Bu anahtar borsada onaylı DEĞİL.</b> Terminali cüzdan tarayıcısında yeniden kur ("Bu cihazdan sil" → "Terminali kur") ve yeni kodu buraya aktar.`) +
        `<br>Hesaba onaylı anahtarlar (${(L || []).length}): ${(L || []).map(x => `${esc(x.name || "adsız")} ${short(x.address)}`).join(" · ") || "yok"}`;
      renderCard(); return; }
    if (t.closest("#hlRefresh")) { await loadState(); renderCard(); return; }
    if (t.closest("#hlUnify")) { await X.unify(); say("Tek teminat açıldı", true); await loadState(); renderCard(); return; }
    if (t.closest("#hlForget")) { if (confirm("İşlem anahtarı bu cihazdan silinsin mi?")) { X.forget(); T.st = null; renderCard(); } return; }
    if (t.closest("#hlDepGo")) { const a = num("#hlDep"); if (!confirm(`${a} USDC Arbitrum'dan Hyperliquid'e yatırılsın mı?`)) return; const tx = await X.deposit(a); say(`Yatırma işlemi gönderildi: ${esc(String(tx).slice(0, 14))}… (~1 dk)`, true); return; }
    if (t.closest("#hlWdGo")) { const a = num("#hlWd"); const ag = X.agent(); if (!(a > 1)) return say("Tutar 1 USDC'den büyük olmalı (1 USDC ücret)"); if (!confirm(`${a} USDC, ${short(ag.user)} adresine (Arbitrum) çekilsin mi? Ücret 1 USDC.`)) return; await X.withdraw(a, ag.user); say("Çekim talebi gönderildi; birkaç dakika içinde Arbitrum'a geçer.", true); await loadState(); renderCard(); return; }
    if (t.closest("#hlSaGo")) { const a = num("#hlSa"), f = $("#hlFrom").value, to = $("#hlTo").value; if (f === to) return say("Kaynak ve hedef farklı olmalı"); if (!(a > 0)) return say("Tutar gir"); await X.sendAsset(f, to, a); say(`${a} USDC aktarıldı: ${dexName(f)} → ${dexName(to)}`, true); await loadState(); renderCard(); return; }
    const c = t.closest("[data-hlclose]"); if (c) { if (!confirm(c.dataset.hlclose + " pozisyonu piyasadan kapatılsın mı?")) return; await X.close(c.dataset.hlclose, 1, U.slip); say(c.dataset.hlclose + " kapatıldı", true); await loadState(); renderCard(); return; }
    const o = t.closest("[data-hlcan]"); if (o) { const [coin, oid] = o.dataset.hlcan.split("|"); await X.cancel(coin, +oid); say("Emir iptal edildi", true); await loadState(); renderCard(); }
  } catch (er) { say("Hata: " + esc(er.message || er)); }
});
/* ---------------- terminal kartı: varlık ara → işlem paneli (kart yenilenirken kaybolmaz) ---------------- */
let TP = null, TPsym = null;
/* Hyperliquid tarzı piyasa seçici: DEX sekmeleri (Kripto = Hyperliquid perp · trade[XYZ] · Entropi), tür filtresi, arama, sıralama.
   Canlı: ekranda görünen satırlar için işlem akışı (trades, her işlemde), diğerleri için toplu orta fiyat akışı (allMids);
   hacim ve 24 saat önceki fiyat yalnızca açık DEX için 20 sn'de bir. */
const MK = { rows: [], by: {}, at: {}, dex: "", typ: "all", q: "", sort: "vol", open: false, ws: null, subs: new Set(), flash: {}, raf: 0 };
const CATRE = { endeks: /^(SP500|XYZ100|US500|USTECH|SMALL2000|US30|VIX|DXY|JP225|KR200|EWY|EWJ|EWZ|EWT|XLE|URNM|MAG7|MAGS|SEMIS|SMH|SOXL|SOXS|XBI|TLT|NIFTY|IBOV|KORU)$/, emtia: /^(GOLD|SILVER|PLATINUM|PALLADIUM|COPPER|ALUMINIUM|CL|BRENTOIL|NATGAS|URANIUM|CORN|WHEAT|TTF|HO|JPY|EUR|GBP|KRW|USBOND)$/ };
const catOf = (dex, b) => !dex ? "kripto" : CATRE.endeks.test(b) ? "endeks" : CATRE.emtia.test(b) ? "emtia" : "hisse";
const DEXT = [["", "Kripto", "Hyperliquid perp"], ["xyz", "trade[XYZ]", "HIP-3"], ["io", "Entropi", "HIP-3"]];
async function loadDex(d, force) {
  if (!force && Date.now() - (MK.at[d] || 0) < 20e3) return; if (X.busy()) return;
  try { const [m, c] = await X.info(d ? { type: "metaAndAssetCtxs", dex: d } : { type: "metaAndAssetCtxs" }); MK.at[d] = Date.now();
    m.universe.forEach((u, i) => { if (u.isDelisted) return; const x = c[i] || {}; const px = +(x.markPx || x.midPx); if (!px) return; const b = u.name.split(":").pop();
      const r = MK.by[u.name] || (MK.by[u.name] = { coin: u.name, base: b, dex: d, cat: catOf(d, b) }); Object.assign(r, { pv: +x.prevDayPx || r.pv, vol: +x.dayNtlVlm || 0, lev: u.maxLeverage }); if (!r.live || Date.now() - r.live > 10e3) r.px = px; });
    MK.rows = Object.values(MK.by); } catch { }
}
const loadMk = async () => { await Promise.all(DEXT.map(([d]) => loadDex(d))); };
/* canlı akış */
function mkWs() {
  if (MK.ws && MK.ws.readyState <= 1) return; const ws = MK.ws = new WebSocket("wss://api.hyperliquid.xyz/ws"); MK.subs = new Set();
  ws.onopen = () => { for (const d of ["", "xyz", "io"]) ws.send(JSON.stringify({ method: "subscribe", subscription: d ? { type: "allMids", dex: d } : { type: "allMids" } })); syncSubs(); ws._p = setInterval(() => { try { ws.send('{"method":"ping"}'); } catch { } }, 30e3); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.channel === "trades") { for (const t of m.data || []) { const r = MK.by[t.coin]; if (!r) continue; const p = +t.px; if (r.px && p !== r.px) MK.flash[t.coin] = p > r.px ? 1 : -1; r.px = p; r.live = Date.now(); } soon(); }
    else if (m.channel === "allMids") { for (const [c, v] of Object.entries(m.data?.mids || {})) { const r = MK.by[c]; if (r && (!r.live || Date.now() - r.live > 5e3)) r.px = +v; } soon(); } };
  ws.onclose = () => { clearInterval(ws._p); if (MK.ws === ws) { MK.ws = null; if (MK.open && PA.curTab?.() === "cuzdan") setTimeout(mkWs, 3000); } };
}
function syncSubs() { const ws = MK.ws; if (!ws || ws.readyState !== 1) return; const want = new Set(MK.visible || []);
  for (const c of MK.subs) if (!want.has(c)) { ws.send(JSON.stringify({ method: "unsubscribe", subscription: { type: "trades", coin: c } })); MK.subs.delete(c); }
  for (const c of want) if (!MK.subs.has(c)) { ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "trades", coin: c } })); MK.subs.add(c); } }
function mkStop() { if (MK.ws) { const w = MK.ws; MK.ws = null; try { w.close(); } catch { } } MK.subs = new Set(); }
const soon = () => { if (!MK.raf && MK.open) MK.raf = setTimeout(() => { MK.raf = 0; renderMk(); }, 400); };
function renderMk() {
  const el = $("#hlMk"); if (!el) return; el.hidden = !MK.open; if (!MK.open) return;
  const q = MK.q.trim().toUpperCase(); const inDex = MK.rows.filter(r => r.dex === MK.dex);
  const cntD = Object.fromEntries(DEXT.map(([d]) => [d, MK.rows.filter(r => r.dex === d).length])); const cntT = { all: inDex.length }; inDex.forEach(r => cntT[r.cat] = (cntT[r.cat] || 0) + 1);
  let L = (q ? findMk(MK.q) : inDex).filter(r => q || MK.typ === "all" || r.cat === MK.typ).map(r => ({ ...r, chg: r.pv ? (r.px / r.pv - 1) * 100 : null }));
  L.sort(MK.sort === "chg" ? (a, b) => (b.chg ?? -1e9) - (a.chg ?? -1e9) : MK.sort === "chgA" ? (a, b) => (a.chg ?? 1e9) - (b.chg ?? 1e9) : MK.sort === "ad" ? (a, b) => a.base.localeCompare(b.base) : (a, b) => b.vol - a.vol);
  el.querySelector("#hlMkD").__set = DEXT.map(([d, l, sub]) => `<button data-mkd="${d}" class="${MK.dex === d && !q ? "on" : ""}">${l} <span class="sub">${sub} · ${cntD[d] || 0}</span></button>`).join("");
  el.querySelector("#hlMkC").__set = MK.dex && !q ? [["all", "Tümü"], ["hisse", "Hisse"], ["endeks", "Endeks"], ["emtia", "Emtia & döviz"]].map(([k2, l]) => `<button data-mkc="${k2}" class="${MK.typ === k2 ? "on" : ""}">${l} <span class="sub">${cntT[k2] || 0}</span></button>`).join("") : "";
  el.querySelector("#hlMkS").__set = [["vol", "Hacim"], ["chg", "Yükselen"], ["chgA", "Düşen"], ["ad", "A-Z"]].map(([k2, l]) => `<button data-mks="${k2}" class="${MK.sort === k2 ? "on" : ""}">${l}</button>`).join("");
  const head = `<tr><th>Piyasa</th><th class="r">Fiyat</th><th class="r">24s</th><th class="r">Hacim</th></tr>`; const show = L.slice(0, 120);
  PA.patchRows(el.querySelector("#hlMkT"), head, show.map(r => { const f = MK.flash[r.coin]; return { k: r.coin, html: `<tr data-hlpick="${esc(r.coin)}" style="cursor:pointer"><td>${PA.hlIcon ? PA.hlIcon(r.coin, 16) + " " : ""}<b>${esc(r.base)}</b> <span class="sub">${r.dex ? dexName(r.dex) : "perp"} · ${r.lev || "?"}x</span></td>
    <td class="r mono ${f > 0 ? "fl-up" : f < 0 ? "fl-dn" : ""}">${fmtP(r.px)}</td><td class="r ${PA.cls(r.chg)}">${r.chg == null ? "—" : PA.pct(r.chg, 2)}</td><td class="r">${PA.big(r.vol)}</td></tr>` }; }));
  MK.flash = {};
  el.querySelector("#hlMkI").textContent = (L.length > 120 ? `${L.length} piyasadan ilk 120 · ` : `${L.length} piyasa · `) + `ilk 25 satır her işlemde canlı, diğerleri birkaç saniyede bir`;
  MK.visible = show.slice(0, 25).map(r => r.coin); syncSubs();
}
async function tradeWrap() {
  const el = $("#hlTradeWrap"); if (!el) return;
  if (!el.dataset.ready) { el.dataset.ready = 1;
    el.innerHTML = `<h3 style="margin:0">İşlem aç</h3>
      <div class="row mt" style="gap:6px;flex-wrap:nowrap"><button class="btn pri" id="hlMkBtn" style="flex:0 0 auto">Piyasa seç ▾</button><input id="hlCoin" class="notranslate" placeholder="Ara: BTC, NVDA, GOLD…" autocomplete="off" style="flex:1"></div>
      <div class="row mt" style="gap:4px;flex-wrap:wrap">${["BTC", "ETH", "SOL", "HYPE", "NVDA", "TSLA", "GOLD", "SP500"].map(c => `<button class="btn sm" data-hlq="${c}">${c}</button>`).join("")}</div>
      <div id="hlMk" class="card mt" hidden style="padding:8px"><div class="seg seg-sm" id="hlMkD" style="flex-wrap:wrap"></div><div class="seg seg-sm mt" id="hlMkC" style="flex-wrap:wrap"></div><div class="flex mt"><div class="seg seg-sm" id="hlMkS"></div><span class="sub" id="hlMkI"></span></div>
        <div class="scroll mt" style="max-height:360px;overflow:auto"><table class="compact" id="hlMkT"></table></div></div>
      <div id="hlTradeBox" class="mt"></div>`; }
}
/* seçilen piyasa: grafik + piyasa karşılaştırması + işlem paneli (haberdeki görünümün aynısı) */
async function openCoin(coin) {
  const box = $("#hlTradeBox"); if (!box) return; const base = coin.split(":").pop(); const dex = coin.includes(":") ? coin.split(":")[0] : "";
  TP?.close(); TP = null; TPsym = coin; MK.open = false; mkStop(); renderMk();
  box.innerHTML = `<div class="card" style="padding:10px"><div class="flex"><h3 style="margin:0">${esc(base)} <span class="sub">${dex ? dexName(dex) : "Hyperliquid perp"}</span></h3><button class="btn sm" id="hlTpClose">Kapat</button></div><div class="mt"></div></div>`;
  TP = PA.assetView(box.querySelector(".mt"), { k: dex ? "us" : "crypto", s: base, hl: coin });
  box.scrollIntoView({ block: "start", behavior: "smooth" });
}
/* şirket / emtia adı → Hyperliquid sembolü (Tesla → TSLA, altın → GOLD) */
const ALIAS = { TESLA: "TSLA", NVIDIA: "NVDA", APPLE: "AAPL", MICROSOFT: "MSFT", GOOGLE: "GOOGL", ALPHABET: "GOOGL", AMAZON: "AMZN", NETFLIX: "NFLX", ORACLE: "ORCL", INTEL: "INTC", PALANTIR: "PLTR", COINBASE: "COIN", ROBINHOOD: "HOOD", MICROSTRATEGY: "MSTR", STRATEGY: "MSTR", CIRCLE: "CRCL", MICRON: "MU", SANDISK: "SNDK", BROADCOM: "AVGO", QUALCOMM: "QCOM", TSMC: "TSM", SAMSUNG: "SMSN", ALIBABA: "BABA", RIVIAN: "RIVN", GAMESTOP: "GME", COSTCO: "COST", "ELI LILLY": "LLY", LILLY: "LLY", OPENAI: "OAI", ANTHROPIC: "ANTH", TENCENT: "TCNT", GOPRO: "GPRO", CROWDSTRIKE: "CRWD", REDDIT: "RDDT", CLOUDFLARE: "NET", MODERNA: "MRNA", CHEVRON: "CVX", DELL: "DELL", "SK HYNIX": "SKHX", HYNIX: "SKHX", ROCKETLAB: "RKLB", "ROCKET LAB": "RKLB", ASML: "ASML", ARM: "ARM", NOKIA: "NOK", EBAY: "EBAY", ZOOM: "ZM", DRAFTKINGS: "DKNG", BLACKSTONE: "BX", PALOALTO: "PANW", "PALO ALTO": "PANW",
  ALTIN: "GOLD", GÜMÜŞ: "SILVER", GUMUS: "SILVER", PLATIN: "PLATINUM", PALADYUM: "PALLADIUM", BAKIR: "COPPER", PETROL: "CL", "HAM PETROL": "CL", WTI: "CL", OIL: "CL", BRENT: "BRENTOIL", DOĞALGAZ: "NATGAS", DOGALGAZ: "NATGAS", "DOĞAL GAZ": "NATGAS", GAS: "NATGAS", "S&P": "SP500", "S&P500": "SP500", "S&P 500": "SP500", SPX: "SP500", NASDAQ: "XYZ100", NDX: "XYZ100", YEN: "JPY", EURO: "EUR", STERLIN: "GBP", NIKKEI: "JP225", KOSPI: "KR200", BITCOIN: "BTC", ETHEREUM: "ETH", SOLANA: "SOL", HYPERLIQUID: "HYPE" };
const dexOrd = r => ((["", "xyz", "io"].indexOf(r.dex) + 1) || 9);
/* arama: "xyz:TSLA" / "io:NVDA" tam piyasa; "Tesla" ad; "TSL" kısmi */
function findMk(q) {
  q = String(q || "").trim(); if (!q) return [];
  const U = q.toUpperCase(), byRank = a => a.sort((x, y) => dexOrd(x) - dexOrd(y) || (y.vol || 0) - (x.vol || 0));
  if (q.includes(":")) { const [d, b] = q.split(":"); const D = d.trim().toLowerCase(), B = (ALIAS[b.trim().toUpperCase()] || b.trim().toUpperCase());
    const dd = D === "hl" || D === "kripto" ? "" : D; return byRank(MK.rows.filter(r => r.dex === dd && r.base.startsWith(B))); }
  const b = ALIAS[U] || ALIAS[U.replace(/\s+/g, "")] || U;
  const ex = MK.rows.filter(r => r.base === b); if (ex.length) return byRank(ex);
  const al = Object.entries(ALIAS).filter(([k]) => k.startsWith(U)).map(([, v]) => v);
  return byRank(MK.rows.filter(r => r.base.startsWith(U) || al.includes(r.base))).concat(byRank(MK.rows.filter(r => !r.base.startsWith(U) && !al.includes(r.base) && r.base.includes(U))));
}
async function openTrade(sym) {
  sym = String(sym || "").trim(); if (!sym) return; await loadMk();
  if (!MK.rows.length) { await new Promise(r => setTimeout(r, 1500)); await Promise.all(DEXT.map(([d]) => loadDex(d, true))); }
  const m = findMk(sym)[0];
  if (!m) { const box = $("#hlTradeBox"); if (box) box.innerHTML = `<p class="sub">${esc(sym)} Hyperliquid'de (ana perp, trade[XYZ], Entropi) bulunamadı${MK.rows.length ? "" : " (piyasa listesi yüklenemedi, birkaç saniye sonra tekrar dene)"}. Sembolle ara (ör. TSLA, xyz:TSLA, io:NVDA) ya da "Piyasa seç"ten listeye bak.</p>`; return; }
  openCoin(m.coin);
}
document.addEventListener("click", async e => {
  const q = e.target.closest("[data-hlq]"); if (q) { openTrade(q.dataset.hlq); return; }
  if (e.target.closest("#hlMkBtn")) { MK.open = !MK.open; if (MK.open) { mkWs(); renderMk(); await loadMk(); } else mkStop(); renderMk(); return; }
  const dx = e.target.closest("[data-mkd]"); if (dx) { MK.dex = dx.dataset.mkd; MK.typ = "all"; MK.q = ""; const i2 = $("#hlCoin"); if (i2) i2.value = ""; renderMk(); loadDex(MK.dex, true).then(renderMk); return; }
  const c = e.target.closest("[data-mkc]"); if (c) { MK.typ = c.dataset.mkc; renderMk(); return; }
  const so = e.target.closest("[data-mks]"); if (so) { MK.sort = so.dataset.mks; renderMk(); return; }
  const pk = e.target.closest("[data-hlpick]"); if (pk) { openCoin(pk.dataset.hlpick); return; }
  if (e.target.closest("#hlTpClose")) { TP?.close(); TP = null; const b = $("#hlTradeBox"); if (b) b.innerHTML = ""; }
});
document.addEventListener("input", async e => { if (e.target.id !== "hlCoin") return; MK.q = e.target.value; if (!MK.open) { MK.open = true; mkWs(); renderMk(); await loadMk(); } renderMk(); });
document.addEventListener("keydown", e => { if (e.target.id === "hlCoin" && e.key === "Enter") openTrade(e.target.value); });
/* piyasa listesi açıkken 15 sn'de bir tazele; sekmeden çıkınca grafik bağlantılarını kapat */
setInterval(async () => { if (PA.curTab?.() !== "cuzdan") { if (TP) { TP.close(); TP = null; const b = $("#hlTradeBox"); if (b) b.innerHTML = ""; } if (MK.ws) mkStop(); return; }
  if (MK.open && !document.hidden) { mkWs(); await loadDex(MK.dex); renderMk(); } }, 5e3);
document.addEventListener("visibilitychange", () => { if (document.hidden) mkStop(); else if (MK.open && PA.curTab?.() === "cuzdan") mkWs(); });

const base = PA.views.cuzdan; if (base) PA.views.cuzdan = () => { base(); tradeWrap(); renderCard(); if (Date.now() - T.at > 5e3) loadState().then(renderCard); };
setInterval(() => { if (PA.curTab?.() === "cuzdan" && !document.hidden && !PA.editing?.()) PA.hlTermRender(); }, 3e3);
})();
