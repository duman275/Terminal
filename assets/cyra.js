/* Cyra: uygulama içi yardımcı. Her sekmede sağ altta duran konuşma balonu.
   Yerel komutlar (anahtar gerekmez): sekmeye git, sekme rehberi, coin fiyatı, grafik aç, ara, kısayollar.
   Claude anahtarı varsa (Ajanlar sekmesi) anlaşılmayan sorular Claude'a gider; yalnızca soru, sekme listesi ve açık sekme adı gönderilir.
   Emir vermez (işlem kartını açar). Konuşma yalnızca bu cihazda (localStorage "pa-cyra"). */
"use strict";
(() => {
const { $, esc } = PA;
const KEY = "pa-cyra";
const AVS = { 3: "Gerçekçi · kulaklıklı", 4: "Yarı anime · kulaklıklı", 2: "Gerçekçi", 1: "Anime" };   /* Cyra görselleri, 3 varsayılan */
const avUrl = k => `icons/brand/cyra-${AVS[k] ? k : 3}.jpg`;
const st = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
st.msgs = Array.isArray(st.msgs) ? st.msgs.slice(-40).filter(m => !/cyra-[abc]\.svg/.test(m.h || "")) : [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ msgs: st.msgs.slice(-40), open: !!st.open, av: st.av })); } catch { } };
let AV = avUrl(st.av);

