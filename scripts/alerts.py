#!/usr/bin/env python3
"""Quantico arka plan bildirimleri (GitHub Actions, 15 dakikada bir).

Kontroller:
  - BTC / ETH / SOL / HYPE sert hareketleri (Hyperliquid)
  - Hyperliquid kazanan balinaların BTC/ETH/HYPE/SOL yön değişimi (data/markets.json listesindeki cüzdanlar)
  - Deribit'te büyük opsiyon işlemleri (BTC ≥ 5 Mn $, ETH ≥ 2 Mn $)
  - Analist X paylaşımları: data/analysts.json'daki "rss" adresi varsa oradan, yoksa X'in herkese açık
    yerleştirme uç noktasından (sınırlı; başarısız olursa sessizce geçer)
Yeni bir olay olursa ntfy.sh konusuna bildirim gönderir. Konu: NTFY_TOPIC ortam değişkeni ya da data/notify.json.
Durum data/alerts_state.json, X paylaşımları data/xfeed.json dosyasında tutulur (uygulama bunları okur).
"""
import json, os, re, sys, time, urllib.request, urllib.error, html
from datetime import datetime, timezone
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, "data", *a)  # noqa
UA = {"User-Agent": "Mozilla/5.0 (portfoy-asistani-alerts)"}
NOW = time.time()


def load(name, default):
    try:
        return json.load(open(P(name)))
    except Exception:
        return default


def save(name, obj):
    with open(P(name), "w") as fh:
        json.dump(obj, fh, ensure_ascii=False, indent=1)


