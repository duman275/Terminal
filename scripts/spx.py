#!/usr/bin/env python3
"""SPX6900 → data/spx.json

  - Tutucu sayısı (Ethereum: Blockscout, Solana: Jupiter) ve günlük geçmişi
  - En büyük Ethereum tutucuları: borsa / kontrat / cüzdan ayrımı
  - "Elmas eller": en büyük 40 cüzdanın son satış tarihi, tutma süresi, 30 ve 90 günlük net birikim
  - Borsa bakiyeleri ve önceki çalıştırmaya göre değişim (borsaya giriş = satış baskısı)
  - Murad'a atfedilen cüzdanlar (ZachXBT, Ekim 2024; Etherscan etiketi "MustStopMurad"): bakiye, SPX hareketleri
  - CoinGecko topluluk oyu ve izleme listesi
main() yeni olayları (Murad cüzdanında SPX hareketi, borsalara büyük giriş/çıkış) döndürür; alerts.py bildirim gönderir.
"""
import json, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

TOKEN = "0xe0f63a424a4439cbe457d80e4f4b51ad25b2c56c"
SOL_MINT = "J3NKxxXZcnNiMjKw9hYb2K4LUxgwB6t1FtPtQVsv3KFr"
DEC = 1e8
BS = "https://eth.blockscout.com/api/v2"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "spx.json")
MURAD = [  # ZachXBT'nin Ekim 2024'te Murad'a bağladığı cüzdanlardan SPX tutanlar (Lookonchain takibi)
    {"address": "0x6b411100c72ba2445e50ffd20839c28b3546de7c", "label": "MustStopMurad 1"},
    {"address": "0x13fc38ec99a8217a06d1dc6db8c0bf0ee97ebf7f", "label": "Murad cüzdanı 2"},
    {"address": "0xcbd0dee0c3eed152c3398b062361becc4a15522b", "label": "Murad cüzdanı 3"},
    {"address": "0x52ba2171d6d0aaf6e817769b9d54576e79a98d1a", "label": "Murad cüzdanı 4"},
]
CEX_RE = re.compile(r"binance|bybit|kraken|coinbase|okx|okex|gate|kucoin|bitget|mexc|htx|huobi|bitvavo|crypto\.com|bitfinex|bitstamp|upbit|bithumb|gemini|robinhood|bitpanda|bingx|lbank|bitmart|whitebit|poloniex|deposit", re.I)


