import * as THREE from "three";

/** small seeded random, so every visit paints the same stone and the same cracks */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

function tex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** value noise on a wrapping grid (so textures tile) */
function makeNoise(size: number, cells: number, seed: number) {
  const r = rng(seed);
  const grid = new Float32Array(cells * cells);
  for (let i = 0; i < grid.length; i++) grid[i] = r();
  return (x: number, y: number) => {
    const fx = (x / size) * cells;
    const fy = (y / size) * cells;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const g = (ix: number, iy: number) => grid[(((iy % cells) + cells) % cells) * cells + (((ix % cells) + cells) % cells)];
    const a = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * sx;
    const b = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
}

/** speckled black stone: a colour map and a bump map from the same pattern */
export function makeStone(size = 512, seed = 7) {
  const n1 = makeNoise(size, 6, seed);
  const n2 = makeNoise(size, 24, seed + 1);
  const n3 = makeNoise(size, 96, seed + 2);
  const { c, g } = canvas(size, size);
  const { c: cb, g: gb } = canvas(size, size);
  const img = g.createImageData(size, size);
  const imb = gb.createImageData(size, size);
  const r = rng(seed + 9);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = n1(x, y) * 0.5 + n2(x, y) * 0.3 + n3(x, y) * 0.2;
      const speck = r() > 0.985 ? 0.35 + r() * 0.4 : 0;
      const l = 14 + v * 22 + speck * 60;
      const i = (y * size + x) * 4;
      img.data[i] = l * 0.92;
      img.data[i + 1] = l * 1.02;
      img.data[i + 2] = l * 1.12;
      img.data[i + 3] = 255;
      const bmp = 110 + v * 90 + speck * 80;
      imb.data[i] = imb.data[i + 1] = imb.data[i + 2] = bmp;
      imb.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  gb.putImageData(imb, 0, 0);
  const map = tex(c);
  const bump = tex(cb, false);
  [map, bump].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  });
  return { map, bump };
}

/** the wet, cracked stone floor: a roughness map and a bump map (cracks are rough and sunken, the rest is polished) */
export function makeFloor(size = 1024, seed = 21) {
  const n1 = makeNoise(size, 5, seed);
  const n2 = makeNoise(size, 20, seed + 1);
  const { c: cr, g: gr } = canvas(size, size);
  const { c: cb, g: gb } = canvas(size, size);
  const imr = gr.createImageData(size, size);
  const imb = gb.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = n1(x, y) * 0.65 + n2(x, y) * 0.35;
      const i = (y * size + x) * 4;
      // roughness: polished with soft patches (puddles are smoother)
      const rough = 0.16 + 0.34 * smoothstep(0.35, 0.8, v);
      imr.data[i] = imr.data[i + 1] = imr.data[i + 2] = Math.round(rough * 255);
      imr.data[i + 3] = 255;
      const b = 128 + (n2(x, y) - 0.5) * 50;
      imb.data[i] = imb.data[i + 1] = imb.data[i + 2] = b;
      imb.data[i + 3] = 255;
    }
  }
  gr.putImageData(imr, 0, 0);
  gb.putImageData(imb, 0, 0);
  // cracks: random walks with a few branches, drawn wrapped so the texture tiles
  const r = rng(seed + 5);
  const crack = (x: number, y: number, ang: number, len: number, depth: number) => {
    let px = x;
    let py = y;
    let a = ang;
    for (let s = 0; s < len; s++) {
      a += (r() - 0.5) * 0.5;
      const nx = px + Math.cos(a) * 5;
      const ny = py + Math.sin(a) * 5;
      for (const [ox, oy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
        gr.strokeStyle = "rgba(255,255,255,0.95)";
        gr.lineWidth = 1.4;
        gr.beginPath();
        gr.moveTo(px + ox, py + oy);
        gr.lineTo(nx + ox, ny + oy);
        gr.stroke();
        gb.strokeStyle = "rgba(0,0,0,0.9)";
        gb.lineWidth = 2.2;
        gb.beginPath();
        gb.moveTo(px + ox, py + oy);
        gb.lineTo(nx + ox, ny + oy);
        gb.stroke();
      }
      px = nx;
      py = ny;
      if (depth < 2 && r() < 0.035) crack(px, py, a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.6), len * 0.45, depth + 1);
    }
  };
  for (let k = 0; k < 26; k++) crack(r() * size, r() * size, r() * Math.PI * 2, 60 + r() * 120, 0);
  const rough = tex(cr, false);
  const bump = tex(cb, false);
  [rough, bump].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  });
  return { rough, bump };
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** a soft round glow, for dust, flares and lamps */
export function makeSoftSprite(size = 128, hard = 0.0) {
  const { c, g } = canvas(size, size);
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.15 + hard, "rgba(255,255,255,0.7)");
  gr.addColorStop(0.45, "rgba(255,255,255,0.16)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return tex(c);
}

