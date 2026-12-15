// The HD sprite set: on big drawing buffers, listed frames of resident 1x atlas pages are re-pointed in place at a 2x
// picture of the same logical size, so every sprite keeps its size, origin, trim and hit area and no call site changes.
//
// Contract (public/assets/hd/index.json, written by the HD packer):
//   { k: 2, minLines: 1800, pages: { "<1x page key>": [ { img: "<key>@2-<n>.webp", w, h, frames: { name: [x, y, w, h] } } ] } }
// w and h are logical px (the image is k times bigger); a frame's [x, y] is its cut position on that image in logical px
// and its [w, h] must equal the 1x frame's cut size, or the frame stays 1x.
//
// Phaser draws a frame at its cut size and takes its UVs from cutX/cutY over source.width/height, and sizes the GL texture
// from the image itself, so a second TextureSource of logical size holding the 2x image is drawn at twice the texels.
import Phaser from 'phaser';
import { art, BASE, getBitmap, getJson, queueUpload } from './assets.ts';
import { assetTierFor } from './assetTier.ts';

export interface HdImage {
  img: string;
  w: number;
  h: number;
  frames: Record<string, [number, number, number, number]>;
  /** Optional character sheets share a group so animation does not reload at every pose. */
  group?: string;
  /** Load only while one of these frames is visible in the world. */
  optional?: boolean;
  /** A shared standalone texture kept for a short-lived animation, such as a falling crown. */
  persistent?: boolean;
}
export interface HdIndex {
  k: number;
  minLines: number;
  pages: Record<string, HdImage[]>;
}

/**
 * Buffers below this many lines never even ask for the index (the Dell at 720 and 1080, an iPad and the 1440 buffer):
 * the index may raise minLines above it, never lower it below.
 */
export const HD_FLOOR = 1800;
/**
 * Below this camera zoom (a boss fight zooms out to 0.85) the 2x frames would sit near 2 texels a device px with no
 * mipmaps, the shimmer zone: the frames are pointed back at the 1x page (no upload, no free) until the zoom recovers.
 */
export const HD_PARK_ZOOM = 1.1;
/** Parked below HD_PARK_ZOOM - this, back above HD_PARK_ZOOM + this: a zoom drifting about the mark must not pop. */
export const HD_PARK_SLACK = 0.05;
/**
 * Only the scene showing the world takes the park decision: a sweep from any other scene (the one-off sweep after a
 * character page lands for Meet, Title or HeroSelect, whose zoom is under 1.1) leaves the park state alone.
 */
export const HD_PARK_SCENE = 'World';
/**
 * A failed fetch of the index or of one HD picture is tried again this many game-clock ms after each failure (30 s, then
 * 2 minutes), then given up for the session. A picture of the wrong size is given up at once.
 */
export const HD_RETRY_MS: readonly number[] = [30_000, 120_000];

/**
 * Frames the HD set may never re-point, whatever the index says: the derived train cuts, the rail drawings and the
 * small wind-grass tufts (shimmer). The three taller grass
 * tufts can use dense frames at the existing 4K threshold. The straight rail's curve is sampled from its actual source
 * coordinates by railway.ts.
 * The same rule, word for word, is in tools/art/packHd.ts and tools/hd/texel.mjs; tests/hd-atlas.test.ts holds the three
 * together.
 */
export const hdNever = (n: string): boolean =>
  n.startsWith('rail_') || n.startsWith('train_') || (n.startsWith('wind_grass') && !/^wind_grass_0[789]$/.test(n));

type Src = Phaser.Textures.TextureSource;
type Frame = Phaser.Textures.Frame;
interface Moved {
  frame: Frame;
  /** source index and cut position on the 1x page */
  lo: [number, number, number];
  /** source index and cut position on the HD image */
  hi: [number, number, number];
}
interface Attached {
  img: string;
  optional: boolean;
  src: Src;
  bmp: ImageBitmap;
  bytes: number;
  moved: Moved[];
}
interface Page {
  tex: Phaser.Textures.Texture;
  /** how many sources the 1x texture had before the first HD one (an atlas page: 1) */
  base: number;
  att: Attached[];
  asked: Set<string>;
  live: boolean;
}

