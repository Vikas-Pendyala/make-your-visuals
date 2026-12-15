"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { ease } from "../movies/layout";
import type { GState } from "./data";

/**
 * A soft beam of warm light falling from above onto the hero picture, with slow drifting motes in it: a gallery spotlight. Very faint
 * on purpose; it shapes the space around the hero rather than glowing.
 */
const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = `precision highp float; varying vec2 vUv; uniform float uTime, uAlpha; uniform vec3 uColor;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float y = 1. - vUv.y;                         // 0 at the top, 1 at the floor
  float hw = mix(.06, .46, pow(y, .9));      // the beam widens as it falls
  float x = abs(vUv.x - .5);
  float core = 1. - smoothstep(hw * .25, hw, x);
  float shafts = .75 + .25 * n(vec2(vUv.x * 18., uTime * .08));
  float haze = .7 + .3 * n(vec2(vUv.x * 4. + uTime * .03, vUv.y * 3. - uTime * .05));
  float a = core * shafts * haze * smoothstep(0., .25, y) * (1. - smoothstep(.82, 1., y)) * uAlpha;
  gl_FragColor = vec4(uColor * a, a);
}`;

export default function HeroLight({ S, position, height = 9, width = 6, strength = 0.09 }: { S: React.RefObject<GState>; position: [number, number, number]; height?: number; width?: number; strength?: number }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: new THREE.Color(1, 0.78, 0.5) } },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  const geo = useMemo(() => new THREE.PlaneGeometry(width, height), [width, height]);
  useEffect(
    () => () => {
      mat.dispose();
      geo.dispose();
    },
    [mat, geo],
  );
  useFrame((st) => {
    const s = S.current!;
    mat.uniforms.uTime.value = st.clock.elapsedTime;
    mat.uniforms.uAlpha.value = strength * ease((s.t - 0.6) / 1.6) * (1 - s.leave) * (1 - 0.7 * ease(s.zp));
  }, -2);
  return <mesh geometry={geo} material={mat} position={position} renderOrder={-2} frustumCulled={false} />;
}
