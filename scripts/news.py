#!/usr/bin/env python3
"""Haber tarayıcı: kripto, makro ve BIST RSS akışları → data/xfeed.json içindeki "news" bölümü

- Her çalıştırmada kaynakları tarar, yeni haberleri konu etiketleriyle (BTC, HYPE, Variational, SPX, makro, BIST, hack, listeleme…)
  ve basit bir olumlu/olumsuz ton skoruyla kaydeder (son 72 saat, en fazla 400 haber).
- Önemli yeni haberleri (hack, listeleme, TGE/airdrop, ETF/SEC kararı, takip ettiğin projeler) bildirim olarak döndürür.
- 2 saatte bir son haberlerin raporunu (konu dağılımı, ton, öne çıkanlar) hazırlar ve bildirim olarak döndürür.
alerts.py bu bildirimleri ntfy ile telefona gönderir. Ücretsizdir: GitHub Actions üzerinde çalışır, API anahtarı gerektirmez.
"""
import html, json, os, re, sys, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FEED_FILE = os.path.join(ROOT, "data", "xfeed.json")
UA = {"User-Agent": "Mozilla/5.0 (compatible; portfoy-asistani/1.0)"}
G = "https://news.google.com/rss/search?hl={hl}&gl={gl}&ceid={gl}:{hl}&q="
FEEDS = [  # (kaynak, adres, dil, kategori)
    ("CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/", "en", "kripto"),
    ("Cointelegraph", "https://cointelegraph.com/rss", "en", "kripto"),
    ("The Block", "https://www.theblock.co/rss.xml", "en", "kripto"),
    ("Decrypt", "https://decrypt.co/feed", "en", "kripto"),
    ("BeInCrypto", "https://beincrypto.com/feed/", "en", "kripto"),
    ("BeInCrypto TR", "https://tr.beincrypto.com/feed/", "tr", "kripto"),
    ("CryptoSlate", "https://cryptoslate.com/feed/", "en", "kripto"),
    ("Bitcoin Magazine", "https://bitcoinmagazine.com/feed", "en", "kripto"),
    ("Google Haberler: Hyperliquid", G.format(hl="en-US", gl="US") + "Hyperliquid", "en", "kripto"),
    ("Google Haberler: Variational", G.format(hl="en-US", gl="US") + "Variational+(Omni+OR+VAR+OR+TGE+OR+airdrop)+crypto+when:7d", "en", "kripto"),
    ("Google Haberler: SPX6900", G.format(hl="en-US", gl="US") + "SPX6900", "en", "kripto"),
    ("Google Haberler: Metric", G.format(hl="en", gl="US") + "%22metric.xyz%22+OR+%22metricxyz%22+OR+%22Metric+DEX%22", "en", "kripto"),
    ("Google Haberler: Metric puan", G.format(hl="en", gl="US") + "%22Metric%22+DEX+points+OR+airdrop+OR+%22oracle-guided%22+when:7d", "en", "kripto"),
    ("Bing Haberler: Metric", "https://www.bing.com/news/search?q=%22metric.xyz%22+OR+%22metricxyz%22&format=rss", "en", "kripto"),
    ("Reddit: Metric", "https://www.reddit.com/search.rss?q=%22metric.xyz%22+OR+metricxyz&sort=new&t=month", "en", "kripto"),
    ("Google Haberler: Kripto", G.format(hl="tr", gl="TR") + "kripto+para+bitcoin", "tr", "kripto"),
    # makro, ekonomi, siyaset, jeopolitik
    ("BBC Dünya", "https://feeds.bbci.co.uk/news/world/rss.xml", "en", "makro"),
    ("BBC Ekonomi", "https://feeds.bbci.co.uk/news/business/rss.xml", "en", "makro"),
    ("Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml", "en", "makro"),
    ("CNBC Ekonomi", "https://www.cnbc.com/id/20910258/device/rss/rss.html", "en", "makro"),
    ("CNBC Dünya piyasaları", "https://www.cnbc.com/id/100727362/device/rss/rss.html", "en", "makro"),
    ("MarketWatch", "https://feeds.content.dowjones.io/public/rss/mw_topstories", "en", "makro"),
    ("Federal Reserve", "https://www.federalreserve.gov/feeds/press_all.xml", "en", "makro"),
    ("Google Haberler: Jeopolitik", G.format(hl="en-US", gl="US") + "geopolitics+OR+sanctions+OR+ceasefire+OR+tariffs", "en", "makro"),
    ("Google Haberler: Fed ve enflasyon", G.format(hl="en-US", gl="US") + "Federal+Reserve+OR+inflation+OR+Treasury+yields", "en", "makro"),
    ("AA Ekonomi", "https://www.aa.com.tr/tr/rss/default?cat=ekonomi", "tr", "makro"),
    ("AA Dünya", "https://www.aa.com.tr/tr/rss/default?cat=dunya", "tr", "makro"),
    ("Bloomberg HT", "https://www.bloomberght.com/rss", "tr", "makro"),
    ("Google Haberler: Türkiye ekonomi", G.format(hl="tr", gl="TR") + "TCMB+OR+enflasyon+OR+faiz+kararı+OR+ekonomi", "tr", "makro"),
    ("Google Haberler: Jeopolitik TR", G.format(hl="tr", gl="TR") + "savaş+OR+yaptırım+OR+ateşkes+OR+jeopolitik", "tr", "makro"),
    ("Google Haberler: Borsa İstanbul", G.format(hl="tr", gl="TR") + "Borsa+%C4%B0stanbul+BIST", "tr", "bist"),
    # analistlerin ücretsiz okunabilen kanalları (X otomatik okunamıyor)
    ("Benjamin Cowen (YouTube)", "https://www.youtube.com/feeds/videos.xml?channel_id=UCRvqjQPSeaWn-uEx-w0XOIg", "en", "analist"),
    ("Lyn Alden (blog)", "https://www.lynalden.com/feed/", "en", "analist"),
    ("Efe Bulduk (Substack)", "https://efebulduk.substack.com/feed", "tr", "analist"),
]
TOPICS = {
    "BTC": ["bitcoin", " btc"], "ETH": ["ethereum", " eth ", "ether "], "SOL": ["solana", " sol "], "HYPE": ["hyperliquid", " hype "],
    "Variational": ["variational", "omni "], "SPX": ["spx6900", "$spx"], "Murad": ["murad"], "RISEx": ["risex", "rise chain"], "Lighter": ["lighter"],
    "Memecoin": ["memecoin", "meme coin", "pepe", "dogecoin", "bonk", "pump.fun"], "Makro": ["fed ", "fomc", "powell", "cpi", "inflation", "rate cut", "rate hike", "faiz", "enflasyon", "treasury"],
    "ETF": [" etf"], "Düzenleme": [" sec ", "regulat", "lawsuit", "düzenleme", "spk", "mica"], "Hack": ["hack", "exploit", "drained", "stolen", "siber saldırı", "hacklen", "çalındı"],
    "Listeleme": ["listing", "lists ", "will list", "listelen"], "Airdrop/TGE": ["airdrop", " tge", "token launch", "token generation"],
    "BIST": ["bist", "borsa istanbul", "dolar/tl", "usd/try"],
    "Merkez Bankası": ["federal reserve", "fed ", "fomc", "powell", "ecb", "lagarde", "tcmb", "merkez bankası", "bank of japan", "boj "],
    "Jeopolitik": ["war ", "missile", "sanction", "ceasefire", "military", "nato", "invasion", "strike on", "iran", "israel", "ukraine", "russia", "taiwan", "gaza", "gazze", "israil", "iran", "rusya", "ukrayna", "hamas", "husi", "çin-tayvan", "savaş", "yaptırım", "ateşkes", "füze", "saldırı", "jeopolitik"],
    "Siyaset": ["election", "president", "congress", "senate", "parliament", "white house", "trump", "seçim", "cumhurbaşkanı", "meclis", "hükümet"],
    "Ekonomi": ["gdp", "recession", "jobs report", "payroll", "unemployment", "tariff", "trade war", "deficit", "büyüme", "işsizlik", "gümrük", "bütçe", "resesyon", "ekonomi"],
    "Emtia": ["oil ", "crude", "brent", "gold ", "opec", "natural gas", "petrol", "altın", "doğalgaz"],
    "Döviz": ["dollar", "yen ", "euro ", "yuan", "currency", "dolar", "kur "], "Metric": ["metric.xyz", "metricxyz", "metric dex", "metric points", "metric's points"], "Perp DEX": ["perp dex", "perpetual dex", "aster", "edgex", "paradex", "derive"],
}
WATCH = {"Metric", "HYPE", "Variational", "SPX", "Murad", "RISEx", "Lighter", "Hack", "Listeleme", "Airdrop/TGE", "ETF", "Analist"}
POS = ["surge", "soar", "rally", "record", "all-time high", "approve", "approval", "gain", "jump", "bullish", "inflow", "partnership", "launch", "yüksel", "rekor", "onay", "artış", "toparlan"]
NEG = ["crash", "plunge", "tumble", "slump", "hack", "exploit", "lawsuit", "ban", "sell-off", "selloff", "outflow", "liquidat", "bearish", "fraud", "düş", "çöküş", "sert satış", "kayıp", "dava"]


