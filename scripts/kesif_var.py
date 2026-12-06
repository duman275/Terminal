#!/usr/bin/env python3
"""Bir kerelik keşif (elle çalıştırılır): Variational verisi sunan sitelerin veri kaynaklarını ve Variational API alanlarını listeler.
Kişisel veri okumaz/yazdırmaz; yalnızca herkese açık sayfalar ve uç noktalar."""
import json, re, urllib.request

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36", "Accept": "*/*"}

def get(u, n=3_000_000):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=25) as r:
            return r.status, r.headers.get("content-type", ""), r.headers.get("access-control-allow-origin"), r.read(n).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, "", None, e.read(400).decode("utf-8", "replace") if e.fp else ""
    except Exception as e:  # noqa
        return 0, "", None, str(e)[:120]

SITES = ["https://variationalmonitor.github.io/", "https://varmonitor.xyz/", "https://www.varmonitor.xyz/", "https://varfunding.xyz/", "https://www.variational.money/",
         "https://entropyadvisors.com/", "https://variational.entropyadvisors.com/", "https://stats.variational.io/", "https://omni.variational.io/stats"]
URLRE = re.compile(r"https?://[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]+")
for s in SITES:
    st, ct, cors, body = get(s)
    print(f"\n### {s} -> {st} {ct[:40]} cors={cors} len={len(body)}")
    if st != 200:
        continue
    srcs = re.findall(r'(?:src|href)="([^"]+\.(?:js|json)[^"]*)"', body)
    urls = set(u for u in URLRE.findall(body) if re.search(r"api|json|data|supabase|graphql|dune|stats|variational", u, re.I))
    for js in srcs[:25]:
        full = js if js.startswith("http") else s.rstrip("/") + "/" + js.lstrip("/")
        st2, _, _, b2 = get(full)
        if st2 == 200:
            urls |= set(u for u in URLRE.findall(b2) if re.search(r"api|json|supabase|graphql|dune|stats|variational|\.csv", u, re.I))
            for m in re.findall(r'["\'`](/(?:api|data)[A-Za-z0-9_./?=&-]*)["\'`]', b2)[:30]:
                urls.add("REL " + m)
    for u in sorted(urls)[:80]:
        print("  ", u[:200])

print("\n### Variational resmi API (eski, anahtarsız)")
for p in ["/metadata/v2/stats", "/metadata/stats"]:
    st, ct, cors, body = get("https://omni-client-api.prod.ap-northeast-1.variational.io" + p)
    print(p, st, "cors=", cors, len(body))
    try:
        d = json.loads(body); print(" ust anahtarlar:", list(d)[:30])
        L = d.get("listings") or d.get("markets") or []
        if L: print(" ilk piyasa:", json.dumps(L[0])[:1500])
        print(" ozet:", {k: d[k] for k in d if k not in ("listings", "markets")} if isinstance(d, dict) else "")
    except Exception as e:  # noqa
        print(" json degil:", body[:200])

print("\n### Yeni API (anahtarlı) host denemeleri")
for h in ["https://api.omni.testnet.variational.io", "https://api.omni.variational.io", "https://api.variational.io", "https://api.testnet.variational.io"]:
    for p in ["/v1/tickers", "/v1/instruments"]:
        st, ct, cors, body = get(h + p)
        print(h + p, st, "cors=", cors, body[:160].replace("\n", " "))

print("\n### API belgeleri: kimlik doğrulama")
for u in ["https://docs.variational.io/api-documentation/usage", "https://docs.variational.io/api-documentation/overview", "https://docs.variational.io/api-documentation/examples"]:
    st, ct, cors, body = get(u)
    txt = re.sub(r"<[^>]+>", " ", body); txt = re.sub(r"\s+", " ", txt)
    print(f"\n-- {u} {st}")
    c = 0
    for m in re.finditer(r"(?i)(header|x-[a-z-]+|signature|hmac|api[ _-]?key|secret|timestamp|base url|https://api[^ ]*|/v1/[a-z_/{}]+)", txt):
        a = max(0, m.start() - 80); print("  …", txt[a:m.end() + 120])
        c += 1
        if c > 45: break
