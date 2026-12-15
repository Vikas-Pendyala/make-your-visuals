/**
 * Coordinates the opening sequence with the hero scene:
 *  - ready:    the hero scene has compiled and drawn a few frames (the intro waits for this, so shader
 *              compilation hitches happen while the screen is still black, not during the reel animation);
 *  - hold:     the hero scene rests while the reel plays, so two WebGL scenes never compete for the GPU;
 *  - revealed: the website is opening, so the hero text and bars may animate in.
 */
const state = { ready: false, hold: false, revealed: false };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const introGate = {
  getReady: () => state.ready,
  getHold: () => state.hold,
  getRevealed: () => state.revealed,
  setReady() {
    if (!state.ready) {
      state.ready = true;
      emit();
    }
  },
  set(v: boolean) {
    if (v !== state.hold) {
      state.hold = v;
      emit();
    }
  },
  setRevealed() {
    if (!state.revealed) {
      state.revealed = true;
      emit();
    }
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};
