import json, subprocess, urllib.request, time
O = "https://duman275.github.io"
T = "0x70a08231" + "0" * 24 + "5e91b40467fb8902c46a7b6cb90482363188d645"
rpc = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "eth_call", "params": [{"to": "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", "data": T}, "latest"]}).encode()
for u in ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com", "https://arbitrum.drpc.org", "https://1rpc.io/arb", "https://arbitrum.llamarpc.com", "https://arbitrum-one.public.blastapi.io", "https://arb-pokt.nodies.app", "https://rpc.ankr.com/arbitrum"]:
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, data=rpc, headers={"Content-Type": "application/json", "Origin": O, "User-Agent": "Mozilla/5.0"}), timeout=10)
        b = r.read().decode()[:90]; print("RPC", u, r.status, "ACAO=", r.headers.get("Access-Control-Allow-Origin"), b)
    except Exception as e:
        print("RPC", u, "ERR", type(e).__name__, str(e)[:80])
for u in ["https://omni-client-api.prod.ap-northeast-1.variational.io/metadata/v2/stats", "https://omni-client-api.prod.ap-northeast-1.variational.io/metadata/stats", "https://api.hypurrscan.io/twap/HYPE", "https://mainnet.zklighter.elliot.ai/api/v1/candles?market_id=120&resolution=15m&start_timestamp=%d&end_timestamp=%d&count_back=3" % (time.time() - 9000, time.time())]:
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers={"Origin": O, "User-Agent": "Mozilla/5.0"}), timeout=15)
        b = r.read(); print("GET", u[:90], r.status, "ACAO=", r.headers.get("Access-Control-Allow-Origin"), len(b), b[:160])
    except Exception as e:
        print("GET", u[:90], "ERR", type(e).__name__, str(e)[:80])
t = time.time(); p = subprocess.run(["python3", "scripts/var.py"], capture_output=True, text=True, timeout=600)
print("var.py", round(time.time() - t), "sn", p.returncode, p.stderr[-800:])
d = json.load(open("data/var.json")); print("keys", list(d)); tr = d.get("treasury") or {}
print("tre bal", tr.get("bal"), "today", tr.get("today"), "daily", tr.get("daily"), "api vol", (d.get("api") or {}).get("vol24"))
