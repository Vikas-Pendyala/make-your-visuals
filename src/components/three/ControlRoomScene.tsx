"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Line, PerformanceMonitor, Sparkles } from "@react-three/drei";
import { introGate } from "@/lib/intro";
import { sound } from "@/lib/sound";
import { buildHeights } from "@/lib/heightmap";
import { seriesStage, stepSeries } from "@/lib/seriesStage";
import { episodes } from "@/lib/world";

/**
 * The hero world: Bhargav's control room, as a real perspective scene built from the client's artwork.
 *  - the room is a depth-warped surface (floor, ceiling and walls recede) so the camera can travel into it;
 *  - Gaalak, Viswa and Mr. Sparky are separate cut-outs at their own depths, so they parallax and then pass out of frame;
 *  - the Vizag night skyline sits far behind the window; the camera finishes the journey at that window.
 * Scroll drives the journey; the pointer adds parallax; lights pulse and the city twinkles.
 *
 * The journey does not end at the window. The same night map of Vizag is lifted into a 3D terrain, and when the
 * "Our Series" section scrolls in the camera flies out through the window over the city, where the five episodes
 * are pinned as light beams. Choosing an episode (see lib/seriesStage.ts) sends the camera there.
 */

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const FOV = 55;
const ROOM_ASPECT = 1942 / 809; // the control-room artwork

function camPath(progress: number, portrait: boolean) {
  const p = clamp(progress, 0, 2);
  const t = Math.min(p, 1);
  const q = Math.max(0, p - 1);
  void portrait;
  const start = [0, 0, 0];
  const end = [150, 95, -1100]; // the AI-upscaled picture can take a closer window
  return {
    x: mix(start[0], end[0], t) + Math.sin(t * Math.PI) * -40 + q * 160,
    y: mix(start[1], end[1], t) + q * 70,
    z: mix(start[2], end[2], t) - q * 750,
    yaw: Math.sin(t * Math.PI) * 0.018,
  };
}

/** The room: a grid whose floor / ceiling / side walls are pushed back in depth. */
function roomGeometry(portrait: boolean) {
  void portrait;
  const a = ROOM_ASPECT;
  const startZ = 0;
  const d = 1800 + startZ;
  const h = 2 * d * Math.tan((FOV * Math.PI) / 360);
  const w = h * a;
  const nx = 56;
  const ny = 36;
  const pos: number[] = [];
  const uv: number[] = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      const v = j / ny;
      const floor = clamp((v - 0.6) / 0.4);
      const ceiling = clamp((0.26 - v) / 0.26);
      const left = clamp((0.12 - u) / 0.12);
      const right = clamp((u - 0.88) / 0.12);
      const depth = 1800 - Math.max(floor * 1420, ceiling * 850, left * 850, right * 850);
      const scale = (depth + startZ) / d;
      pos.push((u - 0.5) * w * scale, (0.5 - v) * h * scale, -depth);
      uv.push(u, 1 - v);
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i;
      idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** A quad that shows only a rectangle [u0,v0,u1,v1] of a texture (v measured from the top). */
function quadGeometry(w: number, h: number, [u0, v0, u1, v1]: number[]) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  uv.setXY(0, u0, 1 - v0);
  uv.setXY(1, u1, 1 - v0);
  uv.setXY(2, u0, 1 - v1);
  uv.setXY(3, u1, 1 - v1);
  return g;
}

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// Raw sRGB texels pass straight through, so the artwork looks exactly as painted.
const ROOM_FRAG = `
precision highp float;
varying vec2 vUv; uniform sampler2D uMap; uniform float uTime;
uniform sampler2D uPlate; uniform sampler2D uMask; uniform float uUsePlate;
uniform vec2 uPtr; uniform float uPtrK; uniform vec2 uClick; uniform float uClickT;
void main(){
  // (a click no longer touches the picture: the camera-focus mark is drawn by the page, see ui/FocusReticle)
  vec4 c = texture2D(uMap, vUv);
  if (c.a < 0.02) discard;
  // The room is a locked-off shot: everything that never moves (ceiling, walls, floor, props) comes from one clean,
  // AI-enlarged still; the video only shows through where something actually moves (characters, screens, reflections).
  if (uUsePlate > 0.5) {
    vec3 plate = texture2D(uPlate, vUv).rgb;
    float live = texture2D(uMask, vUv).r;
    c.rgb = mix(plate, c.rgb, live);
  }
  // --- the cursor in the room: a pool of cyan light, with ripples spreading from it
  vec2 dp = (vUv - uPtr) * vec2(2.4, 1.0);
  float pd = length(dp);
  float pl0 = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  float pool = exp(-pd * pd * 45.0) * uPtrK;
  float rip = 0.0;
  c.rgb += vec3(0.05, 0.28, 0.4) * (pool * (0.25 + 0.5 * pl0));
  // (no added light on click: it only bends the picture, so nothing flashes at the eyes)
  vec2 tc = (vUv - vec2(0.463, 0.585)) * vec2(2.4, 1.0);
  float tflash = smoothstep(0.0, 0.5, uClickT) * (1.0 - smoothstep(0.5, 1.8, uClickT)) * step(uClickT, 2.0) * exp(-dot(tc, tc) * 22.0);
  // holographic table: rings travelling outward from its centre
  vec2 tp = (vUv - vec2(0.463, 0.585)) / vec2(0.23, 0.07);
  float td = length(tp);
  float tmask = smoothstep(1.15, 0.2, td);
  float ring = pow(0.5 + 0.5 * sin(td * 18.0 - uTime * 2.4), 6.0) * tmask;
  float tlum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  c.rgb += vec3(0.05, 0.40, 0.55) * ring * (0.10 + 0.5 * smoothstep(0.2, 0.7, tlum)) * 0.9;
  float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  float cyan = smoothstep(0.02, 0.28, c.b - c.r) * smoothstep(0.28, 0.65, lum);
  float amber = smoothstep(0.10, 0.40, c.r - c.b) * smoothstep(0.50, 0.90, lum);
  float pulse = 0.5 + 0.5 * sin(uTime * 1.5 + vUv.x * 9.0 + vUv.y * 5.0);
  float flick = 0.5 + 0.5 * sin(uTime * 5.0 + vUv.x * 43.0) * sin(uTime * 2.3 + vUv.y * 17.0);
  vec3 rgb = c.rgb * (1.0 + cyan * (0.10 + 0.22 * pulse) + amber * 0.10 * flick);
  gl_FragColor = vec4(rgb, 1.0);
}`;

