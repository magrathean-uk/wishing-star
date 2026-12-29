// A trial of smaller WebP settings for the 2x scenery sheets. It never changes the pictures in the game.
//   node tools/art/hd-trial.ts <output-directory> [sheet.webp ...]
// The output directory must be outside the checkout, and new or empty. Without sheets it takes SAMPLE: trees, a house and reeds, in summer
// and winter. It writes every sheet in every setting, report.json with the sizes and errors, and compare.html, which
// switches between the settings at the size that Classic draws on a buffer of 2160 lines. Characters and item pictures
// are refused.
import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { type Img, load } from './imgutil.ts';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '../..');
const HD = join(ROOT, 'public/assets/hd');

export const SAMPLE = [
  'objects-3@2-0.webp',
  'objects-0@2-2.webp',
  'objects-2@2-building-villager_house_a.webp',
  'objects-2@2-building-villager_house_a_snow.webp',
  'objects-extra-0@2-foliage-0.webp',
];
const SETTINGS = {
  'near-lossless-60': { nearLossless: true, quality: 60, effort: 6 },
  'quality-95': { quality: 95, alphaQuality: 100, effort: 6 },
};
/** Drawing pixels for each texel on 2160 lines: 2 for the buffer, 1.25 for the camera, 1 / 1.5 for the art, 2 texels. */
const DRAWN = (2 * 1.25) / 1.5 / 2;

type Rect = [number, number, number, number];
interface Sheet {
  img: string;
  w: number;
  h: number;
  frames: Record<string, Rect>;
}

/** Objects, tree crowns and the notch. Characters and items are left alone. */
export const isScenery = (img: string): boolean => /^(objects-|crown-|forestry-)/.test(img) && !img.includes('-cast-');

/**
 * How far one frame moved, on a scale of 0 to 255. Colours are compared as drawn over black and over white, so colours
 * hidden under full transparency do not count. `edge` looks at the partly transparent outline alone.
 */
export function difference(a: Img, b: Img, [x, y, w, h]: Rect) {
  if (a.w !== b.w || a.h !== b.h) throw new Error(`size changed from ${a.w} x ${a.h} to ${b.w} x ${b.h}`);
  let sum = 0;
  let edgeSum = 0;
  let edges = 0;
  let max = 0;
  let alpha = 0;
  for (let row = y; row < y + h; row++)
    for (let i = (row * a.w + x) * 4, end = i + w * 4; i < end; i += 4) {
      const p = a.d[i + 3]!;
      const q = b.d[i + 3]!;
      const edge = p > 0 && p < 255;
      if (edge) edges++;
      alpha = Math.max(alpha, Math.abs(p - q));
      for (let c = 0; c < 3; c++) {
        const black = (a.d[i + c]! * p - b.d[i + c]! * q) / 255;
        for (const d of [black, black + q - p]) {
          sum += d * d;
          if (edge) edgeSum += d * d;
          max = Math.max(max, Math.abs(d));
        }
      }
    }
  return { rmse: Math.sqrt(sum / (w * h * 6)), edge: edges ? Math.sqrt(edgeSum / (edges * 6)) : 0, max, alpha };
}

const page = (sheets: { img: string; w: number }[], settings: string[]) => `<!doctype html>
<meta charset="utf-8"><title>HD scenery trial</title>
<style>
body { font: 16px sans-serif; margin: 0; background: #789067 }
form { position: sticky; top: 0; z-index: 1; padding: 8px; background: #fff }
img { display: block; margin: 16px }
.move img { animation: move 6s linear infinite alternate }
@keyframes move { to { transform: translate(40px, 13px) } }
</style>
<form>
${settings.map((s, i) => `<label><input type="radio" name="setting" value="${s}"${i ? '' : ' checked'}> ${s}</label>`).join('\n')}
<label>Behind <input type="color" name="back" value="#789067"></label>
<label><input type="checkbox" name="move"> Move</label>
</form>
${sheets.map(({ img, w }) => `<img data-img="${img}" data-w="${w}" alt="${img}">`).join('\n')}
<script>
const form = document.forms[0];
const show = () => {
  document.body.style.background = form.back.value;
  document.body.className = form.move.checked ? 'move' : '';
  for (const img of document.images) {
    img.src = form.setting.value + '/' + img.dataset.img;
    img.style.width = (img.dataset.w * ${DRAWN}) / devicePixelRatio + 'px';
  }
};
form.oninput = show;
show();
</script>
`;

