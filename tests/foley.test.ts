// Focused, deterministic check of the foley sprite, its index and plan, the playback engine and its audio.ts wiring.
//   npx vitest run tests/foley.test.ts
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { build, formatIndex, INDEX_PATH, MP3_PATH, SOUND_DIR, type SpriteIndex, verify } from '../tools/music/foley.ts';

vi.mock('zzfx', () => ({
  ZZFX: { buildSamples: () => new Float32Array([0]), sampleRate: 8000 },
}));
const prepareNoise = vi.hoisted(() => vi.fn());
vi.mock('../src/game/ambience.ts', () => ({
  AMB_DWELL: 1,
  AMB_FADE: 1,
  bedFor: (id: string) => (id === 'cave' ? 'mine' : id === 'cottage' ? 'hearth' : 'meadow'),
  AmbiencePlayer: class {
    prepare = prepareNoise;
    want() {}
    tick() {}
  },
}));
vi.mock('../src/game/musicplayer.ts', () => ({
  DWELL: 1,
  FADE_PLACE: 1,
  FADE_SCENE: 1,
  MusicPlayer: class {
    target = '';
    fresh = 1;
    want(id: string) {
      this.target = id;
    }
    level() {
      return 0;
    }
    layer() {}
    tick() {}
  },
}));

const { Foley, makeImpulse, decoderOffset } = await import('../src/game/foley.ts');
const plan = await import('../src/game/foleyPlan.ts');
const { SFX } = await import('../src/game/sfx.ts');
const { Sound, followAudioFocus } = await import('../src/game/audio.ts');

const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8')) as SpriteIndex;
const hasFfmpeg = spawnSync(process.env.FFMPEG ?? 'ffmpeg', ['-version']).status === 0;
const SECONDS = index.samples / index.rate;

describe('foley index and plan', () => {
  it.each([32000, 44100, 48000])('separates encoder delay from trailing padding at %i Hz', (sampleRate) => {
    const onset = Object.values(index.clips)[0]![0] / index.rate;
    for (const lead of [0, 0.018]) {
      const data = new Float32Array(sampleRate / 4);
      data[Math.round((onset + lead + 0.00022) * sampleRate)] = -0.007;
      expect(decoderOffset({ duration: SECONDS + 0.065125, sampleRate, getChannelData: () => data })).toBe(lead);
    }
  });

  it('lays every clip out in order, with silent gaps, inside the sprite', () => {
    const ids = Object.keys(index.clips);
    expect(ids).toEqual(plan.CLIPS.map((c) => c.id));
    expect(index.rate).toBe(plan.SPRITE_RATE);
    let end = Math.round(plan.LEAD * index.rate);
    for (const id of ids) {
      const [start, len] = index.clips[id]!;
      expect(start, id).toBe(end);
      expect(len, id).toBeGreaterThan(index.rate * 0.02);
      expect(len, id).toBeLessThan(index.rate * 1.7);
      end = start + len + Math.round(plan.GAP * index.rate);
    }
    expect(end).toBe(index.samples);
    expect(formatIndex(index)).toBe(readFileSync(INDEX_PATH, 'utf8'));
  });

  it('covers every base effect with recordings and keeps stand-ins for loading', () => {
    for (const id of Object.keys(SFX)) if (!/_\d+$/.test(id)) expect(plan.PLAN[id], id).toBeDefined();
    for (const [id, r] of Object.entries(plan.PLAN)) {
      expect(r.takes.length, id).toBeGreaterThan(0);
      for (const take of r.takes)
        for (const l of take) {
          expect(index.clips[l.c], `${id} -> ${l.c}`).toBeDefined();
          expect(l.g ?? 1).toBeGreaterThan(0);
          expect(l.g ?? 1).toBeLessThanOrEqual(1.4);
        }
      // a sound with no recipe of its own must have a stand-in for while the sprite decodes
      if (!SFX[id]) expect(SFX[plan.FALLBACK[id] ?? ''], `${id} stand-in`).toBeDefined();
    }
    for (const c of plan.clipsUsed()) expect(index.clips[c]).toBeDefined();
  });

  it('gives every ground at least three takes, and the busiest at least five', () => {
    for (const g of ['grass', 'sand', 'wood', 'stone', 'snow', 'mud']) {
      expect(plan.PLAN[`step_${g}`]!.takes.length, g).toBeGreaterThanOrEqual(3);
    }
    for (const g of ['grass', 'sand', 'wood', 'stone', 'snow']) {
      expect(plan.PLAN[`step_${g}`]!.takes.length, g).toBeGreaterThanOrEqual(5);
    }
    // takes of one ground must really differ: no two identical layer lists
    for (const [id, r] of Object.entries(plan.PLAN)) {
      const keys = r.takes.map((t) => JSON.stringify(t));
      expect(new Set(keys).size, id).toBe(keys.length);
    }
  });

  it('maps ambience beds to rooms', () => {
    expect(plan.roomOf('mine')).toBe('cave');
    expect(plan.roomOf('mine_night')).toBe('cave');
    expect(plan.roomOf('hearth_night')).toBe('room');
    expect(plan.roomOf('cafe')).toBe('hall');
    expect(plan.roomOf('meadow')).toBe('open');
    for (const room of Object.values(plan.ROOMS)) expect(room).toBeLessThan(0.5);
  });
});

