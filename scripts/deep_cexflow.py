#!/usr/bin/env python3
"""Borsa rezervleri ve borsa adres defteri → data/cexflow.json, data/cexbook.json
(derin iş akışı saatte bir; deep_*.py olarak kendiliğinden çalışır).

- Rezervler: DefiLlama'nın herkese açık borsa (CEX) takibi (api.llama.fi/protocol/<borsa>): borsa başına
  BTC / ETH (sarılı dahil) / SOL / HYPE / VAR / stabil para miktarı, son 31 günün günlük serisi + en yeni ölçüm.
  Büyük dosyalar olduğu için en fazla 2 saatte bir yenilenir.
- Adres defteri (tarayıcıdaki canlı blok akışı için): DefiLlama-Adapters deposundaki herkese açık borsa
  adresleri (JS dosyaları METİN olarak okunur, çalıştırılmaz) + Binance PoR + Bybit PoR (ulaşılabilirse; Tron adresleri dahil)
  + birkaç bilinen büyük borsa cüzdanı. Günde bir yenilenir; hata olursa eski defter korunur.
Kişisel veri yok: yalnızca borsaların herkese açık cüzdanları. Log'a yalnızca sayı ve hata türü yazılır."""
import gc, json, os, re, time, urllib.request

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
OUT, BOOK = os.path.join(D, "cexflow.json"), os.path.join(D, "cexbook.json")
UA = {"User-Agent": "Mozilla/5.0 (cybernetic)", "Accept": "*/*"}
RAW = "https://raw.githubusercontent.com/DefiLlama/DefiLlama-Adapters/main/"

# Yalnızca tier-1 borsalar. DefiLlama kimliği → görünen ad (Coinbase ve Kraken DefiLlama'da veri vermiyor:
# onların rezervi izlenen cüzdanlardan, tarayıcıda)
TIER = ["Binance", "Coinbase", "OKX", "Kraken", "Bybit", "Robinhood", "Hyperliquid", "Upbit"]
# Hyperliquid: borsadaki USDC = Hyperliquid Bridge (Arbitrum köprüsü + HyperCore yerel USDC), DefiLlama "hyperliquid-bridge"
CEX = [("binance-cex", "Binance"), ("okx", "OKX"), ("bybit", "Bybit"), ("robinhood", "Robinhood"), ("hyperliquid-bridge", "Hyperliquid")]
# Etherscan etiketlerinin açık kopyası (github.com/brianleect/etherscan-labels): tier-1 borsaların ETH cüzdanları
LABELS = "https://raw.githubusercontent.com/brianleect/etherscan-labels/main/data/etherscan/combined/combinedAccountLabels.json"
# Önemli kurum / kişi cüzdanları (herkese açık, haberlerde ve kurumların kendi açıklamalarında geçen; 2026-12-08'de bakiyeleri kontrol edildi).
# d = kısa açıklama. Satoshi ayrıca data/satoshi.json'dan.
ENT = {
    "BTC": [
        {"n": "Tether (BTC rezervi)", "a": ["bc1qjasf9z3h7w3jspkhtgatgpyvvzgpa2wwd2lr0eh5tx44reyn2k7sfc27a4"], "d": "USDT ihraççısının BTC rezervi (Tether CEO'su doğruladı)"},
        {"n": "ABD Hükümeti (Bitfinex hack)", "a": ["bc1qazcm763858nkj2dj986etajv6wquslv8uxwczt"], "d": "2022'de el konulan Bitfinex hack BTC'leri"},
        {"n": "ABD Hükümeti (Silk Road)", "a": ["bc1qa5wkgaew2dkv56kfvj49j0av5nml45x9ek9hz6"], "d": "2020'de el konulan 69.370 BTC"},
        {"n": "Mt.Gox hack (1Feex)", "a": ["1FeexV6bAHb8ybZjqQMjJrcCrHGW9sb6uF"], "d": "2011 Mt.Gox hırsızlığı; 79.957 BTC, hiç hareket etmedi"},
    ],
    "ETH": [
        {"n": "Ethereum stake (Beacon)", "a": ["0x00000000219ab540356cBB839Cbe05303d7705Fa"], "d": "Stake'e yatırılan ETH; buraya giriş = yeni stake"},
        {"n": "Arbitrum köprüsü", "a": ["0x8315177aB297bA92A06054cE80a67Ed4DBd7ed3a"], "d": "Arbitrum'a köprülenen ETH"},
        {"n": "Ethereum Vakfı", "a": ["0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe"], "d": "Ethereum Foundation; satışları piyasada izlenir"},
        {"n": "Jump Trading", "a": ["0xf584F8728B874a6a5c7A8d4d387C9aae9172D621"], "d": "Piyasa yapıcı (Etherscan etiketi)"},
        {"n": "FalconX", "a": ["0x1157A2076b9bB22a85CC2C162f20fAB3898F4101"], "d": "Kurumsal aracı (Etherscan etiketi)"},
        {"n": "Vitalik Buterin", "a": ["0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"], "d": "vitalik.eth"},
    ],
    "SOL": [],
    "HYPE": [
        {"n": "Hyper Foundation (dolaşım dışı)", "a": ["0x43e9abea1910387c4292bca4b94de81462f8a251"], "d": "Hyperliquid'in dolaşım dışı saydığı HYPE (gelecek dağıtım)"},
        {"n": "Destek Fonu (Assistance Fund)", "a": ["0xfefefefefefefefefefefefefefefefefefefefe"], "d": "Borsa ücretleriyle piyasadan HYPE geri alır"},
    ],
    "VAR": [],
    # USDT + USDC (Ethereum): ihraççı cüzdanları (Etherscan etiketi). Buradan çıkış = piyasaya yeni stabil para
    "USD": [
        {"n": "Tether Hazinesi", "a": ["0x5754284f345afc66a98fbB0a0Afe71e0F007B949"], "d": "Yeni basılan USDT önce buraya gelir, sonra borsalara/kurumlara dağıtılır"},
        {"n": "Circle", "a": ["0x55FE002aefF02F77364de339a1292923A15844B8"], "d": "USDC ihraççısı (Etherscan etiketi)"},
        # Tron: USDT sözleşmesinin (TR7NH…) owner() adresi; Tron'da yeni USDT (Issue) bu adrese basılır (zincirden doğrulandı)
        {"n": "Tether Hazinesi (Tron)", "a": ["TBPxhVAsuzoFnKyXtc1o2UySEydPHgATto"], "d": "Tron USDT sözleşmesinin sahibi; Tron'da basılan USDT buraya gelir"},
    ],
}
TOK = {"BTC": ["BTC"], "ETH": ["ETH", "WETH"], "SOL": ["SOL"], "HYPE": ["HYPE"], "VAR": ["VAR"], "USD": ["USDT", "USDC", "USDT0", "FDUSD"]}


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
TRX = re.compile(r"^T[1-9A-HJ-NP-Za-km-z]{33}$")
CH = {"bitcoin": ("BTC", BTC), "ethereum": ("ETH", EVM), "solana": ("SOL", SOL), "hyperliquid": ("HYPE", EVM), "tron": ("TRX", TRX)}
# DefiLlama-Adapters cex/index.js içindeki borsa blokları (anahtar, görünen ad); "bitcoin: 'kraken'" → bitcoin-book listesi
SRC = [("kraken", "Kraken"), ("robinhood", "Robinhood")]
FILES = [("OKX", "projects/okex/index.js")]   # borsanın kendi adaptör dosyası (tüm zincirler, Tron dahil)
BTCBOOK = {"Binance": "binance", "Bybit": "bybit", "Kraken": "kraken", "Robinhood": "robinhood"}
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
    "Robinhood": {"ETH": ["0x40B38765696e3d5d8d9d834D8AaD4bB6e418E489"],
                  "BTC": ["bc1ql49ydapnjafl5t2cp9zqpjwe6pdgmxy98859v2"]},   # Robinhood doğruladı (CryptoSlate)
}


