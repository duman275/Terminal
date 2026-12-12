/* Cyra & Vega zincir üstü analiz (v419, yalnızca sahibin cihazında; PA.cyraOnchain).
   aixbt tarzı: sunucunun saatlik/günlük yazdığı herkese açık zincir üstü veriden kısa, sayılı sinyaller + kendi yorumları.
   Kaynaklar (data/*.json, kişisel veri yok): borsa rezervleri (cexflow: DefiLlama CEX, Binance/OKX/Bybit/Robinhood/Hyperliquid),
   Coin Metrics borsa giriş/çıkışı ve borsa bakiyesi (gncq.cm), değerleme (deep_onchain: MVRV-Z, SOPR, STH-SOPR, Puell; gncq.bg maliyet tabanları),
   ağ etkinliği (chains: aktif adres, işlem, borsa arzı, hash, yakım), Hyperliquid en kârlı 60 tüccar (deep_whales: long/short, son hareketler),
   OKX taker alış/satış ve long/short hesap oranı (gncq.okx). Canlı fiyat Hyperliquid.
   Komutlar: "zincir üstü analiz", "onchain analiz", "btc zincir üstü", "balinalar ne yapıyor", "akıllı para ne yapıyor",
   "borsa rezervleri ne diyor", "zincir üstü uyarılarını kapat/aç". Claude aracı onchain_analysis.
   Kendiliğinden: 30 dk'da bir güçlü yeni sinyal olursa Vega yazar (günde en çok 3, yalnızca yazılı + bildirim; ses başlatmaz). */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K || !PA.isOwner?.()) return;
const esc = PA.esc, st = K.st, G = PA.cyraVega;
const Z = st.zincir = st.zincir && typeof st.zincir === "object" ? st.zincir : {}; if (Z.on == null) Z.on = true; Z.seen = Z.seen || {}; Z.day = Z.day || {};
const num = (x, d = 1) => PA.num ? PA.num(x, d) : (+x).toFixed(d);
const big = x => PA.bigN ? PA.bigN(x) : num(x, 0);
const sg = (x, d = 1) => (x > 0 ? "+" : x < 0 ? "−" : "") + num(Math.abs(x), d);
const usd = x => big(Math.abs(x)) + " $";
const FD = {};
async function file(n) { const c = FD[n]; if (c && Date.now() - c.t < 10 * 6e4) return c.d;
  try { const r = await fetch(`data/${n}.json`, { cache: "no-cache" }); if (r.ok) { const d = await r.json(); FD[n] = { t: Date.now(), d }; return d; } } catch { } return c?.d || null; }
async function px(c) { try { const [m, x] = await PA.hlCtx("", 3e4); const i = m.universe.findIndex(u => u.name === c); if (i < 0) return null; const a = x[i];
    return { p: +a.markPx, p24: +a.prevDayPx, fund: +a.funding, oi: +a.openInterest * +a.markPx }; } catch { return null; } }
const NAME = { BTC: "BTC", ETH: "ETH", SOL: "SOL", HYPE: "HYPE", USD: "Stabil (USDT+USDC)" };

