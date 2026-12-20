// A north-up survey with one projected pixel scale along both map axes.
import { studio } from './three-studio.ts';
import sharp from 'sharp';
import type { survey } from './three-survey.ts';
declare const Lens: { survey: typeof survey };
const { png, models, triangles } = await studio('tools/art/three-survey.ts', (page) =>
  page.evaluate(() => Lens.survey()),
);
const result = await sharp(Buffer.from(png, 'base64'))
  .resize(1760)
  .webp({ quality: 88, effort: 6, smartSubsample: true })
  .toFile('src/game/three/textures/chart.webp');
console.log(
  models,
  'models,',
  triangles,
  'triangles,',
  result.width,
  'by',
  result.height,
  Math.ceil(result.size / 1024),
  'KiB',
);
