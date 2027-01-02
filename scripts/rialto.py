#!/usr/bin/env python3
"""Rialto (Robinhood Chain spot DEX) swap hacmi: tarayıcı Robinhood Chain sunucusuna ulaşamadığında (mobil ağ / Cloudflare) yedek.

Çıktı data/rialto.json (herkese açık zincir verisinden):
  - board: Bugün (UTC) / 24 sa / 7 gün için Rialto toplam hacmi, cüzdan sayısı, sıralı hacim listesi (yalnızca sayılar),
    ilk 20 cüzdan (kısaltılmış adres).
  - walletsEnc: RISEX_WALLETS gizli ayarındaki cüzdanların kendi swapları (30 gün) ve pencere hacimleri; her cüzdan kendi
    adresinden türetilen anahtarla AES-GCM şifreli (yalnızca adresi bilen çözer). Adres, etiket ya da hacim açık metin yazılmaz.
Kayıtlara yalnızca sayılar ve hata türü yazılır.
"""
import base64, hashlib, json, os, re, sys, time, urllib.request

OUT = os.path.join(os.path.dirname(__file__), "..", "data", "rialto.json")
RPCS = ["https://rpc.mainnet.chain.robinhood.com", "https://robinhood-rpc.publicnode.com"]
UA = {"Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (quantico-data)"}
SIG = "0x9a989e5e46c6033afc8355005be1837c4f1d05a2a79acb3d63f7d371d74698f7"
ROUTERS0 = ["0xc94135b63772b91d79d0a2daab2a8801f32359bd", "0xb63cecf4aa3f0e31bd58496b2487e9ce3521b8b3",
            "0x9b86f2a57c693d7c3013992cb4d858f4c3dd32f0", "0xf90ee4b4f069bc5ccd6b97fc7005ee735983a7db"]
REG = "0x71a120cbbf3ce7cd910a3c50ff77afc62735687e"
ETH = "0x" + "e" * 40
WETH = "0x0bd7d308f8e1639fab988df18a8011f41eacad73"
USDG = "0x5fc5360d0400a0fd4f2af552add042d716f1d168"
EV_BIN = "0xcad09799f755048f0fd388c6b2fcc8e0cebefd15756c6903522cc2a95f661f70"
BT = 0.111
DAY = int(86400 / BT)
CH = 99_999
SPAN = 10_000_000
ok_rpc = [0]


def post(body, timeout=60):
    last = None
    for k in range(len(RPCS)):
        i = (ok_rpc[0] + k) % len(RPCS)
        for attempt in range(3):
            try:
                req = urllib.request.Request(RPCS[i], data=json.dumps(body).encode(), headers=UA)
                d = json.load(urllib.request.urlopen(req, timeout=timeout))
                ok_rpc[0] = i
                return d
            except Exception as e:  # noqa
                last = e
                time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(type(last).__name__)


def rpc(m, p):
    d = post({"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
    if d.get("error"):
        raise RuntimeError("rpc hata")
    return d["result"]


def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA["User-Agent"], "Accept": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=30))


def adr(w):
    return ("0x" + w[-40:]).lower()


def word(d, i):
    return "0x" + d[2 + i * 64: 2 + (i + 1) * 64]


def tokens():
    t = {}
    try:
        d = get_json("https://rialto-trade-api.rialto.xyz/tokens")
        L = d if isinstance(d, list) else d.get("tokens") or d.get("data") or []
        for x in L:
            a = str(x.get("address") or "").lower()
            if not a:
                continue
            px = x.get("price_usd") or x.get("priceUsd") or x.get("price")
            t[a] = {"dec": int(x.get("decimals") or 18), "stable": bool(re.match(r"^stable", str(x.get("type") or ""), re.I)),
                    "px": float(px) if px else None}
    except Exception as e:
        print("rialto: token listesi alınamadı", type(e).__name__, file=sys.stderr)
    try:  # Metric fiyatları (Robinhood Chain havuzları)
        off = 0
        for _ in range(4):
            d = get_json(f"https://api.metric.xyz/public/v1/evm/metadata?chainIds=4663&include24h=false&sortBy=tvl&count=500&offset={off}")
            for p in d.get("data") or []:
                for k in (0, 1):
                    a = str(p.get(f"token{k}") or "").lower()
                    if not a:
                        continue
                    e = t.setdefault(a, {"dec": int(p.get(f"token{k}Decimals") or 18), "stable": False, "px": None})
                    if not e.get("px") and p.get(f"token{k}FiatPrice"):
                        e["px"] = float(p[f"token{k}FiatPrice"])
            off = d.get("nextOffset")
            if off is None:
                break
    except Exception as e:
        print("rialto: Metric fiyatları alınamadı", type(e).__name__, file=sys.stderr)
    t[USDG] = {**t.get(USDG, {}), "dec": 6, "stable": True}
    t.setdefault(WETH, {"dec": 18})["dec"] = 18
    t[ETH] = {"dec": 18}
    return t


def eth_price():
    try:
        req = urllib.request.Request("https://api.hyperliquid.xyz/info", data=b'{"type":"allMids"}', headers=UA)
        return float(json.load(urllib.request.urlopen(req, timeout=20)).get("ETH"))
    except Exception:
        return None


def make_val(T, ethpx):
    def usd(tok, amt):
        t = T.get(tok) or {}
        v = int(amt, 16) / 10 ** t.get("dec", 18) if amt and amt != "0x" else 0
        if t.get("stable"):
            return (v, 3)
        if tok in (ETH, WETH):
            return (v * ethpx, 2) if ethpx else None
        return (v * t["px"], 1) if t.get("px") else None

    def val(ti, to, ai, ao):
        c = [x for x in (usd(ti, ai), usd(to, ao)) if x]
        return max(c, key=lambda x: x[1])[0] if c else 0.0
    return val


