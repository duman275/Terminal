#!/usr/bin/env python3
"""Glassnode, CryptoQuant ve Benjamin Cowen (Into The Cryptoverse) tarzı metrikler → data/pro.json

Bu platformların verisi ücretli API ister; burada aynı tanımlar açık verilerle hesaplanır:
CoinMetrics Community (BTC/ETH fiyat, MVRV, piyasa değeri, ihraç, ücret, borsa bakiyesi, 2010'dan beri),
DefiLlama (stablecoin arzı), Coinbase + OKX (Coinbase primi, fonlama, long/short), Deribit (fonlama),
CoinGecko (vadeli açık pozisyon, BTC dominansı).
"""
import json, math, os, sys, time, urllib.request
from datetime import datetime, timezone, date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "pro.json")
CM = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"
GENESIS = date(2009, 1, 3)


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "portfoy-asistani"}), timeout=90) as r:
                return json.load(r)
        except Exception as e:  # noqa
            if i == tries - 1:
                print("pro get hata", url[:90], e, file=sys.stderr)
            time.sleep(3 * (i + 1))
    return None


def cm(asset, metrics, start="2010-07-18"):
    rows, url = [], f"{CM}?assets={asset}&metrics={','.join(metrics)}&frequency=1d&start_time={start}&page_size=10000"
    while url:
        d = get(url) or {}
        rows += d.get("data", []); url = d.get("next_page_url")
    out = []
    for r in rows:
        out.append({"d": r["time"][:10], **{m: (float(r[m]) if r.get(m) not in (None, "") else None) for m in metrics}})
    return out


def sma(a, n, i):
    s = a[max(0, i - n + 1):i + 1]; return sum(s) / len(s)


def pctile(arr, v):
    arr = [x for x in arr if x is not None]
    return sum(1 for x in arr if x <= v) / len(arr) * 100 if arr else None


def linreg(X, Y):
    n = len(X); mx = sum(X) / n; my = sum(Y) / n
    b = sum((x - mx) * (y - my) for x, y in zip(X, Y)) / sum((x - mx) ** 2 for x in X)
    return my - b * mx, b


def realized(asset, start):
    """Gerçekleşmiş fiyat ailesi (Glassnode tanımlarıyla, CoinMetrics açık verisinden):
    gerçekleşmiş fiyat, ortalama fiyat (ortalama piyasa değeri ÷ arz), delta fiyat (gerçekleşmiş − ortalama değer ÷ arz),
    kısa vadeli tutucu maliyeti yaklaşımı (155 günlük hacim ağırlıklı ortalama fiyat), MVRV bantları, gerçekleşmiş değer akışı."""
    R = cm(asset, ["PriceUSD", "CapMVRVCur", "CapMrktCurUSD", "SplyCur", "volume_reported_spot_usd_1d"], start=start)
    R = [r for r in R if r["PriceUSD"] and r["CapMVRVCur"] and r["CapMrktCurUSD"] and r["SplyCur"]]
    n = len(R); px = [r["PriceUSD"] for r in R]; sp = [r["SplyCur"] for r in R]
    rc = [r["CapMrktCurUSD"] / r["CapMVRVCur"] for r in R]; rp = [c / s for c, s in zip(rc, sp)]
    cum = 0.0; avgp = []; dp = []
    for i, r in enumerate(R):
        cum += r["CapMrktCurUSD"]; avgc = cum / (i + 1); avgp.append(avgc / sp[i]); dp.append((rc[i] - avgc) / sp[i])
    vol = [r["volume_reported_spot_usd_1d"] or 0 for r in R]
    def vwap(i, k):
        a = max(0, i - k + 1); w = sum(vol[a:i + 1])
        return sum(px[j] * vol[j] for j in range(a, i + 1)) / w if w else sum(px[a:i + 1]) / (i + 1 - a)
    sth = [vwap(i, 155) for i in range(n)]
    chg = lambda arr, k: (arr[-1] / arr[-1 - k] - 1) * 100 if n > k and arr[-1 - k] else None  # noqa
    # tarihsel: fiyatın gerçekleşmiş fiyatın altında geçirdiği günler
    below = [i for i in range(n) if px[i] < rp[i]]
    streak = 0
    for i in range(n - 1, -1, -1):
        if px[i] < rp[i]:
            streak += 1
        else:
            break
    step = 7
    ser = [[R[i]["d"], round(px[i], 2), round(rp[i], 2), round(dp[i], 2), round(avgp[i], 2), round(sth[i], 2)] for i in range(0, n, step)]
    ser.append([R[-1]["d"], round(px[-1], 2), round(rp[-1], 2), round(dp[-1], 2), round(avgp[-1], 2), round(sth[-1], 2)])
    return {"price": px[-1], "realized": rp[-1], "avg": avgp[-1], "delta": dp[-1], "sth": sth[-1], "realizedCap": rc[-1],
            "rcChg30": chg(rc, 30), "rcChg90": chg(rc, 90), "rcChg365": chg(rc, 365), "rpChg30": chg(rp, 30), "rcFlow30": rc[-1] - rc[-31] if n > 31 else None,
            "mvrv": px[-1] / rp[-1], "toSth": px[-1] / sth[-1], "toDelta": px[-1] / dp[-1] if dp[-1] > 0 else None,
            "bands": {"x08": rp[-1] * 0.8, "x15": rp[-1] * 1.5, "x24": rp[-1] * 2.4, "x35": rp[-1] * 3.5},
            "belowDays": len(below), "belowPct": len(below) / n * 100, "belowStreak": streak, "since": R[0]["d"], "series": ser}


