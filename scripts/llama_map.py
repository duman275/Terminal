#!/usr/bin/env python3
"""CoinGecko kimliği → DefiLlama protokol adresi eşlemesi → data/llama_map.json

Uygulamadaki arama ekranı, aranan coinin gelir/geri alım verisini (api.llama.fi/summary/fees/{slug})
ve token kilit açılım takvimini (defillama-datasets.llama.fi/emissions/{slug}) bulmak için bu küçük
eşlemeyi kullanır; böylece telefonda 7 MB'lık protokol listesini indirmek gerekmez.
"""
import json, os, re, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "llama_map.json")


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "portfoy-asistani"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.load(r)


def main():
    d = get("https://api.llama.fi/lite/protocols2")
    protos = get("https://api.llama.fi/protocols")
    m = {}
    # gecko kimliği çoğu zaman ana protokolde (parent#uniswap, parent#pump …) durur; onlar önceliklidir
    for p in d.get("parentProtocols", []):
        if p.get("gecko_id"):
            m[p["gecko_id"]] = [p["id"].replace("parent#", ""), float("inf")]
    for p in protos:
        g = p.get("gecko_id")
        if not g:
            continue
        parent = (p.get("parentProtocol") or "").replace("parent#", "")
        slug = parent or p.get("slug") or re.sub(r"[^a-z0-9]+", "-", p["name"].lower()).strip("-")
        best = m.get(g)
        # aynı coine ait birden çok protokol varsa en yüksek TVL'li olanın (ya da ana protokolün) adresi
        if not best or (p.get("tvl") or 0) > best[1]:
            m[g] = [slug, p.get("tvl") or 0]
    out = {g: v[0] for g, v in sorted(m.items())}
    with open(OUT, "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    print("llama_map", len(out), "coin", os.path.getsize(OUT), "bayt")
    return out


if __name__ == "__main__":
    main()