const CITY_FRAG = `
precision highp float;
varying vec2 vUv; uniform sampler2D uMap; uniform float uTime; uniform float uTwinkle; uniform vec2 uTexel;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec4 c = texture2D(uMap, vUv);
  vec3 bl = (texture2D(uMap, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(uMap, vUv - vec2(uTexel.x, 0.0)).rgb + texture2D(uMap, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(uMap, vUv - vec2(0.0, uTexel.y)).rgb) * 0.25;
  c.rgb = clamp(c.rgb + (c.rgb - bl) * 0.7, 0.0, 1.0);       // light sharpening keeps the close views crisp
  float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  float lit = smoothstep(0.5, 0.9, lum);
  float n = hash(floor(vUv * vec2(520.0, 300.0)));
  float blink = 0.5 + 0.5 * sin(uTime * (0.8 + n * 3.0) + n * 60.0);
  float boost = lit * step(0.5, n) * blink * 0.6 * uTwinkle;
  // slow shimmer on the water (lower half)
  float water = smoothstep(0.55, 0.9, vUv.y) * 0.04 * sin(uTime * 1.1 + vUv.x * 90.0 + vUv.y * 30.0);
  gl_FragColor = vec4(c.rgb * (1.0 + boost + water), 1.0);
}`;

const SPRITE_FRAG = `
precision highp float;
varying vec2 vUv; uniform sampler2D uMap; uniform float uOpacity; uniform float uTime;
uniform vec4 uRect;     // atlas rectangle: minU, minV, maxU, maxV
uniform vec4 uFeather;  // fractions of the rectangle: left, right, bottom, top
void main(){
  vec4 c = texture2D(uMap, vUv);
  vec2 f = (vUv - uRect.xy) / (uRect.zw - uRect.xy);
  float edge = smoothstep(0.0, max(uFeather.x, 0.0001), f.x) * smoothstep(0.0, max(uFeather.y, 0.0001), 1.0 - f.x)
             * smoothstep(0.0, max(uFeather.z, 0.0001), f.y) * smoothstep(0.0, max(uFeather.w, 0.0001), 1.0 - f.y);
  float a = c.a * edge * uOpacity;
  if (a < 0.004) discard;
  // sit the cut-out in the room's light: faint cyan pulse from the table, a touch darker toward the feet
  float pulse = 0.5 + 0.5 * sin(uTime * 1.5 + f.x * 3.0);
  vec3 rgb = c.rgb * (0.94 + 0.08 * pulse) + vec3(0.0, 0.035, 0.06) * pulse * (1.0 - f.y);
  gl_FragColor = vec4(rgb, a);
}`;

