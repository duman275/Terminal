#!/usr/bin/env python3
"""Bir kerelik keşif: Rialto (Robinhood Chain) uygulamasının ve belgelerinin herkese açık API'leri. Kişisel veri yok."""
import re, urllib.request
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36", "Accept": "*/*", "Origin": "https://duman275.github.io"}
def get(u, n=6_000_000):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=25) as r:
            return r.status, r.headers.get("access-control-allow-origin"), r.read(n).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("access-control-allow-origin") if e.headers else None, (e.read(400).decode("utf-8", "replace") if e.fp else "")
    except Exception as e:  # noqa
        return 0, None, str(e)[:120]
URLRE = re.compile(r"https?://[A-Za-z0-9._~:/?#@!$&+,;=%-]+")
for site in ["https://app.rialto.xyz/", "https://app.rialto.xyz/leaderboard", "https://rialto.xyz/", "https://rialto.network/"]:
    st, cors, h = get(site); print(f"\n### {site} {st} cors={cors} len={len(h)}")
    if st != 200: print(h[:300]); continue
    js = sorted(set(re.findall(r'(?:src|href)="([^"]+\.js[^"]*)"', h)))
    urls = set(URLRE.findall(h)); rel = set()
    base = re.match(r"https?://[^/]+", site).group(0)
    for j in js[:40]:
        full = j if j.startswith("http") else base + "/" + j.lstrip("/")
        s2, _, b = get(full)
        if s2 != 200: continue
        urls |= set(URLRE.findall(b))
        rel |= set(re.findall(r'["\'`](/(?:api|v1|v2|leaderboard|stats|volume|referral|user|points)[A-Za-z0-9_./?=&${}-]*)["\'`]', b))
        for m in re.findall(r'0x[0-9a-fA-F]{40}', b)[:0]: pass
    keep = [u for u in urls if re.search(r"api|rpc|graphql|indexer|leaderboard|stats|supabase|subgraph|goldsky|envio|ponder|rialto", u, re.I) and not re.search(r"\.(png|svg|jpg|woff2?|css)(\?|$)", u)]
    for u in sorted(keep)[:80]: print("  ", u[:200])
    for r in sorted(rel)[:60]: print("   REL", r[:160])
print("\n### docs")
for u in ["https://docs.rialto.xyz/llms.txt", "https://docs.rialto.xyz/", "https://docs.rialto.xyz/api.md"]:
    st, cors, b = get(u); print(f"\n-- {u} {st} cors={cors}"); print(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", b))[:4000])
