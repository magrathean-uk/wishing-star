// Talk box portraits: the idle and talk frames facing down, sliced again from the masters at their own full detail
// (about twice the world frames), cut to the part that shows above the talk box and packed as lossy WebP, one page
// a character. The world frames are about 140 px a figure and the talk box draws them three to four times larger,
// which was soft and blocky on an iPad (G, 22 Nov 2026).
//   WS_ART_MASTERS=<main checkout>/art/masters/chars WS_ESR=<esr dir> node tools/art/portraits.ts [--only id,id]
//   (or --upscale <esr dir> in place of WS_ESR; --no-upscale for a face deliberately kept at the masters' own size)
// The masters hold only about 230 px a figure and the talk box draws adults at 520, so each idle and talk frame is
// enlarged three times by a free local upscaler before packing, to MAX_PX a figure (a wide set steps down 3% at a
// time until it fits one page): realesrgan-ncnn-vulkan v0.2.5.0
// (Real-ESRGAN, BSD-3), model realesr-animevideov3-x3, from
// https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-macos.zip
// (<esr dir> holds the binary and its models/ folder; keep it outside the repo). It runs on the GPU through MoltenVK,
// so a rerun is close to, not byte for byte, the committed pages. Run without it and the pages go back to the soft
// native size: the script says so loudly, as a rerun of one face would otherwise sit soft beside the sharp ones.
//   -> public/assets/portraits/<id>_talk-0.webp/.json and public/assets/portraits/index.json (page names differ from
//   the world pages <id>-0: the game keys every page by its name)
// Menu figures (--menu): the heroes whole, idle, wave and cheer facing down, for the hero select and the gear menu,
// which drew the world frames up to four times larger (G, 29 Nov 2026). Same masters, match and upscale; nothing is
// cut, and each set is sized for the largest draw of that hero on a 1080 buffer (menuPx).
//   WS_ART_MASTERS=... WS_ESR=... node tools/art/portraits.ts --menu [--only id,id]
//   -> public/assets/portraits/<id>_menu-0.webp/.json and the "menu" part of index.json (a talk run keeps it, and
//   a menu run keeps the talk sets)
// Stage figures (--stage) retain full-body idle, wave and cheer for the title and finale at 4K. Existing menu figures
// that meet the target are reused. If a master is too small or differs from the shipped figure, the local upscaler
// reconstructs the existing world frames instead.
// A character whose masters are missing, or whose sliced frames no longer match its world frames (redrawn since),
// is left out: the game then draws its world frames, as before. If it already has a shipped set, that set stays, the
// run says why and exits 1. Only --drop removes a set (with --menu or --stage for a menu or stage figure); it makes
// nothing and needs neither masters nor upscaler:
//   node tools/art/portraits.ts [--menu | --stage] --drop id,id
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { content } from '../../src/data/content.ts';
import { portraitShown, portraitZoom } from '../../src/game/portraitFit.ts';
import { cast } from './cast.ts';
import { type Img, load, median, resize } from './imgutil.ts';
import { type Sprite, trim, writeAtlas } from './pack.ts';
import { type CharMeta, FRAME_SCALE, mastersFor, processChar, sliceSheet } from './process.ts';

const ROOT = new URL('../../', import.meta.url).pathname;
const WORLD = join(ROOT, 'art/src/chars');
const OUT = join(ROOT, 'public/assets/portraits');
/** The clips the talk box plays (Puppet.playDialogue('idle', 'down')): idle, and talk while a line types out. */
const TALK_CLIPS = ['idle', 'talk'] as const;
/** The clips the hero select (idle, wave, cheer) and the gear menu (idle, cheer) play. */
const MENU_CLIPS = ['idle', 'wave', 'cheer'] as const;
/** Puppet.zoom of the chosen hero in the hero select (HeroSelect.ts) and the gear figure's cap and fit (gear.ts). */
const SELECT_ZOOM = 3.2;
const GEAR_ZOOM = 4;
const GEAR_FIT = 420;

