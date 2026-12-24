// Regional stereo recordings crossfade after a short dwell. Use the original
// procedural beds only when the browser can't fetch or decode a recording.
import { joinLoop, loadSoundscape } from './soundscapes.ts';

export type Noise = 'white' | 'pink' | 'brown';
const NOISES: readonly Noise[] = ['brown', 'pink', 'white'];
interface NoiseWork {
  kind: Noise;
  buf: AudioBuffer;
  fill: Generator<void>;
}
export type Spot = 'bird' | 'robin' | 'cricket' | 'owl' | 'drip' | 'crackle' | 'clink' | 'gull';

export interface Layer {
  noise: Noise;
  filter: BiquadFilterType;
  freq: number;
  q?: number;
  /** level (noise is full scale before the filter) */
  vol: number;
  /** a slow wobble on the level: rate in Hz, depth as a share of the level */
  lfo?: [number, number];
  /** a slow wobble on the filter: rate in Hz, depth in Hz */
  sweep?: [number, number];
}
export interface Bed {
  layers: Layer[];
  /** little sounds: what, every [min, max] seconds, how loud */
  spots: { kind: Spot; every: [number, number]; vol: number }[];
  /** an echo on the little sounds (seconds between repeats), for the mine and the hall */
  echo?: number;
}

const breeze: Layer = { noise: 'pink', filter: 'lowpass', freq: 650, vol: 0.05, lfo: [0.07, 0.55] };
const leaves: Layer = { noise: 'white', filter: 'highpass', freq: 3200, vol: 0.006, lfo: [0.11, 0.8] };
const stream: Layer = {
  noise: 'white',
  filter: 'bandpass',
  freq: 2100,
  q: 0.8,
  vol: 0.02,
  lfo: [3.1, 0.25],
  sweep: [0.23, 500],
};
const gusts: Layer = {
  noise: 'brown',
  filter: 'bandpass',
  freq: 420,
  q: 0.6,
  vol: 0.18,
  lfo: [0.05, 0.7],
  sweep: [0.07, 180],
};
const swell: Layer = {
  noise: 'brown',
  filter: 'lowpass',
  freq: 600,
  vol: 0.05,
  lfo: [0.09, 0.8],
  sweep: [0.09, 280],
};
const foam: Layer = { noise: 'pink', filter: 'highpass', freq: 2400, vol: 0.004, lfo: [0.09, 0.9] };
const snowWind: Layer = { noise: 'brown', filter: 'lowpass', freq: 360, vol: 0.035, lfo: [0.045, 0.75] };
const hush: Layer = { noise: 'white', filter: 'highpass', freq: 5000, vol: 0.0014, lfo: [0.06, 0.8] };
const rumble: Layer = { noise: 'brown', filter: 'lowpass', freq: 160, vol: 0.036, lfo: [0.03, 0.3] };
const room: Layer = { noise: 'brown', filter: 'lowpass', freq: 260, vol: 0.04 };
const fire: Layer = { noise: 'pink', filter: 'lowpass', freq: 850, vol: 0.018, lfo: [0.4, 0.4] };
const murmur: Layer = { noise: 'pink', filter: 'bandpass', freq: 520, q: 1.2, vol: 0.07, lfo: [2.3, 0.35] };
const chatter: Layer = { noise: 'pink', filter: 'bandpass', freq: 950, q: 1.5, vol: 0.035, lfo: [3.7, 0.5] };

const birds = { kind: 'bird' as const, every: [2.5, 7] as [number, number], vol: 0.05 };
const crickets = { kind: 'cricket' as const, every: [0.8, 2.6] as [number, number], vol: 0.022 };
const owl = { kind: 'owl' as const, every: [20, 45] as [number, number], vol: 0.04 };

