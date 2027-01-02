#!/usr/bin/env python3
"""Korku & Açgözlülük endeksleri → data/fng.json (derin iş akışı saatte bir, deep_*.py olarak kendiliğinden çalışır).
Kaynaklar (anahtarsız, herkese açık): alternative.me ve CoinMarketCap (Binance Square'deki endeks de CMC verisidir).
Kişisel veri yok; yalnızca endeks değerleri. Log'a yalnızca sayı ve hata türü yazılır."""
import json, os, time, urllib.request

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "fng.json")
UA = {"User-Agent": "Mozilla/5.0 (cybernetic)", "Accept": "application/json"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as f:
        return json.load(f)


def cmc():
    now = int(time.time())
    d = get(f"https://api.coinmarketcap.com/data-api/v3/fear-greed/chart?start={now - 40 * 86400}&end={now}")["data"]
    lst = [x for x in (d.get("dataList") or []) if x.get("score") is not None]
    hist = [{"v": round(float(x["score"])), "c": x.get("name"), "t": int(x.get("timestamp") or 0)} for x in lst][-30:]
    hv = d.get("historicalValues") or {}
    nw = hv.get("now") or (lst[-1] if lst else None)
    if not nw:
        raise ValueError("boş")
    return {"v": round(float(nw["score"])), "c": nw.get("name"), "hist": hist,
            "y": (hv.get("yesterday") or {}).get("score"), "w": (hv.get("lastWeek") or {}).get("score"), "m": (hv.get("lastMonth") or {}).get("score")}


def alt():
    d = get("https://api.alternative.me/fng/?limit=30")["data"]
    return {"v": int(d[0]["value"]), "c": d[0]["value_classification"], "hist": [{"v": int(x["value"]), "t": int(x["timestamp"])} for x in d]}


out = {}
try:
    with open(OUT) as f:
        out = json.load(f)
except Exception:
    pass
for k, fn in (("cmc", cmc), ("alt", alt)):
    try:
        out[k] = fn(); print(k, out[k]["v"])
    except Exception as e:
        print(k, "alınamadı:", type(e).__name__)
with open(OUT, "w") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
