"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { GRADE } from "./shaders";
import type { SceneState } from "./state";

/**
 * The finishing: the scene is drawn in high range, the brightest lights bloom into a soft glow (the lamp, the lens, the gold rims, the
 * beam), then it is tone mapped and graded: teal shadows, warm highlights, a little lens fringe, a vignette and film grain.
 */
export default function PostFX({ state, samples = 0, fringe = 0.01 }: { state: React.RefObject<SceneState>; samples?: number; fringe?: number }) {
  const { gl, scene, camera, size } = useThree();
  const gradeRef = useRef<ShaderPass | null>(null);
  const bloomRef = useRef<UnrealBloomPass | null>(null);

  const composer = useMemo(() => {
    const dpr = gl.getPixelRatio();
    // with samples the whole scene is anti-aliased (MSAA) before the effects, so edges stay crisp
    const rt = samples > 0 ? new THREE.WebGLRenderTarget(Math.max(1, Math.floor(size.width * dpr)), Math.max(1, Math.floor(size.height * dpr)), { type: THREE.HalfFloatType, samples }) : undefined;
    const c = new EffectComposer(gl, rt);
    c.addPass(new RenderPass(scene, camera));
    const dbg = (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("x") ?? "").split(",");
    const bloom = new UnrealBloomPass(new THREE.Vector2(size.width, size.height), 0.3, 0.55, 1.0);
    bloomRef.current = bloom;
    if (!dbg.includes("nobl")) c.addPass(bloom);
    if (!dbg.includes("noout")) c.addPass(new OutputPass());
    const grade = new ShaderPass(GRADE as unknown as object);
    gradeRef.current = grade;
    if (!dbg.includes("nograde")) c.addPass(grade);
    return c;
  }, [gl, scene, camera]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size]);
  useEffect(() => () => composer.dispose(), [composer]);

  useFrame((st) => {
    const g = gradeRef.current;
    if (g) {
      g.uniforms.uTime.value = st.clock.elapsedTime;
      g.uniforms.uFringe.value = fringe;
      g.uniforms.uRes.value = new THREE.Vector2(size.width, size.height);
      // the whole scene eases up out of black as it opens, and sinks again as it closes
      const S = state.current!;
      g.uniforms.uFade.value = Math.min(1, S.t / 0.9) * (1 - 0.85 * S.leave);
    }
    composer.render();
  }, 1);
  return null;
}
