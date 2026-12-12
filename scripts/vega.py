#!/usr/bin/env python3
"""Vega · uygulama kapalıyken gözcülük (v382). derin.yml'den SAATTE BİR çalışır (döngü/bekleme yok).

Cyra'nın yardımcı baykuşu Vega'nın görevleri tarayıcıda cihazdaki özel anahtarla şifrelenip ntfy "<konu>-vega" kanalına
gönderilir. Bu betik OZEL_ANAHTAR (GitHub gizli ayarı) ile çözer (sha256("quantico-ozel|"+anahtar), AES-GCM; ozel.py ile aynı),
görevleri kontrol eder, tetiklenince ntfy bildirimi yollar. Durum (görevler, yakalananlar) data/vega.json içinde ŞİFRELİ durur;
açık metin hiçbir dosyaya ya da kayda yazılmaz. Kayda yalnızca sayılar yazılır.
Görevler: px fiyat · mv sert hareket · fd fonlama · fg korku endeksi · nw haber · tr anlatı · rsi teknik · tara piyasa taraması ·
liste yeni listeleme · radar erken sinyal · takvim makro olay · rapor sabah raporu · gece gece nöbeti.
"""
import base64, hashlib, json, os, re, sys, time, urllib.request
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda n: os.path.join(ROOT, "data", n)  # noqa
NOW = time.time()
TR = timezone(timedelta(hours=3))
UA = {"User-Agent": "Mozilla/5.0 (cybernetic-vega)"}


PUBK = ("tara", "liste", "radar", "takvim", "fg", "gece", "rapor")   # herkese açık piyasa bilgisi: bildirimde ayrıntı olabilir
PRIVMSG = {"px": "Fiyat seviyesi görevin tetiklendi.", "mv": "Sert hareket görevin tetiklendi.", "fd": "Fonlama görevin tetiklendi.",
           "rsi": "Teknik (RSI) görevin tetiklendi.", "nw": "Haber görevin tetiklendi.", "pj": "Takip ettiğin projede gelişme var.", "tr": "Anlatı görevin tetiklendi."}


def key():
    k = os.environ.get("OZEL_ANAHTAR", "").strip()
    return hashlib.sha256(b"quantico-ozel|" + k.encode()).digest() if k else None


def dec(k, d):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    return json.loads(AESGCM(k).decrypt(base64.b64decode(d["iv"]), base64.b64decode(d["ct"]), None))


def enc(k, obj):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    iv = os.urandom(12)
    return {"v": 1, "iv": base64.b64encode(iv).decode(), "ct": base64.b64encode(AESGCM(k).encrypt(iv, json.dumps(obj, ensure_ascii=False).encode(), None)).decode()}


def load(n, d):
    try:
        return json.load(open(P(n)))
    except Exception:
        return d


def get(url, data=None, timeout=20):
    req = urllib.request.Request(url, data=json.dumps(data).encode() if data is not None else None, headers={**UA, "Content-Type": "application/json"} if data is not None else UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def hl(body):
    return json.loads(get("https://api.hyperliquid.xyz/info", body))


def fx(v):
    return f"{v:,.0f}".replace(",", ".") if v >= 1000 else (f"{v:.2f}" if v >= 1 else f"{v:.6f}")


def pct(v):
    return ("+" if v >= 0 else "−") + "%" + f"{abs(v):.1f}".replace(".", ",")


def rsi(c, p=14):
    if len(c) < p + 1:
        return None
    g = l = 0.0
    for i in range(1, p + 1):
        d = c[i] - c[i - 1]
        g += max(0, d)
        l += max(0, -d)
    g /= p
    l /= p
    for i in range(p + 1, len(c)):
        d = c[i] - c[i - 1]
        g = (g * (p - 1) + max(0, d)) / p
        l = (l * (p - 1) + max(0, -d)) / p
    return 100.0 if l == 0 else 100 - 100 / (1 + g / l)


def cyra_pub():
    """Cyra/Vega şifreli dosyaları için X25519 açık anahtarı (OZEL_ANAHTAR'dan türetilir; açık anahtar gizli değildir).
    Telefon aynı özel anahtarı pa-ozel-key'den türetip içerik anahtarını açar (data/cyra_k.json)."""
    k = os.environ.get("OZEL_ANAHTAR", "").strip()
    if not k:
        return
    try:
        from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
        from cryptography.hazmat.primitives import serialization
        pr = X25519PrivateKey.from_private_bytes(hashlib.sha256(b"quantico-cyra-x|" + k.encode()).digest())
        pub = base64.b64encode(pr.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)).decode()
        if load("cyra_pub.json", {}).get("pub") != pub:
            json.dump({"v": 1, "pub": pub}, open(P("cyra_pub.json"), "w"))
            print("vega: cyra_pub yazıldı")
    except Exception as e:
        print("vega: cyra_pub hata", type(e).__name__)


