/* Quantico – BIST fiyatları (İş Yatırım; ücretsiz BIST verisi ~15 dk gecikmelidir, anlık veri Borsa İstanbul lisanslıdır).
   Kaynak sırası: 1) tarayıcıdan İş Yatırım (borsa açıkken 30 sn'de bir; CORS için aracılar denenir)
                  2) data/bist_live.json (GitHub saatlik veri görevi, borsa açıkken)  3) günlük veri (markets.json).
   Güncel fiyatlar M.markets.stocks.bist'e işlenir; portföy, Hisseler ve panel otomatik yararlanır.
   Kullanıcının portföyündeki hisseler yalnızca tarayıcıdan sorgulanır, sunucuya gitmez. */
"use strict";
(() => {
const { $, M, esc } = PA;
const B = PA.bist = PA.bist || { q: {}, at: 0, fileAt: null, via: null, ok: null };
const URL = s => `https://www.isyatirim.com.tr/_layouts/15/IsYatirim.Website/Common/Data.aspx/OneEndeks?endeks=${encodeURIComponent(s)}`;
const PROX = [u => u, u => "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(u), u => "https://corsproxy.io/?url=" + encodeURIComponent(u),
  u => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u) + "&t=" + Date.now(), u => "https://cors.eu.org/" + u, u => "https://thingproxy.freeboard.io/fetch/" + u];
let pi = 0, fails = 0;
const SHOW = ["XU100", "XU030", "XBANK", "THYAO", "ASELS", "GARAN", "AKBNK", "YKBNK", "ISCTR", "BIMAS", "KCHOL", "SAHOL", "TUPRS", "EREGL", "SISE", "FROTO", "PGSUS", "TCELL", "ASTOR", "KONTR", "TOASO", "SASA", "HEKTS", "ENKAI"];
const mine = () => [...new Set([...(PA.S.assets || []).filter(a => a.kind === "bist").map(a => a.sym.replace(/\.IS$/i, "").toUpperCase()), ...(PA.watch?.list("bist") || [])])];
const open = () => { const d = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Istanbul" })); const m = d.getHours() * 60 + d.getMinutes(); return d.getDay() > 0 && d.getDay() < 6 && m >= 9 * 60 + 50 && m <= 18 * 60 + 30; };
const ts = u => { const t = Date.parse(String(u || "").replace(/\.000\+03$/, "+03:00")); return isNaN(t) ? 0 : t; };
function put(sym, x) { const o = B.q[sym]; if (!o || ts(x.upd) >= ts(o.upd)) B.q[sym] = x; }
async function one(sym) {
  for (let k = 0; k < PROX.length; k++) {
    const i = (pi + k) % PROX.length;
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
      const r = await fetch(PROX[i](URL(sym)), { signal: ctl.signal }); clearTimeout(t); if (!r.ok) throw 0;
      const d = await r.json(); const x = d?.[0]; if (!x?.last) return false;
      pi = i; B.via = i === 0 ? "doğrudan" : "aracı " + i; fails = 0;
      put(sym, { last: +x.last, prev: +x.dayClose, d1: x.dayClose ? (x.last / x.dayClose - 1) * 100 : null, high: x.high, low: x.low, vol: x.volume, upd: x.updateDate, src: "tarayıcı" });
      return true;
    } catch { }
  }
  fails++; return false;
}
async function poll(list) {
  if (fails > 6) { if (Math.random() > 0.15) return; fails = 3; }   // aracılar kapalıysa nadiren dene
  let ok = 0; const L = [...list];
  const work = async () => { while (L.length) { if (await one(L.shift())) ok++; } };
  await Promise.all([work(), work(), work()]);
  B.ok = ok > 0; if (ok) B.at = Date.now();
}
/* Sunucu verisi ana dalda data/bist_live.json (GitHub API'den, site yeniden yayınlanmadan okunur) */
const GH = (() => { const m = location.hostname.match(/^([^.]+)\.github\.io$/); const r = location.pathname.split("/").filter(Boolean)[0]; return m && r ? `${m[1]}/${r}` : null; })();
async function loadFile() {
  const srcs = [...(GH ? [[`https://api.github.com/repos/${GH}/contents/data/bist_live.json`, { headers: { Accept: "application/vnd.github.raw+json" } }],
    [`https://raw.githubusercontent.com/${GH}/HEAD/data/bist_live.json?t=${Math.floor(Date.now() / 6e4)}`]] : []), ["data/bist_live.json?t=" + Math.floor(Date.now() / 6e4)]];
  for (const [u, o] of srcs) {
    try { const r = await fetch(u, o); if (!r.ok) continue; const d = await r.json(); if (!d?.q) continue;
      B.fileAt = d.asOf; for (const [s, x] of Object.entries(d.q)) put(s, { ...x, src: "sunucu" }); return; } catch { }
  }
}
function apply() {
  const st = M.markets?.stocks; if (!st) return; st.bist = st.bist || [];
  for (const [s, x] of Object.entries(B.q)) {
    const key = s + ".IS"; let e = st.bist.find(r => r.sym.toUpperCase() === key || r.sym.toUpperCase() === s);
    if (!e) { if (!mine().includes(s)) continue; e = { sym: key, name: s, ccy: "TRY" }; st.bist.push(e); }
    e.last = x.last; if (x.d1 != null) e.d1 = x.d1; e.liveUpd = x.upd; e.ccy = e.ccy || "TRY";
  }
}
function render() {
  const el = $("#lvBistLive"); if (!el) return;
  const syms = [...new Set([...SHOW, ...mine()])].filter(s => B.q[s]);
  const newest = Math.max(0, ...Object.values(B.q).map(x => ts(x.upd)));
  const lag = newest ? Math.round((Date.now() - newest) / 60e3) : null;
  const t = x => new Date(ts(x.upd)).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  el.__set = `<div class="flex"><span class="sub">${open() ? '<span class="pill good">borsa açık</span>' : '<span class="pill">borsa kapalı</span>'} son fiyat saati ${newest ? new Date(newest).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "—"}${lag != null && open() ? ` (${lag} dk önce; kaynak 15 dk gecikmeli)` : ""}</span>
      <span class="sub">${B.ok ? "tarayıcıdan, 30 sn'de bir" : B.fileAt ? "sunucudan (5 dk'da bir), " + PA.ago(B.fileAt) : "yükleniyor…"}</span></div>
    <div class="scroll mt"><table class="compact" style="min-width:480px"><tr><th>Sembol</th><th class="r">Son</th><th class="r">Gün</th><th class="r">Düşük / Yüksek</th><th class="r">Hacim (TL)</th><th class="r">Saat</th></tr>
    ${syms.map(s => { const x = B.q[s]; const my = mine().includes(s);
      const pf = (PA.S.assets || []).some(a => a.kind === "bist" && a.sym.replace(/\.IS$/i, "").toUpperCase() === s);
      return `<tr${my ? ' class="hl"' : ""} data-wlbist="${esc(s)}" style="cursor:pointer"><td><span class="coin">${PA.coinIcon({ sym: s, kind: "bist" }, 18)}<b>${esc(s)}</b>${pf ? ' <span class="sub">portföy</span>' : ""}${/^X[A-Z0-9]{2,5}$/.test(s) || !PA.watchStar ? "" : PA.watchStar("bist", s)}</span></td><td class="r">${PA.num(x.last, 2)}</td><td class="r ${PA.cls(x.d1)}">${x.d1 != null ? PA.pct(x.d1, 2) : "—"}</td>
        <td class="r sub">${x.low != null ? PA.num(x.low, 2) + " / " + PA.num(x.high, 2) : "—"}</td><td class="r">${x.vol ? PA.big(x.vol).replace("$", "") : "—"}</td><td class="r sub">${t(x)}</td></tr>`; }).join("") || '<tr><td class="sub">Veri bekleniyor…</td></tr>'}</table></div>`;
}
let tick = 0;
async function cycle(first) {
  const tab = PA.curTab?.(); if (document.hidden) return;
  if (first || tick % 3 === 0) await loadFile();
  if (open() || first) { const want = tab === "canli" ? [...new Set([...SHOW, ...mine()])] : ["XU100", "XU030", ...mine()]; await poll(want); }
  tick++; apply(); render();
  if (["canli", "hisse", "portfoy", "panel"].includes(tab) && !PA.editing?.()) PA.renderSoon?.();
}
let started = false;
function start() { if (started) return; started = true; cycle(true); setInterval(() => cycle(false), 30000); }
B.refresh = () => cycle(true);   /* izleme listesine BIST hissesi eklenince hemen sorgula */
const wrap = n => { const b = PA.views[n]; if (b) PA.views[n] = () => { b(); apply(); render(); start(); }; };
["canli", "hisse", "portfoy", "panel"].forEach(wrap);
setTimeout(start, 4000);
})();
