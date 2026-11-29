#!/usr/bin/env python3
"""BTC zincir üstü döngü göstergeleri (BGeometrics ücretsiz uç noktaları) → data/deep_onchain.json
SOPR (genel/STH/LTH), NUPL, MVRV Z, Puell, Reserve Risk, RHODL, kârdaki arz %, CDD, liveliness, hash ribbons, NVTS.
Ücretsiz planın saatlik istek sınırı için dosya 10 saatten yeniyse yeniden çekilmez (derin iş akışı saatte bir çalışır)."""
import json, os, time, urllib.request
from datetime import datetime, timezone

BG = "https://bitcoin-data.com/v1/"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "deep_onchain.json")
M = {  # anahtar: (uç nokta, alan, kısa ad)
    "mvrvz": ("mvrv-zscore", "mvrvZscore"), "nupl": ("nupl", "nupl"), "sopr": ("sopr", "sopr"), "sthSopr": ("sth-sopr", "sthSopr"), "lthSopr": ("lth-sopr", "lthSopr"),
    "puell": ("puell-multiple", "puellMultiple"), "rr": ("reserve-risk", "reserveRisk"), "rhodl": ("rhodl-ratio", "rhodlRatio"), "cdd": ("cdd", "cdd"),
    "live": ("liveliness", "liveliness"), "nvts": ("nvts", "nvts"), "sp": ("supply-profit", "supplyProfitBtc"), "sl": ("supply-loss", "supplyLossBtc"), "hr": ("hashribbons", "hashribbons"),
}


def get(path):
    req = urllib.request.Request(BG + path, headers={"User-Agent": "Mozilla/5.0 (portfoy-asistani)", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def main(force=False):
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    if not force and prev.get("updated"):
        age = time.time() - datetime.fromisoformat(prev["updated"]).timestamp()
        if age < 10 * 3600:
            return {"atlandı": round(age / 3600, 1)}
    out = {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "series": {}, "last": {}}
    cutoff = time.time() - 4 * 365 * 86400
    for k, (ep, fld) in M.items():
        try:
            d = get(ep)
            rows = [(r["d"], r.get(fld)) for r in d if r.get(fld) not in (None, "")]
            if k == "hr":
                out["last"][k] = {"v": rows[-1][1], "d": rows[-1][0], "sma30": d[-1].get("sma_30"), "sma60": d[-1].get("sma_60")}
                out["series"][k] = [[r["d"], 1 if r.get("hashribbons") == "Up" else -1] for r in d[-365:]]
            else:
                rows = [(a, float(b)) for a, b in rows]
                hist = [b for a, b in rows if datetime.fromisoformat(a).timestamp() >= cutoff]
                last = rows[-1]
                pct = round(sum(1 for x in hist if x <= last[1]) / len(hist) * 100, 1) if hist else None
                ago30 = next((b for a, b in reversed(rows) if datetime.fromisoformat(a).timestamp() <= datetime.fromisoformat(last[0]).timestamp() - 30 * 86400), None)
                out["last"][k] = {"v": last[1], "d": last[0], "pct4y": pct, "ch30": (last[1] - ago30) if ago30 is not None else None, "min4y": min(hist) if hist else None, "max4y": max(hist) if hist else None}
                daily = [(a, b) for a, b in rows if datetime.fromisoformat(a).timestamp() >= cutoff]
                out["series"][k] = [[a, round(b, 6)] for a, b in daily[::3]] + ([[daily[-1][0], round(daily[-1][1], 6)]] if daily else [])
        except Exception as e:
            print("onchain", k, "hata", e)
            if k in prev.get("last", {}):
                out["last"][k] = prev["last"][k]; out["series"][k] = prev["series"].get(k, [])
        time.sleep(2)
    # kârdaki arz yüzdesi
    if "sp" in out["series"] and "sl" in out["series"]:
        sl = dict(out["series"]["sl"]); spp = [[a, round(b / (b + sl[a]) * 100, 2)] for a, b in out["series"]["sp"] if a in sl and (b + sl[a])]
        out["series"]["spPct"] = spp
        if spp:
            v = spp[-1][1]; hist = [x[1] for x in spp]
            out["last"]["spPct"] = {"v": v, "d": spp[-1][0], "pct4y": round(sum(1 for x in hist if x <= v) / len(hist) * 100, 1)}
    with open(OUT, "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    return {k: v.get("v") for k, v in out["last"].items()}


if __name__ == "__main__":
    import sys
    print(main(force="--force" in sys.argv))