def main():
    k = key()
    if not k:
        print("vega: OZEL_ANAHTAR yok, atlandı")
        return
    cyra_pub()
    nt = load("notify.json", {})
    topic = os.environ.get("NTFY_TOPIC") or nt.get("topic")
    app = nt.get("appUrl", "")
    try:
        S = dec(k, load("vega.json", {})) if load("vega.json", {}).get("ct") else {}
    except Exception:
        print("vega: durum çözülemedi (anahtar değişmiş olabilir), sıfırdan")
        S = {}
    S.setdefault("tasks", [])
    S.setdefault("log", [])
    S.setdefault("seen", {})
    S.setdefault("t", 0)
    # 1) telefondan gelen en yeni görev listesi (ntfy önbelleği ~12 sa; saatlik çalıştırma yeter)
    got = 0
    if topic:
        try:
            raw = get(f"https://ntfy.sh/{topic}-vega/json?poll=1&since=24h", timeout=25).decode()
            best = None
            for line in raw.splitlines():
                try:
                    m = json.loads(line)
                    if m.get("event") != "message":
                        continue
                    d = dec(k, json.loads(m.get("message") or "{}"))
                    if not best or d.get("t", 0) > best.get("t", 0):
                        best = d
                except Exception:
                    continue
            if best and best.get("t", 0) > S["t"]:
                old = {t["id"]: t for t in S["tasks"]}
                S["tasks"] = [{**t, "f": old.get(t["id"], {}).get("f", 0)} for t in best.get("tasks", [])][:40]
                S["t"] = best["t"]
                got = 1
        except Exception as e:  # noqa
            print("vega: ntfy okunamadı", type(e).__name__)
    tasks = [t for t in S["tasks"] if not t.get("exp") or t["exp"] / 1000 > NOW]
    # 2) veriler (yalnızca gerektiğinde)
    meta = ctx = None
    try:
        meta, ctx = hl({"type": "metaAndAssetCtxs"})
    except Exception:
        pass
    U = {}
    if meta:
        for u, c in zip(meta["universe"], ctx):
            px = float(c.get("midPx") or c.get("markPx") or 0)
            if px and not u.get("isDelisted"):
                pv = float(c.get("prevDayPx") or 0)
                U[u["name"]] = {"px": px, "ch": (px / pv - 1) * 100 if pv else None, "f": float(c.get("funding") or 0) * 24 * 365 * 100, "vol": float(c.get("dayNtlVlm") or 0)}
    X = {}
    if any(t.get("c", "").startswith("xyz:") for t in tasks):
        try:
            m2, c2 = hl({"type": "metaAndAssetCtxs", "dex": "xyz"})
            for u, c in zip(m2["universe"], c2):
                X[u["name"]] = {"px": float(c.get("midPx") or c.get("markPx") or 0)}
        except Exception:
            pass
    pxof = lambda c: (X.get(c) or U.get(c) or U.get("k" + c) or {}).get("px")  # noqa
    fired = []
    now_tr = datetime.now(TR)
    td = now_tr.strftime("%Y-%m-%d")

    def fire(t, msg, once=False):
        t["f"] = NOW
        fired.append({"t": int(NOW * 1000), "m": msg, "id": t["id"], "k": t["k"], "once": once})

    for t in tasks:
        try:
            kk = t["k"]
            last = t.get("f", 0)
            if kk == "px":
                p = pxof(t["c"])
                if p and (p >= t["v"] if t.get("op") == ">" else p <= t["v"]):
                    fire(t, f"{t['c']} {fx(p)} $: {fx(t['v'])} $ {'üstüne çıktı' if t.get('op') == '>' else 'altına indi'}.", True)
            elif kk == "mv":
                h = int(t.get("h") or 24)
                iv = "1h" if h <= 24 else "4h"
                cs = hl({"type": "candleSnapshot", "req": {"coin": t["c"], "interval": iv, "startTime": int((NOW - h * 3600) * 1000), "endTime": int(NOW * 1000)}})
                if cs and NOW - last > h * 3600:
                    ch = (float(cs[-1]["c"]) / float(cs[0]["o"]) - 1) * 100
                    if abs(ch) >= float(t["pct"]):
                        fire(t, f"{t['c']} son {h} saatte {pct(ch)} oynadı ({fx(float(cs[-1]['c']))} $).")
            elif kk == "fd":
                x = U.get(t["c"])
                if x and abs(x["f"]) >= float(t["v"]) and NOW - last > 12 * 3600:
                    fire(t, f"{t['c']} fonlaması yıllık %{x['f']:.0f} ({'longlar ödüyor' if x['f'] > 0 else 'shortlar ödüyor'}).")
            elif kk == "fg":
                fg = load("fng.json", {}).get("alt", {}).get("v")
                if fg is not None and (fg <= t["v"] if t.get("op") == "<" else fg >= t["v"]) and NOW - last > 24 * 3600:
                    fire(t, f"Korku endeksi {fg}.")
            elif kk == "nw":
                w = t.get("w", "").lower()
                for it in (load("news_live.json", {}).get("items") or [])[:60]:
                    ti = (it.get("title") or "")
                    hid = "nw:" + hashlib.sha1(ti.encode()).hexdigest()[:10]
                    if w and w in ti.lower() and NOW - float(it.get("t") or 0) < 3 * 3600 and hid not in S["seen"]:
                        S["seen"][hid] = NOW
                        fire(t, f"“{ti[:160]}”")
                        break
            elif kk == "pj":  # v394 takip edilen proje: ad tam kelime ya da @X hesabı; haber, radar, X paylaşımları, DefiLlama'da görünme, TGE
                w = str(t.get("w") or "").strip()
                if len(w) >= 3:
                    words = [x for x in ([] if t.get("nn") and t.get("kw") else [w]) + list(t.get("kw") or [])[:18] if len(str(x)) >= 3]
                    rx = re.compile(r"(^|[^a-z0-9])(" + "|".join(re.escape(str(x).lower()) for x in words) + r")([^a-z0-9]|$)", re.I)
                    hx = ("@" + str(t["x"]).lower()) if t.get("x") else None
                    RJ = load("radar.json", {})
                    src = [("n" + str(it.get("id") or it.get("title", ""))[:40], it.get("title") or "", float(it.get("t") or 0), None) for it in (load("news_live.json", {}).get("items") or [])]
                    src += [("r" + str(it.get("id")), it.get("title") or it.get("name") or "", float(it.get("t") or 0), None) for it in (RJ.get("items") or [])]
                    src += [("g" + hashlib.sha1(str(it.get("url")).encode()).hexdigest()[:10], it.get("title") or "", float(it.get("t") or 0), None) for L in (RJ.get("pj") or {}).values() for it in L]
                    src += [("x" + hashlib.sha1(str(it.get("text") or it.get("title") or "").encode()).hexdigest()[:10], str(it.get("text") or it.get("title") or ""), NOW, None) for it in (load("xfeed.json", {}).get("posts") or [])[:400] if isinstance(it, dict)]
                    src += [("e" + str(it.get("key")), f"{it.get('name')} DefiLlama'da görünüyor ({it.get('cat', '')})", float(it.get("seen") or NOW), it.get("name")) for it in (RJ.get("early", {}).get("list") or [])]
                    src += [("t" + str(it.get("key")), f"{it.get('name')} token çıkardı" + (f" ${it['sym']}" if it.get("sym") else ""), float(it.get("t") or NOW), it.get("name")) for it in (RJ.get("early", {}).get("tge") or [])]
                    hits = []
                    for hid, ti, tt, nm in src:
                        k2 = "pj:" + hid
                        if k2 in S["seen"] or NOW - tt > 4 * 86400:
                            continue
                        if rx.search(nm or ti) or (hx and hx in ti.lower()):
                            S["seen"][k2] = NOW
                            hits.append(ti[:150])
                    if hits:
                        fire(t, f"⭐ {w}: " + " · ".join(hits[:3]))
            elif kk == "tr":
                for th in load("trend.json", {}).get("themes") or []:
                    if (th["id"] == t.get("id") or t.get("id", "") in th["name"].lower()) and th["mom"] >= 2.5 and th["c24"] >= 4 and NOW - last > 48 * 3600:
                        fire(t, f"{th['name']} ısınıyor: 24 sa {th['c24']} bahis (normalin ~{th['mom']:.1f} katı).")
            elif kk == "rsi":
                ms = {"1h": 3600, "4h": 14400, "1d": 86400}[t.get("tf", "4h")]
                cs = hl({"type": "candleSnapshot", "req": {"coin": t["c"], "interval": t.get("tf", "4h"), "startTime": int((NOW - ms * 120) * 1000), "endTime": int(NOW * 1000)}})
                r = rsi([float(x["c"]) for x in cs])
                if r is not None and (r <= t["v"] if t.get("op") == "<" else r >= t["v"]) and NOW - last > 12 * 3600:
                    fire(t, f"{t['c']} {t.get('tf')} RSI {r:.0f}: {'aşırı satım' if t.get('op') == '<' else 'aşırı alım'} bölgesinde.")
            elif kk == "tara":
                hits = sorted([(c, x["ch"]) for c, x in U.items() if x["vol"] >= 5e6 and x["ch"] is not None and abs(x["ch"]) >= float(t.get("pct") or 12) and NOW - S["seen"].get("tara:" + c, 0) > 86400], key=lambda y: -abs(y[1]))[:4]
                if hits:
                    for c, _ in hits:
                        S["seen"]["tara:" + c] = NOW
                    fire(t, "Büyük hareket: " + ", ".join(f"{c} {pct(v)}" for c, v in hits) + ".")
            elif kk == "liste":
                names = sorted(U)
                kn = S.get("known")
                if kn and len(names) > 50:
                    nw = [c for c in names if c not in kn]
                    if nw:
                        fire(t, "Hyperliquid'e yeni listelendi: " + ", ".join(nw[:6]) + ".")
                if len(names) > 50:
                    S["known"] = names
            elif kk == "radar":
                RJ = load("radar.json", {})
                L = [x for x in (RJ.get("early", {}).get("list") or []) if x.get("sc", 0) >= float(t.get("sc") or 6) and x.get("ok") is not False]
                new = [x for x in L if "rd:" + x["key"] not in S["seen"]]
                # v392: tokensiz haber adayları (tur/testnet/puan) ve radardaki projenin TGE'si
                N = [x for x in (RJ.get("items") or []) if not x.get("tok") and x.get("ok") is not False and x.get("sc", 0) >= (5 if x.get("k") == "firsat" else min(float(t.get("sc") or 6), 6))
                     and NOW - x.get("t", 0) < 3 * 86400 and "rn:" + x["id"] not in S["seen"]]
                T = [x for x in (RJ.get("early", {}).get("tge") or []) if "rt:" + x["key"] not in S["seen"]]
                msg = []
                if new:
                    msg.append("Yeni erken sinyal (tokensiz): " + ", ".join(f"{x['name']} ({x.get('stg', '?')} dönem, puan {x['sc']})" for x in new[:3]))
                if N:
                    msg.append("Tokensiz airdrop adayı: " + ", ".join(f"{x['name']} ({x.get('stg', '?')} dönem, puan {x['sc']})" for x in N[:3]))
                if T:
                    msg.append("TGE yaptı: " + ", ".join(x["name"] + (f" (${x['sym']})" if x.get("sym") else "") for x in T[:3]) + " · airdrop hakkını kontrol et")
                if S.get("radarInit") and S.get("radarInit2") and msg:
                    fire(t, " · ".join(msg) + ".")
                for x in L:
                    S["seen"]["rd:" + x["key"]] = NOW
                for x in N:
                    S["seen"]["rn:" + x["id"]] = NOW
                for x in T:
                    S["seen"]["rt:" + x["key"]] = NOW
                S["radarInit"] = S["radarInit2"] = 1
            elif kk == "takvim":
                tm = (now_tr + timedelta(days=1)).strftime("%Y-%m-%d")
                up = [e for e in (load("intel.json", {}).get("events") or []) if e.get("date") in (td, tm) and "ev:" + e["date"] + e.get("title", "")[:40] not in S["seen"]]
                if up and 7 <= now_tr.hour < 23:
                    for e in up:
                        S["seen"]["ev:" + e["date"] + e.get("title", "")[:40]] = NOW
                    fire(t, " · ".join(("Bugün: " if e["date"] == td else "Yarın: ") + e["title"][:120] for e in up[:3]))
            elif kk == "rapor":
                if now_tr.hour >= int(t.get("h") or 9) and S.get("rep") != td and now_tr.hour < 13:
                    S["rep"] = td
                    bits = [f"{c} {fx(U[c]['px'])} $ ({pct(U[c]['ch'])})" for c in ("BTC", "ETH", "HYPE") if c in U and U[c]["ch"] is not None]
                    mv = sorted([(c, x["ch"]) for c, x in U.items() if x["vol"] >= 1e7 and x["ch"] is not None], key=lambda y: -abs(y[1]))[:3]
                    fg = load("fng.json", {}).get("alt", {}).get("v")
                    fire(t, "Sabah gözcü raporu: " + ", ".join(bits) + "." + (" En çok oynayanlar: " + ", ".join(f"{c} {pct(v)}" for c, v in mv) + "." if mv else "") + (f" Korku endeksi {fg}." if fg is not None else ""))
            elif kk == "gece":
                n = S.setdefault("night", {})
                if 0 <= now_tr.hour < 7:
                    for c in ("BTC", "ETH"):
                        p = pxof(c)
                        if p:
                            r = n.setdefault(c, {"d": td, "o": p, "lo": p, "hi": p})
                            if r["d"] != td:
                                r.update({"d": td, "o": p, "lo": p, "hi": p})
                            r["lo"], r["hi"] = min(r["lo"], p), max(r["hi"], p)
                elif now_tr.hour >= 7 and n and S.get("nightRep") != td:
                    S["nightRep"] = td
                    msg = []
                    for c, r in n.items():
                        if r.get("d") == td:
                            rng = (r["hi"] / r["lo"] - 1) * 100
                            if rng >= 2.5:
                                msg.append(f"{c} gece {fx(r['lo'])}–{fx(r['hi'])} $ arasında %{rng:.1f} oynadı")
                    if msg:
                        fire(t, "Gece nöbeti: " + "; ".join(msg) + ".")
                    S["night"] = {}
        except Exception as e:  # noqa
            print("vega: görev hatası", type(e).__name__)
    S["tasks"] = [t for t in tasks if not any(f["id"] == t["id"] and f["once"] for f in fired)]
    S["log"] = (fired + S["log"])[:60]
    S["seen"] = {a: b for a, b in S["seen"].items() if NOW - b < 30 * 86400}
    try:
        prev = dec(k, load("vega.json", {})) if load("vega.json", {}).get("ct") else None
    except Exception:
        prev = None
    # 3) bildirim (gece TSİ 00-07 yalnızca sert hareket ve tamamlanan fiyat seviyesi)
    sent = 0
    for f in fired[:4]:
        if 0 <= now_tr.hour < 7 and f["k"] not in ("px", "mv", "tara"):
            continue
        if not topic or os.environ.get("CYRA_DRY"):
            continue
        try:
            # gizlilik (konu v385 ten beri gizli ayarda, yine de): kişisel görevlerin (seviye, coin,
            # anahtar kelime) ayrıntısı bildirime yazılmaz, yalnızca şifreli data/vega.json günlüğünde kalır
            msg = f["m"][:300] if f["k"] in PUBK else PRIVMSG.get(f["k"], "Görevlerinden biri tetiklendi.") + " Ayrıntı uygulamada (Cyra → Vega)."
            payload = {"topic": topic, "title": "Vega (Cyra'nın gözcüsü)", "message": msg, "tags": ["owl"], "priority": 4 if f["k"] in ("px", "mv") else 3, "click": (app + "#cyra") if app else ""}
            get("https://ntfy.sh/", payload)
            sent += 1
        except Exception as e:  # noqa
            print("vega: bildirim hatası", type(e).__name__)
    # yalnızca durum değiştiyse yaz (şifreleme her seferinde farklı çıktı üretir; gereksiz bot commit'i olmasın)
    if prev is not None and {**prev, "at": 0} == {**json.loads(json.dumps(S)), "at": 0}:
        print(f"vega: değişiklik yok · görev {len(S['tasks'])}, yeni liste {got}, yakalanan {len(fired)}, bildirim {sent}")
        return
    S["at"] = int(NOW * 1000)
    json.dump(enc(k, S), open(P("vega.json"), "w"), separators=(",", ":"))
    print(f"vega: görev {len(S['tasks'])}, yeni liste {got}, yakalanan {len(fired)}, bildirim {sent}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa
        print("vega: hata", type(e).__name__, file=sys.stderr)
