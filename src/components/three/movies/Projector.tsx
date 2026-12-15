"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { FLOOR_Y, LENS_LOCAL, PROJECTOR_POS, PROJECTOR_SCALE } from "./layout";
import { makePlaque, makeSoftSprite, makeStone, rng } from "./textures";
import type { SceneState } from "./state";

/**
 * The brass film projector from the client's picture, built from real geometry: a chipped stone plinth, a black stone body with brass
 * trim and rivets, a plaque with the name, a glowing ribbed lamp house, a pipe, and the flared lens. It has a warm light inside it that
 * flickers like a lamp, and lights the plinth and the floor around it. Units: world units, origin at the plinth's centre on the floor.
 */

const H_PLINTH = 0.17;
const H_SLAB = 0.4;
const H_BODY = 0.52;
const H_UP = 1.06;
const Y_SLAB = H_PLINTH + H_SLAB / 2;
const Y_BODY = H_PLINTH + H_SLAB + H_BODY / 2;
const Y_TOP = H_PLINTH + H_SLAB + H_BODY; // 1.09: where the upper blocks start

export default function Projector({ state }: { state: React.RefObject<SceneState> }) {
  const lamp = useRef<THREE.PointLight>(null);
  const lens = useRef<THREE.PointLight>(null);
  const lensGlow = useRef<THREE.MeshBasicMaterial>(null);
  const lampMats = useRef<THREE.MeshStandardMaterial[]>([]);

  const stuff = useMemo(() => {
    const stone = makeStone(512, 7);
    stone.map.repeat.set(2, 1);
    stone.bump.repeat.set(2, 1);
    const plinthStone = makeStone(512, 19);
    plinthStone.map.repeat.set(4, 1);
    plinthStone.bump.repeat.set(4, 1);

    const black = new THREE.MeshStandardMaterial({ color: "#9aa6b2", map: stone.map, bumpMap: stone.bump, bumpScale: 1.4, metalness: 0.5, roughness: 0.38, envMapIntensity: 1.5 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: "#a9b4bf", map: plinthStone.map, bumpMap: plinthStone.bump, bumpScale: 2.4, metalness: 0.15, roughness: 0.5, envMapIntensity: 1.1 });
    const brass = new THREE.MeshStandardMaterial({ color: "#d6a13f", metalness: 1, roughness: 0.27, envMapIntensity: 1.5 });
    const brassTwo = new THREE.MeshStandardMaterial({ color: "#e0aa48", metalness: 1, roughness: 0.2, envMapIntensity: 1.7, side: THREE.DoubleSide });
    const brassDark = new THREE.MeshStandardMaterial({ color: "#a8782a", metalness: 1, roughness: 0.4, envMapIntensity: 1.2 });
    const brassBright = new THREE.MeshStandardMaterial({ color: "#f1c76a", metalness: 1, roughness: 0.18, envMapIntensity: 1.8 });
    const slatBack = new THREE.MeshStandardMaterial({ color: "#120a04", metalness: 0.6, roughness: 0.5 });
    const plaqueMap = makePlaque();
    const plaque = new THREE.MeshStandardMaterial({ map: plaqueMap, emissiveMap: plaqueMap, emissive: new THREE.Color("#ffcf7a"), emissiveIntensity: 0.28, metalness: 0.5, roughness: 0.35 });
    const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.93, 0.74).multiplyScalar(1.0), toneMapped: false });

    // chipped plinth: the stone disc's rim is roughened a little, so it looks cut, not turned
    const plinthGeo = new THREE.CylinderGeometry(1.46, 1.52, H_PLINTH, 96, 1);
    const pos = plinthGeo.attributes.position as THREE.BufferAttribute;
    const r = rng(5);
    const ang = new Float32Array(97);
    for (let i = 0; i < ang.length; i++) ang[i] = (r() - 0.5) * 0.045 + (Math.sin(i * 0.35) * 0.012);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const t = Math.atan2(z, x);
      const k = Math.floor(((t + Math.PI) / (Math.PI * 2)) * 96) % 96;
      const rad = Math.hypot(x, z);
      if (rad < 1e-5) continue; // the centre of a cap
      const rr = rad * (1 + ang[k]);
      pos.setX(i, (x / rad) * rr);
      pos.setZ(i, (z / rad) * rr);
    }
    plinthGeo.computeVertexNormals();

    const rb = (w: number, h: number, d: number, rad = 0.035) => new RoundedBoxGeometry(w, h, d, 5, rad * 1.5);
    const geos = {
      plinth: plinthGeo,
      slab: rb(2.36, H_SLAB, 1.3, 0.04),
      body: rb(1.42, H_BODY, 1.02, 0.035),
      up: rb(0.6, H_UP, 0.92, 0.04),
      mid: rb(0.82, 0.86, 0.86, 0.04),
    };
    return { black, plinthMat, brass, brassTwo, brassDark, brassBright, slatBack, plaque, glass, geos, stone, plinthStone, plaqueMap };
  }, []);

  // the lens: a bell flaring out, as a lathe around the x axis
  const lensGeo = useMemo(() => {
    const prof = [
      [0.53, 0.26], [0.6, 0.235], [0.68, 0.235], [0.78, 0.26], [0.88, 0.31], [0.96, 0.375], [1.0, 0.425], [1.02, 0.44],
    ].map(([x, rr]) => new THREE.Vector2(rr, x));
    const g = new THREE.LatheGeometry(prof, 56);
    g.rotateZ(-Math.PI / 2); // lathe axis y -> x
    return g;
  }, []);
  const pipeGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      [new THREE.Vector3(-0.78, 2.28, 0.05), new THREE.Vector3(-0.45, 2.36, 0.05), new THREE.Vector3(-0.05, 2.34, 0.05), new THREE.Vector3(0.22, 2.28, 0.05), new THREE.Vector3(0.33, 2.12, 0.05), new THREE.Vector3(0.34, 1.95, 0.05)],
      false,
      "catmullrom",
      0.4,
    );
    return new THREE.TubeGeometry(curve, 48, 0.034, 10, false);
  }, []);
  const rivetGeo = useMemo(() => new THREE.SphereGeometry(0.022, 10, 8), []);
  const halo = useMemo(() => makeSoftSprite(128), []);
  useEffect(() => () => halo.dispose(), [halo]);

  // glowing ribs of the lamp house, around a half cylinder
  const slats = useMemo(() => {
    const out: { pos: THREE.Vector3; rot: number }[] = [];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const th = THREE.MathUtils.degToRad(62 + (i / (n - 1)) * 150); // from front-right round to the left side
      const R = 0.33;
      out.push({ pos: new THREE.Vector3(Math.cos(th) * R, 0, Math.sin(th) * R), rot: th - Math.PI / 2 });
    }
    return out;
  }, []);

  useEffect(
    () => () => {
      Object.values(stuff.geos).forEach((g) => g.dispose());
      [stuff.black, stuff.plinthMat, stuff.brass, stuff.brassTwo, stuff.brassDark, stuff.brassBright, stuff.slatBack, stuff.plaque, stuff.glass].forEach((m) => m.dispose());
      [stuff.stone.map, stuff.stone.bump, stuff.plinthStone.map, stuff.plinthStone.bump, stuff.plaqueMap].forEach((t) => t.dispose());
      lensGeo.dispose();
      pipeGeo.dispose();
      rivetGeo.dispose();
    },
    [stuff, lensGeo, pipeGeo, rivetGeo],
  );

  useFrame((st) => {
    const t = st.clock.elapsedTime;
    const s = state.current;
    const power = s ? s.power : 1;
    // an old lamp: a slow breathing glow with a quick shimmer
    const fl = 0.9 + 0.06 * Math.sin(t * 2.3) + 0.03 * Math.sin(t * 11.7 + 1.3) + 0.02 * Math.sin(t * 29);
    lampMats.current.forEach((m, i) => {
      if (m) m.emissiveIntensity = (1.0 + Math.sin(t * 1.7 + i * 0.7) * 0.15) * fl * power;
    });
    if (lamp.current) lamp.current.intensity = 0.9 * fl * power;
    if (lens.current) lens.current.intensity = 6 * (0.92 + 0.08 * Math.sin(t * 24)) * power;
    if (lensGlow.current) lensGlow.current.color.setRGB(1, 0.9, 0.62).multiplyScalar(0.2 + 0.9 * power);
  });

  const { geos } = stuff;
  return (
    <group position={[PROJECTOR_POS.x, FLOOR_Y, PROJECTOR_POS.z]} scale={1.04} rotation={[0, 0.2, 0]}>
      {/* stone plinth and the slab on it */}
      <mesh geometry={geos.plinth} material={stuff.plinthMat} position={[0, H_PLINTH / 2, 0]} />
      <mesh geometry={geos.slab} material={stuff.black} position={[-0.26, Y_SLAB, 0.02]} />
      <mesh position={[-0.26, H_PLINTH + H_SLAB + 0.012, 0.02]} material={stuff.brass}>
        <boxGeometry args={[2.4, 0.026, 1.34]} />
      </mesh>
      <mesh position={[-0.26, H_PLINTH + 0.011, 0.02]} material={stuff.brassDark}>
        <boxGeometry args={[2.4, 0.022, 1.34]} />
      </mesh>
      <mesh position={[-0.26, H_PLINTH + H_SLAB * 0.55, 0.675]} material={stuff.brassDark}>
        <boxGeometry args={[2.3, 0.014, 0.012]} />
      </mesh>

      {/* the body: plaque box, the two blocks above it */}
      <mesh geometry={geos.body} material={stuff.black} position={[-0.27, Y_BODY, 0]} />
      <mesh position={[-0.27, H_PLINTH + H_SLAB + H_BODY + 0.014, 0]} material={stuff.brass}>
        <boxGeometry args={[1.46, 0.028, 1.06]} />
      </mesh>
      <mesh position={[-0.27, H_PLINTH + H_SLAB + 0.014, 0]} material={stuff.brass}>
        <boxGeometry args={[1.46, 0.028, 1.06]} />
      </mesh>
      {[-0.7, 0.7].map((dx) => (
        <mesh key={dx} position={[-0.27 + dx, Y_BODY, 0.0]} material={stuff.brass}>
          <boxGeometry args={[0.03, H_BODY, 1.06]} />
        </mesh>
      ))}
      {/* the plaque, in a brass frame */}
      <mesh position={[-0.27, Y_BODY, 0.512]} material={stuff.plaque}>
        <planeGeometry args={[1.16, 0.29]} />
      </mesh>
      {[
        [0, 0.155, 1.2, 0.016],
        [0, -0.155, 1.2, 0.016],
        [-0.595, 0, 0.016, 0.32],
        [0.595, 0, 0.016, 0.32],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} position={[-0.27 + x, Y_BODY + y, 0.516]} material={stuff.brassBright}>
          <boxGeometry args={[w, h, 0.012]} />
        </mesh>
      ))}

      <mesh geometry={geos.up} material={stuff.black} position={[-0.75, Y_TOP + H_UP / 2, -0.02]} />
      <mesh geometry={geos.mid} material={stuff.black} position={[-0.04, Y_TOP + 0.43, 0]} />
      {[Y_TOP + 0.012, Y_TOP + H_UP - 0.1].map((y) => (
        <mesh key={y} position={[-0.75, y, -0.02]} material={stuff.brass}>
          <boxGeometry args={[0.64, 0.03, 0.96]} />
        </mesh>
      ))}
      <mesh position={[-0.04, Y_TOP + 0.86 - 0.01, 0]} material={stuff.brass}>
        <boxGeometry args={[0.86, 0.026, 0.9]} />
      </mesh>
      {/* knobs and a hinge on the middle block */}
      <mesh position={[-0.2, Y_TOP + 0.5, 0.5]} rotation={[Math.PI / 2, 0, 0]} material={stuff.brassBright}>
        <cylinderGeometry args={[0.07, 0.07, 0.16, 20]} />
      </mesh>
      <mesh position={[0.18, Y_TOP + 0.22, 0.47]} rotation={[Math.PI / 2, 0, 0]} material={stuff.brass}>
        <cylinderGeometry args={[0.045, 0.05, 0.1, 16]} />
      </mesh>
      <mesh position={[-0.74, Y_TOP + 0.78, 0.5]} rotation={[Math.PI / 2, 0, 0]} material={stuff.brassBright}>
        <cylinderGeometry args={[0.062, 0.062, 0.05, 20]} />
      </mesh>
      {/* a short handle bar */}
      <mesh position={[-0.55, Y_TOP + 0.3, 0.52]} material={stuff.brassDark}>
        <boxGeometry args={[0.2, 0.02, 0.02]} />
      </mesh>

      {/* rivets along the body's front edges */}
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={`r${i}`} geometry={rivetGeo} material={stuff.brassBright} position={[-0.95 + i * 0.136, Y_BODY + 0.215, 0.512]} />
      ))}
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={`rb${i}`} geometry={rivetGeo} material={stuff.brassBright} position={[-0.95 + i * 0.136, Y_BODY - 0.215, 0.512]} />
      ))}
      {Array.from({ length: 5 }).map((_, i) => (
        <mesh key={`ru${i}`} geometry={rivetGeo} material={stuff.brassBright} position={[-0.97 + (i % 2) * 0.46, Y_TOP + 0.2 + Math.floor(i / 2) * 0.35, 0.463]} />
      ))}

      {/* extra brass work: corner brackets on the slab, bands round the plinth, bolts on the slab top, a gauge and a second small pipe */}
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => [sx, sz] as const)).map(([sx, sz]) => (
        <group key={`${sx}${sz}`} position={[-0.26 + sx * 1.12, H_PLINTH + H_SLAB / 2, 0.02 + sz * 0.62]}>
          <mesh material={stuff.brassDark}>
            <boxGeometry args={[0.1, H_SLAB + 0.02, 0.1]} />
          </mesh>
          <mesh position={[0, H_SLAB / 2 + 0.012, 0]} material={stuff.brassBright}>
            <sphereGeometry args={[0.04, 12, 8]} />
          </mesh>
        </group>
      ))}
      {Array.from({ length: 9 }).map((_, i) => (
        <mesh key={`b${i}`} geometry={rivetGeo} material={stuff.brass} position={[-1.3 + i * 0.26, H_PLINTH + H_SLAB + 0.03, 0.62]} />
      ))}
      {[0.06, 0.34].map((y) => (
        <mesh key={y} position={[-1.3, Y_TOP + y + 0.2, -0.02]} material={stuff.brassBright}>
          <torusGeometry args={[0.345, 0.012, 8, 40, Math.PI * 1.2]} />
        </mesh>
      ))}
      <group position={[0.2, Y_TOP + 0.58, 0.5]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={stuff.brassBright}>
          <cylinderGeometry args={[0.1, 0.1, 0.05, 28]} />
        </mesh>
        <mesh position={[0, 0, 0.03]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.078, 0.078, 0.01, 28]} />
          <meshBasicMaterial color="#f4e6c0" />
        </mesh>
        <mesh position={[0.01, 0.01, 0.04]} rotation={[0, 0, -0.7]}>
          <boxGeometry args={[0.006, 0.07, 0.004]} />
          <meshBasicMaterial color="#2a1608" />
        </mesh>
      </group>
      <mesh position={[0.45, Y_TOP + 0.5, 0.2]} rotation={[0, 0, Math.PI / 2]} material={stuff.brassTwo}>
        <cylinderGeometry args={[0.028, 0.028, 0.3, 12]} />
      </mesh>

      {/* a soft warm fill from the front, so the dark stone and brass read */}
      <pointLight position={[0.5, 2.1, 3.2]} color="#ffe2b4" intensity={16} distance={6.5} decay={2} />
      <pointLight position={[-2.3, 2.0, -1.2]} color="#6fdcf0" intensity={7} distance={6} decay={2} />

      {/* lamp house: a brass half-cylinder with glowing ribs */}
      <group position={[-1.3, Y_TOP + 0.53, -0.02]}>
        <mesh material={stuff.slatBack} rotation={[0, 0, 0]}>
          <cylinderGeometry args={[0.32, 0.32, 1.02, 32, 1, false, THREE.MathUtils.degToRad(205), THREE.MathUtils.degToRad(205)]} />
        </mesh>
        <mesh position={[0, 0.52, 0]} material={stuff.brass}>
          <cylinderGeometry args={[0.36, 0.36, 0.05, 32, 1, false, THREE.MathUtils.degToRad(200), THREE.MathUtils.degToRad(215)]} />
        </mesh>
        <mesh position={[0, -0.52, 0]} material={stuff.brass}>
          <cylinderGeometry args={[0.36, 0.36, 0.05, 32, 1, false, THREE.MathUtils.degToRad(200), THREE.MathUtils.degToRad(215)]} />
        </mesh>
        {slats.map((s, i) => (
          <mesh key={i} position={[s.pos.x, 0, s.pos.z]} rotation={[0, s.rot, 0]}>
            <boxGeometry args={[0.036, 0.9, 0.03]} />
            <meshStandardMaterial
              ref={(m) => {
                if (m) lampMats.current[i] = m;
              }}
              color="#3a1c06"
              emissive="#ffa63a"
              emissiveIntensity={1.0}
              roughness={0.4}
              metalness={0.2}
              toneMapped={false}
            />
          </mesh>
        ))}
        {/* brass uprights between the ribs, front and left */}
        {[75, 130, 205].map((d) => {
          const th = THREE.MathUtils.degToRad(d);
          return (
            <mesh key={d} position={[Math.cos(th) * 0.345, 0, Math.sin(th) * 0.345]} material={stuff.brassBright}>
              <boxGeometry args={[0.022, 1.02, 0.022]} />
            </mesh>
          );
        })}
        <pointLight ref={lamp} position={[-0.25, 0, 0.35]} color="#ff9b3a" intensity={5} distance={3} decay={2} />
      </group>

      {/* the dome on top and the pipe over to the lens block */}
      <group position={[-0.86, Y_TOP + H_UP, -0.02]}>
        <mesh material={stuff.brassDark} position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.24, 0.27, 0.05, 32]} />
        </mesh>
        <mesh material={stuff.black} position={[0, 0.045, 0]}>
          <sphereGeometry args={[0.22, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        <mesh material={stuff.brass} position={[0, 0.2, 0]}>
          <torusGeometry args={[0.1, 0.018, 8, 24]} />
        </mesh>
        <mesh material={stuff.brass} position={[0, 0.23, 0]}>
          <cylinderGeometry args={[0.06, 0.08, 0.05, 20]} />
        </mesh>
      </group>
      <mesh geometry={pipeGeo} material={stuff.brass} />
      <mesh position={[-0.12, Y_TOP + 0.86 + 0.18, 0.18]} material={stuff.brassBright}>
        <cylinderGeometry args={[0.028, 0.028, 0.36, 12]} />
      </mesh>
      <mesh position={[-0.12, Y_TOP + 0.86 + 0.37, 0.18]} material={stuff.brassBright}>
        <sphereGeometry args={[0.055, 14, 10]} />
      </mesh>

      {/* the lens: a drum, the flared barrel, a bright lip and the glowing glass */}
      <group position={[0, LENS_LOCAL.y / PROJECTOR_SCALE, 0]}>
        <mesh position={[0.36, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={stuff.black}>
          <cylinderGeometry args={[0.4, 0.4, 0.34, 40]} />
        </mesh>
        {[0.2, 0.36, 0.52].map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={stuff.brass}>
            <torusGeometry args={[0.4, 0.022, 10, 48]} />
          </mesh>
        ))}
        <mesh geometry={lensGeo} material={stuff.brassTwo} />
        <mesh position={[1.02, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={stuff.brassBright}>
          <torusGeometry args={[0.44, 0.03, 12, 56]} />
        </mesh>
        <mesh position={[0.99, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={stuff.brassBright}>
          <torusGeometry args={[0.31, 0.014, 8, 48]} />
        </mesh>
        <mesh position={[0.97, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.3, 40]} />
          <meshBasicMaterial ref={lensGlow} color="#ffe6b0" toneMapped={false} />
        </mesh>
        <sprite position={[1.05, 0, 0.05]} scale={[1.7, 1.7, 1]} renderOrder={30}>
          <spriteMaterial map={halo} color="#ffc66a" transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
        <pointLight ref={lens} position={[1.5, 0.05, 0.45]} color="#ffc569" intensity={6} distance={4.5} decay={2} />
      </group>
    </group>
  );
}
