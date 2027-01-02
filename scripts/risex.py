#!/usr/bin/env python3
"""RISEx (RISE Chain perp DEX) → data/risex.json

RISEx'in herkese açık API'si (api.rise.trade) tarayıcıdan çağrılmaya izin vermediği için veri burada çekilir.
  - Piyasalar: fiyat, 24s hacim, açık pozisyon, fonlama, kaldıraç
  - Borsa geneli: 24s hacim, OI, TVL (DefiLlama), günlük hacim geçmişi (tüm piyasaların günlük mumlarından),
    tahmini ücret geliri, kazanan cüzdanlar
  - Puan programı: güncel hafta (epoch), dağıtılan ve TGE'ye kadar dağıtılacak toplam puan tahmini
  - RISEX_WALLETS gizli ayarındaki (ya da yerel data/risex_wallets.json) cüzdanlar, şifreli olarak: bakiye, açık pozisyonlar, işlem geçmişi, gerçekleşen K/Z,
    hacim ve ücret istatistikleri, sıralama, para yatırma/çekme
"""
import json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

API = "https://api.rise.trade"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "risex.json")
WALLETS = os.path.join(ROOT, "data", "risex_wallets.json")
NS = 1e9

# Puan programı (kaynaklar: RISEx duyuruları ve topluluk panoları; resmi toplam yok)
SEASON0 = 1_500_000      # Season 0 geriye dönük dağıtım
GENESIS = 100_000        # Genesis puanları
WEEKLY = 200_000         # Season 1 "Ignite": her salı 14:00 UTC
S1_START = "2026-07-20"
TGE_LATEST = "2027-06-30"  # ekip: en geç 2027 Q2 sonu


def get(path, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(API + path, headers={"User-Agent": "portfoy-asistani", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r).get("data")
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 404):
                return None
            time.sleep(1.5 * (i + 1))
        except Exception:  # noqa
            time.sleep(1.5 * (i + 1))
    return None


def jget(url):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "portfoy-asistani"})
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    except Exception:  # noqa
        return None


f = lambda x: float(x) if x not in (None, "") else 0.0
sym = lambda name: (name or "").split("/")[0]


def markets():
    d = get("/v1/markets") or {}
    out = []
    for m in d.get("markets", []):
        if not m.get("active", True):
            continue
        px = f(m.get("mark_price")) or f(m.get("last_price"))
        last = f(m.get("last_price"))
        ch = f(m.get("change_24h"))
        out.append({
            "id": m["market_id"], "sym": sym(m.get("display_base_asset_symbol") or m.get("base_asset_symbol")),
            "name": m.get("custom_display_name") or "", "cat": m.get("category"), "px": px,
            "chg24h": round(ch / (last - ch) * 100, 2) if last and last != ch else None,
            "vol24h": f(m.get("quote_volume_24h")), "oi": f(m.get("open_interest")) * px,
            "fundAnn": round(f(m.get("current_funding_rate")) * 24 * 365 * 100, 1),
            "maxLev": int(f((m.get("config") or {}).get("max_leverage"))), "isNew": m.get("is_new"),
        })
    return sorted(out, key=lambda x: -x["vol24h"])


def volume_history(mk, days=200):
    """Her piyasanın günlük mumundan günlük toplam hacim (taban adet × kapanış)."""
    now = int(time.time())
    frm = (now - days * 86400) * 10**9

    def one(m):
        d = get(f"/v1/markets/id/{m['id']}/trading-view-data?interval={86400 * 10**9}&from={frm}&to={now * 10**9}") or {}
        return [(int(int(c["time"]) / NS), f(c["volume"]) * f(c["close"])) for c in d.get("data", [])]

    tot = {}
    with ThreadPoolExecutor(6) as ex:
        for rows in ex.map(one, mk):
            for t, v in rows:
                day = time.strftime("%Y-%m-%d", time.gmtime(t))
                tot[day] = tot.get(day, 0) + v
    return [[k, round(v)] for k, v in sorted(tot.items())]


def tvl():
    d = jget("https://api.llama.fi/protocol/risex") or {}
    tv = d.get("tvl") or []
    hist = [[time.strftime("%Y-%m-%d", time.gmtime(x["date"])), round(x["totalLiquidityUSD"])] for x in tv][-200:]
    return (hist[-1][1] if hist else None), hist


