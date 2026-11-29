#!/usr/bin/env python3
"""BIST anlık fiyatları (İş Yatırım, borsa saatlerinde neredeyse gerçek zamanlı) → data/bist_live.json

"derin-veriler" iş akışı borsa açıkken saatte bir çalıştırır. Uygulama tarayıcıda ayrıca
20 saniyede bir aynı kaynaktan günceller; bu dosya onun yedeğidir. Yalnızca herkese açık sabit liste ve
data/markets.json içindeki BIST sembolleri çekilir (kullanıcının portföyü sunucuya gelmez).
"""
import json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "bist_live.json")
URL = "https://www.isyatirim.com.tr/_layouts/15/IsYatirim.Website/Common/Data.aspx/OneEndeks?endeks={}"
BASE = ["XU100", "XU030", "XBANK", "XUSIN", "XUTEK", "THYAO", "ASELS", "GARAN", "AKBNK", "YKBNK", "ISCTR", "BIMAS", "KCHOL", "SAHOL", "TUPRS",
        "EREGL", "SISE", "FROTO", "PGSUS", "TCELL", "ASTOR", "KONTR", "TOASO", "SASA", "HEKTS", "ENKAI", "MGROS", "TTKOM", "PETKM", "TRALT",
        "VAKBN", "HALKB", "ARCLK", "EKGYO", "OYAKC", "TAVHL", "SOKM", "ULKER", "DOAS", "CCOLA", "AEFES", "MAVI", "ALARK", "GUBRF", "KRDMD"]
UA = {"User-Agent": "Mozilla/5.0 (Quantico)", "Accept": "application/json"}


def symbols():
    out = list(BASE)
    try:
        m = json.load(open(os.path.join(ROOT, "data", "markets.json")))
        for s in (m.get("stocks") or {}).get("bist") or []:
            sym = str(s.get("sym") or "")
            if sym.endswith(".IS"):
                out.append(sym[:-3].upper())
            elif sym.startswith("XU"):
                out.append(sym.split(".")[0].upper())
    except Exception:
        pass
    return list(dict.fromkeys(out))


def one(sym):
    for i in range(2):
        try:
            req = urllib.request.Request(URL.format(sym), headers=UA)
            with urllib.request.urlopen(req, timeout=20) as r:
                d = json.loads(r.read())
            if not d:
                return sym, None
            x = d[0]
            last, prev = float(x.get("last") or 0), float(x.get("dayClose") or 0)
            if not last:
                return sym, None
            return sym, {"last": last, "prev": prev, "d1": (last / prev - 1) * 100 if prev else None, "open": x.get("open"), "high": x.get("high"),
                         "low": x.get("low"), "vol": x.get("volume"), "upd": x.get("updateDate"), "wC": x.get("weekClose"), "mC": x.get("monthClose"),
                         "yC": x.get("yearClose")}
        except Exception as e:  # noqa
            err = e
            time.sleep(1.5)
    print("bist_live hata", sym, type(err).__name__, file=sys.stderr)
    return sym, None


def main():
    syms = symbols()
    with ThreadPoolExecutor(6) as ex:
        res = dict(ex.map(one, syms))
    q = {k: v for k, v in res.items() if v}
    if len(q) < 5:
        print("bist_live: yeterli veri yok, dosya değişmedi", len(q), file=sys.stderr)
        return 1
    out = {"asOf": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "source": "İş Yatırım (borsa saatlerinde anlık)", "q": q}
    with open(OUT, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print("bist_live", len(q), "/", len(syms), "sembol", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
