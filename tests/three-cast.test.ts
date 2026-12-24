import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { give } from '../src/core/bag.ts';
import { placeItem, removeAt } from '../src/core/build.ts';
import { rebuildArea } from '../src/core/grid.ts';
import { newGame } from '../src/core/state.ts';
import type { Clip } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { CameraRig } from '../src/game/three/camera.ts';
import { castHeight, createActor, dressedActor, trimCastCache } from '../src/game/three/cast.ts';
import { Equipment } from '../src/game/three/equipment.ts';
import { Land } from '../src/game/three/land.ts';
import { Rings } from '../src/game/three/rings.ts';
import { Scenery } from '../src/game/three/scenery.ts';
import { ScenicPaint } from '../src/game/three/sculpt.ts';

const residents = {
  ...content.chars,
  ...content.animals,
  ...content.mobs,
  grandad_xmas: { body: 'biped' },
  snow_golem: { body: 'biped' },
  jockey_archer: { body: 'biped' },
} as const;

describe('Costumes, gear and living furniture', () => {
  // A menu figure is drawn once with less motion, and in a story scene its clock stands still.
  it.each([
    ['ellie', 'biped', undefined],
    ['zombie', 'biped', 'see'],
    ['chicken', 'bird', undefined],
  ] as const)('reaches a new pose in a single picture with reduced motion: %s', (id, body, gesture) => {
    const clip = gesture ? 'idle' : 'cheer';
    const joints = (a: ReturnType<typeof createActor>) => {
      const all: number[] = [];
      a.root.traverse((o) => all.push(o.position.y, o.rotation.x, o.rotation.y, o.rotation.z));
      return all;
    };
    const one = createActor(id, body, false),
      settled = createActor(id, body, false);
    try {
      one.pose('idle', 0, 0, null, true);
      const standing = joints(one);
      one.pose(clip, 0, 0.5, null, true, gesture, 0);
      // The same pose, with a whole second to get there.
      settled.pose('idle', -1, 0, null, true);
      for (let i = 0; i <= 60; i++) settled.pose(clip, (i - 60) / 60, 0.5, null, true, gesture, 0);
      const now = joints(one),
        goal = joints(settled);
      expect(goal.some((v, i) => Math.abs(v - standing[i]!) > 0.05)).toBe(true);
      for (const [i, v] of goal.entries()) expect(now[i]).toBeCloseTo(v, 4);
    } finally {
      one.dispose();
      settled.dispose();
    }
  });
  it.each([
    ['bo_peep', 'R'],
    ['paddington', 'R'],
    ['mira', 'L'],
    ['teacher', 'both'],
  ])('keeps the prop steady when %s waves with a free hand', (id, grip) => {
    const a = createActor(id, 'biped', false);
    try {
      const hand = (side: string) => {
        a.root.updateMatrixWorld(true);
        const world = a.root.getObjectByName('hand' + side)!.getWorldPosition(new T.Vector3());
        return a.root.getObjectByName('spine')!.worldToLocal(world);
      };
      const other = grip === 'R' ? 'L' : 'R';
      a.pose('idle', 0, 0, null, false);
      const start = hand(grip === 'both' ? 'L' : grip),
        free = hand(other);
      for (let f = 0; f < 45; f++) a.pose('wave', f / 30, 0, null, false);
      expect(hand(grip === 'both' ? 'L' : grip).distanceTo(start)).toBeLessThan(0.01);
      if (grip === 'both') expect(hand(other).distanceTo(free)).toBeLessThan(0.01);
      else expect(hand(other).y).toBeGreaterThan(free.y + 0.12);
    } finally {
      a.dispose();
    }
  });

  it('keeps the mermaid fin attached and lets it follow the bend of the tail as she moves', () => {
    const actor = createActor('mercat', 'biped', false);
    try {
      const tail = actor.root.getObjectByName('fluke0')!;
      const fin = actor.root.getObjectByName('fluke1')!;
      expect(fin.parent).toBe(tail);
      const joint = fin.position.clone();
      expect(joint.y).toBeLessThan(0);
      const tailAngles: number[] = [];
      const finAngles: number[] = [];
      for (let frame = 0; frame <= 48; frame++) {
        actor.pose('walk', frame / 24, frame / 12, null, false);
        actor.root.updateMatrixWorld(true);
        expect(fin.position.equals(joint)).toBe(true);
        expect(fin.matrixWorld.elements.every(Number.isFinite)).toBe(true);
        tailAngles.push(tail.rotation.x);
        finAngles.push(fin.rotation.x);
      }
      for (const angles of [tailAngles, finAngles]) {
        expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(0.1);
      }
      // A trailing fin keeps swinging briefly as the first joint turns back.
      const reverses = finAngles.some(
        (angle, i) => i > 0 && angle > finAngles[i - 1]! && tailAngles[i]! < tailAngles[i - 1]!,
      );
      expect(reverses).toBe(true);
    } finally {
      actor.dispose();
      trimCastCache();
    }
  });

  it('grounds the visible geometry of each resident, including the seasonal and mounted variants', () => {
    for (const [id, d] of Object.entries(residents)) {
      const a = createActor(id, d.body, !!content.heroes[id]);
      a.pose('idle', 1.25, 0, null, true);
      a.root.updateMatrixWorld(true);
      const bounds = new T.Box3();
      a.root.traverseVisible((o) => {
        if (!(o instanceof T.Mesh)) return;
        const count = o.geometry.index?.count;
        if (!count || count % 3 !== 0) throw Error('No triangles for ' + id + ' ' + o.name);
        bounds.expandByObject(o, true);
      });
      expect(Math.abs(bounds.min.y), id).toBeLessThan(0.035);
      expect(bounds.max.y, id).toBeGreaterThan(0.26);
      a.dispose();
    }
    trimCastCache();
  });
  it('keeps each resident rig finite and swaps a whole pair of eyes for its blink', () => {
    const clips: Clip[] = [
      'idle',
      'walk',
      'talk',
      'wave',
      'swing',
      'fish',
      'cheer',
      'hurt',
      'sleep',
      'attack',
      'hop',
      'dizzy',
      'calm',
      'look',
    ];
    for (const [id, spec] of Object.entries(residents)) {
      const actor = createActor(id, spec.body, !!content.heroes[id]);
      try {
        const eyes: T.Mesh[] = [],
          lids: T.Mesh[] = [];
        actor.root.traverse((o) => {
          if (!(o instanceof T.Mesh)) return;
          if (o.name === 'eyes') eyes.push(o);
          if (o.name === 'lids') lids.push(o);
        });
        const blinks = id !== 'spider' && id !== 'spider_jockey';
        expect(eyes.length > 0, id).toBe(blinks);
        expect(lids.length > 0, id).toBe(blinks);
        let open = false,
          closed = false;
        for (const [index, clip] of clips.entries()) {
          for (let i = 0; i < 4; i++) {
            actor.pose(clip, index + i / 4, i / 4, null, false);
            actor.root.updateMatrixWorld(true);
            actor.root.traverse((o) => {
              if (!o.matrixWorld.elements.every(Number.isFinite))
                throw Error(`${id} ${clip} ${o.name} has an invalid transform`);
            });
            if (!blinks) continue;
            const visible = eyes.some((o) => o.visible);
            if (visible === lids.some((o) => o.visible))
              throw Error(`${id} ${clip} blink overlaps or leaves a blank face`);
            if (visible)
              for (const eye of eyes) {
                if (eye.parent?.name === 'eyes' && eye.parent.scale.y !== 1)
                  throw Error(id + ' squashes its eyes into the face');
              }
            open ||= visible;
            closed ||= !visible;
          }
        }
        if (blinks) expect(open && closed, id).toBe(true);
      } finally {
        actor.dispose();
      }
    }
    trimCastCache();
  });

  it('keeps smiles against curved chins and Gabby’s eyes on her cheeks throughout speech', () => {
    // Probe the real indexed meshes along the face normal. A front view
    // alone cannot show the daylight underneath a floating smile.
    const ray = new T.Raycaster();
    for (const id of ['gabby', 'ellie', 'zoey', 'peppa', 'bluey', 'joey', 'pando', 'flop', 'pandy', 'woody']) {
      const actor = createActor(id, 'biped', !!content.heroes[id]);
      try {
        const head = actor.root.getObjectByName('head')!;
        const skin = head.children.find((o) => o instanceof T.Mesh) as T.Mesh;
        skin.geometry.computeBoundingBox();
        const width = skin.geometry.boundingBox!.getSize(new T.Vector3()).x;
        for (const clip of ['idle', 'talk', 'cheer'] as const) {
          for (let i = 0; i < 12; i++) actor.pose(clip, 1 + i / 30, 0.36, null, false);
          actor.root.updateMatrixWorld(true);
          ray.ray.direction.set(0, 0, -1).transformDirection(head.matrixWorld);
          const span = width * head.getWorldScale(new T.Vector3()).x;
          for (const name of id === 'gabby' ? ['eyes', 'lids', 'mouth'] : ['mouth']) {
            const mark = head.getObjectByName(name)!.children[0] as T.Mesh;
            const points = mark.geometry.getAttribute('position');
            let maxGap = 0;
            for (let i = 0; i < points.count; i += Math.max(1, Math.floor(points.count / 20))) {
              ray.ray.origin
                .fromBufferAttribute(points, i)
                .applyMatrix4(mark.matrixWorld)
                .addScaledVector(ray.ray.direction, -span);
              const hit = ray.intersectObject(skin, false)[0];
              if (!hit) throw Error(`${id} ${clip} ${name} outside the head`);
              maxGap = Math.max(maxGap, 1 - hit.distance / span);
            }
            expect(maxGap, `${id} ${clip} ${name}`).toBeLessThan(name === 'mouth' && id === 'gabby' ? 0.012 : 0.032);
          }
        }
      } finally {
        actor.dispose();
      }
    }
    trimCastCache();
  });

  it('keeps the block animals at their labelled heights with four grounded legs and raised cat and wolf tails', () => {
    for (const id of ['cat', 'wolf', 'sheep', 'pig', 'llama', 'cow']) {
      const a = createActor(id, 'quad', false);
      try {
        a.pose('idle', 1.25, 0, null, true);
        a.root.updateMatrixWorld(true);
        const size = castHeight(id, 'quad');
        const bounds = new T.Box3();
        a.root.traverseVisible((o) => {
          if (o instanceof T.Mesh) bounds.expandByObject(o, true);
        });
        expect(bounds.max.y / size, id).toBeCloseTo(1, 1);
        for (const leg of ['fLL', 'fRL', 'bLL', 'bRL']) {
          const foot = a.root.getObjectByName(leg)!;
          const base = new T.Box3().setFromObject(foot, true).min.y;
          expect(Math.abs(base), id + ' ' + leg).toBeLessThan(0.022);
        }
        if (id === 'cat' || id === 'wolf') {
          const tail = a.root.getObjectByName('tail0')!;
          const tip = new T.Box3().setFromObject(tail, true).max.y;
          expect(tip / size, id).toBeGreaterThan(0.7);
        }
      } finally {
        a.dispose();
      }
    }
    trimCastCache();
  });
  it('fans all eight spider feet out and keeps the dizzy stars above the rider', () => {
    for (const id of ['spider', 'spider_jockey']) {
      const a = createActor(id, 'spider', false);
      try {
        a.pose('idle', 1.25, 0, null, true);
        a.root.updateMatrixWorld(true);
        for (const side of [1, -1]) {
          let previous = Infinity;
          for (let i = 0; i < 4; i++) {
            const leg = a.root.getObjectByName('leg' + i + side)!;
            const box = new T.Box3().setFromObject(leg, true);
            const position = box.getCenter(new T.Vector3());
            expect(position.x * side).toBeGreaterThan(0.18);
            expect(previous - position.z).toBeGreaterThan(0.11);
            expect(Math.abs(box.min.y)).toBeLessThan(0.03);
            previous = position.z;
          }
        }
        const body = a.root.getObjectByName('body')!;
        const crown = new T.Box3().setFromObject(body, true).max.y;
        const ring = a.root.getObjectByName('dizzy')!;
        expect(ring.getWorldPosition(new T.Vector3()).y).toBeGreaterThan(crown);
      } finally {
        a.dispose();
      }
    }
    trimCastCache();
  });
  it('keeps both pig profiles readable when the camera turns without steering the feet', () => {
    for (const id of ['peppa', 'george', 'mummy_pig', 'daddy_pig']) {
      const a = createActor(id, 'biped', false);
      try {
        const head = a.root.getObjectByName('head')!;
        for (const view of [0, Math.PI / 2, -Math.PI / 3]) {
          for (const dir of [1, -1]) {
            const yaw = view + (dir * Math.PI) / 2;
            a.root.rotation.y = yaw;
            a.pose('idle', 1.25, 0, null, true, undefined, 0, view);
            expect(a.root.rotation.y).toBe(yaw);
            expect(head.rotation.y * dir, id).toBeLessThan(-0.36);
            expect(head.rotation.y * dir, id).toBeGreaterThan(-0.82);
          }
        }
      } finally {
        a.dispose();
      }
    }
    trimCastCache();
  });
  it('changes only Grandad at Christmas, including the knitted cap and pompom', () => {
    for (const id of Object.keys(content.chars)) {
      expect(dressedActor(id, false)).toBe(id);
      expect(dressedActor(id, true)).toBe(id === 'grandad' ? 'grandad_xmas' : id);
    }
    const a = createActor('grandad', 'biped', false),
      b = createActor('grandad_xmas', 'biped', false);
    const head = (root: T.Group) => (root.getObjectByName('head')!.children[0] as T.Mesh).geometry;
    expect(head(b.root).index!.count).toBeGreaterThan(head(a.root).index!.count);
    a.dispose();
    b.dispose();
    trimCastCache();
  });
  it('fits a helmet or chest crest to every playable hero without changing the save', () => {
    const crest = new Set(['bluey', 'bing', 'flop', 'woody', 'buzz', 'jessie', 'paddington']);
    const gear = new Equipment();
    for (const hero of Object.keys(content.heroes)) {
      const a = createActor(hero, 'biped', true);
      const g = newGame(content, { hero, seed: 557 });
      g.s.pouch.iron_helmet = g.s.pouch.diamond_armour = 1;
      g.s.gear.helmet = 'iron_helmet';
      const part = (name: string) => a.root.getObjectByName(name) as T.Mesh<T.BufferGeometry>;
      gear.update(g, a.root);
      const hat = part(crest.has(hero) ? 'crest' : 'helmet');
      expect(hat?.parent?.name, hero).toBe(crest.has(hero) ? 'spine' : 'head');
      g.s.gear.armour = 'diamond_armour';
      const before = JSON.stringify(g.s);
      gear.update(g, a.root);
      const plate = part('armour');
      expect(plate?.parent?.name, hero).toBe('spine');
      expect(hat.parent, hero).toBeNull();
      a.pose('walk', 0.247, 0.43, 'wood_axe', false);
      a.root.updateMatrixWorld(true);
      const limits = (o: T.Mesh) => {
        o.geometry.computeBoundingBox();
        return o.geometry.boundingBox!.clone().applyMatrix4(o.matrix);
      };
      expect(limits(plate).max.z, hero).toBeGreaterThan(limits(part('torso')).max.z);
      if (!crest.has(hero)) {
        const helm = limits(part('helmet')),
          head = part('head').children[0] as T.Mesh;
        expect(helm.max.y, hero).toBeGreaterThan(limits(head).max.y * 0.75);
      }
      gear.update(g, a.root);
      expect(part('armour') === plate).toBe(true);
      expect(JSON.stringify(g.s)).toBe(before);
      delete g.s.pouch.iron_helmet;
      delete g.s.pouch.diamond_armour;
      gear.update(g, a.root);
      expect(part('armour')).toBeUndefined();
      expect(part('helmet')).toBeUndefined();
      expect(part('crest')).toBeUndefined();
      a.dispose();
    }
    gear.dispose();
    trimCastCache();
  });
  it('lets a placed snow golem wave within three tiles and removes the actor on pickup', () => {
    const g = newGame(content, { hero: 'ellie', seed: 294, xmas: true });
    Object.assign(g.s, { area: 'island', x: 78.5, y: 83.5 });
    Object.assign(g.rt, { mode: 'play', talk: null, cut: null, q: [], spawnT: 1e9 });
    rebuildArea(g, 'island');
    const tex = new T.Texture(),
      paint = new ScenicPaint(tex, tex, tex);
    const scene = new Scenery(new Land(content.areas.island), paint, true),
      rig = new CameraRig(),
      rings = new Rings();
    rig.look.set(77.5, 0, 83.5);
    rig.width = 8;
    give(g, 'snow_golem', 1, true);
    expect(placeItem(g, 'snow_golem', 77, 83)).toBe(true);
    rebuildArea(g, 'island');
    scene.update(g, rig);
    expect(scene.friends.root.children.length).toBe(1);
    const root = scene.friends.root.children[0],
      arm = root.getObjectByName('shoulderR')!;
    const sample = (offset: number, time: number) => {
      for (let n = 0; n < 30; n++) scene.friends.draw(77.5 + offset, 83.875, time + n / 60, false, rings);
      return Math.abs(arm.rotation.z);
    };
    expect(sample(3, 0)).toBeLessThan(0.7);
    expect(sample(2.99, 0.5)).toBeGreaterThan(1.44);
    expect(sample(3.01, 1)).toBeLessThan(0.7);
    expect(removeAt(g, 77, 83)).toBe(true);
    rebuildArea(g, 'island');
    scene.update(g, rig);
    expect(scene.friends.root.children.length).toBe(0);
    expect(root.parent).toBeNull();
    scene.dispose();
    paint.dispose();
    tex.dispose();
    rings.dispose();
    trimCastCache();
  });
});