describe('foley sprite file', () => {
  it('is a compact mono 48 kHz mp3 that matches the index', () => {
    const mp3 = readFileSync(MP3_PATH);
    expect(mp3.length).toBe(index.bytes);
    expect(createHash('sha256').update(mp3).digest('hex')).toBe(index.mp3);
    expect(mp3.length).toBeLessThan(1_050_000);
    expect(index.bitrate).toBe(128);
    // first frame: sync, MPEG-1 layer III, 48 kHz, mono (no ID3 tag in front)
    expect(mp3[0]).toBe(0xff);
    expect(mp3[1]! & 0xfe).toBe(0xfa);
    expect((mp3[2]! >> 2) & 3).toBe(1);
    expect(mp3[3]! >> 6).toBe(3);
    // the Info (CBR twin of Xing) + LAME header carries the encoder delay a decoder must strip
    const head = mp3.subarray(0, 200);
    expect(head.includes(Buffer.from('Info')) || head.includes(Buffer.from('Xing'))).toBe(true);
    expect(head.includes(Buffer.from('lame'))).toBe(true);
    expect(SECONDS).toBeGreaterThan(20);
  });

  it.skipIf(!hasFfmpeg || !existsSync(SOUND_DIR))(
    'rebuilds from the staged recordings to the same layout, deterministically, without clipping',
    () => {
      const a = build();
      expect(a.index.clips).toEqual(index.clips);
      expect(a.index.pcm).toBe(index.pcm);
      expect(build().index.pcm).toBe(a.index.pcm);
      for (const s of a.stats) expect(s.peakDb, s.id).toBeLessThanOrEqual(-1.9);
      const rep = verify(MP3_PATH, a);
      expect(rep.problems).toEqual([]);
      expect(rep.lag).toBe(0);
      expect(rep.peakDb).toBeLessThan(-1);
      expect(rep.gapDb).toBeLessThan(-60);
      expect(Math.abs(rep.worstClipDelta)).toBeLessThan(1.5);
    },
    60000,
  );
});

// --- a small fake Web Audio ---------------------------------------------------------------------------------------
class Param {
  value = 0;
  events: [string, number, number][] = [];
  setValueAtTime(v: number, t: number) {
    this.events.push(['set', v, t]);
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.events.push(['lin', v, t]);
  }
  setTargetAtTime(v: number, t: number) {
    this.events.push(['target', v, t]);
  }
  cancelScheduledValues() {}
}
class Node {
  outputs: Node[] = [];
  disconnected = false;
  connect<T extends Node>(n: T): T {
    this.outputs.push(n);
    return n;
  }
  disconnect() {
    this.disconnected = true;
  }
}
class Gain extends Node {
  gain = new Param();
}
class Pan extends Node {
  pan = new Param();
}
class Filter extends Node {
  gain = new Param();
  type = '';
  frequency = new Param();
  Q = new Param();
}
class Source extends Node {
  buffer: unknown = null;
  playbackRate = new Param();
  onended: (() => void) | null = null;
  started: { when: number; offset: number; dur: number } | null = null;
  start(when: number, offset: number, dur: number) {
    this.started = { when, offset, dur };
  }
}
class Conv extends Node {
  buffer: unknown = null;
}
class Shaper extends Node {
  curve: Float32Array | null = null;
  oversample = 'none';
}
class Ctx {
  state = 'running';
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  currentTime = 10;
  sampleRate = 8000;
  destination = new Node();
  sources: Source[] = [];
  gains: Gain[] = [];
  panners: Pan[] = [];
  filters: Filter[] = [];
  shapers: Shaper[] = [];
  oscillators: Node[] = [];
  decoded = 0;
  seconds: number;
  constructor(seconds = SECONDS) {
    this.seconds = seconds;
  }
  createGain() {
    const g = new Gain();
    this.gains.push(g);
    return g;
  }
  createBufferSource() {
    const s = new Source();
    this.sources.push(s);
    return s;
  }
  createStereoPanner() {
    const p = new Pan();
    this.panners.push(p);
    return p;
  }
  createBiquadFilter() {
    const f = new Filter();
    this.filters.push(f);
    return f;
  }
  createConvolver() {
    return new Conv();
  }
  createWaveShaper() {
    const s = new Shaper();
    this.shapers.push(s);
    return s;
  }
  createBuffer(channels: number, length: number, rate: number) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, sampleRate: rate, duration: length / rate, getChannelData: (c: number) => data[c]! };
  }
  createOscillator() {
    const o = Object.assign(new Node(), { type: '', frequency: new Param(), start() {}, stop() {}, onended: null });
    this.oscillators.push(o);
    return o;
  }
  decodeAudioData(_data: ArrayBuffer, ok?: (b: unknown) => void) {
    this.decoded++;
    const buf = { duration: this.seconds, length: 1, sampleRate: 8000 };
    ok?.(buf);
    return Promise.resolve(buf);
  }
}

