import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CART, CART_CUP, MINIS, RACE, TARGETS, courseAt, startMini } from '../src/core/minigames.ts';
import { startQuiz } from '../src/core/quiz.ts';
import { CARD } from '../src/game/quizLayout.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';
import { games } from '../src/game/viewMode.ts';
import { stages } from '../src/game/three/arcade/index.ts';
import type { Field } from '../src/game/three/arcade/field.ts';
import { lawnAxis } from '../src/game/three/arcade/garden.ts';
import { steerFromView } from '../src/game/three/follow.ts';
import { Race } from '../src/game/three/arcade/race.ts';
import { courseGap } from '../src/game/three/arcade/race.ts';
import { sampleRail } from '../src/game/three/arcade/minecart.ts';
import { length, width } from '../src/game/three/arcade/shaft.ts';
import { ScenicPaint } from '../src/game/three/sculpt.ts';
import { DELAY, POLICY, PRESS_GAP, Rng, type Snap } from '../tools/check/kidbot.ts';

// A headless round doesn't have a browser or an input device. Every real
// mesh, animation, rule, camera and piece of timing is still in play.
vi.mock('../src/game/input.ts', () => ({ touchState: { device: false, shown: false } }));
function open(id: string, host = '', small = false, adventure = false): Field {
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
  return new stages[id]!({ g, m: g.rt.mini!, paint, textures, small, adventure: () => adventure });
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
  it.each([...games, 'quiz'])('keeps the chosen player in the %s perspective view on a tablet', (id) => {
    const field = open(id, '', true, true);
    try {
      for (let i = 0; i <= 240; i++) {
        const { g, m } = field;
        step(g, { ...NO_INPUT, act: m.st === 0 && m.t > 0.7 });
        g.ev.length = 0;
        if (i % 30) continue;
        const before = JSON.stringify(m);
        field.prepare(1 / 30, 1, false);
        expect(JSON.stringify(m)).toBe(before);
        valid(field, i === 0);
        expect(field.lens).toBeInstanceOf(T.PerspectiveCamera);
        const player = field.scene.getObjectByName('player')!;
        expect(player.visible).toBe(true);
        field.scene.updateMatrixWorld();
        const bounds = new T.Box3()
          .setFromObject(player)
          .applyMatrix4(new T.Matrix4().multiplyMatrices(field.lens.projectionMatrix, field.lens.matrixWorldInverse));
        bounds.intersect(new T.Box3(new T.Vector3(-1, -1, -1), new T.Vector3(1, 1, 1)));
        expect(bounds.getSize(new T.Vector3()).y).toBeGreaterThan(0.08);
        if (id === 'quiz') {
          for (const [j, x] of CARD.xs.entries()) {
            const centre = field.scene
              .getObjectByName('answer-' + j)!
              .position.clone()
              .project(field.lens);
            expect((centre.x + 1) * 960).toBeCloseTo(x, 3);
            expect((1 - centre.y) * 540).toBeCloseTo(CARD.y + CARD.h / 2, 3);
          }
        }
      }
    } finally {
      close(field);
    }
  });
  it.each(['race', 'hide'])('follows the player through foreground scenery in %s', (id) => {
    const field = open(id, '', true, true);
    try {
      const { m, lens, paint, scene } = field;
      m.st = 1;
      if (id === 'hide') m.n[6] = 1;
      for (const [x, z] of [
        [2, 0],
        [5, 4],
      ] as const) {
        m.n[0] = x;
        m.n[1] = z;
        for (let frame = 0; frame < 14; ++frame) {
          m.t += 1 / 30;
          field.prepare(1 / 30, 1, true);
        }
        const player = scene.getObjectByName('player')!;
        const centre = player.position.clone().setY(1).applyMatrix4(lens.matrixWorldInverse);
        const focus = paint.focus.value;
        expect(focus.x).toBeCloseTo(centre.x, 2);
        expect(focus.y).toBeCloseTo(centre.y, 2);
        expect(focus.z).toBeLessThan(centre.z);
        expect(focus.w).toBeGreaterThan(0.7);
        expect(paint.openingDepth.value).toBeLessThan(centre.z);
        expect(scene.children.some((o) => o instanceof T.Mesh && o.visible && o.material === paint.material)).toBe(
          true,
        );
      }
    } finally {
      close(field);
    }
  });
  it.each(['minecart', 'targets'])('looks past the near frame obstruction in %s', (id) => {
    const f = open(id, '', true, true);
    try {
      const { m, scene, lens } = f;
      m.st = 1;
      if (id === 'minecart') {
        // Diagonal timber in the outside lane on the first long bend.
        m.n[0] = m.n[5] = 0;
        m.n[1] = 114;
      } else {
        // At full stretch on the right, looking towards the left board.
        m.objs = [];
        m.n[0] = TARGETS.walk.x1;
        m.n[1] = TARGETS.walk.y0 + 3.6;
        m.n[2] = 1;
      }
      f.paint.focus.value.w = 1;
      f.prepare(1 / 30, 1, true);
      expect(f.paint.focus.value.w).toBe(0);
      scene.updateMatrixWorld();
      const player = scene.getObjectByName('player')!;
      const centre = player.getWorldPosition(new T.Vector3());
      centre.y += 1.25;
      const projected = centre.clone().project(lens);
      expect(Math.max(Math.abs(projected.x), Math.abs(projected.y), Math.abs(projected.z))).toBeLessThan(1);
      const ray = new T.Raycaster();
      ray.setFromCamera(new T.Vector2(projected.x, projected.y), lens);
      ray.far = centre.distanceTo(lens.position) - 0.5;
      const scenery: T.Mesh[] = [];
      scene.traverseVisible((o) => {
        if (o instanceof T.Mesh && o.material === f.paint.solid) scenery.push(o);
      });
      const hits = ray.intersectObjects(scenery, false);
      expect(hits.filter((hit) => hit.point.clone().project(lens).z >= -1)).toHaveLength(0);
    } finally {
      close(f);
    }
  });
  it.each([30, 50, 60])(
    'lets held forward finish every flag at %i frames per second',
    (fps) => {
      const field = open('race', '', true, true) as Race;
      try {
        const { g, m } = field;
        expect(field).toBeInstanceOf(Race);
        for (let i = 0; i < 60 * 150 && m.st !== 2; i++) {
          if (Math.floor((i * fps) / 60) !== Math.floor(((i - 1) * fps) / 60)) field.prepare(1 / fps, 1, false);
          const input = { ...NO_INPUT, my: -1, act: m.st === 0 && m.t > 0.7 };
          steerFromView(input, field.courseYaw);
          step(g, input);
          g.ev.length = 0;
        }
        expect(m.n[6]).toBe(3);
        expect(m.score).toBe(MINIS.race!.goal);
        expect(m.stars).toBeGreaterThan(0);
      } finally {
        close(field);
      }
    },
    15000,
  );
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
  it('keeps the exact grass grid under the racing line and shares a continuous outer ring', () => {
    for (const [size, centre, max] of [
      [62, 16, RACE.w],
      [49, 6.9, RACE.h],
    ] as const) {
      const pieces = Math.ceil(size * 3.1);
      const plane = new T.PlaneGeometry(size, 1, pieces, 1);
      const p = plane.getAttribute('position');
      const full = Array.from({ length: pieces + 1 }, (_, i) => p.getX(i));
      expect(lawnAxis(size, 3.1, centre)).toEqual(full);
      const reduced = lawnAxis(size, 3.1, centre, 0, max);
      const within = (x: number) => x + centre >= -3 && x + centre <= max + 3;
      expect(reduced.filter(within)).toEqual(full.filter(within));
      expect(reduced[0]).toBe(full[0]);
      expect(reduced.at(-1)).toBe(full.at(-1));
      expect(reduced.length).toBeLessThan(0.8 * full.length);
      expect(reduced.every((x, i) => !i || x > reduced[i - 1]!)).toBe(true);
      plane.dispose();
    }
  });
  it('marks the real racing line and opens the short cut on the last lap', () => {
    for (const [lap, c] of RACE.laps.entries())
      for (let i = 0; i < 250; i++) {
        const [x, z] = courseAt(c, (i * c.len) / 250);
        expect(courseGap(x, z, lap)).toBeLessThan(1e-5);
      }
    expect(courseGap(16, 15.5, 1)).toBeGreaterThan(RACE.half);
    expect(courseGap(16, 15.5, 2)).toBe(0);
  });
  it('shows the far snowball players and the snowman even from the opposite fence', () => {
    const f = open('snowball', '', true, true);
    try {
      for (const x of [0.6, 11.4, 6]) {
        f.m.n[0] = x;
        for (let i = 0; i < 36; i++) {
          f.m.t += 1 / 30;
          f.prepare(1 / 30, 1, false);
        }
        for (const [px, py] of [
          [1.2, 2.6],
          [10.8, 2.6],
          [0.4, 0.35],
          [11.6, 0.35],
        ] as const) {
          const target = new T.Vector3((px - 6) * 1.484, 1.22, (py - 3.2) * 1.715).project(f.lens);
          expect(Math.abs(target.x)).toBeLessThan(0.9);
          expect(Math.abs(target.y)).toBeLessThan(0.6);
        }
      }
    } finally {
      close(f);
    }
  });
  it('guides the archer towards live boards behind the lens and clears each side after a hit', () => {
    const f = open('targets', '', true, true);
    try {
      const { m, captions } = f;
      m.st = 1;
      // Looking right, two boards are behind the camera on the left.
      m.n[0] = TARGETS.walk.x1;
      m.n[1] = TARGETS.walk.y0;
      m.n[2] = 2;
      const near = { x: TARGETS.side.left, y: TARGETS.side.y1, k: 0, a: 1, vx: 0, vy: 0 };
      const gold = { ...near, x: TARGETS.top.x0, y: TARGETS.top.y1, k: 2 };
      m.objs = [near, gold];
      const settle = () => {
        for (let i = 0; i < 36; i++) {
          m.t += 1 / 30;
          f.prepare(1 / 30, 1, false);
        }
      };
      settle();
      expect(captions.boardRight.points).toBe(0);
      expect(captions.boardLeft.points).toBe(TARGETS.goldPts);
      expect(Math.cos(captions.boardLeft.angle)).toBeLessThan(0);
      expect(Math.sin(captions.boardLeft.angle)).toBeLessThan(0);
      gold.a = -0.3;
      settle();
      expect(captions.boardLeft.points).toBe(1);
      expect(Math.sin(captions.boardLeft.angle)).toBeGreaterThan(0);
      m.objs = [{ ...near, x: TARGETS.side.right }];
      m.n[0] = TARGETS.walk.x0;
      m.n[2] = 1;
      settle();
      expect(captions.boardLeft.points).toBe(0);
      expect(captions.boardRight.points).toBe(1);
      expect(Math.cos(captions.boardRight.angle)).toBeGreaterThan(0);
      m.objs.length = 0;
      settle();
      expect(captions.boardRight.points).toBe(0);
    } finally {
      close(f);
    }
  });
  it('leaves a clear half second to see a rock in your lane at top cup speed', () => {
    const f = open('minecart', '', true, true);
    const cart = f.scene.getObjectByName('player')!.parent!;
    const warning = CART.front + 0.5 * CART.finishSpeed * Math.max(...CART_CUP);
    let clearance = Infinity;
    let edge = 0;
    try {
      for (let lane = 0; lane <= 2; lane++) {
        f.m.n[0] = f.m.n[5] = lane;
        for (let d = 0; d < CART.length - warning; d++) {
          f.m.n[1] = d;
          f.m.t = d / CART.startSpeed;
          f.prepare(1 / 60, 1, false);
          const p = sampleRail(d + warning);
          // The cross on the front of the rock, the rider's crown and the rear axle.
          const cross = new T.Vector3(p.x + width * (lane - 1), p.y + 0.737, p.z + 0.676).project(f.lens);
          const head = cart.localToWorld(new T.Vector3(0, 2.28, 0.027)).project(f.lens);
          const axle = cart.localToWorld(new T.Vector3(0, 0.255, 0.553)).project(f.lens);
          clearance = Math.min(clearance, cross.y - head.y);
          edge = Math.max(
            edge,
            Math.abs(cross.x),
            Math.abs(cross.y),
            Math.abs(head.x),
            Math.abs(axle.y),
            -axle.z,
            -head.z,
          );
        }
      }
      expect(clearance).toBeGreaterThan(0.04);
      expect(edge).toBeLessThan(0.96);
    } finally {
      close(f);
    }
  });
  it('clears a missed lantern after its row is scored, even if the player then changes lanes', () => {
    const f = open('minecart', '', true, true);
    try {
      const { g, m, scene } = f;
      const row = m.objs.find((o) => o.k === 2)!;
      const lantern = scene.children.find(
        (o) => o instanceof T.Mesh && o.material instanceof T.MeshBasicMaterial && o.position.z === -row.y,
      )!;
      m.st = 1;
      const steer = row.x === 0 ? -1 : 1;
      m.n[0] = m.n[5] = row.x - steer;
      m.n[1] = row.y - CART.front - 0.01;
      f.prepare(1 / 60, 1, true);
      expect(lantern.visible).toBe(true);
      expect(lantern.scale.x).toBe(1);
      step(g, NO_INPUT);
      expect(m.n[1]! + CART.front).toBeGreaterThan(row.y);
      for (let frame = 0; frame < 25; frame++) {
        step(g, frame ? NO_INPUT : { ...NO_INPUT, mx: steer });
        f.prepare(1 / 60, 1, true);
      }
      expect(m.n[0]).toBe(row.x);
      expect(row.a).toBe(0);
      expect(m.n[6]).toBe(0);
      expect(m.score).toBe(0);
      expect(lantern.visible).toBe(false);
    } finally {
      close(f);
    }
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