let index: HdIndex | null | undefined;
let asking = false;
let lastScene: Phaser.Scene | null = null;
/** High-density textures can be attached or waiting to upload. */
let active = false;
let activeGeneration = -1;
let latched = false;
let parked = false;
/** game clock (ms) at the last sync */
let now = 0;
/** failed index fetches so far, and the game clock before which it is not asked for again */
let indexTries = 0;
let indexAt = 0;
/** failed HD pictures: failures so far and the game clock before which each is not asked for again (Infinity: never) */
const failed = new Map<string, { tries: number; at: number }>();
const pages = new Map<string, Page>();
/** Optional pictures reserve space while fetching as well as while resident. */
export const HD_OPTIONAL_BUDGET = 128 * 1024 * 1024;
const optionalWanted = new Set<string>();
/** Non-optional sheets follow visible frames, except explicitly persistent sheets. */
const visibleWanted = new Set<string>();
interface OptionalRequest {
  bytes: number;
  cancelled: boolean;
}
const optionalRequests = new Map<string, OptionalRequest>();

/** Visible atlas frames in the current world or Meadow camera, inspected during the existing one-second sweep. */
function visibleFrames(scene: Phaser.Scene, candidates: Set<string>): Set<string> {
  const names = new Set<string>();
  const key = scene.sys.settings?.key;
  const camera = scene.cameras?.main;
  if ((key !== 'World' && key !== 'Meet') || !camera?.worldView) return names;
  for (const object of scene.children?.list ?? []) {
    const item = object as Phaser.GameObjects.Image;
    const name = item.frame?.name;
    if (
      !item.active ||
      !item.visible ||
      item.alpha <= 0 ||
      typeof name !== 'string' ||
      !candidates.has(name) ||
      !item.getBounds
    )
      continue;
    const bounds = item.getBounds();
    if (
      bounds.right >= camera.worldView.left &&
      bounds.left <= camera.worldView.right &&
      bounds.bottom >= camera.worldView.top &&
      bounds.top <= camera.worldView.bottom
    )
      names.add(name);
  }
  return names;
}

function chooseOptional(scene: Phaser.Scene, visible: boolean, heroGroup: string): void {
  if (!index) return;
  const candidates = new Set(
    Object.values(index.pages).flatMap((images) =>
      images.filter((image) => !image.persistent).flatMap((image) => Object.keys(image.frames)),
    ),
  );
  const names = parked || !visible ? new Set<string>() : visibleFrames(scene, candidates);
  const visibleNow = new Set<string>();
  if (visible) {
    for (const [key, images] of Object.entries(index.pages)) {
      if (!scene.textures.exists(key)) continue;
      for (const image of images) {
        if (!image.optional && (image.persistent || Object.keys(image.frames).some((name) => names.has(name))))
          visibleNow.add(image.img);
      }
    }
  }
  // Keep already attached sheets during a boss zoom-out. Their frames are parked on the base pages.
  if (!parked) {
    visibleWanted.clear();
    for (const name of visibleNow) visibleWanted.add(name);
    for (const pg of pages.values()) {
      for (const att of [...pg.att]) if (!att.optional && !visibleWanted.has(att.img)) detachOptional(pg, att);
    }
  }
  const groups = new Set<string>();
  for (const images of Object.values(index.pages))
    for (const image of images)
      if (image.optional && image.group && Object.keys(image.frames).some((name) => names.has(name)))
        groups.add(image.group);
  const wanted = new Set<string>();
  // Cancelled fetches and bitmaps already queued for upload occupy their reservation until they settle and close.
  let remaining = HD_OPTIONAL_BUDGET;
  for (const request of optionalRequests.values()) remaining -= request.bytes;
  const eligible: { image: HdImage; priority: number }[] = [];
  for (const [key, images] of Object.entries(index.pages)) {
    if (!scene.textures.exists(key)) continue;
    for (const image of images) {
      if (!image.optional) continue;
      const frameVisible = Object.keys(image.frames).some((name) => names.has(name));
      if (!(frameVisible || (image.group && groups.has(image.group)))) continue;
      if (now < (failed.get(image.img)?.at ?? 0)) continue;
      const priority = image.group === heroGroup && heroGroup ? 0 : frameVisible ? 1 : 2;
      eligible.push({ image, priority });
    }
  }
  eligible.sort((a, b) => a.priority - b.priority);
  for (const { image } of eligible) {
    const pending = optionalRequests.get(image.img);
    if (pending) {
      if (!pending.cancelled) wanted.add(image.img);
      continue;
    }
    const bytes = image.w * index.k * image.h * index.k * 4;
    if (bytes > remaining) continue;
    remaining -= bytes;
    wanted.add(image.img);
  }
  optionalWanted.clear();
  for (const img of wanted) optionalWanted.add(img);
  for (const pg of pages.values()) {
    for (const att of [...pg.att]) if (att.optional && !wanted.has(att.img)) detachOptional(pg, att);
    for (const img of pg.asked) {
      if (optionalRequests.has(img) && !wanted.has(img)) {
        optionalRequests.get(img)!.cancelled = true;
      }
    }
  }
}