// Soft drifting atmosphere (additive): fills the air between room and characters with depth.
const HAZE_FRAG = `
precision highp float;
varying vec2 vUv; uniform float uTime; uniform vec3 uTint; uniform float uAmount;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main(){
  vec2 p = vUv * vec2(3.0, 1.6);
  float n = fbm(p + vec2(uTime * 0.025, uTime * 0.008)) * fbm(p * 1.7 - vec2(uTime * 0.018, 0.0));
  float band = smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
  float a = smoothstep(0.05, 0.45, n) * band * uAmount;
  gl_FragColor = vec4(uTint * a, a);
}`;

interface Sprite {
  feather: number[]; // left, right, bottom, top (fractions of the cut-out)
  name: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  uv: number[];
  phase: number;
}

const SPRITES: Record<"land" | "port", Sprite[]> = { land: [], port: [] };

function useTex(url: string) {
  const t = useLoader(THREE.TextureLoader, url);
  useMemo(() => {
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 8;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
  }, [t]);
  return t;
}

// ------------------------------------------------------------------ the city map (the window view, in 3D)
const CITY = { cx: -700, cy: 250, cz: -6000, w: 13500, h: 7600 };
const CROP = [0.04, 0.03, 0.96, 0.94]; // the part of window.webp the city plane shows
const RELIEF = 650;
/** Where each episode sits on the night map (u from the left, v from the top of window.webp). Illustrative story locations. */
const PIN_UV: [number, number][] = [
  [0.74, 0.62], // 01 RK Beach
  [0.82, 0.42], // 02 Jagadamba junction
  [0.38, 0.18], // 03 the port, under the cranes
  [0.82, 0.25], // 04 the stadium, north of the city
  [0.66, 0.17], // 05 the hill headland
];
const PIN_AZ = [0.5, -0.45, 0.35, -0.55, 0.45];

/** shared, updated once per frame by World, read by the beacons */
const live = { sq: 0 };

