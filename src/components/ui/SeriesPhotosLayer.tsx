"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useCapabilities } from "@/hooks/useCapabilities";
import { useOverlayOpen } from "@/lib/overlay";

const SeriesPhotos = dynamic(() => import("@/components/three/SeriesPhotos"), { ssr: false });

/** Mounts the photographic series scene over the hero scene once the visitor nears the series, and rests it when off screen. */
export default function SeriesPhotosLayer() {
  const caps = useCapabilities();
  const overlay = useOverlayOpen();
  const wrap = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!caps.ready || !caps.webgl || caps.reduced) return;
    const check = () => {
      const s = document.getElementById("series");
      if (!s) return;
      const r = s.getBoundingClientRect();
      if (r.top < window.innerHeight * 2.4) setNear(true);
      setActive(r.top < window.innerHeight * 0.9 && r.bottom > -80 && !document.hidden);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("scroll", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [caps.ready, caps.webgl, caps.reduced]);

  if (!caps.ready || !caps.webgl || caps.reduced || !near) return null;
  return (
    <div ref={wrap} aria-hidden className="pointer-events-none fixed inset-0 z-[1] opacity-0">
      <SeriesPhotos active={active && !overlay} lite={caps.lowEnd || caps.mobile} wrapRef={wrap} />
    </div>
  );
}
