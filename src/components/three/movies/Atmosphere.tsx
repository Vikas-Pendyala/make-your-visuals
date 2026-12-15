"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { BACKDROP_FRAG, BEAM_FRAG, BEAM_VERT, DUST_FRAG, DUST_VERT, RAYS_FRAG, RAYS_VERT, RIPPLE_FRAG } from "./shaders";
import { FLOOR_Y, LENS_LOCAL, PROJECTOR_POS, SLOT_DATA, smooth } from "./layout";
import { makeCloud, makeSoftSprite, rng } from "./textures";
import type { SceneState } from "./state";

/** where the light leaves the lens, and which way it goes (toward the middle of the screens, up and away) */
export const LENS_WORLD = new THREE.Vector3(PROJECTOR_POS.x + LENS_LOCAL.x + 0.06, FLOOR_Y + LENS_LOCAL.y, PROJECTOR_POS.z);
export const BEAM_DIR = new THREE.Vector3().subVectors(SLOT_DATA[1].pos.clone().add(new THREE.Vector3(-1.2, -0.8, 0)), LENS_WORLD).normalize();

const VERT_FULL = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`;

/** the room behind everything: a deep blue-teal gradient with haze and a little far-off bokeh, drawn as a backdrop to the whole view */
export function Backdrop({ state }: { state: React.RefObject<SceneState> }) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uAlpha: { value: 1 } }), []);
  useFrame((st) => {
    if (mat.current) mat.current.uniforms.uTime.value = st.clock.elapsedTime;
    void state;
  });
  return (
    <mesh frustumCulled={false} renderOrder={-100}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial ref={mat} vertexShader={VERT_FULL} fragmentShader={BACKDROP_FRAG} uniforms={uniforms} depthTest={false} depthWrite={false} />
    </mesh>
  );
}

/** cloud haze: a slow drift low over the floor and a veil far back */
export function Haze({ lite }: { lite: boolean }) {
  const cloud = useMemo(() => makeCloud(512, 5), []);
  useEffect(() => () => cloud.dispose(), [cloud]);
  const far = useRef<THREE.MeshBasicMaterial>(null);
  const low = useRef<THREE.MeshBasicMaterial>(null);
  const low2 = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    if (far.current?.map) far.current.map.offset.set(t * 0.004, 0);
    if (low.current?.map) low.current.map.offset.set(t * 0.006, t * 0.002);
  });
  const t2 = useMemo(() => {
    const c = cloud.clone();
    c.needsUpdate = true;
    return c;
  }, [cloud]);
  const t3 = useMemo(() => {
    const c = cloud.clone();
    c.needsUpdate = true;
    return c;
  }, [cloud]);
  useEffect(
    () => () => {
      t2.dispose();
      t3.dispose();
    },
    [t2, t3],
  );
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    t2.offset.set(-t * 0.005, t * 0.0015);
    t3.offset.set(t * 0.003, -t * 0.002);
  });
  return (
    <group>
      {/* a veil far back, tinted teal */}
      <mesh position={[0, 4, -34]} renderOrder={-50}>
        <planeGeometry args={[110, 40]} />
        <meshBasicMaterial ref={far} map={t3} color="#2f8fa0" transparent opacity={0.05} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      {!lite && (
        <>
          {/* haze lying on the floor */}
          <mesh position={[0, FLOOR_Y + 0.5, -14]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-40}>
            <planeGeometry args={[80, 40]} />
            <meshBasicMaterial ref={low} map={cloud} color="#3a9bb0" transparent opacity={0.045} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
          <mesh position={[0, FLOOR_Y + 1.1, -18]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-39}>
            <planeGeometry args={[80, 40]} />
            <meshBasicMaterial ref={low2} map={t2} color="#c79a55" transparent opacity={0.02} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        </>
      )}
    </group>
  );
}

function beamGeometry(length: number, halfAngle: number, seg = 72, rings = 14) {
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const tan = Math.tan(halfAngle);
  const ny = Math.cos(halfAngle);
  const nx = -Math.sin(halfAngle);
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const rad = t * length * tan;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      pos.push(t * length, Math.cos(a) * rad, Math.sin(a) * rad);
      uv.push(s / seg, t);
      nor.push(nx, ny * Math.cos(a), ny * Math.sin(a));
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < seg; s++) {
      const a = r * (seg + 1) + s;
      const b = a + seg + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** the projector's light: nested cones, a bright core and a wide soft halo, plus a glow and a streak at the lens */
export function Beam({ state, api, lite }: { state: React.RefObject<SceneState>; api: React.RefObject<{ zoom: { i: number; p: number } }>; lite: boolean }) {
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), BEAM_DIR), []);
  const cones = useMemo(
    () => [
      { half: 0.7, len: 14, str: 0.1, fall: 1.25, streak: 1.0, seed: 1.0, col: [1.0, 0.72, 0.34] as const },
      { half: 0.4, len: 13, str: 0.3, fall: 1.5, streak: 1.0, seed: 4.0, col: [1.0, 0.78, 0.42] as const },
      { half: 0.18, len: 11, str: 0.9, fall: 2.0, streak: 0.8, seed: 9.0, col: [1.0, 0.86, 0.58] as const },
    ],
    [],
  );
  const geos = useMemo(() => cones.map((c) => beamGeometry(c.len, c.half, lite ? 40 : 72, lite ? 8 : 14)), [cones, lite]);
  const mats = useMemo(
    () =>
      cones.map(
        (c) =>
          new THREE.ShaderMaterial({
            uniforms: { uTime: { value: 0 }, uStrength: { value: 0 }, uSeed: { value: c.seed }, uFalloff: { value: c.fall }, uStreak: { value: c.streak }, uDebug: { value: typeof window !== "undefined" && (new URLSearchParams(window.location.search).get("x") ?? "").includes("beamdebug") ? 1 : 0 }, uColor: { value: new THREE.Color(...c.col) } },
            vertexShader: BEAM_VERT,
            fragmentShader: BEAM_FRAG,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
          }),
      ),
    [cones],
  );
  const sprite = useMemo(() => makeSoftSprite(256), []);
  const glow = useRef<THREE.SpriteMaterial>(null);
  const streak = useRef<THREE.SpriteMaterial>(null);
  const halo = useRef<THREE.SpriteMaterial>(null);
  useEffect(
    () => () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      sprite.dispose();
    },
    [geos, mats, sprite],
  );
  useFrame((st) => {
    const S = state.current!;
    const t = st.clock.elapsedTime;
    const k = smooth(0.5, 1.9, S.t) * (1 - S.leave) * (1 - api.current!.zoom.p * 0.8);
    mats.forEach((m, i) => {
      m.uniforms.uTime.value = t;
      m.uniforms.uStrength.value = cones[i].str * k * S.power;
    });
    const flick = 0.93 + 0.05 * Math.sin(t * 24) + 0.03 * Math.sin(t * 47);
    if (glow.current) glow.current.opacity = 0.8 * S.power * flick * (1 - S.leave * 0.8);
    if (streak.current) streak.current.opacity = 0.32 * S.power * flick * (1 - S.leave * 0.8);
    if (halo.current) halo.current.opacity = 0.1 * S.power * (1 - S.leave * 0.8);
  });
  return (
    <group position={LENS_WORLD}>
      <group quaternion={quat}>
        {geos.map((g, i) => (
          <mesh key={i} geometry={g} material={mats[i]} frustumCulled={false} renderOrder={5 + i} />
        ))}
      </group>
      <sprite scale={[1.05, 1.05, 1]} position={[0.1, 0, 0.1]} renderOrder={40}>
        <spriteMaterial ref={glow} map={sprite} color={new THREE.Color(1, 0.82, 0.5).multiplyScalar(1.3)} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <sprite scale={[5.5, 0.14, 1]} position={[0.2, 0, 0.1]} renderOrder={40}>
        <spriteMaterial ref={streak} map={sprite} color={new THREE.Color(1, 0.8, 0.5).multiplyScalar(1.3)} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <sprite scale={[2.0, 2.0, 1]} position={[0.2, 0, -0.1]} renderOrder={4}>
        <spriteMaterial ref={halo} map={sprite} color="#ffd9a0" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

/** the fan of rays: a few dozen thin tapered slivers of light, spread around the beam's direction, each shimmering on its own */
export function RayFan({ state, lite }: { state: React.RefObject<SceneState>; lite: boolean }) {
  const n = lite ? 34 : 78;
  const geo = useMemo(() => {
    const r = rng(404);
    const pos: number[] = [];
    const att: number[] = [];
    const idx: number[] = [];
    // the picture's fan runs from just below the horizontal up to about 44 degrees, brightest around 16 degrees
    const centre = THREE.MathUtils.degToRad(15);
    for (let i = 0; i < n; i++) {
      const g = (r() + r() + r() - 1.5) * 2; // roughly gaussian, -3..3
      const ang = centre + g * THREE.MathUtils.degToRad(11.5);
      const len = 2.2 + r() * 3.4 * (1 - Math.min(0.6, Math.abs(g) * 0.22));
      const w0 = 0.004;
      const w1 = 0.05 + r() * 0.11;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const px = -dy;
      const py = dx;
      const b = pos.length / 3;
      const seed = r();
      // apex (two points at the lens), tip (two points far out)
      pos.push(0 - px * w0, 0 - py * w0, 0, 0 + px * w0, 0 + py * w0, 0, dx * len - px * w1, dy * len - py * w1, 0, dx * len + px * w1, dy * len + py * w1, 0);
      att.push(0, -1, seed, 0, 1, seed, 1, -1, seed, 1, 1, seed);
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aRay", new THREE.Float32BufferAttribute(att, 3));
    g.setIndex(idx);
    return g;
  }, [n]);
  const mat = useMemo(
    () => new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uStrength: { value: 0 }, uColor: { value: new THREE.Color(1, 0.8, 0.46) } }, vertexShader: RAYS_VERT, fragmentShader: RAYS_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    [],
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useFrame((st) => {
    const S = state.current!;
    mat.uniforms.uTime.value = st.clock.elapsedTime;
    mat.uniforms.uStrength.value = 4.2 * smooth(0.5, 1.9, S.t) * (1 - S.leave) * S.power;
  });
  return <mesh geometry={geo} material={mat} position={LENS_WORLD.clone().add(new THREE.Vector3(0.05, 0, 0.05))} frustumCulled={false} renderOrder={7} />;
}

/** dust hanging in the air: dim in the room, bright where the beam passes through it */
export function Dust({ state, lite }: { state: React.RefObject<SceneState>; lite: boolean }) {
  const { gl } = useThree();
  const n = lite ? 360 : 1500;
  const geo = useMemo(() => {
    const r = rng(77);
    const p = new Float32Array(n * 3);
    const s = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      // most of it near the beam, some spread through the room
      const near = r() < 0.78;
      const along = r() * 11;
      const spread = 0.35 + along * 0.1;
      const base = LENS_WORLD.clone().addScaledVector(BEAM_DIR, along);
      if (near) {
        p[i * 3] = base.x + (r() - 0.5) * spread * 2;
        p[i * 3 + 1] = base.y + (r() - 0.5) * spread * 2;
        p[i * 3 + 2] = base.z + (r() - 0.5) * spread * 2;
      } else {
        p[i * 3] = -9 + r() * 20;
        p[i * 3 + 1] = FLOOR_Y + r() * 7;
        p[i * 3 + 2] = -18 + r() * 11;
      }
      s[i * 4] = r();
      s[i * 4 + 1] = r();
      s[i * 4 + 2] = r();
      s[i * 4 + 3] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(s, 4));
    return g;
  }, [n]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uSize: { value: 1 }, uPixel: { value: 1 }, uLens: { value: LENS_WORLD.clone() }, uDir: { value: BEAM_DIR.clone() }, uSpread: { value: 0.9 }, uLen: { value: 11 } },
        vertexShader: DUST_VERT,
        fragmentShader: DUST_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useFrame((st) => {
    mat.uniforms.uTime.value = st.clock.elapsedTime;
    mat.uniforms.uPixel.value = gl.getPixelRatio();
    const S = state.current!;
    mat.uniforms.uSize.value = 1 * smooth(0.3, 1.4, S.t) * (1 - S.leave);
  });
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={6} />;
}

/** raindrop rings on the wet floor, glinting where the light falls */
export function Ripples({ state }: { state: React.RefObject<SceneState> }) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uAlpha: { value: 1 } }), []);
  useFrame((st) => {
    if (!mat.current) return;
    mat.current.uniforms.uTime.value = st.clock.elapsedTime;
    mat.current.uniforms.uAlpha.value = smooth(0.4, 1.6, state.current!.t);
  });
  return (
    <mesh position={[-0.5, FLOOR_Y + 0.004, -9.5]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
      <planeGeometry args={[18, 9]} />
      <shaderMaterial
        ref={mat}
        vertexShader={`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
        fragmentShader={RIPPLE_FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}
