/* Cyra · coin raporu (v375, yalnızca sahibin cihazında). "hype hakkında her şey", "lit tokenomics", "ena raporu", "zec incele", "sui nedir"…
   Tek yanıtta: fiyat ve piyasa (Hyperliquid canlı + CoinGecko), tokenomics (dolaşım/toplam/maks arz, dolaşım oranı, FDV/PD, kilitli değer,
   son ~40 gündeki arz artışı → yıllık enflasyon), gelir ve geri alım (DefiLlama: ücret, gelir, token sahibine giden, F/K, geri alım getirisi,
   net arz baskısı), türev (fonlama, açık pozisyon), kategori/açıklama/bağlantılar, Cyra'nın artı/eksi değerlendirmesi.
   Veri: data/sectors.json (sunucu, ~590 coin) + CoinGecko /coins/{id} (tarayıcı, 30 dk önbellek) + Hyperliquid. Kilit açılım takvimi
   ücretsiz kaynakta yok → "✦ Claude ile derin rapor" (web araması). Yatırım tavsiyesi değildir. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const esc = PA.esc, st = K.st;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : "";
const D = { s: null, at: 0, cg: {} };
async function sec() { if (D.s && Date.now() - D.at < 30 * 6e4) return D.s;
  try { const r = await fetch("data/sectors.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-cache" }); if (r.ok) { D.s = await r.json(); D.at = Date.now(); } } catch { } return D.s; }
/* sembol/ad dizini (aynı sembolde en büyük piyasa değeri) */
let IX = null;
async function index() { const s = await sec(); if (!s?.coins) return null; if (IX && IX.src === s) return IX;
  const sym = {}, name = {}; for (const c of Object.values(s.coins)) { const k = String(c.sym || "").toUpperCase(); if (k && (!sym[k] || (c.mcap || 0) > (sym[k].mcap || 0))) sym[k] = c;
    const n = K.norm(c.name || "").replace(/\s+/g, " ").trim(); if (n.length >= 4 && (!name[n] || (c.mcap || 0) > (name[n].mcap || 0))) name[n] = c; }
  IX = { src: s, sym, name }; return IX; }
/* belirsiz kısa kelimeler (Türkçe sözcüklerle çakışır) yalnızca BÜYÜK harfle ya da "coin/token" ile */
const AMB = new Set(["ADA", "OP", "VAR", "NEAR", "TON", "ONE", "SAND", "GAS", "CAKE", "MASK", "BAT", "GALA", "BAND", "RAY", "KAS", "IO", "IN", "AT", "ON", "BE", "SO", "AN", "AI", "ME", "MY", "OK", "GO", "UP", "DO", "SUN", "SAFE", "ROSE", "ICE", "BIO", "JOE", "FUN", "HIGH", "WIN", "HOT", "KEY", "LINK", "PEOPLE", "MAGIC", "BLUR", "MOVE", "PUMP", "ALT", "GAME", "TRUMP", "HOME", "CAT", "DOG", "MAN", "SIGN", "LAYER", "HYPER", "SOLO", "PORTAL", "CHEX", "BANK", "BEAM", "DATA", "OM", "HOOK", "ID", "MEME", "AIR", "ZK", "ART"]);
async function findCoin(q) { const X = await index(); if (!X) return null; const raw = String(q || "");
  const words = raw.split(/[^A-Za-z0-9ÇĞİÖŞÜçğıöşü]+/).filter(Boolean), nq = K.norm(raw);
  /* tam ad (çok kelimeli de) */
  let best = null; for (const [n, c] of Object.entries(X.name)) if ((" " + nq + " ").includes(" " + n + " ") && (!best || n.length > best[0].length)) best = [n, c]; if (best) return best[1];
  for (let i = 0; i < words.length; i++) { const w = words[i], up = w.toLocaleUpperCase("en"), c = X.sym[up]; if (!c) continue; const nx = K.norm(words[i + 1] || "");
    const explicit = /^(coin|coini|coinin|token|tokeni|tokenin|kripto)/.test(nx);
    if (AMB.has(up) && !(w === up && w.length >= 2) && !explicit) continue;
    if (!AMB.has(up) && w.length >= 2) return c; if (explicit || (w === up && w.length >= 2)) return c; }
  return null; }
