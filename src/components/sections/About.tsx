"use client";
import Link from "next/link";
import { RevealLine, FadeUp } from "@/components/ui/Reveal";
import { about as A, brand } from "@/lib/content";

/** The studio introduction (guide: About Us). Founders content stays out until Bhargav supplies it. */
export default function About() {
  return (
    <section id="about" className="relative -mt-10 rounded-t-[40px] shadow-[0_-28px_80px_rgba(0,0,0,0.7)] ring-1 ring-inset ring-white/[0.06] bg-bg px-6 py-28 md:px-10 md:py-40">
      <span aria-hidden data-sparky="talk" data-say="Stories begin with imagination. Have a look around!" className="pointer-events-none absolute bottom-6 right-[8%]" />
      <p className="mono mb-8 text-accent">( 04 ) About us</p>
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 className="text-[13vw] leading-[0.9] md:text-8xl">
            <RevealLine>{brand.tagline}</RevealLine>
          </h2>
          <FadeUp delay={0.1}>
            <p className="mt-6 text-2xl leading-snug text-fg/90">{A.title}. {A.sub}</p>
            {A.intro.map((p) => (
              <p key={p} className="mt-6 max-w-xl text-lg leading-relaxed text-fg/75">{p}</p>
            ))}
            <div className="mt-10 flex flex-wrap gap-4">
              <Link href="/about" className="shine mono rounded-sm bg-accent px-7 py-4 font-bold text-black">About the studio</Link>
              <Link href="/work-with-us" className="mono holo rounded-sm px-7 py-4 hover:text-accent">Work With Us</Link>
            </div>
          </FadeUp>
        </div>
        <FadeUp delay={0.15} className="lg:col-span-5">
          <ul className="grid gap-2">
            {A.disciplines.map((c) => (
              <li key={c.t} className="holo rounded-sm px-5 py-4">
                <span className="display text-xl">{c.t}</span>
              </li>
            ))}
          </ul>
        </FadeUp>
      </div>
    </section>
  );
}
