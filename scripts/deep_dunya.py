#!/usr/bin/env python3
"""Dünya masası: yapay zekâ, kaybettiğimiz tanınmış kişiler, bilim, sinema, kitap, müzik haberleri → data/dunya.json

Google Haberler RSS (anahtarsız). Yalnızca başlık, kaynak, saat ve bağlantı saklanır; içerik kopyalanmaz.
derin.yml deep_* adımıyla saatlik çalışır; içerik değişmediyse dosya yazılmaz.
"""
import json, os, re, sys, time
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import news  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "dunya.json")
EN = news.G.format(hl="en-US", gl="US")
TR = news.G.format(hl="tr", gl="TR")
GUN = {"yz": 5, "veda": 14, "bilim": 5, "sinema": 5, "kitap": 7, "muzik": 5}
FEEDS = [
    ("yz", EN + "(OpenAI+OR+Anthropic+OR+%22Google+DeepMind%22+OR+xAI)+(model+OR+launch+OR+releases+OR+safety)+when:5d"),
    ("yz", EN + "artificial+intelligence+(regulation+OR+breakthrough+OR+jobs+OR+agents)+when:3d"),
    ("yz", TR + "%22yapay+zeka%22+when:3d"),
    ("veda", EN + "(actor+OR+director+OR+singer+OR+author+OR+scientist+OR+musician+OR+president+OR+footballer)+(%22dies+at%22+OR+%22dead+at%22+OR+%22has+died%22)+when:14d"),
    ("veda", TR + "(oyuncu+OR+y%C3%B6netmen+OR+sanat%C3%A7%C4%B1+OR+yazar+OR+m%C3%BCzisyen+OR+futbolcu+OR+siyaset%C3%A7i)+%22hayat%C4%B1n%C4%B1+kaybetti%22+when:14d"),
    ("bilim", EN + "(scientists+OR+NASA+OR+physicists)+(discover+OR+first+OR+breakthrough)+when:5d"),
    ("bilim", TR + "bilim+insanlar%C4%B1+OR+uzay+OR+ke%C5%9Ffedildi+when:5d"),
    ("sinema", TR + "sinema+OR+vizyon+OR+film+festivali+when:4d"),
    ("kitap", TR + "%22yeni+kitab%C4%B1%22+OR+edebiyat+%C3%B6d%C3%BCl%C3%BC+OR+roman+when:7d"),
    ("muzik", TR + "%22yeni+alb%C3%BCm%22+OR+konser+when:4d"),
]
VEDA = re.compile(r"\b(dies|died|dead|death of|passes away|obituary)\b|hayatını kaybetti|vefat etti|yaşamını yitirdi|öldü", re.I)
UN = re.compile(r"\b(actor|actress|director|singer|author|writer|scientist|musician|president|minister|footballer|composer|artist|legend\w*|star|icon\w*|oscar|grammy|nobel|founder)\b|oyuncu|yönetmen|sanatçı|yazar|müzisyen|futbolcu|siyasetçi|şarkıcı|profesör|usta", re.I)
KAZA = re.compile(r"\b(crash|shooting|stabbed|fire|killed|hoax|not dead)\b|kaza|yangın|bıçak|silahlı|cinayet", re.I)


def norm(t):
    return {w for w in re.findall(r"[a-zçğıöşü0-9]{4,}", t.replace("İ", "i").lower())}


def sec(tur, url, raw, now):
    R = []
    for x in news.parse(raw, "Google Haberler"):
        if not 0 <= now - x["t"] < GUN[tur] * 86400:
            continue
        m = re.match(r"^(.*?)(?: - ([^-]{2,40}))?$", x["title"])
        title, src = (m[1] or "").strip(), (m[2] or "").strip()
        if not 12 <= len(title) <= 220 or not x["url"].startswith("https://") or len(x["url"]) > 900:
            continue
        if tur == "veda" and not (VEDA.search(title) and UN.search(title) and not KAZA.search(title)):
            continue
        R.append({"k": tur, "t": x["t"], "b": title, "s": src, "u": x["url"]})
    return R


def birles(R, n):
    """Aynı olay tek satır; yazan kaynak sayısı (n) önem ölçüsüdür."""
    C = []
    for r in sorted(R, key=lambda r: -r["t"]):
        w = norm(r["b"])
        for c in C:
            if len(w & c["w"]) >= max(2 if r["k"] == "veda" else 3, int(0.4 * min(len(w), len(c["w"])))):
                c["S"].add(r["s"])
                break
        else:
            C.append({"r": r, "w": w, "S": {r["s"]}})
    C.sort(key=lambda c: (-min(len(c["S"]), 8), -c["r"]["t"]))
    return [{**c["r"], "n": len(c["S"])} for c in C[:n]]


def main():
    now = time.time()
    with ThreadPoolExecutor(5) as ex:
        raws = list(ex.map(lambda f: news.fetch(f[1]), FEEDS))
    G = {}
    for (tur, url), raw in zip(FEEDS, raws):
        if raw:
            G.setdefault(tur, []).extend(sec(tur, url, raw, now))
    try:
        eski = json.load(open(OUT)).get("items", [])
    except Exception:
        eski = []
    items = []
    for tur, g in GUN.items():
        yeni = birles(G.get(tur, []), 24 if tur in ("yz", "veda") else 12)
        items += yeni or [x for x in eski if x["k"] == tur and now - x["t"] < g * 86400]   # kaynak cevap vermezse eldeki kalır
    print("dunya:", {t: sum(x["k"] == t for x in items) for t in GUN}, file=sys.stderr)
    if not items or [(x["u"], x.get("n")) for x in items] == [(x["u"], x.get("n")) for x in eski]:
        return
    with open(OUT, "w") as fh:
        json.dump({"asOf": int(now), "items": items}, fh, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
