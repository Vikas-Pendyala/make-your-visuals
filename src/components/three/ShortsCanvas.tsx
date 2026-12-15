"use client";
import { useMemo, useState } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import ShortsWorld from "./shorts/ShortsWorld";
import Governor from "./Governor";
import type { MoviesApi } from "./movies/state";

/** The canvas of the coded Short Films screening room: pixel density that steps down by itself on a weak machine, and rest when covered. */
export default function ShortsCanvas({ api, onPick, onHover, lite, paused }: { api: React.RefObject<MoviesApi>; onPick: (kind: "frame" | "card", i: number) => void; onHover: (i: number) => void; lite: boolean; paused: boolean }) {
  const top = lite ? 1 : Math.min(1.5, Math.max(1, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1));
  const [dpr, setDpr] = useState(top);
  const aa = useMemo(() => lite, [lite]);
  return (
    <Canvas
      frameloop={paused ? "never" : "always"}
      camera={{ fov: 42, near: 0.1, far: 220, position: [0, 0, 0] }}
      dpr={dpr}
      gl={{ antialias: aa, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        // if the browser drops the graphics context (low memory, a busy card), tell the page so it can show its simple version
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          window.dispatchEvent(new Event("scene-lost"));
        });
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.toneMappingExposure = 1;
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Governor onDown={() => setDpr((d) => Math.max(0.75, d - 0.25))} />
      <color attach="background" args={["#04080d"]} />
      <ShortsWorld api={api} onPick={onPick} onHover={onHover} lite={lite} />
    </Canvas>
  );
}
