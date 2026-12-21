// Play the scene with the normal input, menus and save code. Each visit is
// isolated from story saves, and only offered in the local 3D preview.
import { startMini } from '../../core/minigames.ts';
import { setBuild } from '../../core/build.ts';
import { wear } from '../../core/gear.ts';
import { applyFx } from '../../core/quests.ts';
import { makeMob, spawnAt } from '../../core/mobs.ts';
import { startRide } from '../../core/train.ts';
import { give } from '../../core/bag.ts';
import { boot, newGame } from '../../core/state.ts';
import type { Game } from '../../core/types.ts';
import { app, adopt, xmasNow } from '../app.ts';
import {
  acquireSaveSessionLease,
  beginSaveWriter,
  loadSlot,
  prepareNewSave,
  releaseSaveSession,
  useSlot,
} from '../save.ts';
import { arrive, supplies } from './outings.ts';
import { games, outings, type Practice, type Visit, practice, visit, visitSeason } from '../viewMode.ts';

function practise(g: Game, id: Practice): void {
  const hosts: Record<Practice, string> = {
    keepy: 'home_keepy_post',
    puddles: 'puddle_post',
    hide: 'home_hide_post',
    race: 'pond_race_post',
    snowball: 'snow_post',
    minecart: 'cart_l2',
    claw: 'claw_machine',
    targets: 'targets_post',
  };
  startMini(g, id, null, hosts[id]);
}

export function visitState(id: Visit): Game {
  const c = app.content;
  const christmas = visit === id ? app.christmas : visitSeason(id);
  const winter = visit === id ? xmasNow() : christmas === 'on';
  const bridge = id === 'bridge';
  const festival = id === 'square';
  const forest = id === 'forest';
  const fishing = id === 'fishing';
  const build = id === 'build';
  const train = id === 'train';
  const mine = id === 'mine',
    cavern = id === 'cavern',
    hall = id === 'hall',
    falls = id === 'falls',
    playground = id === 'playground';
  const island = c.areas.island!;
  const at = bridge
    ? island.sites.find((s) => s.id === 'north_bridge')!.at
    : island.places[festival ? 'great_tree' : 'cottage_door']!;
  const s = newGame(c, { hero: 'ellie', names: app.personal.names, seed: 20261219, xmas: winter }).s;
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
  s.dir = bridge || forest || festival || id === 'home' ? 'up' : fishing ? 'right' : build ? 'left' : 'down';
  s.time = festival ? 599 : forest ? 557 : bridge ? 569 : fishing ? 363 : id === 'home' ? 576 : 52;
  s.opts.christmas = christmas;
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
    s.flags.postgame = 1;
  }
  if (bridge) {
    s.shards = 2;
    s.flags.plan_north = 1;
    s.quests.ch3 = { step: 1, n: 0 };
  }
  if (mine || cavern || falls) {
    s.area = mine ? 'mine1' : cavern ? 'mine3' : 'island';
    s.x = mine ? 5.41 : cavern ? 20.51 : 107.54;
    s.y = mine ? 4.31 : cavern ? 15.37 : 11.19;
    s.dir = mine ? 'right' : 'up';
    s.time = 421;
    if (!cavern) s.shards = 5;
    s.flags.site_north_bridge = 1;
    s.flags.plan_north = 1;
    if (falls) {
      s.tracked = 'j_cave';
      s.quests.j_cave = { step: 0, n: 0 };
    } else {
      s.tracked = 'ch6';
      s.quests.ch6 = { step: cavern ? 22 : 5, n: 0 };
      if (cavern) s.flags.cart_done = 1;
    }
  }
  if (hall) {
    s.area = 'hall';
    s.x = 13.5;
    s.y = 14.64;
    s.dir = 'up';
    s.time = 418;
    s.tracked = 'ch7';
    s.flags.jockey_beaten = 1;
    s.flags.cart_done = 1;
    s.flags.hall_open = 1;
    for (let i = 1; i <= 6; i++) s.flags['socket_' + i] = 1;
    s.quests.ch7 = { step: 17, n: 0 };
  }
  if (playground) {
    s.x = 24.5;
    s.y = 66.48;
    s.time = 288;
    s.dir = 'up';
  }
  const outing = outings.find((k) => k === id);
  if (outing) arrive(s, outing);
  // Boot makes early story chapters available. Leave them in the quest
  // list without putting Market Day or a post reminder over a short visit.
  const focus = s.tracked;
  if (!bridge && id !== 'home') s.counts.post_toldf = 1;
  const g = boot(c, s, app.personal.names);
  if (outing) supplies(g, outing);
  if (!focus) s.tracked = null;
  if (bridge) {
    const site = island.sites.find((b) => b.id === 'north_bridge')!;
    for (const [item, qty] of Object.entries(site.needs)) give(g, item, qty, true);
    give(g, 'bridge_plan', 1, true);
    give(g, 'wood_axe', 1, true);
    give(g, 'wood_sword', 1, true);
    wear(g, 'wood_sword');
  }
  if (cavern || hall) {
    // Enter the arena with the same heart upgrades, flags and region light
    // a player would have earned on the way here.
    for (let shard = 1; shard <= (hall ? 6 : 5); shard++) applyFx(g, { shard });
    if (hall && !g.rt.mobs.some((m) => m.id === 'creeper_king')) spawnAt(g, 'creeper_king', 1, 'king');
    give(g, 'bread', 3, true);
    g.rt.safeT = 3;
  }
  if (cavern || forest || mine || hall) {
    for (const item of [hall ? 'diamond_sword' : 'iron_sword', 'bow', 'iron_helmet', 'leather_armour']) {
      give(g, item, 1, true);
      wear(g, item);
    }
    give(g, 'arrow', 26, true);
    give(g, 'torch', 4, true);
    give(g, 'wood_axe', 1, true);
  }
  if (cavern || mine) {
    give(g, 'iron_pick', 1, true);
    if (cavern && !g.rt.mobs.some((m) => m.id === 'spider_jockey')) spawnAt(g, 'spider_jockey', 1, 'jockey_spawn');
    g.rt.safeT = 3;
  }
  if (forest) {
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
  const game = games.find((k) => k === id);
  if (game) practise(g, game);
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
  try {
    const saved = loadSlot(app.content, 1, app.personal.names, xmasNow());
    const game = saved ?? visitState(visit);
    if (saved && visit === 'square' && game.s.flags.tree_lit) game.s.flags.postgame = 1;
    adopt(game);
    if (saved && practice) practise(game, practice);
    if (!saved) prepareNewSave(1);
    else useSlot(1);
    beginSaveWriter(1);
    scene.registry.set('game', game);
    scene.registry.set('save-session', lease);
    return true;
  } catch (err) {
    releaseSaveSession(lease);
    throw err;
  }
}
