#!/usr/bin/env python3
"""Cybernetic · fısıltı radarı (v420). derin.yml'in deep_* adımıyla SAATTE BİR çalışır (döngü/bekleme yok).

Amaç: bir anlatı "gündem" olmadan ÖNCE, ilk konuşulmaya başladığı anı yakalamak. Önceden tanımlı tema listesi KULLANMAZ:
başlık/gönderi metinlerinden kelime ve iki kelimelik öbekleri sayar, son 2 günü önceki ~30 günün ortalamasıyla kıyaslar.
Kaynaklar (anahtarsız, herkese açık; her biri başarısız olursa atlanır):
  - Reddit yeni/yükselen gönderiler (kripto, hisse, yapay zekâ, kuantum alt forumları; RSS)
  - 4chan /biz/ katalog (yalnızca kelime sayımı; metin örneği olarak GÖSTERİLMEZ)
  - Hacker News (Algolia; teknoloji/AI)
  - CoinGecko trending (aranma patlaması: coin ve kategori adları)
  - Polymarket yeni açılan piyasalar
  - data/trend_raw.json (haber başlıkları + X metinleri; deep_trend.py yazar)
Evre: fısıltı (yalnızca topluluk kaynakları: Reddit/4chan/X/CoinGecko/Polymarket) → yayılıyor (haberlere de sızdı) → gündemde.
Çıktı: data/whisper.json (saatlik: bugün+dün sayımları, kaynak su işaretleri, yükselen terimler, yaşam döngüsü, örnek başlıklar)
       data/whisper_hist.json (günlük: 30 günlük terim sayımları, gün başına en çok 1500 terim; GÜNDE BİR yazılır).
Bildirim (ntfy, NTFY_TOPIC): yeni ve güçlü fısıltı (evre fısıltı, ≥ 2 kaynak türü), terim başına 7 günde bir, çalıştırma başına ≤ 2,
gece (TSİ 00-07) sabaha bekletilir, geçmiş < 5 gün iken bildirim yok. Kişisel veri YOK; kayıtlara yalnızca sayılar yazılır.
Yerel test: CYRA_DRY=1 (bildirim yok), WHISPER_OFFLINE=1 (dış kaynak yok, yalnızca trend_raw).
"""
import json, os, re, sys, time, html, math, urllib.request, urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, "data", *a)  # noqa
UA = {"User-Agent": "Mozilla/5.0 (cybernetic-whisper; +https://github.com)"}
NOW = int(time.time())
TR = timezone(timedelta(hours=3))
DAY = lambda t: datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d")  # noqa
TODAY, YDAY = DAY(NOW), DAY(NOW - 86400)
OFF = bool(os.environ.get("WHISPER_OFFLINE"))

# kaynak türleri (bit): haber, X, Reddit, 4chan, HN, CoinGecko, Polymarket
KIND = {"news": 1, "x": 2, "reddit": 4, "biz": 8, "hn": 16, "cg": 32, "poly": 64}
KNAME = {1: "haber", 2: "X", 4: "Reddit", 8: "4chan /biz/", 16: "Hacker News", 32: "CoinGecko trend", 64: "Polymarket"}
COMMUNITY = 2 | 4 | 8 | 32 | 64
try:
    COMMON = {l.strip() for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "common_en.txt"), encoding="utf-8") if l.strip() and not l.startswith("#")}
except Exception:  # noqa
    COMMON = set()


def nameish(w):
    """fısıltı adayı ad gibi mi: $etiket, rakam içeren ya da sıradan İngilizce kelime olmayan en az bir parça"""
    if w.startswith("$") or any(ch.isdigit() for ch in w):
        return True
    return any(p not in COMMON and p not in STOP for p in w.split(" "))


NEWSG = 1 | 2  # geçmişte "haber" grubu (haber + X; trend_raw deposundan)
SUBS = [("CryptoCurrency", "new"), ("CryptoMarkets", "new"), ("altcoin", "new"), ("defi", "new"), ("solana", "new"), ("ethtrader", "new"),
        ("CryptoMoonShots", "rising"), ("wallstreetbets", "rising"), ("stocks", "rising"), ("investing", "new"), ("pennystocks", "rising"),
        ("singularity", "rising"), ("LocalLLaMA", "rising"), ("QuantumComputing", "new"), ("privacy", "rising"), ("Commodities", "new")]

