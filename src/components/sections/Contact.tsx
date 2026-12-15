"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { site } from "@/lib/site";
import { RevealLine } from "@/components/ui/Reveal";
import Magnetic from "@/components/ui/Magnetic";
import ContactForm from "@/components/forms/ContactForm";
import MonsterRun from "@/components/ui/MonsterRun";

/** a contact line (email or phone): tap to open the mail / phone app, or copy it */
function Method({ label, value, href }: { label: string; value: string; href: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* no clipboard access: the link above still works */
    }
  };
  return (
    <div className="holo flex items-center justify-between gap-4 rounded-sm px-5 py-4">
      <a href={href} className="group grid min-w-0 gap-1" data-cursor="Open">
        <span className="mono text-[0.68rem] tracking-[0.22em] text-mute">{label}</span>
        <span className="mono truncate text-base text-fg transition-colors group-hover:text-accent md:text-lg">{value}</span>
      </a>
      <button type="button" onClick={copy} aria-label={`Copy ${label.toLowerCase()}`} className="mono shrink-0 rounded-sm border border-line px-3 py-2 text-[0.68rem] tracking-wider text-fg/75 transition-colors hover:border-accent hover:text-accent">
        <span aria-live="polite">{copied ? "Copied ✓" : "Copy"}</span>
      </button>
    </div>
  );
}

const ICONS: Record<string, React.ReactNode> = {
  WhatsApp: (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91A9.85 9.85 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.39c0-4.54 3.7-8.24 8.25-8.24a8.2 8.2 0 0 1 8.23 8.25c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.16.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07s.88 2.4 1 2.56c.12.17 1.73 2.64 4.19 3.7.59.25 1.05.4 1.4.52.59.19 1.13.16 1.55.1.47-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.23-.16-.48-.29Z" />
    </svg>
  ),
  Instagram: (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  ),
  YouTube: (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden>
      <path d="M21.6 7.2a2.5 2.5 0 0 0-1.76-1.77C18.27 5 12 5 12 5s-6.27 0-7.84.43A2.5 2.5 0 0 0 2.4 7.2C2 8.78 2 12 2 12s0 3.22.4 4.8a2.5 2.5 0 0 0 1.76 1.77C5.73 19 12 19 12 19s6.27 0 7.84-.43a2.5 2.5 0 0 0 1.76-1.77C22 15.22 22 12 22 12s0-3.22-.4-4.8ZM10 15.2V8.8l5.4 3.2-5.4 3.2Z" />
    </svg>
  ),
};

/** where to find us: each network has its own colour, which lights up the card on hover */
const CHANNELS = [
  { label: "WhatsApp", sub: "Chat with us", href: `https://wa.me/${site.whatsapp}`, color: "#25d366" },
  ...site.socials.map((s) => ({ label: s.label, sub: s.label === "Instagram" ? "Follow our work" : "Watch our films", href: s.href, color: s.label === "Instagram" ? "#ff4f8b" : "#ff3b3b" })),
];

export default function Contact() {
  const words = "ENTER THE VISUAL WORLD · ".repeat(6);
  const ref = useRef<HTMLElement>(null);
  // the monster runs through once each time the contact section comes into view
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <section ref={ref} id="contact" className="relative -mt-10 rounded-t-[40px] shadow-[0_-28px_80px_rgba(0,0,0,0.7)] ring-1 ring-inset ring-white/[0.06] overflow-hidden bg-bg px-6 pb-16 pt-28 md:px-10 md:pt-40">
      <span aria-hidden data-sparky="shock" data-say="Careful, live wire! The email is right below." className="pointer-events-none absolute right-[7%] top-[330px] hidden md:block" />
      {/* "Monster Anim 1" runs behind the contact content, as the final scene */}
      <MonsterRun active={seen} delay={500} z="z-0" />
      <div className="relative z-10">
      <p className="mono mb-8 text-accent">( 07 ) Contact</p>
      <h2 className="text-[17vw] leading-[0.85] md:text-[9vw]">
        <RevealLine>Let&apos;s build</RevealLine>
        <RevealLine delay={0.1}><span className="outline-text">your story.</span></RevealLine>
      </h2>

      <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
        {/* the quick ways to reach us, and where to go with a bigger project */}
        <div className="grid content-start gap-5">
          <p className="max-w-md text-lg leading-relaxed text-fg/80">Have an idea, a project or a question? Write to us in whichever way is easiest, and tell us a little about it.</p>
          <Method label="EMAIL" value={site.email} href={`mailto:${site.email}`} />
          <Method label="PHONE" value={site.phone} href={`tel:${site.phone.replace(/\s/g, "")}`} />
          <Magnetic>
            <Link href="/work-with-us#brief" data-cursor="Brief" className="mono group flex items-center justify-between gap-4 rounded-sm border border-accent/50 px-5 py-4 text-sm transition-colors hover:bg-accent hover:text-black">
              <span className="grid gap-1">
                <span className="text-[0.68rem] tracking-[0.22em] opacity-70">BIGGER PROJECT?</span>
                <span className="text-base">Send a full brief</span>
              </span>
              <span aria-hidden className="text-xl transition-transform duration-300 group-hover:translate-x-1">→</span>
            </Link>
          </Magnetic>
          <div className="mt-2 grid grid-cols-3 gap-3">
            {CHANNELS.map((c) => (
              <a
                key={c.label}
                href={c.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${c.label}: ${c.sub}`}
                data-cursor={c.label}
                className="group relative grid justify-items-center gap-3 overflow-hidden rounded-sm border border-line bg-white/[0.03] px-3 py-6 text-center transition-all duration-500 hover:-translate-y-1 hover:border-[var(--c)] hover:shadow-[0_18px_46px_-18px_var(--c)]"
                style={{ "--c": c.color } as React.CSSProperties}
              >
                <span aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100" style={{ background: `radial-gradient(circle at 50% 0%, ${c.color}30, transparent 65%)` }} />
                <span className="relative grid h-14 w-14 place-items-center rounded-full border border-white/15 text-fg/85 transition-all duration-500 group-hover:scale-110 group-hover:border-transparent group-hover:text-white group-hover:shadow-[0_0_28px_var(--c)]" style={{ transition: "background-color .5s, color .5s, transform .5s, box-shadow .5s, border-color .5s" }}>
                  <span aria-hidden className="absolute inset-0 rounded-full opacity-0 transition-opacity duration-500 group-hover:opacity-100" style={{ background: c.color }} />
                  <span className="relative">{ICONS[c.label]}</span>
                </span>
                <span className="relative grid gap-1">
                  <span className="mono text-[0.78rem] tracking-[0.18em] text-fg">{c.label.toUpperCase()}</span>
                  <span className="text-xs normal-case text-mute transition-colors group-hover:text-fg/80">{c.sub}</span>
                </span>
              </a>
            ))}
          </div>
        </div>

        <ContactForm />
      </div>

      <div className="-mx-10 mt-20 overflow-hidden border-y border-line py-4" aria-hidden>
        <div className="marquee display flex w-max whitespace-nowrap text-5xl text-fg/10 md:text-7xl">
          <span>{words}</span>
          <span>{words}</span>
        </div>
      </div>
      </div>
    </section>
  );
}
