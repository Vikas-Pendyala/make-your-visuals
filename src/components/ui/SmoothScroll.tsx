"use client";
import { useEffect } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { setLenis } from "@/lib/lenis";
import { warpTo } from "@/lib/transition";

export default function SmoothScroll({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // anchors are NOT left to Lenis: it would glide through the whole page on every "#section" click, at the same moment as our own
    // page transition (the shutter) runs. Section jumps go through warpTo below, so a far jump is covered and instant.
    const lenis = new Lenis({ lerp: 0.12, anchors: false });
    setLenis(lenis);
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // a plain link to a place on this page (such as the footer's "Back to the control room") jumps the same way as the menu does
    const onAnchor = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank") return;
      const u = new URL(a.href, location.href);
      if (u.host !== location.host || u.pathname !== location.pathname || !u.hash || u.hash === "#") return;
      if (!document.querySelector(u.hash)) return;
      e.preventDefault();
      warpTo(u.hash, { x: e.clientX, y: e.clientY, label: (a.textContent ?? "").replace(/[↑↓→←]/g, "").trim().slice(0, 28) });
    };
    document.addEventListener("click", onAnchor);

    return () => {
      document.removeEventListener("click", onAnchor);
      gsap.ticker.remove(tick);
      lenis.destroy();
      setLenis(null);
    };
  }, []);

  return <>{children}</>;
}
