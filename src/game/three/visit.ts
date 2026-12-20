// Play the scene with the normal input, menus and save code. Each visit is
// isolated from story saves, and only offered in the local 3D preview.
import { setBuild } from '../../core/build.ts';
import { wear } from '../../core/gear.ts';
import { makeMob } from '../../core/mobs.ts';
import { startRide } from '../../core/train.ts';
import { give } from '../../core/bag.ts';
import { boot, newGame } from '../../core/state.ts';
import type { Game } from '../../core/types.ts';
import { app } from '../app.ts';
import {
  acquireSaveSessionLease,
  beginSaveWriter,
  loadSlot,
  prepareNewSave,
  releaseSaveSession,
  useSlot,
} from '../save.ts';
import { type Journey, visit } from '../viewMode.ts';

function snowy(id: Journey): boolean {
  return id === 'train' || id === 'square' || id === 'home' || id === 'build';
}
export function visitState(id: Journey): Game {
  const c = app.content;
  const bridge = id === 'bridge';
  const festival = id === 'square';
  const forest = id === 'forest';
  const fishing = id === 'fishing';
  const build = id === 'build';
  const train = id === 'train';
  const island = c.areas.island!;
  const at = bridge
    ? island.sites.find((s) => s.id === 'north_bridge')!.at
    : island.places[festival ? 'great_tree' : 'cottage_door']!;
  const s = newGame(c, { hero: 'ellie', names: app.personal.names, seed: 20261219, xmas: snowy(id) }).s;
  s.area = 'island';
  s.x = at.x + (bridge ? 0.94 : 0.5);
  s.y = at.y + 0.5 + (festival ? 0 : bridge ? 0.75 : 0);
  if (build) {
    s.area = 'cottage';
    s.x = 4.5;
    s.y = 4.5;
  }
  if (fishing) {
    s.x = 79.67;
    s.y = 46.5;
    s.flags.site_north_bridge = 1;
    s.flags.plan_north = 1;
  }
  if (forest) {
    s.x = 121.5;
    s.y = 39.18;
    s.shards = 4;
    s.flags.site_north_bridge = 1;
    s.flags.plan_north = 1;
  }
  if (train) {
    const home = c.railway!.stations.find((p) => p.id === 'home')!;
    s.x = home.px;
    s.y = home.py;
    s.flags.site_north_bridge = 1;
  }
  s.dir = bridge || forest ? 'up' : fishing ? 'right' : build ? 'left' : 'down';
  s.time = festival ? 599 : forest ? 557 : bridge ? 569 : fishing ? 363 : id === 'home' ? 576 : 52;
  s.opts.christmas = snowy(id) ? 'on' : 'off';
  s.opts.music = app.music;
  s.opts.sound = app.sound;
  s.day = bridge || forest ? 3 : 1;
  s.quests.prologue = { step: id === 'home' ? 1 : c.quests.prologue!.steps.length, n: 0, done: id !== 'home' };
  s.tracked = bridge ? 'ch3' : id === 'home' ? 'prologue' : null;
  if (forest) {
    s.quests.sq_alex_lights = { step: 1, n: 0 };
    s.flags.site_forest_lamps = 1;
    s.tracked = 'sq_alex_lights';
  }
  if (fishing) {
    s.quests.sq_nanny_cat = { step: 0, n: 0 };
    s.tracked = 'sq_nanny_cat';
  }
  if (festival) {
    s.flags.tree_lit = 1;
    s.flags.presents = 1;
  }
  if (bridge) {
    s.shards = 2;
    s.flags.plan_north = 1;
    s.quests.ch3 = { step: 1, n: 0 };
  }
  const g = boot(c, s, app.personal.names);
  if (bridge) {
    const site = island.sites.find((b) => b.id === 'north_bridge')!;
    for (const [item, qty] of Object.entries(site.needs)) give(g, item, qty, true);
    give(g, 'bridge_plan', 1, true);
    give(g, 'wood_axe', 1, true);
    give(g, 'wood_sword', 1, true);
    wear(g, 'wood_sword');
  }
  if (forest) {
    for (const item of ['iron_sword', 'bow', 'iron_helmet', 'leather_armour']) {
      give(g, item, 1, true);
      wear(g, item);
    }
    give(g, 'arrow', 26, true);
    give(g, 'torch', 4, true);
    give(g, 'wood_axe', 1, true);
    // Stage the quest's three enemies on the path. Its normal recall rule
    // handles a return trip or reload with fewer left to defeat.
    if (!g.rt.mobs.length) {
      makeMob(g, 'skeleton', 123.46, 34.43, 'forest_path').tag = 'story';
      makeMob(g, 'zombie', 120.52, 34.6, 'forest_path').tag = 'story';
      makeMob(g, 'skeleton', 124.13, 32.11, 'forest_path').tag = 'story';
    }
    g.rt.spawnT = 9;
    g.rt.safeT = 2;
  }
  if (fishing) give(g, 'fishing_rod', 1, true);
  if (build) {
    for (const item of [
      'table',
      'chair',
      'lamp',
      'flower_pot',
      'poppy_vase',
      'bookshelf',
      'bed',
      'cat_sofa',
      'rug',
      'toy_train',
      'chest',
      'cooking_pot',
    ])
      give(g, item, 2, true);
    setBuild(g, true);
  }
  if (train) startRide(g, 'peppa');
  g.ev.length = 0;
  return g;
}

export async function openVisit(scene: Phaser.Scene): Promise<boolean> {
  if (!visit) return false;
  const lease = await acquireSaveSessionLease(1);
  if (!lease) return false;
  if (!scene.sys.isActive()) {
    releaseSaveSession(lease);
    return false;
  }
  const saved = loadSlot(app.content, 1, app.personal.names, snowy(visit));
  if (!saved) prepareNewSave(1);
  else useSlot(1);
  beginSaveWriter(1);
  scene.registry.set('game', saved ?? visitState(visit));
  scene.registry.set('save-session', lease);
  return true;
}