function validIndex(ix: unknown): ix is HdIndex {
  const i = ix as HdIndex | null;
  return !!i && typeof i.k === 'number' && i.k >= 1 && typeof i.minLines === 'number' && !!i.pages;
}

function point(f: Frame, tex: Phaser.Textures.Texture, [si, x, y]: [number, number, number]): void {
  f.source = tex.source[si];
  f.sourceIndex = si;
  f.setCutPosition(x, y);
  // The railway's two subframes share the toy train's source, including after optional sheets are reindexed.
  if (f.name === 'toy_train') {
    const frames = tex.frames as Record<string, Frame | undefined>;
    const engine = frames.train_engine;
    const car = frames.train_car;
    if (engine && car) {
      point(engine, tex, [si, x, y]);
      point(car, tex, [si, x + engine.cutWidth, y]);
    }
  }
}

/**
 * Bring the HD set in line with the drawing buffer. Called after every atlas page lands and from the character sweep
 * (each second from the world and the meadow, with that scene's camera zoom; only HD_PARK_SCENE's zoom parks). Wanted when the renderer is WebGL, the
 * applied buffer has settled at the HD tier and at least minLines lines.
 */
export function syncHd(scene: Phaser.Scene, zoom?: number, heroGroup = ''): void {
  const game = scene.sys.game;
  if (!game) return;
  now = game.loop?.time ?? now;
  const tier = assetTierFor(game);
  const gl = !!(scene.sys.renderer as { gl?: unknown } | null)?.gl;
  const minLines = Math.max(HD_FLOOR, index?.minLines ?? 0);
  if (!gl || !tier.ready || tier.tier !== 'hd' || tier.height < minLines) {
    if (active || pages.size) detachAll();
    active = false;
    return;
  }
  if (active && activeGeneration !== tier.generation) {
    detachAll();
    active = false;
  }
  lastScene = scene;
  if (index === undefined) {
    if (!asking && now >= indexAt) {
      asking = true;
      const generation = tier.generation;
      void getJson<unknown>(`${BASE}hd/index.json`).then((ix) => {
        asking = false;
        const current = assetTierFor(game);
        if (!current.ready || current.tier !== 'hd' || current.generation !== generation) return;
        if (validIndex(ix)) index = ix;
        else if (indexTries < HD_RETRY_MS.length) indexAt = now + (HD_RETRY_MS[indexTries++] ?? 0);
        else index = null;
        if (index && lastScene) syncHd(lastScene);
      });
    }
    return;
  }
  if (!index) return;
  active = true;
  activeGeneration = tier.generation;
  const key = scene.sys.settings?.key;
  const worldKey = key === 'World' || key === 'Meet';
  const manager = game.scene;
  const worldActive = manager ? manager.isActive('World') || manager.isActive('Meet') : worldKey;
  const owner = worldKey && (!manager || (manager.isActive(key) && manager.getScene(key) === scene));
  if (zoom !== undefined && owner && key === HD_PARK_SCENE) {
    if (zoom < HD_PARK_ZOOM - HD_PARK_SLACK) park(true);
    else if (zoom > HD_PARK_ZOOM + HD_PARK_SLACK) park(false);
  }
  if (!owner) return;
  chooseOptional(scene, worldActive, heroGroup);
  for (const key of Object.keys(index.pages)) if (scene.textures.exists(key)) want(scene, key);
}

