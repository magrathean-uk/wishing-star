import type * as THREE from 'three';
import { growBroadleaf } from './flora/broadleaf.ts';
import { makePine } from './flora/conifer.ts';
import { makeGreatTree } from './flora/great.ts';
import { makeBanana, makeBlockOak, makeBurnt, makeFallenGum, makePalm, makeStump, makeThorn } from './flora/exotic.ts';
import { makeFlower, makeFlowerBed, makeLoneFlower, makeSunflower } from './flora/flowers.ts';
import { makeFern, makeGrassTuft, makeLily, makePumpkin } from './flora/greens.ts';
import { makeBush, makeHedge } from './flora/shrubs.ts';
import { makeMushroom, makeReeds, makeWheat } from './flora/small.ts';
import { Kit } from './flora/kit.ts';
import { APPLE, BIRCH, DARK_OAK, GUM, MALLEE, OAK, ORANGE, POINCIANA } from './flora/styles.ts';

const BROAD = {
  oak: OAK,
  dark_oak: DARK_OAK,
  birch: BIRCH,
  gum_tree: GUM,
  mallee: MALLEE,
  apple_tree: APPLE,
  orange_tree: ORANGE,
  poinciana: POINCIANA,
};

const EXOTIC: Record<string, (k: Kit, v: number, w: number, h: number) => void> = {
  palm: makePalm,
  banana_tree: (k, v) => makeBanana(k, v),
  block_oak: makeBlockOak,
  burnt_tree: makeBurnt,
  thorn_bush: makeThorn,
  tree_stump: makeStump,
  bush: (k, v) => makeBush(k, v),
  hedge: makeHedge,
  reeds: (k, v) => makeReeds(k, v),
  fern: (k, v) => makeFern(k, v),
  lily: (k, v) => makeLily(k, v),
  grass_tuft: (k, v) => makeGrassTuft(k, v),
  flower_red: (k, v) => makeFlower(k, 'flower_red', v),
  flower_blue: (k, v) => makeFlower(k, 'flower_blue', v),
  flower_yellow: (k, v) => makeFlower(k, 'flower_yellow', v),
  flower_pink: (k, v) => makeFlower(k, 'flower_pink', v),
  flower_white: (k, v) => makeFlower(k, 'flower_white', v),
  lone_flower: (k, v) => makeLoneFlower(k, v),
  flower_bed: (k, v) => makeFlowerBed(k, v),
  sunflower_wild: (k, v) => makeSunflower(k, v),
  mushroom: (k, v) => makeMushroom(k, v),
  wheat_wild: (k, v) => makeWheat(k, v),
  pumpkin_wild: (k, v) => makePumpkin(k, v),
  fallen_gum: (k, v, w, h) => makeFallenGum(k, v, w, h),
};

export function makePlant(
  type: string,
  w: number,
  h: number,
  variant: number,
  winter: boolean,
  picked = false,
  compact = false,
  constrained = false,
): THREE.Group | null {
  const v = Number.isFinite(variant) ? ((Math.trunc(variant) % 5) + 5) % 5 : 0;
  // Keep the same branches when the star lights up.
  const seed = type === 'great_tree' ? 'great_tree_lit' : type;
  const k = new Kit(`${seed}:${v}`, winter);
  k.constrained = constrained;
  k.solid.compact = compact || constrained;
  if (type === 'pine' || type === 'great_tree' || type === 'great_tree_lit') k.solid.texture = 1;
  else if (type in BROAD || type === 'bush' || type === 'hedge') k.solid.texture = 0;
  const st = (BROAD as Record<string, typeof OAK>)[type];
  if (st) {
    // Build both levels from one silhouette, including winter twigs.
    growBroadleaf(k, picked && st.fruit ? { ...st, fruit: undefined } : st, v);
    return k.group(type);
  }
  if (type === 'pine') {
    makePine(k, v);
    return k.group(type);
  }
  if (type === 'great_tree' || type === 'great_tree_lit') {
    makeGreatTree(k, type === 'great_tree_lit');
    return k.group(type);
  }
  if (type === 'banana_tree' && picked) {
    makeBanana(k, v, true);
    return k.group(type);
  }
  const ex = EXOTIC[type];
  if (ex) {
    ex(k, v, w, h);
    return k.group(type);
  }
  void w;
  void h;
  return null;
}
