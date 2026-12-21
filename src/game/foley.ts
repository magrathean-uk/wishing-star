// Foley: recorded sounds played from one indexed mp3 sprite (foley.mp3, offsets in foleyIndex.json), built by
// tools/music/foley.ts from the CC0 recordings in art/src/foley/. audio.ts owns the mix; this module owns the sprite.
//
// - Loaded lazily and off the startup path: fetch + decode begin a moment after the sound wakes, never block it, and
//   until the sprite is decoded (or if it never is) `play` returns false and audio.ts plays the old ZzFX recipe.
// - A game sound is a recipe of takes (foleyPlan.ts): each call picks one take (never the one before) and layers its
//   clips with a little random pitch and level, panning and distance darkening, plus a send to a small shared room.
// - Anything Web Audio might lack (decodeAudioData, StereoPanner, Convolver, BiquadFilter, fetch) is checked, and a
//   missing piece only turns that piece off.
import index from './foleyIndex.json';
import foleyUrl from './foley.mp3?url';
import { FALLBACK, type Layer, PLAN, POST, PRE, type Recipe, ROOMS, SPRITE_RATE } from './foleyPlan.ts';

export { FALLBACK };

type Clips = Record<string, [number, number]>;
const CLIPS = index.clips as unknown as Clips;
// Some WebKit decoders keep the encoder's leading and trailing silence.
// Measure the first transient once, in the context's actual sample rate.
// Total duration alone can't tell us how much padding is at each end.
export function decoderOffset(buffer: Pick<AudioBuffer, 'duration' | 'sampleRate' | 'getChannelData'>): number {
  const extra = buffer.duration - index.samples / SPRITE_RATE;
  if (extra < 0.001 || !buffer.getChannelData) return 0;
  const samples = buffer.getChannelData(0);
  const expected = Object.values(CLIPS)[0]![0] / SPRITE_RATE;
  const end = Math.min(samples.length, Math.ceil((expected + extra + 0.001) * buffer.sampleRate));
  for (let i = 0; i < end; i++) {
    if (Math.abs(samples[i]!) <= 0.005) continue;
    const shift = Math.round((i / buffer.sampleRate - expected) * 1000) / 1000;
    return shift > 0 && shift <= extra + 0.001 ? shift : 0;
  }
  return 0;
}

/** at most this many recorded voices at once (a layered sound is two to four voices) */
const MAX_LIVE = 40;

export interface FoleyHost {
  ctx: BaseAudioContext;
  /** where the recorded voices go (the sound effects bus) */
  out: AudioNode;
  /** play an old ZzFX layer: id, when, volume, pan, rate */
  synth(id: string, at: number, vol: number, pan: number, rate: number): void;
  /** dip the music and ambience by `depth` (0..1) for `hold` seconds */
  duck?(depth: number, hold: number): void;
  rand?: () => number;
  /** the sprite's address and how to read it (tests replace these) */
  url?: string;
  fetcher?: (url: string) => Promise<ArrayBuffer>;
}

export type FoleyState = 'idle' | 'loading' | 'ready' | 'failed';

/** a short stereo room: dense decaying noise that darkens as it fades, with a few early reflections (seeded) */
export function makeImpulse(ctx: BaseAudioContext, seconds = 1.3, seed = 7): AudioBuffer {
  const sr = ctx.sampleRate;
  const n = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, n, sr);
  const taps = [0.009, 0.017, 0.026, 0.038, 0.051];
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let a = (seed + ch * 7919) >>> 0;
    const rnd = (): number => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const env = Math.exp(-t / 0.27) * Math.min(1, t / 0.012);
      const k = 0.3 + 0.65 * Math.min(1, t / 0.9);
      lp += (rnd() * 2 - 1 - lp) * (1 - k);
      d[i] = lp * env * 2.2;
    }
    taps.forEach((tp, j) => {
      const at = Math.floor((tp + ch * 0.0027) * sr);
      if (at < n) d[at] = (d[at] ?? 0) + (j % 2 ? -1 : 1) * 0.7 * 0.62 ** j;
    });
  }
  return buf;
}