BG = "https://bitcoin-data.com/v1/"
BG_METRICS = {  # BGeometrics ücretsiz uç noktaları (son 4 yıl; bazıları 7 gün gecikmeli)
    "lth": ("lth-realized-price", "lthRealizedPrice"), "sth": ("sth-realized-price", "sthRealizedPrice"), "balanced": ("balanced-price", "balancedPrice"),
    "tmm": ("true-market-mean", "trueMarketMean"), "investor": ("investor-price", "investorPrice"), "cvdd": ("cvdd", "cvdd"),
    "terminal": ("terminal-price", "terminalPrice"), "realized": ("realized-price", "realizedPrice")}


def etf_btc():
    """ABD spot Bitcoin ETF'leri: günlük net akış (BTC) ve toplam tutulan BTC (BGeometrics, ücretsiz)."""
    f = get(BG + "etf-flow-btc"); time.sleep(1.5); t = get(BG + "etf-btc-total")
    flows = [[r["d"], round(float(r["etfFlow"]), 1)] for r in (f or []) if r.get("etfFlow") not in (None, "")]
    tot = [[r["d"], round(float(r["etfBtcTotal"]))] for r in (t or []) if r.get("etfBtcTotal") not in (None, "")]
    return {"flows": flows[-400:], "total": tot[-400:]}


def bgeometrics():
    """Glassnode düzeyindeki zincir üstü fiyat modelleri (BTC): uzun/kısa vadeli tutucu gerçekleşmiş fiyatı, dengeli fiyat,
    gerçek piyasa ortalaması, yatırımcı fiyatı, CVDD, terminal fiyat. Haftalık seri + son değer."""
    out = {"series": {}, "last": {}}
    for k, (ep, fld) in BG_METRICS.items():
        d = get(BG + ep)
        if not isinstance(d, list) or not d:
            continue
        rows = [(r["d"], float(r[fld])) for r in d if r.get(fld) not in (None, "")]
        if not rows:
            continue
        out["last"][k] = {"v": rows[-1][1], "d": rows[-1][0]}
        out["series"][k] = [[a, round(b, 2)] for a, b in rows[::7]] + [[rows[-1][0], round(rows[-1][1], 2)]]
        time.sleep(1.5)
    return out


