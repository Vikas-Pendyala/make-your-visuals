"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { introGate } from "@/lib/intro";
import { seriesStage } from "@/lib/seriesStage";
import { useCapabilities } from "@/hooks/useCapabilities";
import { useOverlayOpen } from "@/lib/overlay";
import ClapMark from "./ClapMark";

const ControlRoomScene = dynamic(() => import("@/components/three/ControlRoomScene"), { ssr: false });

/** One fixed WebGL scene behind the first screens. It stops rendering once scrolled away. */
export default function WorldBackground() {
  const caps = useCapabilities();
  const [active, setActive] = useState(true);
  const hold = useSyncExternalStore(introGate.subscribe, introGate.getHold, () => false);
  const overlay = useOverlayOpen();

  useEffect(() => {
    const check = () => {
      // the same scene carries on through "Our Series", so it renders until that section has scrolled away
      const series = document.getElementById("series");
      const sr = series?.getBoundingClientRect();
      const inRange = sr ? sr.bottom > -80 : window.scrollY < window.innerHeight * 2.4;
      setActive(inRange && !document.hidden && seriesStage.photoMode < 0.97);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("scroll", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  const use3d = caps.ready && caps.webgl && !caps.reduced;
  // phones get the client's portrait version of the room, playing as a plain video (no heavy 3D scene)
  const phone = caps.ready && caps.mobile;
  const clip = useRef<HTMLVideoElement>(null);
  const playing = active && !hold && !overlay;
  useEffect(() => {
    const v = clip.current;
    if (!v) return;
    if (playing) void v.play().catch(() => {});
    else v.pause();
  }, [playing, phone]);

  return (
    <div className="fixed inset-0 z-0" aria-hidden>
      {/* loading / fallback backdrop: the control-room picture itself (so the hero is never an empty colour), under the live scene */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_60%,#0b2b40_0%,#05080d_65%)]" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/world/hero-plate.webp" alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
      {phone && !caps.reduced && (
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <video ref={clip} className="absolute inset-0 h-full w-full object-cover" src="/hero/vertical3.mp4" poster="/hero/vertical3-poster.jpg" autoPlay muted loop playsInline preload="auto" />
      )}
      {phone && caps.reduced && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/hero/vertical3-poster.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
      )}
      {!caps.reduced && <ClapMark />}
      {use3d && !phone && <ControlRoomScene active={active && !hold && !overlay} lite={caps.lowEnd || caps.mobile} />}
    </div>
  );
}
