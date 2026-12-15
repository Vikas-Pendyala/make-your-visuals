/** Reads a smooth height map out of a photograph: sea flat, land raised, hills higher, clouds highest. */
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export function buildHeights(img: CanvasImageSource, w: number, h: number, night = false) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  let H = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = d[i * 4] / 255;
    const gg = d[i * 4 + 1] / 255;
    const b = d[i * 4 + 2] / 255;
    const mx = Math.max(r, gg, b);
    const mn = Math.min(r, gg, b);
    const sat = mx > 0 ? (mx - mn) / mx : 0;
    const lum = 0.299 * r + 0.587 * gg + 0.114 * b;
    let v: number;
    if (night) {
      // night view: dark blue water stays flat, the lit city rises with its brightness
      if (b > r * 1.02 && b >= gg * 0.9 && lum < 0.5) v = 0;
      else v = 0.12 + Math.min(lum, 0.9) * 0.6;
    } else if (lum > 0.7 && sat < 0.14) v = 0.7; // cloud
    else if (b > r * 1.04 && b >= gg * 0.92) v = 0; // sea
    else if (gg > r * 1.04 && gg > b * 1.04 && lum < 0.5) v = 0.5; // vegetation / hills
    else if (sat < 0.22 && lum > 0.38) v = 0.3; // buildings
    else v = 0.18; // sand, roads, ground
    H[i] = v;
  }
  // soften so the surface is smooth, not noisy
  for (let pass = 0; pass < 4; pass++) {
    const N = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let s = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            s += H[clamp(y + dy, 0, h - 1) * w + clamp(x + dx, 0, w - 1)];
            n++;
          }
        N[y * w + x] = s / n;
      }
    H = N;
  }
  return H;
}
