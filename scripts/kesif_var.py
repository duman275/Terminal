#!/usr/bin/env python3
"""Bir kerelik keşif (2): Entropy grafik verileri, varmonitor.xyz veri kaynağı, varfunding, Variational API imzalama belgesi. Kişisel veri yok."""
import json, re, urllib.request
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36", "Accept": "*/*", "Origin": "https://duman275.github.io"}
def get(u, n=4_000_000):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=25) as r:
            return r.status, r.headers.get("access-control-allow-origin"), r.read(n).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, None, (e.read(300).decode("utf-8", "replace") if e.fp else "")
    except Exception as e:  # noqa
        return 0, None, str(e)[:120]
K = "EeijgKLiTdGTIYvPCp32X2"; B = "https://api.entropydata.co/public/sites/variational.entropyadvisors.com"
st, cors, html = get("https://variational.entropyadvisors.com/")
ids = sorted(set(re.findall(r"charts/([0-9a-f-]{36})", html)))
print("ENTROPY chart ids:", ids)
for t in re.findall(r'"title":"([^"]{3,80})"', html)[:40]: print("  baslik:", t)
for cid in ids:
    st, cors, b = get(f"{B}/charts/{cid}/data?limit=5&offset=0&key={K}")
    print(f"\n-- chart {cid} {st} cors={cors}"); print("  ", b[:900])
for p in ["/charts", "", "/datasets", "/queries"]:
    st, cors, b = get(f"{B}{p}?key={K}"); print(f"\nENTROPY {p or '/'} {st} cors={cors} {b[:300]}")
print("\n### varmonitor.xyz")
st, cors, h = get("https://varmonitor.xyz/"); print(st, cors); print(re.sub(r"\s+", " ", h)[:2500])
for src in re.findall(r'(?:src|href)="([^"]+)"', h)[:30]:
    full = src if src.startswith("http") else "https://varmonitor.xyz/" + src.lstrip("/")
    if not re.search(r"\.(js|json)(\?|$)", full): print("  link:", full); continue
    st2, c2, b2 = get(full); print("  script:", full, st2, len(b2))
    for u in sorted(set(re.findall(r"https?://[A-Za-z0-9._/?=&%:-]+", b2)))[:60]: print("     ", u[:180])
    for m in sorted(set(re.findall(r'["\'`](/(?:api|data)[A-Za-z0-9_./?=&-]*)["\'`]', b2)))[:30]: print("     REL", m)
print("\n### varfunding")
for u in ["https://varfunding.xyz/api/funding?exchanges=variational", "https://varfunding.xyz/api/funding?exchanges="]:
    st, cors, b = get(u); print(u, st, cors, b[:700])
print("\n### Variational API belgeleri (.md)")
for u in ["https://docs.variational.io/api-documentation/usage.md", "https://docs.variational.io/api-documentation/overview.md", "https://docs.variational.io/api-documentation/examples.md", "https://docs.variational.io/api-documentation/endpoint-reference.md"]:
    st, cors, b = get(u); print(f"\n-- {u} {st}"); print(b[:5000])
