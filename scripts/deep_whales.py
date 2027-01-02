#!/usr/bin/env python3
"""Hyperliquid balina istihbaratı → data/deep_whales.json (derin iş akışı, saatte bir)
- Kazanan hesaplar: hesap ≥ 1 Mn $, tüm zamanlar ve son 30 gün kârda, piyasa yapıcı benzeri aşırı hacimliler hariç; aylık kâra göre ilk 60
- Coin bazında net long/short geçmişi (saatlik, 30 gün)
- Hareket akışı: önceki çalıştırmaya göre açılan / kapanan / büyüyen / küçülen / yön değiştiren pozisyonlar (≥ 250 Bin $ değişim)
- Hesap sıralaması: aylık, haftalık, tüm zamanlar kâr; ROI; açık pozisyon yükü ve yönü"""
import json, os, time, urllib.request
from datetime import datetime, timezone

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "deep_whales.json")
UA = {"User-Agent": "Mozilla/5.0 (portfoy-asistani)", "Content-Type": "application/json"}


def req(url, body=None):
    for i in range(3):
        try:
            r = urllib.request.Request(url, data=json.dumps(body).encode() if body else None, headers=UA)
            with urllib.request.urlopen(r, timeout=40) as f:
                return json.load(f)
        except Exception as e:
            err = e; time.sleep(2 + 2 * i)
    raise err


def main(top_n=60):
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    lb = req("https://stats-data.hyperliquid.xyz/Mainnet/leaderboard")
    rows = []
    for r in lb.get("leaderboardRows", []):
        w = {k: v for k, v in r.get("windowPerformances", [])}
        try:
            av = float(r["accountValue"]); pm = float(w["month"]["pnl"]); pa = float(w["allTime"]["pnl"]); pw = float(w["week"]["pnl"]); pd = float(w["day"]["pnl"]); vm = float(w["month"]["vlm"])
        except Exception:
            continue
        if av >= 1e6 and pa > 0 and pm > 0 and vm < av * 400:
            rows.append({"a": r["ethAddress"].lower(), "n": r.get("displayName"), "av": round(av), "pd": round(pd), "pw": round(pw), "pm": round(pm), "pa": round(pa),
                         "roi": round(float(w["month"]["roi"]) * 100, 1), "vm": round(vm)})
    rows.sort(key=lambda x: -x["pm"]); sel = rows[:top_n]
    now = int(time.time()); pos_now = {}
    for t in sel:
        try:
            st = req("https://api.hyperliquid.xyz/info", {"type": "clearinghouseState", "user": t["a"]})
        except Exception:
            continue
        ps = []
        for ap in st.get("assetPositions", []):
            p = ap.get("position", {}); sz = float(p.get("szi") or 0)
            if not sz:
                continue
            ntl = float(p.get("positionValue") or 0)
            ps.append({"c": p["coin"], "sz": sz, "ntl": round(ntl), "e": float(p.get("entryPx") or 0), "u": round(float(p.get("unrealizedPnl") or 0)),
                       "lev": (p.get("leverage") or {}).get("value"), "liq": float(p["liquidationPx"]) if p.get("liquidationPx") else None})
        t["pos"] = sorted(ps, key=lambda x: -x["ntl"]); t["exp"] = sum(x["ntl"] for x in ps)
        t["net"] = sum(x["ntl"] * (1 if x["sz"] > 0 else -1) for x in ps); t["upnl"] = sum(x["u"] for x in ps)
        for x in ps:
            pos_now[(t["a"], x["c"])] = x
        time.sleep(0.12)
    # hareketler: önceki çalıştırmayla karşılaştır
    prev_pos = {(k.split("|")[0], k.split("|")[1]): v for k, v in prev.get("posIndex", {}).items()}
    names = {t["a"]: t.get("n") for t in sel}
    moves = []
    if prev_pos:
        keys = set(prev_pos) | set(pos_now)
        for k in keys:
            if k[0] not in names:
                continue
            a, b = prev_pos.get(k), pos_now.get(k)
            sa = (a or {}).get("sz", 0); sb = (b or {}).get("sz", 0); na = (a or {}).get("ntl", 0); nb = (b or {}).get("ntl", 0)
            px = (b or a)["ntl"] / abs((b or a)["sz"]) if (b or a) and (b or a)["sz"] else 0
            d_usd = abs(sb - sa) * px
            if d_usd < 250000:
                continue
            if not a: kind = "açtı"
            elif not b: kind = "kapattı"
            elif (sa > 0) != (sb > 0): kind = "yön değiştirdi"
            elif abs(sb) > abs(sa): kind = "büyüttü"
            else: kind = "küçülttü"
            side = "long" if (sb or sa) > 0 else "short"
            moves.append({"t": now, "a": k[0], "n": names.get(k[0]), "c": k[1], "k": kind, "side": side, "usd": round(d_usd), "ntl": round(nb), "px": round(px, 6), "e": (b or a).get("e")})
    moves.sort(key=lambda m: -m["usd"])
    old_moves = [m for m in prev.get("moves", []) if now - m["t"] < 7 * 86400]
    # coin bazında toplam ve saatlik geçmiş
    agg = {}
    for (a, c), x in pos_now.items():
        g = agg.setdefault(c, {"c": c, "L": 0, "S": 0, "nL": 0, "nS": 0})
        if x["sz"] > 0: g["L"] += x["ntl"]; g["nL"] += 1
        else: g["S"] += x["ntl"]; g["nS"] += 1
    top = sorted(agg.values(), key=lambda g: -(g["L"] + g["S"]))
    hist = [h for h in prev.get("hist", []) if now - h["t"] < 30 * 86400]
    snap = {"t": now, "L": round(sum(g["L"] for g in top)), "S": round(sum(g["S"] for g in top)), "c": {g["c"]: [round(g["L"]), round(g["S"])] for g in top[:20]}}
    if not hist or now - hist[-1]["t"] > 1800:
        hist.append(snap)
    out = {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "n": len(sel), "universe": len(rows),
           "traders": [{k: v for k, v in t.items() if k != "pos"} | {"pos": t.get("pos", [])[:8]} for t in sel],
           "agg": [{"c": g["c"], "L": round(g["L"]), "S": round(g["S"]), "nL": g["nL"], "nS": g["nS"]} for g in top],
           "moves": (moves + old_moves)[:300], "hist": hist,
           "posIndex": {f"{a}|{c}": x for (a, c), x in pos_now.items()}}
    with open(OUT, "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    return {"hesap": len(sel), "hareket": len(moves), "coin": len(top), "geçmiş": len(hist)}


if __name__ == "__main__":
    print(main())
