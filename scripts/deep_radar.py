#!/usr/bin/env python3
"""Cyra · yatırım turu ve airdrop fırsatı radarı (v368). derin.yml'in deep_* adımıyla SAATTE BİR çalışır (döngü/bekleme yok).

Uygulama kapalıyken de yeni projeleri erken yakalamak için yalnızca HERKESE AÇIK haber/duyuru kaynaklarını tarar:
  - Google Haberler aramaları (fonlama turları; testnet / puan programı / airdrop duyuruları)
  - CoinDesk, The Block, Decrypt, Cointelegraph RSS
  - X radar hesapları (frontrunvc, ICODrops, CryptoRank_io, RootDataCrypto) herkese açık profil akışı (X engellerse atlanır)
İki tür kayıt: "tur" (seed/Series A/strategic… tutar, lider, yatırımcılar) ve "firsat" (testnet, puan programı, airdrop/TGE duyurusu).
Airdrop adayı puanı 0-10 (erken aşama, üst düzey yatırımcı, airdrop yapan kategori, testnet/puan; tokenı varsa düşer).
Bildirim (ntfy, konu data/notify.json): puanı >= 6 yeni turlar ve >= 5 fırsatlar, çalıştırma başına en çok 3; gece (TSİ 00-07) bekletilir, sabah gönderilir.
Çıktı data/radar.json (herkese açık haber özeti; kişisel veri YOK). Dosya yalnızca kayıtlar değiştiyse yazılır (gereksiz commit olmasın).
Kayıtlara yalnızca sayılar yazılır.
"""
import json, os, re, sys, time, html, hashlib, urllib.request, urllib.parse
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, "data", *a)  # noqa
UA = {"User-Agent": "Mozilla/5.0 (cybernetic-radar)"}
NOW = int(time.time())
TR = timezone(timedelta(hours=3))


def GN(q):
    return "https://news.google.com/rss/search?q=" + urllib.parse.quote(q) + "&hl=en-US&gl=US&ceid=US:en"


FEEDS = [
    ("Google Haberler", GN('(crypto OR web3 OR blockchain OR defi) (raises OR "funding round" OR "seed round" OR "series A" OR "strategic round") when:2d')),
    ("Google Haberler", GN('("raises" OR "secures") million (protocol OR blockchain OR crypto OR stablecoin OR "layer 2" OR restaking OR "perp dex") when:2d')),
    ("Google Haberler", GN('(crypto OR web3) ("pre-seed" OR "seed funding" OR "series A" OR "series B") led by when:3d')),
    ("Google Haberler", GN('(crypto OR blockchain OR defi) ("incentivized testnet" OR "points program" OR "points campaign" OR "airdrop" OR "season 1") launch when:2d')),
    ("Google Haberler", GN('(protocol OR blockchain OR exchange) ("public testnet" OR "mainnet launch" OR "token generation event" OR "TGE date") when:2d')),
    ("CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/"),
    ("The Block", "https://www.theblock.co/rss.xml"),
    ("Decrypt", "https://decrypt.co/feed"),
    ("Cointelegraph", "https://cointelegraph.com/rss"),
]
XACC = ["frontrunvc", "ICODrops", "CryptoRank_io", "RootDataCrypto"]

TIER1 = re.compile(r"paradigm|a16z|andreessen|polychain|coinbase ventures|binance labs|yzi labs|pantera|multicoin|dragonfly|framework ventures|electric capital|hack vc|sequoia|founders fund|haun|variant|delphi|jump crypto|galaxy|robot ventures|hashed|okx ventures|animoca|spartan|placeholder|1kx|lightspeed|tiger|blockchain capital|standard crypto|bain capital crypto|maven11|arrington|ribbit|kraken ventures|circle ventures|jane street|citadel|fidelity|franklin templeton|blackrock|google|nvidia", re.I)
HOTCAT = [(r"layer[- ]?1|\bl1\b|blockchain network", "L1"), (r"layer[- ]?2|\bl2\b|rollup", "L2"), (r"\bperps?\b|derivatives? (dex|exchange)", "perp DEX"),
          (r"restak|staking", "restaking"), (r"\bdex\b|\bamm\b", "DEX"), (r"stablecoin|payments?", "stabil/ödeme"), (r"\bai\b|artificial intelligence|\bagents?\b", "AI"),
          (r"\brwa\b|tokeniz", "RWA"), (r"wallet", "cüzdan"), (r"\bzk\b|zero[- ]knowledge", "ZK"), (r"prediction market", "tahmin piyasası"), (r"bridge|interop", "köprü"),
          (r"lending|yield|defi", "DeFi"), (r"gaming|\bgames?\b", "oyun"), (r"depin", "DePIN"), (r"social", "sosyal")]