export class Foley {
  state: FoleyState = 'idle';
  private buf: AudioBuffer | null = null;
  private live = 0;
  private roomSend: number = ROOMS.open!;
  private verb: { input: GainNode } | null | undefined;
  private readonly recent = new Map<string, number[]>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private tries = 0;

  private readonly host: FoleyHost;
  private padding = 0;

  constructor(host: FoleyHost) {
    this.host = host;
  }

  /** a recipe exists for this sound (whether or not the sprite is ready) */
  has(id: string): boolean {
    return id in PLAN;
  }
  get ready(): boolean {
    return this.state === 'ready';
  }
  get voices(): number {
    return this.live;
  }

  /** The kind of place she is in ('open', 'room', 'hall', 'cave'): how much room the sounds get. */
  setRoom(room: string): void {
    this.roomSend = ROOMS[room] ?? ROOMS.open!;
  }

  /** Begin loading after `delay` ms, when the browser is idle. Safe to call again and again. */
  preload(delay = 1200): void {
    if (this.state !== 'idle') return;
    if (this.timer) {
      // The first real input can precede the timer set at the title.
      if (delay || this.tries) return;
      clearTimeout(this.timer);
      this.timer = null;
    }
    const ctx = this.host.ctx;
    if (typeof ctx.decodeAudioData !== 'function' || (!this.host.fetcher && typeof fetch !== 'function')) {
      this.state = 'failed';
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.load();
    }, delay);
  }

  /** Fetch and decode the sprite. Resolves true when it can be played; never rejects. */
  async load(): Promise<boolean> {
    if (this.state === 'ready') return true;
    if (this.state === 'loading') return false;
    this.state = 'loading';
    try {
      const url = this.host.url ?? foleyUrl;
      const data = await (this.host.fetcher ?? readUrl)(url);
      const buf = await decode(this.host.ctx, data);
      // a stale or wrong file is worse than none: the index would point at the wrong sounds
      const want = index.samples / SPRITE_RATE;
      if (Math.abs(buf.duration - want) > 0.25)
        throw new Error(`foley sprite is ${buf.duration}s, index says ${want}s`);
      this.padding = decoderOffset(buf);
      this.buf = buf;
      this.state = 'ready';
      return true;
    } catch {
      // offline at first load or a decoder hiccup: one more try later, then stay on the synths for the session
      this.state = ++this.tries < 2 ? 'idle' : 'failed';
      if (this.state === 'idle') {
        this.timer = setTimeout(() => {
          this.timer = null;
          void this.load();
        }, 6000);
      }
      return false;
    }
  }

  /**
   * Play a game sound from the recordings. Returns false when it cannot (no recipe, or the sprite is not decoded
   * yet) so the caller plays the old synth; true when it has been scheduled, including its synth layers.
   */
  play(id: string, at: number, vol: number, pan: number, rate: number): boolean {
    const recipe = PLAN[id];
    if (!recipe || this.state !== 'ready' || !this.buf) return false;
    const rand = this.host.rand ?? Math.random;
    const takes = recipe.takes;
    const take = takes[this.pick(id, takes.length, rand)]!;
    const jit = recipe.jitter ?? 0.045;
    // shared by the layers of one take so they stay a unit
    const dPitch = (rand() * 2 - 1) * jit;
    const dGain = 10 ** (((rand() * 2 - 1) * 1.2) / 20);
    const p = clamp(pan + (rand() * 2 - 1) * (recipe.spread ?? 0), -1, 1);
    const level = vol * (recipe.vol ?? 1) * dGain;
    for (const layer of take) {
      const r = rate * (layer.r ?? 1) * (1 + dPitch) * (1 + (rand() * 2 - 1) * jit * 0.25);
      const g = level * (layer.g ?? 1);
      const when = at + (layer.at ?? 0);
      if (layer.synth) this.host.synth(layer.synth === true ? id : layer.synth, when, g, p, r);
      else if (layer.c) this.voice(recipe, layer.c, when, g, p, r, vol);
    }
    if (recipe.weight && this.host.duck)
      this.host.duck(Math.min(0.3, recipe.weight * Math.min(1, vol)), recipe.hold ?? 0.3);
    return true;
  }

  private pick(id: string, n: number, rand: () => number): number {
    if (n <= 1) return 0;
    const seen = this.recent.get(id) ?? [];
    // pools of four or more also skip the take before last
    const avoid = n >= 4 ? seen.slice(-2) : seen.slice(-1);
    const free: number[] = [];
    for (let i = 0; i < n; i++) if (!avoid.includes(i)) free.push(i);
    const k = free[Math.floor(rand() * free.length)] ?? 0;
    seen.push(k);
    if (seen.length > 2) seen.shift();
    this.recent.set(id, seen);
    return k;
  }

  private voice(
    recipe: Recipe,
    clip: string,
    at: number,
    vol: number,
    pan: number,
    rate: number,
    callerVol: number,
  ): void {
    const span = CLIPS[clip];
    const buf = this.buf;
    if (!span || !buf || this.live >= MAX_LIVE || vol < 0.002) return;
    const ctx = this.host.ctx;
    const start = this.padding + span[0] / SPRITE_RATE;
    const len = span[1] / SPRITE_RATE;
    // start a hair early and listen a little past the end: the gaps in the sprite are silent, so a decoder that
    // trims a different encoder delay still lands inside the clip's window
    let when = at - PRE / rate;
    let offset = Math.max(0, start - PRE);
    let dur = len + (start - offset) + POST;
    const now = ctx.currentTime;
    if (when < now) {
      const skip = (now - when) * rate;
      when = now;
      offset += skip;
      dur -= skip;
      if (dur <= 0.01) return;
    }
    const end = when + dur / rate;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.002);
    env.gain.setValueAtTime(vol, Math.max(when + 0.003, end - 0.015));
    env.gain.linearRampToValueAtTime(0, end);
    const nodes: AudioNode[] = [src, env];
    let tail: AudioNode = src.connect(env);
    // farther away is darker: the caller's volume doubles as the distance falloff
    if (recipe.dist && callerVol < 0.92 && typeof ctx.createBiquadFilter === 'function') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2400 + 13600 * Math.max(0, callerVol / 0.92) ** 1.6;
      lp.Q.value = 0.5;
      tail = tail.connect(lp);
      nodes.push(lp);
    }
    const verb = this.send();
    if (verb) {
      const s = ctx.createGain();
      s.gain.value = this.roomSend * (recipe.room ?? 1);
      tail.connect(s).connect(verb.input);
      nodes.push(s);
    }
    if (pan && typeof ctx.createStereoPanner === 'function') {
      const sp = ctx.createStereoPanner();
      sp.pan.value = pan;
      tail.connect(sp).connect(this.host.out);
      nodes.push(sp);
    } else tail.connect(this.host.out);
    this.live++;
    src.onended = () => {
      this.live--;
      for (const n of nodes) n.disconnect();
    };
    src.start(when, offset, dur);
  }

  /** the shared room: a convolver through a soft low-pass, built the first time a voice wants it */
  private send(): { input: GainNode } | null {
    if (this.verb !== undefined) return this.verb;
    const ctx = this.host.ctx;
    this.verb = null;
    if (typeof ctx.createConvolver !== 'function') return null;
    try {
      const input = ctx.createGain();
      const conv = ctx.createConvolver();
      conv.buffer = makeImpulse(ctx);
      let tail: AudioNode = input.connect(conv);
      if (typeof ctx.createBiquadFilter === 'function') {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 4200;
        tail = tail.connect(lp);
      }
      tail.connect(this.host.out);
      this.verb = { input };
    } catch {
      this.verb = null;
    }
    return this.verb;
  }
}

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));

async function readUrl(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`foley sprite: ${r.status}`);
  return r.arrayBuffer();
}

/** decodeAudioData in both forms: older WebKit only has the callback one, newer ones both */
function decode(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    try {
      const p = ctx.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
      if (p && typeof p.then === 'function') p.then(resolve, reject);
    } catch (e) {
      reject(e);
    }
  });
}

/** Every sound the plan has a recording recipe for, and the layers a take is made of (for tests and tools). */
export function takesOf(id: string): Layer[][] {
  return PLAN[id]?.takes ?? [];
}
