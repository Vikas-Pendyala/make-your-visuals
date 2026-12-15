"use client";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, Sparkles } from "@react-three/drei";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import city from "@/data/vizag-city.json";
import { episodes } from "@/lib/world";
import { MAP_SIZE, project } from "@/lib/geo";
import { seriesStage, stepSeries } from "@/lib/seriesStage";
import { Ships, Terrain, getMap, glowTexture, groundAt, isLand, type MapAssets } from "./VizagScene";

/**
 * The series stage: real Visakhapatnam at night, in true 3D.
 *  - the terrain, coastline and city lights come from OpenStreetMap (see VizagScene);
 *  - around each episode location the real OpenStreetMap buildings are raised as lit towers and the real streets glow with
 *    moving traffic; between them, blocks are grown along the real streets so the city feels lived in;
 *  - scrolling the Series section flies the camera along the five locations (the hero scene reports the eased position in
 *    `seriesStage.uu`); each episode is a light beam standing on its true latitude and longitude.
 * World units are kilometres. x = east, -z = north.
 * Map data (c) OpenStreetMap contributors, ODbL.
 */

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const EXAG = 2.1; // building height exaggeration
const SITE_WEIGHT = [0.6, 1, 0.5, 0.3, 0.25]; // how built-up each location is (RK Beach, Jagadamba, Port, Stadium, Kailasagiri)

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/** the terrain mesh's own height at any point (bilinear over its grid), so things sit on it, not inside it */
export function makeGround(map: MapAssets, lite: boolean) {
  const sx = lite ? 160 : 320;
  const sy = lite ? 133 : 266;
  const stx = MAP_SIZE.w / sx;
  const sty = MAP_SIZE.h / sy;
  const H = new Float32Array((sx + 1) * (sy + 1));
  for (let j = 0; j <= sy; j++) for (let i = 0; i <= sx; i++) H[j * (sx + 1) + i] = groundAt(map, -MAP_SIZE.w / 2 + i * stx, MAP_SIZE.h / 2 - j * sty);
  return (x: number, y: number) => {
    const fx = clamp((x + MAP_SIZE.w / 2) / stx, 0, sx - 0.001);
    const fy = clamp((MAP_SIZE.h / 2 - y) / sty, 0, sy - 0.001);
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const a = fx - i;
    const b = fy - j;
    const k = j * (sx + 1) + i;
    return H[k] * (1 - a) * (1 - b) + H[k + 1] * a * (1 - b) + H[k + sx + 1] * (1 - a) * b + H[k + sx + 2] * a * b;
  };
}

// ------------------------------------------------------------------ buildings
const BUILD_VERT = /* glsl */ `
attribute float aSeed; uniform float uRise;
varying vec3 vLocal; varying vec3 vSize; varying vec3 vN; varying float vSeed; varying float vDist;
void main(){
  mat4 im = instanceMatrix;
  vSize = vec3(length(im[0].xyz), length(im[1].xyz), length(im[2].xyz));
  vLocal = position; vN = normal; vSeed = aSeed;
  vec3 pp = position; pp.y *= uRise;                   // towers grow out of the ground as the camera dives in
  vec4 mv = modelViewMatrix * im * vec4(pp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const BUILD_FRAG = /* glsl */ `
