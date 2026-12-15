"use client";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { site } from "@/lib/site";
import { goTo, getLenis } from "@/lib/lenis";
import { warpTo, transitionTo } from "@/lib/transition";
import { overlayGate } from "@/lib/overlay";

// Real links with href (so each page can be found), per the website guide. Careers is the main label for work and casting.
const links = [
  { href: "/#worlds", label: "Work", hash: "#worlds" },
  { href: "/#series", label: "Series", hash: "#series" },
  { href: "/about", label: "About" },
  { href: "/careers", label: "Careers & Creative Opportunities" },
  { href: "/learn", label: "Learn & Grow" },
  { href: "/work-with-us", label: "Work With Us" },
  { href: "/#contact", label: "Contact", hash: "#contact" },
];

export default function Navbar() {
  const path = usePathname();
  const home = path === "/";
  return (
    <header className="fixed inset-x-0 top-0 z-50 flex items-start justify-between gap-6 bg-gradient-to-b from-black/75 via-black/35 to-transparent px-6 pb-9 pt-5 md:px-10">
      <Link
        href="/"
        onClick={(e) => {
          if (home) {
            e.preventDefault();
            goTo("#welcome");
          }
        }}
        className="shrink-0 text-left"
        aria-label={`${site.name}, home`}
      >
        <span className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/reel-icon.png" alt="" className="h-9 w-9 object-contain" />
          <span className="block">
            <span className="display block text-lg leading-none tracking-[0.18em]">{site.name}</span>
            <span className="mono mt-1.5 block text-[0.6rem] leading-none tracking-[0.3em] text-accent">{site.slogan}</span>
          </span>
        </span>
      </Link>
      <nav aria-label="Main" className="hidden flex-wrap items-center justify-end gap-x-6 gap-y-1 xl:flex">
        {links.map((l) => (
          <NavLink key={l.href} l={l} home={home} path={path} />
        ))}
      </nav>
      <details className="group relative xl:hidden">
        <summary className="mono cursor-pointer list-none rounded-sm border border-line bg-black/40 px-4 py-2 hover:text-accent [&::-webkit-details-marker]:hidden">Menu</summary>
        <nav aria-label="Main menu" className="absolute right-0 mt-2 grid w-72 gap-1 rounded-sm border border-line bg-bg/95 p-3 backdrop-blur-md">
          {links.map((l) => (
            <NavLink key={l.href} l={l} home={home} path={path} block />
          ))}
        </nav>
      </details>
    </header>
  );
}

/**
 * wait for the home page's section to exist (the new page is still mounting), then put it on screen at once, behind the shutter.
 * The page keeps growing for a moment as its sections measure themselves, so it keeps correcting until the place has held still.
 */
const arrive = (hash: string) =>
  new Promise<void>((res) => {
    const t0 = performance.now();
    let still = 0;
    const look = () => {
      const el = document.querySelector<HTMLElement>(hash);
      const waited = performance.now() - t0;
      if (!el) {
        if (waited > 19000) res();
        else setTimeout(look, 60);
        return;
      }
      if (Math.abs(el.getBoundingClientRect().top) > 4) {
        still = 0;
        const l = getLenis();
        if (l) l.scrollTo(el, { immediate: true, force: true });
        else el.scrollIntoView({ behavior: "instant" as ScrollBehavior });
      } else still++;
      if (still >= 8 || waited > 19000) res();
      else setTimeout(look, 70);
    };
    look();
  });

/** resolves once the new page is on screen (the address has changed and it has had a moment to draw) */
const pageReady = (href: string) =>
  new Promise<void>((res) => {
    const t0 = performance.now();
    const look = () => {
      if (window.location.pathname === href) setTimeout(res, 250);
      else if (performance.now() - t0 > 19000) res();
      else setTimeout(look, 50);
    };
    look();
  });

function NavLink({ l, home, path, block }: { l: (typeof links)[number]; home: boolean; path: string; block?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!l.hash) router.prefetch(l.href);
  }, [router, l.hash, l.href]);
  return (
    <Link
      href={l.href}
      className={`mono transition-colors hover:text-accent ${block ? "block rounded-sm px-3 py-3 hover:bg-white/5" : ""} ${path === l.href ? "text-accent" : ""}`}
      onClick={(e) => {
        if (home && l.hash) {
          e.preventDefault();
          warpTo(l.hash, { x: e.clientX, y: e.clientY, label: l.label });
        } else if (!home && l.hash && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
          // from a content page to a place on the home page: the same shutter as Series, and no logo intro
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
          void transitionTo(
            { x: e.clientX, y: e.clientY, label: l.label, style: "shutter" },
            () => {
              try {
                sessionStorage.setItem("mv-skip-intro", "1");
              } catch {}
              router.push("/");
            },
            { ready: () => arrive(l.hash!), maxWait: 20000 },
          );
        } else if (!l.hash && path !== l.href && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
          // another page (About, Careers...): answer the click at once with the shutter, which covers the wait while the page loads
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
          // the 3D scene behind rests from this moment, so the whole machine is free to load the new page and play the shutter
          const rest = overlayGate.hold();
          void transitionTo(
            { x: e.clientX, y: e.clientY, label: l.label, style: "shutter" },
            () => router.push(l.href),
            { ready: () => pageReady(l.href), maxWait: 20000 },
          ).finally(rest);
        }
      }}
    >
      {l.label}
    </Link>
  );
}
