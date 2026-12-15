"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { makeSoftSprite, rng } from "../movies/textures";
import { ease, easeInOut } from "../movies/layout";
import { ITEMS, type GApi, type GState, type Pose } from "./data";
import HeroLight from "./HeroLight";
import Backdrop from "./Backdrop";

/**
 * Layout 1, "Cinematic Flight": the pictures line both sides of a long winding corridor of light. The camera flies along it, banking
 * into the curves; the current picture glides off the wall and hangs in front of you, the others stream past on both sides. The
 * corridor is a closed loop, so the flight never ends: after the last picture comes the first again.
 */
export const FLIGHT_FLOOR = -1.5;
const N = ITEMS.length;
const HERO_Y = 0.55; // the hero hangs a little above eye level, so the title and controls below never cover it
const DIST = 4.6; // how far behind the hero the camera flies

const LOOP = new THREE.CatmullRomCurve3(
  Array.from({ length: 28 }, (_, k) => {
    const th = (k / 28) * Math.PI * 2;
    return new THREE.Vector3(30 * Math.sin(th) + 5 * Math.sin(3 * th), 0, 22 * Math.cos(th) - 22 - 3.5 * Math.sin(2 * th));
  }),
  true,
  "centripetal",
);
const LEN = LOOP.getLength();
const SP = LEN / N; // the corridor length per picture

const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const wrapU = (u: number) => ((u % LEN) + LEN) % LEN;
function frameAt(u: number, p: THREE.Vector3, t: THREE.Vector3) {
  const k = wrapU(u) / LEN;
  LOOP.getPointAt(k, p);
  LOOP.getTangentAt(k, t);
  t.y = 0;
  t.normalize();
}
const wrapA = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

interface Slot {
  x: number;
  y: number;
  z: number;
  ry: number;
  s: number;
  hx: number;
  hz: number;
  hry: number;
  hs: number;
  ph: number;
}
/** where every picture hangs on the corridor wall (fixed, the same every visit), and where it hangs as the hero */
const SLOTS: Slot[] = (() => {
  const r = rng(91);
  const HEIGHTS = [0.3, 1.0, -0.3];
  return ITEMS.map((it, i) => {
    frameAt(i * SP, _p, _t);
    const nx = -_t.z;
    const nz = _t.x;
    const side = i % 2 ? 1 : -1;
    const off = 2.35 + r() * 0.55;
    const a = 0.95 + (r() - 0.5) * 0.2; // turned toward the corridor, so you see it as you approach
    const fx = -_t.x * Math.cos(a) - nx * side * Math.sin(a);
    const fz = -_t.z * Math.cos(a) - nz * side * Math.sin(a);
    const s = Math.min(1.0 + r() * 0.3, 2.1 / it.aspect);
    return {
      x: _p.x + nx * side * off,
      y: HEIGHTS[(i >> 1) % 3] + (r() - 0.5) * 0.2,
      z: _p.z + nz * side * off,
      ry: Math.atan2(fx, fz),
      s,
      hx: _p.x,
      hz: _p.z,
      hry: Math.atan2(-_t.x, -_t.z),
      hs: Math.min(1.15, 2.0 / it.aspect),
      ph: r() * 6.28,
    };
  });
})();

export function flightLayout(i: number, S: GState): Pose | null {
  const sl = SLOTS[i];
  let d = i - S.cf;
  d -= N * Math.round(d / N);
  if (d < -2.4 || d > 15) return null;
  const e = easeInOut(Math.max(0, Math.min(1, S.focus[i])));
  const hv = S.hover[i];
  const t = S.t;
  let x = mix(sl.x, sl.hx, e);
  let y = mix(sl.y + Math.sin(t * 0.5 + sl.ph) * 0.04, HERO_Y, e) + Math.sin(Math.PI * e) * 0.3;
  let z = mix(sl.z, sl.hz, e);
  const ry = sl.ry + wrapA(sl.hry - sl.ry) * e;
  // hover: the picture leans toward you
  x += Math.sin(ry) * hv * 0.2;
  z += Math.cos(ry) * hv * 0.2;
  y += Math.sin(t * 0.7) * 0.035 * e; // the hero breathes
  const s = mix(sl.s, sl.hs, e) * (1 + hv * 0.04);
  const eIn = ease((t - 0.5 - 0.05 * Math.max(0, d)) / 1.2);
  const a = eIn * (1 - S.leave) * (1 - smooth(10, 15, d)) * smooth(-2.4, -1.3, d) * (1 - (1 - e) * S.zp * 0.97);
  return { x, y, z, rx: -S.ty * 0.2 * hv, ry: ry + S.tx * 0.26 * hv + Math.sin(t * 0.45) * 0.03 * e, s, a, g: hv + e * 0.35, w: e, dim: 0.8 + 0.2 * e };
}

