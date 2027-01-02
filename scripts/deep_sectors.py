#!/usr/bin/env python3
"""Sektörler sekmesi verisi → data/sectors.json

- CoinGecko: kategori listeleri (RWA, yapay zekâ, altyapı, L1, L2, DePIN, DeFi …), kategori toplamları, genel piyasa.
- DefiLlama: son günün verisi çoğu protokol/zincirde eksik gelir (adaptörler geç işler; ör. Ethereum 24 sa 0,2 Mn $ iken 7 g 10 Mn $),
  bu yüzden uygulama günlük değeri 7 günlük ortalamadan gösterir.
- DefiLlama: protokol ve zincir ücret / gelir / token sahibi geliri (geri alım + yakım) → gelir liderleri, geri alım-yakım,
  deflasyonist, ürün-token uyumu, en faydalılar, ucuz (F/K), büyüyen gelir listeleri.
- Arz geçmişi: her gün coin başına dolaşım/toplam arz kaydedilir (40 gün) → arz değişimi (deflasyon kanıtı).
Tarayıcı fiyatları canlı (Binance WebSocket / Hyperliquid / OKX) günceller; bu dosya yalnızca listeleri ve gelir verisini hazırlar.
derin.yml (saatlik) içinden çalışır; dosya 2 saatten yeniyse hiçbir istek atmadan çıkar. Kişisel veri yok.
"""
import json, os, re, sys, time, math, urllib.request, urllib.error
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "sectors.json")
MAP = os.path.join(ROOT, "data", "llama_map.json")
CG = "https://api.coingecko.com/api/v3"
UA = {"User-Agent": "Mozilla/5.0 (cybernetic-sectors)", "Accept": "application/json"}
MIN_AGE = 2 * 3600

STABLE = {"usdt", "usdc", "dai", "fdusd", "tusd", "usde", "pyusd", "usdd", "usds", "usd1", "usdtb", "bfusd", "rlusd", "susde", "usdg", "gho", "frax", "lusd", "eurc", "usdy",
          "buidl", "usdf", "usdh", "usdx", "ustb", "usyc", "susds", "syrupusdc", "xaut", "paxg", "usd0", "usdai", "frxusd", "eusd", "usdb", "usdm", "ousg", "benji", "jtrsy", "jaaa", "figr_heloc"}
WRAP = ("wrapped", "staked", "bridged", "restaked", "wbtc", "steth", "weeth", "wsteth", "cbbtc", "jitosol", "msol", "binance-peg", "lombard", "solvbtc", "rseth", "ezeth",
        "clbtc", "tbtc", "lbtc", "-bridged", "tokenized", "xstock", "ondo-us")
# kategori anahtarı → (Türkçe ad, CoinGecko kategori kimliği, açıklama)
CATS = [
    ("rwa", "RWA · gerçek dünya varlıkları", "real-world-assets-rwa", "Tahvil, kredi, emtia, gayrimenkul gibi zincir dışı varlıkları tokenlaştıran projeler."),
    ("ai", "Yapay zekâ", "artificial-intelligence", "Yapay zekâ hesaplama, veri, model ve uygulama projeleri."),
    ("aiagent", "AI ajanları", "ai-agents", "Kendi başına işlem yapan yapay zekâ ajanları ve ajan platformları."),
    ("infra", "Altyapı", "infrastructure", "Köprü, indeksleme, cüzdan, geliştirici araçları gibi temel altyapı."),
    ("l1", "Layer 1", "layer-1", "Kendi ağı olan ana zincirler."),
    ("l2", "Layer 2", "layer-2", "Ethereum/Bitcoin üstünde ölçekleme ağları."),
    ("depin", "DePIN", "depin", "Merkeziyetsiz fiziksel altyapı: depolama, kablosuz ağ, enerji, hesaplama."),
    ("defi", "DeFi", "decentralized-finance-defi", "Borç verme, DEX, türev, getiri protokolleri."),
    ("perp", "Perp DEX", "decentralized-perpetuals", "Zincir üstü vadeli işlem borsaları."),
    ("oracle", "Oracle", "oracle", "Zincire dış veri (fiyat vb.) taşıyan ağlar."),
    ("lst", "Likit stake", "liquid-staking-governance-tokens", "Likit stake protokollerinin yönetişim tokenları."),
    ("privacy", "Gizlilik", "privacy-coins", "İşlem gizliliği sağlayan coinler."),
    ("zk", "Sıfır bilgi (ZK)", "zero-knowledge-zk", "Sıfır bilgi ispatı kullanan ağlar ve projeler."),
    ("gaming", "Oyun", "gaming", "Oyun ve metaverse tokenları."),
    ("cex", "Borsa tokenları", "exchange-based-tokens", "Merkezi borsaların tokenları (çoğu geri alım/yakım yapar)."),
    ("pred", "Tahmin piyasaları", "prediction-markets", "Olay sonucu üzerine bahis/piyasa protokolleri."),
    ("meme", "Memecoinler", "meme-token", "Topluluk/kültür odaklı coinler."),
]
# DefiLlama zincir adı → CoinGecko kimliği (zincir ücreti/yakımı coin'e yazılır)
CHAIN = {"Ethereum": "ethereum", "Tron": "tron", "Solana": "solana", "BSC": "binancecoin", "Bitcoin": "bitcoin", "Polygon": "polygon-ecosystem-token",
         "Hyperliquid L1": "hyperliquid", "Avalanche": "avalanche-2", "Injective": "injective-protocol", "Monad": "monad", "ICP": "internet-computer",
         "Sui": "sui", "Aptos": "aptos", "Near": "near", "TON": "the-open-network", "Cardano": "cardano", "Sei": "sei-network", "Arbitrum": "arbitrum",
         "OP Mainnet": "optimism", "Cronos": "crypto-com-chain", "Litecoin": "litecoin", "Dogecoin": "dogecoin", "Stacks": "blockstack", "Celo": "celo",
         "Fantom": "fantom", "Sonic": "sonic-3", "Berachain": "berachain-bera", "Mantle": "mantle", "Starknet": "starknet", "Kaspa": "kaspa",
         "Bitcoin Cash": "bitcoin-cash", "XRPL": "ripple", "Stellar": "stellar", "Algorand": "algorand", "Hedera": "hedera-hashgraph", "Cosmos": "cosmos",
         "Osmosis": "osmosis", "Kava": "kava", "Flow": "flow", "Zcash": "zcash", "Monero": "monero", "Filecoin": "filecoin", "Celestia": "celestia",
         "Plasma": "plasma", "Quai": "quai-network", "zkSync Era": "zksync", "Linea": "linea", "Scroll": "scroll", "Blast": "blast", "Taiko": "taiko",
         "MegaETH": "megaeth", "Story": "story-2", "Kaia": "kaia", "Core": "coredaoorg", "Thorchain": "thorchain", "Ronin": "ronin", "Immutable zkEVM": "immutable-x"}
