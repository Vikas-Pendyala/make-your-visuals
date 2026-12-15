import { getLenis, goTo } from "@/lib/lenis";

/**
 * Page transitions. The page is one long scroll, so a "page change" is a film iris: a dark circle blooms out from where you
 * clicked, the content swaps while the screen is covered, then a round hole opens from the centre onto the new place.
 */
export interface Origin {
  x: number;
  y: number;
  /** small caption shown on the dark screen, e.g. the destination */
  label?: string;
  /** "iris" (opening things) or "shutter" (jumping between sections, the default for warpTo) */
  style?: "iris" | "shutter";
}

/** `ready`: the iris holds shut until this settles (with a time limit); `reveal`: called as the iris starts to open */
export interface TransitionOpts {
  ready?: () => Promise<unknown>;
  /** the longest the cover waits for `ready`, in ms (default 3500) */
  maxWait?: number;
  reveal?: () => void;
}

type Runner = (origin: Origin, mid: () => void, opts?: TransitionOpts) => Promise<void>;
let runner: Runner | null = null;
export const setTransition = (r: Runner | null) => {
  runner = r;
};

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** run `mid` (the actual content change) behind the iris */
export const transitionTo = async (origin: Origin, mid: () => void, opts?: TransitionOpts) => {
  if (!runner || reduced()) {
    mid();
    opts?.reveal?.();
    return;
  }
  await runner(origin, mid, opts);
};

const centre = (): Origin => ({ x: window.innerWidth / 2, y: window.innerHeight / 2 });

/** jump to a section through the iris (short hops just glide) */
export const warpTo = (selector: string, origin?: Origin) => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return;
  const far = Math.abs(el.getBoundingClientRect().top) > window.innerHeight * 0.9;
  if (!far || !runner || reduced()) {
    goTo(selector);
    return;
  }
  void transitionTo({ ...(origin ?? centre()), label: origin?.label, style: origin?.style ?? "shutter" }, () => {
    const l = getLenis();
    if (l) l.scrollTo(el, { immediate: true, force: true });
    else el.scrollIntoView({ behavior: "instant" as ScrollBehavior });
  });
};
