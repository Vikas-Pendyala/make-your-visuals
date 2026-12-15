import * as THREE from "three";
import { rng } from "../movies/textures";
import { newSceneState, type SceneState } from "../movies/state";

/**
 * The Movies gallery shows many pictures (the client will supply about 70). Until the real ones arrive, every slot gets a generated
 * placeholder: its own colour, a small landscape and its number, so the layouts can be judged. To use real pictures, replace
 * `makePlaceholder` by a texture loader that reads the images (see `ITEMS`: one entry per picture).
 */
export const COUNT = 70;

export interface Item {
  i: number;
  hue: number;
  aspect: number; // width / height
  title: string;
  num: string;
  src: string; // the full-size picture
  thumb: string; // a light copy for when it is not the hero
}

export const ITEMS: Item[] = Array.from({ length: COUNT }, (_, i) => {
  const k = i % 7;
  return { i, hue: (i * 137.508) % 360, aspect: k === 2 || k === 5 ? 0.78 : k === 4 ? 1 : 1.6, title: `Film ${String(i + 1).padStart(2, "0")}`, num: String(i + 1).padStart(2, "0"), src: `/movies/dummy/${String(i + 1).padStart(2, "0")}.webp`, thumb: `/movies/dummy/t/${String(i + 1).padStart(2, "0")}.webp` };
});

/** what the page tells the scene */
export interface GApi {
  pos: number; // the carousel position, continuous (dragging and the wheel move it between pictures; it then settles on a whole number)
  huv: [number, number]; // where on the hovered card the pointer is (0..1)
  cur: number; // the picture in the middle
  hover: number;
  leaving: boolean;
  viewer: boolean; // the picture is opened full
  variant: 0 | 1; // which layout
}

/** what the scene eases every frame (shared by the layouts and the cards) */
export type GState = SceneState & { cf: number; cv: number; zp: number; zv: number; focus: number[]; fvel: number[]; hover: number[]; tx: number; ty: number; aspect: number };

export const newGState = (): GState => ({ ...newSceneState(), cf: 0, cv: 0, zp: 0, zv: 0, focus: ITEMS.map((_, i) => (i === 0 ? 1 : 0)), fvel: ITEMS.map(() => 0), hover: ITEMS.map(() => 0), tx: 0, ty: 0, aspect: 1.78 });

/** where a card is, how big, how visible: what a layout returns for one picture */
export interface Pose {
  x: number;
  y: number;
  z: number;
  rx?: number;
  ry: number;
  s: number; // height in world units
  a: number; // 0..1
  g: number; // glow
  w: number; // 0..1, how much it is "the hero" (warm rim)
  dim?: number;
}

// restrained, film-like palettes (sky top, sky middle, horizon, sun, far hills, near hills): stills graded like a movie, not a rainbow
const PAL = [
  ["#0b2a3a", "#1d5a66", "#e0894a", "#ffd9a0", "#10303a", "#06141b"], // teal and orange
  ["#0a1030", "#2b3b7a", "#d98a7a", "#ffe0c8", "#141c3e", "#070b1a"], // blue dusk
  ["#1a0e08", "#7a3a14", "#f0a54a", "#fff0c0", "#2a150a", "#0d0604"], // amber
  ["#12060a", "#5a1424", "#e0604a", "#ffd0b0", "#2a0d14", "#0a0306"], // crimson noir
  ["#04161a", "#0f5a4a", "#8ad0a0", "#e8ffd8", "#0b2e2a", "#041412"], // emerald
  ["#120a2a", "#4a2a7a", "#e08ab0", "#ffe0f0", "#24163f", "#0a0618"], // violet
  ["#0a121a", "#3a5266", "#c8d4dc", "#ffffff", "#1a2a38", "#080d13"], // steel
  ["#20140a", "#8a5a2a", "#f2c26b", "#fff4d0", "#33210f", "#0e0804"], // gold
];

export function makePlaceholder(it: Item, W = 448): THREE.CanvasTexture {
  const H = Math.round(W / it.aspect);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(it.i * 977 + 31);
  const pal = PAL[(it.i * 5 + Math.floor(it.i / 8)) % PAL.length];
  const [top, mid, hor, sunC, far, near] = pal;
  // sky
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, top);
  sky.addColorStop(0.5, mid);
  sky.addColorStop(0.78, hor);
  sky.addColorStop(1, near);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  // the sun, with a wide soft halo near the horizon
  const sx = W * (0.3 + r() * 0.4);
  const sy = H * (0.5 + r() * 0.12);
  const sr = H * (0.05 + r() * 0.03);
  const halo = g.createRadialGradient(sx, sy, 0, sx, sy, H * 0.75);
  halo.addColorStop(0, "rgba(255,255,255,.55)");
  halo.addColorStop(0.12, hor + "cc");
  halo.addColorStop(1, hor + "00");
  g.globalCompositeOperation = "screen";
  g.fillStyle = halo;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "source-over";
  g.fillStyle = sunC;
  g.beginPath();
  g.arc(sx, sy, sr, 0, Math.PI * 2);
  g.fill();
  // three ranges of hills with mist between them (smooth curves)
  const ranges = [
    { base: 0.66, amp: 0.1, col: far, mist: 0.35 },
    { base: 0.78, amp: 0.12, col: far, mist: 0.25 },
    { base: 0.9, amp: 0.1, col: near, mist: 0 },
  ];
  ranges.forEach((rg, li) => {
    g.beginPath();
    g.moveTo(0, H);
    let px = 0;
    let py = H * (rg.base - r() * rg.amp);
    g.lineTo(px, py);
    for (let k = 1; k <= 6; k++) {
      const x = (k / 6) * W;
      const y = H * (rg.base - r() * rg.amp);
      g.quadraticCurveTo((px + x) / 2, Math.min(py, y) - H * 0.03, x, y);
      px = x;
      py = y;
    }
    g.lineTo(W, H);
    g.closePath();
    g.fillStyle = li === 2 ? near : rg.col;
    g.globalAlpha = li === 2 ? 1 : 0.9 - li * 0.1;
    g.fill();
    g.globalAlpha = 1;
    if (rg.mist) {
      const m = g.createLinearGradient(0, H * (rg.base - 0.08), 0, H * (rg.base + 0.14));
      m.addColorStop(0, hor + "00");
      m.addColorStop(1, hor + Math.round(rg.mist * 90).toString(16).padStart(2, "0"));
      g.fillStyle = m;
      g.fillRect(0, H * (rg.base - 0.08), W, H * 0.22);
    }
  });
  // a vignette and fine film grain
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,.5)");
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  const dots = Math.round((W * H) / 90);
  for (let k = 0; k < dots; k++) {
    g.fillStyle = r() > 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.07)";
    g.fillRect(r() * W, r() * H, 1.2, 1.2);
  }
  // the number and a small label, kept quiet
  g.fillStyle = "rgba(255,244,224,.88)";
  g.font = `italic ${Math.round(H * 0.15)}px Georgia, 'Times New Roman', serif`;
  g.textBaseline = "alphabetic";
  g.fillText(it.num, W * 0.06, H * 0.93);
  g.font = `${Math.round(H * 0.035)}px Arial, sans-serif`;
  g.fillStyle = "rgba(255,244,224,.5)";
  g.fillText("P L A C E H O L D E R", W * 0.06, H * 0.09);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; // sampled raw and converted in the card's shader, like the rest of the Movies scenes
  t.needsUpdate = true;
  return t;
}
