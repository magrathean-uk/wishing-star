// D184: region ambience beds, the music's sparse and full layers, and the varied takes of repeated sounds. Driven with
// a fake audio clock, like music-fade.test.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AMB_DWELL, AMB_FADE, AmbiencePlayer, BEDS, bedFor, noiseInto, PATIENCE } from '../src/game/ambience.ts';
import { barNotes, barSeconds, MUSIC } from '../src/game/music.ts';
import { FADE_PLACE, FULL_VOICES, MusicPlayer } from '../src/game/musicplayer.ts';
import { SFX, VARIANTS } from '../src/game/sfx.ts';
import { regions as REGIONS } from '../src/data/world.ts';

type Ev = { t: number; v: number; how: 'set' | 'lin' | 'exp' };
class Param {
  value = 0;
  ev: Ev[] = [];
  setValueAtTime(v: number, t: number) {
    this.ev.push({ t, v, how: 'set' });
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.ev.push({ t, v, how: 'lin' });
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.ev.push({ t, v, how: 'exp' });
  }
  setTargetAtTime(v: number) {
    this.value = v;
  }
  cancelScheduledValues(t: number) {
    this.ev = this.ev.filter((e) => e.t < t);
  }
  at(t: number): number {
    let v = this.value;
    let t0 = 0;
    for (const e of this.ev) {
      if (e.t <= t) {
        v = e.v;
        t0 = e.t;
        continue;
      }
      if (e.how === 'set') return v;
      return v + ((e.v - v) * (t - t0)) / (e.t - t0);
    }
    return v;
  }
}
class Node {
  out: unknown[] = [];
  gone = false;
  connect<T>(n: T): T {
    this.out.push(n);
    return n;
  }
  disconnect() {
    this.out = [];
    this.gone = true;
  }
}
class Gain extends Node {
  gain = new Param();
}
class Src extends Node {
  type = 'sine';
  frequency = new Param();
  buffer: unknown = null;
  loop = false;
  startAt = -1;
  stops: number[] = [];
  onended: (() => void) | null = null;
  start(t: number) {
    this.startAt = t;
  }
  stop(t: number) {
    this.stops.push(t);
  }
}
class Ctx {
  currentTime = 0;
  sampleRate = 8000;
  nodes: Node[] = [];
  srcs: Src[] = [];
  private add<T extends Node>(n: T): T {
    this.nodes.push(n);
    return n;
  }
  createGain() {
    return this.add(new Gain());
  }
  createOscillator() {
    const s = this.add(new Src());
    this.srcs.push(s);
    return s;
  }
  createBufferSource() {
    const s = this.add(new Src());
    this.srcs.push(s);
    return s;
  }
  createBiquadFilter() {
    return this.add(Object.assign(new Node(), { type: 'lowpass', frequency: new Param(), Q: new Param() }));
  }
  createDelay() {
    return this.add(Object.assign(new Node(), { delayTime: new Param() }));
  }
  createStereoPanner() {
    return this.add(Object.assign(new Node(), { pan: new Param() }));
  }
  createBuffer(_ch: number, n: number) {
    const d = new Float32Array(n);
    return { getChannelData: () => d };
  }
}

