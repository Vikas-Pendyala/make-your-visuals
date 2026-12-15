"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";

/**
 * The casting poster, built live: one film strip wound five turns, with each craft's picture set into its own frame on the strip's
 * front, so every craft has its own clear band and nothing runs into its neighbour. The strip is real geometry (bronze rims, sprocket
 * holes that roll, see-through gaps), lit and shaded in code; the pictures are cut from the client's artwork.
 */

// the poster's art is 2000 x 1125 poster-px; the 3D plate is 16 x 9.005 units, camera 11.2 away
const PW = 2000;
const PH = 1125;
const WU = 16;
const HU = (16 * 941) / 1672;
const CAM_Z = 11.2;

/** how much of the plate shows: all of it, with a little air, at any window shape */
export const fitOf = (aspect: number) => Math.min(8.598 / HU, (8.598 * aspect) / WU) * 0.95;
export const FIT_DX = 0;
export const FIT_DY = -0.3;
/** the reel is moved right, so there is clear air between it and the headline */
/** on a 16:9 window the reel is a little smaller and nearer the middle, so its labels stay on screen; wider windows give it more room */
const reelScale = (aspect: number) => (aspect < 1.95 ? 0.88 : 0.98);
const reelDx = (aspect: number) => {
  const half = (8.598 * aspect) / 2 / fitOf(aspect);
  return Math.max(0.9, Math.min(2.2, half - 7.2));
};

const CRAFT_NAMES = ["Writing", "Cinematography", "Acting", "Editing", "VFX & Animation"];

// ---------- the film strip ----------
const HELIX = { R: 3.7, Rz: 2.0, pitch: 2.15, Y0: 3.3, tilt: 0.42, w: 1.55, turns: 3 };

/** the centre line of the strip at angle th (th = pi is the left-most point; sin(th) > 0 is the front) */
function ptAt(th: number) {
  const { R, Rz, pitch, Y0, tilt } = HELIX;
  // the last turn opens out and sweeps down to the floor
  const fl = Math.max(0, Math.min(1, (th - 5 * Math.PI) / (2 * Math.PI)));
  const e = fl * fl * (3 - 2 * fl);
  const yh = Y0 - (pitch * (th - Math.PI)) / (2 * Math.PI) - 0.3 * e;
  const z = Rz * (1 + 0.08 * e) * Math.sin(th);
  return new THREE.Vector3(R * (1 + 0.1 * e) * Math.cos(th), yh - z * tilt, z);
}

function stripSegment(half: number, n = 120) {
  const { R, Rz, w } = HELIX;
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const len: number[] = [];
  const idx: number[] = [];
  const th0 = Math.PI * (1 + half);
  // arclength up to this segment so the sprocket holes line up across segments
  let acc = 0;
  const steps = 48 * half;
  let prev = ptAt(Math.PI);
  for (let i = 1; i <= steps; i++) {
    const p = ptAt(Math.PI + ((th0 - Math.PI) * i) / steps);
    acc += p.distanceTo(prev);
    prev = p;
  }
  let last = ptAt(th0);
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const th = th0 + Math.PI * f;
    const p = ptAt(th);
    if (i > 0) acc += p.distanceTo(last);
    last = p;
    const nx = Math.cos(th) / R;
    const nz = Math.sin(th) / Rz;
    const nl = Math.hypot(nx, nz);
    for (let j = 0; j < 2; j++) {
      pos.push(p.x, p.y + (j - 0.5) * w, p.z);
      uv.push(f, j);
      nor.push(nx / nl, 0, nz / nl);
      len.push(acc);
    }
    if (i < n) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("aLen", new THREE.Float32BufferAttribute(len, 1));
  g.setIndex(idx);
  return g;
}

