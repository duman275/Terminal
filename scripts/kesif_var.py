"""Bir kerelik keşif: Variational hazine adresi ve gösterge panosu veri kaynakları; Hypurrscan TWAP uçları. Sonra silinir."""
import re, json, urllib.request
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/130", "Accept": "*/*"}
def get(u, n=3_000_000):
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30); return r.status, r.read(n).decode("utf-8", "replace")
    except Exception as e: return str(e)[:80], ""
for site in ["https://www.variational.money/", "https://variationalbuybackdashboard.vercel.app/"]:
    st, h = get(site); print("==", site, st, len(h))
    js = sorted(set(re.findall(r'(?:src|href)="([^"]+\.js[^"]*)"', h)))
    texts = [h]
    for j in js[:40]:
        u = j if j.startswith("http") else site.rstrip("/") + "/" + j.lstrip("/")
        s2, t = get(u); texts.append(t)
    allt = "\n".join(texts)
    for m in sorted(set(re.findall(r"0x[0-9a-fA-F]{40}", allt))):
        i = allt.find(m); print("ADR", m, "|", re.sub(r"\s+", " ", allt[max(0, i - 90):i + 50]))
    for m in sorted(set(re.findall(r"https?://[a-zA-Z0-9.\-]+(?:/[a-zA-Z0-9_\-./{}?=&]*)?", allt))):
        if not re.search(r"(fonts|w3\.org|schema|reactjs|nextjs|vercel\.com/docs|github\.com/vercel|mozilla)", m): print("URL", m[:140])
st, t = get("https://t.me/s/variational_io?q=treasury"); print("== telegram", st)
for m in re.findall(r'tgme_widget_message_text[^>]*>(.*?)</div>', t, re.S)[-12:]:
    s = re.sub(r"<[^>]+>", " ", m); s = re.sub(r"\s+", " ", s)
    if re.search(r"treasur|revenue|0x", s, re.I): print("TG", s[:400])
for u in ["https://api.hypurrscan.io/twap/*", "https://api.hypurrscan.io/twap/HYPE", "https://api.hypurrscan.io/twapsLive", "https://api.hypurrscan.io/tokenTwaps/HYPE"]:
    st, t = get(u, 4000); print("HS", u, st, t[:300].replace("\n", " "))
