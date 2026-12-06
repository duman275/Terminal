#!/usr/bin/env python3
"""Quantico günlük veri betiği.

Tarayıcının doğrudan erişemediği (CORS) veya ağır olan verileri toplar ve
data/markets.json dosyasına yazar:
  - ABD ve BIST hisseleri, endeksler, makro (Yahoo Finance)
  - Varlıklar arası korelasyonlar (BTC, ETH, S&P 500, Nasdaq, BIST100-USD, altın, DXY)
  - Perp DEX ve CEX karşılaştırması (DefiLlama ücret/OI, CoinGecko hacim/OI/FDV)
  - TGE sonrası token performansı (perp DEX tokenları)
  - Zincir üstü BTC/ETH metrikleri (CoinMetrics community API)
  - BTC döngü analojisi ve mevsimsellik (ara seçim yılları dahil)

Yalnızca Python standart kütüphanesi kullanır:  python3 scripts/daily_update.py
"""
import json, math, os, statistics, sys, time, urllib.request, urllib.error
from datetime import datetime, timezone, timedelta, date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "markets.json")
WATCH = os.path.join(ROOT, "data", "watchlist.json")
UA = {"User-Agent": "Mozilla/5.0 (portfoy-asistani)", "Accept": "application/json"}
LOG = []


def log(*a):
    msg = " ".join(str(x) for x in a)
    LOG.append(msg)
    print(msg, file=sys.stderr)


def get(url, tries=3, pause=0):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=60) as r:
                data = json.loads(r.read().decode("utf-8"))
            if pause:
                time.sleep(pause)
            return data
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(20 * (i + 1))
                continue
            log("HTTP", e.code, url[:120])
            return None
        except Exception as e:  # noqa
            log("ERR", type(e).__name__, url[:120])
            time.sleep(3)
    return None


def pct(a, b):
    return None if not a or not b else (a / b - 1) * 100


def r2(x, n=2):
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else round(x, n)


# ---------------------------------------------------------------- Yahoo
US = ["^GSPC", "^IXIC", "^VIX", "^TNX", "DX-Y.NYB", "GC=F", "CL=F",
      "NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "TSLA", "AVGO",
      "COIN", "MSTR", "HOOD", "IBIT", "ETHA", "CRCL"]
BIST = ["XU100.IS", "XU030.IS", "XBANK.IS", "USDTRY=X", "THYAO.IS", "ASELS.IS", "GARAN.IS",
        "AKBNK.IS", "YKBNK.IS", "ISCTR.IS", "BIMAS.IS", "KCHOL.IS", "SAHOL.IS", "TUPRS.IS",
        "EREGL.IS", "SISE.IS", "FROTO.IS", "PGSUS.IS", "TCELL.IS", "ASTOR.IS", "KONTR.IS"]
CRYPTO_Y = ["BTC-USD", "ETH-USD", "SOL-USD"]
NAMES = {"^GSPC": "S&P 500", "^IXIC": "Nasdaq", "^VIX": "VIX", "^TNX": "ABD 10Y faiz",
         "DX-Y.NYB": "Dolar endeksi (DXY)", "GC=F": "Altın", "CL=F": "Petrol (WTI)",
         "XU100.IS": "BIST 100", "XU030.IS": "BIST 30", "XBANK.IS": "BIST Banka", "USDTRY=X": "USD/TRY",
         "BTC-USD": "Bitcoin", "ETH-USD": "Ethereum", "SOL-USD": "Solana"}


def yahoo(sym, rng="2y"):
    for host in ("query1", "query2"):
        d = get(f"https://{host}.finance.yahoo.com/v8/finance/chart/{urllib.request.quote(sym)}?range={rng}&interval=1d")
        try:
            res = d["chart"]["result"][0]
            ts = res["timestamp"]
            cl = res["indicators"]["quote"][0]["close"]
            meta = res["meta"]
            series = [(datetime.fromtimestamp(t, timezone.utc).date().isoformat(), c) for t, c in zip(ts, cl) if c]
            return meta, series
        except Exception:
            continue
    return None, []


def summarize(sym, meta, s):
    if not s:
        return None
    last = meta.get("regularMarketPrice") or s[-1][1]
    closes = [c for _, c in s]
    d = {x: c for x, c in s}

    def back(days):
        target = (date.fromisoformat(s[-1][0]) - timedelta(days=days)).isoformat()
        prev = [c for x, c in s if x <= target]
        return prev[-1] if prev else None
    ytd_base = [c for x, c in s if x < f"{s[-1][0][:4]}-01-01"]
    return {
        "sym": sym, "name": NAMES.get(sym) or meta.get("shortName") or meta.get("longName") or sym,
        "ccy": meta.get("currency"), "last": r2(last, 4),
        "d1": r2(meta.get("regularMarketChangePercent") if meta.get("regularMarketChangePercent") is not None else pct(closes[-1], closes[-2] if len(closes) > 1 else None)),
        "w1": r2(pct(last, back(7))), "m1": r2(pct(last, back(30))), "m3": r2(pct(last, back(91))),
        "m6": r2(pct(last, back(182))), "y1": r2(pct(last, back(365))),
        "ytd": r2(pct(last, ytd_base[-1] if ytd_base else None)),
        "hi52": r2(meta.get("fiftyTwoWeekHigh"), 4), "lo52": r2(meta.get("fiftyTwoWeekLow"), 4),
        "spark": [r2(c, 4) for c in closes[-90:][::3]],
    }


def corr(a, b):
    n = len(a)
    if n < 20:
        return None
    ma, mb = sum(a) / n, sum(b) / n
    va = sum((x - ma) ** 2 for x in a)
    vb = sum((y - mb) ** 2 for y in b)
    if not va or not vb:
        return None
    return sum((x - ma) * (y - mb) for x, y in zip(a, b)) / math.sqrt(va * vb)


