"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useCapabilities } from "@/hooks/useCapabilities";
import { introGate } from "@/lib/intro";

const Cover = () => <div className="fixed inset-0 z-[90] bg-bg" />;
// The previous 3D film-reel intro (three/ReelIntro.tsx) and the line-drawn fallback (IntroLine.tsx) are kept but unused.
// true once the opening has played in this visit: coming back to the home page from another page (the logo, the back button) must not
// replay it, or leave the hero scene paused. A refresh starts a new visit, so it plays again.
let played = false;
const LogoIntro = dynamic(() => import("./LogoIntro"), { ssr: false, loading: Cover });

/** Opening sequence: the brand logo resolves, catches a sweep of light, then an iris opens onto the site. Skipped for reduced motion. */
export default function Intro() {
  const caps = useCapabilities();
  const [done, setDone] = useState(false);
  const skipped = useRef(false);
  const ready = useSyncExternalStore(introGate.subscribe, introGate.getReady, () => false);

  const release = useCallback(() => {
    introGate.set(false);
    introGate.setRevealed();
  }, []);
  const finish = useCallback(() => {
    played = true;
    setDone(true);
    release();
  }, [release]);

  const webgl = caps.ready && caps.webgl && !caps.reduced;

  useEffect(() => {
    if (!caps.ready) return;
    // ?skipintro jumps straight to the site (handy for reviewing and for screenshots)
    // arriving from another page through the shutter (Work / Contact in the menu) also goes straight to the site: no logo intro
    let fromMenu = false;
    try {
      fromMenu = sessionStorage.getItem("mv-skip-intro") === "1";
      sessionStorage.removeItem("mv-skip-intro");
    } catch {}
    if (caps.reduced || fromMenu || played || new URLSearchParams(window.location.search).has("skipintro")) {
      skipped.current = true; // the hold effect below must not rest the hero scene for an intro that is not playing
      played = true;
      setDone(true);
      introGate.set(false);
      introGate.setRevealed();
      return;
    }
    // never wait for the hero scene longer than this; never hold it longer than the safety limit
    const a = setTimeout(() => introGate.setReady(), 4000);
    const b = setTimeout(release, 20000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [caps.ready, caps.reduced, caps.webgl, release]);

  // Once the hero scene is ready it rests until the reel opens onto it.
  useEffect(() => {
    if (webgl && ready && !done && !skipped.current) introGate.set(true);
  }, [webgl, ready, done]);

  useEffect(() => {
    if (done) return;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [done]);

  if (done) return null;
  if (!caps.ready || caps.reduced) return <Cover />;
  return <LogoIntro go={ready || !caps.webgl} onRelease={release} onDone={finish} />;
}
