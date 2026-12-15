"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { episodes } from "@/lib/world";
import { useCapabilities } from "@/hooks/useCapabilities";
import { RevealLine, FadeUp } from "@/components/ui/Reveal";
import PlayerModal from "@/components/ui/PlayerModal";
import { artwork } from "@/components/ui/VideoPlayer";
import { seriesStage, progressFor } from "@/lib/seriesStage";
import { getLenis } from "@/lib/lenis";

const pad = (n: number) => String(n).padStart(2, "0");

/** The episode poster, tilting toward the pointer. */
function PosterCard({
  src,
  color,
  onPlay,
  label,
}: {
  src: string;
  color: string;
  onPlay: () => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const move = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    ref.current.style.transform = `perspective(700px) rotateY(${px * 10}deg) rotateX(${-py * 8}deg)`;
    if (img.current)
      img.current.style.transform = `scale(1.1) translate(${-px * 10}px, ${-py * 10}px)`;
  };
  const leave = () => {
    if (ref.current) ref.current.style.transform = "";
    if (img.current) img.current.style.transform = "";
  };
  return (
    <div
      ref={ref}
      onPointerMove={move}
      onPointerLeave={leave}
      className="relative -mx-5 -mt-5 mb-4 h-44 shrink-0 overflow-hidden transition-transform duration-200 ease-out [@media(max-height:780px)]:h-32"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={img}
        src={src}
        alt=""
        className="absolute inset-0 h-full w-full scale-[1.1] object-cover object-[50%_22%] transition-transform duration-300 ease-out"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#06101a] via-transparent to-transparent" />
      <span
        className="absolute inset-x-0 bottom-0 h-[2px]"
        style={{ background: color, boxShadow: `0 0 18px ${color}` }}
      />
      <button
        onClick={onPlay}
        data-cursor="Play"
        aria-label={label}
        className="absolute right-4 top-4 flex h-12 w-12 items-center justify-center rounded-full border border-white/70 bg-black/40 text-white transition-transform hover:scale-110"
      >
        ▶
      </button>
    </div>
  );
}

/** The creature that belongs to each episode: it stands on that place on the map. */
const CREATURE: Record<string, { src: string; pos: string; zoom: number }> = {
  ep1: { src: "/series/map/ep1.webp", pos: "30% 18%", zoom: 1.6 },
  ep2: { src: "/series/map/ep2.webp", pos: "50% 30%", zoom: 1.5 },
  ep3: { src: "/series/map/ep3.webp", pos: "50% 62%", zoom: 1.5 },
  ep4: { src: "/series/map/ep4.webp", pos: "62% 30%", zoom: 1.5 },
  ep5: { src: "/series/map/ep5.webp", pos: "50% 28%", zoom: 1.5 },
};


