"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useCapabilities } from "@/hooks/useCapabilities";
import { useOverlayOpen } from "@/lib/overlay";
import { seriesStage, stepSeries } from "@/lib/seriesStage";
import type { LabelStore } from "@/components/three/VizagScene";

// The first night map (glowing OpenStreetMap roads on dark terrain, light-beam beacons). The 3D-buildings version is
// kept in three/VizagCity.tsx; flip this flag to use it instead.
const CLASSIC = true;

const VizagScene = dynamic(() => import("@/components/three/VizagScene"), { ssr: false });
const VizagCity = dynamic(() => import("@/components/three/VizagCity"), { ssr: false });
const CityDetail = dynamic(() => import("@/components/three/VizagCity").then((m) => ({ default: m.CityDetail })), { ssr: false });

/**
 * The series map. It sits between the hero scene (behind) and the page (in front): the hero's flight out of the window ends,
 * and the map dissolves in over it. It loads once the visitor nears the series, and rests when not on screen.
 */
export default function SeriesCity() {
  const caps = useCapabilities();
  const overlay = useOverlayOpen();
  const wrap = useRef<HTMLDivElement>(null);
  const store = useRef<LabelStore>({ els: seriesStage.labels });
  const [near, setNear] = useState(false);
  const [active, setActive] = useState(false);
  const [focus, setFocus] = useState(-1);
  const [nightOn, setNightOn] = useState(false);

  useEffect(() => {
    if (!caps.ready || !caps.webgl || caps.reduced) return;
    const check = () => {
      const s = document.getElementById("series");
      if (!s) return;
      const r = s.getBoundingClientRect();
      if (r.top < window.innerHeight * 2.2) setNear(true);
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

  // scroll position -> which episode the camera rests on, and the dissolve in from the hero
  useEffect(() => {
    if (!near || !CLASSIC) return;
    let raf = 0;
    const tick = () => {
      stepSeries();
      const w = wrap.current;
      // dissolves in over the hero as the series arrives, and crosses over with the aerial photos when the view is switched
      if (w) w.style.opacity = String(Math.max(0, Math.min(1, (seriesStage.q - 0.3) / 0.35)) * seriesStage.night);
      const on = seriesStage.night > 0.005;
      setNightOn((c) => (c === on ? c : on));
      const f = seriesStage.q > 0.9 ? seriesStage.sel : -1;
      setFocus((c) => (c === f ? c : f));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [near]);

  if (!caps.ready || !caps.webgl || caps.reduced || !near) return null;
  return (
    <div ref={wrap} aria-hidden className="pointer-events-none fixed inset-0 z-[1] opacity-0">
      {CLASSIC ? (
        <VizagScene focus={focus} store={store} active={active && nightOn && !overlay} lite={caps.lowEnd || caps.mobile} reduced={caps.reduced} detail={<CityDetail lite={caps.lowEnd || caps.mobile} />} />
      ) : (
        <VizagCity active={active && !overlay} lite={caps.lowEnd || caps.mobile} wrapRef={wrap} />
      )}
    </div>
  );
}