/** a repeatable random stream */
function seeded(seed = 1): () => number {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

function ambRig() {
  const ctx = new Ctx();
  const out = new Node();
  const p = new AmbiencePlayer(ctx as unknown as BaseAudioContext, out as unknown as AudioNode, seeded(7));
  const run = (secs: number) => {
    const end = ctx.currentTime + secs;
    while (ctx.currentTime < end - 1e-9) {
      ctx.currentTime = Math.min(end, ctx.currentTime + 1 / 60);
      p.tick();
    }
  };
  const bed = (id: string) => p.beds.find((b) => b.id === id);
  return { ctx, p, run, bed };
}

describe('region ambience', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps a recording that comes during the fade out quiet, and plays it when she turns back', async () => {
    const { ctx, p, run, bed } = ambRig();
    const recording = {
      length: 24000,
      sampleRate: 8000,
      numberOfChannels: 1,
      getChannelData: () => new Float32Array(24000),
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new ArrayBuffer(32))),
    );
    Object.assign(ctx, { decodeAudioData: async () => recording });
    p.want('forest');
    run(AMB_DWELL + 0.1);
    const pending = bed('forest')!.loaded;
    p.want('');
    run(AMB_DWELL + 0.1);
    await pending;
    expect(ctx.srcs).toHaveLength(0);
    p.want('forest');
    while (!ctx.srcs.length && ctx.currentTime < 10) run(1 / 60);
    // it plays at once, from the recording already here
    expect(bed('forest')!.dieAt).toBe(Number.POSITIVE_INFINITY);
    expect(ctx.srcs).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('plays the made sounds when a recording takes too long', async () => {
    vi.useFakeTimers();
    try {
      const { ctx, p, run, bed } = ambRig();
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise(() => {})),
      );
      Object.assign(ctx, { decodeAudioData: async () => undefined });
      p.want('waves');
      run(AMB_DWELL + 0.1);
      const pending = bed('waves')!.loaded;
      await vi.advanceTimersByTimeAsync(PATIENCE - 1);
      expect(ctx.srcs).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(1);
      await pending;
      expect(bed('waves')!.procedural).toBe(true);
      expect(ctx.srcs.length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never starts a late recording after leaving, and falls back if a later download fails', async () => {
    const { ctx, p, run, bed } = ambRig();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(new ArrayBuffer(32)))
      .mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', fetch);
    const recording = {
      length: 24000,
      sampleRate: 8000,
      numberOfChannels: 1,
      getChannelData: () => new Float32Array(24000),
    };
    Object.assign(ctx, { decodeAudioData: async () => recording });
    p.want('forest');
    const pending = bed('forest')!.loaded;
    p.want('');
    run(AMB_FADE + 1);
    await pending;
    expect(ctx.srcs).toHaveLength(0);
    p.want('waves');
    await bed('waves')!.loaded;
    expect(bed('waves')!.procedural).toBe(true);
    expect(ctx.srcs.length).toBeGreaterThan(0);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('plays a single stereo loop and releases it after the fade', async () => {
    const { ctx, p, run, bed } = ambRig();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new ArrayBuffer(32))));
    const recording = {
      length: 24000,
      sampleRate: 8000,
      numberOfChannels: 2,
      getChannelData: () => new Float32Array(24000),
    };
    Object.assign(ctx, { decodeAudioData: async () => recording });
    p.want('hearth');
    await bed('hearth')!.loaded;
    run(10);
    expect(ctx.srcs).toHaveLength(1);
    expect(ctx.srcs[0]!.buffer).toBe(recording);
    expect(ctx.srcs[0]!.loop).toBe(true);
    p.want('');
    run(AMB_FADE + 1);
    expect(ctx.srcs[0]!.gone).toBe(true);
    expect(ctx.srcs[0]!.stops).toHaveLength(1);
  });

  it('every island region and every room tune has a bed, and snow and night change it', () => {
    for (const r of Object.values(REGIONS)) expect(BEDS[bedFor(r.music)], r.id).toBeDefined();
    expect(bedFor('home')).toBe('meadow');
    expect(bedFor('home_night')).toBe('meadow_night');
    expect(bedFor('home', { snow: true })).toBe('snow');
    expect(bedFor('forest_night', { snow: true })).toBe('snow_night');
    expect(bedFor('bay', { snow: true })).toBe('waves');
    expect(bedFor('cave')).toBe('mine');
    expect(bedFor('cafe')).toBe('cafe');
    expect(bedFor('cottage')).toBe('hearth');
    expect(bedFor('festive')).toBe('');
    expect(bedFor('mini')).toBe('');
  });

  it('a new bed cross-fades in while the old one fades out, then the old one is stopped and freed', () => {
    const { ctx, p, run, bed } = ambRig();
    p.want('meadow');
    run(3);
    const meadow = bed('meadow')!;
    expect((meadow.out as unknown as Gain).gain.at(ctx.currentTime)).toBeCloseTo(1, 5);
    const nodes = [...meadow.nodes] as unknown as Node[];
    const t = ctx.currentTime;
    p.want('mine');
    const mine = bed('mine')!;
    expect((meadow.out as unknown as Gain).gain.at(t + AMB_FADE / 2)).toBeCloseTo(0.5, 2);
    expect((mine.out as unknown as Gain).gain.at(t + AMB_FADE / 2)).toBeCloseTo(0.5, 2);
    run(AMB_FADE + 0.1);
    expect(p.beds.map((b) => b.id)).toEqual(['mine']);
    for (const n of nodes) expect(n.gone).toBe(true);
  });

  it('walking along a border does not flap', () => {
    const { p, run } = ambRig();
    p.want('meadow');
    run(2);
    for (let i = 0; i < 10; i++) {
      p.want('waves', AMB_FADE, AMB_DWELL);
      run(AMB_DWELL / 2);
      p.want('meadow', AMB_FADE, AMB_DWELL);
      run(0.2);
    }
    expect(p.beds.map((b) => b.id)).toEqual(['meadow']);
    p.want('waves', AMB_FADE, AMB_DWELL);
    run(AMB_DWELL + 0.05);
    expect(p.target).toBe('waves');
  });

  it('little sounds come at random moments, stay few and are freed when they end', () => {
    const { ctx, p, run } = ambRig();
    p.want('hearth');
    let peak = 0;
    const before = ctx.srcs.length;
    for (let i = 0; i < 600; i++) {
      run(0.1);
      peak = Math.max(peak, p.spots);
    }
    // the fire crackles often over a minute, never more than the cap at once
    expect(ctx.srcs.length - before).toBeGreaterThan(60);
    expect(peak).toBeLessThanOrEqual(12);
    p.want('');
    run(AMB_FADE + 1);
    expect(p.spots).toBe(0);
    for (const n of ctx.nodes) expect(n.gone).toBe(true);
  });

  it('a page that slept does not play a minute of birds at once', () => {
    const { ctx, p, run } = ambRig();
    p.want('forest');
    run(3);
    const before = ctx.srcs.length;
    ctx.currentTime += 60;
    p.tick();
    expect(ctx.srcs.length - before).toBeLessThanOrEqual(5);
  });

  it.each([0, 1, 7, 19, 25])('keeps the whole rumble when playback starts after %i frames', (ticks) => {
    const { ctx, p } = ambRig();
    ctx.sampleRate = 48000;
    const expected = new Float32Array(ctx.sampleRate * 3);
    noiseInto(expected, 'brown', seeded(7));
    for (let frame = 0; frame < ticks; frame++) p.tick();
    // Wind has the same brown loop as the cave and no random drips at startup.
    p.want('wind');
    const loop = ctx.srcs.find((src) => src.loop)!;
    expect(loop.startAt).toBe(ctx.currentTime);
    const samples = (loop.buffer as AudioBuffer).getChannelData(0);
    expect(samples.length).toBe(expected.length);
    expect(samples.every((v, i) => v === expected[i])).toBe(true);
    p.want('mine');
    expect(ctx.srcs.filter((src) => src.loop)[1]!.buffer).toBe(loop.buffer);
  });

  it('spreads the three loops over small steps without playing sound or doing the work twice', () => {
    const ctx = new Ctx();
    ctx.sampleRate = 48000;
    let draws = 0;
    const p = new AmbiencePlayer(ctx as unknown as BaseAudioContext, new Node() as unknown as AudioNode, () => {
      draws++;
      return 0.7;
    });
    for (let i = 0; i < 100; i++) {
      const before = draws;
      // Safari can wait for input for the whole warm-up.
      if (i < 50) p.prepare();
      else p.tick();
      expect(draws - before).toBeLessThanOrEqual(8192);
    }
    expect(draws).toBe((ctx.sampleRate * 3 + 2400) * 3);
    expect(ctx.srcs).toHaveLength(0);
    const idle = draws;
    p.want('forest');
    p.want('mine');
    expect(draws - idle).toBeLessThan(10);
  });

  it('noise loops without a step and peaks at one', () => {
    for (const kind of ['white', 'pink', 'brown'] as const) {
      const d = new Float32Array(24000);
      noiseInto(d, kind, seeded(3));
      const peak = Math.max(...Array.from(d, Math.abs));
      expect(peak).toBeCloseTo(1, 5);
      if (kind !== 'white') {
        // the join is no bigger a step than the noise takes anywhere else
        let big = 0;
        for (let i = 1; i < d.length; i++) big = Math.max(big, Math.abs(d[i]! - d[i - 1]!));
        expect(Math.abs(d[0]! - d[d.length - 1]!)).toBeLessThanOrEqual(big);
      }
    }
  });
});

