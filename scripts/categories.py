#!/usr/bin/env python3
"""Canlı sekmedeki tüm kripto kategorilerini CoinGecko'dan çekip data/categories.json dosyasına yazar.
GitHub Actions'ta 15 dakikada bir çalışır; böylece telefondaki uygulama CoinGecko hız sınırına takılmaz,
listeleri kendi sitesinden okur ve fiyatları Binance / Hyperliquid ile canlı günceller."""
import json, os, sys, time, urllib.request, urllib.error
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "categories.json")
CG = "https://api.coingecko.com/api/v3"
UA = {"User-Agent": "Mozilla/5.0 (portfoy-asistani-categories)", "Accept": "application/json"}
Q = "vs_currency=usd&order=market_cap_desc&price_change_percentage=1h,24h,7d&page=1"
STABLE = {"usdt", "usdc", "dai", "fdusd", "tusd", "usde", "pyusd", "usdd", "usds", "usd1", "usdtb", "bfusd", "rlusd", "susde", "usdg", "gho", "frax", "lusd", "eurc", "usdy",
          "buidl", "usdf", "usdh", "usdx", "ustb", "usyc", "susds", "syrupusdc", "xaut", "paxg"}
WRAP = ("wrapped", "staked", "bridged", "restaked", "wbtc", "steth", "weeth", "wsteth", "cbbtc", "jitosol", "msol", "binance-peg", "lombard", "solvbtc", "rseth", "ezeth", "clbtc", "tbtc", "lbtc")
NOT_PERP = {"pancakeswap-token", "raydium", "jupiter-exchange-solana", "arkham", "coin98", "thena", "mango-markets", "cryptex-finance", "woo-network", "genius-3", "flying-tulip", "nomina"}
NOT_LAUNCH = {"jupiter-exchange-solana", "pancakeswap-token", "raydium", "binancecoin", "okb", "kucoin-shares", "gate", "bitget-token", "mx-token", "htx-dao", "cronos", "leo-token",
              "kaito", "camelot-token", "orca", "bonk", "wink", "sun-token", "dydx-chain"}
SPEC = {
    "memes": [("cat", "meme-token", 60)],
    "majors": [("top", "", 150)],
    "tge": [("cat", "decentralized-perpetuals", 50), ("ids", "hyperliquid,aster-2,lighter,edgex,backpack,paradex,grvt,apex-token-2,avantis,drift-protocol,dydx-chain", 0)],
    "platform": [("ids", "pump-fun,virtual-protocol,pons,stonk-3", 0), ("cat", "launchpad", 40)],
    "pumpfun": [("cat", "pump-fun", 60)], "virtuals": [("cat", "virtuals-protocol-ecosystem", 60)], "pons": [("cat", "pons-launchpad", 60)],
    "rhmeme": [("cat", "robinhood-chain-meme", 60)], "rhstocks": [("cat", "robinhood-chain-stocks-ecosystem", 60)], "rheco": [("cat", "robinhood-ecosystem", 60)],
    "stonk": [("ids", "stonk-3,anonymous-cat,nullmask", 0), ("cat", "stonk-ecosystem", 60)],
}
PRE = [("variational-omni", "Variational", "Puan programı; TGE Q4 2026 hedefi, arzın %32'si airdrop"), ("pacifica", "Pacifica", "Puan programı (Solana)"), ("nado", "Nado", "Puan programı"),
       ("antarctic", "Antarctic", "Puan programı"), ("extended", "Extended", "Puan programı"), ("sodex-futures", "SoDEX", "Puan programı"), ("bulk", "BULK", "Puan programı")]


def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(15 * (i + 1)); continue
            print("HTTP", e.code, url[:90], file=sys.stderr); return None
        except Exception as e:  # noqa
            print("ERR", type(e).__name__, url[:90], file=sys.stderr); time.sleep(3)
    return None


r2 = lambda x, n=2: None if x is None else round(x, n)  # noqa


def row(c):
    return {"id": c["id"], "sym": c["symbol"].upper(), "name": c["name"], "img": c.get("image"), "mcap": c.get("market_cap"), "rank": c.get("market_cap_rank"),
            "vol": c.get("total_volume"), "price": c.get("current_price"), "c1h": r2(c.get("price_change_percentage_1h_in_currency")),
            "c24": r2(c.get("price_change_percentage_24h_in_currency")), "c7d": r2(c.get("price_change_percentage_7d_in_currency")),
            "ath": c.get("ath"), "athChg": r2(c.get("ath_change_percentage"))}


def main():
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {"cats": {}}
    out = {"cats": dict(prev.get("cats", {}))}
    raw = {}
    for key, parts in SPEC.items():
        seen, rows, ok = set(), [], False
        for kind, val, n in parts:
            q = f"category={val}&per_page={n}" if kind == "cat" else f"ids={val}" if kind == "ids" else f"per_page={n}"
            d = get(f"{CG}/coins/markets?{Q}&{q}")
            time.sleep(2.5)
            if d is None:
                continue
            ok = True
            for c in d:
                if c["id"] in seen:
                    continue
                seen.add(c["id"]); rows.append(c)
        if not ok:
            continue                      # bu tur alınamadıysa önceki listeyi koru
        raw[key] = rows
    memes = {c["id"] for c in raw.get("memes", [])} or {r["id"] for r in out["cats"].get("memes", [])}
    for key, rows in raw.items():
        if key == "majors":
            rows = [c for c in rows if c["symbol"].lower() not in STABLE and not any(w in (c["name"] + c["id"]).lower() for w in WRAP) and c["id"] not in memes][:40]
        if key == "tge":
            rows = [c for c in rows if c["id"] not in NOT_PERP]
        if key == "platform":
            rows = [c for c in rows if c["id"] not in NOT_LAUNCH]
        rows = sorted(rows, key=lambda c: -(c.get("market_cap") or 0))
        out["cats"][key] = [row(c) for c in rows]
    ex = get(f"{CG}/derivatives/exchanges?per_page=250")
    btc = next((c["current_price"] for c in raw.get("majors", []) if c["id"] == "bitcoin"), None)
    if ex and btc:
        m = {e["id"]: e for e in ex}
        out["cats"]["pre"] = [{"id": i, "name": n, "note": note, "vol": (float(m[i]["trade_volume_24h_btc"] or 0) * btc) if i in m else None,
                               "oi": (float(m[i]["open_interest_btc"] or 0) * btc) if i in m else None, "pairs": (m.get(i) or {}).get("number_of_perpetual_pairs"),
                               "url": (m.get(i) or {}).get("url")} for i, n, note in PRE]
    try:  # piyasa geneli (dominans, toplam değer) – uygulamada CoinGecko sınırına takılırsa yedek
        g = (get(f"{CG}/global") or {}).get("data") or {}
        if g:
            out["global"] = {"market_cap_percentage": {k: g.get("market_cap_percentage", {}).get(k) for k in ("btc", "eth", "usdt", "sol")},
                             "total_market_cap": {"usd": (g.get("total_market_cap") or {}).get("usd")}, "market_cap_change_percentage_24h_usd": g.get("market_cap_change_percentage_24h_usd")}
    except Exception:
        pass
    out["updated"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with open(OUT, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print("kategoriler:", {k: len(v) for k, v in out["cats"].items()})


if __name__ == "__main__":
    main()
