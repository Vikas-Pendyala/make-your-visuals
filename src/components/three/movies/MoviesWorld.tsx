"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { stageGate } from "@/lib/stageGate";
import { applyPinhole, ease, setPinhole, smooth } from "./layout";
import { newSceneState, type MoviesApi, type SceneState } from "./state";
import Lights from "./Lights";
import { Backdrop, Beam, Dust, Haze, RayFan, Ripples } from "./Atmosphere";
import Floor from "./Floor";
import Projector from "./Projector";
import Foliage from "./Foliage";
import Screens from "./Screens";
import PostFX from "./PostFX";
import Guard from "./Guard";

/**
 * The Movies room, in 3D: a wet stone floor in a dark hall, the brass projector throwing a beam of light, and three glass screens
 * hanging in it. Everything is drawn in code and laid out where the client's picture has it. This component owns time (the entrance,
 * leaving), the camera (a gentle sideways drift that follows the pointer, and the push-in when a screen is picked) and the carousel.
 */
/** ?x=nobloom,nobeam,nohaze,nodust,nofloor,noscreens: switch parts off to see what each one adds (for tuning) */
const dbg = () => (typeof window === "undefined" ? [] : (new URLSearchParams(window.location.search).get("x") ?? "").split(","));

export default function MoviesWorld({ api, onPick, onHover, lite }: { api: React.RefObject<MoviesApi>; onPick: (i: number) => void; onHover: (i: number) => void; lite: boolean }) {
  const state = useRef<SceneState>(newSceneState());
  const frames = useRef(0);
  const waitSince = useRef(0);
  const t0 = useRef(-1);
  const { camera } = useThree();
  const x = useRef(dbg()).current;
  const [post, setPost] = useState(!lite);

  useEffect(() => {
    (camera as THREE.PerspectiveCamera & { manual?: boolean }).manual = true;
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
  }, [camera]);

  // time, power and the pointer (runs before everything else each frame)
  useFrame((st, dt) => {
    const S = state.current;
    // opened through the iris: draw a few frames (pictures uploaded, shaders compiled), say we are ready, and hold the
    // entrance at its first moment until the iris starts to open, so the visitor sees all of it
    frames.current++;
    const waiting = stageGate.waiting;
    if (waiting) {
      if (!waitSince.current) waitSince.current = performance.now();
      if (frames.current >= 3) stageGate.markReady();
      if (performance.now() - waitSince.current > 3000) stageGate.reveal();
    }
    if (t0.current < 0 && !waiting) t0.current = st.clock.elapsedTime;
    S.t = t0.current < 0 ? 0 : st.clock.elapsedTime - t0.current;
    S.leave += ((api.current.leaving ? 1 : 0) - S.leave) * (1 - Math.exp(-dt * 4.2));
    S.power = smooth(0.1, 1.5, S.t) * (1 - S.leave * 0.9);
    const k = 1 - Math.exp(-dt * 3.2);
    S.ptr.x += (st.pointer.x - S.ptr.x) * k;
    S.ptr.y += (st.pointer.y - S.ptr.y) * k;
  }, -2);

  // the camera: level, with its horizon low in the frame, drifting sideways with the pointer; diving in on the picked screen
  useFrame((st) => {
    const S = state.current;
    const cam = st.camera as THREE.PerspectiveCamera;
    const A = api.current;
    const W = st.size.width;
    const H = st.size.height;
    cam.position.set(S.ptr.x * 0.24, S.ptr.y * 0.12, 0);
    cam.rotation.set(0, 0, 0);
    const base = setPinhole(cam, W, H);
    const ep = ease(A.zoom.p);
    if (ep > 0.0001 && A.zoom.i >= 0) {
      const c = S.centres[A.zoom.i];
      const rx = c.x - cam.position.x;
      const ry = c.y - cam.position.y;
      const rz = -(c.z - cam.position.z);
      const Px = base.cx + (base.f * rx) / rz;
      const Py = base.cy - (base.f * ry) / rz;
      const kz = 1 + 1.5 * ep;
      const cx2 = Px + (W / 2 - Px) * ep - (Px - base.cx) * kz;
      const cy2 = Py + (H / 2 - Py) * ep - (Py - base.cy) * kz;
      applyPinhole(cam, W, H, base.f * kz, cx2, cy2);
    }
    cam.updateMatrixWorld(true);
  }, -1);

  return (
    <>
      <Lights lite={lite} />
      <Backdrop state={state} />
      {!x.includes("nohaze") && <Haze lite={lite} />}
      <Suspense fallback={null}>
        {!x.includes("nofloor") && <Floor lite={lite} />}
        {!x.includes("nofloor") && <Ripples state={state} />}
        <Projector state={state} />
        <Foliage lite={lite} />
        {!x.includes("noscreens") && <Screens api={api} state={state} onPick={onPick} onHover={onHover} lite={lite} />}
        {!x.includes("nobeam") && <Beam state={state} api={api} lite={lite} />}
        {!x.includes("nobeam") && <RayFan state={state} lite={lite} />}
        {!x.includes("nodust") && <Dust state={state} lite={lite} />}
      </Suspense>
      {post && !x.includes("nobloom") && <PostFX state={state} />}
      <Guard state={state} post={post && !x.includes("nobloom")} onNoPost={() => setPost(false)} />
    </>
  );
}
