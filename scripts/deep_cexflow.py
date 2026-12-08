#!/usr/bin/env python3
"""Borsa rezervleri ve borsa adres defteri → data/cexflow.json, data/cexbook.json
(derin iş akışı saatte bir; deep_*.py olarak kendiliğinden çalışır).

- Rezervler: DefiLlama'nın herkese açık borsa (CEX) takibi (api.llama.fi/protocol/<borsa>): borsa başına
  BTC / ETH (sarılı dahil) / SOL / HYPE / VAR miktarı, son 31 günün günlük serisi + en yeni ölçüm.
  Büyük dosyalar olduğu için en fazla 2 saatte bir yenilenir.
- Adres defteri (tarayıcıdaki canlı blok akışı için): DefiLlama-Adapters deposundaki herkese açık borsa
  adresleri (JS dosyaları METİN olarak okunur, çalıştırılmaz) + Binance PoR + Bybit PoR (ulaşılabilirse)
  + birkaç bilinen büyük borsa cüzdanı. Günde bir yenilenir; hata olursa eski defter korunur.
Kişisel veri yok: yalnızca borsaların herkese açık cüzdanları. Log'a yalnızca sayı ve hata türü yazılır."""
import gc, json, os, re, time, urllib.request

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
OUT, BOOK = os.path.join(D, "cexflow.json"), os.path.join(D, "cexbook.json")
UA = {"User-Agent": "Mozilla/5.0 (cybernetic)", "Accept": "*/*"}
RAW = "https://raw.githubusercontent.com/DefiLlama/DefiLlama-Adapters/main/"

# DefiLlama kimliği → görünen ad (en büyük borsalar)
CEX = [("binance-cex", "Binance"), ("okx", "OKX"), ("bybit", "Bybit"), ("bitfinex", "Bitfinex"), ("robinhood", "Robinhood"),
       ("bitget", "Bitget"), ("gate", "Gate"), ("gemini", "Gemini"), ("bitstamp", "Bitstamp"), ("htx", "HTX"),
       ("kucoin", "KuCoin"), ("deribit", "Deribit"), ("mexc", "MEXC"), ("crypto-com", "Crypto.com")]
TOK = {"BTC": ["BTC"], "ETH": ["ETH", "WETH"], "SOL": ["SOL"], "HYPE": ["HYPE"], "VAR": ["VAR"]}


def get(url, timeout=90, raw=False):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as f:
        b = f.read()
    return b if raw else json.loads(b)


def load(p):
    try:
        with open(p) as f:
            return json.load(f)
    except Exception:
        return {}


def save(p, d):
    old = None
    try:
        with open(p) as f:
            old = f.read()
    except Exception:
        pass
    s = json.dumps(d, separators=(",", ":"), ensure_ascii=False)
    if s != old:
        with open(p, "w") as f:
            f.write(s)


# ---------- rezervler ----------
def reserves():
    rows, err = [], 0
    for slug, name in CEX:
        try:
            d = get("https://api.llama.fi/protocol/" + slug, timeout=120)
            tk = d.get("tokens") or []
            del d
            if not tk:
                continue
            last = tk[-1]
            now = last["date"]
            # günlük noktalar (00:00 UTC) son 31 gün + en yeni ölçüm
            daily = [x for x in tk[:-1] if x["date"] >= now - 32 * 86400]
            pts = daily + [last]
            r = {"n": name, "t": now, "tok": {}}
            for sym, keys in TOK.items():
                ser = [[x["date"], round(sum(float(x["tokens"].get(k) or 0) for k in keys), 4)] for x in pts]
                if not any(v for _, v in ser):
                    continue
                r["tok"][sym] = ser
            rows.append(r)
            del tk
            gc.collect()
        except Exception as e:
            err += 1
            print("rezerv hata:", type(e).__name__)
    return rows, err