AIRCAT = {"L1", "L2", "perp DEX", "restaking", "DEX", "ZK", "tahmin piyasası", "stabil/ödeme"}
CRYPTO = re.compile(r"crypto|web3|blockchain|defi|token|protocol|\bchain\b|stablecoin|onchain|on-chain|wallet|bitcoin|ethereum|solana|\bnft|\bdao\b|rollup|layer|exchange|\bzk\b|restak|\bdex\b|\bperp|testnet|airdrop|\brwa\b|depin|\bl1\b|\bl2\b|labs", re.I)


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


def rss(src, url):
    out = []
    root = ET.fromstring(get(url))
    for it in root.iter("item"):
        t = strip(it.findtext("title"))
        link = (it.findtext("link") or "").strip()
        d = it.findtext("pubDate") or ""
        try:
            ts = int(parsedate_to_datetime(d).timestamp())
        except Exception:
            ts = NOW
        s2 = strip(it.findtext("source")) or src
        if src == "Google Haberler":
            t = re.sub(r"\s+-\s+[^-]{2,60}$", "", t)
        if t and link.startswith("http") and NOW - ts < 4 * 86400:
            out.append({"title": t, "desc": strip(it.findtext("description"))[:400], "t": ts, "src": s2, "url": link})
    return out


def xacc(h):
    raw = get("https://syndication.twitter.com/srv/timeline-profile/screen-name/" + urllib.parse.quote(h), 20).decode("utf-8", "ignore")
    m = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', raw, re.S)
    if not m:
        return []
    out = []
    for e in json.loads(m.group(1)).get("props", {}).get("pageProps", {}).get("timeline", {}).get("entries", []):
        tw = (e.get("content") or {}).get("tweet") or {}
        if not tw.get("id_str"):
            continue
        try:
            ts = int(datetime.strptime(tw["created_at"], "%a %b %d %H:%M:%S %z %Y").timestamp())
        except Exception:
            continue
        if NOW - ts > 4 * 86400:
            continue
        txt = re.sub(r"https?://\S+", "", tw.get("full_text") or tw.get("text") or "")
        out.append({"title": re.sub(r"\s+", " ", txt).strip()[:280], "desc": "", "t": ts, "src": "X @" + h, "url": f"https://x.com/{h}/status/{tw['id_str']}", "x": True})
    return out


def amt_of(t):
    m = re.search(r"\$\s?([\d.,]+)\s*(million|mn|m\b|billion|bn|b\b)", t, re.I) or re.search(r"([\d.,]+)\s*(million|billion) (dollars|usd)", t, re.I)
    if not m:
        return None
    try:
        v = float(m.group(1).replace(",", ""))
    except ValueError:
        return None
    return v * (1e9 if m.group(2).lower().startswith("b") else 1e6)


def name_of(title, x=False):
    m = re.match(r"^(?:[^A-Za-z0-9@$]*)(?:@|\$)?(.{2,60}?)\s+(has )?(raised|raises|secures|secured|closes|closed|lands|nabs|bags|gets|scores|completes|completed|announces|launches|unveils|opens|kicks off|debuts|rolls out)\b", title, re.I)
    if not m and x:
        m = re.search(r"@([A-Za-z0-9_]{2,30})", title)
    if not m:
        return None
    n = m.group(1)
    n = re.sub(r"^(crypto|web3|blockchain|defi|exclusive:?|startup|stablecoin|ai|bitcoin|ethereum|solana|perp dex|dex|layer[- ]?[12]|l[12]|restaking|rwa)\s+(firm|startup|platform|protocol|project|company|developer|exchange|issuer)?\s*", "", n, flags=re.I)
    n = re.sub(r"['’]s$", "", n)
    return re.sub(r"^[^A-Za-z0-9]+", "", n).strip() or None


