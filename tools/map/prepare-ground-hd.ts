// Rebuild the 2x source textures from the preserved original masters. The master-to-square cover crop and
// wrap-blend match tools/art/world.ts ground; these materials do not use its repeats or block averaging.
// BAKE_MASTERS=/path/to/art/masters node tools/map/prepare-ground-hd.ts [output-directory]
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const masters = process.env.BAKE_MASTERS ?? join(root, 'art/masters');
const out = resolve(process.argv[2] ?? join(root, 'art/src/ground-hd'));
const size = 1024;
mkdirSync(out, { recursive: true });
sharp.concurrency(1);
for (const name of ['floor', 'stone', 'rock', 'cliff', 'steps', 'wall_wood', 'wall_stone']) {
  const input = join(masters, 'ground', `${name}.png`);
  const meta = await sharp(input).metadata();
  if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < size)
    throw new Error(`${input} needs at least ${size} pixels on both axes`);
  const source = await sharp(input).removeAlpha().resize(size, size, { fit: 'cover' }).raw().toBuffer();
  const blended = Buffer.alloc(source.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edge = Math.min(x, size - 1 - x, y, size - 1 - y);
      const t = Math.min(1, edge / (size / 4));
      const weight = t * t * (3 - 2 * t);
      const from = (y * size + x) * 3;
      const shifted = (((y + size / 2) % size) * size + ((x + size / 2) % size)) * 3;
      for (let channel = 0; channel < 3; channel++) {
        blended[from + channel] = Math.round(
          source[from + channel]! * weight + source[shifted + channel]! * (1 - weight),
        );
      }
    }
  }
  await sharp(blended, { raw: { width: size, height: size, channels: 3 } })
    .png({ compressionLevel: 9 })
    .toFile(join(out, `${name}.png`));
  console.log(`${name}: 1024 x 1024 from ${input}`);
}

// Match the 1x roomWalls transform before the baker expands the tile to its square sampling texture.
for (const name of ['wall_tower', 'wall_glass', 'wall_bay', 'wall_hill']) {
  const input = join(masters, 'graphics2', `${name}.png`);
  const vista = name === 'wall_bay' || name === 'wall_hill';
  const art = sharp(input).removeAlpha();
  const tile = vista
    ? await art.resize(768, 128, { fit: 'fill' }).png().toBuffer()
    : await (async () => {
        const panel = await art.resize(256, 128, { fit: 'fill' }).png().toBuffer();
        const mirrored = await sharp(panel).flop().png().toBuffer();
        return sharp({ create: { width: 512, height: 128, channels: 3, background: '#ffffff' } })
          .composite([
            { input: panel, left: 0, top: 0 },
            { input: mirrored, left: 256, top: 0 },
          ])
          .png()
          .toBuffer();
      })();
  await sharp(tile)
    .resize(size, size, { fit: 'fill' })
    .png({ compressionLevel: 9 })
    .toFile(join(out, `${name}.png`));
  console.log(`${name}: 1024 x 1024 from ${input}`);
}