/* sekme rehberi: ne işe yarar + arama kelimeleri */
const TABS = {
  panel: ["Genel özet: oranlar (BTC.D, TOTAL), pozisyonların, tek tuşla işlem kartı, son dakika haberleri ve piyasa skoru.", "ana sayfa anasayfa ozet özet giris"],
  canli: ["Canlı fiyat şeridi, büyük işlem akışı (balina alım/satımları) ve izleme listen.", "canli akis piyasa izleme watchlist balina tape"],
  kars: ["En fazla 10 coini aynı grafikte yüzde değişimle karşılaştırır (1 gün…1 yıl).", "karsilastir kiyas karsilastirma"],
  sektor: ["Sektörler (yapay zekâ, RWA, L1, meme…), gelir/geri alım liderleri, ucuz değerleme listeleri.", "sektor sektorler kategori ai rwa meme gelir geri alim"],
  altin: ["Kapalıçarşı altın fiyatları (gram, çeyrek, tam, bilezik), ons, gümüş, petrol ve hesaplayıcı.", "altin gram ceyrek yarim tam ons gumus emtia petrol bilezik"],
  portfoy: ["Varlıkların, toplam değer, performans eğrisi ve dağılım.", "portfoy varlik varliklarim bakiye"],
  cuzdan: ["Cüzdanların ve Hyperliquid işlem terminali (kurulum, kilit, emirler, TP/SL).", "cuzdan cuzdanlar terminal kilit pin anahtar hyperliquid terminal"],
  bot: ["Otomatik bot ve Claude bot: kurallı ya da yapay zekâ ile otomatik işlem, ayarlar ve kayıt.", "bot otomatik claude bot otobot"],
  haber: ["Haberler (Türkçe çeviri), son dakika ve analist görüşleri.", "haber haberler analist son dakika"],
  wc: ["Winning Circle: Efe Bulduk cüzdanı, sabah bülteni, Erken Uyarı ve videolar.", "winning circle efe bulduk wc erken uyari"],
  hype: ["Hyperliquid: HYPE grafiği, gelir, geri alım (TWAP), HYPE oranları.", "hyperliquid hype"],
  var: ["Variational: VAR ön piyasa, hazine geliri, Omni API verileri.", "variational var omni"],
  lighter: ["Lighter: LIT grafiği, emir defteri, tüm piyasalar canlı, ekonomi.", "lighter lit"],
  metric: ["Metric: LP pozisyonların, işlemlerin, puan tahmini ve hedef.", "metric puan lp"],
  spx: ["SPX6900: fiyat, balinalar, Murad cüzdanları, borsalar.", "spx spx6900 murad"],
  zincir: ["Zincir üstü: MVRV, gerçekleşmiş fiyat, 200 haftalık ortalama, döngü göstergeleri.", "zincir ustu onchain mvrv dongu"],
  gn: ["Glassnode & CryptoQuant tarzı metrikler: Coinbase primi, kaldıraç, maliyet tabanları, dip sinyalleri, madenciler.", "glassnode cryptoquant coinbase primi madenci hash"],
  borsa: ["Borsalara giren/çıkan BTC, ETH, SOL, HYPE, USDT/USDC ve önemli transferler.", "borsa akis akislari rezerv giris cikis transfer usdt"],
  likid: ["Likidasyonlar ve likidasyon haritası, açık pozisyon (OI), fonlama.", "likidasyon likid oi fonlama funding"],
  transfer: ["ETF akışları, büyük transferler ve cüzdan sorgulama (ünlü cüzdanlar dahil).", "etf transfer cuzdan sorgula balina"],
  opsiyon: ["Döngü ve opsiyonlar: canlı opsiyon akışı, GEX, skew, max pain.", "opsiyon opsiyonlar gex skew dongu max pain"],
  perp: ["Perp DEX ve CEX karşılaştırması, TGE olanlar/olmayanlar.", "perp dex cex tge"],
  airdrop: ["Airdrop takibi, puanlar ve Rialto hacmi.", "airdrop airdroplar rialto puan"],
  hisse: ["ABD ve BIST hisseleri, endeksler, kripto ile korelasyon.", "hisse hisseler bist abd borsa istanbul nasdaq korelasyon"],
  duygu: ["Duygu (korku & açgözlülük) ve balina hareketleri.", "duygu korku acgozluluk fear greed balina"],
  ajan: ["Claude ajanları: araştırma, analiz; anahtar ve model ayarı burada.", "ajan ajanlar claude yapay zeka anahtar"],
  oneri: ["Öneriler: bileşik skor (sinyaller + Claude + analistler) ve ağırlıklar.", "oneri oneriler skor sinyal"],
  ayar: ["Ayarlar: tema, logo/simge, Sade/Pro, yedek, önbellek temizleme.", "ayar ayarlar tema yedek onbellek logo simge"]
};
const norm = s => String(s || "").toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9: ]+/g, " ").replace(/\s+/g, " ").trim();
const tabBtn = t => document.querySelector(`#tabs button[data-t="${t}"]`);
const tabOk = t => !!tabBtn(t) && !PA.tabHidden?.(t);   /* gizlenen ve sahibine özel sekmeler hariç (Sade modda menüdekiler dahil) */
const tabName = t => tabBtn(t)?.textContent.trim() || t;
const cur = () => (location.hash.slice(1).split(/[?&]/)[0]) || "panel";
const goTab = (t, sel) => { PA.go(t); if (sel) setTimeout(() => { const el = $(sel); if (el && !el.hidden) { el.scrollIntoView({ behavior: "smooth", block: "start" }); el.classList.add("cyhl"); setTimeout(() => el.classList.remove("cyhl"), 1800); } }, 450); };

/* ---------- arayüz ---------- */
const root = document.createElement("div"); root.id = "cyra";
root.innerHTML = `<button type="button" class="cyfab" aria-label="Cyra yardımcıyı aç" title="Cyra · yardımcı (kısayol: ?)"><img class="cyavi" src="${AV}" alt="" width="32" height="32"><span class="cyfn">Cyra</span></button>
<div class="cypan" role="dialog" aria-label="Cyra yardımcı" hidden>
  <div class="cyhd"><img class="cyavi" src="${AV}" alt="" width="28" height="28"><b>Cyra</b><span class="sub">yardımcın</span><span style="flex:1"></span><button type="button" class="btn sm" data-cy="clear" title="Konuşmayı temizle">Temizle</button><button type="button" class="btn sm" data-cy="close" aria-label="Küçült">✕</button></div>
  <div class="cymsg" aria-live="polite"></div>
  <div class="cychips"></div>
  <form class="cyin"><input type="text" autocomplete="off" placeholder="Sor ya da yaz: btc fiyatı, altın, pozisyonlarım…" aria-label="Cyra'ya yaz"><button class="btn" type="submit">Gönder</button></form>
</div>`;
document.body.appendChild(root);
const pan = root.querySelector(".cypan"), list = root.querySelector(".cymsg"), inp = root.querySelector(".cyin input"), chips = root.querySelector(".cychips");

