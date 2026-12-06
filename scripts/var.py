#!/usr/bin/env python3
"""Variational (Omni) ve VAR tokeni → data/var.json

TGE öncesi: Omni hacmi ve açık pozisyon (CoinGecko türev borsası, DefiLlama OI geçmişi), emsal perp DEX'ler.
TGE sonrası (CoinGecko'da VAR fiyatı oluşunca kendiliğinden): fiyat, piyasa değeri, FDV, arz, hacim, fiyat geçmişi,
Hyperliquid'de VAR perp/spot listelenmişse onun verisi.
Gelir/hazine/geri alım rakamları günlük Claude görevinden (intel.variational) gelir.
"""
import json, os, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "var.json")
CG = "https://api.coingecko.com/api/v3"


def get(url, body=None, tries=3, pause=1.5):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None,
                                         headers={"User-Agent": "portfoy-asistani", "Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.load(r)
            time.sleep(pause)
            return d
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(15 * (i + 1)); continue
            if e.code in (400, 404):
                return None
            time.sleep(3)
        except Exception:  # noqa
            time.sleep(3)
    return None


VAPI = "https://omni-client-api.prod.ap-northeast-1.variational.io"


def num(x):
    try:
        return float(x)
    except Exception:  # noqa
        return None


def omni_api():
    """Variational'ın resmi, anahtarsız salt okunur API'si: /metadata/v2/stats (yoksa v1 /metadata/stats).
    Alan adları sürüme göre değişebildiği için savunmacı okunur."""
    d = get(VAPI + "/metadata/v2/stats") or get(VAPI + "/metadata/stats")
    if not isinstance(d, dict):
        return None
    oi = d.get("open_interest")
    if isinstance(oi, dict):
        oi = (num(oi.get("long_open_interest")) or 0) + (num(oi.get("short_open_interest")) or 0)
    rows = []
    for x in d.get("listings") or d.get("markets") or []:
        o = x.get("open_interest") or {}
        f = x.get("funding") or {}
        last = f.get("last") or {}
        fr = num(last.get("annualized_rate")) if isinstance(last, dict) else None
        if fr is None:
            fr = num(x.get("funding_rate"))
        q = x.get("quotes") or {}
        q1 = q.get("size_1k") or q.get("1k") or {} if isinstance(q, dict) else {}
        bid, ask = num(q1.get("bid")), num(q1.get("ask"))
        mp = num(x.get("mark_price") or x.get("price"))
        rows.append({"t": x.get("ticker") or x.get("symbol"), "n": x.get("name"), "px": mp, "v": num(x.get("volume_24h")),
                     "ol": num(o.get("long_open_interest")) if isinstance(o, dict) else None,
                     "os": num(o.get("short_open_interest")) if isinstance(o, dict) else None,
                     "f": fr, "sp": ((ask - bid) / mp * 1e4) if bid and ask and mp else None,
                     "k": x.get("market_type") or x.get("type")})
    rows.sort(key=lambda r: -(r["v"] or 0))
    lr = d.get("loss_refund") or {}
    return {"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "vol24": num(d.get("total_volume_24h") or d.get("volume_24h")),
            "cum": num(d.get("cumulative_volume") or d.get("total_volume")), "tvl": num(d.get("tvl")), "oi": num(oi),
            "n": d.get("num_markets") or len(rows), "refundPool": num(lr.get("pool_size")) if isinstance(lr, dict) else None,
            "refund24": num(lr.get("refunded_24h")) if isinstance(lr, dict) else None, "top": rows[:60]}


def main():
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    out = {"asOf": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    # Omni (CoinGecko türev borsası)
    ex = get(f"{CG}/derivatives/exchanges/variational-omni") or {}
    btc = ((get(f"{CG}/simple/price?ids=bitcoin&vs_currencies=usd") or {}).get("bitcoin") or {}).get("usd")
    vol = float(ex.get("trade_volume_24h_btc") or 0) * btc if btc and ex.get("trade_volume_24h_btc") else None
    oi = float(ex.get("open_interest_btc") or 0) * btc if btc and ex.get("open_interest_btc") else None
    oil = get("https://api.llama.fi/summary/open-interest/variational?excludeTotalDataChartBreakdown=true") or {}
    oih = [[time.strftime("%Y-%m-%d", time.gmtime(int(t))), round(v)] for t, v in (oil.get("totalDataChart") or [])]
    vlog = prev.get("volLog", []); day = time.strftime("%Y-%m-%d", time.gmtime())
    if vol:
        if vlog and vlog[-1][0] == day:
            vlog[-1] = [day, round(vol)]
        else:
            vlog.append([day, round(vol)])
    out["omni"] = {"vol24": vol, "oi": oi or (oih[-1][1] if oih else None), "pairs": ex.get("number_of_perpetual_pairs"), "oiHist": oih[-365:], "volLog": vlog[-400:]}
    # VAR tokeni
    coin = get(f"{CG}/coins/variational?localization=false&tickers=false&community_data=true&developer_data=false&sparkline=false") or {}
    md = coin.get("market_data") or {}
    price = (md.get("current_price") or {}).get("usd")
    tok = {"cgId": "variational", "listed": bool(price), "preview": coin.get("preview_listing"), "price": price,
           "mcap": (md.get("market_cap") or {}).get("usd"), "fdv": (md.get("fully_diluted_valuation") or {}).get("usd"), "vol24": (md.get("total_volume") or {}).get("usd"),
           "circ": md.get("circulating_supply"), "total": md.get("total_supply"), "max": md.get("max_supply"), "ath": (md.get("ath") or {}).get("usd"), "atl": (md.get("atl") or {}).get("usd"),
           "chg24": md.get("price_change_percentage_24h"), "chg7d": md.get("price_change_percentage_7d"), "platforms": coin.get("platforms"),
           "up": coin.get("sentiment_votes_up_percentage"), "watch": coin.get("watchlist_portfolio_users")}
    if price:
        ch = get(f"{CG}/coins/variational/market_chart?vs_currency=usd&days=max") or {}
        tok["history"] = [[time.strftime("%Y-%m-%d", time.gmtime(p[0] / 1000)), p[1]] for p in ch.get("prices", [])]
        tok["listedSince"] = tok["history"][0][0] if tok["history"] else None
    # Hyperliquid listelemesi (perp ya da spot)
    meta = get("https://api.hyperliquid.xyz/info", {"type": "metaAndAssetCtxs"}, pause=0)
    if meta:
        for a, c in zip(meta[0]["universe"], meta[1]):
            if a["name"] == "VAR":
                tok["hlPerp"] = {"mark": float(c.get("markPx") or 0), "oi": float(c.get("openInterest") or 0) * float(c.get("markPx") or 0), "funding": float(c.get("funding") or 0) * 24 * 365 * 100}
    sm = get("https://api.hyperliquid.xyz/info", {"type": "spotMeta"}, pause=0)
    if sm:
        idx = next((t["index"] for t in sm["tokens"] if t["name"] == "VAR"), None)
        if idx is not None:
            pair = next((u["name"] for u in sm["universe"] if idx in u["tokens"] and 0 in u["tokens"]), None)
            tok["hlSpot"] = pair
    lt = (get("https://mainnet.zklighter.elliot.ai/api/v1/orderBookDetails?market_id=4098", pause=0) or {}).get("order_book_details") or [{}]
    lt = lt[0]
    if lt.get("last_trade_price"):
        tok["lighter"] = {"price": float(lt["last_trade_price"]), "vol24": float(lt.get("daily_quote_token_volume") or 0), "oi": float(lt.get("open_interest") or 0),
                          "chg24": float(lt.get("daily_price_change") or 0), "fdv1b": float(lt["last_trade_price"]) * 1e9}
        pl = prev.get("lighterLog", [])
        if pl and pl[-1][0] == day:
            pl[-1] = [day, float(lt["last_trade_price"])]
        else:
            pl.append([day, float(lt["last_trade_price"])])
        out["lighterLog"] = pl[-400:]
    out["token"] = tok
    api = omni_api()
    if api:
        out["api"] = api
        if api.get("vol24"):
            out["omni"]["vol24"] = api["vol24"]
        if api.get("oi"):
            out["omni"]["oi"] = api["oi"]
    elif prev.get("api"):
        out["api"] = prev["api"]
    with open(OUT, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print("var ok listed=", tok["listed"], "vol", vol, "oi", out["omni"]["oi"], "api", "var" if api else "yok", len((api or {}).get("top") or []), file=sys.stderr)
    return out


if __name__ == "__main__":
    main()