async function cg(id) { const c = D.cg[id]; if (c && Date.now() - c.at < 30 * 6e4) return c.d;
  try { const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 7000);
    const r = await fetch(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`, { signal: ctl.signal }); clearTimeout(tm);
    if (!r.ok) return null; const d = await r.json(); D.cg[id] = { at: Date.now(), d }; return d; } catch { return null; } }
async function hlInfo(sym) { try { const [meta, ctxs] = (await PA.hlCtx("", 30e3)) || []; const u = meta?.universe || []; let i = u.findIndex(x => x.name === sym); if (i < 0) i = u.findIndex(x => x.name === "k" + sym); if (i < 0) return null;
    const c = ctxs[i], k = u[i].name.startsWith("k") ? 1000 : 1, px = +(c.midPx || c.markPx) / k; return { px, ch: +c.prevDayPx ? ((+(c.midPx || c.markPx)) / +c.prevDayPx - 1) * 100 : null, fund: +c.funding, oi: +c.openInterest * px * k, vol: +c.dayNtlVlm, lev: u[i].maxLeverage }; } catch { return null; } }
const usd = v => { if (v == null || !isFinite(v)) return "—"; const a = Math.abs(v); return (v < 0 ? "−" : "") + (a >= 1e9 ? PA.num(a / 1e9, 2) + " Mr $" : a >= 1e6 ? PA.num(a / 1e6, a >= 1e8 ? 0 : 1) + " Mn $" : a >= 1e3 ? PA.num(a / 1e3, 0) + " Bin $" : PA.num(a, 2) + " $"); };
const px$ = v => v == null || !isFinite(v) ? "—" : "$" + (v >= 1000 ? PA.num(v, 0) : v >= 1 ? PA.num(v, v >= 100 ? 1 : 3) : PA.num(v, 6));
const pct = (v, d = 1) => v == null || !isFinite(v) ? "—" : (v >= 0 ? "+" : "−") + "%" + PA.num(Math.abs(v), d);
const qty = v => v == null || !isFinite(v) || !v ? "—" : v >= 1e9 ? PA.num(v / 1e9, 2) + " Mr" : v >= 1e6 ? PA.num(v / 1e6, 1) + " Mn" : PA.num(v, 0);
const row = (a, b, sub) => `<div class="flex" style="padding:2px 0;border-bottom:1px dashed var(--line);gap:8px"><span>${a}</span><b class="mono" style="font-weight:600;text-align:right">${b}${sub ? ` <span class="sub">${sub}</span>` : ""}</b></div>`;
async function report(c, q) { const [s, g, h] = await Promise.all([sec(), cg(c.id), hlInfo(String(c.sym || "").toUpperCase())]);
  const md = g?.market_data || {}, rev = s?.rev?.[c.id] || null, sup = s?.sup?.[c.id] || null;
  const px = h?.px || md.current_price?.usd || c.price, mc = md.market_cap?.usd || c.mcap, fdv = md.fully_diluted_valuation?.usd || c.fdv;
  const circ = md.circulating_supply || c.circ, tot = md.total_supply || c.tot, mx = md.max_supply || c.max, base = mx || tot;
  const float = circ && base ? circ / base * 100 : null, fm = mc && fdv ? fdv / mc : null, locked = fdv && mc ? fdv - mc : null;
  let infl = null, infD = 0; if (Array.isArray(sup) && sup.length >= 2) { const a = sup[0], b = sup[sup.length - 1]; infD = (Date.parse(b[0]) - Date.parse(a[0])) / 864e5; if (infD >= 7 && a[1] > 0 && b[1] > 0) infl = ((b[1] / a[1]) - 1) * 365 / infD * 100; }
  const holdY = rev ? (rev.hy1 || (rev.hd30 ? rev.hd30 * 12 : 0)) : 0, revY = rev ? (rev.ry1 || (rev.rd30 ? rev.rd30 * 12 : 0)) : 0, feeY = rev ? (rev.fy1 || (rev.fd30 ? rev.fd30 * 12 : 0)) : 0;
  const pe = holdY > 0 && mc ? mc / holdY : null, ps = revY > 0 && mc ? mc / revY : null, byY = holdY && mc ? holdY / mc * 100 : null;
  const newSupY = infl != null && mc ? Math.max(0, infl) / 100 * mc : null, netP = newSupY != null ? (holdY || 0) - newSupY : null;
  const ch7 = md.price_change_percentage_7d ?? c.c7d, ch30 = md.price_change_percentage_30d ?? c.c30d, ch1y = md.price_change_percentage_1y, ath = md.ath?.usd, athC = md.ath_change_percentage?.usd ?? c.athChg;
  const cats = (g?.categories || []).filter(Boolean).slice(0, 6), home = (g?.links?.homepage || []).find(u => /^https?:\/\//.test(u || "")), tw = g?.links?.twitter_screen_name, gh = (g?.links?.repos_url?.github || [])[0];
  /* Cyra'nın değerlendirmesi */
  const plus = [], minus = [];
  if (float != null) (float < 30 ? minus.push(`Arzın yalnızca %${PA.num(float, 0)} kadarı dolaşımda: ileride çok token piyasaya girecek, kilit açılımları fiyata baskı yapabilir.`) : float > 85 ? plus.push(`Arzın %${PA.num(float, 0)} kadarı dolaşımda: kilit açılım baskısı az.`) : null);
  if (fm != null && fm > 3) minus.push(`FDV piyasa değerinin ${PA.num(fm, 1)} katı: tam seyreltilmiş değerleme yüksek.`);
  if (infl != null) (infl > 15 ? minus.push(`Arz hızlı artıyor (yıllık ~%${PA.num(infl, 0)}, son ${Math.round(infD)} günden).`) : infl < -0.5 ? plus.push(`Dolaşımdaki arz azalıyor (yıllık ~${pct(infl)}): yakım/geri alım etkisi.`) : null);
  if (byY != null) (byY >= 5 ? plus.push(`Güçlü geri alım/token sahibi geliri: yılda piyasa değerinin ~%${PA.num(byY, 1)} kadarı.`) : byY >= 1 ? plus.push(`Token sahiplerine gelir akıyor (yılda piyasa değerinin ~%${PA.num(byY, 1)} kadarı).`) : null);
  else if (!rev) minus.push("Ölçülebilir protokol geliri/geri alımı yok (ya da DefiLlama'da eşleşmiyor).");
  if (pe != null) (pe < 15 ? plus.push(`F/K ~${PA.num(pe, 0)}: gelire göre ucuz sayılır.`) : pe > 100 ? minus.push(`F/K ~${PA.num(pe, 0)}: gelire göre pahalı.`) : null);
  if (netP != null && newSupY > 0) (netP >= 0 ? plus.push(`Geri alım yeni arzı karşılıyor (net yıllık +${usd(netP)}).`) : minus.push(`Yeni arz geri alımdan fazla (net yıllık ${usd(netP)} satış baskısı).`));
  if (athC != null && athC < -80) minus.push(`Zirvesinden %${PA.num(-athC, 0)} aşağıda: güven kaybı ya da derin dip.`);
  if (h?.fund != null) { const a = h.fund * 24 * 365 * 100; if (Math.abs(a) > 30) (a > 0 ? minus.push(`Fonlama yüksek pozitif (yıllık ~%${PA.num(a, 0)}): long kalabalık.`) : plus.push(`Fonlama negatif (yıllık ~%${PA.num(a, 0)}): short kalabalık, sıkışma olabilir.`)); }
  const vm = c.vol && mc ? c.vol / mc * 100 : null; if (vm != null && vm < 1) minus.push("İşlem hacmi piyasa değerine göre düşük (likidite zayıf).");
  const desc = String(g?.description?.en || "").replace(/<[^>]+>/g, "").split(/(?<=\.)\s/).slice(0, 2).join(" ").slice(0, 380);
  const sym = String(c.sym || "").toUpperCase();
  return `<b>📑 ${esc(c.name)} (${esc(sym)}) raporu</b>${c.rank ? ` <span class="sub">· #${c.rank}</span>` : ""}${nm() ? `<span class="sub"> · hazırladım${nm()}</span>` : ""}
    ${desc ? `<div class="sub" style="margin:4px 0">${esc(PA.trT ? PA.trT(desc, 400) : desc)}</div>` : ""}
    ${cats.length ? `<div class="sub">Kategori: ${cats.map(esc).join(", ")}</div>` : ""}
    <div style="margin-top:6px"><b>💵 Fiyat ve piyasa</b>${row("Fiyat", px$(px), h ? "Hyperliquid canlı" : "")}${row("24 sa / 7 g / 30 g", `${pct(h?.ch ?? c.c24)} · ${pct(ch7)} · ${pct(ch30)}`)}${ch1y != null ? row("1 yıl", pct(ch1y, 0)) : ""}
      ${row("Piyasa değeri", usd(mc))}${row("FDV (tam seyreltilmiş)", usd(fdv), fm ? `${PA.num(fm, 2)}× PD` : "")}${row("24 sa hacim", usd(c.vol || md.total_volume?.usd), vm != null ? `PD'ye oran %${PA.num(vm, 1)}` : "")}${row("Zirveden uzaklık", pct(athC, 0), ath ? "zirve " + px$(ath) : "")}</div>
    <div style="margin-top:6px"><b>🪙 Tokenomics</b>${row("Dolaşımdaki arz", qty(circ))}${row("Toplam arz", qty(tot))}${row("Maksimum arz", mx ? qty(mx) : "sınırsız / belirtilmemiş")}
      ${row("Dolaşım oranı", float != null ? "%" + PA.num(float, 1) : "—")}${row("Kilitli / dolaşım dışı değer", usd(locked), locked && mc ? (locked >= mc ? `PD'nin ${PA.num(locked / mc, 1)} katı` : `PD'ye oran %${PA.num(locked / mc * 100, 0)}`) : "")}
      ${row("Arz değişimi (yıllık)", infl != null ? pct(infl) : "—", infl != null ? `son ${Math.round(infD)} gün ölçümü` : "ölçüm yok")}${newSupY ? row("Yıllık yeni arz değeri", usd(newSupY)) : ""}</div>
    ${rev ? `<div style="margin-top:6px"><b>🏦 Gelir ve geri alım</b> <span class="sub">(DefiLlama: ${esc((rev.src || []).slice(0, 3).join(", "))})</span>
      ${row("Ücret 30 g / yıllık", `${usd(rev.fd30)} · ${usd(feeY)}`, rev.fp30 ? "önceki 30 g " + pct((rev.fd30 / rev.fp30 - 1) * 100, 0) : "")}${row("Protokol geliri 30 g / yıllık", `${usd(rev.rd30)} · ${usd(revY)}`)}
      ${row("Token sahibine giden 30 g / yıllık", `${usd(rev.hd30)} · ${usd(holdY)}`)}${row("F/K (PD ÷ token sahibi geliri)", pe ? PA.num(pe, 1) + "×" : "—")}${row("Fiyat / gelir", ps ? PA.num(ps, 1) + "×" : "—")}
      ${row("Geri alım / sahip getirisi", byY != null ? "%" + PA.num(byY, 2) + " / yıl" : "—")}${netP != null && newSupY ? row("Net arz baskısı", (netP >= 0 ? "+" : "") + usd(netP), netP >= 0 ? "geri alım > yeni arz" : "yeni arz > geri alım") : ""}
      ${rev.mech ? `<div class="sub">Mekanizma: ${esc(rev.mech)}</div>` : ""}</div>` : ""}
    ${h ? `<div style="margin-top:6px"><b>📊 Türev (Hyperliquid)</b>${row("Fonlama", `%${PA.num(h.fund * 100, 4)}/sa`, `yıllık ${pct(h.fund * 24 * 365 * 100, 0)}`)}${row("Açık pozisyon", usd(h.oi))}${row("24 sa perp hacmi", usd(h.vol))}${row("En yüksek kaldıraç", h.lev + "x")}</div>` : ""}
    <div style="margin-top:6px"><b>🧠 Değerlendirmem</b>${plus.length ? `<div>${plus.map(x => "✅ " + esc(x)).join("<br>")}</div>` : ""}${minus.length ? `<div>${minus.map(x => "⚠️ " + esc(x)).join("<br>")}</div>` : ""}${!plus.length && !minus.length ? `<div class="sub">Belirgin bir artı/eksi sinyali yok.</div>` : ""}</div>
    <div class="sub" style="margin-top:4px">${home ? `<a href="${esc(home)}" target="_blank" rel="noopener">site</a> · ` : ""}${tw ? `<a href="https://x.com/${esc(String(tw).replace(/[^A-Za-z0-9_]/g, ""))}" target="_blank" rel="noopener">X</a> · ` : ""}${gh && /^https:\/\/github\.com\//.test(gh) ? `<a href="${esc(gh)}" target="_blank" rel="noopener">GitHub</a> · ` : ""}<a href="https://www.coingecko.com/en/coins/${esc(encodeURIComponent(c.id))}" target="_blank" rel="noopener">CoinGecko</a>
      · kaynak: ${g ? "CoinGecko canlı" : "sunucu verisi (CoinGecko'ya şu an ulaşılamadı)"}${rev ? ", DefiLlama" : ""}${h ? ", Hyperliquid" : ""}. Kilit açılım takvimi ve yatırımcı payları ücretsiz kaynakta yok: derin raporda web'den bakarım. Yatırım tavsiyesi değildir.</div>
    <div style="margin-top:6px">${K.act("🧭 Strateji (kısa/orta/uzun)", "cstrat:" + sym)} ${K.act("📈 Teknik analiz", "cq:" + sym.toLowerCase() + " 4 saatlik analiz")} ${K.act("📰 Haberleri", "cq:" + sym.toLowerCase() + " haberlerini oku")} ${K.act("Grafik", "asset:" + sym)} ${K.act("✦ Claude ile derin rapor (web)", "cdeep:" + c.id + "|" + sym + "|" + c.name)}</div>`; }
K.ACTS.cq = v => { K.add("u", v); Promise.resolve(K.answer(v)); };
K.ACTS.cstrat = v => { try { localStorage.setItem("pa-cyt-s", v); localStorage.setItem("pa-cyt-v", "strateji"); } catch { } K.goTab("cyra"); setTimeout(() => PA.views.cyra?.(), 200); };
K.ACTS.cdeep = v => { const [id, sym, name] = v.split("|"); const q = `${name} (${sym}) için derin araştırma yap (web'de ara): 1) token dağılımı (ekip, yatırımcılar, topluluk, hazine yüzdeleri) ve vesting, 2) önümüzdeki 6 ayın kilit açılım takvimi (tarih, miktar, dolaşımın %'si), 3) yatırımcılar ve son fonlama turları, 4) gelir modeli ve token değer birikimi (geri alım, yakım, stake), 5) yakın katalizörler (lansman, listeleme, ortaklık, düzenleme), 6) riskler, 7) kısa ve uzun vade için sonuç ve 0-10 puan.`; K.add("u", q); Promise.resolve(K.answer(q)); };
const KW = /(hakkinda|her ?sey|rapor|tokenomi|tokenomik|arz yapisi|arzi|incele|detay|bilgi ver|nedir|ne is yapar|anlat|degerleme|fundamental|temel analiz|kilit acilim|unlock|nasil bir (coin|proje|token)|mantikli mi|alinir mi)/;
const NOT = /(portfoy|pozisyon|alarm|plan|strateji|grafik|teknik analiz|haber|fiyati?$|sekme|ayar|hikaye|radyo|sarki|muzik|hava)/;
async function hook(q, n) { if (!KW.test(n) || NOT.test(n)) return false; const c = await findCoin(q); if (!c) return false;
  K.add("a", `<span class="sub">${esc(c.name)} raporunu hazırlıyorum…</span>`); const h = await report(c, q);
  const L = st.msgs; if (L.length && /raporunu hazırlıyorum…/.test(L[L.length - 1].h || "")) L.pop(); K.add("a", h); return true; }
K.HOOKS.unshift(async (q, n) => { try { return await hook(q, n); } catch (e) { return false; } });
/* Claude aracı */
if (K.XT) { K.XT.tools.push({ name: "coin_report", description: "Bir kripto paranın tam raporu: fiyat, piyasa değeri, FDV, tokenomics (dolaşım/toplam/maks arz, dolaşım oranı, arz enflasyonu, kilitli değer), DefiLlama gelir/geri alım/F-K, Hyperliquid fonlama ve açık pozisyon, artı/eksi değerlendirme.", input_schema: { type: "object", properties: { coin: { type: "string", description: "sembol ya da ad, ör. HYPE, ethena" } }, required: ["coin"] } });
  K.XT.run.coin_report = async a => { const c = await findCoin(String(a.coin || "").toUpperCase()) || await findCoin(String(a.coin || "")); if (!c) return { hata: "coin bulunamadı" };
    return { rapor: (await report(c, a.coin)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 6000) }; };
  K.XT.stat.coin_report = "coin raporunu hazırlıyorum"; }
PA.cyraCoin = { findCoin, report };
})();