const bubble = m => `<div class="cyb ${m.r === "u" ? "me" : ""}">${m.r === "u" ? esc(m.t) : m.h}</div>`;
const draw = () => { list.innerHTML = st.msgs.length ? st.msgs.map(bubble).join("") : bubble({ r: "a", h: hello() }); list.querySelectorAll(".cyavi").forEach(i => { i.src = AV; }); list.scrollTop = list.scrollHeight; };
const add = (r, x) => { st.msgs.push(r === "u" ? { r, t: x } : { r, h: x }); save(); draw(); };
const hello = () => `<img class="cyav cyavi" src="${AV}" alt="" width="64" height="64">Merhaba, ben <b>Cyra</b>: Cybernetic'in yardımcısıyım. Sekmeler arasında dolaşırken hep buradayım; sana yol gösteririm.<br> Bir sekmeye götürürüm, coin fiyatı söylerim, grafik açarım, ayarları bulurum.<br>Aşağıdaki kısayollara dokun ya da yaz (ör. <i>eth fiyatı</i>, <i>altın</i>, <i>önbelleği temizle</i>, <i>rehber</i>).<div class="cyavs">Görünümüm: ${Object.keys(AVS).map(k => `<button type="button" data-cyav="${k}" title="${AVS[k]}" class="${avUrl(k) === AV ? "on" : ""}"><img src="${avUrl(k)}" alt="${AVS[k]}" width="36" height="36"></button>`).join("")}</div>`;
const act = (lbl, a) => `<button type="button" class="btn sm cyact" data-cya="${esc(a)}">${esc(lbl)}</button>`;
const drawChips = () => { const t = cur();
  const c = [["Bu sekme ne?", "bu sekme"], ["Rehber", "rehber"], ["Kısayollar", "kısayollar"], ["BTC fiyatı", "btc fiyatı"], ["Pozisyonlarım", "pozisyonlarım"], ["Tek tuşla işlem", "işlem aç"], ["Altın", "altın"], ["Ara", "ara"], ["Önbelleği temizle", "önbelleği temizle"], ["Yedek al", "yedek"]];
  chips.innerHTML = c.map(([l, q]) => `<button type="button" class="cychip" data-cyq="${esc(q)}">${esc(l)}</button>`).join("") + `<span class="sub cycur">şu an: ${esc(tabName(t))}</span>`; };
const open = v => { st.open = v; pan.hidden = !v; root.classList.toggle("on", v); save(); if (v) { draw(); drawChips(); setTimeout(() => inp.focus({ preventScroll: true }), 50); } };

/* ---------- yerel komutlar ---------- */
const findTab = n => { let best = null, sc = 0;
  for (const [t, [, kw]] of Object.entries(TABS)) { if (!tabOk(t)) continue; const words = [...kw.split(" "), norm(tabName(t))];
    for (const w of words) if (w && w.length > 2 && (` ${n} `).includes(` ${w}`) && w.length > sc) { best = t; sc = w.length; } }
  return best; };
