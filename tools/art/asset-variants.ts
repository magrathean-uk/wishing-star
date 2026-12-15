// Re-encode the opening ground cohort with verified alpha and content-addressed AVIF paths.
// Run under the heavy build gate: node tools/art/asset-variants.ts <report-directory>
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const reportDirectory = process.argv[2];
if (!reportDirectory) throw new Error('Supply a report directory outside the checkout');
const root = resolve(import.meta.dirname, '../..');
const report = resolve(reportDirectory);
if (report === root || report.startsWith(root + '/'))
  throw new Error('The report directory must be outside the checkout');
const output = join(root, 'public/assets/immutable');
const manifestPath = join(root, 'public/assets/variants/index.json');
await mkdir(report, { recursive: true });
await mkdir(output, { recursive: true });

const sources = [
  ...['0_0', '0_1', '1_0', '1_1'].map((name) => `ground/cottage/n/${name}.webp`),
  ...['n', 's'].flatMap((season) =>
    [8, 9, 10].flatMap((x) => [8, 9, 10].map((y) => `ground/island/${season}/${x}_${y}.webp`)),
  ),
];

interface Quality {
  width: number;
  height: number;
  compositeRmse: number;
  borderRmse: number;
  edgeRmse: number;
  alphaMax: number;
  alphaEdgePixels: number;
}
async function quality(reference: Buffer, encoded: Buffer): Promise<Quality> {
  const source = await sharp(reference).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const target = await sharp(encoded).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = source.info;
  if (width !== target.info.width || height !== target.info.height) throw new Error('Image dimensions changed');
  let full = 0;
  let edge = 0;
  let border = 0;
  let borderPixels = 0;
  let edgePixels = 0;
  let alphaMax = 0;
  for (let i = 0; i < width * height; i++) {
    const off = i * 4;
    const alpha = source.data[off + 3]!;
    const candidateAlpha = target.data[off + 3]!;
    const translucent = alpha > 0 && alpha < 255;
    const x = i % width;
    const y = Math.floor(i / width);
    const atBorder = x < 4 || y < 4 || x >= width - 4 || y >= height - 4;
    if (translucent) edgePixels++;
    if (atBorder) borderPixels++;
    alphaMax = Math.max(alphaMax, Math.abs(alpha - candidateAlpha));
    for (let c = 0; c < 3; c++) {
      for (const background of [0, 255]) {
        const original = (source.data[off + c]! * alpha + background * (255 - alpha)) / 255;
        const changed = (target.data[off + c]! * candidateAlpha + background * (255 - candidateAlpha)) / 255;
        const delta = (original - changed) ** 2;
        full += delta;
        if (translucent) edge += delta;
        if (atBorder) border += delta;
      }
    }
  }
  return {
    width,
    height,
    compositeRmse: Math.sqrt(full / (width * height * 6)),
    borderRmse: Math.sqrt(border / (borderPixels * 6)),
    edgeRmse: edgePixels ? Math.sqrt(edge / (edgePixels * 6)) : 0,
    alphaMax,
    alphaEdgePixels: edgePixels,
  };
}

// Only include names that pass repeated Dell transfer-plus-decode timing at 20 Mbit/s.
const dellApproved = new Set<string>();
const variants: Record<string, string> = {};
const measurements = [];
for (const path of sources) {
  const source = await readFile(join(root, 'public/assets', path));
  const encoded = await sharp(source).avif({ quality: 60, effort: 4 }).toBuffer();
  const measurement = await quality(source, encoded);
  // Border error bounds the change in the join even when the neighbouring tile stays WebP.
  const accepted =
    measurement.width === 512 &&
    measurement.height === 512 &&
    encoded.length <= source.length * 0.8 &&
    measurement.compositeRmse <= 2.5 &&
    measurement.borderRmse <= 2.5 &&
    measurement.edgeRmse <= 1.4 &&
    measurement.alphaMax === 0 &&
    dellApproved.has(path);
  const digest = createHash('sha256').update(encoded).digest('hex');
  if (accepted) {
    await writeFile(join(output, `${digest}.avif`), encoded);
    variants[path] = `immutable/${digest}.avif`;
  }
  measurements.push({ path, originalBytes: source.length, avifBytes: encoded.length, accepted, ...measurement });
}
await mkdir(join(root, 'public/assets/variants'), { recursive: true });
await writeFile(manifestPath, JSON.stringify({ variants }, null, 2) + '\n');
await writeFile(join(report, 'measurements.json'), JSON.stringify(measurements, null, 2) + '\n');
console.log(`Selected ${Object.keys(variants).length} of ${sources.length} ground tiles`);
