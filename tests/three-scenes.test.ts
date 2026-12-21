import { describe, expect, it } from 'vitest';
import { startCut, skipCut } from '../src/core/cutscene.ts';
import { rebuildArea } from '../src/core/grid.ts';
import { newGame } from '../src/core/state.ts';
import { step, NO_INPUT } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';
import { Players } from '../src/game/three/actors.ts';
import { CameraRig } from '../src/game/three/camera.ts';
import { Land } from '../src/game/three/land.ts';
import { Rings } from '../src/game/three/rings.ts';
import { liveActors } from '../src/game/three/cast/kit.ts';

function show(name: string, hero = 'ellie') {
  const g = newGame(content, { hero, seed: 77, xmas: true });
  const land = new Land(content.areas.island!);
  Object.assign(g.s, { area: 'island', x: 79.5, y: 59.5, dir: 'up', shards: 7 });
  Object.assign(g.rt, { mode: 'play', talk: null, cut: null, q: [], spawnT: 1e8, px: 79.5, py: 59.5 });
  for (const quest of Object.values(g.s.quests)) quest.done = true;
  rebuildArea(g, 'island');
  startCut(g, name);
  const rig = new CameraRig();
  const rings = new Rings();
  const cast = new Players();
  function draw(reduced = false) {
    const { x, y } = g.s;
    rig.update(g, land, { x, z: y }, 1 / 60, reduced);
    rings.clear();
    cast.update(g, land, rig, 1, 1 / 60, reduced, rings);
    rings.show();
  }
  function close() {
    rings.dispose();
    cast.dispose();
  }
  return { g, rig, draw, close, cast };
}

describe('Screen direction in the story', () => {
  it('keeps all seven groups on screen, including the stand-ins for a playable guest', () => {
    for (const hero of ['ellie', 'peppa', 'buzz', 'gabby']) {
      const { g, rig, draw, cast, close } = show('finale', hero);
      const groups = new Set<string>();
      // An extreme zoom setting in play must not crop a cinematic.
      rig.zoomBy(-1);
      try {
        for (let tick = 0; tick < 2800 && g.rt.cut; tick++) {
          step(g, { ...NO_INPUT, act: !!g.rt.talk });
          const cut = g.rt.cut;
          if (!cut?.cam || !Object.keys(cut.actors).length) continue;
          const king = cut.actors.creeper_king;
          if (king && king.clip === 'walk') continue;
          const key = king
            ? 'arrival-' + Object.values(cut.actors).filter((a) => a.clip === 'talk').length
            : cut.cam.x + ',' + cut.cam.y;
          if (groups.has(key)) continue;
          const before = JSON.stringify(cut);
          for (let i = 0; i < 4; i++) draw(hero === 'buzz');
          const expected = king
            ? 1 + Object.values(cut.actors).filter((a) => a.clip === 'talk').length
            : Object.keys(cut.actors).length;
          expect(cast.visible, key).toBe(expected);
          for (const actor of Object.values(cut.actors)) {
            const model = cast.at(actor.k);
            if (!model) continue;
            const pos = model.position;
            const feet = rig.project(pos.x, pos.z, pos.y);
            // Waving groups use the whole frame. Speaking groups need the lower area for dialogue.
            const dialogue = king || g.c.cutscenes.finale!.acts[cut.i]?.a === 'say';
            expect(feet.y, actor.id).toBeLessThan(dialogue ? 733 : 870);
            expect(feet.x, actor.id).toBeGreaterThan(82);
            expect(feet.x, actor.id).toBeLessThan(1838);
          }
          expect(JSON.stringify(cut)).toBe(before);
          groups.add(key);
        }
        expect(Array.from(groups).filter((k) => !k.includes('arrival'))).toHaveLength(7);
        expect(groups.has('arrival-2')).toBe(true);
        expect(g.rt.cut).toBeNull();
      } finally {
        close();
      }
    }
  });
  it('attaches the rider to the chicken and releases both on a skip', () => {
    const before = liveActors();
    const { g, draw, cast, close } = show('surprise_jockey');
    try {
      for (let n = 0; n < 315; n++) {
        step(g, { ...NO_INPUT, act: g.rt.talk?.text.includes('trotting') ?? false });
        draw();
        if (g.rt.talk?.text.includes('tiny zombie')) break;
      }
      const mount = g.rt.cut!.actors.chicken!;
      const child = cast.at(mount.k)!.getObjectByName('Little rider')!;
      expect(child.parent?.name).toBe('body');
      expect(child.position.y).toBeLessThan(0.22);
      expect(child.position.y).toBeGreaterThan(-0.4);
      skipCut(g);
      draw();
      expect(child.parent).toBeNull();
    } finally {
      close();
    }
    expect(liveActors()).toBe(before);
  });
  it('returns the camera and the borrowed shorts after the picnic', () => {
    const { g, draw, rig, cast, close } = show('picnic');
    try {
      for (let n = 0; n < 470 && !g.rt.talk; n++) {
        step(g, NO_INPUT);
        draw(true);
      }
      const duck = cast.at(g.rt.cut!.actors.duck!.k)!;
      expect(duck.getObjectByName('shorts')!.parent?.name).toBe('head');
      expect(rig.scene.frame).toBeTruthy();
      skipCut(g);
      draw(true);
      expect(rig.scene.frame).toBeNull();
      expect(duck.getObjectByName('shorts')).toBeUndefined();
    } finally {
      close();
    }
  });
});
