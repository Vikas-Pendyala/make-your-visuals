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
 * Layout 2, "Orbit Gallery": you stand in the middle of a great ring of pictures that goes all the way round you, three rows high.
 * Browsing turns the whole ring around you; the current picture leaves the ring and comes forward to hang in front of you, and
 * goes back to its place when you move on. The ring spins in when the gallery opens.
 */
export const ORBIT_FLOOR = -2.5;
const N = ITEMS.length;
const ROWS = 3;
const STEP = (Math.PI * 2) / N; // every picture has its own angle; with three rows they sit like bricks, three steps apart in a row
const R = 11; // the ring's radius
const HR = 4.6; // how far in front of you the hero hangs
const HERO_Y = 0.55;
const ROW_Y = [1.75, 0.3, -1.15];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrapA = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** the direction you face when picture `p` (continuous) is the current one; one turn of the ring is all 70 pictures */
export const yawFor = (p: number) => p * STEP;

interface Slot {
  phi: number;
  r: number;
  y: number;
  ry: number;
  rx: number;
  s: number;
  hs: number;
  ph: number;
}
const SLOTS: Slot[] = (() => {
  const r = rng(53);
  return ITEMS.map((it, i) => {
    const row = i % ROWS;
    return {
      phi: i * STEP + (r() - 0.5) * STEP * 0.12,
      r: R + (r() - 0.5) * 0.9,
      y: ROW_Y[row] + (r() - 0.5) * 0.16,
      ry: (r() - 0.5) * 0.1,
      rx: (r() - 0.5) * 0.06,
      s: Math.min(0.82 + r() * 0.18, 1.6 / it.aspect),
      hs: Math.min(1.1, 1.95 / it.aspect),
      ph: r() * 6.28,
    };
  });
})();

export function orbitLayout(i: number, S: GState): Pose | null {
  const sl = SLOTS[i];
  const e = easeInOut(Math.max(0, Math.min(1, S.focus[i])));
  const hv = S.hover[i];
  const t = S.t;
  const eIn = ease((t - 0.2 - (i % ROWS) * 0.08 - Math.abs(wrapA(sl.phi - yawFor(S.cf))) * 0.25) / 1.4);
  // in the ring, and pulled toward you when hovered
  const rr = sl.r + (1 - eIn) * 12 - hv * 0.5;
  const yr = sl.y + Math.sin(t * 0.5 + sl.ph) * 0.05;
  // as the hero: in front of you, where you look when it is the current one
  const hy = yawFor(i);
  const ang = sl.phi + wrapA(hy - sl.phi) * e;
  const rad = mix(rr, HR, e) - Math.sin(Math.PI * e) * 0.6;
  const x = Math.sin(ang) * rad;
  const z = -Math.cos(ang) * rad;
  const y = mix(yr, HERO_Y, e) + Math.sin(t * 0.7) * 0.04 * e;
  const ry = -ang + mix(sl.ry, 0, e);
  const rx = mix(sl.rx, 0, e) - S.ty * 0.22 * hv;
  const s = mix(sl.s, sl.hs, e) * (1 + hv * 0.05);
  // the column right in front of you steps back a little, so the hero stands clear of it
  const ahead = 1 - smooth(0.13, i % ROWS === 2 ? 0.42 : 0.3, Math.abs(wrapA(sl.phi - yawFor(S.cf))));
  const a = eIn * (1 - S.leave) * (1 - (1 - e) * S.zp * 0.97) * (1 - ahead * 0.85 * (1 - e));
  return { x, y, z, rx, ry: ry + S.tx * 0.28 * hv + Math.sin(t * 0.45) * 0.03 * e, s, a, g: hv + e * 0.35, w: e, dim: (0.82 + 0.18 * e) * (1 - ahead * 0.3 * (1 - e)) };
}

