"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { stageGate } from "@/lib/stageGate";
import { applyPinhole, ease } from "../movies/layout";
import { newSceneState, type MoviesApi, type SceneState } from "../movies/state";
import Lights from "../movies/Lights";
import PostFX from "../movies/PostFX";
import Guard from "../movies/Guard";
import { makeSoftSprite, rng } from "../movies/textures";

/**
 * The screening room for "Short Films & AI Films", built in code and laid out where the client's design puts things
 * (1672 x 941 design pixels, a level camera looking straight at the screen): velvet curtains, warm wall lights, a ceiling
 * projector throwing a fan of light on a gold-framed screen, a glass panel of stories, and rows of velvet seats.
 * Every piece is its own object, so it can lift, glow and move: the screen and the two story cards react to the pointer,
 * the carousel swaps the film on the screen, and a picked film is dived into.
 */
const F0 = 1225.7;
const CX = 836;
const CY = 470.5;
const P = (x: number, y: number, d: number) => new THREE.Vector3(((x - CX) / F0) * d, -((y - CY) / F0) * d, -d);
const S = (px: number, d: number) => (px / F0) * d;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const FILM_TEX = ["/shorts/feature.webp", "/shorts/mirror.webp", "/shorts/upcoming.webp"];

const PAINT_VERT = `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const PAINT_FRAG = `
precision highp float;
varying vec2 vUv; varying vec3 vW;
uniform sampler2D uMap; uniform float uAlpha, uGlow, uTime, uAspect, uRadius, uDark, uDust; uniform vec2 uPar; uniform vec2 uCover; uniform vec2 uTexel; uniform vec3 uRim;
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  vec2 q = (vUv - .5) * vec2(uAspect, 1.);
  vec2 half_ = vec2(uAspect, 1.) * .5 - uRadius;
  vec2 d = abs(q) - half_;
  float sd = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - uRadius;
  float mask = 1. - smoothstep(-.004, .004, sd);
  vec2 uv = (vUv - .5) * uCover + .5 + uPar * .01;
  // a light unsharp mask: the paintings are small crops, this brings their edges back
  vec3 c0 = texture2D(uMap, uv).rgb;
  vec3 bl = (texture2D(uMap, uv + vec2(uTexel.x, 0.)).rgb + texture2D(uMap, uv - vec2(uTexel.x, 0.)).rgb + texture2D(uMap, uv + vec2(0., uTexel.y)).rgb + texture2D(uMap, uv - vec2(0., uTexel.y)).rgb) * .25;
  c0 = clamp(c0 + (c0 - bl) * .9, 0., 1.);
  vec3 c = pow(c0, vec3(2.2));
  // the painting breathes: light moves through it
  float lum = dot(c, vec3(.299, .587, .114));
  float sweep = smoothstep(.12, .0, abs(fract(vUv.x * .6 - vUv.y * .2 - uTime * .04) - .5) - .36);
  c += c * lum * sweep * .35;
  // dust in the light
  vec2 p = vec2(vUv.x * uAspect, vUv.y) * 11.; p += vec2(uTime * .03, -uTime * .1);
  vec2 id = floor(p), f = fract(p) - .5; float h = h21(id);
  vec2 o = vec2(h21(id + 3.1), h21(id + 7.7)) - .5;
  c += vec3(1., .8, .5) * smoothstep(.06, .0, length(f - o * .7)) * step(.72, h) * (.5 + .5 * sin(uTime + h * 30.)) * uDust;
  // darker toward the bottom left, where the text sits
  float tx = smoothstep(.75, .0, vUv.x) * smoothstep(.55, .0, vUv.y) * uDark;
  c *= 1. - tx * .78;
  c *= 1. - smoothstep(.3, .0, min(vUv.x, 1. - vUv.x)) * .0;
  c *= .7 + uGlow * .2;
  // a rim of light along the edge
  float rim = exp(-max(-sd, 0.) * 90.);
  c += uRim * rim * (.2 + uGlow * .7);
  gl_FragColor = vec4(c, uAlpha * mask);
}`;

const FAN_VERT = `attribute vec3 aRay; varying vec3 vRay; void main(){ vRay = aRay; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FAN_FRAG = `
precision highp float;
varying vec3 vRay; uniform float uTime, uStrength;
void main(){
  float along = vRay.x, across = abs(vRay.y), r = vRay.z;
  float a = pow(1. - across, 2.) * pow(1. - along, 1.3) * smoothstep(0., .03, along) * (.7 + .3 * sin(uTime * (.8 + r * 2.) + r * 50.)) * uStrength * (.4 + .6 * r);
  gl_FragColor = vec4(vec3(1., .78, .45) * a, a);
}`;

const CURTAIN_FRAG = `
precision highp float;
varying vec2 vUv; uniform float uSide, uAlpha, uTime;
void main(){
  float u = uSide < 0. ? vUv.x : 1. - vUv.x;           // 0 at the wall edge, 1 toward the middle of the room
  float folds = .5 + .5 * sin(vUv.x * 38. + sin(vUv.y * 7.) * 1.6);
  float shade = mix(.35, 1., folds) * mix(.55, 1., 1. - vUv.y * .4);
  vec3 col = mix(vec3(.16, .02, .035), vec3(.62, .09, .13), shade * shade) * (1. - .45 * u);
  col += vec3(.9, .45, .2) * pow(folds, 6.) * .12 * (1. - u);
  // the inner edge sweeps in and the hem is gathered up, like a tied-back drape
  float edge = .96 - .42 * smoothstep(.0, 1., vUv.y) + .04 * sin(vUv.y * 22.);
  float a = smoothstep(edge, edge - .06, u) * smoothstep(.0, .02, 1. - vUv.y);
  gl_FragColor = vec4(col, a * uAlpha);
}`;

interface FilmTex {
  tex: THREE.Texture;
  aspect: number;
}

function Painting({ t, w, h, radius, aspect, dark, rim, dust }: { t: FilmTex; w: number; h: number; radius: number; aspect: number; dark: number; rim: [number, number, number]; dust: number }) {
  const geo = useMemo(() => new THREE.PlaneGeometry(w, h), [w, h]);
  const mat = useMemo(() => {
    const c = Math.max(0, aspect / t.aspect);
    void c;
    return new THREE.ShaderMaterial({
      uniforms: { uMap: { value: t.tex }, uAlpha: { value: 0 }, uGlow: { value: 0 }, uTime: { value: 0 }, uAspect: { value: aspect }, uRadius: { value: radius }, uDark: { value: dark }, uDust: { value: dust }, uPar: { value: new THREE.Vector2() }, uCover: { value: new THREE.Vector2(1, 1) }, uTexel: { value: new THREE.Vector2(1 / 512, 1 / 512) }, uRim: { value: new THREE.Vector3(...rim) } },
      vertexShader: PAINT_VERT,
      fragmentShader: PAINT_FRAG,
      transparent: true,
      depthWrite: true,
    });
  }, [t, aspect, radius, dark, rim, dust]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  return { geo, mat };
}

export default function ShortsWorld({ api, onPick, onHover, lite }: { api: React.RefObject<MoviesApi>; onPick: (kind: "frame" | "card", i: number) => void; onHover: (i: number) => void; lite: boolean }) {
  const gl = useThree((s) => s.gl);
  const state = useRef<SceneState>(newSceneState());
  const [post, setPost] = useState(!lite);
  const frames = useRef(0);
  const waitSince = useRef(0);
  const t0 = useRef(-1);
  const x = useMemo(() => (typeof window === "undefined" ? [] : (new URLSearchParams(window.location.search).get("x") ?? "").split(",")), []);

  const texs = useLoader(THREE.TextureLoader, FILM_TEX);
  useMemo(() => {
    texs.forEach((t) => {
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    });
  }, [texs, gl]);
  const films: FilmTex[] = useMemo(() => texs.map((tex) => ({ tex, aspect: (tex.image as { width: number; height: number }).width / (tex.image as { width: number; height: number }).height })), [texs]);

  const D = 10; // the depth of the screen and the panel
  const FW = S(988, D);
  const FH = S(512, D);
  const frameGeo = useMemo(() => new RoundedBoxGeometry(S(1038, D), S(560, D), 0.34, 4, 0.06), []);
  const barGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const goldMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#d9a441", metalness: 1, roughness: 0.28, clearcoat: 0.6, envMapIntensity: 1.7, emissive: new THREE.Color("#7a4a10"), emissiveIntensity: 0.25 }), []);
  const innerMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#05080c" }), []);

  // the featured painting on the screen (swapped when the carousel moves)
  const feat = Painting({ t: films[0], w: FW, h: FH, radius: 0.004, aspect: FW / FH, dark: 1, rim: [1, 0.72, 0.3], dust: 0.5 });
  const cardW = S(426, D);
  const card1 = Painting({ t: films[1], w: cardW, h: S(240, D), radius: 0.06, aspect: 426 / 240, dark: 1, rim: [0.4, 0.85, 1], dust: 0.3 });
  const card2 = Painting({ t: films[2], w: cardW, h: S(220, D), radius: 0.06, aspect: 426 / 220, dark: 1, rim: [0.4, 0.85, 1], dust: 0.2 });
  const panelGeo = useMemo(() => new THREE.PlaneGeometry(S(462, D), S(568, D)), []);
  const panelMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uAlpha: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `precision highp float; varying vec2 vUv; uniform float uAlpha;
void main(){
  vec2 q = (vUv - .5) * vec2(462., 568.); vec2 d = abs(q) - vec2(231., 284.) + 18.;
  float sd = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - 18.;
  float m = 1. - smoothstep(-1., 1., sd);
  float rim = exp(-max(-sd, 0.) * .45);
  vec3 c = mix(vec3(.02, .06, .09), vec3(.035, .10, .14), vUv.y) + vec3(.1, .45, .55) * rim * .55;
  gl_FragColor = vec4(pow(c, vec3(2.2)), m * uAlpha * (.78 + rim * .2));
}`,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  const curtainMats = useMemo(() => [-1, 1].map((s) => new THREE.ShaderMaterial({ uniforms: { uSide: { value: s }, uAlpha: { value: 0 }, uTime: { value: 0 } }, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: CURTAIN_FRAG, transparent: true, depthWrite: false })), []);
  const curtainGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const seatMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#4a0c12", roughness: 0.6, metalness: 0.1, envMapIntensity: 1.1 }), []);
  const seatGeo = useMemo(() => new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), []);
  const sprite = useMemo(() => makeSoftSprite(256), []);
  const fanGeo = useMemo(() => {
    const r = rng(5);
    const n = lite ? 26 : 60;
    const pos: number[] = [];
    const att: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      const g = (r() + r() + r() - 1.5) * 2;
      const ang = -Math.PI / 2 + g * THREE.MathUtils.degToRad(13);
      const len = 2.6 + r() * 3.2;
      const w1 = 0.04 + r() * 0.12;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const b = pos.length / 3;
      const seed = r();
      pos.push(-dy * 0.004, dx * 0.004, 0, dy * 0.004, -dx * 0.004, 0, dx * len + dy * w1, dy * len - dx * w1, 0, dx * len - dy * w1, dy * len + dx * w1, 0);
      att.push(0, -1, seed, 0, 1, seed, 1, -1, seed, 1, 1, seed);
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aRay", new THREE.Float32BufferAttribute(att, 3));
    g.setIndex(idx);
    return g;
  }, [lite]);
  const fanMat = useMemo(() => new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uStrength: { value: 0 } }, vertexShader: FAN_VERT, fragmentShader: FAN_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), []);
  const dustGeo = useMemo(() => {
    const r = rng(9);
    const n = lite ? 150 : 520;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = r();
      p[i * 3] = P(845, 0, 9).x + (r() - 0.5) * (0.6 + y * 8);
      p[i * 3 + 1] = P(0, 40 + y * 700, 9).y;
      p[i * 3 + 2] = -8.5 - r() * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, [lite]);
  const dustMat = useMemo(() => new THREE.PointsMaterial({ map: sprite, size: 0.09, color: "#ffd9a0", transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }), [sprite]);

  useEffect(
    () => () => {
      [frameGeo, barGeo, panelGeo, curtainGeo, seatGeo, fanGeo, dustGeo].forEach((g) => g.dispose());
      [goldMat, innerMat, panelMat, seatMat, fanMat, dustMat, ...curtainMats].forEach((m) => m.dispose());
      sprite.dispose();
    },
    [frameGeo, barGeo, panelGeo, curtainGeo, seatGeo, fanGeo, dustGeo, goldMat, innerMat, panelMat, seatMat, fanMat, dustMat, curtainMats, sprite],
  );

  const root = useRef<THREE.Group>(null);
  const screen = useRef<THREE.Group>(null);
  const cardG = useRef<(THREE.Group | null)[]>([]);
  const panelG = useRef<THREE.Group>(null);
  const seatsG = useRef<THREE.Group>(null);
  const glowS = useRef<THREE.SpriteMaterial>(null);
  const warm = useRef<THREE.PointLight>(null);
  const hover = useRef({ frame: 0, c0: 0, c1: 0 });
  const swap = useRef({ cur: 0, fade: 1 });
  const shown = useRef([0, 1, 2]); // which film each of the three paintings shows

  useFrame((st, dt) => {
    const Sx = state.current;
    const A = api.current!;
    frames.current++;
    const waiting = stageGate.waiting;
    if (waiting) {
      if (!waitSince.current) waitSince.current = performance.now();
      if (frames.current >= 3) stageGate.markReady();
      if (performance.now() - waitSince.current > 3000) stageGate.reveal();
    }
    if (t0.current < 0 && !waiting) t0.current = st.clock.elapsedTime;
    Sx.t = t0.current < 0 ? 0 : st.clock.elapsedTime - t0.current;
    Sx.leave += ((A.leaving ? 1 : 0) - Sx.leave) * (1 - Math.exp(-dt * 4.2));
    Sx.power = smooth(0.1, 1.2, Sx.t) * (1 - Sx.leave * 0.9);
    const k = 1 - Math.exp(-dt * 3.2);
    Sx.ptr.x += (st.pointer.x - Sx.ptr.x) * k;
    Sx.ptr.y += (st.pointer.y - Sx.ptr.y) * k;
    const t = st.clock.elapsedTime;
    const L = ease(Sx.leave);

    // camera: level and centred, drifting a little with the pointer, pushing in on the film that is picked
    const cam = st.camera as THREE.PerspectiveCamera;
    const W = st.size.width;
    const H = st.size.height;
    cam.position.set(Sx.ptr.x * 0.2, Sx.ptr.y * 0.1, 0);
    cam.rotation.set(0, 0, 0);
    const fit = Math.min(1, W / H / (1672 / 941));
    const f = F0 * (H / 941) * fit;
    const zp = ease(A.zoom.p);
    const kz = 1 + 0.9 * zp;
    applyPinhole(cam, W, H, f * kz, W / 2, H / 2);
    cam.updateMatrixWorld(true);

    // carousel: when the film changes, the screen's painting dips and swaps
    if (swap.current.cur !== A.front) {
      swap.current.fade = Math.max(0, swap.current.fade - dt * 4);
      if (swap.current.fade <= 0.001) {
        swap.current.cur = A.front;
        // the film on the screen, and the other two on the cards
        const order = [A.front, (A.front + 1) % 3, (A.front + 2) % 3];
        shown.current = order;
        feat.mat.uniforms.uMap.value = films[order[0]].tex;
        card1.mat.uniforms.uMap.value = films[order[1]].tex;
        card2.mat.uniforms.uMap.value = films[order[2]].tex;
      }
    } else swap.current.fade = Math.min(1, swap.current.fade + dt * 3);
    const sw = smooth(0, 1, swap.current.fade);

    const e = (d: number, len = 1.1) => ease((Sx.t - d) / len) * (1 - L);
    const zOut = 1 - zp * 0.95;
    hover.current.frame += ((A.hover === 0 ? 1 : 0) - hover.current.frame) * (1 - Math.exp(-dt * 9));
    hover.current.c0 += ((A.hover === 1 ? 1 : 0) - hover.current.c0) * (1 - Math.exp(-dt * 9));
    hover.current.c1 += ((A.hover === 2 ? 1 : 0) - hover.current.c1) * (1 - Math.exp(-dt * 9));

    // screen
    const eS = e(0.4, 1.3);
    if (screen.current) {
      screen.current.scale.setScalar((0.93 + 0.07 * eS) * (1 + hover.current.frame * 0.012 + zp * 0.0));
      screen.current.position.copy(P(588, 482, D)).add(new THREE.Vector3(Sx.ptr.x * 0.05, Sx.ptr.y * 0.03, 0));
    }
    feat.mat.uniforms.uAlpha.value = eS * sw * zOut;
    feat.mat.uniforms.uTime.value = t;
    feat.mat.uniforms.uGlow.value = hover.current.frame;
    (feat.mat.uniforms.uPar.value as THREE.Vector2).set(-Sx.ptr.x, -Sx.ptr.y);
    // keep the painting's own shape: cover the frame
    const setCover = (m: THREE.ShaderMaterial, boxAspect: number, tex: THREE.Texture) => {
      const im = tex.image as { width: number; height: number };
      const pa = im.width / im.height;
      const c = m.uniforms.uCover.value as THREE.Vector2;
      if (boxAspect >= pa) c.set(1, pa / boxAspect);
      else c.set(boxAspect / pa, 1);
      (m.uniforms.uTexel.value as THREE.Vector2).set(1 / im.width, 1 / im.height);
    };
    setCover(feat.mat, FW / FH, feat.mat.uniforms.uMap.value);
    setCover(card1.mat, 426 / 240, card1.mat.uniforms.uMap.value);
    setCover(card2.mat, 426 / 220, card2.mat.uniforms.uMap.value);

    // the panel and its cards slide in from the right
    const eP = e(0.7, 1.2);
    if (panelG.current) panelG.current.position.copy(P(1368, 487, D)).add(new THREE.Vector3((1 - eP) * 1.2, 0, 0));
    panelMat.uniforms.uAlpha.value = eP * zOut;
    [card1, card2].forEach((c, i) => {
      const g = cardG.current[i];
      const ec = e(0.95 + i * 0.2, 1.1);
      const hv = i === 0 ? hover.current.c0 : hover.current.c1;
      if (g) {
        g.position.copy(P(1368, i === 0 ? 394 : 640, D - 0.05)).add(new THREE.Vector3((1 - ec) * 1.0 + Sx.ptr.x * 0.03, -(1 - ec) * 0.2, hv * 0.12));
        g.scale.setScalar(1 + hv * 0.025);
      }
      c.mat.uniforms.uAlpha.value = ec * zOut * sw;
      c.mat.uniforms.uTime.value = t + i * 3;
      c.mat.uniforms.uGlow.value = hv;
    });

    // light: the ceiling projector powers up, the fan of rays, the dust, the warm glow
    fanMat.uniforms.uTime.value = t;
    fanMat.uniforms.uStrength.value = 0.68 * smooth(0.2, 1.4, Sx.t) * (1 - L) * zOut * (0.92 + 0.08 * Math.sin(t * 22));
    dustMat.opacity = 0.4 * smooth(0.5, 1.6, Sx.t) * (1 - L) * zOut;
    if (glowS.current) glowS.current.opacity = 0.28 * Sx.power * (0.94 + 0.06 * Math.sin(t * 23));
    if (warm.current) warm.current.intensity = 7 * Sx.power * (0.95 + 0.05 * Math.sin(t * 1.7));

    // curtains, seats
    curtainMats.forEach((m) => {
      m.uniforms.uAlpha.value = ease((Sx.t - 0.1) / 1.4) * (1 - L * 0.6);
      m.uniforms.uTime.value = t;
    });
    if (seatsG.current) {
      const es = e(0.2, 1.4);
      seatsG.current.position.y = -(1 - es) * 1.2 + Sx.ptr.y * 0.04;
      seatsG.current.position.x = -Sx.ptr.x * 0.1;
    }
    if (root.current) root.current.visible = true;
  }, -1);

  const seatSpec: [number, number, number][] = [
    [40, 840, 150], [292, 824, 300], [640, 824, 330], [1058, 824, 360], [1480, 824, 310], [1650, 836, 170],
  ];
  const sconces: [number, number, number][] = [
    [34, 342, 1], [1638, 342, 1],
  ];
  return (
    <group ref={root}>
      <Lights lite={lite} />
      <pointLight ref={warm} position={P(836, 420, 7)} color="#ffb766" intensity={7} distance={16} decay={2} />
      <pointLight position={P(1370, 480, 6)} color="#4fd4ff" intensity={3} distance={9} decay={2} />

      {/* the back wall: a deep blue-brown with a warm wash behind the screen and soft light under the sconces */}
      <mesh position={[0, 0, -30]} renderOrder={-10}>
        <planeGeometry args={[S(3400, 30), S(1900, 30)]} />
        <shaderMaterial
          vertexShader={`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
          fragmentShader={`precision highp float; varying vec2 vUv;
void main(){
  vec2 p = vUv;
  vec3 c = mix(vec3(.025,.05,.075), vec3(.045,.075,.11), smoothstep(.0,.7,p.y));
  c += vec3(.55,.3,.1) * exp(-pow(length((p - vec2(.5,.62)) * vec2(1.5,1.1)), 2.) * 5.) * .16;
  c += vec3(.5,.28,.1) * (exp(-pow(length((p - vec2(.51,.99)) * vec2(2.,1.)), 2.) * 14.)) * .5;
  float pan = smoothstep(.46,.5,abs(fract(p.x * 30.) - .5)) * .012;
  gl_FragColor = vec4(pow(c + pan, vec3(2.2)), 1.);
}`}
          depthWrite={false}
        />
      </mesh>

      {/* curtains */}
      {[0, 1].map((s) => (
        <mesh key={s} geometry={curtainGeo} material={curtainMats[s]} position={P(s === 0 ? 46 : 1626, 160, 9.2)} scale={[S(112, 9.2), S(360, 9.2), 1]} renderOrder={-4} />
      ))}

      {/* wall lights */}
      {sconces.map(([cx, cy], i) => (
        <group key={i} position={P(cx, cy, 9)}>
          <mesh>
            <boxGeometry args={[S(16, 9), S(78, 9), 0.1]} />
            <meshBasicMaterial color={new THREE.Color(1, 0.72, 0.36).multiplyScalar(1.4)} toneMapped={false} />
          </mesh>
          <mesh position={[i === 0 ? S(-14, 9) : S(14, 9), 0, -0.05]} material={goldMat}>
            <boxGeometry args={[S(8, 9), S(110, 9), 0.1]} />
          </mesh>
          <sprite scale={[1.1, 1.5, 1]} renderOrder={30}>
            <spriteMaterial map={sprite} color="#ffb455" transparent opacity={0.28} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
      {[[24, 760], [1648, 760]].map(([cx, cy], i) => (
        <group key={i} position={P(cx, cy, 9)}>
          <mesh>
            <cylinderGeometry args={[S(30, 9), S(30, 9), S(120, 9), 28]} />
            <meshStandardMaterial color="#201006" emissive="#ff9a3c" emissiveIntensity={0.45} roughness={0.5} metalness={0.4} />
          </mesh>
          <sprite scale={[1.8, 2.2, 1]} renderOrder={30}>
            <spriteMaterial map={sprite} color="#ffa94a" transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}

      {/* the ceiling projector, its lens, the fan of rays and the dust that drifts through them */}
      <group position={P(845, 30, 9)}>
        <mesh material={goldMat}>
          <boxGeometry args={[S(150, 9), S(40, 9), 0.5]} />
        </mesh>
        <mesh position={[0, S(-16, 9), 0.1]}>
          <sphereGeometry args={[S(20, 9), 24, 16]} />
          <meshBasicMaterial color={new THREE.Color(1, 0.9, 0.62).multiplyScalar(2.4)} toneMapped={false} />
        </mesh>
        <sprite scale={[1.05, 1.05, 1]} position={[0, S(-22, 9), 0.4]} renderOrder={40}>
          <spriteMaterial ref={glowS} map={sprite} color={new THREE.Color(1, 0.78, 0.42).multiplyScalar(1.6)} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
        <mesh geometry={fanGeo} material={fanMat} position={[0, S(-22, 9), 0.3]} frustumCulled={false} renderOrder={7} />
      </group>
      {!x.includes("nodust") && <points geometry={dustGeo} material={dustMat} frustumCulled={false} renderOrder={8} />}

      {/* the gold-framed screen */}
      <group ref={screen}>
        <mesh geometry={frameGeo} material={goldMat} position={[0, 0, -0.18]} />
        <mesh position={[0, 0, -0.005]} material={innerMat}>
          <planeGeometry args={[S(1004, D), S(526, D)]} />
        </mesh>
        <mesh
          geometry={feat.geo}
          material={feat.mat}
          position={[0, 0, 0.002]}
          onPointerOver={(e) => {
            e.stopPropagation();
            api.current.hover = 0;
            onHover(0);
            gl.domElement.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            if (api.current.hover === 0) {
              api.current.hover = -1;
              onHover(-1);
            }
            gl.domElement.style.cursor = "";
          }}
          onClick={(e) => {
            e.stopPropagation();
            onPick("frame", 0);
          }}
        />
      </group>

      {/* the panel of stories */}
      <group ref={panelG}>
        <mesh geometry={panelGeo} material={panelMat} renderOrder={1} />
      </group>
      {[card1, card2].map((c, i) => (
        <group
          key={i}
          ref={(el) => {
            cardG.current[i] = el;
          }}
        >
          <mesh
            geometry={c.geo}
            material={c.mat}
            renderOrder={2}
            onPointerOver={(e) => {
              e.stopPropagation();
              api.current.hover = i + 1;
              onHover(i + 1);
              gl.domElement.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              if (api.current.hover === i + 1) {
                api.current.hover = -1;
                onHover(-1);
              }
              gl.domElement.style.cursor = "";
            }}
            onClick={(e) => {
              e.stopPropagation();
              onPick("card", shown.current[i + 1]);
            }}
          />
        </group>
      ))}

      {/* the floor line and the seats */}
      <mesh position={P(836, 884, 8)} renderOrder={3}>
        <planeGeometry args={[S(2600, 8), 0.02]} />
        <meshBasicMaterial color={new THREE.Color(1, 0.75, 0.4).multiplyScalar(1.6)} toneMapped={false} transparent opacity={0.9} />
      </mesh>
      <mesh position={P(836, 930, 8.4)} renderOrder={-3}>
        <planeGeometry args={[S(2800, 8.4), S(130, 8.4)]} />
        <meshStandardMaterial color="#120a08" roughness={0.4} metalness={0.3} />
      </mesh>
      <group ref={seatsG}>
        {seatSpec.map(([cx, top, w], i) => (
          <mesh key={i} geometry={seatGeo} material={seatMat} position={P(cx, top + 70, 8)} scale={[S(w / 2, 8), S(50, 8), 0.6]} renderOrder={4} />
        ))}
      </group>

      <Suspense fallback={null}>{post && !x.includes("nobl") && <PostFX state={state} />}</Suspense>
      <Guard state={state} post={post && !x.includes("nobl")} onNoPost={() => setPost(false)} />
    </group>
  );
}