const RING_FRAG = `precision highp float; varying vec2 vUv; uniform vec3 uColor; uniform float uTime; uniform float uStrength;
void main(){
  vec2 p = vUv - 0.5; float d = length(p) * 2.0;
  float core = smoothstep(0.30, 0.0, d);
  float ring = smoothstep(0.06, 0.0, abs(d - 0.62));
  float pulse = smoothstep(0.05, 0.0, abs(d - fract(uTime * 0.5))) * (1.0 - fract(uTime * 0.5));
  float a = (core * 0.8 + ring * 0.9 + pulse * 0.7) * uStrength * smoothstep(1.0, 0.85, d);
  gl_FragColor = vec4(uColor * a, a);
}`;
const BEAM_VERT = `varying float vY; void main(){ vY = (position.y + 650.0) / 1300.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BEAM_FRAG = `precision highp float; varying float vY; uniform vec3 uColor; uniform float uStrength;
void main(){ float t = clamp(vY, 0.0, 1.0); float a = pow(1.0 - t, 1.5) * uStrength; gl_FragColor = vec4(uColor * a, a); }`;

interface CityPin {
  p: THREE.Vector3;
  color: THREE.Color;
}

function CityBeacon({ pin, i }: { pin: CityPin; i: number }) {
  const ring = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: pin.color }, uTime: { value: 0 }, uStrength: { value: 0.6 } },
        vertexShader: VERT,
        fragmentShader: RING_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [pin],
  );
  const beam = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: pin.color }, uStrength: { value: 0.5 } },
        vertexShader: BEAM_VERT,
        fragmentShader: BEAM_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [pin],
  );
  useEffect(
    () => () => {
      ring.dispose();
      beam.dispose();
    },
    [ring, beam],
  );
  const g = useRef<THREE.Group>(null);
  const k = useRef(0);
  useFrame((st, dt) => {
    const grp = g.current;
    if (!grp) return;
    const on = live.sq > 0.55;
    grp.visible = on;
    if (!on) return;
    const target = seriesStage.sel === i ? 1 : seriesStage.hover === i ? 0.7 : 0;
    k.current += (target - k.current) * (1 - Math.exp(-dt * 6));
    const fadeIn = clamp((live.sq - 0.6) / 0.3);
    ring.uniforms.uTime.value = st.clock.elapsedTime + i * 0.37;
    ring.uniforms.uStrength.value = (0.45 + k.current * 0.7) * fadeIn;
    beam.uniforms.uStrength.value = (0.4 + k.current * 0.9) * fadeIn;
    grp.scale.setScalar(1 + k.current * 0.3);
  });
  return (
    <group ref={g} position={[pin.p.x, pin.p.y, pin.p.z + 25]} visible={false}>
      {/* the ring lies on the map: squashed so it reads as sitting on the ground */}
      <mesh material={ring} scale={[1, 0.42, 1]} frustumCulled={false}>
        <planeGeometry args={[560, 560]} />
      </mesh>
      <mesh material={beam} position={[0, 650, 0]} frustumCulled={false}>
        <cylinderGeometry args={[14, 52, 1300, 18, 1, true]} />
      </mesh>
    </group>
  );
}

function World({ lite, active }: { lite: boolean; active: boolean }) {
  const { size, pointer } = useThreeBits();
  const portrait = size.height > size.width * 1.08;
  const roomTex = useTex("/world/hero-room.webp");
  const cityTex = useTex("/world/window-hd.webp");
  const charTex = roomTex; // the characters are painted into the new artwork; no separate cut-outs

  const room = useMemo(() => roomGeometry(portrait), [portrait]);
  // the city plane is a terrain: its heights are read from the photograph, so the camera can really fly over it
  const { city, pins, route } = useMemo(() => {
    const gw = lite ? 96 : 160;
    const gh = lite ? 54 : 90;
    const H = buildHeights(cityTex.image as CanvasImageSource, gw, gh, true);
    const g = new THREE.PlaneGeometry(CITY.w, CITY.h, gw - 1, gh - 1);
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, H[i] * RELIEF);
      // crop the photograph to the window opening
      uv.setXY(i, CROP[0] + uv.getX(i) * (CROP[2] - CROP[0]), 1 - CROP[3] + uv.getY(i) * (CROP[3] - CROP[1]));
    }
    g.computeBoundingSphere();
    const pins: CityPin[] = PIN_UV.map(([u, v], i) => {
      const pu = (u - CROP[0]) / (CROP[2] - CROP[0]);
      const pv = (v - CROP[1]) / (CROP[3] - CROP[1]);
      const z = H[Math.round(pv * (gh - 1)) * gw + Math.round(pu * (gw - 1))] * RELIEF;
      return {
        p: new THREE.Vector3(CITY.cx + (pu - 0.5) * CITY.w, CITY.cy + (0.5 - pv) * CITY.h, CITY.cz + z),
        color: new THREE.Color(episodes[i].color),
      };
    });
    const curve = new THREE.CatmullRomCurve3(pins.map((q) => new THREE.Vector3(q.p.x, q.p.y, q.p.z + 40)), false, "catmullrom", 0.5);
    return { city: g, pins, route: curve.getPoints(180) };
  }, [cityTex, lite]);
  const sprites = SPRITES[portrait ? "port" : "land"];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoLive = useRef(false); // the animated room has replaced the still picture
  const spriteGeos = useMemo(() => sprites.map((s) => quadGeometry(s.w, s.h, s.uv)), [sprites]);

  const roomMat = useMemo(
    () => new THREE.ShaderMaterial({ uniforms: { uMap: { value: roomTex }, uPlate: { value: roomTex }, uMask: { value: roomTex }, uUsePlate: { value: 0 }, uTime: { value: 0 }, uPtr: { value: new THREE.Vector2(0.5, 0.5) }, uPtrK: { value: 0 }, uClick: { value: new THREE.Vector2(0.5, 0.5) }, uClickT: { value: 99 } }, vertexShader: VERT, fragmentShader: ROOM_FRAG }),
    [roomTex],
  );
  // The control room is alive: the client's animated version of the same picture plays as the room's texture (the still
  // image shows until it is ready, and stays on weak machines).
  useEffect(() => {
    if (lite || typeof document === "undefined") return;
    const v = document.createElement("video");
    v.src = "/hero/wide1.mp4";
    v.poster = "/hero/wide1-poster.jpg";
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = "auto";
    v.crossOrigin = "anonymous";
    videoRef.current = v;
    const vt = new THREE.VideoTexture(v);
    vt.colorSpace = THREE.NoColorSpace;
    vt.minFilter = THREE.LinearFilter;
    vt.generateMipmaps = false;
    // the sharp still of the static room and the map of where the picture moves (see public/world/hero-plate.webp)
    let plate: THREE.Texture | null = null;
    let mask: THREE.Texture | null = null;
    let plateState: "loading" | "ok" | "failed" = "loading";
    let vidOk = false;
    const go = () => {
      if (!vidOk || plateState === "loading") return;
      if (plateState === "ok" && plate && mask) {
        roomMat.uniforms.uPlate.value = plate;
        roomMat.uniforms.uMask.value = mask;
        roomMat.uniforms.uUsePlate.value = 1;
      }
      roomMat.uniforms.uMap.value = vt;
      videoLive.current = true;
    };
    const loader = new THREE.TextureLoader();
    const prep = (t: THREE.Texture, aniso: number) => {
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = aniso;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      return t;
    };
    let dead = false;
    Promise.all([loader.loadAsync("/world/hero-plate.webp"), loader.loadAsync("/world/hero-motion.webp")])
      .then(([a, b]) => {
        if (dead) return a.dispose(), b.dispose();
        plate = prep(a, 8);
        mask = prep(b, 2);
        plateState = "ok";
        go();
      })
      .catch(() => {
        plateState = "failed";
        go();
      });
    // as soon as the first frame exists (not only once it plays), so the opening reveal lands on the real picture
    const ready = () => {
      vidOk = true;
      go();
    };
    v.addEventListener("loadeddata", ready, { once: true });
    v.addEventListener("playing", ready, { once: true });
    void v.play().catch(() => {});
    return () => {
      dead = true;
      plate?.dispose();
      mask?.dispose();
      roomMat.uniforms.uUsePlate.value = 0;
      v.pause();
      v.removeAttribute("src");
      v.load();
      videoRef.current = null;
      roomMat.uniforms.uMap.value = roomTex;
      videoLive.current = false;
      vt.dispose();
    };
  }, [lite, roomMat, roomTex]);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (active) void v.play().catch(() => {});
    else v.pause();
  }, [active]);

  const cityMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uMap: { value: cityTex }, uTime: { value: 0 }, uTwinkle: { value: lite ? 0 : 1 }, uTexel: { value: new THREE.Vector2(1 / 6144, 1 / 3458) } },
        vertexShader: VERT,
        fragmentShader: CITY_FRAG,
      }),
    [cityTex, lite],
  );
  const spriteMats = useMemo(
    () =>
      sprites.map(
        (sp) =>
          new THREE.ShaderMaterial({
            uniforms: {
              uMap: { value: charTex },
              uOpacity: { value: 1 },
              uTime: { value: 0 },
              uRect: { value: new THREE.Vector4(sp.uv[0], 1 - sp.uv[3], sp.uv[2], 1 - sp.uv[1]) },
              uFeather: { value: new THREE.Vector4(sp.feather[0], sp.feather[1], sp.feather[2], sp.feather[3]) },
            },
            vertexShader: VERT,
            fragmentShader: SPRITE_FRAG,
            transparent: true,
            depthWrite: false,
          }),
      ),
    [sprites, charTex],
  );
  useEffect(
    () => () => {
      room.dispose();
      city.dispose();
      spriteGeos.forEach((g) => g.dispose());
      roomMat.dispose();
      cityMat.dispose();
      spriteMats.forEach((m) => m.dispose());
    },
    [room, city, spriteGeos, roomMat, cityMat, spriteMats],
  );

  // the camera path over the city: the overview, then a low pass beside each episode
  const path = useMemo(() => {
    const overview = new THREE.Vector3(-650, 1560, -2060);
    const overviewT = new THREE.Vector3(-650, 1300, CITY.cz + 250);
    const pos = [overview];
    const tgt = [overviewT];
    pins.forEach((pin, i) => {
      const side = Math.sin(PIN_AZ[i] ?? 0);
      const next = pins[i + 1] ?? pin;
      pos.push(new THREE.Vector3(pin.p.x - side * 1250, pin.p.y + 520, pin.p.z + 2250));
      tgt.push(new THREE.Vector3(pin.p.x + (next.p.x - pin.p.x) * 0.14, pin.p.y + 300, pin.p.z));
    });
    return { pos: new THREE.CatmullRomCurve3(pos, false, "catmullrom", 0.5), tgt: new THREE.CatmullRomCurve3(tgt, false, "catmullrom", 0.5) };
  }, [pins]);

  const hazeMats = useMemo(
    () =>
      [
        { tint: new THREE.Color("#2a9ac0"), amount: 0.34 }, // behind the characters
        { tint: new THREE.Color("#c27a38"), amount: 0.16 }, // in front, warm
      ].map(
        (h) =>
          new THREE.ShaderMaterial({
            uniforms: { uTime: { value: 0 }, uTint: { value: h.tint }, uAmount: { value: h.amount } },
            vertexShader: VERT,
            fragmentShader: HAZE_FRAG,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
      ),
    [],
  );
  useEffect(() => () => hazeMats.forEach((m) => m.dispose()), [hazeMats]);

  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const roomMesh = useRef<THREE.Mesh>(null);
  const ptrRef = useRef({ u: 0.5, v: 0.5, k: 0, seen: false, inside: false, click: false, cu: 0.5, cv: 0.5, clickAt: -99 });
  useEffect(() => {
    // the page sits over the canvas, so listen on the window: only the empty hero counts as "the room"
    const over = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      ptrRef.current.inside = window.scrollY < window.innerHeight * 0.9 && !t?.closest("button, a, input, textarea, select, [data-cursor]");
    };
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (window.scrollY > window.innerHeight * 0.9 || t?.closest("button, a, input, textarea, select, [data-cursor]")) return;
      ptrRef.current.click = true;
      ptrRef.current.cu = ptrRef.current.u;
      ptrRef.current.cv = ptrRef.current.v;
      sound.zap();
    };
    window.addEventListener("pointermove", over, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    return () => {
      window.removeEventListener("pointermove", over);
      window.removeEventListener("pointerdown", down);
    };
  }, []);
  const st = useRef({ t: 0, prog: 0, settle: 1, intro: 0, seen: false, lookX: 0, lookY: 0, dragX: 0, dragY: 0, seriesQ: 0, pp: 0 });
  // the camera used over the city: it eases toward wherever the series wants to look
  const rig = useRef({ px: -650, py: 1560, pz: -2060, tx: -650, ty: 1300, tz: CITY.cz + 250, ready: false, wide: 1 });
  const routeRef = useRef<{ material: { dashOffset: number; opacity: number } } | null>(null);
  const seriesEl = useRef<HTMLElement | null>(null);
  const readyN = useRef(0);
  const waitN = useRef(0);
  const tmp = useMemo(() => ({ a: new THREE.Vector3() }), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = st.current;
    s.t += dt;
    // Tell the intro the hero is ready only once the animated room is showing (the still picture is a different image,
    // and swapping it in after the reveal looked like the background changing); weak machines and slow loads skip the wait.
    if (readyN.current < 8) readyN.current++;
    else if (readyN.current < 9 && (lite || videoLive.current || ++waitN.current > 420)) {
      readyN.current = 9;
      introGate.setReady();
    }

    // The opening settle starts when the reel opens onto the site.
    if (introGate.getRevealed()) s.intro = Math.min(s.intro + dt / 3.4, 1);
    const settle = 0; // the landing page is fixed: no opening push-in (it was 1 - ease(s.intro))

    // scroll drives the journey: one screen of scrolling carries the camera to the window...
    const target = 0; // the background stays fixed at the landing view: scrolling no longer flies the camera toward the window (was clamp(window.scrollY / (window.innerHeight * 1.05), 0, 1))
    s.prog += (target - s.prog) * (1 - Math.exp(-dt * 12));
    // ...and as "Our Series" scrolls in, the camera flies on, out through the window over the city
    if (!seriesEl.current) seriesEl.current = document.getElementById("series");
    const sq = seriesEl.current ? clamp((window.innerHeight - seriesEl.current.getBoundingClientRect().top) / (window.innerHeight * 0.95)) : 0;
    s.seriesQ += (sq - s.seriesQ) * (1 - Math.exp(-dt * 14));
    live.sq = s.seriesQ;
    const progress = clamp(s.prog + s.seriesQ * 0.05, 0, 1.05);

    const c = camPath(progress, portrait);
    const near = 1 - Math.min(s.prog, 1);
    // the artwork is wider than the screen: the pointer (and a slow drift) pans across it
    const hAt = 2 * 1800 * Math.tan((FOV * Math.PI) / 360);
    const panMax = Math.max(0, (hAt * (ROOM_ASPECT - state.size.width / state.size.height)) / 2) * 0.82;
    const tx = 0 * panMax * near; // fixed: no pointer pan, no drift
    const ty = 0 * near;
    s.lookX += (tx - s.lookX) * (1 - Math.exp(-dt * 4));
    s.lookY += (ty - s.lookY) * (1 - Math.exp(-dt * 4));
    const cam = state.camera as THREE.PerspectiveCamera;

    // pose A: the scripted journey (room, window, out over the city)
    const ax = c.x + s.lookX;
    const ay = c.y + s.lookY + 0;
    const az = c.z - settle * 150;

    // pose B: scrolling the pinned series section flies the camera along the episodes, with a rest at each one
    const r = rig.current;
    stepSeries();
    const uu = seriesStage.uu;
    const ep = uu - Math.floor(uu);

    s.dragX += (seriesStage.dragX - s.dragX) * (1 - Math.exp(-dt * 7));
    s.dragY += (seriesStage.dragY - s.dragY) * (1 - Math.exp(-dt * 7));
    seriesStage.dragX *= Math.exp(-dt * 0.3);
    seriesStage.dragY *= Math.exp(-dt * 0.3);

    const pk = path.pos.getPoint(pins.length ? uu / pins.length : 0);
    const tk = path.tgt.getPoint(pins.length ? uu / pins.length : 0);
    const bulge = Math.sin(Math.PI * ep) * 650; // pull back while gliding between episodes, then settle
    const goal = { px: pk.x + pointer.x * 120 + s.dragX * 950, py: pk.y + pointer.y * 60 + s.dragY * 520, pz: pk.z + bulge, tx: tk.x, ty: tk.y, tz: tk.z };
    const f = 1 - Math.exp(-dt * (reducedMotion() ? 20 : 9));
    r.px += (goal.px - r.px) * f;
    r.py += (goal.py - r.py) * f;
    r.pz += (goal.pz - r.pz) * f;
    r.tx += (goal.tx - r.tx) * f;
    r.ty += (goal.ty - r.ty) * f;
    r.tz += (goal.tz - r.tz) * f;
    r.wide = 1 - clamp(uu); // the overview uses a wide lens so the whole city and all five pins fit
    const bx = r.px;
    const by = r.py;
    const bz = r.pz;
    // a touch of banking as the camera glides sideways, like a drone turning
    const bank = (goal.tx - r.tx) * 0.00006 + Math.sin(s.t * 0.4) * 0.004;

    // blend A -> B over the last part of the series fly-in
    const w = ease(clamp((s.seriesQ - 0.72) / 0.28)); // out through the window, then down into the city
    const camX = mix(ax, bx, w);
    const camY = mix(ay, by, w);
    const camZ = mix(az, bz, w);
    const lx = mix(ax, r.tx, w);
    const ly = mix(ay, r.ty, w);
    const lz = mix(az - 1000, r.tz, w);
    cam.position.set(camX, camY, camZ);
    if (w > 0.001) {
      cam.up.set(Math.sin(bank * w), Math.cos(bank * w), 0);
      cam.lookAt(lx, ly, lz);
    } else {
      cam.up.set(0, 1, 0);
      cam.rotation.set(0, c.yaw, 0);
    }
    // "Cover" framing: on screens wider than the artwork the view zooms in a little instead of showing the bands beside the room.
    const roomA = ROOM_ASPECT;
    const aspect = state.size.width / state.size.height;
    const fov = aspect > roomA ? (2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * (roomA / aspect)) * 180) / Math.PI : FOV;
    const fovNow = fov * (1 + 0.4 * r.wide * w + 0.07 * Math.sin(Math.PI * ep) * w); // the lens opens slightly while gliding
    if (Math.abs(cam.fov - fovNow) > 0.01) {
      cam.fov = fovNow;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();

    // route + episode markers (DOM) follow the pins in this same frame
    if (routeRef.current) {
      routeRef.current.material.dashOffset -= dt * 90;
      routeRef.current.material.opacity = 0.9 * clamp((s.seriesQ - 0.6) / 0.3);
    }

    // episode markers (DOM) follow the pins in this same frame
    if (seriesStage.photoMode < 0.01) {
      const labels = seriesStage.labels;
      const { width, height } = state.size;
      const show = clamp((s.seriesQ - 0.85) / 0.15);
      const v3 = tmp.a;
      pins.forEach((pin, i) => {
        const el = labels[i];
        if (!el) return;
        v3.set(pin.p.x, pin.p.y + 520, pin.p.z).project(cam);
        const sx = (v3.x * 0.5 + 0.5) * width;
        const sy = (-v3.y * 0.5 + 0.5) * height;
        const underTitle = width >= 768 && sx < 470 && sy > 110 && sy < 660 && seriesStage.titleVis > 0.25;
        const ok = show > 0.05 && v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 && !underTitle;
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = ok ? String(show) : "0";
        el.style.pointerEvents = ok ? "auto" : "none";
      });
    }

    roomMat.uniforms.uTime.value = s.t;
    // ---- the cursor in the room: find where the pointer lands on the room surface (its uv) and light it up
    {
      const ptr = ptrRef.current;
      const heroK = 1 - clamp(s.prog * 3);
      const mesh = roomMesh.current;
      let on = 0;
      if (mesh && heroK > 0.02 && ptr.inside) {
        state.raycaster.setFromCamera(pointer, cam);
        const hit = state.raycaster.intersectObject(mesh, false)[0];
        if (hit?.uv) {
          ptr.u += (hit.uv.x - ptr.u) * 0.28;
          ptr.v += (1 - hit.uv.y - ptr.v) * 0.28;
          if (!ptr.seen) {
            ptr.u = hit.uv.x;
            ptr.v = 1 - hit.uv.y;
            ptr.seen = true;
          }
          on = heroK;
        }
      }
      ptr.k += (on - ptr.k) * (on > ptr.k ? 0.12 : 0.06);
      roomMat.uniforms.uPtr.value.set(ptr.u, ptr.v);
      roomMat.uniforms.uPtrK.value = ptr.k;
      if (ptr.click) {
        roomMat.uniforms.uClick.value.set(ptr.cu, ptr.cv);
        ptr.clickAt = s.t;
        ptr.click = false;
      }
      roomMat.uniforms.uClickT.value = s.t - ptr.clickAt;
    }
    cityMat.uniforms.uTime.value = s.t;
    hazeMats.forEach((m) => (m.uniforms.uTime.value = s.t));

    sprites.forEach((sp, i) => {
      const m = meshes.current[i];
      if (!m) return;
      const d = az - sp.z; // distance from the camera to the cut-out; falls to 0 as the camera passes it
      const op = clamp((d - 5) / 260);
      spriteMats[i].uniforms.uOpacity.value = op;
      spriteMats[i].uniforms.uTime.value = s.t;
      m.visible = op > 0.004;
      m.position.y = sp.y + Math.sin(s.t * 0.9 + sp.phase) * (sp.name === "sparky" ? 4 : 2.2);
      m.rotation.z = Math.sin(s.t * 0.6 + sp.phase) * 0.004;
    });
  });

  return (
    <>
      <mesh geometry={city} material={cityMat} position={[CITY.cx, CITY.cy, CITY.cz]} frustumCulled={false} />
      <mesh ref={roomMesh} geometry={room} material={roomMat} frustumCulled={false} />
      {sprites.map((sp, i) => (
        <mesh
          key={sp.name}
          ref={(el) => {
            meshes.current[i] = el;
          }}
          geometry={spriteGeos[i]}
          material={spriteMats[i]}
          position={[sp.x, sp.y, sp.z]}
          frustumCulled={false}
        />
      ))}
      {/* drifting atmosphere: one layer behind the characters, one warm layer in front of everything */}
      {/* the two full-screen fbm haze planes were the most expensive thing in the scene: removed */}
      {pins.map((pin, i) => (
        <CityBeacon key={i} pin={pin} i={i} />
      ))}
      <Line
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ref={routeRef as any}
        points={route}
        color="#7fe9ff"
        lineWidth={2}
        dashed
        dashSize={150}
        gapSize={100}
        transparent
        opacity={0}
      />
      {!lite && active && (
        <Sparkles count={36} scale={[760, 180, 300]} position={[-26, -250, -1000]} size={20} speed={0.7} opacity={0.65} color="#6fe9ff" />
      )}
      {!lite && active && (
        <Sparkles count={70} scale={[1500, 700, 1100]} position={[0, 60, -800]} size={26} speed={0.25} opacity={0.5} color="#9fe9ff" />
      )}
    </>
  );
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function useThreeBits() {
  const size = useThree((s) => s.size);
  const pointer = useThree((s) => s.pointer);
  return { size, pointer };
}

export default function ControlRoomScene({ active, lite }: { active: boolean; lite: boolean }) {
  // Pixel density steps down on its own when the machine cannot hold 60 fps, and creeps back up when it can.
  const [dpr, setDpr] = useState(lite ? 1 : Math.min(2, Math.max(1.5, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1)));
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={dpr}
      camera={{ position: [0, 0, 0], fov: FOV, near: 5, far: 20000 }}
      gl={{ antialias: false, powerPreference: "high-performance" }}
    >
      <PerformanceMonitor
        ms={250}
        iterations={6}
        onDecline={() => setDpr((d) => Math.max(0.6, d - 0.25))}
        onIncline={() => setDpr((d) => Math.min(lite ? 1 : 2, d + 0.25))}
        flipflops={4}
      />
      <color attach="background" args={["#0c1731"]} />
      <Suspense fallback={null}>
        <World lite={lite} active={active} />
      </Suspense>
    </Canvas>
  );
}