precision highp float;
varying vec3 vLocal; varying vec3 vSize; varying vec3 vN; varying float vSeed; varying float vDist;
uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 n = abs(vN);
  float roof = step(0.8, n.y);
  vec2 uv = n.x > 0.5 ? vec2(vLocal.z * vSize.z, vLocal.y * vSize.y) : vec2(vLocal.x * vSize.x, vLocal.y * vSize.y);
  uv *= 1000.0 / vec2(3.6, 3.3);                          // window pitch: 3.6 m wide, 3.3 m per floor
  vec2 cell = floor(uv); vec2 f = fract(uv);
  float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.22, f.y) * step(f.y, 0.78);
  float r = hash(cell + vSeed * 41.0);
  float on = step(0.55, r);
  float flick = step(0.015, hash(cell + vec2(floor(uTime * 0.25 * (0.3 + hash(cell + 3.0))), vSeed)));
  vec3 tone = mix(vec3(1.0, 0.68, 0.34), vec3(0.62, 0.86, 1.0), step(0.84, hash(cell.yx + vSeed * 7.0)));
  float lit = win * on * flick;
  vec3 body = mix(vec3(0.020, 0.028, 0.048), vec3(0.045, 0.06, 0.09), clamp(vLocal.y, 0.0, 1.0) * 0.5);
  body += vec3(0.02, 0.03, 0.05) * smoothstep(0.0, 0.25, 0.25 - vLocal.y);       // base glow from street light
  vec3 col = body + tone * lit * (0.9 + 0.6 * hash(cell + 9.0));
  // far away the windows would shimmer: blend to their average
  float detail = 1.0 - smoothstep(0.9, 3.2, vDist);
  vec3 avg = body + vec3(0.9, 0.62, 0.38) * 0.1;
  col = mix(avg, col, detail);
  if (roof > 0.5) {
    col = vec3(0.035, 0.045, 0.07) + vec3(0.2, 0.55, 0.7) * 0.06 * step(0.97, hash(floor(vLocal.xz * 6.0) + vSeed));
    // red aviation light blinking on the tall towers
    float tall = step(38.0, vSize.y * 1000.0);
    float blink = step(0.55, fract(uTime * 0.7 + vSeed));
    float dotm = 1.0 - smoothstep(0.0, 0.16, length(vLocal.xz));
    col += vec3(3.0, 0.15, 0.1) * tall * blink * dotm;
  }
  // neon: some of the taller buildings carry a glowing crown and corner lines (cyan, magenta or amber)
  float tallM = smoothstep(26.0, 44.0, vSize.y * 1000.0);
  float pick = hash(vec2(vSeed * 5.3, 2.1));
  float neon = step(0.82, pick) * tallM;
  vec3 nc = pick > 0.95 ? vec3(1.0, 0.25, 0.8) : pick > 0.89 ? vec3(1.0, 0.7, 0.2) : vec3(0.2, 0.85, 1.0);
  float edge = max(smoothstep(0.43, 0.5, abs(vLocal.x)), smoothstep(0.43, 0.5, abs(vLocal.z))) * (1.0 - roof);
  float crown = smoothstep(0.9, 1.0, vLocal.y);
  col += nc * neon * (edge * 0.9 + crown * 1.3) * detail;
  float fog = smoothstep(18.0, 46.0, vDist);
  col = mix(col, vec3(0.02, 0.03, 0.05), fog);
  gl_FragColor = vec4(col, 1.0);
}`;

export function Buildings({ map, ground, lite, rise }: { map: MapAssets; ground: (x: number, y: number) => number; lite: boolean; rise?: React.RefObject<number> }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const mat = useRef<THREE.ShaderMaterial>(null);

  const { matrices, seeds, count } = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    const seed: number[] = [];
    const r = rng(7);
    const grid = new Map<string, number>();
    const key = (x: number, y: number) => `${Math.floor(x / 0.02)},${Math.floor(y / 0.02)}`;
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const put = (x: number, y: number, wk: number, dk: number, rot: number, hm: number) => {
      const g = ground(x, y);
      e.set(0, rot, 0);
      q.setFromEuler(e);
      pos.set(x, g - 0.002, -y);
      sc.set(wk, (hm * EXAG) / 1000 + 0.002, dk);
      out.push(new THREE.Matrix4().compose(pos, q, sc));
      seed.push(r() * 10);
    };

    // the real OpenStreetMap buildings
    for (const b of city.buildings) {
      const [x, y, w, d, rot, h] = b;
      put(x, y, w / 1000, d / 1000, rot, h);
      const k = key(x, y);
      grid.set(k, (grid.get(k) ?? 0) + 1);
    }
    // blocks grown along the real streets, so the quarters the map has not recorded still read as a city
    const cap = lite ? 7000 : 15000;
    const sites = city.sites as number[][];
    for (const road of city.roads) {
      if (out.length >= cap) break;
      const cls = road[0];
      if (cls !== 1 && cls !== 2) continue;
      for (let i = 1; i + 3 < road.length; i += 2) {
        const x0 = road[i], y0 = road[i + 1], x1 = road[i + 2], y1 = road[i + 3];
        const len = Math.hypot(x1 - x0, y1 - y0);
        if (len < 0.01) continue;
        const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
        const rot = Math.atan2(uy, ux);
        for (let s = 0.008; s < len; s += 0.016 + r() * 0.012) {
          for (const side of [-1, 1]) {
            if (out.length >= cap) break;
            const off = 0.013 + r() * 0.006;
            const x = x0 + ux * s - uy * off * side;
            const y = y0 + uy * s + ux * off * side;
            if (!isLand(map, x, y)) continue;
            // how built-up: strongest near the middle of each location
            let wgt = 0;
            for (let k = 0; k < sites.length; k++) {
              const d = Math.hypot(x - sites[k][0], y - sites[k][1]);
              wgt = Math.max(wgt, SITE_WEIGHT[k] * Math.exp(-(d * d) / (2 * 0.85 * 0.85)));
            }
            if (wgt < 0.12 || r() > 0.5 + wgt * 0.45) continue;
            const kk = key(x, y);
            if ((grid.get(kk) ?? 0) >= 2) continue; // already crowded (real buildings there)
            grid.set(kk, (grid.get(kk) ?? 0) + 1);
            const hm = 5 + Math.pow(r(), 2.3) * (14 + 75 * wgt);
            put(x, y, 0.009 + r() * 0.011, 0.009 + r() * 0.011, rot, hm);
          }
        }
      }
    }
    return { matrices: out, seeds: Float32Array.from(seed), count: out.length };
  }, [map, ground, lite]);

  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.instanceMatrix.needsUpdate = true;
    m.count = count;
  }, [matrices, count]);

  const geo = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.translate(0, 0.5, 0);
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
    return g;
  }, [seeds]);
  useEffect(() => () => geo.dispose(), [geo]);

  useFrame((s) => {
    if (mat.current) {
      mat.current.uniforms.uTime.value = s.clock.elapsedTime;
      if (rise) mat.current.uniforms.uRise.value = rise.current;
    }
    if (mesh.current) mesh.current.visible = !rise || rise.current > 0.02;
  });
  return (
    <instancedMesh ref={mesh} args={[geo, undefined, count]} frustumCulled={false}>
      <shaderMaterial ref={mat} vertexShader={BUILD_VERT} fragmentShader={BUILD_FRAG} uniforms={{ uTime: { value: 0 }, uRise: { value: 1 } }} />
    </instancedMesh>
  );
}

// ------------------------------------------------------------------ streets
const ROAD_VERT = /* glsl */ `
attribute float aLen; attribute float aCls; attribute float aSide;
varying float vLen; varying float vCls; varying float vSide; varying float vDist;
void main(){
  vLen = aLen; vCls = aCls; vSide = aSide;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const ROAD_FRAG = /* glsl */ `
precision highp float;
varying float vLen; varying float vCls; varying float vSide; varying float vDist;
uniform float uTime; uniform float uRise;
void main(){
  vec3 col = vCls < 0.5 ? vec3(1.0, 0.82, 0.55) : vCls < 1.5 ? vec3(1.0, 0.68, 0.34) : vCls < 2.5 ? vec3(0.95, 0.56, 0.26) : vec3(0.7, 0.42, 0.2);
  float base = vCls < 0.5 ? 0.95 : vCls < 1.5 ? 0.8 : vCls < 2.5 ? 0.5 : 0.28;
  float centre = 1.0 - smoothstep(0.1, 1.0, abs(vSide));
  float speed = vCls < 0.5 ? 0.9 : 0.6;
  float v = fract(vLen * 38.0 - uTime * speed * (vSide > 0.0 ? 1.0 : -1.0));
  float cars = smoothstep(0.9, 1.0, v) * (vCls < 3.0 ? 1.0 : 0.0);
  vec3 carCol = vSide > 0.0 ? vec3(1.0, 0.95, 0.85) : vec3(1.0, 0.25, 0.2);
  vec3 o = col * base * (0.35 + 0.65 * centre) + carCol * cars * 1.6 * smoothstep(0.0, 0.6, centre);
  float fog = smoothstep(14.0, 40.0, vDist);
  gl_FragColor = vec4(mix(o, vec3(0.0), fog) * uRise, 1.0);
}`;

export function Streets({ ground, rise }: { ground: (x: number, y: number) => number; rise?: React.RefObject<number> }) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const geo = useMemo(() => {
    const WIDTH = [0.0105, 0.0085, 0.0058, 0.0036];
    const pos: number[] = [];
    const len: number[] = [];
    const cls: number[] = [];
    const side: number[] = [];
    const idx: number[] = [];
    let base = 0;
    for (const road of city.roads) {
      const c = road[0];
      const hw = WIDTH[c] / 2;
      let acc = 0;
      let px = road[1];
      let py = road[2];
      for (let i = 3; i + 1 < road.length; i += 2) {
        const x = road[i];
        const y = road[i + 1];
        const l = Math.hypot(x - px, y - py);
        if (l < 1e-5) continue;
        const nx = -(y - py) / l;
        const ny = (x - px) / l;
        const g0 = ground(px, py) + 0.0016;
        const g1 = ground(x, y) + 0.0016;
        // quad: (px,py) +-n, (x,y) +-n   (world z = -north)
        pos.push(px + nx * hw, g0, -(py + ny * hw), px - nx * hw, g0, -(py - ny * hw), x + nx * hw, g1, -(y + ny * hw), x - nx * hw, g1, -(y - ny * hw));
        len.push(acc, acc, acc + l, acc + l);
        cls.push(c, c, c, c);
        side.push(1, -1, 1, -1);
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        base += 4;
        acc += l;
        px = x;
        py = y;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aLen", new THREE.Float32BufferAttribute(len, 1));
    g.setAttribute("aCls", new THREE.Float32BufferAttribute(cls, 1));
    g.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 1));
    g.setIndex(idx);
    return g;
  }, [ground]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((s) => {
    if (mat.current) {
      mat.current.uniforms.uTime.value = s.clock.elapsedTime;
      if (rise) mat.current.uniforms.uRise.value = rise.current;
    }
  });
  return (
    <mesh geometry={geo} frustumCulled={false}>
      <shaderMaterial ref={mat} vertexShader={ROAD_VERT} fragmentShader={ROAD_FRAG} uniforms={{ uTime: { value: 0 }, uRise: { value: 1 } }} side={THREE.DoubleSide} />
    </mesh>
  );
}

// ------------------------------------------------------------------ pins
const RING_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_FRAG = `precision highp float; varying vec2 vUv; uniform vec3 uColor; uniform float uTime; uniform float uStrength;
void main(){
  vec2 p = vUv - 0.5; float d = length(p) * 2.0;
  float core = smoothstep(0.30, 0.0, d);
  float ring = smoothstep(0.06, 0.0, abs(d - 0.62));
  float pulse = smoothstep(0.05, 0.0, abs(d - fract(uTime * 0.5))) * (1.0 - fract(uTime * 0.5));
  float a = (core * 0.8 + ring * 0.9 + pulse * 0.7) * uStrength * smoothstep(1.0, 0.85, d);
  gl_FragColor = vec4(uColor * a, a);
}`;
const BEAM_VERT = `varying float vY; void main(){ vY = position.y + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BEAM_FRAG = `precision highp float; varying float vY; uniform vec3 uColor; uniform float uStrength;
void main(){ float t = clamp(vY, 0.0, 1.0); float a = pow(1.0 - t, 1.4) * uStrength; gl_FragColor = vec4(uColor * a, a); }`;

interface Pin {
  p: THREE.Vector3;
  color: THREE.Color;
}

function Beacon({ pin, i, camPos }: { pin: Pin; i: number; camPos: THREE.Vector3 }) {
  const ring = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: pin.color }, uTime: { value: 0 }, uStrength: { value: 0.6 } },
        vertexShader: RING_VERT,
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
    const target = seriesStage.sel === i ? 1 : seriesStage.hover === i ? 0.7 : 0;
    k.current += (target - k.current) * (1 - Math.exp(-dt * 6));
    ring.uniforms.uTime.value = st.clock.elapsedTime + i * 0.37;
    ring.uniforms.uStrength.value = 0.5 + k.current * 0.7;
    beam.uniforms.uStrength.value = 0.55 + k.current * 0.9;
    // pins grow with distance so they stay readable from the overview and stay fine up close
    const far = clamp(camPos.distanceTo(pin.p) / 5, 1, 5);
    grp.scale.setScalar(far * (1 + k.current * 0.25));
  });
  return (
    <group ref={g} position={[pin.p.x, pin.p.y + 0.003, pin.p.z]}>
      <mesh material={ring} rotation={[-Math.PI / 2, 0, 0]} frustumCulled={false}>
        <planeGeometry args={[0.5, 0.5]} />
      </mesh>
      <mesh material={beam} position={[0, 0.5, 0]} frustumCulled={false}>
        <cylinderGeometry args={[0.003, 0.012, 1, 16, 1, true]} />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------------ camera

function Rig({ pins, ground, camPos, wrapRef, focusRef }: { pins: Pin[]; ground: (x: number, y: number) => number; camPos: THREE.Vector3; wrapRef: React.RefObject<HTMLDivElement | null>; focusRef: React.RefObject<{ target: THREE.Vector3; dist: number; lightK?: number }> }) {
  const rig = useRef({ p: new THREE.Vector3(9, 21, 25), t: new THREE.Vector3(-5, 0, -1), dx: 0, dy: 0, init: false });
  const path = useMemo(() => {
    const c = new THREE.Vector3();
    pins.forEach((p) => c.add(p.p));
    c.multiplyScalar(1 / Math.max(pins.length, 1));
    const pos = [new THREE.Vector3(c.x + 4.5, 10.5, c.z + 14.5)];
    const tgt = [new THREE.Vector3(c.x - 3.4, 0, c.z - 0.6)];
    pins.forEach((pin, i) => {
      // fly in low along the street nearest to the location, towards it: a drone pass between the towers
      const px = pin.p.x;
      const py = -pin.p.z;
      let best = 1e9;
      let bx = 1;
      let by = 0;
      for (const road of city.roads) {
        const c = road[0];
        if (c > 2) continue;
        for (let k = 1; k + 3 < road.length; k += 2) {
          const x0 = road[k], y0 = road[k + 1];
          const dx = road[k + 2] - x0, dy = road[k + 3] - y0;
          const l2 = dx * dx + dy * dy;
          if (l2 < 1e-9) continue;
          const t = clamp(((px - x0) * dx + (py - y0) * dy) / l2);
          const d = Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t)) - (c === 0 ? 0.03 : c === 1 ? 0.015 : 0);
          if (d < best) {
            best = d;
            bx = dx;
            by = dy;
          }
        }
      }
      const l = Math.hypot(bx, by) || 1;
      const dir = new THREE.Vector3(bx / l, 0, -by / l);
      // face the next place (the last one faces back toward the previous)
      const other = pins[i + 1] ?? pins[i - 1] ?? pin;
      const toward = new THREE.Vector3(other.p.x - pin.p.x, 0, other.p.z - pin.p.z).multiplyScalar(pins[i + 1] ? 1 : -1);
      if (dir.dot(toward) < 0) dir.negate();
      const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(i % 2 ? 0.07 : -0.07);
      pos.push(new THREE.Vector3(px - dir.x * 0.72 + side.x, pin.p.y + 0.19, pin.p.z - dir.z * 0.72 + side.z));
      tgt.push(new THREE.Vector3(px + dir.x * 0.32, pin.p.y + 0.1, pin.p.z + dir.z * 0.32));
    });
    return { pos: new THREE.CatmullRomCurve3(pos, false, "catmullrom", 0.5), tgt: new THREE.CatmullRomCurve3(tgt, false, "catmullrom", 0.5) };
  }, [pins]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    stepSeries();
    const wrap = wrapRef.current;
    if (wrap) wrap.style.opacity = String(clamp((seriesStage.q - 0.55) / 0.35));

    const n = pins.length;
    const uu = clamp(seriesStage.uu, 0, n);
    const fr = uu - Math.floor(uu);
    const bulge = Math.sin(Math.PI * fr);
    const pk = path.pos.getPoint(n ? uu / n : 0);
    const tk = path.tgt.getPoint(n ? uu / n : 0);
    const r = rig.current;
    r.dx += (seriesStage.dragX - r.dx) * (1 - Math.exp(-dt * 6));
    r.dy += (seriesStage.dragY - r.dy) * (1 - Math.exp(-dt * 6));
    if (!r.init && n) {
      r.init = true;
      r.p.copy(pk);
      r.t.copy(tk);
    }
    const gp = new THREE.Vector3(pk.x + r.dx * 2.4 + state.pointer.x * 0.12, pk.y + bulge * 4.2 + r.dy * 0.9 + state.pointer.y * 0.06, pk.z + bulge * 2.2);
    // keep a clear line of sight: if a hill stands between the camera and what it looks at, rise over it
    let lift = 0;
    for (let k = 1; k <= 10; k++) {
      const fr2 = k / 10;
      const lx = gp.x + (tk.x - gp.x) * fr2;
      const lz = gp.z + (tk.z - gp.z) * fr2;
      const ly = gp.y + (tk.y - gp.y) * fr2;
      const deficit = ground(lx, -lz) + 0.05 - ly;
      if (deficit > 0) lift = Math.max(lift, Math.min(deficit / (1 - fr2 + 0.15), 1.2));
    }
    gp.y += lift;
    // ...and never sit inside a hillside beside the camera
    let ring = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ring = Math.max(ring, ground(gp.x + Math.cos(a) * 0.5, -(gp.z + Math.sin(a) * 0.5)));
    }
    gp.y = Math.max(gp.y, ring + 0.1);
    const f = 1 - Math.exp(-dt * 6);
    r.p.lerp(gp, f);
    r.t.lerp(tk, f);
    // never dip under the ground
    const gy = ground(r.p.x, -r.p.z) + 0.07;
    if (r.p.y < gy) r.p.y = gy;
    const cam = state.camera as THREE.PerspectiveCamera;
    cam.position.copy(r.p);
    camPos.copy(r.p);
    cam.up.set(Math.sin(Math.sin(state.clock.elapsedTime * 0.4) * 0.004 + (tk.x - r.t.x) * 0.02), 1, 0).normalize();
    cam.lookAt(r.t);
    const fov = 50 + 9 * clamp(uu); // wide when low among the towers
    const fovNow = fov + Math.sin(Math.PI * fr) * 4;
    if (Math.abs(cam.fov - fovNow) > 0.02) {
      cam.fov = fovNow;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    focusRef.current.target.copy(r.t);
    focusRef.current.dist = r.p.distanceTo(r.t);
    // the terrain's blurry light map would swamp the real streets up close, so it dims as the camera comes down
    focusRef.current.lightK = 0.1 + 0.9 * clamp((focusRef.current.dist - 2) / 10);

    // DOM episode markers
    const labels = seriesStage.labels;
    const { width, height } = state.size;
    const show = clamp((seriesStage.q - 0.9) / 0.1);
    const v = new THREE.Vector3();
    pins.forEach((pin, i) => {
      const el = labels[i];
      if (!el) return;
      const far = clamp(camPos.distanceTo(pin.p) / 5, 1, 5);
      v.set(pin.p.x, pin.p.y + 0.92 * far, pin.p.z).project(cam);
      const sx = (v.x * 0.5 + 0.5) * width;
      const sy = (-v.y * 0.5 + 0.5) * height;
      const underTitle = width >= 768 && sx < 470 && sy > 110 && sy < 660 && seriesStage.titleVis > 0.25;
      const ok = show > 0.05 && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && !underTitle;
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = ok ? String(show) : "0";
      el.style.pointerEvents = ok ? "auto" : "none";
    });
  });
  return null;
}

// ------------------------------------------------------------------ sky + bloom
const SKY_VERT = `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAG = `precision highp float; varying vec3 vDir; uniform float uTime;
float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.2, 1.0);
  vec3 top = vec3(0.012, 0.022, 0.05);
  vec3 mid = vec3(0.03, 0.075, 0.13);
  vec3 col = mix(mid, top, pow(clamp(h * 1.6, 0.0, 1.0), 0.6));
  col += vec3(0.30, 0.15, 0.07) * pow(1.0 - abs(d.y), 22.0) * 0.55;          // warm city glow on the horizon
  col += vec3(0.05, 0.16, 0.24) * pow(1.0 - abs(d.y), 7.0) * 0.5;
  vec3 g = floor(d * 260.0);
  float st = step(0.9985, hash(g)) * smoothstep(0.1, 0.5, d.y) * (0.6 + 0.4 * sin(uTime * 2.0 + hash(g + 1.0) * 30.0));
  col += vec3(0.8, 0.9, 1.0) * st;
  gl_FragColor = vec4(col, 1.0);
}`;

export function Sky() {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.ShaderMaterial>(null);
  useFrame((s) => {
    if (ref.current) ref.current.position.copy(s.camera.position);
    if (mat.current) mat.current.uniforms.uTime.value = s.clock.elapsedTime;
  });
  return (
    <mesh ref={ref} renderOrder={-100} frustumCulled={false}>
      <sphereGeometry args={[80, 32, 16]} />
      <shaderMaterial ref={mat} vertexShader={SKY_VERT} fragmentShader={SKY_FRAG} uniforms={{ uTime: { value: 0 } }} side={THREE.BackSide} depthWrite={false} depthTest={false} />
    </mesh>
  );
}

// ------------------------------------------------------------------ mist, embers
const MIST_VERT = `varying vec3 vWorld; void main(){ vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }`;
const MIST_FRAG = `precision highp float;
varying vec3 vWorld; uniform vec3 uCam; uniform float uTime; uniform float uAmount; uniform float uY; uniform float uScale; uniform vec3 uTint;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main(){
  vec2 p = vWorld.xz * uScale + vec2(uTime * 0.018, uTime * 0.011);
  float n = fbm(p) * 0.7 + fbm(p * 2.3 + 7.0) * 0.5;
  float a = smoothstep(0.34, 0.8, n) * uAmount;
  a *= smoothstep(0.0, 0.3, abs(uCam.y - uY));                 // thin out as the camera passes through the layer
  a *= 1.0 - smoothstep(9.0, 28.0, length(vWorld.xz - uCam.xz)); // and with distance
  gl_FragColor = vec4(uTint, a);
}`;

export function Mist({ y, amount, scale, tint, camPos }: { y: number; amount: number; scale: number; tint: [number, number, number]; camPos: THREE.Vector3 }) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({ uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uAmount: { value: amount }, uY: { value: y }, uScale: { value: scale }, uTint: { value: new THREE.Vector3(...tint) } }),
    [amount, y, scale, tint],
  );
  useFrame((s) => {
    if (!mat.current) return;
    mat.current.uniforms.uTime.value = s.clock.elapsedTime;
    mat.current.uniforms.uCam.value.copy(camPos);
  });
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5} frustumCulled={false}>
      <planeGeometry args={[90, 90]} />
      <shaderMaterial ref={mat} vertexShader={MIST_VERT} fragmentShader={MIST_FRAG} uniforms={uniforms} transparent depthWrite={false} />
    </mesh>
  );
}

