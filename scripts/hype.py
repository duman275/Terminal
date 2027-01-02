#!/usr/bin/env python3
"""Hyperliquid (HYPE) ayrıntı verisi → data/hype.json

Kaynaklar: Hyperliquid API (token arzı, Destek Fonu geri alımları, stake, HLP kasası, platform OI/hacim, kazanan balinalar),
DefiLlama (günlük geri alım/ücret geçmişi, kilit açılım takvimi), CoinGecko (piyasa verisi, topluluk).
"""
import json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "hype.json")
HL = "https://api.hyperliquid.xyz/info"
AF = "0xfefefefefefefefefefefefefefefefefefefefe"      # Destek Fonu (Assistance Fund): ücretlerle piyasadan HYPE alır
HLP = "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303"     # Hyperliquidity Provider kasası
TOKEN_ID = "0x0d01dc56dcaaca66ad901c959b4011ec"


def get(url, body=None, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None,
                                         headers={"User-Agent": "portfoy-asistani", "Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as e:  # noqa
            if i == tries - 1:
                print("hype get hata", url[:70], e, file=sys.stderr)
            time.sleep(2 * (i + 1))
    return None


hl = lambda body: get(HL, body)  # noqa
f = lambda x: float(x) if x not in (None, "") else 0.0  # noqa


def whales(n=60):
    lb = get("https://stats-data.hyperliquid.xyz/Mainnet/leaderboard") or {}
    rows = []
    for r in lb.get("leaderboardRows", []):
        w = {k: v for k, v in r.get("windowPerformances", [])}
        try:
            av = f(r["accountValue"]); pm = f(w["month"]["pnl"]); pa = f(w["allTime"]["pnl"]); vm = f(w["month"]["vlm"])
        except Exception:  # noqa
            continue
        if av >= 1e6 and pa > 0 and pm > 0 and vm < av * 400:
            rows.append({"addr": r["ethAddress"], "name": r.get("displayName"), "av": av, "pnlMonth": pm, "pnlAll": pa})
    rows.sort(key=lambda x: -x["pnlMonth"]); rows = rows[:n]

    def one(t):
        st = hl({"type": "clearinghouseState", "user": t["addr"]}) or {}
        sp = hl({"type": "spotClearinghouseState", "user": t["addr"]}) or {}
        perp = next((a["position"] for a in st.get("assetPositions", []) if a.get("position", {}).get("coin") == "HYPE"), None)
        spot = next((f(b["total"]) for b in sp.get("balances", []) if b["coin"] == "HYPE"), 0.0)
        return {**t, "perp": f(perp["szi"]) if perp else 0.0, "perpNtl": f(perp["positionValue"]) if perp else 0.0, "entry": f(perp.get("entryPx")) if perp else None,
                "upnl": f(perp.get("unrealizedPnl")) if perp else 0.0, "lev": (perp.get("leverage") or {}).get("value") if perp else None, "spot": spot}
    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(one, rows))
    hold = [r for r in res if r["perp"] or r["spot"]]
    return {"n": len(res), "long": sum(1 for r in hold if r["perp"] > 0), "short": sum(1 for r in hold if r["perp"] < 0),
            "longNtl": sum(r["perpNtl"] for r in hold if r["perp"] > 0), "shortNtl": sum(r["perpNtl"] for r in hold if r["perp"] < 0),
            "spotHype": sum(r["spot"] for r in hold), "spotHolders": sum(1 for r in hold if r["spot"] > 0),
            "top": sorted(hold, key=lambda r: -(abs(r["perpNtl"]) + r["spot"] * 0))[:15]}


def twaps():
    """Hypurrscan: HYPE TWAP emirleri → aktif alım/satım özeti (kalan miktar süreye göre orantılı)."""
    L = get("https://api.hypurrscan.io/twap/HYPE") or []
    now = time.time() * 1000; out = {"act": 0, "buy": 0.0, "sell": 0.0, "nb": 0, "ns": 0, "recent": []}
    for r in L:
        tw = (r.get("action") or {}).get("twap")
        if not tw or r.get("error"):
            continue
        m = f(tw.get("m")) or 1; sz = f(tw.get("s")); end = r["time"] + m * 60e3; buy = bool(tw.get("b"))
        o = {"t": r["time"], "end": end, "buy": buy, "sz": sz, "min": m, "spot": int(tw.get("a") or 0) >= 10000}
        if end > now:
            left = sz * (end - now) / (m * 60e3)
            if buy:
                out["buy"] += left; out["nb"] += 1
            else:
                out["sell"] += left; out["ns"] += 1
        out["recent"].append(o)
    out["recent"] = sorted(out["recent"], key=lambda o: -o["t"])[:12]; out["at"] = now
    return out


def main():
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    td = hl({"type": "tokenDetails", "tokenId": TOKEN_ID}) or {}
    px = f(td.get("markPx")) or None
    afb = next((b for b in (hl({"type": "spotClearinghouseState", "user": AF}) or {}).get("balances", []) if b["coin"] == "HYPE"), {})
    af_bal, af_cost = f(afb.get("total")), f(afb.get("entryNtl"))
    noncirc = [[a, f(v)] for a, v in td.get("nonCirculatingUserBalances", [])]
    vs = hl({"type": "validatorSummaries"}) or []
    stake = sum(f(v["stake"]) for v in vs) / 1e8
    aprs = sorted(f(dict(v.get("stats", [])).get("day", {}).get("predictedApr")) for v in vs if v.get("stats"))
    vd = hl({"type": "vaultDetails", "vaultAddress": HLP}) or {}
    hist = ((dict(vd.get("portfolio", [])).get("allTime") or {}).get("accountValueHistory") or [])
    meta = hl({"type": "metaAndAssetCtxs"})
    oi = vol = 0.0; hctx = {}
    if meta:
        for a, c in zip(meta[0]["universe"], meta[1]):
            mp = f(c.get("markPx")); oi += f(c.get("openInterest")) * mp; vol += f(c.get("dayNtlVlm"))
            if a["name"] == "HYPE":
                hctx = {"funding": f(c.get("funding")) * 24 * 365 * 100, "oi": f(c.get("openInterest")) * mp, "vol": f(c.get("dayNtlVlm")), "premium": f(c.get("premium"))}
    # DefiLlama: günlük geri alım ve ücret
    fl = get("https://api.llama.fi/summary/fees/hyperliquid?dataType=dailyHoldersRevenue&excludeTotalDataChartBreakdown=true") or {}
    fe = get("https://api.llama.fi/summary/fees/hyperliquid?dataType=dailyFees&excludeTotalDataChartBreakdown=true") or {}
    bb = [[time.strftime("%Y-%m-%d", time.gmtime(int(t))), round(v)] for t, v in (fl.get("totalDataChart") or [])][-400:]
    fees = [[time.strftime("%Y-%m-%d", time.gmtime(int(t))), round(v)] for t, v in (fe.get("totalDataChart") or [])][-400:]
    # kilit açılımları
    em = get("https://defillama-datasets.llama.fi/emissions/hyperliquid") or {}
    meta_e = em.get("metadata") if isinstance(em.get("metadata"), dict) else {}
    comp = (em.get("componentData") or {}).get("sections", {}) if isinstance(em.get("componentData"), dict) else {}
    em30 = sum(f(x.get("emission30d")) for x in comp.values())
    em_by = sorted([[k, f(x.get("emission30d"))] for k, x in comp.items() if f(x.get("emission30d"))], key=lambda x: -x[1])
    alloc = ((em.get("documentedData") or {}).get("tokenAllocation") or {}).get("bySection", {}).get("final", {})
    now = time.time()
    evs = [e for e in meta_e.get("events", []) if e.get("timestamp", 0) > now][:8]
    cg = get("https://api.coingecko.com/api/v3/coins/hyperliquid?localization=false&tickers=false&community_data=true&developer_data=false&sparkline=false") or {}
    md = cg.get("market_data") or {}
    # Destek Fonu günlük kaydı → gerçekleşen geri alım (adet)
    log = prev.get("afLog", []); day = time.strftime("%Y-%m-%d", time.gmtime())
    if af_bal:
        if log and log[-1][0] == day:
            log[-1] = [day, af_bal]
        else:
            log.append([day, af_bal])
    try:
        _tw = twaps()
    except Exception as e:  # noqa
        print("hype twap hata", type(e).__name__, file=sys.stderr); _tw = prev.get("twap")
    try:
        wh = whales()
    except Exception as e:  # noqa
        print("hype whales hata", e, file=sys.stderr); wh = prev.get("whales")
    out = {
        "asOf": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "price": px,
        "supply": {"max": f(td.get("maxSupply")), "total": f(td.get("totalSupply")), "circ": f(td.get("circulatingSupply")), "future": f(td.get("futureEmissions")),
                   "nonCirc": noncirc, "genesisHolders": len((td.get("genesis") or {}).get("userBalances", [])), "deployTime": td.get("deployTime")},
        "af": {"balance": af_bal, "cost": af_cost, "avgPx": af_cost / af_bal if af_bal else None, "pctCirc": af_bal / f(td.get("circulatingSupply")) * 100 if td.get("circulatingSupply") else None, "log": log[-400:]},
        "buyback": {"daily": bb, "d30": sum(v for _, v in bb[-30:]), "d7": sum(v for _, v in bb[-7:]), "d1": bb[-1][1] if bb else None,
                    "fees": fees, "fees30": sum(v for _, v in fees[-30:]), "ann": sum(v for _, v in bb[-30:]) * 365 / 30},
        "staking": {"stake": stake, "validators": len(vs), "apr": aprs[len(aprs) // 2] * 100 if aprs else None,
                    "top": sorted([{"name": v.get("name"), "stake": f(v["stake"]) / 1e8, "commission": f(v.get("commission")) * 100, "active": v.get("isActive")} for v in vs], key=lambda x: -x["stake"])[:8]},
        "hlp": {"apr": f(vd.get("apr")) * 100 if vd else None, "tvl": f(hist[-1][1]) if hist else None, "followers": len(vd.get("followers", []))},
        "platform": {"oi": oi, "vol": vol, "hype": hctx},
        "unlock": {"em30": em30, "emBy": em_by[:6], "alloc": alloc, "events": [{"t": e["timestamp"], "d": e.get("description"), "n": e.get("noOfTokens")} for e in evs],
                   "tbd": f(((em.get("supplyMetrics") or {}) if isinstance(em.get("supplyMetrics"), dict) else {}).get("tbdAmount"))},
        "market": {"mcap": (md.get("market_cap") or {}).get("usd"), "fdv": (md.get("fully_diluted_valuation") or {}).get("usd"), "ath": (md.get("ath") or {}).get("usd"),
                   "athDate": (md.get("ath_date") or {}).get("usd"), "chg7d": md.get("price_change_percentage_7d"), "chg30d": md.get("price_change_percentage_30d"),
                   "chg1y": md.get("price_change_percentage_1y"), "vol24": (md.get("total_volume") or {}).get("usd"), "rank": cg.get("market_cap_rank"),
                   "up": cg.get("sentiment_votes_up_percentage"), "watch": cg.get("watchlist_portfolio_users")},
        "whales": wh,
        "twap": _tw,
    }
    with open(OUT, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print("hype ok", os.path.getsize(OUT), file=sys.stderr)
    return out


if __name__ == "__main__":
    main()