export const BEDS: Record<string, Bed> = {
  meadow: { layers: [breeze], spots: [birds] },
  meadow_night: { layers: [{ ...breeze, vol: 0.04 }], spots: [crickets, owl] },
  stream: { layers: [breeze, stream], spots: [birds] },
  stream_night: { layers: [{ ...breeze, vol: 0.04 }, stream], spots: [crickets] },
  forest: { layers: [{ ...breeze, freq: 500 }, leaves], spots: [{ ...birds, every: [1.5, 5] }] },
  forest_night: {
    layers: [{ ...breeze, freq: 500, vol: 0.04 }, leaves],
    spots: [crickets, { ...owl, every: [12, 30] }],
  },
  waves: { layers: [swell, foam], spots: [{ kind: 'gull', every: [10, 26], vol: 0.03 }] },
  waves_night: { layers: [swell, foam], spots: [{ ...crickets, every: [2, 5] }] },
  wind: { layers: [gusts], spots: [] },
  wind_night: { layers: [gusts], spots: [{ ...owl, every: [30, 60] }] },
  snow: { layers: [snowWind, hush], spots: [{ kind: 'robin', every: [8, 18], vol: 0.035 }] },
  snow_night: { layers: [snowWind, hush], spots: [{ ...owl, every: [25, 50], vol: 0.03 }] },
  mine: { layers: [rumble], spots: [{ kind: 'drip', every: [1.5, 5], vol: 0.05 }], echo: 0.24 },
  hall: { layers: [{ ...rumble, vol: 0.03 }], spots: [{ kind: 'drip', every: [4, 9], vol: 0.04 }], echo: 0.31 },
  cafe: { layers: [murmur, chatter, room], spots: [{ kind: 'clink', every: [3, 9], vol: 0.03 }] },
  hearth: { layers: [room, fire], spots: [{ kind: 'crackle', every: [0.15, 0.9], vol: 0.03 }] },
  room: { layers: [room], spots: [] },
};

/** The bed under each place's tune; a tune not named here has none (the title, mini-games, cutscenes). */
const BY_TUNE: Record<string, string> = {
  home: 'meadow',
  square: 'meadow',
  day: 'meadow',
  village: 'meadow',
  heeler: 'meadow',
  peppa: 'meadow',
  plains: 'meadow',
  bing: 'stream',
  valley: 'stream',
  gum: 'forest',
  forest: 'forest',
  bay: 'waves',
  treasure: 'waves',
  lighthouse: 'waves',
  lighthouse_mid: 'wind',
  lighthouse_top: 'wind',
  lookout: 'wind',
  crater: 'wind',
  windmill: 'wind',
  cave: 'mine',
  grotto: 'mine',
  hall: 'hall',
  cafe: 'cafe',
  cottage: 'hearth',
  heeler_in: 'hearth',
  peppa_in: 'hearth',
  bing_in: 'hearth',
  nook: 'hearth',
  workshop: 'hearth',
  dollhouse: 'room',
  post: 'room',
  school: 'room',
  greenhouse: 'room',
};
/** beds that turn to wind and snow when the island is snowy */
const SNOWY = new Set(['meadow', 'stream', 'forest', 'wind']);

/** The bed for where she stands, from the place's tune; outdoors in winter the open ground is wind and snow. */
export function bedFor(tune: string, o: { snow?: boolean } = {}): string {
  const night = tune.endsWith('_night');
  let bed = BY_TUNE[night ? tune.slice(0, -6) : tune] ?? '';
  if (o.snow && SNOWY.has(bed)) bed = 'snow';
  if (night && BEDS[`${bed}_night`]) bed = `${bed}_night`;
  return bed;
}

/** seconds to cross-fade one bed into the next */
export const AMB_FADE = 2.4;
/** a new bed is taken only after she has been there this long */
export const AMB_DWELL = 0.8;
/** little sounds are scheduled this far ahead of the audio clock */
const AHEAD = 0.25;
/** at most this many little sounds alive at once */
const SPOT_CAP = 12;

interface Live {
  id: string;
  bed: Bed;
  out: GainNode;
  /** where the little sounds go: straight out, and through the echo when the bed has one */
  spotIn: GainNode;
  nodes: AudioNode[];
  sources: AudioScheduledSourceNode[];
  loaded?: Promise<void>;
  procedural: boolean;
  /** what came while she was leaving and waits in case she turns back: the recording, or word that it failed */
  late?: AudioBuffer | 'failed';
  next: number[];
  dieAt: number;
  from: number;
  to: number;
  t0: number;
  t1: number;
}

/** how long a place waits for its recording before the made sounds take over, in milliseconds */
export const PATIENCE = 5000;

