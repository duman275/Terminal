#!/usr/bin/env python3
"""Winning Circle herkese açık içerik → data/wc.json (derin iş akışı saatte bir, deep_*.py olarak kendiliğinden çalışır).
api.winningcircle.io tarayıcıdan başka siteye CORS izni vermediği için sunucuda okunur (girişsiz "landing" uçları):
sabah bülteni "Kıssadan Hisse", blog/Candle Club yazıları, WinCAlgo TradingView göstergeleri.
Kişisel veri yok. Log'a yalnızca sayı ve hata türü yazılır. Dosya yalnızca içerik değişince yazılır."""
import html, json, os, re, urllib.request
import xml.etree.ElementTree as ET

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


YT_CH = "UC_1JvKdZlMvfCurbnUHVIHQ"      # youtube.com/@WinningCircle300
YT_EU = "PLb1zRcfEhPW8"                 # "Erken Uyarı" oynatma listesi (haftalık, Pazartesi 11:00 TSİ)
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015", "m": "http://search.yahoo.com/mrss/"}


def rnd(v):
    """İzlenme yuvarlanır: her saat değişen sayı dosyayı her çalıştırmada değiştirip gereksiz commit üretmesin."""
    return v if v < 100 else round(v, -2) if v < 10000 else round(v, -3)


def yt(q, n):
    req = urllib.request.Request("https://www.youtube.com/feeds/videos.xml?" + q, headers={"User-Agent": "Mozilla/5.0 (cybernetic)"})
    with urllib.request.urlopen(req, timeout=30) as f:
        root = ET.fromstring(f.read())
    out = []
    for e in root.findall("a:entry", NS)[:n]:
        vid = e.findtext("yt:videoId", "", NS)
        if not re.match(r"^[\w-]{6,20}$", vid):
            continue
        g = e.find("m:group", NS)
        st = g.find("m:community/m:statistics", NS) if g is not None else None
        out.append({"id": vid, "t": text(e.findtext("a:title", "", NS), 160), "at": e.findtext("a:published", "", NS),
                    "d": text(g.findtext("m:description", "", NS) if g is not None else "", 700),
                    "views": rnd(int(st.get("views"))) if st is not None and (st.get("views") or "").isdigit() else None})
    return out


old = {}
try:
    with open(OUT) as f:
        old = json.load(f)
except Exception:
    pass
new = dict(old)
for k, fn in (("brief", briefs), ("blog", blog), ("ind", indicators),
              ("eu", lambda: yt("playlist_id=" + YT_EU, 15)), ("yt", lambda: yt("channel_id=" + YT_CH, 12))):
    try:
        new[k] = fn()
        print(k, "ok", len(new[k]) if isinstance(new[k], list) else len(new[k].get("items", [])))
    except Exception as e:
        print(k, "hata", type(e).__name__)
if new != old:
    with open(OUT, "w") as f:
        json.dump(new, f, ensure_ascii=False, separators=(",", ":"))
    print("yazıldı")
