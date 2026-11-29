#!/usr/bin/env python3
"""Türev piyasası derinliği (Coinalyze, tüm borsalar) → data/deep_derivs.json (derin iş akışı, saatte bir)
BTC, ETH, SOL, HYPE, SPX için tüm perpetual piyasalar: birleşik açık pozisyon (borsa kırılımı), OI ağırlıklı fonlama,
OI geçmişi (saatlik 7 gün, günlük 90 gün), gerçek likidasyon geçmişi (long/short), long/short hesap oranı, CVD (alış-satış hacim farkı).
Anahtar: COINALYZE_KEY ortam değişkeni (GitHub → Settings → Secrets → Actions → COINALYZE_KEY). Yoksa betik atlanır."""
import json, os, time, urllib.request
from datetime import datetime, timezone

API = "https://api.coinalyze.net/v1/"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "deep_derivs.json")
KEY = os.environ.get("COINALYZE_KEY", "")
COINS = ["BTC", "ETH", "SOL", "HYPE", "SPX"]
LAST = [0.0]


def get(path, **q):
    wait = 1.6 - (time.time() - LAST[0])          # dakikada 40 istek sınırı
    if wait > 0:
        time.sleep(wait)
    url = API + path + ("?" + "&".join(f"{k}={v}" for k, v in q.items()) if q else "")
    for i in range(4):
        LAST[0] = time.time()
        try:
            r = urllib.request.Request(url, headers={"api_key": KEY or "proxy-injected", "User-Agent": "Mozilla/5.0 (portfoy-asistani)"})
            with urllib.request.urlopen(r, timeout=40) as f:
                return json.load(f)
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(float(e.headers.get("Retry-After") or 10) + 1); continue
            raise
        except Exception:
            time.sleep(3)
    return []


def chunks(a, n=20):
    return [a[i:i + n] for i in range(0, len(a), n)]


def hist(path, syms, interval, frm, to, **q):
    out = []
    for c in chunks(syms):
        out += get(path, symbols=",".join(c), interval=interval, **{"from": frm, "to": to}, **q) or []
    return out