def returns_on_common(series_map, keys, window_days):
    # align on dates where all keys have a close (crypto trades 7/7, so align to stock days)
    sets = [set(series_map[k]) for k in keys]
    common = sorted(set.intersection(*sets))
    cutoff = (date.today() - timedelta(days=window_days)).isoformat()
    common = [d for d in common if d >= cutoff]
    rets = {k: [] for k in keys}
    for i in range(1, len(common)):
        for k in keys:
            p0, p1 = series_map[k][common[i - 1]], series_map[k][common[i]]
            rets[k].append(math.log(p1 / p0))
    return rets


def stocks_and_corr():
    extra = []
    try:
        extra = json.load(open(WATCH)).get("symbols", [])
    except Exception:
        pass
    out = {"us": [], "bist": [], "crypto": []}
    smap = {}
    for group, syms in (("us", US + [s for s in extra if not s.endswith(".IS")]),
                        ("bist", BIST + [s for s in extra if s.endswith(".IS")]),
                        ("crypto", CRYPTO_Y)):
        for sym in dict.fromkeys(syms):
            meta, s = yahoo(sym)
            sm = summarize(sym, meta or {}, s)
            if sm:
                out[group].append(sm)
                smap[sym] = dict(s)
            time.sleep(0.4)
    # BIST 100 in USD
    if "XU100.IS" in smap and "USDTRY=X" in smap:
        smap["XU100-USD"] = {d: v / smap["USDTRY=X"][d] for d, v in smap["XU100.IS"].items() if d in smap["USDTRY=X"]}
    keys = [k for k in ["BTC-USD", "ETH-USD", "^GSPC", "^IXIC", "XU100-USD", "XU100.IS", "GC=F", "DX-Y.NYB", "MSTR", "COIN"] if k in smap]
    label = {"BTC-USD": "BTC", "ETH-USD": "ETH", "^GSPC": "S&P500", "^IXIC": "Nasdaq", "XU100-USD": "BIST100 ($)",
             "XU100.IS": "BIST100 (TL)", "GC=F": "Altın", "DX-Y.NYB": "DXY", "MSTR": "MSTR", "COIN": "COIN"}
    corrs = {}
    for win in (90, 180, 365):
        rets = returns_on_common(smap, keys, win)
        corrs[str(win)] = {"keys": [label[k] for k in keys],
                           "m": [[r2(corr(rets[a], rets[b])) for b in keys] for a in keys],
                           "n": len(next(iter(rets.values()))) if rets else 0}
    # rolling 60d BTC correlations (weekly points, last 2y)
    roll = {}
    for other in ["^GSPC", "XU100-USD", "GC=F", "DX-Y.NYB"]:
        if other not in smap or "BTC-USD" not in smap:
            continue
        common = sorted(set(smap["BTC-USD"]) & set(smap[other]))
        pts = []
        for end in range(60, len(common), 5):
            w = common[end - 60:end + 1]
            a = [math.log(smap["BTC-USD"][w[i]] / smap["BTC-USD"][w[i - 1]]) for i in range(1, len(w))]
            b = [math.log(smap[other][w[i]] / smap[other][w[i - 1]]) for i in range(1, len(w))]
            pts.append([w[-1], r2(corr(a, b))])
        roll[label[other]] = pts
    return out, {"windows": corrs, "rolling60": roll}


# ---------------------------------------------------------------- CoinGecko / DefiLlama perps
PERPS = [
    # name, cg token id, cg derivatives exchange id, llama fee slugs, llama OI slugs, TGE date, status
    {"name": "Hyperliquid", "token": "hyperliquid", "ex": "hyperliquid", "fees": ["hyperliquid-perps"], "oi": ["hyperliquid-perps"], "tge": "2024-11-29"},
    {"name": "Aster", "token": "aster-2", "ex": "aster", "fees": ["aster-perps"], "oi": ["aster-perps"], "tge": "2025-09-17"},
    {"name": "Lighter", "token": "lighter", "ex": "lighter", "fees": ["lighter-perps", "lighter-robinhood-perps"], "oi": ["lighter-perps", "lighter-robinhood-perps"], "tge": None},
    {"name": "Backpack", "token": "backpack", "ex": "backpack-futures", "fees": [], "oi": [], "tge": None},
    {"name": "edgeX", "token": "edgex", "ex": "edgex", "fees": ["edgex-v2", "edgex-perps"], "oi": ["edgex-v2", "edgex-perps"], "tge": None},
    {"name": "GRVT", "token": "grvt", "ex": "grvt_futures", "fees": ["grvt-perps"], "oi": ["grvt-perps"], "tge": None},
    {"name": "Paradex", "token": "paradex", "ex": "paradex", "fees": ["paradex-perps"], "oi": ["paradex-perps"], "tge": None},
    {"name": "Variational", "token": None, "ex": "variational-omni", "fees": [], "oi": ["variational"], "tge": None},
    {"name": "Extended", "token": "extended-2", "ex": "extended", "fees": ["extended-perps"], "oi": ["extended-perps"], "tge": "2026-12-01"},
    {"name": "ApeX", "token": None, "ex": "apex-omni", "fees": [], "oi": [], "tge": None},
]
CEX = ["binance_futures", "okex_swap", "bybit", "bitget_futures", "gate_futures", "mxc_futures",
       "deribit", "coinbase_international_derivatives", "kumex", "kraken_futures"]
CG = "https://api.coingecko.com/api/v3"


