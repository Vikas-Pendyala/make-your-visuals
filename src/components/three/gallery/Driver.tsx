"use client";
import { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { stageGate } from "@/lib/stageGate";
import { ITEMS, type GApi, type GState } from "./data";

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Runs first every frame: the clock of the entrance, the pointer, the carousel position, the dive, hover and focus of every card. */
export default function Driver({ S, api }: { S: React.RefObject<GState>; api: React.RefObject<GApi> }) {
  const frames = useRef(0);
  const waitSince = useRef(0);
  const t0 = useRef(-1);
  const lastVariant = useRef(-1);
  useFrame((st, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = S.current!;
    const A = api.current!;
    frames.current++;
    const waiting = stageGate.waiting;
    if (waiting) {
      if (!waitSince.current) waitSince.current = performance.now();
      if (frames.current >= 3) stageGate.markReady();
      if (performance.now() - waitSince.current > 3000) stageGate.reveal();
    }
    // a new layout re-plays the entrance
    if (lastVariant.current !== A.variant) {
      lastVariant.current = A.variant;
      t0.current = waiting ? -1 : st.clock.elapsedTime;
    }
    if (t0.current < 0 && !waiting) t0.current = st.clock.elapsedTime;
    s.t = t0.current < 0 ? 0 : st.clock.elapsedTime - t0.current;
    s.leave += ((A.leaving ? 1 : 0) - s.leave) * (1 - Math.exp(-dt * 4.2));
    s.power = smooth(0.1, 1.2, s.t) * (1 - s.leave * 0.9);
    const kp = 1 - Math.exp(-dt * 3.2);
    s.ptr.x += (st.pointer.x - s.ptr.x) * kp;
    s.ptr.y += (st.pointer.y - s.ptr.y) * kp;
    // springs: everything glides with a little natural overshoot, and keeps its momentum when you let go
    const spring = (x: number, v: number, to: number, k: number, c: number) => {
      const h = dt / 2;
      for (let n = 0; n < 2; n++) {
        v += (k * (to - x) - c * v) * h;
        x += v * h;
      }
      return [x, v] as const;
    };
    [s.cf, s.cv] = spring(s.cf, s.cv, A.pos, 52, 13.5);
    if (Math.abs(A.pos - s.cf) < 0.0004 && Math.abs(s.cv) < 0.003) {
      s.cf = A.pos;
      s.cv = 0;
    }
    [s.zp, s.zv] = spring(s.zp, s.zv, A.viewer ? 1 : 0, 46, 12.5);
    s.zp = Math.max(-0.02, Math.min(1.03, s.zp));
    const kh = 1 - Math.exp(-dt * 9);
    for (let i = 0; i < ITEMS.length; i++) {
      const [f, v] = spring(s.focus[i], s.fvel[i], i === A.cur ? 1 : 0, 64, 12.5);
      s.focus[i] = f;
      s.fvel[i] = v;
      s.hover[i] += ((i === A.hover ? 1 : 0) - s.hover[i]) * kh;
    }
    // where on the hovered picture the pointer is: it tilts toward it and catches a glint
    const tgx = A.hover >= 0 ? (A.huv[0] - 0.5) * 2 : 0;
    const tgy = A.hover >= 0 ? (A.huv[1] - 0.5) * 2 : 0;
    const kt = 1 - Math.exp(-dt * 10);
    s.tx += (tgx - s.tx) * kt;
    s.ty += (tgy - s.ty) * kt;
    s.aspect = st.size.width / st.size.height;
    // narrow (phone) screens look through a wider lens, so the gallery still fits
    const cam = st.camera as THREE.PerspectiveCamera;
    const aspect = st.size.width / st.size.height;
    const rush = Math.min(0.14, Math.abs(s.cv) * 0.022);
    const fov = 42 * Math.min(1.9, Math.max(1, 1.78 / aspect)) * (1 + rush);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }, -3);
  return null;
}
