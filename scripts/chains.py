#!/usr/bin/env python3
"""BTC, ETH, SOL ve HYPE zincir üstü / değerleme metrikleri → data/chains.json

Kaynaklar: CoinMetrics Community (BTC/ETH zincir verisi; dört varlığın fiyatı), DefiLlama (TVL, ücret, gelir, DEX hacmi,
stablecoin), Solana RPC (stake, enflasyon), Hyperliquid API (stake, perp OI/hacim), CoinGecko (arz).
Her metrik: {id, value, sub, zone(-1 ucuz/olumlu, 0 nötr, +1 pahalı/olumsuz)}; açıklamalar uygulamada.
"""
import json, math, os, sys, time, urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "chains.json")
CM = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"


def get(url, body=None, tries=3, pause=0):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
                                         headers={"User-Agent": "portfoy-asistani", "Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.load(r)
            time.sleep(pause)
            return d
        except Exception as e:  # noqa
            if i == tries - 1:
                print("chains get hata", url[:90], e, file=sys.stderr)
            time.sleep(3 * (i + 1))
    return None


def cm(asset, metrics, days=1500):
    start = time.strftime("%Y-%m-%d", time.gmtime(time.time() - days * 86400))
    rows, url = [], f"{CM}?assets={asset}&metrics={','.join(metrics)}&frequency=1d&start_time={start}&page_size=10000"
    while url:
        d = get(url) or {}
        rows += d.get("data", [])
        url = d.get("next_page_url")
    out = {m: [] for m in metrics}
    for r in rows:
        for m in metrics:
            if r.get(m) not in (None, ""):
                out[m].append((r["time"][:10], float(r[m])))
    return out


def last(s, back=0):
    return s[-1 - back][1] if len(s) > back else None


def avg(s, n, back=0):
    v = [x[1] for x in s[-n - back:len(s) - back]] if back else [x[1] for x in s[-n:]]
    return sum(v) / len(v) if v else None


def pct(a, b):
    return (a / b - 1) * 100 if a and b else None


def price_block(px):
    """Fiyattan türetilen ortak metrikler."""
    p = [x[1] for x in px]
    if len(p) < 210:
        return {}
    ma200 = sum(p[-200:]) / 200
    w = p[-1400:]; ma200w = sum(w) / len(w)
    ath = max(p); ath_i = p.index(ath)
    r = [math.log(p[i] / p[i - 1]) for i in range(len(p) - 30, len(p))]
    m = sum(r) / len(r); vol30 = (sum((x - m) ** 2 for x in r) / (len(r) - 1)) ** 0.5 * math.sqrt(365) * 100
    # RSI 14
    ch = [p[i] - p[i - 1] for i in range(len(p) - 14, len(p))]
    up = sum(x for x in ch if x > 0) / 14; dn = -sum(x for x in ch if x < 0) / 14
    rsi = 100 - 100 / (1 + up / dn) if dn else 100
    mayer_hist = [p[i] / (sum(p[i - 199:i + 1]) / 200) for i in range(199, len(p))]
    may = p[-1] / ma200
    return {"price": p[-1], "mayer": may, "mayerPct": sum(1 for x in mayer_hist if x <= may) / len(mayer_hist) * 100, "ma200": ma200,
            "to200w": p[-1] / ma200w, "ma200w": ma200w, "dd": (p[-1] / ath - 1) * 100, "ath": ath, "athDate": px[ath_i][0],
            "daysSinceAth": len(p) - 1 - ath_i, "vol30": vol30, "rsi14": rsi, "roi30": pct(p[-1], p[-31]), "roi365": pct(p[-1], p[-366]) if len(p) > 366 else None}


def btc_eth(asset):
    ms = ["PriceUSD", "CapMVRVCur", "CapMrktCurUSD", "AdrActCnt", "AdrBalCnt", "TxCnt", "FeeTotNtv", "IssTotNtv", "IssTotUSD", "SplyCur",
          "SplyExNtv", "FlowInExNtv", "FlowOutExNtv", "HashRate", "volume_reported_spot_usd_1d"]
    d = cm(asset, ms)
    px = d["PriceUSD"]; P = price_block(px); p = P.get("price")
    sply = last(d["SplyCur"])
    iss365 = sum(x[1] for x in d["IssTotNtv"][-365:]); iss30 = sum(x[1] for x in d["IssTotNtv"][-30:])
    sup_chg30 = last(d["SplyCur"]) - last(d["SplyCur"], 30) if len(d["SplyCur"]) > 30 else None
    burned30 = iss30 - sup_chg30 if sup_chg30 is not None else None
    fees30 = sum(f * pp for (_, f), (_, pp) in zip(d["FeeTotNtv"][-30:], px[-30:]))
    issusd = d["IssTotUSD"]; puell = last(issusd) / avg(issusd, 365) if len(issusd) > 365 else None
    ex = d["SplyExNtv"]; netflow30 = sum(x[1] for x in d["FlowInExNtv"][-30:]) - sum(x[1] for x in d["FlowOutExNtv"][-30:])
    mvrv = d["CapMVRVCur"]; mv_hist = [x[1] for x in mvrv]
    m = {
        **P,
        "mvrv": last(mvrv), "mvrvPct": sum(1 for x in mv_hist if x <= last(mvrv)) / len(mv_hist) * 100 if mv_hist else None,
        "realized": p / last(mvrv) if last(mvrv) else None,
        "adrAct": avg(d["AdrActCnt"], 30), "adrActChg": pct(avg(d["AdrActCnt"], 30), avg(d["AdrActCnt"], 30, 90)),
        "adrBal": last(d["AdrBalCnt"]), "adrBalChg": pct(last(d["AdrBalCnt"]), last(d["AdrBalCnt"], 90)),
        "tx": avg(d["TxCnt"], 30), "txChg": pct(avg(d["TxCnt"], 30), avg(d["TxCnt"], 30, 90)),
        "fees30": fees30, "feesAnnPct": fees30 * 12.17 / last(d["CapMrktCurUSD"]) * 100 if last(d["CapMrktCurUSD"]) else None,
        "inflation": iss365 / sply * 100 if sply else None, "netInflation": (sup_chg30 * 12.17 / sply * 100) if sup_chg30 is not None and sply else None,
        "burned30": burned30, "supply": sply,
        "exSupply": last(ex), "exPct": last(ex) / sply * 100 if last(ex) and sply else None, "exChg30": pct(last(ex), last(ex, 30)), "netflow30": netflow30,
        "puell": puell, "nvt": last(d["CapMrktCurUSD"]) / avg(d["volume_reported_spot_usd_1d"], 30) if avg(d["volume_reported_spot_usd_1d"], 30) else None,
        "mcap": last(d["CapMrktCurUSD"]),
    }
    if asset == "btc":
        hr = d["HashRate"]; m.update({"hash": last(hr), "hashChg": pct(avg(hr, 30), avg(hr, 30, 90)), "ribbon": (avg(hr, 30) or 0) > (avg(hr, 60) or 0)})
        m["hashprice"] = last(issusd) / last(hr) if last(hr) else None
    m["series"] = [[px[i][0], round(px[i][1], 4), round(mvrv[i][1], 3) if i < len(mvrv) else None] for i in range(max(0, len(px) - 1100), len(px), 7)]
    return m


def llama_chain(name):
    tvl = get(f"https://api.llama.fi/v2/historicalChainTvl/{urllib.request.quote(name)}") or []
    fees = get(f"https://api.llama.fi/summary/fees/{name.lower().replace(' ', '-')}?dataType=dailyFees&excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true") or {}
    rev = get(f"https://api.llama.fi/summary/fees/{name.lower().replace(' ', '-')}?dataType=dailyRevenue&excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true") or {}
    dex = get(f"https://api.llama.fi/overview/dexs/{urllib.request.quote(name)}?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true") or {}
    st = get(f"https://stablecoins.llama.fi/stablecoincharts/{urllib.request.quote(name)}") or []
    stv = [(time.strftime("%Y-%m-%d", time.gmtime(int(x["date"]))), sum((x.get("totalCirculatingUSD") or {}).values())) for x in st]
    tv = [x["tvl"] for x in tvl]
    return {"tvl": tv[-1] if tv else None, "tvlChg30": pct(tv[-1], tv[-31]) if len(tv) > 31 else None, "tvlChg90": pct(tv[-1], tv[-91]) if len(tv) > 91 else None,
            "fees30": fees.get("total30d"), "fees24": fees.get("total24h"), "rev30": rev.get("total30d"), "dex24": dex.get("total24h"), "dex30": dex.get("total30d"),
            "dexChg": dex.get("change_1m") or dex.get("change_30dover30d"), "stable": stv[-1][1] if stv else None, "stableChg30": pct(stv[-1][1], stv[-31][1]) if len(stv) > 31 else None,
            "tvlSeries": [[time.strftime("%Y-%m-%d", time.gmtime(x["date"])), round(x["tvl"])] for x in tvl[-730::7]]}


def sol():
    px = cm("sol", ["PriceUSD", "CapMrktEstUSD", "volume_reported_spot_usd_1d"])
    P = price_block(px["PriceUSD"])
    L = llama_chain("Solana")
    cg = get("https://api.coingecko.com/api/v3/coins/solana?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false") or {}
    md = cg.get("market_data") or {}
    tot = md.get("total_supply"); circ = md.get("circulating_supply"); mc = (md.get("market_cap") or {}).get("usd")
    rpc = "https://solana-rpc.publicnode.com"
    infl = ((get(rpc, {"jsonrpc": "2.0", "id": 1, "method": "getInflationRate"}) or {}).get("result") or {}).get("total")
    va = (get(rpc, {"jsonrpc": "2.0", "id": 1, "method": "getVoteAccounts"}) or {}).get("result") or {}
    stake = sum(int(v["activatedStake"]) for v in va.get("current", []) + va.get("delinquent", [])) / 1e9 if va else None
    nval = len(va.get("current", [])) if va else None
    return {**P, **L, "mcap": mc, "supply": tot, "circ": circ, "inflation": infl * 100 if infl else None, "stake": stake, "stakePct": stake / tot * 100 if stake and tot else None,
            "realYield": (infl * 100 / (stake / tot)) - (infl * 100) if infl and stake and tot else None, "validators": nval,
            "feesAnnPct": L["fees30"] * 12.17 / mc * 100 if L.get("fees30") and mc else None, "ps": mc / (L["fees30"] * 12.17) if L.get("fees30") and mc else None,
            "nvt": mc / avg(px["volume_reported_spot_usd_1d"], 30) if mc and avg(px["volume_reported_spot_usd_1d"], 30) else None,
            "tvlMcap": L["tvl"] / mc if L.get("tvl") and mc else None, "series": [[x[0], round(x[1], 3)] for x in px["PriceUSD"][-1100::7]]}


def hype():
    px = cm("hype", ["PriceUSD", "CapMrktEstUSD", "volume_reported_spot_usd_1d"])
    P = price_block(px["PriceUSD"])
    L = llama_chain("Hyperliquid L1")
    cg = get("https://api.coingecko.com/api/v3/coins/hyperliquid?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false") or {}
    md = cg.get("market_data") or {}
    mc = (md.get("market_cap") or {}).get("usd"); fdv = (md.get("fully_diluted_valuation") or {}).get("usd"); circ = md.get("circulating_supply"); tot = md.get("total_supply")
    vs = get("https://api.hyperliquid.xyz/info", {"type": "validatorSummaries"}) or []
    stake = sum(float(v["stake"]) for v in vs) / 1e8 if vs else None
    meta = get("https://api.hyperliquid.xyz/info", {"type": "metaAndAssetCtxs"})
    oi = vol = 0.0
    if meta:
        for a, c in zip(meta[0]["universe"], meta[1]):
            mpx = float(c.get("markPx") or 0); oi += float(c.get("openInterest") or 0) * mpx; vol += float(c.get("dayNtlVlm") or 0)
    hf = get("https://api.llama.fi/summary/fees/hyperliquid?dataType=dailyFees&excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true") or {}
    hh = get("https://api.llama.fi/summary/fees/hyperliquid?dataType=dailyHoldersRevenue&excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true") or {}
    br = get("https://api.llama.fi/tvl/hyperliquid-bridge")
    return {**P, **L, "mcap": mc, "fdv": fdv, "circ": circ, "supply": tot, "stake": stake, "stakePct": stake / tot * 100 if stake and tot else None,
            "validators": len(vs) if vs else None, "perpOi": oi, "perpVol": vol, "fees30": hf.get("total30d"), "hold30": hh.get("total30d"),
            "buybackAnn": hh["total30d"] * 12.17 if hh.get("total30d") else None, "buybackYield": hh["total30d"] * 12.17 / mc * 100 if hh.get("total30d") and mc else None,
            "pf": mc / (hh["total30d"] * 12.17) if hh.get("total30d") and mc else None, "bridge": br if isinstance(br, (int, float)) else None,
            "nvt": mc / avg(px["volume_reported_spot_usd_1d"], 30) if mc and avg(px["volume_reported_spot_usd_1d"], 30) else None,
            "series": [[x[0], round(x[1], 3)] for x in px["PriceUSD"][-1100::7]]}


def main():
    out = {"asOf": datetime.now(timezone.utc).isoformat(timespec="seconds"), "assets": {}}
    for k, f in (("BTC", lambda: btc_eth("btc")), ("ETH", lambda: btc_eth("eth")), ("SOL", sol), ("HYPE", hype)):
        try:
            out["assets"][k] = f()
            print("chains", k, "ok", file=sys.stderr)
        except Exception as e:  # noqa
            print("chains", k, "hata", repr(e), file=sys.stderr)
    if not out["assets"]:
        return None
    clean = lambda v: None if isinstance(v, float) and (math.isnan(v) or math.isinf(v)) else v  # noqa
    for a in out["assets"].values():
        for k, v in list(a.items()):
            a[k] = clean(v)
    with open(OUT, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    return out


if __name__ == "__main__":
    main()
