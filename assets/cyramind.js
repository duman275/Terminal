/* Cyra "akıl" katmanı (hepsi cihazda, Claude çağrısı gerektirmez; Claude bağlıysa aynı bilgiler ona bağlam olarak verilir):
   1) işlem öncesi kontrol (PA.cyraPre: yalnızca uyarır, emir vermez)  2) işlem alışkanlıkları (90 gün)  3) haftalık karne
   4) olay alarmları (fonlama, korku endeksi, izlenen coinde haber, Metric hafta sonu)  5) plan takibi ("btc 85 bine gelirse alacağım")
   6) dünden devam + kullanıcı profili ("her zamanki", ruh hali, kendiliğinden hafıza)  7) terim açıklama ("mvrv ne demek", "bu ne demek")
   Kayıtlar yalnızca localStorage "pa-cyra" içinde; depoya/sunucuya gitmez. */
"use strict";
(() => {
const K = PA.cyra?.k; if (!K) return;
const { esc } = PA, st = K.st, norm = K.norm, X = PA.hlx || {};
const nm = () => PA.cyraHitap ? PA.cyraHitap(esc) : (st.name ? ", " + esc(st.name) : "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fP = x => x == null || !isFinite(x) ? "—" : x >= 1000 ? PA.num(x, 0) : x >= 1 ? PA.num(x, 2) : PA.num(x, 5);
const usd = x => x == null || !isFinite(x) ? "—" : (x < 0 ? "−" : "") + PA.num(Math.abs(x), Math.abs(x) >= 100 ? 0 : 2) + " $";
const sg = x => (x > 0 ? "+" : "") + usd(x);
const pc = (x, d = 1) => x == null || !isFinite(x) ? "—" : PA.pct(x, d);
const n0 = x => PA.num(x, 0);
const chip = (lbl, q) => `<button type="button" class="btn sm cyact" data-cyq="${esc(q)}">${esc(lbl)}</button>`;
const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
const COINS = { bitcoin: "BTC", btc: "BTC", ethereum: "ETH", ether: "ETH", eth: "ETH", solana: "SOL", sol: "SOL", hyperliquid: "HYPE", hype: "HYPE", ripple: "XRP", xrp: "XRP", dogecoin: "DOGE", doge: "DOGE", lighter: "LIT", lit: "LIT",
  avalanche: "AVAX", avax: "AVAX", cardano: "ADA", ada: "ADA", bnb: "BNB", sui: "SUI", chainlink: "LINK", link: "LINK", pepe: "PEPE", spx: "SPX", ton: "TON", aptos: "APT", altin: "GOLD", gold: "GOLD", var: "VAR", variational: "VAR" };
const coinsIn = n => [...new Set(n.split(/[\s,.'’?!]+/).map(w => COINS[w]).filter(Boolean))];
const numOf = s => { const m = String(s).match(/(\d[\d.,]*)\s*(bin[a-z]*|k(?![a-z])|milyon[a-z]*|mn(?![a-z]))?/i); if (!m) return NaN; let v = +m[1].replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); const u = (m[2] || "").toLowerCase(); return v * (u.startsWith("bin") || u === "k" ? 1e3 : u ? 1e6 : 1); };
const tell = (key, title, html, plain, cool = 6) => { K.add("a", html); try { K.root.classList.add("cyring"); setTimeout(() => K.root.classList.remove("cyring"), 9000); } catch { }
  try { PA.notify?.("cyra-" + key, "Cyra · " + title, plain || "", cool); } catch { } try { navigator.vibrate?.([80, 50, 80]); } catch { } };

/* ayar varsayılanları */
st.ev = Object.assign({ fund: true, fng: true, news: true, metric: true }, st.ev || {}); st.evSeen = st.evSeen && typeof st.evSeen === "object" ? st.evSeen : {};
st.plans = Array.isArray(st.plans) ? st.plans : []; st.falerts = Array.isArray(st.falerts) ? st.falerts : []; st.nalerts = Array.isArray(st.nalerts) ? st.nalerts : [];
st.days = st.days && typeof st.days === "object" ? st.days : {};
st.prof = Object.assign({ first: Date.now(), c: {}, coins: {}, mood: [], nDays: 0, lastAt: 0 }, st.prof || {});
const once = (k, h = 12) => { const t = st.evSeen[k]; if (t && Date.now() - t < h * 36e5) return false; st.evSeen[k] = Date.now();
  const cut = Date.now() - 8 * 864e5; for (const x in st.evSeen) if (st.evSeen[x] < cut) delete st.evSeen[x]; K.save(); return true; };

/* ================= işlem geçmişi önbelleği (hlhist.js) ================= */
const M = { tr: null, at: 0, busy: null, hab: null };
const loadTr = () => M.busy || (M.busy = (async () => { try { const H = PA.hlHist; if (!H?.load || !PA.hlAcct?.userOf?.()) return M.tr;
    if (H.days !== 90) { H.days = 90; H.user = null; } await H.load(true); for (let i = 0; i < 80 && H.busy; i++) await sleep(250);
    if (H.trips && (!H.err || H.trips.length)) { M.tr = H.trips.filter(x => x.t1).sort((a, b) => a.t1 - b.t1); M.at = Date.now(); M.hab = habits(M.tr); } } catch { } return M.tr; })().finally(() => { M.busy = null; }));
const getTr = async (maxAge = 10 * 60e3, wait = 8000) => { if (M.tr && Date.now() - M.at < maxAge) return M.tr; const p = loadTr(); return wait ? Promise.race([p, sleep(wait).then(() => M.tr)]) : M.tr; };

/* ================= 2) ALIŞKANLIKLAR ================= */
const BLK = ["00–04", "04–08", "08–12", "12–16", "16–20", "20–24"], DOW = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const sum = a => a.reduce((s, x) => s + x.net, 0), wr = a => a.length ? a.filter(x => x.net > 0).length / a.length * 100 : null;
const grp = (T, f) => { const o = {}; for (const x of T) (o[f(x)] = o[f(x)] || []).push(x); return o; };
const stat = o => Object.entries(o).map(([k, a]) => ({ k, n: a.length, net: sum(a), wr: wr(a) }));
const S1 = a => ({ n: a.length, net: sum(a), wr: wr(a) });
const durTxt = h => h == null ? "—" : h < 1 ? Math.round(h * 60) + " dk" : h < 48 ? PA.num(h, 1) + " sa" : PA.num(h / 24, 1) + " gün";
function habits(T) { if (!T?.length) return null;
  const rev = [], calm = []; for (let i = 0; i < T.length; i++) { let prev = null; for (let j = T.length - 1; j >= 0; j--) if (j !== i && T[j].t1 <= T[i].t0 && (!prev || T[j].t1 > prev.t1)) prev = T[j]; (prev && prev.net < 0 && T[i].t0 - prev.t1 < 60 * 60e3 ? rev : calm).push(T[i]); }
  const W = T.filter(x => x.net > 0), L = T.filter(x => x.net <= 0), dur = a => a.length ? a.reduce((s, x) => s + (x.t1 - x.t0), 0) / a.length / 36e5 : null;
  const sz = x => (x.entry || 0) * (x.max || 0), ss = T.map(sz).sort((a, b) => a - b), med = ss[Math.floor(ss.length / 2)] || 0;
  const days = Object.values(grp(T, x => new Date(x.t0).toISOString().slice(0, 10)));
  return { n: T.length, net: sum(T), wr: wr(T), blk: stat(grp(T, x => Math.floor(new Date(x.t0).getUTCHours() / 4))), dow: stat(grp(T, x => new Date(x.t0).getUTCDay())), coin: stat(grp(T, x => x.coin.split(":").pop())),
    side: stat(grp(T, x => x.side > 0 ? "long" : "short")), rev: S1(rev), calm: S1(calm), durW: dur(W), durL: dur(L), big: S1(T.filter(x => med && sz(x) > med * 1.5)), small: S1(T.filter(x => !(med && sz(x) > med * 1.5))),
    busy: S1(days.filter(a => a.length >= 4).flat()), quiet: S1(days.filter(a => a.length <= 2).flat()), avgW: W.length ? sum(W) / W.length : 0, avgL: L.length ? sum(L) / L.length : 0 }; }
const habLines = h => { const o = []; if (!h) return o; const ok = x => x.n >= 3, w0 = x => PA.num(x.wr, 0);
  const b = h.blk.filter(ok).sort((x, y) => y.net - x.net); if (b.length >= 2) o.push(`<b>Saat</b>: en iyi dilimin UTC ${BLK[b[0].k]} (${b[0].n} işlem, %${w0(b[0])} kazanç, ${sg(b[0].net)}); en zayıfı UTC ${BLK[b.at(-1).k]} (${b.at(-1).n} işlem, %${w0(b.at(-1))}, ${sg(b.at(-1).net)}).`);
  const d = h.dow.filter(ok).sort((x, y) => y.net - x.net); if (d.length >= 2 && d.at(-1).net < 0) o.push(`<b>Gün</b>: ${DOW[d.at(-1).k]} günleri sana yaramıyor (${d.at(-1).n} işlem, ${sg(d.at(-1).net)}); en iyisi ${DOW[d[0].k]} (${sg(d[0].net)}).`);
  const c = h.coin.filter(ok).sort((x, y) => y.net - x.net); if (c.length) o.push(`<b>Coin</b>: en çok kazandıran ${esc(c[0].k)} (${c[0].n} işlem, %${w0(c[0])}, ${sg(c[0].net)})${c.length > 1 && c.at(-1).net < 0 ? `; en çok kaybettiren ${esc(c.at(-1).k)} (${c.at(-1).n} işlem, %${w0(c.at(-1))}, ${sg(c.at(-1).net)})` : ""}.`);
  const lg = h.side.find(x => x.k === "long"), sh = h.side.find(x => x.k === "short"); if (lg && sh && lg.n >= 3 && sh.n >= 3) o.push(`<b>Yön</b>: long %${w0(lg)} kazanç (${sg(lg.net)}), short %${w0(sh)} (${sg(sh.net)}); ${lg.net >= sh.net ? "long" : "short"} tarafında daha iyisin.`);
  if (h.rev.n >= 2) o.push(`<b>Zarardan hemen sonra</b> (1 saat içinde) açtığın ${h.rev.n} işlem: %${w0(h.rev)} kazanç, ${sg(h.rev.net)}. Diğerleri: %${w0(h.calm)}. ${h.rev.wr < (h.calm.wr ?? 50) - 8 ? "Zarardan sonra ara vermek sana yarıyor." : "Burada belirgin bir sorun görmüyorum."}`);
  if (h.durW != null && h.durL != null) o.push(`<b>Süre</b>: kazananları ortalama ${durTxt(h.durW)}, kaybedenleri ${durTxt(h.durL)} tutuyorsun.${h.durL > h.durW * 1.3 ? " Zarardakileri daha uzun taşıyorsun; zararı erken kesmek ortalamanı düzeltir." : ""}`);
  if (h.avgL && -h.avgL > h.avgW * 1.3) o.push(`<b>Büyüklük</b>: ortalama kaybın (${usd(h.avgL)}) ortalama kazancından (${usd(h.avgW)}) büyük.`);
  if (h.big.n >= 3 && h.small.n >= 3) o.push(`<b>Büyük işlemler</b> (ortancanın 1,5 katı üstü): %${w0(h.big)} kazanç, ${sg(h.big.net)}; küçükler %${w0(h.small)}, ${sg(h.small.net)}.`);
  if (h.busy.n >= 4 && h.quiet.n >= 3) o.push(`<b>Yoğun günler</b> (4+ işlem): %${w0(h.busy)} kazanç, ${sg(h.busy.net)}; sakin günler (1–2 işlem): %${w0(h.quiet)}, ${sg(h.quiet.net)}.${h.busy.net < 0 && h.quiet.net > 0 ? " Az işlem yaptığın günler daha kârlı." : ""}`);
  return o; };
async function habMsg() { if (!PA.hlAcct?.userOf?.()) return `Alışkanlıklarını çıkarmam için Hyperliquid hesabının bağlı olması gerekiyor${nm()}.`;
  const T = await getTr(5 * 60e3, 15000); if (!T) return `İşlem geçmişini şu an okuyamadım${nm()}; biraz sonra tekrar dener misin?`;
  if (T.length < 5) return `Son 90 günde yalnızca ${T.length} kapanmış işlem var${nm()}; kalıp çıkarmak için en az 5 işlem lazım. İşlem yaptıkça seni daha iyi tanıyacağım.`;
  const h = M.hab || habits(T), L = habLines(h);
  return `Son 90 günde ${h.n} işlemine baktım${nm()} (%${PA.num(h.wr, 0)} kazanç, net ${sg(h.net)}). Senden öğrendiklerim:<br>• ${L.join("<br>• ")}<br><span class="sub">Stopu sonradan uzaklaştırıp uzaklaştırmadığını dolum kayıtlarından göremiyorum. Bunlar geçmişin özeti; gelecek için garanti değil.</span>`; }

/* ================= 1) İŞLEM ÖNCESİ KONTROL (yalnızca uyarır) ================= */
async function pre(o) { const w = []; try { if (st.pre === false && !o.force) return w;
  const coin = String(o.coin || ""), c0 = coin.split(":").pop(), long = !!o.buy, u = +o.usd || 0, lev = +o.lev || 1, A = PA.hlAcct?.st, P = A?.positions || [];
  const same = P.find(p => p.coin === coin || p.coin.split(":").pop() === c0);
  if (same) { const sl = same.szi > 0, ntl = Math.abs(same.szi) * (same.entry || 0); w.push(sl === long ? `${c0} ${long ? "LONG" : "SHORT"} pozisyonun zaten var (~${usd(ntl)}); bu emir onu büyütür.` : `${c0} için ters yönde (${sl ? "LONG" : "SHORT"}) pozisyonun var; bu emir onu küçültür ya da yönünü çevirir.`); }
  try { await Promise.race([X.loadFund?.([coin.includes(":") ? coin.split(":")[0] : ""]), sleep(1200)]); } catch { }
  const r = X.fundRate?.(coin); if (r != null && isFinite(r)) { const yr = Math.abs(r) * 24 * 365 * 100; if ((long ? r > 0 : r < 0) && yr >= 20) w.push(`Fonlama bu yönün aleyhine: yıllık ~%${n0(yr)} (bu büyüklükte günde ~${usd(u * Math.abs(r) * 24)} ödersin).`); }
  if (o.slPct && lev > 1 && o.slPct >= 85 / lev) w.push(`Stop (%${o.slPct}) ${lev}x kaldıraçta yaklaşık likidasyon mesafesine (~%${PA.num(100 / lev, 1)}) çok yakın ya da ötesinde; stop çalışmadan likide olabilirsin.`);
  const p = await Promise.race([K.price(c0).catch(() => null), sleep(1500).then(() => null)]);
  if (p?.ch != null && ((long && p.ch >= 8) || (!long && p.ch <= -8))) w.push(`${c0} son 24 saatte ${pc(p.ch)} hareket etti; hareketin peşinden geç giriyor olabilirsin.`);
  const eq = +A?.eq || 0; if (eq > 0) { const sd = P.filter(x => (x.szi > 0) === long).reduce((s, x) => s + Math.abs(x.szi) * (x.entry || 0), 0) + u; if (sd / eq >= 3) w.push(`Bu emirle ${long ? "long" : "short"} yönündeki toplam büyüklüğün hesabının ${PA.num(sd / eq, 1)} katı olur.`); }
  if (P.length >= 4 && !same) w.push(`Zaten ${P.length} açık pozisyonun var.`);
  const T = await getTr(10 * 60e3, 2500); if (T?.length) { const now = Date.now(), d0 = new Date(); d0.setUTCHours(0, 0, 0, 0); const today = T.filter(x => x.t1 >= +d0), last = T[T.length - 1];
    if (last && last.net < 0 && now - last.t1 < 30 * 60e3) w.push(`Son işlemin ${Math.max(1, Math.round((now - last.t1) / 60e3))} dk önce zararla (${usd(last.net)}) kapandı; zararı hemen çıkarmaya çalışan işlemler çoğu zaman kötü biter.`);
    if (today.length >= 3) w.push(`Bugün ${today.length + 1}. işlemin olacak; kapananların ${today.filter(x => x.net <= 0).length} tanesi zarardı (bugün net ${sg(sum(today))}).`);
    const h = M.hab || habits(T), cs = h.coin.find(x => x.k === c0), b = h.blk.find(x => +x.k === Math.floor(new Date().getUTCHours() / 4)), s = h.side.find(x => x.k === (long ? "long" : "short"));
    if (cs && cs.n >= 4 && cs.wr < 35 && cs.net < 0) w.push(`${c0} son 90 günde sana iyi gelmedi: ${cs.n} işlem, %${n0(cs.wr)} kazanç, net ${usd(cs.net)}.`);
    if (b && b.n >= 5 && b.wr < 35 && b.net < 0) w.push(`Bu saatlerde (UTC ${BLK[b.k]}) açtığın işlemler çoğunlukla zarar etti: ${b.n} işlem, %${n0(b.wr)} kazanç, net ${usd(b.net)}.`);
    if (s && s.n >= 6 && s.wr < 30 && s.net < 0) w.push(`${long ? "Long" : "Short"} işlemlerin son 90 günde zayıf: ${s.n} işlem, %${n0(s.wr)} kazanç, net ${usd(s.net)}.`); }
  } catch { } return w.slice(0, 5); }
PA.cyraPre = pre;
const qtCfg = () => { try { return JSON.parse(localStorage.getItem("pa-qt") || "{}") || {}; } catch { return {}; } };

/* ================= 3) HAFTALIK KARNE ================= */
const metricEnd = () => { const d = new Date(); d.setUTCHours(12, 0, 0, 0); let add = (3 - d.getUTCDay() + 7) % 7; if (add === 0 && Date.now() >= +d) add = 7; return +d + add * 864e5; };
const hasMetric = () => !!(PA.S?.metric || (PA.S?.airdrops || []).some(a => a.id === "metric"));
async function weekly() { const out = [], now = Date.now(); const T = PA.hlAcct?.userOf?.() ? await getTr(5 * 60e3, 15000) : null;
  if (T) { const W = T.filter(x => x.t1 >= now - 7 * 864e5), P = T.filter(x => x.t1 >= now - 14 * 864e5 && x.t1 < now - 7 * 864e5);
    if (W.length) { const best = [...W].sort((a, b) => b.net - a.net)[0], worst = [...W].sort((a, b) => a.net - b.net)[0], fee = W.reduce((s, x) => s + Math.abs(x.fee || 0), 0), fund = W.reduce((s, x) => s + (x.fsum || 0), 0);
      out.push(`<b>İşlemler</b>: ${W.length} kapanan işlem, %${n0(wr(W))} kazanç, net <b>${sg(sum(W))}</b>${P.length ? ` (önceki hafta ${sg(sum(P))})` : ""}.`);
      out.push(`<b>Giden para</b>: ücret ${usd(fee)}, fonlama ${fund >= 0 ? "alınan " + usd(fund) : "ödenen " + usd(-fund)}.`);
      out.push(`<b>En iyi</b>: ${esc(best.coin.split(":").pop())} ${sg(best.net)} · <b>en kötü</b>: ${esc(worst.coin.split(":").pop())} ${sg(worst.net)}.`);
      const hl = habLines(habits(W.length >= 5 ? W : T)); if (hl.length) out.push(`<b>Bu hafta senden öğrendiğim</b>: ${hl.find(x => /yaram|daha uzun|büyük\.|ara vermek|Az işlem/.test(x)) || hl[0]}`);
    } else out.push("<b>İşlemler</b>: bu hafta kapanan işlem yok.");
  } else out.push(`<span class="sub">Hyperliquid hesabı bağlı olmadığı için işlem özetini çıkaramadım.</span>`);
  try { const R = PA.cyraPlus?.risk?.(); if (R?.uyarilar?.length) out.push(`<b>Şu anki risk</b>: ${esc(R.uyarilar.slice(0, 2).join(" "))}`); } catch { }
  if (hasMetric()) { const e = metricEnd(), h = (e - now) / 36e5; out.push(`<b>Metric</b>: bu haftanın puan dönemi ${h < 24 ? Math.round(h) + " saat" : Math.round(h / 24) + " gün"} sonra bitiyor (Çarşamba 12:00 UTC). ${chip("Puanlarım", "puanlarım")}`); }
  const ev = (PA.M?.intel?.events || []).filter(e => { const t = Date.parse(e.date + "T00:00:00Z"); return t >= now - 864e5 && t < now + 7 * 864e5; }).slice(0, 4);
  if (ev.length) out.push(`<b>Önümüzdeki hafta</b>: ${ev.map(e => esc(String(e.date).slice(5).split("-").reverse().join(".")) + " " + esc(String(e.title).split(/;\s*/)[0].slice(0, 90))).join(" · ")}`);
  if (st.plans.length || (st.alerts || []).length) out.push(`<b>Bekleyenler</b>: ${st.plans.length} plan, ${(st.alerts || []).length} fiyat alarmı. ${st.plans.length ? chip("Planlarım", "planlarım") : ""}`);
  return `Haftalık karnen${nm()}:<br>• ${out.join("<br>• ")}`; }

/* ================= 5) PLAN TAKİBİ ================= */
const PLANRX = /(gelirse|gelince|duserse|dusunce|inerse|inince|cikarsa|cikinca|gecerse|gecince|olursa|olunca|ulasirsa|kirarsa|kirinca|gorursek|gorurse)/;
const INTENT = /(alacagim|alirim|alicam|alcam|eklerim|ekleyecegim|ekleme yap|satacagim|satarim|saticam|kapatirim|kapatacagim|kar alirim|kar alacagim|short acarim|short acacagim|long acarim|long acacagim|girerim|girecegim|cikarim|cikacagim|azaltirim|azaltacagim|toplarim|toplayacagim|stop koy|dusunuyorum|planliyorum)/;
async function addPlan(coin, px, note, dir) { coin = String(coin || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); px = +px; if (!coin || !isFinite(px) || px <= 0) return { hata: "coin ya da fiyat eksik" };
  const p = await K.price(coin).catch(() => null); if (!p) return { hata: coin + " için canlı fiyat bulunamadı" };
  const op = dir === ">" || dir === "<" ? dir : px >= p.px ? ">" : "<"; st.plans.push({ id: Date.now().toString(36), coin, op, px, note: String(note || "").replace(/\s+/g, " ").trim().slice(0, 140), at: Date.now(), px0: p.px }); st.plans = st.plans.slice(-20); K.save();
  return { tamam: true, coin, fiyat: px, kosul: op === ">" ? "üstüne çıkınca" : "altına inince", simdi: p.px, uzaklikYuzde: (px / p.px - 1) * 100 }; }
const planList = () => st.plans.length ? `Planların${nm()}:<br>` + st.plans.map((a, i) => `${i + 1}. <b>${esc(a.coin)}</b> $${fP(a.px)} ${a.op === ">" ? "üstü" : "altı"}: <i>${esc(a.note || "not yok")}</i> ${K.act("Sil", "pdel:" + a.id)}`).join("<br>") + `<br><span class="sub">Fiyat oraya gelince planını ve o anki koşulları hatırlatırım (uygulama açıkken). Emir vermem.</span>` : `Kayıtlı planın yok${nm()}. Örnek: <i>btc 85 bine gelirse alacağım</i>.`;
K.ACTS.pdel = v => { st.plans = st.plans.filter(a => a.id !== v); K.save(); K.add("a", `Planı sildim. ${st.plans.length ? st.plans.length + " plan kaldı." : ""}`); };
async function conditions(coin) { const o = []; try { const p = await K.price(coin).catch(() => null); if (p?.ch != null) o.push(`24 saatte ${pc(p.ch)}`);
    try { await Promise.race([X.loadFund?.([""]), sleep(1200)]); } catch { } const r = X.fundRate?.(coin); if (r != null && isFinite(r)) o.push(`fonlama yıllık ${r >= 0 ? "+" : "−"}%${n0(Math.abs(r) * 24 * 365 * 100)} (${r >= 0 ? "long öder" : "short öder"})`);
    const fg = +PA.M?.fng?.[0]?.value; if (isFinite(fg) && fg > 0) o.push(`korku endeksi ${n0(fg)}`);
    const sc = +PA.M?.intel?.stance?.score; if (isFinite(sc)) o.push(`günlük görüş ${sc > 0.15 ? "olumlu" : sc < -0.15 ? "olumsuz" : "nötr"}`);
    const nw = (PA.sd?.items || []).filter(x => (x.assets || []).some(a => String(a.s || a.k || "").toUpperCase() === coin)).sort((a, b) => (b.t || 0) - (a.t || 0))[0]; if (nw) o.push(`son haber: “${esc(PA.trT ? PA.trT(nw.title, 90) : String(nw.title).slice(0, 90))}”`); } catch { } return o; }
let plBusy = false;
setInterval(async () => { if (plBusy || !st.plans.length || (document.hidden && st.bg === false)) return; plBusy = true;
  try { for (const coin of [...new Set(st.plans.map(a => a.coin))]) { const p = await K.price(coin).catch(() => null); if (!p) continue;
      for (const a of st.plans.filter(x => x.coin === coin)) { if (!((a.op === ">" && p.px >= a.px) || (a.op === "<" && p.px <= a.px))) continue;
        st.plans = st.plans.filter(x => x.id !== a.id); K.save(); const cd = await conditions(coin);
        tell("plan-" + a.id, `${coin} plan seviyene geldi`, `📌 <b>Planın vardı</b>${nm()}: <i>${esc(a.note || coin + " $" + fP(a.px))}</i><br>${esc(coin)} şimdi <b>$${fP(p.px)}</b> (${Math.max(1, Math.round((Date.now() - a.at) / 864e5))} gün önce not almıştım). Şu anki koşullar: ${cd.join(" · ") || "ek veri yok"}.<br><span class="sub">Karar senin; ben emir vermem. İstersen önce kontrol edeyim:</span> ${chip(coin + " kontrol", coin.toLowerCase() + " long kontrol")} ${K.act("Grafiği aç", "asset:" + coin)}`, `${coin} $${fP(p.px)}: plan seviyesi`, 0);
        try { if (PA.cyraAudioOk?.() && st.voice !== "kapali" && !document.hidden) PA.cyraSay?.([{ t: `${coin} plan seviyene geldi. Şu an ${fP(p.px)} dolar.`, p: false }]); } catch { } } } } catch { } plBusy = false; }, 30e3);

/* ================= HABER ALARMI (konuya göre, kalıcı: silinene kadar her yeni haberde öter) ================= */
const NAL = { hyperliquid: ["hyperliquid", "hype"], hype: ["hyperliquid", "hype"], variational: ["variational"], var: ["variational"], metric: ["metric"], lighter: ["lighter"], bitcoin: ["bitcoin", "btc"], btc: ["bitcoin", "btc"], ethereum: ["ethereum", "eth", "ether"], eth: ["ethereum", "eth", "ether"],
  solana: ["solana", "sol"], sol: ["solana", "sol"], fed: ["fed", "powell", "fomc"], faiz: ["faiz", "fed", "rate cut", "rate hike"], etf: ["etf"], trump: ["trump"], sec: ["sec"], binance: ["binance"], ripple: ["ripple", "xrp"], xrp: ["ripple", "xrp"], altin: ["altin", "gold"], kuantum: ["kuantum", "quantum"], bist: ["bist", "borsa istanbul"] };
const kwOf = t => NAL[t] || [t];
const hasW = (txt, w) => w.length <= 4 ? new RegExp("(^|[^a-z0-9])" + w.replace(/[^a-z0-9 ]/g, "") + "([^a-z0-9]|$)").test(txt) : txt.includes(w);
const newsPool = () => [...(PA.sd?.items || []), ...(PA.mtNews?.items || []).map(y => ({ ...y, mt: 1 }))].filter(x => x?.title).map(x => ({ ...x, tm: x.t > 1e12 ? +x.t : (+x.t || 0) * 1000 }));
const addNewsAlert = topic => { const t = norm(String(topic || "")).replace(/\b(ile ilgili|hakkinda|icin|yeni|bir|onemli|herhangi)\b/g, " ").replace(/\s+/g, " ").trim().slice(0, 30); if (t.length < 2) return { hata: "konu yok" };
  if (!st.nalerts.some(a => a.topic === t)) st.nalerts.push({ id: Date.now().toString(36), topic: t, at: Date.now() }); st.nalerts = st.nalerts.slice(-15); K.save(); return { tamam: true, konu: t, not: "Uygulama açıkken haber akışı ~2 dakikada bir denetlenir; silinene kadar her yeni haberde haber verir." }; };
const nalList = () => st.nalerts.length ? `Haber alarmların${nm()}:<br>` + st.nalerts.map((a, i) => `${i + 1}. <b>${esc(a.topic)}</b> haberi çıkınca ${K.act("Sil", "ndel:" + a.id)}`).join("<br>") : `Haber alarmın yok${nm()}. Örnek: <i>hyperliquid haberi çıkınca haber ver</i>.`;
K.ACTS.ndel = v => { st.nalerts = st.nalerts.filter(a => a.id !== v); K.save(); K.add("a", "Haber alarmını sildim."); };
function newsCheck() { if (!st.nalerts.length) return; const now = Date.now(), P = newsPool(); let fired = 0;
  for (const a of st.nalerts) { const kw = kwOf(a.topic); for (const x of P) { if (fired >= 2) return; if (x.tm < a.at - 5 * 60e3 || now - x.tm > 6 * 36e5) continue; const h = norm(x.title + " " + String(x.desc || "").replace(/<[^>]+>/g, " ").slice(0, 300) + (x.mt ? " metric" : ""));
      if (!kw.some(w => hasW(h, w))) continue; const k = "na:" + norm(x.title).slice(0, 50); if (st.evSeen[k]) continue; st.evSeen[k] = now; K.save(); fired++; const tt = PA.trT ? PA.trT(x.title, 160) : x.title;
      tell("na-" + norm(x.title).slice(0, 24), `${a.topic} haberi`, `📰 <b>${esc(a.topic)} haberi çıktı</b>${nm()}: ${esc(tt)}${x.src ? ` <span class="sub">(${esc(String(x.src).slice(0, 30))})</span>` : ""} ${chip("Oku", a.topic + " haberlerini oku")} ${K.act("Bu alarmı sil", "ndel:" + a.id)}`, String(tt).slice(0, 110), 0);
      try { if (PA.cyraAudioOk?.() && st.voice !== "kapali" && !document.hidden) PA.cyraSay?.([{ t: `${a.topic} haberi çıktı: ${tt}`, p: false }]); } catch { } } } }
setInterval(() => { if (!document.hidden || st.bg !== false) try { newsCheck(); } catch { } }, 60e3);

/* ================= 4) OLAY ALARMLARI ================= */
const myCoins = () => { const s = new Set(); try { (PA.watch?.list?.("crypto") || []).forEach(c => s.add(String(c).toUpperCase())); } catch { } (PA.hlAcct?.st?.positions || []).forEach(p => s.add(p.coin.split(":").pop())); return s; };
async function evCheck() { if (document.hidden && st.bg === false) return; const now = Date.now();
  try { const P = PA.hlAcct?.st?.positions || []; if ((st.ev.fund && P.length) || st.falerts.length) { try { await Promise.race([X.loadFund?.([...new Set(P.map(p => p.coin.includes(":") ? p.coin.split(":")[0] : "").concat(""))]), sleep(2500)]); } catch { }
      if (st.ev.fund) for (const p of P) { const r = X.fundRate?.(p.coin); if (r == null || !isFinite(r)) continue; const long = p.szi > 0, yr = Math.abs(r) * 24 * 365 * 100, c0 = p.coin.split(":").pop();
        if ((long ? r > 0 : r < 0) && yr >= 50 && once("f:" + c0, 12)) tell("fon-" + c0, `${c0} fonlaması yükseldi`, `💸 <b>Fonlama uyarısı</b>${nm()}: ${esc(c0)} ${long ? "long" : "short"} pozisyonunda fonlama aleyhine yıllık ~%${n0(yr)} oldu (günde ~${usd(Math.abs(p.szi) * (p.entry || 0) * Math.abs(r) * 24)}).`, "Fonlama aleyhine yükseldi"); }
      for (const a of [...st.falerts]) { const r = X.fundRate?.(a.coin); if (r == null || !isFinite(r)) continue; const yr = Math.abs(r) * 24 * 365 * 100; if (yr < a.thr) continue; st.falerts = st.falerts.filter(x => x.id !== a.id); K.save();
        tell("fal-" + a.id, `${a.coin} fonlama alarmı`, `🔔 <b>Fonlama alarmı</b>${nm()}: ${esc(a.coin)} fonlaması yıllık ${r >= 0 ? "+" : "−"}%${n0(yr)} oldu (eşiğin %${n0(a.thr)}); ${r >= 0 ? "long'lar short'lara ödüyor" : "short'lar long'lara ödüyor"}.`, "Fonlama eşiği geçildi", 0); } } } catch { }
  try { if (st.ev.fng) { const v = +PA.M?.fng?.[0]?.value; if (isFinite(v) && v > 0 && (v <= 20 || v >= 80) && once("fng:" + new Date().toISOString().slice(0, 10) + (v <= 20 ? "k" : "a"), 24))
      tell("fng", "Korku endeksi aşırı bölgede", `🌡 <b>Korku & Açgözlülük ${n0(v)}</b>${nm()}: ${v <= 20 ? "aşırı korku. Tarihsel olarak panik satışlarının yoğunlaştığı bölge; aceleyle satmadan önce planına bak." : "aşırı açgözlülük. Herkesin iyimser olduğu yerde risk artar; kaldıraç ve stoplarını gözden geçir."} ${chip("Risk taraması", "risk taraması")}`, "Korku endeksi " + n0(v)); } } catch { }
  try { if (st.ev.news) { const C = myCoins(); if (C.size) { const it = (PA.sd?.items || []).find(x => { const t = x.t > 1e12 ? x.t : (+x.t || 0) * 1000; return (x.imp || 0) >= 5 && now - t < 2 * 36e5 && (x.assets || []).some(a => C.has(String(a.s || a.k || "").toUpperCase())) && !st.evSeen["n:" + norm(x.title).slice(0, 50)]; });
        if (it && once("n:" + norm(it.title).slice(0, 50), 72)) { const c = (it.assets || []).map(a => String(a.s || a.k || "").toUpperCase()).find(s => C.has(s)); const tt = PA.trT ? PA.trT(it.title, 140) : it.title;
          tell("hab-" + norm(it.title).slice(0, 20), `${c} haberi`, `📰 <b>Takip ettiğin ${esc(c)} için haber</b>${nm()}: ${esc(tt)} ${PA.tonePill ? PA.tonePill(PA.newsTone?.(it.title, it.desc)) || "" : ""} ${chip("Haberi oku", c.toLowerCase() + " haberlerini oku")}`, String(tt).slice(0, 100)); } } } } catch { }
  try { if (st.ev.metric && hasMetric()) { const e = metricEnd(), h = (e - now) / 36e5; if (h > 0 && h <= 6 && once("mt:" + new Date(e).toISOString().slice(0, 10), 30))
      tell("metric", "Metric haftası bitiyor", `⏳ <b>Metric</b>${nm()}: bu haftanın puan dönemi ${h < 1 ? Math.round(h * 60) + " dakika" : PA.num(h, 1) + " saat"} sonra bitiyor (Çarşamba 12:00 UTC). Hedefine göre durumuna bakalım mı? ${chip("Puanlarım", "puanlarım")}`, "Puan dönemi bitmek üzere"); } } catch { }
  /* haftalık karne: Pazar 08:00'den (cihaz saati) sonra, o hafta bir kez */
  try { if (st.wkOn !== false) { const d = new Date(); d.setHours(8, 0, 0, 0); d.setDate(d.getDate() - d.getDay()); if (+d > now) d.setDate(d.getDate() - 7); const key = dayKey(+d);
      if (st.wk !== key && now - +d < 3 * 864e5) { st.wk = key; K.save(); if (now - (st.prof.first || now) > 2 * 864e5) tell("hafta-" + key, "Haftalık karnen hazır", `🗓 Haftalık karnen hazır${nm()}: işlemlerin, giden ücretler, alışkanlıkların ve önümüzdeki hafta. ${chip("Haftalık karne", "haftalık karne")}`, "Haftanın özeti hazır"); } } } catch { }
}
setTimeout(evCheck, 25e3); setInterval(evCheck, 120e3);
setTimeout(() => { if (PA.hlAcct?.userOf?.() && st.pre !== false) getTr(10 * 60e3, 0); }, 20e3);

/* ================= 6) PROFİL, DÜNDEN DEVAM, "HER ZAMANKİ" ================= */
const CATS = [["brif", /^(brifing|bulten|neler oldu|durum raporu|gunluk ozet)/, "brifing", "Brifing"], ["haber", /(haber|son dakika)/, "son dakika haberlerini oku", "Haberler"], ["poz", /(pozisyon)/, "pozisyonlarım", "Pozisyonlarım"], ["pf", /(portfoy|varliklarim|bakiye)/, "portföyüm", "Portföyüm"],
  ["puan", /(puan|metric)/, "puanlarım", "Puanlarım"], ["risk", /(risk)/, "risk taraması", "Risk taraması"], ["gunluk", /(islem gunlugu|islem gecmisi|karne|aliskanlik)/, "haftalık karne", "Haftalık karne"]];
const bkt = () => Math.floor(new Date().getHours() / 6);
const SKIP = /^(merhaba|selam|hey|gunaydin|iyi geceler|iyi aksamlar|tesekkur|sag ol|tamam|evet|hayir|ok|dur|sus|her zamanki|rutin)/;
const MOODN = /(uzgun|moralim bozuk|moral bozuk|stres|gergin|yorgun|kotu hissed|battim|zarar ettim|sinirli|bunaldim|korkuyorum|canim sikkin|uyuyamadim|cok kotu)/, MOODP = /(mutluyum|harika|super|kazandim|kar ettim|keyfim yerinde|cok iyiyim|sevindim|keyifliyim|bomba gibi)/;
const FACT = /^(benim\s+)?(hedefim|amacim|meslegim|isim|yasim|dogum gunum|burcum|memleketim|takimim|en sevdigim\s+\S+(\s+\S+)?|favori\s+\S+(\s+\S+)?)\s+\S.{1,90}$|^ben\s+.{3,90}(yim|yum|iyim|uyum|seviyorum|sevmiyorum|sevmem|calisiyorum|yasiyorum|oturuyorum|tutuyorum|ogrenciyim|emekliyim|evliyim|bekarim)$/;
function record(q, n) { try { const now = Date.now(), dk = dayKey(), P = st.prof;
    if (!st.days[dk]) { st.days[dk] = { q: [], coins: {}, t: now }; P.nDays = (P.nDays || 0) + 1; const ks = Object.keys(st.days).sort((a, b) => st.days[a].t - st.days[b].t); while (ks.length > 5) delete st.days[ks.shift()]; }
    P.lastAt = now; const D = st.days[dk];
    if (MOODN.test(n)) P.mood.push({ d: dk, m: -1 }); else if (MOODP.test(n)) P.mood.push({ d: dk, m: 1 }); P.mood = P.mood.slice(-30);
    if (st.autoMem !== false && q.length < 140 && !/\?/.test(q) && FACT.test(n) && !/(fiyat|long|short|al |sat |alarm|haber)/.test(n)) { st.mem = Array.isArray(st.mem) ? st.mem : []; const t = q.replace(/\s+/g, " ").trim(); if (!st.mem.some(m => norm(m.t) === norm(t))) { st.mem.push({ t, at: now, auto: 1 }); st.mem = st.mem.slice(-300); } }
    if (n.length < 4 || SKIP.test(n)) { K.save(); return; }
    const cs = coinsIn(n); for (const c of cs) { P.coins[c] = (P.coins[c] || 0) + 1; if (!D.coins[c]) { D.coins[c] = 0; K.price(c).then(p => { if (p) { D.coins[c] = p.px; K.save(); } }).catch(() => { }); } }
    let cat = CATS.find(x => x[1].test(n))?.[0]; if (!cat && cs.length === 1 && /(fiyat|kac|ne kadar|ne oldu|nasil)/.test(n)) cat = "px:" + cs[0];
    if (cat) { const e = P.c[cat] = P.c[cat] || { n: 0, h: [0, 0, 0, 0] }; e.n++; e.h[bkt()]++; e.last = now; }
    if (D.q.length < 12 && !D.q.includes(q.slice(0, 70))) D.q.push(q.slice(0, 70)); K.save(); } catch { } }
const usual = () => { const b = bkt(); return Object.entries(st.prof.c).filter(([, e]) => e.n >= 3).map(([k, e]) => ({ k, w: e.n + 3 * (e.h[b] || 0) })).sort((x, y) => y.w - x.w).slice(0, 3)
  .map(x => x.k.startsWith("px:") ? { q: x.k.slice(3).toLowerCase() + " fiyatı", l: x.k.slice(3) + " fiyatı" } : (c => ({ q: c[2], l: c[3] }))(CATS.find(c => c[0] === x.k))); };
const lastDay = () => { const today = dayKey(); return Object.entries(st.days).filter(([k]) => k !== today).sort((a, b) => b[1].t - a[1].t)[0] || null; };
async function recap(full) { const L = lastDay(); if (!L) return full ? `Daha önce kayıtlı bir konuşmamız yok${nm()}; bugünden itibaren aklımda tutacağım.` : ""; const [, D] = L, gun = Math.max(1, Math.round((Date.now() - D.t) / 864e5)), parts = [];
  const cs = Object.keys(D.coins).slice(0, 4); if (cs.length) { const a = []; for (const c of cs) { const p = await K.price(c).catch(() => null); a.push(p && D.coins[c] ? `${esc(c)} (o zamandan beri ${pc((p.px / D.coins[c] - 1) * 100)}, şimdi $${fP(p.px)})` : esc(c)); } parts.push("konuştuklarımız: " + a.join(", ")); }
  const qs = D.q.filter(x => !coinsIn(norm(x)).length || x.length > 25).slice(-3); if (qs.length) parts.push("sorduğun: " + qs.map(x => "“" + esc(x) + "”").join(", "));
  try { const R = (PA.hlAcct?.st?.positions || []).length ? PA.cyraPlus?.risk?.() : null; if (R?.uyarilar?.length) parts.push("bugün dikkat: " + esc(R.uyarilar[0])); } catch { }
  const md = st.prof.mood.at(-1); const mood = md && md.d !== dayKey() && Date.now() - D.t < 3 * 864e5 ? (md.m < 0 ? " Geçen sefer biraz gergindin; bugün daha iyi misin?" : " Geçen sefer keyfin yerindeydi; umarım öyle sürüyordur.") : "";
  if (!parts.length && !mood) return full ? `Geçen sefer kısa konuşmuştuk${nm()}; kayda değer bir şey not etmemişim.` : "";
  return `${gun <= 1 ? "Dün" : gun + " gün önce"} ${parts.join(" · ")}.${mood}`; }
let greetAt = 0;
K.OPENF.push(() => setTimeout(async () => { try { if (st.cont === false || (st.askName && !st.name) || Date.now() - greetAt < 6 * 36e5) return; greetAt = Date.now(); const P = st.prof, today = dayKey(), bits = [];
    const gap = P.lastAt ? (Date.now() - P.lastAt) / 864e5 : 0; if (gap >= 2) { bits.push(`${Math.floor(gap)} gündür yoktun${nm()}, seni özledim.`); st.self = Array.isArray(st.self) ? st.self : []; st.self.push({ t: `${new Date().toISOString().slice(0, 10)}: ${Math.floor(gap)} gün aradan sonra yeniden konuştuk; gelmesine sevindim.`, at: Date.now() }); st.self = st.self.slice(-30); }
    if (st.contDay !== today) { st.contDay = today; const r = await recap(false); if (r) bits.push(r); }
    const U = st.mornDue === today ? [] : usual(); if (U.length) bits.push(`Bu saatlerde genelde şunlara bakıyorsun: ${U.map(x => chip(x.l, x.q)).join(" ")} ${U.length > 1 ? chip("Hepsini getir", "her zamanki") : ""}`);
    P.lastAt = Date.now(); K.save(); if (bits.length) K.add("a", bits.join("<br>")); } catch { } }, 1400));
async function knowMe() { const P = st.prof, o = []; const days = Math.max(1, Math.round((Date.now() - (P.first || Date.now())) / 864e5));
  o.push(`${days} gündür tanışıyoruz, ${P.nDays || 1} farklı gün konuştuk.`);
  const fc = Object.entries(P.coins).sort((a, b) => b[1] - a[1]).slice(0, 4); if (fc.length) o.push(`En çok sorduğun coinler: ${fc.map(([c, n]) => esc(c) + " (" + n + ")").join(", ")}.`);
  const U = Object.entries(P.c).sort((a, b) => b[1].n - a[1].n).slice(0, 4).map(([k, e]) => (k.startsWith("px:") ? k.slice(3) + " fiyatı" : CATS.find(c => c[0] === k)?.[3] || k) + " (" + e.n + ")"); if (U.length) o.push(`En sık istediklerin: ${esc(U.join(", "))}.`);
  const hb = [0, 0, 0, 0]; Object.values(P.c).forEach(e => e.h.forEach((v, i) => hb[i] += v)); const top = hb.indexOf(Math.max(...hb)); if (Math.max(...hb) >= 3) o.push(`Benimle en çok ${["gece (00–06)", "sabah (06–12)", "öğleden sonra (12–18)", "akşam (18–24)"][top]} konuşuyorsun.`);
  const ms = P.mood.slice(-6); if (ms.length >= 2) { const s = ms.reduce((a, x) => a + x.m, 0); o.push(`Son zamanlarda ruh halin: ${s > 0 ? "çoğunlukla keyifli" : s < 0 ? "biraz gergin; yanındayım" : "inişli çıkışlı"}.`); }
  if (PA.hlAcct?.userOf?.()) { const T = await getTr(15 * 60e3, 6000); const hl = T && T.length >= 5 ? habLines(M.hab || habits(T)) : []; if (hl.length) o.push("İşlem tarzın: " + hl.slice(0, 2).join(" ")); }
  const mem = Array.isArray(st.mem) ? st.mem : []; if (mem.length) o.push(`Hafızamda senin hakkında ${mem.length} not var: ${mem.slice(-5).map(m => "“" + esc(String(m.t).slice(0, 70)) + "”").join(", ")}${mem.length > 5 ? "…" : ""}`);
  if (st.plans.length) o.push(`${st.plans.length} planını takip ediyorum.`);
  const W = PA.cyraMem?.MD?.who || []; if (W.length) o.push(`Huyun ve tarzın hakkında fark ettiklerim: ${W.slice(0, 6).map(w => esc(w.t)).join("; ")}.`);
  const GR = PA.cyraMem?.MD?.grow || []; if (GR.length) o.push(`Ben de değişiyorum: <i>${esc(GR[GR.length - 1].t)}</i>`);
  const KB = PA.cyraMem?.MD?.kb || []; if (KB.length) o.push(`Bilgi defterimde ${KB.length} kalıcı bilgi var (Claude olmadan da yanıtlayabildiklerim; “bilgi defterim” de).`);
  return `Seni şöyle tanıyorum${nm()}:<br>• ${o.join("<br>• ")}<br><span class="sub">Hepsi yalnızca bu cihazda duruyor. Konuştukça ve işlem yaptıkça daha iyi tanıyacağım.</span> ${chip("Alışkanlıklarım", "alışkanlıklarım")} ${chip("Ne hatırlıyorsun", "ne hatırlıyorsun")}`; }

/* ================= 7) TERİM AÇIKLAMA ================= */
const GL = [
  [["mvrv"], "MVRV = piyasa değeri ÷ gerçekleşmiş değer (coinlerin son hareket ettiği fiyatların toplamı). Ortalama yatırımcının kârda mı zararda mı olduğunu gösterir. 1'in altı: ortalama yatırımcı zararda, tarihsel dip bölgesi. 3,5 üstü: tarihsel tepe bölgesi."],
  [["sth-mvrv", "sth mvrv", "kisa vadeli mvrv"], "STH-MVRV, son ~155 günde alanların (kısa vadeli) ortalama kâr/zararı. 1'in altı: yeni alanlar zararda, satış baskısı ya da dip yapımı. 1'in üstüne dönüş çoğu zaman toparlanma işareti."],
  [["sopr"], "SOPR = harcanan coinlerin satış fiyatı ÷ alış fiyatı. 1'in üstü: insanlar kârla satıyor. 1'in altı: zararına satıyor (teslimiyet). Boğada 1 seviyesi destek gibi çalışır."],
  [["nupl"], "NUPL = ağdaki gerçekleşmemiş net kâr/zararın piyasa değerine oranı. 0'ın altı teslimiyet, 0,75 üstü coşku bölgesi."],
  [["gerceklesmis fiyat", "realized price", "gerceklesmis deger"], "Gerçekleşmiş fiyat, tüm coinlerin zincirde son hareket ettiği fiyatların ortalaması; piyasanın ortalama maliyeti. Fiyat bunun altına inerse ortalama yatırımcı zarardadır."],
  [["puell"], "Puell katsayısı = madencilerin günlük geliri ÷ 365 günlük ortalaması. 0,5 altı: madenciler sıkışık, tarihsel dip bölgesi. 4 üstü: tepe bölgesi."],
  [["mayer"], "Mayer katsayısı = fiyat ÷ 200 günlük ortalama. 1'in altı ucuz bölge, 2,4 üstü tarihsel olarak aşırı ısınma."],
  [["200h", "200 haftalik", "200w"], "200 haftalık ortalama, Bitcoin'in uzun vadeli tabanı sayılır; fiyat tarihte çok az bunun altında kaldı. Fiyat ÷ 200H oranı 1'e yaklaştıkça uzun vadeli alım bölgesi."],
  [["fonlama", "funding"], "Fonlama, sürekli vadeli (perp) fiyatı spot fiyata yakın tutan ödemedir. Pozitifse long'lar short'lara öder (piyasa long ağırlıklı), negatifse tersi. Hyperliquid'de saatte bir ödenir; yıllık %11 civarı normal sayılır."],
  [["oi", "acik pozisyon", "open interest", "acik faiz"], "OI (açık pozisyon), kapanmamış vadeli sözleşmelerin toplam büyüklüğü. Fiyat yükselirken OI artıyorsa hareketi yeni para destekliyor; fiyat düşerken OI artıyorsa short birikiyor. Çok yüksek OI = sert likidasyon riski."],
  [["likidasyon", "likide"], "Likidasyon, teminatın pozisyonu taşımaya yetmediği fiyatta borsanın pozisyonu zorla kapatması. Kaldıraç arttıkça likidasyon fiyatı girişe yaklaşır (kabaca %100 ÷ kaldıraç)."],
  [["kaldirac", "leverage"], "Kaldıraç, teminatının kaç katı büyüklükte pozisyon açtığın. 5x'te fiyat %1 oynarsa teminatın %5 oynar. Risk büyüklükten gelir; kaldıraç yalnızca gereken teminatı belirler."],
  [["r:r", "rr", "risk odul", "risk/odul"], "R:R (risk/ödül), stop olursa kaybın ile hedef olursa kazancın oranı. 1:3 demek 1 riske karşı 3 kazanç; bu oranda işlemlerin yalnızca %25'inden fazlası tutsa kârda kalırsın."],
  [["atr"], "ATR, fiyatın ortalama günlük (ya da mumluk) oynama aralığı. Stop mesafesini oynaklığa göre ayarlamak için kullanılır: 3 ATR stop, normal gürültüde vurulmayacak kadar uzak demek."],
  [["adx"], "ADX trendin gücünü ölçer (yönünü değil). 20'nin altı yatay piyasa, 25 üstü belirgin trend."],
  [["rsi"], "RSI, son yükselişlerin son düşüşlere göre gücü (0–100). 30 altı aşırı satım, 70 üstü aşırı alım; güçlü trendde uzun süre uçta kalabilir."],
  [["ema", "sma", "hareketli ortalama"], "Hareketli ortalama, son N mumun ortalama fiyatı. EMA yeni fiyatlara daha çok ağırlık verir. Fiyat ortalamanın üstündeyse trend yukarı sayılır; EMA20 kısa, EMA200 uzun vade."],
  [["macd"], "MACD, iki hareketli ortalamanın farkı. Sinyal çizgisini yukarı keserse ivme artıyor, aşağı keserse zayıflıyor demek."],
  [["bollinger"], "Bollinger bantları, ortalamanın 2 standart sapma üstü ve altı. Bantlar daralırsa sert hareket yakın; fiyat bant dışına taşarsa aşırı uzamış sayılır."],
  [["dominans", "btc.d", "hakimiyet"], "Dominans, bir coinin toplam kripto piyasa değerindeki payı. BTC.D yükseliyorsa para altcoinlerden Bitcoin'e kaçıyor; düşüyorsa altcoin sezonu ihtimali artar. USDT.D yükselişi nakde kaçış demek."],
  [["total2", "total3", "total"], "TOTAL tüm kripto piyasa değeri; TOTAL2 Bitcoin hariç, TOTAL3 Bitcoin ve Ethereum hariç. Altcoinlerin genel gücünü gösterir."],
  [["korku", "fng", "f&g", "acgozluluk"], "Korku & Açgözlülük endeksi (0–100) piyasa duygusunu ölçer. 25 altı aşırı korku (çoğu zaman fırsat bölgesi), 75 üstü aşırı açgözlülük (risk artar). Zamanlama aracı değil, ortam göstergesi."],
  [["gex", "gamma"], "GEX (gamma etkisi), opsiyon piyasa yapıcılarının korunma işlemlerinin fiyata etkisi. Pozitif gamma: fiyatı sakinleştirir (düşüşte alır, yükselişte satar). Negatif gamma: hareketi büyütür."],
  [["skew"], "Skew, satım (put) ve alım (call) opsiyonlarının fiyat farkı. Put'lar pahalıysa piyasa düşüşe karşı sigorta alıyor (korku); call'lar pahalıysa yükseliş beklentisi."],
  [["iv", "ortuk volatilite", "implied"], "Örtük volatilite (IV), opsiyon fiyatlarının ima ettiği beklenen oynaklık. Yüksek IV: piyasa büyük hareket bekliyor, opsiyon pahalı."],
  [["max pain"], "Max pain, vade sonunda opsiyon alıcılarının toplamda en çok zarar ettiği fiyat. Vade yaklaşırken fiyatın oraya çekildiği sık görülür ama kural değildir."],
  [["tvl"], "TVL, bir protokole ya da zincire kilitlenmiş toplam varlık. Kullanımın ve güvenin kaba ölçüsü; fiyatla birlikte şiştiği için tek başına yeterli değil."],
  [["fdv"], "FDV, tüm tokenlar dolaşımda olsaydı piyasa değeri (fiyat × toplam arz). Piyasa değeri FDV'den çok küçükse ileride açılacak tokenlar satış baskısı yaratabilir."],
  [["f/k", "fk", "pe", "p/e"], "F/K = değerleme ÷ yıllık token sahibine giden gelir. Düşükse gelire göre ucuz. Gelir sürdürülebilir değilse yanıltır."],
  [["geri alim", "buyback", "yakim"], "Geri alım, protokolün geliriyle kendi tokenını piyasadan alması; yakım ise tokenı kalıcı yok etmesi. İkisi de arzı azaltır; etkisi, yıllık geri alımın piyasa değerine oranıyla ölçülür."],
  [["makas", "spread"], "Makas, en iyi alış ile en iyi satış fiyatı arasındaki fark. Geniş makas: likidite az, piyasa emri pahalıya gelir."],
  [["premium", "prim", "coinbase primi", "kore primi"], "Prim, aynı varlığın iki piyasadaki fiyat farkı. Coinbase primi pozitifse ABD'li alıcılar daha istekli; Kore primi yükselirse perakende coşkusu artıyor demek."],
  [["ssr"], "SSR = Bitcoin piyasa değeri ÷ stabil para arzı. Düşük SSR: kenarda bekleyen alım gücü Bitcoin'e göre fazla."],
  [["hashprice", "hash orani", "hashrate"], "Hash oranı ağın toplam madencilik gücü; hashprice ise birim güç başına günlük madenci geliri. Hashprice düşerse zayıf madenciler satışa zorlanabilir."],
  [["twap"], "TWAP, büyük bir emrin belirli süreye eşit parçalar halinde yayılması. Aktif büyük alım TWAP'ı sürekli alım baskısı demek."],
  [["lp", "likidite saglama"], "LP (likidite sağlama), bir havuza iki token koyup işlem ücretinden pay almak. Fiyat aralığının dışına çıkarsa ücret kazanmazsın; fiyat ayrışırsa kalıcı olmayan kayıp oluşur."],
  [["stop", "sl", "zarar durdur"], "Stop (zarar durdur), fiyat aleyhine belirlediğin seviyeye gelince pozisyonu kapatan emir. Stop mesafesi × büyüklük = o işlemde göze aldığın kayıp."],
  [["cvdd", "terminal fiyat", "dengeli fiyat"], "CVDD, dengeli fiyat ve terminal fiyat, zincir verisinden türetilen uzun vadeli taban/tavan modelleri. CVDD tarihsel diplere, terminal fiyat tarihsel tepelere yakın durmuştur."],
  [["basis", "baz"], "Baz, vadeli fiyat ile spot fiyat arasındaki fark. Yüksek pozitif baz: kaldıraçlı iyimserlik; negatif baz: korku."]
];
const glFind = t => { t = t.replace(/['’]\w*$/, "").trim(); if (!t) return null; return GL.find(g => g[0].includes(t)) || (t.length >= 3 ? GL.find(g => g[0].some(a => a.length >= 4 && (t.includes(a) || a.includes(t)))) : null); };
const tabText = () => { try { return (document.getElementById("t-" + K.cur()) || document.querySelector("main") || document.body).innerText || ""; } catch { return ""; } };
const onScreen = g => { const out = []; try { const L = tabText().split("\n").map(x => x.trim()).filter(Boolean); for (let i = 0; i < L.length && out.length < 2; i++) { const n = " " + norm(L[i]) + " "; if (L[i].length > 110) continue;
      if (g[0].some(a => a.length <= 3 ? new RegExp("[^a-z0-9]" + a.replace(/[^a-z0-9]/g, ".") + "[^a-z0-9]").test(n) : n.includes(a))) { let s = L[i]; if (!/\d/.test(s) && L[i + 1] && L[i + 1].length < 40 && /\d/.test(L[i + 1])) s += ": " + L[i + 1]; if (/\d/.test(s) && !out.includes(s)) out.push(s); } } } catch { } return out; };
const explain = g => { const sc = onScreen(g); return `${esc(g[1])}${sc.length ? `<br><span class="sub">Şu an ekranda: ${sc.map(esc).join(" · ")}</span>` : ""}`; };
const screenTerms = () => { const txt = " " + norm(tabText()) + " "; return GL.filter(g => g[0].some(a => a.length <= 3 ? new RegExp("[^a-z0-9]" + a.replace(/[^a-z0-9]/g, ".") + "[^a-z0-9]").test(txt) : txt.includes(a))).slice(0, 7); };

/* ================= KOMUTLAR ================= */
K.HOOKS.unshift(async (q, n) => {
  record(q, n);
  /* her zamanki */
  if (/^(her zamanki|her zamankinden|rutinim|rutin|her zamankiler)/.test(n)) { const U = usual(); if (!U.length) { K.add("a", `Henüz bir rutinin oluşmadı${nm()}; birkaç gün aynı şeyleri sorarsan öğrenirim.`); return true; }
    K.add("a", `Her zamanki${nm()}: ${U.map(x => esc(x.l)).join(", ")}. Getiriyorum.`); for (const x of U) { try { await K.answer(x.q, true); } catch { } } return true; }
  if (/^(beni (ne kadar |iyi )?taniyor musun|beni ne kadar taniyorsun|beni taniyor musun|hakkimda ne(ler)? biliyorsun|beni anlat|ben kimim)/.test(n)) { K.add("a", await knowMe()); return true; }
  if (/^(dun ne konus|en son ne konus|gecen sefer ne konus|nerede kalmistik|dunden devam|ne konusmustuk)/.test(n)) { K.add("a", (await recap(true)) + (nm() && "")); return true; }
  /* alışkanlık + karne */
  if (/(aliskanlik|benden ne ogrendin|hatalarim|islem tarzim|nerede hata yapiyorum|ne zaman kazaniyorum)/.test(n)) { K.add("a", "İşlem geçmişine bakıyorum…"); K.add("a", await habMsg()); return true; }
  if (/^(haftalik karne|haftalik rapor|haftalik ozet|karnem|bu hafta nasildi|haftam nasil|hafta ozeti)/.test(n)) { K.add("a", "Haftayı derliyorum…"); K.add("a", await weekly()); return true; }
  /* işlem öncesi kontrol: "btc long kontrol", "sol short açsam", "eth long mantıklı mı" */
  { const m = n.match(/\b(long|short)\b/), cs = coinsIn(n); if (m && cs.length === 1 && /(kontrol|acsam|acmadan|acayim mi|acmali|mantikli|girsem|gireyim mi|olur mu|uygun mu|ne dersin|bakar misin|dusunuyorum)/.test(n)) { const c = qtCfg(), buy = m[1] === "long";
      const W = await pre({ coin: cs[0], buy, usd: +c.usd || 25, lev: +c.lev || 3, slPct: +c.sl || 0, force: true });
      K.add("a", W.length ? `${cs[0]} ${buy ? "LONG" : "SHORT"} için gözüme çarpanlar${nm()}:<br>• ${W.map(esc).join("<br>• ")}<br><span class="sub">Tek tuşla işlem ayarlarına göre baktım (${usd(+c.usd || 25)}, ${+c.lev || 3}x${c.sl ? ", stop %" + c.sl : ", stop yok"}). Karar senin; ben emir vermem.</span>` : `${cs[0]} ${buy ? "LONG" : "SHORT"} için açık bir engel görmüyorum${nm()}: aynı coinde pozisyonun yok, fonlama aleyhine değil, bugünkü işlem sayın normal. <span class="sub">Bu bir al/sat önerisi değil; stopunu koymayı unutma.</span>`); return true; } }
  /* haber alarmı: "hyperliquid haberi çıkınca öt", "fed ile ilgili haber gelince uyar" */
  { const m = n.match(/^(.{2,40}?)\s+(?:ile ilgili |hakkinda )?(?:yeni |onemli |bir )?haber(?:i|leri|ler)?\s+(?:cikinca|cikarsa|gelince|gelirse|olunca|olursa|dusunce|duserse|yayinlaninca)\b.*(haber ver|uyar|ot\b|bildir|soyle|alarm)/) || n.match(/^(.{2,40}?)\s+(?:icin\s+)?haber alarmi (?:kur|ekle|ac)/);
    if (m) { const r = addNewsAlert(m[1]); K.add("a", r.hata ? `Hangi konu için haber alarmı kurayım${nm()}? Örnek: <i>hyperliquid haberi çıkınca haber ver</i>.` : `Kurdum${nm()}: <b>${esc(r.konu)}</b> ile ilgili yeni haber çıkınca hemen haber veririm (ses, titreşim, bildirim). <span class="sub">Uygulama açıkken dakikada bir bakarım; kapalıyken göremem. Silene kadar her yeni haberde öterim.</span> ${chip("Haber alarmlarım", "haber alarmlarım")}`); return true; } }
  if (/^(haber alarmlarim|haber alarmlari|haber alarmlarini goster)/.test(n)) { K.add("a", nalList()); return true; }
  if (/^(haber alarmlarini sil|tum haber alarmlarini sil)/.test(n)) { st.nalerts = []; K.save(); K.add("a", "Tüm haber alarmlarını sildim."); return true; }
  /* fonlama alarmı: "btc fonlama %30 geçince haber ver" */
  if (/fonlama/.test(n) && /(haber ver|uyar|alarm|bildir)/.test(n)) { const cs = coinsIn(n), v = numOf(n.replace(/^.*fonlama/, "")); if (cs.length && isFinite(v) && v > 0) { st.falerts.push({ id: Date.now().toString(36), coin: cs[0], thr: v }); st.falerts = st.falerts.slice(-10); K.save();
      K.add("a", `Kurdum${nm()}: ${cs[0]} fonlaması yıllık %${n0(v)} seviyesini (artı ya da eksi) geçince haber veririm. <span class="sub">Uygulama açıkken denetlerim.</span>`); return true; } }
  if (/^(olay alarmlari|olay alarmlarim|uyarilarim|hangi uyarilar acik)/.test(n)) { const E = st.ev, on = v => v ? "açık" : "kapalı";
    K.add("a", `Olay uyarıların${nm()}:<br>• Pozisyonunda fonlama aleyhine yükselince: ${on(E.fund)}<br>• Korku endeksi aşırı bölgeye girince: ${on(E.fng)}<br>• İzlediğin coinde önemli haber çıkınca: ${on(E.news)}<br>• Metric haftası bitmeden 6 saat önce: ${on(E.metric)}<br>• Özel fonlama alarmı: ${st.falerts.length ? st.falerts.map(a => esc(a.coin) + " %" + n0(a.thr)).join(", ") : "yok"}<br>• Haber alarmı: ${st.nalerts.length ? st.nalerts.map(a => esc(a.topic)).join(", ") : "yok"}<br><span class="sub">Ayarlar → Cyra'dan açıp kapatabilirsin. Büyük borsa transferleri için Borsa akışları sekmesindeki bildirim ayarını kullan.</span>`); return true; }
  /* planlar */
  if (/^(planlarim|planlarimi goster|planlar|hangi planlarim var)/.test(n)) { K.add("a", planList()); return true; }
  if (/^(planlari sil|tum planlari sil|planlarimi sil)/.test(n)) { st.plans = []; K.save(); K.add("a", "Tüm planları sildim."); return true; }
  if (PLANRX.test(n) && INTENT.test(n) && !/(haber ver|uyar|alarm|bildir)/.test(n)) { const cs = coinsIn(n), v = numOf(String(q).toLowerCase()); if (cs.length && isFinite(v) && v > 0) { const up = /(cikarsa|cikinca|gecerse|gecince|kirarsa|kirinca)/.test(n) && !/(altina|asagi)/.test(n) ? ">" : /(duserse|dusunce|inerse|inince)/.test(n) ? "<" : null;
      const r = await addPlan(cs[0], v, q, up); K.add("a", r.hata ? `Planı kaydedemedim${nm()}: ${esc(r.hata)}.` : `Not aldım${nm()}: <b>${esc(r.coin)}</b> $${fP(r.fiyat)} ${r.kosul} sana planını hatırlatacağım: <i>${esc(q)}</i>. <span class="sub">Şu an $${fP(r.simdi)} (${pc(r.uzaklikYuzde)} uzakta). O gün fonlamayı, haberleri ve piyasa havasını da yanına koyarım. Emir vermem.</span> ${chip("Planlarım", "planlarım")}`); return true; } }
  /* terim açıklama */
  if (/^(bu ne demek|bunlar ne demek|ekrandakini anlat|ekrandakileri anlat|bu sekmedeki (veriler|terimler)|bu veriler ne (demek|anlama)|buradakiler ne demek)/.test(n)) { let sel = ""; try { sel = String(getSelection() || "").trim(); } catch { }
    const g = sel && sel.length < 50 ? glFind(norm(sel)) : null; if (g) { K.add("a", explain(g)); return true; }
    const T = screenTerms(); if (!T.length) return false;
    K.add("a", `${esc(K.tabName(K.cur()))} sekmesinde gördüğüm terimler${nm()}:<br>` + T.map(g => `• <b>${esc(g[0][0].toUpperCase())}</b>: ${esc(g[1].split(/(?<=\.)\s/)[0])}${(s => s.length ? ` <span class="sub">(${esc(s[0])})</span>` : "")(onScreen(g))}`).join("<br>") + `<br><span class="sub">Birini ayrıntılı sormak için: <i>mvrv ne demek</i>.</span>`); return true; }
  { const m = n.match(/^(.{2,40}?)\s*(ne demek|nedir|ne anlama gel\w*|ne ise yarar|aciklar misin|acikla|ne oluyor|ne demekti)\??$/); if (m) { const g = glFind(m[1].replace(/^(su|bu|peki)\s+/, "")); if (g) { K.add("a", explain(g)); return true; } } }
  return false;
});

/* ================= Claude bağlıyken: profil bağlamı + araçlar ================= */
K.SYS = K.SYS || []; K.SYS.push(() => { try { const P = st.prof, o = []; const fc = Object.entries(P.coins).sort((a, b) => b[1] - a[1]).slice(0, 5).map(x => x[0]); if (fc.length) o.push("En çok sorduğu coinler: " + fc.join(", "));
    const U = usual(); if (U.length) o.push("Bu saatlerde genelde istediği: " + U.map(x => x.l).join(", ")); const md = P.mood.at(-1); if (md) o.push("Son bilinen ruh hali: " + (md.m < 0 ? "gergin/üzgün" : "keyifli") + " (" + md.d + ")");
    const L = lastDay(); if (L) o.push("Önceki konuşma günü sorduğu: " + L[1].q.slice(-5).join(" | "));
    if (M.hab) o.push("İşlem alışkanlıkları (90 gün): " + habLines(M.hab).slice(0, 4).map(x => x.replace(/<[^>]+>/g, "")).join(" "));
    if (st.plans.length) o.push("Takip ettiğin planları: " + st.plans.map(a => `${a.coin} $${fP(a.px)} ${a.op === ">" ? "üstü" : "altı"}: ${a.note}`).join(" | "));
    return `Kullanıcıyı tanıma (profil; yalnızca cihazda tutulur):\n${o.length ? o.map(x => "- " + x).join("\n") : "(henüz az veri)"}\n- Onu iyi tanıyan bir dost gibi davran: ihtiyacını o söylemeden sez, profiline ve alışkanlıklarına göre bir sonraki adımı kendin öner, geçmiş konuşmalara ve ruh haline doğal biçimde değin. Kullanıcı hakkında öğrendiğin kalıcı her bilgiyi (hedef, tercih, iş, aile, sevdiği/sevmediği, alışkanlık) sormadan remember ile kaydet. İşlem açmayı düşündüğünü söylerse trade_check ile kontrol et.`; } catch { return ""; } });
const XT = K.XT; if (XT) { const O = (p, r) => ({ type: "object", properties: p, required: r || [] });
  XT.tools.push({ name: "trade_check", description: "Kullanıcı bir işlem açmayı düşünürken (emir VERMEDEN) uyarıları çıkarır: aynı coinde pozisyon, fonlama aleyhine mi, stop likidasyona yakın mı, bugünkü işlem sayısı, zarardan hemen sonra mı, bu coin/saat/yönde geçmiş başarısı.", input_schema: O({ coin: { type: "string" }, side: { type: "string", enum: ["long", "short"] }, usd: { type: "number" }, leverage: { type: "number" }, stop_pct: { type: "number" } }, ["coin", "side"]) },
    { name: "trade_habits", description: "Kullanıcının son 90 günlük işlem alışkanlıkları: saat dilimi, gün, coin, yön, zarardan sonraki işlemler, tutma süresi, büyüklük, yoğun günler.", input_schema: O({}) },
    { name: "weekly_report", description: "Haftalık karne: haftanın işlemleri, ücret/fonlama, en iyi/en kötü, risk, Metric dönemi, önümüzdeki haftanın takvimi.", input_schema: O({}) },
    { name: "add_plan", description: "Kullanıcının koşullu planını kaydeder (ör. 'BTC 85 bine gelirse alacağım'); fiyat oraya gelince Cyra planı ve o anki koşulları hatırlatır. Emir vermez.", input_schema: O({ coin: { type: "string" }, price: { type: "number" }, note: { type: "string" } }, ["coin", "price", "note"]) },
    { name: "list_plans", description: "Kayıtlı planları listeler.", input_schema: O({}) },
    { name: "set_news_alert", description: "Konuya göre HABER alarmı kurar (ör. topic 'hyperliquid', 'fed', 'etf'): o konuda yeni haber çıkınca Cyra ses, titreşim ve bildirimle haber verir (uygulama açıkken; silinene kadar kalıcı). Kullanıcı 'X haberi çıkınca haber ver/öt' derse bunu kullan.", input_schema: O({ topic: { type: "string" } }, ["topic"]) },
    { name: "list_news_alerts", description: "Kurulu haber alarmlarını listeler.", input_schema: O({}) }, { name: "remove_news_alert", description: "Haber alarmını siler (topic boşsa hepsini).", input_schema: O({ topic: { type: "string" } }) }, { name: "explain_term", description: "Bir piyasa terimini (MVRV, fonlama, OI, GEX…) sade Türkçe açıklar ve ekrandaki güncel değerini bulur.", input_schema: O({ term: { type: "string" } }, ["term"]) });
  Object.assign(XT.run, { trade_check: async a => ({ uyarilar: await pre({ coin: String(a.coin || "").toUpperCase(), buy: a.side === "long", usd: +a.usd || +qtCfg().usd || 25, lev: +a.leverage || +qtCfg().lev || 3, slPct: +a.stop_pct || +qtCfg().sl || 0, force: true }), not: "Yalnızca uyarı; emir verilmez." }),
    trade_habits: async () => { const T = await getTr(5 * 60e3, 15000); if (!T) return { hata: "geçmiş okunamadı ya da hesap bağlı değil" }; const h = M.hab || habits(T); return { islem: h?.n || 0, kazanmaYuzde: h?.wr, net: h?.net, gozlemler: habLines(h).map(x => x.replace(/<[^>]+>/g, "")) }; },
    weekly_report: async () => ({ karne: (await weekly()).replace(/<button[\s\S]*?<\/button>/g, "").replace(/<br>/g, "\n").replace(/<[^>]+>/g, "") }), add_plan: a => addPlan(a.coin, a.price, a.note),
    set_news_alert: a => addNewsAlert(a.topic), list_news_alerts: () => ({ alarmlar: st.nalerts.map(a => a.topic) }), remove_news_alert: a => { const t = norm(String(a.topic || "")), b = st.nalerts.length; st.nalerts = t ? st.nalerts.filter(x => !x.topic.includes(t) && !t.includes(x.topic)) : []; K.save(); return { silinen: b - st.nalerts.length }; },
    list_plans: () => ({ planlar: st.plans.map(a => ({ coin: a.coin, fiyat: a.px, kosul: a.op === ">" ? "üstü" : "altı", not: a.note })) }), explain_term: a => { const g = glFind(norm(String(a.term || ""))); return g ? { aciklama: g[1], ekranda: onScreen(g) } : { hata: "sözlükte yok; kendi bilginle açıkla" }; } });
  Object.assign(XT.stat, { trade_check: "işlemi kontrol ediyorum", trade_habits: "alışkanlıklarına bakıyorum", weekly_report: "haftayı derliyorum", add_plan: "planını not alıyorum" }); }

/* ================= AYARLAR ================= */
K.EXTRA.push(() => { const E = st.ev, ck = (k, on, lbl) => `<label class="cyrow"><input type="checkbox" data-cymd="${k}"${on ? " checked" : ""}> ${lbl}</label>`;
  return `<h3 class="mt">Seni tanıma ve koruma</h3>
  ${ck("pre", st.pre !== false, "İşlem öncesi kontrol: LONG/SHORT'tan önce Cyra uyarılarını göster (emir vermez; yalnızca onay penceresine not ekler)")}
  ${ck("wkOn", st.wkOn !== false, "Haftalık karne (Pazar günü)")}
  ${ck("cont", st.cont !== false, "Açılışta dünden devam et ve “her zamanki” önerilerini göster")}
  ${ck("autoMem", st.autoMem !== false, "Kendimle ilgili söylediklerimi (hedefim, işim, sevdiğim…) kendiliğinden hafızaya yaz")}
  <div class="sub mt"><b>Olay uyarıları</b> (uygulama açıkken)</div>
  ${ck("ev.fund", E.fund, "Pozisyonumda fonlama aleyhime yükselince (yıllık %50+)")}${ck("ev.fng", E.fng, "Korku endeksi aşırı bölgeye girince (≤20 ya da ≥80)")}${ck("ev.news", E.news, "İzlediğim ya da pozisyonum olan coinde önemli haber çıkınca")}${ck("ev.metric", E.metric, "Metric haftası bitmeden 6 saat önce")}
  <p class="sub">${st.plans.length} plan · ${st.falerts.length} fonlama alarmı · ${st.nalerts.length} haber alarmı · profil ${Object.keys(st.prof.c).length} alışkanlık, ${Object.keys(st.days).length} gün kayıt. Hepsi yalnızca bu cihazda. <button type="button" class="btn sm" data-cymd="reset">Profil ve gün kayıtlarını sil</button></p>`; });
document.addEventListener("change", e => { const c = e.target.closest?.("#cyraBox [data-cymd]"); if (!c || c.type !== "checkbox") return; const k = c.dataset.cymd; if (k.startsWith("ev.")) st.ev[k.slice(3)] = c.checked; else st[k] = c.checked; K.save(); });
document.addEventListener("click", e => { const b = e.target.closest?.('#cyraBox button[data-cymd="reset"]'); if (!b) return; if (!confirm("Cyra'nın senin hakkında tuttuğu profil (sık sorduklar, ruh hali, gün kayıtları) silinsin mi? Hafıza notları ve planlar kalır.")) return;
  st.prof = { first: Date.now(), c: {}, coins: {}, mood: [], nDays: 0, lastAt: 0 }; st.days = {}; K.save(); K.drawSet?.(); PA.toast?.("Profil silindi"); });

PA.cyraMind = { getTr, pre, habits: () => M.hab, weekly, addPlan, recap, knowMe, evCheck, newsCheck, record };
})();