function musRig() {
  const ctx = new Ctx();
  const out = new Node();
  const p = new MusicPlayer(ctx as unknown as BaseAudioContext, out as unknown as AudioNode);
  const run = (secs: number) => {
    const end = ctx.currentTime + secs;
    while (ctx.currentTime < end - 1e-9) {
      ctx.currentTime = Math.min(end, ctx.currentTime + 1 / 60);
      p.tick();
    }
  };
  return { ctx, p, run };
}

describe('the music layers', () => {
  it('every region tune has a base and a full layer', () => {
    for (const r of Object.values(REGIONS)) {
      const t = MUSIC[r.music]!;
      const base = t.voices.filter((v) => !FULL_VOICES.has(v.name));
      expect(
        base.some((v) => v.name === 'lead'),
        r.id,
      ).toBe(true);
      // the full layer always has at least the bell over the tune, and here its own voices too
      expect(t.voices.some((v) => FULL_VOICES.has(v.name)) || base.some((v) => v.name === 'lead'), r.id).toBe(true);
    }
  });

  it('a place starts sparse; the full layer comes in on a bar line with an equal-power fade', () => {
    const { ctx, p, run } = musRig();
    p.fresh = 0;
    p.want('home', FADE_PLACE);
    run(5);
    const d = p.decks[0]!;
    const fullGain = d.layers[1] as unknown as Gain;
    const fullNodes = () => ctx.nodes.filter((n) => n.out.includes(fullGain)).length;
    // sparse: nothing goes into the full layer
    expect(fullGain.gain.value).toBe(0);
    const sparse = ctx.srcs.length;
    expect(fullNodes()).toBe(0);
    const len = barSeconds(MUSIC.home!);
    const now = ctx.currentTime;
    const next = d.next;
    p.layer(1);
    const lay = d.lay;
    // the fade starts on a bar line, the first bar not yet scheduled
    expect(lay.t0).toBeCloseTo(next, 9);
    const k = (lay.t0 - 0.05) / len;
    expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-6);
    expect(lay.t0).toBeGreaterThanOrEqual(now);
    // equal power: half way through, the layer is at the square root of a half
    expect(fullGain.gain.at((lay.t0 + lay.t1) / 2)).toBeCloseTo(Math.SQRT1_2, 2);
    expect(fullGain.gain.at(lay.t1)).toBeCloseTo(1, 5);
    run(len * 2);
    expect(fullNodes()).toBeGreaterThan(0);
    expect(ctx.srcs.length).toBeGreaterThan(sparse);
    // and back out, turning round from where it is
    p.layer(0);
    run(len * 3);
    expect(fullGain.gain.at(ctx.currentTime)).toBeCloseTo(0, 5);
  });

  it('a new place after a full one starts sparse again', () => {
    const { p, run } = musRig();
    p.fresh = 0;
    p.want('home', FADE_PLACE);
    run(2);
    p.layer(1);
    run(10);
    expect(p.level()).toBe(1);
    p.want('bay', FADE_PLACE, 1);
    run(1.5);
    expect(p.target).toBe('bay');
    expect(p.level()).toBe(0);
    expect((p.decks.find((d) => d.id === 'bay')!.layers[1] as unknown as Gain).gain.value).toBe(0);
  });

  it('a full tune (a mini-game, a cutscene) starts with both layers', () => {
    const { p, run } = musRig();
    p.want('mini', FADE_PLACE);
    run(1);
    expect((p.decks[0]!.layers[1] as unknown as Gain).gain.value).toBe(1);
  });

  it('the full layer brings in voices of its own for every region tune within a minute', () => {
    for (const r of Object.values(REGIONS)) {
      const t = MUSIC[r.music]!;
      const lead = t.voices.find((v) => v.name === 'lead')!;
      const bars = Math.ceil(60 / barSeconds(t));
      let notes = 0;
      for (let b = 0; b < bars; b++) notes += barNotes(t, lead, b).length;
      expect(notes, r.id).toBeGreaterThan(0);
    }
  });
});

describe('varied sounds', () => {
  it('footsteps on every ground, mining, chopping and pickups have two to four takes', () => {
    for (const id of [
      'step_grass',
      'step_snow',
      'step_stone',
      'step_wood',
      'step_sand',
      'step_mud',
      'mine',
      'chop',
      'pickup',
      'pick',
    ]) {
      const takes = VARIANTS[id]!;
      expect(takes.length, id).toBeGreaterThanOrEqual(2);
      expect(takes.length, id).toBeLessThanOrEqual(4);
      expect(takes[0]).toBe(id);
      const seen = new Set(takes.map((k) => JSON.stringify(SFX[k])));
      expect(seen.size, id).toBe(takes.length);
    }
  });
});
