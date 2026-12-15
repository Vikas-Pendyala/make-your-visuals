"use client";

/**
 * The first open of the casting card or the movies scene used to pay for everything at once: download the 3D code, download and decode
 * the pictures, upload them to the graphics card. Doing the first three while the visitor is still reading "Choose your world"
 * (when the browser is idle) means the click only has to start the animation.
 */
const PICTURES = ["/movies/scene.webp", "/movies/bg.webp", "/movies/ui.webp", "/movies/scene-clean.webp", "/casting/poster.webp", "/casting/p-writing.webp", "/casting/p-cine.webp", "/casting/p-acting.webp", "/casting/p-editing.webp", "/casting/p-vfx.webp"];

let started = false;

export function prewarmOverlays() {
  if (started || typeof window === "undefined") return;
  started = true;
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  const idle = (cb: () => void) => (w.requestIdleCallback ? w.requestIdleCallback(cb, { timeout: 2500 }) : window.setTimeout(cb, 700));
  idle(() => {
    void import("@/components/three/MoviesStage");
    void import("@/components/three/CastingStage");
    // one at a time, so the downloads never fight the page's own scrolling
    PICTURES.forEach((src, i) =>
      window.setTimeout(() => {
        const im = new Image();
        im.decoding = "async";
        im.src = src;
        void im.decode?.().catch(() => {});
      }, 250 * i),
    );
  });
}
