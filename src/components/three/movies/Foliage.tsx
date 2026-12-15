"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { FLOOR_Y, px } from "./layout";
import { makeLeaf, rng } from "./textures";

/**
 * Tropical leaves in the lower left foreground, as in the client's picture: broad, dark, glossy, catching the lamp's light on one edge
 * and the cool light on the other. They sway very slightly, and being close to the camera they slide the most when it moves.
 */
interface LeafSpec {
  base: [number, number, number]; // world position of the leaf's stem end
  yaw: number;
  tilt: number; // lean away from vertical (rad)
  len: number;
  wid: number;
  bend: number;
  roll: number;
}

function leafGeometry(len: number, wid: number, bend: number) {
  const nx = 6;
  const ny = 18;
  const g = new THREE.PlaneGeometry(1, 1, nx, ny);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uvs = g.attributes.uv as THREE.BufferAttribute;
  // centre line: a curve that starts upward and arcs over
  const cx: number[] = [0];
  const cy: number[] = [0];
  for (let j = 1; j <= ny; j++) {
    const v = j / ny;
    const ang = bend * v * v; // radians from vertical
    cx.push(cx[j - 1] + Math.sin(ang) * (len / ny));
    cy.push(cy[j - 1] + Math.cos(ang) * (len / ny));
  }
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i); // -0.5..0.5
    const v = pos.getY(i) + 0.5; // 0..1
    const j = Math.round(v * ny);
    const prof = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.78)), 0.85); // pointed at both ends, widest a third of the way up
    const ang = bend * v * v;
    const w = u * wid * prof;
    // perpendicular to the centre line, in the leaf plane (x,y), plus a V fold along the midrib
    const x = cx[j] + Math.cos(ang) * w;
    const y = cy[j] - Math.sin(ang) * w;
    const z = Math.abs(u) * wid * 0.22 * prof - 0.02;
    pos.setXYZ(i, x, y, z);
    uvs.setXY(i, u + 0.5, v);
  }
  g.computeVertexNormals();
  return g;
}

export default function Foliage({ lite }: { lite: boolean }) {
  const tex = useMemo(() => makeLeaf(), []);
  const mats = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.05, side: THREE.DoubleSide, envMapIntensity: 1.5, color: "#7fd1ad" }),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 1.2, color: "#55a587" }),
    ],
    [tex],
  );
  const leaves = useMemo<LeafSpec[]>(() => {
    const r = rng(31);
    const out: LeafSpec[] = [];
    const n = lite ? 6 : 10;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      // stems rise out of the bottom-left corner, outside the frame; the leaves fan up and to the right
      const base = px(-70 + r() * 110, 955 + r() * 60, 6.4 + r() * 1.0);
      out.push({
        base: [base.x, Math.max(base.y, FLOOR_Y - 0.4), base.z],
        yaw: (r() - 0.5) * 0.9,
        tilt: -0.55 + t * 0.85 + (r() - 0.5) * 0.2,
        len: 0.9 + r() * 0.95,
        wid: 0.3 + r() * 0.28,
        bend: (r() < 0.5 ? -1 : 1) * (0.5 + r() * 1.0),
        roll: (r() - 0.5) * 0.6,
      });
    }
    return out;
  }, [lite]);
  const geos = useMemo(() => leaves.map((l) => leafGeometry(l.len, l.wid, l.bend)), [leaves]);
  useEffect(
    () => () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      tex.dispose();
    },
    [geos, mats, tex],
  );
  const group = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    group.current.forEach((m, i) => {
      if (!m) return;
      const l = leaves[i];
      m.rotation.z = -l.tilt + Math.sin(t * 0.6 + i * 1.7) * 0.012;
      m.rotation.x = Math.sin(t * 0.45 + i) * 0.01;
    });
  });
  return (
    <group>
      {leaves.map((l, i) => (
        <mesh
          key={i}
          ref={(el) => {
            group.current[i] = el;
          }}
          geometry={geos[i]}
          material={mats[i % 2]}
          position={l.base}
          rotation={[0, l.yaw, -l.tilt]}
        />
      ))}
    </group>
  );
}
