// The second page of Explore. These put the visitor within reach of a real
// interaction. All rewards, projects and conversations use the story rules.
import { give } from '../../core/bag.ts';
import { wear } from '../../core/gear.ts';
import { clearSeen } from '../../core/island.ts';
import { applyFx, refreshQuests } from '../../core/quests.ts';
import { POT_NOON } from '../../core/pots.ts';
import type { Dir, Game, GameState } from '../../core/types.ts';
import type { Outing } from '../viewMode.ts';

interface Stop {
  area?: string;
  x: number;
  y: number;
  dir: Dir;
  time: number;
  shards?: number;
  site?: string;
  quest?: [string, number];
  flags?: string[];
  items?: Record<string, number>;
  wear?: string[];
}

const stops: Record<Outing, Stop> = {
  lighthouse: { area: 'lamp_in', x: 3.5, y: 4.5, dir: 'right', time: 649 },
  greenhouse: {
    area: 'green_in',
    x: 15.5,
    y: 3.5,
    dir: 'up',
    time: POT_NOON - 21,
    items: { sunflower_seed: 3, carrot_seed: 3, wheat_seed: 3 },
  },
  school: { area: 'school_in', x: 7.5, y: 2.5, dir: 'up', time: 138 },
  cafe: { area: 'cafe_in', x: 2.5, y: 3.5, dir: 'up', time: 353 },
  lookout: { area: 'lookout_in', x: 5.5, y: 3.5, dir: 'up', time: 564, items: { dads_map: 1 } },
  workshop: { area: 'workshop_in', x: 2.5, y: 2.5, dir: 'up', time: 303, items: { iron_ingot: 2, stick: 1 } },
  trail: {
    x: 25.5,
    y: 28.5,
    dir: 'left',
    time: 414,
    shards: 3,
    quest: ['ch4', 13],
    flags: ['site_north_bridge', 'plan_north'],
    items: { arrow: 26, bread: 2, torch: 4, gum_leaf: 3 },
    wear: ['stone_axe', 'iron_sword', 'bow', 'leather_armour'],
  },
  crater: {
    x: 151.5,
    y: 97.5,
    dir: 'left',
    time: 522,
    shards: 5,
    items: { torch: 3, bread: 2 },
    wear: ['iron_pick', 'iron_sword', 'iron_helmet'],
  },
  treehouse: {
    x: 24.5,
    y: 21.5,
    dir: 'up',
    time: 556,
    shards: 4,
    site: 'treehouse',
    quest: ['ch4', 19],
    flags: ['treehouse_plan', 'site_north_bridge', 'plan_north'],
    items: { torch: 4 },
  },
  mill: { x: 153.5, y: 58.5, dir: 'up', time: 408, shards: 5, site: 'mill', quest: ['p_mill', 0] },
  treasure: {
    x: 85.5,
    y: 112.5,
    dir: 'right',
    time: 288,
    shards: 4,
    flags: ['dad_key'],
    items: { boat: 1, iron_spade: 1, dads_map: 1 },
  },
  fireworks: {
    x: 140.5,
    y: 107.5,
    dir: 'up',
    time: 641,
    shards: 7,
    quest: ['sq_king_fireworks', 2],
    flags: ['king_friend', 'king_calm', 'site_king_bench'],
    items: { gunpowder: 4 },
  },
};

export function arrive(s: GameState, id: Outing) {
  const stop = stops[id];
  s.area = stop.area ?? 'island';
  s.x = stop.x;
  s.y = stop.y;
  s.dir = stop.dir;
  s.time = stop.time;

  for (const flag of stop.flags ?? []) s.flags[flag] = 1;
  if (stop.quest) {
    const [key, step] = stop.quest;
    s.quests[key] = { step, n: 0 };
    s.tracked = key;
  }
  if (id === 'workshop' && !s.recipes.includes('iron_sword')) s.recipes.unshift('iron_sword');
  if (id === 'cafe') {
    s.emeralds = 18;
    s.hp = s.maxHp - 2;
  }
  // The pots show three stages at once. One is ready to pick. The one
  // beside it is empty and what she plants there grows at noon.
  if (id === 'greenhouse') {
    s.crops.push({ x: -1, y: -1, seed: 'pumpkin_seed', age: 2 }, { x: -3, y: -1, seed: 'cane_seed', age: 1 });
  }
}

export function supplies(g: Game, id: Outing) {
  const stop = stops[id];
  const island = g.c.areas.island!;
  // Bring hearts, pouch and region lights along with the quest progress.
  for (let shard = 1; shard <= (stop.shards ?? 0); shard++) applyFx(g, { shard });
  if (stop.shards) refreshQuests(g);
  if (id === 'fireworks') g.rt.spawnT = 35;
  if (stop.site) {
    const site = island.sites.find((b) => b.id === stop.site)!;
    for (const [key, n] of Object.entries(site.needs)) give(g, key, n, true);
  }
  for (const [key, n] of Object.entries(stop.items ?? {})) give(g, key, n, true);
  for (const item of stop.wear ?? []) {
    give(g, item, 1, true);
    wear(g, item);
  }
  if (id === 'lookout') {
    clearSeen(g, 0, 0, island.w - 1, island.h - 1);
    for (const key of [
      'home',
      'square',
      'bay',
      'lighthouse',
      'waterfall',
      'playground',
      'great_tree',
      'lookout',
      'ford',
    ])
      g.s.places[key] = 1;
  }
}
