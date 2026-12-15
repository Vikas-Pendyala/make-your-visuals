"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Matter from "matter-js";
import { RevealLine } from "@/components/ui/Reveal";
import { sound } from "@/lib/sound";

/**
 * A toy box: film things fall into a real physics world. Drag them, throw them, poke them with the cursor.
 * Matter.js runs the simulation; each toy is a DOM element that follows its body (so everything stays crisp).
 */

interface Toy {
  id: string;
  shape: "circle" | "rect";
  /** size in base units (1 = the base size) */
  w: number;
  h: number;
  bounce: number;
  node: (px: { w: number; h: number }) => React.ReactNode;
}

const portrait = (src: string) =>
  function Portrait({ w, h }: { w: number; h: number }) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" draggable={false} style={{ width: w, height: h }} className="rounded-full object-cover ring-[3px] ring-cyan-200/60 shadow-[0_0_34px_rgba(77,225,255,0.35),0_14px_30px_rgba(0,0,0,0.65),inset_0_0_18px_rgba(255,255,255,0.15)]" />
    );
  };

const TOYS: Toy[] = [
  { id: "gaalak", shape: "circle", w: 1.15, h: 1.15, bounce: 0.55, node: (p) => portrait("/characters/gaalak-portrait.webp")(p) },
  { id: "viswa", shape: "circle", w: 1.15, h: 1.15, bounce: 0.55, node: (p) => portrait("/characters/viswa-portrait.webp")(p) },
  { id: "sparky", shape: "circle", w: 1.1, h: 1.1, bounce: 0.7, node: (p) => portrait("/characters/sparky.webp")(p) },
  { id: "zoomie", shape: "circle", w: 1, h: 1, bounce: 0.7, node: (p) => portrait("/characters/zoomie.webp")(p) },
  { id: "belphegor", shape: "circle", w: 1, h: 1, bounce: 0.55, node: (p) => portrait("/characters/belphegor-portrait.webp")(p) },
  { id: "kraken", shape: "circle", w: 1.2, h: 1.2, bounce: 0.5, node: (p) => portrait("/characters/kraken.webp")(p) },
  ...["A", "C", "T", "I", "O", "N"].map<Toy>((ch, i) => ({
    id: `l${i}`,
    shape: "rect",
    w: 0.85,
    h: 1.05,
    bounce: 0.4,
    node: ({ w, h }) => (
      <div style={{ width: w, height: h, fontSize: h * 0.78 }} className="display flex items-center justify-center rounded-[14px] bg-gradient-to-br from-cyan-200 via-cyan-300 to-sky-500 font-bold leading-none text-[#04121a] shadow-[0_7px_0_#0a6a8c,0_16px_26px_rgba(0,0,0,0.55),inset_0_3px_0_rgba(255,255,255,0.7),inset_0_-6px_10px_rgba(0,70,110,0.35)]">
        {ch}
      </div>
    ),
  })),
  {
    id: "reel1",
    shape: "circle",
    w: 1.05,
    h: 1.05,
    bounce: 0.6,
    node: ({ w, h }) => (
      <div style={{ width: w, height: h }} className="flex items-center justify-center rounded-full bg-[#0a1118] ring-2 ring-amber-300/50 shadow-[0_10px_30px_rgba(0,0,0,0.6)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/reel-icon.png" alt="" draggable={false} style={{ width: w * 0.86, height: h * 0.86 }} />
      </div>
    ),
  },
  {
    id: "reel2",
    shape: "circle",
    w: 0.8,
    h: 0.8,
    bounce: 0.6,
    node: ({ w, h }) => (
      <div style={{ width: w, height: h }} className="flex items-center justify-center rounded-full bg-[#0a1118] ring-2 ring-amber-300/50 shadow-[0_10px_30px_rgba(0,0,0,0.6)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/reel-icon.png" alt="" draggable={false} style={{ width: w * 0.86, height: h * 0.86 }} />
      </div>
    ),
  },
  {
    id: "clap",
    shape: "rect",
    w: 1.9,
    h: 1.35,
    bounce: 0.35,
    node: ({ w, h }) => (
      <div style={{ width: w, height: h }} className="overflow-hidden rounded-[10px] bg-[#0d1218] shadow-[0_12px_30px_rgba(0,0,0,0.6)] ring-1 ring-white/20">
        <div style={{ height: h * 0.26, background: "repeating-linear-gradient(115deg,#f4f4f4 0 12px,#101418 12px 24px)" }} />
        <div className="mono flex h-[74%] flex-col justify-center gap-1 px-3 text-[0.7rem] text-white/85">
          <span>PROD. THE VISUAL WORLD</span>
          <span className="text-accent">SCENE 05 · TAKE 1</span>
        </div>
      </div>
    ),
  },
  {
    id: "strip",
    shape: "rect",
    w: 2.7,
    h: 0.78,
    bounce: 0.3,
    node: ({ w, h }) => (
      <div
        style={{ width: w, height: h, background: "linear-gradient(#17120d,#17120d)" }}
        className="relative overflow-hidden rounded-[6px] shadow-[0_10px_24px_rgba(0,0,0,0.6)] ring-1 ring-amber-200/20"
      >
        <div className="absolute inset-x-0 top-[7%] h-[9%]" style={{ background: "repeating-linear-gradient(90deg,transparent 0 6px,#f0d9a8 6px 12px)" }} />
        <div className="absolute inset-x-0 bottom-[7%] h-[9%]" style={{ background: "repeating-linear-gradient(90deg,transparent 0 6px,#f0d9a8 6px 12px)" }} />
        <div className="absolute inset-x-[3%] inset-y-[24%] flex gap-[3%]">
          {["#1f7fa8", "#c4553b", "#0f6f86", "#6a3d8c", "#1f7fa8"].map((c, i) => (
            <span key={i} className="flex-1 rounded-[3px]" style={{ background: `linear-gradient(160deg,${c},#06101a)` }} />
          ))}
        </div>
      </div>
    ),
  },
  {
    id: "play1",
    shape: "circle",
    w: 0.8,
    h: 0.8,
    bounce: 0.7,
    node: ({ w, h }) => (
      <div style={{ width: w, height: h, fontSize: w * 0.4 }} className="flex items-center justify-center rounded-full bg-accent pl-[6%] text-[#04121a] shadow-[0_0_30px_rgba(77,225,255,0.6),0_10px_26px_rgba(0,0,0,0.5)]">
        ▶
      </div>
    ),
  },
  {
    id: "play2",
    shape: "circle",
    w: 0.62,
    h: 0.62,
    bounce: 0.75,
    node: ({ w, h }) => (
      <div style={{ width: w, height: h, fontSize: w * 0.4 }} className="flex items-center justify-center rounded-full bg-warm pl-[6%] text-[#1a0d02] shadow-[0_0_26px_rgba(255,154,60,0.6),0_10px_26px_rgba(0,0,0,0.5)]">
        ▶
      </div>
    ),
  },
];

