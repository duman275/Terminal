/* Cyra brifing: günlük Claude bülteni, önemli haberler, izlediğin coinlerde ve pozisyonlarında ani değişimler.
   - Balonda bildirim rozeti + kısa önizleme; açınca Cyra kendi ağzından anlatır, sesli okur.
   - Ses: "cihaz" (tarayıcının kendi sesi, metin cihazdan çıkmaz) ya da "arka" (Google ses servisi, <audio> ile;
     uygulama arka plana alınsa da çalmaya devam eder, kilit ekranında denetim). "arka" modunda adın ve pozisyon
     cümlelerin varsayılan olarak Google'a gönderilmez (o kısımlar sesli okunmaz, yalnızca ekranda yazar).
   - Her şey yalnızca bu cihazda (localStorage "pa-cyra"); Cyra yalnızca sahibin cihazında açılır (cyra.js). */
"use strict";
(() => {
const C = PA.cyra; if (!C?.k) return;
const K = C.k, st = K.st, { esc } = PA;
st.feed = Array.isArray(st.feed) ? st.feed.slice(-60) : []; st.seen = st.seen && typeof st.seen === "object" ? st.seen : {};
if (!st.voice) st.voice = "cihaz"; if (st.autoSay == null) st.autoSay = true; if (st.privSay == null) st.privSay = true; if (st.sayAll == null) st.sayAll = true; if (st.peek == null) st.peek = true;
const nm = () => PA.cyraHitap ? PA.cyraHitap() : (st.name ? ", " + st.name : "");
const stripH = h => String(h || "").replace(/<button[\s\S]*?<\/button>/g, " ").replace(/<br\s*\/?>/g, ". ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const tr = (t, n) => (PA.trT ? PA.trT(t, n || 220) : t);
const f2 = (x, d = 2) => (x == null || !isFinite(x) ? "—" : x.toLocaleString("tr-TR", { maximumFractionDigits: d, minimumFractionDigits: 0 }));
const pc = x => (x >= 0 ? "artıda yüzde " : "ekside yüzde ") + f2(Math.abs(x), 1);
const pcs = x => (x >= 0 ? "+" : "−") + "%" + f2(Math.abs(x), 1);
const usd = x => (Math.abs(x) >= 1e6 ? f2(x / 1e6, 2) + " milyon dolar" : Math.abs(x) >= 1e3 ? f2(x, 0) + " dolar" : f2(x, 2) + " dolar");
const pxs = x => (x >= 1000 ? f2(x, 0) : x >= 1 ? f2(x, 2) : f2(x, 5)) + " $";

/* ================= SES ================= */
const V = { q: [], on: false, au: null, ss: window.speechSynthesis || null, voice: null };
/* Cyra'nın sesi: kullanıcının seçtiği (st.vname) ya da cihazdaki en doğal Türkçe kadın sesi (doğal/çevrimiçi sesler önce) */
const trVoices = () => { try { return (V.ss?.getVoices() || []).filter(v => /^tr(-|_|$)/i.test(v.lang)); } catch { return []; } };
const vScore = v => (/natural|neural|online|enhanced|premium|geliştirilmiş|gelistirilmis/i.test(v.name) ? 6 : 0) + (/google/i.test(v.name) ? 3 : 0) + (/female|kadın|yelda|filiz|seda|emel|aylin|zeynep/i.test(v.name) ? 2 : 0) + (/male|erkek|ahmet|cem|tolga/i.test(v.name) && !/female/i.test(v.name) ? -3 : 0) + (v.localService === false ? 1 : 0);
const pickVoice = () => { if (!V.ss) return null; const vs = trVoices(); return V.voice = vs.find(v => v.name === st.vname) || [...vs].sort((a, b) => vScore(b) - vScore(a))[0] || null; };
if (V.ss) { pickVoice(); V.ss.onvoiceschanged = pickVoice; }
/* telaffuz: Türkçe ses motoru yabancı adları harf harf ya da yanlış okuyor; okunuşa göre yazılır. Kullanıcı "X'i Y diye oku" ile ekler (st.pron) */
const PRON = { cyra: "Sayra", cybernetic: "Sayber netik", claude: "Klod", anthropic: "Antropik", bitcoin: "Bitkoin", btc: "Bitkoin", ethereum: "İteryum", eth: "İteryum", solana: "Solana", hyperliquid: "Haypır likuid", hype: "Hayp",
  variational: "Varyeyşınıl", lighter: "Laytır", metric: "Metrik", rialto: "Riyalto", binance: "Baynens", coinbase: "Koyin beys", bybit: "Baybit", okx: "O Ke Eks", kraken: "Krakın", upbit: "Apbit", robinhood: "Robin hud",
  usdt: "Tedır", tether: "Tedır", usdc: "U Se De Ce", xrp: "Eks Ar Pi", doge: "Doç", dogecoin: "Doç koyin", bnb: "Bi En Bi", avax: "Avaks", chainlink: "Çeyn link", airdrop: "eyır drop", airdroplar: "eyır droplar", funding: "fanding", short: "şort",
  leverage: "kaldıraç", etf: "E Te Fe", defi: "Difay", nasdaq: "Nesdek", nvidia: "Envidya", nvda: "Envidya", apple: "Epıl", google: "Gugıl", microsoft: "Maykrosoft", trump: "Tramp", powell: "Pavıl",
  bloomberg: "Blumberg", reuters: "Roytırs", cointelegraph: "Koyin telegraf", coindesk: "Koyin desk", stablecoin: "stabil koyin", altcoin: "alt koyin", memecoin: "mim koyin", coin: "koyin", coinler: "koyinler", blockchain: "blok zincir", whale: "balina",
  bullish: "yükseliş yönlü", bearish: "düşüş yönlü", spx6900: "Es Pi Eks altmış dokuz yüz", tradingview: "Treyding vyu", youtube: "Yutub", "winning circle": "Vining Sörkıl", blackrock: "Blek rok", microstrategy: "Maykro strateci",
  "wall street": "Vol Strit", "open interest": "açık pozisyon", mvrv: "Em Vi Ar Vi", macd: "Mak Di", fomc: "Fed toplantısı", cpi: "enflasyon verisi" };
const PRONCS = { SOL: "Solana", SL: "zarar durdur", TP: "kâr al", OI: "açık pozisyon", ATH: "tarihi zirve", LP: "El Pi", DEX: "deks", CEX: "merkezi borsa", TGE: "Te Ge E", AI: "yapay zekâ", SEC: "Es İ Si", RSI: "Re Se İ", EMA: "E Me A", ADX: "A De İks", ATR: "A Te Re",
  FDV: "Fe De Ve", TVL: "Te Ve Le", GEX: "geks", SPX: "Es Pi Eks", PD: "piyasa değeri", HL: "Haypır likuid", ABD: "A Be De" };
const reEsc = x => x.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
let PRX = null, PRXK = "";
const pronFix = t => { const up = st.pron && typeof st.pron === "object" ? st.pron : {}; const key = Object.keys(up).join("|");
  if (!PRX || PRXK !== key) { PRXK = key; const ks = [...new Set([...Object.keys(up), ...Object.keys(PRON)])].filter(Boolean).sort((a, b) => b.length - a.length);
    PRX = [new RegExp("(?<![\\p{L}\\p{N}])(" + ks.map(reEsc).join("|") + ")(?![\\p{L}\\p{N}])", "giu"), new RegExp("(?<![\\p{L}\\p{N}])(" + Object.keys(PRONCS).join("|") + ")(?![\\p{L}\\p{N}])", "gu")]; }
  return t.replace(/\bTP\s*\/\s*SL\b/g, "kâr al ve zarar durdur").replace(/\bR\s*:\s*R\b/g, "risk ödül oranı").replace(/\bK\s*\/\s*Z\b/g, "kâr zarar").replace(/\bS&P\b/g, "Es end Pi").replace(/\bF\/K\b/g, "fiyat kazanç").replace(/(\d)\s*x\b/g, "$1 kat")
    .replace(PRX[1], (m, k) => up[k.toLocaleLowerCase("tr")] || up[k.toLowerCase()] || PRONCS[k])
    .replace(PRX[0], (m, k) => { const l = k.toLowerCase(), l2 = k.toLocaleLowerCase("tr"); return up[l2] || up[l] || PRON[l] || PRON[l2] || m; }); };
/* sesli okuma için sembolleri Türkçe söyleyişe çevir */
const EMO = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu;   /* v409: emoji okunmaz */
/* v428: emojinin yanında süs simgeleri de okunmaz (✦ ★ → ▲ ● ✓ ✕ ➤ ↻ …); ° "derece" okunur, madde/ok işaretleri kısa duraksama olur */
const SYMP = /[\u2190-\u21FF\u27F0-\u27FF\u2900-\u297F\u2022\u2023\u2043\u25B6\u25B8\u25BA\u25C0\u25C2\u25C4\u2B05-\u2B07\u2794-\u27BF]/gu;
const SYM = /[\p{So}\u2300-\u23FF\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF\u2E80-\u2E99\u3030\u303D\u203B\u2042\u221E\u00A4]/gu;
const deSym = t => String(t).replace(/(\d)\s*°\s*C\b/g, "$1 derece").replace(/°/g, " derece").replace(EMO, " ").replace(SYMP, ", ").replace(SYM, " ").replace(/[#*]{1,}(?=\s|$)/g, " ").replace(/^\s*,\s*/, "");
const sayNorm = t => pronFix(deSym(t))
  .replace(/\s*Kaynağı aç\s*/g, " ").replace(/\s+—\s+/g, ", ").replace(/(^|\s)(\d{1,2})\.\s+(?=\p{L})/gu, "$1$2, ")
  .replace(/([+−-]?)(\d[\d.,]*)\s*%/g, (m, sg, n) => (sg === "+" ? "artı " : sg ? "eksi " : "") + "yüzde " + n)
  .replace(/(\d)\s*sa\b/g, "$1 saat").replace(/(\d)\s*dk\b/g, "$1 dakika").replace(/(\d)\s*sn\b/g, "$1 saniye").replace(/\b24 sa\b/g, "24 saat")
  .replace(/~\s*/g, "yaklaşık ").replace(/≈\s*/g, "yaklaşık ")
  .replace(/([+−-])\s*%\s*(\d[\d.,]*)/g, (m, s, n) => (s === "+" ? "artı " : "eksi ") + "yüzde " + n)
  .replace(/%\s*(\d[\d.,]*)\s*[-–]\s*(\d[\d.,]*)/g, "yüzde $1 ile $2").replace(/%\s*(\d[\d.,]*)/g, "yüzde $1")
  .replace(/(\d[\d.,]*)\s*[-–]\s*(\d[\d.,]*)/g, "$1 ile $2")
  .replace(/(\d[\d.,]*)\s*Mr\b\.?/g, "$1 milyar").replace(/(\d[\d.,]*)\s*Mn\b\.?/g, "$1 milyon").replace(/(\d[\d.,]*)\s*Bin\b/g, "$1 bin")
  .replace(/\$\s*(\d[\d.,]*\d|\d)/g, "$1 dolar").replace(/(\d[\d.,]*\s*(?:bin|milyon|milyar)?)\s*\$/g, "$1 dolar").replace(/\$/g, " dolar")
  .replace(/(^|[\s(])-(\d)/g, "$1eksi $2").replace(/\bbp\b/g, "baz puan").replace(/−/g, "eksi ").replace(/\bUTC\b/g, "UTC saatiyle").replace(/\bvs\.?\b/g, "ve benzeri")
  .replace(/\s*[·•|]\s*/g, ", ").replace(/\bF&G\b/g, "korku endeksi").replace(/&/g, " ve ").replace(/[()"]/g, ", ").replace(/\s+/g, " ").replace(/\s+([,.;])/g, "$1").replace(/,+/g, ",").replace(/,\s*([.;!?])/g, "$1").replace(/,\s*$/, "").trim();
K.sayNorm = t => sayNorm(t);   /* v383: Vega da aynı telaffuzu kullanır */
/* v408: okunan parça → ekranda gösterilecek asıl cümle (mini oynatıcı "BTC"yi "Bitkoin" diye yazmasın) */
const DM = new Map(), dispOf = x => DM.get(x) || x;
const chunks = (t, max) => { const out = []; if (DM.size > 400) DM.clear();
  for (const o of String(t || "").split(/(?<=[.!?…])\s+/)) { const od = o.replace(/\s+/g, " ").trim(); if (!od) continue;
    for (const sen of sayNorm(od).split(/(?<=[.!?…])\s+/)) { let s = sen.trim(); if (!s) continue;
      while (s.length > max) { let i = s.lastIndexOf(", ", max); if (i < 40) i = s.lastIndexOf(" ", max); if (i < 20) i = max; const pc = s.slice(0, i + 1).trim(); DM.set(pc, od); out.push(pc); s = s.slice(i + 1).trim(); }
      if (s) { DM.set(s, od); out.push(s); } } } return out; };
/* alttaki mini oynatıcı: panel küçültülünce Cyra konuşmaya devam eder, sekmeler gezilebilir */
const mini = document.createElement("div"); mini.className = "cymini"; mini.hidden = true;
mini.innerHTML = `<button type="button" class="cymx" data-cym="up" aria-label="Cyra'yı büyüt"><img class="cyavi" src="${esc(K.root.querySelector(".cyavi")?.src || "icons/brand/cyra-3.jpg")}" alt="" width="30" height="30"><span class="cymt"><b>Cyra anlatıyor</b><span class="cymc"></span></span></button><button type="button" class="btn sm" data-cym="pp" aria-label="Duraklat">⏸</button><button type="button" class="btn sm" data-cym="st" aria-label="Sesi durdur">⏹</button>`;
K.root.insertBefore(mini, K.root.querySelector(".cyfab"));
const ui = () => { K.root.classList.toggle("cyspeak", V.on); const b = K.root.querySelector("[data-cy=\"stop\"]"); if (b) b.hidden = !V.on;
  mini.hidden = !V.on || K.isOpen(); if (!V.on) V.paused = false;
  const im = mini.querySelector(".cyavi"), fa = K.root.querySelector(".cyfab .cyavi"); if (im && fa && im.src !== fa.src) im.src = fa.src;
  mini.querySelector(".cymc").textContent = dispOf(V.cur || ""); const pp = mini.querySelector('[data-cym="pp"]'); pp.textContent = V.paused ? "▶" : "⏸"; pp.setAttribute("aria-label", V.paused ? "Devam et" : "Duraklat"); };
const pause = v => { V.paused = v;
  try { if (V.elOn && WA.on) { v ? WA.pause() : WA.resume(); }
    else if ((st.voice === "arka" || V.bgA || V.elOn) && V.au?.src) { v ? V.au.pause() : V.au.play().catch(() => { }); }
    else if (V.sq) { if (v) { V.gen++; V.ss?.cancel(); if (V.cur) V.sq.unshift(V.cur); } else { const g = ++V.gen; nextCihaz(g); } } } catch { }
  try { navigator.mediaSession.playbackState = v ? "paused" : "playing"; } catch { } ui(); };
mini.addEventListener("click", e => { const k = e.target.closest("[data-cym]")?.dataset.cym; if (k === "up") K.open(true); else if (k === "pp") pause(!V.paused); else if (k === "st") stop(); });
K.root.addEventListener("cytoggle", ui); setInterval(() => { if (V.on) ui(); }, 1500);
/* panel açıkken sekme gezinmesine dokunulursa Cyra alta iner (konuşma sürer) */
document.addEventListener("click", e => { if (!K.isOpen() || K.root.contains(e.target)) return; if (e.target.closest("#botNav, #tabs, #tabSheet, nav, .side")) { K.open(false); ui(); } }, true);
const media = on => { try { if (!("mediaSession" in navigator)) return; if (!on) { navigator.mediaSession.playbackState = "none"; PA.cyraMusic?.remedia?.(); PA.cyraBg?.remedia?.(); return; }
  navigator.mediaSession.metadata = new MediaMetadata({ title: "Cyra · brifing", artist: "Cybernetic", artwork: PA.cyraArt?.() || [{ src: "icons/brand/cyra-3.jpg", sizes: "192x192", type: "image/jpeg" }] });
  navigator.mediaSession.playbackState = "playing";
  navigator.mediaSession.setActionHandler("pause", () => pause(true));
  navigator.mediaSession.setActionHandler("play", () => pause(false));
  navigator.mediaSession.setActionHandler("stop", stop); } catch { } };
function stop() { refPol(false); V.q = []; V.sq = []; V.elOn = 0; V.eq = []; V.elNext = null; try { V.elAb?.abort(); } catch { } if (V.elUrl) { try { URL.revokeObjectURL(V.elUrl); } catch { } V.elUrl = ""; } V.gen = (V.gen || 0) + 1; V.on = false; V.paused = false; V.cur = ""; WA.stop(); try { V.ss?.cancel(); } catch { } if (V.au) { V.au.pause(); V.au.removeAttribute("src"); } media(false); ui(); }
/* Google sesi: iki sunucu sırayla denenir; istek "yönlendiren" (Referer) başlığı olmadan gider (Google, başka siteden gelen isteği geri çevirebiliyor) */
/* v410: Google, istekte site adresi (Referer) varsa 404 döndürüyor → sayfa genelinde no-referrer (index.html), sunucular sırayla */
const GH = ["https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=tr&client=gtx&q=", "https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=tr&client=tw-ob&q=", "https://translate.google.com/translate_tts?ie=UTF-8&tl=tr&client=tw-ob&q="];
const ttsUrl = t => GH[V.gh || 0] + encodeURIComponent(t);
const refPol = on => { try { let m = document.querySelector('meta[name="referrer"]'); if (!m) { if (!on) return; m = document.createElement("meta"); m.name = "referrer"; document.head.appendChild(m); } m.content = "no-referrer"; } catch { } };   /* v410: hep kapalı (geri açılınca Google 404 veriyordu) */
const gTry = id => { if (id !== V.tid || V.fdone === id || !V.on) return; V.fdone = id; const rest = [V.cur, ...V.q].filter(Boolean); V.q = []; try { V.au.pause(); } catch { } gFail(rest); };
/* v415: Web Audio çalar. Android'de <audio> telefonun ses odağını alıp açık YouTube/Spotify'ı DURDURUYOR; Web Audio ses odağı istemiyor
   (açık video/müzik sürer, Cyra üstüne konuşur). Yalnızca uygulama ekrandayken (arka planda <audio> gerekir). Ayar: st.noDuck (vars. açık). */
const WA = { ctx: null, src: null, on: false, paused: false, tok: 0, blobs: new Map() };
WA.get = () => { if (!WA.ctx) { try { const AC = window.AudioContext || window.webkitAudioContext; WA.ctx = AC ? new AC() : null; } catch { WA.ctx = null; } } return WA.ctx; };
WA.ok = () => st.noDuck !== false && !document.hidden && !!(window.AudioContext || window.webkitAudioContext);
WA.unlock = () => { try { const c = WA.get(); if (c && c.state === "suspended" && !WA.paused) c.resume().catch(() => { }); } catch { } };
WA.stop = () => { const s = WA.src; WA.src = null; WA.on = false; WA.paused = false; WA.tok++; if (s) try { s.stop(); } catch { } try { if (WA.ctx?.state === "suspended") WA.ctx.resume().catch(() => { }); } catch { } };
WA.pause = () => { WA.paused = true; try { WA.ctx?.suspend(); } catch { } };
WA.resume = () => { WA.paused = false; try { WA.ctx?.resume(); } catch { } };
/* çözer ve çalar; bitince "end", durdurulunca "stop" döner; çözülemezse hata atar (çağıran <audio>'ya düşer) */
WA.play = async (url, rate) => { const c = WA.get(); if (!c) throw new Error("Web Audio yok"); WA.stop(); const tok = WA.tok;
  const bl = url instanceof Blob ? url : WA.blobs.get(url); if (!bl) throw new Error("ses verisi yok");   /* CSP blob: adresinden fetch'e izin vermez: veriyi doğrudan çöz */
  const ab = await c.decodeAudioData(await bl.arrayBuffer()); if (tok !== WA.tok) return "stop";
  if (c.state === "suspended" && !WA.paused) await c.resume().catch(() => { });
  return new Promise(res => { const s = c.createBufferSource(); s.buffer = ab; s.playbackRate.value = rate || 1; s.connect(c.destination);
    s.onended = () => { if (WA.src === s) { WA.src = null; WA.on = false; } res(tok === WA.tok ? "end" : "stop"); }; WA.src = s; WA.on = true; s.start(); }); };
PA.cyraWA = WA;
function mkAudio() { V.au = new Audio(); V.au.preload = "auto"; V.au.addEventListener("ended", () => V.on && (st.voice === "arka" || V.viaG || V.bgA) && !/^blob:/.test(V.au.src) && nextArka());
  V.au.addEventListener("ended", () => { if (V.on && V.elOn && V.elUrl && V.au.src === V.elUrl) nextEl(V.gen); });
  V.au.addEventListener("playing", () => { if (!/^blob:/.test(V.au.src)) { V.gOk = 1; V.gErr = ""; } });
  V.au.addEventListener("error", () => { if (/^blob:/.test(V.au.src || "") || !V.au.getAttribute("src")) return; V.gErr = "ses dosyası alınamadı" + (V.au.error?.code ? ", kod " + V.au.error.code : ""); gTry(V.tid); }); return V.au; }
/* 0,1 sn sessiz WAV (blob:): ses öğesini dokunuş anında "açmak" için */
const silentUrl = () => { if (V.sil) return V.sil; const n = 800, b = new ArrayBuffer(44 + n * 2), d = new DataView(b), w = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); d.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 16000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, "data"); d.setUint32(40, n * 2, true);
  return V.sil = URL.createObjectURL(new Blob([b], { type: "audio/wav" })); };
const gFail = rest => { if (!V.gOk && (V.gh || 0) < GH.length - 1) { V.gh = (V.gh || 0) + 1; V.q = rest; return nextArka(); }   /* ilk sunucu hiç çalmadıysa ikincisini dene */
  if (!V.gOk) V.gh = 0; refPol(false);
  if (V.viaG) { stop(); K.add("a", `<span class="sub">Ne cihaz sesi ne Google sesi çalıştı (${diag()}). Telefonun medya sesi açık mı? Telefon Ayarları → Metin okuma (TTS) bölümünde Türkçe ses yüklü olmalı. Sonra <i>ses testi</i> yaz.</span>`); } else { V.noG = 1; if (!V.gNote) { V.gNote = 1; K.add("a", `<span class="sub">Google sesine ulaşamadım${V.gErr ? " (" + esc(V.gErr) + ")" : ""}; cihazın kendi sesiyle okuyorum.</span>`); } sayCihaz(rest.join(" ")); } };
function nextArka() {
  const t = V.q.shift(); if (!t) { stop(); return; }
  if (!V.au) mkAudio();
  V.cur = t; ui(); clearTimeout(V.aw); const sg = V.gen, id = V.tid = (V.tid || 0) + 1;
  V.aw = setTimeout(() => { if (V.on && sg === V.gen && !V.paused && V.cur === t && (V.au.paused || V.au.currentTime === 0)) { V.gErr = V.gErr || "8 saniyede başlamadı"; gTry(id); } }, 8000);
  refPol(true); V.au.src = ttsUrl(t); V.au.playbackRate = st.rate || 1; V.au.play().catch(e => { if (e?.name === "AbortError") return; V.gErr = e?.name === "NotAllowedError" ? "tarayıcı izin vermedi; bir kez 🔊 düğmesine dokun" : V.gErr || String(e?.name || "hata"); gTry(id); });
}
function sayCihaz(text) {
  if (!V.ss) { stop(); PA.toast?.("Bu tarayıcıda sesli okuma yok"); return; }
  /* motor boşsa DOKUNUŞ ANINDA (eşzamanlı) konuş: iPhone ve bazı Android'ler gecikmeli başlayan sesi engelliyor; doluysa önce iptal + kısa bekleme */
  let busy = false; try { busy = V.ss.speaking || V.ss.pending; } catch { }
  if (busy) try { V.ss.cancel(); } catch { }
  const parts = chunks(text, 160); if (!parts.length) { stop(); return; }
  V.on = true; V.paused = false; V.sq = parts; V.retry = 0; V.txtAll = text; const g = V.gen = (V.gen || 0) + 1; ui(); media(true);
  if (busy) setTimeout(() => nextCihaz(g), 150); else nextCihaz(g);
}
/* cümle duygusu: kelimelere ve noktalamaya göre ton (dp), hız çarpanı (rr) ve sonrasındaki sessizlik (gap, ms) */
const MOOD_POS = /(yüksel|artt|art[ıi]ş|kâr|kar ett|kazan|harika|süper|güzel|mükemmel|tebrik|olumlu|yeşil|rekor|zirve|başar|sevin|müjde|iyi haber|keyif|bravo|helal)/i;
const MOOD_NEG = /(düş|geriled|zarar|kayb|likidasyon|olumsuz|kırmızı|maalesef|ne yazık|korku|endişe|panik|çök|sert satış|hack|kötü haber|üzgün|üzül)/i;
const MOOD_WARN = /(dikkat|uyarı|acil|risk|stop|tehlike|önemli|sakın|unutma)/i;
function moodOf(p) { const q = /\?\s*$/.test(p), ex = /!\s*$/.test(p), pos = MOOD_POS.test(p), neg = MOOD_NEG.test(p), wr = MOOD_WARN.test(p);
  let dp = 0, rr = 1, gap = 220;
  if (pos && !neg) { dp += 0.1; rr *= 1.06; }
  else if (neg && !pos) { dp -= 0.08; rr *= 0.93; gap = 320; }
  if (wr) { dp += 0.04; rr *= 0.94; gap = Math.max(gap, 340); }
  if (q) { dp += 0.12; gap = 380; }
  if (ex) { dp += 0.08; rr *= 1.05; gap = Math.max(gap, 300); }
  if (/:\s*$/.test(p)) gap = 420;
  if (p.length > 140) { dp -= 0.03; rr *= 0.97; }
  if (/,\s*$/.test(p)) gap = 90;
  return { dp, rr, gap, pos: pos && !neg, neg: neg && !pos, wr }; }
/* cümleleri tek tek oku: Android Chrome uzun kuyrukları düşürüyor; başlamazsa bir kez yeniden dener, onend gelmezse süre bekçisi ilerletir */
function nextCihaz(g) {
  if (g !== V.gen || !V.on || V.paused) return;
  const p = V.sq.shift(); if (p == null) { V.on = false; V.cur = ""; media(false); ui(); return; }
  const u = new SpeechSynthesisUtterance(p); u.lang = "tr-TR"; const vo = V.voice || pickVoice(); if (vo) try { u.voice = vo; } catch { } u.rate = st.rate || 1; u.pitch = st.pitch || 1.08;
  /* duygulu okuma: cümlenin duygusuna göre ton, hız ve ardındaki duraklama (sevinç canlı, endişe yavaş ve alçak, uyarı vurgulu, soru yükselen) */
  let gap = 60;
  if (st.expr !== false) { const m = moodOf(p), lv = st.exprLv === 1 ? 0.6 : 1; u.pitch = Math.min(2, Math.max(0.5, u.pitch + m.dp * lv)); u.rate = Math.min(2, Math.max(0.5, u.rate * (1 + (m.rr - 1) * lv))); gap = m.gap; }
  let started = false, done = false, wd = 0;
  const end = next => { if (done) return; done = true; clearTimeout(wd); if (next && g === V.gen && V.on && !V.paused) setTimeout(() => nextCihaz(g), gap); };
  const guard = () => { wd = setTimeout(() => { if (done || g !== V.gen) return; if (V.paused) return guard();
    if (!started) { done = true; try { V.ss.cancel(); } catch { }
      if (V.retry++ < 1) { V.sq.unshift(p); setTimeout(() => nextCihaz(g), 250); }
      else if (!V.noG && navigator.onLine !== false) { /* cihaz sesi çalışmıyor: kalanını Google sesiyle oku (kişisel cümleler gizlilik ayarına göre atlanır) */
        const rest = [p, ...V.sq].filter(x => !(st.privSay && (PRIVRE.test(x) || (st.name && x.includes(st.name))))); V.sq = []; V.gen++; V.noG = 1; V.viaG = 1;
        if (!rest.length) { stop(); return; } V.q = chunks(rest.join(" "), 190); V.on = true; ui(); nextArka(); }
      else { stop(); K.add("a", `<span class="sub">Ses başlatılamadı (${diag()}).</span>`); K.add("a", `<span class="sub">Cihazın sesli okumayı başlatmadı. Bir kez 🔊 düğmesine dokunmayı dene; olmazsa Ayarlar → Cyra → Ses'te sesi “Arka planda da çalsın (Google sesi)” yap. Telefonun ayarlarında Türkçe metin okuma sesi yüklü olmalı.</span>`); } }
    else end(true); }, started ? p.length * 95 / (st.rate || 1) + 5000 : 3500); };
  u.onstart = () => { started = true; V.retry = 0; V.cur = p; ui(); clearTimeout(wd); guard(); };
  u.onend = () => end(true);
  u.onerror = e => { const er = e?.error; if (er && er !== "interrupted" && er !== "canceled") V.err = er; if (er === "interrupted" || er === "canceled") return end(false);
    if (er === "not-allowed") { end(false); stop(); K.add("a", `<span class="sub">Tarayıcı sesi başlatmama izin vermedi. Bir mesajdaki 🔊 düğmesine dokun; ondan sonra kendiliğinden okuyabilirim.</span>`); return; }
    end(true); };
  V.cur = p; ui(); guard();
  try { V.ss.resume(); } catch { }
  try { V.ss.speak(u); } catch { end(true); }
}
/* ================= ElevenLabs sesi =================
   Anahtar yalnızca bu cihazda (localStorage "pa-eleven"; yedeğe, depoya, sunucuya girmez). Okunan metin kullanıcının kendi anahtarıyla
   doğrudan api.elevenlabs.io'ya gider; ses dosyası (mp3) blob olarak tek <audio> öğesinde çalar (arka planda da sürer). */
const ELK = "pa-eleven", ELAPI = "https://api.elevenlabs.io";
const ELM = [["eleven_multilingual_v2", "Çok dilli v2 (en doğal)"], ["eleven_flash_v2_5", "Flash v2.5 (hızlı, yarı fiyat)"]];
const el = () => { try { return JSON.parse(localStorage.getItem(ELK) || "{}") || {}; } catch { return {}; } };
const elSave = o => { try { localStorage.setItem(ELK, JSON.stringify(o)); } catch { } };
const elName = c => String(c.name || "Arabella").trim() || "Arabella";
const elMsg = async r => { let s = "", m = ""; try { const j = await r.json(), d = j?.detail; if (d && typeof d === "object") { s = String(d.status || d.code || ""); m = String(d.message || ""); } else if (d) m = String(d); } catch { }
  const k = (s + " " + m).toLowerCase();
  const t = /quota/.test(k) ? "karakter kotan doldu" : /voice_not_found|voice.*not.*found/.test(k) ? "ses kimliği bulunamadı" : /missing_permissions|permission/.test(k) ? "anahtarın bu işe izni yok (Text to Speech ve Voices izni gerekir)"
    : r.status === 401 ? "anahtar geçersiz" : r.status === 402 || /payment|free_users|subscription|paid/.test(k) ? "bu ses, planında API'den kullanılamıyor (kitaplık sesleri ücretli plan ister)" : r.status === 429 ? "çok fazla istek, biraz bekle" : "HTTP " + r.status;
  if (/kotan doldu/.test(t)) elUsage();
  return t + (/kotan doldu/.test(t) && V.elRes ? " (yenilenme: " + elWhen(V.elRes) + ")" : "") + (m && !/^HTTP/.test(t) ? "" : m ? ": " + m.slice(0, 120) : ""); };
/* v411: ElevenLabs'in her hesapta (ücretsiz planda da) bulunan hazır sesleri: kimlik araması gerekmez */
const ELPRE = { jessica: "cgSgspJ2msm6clMCkdW9", laura: "FGY2WhTYpPnrIDTdsKH5", lily: "pFZP5JQG7iQjIQuC4Bku", alice: "Xb7hH8MSUJpSbSDYk0k2", matilda: "XrExE9yKIg1WjnnlVkGX", sarah: "EXAVITQu4vr4xnSDxMaL", rachel: "21m00Tcm4TlvDq8ikWAM", liam: "TX3LPaxmHKxFdv7VOQHJ" };
/* v412: Cyra'nın yedek sesi genç ve ince Jessica (Sarah olgun/kalın duyuluyordu); ton ayarı ElevenLabs'te çalışmaz, ses seçilir */
const ELF = "jessica", ELFL = "Jessica (hazır ses · genç, ince)";
const ELPICK = [["jessica", "Jessica · genç, ince"], ["laura", "Laura · neşeli"], ["lily", "Lily · yumuşak"], ["alice", "Alice · net"], ["matilda", "Matilda · sıcak"], ["sarah", "Sarah · olgun"]];
try { const c0 = JSON.parse(localStorage.getItem("pa-eleven") || "null"); if (c0 && !c0.v412) { c0.v412 = 1; if (c0.fid === ELPRE.sarah && /hazır ses/.test(c0.flabel || "")) { c0.fid = ELPRE[ELF]; c0.flabel = ELFL; } localStorage.setItem("pa-eleven", JSON.stringify(c0)); } } catch { }
PA.elPre = ELPRE;
/* ses kimliği: elle girilen → önceki arama → hazır ses → hesabındaki sesler → ses kitaplığı (ada göre); bulunamazsa hazır Sarah */
async function elVoice() { try { return await elVoice0(); } catch (e) { if (/geçersiz|ulaşılamadı/.test(String(e?.message || "")) || e?.name === "AbortError") throw e;
  const c = el(); c.fid = ELPRE[ELF]; c.fname = elName(c); c.flabel = ELFL; c.lib = 0; elSave(c);
  if (!V.elNote) { V.elNote = 1; K.add("a", `<span class="sub">“${esc(elName(c))}” sesine hesabından ulaşamadım (${esc(String(e?.message || e).slice(0, 120))}); ElevenLabs'in hazır sesi <b>Jessica</b> ile okuyorum. Ayarlar → Cyra → Ses → ElevenLabs'ten ses adını değiştirebilirsin.</span>`); }
  setTimeout(() => K.drawSet?.(), 50); return ELPRE[ELF]; } }
async function elVoice0() { const c = el(); if (c.vid) return c.vid; const name = elName(c); if (c.fid && c.fname === name) return c.fid;
  if (ELPRE[name.toLowerCase()]) return ELPRE[name.toLowerCase()];
  const h = { "xi-api-key": c.key }, n = name.toLowerCase(), q = encodeURIComponent(name);
  const pick = vs => vs.find(v => String(v.name || "").toLowerCase() === n) || vs.find(v => String(v.name || "").toLowerCase().startsWith(n)) || vs.find(v => String(v.name || "").toLowerCase().includes(n));
  let v = null, lib = 0, last = "";
  for (const u of [`/v2/voices?search=${q}&page_size=50`, "/v1/voices", `/v1/shared-voices?search=${q}&page_size=30`]) {
    try { const r = await fetch(ELAPI + u, { headers: h, referrerPolicy: "no-referrer", signal: V.elAb?.signal }); if (!r.ok) { last = await elMsg(r); if (/geçersiz/.test(last)) break; continue; }
      v = pick((await r.json())?.voices || []); if (v) { lib = /shared/.test(u) ? 1 : 0; break; } } catch (e) { if (e?.name === "AbortError") throw e; last = "ElevenLabs'e ulaşılamadı"; } }
  if (!v?.voice_id) throw new Error(/geçersiz/.test(last) ? last : last && !/^HTTP 404/.test(last) ? `ses listesi okunamadı (${last}); ses kimliğini elle gir` : `"${name}" adlı ses bulunamadı; ElevenLabs'te Voice Library'den "Add to My Voices" yap ya da ses kimliğini gir`);
  const c2 = el(); c2.fid = v.voice_id; c2.fname = name; c2.flabel = String(v.name || name).slice(0, 60); c2.lib = lib; elSave(c2); setTimeout(() => K.drawSet?.(), 50); return v.voice_id; }
async function elTts(t) { const c = el(), vid = await elVoice(), model = c.model || ELM[0][0], sp = Math.min(1.2, Math.max(0.7, st.rate || 1)); V.elPr = (st.rate || 1) / sp;
  const body = { text: t, model_id: model, voice_settings: { stability: st.expr === false ? 0.45 : 0.32, similarity_boost: 0.8, style: st.expr === false ? 0.25 : ((m => m.pos || m.neg || m.wr ? 0.55 : 0.42)(moodOf(t))), use_speaker_boost: true, speed: sp } }; if (/v2_5/.test(model)) body.language_code = "tr";
  const go = b => fetch(`${ELAPI}/v1/text-to-speech/${encodeURIComponent(vid)}?output_format=mp3_44100_128`, { method: "POST", headers: { "xi-api-key": c.key, "content-type": "application/json", accept: "audio/mpeg" }, body: JSON.stringify(b), referrerPolicy: "no-referrer", signal: V.elAb?.signal });
  let r = await go(body);
  if (!r.ok && [401, 402, 403, 404].includes(r.status) && vid !== ELPRE[ELF] && !c.vid) { const m = await elMsg(r.clone());   /* kitaplık sesi ücretli plan ister / bulunamadı → hazır Jessica */
    if (!/geçersiz/.test(m)) { const c2 = el(); c2.fid = ELPRE[ELF]; c2.fname = elName(c2); c2.flabel = ELFL; elSave(c2);
      if (!V.elNote) { V.elNote = 1; K.add("a", `<span class="sub">“${esc(elName(c2))}” sesi planında kullanılamıyor (${esc(m.slice(0, 100))}); hazır ses <b>Jessica</b> ile okuyorum.</span>`); }
      return elTts(t); } }
  if (r.status === 400 || r.status === 422) { const r2 = await go({ text: t, model_id: model }); if (r2.ok) r = r2; }   /* ayar alanı kabul edilmediyse sade istekle bir kez daha */
  if (!r.ok) { if (r.status === 404 || r.status === 400) { const c2 = el(); if (!c2.vid && c2.fid) { delete c2.fid; elSave(c2); } } throw new Error(await elMsg(r)); }
  V.elChars = (V.elChars || 0) + t.length; const bl = await r.blob(), u = URL.createObjectURL(bl); WA.blobs.set(u, bl); if (WA.blobs.size > 6) WA.blobs.delete(WA.blobs.keys().next().value); return u; }
const elGet = (t, g) => elTts(t).then(u => { if (g !== V.gen) { try { URL.revokeObjectURL(u); } catch { } return { x: 1 }; } return { u }; }, e => ({ e: e?.name === "AbortError" ? "" : String(e?.message || e || "hata").replace(/^TypeError.*|Failed to fetch.*/i, "ElevenLabs'e ulaşılamadı") }));
/* ilk parça kısa (çabuk başlasın), sonrakiler ~700 karakter (doğal vurgu, az istek) */
const elChunks = text => { const out = []; let cur = "", cd = []; const fin = () => { out.push(cur); DM.set(cur, [...new Set(cd)].join(" ")); };
  for (const s of chunks(text, 400)) { const max = out.length ? 700 : 220; if (cur && (cur + " " + s).length > max) { fin(); cur = s; cd = [dispOf(s)]; } else { cur = cur ? cur + " " + s : s; cd.push(dispOf(s)); } } if (cur) fin(); return out; };
function elFail(msg, rest) { const txt = (rest || []).filter(Boolean).join(" "); V.elErr = msg; stop();
  if (msg && V.elNote !== msg) { V.elNote = msg; K.add("a", `<span class="sub">ElevenLabs sesi çalışmadı (${esc(msg)}); cihazın sesiyle devam ediyorum. Ayarlar → Cyra → Ses bölümünden kontrol edebilirsin.</span>`); PA.toast?.("ElevenLabs: " + msg); }
  if (msg && txt) sayCihaz(txt); K.drawSet?.(); }
async function nextEl(g) {
  if (g !== V.gen || !V.elOn) return;
  const t = V.eq.shift(); if (t == null) { stop(); return; }
  V.cur = t; ui();
  const r = await (V.elNext && V.elNext.t === t ? V.elNext.p : elGet(t, g)); if (r.x) return;
  if (g !== V.gen || !V.elOn) { if (r.u) try { URL.revokeObjectURL(r.u); } catch { } return; }
  if (r.u == null) return elFail(r.e, [t, ...V.eq]);
  V.elNext = V.eq[0] ? { t: V.eq[0], p: elGet(V.eq[0], g) } : null; V.elErr = "";
  if (V.elUrl) try { URL.revokeObjectURL(V.elUrl); } catch { } V.elUrl = r.u;
  if (WA.ok()) { /* v415: açık YouTube/müzik durmasın */
    try { const how = await WA.play(r.u, V.elPr || 1); if (how === "end" && g === V.gen && V.elOn) nextEl(g); return; } catch { if (g !== V.gen || !V.elOn) return; } }
  V.au.src = r.u; V.au.playbackRate = V.elPr || 1; if (V.paused) return;
  V.au.play().catch(e => { if (e?.name === "AbortError" || g !== V.gen) return; elFail(e?.name === "NotAllowedError" ? "tarayıcı sesi başlatmama izin vermedi; bir mesajdaki 🔊 düğmesine dokun" : "ses çalınamadı", [t, ...V.eq]); });
}
function sayEl(text) { const parts = elChunks(text); if (!parts.length) return;
  if (!V.au) mkAudio();
  if (WA.ok()) WA.unlock(); else if (!V.auPrimed) { try { V.au.src = silentUrl(); V.au.play().catch(() => { }); } catch { } V.auPrimed = 1; }   /* dokunuş anında ses öğesini aç (ses dosyası ~1 sn sonra gelir) */
  V.eq = parts; V.elOn = 1; V.on = true; V.paused = false; V.elNext = null; try { V.elAb = new AbortController(); } catch { V.elAb = null; } ui(); media(true); nextEl(V.gen); }
const elUsage = async () => { try { const r = await fetch(ELAPI + "/v1/user/subscription", { headers: { "xi-api-key": el().key }, referrerPolicy: "no-referrer" }); if (!r.ok) return; const j = await r.json();
  if (j?.character_limit) { const rs = +j.next_character_count_reset_unix || 0; V.elRes = rs ? rs * 1000 : 0; V.elLeft = Math.max(0, (+j.character_limit) - (+j.character_count || 0)); V.elTier = String(j.tier || "");
    V.elUse = `${(+j.character_count || 0).toLocaleString("tr-TR")} / ${(+j.character_limit).toLocaleString("tr-TR")} karakter (bu dönem)${V.elRes ? ", yenilenme " + elWhen(V.elRes) : ""}`; K.drawSet?.(); } return j; } catch { } };
/* v413: kredi (karakter) yenilenme zamanı Türkiye saatiyle */
const elWhen = ms => { const d = new Date(ms); return d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", weekday: "long", hour: "2-digit", minute: "2-digit" }) + " (UTC+3)"; };
const elLeftTxt = ms => { const x = ms - Date.now(); if (x <= 0) return "yenilenme zamanı geçti; birkaç dakika içinde gelmesi gerekir"; const h = Math.floor(x / 36e5), m = Math.round(x % 36e5 / 6e4); return (h >= 24 ? Math.floor(h / 24) + " gün " + (h % 24) + " saat" : h ? h + " saat " + m + " dakika" : m + " dakika") + " sonra"; };
K.elCredit = async () => { if (!el().key) return null; const j = await elUsage(); return j ? { reset: V.elRes, left: V.elLeft, use: V.elUse, tier: V.elTier } : null; };
/* parts: [{t, p}] (p = kişisel); ya da düz metin */
function speak(parts) { if (!PA.cyraAudioOk?.()) return; /* v453: bu oturumda Cyra'ya dokunulmadan konuşmaz (açık YouTube/Spotify sesi kısılmasın) */
  V.spokeAt = Date.now();
  if ((K.muteTill || 0) > Date.now()) return;   /* rutin sırasında kendiliğinden konuşma yok (v351) */
  if (st.voice === "kapali" && !V.force) return;
  if (typeof parts === "string") parts = [{ t: parts, p: false }];
  stop(); V.viaG = 0; V.noG = 0; const eleven = st.voice === "eleven" && !!el().key, arka = st.voice === "arka" || (st.voice === "cihaz" && document.hidden && navigator.onLine !== false);   /* v352: Android arka plandaki sayfada cihaz sesini susturur → ses dosyası (Google) */
  const ext = (arka || eleven) && st.privSay;
  let text = parts.filter(x => !(ext && x.p && PRIVRE.test(x.t))).map(x => ext ? noName(x.t) : x.t).join(" ").replace(/\s+/g, " ").trim();
  if (!text) { /* v414: hepsi kişiselse sessiz kalma: telefonun kendi sesiyle oku (metin cihazdan çıkmaz) */
    const all = parts.map(x => x.t).join(" ").replace(/\s+/g, " ").trim(); if (!all) return;
    if (!document.hidden) return sayCihaz(all);
    return; }
  V.bgA = arka && st.voice !== "arka";
  if (eleven) return sayEl(text);
  if (!arka) return sayCihaz(text);
  V.q = chunks(text, 190); V.on = true; ui(); media(true); nextArka();
}
/* v349: yalnızca Cyra paneline dokununca (eskiden uygulamadaki ilk dokunuşta sessiz konuşma çalıp telefonda çalan müziği durduruyordu) */
const unlock = e => { if (!e?.target?.closest?.("#cyra") || st.voice === "kapali") return; if (st.voice === "eleven" && el().key && WA.ok()) { WA.unlock(); return; } document.removeEventListener("pointerdown", unlock, true);
  try { if (V.ss && !V.on) { const u = new SpeechSynthesisUtterance("."); u.volume = 0; u.lang = "tr-TR"; V.ss.speak(u); } } catch { } };
const diag = () => { const vs = V.ss?.getVoices?.() || [], tr = vs.filter(v => /^tr/i.test(v.lang)); const ua = navigator.userAgent;
  return `motor ${V.ss ? "var" : "yok"} · ses ${vs.length}, Türkçe ${tr.length} · ${/iPhone|iPad/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : "masaüstü"}${matchMedia("(display-mode: standalone)").matches ? " · ana ekran uygulaması" : ""}${V.err ? " · hata: " + esc(V.err) : ""}`; };
document.addEventListener("pointerdown", unlock, true);
/* kullanıcı mesaj gönderirken (dokunuş anında) ses motorlarını aç: telefonlar dokunuştan saniyeler sonra başlayan sesi engelleyebiliyor */
K.prime = q => { try { const n = K.norm(q).replace(/^(?:hey |selam )?cyra[\s,:]*/, "");
    const want = READ.test(n) || /^(dinle|sesli oku|ses testi|sesi dene)/.test(n);
    if (!want && (st.voice === "kapali" || !st.sayAll)) return; /* v349: Cyra konuşmayacaksa ses odağını alma (telefonda çalan müzik durmasın) */
    const elv = st.voice === "eleven" && !!el().key && WA.ok();
    if (elv) { WA.unlock(); if (!want) return; } /* v415: ElevenLabs Web Audio ile çalacak: telefon sesine (TTS) ve <audio>'ya dokunma, açık YouTube durmasın */
    if (V.ss && (want || !V.primed || (st.sayAll && !V.on))) { if (!V.on) try { V.ss.cancel(); } catch { } const u = new SpeechSynthesisUtterance(want ? "Tamam." : " "); u.lang = "tr-TR"; if (!want) u.volume = 0; const vo = V.voice || pickVoice(); if (vo) u.voice = vo; u.rate = st.rate || 1; V.ss.speak(u); V.primed = 1; }
    if (!elv && !V.auPrimed && !V.on) { const a = V.au || mkAudio(); a.src = silentUrl(); a.play().catch(() => { }); V.auPrimed = 1; }
  } catch { } };
/* her yanıtı sesli oku (st.sayAll): yanıt yazılınca hemen okunur; kendi okuyan yanıtlar (brifing, oku) tekrar okunmaz */
/* v421: mesajları konuşmacıya böl: Vega kısmı Vega'nın sesiyle, "Cyra:" eki ve diğerleri Cyra'nın sesiyle */
function segsOf(M) { const segs = []; const push = (s, t) => { t = String(t || "").replace(/\s*Claude ile yanıtlandı\s*$/, "").replace(/\s*(🔊 )?(Dinle|Vega söylesin|Vega anlatsın)\s*$/, "").trim(); if (t) segs.push({ s, t }); };
  for (const x of M) { const h = String(x.h || "");
    if (/alt="Vega"/.test(h)) { const i = h.indexOf("<b>Cyra:</b>"); const vh = (i >= 0 ? h.slice(0, i) : h).replace(/<b style="color:#22d3ee">Vega<\/b>\s*<span class="sub">[^<]*<\/span>/, " ");
      push("vega", stripH(vh)); if (i >= 0) push("cyra", stripH(h.slice(i + 12))); }
    else push("cyra", stripH(h)); }
  return segs; }
async function playSegs(segs, force) { const vg = PA.cyraVega?.vegaSay;
  if (!vg || !segs.some(x => x.s === "vega")) { const f = V.force; if (force) V.force = true; speak(privParts(segs.map(x => x.t).join(" "))); V.force = f; return; }
  const g = ++afterGen; afterOn = true;
  try { for (const x of segs) { if (g !== afterGen) return;
      if (x.s === "vega") { if (force) vg.force = 1; vg(x.t); } else { const f = V.force; if (force) V.force = true; speak(privParts(x.t)); V.force = f; }
      const busy = () => x.s === "vega" ? !!vg.busy?.() : !!V.on; let idle = 0; const t1 = Date.now(); await new Promise(r => setTimeout(r, 400));
      while (g === afterGen && Date.now() - t1 < 90e3) { await new Promise(r => setTimeout(r, 250)); if (busy()) idle = 0; else if ((idle += 250) >= 900) break; } } }
  finally { if (g === afterGen) afterOn = false; } }
/* force: sesle sorulan soru (ayar kapalı olsa da okunur) */
K.after = async (from, t0, force) => { try { if (!force && (!st.sayAll || st.voice === "kapali")) return;
    const akey = from + ":" + (st.msgs[from - 1]?.at || ""); if (K.afterKey === akey) return;   /* aynı yanıt bir kez okunur */
    for (let k = 0; k < 240 && briefBusy; k++) await new Promise(r => setTimeout(r, 250));
    if (t0 && (V.spokeAt || 0) >= t0) return;
    if (t0 && (K.quietAt || 0) >= t0) return;
    const M = st.msgs.slice(from).filter(x => x.r === "a" && !/^<span class="sub">[^<]*…<\/span>$/.test(x.h || "") && !/(düşünüyorum|hazırlıyorum|bakıyorum)…/.test(x.h || "") && !/Vega'yı çağırıyorum/.test(x.h || ""));
    if (!M.length) return;
    K.afterKey = akey; K.afterSpokeAt = Date.now();
    if (M.some(x => /class="cyduo"/.test(x.h || ""))) { if (!t0 || (K.vgSpokeAt || 0) < t0) PA.cyraDuo?.play?.(); return; }   /* Cyra ↔ Vega sohbeti iki sesle */
    if (t0 && (K.vgSpokeAt || 0) >= t0) return;   /* Vega bu yanıtı zaten kendisi okudu (sesle sorulan soru) */
    const segs = segsOf(M); if (segs.length) await playSegs(segs, force);
  } catch { } };
let afterGen = 0, afterOn = false;
/* v421: ortak "biri konuşuyor" sinyali (Cyra, Vega ya da sıralı okuma): mikrofon, yeniden okuma, müzik ve radyo buna bakar */
PA.cyraAnySpeaking = () => !!V.on || afterOn || !!PA.cyraVega?.vegaSay?.busy?.();
PA.cyraSay = speak; PA.cyraStop = stop; PA.cyraSpeaking = () => !!V.on;
PA.cyraVoiceName = () => { try { return (V.voice || pickVoice())?.name || ""; } catch { return ""; } };   /* v403: Vega farklı ses seçsin */
/* v414: gizlilik cümle cümle: adın çıkarılır (mesajın tamamı atlanmaz), yalnızca kişisel veri içeren cümle "kişisel" sayılır */
const PRIVRE = /pozisyon|likidasyon|kâr|zarar|portföy|bakiye|cüzdan|işlem|kazanma oran|\blong|\bshort|K\/Z|hesab|teminat|kaldıraç|puan/i;
const privParts = T => { const out = []; for (const s of String(T).split(/(?<=[.!?…:])\s+/)) { if (!s.trim()) continue; out.push({ t: s, p: PRIVRE.test(s) }); } return out; };
const noName = t => { if (!st.name) return t; const n = reEsc(st.name); return t.replace(new RegExp(`(?:,\\s*)?(?:(?:canım|sevgili|dostum)\\s+)?(?<![\\p{L}])${n}(?![\\p{L}])(?:\\s+canım)?(?:\\s*,)?`, "giu"), " ").replace(/\s+([,.!?])/g, "$1").replace(/^\s*,\s*/, "").replace(/\s{2,}/g, " ").trim(); };
K.privParts = privParts;
K.ACTS.say = v => { const m = st.msgs[+v]; if (!m) return;
  if (/class="cyduo"/.test(m.h || "")) { PA.cyraDuo?.play?.(); return; }
  playSegs(segsOf([m]), true); };   /* v421: Vega'nın mesajı Vega'nın sesiyle */
K.ACTS.stop = stop;
/* başlığa durdur düğmesi */
const hd = K.root.querySelector(".cyhd"); if (hd && !hd.querySelector('[data-cy="stop"]')) { const b = document.createElement("button"); b.type = "button"; b.className = "cyib"; b.dataset.cy = "stop"; b.hidden = true; b.title = "Sesi durdur"; b.textContent = "⏹"; b.setAttribute("aria-label", "Sesi durdur"); hd.insertBefore(b, hd.querySelector('[data-cy="cl"]')); }
K.root.addEventListener("click", e => { if (e.target.closest('[data-cy="stop"]')) { e.stopPropagation(); stop(); } }, true);

/* ================= GELİŞME TOPLAMA ================= */
const PX = {};   /* coin → [[t, fiyat]] son ~80 dk (yalnızca bellekte) */
const watchCoins = () => { const s = new Set(["BTC", "ETH"]); try { (PA.watch?.list("crypto") || []).forEach(c => s.add(String(c).toUpperCase())); } catch { }
  try { (PA.hlAcct?.livePositions?.() || []).forEach(p => s.add(String(p.coin).replace(/^k/, "").toUpperCase())); } catch { } return [...s].slice(0, 30); };
let first = !st.init;
const pushF = (id, k, txt, go, prio) => { if (st.seen[id]) return 0; st.seen[id] = Date.now(); if (first && k !== "bulten") return 0; st.feed.push({ id, t: Date.now(), k, txt, go, prio: prio || 1, nu: 1 });
  /* arka plandayken önemli gelişme bildirimle gelir (kilit ekranında kişisel tutar görünmesin diye pozisyon bildirimleri sayısız) */
  if (document.hidden && st.bg !== false && (prio || 1) >= 2 && k !== "bulten") try { PA.notify?.("cyra-" + id, "Cyra" + (k === "ani" ? " · ani hareket" : k === "haber" ? " · önemli haber" : k === "poz" || k === "liq" ? " · pozisyon" : ""), k === "poz" || k === "liq" ? "Pozisyonlarında dikkat etmen gereken bir gelişme var." : String(txt || "").slice(0, 160), 2); } catch { }
  return 1; };
async function ctxMap() { const out = {}; try { const [meta, ctxs] = await PA.hlCtx("", 30e3) || []; (meta?.universe || []).forEach((u, i) => { const c = ctxs[i] || {}; const px = +(c.midPx || c.markPx), pv = +c.prevDayPx; const nm0 = u.name.startsWith("k") && /^k[A-Z]/.test(u.name) ? u.name.slice(1) : u.name;
  out[nm0] = { px: u.name !== nm0 ? px / 1000 : px, ch: pv ? (px / pv - 1) * 100 : null, vol: +c.dayNtlVlm || 0 }; }); } catch { } return out; }
let scanBusy = false;
async function scan() { if (scanBusy) return; scanBusy = true; try { await scan0(); } catch { } finally { scanBusy = false; } }
async function scan0() {
  let n = 0; const now = Date.now(), hr = Math.floor(now / 36e5), day = new Date(now).toISOString().slice(0, 10);
  /* 1) günlük Claude bülteni */
  const I = PA.M?.intel; if (I?.updated) n += pushF("intel:" + I.updated, "bulten", `Günlük bülteni okudum, sana anlatmaya hazırım${I.stance?.label ? ": " + I.stance.label : ""}.`, "brief", 3);
  /* 1b) sabah brifingi: günün ilk açılışında (cihaz saatiyle 05:00'ten sonra) bir kez; panel açılınca kendiliğinden anlatılır */
  { const dk = dayKey(); if (new Date().getHours() >= 5 && st.morn !== dk && st.mornOn !== false) { st.morn = dk; st.mornDue = dk;
      n += pushF("sabah:" + dk, "bulten", `${greet()}${st.name ? " " + st.name : ""}! Haberleri, piyasayı ve uygulamadaki verilerini taradım; günün brifingi hazır. Dokun, anlatayım.`, "brief", 3);
      try { PA.notify?.("cyra-sabah-" + dk, "Cyra · günün brifingi hazır", "Haberleri ve verilerini taradım; dokun, anlatayım.", 12); } catch { } } }
  /* 2) önemli haberler (son 6 sa) */
  try { (PA.sdTop?.() || []).filter(i => i.imp >= 6 && now / 1000 - i.t < 6 * 3600).slice(0, 6).forEach(i => { n += pushF("n:" + (i.id || i.title), "haber", tr(i.title, 200), i.url ? "url:" + i.url : null, i.imp >= 7 ? 2 : 1); }); } catch { }
  /* 3) izlediğin coinler + pozisyon coinleri: ani hareket */
  const M = await ctxMap(); const coins = watchCoins();
  for (const c of coins) { const m = M[c]; if (!m?.px) continue; const a = PX[c] = PX[c] || []; a.push([now, m.px]); while (a.length && now - a[0][0] > 80 * 6e4) a.shift();
    const big = c === "BTC" || c === "ETH" ? 2.5 : 4; const old = a.find(x => now - x[0] >= 50 * 6e4);
    if (old) { const d = (m.px / old[1] - 1) * 100; if (Math.abs(d) >= big) n += pushF(`ani:${c}:${d > 0 ? "u" : "d"}:${Math.floor(hr / 2)}`, "ani", `${c} son 1 saatte ${pcs(d)} (${pxs(m.px)}).`, "asset:" + c, 2); }
    if (m.ch != null && Math.abs(m.ch) >= (big * 3)) n += pushF(`d24:${c}:${m.ch > 0 ? "u" : "d"}:${day}`, "ani", `${c} 24 saatte ${pcs(m.ch)} (${pxs(m.px)}).`, "asset:" + c, 1); }
  /* 4) pozisyonlar */
  const A = PA.hlAcct; if (A?.st) { const P = A.livePositions?.() || []; const set = P.map(p => p.coin).sort().join(",");
    if (st.posSet != null && st.posSet !== set) { const was = new Set(st.posSet ? st.posSet.split(",") : []), is = new Set(P.map(p => p.coin));
      is.forEach(c => { if (!was.has(c)) { const p = P.find(x => x.coin === c); n += pushF(`po:${c}:${set}`, "poz", `${c} ${p.szi > 0 ? "long" : "short"} pozisyonu açıldı (${usd(Math.abs(p.szi * p.mark))}).`, "go:panel", 2); } });
      was.forEach(c => { if (c && !is.has(c)) n += pushF(`pc:${c}:${set}`, "poz", `${c} pozisyonu kapandı.`, "go:panel", 2); }); }
    st.posSet = set;
    P.forEach(p => { if (p.toLiq != null && p.toLiq < 8) n += pushF(`liq:${p.coin}:${hr}`, "poz", `Dikkat: ${p.coin} pozisyonun likidasyona %${f2(p.toLiq, 1)} uzakta.`, "go:panel", 3); }); }
  if (first) { st.init = 1; first = false; }
  /* eski kayıtları buda */
  for (const k in st.seen) if (now - st.seen[k] > 4 * 864e5) delete st.seen[k];
  st.feed = st.feed.slice(-60); K.save(); badge();
  if (n) { const fresh = st.feed.filter(f => f.nu).slice(-1)[0]; if (K.isOpen() && !document.hidden) showNew(true); else if (fresh && !document.hidden) peek(fresh); }
}
const unseen = () => st.feed.filter(f => f.nu);

/* ================= ROZET + ÖNİZLEME ================= */
const fab = K.root.querySelector(".cyfab");
const bdg = document.createElement("span"); bdg.className = "cybdg"; bdg.hidden = true; fab.appendChild(bdg);
const pk = document.createElement("button"); pk.type = "button"; pk.className = "cypeek"; pk.hidden = true; K.root.insertBefore(pk, fab);
function badge() { const u = unseen().length; bdg.hidden = !u; bdg.textContent = u > 9 ? "9+" : String(u); fab.classList.toggle("cyring", !!u); }
let pkT = 0;
function peek(f) { if (!st.peek || K.isOpen() || K.root.classList.contains("cyoff")) return; const u = unseen().length;
  pk.innerHTML = `<b>Cyra</b> · ${u > 1 ? u + " yeni gelişme" : "yeni gelişme"}<br><span>${esc(f.txt)}</span>`; pk.hidden = false; clearTimeout(pkT); pkT = setTimeout(() => { pk.hidden = true; }, 9000); }
pk.addEventListener("click", () => { pk.hidden = true; K.open(true); });

/* ================= BRİFİNG ================= */
const dayKey = () => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
K.OPENF.push(() => setTimeout(() => { if (st.mornDue && st.mornDue === dayKey() && !briefBusy) { st.mornDue = ""; K.save(); brief(true); } }, 900));
const greet = () => { const h = new Date().getHours(); return h < 5 ? "İyi geceler" : h < 11 ? "Günaydın" : h < 17 ? "İyi günler" : h < 22 ? "İyi akşamlar" : "İyi geceler"; };
const sent = (t, n) => { const s = String(t || "").split(/(?<=[.!?])\s+/).filter(Boolean); return s.slice(0, n).join(" "); };
const goBtn = g => !g ? "" : g === "brief" ? K.act("Brifingi anlat", "brief:1") : g.startsWith("url:") ? `<a class="btn sm cyact" href="${esc(PA.safeUrl ? PA.safeUrl(g.slice(4)) : g.slice(4))}" target="_blank" rel="noopener">Haberi aç</a>` : g.startsWith("asset:") ? K.act(g.slice(6) + " grafiği", g) : g.startsWith("go:") ? K.act("Aç", g) : "";
const band = x => x <= -0.5 ? "belirgin olumsuz" : x < -0.1 ? "hafif olumsuz" : x <= 0.1 ? "nötr" : x < 0.5 ? "hafif olumlu" : "belirgin olumlu";
const fgBand = v => v < 25 ? "aşırı korku" : v < 47 ? "korku" : v < 55 ? "nötr" : v < 76 ? "açgözlülük" : "aşırı açgözlülük";
const move = (x) => (x >= 0 ? "yüzde " + f2(Math.abs(x), 1) + " yükseldi" : "yüzde " + f2(Math.abs(x), 1) + " düştü");
const kp = x => x >= 1000 ? f2(x / 1000, 0) + " bin dolar" : f2(x, 0) + " dolar";
async function compose() {
  const P = []; const add = (t, p, h) => P.push({ t, p: !!p, h: h || esc(t) });
  const I = PA.M?.intel; const upd = I?.updated ? new Date(I.updated) : null; const age = upd ? (Date.now() - upd) / 36e5 : 99;
  add(`${greet()}${nm()}. ${I ? (age < 30 ? "Bugünün" : "Son") + " günlük bültenini senin için okudum, piyasayı ve takip ettiklerini taradım; şimdi sana özetliyorum." : "Piyasayı ve takip ettiklerini senin için taradım; şimdi özetliyorum."}`, !!st.name);
  if (I) {
    if (I.stance?.label) { const sc = +I.stance.score || 0; add(`Analizi okuduktan sonra vardığım sonuç şu: ${String(I.stance.label).replace(/[.\s]+$/, "")}. Genel görünümü ${band(sc)} buluyorum.`); }
    if (I.summary) add("Neler oldu? " + sent(I.summary, 2));
    const today = new Date().toISOString().slice(0, 10); const ev = (I.events || []).filter(e => e.date === today).slice(0, 2);
    if (ev.some(e => String(e.title || "").replace(/\s*\(?\bdoğrula\b\)?/gi, "").trim())) add("Bugün takvimde dikkat etmemiz gerekenler: " + ev.map(e => String(e.title).replace(/\s*\(?\bdoğrula\b\)?/gi, "").split(/;\s*/).filter(x => x.trim()).slice(0, 3).join("; ").replace(/[.\s]+$/, "")).filter(Boolean).map(x => (x.split("(").length > x.split(")").length ? x + ")" : x)).join(". Ayrıca ") + ".");
    const sk = I.sentiment?.kripto; if (sk?.label) add(`Piyasanın havasını ${String(sk.label).replace(/[.\s]+$/, "").toLocaleLowerCase("tr")} olarak okuyorum.`);
    const fc = (I.forecasts || []).find(f => f.asset === "BTC" && f.base);
    if (fc) add(`${fc.horizon ? fc.horizon[0].toLocaleUpperCase("tr") + fc.horizon.slice(1) + "lık" : "Orta vadeli"} senaryolarda Bitcoin için temel beklenti ${kp(fc.base)} civarı${fc.pBase ? `, olasılığı yüzde ${fc.pBase}` : ""}; kötü senaryoda ${kp(fc.bear)}, iyi senaryoda ${kp(fc.bull)}.`);
    const an = (I.analysts || []).filter(a => a.stance != null); if (an.length > 1) { const up = an.filter(a => a.stance > 0).length, dn = an.filter(a => a.stance < 0).length, nt = an.length - up - dn;
      add(`İzlediğim ${an.length} analistten ${up} olumlu, ${dn} olumsuz${nt ? `, ${nt} nötr` : ""}.`); }
  }
  const M = await ctxMap();
  const b = M.BTC, e = M.ETH; if (b?.px) add(`Şu an Bitcoin ${pxs(b.px)} seviyesinde, son 24 saatte ${move(b.ch || 0)}.${e?.px ? ` Ethereum ${pxs(e.px)}, o da ${move(e.ch || 0)}.` : ""}`);
  const fg = PA.M?.fng?.[0]; if (fg?.value) add(`Korku ve açgözlülük endeksi ${fg.value}; yani ${fgBand(+fg.value)} bölgesi.`);
  try { const N = (PA.sdTop?.() || []).filter(i => i.imp >= 5 && Date.now() / 1000 - i.t < 12 * 3600).slice(0, 3);
    if (N.length) add("Haber akışında gözüme çarpanlar: " + N.map(i => tr(i.title, 200).replace(/\s+[-–|]\s+[^-–|]{2,40}$/, "").replace(/[.\s]+$/, "")).join(". ") + "."); } catch { }
  try { const g = PA.cyraFikir?.briefLine?.(); if (g) add(g); } catch { }
  const wc = watchCoins().filter(c => c !== "BTC" && c !== "ETH" && M[c]?.ch != null).sort((x, y) => Math.abs(M[y].ch) - Math.abs(M[x].ch)).slice(0, 4);
  if (wc.length) add("Takip ettiklerine de baktım; en çok oynayanlar: " + wc.map(c => `${c} ${pcs(M[c].ch)}`).join(", ") + ".");
  const A = PA.hlAcct; const PP = A?.st ? (A.livePositions?.() || []) : [];
  if (PP.length) { const tot = PP.reduce((t, p) => t + (p.upnl || 0), 0); const near = PP.filter(p => p.toLiq != null).sort((x, y) => x.toLiq - y.toLiq)[0];
    add(`Senin tarafında ${PP.length} açık pozisyon var, toplamda ${tot >= 0 ? "kârdasın" : "zarardasın"}: ${usd(Math.abs(tot))}. ` + PP.slice(0, 4).map(p => `${p.coin} ${p.szi > 0 ? "long" : "short"} ${p.upnl >= 0 ? "+" : "−"}${usd(Math.abs(p.upnl))}`).join(", ") + "." + (near && near.toLiq < 15 ? ` Gözüm ${near.coin} üzerinde: likidasyona yüzde ${f2(near.toLiq, 1)} mesafe var.` : ""), true); }
  const U = unseen().filter(f => f.k !== "bulten").slice(-5);
  if (U.length) add("Ayrıca senin için şunları yakaladım: " + U.map(f => f.txt.replace(/[.\s]+$/, "")).join(". ") + ".", U.some(f => f.k === "poz"));
  return P;
}
let briefBusy = false;
async function brief(force, quiet) {
  if (briefBusy) return; briefBusy = true; K.add("a", `<span class="sub">brifingi hazırlıyorum…</span>`);
  let P; try { P = await compose(); } catch (e) { P = [{ t: "Brifingi hazırlarken sorun çıktı.", p: false, h: "Brifingi hazırlarken sorun çıktı." }]; }
  /* ek tarama: risk uyarıları, kurulu alarmlar, hal hatır (günde bir) */
  try { const X = PA.cyraPlus; const r = X?.risk?.(); if (r?.uyarilar?.length) { const u = r.uyarilar.slice(0, 3); P.push({ t: "Risk tarafında dikkatimi çekenler: " + u.join(" "), p: true, h: "<b>Risk tarafında dikkatimi çekenler:</b><br>" + u.map(x => "• " + esc(x)).join("<br>") }); }
    if (st.alerts?.length) P.push({ t: `${st.alerts.length} fiyat alarmın kurulu, gözüm üzerlerinde.`, p: false, h: `${st.alerts.length} fiyat alarmın kurulu, gözüm üzerlerinde.` }); } catch { }
  { const s = `Benden bu kadar${nm()}. Bir konuyu açmamı istersen söylemen yeterli.`; P.push({ t: s, p: !!st.name, h: esc(s) }); } /* v416: kapanış risk/alarm satırlarından sonra */
  { const dk = dayKey(); if (st.hal !== dk) { st.hal = dk; const s = `Peki sen nasılsın bugün${st.name ? ", " + st.name : ""}? Keyfin nasıl?`; P.push({ t: s, p: !!st.name, h: esc(s) }); } }
  let html = P.map(x => x.h).join("<br>"), parts = P;
  if (st.cbrief && PA.claudeReady?.() && !K.overB?.() && !K.clOff?.()) { const u0 = PA.usage?.usd || 0;
    try { const { data } = await PA.claudeJSON({ effort: "low",
        system: `Sen Cyra'sın: Cybernetic uygulamasının içindeki kişisel asistan, Tony Stark'ın F.R.I.D.A.Y.'ı gibi. Günlük bülteni sen okudun, piyasayı sen araştırdın ve şimdi kullanıcıya kendi ağzından, birinci tekil şahısla sunuyorsun (okudum, baktım, yakaladım, bence). Sakin, kendinden emin, kısa ve net Türkçe cümleler; kullanıcıya ${st.name ? "adıyla (" + st.name + ")" : "samimi"} hitap et. Yalnızca verilen bilgileri kullan, rakam uydurma, yatırım tavsiyesi verme. Sesli okunacak; madde işareti, emoji ve kısaltma kullanma. En çok 12 cümle.`,
        user: "Okuyup araştırdığın bu bilgileri kullanıcıya kendi ağzından sesli bir brifing olarak anlat:\n" + P.map(x => "- " + x.t).join("\n"),
        schema: { type: "object", additionalProperties: false, required: ["speech"], properties: { speech: { type: "string" } } } });
      if (data?.speech) { html = esc(data.speech).replace(/\n+/g, "<br>") + `<div class="sub cysm">Claude ile anlatıldı</div>`; parts = [{ t: data.speech, p: P.some(x => x.p) }]; } } catch { } try { const c = Math.max(0, (PA.usage?.usd || 0) - u0); if (c) K.addSpend?.(c); } catch { }
  }
  K.popPh(); st.feed.forEach(f => { f.nu = 0; }); badge();
  K.add("a", html + `<div class="cyrow">${K.act("Haberler", "go:haber")} ${K.act("Panel", "go:panel")}</div>`);
  briefBusy = false; if ((st.autoSay && !quiet) || force) { const f = V.force; V.force = !!force || f; speak(parts); V.force = f; }
}
K.ACTS.brief = () => brief(); K.brief = brief; K.pushF = pushF; K.badge = badge;
/* panel açılınca yeni gelişmeleri söyle */
function showNew(quiet) { const U = unseen(); if (!U.length) return;
  if (U.some(f => f.k === "bulten")) return quiet ? brief(false, true) : brief();
  const list = U.slice(-6).map(f => `<div class="cynew cy-${f.k}">${esc(f.txt)} ${goBtn(f.go)}</div>`).join("");
  st.feed.forEach(f => { f.nu = 0; }); badge();
  K.add("a", `${st.name ? esc(st.name) + ", " : ""}senin için ${U.length} yeni gelişme yakaladım:${list}<div class="cyrow">${K.act("Tam brifing", "brief:1")}</div>`);
  if (!quiet && (st.autoSay || V.force)) speak([{ t: `${st.name ? st.name + ", " : ""}senin için ${U.length} yeni gelişme yakaladım. ` + U.slice(-6).map(f => f.txt).join(" "), p: !!st.name || U.some(f => f.k === "poz") }]);
}

K.ACTS.url = v => { const u = PA.safeUrl ? PA.safeUrl(v) : v; if (u && /^https?:\/\//.test(u)) window.open(u, "_blank", "noopener"); };

/* ================= KOMUTLAR + TANIŞMA ================= */
const NAMEBAD = /^(evet|hayir|tamam|ok|yok|bilmem|rehber|kisayollar|bulten|brifing|merhaba|selam)$/;
/* sayfada seçilen metin ("şunu oku" için; Cyra dışında, son 3 dk) */
let SEL = { t: "", at: 0 };
document.addEventListener("selectionchange", () => { try { const x = getSelection(); const t = String(x || "").trim(); if (t.length > 2 && !K.root.contains(x.anchorNode)) SEL = { t: t.slice(0, 4000), at: Date.now() }; } catch { } });
const sayMsg = i => { const m = st.msgs[i]; if (m) K.ACTS.say(i); };
/* "oku" komutu: önce yazılı yanıt, aynı anda sesli okuma (otomatik ses kapalı olsa da) */
const READ = /^(?:(?:su|bu|sunu|bunu|bunlari|sunlari|sunu bana|bunu bana)\s+)?(?:(.*?)\s+)?(?:sesli |yuksek sesle )?(?:oku|okur musun|okusana|okuyabilir misin|seslendir|dinlet|sesli anlat)$|^(?:sesli |yuksek sesle )?oku(?:r musun)?\s+(.+)$/;
/* v413: "elevenlabs kredim ne zaman gelir / kotam ne zaman yenilenir" */
K.HOOKS.unshift(async (q, n) => { if (/claude/.test(n)) return false;
  if (!/(eleven|ses kredi|ses kota|karakter kota|karakter hakk)/.test(n) && !(/(kredi|kota|hakk)/.test(n) && /(ne zaman|kacta|saat kac|yenilen|gelecek|gelir|dolu|bitti|kaldi)/.test(n) && st.voice === "eleven")) return false;
  if (!/(kredi|kota|hakk|karakter|yenilen|kaldi|bitti)/.test(n)) return false;
  if (!el().key) { K.add("a", `ElevenLabs anahtarın bu cihazda kayıtlı değil${PA.cyraHitap?.() || ""}, o yüzden kredine bakamıyorum. Ayarlar → Cyra → Ses → ElevenLabs'e anahtarını girersen sorabilirim.`); return true; }
  const r = await K.elCredit();
  if (!r) { K.add("a", `ElevenLabs'e şu an ulaşamadım${PA.cyraHitap?.() || ""}. Biraz sonra tekrar sorar mısın? Kendin bakmak istersen: elevenlabs.io → sol altta profil → Subscription.`); return true; }
  K.add("a", `<b>ElevenLabs kredin</b>: ${r.left != null ? `<b>${r.left.toLocaleString("tr-TR")}</b> karakter kaldı. ` : ""}${r.reset ? `Yenilenme: <b>${esc(elWhen(r.reset))}</b>, yani ${esc(elLeftTxt(r.reset))}.` : "Yenilenme zamanını ElevenLabs bildirmedi."}${r.left === 0 ? " O zamana kadar ben telefonun kendi sesiyle konuşurum." : ""}<div class="sub">ElevenLabs krediyi aboneliği başlattığın gün ve saatte yeniler; gece yarısında değil. Bu yüzden takvim gününe girmen yetmez, o saati bekler.</div>`);
  return true; });
K.HOOKS.unshift(async (q, n) => {
  { const m = q.replace(/^\s*(?:hey\s+|selam\s+)?cyra\s*[:,]?\s+(?=\S+\s+\S+\s+\S)/i, "").match(/^\s*["“”']?(.{2,40}?)["“”']?(?:['’][a-zçğıöşü]{1,4})?\s+(?:kelimesini\s+|sözcüğünü\s+|adını\s+|ismini\s+)?["“”']?(.{1,40}?)["“”']?\s+diye\s+(?:oku|söyle|telaffuz et|seslendir)\.?\s*$/i);
    if (m) { const k = m[1].trim().toLocaleLowerCase("tr"), v = m[2].trim(); st.pron = st.pron && typeof st.pron === "object" ? st.pron : {}; st.pron[k] = v; K.save(); PRX = null;
      K.add("a", `Tamam${st.name ? ", " + esc(st.name) : ""}: “${esc(m[1].trim())}” kelimesini bundan sonra “${esc(v)}” diye okuyacağım. <span class="sub">Geri almak için: <i>${esc(m[1].trim())} telaffuzunu sil</i>.</span>`);
      V.force = true; speak([{ t: `${m[1].trim()}.`, p: false }]); V.force = false; return true; } }
  { const m = n.match(/^(.{2,40}?) telaffuzunu (?:sil|unut|kaldir|sifirla)$/); if (m && st.pron) { const k = Object.keys(st.pron).find(x => K.norm(x) === m[1]); if (k) { delete st.pron[k]; K.save(); PRX = null; K.add("a", `“${esc(k)}” için özel telaffuzu sildim.`); return true; } } }
  if (/^(telaffuzlar|telaffuz listesi|ozel telaffuzlar)/.test(n)) { const e = Object.entries(st.pron || {}); K.add("a", e.length ? `Senin öğrettiğin telaffuzlar:<br>${e.map(([k, v]) => `• ${esc(k)} → ${esc(v)}`).join("<br>")}` : `Henüz özel telaffuz yok. Örnek: <i>HYPE'ı hayp diye oku</i>. Sık geçen yabancı adları zaten okunuşuna göre söylüyorum.`); return true; }
  if (/^(ses testi|sesi dene|ses kontrol|sesin geliyor mu|beni duyuyor musun|ses calismiyor|ses yok)/.test(n)) { const vs = V.ss?.getVoices?.() || [], tr = vs.filter(v => /^tr/i.test(v.lang));
    K.add("a", `Ses testi: şimdi konuşuyorum.<br><span class="sub">Motor: ${V.ss ? "var" : "yok"} · ses ayarı: ${esc(st.voice)}${st.voice === "eleven" ? (el().key ? " (" + esc(elName(el())) + (V.elErr ? ", son hata: " + esc(V.elErr) : "") + ")" : " (anahtar yok, cihaz sesi)") : ""} · hız ${String(st.rate || 1).replace(".", ",")}x · cihazdaki ses sayısı ${vs.length}, Türkçe ${tr.length}${tr[0] ? " (" + esc(tr[0].name) + ")" : ""}${V.err ? " · son hata: " + esc(V.err) : ""}.${tr.length ? "" : " Türkçe ses yoksa telefonun Ayarlar → Metin okuma (TTS) bölümünden Türkçe sesi indir."}</span>`);
    V.force = true; speak([{ t: `Merhaba${st.name ? " " + st.name : ""}, sesim geliyor mu?`, p: !!st.name }]); V.force = false; return true; }
  const m = n.match(READ); if (!m) return false; V.force = true;
  let topic = (m[1] || m[2] || "").replace(/^(bana|benim icin|lutfen)\s+/, "").replace(/\s+(bana|lutfen)$/, "").trim();
  if (/^(su|bu|sunu|bunu|bunlari|sunlari|tekrar|son|son mesaji|sonuncuyu|yaziyi|metni|secili|secileni)?$/.test(topic)) {
    if (SEL.t && Date.now() - SEL.at < 180e3) { const t = SEL.t; SEL = { t: "", at: 0 }; K.add("a", `<b>Seçtiğin metni okuyorum:</b><br>${esc(t).replace(/\n+/g, "<br>")}`); speak([{ t, p: true }]); V.force = false; return true; }
    const i = [...st.msgs].map((x, j) => [x, j]).reverse().find(([x]) => x.r === "a" && !/okuyorum|hazırlıyorum/i.test(x.h || ""))?.[1];
    if (i != null && i > 0) { sayMsg(i); V.force = false; K.add("a", `<span class="sub">Son yanıtımı sesli okuyorum. Sayfada bir yazıyı seçip “şunu oku” dersen onu okurum.</span>`); return true; }
    topic = "brifing"; }
  if (/(brifing|bulten|durum raporu|neler oldu|ne oldu|olan biten|gelismeler|ozet|rapor)/.test(topic)) { V.force = false; await brief(true); return true; }
  const from = st.msgs.length;
  V.force = false; try { await K.answer(topic, false); } catch { } V.force = true;
  for (let k = 0; k < 60 && briefBusy; k++) await new Promise(r => setTimeout(r, 250));
  if (!V.on) { /* yanıt kendiliğinden okunmadıysa yeni mesajları oku */
    const idx = st.msgs.map((x, j) => [x, j]).filter(([x, j]) => j >= from && x.r === "a" && !/hazırlıyorum/i.test(x.h || "")).map(([, j]) => j);
    if (idx.length && !V.on) { const T = idx.map(j => stripH(st.msgs[j].h)).join(" "); const priv = /pozisyon|likidasyon|kâr|zarar|portföy/i.test(T) || (st.name && T.includes(st.name)); speak([{ t: T, p: priv }]); } }
  V.force = false; return true;
});
K.HOOKS.push(async (q, n) => {
  let m = n.match(/^(?:benim )?adim (.+)$/) || n.match(/^bana (.+?) (?:diye hitap et|diye seslen)$/) || (/^bana ([\p{L}]{2,15}) de$/u.test(n) && !/^bana (bir|biraz|sunu|bunu|soyle|bisey|sey|fikra|saka|siir|masal|hikaye|ozet)/.test(n) ? n.match(/^bana (.+?) de$/) : null);
  const lastA = [...st.msgs].reverse().find(x => x.r === "a"), asked = st.askName && /nasıl hitap/.test(lastA?.h || "");
  if (!m && asked && /^[\p{L}' -]{2,30}$/u.test(q.trim()) && q.trim().split(/\s+/).length <= 3 && !NAMEBAD.test(n) && !/(fiyat|grafik|sekme|nedir|nasil|goster|ac$|brifing|bulten)/.test(n) && !K.tabOk(n)) m = [0, n];
  if (m) { const raw = q.trim().split(/\s+/).slice(-m[1].split(" ").length).join(" ").replace(/[^\p{L}' -]/gu, "").trim();
    const name = raw.split(" ").map(w => w.charAt(0).toLocaleUpperCase("tr") + w.slice(1)).join(" ").slice(0, 30);
    if (!name) return false; st.name = name; st.askName = 0; K.save(); K.drawSet();
    K.add("a", `Memnun oldum, <b>${esc(name)}</b>. Bundan sonra sana adınla hitap edeceğim. Günlük bülten, önemli haberler ve takip ettiklerindeki ani değişimler olunca balonda haber veririm; açınca anlatırım. İstersen şimdi <i>brifing</i> de.`);
    if (st.autoSay) speak([{ t: `Memnun oldum ${name}. Bundan sonra sana adınla hitap edeceğim.`, p: true }]);
    if (unseen().length) setTimeout(showNew, 2500); return true; }
  if (/^(adimi unut|adimi sil)$/.test(n)) { st.name = ""; K.save(); K.drawSet(); K.add("a", "Tamam, adını unuttum."); return true; }
  if (/(brifing|bulten|durum raporu|olan biten|gunun ozeti|rapor ver)/.test(n) && n.length < 60 || /^(bugun |piyasada |dunyada )?(neler oldu|ne oldu|gelismeler|ozetle|ozet)( neler)?\??$/.test(n)) { await brief(!!st.sayAll); return true; }
  if (/^(sus|dur|sessiz|sesi kapat|durdur)$/.test(n)) { stop(); K.add("a", "Sustum."); return true; }
  if (/^(dinle|sesli oku|oku|tekrar oku|yuksek sesle oku)$/.test(n)) { const i = [...st.msgs].map((m, j) => [m, j]).reverse().find(([m]) => m.r === "a" && !/sesli oku/i.test(m.h || ""))?.[1]; if (i != null) K.ACTS.say(i); else K.add("a", "Okuyacak bir şey yok."); return true; }
  return false;
});
/* ilk açılışta tanışma */
K.OPENF.push(() => { if (st.name || st.askName) return; st.askName = 1; K.save();
  setTimeout(() => K.add("a", `Tanışalım: sana nasıl hitap etmemi istersin? Adını yazman yeterli (ör. <i>Ahmet</i>). Sonra <b>Ayarlar → Cyra</b>'dan değiştirebilirsin.`), 200); });

K.OPENF.push(() => setTimeout(() => { if (st.askName && !st.name && [...st.msgs].reverse().find(x => x.r === "a" && /nasıl hitap/.test(x.h || ""))) return; showNew(); }, 600));
/* ================= AYARLAR ================= */
K.EXTRA.push(() => `<h3 class="mt">Tanışma</h3>
  <div class="row" style="gap:8px;align-items:center"><input type="text" data-cyset="name" maxlength="30" placeholder="Adın (Cyra sana böyle hitap eder)" value="${esc(st.name || "")}" style="flex:1;min-width:0"><button type="button" class="btn sm" data-cyset="namesave">Kaydet</button></div>
  <h3 class="mt">Bildirimler</h3>
  <p class="sub">Günlük Claude bülteni, önemli haberler (Son dakika), izleme listendeki ve pozisyonlarındaki coinlerde ani hareketler (1 saatte BTC/ETH %2,5, diğerleri %4; 24 saatte 3 katı), pozisyon açılış/kapanışı ve likidasyona yaklaşma. Uygulama açıkken 2 dakikada bir kontrol edilir.</p>
  <label class="cyrow"><input type="checkbox" data-cyset="mornOn"${st.mornOn !== false ? " checked" : ""}> Her sabah (günün ilk açılışında) brifing hazırla; Cyra'ya dokununca kendiliğinden anlatsın</label>
  <label class="cyrow"><input type="checkbox" data-cyset="peek"${st.peek ? " checked" : ""}> Balonun yanında kısa önizleme göster</label>
  <div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn sm" data-cyset="brief">Şimdi brifing al</button></div>
  <h3 class="mt">Ses</h3>
  <label class="cyrow"><input type="radio" name="cyv" data-cyset="v:cihaz"${st.voice === "cihaz" ? " checked" : ""}> Cihazın sesi (metin cihazdan çıkmaz; arka plana alınca durabilir)</label>
  <label class="cyrow"><input type="radio" name="cyv" data-cyset="v:arka"${st.voice === "arka" ? " checked" : ""}> Arka planda da devam eden ses (Google ses servisi)</label>
  <label class="cyrow"><input type="radio" name="cyv" data-cyset="v:eleven"${st.voice === "eleven" ? " checked" : ""}> ElevenLabs · ${esc(elName(el()))} (en doğal ses; ücretli, arka planda da çalar)</label>
  ${(() => { const c = el(); return `<details class="cyel"${st.voice === "eleven" || V.elOpen ? " open" : ""}><summary>ElevenLabs ayarları · ${c.key ? "anahtar kayıtlı" : "anahtar yok"}${c.key && (c.vid || c.fid) ? " · ses hazır" : ""}</summary>
  <p class="sub">Anahtarı yalnızca buraya gir (sohbete yazma). Yalnızca bu cihazda saklanır; yedeğe, depoya ya da başka bir yere gitmez. Okunan metin senin anahtarınla doğrudan ElevenLabs'e gider ve karakter başına senin ElevenLabs hesabından düşer (bir brifing ~2.000–3.000 karakter).</p>
  <div class="row" style="gap:8px;flex-wrap:wrap"><input type="password" data-cyel="key" autocomplete="off" placeholder="${c.key ? "Anahtar kayıtlı (değiştirmek için yenisini yaz)" : "ElevenLabs API anahtarı"}" style="flex:1;min-width:180px"></div>
  <div class="row mt" style="gap:8px;flex-wrap:wrap"><input type="text" data-cyel="name" maxlength="40" placeholder="Ses adı" value="${esc(elName(c))}" style="flex:1;min-width:110px"><input type="text" data-cyel="vid" maxlength="40" autocomplete="off" placeholder="Ses kimliği (isteğe bağlı)" value="${esc(c.vid || "")}" style="flex:1;min-width:150px"></div>
  <label class="cyrow">Model <select data-cyel="model" style="width:auto">${ELM.map(([v, l]) => `<option value="${v}"${(c.model || ELM[0][0]) === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
  <div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn sm" data-cyset="elsave">Kaydet ve dene</button>${c.key ? `<button type="button" class="btn sm" data-cyset="eldel">Anahtarı sil</button>` : ""}</div>
  <div class="sub mt" style="margin-bottom:4px">Hazır kadın sesleri (ücretsiz planda da çalışır; dokununca dener):</div>
  <div class="row" style="gap:6px;flex-wrap:wrap">${ELPICK.map(([k2, l]) => `<button type="button" class="btn sm${c.fid === ELPRE[k2] && !c.vid ? " pri" : ""}" data-cyset="elpick:${k2}">${l}</button>`).join("")}</div>
  <p class="sub">${c.fid && !c.vid ? `Bulunan ses: <b>${esc(c.flabel || c.fname || "")}</b>${c.lib ? " (ses kitaplığından)" : " (hesabından)"}. ` : ""}${V.elUse ? "Kullanım: " + esc(V.elUse) + ". " : ""}${V.elErr ? `<span class="neg">Son hata: ${esc(V.elErr)}.</span> ` : ""}Anahtar: elevenlabs.io → Developers → API Keys (izinler: Text to Speech, Voices okuma). “${esc(elName(c))}” sesi bulunamazsa ElevenLabs'te Voices → Voice Library'de sesi bulup “Add to My Voices” yap ya da sesin üç nokta menüsünden “Copy voice ID” ile kimliğini buraya yapıştır. Çalışmazsa Cyra cihazın sesine döner.</p></details>`; })()}
  <label class="cyrow"><input type="radio" name="cyv" data-cyset="v:kapali"${st.voice === "kapali" ? " checked" : ""}> Ses kapalı</label>
  <label class="cyrow"><input type="checkbox" data-cyset="sayAll"${st.sayAll ? " checked" : ""}> Sorduğum her şeyin yanıtını hemen sesli oku</label>
  <label class="cyrow"><input type="checkbox" data-cyset="autoSay"${st.autoSay ? " checked" : ""}> Brifing ve yeni gelişmeleri otomatik sesli oku</label>
  <label class="cyrow"><input type="checkbox" data-cyset="noDuck"${st.noDuck !== false ? " checked" : ""}> Cyra ve Vega konuşurken telefonda açık video/müziği durdurma (ElevenLabs sesinde; uygulama ekrandayken)</label>
  <label class="cyrow"><input type="checkbox" data-cyset="privSay"${st.privSay ? " checked" : ""}> Dış ses servisine (Google / ElevenLabs) adımı ve pozisyonlarımı gönderme (o cümleler yalnızca ekranda)</label>
  <label class="cyrow">Konuşma hızı <select data-cyset="rate" style="width:auto">${[0.9, 1, 1.1, 1.25, 1.5].map(r => `<option value="${r}"${(st.rate || 1) === r ? " selected" : ""}>${String(r).replace(".", ",")}x</option>`).join("")}</select> <button type="button" class="btn sm" data-cyset="test">Sesi dene</button></label>
  ${(() => { const vs = trVoices(), cur = (V.voice || pickVoice())?.name; return `<label class="cyrow">Cyra'nın sesi <select data-cyset="vname" style="width:auto;max-width:60%"><option value="">Otomatik (en doğal)</option>${vs.map(v => `<option value="${esc(v.name)}"${st.vname === v.name ? " selected" : ""}>${esc(v.name.replace(/Microsoft |Google /, "").slice(0, 34))}${v.localService === false ? " · çevrimiçi" : ""}</option>`).join("")}</select></label>
  <label class="cyrow">Ses tonu <select data-cyset="pitch" style="width:auto">${[[0.9, "Kalın"], [1, "Doğal"], [1.08, "Canlı"], [1.2, "İnce"]].map(([v, l]) => `<option value="${v}"${(st.pitch || 1.08) === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>${st.voice === "eleven" && el().key ? `<div class="sub" style="margin:-2px 0 6px">Ses tonu yalnızca telefonun kendi sesinde çalışır. ElevenLabs'te sesin kalınlığı seçtiğin sese bağlı: ince ses için yukarıdan <b>Jessica</b>'yı seç.</div>` : ""}
  <label class="cyrow"><input type="checkbox" data-cyset="expr"${st.expr !== false ? " checked" : ""}> Duygulu okuma (sevinçte canlı, kötü haberde yavaş ve alçak, uyarıda vurgulu, soruda yükselen ton; cümle aralarında doğal duraklama)</label> <select data-cyset="exprLv"><option value="2"${st.exprLv === 1 ? "" : " selected"}>Güçlü</option><option value="1"${st.exprLv === 1 ? " selected" : ""}>Hafif</option></select>
  <p class="sub">Cihazda ${vs.length} Türkçe ses var${cur ? " · şu an: " + esc(cur) : ""}. Daha doğal ses için: <b>Android</b> Ayarlar → Erişilebilirlik → Metin okuma → Google Konuşma Hizmetleri → Ses verisi yükle → Türkçe (kadın seslerinden birini seç). <b>iPhone</b> Ayarlar → Erişilebilirlik → Seslendirilen İçerik → Sesler → Türkçe → “Yelda (Geliştirilmiş)” indir. Sonra burada seç.</p>`; })()}
  <p class="sub">Arka plan sesi: okunan metin Google'ın ses servisine gider ve uygulama arka plana alınsa ya da ekran kilitlense de çalmaya devam eder (kilit ekranında durdur/devam). Cihaz sesi telefonun kendi Türkçe sesini kullanır.</p>
  <label class="cyrow"><input type="checkbox" data-cyset="cbrief"${st.cbrief ? " checked" : ""}> Brifingi Claude kendi üslubuyla anlatsın (anahtar gerekir; özet bilgiler, pozisyon özeti dahil, Claude'a gider)</label>`);
const setName = v => { st.name = String(v || "").replace(/[^\p{L}' -]/gu, "").trim().slice(0, 30); st.askName = st.name ? 0 : st.askName; K.save(); PA.toast?.(st.name ? `Cyra sana "${st.name}" diye hitap edecek` : "Ad silindi"); };
document.addEventListener("click", e => { const b = e.target.closest("#cyraBox [data-cyset]"); if (!b) return; const k = b.dataset.cyset;
  if (k === "namesave") { setName(document.querySelector('#cyraBox [data-cyset="name"]')?.value); K.drawSet(); }
  else if (k === "brief") { K.open(true); brief(); }
  else if (k.startsWith("elpick:")) { const n = k.slice(7), c = el(); if (!ELPRE[n]) return; if (!c.key) { PA.toast?.("Önce ElevenLabs API anahtarını gir"); return; }
    const lab = (ELPICK.find(x => x[0] === n) || [n, n])[1]; c.name = lab.split(" ·")[0]; delete c.vid; c.fid = ELPRE[n]; c.fname = c.name; c.flabel = lab; c.lib = 0; c.v412 = 1; elSave(c);
    st.voice = "eleven"; K.save(); V.elErr = ""; V.elNote = ""; V.elOpen = 1; K.drawSet(); const f = V.force; V.force = true; speak([{ t: "Merhaba, ben Cyra. Yeni sesim böyle; umarım beğenirsin.", p: false }]); V.force = f; }
  else if (k === "elsave") { const g = s => document.querySelector(`#cyraBox [data-cyel="${s}"]`)?.value?.trim() || "", c = el(), key = g("key").replace(/\s+/g, ""), name = g("name").replace(/[^\p{L}\p{N} ._'-]/gu, "").slice(0, 40) || "Arabella", vid = g("vid").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
    if (key) c.key = key; if (!c.key) { PA.toast?.("Önce ElevenLabs API anahtarını gir"); return; }
    if (name !== c.name || vid !== (c.vid || "")) { delete c.fid; delete c.fname; delete c.flabel; delete c.lib; }
    c.name = name; if (vid) c.vid = vid; else delete c.vid; c.model = g("model") || ELM[0][0]; elSave(c);
    st.voice = "eleven"; K.save(); V.elErr = ""; V.elNote = ""; V.elOpen = 1; K.drawSet(); PA.toast?.("ElevenLabs kaydedildi; ses deneniyor…");
    const f = V.force; V.force = true; speak([{ t: "Merhaba, ben Cyra. Yeni sesim böyle; umarım beğenirsin.", p: false }]); V.force = f; setTimeout(elUsage, 4000); }
  else if (k === "eldel") { if (!confirm("ElevenLabs anahtarı bu cihazdan silinsin mi?")) return; stop(); try { localStorage.removeItem(ELK); } catch { } if (st.voice === "eleven") { st.voice = "cihaz"; K.save(); } V.elErr = ""; V.elUse = ""; K.drawSet(); PA.toast?.("ElevenLabs anahtarı silindi"); }
  else if (k === "test") speak([{ t: `Merhaba${st.name ? " " + st.name : ""}, ben Cyra. Sesimi böyle duyacaksın.`, p: !!st.name }]); });
document.addEventListener("change", e => { const c = e.target.closest?.("#cyraBox [data-cyset]"); if (!c) return; const k = c.dataset.cyset;
  if (k.startsWith("v:")) { st.voice = k.slice(2); stop(); if (st.voice === "eleven") { V.elOpen = 1; K.save(); K.drawSet(); if (!el().key) PA.toast?.("ElevenLabs anahtarını aşağıya gir, sonra “Kaydet ve dene”"); return; } }
  else if (k === "noDuck") { st.noDuck = c.checked; if (!c.checked) WA.stop(); }
  else if (k === "sayAll" || k === "autoSay" || k === "privSay" || k === "peek" || k === "cbrief" || k === "mornOn") st[k] = c.checked;
  else if (k === "rate") st.rate = +c.value || 1;
  else if (k === "vname") { st.vname = c.value; V.voice = null; pickVoice(); }
  else if (k === "pitch") st.pitch = +c.value || 1.08;
  else if (k === "expr") st.expr = c.checked;
  else if (k === "exprLv") st.exprLv = +c.value;
  else if (k === "name") { setName(c.value); }
  else return; K.save(); });

/* ================= ZAMANLAMA ================= */
PA.cyraScan = scan;
setTimeout(scan, 6000); setInterval(() => { if (!document.hidden || st.bg !== false) scan(); }, 120e3);
document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(scan, 1500); });
badge(); K.drawSet();
})();
