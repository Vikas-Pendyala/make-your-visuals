"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import Governor from "./Governor";
import { stageGate } from "@/lib/stageGate";
import CastingReel, { fitOf, type ReelApi } from "./CastingReel";
import { LIVE_REEL } from "@/lib/castingMode";


/**
 * The casting card: the poster, then one scene per craft (writing, cinematography, acting, editing, VFX). Every picture is lifted
 * into 3D from its own brightness. Scrolling dives the camera into the current picture, which rushes past the lens while the next
 * one opens out of the dark. `ctl.cur` (0..5) is the eased scroll position, owned by the page.
 */

/** the pictures of the film: the poster, then one scene per craft (each craft's live form is drawn over its scene by the page) */
export const PLATES = [
  "/casting/poster.webp",
  "/casting/p-writing.webp",
  "/casting/p-cine.webp",
  "/casting/p-acting.webp",
  "/casting/p-editing.webp",
  "/casting/p-vfx.webp",
];
/** the film has 11 steps (poster, then scene + form per craft); this says which picture each step rests on */
const PLATE_OF_STEP = [0, 1, 2, 3, 4, 5];
export const STEPS = PLATE_OF_STEP.length;
const RELIEF = 0.55;
/** where the poster is dived into (u from the left, v from the top) on the way to the first craft */
const POSTER_FOCUS = { u: 0.42, v: 0.12 };

const ASPECT = 1672 / 941;
const W = 16;
const H = W / ASPECT;

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = `
precision highp float;
varying vec2 vUv; uniform sampler2D uMap; uniform float uTime; uniform float uAlpha;
void main(){
  vec3 c = texture2D(uMap, vUv).rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  // a slow glint that travels across the bright parts
  float band = smoothstep(0.1, 0.0, abs(fract(vUv.x * 0.7 - vUv.y * 0.35 - uTime * 0.05) - 0.5) - 0.38);
  c += c * lum * lum * band * 0.5;
  c = (c - 0.5) * 1.06 + 0.5;
  vec2 q = vUv - 0.5;
  c *= 1.0 - smoothstep(0.3, 0.8, dot(q, q) * 2.2) * 0.3;
  // the borders dissolve into the dark stage so a picture's edge is never seen
  float edge = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x) * smoothstep(0.0, 0.07, vUv.y) * smoothstep(1.0, 0.93, vUv.y);
  c = mix(vec3(0.02, 0.03, 0.05), c, edge);
  gl_FragColor = vec4(c, uAlpha);
}`;

const sm = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const cl = (x: number) => Math.max(0, Math.min(1, x));

function buildGeo(img: CanvasImageSource, lite: boolean, relief: number) {
  const gw = lite ? 96 : 140;
  const gh = Math.round(gw / ASPECT);
  const c = document.createElement("canvas");
  c.width = gw;
  c.height = gh;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, gw, gh);
  const px = g.getImageData(0, 0, gw, gh).data;
  let hm = new Float32Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) {
    const lum = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
    hm[i] = Math.pow(Math.min(lum * 1.4, 1), 1.15);
  }
  for (let pass = 0; pass < 5; pass++) {
    const n = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        let s = 0;
        let k = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            s += hm[Math.max(0, Math.min(gh - 1, y + dy)) * gw + Math.max(0, Math.min(gw - 1, x + dx))];
            k++;
          }
        n[y * gw + x] = s / k;
      }
    hm = n;
  }
  const pg = new THREE.PlaneGeometry(W, H, gw - 1, gh - 1);
  const pos = pg.getAttribute("position") as THREE.BufferAttribute;
  for (let k = 0; k < pos.count; k++) pos.setZ(k, hm[k] * relief);
  return pg;
}