function inTime<T>(work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Soundscape too slow')), PATIENCE);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export class AmbiencePlayer {
  readonly ctx: BaseAudioContext;
  readonly out: AudioNode;
  beds: Live[] = [];
  target = '';
  /** little sounds playing now (for tests and the cap) */
  spots = 0;
  private pending: { id: string; since: number } | null = null;
  private noise = new Map<Noise, AudioBuffer>();
  private warming?: NoiseWork;
  private rand: () => number;

  constructor(ctx: BaseAudioContext, out: AudioNode, rand: () => number = Math.random) {
    this.ctx = ctx;
    this.out = out;
    this.rand = rand;
  }

  /** Ask for a bed ('' = quiet). With a dwell, the change waits until the same bed has been asked for that long. */
  want(id: string, fade = AMB_FADE, dwell = 0): void {
    if (dwell <= 0) {
      this.pending = null;
      this.commit(id, fade);
      return;
    }
    if (id === this.target) {
      this.pending = null;
      return;
    }
    if (this.pending?.id === id) return;
    this.pending = { id, since: this.ctx.currentTime };
  }

  /** Make the loops in slices, including while waiting for the first tap.
   * A first visit to the cave used to make its whole rumble on the door frame. */
  prepare(): void {
    if (typeof this.ctx.decodeAudioData === 'function' || this.noise.size === NOISES.length) return;
    const work = (this.warming ??= this.beginNoise(NOISES.find((k) => !this.noise.has(k))!));
    if (work.fill.next().done) {
      this.noise.set(work.kind, work.buf);
      this.warming = undefined;
    }
  }

  /** Call every frame. */
  tick(): void {
    const now = this.ctx.currentTime;
    const p = this.pending;
    if (p && now - p.since >= AMB_DWELL) {
      this.pending = null;
      this.commit(p.id, AMB_FADE);
    }
    this.prepare();
    this.sweep(now);
    for (const b of [...this.beds]) {
      if (now >= b.dieAt) {
        this.kill(b);
        continue;
      }
      if (!b.procedural || b.dieAt !== Number.POSITIVE_INFINITY) continue;
      b.bed.spots.forEach((s, i) => {
        // a page that slept: start counting again from now instead of playing the lost ones
        if (b.next[i]! < now - 1) b.next[i] = now + this.gap(s.every);
        if (b.next[i]! < now + AHEAD) {
          if (this.spots < SPOT_CAP) this.spot(b, s.kind, s.vol, Math.max(now, b.next[i]!));
          b.next[i] = b.next[i]! + this.gap(s.every);
        }
      });
    }
  }

  private gap([lo, hi]: [number, number]): number {
    return lo + (hi - lo) * this.rand();
  }

  private commit(id: string, fade: number): void {
    if (id === this.target) return;
    this.target = id;
    const now = this.ctx.currentTime;
    let found = false;
    for (const b of this.beds) {
      if (b.id === id) {
        found = true;
        b.dieAt = Number.POSITIVE_INFINITY;
        this.ramp(b, 1, fade, now);
        const late = b.late;
        b.late = undefined;
        if (late === 'failed') this.fallback(b);
        else if (late) this.start(b, late);
      } else if (b.dieAt === Number.POSITIVE_INFINITY) {
        this.ramp(b, 0, fade, now);
        b.dieAt = now + fade;
      }
    }
    const bed = BEDS[id];
    if (found || !bed) return;
    const c = this.ctx;
    const out = c.createGain();
    out.gain.value = 0;
    out.connect(this.out);
    const spotIn = c.createGain();
    spotIn.connect(out);
    const b: Live = {
      id,
      bed,
      out,
      spotIn,
      nodes: [out, spotIn],
      sources: [],
      procedural: false,
      next: bed.spots.map((s) => now + this.gap(s.every) * 0.5),
      dieAt: Number.POSITIVE_INFINITY,
      from: 0,
      to: 0,
      t0: now,
      t1: now,
    };
    this.beds.push(b);
    this.ramp(b, 1, fade, now);
    if (typeof c.decodeAudioData === 'function') b.loaded = this.recording(b);
    else this.fallback(b);
  }

  private async recording(b: Live): Promise<void> {
    const c = this.ctx;
    try {
      const buffer = await inTime(loadSoundscape(c, b.id));
      // A slow response may arrive after the player has left the room, or while its fade still runs.
      if (!this.beds.includes(b)) return;
      if (b.dieAt !== Number.POSITIVE_INFINITY) {
        b.late = buffer;
        return;
      }
      this.start(b, buffer);
    } catch {
      if (!this.beds.includes(b)) return;
      if (b.dieAt === Number.POSITIVE_INFINITY) this.fallback(b);
      else b.late = 'failed';
    }
  }

  private start(b: Live, buffer: AudioBuffer): void {
    const c = this.ctx;
    try {
      const [start, end] = joinLoop(buffer);
      const src = c.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.loopStart = start;
      src.loopEnd = end;
      const gain = c.createGain();
      const now = c.currentTime;
      gain.gain.setValueAtTime(0, now);
      const level = b.id.endsWith('_night') ? 0.072 : 0.1;
      gain.gain.linearRampToValueAtTime(level, now + 0.45);
      src.connect(gain).connect(b.out);
      b.nodes.push(src, gain);
      b.sources.push(src);
      src.start(now, start + this.rand() * (end - start));
    } catch {
      this.fallback(b);
    }
  }

  private fallback(b: Live): void {
    b.procedural = true;
    const c = this.ctx;
    const now = c.currentTime;
    const { bed, spotIn, out } = b;
    if (bed.echo) {
      const d = c.createDelay(1);
      d.delayTime.value = bed.echo;
      const fb = c.createGain();
      fb.gain.value = 0.38;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      spotIn.connect(d);
      d.connect(lp).connect(fb).connect(d);
      lp.connect(out);
      b.nodes.push(d, fb, lp);
    }
    for (const L of bed.layers) this.layer(b, L, now);
  }

  private layer(b: Live, L: Layer, now: number): void {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.buffer(L.noise);
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = L.filter;
    f.frequency.value = L.freq;
    f.Q.value = L.q ?? 0.7;
    const g = c.createGain();
    g.gain.value = L.vol;
    src.connect(f).connect(g).connect(b.out);
    // two beds on the same noise start at different places in it, so they never sound in step
    src.start(now, this.rand() * 2.5);
    b.nodes.push(src, f, g);
    b.sources.push(src);
    if (L.lfo) this.wobble(b, g.gain, L.lfo[0], L.vol * L.lfo[1], now);
    if (L.sweep) this.wobble(b, f.frequency, L.sweep[0], L.sweep[1], now);
  }

  private wobble(b: Live, param: AudioParam, rate: number, depth: number, now: number): void {
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    // a little off the written rate so two wobbles drift against each other
    o.frequency.value = rate * (0.85 + this.rand() * 0.3);
    const d = this.ctx.createGain();
    d.gain.value = depth;
    o.connect(d).connect(param);
    o.start(now);
    b.nodes.push(o, d);
    b.sources.push(o);
  }

  private ramp(b: Live, to: number, fade: number, now: number): void {
    const v = now >= b.t1 ? b.to : b.from + ((b.to - b.from) * (now - b.t0)) / (b.t1 - b.t0);
    const g = b.out.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(v, now);
    g.linearRampToValueAtTime(to, now + Math.max(0.01, fade));
    b.from = v;
    b.to = to;
    b.t0 = now;
    b.t1 = now + Math.max(0.01, fade);
  }

  private kill(b: Live): void {
    const now = this.ctx.currentTime;
    for (const s of b.sources) {
      try {
        s.stop(now);
      } catch {
        // already stopped
      }
    }
    for (const n of b.nodes) n.disconnect();
    b.sources = [];
    b.nodes = [];
    this.beds.splice(this.beds.indexOf(b), 1);
  }

  /** Noise made once and looped: 3 seconds, its two ends blended so the loop has no seam. */
  private buffer(kind: Noise): AudioBuffer {
    const have = this.noise.get(kind);
    if (have) return have;
    // An immediate start or a restored game may beat the warm-up. Finish
    // this loop in place so the cross-fade can still start on time.
    const work = this.warming?.kind === kind ? this.warming : this.beginNoise(kind);
    if (work === this.warming) this.warming = undefined;
    finishNoise(work.fill);
    this.noise.set(kind, work.buf);
    return work.buf;
  }

  private beginNoise(kind: Noise): NoiseWork {
    const rate = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.floor(rate * 3), rate);
    return { kind, buf, fill: noiseSteps(buf.getChannelData(0), kind, this.rand) };
  }

  /** One little sound, made of a few short-lived nodes that free themselves when they end. */
  private spot(b: Live, kind: Spot, vol: number, at: number): void {
    const c = this.ctx;
    const r = this.rand;
    const out = c.createGain();
    out.gain.value = 1;
    let end = at;
    const nodes: AudioNode[] = [out];
    const pan = c.createStereoPanner?.();
    if (pan) {
      pan.pan.value = (r() * 2 - 1) * (kind === 'crackle' || kind === 'clink' ? 0.3 : 0.7);
      out.connect(pan).connect(b.spotIn);
      nodes.push(pan);
    } else out.connect(b.spotIn);
    const tone = (
      wave: OscillatorType,
      t: number,
      len: number,
      f0: number,
      f1: number,
      a: number,
      bend: 'exp' | 'lin' = 'exp',
    ): OscillatorNode => {
      const o = c.createOscillator();
      o.type = wave;
      o.frequency.setValueAtTime(f0, t);
      if (bend === 'exp') o.frequency.exponentialRampToValueAtTime(f1, t + len);
      else o.frequency.linearRampToValueAtTime(f1, t + len);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(a, t + Math.min(0.015, len * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + len + 0.02);
      nodes.push(o, g);
      end = Math.max(end, t + len + 0.02);
      return o;
    };
    if (kind === 'bird') {
      // two to four quick rising and falling chirps
      const k = 2 + Math.floor(r() * 3);
      const f = 2600 + r() * 1400;
      for (let i = 0; i < k; i++) {
        const t = at + i * (0.09 + r() * 0.05);
        tone('sine', t, 0.07, f * (0.9 + r() * 0.2), f * (1.25 + r() * 0.3), vol);
      }
    } else if (kind === 'robin') {
      // a winter robin: a slow falling trill
      const f = 3400 + r() * 600;
      for (let i = 0; i < 5; i++) tone('sine', at + i * 0.11, 0.09, f * (1 - i * 0.05), f * (0.85 - i * 0.05), vol);
    } else if (kind === 'cricket') {
      // a pulse train high and soft
      const f = 4300 + r() * 500;
      const k = 3 + Math.floor(r() * 3);
      for (let i = 0; i < k; i++) tone('sine', at + i * 0.055, 0.035, f, f * 0.98, vol);
    } else if (kind === 'owl') {
      // a gentle hoo-hoo, far away
      const f = 380 + r() * 40;
      tone('sine', at, 0.32, f, f * 0.94, vol);
      tone('sine', at + 0.5, 0.5, f * 1.02, f * 0.9, vol * 0.85);
    } else if (kind === 'gull') {
      const f = 1100 + r() * 300;
      tone('triangle', at, 0.22, f * 0.8, f * 1.2, vol, 'lin');
      tone('triangle', at + 0.26, 0.3, f * 1.15, f * 0.7, vol * 0.8, 'lin');
    } else if (kind === 'drip') {
      // a water drop: a quick rising blip, then the echo carries it
      const f = 900 + r() * 900;
      tone('sine', at, 0.06, f, f * 2.2, vol);
    } else if (kind === 'clink') {
      // a cup on a saucer: two bright partials that ring briefly
      const f = 2200 + r() * 900;
      tone('sine', at, 0.25, f, f * 0.995, vol);
      tone('sine', at, 0.18, f * 2.76, f * 2.75, vol * 0.5);
    } else {
      // crackle: a few tiny clicks of noise
      const k = 1 + Math.floor(r() * 3);
      for (let i = 0; i < k; i++) {
        const t = at + i * (0.02 + r() * 0.05);
        const s = c.createBufferSource();
        s.buffer = this.buffer('white');
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1500 + r() * 2500;
        const g = c.createGain();
        g.gain.setValueAtTime(vol * (0.5 + r()), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
        s.connect(hp).connect(g).connect(out);
        s.start(t, r() * 2.5, 0.04);
        nodes.push(s, hp, g);
        end = Math.max(end, t + 0.05);
      }
    }
    this.spots++;
    this.later.push({ at: end + 0.05, nodes });
  }

  /** little sounds and when they have ended, freed by the clock */
  private later: { at: number; nodes: AudioNode[] }[] = [];

  private sweep(now: number): void {
    if (!this.later.length || this.later[0]!.at > now) return;
    this.later = this.later.filter((l) => {
      if (l.at > now) return true;
      this.spots--;
      for (const n of l.nodes) n.disconnect();
      return false;
    });
  }
}

/** Fills d with looping noise of the given colour, peak about 1, with no step where the loop joins. */
export function noiseInto(d: Float32Array, kind: Noise, rand: () => number): void {
  finishNoise(noiseSteps(d, kind, rand));
}

function finishNoise(fill: Generator<void>): void {
  while (!fill.next().done) {
    // Keep the filter state across slices.
  }
}

function* noiseSteps(d: Float32Array, kind: Noise, rand: () => number): Generator<void> {
  const n = d.length;
  // 50 ms more than the loop, blended back over its start, so the loop joins without a step
  const m = Math.min(Math.floor(n / 4), 2400);
  const tmp = new Float32Array(n + m);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let last = 0;
  const slice = 8192;
  for (let offset = 0; offset < n + m; offset += slice) {
    const stop = Math.min(n + m, offset + slice);
    for (let i = offset; i < stop; i++) {
      const w = rand() * 2 - 1;
      if (kind === 'white') tmp[i] = w;
      else if (kind === 'pink') {
        // a cheap pink filter (three poles)
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        tmp[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
      } else {
        // brown: a leaky sum, so it does not wander off
        last = (last + 0.02 * w) * 0.998;
        tmp[i] = last * 3.5;
      }
    }
    yield;
  }
  for (let i = 0; i < m; i++) {
    const k = i / m;
    tmp[i] = tmp[i]! * k + tmp[n + i]! * (1 - k);
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(tmp[i]!));
  yield;
  if (peak > 0) {
    for (let i = 0; i < n; i++) d[i] = tmp[i]! / peak;
  } else d.fill(0);
}
