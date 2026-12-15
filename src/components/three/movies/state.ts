import * as THREE from "three";

/**
 * Shared, mutable state of the Movies scene. The page (buttons, keys) writes to the "inputs"; the scene eases everything else toward them
 * every frame, so nothing jumps.
 */
export interface MoviesApi {
  /** the painting being dived into (-1: none) and how far in (0..1), driven by the page */
  zoom: { i: number; p: number };
  /** the painting under the pointer (-1: none) */
  hover: number;
  /** set by the page when the visitor leaves: the screens fly back into the projector and the light fades */
  leaving: boolean;
  /** which painting rests in the front slot (the carousel); the page changes it, the screens glide to their new places */
  front: number;
}

export interface SceneState {
  /** 0..1: the projector warming up */
  power: number;
  /** seconds since the entrance began (0 while it is held back) */
  t: number;
  /** 0..1: leaving */
  leave: number;
  /** the pointer, smoothed (-1..1) */
  ptr: THREE.Vector2;
  /** the slot (0 front, 1 middle, 2 back, cyclic) each painting is moving through */
  slot: number[];
  slotVel: number[];
  /** hover glow per painting */
  glow: number[];
  /** where each screen is on the way in the carousel, for pills and the beam */
  centres: THREE.Vector3[];
}

export const newSceneState = (): SceneState => ({
  power: 0,
  t: 0,
  leave: 0,
  ptr: new THREE.Vector2(),
  slot: [0, 1, 2],
  slotVel: [0, 0, 0],
  glow: [0, 0, 0],
  centres: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
});