def get(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "portfoy-asistani", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except Exception:  # noqa
            time.sleep(1.5 * (i + 1))
    return None


def label(a):
    tags = ((a.get("metadata") or {}).get("tags") or [])
    return a.get("name") or (tags[0].get("name") if tags else None) or ""


def holders_top(pages=2):
    out, params = [], ""
    for _ in range(pages):
        d = get(f"{BS}/tokens/{TOKEN}/holders{params}") or {}
        for x in d.get("items", []):
            a = x["address"]; lb = label(a)
            kind = "cex" if CEX_RE.search(lb) else "burn" if a["hash"].lower().endswith("dead") else "contract" if a.get("is_contract") else "wallet"
            out.append({"addr": a["hash"].lower(), "label": lb, "kind": kind, "amt": int(x["value"]) / DEC})
        np = d.get("next_page_params")
        if not np:
            break
        params = "?" + "&".join(f"{k}={v}" for k, v in np.items())
    return out


def transfers(addr, pages=1):
    items, params = [], f"?type=ERC-20&token={TOKEN}"
    for _ in range(pages):
        d = get(f"{BS}/addresses/{addr}/token-transfers{params}") or {}
        items += d.get("items", [])
        np = d.get("next_page_params")
        if not np:
            return items, True
        params = f"?type=ERC-20&token={TOKEN}&" + "&".join(f"{k}={v}" for k, v in np.items())
    return items, False


def ts(s):
    return int(time.mktime(time.strptime(s[:19], "%Y-%m-%dT%H:%M:%S")) - time.timezone)


def flows(addr, items, complete):
    a = addr.lower(); now = time.time()
    ev = []
    for x in items:
        v = int(x["total"]["value"]) / DEC
        inc = x["to"]["hash"].lower() == a
        ev.append({"t": ts(x["timestamp"]), "dir": "in" if inc else "out", "amt": v, "tx": x.get("transaction_hash"),
                   "cp": (x["from"] if inc else x["to"])["hash"].lower(), "cpLabel": label(x["from"] if inc else x["to"])})
    outs = [e["t"] for e in ev if e["dir"] == "out" and e["amt"] > 1]
    ins = [e["t"] for e in ev if e["dir"] == "in"]
    net = lambda d: sum((e["amt"] if e["dir"] == "in" else -e["amt"]) for e in ev if now - e["t"] < d * 86400)
    return {"lastOut": max(outs) if outs else None, "firstIn": (min(ins) if ins else None) if complete else None, "oldestSeen": min([e["t"] for e in ev]) if ev else None,
            "complete": complete, "net30": net(30), "net90": net(90), "events": ev[:25]}


def diamond(top):
    ws = [h for h in top if h["kind"] == "wallet"][:40]
    def one(h):
        items, complete = transfers(h["addr"])
        return {**h, **flows(h["addr"], items, complete)}
    with ThreadPoolExecutor(5) as ex:
        rows = list(ex.map(one, ws))
    now = time.time()
    def never_sold_since(days):
        return sum(1 for r in rows if not r["lastOut"] or now - r["lastOut"] > days * 86400)
    ages = [(now - r["firstIn"]) / 86400 for r in rows if r["firstIn"]]
    for r in rows:
        r["events"] = r["events"][:5]
    return {"n": len(rows), "noSell90": never_sold_since(90), "noSell180": never_sold_since(180), "noSell365": never_sold_since(365),
            "neverSold": sum(1 for r in rows if not r["lastOut"] and r["complete"]),
            "accum30": sum(1 for r in rows if r["net30"] > 1), "dist30": sum(1 for r in rows if r["net30"] < -1),
            "net30": sum(r["net30"] for r in rows), "net90": sum(r["net90"] for r in rows),
            "medianAgeDays": sorted(ages)[len(ages) // 2] if ages else None, "amt": sum(r["amt"] for r in rows), "rows": rows}


def murad(prev):
    out, events = [], []
    pm = {w["address"]: w for w in (prev.get("murad") or {}).get("wallets", [])}
    for w in MURAD:
        items, complete = transfers(w["address"], pages=2)
        bal = 0.0
        tb = get(f"{BS}/addresses/{w['address']}/token-balances") or []
        for x in tb if isinstance(tb, list) else []:
            if (x.get("token") or {}).get("address_hash", (x.get("token") or {}).get("address", "")).lower() == TOKEN:
                bal = int(x["value"]) / DEC
        fl = flows(w["address"], items, complete)
        r = {**w, "balance": bal, **fl}
        old = pm.get(w["address"])
        if old and abs(bal - old.get("balance", bal)) > 1000:
            events.append({"type": "murad", "label": w["label"], "address": w["address"], "from": old["balance"], "to": bal, "chg": bal - old["balance"]})
        out.append(r)
    tot = sum(w["balance"] for w in out)
    log = (prev.get("murad") or {}).get("log", [])
    day = time.strftime("%Y-%m-%d", time.gmtime())
    if not log or log[-1][0] != day:
        log.append([day, round(tot)])
    else:
        log[-1][1] = round(tot)
    return {"wallets": out, "total": tot, "log": log[-400:],
            "source": "ZachXBT (Ekim 2024) ve Lookonchain; Etherscan etiketi 'MustStopMurad 1'. Murad cüzdanları kendisi doğrulamadı; Arkham aynı cüzdanları 'Muststopmurad' varlığı altında gruplar."}, events


def yahoo_history():
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/SPX28081-USD?period1=1690000000&period2={int(time.time())}&interval=1d"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=40) as r:
            res = json.load(r)["chart"]["result"][0]
    except Exception as e:  # noqa
        print("yahoo spx hata", e, file=sys.stderr)
        return []
    q = res["indicators"]["quote"][0]
    out = []
    for t, c, v in zip(res["timestamp"], q["close"], q["volume"]):
        if c:
            out.append([time.strftime("%Y-%m-%d", time.gmtime(t)), c, v or 0])   # Yahoo kripto hacmi USD cinsinden
    return out


def onchain_metrics(hist, top, holders_eth, circ, ethplorer):
    """Fiyat geçmişi + tutucu dağılımından zincir üstü / değerleme metrikleri."""
    import math
    if len(hist) < 200:
        return None
    d0 = time.mktime(time.strptime("2023-08-01", "%Y-%m-%d"))   # SPX6900 ilk işlem ayı (Ağustos 2023)
    days = [(time.mktime(time.strptime(h[0], "%Y-%m-%d")) - d0) / 86400 for h in hist]
    px = [h[1] for h in hist]
    vol = [h[2] for h in hist]   # Yahoo hacmi (USD)
    # gökkuşağı: log10(fiyat) = a + b·log10(gün) doğrusal regresyon, artıklar standart sapmasıyla bantlar
    X = [math.log10(d) for d in days]; Y = [math.log10(p) for p in px]
    n = len(X); mx = sum(X) / n; my = sum(Y) / n
    b = sum((x - mx) * (y - my) for x, y in zip(X, Y)) / sum((x - mx) ** 2 for x in X); a = my - b * mx
    res = [y - (a + b * x) for x, y in zip(X, Y)]; sd = (sum(r * r for r in res) / (n - 2)) ** 0.5
    z_now = res[-1] / sd
    fair = lambda d: 10 ** (a + b * math.log10(d))
    future = [time.strftime("%Y-%m-%d", time.gmtime(d0 + dd * 86400)) for dd in range(int(days[-1]) + 30, int(days[-1]) + 400, 30)]
    # 200 günlük ortalama ve Mayer çarpanı
    ma200 = [sum(px[max(0, i - 199):i + 1]) / len(px[max(0, i - 199):i + 1]) for i in range(n)]
    mayer = [px[i] / ma200[i] for i in range(n)]
    # hacim ağırlıklı ortalama maliyet (gerçekleşmiş fiyat yaklaşımı)
    cv = 0.0; cvp = 0.0; vwap_all = []
    for p_, v_ in zip(px, vol):
        cv += v_; cvp += v_ * p_; vwap_all.append(cvp / cv if cv else p_)
    def vwap(k):
        vv = vol[-k:]; pp = px[-k:]; t = sum(vv)
        return sum(a_ * b_ for a_, b_ in zip(vv, pp)) / t if t else None
    # kârdaki arz yaklaşımı: tüm zaman işlem hacminin bugünkü fiyatın altında el değiştiren payı
    tot_v = sum(vol); below = sum(v_ for p_, v_ in zip(px, vol) if p_ < px[-1])
    # NVT benzeri: piyasa değeri / 30 günlük ortalama günlük hacim
    mc = [p_ * circ for p_ in px]
    nvt = [mc[i] / (sum(vol[max(0, i - 29):i + 1]) / len(vol[max(0, i - 29):i + 1]) or 1) for i in range(n)]
    pctile = lambda arr, v: sum(1 for x in arr if x <= v) / len(arr) * 100
    ath_i = max(range(n), key=lambda i: px[i])
    # yoğunlaşma (borsa, kontrat, köprü ve yakım hariç cüzdanlar)
    ws = [h for h in top if h["kind"] == "wallet"]
    burn = sum(h["amt"] for h in top if h["kind"] == "burn"); bridge = sum(h["amt"] for h in top if "bridge" in (h["label"] or "").lower())
    cexs = sum(h["amt"] for h in top if h["kind"] == "cex"); pools = sum(h["amt"] for h in top if h["kind"] == "contract" and "bridge" not in (h["label"] or "").lower())
    step = max(1, n // 400)
    return {
        "rainbow": {"a": a, "b": b, "sd": sd, "d0": "2023-08-01", "z": z_now, "fair": fair(days[-1]), "fairFuture": [[f, fair((time.mktime(time.strptime(f, "%Y-%m-%d")) - d0) / 86400)] for f in future],
                    "bands": [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2], "r2": 1 - sum(r * r for r in res) / sum((y - my) ** 2 for y in Y)},
        "series": [[hist[i][0], round(px[i], 6), round(ma200[i], 6), round(vwap_all[i], 6), round(nvt[i], 1)] for i in range(0, n, step)] + ([[hist[-1][0], px[-1], ma200[-1], vwap_all[-1], round(nvt[-1], 1)]] if (n - 1) % step else []),
        "mayer": mayer[-1], "mayerPct": pctile(mayer[199:], mayer[-1]), "ma200": ma200[-1],
        "vwapAll": vwap_all[-1], "vwap365": vwap(365), "vwap90": vwap(90), "mvrvAll": px[-1] / vwap_all[-1], "mvrv365": px[-1] / vwap(365),
        "inProfit": below / tot_v * 100 if tot_v else None,
        "nvt": nvt[-1], "nvtPct": pctile(nvt[30:], nvt[-1]),
        "vol30": sum(vol[-30:]) / 30, "vol90": sum(vol[-90:]) / 90,
        "ath": px[ath_i], "athDate": hist[ath_i][0], "daysSinceAth": n - 1 - ath_i, "dd": (px[-1] / px[ath_i] - 1) * 100,
        "top10": sum(h["amt"] for h in ws[:10]) / 1e9 * 100, "top50": sum(h["amt"] for h in ws[:50]) / 1e9 * 100,
        "cexPct": cexs / 1e9 * 100, "burnPct": burn / 1e9 * 100, "bridgePct": bridge / 1e9 * 100, "poolPct": pools / 1e9 * 100,
        "perHolder": circ / holders_eth if holders_eth else None, "transfers": ethplorer.get("transfersCount"), "ethplorerHolders": ethplorer.get("holdersCount"),
        "days": n, "first": hist[0][0],
    }


def main():
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    tok = get(f"{BS}/tokens/{TOKEN}") or {}
    jup = (get(f"https://lite-api.jup.ag/tokens/v2/search?query={SOL_MINT}") or [{}])[0]
    cg = get("https://api.coingecko.com/api/v3/coins/spx6900?localization=false&tickers=false&community_data=true&developer_data=false&sparkline=false") or {}
    md = cg.get("market_data") or {}
    ch = get("https://api.coingecko.com/api/v3/coins/spx6900/market_chart?vs_currency=usd&days=365&interval=daily") or {}
    pr = [p[1] for p in ch.get("prices", []) if p[1]]
    import math
    rets = [math.log(pr[i] / pr[i - 1]) for i in range(1, len(pr))]
    def vol(n):
        r = rets[-n:]
        if len(r) < 10:
            return None
        m = sum(r) / len(r)
        return round((sum((x - m) ** 2 for x in r) / (len(r) - 1)) ** 0.5 * math.sqrt(365) * 100, 1)
    mm = get("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&category=meme-token&order=market_cap_desc&per_page=40&price_change_percentage=7d,30d,1y") or []
    memes = [{"id": m["id"], "sym": (m.get("symbol") or "").upper(), "name": m.get("name"), "mcap": m.get("market_cap"), "price": m.get("current_price"),
              "chg7d": m.get("price_change_percentage_7d_in_currency"), "chg30d": m.get("price_change_percentage_30d_in_currency"), "chg1y": m.get("price_change_percentage_1y_in_currency"),
              "athChg": m.get("ath_change_percentage"), "athDate": m.get("ath_date"), "img": m.get("image")} for m in mm if isinstance(m, dict)]
    top = holders_top()
    hist = yahoo_history()
    eplo = get(f"https://api.ethplorer.io/getTokenInfo/{TOKEN}?apiKey=freekey") or {}
    events = []
    cex = [h for h in top if h["kind"] == "cex"]
    cex_tot = sum(h["amt"] for h in cex)
    prev_cex = (prev.get("exchanges") or {}).get("total")
    cex_chg = cex_tot - prev_cex if prev_cex else None
    if cex_chg and abs(cex_chg) > 3_000_000:
        events.append({"type": "cex", "chg": cex_chg, "total": cex_tot})
    dh = diamond(top)
    mu, mev = murad(prev)
    events += mev
    eth_h = int(tok.get("holders_count") or 0) or None
    sol_h = jup.get("holderCount")
    hl = prev.get("holdersLog", [])
    day = time.strftime("%Y-%m-%d", time.gmtime())
    row = [day, eth_h, sol_h]
    if hl and hl[-1][0] == day:
        hl[-1] = row
    else:
        hl.append(row)
    tl = prev.get("transferLog", [])
    if eplo.get("transfersCount"):
        if tl and tl[-1][0] == day:
            tl[-1] = [day, eplo["transfersCount"]]
        else:
            tl.append([day, eplo["transfersCount"]])
    xl = prev.get("exchangeLog", [])
    if xl and xl[-1][0] == day:
        xl[-1] = [day, round(cex_tot)]
    else:
        xl.append([day, round(cex_tot)])
    out = {
        "asOf": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "token": TOKEN, "solMint": SOL_MINT,
        "holders": {"eth": eth_h, "sol": sol_h, "total": (eth_h or 0) + (sol_h or 0)}, "holdersLog": hl[-400:],
        "community": {"upPct": cg.get("sentiment_votes_up_percentage"), "downPct": cg.get("sentiment_votes_down_percentage"), "watchlist": cg.get("watchlist_portfolio_users"),
                      "twitter": (cg.get("links") or {}).get("twitter_screen_name"), "rank": cg.get("market_cap_rank")},
        "market": {"price": (md.get("current_price") or {}).get("usd"), "mcap": (md.get("market_cap") or {}).get("usd"), "circ": md.get("circulating_supply"),
                   "ath": (md.get("ath") or {}).get("usd"), "athDate": (md.get("ath_date") or {}).get("usd"), "athChg": (md.get("ath_change_percentage") or {}).get("usd"),
                   "chg7d": md.get("price_change_percentage_7d"), "chg30d": md.get("price_change_percentage_30d"), "chg1y": md.get("price_change_percentage_1y")},
        "vol": {"d30": vol(30), "d90": vol(90), "d365": vol(365)}, "prices": [[time.strftime("%Y-%m-%d", time.gmtime(p[0] / 1000)), p[1]] for p in ch.get("prices", [])],
        "memes": memes or prev.get("memes", []),
        "onchain": onchain_metrics(hist, top, int(tok.get("holders_count") or 0), md.get("circulating_supply") or 930987178, eplo) or prev.get("onchain"),
        "top": [{k: h[k] for k in ("addr", "label", "kind", "amt")} for h in top[:60]],
        "exchanges": {"total": cex_tot, "chg": cex_chg, "list": [{k: h[k] for k in ("addr", "label", "amt")} for h in cex]}, "exchangeLog": xl[-400:], "transferLog": tl[-400:],
        "diamond": dh, "murad": mu, "events": (events + prev.get("events", []))[:100],
    }
    with open(OUT, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print("spx: tutucu", eth_h, sol_h, "· borsa", round(cex_tot), "· elmas", dh["noSell180"], "/", dh["n"], "· murad", round(mu["total"]), "· olay", len(events), file=sys.stderr)
    return events


if __name__ == "__main__":
    main()
