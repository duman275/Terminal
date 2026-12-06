"""Bir kerelik keşif (2): Variational hazine bağlamı, Arbitrum bakiyeleri, Lighter metrikleri. Sonra silinir."""
import re, json, urllib.request
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/130", "Accept": "*/*", "Content-Type": "application/json"}
def get(u, body=None, n=3_000_000):
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, data=json.dumps(body).encode() if body else None, headers=UA), timeout=30); return r.status, r.read(n).decode("utf-8", "replace")
    except Exception as e: return str(e)[:80], ""
st, h = get("https://www.variational.money/")
t = re.sub(r"<script[^>]*>.*?</script>", " ", h, flags=re.S); txt = re.sub(r"<[^>]+>", " ", t); txt = re.sub(r"\s+", " ", txt)
for m in re.finditer(r"(?i)treasur|buyback|revenue|burn|OLP vault", txt):
    pass
for kw in ["Treasury", "treasury wallet", "Daily revenue", "buyback", "Buyback", "OLP", "burn"]:
    for m in list(re.finditer(re.escape(kw), txt))[:4]: print("CTX", kw, "|", txt[max(0, m.start() - 160):m.start() + 220])
for a in ["0x5e91b40467fb8902c46a7b6cb90482363188d645", "0x054d5A7856D88Ed44C78D4027A555f5eC6E55f8d", "0x0F820B9afC270d658a9fD7D16B1Bdc45b70f074C", "0x74bbbb0e7f0bad6938509dd4b556a39a4db1f2cd", "0x84be56470d45b7f6629a66a219a38681f6ba6172"]:
    i = h.find(a); print("HCTX", a[:10], "|", re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", h[max(0, i - 700):i + 200]))[-500:])
    st, r = get("https://arb1.arbitrum.io/rpc", {"jsonrpc": "2.0", "id": 1, "method": "eth_call", "params": [{"to": "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", "data": "0x70a08231" + "0" * 24 + a[2:].lower()}, "latest"]})
    try: print("BAL", a[:10], int(json.loads(r)["result"], 16) / 1e6)
    except Exception as e: print("BAL", a[:10], st, r[:100])
for k in ["volume", "fees", "revenue", "buyback", "buybacks", "open_interest", "tvl", "lit_burn", "treasury"]:
    st, r = get(f"https://api.rh.lighter.xyz/api/v1/exchangeMetrics?period=all&kind={k}", n=1500); print("LM", k, st, r[:300].replace("\n", " "))
for k in ["d", "w", "m"]:
    st, r = get(f"https://mainnet.zklighter.elliot.ai/api/v1/exchangeMetrics?period={k}&kind=volume", n=600); print("LM2", k, st, r[:200])
