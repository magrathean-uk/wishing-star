// Prepare a 2x atlas source from the shipped trees and the existing object drawings.
// Run at low priority with WS_ESR set to the local Real-ESRGAN directory:
//   node tools/art/retina-props.ts <empty output directory>
// Then pack with tools/art/packHd.ts using that source and a separate output directory.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { frames1x, hdNever } from './packHd.ts';

const root = resolve(import.meta.dirname, '../..');
const restoreOnly = process.argv.includes('--restore-only');
const model = process.env.WS_ESR;
if (!restoreOnly && (!model || !existsSync(join(model, 'realesrgan-ncnn-vulkan'))))
  throw new Error('Set WS_ESR to the local model directory');
if (!process.argv[2]) throw new Error('Give an empty output directory for the atlas source');
const output = resolve(process.argv[2]);
if (existsSync(output) && readdirSync(output).length) throw new Error(`Output directory is not empty: ${output}`);
mkdirSync(output, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'wishing-star-retina-props-'));
const source = join(work, 'source');
const reconstructed = join(work, 'reconstructed');
mkdirSync(source);
mkdirSync(reconstructed);

const atlas = join(root, 'public/assets/atlas');
const oldHd = join(root, 'public/assets/hd');
const originals = join(root, 'art/src/objects');
const frames = frames1x(atlas);
const index = JSON.parse(readFileSync(join(oldHd, 'index.json'), 'utf8')) as {
  k: number;
  pages: Record<
    string,
    { img: string; optional?: boolean; frames: Record<string, [number, number, number, number]> }[]
  >;
};
if (index.k !== 2) throw new Error('The existing HD atlas must use 2x source pixels');
const keep = new Set<string>();
// The world draws these from its already dense painted-building files.
const paintedBuildings = new Set(['cottage', 'cottage_snow', 'workshop', 'workshop_snow', 'stall', 'stall_snow']);
const choose =
  /^(?:cafe(?:_seat|_counter|_table)?|apple_crate|heeler_plant|cactus_pot|iron_rock|coal_rock|crystal|stalagmite|rock|plot_fence(?:_h|_v|_gl|_gr|_r|_rb|_rc|_rk|_rt|_vc|_vt)?|hedge|garden_bench|swing_set|sandbox|seesaw|trampoline|barrel|fence|chest|bed_fixed)(?:_v[0-9]+)?(?:_snow)?$/;

try {
  // Restore each existing dense cut at its original canvas offset before repacking.
  for (const pages of Object.values(index.pages)) {
    for (const page of pages) {
      if (page.optional) continue;
      for (const [name, [x, y, w, h]] of Object.entries(page.frames)) {
        if (paintedBuildings.has(name)) continue;
        const frame = frames.get(name);
        if (!frame || frame.w !== w || frame.h !== h)
          throw new Error(`${name}: existing frame does not match its atlas`);
        const cut = await sharp(join(oldHd, page.img))
          .extract({ left: x * 2, top: y * 2, width: w * 2, height: h * 2 })
          .ensureAlpha()
          .raw()
          .toBuffer();
        const width = frame.srcW * 2;
        const height = frame.srcH * 2;
        const canvas = Buffer.alloc(width * height * 4);
        for (let row = 0; row < h * 2; row++) {
          const from = row * w * 2 * 4;
          const to = ((frame.sy * 2 + row) * width + frame.sx * 2) * 4;
          cut.copy(canvas, to, from, from + w * 2 * 4);
        }
        await sharp(canvas, { raw: { width, height, channels: 4 } })
          .png()
          .toFile(join(output, `${name}.png`));
        keep.add(name);
      }
    }
  }

  const names = readdirSync(originals)
    .filter((file) => file.endsWith('.png'))
    .map((file) => file.slice(0, -4))
    .filter((name) => !restoreOnly && choose.test(name) && frames.has(name) && !keep.has(name) && !hdNever(name))
    .sort();
  for (const name of names) {
    const frame = frames.get(name)!;
    const meta = await sharp(join(originals, `${name}.png`)).metadata();
    if (meta.width !== frame.srcW || meta.height !== frame.srcH) throw new Error(`${name}: source canvas changed`);
    // ESR sees opaque RGB. Alpha is restored exactly from the original canvas below.
    await sharp(join(originals, `${name}.png`))
      .flatten({ background: '#888888' })
      .png()
      .toFile(join(source, `${name}.png`));
  }
  if (names.length)
    execFileSync(
      join(model!, 'realesrgan-ncnn-vulkan'),
      [
        '-i',
        source,
        '-o',
        reconstructed,
        '-n',
        'realesr-animevideov3-x2',
        '-s',
        '2',
        '-m',
        join(model!, 'models'),
        '-f',
        'png',
        '-t',
        '160',
        '-j',
        '1:1:1',
      ],
      { stdio: 'inherit' },
    );
  for (const name of names) {
    const frame = frames.get(name)!;
    const width = frame.srcW * 2;
    const height = frame.srcH * 2;
    const original = await sharp(join(originals, `${name}.png`))
      .ensureAlpha()
      .resize(width, height)
      .raw()
      .toBuffer();
    const alpha = await sharp(join(originals, `${name}.png`))
      .ensureAlpha()
      .extractChannel('alpha')
      .resize(width, height, { kernel: 'nearest' })
      .raw()
      .toBuffer();
    const enhanced = await sharp(join(reconstructed, `${name}.png`))
      .removeAlpha()
      .raw()
      .toBuffer();
    if (enhanced.length !== width * height * 3) throw new Error(`${name}: reconstruction has wrong dimensions`);
    // Preserve the original alpha and blend the source colour and texture back into the reconstructed pixels.
    for (let p = 0; p < width * height; p++) {
      for (let channel = 0; channel < 3; channel++) {
        const i = p * 4 + channel;
        original[i] = Math.round(original[i]! * 0.45 + enhanced[p * 3 + channel]! * 0.55);
      }
      original[p * 4 + 3] = alpha[p]!;
    }
    await sharp(original, { raw: { width, height, channels: 4 } })
      .png()
      .toFile(join(output, `${name}.png`));
  }
  console.log(`Prepared ${keep.size} unchanged dense cuts and ${names.length} reconstructed object drawings`);
  console.log(names.join(', '));
} finally {
  rmSync(work, { recursive: true, force: true });
}