def fetch(url):
    try:
        url = urllib.parse.quote(url, safe=":/?&=%+#@,;~*'()!$")   # Türkçe karakterli arama adresleri
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=25) as r:
            return r.read()
    except Exception as e:  # noqa
        print("news: kaynak alınamadı", url[:60], e, file=sys.stderr)
        return None


def text(x):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x or ""))).strip()


def parse(raw, src):
    out = []
    try:
        root = ET.fromstring(raw)
    except ET.ParseError:
        return out
    ns = {"a": "http://www.w3.org/2005/Atom"}
    items = root.findall(".//item") or root.findall(".//a:entry", ns)
    for it in items[:100]:
        g = lambda t: (it.findtext(t) or it.findtext("a:" + t, namespaces=ns) or "")  # noqa
        title = text(g("title")); link = g("link") or ((it.find("a:link", ns).get("href")) if it.find("a:link", ns) is not None else "")
        pub = g("pubDate") or g("published") or g("updated")
        try:
            ts = parsedate_to_datetime(pub).timestamp() if "," in pub else time.mktime(time.strptime(pub[:19], "%Y-%m-%dT%H:%M:%S"))
        except Exception:  # noqa
            ts = time.time()
        desc = text(g("description") or g("summary"))[:280]
        if title:
            out.append({"t": int(ts), "src": src, "title": title, "url": link.strip(), "desc": desc})
    # Google Haberler sonuçları tarihe göre sıralı değil: önce hepsi okunur, en yeni 50 alınır (eskiden ilk 30 alınıyor, yeni haber dışarıda kalabiliyordu)
    return sorted(out, key=lambda x: -x["t"])[:50]


