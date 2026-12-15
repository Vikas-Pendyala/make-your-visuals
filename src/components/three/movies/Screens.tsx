"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { FILMS, FLOOR_Y, LENS_LOCAL, PROJECTOR_POS, SLOT_DATA, back, ease, easeInOut } from "./layout";

/** the (art-directed) height of the wet floor's mirror: a little above the floor itself, so the reflections sit close under the screens */
export const MIRROR_Y = FLOOR_Y + 0.62;
import { SCREEN_FRAG, SCREEN_VERT } from "./shaders";
import { ensureFonts, makePill } from "./textures";
import type { MoviesApi, SceneState } from "./state";

/**
 * The three glass screens. Each is a real slab of gold-rimmed glass in 3D with a painting behind it. They live on a carousel of three
 * places (front, middle, back) laid out exactly where the client's picture has them; the one in front can change, and each screen
 * glides along the way to its new place. They fly out of the projector's lens when the scene opens, lean toward the pointer, light up
 * when hovered, and the one you pick is dived into.
 */

const RIM = 0.045; // the glass rim around the painting (world units)
const DEPTH = 0.11; // glass thickness
const PILL_ASPECT = 5.1;
const DELAYS = [0.55, 0.9, 1.25];
const FX = [0, 1, 2]; // rain, spores, dust: one kind of weather in each painting
const WATER = [0.5, 0.66, 2.0];

const lens = new THREE.Vector3(PROJECTOR_POS.x + LENS_LOCAL.x, FLOOR_Y + LENS_LOCAL.y, PROJECTOR_POS.z);

/** the pose of a screen at a (cyclic) place along front -> middle -> back -> front */
const tmpA = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
function placePose(s: number, out: { pos: THREE.Vector3; quat: THREE.Quaternion; size: [number, number]; pill: { c: [number, number]; sz: [number, number]; rot: number }; arc: number }) {
  const k = ((s % 3) + 3) % 3;
  const a = Math.floor(k) % 3;
  const b = (a + 1) % 3;
  const t = k - Math.floor(k);
  const te = easeInOut(t);
  const A = SLOT_DATA[a];
  const B = SLOT_DATA[b];
  out.pos.lerpVectors(A.pos, B.pos, te);
  out.quat.copy(A.quat).slerp(B.quat, te);
  out.size[0] = A.size[0] + (B.size[0] - A.size[0]) * te;
  out.size[1] = A.size[1] + (B.size[1] - A.size[1]) * te;
  out.pill.c[0] = A.pill.centre[0] + (B.pill.centre[0] - A.pill.centre[0]) * te;
  out.pill.c[1] = A.pill.centre[1] + (B.pill.centre[1] - A.pill.centre[1]) * te;
  out.pill.sz[0] = A.pill.size[0] + (B.pill.size[0] - A.pill.size[0]) * te;
  out.pill.sz[1] = A.pill.size[1] + (B.pill.size[1] - A.pill.size[1]) * te;
  out.pill.rot = A.pill.rot + (B.pill.rot - A.pill.rot) * te;
  // the long hop from the back round to the front (or the other way) swings out over the others instead of cutting through them
  out.arc = a === 2 ? Math.sin(Math.PI * t) : 0;
}

function roundedRect(w: number, h: number, r: number, hole = 0) {
  const sh = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  sh.moveTo(x + r, y);
  sh.lineTo(x + w - r, y);
  sh.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  sh.lineTo(x + w, y + h - r);
  sh.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  sh.lineTo(x + r, y + h);
  sh.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  sh.lineTo(x, y + r);
  sh.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  if (hole > 0) {
    const p = new THREE.Path();
    const w2 = w - hole * 2;
    const h2 = h - hole * 2;
    const r2 = Math.max(0.001, r - hole);
    const x2 = -w2 / 2;
    const y2 = -h2 / 2;
    p.moveTo(x2 + r2, y2);
    p.absarc(x2 + w2 - r2, y2 + r2, r2, -Math.PI / 2, 0, false);
    p.lineTo(x2 + w2, y2 + h2 - r2);
    p.absarc(x2 + w2 - r2, y2 + h2 - r2, r2, 0, Math.PI / 2, false);
    p.lineTo(x2 + r2, y2 + h2);
    p.absarc(x2 + r2, y2 + h2 - r2, r2, Math.PI / 2, Math.PI, false);
    p.lineTo(x2, y2 + r2);
    p.absarc(x2 + r2, y2 + r2, r2, Math.PI, Math.PI * 1.5, false);
    sh.holes.push(p);
  }
  return sh;
}

