import { describe, expect, it } from 'vitest';
import { findPath, rebuildArea } from '../src/core/grid.ts';
import { findTarget } from '../src/core/hero.ts';
import { photoCompanions } from '../src/core/photos.ts';
import { load, serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Cmd, Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const fresh = () => newGame(content, { seed: 17, hero: 'bluey' });
function approach(g: Game, area: string, x: number, y: number) {
  Object.assign(g.s, { area, x, y, dir: 'up' });
  Object.assign(g.rt, {
    mode: 'play',
    cut: null,
    talk: null,
    q: [],
    npcs: [],
    mobs: [],
    beasts: [],
    px: x,
    py: y,
    paused: false,
  });
  rebuildArea(g, area);
}
function interact(g: Game) {
  g.ev.length = 0;
  step(g, { ...NO_INPUT, act: true });
  return g.ev.find((e) => e.t === 'open');
}
function choose(g: Game, cmd: Cmd) {
  g.rt.paused = true;
  step(g, { ...NO_INPUT, cmd });
}

describe('the cottage frame', () => {
  it.each([false, true])('can be reached from the cottage start, expanded = %s', (expanded) => {
    const g = fresh();
    if (expanded) Object.assign(g.s.flags, { house1: 1, house2: 1, house3: 1 });
    approach(g, 'cottage', 6.5, 1.5);
    const a = content.areas.cottage!;
    expect(a.objects.filter((o) => o.type === 'cottage_frame')).toHaveLength(1);
    expect(findPath(g.rt.solid.cottage!, a.w, a.h, a.places.start!.x, a.places.start!.y, 6, 1)).not.toBeNull();
    expect(interact(g)).toMatchObject({ ui: 'cottageFrame' });
    expect(g.s.photos).toEqual({ hung: 'cottage', pictures: { cottage: ['bluey', 'mum'] } });
  });

  it('opens the jetty from the beach and the hill spot only once its bench stands', () => {
    const g = fresh();
    approach(g, 'island', 85.5, 109.5);
    const a = content.areas.island!;
    const bay = a.places.sign_bay!;
    expect(findPath(g.rt.solid.island!, a.w, a.h, bay.x, bay.y, 85, 109)).not.toBeNull();
    expect(interact(g)).toMatchObject({ ui: 'scenicPhoto', arg: 'jetty_photo' });
    approach(g, 'island', 71.5, 19.5);
    expect(findTarget(g).obj?.id).not.toBe('built_bench_photo');
    choose(g, { c: 'capturePhoto', spot: 'built_bench_photo' });
    expect(g.s.photos.pictures.built_bench_photo).toBeUndefined();
    g.s.flags.site_bench = 1;
    approach(g, 'island', 71.5, 19.5);
    const hill = a.places.sign_peppa!;
    expect(findPath(g.rt.solid.island!, a.w, a.h, hill.x, hill.y, 71, 19)).not.toBeNull();
    expect(interact(g)).toMatchObject({ ui: 'scenicPhoto', arg: 'built_bench_photo' });
    choose(g, { c: 'capturePhoto', spot: 'built_bench_photo' });
    expect(g.s.photos.pictures.built_bench_photo).toEqual(['bluey']);
    expect(g.s.flags.photo).toBeUndefined();
  });

  it('offers only visible nearby met friends and pets, and supports a solo retake', () => {
    const g = fresh();
    const npc = g.rt.npcs[0]!;
    approach(g, 'island', 85.5, 109.5);
    const here = { ...npc, area: 'island', x: 85.5, y: 112 };
    Object.assign(g.s.met, { bing: 1, flop: 1, peppa: 1 });
    g.rt.npcs.push(
      { ...here, id: 'bing' },
      { ...here, id: 'flop', hidden: true },
      { ...here, id: 'peppa', x: 95 },
      { ...here, id: 'jessie' },
      { ...here, id: 'peppa', area: 'cottage' },
    );
    const wolf = g.s.animals.find((a) => a.kind === 'wolf')!;
    Object.assign(wolf, { area: 'island', x: 83, y: 109, pet: true });
    Object.assign(g.s.animals.find((a) => a.kind === 'cat')!, { area: 'island', x: 83, y: 109 });
    expect(photoCompanions(g)).toEqual(['bing', 'wolf']);
    const pose = (companion?: string) => choose(g, { c: 'capturePhoto', spot: 'jetty_photo', companion });
    pose('flop');
    expect(g.s.photos.pictures.jetty_photo).toBeUndefined();
    pose('bing');
    expect(g.s.photos.pictures.jetty_photo).toEqual(['bluey', 'bing']);
    pose('wolf');
    expect(g.s.photos.pictures.jetty_photo).toEqual(['bluey', 'wolf']);
    expect(g.s.photos.hung).toBe('cottage');
    g.rt.npcs.length = 0;
    wolf.area = 'cottage';
    expect(photoCompanions(g)).toEqual([]);
    pose();
    expect(g.s.photos.pictures.jetty_photo).toEqual(['bluey']);
    expect(Object.keys(g.s.photos.pictures)).toHaveLength(2);
    approach(g, 'cottage', 6.5, 1.5);
    expect(interact(g)).toMatchObject({ ui: 'cottageFrame' });
    choose(g, { c: 'hangPhoto', scene: 'jetty_photo' });
    const reloaded = load(content, serialize(g));
    expect(reloaded.s.photos).toEqual({
      hung: 'jetty_photo',
      pictures: { cottage: ['bluey', 'mum'], jetty_photo: ['bluey'] },
    });
  });

  it('keeps the finale picks and hero, including after a mirror change', () => {
    const g = fresh();
    const friends = ['bing', 'flop', 'peppa', 'jessie', 'woody'];
    choose(g, { c: 'photo', friends });
    expect(g.s.counts.photo).toBe(5);
    friends.forEach((id, i) => expect(g.s.flags['photo:' + i + ':' + id]).toBe(1));
    g.s.hero = 'koala';
    approach(g, 'cottage', 6.5, 1.5);
    choose(g, { c: 'hangPhoto', scene: 'great_tree' });
    const photos = load(content, serialize(g)).s.photos;
    expect(photos.hung).toBe('great_tree');
    expect(photos.pictures.great_tree).toEqual(['bluey', ...friends]);
  });

  it('recovers the ordered legacy party once, while a skipped finale adds no picture', () => {
    const raw = JSON.parse(serialize(fresh()));
    delete raw.photos;
    Object.assign(raw.flags, { postgame: 1, photo: 1, 'photo:1:flop': 1, 'photo:0:bing': 1, 'photo:8:peppa': 1 });
    const g = load(content, JSON.stringify(raw));
    expect(g.s.photos.pictures.great_tree).toEqual(['bluey', 'bing', 'flop']);
    delete raw.flags.photo;
    expect(load(content, JSON.stringify(raw)).s.photos.pictures.great_tree).toBeUndefined();
    delete raw.flags.postgame;
    raw.flags.photo = 1;
    const beforeFinale = load(content, JSON.stringify(raw));
    beforeFinale.s.flags.postgame = 1;
    expect(load(content, serialize(beforeFinale)).s.photos.pictures.great_tree).toBeUndefined();
  });

  it('bounds the saved scene and cast fields when loading damaged data', () => {
    const raw = JSON.parse(serialize(fresh()));
    raw.photos = {
      hung: 'unknown',
      pictures: {
        blob: 'bytes',
        cottage: ['unknown'],
        jetty_photo: ['bluey', 'cat', 'wolf'],
        built_bench_photo: ['bluey', 'unknown'],
        great_tree: ['__proto__'],
      },
    };
    expect(load(content, JSON.stringify(raw)).s.photos).toEqual({
      hung: 'cottage',
      pictures: { cottage: ['bluey', 'mum'], jetty_photo: ['bluey', 'cat'], built_bench_photo: ['bluey'] },
    });
  });
});
