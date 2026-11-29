#!/usr/bin/env python3
"""Opsiyon piyasası derinliği (Deribit, herkese açık) → data/optdeep.json
BTC ve ETH için: vade yapısı (ATM IV), 25 delta skew ve risk reversal, volatilite gülümsemesi, gamma pozisyonlanması (GEX, sıfır gamma),
max pain, put/call oranları, DVOL geçmişi, son 24 saatin büyük ve blok işlemleri; günlük geçmiş (ATM IV, skew, PCR, GEX) birikir."""
import json, math, os, time, urllib.request
from datetime import datetime, timezone

API = "https://www.deribit.com/api/v2/public/"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "optdeep.json")
MON = {m: i + 1 for i, m in enumerate(["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"])}


def get(path, **q):
    url = API + path + "?" + "&".join(f"{k}={v}" for k, v in q.items())
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (portfoy-asistani)"}), timeout=40) as r:
                return json.load(r)["result"]
        except Exception as e:
            err = e; time.sleep(2 + 3 * i)
    raise err


def ncdf(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def npdf(x):
    return math.exp(-x * x / 2) / math.sqrt(2 * math.pi)


def bs(S, K, T, iv, call):
    if T <= 0 or iv <= 0:
        return 0.0, 0.0
    s = iv * math.sqrt(T); d1 = (math.log(S / K) + 0.5 * iv * iv * T) / s
    delta = ncdf(d1) if call else ncdf(d1) - 1
    gamma = npdf(d1) / (S * s)
    return delta, gamma


def parse(name):  # BTC-26MAR27-40000-C
    _, d, k, cp = name.split("-")
    day, mon, yr = int(d[:-5]), MON[d[-5:-2]], 2000 + int(d[-2:])
    exp = datetime(yr, mon, day, 8, tzinfo=timezone.utc)
    return exp, float(k), cp == "C"


def currency(cur):
    rows = get("get_book_summary_by_currency", currency=cur, kind="option")
    now = datetime.now(timezone.utc); spot = None
    by = {}
    for r in rows:
        try:
            exp, K, call = parse(r["instrument_name"])
        except Exception:
            continue
        T = (exp - now).total_seconds() / (365 * 86400)
        if T <= 0 or not r.get("mark_iv"):
            continue
        S = r.get("underlying_price") or r.get("estimated_delivery_price"); spot = spot or r.get("estimated_delivery_price")
        iv = r["mark_iv"] / 100; delta, gamma = bs(S, K, T, iv, call)
        e = by.setdefault(exp.strftime("%Y-%m-%d"), {"exp": exp.strftime("%Y-%m-%d"), "T": T, "F": S, "opts": []})
        e["opts"].append({"K": K, "c": call, "iv": r["mark_iv"], "d": delta, "g": gamma, "oi": r.get("open_interest") or 0, "vol": r.get("volume") or 0,
                          "volUsd": r.get("volume_usd") or 0, "mark": r.get("mark_price") or 0})
    exps = sorted(by.values(), key=lambda e: e["T"])
    term, smiles, maxpain = [], {}, []
    gex_strike = {}; tot_call_oi = tot_put_oi = tot_call_vol = tot_put_vol = 0
    for e in exps:
        F = e["F"]; o = e["opts"]; dte = round(e["T"] * 365, 1)
        calls = [x for x in o if x["c"]]; puts = [x for x in o if not x["c"]]
        if not calls or not puts:
            continue
        atm = min(o, key=lambda x: abs(x["K"] - F)); atm_iv = sum(x["iv"] for x in o if x["K"] == atm["K"]) / max(1, len([x for x in o if x["K"] == atm["K"]]))
        c25 = min(calls, key=lambda x: abs(x["d"] - 0.25)); p25 = min(puts, key=lambda x: abs(x["d"] + 0.25))
        c10 = min(calls, key=lambda x: abs(x["d"] - 0.10)); p10 = min(puts, key=lambda x: abs(x["d"] + 0.10))
        rr25 = c25["iv"] - p25["iv"]; bf25 = (c25["iv"] + p25["iv"]) / 2 - atm_iv
        coi = sum(x["oi"] for x in calls); poi = sum(x["oi"] for x in puts)
        cv = sum(x["vol"] for x in calls); pv = sum(x["vol"] for x in puts)
        tot_call_oi += coi; tot_put_oi += poi; tot_call_vol += cv; tot_put_vol += pv
        # max pain: alıcıların toplam ödemesini en aza indiren kullanım fiyatı
        Ks = sorted({x["K"] for x in o}); best = None
        for k in Ks:
            pay = sum(x["oi"] * max(0, k - x["K"]) for x in calls) + sum(x["oi"] * max(0, x["K"] - k) for x in puts)
            if best is None or pay < best[1]:
                best = (k, pay)
        term.append({"exp": e["exp"], "dte": dte, "atm": round(atm_iv, 2), "rr25": round(rr25, 2), "bf25": round(bf25, 2), "rr10": round(c10["iv"] - p10["iv"], 2),
                     "pcrOi": round(poi / coi, 3) if coi else None, "oiC": round(coi, 1), "oiP": round(poi, 1), "maxPain": best[0] if best else None, "F": round(F, 2)})
        if dte <= 120:  # gülümseme (yakın 6 vade)
            pts = {}
            for x in o:
                if 0.6 * F <= x["K"] <= 1.6 * F:
                    pts.setdefault(x["K"], []).append(x["iv"])
            smiles[e["exp"]] = [[k, round(sum(v) / len(v), 2)] for k, v in sorted(pts.items())]
        # GEX: piyasa yapıcı alıcıya karşı → call'lar pozitif, put'lar negatif gamma (yaygın kabul); 1% hareket başına $
        for x in o:
            g = x["g"] * x["oi"] * F * F * 0.01 * (1 if x["c"] else -1)
            gex_strike[x["K"]] = gex_strike.get(x["K"], 0) + g
    spot = spot or (exps[0]["F"] if exps else None)
    gk = sorted((k, v) for k, v in gex_strike.items() if spot and 0.5 * spot <= k <= 1.6 * spot)
    total_gex = sum(v for _, v in gex_strike.items())
    # sıfır gamma: fiyat varsayımsal olarak S' olsaydı toplam GEX'in işaret değiştirdiği seviye (spot ±%25 taranır)
    allo = [(e["T"], x) for e in exps for x in e["opts"] if x["oi"] > 0]
    def gex_at(S2):
        return sum(bs(S2, x["K"], T, x["iv"] / 100, x["c"])[1] * x["oi"] * S2 * S2 * 0.01 * (1 if x["c"] else -1) for T, x in allo)
    zero = None; curve = []
    if spot:
        grid = [spot * (0.75 + i * 0.01) for i in range(51)]; vals = [gex_at(g) for g in grid]; curve = [[round(g, 2), round(v)] for g, v in zip(grid, vals)]
        for i in range(1, len(grid)):
            if (vals[i - 1] < 0) != (vals[i] < 0):
                z = grid[i - 1] + (grid[i] - grid[i - 1]) * (-vals[i - 1]) / (vals[i] - vals[i - 1])
                if zero is None or abs(z - spot) < abs(zero - spot):
                    zero = round(z, 2)
    # büyük ve blok işlemler (son 24 saat)
    big = []; end = int(time.time() * 1000); start = end - 86400 * 1000
    for _ in range(6):
        d = get("get_last_trades_by_currency_and_time", currency=cur, kind="option", start_timestamp=start, end_timestamp=end, count=1000, sorting="desc")
        tr = d.get("trades", [])
        for t in tr:
            usd = t["amount"] * t["index_price"] if cur in ("BTC", "ETH") else t["amount"] * t["price"]
            prem = t["price"] * t["index_price"] * t["amount"] if cur in ("BTC", "ETH") else t["price"] * t["amount"]
            if usd >= (2e6 if cur == "BTC" else 1e6) or t.get("block_trade_id"):
                big.append({"t": t["timestamp"], "i": t["instrument_name"], "dir": t["direction"], "amt": t["amount"], "ntl": round(usd), "prem": round(prem), "iv": t.get("iv"),
                            "block": bool(t.get("block_trade_id")), "bid": t.get("block_trade_id")})
        if not d.get("has_more") or not tr:
            break
        end = tr[-1]["timestamp"] - 1
        time.sleep(0.4)
    big.sort(key=lambda x: -x["ntl"])
    dvol = get("get_volatility_index_data", currency=cur, start_timestamp=int((time.time() - 90 * 86400) * 1000), end_timestamp=int(time.time() * 1000), resolution=86400)
    dv = [[int(x[0]), x[4]] for x in dvol.get("data", [])]
    near = next((x for x in term if x["dte"] >= 25), term[0] if term else None)
    return {"spot": spot, "term": term, "smiles": smiles, "gex": [[k, round(v)] for k, v in gk], "gexTotal": round(total_gex), "zeroGamma": zero, "gexCurve": curve,
            "pcrOi": round(tot_put_oi / tot_call_oi, 3) if tot_call_oi else None, "pcrVol": round(tot_put_vol / tot_call_vol, 3) if tot_call_vol else None,
            "oiCall": round(tot_call_oi), "oiPut": round(tot_put_oi), "big": big[:60], "dvol": dv,
            "snap": {"atm30": near["atm"] if near else None, "rr25": near["rr25"] if near else None, "pcr": round(tot_put_oi / tot_call_oi, 3) if tot_call_oi else None, "gex": round(total_gex), "dvol": dv[-1][1] if dv else None}}


def main():
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    out = {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "hist": prev.get("hist", {})}
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    for cur in ("BTC", "ETH"):
        try:
            out[cur] = currency(cur)
            h = [x for x in out["hist"].get(cur, []) if x["d"] != today]; h.append({"d": today, **out[cur]["snap"]}); out["hist"][cur] = h[-400:]
        except Exception as e:
            print(cur, "hata", e)
            if cur in prev:
                out[cur] = prev[cur]
    with open(OUT, "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    return {c: (len(out[c]["term"]), len(out[c]["big"]), out[c]["gexTotal"], out[c]["zeroGamma"]) for c in ("BTC", "ETH") if c in out}


if __name__ == "__main__":
    print(main())