/* ---- sinyaller: {k kategori, dir +1/−1/0, w ağırlık 1–3, t metin, y neden önemli, key} ---- */
async function signals(coin) {
  const [cf, oc, wh, gn, ch] = await Promise.all(["cexflow", "deep_onchain", "deep_whales", "gncq", "chains"].map(file));
  const P = coin === "USD" ? { p: 1 } : await px(coin); const S = [];
  const add = (k, dir, w, t, y, key) => S.push({ k, dir, w, t, y, key: key || k + ":" + coin });
  /* 1) borsa rezervleri */
  if (cf?.cex) { let L = 0, D1 = 0, D7 = 0, n = 0; const by = [];
    for (const x of cf.cex) { const s = x.tok?.[coin]; if (!s || s.length < 9) continue; const l = s.at(-1)[1], a = s.at(-2)[1], b = s.at(-8)[1]; L += l; D1 += l - a; D7 += l - b; n++; by.push([x.n, l - b]); }
    if (n && L) { const p7 = D7 / (L - D7) * 100, p1 = D1 / (L - D1) * 100, inv = coin === "USD", m = P?.p || 0;
      const top = by.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      if (Math.abs(p7) >= 0.4 || Math.abs(p1) >= 0.5) { const out = D7 < 0, odd = Math.abs(p7) > 25, dir = odd ? 0 : inv ? (out ? -1 : 1) : (out ? 1 : -1);
        add("borsa", dir, odd ? 1 : Math.abs(p7) >= 2 || Math.abs(p1) >= 1 ? 2 : 1,
          `${NAME[coin]}: büyük borsaların rezervi 7 günde %${sg(p7)} (${inv ? "" : sg(D7, 0) + " " + coin + ", ≈ "}${m ? usd(D7 * m) : ""}); 24 sa %${sg(p1, 2)}. En çok ${esc(top[0])} (${inv ? usd(top[1]) : sg(top[1], 0) + " " + coin}).`,
          odd ? "Bu kadar büyük bir haftalık değişim genelde veri sağlayıcısının borsaya yeni adres eklemesinden olur; gerçek akış saymıyorum, düşük güven." : inv ? (out ? "Borsalardan stabil çıkıyor: alım gücü azalıyor." : "Borsalara stabil giriyor: alım gücü birikiyor.") : (out ? "Borsadan çekilen coin genelde soğuk cüzdana gider: satış baskısı azalır (birikim)." : "Borsaya giren coin satılmaya hazır arz demek: kısa vadede baskı."), "borsa:" + coin + ":" + (out ? "o" : "i")); } } }
  /* 2) Coin Metrics borsa giriş/çıkışı (yalnızca BTC) */
  if (coin === "BTC" && gn?.cm?.rows?.length > 8) { const R = gn.cm.rows.slice(-7), ex = R.at(-1)[5]; let net = 0, odd = false;
    for (const r of R) { const d = r[3] - r[4]; net += d; if (Math.abs(d) > 0.02 * r[5]) odd = true; }
    if (Math.abs(net) > 3000) add("akis", odd ? 0 : net < 0 ? 1 : -1, odd ? 1 : 2, `Coin Metrics: son 7 günde borsalara net ${net < 0 ? "çıkış" : "giriş"} ${big(Math.abs(net))} BTC (≈ ${usd(net * (P?.p || R.at(-1)[1]))}); borsa bakiyesi ${big(ex)} BTC.`,
      (odd ? "Tek günlük çok büyük bir sıçrama var; veri sağlayıcısında adres etiketi değişmiş olabilir, düşük güvenle okuyorum. " : "") + (net < 0 ? "Net çıkış birikim işaretidir." : "Net giriş satış hazırlığı olabilir."), "cm:BTC:" + (net < 0 ? "o" : "i")); }
  /* 3) ağ etkinliği */
  const A = ch?.assets?.[coin];
  if (A) {
    if (A.exChg30 != null && Math.abs(A.exChg30) >= 3) add("borsa", A.exChg30 < 0 ? 1 : -1, 1, `${coin} borsalardaki arz 30 günde %${sg(A.exChg30)} (arzın %${num(A.exPct, 1)}'i borsada).`, A.exChg30 < 0 ? "Borsadaki arz eriyor: uzun vadeli tutma artıyor." : "Borsadaki arz artıyor: satış için hazır coin çoğalıyor.");
    if (A.adrActChg != null && Math.abs(A.adrActChg) >= 6) add("ag", A.adrActChg > 0 ? 1 : -1, 1, `${coin} aktif adresleri %${sg(A.adrActChg)} (işlem sayısı %${sg(A.txChg || 0)}).`, A.adrActChg > 0 ? "Ağ kullanımı artıyor; talep genelde fiyatı önceler." : "Ağ kullanımı azalıyor; ilgi soğuyor.");
    if (coin === "BTC" && A.hashChg != null && Math.abs(A.hashChg) >= 5) add("madenci", A.hashChg > 0 ? 1 : -1, 1, `Hash oranı %${sg(A.hashChg)}.`, A.hashChg > 0 ? "Madenciler fiyat düşükken bile kapasite ekliyor: ağa güven." : "Madenciler kapasite kapatıyor: kârlılık baskısı, madenci satışı riski.");
    if (coin === "ETH" && A.burned30 > 0) add("arz", 0, 1, `ETH son 30 günde ${big(A.burned30)} ETH yaktı; net enflasyon %${num(A.netInflation ?? A.inflation ?? 0, 2)}.`, "Yakım düşükse ETH arzı artıyor; ağ kullanımı ücretleri yükseltmedikçe arz baskısı sürer."); }
  /* 4) değerleme (BTC) */
  if (coin === "BTC" && oc?.last) { const L = oc.last, bg = gn?.bg?.last || {}, p = P?.p;
    if (L.mvrvz?.pct4y != null && (L.mvrvz.pct4y <= 0.15 || L.mvrvz.pct4y >= 0.85)) add("deger", L.mvrvz.pct4y <= 0.15 ? 1 : -1, 3, `MVRV-Z ${num(L.mvrvz.v, 2)}: son 4 yılın ${L.mvrvz.pct4y <= 0.15 ? "en düşük" : "en yüksek"} %${num((L.mvrvz.pct4y <= 0.15 ? L.mvrvz.pct4y : 1 - L.mvrvz.pct4y) * 100 || 1, 0)}'lik diliminde.`, L.mvrvz.pct4y <= 0.15 ? "Fiyat yatırımcıların ortalama maliyetinin altında: tarihte birikim bölgesi (dip zamanlaması değil)." : "Aşırı değerli bölge: tarihte döngü tepelerine yakın.", "mvrvz:" + (L.mvrvz.pct4y <= 0.15 ? "lo" : "hi"));
    if (L.sthSopr?.v && L.sthSopr.v < 0.97) add("deger", 1, 2, `Kısa vadeli yatırımcı SOPR ${num(L.sthSopr.v, 3)} (1'in altında).`, "Yeni alıcılar zararına satıyor: teslimiyet. Tarihte bu evreler yerel diplere yakın olur.", "sthsopr:lo");
    if (L.puell?.pct4y != null && L.puell.pct4y <= 0.15) add("madenci", 1, 1, `Puell çarpanı ${num(L.puell.v, 2)} (4 yılın en düşük diliminde).`, "Madenci geliri dipte: tarihte döngü dipleriyle çakışır.", "puell:lo");
    if (p && bg.sthRp?.v) { const d = (p / bg.sthRp.v - 1) * 100; if (Math.abs(d) >= 8) add("maliyet", d > 0 ? 1 : -1, 2, `Kısa vadeli yatırımcıların ortalama maliyeti ${usd(bg.sthRp.v)}; fiyat bunun %${sg(d, 0)} ${d > 0 ? "üstünde" : "altında"}.`, d < 0 ? "Son 155 günde alanların çoğu zararda; bu seviye yukarıda direnç, kırılırsa güçlü dönüş sinyali." : "Yeni alıcılar kârda; bu seviye destek.", "sthrp:" + (d > 0 ? "u" : "d")); }
    if (p && bg.lthRp?.v && p < bg.lthRp.v) add("maliyet", 1, 2, `Fiyat uzun vadeli yatırımcıların maliyetinin (${usd(bg.lthRp.v)}) altında.`, "Uzun vadeli tutanlar bile zararda: tarihte nadir ve derin dip bölgesi.", "lthrp:d"); }
  /* 5) Hyperliquid balinaları (en kârlı 60 tüccar) */
  if (wh?.agg) { const a = wh.agg.find(x => x.c === coin);
    if (a && a.L + a.S > 2e6) { const sh = a.L / (a.L + a.S) * 100; const old = (wh.hist || []).filter(h => h.t <= Date.now() / 1000 - 20 * 3600).at(-1)?.c?.[coin]; const sh0 = old ? old[0] / (old[0] + old[1]) * 100 : null;
      const mv = (wh.moves || []).filter(m => m.c === coin && Date.now() / 1000 - m.t < 12 * 3600); let nl = 0, ns = 0; for (const m of mv) { const sgn = /açtı|büyüttü/.test(m.k) ? 1 : -1; if (m.side === "long") nl += sgn * m.usd; else ns += sgn * m.usd; }
      add("balina", sh <= 30 ? -1 : sh >= 70 ? 1 : 0, sh <= 20 || sh >= 80 ? 2 : 1, `Hyperliquid'in en kârlı 60 tüccarı ${coin}'de %${num(sh, 0)} long / %${num(100 - sh, 0)} short (${usd(a.L)} / ${usd(a.S)}; ${a.nL} long, ${a.nS} short)${sh0 != null ? `; dün %${num(sh0, 0)} long` : ""}.${Math.abs(nl) + Math.abs(ns) > 1e6 ? " Son 12 sa: " + [Math.abs(nl) > 1e5 ? `long ${nl >= 0 ? "+" : "−"}${usd(nl)}` : "", Math.abs(ns) > 1e5 ? `short ${ns >= 0 ? "+" : "−"}${usd(ns)}` : ""].filter(Boolean).join(", ") + "." : ""}`,
        sh <= 30 ? "Kazanan tüccarlar ağırlıkla short: akıllı para düşüşe oynuyor (kalabalık short sıkışması riski de var)." : sh >= 70 ? "Kazanan tüccarlar ağırlıkla long: akıllı para yükselişe oynuyor." : "Akıllı para dengeli; net yön vermiyor.", "balina:" + coin + ":" + (sh <= 30 ? "s" : sh >= 70 ? "l" : "n")); } }
  /* 6) OKX taker ve kalabalık oranı */
  const ok = gn?.okx?.[coin];
  if (ok?.taker?.length >= 24) { let b = 0, s = 0; for (const r of ok.taker.slice(-24)) { b += r[1]; s += r[2]; } const r = b / (s || 1);
    if (r >= 1.08 || r <= 0.92) add("taker", r > 1 ? 1 : -1, 1, `OKX'te son 24 sa piyasa alıcıları / satıcıları ${num(r, 2)} (alış ${usd(b)}, satış ${usd(s)}).`, r > 1 ? "Agresif alıcılar baskın." : "Agresif satıcılar baskın.", "taker:" + coin + ":" + (r > 1 ? "b" : "s")); }
  if (ok?.ls?.length) { const v = ok.ls.at(-1)[1]; if (v >= 2.5 || v <= 0.8) add("kalabalik", v >= 2.5 ? -1 : 1, 1, `OKX'te hesapların long/short oranı ${num(v, 2)}.`, v >= 2.5 ? "Küçük yatırımcı kalabalığı long: tersine okumada dikkat (likidasyon avı riski)." : "Kalabalık short: short sıkışması ihtimali."); }
  /* 7) fonlama */
  if (P?.fund != null && coin !== "USD") { const y = P.fund * 24 * 365 * 100; if (Math.abs(y) >= 20) add("fonlama", y > 0 ? -1 : 1, 1, `${coin} fonlaması yıllık %${sg(y, 0)} (Hyperliquid).`, y > 0 ? "Long'lar pahalı ödüyor: kaldıraç long tarafında yığılmış." : "Short'lar ödüyor: kalabalık short, sıkışma riski."); }
  return { coin, p: P, S, at: Date.now() };
}
function score(S) { return S.reduce((a, x) => a + x.dir * x.w, 0); }
function verdict(sc) { return sc >= 4 ? ["🟢", "belirgin olumlu (birikim)"] : sc >= 2 ? ["🟢", "hafif olumlu"] : sc <= -4 ? ["🔴", "belirgin olumsuz (dağıtım)"] : sc <= -2 ? ["🔴", "hafif olumsuz"] : ["⚪", "karışık / dengeli"]; }
const ICON = { borsa: "🏦", akis: "🔁", ag: "🌐", madenci: "⛏️", arz: "🔥", deger: "📐", maliyet: "🧱", balina: "🐋", taker: "⚡", kalabalik: "👥", fonlama: "💸" };
function line(x) { return `<div style="margin:4px 0">${ICON[x.k] || "•"} ${x.dir > 0 ? "<b style=\"color:var(--up,#16a34a)\">▲</b>" : x.dir < 0 ? "<b style=\"color:var(--down,#dc2626)\">▼</b>" : "●"} ${x.t}<div class="sub">${esc(x.y)}</div></div>`; }
function cyraTake(R) { const sc = score(R.S), [ic, v] = verdict(sc), pos = R.S.filter(x => x.dir > 0).sort((a, b) => b.w - a.w), neg = R.S.filter(x => x.dir < 0).sort((a, b) => b.w - a.w);
  const fiyat = R.p?.p24 ? (R.p.p / R.p.p24 - 1) * 100 : null;
  let t = `${ic} <b>Cyra:</b> ${NAME[R.coin]} için zincir üstü tablo ${v} (puan ${sg(sc, 0)}). `;
  if (pos.length && neg.length) t += `Olumlu tarafta ${esc(pos[0].k === "deger" ? "değerleme" : pos[0].k === "borsa" ? "borsadan çıkış" : pos[0].k === "balina" ? "balinalar" : pos[0].k)}, olumsuz tarafta ${esc(neg[0].k === "balina" ? "akıllı paranın short'u" : neg[0].k === "maliyet" ? "maliyet direnci" : neg[0].k === "borsa" ? "borsaya giriş" : neg[0].k)} öne çıkıyor. `;
  if (fiyat != null && sc >= 2 && fiyat < 0) t += "Fiyat düşerken zincirde birikim var: ayrışma, ilginç bir işaret. ";
  if (fiyat != null && sc <= -2 && fiyat > 0) t += "Fiyat yükselirken zincir zayıf: yükselişe temkinli bakarım. ";
  return t + "Bu bir al/sat önerisi değil."; }