def etherscan_labels(book):
    d = get(LABELS, timeout=90)
    rx = re.compile(r"^(Binance|Coinbase|OKX|OKEx|Bybit|Kraken|Robinhood|Upbit)(\s+\d+|:\s*(Hot|Cold) Wallet.*|\s+(Hot|Cold) Wallet.*|\s+Prime.*)?$", re.I)
    n = 0
    for a, v in d.items():
        m = rx.match((v.get("name") or "").strip())
        if not m or not EVM.match(a):
            continue
        ex = "OKX" if m.group(1).lower() == "okex" else next(t for t in TIER if t.lower() == m.group(1).lower())
        book.setdefault("ETH", {}).setdefault(ex, set()).add(a)
        n += 1
    return n


def btc_top(book):
    """Tier-1 borsaların BTC adreslerinden bakiyesi ≥ 1 BTC olanlar (borsa başına en büyük 20) → tarayıcı bunları canlı sorar."""
    out, t0 = {}, time.time()
    for ex, lst in (book.get("BTC") or {}).items():
        bal = []
        for a in lst:
            if time.time() - t0 > 300:   # en çok 5 dk
                break
            try:
                c = get("https://mempool.space/api/address/" + a, timeout=20)["chain_stats"]
                v = (c["funded_txo_sum"] - c["spent_txo_sum"]) / 1e8
                if v >= 1:
                    bal.append([a, round(v, 2)])
            except Exception:
                pass
            time.sleep(0.15)
        bal.sort(key=lambda x: -x[1])
        if bal:
            out[ex] = bal[:20]
    return out


TRC_USDT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"


