/* Quantico – ücretsiz yerel ajan
   Hiçbir API anahtarı ya da ücret gerektirmez; telefonda çalışır. Sorudaki varlığı ve konuyu tanır, uygulamanın kendi
   verilerinden (canlı fiyatlar, zincir üstü, opsiyon, airdrop, portföy, SPX/HYPE/VAR, BIST) hesaplanmış bir yanıt üretir.
   Serbest metin üretmez; sorunun kalıbına uyan veri özetini verir. */
"use strict";
(() => {
const { $, esc, M, S } = PA;
const n = (v, d = 2) => PA.num(v, d), b = v => PA.big(v), u = v => PA.usd(v), p = (v, d = 1) => v == null || isNaN(v) ? "—" : PA.pct(v, d);
const norm = s => String(s || "").toLocaleLowerCase("tr-TR").replace(/[ıİ]/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c");
const has = (q, ...w) => w.some(x => q.includes(x));
const CRYPTO = { btc: "BTC", bitcoin: "BTC", eth: "ETH", ethereum: "ETH", ether: "ETH", sol: "SOL", solana: "SOL", hype: "HYPE", hyperliquid: "HYPE", spx: "SPX", spx6900: "SPX",
  var: "VAR", variational: "VAR", omni: "VAR", lit: "LIT", lighter: "LIT", pump: "PUMP", risex: "RISEX", rise: "RISEX", metric: "METRIC" };
const spot = a => a === "SPX" ? (PA.spx?.px || M.spx?.market?.price) : a === "HYPE" ? (PA.hypeMkt?.price() || PA.live?.px?.HYPE?.p || M.hype?.price) : (PA.live?.px?.[a]?.p || PA.spotOf?.(a));
const nums = q => (q.match(/\d+(?:[.,]\d+)?\s*(?:k|bin|mn|milyon)?/g) || []).map(x => { const m = x.match(/[\d.,]+/)[0]; let v = PA.parseNum ? PA.parseNum(m) : parseFloat(m.replace(",", ".")); if (/k|bin/.test(x)) v *= 1e3; if (/mn|milyon/.test(x)) v *= 1e6; return v; }).filter(v => v > 0);
const touch = (S0, K, sig, T) => { const N = PA.normCdf, nu = -sig * sig / 2, bb = Math.log(K / S0), s = sig * Math.sqrt(T);
  return bb >= 0 ? N((-bb + nu * T) / s) + Math.exp(2 * nu * bb / (sig * sig)) * N((-bb - nu * T) / s) : N((bb - nu * T) / s) + Math.exp(2 * nu * bb / (sig * sig)) * N((bb + nu * T) / s); };
const horizon = q => { const m = q.match(/(\d+)\s*(gun|hafta|ay|yil)/); if (m) return +m[1] * ({ gun: 1, hafta: 7, ay: 30, yil: 365 })[m[2]];
  if (has(q, "mart 2027", "mart")) return Math.max(5, PA.daysTo("2027-03-26")); if (has(q, "yil sonu", "yilsonu")) return Math.max(5, PA.daysTo(new Date().getFullYear() + "-12-31")); return 90; };

/* ---------- yanıtlayıcılar ---------- */
function asset(a, q) {
  const px = spot(a); const C = M.chains?.assets?.[a]; const out = [];
  if (px) out.push(`<b>${a}</b> şu an <b>${u(px)}</b>${PA.live?.px?.[a]?.c24 != null ? ` (24s ${p(PA.live.px[a].c24)})` : ""}.`);
  if (C) {
    out.push(`Mayer çarpanı ${n(C.mayer)} (geçmişin %${n(C.mayerPct, 0)}'inden yüksek), 200 haftalık ortalamanın ${n(C.to200w)} katı, zirveden ${p(C.dd, 0)}, RSI ${n(C.rsi14, 0)}.`);
    if (C.mvrv) out.push(`MVRV ${n(C.mvrv)} (ortalama maliyet ${u(C.realized)}).`);
    if (a === "SOL") out.push(`Arzın %${n(C.stakePct, 0)}'i stake'te, TVL 30 günde ${p(C.tvlChg30)}.`);
  }
  if (a === "BTC" && M.pro?.btc) { const P = M.pro.btc; out.push(`Cowen tarzı risk ${n(P.cowen.risk)} (0 düşük – 1 yüksek), fiyat logaritmik adil değerin ${p(P.cowen.fromFair, 0)} uzağında, boğa destek bandının ${P.cowen.aboveBmsb ? "üstünde" : "altında"}. NUPL ${n(P.glassnode.nupl)}.`); }
  if (a === "HYPE" && M.hype) { const H = M.hype; out.push(`Destek Fonu yıllık ${b(H.buyback.ann)} geri alım yapıyor (getiri %${n(H.buyback.ann / (px * H.supply.circ) * 100, 1)}), fon maliyeti ${u(H.af.avgPx)}. 30 günde ${n(H.unlock.em30 / 1e6, 1)} Mn HYPE kilit açıldı, geri alınan ≈ ${n(H.buyback.d30 / px / 1e6, 1)} Mn. Kazanan balinalar: ${H.whales?.long} long / ${H.whales?.short} short.`); }
  if (a === "SPX" && M.spx) { const D = M.spx, O = D.onchain || {}; out.push(`Gökkuşağı z-skoru ${O.rainbow ? n((Math.log10(px) - (O.rainbow.a + O.rainbow.b * Math.log10((Date.now() - Date.parse(O.rainbow.d0)) / 864e5))) / O.rainbow.sd) : "—"}, ortalama maliyet ${u(O.vwapAll)} (MVRV ≈ ${n(px / O.vwapAll)}), en büyük 40 cüzdanın ${D.diamond?.noSell180}'i 180 gündür satmadı, Murad ${n((D.murad?.total || 0) / 1e6, 1)} Mn SPX tutuyor.`); }
  if (a === "VAR") return variational();
  const iv = PA.ivForDate?.(a, new Date(Date.now() + horizon(q) * 864e5).toISOString().slice(0, 10));
  if (iv && px) out.push(`Opsiyon piyasasına göre ${Math.round(horizon(q))} günde yükselme olasılığı %${n(PA.probAbove(iv.F, iv.iv, iv.T, px) * 100, 0)}; %80 aralık ${u(PA.lnQuantile(iv.F, iv.iv, iv.T, PA.Z[10]))} – ${u(PA.lnQuantile(iv.F, iv.iv, iv.T, PA.Z[90]))}.`);
  const f = (M.intel?.forecasts || []).filter(x => x.asset === a).slice(0, 2);
  if (f.length) out.push(`Claude öngörüsü: ${f.map(x => `${PA.fmtDate(x.date)} baz ${u(x.base)} (ayı ${u(x.bear)}, boğa ${u(x.bull)})`).join("; ")}.`);
  return out.join(" ") || `${a} için veri bulunamadı.`;
}
function prob(a, q) {
  const px = spot(a); const ks = nums(q).filter(v => v > px * 0.2 && v < px * 20); if (!px || !ks.length) return null;
  const d = horizon(q); const date = new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
  let iv = PA.ivForDate?.(a, date); let sig = iv ? iv.iv / 100 : (a === "SPX" ? (M.spx?.vol?.d90 || 110) / 100 : null);
  if (!sig) return `${a} için oynaklık verisi yok.`;
  return ks.map(K => `<b>${a} ${u(K)}</b> (${p((K / px - 1) * 100, 0)}): ${d} gün içinde dokunma olasılığı <b>%${n(touch(px, K, sig, d / 365) * 100, 0)}</b>, vade sonunda ${K > px ? "üstünde" : "altında"} olma %${n((K > px ? PA.probAbove(iv?.F || px, sig * 100, d / 365, K) : 1 - PA.probAbove(iv?.F || px, sig * 100, d / 365, K)) * 100, 0)}.`).join("<br>")
    + `<div class="sub">Yıllık oynaklık %${n(sig * 100, 0)} (${iv ? "opsiyon piyasası" : "gerçekleşen"}). Risk-nötr hesap; yön tahmini değildir.</div>`;
}
function variational() {
  const a = S.airdrops.find(x => x.id === "variational") || {}; const T = M.var?.token || {}; const I = M.intel?.variational; const tot = PA.totPts(a) || 0; const sh = tot ? (+a.points || 0) / tot : 0;
  const lt = T.lighter; const out = [];
  out.push(T.listed ? `VAR işlemde: ${u(T.price)}, FDV ${b(T.fdv)}.` : `TGE bekleniyor (tahmini ${PA.fmtDate(a.tgeDate)}, ${PA.daysTo(a.tgeDate)} gün).`);
  if (lt) out.push(`Lighter ön piyasası ${u(lt.price)} → 1 milyar arzla FDV ≈ ${b(lt.fdv1b)}; bu fiyattan ${n(+a.points || 0, 0)} puanın ≈ <b>${u(lt.fdv1b * 0.32 * sh)}</b>.`);
  const v = PA.impliedFdv?.("Variational", true); if (v) out.push(`Emsal değerleme FDV ${b(v.mid)} (${b(v.lo)}–${b(v.hi)}).`);
  if (I) out.push(`Hazineye yıllık ≈ ${b(I.treasuryIn * 365 / I.periodDays)} gidiyor; politika: hazine gelirinin %100'ü ile geri alım-yakım (TGE sonrası).`);
  return out.join(" ");
}
function portfolio() {
  const H = PA.holdings?.(); if (!H?.rows?.length) return "Portföyünde kayıtlı varlık yok. Portföy sekmesinden işlem ya da cüzdan ekleyebilirsin.";
  const top = H.rows.slice().sort((x, y) => (y.value || 0) - (x.value || 0)).slice(0, 6);
  const r = PA.recommend?.();
  return `Toplam değer <b>${u(H.total)}</b>, gerçekleşmemiş K/Z ${u(H.unreal)}. En büyük pozisyonlar: ${top.map(x => `${esc(x.sym)} ${b(x.value)} (%${n(x.value / H.total * 100, 0)})`).join(", ")}.`
    + (r?.t ? `<br>Öneri motorunun hedef dağılımı: ${Object.entries(r.t).filter(([, v]) => v > 0.5).map(([k, v]) => `${PA.CATS[k] || k} %${n(v, 0)}`).join(", ")}.` : "");
}
function airdrops() {
  return (S.airdrops || []).map(a => { const tot = PA.totPts(a) || 0; const sh = tot ? (+a.points || 0) / tot : 0; const mid = (a.fdvs || [])[Math.floor((a.fdvs || []).length / 2)] * 1e6;
    return `<b>${esc(a.name)}</b>: ${n(+a.points || 0, 0)} puan, pay %${n(sh * 100, 4)}${mid ? `, ${b(mid)} FDV'de ≈ ${u(mid * a.allocPct / 100 * sh)}` : ""}${a.tgeDate ? `, TGE ${PA.fmtDate(a.tgeDate)}` : ""}.`; }).join("<br>");
}
function cycle() {
  const P = M.pro?.btc; const cq = M.pro?.cq; if (!P) return "Döngü metrikleri henüz yüklenmedi.";
  return `BTC risk metriği ${n(P.cowen.risk)}, NUPL ${n(P.glassnode.nupl)} (${P.glassnode.nupl < 0 ? "teslimiyet" : P.glassnode.nupl < 0.25 ? "umut/korku" : "iyimserlik"}), MVRV Z ${n(P.glassnode.mvrvZ)}, gerçekleşmiş fiyat ${u(P.glassnode.realizedPrice)}. Logaritmik regresyon dip bandı ${u(P.cowen.lower)}, adil değer ${u(P.cowen.fair)}. Boğa destek bandı ${u(Math.max(P.cowen.bmsbSma20, P.cowen.bmsbEma21))} (${P.cowen.aboveBmsb ? "üstünde" : "altında"}).`
    + (cq ? ` SSR ${n(cq.ssr)} (geçmişin %${n(cq.ssrPct, 0)}'i), Coinbase primi ${p(cq.coinbasePremium, 2)}, fonlama %${n(cq.fundingOkx, 1)}.` : "")
    + `<br>Okuma: değerleme göstergeleri ${P.cowen.risk < 0.3 && P.glassnode.nupl < 0.25 ? "dip bölgesine yakın" : "nötr ya da ısınmış"}; momentum ${P.cowen.aboveBmsb ? "olumlu" : "henüz dönmedi"}.`;
}
function sentiment() { const f = M.fng?.[0]; const I = M.intel?.sentiment || {};
  return `Korku & Açgözlülük: <b>${f?.value ?? "—"}</b> (${esc(f?.value_classification || "")}). ` + Object.entries(I).map(([k, v]) => `${k}: ${esc(v.label)} (${v.score})`).join(" · "); }
function scan(raw) {
  const q = norm(raw); const stop = ["haber", "haberler", "haberleri", "tara", "ara", "son", "bul", "hakkinda", "ile", "ilgili", "neler", "ne", "var", "goster", "anlik", "paylasim", "paylasimlar"];
  const stem = w => w.replace(/['’].*$/, "").replace(/(lerini|larını|larini|lerin|ların|larin|leri|ları|lari|nin|nın|nun|nün|ini|ını|unu|ünü|si|sı|in|ın|de|da|te|ta)$/i, "");
  const kw = raw.split(/\s+/).filter(w => !stop.includes(norm(w).replace(/[^a-z0-9]/g, "")) && !/^(haber|tara)/i.test(norm(w)) && w.length > 1).map(stem).filter(w => w.length > 1).join(" ").trim();
  const items = PA.newsSearch ? PA.newsSearch(kw) : []; const D = M.xfeed?.news;
  if (!D) return "Haber akışı henüz oluşmadı; GitHub'daki bildirim iş akışı çalıştığında dolar.";
  if (!items.length) return `"${esc(kw)}" için son 72 saatte haber yok. ${(D.items || []).length} haber tarandı.`;
  return `<b>${kw ? `"${esc(kw)}" için ` : ""}${items.length} haber</b> (son güncelleme ${PA.ago(D.updated)}):<br>` + items.slice(0, 8).map(i => `• <a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a> <span class="sub">${esc(i.src)}${i.tone ? (i.tone > 0 ? " · olumlu" : " · olumsuz") : ""}</span>`).join("<br>")
    + (items.length ? `<div class="sub">Ton dengesi: ${items.slice(0, 20).reduce((t, i) => t + (i.tone || 0), 0) >= 0 ? "olumlu/karışık" : "olumsuz"}. "takip et ${esc(kw || "kelime")}" yazarsan yeni haberde bildirim gönderirim.</div>` : "");
}
function report() { const d = (M.xfeed?.news?.digests || [])[0]; if (!d) return "Henüz 2 saatlik rapor yok; rapor GitHub iş akışı her 2 saatte bir çalıştığında oluşur.";
  return `<b>2 saatlik haber raporu</b> (${PA.ago(new Date(d.t * 1000).toISOString())}): ${d.n} haber, ton ${esc(d.label)}.<br>Konular: ${(d.topics || []).map(([k, v]) => `${esc(k)} ${v}`).join(", ")}<br>` + (d.top || []).map(x => `• <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a> <span class="sub">${esc(x.src)}</span>`).join("<br>"); }
function watchCmd(raw, add) { const k = raw.replace(/takip(i)?\s*(et|bırak|birak|kaldır|kaldir)/i, "").trim(); if (!k) return "Hangi kelimeyi? Örn: takip et Hyperliquid";
  if (add) { PA.newsWatch?.add(k); if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); return `"${esc(k)}" takip ediliyor. Uygulama açıkken eşleşen yeni haber gelince bildirim gönderirim; telefona kapalıyken bildirim için önemli haberler ntfy ile zaten geliyor. Takip listesi: ${esc((PA.newsWatch?.get() || []).join(", "))}.`; }
  PA.newsWatch?.remove(k); return `"${esc(k)}" takipten çıkarıldı.`; }
function news() { const N = (M.intel?.news || []).slice(0, 6); return N.length ? N.map(x => `• <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a> <span class="sub">${PA.fmtDate(x.date)}</span>`).join("<br>") : "Haber yok."; }
function optflow() { const g = PA.optLive?.agg || {}; const ks = Object.keys(g); if (!ks.length) return "Opsiyon akışında henüz işlem yok; Opsiyon sekmesini aç.";
  return ks.map(a => { const x = g[a]; const bias = (x.callBuy + x.putSell) - (x.putBuy + x.callSell); return `${a}: ${x.n} işlem, ${bias >= 0 ? "yükseliş" : "düşüş"} yönlü, call alışı ${b(x.callBuy)}, put alışı ${b(x.putBuy)}`; }).join("<br>"); }
function efe() { const E = M.efe_wallet; if (!E) return "Efe Bulduk cüzdan verisi yok.";
  return `Efe Bulduk cüzdanı ${u(E.totalEq)} (başlangıç ${u(E.startingEq)}, ${p(E.changePct)}). Açık pozisyonlar: ${(E.positions || []).map(x => `${x.instId.split("-")[0]} ${x.side} ${x.lever}x (${b(x.notionalUsd)})`).join(", ") || "yok"}.`; }
function bist(code) { const c = M.bist?.companies?.[code]; if (!c) return null;
  return `<b>${code}</b> ${esc(c.name)} (${esc(c.sector)}): ₺${n(c.close, 2)}, piyasa değeri ${b(c.mcapUsd)}. F/K ${n(c.pe, 1)}, PD/DD ${n(c.pb, 2)}${c.evEbitda ? `, FD/FAVÖK ${n(c.evEbitda, 1)}` : ""}, ROE %${n(c.roe, 1)}, son çeyrek net kâr yıllık ${p(c.netYoy, 0)}, halka açıklık %${n(c.float, 0)}.`; }

function answer(raw) {
  const q = norm(raw); const words = q.split(/[^a-z0-9.]+/).filter(Boolean);
  const a = words.map(w => CRYPTO[w]).find(Boolean); const code = raw.toUpperCase().match(/\b[A-Z]{4,6}\b/g)?.find(c => M.bist?.companies?.[c]);
  try {
    if (has(q, "yardim", "ne sorabilirim", "neler yapabilirsin")) return null;
    if (has(q, "portfoy", "portföy", "varliklarim", "elimdeki")) return portfolio();
    if (has(q, "efe")) return efe();
    if (has(q, "airdrop", "puan") && !a) return airdrops();
    if (has(q, "dongu", "dip", "tepe", "nupl", "mvrv", "risk metri", "cowen", "glassnode", "cryptoquant") && (!a || a === "BTC")) return cycle();
    if (has(q, "korku", "duygu", "sentiment", "hava")) return sentiment();
    if (/takip(i)?\s*(birak|kaldir)/.test(q)) return watchCmd(raw, false);
    if (has(q, "takip et")) return watchCmd(raw, true);
    if (has(q, "rapor")) return report();
    if (has(q, "haber", "tara", "paylasim", "gelisme", "jeopolitik", "makro haber", "analist video")) return scan(raw);
    if (has(q, "opsiyon akis", "opsiyon yon", "call", "put")) return optflow();
    if (code) return bist(code);
    if (a && (has(q, "olasilik", "ihtimal", "gelir mi", "ulasir", "dokun", "gorur mu", "cikar mi", "duser mi", "kac") || nums(q).length)) { const r = prob(a, q); if (r) return r; }
    if (a) return asset(a, q);
  } catch (e) { return "Bu soruyu yanıtlarken veri eksik çıktı: " + esc(e.message); }
  return null;
}
const HELP = `Ücretsiz yerel ajan uygulamanın kendi verisiyle yanıt verir. Örnekler:
<ul><li>"BTC ne durumda?" · "HYPE geri alım" · "SPX destek" · "SOL stake"</li><li>"BTC 3 ayda 80000 görür mü?" · "HYPE 100 olasılık 6 ay" · "ETH mart 2027 2500"</li>
<li>"Döngü nerede, dip mi?" · "Korku endeksi" · "Opsiyon akışı"</li><li>"Hyperliquid haberlerini tara" · "Jeopolitik haberler" · "Makro haberler" · "Analist paylaşımları" · "Son rapor" · "Takip et Variational"</li><li>"Portföyüm" · "Airdroplarım" · "Variational kaç eder?" · "Efe pozisyonları" · "THYAO"</li></ul>`;

function render() {
  const box = $("#laThread"); if (!box) return;
  const T = PA.laThread = PA.laThread || [{ r: "a", h: HELP }];
  box.innerHTML = T.map(m => `<div class="msg ${m.r === "u" ? "u" : "a"}" style="margin:6px 0;${m.r === "u" ? "text-align:right" : ""}"><div class="${m.r === "u" ? "pill" : "note"}" style="display:inline-block;max-width:100%;text-align:left">${m.h}</div></div>`).join("");
  box.scrollTop = box.scrollHeight;
}
async function send() {
  const i = $("#laInput"); const q = i.value.trim(); if (!q) return; i.value = "";
  PA.laThread = PA.laThread || [];
  PA.laThread.push({ r: "u", h: esc(q) });
  if (/\b[A-ZÇĞİÖŞÜ]{4,6}\b/.test(q.toLocaleUpperCase("tr-TR")) && !M.bist) await PA.loadBist?.();
  PA.laThread.push({ r: "a", h: answer(q) || `Bunu anlayamadım. ${HELP}` });
  if (PA.laThread.length > 40) PA.laThread.splice(1, PA.laThread.length - 40);
  render();
}
document.addEventListener("click", e => { if (e.target.closest("#laSend")) send(); const ex = e.target.closest("[data-laq]"); if (ex) { $("#laInput").value = ex.dataset.laq; send(); } });
document.addEventListener("keydown", e => { if (e.target.id === "laInput" && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
PA.localAgent = { answer, render };
const base = PA.views.ajan;
PA.views.ajan = () => { base?.(); render(); };
})();