def perps_and_cex():
    btc = get(f"{CG}/simple/price?ids=bitcoin&vs_currencies=usd", pause=2)
    btc_usd = (btc or {}).get("bitcoin", {}).get("usd")
    ex = get(f"{CG}/derivatives/exchanges?per_page=250", pause=3) or []
    exm = {e["id"]: e for e in ex}
    fees = get("https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true") or {}
    feem = {p.get("slug"): p for p in fees.get("protocols", [])}
    oi = get("https://api.llama.fi/overview/open-interest?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true") or {}
    oim = {p.get("slug"): p for p in oi.get("protocols", [])}
    tokens = [p["token"] for p in PERPS if p["token"]]
    mk = get(f"{CG}/coins/markets?vs_currency=usd&ids={','.join(tokens)}&price_change_percentage=7d,30d", pause=3) or []
    mkm = {m["id"]: m for m in mk}

    def s(m, slugs, key):
        vals = [m[x].get(key) for x in slugs if x in m and m[x].get(key) is not None]
        return sum(vals) if vals else None

    rows = []
    for p in PERPS:
        e = exm.get(p["ex"], {})
        t = mkm.get(p["token"]) if p["token"] else None
        vol = float(e["trade_volume_24h_btc"]) * btc_usd if e.get("trade_volume_24h_btc") and btc_usd else None
        oiv = float(e["open_interest_btc"]) * btc_usd if e.get("open_interest_btc") and btc_usd else s(oim, p["oi"], "total24h")
        f30 = s(feem, p["fees"], "total30d")
        f1y = s(feem, p["fees"], "total1y")
        row = {
            "name": p["name"], "token": p["token"], "tge": bool(t),
            "symbol": (t or {}).get("symbol", "").upper() or None,
            "price": (t or {}).get("current_price"), "mcap": (t or {}).get("market_cap"),
            "fdv": (t or {}).get("fully_diluted_valuation"),
            "ath": (t or {}).get("ath"), "athDate": (t or {}).get("ath_date"), "atl": (t or {}).get("atl"),
            "chg7d": r2((t or {}).get("price_change_percentage_7d_in_currency")),
            "chg30d": r2((t or {}).get("price_change_percentage_30d_in_currency")),
            "vol24h": vol, "oi": oiv, "oiLlama": s(oim, p["oi"], "total24h"),
            "fees24h": s(feem, p["fees"], "total24h"), "fees30d": f30, "fees1y": f1y,
            "feesAnn": f30 * 12.17 if f30 else None, "pairs": e.get("number_of_perpetual_pairs"),
        }
        if row["fdv"]:
            row["fdvVol"] = r2(row["fdv"] / vol) if vol else None          # FDV / günlük hacim
            row["fdvOi"] = r2(row["fdv"] / oiv) if oiv else None
            row["fdvFees"] = r2(row["fdv"] / row["feesAnn"]) if row["feesAnn"] else None
        rows.append(row)
    cex = []
    for cid in CEX:
        e = exm.get(cid)
        if not e or not btc_usd:
            continue
        cex.append({"name": e["name"], "id": cid,
                    "vol24h": float(e["trade_volume_24h_btc"] or 0) * btc_usd,
                    "oi": float(e["open_interest_btc"] or 0) * btc_usd,
                    "pairs": e.get("number_of_perpetual_pairs")})
    dex_ids = {p["ex"] for p in PERPS}
    top = [{"name": e["name"], "id": e["id"], "dex": e["id"] in dex_ids,
            "vol24h": float(e["trade_volume_24h_btc"] or 0) * btc_usd, "oi": float(e["open_interest_btc"] or 0) * btc_usd}
           for e in ex[:30] if btc_usd]
    return rows, cex, top, mkm


def tge_performance(perps):
    out = []
    for p in perps:
        if not p["token"] or not p["tge"]:
            continue
        d = get(f"{CG}/coins/{p['token']}/market_chart?vs_currency=usd&days=365", pause=4)
        if not d or not d.get("prices"):
            continue
        pr = d["prices"]
        first_ts, first = pr[0]
        # if history shorter than 365d the first point is ~listing; otherwise mark as partial
        listed = datetime.fromtimestamp(first_ts / 1000, timezone.utc)
        full = (datetime.now(timezone.utc) - listed).days < 360

        def at(days):
            target = first_ts + days * 864e5
            c = [v for t, v in pr if t >= target]
            return c[0] if c else None
        out.append({"name": p["name"], "symbol": p["symbol"], "fromListing": full,
                    "start": listed.date().isoformat(), "p0": first,
                    "r7": r2(pct(at(7), first)), "r30": r2(pct(at(30), first)), "r90": r2(pct(at(90), first)),
                    "r180": r2(pct(at(180), first)), "now": r2(pct(pr[-1][1], first)),
                    "fdv": p["fdv"]})
    return out


# ---------------------------------------------------------------- CoinMetrics on-chain + cycles
CM = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"


def cm_series(asset, metrics, start="2010-07-01"):
    rows, url = [], f"{CM}?assets={asset}&metrics={','.join(metrics)}&frequency=1d&page_size=10000&start_time={start}"
    while url:
        d = get(url)
        if not d:
            break
        rows += d.get("data", [])
        url = d.get("next_page_url")
    return rows


def sma(a, n):
    out, s = [], 0.0
    for i, x in enumerate(a):
        s += x
        if i >= n:
            s -= a[i - n]
        out.append(s / n if i >= n - 1 else None)
    return out


HORIZONS = (14, 30, 90, 180, 365)


def quant(a, q):
    if not a:
        return None
    b = sorted(a); i = (len(b) - 1) * q; lo = int(i)
    return b[lo] + (b[min(lo + 1, len(b) - 1)] - b[lo]) * (i - lo)


def analog_stats(days, price, mvrv):
    """Bugünkü MVRV'ye benzer (±0.15) geçmiş günlerden ileri getiri dağılımı + koşulsuz taban oranlar."""
    L = len(price) - 1
    cur = mvrv[-1] if mvrv and mvrv[-1] else None
    dd_now = price[-1] / max(price) - 1
    out = {"asOf": days[-1], "mvrv": r2(cur, 3), "drawdown": r2(dd_now * 100), "horizons": {}}
    peak = 0
    dd = []
    for p_ in price:
        peak = max(peak, p_); dd.append(p_ / peak - 1)
    for h in HORIZONS:
        cond, base = [], []
        last_ep, eps = -999, 0
        for i in range(0, L - h):
            if days[i] < "2012-01-01":
                continue
            r = price[i + h] / price[i] - 1
            base.append(r)
            if cur and mvrv[i] and abs(mvrv[i] - cur) <= 0.15 and abs(dd[i] - dd_now) <= 0.2:
                cond.append(r)
                if i - last_ep > 60:
                    eps += 1
                last_ep = i
        def summ(a):
            if not a:
                return None
            return {"n": len(a), "pUp": r2(sum(1 for x in a if x > 0) / len(a) * 100, 1),
                    "pUp20": r2(sum(1 for x in a if x > 0.2) / len(a) * 100, 1), "pDn20": r2(sum(1 for x in a if x < -0.2) / len(a) * 100, 1),
                    "q10": r2(quant(a, .1) * 100, 1), "q25": r2(quant(a, .25) * 100, 1), "q50": r2(quant(a, .5) * 100, 1),
                    "q75": r2(quant(a, .75) * 100, 1), "q90": r2(quant(a, .9) * 100, 1)}
        out["horizons"][str(h)] = {"similar": summ(cond), "episodes": eps, "all": summ(base)}
    return out