export async function trial(outputDir: string, names: readonly string[] = SAMPLE) {
  const index = JSON.parse(readFileSync(join(HD, 'index.json'), 'utf8')) as {
    k: number;
    pages: Record<string, Sheet[]>;
  };
  const listed = new Map(
    Object.values(index.pages)
      .flat()
      .map((sheet) => [sheet.img, sheet]),
  );
  const sheets = [...new Set(names)].map((name) => {
    const sheet = listed.get(name);
    if (!sheet) throw new Error(`${name} is not in the HD index`);
    if (!isScenery(name)) throw new Error(`${name} is not scenery`);
    return sheet;
  });
  const out = resolve(outputDir);
  // before anything is made: the nearest folder that exists must not lead back into the checkout
  let real = out;
  for (;;) {
    try {
      real = realpathSync.native(real);
      break;
    } catch {
      real = resolve(real, '..');
    }
  }
  const root = realpathSync.native(ROOT);
  if (real === root || real.startsWith(root + sep))
    throw new Error('The output directory must be outside the checkout');

  mkdirSync(out, { recursive: true });
  // an older trial could leave a report that does not match, and a folder in it could be a link into the checkout
  if (readdirSync(out).length) throw new Error('The output directory must be empty');
  for (const dir of ['now', ...Object.keys(SETTINGS)]) mkdirSync(join(out, dir), { recursive: true });
  const report = await Promise.all(
    sheets.map(async (sheet) => {
      const file = join(HD, sheet.img);
      const bytes = readFileSync(file);
      const before = await load(file);
      if (before.w !== sheet.w * index.k || before.h !== sheet.h * index.k)
        throw new Error(`${sheet.img} does not have the size in the HD index`);
      writeFileSync(join(out, 'now', sheet.img), bytes);
      const settings = await Promise.all(
        Object.entries(SETTINGS).map(async ([setting, options]) => {
          const target = join(out, setting, sheet.img);
          const { size } = await sharp(file).webp(options).toFile(target);
          const after = await load(target);
          const frames = Object.entries(sheet.frames)
            .map(([name, rect]) => ({
              name,
              ...difference(before, after, rect.map((n) => n * index.k) as Rect),
            }))
            .sort((a, b) => b.edge - a.edge);
          // the largest change is often in another frame than the worst outline
          const largest = frames.reduce((a, b) => (b.max > a.max ? b : a));
          return { setting, bytes: size, largest: { name: largest.name, max: largest.max }, frames };
        }),
      );
      return { img: sheet.img, w: before.w, bytes: bytes.length, settings };
    }),
  );
  writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(out, 'compare.html'), page(report, ['now', ...Object.keys(SETTINGS)]));
  return report;
}

if (import.meta.main) {
  const [output, ...names] = process.argv.slice(2);
  if (!output) throw new Error('Usage: hd-trial.ts <output-directory> [sheet.webp ...]');
  const report = await trial(output, names.length ? names : SAMPLE);
  for (const { img, bytes, settings } of report) {
    console.log(`${img}: ${bytes} bytes now`);
    for (const { setting, bytes: size, largest, frames } of settings) {
      const worst = frames[0]!;
      console.log(
        `  ${setting.padEnd(17)}${String(size).padStart(9)} bytes, ${(100 - (size / bytes) * 100).toFixed(0)}% less; ` +
          `worst outline ${worst.name}: error ${worst.edge.toFixed(1)}; ` +
          `largest change ${largest.name}: ${largest.max.toFixed(0)} of 255`,
      );
    }
  }
  console.log(`Open ${join(resolve(output), 'compare.html')} on the screen that the game is played on.`);
}
