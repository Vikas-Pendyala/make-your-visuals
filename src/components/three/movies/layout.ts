import * as THREE from "three";
import poses from "./poses.json";

/**
 * Where everything sits. The Movies scene is a real 3D room, but it is laid out to match the client's picture (1672 x 941):
 * the camera looks level, its horizon sits low in the frame (so the floor and the reflections fill the bottom), and every object
 * is placed by "the picture pixel it covers, at this depth". `px(x, y, depth)` turns such a spot into a world position.
 */
export const DESIGN = { w: 1672, h: 941 };
/** the picture's own camera: focal length in design pixels, and the pixel the camera looks at (the horizon line is y = cy) */
export const CAM = { f: 1225.7, cx: 836, cy: 655 };
/** the floor, relative to the camera's eye height */
export const FLOOR_Y = -1.53;

export const px = (x: number, y: number, depth: number) => new THREE.Vector3(((x - CAM.cx) / CAM.f) * depth, -((y - CAM.cy) / CAM.f) * depth, -depth);

/** the projector: its plinth centre in the picture, and how far away it stands */
export const PROJECTOR = { x: 292, depth: 10 };
export const PROJECTOR_POS = new THREE.Vector3(((PROJECTOR.x - CAM.cx) / CAM.f) * PROJECTOR.depth, FLOOR_Y, -PROJECTOR.depth);
/** the projector is drawn 1.1x its modelled size */
export const PROJECTOR_SCALE = 1.04;

export type SlotName = "front" | "middle" | "back";
export const SLOTS: SlotName[] = ["front", "middle", "back"];

export interface Slot {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  /** outer size of the glass slab (world units) */
  size: [number, number];
  /** how much of the slab the rim takes (fractions of width / height); the painting is the inside */
  inset: [number, number];
  /** the "01 Selected films" pill, in the slab's own plane (origin at the slab centre) */
  pill: { centre: [number, number]; size: [number, number]; rot: number };
}

export const SLOT_DATA: Slot[] = SLOTS.map((n) => {
  const p = (poses as Record<string, { pos: number[]; quat: number[]; size: number[]; inset: number[]; pill: { centre: number[]; size: number[]; rot: number } }>)[n];
  return {
    pos: new THREE.Vector3(...(p.pos as [number, number, number])),
    quat: new THREE.Quaternion(...(p.quat as [number, number, number, number])),
    size: p.size as [number, number],
    inset: p.inset as [number, number],
    pill: { centre: p.pill.centre as [number, number], size: p.pill.size as [number, number], rot: p.pill.rot },
  };
});

/** the three paintings, in the order of the film list; `slot` is where each rests when it is the one in front */
export const FILMS = [
  { id: "selected", num: "01", title: "Selected films", texture: "/movies/s-front.webp", aspect: 3.2 },
  { id: "worlds", num: "02", title: "Visual worlds", texture: "/movies/s-middle.webp", aspect: 2.5 },
  { id: "scenes", num: "03", title: "Behind the scenes", texture: "/movies/s-back.webp", aspect: 2.1 },
] as const;

/** the lens of the projector, in the projector's own frame (origin: plinth centre on the floor, +x toward the lens, +z toward us) */
export const LENS_LOCAL = new THREE.Vector3(1.04 * 1.04 * Math.cos(0.2), 1.48 * 1.04, -1.04 * 1.04 * Math.sin(0.2));

/** Writes a pinhole projection: focal length `f` and principal point (cx, cy), both in window pixels. */
export function applyPinhole(camera: THREE.PerspectiveCamera, W: number, H: number, f: number, cx: number, cy: number) {
  const near = camera.near;
  const far = camera.far;
  const e = camera.projectionMatrix.elements;
  e[0] = (2 * f) / W;
  e[4] = 0;
  e[8] = 1 - (2 * cx) / W;
  e[12] = 0;
  e[1] = 0;
  e[5] = (2 * f) / H;
  e[9] = (2 * cy) / H - 1;
  e[13] = 0;
  e[2] = 0;
  e[6] = 0;
  e[10] = -(far + near) / (far - near);
  e[14] = (-2 * far * near) / (far - near);
  e[3] = 0;
  e[7] = 0;
  e[11] = -1;
  e[15] = 0;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.aspect = W / H;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(H / (2 * f)));
}

/**
 * The picture's camera, fitted to the window: a pinhole whose principal point is below the middle of the frame (a "shifted lens", so
 * the horizon sits low and the floor fills the bottom). `f` scales with the window's height; windows narrower than the picture zoom out
 * so the whole composition always fits.
 */
export function setPinhole(camera: THREE.PerspectiveCamera, W: number, H: number, zoomOut = 1) {
  const aspect = W / H;
  const fit = Math.min(1, aspect / (DESIGN.w / DESIGN.h)) * zoomOut;
  const f = CAM.f * (H / DESIGN.h) * fit;
  const cx = W / 2;
  const cy = (CAM.cy / DESIGN.h) * H;
  applyPinhole(camera, W, H, f, cx, cy);
  return { f, cx, cy, fit };
}

/** extra room on the sides of a window wider than the picture, in world units at a given depth (for anchoring things to the edges) */
export function sideRoom(W: number, H: number, depth: number) {
  const aspect = W / H;
  const extra = Math.max(0, aspect - DESIGN.w / DESIGN.h);
  return ((extra * H) / 2 / (CAM.f * (H / DESIGN.h))) * depth;
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const ease = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const back = (t: number, c1 = 1.25) => {
  const c3 = c1 + 1;
  const x = clamp01(t) - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
};
