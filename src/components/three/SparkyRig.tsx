"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";

/**
 * Mr. Sparky, built as a real 3D character (no image): a hedgehog inventor with a burst of golden quills, brass goggles,
 * a lab coat and an electric backpack. He runs in for a hero entrance, walks when you scroll, points where to look,
 * follows the cursor with his head, and arcs real lightning between his hands.
 */

export interface SparkyCtl {
  /** seconds of pointing still to do (set by the page when the section changes) */
  point: number;
  /** a one-off electric burst, 0..1 (set on click) */
  zap: number;
  /** when true the entrance run starts */
  go: boolean;
  /** sound hooks */
  fx?: (name: "zap" | "step") => void;
  /** called once, when the entrance is over and Sparky can speak */
  onSpeak?: () => void;
  /** DOM elements the rig moves in the same frame as the 3D character */
  bubble: HTMLElement | null;
  hit: HTMLElement | null;
  /** x offset of the resting spot, in px, for the current section */
  anchorShift: number;
  /** hide completely (phones during the series) */
  hidden: boolean;
}

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const damp = (cur: number, target: number, rate: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const sm = (x: number) => x * x * (3 - 2 * x);

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

class Arc {
  line: Line2;
  mat: LineMaterial;
  geo: LineGeometry;
  n: number;
  buf: Float32Array;
  constructor(n: number, width: number, color: number) {
    this.n = n;
    this.buf = new Float32Array(n * 3);
    this.geo = new LineGeometry();
    this.geo.setPositions(this.buf);
    this.mat = new LineMaterial({ color, linewidth: width, transparent: true, depthTest: false, blending: THREE.AdditiveBlending });
    this.line = new Line2(this.geo, this.mat);
    this.line.frustumCulled = false;
    this.line.renderOrder = 10;
    this.line.visible = false;
  }
  set(a: THREE.Vector3, b: THREE.Vector3, jitter: number, opacity: number, res: [number, number]) {
    const { n, buf } = this;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const px = -dy / len;
    const py = dx / len;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const w = Math.sin(Math.PI * t) * jitter * (i === 0 || i === n - 1 ? 0 : (Math.random() - 0.5) * 2);
      buf[i * 3] = a.x + dx * t + px * w;
      buf[i * 3 + 1] = a.y + dy * t + py * w;
      buf[i * 3 + 2] = a.z + (b.z - a.z) * t;
    }
    this.geo.setPositions(buf);
    this.mat.opacity = opacity;
    this.mat.resolution.set(res[0], res[1]);
    this.line.visible = opacity > 0.02;
  }
  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

const QUILLS = 78;

function Character({ ctl }: { ctl: SparkyCtl }) {
  const { size } = useThree();
  const root = useRef<THREE.Group>(null);
  const yaw = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const shL = useRef<THREE.Group>(null);
  const shR = useRef<THREE.Group>(null);
  const elL = useRef<THREE.Group>(null);
  const elR = useRef<THREE.Group>(null);
  const hipL = useRef<THREE.Group>(null);
  const hipR = useRef<THREE.Group>(null);
  const handL = useRef<THREE.Object3D>(null);
  const handR = useRef<THREE.Object3D>(null);
  const quills = useRef<THREE.InstancedMesh>(null);
  const glow = useRef<THREE.PointLight>(null);
  const ring = useRef<THREE.Mesh>(null);
  const core = useRef<THREE.MeshStandardMaterial>(null);
  const lids = useRef<THREE.Group>(null);

  const st = useRef({
    t: 0,
    x: -9999,
    phase: 0,
    walk: 0,
    face: 0.45,
    vel: 0,
    lastY: 0,
    charge: 0,
    point: 0,
    power: 0,
    entry: 0,
    spoke: false,
    ringT: 9,
    blink: 3,
    px: 0,
    py: 0,
    started: false,
  });

  useEffect(() => {
    const move = (e: PointerEvent) => {
      st.current.px = (e.clientX / window.innerWidth) * 2 - 1;
      st.current.py = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", move, { passive: true });
    st.current.lastY = window.scrollY;
    return () => window.removeEventListener("pointermove", move);
  }, []);

  // materials
  const m = useMemo(
    () => ({
      coat: new THREE.MeshStandardMaterial({ color: "#c9bb9a", roughness: 0.9 }),
      fur: new THREE.MeshStandardMaterial({ color: "#8a5a34", roughness: 0.95 }),
      muzzle: new THREE.MeshStandardMaterial({ color: "#c49a6c", roughness: 0.95 }),
      brass: new THREE.MeshStandardMaterial({ color: "#c8942a", roughness: 0.32, metalness: 0.85 }),
      glass: new THREE.MeshStandardMaterial({ color: "#16273f", roughness: 0.1, metalness: 0.4, emissive: "#0d6f95", emissiveIntensity: 0.7 }),
      dark: new THREE.MeshStandardMaterial({ color: "#2a1a10", roughness: 0.6 }),
      pink: new THREE.MeshStandardMaterial({ color: "#c98873", roughness: 0.8 }),
      metal: new THREE.MeshStandardMaterial({ color: "#3a4048", roughness: 0.45, metalness: 0.7 }),
      red: new THREE.MeshStandardMaterial({ color: "#a82424", roughness: 0.6 }),
      quill: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, emissive: "#b35a00", emissiveIntensity: 0.35 }),
      ring: new THREE.MeshBasicMaterial({ color: "#7fe9ff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      shadow: new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.35, depthWrite: false }),
    }),
    [],
  );

  // quill layout (a crown of spikes over the head and down the back)
  const quillData = useMemo(() => {
    const r = rng(11);
    const out: { dir: THREE.Vector3; len: number; rad: number; seed: number }[] = [];
    while (out.length < QUILLS) {
      const u = r() * 2 - 1;
      const th = r() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const d = new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th));
      if (d.y < -0.1) continue; // none under the chin
      if (d.z > 0.2 && d.y < 0.78) continue; // keep the face clear
      out.push({ dir: d, len: 0.42 + r() * 0.42, rad: 0.05 + r() * 0.035, seed: r() * 10 });
    }
    return out;
  }, []);
  useEffect(() => {
    const q = quills.current;
    if (!q) return;
    const c = new THREE.Color();
    quillData.forEach((d, i) => {
      c.setHSL(0.062 + (d.seed % 1) * 0.035, 1, 0.34 + (d.dir.y > 0.6 ? 0.06 : 0) + (d.seed % 0.5) * 0.1);
      q.setColorAt(i, c);
    });
    if (q.instanceColor) q.instanceColor.needsUpdate = true;
  }, [quillData]);

  // lightning
  const arcs = useMemo(() => [new Arc(14, 3.5, 0x9fefff), new Arc(14, 2, 0xffffff), new Arc(12, 3, 0x7fe9ff), new Arc(10, 2, 0xffd27a)], []);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    arcs.forEach((a) => scene.add(a.line));
    return () => {
      arcs.forEach((a) => {
        scene.remove(a.line);
        a.dispose();
      });
    };
  }, [arcs, scene]);

  const tmp = useMemo(
    () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), o: new THREE.Object3D(), up: new THREE.Vector3(0, 1, 0), q: new THREE.Quaternion(), v: new THREE.Vector3() }),
    [],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = st.current;
    const W = size.width;
    const H = size.height;
    const mobile = W < 768;
    s.t += dt;

    // ---- screen layout: pixels -> world (camera sits at z=10, fov 35)
    const ppu = H / (2 * 10 * Math.tan((35 * Math.PI) / 360));
    const sizePx = mobile ? 118 : clamp(H * 0.23, 150, 215);
    const scale = sizePx / (2.3 * ppu);
    const ground = H - (mobile ? 14 : 20);
    const ax = (mobile ? 46 : clamp(W * 0.07, 70, 130)) + ctl.anchorShift;

    // ---- scroll speed (signed, smoothed)
    const y = window.scrollY;
    s.vel = damp(s.vel, clamp((y - s.lastY) / 70, -1, 1), 9, dt);
    s.lastY = y;

    // ---- entrance timeline
    if (ctl.go && !s.started) {
      s.started = true;
      s.entry = 0;
    }
    if (s.started) s.entry += dt;
    const E = s.started ? s.entry : -1;
    let runIn = 0;
    let lean = 0;
    let powerT = 0;
    let targetX = ax;
    if (E < 0) {
      s.x = -W * 0.2;
      targetX = s.x;
    } else if (E < 1.45) {
      const k = E / 1.45;
      s.x = -W * 0.14 + (ax + 26 + W * 0.14) * (1 - Math.pow(1 - k, 2.2));
      runIn = 1;
      lean = 0.32;
      targetX = s.x;
    } else if (E < 1.85) {
      const k = (E - 1.45) / 0.4;
      s.x = ax + 26 * (1 - sm(k)) * 0.0 + (1 - k) * 26;
      lean = -0.3 * Math.sin(Math.PI * k) - 0.05;
      targetX = s.x;
    } else {
      targetX = ax;
      s.x = damp(s.x, ax, 3.2, dt);
      powerT = clamp((E - 1.85) / 0.45) * (1 - clamp((E - 3.5) / 0.7));
    }
    if (E >= 1.85 && s.ringT > 5 && E < 2.2) {
      s.ringT = 0; // the entrance shockwave
      ctl.fx?.("zap");
    }
    if (E >= 2.6 && !s.spoke) {
      s.spoke = true;
      ctl.onSpeak?.();
    }

    // ---- motion state
    const moving = Math.abs(targetX - s.x) > 3 && E >= 1.85;
    const scrolling = Math.abs(s.vel) > 0.06;
    const walkTarget = runIn ? 1 : moving ? 0.8 : scrolling ? clamp(Math.abs(s.vel) * 3, 0.35, 1) : 0;
    s.walk = damp(s.walk, walkTarget, 8, dt);
    const prevStep = Math.floor(s.phase / Math.PI);
    s.phase += dt * (runIn ? 13 : 6 + s.walk * 5) * (s.walk > 0.03 ? 1 : 0);
    if (Math.floor(s.phase / Math.PI) !== prevStep && s.walk > 0.3) ctl.fx?.("step");
    if (ctl.point > 0) ctl.point = Math.max(0, ctl.point - dt);
    s.point = damp(s.point, ctl.point > 0 && !runIn ? 1 : 0, 5, dt);
    s.power = damp(s.power, powerT, 6, dt);

    // facing: right while running / scrolling down / moving right, left when scrolling up
    let face = 0.5;
    if (runIn) face = 1.2;
    else if (moving) face = Math.sign(targetX - s.x) * 1.15;
    else if (scrolling) face = Math.sign(s.vel) * 1.1;
    else if (s.point > 0.3) face = 0.85;
    s.face = damp(s.face, face, 7, dt);

    // charge: electricity rises with speed, the entrance and clicks
    if (ctl.zap > 0) ctl.zap = Math.max(0, ctl.zap - dt * 0.9);
    const chargeT = Math.max(Math.abs(s.vel) * 1.1, s.power, ctl.zap, s.point * 0.4, 0.08);
    s.charge = damp(s.charge, chargeT, 10, dt);

    const w = s.walk;
    const sw = Math.sin(s.phase);
    const t = s.t;

    // ---- place the character
    const r = root.current;
    if (r) {
      r.scale.setScalar(scale);
      r.position.x = (s.x - W / 2) / ppu;
      r.position.y = (H / 2 - ground) / ppu + 1.1 * scale + Math.abs(sw) * 0.05 * scale * w * (runIn ? 1.6 : 1);
      r.visible = !ctl.hidden && E >= 0;
    }
    if (yaw.current) yaw.current.rotation.y = s.face;
    if (body.current) {
      body.current.rotation.z = -lean * (runIn ? 1 : 0.6) - (w > 0.1 ? 0.12 * w * Math.sign(Math.sin(s.face)) * 0.4 : 0) + Math.sin(t * 1.4) * 0.012;
      body.current.rotation.x = lean * 0.3;
      body.current.position.y = Math.sin(t * 2.0) * 0.015 * (1 - w) + (1 - 0.0) * 0;
      body.current.scale.y = 1 + Math.sin(t * 2.2) * 0.012 * (1 - w);
    }
    // legs
    if (hipL.current && hipR.current) {
      const amp = 0.85 * w;
      hipL.current.rotation.x = sw * amp;
      hipR.current.rotation.x = -sw * amp;
    }
    // arms
    const swing = 0.75 * w;
    if (shL.current && shR.current && elL.current && elR.current) {
      // left arm: swing, or up in the power pose
      const pw = s.power;
      shL.current.rotation.z = -(0.16 + swing * 0.05) - pw * 2.35 - s.point * 0.0;
      shL.current.rotation.x = -sw * swing * (1 - pw);
      elL.current.rotation.x = -0.25 - pw * 0.6 - w * 0.35 * (1 - sw) * 0.3;
      // right arm: swing, point, or power pose
      const pt = s.point;
      const base = 0.16 + Math.sin(t * 1.6) * 0.02;
      shR.current.rotation.z = THREE.MathUtils.lerp(base, 2.15 + Math.sin(t * 5) * 0.03, Math.max(pt, pw));
      shR.current.rotation.x = sw * swing * (1 - Math.max(pt, pw));
      elR.current.rotation.x = -0.25 - pt * 0.05 - pw * 0.6;
    }
    // head follows the cursor, blinks
    if (head.current) {
      const toward = clamp(s.px, -1, 1);
      head.current.rotation.y = damp(head.current.rotation.y, clamp(toward * 0.5 - s.face * 0.25 + (s.point > 0.3 ? 0.35 : 0), -0.9, 0.9), 6, dt);
      head.current.rotation.x = damp(head.current.rotation.x, clamp(s.py * 0.25 + lean * 0.4, -0.3, 0.3), 6, dt);
      head.current.position.y = 0.98 + Math.abs(sw) * 0.03 * w;
    }
    s.blink -= dt;
    if (lids.current) {
      const closing = s.blink < 0.12 && s.blink > 0;
      lids.current.scale.y = damp(lids.current.scale.y, closing ? 1 : 0.02, 40, dt);
      if (s.blink < -0.08) s.blink = 2.2 + Math.random() * 3;
    }

    // ---- quills: flutter and flare with the charge
    const q = quills.current;
    if (q) {
      const c = s.charge;
      for (let i = 0; i < QUILLS; i++) {
        const d = quillData[i];
        const shake = c * 0.2;
        tmp.v.set(
          d.dir.x + Math.sin(t * (7 + d.seed) + d.seed * 3) * shake,
          d.dir.y + Math.sin(t * (6 + d.seed * 0.7) + d.seed) * shake * 0.8 + c * 0.1,
          d.dir.z + Math.cos(t * (8 + d.seed) + d.seed * 2) * shake,
        ).normalize();
        tmp.q.setFromUnitVectors(tmp.up, tmp.v);
        const L = d.len * (1 + c * 0.35 + Math.sin(t * 9 + d.seed * 5) * c * 0.06);
        tmp.o.position.copy(tmp.v).multiplyScalar(0.4);
        tmp.o.quaternion.copy(tmp.q);
        tmp.o.scale.set(d.rad * 10, L, d.rad * 10);
        tmp.o.position.addScaledVector(tmp.v, L * 0.5);
        tmp.o.updateMatrix();
        q.setMatrixAt(i, tmp.o.matrix);
      }
      q.instanceMatrix.needsUpdate = true;
    }
    if (core.current) core.current.emissiveIntensity = 0.8 + s.charge * 3 + Math.sin(t * 8) * 0.2;
    if (glow.current) glow.current.intensity = 2 + s.charge * 26;

    // ---- shockwave ring
    s.ringT += dt;
    if (ring.current) {
      const k = clamp(s.ringT / 1.1);
      ring.current.visible = k < 1;
      const sc = (0.4 + k * 5.5) * scale;
      ring.current.scale.set(sc, sc, sc);
      m.ring.opacity = (1 - k) * 0.8;
      if (r) ring.current.position.set(r.position.x, r.position.y + 0.3 * scale, 0.3);
    }
    if (ctl.zap > 0.95) s.ringT = 0;

    // ---- lightning
    const res: [number, number] = [W, H];
    const A = tmp.a;
    const B = tmp.b;
    const C = tmp.c;
    const flick = 0.55 + Math.random() * 0.45;
    if (handL.current && handR.current) {
      handL.current.getWorldPosition(A);
      handR.current.getWorldPosition(B);
      // arc between the hands: grows with charge
      arcs[0].set(A, B, 0.55 * scale * 2.2, s.charge > 0.18 ? clamp((s.charge - 0.15) * 1.4) * flick : 0, res);
      arcs[1].set(A, B, 0.35 * scale * 2.2, s.charge > 0.25 ? clamp((s.charge - 0.2) * 1.2) * flick : 0, res);
      // pointing beam from the right fingertip
      C.copy(B);
      C.x += Math.cos(0.58) * 2.1 * scale * Math.sign(Math.sin(s.face) || 1);
      C.y += Math.sin(0.58) * 2.1 * scale;
      arcs[2].set(B, C, 0.28 * scale * 2.2, s.point > 0.6 ? s.point * flick * 0.9 : 0, res);
    }
    // crown crackle: a short bolt off the quills
    if (head.current) {
      head.current.getWorldPosition(A);
      B.copy(A);
      const ang = (Math.floor(t * 9) * 2.3) % (Math.PI * 2);
      B.x += Math.cos(ang) * 1.5 * scale;
      B.y += (0.6 + Math.abs(Math.sin(ang)) * 0.9) * scale;
      arcs[3].set(A, B, 0.22 * scale * 2.2, s.charge > 0.5 ? (s.charge - 0.4) * flick : 0, res);
    }

    // ---- DOM: speech bubble + click target follow him
    const cx = s.x;
    const cy = ground - sizePx * 0.5;
    if (ctl.hit) {
      ctl.hit.style.transform = `translate3d(${(cx - 55).toFixed(1)}px, ${(cy - sizePx * 0.5).toFixed(1)}px, 0)`;
      ctl.hit.style.display = ctl.hidden || E < 2 ? "none" : "";
    }
    if (ctl.bubble) {
      ctl.bubble.style.transform = `translate3d(${(cx + sizePx * 0.28).toFixed(1)}px, ${(cy - sizePx * 0.62).toFixed(1)}px, 0)`;
    }
  });

  return (
    <group ref={root}>
      <group ref={yaw}>
        <group ref={body}>
          {/* coat */}
          <mesh material={m.coat} position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.4, 0.52, 0.98, 20]} />
          </mesh>
          <mesh material={m.coat} position={[0, -0.42, 0]} scale={[1, 0.5, 0.86]}>
            <cylinderGeometry args={[0.52, 0.56, 0.3, 20]} />
          </mesh>
          <mesh material={m.dark} position={[0, -0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.46, 0.04, 8, 28]} />
          </mesh>
          <mesh material={m.brass} position={[0, -0.34, 0.47]}>
            <boxGeometry args={[0.13, 0.1, 0.04]} />
          </mesh>
          {/* collar + pocket */}
          <mesh material={m.coat} position={[0, 0.5, 0.05]} rotation={[0.2, 0, 0]}>
            <torusGeometry args={[0.3, 0.07, 8, 20]} />
          </mesh>
          <mesh material={m.dark} position={[-0.18, -0.08, 0.43]} scale={[1, 1, 0.3]}>
            <boxGeometry args={[0.2, 0.2, 0.1]} />
          </mesh>
          {/* electric backpack */}
          <group position={[0, 0.08, -0.46]}>
            <mesh material={m.metal}>
              <boxGeometry args={[0.52, 0.62, 0.22]} />
            </mesh>
            <mesh position={[0, 0, -0.12]}>
              <cylinderGeometry args={[0.1, 0.1, 0.5, 14]} />
              <meshStandardMaterial ref={core} color="#3fd8ff" emissive="#27c7ff" emissiveIntensity={1} />
            </mesh>
            <mesh material={m.red} position={[0.3, 0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
              <torusGeometry args={[0.14, 0.03, 8, 20]} />
            </mesh>
          </group>

          {/* head */}
          <group ref={head} position={[0, 0.98, 0.05]}>
            <mesh material={m.fur}>
              <sphereGeometry args={[0.47, 28, 22]} />
            </mesh>
            <mesh material={m.muzzle} position={[0, -0.14, 0.36]} scale={[0.62, 0.5, 0.62]}>
              <sphereGeometry args={[0.47, 20, 16]} />
            </mesh>
            <mesh material={m.dark} position={[0, -0.05, 0.64]} scale={[1.2, 0.9, 1]}>
              <sphereGeometry args={[0.065, 12, 10]} />
            </mesh>
            {/* smile */}
            <mesh material={m.dark} position={[0, -0.2, 0.6]} rotation={[0.25, 0, Math.PI]}>
              <torusGeometry args={[0.13, 0.017, 6, 18, Math.PI]} />
            </mesh>
            {/* ears */}
            {[-1, 1].map((sx) => (
              <mesh key={sx} material={m.pink} position={[sx * 0.43, 0.22, -0.05]} scale={[0.6, 1, 0.5]}>
                <sphereGeometry args={[0.13, 12, 10]} />
              </mesh>
            ))}
            {/* goggles */}
            {[-1, 1].map((sx) => (
              <group key={sx} position={[sx * 0.2, 0.13, 0.38]}>
                <mesh material={m.brass}>
                  <torusGeometry args={[0.165, 0.035, 10, 24]} />
                </mesh>
                <mesh material={m.glass} position={[0, 0, -0.01]} scale={[1, 1, 0.45]}>
                  <sphereGeometry args={[0.15, 16, 12]} />
                </mesh>
                <mesh position={[sx * 0.01, 0, 0.045]}>
                  <sphereGeometry args={[0.06, 10, 8]} />
                  <meshBasicMaterial color="#fff6df" />
                </mesh>
              </group>
            ))}
            <mesh material={m.brass} position={[0, 0.14, 0.4]}>
              <boxGeometry args={[0.1, 0.05, 0.05]} />
            </mesh>
            {/* eyelids (blink) */}
            <group ref={lids} position={[0, 0.13, 0.43]} scale={[1, 0.02, 1]}>
              {[-1, 1].map((sx) => (
                <mesh key={sx} material={m.fur} position={[sx * 0.2, 0, 0]}>
                  <sphereGeometry args={[0.15, 12, 8]} />
                </mesh>
              ))}
            </group>
            {/* strap */}
            <mesh material={m.dark} position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.46, 0.025, 6, 32]} />
            </mesh>
            {/* quills */}
            <instancedMesh ref={quills} args={[undefined, undefined, QUILLS]} material={m.quill} frustumCulled={false}>
              <coneGeometry args={[0.1, 1, 8]} />
            </instancedMesh>
          </group>

          {/* arms */}
          {[-1, 1].map((side) => (
            <group key={side} ref={side < 0 ? shL : shR} position={[side * 0.46, 0.38, 0]}>
              <mesh material={m.coat} position={[0, -0.26, 0]}>
                <capsuleGeometry args={[0.1, 0.34, 6, 10]} />
              </mesh>
              <group ref={side < 0 ? elL : elR} position={[0, -0.52, 0]}>
                <mesh material={m.coat} position={[0, -0.24, 0]}>
                  <capsuleGeometry args={[0.09, 0.3, 6, 10]} />
                </mesh>
                <mesh material={m.brass} position={[0, -0.52, 0]}>
                  <sphereGeometry args={[0.115, 14, 12]} />
                </mesh>
                <object3D ref={side < 0 ? handL : handR} position={[0, -0.58, 0]} />
              </group>
            </group>
          ))}
        </group>

        {/* legs */}
        {[-1, 1].map((side) => (
          <group key={side} ref={side < 0 ? hipL : hipR} position={[side * 0.2, -0.5, 0]}>
            <mesh material={m.fur} position={[0, -0.26, 0]}>
              <capsuleGeometry args={[0.11, 0.3, 6, 10]} />
            </mesh>
            <mesh material={m.dark} position={[0, -0.6, 0.08]} scale={[1.05, 0.6, 1.6]}>
              <sphereGeometry args={[0.13, 12, 10]} />
            </mesh>
          </group>
        ))}
      </group>

      <mesh material={m.shadow} position={[0, -1.08, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.1, 0.5, 1]}>
        <circleGeometry args={[0.7, 24]} />
      </mesh>
      <pointLight ref={glow} position={[0, 0.5, 1.2]} color="#6fe3ff" distance={6} intensity={2} />
      <mesh ref={ring} material={m.ring} rotation={[0, 0, 0]} visible={false}>
        <ringGeometry args={[0.92, 1, 48]} />
      </mesh>
    </group>
  );
}

export default function SparkyRig({ ctl, lite }: { ctl: SparkyCtl; lite: boolean }) {
  return (
    <Canvas
      dpr={[1, lite ? 1 : 1.5]}
      camera={{ position: [0, 0, 10], fov: 35, near: 0.1, far: 50 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ pointerEvents: "none" }}
    >
      <ambientLight intensity={0.22} />
      <hemisphereLight args={["#9fd6ff", "#3a2412", 0.35]} />
      <directionalLight position={[-3, 4, 5]} intensity={1.35} color="#ffd9a3" />
      <directionalLight position={[4, 1.5, -3]} intensity={1.2} color="#3fd0ff" />
      <Character ctl={ctl} />
    </Canvas>
  );
}