def btc():
    R = cm("btc", ["PriceUSD", "CapMVRVCur", "CapMrktCurUSD", "IssTotUSD", "FeeTotNtv", "SplyExNtv", "SplyCur"])
    R = [r for r in R if r["PriceUSD"]]
    px = [r["PriceUSD"] for r in R]; n = len(px); days = [(date.fromisoformat(r["d"]) - GENESIS).days for r in R]
    mc = [r["CapMrktCurUSD"] for r in R]; mv = [r["CapMVRVCur"] for r in R]
    rc = [m / v if m and v else None for m, v in zip(mc, mv)]
    # ---- Glassnode tarzı
    nupl = [1 - 1 / v if v else None for v in mv]
    # MVRV Z: (piyasa değeri − gerçekleşmiş değer) ÷ piyasa değerinin tüm zaman standart sapması
    mcs = [m for m in mc if m]; mean = sum(mcs) / len(mcs); std = (sum((m - mean) ** 2 for m in mcs) / len(mcs)) ** 0.5
    mvz = [(m - r) / std if m and r else None for m, r in zip(mc, rc)]
    # Thermocap: madencilere ödenen toplam (ihraç + ücret) birikimli
    th, cum = [], 0.0
    for r, p in zip(R, px):
        cum += (r["IssTotUSD"] or 0) + (r["FeeTotNtv"] or 0) * p; th.append(cum)
    thm = [m / t if m and t else None for m, t in zip(mc, th)]
    rp = rc[-1] / R[-1]["SplyCur"] if rc[-1] and R[-1]["SplyCur"] else None
    rc30 = (rc[-1] / rc[-31] - 1) * 100 if rc[-1] and rc[-31] else None
    rc_flow30 = rc[-1] - rc[-31] if rc[-1] and rc[-31] else None
    # ---- Benjamin Cowen / ITC tarzı
    # Logaritmik regresyon: log10(fiyat) = a + b·log10(gün); "adil değer" tüm veriye, bantlar artıkların uç yüzdelikleriyle
    X = [math.log10(d) for d in days]; Y = [math.log10(p) for p in px]
    a, b = linreg(X, Y)
    fair = lambda d: 10 ** (a + b * math.log10(d))  # noqa
    # Döngü tepeleri ve dipleri (yarılanmalar arası pencereler) üzerinden ayrı regresyonlar: azalan getirili tepe ve dip bantları
    # bilinen döngü tepeleri ve dipleri (±15 gün içinde en yüksek / en düşük kapanış)
    def near(dstr, fn):
        idx = [k for k, r in enumerate(R) if abs((date.fromisoformat(r["d"]) - date.fromisoformat(dstr)).days) <= 15]
        return fn(idx, key=lambda k: px[k]) if idx else None
    peaks = [x for x in (near(d_, max) for d_ in ("2011-06-08", "2013-12-04", "2017-12-16", "2021-11-08", "2025-10-06")) if x is not None]
    troughs = [x for x in (near(d_, min) for d_ in ("2011-11-18", "2015-01-14", "2018-12-15", "2022-11-21")) if x is not None]
    pa, pb = linreg([X[i] for i in peaks], [Y[i] for i in peaks]) if len(peaks) >= 3 else (a, b)
    ta, tb = linreg([X[i] for i in troughs], [Y[i] for i in troughs]) if len(troughs) >= 3 else (a, b)
    up_at = lambda x: pa + pb * x  # noqa
    lo_at = lambda x: ta + tb * x  # noqa
    # Risk metriği (0–1): ln(fiyat / 400 günlük ortalama), azalan getirilere göre zamanla büyütülüp tüm geçmişe göre ölçeklenir
    raw = [(math.log(px[i]) - math.log(sma(px, 400, i))) * (days[i] ** 0.395) if i >= 399 else None for i in range(n)]
    rv = [x for x in raw if x is not None]; rmin, rmax = min(rv), max(rv)
    risk = [(x - rmin) / (rmax - rmin) if x is not None else None for x in raw]
    # Boğa piyasası destek bandı: 20 haftalık SMA ve 21 haftalık EMA (haftalık kapanışlardan)
    wk = px[::-1][::7][::-1]
    sma20 = sum(wk[-20:]) / 20; ema = wk[0]; k = 2 / 22
    for v in wk[1:]:
        ema = v * k + ema * (1 - k)
    sma50w = sum(wk[-50:]) / 50; sma200w = sum(wk[-200:]) / 200
    ytd = next((px[i] for i, r in enumerate(R) if r["d"] >= f"{R[-1]['d'][:4]}-01-01"), None)
    step = 7
    series = [[R[i]["d"], round(px[i], 2), round(fair(days[i]), 2), round(10 ** lo_at(X[i]), 2), round(10 ** up_at(X[i]), 2),
               round(risk[i], 3) if risk[i] is not None else None, round(nupl[i], 3) if nupl[i] is not None else None, round(mvz[i], 2) if mvz[i] is not None else None]
              for i in range(0, n, step)] + [[R[-1]["d"], round(px[-1], 2), round(fair(days[-1]), 2), round(10 ** lo_at(X[-1]), 2), round(10 ** up_at(X[-1]), 2),
                                                round(risk[-1], 3), round(nupl[-1], 3), round(mvz[-1], 2)]]
    fut = [(date.fromordinal(date.today().toordinal() + dd)).isoformat() for dd in (90, 180, 365, 730)]
    ex = R[-1]["SplyExNtv"]; ex30 = R[-31]["SplyExNtv"] if n > 31 else None
    k14 = next(i for i, r in enumerate(R) if r["d"] >= "2014-01-01")
    return {
        "price": px[-1], "date": R[-1]["d"],
        "glassnode": {"nupl": nupl[-1], "nuplPct": pctile(nupl[k14:], nupl[-1]), "mvrv": mv[-1], "mvrvZ": mvz[-1], "mvrvZPct": pctile(mvz[k14:], mvz[-1]),
                      "realizedCap": rc[-1], "realizedPrice": rp, "rcChg30": rc30, "rcFlow30": rc_flow30, "thermocap": th[-1], "thermoMult": thm[-1], "thermoPct": pctile(thm[k14:], thm[-1]),
                      "bands": {"r08": rp * 0.8 if rp else None, "r1": rp, "r24": rp * 2.4 if rp else None, "r35": rp * 3.5 if rp else None}},
        "cowen": {"risk": risk[-1], "fair": fair(days[-1]), "lower": 10 ** lo_at(X[-1]), "upper": 10 ** up_at(X[-1]), "peaks": [[R[i]["d"], round(px[i])] for i in peaks], "troughs": [[R[i]["d"], round(px[i])] for i in troughs],
                  "fromFair": (px[-1] / fair(days[-1]) - 1) * 100, "fairFuture": [[f, round(fair((date.fromisoformat(f) - GENESIS).days)), round(10 ** lo_at(math.log10((date.fromisoformat(f) - GENESIS).days))), round(10 ** up_at(math.log10((date.fromisoformat(f) - GENESIS).days)))] for f in fut],
                  "bmsbSma20": sma20, "bmsbEma21": ema, "aboveBmsb": px[-1] > max(sma20, ema), "sma50w": sma50w, "sma200w": sma200w,
                  "ytd": (px[-1] / ytd - 1) * 100 if ytd else None, "regA": a, "regB": b},
        "exch": {"reserve": ex, "reserveChg30": (ex / ex30 - 1) * 100 if ex and ex30 else None},
        "series": series,
    }