STOP = set("""a an the and or but if then than that this these those there here of to in on at by for from with without about into over under after before
between through during above below up down out off again further once all any both each few more most other some such no nor not only own same so too very
can will just should would could may might must shall do does did doing done have has had having be is are was were been being am it its it's i me my we our
you your he she they them their his her what which who whom whose why how when where whats new now today week weeks day days year years month months time
get gets got make makes made says said say see seen look looks going go goes gone know think want need like also still even ever much many lot lots one two
three four five ten first last next big top best good bad high low via per amid vs via etc yes yeah lol lmao guys anyone someone something anything everything
people thing things way back right left help please thanks thank question questions update updates news report reports breaking live watch read post posts
price prices market markets stock stocks share shares crypto cryptocurrency bitcoin btc ethereum eth coin coins token tokens trading trade traders trader
investor investors investing investment buy sell bought sold rally rallies surge surges drop drops fall falls rise rises gain gains loss losses record
billion million trillion percent dollar dollars usd today's latest analysis analyst analysts outlook forecast prediction predictions could why how what
daily weekly discussion thread general moon pump dump bull bear bullish bearish ath dip portfolio wallet exchange exchanges chart charts technical
hey hi hello any every since while until because though although however really actually probably maybe gonna wanna got im dont doesnt didnt cant wont isnt
ve ile bir bu şu o da de mi mı mu mü ki ama fakat için gibi kadar daha en çok az olan olarak olan olarak sonra önce yeni son büyük ilk hisse hisseler borsa
piyasa piyasalar fiyat fiyatı yükseldi düştü günü bugün yarın dün haftalık aylık yıllık milyon milyar dolar lira yüzde oldu olacak etti ediyor yaptı var yok
nasıl neden ne zaman hangi her tüm bütün çok
plunge plunges plunged slide slides slump soar soars soared jump jumps jumped tumble tumbles climbs climb lower higher global supply demand recovery holiday
wall street index indexes indices futures shares sector sectors earnings week's year's month's company companies firm firms business deal deals plan plans
amid against amidst ahead behind near despite expected expects expect sees warns warn says amid still keeps hits hit set sets lead leads leading
sonu haftanın beklentisi beklenti grafiği senedi düşüşle yükselişle istanbul sert sınırlı güçlü zayıf geriledi yükseliş düşüş kapanış açılış seans
endeksi endeks hisseleri hissesi şirket şirketi şirketleri yatırımcı yatırımcılar analist uzman yorum açıklama açıkladı dikkat çekti gündem
fears fear hopes hope risk risks rate rates bill bills rule rules public bets bet security government falling rising lows highs finance financial value
yields yield least calls call support selling buying lowest highest rebound rebounds world başkanı başkan teknoloji ticaret hike hikes cut cuts hawkish dovish
mainnet testnet airdrop airdrops protocol protocols blockchain onchain defi dapp layer chain chains staking stake validator validators memecoin memecoins altcoin altcoins stablecoin stablecoins tokenomics whitepaper launchpad presale crypto's web3 nft nfts dao daos show ask hn tell launch launches launched week-end weekend end start starts begins began early late major minor key amid""".split())
MONTHS = set("january february march april june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec "
             "monday tuesday wednesday thursday friday saturday sunday ocak şubat mart nisan mayıs haziran temmuz ağustos eylül ekim kasım aralık".split())
TOK = re.compile(r"[$#]?[a-z0-9çğıöşü][a-z0-9çğıöşü\-]{2,}")


def load(n, d):
    try:
        return json.load(open(P(n)))
    except Exception:
        return d


def get(url, timeout=12):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout).read()


