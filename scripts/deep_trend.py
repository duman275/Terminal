#!/usr/bin/env python3
"""Cybernetic · anlatı (narrative) ve trend radarı (v376). derin.yml'in deep_* adımıyla SAATTE BİR çalışır (döngü/bekleme yok).

Kripto, ABD hisseleri, BIST ve emtiada hangi anlatının ısındığını HABER BAŞLIKLARI ve X PAYLAŞIM METİNLERİNDEN ölçer
(X'in kendisi okunamasa bile sunucunun zaten topladığı data/xfeed.json paylaşımları ve haber başlıkları yeter):
  - Google Haberler aramaları (İngilizce + Türkçe; piyasa başına), CoinDesk / Cointelegraph / Decrypt RSS
  - data/xfeed.json (X paylaşımları + haberler), data/news_live.json, data/radar.json
Her tema (THEMES) için: son 24 sa / 7 g / 30 g bahis sayısı, önceki günlerin ortalamasına göre ısınma (mom), 7 günlük eğim,
basit ton (olumlu/olumsuz kelimeler), 30 günlük günlük seri ve en yeni 3 başlık. Fiyat teyidi ve öngörü tarayıcıda (assets/cyratrend.js).
Bildirim (ntfy): bir tema belirgin ısınınca (mom >= 3, 24 sa >= 6 bahis), tema başına 3 günde bir, çalıştırma başına en çok 2; gece (TSİ 00-07) sabaha bekletilir.
Çıktı data/trend.json (tarayıcı okur) + data/trend_raw.json (başlık deposu, 31 gün; herkese açık haber özeti; kişisel veri YOK). Kayıtlara yalnızca sayılar yazılır.
"""
import json, os, re, sys, time, html, hashlib, urllib.request, urllib.parse
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, "data", *a)  # noqa
UA = {"User-Agent": "Mozilla/5.0 (cybernetic-trend)"}
NOW = int(time.time())
TR = timezone(timedelta(hours=3))


def GN(q, tr=False):
    loc = "&hl=tr&gl=TR&ceid=TR:tr" if tr else "&hl=en-US&gl=US&ceid=US:en"
    return "https://news.google.com/rss/search?q=" + urllib.parse.quote(q) + loc


FEEDS = [
    ("kripto", GN("crypto OR bitcoin OR ethereum OR altcoin OR defi when:2d")),
    ("kripto", GN("stablecoin OR tokenization OR \"prediction market\" OR memecoin OR \"perp dex\" when:3d")),
    ("abd", GN("stocks OR \"S&P 500\" OR Nasdaq sector rally OR selloff when:2d")),
    ("abd", GN("shares surge OR shares jump OR stocks soar theme investors when:2d")),
    ("bist", GN("Borsa İstanbul hisse sektör when:2d", True)),
    ("bist", GN("BIST 100 hisseleri yükseldi OR düştü when:2d", True)),
    ("emtia", GN("oil prices OR crude OR OPEC OR \"natural gas\" when:2d")),
    ("emtia", GN("gold price OR silver OR copper OR uranium OR wheat when:2d")),
    ("makro", GN("Fed rate OR inflation OR tariffs OR dollar index when:2d")),
    ("makro", GN("TCMB faiz OR enflasyon OR dolar TL when:2d", True)),
    ("jeopolitik", GN("war OR sanctions OR ceasefire OR missile OR NATO OR Taiwan OR Iran OR Ukraine OR \"Middle East\" when:2d")),
    ("siyaset", GN("Trump OR Congress OR Senate OR election OR White House policy markets when:2d")),
    ("siyaset", GN("Türkiye siyaset OR seçim OR kabine OR Erdoğan ekonomi when:2d", True)),
    ("ekonomi", GN("jobs report OR CPI OR GDP OR recession OR earnings season OR consumer spending when:2d")),
    ("teknoloji", GN("OpenAI OR Anthropic OR Nvidia OR \"artificial intelligence\" OR AI model launch when:2d")),
    ("teknoloji", GN("quantum computing OR quantum computer OR post-quantum when:4d")),
    ("teknoloji", GN("privacy OR surveillance OR data protection OR encryption law OR Tornado Cash when:4d")),
    ("kripto", GN("SEC crypto OR crypto bill OR MiCA OR stablecoin law OR crypto regulation when:3d")),
    ("kripto", "https://www.coindesk.com/arc/outboundfeeds/rss/"),
    ("kripto", "https://cointelegraph.com/rss"),
    ("kripto", "https://decrypt.co/feed"),
]