def routers():
    s = list(ROUTERS0)
    for f in (2, 3):
        try:
            r = rpc("eth_call", [{"to": REG, "data": "0x6352211e" + format(f, "064x")}, "latest"])
            a = adr(r)
            if a != "0x" + "0" * 40 and a not in s:
                s.append(a)
        except Exception:
            pass
    return s


def wallet_cfg():
    env = os.environ.get("RISEX_WALLETS", "")
    return list(dict.fromkeys(m.lower() for m in re.findall(r"0x[0-9a-fA-F]{40}", env)))


def key_of(a):
    a = a.lower().encode()
    return hashlib.sha256(b"quantico-rialto|" + a).digest(), hashlib.sha256(b"quantico-rialto-id|" + a).hexdigest()[:24]


def main():
    hb = rpc("eth_getBlockByNumber", ["latest", False])
    head, headT = int(hb["number"], 16), int(hb["timestamp"], 16) * 1000
    rs = routers()
    T = tokens()
    ethpx = eth_price()
    val = make_val(T, ethpx)
    t_of = lambda b: headT - (head - b) * BT * 1000  # noqa: E731

    # herkes: son 7 gün, saatlik kova × gönderen
    hrs = {}
    lo = head - 7 * DAY
    n = 0
    b = lo
    while b <= head:
        e = min(head, b + CH)
        L = rpc("eth_getLogs", [{"address": rs, "fromBlock": hex(b), "toBlock": hex(e), "topics": [SIG]}]) or []
        for l in L:
            v = val(adr(l["topics"][3]), adr(word(l["data"], 0)), word(l["data"], 1), word(l["data"], 2))
            if not v:
                continue
            h = int(t_of(int(l["blockNumber"], 16)) // 3600e3)
            k = l["topics"][1][-40:]
            H = hrs.setdefault(h, {})
            H[k] = H.get(k, 0) + v
            n += 1
        b = e + 1
    now_h = int(time.time() // 3600)
    t0h = int((time.time() // 86400) * 86400 // 3600)
    wins = {"today": t0h, "d1": now_h - 23, "d7": now_h - 7 * 24 + 1}
    board, per = {}, {}
    for w, lo_h in wins.items():
        m = {}
        for h, H in hrs.items():
            if h >= lo_h:
                for k, v in H.items():
                    m[k] = m.get(k, 0) + v
        L = sorted(m.items(), key=lambda x: -x[1])
        per[w] = m
        board[w] = {"tot": round(sum(v for _, v in L), 2), "n": len(L),
                    "vols": [round(v, 2) for _, v in L],
                    "top": [["0x" + k[:4] + "…" + k[-4:], round(v, 2)] for k, v in L[:20]]}

    # kullanıcının cüzdanları (gizli ayar): 30 günlük kendi swapları, şifreli
    enc = []
    ws = wallet_cfg()
    if ws:
        try:
            from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        except Exception:
            AESGCM = None
            print("rialto: cryptography yok; cüzdan verisi yazılmadı", file=sys.stderr)
        if AESGCM:
            frm = max(0, head - 30 * DAY)
            for a in ws:
                pad = "0x" + "0" * 24 + a[2:]
                got = {}
                try:
                    for r in rs:
                        for b in range(frm, head + 1, SPAN):
                            e = min(head, b + SPAN - 1)
                            for topics in ([SIG, pad], [SIG, None, pad]):
                                for l in rpc("eth_getLogs", [{"address": r, "fromBlock": hex(b), "toBlock": hex(e), "topics": topics}]) or []:
                                    got[l["transactionHash"] + ":" + l["logIndex"]] = l
                except Exception as ex:
                    print("rialto: cüzdan taraması hata", type(ex).__name__, file=sys.stderr)
                    continue
                sw = []
                for l in got.values():
                    bn = int(l["blockNumber"], 16)
                    sw.append({"h": l["transactionHash"], "b": bn, "t": int(t_of(bn)),
                               "ti": adr(l["topics"][3]), "to": adr(word(l["data"], 0)),
                               "usd": round(val(adr(l["topics"][3]), adr(word(l["data"], 0)), word(l["data"], 1), word(l["data"], 2)), 2),
                               "gas": adr(l["topics"][1]) != a})
                sw.sort(key=lambda s: -s["b"])
                k = a[2:]
                payload = {"sw": sw, "win": {w: round(per[w].get(k, 0), 2) for w in wins}}
                kk, wid = key_of(a)
                iv = os.urandom(12)
                ct = AESGCM(kk).encrypt(iv, json.dumps(payload, separators=(",", ":")).encode(), None)
                enc.append({"id": wid, "iv": base64.b64encode(iv).decode(), "ct": base64.b64encode(ct).decode()})
    else:
        try:
            enc = json.load(open(OUT)).get("walletsEnc") or []
        except Exception:
            enc = []

    out = {"asOf": int(time.time() * 1000), "head": head, "headT": headT, "routers": len(rs), "swaps7d": n,
           "ethPx": ethpx, "board": board, "walletsEnc": enc}
    json.dump(out, open(OUT, "w"), separators=(",", ":"))
    print("rialto: swap", n, "cüzdan(7g)", board["d7"]["n"], "şifreli", len(enc))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("rialto: hata", type(e).__name__, file=sys.stderr)
        sys.exit(0)
