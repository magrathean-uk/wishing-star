// Art loading: atlases decoded off the main thread, one upload a frame, with coded stand-ins for anything not drawn yet.
import Phaser from 'phaser';
import { guestBuild, threeView } from './viewMode.ts';
import assetAliases from './assetAliases.json';
import { hdForget, syncHd } from './hdAtlas.ts';
import { type PortraitAtlasSize, portraitAtlasMatchesSize, TITLE_CAST_PAGE, TITLE_STAGE_CAST } from './stageArt.ts';
import { generatedCanvas } from './denseCanvas.ts';
import { PAINTED_BUILDINGS } from './world/buildingArt.ts';
import { AssetQueue, type AssetPriority, type AssetTicket } from './assetQueue.ts';
import { assetTierFor } from './assetTier.ts';
import { areaPages, readAreaCatalog, readAssetVariants, type AreaCatalog, type AssetVariants } from './assetCatalog.ts';

export const BASE = `${import.meta.env.BASE_URL}assets/`;
// Two editions may share the large classic bitmaps. Their atlas indexes
// always stay beside their own game, so character IDs cannot cross over.
export const pictures = guestBuild && import.meta.env.VITE_SHARED_ART === '1' ? '../assets/' : BASE;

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

/** `absent` runs when the server answers that there is no such file (404), as opposed to a request that failed. */
export async function getJson<T>(url: string, absent?: () => void): Promise<T | null> {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (r.status === 404) absent?.();
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

// A warm-up may have become the active destination (or been abandoned)
// while a request was in flight. Retry each interrupted file at most once.
async function fetchAreaFile(
  url: string,
  options: RequestInit,
  needed: () => boolean,
  again?: () => void,
): Promise<Response> {
  try {
    const response = await fetch(url, options);
    if (response.ok || response.status < 500 || options.signal?.aborted || !needed()) return response;
  } catch (error) {
    if (options.signal?.aborted || !needed()) throw error;
  }
  again?.();
  return fetch(url, options);
}

/** A download that receives nothing for this long is given up. One that is only slow is left to finish. */
const DOWNLOAD_STALL_MS = 20_000;

/** The signal ends with `outer`, or when `moved` has not been called for DOWNLOAD_STALL_MS. */
function watchDownload(outer: AbortSignal): { signal: AbortSignal; moved(): void; stop(): void } {
  const watch = new AbortController();
  const abort = () => watch.abort();
  let timer = setTimeout(abort, DOWNLOAD_STALL_MS);
  if (outer.aborted) abort();
  else outer.addEventListener('abort', abort, { once: true });
  return {
    signal: watch.signal,
    moved: () => {
      clearTimeout(timer);
      timer = setTimeout(abort, DOWNLOAD_STALL_MS);
    },
    stop: () => {
      clearTimeout(timer);
      outer.removeEventListener('abort', abort);
    },
  };
}

/** Read a picture piece by piece, so that each piece shows the download is still moving. */
async function readPicture(response: Response, moved: () => void): Promise<Blob> {
  const reader = response.body?.getReader();
  if (!reader) return response.blob();
  const parts: BlobPart[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    moved();
    parts.push(value);
  }
  return new Blob(parts, { type: response.headers.get('content-type') ?? '' });
}

export async function getBitmap(url: string, needed?: () => boolean): Promise<ImageBitmap | null> {
  try {
    const path = url.startsWith(BASE) ? url.slice(BASE.length) : '';
    const canonical = (assetAliases.aliases as Record<string, string>)[path];
    const target = path ? pictures + (canonical ?? path) : url;
    const r = await (needed ? fetchAreaFile(target, {}, needed) : fetch(target));
    if (!r.ok) return null;
    return await createImageBitmap(await r.blob());
  } catch {
    return null;
  }
}

/** Pauses before the second and the third try of an index file, in ms. */
const INDEX_RETRY_MS: readonly number[] = [300, 1000];
/**
 * Nothing asks for an index again after start-up, so one dropped request must not decide the whole session. An
 * optional index may be left out on purpose: a 404 for one is the answer, and start-up does not wait to ask again.
 */
async function readIndex<T>(path: string, need: 'required' | 'optional' = 'required'): Promise<T | null> {
  const answer = { absent: false };
  const ask = () =>
    getJson<T>(BASE + path, () => {
      answer.absent = need === 'optional';
    });
  let index = await ask();
  for (const wait of INDEX_RETRY_MS) {
    if (index || answer.absent) break;
    await new Promise((resolve) => setTimeout(resolve, wait));
    index = await ask();
  }
  if (!index) console.warn(`Could not load ${path}`);
  return index;
}

/**
 * Read the index files. False when one that the game cannot be drawn without (characters, atlas, ground) did not
 * arrive. A missing portrait or icon index only means the smaller pictures are used.
 */
export async function loadIndexes(): Promise<boolean> {
  const [c, a, g, p, i, f, journal] = await Promise.all([
    readIndex<CharIndex>('chars/index.json'),
    readIndex<AtlasIndex>('atlas/index.json'),
    readIndex<GroundIndex>('ground/index.json'),
    readIndex<PortraitIndex>('portraits/index.json', 'optional'),
    readIndex<{ px: number; names: string[] }>('icons/index.json', 'optional'),
    readIndex<{ px: number; names: string[] }>('icons/faces/index.json', 'optional'),
    readIndex<{ px: number; sizes: Record<string, [number, number]>; logical: Record<string, [number, number]> }>(
      'icons/journal/index.json',
      'optional',
    ),
  ]);
  if (c) art.chars = c;
  if (p) art.portraits = p;
  if (a) {
    art.atlas = { ...art.atlas, ...a };
  }
  if (g) art.ground = g;
  if (i) art.icons2 = new Set(i.names);
  art.iconsDense = new Set();
  iconDenseEpoch++;
  iconDenseIndex = undefined;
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
  art.portraitDense = {};
  denseIndex = undefined;
  return !!(c && a && g);
}

// ---------------------------------------------------------------- one upload a frame

type Job = () => void;
const uploads: Job[] = [];
const atlasQueue = new AssetQueue<ImageBitmap, void>(3, 96 * 1024 * 1024, 8 * 1024 * 1024);
let preferAtlas = true;

/** Call once a frame. Prefetch uploads are held until a transition or explicit idle budget. */
export function pumpUploads(options: { allowPrefetch?: boolean; maxBytes?: number } = {}): void {
  // Demand is never restricted by the speculative upload byte cap.
  if (preferAtlas || !uploads.length) {
    if (atlasQueue.pump({ allowPrefetch: false })) {
      preferAtlas = false;
      return;
    }
  }
  const job = uploads.shift();
  if (job) {
    preferAtlas = true;
    job();
    return;
  }
  if (atlasQueue.pump({ allowPrefetch: false })) return;
  if (options.allowPrefetch && !atlasQueue.pump(options)) pumpGroundPrefetch(options.maxBytes);
}
export function queueUpload(job: Job): void {
  uploads.push(job);
}
export function uploadsWaiting(): number {
  const stats = atlasQueue.stats();
  return uploads.length + stats.ready;
}

type AtlasJson = PortraitAtlasSize & { frames?: Record<string, unknown> };
type AtlasKind = keyof typeof art.bytes;
interface PendingAtlas {
  game: Phaser.Game;
  dir: string;
  priority: AssetPriority;
  abort: AbortController;
  consumers: Set<AtlasConsumer>;
  ticket?: AssetTicket<void>;
  /** The picture has left the queue and is being downloaded. */
  started?: boolean;
}
interface AtlasConsumer {
  resolve(): void;
  reject(error: Error): void;
}
const pendingAtlases = new Map<string, PendingAtlas>();
const loaded = new Set<string>();
const atlasBitmaps = new Map<string, { bitmap: ImageBitmap; game: Phaser.Game; kind: AtlasKind }>();
const trackedGames = new WeakSet<Phaser.Game>();
const areaPins = new Map<string, Set<object>>();
let variants: AssetVariants = {};
let variantsRead: Promise<void> | undefined;
let catalog: AreaCatalog | null | undefined;
let catalogRead: Promise<AreaCatalog | null> | undefined;

/** Catalogue and variant manifests are fetched only when a consumer asks for them. */
export function loadAreaCatalog(): Promise<AreaCatalog | null> {
  if (catalog !== undefined) return Promise.resolve(catalog);
  return (catalogRead ??= getJson<unknown>(`${BASE}atlas/area-index.json`).then((value) => {
    const next = readAreaCatalog(value);
    if (next) {
      catalog = next;
      // Object frame names and source pages remain available before their images are fetched.
      for (const [name, frame] of Object.entries(next.frames)) {
        art.objWhere[name] = frame.sourcePage;
        if (!art.atlas.frames.items?.[name]) art.where[name] = frame.sourcePage;
      }
    }
    catalogRead = undefined;
    return next;
  }));
}

/** Install a validated optional AVIF mapping; absent or invalid variants retain the WebP path. */
export function loadAssetVariants(): Promise<void> {
  return (variantsRead ??= getJson<unknown>(`${BASE}variants/index.json`).then((value) => {
    variants = readAssetVariants(value);
    if (!value) variantsRead = undefined;
  }));
}

async function bitmapFor(
  path: string,
  width: number,
  height: number,
  signal: AbortSignal,
  needed: () => boolean,
): Promise<ImageBitmap> {
  const alternative = variants[path];
  for (const candidate of alternative ? [alternative, path] : [path]) {
    const watch = watchDownload(signal);
    try {
      const options = { signal: watch.signal };
      const response =
        candidate === path
          ? await fetchAreaFile(pictures + candidate, options, needed, watch.moved)
          : await fetch(pictures + candidate, options);
      if (!response.ok) continue;
      const picture = await readPicture(response, watch.moved);
      watch.stop();
      const bitmap = await createImageBitmap(picture);
      if (signal.aborted) {
        bitmap.close();
        throw new Error('Asset request cancelled');
      }
      if (bitmap.width !== width || bitmap.height !== height) {
        bitmap.close();
        continue;
      }
      return bitmap;
    } catch (error) {
      if (signal.aborted) throw error;
    } finally {
      watch.stop();
    }
  }
  throw new Error('Could not decode atlas');
}

/** Retire this game's pending and resident images if a game instance is replaced. */
function trackAtlasGame(game: Phaser.Game): void {
  if (trackedGames.has(game)) return;
  trackedGames.add(game);
  game.events?.once('destroy', () => {
    for (const [key, entry] of pendingAtlases) {
      if (entry.game !== game) continue;
      entry.abort.abort();
      entry.ticket?.cancel();
      for (const consumer of entry.consumers) consumer.reject(new Error('Game is unavailable'));
      entry.consumers.clear();
      pendingAtlases.delete(key);
    }
    for (const [key, entry] of atlasBitmaps) {
      if (entry.game !== game) continue;
      forgetPortraitDensity(key);
      hdForget(key);
      if (game.textures?.exists(key)) game.textures.remove(key);
      art.bytes[entry.kind] -= entry.bitmap.width * entry.bitmap.height * 4;
      entry.bitmap.close();
      atlasBitmaps.delete(key);
      areaPins.delete(key);
      loaded.delete(key);
    }
  });
}

/** Requests for a page share metadata, decoding and upload, while each consumer may cancel independently. */
function requestAtlas(
  scene: Phaser.Scene,
  key: string,
  dir: string,
  kind: AtlasKind,
  priority: AssetPriority,
): AssetTicket<void> {
  const game = scene.sys.game;
  if (!game) return { promise: Promise.reject(new Error('Game is unavailable')), cancel() {} };
  trackAtlasGame(game);
  if (loaded.has(key) && scene.textures.exists(key)) return { promise: Promise.resolve(), cancel() {} };
  let pending = pendingAtlases.get(key);
  if (pending && (pending.game !== game || pending.dir !== dir))
    return { promise: Promise.reject(new Error('Atlas key belongs to another page')), cancel() {} };
  if (!pending) {
    pending = { game, dir, priority, abort: new AbortController(), consumers: new Set() };
    pendingAtlases.set(key, pending);
    const entry = pending;
    void (async () => {
      const needed = () => dir === 'atlas/area' && entry.priority === 'visible';
      const watch = watchDownload(entry.abort.signal);
      let json: AtlasJson;
      try {
        const response = await fetchAreaFile(
          `${BASE}${dir}/${key}.json`,
          { cache: 'no-cache', signal: watch.signal },
          needed,
          watch.moved,
        );
        if (!response.ok) throw new Error('Could not load atlas metadata');
        json = (await response.json()) as AtlasJson;
      } finally {
        watch.stop();
      }
      const width = json?.meta?.size?.w ?? 0;
      const height = json?.meta?.size?.h ?? 0;
      if (
        !Number.isSafeInteger(width) ||
        !Number.isSafeInteger(height) ||
        width <= 0 ||
        height <= 0 ||
        width * height * 4 > 64 * 1024 * 1024 ||
        !json.frames
      )
        throw new Error('Invalid atlas dimensions');
      if (entry.abort.signal.aborted) throw new Error('Asset request cancelled');
      const ticket = atlasQueue.request({
        key: `${dir}/${key}`,
        priority: entry.priority,
        reservedBytes: width * height * 4,
        decode: (signal) => {
          entry.started = true;
          return bitmapFor(`${dir}/${key}.webp`, width, height, signal, needed);
        },
        bytes: (bmp) => bmp.width * bmp.height * 4,
        upload: (bmp) => {
          if (!scene.sys.game || scene.sys.game !== game) throw new Error('Game is unavailable');
          if (scene.textures.exists(key)) throw new Error('Atlas texture already exists');
          if (bmp.width !== width || bmp.height !== height) throw new Error('Atlas dimensions do not match');
          if (dir === 'portraits' && !portraitAtlasMatchesSize(json, bmp.width, bmp.height))
            throw new Error('Portrait dimensions do not match');
          scene.textures.addAtlas(key, bmp as unknown as HTMLImageElement, json);
          atlasBitmaps.set(key, { bitmap: bmp, game, kind });
          art.bytes[kind] += width * height * 4;
          loaded.add(key);
          syncHd(scene);
          if (kind === 'chars') sweepChars(scene, heroSet);
        },
        dispose: (bmp) => bmp.close(),
      });
      entry.ticket = ticket;
      if (entry.abort.signal.aborted) ticket.cancel();
      await ticket.promise;
    })().then(
      () => {
        if (pendingAtlases.get(key) === entry) pendingAtlases.delete(key);
        for (const consumer of entry.consumers) consumer.resolve();
        entry.consumers.clear();
      },
      (error: unknown) => {
        if (pendingAtlases.get(key) === entry) pendingAtlases.delete(key);
        const failure = error instanceof Error ? error : new Error(String(error));
        for (const consumer of entry.consumers) consumer.reject(failure);
        entry.consumers.clear();
      },
    );
  }
  const entry = pending;
  const rank: Record<AssetPriority, number> = { blocking: 0, visible: 1, prefetch: 2 };
  if (rank[priority] < rank[entry.priority]) {
    entry.priority = priority;
    atlasQueue.promote(`${dir}/${key}`, priority);
  }
  let consumer!: AtlasConsumer;
  const promise = new Promise<void>((resolve, reject) => {
    consumer = { resolve, reject };
    entry.consumers.add(consumer);
  });
  return {
    promise,
    cancel: () => {
      if (!entry.consumers.delete(consumer)) return;
      consumer.reject(new Error('Asset request cancelled'));
      if (!entry.consumers.size) {
        entry.abort.abort();
        entry.ticket?.cancel();
        if (pendingAtlases.get(key) === entry) pendingAtlases.delete(key);
      }
    },
  };
}

/** Load an atlas page (image + Phaser JSON hash) without blocking a frame. */
export function loadAtlas(
  scene: Phaser.Scene,
  key: string,
  dir: string,
  kind: AtlasKind,
  done?: () => void,
  failed?: () => void,
): void {
  if (loaded.has(key) && scene.textures.exists(key)) {
    done?.();
    return;
  }
  // The render loop may ask every frame without a callback.
  if (!done && !failed && pendingAtlases.has(key)) return;
  const ticket = requestAtlas(scene, key, dir, kind, dir === 'atlas' ? 'blocking' : 'visible');
  void ticket.promise.then(
    () => done?.(),
    () => failed?.(),
  );
}

/** Keep pages referenced by an active area or a pending transition. */
export function pinAreaPages(owner: object, pages: readonly string[]): void {
  for (const key of pages) {
    let owners = areaPins.get(key);
    if (!owners) areaPins.set(key, (owners = new Set()));
    owners.add(owner);
  }
}
export function dropAreaPages(scene: Phaser.Scene, owner: object, pages: readonly string[]): void {
  for (const key of pages) {
    const owners = areaPins.get(key);
    owners?.delete(owner);
    if (!owners?.size) {
      areaPins.delete(key);
      unloadAtlas(scene, key, 'other');
    }
  }
}

/**
 * Load a cohort and hold its pages until release; cancel abandons this owner's pending requests. It is ready or failed
 * only once every page has landed or failed, so one lost page never throws away the others still on their way.
 */
export function prepareAreaPages(
  scene: Phaser.Scene,
  areaCatalog: AreaCatalog,
  owners: readonly string[],
  priority: AssetPriority = 'prefetch',
): { ready: Promise<boolean>; release(): void; canRelease?(): boolean; originals?(): readonly string[] } {
  if (owners.some((name) => !Object.hasOwn(areaCatalog.owners, name)))
    return { ready: Promise.resolve(false), release() {} };
  const pages = areaPages(areaCatalog, owners);
  const owner = {};
  pinAreaPages(owner, pages);
  const tickets = pages.map((page) => requestAtlas(scene, page, areaCatalog.directory, 'other', priority));
  let released = false;
  let originals: string[] = [];
  const pageLost = () => {
    // Speculative work is given up on purpose. Only a page the player waits for is worth its large original.
    if (released || priority === 'prefetch' || originals.length) return;
    const wanted = new Set(pages);
    originals = [
      ...new Set(
        Object.values(areaCatalog.frames)
          .filter((frame) => wanted.has(frame.page))
          .map((frame) => frame.sourcePage),
      ),
    ];
  };
  return {
    ready: Promise.all(
      tickets.map((ticket) =>
        ticket.promise.then(
          () => true,
          () => {
            pageLost();
            return false;
          },
        ),
      ),
    ).then((landed) => landed.every(Boolean)),
    originals: () => originals,
    canRelease: () => {
      // A neighbouring scope or speculative page can already be used by a visible object. Keep
      // the last owner until that object has been rebound or hidden, including UI containers.
      const exclusive = new Set(
        pages.filter((key) => {
          const pins = areaPins.get(key);
          return pins?.has(owner) && pins.size === 1;
        }),
      );
      if (!exclusive.size) return true;
      const usesPage = (objects: readonly Phaser.GameObjects.GameObject[]): boolean => {
        for (const object of objects) {
          if (!('visible' in object) || !object.visible) continue;
          if ('texture' in object && exclusive.has((object.texture as Phaser.Textures.Texture)?.key)) return true;
          if ('list' in object && Array.isArray(object.list) && usesPage(object.list)) return true;
        }
        return false;
      };
      return !scene.sys.game.scene
        .getScenes(false)
        .some(
          (candidate) => candidate.sys.isVisible() && candidate.children && usesPage(candidate.children.getChildren()),
        );
    },
    release: () => {
      if (released) return;
      released = true;
      for (const ticket of tickets) ticket.cancel();
      dropAreaPages(scene, owner, pages);
    },
  };
}

export function unloadAtlas(scene: Phaser.Scene, key: string, kind: AtlasKind): void {
  if (!loaded.has(key) || areaPins.has(key)) return;
  forgetPortraitDensity(key);
  const t = scene.textures.get(key);
  const img = t.getSourceImage() as { width: number; height: number };
  art.bytes[kind] -= img.width * img.height * 4;
  hdForget(key);
  scene.textures.remove(key);
  atlasBitmaps.get(key)?.bitmap.close();
  atlasBitmaps.delete(key);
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

/** The longest a caller waits for a flat page: a child gets an answer then, however slow the connection is. */
const FLAT_PAGE_WAIT_MS = 2 * DOWNLOAD_STALL_MS;

/** Flat pages use the same queue and retry as world cohorts. Only their consumers decide when to fetch them. */
async function loadFlatPage(scene: Phaser.Scene, page: string): Promise<boolean> {
  let ticket: AssetTicket<void> | undefined;
  let waited = false;
  const download = (async () => {
    for (let attempt = 0; attempt < 2 && !waited; attempt++) {
      ticket = requestAtlas(scene, page, 'atlas', 'other', 'visible');
      try {
        await ticket.promise;
      } catch {
        continue;
      }
      nameFlatFrames(scene, page);
      return true;
    }
    return false;
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => {
      waited = true;
      // A page that is still receiving data goes on, and the next call joins it. One still in the queue makes way.
      if (!pendingAtlases.get(page)?.started) ticket?.cancel();
      resolve(false);
    }, FLAT_PAGE_WAIT_MS);
  });
  try {
    return await Promise.race([download, limit]);
  } finally {
    clearTimeout(timer);
  }
}

function nameFlatFrames(scene: Phaser.Scene, page: string): void {
  const object = art.atlas.objects.includes(page);
  for (const name of scene.textures.get(page).getFrameNames()) {
    if (object) art.objWhere[name] = page;
    if (!object || !art.atlas.frames.items?.[name]) art.where[name] = page;
  }
}

export function uiPage(name: string): string | undefined {
  return art.atlas.frames.ui?.[name] ? `ui-${name}-0` : undefined;
}

// Repeated redraws can ask for the same missing UI art every frame. Share the work and
// leave a short retry interval after failure so a restored connection can repair it.
const uiFrameLoads = new WeakMap<Phaser.Game, Map<string, { pending?: Promise<boolean>; retryAt: number }>>();
export async function loadUiFrame(scene: Phaser.Scene, name: string): Promise<boolean> {
  const page = uiPage(name);
  const game = scene.sys.game;
  if (!page || !game) return false;
  if (scene.textures.exists(page)) return scene.textures.get(page).has(name);
  let loads = uiFrameLoads.get(game);
  if (!loads) uiFrameLoads.set(game, (loads = new Map()));
  const previous = loads.get(page);
  if (previous?.pending) return previous.pending;
  if (previous && Date.now() < previous.retryAt) return false;
  const entry: { pending?: Promise<boolean>; retryAt: number } = { retryAt: 0 };
  loads.set(page, entry);
  entry.pending = loadFlatPage(scene, page).then((ok) => {
    entry.pending = undefined;
    if (ok) loads.delete(page);
    else entry.retryAt = Date.now() + 5000;
    return ok && scene.textures.get(page).has(name);
  });
  return entry.pending;
}

export async function loadTitleArt(scene: Phaser.Scene): Promise<boolean> {
  const [painting, cast] = await Promise.all([loadUiFrame(scene, 'bd_title'), loadFlatPage(scene, TITLE_CAST_PAGE)]);
  return (
    painting &&
    cast &&
    TITLE_STAGE_CAST.every((id) => {
      const idle = art.chars.sets[id]?.clips.idle?.down;
      const wave = art.chars.sets[id]?.clips.wave?.down;
      return (
        idle?.length &&
        wave?.length &&
        [...idle, ...wave].every((name) => scene.textures.get(TITLE_CAST_PAGE).has(name))
      );
    })
  );
}

export async function loadItems(scene: Phaser.Scene): Promise<boolean> {
  if (threeView) return scene.textures.exists('three-items');
  return (
    art.atlas.items.length > 0 &&
    (await Promise.all(art.atlas.items.map((page) => loadFlatPage(scene, page)))).every(Boolean)
  );
}

/** The original object pages: all of them (about 20 MB), or only those that a caller names. */
export async function loadLegacyObjects(
  scene: Phaser.Scene,
  pages: readonly string[] = art.atlas.objects,
): Promise<boolean> {
  return (await Promise.all(pages.map((page) => loadFlatPage(scene, page)))).every(Boolean);
}

/** Decode only the active season's detailed world cutouts, publishing through the shared upload pump. */
const cutoutRequests = new WeakMap<Phaser.Game, Map<string, Promise<boolean>>>();
const cutoutSeason = new WeakMap<Phaser.Game, boolean>();

export function loadWorldCutouts(scene: Phaser.Scene, snow: boolean): Promise<boolean> {
  const season = snow ? '_snow' : '';
  const images: [string, string][] = [
    ['forestry-notch', 'forestry/notch.webp'],
    ...['wood_axe', 'stone_axe', 'iron_axe', 'diamond_axe'].map((id): [string, string] => [
      `held-${id}`,
      `forestry/${id}.webp`,
    ]),
    ...['pine', 'pine_v1', 'dark_oak', 'dark_oak_v1'].map((id): [string, string] => [
      `crown-${id}${season}`,
      `forestry/${id}${season}_crown.webp`,
    ]),
    ...PAINTED_BUILDINGS.map((id): [string, string] => [`building-${id}${season}`, `buildings/${id}${season}.webp`]),
  ];
  const game = scene.sys.game;
  if (!game) return Promise.resolve(false);
  cutoutSeason.set(game, snow);
  let pending = cutoutRequests.get(game);
  if (!pending) cutoutRequests.set(game, (pending = new Map()));
  return Promise.all(
    images.map(([key, path]) => {
      if (scene.textures.exists(key)) return Promise.resolve(true);
      const existing = pending.get(key);
      if (existing) return existing;
      const request = getBitmap(BASE + path)
        .then((bitmap) => {
          if (!bitmap) return false;
          return new Promise<boolean>((resolve) =>
            queueUpload(() => {
              if (scene.sys.game !== game) {
                bitmap.close();
                resolve(false);
                return;
              }
              if (scene.textures.exists(key)) bitmap.close();
              else {
                scene.textures.addImage(key, bitmap as unknown as HTMLImageElement);
                art.bytes.other += bitmap.width * bitmap.height * 4;
              }
              resolve(true);
            }),
          );
        })
        .finally(() => pending.delete(key));
      pending.set(key, request);
      return request;
    }),
  ).then((results) => results.every(Boolean));
}

/** Retire the previous season after the new scene has drawn its replacements. */
export function retireWorldCutouts(scene: Phaser.Scene, snow: boolean): void {
  for (const id of [
    ...PAINTED_BUILDINGS.map((name) => `building-${name}`),
    ...['pine', 'pine_v1', 'dark_oak', 'dark_oak_v1'].map((name) => `crown-${name}`),
  ]) {
    const key = id + (snow ? '' : '_snow');
    if (!scene.textures.exists(key)) continue;
    const image = scene.textures.get(key).getSourceImage() as unknown as ImageBitmap;
    scene.textures.remove(key);
    art.bytes.other -= image.width * image.height * 4;
    image.close?.();
  }
}

// A character or portrait page is wanted on every frame until it is in. After a failure it is left alone for a
// while, longer each time, so a lost connection is not asked sixty times a second and a restored one repairs it.
const PAGE_FIRST_WAIT = 5000;
const PAGE_LONGEST_WAIT = 60_000;
const pageFailures = new WeakMap<Phaser.Game, Map<string, { wait: number; at: number }>>();
function pageDue(scene: Phaser.Scene, page: string): boolean {
  const game = scene.sys.game;
  return Date.now() >= ((game && pageFailures.get(game)?.get(page)?.at) ?? 0);
}
function pageArrived(scene: Phaser.Scene, page: string): void {
  const game = scene.sys.game;
  if (game) pageFailures.get(game)?.delete(page);
}
function pageFailed(scene: Phaser.Scene, page: string): void {
  const game = scene.sys.game;
  if (!game) return;
  let failures = pageFailures.get(game);
  if (!failures) pageFailures.set(game, (failures = new Map()));
  const last = failures.get(page);
  const wait = last ? Math.min(last.wait * 2, PAGE_LONGEST_WAIT) : PAGE_FIRST_WAIT;
  failures.set(page, { wait, at: Date.now() + wait });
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
/** Ask for a character page, unless it is on its way already or failed a moment ago. */
function loadCharPage(scene: Phaser.Scene, page: string): void {
  if (loaded.has(page) && scene.textures.exists(page)) return;
  if (pendingAtlases.has(page) || !pageDue(scene, page)) return;
  loadAtlas(
    scene,
    page,
    'chars',
    'chars',
    () => pageArrived(scene, page),
    () => pageFailed(scene, page),
  );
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
      loadCharPage(scene, p);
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
    for (const p of lazyOf(keep)?.pages ?? []) loadCharPage(scene, p);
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
  if (lazy?.frames.has(frame)) for (const p of lazy.pages) loadCharPage(scene, p);
  for (const p of art.chars.groups[set.group] ?? []) if (loaded.has(p) && scene.textures.get(p).has(frame)) return p;
  return null;
}

// ---------------------------------------------------------------- talk portraits, one at a time

/** Portrait pages kept after their talk (the last few speakers come back line after line). */
const PORTRAITS_KEPT = 3;
const portraitUse = new Map<string, number>();
const portraitPins = new Map<string, number>();
const portraitDemand = new Set<string>();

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
let denseIndex: Promise<void> | undefined;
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
  const game = scene.sys.game;
  const dense = !!game && assetTierFor(game).ready && assetTierFor(game).tier === 'hd';
  if (dense && visible && !denseIndex && !art.portraitDense[page]) {
    denseIndex = getJson<{ k: number; pages: Record<string, { w: number; h: number }> }>(
      `${BASE}portraits/dense/index.json`,
    ).then((data) => {
      art.portraitDense = data?.k === 2 && data.pages ? data.pages : {};
      if (!data) denseIndex = undefined;
    });
  }
  const size = art.portraitDense[page];
  const eligible =
    !!size &&
    !!game &&
    dense &&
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
        assetTierFor(scene.sys.game).tier !== 'hd' ||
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
  if (!p) return null;
  portraitUse.set(p.page, scene.time.now);
  if (loaded.has(p.page)) return p.page;
  if (portraitDemand.has(p.page) || !pageDue(scene, p.page)) return null;
  portraitDemand.add(p.page);
  loadAtlas(
    scene,
    p.page,
    'portraits',
    'other',
    () => {
      portraitDemand.delete(p.page);
      pageArrived(scene, p.page);
      sweepPortraits(scene);
    },
    () => {
      portraitDemand.delete(p.page);
      pageFailed(scene, p.page);
    },
  );
  return null;
}
/** Decode one likely speaker at idle priority. A real talk joins and promotes the same request. */
export function prefetchPortrait(scene: Phaser.Scene, setId: string): { promise: Promise<void>; cancel(): void } {
  const p = art.portraits.sets[setId];
  if (!p || loaded.has(p.page) || !pageDue(scene, p.page)) return { promise: Promise.resolve(), cancel() {} };
  const ticket = requestAtlas(scene, p.page, 'portraits', 'other', 'prefetch');
  return {
    promise: ticket.promise.then(() => {
      pageArrived(scene, p.page);
      portraitUse.set(p.page, scene.time.now);
      sweepPortraits(scene);
    }),
    cancel: ticket.cancel,
  };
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
type ChunkWaiter = { done: (key: string) => void; failed?: () => void; demand: boolean };
type PendingChunk = {
  scene: Phaser.Scene;
  waiters: Set<ChunkWaiter>;
  bitmap?: ImageBitmap;
  queued: boolean;
  started: boolean;
  url: string;
};
const chunkPending = new Map<string, PendingChunk>();
const chunkPins = new Map<string, Set<object>>();
const chunkBitmaps = new Map<string, ImageBitmap>();
let speculativeChunkDecodes = 0;
const MAX_SPECULATIVE_CHUNK_DECODES = 3;

function startChunkDecode(key: string, pending: PendingChunk, speculative: boolean): void {
  if (pending.started || chunkPending.get(key) !== pending) return;
  pending.started = true;
  if (speculative) speculativeChunkDecodes++;
  void getBitmap(pending.url, () => chunkPending.get(key) === pending && [...pending.waiters].some((w) => w.demand))
    .then((bitmap) => {
      if (chunkPending.get(key) !== pending || !pending.waiters.size) {
        if (bitmap) closeChunkBitmap(bitmap);
        return;
      }
      if (!bitmap) {
        chunkPending.delete(key);
        chunkState.delete(key);
        for (const waiting of pending.waiters) waiting.failed?.();
        return;
      }
      pending.bitmap = bitmap;
      if ([...pending.waiters].some((waiting) => waiting.demand)) scheduleDemandChunk(key, pending);
    })
    .finally(() => {
      if (speculative) speculativeChunkDecodes--;
      startWaitingChunkDecodes();
    });
}

function startWaitingChunkDecodes(): void {
  for (const [key, pending] of chunkPending) {
    if (speculativeChunkDecodes >= MAX_SPECULATIVE_CHUNK_DECODES) return;
    if (!pending.started) startChunkDecode(key, pending, true);
  }
}

export function pinChunk(key: string, owner: object): void {
  let pins = chunkPins.get(key);
  if (!pins) chunkPins.set(key, (pins = new Set()));
  pins.add(owner);
}

export function unpinChunk(scene: Phaser.Scene, key: string, owner: object): void {
  const pins = chunkPins.get(key);
  pins?.delete(owner);
  if (!pins?.size) {
    chunkPins.delete(key);
    dropChunk(scene, key);
  }
}

function closeChunkBitmap(bitmap: ImageBitmap): void {
  bitmap.close?.();
}

function publishChunk(key: string, pending: PendingChunk): void {
  if (chunkPending.get(key) !== pending || !pending.bitmap) return;
  const bitmap = pending.bitmap;
  pending.bitmap = undefined;
  if (!pending.scene.sys.game || !pending.waiters.size) {
    closeChunkBitmap(bitmap);
    chunkPending.delete(key);
    chunkState.delete(key);
    return;
  }
  if (!pending.scene.textures.exists(key)) {
    pending.scene.textures.addImage(key, bitmap as unknown as HTMLImageElement);
    clampEdges(pending.scene, key);
    art.bytes.ground += bitmap.width * bitmap.height * 4;
    chunkBitmaps.set(key, bitmap);
  } else closeChunkBitmap(bitmap);
  chunkState.set(key, 2);
  chunkPending.delete(key);
  for (const waiter of pending.waiters) waiter.done(key);
}

function scheduleDemandChunk(key: string, pending: PendingChunk): void {
  if (!pending.bitmap || pending.queued) return;
  pending.queued = true;
  uploads.push(() => publishChunk(key, pending));
}

function pumpGroundPrefetch(maxBytes?: number): void {
  for (const [key, pending] of chunkPending) {
    if (!pending.bitmap || pending.queued) continue;
    const bytes = pending.bitmap.width * pending.bitmap.height * 4;
    if (maxBytes !== undefined && bytes > maxBytes) continue;
    publishChunk(key, pending);
    return;
  }
}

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
  opts: { hd?: boolean; failed?: () => void; prefetch?: boolean } = {},
): () => void {
  const dir = opts.hd ? hdDir(area, set) : `${area}/${set}`;
  if (!dir) {
    opts.failed?.();
    return () => {};
  }
  const key = chunkKey(area, set, cx, cy, opts.hd);
  if (chunkState.get(key) === 2 && scene.textures.exists(key)) {
    done(key);
    return () => {};
  }
  let pending = chunkPending.get(key);
  const waiter: ChunkWaiter = { done, failed: opts.failed, demand: !opts.prefetch };
  if (pending) {
    pending.waiters.add(waiter);
    if (waiter.demand) {
      if (!pending.started) startChunkDecode(key, pending, false);
      scheduleDemandChunk(key, pending);
    }
  } else {
    pending = {
      scene,
      waiters: new Set([waiter]),
      queued: false,
      started: false,
      url: `${BASE}ground/${dir}/${cx}_${cy}.webp`,
    };
    chunkPending.set(key, pending);
    chunkState.set(key, 1);
    if (waiter.demand) startChunkDecode(key, pending, false);
    else startWaitingChunkDecodes();
  }
  const current = pending;
  return () => {
    current.waiters.delete(waiter);
    if (current.waiters.size || chunkPending.get(key) !== current) return;
    chunkPending.delete(key);
    chunkState.delete(key);
    if (current.bitmap) closeChunkBitmap(current.bitmap);
  };
}
export function dropChunk(scene: Phaser.Scene, key: string): void {
  if (chunkState.get(key) !== 2 || chunkPins.has(key)) return;
  if (scene.textures.exists(key)) {
    const img = scene.textures.get(key).getSourceImage() as { width: number; height: number };
    art.bytes.ground -= img.width * img.height * 4;
    scene.textures.remove(key);
  }
  const bitmap = chunkBitmaps.get(key);
  if (bitmap) closeChunkBitmap(bitmap);
  chunkBitmaps.delete(key);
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
/** The optional manifest is requested only when a large icon is visible on an applied HD buffer. */
let iconDenseIndex: Promise<void> | undefined;
let iconDenseEpoch = 0;
function icon2Reset(): void {
  icon2State.clear();
  icon2Fails.clear();
  icon2Waiting.clear();
  art.bytes.other -= icon2Bytes;
  icon2Bytes = 0;
  icon2Game = null;
  iconDenseEpoch++;
  iconDenseIndex = undefined;
  art.iconsDense = new Set();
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
  const hd = () => {
    const tier = assetTierFor(game);
    return tier.ready && tier.tier === 'hd' ? tier.generation : null;
  };
  const currentHd = (generation: number | null) => generation !== null && icon2Game === game && hd() === generation;
  const basePicture = () => getBitmap(`${BASE}icons/${face ? 'faces/' : ''}${name}.webp`);
  const picture = async (): Promise<{ bitmap: ImageBitmap | null; denseGeneration: number | null }> => {
    const size = art.iconsJournal[name];
    if (!face && size) {
      const journalImage = await getBitmap(`${BASE}icons/journal/${name}.webp`);
      if (journalImage && journalImage.width === size[0] && journalImage.height === size[1])
        return { bitmap: journalImage, denseGeneration: null };
      journalImage?.close();
    }
    const generation = face ? null : hd();
    if (generation !== null) {
      if (!iconDenseIndex) {
        const epoch = iconDenseEpoch;
        iconDenseIndex = getJson<{ px: number; names: string[] }>(`${BASE}icons/dense/index.json`).then((data) => {
          if (epoch !== iconDenseEpoch) return;
          art.iconsDense = new Set(
            data?.px === 384 && Array.isArray(data.names) ? data.names.filter((item) => typeof item === 'string') : [],
          );
        });
      }
      await iconDenseIndex;
      if (currentHd(generation) && art.iconsDense.has(name)) {
        const dense = await getBitmap(`${BASE}icons/dense/${name}.webp`);
        if (dense && dense.width === 384 && dense.height === 384 && currentHd(generation))
          return { bitmap: dense, denseGeneration: generation };
        dense?.close();
      }
    }
    return { bitmap: await basePicture(), denseGeneration: null };
  };
  const finish = (bmp: ImageBitmap | null, denseGeneration: number | null): void => {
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
      if (icon2Game !== game) {
        bmp.close();
        return;
      }
      // A downgrade between decode and upload must not leave the larger texture resident.
      if (denseGeneration !== null && !currentHd(denseGeneration)) {
        bmp.close();
        void basePicture().then((fallback) => finish(fallback, null));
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
  };
  void picture().then(({ bitmap, denseGeneration }) => finish(bitmap, denseGeneration));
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
  if (page && scene.textures.exists(page)) return { key: page, frame: name };
  if (uiPage(name)) return { key: '__DEFAULT' };
  // Item and UI pictures keep their established priority when a name is shared with a world object.
  if (!art.atlas.frames.items?.[name] && !art.atlas.frames.ui?.[name]) {
    const cohort = worldCohort?.frames[name]?.page;
    if (cohort && scene.textures.exists(cohort)) return { key: cohort, frame: name };
  }
  return { key: standIn(scene, name, Math.max(16, Math.round(w)), Math.max(16, Math.round(h))) };
}
/** Installed only after a complete area cohort is resident. Legacy pages remain the fallback. */
let worldCohort: AreaCatalog | null = null;
export function setWorldCohort(catalogue: AreaCatalog | null): void {
  worldCohort = catalogue;
}

/** The frame for something standing in the world: its furniture picture first, then any art, then a stand-in. */
export function worldFrame(scene: Phaser.Scene, name: string, w: number, h: number): { key: string; frame?: string } {
  const cohort = worldCohort?.frames[name]?.page;
  if (cohort && scene.textures.exists(cohort)) return { key: cohort, frame: name };
  const page = art.objWhere[name];
  if (page && scene.textures.exists(page)) return { key: page, frame: name };
  return frameFor(scene, name, w, h);
}
/** The world picture of a placed thing: the furniture object it becomes, where that has its own name. */
export const PLACED_ART: Record<string, string> = { bed: 'bed_fixed' };
export function hasArt(name: string): boolean {
  return !!art.where[name] || !!uiPage(name);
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
