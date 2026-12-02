// Reconstruct the four original backdrop masters with the local Real-ESRGAN model and prepare their 4K files.
// WS_ESR names the installed model directory; WS_ART_BACKDROPS names the preserved masters.
// Run at low priority. The reconstructed files add detail inferred by the model.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const model = process.env.WS_ESR;
const masters = process.env.WS_ART_BACKDROPS;
if (!model || !masters) throw new Error('Set WS_ESR and WS_ART_BACKDROPS to the local model and original masters');
const output = resolve(process.argv[2] ?? 'public/assets/backdrops');
const scratch = mkdtempSync(join(tmpdir(), 'wishing-star-backdrops-'));
const width = 3840;
const height = 2160;
const placement = { fit: 'fill', kernel: 'lanczos3' } as const;
mkdirSync(output, { recursive: true });
try {
  for (const name of ['bd_title', 'bd_party', 'bd_creep', 'bd_boom']) {
    const source = join(masters, `${name}.png`);
    const image = join(scratch, `${name}.png`);
    execFileSync(
      join(model, 'realesrgan-ncnn-vulkan'),
      [
        '-i',
        source,
        '-o',
        image,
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
    const [enhanced, original] = await Promise.all(
      [image, source].map((file) => sharp(file).resize(width, height, placement).removeAlpha().raw().toBuffer()),
    );
    if (!enhanced || !original || enhanced.length !== original.length || enhanced.length !== width * height * 3)
      throw new Error(`${name}: expected two equally sized RGB backdrops`);
    // The original contributes colour variation and the soft transition around the painted lights.
    for (let i = 0; i < enhanced.length; i++) enhanced[i] = Math.round((4 * enhanced[i]! + original[i]!) / 5);
    await sharp(enhanced, { raw: { width, height, channels: 3 } })
      .webp({ quality: 92, effort: 5, smartSubsample: true })
      .toFile(join(output, `${name}.webp`));
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
