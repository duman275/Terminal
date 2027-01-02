#!/usr/bin/env python3
"""data/intel.json şemasını doğrular. Hata varsa sıfırdan farklı kodla çıkar."""
import json, sys, os, re

P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "intel.json")
errs = []


def need(cond, msg):
    if not cond:
        errs.append(msg)


try:
    d = json.load(open(P))
except Exception as e:  # noqa
    print("JSON okunamadı:", e)
    sys.exit(1)

DATE = re.compile(r"^\d{4}-\d{2}-\d{2}")
need(DATE.match(d.get("updated", "")), "updated ISO tarih olmalı")
need(isinstance(d.get("summary"), str) and len(d["summary"]) > 40, "summary metni eksik")
st = d.get("stance") or {}
need(isinstance(st.get("score"), (int, float)) and -1 <= st["score"] <= 1, "stance.score -1..1 olmalı")
need(st.get("label"), "stance.label eksik")
for f in d.get("forecasts", []):
    need(f.get("asset") in ("BTC", "ETH"), f"forecast asset: {f}")
    need(DATE.match(f.get("date", "")), f"forecast date: {f}")
    need(all(isinstance(f.get(k), (int, float)) for k in ("bear", "base", "bull")), f"forecast değerleri: {f}")
    need(f.get("bear", 0) <= f.get("base", 0) <= f.get("bull", 0), f"bear<=base<=bull değil: {f}")
    need(abs(sum(f.get(k, 0) for k in ("pBear", "pBase", "pBull")) - 100) < 0.5, f"olasılıklar 100 etmiyor: {f}")
need(len([f for f in d.get("forecasts", []) if f.get("asset") == "BTC"]) >= 2, "en az 2 BTC öngörüsü gerekli")
for a in d.get("analysts", []):
    need(a.get("id") and a.get("name") and isinstance(a.get("summary"), str), f"analist kaydı eksik: {a.get('name')}")
    need(a.get("stance") in (None, -2, -1, 0, 1, 2), f"analist stance geçersiz: {a.get('name')}")
    for s in a.get("sources", []):
        need(str(s.get("url", "")).startswith("http"), f"kaynak url: {a.get('name')}")
for n in d.get("news", []):
    need(n.get("title") and str(n.get("url", "")).startswith("http") and DATE.match(n.get("date", "")), f"haber eksik: {n.get('title')}")
for t in d.get("trackRecord", []):
    need(t.get("outcome") in ("hit", "miss", "open") and t.get("analyst") and t.get("call"), f"karne kaydı: {t}")
for e in d.get("events", []):
    need(DATE.match(e.get("date", "")) and e.get("title"), f"olay: {e}")

for r in d.get("agentReports", []):
    need(r.get("agent") in ("makro", "dongu_opsiyon", "airdrop_perp", "hisse", "risk", "haber", "koordinator"), f"ajan raporu agent: {r.get('agent')}")
    need(isinstance(r.get("summary"), str) and r["summary"], f"ajan raporu özet: {r.get('agent')}")
    for s_ in r.get("sources", []):
        need(str(s_.get("url", "")).startswith("http"), f"ajan raporu kaynak: {r.get('agent')}")

for x_ in d.get("xPosts", []):
    need(x_.get("handle") and x_.get("text") and DATE.match(x_.get("date", "")), f"X paylaşımı eksik: {x_}")
    need(not x_.get("url") or str(x_["url"]).startswith("http"), f"X paylaşımı url: {x_}")
for k_, v_ in (d.get("sentiment") or {}).items():
    need(k_ in ("kripto", "memecoin", "abd", "bist", "airdrop"), f"duygu anahtarı: {k_}")
    need(isinstance(v_.get("score"), (int, float)) and -1 <= v_["score"] <= 1, f"duygu skoru -1..1: {k_}")

sp_ = d.get("spx")
if sp_:
    need(isinstance(sp_.get("summary"), str) and sp_["summary"], "spx özet")
    need(sp_.get("score") is None or (isinstance(sp_["score"], (int, float)) and -1 <= sp_["score"] <= 1), "spx skoru -1..1")
    for x_ in sp_.get("shitposts", []) + sp_.get("murad", []):
        need(str(x_.get("url", "")).startswith("http") and x_.get("text"), f"spx paylaşımı: {x_}")

if errs:
    print("\n".join(errs))
    sys.exit(1)
print("intel.json geçerli:", len(d.get("news", [])), "haber,", len(d.get("analysts", [])), "analist,", len(d.get("forecasts", [])), "öngörü")
