// The 2x sprite set for large drawing buffers: art/src-hd/objects -> public/assets/hd/<page>@2-<n>.webp and index.json.
//   node tools/art/packHd.ts [--src art/src-hd/objects] [--out public/assets/hd] [--atlas public/assets/atlas] [--shrink]
// It exits 1 and touches nothing when the source folder is missing or empty, when no frame passes, or (without --shrink)
// when a frame the shipped index lists would go: art/src-hd is git-ignored, so a bare run in a fresh clone must not
// drop the set.
// Index (fixed contract with the runtime loader): { k: 2, minLines, pages: { "<1x page key>": [ { img, w, h, frames:
// { name: [x, y, w, h] }, hash1x: { name: "<12 hex>" } } ] } }; hash1x (the loader ignores it) is cutHash of each
// frame's 1x cut, which tools/check/validate.ts recomputes so a 1x redraw or repack under the set is caught. w, h and every rectangle are logical px (texels / 2), integers; a frame's cut size equals
// its 1x cut size, so its texels start on even positions, with 2 texels of extruded edge round it; an image is at most
// 2048 x 2048 texels, lossless WebP.
// Gate, per frame: the HD canvas is exactly 2x the 1x source canvas; the cut is exactly 2x the 1x trim box and clips
// under 1% of the alpha; downscaled by 2 it matches the shipped 1x frame (alpha overlap at least 0.98, best alignment at
// no offset, small colour difference). A frame that fails is left out of the index, so it stays on its 1x page.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { blank, crop, type Img, load, toSharp } from './imgutil.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const K = 2;
/** smallest drawing buffer height that loads the set: keeps the 720, 1080 and 1440 buffers out, lets a large 4K window in */
const MIN_LINES = 1800;
/** logical px: 2048 texels */
const PAGE = 2048 / K;
/** logical px of extruded edge round a frame (2 texels) */
const EXTRUDE = 1;
/**
 * Frames never listed: the loader's rule, word for word (hdNever in src/game/hdAtlas.ts; also tools/hd/texel.mjs), held
 * together by tests/hd-atlas.test.ts.
 */
export const hdNever = (n: string): boolean =>
  n.startsWith('rail_') || n.startsWith('train_') || (n.startsWith('wind_grass') && !/^wind_grass_0[789]$/.test(n));
const MIN_IOU = 0.98;
const MAX_CLIP = 0.01;
const MAX_COLOUR = 6;

interface Frame1x {
  page: string;
  x: number;
  y: number;
  w: number;
  h: number;
  sx: number;
  sy: number;
  srcW: number;
  srcH: number;
}
export interface Gate {
  name: string;
  page: string;
  ok: boolean;
  why: string;
  iou: number;
  shift: string;
  colour: number;
  clip: number;
}

function arg(flag: string, fallback: string): string {
  const i = process.argv.indexOf(flag);
  return resolve(ROOT, i > 0 ? process.argv[i + 1]! : fallback);
}

/** short hash of a frame's 1x cut pixels (RGBA, row by row) on its decoded 1x page */
export function cutHash(page: Img, f: { x: number; y: number; w: number; h: number }): string {
  const h = createHash('sha1');
  for (let y = f.y; y < f.y + f.h; y++) h.update(page.d.subarray((y * page.w + f.x) * 4, (y * page.w + f.x + f.w) * 4));
  return h.digest('hex').slice(0, 12);
}

/**
 * every frame of the flat 1x atlas pages (not characters), by name. items-0 repeats some object names as 96 px item
 * frames, so a name on several pages resolves to an objects page, then to the first page in name order.
 */
export function frames1x(dir: string): Map<string, Frame1x> {
  const byPage = new Map<string, Map<string, Frame1x>>();
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
    const page = f.replace(/\.json$/, '');
    const json = JSON.parse(readFileSync(join(dir, f), 'utf8')) as {
      frames: Record<
        string,
        {
          frame: { x: number; y: number; w: number; h: number };
          spriteSourceSize: { x: number; y: number };
          sourceSize: { w: number; h: number };
        }
      >;
    };
    const page1 = new Map<string, Frame1x>();
    byPage.set(page, page1);
    for (const [name, fr] of Object.entries(json.frames))
      page1.set(name, {
        page,
        ...fr.frame,
        sx: fr.spriteSourceSize.x,
        sy: fr.spriteSourceSize.y,
        srcW: fr.sourceSize.w,
        srcH: fr.sourceSize.h,
      });
  }
  const objectsFirst = (p: string) => (p.startsWith('objects') ? 0 : 1);
  const out = new Map<string, Frame1x>();
  for (const page of [...byPage.keys()].sort((a, b) => objectsFirst(a) - objectsFirst(b) || a.localeCompare(b)))
    for (const [name, fr] of byPage.get(page)!) if (!out.has(name)) out.set(name, fr);
  return out;
}