def main():
    if not KEY and not os.environ.get("CZ_PROXY"):
        print("COINALYZE_KEY yok, atlandı"); return {}
    ex = {e["code"]: e["name"] for e in get("exchanges") or []}
    mk = get("future-markets") or []
    now = int(time.time()); out = {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "coins": {}}
    for coin in COINS:
        ms = [m for m in mk if m.get("base_asset") == coin and m.get("is_perpetual")]
        syms = [m["symbol"] for m in ms]; meta = {m["symbol"]: m for m in ms}
        if not syms:
            continue
        oi = []; fr = []
        for c in chunks(syms):
            oi += get("open-interest", symbols=",".join(c), convert_to_usd="true") or []
            fr += get("funding-rate", symbols=",".join(c)) or []
        oimap = {x["symbol"]: x["value"] for x in oi if x.get("value")}; frmap = {x["symbol"]: x["value"] for x in fr if x.get("value") is not None}
        tot = sum(oimap.values()) or 1
        byex = {}
        for s, v in oimap.items():
            n = ex.get(meta[s]["exchange"], meta[s]["exchange"]); byex[n] = byex.get(n, 0) + v
        # fonlama: büyük borsaların (Binance, Bybit, OKX, Hyperliquid) en büyük piyasalarının OI ağırlıklı ortalaması; değerler Coinalyze'ın birimiyle (%)
        maj = [s for s in frmap if meta[s]["exchange"] in ("A", "6", "3", "H") and oimap.get(s, 0) > 0]
        wfund = sum(frmap[s] * oimap[s] for s in maj) / max(1, sum(oimap[s] for s in maj)) if maj else 0
        top = sorted(oimap, key=lambda s: -oimap[s])[:8]            # geçmiş için en büyük 8 piyasa (toplam OI çoğunluğu)
        def agg(rows, f):
            m = {}
            for r in rows:
                for h in r.get("history", []):
                    m[h["t"]] = m.get(h["t"], 0) + f(h, r["symbol"])
            return sorted(m.items())
        oih = agg(hist("open-interest-history", top, "1hour", now - 7 * 86400, now, convert_to_usd="true"), lambda h, s: h["c"])
        oid = agg(hist("open-interest-history", top, "daily", now - 90 * 86400, now, convert_to_usd="true"), lambda h, s: h["c"])
        lq_h = hist("liquidation-history", top, "1hour", now - 7 * 86400, now, convert_to_usd="true")
        lq_d = hist("liquidation-history", top, "daily", now - 90 * 86400, now, convert_to_usd="true")
        lqh = {}; lqd = {}
        for rows, dst in ((lq_h, lqh), (lq_d, lqd)):
            for r in rows:
                for h in r.get("history", []):
                    a = dst.setdefault(h["t"], [0, 0]); a[0] += h.get("l") or 0; a[1] += h.get("s") or 0
        ls_syms = [s for s in top if meta[s].get("has_long_short_ratio_data")][:2]
        lsr = hist("long-short-ratio-history", ls_syms, "1hour", now - 7 * 86400, now) if ls_syms else []
        lsrh = {}
        for r in lsr:
            for h in r.get("history", []):
                a = lsrh.setdefault(h["t"], []); a.append(h["l"])
        base_syms = [s for s in top if meta[s].get("oi_lq_vol_denominated_in") == "BASE_ASSET" and meta[s].get("has_buy_sell_data")]
        oh = hist("ohlcv-history", base_syms, "1hour", now - 7 * 86400, now)
        cvd = {}; vol = {}; px = {}
        for r in oh:
            for h in r.get("history", []):
                d = (2 * (h.get("bv") or 0) - (h.get("v") or 0)) * h["c"]; cvd[h["t"]] = cvd.get(h["t"], 0) + d; vol[h["t"]] = vol.get(h["t"], 0) + (h.get("v") or 0) * h["c"]
                if r["symbol"] == base_syms[0]:
                    px[h["t"]] = h["c"]
        run = 0; cvd_cum = []
        for t, d in sorted(cvd.items()):
            run += d; cvd_cum.append([t, round(run)])
        def ch(series, hrs):
            if len(series) < 2: return None
            last = series[-1][1]; past = next((v for t, v in reversed(series) if t <= series[-1][0] - hrs * 3600), None)
            return (last / past - 1) * 100 if past else None
        out["coins"][coin] = {
            "oi": round(tot), "oiByEx": sorted([[k, round(v)] for k, v in byex.items()], key=lambda x: -x[1])[:15], "markets": len(oimap),
            "fund": wfund, "fundTop": sorted([[ex.get(meta[s]["exchange"], "?") + " " + meta[s]["symbol_on_exchange"], frmap[s], round(oimap.get(s, 0))] for s in frmap if oimap.get(s, 0) > tot * 0.01], key=lambda x: -x[2])[:12],
            "oiH": [[t, round(v)] for t, v in oih], "oiD": [[t, round(v)] for t, v in oid], "oiCh24": ch(oih, 24), "oiCh7d": ch(oid, 7 * 24),
            "liqH": [[t, round(v[0]), round(v[1])] for t, v in sorted(lqh.items())], "liqD": [[t, round(v[0]), round(v[1])] for t, v in sorted(lqd.items())],
            "lsr": [[t, round(sum(v) / len(v), 2)] for t, v in sorted(lsrh.items())], "cvd": cvd_cum, "px": [[t, v] for t, v in sorted(px.items())],
            "vol24": round(sum(v for t, v in vol.items() if t >= now - 86400)),
        }
        print(coin, len(syms), "piyasa, OI", round(tot / 1e9, 2), "Mr")
    if out["coins"]:
        with open(OUT, "w") as fh:
            json.dump(out, fh, separators=(",", ":"))
    return {c: v["oi"] for c, v in out["coins"].items()}


if __name__ == "__main__":
    print(main())
