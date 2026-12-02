// Rebuild the high-density water sheets from the existing painted water and original glint master.
// WS_ESR and WS_WATER_GLINT_MASTER name the local reconstruction model and preserved image.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const model = process.env.WS_ESR;
const glints = process.env.WS_WATER_GLINT_MASTER;
if (!model || !glints) throw new Error('Set WS_ESR and WS_WATER_GLINT_MASTER to the local model and original image');
const output = resolve(process.argv[2] ?? 'public/assets/ground');
const scratch = mkdtempSync(join(tmpdir(), 'wishing-star-water-'));
const tile = 512;
const margin = 128;
const scale = 3;
mkdirSync(output, { recursive: true });
try {
  const source = resolve('public/assets/ground/water.webp');
  const image = await sharp(source).png().toBuffer();
  const tiles = [];
  for (let y = -1; y <= 1; y++) {
    for (let x = -1; x <= 1; x++) {
      tiles.push({ input: image, left: (x + 1) * tile, top: (y + 1) * tile });
    }
  }
  const input = join(scratch, 'water.png');
  const reconstructed = join(scratch, 'water-reconstructed.png');
  await sharp({ create: { width: tile * 3, height: tile * 3, channels: 3, background: '#000' } })
    .composite(tiles)
    .extract({ left: tile - margin, top: tile - margin, width: tile + margin * 2, height: tile + margin * 2 })
    .png()
    .toFile(input);
  execFileSync(
    join(model, 'realesrgan-ncnn-vulkan'),
    [
      '-i',
      input,
      '-o',
      reconstructed,
      '-n',
      'realesr-animevideov3-x3',
      '-s',
      '3',
      '-m',
      join(model, 'models'),
      '-f',
      'png',
      '-t',
      '160',
      '-j',
      '1:1:1',
    ],
    { stdio: 'inherit' },
  );
  await sharp(reconstructed)
    .extract({ left: margin * scale, top: margin * scale, width: tile * scale, height: tile * scale })
    .webp({ quality: 92, effort: 5, smartSubsample: true })
    .toFile(join(output, 'water@3.webp'));
  await sharp(glints)
    .resize(tile * scale, tile * scale, { fit: 'fill', kernel: 'lanczos3' })
    .png({ compressionLevel: 9 })
    .toFile(join(output, 'water-glints@3.png'));
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
