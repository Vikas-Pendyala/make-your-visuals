"use client";
import { useEffect, useSyncExternalStore } from "react";

/**
 * A full-screen overlay (the casting card, the movies scene, a list of films, the player) covers the whole page. Everything behind it is
 * invisible, so it should not keep drawing: the hero's 3D scene, the series scenes and the mascot all stand still while one is open.
 * That leaves the whole graphics card for the overlay, which is what makes its animation feel smooth.
 */
let count = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const overlayGate = {
  subscribe(cb: () => void) {
    subs.add(cb);
    return () => {
      subs.delete(cb);
    };
  },
  get: () => count > 0,
  /** hold the gate shut until the returned function is called */
  hold() {
    count++;
    emit();
    let done = false;
    return () => {
      if (done) return;
      done = true;
      count = Math.max(0, count - 1);
      emit();
    };
  },
};

/** true while any full-screen overlay is open */
export function useOverlayOpen() {
  return useSyncExternalStore(overlayGate.subscribe, overlayGate.get, () => false);
}

/** call from an overlay: while `open` is true, the page behind it rests */
export function useHoldOverlay(open: boolean) {
  useEffect(() => {
    if (!open) return;
    return overlayGate.hold();
  }, [open]);
}
