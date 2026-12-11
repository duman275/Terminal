/* Cybernetic – Winning Circle sekmesi: sabah bülteni, yazılar, WinCAlgo göstergeleri
   Veri: data/wc.json (scripts/deep_wc.py saatte bir; api.winningcircle.io tarayıcıya CORS izni vermediği için sunucuda okunur). */
"use strict";
(() => {
const { $, esc, M } = PA;
const SITE = "https://winningcircle.io";
let day = 0;
const u = x => /^https?:\/\//i.test(String(x || "")) ? String(x) : "";
const tm = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); };
const dd = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" }); };

function brief(W) {
  const B = W.brief || []; if (!B.length) return '<div class="sub">Bülten verisi bir sonraki güncellemede gelecek.</div>';
  const b = B[Math.min(day, B.length - 1)];
  return `<div class="seg seg-sm">${B.map((x, i) => `<button data-wcday="${i}" class="${i === day ? "on" : ""}">${esc(new Date(x.date + "T12:00:00Z").toLocaleDateString("tr-TR", { day: "numeric", month: "short" }))}</button>`).join("")}</div>
    <p class="sub mt">${esc(b.title)} · ${esc(b.label || b.date)} (TSİ) · ${b.arts.length} haber</p>
    <div class="wcarts">${b.arts.map(a => `<details class="wcart"><summary><b>${esc(a.t)}</b><div class="sub">${esc(a.src || "")}${a.at ? " · " + esc(tm(a.at)) + " UTC+3" : ""}</div></summary>
      <p>${esc(a.s)}</p>${u(a.u) ? `<a href="${esc(u(a.u))}" target="_blank" rel="noopener">Kaynağa git ↗</a>` : ""}</details>`).join("")}</div>`;
}

function blog(W) {
  const I = W.blog?.items || []; if (!I.length) return '<div class="sub">Yazı verisi bir sonraki güncellemede gelecek.</div>';
  return `<div class="wcgrid">${I.map(x => `<a class="wcpost" href="${SITE}/view-blog/${encodeURIComponent(x.id)}" target="_blank" rel="noopener">
    ${u(x.img) ? `<img src="${esc(u(x.img))}" alt="" loading="lazy">` : ""}<b>${esc(x.t)}</b><span class="sub">${esc(x.cat || "")} · ${esc(dd(x.at))}</span></a>`).join("")}</div>
    <p class="sub mt">Toplam ${W.blog.total ?? "—"} yazı. Tamamı <a href="${SITE}/blogs" target="_blank" rel="noopener">winningcircle.io/blogs ↗</a></p>`;
}

function ind(W) {
  const I = W.ind || []; if (!I.length) return '<div class="sub">Gösterge verisi bir sonraki güncellemede gelecek.</div>';
  return `<div class="wcgrid">${[...I].sort((a, b) => b.free - a.free).map(x => `<div class="wcind">
    ${u(x.img) ? `<img src="${esc(u(x.img))}" alt="" loading="lazy">` : ""}
    <div class="flex"><b>${esc(x.n)}</b><span class="pill ${x.free ? "good" : ""}">${x.free ? "ücretsiz" : "abonelik"}</span></div>
    <p class="sub">${esc(x.d)}</p>${u(x.tv) ? `<a href="${esc(u(x.tv))}" target="_blank" rel="noopener">TradingView'da aç ↗</a>` : ""}</div>`).join("")}</div>`;
}

