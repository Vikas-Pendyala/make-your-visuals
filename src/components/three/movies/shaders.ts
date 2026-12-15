/** GLSL for the Movies scene */

const HASH = /* glsl */ `
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), f.x), mix(hash21(i + vec2(0., 1.)), hash21(i + vec2(1., 1.)), f.x), f.y); }
`;

// ------------------------------------------------------------------ the painting on a glass screen
export const SCREEN_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vW; varying vec3 vN;
void main(){
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const SCREEN_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv; varying vec3 vW; varying vec3 vN;
uniform sampler2D uMap;
uniform float uTime, uAlpha, uGlow, uBoost, uAspect, uFx, uFlat, uRefl, uPlane;
uniform vec2 uPar;          // how far the painting is nudged behind the glass (follows the camera)
uniform vec4 uCrop;         // uv offset (xy) and scale (zw): fits the painting to the screen's shape
uniform float uWater;       // y (0 top .. 1 bottom) where the painting's water / street begins; 2 = none
${HASH}
float rainLayer(vec2 uv, float aspect, float t, float scale, float speed, float seed){
  vec2 p = vec2(uv.x * aspect, uv.y);
  p.x += p.y * 0.2;
  vec2 g = vec2(p.x * scale, p.y * 3.2 - t * speed);
  float col = floor(g.x);
  float r = hash21(vec2(col, seed));
  float y = fract(g.y + r * 9.0);
  float streak = smoothstep(0.0, 0.02, y) * smoothstep(0.42, 0.03, y);
  float x = abs(fract(g.x) - 0.5);
  float width = smoothstep(0.10, 0.0, x);
  return streak * width * step(0.5, hash21(vec2(col, seed + 3.7)));
}
void main(){
  vec2 uv = vUv * uCrop.zw + uCrop.xy;
  // the painting sits a little behind the glass
  uv += uPar * 0.012;
  uv = (uv - 0.5) / 1.025 + 0.5;
  // calm shimmer in the water / wet street, and the lights quietly flicker
  float wmask = smoothstep(uWater, uWater + 0.12, vUv.y);
  uv.x += sin(vUv.y * 120. + uTime * 1.6 + vUv.x * 30.) * 0.0011 * wmask;
  uv.y += sin(vUv.x * 80. - uTime * 1.2) * 0.0007 * wmask;
  vec3 c = pow(texture2D(uMap, uv).rgb, vec3(2.2));      // display values -> linear light
  float lum = dot(c, vec3(.299, .587, .114));
  float warm = smoothstep(.5, .95, lum) * smoothstep(0.02, .25, c.r - c.b);
  float fl = .86 + .14 * sin(uTime * (3. + hash21(floor(uv * 160.)) * 5.) + hash21(floor(uv * 160.) + 7.) * 40.);
  c *= mix(1., fl, warm * 0.9);
  // weather inside the painting
  vec3 add = vec3(0.);
  if (uFx < 0.5) {
    float r = rainLayer(vUv, uAspect, uTime, 38., 3.4, 1.) + .7 * rainLayer(vUv, uAspect, uTime, 62., 4.6, 5.) + .5 * rainLayer(vUv, uAspect, uTime, 96., 5.8, 9.);
    add += vec3(.62, .78, 1.) * r * .26;
  } else if (uFx < 1.5) {
    // spores rising through the cave
    vec2 p = vec2(vUv.x * uAspect, vUv.y) * 9.;
    p.y += uTime * .35;
    vec2 id = floor(p), f = fract(p) - .5;
    float h = hash21(id);
    vec2 o = vec2(hash21(id + 3.1), hash21(id + 8.7)) - .5;
    float d = length(f - o * .6);
    float tw = .5 + .5 * sin(uTime * 2. + h * 30.);
    add += vec3(.3, 1., .9) * smoothstep(.07, .0, d) * step(.7, h) * tw * .55;
  } else {
    // warm dust in the studio light
    vec2 p = vec2(vUv.x * uAspect, vUv.y) * 7.;
    p += vec2(uTime * .05, -uTime * .12);
    vec2 id = floor(p), f = fract(p) - .5;
    float h = hash21(id + 11.);
    vec2 o = vec2(hash21(id + 1.3), hash21(id + 5.7)) - .5;
    float d = length(f - o * .7);
    add += vec3(1., .78, .45) * smoothstep(.06, .0, d) * step(.72, h) * (.5 + .5 * sin(uTime + h * 20.)) * .5;
  }
  c += add;
  // the glass: a soft sweep of light, light caught along the edges (warm on the side facing the projector, cool on the far side)
  float band = smoothstep(.0, .12, .5 - abs(fract(vUv.x * .55 - vUv.y * .22 - uTime * .035) - .5));
  c += c * band * .10 + vec3(.9, .82, .7) * band * .02;
  float ex = min(vUv.x, 1. - vUv.x) * uAspect;
  float ey = min(vUv.y, 1. - vUv.y);
  float e = min(ex, ey * 1.6);
  float edge = exp(-e * 38.);
  vec3 edgeCol = mix(vec3(1., .72, .32), vec3(.45, .85, 1.), smoothstep(.15, .85, vUv.x));
  c += edgeCol * edge * .55;
  c *= 1. - smoothstep(.25, .0, e) * .18;
  // top-down shading so the painting reads as lit glass, not a flat print
  c *= .94 + .1 * vUv.y;
  c *= 1. + uGlow * .22 + uBoost;
  c += uGlow * vec3(.05, .035, .01);
  if (uFlat > 0.) c = vec3(uFlat);
  float al = uAlpha;
  if (uRefl > 0.) {
    // the wet floor's mirror image: dimmer and fainter the further it is below the floor, with a soft shimmer
    float depth = max(0., uPlane - vW.y);
    al *= uRefl * (1. - smoothstep(0., 3.4, depth)) * (.8 + .2 * sin(vW.x * 9. + uTime * 1.3 + depth * 20.));
    c *= .8;
  }
  gl_FragColor = vec4(c, al);
}`;

// ------------------------------------------------------------------ the projector's beam of light
export const BEAM_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vW; varying vec3 vN;
void main(){
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const BEAM_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv; varying vec3 vW; varying vec3 vN;
uniform float uTime, uStrength, uSeed, uFalloff, uStreak, uDebug;
uniform vec3 uColor;
void main(){
  float t = vUv.y;
  float ang = vUv.x * 6.2831853;
  vec3 V = normalize(cameraPosition - vW);
  // a cone seen from the side is thickest through its middle and thin at its edges
  float edge = pow(abs(dot(normalize(vN), V)), 1.6);
  float s1 = .5 + .5 * sin(ang * 7. + uSeed + uTime * .21);
  float s2 = .5 + .5 * sin(ang * 13. + uSeed * 2.1 - uTime * .33);
  float s3 = .5 + .5 * sin(ang * 29. + uSeed * 3.7 + uTime * .5);
  float rays = mix(1., .06 + .94 * pow(s1 * .4 + s2 * .35 + s3 * .25, 1.6) * 1.9, uStreak);
  float fall = exp(-t * uFalloff) * smoothstep(0., .035, t) * (1. - smoothstep(.72, 1., t));
  float flick = .93 + .045 * sin(uTime * 24. + uSeed) + .025 * sin(uTime * 47. + 1.3);
  float a = edge * rays * fall * flick * uStrength;
  if (uDebug > .5) { gl_FragColor = vec4(uColor * .12 * (.3 + .7 * edge), .12); return; }
  gl_FragColor = vec4(uColor * a, a);
}`;

// ------------------------------------------------------------------ the star-burst of rays fanning out of the lens (drawn flat to the view, as in the picture)
export const RAYS_VERT = /* glsl */ `
attribute vec3 aRay;   // x: 0 at the lens .. 1 at the tip, y: -1 .. 1 across the ray, z: this ray's own random number
varying vec3 vRay;
void main(){
  vRay = aRay;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const RAYS_FRAG = /* glsl */ `
precision highp float;
varying vec3 vRay;
uniform float uTime, uStrength;
uniform vec3 uColor;
void main(){
  float along = vRay.x, across = abs(vRay.y), r = vRay.z;
  float body = pow(1. - across, 2.2);
  float fade = pow(1. - along, 1.35) * smoothstep(0., .02, along);
  float shimmer = .72 + .28 * sin(uTime * (.9 + r * 2.4) + r * 60.);
  float flick = .94 + .04 * sin(uTime * 24. + r * 9.) + .02 * sin(uTime * 51.);
  float a = body * fade * shimmer * flick * uStrength * (.35 + .65 * r);
  gl_FragColor = vec4(uColor * a, a);
}`;

// ------------------------------------------------------------------ floating dust, brighter inside the beam
export const DUST_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime, uSize, uPixel;
uniform vec3 uLens, uDir;
uniform float uSpread, uLen;
varying float vA; varying float vWarm;
void main(){
  vec3 p = position;
  float t = uTime * (.05 + aSeed.w * .08);
  p.y += mod(t + aSeed.x, 1.) * 1.2;
  p.x += sin(uTime * .15 + aSeed.y * 40.) * .22;
  p.z += cos(uTime * .12 + aSeed.z * 40.) * .22;
  vec3 rel = p - uLens;
  float along = dot(rel, uDir);
  float rad = length(rel - uDir * along);
  float cone = exp(-pow(rad / max(uSpread * (.25 + along * .09), .25), 2.)) * smoothstep(-.2, 1.2, along) * (1. - smoothstep(uLen * .8, uLen, along));
  float tw = .55 + .45 * sin(uTime * (1.2 + aSeed.w * 2.5) + aSeed.x * 60.);
  vA = (.05 + cone * 1.5) * tw;
  vWarm = cone;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPixel * (.6 + aSeed.w * 1.4) / max(-mv.z, 1.) * 46. * (1. + vWarm * .8);
}`;

export const DUST_FRAG = /* glsl */ `
precision highp float;
varying float vA; varying float vWarm;
void main(){
  vec2 c = gl_PointCoord - .5;
  float d = length(c);
  float a = smoothstep(.5, .0, d);
  a *= a;
  vec3 col = mix(vec3(.55, .75, .9), vec3(1., .78, .42), clamp(vWarm * 1.5, 0., 1.));
  gl_FragColor = vec4(col * vA * a * 1.6, vA * a);
}`;

// ------------------------------------------------------------------ the room behind everything
export const BACKDROP_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime, uAlpha;
${HASH}
void main(){
  vec2 p = vUv;
  // colours are written as they look on screen (sRGB), and converted at the end
  vec3 top = vec3(.035, .075, .110);
  vec3 mid = vec3(.050, .135, .190);
  vec3 low = vec3(.025, .055, .080);
  vec3 c = mix(low, mid, smoothstep(.1, .55, p.y));
  c = mix(c, top, smoothstep(.55, 1., p.y));
  // teal haze behind the screens, a warm wash where the projector throws its light
  c += vec3(.0, .10, .12) * exp(-pow(length((p - vec2(.64, .55)) * vec2(1.2, 1.5)), 2.) * 7.) * .6;
  c += vec3(.55, .30, .08) * exp(-pow(length((p - vec2(.34, .44)) * vec2(1.1, 1.8)), 2.) * 9.) * .14;
  c += vec3(.28, .20, .06) * exp(-pow(length((p - vec2(.90, .86)) * vec2(1.2, 1.5)), 2.) * 12.) * .22;
  // faint bokeh far away
  vec2 g = floor(p * vec2(34., 20.));
  float h = hash21(g);
  vec2 f = fract(p * vec2(34., 20.)) - .5;
  float b = smoothstep(.34, .0, length(f - (vec2(hash21(g + 3.), hash21(g + 8.)) - .5) * .5)) * step(.965, h);
  c += mix(vec3(.2, .5, .6), vec3(.7, .45, .15), hash21(g + 5.)) * b * .07 * (.6 + .4 * sin(uTime * .6 + h * 30.));
  gl_FragColor = vec4(pow(max(c, 0.), vec3(2.2)), uAlpha);
}`;

// ------------------------------------------------------------------ rain on the floor: expanding rings and a wet sheen
export const RIPPLE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime, uAlpha;
${HASH}
void main(){
  vec2 p = vUv * vec2(26., 16.);
  vec2 id = floor(p);
  vec2 f = fract(p) - .5;
  float acc = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = id + vec2(float(i), float(j));
    float h = hash21(cell);
    float ph = fract(uTime * (.22 + h * .18) + h * 7.);
    vec2 c = vec2(hash21(cell + 2.3), hash21(cell + 9.1)) - .5;
    vec2 d = (f - vec2(float(i), float(j))) - c * .8;
    d.y *= 1.9;
    float r = length(d);
    float rad = ph * .55;
    float ring = smoothstep(.035, .0, abs(r - rad)) * (1. - ph) * (1. - ph);
    acc += ring * step(.55, h);
  }
  float edge = smoothstep(0., .18, vUv.x) * smoothstep(1., .82, vUv.x) * smoothstep(0., .1, vUv.y) * smoothstep(1., .6, vUv.y);
  gl_FragColor = vec4(vec3(.7, .85, 1.) * acc * .5 * edge, acc * .5 * edge * uAlpha);
}`;

// ------------------------------------------------------------------ the final grade: teal shadows, warm lights, a little fringe, vignette, grain
export const GRADE = {
  uniforms: { tDiffuse: { value: null as unknown }, uTime: { value: 0 }, uRes: { value: [1, 1] as unknown }, uFade: { value: 1 }, uFringe: { value: 0.010 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, uFade, uFringe; uniform vec2 uRes;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 c = vUv - .5;
  float r2 = dot(c * vec2(uRes.x / uRes.y, 1.), c * vec2(uRes.x / uRes.y, 1.));
  vec2 off = c * r2 * uFringe;
  vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
  float lum = dot(col, vec3(.299, .587, .114));
  col = mix(col * vec3(.94, 1.0, 1.06), col * vec3(1.05, 1.0, .94), smoothstep(.2, .75, lum));
  col = (col - .5) * 1.05 + .5;
  col *= 1. - smoothstep(.16, .62, r2) * .55;
  col += (hash(vUv * uRes + fract(uTime) * 91.) - .5) * .028;
  gl_FragColor = vec4(max(col, 0.) * uFade, 1.);
}`,
};
