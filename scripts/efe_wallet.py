#!/usr/bin/env python3
"""Efe Bulduk "Efe Yolda" canlı cüzdanı → data/efe_wallet.json

Kaynak: WinningCircle'ın herkese açık canlı cüzdan sayfası (winningcircle.io/canlicuzdan) ve onun
kullandığı panel.winningcircle.io/api/efe-yolda/okx adresi. Sayfa tarayıcıdan başka sitelere veri
vermediği için burada çekilir. Her çalıştırmada:
  - bakiye, açık pozisyonlar, kapanan işlemler (alış/satış geçmişi) güncellenir,
  - bakiye geçmişine bir nokta eklenir (equityLog),
  - önceki duruma göre açılan / kapanan / büyüyen / küçülen pozisyonlar "events" listesine yazılır.
main() bu çalıştırmadaki yeni olayları döndürür; scripts/alerts.py bunları telefona bildirir.
"""
import json, os, sys, time, urllib.request

URL = "https://panel.winningcircle.io/api/efe-yolda/okx"
PAGE = "https://www.winningcircle.io/canlicuzdan"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "efe_wallet.json")


def fetch():
    req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0 (portfoy-asistani)", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def sym(inst):
    return inst.split("-")[0]


def main():
    try:
        d = fetch()
    except Exception as e:  # noqa
        print("efe_wallet hata:", e, file=sys.stderr)
        return []
    if not d.get("ok"):
        print("efe_wallet: kaynak ok=false", file=sys.stderr)
        return []
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    now = int(time.time() * 1000)
    key = lambda p: f"{p.get('account')}:{p.get('instId')}:{p.get('side')}"
    old = {key(p): p for p in prev.get("positions", [])}
    new = {key(p): p for p in d.get("positions", [])}
    events = []
    if prev:  # ilk çalıştırmada her pozisyonu "yeni" saymayalım
        for k, p in new.items():
            o = old.get(k)
            if not o:
                events.append({"t": now, "type": "open", "account": p["account"], "sym": sym(p["instId"]), "side": p["side"], "lever": p.get("lever"),
                               "px": p.get("avgPx"), "ntl": p.get("notionalUsd")})
            elif o.get("pos") and abs(p["pos"] / o["pos"] - 1) > 0.05:
                events.append({"t": now, "type": "add" if p["pos"] > o["pos"] else "reduce", "account": p["account"], "sym": sym(p["instId"]), "side": p["side"],
                               "lever": p.get("lever"), "px": p.get("markPx"), "ntl": p.get("notionalUsd"), "from": o["pos"], "to": p["pos"]})
        seen_hist = {h["id"] for h in prev.get("history", [])}
        for h in d.get("history", []):
            if h["id"] not in seen_hist:
                events.append({"t": h.get("closedAt") or now, "type": "close", "account": h["account"], "sym": sym(h["instId"]), "side": h["side"],
                               "lever": h.get("lever"), "px": h.get("closePx"), "entry": h.get("avgPx"), "pnl": h.get("pnl"), "pnlRatio": h.get("pnlRatio"), "partial": h.get("partial")})
    log = prev.get("equityLog", [])
    accs = d.get("accounts") or {}
    pt = [now, round(d.get("totalEq") or 0, 2), round((accs.get("manual") or {}).get("totalEq") or 0, 2), round((accs.get("bot") or {}).get("totalEq") or 0, 2)]
    if not log or log[-1][1:] != pt[1:]:
        log.append(pt)
    out = {
        "source": PAGE, "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "updatedAt": d.get("updatedAt"),
        "totalEq": d.get("totalEq"), "startingEq": d.get("startingEq"), "change": d.get("change"), "changePct": d.get("changePct"),
        "unrealizedPnl": d.get("unrealizedPnl"), "realizedPnl": d.get("realizedPnl"),
        "holdings": d.get("holdings", []), "positions": d.get("positions", []), "history": d.get("history", []),
        "accounts": {k: {x: v.get(x) for x in ("totalEq", "startingEq", "change", "changePct", "unrealizedPnl", "realizedPnl", "updatedAt")} for k, v in accs.items()},
        "equityLog": log[-3000:], "events": (events + prev.get("events", []))[:300],
    }
    with open(OUT, "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print("efe_wallet", round(out["totalEq"] or 0), "$,", len(out["positions"]), "açık pozisyon,", len(out["history"]), "kapanan,", len(events), "yeni olay", file=sys.stderr)
    return events


if __name__ == "__main__":
    main()
