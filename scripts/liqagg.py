#!/usr/bin/env python3
"""Tüm CEX ve DEX'lerde BTC/ETH/SOL/HYPE perpetual açık pozisyon (OI), hacim ve fonlama dağılımı → data/liqagg.json
Kaynak: CoinGecko /derivatives (ücretsiz, anahtarsız; ~100 borsa). Likidasyon ısı haritası bu dağılımla
OKX modelini tüm piyasa ölçeğine büyütür ve borsa bazında likidasyon seviyelerini gösterir."""
import json, os, time, urllib.request, urllib.error

ASSETS = ("BTC", "ETH", "SOL", "HYPE")
DEX = ("hyperliquid", "dydx", "lighter", "aster", "paradex", "gmx", "drift", "vertex", "jupiter", "apex", "edgex", "orderly", "variational",
       "bluefin", "extended", "ostium", "avantis", "gains", "evedex", "kiloex", "hibachi", "pacifica", "ethereal", "grvt",
       "zeta", "synthetix", "kwenta", "rabbitx", "aevo", "derive", "hmx", "mux", "level", "vest", "zkx", "nado", "risex", "standx")
MAXLEV = {"hyperliquid": 40, "dydx": 20, "lighter": 50, "aster": 100, "paradex": 50, "edgex": 100, "variational": 50, "drift": 20, "gmx": 100}


def get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (portfoy-asistani)", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(20 + 10 * i); continue
            raise
        except Exception:
            time.sleep(5)
    return None


def is_dex(name):
    n = name.lower()
    return any(k in n for k in DEX)


def main(max_pages=30):
    seen = {}
    for p in range(1, max_pages + 1):
        d = get(f"https://api.coingecko.com/api/v3/derivatives?include_tickers=unexpired&page={p}")
        if not d:
            break
        new = 0
        for t in d:
            k = (t.get("market"), t.get("symbol"))
            if k not in seen:
                seen[k] = t; new += 1
        if not new or len(d) < 100:
            break
        time.sleep(3)
    if not seen:
        raise RuntimeError("CoinGecko türev verisi alınamadı")
    out = {"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "pages": p, "tickers": len(seen), "assets": {}}
    for a in ASSETS:
        ven = {}
        for t in seen.values():
            if t.get("index_id") != a or t.get("contract_type") != "perpetual":
                continue
            m = t.get("market") or "?"
            v = ven.setdefault(m, {"oi": 0.0, "vol": 0.0, "fund": [], "px": None})
            v["oi"] += float(t.get("open_interest") or 0)
            v["vol"] += float(t.get("volume_24h") or 0)
            if t.get("funding_rate") is not None:
                v["fund"].append(float(t["funding_rate"]))
            v["px"] = v["px"] or float(t.get("price") or 0)
        rows = []
        for m, v in ven.items():
            if v["oi"] <= 0 and v["vol"] <= 0:
                continue
            name = m.replace(" (Futures)", "").replace(" Futures", "").replace(" (Derivatives)", "").strip()
            rows.append({"ex": name, "dex": is_dex(m), "oi": round(v["oi"]), "vol": round(v["vol"]),
                         "fund": round(sum(v["fund"]) / len(v["fund"]), 5) if v["fund"] else None})
        rows.sort(key=lambda r: -r["oi"])
        tot = sum(r["oi"] for r in rows)
        okx = sum(r["oi"] for r in rows if r["ex"].lower().startswith("okx"))
        out["assets"][a] = {"total": round(tot), "cex": round(sum(r["oi"] for r in rows if not r["dex"])), "dex": round(sum(r["oi"] for r in rows if r["dex"])),
                            "okx": round(okx), "n": len(rows), "venues": rows[:60]}
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "liqagg.json")
    with open(path, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    return {a: (out["assets"][a]["n"], round(out["assets"][a]["total"] / 1e9, 2)) for a in ASSETS}


if __name__ == "__main__":
    print(main())