def http(url, body=None, headers=None, timeout=30):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None,
                                 headers={**UA, **({"Content-Type": "application/json"} if body is not None else {}), **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def jget(url, body=None):
    try:
        return json.loads(http(url, body))
    except Exception as e:  # noqa
        print("ERR", url[:80], type(e).__name__, file=sys.stderr)
        return None


notify_cfg = load("notify.json", {})
TOPIC = os.environ.get("NTFY_TOPIC") or notify_cfg.get("topic")
APP_URL = notify_cfg.get("appUrl", "https://duman275.github.io/Terminal/")
SENT = []


def push(title, body, tags="chart_with_upwards_trend", click=None, priority=3):
    SENT.append(title)
    if not TOPIC:
        print("NTFY_TOPIC yok, bildirim atlandı")
        return
    try:
        # JSON yayınlama: UTF-8 başlık ve tıklama bağlantısı sorunsuz taşınır
        payload = json.dumps({"topic": TOPIC, "title": title, "message": body, "tags": tags.split(","), "click": click or APP_URL, "priority": priority}).encode()
        req = urllib.request.Request("https://ntfy.sh/", data=payload, headers={**UA, "Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=20).read()
        print("PUSH", title)
    except Exception as e:  # noqa
        print("ntfy hata", e, file=sys.stderr)


state = load("alerts_state.json", {})
state.setdefault("prices", {}); state.setdefault("whales", {}); state.setdefault("seen", {}); state.setdefault("x", {})
seen = state["seen"]


def once(key, ttl_h=24):
    t = seen.get(key)
    if t and NOW - t < ttl_h * 3600:
        return False
    seen[key] = NOW
    return True


# ---------------------------------------------------------------- 1) sert hareketler
mc = jget("https://api.hyperliquid.xyz/info", {"type": "metaAndAssetCtxs"})
if mc:
    meta, ctx = mc
    px = {a["name"]: c for a, c in zip(meta["universe"], ctx)}
    for coin in ("BTC", "ETH", "SOL", "HYPE"):
        c = px.get(coin)
        if not c:
            continue
        p, pd = float(c["markPx"]), float(c["prevDayPx"])
        hist = [x for x in state["prices"].get(coin, []) if NOW - x[0] < 3 * 3600] + [[NOW, p]]
        state["prices"][coin] = hist[-20:]
        h1 = [x for x in hist if NOW - x[0] >= 3000]
        if h1:
            ref = h1[-1][1]; ch = (p / ref - 1) * 100
            if abs(ch) >= (3 if coin in ("BTC", "ETH") else 5) and once(f"1h:{coin}:{int(NOW // 3600)}", 2):
                push(f"{coin} 1 saatte {ch:+.1f}%", f"Fiyat {p:,.2f} $ · 24 saat {((p / pd - 1) * 100):+.1f}%", "rotating_light" if ch < 0 else "rocket", priority=4)
        d24 = (p / pd - 1) * 100
        if abs(d24) >= (8 if coin in ("BTC", "ETH") else 12) and once(f"24h:{coin}:{datetime.now(timezone.utc).date()}:{'u' if d24 > 0 else 'd'}"):
            push(f"{coin} 24 saatte {d24:+.1f}%", f"Fiyat {p:,.2f} $", "warning")

# ---------------------------------------------------------------- 2) kazanan balinalar
mk = load("markets.json", {})
traders = ((mk.get("whales") or {}).get("traders") or [])[:25]
if traders:
    agg = {}
    for t in traders:
        st = jget("https://api.hyperliquid.xyz/info", {"type": "clearinghouseState", "user": t["addr"]})
        if not st:
            continue
        for ap in st.get("assetPositions", []):
            p_ = ap.get("position", {}); sz = float(p_.get("szi") or 0)
            if not sz:
                continue
            a = agg.setdefault(p_["coin"], [0.0, 0.0, 0, 0])
            ntl = float(p_.get("positionValue") or 0)
            if sz > 0:
                a[0] += ntl; a[2] += 1
            else:
                a[1] += ntl; a[3] += 1
        time.sleep(0.1)
    for coin in ("BTC", "ETH", "HYPE", "SOL"):
        L, S, nL, nS = agg.get(coin, [0, 0, 0, 0])
        tot = L + S
        side = "nötr" if not tot else ("long" if (L - S) / tot > 0.2 else "short" if (L - S) / tot < -0.2 else "nötr")
        prev = state["whales"].get(coin)
        if prev and prev != side and once(f"whale:{coin}:{side}", 6):
            push(f"Kazanan balinalar {coin}'de {side.upper()}", f"{nL} long / {nS} short · net {(L - S) / 1e6:+.1f} Mn $", "whale", priority=4)
        state["whales"][coin] = side

# ---------------------------------------------------------------- 3) büyük opsiyon işlemleri
for cur, lim in (("BTC", 5e6), ("ETH", 2e6)):
    d = jget(f"https://www.deribit.com/api/v2/public/get_last_trades_by_currency_and_time?currency={cur}&kind=option&start_timestamp={int((NOW - 1200) * 1000)}&end_timestamp={int(NOW * 1000)}&count=1000")
    for t in (d or {}).get("result", {}).get("trades", []):
        ntl = t["amount"] * t["index_price"]
        if ntl >= lim and once(f"opt:{t['trade_id']}", 72):
            cp = "call" if t["instrument_name"].endswith("-C") else "put"
            push(f"Büyük opsiyon: {t['instrument_name']}", f"{'Alış' if t['direction'] == 'buy' else 'Satış'} {cp} · nominal {ntl / 1e6:.1f} Mn $ · IV %{t.get('iv', 0):.0f}{' · blok' if t.get('block_trade_id') else ''}", "bar_chart")

# ---------------------------------------------------------------- 3b) Efe Bulduk canlı cüzdan
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import efe_wallet
    ACC = {"manual": "manuel", "bot": "bot"}
    for ev in efe_wallet.main():
        side = "LONG" if ev["side"] == "long" else "SHORT"
        lev = f" {ev['lever']}x" if ev.get("lever") else ""
        if ev["type"] == "open":
            push(f"Efe Bulduk: {ev['sym']} {side}{lev} açtı", f"Giriş {ev['px']:,.4g} $ · büyüklük {ev['ntl'] / 1e3:,.1f} Bin $ · {ACC.get(ev['account'], ev['account'])} hesap", "eyes", click=efe_wallet.PAGE, priority=4)
        elif ev["type"] == "close":
            push(f"Efe Bulduk: {ev['sym']} {side} {'kısmen ' if ev.get('partial') else ''}kapattı", f"Giriş {ev['entry']:,.4g} → çıkış {ev['px']:,.4g} $ · K/Z {ev['pnl']:+,.0f} $ (%{ev.get('pnlRatio') or 0:+.1f})", "moneybag" if (ev.get("pnl") or 0) >= 0 else "small_red_triangle_down", click=efe_wallet.PAGE, priority=4)
        else:
            push(f"Efe Bulduk: {ev['sym']} {side} {'büyüttü' if ev['type'] == 'add' else 'küçülttü'}", f"Fiyat {ev['px']:,.4g} $ · yeni büyüklük {ev['ntl'] / 1e3:,.1f} Bin $", "eyes", click=efe_wallet.PAGE)
except Exception as e:  # noqa
    print("efe cüzdan hata", e, file=sys.stderr)

# ---------------------------------------------------------------- 3c) SPX6900: Murad cüzdanı, borsa akışları, büyük DEX alımları
try:
    import spx
    for ev in spx.main():
        if ev["type"] == "murad":
            push(f"Murad SPX {'SATTI/TAŞIDI' if ev['chg'] < 0 else 'ALDI'}: {ev['chg'] / 1e6:+.2f} Mn SPX", f"{ev['label']} · bakiye {ev['from'] / 1e6:.2f} → {ev['to'] / 1e6:.2f} Mn SPX", "rotating_light", click=f"https://etherscan.io/address/{ev['address']}", priority=5)
        elif ev["type"] == "cex":
            push(f"SPX borsalara {'GİRİŞ' if ev['chg'] > 0 else 'ÇIKIŞ'}: {abs(ev['chg']) / 1e6:.1f} Mn SPX", f"Borsa bakiyesi {ev['total'] / 1e6:.1f} Mn SPX", "warning" if ev["chg"] > 0 else "gem")
    gt = jget("https://api.geckoterminal.com/api/v2/networks/eth/pools/0x52c77b0cb827afbad022e6d6caf2c44452edbc39/trades?trade_volume_in_usd_greater_than=50000")
    for t in (gt or {}).get("data", []):
        a_ = t["attributes"]; v = float(a_["volume_in_usd"])
        if NOW - datetime.fromisoformat(a_["block_timestamp"].replace("Z", "+00:00")).timestamp() < 1800 and once(f"spx:{a_['tx_hash']}", 72):
            push(f"SPX balina {'alımı' if a_['kind'] == 'buy' else 'satışı'}: {v / 1e3:,.0f} Bin $", f"Uniswap · fiyat {float(a_['price_to_in_usd'] if a_['kind'] == 'buy' else a_['price_from_in_usd']):.4f} $", "whale", click=f"https://etherscan.io/tx/{a_['tx_hash']}")
except Exception as e:  # noqa
    print("spx hata", e, file=sys.stderr)

# ---------------------------------------------------------------- 3d) haber tarayıcı: önemli haber bildirimi ve 2 saatlik rapor
try:
    import news
    n_alerts, n_rep = news.main()
    for a_ in n_alerts:
        if once("news:" + (a_["url"] or a_["body"])[:200], 96):
            push(a_["title"], a_["body"], "newspaper", click=a_["url"] or None)
    if n_rep:
        lines = [f"• {x['title']} ({x['src']})" for x in n_rep["top"][:5]]
        topics = ", ".join(f"{k} {v}" for k, v in n_rep["topics"][:5])
        push(f"2 saatlik haber raporu: {n_rep['n']} haber, ton {n_rep['label']}", (f"Konular: {topics}\n" if topics else "") + "\n".join(lines),
             "clipboard", click="https://duman275.github.io/Terminal/#haber")
except Exception as e:  # noqa
    print("haber hata", e, file=sys.stderr)

# ---------------------------------------------------------------- 4) analist X paylaşımları
feed = load("xfeed.json", {"updated": None, "posts": []})
known = {p["id"] for p in feed["posts"]}
analysts = load("analysts.json", {}).get("analysts", [])
new_posts = []


def parse_rss(raw, handle):
    out = []
    root = ET.fromstring(raw)
    for it in root.iter("item"):
        link = (it.findtext("link") or "").strip(); title = html.unescape(re.sub("<[^>]+>", " ", it.findtext("description") or it.findtext("title") or "")).strip()
        pid = link.rstrip("/").split("/")[-1].split("#")[0] or link
        pub = it.findtext("pubDate") or ""
        try:
            dt = datetime.strptime(pub[:25].strip(), "%a, %d %b %Y %H:%M:%S").replace(tzinfo=timezone.utc).isoformat()
        except Exception:
            dt = datetime.now(timezone.utc).isoformat()
        out.append({"id": f"{handle}:{pid}", "handle": handle, "date": dt, "text": re.sub(r"\s+", " ", title)[:600], "url": link.replace("nitter.net", "x.com")})
    return out


def from_syndication(handle):
    raw = http(f"https://syndication.twitter.com/srv/timeline-profile/screen-name/{handle}").decode("utf-8", "ignore")
    m = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', raw, re.S)
    if not m:
        return []
    ents = json.loads(m.group(1))["props"]["pageProps"]["timeline"]["entries"]
    out = []
    for e in ents:
        t = (e.get("content") or {}).get("tweet") or {}
        if not t.get("id_str"):
            continue
        dt = datetime.strptime(t["created_at"], "%a %b %d %H:%M:%S %z %Y").isoformat()
        out.append({"id": f"{handle}:{t['id_str']}", "handle": handle, "date": dt, "text": html.unescape(t.get("full_text") or t.get("text") or "")[:600],
                    "url": f"https://x.com/{handle}/status/{t['id_str']}"})
    return out


# X sınırına takılmamak için her çalıştırmada @metricxyz + sırayla 3 hesap (15 dk'da bir → her hesap ~45-60 dk'da bir)
_rr = state.get("xrr", 0); _hs = [a for a in analysts if a.get("x") and a.get("x") != "metricxyz"]
_pick = [a for a in analysts if a.get("x") == "metricxyz"] + [_hs[(_rr + i) % len(_hs)] for i in range(min(3, len(_hs)))] if _hs else []
state["xrr"] = (_rr + 3) % max(1, len(_hs))
_added = 0
for a in _pick:
    h = a.get("x")
    if not h:
        continue
    posts = []
    try:
        if a.get("rss"):
            posts = parse_rss(http(a["rss"]), h)
        else:
            posts = from_syndication(h)
        state["x"][h] = {"ok": NOW, "n": len(posts)}
    except Exception as e:  # noqa
        state["x"][h] = {**state["x"].get(h, {}), "err": f"{type(e).__name__}", "errAt": NOW}
    first_time = not any(p["handle"] == h for p in feed["posts"])
    for p in posts:
        if p["id"] not in known:
            known.add(p["id"]); feed["posts"].append(p); _added += 1
            if not first_time:
                new_posts.append(p)
    time.sleep(4)

for p in sorted(new_posts, key=lambda x: x["date"])[-6:]:
    push(f"@{p['handle']} yeni paylaşım", p["text"][:300], "speech_balloon", click=p["url"])
if new_posts or _added or not feed.get("updated"):
    feed["posts"] = sorted(feed["posts"], key=lambda x: x["date"], reverse=True)
    per, kept = {}, []
    for p in feed["posts"]:                       # analist başına en yeni 40 paylaşım
        per[p["handle"]] = per.get(p["handle"], 0) + 1
        if per[p["handle"]] <= 40:
            kept.append(p)
    feed["posts"] = kept
    feed["updated"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    save("xfeed.json", feed)

# ---------------------------------------------------------------- durum
seen_cut = NOW - 7 * 86400
state["seen"] = {k: v for k, v in seen.items() if v > seen_cut}
state["lastRun"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
state["lastSent"] = SENT[-10:] if SENT else state.get("lastSent", [])
save("alerts_state.json", state)
print("bitti; gönderilen:", len(SENT), "yeni X paylaşımı:", len(new_posts))