def eth():
    R = cm("eth", ["PriceUSD", "CapMVRVCur"], start="2016-01-01")
    R = [r for r in R if r["PriceUSD"]]
    px = [r["PriceUSD"] for r in R]; mv = [r["CapMVRVCur"] for r in R]
    nupl = [1 - 1 / v if v else None for v in mv]
    raw = [(math.log(px[i]) - math.log(sma(px, 400, i))) for i in range(399, len(px))]
    rmin, rmax = min(raw), max(raw)
    return {"price": px[-1], "nupl": nupl[-1], "nuplPct": pctile(nupl, nupl[-1]), "mvrv": mv[-1], "risk": (raw[-1] - rmin) / (rmax - rmin)}


def cryptoquant(b):
    out = {}
    cb = get("https://api.exchange.coinbase.com/products/BTC-USD/ticker") or {}
    okx = ((get("https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT") or {}).get("data") or [{}])[0]
    usdt = ((get("https://www.okx.com/api/v5/market/ticker?instId=USDT-USD") or {}).get("data") or [{}])[0]
    try:
        out["coinbasePremium"] = (float(cb["price"]) / (float(okx["last"]) * float(usdt.get("last") or 1)) - 1) * 100
    except Exception:  # noqa
        out["coinbasePremium"] = None
    fr = ((get("https://www.okx.com/api/v5/public/funding-rate?instId=BTC-USDT-SWAP") or {}).get("data") or [{}])[0]
    out["fundingOkx"] = float(fr["fundingRate"]) * 3 * 365 * 100 if fr.get("fundingRate") else None
    dr = (get("https://www.deribit.com/api/v2/public/ticker?instrument_name=BTC-PERPETUAL") or {}).get("result") or {}
    out["fundingDeribit"] = dr.get("funding_8h") * 3 * 365 * 100 if dr.get("funding_8h") is not None else None
    ls = (get("https://www.okx.com/api/v5/rubik/stat/contracts/long-short-account-ratio?ccy=BTC&period=1D") or {}).get("data") or []
    out["longShort"] = float(ls[0][1]) if ls else None; out["longShort7"] = float(ls[7][1]) if len(ls) > 7 else None
    der = get("https://api.coingecko.com/api/v3/derivatives") or []
    oi = sum(float(x.get("open_interest") or 0) for x in der if x.get("index_id") == "BTC" and x.get("contract_type") == "perpetual")
    out["oi"] = oi or None
    res_usd = b["exch"]["reserve"] * b["price"] if b["exch"].get("reserve") else None
    out["leverage"] = oi / res_usd if oi and res_usd else None
    out["reserve"] = b["exch"]["reserve"]; out["reserveChg30"] = b["exch"]["reserveChg30"]
    st = get("https://stablecoins.llama.fi/stablecoincharts/all") or []
    stv = [(int(x["date"]), sum((x.get("totalCirculatingUSD") or {}).values())) for x in st]
    btcmc = b["price"] * 20.1e6
    if stv:
        out["stablecoins"] = stv[-1][1]; out["stableChg30"] = (stv[-1][1] / stv[-31][1] - 1) * 100 if len(stv) > 31 else None
        out["ssr"] = btcmc / stv[-1][1]
        # SSR geçmişi: CoinMetrics fiyatıyla günlere eşle
        ser = {r[0]: r[1] for r in b["series"]}
        hist = []
        for t, v in stv:
            d = time.strftime("%Y-%m-%d", time.gmtime(t))
            if d in ser and v:
                hist.append(ser[d] * 19.5e6 / v)
        out["ssrPct"] = pctile(hist, out["ssr"]) if hist else None
    gl = (get("https://api.coingecko.com/api/v3/global") or {}).get("data") or {}
    out["dominance"] = (gl.get("market_cap_percentage") or {}).get("btc")
    out["totalMcap"] = (gl.get("total_market_cap") or {}).get("usd")
    return out


