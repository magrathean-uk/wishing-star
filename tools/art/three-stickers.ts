import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { studio } from './three-studio.ts';
import type { shoot } from './three-sticker-sheet.ts';

declare const Lens: { shoot: typeof shoot };
const sheets = await studio('tools/art/three-sticker-sheet.ts', (page) => page.evaluate(() => Lens.shoot()));
for (const [key, { png, ...meta }] of Object.entries(sheets)) {
  const file = 'src/game/three/textures/' + key;
  const result = await sharp(Buffer.from(png, 'base64'))
    .webp({ quality: 93, alphaQuality: 98, effort: 5, smartSubsample: true })
    .toFile(file + '.webp');
  await writeFile(file + '.json', JSON.stringify(meta, null, 2) + '\n');
  console.log(meta.names.length, key, result.width, result.height, Math.round(result.size / 1024), 'KiB');
}