/** What one run makes: the talk portraits or the menu figures. */
interface Mode {
  clips: readonly string[];
  /** page names are <id><suffix>-N */
  suffix: '_talk' | '_menu' | '_stage';
  /** cut everything the talk box hides */
  cut: boolean;
  /** the most pixels a figure this character is ever drawn at */
  maxPx: (id: string, tall: number) => number;
  /**
   * Never step below 1.25 times the masters' own size to fit a page (talk). A menu figure whose masters already reach
   * its largest draw is packed at that draw instead, without the upscaler.
   */
  floor: boolean;
  // (with floor off the packer also prefers one page to two smaller ones, which it otherwise picks to save bytes)
}
const TALK: Mode = { clips: TALK_CLIPS, suffix: '_talk', cut: true, maxPx: () => MAX_PX, floor: true };

/** Pixels a figure of the largest menu draw of a hero: the chosen one in the hero select, or the gear menu. */
export function menuPx(tall: number, starter: boolean): number {
  const body = tall * 64;
  return Math.ceil(body * Math.max(starter ? SELECT_ZOOM : 0, Math.min(GEAR_ZOOM, GEAR_FIT / body)));
}
const heroes = Object.values(content.heroes);
const MENU: Mode = {
  clips: MENU_CLIPS,
  suffix: '_menu',
  cut: false,
  floor: false,
  maxPx: (id, tall) => menuPx(tall, heroes.find((h) => h.id === id)?.starter ?? false),
};
/** Title idle/wave and finale cheer at 0.75 texels per device pixel on a 2160-line buffer. */
const STAGE: Mode = {
  clips: MENU_CLIPS,
  suffix: '_stage',
  cut: false,
  floor: false,
  maxPx: (_id, tall) => Math.ceil(tall * 64 * 2.3 * 1.5),
};
/** WebP quality for the portrait pages: no visible loss at the size they are drawn, a fifth of lossless. */
const QUALITY = 90;
/** Portraits never go above this many pixels a figure (the largest the talk box draws one, 4.2 x 2 tiles). */
const MAX_PX = 540;
/** The upscaler's model and factor (see the header). */
const ESR_MODEL = 'realesr-animevideov3-x3';
const ESR_SCALE = 3;
/** Below this overlap with the world frame's outline the masters are not the drawing the game shows. */
const MIN_MATCH = 0.88;

interface PortraitSet {
  page: string;
  w: number;
  h: number;
  footY: number;
  px: number;
  clips: Record<string, { down: string[] }>;
}

/** Share of opaque pixels shared by the world frame and the portrait frame brought down to the world size. */
async function match(world: Img, wm: CharMeta, por: Img, pm: CharMeta): Promise<number> {
  const k = wm.px / pm.px;
  const small = await resize(por, Math.max(1, Math.round(por.w * k)), Math.max(1, Math.round(por.h * k)));
  const dx = small.w / 2 - wm.w / 2;
  const dy = pm.footY * k - wm.footY;
  let both = 0;
  let either = 0;
  for (let y = 0; y < world.h; y++)
    for (let x = 0; x < world.w; x++) {
      const a = world.d[(y * world.w + x) * 4 + 3]! >= 128;
      const sx = Math.round(x + dx);
      const sy = Math.round(y + dy);
      const b = sx >= 0 && sy >= 0 && sx < small.w && sy < small.h && small.d[(sy * small.w + sx) * 4 + 3]! >= 128;
      if (a && b) both++;
      if (a || b) either++;
    }
  return either ? both / either : 0;
}

/** Clear everything below the row the talk box hides, so the packed page holds only what shows. */
function cutBelow(img: Img, row: number): void {
  const from = Math.max(0, Math.min(img.h, Math.ceil(row)));
  img.d.fill(0, from * img.w * 4);
}

/**
 * Enlarge the idle and talk frames of `dir` three times with the upscaler in `esr`; returns the folder they land in
 * (same file names).
 */
function upscaleFrames(esr: string, id: string, dir: string, stage: string, files: string[]): string {
  const src = join(stage, `${id}-esr-in`);
  const dst = join(stage, `${id}-esr-out`);
  mkdirSync(src, { recursive: true });
  mkdirSync(dst, { recursive: true });
  for (const f of files) copyFileSync(join(dir, f), join(src, f));
  execFileSync(
    join(esr, 'realesrgan-ncnn-vulkan'),
    ['-i', src, '-o', dst, '-n', ESR_MODEL, '-s', String(ESR_SCALE), '-m', join(esr, 'models'), '-f', 'png'],
    { stdio: 'pipe' },
  );
  for (const f of files) if (!existsSync(join(dst, f))) throw new Error(`upscaler made no ${f}`);
  return dst;
}

