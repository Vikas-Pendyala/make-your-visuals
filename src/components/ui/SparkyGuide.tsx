"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { introGate } from "@/lib/intro";
import { goTo } from "@/lib/lenis";
import { seriesStage } from "@/lib/seriesStage";
import { sound } from "@/lib/sound";
import { useCapabilities } from "@/hooks/useCapabilities";
import { useOverlayOpen } from "@/lib/overlay";

/**
 * Mr. Sparky, the site's guide, played from the client's own animation clips (animated WebP with transparency):
 *  run-r / run-l  he runs in when the site opens, and runs along beside you as you scroll (facing the way you scroll)
 *  zap            his power-up: after the entrance and whenever you click him
 *  talk           the pointing, explaining loop he returns to while he speaks
 *  peek           peek-a-boo, when you leave him alone for a while
 *  shock          the "oops" with the live wire, now and then
 * This component is the director: it picks the clip, moves him, and decides what he says and where he sends you.
 */

type Clip = "run-r" | "run-l" | "zap" | "talk" | "peek" | "shock";
const CLIPS: Clip[] = ["run-r", "run-l", "zap", "talk", "peek", "shock"];
const LENGTH: Record<Clip, number> = { "run-r": 1560, "run-l": 880, zap: 4000, talk: 6200, peek: 8400, shock: 6550 };

const STOPS = ["welcome", "worlds", "series", "cast", "about", "casting", "contact"] as const;
type Stop = (typeof STOPS)[number];