/** a tiny seeded generator so the check is the same every run */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function engine(ctx = new Ctx(), extra: Record<string, unknown> = {}) {
  const ducks: number[][] = [];
  const out = new Gain();
  const f = new Foley({
    ctx: ctx as never,
    out: out as never,
    duck: (...a: number[]) => ducks.push(a),
    rand: seeded(42),
    fetcher: async () => new ArrayBuffer(8),
    ...extra,
  } as never);
  return { f, ctx, ducks, out };
}

describe('Foley engine', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('stays on the synths until the sprite has decoded', async () => {
    const { f, ctx } = engine();
    expect(f.play('step_grass', 10, 0.7, 0, 1)).toBe(false);
    expect(await f.load()).toBe(true);
    expect(f.ready).toBe(true);
    expect(f.play('step_grass', 10, 0.7, 0, 1)).toBe(true);
    expect(ctx.sources.length).toBeGreaterThan(0);
    expect(f.play('no_such_sound', 10, 1, 0, 1)).toBe(false);
  });

  it('plays the notes of a jingle at their exact pitch', async () => {
    const { f, ctx } = engine();
    await f.load();
    const rates = () => ctx.sources.splice(0).map((s) => s.playbackRate.value);
    const pitch = (tuned: boolean) => {
      f.play('coin', 10, 1, 0, 1, tuned);
      const low = rates();
      f.play('coin', 11, 1, 0, 2, tuned);
      return rates()[0]! / low[0]!;
    };
    for (let i = 0; i < 5; i++) expect(pitch(true)).toBeCloseTo(2, 9);
    expect(Math.abs(pitch(false) - 2)).toBeGreaterThan(1e-4);
  });

  it('rejects a sprite that does not match the index and keeps the synths', async () => {
    const { f } = engine(new Ctx(SECONDS + 3));
    expect(await f.load()).toBe(false);
    expect(f.play('step_wood', 10, 1, 0, 1)).toBe(false);
  });

  it('gives up quietly after a failed fetch and a retry, never rejecting', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const { f } = engine(new Ctx(), {
      fetcher: async () => {
        calls++;
        throw new Error('offline');
      },
    });
    expect(await f.load()).toBe(false);
    expect(f.state).toBe('idle');
    await vi.advanceTimersByTimeAsync(7000);
    expect(calls).toBe(2);
    expect(f.state).toBe('failed');
    expect(f.play('step_wood', 10, 1, 0, 1)).toBe(false);
  });

  it('does nothing at startup but schedule, and skips loading where decoding is missing', () => {
    vi.useFakeTimers();
    const a = engine(new Ctx(), { fetcher: vi.fn(async () => new ArrayBuffer(1)) });
    a.f.preload(1000);
    expect(a.f.state).toBe('idle');
    const bare = engine({ ...new Ctx(), decodeAudioData: undefined } as never);
    bare.f.preload();
    expect(bare.f.state).toBe('failed');
    expect(vi.getTimerCount()).toBe(1);
  });

  it('plays each clip inside its own window of the sprite, never the same take twice running', async () => {
    const { f, ctx } = engine();
    await f.load();
    const spans = Object.values(index.clips);
    const seen: string[] = [];
    for (let i = 0; i < 40; i++) {
      const before = ctx.sources.length;
      f.play('step_wood', 10 + i, 0.7, 0, 1);
      const layers = ctx.sources.slice(before);
      for (const s of layers) {
        const { offset, dur } = s.started!;
        const span = spans.find(
          ([a, l]) => offset >= (a - 0.02 * index.rate) / index.rate - 1e-6 && offset <= (a + l) / index.rate,
        )!;
        expect(span).toBeDefined();
        // a voice never runs into the next clip: window ends before the gap does
        expect(offset + dur).toBeLessThanOrEqual((span[0] + span[1]) / index.rate + plan.POST + 1e-6);
        expect(offset).toBeGreaterThanOrEqual(0);
      }
      seen.push(layers.map((s) => s.started!.offset.toFixed(4)).join('+'));
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
    expect(new Set(seen).size).toBeGreaterThanOrEqual(5);
  });

  it('varies pitch and level, pans, darkens with distance and sends to the room', async () => {
    const { f, ctx, out } = engine();
    await f.load();
    f.setRoom('cave');
    f.play('mine', 10, 0.5, -0.8, 1);
    expect(ctx.panners.length).toBeGreaterThan(0);
    expect(ctx.panners.every((p) => Math.abs(p.pan.value + 0.8) < 1e-9)).toBe(true);
    // far = dark: 0.5 volume is a low-pass well under 16 kHz
    expect(ctx.filters.some((x) => x.type === 'lowpass' && x.frequency.value < 9000)).toBe(true);
    const rates = new Set<string>();
    for (let i = 0; i < 12; i++) {
      f.play('chop', 10 + i, 1, 0, 1);
      rates.add(ctx.sources.at(-1)!.playbackRate.value.toFixed(4));
    }
    expect(rates.size).toBeGreaterThan(6);
    // close (full volume) stays bright: no extra low-pass for a footstep
    const before = ctx.filters.length;
    f.play('step_stone', 20, 0.7, 0, 1);
    expect(ctx.filters.length).toBe(before);
    // everything ends on the sound bus
    const ends = [...ctx.gains, ...ctx.panners].filter((n) => n.outputs.includes(out));
    expect(ends.length).toBeGreaterThan(0);
  });

  it('plays recorded rewards and ducks under big sounds only', async () => {
    const { f, ctx, ducks } = engine();
    await f.load();
    f.play('coin', 10, 1, 0, 1);
    expect(ctx.sources.length).toBe(1);
    f.play('upgrade', 10, 1, 0, 1);
    expect(ctx.sources.length).toBe(4);
    f.play('step_grass', 10, 0.7, 0, 1);
    expect(ducks.length).toBe(1);
    f.play('door', 10, 1, 0, 1);
    expect(ducks.length).toBe(2);
    const [depth, hold] = ducks[1]!;
    expect(depth).toBeGreaterThan(0.1);
    expect(depth).toBeLessThanOrEqual(0.3);
    expect(hold).toBeGreaterThan(0.5);
  });

  it('starts late calls mid-clip instead of in the past, and frees its nodes when a voice ends', async () => {
    const { f, ctx } = engine();
    await f.load();
    ctx.currentTime = 10;
    f.play('door', 9.9, 1, 0, 1);
    const s = ctx.sources[0]!;
    expect(s.started!.when).toBeGreaterThanOrEqual(10);
    expect(f.voices).toBeGreaterThan(0);
    for (const v of ctx.sources) v.onended?.();
    expect(f.voices).toBe(0);
    expect(s.disconnected).toBe(true);
  });

  it('caps the number of voices', async () => {
    const { f, ctx } = engine();
    await f.load();
    for (let i = 0; i < 100; i++) f.play('build', 10, 1, 0, 1);
    expect(ctx.sources.length).toBeLessThanOrEqual(40);
  });

  it('builds a deterministic, finite, decaying room', () => {
    const a = makeImpulse(new Ctx() as never, 0.5, 7);
    const b = makeImpulse(new Ctx() as never, 0.5, 7);
    const l = a.getChannelData(0);
    expect(Array.from(l.slice(0, 400))).toEqual(Array.from(b.getChannelData(0).slice(0, 400)));
    expect(l.every(Number.isFinite)).toBe(true);
    let early = 0;
    let late = 0;
    for (let i = 0; i < 800; i++) early += l[i + 100]! ** 2;
    for (let i = 0; i < 800; i++) late += l[l.length - 900 + i]! ** 2;
    expect(late).toBeLessThan(early * 0.1);
    expect(Math.max(...l.map(Math.abs))).toBeLessThan(2);
  });
});

