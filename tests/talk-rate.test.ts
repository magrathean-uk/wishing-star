// Talk animation speed (G, 2 Dec 2026: Rex's talk portrait flickered far too fast). The talk frames must follow the
// clock, not the screen's refresh rate, and no speaker may flip poses faster than its drawn timing.
import { readFileSync } from 'node:fs';
import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';

const chars = JSON.parse(readFileSync(new URL('../public/assets/chars/index.json', import.meta.url), 'utf8'));
const portraits = JSON.parse(readFileSync(new URL('../public/assets/portraits/index.json', import.meta.url), 'utf8'));

vi.mock('../src/game/assets.ts', () => ({
  art: { chars, portraits },
  charPage: () => 'page',
  pinChar: () => 'pin',
  unpinChar: () => undefined,
  wantChar: () => true,
  wantPortrait: () => 'portrait-page',
  pinPortrait: () => undefined,
  unpinPortrait: () => undefined,
  syncPortraitDensity: () => undefined,
  isLoaded: () => true,
  loadAtlas: () => undefined,
  unloadAtlas: () => undefined,
}));

const { Puppet } = await import('../src/game/puppet.ts');

class Picture {
  x = 0;
  y = 0;
  scaleX = 1;
  scaleY = 1;
  angle = 0;
  texture = { key: '__DEFAULT' };
  frame = { name: '', texture: this.texture, realWidth: 100, realHeight: 100 };
  setTexture(key: string, name = '') {
    this.texture = { key };
    this.frame = { ...this.frame, name, texture: this.texture };
    return this;
  }
  setPosition(x: number, y: number) {
    this.x = x;
    this.y = y;
    return this;
  }
  setScale(x: number, y = x) {
    this.scaleX = x;
    this.scaleY = y;
    return this;
  }
  setAngle(a: number) {
    this.angle = a;
    return this;
  }
}
for (const m of [
  'setOrigin',
  'setDepth',
  'setVisible',
  'setAlpha',
  'setFlipX',
  'setCrop',
  'setTint',
  'setTintMode',
  'clearTint',
  'setScrollFactor',
]) {
  (Picture.prototype as unknown as Record<string, () => unknown>)[m] = function (this: unknown) {
    return this;
  };
}
(Picture.prototype as unknown as Record<string, () => void>).destroy = () => undefined;

function puppet(id: string, portrait: boolean) {
  const graphic = {
    fillStyle: () => graphic,
    fillEllipse: () => graphic,
    generateTexture: () => graphic,
    destroy() {},
  };
  const scene = {
    textures: { exists: () => true },
    make: { graphics: () => graphic },
    add: { image: () => new Picture(), sprite: () => new Picture() },
  };
  return new Puppet(scene as unknown as Phaser.Scene, id, 2, portrait, portrait);
}

const LINE = 'Buzz says the star radar needs star bits. And a rocket part, by the lighthouse.';

/** Play one line as the game does: rules at a fixed 60 Hz (48 letters a second), drawn at `hz`. */
function measure(id: string, hz: number, portrait: boolean) {
  const p = puppet(id, portrait);
  const talk = { who: id, text: LINE, shown: 0 };
  const dt = 1 / hz;
  let rules = 0;
  let last = '';
  const holds: number[] = [];
  let since = 0;
  while (talk.shown < talk.text.length) {
    rules += dt;
    while (rules >= 1 / 60) {
      rules -= 1 / 60;
      talk.shown = Math.min(talk.text.length, talk.shown + 48 / 60);
    }
    p.playDialogue('idle', 'down', talk, id);
    p.update(dt);
    since += dt;
    const name = p.sprite.frame.name;
    if (name !== last) {
      if (last) holds.push(since);
      since = 0;
      last = name;
    }
  }
  // the first pose's time is shared by the shut mouth before the first letter (the idle it follows shows the same
  // picture) and the first open pose, and the last hold is cut short by the line ending: none of the three is a
  // pose change in the middle of a line
  const mid = holds.slice(2, -1);
  return { perSecond: mid.length / mid.reduce((a, b) => a + b, 0), shortest: Math.min(...mid) };
}

const speakers = Object.keys(chars.sets).filter((id) => chars.sets[id].clips.talk);

describe('talk animation speed', () => {
  it('is the same at 60 and 120 Hz for every speaker', () => {
    for (const id of speakers) {
      for (const portrait of [true, false]) {
        const a = measure(id, 60, portrait);
        const b = measure(id, 120, portrait);
        expect(Math.abs(a.perSecond - b.perSecond), `${id} portrait=${portrait}`).toBeLessThan(0.5);
      }
    }
  });

  it('holds every talk pose for its drawn time, in the portrait and in the world', () => {
    const rows: string[] = [];
    const bad: string[] = [];
    for (const id of speakers)
      for (const portrait of [true, false]) {
        const r = measure(id, 120, portrait);
        rows.push(
          `${id}${portrait ? ' portrait' : ''}: ${r.perSecond.toFixed(1)}/s, shortest ${(r.shortest * 1000).toFixed(0)} ms`,
        );
        // the drawn timing sets the pace: each pose is held at least its authored time (less one rules step), and
        // poses change no faster than the clip's own cycle, rests included (7 a second when nothing is authored)
        const t = chars.sets[id].timing?.talk;
        const durs: number[] = (t?.dursByFacing?.down ?? t?.durs ?? []).filter((d: number) => d > 0);
        const pose = durs.length ? Math.min(...durs) : 1 / 7;
        const rate = durs.length ? durs.length / durs.reduce((a, b) => a + b, 0) : 7;
        if (r.perSecond > rate * 1.05 || r.shortest < pose - 1 / 60 - 1e-9) bad.push(rows.at(-1)!);
      }
    if (process.env.TALK_RATES) console.log(rows.join('\n'));
    expect(bad).toEqual([]);
  });
});

describe('idle animation speed', () => {
  it('holds the same poses at 60 and 120 Hz without drifting between blinks', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.31);
    const sample = (id: string, hz: number, portrait: boolean) => {
      const p = puppet(id, portrait);
      const frames: string[] = [];
      for (let i = 0; i < 24 * hz; i++) {
        p.update(1 / hz);
        frames.push(p.sprite.frame.name);
      }
      return frames;
    };
    try {
      for (const id of speakers) {
        for (const portrait of [true, false]) {
          const at60 = sample(id, 60, portrait);
          const at120 = sample(id, 120, portrait);
          expect(new Set(at60).size, `${id} portrait=${portrait}`).toBeGreaterThan(1);
          const late = at60.findIndex((pose, i) => {
            // A render can fall on either side of a pose boundary. Compare within one frame of the 60 Hz clock.
            const centre = 2 * i + 1;
            return !at120.slice(Math.max(0, centre - 2), centre + 3).includes(pose);
          });
          expect(late, `${id} portrait=${portrait}`).toBe(-1);
        }
      }
    } finally {
      random.mockRestore();
    }
  });
});
