import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MINIS, RACE, courseAt, startMini } from '../src/core/minigames.ts';
import { startQuiz } from '../src/core/quiz.ts';
import { CARD } from '../src/game/quizLayout.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';
import { games } from '../src/game/viewMode.ts';
import { stages } from '../src/game/three/arcade/index.ts';
import type { Field } from '../src/game/three/arcade/field.ts';
import { courseGap } from '../src/game/three/arcade/race.ts';
import { sampleRail } from '../src/game/three/arcade/minecart.ts';
import { length } from '../src/game/three/arcade/shaft.ts';
import { ScenicPaint } from '../src/game/three/sculpt.ts';
import { DELAY, POLICY, PRESS_GAP, Rng, type Snap } from '../tools/check/kidbot.ts';

// A headless round doesn't have a browser or an input device. Every real
// mesh, animation, rule, camera and piece of timing is still in play.
vi.mock('../src/game/input.ts', () => ({ touchState: { device: false, shown: false } }));
function open(id: string, host = '', small = false): Field {
  const textures = {
    plain: new T.Texture(),
    plainSnow: new T.Texture(),
    forest: new T.Texture(),
    field: new T.Texture(),
    wilds: new T.Texture(),
    detail: new T.Texture(),
    hedge: new T.Texture(),
    foliage: new T.Texture(),
    dispose() {
      for (const value of Object.values(this)) if (value instanceof T.Texture) value.dispose();
    },
  };
  const paint = new ScenicPaint(textures.foliage, textures.detail, textures.hedge);
  const g = newGame(content, { seed: 41, hero: 'ellie', xmas: id === 'snowball' });
  Object.assign(g.rt, { mode: 'play', talk: null, cut: null, q: [], spawnT: 1e9 });
  if (id === 'quiz') startQuiz(g);
  else startMini(g, id, null, host);
  return new stages[id]!({ g, m: g.rt.mini!, paint, textures, small });
}
function close(f: Field) {
  f.dispose();
  f.paint.dispose();
  f.textures.dispose();
  expect(f.scene.children).toHaveLength(0);
}
function valid(f: Field, inspectMeshes: boolean): void {
  const { captions: c, scene, lens, m } = f;
  if (![c.x, c.y, ...lens.projectionMatrix.elements, ...lens.matrixWorld.elements].every(Number.isFinite))
    throw Error(m.game + ' has an invalid camera at ' + m.t);
  for (let i = 0; i < c.used; i++) {
    const cue = c.notes[i]!;
    if (![cue.x, cue.y, cue.opacity, cue.size].every(Number.isFinite) || cue.size < 1 || !cue.text)
      throw Error(m.game + ' has invalid text at ' + m.t);
  }
  if (!inspectMeshes) return;
  scene.updateMatrixWorld();
  const seen = new Set<T.BufferGeometry>();
  scene.traverseVisible((o) => {
    if (!o.matrixWorld.elements.every(Number.isFinite)) throw Error(m.game + ' invalid transform for ' + o.name);
    if (!(o instanceof T.Mesh) || seen.has(o.geometry)) return;
    seen.add(o.geometry);
    const p = o.geometry.getAttribute('position');
    if (!p?.count || !p.array.every(Number.isFinite)) throw Error(m.game + ' missing mesh for ' + o.name);
    if (o instanceof T.InstancedMesh && !o.instanceMatrix.array.every(Number.isFinite))
      throw Error(m.game + ' invalid instances');
  });
  expect(seen.size).toBeGreaterThan(3);
}