# geri alım / yakım mekanizması (kısa açıklama; yalnızca bilinen, herkese açık mekanizmalar)
MECH = {"hyperliquid": "Destek Fonu borsa ücretleriyle HYPE geri alır", "ethereum": "EIP-1559: her işlemin taban ücreti yakılır",
        "tron": "İşlem ücretleri (enerji/bant) yakılır", "binancecoin": "Üç ayda bir otomatik yakım + BSC gaz ücretinin bir kısmı yakılır",
        "pump-fun": "Gelirle PUMP geri alımı", "uniswap": "Ücret anahtarı ile UNI yakımı", "maker": "Sky: fazla gelirle SKY geri alımı",
        "sky": "Fazla gelirle SKY geri alımı", "lighter": "Gelirle LIT geri alımı", "jupiter-exchange-solana": "Ücretlerin %50'si ile JUP geri alımı (Litterbox)",
        "raydium": "Ücretlerin bir kısmıyla RAY geri alımı", "aave": "Hazine geliriyle AAVE geri alımı", "aerodrome-finance": "Ücretler veAERO kilitleyenlere", "aero": "Ücretler veAERO kilitleyenlere (Aero)",
        "solana": "Taban işlem ücretinin %50'si yakılır", "bonk": "Gelirin bir kısmıyla BONK yakımı",
        "pancakeswap-token": "CAKE yakımı (ücretlerin bir kısmı)", "chainlink": "Stake ödülleri ve LINK rezervi", "okb": "Geri alım + yakım",
        "bitget-token": "Üç ayda bir yakım", "aster-2": "Gelirle ASTER geri alımı", "world-liberty-financial": "Gelirle WLFI geri alım + yakım",
        "gmx": "Ücretlerle GMX geri alımı", "dydx-chain": "Gelirle DYDX geri alımı", "polygon-ecosystem-token": "EIP-1559 taban ücreti yakımı",
        "avalanche-2": "İşlem ücretleri yakılır", "injective-protocol": "Haftalık ücret açık artırmasıyla INJ yakımı", "monad": "Taban ücreti yakımı",
        "near": "İşlem ücretinin bir kısmı yakılır", "ore": "Gelirle ORE geri alımı", "curve-dao-token": "Ücretler veCRV sahiplerine",
        "ether-fi": "Gelirle ETHFI geri alımı", "ethena": "Ücret anahtarı (sENA)", "venice-token": "Gelirle VVV geri alım + yakım",
        "kucoin-shares": "Aylık geri alım + yakım", "cronos": "Yakım", "leo-token": "Bitfinex gelirleriyle LEO geri alım + yakım",
        "gate": "Üç ayda bir geri alım + yakım", "mx-token": "Geri alım + yakım", "htx-dao": "Geri alım + yakım"}


