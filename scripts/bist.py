#!/usr/bin/env python3
"""BIST şirketleri: temel veriler ve finansallar → data/bist.json

Kaynak: İş Yatırım (herkese açık "Temel Değerler ve Oranlar" sayfası ve mali tablo verisi).
Her şirket için: sektör, kapanış, piyasa değeri (TL/$), halka açıklık, son 4 çeyrek ve son 12 ay (TTM)
satış, brüt kâr, FAVÖK, net kâr, işletme nakit akışı; özkaynak, net borç; F/K, PD/DD, FD/FAVÖK, marjlar, ROE,
yıllık büyüme. Fintables Cloudflare korumalı olduğu için otomatik okunamıyor; uygulama Fintables sayfalarına bağlantı verir.
"""
import html, json, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "bist.json")
IS = "https://www.isyatirim.com.tr"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"}


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return r.read().decode("utf-8", "ignore")
        except Exception:  # noqa
            time.sleep(2 * (i + 1))
    return None


def trnum(s):
    s = (s or "").strip().replace(".", "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def companies():
    s = get(f"{IS}/tr-tr/analiz/hisse/Sayfalar/Temel-Degerler-Ve-Oranlar.aspx") or ""
    i = s.find('id="summaryBasicData"'); seg = s[i:s.find("</table>", i)]
    out = {}
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", seg, flags=re.S)[1:]:
        c = [html.unescape(re.sub(r"<[^>]+>", "", x)).strip() for x in re.findall(r"<td[^>]*>(.*?)</td>", row, flags=re.S)]
        if len(c) >= 8 and c[0]:
            out[c[0]] = {"name": c[1], "sector": c[2], "close": trnum(c[3]), "mcapTl": (trnum(c[4]) or 0) * 1e6, "mcapUsd": (trnum(c[5]) or 0) * 1e6,
                         "float": trnum(c[6]), "capital": (trnum(c[7]) or 0) * 1e6}
    return out


def periods():
    """Şu ana göre en son açıklanmış olabilecek 8 çeyrek (yıl, ay)."""
    y, m = time.gmtime().tm_year, time.gmtime().tm_mon
    q = (m - 1) // 3 * 3  # içinde bulunulan çeyreğin başlangıç ayı - 1
    out = []
    yy, mm = (y, q) if q else (y - 1, 12)
    for _ in range(9):
        out.append((yy, mm))
        mm -= 3
        if mm <= 0:
            yy, mm = yy - 1, 12
    return out


def mali(code, group, ps):
    q = "&".join(f"year{i + 1}={y}&period{i + 1}={m}" for i, (y, m) in enumerate(ps))
    s = get(f"{IS}/_layouts/15/IsYatirim.Website/Common/Data.aspx/MaliTablo?companyCode={code}&exchange=TRY&financialGroup={group}&{q}")
    try:
        d = json.loads(s or "{}")
    except ValueError:
        return None
    v = d.get("value") or []
    if not v:
        return None
    out = {}
    for x in v:
        out[x["itemCode"]] = [float(x[f"value{i + 1}"]) if x.get(f"value{i + 1}") not in (None, "") else None for i in range(len(ps))]
    return out


def company(code, base):
    ps = periods()
    for group in ("XI_29", "UFRS"):
        a = mali(code, group, ps[:4]); b = mali(code, group, ps[4:8])
        if a and any(x is not None for x in a.get("1BL", a.get("1A", [None]))):
            break
    else:
        return None
    vals = {k: (a.get(k) or [None] * 4) + ((b or {}).get(k) or [None] * 4) for k in set(a) | set(b or {})}
    # en son dolu dönem
    tot = vals.get("1BL") or vals.get("1A") or []
    idx = next((i for i, x in enumerate(tot) if x), None)
    if idx is None:
        return None
    per = [f"{y}/{m:02d}" for y, m in ps[:8]]

    def ytd(k, i):
        s = vals.get(k); return s[i] if s and i < len(s) else None

    def quarter(k, i):  # yılbaşından birikimli değerden çeyreklik
        cur = ytd(k, i)
        if cur is None:
            return None
        y, m = ps[i]
        if m == 3:
            return cur
        prev = ytd(k, i + 1)
        return cur - prev if prev is not None else None

    def ttm(k, i):
        y, m = ps[i]
        cur = ytd(k, i)
        if cur is None:
            return None
        if m == 12:
            return cur
        try:
            fy = ps.index((y - 1, 12)); ly = ps.index((y - 1, m))
        except ValueError:
            return None
        a_, b_ = ytd(k, fy), ytd(k, ly)
        return cur + a_ - b_ if a_ is not None and b_ is not None else None

    i = idx
    sales, gross, ebit, net = (ttm(k, i) for k in ("3C", "3D", "3DF", "3Z"))
    dep = ttm("4B", i); cfo = ttm("4C", i)
    ebitda = ebit + abs(dep) if ebit is not None and dep is not None else None
    eq = ytd("2O", i) or ytd("2N", i)
    debt = (ytd("2AA", i) or 0) + (ytd("2BA", i) or 0); cash = (ytd("1AA", i) or 0) + (ytd("1AB", i) or 0)
    netdebt = debt - cash if debt or cash else None
    mc = base.get("mcapTl") or None
    ev = mc + netdebt if mc and netdebt is not None else None
    qs = []
    for j in range(i, min(i + 5, 8)):
        qs.append({"p": per[j], "sales": quarter("3C", j), "net": quarter("3Z", j), "ebit": quarter("3DF", j)})
    yoy = lambda k: (quarter(k, i) / quarter(k, i + 4) - 1) * 100 if i + 4 < 8 and quarter(k, i) and quarter(k, i + 4) and quarter(k, i + 4) > 0 else None  # noqa
    r = {**base, "period": per[i], "group": group, "salesTtm": sales, "grossTtm": gross, "ebitTtm": ebit, "ebitdaTtm": ebitda, "netTtm": net, "cfoTtm": cfo,
         "equity": eq, "assets": ytd("1BL", i), "debt": debt or None, "cash": cash or None, "netDebt": netdebt, "fx": ytd("4BE", i),
         "pe": mc / net if mc and net and net > 0 else None, "pb": mc / eq if mc and eq and eq > 0 else None, "evEbitda": ev / ebitda if ev and ebitda and ebitda > 0 else None,
         "ps": mc / sales if mc and sales and sales > 0 else None, "grossM": gross / sales * 100 if gross is not None and sales else None,
         "ebitdaM": ebitda / sales * 100 if ebitda is not None and sales else None, "netM": net / sales * 100 if net is not None and sales else None,
         "roe": net / eq * 100 if net is not None and eq and eq > 0 else None, "ndEbitda": netdebt / ebitda if netdebt is not None and ebitda and ebitda > 0 else None,
         "salesYoy": yoy("3C"), "netYoy": yoy("3Z"), "quarters": qs}
    return {k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items()}


def main(limit=None):
    base = companies()
    if not base:
        print("bist: şirket listesi alınamadı", file=sys.stderr); return None
    codes = sorted(base, key=lambda c: -(base[c]["mcapTl"] or 0))[:limit] if limit else list(base)
    out, fails = {}, 0
    with ThreadPoolExecutor(6) as ex:
        for code, r in zip(codes, ex.map(lambda c: company(c, base[c]), codes)):
            if r:
                out[code] = r
            else:
                fails += 1; out[code] = base[code]
    res = {"asOf": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "source": "İş Yatırım", "count": len(out), "companies": out}
    with open(OUT, "w") as fh:
        json.dump(res, fh, ensure_ascii=False, separators=(",", ":"))
    print("bist", len(out), "şirket,", fails, "finansalsız", os.path.getsize(OUT), "bayt", file=sys.stderr)
    return res


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else None)