const fmtP = v => v >= 1000 ? PA.num(v, 0) : v >= 1 ? PA.num(v, v >= 100 ? 1 : 2) : PA.num(v, 5);
async function price(sym) {
  for (const dex of ["", "xyz"]) { try { const ctx = await PA.hlCtx(dex, 15e3); const [meta, ctxs] = ctx || []; const u = meta?.universe || [];
      const name = dex ? `${dex}:${sym}` : sym; let i = u.findIndex(x => x.name === name); if (i < 0 && !dex) i = u.findIndex(x => x.name === "k" + sym);
      if (i >= 0) { const c = ctxs[i], px = +(c.midPx || c.markPx), pv = +c.prevDayPx; return { px: u[i].name.startsWith("k") ? px / 1000 : px, ch: pv ? (px / pv - 1) * 100 : null, hl: u[i].name }; } } catch { } }
  return null; }
const COINRX = /\b([a-z]{2,8})\b/g;
const STOP = new Set("ne kac ben bu su ve ile icin gibi fiyat fiyati fiyatlari grafik grafigi grafigini ac goster nedir nasil var mi mu kadar simdi bana ver getir lutfen hangi sekme sekmesi git".split(" "));
const coinOf = (n, raw) => { const up = (raw.match(/\b[A-Z]{2,8}\b/) || [])[0]; if (up) return up;
  for (const m of n.matchAll(COINRX)) if (!STOP.has(m[1]) && /^(btc|eth|sol|hype|xrp|doge|bnb|ada|avax|link|sui|ton|trx|ltc|dot|pepe|lit|var|ena|aave|uni|op|arb|tia|near|apt|wif|bonk|fartcoin|spx|pump|kas|xlm|bch|hbar|ondo|tao|gold|silver)$/.test(m[1])) return m[1].toUpperCase();
  return null; };
const SC = `<b>Kısayollar</b><br>• <kbd>/</kbd> ara (coin, hisse, token adresi)<br>• <kbd>?</kbd> Cyra'yı aç/kapat<br>• <kbd>Esc</kbd> açık pencereyi kapat<br>• Logoya dokun: Panel'e dön<br>• Telefonda alt çubuk: Panel, Piyasa, Portföy, Cüzdan, Bot, Menü (tüm sekmeler)<br>• Tablolarda ☆: izleme listesine ekle; coin satırına dokun: grafik + işlem penceresi<br>• Grafikte iki parmak / tekerlek: yakınlaştır; ↕−/↕+: fiyat ekseni; ⟲ sıfırla`;

