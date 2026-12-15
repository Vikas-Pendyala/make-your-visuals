"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { FLOOR_Y, PROJECTOR_POS } from "./layout";
import { makeFloor, makeSoftSprite } from "./textures";

/** x, z, width, length, colour, opacity: streaks that run toward the camera under the lit screens and the street lamps */
const STREAKS: [number, number, number, number, string, number][] = [
  [-3.6, -6.2, 0.5, 3.2, "#ffb04a", 0.2],
  [-1.9, -7.4, 0.35, 3.8, "#ffc36a", 0.16],
  [0.4, -7.0, 0.7, 4.2, "#2fd0d8", 0.2],
  [2.4, -7.6, 0.9, 4.6, "#35e0d0", 0.2],
  [4.6, -6.6, 0.6, 3.6, "#4fb8e8", 0.16],
  [6.4, -7.2, 0.45, 3.4, "#ffa84a", 0.14],
];

/**
 * The wet stone floor: dark, cracked and polished. Its reflections are the mirrored paintings (see Screens) plus pools of light,
 * so it costs one cheap surface instead of a second render of the whole room.
 */
export default function Floor({ lite }: { lite: boolean }) {
  const maps = useMemo(() => {
    const m = makeFloor(1024, 21);
    m.rough.repeat.set(7, 7);
    m.bump.repeat.set(7, 7);
    return m;
  }, []);
  const pool = useMemo(() => makeSoftSprite(256), []);
  useEffect(
    () => () => {
      maps.rough.dispose();
      maps.bump.dispose();
      pool.dispose();
    },
    [maps, pool],
  );
  const y = FLOOR_Y + 0.004;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, -30]}>
        <planeGeometry args={[160, 80]} />
        <meshStandardMaterial color="#0b161c" metalness={0.8} roughness={0.42} roughnessMap={maps.rough} bumpMap={maps.bump} bumpScale={0.35} envMapIntensity={lite ? 0.5 : 0.7} />
      </mesh>
      {/* long wet streaks of light, like the lamp posts and the lit windows reflected in the polished stone */}
      {STREAKS.map(([x, z, w, l, col, op], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, y + 0.002, z]} renderOrder={2}>
          <planeGeometry args={[w, l]} />
          <meshBasicMaterial map={pool} color={col} transparent opacity={op} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      ))}
      {/* the projector's brass and its lamp, mirrored in the floor as a glowing smear */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[PROJECTOR_POS.x - 0.5, y + 0.003, PROJECTOR_POS.z + 1.1]} renderOrder={3}>
        <planeGeometry args={[1.5, 3.4]} />
        <meshBasicMaterial map={pool} color="#ff9d3a" transparent opacity={0.34} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      {/* golden pool of light from the lamp and the lens, and a teal one under the big screen */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[PROJECTOR_POS.x + 1.4, y, PROJECTOR_POS.z + 0.6]} renderOrder={2}>
        <planeGeometry args={[7.5, 3.2]} />
        <meshBasicMaterial map={pool} color="#ffb04a" transparent opacity={0.28} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2.2, y, -8.3]} renderOrder={2}>
        <planeGeometry args={[10, 3.4]} />
        <meshBasicMaterial map={pool} color="#2fd0d8" transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.6, y, -8.6]} renderOrder={2}>
        <planeGeometry args={[5, 2.4]} />
        <meshBasicMaterial map={pool} color="#ffa040" transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}
