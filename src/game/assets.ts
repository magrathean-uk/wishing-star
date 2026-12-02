// Art loading: atlases decoded off the main thread, one upload a frame, with coded stand-ins for anything not drawn yet.
import Phaser from 'phaser';
import { hdForget, syncHd } from './hdAtlas.ts';
import { type PortraitAtlasSize, portraitAtlasMatchesSize } from './stageArt.ts';
import { generatedCanvas } from './denseCanvas.ts';

export const BASE = `${import.meta.env.BASE_URL}assets/`;

/**
 * The Magrathean mark (the website's white logo) for the title's watermark: G's own brand, not show art. `size` is its
 * height on the 1920 x 1080 game screen (the SVG is drawn at twice that, crisp on the largest drawing buffer); `alpha`
 * keeps it a light watermark.
 */
export const BRAND = { key: 'brand_magrathean', url: `${BASE}brand/magrathean.svg`, size: 72, alpha: 0.45 };

export interface AnimSetDef {
  group: string;
  tall: number;
  w: number;
  h: number;
  footY: number;
  px: number;
  clips: Record<string, Record<string, string[]>>;
  /** Seconds per frame and foot contacts; a facing may override contacts when its drawings differ. */
  timing?: Record<
    string,
    {
      durs: number[];
      dursByFacing?: Partial<Record<'down' | 'side' | 'up', number[]>>;
      step?: number[];
      stepByFacing?: Partial<Record<'down' | 'side' | 'up', number[]>>;
    }
  >;
}
interface CharIndex {
  groups: Record<string, string[]>;
  /** pages a character needs only while played as the hero, with the frame names on them */
  lazy?: Record<string, { pages: string[]; frames: string[] }>;
  sets: Record<string, AnimSetDef>;
}
/** Talk box portraits (tools/art/portraits.ts): idle and talk facing down, enlarged from the masters, one page each. */
export interface PortraitDef {
  page: string;
  w: number;
  h: number;
  footY: number;
  px: number;
  clips: Record<string, Record<string, string[]>>;
}
/** portraits/index.json: the talk box sets, and the menu figures by world set id (portraits.ts --menu). */
export interface PortraitIndex {
  sets: Record<string, PortraitDef>;
  menu?: Record<string, PortraitDef>;
  stage?: Record<string, PortraitDef>;
}
interface AtlasIndex {
  items: string[];
  objects: string[];
  ui: string[];
  frames: Record<string, Record<string, [number, number]>>;
}
interface GroundIndex {
  chunk: number;
  /** px of a dense chunk, drawn over the same `chunk` world px; only buffers of 1440 lines or more load them */
  hdChunk?: number;
  /** hd: set to the folder (under ground/) of its dense chunks, for the outdoor areas */
  areas: Record<string, { cw: number; ch: number; sets: string[]; hd?: Record<string, string> }>;
}

export const art = {
  chars: { groups: {}, sets: {} } as CharIndex,
  portraits: { sets: {} } as PortraitIndex,
  atlas: { items: [], objects: [], ui: [], frames: {} } as AtlasIndex,
  ground: { chunk: 1024, areas: {} } as GroundIndex,
  /** frame name to atlas page key, for items, objects and ui */
  where: {} as Record<string, string>,
  /**
   * package 67: frame name to page for world objects only. Some names are both an item icon and a furniture picture
   * (chest): the bag and menus show the icon (where), the world shows the furniture (objWhere), whichever page
   * loads first.
   */
  objWhere: {} as Record<string, string>,
  /** resident texture bytes by kind, for the frame gate */
  bytes: { chars: 0, ground: 0, other: 0, hd: 0 },
  /** item names with a 256 px picture of their own in icons/ (tools/art/icons.ts), for draws over ICON2_MIN px */
  icons2: new Set<string>(),
  /** Larger item stickers, fetched only for visible large pictures. */
  iconsDense: new Set<string>(),
  /** Journal objects use their own native aspect ratios. */
  iconsJournal: {} as Record<string, [number, number]>,
  iconsJournalLogical: {} as Record<string, [number, number]>,
  /** Face stickers have their own manifest so item art can be rebuilt independently. */
  faces2: new Set<string>(),
  facePx: 0,
  /** Optional 2x versions of the existing talk atlas pages, in their original logical coordinates. */
  portraitDense: {} as Record<string, { w: number; h: number }>,
};

