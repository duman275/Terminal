#!/usr/bin/env python3
"""Cybernetic · yatırım turu ve airdrop fırsatı radarı (v368). derin.yml'in deep_* adımıyla SAATTE BİR çalışır (döngü/bekleme yok).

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
import json, os, re, sys, time, html, math, hashlib, urllib.request, urllib.parse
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
    ("Google Haberler", GN('(crypto OR defi OR blockchain) ("stealth" OR "emerges from stealth" OR "early access" OR "waitlist" OR "closed beta" OR "private beta") when:3d')),
    ("Google Haberler", GN('("points" OR "season 2" OR "XP") ("perp" OR "dex" OR "restaking" OR "L2" OR "wallet") (launch OR live OR begins) crypto when:3d')),
    ("Google Haberler", GN('(crypto OR web3) "backed by" (Paradigm OR a16z OR Polychain OR "Coinbase Ventures" OR "YZi Labs" OR Pantera OR Dragonfly OR Multicoin) when:3d')),
    ("Google Haberler", GN('("join the waitlist" OR "waitlist is live" OR "private beta" OR "public beta" OR "Base Batches" OR "launching on Base") (exchange OR protocol OR perp OR dex OR tokenized) when:4d')),
    ("CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/"),
    ("The Block", "https://www.theblock.co/rss.xml"),
    ("Decrypt", "https://decrypt.co/feed"),
    ("Cointelegraph", "https://cointelegraph.com/rss"),
]
XACC = ["frontrunvc", "ICODrops", "CryptoRank_io", "RootDataCrypto", "atoms_res"]  # v394: atoms_res yeni waitlist (bekleme listesi) duyuruları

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
    n = re.sub(r"\s+(funding rounds|token sale review|tokenomics)\b.*$", "", n, flags=re.I)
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
    name = name_of(o["title"], o.get("x")) or (re.match(r"^(.{2,40}?)\s+(Funding Rounds|Token Sale)", o["title"]) or [None, None])[1]
    kind = None
    if fund and (amt or rnd) and (o.get("x") or name or re.search(r"(seed|series [a-d]|strategic|funding|private|pre-seed) (round|raise)", o["title"], re.I)):
        kind = "tur"
    elif re.search(r"incentivi[sz]ed testnet|public testnet|testnet (is )?(live|launch)|points? (program|campaign|season)|season (1|one|2|two)|airdrop (season|campaign|checker|eligib|snapshot|confirmed)|announces? airdrop|token generation event|\btge\b|early access|waitlist opens|join (the|our) waitlist|waitlist (is )?(live|open)|private beta|public beta|base batch(es)?|mainnet launch", t, re.I) and not tok:
        kind = "firsat"
    if not kind:
        return None
    sc, why = score(t, rnd, cat, tier, tok, amt)
    if kind == "firsat":
        sc = max(0.0, min(10.0, round(sc + 2, 1)))  # doğrudan katılınabilecek fırsat (testnet/puan/airdrop)
    tid = "r" + hashlib.sha1(re.sub(r"[^a-z0-9]", "", o["title"].lower())[:80].encode()).hexdigest()[:14]
    return {"id": tid, "k": kind, "cr": bool(STRONG.search(t)), "t": o["t"], "name": (name or o["title"][:50])[:60], "amt": amt, "round": rnd, "lead": lead, "inv": inv, "cat": cat,
            "tier": tier, "sc": sc, "why": why, "title": o["title"][:240], "src": o["src"][:40], "url": o["url"]}


# ---------- Erken sinyal (v369): DefiLlama'da TOKENSİZ ama büyüyen projeler ----------
# Haberden önce zincir verisi: yeni listelenen, TVL'i/hacmi/ücreti hızla artan ve tokenı olmayan protokoller (airdrop adayı).
# 6 saatte bir (DefiLlama günlük güncellenir). İsteğe bağlı CoinGecko adı kontrolü (DefiLlama'nın eşlemediği token).
EXC = {"CEX", "Chain", "Canonical Bridge", "Risk Curators", "Onchain Capital Allocator", "Stablecoin Issuer", "Crypto Card Issuer", "Token Locker",
       "Block Builders", "Treasury Manager", "Anchor BTC", "Decentralized BTC", "Staking Pool", "Stablecoin Wrapper", "CeDeFi", "Payments", "OTC Marketplace",
       "MEV", "Wallets", "Telegram Bot", "Trading App", "Bridge Aggregator", "SoFi", "Developer Tools", "Services", "Interface", "Infrastructure"}
HOTL = {"Derivatives", "Dexs", "Lending", "Prediction Market", "Restaking", "Liquid Restaking", "Yield", "Yield Aggregator", "CDP", "Basis Trading", "Launchpad",
        "Options", "Bridge", "Cross Chain Bridge", "Privacy", "Synthetics", "Perpetuals", "Leveraged Farming", "Liquidity Manager", "Algo-Stables", "Options Vault",
        "Uncollateralized Lending", "Collateral Markets", "Dual-Token Stablecoin", "Farm", "Restaked BTC", "Liquid Staking", "Insurance", "Indexes"}
NEWCH = {"Monad", "MegaETH", "Robinhood Chain", "Plasma", "Hyperliquid L1", "HyperEVM", "Berachain", "Sonic", "Unichain", "Abstract", "Ink", "Arc", "Stable", "Tempo",
         "Aleo", "Movement", "Sei", "Story", "Hemi", "Katana", "Botanix", "Somnia", "0G", "Converge", "Citrea", "Pharos", "Rise", "Bittensor", "Morph"}
LL = "https://api.llama.fi"
CORP = re.compile(r"coinbase|binance|bitrue|bitget|kucoin|\bmexc\b|\bhtx\b|upbit|gate\.io|\bokx\b|bybit|kraken|robinhood|circle|tether|paypal|blackrock|fidelity|franklin|\busdd\b|tenet|world liberty|grayscale|bitwise|21shares|wisdomtree|vaneck|jpmorgan|goldman", re.I)


STRONG = re.compile(r"crypto|web3|blockchain|defi|on-?chain|stablecoin|token|\bdex\b|\bperps?\b|rollup|testnet|mainnet|airdrop|\bnfts?\b|\bdao\b|solana|ethereum|bitcoin|\bbtc\b|\beth\b|\bl[12]\b|layer[- ]?[12]|\bzk\b|zero[- ]knowledge|restak|prediction market|wallet|\btge\b|points (program|campaign)|validator|hyperliquid|polymarket|kalshi|protocol|\bevm\b|\brwa\b|depin", re.I)


def jget(url, timeout=60):
    return json.loads(get(url, timeout))


def nkey(n):
    return re.sub(r"\s+(v\d+(\.\d+)?|amm|clmm|dlmm|perps?|spot|dex|orderbook|lending|vaults?)$", "", (n or "").strip(), flags=re.I).strip()


def early(st, news):
    E = st.get("early") or {}
    if E.get("at") and NOW - E["at"] < 6 * 3600 - 300 and not os.environ.get("RADAR_FORCE"):
        return E, []
    protos = jget(LL + "/protocols")
    lite = jget(LL + "/lite/protocols2")
    par = {p["id"]: p for p in lite.get("parentProtocols", [])}
    tok_par = {k for k, p in par.items() if p.get("gecko_id") or (p.get("symbol") and p["symbol"] != "-")}
    G = {}
    byid = {}

    def grp(p):
        pk = p.get("parentProtocol")
        k = pk or ("p" + str(p.get("id")))
        if k not in G:
            pp = par.get(pk) or {}
            G[k] = {"name": nkey(pp.get("name") or p.get("name")), "tok": pk in tok_par, "tvl": 0.0, "tvlW": 0.0, "v7": 0.0, "v7p": 0.0, "v30": 0.0, "v30p": 0.0,
                    "f30": 0.0, "f30p": 0.0, "listed": 0, "chains": set(), "cat": {}, "url": pp.get("url") or p.get("url") or "",
                    "tw": pp.get("twitter") or p.get("twitter") or "", "desc": (pp.get("description") or p.get("description") or "")[:220], "slug": p.get("slug") or "",
                    "aud": 0, "fork": False, "bad": "", "prop": False, "gh": bool(pp.get("github"))}
        return G[k]
    for p in protos:
        byid[str(p.get("id"))] = p
        g = grp(p)
        if p.get("gecko_id") or (p.get("symbol") and p["symbol"] not in ("-", "")):
            g["tok"] = True
        c = p.get("category") or "?"
        tv = float(p.get("tvl") or 0)
        if c in ("CEX", "Chain"):
            continue
        g["tvl"] += tv
        ch7 = p.get("change_7d")
        g["tvlW"] += tv / (1 + ch7 / 100) if isinstance(ch7, (int, float)) and ch7 > -99 else tv
        g["cat"][c] = g["cat"].get(c, 0) + tv + 1
        g["chains"].update((p.get("chains") or [])[:8])
        if p.get("listedAt"):
            g["listed"] = min(g["listed"] or p["listedAt"], p["listedAt"])
        if not g["tw"] and p.get("twitter"):
            g["tw"] = p["twitter"]
        # v394 güven bayrakları (DefiLlama kayıtları)
        g["aud"] = max(g["aud"], int(p.get("audits") or 0) if str(p.get("audits") or "0").isdigit() else 0)
        g["gh"] = g["gh"] or bool(p.get("github"))
        dsc = (p.get("description") or "") + " " + (p.get("name") or "")
        if p.get("forkedFrom") or p.get("forkedFromIds") or re.search(r"\b(unmodified|fork of|forked from)\b", dsc, re.I):
            g["fork"] = True
        if re.search(r"\bprop(rietary|\.)?\s*amm\b|\bprop amm\b|programmable prop", dsc, re.I):
            g["prop"] = True
        if p.get("rugged") or p.get("deadUrl") or p.get("deprecated") or p.get("misrepresentedTokens") or p.get("warningBanners"):
            g["bad"] = "rugged" if p.get("rugged") else "uyarı" if p.get("warningBanners") else "kapalı" if (p.get("deadUrl") or p.get("deprecated")) else "yanlış token"
        if not str(g["url"]).strip().startswith("http") and str(p.get("url") or "").strip().startswith("http"):
            g["url"] = p["url"].strip()
    for kind in ("dexs", "fees"):
        try:
            ov = jget(LL + f"/overview/{kind}?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true")
        except Exception as e:  # noqa
            print("radar: erken", kind, type(e).__name__)
            continue
        for o in ov.get("protocols", []):
            p = byid.get(str(o.get("defillamaId") or o.get("id")))
            if not p:
                continue
            g = grp(p)
            if kind == "dexs":
                g["v7"] += float(o.get("total7d") or 0)
                g["v7p"] += float(o.get("total14dto7d") or 0)
                g["v30"] += float(o.get("total30d") or 0)
                g["v30p"] += float(o.get("total60dto30d") or 0)
            else:
                g["f30"] += float(o.get("total30d") or 0)
                g["f30p"] += float(o.get("total60dto30d") or 0)
    names = [(i.get("name") or "").lower() for i in news]
    chn = {re.sub(r"[^a-z0-9]", "", str(c).lower()) for c in (lite.get("chains") or [])}
    cgc = E.get("cg") or {}
    out = []
    for k, g in G.items():
        if g["tok"] or not g["cat"]:
            continue
        cat = max(g["cat"], key=g["cat"].get)
        if cat in EXC or CORP.search(g["name"]) or re.sub(r"[^a-z0-9]", "", g["name"].lower().replace("dtao", "")) in chn:
            continue
        tvl, v7, f30 = g["tvl"], g["v7"], g["f30"]
        if tvl < 3e6 and v7 < 2e7 and f30 < 3e5:
            continue
        # v394: kimliksiz (sitesi ve X'i yok), piyasa yapıcının özel havuzu (prop AMM: kullanıcı katılamaz), rug/kapalı → listeye hiç girmez
        has_url, has_tw = str(g["url"]).strip().startswith("http"), bool(re.sub(r"[^A-Za-z0-9_]", "", g["tw"] or ""))
        if g["bad"] or g["prop"] or not (has_url or has_tw):
            continue

        why = []
        sc = 1.0
        size = max(math.log10(max(tvl, 1) / 1e6) * 0.9, math.log10(max(v7, 1) / 1e6) * 0.7, math.log10(max(f30, 1) / 1e5) * 0.8, 0)
        sc += min(3.0, size)
        gt = (tvl / g["tvlW"] - 1) * 100 if g["tvlW"] > 0 else 0
        gv = (g["v7"] / g["v7p"] - 1) * 100 if g["v7p"] > 0 else (100 if v7 > 0 else 0)
        gv30 = (g["v30"] / g["v30p"] - 1) * 100 if g["v30p"] > 0 else (100 if g["v30"] > 0 else 0)
        gf = (g["f30"] / g["f30p"] - 1) * 100 if g["f30p"] > 0 else 0
        grow = 0.0
        if gt > 20:
            grow += 1.0 if gt < 60 else 1.5
            why.append(f"TVL 7 günde +%{gt:.0f}")
        if gv > 30 and v7 > 5e6:
            grow += 1.0
            why.append(f"hacim 7 günde +%{gv:.0f}")
        if gv30 > 50 and g["v30"] > 2e7:
            grow += 0.5
        if gf > 50 and f30 > 1e5:
            grow += 0.5
            why.append(f"ücret 30 günde +%{gf:.0f}")
        sc += min(2.5, grow)
        age = (NOW - g["listed"]) / 86400 if g["listed"] else 9999
        if age < 30:
            sc += 2.5
            why.append(f"{age:.0f} gün önce listelendi")
        elif age < 90:
            sc += 1.5
            why.append(f"{age:.0f} gün önce listelendi")
        elif age < 180:
            sc += 0.5
        elif age > 720:
            sc -= 2.0  # v393: eski projeler artık "erken" değil
            why.append(f"{age / 365:.1f} yıllık proje")
        elif age > 365:
            sc -= 1.5
            why.append(f"{age / 365:.1f} yıllık proje")
        if cat in HOTL:
            sc += 1.5 if cat != "Liquid Staking" else 0.5
        nc = sorted(set(g["chains"]) & NEWCH)
        if nc:
            sc += 0.5
            why.append("yeni zincir: " + ", ".join(nc[:3]))
        nm = g["name"].lower()
        if len(nm) >= 4 and any(nm in x or (len(x) >= 4 and x in nm) for x in names):
            sc += 1.5
            why.append("haberlerde de geçti")
        if tvl > 1e7 and v7 > 1e7:
            sc += 0.5
        why.insert(0, "tokenı yok")
        c = cgc.get(k)
        if c and c[1]:
            sc -= 4
            why.insert(0, f"CoinGecko'da ${c[1]} var (DefiLlama eşlememiş olabilir)")
        out.append({"id": "e" + hashlib.sha1(k.encode()).hexdigest()[:12], "key": k, "name": g["name"][:60], "cat": cat, "sc": max(0.0, min(10.0, round(sc, 1))),
                    "why": why[:6], "tvl": round(tvl), "gt": round(gt, 1), "v7": round(v7), "gv": round(gv, 1), "f30": round(f30), "gf": round(gf, 1),
                    "age": round(age) if age < 9999 else None, "chains": sorted(g["chains"])[:6], "url": g["url"] if str(g["url"]).startswith("http") else "",
                    "tw": re.sub(r"[^A-Za-z0-9_]", "", g["tw"] or "")[:30], "desc": strip(g["desc"]), "slug": g["slug"],
                    "_f": {"url": has_url, "tw": has_tw, "aud": g["aud"], "fork": g["fork"], "gh": g["gh"]}})
    out.sort(key=lambda x: -x["sc"])
    # CoinGecko adı kontrolü (en iyi 25; 7 günde bir; hız sınırına takılınca durur)
    n = 0
    for e in out[:25]:
        c = cgc.get(e["key"])
        if c and NOW - c[0] < 7 * 86400:
            continue
        if n >= 12:
            break
        try:
            time.sleep(2.5)
            r = jget("https://api.coingecko.com/api/v3/search?query=" + urllib.parse.quote(e["name"]), 20)
            sym = ""
            nnm = re.sub(r"[^a-z0-9]", "", e["name"].lower())
            for co in (r.get("coins") or [])[:8]:
                if re.sub(r"[^a-z0-9]", "", (co.get("name") or "").lower()) == nnm and co.get("market_cap_rank"):
                    sym = (co.get("symbol") or "").upper()[:10]
                    break
            cgc[e["key"]] = [NOW, sym]
            n += 1
            if sym:
                e["sc"] = max(0.0, round(e["sc"] - 4, 1))
                e["why"].insert(0, f"CoinGecko'da ${sym} var (DefiLlama eşlememiş olabilir)")
        except Exception as ex:  # noqa
            print("radar: CoinGecko", type(ex).__name__)
            break
    # derin bakış: en iyi 20 adayın DefiLlama sayfasındaki yatırım turları (lider/yatırımcılar), denetim, GitHub (3 günde bir)
    rz = E.get("rz") or {}
    m = 0
    for e in out[:45]:
        r = rz.get(e["key"])
        if not r or NOW - r[0] > 3 * 86400:
            if m >= 50:
                continue
            try:
                d = jget(f"{LL}/protocol/{e['slug']}", 30)
                m += 1
                R = d.get("raises") or []
                if d.get("parentProtocolSlug"):
                    try:
                        dp = jget(f"{LL}/protocol/{d['parentProtocolSlug']}", 30)
                        m += 1
                        R = R or dp.get("raises") or []
                        d.setdefault("github", dp.get("github"))
                    except Exception:  # noqa
                        pass
                ra = [{"t": int(x.get("date") or 0), "amt": (x.get("amount") or 0) * 1e6 if x.get("amount") else None, "round": (x.get("round") or "")[:30],
                       "lead": ", ".join(x.get("leadInvestors") or [])[:120], "inv": ", ".join(x.get("otherInvestors") or [])[:200]} for x in R[-4:]]
                r = [NOW, ra, int(d.get("audits") or 0), (d.get("github") or [])[:2]]
                rz[e["key"]] = r
            except Exception as ex:  # noqa
                print("radar: protokol ayrıntısı", type(ex).__name__)
                continue
        e["raises"], e["audits"], e["gh"] = r[1], r[2], r[3]
        if r[1]:
            txt = " ".join(x["lead"] + " " + x["inv"] for x in r[1])
            tot = sum(x["amt"] or 0 for x in r[1])
            e["sc"] = min(10.0, round(e["sc"] + 1.0 + (1.5 if TIER1.search(txt) else 0), 1))
            e["why"].insert(1, ("üst düzey yatırımcı, " if TIER1.search(txt) else "") + (f"{tot / 1e6:.0f} Mn $ tur" if tot else "yatırım turu var"))
    news_fund = {nn(i.get("name")): i for i in news if i.get("k") == "tur" and (i.get("lead") or i.get("inv") or i.get("amt"))}
    for e in out:
        trust_early(e, news_fund)
    rz = {k: v for k, v in rz.items() if NOW - v[0] < 10 * 86400}
    keep = {e["key"] for e in out}
    cgc = {k: v for k, v in cgc.items() if k in keep or NOW - v[0] < 30 * 86400}
    out.sort(key=lambda x: -x["sc"])
    first = E.get("first") or {}
    newk = []
    for e in out[:80]:
        if e["key"] not in first:
            first[e["key"]] = NOW
            if E.get("at") and e["sc"] >= 6 and e.get("ok"):
                newk.append(e["id"])
        e["seen"] = first[e["key"]]
    first = {k: v for k, v in first.items() if k in keep or NOW - v < 60 * 86400}
    # TGE izi (v392): önceki listede tokensiz olan proje artık tokenlıysa (DefiLlama ya da CoinGecko) "TGE yaptı" kaydı
    tge = [x for x in (E.get("tge") or []) if NOW - x["t"] < 30 * 86400]
    tokk = {k for k, g in G.items() if g["tok"]} | {k for k, c in cgc.items() if c[1]}
    for e in (E.get("list") or []):
        if e["key"] in tokk and not any(x["key"] == e["key"] for x in tge):
            sym = (cgc.get(e["key"]) or [0, ""])[1]
            tge.append({"key": e["key"], "id": e["id"], "name": e["name"], "sym": sym, "t": NOW, "sc": e["sc"], "tw": e.get("tw", ""), "slug": e.get("slug", "")})
            if E.get("at"):
                newk.append("tge:" + e["id"])
    return {"at": NOW, "since": E.get("since") or NOW, "list": out[:80], "first": first, "cg": cgc, "rz": rz, "n": len(out), "tge": tge[-40:]}, newk


# ---------- v394: yatırım ve güven kontrolü (kullanıcı: "yatırım almaları çok önemli; bazıları scam gibi") ----------
PRW = re.compile(r"streetinsider|globenewswire|prnewswire|pr newswire|accesswire|access newswire|chainwire|ein ?presswire|newsfile|newswire|send2press|openpr|benzinga pr|issuewire|crypto ?pr|coinmarketcap press", re.I)
SCAM = re.compile(r"presale|pre-sale|\b(\d{2,4})x\b|guarantee|next (bitcoin|solana|xrp)|best crypto to buy|buy now|don.t miss|last chance|whale(s)? (buy|load)|1000%|could (soar|explode)|millionaire|ico (is )?live|token sale (is )?live", re.I)
JUNK = re.compile(r"funding rounds, token sale review|tokenomics review|price prediction", re.I)


def fund_of(raises=None, lead="", inv="", amt=None):
    """0 = yatırım bilinmiyor, 1 = yatırım var, 2 = üst düzey yatırımcı."""
    txt = " ".join((r.get("lead") or "") + " " + (r.get("inv") or "") for r in raises or []) + " " + (lead or "") + " " + (inv or "")
    if TIER1.search(txt):
        return 2
    return 1 if (raises or txt.strip()) else 0


def risk_of(rk):
    return "yüksek" if any(r.startswith("!") for r in rk) else "orta" if len(rk) >= 2 else "düşük"


def trust_early(e, news_fund):
    f = e.pop("_f", {}) or {}
    rk = []
    rz = e.get("raises") or []
    nf = news_fund.get(nn(e["name"]))
    fd = fund_of(rz, *(nf and [nf.get("lead"), nf.get("inv")] or []))
    if not rz and nf:
        e["why"].insert(1, f"haberde yatırım turu: {(nf.get('lead') or nf.get('inv') or '')[:50]}".rstrip(": "))
        e["sc"] = min(10.0, round(e["sc"] + (2.5 if fd == 2 else 1.0), 1))
        fd = max(fd, 1)
    if fd == 0:
        e["sc"] = max(0.0, round(e["sc"] - 1.5, 1))
        rk.append("yatırım turu bilinmiyor (DefiLlama ve haberlerde yok)")
    if not f.get("url"):
        rk.append("resmi sitesi kayıtlı değil")
    if not f.get("tw"):
        rk.append("X hesabı kayıtlı değil")
    if f.get("fork") and not f.get("aud"):
        rk.append("!başka protokolün kopyası (fork) ve denetimsiz")
    elif f.get("fork"):
        rk.append("başka protokolün kopyası (fork)")
    if not f.get("aud") and (e.get("tvl") or 0) > 5e6:
        rk.append("denetim kaydı yok ama büyük para tutuyor")
    if (e.get("gt") or 0) > 300 and (e.get("age") or 999) < 60:
        rk.append("!TVL birkaç günde aşırı şişti (yapay/teşvikli olabilir)")
    if (e.get("v7") or 0) > 50 * max(e.get("tvl") or 0, 1) and (e.get("v7") or 0) > 2e7 and not f.get("aud"):
        rk.append("!hacim, kilitli paraya göre aşırı yüksek (yapay hacim şüphesi)")
    if not f.get("gh") and not f.get("aud"):
        rk.append("açık kod (GitHub) ve denetim kaydı yok")
    e["fund"], e["rk"] = fd, [r.lstrip("!") for r in rk][:6]
    e["risk"] = risk_of(rk)
    if e["risk"] == "yüksek":
        e["sc"] = max(0.0, round(e["sc"] - 3, 1))
    elif e["risk"] == "orta":
        e["sc"] = max(0.0, round(e["sc"] - 0.5, 1))
    e["ok"] = fd >= 1 and e["risk"] != "yüksek"


def trust_items(items, early_list):
    tur = {}
    for i in items:
        if i.get("k") == "tur" and (i.get("lead") or i.get("inv")):
            tur.setdefault(nn(i.get("name")), i)
    efund = {nn(e["name"]): e for e in early_list if e.get("fund")}
    for i in items:
        if "sc0" not in i:
            i["sc0"] = i["sc"]
        i["sc"] = i["sc0"]
        t = (i.get("title") or "") + " " + (i.get("name") or "")
        rk = []
        if JUNK.search(t):
            i["skip"] = 1
        if i.get("k") == "tur":
            fd = fund_of(None, i.get("lead"), i.get("inv"))
            if not (i.get("lead") or i.get("inv")):
                rk.append("yatırımcı adı yok: tur doğrulanmadı" + (" (yalnızca tutar)" if i.get("amt") else ""))
            fd = max(fd, 1 if i.get("amt") and (i.get("lead") or i.get("inv")) else fd)
        else:
            m = tur.get(nn(i.get("name"))) or efund.get(nn(i.get("name")))
            fd = (2 if TIER1.search((m.get("lead") or "") + " " + (m.get("inv") or "") + " ".join((r.get("lead") or "") + (r.get("inv") or "") for r in m.get("raises") or [])) else 1) if m else 0
            if fd == 0:
                rk.append("yatırım turu bilinmiyor")
        if PRW.search(i.get("src") or "") or PRW.search(i.get("url") or ""):
            rk.append("kaynak ücretli basın bülteni (proje kendisi yazdırmış olabilir)")
        if SCAM.search(t):
            rk.append("!ön satış / reklam dili (dolandırıcılık riski)")
        i["fund"], i["rk"], i["risk"] = fd, [r.lstrip("!") for r in rk][:5], risk_of(rk)
        if i["risk"] == "yüksek":
            i["sc"] = max(0.0, round(i["sc"] - 3, 1))
        elif fd == 0:
            i["sc"] = max(0.0, round(i["sc"] - 1.0, 1))
        if fd == 2 and i.get("k") == "firsat":
            i["sc"] = min(10.0, round(i["sc"] + 1, 1))
        i["ok"] = fd >= 1 and i["risk"] != "yüksek" and not i.get("skip")


# ---------- v392: tokenı olan projeleri ayıkla + proje X hesabı ----------
def nn(x):
    return re.sub(r"[^a-z0-9]", "", nkey(x or "").lower())


def tokdb():
    """DefiLlama (gecko_id/symbol) + CoinGecko ilk 1000 coin adı -> tokenlı ad kümesi; DefiLlama twitter eşlemesi."""
    tok, tw = {}, {}
    try:
        protos = jget(LL + "/protocols")
        lite = jget(LL + "/lite/protocols2")
        par = {p["id"]: p for p in lite.get("parentProtocols", [])}
        for p in list(par.values()) + protos:
            k = nn(p.get("name"))
            if len(k) < 3:
                continue
            sym = p.get("symbol") if p.get("symbol") not in (None, "", "-") else ""
            if p.get("gecko_id") or sym:
                tok.setdefault(k, (sym or "").upper()[:10] or "token")
            if p.get("twitter") and k not in tw:
                tw[k] = re.sub(r"[^A-Za-z0-9_]", "", p["twitter"])[:30]
        for p in protos:  # çocuk protokolün tokenı yoksa üst protokolün tokenı geçerli
            pk = par.get(p.get("parentProtocol"))
            if pk and nn(pk.get("name")) in tok:
                tok.setdefault(nn(p.get("name")), tok[nn(pk.get("name"))])
    except Exception as e:  # noqa
        print("radar: DefiLlama token listesi", type(e).__name__)
        return None, {}
    for pg in range(1, 5):
        try:
            time.sleep(2)
            for c in jget(f"https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page={pg}", 30):
                k = nn(c.get("name"))
                if len(k) >= 3:
                    tok.setdefault(k, (c.get("symbol") or "").upper()[:10])
        except Exception as e:  # noqa
            print("radar: CoinGecko listesi", type(e).__name__)
            break
    return tok, tw


def mark(items, db):
    tok, tw = db
    for i in items:
        if "tok" in i and i.get("tw") is not None:
            continue
        k = nn(i.get("name"))
        if tok is not None:
            sym = tok.get(k) if len(k) >= 3 else None
            ttl = i.get("title") or ""
            m = re.search(r"\$([A-Z]{2,8})\b", ttl)
            fb = (i.get("name") or "") == ttl[:60] or (i.get("name") or "") == ttl[:50]  # ad ayrıştırılamadı: başlığın ilk kelimesine bak
            w0 = nn((re.findall(r"[A-Za-z0-9.]+", ttl) or [""])[0]) if fb else ""
            if "cr" not in i:
                i["cr"] = bool(STRONG.search(ttl))
            i["tok"] = (sym or (m.group(1) if m else "") or (tok.get(w0) if len(w0) >= 4 else "")
                        or ("token" if "tokenı zaten var gibi" in (i.get("why") or []) or re.search(r"\b(price|repurchas\w*|buybacks?|token holders|listed on|delist\w*)\b", ttl, re.I) else "")
                        or ("şirket" if CORP.search(i.get("name") or "") or re.search(r"\b(DAT|digital asset treasury|treasury company)\b", ttl) else "")
                        or ("hisse" if re.search(r"\b(nasdaq|nyse|otc|shares?|stock|ipo|inc\.?|corp\.?|industries|pharmaceutical\w*|ai cloud|chipmaker)\b|\([A-Z]{2,5}\)", ttl + " " + (i.get("name") or ""), re.I) else "")
                        or ("kripto dışı" if not i.get("cr") else ""))
        if i.get("tw") is None:
            h = tw.get(k, "")
            if not h and str(i.get("src", "")).startswith("X @"):
                mm = re.search(r"@([A-Za-z0-9_]{2,30})", i.get("title") or "")
                h = mm.group(1) if mm and mm.group(1).lower() not in {x.lower() for x in XACC} else ""
            i["tw"] = h


def stage(f):
    """v393 dönem (radar.js stage ile aynı kural): erken / orta / geç."""
    if f.get("k") == "erken":
        a = f.get("age") if f.get("age") is not None else 400
        ap = 0 if a < 60 else 1 if a < 180 else 2 if a < 365 else 3
        sz = max(f.get("tvl") or 0, (f.get("v7") or 0) / 10)
        sp = 0 if sz < 1e7 else 1 if sz < 1e8 else 2 if sz < 3e8 else 3
        rz = sum((r.get("amt") or 0) for r in f.get("raises") or [])
        s = (ap + sp) / 2 + (0.5 if rz >= 2e7 else 0) + (0.5 if any("haberlerde" in w for w in f.get("why") or []) else 0)
    else:
        t = ((f.get("round") or "") + " " + (f.get("title") or "")).lower()
        if f.get("k") == "firsat":
            s = 2.2 if re.search(r"tge|token generation|mainnet launch|airdrop (checker|snapshot|eligib|confirmed|claim)|season (2|two|3)", t) else 1.2 if re.search(r"points?|season|xp\b", t) else 0.3
        else:
            s = 0.3 if re.search(r"pre-seed|\bseed\b", t) else 1.2 if re.search(r"series a|strategic|private", t) else 2.2 if re.search(r"series [b-d]|growth", t) else 1
        s += 0.8 if (f.get("amt") or 0) >= 1e8 else 0.4 if (f.get("amt") or 0) >= 3e7 else 0
    return "erken" if s < 1 else "orta" if s < 2 else "geç"


def pjnews(old):
    """v396: data/projeler.json'daki takip projeleri için Google Haberler araması (herkese açık proje adları); Gözcü (vega.py) bunu okur."""
    out = {}
    for P in (load("projeler.json", {}).get("list") or [])[:12]:
        words = ([] if P.get("nn") else [P["n"]]) + [w for w in (P.get("kw") or []) if len(w) >= 3][:5]
        q = "(" + " OR ".join(f'"{w}"' for w in words) + ") (crypto OR blockchain OR web3 OR defi OR token OR airdrop OR exchange) when:7d"
        prev = (old or {}).get(P["n"]) or []
        try:
            L = rss("Google Haberler", GN(q))
        except Exception as e:  # noqa
            print("radar: proje haberi", type(e).__name__)
            out[P["n"]] = prev
            continue
        rx = re.compile(r"(^|[^a-z0-9])(" + "|".join(re.escape(w.lower()) for w in words) + r")([^a-z0-9]|$)", re.I)
        seen = {x["url"] for x in prev}
        rk = re.compile(r"(^|[^a-z0-9])(" + "|".join(re.escape(w.lower()) for w in words[(0 if P.get("nn") else 1):]) + r")([^a-z0-9]|$)", re.I) if len(words) > 1 else None
        ok = lambda ti: (rk and rk.search(ti)) or (rx.search(ti) and CRYPTO.search(ti))  # yalın ad (ör. "loaf") yalnızca kripto bağlamında
        new = [{"t": o["t"], "title": o["title"][:200], "url": o["url"], "src": o["src"][:40]} for o in L if ok(o["title"]) and o["url"] not in seen]
        out[P["n"]] = sorted(prev + new, key=lambda x: -x["t"])[:15]
        out[P["n"]] = [x for x in out[P["n"]] if NOW - x["t"] < 30 * 86400]
    return out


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
    if any("tok" not in i or i.get("tw") is None for i in items):
        db = tokdb()
        if db[0] is not None:
            mark(items, db)
    new = [f for f in new if not f.get("tok")]
    seen = {k: v for k, v in seen.items() if NOW - v < 14 * 86400}
    try:
        E, enew = early(st, items)
    except Exception as e:  # noqa
        print("radar: erken sinyal hatası", type(e).__name__)
        E, enew = st.get("early") or {}, []
    trust_items(items, E.get("list") or [])
    new = [f for f in new if f.get("ok")]  # v394: yalnızca yatırım almış ve yüksek riskli olmayan
    # bildirim: puan >= 6, son 12 saatte yayımlanmış; gece bekletilir
    first = not st.get("items")
    pend += [f["id"] for f in new if (f["sc"] >= 6 or (f["k"] == "firsat" and f["sc"] >= 5)) and NOW - f["t"] < 12 * 3600 and not first] + enew
    hour = datetime.now(TR).hour
    sent = 0
    topic = os.environ.get("NTFY_TOPIC") or load("notify.json", {}).get("topic")
    app = load("notify.json", {}).get("appUrl")
    if pend and not (0 <= hour < 7):
        byid = {i["id"]: i for i in items}
        for e in E.get("list", []):
            byid[e["id"]] = {**e, "k": "erken", "round": "", "amt": None, "url": e.get("url") or f"https://defillama.com/protocol/{e.get('slug', '')}"}
        for e in E.get("tge", []):
            byid["tge:" + e["id"]] = {**e, "k": "tge", "cat": "", "round": "", "amt": None, "why": [("$" + e["sym"]) if e.get("sym") else "token çıktı", "airdrop kontrolü yap"],
                                      "url": f"https://x.com/{e['tw']}" if e.get("tw") else f"https://defillama.com/protocol/{e.get('slug', '')}"}
        L = [byid[p] for p in pend if p in byid]
        L.sort(key=lambda x: -x["sc"])
        for f in L[:3]:
            a = f" · {f['amt'] / 1e6:.0f} Mn $" if f.get("amt") else ""
            what = {"tur": "Yeni yatırım turu", "erken": "Erken sinyal (tokensiz, büyüyor)", "tge": "Radardaki proje TGE yaptı"}.get(f["k"], "Airdrop fırsatı")
            body = f"{f['name']}{' · ' + stage(f) + ' dönem' if f['k'] != 'tge' else ''}{' · ' + f['cat'] if f['k'] == 'erken' else ''}{a}{' · ' + f['round'] if f['round'] else ''} · airdrop adayı puanı {f['sc']}/10" + (" · üst düzey yatırımcı" if f.get("fund") == 2 else " · yatırım almış" if f.get("fund") == 1 else "") + (f" · risk {f['risk']}" if f.get("risk") and f["k"] != "tge" else "") + (f" · {', '.join(f['why'][:3])}" if f["why"] else "")
            if not topic or os.environ.get("CYRA_DRY"):
                print("radar: (kuru) bildirim atlandı")
                continue
            try:
                payload = json.dumps({"topic": topic, "title": f"Cybernetic · radar · {what}", "message": body, "tags": ["seedling"], "click": (app + "#airdrop") if app else f["url"], "priority": 3,
                                      "actions": [{"action": "view", "label": "Proje" if f["k"] == "erken" else "Haber", "url": f["url"]}]}).encode()
                urllib.request.urlopen(urllib.request.Request("https://ntfy.sh/", data=payload, headers={**UA, "Content-Type": "application/json"}), timeout=20).read()
                sent += 1
            except Exception as e:  # noqa
                print("radar: bildirim hatası", type(e).__name__)
        pend = []
    for e in E.get("list", []):
        e["stg"] = stage({**e, "k": "erken"})
    for i in items:
        i["stg"] = stage(i)
    try:
        pj = pjnews(st.get("pj"))
    except Exception as e:  # noqa
        print("radar: proje haberleri", type(e).__name__)
        pj = st.get("pj") or {}
    out = {"items": items, "early": E, "pj": pj, "seen": seen, "pend": pend[-20:], "src": {"rss": ok, "rssAll": len(FEEDS), "x": xok, "xAll": len(XACC)}}
    old = {k: st.get(k) for k in out}
    if old != out:
        out["asOf"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        json.dump(out, open(P("radar.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"radar: kaynak {ok}/{len(FEEDS)}, X {xok}/{len(XACC)}, {len(raw)} haber, {len(new)} yeni, toplam {len(items)}, erken {len(E.get('list', []))}/{E.get('n', 0)} (yeni {len(enew)}), bildirim {sent}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa
        print("radar: hata", type(e).__name__, file=sys.stderr)
