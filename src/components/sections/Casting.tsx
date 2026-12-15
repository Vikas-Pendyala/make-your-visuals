"use client";
import Link from "next/link";
import { RevealLine, FadeUp } from "@/components/ui/Reveal";
import { careers as C } from "@/lib/content";

/** Home-page entry to Careers & Creative Opportunities. Casting is one path within it (guide: navigation decision). */
export default function Casting() {
  return (
    <section id="casting" className="relative -mt-10 rounded-t-[40px] shadow-[0_-28px_80px_rgba(0,0,0,0.7)] ring-1 ring-inset ring-white/[0.06] bg-bg px-6 py-28 md:px-10 md:py-40">
      <span aria-hidden data-sparky="talk" data-say="Want to be part of the next story? Share your profile!" className="pointer-events-none absolute bottom-10 left-[8%] hidden md:block" />
      <p className="mono mb-8 text-accent">( 05 ) Careers &amp; creative opportunities</p>
      <div className="grid gap-12 lg:grid-cols-2">
        <div>
          <h2 className="text-[11vw] leading-[0.9] md:text-7xl">
            <RevealLine>Find your place</RevealLine>
            <RevealLine delay={0.1}><span className="glow text-accent">in the filmmaking process</span></RevealLine>
          </h2>
        </div>
        <FadeUp delay={0.1}>
          <p className="text-2xl leading-snug text-fg/90">{C.sub}</p>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-fg/75">{C.intro[1]}</p>
          <div className="mt-10 flex flex-wrap gap-4">
            <Link href="/careers#profile" className="shine mono rounded-sm bg-accent px-7 py-4 font-bold text-black">Share Your Profile</Link>
            <Link href="/learn" className="mono holo rounded-sm px-7 py-4 hover:text-accent">Explore Learning Opportunities</Link>
          </div>
        </FadeUp>
      </div>
    </section>
  );
}
