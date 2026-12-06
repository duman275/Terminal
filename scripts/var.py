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


TRE = "0x5e91b40467fb8902c46a7b6cb90482363188d645"      # Variational protokol hazinesi (Arbitrum, USDC; herkese açık, variational.money)
USDC_ARB = "0xaf88d065e77c8cc2239327c5edb3a432268e5831"
ARB = ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com", "https://arbitrum.drpc.org"]
TRT = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"


def arb(method, params):
    for u in ARB:
        r = get(u, {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}, tries=2, pause=1)
        if r and "result" in r:
            return r["result"]
    return None


def treasury(prev):
    """Hazine USDC bakiyesi + UTC gün sonu bakiyeleri ve günlük net giriş (Transfer kayıtlarından)."""
    pad = "0x" + "0" * 24 + TRE[2:]
    bal = arb("eth_call", [{"to": USDC_ARB, "data": "0x70a08231" + pad[2:]}, "latest"])
    head = arb("eth_getBlockByNumber", ["latest", False])
    if not bal or not head:
        return prev.get("treasury")
    bal = int(bal, 16) / 1e6; hb = int(head["number"], 16); ht = int(head["timestamp"], 16)
    old = prev.get("treasury") or {}
    days = 3 if old.get("daily") else 60
    start = hb - int(days * 86400 / 0.25)
    flows = {}   # blok → net değişim
    b = start; span = 2_000_000
    while b <= hb:
        e = min(hb, b + span - 1); got = None
        for topics in ([TRT, None, pad], [TRT, pad]):
            L = arb("eth_getLogs", [{"address": USDC_ARB, "fromBlock": hex(b), "toBlock": hex(e), "topics": topics}])
            if L is None:
                got = None; break
            got = (got or []) + [(int(l["blockNumber"], 16), int(l["data"], 16) / 1e6 * (1 if topics[2] else -1)) for l in L]
        if got is None:
            if span > 50_000:
                span //= 4; continue
            return old or None
        for blk, v in got:
            flows[blk] = flows.get(blk, 0) + v
        b = e + 1
    # blok zamanları (az sayıda) → UTC gün
    tcache = {}
    for blk in flows:
        r = arb("eth_getBlockByNumber", [hex(blk), False]); tcache[blk] = int(r["timestamp"], 16) if r else ht - (hb - blk) * 0.25
    daily = {}
    for blk, v in flows.items():
        d = time.strftime("%Y-%m-%d", time.gmtime(tcache[blk])); daily[d] = daily.get(d, 0) + v
    od = dict(old.get("daily") or [])
    first = time.strftime("%Y-%m-%d", time.gmtime(ht - days * 86400 + 86400))   # ilk tam gün
    for d, v in daily.items():
        if d >= first:
            od[d] = round(v, 2)
    for k in range(days - 1):
        d = time.strftime("%Y-%m-%d", time.gmtime(ht - k * 86400)); od.setdefault(d, 0.0)
    dl = sorted(od.items())[-120:]
    # gün sonu bakiyeleri: bugünden geriye
    eod, cur = [], bal
    for d, v in reversed(dl):
        eod.append([d, round(cur, 2)]); cur -= v
    today = time.strftime("%Y-%m-%d", time.gmtime(ht))
    return {"addr": TRE, "bal": round(bal, 2), "at": ht, "daily": [[d, v] for d, v in dl], "eod": sorted(eod),
            "today": od.get(today, 0.0), "share": 0.20}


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
    try:
        tr = treasury(prev)
        if tr:
            out["treasury"] = tr
    except Exception as e:  # noqa
        print("var hazine hata", type(e).__name__, file=sys.stderr); out["treasury"] = prev.get("treasury")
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