# ---------- adres defteri ----------
BTC = re.compile(r"^(bc1[a-z0-9]{25,90}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$")
EVM = re.compile(r"^0x[0-9a-fA-F]{40}$")
SOL = re.compile(r"^[1-9A-HJ-NP-Za-km-z]{32,44}$")
CH = {"bitcoin": ("BTC", BTC), "ethereum": ("ETH", EVM), "solana": ("SOL", SOL), "hyperliquid": ("HYPE", EVM)}
SRC = [("OKX", "projects/okex/index.js"), ("Bitfinex", "projects/bitfinex/index.js"), ("Bitget", "projects/bitget/index.js"),
       ("Gate", "projects/gate-io/index.js"), ("Gemini", "projects/gemini/index.js"), ("Bitstamp", "projects/bitstamp/index.js"),
       ("HTX", "projects/huobi/index.js"), ("KuCoin", "projects/kucoin/index.js")]
# bilinen büyük borsa cüzdanları (Etherscan/Solscan etiketleri; bakiyeleri 2026-12-08'de kontrol edildi)
KNOWN = {
    "Binance": {"ETH": ["0x28C6c06298d514Db089934071355E5743bf21d60", "0x21a31Ee1afC51d94C2eFcCAa2092aD1028285549",
                        "0xDFd5293D8e347dFe59E90eFd55b2956a1343963d", "0xF977814e90dA44bFA03b6295A0616a897441aceC",
                        "0xBE0eB53F46cd790Cd13851d5EFf43D12404d33E8", "0x56Eddb7aa87536c09CCc2793473599fD21A8b17F",
                        "0x9696f59E4d72E237BE84fFD425DCaD154Bf96976", "0x5a52E96BAcdaBb82fd05763E25335261B270Efcb"],
                "BTC": ["34xp4vRoCGJym3xR7yCVPFHoCNxv4Twseo", "3M219KR5vEneNb47ewrPfWyb5jQ2DjxRP6",
                        "bc1qm34lsc65zpw79lxes69zkqmk6ee3ewf0j77s3h", "3LYJfcfHPXYJreMsASk2jkn69LWEYKzexb"],
                "SOL": ["9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"]},
    "Coinbase": {"ETH": ["0x71660c4005BA85c37ccec55d0C4493E66Fe775d3", "0x503828976D22510aad0201ac7EC88293211D23Da",
                         "0xA9D1e08C7793af67e9d92fe308d5697FB81d3E43"]},
    "Robinhood": {"ETH": ["0x40B38765696e3d5d8d9d834D8AaD4bB6e418E489"]},
}


def strip(s):
    return re.sub(r"//[^\n]*", "", re.sub(r"/\*.*?\*/", "", s, flags=re.S))


def block(s, i):
    st = min([x for x in (s.find("{", i), s.find("[", i)) if x != -1] or [-1])
    nl = s.find("\n", i)
    if st == -1 or (nl != -1 and st > nl + 200):
        return s[i:nl]
    op = s[st]
    cl = "}" if op == "{" else "]"
    dep = 0
    for q in range(st, len(s)):
        if s[q] == op:
            dep += 1
        elif s[q] == cl:
            dep -= 1
            if dep == 0:
                return s[st:q + 1]
    return s[st:]


BOOKS = {}


def btc_book(name):
    if name not in BOOKS:
        try:
            BOOKS[name] = [x for x in re.findall(r"['\"]([^'\"]+)['\"]", strip(get(RAW + f"projects/helper/bitcoin-book/{name}.js", raw=True).decode())) if BTC.match(x)]
        except Exception:
            BOOKS[name] = []
        if not BOOKS[name]:   # küçük listeler bitcoin-book/index.js içinde: "ad: [ ... ]"
            try:
                if "_idx" not in BOOKS:
                    BOOKS["_idx"] = strip(get(RAW + "projects/helper/bitcoin-book/index.js", raw=True).decode())
                m = re.search(r"\b" + re.escape(name) + r"\s*[:=]\s*\[", BOOKS["_idx"])
                if m:
                    BOOKS[name] = [x for x in re.findall(r"['\"]([^'\"]+)['\"]", block(BOOKS["_idx"], m.start())) if BTC.match(x)]
            except Exception:
                pass
    return BOOKS[name]


