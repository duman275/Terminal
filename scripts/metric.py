#!/usr/bin/env python3
"""Metric (metric.xyz) protokol özeti → data/metric.json
Kaynak: Metric'in herkese açık API'si (https://api.metric.xyz/public/v1, anahtarsız, CORS açık).
Tüm havuzlar (Ethereum, BNB, Robinhood) taranır: TVL, 24s/7g/30g/tüm hacim, ücret, swap sayısı,
zincir ve kademe (yeşil/sarı/kırmızı) dağılımı, en büyük havuzlar ve günlük geçmiş."""
import json, os, time, urllib.request
from datetime import datetime, timezone

API = "https://api.metric.xyz/public/v1"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "metric.json")


def get(url):
    for i in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (portfoy-asistani)", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as e:
            err = e; time.sleep(3 + 5 * i)
    raise err


def f(x):
    try:
        return float(x or 0)
    except Exception:
        return 0.0


def main():
    chains = [c["chainId"] for c in get(API + "/chains").get("chains", [])]
    pools, off = [], 0
    while off is not None and len(pools) < 5000:
        d = get(f"{API}/evm/metadata?chainIds={','.join(map(str, chains))}&include24h=true&sortBy=tvl&count=500&offset={off}")
        pools += d.get("data", []); off = d.get("nextOffset")
        time.sleep(1)
    tot = {"tvl": 0, "vol24": 0, "vol7": 0, "vol30": 0, "volAll": 0, "fees24": 0, "swaps24": 0, "lpEvents24": 0, "pools": len(pools)}
    by_chain, by_tier, slim = {}, {}, []
    for p in pools:
        a = p.get("analytics24h") or {}; vw = p.get("volumeByWindow") or {}
        row = {"tvl": f(p.get("tvlFiat")), "vol24": f(a.get("volumeFiat")), "vol7": f(vw.get("7d")), "vol30": f(vw.get("30d")), "volAll": f(vw.get("all")),
               "fees24": f(a.get("feesFiat")), "swaps24": int(a.get("swapTxCount") or 0), "lpEvents24": int(a.get("liquidityEventCount") or 0)}
        for k, v in row.items():
            tot[k] += v
        ch = p.get("chain"); tier = (p.get("classificationSummary") or {}).get("tierQualification") or "unclassified"
        c = by_chain.setdefault(ch, {"tvl": 0, "vol24": 0, "vol7": 0, "volAll": 0, "pools": 0})
        c["tvl"] += row["tvl"]; c["vol24"] += row["vol24"]; c["vol7"] += row["vol7"]; c["volAll"] += row["volAll"]; c["pools"] += 1
        t = by_tier.setdefault(tier, {"pools": 0, "tvl": 0, "vol24": 0}); t["pools"] += 1; t["tvl"] += row["tvl"]; t["vol24"] += row["vol24"]
        mk = ((p.get("markoutByWindow") or {}).get("7d") or {}).get("byHorizon", {}).get("5m", {})
        slim.append({"pair": p.get("pair"), "chain": ch, "chainId": {"ethereum": 1, "BSC": 56, "Robinhood": 4663}.get(ch), "pool": p.get("poolAddress"), "s0": p.get("token0Symbol"), "s1": p.get("token1Symbol"), "d0": p.get("token0Decimals"), "d1": p.get("token1Decimals"),
                     "admin": p.get("adminUsername"), "tier": tier, "apr7": p.get("aprBps7d"), "pnlApr7": p.get("tradingPnlAprBps7d"), "mk7": mk.get("aprBps"),
                     "created": p.get("createdTimestamp"), "status": p.get("priceProviderStatus"), **{k: round(v, 2) for k, v in row.items()}})
    now = datetime.now(timezone.utc)
    prev = {}
    try:
        prev = json.load(open(OUT))
    except Exception:
        pass
    hist = [h for h in prev.get("history", []) if h.get("d") != now.strftime("%Y-%m-%d")]
    hist.append({"d": now.strftime("%Y-%m-%d"), **{k: round(v) for k, v in tot.items()}})
    top = sorted(slim, key=lambda r: -r["vol24"])[:120]
    big = sorted(slim, key=lambda r: -r["tvl"])[:60]
    keep = {r["pool"]: r for r in top + big}
    out = {"updated": now.isoformat(timespec="seconds"), "chains": chains, "total": {k: round(v, 2) for k, v in tot.items()},
           "byChain": by_chain, "byTier": by_tier, "pools": list(keep.values()), "poolAddrs": {str(r["chainId"]): [] for r in slim},
           "history": hist[-400:]}
    for r in slim:  # cüzdan sorgusu için tüm havuz adresleri (zincir başına)
        out["poolAddrs"].setdefault(str(r["chainId"]), []).append(r["pool"].lower())
    with open(OUT, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    return {"pools": len(pools), "tvl": round(tot["tvl"]), "vol24": round(tot["vol24"]), "volAll": round(tot["volAll"])}


if __name__ == "__main__":
    print(main())