async function answer(q) {
  const n = norm(q);
  if (!n) return;
  if (/^(merhaba|selam|sa|hey|naber)\b/.test(n)) return add("a", hello());
  if (/(kimsin|cyra kim|sen kim|kendini tanit|adin ne)/.test(n)) return add("a", hello());
  if (/(rehber|yardim|neler yapabilir|ne yapabilir|nasil kullan|sekmeler)/.test(n)) {
    const rows = Object.entries(TABS).filter(([t]) => tabOk(t)).map(([t, [d]]) => `<div class="cyrow"><button type="button" class="cylink" data-cygo="${t}">${esc(tabName(t))}</button> ${esc(d)}</div>`).join("");
    return add("a", `<b>Rehber</b> · sekmeye dokun, götüreyim:${rows}`); }
  if (/(kisayol|klavye)/.test(n)) return add("a", SC);
  if (/(bu sekme|burasi|bu sayfa|ne ise yarar)/.test(n)) { const t = cur(); return add("a", `<b>${esc(tabName(t))}</b>: ${esc(TABS[t]?.[0] || "Bu sekme için açıklama yok.")}`); }
  if (/(onbellek|cerez|cache)/.test(n)) { goTab("ayar", "#clrCache"); return add("a", `Ayarlar → Veri'deki <b>Önbelleği temizle</b> düğmesini gösterdim. Kişisel verilerin silinmez.`); }
  if (/(yedek|disa aktar|geri yukle)/.test(n)) { goTab("ayar", "#bkBox, #exp"); return add("a", `Ayarlar → Veri'de <b>Şifreli tam yedek</b>: parolayla yedek al, başka cihazda geri yükle. İşlem anahtarı yedeğe girmez.`); }
  if (/(tema|karanlik|koyu mod|acik mod|renk)/.test(n)) { goTab("ayar", "#thNow"); return add("a", `Ayarlar'da <b>Tema</b> bölümünü aç: renk ve açık/koyu mod.`); }
  if (/(logo|simge|ikon)/.test(n)) { goTab("ayar", "#modeBox"); return add("a", `Ayarlar → Görünüm → <b>Uygulama simgesi</b>: şekil, renk, ince ayar ve telefon ana ekran simgesi.`); }
  if (/(pozisyon)/.test(n)) { const pv = $("#hlPos"); goTab("panel", pv && !pv.hidden ? "#hlPos" : null);
    return add("a", pv && !pv.hidden ? `Pozisyonların Panel'in üstünde. Kartta TP/SL düzenleme ve kapatma var.` : `Pozisyonlarını görmek için önce Cüzdanlar'da Hyperliquid terminalini kurman ya da cüzdanını eklemen gerekiyor. ${act("Cüzdanlar'a git", "go:cuzdan")}`); }
  if (/(islem ac|long|short|emir|tek tus)/.test(n)) { goTab("panel", "#qtPanel"); return add("a", `<b>Tek tuşla işlem</b> kartını açtım (Panel). Ben emir vermem; tutarı, kaldıracı, stopu seçip LONG/SHORT'a sen basarsın.`); }
  if (/^ara\b/.test(n) || /(arama yap|bul )/.test(n)) { const s = q.replace(/^\s*ara\s*/i, "").trim(); PA.openSearch?.(s || null); return add("a", s ? `"${esc(s)}" için aramayı açtım.` : `Aramayı açtım: coin adı, hisse kodu (NVDA, THYAO) ya da Solana token adresi yaz.`); }
  const coin = coinOf(n, q);
  if (coin && /(grafik|chart|ac|goster)/.test(n)) { PA.openAsset?.({ k: "crypto", s: coin, hl: coin }); return add("a", `${esc(coin)} grafiği ve işlem penceresi açıldı.`); }
  if (coin && (/(fiyat|kac|ne kadar|deger)/.test(n) || n === coin.toLowerCase())) {
    add("a", `${esc(coin)} fiyatına bakıyorum…`); const p = await price(coin); st.msgs.pop();
    if (p) return add("a", `<b>${esc(coin)}</b> şu an <b>$${fmtP(p.px)}</b>${p.ch == null ? "" : ` · 24 sa <span class="${p.ch >= 0 ? "up" : "dn"}">${PA.pct(p.ch, 2)}</span>`} <span class="sub">(Hyperliquid)</span><br>${act("Grafiği aç", "asset:" + coin)} ${act("Karşılaştır'a ekle", "go:kars")}`);
    return add("a", `${esc(coin)} için Hyperliquid'de fiyat bulamadım. ${act("Aramada bak", "search:" + coin)}`); }
  if (/(altin|gram|ceyrek)/.test(n) && tabOk("altin")) { goTab("altin"); return add("a", `<b>Altın & Emtia</b> sekmesini açtım: Kapalıçarşı fiyatları anlık güncellenir, en altta hesaplayıcı var.`); }
  const t = findTab(n);
  if (t) { goTab(t); return add("a", `<b>${esc(tabName(t))}</b> sekmesine geçtim. ${esc(TABS[t][0])}`); }
  if (coin) { PA.openAsset?.({ k: "crypto", s: coin, hl: coin }); return add("a", `${esc(coin)} penceresini açtım.`); }
  if (PA.claudeReady?.()) return askClaude(q);
  add("a", `Bunu tam anlayamadım. Şunları deneyebilirsin: <i>rehber</i>, <i>sol fiyatı</i>, <i>eth grafiği</i>, <i>borsa akışları</i>, <i>yedek</i>.<br>Ajanlar sekmesinde Claude anahtarı girersen serbest soruları da yanıtlarım. ${act("Aramada bak", "search:" + q)}`);
}