/* ---------------------------------------------------------------- the corridor of light */
const STRIP_VERT = `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const STRIP_FRAG = `precision highp float; varying vec2 vUv; varying vec3 vW; uniform vec3 uColor; uniform float uTime, uAlpha, uStr;
void main(){
  float across = 1. - abs(vUv.y - .5) * 2.;
  float core = pow(across, 3.);
  float flow = .86 + .14 * sin(vUv.x * .7 - uTime * 1.6);
  float dist = distance(vW, cameraPosition);
  float fade = exp(-dist / 16.) * smoothstep(1.5, 6., dist);
  float a = core * flow * fade * uStr * uAlpha;
  gl_FragColor = vec4(uColor * a, a);
}`;

function stripLoop(lat: number, y: number, width: number, n = 1400) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  for (let k = 0; k <= n; k++) {
    const u = (k / n) * LEN;
    frameAt(u, p, t);
    const nx = -t.z;
    const nz = t.x;
    const cx = p.x + nx * lat;
    const cz = p.z + nz * lat;
    pos.push(cx - nx * width * 0.5, y, cz - nz * width * 0.5, cx + nx * width * 0.5, y, cz + nz * width * 0.5);
    uv.push(u / 4, 0, u / 4, 1);
    if (k < n) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export const DOME_VERT = `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const DOME_FRAG = `precision highp float; varying vec3 vD;
void main(){
  float y = vD.y;
  vec3 c = mix(vec3(.006,.008,.014), vec3(.018,.026,.04), smoothstep(-.1, .7, y));
  c += vec3(.75,.42,.16) * exp(-pow(y + .02, 2.) * 90.) * .09;   // a warm glow along the horizon
  c += vec3(.12,.3,.42) * exp(-pow(y - .18, 2.) * 30.) * .05;    // and a cool haze above it
  gl_FragColor = vec4(pow(c, vec3(2.2)), 1.);
}`;