def get(url, tries=4, timeout=60):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(20 * (i + 1)); continue
            print("HTTP", e.code, url.split("?")[0][-60:], file=sys.stderr); return None
        except Exception as e:  # noqa
            print("ERR", type(e).__name__, url.split("?")[0][-60:], file=sys.stderr); time.sleep(4)
    return None


def r2(x, n=2):
    return None if x is None else round(x, n)


def ok_coin(c, liquid=False):
    s, i, n = (c.get("symbol") or "").lower(), c.get("id") or "", (c.get("name") or "").lower()
    if s in STABLE or any(w in i or w in n for w in WRAP) or re.match(r"^pc\d{4,}$", s):
        return False
    if not liquid:
        return True
    # sektör listeleri: işlem görmeyen ve dolara sabit (tokenlaştırılmış fon/tahvil) tokenlar çıkarılır
    p, v = c.get("current_price") or 0, c.get("total_volume") or 0
    c7, c30 = abs(c.get("price_change_percentage_7d_in_currency") or 0), abs(c.get("price_change_percentage_30d_in_currency") or 0)
    if v < 250_000:
        return False
    if 0.8 <= p <= 1.3 and c7 < 1.5 and c30 < 3:
        return False
    return True


def norm(c):
    return {"id": c["id"], "sym": (c.get("symbol") or "").upper(), "name": c.get("name"), "img": c.get("image"), "price": c.get("current_price"),
            "mcap": c.get("market_cap"), "fdv": c.get("fully_diluted_valuation"), "vol": c.get("total_volume"), "rank": c.get("market_cap_rank"),
            "c24": r2(c.get("price_change_percentage_24h_in_currency")), "c7d": r2(c.get("price_change_percentage_7d_in_currency")),
            "c30d": r2(c.get("price_change_percentage_30d_in_currency")), "circ": c.get("circulating_supply"), "tot": c.get("total_supply"),
            "max": c.get("max_supply"), "athChg": r2(c.get("ath_change_percentage"), 1)}


def markets(q, n):
    return get(f"{CG}/coins/markets?vs_currency=usd&order=market_cap_desc&price_change_percentage=24h,7d,30d&per_page={n}&page=1&{q}") or []


def llama(dt):
    u = "https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true" + (f"&dataType={dt}" if dt else "")
    return get(u, timeout=120)


