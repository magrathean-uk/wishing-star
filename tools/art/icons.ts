// Large item icons: the item pictures again at 256 px, one lossy WebP file each, for the few places that draw an icon
// over 120 px (the journal's big picture, quest and prize cards, the word card in the world). The 96 px atlas
// (items-0) stays the picture for the hotbar, the bag and every small draw; the game loads one of these files only
// when a large draw asks for it (src/game/assets.ts wantIcon2, src/game/ui/kit.ts setIcon).
// This is the way to rebuild the set: there is no art/src copy, public/assets/icons is the only committed one.
//   WS_ART_MASTERS_ROOT=<main checkout>/art/masters node tools/art/icons.ts
//   -> public/assets/icons/<name>.webp and public/assets/icons/index.json ({ px, names })
// It reads the three committed item slice jobs (art/jobs/world-slice-items.json, world-slice-items-14.json,
// secret-slice-items.json) and cuts the same cells as the 96 px set, scaled by 256 / 96: padding 19 and a sticker
// outline of 13 px (the 96 set uses 7 and 5), so the art fills the same share of the canvas and the picture keeps its
// size when the large file replaces the atlas frame. key_piece has no slice job and keeps its 96 px picture only.
// art/masters is git-ignored and lives only in the main checkout: a worktree points WS_ART_MASTERS_ROOT at it (read
// only; the default is this checkout's own art/masters).
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { load, stickerOutline, toSharp } from './imgutil.ts';
import { processSheets, type SheetJob } from './process.ts';

const ROOT = new URL('../../', import.meta.url).pathname;
const MASTERS = process.env.WS_ART_MASTERS_ROOT ?? join(ROOT, 'art/masters');
const OUT = process.env.WS_ICON_OUTPUT ?? join(ROOT, 'public/assets/icons');
const JOBS = [
  'art/jobs/world-slice-items.json',
  'art/jobs/world-slice-items-14.json',
  'art/jobs/secret-slice-items.json',
];
/** Side of the square canvas in px. */
export const PX = Number(process.env.WS_ICON_PX ?? 256);
if (PX !== 256 && (PX !== 384 || !process.env.WS_ICON_OUTPUT))
  throw new Error('384 px icons require an explicit WS_ICON_OUTPUT');
/** The 96 px set's padding (OUTLINE 5 + 2) and outline, scaled to PX. */
const PAD = Math.round((7 * PX) / 96);
const OUTLINE = Math.round((5 * PX) / 96);
/** WebP quality: no visible loss at 120 to 240 px, a quarter of lossless; the alpha edge stays exact. */
const QUALITY = 90;

async function main(): Promise<void> {
  const stage = mkdtempSync(join(tmpdir(), 'ws-icons-'));
  try {
    const jobs: SheetJob[] = JOBS.flatMap((f) =>
      (JSON.parse(readFileSync(join(ROOT, f), 'utf8')) as SheetJob[]).map((j) => ({
        ...j,
        master: j.master.startsWith('art/masters/') ? join(MASTERS, j.master.slice('art/masters/'.length)) : j.master,
        out: stage,
        size: PX,
        fit: 'contain' as const,
        outline: false,
        pad: PAD,
      })),
    );
    await processSheets(jobs);
    mkdirSync(OUT, { recursive: true });
    // Keep the independent face-sticker set when rebuilding item icons.
    for (const file of readdirSync(OUT)) if (file.endsWith('.webp')) rmSync(join(OUT, file));
    const names: string[] = [];
    let bytes = 0;
    for (const f of readdirSync(stage)
      .filter((n) => n.endsWith('.png'))
      .sort()) {
      const name = f.slice(0, -4);
      const img = stickerOutline(await load(join(stage, f)), OUTLINE);
      const info = await toSharp(img)
        .webp({ quality: QUALITY, alphaQuality: 100, smartSubsample: true, effort: 6 })
        .toFile(join(OUT, `${name}.webp`));
      bytes += info.size;
      names.push(name);
    }
    writeFileSync(join(OUT, 'index.json'), `${JSON.stringify({ px: PX, names })}\n`);
    console.log(`icons: ${names.length} at ${PX} px, ${bytes} bytes -> public/assets/icons`);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

await main();
