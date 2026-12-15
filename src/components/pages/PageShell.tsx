"use client";
import Link from "next/link";
import Navbar from "@/components/sections/Navbar";
import Footer from "@/components/sections/Footer";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { RevealLine, FadeUp } from "@/components/ui/Reveal";

/** The frame for the content pages: a calm cinematic backdrop, real HTML text (readable by search engines), mobile-friendly. */
export default function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-bg">
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_75%_0%,#0b2b40_0%,transparent_55%),radial-gradient(ellipse_at_10%_90%,#2a1708_0%,transparent_45%)]" />
      <Navbar />
      <main className="relative mx-auto max-w-6xl px-6 pb-24 pt-36 md:px-10">{children}</main>
      <Footer />
    </div>
  );
}

type Act = { href: string; label: string; primary?: boolean };

function ActionLink({ a }: { a: Act }) {
  return (
    <Link href={a.href} className={a.primary ? "shine mono rounded-sm bg-accent px-7 py-4 font-bold text-black" : "mono holo rounded-sm px-7 py-4 hover:text-accent"}>
      {a.label}
    </Link>
  );
}

/**
 * The cinematic opening of a content page: a full-screen picture that drifts slowly and moves a little slower than the page as you
 * scroll, a dark wash so the text stays readable, the title rising line by line, and a scroll cue. It breaks out of the page
 * column to the full width of the screen and cancels the column's top padding.
 */
export function Hero({ kicker, title, sub, children, actions, image = "/world/hero-plate.webp" }: { kicker: string; title: string; sub?: string; children?: React.ReactNode; actions?: Act[]; image?: string }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "22%"]);
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  return (
    <header ref={ref} className="relative -mt-36 left-1/2 w-[100vw] -translate-x-1/2 overflow-hidden [mask-image:linear-gradient(to_bottom,#000_82%,transparent)]">
      <div className="relative flex min-h-[92vh] items-end px-6 pb-20 pt-40 md:px-10 md:pb-28">
        <motion.div aria-hidden style={{ y }} className="absolute inset-x-0 -top-[12%] bottom-[-12%]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" draggable={false} fetchPriority="high" className="h-full w-full object-cover" style={{ animation: "heroDrift 28s ease-in-out infinite alternate" }} />
        </motion.div>
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(5,8,13,0.72)_0%,rgba(5,8,13,0.35)_38%,rgba(5,8,13,0.78)_80%,#05080d_100%),radial-gradient(ellipse_at_20%_70%,rgba(5,8,13,0.7),transparent_65%)]" />
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_10%,rgba(77,225,255,0.14),transparent_55%)] mix-blend-screen" />
        <motion.div style={{ opacity: fade }} className="relative z-10 mx-auto w-full max-w-6xl">
          <FadeUp>
            <p className="mono mb-6 flex items-center gap-4 text-accent">
              <span className="h-px w-12 bg-accent/70" />
              {kicker}
            </p>
          </FadeUp>
          <h1 className="glow max-w-5xl text-[11.5vw] leading-[0.92] md:text-8xl">
            <RevealLine delay={0.15}>{title}</RevealLine>
          </h1>
          {sub && (
            <FadeUp delay={0.35}>
              <p className="mt-7 max-w-3xl text-2xl leading-snug text-fg/90 md:text-3xl">{sub}</p>
            </FadeUp>
          )}
          {children && (
            <FadeUp delay={0.5}>
              <div className="mt-8 max-w-3xl space-y-5 text-lg leading-relaxed text-fg/75">{children}</div>
            </FadeUp>
          )}
          {actions && (
            <FadeUp delay={0.65}>
              <div className="mt-10 flex flex-wrap gap-4">
                {actions.map((a) => (
                  <ActionLink key={a.href + a.label} a={a} />
                ))}
              </div>
            </FadeUp>
          )}
        </motion.div>
        <div aria-hidden className="mono absolute bottom-6 left-1/2 z-10 hidden -translate-x-1/2 flex-col items-center gap-2 text-[0.6rem] tracking-[0.3em] text-white/60 md:flex">
          SCROLL
          <span className="relative h-10 w-px overflow-hidden bg-white/20">
            <span className="absolute inset-x-0 top-0 h-4 bg-accent" style={{ animation: "scrollCue 1.8s ease-in-out infinite" }} />
          </span>
        </div>
      </div>
    </header>
  );
}

export function Block({ title, children, id }: { title?: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="mt-24 border-t border-line pt-14">
      {title && <h2 className="mb-6 max-w-3xl text-4xl leading-[0.95] md:text-6xl">{title}</h2>}
      <div className="max-w-3xl space-y-5 text-lg leading-relaxed text-fg/75">{children}</div>
    </section>
  );
}

export function Cards({ items }: { items: { t: string; d: string }[] }) {
  return (
    <ul className="mt-10 grid gap-4 md:grid-cols-2">
      {items.map((c) => (
        <li key={c.t} className="holo rounded-sm p-6">
          <h3 className="text-2xl md:text-3xl">{c.t}</h3>
          <p className="mt-3 text-base leading-relaxed text-fg/75">{c.d}</p>
        </li>
      ))}
    </ul>
  );
}

export function Actions({ items }: { items: Act[] }) {
  return (
    <div className="mt-8 flex flex-wrap gap-4">
      {items.map((a) => (
        <ActionLink key={a.href + a.label} a={a} />
      ))}
    </div>
  );
}
