#!/usr/bin/env python3
"""Son dakika: önemli haberleri seçer ve ilgili varlıkları bulur → data/news_live.json

- scripts/news.py'deki RSS kaynakları + ABD hisseleri ve teknoloji için ek kaynaklar.
- Her habere 0-10 önem puanı: büyük şirket/coin, sert fiyat hareketi kelimeleri (çöküş, rekor, bilanço, satın alma, hack…),
  merkez bankası/jeopolitik, birden fazla kaynağın aynı olayı vermesi, tazelik.
- İlgili varlıklar: ABD hisseleri (Hyperliquid'de canlı işlem görüyorsa "hl" alanı), kripto (Hyperliquid perp), BIST hisseleri.
"derin-veriler" iş akışı saatte bir çalıştırır; dosya ana dalda data/news_live.json, uygulama 60 sn'de bir okur.
"""
import hashlib, json, os, re, sys, time
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import news  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "news_live.json")
G = news.G.format(hl="en-US", gl="US")
EXTRA = [
    ("CNBC Teknoloji", "https://www.cnbc.com/id/19854910/device/rss/rss.html", "en", "abd"),
    ("CNBC Piyasalar", "https://www.cnbc.com/id/15839069/device/rss/rss.html", "en", "abd"),
    ("CNBC Son dakika", "https://www.cnbc.com/id/100003114/device/rss/rss.html", "en", "abd"),
    ("Yahoo Finance", "https://finance.yahoo.com/news/rssindex", "en", "abd"),
    ("Nasdaq", "https://www.nasdaq.com/feed/rssoutbound?category=Markets", "en", "abd"),
    ("Google Haberler: Büyük teknoloji", G + "Nvidia+OR+Apple+OR+Microsoft+OR+Tesla+OR+Meta+OR+Amazon+OR+Alphabet+when:1d", "en", "abd"),
    ("Google Haberler: Hisse hareketleri", G + "stock+shares+plunge+OR+soar+OR+earnings+OR+guidance+when:1d", "en", "abd"),
    ("Google Haberler: Kripto son dakika", G + "bitcoin+OR+ethereum+OR+crypto+breaking+when:1d", "en", "kripto"),
    # merkeziyetsiz türev borsaları ve stabil para şirketleri: genel kripto akışında az görünür, iki gün geriye bakılır
    ("Google Haberler: Perp DEX", G + "Hyperliquid+OR+%22perp+DEX%22+OR+%22onchain+derivatives%22+OR+%22Variational%22+crypto+when:2d", "en", "kripto"),
    # tokeni beklenen projeler: ortak sorguda Hyperliquid haberleri bunları listeden itiyordu (2026-12-25 Variational takvimi kaçtı)
    ("Google Haberler: Variational", G + "Variational+(token+OR+TGE+OR+airdrop+OR+VAR+OR+Omni)+crypto+when:2d", "en", "kripto"),
    ("Google Haberler: TGE", G + "(%22Metric.xyz%22+OR+RISEx+OR+%22Lighter+LIT%22+OR+Pacifica+OR+%22perp+DEX%22)+(TGE+OR+airdrop+OR+token+launch)+when:2d", "en", "kripto"),
    ("Google Haberler: Projeler", G + "(%22Lighter%22+OR+edgeX+OR+Pacifica+OR+%22RISE+Chain%22+OR+%22Robinhood+Chain%22+OR+%22Circle+Arc%22+OR+%22trade.xyz%22)+crypto+when:2d", "en", "kripto"),
    ("Google Haberler: Güvenlik", G + "(crypto+OR+DeFi+OR+bridge)+(hacked+OR+exploit+OR+drained+OR+stolen)+when:2d", "en", "kripto"),
    ("Google Haberler: Düzenleme", G + "crypto+(SEC+OR+CFTC+OR+Senate+OR+regulation+OR+court)+when:1d", "en", "kripto"),
    ("Google Haberler: Listeleme ve kilit", G + "(Binance+OR+Coinbase+OR+Upbit)+(listing+OR+delist)+OR+%22token+unlock%22+crypto+when:1d", "en", "kripto"),
    ("Google Haberler: Stabil para", G + "Circle+USDC+OR+Tether+USDT+OR+stablecoin+when:2d", "en", "kripto"),
    ("Google Haberler: Anlaşmalar", G + "crypto+(invests+OR+acquires+OR+raises+OR+backs+OR+%22joint+venture%22)+million+when:2d", "en", "kripto"),
]
# büyük para anlaşması: yatırım, satın alma, ortak girişim + tutar
DEAL = re.compile(r"\b(invest(s|ed|ing|ment)?|acquir\w+|acquisition|backs?|commits?|raises?|raised|stake|buys?|joint venture|merge[rs]?|takeover|funding round)\b|yatırım yap|satın al", re.I)
MONEY = re.compile(r"\$\s?(\d+(?:[.,]\d+)?)\s?(m|mn|million|b|bn|billion|milyon|milyar)\b", re.I)