export async function getJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}
export async function getBitmap(url: string): Promise<ImageBitmap | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return await createImageBitmap(await r.blob());
  } catch {
    return null;
  }
}

/** Read the index files. Missing ones mean "no art yet": the game runs on stand-ins. */
export async function loadIndexes(): Promise<void> {
  const [c, a, g, p, i, f, d, id, journal] = await Promise.all([
    getJson<CharIndex>(`${BASE}chars/index.json`),
    getJson<AtlasIndex>(`${BASE}atlas/index.json`),
    getJson<GroundIndex>(`${BASE}ground/index.json`),
    getJson<PortraitIndex>(`${BASE}portraits/index.json`),
    getJson<{ px: number; names: string[] }>(`${BASE}icons/index.json`),
    getJson<{ px: number; names: string[] }>(`${BASE}icons/faces/index.json`),
    getJson<{ k: number; pages: Record<string, { w: number; h: number }> }>(`${BASE}portraits/dense/index.json`),
    getJson<{ px: number; names: string[] }>(`${BASE}icons/dense/index.json`),
    getJson<{ px: number; sizes: Record<string, [number, number]>; logical: Record<string, [number, number]> }>(
      `${BASE}icons/journal/index.json`,
    ),
  ]);
  if (c) art.chars = c;
  if (p) art.portraits = p;
  if (a) art.atlas = { ...art.atlas, ...a };
  if (g) art.ground = g;
  if (i) art.icons2 = new Set(i.names);
  art.iconsDense = new Set(
    id?.px === 384 && Array.isArray(id.names) ? id.names.filter((name) => typeof name === 'string') : [],
  );
  art.iconsJournal =
    journal?.px === 384 && journal.sizes && typeof journal.sizes === 'object'
      ? Object.fromEntries(
          Object.entries(journal.sizes).filter(
            ([name, size]) =>
              Array.isArray(journal.logical?.[name]) &&
              journal.logical[name]!.length === 2 &&
              journal.logical[name]!.every((value) => Number.isInteger(value) && value > 0) &&
              Array.isArray(size) &&
              size.length === 2 &&
              size.every((v) => Number.isInteger(v) && v > 0 && v <= 384) &&
              Math.max(...size) === 384,
          ),
        )
      : {};
  art.iconsJournalLogical =
    journal?.logical && typeof journal.logical === 'object'
      ? Object.fromEntries(
          Object.entries(journal.logical).filter(
            ([name, size]) =>
              !!art.iconsJournal[name] &&
              Array.isArray(size) &&
              size.length === 2 &&
              size.every((value) => Number.isInteger(value) && value > 0),
          ),
        )
      : {};
  const faces = f && Number.isInteger(f.px) && f.px >= 384 && Array.isArray(f.names) ? f : null;
  art.faces2 = new Set(faces?.names.filter((name) => typeof name === 'string') ?? []);
  art.facePx = faces?.px ?? 0;
  art.portraitDense = d?.k === 2 && d.pages ? d.pages : {};
}

// ---------------------------------------------------------------- one upload a frame

type Job = () => void;
const uploads: Job[] = [];
/** Call once a frame: hands at most one decoded picture to the GPU. */
export function pumpUploads(): void {
  const job = uploads.shift();
  if (job) job();
}
/** Queue one GPU upload behind the others (one a frame). */
export function queueUpload(job: Job): void {
  uploads.push(job);
}
export function uploadsWaiting(): number {
  return uploads.length;
}

const wanted = new Set<string>();
const loaded = new Set<string>();