/** tileable cloud noise (alpha only) for the drifting haze */
export function makeCloud(size = 512, seed = 3) {
  const nA = makeNoise(size, 4, seed);
  const nB = makeNoise(size, 8, seed + 1);
  const nC = makeNoise(size, 16, seed + 2);
  const nD = makeNoise(size, 32, seed + 3);
  const { c, g } = canvas(size, size);
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = nA(x, y) * 0.5 + nB(x, y) * 0.28 + nC(x, y) * 0.15 + nD(x, y) * 0.07;
      const a = smoothstep(0.35, 0.78, v);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = tex(c, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** the family names the page's fonts were registered under (next/font gives them generated names) */
export function fontFamily(kind: "serif" | "sans" | "num") {
  const fallback = kind === "sans" ? "system-ui, sans-serif" : "Georgia, serif";
  if (typeof document === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(kind === "serif" ? "--f-serif" : kind === "sans" ? "--f-sans" : "--f-num").trim();
  return v || fallback;
}

export async function ensureFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  const fam = fontFamily("serif");
  try {
    const num = fontFamily("num");
    await Promise.all([document.fonts.load(`600 40px ${fam}`), document.fonts.load(`500 40px ${fam}`), document.fonts.load(`italic 500 40px ${fam}`), document.fonts.load(`600 40px ${num}`), document.fonts.load(`500 40px ${num}`)]);
  } catch {
    /* the fallback serif is fine */
  }
}

/** the "01  Selected films  ->" pill, as drawn in the client's picture: dark green glass with a gold rim */
export function makePill(num: string, title: string, aspect = 5.1, W = 1400) {
  const H = Math.round(W / aspect);
  const { c, g } = canvas(W, H);
  const pad = H * 0.07;
  const r = (H - pad * 2) / 2;
  const x0 = pad;
  const y0 = pad;
  const w = W - pad * 2;
  const h = H - pad * 2;
  const path = () => {
    g.beginPath();
    g.moveTo(x0 + r, y0);
    g.lineTo(x0 + w - r, y0);
    g.arc(x0 + w - r, y0 + r, r, -Math.PI / 2, Math.PI / 2);
    g.lineTo(x0 + r, y0 + h);
    g.arc(x0 + r, y0 + r, r, Math.PI / 2, (Math.PI * 3) / 2);
    g.closePath();
  };
  // soft golden halo
  g.save();
  g.shadowColor = "rgba(242,196,106,0.55)";
  g.shadowBlur = H * 0.16;
  path();
  g.fillStyle = "#0b211c";
  g.fill();
  g.restore();
  // dark green glass
  path();
  const fill = g.createLinearGradient(0, y0, 0, y0 + h);
  fill.addColorStop(0, "#143a31");
  fill.addColorStop(0.55, "#0d2a24");
  fill.addColorStop(1, "#0a1f1b");
  g.fillStyle = fill;
  g.fill();
  // a faint sheen along the top
  g.save();
  path();
  g.clip();
  const sheen = g.createLinearGradient(0, y0, 0, y0 + h * 0.55);
  sheen.addColorStop(0, "rgba(255,244,214,0.16)");
  sheen.addColorStop(1, "rgba(255,244,214,0)");
  g.fillStyle = sheen;
  g.fillRect(x0, y0, w, h * 0.55);
  g.restore();
  // the gold rim
  path();
  const rim = g.createLinearGradient(x0, 0, x0 + w, 0);
  rim.addColorStop(0, "#f2d38a");
  rim.addColorStop(0.5, "#cfa24e");
  rim.addColorStop(1, "#f3d58e");
  g.lineWidth = H * 0.05;
  g.strokeStyle = rim;
  g.stroke();
  // text
  const fam = fontFamily("serif");
  g.textBaseline = "alphabetic";
  const baseY = y0 + h * 0.665;
  const numSize = h * 0.62;
  g.font = `500 ${numSize}px ${fontFamily("num")}`;
  g.fillStyle = "#ecc974";
  g.fillText(num, x0 + h * 0.62, baseY);
  // fit the title between the number and the arrow
  const tx = x0 + h * 1.52;
  const arrowW = h * 0.62;
  const maxW = x0 + w - h * 1.15 - arrowW - tx;
  let fs = h * 0.7;
  g.font = `600 ${fs}px ${fam}`;
  const mw = g.measureText(title).width;
  if (mw > maxW) {
    fs *= maxW / mw;
    g.font = `600 ${fs}px ${fam}`;
  }
  g.fillStyle = "#f6ecd2";
  g.shadowColor = "rgba(0,0,0,0.5)";
  g.shadowBlur = h * 0.05;
  g.fillText(title, tx, baseY);
  g.shadowBlur = 0;
  // the arrow, drawn as lines so it stays crisp
  const ax1 = x0 + w - h * 1.0 - arrowW;
  const ax2 = x0 + w - h * 1.0;
  const ay = y0 + h * 0.5;
  g.lineWidth = h * 0.055;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = "#f6ecd2";
  g.beginPath();
  g.moveTo(ax1, ay);
  g.lineTo(ax2, ay);
  g.moveTo(ax2 - h * 0.19, ay - h * 0.19);
  g.lineTo(ax2, ay);
  g.lineTo(ax2 - h * 0.19, ay + h * 0.19);
  g.stroke();
  return tex(c);
}

/** the brass plate on the projector: BHARGAV MERUGU */
export function makePlaque(W = 1024, H = 256) {
  const { c, g } = canvas(W, H);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1b2229");
  bg.addColorStop(1, "#0d1217");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // brushed grain
  const r = rng(11);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(255,255,255,${r() * 0.035})`;
    g.fillRect(r() * W, r() * H, 20 + r() * 120, 1);
  }
  // engraved gold lettering
  const fam = fontFamily("serif");
  g.font = `600 ${H * 0.3}px ${fam}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const text = "BHARGAV MERUGU";
  const sp = H * 0.045;
  // manual letter spacing
  let total = 0;
  const widths = [...text].map((ch) => {
    const m = g.measureText(ch).width;
    total += m + sp;
    return m;
  });
  let x = W / 2 - total / 2 + sp / 2;
  const gold = g.createLinearGradient(0, H * 0.3, 0, H * 0.7);
  gold.addColorStop(0, "#f3d890");
  gold.addColorStop(1, "#b98a3a");
  g.textAlign = "left";
  g.fillStyle = gold;
  g.shadowColor = "rgba(255,200,100,0.35)";
  g.shadowBlur = H * 0.05;
  [...text].forEach((ch, i) => {
    g.fillText(ch, x, H * 0.52);
    x += widths[i] + sp;
  });
  return tex(c);
}

/** a leaf's skin: dark glossy green with a pale midrib and veins */
export function makeLeaf(W = 256, H = 512) {
  const { c, g } = canvas(W, H);
  const gr = g.createLinearGradient(0, 0, W, 0);
  gr.addColorStop(0, "#06251e");
  gr.addColorStop(0.5, "#0e5e47");
  gr.addColorStop(1, "#06251e");
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(160,235,200,0.55)";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(W / 2, 0);
  g.lineTo(W / 2, H);
  g.stroke();
  g.lineWidth = 1.2;
  g.strokeStyle = "rgba(120,210,170,0.28)";
  for (let y = 18; y < H; y += 17) {
    g.beginPath();
    g.moveTo(W / 2, y);
    g.quadraticCurveTo(W * 0.78, y - 26, W * 0.97, y - 62);
    g.moveTo(W / 2, y);
    g.quadraticCurveTo(W * 0.22, y - 26, W * 0.03, y - 62);
    g.stroke();
  }
  return tex(c);
}
