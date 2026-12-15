"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Line, PerformanceMonitor, Sparkles } from "@react-three/drei";
import { episodes } from "@/lib/world";

/**
 * The series stage: a real aerial photograph of Vizag lifted into 3D.
 *  - a height map is read from the photo itself (sea flat, land raised, hills higher, clouds highest), so the
 *    picture becomes a terrain the camera can really fly over, with true parallax;
 *  - two drifting cloud layers sit above it, a glowing route links the episodes, and each pin is a light beam;
 *  - the camera is directed: it pulls back, swings and settles on whichever episode is chosen; drag to orbit.
 */

export interface LabelStore {
  els: (HTMLElement | null)[];
}

const PW = 32; // photo width in world units
const PH = 18;
const DZ = 1.0; // terrain relief
const GRID: [number, number] = [160, 90];

/** Where each episode sits on the photo (u from the left, v from the top). Illustrative story locations. */
const PIN_UV: [number, number][] = [
  [0.545, 0.665], // 01 RK Beach
  [0.7, 0.46], // 02 Jagadamba junction (city centre)
  [0.405, 0.225], // 03 the port
  [0.82, 0.27], // 04 the stadium (northern suburbs)
  [0.3, 0.145], // 05 the hill headland
];
/** Camera azimuth for each episode (radians) so every flight arrives from a different side. */
const AZ = [0.5, -0.45, 0.35, -0.55, 0.45];

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** Reads a height map out of the photograph. */
function buildHeights(img: CanvasImageSource, w: number, h: number) {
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
    if (lum > 0.7 && sat < 0.14) v = 0.7; // cloud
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
            const xx = clamp(x + dx, 0, w - 1);
            const yy = clamp(y + dy, 0, h - 1);
            s += H[yy * w + xx];
            n++;
          }
        N[y * w + x] = s / n;
      }
    H = N;
  }
  return H;
}