export default function Series() {
  const caps = useCapabilities();
  const ref = useRef<HTMLElement>(null);
  const [sel, setSel] = useState(-1);
  const [hover, setHover] = useState(-1);
  const [playing, setPlaying] = useState<number | null>(null);
  const [inView, setInView] = useState(false);
  const titleRef = useRef<HTMLDivElement>(null);
  const gpsRef = useRef<HTMLDivElement>(null);
  // only the commented-out "Night map / Aerial" switch below uses these (aerial map switched off, remove later)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [night, setNight] = useState(seriesStage.nightTarget > 0.5);
  const latRef = useRef<HTMLSpanElement>(null);
  const lonRef = useRef<HTMLSpanElement>(null);
  const caps0 = caps.ready && caps.webgl && !caps.reduced;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const b = new IntersectionObserver(([e]) => setInView(e.isIntersecting), {
      rootMargin: "100px",
    });
    b.observe(el);
    return () => b.disconnect();
  }, []);

  // The scene is the source of truth: it reads the scroll position, flies the camera, and says which episode it rests on.
  useEffect(() => {
    if (!caps0) return;
    let raf = 0;
    const tick = () => {
      setSel((cur) => (cur === seriesStage.sel ? cur : seriesStage.sel));
      const t = titleRef.current;
      if (t) {
        const v = seriesStage.titleVis;
        t.style.opacity = String(v);
        t.style.transform = `translate3d(${(-(1 - v) * 40).toFixed(1)}px, 0, 0)`;
        t.style.visibility = v < 0.02 ? "hidden" : "visible";
      }
      const g = gpsRef.current;
      if (g) {
        g.style.opacity = String(1 - seriesStage.titleVis);
        if (latRef.current) latRef.current.textContent = `${seriesStage.lat.toFixed(4)}° N`;
        if (lonRef.current) lonRef.current.textContent = `${seriesStage.lon.toFixed(4)}° E`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [caps0]);

  // Choosing an episode scrolls to where the camera rests on it (the flight happens as the page moves).
  const go = useCallback(
    (i: number) => {
      const el = ref.current;
      if (!caps0 || !el) {
        setSel(i);
        return;
      }
      const span = el.offsetHeight - window.innerHeight;
      const y =
        el.getBoundingClientRect().top +
        window.scrollY +
        span * (i < 0 ? 0 : progressFor(i)) +
        (i < 0 ? 4 : 0);
      const lenis = getLenis();
      if (lenis) lenis.scrollTo(y, { duration: 2.4 });
      else window.scrollTo({ top: y, behavior: "smooth" });
    },
    [caps0],
  );

  useEffect(() => {
    seriesStage.go = go;
    return () => {
      seriesStage.go = null;
    };
  }, [go]);

  const close = useCallback(() => setPlaying(null), []);
  const step = useCallback(
    (d: number) => go(Math.max(-1, Math.min(episodes.length - 1, sel + d))),
    [go, sel],
  );

  // arrow keys step through the episodes while the section is on screen
  useEffect(() => {
    if (!inView || playing !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") step(1);
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") step(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inView, playing, step]);

  useEffect(() => {
    seriesStage.hover = hover;
  }, [hover]);
  useEffect(
    () => () => {
      seriesStage.hover = -1;
    },
    [],
  );

  // drag anywhere on the stage to look around the city
  const dragging = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, a, [data-nodrag]")) return;
    dragging.current = { x: e.clientX, y: e.clientY };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = dragging.current;
    if (!d) return;
    seriesStage.drag(-(e.clientX - d.x) * 0.0022, (e.clientY - d.y) * 0.0016);
    dragging.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = () => {
    dragging.current = null;
  };

  const ep = sel >= 0 ? episodes[sel] : null;
  const use3d = caps0;

  return (
    <section
      id="series"
      ref={ref}
      className="relative w-full"
      style={{ height: use3d ? `${(episodes.length + 1) * 105}vh` : "100svh" }}
    >
      <div
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={onUp}
        className={`sticky top-0 h-[100svh] w-full select-none overflow-hidden ${use3d ? "cursor-grab active:cursor-grabbing" : "bg-bg"}`}
        style={{ touchAction: "pan-y" }}
      >
        {/* Without WebGL the section falls back to the aerial photo */}
        {!use3d && (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-80"
            style={{ backgroundImage: "url(/world/window-hd.webp)" }}
          />
        )}

        {/* Legibility gradients */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-[58%] bg-gradient-to-r from-bg/90 via-bg/45 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-bg via-bg/75 to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.55)_100%)]" />

        {/* Episode markers follow the 3D pins */}
        {use3d && (
          <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
            {episodes.map((e, i) => {
              const active = i === sel;
              return (
                <button
                  key={e.id}
                  ref={(el) => {
                    seriesStage.labels[i] = el;
                  }}
                  onClick={() => go(i)}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(-1)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(-1)}
                  aria-label={`Episode ${e.n}: ${e.title}`}
                data-cursor="Fly there"
                  className="group absolute left-0 top-0 flex cursor-pointer flex-col items-center opacity-0 outline-none will-change-transform"
                  style={{ zIndex: active ? 30 : hover === i ? 20 : 1 }}
                >
                  {/* hover preview */}
                  <span className="pointer-events-none absolute bottom-full left-1/2 mb-2 flex w-[168px] -translate-x-1/2 origin-bottom translate-y-2 scale-90 flex-col overflow-hidden rounded-sm bg-[#06101a]/95 opacity-0 shadow-[0_18px_50px_rgba(0,0,0,0.6)] ring-1 ring-white/15 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:scale-100 group-focus-visible:opacity-100">
                    {e.poster && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={e.poster}
                        alt=""
                        className="h-24 w-full object-cover object-[50%_25%]"
                      />
                    )}
                    <span className="px-3 py-2 text-left">
                      <span className="mono block" style={{ color: e.color }}>
                        {e.geo.short}
                      </span>
                      <span className="display block text-base leading-tight">
                        {e.title}
                      </span>
                    </span>
                  </span>
                  {/* the episode's creature roams its place on the map */}
                  <span className="relative flex items-center justify-center" style={{ animation: `roam${i % 2} ${7 + i * 1.3}s ease-in-out infinite`, animationPlayState: hover === i ? "paused" : "running" }}>
                    <span className="absolute inset-0 animate-ping rounded-full opacity-30" style={{ background: e.color }} />
                    <span
                      className="relative block overflow-hidden rounded-full border-2 transition-[width,height,box-shadow,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.18] group-active:scale-95 group-focus-visible:scale-[1.18]"
                      style={{
                        width: active ? 84 : 62,
                        height: active ? 84 : 62,
                        borderColor: e.color,
                        background: "radial-gradient(circle at 50% 35%, #12303f, #04090f)",
                        boxShadow: `0 0 ${active ? 38 : 18}px ${e.color}, 0 10px 24px rgba(0,0,0,0.6)`,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={CREATURE[e.id].src} alt="" draggable={false} className="h-full w-full object-cover" style={{ objectPosition: CREATURE[e.id].pos, transformOrigin: CREATURE[e.id].pos, transform: `scale(${CREATURE[e.id].zoom})`, transition: "transform 0.9s cubic-bezier(0.22,1,0.36,1)" }} />
                    </span>
                    <span className="mono absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full text-[0.62rem] font-bold text-black" style={{ background: e.color }}>
                      {e.n}
                    </span>
                  </span>
                  <span
                    className="mt-1 h-3 w-px"
                    style={{ background: e.color }}
                  />
                </button>
              );
            })}
          </div>
        )}

        {/* AERIAL MAP, switched off for now, remove later: the "Night map / Aerial" switch is commented out, so only the night map shows
            (seriesStage.nightTarget stays 1). To bring the aerial view back, restore this switch and the <SeriesPhotosLayer /> in app/page.tsx.
        {use3d && (
          <div onPointerDown={(e) => e.stopPropagation()} className="absolute left-1/2 top-[84px] z-20 -translate-x-1/2">
            <div className="relative flex rounded-full border border-white/15 bg-[#06101a]/80 p-1 shadow-[0_10px_40px_rgba(0,0,0,0.5)]">
              <span aria-hidden className="absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-full bg-accent shadow-[0_0_24px_rgba(77,225,255,0.55)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]" style={{ transform: night ? "translateX(0)" : "translateX(100%)" }} />
              {[
                { on: true, label: "Night map" },
                { on: false, label: "Aerial" },
              ].map((o) => (
                <button
                  key={o.label}
                  onClick={() => {
                    seriesStage.nightTarget = o.on ? 1 : 0;
                    setNight(o.on);
                  }}
                  data-cursor="Switch view"
                  className={`mono relative z-10 w-28 rounded-full py-2 text-center text-[0.68rem] tracking-widest transition-colors duration-300 ${night === o.on ? "text-[#04121a]" : "text-white/70 hover:text-white"}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        )}
        */}

        <span aria-hidden data-sparky="talk" data-say="Scroll and I fly you from place to place. Or hit a marker!" className="pointer-events-none absolute bottom-[86px] left-[42%] hidden md:block" />

        {/* Live coordinates: they glide between the real positions of the places as the camera flies */}
        {use3d && (
          <div ref={gpsRef} aria-hidden className="pointer-events-none absolute left-6 top-[88px] z-10 opacity-0 md:left-10">
            <div className="mono flex items-center gap-3 text-[0.68rem] tabular-nums text-fg/80">
              <span className="relative flex h-4 w-4 items-center justify-center">
                <span className="absolute h-full w-full animate-ping rounded-full bg-accent/40" />
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              <span ref={latRef}>17.7205° N</span>
              <span className="text-mute">·</span>
              <span ref={lonRef}>83.3010° E</span>
            </div>
            <p className="mono mt-1 text-[0.55rem] text-mute/70">Visakhapatnam · coordinates of the story locations</p>
          </div>
        )}

        {/* Title block */}
        <div
          ref={titleRef}
          className="pointer-events-none absolute left-6 top-24 z-10 w-[min(460px,88vw)] will-change-transform md:left-10 md:top-[17%]"
        >
          <p className="mono mb-3 text-accent">( 02 ) Original series</p>
          <p className="mono text-mute">An original world</p>
          <h2 className="mt-3 text-[16vw] leading-[0.85] md:text-8xl">
            <RevealLine>Vizag City</RevealLine>
            <RevealLine delay={0.1}>
              <span className="glow text-accent">of Demons</span>
            </RevealLine>
          </h2>
          <FadeUp delay={0.2} className="pointer-events-auto">
            <p className="mt-5 hidden max-w-sm text-lg leading-relaxed text-fg/80 md:block">
              A cinematic series set in Vizag, where the coastal city&apos;s
              beauty meets a world of shadows. Five episodes, five places to fly
              to.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                onClick={() => setPlaying(0)}
                className="shine mono rounded-sm bg-accent px-6 py-4 font-bold text-black"
              >
                ▶ Start from Episode 1
              </button>
              <button
                onClick={() => go(-1)}
                className={`holo-flat mono rounded-sm px-6 py-4 transition-colors hover:border-accent hover:text-accent ${sel < 0 ? "!border-accent text-accent" : ""}`}
              >
                ◎ Explore locations
              </button>
            </div>
            <p className="mono mt-4 hidden text-mute md:block">
              Click a marker to fly there · drag to look around · ← → to change
              episode
            </p>
          </FadeUp>
        </div>

        {/* Selected episode */}
        <AnimatePresence mode="wait">
          {ep && (
            <motion.div
              key={ep.id}
              initial={{ opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="holo-flat absolute bottom-[112px] right-6 top-20 z-10 hidden w-[340px] flex-col overflow-hidden rounded-sm p-5 md:right-10 md:flex"
              style={{
                boxShadow: `inset 0 0 40px rgba(77,225,255,0.06), 0 0 60px ${ep.color}22`,
              }}
            >
              {ep.poster && (
                <PosterCard
                  src={ep.poster}
                  color={ep.color}
                  onPlay={() => setPlaying(sel)}
                  label={`Play episode ${ep.n}`}
                />
              )}
              {/* the text scrolls when the window is short; the picture above and the Play button below always stay in view */}
              <div className="-mx-5 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 [scrollbar-width:thin]">
              <div className="flex items-center justify-between">
                <p className="mono" style={{ color: ep.color }}>
                  EP {pad(ep.n)} · {ep.location}
                </p>
                <span className="flex gap-1.5">
                  <button
                    onClick={() => step(-1)}
                    aria-label="Previous episode"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-line text-sm transition-colors hover:border-accent hover:text-accent"
                  >
                    ←
                  </button>
                  <button
                    onClick={() => step(1)}
                    aria-label="Next episode"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-line text-sm transition-colors hover:border-accent hover:text-accent"
                  >
                    →
                  </button>
                </span>
              </div>
              <h3 className="mt-2 text-4xl leading-[0.95]">{ep.title}</h3>
              <div className="mt-3 border-t border-line pt-3">
                <p className="mono text-mute">Where</p>
                <p className="mt-1 text-lg font-semibold">{ep.geo.place}</p>
                <p className="text-sm text-fg/60">
                  {ep.geo.area}, Visakhapatnam
                </p>
                <p className="mono mt-2 text-[0.66rem] tabular-nums text-mute">
                  {ep.geo.lat.toFixed(4)}° N · {ep.geo.lon.toFixed(4)}° E
                </p>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-fg/70">
                {ep.description}
              </p>
              {ep.stills.length > 0 && (
                <div className="mt-3 grid min-h-[56px] flex-1 grid-cols-4 gap-1.5 [@media(max-height:720px)]:hidden">
                  {ep.stills.map((src) => (
                    <span
                      key={src}
                      className="relative block h-full overflow-hidden rounded-sm ring-1 ring-line"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={src}
                        alt=""
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    </span>
                  ))}
                </div>
              )}
              </div>
              <button
                onClick={() => setPlaying(sel)}
                className="shine mono mt-3 w-full shrink-0 rounded-sm bg-accent px-5 py-3 font-bold text-black"
              >
                ▶ Play episode
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Compact card for phones */}
        {ep && (
          <div className="holo-flat absolute inset-x-6 bottom-[104px] z-10 flex items-center justify-between gap-3 rounded-sm p-3 md:hidden">
            <div className="min-w-0">
              <p className="mono truncate" style={{ color: ep.color }}>
                EP {pad(ep.n)} · {ep.geo.place}
              </p>
              <p className="display truncate text-xl leading-tight">
                {ep.title}
              </p>
            </div>
            <button
              onClick={() => setPlaying(sel)}
              className="mono shrink-0 rounded-sm bg-accent px-4 py-3 font-bold text-black"
            >
              ▶ Play
            </button>
          </div>
        )}

        {/* Episode rail */}
        <div className="absolute inset-x-0 bottom-0 z-10 px-6 pb-7 md:px-10">
          <div className="mx-auto flex max-w-6xl gap-3 overflow-x-auto pb-1 [scrollbar-width:none]">
            {episodes.map((e, i) => {
              const active = i === sel;
              return (
                <button
                  key={e.id}
                  onClick={() => go(i)}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(-1)}
                  aria-pressed={active}
                data-cursor="Fly there"
                  className={`holo-flat group relative flex w-[210px] shrink-0 items-center gap-3 overflow-hidden rounded-sm p-2 text-left transition-all duration-300 md:w-auto md:flex-1 ${active ? "!border-accent -translate-y-1" : "hover:border-accent/60 hover:-translate-y-0.5"}`}
                >
                  <span
                    className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-sm"
                    style={{ background: artwork(e.hue) }}
                  >
                    {e.poster && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={e.poster}
                        alt=""
                        className="absolute inset-0 h-full w-full object-cover object-[50%_30%]"
                      />
                    )}
                    <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold text-white/90">
                      {pad(e.n)}
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span
                      className="mono block truncate"
                      style={{ color: e.color }}
                    >
                      {e.geo.short}
                    </span>
                    <span className="display block truncate text-lg leading-tight">
                      {e.title}
                    </span>
                  </span>
                  {active && (
                    <span
                      className="absolute bottom-0 left-0 h-[2px] w-full"
                      style={{
                        background: e.color,
                        boxShadow: `0 0 12px ${e.color}`,
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {use3d && <p className="mono pointer-events-none absolute bottom-1.5 left-6 z-10 text-[0.52rem] text-mute/70 md:left-10">Map data © OpenStreetMap contributors</p>}

        <PlayerModal
          items={episodes}
          index={playing}
          onClose={close}
          onChange={(i) => {
            setPlaying(i);
            go(i);
          }}
        />
      </div>
    </section>
  );
}