def onchain_and_cycles():
    btc = cm_series("btc", ["PriceUSD", "CapMVRVCur", "CapMrktCurUSD", "SplyCur", "IssTotUSD", "HashRate", "AdrActCnt", "SplyExNtv"])
    if not btc:
        return None, None, None
    f = lambda r, k: float(r[k]) if r.get(k) not in (None, "") else None  # noqa
    days = [r["time"][:10] for r in btc]
    price = [f(r, "PriceUSD") for r in btc]
    # keep rows with price
    idx = [i for i, p in enumerate(price) if p]
    days = [days[i] for i in idx]
    btc = [btc[i] for i in idx]
    price = [price[i] for i in idx]
    mvrv = [f(r, "CapMVRVCur") for r in btc]
    mcap = [f(r, "CapMrktCurUSD") for r in btc]
    sply = [f(r, "SplyCur") for r in btc]
    iss = [f(r, "IssTotUSD") or 0 for r in btc]
    hr = [f(r, "HashRate") or 0 for r in btc]
    adr = [f(r, "AdrActCnt") for r in btc]
    exs = [f(r, "SplyExNtv") for r in btc]
    realcap = [m / v if m and v else None for m, v in zip(mcap, mvrv)]
    realpx = [rc / s if rc and s else None for rc, s in zip(realcap, sply)]
    # MVRV Z-score = (mcap - realcap) / stdev(mcap so far)
    vals = [m for m in mcap if m]
    sd = statistics.pstdev(vals) if vals else None
    z_last = (mcap[-1] - realcap[-1]) / sd if sd and realcap[-1] else None
    ma200 = sma(price, 200)
    ma1400 = sma(price, 1400)          # 200 haftalık SMA
    ma111 = sma(price, 111)
    ma350x2 = [x * 2 if x else None for x in sma(price, 350)]
    puell = [i / m if m else None for i, m in zip(iss, sma(iss, 365))]
    hr30, hr60 = sma(hr, 30), sma(hr, 60)
    L = len(price) - 1

    def ago(arr, d):
        return arr[L - d] if L - d >= 0 else None
    exs_valid = [x for x in exs if x]
    onchain = {
        "asOf": days[-1], "price": price[-1],
        "mvrv": r2(mvrv[-1], 3), "mvrvZ": r2(z_last, 2), "realizedPrice": r2(realpx[-1], 0),
        "priceToRealized": r2(price[-1] / realpx[-1], 3) if realpx[-1] else None,
        "sma200d": r2(ma200[-1], 0), "mayer": r2(price[-1] / ma200[-1], 3) if ma200[-1] else None,
        "sma200w": r2(ma1400[-1], 0), "priceTo200w": r2(price[-1] / ma1400[-1], 3) if ma1400[-1] else None,
        "piCycle": {"ma111": r2(ma111[-1], 0), "ma350x2": r2(ma350x2[-1], 0),
                    "gapPct": r2(pct(ma111[-1], ma350x2[-1]))},
        "puell": r2(puell[-1], 3),
        "hashRibbon": {"ma30": r2(hr30[-1], 0), "ma60": r2(hr60[-1], 0),
                       "state": ("Madenci teslimiyeti (30g < 60g)" if hr30[-1] and hr60[-1] and hr30[-1] < hr60[-1] else "Toparlanma / normal")},
        "activeAddr": r2(adr[-1], 0), "activeAddr30dChg": r2(pct(sum(adr[-30:]) / 30, sum(adr[-60:-30]) / 30)) if all(adr[-60:]) else None,
        "exchangeSupply": r2(exs_valid[-1], 0) if exs_valid else None,
        "exchangeSupply30dChg": r2(pct(exs[-1], ago(exs, 30))) if exs[-1] and ago(exs, 30) else None,
        "drawdownFromAth": r2(pct(price[-1], max(price))), "ath": r2(max(price), 0),
        "athDate": days[price.index(max(price))],
    }
    # weekly series for charts (last ~8 years)
    wk = []
    for i in range(len(days) - 1, -1, -7):
        if days[i] < "2017-01-01":
            break
        wk.append([days[i], r2(price[i], 0), r2(realpx[i], 0), r2(ma1400[i], 0) if ma1400[i] else None, r2(mvrv[i], 3), r2(ma200[i], 0) if ma200[i] else None])
    onchain["weekly"] = list(reversed(wk))
    onchain["weeklyCols"] = ["date", "price", "realized", "sma200w", "mvrv", "sma200d"]

    # ---- cycle analog: top -> bottom
    def window_max(a, b):
        sel = [(price[i], days[i], i) for i in range(len(days)) if a <= days[i] <= b]
        return max(sel) if sel else None
    tops_win = [("2013-10-01", "2014-01-31"), ("2017-10-01", "2018-01-31"), ("2021-09-01", "2021-12-31"), ("2024-12-01", days[-1])]
    halvings = ["2012-11-28", "2016-07-09", "2020-05-11", "2024-04-20", "2028-04-15"]
    cycles = []
    for k, (a, b) in enumerate(tops_win):
        t = window_max(a, b)
        if not t:
            continue
        tp, td, ti = t
        after = [(price[i], days[i], i) for i in range(ti, min(len(days), ti + 600))]
        bp, bd, bi = min(after)
        prev_low = None
        cycles.append({
            "top": td, "topPrice": r2(tp, 0), "bottom": bd, "bottomPrice": r2(bp, 0),
            "daysTopToBottom": (date.fromisoformat(bd) - date.fromisoformat(td)).days,
            "drawdown": r2(pct(bp, tp)), "halving": halvings[k],
            "daysHalvingToTop": (date.fromisoformat(td) - date.fromisoformat(halvings[k])).days,
            "current": k == len(tops_win) - 1,
        })
    cur = cycles[-1] if cycles else None
    proj = None
    if cur:
        past = [c for c in cycles if not c["current"]]
        dd = [c["drawdown"] for c in past]
        dtb = [c["daysTopToBottom"] for c in past]
        # diminishing drawdowns: extrapolate linear trend of drawdowns
        trend = dd[-1] + (dd[-1] - dd[0]) / max(1, len(dd) - 1) if len(dd) > 1 else dd[-1]
        top_d = date.fromisoformat(cur["top"])
        proj = {
            "daysSinceTop": (date.fromisoformat(days[-1]) - top_d).days,
            "drawdownNow": r2(pct(price[-1], cur["topPrice"])),
            "lowSoFar": cur["bottomPrice"], "lowSoFarDate": cur["bottom"],
            "bottomWindow": [(top_d + timedelta(days=min(dtb))).isoformat(), (top_d + timedelta(days=max(dtb))).isoformat()],
            "bottomPriceRange": [r2(cur["topPrice"] * (1 + min(dd + [trend]) / 100), 0), r2(cur["topPrice"] * (1 + max(dd + [trend]) / 100), 0)],
            "trendDrawdown": r2(trend), "pastDrawdowns": dd, "pastDaysTopToBottom": dtb,
        }
    # ---- seasonality: monthly returns per year; midterm (US) years flagged
    month_close = {}
    for d_, p_ in zip(days, price):
        month_close[d_[:7]] = p_
    months = sorted(month_close)
    monthly = {}
    for i in range(1, len(months)):
        y, m = months[i][:4], int(months[i][5:7])
        monthly.setdefault(y, [None] * 12)[m - 1] = r2(pct(month_close[months[i]], month_close[months[i - 1]]), 1)
    quarters = {}
    for y, arr in monthly.items():
        q = []
        for qi in range(4):
            ms = arr[qi * 3:qi * 3 + 3]
            if any(x is None for x in ms):
                q.append(None)
            else:
                g = 1
                for x in ms:
                    g *= 1 + x / 100
                q.append(r2((g - 1) * 100, 1))
        quarters[y] = q
    midterm = [y for y in monthly if int(y) % 4 == 2]
    season = {"monthly": monthly, "quarters": quarters, "midtermYears": midterm,
              "midtermQ4": {y: quarters[y][3] for y in midterm if y in quarters},
              "q1AfterMidterm": {str(int(y) + 1): quarters.get(str(int(y) + 1), [None])[0] for y in midterm}}

    analogs = {"BTC": analog_stats(days, price, mvrv)}
    eth = cm_series("eth", ["PriceUSD", "CapMVRVCur"], start="2016-03-01")
    if eth:
        onchain["eth"] = {"price": r2(float(eth[-1]["PriceUSD"]), 2),
                          "mvrv": r2(float(eth[-1]["CapMVRVCur"]), 3) if eth[-1].get("CapMVRVCur") else None}
        ed = [r["time"][:10] for r in eth if r.get("PriceUSD")]
        ep = [float(r["PriceUSD"]) for r in eth if r.get("PriceUSD")]
        em = [float(r["CapMVRVCur"]) if r.get("CapMVRVCur") else None for r in eth if r.get("PriceUSD")]
        analogs["ETH"] = analog_stats(ed, ep, em)
    # ara seçim yılı Kasım ortasından ileri getiriler (BTC)
    mid = {}
    for y in ("2014", "2018", "2022"):
        try:
            i0 = days.index(f"{y}-11-21")
            mid[y] = {str(h): r2(pct(price[i0 + h], price[i0])) for h in (30, 90, 180, 365) if i0 + h < len(price)}
        except ValueError:
            pass
    analogs["BTC"]["midtermNov21"] = mid
    return onchain, {"cycles": cycles, "projection": proj, "analogs": analogs}, season


