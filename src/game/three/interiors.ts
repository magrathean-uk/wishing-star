// Bespoke furniture for the walk-in houses. Each assigned id has its own hand-built model; unknown ids give null so the
// caller can fall through to its other makers. Models are centred on their footprint, stand on y=0 and face +Z.
import type * as T from 'three';
import {
  heelerBalloon,
  heelerCouch,
  heelerKitchen,
  heelerPlant,
  heelerPlaymat,
  heelerToybox,
} from './interiors/heeler.ts';
import { peppaBooks, peppaBoots, peppaDresser, peppaLamp, peppaSofa, peppaTable } from './interiors/peppa.ts';
import { bingArmchair, bingBeanbag, bingCraft, bingShelf, bingSnack, bingSunflower } from './interiors/bing.ts';
import { shopPlanks, shopSawhorse, shopShelves, shopStool, shopToolboard, shopToolbox } from './interiors/shop.ts';
import { appleCrate, cafeCakes, cafeCounter, cafeSeat } from './interiors/cafe.ts';
import { blockBed, blockBookshelf, blockCraft, blockFlowerpot } from './interiors/village.ts';
import { dollBed, dollCatbed, dollCraft, dollSofa, dollTeddy, dollVase, tinyStair } from './interiors/doll.ts';
import { pigeonHoles, postBag, postCounter, postNotices, postParcel } from './interiors/post.ts';
import { blackboard, coatPegs, schoolDesk, teacherDesk } from './interiors/school.ts';
import { bounds, Kit, type Maker, trim } from './interiors/kit.ts';

/** Triangle ceilings. Anything not listed is an ordinary prop; the rest are the hand-finished showpieces. */
const BUDGET: Record<string, number> = {
  cafe_counter: 6000,
  heeler_kitchen: 4600,
  bing_shelf: 4000,
  bing_craft: 3600,
  cafe_cakes: 3600,
  doll_bed: 3600,
  peppa_dresser: 3200,
  heeler_couch: 2800,
  cafe_seat: 3600,
  peppa_table: 3000,
  pigeon_holes: 3000,
  post_counter: 3000,
  post_notices: 2800,
  shop_toolboard: 2800,
};
const ORDINARY = 2400;

const makers: Record<string, Maker> = {
  heeler_couch: heelerCouch,
  heeler_kitchen: heelerKitchen,
  heeler_toybox: heelerToybox,
  heeler_playmat: heelerPlaymat,
  heeler_plant: heelerPlant,
  heeler_balloon: heelerBalloon,
  peppa_sofa: peppaSofa,
  peppa_dresser: peppaDresser,
  peppa_table: peppaTable,
  peppa_boots: peppaBoots,
  peppa_books: peppaBooks,
  peppa_lamp: peppaLamp,
  bing_craft: bingCraft,
  bing_armchair: bingArmchair,
  bing_beanbag: bingBeanbag,
  bing_shelf: bingShelf,
  bing_snack: bingSnack,
  bing_sunflower: bingSunflower,
  shop_toolboard: shopToolboard,
  shop_sawhorse: shopSawhorse,
  shop_shelves: shopShelves,
  shop_stool: shopStool,
  shop_planks: shopPlanks,
  shop_toolbox: shopToolbox,
  block_bookshelf: blockBookshelf,
  block_craft: blockCraft,
  block_bed: blockBed,
  block_flowerpot: blockFlowerpot,
  cafe_counter: cafeCounter,
  cafe_cakes: cafeCakes,
  apple_crate: appleCrate,
  cafe_seat: cafeSeat,
  doll_bed: dollBed,
  doll_teddy: dollTeddy,
  doll_craft: dollCraft,
  doll_sofa: dollSofa,
  tiny_stair: tinyStair,
  doll_vase: dollVase,
  doll_catbed: dollCatbed,
  pigeon_holes: pigeonHoles,
  post_parcel: postParcel,
  post_bag: postBag,
  post_counter: postCounter,
  post_notices: postNotices,
  blackboard,
  school_desk: schoolDesk,
  coat_pegs: coatPegs,
  teacher_desk: teacherDesk,
};

export function makeInteriors(type: string, w: number, h: number, variant: number, winter: boolean): T.Group | null {
  if (!Object.hasOwn(makers, type)) return null;
  const kit = new Kit();
  kit.name = type;
  const fw = Math.max(1, w),
    fh = Math.max(1, h);
  makers[type]!(kit, fw, fh, Math.abs(Math.floor(variant || 0)), winter);
  trim(kit, BUDGET[type] ?? ORDINARY);
  // Safety net: nothing may spill out of its footprint, or the hero cannot walk past it. Only ever shrinks a hair.
  const box = bounds(kit);
  const fit = Math.min(
    1,
    (fw / 2 - 0.015) / Math.max(-box.min.x, box.max.x, 0.01),
    (fh / 2 - 0.015) / Math.max(-box.min.z, box.max.z, 0.01),
  );
  if (fit < 1) kit.scale.setScalar(Math.max(0.85, fit));
  kit.userData.fit = fit;
  return kit;
}
