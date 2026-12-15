"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, Sparkles } from "@react-three/drei";

/**
 * Opening title sequence in real 3D: a steel film reel spins, a strip of film unspools off its bottom and runs to the right (the reel turns clockwise) in a long wave,
 * then the camera pushes straight through the reel's centre and the website is revealed through that opening.
 */
const T_ZOOM = 2.3; // when the push-in starts
const D_ZOOM = 1.5; // push-in length
const T_END = T_ZOOM + D_ZOOM;
const L = 18; // film length (world units; reel radius = 1)
const FILM_W = 0.27;
const HOLE_R = 0.3; // radius of the reel's centre opening

const smooth = (x: number) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * (3 - 2 * t);
};
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const lerp = THREE.MathUtils.lerp;

/** Film strip artwork: perforations are real holes (transparent), frames are tiny night-city stills. */
function makeFilmTexture() {
  const c = document.createElement("canvas");
  c.width = 1280;
  c.height = 272;
  const g = c.getContext("2d")!;
  g.fillStyle = "#15110d";
  g.fillRect(0, 0, c.width, c.height);
  // faint edge printing
  g.fillStyle = "rgba(255,170,70,0.5)";
  g.font = "bold 15px monospace";
  for (let i = 0; i < 4; i++) {
    g.fillText(`> ${24 + i}`, i * 320 + 22, 38);
    g.fillText(`${24 + i}A`, i * 320 + 200, 244);
  }
  // frames
  const skies: [string, string, string][] = [
    ["#0a2540", "#1f7fa8", "#ffb066"],
    ["#2b1237", "#c4553b", "#ffd08a"],
    ["#06202c", "#0f6f86", "#9fe9ff"],
    ["#1a1236", "#6a3d8c", "#ff9a6a"],
  ];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 4; i++) {
    const x = i * 320 + 20;
    const y = 50;
    const w = 280;
    const h = 172;
    const [a, b, d] = skies[i];
    const grad = g.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, a);
    grad.addColorStop(0.65, b);
    grad.addColorStop(1, d);
    g.fillStyle = grad;
    g.fillRect(x, y, w, h);
    // sun / moon
    g.fillStyle = "rgba(255,240,210,0.9)";
    g.beginPath();
    g.arc(x + 70 + i * 40, y + 62, 17, 0, 7);
    g.fill();
    // skyline
    g.fillStyle = "#06090e";
    let bx = x;
    while (bx < x + w) {
      const bw = 14 + rnd() * 26;
      const bh = 26 + rnd() * 70;
      g.fillRect(bx, y + h - bh, Math.min(bw, x + w - bx), bh);
      bx += bw + 2;
    }
    g.fillStyle = "rgba(255,200,110,0.85)";
    for (let k = 0; k < 40; k++) g.fillRect(x + rnd() * w, y + h - 6 - rnd() * 60, 2, 2);
  }
  // perforations -> transparent holes
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 32; i++) {
    const px = i * 40 + 13;
    for (const py of [10, 238]) {
      g.beginPath();
      g.roundRect(px, py, 16, 22, 4);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.repeat.set((L + ARC) / 1.6, 1);
  return t;
}

const ARC = 0;

/** The film leaves from inside the gap between the two flanges, at the bottom of the reel, heading right. */
function stripPoint(d: number, out: THREE.Vector3) {
  const env = 1 - Math.exp(-d * 0.6);
  return out.set(d + 0.3, -0.8 + 0.6 * Math.sin(d * 0.62) * env, 1.0 * Math.sin(d * 0.33 + 0.6) * env);
}

function buildStrip(segs: number) {
  const pos = new Float32Array((segs + 1) * 2 * 3);
  const uv = new Float32Array((segs + 1) * 2 * 2);
  const idx: number[] = [];
  const P = new THREE.Vector3();
  const P2 = new THREE.Vector3();
  const T = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);
  const B0 = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const d = (i / segs) * (L + ARC);
    stripPoint(d, P);
    stripPoint(d + 0.01, P2);
    T.copy(P2).sub(P).normalize();
    B0.copy(Z).addScaledVector(T, -Z.dot(T)).normalize();
    N.crossVectors(T, B0);
    const tw = Math.max(d - ARC, 0) * 0.5;
    B.copy(B0).multiplyScalar(Math.cos(tw)).addScaledVector(N, Math.sin(tw));
    for (let s = 0; s < 2; s++) {
      const k = (i * 2 + s) * 3;
      const sign = s ? 1 : -1;
      pos[k] = P.x + B.x * sign * (FILM_W / 2);
      pos[k + 1] = P.y + B.y * sign * (FILM_W / 2);
      pos[k + 2] = P.z + B.z * sign * (FILM_W / 2);
      uv[(i * 2 + s) * 2] = i / segs;
      uv[(i * 2 + s) * 2 + 1] = s ? 0 : 1;
    }
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function flangeGeometry() {
  const s = new THREE.Shape();
  s.absarc(0, 0, 1, 0, Math.PI * 2, false);
  const centre = new THREE.Path();
  centre.absarc(0, 0, HOLE_R, 0, Math.PI * 2, true);
  s.holes.push(centre);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const h = new THREE.Path();
    h.absarc(Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0.16, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.04,
    curveSegments: 56,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 3,
  });
}