def leaderboard(n=25):
    d = get(f"/v1/leaderboard/combined?limit={n}") or {}
    out = []
    for e in d.get("entries", [])[:n]:
        out.append({"rank": int(e["rank"]), "addr": e["address"], "user": e.get("username") or e.get("display_name") or "",
                    "pnl": f(e.get("notional_pnl")) / 1e18, "value": f(e.get("account_value")) / 1e18, "roi": round(f(e.get("roi_percent")), 1),
                    "win": round(f(e.get("win_rate")), 1), "trades": int(f(e.get("trades"))), "vol": f(e.get("notional_volume"))})
    return out, d.get("total_count") or d.get("total")


def points():
    ep = (get("/v1/points/epoch/current") or {}).get("epoch") or {}
    wk = None
    try:
        wk = int(str(ep.get("epoch_id", "")).split()[-1])
    except Exception:  # noqa
        pass
    s1 = time.mktime(time.strptime(S1_START, "%Y-%m-%d"))
    tge = time.mktime(time.strptime(TGE_LATEST, "%Y-%m-%d"))
    weeks_done = (wk - 1) if wk else int((time.time() - s1) // (7 * 86400))
    weeks_total = int((tge - s1) // (7 * 86400))
    return {"epoch": ep.get("epoch_id"), "epochDesc": ep.get("description"), "distributionAt": int(f(ep.get("distribution_at"))) or None,
            "season0": SEASON0, "genesis": GENESIS, "weekly": WEEKLY, "s1Start": S1_START, "tgeLatest": TGE_LATEST,
            "weeksDone": weeks_done, "weeksTotal": weeks_total,
            "distributed": SEASON0 + GENESIS + WEEKLY * weeks_done, "projectedTotal": SEASON0 + GENESIS + WEEKLY * weeks_total,
            "note": "RISEx toplam puanı resmi olarak açıklamadı. Season 0 1,5 Mn + Genesis 100 Bin + Season 1'de haftalık 200 Bin varsayımıyla hesaplanır."}


E18 = 1e18


def parse_positions(pos, names, marks):
    out = []
    for p in pos:
        mid = str(p.get("market_id"))
        sz = f(p.get("size")) / E18
        if not sz:
            continue
        entry = f(p.get("avg_entry_price")) / E18
        mark = marks.get(mid) or entry
        out.append({"m": names.get(mid, mid), "side": "LONG" if sz > 0 else "SHORT", "size": abs(sz), "entry": entry, "mark": mark,
                    "ntl": abs(sz) * mark, "upnl": (mark - entry) * sz, "lev": f(p.get("leverage")) / E18,
                    "funding": -f(p.get("unsettled_funding")) / E18, "iso": p.get("margin_mode") == 1})
    return sorted(out, key=lambda x: -x["ntl"])


def whales(top, names, marks):
    """En kârlı cüzdanların açık pozisyonlarından piyasa bazında net yön."""
    agg = {}
    def one(t):
        return t, parse_positions((get(f"/v1/positions?account={t['addr']}") or {}).get("positions", []), names, marks)
    with ThreadPoolExecutor(5) as ex:
        res = list(ex.map(one, top))
    for t, ps in res:
        t["open"] = [{"m": p["m"], "side": p["side"], "ntl": round(p["ntl"]), "lev": p["lev"], "upnl": round(p["upnl"])} for p in ps[:6]]
        for p in ps:
            g = agg.setdefault(p["m"], {"m": p["m"], "long": 0.0, "short": 0.0, "nL": 0, "nS": 0})
            if p["side"] == "LONG":
                g["long"] += p["ntl"]; g["nL"] += 1
            else:
                g["short"] += p["ntl"]; g["nS"] += 1
    return sorted(agg.values(), key=lambda g: -(g["long"] + g["short"]))[:15]


def wallet(addr, names, marks):
    a = addr.lower()
    det = get(f"/v1/portfolio/details?account={a}") or {}
    sm = det.get("summary") or {}
    pos = (get(f"/v1/positions?account={a}") or {}).get("positions", [])
    th = (get(f"/v1/trade-history?account={a}&limit=300") or {}).get("trades", [])
    rp = (get(f"/v1/portfolio/realized-pnl?account={a}&limit=300") or {}).get("data", [])
    hdr = get(f"/v1/portfolio/header?account={a}") or {}
    st = get(f"/v1/stats/user-trading?address={a}") or {}
    lb = (get(f"/v1/leaderboard/combined/entry?address={a}") or {}).get("entry") or {}
    prof = get(f"/v1/traders/{a}") or {}
    tr = (get(f"/v1/account/transfer-history?account={a}&limit=200") or {}).get("items", [])
    eq = (get(f"/v1/portfolio/equity-chart?account={a}&period=3M") or {}).get("data", [])
    P = parse_positions(pos, names, marks)
    return {
        "address": a, "username": prof.get("username") or lb.get("username"),
        "value": f(sm.get("total_account_value")), "usdc": f(sm.get("usdc_balance")), "upnl": f(sm.get("total_unrealized_pnl")),
        "realized": f(sm.get("realized_pnl")), "leverage": f(sm.get("account_leverage")), "marginUsage": f(sm.get("margin_usage")),
        "positions": P,
        "trades": [{"t": int(int(x["time"]) / 1e6), "m": names.get(str(x["market_id"]), x["market_id"]), "side": x["side"], "px": f(x["price"]), "size": f(x["size"]),
                    "fee": f(x.get("fee")), "pnl": f(x.get("realized_pnl")), "lev": f(x.get("leverage")), "liq": x.get("is_liquidation"), "maker": x.get("liquidity_indicator") == "MAKER",
                    "tx": (x.get("blockchain_data") or {}).get("tx_hash")} for x in th[:300]],
        "realizedHist": [{"t": int(int(x["timestamp"]) / 1e6), "m": names.get(str(x["market_id"]), x["market_id"]), "side": x["side"], "entry": f(x["entry_price"]),
                          "exit": f(x["exit_price"]), "size": f(x["size"]), "pnl": f(x["pnl"]), "funding": f(x.get("funding"))} for x in rp[:300]],
        "volume": {k: {"vol": f((hdr.get(k) or {}).get("volume")), "rank": int(f((hdr.get(k) or {}).get("volume_rank")))} for k in ("h24", "d7", "d30", "all_time")},
        "stats": {"volume": f(st.get("total_volume")), "fees": f(st.get("total_fee")), "makerFee": f(st.get("maker_fee")), "takerFee": f(st.get("taker_fee")),
                  "trades": st.get("trade_count"), "win": f(st.get("win_rate")) * 100, "lastTrade": int(int(st.get("last_trade_at") or 0) / 1e6) or None},
        "rank": {"pnlRank": int(f(lb.get("rank"))) or None, "roi": f(lb.get("roi_percent")), "pnl": f(lb.get("notional_pnl")) / 1e18,
                 "refVol": f(lb.get("referral_volume")), "combinedVol": f(lb.get("combined_volume"))},
        "competitions": prof.get("history", []),
        "transfers": {"dep": sum(f(x["amount"]) for x in tr if x.get("type") == "DEPOSIT"), "wd": sum(f(x["amount"]) for x in tr if x.get("type") == "WITHDRAW"), "n": len(tr)},
        "equity": [[int(int(x["timestamp"]) / 1e6), f(x["value"])] for x in eq],
    }


def wallet_cfg():
    """Takip edilen cüzdanlar: RISEX_WALLETS gizli ayarı ("0xadres:etiket, 0xadres2") ya da yerel data/risex_wallets.json.
    Takip sonuçları sahibin X25519 açık anahtarına şifrelenir."""
    env = os.environ.get("RISEX_WALLETS", "").strip()
    if env:
        # biçimden bağımsız: "0xadres:etiket, ...", "0xadres,etiket" ya da her satırda bir cüzdan; etiket adresten sonraki metin
        import re
        out, seen = [], set()
        ms = list(re.finditer(r"0x[0-9a-fA-F]{40}", env))
        for i, m in enumerate(ms):
            addr = m.group(0).lower()
            tail = env[m.end(): ms[i + 1].start() if i + 1 < len(ms) else len(env)]
            label = re.sub(r"^[\s:,;=\-|]+|[\s:,;=\-|]+$", "", tail.splitlines()[0] if tail.strip() else "") or None
            if addr not in seen:
                seen.add(addr); out.append({"address": addr, "label": label})
        return out
    try:
        return json.load(open(WALLETS))
    except Exception:
        return []


def seal_wallets(records, *, legacy=False):
    """Seal the complete list to the owner's existing X25519 public key."""
    import base64
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    def pub(name):
        with open(os.path.join(ROOT, "data", name)) as f:
            return json.load(f)["pub"]
    recipient = pub("cyra_k.json")
    if recipient != pub("cyra_pub.json"):
        raise ValueError("RISEX alıcı anahtarları uyuşmuyor")
    public = X25519PublicKey.from_public_bytes(base64.b64decode(recipient, validate=True))
    ephemeral = X25519PrivateKey.generate()
    eph = ephemeral.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    context = b"cybernetic/risex/wallets/v2"
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=eph, info=context).derive(ephemeral.exchange(public))
    iv = os.urandom(12)
    body = json.dumps({"legacy" if legacy else "rows": records}, separators=(",", ":")).encode()
    ct = AESGCM(key).encrypt(iv, body, context)
    def b64(x):
        return base64.b64encode(x).decode("ascii")
    return [{"v": 2, "eph": b64(eph), "iv": b64(iv), "ct": b64(ct)}]


def previous_enc():
    try:
        with open(OUT) as f:
            rows = json.load(f).get("walletsEnc", [])
    except FileNotFoundError:
        return []
    if not rows or (len(rows) == 1 and rows[0].get("v") == 2):
        return rows
    if not all(set(x) == {"id", "iv", "ct"} for x in rows):
        raise ValueError("Bilinmeyen RISEX kayıt biçimi")
    return seal_wallets(rows, legacy=True)


def main():
    mk = markets()
    if not mk:
        print("risex: piyasa verisi alınamadı", file=sys.stderr)
        return None
    names = {m["id"]: m["sym"] for m in mk}
    marks = {m["id"]: m["px"] for m in mk}
    hist = volume_history(mk)
    tv, tvh = tvl()
    top, n_traders = leaderboard()
    wh = whales(top, names, marks)
    vol24 = sum(m["vol24h"] for m in mk)
    oi = sum(m["oi"] for m in mk)
    d30 = sum(v for _, v in hist[-30:])
    # Ücret tahmini: kendi cüzdan istatistiklerindeki ortalama ücret oranı yoksa %0,02 (maker/taker karışımı) varsayılır
    cfg = wallet_cfg()
    ws = []
    for w in cfg:
        try:
            x = wallet(w["address"], names, marks)
            x["label"] = w.get("label")
            ws.append(x)
        except Exception as e:  # noqa
            print("risex cüzdan hata", (w.get("label") and "etiketli cüzdan") or "cüzdan", type(e).__name__, file=sys.stderr)   # adres kayda yazılmaz (Actions kayıtları herkese açık)
    # Public estimates must not disclose the configured wallets' fees.
    fr = 0.0002
    if len(ws) != len(cfg):
        raise RuntimeError("Eksik RISEX verisi, önceki kayıt korundu")
    out = {
        "asOf": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "source": "api.rise.trade, DefiLlama",
        "totals": {"vol24h": vol24, "oi": oi, "tvl": tv, "markets": len(mk), "vol30d": d30, "volAll": sum(v for _, v in hist),
                   "feeRate": fr, "fees30dEst": d30 * fr, "feesAnnEst": d30 * fr * 12.17, "traders": n_traders,
                   "crypto": sum(1 for m in mk if m["cat"] == "crypto"), "rwa": sum(1 for m in mk if m["cat"] != "crypto")},
        "markets": mk, "volumeHistory": hist, "tvlHistory": tvh, "topTraders": top, "whales": wh, "points": points(), "wallets": [],
        "walletsEnc": seal_wallets(ws) if ws else previous_enc(),
    }
    with open(OUT + ".tmp", "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    os.replace(OUT + ".tmp", OUT)
    print("risex", len(mk), "piyasa, 24s hacim", round(vol24), "OI", round(oi), "TVL", tv, "cüzdan", len(ws), file=sys.stderr)
    return out


def perp_row():
    """Perp DEX karşılaştırma tablosu için RISEx satırı (daily_update.py kullanır)."""
    try:
        d = json.load(open(OUT))
    except Exception:
        return None
    t = d["totals"]
    return {"name": "RISEx", "token": None, "tge": False, "symbol": None, "price": None, "mcap": None, "fdv": None,
            "vol24h": t["vol24h"], "oi": t["oi"], "oiLlama": None, "fees24h": None, "fees30d": t.get("fees30dEst"), "fees1y": None,
            "feesAnn": t.get("feesAnnEst"), "pairs": t["markets"], "tvl": t.get("tvl"), "estFees": True}


if __name__ == "__main__":
    main()