describe('Sound wiring', () => {
  it('plays synths while decoding, then recordings; respects mute; limiter and room are in place', async () => {
    vi.useFakeTimers();
    const ctx = new Ctx();
    const fetchSpy = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
    vi.stubGlobal('fetch', fetchSpy);
    // zzfx is mocked to one silent sample: any buffer source made before the sprite is ready is a synth
    Sound.init({ sound: { context: ctx } } as never);
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), { hidden: false, hasFocus: (): boolean => true });
    followAudioFocus(win as Window, doc as unknown as Document);
    const master = () => ctx.gains[0]!.gain.events.at(-1)?.[1];
    expect(master()).toBe(1);
    win.dispatchEvent(new Event('blur'));
    expect(master()).toBe(0);
    Sound.volumes(0.7, 0.55);
    expect(master()).toBe(0);
    Sound.mute(true);
    win.dispatchEvent(new Event('focus'));
    expect(master()).toBe(0);
    Sound.mute(false);
    expect(master()).toBe(1);
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('focus'));
    expect(master()).toBe(0);
    ctx.state = 'suspended';
    Sound.update('play');
    expect(prepareNoise).not.toHaveBeenCalled();
    doc.hidden = false;
    doc.hasFocus = () => false;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(master()).toBe(0);
    expect(ctx.resume).not.toHaveBeenCalled();
    doc.hasFocus = () => true;
    win.dispatchEvent(new Event('focus'));
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    expect(ctx.state).toBe('running');
    expect(master()).toBe(1);
    ctx.state = 'suspended';
    Sound.update('play');
    expect(prepareNoise).toHaveBeenCalledTimes(1);
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    ctx.state = 'running';
    win.dispatchEvent(new Event('pagehide'));
    expect(master()).toBe(0);
    win.dispatchEvent(new Event('pageshow'));
    expect(master()).toBe(1);
    expect(ctx.shapers).toHaveLength(1);
    expect(ctx.shapers[0]!.curve![ctx.shapers[0]!.curve!.length - 1]!).toBeLessThan(0.96);
    expect(ctx.shapers[0]!.curve![ctx.shapers[0]!.curve!.length >> 1]!).toBe(0);
    const mid = ctx.shapers[0]!.curve!;
    expect(mid[Math.round(mid.length * 0.6)]!).toBeCloseTo(0.2, 1);

    Sound.sfx('step_grass', 0.7);
    expect(ctx.sources).toHaveLength(1);
    expect((ctx.sources[0]!.buffer as { duration?: number }).duration ?? 0).toBeLessThan(1);
    expect(fetchSpy).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1300);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(ctx.decoded).toBe(1);

    // now a recording: its buffer is the decoded sprite, and starts inside the sprite
    ctx.currentTime += 1;
    const n = ctx.sources.length;
    Sound.sfx('step_grass', 0.7);
    const rec = ctx.sources.slice(n);
    expect(rec.length).toBeGreaterThan(0);
    expect((rec[0]!.buffer as { duration: number }).duration).toBe(SECONDS);

    // a sound that only exists as foley plays its stand-in before decoding and itself after
    ctx.currentTime += 1;
    const m = ctx.sources.length;
    Sound.sfx('flip');
    expect(ctx.sources.length).toBeGreaterThan(m);

    // a door dips the music and ambience through their side gains (and lets them back), the mode ducks are untouched
    ctx.currentTime += 1;
    const targets = (): number[] =>
      ctx.gains.flatMap((g) =>
        g.gain.events.filter((e) => e[0] === 'target' && e[2] >= ctx.currentTime).map((e) => e[1]),
      );
    const t0 = targets().length;
    Sound.sfx('door', 1);
    const fresh = targets().slice(t0);
    expect(fresh.some((v) => v < 0.9 && v > 0.6)).toBe(true);
    expect(fresh.filter((v) => v === 1).length).toBeGreaterThanOrEqual(2);
    // and a cave gets the bigger room
    Sound.place(() => 'cave');
    Sound.update('play');
    ctx.currentTime += 1;
    Sound.sfx('step_stone', 0.7);
    expect(ctx.gains.some((g) => Math.abs(g.gain.value - plan.ROOMS.cave! * plan.PLAN.step_stone!.room!) < 1e-9)).toBe(
      true,
    );

    // muted: nothing is scheduled from the sprite
    Sound.mute(true);
    ctx.currentTime += 1;
    const k = ctx.sources.length;
    Sound.sfx('step_wood', 0.7);
    expect(ctx.sources.slice(k).every((s) => (s.buffer as { duration?: number }).duration !== SECONDS)).toBe(true);
    Sound.mute(false);
    Sound.volumes(0.6, 0);
    ctx.currentTime += 1;
    const j = ctx.sources.length;
    Sound.sfx('step_wood', 0.7);
    expect(ctx.sources.slice(j).every((s) => (s.buffer as { duration?: number }).duration !== SECONDS)).toBe(true);
    Sound.volumes(0.6, 0.8);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
