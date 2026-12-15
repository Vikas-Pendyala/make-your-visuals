"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

/**
 * The world behind the cards (both layouts): a deep night sky with slow, soft colour (teal, violet, amber near the horizon) drifting
 * like a northern light, a fine scatter of stars, and a field of out-of-focus lights (bokeh) that wraps around the camera at every
 * depth so the eye always has something soft and glowing to travel through. Nothing here is bright or fast: it is atmosphere.
 */
const SKY_VERT = `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAG = `precision highp float; varying vec3 vD; uniform float uT, uFade;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int k = 0; k < 4; k++){ s += a * vn(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
void main(){
  vec3 d = normalize(vD);
  float y = d.y;
  vec2 q = vec2(atan(d.x, d.z) * 1.35, y * 3.2);
  // slow, wide curtains of colour
  float n1 = fbm(q * vec2(.9, 1.4) + vec2(uT * .012, -uT * .006));
  float n2 = fbm(q * vec2(1.7, 2.2) + vec2(-uT * .009, uT * .011) + 13.);
  float band = smoothstep(.38, .78, n1) * smoothstep(-.05, .22, y) * (1. - smoothstep(.42, .95, y));
  vec3 teal = vec3(.05, .34, .42), violet = vec3(.26, .10, .42), amber = vec3(.62, .30, .10);
  vec3 curtain = mix(teal, violet, smoothstep(.35, .75, n2));
  vec3 c = mix(vec3(.004, .006, .012), vec3(.014, .022, .040), smoothstep(-.1, .8, y));
  c += curtain * band * .28;
  c += amber * exp(-pow(y - .03, 2.) * 60.) * .15;                   // the glow along the horizon
  c += vec3(.10, .26, .38) * exp(-pow(y - .16, 2.) * 26.) * .06;     // cool haze above it
  // melt into the floor's own colour at the horizon, so there is no visible seam where sky meets ground
  c = mix(vec3(.012, .024, .039), c, smoothstep(.0, .13, y));
  // stars: tiny, few, each with its own slow twinkle
  vec3 sp = d * 260.;
  vec3 cell = floor(sp);
  float hsh = h21(cell.xy + cell.z * 17.3);
  float star = step(.9965, hsh) * smoothstep(.55, .0, length(fract(sp) - .5));
  star *= (.55 + .45 * sin(uT * (.6 + hsh * 3.) + hsh * 40.)) * smoothstep(-.05, .3, y);
  c += vec3(.8, .88, 1.) * star * .55;
  gl_FragColor = vec4(pow(c, vec3(2.2)) * uFade, 1.);
}`;

const BOKEH_VERT = `attribute vec3 aCol; attribute vec2 aP; // aP = (size, phase)
uniform vec3 uCam; uniform float uBox, uT, uScale; varying vec3 vC; varying float vA;
void main(){
  vec3 p = mod(position - uCam + .5 * uBox, uBox) - .5 * uBox;   // wraps around the camera: an endless field
  vec4 mv = modelViewMatrix * vec4(p + uCam, 1.0);
  float dist = max(-mv.z, .1);
  gl_PointSize = clamp(aP.x * uScale / dist, 2., 150.);
  float fadeNear = smoothstep(1.5, 5., dist);
  float fadeFar = 1. - smoothstep(.55 * uBox, .5 * uBox, length(p));
  vA = fadeNear * fadeFar * (.55 + .45 * sin(uT * .5 + aP.y * 6.2832));
  vC = aCol;
  gl_Position = projectionMatrix * mv;
}`;
const BOKEH_FRAG = `precision highp float; varying vec3 vC; varying float vA; uniform float uOp;
void main(){
  vec2 p = gl_PointCoord - .5; float r = length(p) * 2.;
  float disc = smoothstep(1., .86, r) * (.55 + .45 * smoothstep(.55, .98, r)); // a soft disc with a slightly brighter rim, like a real lens
  gl_FragColor = vec4(vC, disc * vA * uOp);
}`;

export default function Backdrop({ lite, fade = 1 }: { lite: boolean; fade?: number }) {
  const sky = useMemo(() => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uFade: { value: fade } }, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false }), [fade]);
  const { geo, mat } = useMemo(() => {
    const n = lite ? 70 : 190;
    const box = 46;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const prm = new Float32Array(n * 2);
    let s = 91;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const pal = [
      [1.0, 0.7, 0.36],
      [0.35, 0.8, 0.95],
      [0.85, 0.5, 0.95],
      [1.0, 0.85, 0.6],
    ];
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (r() - 0.5) * box;
      pos[i * 3 + 1] = (r() - 0.5) * box * 0.5;
      pos[i * 3 + 2] = (r() - 0.5) * box;
      const c = pal[Math.floor(r() * pal.length)];
      const k = 0.5 + r() * 0.5;
      col.set([c[0] * k, c[1] * k, c[2] * k], i * 3);
      prm[i * 2] = 18 + Math.pow(r(), 2.2) * 80; // a few big discs, many small
      prm[i * 2 + 1] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aP", new THREE.BufferAttribute(prm, 2));
    const m = new THREE.ShaderMaterial({
      uniforms: { uCam: { value: new THREE.Vector3() }, uBox: { value: box }, uT: { value: 0 }, uScale: { value: 400 }, uOp: { value: 0.16 } },
      vertexShader: BOKEH_VERT,
      fragmentShader: BOKEH_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geo: g, mat: m };
  }, [lite]);
  useEffect(
    () => () => {
      sky.dispose();
      geo.dispose();
      mat.dispose();
    },
    [sky, geo, mat],
  );
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    sky.uniforms.uT.value = t;
    mat.uniforms.uT.value = t;
    mat.uniforms.uCam.value.copy(st.camera.position);
    // point size is in pixels: keep the discs the same apparent size at any screen height
    mat.uniforms.uScale.value = (st.size.height * st.gl.getPixelRatio()) / 2.4;
  }, -3);
  return (
    <>
      <mesh renderOrder={-10} frustumCulled={false} material={sky}>
        <sphereGeometry args={[160, 48, 24]} />
      </mesh>
      <points geometry={geo} material={mat} frustumCulled={false} renderOrder={-2} />
    </>
  );
}
