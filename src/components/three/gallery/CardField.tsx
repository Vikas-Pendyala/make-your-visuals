"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { ITEMS, makePlaceholder, type GApi, type GState, type Pose } from "./data";

/**
 * Every picture is a glass card: the picture inside a thin frosted-glass border with a light rim, one object per picture. A layout
 * (a pure function) says where each card is; this component draws them, mirrors the nearby ones into the floor, and reports clicks.
 */
const B = 0.035; // the glass border, in card heights
const M = 0.16; // a margin around the card where its soft shadow falls

const VERT = `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `
precision highp float;
varying vec2 vUv; varying vec3 vW;
uniform sampler2D uMap; uniform float uAlpha, uGlow, uTime, uAspect, uBorder, uMargin, uRefl, uFloor, uSeed, uDim, uHero; uniform vec3 uRim; uniform vec2 uMouse;
float rbox(vec2 q, vec2 h, float r){ vec2 d = abs(q) - (h - r); return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
void main(){
  vec2 size = vec2(uAspect + 2. * uBorder, 1. + 2. * uBorder);
  vec2 full = size + 2. * uMargin;
  vec2 q = (vUv - .5) * full;          // position in card units, from the middle
  vec2 cuv = q / size + .5;            // 0..1 over the card itself
  float aa = fwidth(q.y) * 1.2;        // one pixel, so the edges stay razor sharp at any distance
  float R = .07;
  float sd = rbox(q, size * .5, R);
  float mask = 1. - smoothstep(-aa, aa, sd);
  vec2 ih = vec2(uAspect, 1.) * .5;
  float sd2 = rbox(q, ih, R * .5);
  float inner = 1. - smoothstep(-aa, aa, sd2);
  vec2 uv = clamp(q / ih * .5 + .5, 0., 1.);
  vec3 img = pow(texture2D(uMap, uv).rgb, vec3(2.2)) * uDim;
  // the hero gets a touch more contrast, like a print under a lamp
  img = mix(img, img * img * 1.6, uHero * .12);
  // a slow, faint sheen across the glass
  float sh = sin((cuv.x * 1.3 + cuv.y * .9 - uTime * .05 + uSeed) * 6.2832) * .5 + .5;
  img *= .94 + sh * .1 * (.4 + uGlow);
  // the glass border: smoky, with a cool tint
  vec3 glass = uRim * .06 + vec3(.42, .5, .6) * .06;
  vec3 col = mix(glass, img, inner);
  // the bevel: a fine bright edge on top, a darker one below, and a thin inset line round the picture
  float edge = exp(-max(-sd, 0.) / max(aa * 1.5, 1e-4));
  float topLit = smoothstep(-.4, .5, cuv.y - cuv.x * .3);
  col += uRim * edge * (.28 + uGlow * .9) * mix(.45, 1., topLit);
  col += vec3(1., .97, .9) * edge * topLit * .22;
  float inset = exp(-abs(sd2) / max(aa * 1.2, 1e-4));
  col = mix(col, vec3(0.), inset * .45 * (1. - inner * .5));
  col += vec3(1., .95, .85) * exp(-abs(sd2 + aa * 2.) / max(aa, 1e-4)) * .06;
  // a glint that follows the pointer across the glass
  vec2 gq = q / (size * .5) - uMouse;
  col += vec3(1., .93, .8) * exp(-dot(gq, gq) * 4.5) * uGlow * .14 * (.4 + .6 * inner);
  // now and then a slow band of light sweeps across the hero
  float band = (cuv.x * .8 + cuv.y * .5) - (fract((uTime + uSeed * 9.) / 8.) * 3.2 - 1.);
  col += vec3(1., .95, .86) * exp(-band * band * 70.) * .09 * uHero * inner;
  // depth: the further a card is, the quieter (a little mist), so the near ones lead the eye
  float fog = smoothstep(8., 27., distance(vW, cameraPosition));
  col = mix(col, vec3(dot(col, vec3(.3, .59, .11))) * vec3(.8, .9, 1.05), fog * .5);
  col *= 1. - fog * .4;
  float a = mask * mix(.55, 1., inner) * uAlpha;
  if (uRefl > .5) {
    float depth = max(uFloor - vW.y, 0.);
    a *= (1. - smoothstep(0., 1.9, depth)) * .34;
    gl_FragColor = vec4(col, a);
    return;
  }
  // a soft shadow just below the card, so it floats in front of what is behind it
  float ss = rbox(q + vec2(0., .05), size * .5, R + .02);
  float shadow = pow(1. - smoothstep(-.02, uMargin, ss), 2.) * .55 * uAlpha * (1. - fog * .6);
  float outA = shadow * (1. - mask);
  gl_FragColor = vec4(col * mask, a + outA);
}`;

export default function CardField({ S, api, layout, floorY, lite, rimCool, rimWarm, onPick, onHover }: { S: React.RefObject<GState>; api: React.RefObject<GApi>; layout: (i: number, s: GState) => Pose | null; floorY: number; lite: boolean; rimCool: [number, number, number]; rimWarm: [number, number, number]; onPick: (i: number) => void; onHover: (i: number) => void }) {
  const gl = useThree((s) => s.gl);
  const set = useMemo(() => {
    const aniso = Math.min(16, gl.capabilities.getMaxAnisotropy());
    const tex: THREE.Texture[] = ITEMS.map((it) => {
      const t = makePlaceholder(it, 96); // a tiny stand-in until the real picture has arrived
      t.anisotropy = aniso;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      return t;
    });
    const geos = new Map<number, THREE.PlaneGeometry>();
    const geoFor = (aspect: number) => {
      let g = geos.get(aspect);
      if (!g) {
        g = new THREE.PlaneGeometry(aspect + 2 * B + 2 * M, 1 + 2 * B + 2 * M);
        geos.set(aspect, g);
      }
      return g;
    };
    const mk = (i: number, refl: number) =>
      new THREE.ShaderMaterial({
        uniforms: { uMap: { value: tex[i] }, uAlpha: { value: 0 }, uGlow: { value: 0 }, uTime: { value: 0 }, uAspect: { value: ITEMS[i].aspect }, uBorder: { value: B }, uMargin: { value: M }, uHero: { value: 0 }, uRefl: { value: refl }, uFloor: { value: floorY }, uSeed: { value: i * 0.137 }, uDim: { value: 1 }, uMouse: { value: new THREE.Vector2() }, uRim: { value: new THREE.Vector3(...rimCool) } },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false, // sorted back to front; writing depth would let the shadow margin cut the rails behind a card
        side: THREE.DoubleSide,
      });
    const mats = ITEMS.map((_, i) => mk(i, 0));
    const ghosts = ITEMS.map((_, i) => mk(i, 1));
    return { aniso, tex, geos: ITEMS.map((it) => geoFor(it.aspect)), geoMap: geos, mats, ghosts };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, lite]);

  useEffect(
    () => () => {
      set.tex.forEach((t) => t.dispose());
      set.geoMap.forEach((g) => g.dispose());
      set.mats.forEach((m) => m.dispose());
      set.ghosts.forEach((m) => m.dispose());
    },
    [set],
  );

  // the floor is different per layout
  useEffect(() => {
    set.mats.forEach((m) => (m.uniforms.uFloor.value = floorY));
    set.ghosts.forEach((m) => (m.uniforms.uFloor.value = floorY));
  }, [set, floorY]);

  // The picture in the middle is drawn from a big texture (1792 px wide) so it stays razor sharp even full-screen on a 4K display; the rest
  // keep the light 768 px ones. Built when the browser is idle; at most 4 big ones are kept. (With real photographs this is where the
  // full-size file is loaded in place of the thumbnail.)
  const hiMap = useRef(new Map<number, THREE.Texture>());
  const hiPending = useRef(new Set<number>());
  const loader = useMemo(() => new THREE.TextureLoader(), []);
  const tune = (t: THREE.Texture) => {
    t.anisotropy = set.aniso;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
  };
  const wantHi = (i: number) => {
    if (hiMap.current.has(i) || hiPending.current.has(i)) return;
    hiPending.current.add(i);
    loader
      .loadAsync(ITEMS[i].src)
      .then((t) => {
        hiPending.current.delete(i);
        if (disposed.current) return t.dispose();
        tune(t);
        hiMap.current.set(i, t);
        set.mats[i].uniforms.uMap.value = t;
        set.ghosts[i].uniforms.uMap.value = t;
        while (hiMap.current.size > 4) {
          const [old, tex] = hiMap.current.entries().next().value as [number, THREE.Texture];
          hiMap.current.delete(old);
          set.mats[old].uniforms.uMap.value = set.tex[old];
          set.ghosts[old].uniforms.uMap.value = set.tex[old];
          tex.dispose();
        }
      })
      .catch(() => hiPending.current.delete(i));
  };
  // the light pictures load first, nearest the middle first, a few at a time
  const disposed = useRef(false);
  useEffect(() => {
    disposed.current = false;
    const start = Math.max(0, api.current?.cur ?? 0);
    const order = ITEMS.map((_, i) => i).sort((a, b) => Math.min((a - start + ITEMS.length) % ITEMS.length, (start - a + ITEMS.length) % ITEMS.length) - Math.min((b - start + ITEMS.length) % ITEMS.length, (start - b + ITEMS.length) % ITEMS.length));
    let next = 0;
    const pump = () => {
      if (disposed.current || next >= order.length) return;
      const i = order[next++];
      loader
        .loadAsync(ITEMS[i].thumb)
        .then((t) => {
          if (disposed.current) return t.dispose();
          tune(t);
          const old = set.tex[i];
          set.tex[i] = t;
          if (!hiMap.current.has(i)) {
            set.mats[i].uniforms.uMap.value = t;
            set.ghosts[i].uniforms.uMap.value = t;
          }
          old.dispose();
        })
        .catch(() => {})
        .finally(pump);
    };
    for (let k = 0; k < 6; k++) pump();
    return () => {
      disposed.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set]);
  useEffect(() => {
    const m = hiMap.current;
    return () => {
      m.forEach((t) => t.dispose());
      m.clear();
    };
  }, [set]);

  const alpha = useRef<number[]>(ITEMS.map(() => 0));
  const main = useRef<(THREE.Mesh | null)[]>([]);
  const ghost = useRef<(THREE.Mesh | null)[]>([]);
  const cool = useMemo(() => new THREE.Color(...rimCool), [rimCool]);
  const warm = useMemo(() => new THREE.Color(...rimWarm), [rimWarm]);
  const tmp = useMemo(() => new THREE.Color(), []);

  useFrame((st) => {
    const s = S.current!;
    const t = st.clock.elapsedTime;
    for (let i = 0; i < ITEMS.length; i++) {
      const m = main.current[i];
      const gm = ghost.current[i];
      if (!m || !gm) continue;
      const p = layout(i, s);
      alpha.current[i] = p ? p.a : 0;
      if (!p || p.a < 0.006) {
        m.visible = false;
        gm.visible = false;
        if (api.current!.hover === i) {
          api.current!.hover = -1;
          onHover(-1);
        }
        continue;
      }
      m.visible = true;
      m.position.set(p.x, p.y, p.z);
      m.rotation.set(p.rx ?? 0, p.ry, 0);
      m.scale.setScalar(p.s);
      if (!lite && p.w > 0.55) wantHi(i);
      const mu = set.mats[i].uniforms;
      mu.uAlpha.value = p.a;
      mu.uGlow.value = p.g;
      mu.uTime.value = t;
      mu.uDim.value = p.dim ?? 1;
      mu.uHero.value = p.w;
      (mu.uMouse.value as THREE.Vector2).set(s.tx, s.ty);
      tmp.copy(cool).lerp(warm, p.w);
      (mu.uRim.value as THREE.Vector3).set(tmp.r, tmp.g, tmp.b);
      // the mirror image in the floor, for the cards that are near it
      const bottom = p.y - p.s / 2;
      const showG = bottom > floorY && bottom < floorY + 2.6 && p.a > 0.05;
      gm.visible = showG;
      if (showG) {
        gm.position.set(p.x, 2 * floorY - p.y, p.z);
        gm.rotation.set(-(p.rx ?? 0), p.ry, 0);
        gm.scale.set(p.s, -p.s, 1);
        const gu = set.ghosts[i].uniforms;
        gu.uAlpha.value = p.a;
        gu.uGlow.value = p.g;
        gu.uTime.value = t;
        gu.uDim.value = p.dim ?? 1;
        gu.uHero.value = p.w;
        (gu.uRim.value as THREE.Vector3).set(tmp.r, tmp.g, tmp.b);
      }
    }
  }, -1);

  const none = () => null;
  return (
    <group>
      {ITEMS.map((it, i) => (
        <group key={it.i}>
          <mesh
            ref={(el) => {
              main.current[i] = el;
            }}
            geometry={set.geos[i]}
            material={set.mats[i]}
            visible={false}
            raycast={(rc, hits) => {
              if (alpha.current[i] <= 0.4) return;
              const found: THREE.Intersection[] = [];
              THREE.Mesh.prototype.raycast.call(main.current[i]!, rc, found);
              const fx = (it.aspect + 2 * B) / (it.aspect + 2 * B + 2 * M);
              const fy = (1 + 2 * B) / (1 + 2 * B + 2 * M);
              for (const h of found) {
                if (!h.uv) continue;
                const ux = (h.uv.x - 0.5) / fx + 0.5;
                const uy = (h.uv.y - 0.5) / fy + 0.5;
                if (ux < 0 || ux > 1 || uy < 0 || uy > 1) continue;
                h.uv.set(ux, uy); // report where on the card itself the pointer is
                hits.push(h);
              }
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              api.current!.hover = i;
              if (e.uv) api.current!.huv = [e.uv.x, e.uv.y];
              onHover(i);
              gl.domElement.style.cursor = "pointer";
            }}
            onPointerMove={(e) => {
              if (api.current!.hover === i && e.uv) api.current!.huv = [e.uv.x, e.uv.y];
            }}
            onPointerOut={() => {
              if (api.current!.hover === i) {
                api.current!.hover = -1;
                onHover(-1);
              }
              gl.domElement.style.cursor = "";
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta > 8) return; // it was a drag, not a click
              onPick(i);
            }}
          />
          <mesh
            ref={(el) => {
              ghost.current[i] = el;
            }}
            geometry={set.geos[i]}
            material={set.ghosts[i]}
            visible={false}
            raycast={none}
            renderOrder={-1}
          />
        </group>
      ))}
    </group>
  );
}