function vegaTake(R) { const b = R.S.find(x => x.k === "balina"), f = R.S.find(x => x.k === "borsa"); const bits = [];
  if (b) bits.push(b.dir < 0 ? "kazanan tüccarlar short'ta" : b.dir > 0 ? "kazanan tüccarlar long'da" : "balinalar dengede");
  if (f) bits.push(f.dir > 0 ? (R.coin === "USD" ? "borsalara stabil giriyor" : "borsalardan coin çıkıyor") : (R.coin === "USD" ? "borsalardan stabil çıkıyor" : "borsalara coin giriyor"));
  return bits.length ? `🦉 <b>Vega:</b> Hu-hu, ${bits.join(", ")}. Gözüm bu ikisinde; belirgin değişirse haber veririm.` : ""; }
async function analysis(coin) { const R = await signals(coin);
  if (!R.S.length) return `<b>🔗 ${NAME[coin]} · zincir üstü</b><div class="sub">Şu an eşiği geçen bir zincir üstü sinyal yok; veriler sakin.</div>`;
  const S = R.S.slice().sort((a, b) => b.w - a.w);
  return `<b>🔗 ${NAME[coin]} · zincir üstü analiz</b>${R.p?.p && coin !== "USD" ? ` <span class="sub">· ${num(R.p.p, R.p.p < 10 ? 3 : R.p.p < 1000 ? 2 : 0)} $${R.p.p24 ? ` · 24 sa %${sg((R.p.p / R.p.p24 - 1) * 100)}` : ""}</span>` : ""}
<div class="sub">Borsa rezervleri, borsa giriş/çıkışı, değerleme, ağ etkinliği, Hyperliquid'in en kârlı tüccarları ve taker akışı; veriler saatlik/günlük.</div>
${S.map(line).join("")}<div style="margin-top:6px">${cyraTake(R)}</div>${vegaTake(R) ? `<div style="margin-top:4px">${vegaTake(R)}</div>` : ""}
<div class="sub" style="margin-top:4px">${["BTC", "ETH", "SOL", "HYPE", "USD"].filter(c => c !== coin).map(c => K.act(NAME[c].split(" ")[0], "zincir:" + c)).join(" ")} ${K.act("Balinalar", "zincir:balina")} ${K.act("Genel özet", "zincir:genel")} ${K.act("Zincir üstü sekmesi", "cq:zincir üstü sekmesini aç")}</div>`; }
/* genel özet: her varlıktan en güçlü 2 sinyal + büyük balina hareketleri */
async function overview() { const L = await Promise.all(["BTC", "ETH", "SOL", "HYPE", "USD"].map(signals)); const wh = await file("deep_whales");
  const rows = L.map(R => { const sc = score(R.S), [ic, v] = verdict(sc); const top = R.S.slice().sort((a, b) => b.w - a.w).slice(0, 2);
    return `<div style="margin-top:6px"><b>${ic} ${NAME[R.coin]}</b> <span class="sub">· ${v} (${sg(sc, 0)})</span>${top.map(x => `<div class="sub">${ICON[x.k] || "•"} ${x.t}</div>`).join("") || `<div class="sub">sakin</div>`}</div>`; }).join("");
  const now = Date.now() / 1000, mv = (wh?.moves || []).filter(m => now - m.t < 6 * 3600 && m.usd >= 3e6).sort((a, b) => b.usd - a.usd).slice(0, 5);
  const tot = L.reduce((a, R) => a + (R.coin === "USD" ? 0 : score(R.S)), 0), [ic, v] = verdict(Math.round(tot / 2));
  return `<b>🔗 Zincir üstü · genel tablo</b><div class="sub">aixbt tarzı: veriden kısa sinyaller, saatlik/günlük güncellenir.</div>${rows}
${mv.length ? `<div style="margin-top:6px"><b>🐋 Son 6 saatin büyük balina hareketleri</b> <span class="sub">(Hyperliquid, en kârlı tüccarlar)</span>${mv.map(m => `<div class="sub">• ${esc(m.c)} ${m.side === "long" ? "LONG" : "SHORT"} ${esc(m.k)}: ${usd(m.usd)}${m.e ? ` · giriş ${num(m.e, m.e < 10 ? 3 : 0)}` : ""}</div>`).join("")}</div>` : ""}
<div style="margin-top:6px">${ic} <b>Cyra:</b> Zincirin genel havası ${v}. Ayrıntı için bir varlığa dokun.</div>
<div class="sub" style="margin-top:4px">${["BTC", "ETH", "SOL", "HYPE", "USD"].map(c => K.act(NAME[c].split(" ")[0], "zincir:" + c)).join(" ")} ${K.act("Balinalar", "zincir:balina")}</div>`; }
/* balinalar: en kârlı 60 tüccarın coin bazında long/short ve son hareketler */
async function whales() { const wh = await file("deep_whales"); if (!wh?.agg) return "Balina verisine şu an ulaşamadım.";
  const A = wh.agg.filter(a => a.L + a.S > 3e6).sort((a, b) => b.L + b.S - (a.L + a.S)).slice(0, 8), now = Date.now() / 1000;
  const old = (wh.hist || []).filter(h => h.t <= now - 20 * 3600).at(-1); const TL = wh.agg.reduce((a, x) => a + x.L, 0), TS = wh.agg.reduce((a, x) => a + x.S, 0);
  const mv = (wh.moves || []).filter(m => now - m.t < 12 * 3600 && m.usd >= 2e6).sort((a, b) => b.t - a.t).slice(0, 8);
  return `<b>🐋 Akıllı para · Hyperliquid'in en kârlı ${wh.n || 60} tüccarı</b><div class="sub">Toplam long ${usd(TL)} / short ${usd(TS)} → %${num(TL / (TL + TS) * 100, 0)} long${old ? ` (dün %${num(old.L / (old.L + old.S) * 100, 0)})` : ""} · güncelleme ${esc(window.trIso ? window.trIso(wh.updated).slice(11, 16) : "")} (UTC+3)</div>
${A.map(a => { const sh = a.L / (a.L + a.S) * 100, o = old?.c?.[a.c], sh0 = o ? o[0] / (o[0] + o[1]) * 100 : null; return `<div class="sub">• <b>${esc(a.c)}</b> %${num(sh, 0)} long (${usd(a.L)} / ${usd(a.S)})${sh0 != null && Math.abs(sh - sh0) >= 3 ? ` · dün %${num(sh0, 0)} ${sh > sh0 ? "▲" : "▼"}` : ""}</div>`; }).join("")}
${mv.length ? `<div style="margin-top:5px"><b>Son 12 saatin hareketleri</b>${mv.map(m => `<div class="sub">• ${esc(window.trIso ? window.trIso(new Date(m.t * 1000).toISOString()).slice(11, 16) : "")} ${esc(m.c)} ${m.side === "long" ? "LONG" : "SHORT"} ${esc(m.k)} ${usd(m.usd)}</div>`).join("")}</div>` : ""}
<div style="margin-top:5px"><b>Cyra:</b> ${TL / (TL + TS) < 0.3 ? "Kazanan tüccarlar net short; piyasaya temkinli bakıyorlar. Kalabalık short olduğunda ani sıkışmalar da olur, iki yönü de izliyorum." : TL / (TL + TS) > 0.7 ? "Kazanan tüccarlar net long; yükselişe oynuyorlar." : "Kazanan tüccarlar dengeli; net bir yön göstermiyorlar."}</div>
<div class="sub" style="margin-top:3px">Kişisel adres yazmıyorum; veriler herkese açık sıralamadan. ${K.act("Zincir üstü genel", "zincir:genel")}</div>`; }
K.ACTS.zincir = async v => { K.add("a", v === "genel" ? await overview() : v === "balina" ? await whales() : await analysis(v || "BTC")); };

