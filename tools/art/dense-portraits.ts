// Encodes the 2x dialogue portraits in public/assets/portraits/dense as lossy WebP: quality 94, with exact transparency.
// The pages of tools/art/retina-talk.ts are enlarged copies of lossy pictures, so a lossless file only keeps the noise.
// Reads: a folder of lossless pages (<page>.webp). Writes: public/assets/portraits/dense/<page>.webp.
// Each page is checked before it is written: the same size, the same transparency, and at least 38 dB on what shows.
// Lossy pages are refused as a source, because a second pass would lose a little more each time. The lossless pages
// are in the folder "lossless" of the scratch directory after a run of retina-talk.ts, or in the Git history: the
// commit before this script holds the pages it was first run on.
// Usage: node tools/art/dense-portraits.ts <folder of lossless pages>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const LEAST_DB = 38;

/** A WebP file whose picture is stored without loss (its bitstream chunk is VP8L). */
export function isLossless(file: Buffer): boolean {
  if (file.toString('latin1', 0, 4) !== 'RIFF' || file.toString('latin1', 8, 12) !== 'WEBP') return false;
  for (let at = 12; at + 8 <= file.length; ) {
    const kind = file.toString('latin1', at, at + 4);
    if (kind === 'VP8L') return true;
    if (kind === 'VP8 ') return false;
    const size = file.readUInt32LE(at + 4);
    at += 8 + size + (size % 2);
  }
  return false;
}

export interface Encoded {
  file: Buffer;
  /** peak signal to noise over the pixels that show, weighted by how much they show */
  db: number;
}

export async function encodeDense(lossless: Buffer): Promise<Encoded> {
  const { data, info } = await sharp(lossless).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // `exact` keeps the colour under clear pixels, which the graphics card blends into the edge of a figure.
  const file = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .webp({ quality: 94, alphaQuality: 100, smartSubsample: true, exact: true, effort: 5 })
    .toBuffer();
  const back = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (back.info.width !== info.width || back.info.height !== info.height) throw new Error('the size changed');
  let sum = 0;
  let shown = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]!;
    if (back.data[i + 3] !== alpha) throw new Error('the transparency changed');
    if (!alpha) continue;
    const k = alpha / 255;
    for (let c = 0; c < 3; c++) sum += ((back.data[i + c]! - data[i + c]!) * k) ** 2;
    shown += 3;
  }
  const db = sum ? 10 * Math.log10(255 ** 2 / (sum / shown)) : Number.POSITIVE_INFINITY;
  if (db < LEAST_DB) throw new Error(`only ${db.toFixed(1)} dB, needs ${LEAST_DB}`);
  return { file, db };
}

if (import.meta.main) {
  const source = process.argv[2] ? resolve(process.argv[2]) : '';
  if (!source) throw new Error('Give the folder with the lossless pages');
  const out = resolve(import.meta.dirname, '../../public/assets/portraits/dense');
  const { pages } = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')) as { pages: Record<string, unknown> };
  const names = readdirSync(source)
    .filter((f) => f.endsWith('.webp'))
    .map((f) => f.slice(0, -5))
    .sort();
  if (!names.length) throw new Error(`No pages in ${source}`);
  // First all checks, then all writes: a bad page leaves the folder as it was.
  const done: { name: string; file: Buffer }[] = [];
  let before = 0;
  let least = Number.POSITIVE_INFINITY;
  for (const name of names) {
    if (!pages[name]) throw new Error(`${name} is not in the index of the dense portraits`);
    const lossless = readFileSync(join(source, `${name}.webp`));
    if (!isLossless(lossless)) throw new Error(`${name} is not lossless`);
    const { file, db } = await encodeDense(lossless).catch((err: Error) => {
      throw new Error(`${name}: ${err.message}`);
    });
    before += lossless.length;
    least = Math.min(least, db);
    done.push({ name, file });
  }
  for (const { name, file } of done) writeFileSync(join(out, `${name}.webp`), file);
  const after = done.reduce((n, p) => n + p.file.length, 0);
  console.log(
    `${done.length} pages: ${(before / 1e6).toFixed(1)} MB to ${(after / 1e6).toFixed(1)} MB, at least ${least.toFixed(1)} dB`,
  );
}