const VERT = `
varying vec2 vUv; varying float vH;
attribute float aH;
void main(){ vUv = uv; vH = aH; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// The photograph, graded teal-and-warm, with slow glints on the water.
const TERRAIN_FRAG = `
precision highp float;
varying vec2 vUv; varying float vH; uniform sampler2D uMap; uniform float uTime;
void main(){
  vec3 c = texture2D(uMap, vUv).rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  float sea = step(c.r * 1.04, c.b) * (1.0 - smoothstep(0.55, 0.75, lum));
  float glint = pow(max(0.0, sin(vUv.x * 260.0 + uTime * 1.6) * sin(vUv.y * 190.0 - uTime * 1.2)), 22.0) * 0.35 * sea;
  vec3 g = c * vec3(0.94, 1.0, 1.06);                    // cool shadows
  g = mix(g, g * vec3(1.12, 1.0, 0.86), smoothstep(0.35, 0.8, lum)); // warm highlights
  g = (g - 0.5) * 1.1 + 0.5;                              // a little contrast
  g += glint;
  float edge = smoothstep(0.0, 0.06, vUv.x) * smoothstep(0.0, 0.06, 1.0 - vUv.x) * smoothstep(0.0, 0.08, vUv.y) * smoothstep(0.0, 0.08, 1.0 - vUv.y);
  g = mix(vec3(0.02, 0.035, 0.055), g, edge);
  gl_FragColor = vec4(g, 1.0);
}`;

const CLOUD_FRAG = `
precision highp float;
varying vec2 vUv; uniform float uTime; uniform float uAmount; uniform float uScale; uniform vec2 uDrift;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; } return v; }
void main(){
  vec2 p = vUv * uScale + uDrift * uTime;
  float n = fbm(p);
  float a = smoothstep(0.52, 0.78, n) * uAmount;
  float edge = smoothstep(0.0, 0.15, vUv.x) * smoothstep(0.0, 0.15, 1.0 - vUv.x) * smoothstep(0.0, 0.15, vUv.y) * smoothstep(0.0, 0.15, 1.0 - vUv.y);
  gl_FragColor = vec4(vec3(0.93, 0.96, 1.0), a * edge);
}`;

const BEAM_VERT = `varying float vY; void main(){ vY = (position.y + 1.4) / 2.8; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BEAM_FRAG = `precision highp float; varying float vY; uniform vec3 uColor; uniform float uStrength;
void main(){ float t = clamp(vY, 0.0, 1.0); float a = pow(1.0 - t, 1.6) * uStrength; gl_FragColor = vec4(uColor * a, a); }`;
const RING_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_FRAG = `precision highp float; varying vec2 vUv; uniform vec3 uColor; uniform float uTime; uniform float uStrength;
void main(){
  vec2 p = vUv - 0.5; float d = length(p) * 2.0;
  float core = smoothstep(0.30, 0.0, d);
  float ring = smoothstep(0.06, 0.0, abs(d - 0.62)) ;
  float pulse = smoothstep(0.05, 0.0, abs(d - fract(uTime * 0.5) * 1.0)) * (1.0 - fract(uTime * 0.5));
  float a = (core * 0.8 + ring * 0.9 + pulse * 0.7) * uStrength * smoothstep(1.0, 0.85, d);
  gl_FragColor = vec4(uColor * a, a);
}`;

interface Pin {
  p: THREE.Vector3; // ground point on the terrain
  color: THREE.Color;
}

function Terrain({ onReady }: { onReady: (pins: Pin[], H: Float32Array) => void }) {
  const tex = useLoader(THREE.TextureLoader, "/world/city.webp");
  useMemo(() => {
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = 8;
  }, [tex]);

  const { geo, H } = useMemo(() => {
    const [gw, gh] = GRID;
    const H = buildHeights(tex.image as CanvasImageSource, gw, gh);
    const g = new THREE.PlaneGeometry(PW, PH, gw - 1, gh - 1);
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const aH = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      // PlaneGeometry vertices run row by row from the top-left, the same order as the height map
      aH[i] = H[i];
      pos.setZ(i, H[i] * DZ);
    }
    g.setAttribute("aH", new THREE.BufferAttribute(aH, 1));
    g.computeBoundingSphere();
    return { geo: g, H };
  }, [tex]);

  const mat = useMemo(
    () => new THREE.ShaderMaterial({ uniforms: { uMap: { value: tex }, uTime: { value: 0 } }, vertexShader: VERT, fragmentShader: TERRAIN_FRAG }),
    [tex],
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );

  useEffect(() => {
    const [gw, gh] = GRID;
    const pins = PIN_UV.map(([u, v], i) => {
      const hx = Math.round(u * (gw - 1));
      const hy = Math.round(v * (gh - 1));
      const z = H[hy * gw + hx] * DZ;
      return { p: new THREE.Vector3((u - 0.5) * PW, (0.5 - v) * PH, z), color: new THREE.Color(episodes[i].color) };
    });
    onReady(pins, H);
  }, [H, onReady]);

  useFrame((s) => {
    mat.uniforms.uTime.value = s.clock.elapsedTime;
  });
  return <mesh geometry={geo} material={mat} frustumCulled={false} />;
}

function CloudLayer({ z, amount, scale, drift, size }: { z: number; amount: number; scale: number; drift: [number, number]; size: [number, number] }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAmount: { value: amount }, uScale: { value: scale }, uDrift: { value: new THREE.Vector2(...drift) } },
        vertexShader: VERT.replace("attribute float aH;", "").replace("vH = aH;", ""),
        fragmentShader: CLOUD_FRAG,
        transparent: true,
        depthWrite: false,
      }),
    [amount, scale, drift],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((s) => {
    mat.uniforms.uTime.value = s.clock.elapsedTime;
  });
  return (
    <mesh position={[0, 0, z]} material={mat} frustumCulled={false}>
      <planeGeometry args={size} />
    </mesh>
  );
}

function Beacon({ pin, active, hovered }: { pin: Pin; active: boolean; hovered: boolean }) {
  const ring = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: pin.color }, uTime: { value: 0 }, uStrength: { value: 0.6 } },
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [pin],
  );
  const beam = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: pin.color }, uStrength: { value: 0.5 } },
        vertexShader: BEAM_VERT,
        fragmentShader: BEAM_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [pin],
  );
  useEffect(
    () => () => {
      ring.dispose();
      beam.dispose();
    },
    [ring, beam],
  );
  const g = useRef<THREE.Group>(null);
  const k = useRef(0);
  useFrame((s, dt) => {
    const target = active ? 1 : hovered ? 0.7 : 0;
    k.current += (target - k.current) * (1 - Math.exp(-dt * 6));
    ring.uniforms.uTime.value = s.clock.elapsedTime + pin.p.x;
    ring.uniforms.uStrength.value = 0.45 + k.current * 0.7;
    beam.uniforms.uStrength.value = 0.35 + k.current * 0.85;
    if (g.current) g.current.scale.setScalar(1 + k.current * 0.35);
  });
  return (
    <group ref={g} position={[pin.p.x, pin.p.y, pin.p.z + 0.04]}>
      <mesh material={ring} frustumCulled={false}>
        <planeGeometry args={[2.1, 2.1]} />
      </mesh>
      <mesh material={beam} position={[0, 0, 1.4]} rotation={[Math.PI / 2, 0, 0]} frustumCulled={false}>
        <cylinderGeometry args={[0.05, 0.16, 2.8, 20, 1, true]} />
      </mesh>
    </group>
  );
}