/** Load an atlas page (image + Phaser JSON hash) without stalling a frame. */
export function loadAtlas(
  scene: Phaser.Scene,
  key: string,
  dir: string,
  kind: keyof typeof art.bytes,
  done?: () => void,
  failed?: () => void,
): void {
  if (loaded.has(key) || wanted.has(key)) {
    if (loaded.has(key) && done) done();
    return;
  }
  wanted.add(key);
  void Promise.all([
    getBitmap(`${BASE}${dir}/${key}.webp`),
    getJson<PortraitAtlasSize>(`${BASE}${dir}/${key}.json`),
  ]).then(([bmp, json]) => {
    if (!bmp || !json || (dir === 'portraits' && !portraitAtlasMatchesSize(json, bmp.width, bmp.height))) {
      bmp?.close();
      wanted.delete(key);
      failed?.();
      return;
    }
    uploads.push(() => {
      if (!scene.sys.game || scene.textures.exists(key)) return;
      scene.textures.addAtlas(key, bmp as unknown as HTMLImageElement, json);
      art.bytes[kind] += bmp.width * bmp.height * 4;
      loaded.add(key);
      wanted.delete(key);
      syncHd(scene);
      // a burst of new faces (one cutscene's cast after another's) frees the last cast now, not a second later
      if (kind === 'chars') sweepChars(scene, heroSet);
      if (done) done();
    });
  });
}
export function unloadAtlas(scene: Phaser.Scene, key: string, kind: keyof typeof art.bytes): void {
  if (!loaded.has(key)) return;
  forgetPortraitDensity(key);
  const t = scene.textures.get(key);
  const img = t.getSourceImage() as { width: number; height: number };
  art.bytes[kind] -= img.width * img.height * 4;
  hdForget(key);
  scene.textures.remove(key);
  loaded.delete(key);
}
export function isLoaded(key: string): boolean {
  return loaded.has(key);
}

/** What is resident now, page by page, for the frame gate's breakdown. */
export function residentReport(scene: Phaser.Scene): { pages: [string, number][]; pins: string[]; chunks: number } {
  const pages: [string, number][] = [];
  for (const key of loaded) {
    if (!scene.textures.exists(key)) continue;
    const img = scene.textures.get(key).getSourceImage() as { width: number; height: number };
    pages.push([key, img.width * img.height * 4]);
  }
  let chunks = 0;
  for (const v of chunkState.values()) if (v === 2) chunks++;
  return { pages, pins: [...groupPins.keys()], chunks };
}
// the frame gate reads the breakdown from the page
(globalThis as { __artReport?: typeof residentReport }).__artReport = residentReport;

/** Items, objects and UI art: small, loaded once behind the loading screen. */
export function loadStaticAtlases(scene: Phaser.Scene, done: (ok: boolean) => void): void {
  const pages = [...art.atlas.items, ...art.atlas.objects, ...art.atlas.ui];
  let left = pages.length;
  if (left === 0) {
    done(true);
    return;
  }
  let failed = false;
  const finish = () => {
    if (--left === 0) done(!failed);
  };
  const start = (key: string, retry: boolean) =>
    loadAtlas(
      scene,
      key,
      'atlas',
      'other',
      () => {
        const obj = art.atlas.objects.includes(key);
        const items = art.atlas.frames.items ?? {};
        for (const name of scene.textures.get(key).getFrameNames()) {
          if (obj) art.objWhere[name] = key;
          if (!obj || !items[name]) art.where[name] = key;
        }
        finish();
      },
      () => {
        if (retry) start(key, false);
        else {
          failed = true;
          finish();
        }
      },
    );
  for (const key of pages) start(key, true);
}

// ---------------------------------------------------------------- characters, by group, on demand

const groupUse = new Map<string, number>();
/** Live puppets per group (shown or hidden): the sweep never frees a group anybody can still draw. */
const groupPins = new Map<string, number>();
/** Mark a character's group as held by a live puppet; returns the group, to give back with unpinChar. */
export function pinChar(setId: string): string {
  const group = art.chars.sets[setId]?.group ?? '';
  if (group) groupPins.set(group, (groupPins.get(group) ?? 0) + 1);
  return group;
}
export function unpinChar(group: string): void {
  if (!group) return;
  const n = (groupPins.get(group) ?? 0) - 1;
  if (n > 0) groupPins.set(group, n);
  else groupPins.delete(group);
}
/** The set played as the hero (its play-only pages load too); told by the sweep each second. */
let heroSet = '';
const lazyFrames = new Map<string, Set<string>>();
function lazyOf(group: string): { pages: string[]; frames: Set<string> } | null {
  const l = art.chars.lazy?.[group];
  if (!l) return null;
  let f = lazyFrames.get(group);
  if (!f) lazyFrames.set(group, (f = new Set(l.frames)));
  return { pages: l.pages, frames: f };
}
/** The pages a character cannot be drawn without (play-only pages are extra, except for the hero). */
function needed(group: string): string[] {
  const all = art.chars.groups[group] ?? [];
  const lazy = lazyOf(group);
  return lazy && group !== heroSet ? all.filter((p) => !lazy.pages.includes(p)) : all;
}
/** True when every page this character needs is resident (no load is started). */
export function charReady(setId: string): boolean {
  const set = art.chars.sets[setId];
  if (!set) return false;
  const pages = needed(set.group);
  return pages.length > 0 && pages.every((p) => loaded.has(p));
}
/** Make sure a character's pages are on their way; returns true when it can be drawn now. */
export function wantChar(scene: Phaser.Scene, setId: string): boolean {
  const set = art.chars.sets[setId];
  if (!set) return false;
  const pages = needed(set.group);
  let ready = pages.length > 0;
  for (const p of pages) {
    if (!loaded.has(p)) {
      ready = false;
      loadAtlas(scene, p, 'chars', 'chars');
    }
  }
  groupUse.set(set.group, scene.time.now);
  return ready;
}
/**
 * Drop character pages nobody can draw (no live puppet pins them) once resident character art passes maxBytes:
 * those not asked for in 20 s first, then, if still over, any unpinned one, oldest first. Pinned ones always stay.
 * Runs each second from the world and after every character page upload.
 */
