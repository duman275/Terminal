#!/usr/bin/env python3
"""Bir kerelik test: hangi ücretsiz BNB RPC'si tarayıcıdan (CORS) eth_getLogs geçmişi veriyor. Kişisel veri yok."""
import json, time, urllib.request as u
SW = "0x9734819749a91fc3be03ea83205f924ee08479bd3f0da48efc91d94d050cac1e"
CANDS = ["https://bsc-rpc.publicnode.com", "https://bsc.drpc.org", "https://1rpc.io/bnb", "https://bsc-dataseed.bnbchain.org", "https://bsc-dataseed1.defibit.io",
         "https://bsc-dataseed1.ninicoin.io", "https://bsc.meowrpc.com", "https://binance.llamarpc.com", "https://bsc-mainnet.public.blastapi.io", "https://bsc.blockrazor.xyz",
         "https://public-bsc-mainnet.fastnode.io", "https://bsc.blockpi.network/v1/rpc/public", "https://bsc-pokt.nodies.app", "https://bsc.rpc.blxrbdn.com", "https://rpc.ankr.com/bsc",
         "https://bnb.rpc.subquery.network/public", "https://bsc-mainnet.rpcfast.com", "https://bsc.therpc.io", "https://endpoints.omniatech.io/v1/bsc/mainnet/public", "https://bscrpc.com"]
H = {"Content-Type": "application/json", "Origin": "https://duman275.github.io", "User-Agent": "Mozilla/5.0"}
def call(url, m, p):
    t = time.time(); r = u.Request(url, data=json.dumps({"jsonrpc": "2.0", "id": 1, "method": m, "params": p}).encode(), headers=H)
    with u.urlopen(r, timeout=25) as x: cors = x.headers.get("access-control-allow-origin"); d = json.load(x)
    return d, cors, round(time.time() - t, 2)
meta = json.load(u.urlopen(u.Request("https://api.metric.xyz/public/v1/evm/metadata?chainIds=56&include24h=true&sortBy=tvl&count=500&offset=0", headers={"User-Agent": "curl/8"})))["data"]
POOLS = [p["poolAddress"] for p in sorted(meta, key=lambda p: -float((p.get("analytics24h") or {}).get("volumeFiat") or 0))[:10]]
head = int(call("https://bsc-rpc.publicnode.com", "eth_blockNumber", [])[0]["result"], 16)
for url in CANDS:
    row = [url]
    try:
        d, cors, dt = call(url, "eth_blockNumber", []); row.append(f"cors={cors} head={'ok' if 'result' in d else d.get('error')} {dt}s")
        for days, span in ((0.5, 2000), (3, 2000), (12, 2000), (40, 2000), (3, 10000)):
            a = head - int(days * 86400 / 0.45)
            try:
                d, _, dt = call(url, "eth_getLogs", [{"fromBlock": hex(a), "toBlock": hex(a + span - 1), "address": POOLS, "topics": [SW]}])
                row.append(f"{days}g/{span}: " + (str(len(d["result"])) if "result" in d else "HATA " + str(d.get("error"))[:70]) + f" ({dt}s)")
            except Exception as e: row.append(f"{days}g/{span}: EXC {type(e).__name__} {str(e)[:50]}")
    except Exception as e: row.append(f"EXC {type(e).__name__} {str(e)[:60]}")
    print(" | ".join(row), flush=True)