def has_token(title, text):
    m = re.search(r"\$[A-Z]{2,8}\b", title)
    return bool(m) or bool(re.search(r"token (holders|price)|listed on|price (surges|jumps|drops)", text, re.I))


def score(t, round_, cat, tier, tok, amt):
    sc, why = 2.0, []
    if amt and amt >= 5e6:
        sc += 1
    if amt and amt >= 2e7:
        sc += 1
        why.append("büyük tur")
    if re.search(r"seed|pre-seed|series a|strategic", round_ or ""):
        sc += 1
        why.append("erken aşama")
    if tier:
        sc += 2
        why.append("üst düzey yatırımcı")
    if any(c in AIRCAT for c in cat):
        sc += 1
        why.append("airdrop yapan kategori")
    if re.search(r"testnet|points?|airdrop|mainnet launch|early access|waitlist|incentiv|season", t, re.I):
        sc += 1.5
        why.append("testnet/puan/erken erişim")
    if tok:
        sc -= 3
        why.append("tokenı zaten var gibi")
    if re.search(r"acquir|merger|\bipo\b", t, re.I):
        sc -= 2
    return max(0.0, min(10.0, round(sc, 1))), why


def parse(o):
    t = o["title"] + " " + (o.get("desc") or "")[:300]
    if not o.get("x") and not CRYPTO.search(t):
        return None
    if re.search(r"\b(etfs?|fund flows?|outflows?|inflows?|interest rates?)\b|treasury raises|raises (price|target|forecast|stake|rates?|dividend|guidance)", o["title"], re.I):
        return None
    cat = [c for r, c in HOTCAT if re.search(r, t, re.I)][:3]
    tok = has_token(o["title"], t)
    fund = re.search(r"raise[sd]?|secure[sd]?|\bcloses?\b|closed|\blands?\b|\bnabs?\b|\bbags?\b|funding|seed round|series [a-d]\b|strategic round|backed by|led by|investment from", t, re.I)
    amt = amt_of(t)
    rnd = (re.search(r"\b(pre-seed|seed|series [a-d]|strategic|private (round|sale|funding)|token sale|\bico\b|public sale|growth round)\b", t, re.I) or [None])[0]
    rnd = rnd.lower() if rnd else ""
    lead = ((re.search(r"led by ([^.;,]{3,80})", t, re.I) or [None, ""])[1] or "")
    lead = re.split(r"\s(?:to|for|with|as|and will|in a|at a|amid)\s", lead, flags=re.I)[0].strip()[:80]
    inv = ((re.search(r"(participation from|backed by|investors include|with participation of)\s+([^.;]{3,140})", t, re.I) or [None, None, ""])[2] or "").strip()[:120]
    tier = bool(TIER1.search(lead + " " + inv + " " + t))
    name = name_of(o["title"], o.get("x"))
    kind = None
    if fund and (amt or rnd) and (o.get("x") or name or re.search(r"(seed|series [a-d]|strategic|funding|private|pre-seed) (round|raise)", o["title"], re.I)):
        kind = "tur"
    elif re.search(r"incentivi[sz]ed testnet|public testnet|testnet (is )?(live|launch)|points? (program|campaign|season)|season (1|one|2|two)|airdrop (season|campaign|checker|eligib|snapshot|confirmed)|announces? airdrop|token generation event|\btge\b|early access|waitlist opens|mainnet launch", t, re.I) and not tok:
        kind = "firsat"
    if not kind:
        return None
    sc, why = score(t, rnd, cat, tier, tok, amt)
    if kind == "firsat":
        sc = max(0.0, min(10.0, round(sc + 2, 1)))  # doğrudan katılınabilecek fırsat (testnet/puan/airdrop)
    tid = "r" + hashlib.sha1(re.sub(r"[^a-z0-9]", "", o["title"].lower())[:80].encode()).hexdigest()[:14]
    return {"id": tid, "k": kind, "t": o["t"], "name": (name or o["title"][:50])[:60], "amt": amt, "round": rnd, "lead": lead, "inv": inv, "cat": cat,
            "tier": tier, "sc": sc, "why": why, "title": o["title"][:240], "src": o["src"][:40], "url": o["url"]}


