#!/usr/bin/env python3
"""Özel analistler: listesi, X paylaşımları ve günlük özetleri data/ozel.json içinde şifreli tutulur.

Anahtar OZEL_ANAHTAR ortam değişkeninden (GitHub gizli ayarı) gelir; uygulama aynı anahtarla tarayıcıda çözer.
Anahtar yoksa hiçbir şey yazılmaz ve özel veriler açık metin olarak hiçbir dosyaya düşmez.

Kullanım:
  OZEL_ANAHTAR=... python3 scripts/ozel.py ayikla          # intel/xfeed/analysts/alerts_state içindeki özel analist verisini şifreli dosyaya taşır
  OZEL_ANAHTAR=... python3 scripts/ozel.py ekle '<json>'   # özel analist ekler: {"id":..,"name":..,"handle":..,"type":..,"focus":..,"method":..,"indicators":[..]}
  OZEL_ANAHTAR=... python3 scripts/ozel.py goster          # içeriği özetler
"""
import base64, hashlib, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda n: os.path.join(ROOT, "data", n)
OUT = P("ozel.json")
EMPTY = {"analysts": [], "posts": [], "intel": {"analysts": [], "trackRecord": [], "xPosts": []}}


def key():
    k = os.environ.get("OZEL_ANAHTAR", "").strip()
    return hashlib.sha256(b"quantico-ozel|" + k.encode()).digest() if k else None


def read():
    k = key()
    if not k:
        return None
    try:
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        d = json.load(open(OUT))
        raw = AESGCM(k).decrypt(base64.b64decode(d["iv"]), base64.b64decode(d["ct"]), None)
        p = json.loads(raw)
    except FileNotFoundError:
        p = {}
    except Exception as e:  # noqa
        print("ozel: çözülemedi (anahtar yanlış olabilir):", type(e).__name__, file=sys.stderr)
        return None
    out = json.loads(json.dumps(EMPTY))
    out.update({k2: v for k2, v in p.items() if k2 in out})
    for k2, v in EMPTY["intel"].items():
        out["intel"].setdefault(k2, list(v))
    return out


def write(p):
    k = key()
    if not k:
        return False
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    iv = os.urandom(12)
    ct = AESGCM(k).encrypt(iv, json.dumps(p, ensure_ascii=False, separators=(",", ":")).encode(), None)
    with open(OUT, "w") as fh:
        json.dump({"v": 1, "iv": base64.b64encode(iv).decode(), "ct": base64.b64encode(ct).decode()}, fh)
    return True


def handles(p):
    return {str(a.get("handle") or a.get("x") or "").lower() for a in p.get("analysts", []) if a.get("handle") or a.get("x")}


def ids(p):
    return {a.get("id") for a in p.get("analysts", [])}


def names(p):
    return [a.get("name") for a in p.get("analysts", []) if a.get("name")]


def _load(n, d):
    try:
        return json.load(open(P(n)))
    except Exception:
        return d


def _save(n, o):
    """Dosyanın mevcut biçimini koru (sıkışık ya da girintili)."""
    try:
        head = open(P(n)).read(40)
        ind = len(head.split("\n", 1)[1]) - len(head.split("\n", 1)[1].lstrip(" ")) if head.startswith("{\n") else None
    except Exception:
        ind = None
    with open(P(n), "w") as fh:
        json.dump(o, fh, ensure_ascii=False, indent=ind or None, separators=None if ind else (",", ":"))


def merge_posts(dst, posts, per=40):
    seen = {x.get("id") or x.get("url") for x in dst}
    for x in posts:
        k = x.get("id") or x.get("url")
        if k not in seen:
            seen.add(k); dst.append(x)
    dst.sort(key=lambda x: str(x.get("date")), reverse=True)
    cnt, kept = {}, []
    for x in dst:
        h = str(x.get("handle") or "").lower(); cnt[h] = cnt.get(h, 0) + 1
        if cnt[h] <= per:
            kept.append(x)
    dst[:] = kept


def ayikla():
    p = read()
    if p is None:
        print("ozel: anahtar yok ya da çözülemedi; hiçbir şey yapılmadı", file=sys.stderr)
        return 1
    H, I = handles(p), ids(p)
    if not H:
        print("ozel: özel analist listesi boş", file=sys.stderr)
    # analysts.json
    aj = _load("analysts.json", {})
    if aj.get("analysts"):
        aj["analysts"] = [a for a in aj["analysts"] if str(a.get("x") or "").lower() not in H and a.get("id") not in I]
        _save("analysts.json", aj)
    # xfeed.json
    xf = _load("xfeed.json", None)
    if xf and xf.get("posts") is not None:
        mine = [x for x in xf["posts"] if str(x.get("handle") or "").lower() in H]
        merge_posts(p["posts"], mine)
        xf["posts"] = [x for x in xf["posts"] if str(x.get("handle") or "").lower() not in H]
        _save("xfeed.json", xf)
    # intel.json
    it = _load("intel.json", None)
    if it:
        an = it.get("analysts") or []
        mv = [a for a in an if a.get("id") in I or str(a.get("handle") or "").lower() in H]
        if mv:
            keep_ids = {a.get("id") for a in mv}
            p["intel"]["analysts"] = [a for a in p["intel"]["analysts"] if a.get("id") not in keep_ids] + mv
        it["analysts"] = [a for a in an if a not in mv]
        tr = it.get("trackRecord") or []
        mt = [t for t in tr if t.get("analyst") in I]
        if mt:
            p["intel"]["trackRecord"] = [t for t in p["intel"]["trackRecord"] if t.get("analyst") not in {x.get("analyst") for x in mt}] + mt
        it["trackRecord"] = [t for t in tr if t.get("analyst") not in I]
        xp = it.get("xPosts") or []
        mx = [x for x in xp if str(x.get("handle") or "").lower().lstrip("@") in H]
        merge_posts(p["intel"]["xPosts"], mx, per=20)
        it["xPosts"] = [x for x in xp if x not in mx]
        # serbest metinlerde isim/handle geçiyorsa genel ifadeyle değiştir
        txt = json.dumps(it, ensure_ascii=False)
        for n in names(p):
            txt = txt.replace(n, "bir analist")
        for h in sorted(H, key=len, reverse=True):
            txt = txt.replace("@" + h, "bir analist")
            import re
            txt = re.sub(re.escape(h), "bir analist", txt, flags=re.I)
        it = json.loads(txt)
        _save("intel.json", it)
    # alerts_state.json
    st = _load("alerts_state.json", None)
    if st and isinstance(st.get("x"), dict):
        st["x"] = {k: v for k, v in st["x"].items() if k.lower() not in H}
        _save("alerts_state.json", st)
    write(p)
    print("ozel: ayıklandı;", len(p["analysts"]), "analist,", len(p["posts"]), "paylaşım,", len(p["intel"]["analysts"]), "özet", file=sys.stderr)
    return 0


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "goster"
    if cmd == "ayikla":
        return ayikla()
    p = read()
    if p is None:
        print("ozel: anahtar yok ya da çözülemedi", file=sys.stderr)
        return 1
    if cmd == "ekle":
        a = json.loads(sys.argv[2])
        p["analysts"] = [x for x in p["analysts"] if x.get("id") != a.get("id")] + [a]
        write(p)
        return ayikla()
    print(json.dumps({"analistler": [(a.get("id"), a.get("name"), a.get("handle")) for a in p["analysts"]], "paylaşım": len(p["posts"]),
                      "özet": [a.get("id") for a in p["intel"]["analysts"]], "karne": len(p["intel"]["trackRecord"])}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
