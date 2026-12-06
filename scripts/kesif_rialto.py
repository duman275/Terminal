#!/usr/bin/env python3
"""Bir kerelik keşif (2): Rialto liderlik/istatistik uç noktaları ve kullanımı. Kişisel veri yok."""
import re, urllib.request
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36", "Accept": "application/json,*/*", "Origin": "https://duman275.github.io"}
def get(u, n=8_000_000):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=25) as r:
            return r.status, r.headers.get("access-control-allow-origin"), r.read(n).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("access-control-allow-origin") if e.headers else None, (e.read(400).decode("utf-8", "replace") if e.fp else "")
    except Exception as e:  # noqa
        return 0, None, str(e)[:120]
st, c, h = get("https://app.rialto.xyz/")
js = sorted(set(re.findall(r'(?:src|href)="([^"]+\.js[^"]*)"', h)))
print("bundles", js)
for j in js:
    full = j if j.startswith("http") else "https://app.rialto.xyz/" + j.lstrip("/")
    s2, _, b = get(full)
    for kw in ["leaderboard", "terminal-backend", "/referrals", "volume"]:
        for m in list(re.finditer(re.escape(kw), b))[:6 if kw != "volume" else 3]:
            print(f"\n[{kw}] …", b[max(0, m.start() - 260): m.end() + 260].replace("\n", " "))
B = "https://rialto-terminal-backend.rialto.xyz"
for p in ["/leaderboard", "/leaderboard/stats", "/leaderboard?period=daily", "/leaderboard?period=all", "/api/leaderboard", "/api/leaderboard/stats", "/v1/leaderboard", "/leaderboard/stats?period=all", "/health"]:
    st, cors, b = get(B + p); print(f"\n{p} {st} cors={cors} len={len(b)}\n  {b[:1200]}")
for u in ["https://rialto-trade-api.rialto.xyz/tokens", "https://analytics.rialto.xyz/", "https://docs.rialto.xyz/developers/swap-api-overview.md"]:
    st, cors, b = get(u); print(f"\n{u} {st} cors={cors} len={len(b)}\n  {re.sub(r'\\s+', ' ', b)[:1500]}")