/** Warm sparks drifting through the air around the camera: depth cues while it moves. */
export function Embers({ camPos }: { camPos: THREE.Vector3 }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (g.current) g.current.position.copy(camPos);
  });
  return (
    <group ref={g}>
      <Sparkles count={110} scale={[4.5, 1.6, 4.5]} size={3.2} speed={0.25} opacity={0.55} color="#ffc27a" noise={[0.3, 0.6, 0.3]} />
    </group>
  );
}

// the cinematic grade: teal shadows, warm highlights, a little lens fringe, vignette and film grain
const GRADE = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 c = vUv - 0.5;
  float r2 = dot(c, c);
  vec2 off = c * r2 * 0.012;                                   // chromatic fringe grows toward the edges
  vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col * vec3(0.9, 1.0, 1.12), col * vec3(1.1, 1.0, 0.9), smoothstep(0.15, 0.7, lum));  // teal shadows, warm lights
  col = (col - 0.5) * 1.12 + 0.5;
  col *= 1.0 - smoothstep(0.18, 0.62, r2) * 0.62;               // vignette
  col += (hash(vUv * uRes + fract(uTime) * 91.0) - 0.5) * 0.04; // grain
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`,
};

/** Soft glow around the brightest lights: windows, streets, beams. */
export function Bloom() {
  const { gl, scene, camera, size } = useThree();
  const gradeRef = useRef<ShaderPass | null>(null);
  const composer = useMemo(() => {
    const c = new EffectComposer(gl);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(size.width, size.height), 0.5, 0.45, 0.78));
    const grade = new ShaderPass(GRADE);
    gradeRef.current = grade;
    c.addPass(grade);
    return c;
  }, [gl, scene, camera]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size]);
  useEffect(() => () => composer.dispose(), [composer]);
  useFrame((s) => {
    const g = gradeRef.current;
    if (g) {
      g.uniforms.uTime.value = s.clock.elapsedTime;
      g.uniforms.uRes.value.set(size.width, size.height);
    }
    composer.render();
  }, 1);
  return null;
}

function World({ lite, wrapRef }: { lite: boolean; wrapRef: React.RefObject<HTMLDivElement | null> }) {
  const map = useMemo(() => getMap(lite), [lite]);
  const glow = useMemo(() => glowTexture(), []);
  const ground = useMemo(() => makeGround(map, lite), [map, lite]);
  const focusRef = useRef<{ target: THREE.Vector3; dist: number; lightK?: number }>({ target: new THREE.Vector3(), dist: 30 });
  const camPos = useMemo(() => new THREE.Vector3(9, 21, 25), []);
  const pins = useMemo<Pin[]>(
    () =>
      episodes.map((e) => {
        const [x, y] = project(e.geo.lat, e.geo.lon);
        return { p: new THREE.Vector3(x, ground(x, y), -y), color: new THREE.Color(e.color) };
      }),
    [ground],
  );
  const route = useMemo(() => new THREE.CatmullRomCurve3(pins.map((p) => new THREE.Vector3(p.p.x, p.p.y + 0.05, p.p.z)), false, "catmullrom", 0.5).getPoints(220), [pins]);
  const routeRef = useRef<{ material: { dashOffset: number } } | null>(null);
  useFrame((_, dt) => {
    if (routeRef.current) routeRef.current.material.dashOffset -= dt * 0.18;
  });
  useEffect(() => () => glow.dispose(), [glow]);

  return (
    <>
      <color attach="background" args={["#04070c"]} />
      <Sky />
      <Terrain map={map} focusRef={focusRef} lite={lite} />
      <Buildings map={map} ground={ground} lite={lite} />
      <Streets ground={ground} />
      <Ships map={map} glow={glow} />
      <Line
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ref={routeRef as any}
        points={route}
        color="#7fe9ff"
        lineWidth={1.6}
        dashed
        dashSize={0.18}
        gapSize={0.12}
        transparent
        opacity={0.8}
      />
      {pins.map((pin, i) => (
        <Beacon key={i} pin={pin} i={i} camPos={camPos} />
      ))}
      <Mist y={0.3} amount={0.5} scale={0.62} tint={[0.5, 0.33, 0.2]} camPos={camPos} />
      <Mist y={0.95} amount={0.4} scale={0.45} tint={[0.3, 0.42, 0.55]} camPos={camPos} />
      <Mist y={2.7} amount={0.34} scale={0.3} tint={[0.32, 0.45, 0.62]} camPos={camPos} />
      {!lite && <Embers camPos={camPos} />}
      <Rig pins={pins} ground={ground} camPos={camPos} wrapRef={wrapRef} focusRef={focusRef} />
      {!lite && <Bloom />}
    </>
  );
}

export default function VizagCity({ active, lite, wrapRef }: { active: boolean; lite: boolean; wrapRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, lite ? 1 : 1.5]}
      camera={{ position: [9, 21, 25], fov: 52, near: 0.01, far: 120 }}
      gl={{ antialias: false, powerPreference: "high-performance" }}
    >
      <Suspense fallback={null}>
        <World lite={lite} wrapRef={wrapRef} />
      </Suspense>
    </Canvas>
  );
}

/**
 * The deep-dive layer for the classic night map: real OpenStreetMap towers and glowing streets that rise out of the terrain
 * as the camera descends toward an episode. They are geometry, not pictures, so they stay razor sharp at any zoom.
 */
export function CityDetail({ lite }: { lite: boolean }) {
  const map = useMemo(() => getMap(lite), [lite]);
  const ground = useMemo(() => makeGround(map, lite), [map, lite]);
  const rise = useRef(0);
  useFrame((s) => {
    const h = s.camera.position.y;
    const k = clamp((6.5 - h) / 4.2);
    rise.current += (k - rise.current) * 0.12;
  });
  const camPos = useMemo(() => new THREE.Vector3(), []);
  useFrame((st) => camPos.copy(st.camera.position));
  return (
    <>
      <Sky />
      <Buildings map={map} ground={ground} lite={lite} rise={rise} />
      <Streets ground={ground} rise={rise} />
      <Mist y={0.35} amount={0.45} scale={0.5} tint={[0.5, 0.33, 0.2]} camPos={camPos} />
      <Mist y={1.3} amount={0.36} scale={0.38} tint={[0.3, 0.42, 0.55]} camPos={camPos} />
      {!lite && <Embers camPos={camPos} />}
      {!lite && <Bloom />}
    </>
  );
}