const thumb = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
const ytUrl = id => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
const ymUrl = id => `https://music.youtube.com/watch?v=${encodeURIComponent(id)}`;
const YM_EU = "https://music.youtube.com/playlist?list=PLb1zRcfEhPW8";
/* arka planda dinleme: YouTube Music uygulaması (Premium'la reklamsız + ekran kapalıyken); gömülü oynatıcı arka planda durur */
const ymBtn = (href, l = "🎧 Arka planda dinle") => `<a class="btn sm" href="${href}" target="_blank" rel="noopener" title="YouTube Music'te açılır; Premium'la reklamsız ve ekran kapalıyken çalar. Geri tuşuyla Cybernetic'e dönersin.">${l}</a>`;
const views = v => v == null ? "" : ` · ~${PA.num(v, 0)} izlenme`;
function eu(W) {
  const E = W.eu || []; if (!E.length) return '<div class="sub">Bölüm verisi bir sonraki güncellemede gelecek.</div>';
  const [a, ...rest] = E;
  return `<button class="wcvid" data-wcplay="${esc(a.id)}" aria-label="Oynat"><img src="${thumb(a.id)}" alt="" loading="lazy"><i>▶</i><span>${esc(a.t)}</span></button>
    <p class="sub mt">${esc(dd(a.at))}${views(a.views)} · <a href="${ytUrl(a.id)}" target="_blank" rel="noopener">YouTube'da aç ↗</a></p>
    <div class="row mt" style="gap:6px;flex-wrap:wrap">${ymBtn(ymUrl(a.id))}${ymBtn(YM_EU, "🎧 Tüm bölümleri sırayla dinle")}</div>
    <p class="sub">Yukarıdaki oynatıcı uygulama içinde çalar ama başka uygulamaya geçince ya da ekran kapanınca YouTube onu durdurur. Arka planda dinlemek için 🎧: YouTube Music'te açılır (YouTube Premium'la reklamsız, ekran kapalıyken de çalar).</p>
    <details class="wcart"><summary><b>Bu bölümde neler var?</b></summary><p style="white-space:pre-line">${esc(a.d)}</p></details>
    ${rest.length ? `<h3 class="mt">Önceki bölümler</h3><div class="wcarts">${rest.map(x => `<a class="wcart" style="display:block;color:inherit;text-decoration:none" href="${ytUrl(x.id)}" target="_blank" rel="noopener"><b>${esc(x.t)}</b><div class="sub">${esc(dd(x.at))}${views(x.views)} ↗</div></a><div style="margin:4px 0 8px">${ymBtn(ymUrl(x.id))}</div>`).join("")}</div>` : ""}
    <p class="sub mt">Tüm bölümler: <a href="https://www.youtube.com/playlist?list=PLb1zRcfEhPW8" target="_blank" rel="noopener">Erken Uyarı oynatma listesi ↗</a> · X'te @WinC300 hesabından da yayınlanır.</p>`;
}
function ytList(W) {
  const Y = W.yt || []; if (!Y.length) return '<div class="sub">Video verisi bir sonraki güncellemede gelecek.</div>';
  return `<div class="wcgrid">${Y.map(x => `<a class="wcpost" href="${ytUrl(x.id)}" target="_blank" rel="noopener"><img src="${thumb(x.id)}" alt="" loading="lazy"><b>${esc(x.t)}</b><span class="sub">${esc(dd(x.at))}${views(x.views)}</span></a>`).join("")}</div>
    <div class="row mt" style="gap:6px;flex-wrap:wrap">${ymBtn("https://music.youtube.com/channel/UC_1JvKdZlMvfCurbnUHVIHQ", "🎧 Kanalı YouTube Music'te aç")}</div>
    <p class="sub">Videolar YouTube'da açılır; arka planda (ekran kapalıyken) dinlemek için YouTube Music'i kullan ya da Cyra'ya "eğitim bölüm 19'u dinle" de.</p>`;
}
let last = null;
function render(force) {
  const W = M.wc; const a = $("#wcBrief"), b = $("#wcBlog"), c = $("#wcInd"); if (!a) return;
  if (!force && W && W === last && a.isConnected && a.dataset.ok) return;   // aynı veriyle yeniden çizme (açık haberler kapanmasın)
  last = W; a.dataset.ok = W ? "1" : "";
  if (!W) { a.innerHTML = b.innerHTML = c.innerHTML = '<div class="sub">Yükleniyor…</div>'; return; }
  a.innerHTML = brief(W); b.innerHTML = blog(W); c.innerHTML = ind(W);
  const e = $("#wcEU"), y = $("#wcYT"); if (e) e.innerHTML = W ? eu(W) : ""; if (y) y.innerHTML = W ? ytList(W) : "";
}
/* X paylaşımları: X'in kendi çerçevesi (sunucunun X akışı Efe için aylar önceki paylaşımları döndürüyor) */
/* X: gömülü akış çalışmıyor (girişsiz istek sınırı "Rate limit exceeded"; tarayıcı gömülü çerçevede X oturumunu kullanmıyor) → doğrudan profil bağlantıları */
const XP = [["efebulduk", "Efe Bulduk", "kurucu · canlı cüzdan"], ["Gencelli_Eng", "Efe Gençelli", "kurucu ortak"], ["WinC300R", "Selma", "eğitmen"],
  ["traderRFT", "Ramazan Fatih Topuz", "eğitmen · trader"], ["WinC300", "Winning Circle", "resmi hesap · Erken Uyarı"]];
function xRender() {
  const box = $("#wcX"); if (!box || box.firstChild) return;
  box.innerHTML = `<div class="wcgrid">${XP.map(([h, n, r]) => `<a class="wcpost" href="https://x.com/${h}" target="_blank" rel="noopener"><b>${esc(n)}</b><span class="sub">@${esc(h)} · ${esc(r)}</span><span class="sub" style="color:var(--c1)">Paylaşımları X'te aç ↗</span></a>`).join("")}</div>
    <p class="sub mt">X, başka sitelere gömülen akışları sınırlıyor ("Rate limit exceeded"), X'e giriş yapmış olsan da gömülü akış oturumunu kullanamıyor. Bu yüzden her kişi doğrudan X uygulamasında açılır. İpucu: beşini X'te bir Listeye eklersen tek akışta görürsün.</p>`;
}
PA.renderWc = () => { render(); xRender(); };
document.addEventListener("click", e => {
  const pl = e.target.closest("[data-wcplay]");
  if (pl) { const f = document.createElement("iframe"); f.className = "wcyt"; f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; f.allowFullscreen = true; f.referrerPolicy = "strict-origin-when-cross-origin";
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(pl.dataset.wcplay)}?autoplay=1&rel=0`; pl.replaceWith(f); return; }
  const b = e.target.closest("[data-wcday]"); if (b) { day = +b.dataset.wcday; if (M.wc && $("#wcBrief")) $("#wcBrief").innerHTML = brief(M.wc); } });
})();
/* yüklenemeyen kapak/küçük resim kırık simge göstermesin */
document.addEventListener("error", e => { const im = e.target; if (im instanceof HTMLImageElement && im.closest("#t-wc .wcvid, #t-wc .wcpost, #t-wc .wcind")) im.style.visibility = "hidden"; }, true);
