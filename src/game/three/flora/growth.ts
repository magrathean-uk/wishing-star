import { Color, Vector3 } from 'three';
import { hash2 } from '../../../core/cond.ts';

export interface Growth {
  variant: number;
  angle: number;
  size: Vector3;
  tint: Color;
}

// Share the actual geometry between plants. Vary the specimen, including
// proportions within each shape, from its roots, never the draw order or time.
const canopy = new Set(['oak', 'dark_oak', 'gum_tree', 'mallee', 'birch', 'pine', 'palm', 'poinciana']);
const orchard = new Set(['apple_tree', 'orange_tree', 'banana_tree']);
const low = new Set([
  'bush',
  'fern',
  'grass_tuft',
  'reeds',
  'lily',
  'thorn_bush',
  'mushroom',
  'flower_white',
  'flower_pink',
  'flower_blue',
  'flower_red',
  'flower_yellow',
  'lone_flower',
]);

// Multipliers in linear light. New growth is yellow-green, shaded leaves
// are a cooler blue-green. A grove shares a little of the same colour.
const tones = [
  [0.65, 0.9, 1.38],
  [0.78, 1.08, 1.25],
  [0.86, 0.86, 0.82],
  [1.04, 1.05, 0.94],
  [1.37, 1.16, 0.75],
  [1.85, 1.22, 0.61],
  [2.26, 0.99, 0.59],
] as const;

export function growthAt(type: string, x: number, z: number, winter: boolean): Growth | undefined {
  const tall = canopy.has(type),
    fruit = orchard.has(type),
    hedge = type === 'hedge',
    block = type === 'block_oak';
  if (!tall && !fruit && !hedge && !block && !low.has(type)) return;
  const variants = hedge ? 3 : fruit ? 3 : 5;
  const variant = Math.floor(hash2(x, z, 14) * variants);
  const turn = hash2(z, x, 71);
  const angle = hedge ? 0 : block ? Math.floor(turn * 4) * Math.PI * 0.5 : turn * Math.PI * 2;
  const age = hash2(x + 9.75, z * 2, 7);
  const build = hash2(z * 3, x - 2.7, 154);
  const skew = hash2(x * 5, z, 77) - 0.5;
  let height: number;
  let width: number;
  let asymmetry: number;
  if (hedge) {
    // Clipped hedgerows must still meet at tile boundaries.
    width = 1;
    height = 0.94 + 0.13 * age;
    asymmetry = 0;
  } else if (tall) {
    // Leave breaks between dense stands, with a few saplings. The base
    // stays centred on the corresponding tree in the collision map.
    height = 0.72 + 0.405 * age;
    width = 0.61 + 0.25 * age + 0.23 * build;
    asymmetry = skew * 0.31;
  } else if (fruit || block) {
    height = 0.9 + 0.16 * age;
    width = 0.85 + 0.17 * build;
    asymmetry = block ? 0 : 0.14 * skew;
  } else {
    height = 0.72 + 0.47 * age;
    width = 0.76 + 0.34 * build;
    asymmetry = skew * 0.36;
  }
  const patch = Math.sin(x * 0.38 + Math.cos(z * 0.41) * 1.2) * Math.cos(z * 0.27);
  const hue = hash2(z - 3.25, x * 2.4, 225);
  const tone = tones[Math.max(0, Math.min(tones.length - 1, Math.floor(0.18 + 6.05 * hue + 1.14 * patch)))]!;
  // Preserve bright snow and the colour that identifies ripe fruit and flowers.
  const strength = (winter ? 0.34 : 1) * (fruit || block || type.includes('flower') ? 0.25 : hedge ? 0.36 : 1);
  const light = 1 + strength * (0.18 * (build - 0.5) + 0.09 * patch);
  return {
    angle,
    variant,
    size: new Vector3(width * (1 + asymmetry), height, width * (1 - asymmetry)),
    tint: new Color().setRGB(
      light * (1 + strength * (tone[0] - 1)),
      light * (1 + strength * (tone[1] - 1)),
      light * (1 + strength * (tone[2] - 1)),
    ),
  };
}