/* Claude (anahtar varsa): kısa yanıt + isteğe bağlı sekme / coin */
let busy = false;
async function askClaude(q) {
  if (busy) return; busy = true; add("a", `<span class="sub">düşünüyorum…</span>`);
  const tabs = Object.entries(TABS).filter(([t]) => tabOk(t)).map(([t, [d]]) => `${t} (${tabName(t)}): ${d}`).join("\n");
  const hist = st.msgs.slice(-7, -1).map(m => (m.r === "u" ? "Kullanıcı: " + m.t : "Cyra: " + String(m.h).replace(/<[^>]+>/g, " ").slice(0, 300))).join("\n");
  try {
    const { data } = await PA.claudeJSON({ effort: "low",
      system: `Sen Cybernetic adlı Türkçe kripto/hisse uygulamasının içindeki yardımcı Cyra'sın. Kısa, sade Türkçe yanıt ver (en çok 4 cümle). Yatırım tavsiyesi verme; emir veremezsin. Kullanıcıyı ilgili sekmeye yönlendirebilirsin. Açık sekme: ${cur()}.\nSekmeler:\n${tabs}`,
      user: (hist ? `Önceki konuşma:\n${hist}\n\n` : "") + "Soru: " + q,
      schema: { type: "object", additionalProperties: false, required: ["answer", "tab", "coin"], properties: { answer: { type: "string" }, tab: { type: ["string", "null"], description: "götürülecek sekme kimliği ya da null" }, coin: { type: ["string", "null"], description: "grafiği açılacak coin sembolü ya da null" } } } });
    st.msgs.pop(); let h = esc(data.answer || "");
    if (data.tab && TABS[data.tab] && tabOk(data.tab)) h += `<br>${act(tabName(data.tab) + " sekmesine git", "go:" + data.tab)}`;
    if (data.coin && /^[A-Za-z0-9]{2,10}$/.test(data.coin)) h += ` ${act(data.coin.toUpperCase() + " grafiği", "asset:" + data.coin.toUpperCase())}`;
    add("a", h + `<div class="sub cysm">Claude ile yanıtlandı</div>`);
  } catch (e) { st.msgs.pop(); add("a", `Claude'a ulaşamadım: ${esc(String(e.message || e).slice(0, 160))}`); }
  busy = false;
}

/* ---------- olaylar ---------- */
root.querySelector(".cyfab").addEventListener("click", () => open(pan.hidden));
root.querySelector(".cyin").addEventListener("submit", e => { e.preventDefault(); const q = inp.value.trim(); if (!q) return; inp.value = ""; add("u", q); answer(q); });
root.addEventListener("click", e => {
  const av = e.target.closest("[data-cyav]"); if (av) { st.av = +av.dataset.cyav; AV = avUrl(st.av); save(); root.querySelectorAll(".cyavi").forEach(i => { i.src = AV; }); root.querySelectorAll("[data-cyav]").forEach(b => b.classList.toggle("on", b === av)); return; }
  const c = e.target.closest("[data-cy]"); if (c) { if (c.dataset.cy === "close") open(false); else { st.msgs = []; save(); draw(); } return; }
  const q = e.target.closest("[data-cyq]"); if (q) { const t = q.textContent; add("u", t); answer(q.dataset.cyq); return; }
  const g = e.target.closest("[data-cygo]"); if (g) { goTab(g.dataset.cygo); return; }
  const a = e.target.closest("[data-cya]"); if (a) { const [k, v] = a.dataset.cya.split(/:(.*)/s);
    if (k === "go") goTab(v); else if (k === "asset") PA.openAsset?.({ k: "crypto", s: v, hl: v }); else if (k === "search") PA.openSearch?.(v); }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !pan.hidden && root.contains(document.activeElement)) { open(false); return; }
  if (e.key === "?" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) { e.preventDefault(); open(pan.hidden); }
});
window.addEventListener("hashchange", () => { if (!pan.hidden) drawChips(); });
if (st.open) open(true);
PA.cyra = { open: () => open(true), ask: q => { open(true); add("u", q); answer(q); } };
})();