export function sweepChars(scene: Phaser.Scene, keep: string, maxBytes = 88 * 1024 * 1024): void {
  syncHd(scene, scene.cameras?.main?.zoom, keep);
  if (keep !== heroSet) {
    // the hero she stopped playing never swings or fishes again until chosen: its play-only pages go
    for (const p of lazyOf(heroSet)?.pages ?? []) unloadAtlas(scene, p, 'chars');
    heroSet = keep;
    // the new hero's play-only pages come in now, before she swings or fishes
    for (const p of lazyOf(keep)?.pages ?? []) loadAtlas(scene, p, 'chars', 'chars');
  }
  if (art.bytes.chars < maxBytes) return;
  const now = scene.time.now;
  // a page that landed after its group was swept has no use time: it counts as long unused, so it is found too
  for (const [group, pages] of Object.entries(art.chars.groups))
    if (!groupUse.has(group) && pages.some((p) => loaded.has(p))) groupUse.set(group, 0);
  const free = [...groupUse.entries()]
    // a group asked for in the last 250 ms is being waited for (a cast about to start): never free it under them
    .filter(([g, t]) => g !== keep && !groupPins.has(g) && now - t > 250)
    .sort((a, b) => Number(now - b[1] > 20000) - Number(now - a[1] > 20000) || a[1] - b[1]);
  for (const [group] of free) {
    for (const p of art.chars.groups[group] ?? []) unloadAtlas(scene, p, 'chars');
    groupUse.delete(group);
    if (art.bytes.chars < maxBytes * 0.8) break;
  }
}
/**
 * The atlas page holding a character frame. A play-only frame whose page is not in yet is drawn with its stand-in
 * pose from the main page (that page is fetched now), so a puppet never blinks out.
 */
export function charPage(scene: Phaser.Scene, setId: string, frame: string): string | null {
  const set = art.chars.sets[setId];
  if (!set) return null;
  const lazy = lazyOf(set.group);
  if (lazy?.frames.has(frame)) for (const p of lazy.pages) loadAtlas(scene, p, 'chars', 'chars');
  for (const p of art.chars.groups[set.group] ?? []) if (loaded.has(p) && scene.textures.get(p).has(frame)) return p;
  return null;
}

// ---------------------------------------------------------------- talk portraits, one at a time

/** Portrait pages kept after their talk (the last few speakers come back line after line). */
const PORTRAITS_KEPT = 3;
const portraitUse = new Map<string, number>();
const portraitPins = new Map<string, number>();
const portraitFailed = new Set<string>();

type DensePortrait = { texture: Phaser.Textures.Texture; source: Phaser.Textures.TextureSource; bitmap: ImageBitmap };
const densePortraits = new Map<string, DensePortrait>();
const densePortraitPending = new Map<string, { cancelled: boolean }>();
const densePortraitFailed = new Set<string>();
const densePortraitOwners = new Map<string, Set<object>>();

/** Detach before the ordinary portrait page is freed, or when the drawing buffer is reduced. */
function forgetPortraitDensity(page: string): void {
  const pending = densePortraitPending.get(page);
  if (pending) pending.cancelled = true;
  const dense = densePortraits.get(page);
  if (!dense) return;
  const { texture, source, bitmap } = dense;
  const index = texture.source.indexOf(source);
  for (const frame of Object.values(texture.frames)) {
    if (frame.source !== source) continue;
    frame.source = texture.source[0]!;
    frame.sourceIndex = 0;
    frame.setCutPosition(frame.cutX, frame.cutY);
  }
  if (index >= 0) texture.source.splice(index, 1);
  art.bytes.other -= bitmap.width * bitmap.height * 4;
  source.destroy();
  bitmap.close();
  densePortraits.delete(page);
}

