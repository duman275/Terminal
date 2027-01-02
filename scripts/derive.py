#!/usr/bin/env python3
"""Derive (eski adıyla Lyra) opsiyon piyasası özeti → data/derive.json

Derive API'si tarayıcıdan çağrılmaya izin vermediği için (CORS yalnızca derive.xyz'e açık)
veriyi burada çekip statik dosyaya yazıyoruz. Her varlık ve vade için:
ATM IV, 25 delta çarpıklığı, call/put açık pozisyon, put/call oranı, max pain
ve kullanım fiyatı zinciri (delta 0.03–0.97 arası).
"""
import json, os, sys, time, math, urllib.request
from concurrent.futures import ThreadPoolExecutor

API = "https://api.derive.xyz/v3/public/"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "derive.json")
CANDIDATES = ["BTC", "ETH", "SOL", "HYPE", "LIT", "DRV", "VVV", "PUMP", "ZEC", "XRP", "ADA",
              "NVDA", "US100", "US500", "XAUT", "WTI", "CC", "ANT"]


def post(method, body, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(API + method, data=json.dumps(body).encode(),
                                         headers={"Content-Type": "application/json", "User-Agent": "portfoy-asistani"})
            with urllib.request.urlopen(req, timeout=30) as r:
                d = json.load(r)
            if "error" in d:
                raise RuntimeError(d["error"])
            return d["result"]
        except Exception as e:  # noqa
            if i == tries - 1:
                raise
            time.sleep(1.5 * (i + 1))


f = lambda x: float(x) if x not in (None, "") else 0.0


def expiry_summary(cur, exp, spot):
    tk = post("get_tickers", {"instrument_type": "option", "currency": cur, "expiry_date": exp})["tickers"]
    rows = {}
    fwd = None
    for name, t in tk.items():
        _, _, k, cp = name.split("-")
        k = float(k)
        op = t.get("option_pricing") or {}
        st = t.get("stats") or {}
        r = rows.setdefault(k, {"k": k})
        p = cp.lower()
        r[p + "iv"] = round(f(op.get("i")) * 100, 1)
        r[p + "d"] = round(f(op.get("d")), 3)
        r[p + "m"] = f(t.get("M") or op.get("m"))
        r[p + "oi"] = f(st.get("oi"))
        r[p + "bid"] = f(t.get("b"))
        r[p + "ask"] = f(t.get("a"))
        fwd = fwd or f(op.get("f")) or None
        spot = spot or f(t.get("I"))
    if not rows:
        return None
    F = fwd or spot
    ks = sorted(rows)
    atm = min(ks, key=lambda k: abs(k - F))
    ar = rows[atm]
    atm_iv = (ar.get("civ", 0) + ar.get("piv", 0)) / 2 if ar.get("civ") and ar.get("piv") else ar.get("civ") or ar.get("piv")

    def iv_at_delta(p, target):
        c = [r for r in rows.values() if r.get(p + "iv") and r.get(p + "d") is not None]
        if not c:
            return None
        return min(c, key=lambda r: abs(r[p + "d"] - target))[p + "iv"]

    c25, p25 = iv_at_delta("c", 0.25), iv_at_delta("p", -0.25)
    coi = sum(r.get("coi", 0) for r in rows.values())
    poi = sum(r.get("poi", 0) for r in rows.values())
    # max pain: opsiyon alıcılarının toplam kazancının en düşük olduğu vade fiyatı
    pain = None
    if coi + poi > 0:
        best = None
        for s in ks:
            loss = sum(r.get("coi", 0) * max(0, s - r["k"]) + r.get("poi", 0) * max(0, r["k"] - s) for r in rows.values())
            if best is None or loss < best:
                best, pain = loss, s
    top = sorted(rows.values(), key=lambda r: -(r.get("coi", 0) + r.get("poi", 0)))[:6]
    chain = []
    for k in ks:
        r = rows[k]
        cd = r.get("cd")
        if cd is None or not (0.03 <= cd <= 0.97):
            continue
        chain.append({x: (round(v, 6) if isinstance(v, float) else v) for x, v in r.items()
                      if x in ("k", "civ", "piv", "cd", "pd", "cm", "pm", "coi", "poi", "cbid", "cask", "pbid", "pask")})
    ts = time.mktime(time.strptime(exp + " 08", "%Y%m%d %H"))
    days = max(0.0, (ts - time.time()) / 86400)
    return {
        "exp": exp, "days": round(days, 2), "fwd": F, "atmK": atm, "atmIv": round(atm_iv or 0, 1),
        "skew25": round(p25 - c25, 1) if c25 and p25 else None, "c25": c25, "p25": p25,
        "callOi": coi, "putOi": poi, "pcr": round(poi / coi, 2) if coi else None,
        "oiUsd": round((coi + poi) * spot),
        "maxPain": pain, "topOi": [{"k": r["k"], "c": r.get("coi", 0), "p": r.get("poi", 0)} for r in top if r.get("coi", 0) + r.get("poi", 0) > 0],
        "chain": chain,
    }


def asset(cur, spots):
    ins = post("get_all_instruments", {"currency": cur, "instrument_type": "option", "expired": False, "page_size": 1000})["instruments"]
    exps = sorted({i["instrument_name"].split("-")[1] for i in ins if i.get("is_active")})
    if not exps:
        return None
    spot = spots.get(cur)
    with ThreadPoolExecutor(4) as ex:
        ex_rows = list(ex.map(lambda e: expiry_summary(cur, e, spot), exps))
    ex_rows = [e for e in ex_rows if e]
    if not ex_rows:
        return None
    tot_oi = sum(e["oiUsd"] for e in ex_rows)
    coi = sum(e["callOi"] for e in ex_rows)
    poi = sum(e["putOi"] for e in ex_rows)
    return {"spot": spot, "expiries": ex_rows, "oiUsd": tot_oi,
            "pcr": round(poi / coi, 2) if coi else None, "n": len(ins)}


def main():
    cur = post("get_all_currencies", {})
    spots = {c["currency"]: f(c.get("spot_price")) for c in cur}
    out = {"asOf": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "source": "Derive (api.derive.xyz)", "assets": {}}
    for c in CANDIDATES:
        if c not in spots:
            continue
        try:
            a = asset(c, spots)
            if a:
                out["assets"][c] = a
                print(c, len(a["expiries"]), "vade", round(a["oiUsd"]), "$ OI", file=sys.stderr)
        except Exception as e:  # noqa
            print("derive", c, "hata:", e, file=sys.stderr)
    if not out["assets"]:
        print("derive: veri yok, dosya değiştirilmedi", file=sys.stderr)
        return None
    with open(OUT, "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    return out


if __name__ == "__main__":
    main()
