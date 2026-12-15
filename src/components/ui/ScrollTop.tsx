"use client";
import { useEffect } from "react";
import { getLenis } from "@/lib/lenis";

/**
 * After a refresh (or the back / forward buttons) every page opens at the top, never at the place you had scrolled to. The browser
 * normally restores the old position, which on this site lands in the middle of a pinned scene. A small script in the page head
 * (see layout.tsx) switches that off before the first paint; this makes sure it stays at the top once the page and the smooth
 * scroller have settled, and when a page comes back from the browser's cache.
 */
export default function ScrollTop() {
  useEffect(() => {
    try {
      history.scrollRestoration = "manual";
    } catch {}
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const fresh = nav?.type === "reload" || nav?.type === "back_forward";
    const top = () => {
      getLenis()?.scrollTo(0, { immediate: true, force: true });
      window.scrollTo(0, 0);
    };
    const timers: number[] = [];
    if (fresh && !location.hash) {
      top();
      // the page keeps growing as pictures and scenes load, and the smooth scroller starts a moment later: hold the top for a moment
      [60, 250, 700, 1500].forEach((ms) => timers.push(window.setTimeout(top, ms)));
      window.addEventListener("load", top, { once: true });
    }
    const show = (e: PageTransitionEvent) => {
      if (e.persisted) top(); // coming back from the browser's cache
    };
    window.addEventListener("pageshow", show);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("pageshow", show);
      window.removeEventListener("load", top);
    };
  }, []);
  return null;
}
