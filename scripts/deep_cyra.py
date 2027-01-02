#!/usr/bin/env python3
"""Cybernetic · gece/gündüz nöbeti (v363). derin.yml'in deep_* adımıyla SAATTE BİR çalışır (ayrı iş akışı, döngü ya da bekleme yok).

Uygulama kapalıyken de piyasanın ve gündemin takibi için yalnızca HERKESE AÇIK piyasa verisiyle günlük tutar:
  - BTC/ETH/SOL/HYPE fiyatı (Hyperliquid), korku endeksi (data/fng.json), önemli haberler (data/news_live.json; aynı işte az önce yazıldı)
  - olaylar: 1 sa'te BTC/ETH >= %3 (diğerleri %5), 4 sa'te %5/%8, korku endeksi bandı değişimi, önem >= 7,5 yeni haber
  - kendi tahmin defteri: 6 saatte bir 24 sa yön tahmini (ivme + aşırı hareket + korku endeksi), 24 sa sonra puanlanır,
    özellik ağırlıkları isabete göre güncellenir ("öğrenme")
  - bildirim (ntfy, konu data/notify.json): sabah özeti (TSİ 07-11 arası ilk çalıştırma), akşam özeti (TSİ 20-23), korku endeksi
    bandı değişimi, çok sert hareket (1 sa %5 / 4 sa %8). Fiyat ve haber bildirimleri alerts.py'de de olduğu için diğerleri yalnızca günlüğe.
    Gece (TSİ 00-07) yalnızca çok sert hareket bildirilir.
Çıktı data/cyra_gece.json (herkese açık; kişisel veri, adres, isim YOK). Uygulama açılınca "sen yokken" özetini buradan anlatır.
Kayıtlara yalnızca sayılar yazılır.
"""
import json, os, sys, time, urllib.request
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, "data", *a)  # noqa
UA = {"User-Agent": "Mozilla/5.0 (cybernetic-cyra)"}
NOW = int(time.time())
TR = timezone(timedelta(hours=3))
COINS = ["BTC", "ETH", "SOL", "HYPE"]


def load(n, d):
    try:
        return json.load(open(P(n)))
    except Exception:
        return d


