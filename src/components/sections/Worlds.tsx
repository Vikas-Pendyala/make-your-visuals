"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { worlds, works, type World } from "@/lib/world";
import CastingExperience from "@/components/sections/CastingExperience";
import MoviesExperience from "@/components/sections/MoviesGallery";
import ShortsExperience from "@/components/sections/ShortsExperience";
import { transitionTo, warpTo, type Origin } from "@/lib/transition";
import { stageGate } from "@/lib/stageGate";
import { prewarmOverlays } from "@/lib/prewarm";
import { FadeUp } from "@/components/ui/Reveal";
import CategoryView from "./CategoryView";
import PlayerModal from "@/components/ui/PlayerModal";

/** The client's "Choose your world" board: a bento of illustrated tiles (their titles are painted into the artwork). */
const AREA: Record<string, string> = {
  casting: "lg:[grid-area:cast]",
  movies: "lg:[grid-area:movies]",
  albums: "lg:[grid-area:music]",
  series: "lg:[grid-area:series]",
  brands: "lg:[grid-area:ads]",
  shorts: "lg:[grid-area:shorts]",
};
const ASPECT: Record<string, string> = { casting: "498/383", movies: "418/173", albums: "418/191", series: "496/383", brands: "932/188", shorts: "496/188" };

function Tile({ w, i, onPick }: { w: World; i: number; onPick: (o: Origin) => void }) {
  const inner = useRef<HTMLButtonElement>(null);

  return (
    <FadeUp delay={i * 0.06} className={`${AREA[w.id] ?? ""} min-h-0`}>
      <button
        ref={inner}
        onClick={(e) => onPick({ x: e.clientX, y: e.clientY, label: w.title, style: "iris" })}
        aria-label={`${w.title}${w.sub ? `: ${w.sub}` : ""}`}
        data-cursor="Explore"
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse" || !inner.current) return;
          const r = inner.current.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width - 0.5;
          const py = (e.clientY - r.top) / r.height - 0.5;
          inner.current.style.transform = `perspective(900px) rotateY(${px * 7}deg) rotateX(${-py * 7}deg) translateZ(8px)`;
          inner.current.style.setProperty("--mx", `${(px + 0.5) * 100}%`);
          inner.current.style.setProperty("--my", `${(py + 0.5) * 100}%`);
          const im = inner.current.querySelector("img");
          if (im) im.style.transform = `translate3d(${-px * 14}px, ${-py * 14}px, 0) scale(1.09)`;
        }}
        onPointerLeave={() => {
          if (inner.current) {
            inner.current.style.transform = "";
            const im = inner.current.querySelector("img");
            if (im) im.style.transform = "";
          }
        }}
        style={{ aspectRatio: ASPECT[w.id] }}
        className="group relative block h-full w-full overflow-hidden rounded-[18px] text-left shadow-[0_18px_50px_-18px_rgba(0,0,0,0.8)] ring-1 ring-cyan-300/25 transition-[transform,box-shadow] duration-200 ease-out hover:shadow-[0_0_46px_rgba(77,225,255,0.35)] hover:ring-accent lg:!aspect-auto"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={w.poster} alt="" loading="lazy" draggable={false} className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 ease-out" />
        <span className="spotlight pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        <span className="pointer-events-none absolute inset-0 rounded-[18px] bg-gradient-to-tr from-white/0 via-white/10 to-white/0 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
        <span className="mono absolute right-3 top-3 translate-x-2 rounded-full border border-accent/60 bg-bg/70 px-3 py-1 text-accent opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100">
          Explore →
        </span>
      </button>
    </FadeUp>
  );
}

export default function Worlds() {
  const [openWorld, setOpenWorld] = useState<World | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [castingOpen, setCastingOpen] = useState(false);
  const [moviesOpen, setMoviesOpen] = useState(false);
  const [shortsOpen, setShortsOpen] = useState(false);
  const closeCasting = useCallback(() => setCastingOpen(false), []);

  const section = useRef<HTMLElement>(null);
  // while the board is on (or near) the screen and the browser is idle, fetch and decode what the two 3D scenes will need
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (e) => {
        if (e.some((x) => x.isIntersecting)) {
          prewarmOverlays();
          io.disconnect();
        }
      },
      { rootMargin: "900px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const items = useMemo(() => (openWorld ? works.filter((x) => x.world === openWorld.id) : []), [openWorld]);
  const closeCat = useCallback(() => setOpenWorld(null), []);
  const closePlayer = useCallback(() => setPlaying(null), []);

  const pick = (w: World, o: Origin) => {
    if (w.kind === "series") warpTo("#series", o);
    else if (w.kind === "casting" || w.id === "movies" || w.id === "shorts") {
      // the iris waits for the 3D scene to be drawn, then opens onto it just as its own entrance begins
      const gate = stageGate.arm();
      void transitionTo(o, () => (w.kind === "casting" ? setCastingOpen(true) : w.id === "shorts" ? setShortsOpen(true) : setMoviesOpen(true)), { ready: () => gate, reveal: () => stageGate.reveal() });
    }
    else void transitionTo(o, () => setOpenWorld(w));
  };

  return (
    <section id="worlds" ref={section} className="relative px-6 pb-52 pt-28 md:px-10 md:pt-36">
      <span aria-hidden data-sparky="talk" data-say="Six worlds in here. Pick the one you want to step into!" className="pointer-events-none absolute bottom-3 right-[9%] md:bottom-4" />
      <div className="mx-auto max-w-6xl lg:[&>div:last-child]:aspect-[1454/595]">
        <p className="mono mb-3 text-center text-accent">( 01 ) Select a world</p>
        <h2 className="glow text-center text-[13vw] leading-[0.9] md:text-8xl">Choose Your World</h2>
        <p className="mx-auto mb-12 mt-4 max-w-xl text-center text-fg/70">Discover the stories we tell and the worlds we create.</p>
        <div
          className="grid gap-3 sm:grid-cols-2 lg:gap-3 lg:[grid-template-areas:'cast_movies_series'_'cast_music_series'_'ads_ads_shorts'] lg:[grid-template-columns:504fr_426fr_504fr] lg:[grid-template-rows:180fr_198fr_195fr]"
          style={{ aspectRatio: undefined }}
        >
          {worlds.map((w, i) => (
            <Tile key={w.id} w={w} i={i} onPick={(o) => pick(w, o)} />
          ))}
        </div>
      </div>

      <CastingExperience open={castingOpen} onClose={closeCasting} />
      <MoviesExperience open={moviesOpen} covered={openWorld?.id === "movies"} onClose={() => setMoviesOpen(false)} onOpenFilms={() => setOpenWorld(worlds.find((x) => x.id === "movies") ?? null)} />
      <ShortsExperience open={shortsOpen} covered={openWorld?.id === "shorts"} onClose={() => setShortsOpen(false)} onOpenFilms={() => setOpenWorld(worlds.find((x) => x.id === "shorts") ?? null)} />
      <CategoryView world={openWorld} items={items} onClose={closeCat} onPick={setPlaying} />
      <PlayerModal items={items} index={openWorld ? playing : null} onClose={closePlayer} onChange={setPlaying} />
    </section>
  );
}