/* ---- komutlar ---- */
const coinOf = n => /\b(eth|ethereum|iteryum)\b/.test(n) ? "ETH" : /\b(sol|solana)\b/.test(n) ? "SOL" : /\b(hype|hyperliquid)\b/.test(n) ? "HYPE" : /\b(btc|bitcoin|bitkoin)\b/.test(n) ? "BTC" : /\b(stabil|stablecoin|usdt|usdc)\b/.test(n) ? "USD" : null;
K.HOOKS.unshift(async (q, n) => {
  if (/zincir ?ustu (uyari|bildirim)\w* (kapat|durdur)/.test(n)) { Z.on = false; K.save(); K.add("a", "Tamam, zincir üstü uyarılarını kapattım; sen sorunca analiz yaparım."); return true; }
  if (/zincir ?ustu (uyari|bildirim)\w* (ac|baslat)/.test(n)) { Z.on = true; K.save(); K.add("a", "Açtım: güçlü yeni bir zincir üstü sinyal olursa Vega yazar (günde en çok 3, ses başlatmaz)."); return true; }
  if (/(balinalar|akilli para|smart money|kazanan tuccarlar|buyuk oyuncular) (ne yapiyor|nerede|ne durumda|long mu|short mu)|balina (analizi|hareketleri)/.test(n)) { K.add("a", await whales()); return true; }
  const oc = /(zincir ?ustu|on-?chain|onchain|aixbt)/.test(n) || /borsa (rezerv\w*|giris cikis\w*|akis\w*) (ne diyor|analiz\w*|nasil|yorumla)/.test(n) || /borsalara (giris|cikis|para giris)\w*/.test(n);
  if (!oc || /(sekme\w* (ac|git)|sekmesine)/.test(n)) return false;
  const c = coinOf(n); K.add("a", `<span class="sub">zincir üstü veriyi tarıyorum…</span>`);
  const h = c ? await analysis(c) : await overview(); K.popPh?.(); K.add("a", h); return true; });