function ringGeometry(r0: number, r1: number, depth: number) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r1, 0, Math.PI * 2, false);
  const h = new THREE.Path();
  h.absarc(0, 0, r0, 0, Math.PI * 2, true);
  s.holes.push(h);
  return new THREE.ExtrudeGeometry(s, { depth, curveSegments: 64, bevelEnabled: false });
}

interface Refs {
  fade: HTMLDivElement | null;
  wrap: HTMLDivElement | null;
}

const BACKDROP_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// Night-blue backdrop with a circular hole (the reel's centre opening): alpha 0 inside the hole shows the website.
const BACKDROP_FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes; uniform vec2 uC; uniform float uR;
void main(){
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  float a = smoothstep(uR - 1.5, uR, length(p - uC));
  float g = smoothstep(0.0, 0.62, length((vUv - vec2(0.58, 0.48)) * vec2(1.25, 1.0)));
  vec3 col = mix(vec3(0.050, 0.165, 0.227), vec3(0.020, 0.031, 0.051), g);
  gl_FragColor = vec4(col, a);
}`;

function Scene({ refs, onDone, onRelease, go, lite }: { refs: Refs; onDone: () => void; onRelease: () => void; go: boolean; lite: boolean }) {
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  }, [go]);
  const warm = useRef(0);
  const started = useRef(false);
  const backdrop = useMemo(
    () => ({ uRes: { value: new THREE.Vector2(1, 1) }, uC: { value: new THREE.Vector2(0, 0) }, uR: { value: 0 } }),
    [],
  );
  const reel = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const roll = useRef<THREE.Mesh>(null);
  const t = useRef(0);
  const finished = useRef(false);
  const released = useRef(false);
  const key = useRef<THREE.DirectionalLight>(null);
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), look: new THREE.Vector3() }), []);

  const segs = lite ? 320 : 640;
  const stripGeo = useMemo(() => buildStrip(segs), [segs]);
  const filmTex = useMemo(() => makeFilmTexture(), []);
  const flange = useMemo(() => flangeGeometry(), []);
  const rollGeo = useMemo(() => ringGeometry(0.31, 0.8, 0.31), []);
  useEffect(
    () => () => {
      stripGeo.dispose();
      filmTex.dispose();
      flange.dispose();
      rollGeo.dispose();
    },
    [stripGeo, filmTex, flange, rollGeo],
  );

  useFrame((state, delta) => {
    // Hold the clock at zero until the hero scene has compiled and this scene has drawn a couple of frames,
    // so shader-compile hitches land on the black screen, not on the animation.
    let dt = 0;
    if (goRef.current && warm.current >= 3) dt = Math.min(delta, 1 / 30);
    else warm.current++;
    t.current += dt;
    const tt = t.current;
    if (dt > 0 && !started.current) {
      started.current = true;
      if (refs.fade) refs.fade.style.opacity = "0";
    }
    const cam = state.camera as THREE.PerspectiveCamera;
    const { width, height } = state.size;
    const ar = width / height;
    const k = ar < 1 ? 1.9 : 1;

    // --- reel + film motion
    const ramp = smooth(tt / 0.7);
    const p = clamp01((tt - T_ZOOM) / D_ZOOM);
    const w = 2.1 * ramp * (1 - 0.45 * p);
    if (spin.current) spin.current.rotation.z -= dt * w;
    const g = smooth((tt - 0.2) / 2.0);
    stripGeo.setDrawRange(0, Math.floor(g * segs) * 6);
    filmTex.offset.x -= dt * 0.55 * ramp;
    if (roll.current) roll.current.scale.set(1 - 0.1 * g, 1 - 0.1 * g, 1);
    if (reel.current) {
      reel.current.rotation.y = -0.5 * (1 - smooth(p / 0.45));
      reel.current.rotation.x = Math.sin(tt * 0.8) * 0.035 * (1 - p); // faint precession, like a real spinning reel
    }
    if (key.current) key.current.position.set(-3 + Math.sin(tt * 0.55) * 3, 4, 6); // light slowly sweeping the steel
    if (!released.current && tt >= T_ZOOM - 0.4) {
      released.current = true;
      onRelease();
    }

    // --- camera
    const u = smooth(tt / T_ZOOM);
    const cx = lerp(1.5, 0.8, u) * k;
    const cz = lerp(7.2, 5.4, u) * k;
    const ez = Math.pow(p, 2.4);
    const lead = smooth(p / 0.35);
    // slight handheld drift while the shot is wide, settling as the push-in locks onto the axis
    const drift = 1 - lead;
    const hx = (Math.sin(tt * 0.7) * 0.07 + Math.sin(tt * 1.9) * 0.015) * drift;
    const hy = (Math.sin(tt * 0.9 + 1) * 0.04 + Math.sin(tt * 2.3) * 0.01) * drift;
    cam.position.set(lerp(cx, 0, lead) + hx, lerp(lerp(0.5, 0.35, u), 0, lead) + hy, lerp(cz, -1.7, ez));
    tmp.look.set(lerp(lerp(2.4, 1.15, u) * (k > 1 ? 0.35 : 1), 0, lead), lerp(0.2, 0, lead), lerp(0, -6, lead));
    cam.lookAt(tmp.look);
    const fov = lerp(34, 58, ez);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();

    // --- the website shows through the reel's centre opening: the mask follows its projected circle
    let r = 0;
    let sx = width / 2;
    let sy = height / 2;
    if (reel.current) {
      reel.current.updateWorldMatrix(true, true);
      tmp.a.set(0, 0, 0.24);
      tmp.b.set(HOLE_R, 0, 0.24);
      reel.current.localToWorld(tmp.a);
      reel.current.localToWorld(tmp.b);
      tmp.a.project(cam);
      tmp.b.project(cam);
      const ax = (tmp.a.x * 0.5 + 0.5) * width;
      const ay = (-tmp.a.y * 0.5 + 0.5) * height;
      const bx = (tmp.b.x * 0.5 + 0.5) * width;
      const by = (-tmp.b.y * 0.5 + 0.5) * height;
      sx = ax;
      sy = ay;
      r = Math.hypot(bx - ax, by - ay);
    }
    const diag = Math.hypot(width, height);
    const open = smooth((tt - T_ZOOM) / 0.8);
    r = cam.position.z < 1.2 ? diag : Math.min(r * open, diag);
    const { wrap } = refs;
    backdrop.uRes.value.set(width, height);
    backdrop.uC.value.set(sx, sy);
    backdrop.uR.value = r;
    if (wrap && tt > T_END - 0.4) wrap.style.opacity = String(1 - smooth((tt - (T_END - 0.3)) / 0.3));

    if (tt >= T_END && !finished.current) {
      finished.current = true;
      onDone();
    }
  });

  return (
    <>
      {/* drawn first, with alpha blending even though it is "opaque", so it sits under the reel */}
      <mesh renderOrder={-10} frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          uniforms={backdrop}
          vertexShader={BACKDROP_VERT}
          fragmentShader={BACKDROP_FRAG}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
          blending={THREE.CustomBlending}
          blendSrc={THREE.SrcAlphaFactor}
          blendDst={THREE.OneMinusSrcAlphaFactor}
          blendSrcAlpha={THREE.OneFactor}
          blendDstAlpha={THREE.OneMinusSrcAlphaFactor}
        />
      </mesh>
      <ambientLight intensity={0.05} />
      <directionalLight ref={key} position={[-3, 4, 6]} intensity={1.1} color="#7fe6ff" />
      <directionalLight position={[5, -1, 4]} intensity={0.45} color="#ffb070" />
            <Environment resolution={128} background={false}>
        <Lightformer form="rect" intensity={2.2} position={[0, 5, 3]} scale={[10, 2, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={1.6} position={[-5, 0, 2]} scale={[2, 8, 1]} color="#4de1ff" />
        <Lightformer form="rect" intensity={0.8} position={[5, -1, 2]} scale={[2, 6, 1]} color="#d6ecff" />
        <Lightformer form="ring" intensity={2} position={[0, 0, -4]} scale={4} color="#ffffff" />
      </Environment>

      <group ref={reel}>
        <group ref={spin}>
          <mesh geometry={flange} position={[0, 0, 0.17]}>
            <meshStandardMaterial color="#a3aeba" metalness={1} roughness={0.32} envMapIntensity={1} />
          </mesh>
          <mesh geometry={flange} position={[0, 0, -0.21]}>
            <meshStandardMaterial color="#a3aeba" metalness={1} roughness={0.32} envMapIntensity={1} />
          </mesh>
          {/* orange tab on the rim: makes the spin direction readable */}
          <mesh position={[0, 0.9, 0.2]}>
            <boxGeometry args={[0.1, 0.16, 0.07]} />
            <meshStandardMaterial color="#ff7a1a" emissive="#ff5a00" emissiveIntensity={0.8} roughness={0.5} />
          </mesh>
          {/* hub tube: the opening the camera flies through */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[HOLE_R, HOLE_R, 0.42, 64, 1, true]} />
            <meshStandardMaterial color="#8d97a1" metalness={1} roughness={0.4} side={THREE.DoubleSide} envMapIntensity={1.2} />
          </mesh>
          {/* wound film */}
          <mesh ref={roll} geometry={rollGeo} position={[0, 0, -0.155]}>
            <meshStandardMaterial color="#1b130c" metalness={0.15} roughness={0.55} envMapIntensity={0.6} />
          </mesh>
          {[0.42, 0.52, 0.62, 0.72].map((rr) => (
            <mesh key={rr} position={[0, 0, 0.158]}>
              <torusGeometry args={[rr, 0.0035, 6, 96]} />
              <meshBasicMaterial color="#3a2a1a" />
            </mesh>
          ))}
        </group>
        <mesh geometry={stripGeo}>
          <meshStandardMaterial
            map={filmTex}
            emissiveMap={filmTex}
            emissive="#ffffff"
            emissiveIntensity={0.55}
            alphaTest={0.5}
            side={THREE.DoubleSide}
            metalness={0.1}
            roughness={0.5}
          />
        </mesh>
      </group>
      {!lite && <Sparkles count={50} scale={[16, 7, 5]} size={2.2} speed={0.25} opacity={0.5} color="#9fe9ff" />}
    </>
  );
}

export default function ReelIntro({ onDone, onRelease, go, lite }: { onDone: () => void; onRelease: () => void; go: boolean; lite: boolean }) {
  const refs = useRef<Refs>({ fade: null, wrap: null });
  return (
    <div aria-hidden className="fixed inset-0 z-[90]">
      <div
        ref={(el) => {
          refs.current.wrap = el;
        }}
        className="absolute inset-0"
      >
        <Canvas
          dpr={[1, lite ? 1 : 1.5]}
          camera={{ position: [1.5, 0.5, 7.2], fov: 34, near: 0.05, far: 60 }}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        >
          <Scene refs={refs.current} onDone={onDone} onRelease={onRelease} go={go} lite={lite} />
        </Canvas>
        <div ref={(el) => { refs.current.fade = el; }} className="pointer-events-none absolute inset-0 bg-bg transition-opacity duration-[900ms] ease-out" />
        {/* lens vignette */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.65)_100%)]" />
      </div>
    </div>
  );
}