def strip(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def terms(text):
    """bir metindeki benzersiz terimler: kelimeler (≥4 harf ya da $etiket) + art arda iki anlamlı kelime"""
    s = re.sub(r"https?://\S+", " ", (text or "")).replace("İ", "i").lower()
    toks = [t.strip("-.") for t in TOK.findall(s)]
    out, prev = set(), None
    for t in toks:
        bad = (t in STOP or t in MONTHS or t.isdigit() or re.fullmatch(r"[\d\-.]+[a-z]{0,2}", t) is not None or len(t) > 30)
        if not bad and (len(t) >= 4 or t.startswith("$")):
            out.add(t)
        if prev and not bad and not t.startswith("$") and not prev.startswith("$"):
            out.add(prev + " " + t)
        prev = None if bad else t
    return out


def fetch_items(wm):
    """[(t, kind, src, title, url, show)] yalnızca su işaretinden (wm[kaynak]) yeni olanlar"""
    items, ok = [], {}
    if OFF:
        return items, ok
    # Reddit RSS (Atom)
    ns = {"a": "http://www.w3.org/2005/Atom"}
    for sub, kind in SUBS:
        key = "r/" + sub
        try:
            root = ET.fromstring(get(f"https://www.reddit.com/r/{sub}/{kind}/.rss?limit=50"))
            n = 0
            for e in root.findall("a:entry", ns):
                ts = e.findtext("a:published", default="", namespaces=ns) or e.findtext("a:updated", default="", namespaces=ns)
                try:
                    t = int(datetime.fromisoformat(ts.replace("Z", "+00:00")).timestamp())
                except Exception:
                    continue
                if t <= wm.get(key, 0):
                    continue
                link = (e.find("a:link", ns).get("href") if e.find("a:link", ns) is not None else "")
                items.append((t, "reddit", key, strip(e.findtext("a:title", default="", namespaces=ns))[:200], link, True))
                n += 1
            ok[key] = n
        except Exception as ex:  # noqa
            print("fısıltı: kaynak hatası", key, type(ex).__name__)
        time.sleep(1.2)
    # 4chan /biz/ (yalnızca sayım)
    try:
        cat = json.loads(get("https://a.4cdn.org/biz/catalog.json"))
        n = 0
        for page in cat:
            for th in page.get("threads", []):
                t = int(th.get("time") or 0)
                if t <= wm.get("biz", 0) or th.get("sticky"):
                    continue
                items.append((t, "biz", "biz", strip((th.get("sub") or "") + " " + (th.get("com") or ""))[:400], "", False))
                n += 1
        ok["biz"] = n
    except Exception as ex:  # noqa
        print("fısıltı: kaynak hatası biz", type(ex).__name__)
    # Hacker News
    try:
        d = json.loads(get("https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=200"))
        n = 0
        for h in d.get("hits", []):
            t = int(h.get("created_at_i") or 0)
            if t <= wm.get("hn", 0) or not h.get("title"):
                continue
            items.append((t, "hn", "Hacker News", h["title"][:200], h.get("url") or f"https://news.ycombinator.com/item?id={h.get('objectID')}", True))
            n += 1
        ok["hn"] = n
    except Exception as ex:  # noqa
        print("fısıltı: kaynak hatası hn", type(ex).__name__)
    # CoinGecko trending (günde bir kez sayılır)
    try:
        d = json.loads(get("https://api.coingecko.com/api/v3/search/trending"))
        n = 0
        for c in d.get("coins", []):
            it = c.get("item") or {}
            nm, sym = it.get("name") or "", (it.get("symbol") or "").lower()
            if nm:
                items.append((NOW, "cg", "CoinGecko", f"{nm} ${sym}", f"https://www.coingecko.com/en/coins/{it.get('id', '')}", True))
                n += 1
        for c in d.get("categories", []):
            if c.get("name"):
                items.append((NOW, "cg", "CoinGecko", c["name"], "", True))
                n += 1
        ok["cg"] = n
    except Exception as ex:  # noqa
        print("fısıltı: kaynak hatası cg", type(ex).__name__)
    # Polymarket yeni piyasalar
    try:
        d = json.loads(get("https://gamma-api.polymarket.com/markets?order=createdAt&ascending=false&limit=100&active=true&closed=false"))
        n = 0
        for m in d if isinstance(d, list) else []:
            try:
                t = int(datetime.fromisoformat(str(m.get("createdAt")).replace("Z", "+00:00")).timestamp())
            except Exception:
                continue
            if t <= wm.get("poly", 0) or not m.get("question"):
                continue
            items.append((t, "poly", "Polymarket", m["question"][:200], "https://polymarket.com/event/" + str(m.get("slug") or ""), True))
            n += 1
        ok["poly"] = n
    except Exception as ex:  # noqa
        print("fısıltı: kaynak hatası poly", type(ex).__name__)
    return items, ok


def theme_rx():
    """deep_trend.py'deki bilinen temalar: bunlar zaten trend radarında; fısıltı radarı bilinmeyenleri arar"""
    try:
        import importlib.util
        sp = importlib.util.spec_from_file_location("deep_trend", os.path.join(ROOT, "scripts", "deep_trend.py"))
        m = importlib.util.module_from_spec(sp)
        sp.loader.exec_module(m)
        return [(t[0], re.compile(t[3], re.I)) for t in m.THEMES]
    except Exception:
        return []


def main():
    TH = theme_rx()
    st = load("whisper.json", {})
    hist = load("whisper_hist.json", {}).get("days") or {}
    wm = st.get("wm") or {}
    cnt = st.get("cnt") or {}          # {gün: {terim: [sayı, tür bitleri]}} yalnızca bugün ve dün
    cgday = set(st.get("cgday") or []) if st.get("cgd") == TODAY else set()
    rec = st.get("rec") or []          # son 48 sa gösterilebilir başlıklar (örnek için)
    first_run = not st
    since = st.get("since") or NOW
    # haber + X: trend_raw deposu
    raw = load("trend_raw.json", {}).get("store") or []
    items, ok = fetch_items(wm)
    for h in raw:
        t = int(h.get("t") or 0)
        k = "x" if h.get("x") else "news"
        if t > wm.get(k, 0) and NOW - t < 2 * 86400 and h.get("title"):
            items.append((t, k, h.get("src") or "", h["title"][:200], h.get("url") or "", True))
    # ilk çalıştırma: 30 günlük geçmişi haber deposundan tohumla (yalnızca bir kez)
    if not hist and raw:
        for h in raw:
            d = DAY(int(h.get("t") or NOW))
            if d in (TODAY, YDAY):
                continue
            dd = hist.setdefault(d, {})
            dn = dd.setdefault("n", {})
            for w in terms(h.get("title")):
                dn[w] = dn.get(w, 0) + 1
    # say
    newwm = dict(wm)
    for t, kind, src, title, url, show in items:
        d = DAY(t)
        if d not in (TODAY, YDAY):
            continue
        key = src if kind == "reddit" else ("cg" if kind == "cg" else kind if kind in ("biz", "hn", "poly", "x", "news") else src)
        if kind == "cg":
            ck = title.lower()
            if ck in cgday:
                continue
            cgday.add(ck)
        newwm[key] = max(newwm.get(key, 0), t if kind != "cg" else 0)
        dc = cnt.setdefault(d, {})
        g = 2 if KIND[kind] & NEWSG else 3
        for w in terms(title):
            v = dc.get(w) or [0, 0, 0, 0]
            while len(v) < 4:
                v.append(0)
            v[0] += 1
            v[1] |= KIND[kind]
            v[g] += 1
            dc[w] = v
        if show and NOW - t < 2 * 86400:
            rec.append({"t": t, "k": kind, "s": src[:40], "ti": title[:140], "u": url if url.startswith("http") else ""})
    # gün dönümü: dünden eski günler geçmişe (günde bir), 30 günden eski silinir
    hist_changed = False
    for d in list(cnt):
        if d not in (TODAY, YDAY):
            # v422: haber (haber + X) ve topluluk (Reddit, 4chan, HN, CoinGecko, Polymarket) geçmişi ayrı tutulur
            def top(i):
                return {w: v[i] for w, v in sorted(((w, v) for w, v in cnt[d].items() if len(v) > i and v[i] >= 2), key=lambda x: -x[1][i])[:1500]}
            hist[d] = {"n": top(2), "c": top(3)}
            del cnt[d]
            hist_changed = True
    cut = DAY(NOW - 31 * 86400)
    for d in list(hist):
        if d < cut:
            del hist[d]
            hist_changed = True
    rec = sorted([r for r in rec if NOW - r["t"] < 2 * 86400], key=lambda r: -r["t"])[:400]
    # yükselen terimler
    hd = sorted(hist)
    # eski biçim (düz sözlük) = yalnızca haber geçmişi
    HN = {d: (hist[d]["n"] if isinstance(hist[d].get("n"), dict) else hist[d]) for d in hd}
    HC = {d: hist[d]["c"] for d in hd if isinstance(hist[d].get("c"), dict)}
    nbn, nbc = max(7, len(HN)), max(7, len(HC))
    comm_ready = len(HC) >= 5
    # her gün geçen sıradan kelimeler (günlerin ≥ %30'unda) tek başına fısıltı olamaz; öbek olarak olabilir
    GEN = set()
    if len(HN) >= 7:
        dcount = {}
        for d in HN:
            for w in HN[d]:
                dcount[w] = dcount.get(w, 0) + 1
        GEN = {w for w, n in dcount.items() if n >= 0.3 * len(HN) and " " not in w}
    c2 = {}
    for d in (TODAY, YDAY):
        for w, v in (cnt.get(d) or {}).items():
            a = c2.setdefault(w, [0, 0, 0, 0])
            a[0] += v[0]
            a[1] |= v[1]
            a[2] += v[2] if len(v) > 2 else 0
            a[3] += v[3] if len(v) > 3 else 0
    em = st.get("em") or {}
    cand = []
    for w, (c, k, cn, cc) in c2.items():
        kinds = bin(k).count("1")
        if c < 6 or kinds < 2 or (w in GEN and not w.startswith("$")) or not nameish(w):
            continue
        bn = sum(HN[d].get(w, 0) for d in HN) / nbn
        nov_n = (cn / 2 + 0.5) / (bn + 0.5) if cn >= 3 else 0
        if comm_ready:
            bc = sum(HC[d].get(w, 0) for d in HC) / nbc
            nov_c = (cc / 2 + 0.5) / (bc + 0.5) if cc >= 4 else 0
        else:
            # topluluk geçmişi henüz yok (ısınma): ad gibi terimin tüm bahisleri haber geçmişine göre ölçülür
            bc, nov_c = bn, (c / 2 + 0.5) / (bn + 0.5)
        nov, base = (nov_c, bc) if nov_c > nov_n else (nov_n, bn)
        if nov < 4 or any(r.search(w) for _, r in TH):
            continue
        sc = math.sqrt(nov) * math.log2(c + 1) * (1 + 0.3 * (kinds - 1)) * (1.3 if w.startswith("$") else 1)
        cand.append((sc, w, c, k, base, nov))
    cand.sort(reverse=True)
    keep = []
    for sc, w, c, k, base, nov in cand:
        if " " not in w and any(w in x[1].split(" ") and x[2] >= 0.7 * c for x in keep):
            continue  # iki kelimelik öbeğin parçası
        keep.append((sc, w, c, k, base, nov))
        if len(keep) >= 30:
            break
    # tek kelime, onu içeren ve neredeyse aynı sayıda geçen öbekle birlikte listelenmez
    keep = [x for x in keep if " " in x[1] or not any(x[1] in y[1].split(" ") and " " in y[1] and y[2] >= 0.7 * x[2] for y in keep)]
    out_list = []
    for sc, w, c, k, base, nov in keep:
        e = em.get(w) or {"first": NOW, "c0": c}
        e["last"], e["peak"] = NOW, max(e.get("peak", 0), c)
        news = c2[w][1] & (1 | 16)
        stage = "fısıltı" if not news else ("yayılıyor" if (k & COMMUNITY) else "haberde")
        if stage != e.get("st"):
            e.setdefault("sh", []).append([NOW, stage])
            e["sh"] = e["sh"][-6:]
        e["st"] = stage
        em[w] = e
        rx = re.compile(r"(?<![a-z0-9])" + re.escape(w.lstrip("$#")) + r"(?![a-z0-9])")
        allm = [r for r in rec if rx.search(r["ti"].lower())]
        srcn = len({r["s"] for r in allm}) + (1 if k & 8 else 0)
        kinds = bin(k).count("1")
        # doğrulama: 1 tek tür ya da az kaynak · 2 ≥2 tür ve ≥3 ayrı kaynak · 3 haberler de yazdı (bağımsız teyit)
        dg = 3 if news and kinds >= 2 else 2 if kinds >= 2 and srcn >= 3 else 1
        e["dg"] = max(e.get("dg", 0), dg)
        out_list.append({"k": w, "c2": c, "base": round(base, 2), "nov": round(nov, 1), "sc": round(sc, 2), "kinds": [KNAME[b] for b in KNAME if k & b],
                         "st": stage, "first": e["first"], "gr": round(c / max(1, e.get("c0", c)), 2), "smp": allm[:3], "srcn": srcn, "dg": dg,
                         "sh": e.get("sh", [])})
    em = {w: e for w, e in em.items() if NOW - e.get("last", 0) < 14 * 86400}
    # bildirim
    ntf, pend = st.get("ntf") or {}, st.get("pend") or []
    if NOW - since >= 3 * 86400 and not first_run:
        for x in out_list[:15]:
            # yeni fısıltı (doğrulama ≥ 2) ya da fısıltının haberlere sızması (= bağımsız teyit)
            if x["st"] == "fısıltı" and x["dg"] >= 2 and x["nov"] >= 5 and NOW - ntf.get(x["k"], 0) > 7 * 86400:
                ntf[x["k"]] = NOW
                pend.append(x["k"])
            elif x["dg"] == 3 and any(s2 == "fısıltı" for _, s2 in x["sh"][:-1]) and NOW - ntf.get(x["k"] + "#3", 0) > 7 * 86400:
                ntf[x["k"] + "#3"] = NOW
                pend.append(x["k"] + "#3")
    hour = datetime.now(TR).hour
    topic = os.environ.get("NTFY_TOPIC")
    app = load("notify.json", {}).get("appUrl")
    sent = 0
    if pend and not (0 <= hour < 7):
        by = {x["k"]: x for x in out_list}
        for w0 in pend[:3]:
            conf = w0.endswith("#3")
            w = w0[:-2] if conf else w0
            x = by.get(w)
            if not x or not topic or os.environ.get("CYRA_DRY"):
                continue
            if conf:
                body = f"Doğrulandı: “{w}” fısıltısı artık haberlerde de geçiyor · 2 günde {x['c2']} bahis (~{x['nov']:.0f}×) · {', '.join(x['kinds'][:4])}."
            else:
                body = f"“{w}” yeni konuşulmaya başlandı: 2 günde {x['c2']} bahis, normalin ~{x['nov']:.0f} katı · {x['srcn']} ayrı kaynak ({', '.join(x['kinds'][:3])}). Henüz haberlerde yok."
            try:
                payload = json.dumps({"topic": topic, "title": "Cybernetic · fısıltı radarı", "message": body, "tags": ["ear"], "click": (app + "#cyra") if app else "", "priority": 3}).encode()
                urllib.request.urlopen(urllib.request.Request("https://ntfy.sh/", data=payload, headers={**UA, "Content-Type": "application/json"}), timeout=20).read()
                sent += 1
            except Exception as ex:  # noqa
                print("fısıltı: bildirim hatası", type(ex).__name__)
        pend = []
    ntf = {k: v for k, v in ntf.items() if NOW - v < 30 * 86400}
    # yaz
    out = {"wm": newwm, "cnt": {d: {w: v for w, v in sorted(c.items(), key=lambda x: -x[1][0])[:5000]} for d, c in cnt.items()},
           "cgd": TODAY, "cgday": sorted(cgday), "rec": rec, "em": em, "list": out_list, "ntf": ntf, "pend": pend[-10:],
           "src": ok, "histDays": len(hd), "commDays": len(HC), "warm": not comm_ready, "since": since}
    if {k: st.get(k) for k in out} != out:
        out["asOf"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        json.dump(out, open(P("whisper.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    if hist_changed or not os.path.exists(P("whisper_hist.json")):
        json.dump({"days": hist}, open(P("whisper_hist.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"fısıltı: kaynak {sum(1 for v in ok.values() if v is not None)}, yeni öğe {len(items)}, geçmiş {len(hd)} gün, yükselen {len(out_list)}, bildirim {sent}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa
        print("fısıltı: hata", type(e).__name__, file=sys.stderr)