describe('3D game posts', () => {
  it('offers each cup game once', () => {
    expect(Object.keys(stages).sort()).toEqual([...Object.keys(MINIS), 'quiz'].sort());
    expect([...games].sort()).toEqual(Object.keys(MINIS).sort());
  });
  it('fits all three wooden stands under their answers from the first question through the results', () => {
    const f = open('quiz');
    const { g, m, lens } = f;
    try {
      expect(lens.isCamera).toBe(true);
      for (const [i, x] of CARD.xs.entries()) {
        const centre = f.scene
          .getObjectByName('answer-' + i)!
          .position.clone()
          .project(lens);
        expect((centre.x + 1) * 960).toBeCloseTo(x, 3);
        expect((1 - centre.y) * 540).toBeCloseTo(CARD.y + CARD.h / 2, 3);
      }
      const kinds = new Set<number>();
      for (let i = 0; i < 3900; i++) {
        if (i % 10 === 0 || m.st === 2) {
          const before = JSON.stringify(m);
          f.prepare(10 / 60, 1, i % 20 === 0);
          if (before !== JSON.stringify(m)) throw Error('The classroom changed the answers');
          valid(f, i % 90 === 0);
        }
        if (m.st === 2) break;
        const q = m.quiz!;
        if (m.st === 1) kinds.add(q.kind);
        const mx = Math.sign(q.right - q.pick);
        step(g, { ...NO_INPUT, mx, act: m.st === 0 ? m.t > 0.4 : mx === 0 });
        g.ev.length = 0;
      }
      expect(kinds.size).toBe(2);
      expect(m.st).toBe(2);
      expect(m.stars).toBe(3);
    } finally {
      close(f);
    }
  });
  it.each(games)(
    'renders %s, through to the result without writing to game state',
    (id) => {
      const f = open(id);
      const { g, m } = f;
      const hist: Snap[] = [];
      const rng = new Rng(219);
      const mem: Record<string, number> = {};
      let lastPress = -50;
      try {
        for (let i = 0; i < 60 * 180; i++) {
          if (i % 7 === 0 || m.st === 2) {
            const before = JSON.stringify(m);
            f.prepare(7 / 60, 0.433, i % 14 === 0);
            if (before !== JSON.stringify(m)) throw Error(id + ' view changed its own rules');
            valid(f, i % 280 === 0 || m.st === 2);
          }
          if (m.st === 2) break;
          const inp = { ...NO_INPUT };
          if (m.st === 0) inp.act = m.t > 0.61;
          else {
            hist.push({ t: m.t, n: m.n.slice(), objs: m.objs.map((o) => ({ ...o })) });
            if (hist.length > DELAY + 1) hist.shift();
            POLICY[id]!({ obs: hist[0]!, m, rng, mem, inp, oops: () => false, careful: true });
            if (inp.act) {
              if (i - lastPress < PRESS_GAP) inp.act = false;
              else lastPress = i;
            }
          }
          step(g, inp);
          g.ev.length = 0;
        }
        expect(m.st).toBe(2);
        expect(m.stars).toBeGreaterThan(0);
        expect(f.counts().actors).toBeGreaterThan(0);
      } finally {
        close(f);
      }
    },
    20000,
  );
  it('models all the hiding place themes and alternate race rivals', () => {
    for (const [id, hosts] of [
      ['hide', ['king_post', 'joey_post', 'pando_hide_post']],
      ['race', ['sheep_post', 'pond_race_post', 'crater_race_post', 'heeler_race_post']],
    ] as const) {
      for (const host of hosts) {
        const f = open(id, host, true);
        try {
          f.prepare(0.016, 1, true);
          valid(f, true);
        } finally {
          close(f);
        }
      }
    }
  }, 15000);
  it('marks the real racing line and opens the short cut on the last lap', () => {
    for (const [lap, c] of RACE.laps.entries())
      for (let i = 0; i < 250; i++) {
        const [x, z] = courseAt(c, (i * c.len) / 250);
        expect(courseGap(x, z, lap)).toBeLessThan(1e-5);
      }
    expect(courseGap(16, 15.5, 1)).toBeGreaterThan(RACE.half);
    expect(courseGap(16, 15.5, 2)).toBe(0);
  });
  it('keeps the minecart wheels aligned with the steel rails even on the bends', () => {
    for (let i = 0; i < 510; i++) {
      const start = i * length,
        a = sampleRail(start),
        b = sampleRail(start + length);
      const midpoint = sampleRail(start + length * 0.5);
      expect(Math.abs(midpoint.x - (a.x + b.x) * 0.5)).toBeLessThan(0.01);
      expect(Math.abs(midpoint.y - (a.y + b.y) * 0.5)).toBeLessThan(0.034);
    }
  });
});