# izlenen projenin token takvimi: tarih, erteleme, dağıtım, kayıt süresi
PROJE = re.compile(r"\b(variational|metric\.xyz|risex|rise chain|lighter|pacifica|nado|hyperliquid|metamask|polymarket)\b", re.I)
TAKVIM = re.compile(r"\b(tge|tokenomics|airdrop|token (?:launch|sale|generation|economic\w*|allocation)|snapshot|claim(?:s|ing)?|\$var)\b", re.I)
ERTELE = re.compile(r"\b(delay\w*|postpone\w*|push(?:es|ed) back|resched\w*|ertelendi|erteliyor|erteledi)\b", re.I)


# şirket adı geçen yerel olay (kaza, hırsızlık, polis): piyasa haberi değil
YEREL = re.compile(r"\b(police|sheriff|stabb\w+|shooting|obituary|killed in|crash victim|family of|cargo|porch|theft suspect|car crash|fatal crash)\b", re.I)


# Variational 24 Eylül: "geri alım ve token kullanımı TGE'den önce açıklanacak"
BEKLENEN = re.compile(r"\bvariational\b.*\b(buybacks?|utility|staking|revenue shar\w*|burns?|listing)\b", re.I)


def izlenen(title):
    """İzlenen proje geçiyor mu; "lighter" sıfat olarak geçiyorsa (lighter regulation) sayılmaz."""
    m = {x.lower() for x in PROJE.findall(title)}
    return bool(m - {"lighter"}) or "lighter" in m and bool(re.search(r"\b(dex|lit|perps?|token|crypto|airdrop)\b", title, re.I))


def takvim(title):
    """0 yok, 1 token takvimi, 2 erteleme."""
    if not (BEKLENEN.search(title) or PROJE.search(title) and TAKVIM.search(title) or PROJE.search(title) and ERTELE.search(title) and re.search(r"\btoken\b", title, re.I)):
        return 0
    return 2 if ERTELE.search(title) else 1


def deal_usd(title):
    """Başlıkta anlaşma sözü ve tutar varsa tutarı (dolar) döndürür."""
    m = MONEY.search(title)
    if not m or not DEAL.search(title):
        return 0
    return float(m[1].replace(",", ".")) * (1e9 if m[2].lower().startswith("b") or m[2].lower() == "milyar" else 1e6)