# id, piyasa, ad, anahtar kelime (İng + Türkçe), vekil varlıklar (Hyperliquid sembolü; xyz: = ABD hissesi/emtia kontratı; bist: = BIST kodu)
THEMES = [
    ("gizlilik", "kripto", "Gizlilik coinleri", r"privacy|zcash|\bzec\b|monero|\bxmr\b|shielded|railgun|tornado cash|gizlilik", ["ZEC", "XMR", "DASH"]),
    ("ai_ajan", "kripto", "Yapay zekâ ajanları", r"ai agents?|agentic|virtuals|bittensor|\btao\b|ai16z|yapay zeka ajan", ["TAO", "FET", "VIRTUAL"]),
    ("rwa", "kripto", "Tokenizasyon (RWA)", r"tokeniz|\brwa\b|real[- ]world asset|tokenized (stock|treasur|fund)|buidl|ondo", ["ONDO", "LINK"]),
    ("stabil", "kripto", "Stablecoinler", r"stablecoin|genius act|\busdc\b|tether|\busdt\b|stabil coin", ["ENA"]),
    ("perpdex", "kripto", "Perp DEX'ler", r"perp(etual)? dex|hyperliquid|aster|lighter|perpetual futures dex", ["HYPE", "ASTER", "LIT"]),
    ("tahmin", "kripto", "Tahmin piyasaları", r"prediction market|polymarket|kalshi|tahmin piyasa", []),
    ("hazine", "kripto", "Kripto hazine şirketleri", r"treasury compan|digital asset treasur|\bdat\b|saylor|microstrategy|strategy inc|\bmstr\b|bitcoin treasury", ["BTC", "xyz:MSTR"]),
    ("etf", "kripto", "Kripto ETF'leri", r"\betfs?\b.*(crypto|bitcoin|ether|solana|xrp|staking)|(crypto|bitcoin|ether|solana|xrp).*\betfs?\b|spot etf", ["BTC", "ETH", "SOL", "XRP"]),
    ("kuantum", "kripto", "Kuantum riski / kuantum", r"quantum|kuantum", ["BTC"]),
    ("meme", "kripto", "Memecoinler", r"memecoin|meme coin|pump\.fun|\bbonk\b|\bpepe\b|dogecoin|\bwif\b", ["DOGE", "kPEPE", "PUMP"]),
    ("l1", "kripto", "Yeni L1/L2 ağlar", r"monad|megaeth|berachain|\bsui\b|aptos|new (layer|l1|blockchain)|mainnet launch", ["SUI", "APT"]),
    ("depin", "kripto", "DePIN / merkeziyetsiz altyapı", r"depin|helium|render network|filecoin|decentralized (compute|gpu)", ["RENDER", "FIL"]),
    ("btcfi", "kripto", "Bitcoin DeFi / L2", r"btcfi|bitcoin (defi|l2|layer 2|staking)|babylon|stacks", ["STX"]),
    ("ai_cip", "abd", "Yapay zekâ ve çipler", r"nvidia|semiconductor|\bchips?\b|\bgpu\b|broadcom|\bamd\b|tsmc|ai stocks|yapay zeka|çip", ["xyz:NVDA", "xyz:SMH", "xyz:AMD"]),
    ("enerji_ai", "abd", "Veri merkezi enerjisi / nükleer", r"data cent(er|re)s?|power demand|nuclear|\bsmr\b|oklo|constellation|vistra|utilit|nükleer|veri merkez", ["xyz:GEV", "xyz:URANIUM", "xyz:BE"]),
    ("kuantum_h", "abd", "Kuantum bilişim hisseleri", r"quantum computing|ionq|rigetti|d-wave|quantinuum|kuantum bilgisayar", ["xyz:IBM"]),
    ("savunma_us", "abd", "Savunma ve drone", r"defen[cs]e stocks?|lockheed|raytheon|pentagon|drone|palantir|anduril", ["xyz:PLTR"]),
    ("kripto_h", "abd", "Kripto hisseleri", r"coinbase|robinhood|circle (stock|shares|ipo)|crypto stocks|bitcoin miners?|galaxy digital", ["xyz:COIN", "xyz:HOOD", "xyz:CRCL"]),
    ("robot", "abd", "Robotik / otonom araç", r"robot|humanoid|optimus|robotaxi|autonomous|otonom", ["xyz:TSLA"]),
    ("obezite", "abd", "Obezite ilaçları (GLP-1)", r"glp-1|ozempic|wegovy|zepbound|eli lilly|novo nordisk|obezite", ["xyz:LLY"]),
    ("uzay", "abd", "Uzay şirketleri", r"spacex|space stocks|rocket lab|starlink|uzay şirket", ["xyz:RKLB", "xyz:SPCX"]),
    ("fed", "makro", "Fed ve faiz", r"\bfed\b|federal reserve|rate cuts?|rate hikes?|powell|interest rates?|faiz indirim|faiz artır", ["xyz:SP500", "BTC"]),
    ("gumruk", "makro", "Gümrük tarifeleri / ticaret savaşı", r"tariffs?|trade war|gümrük|ticaret savaş", ["xyz:SP500"]),
    ("dolar", "makro", "Dolar ve kur", r"dollar index|\bdxy\b|strong dollar|weak dollar|dolar/tl|dolar endeks|kur şok|\btl\b değer", ["xyz:DXY"]),
    ("banka", "bist", "Bankacılık", r"(?<!merkez )banka|bankacılık|akbank|garanti bbva|yapı kredi|iş bankası|halkbank|vakıfbank", ["bist:AKBNK", "bist:GARAN", "bist:YKBNK"]),
    ("savunma_tr", "bist", "Savunma sanayii", r"savunma|aselsan|roketsan|baykar|otokar|ssb|tusaş", ["bist:ASELS", "bist:OTKAR"]),
    ("havacilik", "bist", "Havacılık", r"türk hava yolları|\bthy\b|pegasus|havacılık|havayolu|yolcu sayısı", ["bist:THYAO", "bist:PGSUS"]),
    ("enerji_tr", "bist", "Elektrik ve yenilenebilir enerji", r"elektrik|yenilenebilir|güneş enerji|rüzgar|epdk|enerjisa|aksa enerji", ["bist:ENJSA", "bist:AKSEN", "bist:ASTOR"]),
    ("celik", "bist", "Demir-çelik", r"demir çelik|çelik|erdemir|ereğli|kardemir", ["bist:EREGL", "bist:KRDMD"]),
    ("faiz_tr", "bist", "TCMB faizi ve enflasyon", r"tcmb|merkez bankası faiz|politika faizi|enflasyon|ppk", ["bist:XU100"]),
    ("perakende", "bist", "Perakende", r"perakende|bim|migros|şok market|mağaza", ["bist:BIMAS", "bist:MGROS"]),
    ("otomotiv", "bist", "Otomotiv", r"otomotiv|ford otosan|tofaş|otomobil satış", ["bist:FROTO", "bist:TOASO"]),
    ("insaat", "bist", "İnşaat ve GYO", r"inşaat|konut satış|\bgyo\b|emlak konut|kentsel dönüşüm", ["bist:EKGYO"]),
    ("turizm", "bist", "Turizm", r"turizm|turist|otel doluluk", []),
    ("petrol", "emtia", "Petrol", r"\boil\b|crude|brent|\bwti\b|opec|petrol", ["xyz:CL", "xyz:BRENTOIL", "xyz:XLE"]),
    ("altin", "emtia", "Altın", r"\bgold\b|altın|bullion", ["xyz:GOLD"]),
    ("gumus", "emtia", "Gümüş", r"\bsilver\b|gümüş", ["xyz:SILVER"]),
    ("bakir", "emtia", "Bakır ve metaller", r"copper|bakır|aluminium|aluminum|nickel|lithium|lityum", ["xyz:COPPER"]),
    ("dogalgaz", "emtia", "Doğalgaz", r"natural gas|\blng\b|doğalgaz|doğal gaz", ["xyz:NATGAS"]),
    ("uranyum", "emtia", "Uranyum", r"uranium|uranyum", ["xyz:URANIUM", "xyz:URNM"]),
    ("jeo_war", "jeopolitik", "Savaş ve çatışmalar", r"\bwar\b|missile|airstrike|ceasefire|invasion|savaş|füze|ateşkes|saldırı", ["xyz:GOLD", "xyz:CL", "xyz:VIX"]),
    ("jeo_cin", "jeopolitik", "ABD-Çin gerilimi", r"taiwan|china (tariff|ban|export)|export control|chip ban|tayvan|çin.{0,20}(gerilim|yaptırım)", ["xyz:NVDA", "xyz:XYZ100"]),
    ("jeo_ort", "jeopolitik", "Orta Doğu", r"\biran\b|israel|gaza|houthi|red sea|strait of hormuz|orta doğu|hürmüz", ["xyz:CL", "xyz:BRENTOIL", "xyz:GOLD"]),
    ("jeo_rus", "jeopolitik", "Rusya-Ukrayna", r"ukrain|russia|kremlin|putin|zelensk|ukrayna|rusya", ["xyz:NATGAS", "xyz:WHEAT"]),
    ("yaptirim", "jeopolitik", "Yaptırımlar", r"sanction|embargo|yaptırım|ambargo", ["xyz:CL", "xyz:GOLD"]),
    ("abd_pol", "siyaset", "ABD siyaseti", r"trump|white house|congress|senate|shutdown|executive order|beyaz saray|kongre|senato", ["xyz:SP500", "BTC"]),
    ("secim", "siyaset", "Seçimler", r"election|polls?\b|ballot|seçim|anket", ["xyz:SP500"]),
    ("tr_pol", "siyaset", "Türkiye siyaseti", r"erdoğan|kabine|tbmm|muhalefet|chp|akp|ak parti|bakan (şimşek|mehmet)", ["bist:XU100", "bist:AKBNK"]),
    ("enflasyon", "ekonomi", "Enflasyon", r"\bcpi\b|\bpce\b|inflation|enflasyon|tüfe", ["BTC", "xyz:GOLD"]),
    ("istihdam", "ekonomi", "İstihdam ve büyüme", r"jobs report|payroll|unemployment|\bgdp\b|recession|işsizlik|büyüme|resesyon", ["xyz:SP500"]),
    ("bilanco", "ekonomi", "Bilanço sezonu", r"earnings|quarterly results|revenue (beat|miss)|bilanço|kâr açıkladı", ["xyz:XYZ100"]),
    ("ai_model", "teknoloji", "Yapay zekâ şirketleri ve modeller", r"openai|anthropic|\bclaude\b|chatgpt|gemini|\bgpt-|llm|artificial intelligence|yapay zeka|yapay zekâ", ["xyz:NVDA", "TAO", "FET"]),
    ("kuantum_t", "teknoloji", "Kuantum bilişim", r"quantum|post-quantum|kuantum", ["xyz:IONQ", "BTC"]),
    ("gizlilik_t", "teknoloji", "Gizlilik ve gözetim", r"privacy|surveillance|data protection|encryption|gdpr|tornado cash|gizlilik|gözetim|kişisel veri", ["ZEC", "XMR"]),
    ("regulasyon", "kripto", "Kripto düzenlemeleri", r"\bsec\b|crypto bill|market structure|\bmica\b|stablecoin (law|bill)|regulat|düzenleme|spk", ["BTC", "COIN"]),
    ("tarim", "emtia", "Tarım emtiaları", r"wheat|\bcorn\b|soybean|coffee|cocoa|sugar|buğday|kahve|kakao|mısır", ["xyz:WHEAT", "xyz:CORN"]),
]
POS = re.compile(r"surge|soar|rall|jump|record|gain|rise|boost|bull|approv|launch|beat|upgrade|yüksel|rekor|artış|kazan|onay|güçlü|sıçra", re.I)
NEG = re.compile(r"plunge|crash|slump|fall|drop|tumble|loss|bear|hack|ban|fear|warn|cut|downgrade|probe|lawsuit|düş|çök|kayıp|zarar|yasak|soruşturma|endişe|geriler", re.I)


