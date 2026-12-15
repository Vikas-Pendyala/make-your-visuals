"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import data from "@/data/vizag.json";
import { episodes } from "@/lib/world";
import { MAP_SIZE, hills, landmarks, project, urban } from "@/lib/geo";
import { seriesStage, stepSeries } from "@/lib/seriesStage";

/* ------------------------------------------------------------------ *
 * Real Visakhapatnam, from OpenStreetMap data (coastline + roads), painted into
 * textures at start-up: land/sea mask, hills, and a glowing city-light map.
 * World units are kilometres. x = east, -z = north.
 * ------------------------------------------------------------------ */

// Texture resolution adapts to the device (set once, before the map is built).
let PX_W = 2048;
let PX_H = Math.round((PX_W * MAP_SIZE.h) / MAP_SIZE.w);
let PX_PER_KM = PX_W / MAP_SIZE.w;
const setResolution = (w: number) => {
  PX_W = w;
  PX_H = Math.round((w * MAP_SIZE.h) / MAP_SIZE.w);
  PX_PER_KM = w / MAP_SIZE.w;
};
const RELIEF = 0.36; // km of vertical exaggeration at full height: hills that read as hills, not as pyramids, up close

const toPx = (x: number, y: number): [number, number] => [
  ((x + MAP_SIZE.w / 2) / MAP_SIZE.w) * PX_W,
  ((MAP_SIZE.h / 2 - y) / MAP_SIZE.h) * PX_H,
];

const prng = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const canvas = () => {
  const c = document.createElement("canvas");
  c.width = PX_W;
  c.height = PX_H;
  return c;
};