/* ---- kendiliğinden: güçlü yeni sinyal → Vega yazar ---- */
async function watch() { if (!Z.on || (document.hidden && st.bg === false)) return; const today = new Date().toISOString().slice(0, 10); if ((Z.day[today] || 0) >= 3) return;
  for (const c of ["BTC", "ETH", "SOL", "HYPE", "USD"]) { let R; try { R = await signals(c); } catch { continue; }
    for (const x of R.S) { if (x.w < 2) continue; const key = x.key + ":" + today; if (Z.seen[x.key] && Date.now() - Z.seen[x.key] < 3 * 864e5) continue;
      if (!Z.init) { Z.seen[x.key] = Date.now(); continue; }   /* ilk turda mevcut durum "görüldü" */
      Z.seen[x.key] = Date.now(); Z.day[today] = (Z.day[today] || 0) + 1;
      const msg = `${ICON[x.k] || "🔗"} ${x.t}<div class="sub">${esc(x.y)}</div><div class="sub">${K.act("Analizin tamamı", "zincir:" + c)}</div>`;
      K.add("a", G?.VA ? G.VA(msg, "zincirde gördüm") : msg);
      try { PA.notify?.("cyra-zincir:" + x.key, "Vega · zincir üstü", `${NAME[c]}: yeni zincir üstü sinyal (${x.dir > 0 ? "olumlu" : x.dir < 0 ? "olumsuz" : "nötr"}). Ayrıntı uygulamada.`); } catch { }
      try { G?.memSave?.(`[zincir üstü ${today}] ${String(x.t).replace(/<[^>]+>/g, "")}`); } catch { }
      if ((Z.day[today] || 0) >= 3) break; } }
  Z.init = 1; for (const k of Object.keys(Z.day)) if (k < new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)) delete Z.day[k];
  for (const k of Object.keys(Z.seen)) if (Date.now() - Z.seen[k] > 14 * 864e5) delete Z.seen[k]; K.save(); }
