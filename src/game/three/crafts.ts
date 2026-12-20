// Bespoke hand-made models for the village's crafts, workshops and little finds.
// Each id has its own maker; unknown ids return null so the caller can fall back.
import { Box3, type Group } from 'three';
import { make as green } from './crafts/green.ts';
import { make as bakery } from './crafts/bakery.ts';
import { make as den } from './crafts/den.ts';
import { make as finds } from './crafts/finds.ts';
import { make as farm } from './crafts/farm.ts';
import { make as light } from './crafts/light.ts';
import { make as mason } from './crafts/mason.ts';
import { make as nook } from './crafts/nook.ts';
import { Craft, finish, type Maker } from './crafts/kit.ts';

const box = new Box3();
const makers: Record<string, Maker> = { ...green, ...nook, ...den, ...light, ...bakery, ...farm, ...mason, ...finds };

export function makeCrafts(type: string, w: number, h: number, variant: number, winter: boolean): Group | null {
  if (!Object.hasOwn(makers, type)) return null;
  const m = new Craft();
  makers[type]!(m, { w, h, variant: Math.abs(Math.floor(variant || 0)), winter });
  const g = finish(m);
  // Settle anything that sank a hair below the floor (lamp_window is centred on its own origin instead).
  if (type !== 'lamp_window') {
    box.setFromObject(g);
    if (box.min.y < 0 && box.min.y > -0.05) g.position.y = -box.min.y;
  }
  return g;
}

/** Every id this module can build. */
export const craftIds: readonly string[] = Object.keys(makers);
