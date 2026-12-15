"use client";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { SceneState } from "./state";

/**
 * Some graphics cards draw nothing through the finishing pass (a black screen with no error). Once the scene has been on for a
 * couple of seconds this checks a handful of pixels of what is really on screen. If it is black it first turns the finishing
 * pass off (`onNoPost`); if it is still black it throws, so the page falls back to its simple version instead of a black screen.
 * When the finishing pass is off, this also draws the frame itself (it is the last thing to run each frame).
 */
export default function Guard({ state, post, onNoPost }: { state: React.RefObject<SceneState>; post: boolean; onNoPost: () => void }) {
  const since = useRef(0);
  const frames = useRef(0);
  useFrame((st) => {
    if (!post) st.gl.render(st.scene, st.camera);
    const S = state.current!;
    if (S.t < 1.8) return;
    if (!since.current) since.current = st.clock.elapsedTime;
    frames.current++;
    if (frames.current < 4 || st.clock.elapsedTime - since.current > 6) return;
    const gl = st.gl.getContext();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const px = new Uint8Array(4);
    let max = 0;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) {
      gl.readPixels(Math.floor(w * (0.2 + i * 0.12)), Math.floor(h * (0.25 + j * 0.12)), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      max = Math.max(max, px[0], px[1], px[2]);
    }
    if (max >= 12) {
      since.current = Number.MAX_SAFE_INTEGER; // fine: stop checking
      return;
    }
    // black
    since.current = 0;
    frames.current = 0;
    S.t = Math.max(S.t, 1.8);
    if (post) onNoPost();
    else throw new Error("The 3D scene draws nothing on this graphics card");
  }, 2);
  return null;
}