def get(url, timeout=20):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return r.read()


def load(n, d):
    try:
        return json.load(open(P(n)))
    except Exception:
        return d


def strip(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def rss(url):
    out = []
    root = ET.fromstring(get(url))
    for it in root.iter("item"):
        t = strip(it.findtext("title"))
        t = re.sub(r"\s+-\s+[^-]{2,60}$", "", t)
        link = (it.findtext("link") or "").strip()
        try:
            ts = int(parsedate_to_datetime(it.findtext("pubDate") or "").timestamp())
        except Exception:
            ts = NOW
        src = strip(it.findtext("source")) or urllib.parse.urlparse(link).netloc
        if t and NOW - ts < 31 * 86400:
            out.append({"t": ts, "title": t[:240], "src": src[:40], "url": link if link.startswith("http") else ""})
    return out


def iso(s):
    try:
        return int(datetime.fromisoformat(str(s).replace("Z", "+00:00")).timestamp())
    except Exception:
        return None


def local_items():
    out = []
    x = load("xfeed.json", {})
    for p in x.get("posts") or []:
        ts = iso(p.get("date"))
        if ts:
            out.append({"t": ts, "title": re.sub(r"https?://\S+", "", p.get("text") or "")[:240], "src": "X @" + str(p.get("handle") or "")[:30], "url": "", "x": 1})
    xn = x.get("news") or {}
    for lst in (xn.values() if isinstance(xn, dict) else [xn]):
        for it in lst if isinstance(lst, list) else []:
            if isinstance(it, dict) and it.get("title"):
                out.append({"t": int(it.get("t") or NOW), "title": it["title"][:240], "src": str(it.get("src") or "")[:40], "url": it.get("url") or ""})
    for it in (load("news_live.json", {}).get("items") or []):
        if it.get("title"):
            out.append({"t": int(it.get("t") or NOW), "title": it["title"][:240], "src": str(it.get("src") or "")[:40], "url": it.get("url") or ""})
    for it in (load("radar.json", {}).get("items") or []):
        out.append({"t": int(it.get("t") or NOW), "title": it.get("title", "")[:240], "src": it.get("src", "")[:40], "url": it.get("url") or ""})
    return out


def main():
    st = load("trend.json", {})
    store = {h["id"]: h for h in (load("trend_raw.json", {}).get("store") or [])}
    raw, ok = [], 0
    for _, url in FEEDS:
        try:
            raw += rss(url)
            ok += 1
        except Exception as e:  # noqa
            print("trend: kaynak hatası", type(e).__name__)
    raw += local_items()
    for h in raw:
        if not h.get("title"):
            continue
        hid = hashlib.sha1(re.sub(r"[^a-z0-9ğüşöçı]", "", h["title"].lower())[:90].encode()).hexdigest()[:12]
        if hid not in store:
            store[hid] = {"id": hid, **h}
    S = sorted((h for h in store.values() if NOW - h["t"] < 31 * 86400 and h["t"] <= NOW + 3600), key=lambda h: -h["t"])[:2500]
    rx = [(t, re.compile(t[3], re.I)) for t in THEMES]
    themes = []
    for (tid, mk, name, _, px), r in rx:
        hits = [h for h in S if r.search(h["title"])]
        day = [0] * 30
        for h in hits:
            d = int((NOW - h["t"]) // 86400)
            if 0 <= d < 30:
                day[29 - d] += 1
        c24, c7, c30 = day[29], sum(day[23:]), sum(day)
        prev = sum(day[22:29]) / 7 if sum(day[22:29]) else (sum(day[:29]) / 29 if c30 > c24 else 0)
        mom = round((c24 + 1) / (prev + 1), 2)
        a, b = sum(day[23:26]), sum(day[27:30])
        slope = round((b - a) / max(1, a), 2)
        p = sum(1 for h in hits[:40] if POS.search(h["title"]))
        n = sum(1 for h in hits[:40] if NEG.search(h["title"]))
        tone = round((p - n) / max(1, p + n), 2) if p + n else 0
        top = [{"t": h["t"], "title": h["title"], "src": h["src"], "url": h["url"]} for h in hits[:4]]
        themes.append({"id": tid, "m": mk, "name": name, "c24": c24, "c7": c7, "c30": c30, "prev": round(prev, 2), "mom": mom, "slope": slope, "tone": tone,
                       "x7": sum(1 for h in hits if h.get("x") and NOW - h["t"] < 7 * 86400), "series": day, "top": top, "px": px})
    # bildirim
    ntf = st.get("ntf") or {}
    pend = st.get("pend") or []
    first = not st.get("themes")
    for t in themes:
        if t["mom"] >= 3 and t["c24"] >= 6 and NOW - ntf.get(t["id"], 0) > 3 * 86400 and not first:
            ntf[t["id"]] = NOW
            pend.append(t["id"])
    hour = datetime.now(TR).hour
    sent = 0
    topic = os.environ.get("NTFY_TOPIC") or load("notify.json", {}).get("topic")
    app = load("notify.json", {}).get("appUrl")
    if pend and not (0 <= hour < 7):
        by = {t["id"]: t for t in themes}
        for tid in pend[:2]:
            t = by.get(tid)
            if not t:
                continue
            body = f"{t['name']} ({t['m']}): son 24 saatte {t['c24']} bahis, normalin ~{t['mom']:.1f} katı · ton {'olumlu' if t['tone'] > 0.2 else 'olumsuz' if t['tone'] < -0.2 else 'karışık'}"
            if not topic or os.environ.get("CYRA_DRY"):
                print("trend: (kuru) bildirim atlandı")
                continue
            try:
                payload = json.dumps({"topic": topic, "title": "Cybernetic · trend · anlatı ısınıyor", "message": body, "tags": ["fire"], "click": (app + "#cyra") if app else "", "priority": 3}).encode()
                urllib.request.urlopen(urllib.request.Request("https://ntfy.sh/", data=payload, headers={**UA, "Content-Type": "application/json"}), timeout=20).read()
                sent += 1
            except Exception as e:  # noqa
                print("trend: bildirim hatası", type(e).__name__)
        pend = []
    ntf = {k: v for k, v in ntf.items() if NOW - v < 30 * 86400}
    if (load("trend_raw.json", {}).get("store") or []) != S:
        json.dump({"store": S}, open(P("trend_raw.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    out = {"themes": themes, "ntf": ntf, "pend": pend[-10:], "src": {"rss": ok, "rssAll": len(FEEDS), "n": len(S)}}
    old = {k: st.get(k) for k in out}
    if old != out:
        out["asOf"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        json.dump(out, open(P("trend.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    hot = sorted(themes, key=lambda t: -t["mom"])[:3]
    print(f"trend: kaynak {ok}/{len(FEEDS)}, başlık {len(S)}, en sıcak mom {[round(t['mom'], 1) for t in hot]}, bildirim {sent}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa
        print("trend: hata", type(e).__name__, file=sys.stderr)