# şirket / coin adı → (tür, sembol)
NAMES = {
    "nvidia": ("us", "NVDA"), "apple": ("us", "AAPL"), "microsoft": ("us", "MSFT"), "tesla": ("us", "TSLA"), "amazon": ("us", "AMZN"), "alphabet": ("us", "GOOGL"),
    "google": ("us", "GOOGL"), "meta platforms": ("us", "META"), "facebook": ("us", "META"), "netflix": ("us", "NFLX"), "amd": ("us", "AMD"), "advanced micro devices": ("us", "AMD"),
    "intel": ("us", "INTC"), "broadcom": ("us", "AVGO"), "tsmc": ("us", "TSM"), "taiwan semiconductor": ("us", "TSM"), "micron": ("us", "MU"), "oracle": ("us", "ORCL"),
    "palantir": ("us", "PLTR"), "coinbase": ("us", "COIN"), "microstrategy": ("us", "MSTR"), "strategy inc": ("us", "MSTR"), "robinhood": ("us", "HOOD"),
    "circle": ("us", "CRCL"), "gamestop": ("us", "GME"), "eli lilly": ("us", "LLY"), "costco": ("us", "COST"), "alibaba": ("us", "BABA"), "arm holdings": ("us", "ARM"),
    "asml": ("us", "ASML"), "qualcomm": ("us", "QCOM"), "dell": ("us", "DELL"), "ibm": ("us", "IBM"), "snowflake": ("us", "SNOW"), "crowdstrike": ("us", "CRWD"),
    "cloudflare": ("us", "NET"), "reddit": ("us", "RDDT"), "rivian": ("us", "RIVN"), "coreweave": ("us", "CRWV"), "super micro": ("us", "SMCI"), "salesforce": ("us", "CRM"),
    "jpmorgan": ("us", "JPM"), "berkshire": ("us", "BRK.B"), "walmart": ("us", "WMT"), "boeing": ("us", "BA"), "disney": ("us", "DIS"), "openai": ("us", "OAI"), "chatgpt": ("us", "OAI"), "ionq": ("us", "IONQ"), "gopro": ("us", "GPRO"), "xiaomi": ("us", "XIAOMI"),
    "s&p 500": ("us", "SP500"), "nasdaq": ("us", "XYZ100"), "gold price": ("us", "GOLD"), "oil price": ("us", "CL"), "crude": ("us", "CL"),
    "bitcoin": ("crypto", "BTC"), "ethereum": ("crypto", "ETH"), "ether ": ("crypto", "ETH"), "solana": ("crypto", "SOL"), "xrp": ("crypto", "XRP"), "dogecoin": ("crypto", "DOGE"),
    "hyperliquid": ("crypto", "HYPE"), "bnb": ("crypto", "BNB"), "cardano": ("crypto", "ADA"), "chainlink": ("crypto", "LINK"), "spx6900": ("crypto", "SPX"), "pepe": ("crypto", "PEPE"),
    "sui ": ("crypto", "SUI"), "aave": ("crypto", "AAVE"), "uniswap": ("crypto", "UNI"), "tron": ("crypto", "TRX"), "avalanche": ("crypto", "AVAX"),
    "türk hava yolları": ("bist", "THYAO"), "thy ": ("bist", "THYAO"), "aselsan": ("bist", "ASELS"), "garanti": ("bist", "GARAN"), "akbank": ("bist", "AKBNK"),
    "koç holding": ("bist", "KCHOL"), "sabancı": ("bist", "SAHOL"), "tüpraş": ("bist", "TUPRS"), "ereğli": ("bist", "EREGL"), "şişecam": ("bist", "SISE"),
    "ford otosan": ("bist", "FROTO"), "pegasus": ("bist", "PGSUS"), "turkcell": ("bist", "TCELL"), "bim ": ("bist", "BIMAS"), "borsa istanbul": ("bist", "XU100"), "bist 100": ("bist", "XU100"),
}
NAMES.update({
    # Hyperliquid trade[XYZ] / io hisseleri ve endeksleri
    "hood ": ("us", "HOOD"), "sandisk": ("us", "SNDK"), "sk hynix": ("us", "SKHX"), "samsung": ("us", "SMSN"), "softbank": ("us", "SOFTBANK"), "hyundai": ("us", "HYUNDAI"),
    "kioxia": ("us", "KIOXIA"), "hims & hers": ("us", "HIMS"), "draftkings": ("us", "DKNG"), "lumentum": ("us", "LITE"), "blackstone": ("us", "BX"), "marvell": ("us", "MRVL"),
    "rocket lab": ("us", "RKLB"), "zoom": ("us", "ZM"), "ebay": ("us", "EBAY"), "nokia": ("us", "NOK"), "blackberry": ("us", "BB"), "servicenow": ("us", "NOW"),
    "nebius": ("us", "NBIS"), "western digital": ("us", "WDC"), "bloom energy": ("us", "BE"), "applied materials": ("us", "AMAT"), "ge vernova": ("us", "GEV"),
    "iren ": ("us", "IREN"), "moderna": ("us", "MRNA"), "chevron": ("us", "CVX"), "lam research": ("us", "LRCX"), "corning": ("us", "GLW"), "accenture": ("us", "ACN"),
    "catl": ("us", "CATL"), "reliance": ("us", "RELIANCE"), "snap inc": ("us", "SNAP"), "snapchat": ("us", "SNAP"), "take-two": ("us", "TTWO"), "nu holdings": ("us", "NU"),
    "mercadolibre": ("us", "MELI"), "seagate": ("us", "STX"), "palo alto networks": ("us", "PANW"), "tencent": ("us", "TENCENT"), "bitmine": ("us", "BMNR"),
    "spacex": ("us", "SPCX"), "anthropic": ("us", "ANTH"), "zhipu": ("us", "ZHIPU"), "minimax": ("us", "MINIMAX"), "cambricon": ("us", "CAMBRICON"), "shein": ("us", "SHEIN"),
    "unitree": ("us", "UNITREE"), "intercontinental exchange": ("us", "ICE"), "dow jones": ("us", "US30"), "russell 2000": ("us", "SMALL2000"), "vix": ("us", "VIX"),
    "nikkei": ("us", "JP225"), "kospi": ("us", "KR200"), "nifty": ("us", "NIFTY"), "ibovespa": ("us", "IBOV"), "dollar index": ("us", "DXY"), "treasury": ("us", "TLT"),
    # emtialar
    "gold ": ("us", "GOLD"), "bullion": ("us", "GOLD"), "altın": ("us", "GOLD"), "silver": ("us", "SILVER"), "gümüş": ("us", "SILVER"), "platinum": ("us", "PLATINUM"),
    "palladium": ("us", "PALLADIUM"), "copper": ("us", "COPPER"), "bakır": ("us", "COPPER"), "aluminium": ("us", "ALUMINIUM"), "aluminum": ("us", "ALUMINIUM"),
    "wti": ("us", "CL"), "oil ": ("us", "CL"), "petrol": ("us", "CL"), "brent": ("us", "BRENTOIL"), "natural gas": ("us", "NATGAS"), "doğalgaz": ("us", "NATGAS"),
    "uranium": ("us", "URANIUM"), "wheat": ("us", "WHEAT"), "buğday": ("us", "WHEAT"), "corn ": ("us", "CORN"), "heating oil": ("us", "HO"), "yen ": ("us", "JPY"),
})
NAMES.pop("gold price", None); NAMES.pop("oil price", None)