/** halve by 2 x 2 box averaging in premultiplied alpha, as bilinear filtering at 2 texels a pixel sees it */
export function halve(img: Img): Img {
  const w = img.w >> 1;
  const h = img.h >> 1;
  const out = blank(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ] as const) {
        const i = ((y * 2 + dy) * img.w + x * 2 + dx) * 4;
        const al = img.d[i + 3]!;
        r += img.d[i]! * al;
        g += img.d[i + 1]! * al;
        b += img.d[i + 2]! * al;
        a += al;
      }
      const t = (y * w + x) * 4;
      if (a) {
        out.d[t] = Math.round(r / a);
        out.d[t + 1] = Math.round(g / a);
        out.d[t + 2] = Math.round(b / a);
      }
      out.d[t + 3] = Math.round(a / 4);
    }
  return out;
}

/** alpha overlap of b shifted by (dx, dy) against a, both above half opacity */
function iou(a: Img, b: Img, dx: number, dy: number): number {
  let both = 0;
  let either = 0;
  for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++) {
      const p = a.d[(y * a.w + x) * 4 + 3]! >= 128;
      const bx = x - dx;
      const by = y - dy;
      const q = bx >= 0 && by >= 0 && bx < b.w && by < b.h && b.d[(by * b.w + bx) * 4 + 3]! >= 128;
      if (p && q) both++;
      if (p || q) either++;
    }
  return either ? both / either : 1;
}

/** mean colour difference (0 to 255, per channel) where both are near opaque */
function colourDiff(a: Img, b: Img): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < a.w * a.h; i++) {
    if (a.d[i * 4 + 3]! < 200 || b.d[i * 4 + 3]! < 200) continue;
    for (let c = 0; c < 3; c++) sum += Math.abs(a.d[i * 4 + c]! - b.d[i * 4 + c]!);
    n += 3;
  }
  return n ? sum / n : 0;
}

export function gate(name: string, hd: Img, one: Frame1x, page1x: Img): { gate: Gate; cut: Img | null } {
  const g: Gate = { name, page: one.page, ok: false, why: '', iou: 0, shift: '', colour: 0, clip: 0 };
  if (hdNever(name)) return { gate: { ...g, why: 'never listed' }, cut: null };
  if (hd.w !== one.srcW * K || hd.h !== one.srcH * K)
    return { gate: { ...g, why: `canvas ${hd.w}x${hd.h}, not ${one.srcW * K}x${one.srcH * K}` }, cut: null };
  const box = { x0: one.sx * K, y0: one.sy * K, x1: (one.sx + one.w) * K, y1: (one.sy + one.h) * K };
  const cut = crop(hd, box);
  let total = 0;
  let inside = 0;
  for (let i = 0; i < hd.w * hd.h; i++) total += hd.d[i * 4 + 3]!;
  for (let i = 0; i < cut.w * cut.h; i++) inside += cut.d[i * 4 + 3]!;
  g.clip = total ? (total - inside) / total : 0;
  const small = halve(cut);
  const ref = crop(page1x, { x0: one.x, y0: one.y, x1: one.x + one.w, y1: one.y + one.h });
  let best = { v: -1, dx: 0, dy: 0 };
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const v = iou(ref, small, dx, dy);
      if (v > best.v + 1e-9 || (Math.abs(v - best.v) <= 1e-9 && dx === 0 && dy === 0)) best = { v, dx, dy };
    }
  g.iou = iou(ref, small, 0, 0);
  g.shift = `${best.dx},${best.dy}`;
  g.colour = colourDiff(ref, small);
  const why: string[] = [];
  if (g.clip >= MAX_CLIP) why.push(`clips ${(g.clip * 100).toFixed(1)}% alpha`);
  if (g.iou < MIN_IOU) why.push(`overlap ${g.iou.toFixed(3)}`);
  if (best.dx || best.dy) why.push(`offset ${g.shift}`);
  if (g.colour > MAX_COLOUR) why.push(`colour ${g.colour.toFixed(1)}`);
  g.ok = !why.length;
  g.why = why.join(', ') || 'pass';
  return { gate: g, cut: g.ok ? cut : null };
}

