/* Cyra · algı ve hesap katmanı (Claude gerekmez; yalnızca sahibin cihazında; PA.cyraSense):
   1) Sekme okuma: "metric sekmesini oku / özetle", "bu sekmede ne var", "ekranı oku" → sekmeyi açar, kart kart başlık + önemli sayılar.
   2) Uygulama verisinde arama: "mvrv kaç", "hyperliquid hazinesi ne kadar", "korku endeksi" → tüm açılmış sekmelerin metninde (gerekirse ilgili sekmeyi açıp) arar.
   3) Portföy soruları: "btc'm ne kadar", "portföyümde eth var mı", "en büyük varlığım", "zarardaki varlıklarım", "stabil param".
   4) Ne olurdu: "btc 100 bin olursa portföyüm ne olur", "piyasa %20 düşerse" (varlıklar + açık pozisyonlar + likidasyon).
   5) Geçmiş hesap: "ayda 100 dolar btc alsaydım" (düzenli alım), "1 yıl önce 1000 dolar hype alsaydım".
   6) İlişki: "hype ile btc korelasyonu" (90 gün, beta).  7) Piyasa taraması: yükselen/düşen, uç fonlama, en hacimli.
   8) Pozisyon büyüklüğü: "hesap 1000 risk %1 stop %3".  9) "beni şaşırt".
   Hesaplar cihazda; yalnızca herkese açık piyasa verisi (Hyperliquid) istenir. Emir vermez. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { esc, S } = PA, st = K.st, norm = K.norm, M = PA.M;
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const withT = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), sleep(ms).then(() => null)]);
const D1 = 864e5;
const usd = x => x == null || !isFinite(x) ? "—" : (x < 0 ? "−" : "") + PA.num(Math.abs(x), Math.abs(x) >= 100 ? 0 : 2) + " $";
const sg = x => x == null || !isFinite(x) ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + usd(Math.abs(x));
const pc = (v, d = 1) => v == null || !isFinite(v) ? "—" : (v >= 0 ? "+" : "−") + "%" + PA.num(Math.abs(v), d);
const cl = v => v == null ? "" : v >= 0 ? "up" : "dn";
const fP = x => x == null || !isFinite(x) ? "—" : x >= 1000 ? PA.num(x, 0) : x >= 1 ? PA.num(x, 2) : PA.num(x, 5);
const chip = (l, q) => `<button type="button" class="btn sm cyact" data-cyq="${esc(q)}">${esc(l)}</button>`;
const act = (l, v) => `<button type="button" class="btn sm cyact" data-cya="${esc(v)}">${esc(l)}</button>`;
const HOLD = () => { try { const h = PA.recommend?.()?.h; if (h?.rows) return h; } catch { } return null; };
const symOf = r => String(r.sym || "").toUpperCase().replace(/\.IS$/, "");
const POS = () => { try { return PA.hlAcct?.livePositions?.() || []; } catch { return []; } };
const baseOf = c => String(c || "").split(":").pop().replace(/^k(?=[A-Z])/, "").toUpperCase();
const say = (t, priv) => { try { if (st.voice !== "kapali" && !document.hidden) PA.cyraSay?.([{ t, p: !!priv }]); } catch { } };
const plain = h => String(h || "").replace(/<button[\s\S]*?<\/button>/g, "").replace(/<br\s*\/?>/g, ". ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ").replace(/\s+/g, " ").trim();

/* ---------- sayı ayrıştırma ---------- */
const numIn = s => { const m = String(s).match(/(\d+(?:[.,]\d+)*)\s*(bin|k\b|milyon|mn\b|m\b)?/i); if (!m) return null; let t = m[1];
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ""); else t = t.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".");
  let v = parseFloat(t); const u = (m[2] || "").toLowerCase(); if (u === "bin" || u === "k") v *= 1e3; else if (u) v *= 1e6; return isFinite(v) ? v : null; };
