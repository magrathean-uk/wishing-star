/** Compare image codecs against an existing source image, including transparent edges.
 * Run with NODE_PATH pointing at the checkout's node_modules if needed:
 * node tools/art/compare-codecs.ts <output-directory> <image> [image ...]
 * The output directory is disposable and must be outside the checkout.
 */
import { createRequire } from 'node:module';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, extname, resolve, sep } from 'node:path';

const require = createRequire(import.meta.url);
const sharp = require('sharp') as typeof import('sharp').default;
const { chromium } = require('@playwright/test') as typeof import('@playwright/test');
const [outputArg, ...sources] = process.argv.slice(2);
if (!outputArg || sources.length === 0) {
  throw new Error('Usage: compare-codecs.ts <output-directory> <image> [image ...]');
}
const output = resolve(outputArg);
await mkdir(output, { recursive: true });
const actualOutput = await realpath(output);
const checkout = await realpath(process.cwd());
if (actualOutput === checkout || actualOutput.startsWith(`${checkout}${sep}`)) {
  throw new Error('Output must be outside the checkout');
}

// Composite RGB over black and white so hidden RGB in transparent pixels does not
// dominate the comparison. Edge metrics count only partially transparent pixels.
async function metrics(source: Buffer, candidate: Buffer) {
  const reference = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const decoded = await sharp(candidate).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (reference.info.width !== decoded.info.width || reference.info.height !== decoded.info.height) {
    throw new Error('Dimensions changed');
  }
  let total = 0;
  let edgeTotal = 0;
  let edgePixels = 0;
  let alphaTotal = 0;
  const pixels = reference.info.width * reference.info.height;
  for (let i = 0; i < reference.data.length; i += 4) {
    const a = reference.data[i + 3] / 255;
    const b = decoded.data[i + 3] / 255;
    const edge = a > 0 && a < 1;
    if (edge) edgePixels++;
    alphaTotal += (reference.data[i + 3] - decoded.data[i + 3]) ** 2;
    for (let channel = 0; channel < 3; channel++) {
      for (const background of [0, 255]) {
        const delta =
          reference.data[i + channel] * a + background * (1 - a) - decoded.data[i + channel] * b - background * (1 - b);
        total += delta * delta;
        if (edge) edgeTotal += delta * delta;
      }
    }
  }
  return {
    width: reference.info.width,
    height: reference.info.height,
    compositeRmse: Math.sqrt(total / (pixels * 6)),
    alphaRmse: Math.sqrt(alphaTotal / pixels),
    edgePixels,
    edgeCompositeRmse: edgePixels ? Math.sqrt(edgeTotal / (edgePixels * 6)) : null,
  };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
try {
  const page = await browser.newPage();
  await page.setContent('<title>TEST codec comparison</title>');
  const results = [];
  for (const [index, path] of sources.entries()) {
    const source = await readFile(path);
    const name = `${index}-${basename(path, extname(path))}`;
    const variants = [
      { name: 'source', bytes: source, mime: `image/${extname(path).slice(1)}` },
      {
        name: 'webp-q85',
        bytes: await sharp(source).webp({ quality: 85, alphaQuality: 100, effort: 5 }).toBuffer(),
        mime: 'image/webp',
      },
      { name: 'avif-q60', bytes: await sharp(source).avif({ quality: 60, effort: 4 }).toBuffer(), mime: 'image/avif' },
      { name: 'avif-q75', bytes: await sharp(source).avif({ quality: 75, effort: 4 }).toBuffer(), mime: 'image/avif' },
    ];
    for (const variant of variants) {
      const filename = `${name}-${variant.name}.${variant.mime.split('/')[1]}`;
      await writeFile(resolve(actualOutput, filename), variant.bytes);
      const quality = await metrics(source, variant.bytes);
      // Blob is built before the timer. createImageBitmap includes browser decode,
      // excluding transfer and base64 conversion. A fresh Blob is used each time.
      const decodeMs = await page.evaluate(
        async ({ data, mime }) => {
          const binary = atob(data);
          const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
          const samples: number[] = [];
          for (let i = 0; i < 6; i++) {
            const blob = new Blob([bytes], { type: mime });
            const start = performance.now();
            const bitmap = await createImageBitmap(blob);
            samples.push(performance.now() - start);
            bitmap.close();
          }
          return samples.slice(1);
        },
        { data: variant.bytes.toString('base64'), mime: variant.mime },
      );
      results.push({ source: path, variant: variant.name, bytes: variant.bytes.length, ...quality, decodeMs });
    }
  }
  const report = JSON.stringify({ browser: await browser.version(), results }, null, 2);
  await writeFile(resolve(actualOutput, 'comparison.json'), `${report}\n`);
  console.log(report);
} finally {
  await browser.close();
}
