import { afterEach, describe, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { adopt, app, keepMute, setVolume } from '../src/game/app.ts';
import { volumePrefix } from '../src/game/viewMode.ts';

const original = { music: app.music, sound: app.sound };
afterEach(() => {
  vi.unstubAllGlobals();
  Object.assign(app, original);
});

function fresh() {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
  });
  return values;
}

describe('muted channels in restored games', () => {
  it('keeps the saved mute on a new device, after a successful import only', () => {
    const values = fresh();
    const g = newGame(content, { hero: 'ellie' });
    g.s.opts.music = 0;
    adopt(g);
    expect(g.s.opts.music).toBe(0);
    expect(g.s.opts.sound).toBe(original.sound);
    expect(values.size).toBe(0);
    expect(app.music).toBe(original.music);
    keepMute(g.s.opts);
    expect(app.music).toBe(0);
    expect(values.get(volumePrefix + 'music')).toBe('0');
    expect(values.has(volumePrefix + 'sound')).toBe(false);
  });
  it('respects existing choices for each channel and never unmutes another slot', () => {
    fresh();
    setVolume('music', 0.3);
    setVolume('sound', 0);
    const g = newGame(content, { hero: 'ellie' });
    g.s.opts.music = 0;
    g.s.opts.sound = 0.9;
    keepMute(g.s.opts);
    adopt(g);
    expect([g.s.opts.music, g.s.opts.sound]).toEqual([0.3, 0]);
    expect([app.music, app.sound]).toEqual([0.3, 0]);
  });
  it('keeps a saved sound mute even with browser storage disabled', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw Error('unavailable');
      },
      setItem: () => {
        throw Error('unavailable');
      },
    });
    keepMute({ music: 0.8, sound: 0 });
    expect(app.music).toBe(original.music);
    expect(app.sound).toBe(0);
  });
});