/** Demand the dense page only while a visible talk puppet owns its original page. */
export function syncPortraitDensity(scene: Phaser.Scene, page: string, owner: object, visible: boolean): void {
  let owners = densePortraitOwners.get(page);
  if (visible) {
    if (!owners) {
      owners = new Set();
      densePortraitOwners.set(page, owners);
    }
    owners.add(owner);
  } else {
    owners?.delete(owner);
    if (!owners?.size) densePortraitOwners.delete(page);
  }
  const size = art.portraitDense[page];
  const game = scene.sys.game;
  const eligible =
    !!size &&
    !!game &&
    (game.canvas?.height ?? 0) >= 1800 &&
    loaded.has(page) &&
    !!portraitPins.get(page) &&
    !!owners?.size &&
    scene.textures.exists(page);
  if (!eligible) {
    forgetPortraitDensity(page);
    return;
  }
  if (
    densePortraits.has(page) ||
    densePortraitPending.has(page) ||
    densePortraitFailed.has(page) ||
    densePortraitPending.size >= PORTRAITS_KEPT
  )
    return;
  const texture = scene.textures.get(page);
  if (texture.source[0]?.width !== size.w || texture.source[0]?.height !== size.h) return;
  const request = { cancelled: false };
  densePortraitPending.set(page, request);
  void getBitmap(`${BASE}portraits/dense/${page}.webp`).then((bitmap) => {
    if (densePortraitPending.get(page) !== request || request.cancelled) {
      if (densePortraitPending.get(page) === request) densePortraitPending.delete(page);
      bitmap?.close();
      return;
    }
    if (!bitmap || bitmap.width !== size.w * 2 || bitmap.height !== size.h * 2) {
      bitmap?.close();
      densePortraitPending.delete(page);
      densePortraitFailed.add(page);
      return;
    }
    queueUpload(() => {
      if (
        densePortraitPending.get(page) !== request ||
        request.cancelled ||
        !scene.sys.game ||
        (scene.sys.game.canvas?.height ?? 0) < 1800 ||
        !portraitPins.get(page) ||
        !densePortraitOwners.get(page)?.size ||
        !loaded.has(page) ||
        !scene.textures.exists(page) ||
        scene.textures.get(page) !== texture
      ) {
        if (densePortraitPending.get(page) === request) densePortraitPending.delete(page);
        bitmap.close();
        return;
      }
      densePortraitPending.delete(page);
      const source = new Phaser.Textures.TextureSource(texture, bitmap as unknown as HTMLImageElement, size.w, size.h);
      texture.source.push(source);
      const index = texture.source.length - 1;
      for (const frame of Object.values(texture.frames)) {
        if (frame.sourceIndex !== 0) continue;
        frame.source = source;
        frame.sourceIndex = index;
        frame.setCutPosition(frame.cutX, frame.cutY);
      }
      densePortraits.set(page, { texture, source, bitmap });
      art.bytes.other += bitmap.width * bitmap.height * 4;
    });
  });
}

/** The portrait page for a character once it is in (null while it loads, or when it has none: use the world frames). */
export function wantPortrait(scene: Phaser.Scene, setId: string): string | null {
  const p = art.portraits.sets[setId];
  if (!p || portraitFailed.has(p.page)) return null;
  portraitUse.set(p.page, scene.time.now);
  if (loaded.has(p.page)) return p.page;
  loadAtlas(
    scene,
    p.page,
    'portraits',
    'other',
    () => sweepPortraits(scene),
    () => portraitFailed.add(p.page),
  );
  return null;
}
export function pinPortrait(page: string): void {
  portraitPins.set(page, (portraitPins.get(page) ?? 0) + 1);
}
export function unpinPortrait(page: string): void {
  const n = (portraitPins.get(page) ?? 0) - 1;
  if (n > 0) portraitPins.set(page, n);
  else {
    portraitPins.delete(page);
    densePortraitOwners.delete(page);
    forgetPortraitDensity(page);
  }
}
/** Free the portraits used longest ago beyond the few kept; never one on screen. */
function sweepPortraits(scene: Phaser.Scene): void {
  const resident = [...portraitUse.keys()].filter((k) => loaded.has(k));
  resident.sort((a, b) => portraitUse.get(a)! - portraitUse.get(b)!);
  let n = resident.length;
  for (const k of resident) {
    if (n <= PORTRAITS_KEPT) break;
    if (portraitPins.has(k)) continue;
    unloadAtlas(scene, k, 'other');
    portraitUse.delete(k);
    n--;
  }
}