def main():
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    try:
        age = time.time() - datetime.fromisoformat(prev["updated"]).timestamp()
        if age < MIN_AGE and "--force" not in sys.argv:
            print("sectors: güncel, atlandı"); return
    except Exception:
        pass
    try:
        lmap = json.load(open(MAP))
    except Exception:
        lmap = {}
    inv = {}
    for g, s in lmap.items():
        inv.setdefault(s, g)

    # ---- DefiLlama gelir verisi (gecko kimliğine göre toplanır) ----
    rev, tot = {}, {}
    for key, dt in (("f", None), ("r", "dailyRevenue"), ("h", "dailyHoldersRevenue")):
        d = llama(dt)
        if not d:
            continue
        tot[key] = {"d1": d.get("total24h"), "d7": d.get("total7d"), "d30": d.get("total30d")}
        for p in d.get("protocols", []):
            if p.get("protocolType") == "chain":
                g = CHAIN.get(p.get("name"))
            else:
                par = (p.get("parentProtocol") or "").replace("parent#", "")
                g = inv.get(par) or inv.get(p.get("slug")) if par else inv.get(p.get("slug"))
            if not g:
                continue
            e = rev.setdefault(g, {})
            for a, b in (("d1", "total24h"), ("d7", "total7d"), ("d30", "total30d"), ("p30", "total60dto30d"), ("y1", "total1y")):
                v = p.get(b)
                if isinstance(v, (int, float)) and v > 0:
                    e[key + a] = e.get(key + a, 0) + v
            nm = p.get("parentProtocol") and p.get("name") or p.get("name")
            if key == "f" and nm:
                e.setdefault("src", [])
                if len(e["src"]) < 4 and nm not in e["src"]:
                    e["src"].append(nm)
    print("sectors: gelir eşlemesi", len(rev))

    # ---- CoinGecko ----
    coins, cats = {}, {}
    glob = (get(f"{CG}/global") or {}).get("data") or {}
    time.sleep(6)
    catstats = {c.get("id"): c for c in (get(f"{CG}/coins/categories") or [])}
    time.sleep(6)
    for k, label, cid, desc in CATS:
        rows = [c for c in markets(f"category={cid}", 120) if ok_coin(c, True)][:50]
        if not rows and prev.get("cats", {}).get(k):
            cats[k] = prev["cats"][k]
            for i in prev["cats"][k]["ids"]:
                if i in prev.get("coins", {}):
                    coins[i] = prev["coins"][i]
        else:
            for c in rows:
                coins[c["id"]] = norm(c)
            cs = catstats.get(cid) or {}
            cats[k] = {"name": label, "cg": cid, "desc": desc, "ids": [c["id"] for c in rows], "mcap": cs.get("market_cap"),
                       "c24": r2(cs.get("market_cap_change_24h")), "vol": cs.get("volume_24h")}
        time.sleep(6)
    # gelirli coinlerin piyasa verisi (ilk 200 token sahibi geliri / gelire göre)
    want = sorted(rev, key=lambda g: -(rev[g].get("fd30", 0) + rev[g].get("rd30", 0) * 2 + rev[g].get("hd30", 0) * 4))[:240]
    miss = [g for g in want if g not in coins]
    for i in range(0, len(miss), 120):
        for c in markets("ids=" + ",".join(miss[i:i + 120]), 250):
            if ok_coin(c):
                coins[c["id"]] = norm(c)
        time.sleep(6)
    if len(coins) < 50:
        print("sectors: CoinGecko verisi yetersiz, yazılmadı", file=sys.stderr); return

    # ---- arz geçmişi (günde bir kayıt, 40 gün) ----
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    sup = prev.get("sup", {})
    for g, c in coins.items():
        if not c.get("circ"):
            continue
        h = [x for x in sup.get(g, []) if x[0] != today]
        h.append([today, round(c["circ"]), round(c["tot"]) if c.get("tot") else None])
        sup[g] = h[-40:]
    sup = {g: h for g, h in sup.items() if g in coins or (h and h[-1][0] >= (datetime.now(timezone.utc).strftime("%Y-%m") + "-01"))}

    out_rev = {}
    for g, e in rev.items():
        if g not in coins:
            continue
        out_rev[g] = {k: (round(v) if isinstance(v, float) else v) for k, v in e.items()}
        if g in MECH:
            out_rev[g]["mech"] = MECH[g]

    stab = get("https://stablecoins.llama.fi/stablecoins?includePrices=false") or {}
    stable = sum((a.get("circulating") or {}).get("peggedUSD") or 0 for a in stab.get("peggedAssets", []))
    # DeFi TVL: DefiLlama'nın sitede gösterdiği toplam (likit stake / borç / çift sayım hariç varsayılan) + 1/7/30 gün önce
    hist = get("https://api.llama.fi/v2/historicalChainTvl") or []
    tvl = hist[-1]["tvl"] if hist else sum(c.get("tvl") or 0 for c in (get("https://api.llama.fi/v2/chains") or []))
    tvl_ago = {n: (hist[-1 - n]["tvl"] if len(hist) > n else None) for n in (1, 7, 30)}
    dex = get("https://api.llama.fi/overview/dexs?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true") or {}
    der = get("https://api.llama.fi/overview/derivatives?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true") or {}
    stats = {"mcap": (glob.get("total_market_cap") or {}).get("usd"), "vol": (glob.get("total_volume") or {}).get("usd"),
             "mcapC24": r2(glob.get("market_cap_change_percentage_24h_usd")), "btcD": r2((glob.get("market_cap_percentage") or {}).get("btc")),
             "ethD": r2((glob.get("market_cap_percentage") or {}).get("eth")), "coins": glob.get("active_cryptocurrencies"),
             "markets": glob.get("markets"), "tvl": round(tvl) if tvl else None, "tvl1": tvl_ago[1], "tvl7": tvl_ago[7], "tvl30": tvl_ago[30],
             "usdtD": r2((glob.get("market_cap_percentage") or {}).get("usdt")), "usdcD": r2((glob.get("market_cap_percentage") or {}).get("usdc")), "stable": round(stable) if stable else None,
             "dex24": dex.get("total24h"), "dex7": dex.get("total7d"), "dex30": dex.get("total30d"),
             "fees7": (tot.get("f") or {}).get("d7"), "rev7": (tot.get("r") or {}).get("d7"), "hold7": (tot.get("h") or {}).get("d7"), "perp24": der.get("total24h"), "perp30": der.get("total30d"),
             "fees24": (tot.get("f") or {}).get("d1"), "fees30": (tot.get("f") or {}).get("d30"), "rev24": (tot.get("r") or {}).get("d1"),
             "rev30": (tot.get("r") or {}).get("d30"), "hold24": (tot.get("h") or {}).get("d1"), "hold30": (tot.get("h") or {}).get("d30")}
    out = {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "stats": stats, "cats": cats, "coins": coins, "rev": out_rev, "sup": sup}
    tmp = OUT + ".tmp"
    with open(tmp, "w") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    os.replace(tmp, OUT)
    print("sectors:", len(cats), "kategori,", len(coins), "coin,", len(out_rev), "gelirli,", os.path.getsize(OUT), "bayt")


if __name__ == "__main__":
    main()