/** One path, one stroke: far cheaper than a stroke (and glow pass) per road. */
const strokeWays = (ctx: CanvasRenderingContext2D, ways: number[][]) => {
  ctx.beginPath();
  for (const w of ways) {
    for (let i = 0; i < w.length; i += 2) {
      const [px, py] = toPx(w[i], w[i + 1]);
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
  }
  ctx.stroke();
};

export interface MapAssets {
  terrain: THREE.DataTexture; // R land, G (land: slope rim / sea: soft shoreline), B height, A hill-shade
  lights: THREE.CanvasTexture;
  land: Uint8Array;
  height: Uint8Array;
  landFraction: number;
}

let cache: MapAssets | null = null;
export const getMap = (lite: boolean) => {
  if (!cache) {
    setResolution(lite ? 1024 : 2048);
    cache = buildMap();
  }
  return cache;
};

function buildMap(): MapAssets {
  const K = PX_W / 2048; // scale pixel-based sizes with resolution
  const coast = data.coast as number[][];
  const roads = data.roads as Record<"major" | "secondary" | "tertiary", number[][]>;

  // 1. Land / sea: draw the coastline as a barrier, flood-fill the sea, the rest is land.
  const barrier = canvas();
  const bctx = barrier.getContext("2d", { willReadFrequently: true })!;
  bctx.strokeStyle = "#fff";
  bctx.lineWidth = Math.max(2, 3 * K);
  bctx.lineJoin = "round";
  strokeWays(bctx, coast);
  const bd = bctx.getImageData(0, 0, PX_W, PX_H).data;
  const N = PX_W * PX_H;
  const state = new Uint8Array(N); // 0 free, 1 barrier, 2 sea
  for (let i = 0; i < N; i++) if (bd[i * 4 + 3] >= 128) state[i] = 1;
  const [sx0, sy0] = project(17.63, 83.45);
  const [sx, sy] = toPx(sx0, sy0);
  const stack: number[] = [Math.min(PX_W - 2, Math.round(sx)), Math.min(PX_H - 2, Math.max(1, Math.round(sy)))];
  while (stack.length) {
    const y = stack.pop()!;
    const x = stack.pop()!;
    let row = y * PX_W;
    if (state[row + x] !== 0) continue;
    let xl = x;
    while (xl > 0 && state[row + xl - 1] === 0) xl--;
    let xr = x;
    while (xr < PX_W - 1 && state[row + xr + 1] === 0) xr++;
    for (let i = xl; i <= xr; i++) state[row + i] = 2;
    for (let dy = -1; dy <= 1; dy += 2) {
      const ny = y + dy;
      if (ny < 0 || ny >= PX_H) continue;
      row = ny * PX_W;
      let span = false;
      for (let i = xl; i <= xr; i++) {
        if (state[row + i] === 0) {
          if (!span) {
            stack.push(i, ny);
            span = true;
          }
        } else span = false;
      }
    }
  }
  const sea = state;
  const land = new Uint8Array(PX_W * PX_H);
  let landCount = 0;
  for (let i = 0; i < land.length; i++) {
    const l = sea[i] === 2 ? 0 : 1;
    land[i] = l;
    landCount += l;
  }
  const landFraction = landCount / land.length;

  // Soft shoreline: average the mask into a small grid, blur it, then sample it bilinearly.
  const BLK = Math.max(4, Math.round(PX_W / 128));
  const SW = Math.ceil(PX_W / BLK);
  const SH = Math.ceil(PX_H / BLK);
  let grid = new Float32Array(SW * SH);
  for (let y = 0; y < PX_H; y++) {
    const gy = (y / BLK) | 0;
    for (let x = 0; x < PX_W; x++) grid[gy * SW + ((x / BLK) | 0)] += land[y * PX_W + x];
  }
  for (let i = 0; i < grid.length; i++) grid[i] /= BLK * BLK;
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(SW * SH);
    for (let y = 0; y < SH; y++)
      for (let x = 0; x < SW; x++) {
        let sum = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= SW || yy >= SH) continue;
            sum += grid[yy * SW + xx];
            n++;
          }
        next[y * SW + x] = sum / n;
      }
    grid = next;
  }
  const softAt = (px: number, py: number) => {
    const fx = Math.min(SW - 1.001, Math.max(0, px / BLK - 0.5));
    const fy = Math.min(SH - 1.001, Math.max(0, py / BLK - 0.5));
    const x0 = fx | 0;
    const y0 = fy | 0;
    const tx = fx - x0;
    const ty = fy - y0;
    const a0 = grid[y0 * SW + x0] * (1 - tx) + grid[y0 * SW + x0 + 1] * tx;
    const a1 = grid[(y0 + 1) * SW + x0] * (1 - tx) + grid[(y0 + 1) * SW + x0 + 1] * tx;
    return a0 * (1 - ty) + a1 * ty;
  };

  // 2. Hills: soft blobs plus seeded sub-blobs for a natural, ridged look.
  const hc = canvas();
  const hx = hc.getContext("2d", { willReadFrequently: true })!;
  hx.fillStyle = "#000";
  hx.fillRect(0, 0, PX_W, PX_H);
  hx.globalCompositeOperation = "lighter";
  const rnd = prng(11);
  const blob = (x: number, y: number, r: number, a: number) => {
    const [px, py] = toPx(x, y);
    const rr = r * PX_PER_KM;
    const g = hx.createRadialGradient(px, py, 0, px, py, rr);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.22, `rgba(255,255,255,${a * 0.9})`);
    g.addColorStop(0.5, `rgba(255,255,255,${a * 0.5})`);
    g.addColorStop(0.78, `rgba(255,255,255,${a * 0.16})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    hx.fillStyle = g;
    hx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  };
  for (const h of hills) {
    const [x, y] = project(h.lat, h.lon);
    blob(x, y, h.r, h.h * 0.7);
    for (let i = 0; i < 7; i++) {
      const a = rnd() * 6.283;
      const d = rnd() * h.r * 0.7;
      blob(x + Math.cos(a) * d, y + Math.sin(a) * d, h.r * (0.35 + rnd() * 0.3), h.h * 0.35);
    }
  }
  const hd = hx.getImageData(0, 0, PX_W, PX_H).data;

  // 3. Pack terrain into raw RGBA (no canvas, so alpha is never premultiplied):
  //    R land, G (land: slope rim / sea: soft shoreline), B height, A hill-shade.
  //    Lighting is computed once here, so the shader needs a single texture read for the terrain.
  const height = new Uint8Array(PX_W * PX_H);
  for (let i = 0; i < height.length; i++) height[i] = land[i] ? hd[i * 4] : 0;
  const hAt = (x: number, y: number) => height[Math.min(PX_H - 1, Math.max(0, y)) * PX_W + Math.min(PX_W - 1, Math.max(0, x))];
  const slopeK = RELIEF / (8 * (MAP_SIZE.w / PX_W)) / 255;
  const LX = 0.7;
  const LY = -0.35;
  const LZ = 0.55;
  const LL = Math.hypot(LX, LY, LZ);
  const tdata = new Uint8Array(PX_W * PX_H * 4);
  for (let y = 0; y < PX_H; y++) {
    const row = PX_H - 1 - y; // texture rows start at the south edge (v = 0)
    for (let x = 0; x < PX_W; x++) {
      const i = y * PX_W + x;
      const o = (row * PX_W + x) * 4;
      let g: number;
      let shade = 0;
      if (land[i]) {
        const nx = -(hAt(x + 4, y) - hAt(x - 4, y)) * slopeK;
        const ny = -(hAt(x, y - 4) - hAt(x, y + 4)) * slopeK;
        const len = Math.hypot(nx, ny, 1);
        shade = Math.min(1, Math.max(0, (nx * LX + ny * LY + LZ) / (len * LL)));
        g = Math.min(1, Math.pow(1 - 1 / len, 1.5) * 2.2);
      } else {
        g = softAt(x, y);
      }
      tdata[o] = land[i] ? 255 : 0;
      tdata[o + 1] = Math.round(g * 255);
      tdata[o + 2] = height[i];
      tdata[o + 3] = Math.round(shade * 255);
    }
  }
  const terrain = new THREE.DataTexture(tdata, PX_W, PX_H, THREE.RGBAFormat);
  terrain.magFilter = THREE.LinearFilter;
  terrain.minFilter = THREE.LinearMipmapLinearFilter;
  terrain.generateMipmaps = true;
  terrain.anisotropy = 8;
  terrain.wrapS = terrain.wrapT = THREE.ClampToEdgeWrapping;
  terrain.needsUpdate = true;

  // 4. City lights: glowing roads, a scatter of lit windows along them, and dense urban cores.
  const lc = canvas();
  const lx = lc.getContext("2d")!;
  lx.fillStyle = "#000";
  lx.fillRect(0, 0, PX_W, PX_H);
  lx.globalCompositeOperation = "lighter";
  lx.lineCap = "round";
  lx.lineJoin = "round";
  const onLand = (px: number, py: number) => {
    const x = Math.round(px);
    const y = Math.round(py);
    return x >= 0 && y >= 0 && x < PX_W && y < PX_H && land[y * PX_W + x] === 1;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.283 * rnd());
  const dot = (px: number, py: number) => {
    if (!onLand(px, py)) return;
    const k = rnd();
    lx.fillStyle = k > 0.82 ? `rgba(190,225,255,${0.35 + rnd() * 0.6})` : `rgba(255,${160 + Math.round(rnd() * 60)},${70 + Math.round(rnd() * 50)},${0.3 + rnd() * 0.7})`;
    const s = Math.max(1, (1 + rnd() * 1.1) * K);
    lx.fillRect(px, py, s, s);
  };

  lx.strokeStyle = "rgba(255,150,60,0.7)";
  lx.lineWidth = 2.6 * K;
  lx.shadowColor = "rgba(255,140,50,0.9)";
  lx.shadowBlur = 9 * K;
  strokeWays(lx, coast);
  lx.shadowBlur = 0;

  const classes: ["tertiary" | "secondary" | "major", string, number, number, number][] = [
    ["tertiary", "rgba(255,150,70,0.3)", 0.9, 0.06, 0.1],
    ["secondary", "rgba(255,170,80,0.55)", 1.4, 0.08, 0.14],
    ["major", "rgba(255,196,110,0.95)", 2.2, 0.1, 0.2],
  ];
  for (const [cls, color, width, step, spread] of classes) {
    lx.strokeStyle = color;
    lx.lineWidth = Math.max(0.8, width * K);
    if (cls === "major") {
      lx.shadowColor = "rgba(255,170,70,0.85)";
      lx.shadowBlur = 6 * K;
    }
    strokeWays(lx, roads[cls]);
    lx.shadowBlur = 0;
    for (const w of roads[cls]) {
      for (let i = 0; i + 3 < w.length; i += 2) {
        const [ax, ay] = toPx(w[i], w[i + 1]);
        const [bx, by] = toPx(w[i + 2], w[i + 3]);
        const len = Math.hypot(bx - ax, by - ay) / PX_PER_KM;
        const n = Math.max(1, Math.floor(len / step));
        for (let k = 0; k < n; k++) {
          const t = k / n;
          const cx = ax + (bx - ax) * t;
          const cy = ay + (by - ay) * t;
          for (let j = 0; j < 2; j++) dot(cx + gauss() * spread * PX_PER_KM, cy + gauss() * spread * PX_PER_KM);
        }
      }
    }
  }
  for (const u of urban) {
    const [ux, uy] = project(u.lat, u.lon);
    const [cx, cy] = toPx(ux, uy);
    for (let i = 0; i < u.n; i++) dot(cx + gauss() * (u.r / 2.3) * PX_PER_KM, cy + gauss() * (u.r / 2.3) * PX_PER_KM);
    const g = lx.createRadialGradient(cx, cy, 0, cx, cy, u.r * PX_PER_KM);
    g.addColorStop(0, "rgba(255,150,60,0.16)");
    g.addColorStop(1, "rgba(255,150,60,0)");
    lx.fillStyle = g;
    lx.fillRect(cx - u.r * PX_PER_KM, cy - u.r * PX_PER_KM, u.r * 2 * PX_PER_KM, u.r * 2 * PX_PER_KM);
  }

  const mk = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };
  return { terrain, lights: mk(lc), land, height, landFraction };
}

export const groundAt = (m: MapAssets, xKm: number, yKm: number) => {
  const [px, py] = toPx(xKm, yKm);
  const x = Math.min(PX_W - 1, Math.max(0, Math.round(px)));
  const y = Math.min(PX_H - 1, Math.max(0, Math.round(py)));
  return (m.height[y * PX_W + x] / 255) * RELIEF;
};

/** true where the point is land (not sea) */
export const isLand = (m: MapAssets, xKm: number, yKm: number) => {
  const [px, py] = toPx(xKm, yKm);
  const x = Math.min(PX_W - 1, Math.max(0, Math.round(px)));
  const y = Math.min(PX_H - 1, Math.max(0, Math.round(py)));
  return m.land[y * PX_W + x] > 0;
};

/* ------------------------------ shaders ------------------------------ */

const terrainVert = /* glsl */ `
uniform sampler2D uTerrain; uniform float uRelief;
varying vec2 vUv; varying vec3 vWorld;
void main(){
  vUv = uv;
  vec4 t = texture2D(uTerrain, uv);
  vec3 p = position; p.z += t.b * t.r * uRelief;
  vec4 w = modelMatrix * vec4(p, 1.);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const terrainFrag = /* glsl */ `
uniform sampler2D uTerrain; uniform sampler2D uLights;
uniform float uTime; uniform vec3 uFocus; uniform vec2 uFade; uniform float uLightK;
varying vec2 vUv; varying vec3 vWorld;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec4 t = texture2D(uTerrain, vUv);
  float land = t.r, h = t.b;
  vec3 L = texture2D(uLights, vUv).rgb;
  // fine detail the 2048px light map cannot hold: lamps and windows that glint and twinkle
  vec2 cell = floor(vWorld.xz * 230.);
  float hs = hash(cell);
  float tw = .72 + .55 * hs * (.55 + .45 * sin(uTime * (1. + hs * 3.) + hs * 40.));
  L *= mix(1., tw, .85) * (.85 + .5 * step(.82, hs));

  // land: lighting was precomputed (A = hill shade, G = slope rim)
  vec3 landCol = mix(vec3(.016,.028,.04), vec3(.05,.085,.1), h) * (.45 + t.a*1.7);
  landCol += vec3(.04,.18,.26) * t.g;
  landCol += L * 1.35 * uLightK;

  // sea: G is the soft shoreline distance
  float near = smoothstep(.01, .5, t.g * (1. - land));
  float w1 = sin(vWorld.x*2.6 + uTime*.55 + sin(vWorld.z*1.9 + uTime*.35)*1.6)*.5 + .5;
  float w2 = sin(vWorld.z*3.4 - uTime*.45 + sin(vWorld.x*2.1 - uTime*.3)*1.3)*.5 + .5;
  vec3 sea = mix(vec3(.006,.026,.055), vec3(.02,.2,.3), near*.85);
  sea += vec3(.03,.12,.2) * pow(w1*w2, 3.) * (.35 + near);
  sea += vec3(.05,.42,.58) * near*near * .75;
  sea += vec3(1.,.5,.2) * near * .1 * (.5 + .5*sin(vWorld.x*22. + vWorld.z*14. + uTime*2.));
  sea += L * .5 * near * uLightK;

  vec3 col = mix(sea, landCol, land);

  // the map has no visible edge: it melts into the night at its borders
  vec2 eg = min(vUv, 1. - vUv);
  col = mix(vec3(.02,.03,.05), col, smoothstep(0., .1, min(eg.x, eg.y)));

  // fade into the dark away from the camera focus
  float d = length(vWorld.xz - uFocus.xz);
  float f = 1. - smoothstep(uFade.x, uFade.y, d);
  col = mix(vec3(.02,.03,.05), col, f);
  gl_FragColor = vec4(col, 1.);
}
`;

const beamFrag = /* glsl */ `
varying vec2 vUv; uniform vec3 uColor; uniform float uPower;
void main(){
  float a = pow(1. - vUv.y, 1.6) * uPower;
  gl_FragColor = vec4(uColor * a, a);
}
`;
const beamVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;

/* ------------------------------ scene parts ------------------------------ */

export function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.3, "rgba(255,255,255,0.5)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

interface Marker {
  x: number;
  y: number; // ground height
  z: number;
}

export function Terrain({ map, focusRef, lite }: { map: MapAssets; focusRef: React.RefObject<{ target: THREE.Vector3; dist: number; lightK?: number }>; lite: boolean }) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTerrain: { value: map.terrain },
      uLights: { value: map.lights },
      uTime: { value: 0 },
      uRelief: { value: RELIEF },
      uFocus: { value: new THREE.Vector3() },
      uFade: { value: new THREE.Vector2(20, 40) },
      uLightK: { value: 1 },
    }),
    [map],
  );
  useFrame((s) => {
    const m = mat.current;
    const f = focusRef.current;
    if (!m || !f) return;
    m.uniforms.uTime.value = s.clock.elapsedTime;
    m.uniforms.uFocus.value.copy(f.target);
    m.uniforms.uFade.value.set(f.dist * 0.95, f.dist * 2.1);
    // the 2048px light map would look blurry up close: it fades as the camera dives, the sharp geometry takes over
    m.uniforms.uLightK.value = 0.55 + 0.45 * Math.min(1, Math.max(0, (s.camera.position.y - 0.7) / 5));
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[MAP_SIZE.w, MAP_SIZE.h, lite ? 160 : 320, lite ? 133 : 266]} />
      <shaderMaterial ref={mat} uniforms={uniforms} vertexShader={terrainVert} fragmentShader={terrainFrag} />
    </mesh>
  );
}