def crypto_names():
    """CoinGecko ilk 300 coin: ad → sembol (4+ harfli adlar; yaygın kelimelerle çakışanlar hariç)."""
    import urllib.request
    skip = {"bitcoin cash", "tether", "usdc", "wrapped", "staked", "bridged", "dai", "first digital", "ethena usde", "usds", "the open network", "pi network"}
    common = {"story", "chain", "pump", "flow", "gate", "mantle", "core", "maker", "monero", "kaspa", "stacks", "theta", "render", "aptos", "celestia", "bonk", "jupiter", "sonic", "pyth", "ondo", "ethena", "sky", "virtual", "walrus", "plasma", "aster", "lido dao", "lido"}
    out = {}
    try:
        for pg in (1, 2):
            req = urllib.request.Request(f"https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=150&page={pg}", headers=news.UA)
            with urllib.request.urlopen(req, timeout=25) as r:
                for c in json.loads(r.read()):
                    n, sym = c["name"].lower(), c["symbol"].upper()
                    if len(n) < 4 or any(k in n for k in skip) or (n in common and len(n) < 7):
                        continue
                    out.setdefault(n, ("crypto", sym))
            time.sleep(2)
    except Exception as e:  # noqa
        print("coingecko adları alınamadı", e, file=sys.stderr)
    return out


DYN = set()   # CoinGecko'dan gelen adlar: yalnızca kripto bağlamında eşleşir
CTX = re.compile(r"crypto|token|coin|blockchain|defi|altcoin|memecoin|kripto|airdrop|staking|\$[a-z]{2,6}\b", re.I)
TICK = re.compile(r"\(([A-Z]{1,5})\)|\$([A-Z]{2,6})\b|\b(?:NASDAQ|NYSE):\s?([A-Z]{1,5})\b")
BIG = {"NVDA", "AAPL", "MSFT", "TSLA", "AMZN", "GOOGL", "META", "AVGO", "TSM", "BTC", "ETH", "SP500", "XYZ100"}
STRONG = ["plunge", "plummet", "crash", "soar", "skyrocket", "surge", "tumble", "record high", "all-time high", "earnings", "beats", "misses", "guidance", "downgrade", "upgrade",
          "acquire", "acquisition", "merger", "buyout", "bankrupt", "chapter 11", "antitrust", "ban ", "export control", "tariff", "probe", "investigation", "lawsuit", "sec charges",
          "hack", "exploit", "etf approv", "jump", "slump", "sink", "spike", "rall", "steps down", "resign", "reinstat", "fired", "ousted", "appoint", "rate cut", "rate hike", "emergency", "halted", "trillion", "breaking", "çöktü", "rekor", "sert düş", "sert yüksel", "faiz kararı", "satın al", "iflas",
          # piyasa yapısı / işlem saatleri (ör. Nasdaq 23/5, gece seansı)
          "23/5", "24/5", "24/7 trading", "23-hour", "24-hour trading", "overnight trading", "overnight session", "extended hours", "extended-hours", "trading hours", "always-on", "işlem saatleri", "gece seansı"]