def post(url, body, timeout=25):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={**UA, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def prices():
    meta, ctx = post("https://api.hyperliquid.xyz/info", {"type": "metaAndAssetCtxs"})
    out = {}
    for u, c in zip(meta["universe"], ctx):
        if u["name"] in COINS:
            px = float(c.get("midPx") or c.get("markPx") or 0)
            if px > 0:
                out[u["name"]] = {"px": px, "fund": float(c.get("funding") or 0)}
    return out


def band(v):
    return None if v is None else 0 if v < 25 else 1 if v < 47 else 2 if v < 55 else 3 if v < 76 else 4


BANDS = ["aşırı korku", "korku", "nötr", "açgözlülük", "aşırı açgözlülük"]


def pct(a, b):
    return (a / b - 1) * 100 if a and b else None


def fp(x):
    s = f"{x:+.1f}".replace(".", ",")
    return "%" + s if not s.startswith(("+", "-")) else s[0] + "%" + s[1:]


def fpx(x):
    return f"{x:,.0f}".replace(",", ".") if x >= 100 else f"{x:.2f}".replace(".", ",")


def main():
    st = load("cyra_gece.json", {})
    st.setdefault("v", 1); st.setdefault("h", []); st.setdefault("ev", []); st.setdefault("fc", []); st.setdefault("sent", {})
    st.setdefault("w", {"mom": 1.0, "rev": 1.0, "fng": 1.0}); st.setdefault("did", {"runs": 0, "news": 0, "fc": 0, "hit": 0, "push": 0})
    did = st["did"]
    topic = os.environ.get("NTFY_TOPIC") or load("notify.json", {}).get("topic")
    app = load("notify.json", {}).get("appUrl")
    try:
        px = prices()
    except Exception as e:  # noqa
        print("cyra: fiyat alınamadı", type(e).__name__)
        px = {}
    fngd = load("fng.json", {})
    fng = (fngd.get("alt") or {}).get("v")
    news = [n for n in (load("news_live.json", {}).get("items") or []) if NOW - int(n.get("t") or 0) < 12 * 3600]   # iş 4–8 saat gecikebiliyor
    tone = sum(n.get("tone") or 0 for n in news) / len(news) if news else 0
    H = st["h"]
    if px:
        H.append({"t": NOW, "px": {k: round(v["px"], 6) for k, v in px.items()}, "fng": fng, "tone": round(tone, 2), "nn": len(news)})
    H[:] = [x for x in H if NOW - x["t"] < 8 * 86400][-200:]
    did["runs"] += 1
    ev = st["ev"]
    seen = {e["id"] for e in ev}
    pushq = []
    nowtr = datetime.now(TR)
    if os.environ.get("CYRA_TRH"):  # yalnızca yerel test: saati taklit et
        nowtr = nowtr.replace(hour=int(os.environ["CYRA_TRH"]))
    night = nowtr.hour < 7

    def add(id_, k, title, text, sev=1):
        if id_ in seen:
            return False
        seen.add(id_)
        ev.append({"id": id_, "t": NOW, "k": k, "title": title, "text": text, "sev": sev})
        return True

    def ago(sec):
        best = None
        for x in H[:-1]:
            if NOW - x["t"] >= sec - 900 and (best is None or x["t"] > best["t"]):
                best = x
        return best

    # 1) fiyat hareketleri
    h1, h4 = ago(3600), ago(4 * 3600)
    for c, v in px.items():
        big = c in ("BTC", "ETH")
        for ref, lim, lim2, lbl in ((h1, 3 if big else 5, 5 if big else 8, "1 saatte"), (h4, 5 if big else 8, 8 if big else 12, "4 saatte")):
            d = pct(v["px"], (ref or {}).get("px", {}).get(c))
            if d is not None and abs(d) >= lim:
                key = f"mv:{c}:{lbl}:{'u' if d > 0 else 'd'}:{NOW // (6 * 3600)}"
                sev = 3 if abs(d) >= lim2 else 2
                txt = f"{c} {lbl} {fp(d)} ({fpx(v['px'])} $)."
                if v["fund"]:
                    fr = f"{v['fund'] * 100:.4f}".replace(".", ",")
                    txt += f" Saatlik fonlama %{fr}."
                if add(key, "move", f"{c} {'yükseldi' if d > 0 else 'düştü'}", txt, sev) and sev >= 3:
                    pushq.append((f"Cybernetic · {c} sert {'yükseliş' if d > 0 else 'düşüş'}", txt, 4))
    # 2) korku endeksi bandı
    prev_f = next((x.get("fng") for x in reversed(H[:-1]) if x.get("fng") is not None), None)
    if fng is not None and prev_f is not None and band(fng) != band(prev_f):
        txt = f"Korku endeksi {prev_f} → {fng}: {BANDS[band(prev_f)]} → {BANDS[band(fng)]}."
        if add(f"fng:{NOW // 3600}", "fng", "Korku endeksi değişti", txt, 2) and not night:
            pushq.append(("Cybernetic · piyasa havası değişti", txt, 3))
    # 3) önemli haberler (yalnızca günlüğe; alerts.py ayrıca bildirir)
    for n in sorted(news, key=lambda n: -(n.get("imp") or 0)):
        if (n.get("imp") or 0) >= 7.5:
            if add("nw:" + str(n.get("id")), "news", (n.get("title") or "")[:200], "; ".join((n.get("why") or [])[:3]), 2 if n["imp"] >= 8.5 else 1):
                did["news"] += 1
                ev[-1]["url"] = n.get("url") if str(n.get("url", "")).startswith("http") else None
                ev[-1]["tone"] = n.get("tone") or 0
    # 4) tahmin defteri: puanla, sonra (6 saatte bir) yeni tahmin
    FC = st["fc"]
    W = st["w"]
    for f in FC:
        if f.get("ok") is None and NOW - f["t"] >= 24 * 3600 - 900:
            now_px = (px.get(f["c"]) or {}).get("px")
            if now_px:
                r = pct(now_px, f["px"])
                f["r"] = round(r, 2)
                f["ok"] = (r > 0) == (f["dir"] > 0)
                did["hit"] += 1 if f["ok"] else 0
                for k, sgn in (f.get("feat") or {}).items():
                    if sgn:
                        good = (sgn > 0) == (r > 0)
                        W[k] = round(min(2.5, max(0.2, W.get(k, 1) * (1.06 if good else 0.94))), 3)
    if px and (not FC or NOW - max(f["t"] for f in FC) >= 6 * 3600 - 600) and h4:
        for c in COINS:
            v = px.get(c)
            r4 = pct((v or {}).get("px"), h4["px"].get(c))
            if r4 is None:
                continue
            feat = {"mom": 1 if r4 > 0.6 else -1 if r4 < -0.6 else 0,
                    "rev": -1 if r4 > 4 else 1 if r4 < -4 else 0,
                    "fng": 1 if (fng or 50) < 20 else -1 if (fng or 50) > 80 else 0}
            sc = sum(W.get(k, 1) * s for k, s in feat.items())
            if abs(sc) < 0.6:
                continue
            FC.append({"t": NOW, "c": c, "px": v["px"], "dir": 1 if sc > 0 else -1, "conf": round(min(0.9, 0.5 + abs(sc) / 6), 2), "feat": feat})
            did["fc"] += 1
    FC[:] = [f for f in FC if NOW - f["t"] < 21 * 86400][-160:]
    # 5) sabah / akşam özeti
    day = nowtr.strftime("%Y-%m-%d")

    def digest(since):
        ref = None
        for x in H:
            if x["t"] >= NOW - since:
                ref = x
                break
        parts = []
        if ref and px:
            parts.append(", ".join(f"{c} {fp(pct(px[c]['px'], ref['px'].get(c)))}" for c in ("BTC", "ETH", "HYPE") if c in px and ref["px"].get(c)))
        if fng is not None:
            parts.append(f"korku endeksi {fng} ({BANDS[band(fng)]})")
        imp = [e for e in ev if e["k"] == "news" and e["t"] >= NOW - since and e["sev"] >= 2]
        if imp:
            parts.append(f"{len(imp)} önemli haber")
        mv = [e for e in ev if e["k"] == "move" and e["t"] >= NOW - since]
        if mv:
            cs = sorted({e["title"].split()[0] for e in mv})
            parts.append("sert hareket: " + ", ".join(cs))
        return "; ".join(p for p in parts if p) + "."

    if 7 <= nowtr.hour < 11 and st["sent"].get("morn") != day:
        st["sent"]["morn"] = day
        txt = "Gece boyunca piyasayı izledim: " + digest(10 * 3600) + " Ayrıntılar uygulamada."
        add("dg:m:" + day, "digest", "Sabah özeti", txt, 1)
        pushq.append(("Cybernetic · günaydın, gece neler oldu", txt, 3))
    if 20 <= nowtr.hour < 23 and st["sent"].get("eve") != day:
        st["sent"]["eve"] = day
        txt = "Bugünü özetledim: " + digest(14 * 3600)
        add("dg:e:" + day, "digest", "Akşam özeti", txt, 1)
        pushq.append(("Cybernetic · günün özeti", txt, 2))
    if night:
        pushq = [q for q in pushq if q[2] >= 4]
    for title, body, pr in pushq[:3]:
        if not topic or os.environ.get("CYRA_DRY"):
            print("cyra: (kuru) bildirim atlandı")
            continue
        try:
            payload = json.dumps({"topic": topic, "title": title, "message": body, "tags": ["sparkles"], "click": app, "priority": pr}).encode()
            urllib.request.urlopen(urllib.request.Request("https://ntfy.sh/", data=payload, headers={**UA, "Content-Type": "application/json"}), timeout=20).read()
            did["push"] += 1
        except Exception as e:  # noqa
            print("cyra: bildirim hatası", type(e).__name__)
    ev[:] = [e for e in ev if NOW - e["t"] < 8 * 86400][-300:]
    for k in list(st["sent"]):
        if k not in ("morn", "eve"):
            st["sent"].pop(k)
    st["asOf"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    json.dump(st, open(P("cyra_gece.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"cyra: {len(H)} ölçüm, {len(ev)} olay, {len(FC)} tahmin, bildirim {len(pushq[:3])}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa
        print("cyra: hata", type(e).__name__, file=sys.stderr)
