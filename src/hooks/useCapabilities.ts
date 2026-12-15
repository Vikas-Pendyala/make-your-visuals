"use client";
import { useEffect, useState } from "react";

export interface Capabilities {
  ready: boolean;
  reduced: boolean;
  webgl: boolean;
  lowEnd: boolean;
  mobile: boolean;
}

const initial: Capabilities = { ready: false, reduced: false, webgl: false, lowEnd: false, mobile: false };

/** Detects reduced-motion, WebGL support, weak devices and small screens (client only). */
export function useCapabilities(): Capabilities {
  const [caps, setCaps] = useState<Capabilities>(initial);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let webgl = false;
    try {
      const c = document.createElement("canvas");
      webgl = !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      webgl = false;
    }
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    const lowEnd = (navigator.hardwareConcurrency || 8) <= 2 || mem <= 2;
    setCaps({ ready: true, reduced, webgl, lowEnd, mobile: window.innerWidth < 768 });
  }, []);
  return caps;
}
