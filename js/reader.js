// Reads the words on a picture, on the phone itself. Runs in a worker so the screen never freezes.
// Models: PP-OCRv4 mobile (Apache 2.0) on onnxruntime-web (MIT). No picture ever leaves the device.
import * as ort from '../vendor/ort/ort.wasm.min.mjs';
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('../vendor/ort/', import.meta.url).href;
let det, rec, keys, ready;
const V = f => new URL('../vendor/ocr/' + f, import.meta.url).href;
async function load() {
  const total = 4745517 + 10822323; let got = 0;
  const grab = async f => {
    const r = await fetch(V(f)); if (!r.ok) throw new Error('reader file missing');
    const rd = r.body.getReader(), out = [];
    for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); got += value.length; postMessage({ progress: Math.min(1, got / total) }); }
    return new Uint8Array(await new Blob(out).arrayBuffer());
  };
  const [d, r, k] = await Promise.all([grab('det.onnx'), grab('rec.onnx'), fetch(V('keys.txt')).then(x => x.text())]);
  keys = ['', ...k.replace(/\r/g, '').split('\n').filter((c, i, a) => c !== '' || i < a.length - 1), ' '];
  const o = { executionProviders: ['wasm'], enableCpuMemArena: false, enableMemPattern: false }; // give memory back between reads: phones have little
  det = await ort.InferenceSession.create(d, o); rec = await ort.InferenceSession.create(r, o);
}
const canvas = (w, h) => new OffscreenCanvas(w, h);
function tensor(ctx, w, h, mean, std) {
  const p = ctx.getImageData(0, 0, w, h).data, n = w * h, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) a[c * n + i] = (p[i * 4 + 2 - c] / 255 - mean[c]) / std[c]; // BGR
  return new ort.Tensor('float32', a, [1, 3, h, w]);
}
async function boxes(bmp, side) {
  const s = side / Math.max(bmp.width, bmp.height), w = Math.max(32, Math.round(bmp.width * s / 32) * 32), h = Math.max(32, Math.round(bmp.height * s / 32) * 32);
  const c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0, w, h);
  const m = (await det.run({ [det.inputNames[0]]: tensor(x, w, h, [.485, .456, .406], [.229, .224, .225]) }))[det.outputNames[0]].data;
  const seen = new Uint8Array(w * h), st = new Int32Array(w * h), out = [], kx = bmp.width / w, ky = bmp.height / h;
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || m[i] < .3) continue;
    let top = 0, n = 0, sx = 0, sy = 0, sp = 0; const pts = []; st[top++] = i; seen[i] = 1;
    while (top) {
      const q = st[--top], qx = q % w, qy = q / w | 0; pts.push(qx, qy); n++; sx += qx; sy += qy; sp += m[q];
      if (qx > 0 && !seen[q - 1] && m[q - 1] >= .3) { seen[q - 1] = 1; st[top++] = q - 1; }
      if (qx < w - 1 && !seen[q + 1] && m[q + 1] >= .3) { seen[q + 1] = 1; st[top++] = q + 1; }
      if (qy > 0 && !seen[q - w] && m[q - w] >= .3) { seen[q - w] = 1; st[top++] = q - w; }
      if (qy < h - 1 && !seen[q + w] && m[q + w] >= .3) { seen[q + w] = 1; st[top++] = q + w; }
    }
    if (n < 12 || sp / n < .5) continue;
    // lean of the line, so a tilted phone still reads
    const mx = sx / n, my = sy / n; let xx = 0, yy = 0, xy = 0;
    for (let j = 0; j < pts.length; j += 2) { const a = pts[j] - mx, b = pts[j + 1] - my; xx += a * a; yy += b * b; xy += a * b; }
    let ang = .5 * Math.atan2(2 * xy, xx - yy); if (Math.abs(ang) > .7 || xx < yy * 4) ang = 0;
    const cs = Math.cos(ang), sn = Math.sin(ang); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let j = 0; j < pts.length; j += 2) { const a = pts[j] - mx, b = pts[j + 1] - my, u = a * cs + b * sn, v = -a * sn + b * cs; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    let bw = u1 - u0 + 1, bh = v1 - v0 + 1; const g = bw * bh * 1.6 / (2 * (bw + bh)), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    bw += 2 * g; bh += 2 * g; if (bh < 5 || bw < 5) continue;
    out.push({ x: (mx + cu * cs - cv * sn + .5) * kx, y: (my + cu * sn + cv * cs + .5) * ky, w: bw * kx, h: bh * ky, a: ang });
  }
  return out;
}
async function words(bmp, b) {
  const H = 48, W = Math.min(960, Math.max(48, Math.ceil(H * b.w / b.h / 8) * 8)), c = canvas(W, H), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.setTransform(W / b.w, 0, 0, H / b.h, W / 2, H / 2); x.rotate(-b.a); x.drawImage(bmp, -b.x, -b.y);
  const r = (await rec.run({ [rec.inputNames[0]]: tensor(x, W, H, [.5, .5, .5], [.5, .5, .5]) }))[rec.outputNames[0]];
  const [, T, K] = r.dims, d = r.data; let s = '', last = 0, p = 0, n = 0;
  for (let t = 0; t < T; t++) { let k = 0, v = -1; for (let j = 0, o = t * K; j < K; j++) if (d[o + j] > v) { v = d[o + j]; k = j; } if (k && k !== last) { s += keys[k] || ''; p += v; n++; } last = k; }
  return { text: s, conf: n ? p / n : 0 };
}
let dead = 0; // reads up to this number were for a screen the user has left
onmessage = async ({ data: { id, bmp, side = 960, max = 40, warm, cancel } }) => {
  if (cancel) { dead = Math.max(dead, cancel); return; }
  try {
    try { await (ready ||= load()); } catch (e) { return postMessage({ id, fatal: 1, error: String(e && e.message || e) }); } // a failed start cannot be retried in here, the app makes a new worker
    if (warm) return postMessage({ id, ok: 1 });
    if (id <= dead) return postMessage({ id, lines: [], cancelled: 1 });
    const t = performance.now(), bs = (await boxes(bmp, side)).sort((a, b) => b.h * Math.min(b.w, b.h * 8) - a.h * Math.min(a.w, a.h * 8)).slice(0, max), out = [];
    for (const b of bs) { if (id <= dead) break; const w = await words(bmp, b); if (w.conf > .45 && w.text.trim()) out.push({ ...b, ...w }); }
    const W = bmp.width, Hh = bmp.height; postMessage({ id, lines: out, W, H: Hh, ms: performance.now() - t });
  } catch (e) { postMessage({ id, error: String(e && e.message || e) }); } finally { bmp?.close?.(); }
};