export default function FlightScene({ S, lite }: { S: React.RefObject<GState>; api: React.RefObject<GApi>; lite: boolean }) {
  const sprite = useMemo(() => makeSoftSprite(256), []);
  const geo = useMemo(
    () => ({
      floorL: stripLoop(-3.2, FLIGHT_FLOOR + 0.012, 0.1),
      floorR: stripLoop(3.2, FLIGHT_FLOOR + 0.012, 0.1),
      road: stripLoop(0, FLIGHT_FLOOR + 0.008, 1.7),
    }),
    [],
  );
  const mk = (c: THREE.Color, str: number) =>
    new THREE.ShaderMaterial({ uniforms: { uColor: { value: c }, uStr: { value: str }, uTime: { value: 0 }, uAlpha: { value: 0 } }, vertexShader: STRIP_VERT, fragmentShader: STRIP_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mats = useMemo(() => {
    const gold = new THREE.Color(1, 0.72, 0.38).multiplyScalar(1.9);
    const cool = new THREE.Color(0.35, 0.75, 0.9);
    return { gold: mk(gold, 0.55), road: mk(cool, 0.08) };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dust = useMemo(() => {
    const r = rng(17);
    const n = lite ? 260 : 900;
    const p = new Float32Array(n * 3);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      frameAt(r() * LEN, a, b);
      const lat = (r() - 0.5) * 9;
      p[i * 3] = a.x - b.z * lat;
      p[i * 3 + 1] = FLIGHT_FLOOR + 0.2 + r() * 4.2;
      p[i * 3 + 2] = a.z + b.x * lat;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, [lite]);
  const dustMat = useMemo(() => new THREE.PointsMaterial({ map: sprite, size: 0.07, color: "#ffdcae", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), [sprite]);
  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
      dust.dispose();
      dustMat.dispose();
      sprite.dispose();
    },
    [geo, mats, dust, dustMat, sprite],
  );

  const hero = useRef<THREE.Group>(null);
  const pool = useRef<THREE.MeshBasicMaterial>(null);
  const roll = useRef(0);
  const cp = useMemo(() => new THREE.Vector3(), []);
  const ct = useMemo(() => new THREE.Vector3(), []);
  const hp = useMemo(() => new THREE.Vector3(), []);
  const ht = useMemo(() => new THREE.Vector3(), []);
  const ap = useMemo(() => new THREE.Vector3(), []);
  const at = useMemo(() => new THREE.Vector3(), []);
  useFrame((st, delta) => {
    const s = S.current!;
    const t = st.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const zp = ease(s.zp);
    // the opening: the camera comes flying in from far down the corridor
    const back = (1 - ease(s.t / 2.8)) * 24;
    const uc = s.cf * SP;
    frameAt(uc, hp, ht); // where the hero hangs
    frameAt(uc - DIST + zp * 2.1 - back, cp, ct); // where the camera is
    const nx = -ct.z;
    const nz = ct.x;
    const cam = st.camera;
    cam.position.set(cp.x + nx * s.ptr.x * 0.3 * (1 - zp), 0.32 + s.ptr.y * 0.14 * (1 - zp) + Math.sin(t * 0.6) * 0.03, cp.z + nz * s.ptr.x * 0.3 * (1 - zp));
    const hnx = -ht.z;
    const hnz = ht.x;
    cam.lookAt(hp.x + hnx * s.ptr.x * 0.35 * (1 - zp), -0.05 + zp * 0.45 + s.ptr.y * 0.1, hp.z + hnz * s.ptr.x * 0.35 * (1 - zp));
    // bank into the curves, and a little more when moving fast
    frameAt(uc - DIST + 4 - back, ap, at);
    const turn = wrapA(Math.atan2(at.x, at.z) - Math.atan2(ct.x, ct.z));
    const want = Math.max(-0.1, Math.min(0.1, turn * 0.3 + s.cv * 0.008)) * (1 - zp);
    roll.current += (want - roll.current) * (1 - Math.exp(-dt * 2.5));
    cam.rotateZ(roll.current);

    if (hero.current) {
      hero.current.position.set(hp.x, 0, hp.z);
      hero.current.rotation.y = Math.atan2(-ht.x, -ht.z);
    }
    const al = ease((s.t - 0.4) / 1.6) * (1 - s.leave);
    Object.values(mats).forEach((m) => {
      m.uniforms.uTime.value = t;
      m.uniforms.uAlpha.value = al * (1 - 0.6 * zp);
    });
    if (pool.current) pool.current.opacity = 0.42 * al * (0.95 + 0.05 * Math.sin(t * 1.7));
    dustMat.opacity = 0.6 * al * (1 - zp * 0.6);
  }, -2);

  return (
    <group>
      <Backdrop lite={lite} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLIGHT_FLOOR, -22]}>
        <planeGeometry args={[280, 280]} />
        <meshBasicMaterial color="#03060a" depthWrite={false} />
      </mesh>
      <mesh geometry={geo.road} material={mats.road} renderOrder={-1} frustumCulled={false} />
      <mesh geometry={geo.floorL} material={mats.gold} renderOrder={-1} frustumCulled={false} />
      <mesh geometry={geo.floorR} material={mats.gold} renderOrder={-1} frustumCulled={false} />
      {/* a warm pool of light on the floor and a soft beam from above, both travelling with the hero */}
      <group ref={hero}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLIGHT_FLOOR + 0.006, 0]} renderOrder={-1}>
          <planeGeometry args={[6.5, 3.2]} />
          <meshBasicMaterial ref={pool} map={sprite} color="#ffa648" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
        <HeroLight S={S} position={[0, 2.6, -0.5]} height={9} width={5.5} strength={0.1} />
      </group>
      <points geometry={dust} material={dustMat} frustumCulled={false} renderOrder={-1} />
    </group>
  );
}