setTimeout(() => { watch(); setInterval(watch, 30 * 6e4); }, 90e3);

/* ---- Claude ---- */
if (K.XT) { K.XT.tools.push({ name: "onchain_analysis", description: "aixbt tarzı zincir üstü analiz: borsa rezervleri ve giriş/çıkış, MVRV-Z/SOPR/Puell, kısa/uzun vadeli yatırımcı maliyeti, aktif adres, hash, Hyperliquid'in en kârlı tüccarlarının long/short ve son hareketleri, OKX taker akışı, fonlama. coin: BTC, ETH, SOL, HYPE ya da USD (stabil); boşsa genel tablo. whales=true akıllı para özeti.", input_schema: { type: "object", properties: { coin: { type: "string" }, whales: { type: "boolean" } } } });
  K.XT.run.onchain_analysis = async a => { if (a?.whales) return { metin: String(await whales()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 4000) };
    const cs = a?.coin ? [String(a.coin).toUpperCase()] : ["BTC", "ETH", "SOL", "HYPE", "USD"]; const out = {};
    for (const c of cs) { const R = await signals(c); out[c] = { puan: score(R.S), sinyaller: R.S.map(x => ({ tur: x.k, yon: x.dir, agirlik: x.w, veri: String(x.t).replace(/<[^>]+>/g, ""), anlam: x.y })) }; } return out; };
  K.XT.stat.onchain_analysis = "Zincir üstü veriyi tarıyorum"; }
K.SYS = K.SYS || []; K.SYS.push(() => "ZİNCİR ÜSTÜ: aixbt gibi zincir üstü sorularda (borsa rezervi, balinalar, akıllı para, MVRV, SOPR, maliyet tabanı, stabil akışı) onchain_analysis aracını kullan; sayıyı söyle, ne anlama geldiğini ve kendi yorumunu kısa ekle.");
PA.cyraOnchain = { signals, analysis, overview, whales, Z };
})();
