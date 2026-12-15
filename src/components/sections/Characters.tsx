"use client";
import { useEffect, useRef, useState } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { RevealLine } from "@/components/ui/Reveal";

interface Cast {
  name: string;
  tag: string;
  line: string;
  img: string;
  glow: string;
  pos?: string; // object-position of the artwork
  /** transparent cut-out: shown large on a glowing backdrop, and swaps to `alt` (another pose) on hover */
  cut?: boolean;
  alt?: string;
}

// TODO(content): taglines are short placeholders. Confirm names and roles with the client.
const cast: Cast[] = [
  { name: "Gaalak", tag: "The lead", line: "Leather jacket, quick instincts, and a city to protect.", img: "/characters/gaalak.webp", glow: "#ff9a3c", pos: "50% 30%" },
  { name: "Viswa", tag: "The partner", line: "Suited up, sharp, and always one step ahead.", img: "/characters/viswa.webp", glow: "#ff4a5e", pos: "50% 25%" },
  { name: "The Demon", tag: "The monster", line: "Born in the harbour. Hunting the city.", img: "/characters/demon-a.webp", alt: "/characters/demon-b.webp", cut: true, glow: "#ff5a3c", pos: "50% 50%" },
  { name: "Mr. Sparky", tag: "The inventor", line: "Small, electric, and the brains behind the gear.", img: "/characters/sparky.webp", glow: "#ffd23c", pos: "50% 40%" },
  { name: "Zoomie", tag: "The pilot", line: "Goggles on. Throttle open.", img: "/characters/zoomie.webp", glow: "#7dd3ff", pos: "50% 35%" },
  { name: "Belphegor", tag: "The scientist", line: "Calm voice, dangerous ideas.", img: "/characters/belphegor.webp", glow: "#c0a060", pos: "50% 30%" },
  { name: "The Kraken Turtle", tag: "The threat", line: "It rose from the harbour.", img: "/characters/kraken.webp", glow: "#34c3ff", pos: "50% 40%" },
  { name: "The Hover Bike", tag: "The ride", line: "Red light, no wheels, no brakes.", img: "/characters/hoverbike.webp", glow: "#ff2a3a", pos: "50% 55%" },
];

function Card({ c, i }: { c: Cast; i: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);

  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    ref.current.style.transform = `perspective(900px) rotateY(${px * 14}deg) rotateX(${-py * 12}deg) translateZ(12px)`;
    if (img.current) img.current.style.transform = `scale(1.12) translate(${-px * 18}px, ${-py * 18}px)`;
  };
  const onLeave = () => {
    if (ref.current) ref.current.style.transform = "";
    if (img.current) img.current.style.transform = "";
  };

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      data-cursor="Meet"
      className="group relative h-[54vh] w-[64vw] shrink-0 overflow-hidden rounded-sm bg-black/40 ring-1 ring-line transition-[transform,box-shadow] duration-200 ease-out md:h-[58vh] md:w-[22vw]"
      style={{ boxShadow: `0 30px 80px -30px ${c.glow}66` }}
    >
      {c.cut && <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 62%, ${c.glow}55 0%, #0b1018 62%, #05080d 100%)` }} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={img}
        src={c.img}
        alt={c.name}
        loading="lazy"
        draggable={false}
        className={`absolute inset-0 h-full w-full transition-transform duration-300 ease-out ${c.cut ? "scale-[1.04] object-contain drop-shadow-[0_18px_30px_rgba(0,0,0,0.7)]" : "scale-[1.12] object-cover"} ${c.alt ? "group-hover:opacity-0" : ""}`}
        style={{ objectPosition: c.pos }}
      />
      {c.alt && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={c.alt} alt="" loading="lazy" draggable={false} className="absolute inset-0 h-full w-full scale-[1.04] object-contain opacity-0 drop-shadow-[0_18px_30px_rgba(0,0,0,0.7)] transition-opacity duration-300 group-hover:opacity-100" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
      <div className="absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-black/40 to-transparent" />
      <span className="mono absolute left-4 top-4 text-white/80">{String(i + 1).padStart(2, "0")}</span>
      <span className="mono absolute right-4 top-4" style={{ color: c.glow }}>
        {c.tag}
      </span>
      <div className="absolute inset-x-0 bottom-0 p-5">
        <h3 className="display text-4xl leading-none md:text-5xl" style={{ textShadow: `0 0 28px ${c.glow}88` }}>
          {c.name}
        </h3>
        <p className="mt-2 max-w-[28ch] text-sm leading-snug text-fg/75">{c.line}</p>
        <span className="mt-4 block h-[2px] w-10 transition-all duration-500 group-hover:w-full" style={{ background: c.glow }} />
      </div>
    </div>
  );
}

/** The cast: a pinned section where scrolling slides the characters past, like a title sequence. */
export default function Characters() {
  const ref = useRef<HTMLElement>(null);
  const [m, setM] = useState({ card: 22, gap: 2, vh: 3.2 });
  useEffect(() => {
    const set = () => setM(window.innerWidth < 768 ? { card: 64, gap: 4, vh: 3.6 } : { card: 22, gap: 2, vh: 3.2 });
    set();
    window.addEventListener("resize", set);
    return () => window.removeEventListener("resize", set);
  }, []);

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const travel = cast.length * (m.card + m.gap) - m.gap - 100 + 12; // vw to travel so the last card ends in view
  const x = useTransform(scrollYProgress, [0.04, 0.96], ["6vw", `${-travel}vw`]);
  const bar = useTransform(scrollYProgress, [0.04, 0.96], ["0%", "100%"]);
  const ghost = useTransform(scrollYProgress, [0, 1], ["8%", "-30%"]);
  return (
    <section ref={ref} id="cast" className="relative bg-bg" style={{ height: `${m.vh * 100}vh` }}>
      <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden pt-16">
        {/* giant ghost word + colour wash */}
        <motion.div
          aria-hidden
          style={{ x: ghost }}
          className="pointer-events-none absolute left-0 top-[8%] select-none whitespace-nowrap font-bold uppercase leading-none text-transparent [-webkit-text-stroke:1px_rgba(120,220,255,0.12)] text-[34vw]"
        >
          The cast
        </motion.div>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_60%,rgba(77,225,255,0.10),transparent_60%),radial-gradient(ellipse_at_10%_90%,rgba(255,154,60,0.10),transparent_55%)]" />

        <span aria-hidden data-sparky="peek" data-say="Meet the cast. Hover a card to see them move!" className="pointer-events-none absolute right-[7%] top-[250px] hidden md:block" />
        <div className="relative z-10 px-6 md:px-10">
          <p className="mono mb-2 text-accent">( 03 ) Meet the cast</p>
          <h2 className="glow text-[12vw] leading-[0.9] md:text-7xl">
            <RevealLine>The people of the Visual World</RevealLine>
          </h2>
        </div>

        <motion.div style={{ x }} className="relative z-10 mt-8 flex items-center will-change-transform" >
          <div className="flex items-center" style={{ gap: `${m.gap}vw` }}>
            {cast.map((c, i) => (
              <Card key={c.name} c={c} i={i} />
            ))}
          </div>
        </motion.div>

        <div className="relative z-10 mx-6 mt-8 h-px bg-line md:mx-10">
          <motion.div style={{ width: bar }} className="h-px bg-accent shadow-[0_0_12px_rgba(77,225,255,0.8)]" />
        </div>
      </div>
    </section>
  );
}