/** The frame layout scaled by k: width, height, foot line and figure size together, so the figure stands where it did. */
function scaled(pm: CharMeta, k: number): CharMeta {
  return {
    ...pm,
    w: Math.round(pm.w * k),
    h: Math.round(pm.h * k),
    footY: Math.round(pm.footY * k),
    px: Math.round(pm.px * k),
  };
}

/** Remove every shipped page of a character's portrait, but for `keep`. */
function removePages(id: string, suffix: Mode['suffix'], keep = ''): void {
  for (const f of readdirSync(OUT))
    if (f.startsWith(`${id}${suffix}-`) && f !== `${keep}.webp` && f !== `${keep}.json`) rmSync(join(OUT, f));
}

/** Where a character's new page waits, so that a failed build leaves the shipped one alone. */
const pagesDir = (stage: string, id: string): string => join(stage, `${id}-pages`);

/** Put a finished page in place of the shipped one. */
function publish(id: string, suffix: Mode['suffix'], stage: string, page: string): void {
  for (const ext of ['webp', 'json']) {
    const next = join(OUT, `.${page}.${ext}.${process.pid}.tmp`);
    copyFileSync(join(pagesDir(stage, id), `${page}.${ext}`), next);
    renameSync(next, join(OUT, `${page}.${ext}`));
  }
  removePages(id, suffix, page);
}