export default function Playground() {
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLDivElement | null)[]>([]);
  const toys = useMemo(() => TOYS, []);
  const shadows = useRef<(HTMLDivElement | null)[]>([]);
  const fx = useRef<HTMLCanvasElement>(null);
  const cur = useRef<HTMLDivElement>(null);
  const api = useRef<{ shake: () => void; zero: () => boolean; reset: () => void }>({ shake: () => {}, zero: () => false, reset: () => {} });
  const [zeroG, setZeroG] = useState(false);

  useEffect(() => {
    const host = box.current;
    if (!host) return;
    const { Engine, Bodies, Body, Composite, Constraint, Query, Events } = Matter;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = host.clientWidth;
    let H = host.clientHeight;
    const base = () => Math.max(54, Math.min(W / 13, 104));

    const engine = Engine.create({ gravity: { x: 0, y: 1.1, scale: 0.0011 } });
    const world = engine.world;
    const T = 200; // wall thickness
    const FLOOR = 64; // the Contact section overlaps the bottom edge, so the floor sits above it
    const walls = [
      Bodies.rectangle(W / 2, H - FLOOR + T / 2, W + T * 2, T, { isStatic: true }),
      Bodies.rectangle(-T / 2, H / 2 - 400, T, H + 1400, { isStatic: true }),
      Bodies.rectangle(W + T / 2, H / 2 - 400, T, H + 1400, { isStatic: true }),
    ];
    Composite.add(world, walls);

    const sizes: { w: number; h: number }[] = [];
    const bodies = toys.map((t, i) => {
      const u = base();
      const w = t.w * u;
      const h = t.h * u;
      sizes.push({ w, h });
      const x = W * (0.12 + ((i * 0.37) % 0.76));
      const y = -80 - i * 150;
      const opts = { restitution: t.bounce, friction: 0.35, frictionAir: 0.012, density: 0.0016 };
      const b = t.shape === "circle" ? Bodies.circle(x, y, w / 2, opts) : Bodies.rectangle(x, y, w, h, { ...opts, chamfer: { radius: 8 } });
      Body.setAngle(b, (i * 0.9) % 6.28);
      Body.setAngularVelocity(b, ((i % 5) - 2) * 0.03);
      return b;
    });
    Composite.add(world, bodies);

    const paint = () => {
      bodies.forEach((b, i) => {
        const el = els.current[i];
        if (el) el.style.transform = `translate3d(${b.position.x - sizes[i].w / 2}px, ${b.position.y - sizes[i].h / 2}px, 0) rotate(${b.angle}rad)`;
        const sh = shadows.current[i];
        if (sh) {
          const air = Math.max(0, H - FLOOR - b.position.y - Math.max(sizes[i].w, sizes[i].h) / 2);
          const k = Math.max(0, 1 - air / 420);
          const wd = sizes[i].w * (0.9 + k * 0.5);
          sh.style.transform = `translate3d(${b.position.x - wd / 2}px, ${H - FLOOR - 8}px, 0)`;
          sh.style.width = `${wd}px`;
          sh.style.opacity = String(k * 0.75);
        }
      });
    };

    // ---- sparks: knocks throw little cyan and amber embers
    const cv = fx.current;
    const cx2 = cv?.getContext("2d") ?? null;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const fit = () => {
      if (!cv) return;
      cv.width = W * dpr;
      cv.height = H * dpr;
    };
    fit();
    const sparks: { x: number; y: number; vx: number; vy: number; life: number; hue: number }[] = [];
    const burst = (x: number, y: number, n: number) => {
      for (let k = 0; k < n && sparks.length < 160; k++) {
        const a = Math.random() * Math.PI * 2;
        const v = 1.5 + Math.random() * 4.5;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, life: 1, hue: Math.random() < 0.7 ? 190 : 32 });
      }
    };
    const drawSparks = () => {
      if (!cx2 || !cv) return;
      cx2.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx2.clearRect(0, 0, W, H);
      cx2.globalCompositeOperation = "lighter";
      for (let k = sparks.length - 1; k >= 0; k--) {
        const q = sparks[k];
        q.x += q.vx;
        q.y += q.vy;
        q.vy += 0.16;
        q.life -= 0.026;
        if (q.life <= 0) {
          sparks.splice(k, 1);
          continue;
        }
        cx2.fillStyle = `hsla(${q.hue},100%,70%,${q.life})`;
        cx2.beginPath();
        cx2.arc(q.x, q.y, 1.2 + q.life * 2.2, 0, 6.283);
        cx2.fill();
      }
    };

    // ---- the buttons: shake, zero-g, drop again
    let zero = false;
    const ceil = Bodies.rectangle(W / 2, -T / 2, W + T * 2, T, { isStatic: true });
    api.current.shake = () => {
      sound.zap();
      bodies.forEach((b) => Body.setVelocity(b, { x: (Math.random() - 0.5) * 18, y: -10 - Math.random() * 14 }));
    };
    api.current.zero = () => {
      zero = !zero;
      if (zero) {
        Composite.add(world, ceil);
        Body.setPosition(ceil, { x: W / 2, y: -T / 2 });
        engine.gravity.y = 0;
        bodies.forEach((b) => Body.setVelocity(b, { x: (Math.random() - 0.5) * 6, y: -3 - Math.random() * 5 }));
      } else {
        Composite.remove(world, ceil);
        engine.gravity.y = 1.1;
      }
      sound.whoosh();
      return zero;
    };
    api.current.reset = () => {
      if (zero) {
        Composite.remove(world, ceil);
        engine.gravity.y = 1.1;
        zero = false;
        setZeroG(false);
      }
      bodies.forEach((b, i) => {
        Body.setPosition(b, { x: W * (0.12 + ((i * 0.37) % 0.76)), y: -80 - i * 110 });
        Body.setVelocity(b, { x: 0, y: 0 });
        Body.setAngularVelocity(b, ((i % 5) - 2) * 0.03);
      });
      sound.whoosh();
    };

    // ---- sound: a soft tick for decent knocks
    let lastTick = 0;
    Events.on(engine, "collisionStart", (ev) => {
      const now = performance.now();
      for (const p of ev.pairs) {
        const v = Math.hypot(p.bodyA.velocity.x - p.bodyB.velocity.x, p.bodyA.velocity.y - p.bodyB.velocity.y);
        if (v > 3.5) {
          const sp = p.collision.supports[0];
          if (sp) burst(sp.x, sp.y, Math.min(14, Math.round(v * 1.2)));
        }
        if (v > 6 && now - lastTick > 70) {
          lastTick = now;
          sound.step();
        }
      }
    });

    // ---- the pointer: grab, throw, and poke
    let drag: { c: Matter.Constraint; id: number } | null = null;
    const pt = { x: -999, y: -999, vx: 0, vy: 0, t: 0 };
    const local = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return; // touch keeps scrolling the page
      const p = local(e);
      const hit = Query.point(bodies, p)[0];
      if (!hit) return;
      host.setPointerCapture(e.pointerId);
      const c = Constraint.create({ pointA: p, bodyB: hit, pointB: { x: p.x - hit.position.x, y: p.y - hit.position.y }, stiffness: 0.18, damping: 0.12, length: 0 });
      Composite.add(world, c);
      drag = { c, id: e.pointerId };
      host.style.cursor = "grabbing";
      sound.step();
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      const now = performance.now();
      const dt = Math.max(now - pt.t, 8);
      pt.vx = (p.x - pt.x) / dt;
      pt.vy = (p.y - pt.y) / dt;
      pt.x = p.x;
      pt.y = p.y;
      pt.t = now;
      if (cur.current) cur.current.style.transform = `translate3d(${p.x - 65}px, ${p.y - 65}px, 0)`;
      if (drag) {
        drag.c.pointA = p;
        return;
      }
      host.style.cursor = Query.point(bodies, p).length ? "grab" : "default";
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      Composite.remove(world, drag.c);
      drag = null;
      host.style.cursor = "default";
    };
    const onLeave = () => {
      pt.x = pt.y = -999;
      if (cur.current) cur.current.style.transform = "translate3d(-999px,-999px,0)";
    };
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);
    host.addEventListener("pointerleave", onLeave);

    // ---- the loop (only while the section is on screen)
    let raf = 0;
    let last = 0;
    let visible = false;
    const tick = (now: number) => {
      const dt = Math.min(now - (last || now), 33);
      last = now;
      // poking: the cursor shoves nearby toys in the direction it is moving
      if (!drag && now - pt.t < 120) {
        const sp = Math.hypot(pt.vx, pt.vy);
        if (sp > 0.15) {
          for (const b of bodies) {
            const dx = b.position.x - pt.x;
            const dy = b.position.y - pt.y;
            const d = Math.hypot(dx, dy);
            if (d < 130 && d > 1) {
              const f = (1 - d / 130) * Math.min(sp, 3) * 0.0009 * b.mass;
              Body.applyForce(b, b.position, { x: (dx / d) * f + pt.vx * f * 0.6, y: (dy / d) * f + pt.vy * f * 0.6 });
            }
          }
        }
      }
      Engine.update(engine, dt);
      paint();
      drawSparks();
      raf = visible ? requestAnimationFrame(tick) : 0;
    };
    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible && !raf && !reduce) {
          last = 0;
          raf = requestAnimationFrame(tick);
        }
      },
      { threshold: 0.12 },
    );
    io.observe(host);

    if (reduce) {
      // no motion: let everything settle at once and show the pile
      for (let k = 0; k < 600; k++) Engine.update(engine, 16);
      paint();
    } else paint();

    const ro = new ResizeObserver(() => {
      W = host.clientWidth;
      H = host.clientHeight;
      fit();
      Body.setPosition(walls[0], { x: W / 2, y: H - FLOOR + T / 2 });
      Body.setPosition(walls[1], { x: -T / 2, y: H / 2 - 400 });
      Body.setPosition(walls[2], { x: W + T / 2, y: H / 2 - 400 });
    });
    ro.observe(host);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      host.removeEventListener("pointerleave", onLeave);
      Events.off(engine, "collisionStart");
      Composite.clear(world, false);
      Engine.clear(engine);
    };
  }, [toys]);

  // toy sizes for first paint (the physics keeps them in sync with the same base unit)
  const [unit, setUnit] = useState(80);
  useEffect(() => setUnit(Math.max(54, Math.min((box.current?.clientWidth ?? window.innerWidth) / 13, 104))), []);

  return (
    <section id="play" className="relative -mt-10 overflow-hidden rounded-t-[40px] bg-bg shadow-[0_-28px_80px_rgba(0,0,0,0.7)] ring-1 ring-inset ring-white/[0.06]">
      <div ref={box} data-cursor="Grab" className="relative h-[92vh] min-h-[600px] w-full select-none overflow-hidden" style={{ touchAction: "pan-y" }}>
        {/* the stage: a deep blue-black room with a spotlight from above and a glowing floor */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_62%_0%,rgba(77,225,255,0.2),transparent_65%),radial-gradient(ellipse_50%_40%_at_8%_10%,rgba(255,154,60,0.14),transparent_60%),linear-gradient(#070d14,#05080d)]" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.09] [mask-image:linear-gradient(to_bottom,transparent,#000_70%)]" style={{ backgroundImage: "linear-gradient(rgba(120,220,255,0.6) 1px,transparent 1px),linear-gradient(90deg,rgba(120,220,255,0.6) 1px,transparent 1px)", backgroundSize: "72px 72px" }} />
        <div className="pointer-events-none absolute left-[46%] top-0 h-full w-[34%] -skew-x-12 bg-gradient-to-b from-cyan-200/[0.09] via-cyan-200/[0.02] to-transparent blur-2xl" />
        <div className="pointer-events-none absolute inset-x-0 bottom-16 h-28 bg-gradient-to-t from-cyan-300/[0.16] to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-16 h-px bg-gradient-to-r from-transparent via-cyan-200/80 to-transparent shadow-[0_0_28px_6px_rgba(77,225,255,0.45)]" />

        <div className="pointer-events-none absolute left-6 top-24 z-10 md:left-10 md:top-28">
          <p className="mono mb-3 text-accent">( 06 ) Play</p>
          <h2 className="text-[13vw] leading-[0.88] md:text-7xl">
            <RevealLine>Don&apos;t just look.</RevealLine>
            <RevealLine delay={0.1}>
              <span className="glow text-accent">Play with it.</span>
            </RevealLine>
          </h2>
          <p className="mono mt-4 text-mute">Drag · throw · poke</p>
        </div>

        <div className="absolute right-6 top-24 z-20 flex gap-2 md:right-10 md:top-28">
          {[
            { k: "shake", label: "Shake", on: false, fn: () => api.current.shake() },
            { k: "zero", label: zeroG ? "Gravity on" : "Zero-G", on: zeroG, fn: () => setZeroG(api.current.zero()) },
            { k: "reset", label: "Drop again", on: false, fn: () => api.current.reset() },
          ].map((b) => (
            <button
              key={b.k}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={b.fn}
              className={`mono rounded-full border px-4 py-2 text-[0.68rem] tracking-widest transition hover:-translate-y-0.5 hover:border-cyan-200 hover:text-white ${b.on ? "border-cyan-200 bg-cyan-300/20 text-white shadow-[0_0_22px_rgba(77,225,255,0.45)]" : "border-white/20 bg-white/[0.06] text-white/75"}`}
            >
              {b.label}
            </button>
          ))}
        </div>

        {/* floor shadows, then toys, then sparks and the cursor's field */}
        {toys.map((t, i) => (
          <div
            key={`s${t.id}`}
            ref={(el) => {
              shadows.current[i] = el;
            }}
            className="pointer-events-none absolute left-0 top-0 h-3 rounded-[50%] bg-black/80 opacity-0 blur-[6px]"
          />
        ))}

        {toys.map((t, i) => {
          const w = t.w * unit;
          const h = t.h * unit;
          return (
            <div
              key={t.id}
              ref={(el) => {
                els.current[i] = el;
              }}
              className="pointer-events-none absolute left-0 top-0 will-change-transform"
              style={{ width: w, height: h, transform: "translate3d(0,-300px,0)" }}
            >
              {t.node({ w, h })}
            </div>
          );
        })}
        <canvas ref={fx} className="pointer-events-none absolute inset-0 h-full w-full" />
        <div ref={cur} className="pointer-events-none absolute left-0 top-0 h-[130px] w-[130px] rounded-full border border-cyan-200/30 bg-[radial-gradient(circle,rgba(77,225,255,0.14),transparent_68%)]" style={{ transform: "translate3d(-999px,-999px,0)" }} />
      </div>
    </section>
  );
}
