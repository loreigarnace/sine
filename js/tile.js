// Finds the poster under the finger. A menu of posters sits on a plain background: walking up and down from the finger,
// the first plain strip is the gap above and below the row; inside that row, the first columns that look like the same
// background are the gaps left and right of the poster. Only that box is then read, so the poster next door cannot answer.
// Returns {x,y,w,h} in the picture's own pixels, or null when there is no such box (a banner, one big poster, a tilted phone).
export function tile(src, tx, ty, R) {
  const W = src.width, H = src.height, x0 = Math.max(0, Math.round(tx - R)), y0 = Math.max(0, Math.round(ty - R * 1.5)), x1 = Math.min(W, Math.round(tx + R)), y1 = Math.min(H, Math.round(ty + R * 1.5));
  const k = Math.min(1, 320 / (x1 - x0)), w = Math.round((x1 - x0) * k), h = Math.round((y1 - y0) * k); if (w < 40 || h < 40) return null;
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, w, h);
  const p = g.getImageData(0, 0, w, h).data, v = new Float32Array(w * h); for (let i = 0; i < w * h; i++) v[i] = p[i * 4] * .3 + p[i * 4 + 1] * .59 + p[i * 4 + 2] * .11;
  const px = Math.round((tx - x0) * k), py = Math.round((ty - y0) * k);
  const flat = (y, a, b) => { let s = 0, q = 0; for (let x = a; x <= b; x++) { const t = v[y * w + x]; s += t; q += t * t; } const n = b - a + 1, m = s / n; return [Math.sqrt(Math.max(0, q / n - m * m)), m]; };
  for (const span of [.34, .2, .12]) { // how wide the row is looked for: wide is surer, narrow survives a tilted phone
    const a = Math.max(0, Math.round(px - w * span)), b = Math.min(w - 1, Math.round(px + w * span)); let top = -1, bot = -1, B = 0;
    for (let y = py - 4; y >= 0; y--) { const [sd, m] = flat(y, a, b); if (sd <= 7) { top = y + 1; B = m; break; } }
    for (let y = py + 4; y < h; y++) { const [sd, m] = flat(y, a, b); if (sd <= 7 && Math.abs(m - B) <= 14) { bot = y - 1; B = (B + m) / 2; break; } }
    if (top < 0 || bot < 0 || bot - top < 14) continue;
    // a column of the row that is background from top to bottom; a pixel of lean either way is allowed
    const gap = x => { if (x < 1 || x > w - 2) return true; let s = 0; for (let y = top + 1; y < bot; y++) s += Math.min(Math.abs(v[y * w + x] - B), Math.abs(v[y * w + x - 1] - B), Math.abs(v[y * w + x + 1] - B)); return s / (bot - top - 1) <= 8; };
    if (gap(px)) continue; let L = px, Rr = px; while (L > 0 && !gap(L - 1)) L--; while (Rr < w - 1 && !gap(Rr + 1)) Rr++;
    const bw = Rr - L + 1, bh = bot - top + 1, r = bh / bw; if (bw < 14 || L <= 1 || Rr >= w - 2 || r < .38 || r > 2.5) continue;
    return { x: x0 + L / k, y: y0 + top / k, w: bw / k, h: bh / k }; }
  return null;
}
