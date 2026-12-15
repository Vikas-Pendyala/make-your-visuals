/**
 * The site's sound design, synthesised live with the Web Audio API (no audio files to download).
 * It stays silent until the visitor switches it on (browsers require a click), and the choice is remembered.
 *
 *  - a low night-city drone with a slow breathing air layer
 *  - wind that follows how fast you scroll
 *  - a whoosh + chime when the camera glides to an episode
 *  - Sparky's electric zap and footsteps
 */

type Ctx = {
  ac: AudioContext;
  master: GainNode;
  wind: GainNode;
  windFilter: BiquadFilterNode;
  noise: AudioBuffer;
};

let ctx: Ctx | null = null;
let on = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

const KEY = "vw-sound";

function noiseBuffer(ac: AudioContext, seconds: number) {
  const b = ac.createBuffer(1, Math.floor(ac.sampleRate * seconds), ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function build(): Ctx | null {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  const ac = new AC();
  const master = ac.createGain();
  master.gain.value = 0;
  master.connect(ac.destination);
  const noise = noiseBuffer(ac, 2);

  // drone: two detuned saws + a sub sine, low-passed
  const drone = ac.createGain();
  drone.gain.value = 0.05;
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 230;
  lp.Q.value = 0.7;
  lp.connect(drone);
  drone.connect(master);
  const mk = (type: OscillatorType, f: number, g: number) => {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const gg = ac.createGain();
    gg.gain.value = g;
    o.connect(gg);
    gg.connect(lp);
    o.start();
    return o;
  };
  mk("sawtooth", 55, 0.5);
  mk("sawtooth", 55.45, 0.5);
  mk("sine", 110, 0.4);
  // slow breathing of the filter
  const lfo = ac.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoG = ac.createGain();
  lfoG.gain.value = 70;
  lfo.connect(lfoG);
  lfoG.connect(lp.frequency);
  lfo.start();

  // air: soft band-passed noise
  const air = ac.createBufferSource();
  air.buffer = noise;
  air.loop = true;
  const airBp = ac.createBiquadFilter();
  airBp.type = "bandpass";
  airBp.frequency.value = 700;
  airBp.Q.value = 0.4;
  const airG = ac.createGain();
  airG.gain.value = 0.014;
  air.connect(airBp);
  airBp.connect(airG);
  airG.connect(master);
  air.start();

  // wind: follows scroll speed
  const wsrc = ac.createBufferSource();
  wsrc.buffer = noise;
  wsrc.loop = true;
  const windFilter = ac.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 500;
  windFilter.Q.value = 0.7;
  const wind = ac.createGain();
  wind.gain.value = 0;
  wsrc.connect(windFilter);
  windFilter.connect(wind);
  wind.connect(master);
  wsrc.start();

  return { ac, master, wind, windFilter, noise };
}

function burst(c: Ctx, o: { dur: number; freqA: number; freqB: number; q: number; gain: number; type?: BiquadFilterType }) {
  const { ac } = c;
  const src = ac.createBufferSource();
  src.buffer = c.noise;
  const f = ac.createBiquadFilter();
  f.type = o.type ?? "bandpass";
  f.Q.value = o.q;
  const g = ac.createGain();
  const t = ac.currentTime;
  f.frequency.setValueAtTime(o.freqA, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(o.freqB, 30), t + o.dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + o.dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f);
  f.connect(g);
  g.connect(c.master);
  src.start(t, Math.random());
  src.stop(t + o.dur + 0.05);
}

function tone(c: Ctx, o: { type: OscillatorType; fA: number; fB: number; dur: number; gain: number; delay?: number }) {
  const { ac } = c;
  const t = ac.currentTime + (o.delay ?? 0);
  const osc = ac.createOscillator();
  osc.type = o.type;
  osc.frequency.setValueAtTime(o.fA, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(o.fB, 20), t + o.dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g);
  g.connect(c.master);
  osc.start(t);
  osc.stop(t + o.dur + 0.05);
}

export const sound = {
  isOn: () => on,
  subscribe(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
  /** call from a click handler: creates the audio context and fades the sound in or out */
  set(v: boolean) {
    if (v && !ctx) ctx = build();
    if (!ctx) return;
    on = v;
    try {
      localStorage.setItem(KEY, v ? "1" : "0");
    } catch {}
    if (v) void ctx.ac.resume();
    const t = ctx.ac.currentTime;
    ctx.master.gain.cancelScheduledValues(t);
    ctx.master.gain.setTargetAtTime(v ? 0.9 : 0, t, 0.35);
    emit();
  },
  /** the visitor chose sound on a previous visit: offer to resume (still needs a click to start) */
  remembered() {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  },
  setWind(speed: number) {
    if (!ctx || !on) return;
    const s = Math.max(0, Math.min(1, speed));
    const t = ctx.ac.currentTime;
    ctx.wind.gain.setTargetAtTime(s * 0.11, t, 0.12);
    ctx.windFilter.frequency.setTargetAtTime(380 + s * 1500, t, 0.15);
  },
  whoosh() {
    if (!ctx || !on) return;
    burst(ctx, { dur: 1.1, freqA: 280, freqB: 2600, q: 0.9, gain: 0.2 });
    burst(ctx, { dur: 1.3, freqA: 2600, freqB: 380, q: 0.9, gain: 0.12 });
  },
  chime() {
    if (!ctx || !on) return;
    tone(ctx, { type: "sine", fA: 880, fB: 870, dur: 1.2, gain: 0.07, delay: 0.55 });
    tone(ctx, { type: "sine", fA: 1318.5, fB: 1310, dur: 1.4, gain: 0.05, delay: 0.62 });
    tone(ctx, { type: "sine", fA: 1760, fB: 1750, dur: 1.5, gain: 0.025, delay: 0.7 });
  },
  zap() {
    if (!ctx || !on) return;
    burst(ctx, { dur: 0.32, freqA: 5200, freqB: 900, q: 0.6, gain: 0.3, type: "highpass" });
    tone(ctx, { type: "sawtooth", fA: 2000, fB: 110, dur: 0.24, gain: 0.07 });
    tone(ctx, { type: "sine", fA: 120, fB: 38, dur: 0.4, gain: 0.35 });
  },
  step() {
    if (!ctx || !on) return;
    burst(ctx, { dur: 0.07, freqA: 900, freqB: 300, q: 0.8, gain: 0.07, type: "lowpass" });
  },
};