// ---------------------------------------------------------------- ground chunks

const chunkState = new Map<string, number>(); // 1 loading, 2 ready

/**
 * Phaser wraps a power-of-two texture (a ground chunk) with REPEAT, so filtering at a chunk's edge blends in the
 * far side of the same chunk: a thin line at every seam. Clamp it instead (state put back as found).
 */
function clampEdges(scene: Phaser.Scene, key: string): void {
  const r = scene.sys.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const w = scene.textures.get(key).source[0]?.glTexture;
  if (!r || !('gl' in r) || !w) return;
  const gl = r.gl;
  w.wrapS = gl.CLAMP_TO_EDGE;
  w.wrapT = gl.CLAMP_TO_EDGE;
  const was = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
  gl.bindTexture(gl.TEXTURE_2D, w.webGLTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, was);
}
export function chunkKey(area: string, set: string, cx: number, cy: number, hd = false): string {
  return `gr_${area}_${set}${hd ? '@hd' : ''}_${cx}_${cy}`;
}
/** The folder (under ground/) of an area's dense set, when the index lists one. */
export function hdDir(area: string, set: string): string | undefined {
  return art.ground.areas[area]?.hd?.[set];
}
/**
 * Ask for a ground chunk: done(key) runs once it is on the GPU (one upload a frame). hd asks for the dense chunk the
 * index lists for the area and set; failed runs when the chunk cannot be had (missing or undecodable).
 */
export function wantChunk(
  scene: Phaser.Scene,
  area: string,
  set: string,
  cx: number,
  cy: number,
  done: (key: string) => void,
  opts: { hd?: boolean; failed?: () => void } = {},
): void {
  const dir = opts.hd ? hdDir(area, set) : `${area}/${set}`;
  if (!dir) {
    opts.failed?.();
    return;
  }
  const key = chunkKey(area, set, cx, cy, opts.hd);
  const st = chunkState.get(key);
  if (st === 2) {
    done(key);
    return;
  }
  if (st === 1) return;
  chunkState.set(key, 1);
  void getBitmap(`${BASE}ground/${dir}/${cx}_${cy}.webp`).then((bmp) => {
    if (!bmp) {
      chunkState.delete(key);
      opts.failed?.();
      return;
    }
    uploads.push(() => {
      if (!scene.sys.game) return;
      if (!scene.textures.exists(key)) {
        scene.textures.addImage(key, bmp as unknown as HTMLImageElement);
        clampEdges(scene, key);
        art.bytes.ground += bmp.width * bmp.height * 4;
      }
      chunkState.set(key, 2);
      done(key);
    });
  });
}
export function dropChunk(scene: Phaser.Scene, key: string): void {
  if (chunkState.get(key) !== 2) return;
  if (scene.textures.exists(key)) {
    const img = scene.textures.get(key).getSourceImage() as { width: number; height: number };
    art.bytes.ground -= img.width * img.height * 4;
    scene.textures.remove(key);
  }
  chunkState.delete(key);
}

// ---------------------------------------------------------------- large item icons, one file each