def trx_top(book):
    """Tier-1 borsaların Tron adreslerinden USDT bakiyesi ≥ 100 Bin $ olanlar (borsa başına en büyük 10; TronGrid, en çok 4 dk)."""
    out, t0 = {}, time.time()
    for ex, lst in (book.get("TRX") or {}).items():
        bal = []
        for a in lst:
            if time.time() - t0 > 240:
                break
            try:
                d = (get("https://api.trongrid.io/v1/accounts/" + a, timeout=20).get("data") or [{}])[0]
                v = sum(int(x.get(TRC_USDT) or 0) for x in d.get("trc20") or []) / 1e6
                if v >= 1e5:
                    bal.append([a, round(v)])
            except Exception:
                pass
            time.sleep(0.35)
        bal.sort(key=lambda x: -x[1])
        if bal:
            out[ex] = bal[:10]
    return out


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


def chains(b, name, book):
    for ch, (sym, rx) in CH.items():
        got = set()
        for m in re.finditer(r"(?m)^\s{1,6}" + ch + r"\s*:", b):
            ref = re.match(r"\s*['\"](\w+)['\"]", b[m.end():])
            if ch == "bitcoin" and ref:   # bitcoin: "kraken" → bitcoin-book
                got |= set(btc_book(ref.group(1)))
                continue
            x = block(b, m.end())
            ow = re.search(r"owners\s*:", x)
            part = block(x, ow.end()) if ow else (x if x.lstrip().startswith("[") else "")
            got |= {a for a in re.findall(r"['\"]([^'\"]+)['\"]", part) if rx.match(a)}
            for r in re.findall(r"bitcoinAddressBook\.(\w+)", x):
                got |= set(btc_book(r))
        if got:
            book.setdefault(sym, {}).setdefault(name, set()).update(got)


def adapters(book):
    try:
        s = strip(get(RAW + "cex/index.js", raw=True).decode())
    except Exception as e:
        print("adres kaynağı hata:", type(e).__name__)
        return
    for key, name in SRC:
        m = re.search(r"['\"]" + key + r"['\"]\s*:\s*\{", s)
        if m:
            chains(block(s, m.end() - 1), name, book)
    for name, path in FILES:
        try:
            chains(strip(get(RAW + path, raw=True).decode()), name, book)
        except Exception as e:
            print("adres kaynağı hata:", type(e).__name__)
    for name, ref in BTCBOOK.items():
        book.setdefault("BTC", {}).setdefault(name, set()).update(btc_book(ref))


def binance_por(book):
    d = get("https://www.binance.com/bapi/apex/v1/public/apex/market/por/address", timeout=40)
    n = 0
    for x in d.get("data") or []:
        net, a = str(x.get("network") or "").upper(), str(x.get("address") or "")
        sym = {"BTC": "BTC", "ETH": "ETH", "SOL": "SOL", "TRX": "TRX", "TRON": "TRX"}.get(net)
        if sym and {"BTC": BTC, "ETH": EVM, "SOL": SOL, "TRX": TRX}[sym].match(a):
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
            if chain in ("TRX", "Tron"):
                sym = "TRX"
            if not sym:
                continue
            rx = {"BTC": BTC, "ETH": EVM, "SOL": SOL, "HYPE": EVM, "TRX": TRX}[sym]
            for a in p[3].split():
                if rx.match(a):
                    book.setdefault(sym, {}).setdefault("Bybit", set()).add(a)
                    n += 1
        if n:
            return n
    raise ValueError("csv yok")


def address_book():
    book = {}
    for ex, m in KNOWN.items():
        for sym, lst in m.items():
            book.setdefault(sym, {}).setdefault(ex, set()).update(lst)
    adapters(book)
    for fn in (binance_por, bybit_por, etherscan_labels):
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
            src = m[ex] if sym in ("BTC", "SOL", "TRX") else {x.lower() for x in m[ex]}   # EVM: büyük/küçük harf tekrarı olmasın
            lst = sorted(a for a in src if a not in seen)
            seen.update(lst)
            if lst and ex in TIER:
                out[sym][ex] = lst
    return out


now = int(time.time())
FORCE = os.environ.get("CF_FORCE") == "1"
cur = load(OUT)
if FORCE or now - int(cur.get("t") or 0) >= 2 * 3600 - 300:
    rows, err = reserves()
    if rows:
        cur = {"t": now, "src": "DefiLlama CEX", "cex": rows}
        save(OUT, cur)
    print("rezerv borsa:", len(rows), "hata:", err)
else:
    print("rezerv taze, atlandı")

bk = load(BOOK)
if bk.get("v") != 3 or now - int(bk.get("t") or 0) >= 24 * 3600 - 600:
    b = address_book()
    n = sum(len(v) for m in b.values() for v in m.values())
    if n >= 50:
        try:
            top = btc_top(b)
        except Exception as e:
            top = (bk.get("wal") or {}).get("BTC") or {}
            print("btc bakiye hata:", type(e).__name__)
        try:
            ttop = trx_top(b)
        except Exception as e:
            ttop = (bk.get("wal") or {}).get("TRX") or {}
            print("tron bakiye hata:", type(e).__name__)
        save(BOOK, {"v": 3, "t": now, "book": b, "wal": {"BTC": top, "TRX": ttop}, "ent": ENT, "tier": TIER})
    print("adres defteri:", n)
else:
    print("adres defteri taze, atlandı")
