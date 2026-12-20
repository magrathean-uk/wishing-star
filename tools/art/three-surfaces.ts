// Small, embedded copies keep land and vegetation readable while the
// original atlases download, including on a connection that drops out.
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const textures = 'src/game/three/textures';
const ground = 'art/src/ground';
const out = textures + '/small';
await mkdir(out, { recursive: true });
const sources: [string, string, number][] = [
  ['blockgrass', ground, 96],
  ['blockgrass_snow', ground, 96],
  ['darkgrass', ground, 96],
  ['wilds', textures, 192],
  ['ground', textures, 256],
  ['materials', textures, 256],
  ['foliage', textures, 384],
  ['hedge', textures, 192],
];
for (const [name, dir, side] of sources) {
  const file = dir + '/' + name + (dir === ground ? '.png' : '.webp');
  await sharp(file)
    .resize({ width: side, withoutEnlargement: true })
    .webp({ quality: 68, alphaQuality: 72, effort: 6 })
    .toFile(out + '/' + name + '.webp');
}