/** Icons drawn larger than this many px use the 256 px file instead of the 96 px atlas frame. */
export const ICON2_MIN = 120;
/** A failed fetch or decode may be asked for again this long after it failed (game clock, ms), at most ICON2_TRIES times in all. */
export const ICON2_RETRY_MS = 30_000;
export const ICON2_TRIES = 3;
/** 1 loading, 2 on the GPU, 3 failed (the atlas frame stays until a retry is due, then for good) */
const icon2State = new Map<string, 1 | 2 | 3>();
const icon2Fails = new Map<string, { n: number; at: number }>();
/** who waits for each icon: one waiter per owner (an image), so a redraw every frame replaces its waiter */
const icon2Waiting = new Map<string, Map<object, (key: string) => void>>();
/** the game the state belongs to; a destroyed game (or a new one) starts from nothing */
let icon2Game: Phaser.Game | null = null;
let icon2Bytes = 0;
function icon2Reset(): void {
  icon2State.clear();
  icon2Fails.clear();
  icon2Waiting.clear();
  art.bytes.other -= icon2Bytes;
  icon2Bytes = 0;
  icon2Game = null;
}
export function icon2Key(name: string): string {
  return `icon2:${name}`;
}
/** How many owners wait for this icon (tests). */
export function icon2Waiters(name: string): number {
  return icon2Waiting.get(name)?.size ?? 0;
}
/** Stop waiting for this icon on behalf of owner (an image that moved on to another item). */
export function dropIcon2Wait(name: string, owner: object): void {
  icon2Waiting.get(name)?.delete(owner);
}
/**
 * The 256 px picture of an item, for a draw over ICON2_MIN px: its texture key when it is on the GPU, else null.
 * A null asks for the file (once; one upload a frame) and done(key) runs when it lands, for every owner still
 * waiting then (each waiter checks that its own image is alive). Loaded icons are never removed (Phaser keeps no
 * count of the images that show a texture); all 223 are about 59 MB, counted in art.bytes.other. A missing or
 * undecodable file leaves the atlas frame; it is asked for again after ICON2_RETRY_MS, ICON2_TRIES times in all.
 */
export function wantIcon2(
  scene: Phaser.Scene,
  name: string,
  done?: (key: string) => void,
  owner: object | undefined = done,
): string | null {
  const face = art.faces2.has(name);
  if (!face && !art.icons2.has(name) && !art.iconsJournal[name]) return null;
  const game = scene.sys.game;
  if (!game) return null;
  if (icon2Game !== game) {
    icon2Reset();
    icon2Game = game;
    game.events?.once('destroy', () => {
      if (icon2Game === game) icon2Reset();
    });
  }
  const key = icon2Key(name);
  const st = icon2State.get(name);
  if (st === 2) return game.textures.exists(key) ? key : null;
  if (st === 3) {
    const f = icon2Fails.get(name);
    if (!f || f.n >= ICON2_TRIES || game.loop.time - f.at < ICON2_RETRY_MS) return null;
  }
  if (done && owner) {
    let w = icon2Waiting.get(name);
    if (!w) icon2Waiting.set(name, (w = new Map()));
    w.set(owner, done);
  }
  if (st === 1) return null;
  icon2State.set(name, 1);
  const picture = async (): Promise<ImageBitmap | null> => {
    const size = art.iconsJournal[name];
    if (!face && size) {
      const journalImage = await getBitmap(`${BASE}icons/journal/${name}.webp`);
      if (journalImage && journalImage.width === size[0] && journalImage.height === size[1]) return journalImage;
      journalImage?.close();
    }
    if (!face && art.iconsDense.has(name)) {
      const dense = await getBitmap(`${BASE}icons/dense/${name}.webp`);
      if (dense && dense.width === 384 && dense.height === 384) return dense;
      dense?.close();
    }
    return getBitmap(`${BASE}icons/${face ? 'faces/' : ''}${name}.webp`);
  };
  void picture().then((bmp) => {
    if (icon2Game !== game) {
      bmp?.close();
      return;
    }
    if (!bmp || (face && (bmp.width !== art.facePx || bmp.height !== art.facePx))) {
      bmp?.close();
      const f = icon2Fails.get(name);
      icon2Fails.set(name, { n: (f?.n ?? 0) + 1, at: game.loop.time });
      icon2State.set(name, 3);
      icon2Waiting.delete(name);
      return;
    }
    uploads.push(() => {
      // the game was destroyed (or replaced) since: its textures are gone
      if (icon2Game !== game) {
        bmp.close();
        return;
      }
      if (game.textures.exists(key)) bmp.close();
      else {
        game.textures.addImage(key, bmp as unknown as HTMLImageElement);
        icon2Bytes += bmp.width * bmp.height * 4;
        art.bytes.other += bmp.width * bmp.height * 4;
      }
      icon2State.set(name, 2);
      icon2Fails.delete(name);
      const fns = [...(icon2Waiting.get(name)?.values() ?? [])];
      icon2Waiting.delete(name);
      for (const fn of fns) fn(key);
    });
  });
  return null;
}

// ---------------------------------------------------------------- stand-ins drawn in code

function hashHue(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((h >>> 0) % 360) / 360;
}