# ---------------------------------------------------------------- Deribit options snapshot
def norm_cdf(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def deribit(cur):
    opts = get(f"https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency={cur}&kind=option")
    futs = get(f"https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency={cur}&kind=future")
    if not opts:
        return None
    by = {}
    for o in opts["result"]:
        _, exp, k, cp = o["instrument_name"].split("-")
        e = by.setdefault(exp, {"F": o.get("underlying_price"), "rows": {}})
        r = e["rows"].setdefault(float(k), {})
        r[cp] = {"iv": o.get("mark_iv"), "oi": o.get("open_interest") or 0}
    now = datetime.now(timezone.utc)
    out = []
    for exp, e in by.items():
        ed = datetime.strptime(exp, "%d%b%y").replace(hour=8, tzinfo=timezone.utc)
        T = (ed - now).total_seconds() / (365 * 864e2)
        if T <= 0:
            continue
        F = e["F"]
        ks = sorted(e["rows"])
        atm = min(ks, key=lambda k: abs(k - F))
        ivs = [v["iv"] for v in e["rows"][atm].values() if v.get("iv")]
        iv = sum(ivs) / len(ivs) / 100 if ivs else None
        coi = sum(r.get("C", {}).get("oi", 0) for r in e["rows"].values())
        poi = sum(r.get("P", {}).get("oi", 0) for r in e["rows"].values())
        # max pain
        def pain(S):
            return sum(r.get("C", {}).get("oi", 0) * max(0, S - k) + r.get("P", {}).get("oi", 0) * max(0, k - S) for k, r in e["rows"].items())
        mp = min(ks, key=pain) if ks else None
        def iv_at(m, cp):
            k = min(ks, key=lambda x: abs(x - F * m))
            v = e["rows"][k].get(cp, {}).get("iv")
            return v
        rec = {"exp": exp, "date": ed.date().isoformat(), "T": round(T, 4), "F": r2(F, 2), "atmIV": r2(iv * 100 if iv else None, 1),
               "callOI": r2(coi, 1), "putOI": r2(poi, 1), "pcRatio": r2(poi / coi if coi else None, 2), "maxPain": mp,
               "skew90_110": r2((iv_at(0.9, "P") or 0) - (iv_at(1.1, "C") or 0), 1)}
        if iv:
            sd = iv * math.sqrt(T)
            rec["p"] = {str(q): r2(F * math.exp(-0.5 * sd * sd + z * sd), 0) for q, z in ((10, -1.2816), (25, -0.6745), (50, 0), (75, 0.6745), (90, 1.2816))}
        out.append(rec)
    out.sort(key=lambda r: r["T"])
    fut = []
    for f in (futs or {}).get("result", []):
        fut.append({"name": f["instrument_name"], "mark": f.get("mark_price"), "oi": f.get("open_interest"), "basis": None})
    return {"expiries": out, "futures": fut}


# ---------------------------------------------------------------- Metric (metric.xyz) DEX
MLB = "https://metric-lb-gilt.vercel.app"


def metric():
    out = {}
    st = get("https://metricscan.org/api/stats")
    if st and st.get("ok"):
        out["protocol"] = {"tvl": (st.get("tvl") or {}).get("v"), "vol24h": (st.get("vol24h") or {}).get("v"),
                           "allTimeVolume": (st.get("allTime") or {}).get("v"), "pools": (st.get("metric") or {}).get("pools"),
                           "chains": st.get("chains"), "asOf": st.get("updatedAt"), "src": "metricscan.org"}
    an = get(f"{MLB}/analytics.json")
    if an:
        sc = {}
        for k, v in (an.get("scopes") or {}).items():
            sc[k] = {w: {x: wv.get(x) for x in ("totalWallets", "totalVolumeUsd", "swapCount", "top1SharePct", "top10SharePct", "cutoffUsd", "medianVolumeUsd")}
                     for w, wv in (v.get("windows") or {}).items()}
        lq = (an.get("liquidity") or {}).get("scopes", {}).get("0", {})
        out["leaderboard"] = {
            "asOf": an.get("asOf"), "generatedAt": an.get("generatedAt"), "base": MLB, "scopes": sc,
            "chains": an.get("chains"), "walletCounts": (an.get("walletLookup") or {}).get("walletCounts"),
            "files": (an.get("walletLookup") or {}).get("files"),
            "fields": ["rank", "volumeUsd", "swaps", "transactions", "activeDays", "pools", "poolsCreated", "firstSeen", "lastActive", "pricedSwaps", "volume24hUsd"],
            "lp": {k: lq.get(k) for k in ("totalLPWallets", "activeLPWallets", "knownActiveLiquidityUsd", "knownLifetimeDepositsUsd")},
        }
    return out


# ---------------------------------------------------------------- Hyperliquid kazanan balinalar
def hl_post(body):
    req = urllib.request.Request("https://api.hyperliquid.xyz/info", data=json.dumps(body).encode(), headers={**UA, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.loads(r.read().decode())


def hl_whales(top_n=40):
    lb = get("https://stats-data.hyperliquid.xyz/Mainnet/leaderboard")
    if not lb:
        return None
    rows = []
    for r in lb.get("leaderboardRows", []):
        w = {k: v for k, v in r.get("windowPerformances", [])}
        try:
            av = float(r["accountValue"]); pm = float(w["month"]["pnl"]); pa = float(w["allTime"]["pnl"]); pw = float(w["week"]["pnl"])
            vm = float(w["month"]["vlm"])
        except Exception:
            continue
        # kazanan balina: hesap ≥ 1 Mn $, tüm zamanlar ve son ay kârda, piyasa yapıcı benzeri aşırı hacimliler hariç
        if av >= 1e6 and pa > 0 and pm > 0 and vm < av * 400:
            rows.append({"addr": r["ethAddress"], "name": r.get("displayName"), "av": av, "pnlMonth": pm, "pnlWeek": pw, "pnlAll": pa,
                         "roiMonth": float(w["month"]["roi"]) * 100, "volMonth": vm})
    rows.sort(key=lambda x: -x["pnlMonth"])
    sel = rows[:top_n]
    agg = {}
    for t in sel:
        try:
            st = hl_post({"type": "clearinghouseState", "user": t["addr"]})
        except Exception:
            continue
        pos = []
        for ap in st.get("assetPositions", []):
            p_ = ap.get("position", {}); sz = float(p_.get("szi") or 0)
            if not sz:
                continue
            ntl = float(p_.get("positionValue") or 0); coin = p_.get("coin")
            pos.append({"coin": coin, "size": sz, "ntl": r2(ntl, 0), "entry": float(p_.get("entryPx") or 0), "upnl": r2(float(p_.get("unrealizedPnl") or 0), 0),
                        "lev": (p_.get("leverage") or {}).get("value"), "liq": float(p_["liquidationPx"]) if p_.get("liquidationPx") else None})
            a = agg.setdefault(coin, {"coin": coin, "longUsd": 0, "shortUsd": 0, "nLong": 0, "nShort": 0, "eL": 0, "eS": 0})
            if sz > 0:
                a["longUsd"] += ntl; a["nLong"] += 1; a["eL"] += float(p_.get("entryPx") or 0) * ntl
            else:
                a["shortUsd"] += ntl; a["nShort"] += 1; a["eS"] += float(p_.get("entryPx") or 0) * ntl
        t["positions"] = sorted(pos, key=lambda x: -x["ntl"])[:12]
        t["exposure"] = r2(sum(x["ntl"] for x in pos), 0)
        time.sleep(0.15)
    out = []
    for a in agg.values():
        out.append({"coin": a["coin"], "longUsd": r2(a["longUsd"], 0), "shortUsd": r2(a["shortUsd"], 0), "nLong": a["nLong"], "nShort": a["nShort"],
                    "netUsd": r2(a["longUsd"] - a["shortUsd"], 0), "avgEntryLong": r2(a["eL"] / a["longUsd"], 6) if a["longUsd"] else None,
                    "avgEntryShort": r2(a["eS"] / a["shortUsd"], 6) if a["shortUsd"] else None})
    out.sort(key=lambda x: -(x["longUsd"] + x["shortUsd"]))
    for t in sel:
        t["pnlMonth"] = r2(t["pnlMonth"], 0); t["pnlWeek"] = r2(t["pnlWeek"], 0); t["pnlAll"] = r2(t["pnlAll"], 0); t["av"] = r2(t["av"], 0); t["roiMonth"] = r2(t["roiMonth"], 1)
    return {"asOf": datetime.now(timezone.utc).isoformat(timespec="seconds"), "universe": len(rows),
            "criteria": "Hesap değeri ≥ 1 Mn $, tüm zamanlar ve son 30 gün kârda; son 30 gün kârına göre ilk %d" % top_n,
            "traders": sel, "agg": out[:40]}


CAT_SNAPSHOT = {
    "tge": [("cat", "decentralized-perpetuals", 50), ("ids", "hyperliquid,aster-2,lighter,edgex,backpack,paradex,grvt,extended-2,apex-token-2,avantis,drift-protocol,dydx-chain", 0)],
    "platform": [("ids", "pump-fun,virtual-protocol,pons,stonk-3", 0), ("cat", "launchpad", 40)],
    "pumpfun": [("cat", "pump-fun", 50)], "virtuals": [("cat", "virtuals-protocol-ecosystem", 50)], "pons": [("cat", "pons-launchpad", 50)],
    "rhmeme": [("cat", "robinhood-chain-meme", 50)], "rhstocks": [("cat", "robinhood-chain-stocks-ecosystem", 50)], "rheco": [("cat", "robinhood-ecosystem", 50)],
    "stonk": [("ids", "stonk-3,anonymous-cat,nullmask", 0), ("cat", "stonk-ecosystem", 50)],
}


def cat_snapshot():
    """Canlı sekmedeki ek kategorilerin günlük yedeği (tarayıcı CoinGecko'ya erişemezse bu gösterilir)."""
    out = {}
    for key, parts in CAT_SNAPSHOT.items():
        seen, rows = set(), []
        for kind, val, n in parts:
            q = f"category={val}&per_page={n}" if kind == "cat" else f"ids={val}"
            d = get(f"{CG}/coins/markets?vs_currency=usd&order=market_cap_desc&price_change_percentage=1h,24h,7d&page=1&{q}", pause=3) or []
            for c in d:
                if c["id"] in seen:
                    continue
                seen.add(c["id"])
                rows.append({"id": c["id"], "sym": c["symbol"].upper(), "name": c["name"], "img": c.get("image"), "mcap": c.get("market_cap"), "rank": c.get("market_cap_rank"),
                             "vol": c.get("total_volume"), "price": c.get("current_price"), "c1h": r2(c.get("price_change_percentage_1h_in_currency")),
                             "c24": r2(c.get("price_change_percentage_24h_in_currency")), "c7d": r2(c.get("price_change_percentage_7d_in_currency")),
                             "ath": c.get("ath"), "athChg": r2(c.get("ath_change_percentage"))})
        rows.sort(key=lambda x: -(x["mcap"] or 0))
        out[key] = rows
    return out


REV_PROJECTS = [
    # ad, CoinGecko token, DefiLlama slug'ları (toplanır), not
    ("Hyperliquid", "hyperliquid", ["hyperliquid-perps", "hyperliquid-spot-orderbook", "hyperliquid-l1", "hyperliquid-outcomes"], "Assistance Fund ile HYPE geri alımı"),
    ("pump.fun", "pump-fun", ["pump.fun", "pumpswap", "pump.fun-mobile-app", "pump.fun-perps"], "Gelirle PUMP geri alımı"),
    ("Lighter", "lighter", ["lighter-perps", "lighter-spot", "lighter-robinhood-perps"], "LIT geri alımı"),
    ("Aster", "aster-2", ["aster-perps", "aster-spot"], "ASTER geri alım ve yakım"),
    ("Uniswap", "uniswap", ["uniswap-v2", "uniswap-v3", "uniswap-v4"], "Ücret anahtarı (fee switch) ile UNI yakımı"),
    ("Venice (VVV)", "venice-token", ["venice"], "VVV geri alım ve yakım"),
    ("Meteora (MET)", "meteora", ["meteora-dlmm", "meteora-damm-v1", "meteora-damm-v2", "meteora-dynamic-bonding-curve"], ""),
    ("Derive (DRV)", "derive", ["derive-v3-options", "derive-v3-perps", "derive-v3-spot"], ""),
    ("Pons", "pons", ["pons-v1", "pons-v2"], ""),
    ("Stonk.fun (STONK)", "stonk-3", ["stonkfun"], ""),
    ("Grass", "grass", [], "DefiLlama'da gelir verisi yok"),
]


def revenue():
    """Ücret, protokol geliri ve token sahiplerine giden gelir (geri alım / yakım / dağıtım): 24s, 7g, 30g, 1y."""
    kinds = {"fees": "dailyFees", "rev": "dailyRevenue", "hold": "dailyHoldersRevenue"}
    data = {}
    for k, dt in kinds.items():
        d = get(f"https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType={dt}") or {}
        data[k] = {p.get("slug"): p for p in d.get("protocols", [])}
    mk = get(f"{CG}/coins/markets?vs_currency=usd&ids={','.join(p[1] for p in REV_PROJECTS)}&price_change_percentage=30d", pause=3) or []
    mkm = {m["id"]: m for m in mk}
    rows = []
    for name, tok, slugs, note in REV_PROJECTS:
        r = {"name": name, "token": tok, "note": note, "slugs": slugs}
        m = mkm.get(tok, {})
        r.update({"symbol": (m.get("symbol") or "").upper(), "price": m.get("current_price"), "mcap": m.get("market_cap"), "fdv": m.get("fully_diluted_valuation"),
                  "chg30d": r2(m.get("price_change_percentage_30d_in_currency"))})
        for k in kinds:
            for per, fld in (("d1", "total24h"), ("d7", "total7d"), ("d30", "total30d"), ("y1", "total1y")):
                vals = [data[k][s_].get(fld) for s_ in slugs if s_ in data[k] and data[k][s_].get(fld) is not None]
                r[f"{k}_{per}"] = r2(sum(vals), 0) if vals else None
        ann = lambda v: v * 365 / 30 if v else None  # noqa
        r["holdAnn"] = r2(ann(r.get("hold_d30")), 0); r["revAnn"] = r2(ann(r.get("rev_d30")), 0)
        r["buybackYield"] = r2(r["holdAnn"] / r["mcap"] * 100, 2) if r["holdAnn"] and r.get("mcap") else None
        r["ps"] = r2(r["mcap"] / r["revAnn"], 1) if r["revAnn"] and r.get("mcap") else None
        r["fdvRev"] = r2(r["fdv"] / r["revAnn"], 1) if r["revAnn"] and r.get("fdv") else None
        rows.append(r)
    rows.sort(key=lambda x: -(x.get("rev_d30") or 0))
    return {"asOf": datetime.now(timezone.utc).isoformat(timespec="seconds"), "rows": rows,
            "note": "Gelir: protokolün elde ettiği; geri alım/yakım: token sahiplerine giden gelir (DefiLlama 'holders revenue')."}


def cg_sentiment():
    out = {}
    for cid in ("bitcoin", "ethereum", "solana", "hyperliquid", "dogecoin", "pepe"):
        d = get(f"{CG}/coins/{cid}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false", pause=3)
        if d:
            out[cid] = {"up": d.get("sentiment_votes_up_percentage"), "down": d.get("sentiment_votes_down_percentage"), "watchers": d.get("watchlist_portfolio_users")}
    return out


# ---------------------------------------------------------------- main
def main():
    started = datetime.now(timezone.utc)
    out = {"updated": started.isoformat(timespec="seconds"), "sources": [
        "Yahoo Finance", "CoinGecko", "DefiLlama", "CoinMetrics Community API"]}
    try:
        out["stocks"], out["correlations"] = stocks_and_corr()
    except Exception as e:  # noqa
        log("stocks failed", repr(e))
    try:
        perps, cex, top, _ = perps_and_cex()
        try:
            import risex  # data/risex.json + perp karşılaştırmasına RISEx satırı
            risex.main()
            rr = risex.perp_row()
            if rr:
                perps.append(rr)
        except Exception as e:  # noqa
            log("risex failed", repr(e))
        out["perps"], out["cex"], out["derivTop"] = perps, cex, top
        out["tgePerformance"] = tge_performance(perps)
    except Exception as e:  # noqa
        log("perps failed", repr(e))
    try:
        out["onchain"], out["cycle"], out["seasonality"] = onchain_and_cycles()
    except Exception as e:  # noqa
        log("onchain failed", repr(e))
    try:
        out["options"] = {c: deribit(c) for c in ("BTC", "ETH")}
    except Exception as e:  # noqa
        log("options failed", repr(e))
    try:
        out["whales"] = hl_whales()
    except Exception as e:  # noqa
        log("whales failed", repr(e))
    try:
        out["revenue"] = revenue()
    except Exception as e:  # noqa
        log("revenue failed", repr(e))
    try:
        out["catSnapshot"] = cat_snapshot()
    except Exception as e:  # noqa
        log("cat snapshot failed", repr(e))
    try:
        out["cgSentiment"] = cg_sentiment()
    except Exception as e:  # noqa
        log("cg sentiment failed", repr(e))
    try:
        out["metric"] = metric()
    except Exception as e:  # noqa
        log("metric failed", repr(e))
    # Ana piyasa verisi hazır: yavaş ek modüller (BIST, likidasyon, zincir, P/FCF…) zaman aşımına uğrasa bile markets.json kaybolmasın
    write_markets(out, started)
    try:
        import spx  # data/spx.json (SPX6900 tutucular, elmas eller, borsa akışı, Murad cüzdanları)
        spx.main()
    except Exception as e:  # noqa
        log("spx failed", repr(e))
    try:
        import bist  # data/bist.json (BIST şirket finansalları, İş Yatırım)
        bist.main()
    except Exception as e:  # noqa
        log("bist failed", repr(e))
    for mod in ("hype", "var", "metric"):  # data/hype.json, data/var.json, data/metric.json (Hyperliquid, Variational, Metric sekmeleri)
        try:
            __import__(mod).main()
        except Exception as e:  # noqa
            log(mod + " failed", repr(e))
    try:
        import pro_metrics  # data/pro.json (Glassnode / CryptoQuant / Cowen tarzı metrikler)
        pro_metrics.main()
    except Exception as e:  # noqa
        log("pro metrics failed", repr(e))
    try:
        import chains  # data/chains.json (BTC/ETH/SOL/HYPE zincir metrikleri)
        chains.main()
    except Exception as e:  # noqa
        log("chains failed", repr(e))
    try:
        import pfcf  # data/pfcf.json (token P/FCFt, bugün ve 90 gün önce)
        pfcf.main()
    except Exception as e:  # noqa
        log("pfcf failed", repr(e))
    try:
        import efe_wallet  # data/efe_wallet.json (Efe Bulduk canlı cüzdanı)
        efe_wallet.main()
    except Exception as e:  # noqa
        log("efe wallet failed", repr(e))
    try:
        import llama_map  # data/llama_map.json (arama ekranı için CoinGecko → DefiLlama eşlemesi)
        llama_map.main()
    except Exception as e:  # noqa
        log("llama map failed", repr(e))
    try:
        import derive  # data/derive.json (Derive opsiyon piyasası)
        derive.main()
    except Exception as e:  # noqa
        log("derive failed", repr(e))
    write_markets(out, started)


def write_markets(out, started):
    out["log"] = LOG[-30:]
    # keep previous sections if this run failed to fetch them
    try:
        prev = json.load(open(OUT))
        for k, v in prev.items():
            if out.get(k) in (None, [], {}):
                out[k] = v
    except Exception:
        pass
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    tmp = OUT + ".tmp"
    with open(tmp, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, OUT)
    log("wrote", OUT, os.path.getsize(OUT), "bytes in", (datetime.now(timezone.utc) - started).seconds, "s")


if __name__ == "__main__":
    main()
