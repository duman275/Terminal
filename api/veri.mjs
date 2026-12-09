/* Cybernetic veri aracı (Vercel sunucu fonksiyonu): tarayıcının CORS yüzünden okuyamadığı BIST verisini getirir.
   Yalnızca izin listesindeki salt okuma adresleri; kişisel veri, anahtar ya da çerez taşımaz. */
const ALLOW = ["www.isyatirim.com.tr", "query1.finance.yahoo.com", "query2.finance.yahoo.com"];
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") { res.status(405).json({ error: "yalnızca GET" }); return; }
  let u; try { u = new URL(String(req.query.u || "")); } catch { res.status(400).json({ error: "adres yok" }); return; }
  if (u.protocol !== "https:" || !ALLOW.includes(u.hostname)) { res.status(403).json({ error: "izin verilmeyen adres" }); return; }
  try {
    const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (compatible; CyberneticVeri/1.0)", Accept: "application/json" }, signal: AbortSignal.timeout(12000) });
    const body = await r.text();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", /interval=(1d|1wk|1mo)|HisseTekil/.test(u.search) ? "s-maxage=600" : "s-maxage=20");
    res.status(r.status).send(body);
  } catch (e) { res.status(502).json({ error: "kaynak cevap vermedi" }); }
}