interface Item {
  name: string;
  cut: Img;
  /** cutHash of the 1x cut */
  hash: string;
  /** logical cut size */
  w: number;
  h: number;
}
interface Placed extends Item {
  img: number;
  x: number;
  y: number;
}

/** shelf packing in logical px, tallest first then by name (deterministic), each frame inside its extruded edge */
function shelf(items: Item[]): { placed: Placed[]; sizes: { w: number; h: number }[] } {
  const order = [...items].sort((a, b) => b.h - a.h || a.name.localeCompare(b.name));
  const placed: Placed[] = [];
  const sizes: { w: number; h: number }[] = [];
  let img = 0;
  let x = 0;
  let y = 0;
  let row = 0;
  for (const s of order) {
    const sw = s.w + EXTRUDE * 2;
    const sh = s.h + EXTRUDE * 2;
    if (sw > PAGE || sh > PAGE) throw new Error(`${s.name}: ${s.w} x ${s.h} does not fit a ${PAGE} px HD page`);
    if (x + sw > PAGE) {
      x = 0;
      y += row;
      row = 0;
    }
    if (y + sh > PAGE) {
      img++;
      x = 0;
      y = 0;
      row = 0;
    }
    placed.push({ ...s, img, x: x + EXTRUDE, y: y + EXTRUDE });
    const size = (sizes[img] ??= { w: 0, h: 0 });
    size.w = Math.max(size.w, x + sw);
    size.h = Math.max(size.h, y + sh);
    x += sw;
    row = Math.max(row, sh);
  }
  // texel sizes a multiple of 4, as the 1x pages are
  return { placed, sizes: sizes.map((z) => ({ w: Math.ceil(z.w / 2) * 2, h: Math.ceil(z.h / 2) * 2 })) };
}

/** copy the cut in at texel (x, y) and repeat its edge texels outward by the extrude width */
function blit(page: Img, cut: Img, x: number, y: number): void {
  const e = EXTRUDE * K;
  for (let ty = -e; ty < cut.h + e; ty++) {
    const sy = Math.min(cut.h - 1, Math.max(0, ty));
    for (let tx = -e; tx < cut.w + e; tx++) {
      const sx = Math.min(cut.w - 1, Math.max(0, tx));
      const i = (sy * cut.w + sx) * 4;
      const t = ((y + ty) * page.w + (x + tx)) * 4;
      for (let c = 0; c < 4; c++) page.d[t + c] = cut.d[i + c]!;
    }
  }
}

