#!/usr/bin/env python3
"""Glassnode & CryptoQuant sekmesi için tarayıcının alamadığı veriler → data/gncq.json
- BGeometrics (ücretsiz, Glassnode tanımları): kısa/uzun vadeli maliyet (STH/LTH realized price), gerçek piyasa ortalaması,
  dengeli fiyat, CVDD, terminal fiyat, STH/LTH MVRV. Ücretsiz plan son 7 günü gecikmeli verir, IP başına saatte 10 / günde 15 istek:
  12 saatten yeniyse çekilmez, deep_onchain.py az önce çalıştıysa (2 sa) atlanır, kalan istek hakkı 2'ye inince durur.
- OKX Rubik (tarayıcıya CORS kapalı): BTC/ETH vadeli alıcı/satıcı hacmi (taker), long/short hesap oranı, günlük OI ve hacim. Her çalıştırmada.
- Coin Metrics topluluk API'si: BTC borsa girişi/çıkışı/bakiyesi, fiyat ve MVRV (gerçekleşmiş fiyat) günlük, 2 yıl. 6 saatte bir.
Kişisel veri yok; kayıtlara yalnızca sayılar ve hata türü yazılır."""
import json, os, time, urllib.request
from datetime import datetime, timezone

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "gncq.json")
ONC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "deep_onchain.json")
BG = "https://bitcoin-data.com/v1/"
BGM = {"sthRp": ("sth-realized-price", "sthRealizedPrice"), "lthRp": ("lth-realized-price", "lthRealizedPrice"),
       "tmm": ("true-market-mean", "trueMarketMean"), "bal": ("balanced-price", "balancedPrice"), "cvdd": ("cvdd", "cvdd"),
       "term": ("terminal-price", "terminalPrice"), "sthMvrv": ("sth-mvrv", "sthMvrv"), "lthMvrv": ("lth-mvrv", "lthMvrv")}
UA = {"User-Agent": "Mozilla/5.0 (portfoy-asistani)", "Accept": "application/json"}
now = time.time()


def get(url, hdr=False):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        d = json.load(r)
        return (d, r.headers) if hdr else d


def age(iso):
    try:
        return now - datetime.fromisoformat(iso).timestamp()
    except Exception:
        return 1e12


def bgeo(prev):
    old = prev.get("bg") or {}
    if age(old.get("updated", "")) < 12 * 3600:
        return old, "taze"
    try:
        o = json.load(open(ONC))
        oa = age(o.get("updated", ""))
        if oa < 2 * 3600 or oa > 9.5 * 3600:   # deep_onchain az önce çalıştı ya da bu işte (aynı IP, saatte 10 istek) çalışacak
            return old, "deep_onchain ile aynı saate denk geliyor"
    except Exception:
        pass
    out = {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "last": dict(old.get("last") or {}), "series": dict(old.get("series") or {})}
    cut = now - 2 * 365 * 86400; n = 0
    for k, (ep, fld) in BGM.items():
        try:
            d, h = get(BG + ep, True); n += 1
            rows = [(r["d"], float(r[fld])) for r in d if r.get(fld) not in (None, "")]
            if rows:
                out["last"][k] = {"v": rows[-1][1], "d": rows[-1][0]}
                s = [[a, round(b, 4)] for a, b in rows if datetime.fromisoformat(a).timestamp() >= cut]
                out["series"][k] = s[::2] + ([s[-1]] if s and s[::2][-1] != s[-1] else [])
            rem = int(h.get("X-RateLimit-Remaining-Hour") or 9)
            if rem <= 2 or int(h.get("X-RateLimit-Remaining-Day") or 9) <= 2:
                print("bgeo: istek hakkı azaldı, durdu", n); break
        except Exception as e:
            print("bgeo", k, "hata", type(e).__name__)
        time.sleep(2)
    if n == 0:
        return old, "hata"
    return out, f"{n} istek"


def okx():
    R = "https://www.okx.com/api/v5/rubik/stat/"; out = {}
    for c in ("BTC", "ETH"):
        o = {}
        try:
            o["taker"] = [[int(t), float(s), float(b)] for t, s, b in get(f"{R}taker-volume?ccy={c}&instType=CONTRACTS&period=1H")["data"][:72]][::-1]
        except Exception as e:
            print("okx taker", c, type(e).__name__)
        try:
            o["ls"] = [[int(t), float(v)] for t, v in get(f"{R}contracts/long-short-account-ratio?ccy={c}&period=1H")["data"][:72]][::-1]
        except Exception as e:
            print("okx ls", c, type(e).__name__)
        try:
            o["oi"] = [[int(t), float(a), float(v)] for t, a, v in get(f"{R}contracts/open-interest-volume?ccy={c}&period=1D")["data"][:60]][::-1]
        except Exception as e:
            print("okx oi", c, type(e).__name__)
        out[c] = o
        time.sleep(1)
    return out


def cm(prev):
    old = prev.get("cm") or {}
    if age(old.get("updated", "")) < 6 * 3600:
        return old
    try:
        u = ("https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=PriceUSD,CapMVRVCur,FlowInExNtv,FlowOutExNtv,SplyExNtv,SplyCur"
             f"&frequency=1d&start_time={datetime.fromtimestamp(now - 730 * 86400, timezone.utc).strftime('%Y-%m-%d')}&page_size=1000")
        rows = []
        while u:
            d = get(u); rows += d.get("data", []); u = d.get("next_page_url")
        f = lambda r, k: float(r[k]) if r.get(k) not in (None, "") else None
        s = [[r["time"][:10], f(r, "PriceUSD"), f(r, "CapMVRVCur"), f(r, "FlowInExNtv"), f(r, "FlowOutExNtv"), f(r, "SplyExNtv"), f(r, "SplyCur")] for r in rows]
        s = [[a] + [round(x, 4) if x is not None else None for x in b] for a, *b in s]
        return {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "cols": ["d", "price", "mvrv", "in", "out", "ex", "sply"], "rows": s}
    except Exception as e:
        print("coinmetrics", type(e).__name__)
        return old


def main():
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    bg, why = bgeo(prev)
    out = {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "bg": bg, "okx": okx() or prev.get("okx"), "cm": cm(prev)}
    for c in ("BTC", "ETH"):
        if not out["okx"].get(c) and (prev.get("okx") or {}).get(c):
            out["okx"][c] = prev["okx"][c]
    json.dump(out, open(OUT, "w"), separators=(",", ":"))
    print("gncq:", why, "· okx", sum(len(v) for v in out["okx"].values()), "· cm", len((out["cm"] or {}).get("rows", [])))


if __name__ == "__main__":
    main()
