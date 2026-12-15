"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import Governor from "./Governor";
import { stageGate } from "@/lib/stageGate";

/**
 * The movies scene, alive. The client's picture is split into its layers: the stage and projector behind, and the three glass
 * screens in front. Each screen is a real piece of 3D that flies out of the projector's beam, floats, leans toward the pointer
 * at its own depth, lights up on hover, and the whole scene dives into the screen you pick. At rest it is the client's picture exactly.
 */

const IW = 1672; // the picture, in pixels
const IH = 941;
const WU = 16;
const HU = (WU * IH) / IW;
const px = (x: number) => (x / IW - 0.5) * WU;
const py = (y: number) => (0.5 - y / IH) * HU;
/** the projector's lens in the picture */
const LENS: [number, number] = [372, 630];

/** the three screens, front to back (picture pixels): corners, how far each leans with the pointer, when it flies out, and where it drifts */
const SCREENS = [
  { poly: [[578, 476], [1598, 292], [1558, 814], [516, 724]], depth: 0.34, delay: 0.55, phase: 0 },
  { poly: [[781, 270], [1299, 216], [1299, 392], [751, 447]], depth: 0.22, delay: 0.85, phase: 1.7 },
  { poly: [[1110, 150], [1592, 88], [1604, 284], [1376, 284], [1098, 240]], depth: 0.12, delay: 1.15, phase: 3.1 },
] as const;

/** the whole picture always fits the screen (full height, or full width on tall windows); a soft copy of it fills any side margins */
export const fitOf = (aspect: number) => Math.min(8.598 / HU, (8.598 * aspect) / WU) * 1.01;

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const PLATE_FRAG = `
precision highp float;
varying vec2 vUv; uniform sampler2D uMap; uniform float uAlpha, uGlow, uTime, uFeather; uniform vec2 uCapA, uCapB; uniform float uCapR;
float capDist(vec2 p){ vec2 ab = uCapB - uCapA; float t = clamp(dot(p - uCapA, ab) / dot(ab, ab), 0., 1.); return length(p - (uCapA + ab * t)); }
void main(){
  // The "02 Visual worlds" pill is a capsule (picture pixels). uCapR > 0: the front screen leaves a capsule-shaped hole where the pill is drawn
  // over it. uCapR < 0: this layer is the pill itself and keeps only the inside of the capsule.
  vec2 pp = vec2(vUv.x * ${IW}., (1. - vUv.y) * ${IH}.);
  float capMask = 1.;
  if (uCapR > 0.) { if (capDist(pp) < uCapR) discard; }
  else if (uCapR < 0.) capMask = 1. - smoothstep(-uCapR - 1., -uCapR + 1., capDist(pp));
  vec3 c = texture2D(uMap, vUv).rgb;
  float lum = dot(c, vec3(.299, .587, .114));
  // a slow glint travelling across the bright parts
  float band = smoothstep(.1, .0, abs(fract(vUv.x * .8 - vUv.y * .4 - uTime * .045) - .5) - .38);
  c += c * lum * band * .22;
  c *= 1. + uGlow * .22;
  c += uGlow * vec3(.1, .06, .015) * smoothstep(.15, .7, lum);
  float edge = uFeather > 0. ? smoothstep(0., uFeather, vUv.x) * smoothstep(1., 1. - uFeather, vUv.x) * smoothstep(0., uFeather * 1.8, vUv.y) * smoothstep(1., 1. - uFeather * 1.8, vUv.y) : 1.;
  gl_FragColor = vec4(c, uAlpha * edge * capMask);
}`;
/** a tiny 2 x 64 texture: the picture's left and right edges, averaged and softened, one colour per row */
function makeEdgeTexture(img: HTMLImageElement) {
  const N = 64;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const strip = Math.max(8, Math.round(iw * 0.03));
  const src = document.createElement("canvas");
  src.width = strip;
  src.height = ih;
  const sx = src.getContext("2d", { willReadFrequently: true })!;
  const col = (x0: number) => {
    sx.clearRect(0, 0, strip, ih);
    sx.drawImage(img, x0, 0, strip, ih, 0, 0, strip, ih);
    const d = sx.getImageData(0, 0, strip, ih).data;
    const out: number[][] = [];
    for (let r = 0; r < N; r++) {
      const y0 = Math.floor((r * ih) / N);
      const y1 = Math.max(y0 + 1, Math.floor(((r + 1) * ih) / N));
      let R = 0, G = 0, B = 0, n = 0;
      for (let y = y0; y < y1; y++) for (let x = 0; x < strip; x++) {
        const i = (y * strip + x) * 4;
        R += d[i]; G += d[i + 1]; B += d[i + 2]; n++;
      }
      out.push([R / n, G / n, B / n]);
    }
    // three soft passes down the column, so no detail of the picture carries into the margin
    for (let k = 0; k < 3; k++) {
      const prev = out.map((v) => v.slice());
      for (let r = 0; r < N; r++) for (let c = 0; c < 3; c++) out[r][c] = (prev[Math.max(0, r - 2)][c] + prev[Math.max(0, r - 1)][c] + prev[r][c] + prev[Math.min(N - 1, r + 1)][c] + prev[Math.min(N - 1, r + 2)][c]) / 5;
    }
    return out;
  };
  const L = col(0);
  const R = col(iw - strip);
  const cv = document.createElement("canvas");
  cv.width = 2;
  cv.height = N;
  const cx = cv.getContext("2d")!;
  const id = cx.createImageData(2, N);
  for (let r = 0; r < N; r++) {
    // canvas row 0 is the top of the picture; texture v = 1 is the top
    for (let c = 0; c < 3; c++) {
      id.data[(r * 2) * 4 + c] = L[r][c];
      id.data[(r * 2 + 1) * 4 + c] = R[r][c];
    }
    id.data[(r * 2) * 4 + 3] = 255;
    id.data[(r * 2 + 1) * 4 + 3] = 255;
  }
  cx.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}

