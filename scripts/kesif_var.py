"""Bir kerelik test: Arbitrum RPC yanıtları. Sonra silinir."""
import json, urllib.request
TRE = "0x5e91b40467fb8902c46a7b6cb90482363188d645"; U = "0xaf88d065e77c8cc2239327c5edb3a432268e5831"; pad = "0x" + "0" * 24 + TRE[2:]
T = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
def call(url, m, p):
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, data=json.dumps({"jsonrpc": "2.0", "id": 1, "method": m, "params": p}).encode(), headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"}), timeout=40)
        return r.read(400).decode()
    except Exception as e: return "EXC " + str(e)[:150]
for url in ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com", "https://arbitrum.drpc.org"]:
    print("==", url); print("bal", call(url, "eth_call", [{"to": U, "data": "0x70a08231" + pad[2:]}, "latest"]))
    h = call(url, "eth_blockNumber", []); print("head", h)
    try: hb = int(json.loads(h)["result"], 16)
    except Exception: continue
    for span in (2_000_000, 500_000, 100_000, 10_000):
        print("logs", span, call(url, "eth_getLogs", [{"address": U, "fromBlock": hex(hb - span), "toBlock": hex(hb), "topics": [T, None, pad]}])[:300])