/** Moves the DOM badges (episode numbers) with the 3D pins, inside the same frame as the camera. */
function LabelDriver({ pins, store }: { pins: Pin[]; store: React.RefObject<LabelStore> }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame((state) => {
    const els = store.current?.els;
    if (!els) return;
    const { width, height } = state.size;
    pins.forEach((pin, i) => {
      const el = els[i];
      if (!el) return;
      v.set(pin.p.x, pin.p.y, pin.p.z + 2.7).project(state.camera);
      const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      const sx = (v.x * 0.5 + 0.5) * width;
      const sy = (-v.y * 0.5 + 0.5) * height;
      // on desktop the title block owns the left of the screen
      const underTitle = width >= 768 && sx < 470 && sy > 110 && sy < 660;
      const show = on && !underTitle;
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = show ? "1" : "0";
      el.style.pointerEvents = show ? "auto" : "none";
    });
  });
  return null;
}

interface Rig {
  tx: number;
  ty: number;
  tz: number;
  az: number;
  el: number;
  dist: number;
  uAz: number;
  uEl: number;
  uAzT: number;
  uElT: number;
  px: number;
  py: number;
  dragging: boolean;
  focus: number;
}

const OVERVIEW = { tx: -2.4, ty: 1.4, tz: 0.4, az: 0, el: 1.02, dist: 24 };

