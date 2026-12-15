"use client";
import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { introGate } from "@/lib/intro";

const vert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
`;

const common = /* glsl */ `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
`;

// Night bay with a lit coastal city (right) and mountains (left).
const cityFrag = /* glsl */ `
varying vec2 vUv; uniform float uTime;
${common}
void main(){
  vec2 uv = vUv; float t = uTime;
  float hor = .5;
  vec3 col = mix(vec3(.01,.03,.08), vec3(.04,.17,.28), smoothstep(1.,hor,uv.y));
  col += vec3(.95,.4,.12) * .22 * exp(-pow((uv.y-hor)*7., 2.));
  // mountains
  float mt = hor + .06*vnoise(vec2(uv.x*5.,3.)) + .06*smoothstep(.55,.0,uv.x);
  if (uv.y < mt && uv.y > hor-.03) col = vec3(.008,.02,.035);
  float shore = .55 + .1*sin(uv.y*6.+1.) + (hor-uv.y)*.55;
  bool land = uv.x > shore && uv.y < hor + .02;
  if (uv.y < hor) {
    float d = hor - uv.y;
    col = mix(vec3(.02,.09,.16), vec3(0.,.015,.04), clamp(d*2.2,0.,1.));
    float r = vnoise(vec2(uv.x*70., uv.y*9. + t*.4));
    col += vec3(.95,.5,.16) * smoothstep(.55,1.,r) * .07 * exp(-d*3.) * smoothstep(.3,.8,uv.x);
    // ships
    vec2 sc = floor(vec2(uv.x*38., uv.y*20.));
    float sh = step(.93, hash(sc)) * step(.1,uv.y) * step(uv.x,shore);
    vec2 sf = fract(vec2(uv.x*38., uv.y*20.)) - .5;
    col += vec3(1.,.55,.2) * sh * smoothstep(.2,0.,length(sf)) * (.6+.4*sin(t*2.+hash(sc)*30.));
  }
  if (land) {
    col = vec3(.015,.03,.045);
    vec2 g = uv * vec2(190., 110.);
    vec2 cell = floor(g); vec2 f = fract(g) - .5;
    float near = exp(-(uv.x - shore) * 7.);
    float thr = .8 - .3*near - .1*(1.-uv.y);
    float on = step(thr, hash(cell));
    float tw = .65 + .35*sin(t*1.5 + hash(cell+3.)*40.);
    vec3 lc = mix(vec3(1.,.72,.38), vec3(.7,.9,1.), step(.8,hash(cell+7.)));
    col += lc * on * smoothstep(.34,0.,length(f)) * tw * (.5 + near);
    col += vec3(1.,.45,.15) * smoothstep(.012,0.,abs(uv.x-shore-.006)) * .8;
    col += vec3(.05,.12,.2) * near * .3;
  }
  // low mist drifting over the bay
  float mist = vnoise(vec2(uv.x*3. + t*.02, uv.y*14.)) * vnoise(vec2(uv.x*7. - t*.03, uv.y*30.));
  col += vec3(.12,.28,.4) * mist * exp(-pow((uv.y-hor+.02)*7., 2.)) * .7;
  // storm clouds with rare distant lightning
  if (uv.y > hor) {
    float cl = vnoise(vec2(uv.x*3. + t*.01, uv.y*6.)) * .6 + vnoise(vec2(uv.x*8. - t*.02, uv.y*14.)) * .4;
    float fl = pow(max(0., sin(t*.9) * sin(t*.37 + 1.3)), 24.);
    col += vec3(.5,.65,.9) * cl * smoothstep(.45,.9,uv.y) * (.07 + fl*.9) * (uv.y - hor + .1);
  }
  col += vec3(.0,.12,.2) * smoothstep(.9,.2,length(uv-vec2(.5,.35))) * .35;
  gl_FragColor = vec4(col, 1.);
}
`;

// Holographic city table: grid, radar sweep, rings and map dots.
const holoFrag = /* glsl */ `
varying vec2 vUv; uniform float uTime;
${common}
void main(){
  vec2 p = vUv - .5; float r = length(p)*2.;
  if (r > 1.) discard;
  vec2 g = abs(fract(p*16.) - .5);
  float line = smoothstep(.45,.5,max(g.x,g.y));
  float ang = atan(p.y,p.x)/6.28318;
  float trail = pow(fract(ang - uTime*.18), 9.);
  float ring = smoothstep(.02,0.,abs(r-.97)) + smoothstep(.015,0.,abs(r-.62))*.6 + smoothstep(.012,0.,abs(r-.3))*.4;
  vec2 cell = floor(p*40.); vec2 f = fract(p*40.) - .5;
  float dots = step(.9, hash(cell)) * smoothstep(.3,0.,length(f)) * step(r,.9) * (.5+.5*sin(uTime*2.+hash(cell)*30.));
  vec3 col = vec3(.2,.85,1.) * (line*.3 + trail*.6 + ring) + vec3(1.,.6,.25) * dots;
  float a = (line*.28 + trail*.5 + ring + dots) * (1. - r*.35) + .07;
  gl_FragColor = vec4(col, clamp(a,0.,1.));
}
`;

// Procedural "footage" for posters and holo cards.
const footFrag = /* glsl */ `
varying vec2 vUv; uniform float uTime; uniform float uSeed; uniform float uAspect;
${common}
void main(){
  vec2 uv = vUv; vec2 p = (uv-.5)*vec2(uAspect,1.);
  float t = uTime*.2 + uSeed*10.;
  float v = sin(p.x*3.+t)+sin(p.y*4.-t*1.3)+sin((p.x+p.y)*5.+t*.7)+sin(length(p-vec2(sin(t),cos(t*.8))*.4)*8.-t*2.);
  v = v*.25+.5;
  vec3 col = mix(vec3(.03,.08,.18), vec3(.2,.8,1.), smoothstep(.2,.95,v));
  col = mix(col, vec3(1.,.5,.2), smoothstep(.7,1.,sin(uSeed*40.+v*3.)*.5+.5)*.5);
  col *= .45 + .55*smoothstep(.95,.15,length(uv-.5)*1.5);
  col += (hash(uv*420.+fract(uTime))-.5)*.07;
  float edge = smoothstep(.03,0.,min(min(uv.x,1.-uv.x), min(uv.y,1.-uv.y)));
  col += vec3(.3,.9,1.)*edge*.7;
  gl_FragColor = vec4(col, 1.);
}
`;

function useTime<T extends THREE.ShaderMaterial>(paused: boolean) {
  const ref = useRef<T>(null);
  useFrame((s) => {
    if (ref.current && !paused) ref.current.uniforms.uTime.value = s.clock.elapsedTime;
  });
  return ref;
}

function City({ paused }: { paused: boolean }) {
  const ref = useTime<THREE.ShaderMaterial>(paused);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  return (
    <mesh position={[0, 1, -16]}>
      <planeGeometry args={[46, 26]} />
      <shaderMaterial ref={ref} uniforms={uniforms} vertexShader={vert} fragmentShader={cityFrag} />
    </mesh>
  );
}

// Volumetric light shafts through the window gaps.
const shaftFrag = /* glsl */ `
varying vec2 vUv; uniform float uTime; uniform float uSeed;
void main(){
  float side = 1. - pow(abs(vUv.x - .5) * 2., 1.6);
  float fall = pow(vUv.y, 1.3);
  float flick = .75 + .25 * sin(uTime*.5 + uSeed*6.);
  float a = side * fall * flick * .16;
  gl_FragColor = vec4(vec3(.45,.85,1.) * a, a);
}
`;

function Shafts({ paused }: { paused: boolean }) {
  const refs = [useTime<THREE.ShaderMaterial>(paused), useTime<THREE.ShaderMaterial>(paused), useTime<THREE.ShaderMaterial>(paused)];
  const uniforms = useMemo(() => [0, 1, 2].map((i) => ({ uTime: { value: 0 }, uSeed: { value: i * 1.7 } })), []);
  const xs = [-4.4, 0, 4.4];
  return (
    <group>
      {xs.map((x, i) => (
        <mesh key={x} position={[x, 0.4, -2.9]} rotation={[0, 0, 0.28]}>
          <planeGeometry args={[2.4, 17]} />
          <shaderMaterial
            ref={refs[i]}
            uniforms={uniforms[i]}
            vertexShader={vert}
            fragmentShader={shaftFrag}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </group>
  );
}

// Holographic skyline of the city rising from the table.
function Skyline({ count, paused }: { count: number; paused: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const data = useMemo(() => {
    let s = 7;
    const r = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    return Array.from({ length: count }, () => {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 2.4;
      // Towers are shorter toward the back so the skyline never crowds the title and button.
      const back = (d * Math.sin(a) + 2.4) / 4.8;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, h: (0.12 + r() * 0.6) * (1 - back * 0.55), ph: r() * 6.28, w: 0.07 + r() * 0.08 };
    });
  }, [count]);
  useFrame((s) => {
    const m = ref.current;
    if (paused || !m) return;
    const t = s.clock.elapsedTime;
    data.forEach((d, i) => {
      const h = d.h * (0.85 + 0.15 * Math.sin(t * 1.2 + d.ph));
      dummy.position.set(d.x, d.y, h / 2);
      dummy.scale.set(d.w, d.w, h);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} position={[0, 0, 0.03]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#4de1ff" transparent opacity={0.45} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}

function HoloTable({ paused, lite }: { paused: boolean; lite: boolean }) {
  const ref = useTime<THREE.ShaderMaterial>(paused);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  return (
    <group position={[0, -1.1, 0]} rotation={[-1.3, 0, 0]}>
      <Skyline count={lite ? 28 : 70} paused={paused} />
      <mesh>
        <circleGeometry args={[3, 64]} />
        <meshBasicMaterial color="#04101a" />
      </mesh>
      <mesh position={[0, 0, 0.01]}>
        <planeGeometry args={[5.8, 5.8]} />
        <shaderMaterial
          ref={ref}
          uniforms={uniforms}
          vertexShader={vert}
          fragmentShader={holoFrag}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <torusGeometry args={[2.95, 0.03, 8, 96]} />
        <meshBasicMaterial color="#4de1ff" toneMapped={false} />
      </mesh>
    </group>
  );
}

function Footage({ size, seed, paused }: { size: [number, number]; seed: number; paused: boolean }) {
  const ref = useTime<THREE.ShaderMaterial>(paused);
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uSeed: { value: seed }, uAspect: { value: size[0] / size[1] } }),
    [seed, size],
  );
  return (
    <mesh>
      <planeGeometry args={size} />
      <shaderMaterial ref={ref} uniforms={uniforms} vertexShader={vert} fragmentShader={footFrag} />
    </mesh>
  );
}

const POSTERS: { pos: [number, number, number]; seed: number }[] = [
  { pos: [-7.2, 2.2, -1.5], seed: 0.12 }, { pos: [-5.9, 2.0, -1.8], seed: 0.37 }, { pos: [-4.6, 1.9, -2.1], seed: 0.61 },
  { pos: [-7.2, 0.4, -1.5], seed: 0.83 }, { pos: [-5.9, 0.2, -1.8], seed: 0.22 }, { pos: [-4.6, 0.1, -2.1], seed: 0.55 },
  { pos: [-7.2, -1.4, -1.5], seed: 0.74 }, { pos: [-5.9, -1.6, -1.8], seed: 0.91 },
];

const CARDS: { pos: [number, number, number]; seed: number; rot: number }[] = [
  { pos: [-3.6, 1.6, 1.2], seed: 0.3, rot: 0.35 },
  { pos: [3.6, 1.9, 1.0], seed: 0.7, rot: -0.35 },
  { pos: [4.6, -0.6, 0.4], seed: 0.5, rot: -0.5 },
];

function Frame() {
  const dark = <meshBasicMaterial color="#03060a" />;
  return (
    <group>
      {[-6.4, -2.4, 2.4, 6.4].map((x) => (
        <mesh key={x} position={[x, 1, -3.2]}>
          <boxGeometry args={[0.3, 16, 0.3]} />
          {dark}
        </mesh>
      ))}
      <mesh position={[0, 3.7, -3.2]}>
        <boxGeometry args={[24, 0.6, 0.3]} />
        {dark}
      </mesh>
      <mesh position={[0, 3.38, -3.1]}>
        <boxGeometry args={[24, 0.02, 0.02]} />
        <meshBasicMaterial color="#4de1ff" toneMapped={false} />
      </mesh>
      {/* control desk */}
      <mesh position={[0, -3.2, 1.5]}>
        <boxGeometry args={[24, 1.4, 1.6]} />
        {dark}
      </mesh>
      <mesh position={[0, -2.46, 2.31]}>
        <boxGeometry args={[24, 0.02, 0.02]} />
        <meshBasicMaterial color="#ff9a3c" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Tells the opening sequence that this scene has compiled and is drawing. */
function ReadySignal() {
  const n = useRef(0);
  useFrame(() => {
    if (n.current < 8 && ++n.current === 8) introGate.setReady();
  });
  return null;
}

function Rig({ children }: { children: React.ReactNode }) {
  const look = useRef(new THREE.Vector3(0, -0.2, -6));
  const acc = useRef(0); // own clock: pausing the scene during the intro must not skip the opening dolly
  useFrame((state, delta) => {
    acc.current += Math.min(delta, 0.05);
    const { x, y } = state.pointer;
    const prog = Math.min(window.scrollY / window.innerHeight, 2);
    const cam = state.camera as THREE.PerspectiveCamera;
    // Opening shot: a slow dolly-in with a slight lens tighten as the page opens.
    const k = Math.min(Math.max((acc.current - 0.5) / 3.6, 0), 1);
    const inv = Math.pow(1 - k, 3);
    cam.position.x = THREE.MathUtils.lerp(cam.position.x, x * 0.9, 0.04);
    cam.position.y = THREE.MathUtils.lerp(cam.position.y, 0.8 + y * 0.3 + prog * 0.7 + inv * 0.7, 0.08);
    cam.position.z = THREE.MathUtils.lerp(cam.position.z, 8 - prog * 2.6 + inv * 4.5, 0.08);
    const fov = 45 - inv * 7;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.lookAt(look.current);
  });
  return <>{children}</>;
}

export default function WorldScene({ active, lite }: { active: boolean; lite: boolean }) {
  const paused = !active;
  const posters = lite ? POSTERS.slice(0, 4) : POSTERS;
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, lite ? 1.25 : 1.6]}
      camera={{ position: [0, 1.5, 12.5], fov: 38, near: 0.1, far: 80 }}
      gl={{ antialias: false, powerPreference: "high-performance" }}
    >
      <color attach="background" args={["#05080d"]} />
      <ReadySignal />
      <Rig>
        <City paused={paused} />
        <Frame />
        <Shafts paused={paused} />
        <HoloTable paused={paused} lite={lite} />
        {!lite &&
          posters.map((p, i) => (
            <group key={i} position={p.pos} rotation={[0, 0.55, 0]}>
              <Float speed={0.8} rotationIntensity={0.05} floatIntensity={0.3}>
                <Footage size={[1.0, 1.5]} seed={p.seed} paused={paused} />
              </Float>
            </group>
          ))}
        {CARDS.slice(0, lite ? 2 : 3).map((c, i) => (
          <Float key={i} speed={1.2} rotationIntensity={0.1} floatIntensity={0.8}>
            <group position={c.pos} rotation={[0, c.rot, 0]}>
              <Footage size={[1.5, 0.95]} seed={c.seed} paused={paused} />
            </group>
          </Float>
        ))}
        <Sparkles count={lite ? 35 : 90} scale={[18, 8, 10]} size={2.2} speed={0.25} color="#7fe9ff" opacity={0.7} />
      </Rig>
    </Canvas>
  );
}