def adapters(book):
    for name, path in SRC:
        try:
            s = strip(get(RAW + path, raw=True).decode())
        except Exception as e:
            print("adres kaynağı hata:", type(e).__name__)
            continue
        for ch, (sym, rx) in CH.items():
            got = set()
            for m in re.finditer(r"(?m)^\s{1,4}" + ch + r"\s*:", s):
                b = block(s, m.end())
                ow = re.search(r"owners\s*:", b)
                part = block(b, ow.end()) if ow else (b if b.lstrip().startswith("[") else "")
                got |= {x for x in re.findall(r"['\"]([^'\"]+)['\"]", part) if rx.match(x)}
                for ref in re.findall(r"bitcoinAddressBook\.(\w+)", b):
                    got |= set(btc_book(ref))
            if got:
                book.setdefault(sym, {}).setdefault(name, set()).update(got)


def binance_por(book):
    d = get("https://www.binance.com/bapi/apex/v1/public/apex/market/por/address", timeout=40)
    n = 0
    for x in d.get("data") or []:
        net, a = str(x.get("network") or "").upper(), str(x.get("address") or "")
        sym = {"BTC": "BTC", "ETH": "ETH", "SOL": "SOL"}.get(net)
        if sym and CH[{"BTC": "bitcoin", "ETH": "ethereum", "SOL": "solana"}[net]][1].match(a):
            book.setdefault(sym, {}).setdefault("Binance", set()).add(a)
            n += 1
    return n


def bybit_por(book):
    t = time.gmtime()
    for i in range(3):
        y, m = t.tm_year, t.tm_mon - i
        while m < 1:
            m += 12
            y -= 1
        try:
            s = get(f"https://api2.bybit.com/common-static/por/bybit_por_{y}{m:02d}.csv", timeout=40, raw=True).decode()
        except Exception:
            continue
        if not s.startswith("Coin,"):
            continue
        n = 0
        for line in s.splitlines()[1:]:
            p = line.split(",")
            if len(p) < 4:
                continue
            coin, chain = (p[0].split("-", 1) + [""])[:2]
            sym = {("BTC", "Bitcoin"): "BTC", ("ETH", "Ethereum"): "ETH", ("SOL", "Solana"): "SOL", ("HYPE", "HyperEVM"): "HYPE"}.get((coin, chain))
            if not sym:
                continue
            rx = {"BTC": BTC, "ETH": EVM, "SOL": SOL, "HYPE": EVM}[sym]
            for a in p[3].split():
                if rx.match(a):
                    book.setdefault(sym, {}).setdefault("Bybit", set()).add(a)
                    n += 1
        return n
    raise ValueError("csv yok")


def address_book():
    book = {}
    for ex, m in KNOWN.items():
        for sym, lst in m.items():
            book.setdefault(sym, {}).setdefault(ex, set()).update(lst)
    adapters(book)
    for fn in (binance_por, bybit_por):
        try:
            print(fn.__name__, "adres:", fn(book))
        except Exception as e:
            print(fn.__name__, "hata:", type(e).__name__)
    # aynı adres iki borsada görünürse ilk (büyük) borsada kalır
    out = {}
    for sym, m in book.items():
        seen = set()
        out[sym] = {}
        for ex in sorted(m, key=lambda k: -len(m[k])):
            lst = sorted(a for a in m[ex] if (a.lower() if sym != "BTC" and sym != "SOL" else a) not in seen)
            seen.update(a.lower() if sym not in ("BTC", "SOL") else a for a in lst)
            if lst:
                out[sym][ex] = lst
    return out


now = int(time.time())
cur = load(OUT)
if now - int(cur.get("t") or 0) >= 2 * 3600 - 300:
    rows, err = reserves()
    if rows:
        cur = {"t": now, "src": "DefiLlama CEX", "cex": rows}
        save(OUT, cur)
    print("rezerv borsa:", len(rows), "hata:", err)
else:
    print("rezerv taze, atlandı")

bk = load(BOOK)
if now - int(bk.get("t") or 0) >= 24 * 3600 - 600:
    b = address_book()
    n = sum(len(v) for m in b.values() for v in m.values())
    if n >= 50:
        save(BOOK, {"t": now, "book": b})
    print("adres defteri:", n)
else:
    print("adres defteri taze, atlandı")
