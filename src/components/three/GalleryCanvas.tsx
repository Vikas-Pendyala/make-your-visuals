"use client";
import { Suspense, useMemo, useState } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import Governor from "./Governor";
import Lights from "./movies/Lights";
import PostFX from "./movies/PostFX";
import Guard from "./movies/Guard";
import Driver from "./gallery/Driver";
import CardField from "./gallery/CardField";
import FlightScene, { FLIGHT_FLOOR, flightLayout } from "./gallery/FlightScene";
import OrbitScene, { ORBIT_FLOOR, orbitLayout } from "./gallery/OrbitScene";
import { newGState, type GApi } from "./gallery/data";

const TUNNEL_RIM: [number, number, number] = [0.42, 0.7, 0.9];
const TUNNEL_WARM: [number, number, number] = [1, 0.72, 0.34];
const WALL_RIM: [number, number, number] = [0.62, 0.66, 0.72];
const WALL_WARM: [number, number, number] = [1, 0.7, 0.36];

/** The canvas of the Movies gallery (both layouts): pixel density that steps down by itself on a weak machine; rests when covered. */
export default function GalleryCanvas({ api, variant, onPick, onHover, lite, paused }: { api: React.RefObject<GApi>; variant: 0 | 1; onPick: (i: number) => void; onHover: (i: number) => void; lite: boolean; paused: boolean }) {
  // sharp: full device pixel density up to 2x (a 4K / retina screen is drawn at its real pixels)
  // sharp but steady: the screen's own pixel density, kept within a budget of about 6.2 million pixels (a 3200x1900 screen), so the
  // frame rate holds on ordinary graphics and the density never has to step down mid-animation (that is what looked blurry and jerky)
  const top = (() => {
    if (typeof window === "undefined" || lite) return 1;
    const dev = window.devicePixelRatio || 1;
    const budget = Math.sqrt(6.2e6 / Math.max(1, window.innerWidth * window.innerHeight));
    return Math.max(1, Math.min(2, dev, budget));
  })();
  const [dpr, setDpr] = useState(top);
  const [post, setPost] = useState(!lite);
  const S = useMemo(() => ({ current: newGState() }), []);
  const x = useMemo(() => (typeof window === "undefined" ? [] : (new URLSearchParams(window.location.search).get("x") ?? "").split(",")), []);
  const usePost = post && !x.includes("nobl");
  return (
    <Canvas
      frameloop={paused ? "never" : "always"}
      camera={{ fov: 42, near: 0.1, far: 220, position: [0, 0, 0] }}
      dpr={dpr}
      gl={{ antialias: lite, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          window.dispatchEvent(new Event("scene-lost"));
        });
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.toneMappingExposure = 1;
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Governor onDown={() => setDpr((d) => Math.max(1, d - 0.25))} warmup={4} limit={0.034} />
      <color attach="background" args={["#04080d"]} />
      <Lights lite={lite} />
      <Driver S={S} api={api} />
      {variant === 0 ? <FlightScene S={S} api={api} lite={lite} /> : <OrbitScene S={S} api={api} lite={lite} />}
      <CardField S={S} api={api} layout={variant === 0 ? flightLayout : orbitLayout} floorY={variant === 0 ? FLIGHT_FLOOR : ORBIT_FLOOR} lite={lite} rimCool={variant === 0 ? TUNNEL_RIM : WALL_RIM} rimWarm={variant === 0 ? TUNNEL_WARM : WALL_WARM} onPick={onPick} onHover={onHover} />
      <Suspense fallback={null}>{usePost && <PostFX state={S} samples={top < 1.4 ? 4 : 2} fringe={0.002} />}</Suspense>
      <Guard state={S} post={usePost} onNoPost={() => setPost(false)} />
    </Canvas>
  );
}