function CameraRig({ pins, focus, reduced, rigRef }: { pins: Pin[]; focus: number; reduced: boolean; rigRef: React.RefObject<Rig> }) {
  const { gl } = useThreeBits();
  const rig = useRef<Rig>({ ...OVERVIEW, uAz: 0, uEl: 0, uAzT: 0, uElT: 0, px: 0, py: 0, dragging: false, focus });
  useEffect(() => {
    rigRef.current = rig.current;
  }, [rigRef]);
  useEffect(() => {
    rig.current.focus = focus;
  }, [focus]);

  // drag to orbit
  useEffect(() => {
    const el = gl.domElement;
    let sx = 0;
    let sy = 0;
    const down = (e: PointerEvent) => {
      rig.current.dragging = true;
      sx = e.clientX;
      sy = e.clientY;
      el.setPointerCapture?.(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const r = rig.current;
      if (r.dragging) {
        r.uAzT = clamp(r.uAzT - (e.clientX - sx) * 0.005, -0.9, 0.9);
        r.uElT = clamp(r.uElT + (e.clientY - sy) * 0.004, -0.4, 0.45);
        sx = e.clientX;
        sy = e.clientY;
      }
      r.px = (e.clientX / window.innerWidth - 0.5) * 2;
      r.py = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    const up = (e: PointerEvent) => {
      rig.current.dragging = false;
      el.releasePointerCapture?.(e.pointerId);
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [gl]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const r = rig.current;
    const t = state.clock.elapsedTime;
    const pin = r.focus >= 0 ? pins[r.focus] : null;
    const goal = pin
      ? { tx: pin.p.x + 0.5, ty: pin.p.y, tz: pin.p.z + 1.3, az: AZ[r.focus] ?? 0, el: 0.78, dist: 9.6 }
      : { ...OVERVIEW, az: reduced ? 0 : Math.sin(t * 0.12) * 0.12 };
    const rate = reduced ? 20 : r.dragging ? 3 : 1.7;
    const f = 1 - Math.exp(-dt * rate);
    const dx = goal.tx - r.tx;
    const dy = goal.ty - r.ty;
    r.tx += dx * f;
    r.ty += dy * f;
    r.tz += (goal.tz - r.tz) * f;
    r.az += (goal.az - r.az) * f;
    r.el += (goal.el - r.el) * f;
    r.dist += (goal.dist - r.dist) * f;
    // the drag offset eases in and out too
    const fd = 1 - Math.exp(-dt * 7);
    r.uAz += (r.uAzT - r.uAz) * fd;
    r.uEl += (r.uElT - r.uEl) * fd;
    if (!r.dragging) {
      // let go of the drag slowly, so a flight always finishes on its own composition
      r.uAzT *= Math.exp(-dt * 0.35);
      r.uElT *= Math.exp(-dt * 0.35);
    }
    r.px += 0;
    // pull back while travelling a long way, then settle (this is what makes the flight feel directed)
    const travel = Math.min(Math.hypot(dx, dy), 14);
    const pull = travel * 0.32;
    const az = r.az + r.uAz + Math.sin(t * 0.2) * 0.012;
    const el = clamp(r.el + r.uEl, 0.28, 1.25);
    const dist = r.dist + pull;
    const cx = r.tx + Math.sin(az) * Math.cos(el) * dist + r.px * 0.35;
    const cy = r.ty - Math.cos(az) * Math.cos(el) * dist;
    const cz = r.tz + Math.sin(el) * dist - r.py * 0.2 + Math.sin(t * 0.5) * 0.04;
    const cam = state.camera as THREE.PerspectiveCamera;
    cam.up.set(0, 0, 1);
    cam.position.set(cx, cy, cz);
    cam.lookAt(r.tx, r.ty, r.tz);
  });
  return null;
}

function useThreeBits() {
  const gl = useThree((s) => s.gl);
  return { gl };
}

function World({ focus, store, reduced, lite, hover, rigRef }: { focus: number; store: React.RefObject<LabelStore>; reduced: boolean; lite: boolean; hover: number; rigRef: React.RefObject<Rig> }) {
  const [pins, setPins] = useState<Pin[]>([]);
  const [route, setRoute] = useState<THREE.Vector3[] | null>(null);
  const onReady = useMemo(
    () => (p: Pin[]) => {
      setPins(p);
      const curve = new THREE.CatmullRomCurve3(p.map((x) => new THREE.Vector3(x.p.x, x.p.y, x.p.z + 0.45)), false, "catmullrom", 0.5);
      setRoute(curve.getPoints(160));
    },
    [],
  );
  const routeRef = useRef<{ material: { dashOffset: number } } | null>(null);
  useFrame((_, dt) => {
    if (routeRef.current) routeRef.current.material.dashOffset -= dt * 0.6;
  });

  return (
    <>
      <Terrain onReady={onReady} />
      <CloudLayer z={1.9} amount={0.55} scale={2.6} drift={[0.006, 0.002]} size={[48, 28]} />
      <CloudLayer z={3.1} amount={0.38} scale={1.7} drift={[-0.004, 0.003]} size={[52, 30]} />
      {pins.map((pin, i) => (
        <Beacon key={i} pin={pin} active={i === focus} hovered={i === hover} />
      ))}
      {route && (
        <Line
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ref={routeRef as any}
          points={route}
          color="#7fe9ff"
          lineWidth={2}
          dashed
          dashSize={0.5}
          gapSize={0.32}
          transparent
          opacity={0.85}
        />
      )}
      {!lite && <Sparkles count={60} scale={[30, 16, 5]} position={[0, 0, 3]} size={3} speed={0.3} opacity={0.5} color="#bfefff" />}
      {pins.length > 0 && <LabelDriver pins={pins} store={store} />}
      <CameraRig pins={pins} focus={focus} reduced={reduced} rigRef={rigRef} />
    </>
  );
}

export default function SeriesWorld({
  focus,
  hover,
  store,
  active,
  lite,
  reduced,
}: {
  focus: number;
  hover: number;
  store: React.RefObject<LabelStore>;
  active: boolean;
  lite: boolean;
  reduced: boolean;
}) {
  const [dpr, setDpr] = useState(lite ? 1 : 1.5);
  const rigRef = useRef<Rig | null>(null) as React.RefObject<Rig>;
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={dpr}
      camera={{ position: [0, -16, 18], fov: 36, near: 0.1, far: 200 }}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      style={{ touchAction: "pan-y", cursor: "grab" }}
    >
      <color attach="background" args={["#04080d"]} />
      <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(lite ? 1 : 1.5)} flipflops={2} />
      <Suspense fallback={null}>
        <World focus={focus} store={store} reduced={reduced} lite={lite} hover={hover} rigRef={rigRef} />
      </Suspense>
    </Canvas>
  );
}