const LINES: Record<Stop, string> = {
  welcome: "Hey! I'm Sparky. Scroll down and I'll show you around.",
  worlds: "Six worlds in here. Pick one, any one!",
  series: "This is Vizag. Five episodes, five places. Keep scrolling, I'll fly you in.",
  cast: "These are my friends. Careful around the Demon!",
  about: "Stories begin with imagination. This is who we are.",
  casting: "Looking for your place in a film? Share your profile!",
  contact: "Say hello. I'll make sure the message arrives. Fast.",
};
const EPISODE_LINES = [
  "Episode 1. Beach Road at night, where the story begins.",
  "Episode 2. The junction. The city starts to change.",
  "Episode 3. The harbour. Something is stirring in the water...",
  "Episode 4. The Kraken Turtle surfaces. Run!",
  "Episode 5. The storm breaks over Kailasagiri.",
];

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export default function SparkyGuide() {
  const caps = useCapabilities();
  const overlay = useOverlayOpen();
  const revealed = useSyncExternalStore(introGate.subscribe, introGate.getRevealed, () => false);
  const [clip, setClip] = useState<Clip>("run-r");
  const [stop, setStop] = useState<Stop>("welcome");
  const [ep, setEp] = useState(-1);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);

  const mover = useRef<HTMLDivElement>(null);
  const [anchorSay, setAnchorSay] = useState("");
  const [flip, setFlip] = useState(false);
  const S = useRef({
    clip: "run-r" as Clip,
    since: 0,
    phase: "enter" as "enter" | "live",
    t0: 0,
    vel: 0,
    lastY: 0,
    x: -260,
    y: 0,
    idleAt: 0,
    lastPeek: 0,
    spoke: false,
    zapUntil: 0,
    anchor: null as HTMLElement | null,
    last: 0,
  });

  const use2d = caps.ready && !caps.reduced;

  const play = useCallback((c: Clip) => {
    const s = S.current;
    if (s.clip === c) return;
    s.clip = c;
    s.since = performance.now();
    setClip(c);
  }, []);

  // warm the browser cache so every clip starts instantly
  useEffect(() => {
    if (!revealed || !use2d) return;
    const t = setTimeout(() => CLIPS.forEach((c) => Object.assign(new Image(), { src: `/sparky/${c}.webp` })), 600);
    return () => clearTimeout(t);
  }, [revealed, use2d]);

  // the director: Sparky does not live in a corner. He goes to wherever the content is, stands beside it and gestures at it.
  useEffect(() => {
    if (!revealed || !use2d) return;
    const s = S.current;
    const now0 = performance.now();
    s.t0 = now0;
    s.last = now0;
    s.lastY = window.scrollY;
    s.idleAt = now0;
    s.y = window.innerHeight;
    let raf = 0;
    let n = 0;
    let anchors: HTMLElement[] = [];
    const size = () => (window.innerWidth < 768 ? { w: 120, h: 128 } : { w: 160, h: 170 });
    const home = () => {
      const { h } = size();
      return { x: window.innerWidth < 768 ? 6 : 18, y: window.innerHeight - h - 10 };
    };
    const pick = () => {
      const { h } = size();
      const vh = window.innerHeight;
      let best: HTMLElement | null = null;
      let bestScore = 1e9;
      for (const el of anchors) {
        const r = el.getBoundingClientRect();
        if (r.top < h * 0.55 || r.top > vh + h * 0.2) continue; // his whole body should be on screen
        if (r.width === 0 && r.height === 0 && getComputedStyle(el).display === "none") continue;
        if (el.offsetParent === null && getComputedStyle(el).position !== "fixed") continue;
        const score = Math.abs(r.top - vh * 0.7) - (el === s.anchor ? 140 : 0); // stay with the current stop unless another is clearly better
        if (score < bestScore) {
          bestScore = score;
          best = el;
        }
      }
      return best;
    };
    const tick = (now: number) => {
      const dt = Math.min((now - s.last) / 1000, 0.05);
      s.last = now;
      const y = window.scrollY;
      s.vel += (clamp((y - s.lastY) / 60, -1, 1) - s.vel) * 0.14;
      s.lastY = y;
      const scrolling = Math.abs(s.vel) > 0.1;
      if (scrolling) {
        s.idleAt = now;
        if (s.phase === "live" && Math.abs(s.vel) > 0.3) setOpen(false); // never talk over the page while it is moving
      }
      const { w, h } = size();

      if (n++ % 6 === 0) {
        anchors = Array.from(document.querySelectorAll<HTMLElement>("[data-sparky]"));
        const next = pick();
        if (next !== s.anchor) {
          s.anchor = next;
          setAnchorSay(next?.dataset.say ?? "");
          if (s.phase === "live") {
            s.spoke = true;
            setOpen(true);
          }
        }
        let cur: Stop = "welcome";
        for (const id of STOPS) {
          const el = document.getElementById(id);
          if (el && el.getBoundingClientRect().top < window.innerHeight * 0.5) cur = id;
        }
        setStop((p) => (p === cur ? p : cur));
        const e = cur === "series" ? seriesStage.sel : -1;
        setEp((p) => (p === e ? p : e));
        setHidden(cur === "series" && window.innerWidth < 768);
      }

      // where he wants to be: standing on his anchor, or at home bottom-left
      let tx: number;
      let ty: number;
      if (s.phase === "enter" || !s.anchor) {
        const hm = home();
        tx = hm.x;
        ty = hm.y;
      } else {
        const r = s.anchor.getBoundingClientRect();
        tx = r.left - w / 2;
        ty = r.top - h + 8;
      }

      if (s.phase === "enter") {
        // run in from off-screen, then power up
        const k = clamp((now - s.t0) / 1700, 0, 1);
        s.x = -260 + (tx + 260) * (1 - Math.pow(1 - k, 2.4));
        s.y = ty;
        if (k < 1) play("run-r");
        else if (now - s.t0 < 1700 + 3300) {
          if (s.clip !== "zap") {
            play("zap");
            sound.zap();
          }
        } else {
          s.phase = "live";
          s.spoke = true;
          setOpen(true);
          play("talk");
        }
      } else {
        const dx = tx - s.x;
        const dy = ty - s.y;
        const dist = Math.hypot(dx, dy);
        // long way to go: run there (fast glide). Close: stay glued to the anchor as the page scrolls.
        const rate = dist > 160 ? 3.4 : 16;
        const kf = 1 - Math.exp(-dt * rate);
        s.x += dx * kf;
        s.y += dy * kf;
        if (now > s.zapUntil) {
          if (dist > 130) play(dx >= 0 ? "run-r" : "run-l");
          else if (s.clip === "run-r" || s.clip === "run-l") play(((s.anchor?.dataset.sparky as Clip) || "talk") as Clip);
          else if (s.clip === "zap" || now - s.since > LENGTH[s.clip]) {
            const idle = now - s.idleAt;
            if (idle > 14000 && now - s.lastPeek > 20000) {
              s.lastPeek = now;
              play(Math.random() < 0.5 ? "peek" : "shock");
            } else play(((s.anchor?.dataset.sparky as Clip) || "talk") as Clip);
          }
        }
      }

      if (mover.current) mover.current.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`;
      const fl = s.x > window.innerWidth * 0.55;
      setFlip((p) => (p === fl ? p : fl));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [revealed, use2d, play]);

  // something new to say: the bubble re-opens, Sparky goes back to explaining, and it closes by itself after a while
  useEffect(() => {
    const s = S.current;
    if (!s.spoke) return;
    setOpen(true);
    if (s.clip !== "zap") play("talk");
    const t = setTimeout(() => setOpen(false), 5500);
    return () => clearTimeout(t);
  }, [stop, ep, anchorSay, play]);

  const line = stop === "series" && ep >= 0 ? EPISODE_LINES[ep] : anchorSay || LINES[stop];

  const next = useCallback(() => {
    const s = S.current;
    s.zapUntil = performance.now() + 3200;
    s.since = 0;
    play("zap");
    sound.zap();
    if (stop === "series") {
      if (ep < 4 && seriesStage.go) seriesStage.go(ep + 1);
      else goTo("#cast");
      return;
    }
    const i = STOPS.indexOf(stop);
    goTo(`#${STOPS[Math.min(i + 1, STOPS.length - 1)]}`);
  }, [stop, ep, play]);

  if (!revealed || !use2d || hidden || overlay) return null;
  return (
    <div className="pointer-events-none fixed left-0 top-0 z-[45]" aria-label="Mr. Sparky, your guide">
      <div ref={mover} className="relative will-change-transform" style={{ transform: "translate3d(-260px,0,0)" }}>
        {/* soft light + shadow under him */}
        <span className="absolute -bottom-1 left-1/2 h-5 w-24 -translate-x-1/2 rounded-full bg-black/45 blur-md md:w-32" />
        <button
          onClick={next}
          aria-label="Mr. Sparky: click to go to the next stop"
          className="pointer-events-auto relative block h-[128px] w-[120px] md:h-[170px] md:w-[160px]"
        >
          {/* a fresh element per clip, so each animation starts from its first frame */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={`${clip}-${S.current.since}`}
            src={`/sparky/${clip}.webp`}
            alt=""
            draggable={false}
            className="h-full w-full object-contain object-bottom drop-shadow-[0_12px_18px_rgba(0,0,0,0.55)]"
          />
        </button>
      </div>
    </div>
  );
}
