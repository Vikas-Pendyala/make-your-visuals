/**
 * Opening a 3D overlay (the casting card, the movies scene) through the page's iris used to open the hole on whatever happened to be
 * ready: sometimes an empty screen that popped into place a moment later. The gate fixes that:
 *   arm()     the click: an overlay is about to open, and the iris should wait for it
 *   markReady the overlay's 3D stage calls this once its first frames are drawn (pictures uploaded, shaders compiled)
 *   reveal()  the iris calls this as it starts to open, which is when the overlay's own opening animation begins
 * An overlay opened any other way (no iris) is never armed, so it simply starts at once.
 */
export const stageGate = {
  armed: false,
  ready: false,
  revealed: true,
  _resolve: null as null | (() => void),
  arm(): Promise<void> {
    this.armed = true;
    this.ready = false;
    this.revealed = false;
    return new Promise<void>((r) => {
      this._resolve = r;
    });
  },
  /** true while the stage has been told to wait for the reveal */
  get waiting() {
    return this.armed && !this.revealed;
  },
  markReady() {
    if (!this.armed || this.ready) return;
    this.ready = true;
    this._resolve?.();
    this._resolve = null;
  },
  reveal() {
    this.revealed = true;
    this.armed = false;
    // an iris that gave up waiting must not leave the promise hanging
    this._resolve?.();
    this._resolve = null;
  },
};
