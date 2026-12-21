// Rebuild the shared icon sheet when cast designs change.
import { studio } from './three-studio.ts';
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import type { shoot } from './three-face-sheet.ts';
declare const Lens: { shoot: typeof shoot };

const index = JSON.parse(await readFile('public/assets/atlas/index.json', 'utf8'));
const names = Object.keys(index.frames.ui)
  .filter((k) => k.startsWith('face_'))
  .sort();
const cols = 10,
  cell = 192;
const png = await studio('tools/art/three-face-sheet.ts', (page) =>
  page.evaluate(({ names, cell, cols }) => Lens.shoot(names, cell, cols), { names, cell, cols }),
);
const base = 'src/game/three/textures/faces';
const result = await sharp(Buffer.from(png, 'base64'))
  .webp({ quality: 91, alphaQuality: 96, effort: 5, smartSubsample: true })
  .toFile(base + '.webp');
await writeFile(base + '.json', JSON.stringify({ cell, cols, names }, null, 2) + '\n');
console.log(names.length, 'portraits,', result.width, 'by', result.height, Math.ceil(result.size / 1024), 'KiB');
