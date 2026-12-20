// Rebuild the Explore and Mini-games previews without capturing the HUD.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { journeys, outings, games } from '../../src/game/viewMode.ts';
import type * as Camera from './three-photographer.ts';
import { studio } from './three-studio.ts';

declare const Lens: typeof Camera;
const names = [...journeys, ...outings, ...games];
const width = 640,
  height = 360,
  cols = 4;
const folder = 'src/game/three/textures';
const previews = 'test-results/three/postcards';
await mkdir(previews, { recursive: true });
const layers: OverlayOptions[] = [];
await studio('tools/art/three-photographer.ts', async (page) => {
  await page.evaluate(() => Lens.prepare());
  for (const [i, id] of names.entries()) {
    const value = await page.evaluate((id) => Lens.picture(id), id);
    const full = Buffer.from(value, 'base64');
    await writeFile(join(previews, id + '.png'), full);
    const input = await sharp(full).resize(width, height).png().toBuffer();
    layers.push({ input, left: (i % cols) * width, top: Math.floor(i / cols) * height });
    console.log(id, 'photographed');
  }
  await page.evaluate(() => Lens.close());
});
const image = await sharp({
  create: { width: width * cols, height: height * Math.ceil(names.length / cols), channels: 3, background: '#171c27' },
})
  .composite(layers)
  .webp({ quality: 87, effort: 6, smartSubsample: true })
  .toFile(join(folder, 'postcards.webp'));
await writeFile(join(folder, 'postcards.json'), JSON.stringify({ width, height, cols, names }, null, 2) + '\n');
console.log(names.length, 'views', image.width, 'by', image.height, Math.ceil(image.size / 1024), 'KiB');