if (import.meta.main) {
  const src = arg('--src', 'art/src-hd/objects');
  const out = arg('--out', 'public/assets/hd');
  const atlas = arg('--atlas', 'public/assets/atlas');
  const one = frames1x(atlas);
  const pages1x = new Map<string, Img>();
  const gates: Gate[] = [];
  const byPage = new Map<string, Item[]>();
  const files = existsSync(src)
    ? readdirSync(src)
        .filter((f) => f.endsWith('.png'))
        .sort()
    : [];
  if (!files.length) {
    console.error(
      `packHd: no source pictures in ${src} (made by world.ts hd and WS_HD=1 graphics2-trees.ts); nothing touched`,
    );
    process.exit(1);
  }
  for (const f of files) {
    const name = f.replace(/\.png$/, '');
    const fr = one.get(name);
    if (!fr) {
      gates.push({ name, page: '-', ok: false, why: 'no 1x frame', iou: 0, shift: '', colour: 0, clip: 0 });
      continue;
    }
    if (!pages1x.has(fr.page)) pages1x.set(fr.page, await load(join(atlas, `${fr.page}.webp`)));
    const { gate: g, cut } = gate(name, await load(join(src, f)), fr, pages1x.get(fr.page)!);
    gates.push(g);
    if (cut) {
      const list = byPage.get(fr.page) ?? [];
      list.push({ name, cut, hash: cutHash(pages1x.get(fr.page)!, fr), w: fr.w, h: fr.h });
      byPage.set(fr.page, list);
    }
  }
  const kept = new Set([...byPage.values()].flat().map((i) => i.name));
  if (!kept.size) {
    for (const g of gates) console.error(`${g.name}: ${g.why}`);
    console.error(`packHd: no frame of ${files.length} passed; nothing touched`);
    process.exit(1);
  }
  const shipped = join(out, 'index.json');
  const prior = existsSync(shipped)
    ? (JSON.parse(readFileSync(shipped, 'utf8')) as {
        pages: Record<string, { img: string; frames: object; optional?: boolean; persistent?: boolean }[]>;
      })
    : null;
  const optionalNames = new Set(
    Object.values(prior?.pages ?? {}).flatMap((imgs) =>
      imgs.filter((im) => im.optional).flatMap((im) => Object.keys(im.frames)),
    ),
  );
  const duplicates = [...kept].filter((name) => optionalNames.has(name));
  if (duplicates.length) throw new Error(`Optional frames also occur in the eager pack: ${duplicates.join(', ')}`);
  if (existsSync(shipped) && !process.argv.includes('--shrink')) {
    const names = Object.values(prior!.pages).flatMap((imgs) =>
      imgs.filter((im) => !im.optional && !im.persistent).flatMap((im) => Object.keys(im.frames)),
    );
    const gone = names.filter((n) => !kept.has(n)).sort();
    if (gone.length) {
      console.error(`packHd: ${gone.length} of ${names.length} shipped frames would go: ${gone.join(' ')}`);
      for (const g of gates.filter((q) => gone.includes(q.name))) console.error(`  ${g.name}: ${g.why}`);
      console.error('Rerun with every source, or pass --shrink to drop them; nothing touched');
      process.exit(1);
    }
  }
  mkdirSync(out, { recursive: true });
  const optionalFiles = new Set(
    Object.values(prior?.pages ?? {}).flatMap((imgs) =>
      imgs.filter((im) => im.optional || im.persistent).map((im) => im.img),
    ),
  );
  for (const f of readdirSync(out)) if (/@\d+-\d+\.webp$/.test(f) && !optionalFiles.has(f)) rmSync(join(out, f));
  const index: { k: number; minLines: number; pages: Record<string, unknown[]> } = {
    k: K,
    minLines: MIN_LINES,
    pages: {},
  };
  const written: { img: string; texels: string; bytes: number; resident: number; frames: number }[] = [];
  for (const page of [...byPage.keys()].sort()) {
    const { placed, sizes } = shelf(byPage.get(page)!);
    index.pages[page] = [];
    for (let n = 0; n < sizes.length; n++) {
      const size = sizes[n]!;
      const img = `${page}@${K}-${n}.webp`;
      const canvas = blank(size.w * K, size.h * K);
      const frames: Record<string, [number, number, number, number]> = {};
      const hash1x: Record<string, string> = {};
      for (const p of placed.filter((q) => q.img === n).sort((a, b) => a.name.localeCompare(b.name))) {
        blit(canvas, p.cut, p.x * K, p.y * K);
        frames[p.name] = [p.x, p.y, p.w, p.h];
        hash1x[p.name] = p.hash;
      }
      await toSharp(canvas).webp({ lossless: true, exact: true, effort: 6 }).toFile(join(out, img));
      index.pages[page]!.push({ img, w: size.w, h: size.h, frames, hash1x });
      written.push({
        img,
        texels: `${canvas.w}x${canvas.h}`,
        bytes: statSync(join(out, img)).size,
        resident: canvas.w * canvas.h * 4,
        frames: Object.keys(frames).length,
      });
    }
  }
  for (const [page, images] of Object.entries(prior?.pages ?? {})) {
    const retained = images.filter((im) => im.optional || im.persistent);
    if (retained.length) (index.pages[page] ??= []).push(...retained);
  }
  writeFileSync(join(out, 'index.json'), JSON.stringify(index) + '\n');
  console.log('frame                     1x page            gate  overlap  shift  colour  clip%  why');
  for (const g of gates)
    console.log(
      `${g.name.padEnd(26)}${g.page.padEnd(19)}${(g.ok ? 'in' : 'OUT').padEnd(6)}${g.iou.toFixed(3).padStart(7)}  ${g.shift.padStart(5)}  ${g.colour.toFixed(1).padStart(6)}  ${(g.clip * 100).toFixed(2).padStart(5)}  ${g.why}`,
    );
  console.log('\nimage                      texels       frames   webp KB   resident MiB');
  for (const w of written)
    console.log(
      `${w.img.padEnd(27)}${w.texels.padEnd(13)}${String(w.frames).padStart(6)}${(w.bytes / 1024).toFixed(0).padStart(10)}${(w.resident / 2 ** 20).toFixed(1).padStart(15)}`,
    );
  const ins = gates.filter((g) => g.ok).length;
  const bytes = written.reduce((a, w) => a + w.bytes, 0);
  const resident = written.reduce((a, w) => a + w.resident, 0);
  console.log(
    `\npackHd: ${files.length} frames read, ${ins} in, ${gates.length - ins} out; ${written.length} images, ${(bytes / 2 ** 20).toFixed(2)} MiB on disk, ${(resident / 2 ** 20).toFixed(1)} MiB resident -> ${out}`,
  );
}
