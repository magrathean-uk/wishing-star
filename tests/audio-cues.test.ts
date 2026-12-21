import { describe, expect, it, vi } from 'vitest';

vi.mock('zzfx', () => ({
  ZZFX: { buildSamples: () => new Float32Array([0]), sampleRate: 8000 },
}));
vi.mock('../src/game/ambience.ts', () => ({
  AMB_DWELL: 1,
  AMB_FADE: 1,
  bedFor: () => '',
  AmbiencePlayer: class {
    prepare() {}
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

const { Sound } = await import('../src/game/audio.ts');

class FakeNode {
  outputs: FakeNode[] = [];
  disconnected = false;
  connect<T extends FakeNode>(next: T): T {
    this.outputs.push(next);
    return next;
  }
  disconnect() {
    this.disconnected = true;
  }
}
class FakeParam {
  value = 0;
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
  setTargetAtTime() {}
}
class FakeGain extends FakeNode {
  gain = new FakeParam();
}
class FakeOscillator extends FakeNode {
  frequency = new FakeParam();
  type = 'sine';
  onended: (() => void) | null = null;
  stopAt = 0;
  start() {}
  stop(at: number) {
    this.stopAt = at;
  }
}
class FakeContext {
  state = 'running';
  currentTime = 10;
  destination = new FakeNode();
  oscillators: FakeOscillator[] = [];
  sources: FakeNode[] = [];
  createGain() {
    return new FakeGain();
  }
  createOscillator() {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createBufferSource() {
    const source = Object.assign(new FakeNode(), { buffer: null, playbackRate: { value: 1 }, start() {} });
    this.sources.push(source);
    return source;
  }
  createBuffer() {
    return { getChannelData: () => new Float32Array(1) };
  }
}

describe('composed sound cues', () => {
  it('coalesces discovery and quest cues, avoids an overlapping fanfare and frees nodes on audio completion', () => {
    const context = new FakeContext();
    Sound.init({ sound: { context } } as never);
    Sound.music('cave');

    Sound.cue('place');
    Sound.cue('quest');
    Sound.sfx('fanfare');
    expect(context.sources).toHaveLength(0);
    expect(context.oscillators).toHaveLength(0);

    Sound.update('play');
    const first = [...context.oscillators];
    expect(first).toHaveLength(7);
    const root = first[0]!.frequency.value;
    const semitones = first
      .slice(0, 5)
      .map((oscillator) => Math.round(12 * Math.log2(oscillator.frequency.value / root)));
    expect(semitones).toEqual([0, 7, 12, 7, 12]);

    Sound.cue('place');
    Sound.update('play');
    expect(context.oscillators).toHaveLength(7);
    const gains = first.map((oscillator) => oscillator.outputs[0]!);
    const bus = gains[0]!.outputs[0]!;
    expect(bus.disconnected).toBe(false);
    for (const oscillator of first) oscillator.onended?.();
    expect(first.every((oscillator) => oscillator.disconnected)).toBe(true);
    expect(gains.every((gain) => gain.disconnected)).toBe(true);
    expect(bus.disconnected).toBe(true);

    context.currentTime = Math.max(...first.map((oscillator) => oscillator.stopAt)) + 0.01;
    Sound.update('play');
    expect(context.oscillators).toHaveLength(12);
    for (const oscillator of context.oscillators.slice(7)) oscillator.onended?.();

    // Standalone fanfares remain available to other game events.
    context.currentTime += 10;
    Sound.sfx('fanfare');
    expect(context.sources).toHaveLength(1);

    // If another caller emits a fanfare first, the cue waits for its tail.
    Sound.cue('quest');
    Sound.update('play');
    expect(context.oscillators).toHaveLength(12);
    context.currentTime += 1.01;
    Sound.update('play');
    expect(context.oscillators).toHaveLength(19);
    for (const oscillator of context.oscillators.slice(12)) oscillator.onended?.();

    // Sound can be on while Music is muted. Keep the completion fanfare in that case.
    context.currentTime += 10;
    Sound.cue('quest');
    Sound.volumes(0, 0.8);
    Sound.cue('quest');
    Sound.sfx('fanfare');
    Sound.update('play');
    expect(context.sources).toHaveLength(2);
    expect(context.oscillators).toHaveLength(19);
  });
});