function Plates({ ctl, onStation, onPick, lite }: { ctl: React.RefObject<{ cur: number }>; onStation: (i: number) => void; onPick: (c: number) => void; lite: boolean }) {
  const reelApi = useRef<ReelApi>({ alpha: 0 });
  const texs = useLoader(THREE.TextureLoader, PLATES);
  useMemo(() => {
    texs.forEach((t) => {
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 8;
    });
  }, [texs]);
  const geos = useMemo(() => texs.map((t) => buildGeo(t.image as CanvasImageSource, lite, RELIEF)), [texs, lite]);
  const mats = useMemo(
    () => texs.map((t) => new THREE.ShaderMaterial({ uniforms: { uMap: { value: t }, uTime: { value: 0 }, uAlpha: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false })),
    [texs],
  );
  useEffect(
    () => () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
    [geos, mats],
  );
  const gl = useThree((st) => st.gl);
  useEffect(() => {
    const ids = texs.map((t, k) => window.setTimeout(() => gl.initTexture(t), 250 + k * 220));
    return () => ids.forEach((i) => window.clearTimeout(i));
  }, [texs, gl]);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const last = useRef(-1);
  const intro = useRef(0);
  const frames = useRef(0);
  const waitSince = useRef(0);
  const cam = useRef({ x: 0, y: 0 });

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const camera = state.camera as THREE.PerspectiveCamera;
    const step = Math.max(0, Math.min(STEPS - 1, ctl.current!.cur));
    const i0 = Math.min(Math.floor(step), STEPS - 2);
    // the picture's own position along the film: it holds still while a craft's form is on screen
    const s = PLATE_OF_STEP[i0] + (PLATE_OF_STEP[i0 + 1] - PLATE_OF_STEP[i0]) * (step - i0);
    // opened through the iris: draw a few frames, tell the iris we are ready, and hold the entrance until it starts to open
    frames.current++;
    const waiting = stageGate.waiting;
    if (waiting) {
      if (!waitSince.current) waitSince.current = performance.now();
      if (frames.current >= 3) stageGate.markReady();
      if (performance.now() - waitSince.current > 6000) stageGate.reveal();
    } else intro.current = Math.min(1, intro.current + delta * 0.9);

    // a gentle look-around that follows the pointer
    const c = cam.current;
    c.x += (state.pointer.x * 0.5 - c.x) * (1 - Math.exp(-delta * 3));
    c.y += (state.pointer.y * 0.28 - c.y) * (1 - Math.exp(-delta * 3));
    camera.position.set(c.x, c.y, 11.2);
    camera.lookAt(c.x * 0.1, c.y * 0.1, 0);

    groups.current.forEach((g, k) => {
      if (!g) return;
      const d = s - k;
      let alpha: number;
      let scale: number;
      let z: number;
      let px = 0;
      let py = 0;
      let rz = 0;
      if (d >= 0) {
        // this picture has been passed: it slides off like film on a reel, rushing toward the lens as it dissolves
        const u = cl(d);
        alpha = 1 - sm(0.1, 0.65, u);
        const boost = k === 0 ? 3.0 : 0.55;
        scale = 1 + u * u * boost + u * 0.1;
        z = u * 1.1;
        px = -u * 2.4;
        rz = u * 0.05;
        if (k === 0) {
          // the poster dives toward the first craft (the screenplay on top of the film strip)
          const fx = (POSTER_FOCUS.u - 0.5) * W;
          const fy = (0.5 - POSTER_FOCUS.v) * H;
          px += -fx * (scale - 1) * sm(0, 1, u) * 1.0;
          py = -fy * (scale - 1) * sm(0, 1, u) * 1.0;
        }
      } else {
        // the next picture rolls in from the right, a little further away
        const u = cl(-d);
        alpha = 1 - sm(0.25, 1.0, u);
        scale = 1 - u * 0.14;
        z = -u * 1.4;
        px = u * 2.4;
        rz = -u * 0.05;
      }
      const a = alpha * intro.current;
      if (k === 0 && !LIVE_REEL) {
        // the whole poster is always on screen, whatever the window's shape
        const f0 = fitOf(state.size.width / state.size.height);
        scale *= f0;
        px *= f0;
        py *= f0;
      }
      g.visible = a > 0.004;
      g.scale.setScalar(scale);
      g.position.set(px + Math.sin(t * 0.12 + k) * 0.12, py + Math.cos(t * 0.1 + k) * 0.06, z);
      g.rotation.set(Math.sin(t * 0.08 + k) * 0.01, Math.cos(t * 0.09 + k) * 0.012, rz);
      mats[k].uniforms.uAlpha.value = a;
      if (k === 0) reelApi.current.alpha = a;
      mats[k].uniforms.uTime.value = t;
    });

    const near = Math.round(step);
    if (near !== last.current) {
      last.current = near;
      onStation(near);
    }
  });

  return (
    <>
      {geos.map((g, k) => (
        <group
          key={k}
          ref={(el) => {
            groups.current[k] = el;
          }}
          visible={k === 0}
        >
          {k === 0 && LIVE_REEL ? <CastingReel api={reelApi} onPick={onPick} lite={lite} /> : <mesh geometry={g} material={mats[k]} frustumCulled={false} renderOrder={k} />}
        </group>
      ))}
      {!lite && <Sparkles count={70} scale={[W, H, 5]} position={[0, 0, 2.2]} size={2.6} speed={0.25} opacity={0.5} color="#ffd9a8" />}
    </>
  );
}

export default function CastingStage({ ctl, onStation, onPick, lite, paused = false }: { ctl: React.RefObject<{ cur: number }>; onStation: (i: number) => void; onPick: (c: number) => void; lite: boolean; paused?: boolean }) {
  // The pictures are about 1700 px wide, so drawing them at more than 1.25x the screen's pixels adds no detail, only cost.
  const top = lite ? 1 : Math.min(1.25, Math.max(1, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1));
  const [dpr, setDpr] = useState(top);
  const aa = useMemo(() => !lite && (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1) < 1.5, [lite]);
  return (
    <Canvas frameloop={paused ? "never" : "always"} camera={{ fov: 42, near: 0.1, far: 60, position: [0, 0, 11.2] }} dpr={dpr} gl={{ antialias: aa, powerPreference: "high-performance" }} style={{ position: "absolute", inset: 0 }}>
      <Governor onDown={() => setDpr((d) => Math.max(0.75, d - 0.25))} />
      <color attach="background" args={["#05080d"]} />
      <Suspense fallback={null}>
        <Plates ctl={ctl} onStation={onStation} onPick={onPick} lite={lite} />
      </Suspense>
    </Canvas>
  );
}