def hl_sets():
    """Hyperliquid'de işlem gören semboller: ABD (xyz) ve kripto perp."""
    import urllib.request

    def post(body):
        try:
            req = urllib.request.Request("https://api.hyperliquid.xyz/info", data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **news.UA})
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.loads(r.read())
        except Exception:
            return None
    u = post({"type": "meta", "dex": "xyz"}) or {}
    io = post({"type": "meta", "dex": "io"}) or {}
    u = {"universe": (u.get("universe") or []) + (io.get("universe") or [])}
    c = post({"type": "meta"}) or {}
    us = {}
    for a in u.get("universe", []):
        if not a.get("isDelisted"):
            us.setdefault(a["name"].split(":")[-1], a["name"])   # xyz önce
    return (us,
            {a["name"] for a in c.get("universe", []) if not a.get("isDelisted")})


def assets_of(it, us_hl, cr_hl):
    txt = it["title"] + " " + it.get("desc", "")
    low = " " + txt.replace("İ", "i").lower() + " "
    found = []
    ctx = bool(CTX.search(txt))
    for name, (k, s) in NAMES.items():
        if name in DYN and not ctx:
            continue
        if news.hit(name, low):
            found.append((k, s))
    for m in TICK.finditer(txt):
        s = next(g for g in m.groups() if g)
        if s in us_hl:
            found.append(("us", s))
        elif s in cr_hl:
            found.append(("crypto", s))
    out, seen = [], set()
    for k, s in found:
        if (k, s) in seen:
            continue
        seen.add((k, s))
        a = {"k": k, "s": s}
        if k == "us" and s in us_hl:
            a["hl"] = us_hl[s]
        elif k == "crypto" and s in cr_hl:
            a["hl"] = s
        out.append(a)
    return out[:4]


def norm_title(t):
    return set(w for w in re.findall(r"[a-zçğıöşü0-9]{4,}", t.lower()) if w not in {"with", "from", "after", "this", "that", "says", "will", "have", "their", "about"})