/** A labelled rounded box for an object or item that has no art yet. */
export function standIn(scene: Phaser.Scene, id: string, w: number, h: number, label = true): string {
  const key = `ph_${id}_${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  generatedCanvas(scene, key, w, h, (c) => {
    const col = Phaser.Display.Color.HSVToRGB(hashHue(id), 0.45, 0.85) as Phaser.Types.Display.ColorObject;
    c.fillStyle = `rgb(${col.r},${col.g},${col.b})`;
    c.strokeStyle = 'rgba(40,30,20,0.9)';
    c.lineWidth = 3;
    const r = Math.min(14, w / 4, h / 4);
    c.beginPath();
    c.roundRect(2, 2, w - 4, h - 4, r);
    c.fill();
    c.stroke();
    if (label && w >= 40) {
      c.fillStyle = 'rgba(30,20,10,0.9)';
      c.font = `600 ${Math.max(10, Math.min(15, w / 6))}px Nunito, sans-serif`;
      c.textAlign = 'center';
      const words = id.replace(/_/g, ' ').split(' ');
      words.forEach((word, i) => {
        c.fillText(word, w / 2, h / 2 + (i - (words.length - 1) / 2) * 14 + 4);
      });
    }
  });
  return key;
}

/** The frame to draw for a world object or item: real art when it exists, a stand-in otherwise. */
export function frameFor(scene: Phaser.Scene, name: string, w: number, h: number): { key: string; frame?: string } {
  const page = art.where[name];
  if (page) return { key: page, frame: name };
  return { key: standIn(scene, name, Math.max(16, Math.round(w)), Math.max(16, Math.round(h))) };
}
/** The frame for something standing in the world: its furniture picture first, then any art, then a stand-in. */
export function worldFrame(scene: Phaser.Scene, name: string, w: number, h: number): { key: string; frame?: string } {
  const page = art.objWhere[name];
  if (page) return { key: page, frame: name };
  return frameFor(scene, name, w, h);
}
/** The world picture of a placed thing: the furniture object it becomes, where that has its own name. */
export const PLACED_ART: Record<string, string> = { bed: 'bed_fixed' };
export function hasArt(name: string): boolean {
  return !!art.where[name];
}

/** A simple stand-in figure with real walking legs, for characters whose sheets are not in yet. */
export function standInFigure(scene: Phaser.Scene): string {
  const key = 'ph_figure';
  if (scene.textures.exists(key)) return key;
  const W = 96;
  const H = 144;
  const tex = generatedCanvas(scene, key, W * 8, H, (c) => {
    for (let f = 0; f < 8; f++) {
      const ox = f * W;
      const walk = f >= 2 && f < 6;
      const phase = f - 2;
      const up = f === 1 || f === 7 ? -3 : 0;
      c.save();
      c.translate(ox, up);
      c.lineWidth = 4;
      c.strokeStyle = '#fff';
      c.fillStyle = '#fff';
      // legs
      const l = walk ? [0, -10, 0, 10][phase]! : 0;
      c.fillStyle = '#5b6b8c';
      c.fillRect(30, 104 - Math.max(0, -l), 14, 34 + Math.min(0, l) + Math.max(0, -l) - (l < 0 ? 10 : 0));
      c.fillRect(52, 104 - Math.max(0, l), 14, 34 - (l > 0 ? 10 : 0));
      // body and head
      c.fillStyle = '#e9e4da';
      c.beginPath();
      c.roundRect(24, 62, 48, 50, 16);
      c.fill();
      c.beginPath();
      c.arc(48, 40, 30, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#2a2a33';
      if (f === 1) {
        c.fillRect(34, 38, 10, 3);
        c.fillRect(52, 38, 10, 3);
      } else {
        c.beginPath();
        c.arc(38, 38, 4, 0, Math.PI * 2);
        c.arc(58, 38, 4, 0, Math.PI * 2);
        c.fill();
      }
      c.beginPath();
      if (f >= 6) c.ellipse(48, 52, 6, f === 6 ? 6 : 3, 0, 0, Math.PI * 2);
      else c.arc(48, 50, 7, 0.15 * Math.PI, 0.85 * Math.PI);
      c.lineWidth = 3;
      c.strokeStyle = '#2a2a33';
      if (f >= 6) c.fill();
      else c.stroke();
      c.restore();
    }
  });
  for (let f = 0; f < 8; f++) tex.add(f, 0, f * W, 0, W, H);
  return key;
}