const pctIn = s => { const m = String(s).match(/(?:%|yuzde\s*)(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*%/); return m ? parseFloat((m[1] || m[2]).replace(",", ".")) : null; };

/* ---------- coin çözme ---------- */
const NAMES = { bitcoin: "BTC", btc: "BTC", ethereum: "ETH", eth: "ETH", ether: "ETH", solana: "SOL", sol: "SOL", hyperliquid: "HYPE", hype: "HYPE", xrp: "XRP", ripple: "XRP", doge: "DOGE", dogecoin: "DOGE", bnb: "BNB", sui: "SUI", avax: "AVAX", link: "LINK", ada: "ADA", ton: "TON", pepe: "PEPE", lit: "LIT", lighter: "LIT", altin: "xyz:GOLD", gold: "xyz:GOLD", gumus: "xyz:SILVER", spx: "SPX", ena: "ENA", aave: "AAVE", trx: "TRX", ltc: "LTC", near: "NEAR", apt: "APT", arb: "ARB", op: "OP", tia: "TIA", wif: "WIF", bonk: "BONK", fartcoin: "FARTCOIN", pump: "PUMP", var: "para:VAR" };
const AMB = new Set(["var", "sol", "ada", "ton", "op", "link", "near", "lit", "pump", "spx", "altin", "gold"].filter(w => !/^(altin|gold)$/.test(w)));
async function coinsOf(q, n) { const out = [];
  for (const w of n.split(/[\s,.'’?!]+/)) { if (AMB.has(w) && !new RegExp("\\b" + w.toUpperCase() + "\\b").test(q) && !/(coin|token)/.test(n)) continue; const c = NAMES[w] || NAMES[w.replace(/(nin|nın|in|ın|un|ün|yi|yı|i|ı|e|a|ye|ya|de|da|den|dan|le|la|ile|m|im|ım)$/, "")]; if (c && !out.includes(c)) out.push(c); }
  for (const u of String(q).match(/\b[A-Z][A-Z0-9]{1,9}\b/g) || []) { if (/^(USD|UTC|ABD|TL|BIST|TGE|DCA|ETF)$/.test(u)) continue; if (!out.some(c => baseOf(c) === u)) out.push(u); }
  return out; }
async function hlName(c) { if (c.includes(":")) return c; try { const r = await PA.cyraFind?.find?.(c, { cg: false }); if (r?.kind === "hl") return r.e.name; } catch { } return c; }
const CC = new Map();
async function candles(coin, iv, start) { const k = coin + "|" + iv + "|" + Math.floor(start / 6e5); const c = CC.get(k); if (c && Date.now() - c.at < 10 * 6e4) return c.p;
  const p = (async () => { try { const r = await PA.hlx.info({ type: "candleSnapshot", req: { coin, interval: iv, startTime: Math.floor(start), endTime: Date.now() } }); return Array.isArray(r) && r.length > 1 ? r.map(x => [+x.t, +x.c]) : null; } catch { return null; } })();
  CC.set(k, { at: Date.now(), p }); p.then(v => { if (!v) CC.delete(k); }); return p; }
const mult = c => /^k[A-Z]/.test(c) ? 1 / 1000 : 1;

/* ================= 1–2) sekme metni ================= */
const BLOCK = "tr,li,p,h1,h2,h3,h4,dt,dd,summary,label,button,div";
function linesOf(root) {
  const out = []; let lastEl = null, buf = [];
  const flush = () => { const t = buf.join(" ").replace(/\s+/g, " ").trim(); if (t) out.push(t); buf = []; };
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: x => { const p = x.parentElement; if (!p || /^(SCRIPT|STYLE|SVG|TEXT|BUTTON|OPTION|SELECT|TEXTAREA)$/i.test(p.tagName) || p.closest("button,select,svg,.cyact,[hidden]")) return NodeFilter.FILTER_REJECT; return x.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; } });
  for (let x; (x = w.nextNode());) { const b = x.parentElement.closest(BLOCK); if (b !== lastEl) { flush(); lastEl = b; } buf.push(x.nodeValue.trim()); }
  flush();
  /* kısa sayı satırına bir önceki etiketi ekle ("TOTAL" + "$1,73 T" → "TOTAL: $1,73 T") */
  const res = []; for (let i = 0; i < out.length; i++) { const l = out[i]; if (/\d/.test(l) && l.split(" ").length <= 3 && i > 0 && !/\d/.test(out[i - 1]) && out[i - 1].length < 40) res.push(out[i - 1] + ": " + l); else res.push(l); }
  return res.filter(l => l.length < 400); }
function cardsOf(tab) { const sec = document.getElementById("t-" + tab); if (!sec) return [];
  return [...sec.querySelectorAll(".card")].filter(c => !c.closest("[hidden]") && !c.parentElement?.closest(".card")).map(c => { const h = c.querySelector("h2,h3,summary"); const title = (h?.textContent || "").replace(/\s+/g, " ").trim().slice(0, 48);
    return { el: c, title, lines: linesOf(c).filter(l => l !== title) }; }).filter(c => c.title || c.lines.length); }
const secLen = tab => (document.getElementById("t-" + tab)?.textContent || "").replace(/\s+/g, " ").length;
async function ensure(tab) { try { if (K.cur() !== tab) PA.go(tab); } catch { } for (let i = 0; i < 18; i++) { await sleep(350); if (i > 3 && secLen(tab) > 500) break; } await sleep(500); }
async function summarize(tab) {
  if (PA.tabHidden?.(tab) && !PA.isOwner?.()) return null;
  await ensure(tab); const C = cardsOf(tab).slice(0, 14); if (!C.length) return `“${esc(K.tabName(tab))}” sekmesinde okunacak bir şey bulamadım (veri henüz yükleniyor olabilir).`;
  const rows = C.map(c => { const nums = c.lines.filter(l => /\d/.test(l) && l.length <= 140).slice(0, 3); const first = nums.length ? nums : c.lines.slice(0, 1).map(l => l.slice(0, 140));
    return `• <b>${esc(c.title || "Kart")}</b>${first.length ? ": " + first.map(esc).join(" · ") : ""}`; });
  return `📖 <b>${esc(K.tabName(tab))}</b> sekmesini okudum${nm()} (${C.length} kart):<br>${rows.join("<br>")}`; }

/* uygulama verisinde arama */
const STOP = new Set("saat nasil nasilsin liste listem listemi goster benim senin ne kac kaca nedir neydi su an simdi bu su o ve ile icin mi mu ki da de bana soyle soyler misin goster ne kadar durum durumu degeri degerleri bugun guncel son hangi var mi nasil acaba lutfen cyra hey peki oldu olmus".split(" "));
const toks = n => n.split(/[^a-z0-9%]+/).filter(w => w && w.length >= 2 && !STOP.has(w));
const stem = w => w.length > 5 ? w.slice(0, 5) : w;
let CORP = null, CORPAT = 0;
function corpus() { if (CORP && Date.now() - CORPAT < 20e3) return CORP; const out = [];
  for (const sec of document.querySelectorAll('section[id^="t-"]')) { const tab = sec.id.slice(2); if (!K.TABS[tab] || (PA.tabHidden?.(tab) && !PA.isOwner?.())) continue; if ((sec.textContent || "").length < 200) continue;
    for (const c of cardsOf(tab)) for (const l of c.lines) out.push({ tab, title: c.title, l, n: norm(l), tn: norm(c.title) }); }
  CORP = out; CORPAT = Date.now(); return out; }
function searchLines(n, onlyTab) { const Q = toks(n).map(stem); if (!Q.length) return [];
  const wantNum = /(kac|ne kadar|degeri|orani|seviye|yuzde|fiyat|toplam|miktar)/.test(n);
  const res = []; for (const x of corpus()) { if (onlyTab && x.tab !== onlyTab) continue; const words = x.n.split(/[^a-z0-9%]+/), tw = x.tn.split(/[^a-z0-9%]+/); let sc = 0;
    for (const q of Q) { if (words.some(w => w.startsWith(q) || (w.length >= 4 && q.startsWith(w)))) sc += 1; else if (tw.some(w => w.startsWith(q))) sc += 0.6; }
    if (!sc) continue; if (/\d/.test(x.l)) sc += 0.3; else if (wantNum) sc -= 0.5; if (x.tab === K.cur()) sc += 0.2; sc -= Math.max(0, x.l.length - 120) / 400;
    res.push({ ...x, sc }); }
  res.sort((a, b) => b.sc - a.sc); const need = Math.max(1, Q.length * 0.6); const seen = new Set();
  return res.filter(r => r.sc >= need && !seen.has(r.l) && seen.add(r.l)).slice(0, 4); }
async function ask(q, n) {
  let r = searchLines(n); let tab = null;
  if (!r.length) { tab = K.findTab(n); if (tab && !(PA.tabHidden?.(tab) && !PA.isOwner?.())) { await ensure(tab); CORP = null; r = searchLines(n, tab); } }
  if (!r.length) return null;
  const tabs = [...new Set(r.map(x => x.tab))];
  return `🔎 Uygulamada bulduklarım${nm()}:<br>${r.map(x => `• <b>${esc(K.tabName(x.tab))}</b>${x.title ? " · " + esc(x.title) : ""}: ${esc(x.l.slice(0, 220))}`).join("<br>")}<br>${tabs.slice(0, 2).map(t => act(K.tabName(t), "go:" + t)).join(" ")}`; }

/* ================= 3) portföy soruları ================= */
function pfAnswer(q, n) { const h = HOLD(); if (!h?.rows?.length) return `Portföyünde kayıtlı varlık görmüyorum${nm()}. ${act("Portföy", "go:portfoy")}`;
  const rows = h.rows.filter(r => r.value > 0).sort((a, b) => b.value - a.value), tot = h.total || rows.reduce((s, r) => s + r.value, 0);
  const line = r => `<b>${esc(symOf(r))}</b> ${PA.num(r.amt, r.amt >= 100 ? 0 : 4)} adet · ${usd(r.value)} (pay %${PA.num(r.value / tot * 100, 1)})${r.pnl != null ? ` · maliyete göre <span class="${cl(r.pnl)}">${pc(r.pnl)}</span>` : ""}${r.chg != null ? ` · bugün <span class="${cl(r.chg)}">${pc(r.chg)}</span>` : ""}`;
  if (/(stabil|nakit|dolar(im)? ne kadar|usdt|usdc)/.test(n)) { const s = rows.filter(r => r.cat === "stable"), v = s.reduce((a, r) => a + r.value, 0); return `Stabil paran <b>${usd(v)}</b> (portföyün %${PA.num(v / tot * 100, 1)})${s.length ? ": " + s.map(r => `${esc(symOf(r))} ${usd(r.value)}`).join(", ") : ""}.`; }
  if (/(zarar(da|daki|da olan)|eksi(de)?|kaybettiren)/.test(n)) { const z = rows.filter(r => r.pnl != null && r.pnl < 0).sort((a, b) => a.pnl - b.pnl); return z.length ? `Maliyetine göre zararda olanlar:<br>${z.slice(0, 8).map(r => "• " + line(r)).join("<br>")}` : "Maliyetini girdiğin varlıkların hiçbiri zararda değil (maliyet girilmemiş varlıklar hesaba katılamaz)."; }
  if (/(kar(da|daki)|artida|kazandiran|en cok kazan)/.test(n)) { const z = rows.filter(r => r.pnl != null && r.pnl > 0).sort((a, b) => b.pnl - a.pnl); return z.length ? `Maliyetine göre kârda olanlar:<br>${z.slice(0, 8).map(r => "• " + line(r)).join("<br>")}` : "Maliyetine göre kârda olan varlık görmüyorum (maliyet girilmemiş olabilir)."; }
  if (/(en buyuk|en cok hangi|en fazla hangi|agirlik)/.test(n)) return `En büyük varlıkların:<br>${rows.slice(0, 5).map((r, i) => `${i + 1}. ${line(r)}`).join("<br>")}`;
  if (/(en kucuk|en az)/.test(n)) return `En küçük varlıkların:<br>${rows.slice(-5).reverse().map(r => "• " + line(r)).join("<br>")}`;
  const want = new Set(Object.entries(NAMES).filter(([w]) => n.split(/[\s,.'’?!]+/).some(x => x === w || x.startsWith(w) && x.length - w.length <= 3)).map(([, c]) => baseOf(c)));
  for (const u of String(q).match(/\b[A-Z][A-Z0-9]{1,9}\b/g) || []) want.add(u);
  for (const m of String(q).matchAll(/\b([A-Za-zÇĞİÖŞÜçğıöşü0-9]{2,10})['’](?:m|ım|im|um|üm)\b/g)) want.add(m[1].toUpperCase().replace("İ", "I"));
  if (want.size) { const hit = rows.filter(r => want.has(symOf(r))), pos = POS().filter(p => want.has(baseOf(p.coin)));
    if (!hit.length && !pos.length) return `Portföyünde ${[...want].map(esc).join(", ")} görmüyorum${nm()}.`;
    return [...hit.map(r => "• " + line(r)), ...pos.map(p => `• Açık pozisyon: <b>${esc(baseOf(p.coin))}</b> ${p.szi > 0 ? "long" : "short"} ${usd(Math.abs(p.szi * p.mark))}, açık K/Z <span class="${cl(p.upnl)}">${sg(p.upnl)}</span>${p.toLiq != null ? `, likidasyona %${PA.num(p.toLiq, 1)}` : ""}`)].join("<br>"); }
  return null; }

/* ================= 4) ne olurdu ================= */
async function whatIf(q, n) {
  const h = HOLD(), P = POS(); if (!h?.rows?.length && !P.length) return `Hesaplamak için portföyünde varlık ya da açık pozisyon olmalı${nm()}.`;
  const down = /(dus|coker|cokus|azal|kayb|eksi|geri gel|geriler|inerse|iner)/.test(n), all = /(piyasa|her ?sey|kripto|tum (coin|varlik)|butun|altcoin)/.test(n);
  const pct0 = pctIn(q) ?? (all && !/\d{4,}/.test(n) ? numIn(n) : null); const cs = await coinsOf(q, n); const coin = cs[0] && baseOf(cs[0]);
  let price = null; if (coin && !pct0) { const v = numIn(String(q).replace(/%\s*\d+([.,]\d+)?|\d+([.,]\d+)?\s*%/g, "").toLowerCase()); if (v) price = v; }
  if (!coin && !all) return `Hangi coin için hesaplayayım? Örnek: “btc 100 bin olursa portföyüm ne olur” ya da “piyasa %20 düşerse ne olur”.`;
  if (!price && pct0 == null) return `Fiyat ya da yüzde söyler misin? Örnek: “${coin || "btc"} 100 bin olursa”, “${coin || "piyasa"} %20 düşerse”.`;
  const rows = (h?.rows || []).filter(r => r.value > 0); let cur = null;
  if (coin) { const r = rows.find(x => symOf(x) === coin); cur = r?.price || null; if (!cur) { try { cur = (await K.price(coin))?.px; } catch { } } if (!cur) { const p = P.find(x => baseOf(x.coin) === coin); cur = p?.mark ? p.mark * mult(p.coin) : null; } }
  const f = coin && price && cur ? price / cur : 1 + (down ? -1 : 1) * (pct0 || 0) / 100;
  if (!(f > 0)) return "Bu senaryoyu hesaplayamadım.";
  const hit = r => r.cat !== "stable" && (coin && !all ? symOf(r) === coin : (r.kind === "crypto" || !r.kind) && !(/altcoin/.test(n) && symOf(r) === "BTC"));
  let dv = 0; const aff = []; for (const r of rows) if (hit(r)) { const d = r.value * (f - 1); dv += d; aff.push([symOf(r), d]); }
  const tot = rows.reduce((s, r) => s + r.value, 0);
  const pl = []; let dp = 0; for (const p of P) { const b = baseOf(p.coin); if (coin && !all ? b !== coin : /:/.test(p.coin)) continue; const np = coin && !all && price ? price / mult(p.coin) : p.mark * f, d = p.szi * (np - p.mark); dp += d;
    const liq = p.liq && (p.szi > 0 ? np <= p.liq : np >= p.liq); pl.push(`• ${esc(b)} ${p.szi > 0 ? "long" : "short"}: <span class="${cl(d)}">${sg(d)}</span>${liq ? ` <b class="dn">⚠ bu fiyatta likidasyon olur (likidasyon ${fP(p.liq)})</b>` : p.liq ? ` · likidasyon ${fP(p.liq)}` : ""}`); }
  const lbl = coin && !all ? `${coin} ${price ? fP(price) + " $" : pc((f - 1) * 100, 0)}${cur ? ` (şu an ${fP(cur)} $, ${pc((f - 1) * 100)})` : ""}` : `${/altcoin/.test(n) ? "Altcoinler" : "Kripto piyasası"} ${pc((f - 1) * 100, 0)}`;
  const L = [`🧮 <b>Senaryo: ${esc(lbl)}</b>${nm()}`];
  if (rows.length) L.push(`Portföyün <b>${usd(tot)}</b> → <b>${usd(tot + dv)}</b> (<span class="${cl(dv)}">${sg(dv)}</span>, ${pc(tot ? dv / tot * 100 : 0)}).${aff.length > 1 ? " En çok etkilenen: " + aff.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4).map(([s, d]) => `${esc(s)} ${sg(d)}`).join(", ") + "." : ""}`);
  if (pl.length) L.push(`Açık pozisyonların (toplam <span class="${cl(dp)}">${sg(dp)}</span>):<br>${pl.join("<br>")}`);
  if (!aff.length && !pl.length) L.push(`Portföyünde ve pozisyonlarında ${esc(coin || "bu varlık")} yok; bu senaryo seni doğrudan etkilemiyor.`);
  L.push('<span class="sub">Yalnızca söylenen varlık değişir varsayımı; diğer coinler genelde aynı yöne gider. Yatırım tavsiyesi değildir.</span>');
  return L.join("<br>"); }

/* ================= 5) geçmiş hesap (düzenli alım / tek seferlik) ================= */
async function dca(q, n) {
  const cs = await coinsOf(q, n); const coin0 = cs[0] || "BTC"; const name = await hlName(coin0); const base = baseOf(coin0);
  const ql = String(q).toLocaleLowerCase("tr"), dm = ql.match(/(\d+(?:[.,]\d+)*\s*(?:bin|k\b)?)\s*(?:dolar|\$|usd)|\$\s*(\d+(?:[.,]\d+)*)/);
  const amt = (dm ? numIn(dm[1] || dm[2]) : numIn(ql.replace(/(\d+)\s*(yıl|yil|ay|hafta|gün|gun)\S*/g, ""))) || 100;
  const yr = n.match(/(\d+)\s*yil/), mo = n.match(/(\d+)\s*ay\b(?! once)/), per = /(haftada|haftalik|her hafta)/.test(n) ? "w" : /(gunde|gunluk|her gun)/.test(n) ? "d" : "m";
  const lump = !/(ayda|aylik|her ay|haftada|haftalik|her hafta|gunde|gunluk|her gun|duzenli)/.test(n);
  const back = n.match(/(\d+)\s*(yil|ay|hafta|gun) once/); let span = 365 * D1;
  if (back) span = +back[1] * ({ yil: 365, ay: 30.4, hafta: 7, gun: 1 }[back[2]]) * D1; else if (yr) span = +yr[1] * 365 * D1; else if (mo) span = +mo[1] * 30.4 * D1;
  span = Math.min(span, 6 * 365 * D1);
  const c = await withT(candles(name, "1d", Date.now() - span), 12000); if (!c || c.length < 5) return `${esc(base)} için Hyperliquid'den fiyat geçmişi alamadım.`;
  const m = mult(name), px = c.map(([t, v]) => [t, v * m]), last = px[px.length - 1][1], first = px[0];
  const note = first[0] > Date.now() - span + 5 * D1 ? `<br><span class="sub">Hyperliquid verisi ${new Date(first[0]).toISOString().slice(0, 10)} tarihinden başlıyor; hesap oradan.</span>` : "";
  if (lump) { const coins = amt / first[1], v = coins * last; let pk = 0, dd = 0; for (const [, p] of px) { const val = coins * p; pk = Math.max(pk, val); dd = Math.min(dd, val / pk - 1); }
    return `⏳ <b>${new Date(first[0]).toISOString().slice(0, 10)}</b> tarihinde <b>${usd(amt)}</b> ${esc(base)} alsaydın (${fP(first[1])} $'dan): bugün <b>${usd(v)}</b> olurdu, <span class="${cl(v - amt)}"><b>${sg(v - amt)}</b> (${pc((v / amt - 1) * 100)})</span>. Yolda en derin düşüş %${PA.num(Math.abs(dd * 100), 1)}.${note}`; }
  let coins = 0, inv = 0, buys = 0, lastKey = null, pk = 0, dd = 0;
  for (const [t, p] of px) { const d = new Date(t); const key = per === "m" ? d.getUTCFullYear() + "-" + d.getUTCMonth() : per === "w" ? Math.floor(t / (7 * D1)) : t; if (key !== lastKey) { lastKey = key; coins += amt / p; inv += amt; buys++; }
    const val = coins * p; pk = Math.max(pk, val - inv); }
  const v = coins * last, avg = inv / coins, lumpV = inv / first[1] * last;
  return `📅 Son ${PA.num(span / (365 * D1), span >= 365 * D1 ? 0 : 1)} yılda ${per === "m" ? "her ay" : per === "w" ? "her hafta" : "her gün"} <b>${usd(amt)}</b> ${esc(base)} alsaydın${nm()}:<br>• ${buys} alım, toplam yatırılan <b>${usd(inv)}</b>, ortalama maliyet ${fP(avg)} $ (şu an ${fP(last)} $)<br>• Bugünkü değer <b>${usd(v)}</b>: <span class="${cl(v - inv)}"><b>${sg(v - inv)}</b> (${pc((v / inv - 1) * 100)})</span><br>• Aynı parayı en başta tek seferde yatırsaydın: ${usd(lumpV)} (${pc((lumpV / inv - 1) * 100)}) → ${lumpV > v ? "tek seferlik daha iyi olurdu" : "düzenli alım daha iyi oldu"}.${note}<br><span class="sub">Ücretler hariç; geçmiş getiri geleceği göstermez.</span>`; }

/* ================= 6) ilişki (korelasyon) ================= */
async function corr(q, n) {
  const cs = await coinsOf(q, n); if (!cs.length) return "Hangi iki varlığı karşılaştırayım? Örnek: “hype ile btc korelasyonu”.";
  const a = cs[0], b = cs[1] || (baseOf(cs[0]) === "BTC" ? "ETH" : "BTC"); const [na, nb] = [await hlName(a), await hlName(b)]; const t0 = Date.now() - 91 * D1;
  const [A, B] = await Promise.all([withT(candles(na, "1d", t0), 12000), withT(candles(nb, "1d", t0), 12000)]); if (!A || !B) return "Fiyat geçmişini alamadım.";
  const mb = new Map(B.map(([t, v]) => [t, v])); const pr = A.filter(([t]) => mb.has(t)).map(([t, v]) => [v, mb.get(t)]); if (pr.length < 20) return "Yeterli ortak veri yok.";
  const ra = [], rb = []; for (let i = 1; i < pr.length; i++) { ra.push(Math.log(pr[i][0] / pr[i - 1][0])); rb.push(Math.log(pr[i][1] / pr[i - 1][1])); }
  const mean = x => x.reduce((s, v) => s + v, 0) / x.length, ma = mean(ra), mb2 = mean(rb); let cov = 0, va = 0, vb = 0;
  for (let i = 0; i < ra.length; i++) { cov += (ra[i] - ma) * (rb[i] - mb2); va += (ra[i] - ma) ** 2; vb += (rb[i] - mb2) ** 2; }
  const r = cov / Math.sqrt(va * vb), beta = cov / vb, perfA = (pr[pr.length - 1][0] / pr[0][0] - 1) * 100, perfB = (pr[pr.length - 1][1] / pr[0][1] - 1) * 100;
  const volA = Math.sqrt(va / ra.length) * Math.sqrt(365) * 100, volB = Math.sqrt(vb / rb.length) * Math.sqrt(365) * 100;
  const lvl = r > 0.8 ? "çok güçlü" : r > 0.6 ? "güçlü" : r > 0.4 ? "orta" : r > 0.2 ? "zayıf" : r > -0.2 ? "neredeyse yok" : "ters yönlü";
  const A0 = baseOf(a), B0 = baseOf(b);
  return `🔗 <b>${esc(A0)} – ${esc(B0)}</b> (son 90 gün, günlük)${nm()}:<br>• Korelasyon <b>${PA.num(r, 2)}</b>: ${lvl} birlikte hareket<br>• Beta ${PA.num(beta, 2)}: ${esc(B0)} %1 oynadığında ${esc(A0)} ortalama %${PA.num(Math.abs(beta), 2)} ${beta >= 0 ? "aynı" : "ters"} yönde oynuyor<br>• 90 günlük getiri: ${esc(A0)} <span class="${cl(perfA)}">${pc(perfA)}</span>, ${esc(B0)} <span class="${cl(perfB)}">${pc(perfB)}</span><br>• Yıllık oynaklık: ${esc(A0)} %${PA.num(volA, 0)}, ${esc(B0)} %${PA.num(volB, 0)}<br><span class="sub">${r > 0.7 ? "İkisini birlikte tutmak riski pek dağıtmaz." : r < 0.3 ? "Birlikte tutmak riski bir miktar dağıtır." : "Kısmen birlikte hareket ediyorlar."}</span> ${chip("Karşılaştır'da aç", `${A0} ile ${B0} karşılaştır`)}`; }

/* ================= 7) piyasa taraması ================= */
async function scan() {
  const r = await withT(PA.hlCtx("", 30e3), 9000); const [meta, ctx] = r || []; if (!meta?.universe) return "Piyasa verisini alamadım.";
  const L = meta.universe.map((u, i) => { const c = ctx[i] || {}, px = +(c.midPx || c.markPx), pv = +c.prevDayPx; return { s: u.name, d: u.isDelisted, px, ch: pv ? (px / pv - 1) * 100 : null, vol: +c.dayNtlVlm || 0, oi: (+c.openInterest || 0) * px, f: (+c.funding || 0) * 24 * 365 * 100 }; }).filter(x => !x.d && x.px && x.vol >= 5e6);
  const by = (k, dir) => [...L].sort((a, b) => dir * (b[k] - a[k])).slice(0, 5);
  const row = (x, k) => `${esc(x.s.replace(/^k(?=[A-Z])/, ""))} <span class="${cl(x[k] ?? 0)}">${k === "f" ? pc(x.f, 0) + "/yıl" : k === "vol" ? usd(x.vol).replace(" $", "") + " $" : pc(x.ch)}</span>`;
  const g = by("ch", 1), l = by("ch", -1), fp = by("f", 1), fn = by("f", -1), v = by("vol", 1), heat = [...L].sort((a, b) => b.vol / (b.oi || 1) - a.vol / (a.oi || 1)).slice(0, 4);
  const up = L.filter(x => x.ch > 0).length;
  return `📡 <b>Piyasa taraması</b> · Hyperliquid, hacmi ≥ 5 Mn $ olan ${L.length} kontrat${nm()}:<br>• Yükselen/düşen: ${up}/${L.length - up} (%${PA.num(up / L.length * 100, 0)} yükselişte)<br>• En çok yükselen: ${g.map(x => row(x, "ch")).join(", ")}<br>• En çok düşen: ${l.map(x => row(x, "ch")).join(", ")}<br>• Long'ların en çok ödediği (aşırı iyimserlik): ${fp.map(x => row(x, "f")).join(", ")}<br>• Short'ların ödediği (aşırı kötümserlik): ${fn.map(x => row(x, "f")).join(", ")}<br>• En hacimli: ${v.map(x => row(x, "vol")).join(", ")}<br>• Hacmi pozisyon büyüklüğüne göre en hareketli: ${heat.map(x => esc(x.s.replace(/^k(?=[A-Z])/, ""))).join(", ")}<br><span class="sub">Uç fonlama çoğu zaman kalabalık tarafı gösterir; tek başına sinyal değildir. Yatırım tavsiyesi değildir.</span> ${g[0] ? chip(g[0].s.replace(/^k(?=[A-Z])/, "") + " grafiği", g[0].s.replace(/^k(?=[A-Z])/, "") + " grafiğini aç") : ""}`; }

/* ================= 8) pozisyon büyüklüğü ================= */
function size(q, n) {
  n = String(q || n).toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ş/g, "s").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o");
  const acctM = n.match(/(hesap|sermaye|bakiye|kasa)\w*\s*(\d[\d.,]*\s*(bin|k\b)?)/), riskM = n.match(/risk\w*\s*(?:%|yuzde\s*)?(\d+(?:[.,]\d+)?)/), stopM = n.match(/stop\w*\s*(?:%|yuzde\s*)?(\d+(?:[.,]\d+)?)/);
  let acct = acctM ? numIn(acctM[2]) : null; if (!acct) { const b = n.match(/(\d[\d.,]*\s*(?:bin|k\b)?)\s*(?:dolar|\$|usd|usdc)?\s*(?:lik\s*)?(?:hesap|sermaye|bakiye|kasa)/); if (b) acct = numIn(b[1]); } if (!acct) { const e = PA.hlAcct?.st?.eq; if (e > 0) acct = +e; }
  const rev = w => { const m = n.match(new RegExp("(?:%|yuzde\\s*)(\\d+(?:[.,]\\d+)?)\\s*(?:lik\\s*|luk\\s*)?" + w)); return m ? m[1] : null; };
  const pi = n.search(/(%|yuzde)\s*\d/), ki = n.search(/(risk|stop)/), back = pi >= 0 && ki >= 0 && pi < ki; /* “%1 risk %3 stop” mu, “risk %1 stop %3” mü */
  const rv = back ? rev("risk") || riskM?.[1] : riskM?.[1] || rev("risk"), sv = back ? rev("stop") || stopM?.[1] : stopM?.[1] || rev("stop");
  const risk = rv ? parseFloat(rv.replace(",", ".")) : 1, stop = sv ? parseFloat(sv.replace(",", ".")) : null;
  if (!(risk > 0) || risk > 50) return "Risk yüzdesi 0 ile 50 arasında olmalı (çoğu zaman %0,5–2).";
  if (!acct || !(stop > 0)) return `Hesap büyüklüğü ve stop mesafesini söyle${nm()}: “hesap 1000 risk %1 stop %3”. (Risk yazmazsan %1 alırım; hesap yazmazsan Hyperliquid hesabını kullanırım.)`;
  const loss = acct * risk / 100, sz = loss / (stop / 100), lev = sz / acct;
  return `📐 Hesap <b>${usd(acct)}</b>, risk %${PA.num(risk, 1)} (${usd(loss)}), stop %${PA.num(stop, 1)}:<br>• Pozisyon büyüklüğü <b>${usd(sz)}</b>${lev > 1 ? ` (en az ${PA.num(Math.ceil(lev * 10) / 10, 1)}x kaldıraç gerekir)` : ""}<br>• Stop olursa kayıp ≈ ${usd(loss)} (+ ~%0,09 ücret ≈ ${usd(sz * 0.0009)})<br>• Hedef 1:3 → fiyat %${PA.num(stop * 3, 1)} lehine gidince kâr ≈ ${usd(loss * 3)}<br><span class="sub">Formül: büyüklük = hesap × risk% ÷ stop%. Kaldıraç kaybı değil, teminatı belirler.</span>`; }

/* ================= 9) beni şaşırt ================= */
async function surprise() {
  const facts = [];
  const tasks = [async () => { const s = await scan(); const m = plain(s).match(/En çok yükselen: ([^•]+?)(?: •|$)/); if (m) facts.push(`Şu an Hyperliquid'de günün en güçlüleri: ${m[1].trim()}.`); },
    async () => { const r = plain(await corr("HYPE BTC", "hype btc")); const m = r.match(/Korelasyon ([\d,.-]+)/); if (m) facts.push(`HYPE ile BTC'nin son 90 gündeki korelasyonu ${m[1]}; yani ${+m[1].replace(",", ".") > 0.6 ? "HYPE hâlâ büyük ölçüde BTC'ye bağlı" : "HYPE kendi yolunu çizebiliyor"}.`); },
    async () => { const r = plain(await dca("BTC ayda 100", "ayda 100 dolar btc alsaydim 1 yil")); const m = r.match(/Bugünkü değer ([^:]+): ([^)]+\))/); if (m) facts.push(`Bir yıl önce başlayıp her ay 100 $ BTC alsaydın bugün ${m[1].trim()} olurdu (${m[2].trim()}).`); },
    async () => { const h = HOLD(); if (h?.rows?.length && h.total > 0) { const r = plain(await whatIf("piyasa %10 düşerse", "piyasa %10 duserse")); const m = r.match(/→ ([^(]+)\(([^,]+),/); if (m) facts.push(`Kripto piyasası yarın %10 düşse portföyün ${m[1].trim()} olurdu (${m[2].trim()}).`); } },
    async () => { const c = Object.entries(st.prof?.coins || {}).sort((a, b) => b[1] - a[1])[0]; if (c && c[1] >= 3) facts.push(`Bana en çok ${c[0]}'yi soruyorsun (${c[1]} kez). Galiba gönlün orada 🙂`); const d = st.prof?.first ? Math.floor((Date.now() - st.prof.first) / D1) : 0; if (d >= 2) facts.push(`${d} gündür birlikteyiz; ${(st.mem || []).length} şeyi hatırlıyorum, ${(st.lessons || []).length} işlem dersi çıkardık.`); }];
  await Promise.all(tasks.map(f => withT(f().catch(() => { }), 14000)));
  if (!facts.length) return "Bugün seni şaşırtacak veriye ulaşamadım; biraz sonra tekrar sor.";
  for (let i = facts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [facts[i], facts[j]] = [facts[j], facts[i]]; }
  return `✨ Hazır mısın${nm()}? Senin için birkaç şey buldum:<br>${facts.slice(0, 4).map(f => "• " + esc(f)).join("<br>")}<br>${chip("Piyasayı tara", "piyasayı tara")} ${chip("Ayda 100 $ BTC", "ayda 100 dolar btc alsaydım")} ${chip("BTC 100 bin olursa", "btc 100 bin olursa portföyüm ne olur")}`; }

/* ================= komutlar ================= */
const out = (h, voice, priv) => { K.add("a", h); if (voice) say(plain(h), priv); return true; };
K.HOOKS.unshift(async (q, n) => { try { return await senseHook(q, n); } catch (e) { K.add("a", `Bunu hesaplarken bir sorun çıktı${nm()} (${esc(String(e?.message || e).slice(0, 80))}). Biraz sonra tekrar dener misin?`); return true; } });
async function senseHook(q, n) {
  const voice = /\boku\b|sesli/.test(n);
  /* 1) sekme okuma */
  if (/(sekmesini|sekmeyi|sayfasini|sayfayi|ekrani|burayi) (oku|ozetle|anlat|incele|tara|acikla)|(bu sekmede|burada|ekranda|bu sayfada) (ne var|neler var|ne yaziyor|neler yaziyor)|^(ekrani oku|bunu ozetle|sekmeyi ozetle|ozetle)$/.test(n)) {
    const byName = Object.keys(K.TABS).filter(t => K.tabOk(t)).map(t => [t, norm(K.tabName(t))]).filter(([, a]) => a && n.includes(a)).sort((a, b) => b[1].length - a[1].length)[0]?.[0];
    const tab = (/(bu sekme|burasi|burada|burayi|ekran|bu sayfa|sekmeyi|^ozetle)/.test(n) ? null : byName || K.findTab(n)) || K.cur();
    K.add("a", `${esc(K.tabName(tab))} sekmesini okuyorum…`); const h = await summarize(tab); return h ? out(h, voice) : out("Bu sekmeyi okuyamadım."); }
  /* 9) şaşırt */
  if (/(beni sasirt|sasirt beni|bizi sasirt|sasirt bizi|bana bir sey goster|ilginc bir sey|sasirtici bir sey)/.test(n)) { K.add("a", "Bir saniye, senin için bakıyorum…"); return out(await surprise(), voice); }
  /* 7) tarama */
  if (/(piyasayi tara|piyasa taramasi|tarama yap|firsat var mi|firsatlar|hareketli coin|en cok yukselen|en cok dusen|gunun yildiz|fonlama taramasi|asiri fonlama|en hacimli)/.test(n) && !/(portfoy|varlik|izleme)/.test(n)) { K.add("a", "Piyasayı tarıyorum…"); return out(await scan(), voice); }
  /* 8) pozisyon büyüklüğü */
  if (/(pozisyon buyuklugu|kac dolarlik (pozisyon|islem)|ne kadar(lik)? pozisyon|pozisyon hesapla|risk hesapla|lot hesapla|kac dolar girmeliyim|ne kadar girmeliyim)|(hesap|sermaye).*risk.*stop/.test(n)) return out(size(q, n));
  /* 6) korelasyon */
  if (/(korelasyon|iliskisi|iliski nasil|birlikte mi hareket|beta)/.test(n)) { K.add("a", "Son 90 günü hesaplıyorum…"); return out(await corr(q, n), voice); }
  /* 5) düzenli alım / tek seferlik */
  if (/(alsaydim|alsam ne olurdu|yatirsaydim|koysaydim|biriktirseydim|almis olsaydim)/.test(n)) { K.add("a", "Geçmiş fiyatlarla hesaplıyorum…"); return out(await dca(q, n), voice); }
  /* 4) ne olurdu */
  if (/(olursa|olsa|cikarsa|duserse|dusse|yukselirse|cokerse|gelirse|inerse|artarsa)/.test(n) && /(portfoy|pozisyon|hesab|ne olur|ne olurdu|kazanir|kaybeder|etkiler|durumum)/.test(n) && !/(haber ver|uyar|bildir|alarm|alacagim|satacagim)/.test(n)) return out(await whatIf(q, n), voice, true);
  /* 3) portföy soruları */
  if (/(portfoyumde|portfoyumdeki|varliklarimda|en buyuk varlig|en cok hangi (coin|varlik)|zarardaki|zararda olan|kardaki|karda olan|stabil param|nakit param|kac tane .* var|en kucuk varlig)/.test(n) || /\b[A-Za-zÇĞİÖŞÜçğıöşü0-9]{2,10}['’](?:m|ım|im|um|üm)\b\s*(ne kadar|kac|var mi|nasil|ne durumda)/i.test(q)) { const h = pfAnswer(q, n); if (h) return out(h, voice, true); }
  return false; }
/* 2) veri sorusu: "mvrv kaç", "korku endeksi ne", "hazine ne kadar": diğer tüm komutlar denendikten sonra, sekmeye gitmeden hemen önce */
K.PRETAB = async (q, n) => { if ((QRX.test(n) || /\?/.test(q)) && !/\s(ac|cal|oynat)$/.test(n) && !/(sekmesine git|sekmesini ac|^git )/.test(n) && toks(n).length) { const h = await ask(q, n); if (h) return out(h, /\boku\b/.test(n)); } return false; };
const QRX = /(kac|ne kadar|nedir|ne durumda|degeri|orani|seviyesi|kacta|kac oldu|\?|goster)/;
/* son çare: soru gibi görünen ama hiçbir komuta uymayan mesajı uygulama verisinde ara (müzik ve yazım düzeltmesinden önce) */
const prevLast = K.LAST;
K.LAST = async (q, n, local) => {
  if ((QRX.test(n) || /\?/.test(q)) && !/\s(ac|cal|oynat)$/.test(n) && toks(n).length) { const h = await ask(q, n); if (h) return out(h, /\boku\b/.test(n)); }
  return prevLast ? prevLast(q, n, local) : false; };

/* Claude araçları */
if (K.XT) { const O = (p, r = []) => ({ type: "object", properties: p, required: r });
  K.XT.tools.push(
    { name: "what_if", description: "Senaryo: bir coin belli bir fiyata gelirse ya da piyasa %X düşer/çıkarsa kullanıcının portföyü ve açık pozisyonları (likidasyon dahil) ne olur.", input_schema: O({ text: { type: "string", description: "ör. 'btc 100 bin olursa', 'piyasa %20 düşerse'" } }, ["text"]) },
    { name: "dca_backtest", description: "Geçmiş hesap: 'ayda 100 dolar btc alsaydım (1 yıl)' düzenli alım ya da '1 yıl önce 1000 dolar hype alsaydım' tek seferlik; Hyperliquid günlük fiyatlarıyla.", input_schema: O({ text: { type: "string" } }, ["text"]) },
    { name: "correlation", description: "İki varlığın son 90 gün korelasyonu, betası, getirisi ve oynaklığı.", input_schema: O({ a: { type: "string" }, b: { type: "string" } }, ["a"]) },
    { name: "market_scan", description: "Hyperliquid piyasa taraması: en çok yükselen/düşen, uç fonlama, en hacimli, yükselen oranı.", input_schema: O({}) },
    { name: "position_size", description: "Risk tabanlı pozisyon büyüklüğü: hesap × risk% ÷ stop%.", input_schema: O({ account: { type: "number" }, risk_pct: { type: "number" }, stop_pct: { type: "number" } }, ["stop_pct"]) },
    { name: "search_app", description: "Uygulamanın tüm açılmış sekmelerinde (gerekirse ilgili sekmeyi açarak) bir veriyi arar; ör. 'mvrv', 'hazine', 'korku endeksi'.", input_schema: O({ query: { type: "string" } }, ["query"]) });
  Object.assign(K.XT.run, {
    what_if: async a => ({ sonuc: plain(await whatIf(a.text, norm(a.text))) }), dca_backtest: async a => ({ sonuc: plain(await dca(a.text, norm(a.text))) }),
    correlation: async a => ({ sonuc: plain(await corr(`${a.a} ${a.b || ""}`, norm(`${a.a} ${a.b || ""}`))) }), market_scan: async () => ({ sonuc: plain(await scan()) }),
    position_size: async a => ({ sonuc: plain(size(`hesap ${a.account || ""} risk %${a.risk_pct || 1} stop %${a.stop_pct}`, "")) }),
    search_app: async a => { const h = await ask(a.query, norm(a.query)); return { sonuc: h ? plain(h) : "bulunamadı" }; } });
  Object.assign(K.XT.stat, { what_if: "senaryoyu hesaplıyorum", dca_backtest: "geçmiş fiyatlarla hesaplıyorum", correlation: "ilişkiyi hesaplıyorum", market_scan: "piyasayı tarıyorum", position_size: "pozisyon büyüklüğünü hesaplıyorum", search_app: "uygulamada arıyorum" }); }


/* ================= 10) Nöbet: piyasa + haber izleme, olayda haber verir ve yorum yapar =================
   Uygulama açıkken (Ayarlar → Cyra "arka planda da çalış" açıksa arka planda da) dakikada bir:
   - BTC/ETH/SOL/HYPE + izleme listesi + pozisyon coinleri: 15 dk'da BTC/ETH ≥ %1,5, diğerleri ≥ %3; ya da piyasa geneli (yükselen oranı ≤ %15 / ≥ %85) ani dönüş
   - Son dakika önemli haberleri (önem ≥ 7, son 90 dk)
   Her olayda Cyra kendi yorumunu yazar: ilgili haberler, fonlama, korku endeksi, piyasa geneli mi tek coin mi, senin maruziyetin.
   Bildirim metninde kişisel tutar yok. Uygulama tamamen kapalıyken: alerts.yml saatlik ntfy bildirimleri (sunucu). */
st.nobet = st.nobet !== false;
const NP = {}; let NB = 0;
const fngNow = () => { try { const v = +PA.M?.fng?.[0]?.value; return isFinite(v) && v > 0 ? Math.round(v) : null; } catch { return null; } };
const relNews = (c, h = 3) => { try { const re = new RegExp("\\b(" + c + (c === "BTC" ? "|bitcoin" : c === "ETH" ? "|ethereum|ether" : c === "SOL" ? "|solana" : c === "HYPE" ? "|hyperliquid" : "") + ")\\b", "i");
  return (PA.sd?.items || []).filter(i => Date.now() / 1000 - (i.t || 0) < h * 3600 && re.test((i.title || "") + " " + (i.desc || ""))).sort((a, b) => (b.imp || 0) - (a.imp || 0)).slice(0, 2); } catch { return []; } };
const exposure = c => { let v = 0, pos = null; try { const r = HOLD()?.rows?.find(x => symOf(x) === c); if (r) v = r.value; } catch { } pos = POS().find(p => baseOf(p.coin) === c) || null; return { v, pos }; };
async function ctxAll() { const r = await withT(PA.hlCtx("", 20e3), 8000); const [meta, ctx] = r || []; const out = {}; (meta?.universe || []).forEach((u, i) => { const c = ctx[i] || {}, px = +(c.midPx || c.markPx), pv = +c.prevDayPx; const b = u.name.replace(/^k(?=[A-Z])/, "");
  out[b] = { px: u.name !== b ? px / 1000 : px, ch: pv ? (px / pv - 1) * 100 : null, f: (+c.funding || 0) * 24 * 365 * 100, vol: +c.dayNtlVlm || 0, d: u.isDelisted }; }); return out; }
function moveComment(c, d, X, br) {
  const L = [], up = d > 0, x = X[c] || {}, nw = relNews(c), fg = fngNow(), ex = exposure(c), btc = NP.BTC, bd = btc && btc.length > 1 ? (btc[btc.length - 1][1] / btc[0][1] - 1) * 100 : null;
  L.push(`⚡ <b>${esc(c)} son 15 dakikada <span class="${cl(d)}">${pc(d)}</span></b> (${fP(x.px)} $${x.ch != null ? `, 24 sa ${pc(x.ch)}` : ""})${nm()}.`);
  const my = [];
  if (c !== "BTC" && bd != null && Math.abs(bd) >= Math.abs(d) * 0.5 && Math.sign(bd) === Math.sign(d)) my.push(`Bu tek başına ${esc(c)} hareketi değil; BTC de aynı sürede ${pc(bd)} oynadı, yani piyasa geneli ${up ? "alıcı" : "satıcı"} baskısı.`);
  else if (br != null && (br <= 0.2 || br >= 0.8)) my.push(`Piyasada yükselen oranı %${PA.num(br * 100, 0)}; hareket ${br >= 0.8 === up ? "geneli takip ediyor" : "genele ters"}.`);
  else if (c !== "BTC") my.push(`BTC sakin; bu ${esc(c)}'ye özgü bir hareket gibi görünüyor.`);
  if (nw.length) my.push(`Muhtemel tetikleyici haber: “${esc(PA.trT ? PA.trT(nw[0].title, 160) : nw[0].title)}”.`); else my.push("Son 3 saatte bununla ilgili önemli bir haber görmedim; likidasyon zinciri ya da büyük emir olabilir.");
  if (x.f != null && Math.abs(x.f) >= 25) my.push(`Fonlama yıllık ${pc(x.f, 0)}: ${x.f > 0 ? "long tarafı kalabalık, düşüşte long likidasyonları hareketi büyütebilir" : "short tarafı kalabalık, yükselişte short sıkışması hızlandırabilir"}.`);
  if (fg != null) my.push(fg <= 25 ? `Korku endeksi ${fg}: panik bölgesi; ${up ? "tepki yükselişleri sert olabilir ama kalıcılığı belirsiz" : "satışlar abartılı olabilir, aceleyle satma"}.` : fg >= 75 ? `Korku endeksi ${fg}: açgözlülük yüksek; ${up ? "kovalamak riskli" : "düzeltme sürebilir"}.` : "");
  if (ex.pos) { const good = (ex.pos.szi > 0) === up; my.push(`Sende ${esc(c)} ${ex.pos.szi > 0 ? "long" : "short"} açık: bu hareket ${good ? "lehine" : "<b>aleyhine</b>"}${ex.pos.toLiq != null ? `, likidasyona %${PA.num(ex.pos.toLiq, 1)}` : ""}.${!good ? " Stopun yerinde mi, bir bak." : ""}`); }
  else if (ex.v > 0) my.push(`Portföyündeki ${esc(c)} (~${usd(ex.v)}) bu hareketle yaklaşık ${sg(ex.v * d / 100)} değişti.`);
  L.push("🗣 <b>Yorumum:</b> " + my.filter(Boolean).join(" "));
  L.push(`${chip(c + " grafiği", c + " grafiğini aç")} ${chip("Piyasayı tara", "piyasayı tara")} ${nw.length ? chip("Haberleri oku", c.toLowerCase() + " haberlerini oku") : ""}`);
  L.push('<span class="sub">Yatırım tavsiyesi değildir.</span>');
  const pub = my.filter(x => x && !/Sende|Portföyündeki/.test(x)).join(" ");
  return { html: L.join("<br>"), note: plain(`${c} 15 dk'da ${pc(d)}. ${pub}`).slice(0, 220) }; }
async function newsComment(i, X) {
  const title = PA.trT ? PA.trT(i.title, 200) : i.title, tone = PA.newsTone?.(i.title, i.desc || "") || {};
  const coins = [...new Set(String((i.title || "") + " " + (i.desc || "")).match(/\b(BTC|ETH|SOL|HYPE|XRP|DOGE|BNB|bitcoin|ethereum|solana|hyperliquid)\b/gi) || [])].map(w => NAMES[w.toLowerCase()] || w.toUpperCase()).map(baseOf).slice(0, 3);
  const my = []; const tl = tone.s > 0 ? "olumlu" : tone.s < 0 ? "olumsuz" : "nötr";
  my.push(`Haberin tonu ${tl}.`);
  if (/(fed|faiz|rate|cpi|enflasyon|inflation|powell|jobs|istihdam)/i.test(i.title)) my.push("Makro haber: faiz beklentisini değiştirirse tüm riskli varlıklar (kripto, hisse) birlikte etkilenir; ilk tepki çoğu zaman 1–2 saatte netleşir.");
  if (/(hack|exploit|saldiri|çalın|stolen|breach)/i.test(i.title)) my.push("Güvenlik olayı: ilgili token ve protokolde hızlı satış ve fonlarda çekiş görülebilir; o platformda paran varsa kontrol et.");
  if (/(etf|sec|onay|approval|regulat|düzenle)/i.test(i.title)) my.push("Düzenleme/ETF haberi: etkisi genelde günler içinde fiyatlanır, ilk sıçrama geri verilebilir.");
  for (const c of coins) { const x = X[c]; if (!x?.px) continue; my.push(`${esc(c)} şu an ${fP(x.px)} $ (24 sa ${pc(x.ch)})${x.ch != null && Math.sign(x.ch) === Math.sign(tone.s || 0) ? ", fiyat haberle aynı yönde" : ""}.`);
    const ex = exposure(c); if (ex.pos) my.push(`Sende ${esc(c)} ${ex.pos.szi > 0 ? "long" : "short"} açık; ${(ex.pos.szi > 0) === ((tone.s || 0) >= 0) ? "haber senin yönünde" : "haber senin yönüne ters, dikkat"}.`); }
  const html = `📰 <b>Önemli haber${nm()}</b>: ${esc(title)}${i.url && PA.safeUrl?.(i.url) ? ` <a href="${esc(i.url)}" target="_blank" rel="noopener">kaynak</a>` : ""}<br>🗣 <b>Yorumum:</b> ${my.join(" ")}<br><span class="sub">Yatırım tavsiyesi değildir.</span>`;
  return { html, note: plain(`${title}. ${my.filter(x => !/^Sende/.test(x)).join(" ")}`).slice(0, 220) }; }
function emit(id, kind, r) { st.seen = st.seen || {}; if (st.seen[id]) return; st.seen[id] = Date.now();
  K.add("a", r.html); st.feed = st.feed || []; st.feed.push({ id, t: Date.now(), k: kind, txt: r.note, go: null, prio: 2, nu: K.isOpen() ? 0 : 1 }); K.save();
  try { const fab = K.root?.querySelector?.(".cyfab"); fab?.classList.add("cyring"); const b = fab?.querySelector(".cybdg"); if (b && !K.isOpen()) { b.hidden = false; b.textContent = String(Math.min(9, (+b.textContent || 0) + 1)); } } catch { }
  try { PA.notify?.("cyra-nb-" + id, "Cyra · " + (kind === "ani" ? "hızlı fiyat hareketi" : "önemli haber"), r.note, 1); } catch { }
  try { if (K.isOpen() && !document.hidden && st.sayAll !== false) say(plain(r.html)); } catch { } }
async function nobet() {
  if (!st.nobet || (document.hidden && st.bg === false)) return; const now = Date.now(); const X = await ctxAll(); if (!Object.keys(X).length) return;
  const set = new Set(["BTC", "ETH", "SOL", "HYPE"]); try { (PA.watch?.list("crypto") || []).forEach(c => set.add(String(c).toUpperCase())); } catch { } POS().forEach(p => set.add(baseOf(p.coin)));
  const live = Object.values(X).filter(x => !x.d && x.vol >= 5e6 && x.ch != null), br = live.length ? live.filter(x => x.ch > 0).length / live.length : null;
  for (const c of [...set].slice(0, 30)) { const x = X[c]; if (!x?.px) continue; const a = NP[c] = NP[c] || []; a.push([now, x.px]); while (a.length && now - a[0][0] > 16 * 6e4) a.shift();
    const old = a.find(q => now - q[0] >= 13 * 6e4); if (!old) continue; const d = (x.px / old[1] - 1) * 100, lim = c === "BTC" || c === "ETH" ? 1.5 : 3;
    if (Math.abs(d) >= lim) { const id = `nb:${c}:${d > 0 ? "u" : "d"}:${Math.floor(now / 72e5)}`; if (!st.seen?.[id]) emit(id, "ani", moveComment(c, d, X, br)); NP[c] = [[now, x.px]]; } }
  try { const N = (PA.sdTop?.() || []).filter(i => (i.imp || 0) >= 7 && now / 1000 - (i.t || 0) < 90 * 60).slice(0, 2);
    for (const i of N) { const id = "nbn:" + (i.id || i.title); if (!st.seen?.[id]) emit(id, "haber", await newsComment(i, X)); } } catch { } }
setTimeout(() => { nobet().catch(() => { }); setInterval(() => { NB++; nobet().catch(() => { }); }, 60e3); }, 20e3);
K.HOOKS.unshift(async (q, n) => {
  if (/(nobet|^7 ?24\b|7 24 izle|surekli izle|piyasayi izle|izlemeyi)/.test(n) && /(ac\b|kapat|durum|baslat|durdur|nasil|calis|izle|birak|bitir)/.test(n)) {
    if (/(kapat|durdur|birak|bitir|istemiyorum)/.test(n)) { st.nobet = false; K.save(); return out("Nöbeti kapattım. “nöbeti aç” dersen yeniden izlerim."); }
    const ask0 = /(durum|nasil|mi\b|mu\b|musun|misin)/.test(n) && !/(ac\b|baslat)/.test(n);
    if (!ask0) { st.nobet = true; K.save(); }
    if (!st.nobet) return out(`Nöbet şu an <b>kapalı</b>${nm()}. “nöbeti aç” dersen dakikada bir piyasayı ve haberleri tarar, önemli bir şey olunca haber verip yorum yaparım.`); const coins = ["BTC", "ETH", "SOL", "HYPE"]; try { (PA.watch?.list("crypto") || []).forEach(c => !coins.includes(c) && coins.push(String(c).toUpperCase())); } catch { }
    return out(`🛡 <b>Nöbetteyim${nm()}.</b> Dakikada bir ${coins.slice(0, 8).map(esc).join(", ")}${coins.length > 8 ? "…" : ""}, pozisyon coinlerini ve son dakika haberlerini tarıyorum. 15 dakikada BTC/ETH %1,5, diğerleri %3 oynarsa ya da önemli bir haber düşerse sana bildirim atıp yorumumu yazarım.<br><span class="sub">Uygulama açıkken ve (Android'de) arka planda çalışırım; ${st.bg === false ? "<b>arka plan izni şu an kapalı</b> (“arka planda da çalış”)" : "arka plan açık"}. Uygulama tamamen kapalıyken telefon beni durdurur; o zaman sunucudaki saatlik bildirimler (ntfy) devrede.</span>`); }
  return false; });
EXTRA_SET();
function EXTRA_SET() { try { K.EXTRA.push(() => `<label class="cyrow"><input type="checkbox" data-cynb ${st.nobet ? "checked" : ""}> Nöbet: fiyat hareketi ve önemli haberde haber ver ve yorum yap</label>`);
  document.addEventListener("change", e => { const t = e.target; if (t?.matches?.("[data-cynb]")) { st.nobet = t.checked; K.save(); } }); } catch { } }

PA.cyraSense = { nobet, moveComment, newsComment, summarize, ask, searchLines, pfAnswer, whatIf, dca, corr, scan, size, surprise, cardsOf, linesOf };
})();
