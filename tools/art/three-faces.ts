// Rebuild the shared icon sheet when cast designs change.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { build } from 'vite';
import sharp from 'sharp';
import type { shoot } from './three-face-sheet.ts';
declare const Lens: { shoot: typeof shoot };

const index = JSON.parse(await readFile('public/assets/atlas/index.json', 'utf8'));
const names = Object.keys(index.frames.ui)
  .filter((k) => k.startsWith('face_'))
  .sort();
const cols = 10,
  cell = 192;
const built = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  build: {
    lib: { entry: 'tools/art/three-face-sheet.ts', name: 'Lens', formats: ['iife'] },
    write: false,
    target: 'es2022',
  },
});
const bundle = Array.isArray(built) ? built[0] : built;
assert.ok(bundle && 'output' in bundle && bundle.output[0]?.type === 'chunk');
const browser = await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage(),
    errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addScriptTag({ content: bundle.output[0].code });
  const png = await page.evaluate(({ names, cell, cols }) => Lens.shoot(names, cell, cols), { names, cell, cols });
  assert.deepEqual(errors, []);
  const base = 'src/game/three/textures/faces';
  const result = await sharp(Buffer.from(png, 'base64'))
    .webp({ quality: 91, alphaQuality: 96, effort: 5, smartSubsample: true })
    .toFile(base + '.webp');
  await writeFile(base + '.json', JSON.stringify({ cell, cols, names }, null, 2) + '\n');
  console.log(names.length, 'portraits,', result.width, 'by', result.height, Math.ceil(result.size / 1024), 'KiB');
} finally {
  await browser.close();
}