_RX = {}
def hit(w, low):
    """Kelime başı sınırıyla eşleşir: 'bist' 'İstanbul'da, 'kur' 'Kurtuluş'ta değil; 'regulat' gibi kökler yine çalışır."""
    w = w.strip()
    if w not in _RX:
        _RX[w] = re.compile(r"(?<![0-9a-zçğıöşüâî])" + re.escape(w) + (r"(?![0-9a-zçğıöşüâî])" if len(w) <= 3 else ""))
    return bool(_RX[w].search(low))


def tag(it):
    low = " " + (it["title"] + " " + it["desc"]).replace("İ", "i").lower() + " "
    tags = [k for k, ws in TOPICS.items() if any(hit(w, low) for w in ws)]
    tone = sum(hit(w, low) for w in POS) - sum(hit(w, low) for w in NEG)   # "ban" artık "bank" içinde sayılmaz
    score = len(set(tags) & WATCH) * 2 + len(tags) + (3 if "Hack" in tags else 0) + (2 if "Listeleme" in tags else 0) + (2 if {"Jeopolitik", "Merkez Bankası"} & set(tags) and len(tags) >= 2 else 0)
    return {**it, "tags": tags, "tone": max(-2, min(2, tone)), "score": score}


def digest(items, since):
    rec = [i for i in items if i["t"] >= since]
    if not rec:
        return None
    cnt = {}
    for i in rec:
        for t in i["tags"]:
            cnt[t] = cnt.get(t, 0) + 1
    tone = sum(i["tone"] for i in rec) / len(rec)
    top = sorted(rec, key=lambda i: (-i["score"], -i["t"]))[:6]
    label = "olumlu" if tone > 0.15 else "olumsuz" if tone < -0.15 else "karışık"
    return {"t": int(time.time()), "n": len(rec), "tone": round(tone, 2), "label": label,
            "topics": sorted(cnt.items(), key=lambda x: -x[1])[:8], "top": [{k: i[k] for k in ("title", "url", "src", "tags", "t")} for i in top]}