function want(scene: Phaser.Scene, key: string): void {
  if (!index) return;
  const tex = scene.textures.get(key);
  let pg = pages.get(key);
  if (pg && pg.tex !== tex) {
    hdForget(key);
    pg = undefined;
  }
  if (!pg) {
    pg = { tex, base: tex.source.length, att: [], asked: new Set(), live: true };
    pages.set(key, pg);
  }
  const k = index.k;
  for (const im of index.pages[key] ?? []) {
    if (im.optional ? !optionalWanted.has(im.img) : !visibleWanted.has(im.img)) continue;
    if (im.optional && optionalRequests.has(im.img)) continue;
    if (pg.asked.has(im.img) || now < (failed.get(im.img)?.at ?? 0)) continue;
    pg.asked.add(im.img);
    const page = pg;
    const generation = assetTierFor(scene.sys.game).generation;
    const request: OptionalRequest = { bytes: im.w * k * im.h * k * 4, cancelled: false };
    if (im.optional) optionalRequests.set(im.img, request);
    void getBitmap(`${BASE}hd/${im.img}`).then((bmp) => {
      const tier = assetTierFor(scene.sys.game);
      if (!tier.ready || tier.tier !== 'hd' || tier.generation !== generation || !page.live) {
        if (im.optional && optionalRequests.get(im.img) === request) optionalRequests.delete(im.img);
        page.asked.delete(im.img);
        bmp?.close();
        return;
      }
      if (
        im.optional &&
        (request.cancelled || optionalRequests.get(im.img) !== request || !optionalWanted.has(im.img))
      ) {
        if (optionalRequests.get(im.img) === request) optionalRequests.delete(im.img);
        page.asked.delete(im.img);
        bmp?.close();
        return;
      }
      // a missing or undecodable picture is asked for again after a wait (HD_RETRY_MS), then never; one of the wrong
      // size never again: its frames stay 1x meanwhile
      if (!bmp || bmp.width !== im.w * k || bmp.height !== im.h * k) {
        if (im.optional) optionalRequests.delete(im.img);
        bmp?.close();
        page.asked.delete(im.img);
        const tries = (failed.get(im.img)?.tries ?? 0) + 1;
        const wait = bmp ? undefined : HD_RETRY_MS[tries - 1];
        failed.set(im.img, { tries, at: wait === undefined ? Number.POSITIVE_INFINITY : now + wait });
        return;
      }
      failed.delete(im.img);
      if (!page.live) {
        if (im.optional) optionalRequests.delete(im.img);
        bmp.close();
        return;
      }
      queueUpload(() => {
        const current = assetTierFor(scene.sys.game);
        if (
          !current.ready ||
          current.tier !== 'hd' ||
          current.generation !== generation ||
          !page.live ||
          (!im.optional && !visibleWanted.has(im.img))
        ) {
          if (im.optional && optionalRequests.get(im.img) === request) optionalRequests.delete(im.img);
          page.asked.delete(im.img);
          bmp.close();
          return;
        }
        if (
          im.optional &&
          (request.cancelled || optionalRequests.get(im.img) !== request || !optionalWanted.has(im.img))
        ) {
          if (optionalRequests.get(im.img) === request) optionalRequests.delete(im.img);
          page.asked.delete(im.img);
          bmp.close();
          return;
        }
        if (im.optional) optionalRequests.delete(im.img);
        attach(page, im, bmp);
      });
    });
  }
}