async function portrait(id: string, stage: string, esr: string | null, mode: Mode): Promise<PortraitSet | string> {
  const CLIPS = mode.clips;
  const c = cast.find((x) => x.id === id);
  if (!c) return 'not in the art cast';
  const wm = JSON.parse(readFileSync(join(WORLD, id, 'meta.json'), 'utf8')) as CharMeta;
  const sheets = mastersFor(c);
  if (!sheets.length) return 'no masters';
  const fine = sheets[0]!.file.split('/').pop()!.startsWith('n');
  // the full detail of the sheets the idle and talk frames come from: never enlarge a master
  let native = Infinity;
  for (const sh of sheets) {
    if (!sh.cells.some((cell) => cell.facing === 'down' && (CLIPS as readonly string[]).includes(cell.clip))) continue;
    const slices = await sliceSheet(sh.file, sh.cols, sh.rows, true);
    const refs = sh.cells
      .map((cell, i) =>
        (fine ? cell.clip === 'idle' : cell.clip === 'idle' || (cell.clip === 'walk' && cell.n % 2 === 1))
          ? slices[i]!.box.y1 - slices[i]!.box.y0
          : -1,
      )
      .filter((v) => v > 0);
    if (refs.length) native = Math.min(native, median(refs));
  }
  if (!Number.isFinite(native)) return 'no idle frames facing down on the masters';
  const maxPx = mode.maxPx(id, wm.tall);
  const px = Math.min(maxPx, Math.floor(native));
  const worldModel = mode === STAGE ? esr : null;
  const useWorld = !!worldModel;
  if (px < wm.px * 1.25 && !useWorld) return `masters only ${px} px a figure (world ${wm.px})`;
  let dir = join(stage, id);
  // a menu figure whose masters reach its largest draw needs no invented detail
  if (!mode.floor && px >= maxPx) esr = null;
  let raw: CharMeta;
  if (px < wm.px * 1.25) {
    dir = join(WORLD, id);
    raw = wm;
    esr = worldModel;
    console.log(`${id}: stage uses the existing world frames (master is too small)`);
  } else {
    raw = await processChar(
      { id, group: wm.group, tall: px / (64 * FRAME_SCALE), alias: c.alias, fine },
      sheets,
      dir,
      join(stage, `${id}-strip.png`),
    );
  }
  for (const clip of CLIPS) {
    const a = wm.clips[clip]?.down?.length ?? 0;
    const b = raw.clips[clip]?.down?.length ?? 0;
    if (a !== b) return `${clip} has ${b} frames on the masters, ${a} in the game`;
  }
  const first = wm.clips.idle?.down?.[0];
  if (!first) return 'no idle frame facing down';
  // the match runs on the masters' own frames and layout: the upscale comes after it
  const score = await match(await load(join(WORLD, id, first)), wm, await load(join(dir, first)), raw);
  if (score < MIN_MATCH) {
    if (!useWorld) return `masters differ from the world frames (overlap ${score.toFixed(2)})`;
    dir = join(WORLD, id);
    raw = wm;
    esr = worldModel;
    console.log(`${id}: stage uses the existing world frames (masters differ)`);
  }
  // the same line as UI.drawTalk: the box hides the figure below `shown` from the top, plus a little for breathing
  const body = wm.tall * 64 * portraitZoom(wm.tall, wm);
  const shown = portraitShown(body) / body;
  const files = [...new Set(CLIPS.flatMap((clip) => raw.clips[clip]?.down ?? []))];
  const big = esr ? upscaleFrames(esr, id, dir, stage, files) : dir;
  const clips: PortraitSet['clips'] = {};
  for (const clip of CLIPS)
    clips[clip] = { down: (raw.clips[clip]?.down ?? []).map((f) => `${id}/${f.replace(/\.png$/, '')}`) };
  /** Pack the frames at `target` px a figure; the set when they fit one page, else the page count. */
  const pack = async (target: number): Promise<PortraitSet | number> => {
    const pm = esr ? scaled(raw, target / raw.px) : raw;
    // the 4 px of slack is in master pixels, so it scales with the frame too
    const row = pm.footY - pm.px * (1 - shown) + pm.px * 0.05 + (4 * pm.px) / raw.px;
    const sprites: Sprite[] = [];
    for (const f of files) {
      const img = esr ? await resize(await load(join(big, f)), pm.w, pm.h) : await load(join(dir, f));
      if (mode.cut) cutBelow(img, row);
      sprites.push(trim(`${id}/${f.replace(/\.png$/, '')}`, img));
    }
    // a larger try may have left a second page
    rmSync(pagesDir(stage, id), { recursive: true, force: true });
    const pages = await writeAtlas(
      sprites,
      pagesDir(stage, id),
      `${id}${mode.suffix}`,
      mode.floor || 'shared',
      {},
      QUALITY,
    );
    return pages.length === 1 ? { page: pages[0]!, w: pm.w, h: pm.h, footY: pm.footY, px: pm.px, clips } : pages.length;
  };
  // upscaled: MAX_PX a figure. The few wide sets that do not fit one page step down 3% at a time to the first size
  // that does (the shelf packer is not monotonic in size, so a bisection can settle lower than it needs to).
  const top = esr ? Math.min(maxPx, ESR_SCALE * raw.px) : raw.px;
  const floor = mode.floor ? Math.ceil(raw.px * 1.25) : Math.min(top, Math.ceil(raw.px * 0.75));
  let pages = 0;
  for (let target = top; ; target = Math.floor(target * 0.97)) {
    const r = await pack(Math.max(target, floor));
    if (typeof r !== 'number') return r;
    pages ||= r;
    if (!esr || target <= floor) return `${pages} pages`;
  }
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const oi = argv.indexOf('--only');
  const only = oi >= 0 ? new Set(argv[oi + 1]!.split(',')) : null;
  const ui = argv.indexOf('--upscale');
  const mode = argv.includes('--stage') ? STAGE : argv.includes('--menu') ? MENU : TALK;
  const part = mode === STAGE ? 'stage' : mode === MENU ? 'menu' : 'sets';
  const indexFile = join(OUT, 'index.json');
  // the other run's part is always kept, and so is every set of this part that is not made anew
  const index: {
    sets: Record<string, PortraitSet>;
    menu?: Record<string, PortraitSet>;
    stage?: Record<string, PortraitSet>;
  } = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : { sets: {} };
  const sets = (index[part] ??= {});
  const sort = (o: Record<string, PortraitSet> = {}) =>
    Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  const writeIndex = () => {
    const out = {
      sets: sort(index.sets),
      ...(index.menu || part === 'menu' ? { menu: sort(index.menu) } : {}),
      ...(index.stage || part === 'stage' ? { stage: sort(index.stage) } : {}),
    };
    writeFileSync(indexFile, JSON.stringify(out, null, 1) + '\n');
  };
  const di = argv.indexOf('--drop');
  if (di >= 0) {
    const drop = (argv[di + 1] ?? '').split(',');
    const unknown = drop.filter((id) => !sets[id]);
    if (unknown.length) throw new Error(`--drop: no such set: ${unknown.join(', ')}; nothing touched`);
    for (const id of drop) delete sets[id];
    writeIndex();
    for (const id of drop) removePages(id, mode.suffix);
    console.log(`dropped: ${drop.join(', ')}`);
    process.exit(0);
  }
  const esr = argv.includes('--no-upscale') ? null : ui >= 0 ? argv[ui + 1]! : (process.env.WS_ESR ?? null);
  if (esr && !existsSync(join(esr, 'realesrgan-ncnn-vulkan'))) throw new Error(`no realesrgan-ncnn-vulkan in ${esr}`);
  if (!esr) {
    const bar = '!'.repeat(100);
    const why = argv.includes('--no-upscale')
      ? "--no-upscale: these portraits stay at the masters' own size, soft beside the upscaled ones. Log why in DECISIONS."
      : 'NO UPSCALER: WS_ESR is not set and no --upscale <esr dir> was given, so these portraits come out soft at the\n' +
        "masters' own size (about 230 px a figure) beside the sharp 540 px ones. See the header for the download.";
    console.warn(`${bar}\n${why}\n${bar}`);
  }
  mkdirSync(OUT, { recursive: true });
  const stage = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'portraits-'));
  const ids = readdirSync(WORLD)
    .filter((id) => existsSync(join(WORLD, id, 'meta.json')) && (!only || only.has(id)))
    // a hero's Christmas set too: the gear menu draws it while the world shows Christmas (only the gear: not a starter)
    .filter((id) => mode !== MENU || heroes.some((h) => h.id === id || `${h.id}_xmas` === id))
    .filter((id) => {
      if (mode !== STAGE) return true;
      const existing = index.menu?.[id];
      const world = JSON.parse(readFileSync(join(WORLD, id, 'meta.json'), 'utf8')) as CharMeta;
      return !existing || existing.px < STAGE.maxPx(id, world.tall);
    })
    .sort();
  const skipped: string[] = [];
  const failed: string[] = [];
  const made: Record<string, PortraitSet> = {};
  for (const id of ids) {
    let r: PortraitSet | string;
    let threw = false;
    try {
      r = await portrait(id, stage, esr, mode);
    } catch (e) {
      r = (e as Error).message;
      threw = true;
    }
    if (typeof r === 'string') {
      if (sets[id]) failed.push(`${id}: ${r} (the shipped set stays; --drop ${id} removes it)`);
      else if (threw || only) failed.push(`${id}: ${r}`);
      else skipped.push(`${id}: ${r}`);
      continue;
    }
    made[id] = r;
    console.log(`${id}: ${r.px} px a figure${esr ? ' (upscaled)' : ''}`);
  }
  // the shipped pages change only now, with their index, so a run that is stopped earlier changes nothing
  for (const [id, set] of Object.entries(made)) {
    publish(id, mode.suffix, stage, set.page);
    sets[id] = set;
  }
  if (Object.keys(made).length) writeIndex();
  rmSync(stage, { recursive: true, force: true });
  console.log(
    `${part === 'stage' ? 'stage figures' : part === 'menu' ? 'menu figures' : 'portraits'}: ${Object.keys(made).length} made, ${skipped.length} left to their world frames, ${failed.length} failed`,
  );
  for (const s of skipped) console.log(`  ${s}`);
  for (const s of failed) console.log(`  FAILED ${s}`);
  const left = only ? [] : Object.keys(sets).filter((id) => !ids.includes(id));
  if (left.length) console.log(`  kept, not part of this run (--drop removes a set): ${left.join(', ')}`);
  if (failed.length) process.exitCode = 1;
}
