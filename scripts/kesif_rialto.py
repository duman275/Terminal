#!/usr/bin/env python3
"""Bir kerelik keşif (3): Rialto router adresleri ve router kayıt belgesi. Kişisel veri yok."""
import re, urllib.request
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"}
def get(u):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=25) as r: return r.read(8_000_000).decode("utf-8", "replace")
    except Exception as e: return str(e)  # noqa
h = get("https://app.rialto.xyz/"); js = re.findall(r'src="([^"]+\.js)"', h)
for j in js:
    b = get("https://app.rialto.xyz" + j)
    m = re.search(r'VITE_RIALTO_ROUTER_ALLOWLIST:"([^"]*)"', b); print("ALLOWLIST:", m.group(1) if m else None)
    for k in re.findall(r'(VITE_[A-Z_]*(?:ROUTER|REGISTRY|CHAIN|RPC)[A-Z_]*):"([^"]{0,300})"', b): print(" ", k)
for u in ["https://docs.rialto.xyz/developers/router-registries.md", "https://docs.rialto.xyz/llms.txt"]:
    print("\n--", u); print(get(u)[:6000])
