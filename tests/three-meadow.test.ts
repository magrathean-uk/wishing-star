import * as T from 'three';
import { describe, it, expect, vi } from 'vitest';
import { NO_INPUT, step } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';
import { MEET, RACE_BOX, visitGame } from '../src/game/meet/visit.ts';
import { emoteLook } from '../src/game/world/emotes.ts';
import { Players } from '../src/game/three/actors.ts';
import { CameraRig } from '../src/game/three/camera.ts';
import * as cast from '../src/game/three/cast.ts';
import { Land } from '../src/game/three/land.ts';
import { MeadowLabels, chalk } from '../src/game/three/meadow.ts';
import { Rings } from '../src/game/three/rings.ts';
import { Sparks } from '../src/game/three/sparks.ts';

const label = (x: number, y: number, w = 137, h = 36) => ({ visible: true, x, y, displayWidth: w, displayHeight: h });

describe('Meet in the meadow', () => {
  it('draws the race on the start zone and the server finish plane', () => {
    const mat = new T.MeshStandardMaterial();
    const land = new Land(MEET);
    const track = chalk(land, mat);
    track.geometry.computeBoundingBox();
    const bounds = track.geometry.boundingBox!;
    expect(bounds.min.x).toBeCloseTo(RACE_BOX.x0, 1);
    expect(bounds.min.z).toBeCloseTo(RACE_BOX.y0, 1);
    expect(bounds.max.z).toBeCloseTo(RACE_BOX.y1, 1);
    expect(bounds.max.x).toBeCloseTo(MEET.places.race_finish!.x + 0.216, 2);
    expect(track.geometry.index!.count).toBeGreaterThan(100);
    track.geometry.dispose();
    mat.dispose();
  });
  it('keeps the high score on the stand and hides it when the stand goes off screen', () => {
    const labels = new MeadowLabels();
    const board = label(11, 17, 201, 70);
    labels.begin(board);
    expect(board.x).toBeGreaterThan(101);
    expect(board.y).toBeGreaterThan(175);
    expect(board.visible).toBe(true);
    board.x = -39;
    labels.begin(board);
    expect(board.visible).toBe(false);
  });
  it('fits eleven names, including two with speech, on the same spot without collisions', () => {
    const labels = new MeadowLabels();
    labels.begin();
    const boxes = Array.from({ length: 11 }, (_, i) => {
      const tag = label(950, 450, 137, 36);
      const bubble = i < 2;
      labels.put(tag, bubble ? 287 : 0, bubble ? 90 : 0);
      return { x: tag.x, y: tag.y, w: bubble ? 287 : 137, h: bubble ? 134 : 36 };
    });
    for (const [i, a] of boxes.entries()) {
      expect(a.x - a.w / 2).toBeGreaterThan(0);
      expect(a.y - a.h).toBeGreaterThan(0);
      for (const b of boxes.slice(i + 1)) {
        const horizontal = Math.abs(a.x - b.x) > (a.w + b.w) / 2;
        const vertical = a.y - a.h > b.y || b.y - b.h > a.y;
        expect(horizontal || vertical).toBe(true);
      }
    }
  });
  it('plays one burst and the original named gesture for every hero on one press, then yields to walking', () => {
    const rig = new CameraRig(),
      land = new Land(MEET),
      rings = new Rings(),
      players = new Players(),
      sparks = new Sparks();
    const create = vi.spyOn(cast, 'createActor');
    try {
      for (const [hero, spec] of Object.entries(content.heroes)) {
        const g = visitGame(content, hero, false, 20.5, 13.5);
        const look = emoteLook(spec.emote);
        rig.update(g, land, { x: g.s.x, z: g.s.y }, 0, true);
        players.update(g, land, rig, 1, 0, false, rings);
        const actor = create.mock.results.at(-1)!.value as cast.CastActor;
        const pose = vi.spyOn(actor, 'pose');
        step(g, { ...NO_INPUT, emote: true });
        expect(g.rt.emoteT, hero).toBeGreaterThan(0);
        for (const e of g.ev) {
          players.event(g, e);
          sparks.event(g, land, rig, e, false);
        }
        players.update(g, land, rig, 1, 1 / 60, false, rings);
        expect(pose.mock.calls.at(-1)![0], hero).toBe(look.clip);
        expect(sparks.count, hero).toBe(look.n);
        sparks.clear();
        for (const e of g.ev) sparks.event(g, land, rig, e, true);
        expect(sparks.count, hero).toBe(3);
        sparks.clear();
        step(g, { ...NO_INPUT, mx: 1 });
        players.update(g, land, rig, 1, 1 / 60, false, rings);
        expect(pose.mock.calls.at(-1)![0], hero).toBe('walk');
        pose.mockRestore();
      }
    } finally {
      create.mockRestore();
      players.dispose();
      rings.dispose();
      sparks.dispose();
      cast.trimCastCache();
    }
  });
});
