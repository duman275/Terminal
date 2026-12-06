#!/usr/bin/env python3
"""Winning Circle herkese açık içerik → data/wc.json (derin iş akışı saatte bir, deep_*.py olarak kendiliğinden çalışır).
api.winningcircle.io tarayıcıdan başka siteye CORS izni vermediği için sunucuda okunur (girişsiz "landing" uçları):
sabah bülteni "Kıssadan Hisse", blog/Candle Club yazıları, WinCAlgo TradingView göstergeleri.
Kişisel veri yok. Log'a yalnızca sayı ve hata türü yazılır. Dosya yalnızca içerik değişince yazılır."""
import html, json, os, re, urllib.request

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "wc.json")
API = "https://api.winningcircle.io/"
UA = {"User-Agent": "Mozilla/5.0 (cybernetic)", "Accept": "application/json"}


def get(path):
    with urllib.request.urlopen(urllib.request.Request(API + path, headers=UA), timeout=30) as f:
        return json.load(f)["data"]


def https(u):
    return u if isinstance(u, str) and re.match(r"^https?://", u) else None


def text(h, n):
    t = html.unescape(re.sub(r"<[^>]+>", " ", h or ""))
    t = re.sub(r"\s+", " ", t).strip()
    return t if len(t) <= n else t[: n - 1].rsplit(" ", 1)[0] + "…"


def briefs():
    out = []
    for b in get("landing/morningBrief/recent")[:5]:
        j = json.loads(b.get("jsonContent") or "{}")
        arts = [{"t": text(a.get("title"), 220), "s": text(a.get("summary"), 600), "u": https(a.get("link")),
                 "src": text(a.get("source"), 40), "at": a.get("published_at")} for a in (j.get("articles") or [])[:15]]
        out.append({"date": b.get("briefDate"), "title": text((j.get("meta") or {}).get("title"), 60) or "Kıssadan Hisse",
                    "label": (j.get("meta") or {}).get("date_label"), "arts": arts})
    return out


def blog():
    # API sayfalaması yalnızca 5'erli doğru (size büyüyünce eski yazılar dönüyor) → 5'erli iki sayfa
    d = get("landing/blog?page=1&size=5")
    d["data"] = (d.get("data") or []) + (get("landing/blog?page=2&size=5").get("data") or [])
    return {"total": d.get("total"), "items": [{"id": x.get("id"), "t": text(x.get("title"), 160), "img": https(x.get("imageUrl")),
             "cat": text((x.get("category") or {}).get("description"), 40), "at": x.get("publishedAt"),
             "kw": [text(k.get("keyword"), 30) for k in (x.get("keywords") or [])][:4]}
             for x in sorted(d.get("data") or [], key=lambda x: x.get("publishedAt") or "", reverse=True)]}


def indicators():
    out = []
    for x in get("landing/tradingViewScript"):
        img = (x.get("images") or [{}])[0]
        pid = x.get("pineScriptId")
        out.append({"id": x.get("id"), "n": text(x.get("name"), 60), "free": bool(x.get("isFree")),
                    "d": text((img.get("description") if img else None) or x.get("description"), 320),
                    "img": https(x.get("mobileImageUrl")) or https(img.get("imageUrl") if img else None),
                    "tv": f"https://www.tradingview.com/script/{pid}/" if pid and re.match(r"^[A-Za-z0-9]+$", pid) else None})
    return out


old = {}
try:
    with open(OUT) as f:
        old = json.load(f)
except Exception:
    pass
new = dict(old)
for k, fn in (("brief", briefs), ("blog", blog), ("ind", indicators)):
    try:
        new[k] = fn()
        print(k, "ok", len(new[k]) if isinstance(new[k], list) else len(new[k].get("items", [])))
    except Exception as e:
        print(k, "hata", type(e).__name__)
if new != old:
    with open(OUT, "w") as f:
        json.dump(new, f, ensure_ascii=False, separators=(",", ":"))
    print("yazıldı")