def main():
    feeds = news.FEEDS + EXTRA
    with ThreadPoolExecutor(16) as ex:
        raws = list(ex.map(lambda f: news.fetch(f[1]), feeds))
    now = time.time()
    items = []
    for (src, url, lang, cat), raw in zip(feeds, raws):
        if not raw:
            continue
        for it in news.parse(raw, src):
            if now - it["t"] > 48 * 3600 or it["t"] > now + 600:
                continue
            it = news.tag(it); it["cat"] = cat; it["lang"] = lang
            items.append(it)
    us_hl, cr_hl = hl_sets()
    for n, v in crypto_names().items():
        if n not in NAMES:
            NAMES[n] = v; DYN.add(n)
    # aynı olayı veren kaynakları kümele (başlık kelime örtüşmesi)
    items.sort(key=lambda i: -i["t"])
    clusters = []
    for it in items:
        w = norm_title(it["title"])
        for c in clusters:
            if len(w & c["w"]) >= max(3, int(0.5 * min(len(w), len(c["w"])))):
                c["srcs"].add(it["src"]); c["n"] += 1
                break
        else:
            clusters.append({"it": it, "w": w, "srcs": {it["src"]}, "n": 1, "t": it["t"]})
    out = []
    for c in clusters:
        it = c["it"]; low = (it["title"] + " " + it.get("desc", "")).lower()
        a = assets_of(it, us_hl, cr_hl)
        why = []
        imp = min(it.get("score", 0), 4) * 0.6
        if any(x["s"] in BIG for x in a):
            imp += 2; why.append("büyük şirket/coin")
        elif a:
            imp += 1
        st = [w for w in STRONG if w in low]
        if st:
            imp += 2 + min(len(st) - 1, 2) * 0.5; why.append("güçlü olay: " + ", ".join(st[:3]))
        tk = takvim(it["title"])
        if tk:
            imp += 6 if tk == 2 else 5; why.append("token takvimi ertelendi" if tk == 2 else "token takvimi")
        if izlenen(it["title"]):
            imp += 2; why.append("izlenen proje")
        if YEREL.search(it["title"]):
            imp -= 5; why.append("yerel olay")
        mv = [float(x) for x in re.findall(r"(\d{1,3}(?:\.\d+)?)\s?%", it["title"])]
        if mv and re.search(r"jump|soar|surge|plunge|tumble|fall|drop|sink|rise|rall|crash|slump|spike|yüksel|düş|çök", low):
            big = max(mv); imp += 3 if big >= 10 else 2 if big >= 5 else 0.5; why.append(f"%{big:g} fiyat hareketi")
        if re.search(r"\bceo\b", low) and re.search(r"steps down|resign|reinstat|fired|ousted|appoint|names new|replac", low):
            imp += 1.5; why.append("CEO değişikliği")
        if {"Merkez Bankası", "Jeopolitik", "Hack", "ETF"} & set(it.get("tags", [])):
            imp += 1.5; why.append("piyasa geneli")
        if len(c["srcs"]) > 1:
            imp += min(len(c["srcs"]) - 1, 4) * 0.8; why.append(f"{len(c['srcs'])} kaynak")
        if re.search(r"\b(says|predicts|warns|could|may|might|opinion|analyst says|how often|why|here's|what to know|explained)\b|\?", it["title"].lower()) and not re.search(r"\d+\s?%", it["title"]):
            imp -= 2; why.append("yorum/tahmin haberi")
        d = deal_usd(it["title"])
        if d >= 5e7:
            imp += 3.5 if d >= 2.5e8 else 2.5; why.append("büyük anlaşma")
        if len(c["srcs"]) == 1 and c["n"] >= 3:
            imp += min(c["n"] - 1, 4) * 0.6; why.append(f"{c['n']} kaynak")
        # çok kaynağın yazdığı büyük olay iki gün kalır; gerisi 12 saatte düşer
        big = d >= 1e8 or tk or imp >= 6
        age_h = (now - c["t"]) / 3600
        if age_h > 12 and not big:
            continue
        imp -= max(0, age_h - 2) * (0.06 if d >= 1e8 or tk else 0.12 if big else 0.25)
        imp = round(max(0, min(10, imp)), 1)
        if imp < 3:
            continue
        out.append({"id": hashlib.md5(it["url"].encode()).hexdigest()[:12], "t": it["t"], "title": it["title"], "url": it["url"], "src": it["src"], "desc": it.get("desc", "")[:400],
                    "tags": it.get("tags", []), "tone": it.get("tone", 0), "cat": it.get("cat"), "lang": it.get("lang"), "assets": a, "imp": imp, "why": why,
                    "srcs": sorted(c["srcs"])[:6], **({"uzun": 1} if big else {})})
    out.sort(key=lambda x: (-x["imp"], -x["t"]))
    # aynı olayın farklı başlıkları: aynı ana varlık, 8 saat içinde, ortak anahtar kelimeler → tek satır, kaynak sayısı artar
    merged = []
    for x in out:
        w = norm_title(x["title"]) - {a["s"].lower() for a in x["assets"]}
        a0 = x["assets"][0]["s"] if x["assets"] else None
        for y in merged:
            if a0 and y["assets"] and y["assets"][0]["s"] == a0 and abs(y["t"] - x["t"]) < 8 * 3600 and len(w & y["_w"]) >= 2:
                y["srcs"] = sorted(set(y["srcs"]) | set(x["srcs"]) | {x["src"]})[:8]
                for a in x["assets"]:
                    if a["s"] not in {b["s"] for b in y["assets"]} and len(y["assets"]) < 4:
                        y["assets"].append(a)
                break
        else:
            x["_w"] = w; merged.append(x)
    for x in merged:
        x.pop("_w", None)
        if len(x["srcs"]) > 1 and not any(w.endswith("kaynak") for w in x["why"]):
            x["why"].append(f"{len(x['srcs'])} kaynak")
    out = merged
    res = {"asOf": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "items": out[:90], "n": len(items)}
    with open(OUT, "w") as fh:
        json.dump(res, fh, ensure_ascii=False, separators=(",", ":"))
    print("news_live", len(items), "haber,", len(out), "önemli; en üst:", out[0]["title"][:80] if out else "-", file=sys.stderr)
    return 0


if __name__ == "__main__":
    try:
        import news_topics
        news_topics.main()
    except Exception as exc:
        print("news_topics", type(exc).__name__, file=sys.stderr)
    sys.exit(main())