function attach(pg: Page, im: HdImage, bmp: ImageBitmap): void {
  if (!pg.live || latched || !pg.tex.manager) {
    bmp.close();
    return;
  }
  const tex = pg.tex;
  const src = new Phaser.Textures.TextureSource(tex, bmp as unknown as HTMLImageElement, im.w, im.h);
  tex.source.push(src);
  const si = tex.source.length - 1;
  const moved: Moved[] = [];
  for (const [name, [x, y, w, h]] of Object.entries(im.frames)) {
    if (hdNever(name)) continue;
    const f = (tex.frames as Record<string, Frame | undefined>)[name];
    // only a frame still on its 1x page with the same cut size: a repacked 1x page or a stale HD set stays 1x
    if (!f || f.sourceIndex >= pg.base || f.cutWidth !== w || f.cutHeight !== h) continue;
    const m: Moved = { frame: f, lo: [f.sourceIndex, f.cutX, f.cutY], hi: [si, x, y] };
    if (!parked) point(f, tex, m.hi);
    moved.push(m);
  }
  const bytes = bmp.width * bmp.height * 4;
  art.bytes.hd += bytes;
  pg.att.push({ img: im.img, optional: !!im.optional, src, bmp, bytes, moved });
}

/** Remove one optional source and retarget later sources without disturbing the eager atlas pictures. */
function detachOptional(pg: Page, att: Attached): void {
  const tex = pg.tex;
  const at = tex.source.indexOf(att.src);
  for (const move of att.moved) if (tex.manager) point(move.frame, tex, move.lo);
  if (at >= 0) {
    tex.source.splice(at, 1);
    for (const other of pg.att) {
      if (other === att) continue;
      for (const move of other.moved) {
        if (move.hi[0] <= at) continue;
        move.hi[0]--;
        if (move.frame.source === other.src) point(move.frame, tex, move.hi);
      }
    }
  }
  pg.att.splice(pg.att.indexOf(att), 1);
  pg.asked.delete(att.img);
  att.src.destroy();
  att.bmp.close();
  art.bytes.hd -= att.bytes;
}

function park(on: boolean): void {
  if (on === parked) return;
  parked = on;
  for (const pg of pages.values())
    for (const a of pg.att) for (const m of a.moved) point(m.frame, pg.tex, on ? m.lo : m.hi);
}

/** Every HD picture of one page goes together: frames back on the 1x page, sources truncated, freed and uncounted. */
function detachPage(pg: Page): void {
  pg.live = false;
  const tex = pg.tex;
  for (const a of pg.att) for (const m of a.moved) if (tex.manager) point(m.frame, tex, m.lo);
  if (tex.source) tex.source.length = Math.min(tex.source.length, pg.base);
  for (const a of pg.att) {
    a.src.destroy();
    a.bmp.close();
    art.bytes.hd -= a.bytes;
  }
  pg.att = [];
}

function detachAll(): void {
  optionalWanted.clear();
  visibleWanted.clear();
  for (const request of optionalRequests.values()) request.cancelled = true;
  for (const pg of pages.values()) detachPage(pg);
  pages.clear();
}

/** The 1x page is about to be removed (unloadAtlas): its HD pictures go first, and their bytes with them. */
export function hdForget(key: string): void {
  const pg = pages.get(key);
  if (!pg) return;
  for (const img of pg.asked) {
    const request = optionalRequests.get(img);
    if (request) request.cancelled = true;
  }
  detachPage(pg);
  pages.delete(key);
}

/** For the debug overlay and the proofs. */
export function hdState(): { index: boolean; latched: boolean; parked: boolean; pages: Record<string, number> } {
  const out: Record<string, number> = {};
  for (const [k, pg] of pages) out[k] = pg.att.reduce((n, a) => n + a.moved.length, 0);
  return { index: !!index, latched, parked, pages: out };
}
(globalThis as { __hdState?: typeof hdState }).__hdState = hdState;

/** Tests only: forget the index and every page (sources are not touched). */
export function resetHd(): void {
  index = undefined;
  asking = false;
  lastScene = null;
  active = false;
  activeGeneration = -1;
  latched = false;
  parked = false;
  now = 0;
  indexTries = 0;
  indexAt = 0;
  failed.clear();
  optionalWanted.clear();
  visibleWanted.clear();
  optionalRequests.clear();
  pages.clear();
}