export default function Screens({
  api,
  state,
  onPick,
  onHover,
  lite,
}: {
  api: React.RefObject<MoviesApi>;
  state: React.RefObject<SceneState>;
  onPick: (i: number) => void;
  onHover: (i: number) => void;
  lite: boolean;
}) {
  const gl = useThree((s) => s.gl);
  const textures = useLoader(THREE.TextureLoader, FILMS.map((f) => f.texture));
  useMemo(() => {
    textures.forEach((t) => {
      // the painting's numbers are sampled as they are (display values); the shader turns them into light itself
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    });
  }, [textures, gl]);

  // the pills need the page's serif font; they appear a moment after it is ready
  const [pills, setPills] = useState<THREE.Texture[] | null>(null);
  useEffect(() => {
    let dead = false;
    let made: THREE.Texture[] = [];
    void ensureFonts().then(() => {
      if (dead) return;
      made = FILMS.map((f) => makePill(f.num, f.title, PILL_ASPECT));
      setPills(made);
    });
    return () => {
      dead = true;
      made.forEach((t) => t.dispose());
    };
  }, []);

  const front = SLOT_DATA[0];
  const C0: [number, number] = [front.size[0] * (1 - 2 * front.inset[0]), front.size[1] * (1 - 2 * front.inset[1])];
  const O0: [number, number] = [C0[0] + RIM * 2, C0[1] + RIM * 2];

  const geo = useMemo(() => {
    const slab = new RoundedBoxGeometry(O0[0], O0[1], DEPTH, 5, 0.1);
    const plane = new THREE.ShapeGeometry(roundedRect(C0[0], C0[1], 0.07), 10);
    // uv for the rounded plane: 0..1 across the painting
    const pos = plane.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) / C0[0] + 0.5;
      uv[i * 2 + 1] = pos.getY(i) / C0[1] + 0.5;
    }
    plane.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const edge = new THREE.ShapeGeometry(roundedRect(C0[0] + 0.014, C0[1] + 0.014, 0.075, 0.014), 10);
    const pill = new THREE.PlaneGeometry(1, 1);
    return { slab, plane, edge, pill };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mats = useMemo(() => {
    const rim = new THREE.MeshPhysicalMaterial({ color: "#e9c27a", metalness: 1, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 1.5, emissive: new THREE.Color("#6a4410"), emissiveIntensity: 0.22 });
    const edge = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.84, 0.5).multiplyScalar(1.35), toneMapped: false, transparent: true, depthWrite: false });
    const content = FILMS.map((f, i) => {
      const tex = textures[i];
      const img = tex.image as { width: number; height: number };
      return new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: tex },
          uTime: { value: 0 },
          uAlpha: { value: 0 },
          uGlow: { value: 0 },
          uBoost: { value: 0 },
          uAspect: { value: C0[0] / C0[1] },
          uFx: { value: FX[i] },
          uPar: { value: new THREE.Vector2() },
          uCrop: { value: new THREE.Vector4(0, 0, 1, 1) },
          uWater: { value: WATER[i] },
          uPaintAspect: { value: img.width / img.height },
          uRefl: { value: 0 },
          uPlane: { value: MIRROR_Y },
          uFlat: { value: typeof window !== "undefined" && (new URLSearchParams(window.location.search).get("x") ?? "").includes("flat") ? 0.1 : 0 },
        },
        vertexShader: SCREEN_VERT,
        fragmentShader: SCREEN_FRAG,
        transparent: true,
        depthWrite: true,
      });
    });
    return { rim, edge, content };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textures]);

  // mirrored copies of the paintings for the floor
  const mirrorMats = useMemo(
    () =>
      mats.content.map((m) => {
        const c = m.clone();
        c.uniforms = THREE.UniformsUtils.clone(m.uniforms);
        c.uniforms.uMap.value = m.uniforms.uMap.value;
        c.uniforms.uRefl.value = 0.95;
        c.side = THREE.DoubleSide;
        c.depthWrite = false;
        return c;
      }),
    [mats],
  );
  useEffect(() => () => mirrorMats.forEach((m) => m.dispose()), [mirrorMats]);
  const mirrors = useRef<(THREE.Group | null)[]>([]);
  const mirrorBodies = useRef<(THREE.Group | null)[]>([]);
  const mirrorM = useMemo(() => new THREE.Matrix4().makeTranslation(0, MIRROR_Y, 0).multiply(new THREE.Matrix4().makeScale(1, -1, 1)).multiply(new THREE.Matrix4().makeTranslation(0, -MIRROR_Y, 0)), []);

  const pillMats = useMemo(
    () =>
      (pills ?? []).map((t) => {
        const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
        m.color.setScalar(1.15);
        return m;
      }),
    [pills],
  );

  useEffect(
    () => () => {
      geo.slab.dispose();
      geo.plane.dispose();
      geo.edge.dispose();
      geo.pill.dispose();
      mats.rim.dispose();
      mats.edge.dispose();
      mats.content.forEach((m) => m.dispose());
    },
    [geo, mats],
  );
  useEffect(() => () => pillMats.forEach((m) => m.dispose()), [pillMats]);

  const panels = useRef<(THREE.Group | null)[]>([]);
  const bodies = useRef<(THREE.Group | null)[]>([]);
  const pillMeshes = useRef<(THREE.Mesh | null)[]>([]);
  const pose = useMemo(() => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), size: [1, 1] as [number, number], pill: { c: [0, 0] as [number, number], sz: [1, 1] as [number, number], rot: 0 }, arc: 0 }), []);

  useFrame((st, dt) => {
    const S = state.current!;
    const A = api.current!;
    const z = A.zoom;
    const zp = ease(z.p);
    const L = easeInOut(S.leave);
    const cam = st.camera.position;
    for (let i = 0; i < 3; i++) {
      const g = panels.current[i];
      const body = bodies.current[i];
      if (!g || !body) continue;

      // the carousel: this painting's place along front -> middle -> back, gliding (critically damped) to where it should rest.
      // The place is kept unwrapped, and the goal is the nearest equivalent place, so it always takes the short way round.
      const want = (((i - A.front) % 3) + 3) % 3;
      const goal = want + 3 * Math.round((S.slot[i] - want) / 3);
      const om = 5.4;
      const h = Math.min(dt, 0.05);
      const xx = om * h;
      const ex = 1 / (1 + xx + 0.48 * xx * xx + 0.235 * xx * xx * xx);
      const ch = S.slot[i] - goal;
      const tp = (S.slotVel[i] + om * ch) * h;
      S.slotVel[i] = (S.slotVel[i] - om * tp) * ex;
      S.slot[i] = goal + (ch + tp) * ex;

      placePose(S.slot[i], pose);
      S.glow[i] += ((A.hover === i ? 1 : 0) - S.glow[i]) * (1 - Math.exp(-dt * 9));

      // entrance: out of the lens, one after another; leaving plays it backwards
      const f = (S.t - DELAYS[i]) / 1.55;
      const e = ease(f);
      const ee = e * (1 - L);
      const sc = (0.1 + 0.9 * back(f)) * (1 - L) + 0.1 * L;
      tmpA.copy(pose.pos);
      tmpA.y += pose.arc * 1.4;
      tmpA.z += pose.arc * 1.2;
      // lean toward the camera a little when hovered, and a calm float
      const bob = Math.sin(S.t * 0.8 + i * 1.9) * 0.05 * ee;
      tmpA.y += bob;
      const toCam = tmpA.clone().sub(cam).normalize();
      tmpA.addScaledVector(toCam, -0.22 * S.glow[i]);
      g.position.lerpVectors(lens, tmpA, ee);
      g.quaternion.copy(pose.quat);
      // spin in as it comes out of the lens
      tmpQ.setFromEuler(new THREE.Euler(0.15 * (1 - ee), 1.1 * (1 - ee), -0.5 * (1 - ee)));
      g.quaternion.premultiply(tmpQ);
      // sway
      tmpQ.setFromEuler(new THREE.Euler(Math.sin(S.t * 0.5 + i) * 0.004, Math.sin(S.t * 0.42 + i * 2) * 0.006, 0));
      g.quaternion.multiply(tmpQ);
      const dive = z.i === i ? 1 : 1 - zp * 0.12;
      g.scale.setScalar(Math.max(0.001, sc * dive * (1 + S.glow[i] * 0.012)));
      S.centres[i].copy(g.position);

      body.scale.set(pose.size[0] / front.size[0], pose.size[1] / front.size[1], 1);

      // fit the painting to this place's shape
      const m = mats.content[i];
      const ca = (pose.size[0] * (1 - 2 * front.inset[0])) / (pose.size[1] * (1 - 2 * front.inset[1]));
      const pa = m.uniforms.uPaintAspect.value as number;
      const uc = m.uniforms.uCrop.value as THREE.Vector4;
      if (ca >= pa) {
        const s = pa / ca;
        uc.set(0, (1 - s) / 2, 1, s);
      } else {
        const s = ca / pa;
        uc.set((1 - s) / 2, 0, s, 1);
      }
      m.uniforms.uAspect.value = ca;
      m.uniforms.uTime.value = st.clock.elapsedTime;
      m.uniforms.uGlow.value = S.glow[i];
      m.uniforms.uBoost.value = z.i === i ? zp * 0.55 : 0;
      m.uniforms.uAlpha.value = ease(f * 2.2) * (1 - L) * (z.i === i ? 1 - zp * 0.2 : 1 - zp * 0.95);
      (m.uniforms.uPar.value as THREE.Vector2).set(-S.ptr.x, -S.ptr.y);

      // the floor's reflection of this screen
      const mg = mirrors.current[i];
      if (mg) {
        g.updateMatrix();
        mg.matrix.copy(mirrorM).multiply(g.matrix);
        mg.matrixWorldNeedsUpdate = true;
        mirrorBodies.current[i]?.scale.copy(body.scale);
        const mm = mirrorMats[i];
        mm.uniforms.uAlpha.value = m.uniforms.uAlpha.value;
        mm.uniforms.uTime.value = m.uniforms.uTime.value;
        mm.uniforms.uCrop.value.copy(m.uniforms.uCrop.value);
        mm.uniforms.uAspect.value = m.uniforms.uAspect.value;
        mm.uniforms.uGlow.value = m.uniforms.uGlow.value;
      }

      // the pill rides on the glass, in this place's spot for it
      const pm = pillMeshes.current[i];
      if (pm) {
        const a = m.uniforms.uAlpha.value as number;
        pm.visible = a > 0.02 && !!pillMats[i];
        const hh = S.glow[i];
        const pw = pose.pill.sz[0] * 1.1 * (1 + hh * 0.05);
        pm.scale.set(pw, pw / PILL_ASPECT, 1);
        // the pill's own height is its size / aspect; its centre stays where the picture has it
        pm.position.set(pose.pill.c[0], pose.pill.c[1], DEPTH / 2 + 0.03);
        pm.rotation.z = pose.pill.rot;
        const pmat = pillMats[i];
        if (pmat) {
          pmat.opacity = a;
          pmat.color.setScalar(1.12 + hh * 0.5);
        }
      }
    }
  });

  return (
    <>
      {FILMS.map((f, i) => (
        <group
          key={f.id + "-mirror"}
          ref={(el) => {
            mirrors.current[i] = el;
            if (el) el.matrixAutoUpdate = false;
          }}
        >
          <group
            ref={(el) => {
              mirrorBodies.current[i] = el;
            }}
          >
            <mesh geometry={geo.plane} material={mirrorMats[i]} position={[0, 0, DEPTH / 2 + 0.002]} renderOrder={-5} />
          </group>
        </group>
      ))}
      {FILMS.map((f, i) => (
        <group
          key={f.id}
          ref={(el) => {
            panels.current[i] = el;
          }}
        >
          <group
            ref={(el) => {
              bodies.current[i] = el;
            }}
          >
            <mesh geometry={geo.slab} material={mats.rim} />
            <mesh
              geometry={geo.plane}
              material={mats.content[i]}
              position={[0, 0, DEPTH / 2 + 0.002]}
              onPointerOver={(e) => {
                e.stopPropagation();
                api.current.hover = i;
                onHover(i);
                gl.domElement.style.cursor = "pointer";
              }}
              onPointerOut={() => {
                if (api.current.hover === i) {
                  api.current.hover = -1;
                  onHover(-1);
                }
                gl.domElement.style.cursor = "";
              }}
              onClick={(e) => {
                e.stopPropagation();
                onPick(i);
              }}
            />
            <mesh geometry={geo.edge} material={mats.edge} position={[0, 0, DEPTH / 2 + 0.006]} />
          </group>
          {pillMats[i] && (
            <mesh
              ref={(el) => {
                pillMeshes.current[i] = el;
              }}
              geometry={geo.pill}
              material={pillMats[i]}
              renderOrder={30}
              onPointerOver={(e) => {
                e.stopPropagation();
                api.current.hover = i;
                onHover(i);
                gl.domElement.style.cursor = "pointer";
              }}
              onPointerOut={() => {
                if (api.current.hover === i) {
                  api.current.hover = -1;
                  onHover(-1);
                }
                gl.domElement.style.cursor = "";
              }}
              onClick={(e) => {
                e.stopPropagation();
                onPick(i);
              }}
            />
          )}
        </group>
      ))}
    </>
  );
}
