"use client";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { PerformanceMonitor, Sparkles } from "@react-three/drei";
import { seriesStage, stepSeries } from "@/lib/seriesStage";
import { episodes } from "@/lib/world";
import { buildHeights } from "@/lib/heightmap";

/**
 * The series: one real aerial photograph of Vizag per episode, each lifted into 3D from its own depth map.
 * Scrolling flies the camera from place to place: the current photo rushes past the lens and the next one opens out of the
 * distance (a dolly-through), while a slow drone drift, pointer parallax, sea glints and twinkling lights keep each one alive.
 */

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sm = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const W = 14; // plane size in world units (16:9), a little larger than the view so the camera can drift
const H = W * (1153 / 2048);
const RELIEF = 0.62;
// layer 0 is the opening overview (the wide bay, with room on the left for the title); layers 1-5 are the five episodes
const FILES = [4, 1, 2, 3, 4, 5].map((n) => `/series/photos/p${n}.webp`);
/** where each episode's beam stands on its photo (u from the left, v from the top) */
const PIN_UV: [number, number][] = [
  [0.5, 0.5], // (overview: no beam)
  [0.58, 0.58], // 01 RK Beach: the park and pool on the headland
  [0.67, 0.55], // 02 Jagadamba: the big block on the avenue
  [0.57, 0.5], // 03 the port, under the cranes
  [0.78, 0.27], // 04 the harbour at the end of the bay
  [0.16, 0.3], // 05 Kailasagiri: the green headland
];
/** drone drift direction per photo, so every place is entered from a different side */
const DRIFT: [number, number][] = [
  [0.8, 0.1],
  [-1, 0.3],
  [1, 0.15],
  [-0.7, -0.35],
  [0.9, 0.3],
  [-1, 0.05],
];

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = `
precision highp float;
varying vec2 vUv; uniform sampler2D uMap; uniform float uTime; uniform float uAlpha; uniform float uTwinkle;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 c = texture2D(uMap, vUv).rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  float sea = step(c.r * 1.04, c.b) * (1.0 - smoothstep(0.42, 0.62, lum));
  // moonlit glints crawling over the sea
  float g = max(0.0, sin(vUv.x * 380.0 + uTime * 1.5 + sin(vUv.y * 40.0 + uTime) * 2.0) * sin(vUv.y * 240.0 - uTime * 1.1));
  c += vec3(0.45, 0.65, 1.0) * pow(g, 26.0) * 0.16 * sea;
  // city lights breathe
  float lit = smoothstep(0.5, 0.85, lum) * (1.0 - sea);
  float n = hash(floor(vUv * vec2(900.0, 500.0)));
  float tw = step(0.55, n) * (0.5 + 0.5 * sin(uTime * (1.0 + n * 3.0) + n * 40.0));
  c += vec3(1.0, 0.7, 0.4) * lit * tw * 0.28 * uTwinkle;
  // grade: cool shadows, warm lights, gentle contrast
  c = mix(c * vec3(0.92, 0.98, 1.1), c * vec3(1.1, 1.02, 0.9), smoothstep(0.2, 0.7, lum));
  c = (c - 0.5) * 1.08 + 0.5;
  vec2 q = vUv - 0.5;
  c *= 1.0 - smoothstep(0.25, 0.78, dot(q, q) * 2.4) * 0.5;       // vignette
  gl_FragColor = vec4(c, uAlpha);
}`;
const BEAM_FRAG = `precision highp float; varying float vY; uniform vec3 uColor; uniform float uK;
void main(){ float t = clamp(vY, 0.0, 1.0); float a = pow(1.0 - t, 1.4) * uK; gl_FragColor = vec4(uColor * a, a); }`;
const BEAM_VERT = `varying float vY; void main(){ vY = position.y + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_FRAG = `precision highp float; varying vec2 vUv; uniform vec3 uColor; uniform float uTime; uniform float uK;
void main(){
  vec2 p = vUv - 0.5; float d = length(p) * 2.0;
  float core = smoothstep(0.3, 0.0, d);
  float ring = smoothstep(0.06, 0.0, abs(d - 0.62));
  float pulse = smoothstep(0.05, 0.0, abs(d - fract(uTime * 0.5))) * (1.0 - fract(uTime * 0.5));
  float a = (core * 0.8 + ring * 0.9 + pulse * 0.7) * uK * smoothstep(1.0, 0.85, d);
  gl_FragColor = vec4(uColor * a, a);
}`;

function Layer({ i, tex, lite, reg }: { i: number; tex: THREE.Texture; lite: boolean; reg: (i: number, g: THREE.Group | null, m: THREE.ShaderMaterial | null) => void }) {
  const grp = useRef<THREE.Group>(null);
  const geo = useMemo(() => {
    const gw = lite ? 96 : 160;
    const gh = Math.round(gw * (H / W));
    const hm = buildHeights(tex.image as CanvasImageSource, gw, gh, false);
    const g = new THREE.PlaneGeometry(W, H, gw - 1, gh - 1);
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) pos.setZ(k, hm[k] * RELIEF);
    g.computeBoundingSphere();
    return { g, hm, gw, gh };
  }, [tex, lite]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uMap: { value: tex }, uTime: { value: 0 }, uAlpha: { value: 0 }, uTwinkle: { value: lite ? 0 : 1 } },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    [tex, lite],
  );
  const col = useMemo(() => new THREE.Color(episodes[Math.max(i - 1, 0)].color), [i]);
  const [pu, pv] = PIN_UV[i];
  const pin = useMemo(() => {
    const ix = Math.round(pu * (geo.gw - 1));
    const iy = Math.round(pv * (geo.gh - 1));
    return new THREE.Vector3((pu - 0.5) * W, (0.5 - pv) * H, geo.hm[iy * geo.gw + ix] * RELIEF + 0.02);
  }, [geo, pu, pv]);
  const ring = useMemo(
    () => new THREE.ShaderMaterial({ uniforms: { uColor: { value: col }, uTime: { value: 0 }, uK: { value: 0.7 } }, vertexShader: VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    [col],
  );
  const beam = useMemo(
    () => new THREE.ShaderMaterial({ uniforms: { uColor: { value: col }, uK: { value: 0.7 } }, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    [col],
  );
  useEffect(() => {
    reg(i, grp.current, mat);
    (grp.current as THREE.Group & { userData: { pin?: THREE.Vector3; ring?: THREE.ShaderMaterial; beam?: THREE.ShaderMaterial } }).userData = { pin, ring, beam };
    return () => reg(i, null, null);
  }, [i, mat, reg, pin, ring, beam]);
  useEffect(
    () => () => {
      geo.g.dispose();
      mat.dispose();
      ring.dispose();
      beam.dispose();
    },
    [geo, mat, ring, beam],
  );
  return (
    <group ref={grp} visible={false}>
      <mesh geometry={geo.g} material={mat} frustumCulled={false} renderOrder={i} />
      <group position={pin} renderOrder={20 + i} visible={i > 0}>
        <mesh material={ring} rotation={[0, 0, 0]} renderOrder={20 + i}>
          <planeGeometry args={[0.7, 0.7]} />
        </mesh>
        <mesh material={beam} position={[0, 0, 0.55]} rotation={[Math.PI / 2, 0, 0]} renderOrder={20 + i}>
          <cylinderGeometry args={[0.012, 0.04, 1.1, 14, 1, true]} />
        </mesh>
      </group>
    </group>
  );
}

function World({ lite, wrapRef }: { lite: boolean; wrapRef: React.RefObject<HTMLDivElement | null> }) {
  const texs = useLoader(THREE.TextureLoader, FILES);
  useMemo(() => {
    texs.forEach((t) => {
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 8;
    });
  }, [texs]);
  const layers = useRef<{ g: THREE.Group | null; m: THREE.ShaderMaterial | null }[]>(FILES.map(() => ({ g: null, m: null })));
  const reg = useMemo(
    () => (i: number, g: THREE.Group | null, m: THREE.ShaderMaterial | null) => {
      layers.current[i] = { g, m };
    },
    [],
  );
  const cam = useRef({ x: 0, y: 0, dx: 0, dy: 0 });
  const v = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    stepSeries();
    const uu = seriesStage.uu;
    const t = state.clock.elapsedTime;
    const camera = state.camera as THREE.PerspectiveCamera;

    // the whole canvas fades in as the camera leaves the city overview for the first episode
    const vis = sm(0.25, 0.8, seriesStage.q); // dissolves in over the hero as the series scrolls into view
    seriesStage.photoMode = vis;
    const night = seriesStage.night;
    if (wrapRef.current) wrapRef.current.style.opacity = String(vis * (1 - night));
    if (night > 0.995) {
      // the night map is showing: nothing to draw here
      layers.current.forEach((L) => L.g && (L.g.visible = false));
      return;
    }

    // pointer + drag: gentle parallax and a look-around
    const c = cam.current;
    c.dx += (seriesStage.dragX - c.dx) * (1 - Math.exp(-dt * 6));
    c.dy += (seriesStage.dragY - c.dy) * (1 - Math.exp(-dt * 6));
    const px = state.pointer.x * 0.55 + c.dx * 1.4;
    const py = state.pointer.y * 0.3 + c.dy * 0.8;
    c.x += (px - c.x) * (1 - Math.exp(-dt * 3));
    c.y += (py - c.y) * (1 - Math.exp(-dt * 3));
    camera.position.set(c.x, c.y, 7);
    camera.lookAt(c.x * 0.15, c.y * 0.15, 0);

    const { width, height } = state.size;
    FILES.forEach((_, i) => {
      const L = layers.current[i];
      if (!L.g || !L.m) return;
      const centre = i;
      const d = uu - centre; // <0: still ahead of the camera, >0: already passed
      const ad = Math.abs(d);
      const a = (1 - sm(0.12, 0.85, ad)) * vis; // photo opacity: 1 at rest, fading through the glide
      L.g.visible = a > 0.003;
      L.m.uniforms.uAlpha.value = a;
      L.m.uniforms.uTime.value = t + i * 7;
      if (!L.g.visible) return;
      // dolly-through: passed photos rush toward and past the lens; upcoming ones open out from the distance
      const sc = d > 0 ? 1 + d * 0.55 : 1 + d * 0.16;
      L.g.scale.setScalar(sc);
      const [dx, dy] = DRIFT[i];
      const drift = Math.sin(t * 0.13 + i) * 0.5; // slow drone drift while resting
      // frame each photo so its pin rests in the free area of the screen (left of the episode card, above the rail)
      const [pu, pv] = PIN_UV[i];
      const free = width >= 1024 ? 0.56 : 0.5; // fraction of the width where the pin should sit
      const tx = Math.max(-2.4, Math.min(2.4, (width * free - width / 2 - (pu - 0.5) * 2700 * (width / 1440)) / (193 * (width / 1440))));
      const ty = Math.max(-1, Math.min(1, -(height * 0.58 - height * 0.54 - (pv - 0.5) * 1525 * (height / 810)) / (193 * (height / 810))));
      L.g.position.set(dx * (drift * 0.45 + d * -0.5) + tx, dy * (drift * 0.2) - d * 0.05 + ty, d > 0 ? d * 1.1 : d * 0.4);
      L.g.rotation.set(0.1 + Math.sin(t * 0.09 + i) * 0.012 + d * 0.03, dx * -0.04 + d * 0.02 * dx, d * 0.03 * dx);
      // the beam of this episode
      const ud = L.g.userData as { ring?: THREE.ShaderMaterial; beam?: THREE.ShaderMaterial };
      const act = seriesStage.sel === i - 1 ? 1 : seriesStage.hover === i - 1 ? 0.7 : 0.25;
      if (ud.ring) {
        ud.ring.uniforms.uTime.value = t + i * 0.4;
        ud.ring.uniforms.uK.value = 0.35 + act * 0.7;
      }
      if (ud.beam) ud.beam.uniforms.uK.value = 0.25 + act * 0.8;
    });

    // DOM episode markers follow their beams
    // the markers belong to this view only while it is the main one (they fade out, hand over, and fade in on the other map)
    const labels = seriesStage.labels;
    const mine = night < 0.5;
    const kk = 1 - sm(0.15, 0.5, night);
    FILES.forEach((_, i) => {
      if (!mine) return;
      const el = labels[i - 1];
      const L = layers.current[i];
      if (i === 0 || !el || !L.g) return;
      const pin = (L.g.userData as { pin?: THREE.Vector3 }).pin;
      if (!pin || !L.g.visible) {
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
        return;
      }
      L.g.updateMatrixWorld(true);
      v.copy(pin).setZ(pin.z + 1.2);
      L.g.localToWorld(v);
      v.project(camera);
      const sx = (v.x * 0.5 + 0.5) * width;
      const sy = (-v.y * 0.5 + 0.5) * height;
      const near = 1 - clamp(Math.abs(uu - i) / 0.9);
      const underTitle = width >= 768 && sx < 470 && sy > 110 && sy < 660 && seriesStage.titleVis > 0.25;
      const ok = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && !underTitle && near > 0.05 && vis > 0.4;
      // never let a marker sit under the episode card (right) or the rail (bottom)
      const cx = width >= 1024 ? Math.min(sx, width - 440) : sx;
      const cy = Math.min(Math.max(sy, 190), height - 150);
      el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = ok ? String(Math.min(near * 1.4, 1) * kk) : "0";
      el.style.pointerEvents = ok ? "auto" : "none";
    });
  });

  return (
    <>
      {FILES.map((_, i) => (
        <Layer key={i} i={i} tex={texs[i]} lite={lite} reg={reg} />
      ))}
      {!lite && <Sparkles count={50} scale={[14, 7, 5]} position={[0, 0, 2]} size={3} speed={0.3} opacity={0.5} color="#ffd9a8" />}
    </>
  );
}

export default function SeriesPhotos({ active, lite, wrapRef }: { active: boolean; lite: boolean; wrapRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, lite ? 1 : 1.5]}
      camera={{ position: [0, 0, 7], fov: 38, near: 0.1, far: 60 }}
      gl={{ antialias: false, powerPreference: "high-performance" }}
    >
      <PerformanceMonitor onDecline={() => {}} />
      <color attach="background" args={["#040b18"]} />
      <Suspense fallback={null}>
        <World lite={lite} wrapRef={wrapRef} />
      </Suspense>
    </Canvas>
  );
}
