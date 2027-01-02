/* Cihazda görüntü tanıma işçisi: resim → 512 sayılık özet + ışık/renk. Görsel cihazdan çıkmaz.
   Model TinyCLIP ViT-8M/16 (yalnız görüntü yarısı, 8 bit), çalıştırıcı ONNX Runtime Web 1.14.0; ikisi de MIT (LICENSE.txt). */
"use strict";
importScripts("ort.min.js");
const ac = async u => { const r = await fetch(u); if (!r.ok) throw new Error("model " + r.status); return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); };
let S = null;
const kur = () => S ||= (async () => {
  const [w, m] = await Promise.all([ac("ort-wasm-simd.wasm.gz"), ac("tinyclip8.onnx.gz")]), u = URL.createObjectURL(new Blob([w], { type: "application/wasm" }));
  ort.env.wasm.numThreads = 1; ort.env.wasm.simd = true; ort.env.wasm.proxy = false; ort.env.wasm.wasmPaths = { "ort-wasm-simd.wasm": u, "ort-wasm.wasm": u };
  return ort.InferenceSession.create(new Uint8Array(m), { executionProviders: ["wasm"] });
})().catch(e => { S = null; throw e; });
const N = 224, O = [.48145466, .4578275, .40821073], D = [.26862954, .26130258, .27577711];
function hazir(b) {
  const s = N / Math.min(b.width, b.height), w = Math.max(N, Math.round(b.width * s)), h = Math.max(N, Math.round(b.height * s));
  /* büyük resmi yarı yarıya küçülterek indir: tek adımda kırçıllaşıyor */
  let k = b, kw = b.width, kh = b.height; while (kw > w * 2) { kw = Math.round(kw / 2); kh = Math.round(kh / 2); const c = new OffscreenCanvas(kw, kh); c.getContext("2d").drawImage(k, 0, 0, kw, kh); k = c; }
  const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = "high"; x.drawImage(k, 0, 0, w, h);
  const Y = [[(w - N) >> 1, (h - N) >> 1]]; if (w - N > 20 || h - N > 20) Y.push([0, 0], [w - N, h - N]);
  const f = new Float32Array(Y.length * 3 * N * N); Y.forEach(([a, z], j) => { const d = x.getImageData(a, z, N, N).data; for (let i = 0; i < N * N; i++) for (let q = 0; q < 3; q++) f[(j * 3 + q) * N * N + i] = (d[i * 4 + q] / 255 - O[q]) / D[q]; });
  const d = x.getImageData(0, 0, w, h).data; let r = 0, g = 0, m = 0, n = 0, e2 = 0; for (let i = 0; i < d.length; i += 28) { r += d[i]; g += d[i + 1]; m += d[i + 2]; const l = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; e2 += l * l; n++; }
  const l = (r * .3 + g * .59 + m * .11) / n; return { f, n: Y.length, isik: { l: Math.round(l), sicak: Math.round((r - m) / n), kon: Math.round(Math.sqrt(Math.max(0, e2 / n - l * l))) } };
}
onmessage = async e => { const { id, b } = e.data; try {
  if (!b) { await kur(); return postMessage({ id, ok: 1 }); }
  const s = await kur(), H = hazir(b); b.close?.();
  const E = (await s.run({ pixel_values: new ort.Tensor("float32", H.f, [H.n, 3, N, N]) })).image_embeds.data, v = new Float32Array(512);
  for (let j = 0; j < H.n; j++) { let n = 0; for (let i = 0; i < 512; i++) n += E[j * 512 + i] ** 2; n = Math.sqrt(n) || 1; for (let i = 0; i < 512; i++) v[i] += E[j * 512 + i] / n; }
  let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1; for (let i = 0; i < 512; i++) v[i] /= n;
  postMessage({ id, v, isik: H.isik }, [v.buffer]);
} catch (x) { postMessage({ id, hata: String(x?.message || x).slice(0, 160) }); } };
