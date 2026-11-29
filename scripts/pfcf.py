#!/usr/bin/env python3
"""Token P/FCFt (Valueverse tarzı): piyasa değeri ÷ token sahiplerine giden yıllık nakit akışı → data/pfcf.json

Token sahiplerine giden nakit akışı = DefiLlama "holders revenue" (geri alım, yakım, stake dağıtımı).
Bugün: son 30 günün akışı × 365/30 ve bugünkü piyasa değeri.
90 gün önce: 120–90 gün önceki 30 günün akışı × 365/30 ve 90 gün önceki piyasa değeri.
Oran düştüyse token "ucuzlamış" (fiyat akışa göre geriledi ya da akış büyüdü).
"""
import json, os, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "pfcf.json")
CG = "https://api.coingecko.com/api/v3"
# (görünen ad, CoinGecko kimliği, DefiLlama adresi)
TOKENS = [
    ("HYPE", "hyperliquid", "hyperliquid"), ("PUMP", "pump-fun", "pump"), ("LIT", "lighter", "lighter"), ("ASTER", "aster-2", "aster"),
    ("UNI", "uniswap", "uniswap"), ("VVV", "venice-token", "venice"), ("MET", "meteora", "meteora"), ("DRV", "derive", "derive"),
    ("PONS", "pons", "pons"), ("AERO", "aerodrome-finance", "aerodrome"), ("CAKE", "pancakeswap-token", "pancakeswap"),
    ("CRV", "curve-dao-token", "curve-finance"), ("SKY", "sky", "sky"), ("ETHFI", "ether-fi", "ether.fi"), ("LINK", "chainlink", "chainlink"),
    ("GEOD", "geodnet", "geodnet"), ("RAIL", "railgun", "railgun"), ("JUP", "jupiter-exchange-solana", "jupiter"), ("RAY", "raydium", "raydium"),
    ("GMX", "gmx", "gmx"), ("DYDX", "dydx-chain", "dydx"), ("ENA", "ethena", "ethena"), ("AAVE", "aave", "aave"),
    ("SYRUP", "syrup", "maple"), ("FLUID", "instadapp", "fluid"), ("MORPHO", "morpho", "morpho"), ("PENDLE", "pendle", "pendle"),
]


def get(url, pause=0.0, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "portfoy-asistani", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.load(r)
            time.sleep(pause)
            return d
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(20 * (i + 1)); continue
            if e.code in (400, 404):
                return None
            time.sleep(3)
        except Exception:  # noqa
            time.sleep(3)
    return None


def flow(slug):
    d = get(f"https://api.llama.fi/summary/fees/{slug}?dataType=dailyHoldersRevenue&excludeTotalDataChartBreakdown=true")
    ch = (d or {}).get("totalDataChart") or []
    return {int(t): float(v or 0) for t, v in ch}


def main():
    now = int(time.time()); day = 86400
    rows = []
    for sym, cg, slug in TOKENS:
        f = flow(slug)
        if not f:
            print("pfcf: akış yok", sym, file=sys.stderr); continue
        mc = get(f"{CG}/coins/{cg}/market_chart?vs_currency=usd&days=125&interval=daily", pause=2.5) or {}
        caps = [(int(t / 1000), v) for t, v in mc.get("market_caps", []) if v]
        if len(caps) < 95:
            print("pfcf: piyasa değeri yok", sym, file=sys.stderr); continue
        def cap_at(ts):
            return min(caps, key=lambda c: abs(c[0] - ts))[1]
        def ann(t_end):
            s = sum(v for t, v in f.items() if t_end - 30 * day < t <= t_end)
            return s * 365 / 30
        a_now, a_90 = ann(now), ann(now - 90 * day)
        c_now, c_90 = caps[-1][1], cap_at(now - 90 * day)
        r = {"sym": sym, "cg": cg, "slug": slug, "mcap": c_now, "mcap90": c_90, "flowAnn": a_now, "flowAnn90": a_90,
             "pf": c_now / a_now if a_now > 0 else None, "pf90": c_90 / a_90 if a_90 > 0 else None,
             "flowChg": (a_now / a_90 - 1) * 100 if a_90 > 0 else None, "capChg": (c_now / c_90 - 1) * 100 if c_90 else None}
        r["yield"] = 100 / r["pf"] if r["pf"] else None
        rows.append(r)
        print("pfcf", sym, r["pf"] and round(r["pf"], 1), r["pf90"] and round(r["pf90"], 1), file=sys.stderr)
    if not rows:
        return None
    out = {"asOf": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "rows": sorted(rows, key=lambda r: r["pf"] or 1e9),
           "note": "P/FCFt = piyasa değeri ÷ token sahiplerine giden yıllıklandırılmış akış (DefiLlama holders revenue: geri alım, yakım, dağıtım). Valueverse'in yöntemine benzer ama aynı değildir (Valueverse uygun arz ve kendi akış tanımını kullanır)."}
    with open(OUT, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    return out


if __name__ == "__main__":
    main()