export default function OrbitScene({ S, lite }: { S: React.RefObject<GState>; api: React.RefObject<GApi>; lite: boolean }) {
  const sprite = useMemo(() => makeSoftSprite(256), []);
  const dust = useMemo(() => {
    const r = rng(29);
    const n = lite ? 200 : 700;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const rad = 2.5 + r() * 9;
      p[i * 3] = Math.sin(a) * rad;
      p[i * 3 + 1] = ORBIT_FLOOR + 0.3 + r() * 6;
      p[i * 3 + 2] = -Math.cos(a) * rad;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, [lite]);
  const dustMat = useMemo(() => new THREE.PointsMaterial({ map: sprite, size: 0.07, color: "#ffdcae", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), [sprite]);
  useEffect(
    () => () => {
      dust.dispose();
      dustMat.dispose();
      sprite.dispose();
    },
    [dust, dustMat, sprite],
  );

  const hero = useRef<THREE.Group>(null);
  const pool = useRef<THREE.MeshBasicMaterial>(null);
  const rings = useRef<THREE.Group>(null);
  const ringMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const dustG = useRef<THREE.Points>(null);
  const roll = useRef(0);
  useFrame((st, delta) => {
    const s = S.current!;
    const t = st.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const zp = ease(s.zp);
    // the opening: the ring spins in around you
    const spin = (1 - ease(s.t / 2.6)) * -2.4;
    const yaw = yawFor(s.cf) + spin;
    const look = yaw + s.ptr.x * 0.14 * (1 - zp);
    const cam = st.camera;
    const push = zp * 1.3;
    cam.position.set(Math.sin(yaw) * push, Math.sin(t * 0.6) * 0.03 + s.ptr.y * 0.1 * (1 - zp), -Math.cos(yaw) * push);
    cam.lookAt(Math.sin(look) * 10, -0.15 + zp * 1.0 + s.ptr.y * 0.35 * (1 - zp), -Math.cos(look) * 10);
    const want = Math.max(-0.1, Math.min(0.1, -s.cv * 0.012)) * (1 - zp);
    roll.current += (want - roll.current) * (1 - Math.exp(-dt * 3));
    cam.rotateZ(roll.current);

    if (hero.current) {
      const hy = yawFor(Math.round(s.cf));
      hero.current.position.set(Math.sin(hy) * HR, 0, -Math.cos(hy) * HR);
      hero.current.rotation.y = -hy;
    }
    const al = ease((s.t - 0.3) / 1.6) * (1 - s.leave);
    if (pool.current) pool.current.opacity = 0.45 * al * (0.95 + 0.05 * Math.sin(t * 1.6));
    ringMats.current.forEach((m, k) => m && (m.opacity = (k === 0 ? 0.55 : 0.32) * al * (1 - zp * 0.5)));
    if (rings.current) rings.current.rotation.y = t * 0.02;
    dustMat.opacity = 0.55 * al * (1 - zp * 0.6);
    if (dustG.current) dustG.current.rotation.y = t * 0.012;
  }, -2);

  const gold = new THREE.Color(1, 0.72, 0.4).multiplyScalar(1.5);
  return (
    <group>
      <Backdrop lite={lite} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, ORBIT_FLOOR, 0]}>
        <circleGeometry args={[120, 96]} />
        <meshBasicMaterial color="#03050a" depthWrite={false} />
      </mesh>
      {/* rings of light: on the floor under the pictures, round the middle, and one overhead */}
      <group ref={rings}>
        {[
          { r: R + 0.9, y: ORBIT_FLOOR + 0.01, w: 0.03 },
          { r: 3.2, y: ORBIT_FLOOR + 0.01, w: 0.02 },
          { r: R - 0.6, y: 3.3, w: 0.025 },
        ].map((g, k) => (
          <mesh key={k} rotation={[-Math.PI / 2, 0, 0]} position={[0, g.y, 0]} renderOrder={-1}>
            <ringGeometry args={[g.r, g.r + g.w, 256]} />
            <meshBasicMaterial
              ref={(m) => {
                ringMats.current[k] = m;
              }}
              color={gold}
              transparent
              opacity={0}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      </group>
      <group ref={hero}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, ORBIT_FLOOR + 0.006, 0]} renderOrder={-1}>
          <planeGeometry args={[7, 3.6]} />
          <meshBasicMaterial ref={pool} map={sprite} color="#ffa648" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
        <HeroLight S={S} position={[0, 2.2, -0.5]} height={10} width={5.5} strength={0.1} />
      </group>
      <points ref={dustG} geometry={dust} material={dustMat} frustumCulled={false} renderOrder={-1} />
    </group>
  );
}