/** the four bars around the picture (left, right, top, bottom): the margins of a window that is not the picture's shape, and nothing else */
function makeFrameGeometry() {
  const OX = 30;
  const OY = 18;
  const ix = WU / 2 - 0.02;
  const iy = HU / 2 - 0.02;
  const quads = [
    [-OX, -OY, -ix, OY],
    [ix, -OY, OX, OY],
    [-ix, iy, ix, OY],
    [-ix, -OY, ix, -iy],
  ];
  const pos: number[] = [];
  const idx: number[] = [];
  quads.forEach(([x0, y0, x1, y1], q) => {
    pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0);
    idx.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** picture-space uv from the plate's own coordinates, so any piece of geometry can carry a picture-space shader */
const PLATE_UV_VERT = `varying vec2 vUv; void main(){ vUv = vec2(position.x / ${WU.toFixed(1)} + .5, position.y / ${HU.toFixed(3)} + .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FILL_FRAG = `
precision highp float;
varying vec2 vUv; uniform sampler2D uEdge; uniform float uAlpha;
void main(){
  // beyond the picture's edge, its own edge colour carries on sideways, sinking into the dark: a wide window is full to the edge
  float dx = max(max(-vUv.x, vUv.x - 1.), 0.);
  float dy = max(max(-vUv.y, vUv.y - 1.), 0.);
  float v = clamp(vUv.y, 0., 1.);
  vec3 cl = texture2D(uEdge, vec2(.25, v)).rgb;
  vec3 cr = texture2D(uEdge, vec2(.75, v)).rgb;
  vec3 c = dx > 0. ? (vUv.x < .5 ? cl : cr) : mix(cl, cr, smoothstep(.15, .85, vUv.x));
  c *= exp(-(dx + dy) * 1.1);
  gl_FragColor = vec4(c, uAlpha);
}`;
const BEAM_FRAG = `
precision highp float;
varying vec2 vUv; uniform float uAlpha, uTime;
float h(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
float noise(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.), f * f * (3. - 2. * f)); }
void main(){
  // polar around the lens (uv is the picture's 0..1 box)
  vec2 p = (vUv - vec2(${(LENS[0] / IW).toFixed(4)}, ${(1 - LENS[1] / IH).toFixed(4)})) * vec2(${IW}., ${IH}.);
  float r = length(p);
  float a = atan(-p.y, p.x);                 // up is positive
  float cone = smoothstep(-.66, -.5, a) * smoothstep(.62, .46, a);
  float rays = .55 + .45 * noise(a * 38. + uTime * .5) * noise(a * 11. - uTime * .35);
  float flick = .86 + .1 * sin(uTime * 23.) + .05 * sin(uTime * 41. + 1.3);
  float fall = exp(-r / 520.) * smoothstep(20., 90., r);
  float m = cone * rays * fall * flick;
  gl_FragColor = vec4(vec3(1., .72, .32) * m * .75, m * uAlpha);
}`;

/**
 * The picture's own interface (name, title, text, buttons, captions) is lifted off the stage as separate layers: the same pixels,
 * so at rest nothing changes, but each one can rise into place on its own, one after another, instead of all sitting there at once.
 * rect: picture pixels; delay: seconds after the opening; rise: how far below its place it starts (world units)
 */
const UI_PIECES = [
  { rect: [40, 18, 500, 72], delay: 0.3, rise: 0.12 }, // BHARGAV MERUGU
  { rect: [1300, 14, 1660, 80], delay: 0.6, rise: 0.12 }, // Back to World, sound
  { rect: [60, 112, 515, 154], delay: 0.5, rise: 0.16 }, // THE MOVIE COLLECTION
  { rect: [58, 152, 535, 276], delay: 0.65, rise: 0.3 }, // Movies
  { rect: [58, 272, 430, 342], delay: 0.85, rise: 0.2 }, // Light becomes a world.
  { rect: [58, 342, 440, 410], delay: 1.0, rise: 0.18 }, // Explore the stories...
  { rect: [54, 414, 505, 482], delay: 1.15, rise: 0.2 }, // the two buttons
  { rect: [60, 870, 645, 926], delay: 1.35, rise: 0.1 }, // Selected films, arrows
  { rect: [1296, 874, 1662, 920], delay: 1.45, rise: 0.1 }, // Concept visuals
] as const;
const UI_FRAG = `
precision highp float;
varying vec2 vUv; uniform sampler2D uMap; uniform float uAlpha;
void main(){ vec4 c = texture2D(uMap, vUv); gl_FragColor = vec4(c.rgb, c.a * uAlpha); }`;

/** each screen sits a little nearer than the one behind it, so the front one is always the one you hit */
/** the part of the picture the beam can reach (picture pixels): left of the front screen */
const BEAM_BOX = [330, 250, 990, 800];

const ZOFF = [0.3, 0.15, 0];
const CAM_Z = 11.2;

const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
const back = (t: number) => {
  const c1 = 1.25;
  const c3 = c1 + 1;
  const x = Math.max(0, Math.min(1, t)) - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
};

export interface MoviesApi {
  /** the screen being dived into (-1 none), and how far (0..1) */
  zoom: { i: number; p: number };
  hover: number;
  /** set by the page when the visitor leaves: the screens fly back into the projector and the light fades */
  leaving: boolean;
}

function Scene({ api, onPick, onHover }: { api: React.RefObject<MoviesApi>; onPick: (i: number) => void; onHover: (i: number) => void }) {
  const [scene, bgTex, uiTex, sceneClean] = useLoader(THREE.TextureLoader, ["/movies/scene.webp", "/movies/bg.webp", "/movies/ui.webp", "/movies/scene-clean.webp"]);
  useMemo(() => {
    [scene, bgTex, uiTex, sceneClean].forEach((t) => {
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 8;
    });
  }, [scene, bgTex, uiTex, sceneClean]);
  const gl = useThree((s) => s.gl);

  const mk = (map: THREE.Texture) =>
    new THREE.ShaderMaterial({ uniforms: { uMap: { value: map }, uAlpha: { value: 0 }, uGlow: { value: 0 }, uTime: { value: 0 }, uCapA: { value: new THREE.Vector2(1137, 375) }, uCapB: { value: new THREE.Vector2(1313, 360) }, uCapR: { value: 0 }, uFeather: { value: 0 } }, vertexShader: VERT, fragmentShader: PLATE_FRAG, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });

  const bgMat = useMemo(() => {
    const m = mk(bgTex);
    m.uniforms.uFeather.value = 0.004;
    return m;
  }, [bgTex]);
  const edgeTex = useMemo(() => makeEdgeTexture(bgTex.image as HTMLImageElement), [bgTex]);
  const fillMat = useMemo(() => new THREE.ShaderMaterial({ uniforms: { uEdge: { value: edgeTex }, uAlpha: { value: 0 } }, vertexShader: PLATE_UV_VERT, fragmentShader: FILL_FRAG, transparent: true, depthWrite: false, depthTest: false }), [edgeTex]);
  const frameGeo = useMemo(() => makeFrameGeometry(), []);
  const beamGeo = useMemo(() => {
    const [x0, y0, x1, y1] = BEAM_BOX;
    const g = new THREE.PlaneGeometry(((x1 - x0) / IW) * WU, ((y1 - y0) / IH) * HU);
    g.translate(px((x0 + x1) / 2), py((y0 + y1) / 2), 0);
    return g;
  }, []);
  useEffect(() => {
    // upload both pictures to the graphics card now, so the opening never stutters
    gl.initTexture(scene);
    gl.initTexture(bgTex);
    gl.initTexture(uiTex);
    gl.initTexture(sceneClean);
  }, [gl, scene, bgTex, uiTex, sceneClean]);
  const ptr = useRef({ x: 0, y: 0 });
  const beamMat = useMemo(() => new THREE.ShaderMaterial({ uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 } }, vertexShader: PLATE_UV_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }), []);
  const uiPieces = useMemo(
    () =>
      UI_PIECES.map((u) => {
        const [x0, y0, x1, y1] = u.rect;
        const cx = (x0 + x1) / 2;
        const cy = (y0 + y1) / 2;
        const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(corners.flatMap(([x, y]) => [px(x) - px(cx), py(y) - py(cy), 0]), 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(corners.flatMap(([x, y]) => [x / IW, 1 - y / IH]), 2));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        const m = new THREE.ShaderMaterial({ uniforms: { uMap: { value: uiTex }, uAlpha: { value: 0 } }, vertexShader: VERT, fragmentShader: UI_FRAG, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
        return { u, g, m, c: new THREE.Vector3(px(cx), py(cy), 0) };
      }),
    [uiTex],
  );
  const uiGroups = useRef<(THREE.Group | null)[]>([]);
  const chipGroup = useRef<THREE.Group>(null);
  const screens = useMemo(
    () =>
      SCREENS.map((s) => {
        const cx = s.poly.reduce((a, q) => a + q[0], 0) / s.poly.length;
        const cy = s.poly.reduce((a, q) => a + q[1], 0) / s.poly.length;
        const verts: number[] = [];
        const uvs: number[] = [];
        s.poly.forEach(([x, y]) => {
          verts.push(px(x) - px(cx), py(y) - py(cy), 0);
          uvs.push(x / IW, 1 - y / IH);
        });
        const idx: number[] = [];
        for (let i = 1; i < s.poly.length - 1; i++) idx.push(0, i, i + 1);
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        g.setIndex(idx);
        // the "02 Visual worlds" chip hangs over the front screen's edge in the picture, so it is its own piece, drawn above it
        let chip: THREE.BufferGeometry | null = null;
        if (s === SCREENS[1]) {
          const q = [[1112, 334], [1340, 334], [1340, 400], [1112, 400]];
          const cv: number[] = [];
          const cu: number[] = [];
          q.forEach(([x, y]) => {
            cv.push(px(x) - px(cx), py(y) - py(cy), 0);
            cu.push(x / IW, 1 - y / IH);
          });
          chip = new THREE.BufferGeometry();
          chip.setAttribute("position", new THREE.Float32BufferAttribute(cv, 3));
          chip.setAttribute("uv", new THREE.Float32BufferAttribute(cu, 2));
          chip.setIndex([0, 1, 2, 0, 2, 3]);
        }
        const m = mk(sceneClean);
        let chipM: THREE.ShaderMaterial | null = null;
        if (chip) {
          chipM = mk(scene);
          chipM.uniforms.uCapR.value = -21.5;
        }
        return { s, g, chip, chipM, m, c: new THREE.Vector3(px(cx), py(cy), 0) };
      }),
    [scene, sceneClean],
  );
  useEffect(
    () => () => {
      bgMat.dispose();
      fillMat.dispose();
      edgeTex.dispose();
      frameGeo.dispose();
      beamGeo.dispose();
      uiPieces.forEach((x) => {
        x.g.dispose();
        x.m.dispose();
      });
      beamMat.dispose();
      screens.forEach((x) => {
        x.g.dispose();
        x.chip?.dispose();
        x.chipM?.dispose();
        x.m.dispose();
      });
    },
    [bgMat, fillMat, edgeTex, frameGeo, beamGeo, beamMat, uiPieces, screens],
  );

  const root = useRef<THREE.Group>(null);
  const bgG = useRef<THREE.Group>(null);
  const beamG = useRef<THREE.Group>(null);
  const grp = useRef<(THREE.Group | null)[]>([]);
  const glow = useRef([0, 0, 0]);
  const t0 = useRef(-1);
  const frames = useRef(0);
  const waitSince = useRef(0);
  const leave = useRef(0);
  const lens = new THREE.Vector3(px(LENS[0]), py(LENS[1]), 0);

  useFrame((st, dt) => {
    // Opened through the iris: draw a few frames (pictures uploaded, shaders compiled) and tell the iris we are ready, but hold the
    // entrance at its first moment until the iris starts to open, so the visitor sees it from the very beginning.
    frames.current++;
    const waiting = stageGate.waiting;
    if (waiting) {
      if (!waitSince.current) waitSince.current = performance.now();
      if (frames.current >= 3) stageGate.markReady();
      if (performance.now() - waitSince.current > 6000) stageGate.reveal();
    }
    if (t0.current < 0 && !waiting) t0.current = st.clock.elapsedTime;
    const t = t0.current < 0 ? 0 : st.clock.elapsedTime - t0.current;
    const z = api.current.zoom;
    const fit = fitOf(st.size.width / st.size.height);
    const aspect = st.size.width / st.size.height;
    void aspect;
    // the pointer is smoothed, so the scene glides after it instead of twitching
    ptr.current.x += (st.pointer.x - ptr.current.x) * (1 - Math.exp(-dt * 4));
    ptr.current.y += (st.pointer.y - ptr.current.y) * (1 - Math.exp(-dt * 4));
    const pt = ptr.current;
    // diving into a screen: the scene scales toward it and everything fades
    const zi = z.i >= 0 ? z.i : 0;
    const zp = ease(z.p);
    const s = 1 + zp * 1.35;
    const target = screens[zi].c;
    if (root.current) {
      root.current.scale.setScalar(fit * s);
      root.current.position.set(-target.x * fit * (s - 1) * 0.9, -target.y * fit * (s - 1) * 0.9, 0);
    }
    // leaving: the opening played backwards (screens retract into the lens, the beam dims)
    leave.current += ((api.current.leaving ? 1 : 0) - leave.current) * (1 - Math.exp(-dt * 4.2));
    const L = ease(leave.current);
    const fadeOut = (1 - zp * 0.95) * (1 - L * 0.9);
    const intro = ease(t / 1.0);
    bgMat.uniforms.uAlpha.value = intro * (1 - zp * 0.6) * (1 - L * 0.35);
    fillMat.uniforms.uAlpha.value = intro;
    bgMat.uniforms.uTime.value = t;
    beamMat.uniforms.uAlpha.value = ease((t - 0.3) / 1.2) * fadeOut;
    beamMat.uniforms.uTime.value = t;
    if (bgG.current) bgG.current.position.set(pt.x * 0.07, pt.y * 0.04, 0);
    if (beamG.current) beamG.current.position.set(pt.x * 0.1, pt.y * 0.06, 0);

    // the interface rises into place piece by piece, and on leaving goes the other way; it also fades as the scene dives into a screen
    uiPieces.forEach((x, i) => {
      const g = uiGroups.current[i];
      if (!g) return;
      const e = ease((t - x.u.delay) / 1.0);
      const ee = e * (1 - L);
      g.position.set(x.c.x + pt.x * 0.035, x.c.y - (1 - ee) * x.u.rise + pt.y * 0.02, 0);
      x.m.uniforms.uAlpha.value = ee * (1 - zp);
    });

    screens.forEach((x, i) => {
      const g = grp.current[i];
      if (!g) return;
      const f = (t - x.s.delay) / 1.5;
      const e = ease(f);
      const k = 1 - Math.exp(-dt * 9);
      glow.current[i] += ((api.current.hover === i ? 1 : 0) - glow.current[i]) * k;
      // flies out of the lens along the beam, growing as it comes, then floats
      const fx = lens.x - x.c.x;
      const fy = lens.y - x.c.y;
      const bob = Math.sin(t * 0.8 + x.s.phase) * 0.07 * e;
      const sway = Math.sin(t * 0.55 + x.s.phase) * 0.012 * e;
      const comp = (CAM_Z - ZOFF[i]) / CAM_Z; // same size on screen at its own depth
      const ee = e * (1 - L); // leaving pulls each screen back toward the lens
      g.position.set((x.c.x + fx * (1 - ee) + pt.x * x.s.depth) * comp, (x.c.y + fy * (1 - ee) + bob * (1 - L) + pt.y * x.s.depth * 0.5) * comp, ZOFF[i]);
      const scFull = (0.12 + 0.88 * back(f)) * (1 + glow.current[i] * 0.025) * (z.i === i ? 1 : 1 - zp * 0.1);
      const sc = scFull + (0.12 - scFull) * L;
      g.scale.setScalar(Math.max(0.001, sc * comp));
      g.rotation.set(-pt.y * x.s.depth * 0.06, pt.x * x.s.depth * 0.09 + sway * 2 + (1 - ee) * 0.9, sway + (1 - ee) * -0.5);
      x.m.uniforms.uAlpha.value = ease(f * 2.2) * (z.i === i ? 1 - zp * 0.15 : fadeOut);
      x.m.uniforms.uGlow.value = glow.current[i];
      x.m.uniforms.uTime.value = t;
      if (x.chipM && chipGroup.current) {
        chipGroup.current.position.copy(g.position);
        chipGroup.current.scale.copy(g.scale);
        chipGroup.current.rotation.copy(g.rotation);
        x.chipM.uniforms.uAlpha.value = x.m.uniforms.uAlpha.value;
        x.chipM.uniforms.uGlow.value = glow.current[i];
        x.chipM.uniforms.uTime.value = t;
      }
    });
  });

  return (
    <group ref={root}>
      <group ref={bgG}>
        <mesh renderOrder={-1} frustumCulled={false} geometry={frameGeo} material={fillMat} />
        <mesh renderOrder={0} frustumCulled={false}>
          <planeGeometry args={[WU, HU]} />
          <primitive object={bgMat} attach="material" />
        </mesh>
      </group>
      <group ref={beamG}>
        <mesh renderOrder={1} frustumCulled={false} geometry={beamGeo} material={beamMat} />
      </group>
      {uiPieces.map((x, i) => (
        <group key={i} ref={(el) => void (uiGroups.current[i] = el)}>
          <mesh geometry={x.g} material={x.m} frustumCulled={false} renderOrder={2} />
        </group>
      ))}
      <Sparkles count={70} scale={[7, 3.6, 1]} position={[-1.5, -0.7, 0.5]} size={2.4} speed={0.35} opacity={0.55} color="#ffd9a0" />
      {screens.map((x, i) => (
        <group key={i} ref={(el) => void (grp.current[i] = el)} renderOrder={10 - i * 2}>
          <mesh
            geometry={x.g}
            material={x.m}
            frustumCulled={false}
            renderOrder={10 - i * 2}
            onPointerOver={(e) => {
              e.stopPropagation();
              api.current.hover = i;
              onHover(i);
              gl.domElement.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              if (api.current.hover === i) {
                api.current.hover = -1;
                onHover(-1);
              }
              gl.domElement.style.cursor = "";
            }}
            onClick={(e) => {
              e.stopPropagation();
              onPick(i);
            }}
          />
        </group>
      ))}
      {screens.map((x, i) =>
        x.chip ? (
          <group key={`chip${i}`} ref={chipGroup} renderOrder={12}>
            <mesh
              geometry={x.chip}
              material={x.chipM ?? x.m}
              frustumCulled={false}
              renderOrder={12}
              onPointerOver={(e) => {
                e.stopPropagation();
                api.current.hover = i;
                onHover(i);
                gl.domElement.style.cursor = "pointer";
              }}
              onPointerOut={() => {
                if (api.current.hover === i) {
                  api.current.hover = -1;
                  onHover(-1);
                }
                gl.domElement.style.cursor = "";
              }}
              onClick={(e) => {
                e.stopPropagation();
                onPick(i);
              }}
            />
          </group>
        ) : null,
      )}
    </group>
  );
}

export default function MoviesStage({ api, onPick, onHover, lite, paused }: { api: React.RefObject<MoviesApi>; onPick: (i: number) => void; onHover: (i: number) => void; lite: boolean; paused: boolean }) {
  // The picture itself is 1672 px wide, so drawing it at more than 1.25x the screen's pixels adds no detail, only cost.
  const top = lite ? 1 : Math.min(1.25, Math.max(1, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1));
  const [dpr, setDpr] = useState(top);
  const aa = useMemo(() => !lite && (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1) < 1.5, [lite]);
  return (
    <Canvas frameloop={paused ? "never" : "always"} camera={{ fov: 42, near: 0.1, far: 60, position: [0, 0, 11.2] }} dpr={dpr} gl={{ antialias: aa, powerPreference: "high-performance" }} style={{ position: "absolute", inset: 0 }}>
      <Governor onDown={() => setDpr((d) => Math.max(0.75, d - 0.25))} />
      <color attach="background" args={["#05080d"]} />
      <Suspense fallback={null}>
        <Scene api={api} onPick={onPick} onHover={onHover} />
      </Suspense>
    </Canvas>
  );
}