def liqoi():
    """Likidasyon ısı haritası için OKX açık pozisyon geçmişi (tarayıcıdan CORS engelli) → data/liqoi.json"""
    out = {}
    for a in ("BTC", "ETH", "SOL", "HYPE"):
        out[a] = {}
        for bar, need in (("4H", 300), ("1D", 600)):
            rows, after = [], ""
            while len(rows) < need:
                try:
                    d = get(f"https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history?instId={a}-USDT-SWAP&period={bar}&limit=100" + (f"&end={int(after) - 1}" if after else ""))
                except Exception:
                    break
                r = (d or {}).get("data") or []
                if not r:
                    break
                rows += r; after = r[-1][0]; time.sleep(0.5)
                if len(r) < 100:
                    break
            seen = {}
            for x in rows:
                seen[int(x[0])] = round(float(x[3]))
            out[a][bar] = sorted(seen.items())
    out["updated"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "liqoi.json"), "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    return {a: {b: len(v) for b, v in out[a].items()} for a in ("BTC", "ETH", "SOL", "HYPE")}


def main():
    try:
        print("liqoi", liqoi())
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import liqagg
        print("liqagg", liqagg.main())
    except Exception as e:
        print("liqoi hata", e)
    try:
        b = btc()
    except Exception as e:  # noqa
        print("pro btc hata", repr(e), file=sys.stderr); return None
    out = {"asOf": datetime.now(timezone.utc).isoformat(timespec="seconds"), "btc": b}
    try:
        out["eth"] = eth()
    except Exception as e:  # noqa
        print("pro eth hata", repr(e), file=sys.stderr)
    try:
        out["cq"] = cryptoquant(b)
    except Exception as e:  # noqa
        print("pro cq hata", repr(e), file=sys.stderr)
    try:
        out["bgeo"] = bgeometrics()
    except Exception as e:  # noqa
        print("pro bgeo hata", repr(e), file=sys.stderr)
    try:
        time.sleep(1.5); out["etf"] = etf_btc()
    except Exception as e:
        print("etf hata", e)
    for k, st in (("btc", "2010-07-18"), ("eth", "2016-01-01")):
        try:
            out.setdefault("realized", {})[k] = realized(k, st)
        except Exception as e:  # noqa
            print("pro realized hata", k, repr(e), file=sys.stderr)
    if out.get("eth") and b.get("price"):
        out["eth"]["ethbtc"] = out["eth"]["price"] / b["price"]
    with open(OUT, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print("pro ok", os.path.getsize(OUT), file=sys.stderr)
    return out


if __name__ == "__main__":
    main()