def main():
    st = load("radar.json", {})
    items = st.get("items", [])
    seen = st.get("seen", {})
    pend = st.get("pend", [])
    known = {i["id"] for i in items} | set(seen)
    raw, ok = [], 0
    for src, url in FEEDS:
        try:
            raw += rss(src, url)
            ok += 1
        except Exception as e:  # noqa
            print("radar: kaynak hatası", type(e).__name__)
    xok = 0
    for h in XACC:
        try:
            raw += xacc(h)
            xok += 1
        except Exception as e:  # noqa
            print("radar: X hatası", type(e).__name__)
    new = []
    for o in raw:
        f = parse(o)
        if not f or f["id"] in known:
            continue
        # aynı proje aynı gün birden çok haberde geçerse bir kez
        if any(i["name"].lower() == f["name"].lower() and abs(i["t"] - f["t"]) < 2 * 86400 for i in items + new):
            continue
        known.add(f["id"])
        seen[f["id"]] = NOW
        new.append(f)
    items = sorted(items + new, key=lambda x: x["t"])
    items = [i for i in items if NOW - i["t"] < 30 * 86400][-200:]
    seen = {k: v for k, v in seen.items() if NOW - v < 14 * 86400}
    # bildirim: puan >= 6, son 12 saatte yayımlanmış; gece bekletilir
    first = not st.get("items")
    pend += [f["id"] for f in new if (f["sc"] >= 6 or (f["k"] == "firsat" and f["sc"] >= 5)) and NOW - f["t"] < 12 * 3600 and not first]
    hour = datetime.now(TR).hour
    sent = 0
    topic = os.environ.get("NTFY_TOPIC") or load("notify.json", {}).get("topic")
    app = load("notify.json", {}).get("appUrl")
    if pend and not (0 <= hour < 7):
        byid = {i["id"]: i for i in items}
        L = [byid[p] for p in pend if p in byid]
        L.sort(key=lambda x: -x["sc"])
        for f in L[:3]:
            a = f" · {f['amt'] / 1e6:.0f} Mn $" if f.get("amt") else ""
            what = "Yeni yatırım turu" if f["k"] == "tur" else "Airdrop fırsatı"
            body = f"{f['name']}{a}{' · ' + f['round'] if f['round'] else ''} · airdrop adayı puanı {f['sc']}/10" + (f" · {', '.join(f['why'][:3])}" if f["why"] else "")
            if not topic or os.environ.get("CYRA_DRY"):
                print("radar: (kuru) bildirim atlandı")
                continue
            try:
                payload = json.dumps({"topic": topic, "title": f"Cyra radar · {what}", "message": body, "tags": ["seedling"], "click": (app + "#airdrop") if app else f["url"], "priority": 3,
                                      "actions": [{"action": "view", "label": "Haber", "url": f["url"]}]}).encode()
                urllib.request.urlopen(urllib.request.Request("https://ntfy.sh/", data=payload, headers={**UA, "Content-Type": "application/json"}), timeout=20).read()
                sent += 1
            except Exception as e:  # noqa
                print("radar: bildirim hatası", type(e).__name__)
        pend = []
    out = {"items": items, "seen": seen, "pend": pend[-20:], "src": {"rss": ok, "rssAll": len(FEEDS), "x": xok, "xAll": len(XACC)}}
    old = {k: st.get(k) for k in out}
    if old != out:
        out["asOf"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        json.dump(out, open(P("radar.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"radar: kaynak {ok}/{len(FEEDS)}, X {xok}/{len(XACC)}, {len(raw)} haber, {len(new)} yeni, toplam {len(items)}, bildirim {sent}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa
        print("radar: hata", type(e).__name__, file=sys.stderr)