const STRIP_VERT = `
attribute float aLen; varying vec2 vUv; varying float vLen; varying vec3 vN; varying vec3 vW;
void main(){ vUv = uv; vLen = aLen; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const WIN0 = 0.17; // the picture window spans v = WIN0 .. 1 - WIN0
const STRIP_FRAG = `
precision highp float;
varying vec2 vUv; varying float vLen; varying vec3 vN; varying vec3 vW;
uniform sampler2D uMap; uniform vec4 uCrop; uniform vec2 uRange; uniform float uHas, uFlip, uTime, uAlpha, uGlow, uShift; uniform vec2 uEnds; uniform float uGain, uDiv;
void main(){
  float v = vUv.y;
  float edge = min(v, 1. - v);
  float cell = fract(vLen / 0.24 - uTime * 0.16);
  // sprocket holes along both borders: rounded, backlit, rolling along the film
  vec2 hp = vec2((cell - .5) / .24, (edge - .085) / .042);
  float hole = 1. - smoothstep(.82, 1., pow(pow(abs(hp.x), 4.) + pow(abs(hp.y), 4.), .25));
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN); if (dot(N, V) < 0.) N = -N;
  vec3 Lh = normalize(normalize(vec3(.35, .7, .6)) + V);
  float spec = pow(max(dot(N, Lh), 0.), 26.);
  float fres = pow(1. - max(dot(N, V), 0.), 2.);
  float side = smoothstep(.8, 3.4, vW.x);   // the right-hand turn catches the violet light
  vec3 col;
  if (edge < .03) {
    // polished bronze rim
    col = vec3(.62, .38, .15) * (.65 + 1.1 * spec + .7 * fres) + vec3(.9, .6, .28) * spec;
    col += vec3(.35, .16, .8) * side * .45;
  } else if (edge < ${WIN0.toFixed(3)}) {
    col = vec3(.1, .07, .05) + vec3(.35, .22, .1) * spec * .8 + vec3(.15, .09, .05) * fres;
    col += vec3(.2, .1, .5) * side * .08;
    col = mix(col, vec3(.36, .22, .09), smoothstep(.034, .03, edge) * .4);
    col = mix(col, vec3(1., .74, .38) * (.75 + .25 * spec), hole * .92);
  } else {
    float wv = (v - ${WIN0.toFixed(3)}) / ${(1 - 2 * WIN0).toFixed(3)};
    float t = (vUv.x - uRange.x) / max(uRange.y - uRange.x, .001);
    if (uHas < .5 || t <= 0. || t >= 1.) discard;   // a see-through gap
    float sx = uFlip > .5 ? 1. - t : t;
    // the picture drifts a hair with the pointer, so it feels set behind glass
    vec2 puv = vec2(mix(uCrop.x, uCrop.z, clamp(sx + uShift, 0., 1.)), mix(uCrop.y, uCrop.w, wv));
    vec3 pc = texture2D(uMap, puv).rgb * uGain;
    float edgeFade = smoothstep(0., .02, t) * smoothstep(1., .98, t);
    vec3 glass = vec3(.02, .018, .035);
    col = mix(glass, pc, edgeFade);
    // film frames: dark dividers between the pictures
    if (uDiv > .5) col *= 1. - .85 * smoothstep(.014, .004, min(fract(t * uDiv), 1. - fract(t * uDiv)));
    col *= 1. + uGlow * .28;
    // a soft band of light sweeps along the film
    float sw = exp(-pow((fract(uTime * .07 + vUv.x * .7) - .5) * 7., 2.));
    col += pc * sw * .32 + vec3(.9, .6, .3) * sw * .04;
    col *= smoothstep(.0, .012, t) * smoothstep(1., .988, t) * .55 + .45;
    col += vec3(.5, .35, .8) * fres * .05 + vec3(.9, .8, .7) * spec * .04;
    // a soft shadow where the picture meets the border, and a thin amber frame line
    col *= .8 + .2 * smoothstep(.0, .12, min(wv, 1. - wv));
    col += vec3(.5, .3, .1) * smoothstep(.025, .0, abs(edge - ${WIN0.toFixed(3)})) * (.55 + uGlow * .9);
  }
  // the far side of the coil sits in shadow
  col *= mix(.62, 1., smoothstep(-1.4, 1.4, vW.z));
  col += uGlow * vec3(.2, .11, .03) * (edge < ${WIN0.toFixed(3)} ? 1. : 0.);
  // the strip's two loose ends dissolve instead of stopping dead
  float ef = mix(1., smoothstep(0., .26, vUv.x), uEnds.x) * mix(1., 1. - smoothstep(.86, 1., vUv.x), uEnds.y);
  gl_FragColor = vec4(col, uAlpha * ef);
}`;

// the strip's half-turns are numbered from the top; the odd ones sweep across the front. Each front sweep carries one craft's picture.
interface Win {
  c: number;
  crop: [number, number, number, number]; // x0,y0,x1,y1 of the art, in poster px
  range: [number, number]; // which part of the sweep holds the picture
}
const WINDOWS: Record<number, Win & { div?: number }> = {
  1: { c: -1, crop: [765, 488, 1640, 628], range: [0.03, 0.97], div: 5 },
  3: { c: 3, crop: [770, 664, 1385, 830], range: [0.2, 0.8] },
};

// the pictures standing inside the coils (world units in the reel), which crop of the art each shows, and its depth
interface Piece {
  c: number;
  rect: [number, number, number, number];
  at: [number, number];
  h: number;
  z: number;
  feather: number;
  add?: boolean;
}
const PIECES: Piece[] = [
  { c: 2, rect: [815, 272, 1470, 458], at: [0.2, 2.3], h: 1.15, z: -0.8, feather: 0.3 },
  { c: 0, rect: [690, 0, 1235, 238], at: [-1.3, 3.95], h: 1.45, z: -0.2, feather: 0.14 },
  { c: 1, rect: [1170, 124, 1650, 346], at: [2.5, 3.95], h: 1.5, z: 0.7, feather: 0.14 },
  { c: 4, rect: [905, 765, 1765, 992], at: [0.2, -2.35], h: 1.3, z: 2.4, feather: 0.14, add: true },
];
const CROP_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const CROP_FRAG = `
precision highp float;
varying vec2 vUv; uniform sampler2D uMap; uniform vec4 uRect; uniform float uAlpha, uGlow, uMode, uFeather;
void main(){
  vec2 p = mix(uRect.xy, uRect.zw, vUv);
  vec3 c = texture2D(uMap, p).rgb;
  vec2 e = min(vUv, 1. - vUv);
  float a = smoothstep(0., uFeather, min(e.x, e.y)) * (1. - smoothstep(.9, 1.25, length((vUv - .5) * 2.)));
  if (uMode > .5) { float l = max(c.r, max(c.g, c.b)); a *= smoothstep(.03, .18, l); c *= 2.1; }
  c *= 1. + uGlow * .35;
  c += uGlow * vec3(.06, .035, .01) * a;
  gl_FragColor = vec4(c, a * uAlpha);
}`;

// the five labels: a dot on each picture and a label in a column to the right of the reel
const LABEL_COL = 4.55;
const LABELS = [
  { c: 0, dot: [-0.6, 3.75], ly: 3.95 },
  { c: 1, dot: [3.05, 3.65], ly: 3.05 },
  { c: 2, dot: [1.5, 2.3], ly: 2.2 },
  { c: 3, dot: [1.7, -1.1], ly: -0.85 },
  { c: 4, dot: [2.2, -2.5], ly: -2.45 },
] as const;

const BG_FRAG = `
precision highp float;
varying vec2 vP; uniform float uAlpha, uTime;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 p = vP;                      // poster uv, 0..1 (y up)
  vec3 c = mix(vec3(.012, .02, .04), vec3(.035, .05, .085), smoothstep(.0, 1., p.y));
  c += vec3(.0, .09, .11) * exp(-pow(length((p - vec2(.2, .62)) * vec2(1.5, 1.)), 2.) * 5.) * .8;
  c += vec3(.1, .05, .22) * exp(-pow(length((p - vec2(.6, .5)) * vec2(.9, 1.)), 2.) * 4.5) * .55;
  float d = length((p - vec2(.955, .715)) * vec2(1.7, 1.));
  c += vec3(1., .6, .22) * (exp(-d * d * 900.) * .12 + exp(-d * d * 60.) * .1);
  float rig = smoothstep(.93, .94, p.x) * smoothstep(.45, .1, abs(p.y - .45)) * (.5 + .5 * step(.5, fract(p.y * 18.))) * (.5 + .5 * step(.5, fract(p.x * 70.)));
  c += vec3(.08, .06, .05) * rig * .35;
  float fl = smoothstep(.22, .08, p.y);
  c = mix(c, vec3(.018, .02, .035), fl * .6);
  c += vec3(.28, .12, .5) * exp(-pow(length((p - vec2(.58, .09)) * vec2(.55, 2.4)), 2.) * 8.) * .55;
  vec2 g = floor(p * vec2(400., 230.));
  float s = step(.9992, h(g)); c += s * vec3(.5, .55, .7) * (.5 + .5 * sin(uTime * 1.3 + h(g + 3.) * 40.));
  gl_FragColor = vec4(c, uAlpha);
}`;

export interface ReelApi {
  alpha: number;
}

const sm01 = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export default function CastingReel({ api, onPick, lite }: { api: React.RefObject<ReelApi>; onPick: (c: number) => void; lite: boolean }) {
  const gl = useThree((s) => s.gl);
  const [hot, setHot] = useState(-1);
  const hotRef = useRef(-1);
  const glow = useRef([0, 0, 0, 0, 0]);
  const labelEls = useRef<(HTMLDivElement | null)[]>([]);
  // the poster's art with its printed labels removed, so the live ones are the only ones
  const tex = useLoader(THREE.TextureLoader, "/casting/poster-clean.webp");
  useMemo(() => {
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = 8;
  }, [tex]);

  const strips = useMemo(() => {
    const last = HELIX.turns * 2 - 1;
    return Array.from({ length: last + 1 }, (_, h) => {
      const w = WINDOWS[h];
      const m = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: tex },
          uCrop: { value: w ? new THREE.Vector4(w.crop[0] / PW, 1 - w.crop[3] / PH, w.crop[2] / PW, 1 - w.crop[1] / PH) : new THREE.Vector4() },
          uRange: { value: new THREE.Vector2(...(w ? w.range : [0, 1])) },
          uHas: { value: w ? 1 : 0 },
          uFlip: { value: 1 },
          uShift: { value: 0 },
          uGain: { value: 1 },
          uDiv: { value: w?.div ?? 0 },
          uEnds: { value: new THREE.Vector2(h === 0 ? 1 : 0, h === last ? 1 : 0) },
          uTime: { value: 0 },
          uAlpha: { value: 0 },
          uGlow: { value: 0 },
        },
        vertexShader: STRIP_VERT,
        fragmentShader: STRIP_FRAG,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: true,
      });
      return { h, c: w ? w.c : -1, geo: stripSegment(h, lite ? 72 : 120), mat: m };
    });
  }, [tex, lite]);

  const pieces = useMemo(
    () =>
      PIECES.map((p) => {
        const m = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: tex },
            uRect: { value: new THREE.Vector4(p.rect[0] / PW, 1 - p.rect[3] / PH, p.rect[2] / PW, 1 - p.rect[1] / PH) },
            uAlpha: { value: 0 },
            uGlow: { value: 0 },
            uMode: { value: p.add ? 1 : 0 },
            uFeather: { value: p.feather },
          },
          vertexShader: CROP_VERT,
          fragmentShader: CROP_FRAG,
          transparent: true,
          depthWrite: false,
          blending: p.add ? THREE.AdditiveBlending : THREE.NormalBlending,
        });
        const w = p.h * ((p.rect[2] - p.rect[0]) / (p.rect[3] - p.rect[1]));
        const sc = (CAM_Z - p.z) / CAM_Z; // keep the same size on screen at its own depth
        return { p, m, w: w * sc, h: p.h * sc, pos: [p.at[0] * sc, p.at[1] * sc, p.z] as [number, number, number] };
      }),
    [tex],
  );
  const pieceGroups = useRef<(THREE.Group | null)[]>([]);

  const bg = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 } },
        vertexShader: `varying vec2 vP; void main(){ vP = vec2(position.x / ${WU.toFixed(1)} + .5, position.y / ${HU.toFixed(3)} + .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: BG_FRAG,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  useEffect(
    () => () => {
      strips.forEach((s) => {
        s.geo.dispose();
        s.mat.dispose();
      });
      pieces.forEach((p) => p.m.dispose());
      bg.dispose();
    },
    [strips, pieces, bg],
  );

  const root = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const orbit = useRef(0);
  const tilt = useRef(0);
  const intro = useRef(0);

  useFrame((st, dt) => {
    const t = st.clock.elapsedTime;
    intro.current = Math.min(1, intro.current + Math.min(dt, 0.05) / 2.2);
    const ie = 1 - Math.pow(1 - intro.current, 3);
    const a = (api.current?.alpha ?? 1) * sm01(0, 0.4, intro.current);
    if (root.current) {
      // the whole poster always fits the screen, whatever its shape (same rule the page uses for its text)
      root.current.scale.setScalar(fitOf(st.size.width / st.size.height));
      root.current.position.set(FIT_DX, FIT_DY, 0);
    }
    if (inner.current) {
      // on opening, the reel unwinds into place: it turns, rises and settles
      orbit.current += (st.pointer.x * 0.08 - orbit.current) * (1 - Math.exp(-dt * 2.5));
      tilt.current += (st.pointer.y * 0.03 - tilt.current) * (1 - Math.exp(-dt * 2.5));
      const asp = st.size.width / st.size.height;
      inner.current.scale.setScalar(reelScale(asp) * (0.9 + 0.1 * ie));
      inner.current.position.set(reelDx(asp), -(1 - ie) * 0.9, 0);
      inner.current.rotation.y = orbit.current + Math.sin(t * 0.22) * 0.03 - (1 - ie) * 1.4;
      inner.current.rotation.x = -tilt.current;
    }
    bg.uniforms.uAlpha.value = a;
    bg.uniforms.uTime.value = t;
    strips.forEach((s, i) => {
      s.mat.uniforms.uAlpha.value = a;
      s.mat.uniforms.uTime.value = t;
      if (s.c >= 0) {
        const k = 1 - Math.exp(-dt * 9);
        glow.current[s.c] += ((hotRef.current === s.c ? 1 : 0) - glow.current[s.c]) * k;
        s.mat.uniforms.uGlow.value = glow.current[s.c];
        s.mat.uniforms.uShift.value = orbit.current * 0.35;
      }
      void i;
    });
    pieces.forEach((p, i) => {
      const c = p.p.c;
      const k = 1 - Math.exp(-dt * 9);
      glow.current[c] += ((hotRef.current === c ? 1 : 0) - glow.current[c]) * k;
      p.m.uniforms.uAlpha.value = a;
      p.m.uniforms.uGlow.value = glow.current[c];
      const g = pieceGroups.current[i];
      if (g) g.scale.setScalar(1 + 0.035 * glow.current[c]);
    });
    const lo = sm01(0.55, 0.95, intro.current) * sm01(0.25, 0.85, api.current?.alpha ?? 1);
    labelEls.current.forEach((el) => {
      if (el) {
        el.style.opacity = lo.toFixed(3);
        el.style.pointerEvents = lo > 0.9 ? "auto" : "none";
      }
    });
  });

  const hover = (c: number) => {
    hotRef.current = c;
    setHot(c);
    gl.domElement.style.cursor = c >= 0 ? "pointer" : "";
  };

  return (
    <group ref={root}>
      <mesh position={[0, 0, -4]} frustumCulled={false} renderOrder={-2}>
        <planeGeometry args={[52, 30]} />
        <primitive object={bg} attach="material" />
      </mesh>
      <group ref={inner}>
        {strips.map((s, i) => (
          <mesh
            key={s.h}
            geometry={s.geo}
            material={s.mat}
            frustumCulled={false}
            renderOrder={-1}
            onPointerMove={
              s.c >= 0
                ? (e) => {
                    e.stopPropagation();
                    const w = WINDOWS[s.h];
                    const u = e.uv?.x ?? 0;
                    const ok = u > w.range[0] && u < w.range[1] && (api.current?.alpha ?? 0) > 0.7;
                    if (ok && hotRef.current !== s.c) hover(s.c);
                    if (!ok && hotRef.current === s.c) hover(-1);
                  }
                : undefined
            }
            onPointerOut={s.c >= 0 ? () => hotRef.current === s.c && hover(-1) : undefined}
            onClick={
              s.c >= 0
                ? (e) => {
                    const w = WINDOWS[s.h];
                    const u = e.uv?.x ?? 0;
                    if (u > w.range[0] && u < w.range[1] && (api.current?.alpha ?? 0) > 0.7) {
                      e.stopPropagation();
                      onPick(s.c);
                    }
                  }
                : undefined
            }
          />
        ))}
        {pieces.map((p, i) => (
          <group key={i} position={p.pos} ref={(el) => void (pieceGroups.current[i] = el)}>
            <mesh
              renderOrder={1 + i}
              frustumCulled={false}
              onPointerOver={(e) => {
                e.stopPropagation();
                if ((api.current?.alpha ?? 0) > 0.7) hover(p.p.c);
              }}
              onPointerOut={() => hover(-1)}
              onClick={(e) => {
                e.stopPropagation();
                if ((api.current?.alpha ?? 0) > 0.7) onPick(p.p.c);
              }}
            >
              <planeGeometry args={[p.w, p.h]} />
              <primitive object={p.m} attach="material" />
            </mesh>
          </group>
        ))}
        {LABELS.map((l) => {
          const sc = (CAM_Z - 1.4) / CAM_Z;
          return (
            <group key={l.c} position={[l.dot[0] * sc, l.dot[1] * sc, 1.4]}>
              <Html zIndexRange={[18, 10]} style={{ pointerEvents: "none" }}>
                <div ref={(el) => void (labelEls.current[l.c] = el)} className="relative" style={{ width: 0, height: 0 }}>
                  <LabelArt c={l.c} dx={(LABEL_COL - l.dot[0]) * 128} dy={(l.ly - l.dot[1]) * 128} on={hot === l.c} onOver={() => hover(l.c)} onOut={() => hover(-1)} onPick={() => onPick(l.c)} />
                </div>
              </Html>
            </group>
          );
        })}
      </group>
    </group>
  );
}

/** one callout: a dot on the picture, a line out to the label column, and the label itself, drawn with CSS so it stays sharp */
function LabelArt({ c, dx, dy, on, onOver, onOut, onPick }: { c: number; dx: number; dy: number; on: boolean; onOver: () => void; onOut: () => void; onPick: () => void }) {
  const u = (n: number) => `calc(${n} * var(--u, 0.8px))`;
  const bg = on ? "linear-gradient(90deg, rgba(255,199,102,0.9), #ffc766)" : "linear-gradient(90deg, rgba(255,255,255,0.85), rgba(255,255,255,0.12) 45%, rgba(255,255,255,0.85))";
  // a 45-degree leg out of the dot, then a straight run to the label
  const leg = Math.abs(dy);
  const ang = Math.atan2(-dy, leg);
  return (
    <>
      <span className="absolute rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.95)]" style={{ left: u(-5), top: u(-5), width: u(10), height: u(10) }} />
      {leg > 4 && <span className="absolute h-px origin-left" style={{ left: 0, top: 0, width: u(leg * Math.SQRT2), transform: `rotate(${ang}rad)`, background: bg, transition: "background .3s" }} />}
      <span className="absolute h-px" style={{ left: u(leg), top: u(-dy), width: u(Math.max(0, dx - leg)), background: bg, transition: "background .3s" }} />
      <button
        type="button"
        onPointerEnter={onOver}
        onPointerLeave={onOut}
        onClick={onPick}
        data-cursor={CRAFT_NAMES[c]}
        aria-label={`Open ${CRAFT_NAMES[c]}`}
        className="absolute flex items-baseline whitespace-nowrap"
        style={{ left: u(dx - 10), top: u(-dy - 8), transform: "translateY(-100%)", fontFamily: "Georgia, 'Times New Roman', serif", fontSize: u(34), lineHeight: 1, gap: u(12), padding: `${u(6)} ${u(14)}`, margin: `0 ${u(-14)}`, borderRadius: 999, background: on ? "rgba(242,169,59,0.14)" : "transparent", boxShadow: on ? "0 0 30px rgba(242,169,59,0.45)" : "none", transition: "background .3s, box-shadow .3s", color: "#fff" }}
      >
        <span style={{ color: "#f2a93b", fontSize: u(30) }}>{`0${c + 1}`}</span>
        <span>{CRAFT_NAMES[c]}</span>
        <span style={{ display: "inline-block", transition: "transform .3s", transform: on ? "translateX(6px)" : "none" }}>→</span>
      </button>
    </>
  );
}