function Beacon({ i, pos, active, glow }: { i: number; pos: Marker; active: boolean; glow: THREE.Texture }) {
  const ep = episodes[i];
  const color = useMemo(() => new THREE.Color(ep.color), [ep.color]);
  const ring1 = useRef<THREE.Mesh>(null);
  const ring2 = useRef<THREE.Mesh>(null);
  const beam = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uColor: { value: color }, uPower: { value: 0.8 } }), [color]);
  const grp = useRef<THREE.Group>(null);
  const gv = useMemo(() => new THREE.Vector3(), []);

  useFrame((s) => {
    const t = s.clock.elapsedTime;
    // keep the beacon slim and fine when the camera is close, full size from the overview
    if (grp.current) {
      gv.set(pos.x, pos.y, pos.z);
      grp.current.scale.setScalar(Math.min(1, Math.max(0.12, s.camera.position.distanceTo(gv) / 8)));
    }
    [ring1.current, ring2.current].forEach((r, k) => {
      if (!r) return;
      const p = (t * 0.45 + k * 0.5) % 1;
      r.scale.setScalar(0.6 + p * 3.2);
      (r.material as THREE.MeshBasicMaterial).opacity = (1 - p) * (active ? 0.9 : 0.45);
    });
    if (beam.current) {
      // Episode 5 is the storm: its beam flickers like lightning.
      const flicker = ep.n === 5 ? 0.55 + Math.max(0, Math.sin(t * 13) * Math.sin(t * 5.3)) * 0.9 : 1;
      beam.current.uniforms.uPower.value = (active ? 1 : 0.5) * flicker;
    }
  });

  return (
    <group ref={grp} position={[pos.x, pos.y, pos.z]}>
      <mesh ref={ring1} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.16, 0.2, 48]} />
        <meshBasicMaterial color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh ref={ring2} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.16, 0.2, 48]} />
        <meshBasicMaterial color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.4, 0]}>
        <cylinderGeometry args={[0.025, 0.12, 2.8, 24, 1, true]} />
        <shaderMaterial ref={beam} uniforms={uniforms} vertexShader={beamVert} fragmentShader={beamFrag} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>
      <sprite position={[0, 0.12, 0]} scale={[1.3, 1.3, 1]}>
        <spriteMaterial map={glow} color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={active ? 0.95 : 0.55} />
      </sprite>
    </group>
  );
}