def main(make_digest=True):
    """(bildirimler, rapor) döndürür; bildirimler: [{"title","body","url","tags"}]."""
    try:
        feed = json.load(open(FEED_FILE))
    except Exception:
        feed = {"updated": None, "posts": []}
    N = feed.get("news") or {"items": [], "digests": [], "lastDigest": 0}
    known = {i["url"] or i["title"] for i in N["items"]}
    first_run = not N["items"]
    new = []
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(8) as ex:
        raws = list(ex.map(lambda f: fetch(f[1]), FEEDS))
    for (src, url, lang, cat), raw in zip(FEEDS, raws):
        if not raw:
            continue
        for it in parse(raw, src):
            key = it["url"] or it["title"]
            if key in known or time.time() - it["t"] > 72 * 3600:
                continue
            known.add(key); it = tag(it); it["lang"] = lang; it["cat"] = cat
            if cat == "analist":
                it["tags"] = ["Analist"] + it["tags"]; it["score"] += 3
            if src == "MarketWatch" and not it["tags"]:
                continue  # kişisel finans köşe yazıları; piyasa/makro etiketi yoksa gürültü
            new.append(it)
    for i in N["items"]:  # eski kayıtları yeni etiket kurallarıyla yeniden etiketle
        if i.get("cat") != "analist":
            i.update({k: v for k, v in tag(i).items() if k in ("tags", "tone", "score")})
    N["items"] = [i for i in N["items"] if not (i["src"] == "MarketWatch" and not i["tags"])]
    items = sorted(N["items"] + new, key=lambda i: -i["t"])
    items = [i for i in items if time.time() - i["t"] < 72 * 3600][:700]
    alerts = []
    if not first_run:  # ilk çalıştırmada geçmiş haberler için bildirim yağdırma
        for it in sorted(new, key=lambda i: -i["score"]):
            if set(it["tags"]) & WATCH and it["score"] >= 3:
                alerts.append({"title": f"Haber · {', '.join(it['tags'][:3])}", "body": f"{it['title']} ({it['src']})", "url": it["url"], "tags": it["tags"]})
        alerts = alerts[:5]
    rep = None
    now = time.time()
    if make_digest and now - N.get("lastDigest", 0) >= 2 * 3600 - 300:
        rep = digest(items, max(N.get("lastDigest", 0), now - 12 * 3600))   # iş geç çalışırsa aradaki saatler atlanmaz
        if rep:
            N["digests"] = ([rep] + N.get("digests", []))[:24]
        N["lastDigest"] = int(now)
    N["items"] = items; N["updated"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()); N["sources"] = [f[0] for f in FEEDS]; N["cats"] = {f[0]: f[3] for f in FEEDS}
    feed["news"] = N
    with open(FEED_FILE, "w") as fh:
        json.dump(feed, fh, ensure_ascii=False, separators=(",", ":"))
    print("news:", len(new), "yeni,", len(items), "toplam,", len(alerts), "bildirim,", "rapor" if rep else "rapor yok", file=sys.stderr)
    return alerts, rep


if __name__ == "__main__":
    main()
