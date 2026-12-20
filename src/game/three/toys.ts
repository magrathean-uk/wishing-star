// Bespoke toy, playground and play-furniture models. One explicit builder per id; unknown ids return null.
import * as T from 'three';
import * as camp from './toys/camp.ts';
import type { Kit } from './toys/kit.ts';
import * as play from './toys/play.ts';
import * as soft from './toys/soft.ts';
import * as things from './toys/things.ts';

type Build = (w: number, h: number, v: number, winter: boolean) => Kit;

const builders: Record<string, Build> = {
  picnic_blanket: (w, h, _v, wi) => camp.picnicBlanket(w, h, wi),
  toy_track: (_w, _h, v) => camp.toyTrack(v),
  cardboard_fort: (_w, _h, v, wi) => camp.cardboardFort(wi, v),
  alphabet_blocks: (_w, _h, _v, wi) => things.alphabetBlocks(wi),
  toy_train: (_w, _h, v) => things.toyTrain(v),
  rocket_slide: (_w, _h, _v, wi) => play.rocketSlide(wi),
  swing_set: (_w, _h, v, wi) => play.swingSet(wi, v),
  slide: (_w, _h, v, wi) => play.slide(wi, v),
  sandbox: (w, h, v, wi) => play.sandbox(w, h, wi, v),
  seesaw: (_w, _h, v, wi) => play.seesaw(wi, v),
  paddling_pool: (w, h, v, wi) => play.pool(w, h, wi, v),
  kennel: (_w, _h, v, wi) => camp.kennel(wi, v),
  trampoline: (_w, _h, v, wi) => play.trampoline(wi, v),
  den: (_w, _h, v, wi) => camp.den(wi, v),
  blanket_fort: (_w, _h, v, wi) => camp.blanketFort(wi, v),
  slinky_bridge: () => camp.slinkyBridge(),
  claw_machine: (_w, _h, v) => camp.clawMachine(v),
  long_dog: () => soft.longDog(),
  joey: () => soft.joey(),
  dino_red: () => soft.dinoRed(),
  dino_green: () => soft.dinoGreen(),
  dino_yellow: () => soft.dinoYellow(),
  dino_blue: () => soft.dinoBlue(),
  dino_purple: () => soft.dinoPurple(),
  swing: (_w, _h, v, wi) => play.gardenSwing(wi, v),
  sandpit: (w, h, v, wi) => play.sandbox(w, h, wi, v),
  pool: (w, h, v, wi) => play.pool(w, h, wi, v),
  kennel_item: (_w, _h, v, wi) => camp.kennelItem(wi, v),
  koala_statue: (_w, _h, _v, wi) => soft.koalaStatue(wi),
  creeper_plush: () => soft.creeperPlush(),
  toy_block: () => things.toyBlock(),
  toy_robot: (_w, _h, v) => things.toyRobot(v),
  toy_rocket: (_w, _h, v) => things.toyRocket(v),
  alien_plush: () => soft.alienPlush(),
  toy_drum: (_w, _h, v) => things.toyDrum(v),
  toy_boat: (_w, _h, v) => things.toyBoat(v),
  mermaid_fountain: (_w, _h, _v, wi) => camp.mermaidFountain(wi),
  rocket_item: (_w, _h, _v, wi) => things.rocketItem(wi),
};

// One-tile soft toys and small props: shrink to fit the tile if needed, then centre on the footprint.
const oneTile = new Set(
  'long_dog joey dino_red dino_green dino_yellow dino_blue dino_purple creeper_plush alien_plush toy_block toy_robot toy_rocket toy_drum toy_boat rocket_item'.split(
    ' ',
  ),
);
const box = new T.Box3();

function fitTile(kit: Kit, limit: number): T.Group {
  kit.updateMatrixWorld(true);
  box.setFromObject(kit);
  const k = Math.min(1, limit / Math.max(box.max.x - box.min.x, box.max.z - box.min.z));
  kit.scale.setScalar(k);
  kit.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
  const outer = new T.Group();
  outer.add(kit);
  return outer;
}

/** Ids this module builds, for the lead's wiring and tests. */
export const TOY_IDS: readonly string[] = Object.keys(builders);

/** Static resting model facing +z with its origin at the centre of the ground footprint, or null if not ours. */
export function makeToys(type: string, w: number, h: number, variant: number, winter: boolean): T.Group | null {
  if (!Object.hasOwn(builders, type)) return null;
  const kit = builders[type]!(Math.max(1, w), Math.max(1, h), Math.abs(Math.floor(variant || 0)), winter);
  return oneTile.has(type) ? fitTile(kit, type === 'rocket_item' ? 0.98 : 0.92) : kit;
}