function Route({ markers }: { markers: Marker[] }) {
  const ref = useRef<React.ComponentRef<typeof Line>>(null);
  const pts = useMemo(() => {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < markers.length - 1; i++) {
      const a = new THREE.Vector3(markers[i].x, markers[i].y + 0.25, markers[i].z);
      const b = new THREE.Vector3(markers[i + 1].x, markers[i + 1].y + 0.25, markers[i + 1].z);
      const mid = a.clone().lerp(b, 0.5);
      mid.y += a.distanceTo(b) * 0.28 + 0.3;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      out.push(...curve.getPoints(32));
    }
    return out;
  }, [markers]);
  useFrame((_, dt) => {
    const m = ref.current?.material as unknown as { dashOffset: number } | undefined;
    if (m) m.dashOffset -= dt * 0.9;
  });
  return <Line ref={ref} points={pts} color="#4de1ff" lineWidth={2.2} dashed dashSize={0.28} gapSize={0.2} transparent opacity={0.9} toneMapped={false} />;
}

export function Ships({ map, glow }: { map: MapAssets; glow: THREE.Texture }) {
  const positions = useMemo(() => {
    const r = prng(5);
    const m = Math.round((14 * PX_W) / 2048);
    const out: number[] = [];
    // Anchored ships waiting off the harbour and Gangavaram port, in open water only.
    const zones: [number, number, number, number][] = [
      [17.678, 83.31, 0.045, 0.05],
      [17.652, 83.215, 0.04, 0.04],
    ];
    for (const [la, lo, dLa, dLo] of zones) {
      let placed = 0;
      for (let tries = 0; tries < 400 && placed < 11; tries++) {
        const [x, y] = project(la + (r() - 0.5) * 2 * dLa, lo + (r() - 0.5) * 2 * dLo);
        const [px, py] = toPx(x, y);
        const ix = Math.round(px);
        const iy = Math.round(py);
        if (ix < m + 2 || iy < m + 2 || ix >= PX_W - m - 2 || iy >= PX_H - m - 2) continue;
        if (map.land[iy * PX_W + ix] === 0 && map.land[(iy - m) * PX_W + ix] === 0 && map.land[(iy + m) * PX_W + ix] === 0 && map.land[iy * PX_W + ix + m] === 0 && map.land[iy * PX_W + ix - m] === 0) {
          out.push(x, 0.03, -y);
          placed++;
        }
      }
    }
    return new Float32Array(out);
  }, [map]);
  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial map={glow} color="#ffb467" size={0.22} sizeAttenuation transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

/** DOM label elements, registered by the page-level label layer and moved here, in the same frame as the camera. */
export interface LabelStore {
  els: (HTMLElement | null)[];
}

function LabelDriver({ markers, marks, rig, store }: { markers: Marker[]; marks: { pos: Marker }[]; rig: React.RefObject<RigState>; store: React.RefObject<LabelStore> }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame((state) => {
    const st = rig.current;
    const els = store.current?.els;
    if (!st || !els) return;
    // the aerial view owns the markers until the night map is the main one (they fade out, hand over, fade in)
    const g = Math.max(0, Math.min(1, (seriesStage.night - 0.5) / 0.3));
    if (seriesStage.night <= 0.5) return;
    const { width, height } = state.size;
    const put = (idx: number, x: number, y: number, z: number, opacity: number) => {
      const el = els[idx];
      if (!el) return;
      v.set(x, y, z).project(state.camera);
      const sx = (v.x * 0.5 + 0.5) * width;
      const sy = (-v.y * 0.5 + 0.5) * height;
      // On desktop the title block owns the left of the screen: labels there would sit on top of its text.
      const underTitle = width >= 768 && sx < 480 && sy > 110 && sy < 660 && seriesStage.titleVis > 0.25;
      const on = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15 && !underTitle;
      // never let a marker sit under the episode card (right) or the rail (bottom)
      const isMarker = idx < markers.length;
      const cx = isMarker && width >= 1024 ? Math.min(sx, width - 440) : sx;
      const cy = isMarker ? Math.min(Math.max(sy, 190), height - 150) : sy;
      el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, ${isMarker ? "-100%" : "-50%"})`;
      el.style.opacity = on ? String(opacity * g) : "0";
      if (idx < markers.length) el.style.pointerEvents = on ? "auto" : "none";
    };
    markers.forEach((m, i) => put(i, m.x, m.y + 0.5, m.z, 1));
    // Landmarks only show near the current view and fade with distance.
    marks.forEach((m, i) => {
      const d = Math.hypot(m.pos.x - st.target.x, m.pos.z - st.target.z);
      put(markers.length + i, m.pos.x, m.pos.y + 0.5, m.pos.z, Math.max(0, Math.min(0.75, 1.1 - d / (st.dist * 1.1))));
    });
  });
  return null;
}

interface RigState {
  target: THREE.Vector3;
  dist: number;
  polar: number;
  az: number;
  /** extra rotation from the viewer dragging the map */
  uAz: number;
  uPol: number;
  /** drag targets: the visible rotation eases toward these */
  uAzT: number;
  uPolT: number;
  /** smoothed pointer, and the sway applied last frame */
  pX: number;
  pY: number;
  sway: number;
  from: { target: THREE.Vector3; dist: number; polar: number; az: number };
  t0: number;
  dragging: boolean;
  /** drag momentum, time of the last touch, and the damped camera (position + look-at) */
  vAz: number;
  vPol: number;
  idle: number;
  cPos: THREE.Vector3;
  cLook: THREE.Vector3;
  ready: boolean;
  /** 0..1, how far the frame is shifted right so the overview clears the title text */
  off: number;
}

const OVERVIEW = { az: 0.3, polar: 0.6, dist: 23 };
const wrapPi = (a: number) => ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Camera director. Scrolling is the camera: it follows the eased position along the story (`seriesStage.uu`), swinging around
 * the city while it flies from place to place and pulling back a little mid-flight, so it is fully reversible and never jumps.
 * The viewer can also drag to rotate and tilt.
 */
function CameraRig({ markers, state, reduced }: { markers: Marker[]; state: React.RefObject<RigState>; reduced: boolean }) {
  const { camera, size } = useThree();

  useFrame((s, dt) => {
    stepSeries();
    const st = state.current!;
    const now = s.clock.elapsedTime;
    const n = markers.length;
    const uu = Math.max(0, Math.min(n, seriesStage.uu));
    const i0 = Math.min(Math.floor(uu), n - 1);
    // each leg eases out of one stop and into the next, so the camera settles on every episode instead of drifting past it
    const f0 = uu - i0;
    const f = f0 * f0 * f0 * (f0 * (f0 * 6 - 15) + 10) * 0.6 + f0 * 0.4;
    const fromV = i0 === 0 ? OVERVIEW : episodes[i0 - 1].cam;
    const toV = episodes[i0].cam;
    const fromT = i0 === 0 ? { x: 0, y: 0, z: 0 } : markers[i0 - 1];
    const toT = markers[i0];
    const bulge = reduced ? 0 : Math.sin(Math.PI * f);

    st.target.set(lerp(fromT.x, toT.x, f), lerp(fromT.y, toT.y, f), lerp(fromT.z, toT.z, f));
    const delta = wrapPi(toV.az - fromV.az);
    st.az = fromV.az + delta * f + bulge * 0.5 * (delta >= 0 ? 1 : -1);
    st.dist = lerp(fromV.dist, toV.dist, f) + bulge * Math.max(fromV.dist, toV.dist) * 0.32;
    st.polar = lerp(fromV.polar, toV.polar, f) - bulge * 0.14;

    // at the overview the map turns slowly by itself; close-ups just sway gently
    const overview = uu < 0.02;
    if (overview && !st.dragging && !reduced) st.uAzT = Math.sin(now * 0.1) * 0.09; // a slow sway: the map stays framed, it never turns its edges into view
    // after a drag the map glides on with its momentum, then drifts back to its framing once left alone
    if (!st.dragging) {
      st.idle += dt;
      st.uAzT += st.vAz * dt;
      st.uPolT = Math.min(0.28, Math.max(-0.45, st.uPolT + st.vPol * dt));
      const fr = Math.exp(-dt * 4);
      st.vAz *= fr;
      st.vPol *= fr;
      if (!overview && st.idle > 2.2 && seriesStage.dragX === 0 && seriesStage.dragY === 0) {
        const back = Math.exp(-dt * 0.9);
        st.uAzT *= back;
        st.uPolT *= back;
      }
    }
    const ke = 1 - Math.exp(-dt * 8);
    st.uAz += (st.uAzT - st.uAz) * ke;
    st.uPol += (st.uPolT - st.uPol) * ke;
    const kp = 1 - Math.exp(-dt * 3);
    st.pX += (s.pointer.x - st.pX) * kp;
    st.pY += (s.pointer.y - st.pY) * kp;
    const sway = reduced ? 0 : Math.sin(now * 0.13) * 0.09 * Math.min(1, uu * 2);
    st.sway = sway;
    const az = st.az + st.uAz + st.pX * 0.12 + sway;
    const pol = Math.min(1.45, Math.max(0.35, st.polar + st.uPol - st.pY * 0.04));
    const px = st.target.x + st.dist * Math.sin(pol) * Math.sin(az);
    const py = st.target.y + st.dist * Math.cos(pol);
    const pz = st.target.z + st.dist * Math.sin(pol) * Math.cos(az);
    const ly = st.target.y + lerp(0.25, 0.1, Math.min(1, uu));
    // the final damper: whatever the scroll wheel does (it arrives in steps), the camera itself moves in one continuous glide
    if (!st.ready) {
      st.cPos.set(px, py, pz);
      st.cLook.set(st.target.x, ly, st.target.z);
      st.ready = true;
    } else {
      const kc = 1 - Math.exp(-Math.min(dt, 0.05) * (reduced ? 30 : 7));
      st.cPos.x += (px - st.cPos.x) * kc;
      st.cPos.y += (py - st.cPos.y) * kc;
      st.cPos.z += (pz - st.cPos.z) * kc;
      st.cLook.x += (st.target.x - st.cLook.x) * kc;
      st.cLook.y += (ly - st.cLook.y) * kc;
      st.cLook.z += (st.target.z - st.cLook.z) * kc;
    }
    camera.position.copy(st.cPos);
    camera.lookAt(st.cLook);

    // Overview on desktop: slide the frame right so the whole coast clears the title block (follows the title's own fade).
    st.off = size.width >= 900 ? seriesStage.titleVis : 0;
    const cam = camera as THREE.PerspectiveCamera;
    if (st.off > 0.002) cam.setViewOffset(size.width, size.height, -size.width * 0.16 * st.off, 0, size.width, size.height);
    else if (cam.view?.enabled) cam.clearViewOffset();
  });
  return null;
}

/** Drag to rotate (left/right) and tilt (up/down). */
function useDragRotate(state: React.RefObject<RigState>) {
  const gl = useThree((t) => t.gl);
  useEffect(() => {
    const el = gl.domElement;
    el.style.cursor = "grab";
    let id = -1;
    const down = (e: PointerEvent) => {
      id = e.pointerId;
      state.current!.dragging = true;
      el.style.cursor = "grabbing";
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const st = state.current!;
      if (!st.dragging || e.pointerId !== id) return;
      st.uAzT -= e.movementX * 0.006;
      st.uPolT = Math.min(0.28, Math.max(-0.45, st.uPolT - e.movementY * 0.004));
      st.vAz = -e.movementX * 0.006 * 60 * 0.5;
      st.vPol = -e.movementY * 0.004 * 60 * 0.5;
      st.idle = 0;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      state.current!.dragging = false;
      state.current!.idle = 0;
      el.style.cursor = "grab";
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [gl, state]);
}

function World({ focus, store, reduced, lite }: { focus: number; store: React.RefObject<LabelStore>; reduced: boolean; lite: boolean }) {
  const map = useMemo(() => getMap(lite), [lite]);
  const glow = useMemo(() => glowTexture(), []);
  const rig = useRef<RigState>({
    target: new THREE.Vector3(0, 0, 0),
    dist: 34,
    polar: 0.9,
    az: 0.35,
    uAz: 0,
    uPol: 0,
    uAzT: 0,
    uPolT: 0,
    pX: 0,
    pY: 0,
    sway: 0,
    from: { target: new THREE.Vector3(0, 0, 0), dist: 34, polar: 0.9, az: 0.35 },
    t0: 0,
    dragging: false,
    vAz: 0,
    vPol: 0,
    idle: 0,
    cPos: new THREE.Vector3(),
    cLook: new THREE.Vector3(),
    ready: false,
    off: 1,
  });
  useDragRotate(rig);
  // dragging on the page (the series section) turns the map, the same way a drag on the canvas does
  useFrame((_, dt) => {
    const r = rig.current;
    if (!r) return;
    if (seriesStage.dragX !== 0 || seriesStage.dragY !== 0) {
      r.uAzT = seriesStage.dragX * 1.2;
      r.uPolT = Math.min(0.28, Math.max(-0.45, -seriesStage.dragY * 0.7));
    }
    seriesStage.dragX *= Math.exp(-dt * 0.25);
    seriesStage.dragY *= Math.exp(-dt * 0.25);
  });
  useEffect(() => {
    if (map.landFraction < 0.05 || map.landFraction > 0.95) console.warn("Vizag map: unexpected land fraction", map.landFraction);
    return () => glow.dispose();
  }, [map, glow]);

  const markers = useMemo<Marker[]>(
    () =>
      episodes.map((e) => {
        const [x, y] = project(e.geo.lat, e.geo.lon);
        return { x, y: groundAt(map, x, y), z: -y };
      }),
    [map],
  );
  const marks = useMemo(
    () =>
      landmarks.map((l) => {
        const [x, y] = project(l.lat, l.lon);
        return { name: l.name, pos: { x, y: groundAt(map, x, y), z: -y } };
      }),
    [map],
  );

  return (
    <>
      <color attach="background" args={["#05080d"]} />
      <CameraRig markers={markers} state={rig} reduced={reduced} />
      <Terrain map={map} focusRef={rig} lite={lite} />
      <Ships map={map} glow={glow} />
      <Route markers={markers} />
      <LabelDriver markers={markers} marks={marks} rig={rig} store={store} />
      {markers.map((m, i) => (
        <Beacon key={i} i={i} pos={m} active={i === focus} glow={glow} />
      ))}
    </>
  );
}

export default function VizagScene({ focus, store, active, lite, reduced, detail }: { focus: number; store: React.RefObject<LabelStore>; active: boolean; lite: boolean; reduced: boolean; detail?: React.ReactNode }) {
  // Pixel density steps down automatically if the machine can't keep up.
  const top = lite ? 1 : Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 1.5);
  const [dpr, setDpr] = useState(top);
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={dpr}
      camera={{ position: [10, 24, 20], fov: 38, near: 0.02, far: 220 }}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      style={{ touchAction: "pan-y" }}
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(top)} flipflops={2} />
      <World focus={focus} store={store} reduced={reduced} lite={lite} />
      {detail}
    </Canvas>
  );
}
