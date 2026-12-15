/**
 * The series lives on the same 3D map as the hero's window view. This module is the hand-off between the Series section
 * (DOM: title, card, rail, markers) and the hero scene (WebGL), so neither needs React state to talk to the other.
 *
 * Scrolling the pinned Series section IS the camera: the scene reads the scroll position, flies along the episodes, and
 * writes back which episode it is resting on (`sel`) and how visible the title should be (`titleVis`).
 */
import { episodes } from "@/lib/world";

export const EPISODE_COUNT = 5;

export const seriesStage = {
  /** episode the camera is resting on (written by the scene); -1 = the overview of the whole city */
  sel: -1,
  /** 0..1: how far the camera has flown out of the window toward the series (written by the hero scene) */
  q: 0,
  /** the eased position along the episodes, 0 (overview) .. 5 (last episode) (written by the hero scene) */
  uu: 0,
  /** 0..1 progress through the pinned section (written by the scene) */
  progress: 0,
  /** 1 while the big title is on screen, fading to 0 as the camera dives in (written by the scene) */
  titleVis: 1,
  /** 0..1: how much the photographic series scene covers the hero scene (written by it; the hero scene stops placing markers when it is > 0) */
  photoMode: 0,
  /** the real-world position the camera is over, interpolated between the episodes' true coordinates (written by the scene) */
  lat: 17.7205,
  lon: 83.301,
  /** 0..1: how far the night map has taken over from the aerial photos (eased toward `nightTarget`) */
  night: 1,
  /** the view the visitor chose: 1 = night map, 0 = aerial photos */
  nightTarget: 1,
  /** set by the Series section: scroll to an episode (-1 = overview) */
  go: null as null | ((i: number) => void),
  /** episode under the pointer (its beacon brightens) */
  hover: -1,
  /** the DOM marker for each episode; the scene moves them in the same frame as the camera */
  labels: [] as (HTMLElement | null)[],
  /** accumulated drag, eased by the scene */
  dragX: 0,
  dragY: 0,
  drag(dx: number, dy: number) {
    this.dragX = Math.max(-1, Math.min(1, this.dragX + dx));
    this.dragY = Math.max(-0.6, Math.min(0.6, this.dragY + dy));
  },
};

/** Scroll progress (0..1) at which the camera rests on an episode (-1 = overview). */
export const progressFor = (i: number) => (i + 1) / EPISODE_COUNT;

const cl = (x: number) => Math.max(0, Math.min(1, x));
let lastT = 0;
let pp = 0;
let qq = 0;

/**
 * Reads the scroll position of the pinned Series section and updates the shared state. Whichever scene is rendering calls
 * this every frame (calling it twice in a frame is harmless), so it keeps working while the other scene rests.
 */
export function stepSeries() {
  const el = typeof document !== "undefined" ? document.getElementById("series") : null;
  const now = performance.now();
  const dt = Math.min((now - lastT) / 1000, 0.05);
  lastT = now;
  if (!el || dt <= 0) return;
  const rc = el.getBoundingClientRect();
  const vh = window.innerHeight;
  const pr = cl(-rc.top / Math.max(rc.height - vh, 1));
  const qr = cl((vh - rc.top) / (vh * 0.95));
  pp += (pr - pp) * (1 - Math.exp(-dt * 11));
  qq += (qr - qq) * (1 - Math.exp(-dt * 14));
  const n = EPISODE_COUNT;
  const u = pp * n;
  const seg = Math.min(Math.floor(u), n - 1);
  const e1 = cl((u - seg - 0.1) / 0.8);
  const ep = e1 * e1 * e1 * (e1 * (e1 * 6 - 15) + 10); // quintic ease: long rests, one smooth glide between them
  const uu = Math.min(seg + ep, n);
  // the two map views cross over smoothly (about a second), whichever scene is rendering
  const nt = seriesStage.nightTarget;
  seriesStage.night += (nt - seriesStage.night) * (1 - Math.exp(-dt * 3.4));
  if (Math.abs(nt - seriesStage.night) < 0.002) seriesStage.night = nt;
  seriesStage.progress = pp;
  seriesStage.q = qq;
  seriesStage.uu = uu;
  seriesStage.titleVis = 1 - cl(uu / 0.55);
  seriesStage.sel = uu < 0.5 ? -1 : Math.min(n - 1, Math.round(uu) - 1);
  // live coordinates: glide between the true lat/lon of the places (the city centre is the overview)
  const gi = Math.min(Math.floor(uu), n - 1);
  const gf = uu - gi;
  const A = gi === 0 ? { lat: 17.7205, lon: 83.301 } : episodes[gi - 1].geo;
  const B = episodes[Math.min(gi, episodes.length - 1)].geo;
  seriesStage.lat = A.lat + (B.lat - A.lat) * gf;
  seriesStage.lon = A.lon + (B.lon - A.lon) * gf;
}
