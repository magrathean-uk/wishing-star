// The ground: baked chunks (their size is in the ground index) streamed in a ring round the camera, over one sheet of moving water.
import type Phaser from 'phaser';
import { TERRAIN } from '../../core/grid.ts';
import type { AreaDef } from '../../core/types.ts';
import { art, chunkKey, dropChunk, hdDir, pinChunk, unpinChunk, wantChunk } from '../assets.ts';
import { assetTierFor } from '../assetTier.ts';
import { WaterSurface, type WaterFrameState, type WaterSnapshot } from './waterSurface.ts';

/**
 * Drawing buffers with at least this many lines draw the dense ground set (2 texels per world px) where the index
 * lists one; smaller buffers (the Dell in a window or full screen) keep the 1:1 chunks and their costs.
 */
export const HD_LINES = 1440;

/**
 * Waits (seconds of scene time, summed from the update tick) before a dense chunk that failed to load is asked for again:
 * one retry after each wait, so three retries in all, after which it stays 1:1 for the life of the Ground.
 */
export const HD_RETRY_WAITS = [10, 30, 90] as const;

/** Size of a coloured stand-in chunk, for maps that have not been baked. */
const FLAT_CHUNK = 1024;
const TILES = 16;
const FLAT: Record<string, number> = {
  g: 0x6cbe58,
  G: 0x7ec846,
  d: 0x3a783e,
  p: 0xd6b884,
  k: 0xb0aaa0,
  s: 0xeedca0,
  m: 0x8c6446,
  f: 0xc8a06e,
  t: 0x96969e,
  a: 0x606e54,
  b: 0xa06e3c,
  e: 0xc8c8c8,
  o: 0x78503c,
  c: 0x6e6056,
  r: 0x464046,
  v: 0x14141c,
  h: 0x28643a,
};

export interface GroundDestination {
  area: AreaDef;
  /** Spawn coordinates are in tiles. View dimensions are in world pixels at the destination zoom. */
  x: number;
  y: number;
  snow: boolean;
  viewWidth: number;
  viewHeight: number;
  /** A committed handoff needs this bounded view now; ordinary warming stays speculative. */
  demand?: boolean;
}

export interface GroundPreload {
  ready: Promise<boolean>;
  release(): void;
}

/** Visible chunks plus a modest forward margin; a sudden camera jump retains a full extra chunk. */
export function groundBounds(
  area: AreaDef,
  chunk: number,
  view: { x: number; y: number; right: number; bottom: number },
  dx: number,
  dy: number,
): { x0: number; y0: number; x1: number; y1: number } {
  const edge = 96;
  const forwardX = Math.min(420, Math.abs(dx) * 8);
  const forwardY = Math.min(420, Math.abs(dy) * 8);
  return {
    x0: Math.max(0, Math.floor((view.x - edge - (dx < 0 ? forwardX : 0)) / chunk)),
    y0: Math.max(0, Math.floor((view.y - edge - (dy < 0 ? forwardY : 0)) / chunk)),
    x1: Math.min(
      Math.ceil((area.w * 64) / chunk) - 1,
      Math.floor((view.right + edge + (dx > 0 ? forwardX : 0)) / chunk),
    ),
    y1: Math.min(
      Math.ceil((area.h * 64) / chunk) - 1,
      Math.floor((view.bottom + edge + (dy > 0 ? forwardY : 0)) / chunk),
    ),
  };
}

export class Ground {
  private scene: Phaser.Scene;
  private water: WaterSurface;
  private images = new Map<string, Phaser.GameObjects.Image>();
  /** dark bands round a room, so the cave water sheet never shows beyond the map's edge */
  private frame: Phaser.GameObjects.Rectangle[] = [];
  private area: AreaDef | null = null;
  private set = 'n';
  private winter = false;
  private baked = false;
  /**
   * dense chunks that failed to load (area/set/cx_cy): how many loads have failed and the scene time from which it
   * is asked for again (Infinity once the retries are spent). Drawn from the 1:1 chunk until then.
   */
  private hdMissing = new Map<string, { fails: number; at: number }>();
  /** Keep failed ordinary chunks retryable without requesting them on every frame. */
  private readonly normalRetryAt = new Map<string, number>();
  /** scene time in seconds, summed from the update tick (dt is in seconds) */
  private clock = 0;
  private dead = false;
  private readonly activeOwner = {};
  private readonly pending = new Map<string, () => void>();
  private readonly preloads = new Map<GroundPreload, number>();
  private lastView: { x: number; y: number } | null = null;
  private bounds: ReturnType<typeof groundBounds> | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.water = new WaterSurface(scene);
    scene.events.once('shutdown', () => this.destroy());
  }

  setArea(area: AreaDef, snow: boolean): void {
    const info = art.ground.areas[area.id];
    const set = snow && info?.sets.includes('s') ? 's' : 'n';
    // A hop inside the same ground (quick travel on the island) keeps its chunks: the ring frees what is now far.
    // Otherwise every chunk goes, freed by texture key (the map is keyed by chunk position).
    if (this.area?.id !== area.id || this.set !== set) {
      for (const img of this.images.values()) {
        unpinChunk(this.scene, img.texture.key, this.activeOwner);
        img.destroy();
      }
      this.images.clear();
      for (const cancel of this.pending.values()) cancel();
      this.pending.clear();
      this.lastView = null;
      this.bounds = null;
    }
    this.area = area;
    this.winter = snow;
    this.baked = !!info;
    this.set = set;
    const cave = area.id.startsWith('mine') || area.id === 'cave';
    this.water.setArea(area, snow);
    this.water.setVisible(!area.indoor || cave);
    for (const r of this.frame) r.destroy();
    this.frame = [];
    if (area.indoor) {
      const W = area.w * 64;
      const H = area.h * 64;
      const M = 4096;
      for (const [x, y, w, h] of [
        [-M, -M, W + 2 * M, M],
        [-M, H, W + 2 * M, M],
        [-M, 0, M, H],
        [W, 0, M, H],
      ] as const)
        this.frame.push(this.scene.add.rectangle(x, y, w, h, 0x14141c, 1).setOrigin(0, 0).setDepth(-1600));
    }
  }

  /** A plain coloured stand-in chunk, drawn from the tile grid, for maps that have not been baked. */
  private flatChunk(cx: number, cy: number): string {
    const a = this.area!;
    const key = `flat_${a.id}_${cx}_${cy}`;
    if (this.scene.textures.exists(key)) return key;
    const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
    const s = 16;
    for (let ty = 0; ty < TILES; ty++)
      for (let tx = 0; tx < TILES; tx++) {
        const x = cx * TILES + tx;
        const y = cy * TILES + ty;
        const ch = x < a.w && y < a.h ? a.terrain[y]!.charAt(x) : 'v';
        if (TERRAIN[ch]?.water) continue;
        const shade = (x + y) % 2 ? 0 : 0x060606;
        g.fillStyle((FLAT[ch] ?? 0xff00ff) - shade, 1);
        g.fillRect(tx * s, ty * s, s, s);
      }
    g.generateTexture(key, TILES * s, TILES * s);
    g.destroy();
    return key;
  }

  update(cam: Phaser.Cameras.Scene2D.Camera, dt: number, waterState: WaterFrameState = {}): void {
    if (this.area && waterState.winter !== undefined && this.winter !== waterState.winter)
      this.setArea(this.area, waterState.winter);
    this.clock += dt;
    const generation = assetTierFor(this.scene.sys.game).generation;
    for (const [preload, tierGeneration] of this.preloads) if (tierGeneration !== generation) preload.release();
    const view = cam.worldView;
    const CHUNK = this.baked ? art.ground.chunk : FLAT_CHUNK;
    this.water.update(cam, dt, waterState);
    const a = this.area;
    if (!a) return;
    const dx = this.lastView ? view.x - this.lastView.x : 0;
    const dy = this.lastView ? view.y - this.lastView.y : 0;
    this.lastView = { x: view.x, y: view.y };
    const { x0: cx0, y0: cy0, x1: cx1, y1: cy1 } = groundBounds(a, CHUNK, view, dx, dy);
    this.bounds = { x0: cx0, y0: cy0, x1: cx1, y1: cy1 };
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const id = `${cx}_${cy}`;
        const img = this.images.get(id);
        if (img && (!this.baked || img.texture.key === this.keyFor(a.id, this.set, cx, cy))) continue;
        if (!this.baked) {
          const key = this.flatChunk(cx, cy);
          this.images.set(
            id,
            this.scene.add
              .image(cx * CHUNK, cy * CHUNK, key)
              .setOrigin(0, 0)
              .setScale(4)
              .setDepth(-1500),
          );
          continue;
        }
        this.request(a.id, this.set, cx, cy, CHUNK);
      }
    // Let go of chunks well outside the ring, and of chunks just outside it that hold the set the buffer no longer
    // wants (the ring itself swaps those; these would otherwise stay resident until she walked away).
    for (const [id, img] of this.images) {
      const [cx, cy] = id.split('_').map(Number) as [number, number];
      const far = cx < cx0 - 1 || cx > cx1 + 1 || cy < cy0 - 1 || cy > cy1 + 1;
      const outside = cx < cx0 || cx > cx1 || cy < cy0 || cy > cy1;
      if (far || (outside && this.baked && img.texture.key !== this.keyFor(a.id, this.set, cx, cy))) {
        const key = img.texture.key;
        img.destroy();
        this.images.delete(id);
        if (this.baked) unpinChunk(this.scene, key, this.activeOwner);
      }
    }
  }

  /** Whether the drawing buffer is big enough for the dense set (HD_LINES or more). */
  private hdBuffer(): boolean {
    const game = this.scene.sys.game;
    if (!game) return false;
    const tier = assetTierFor(game);
    // Legacy scene fixtures and renderers without a tier controller keep their applied canvas size.
    return tier.ready ? tier.tier !== 'base' : tier.generation === 0 && (game.canvas?.height ?? 0) >= HD_LINES;
  }

  /** The chunk texture this ring position should show now: dense on a big buffer where it exists, else 1:1. */
  private keyFor(areaId: string, set: string, cx: number, cy: number): string {
    const miss = this.hdMissing.get(`${areaId}/${set}/${cx}_${cy}`);
    const hd = this.hdBuffer() && !!hdDir(areaId, set) && (!miss || this.clock >= miss.at);
    return chunkKey(areaId, set, cx, cy, hd);
  }

  /**
   * Ask for the chunk this position wants. When it lands it is drawn over the chunk's world size; an image already
   * there showing the other set (the buffer crossed HD_LINES) takes the new texture and the old one is freed, so the ring
   * swaps one chunk a frame with no gap. A chunk that lands no longer wanted is let go.
   */
  private request(areaId: string, season: string, cx: number, cy: number, CHUNK: number): void {
    const id = `${cx}_${cy}`;
    const want = this.keyFor(areaId, season, cx, cy);
    const hd = want !== chunkKey(areaId, season, cx, cy);
    if (
      this.pending.has(want) ||
      (!hd && !this.scene.textures.exists(want) && (this.normalRetryAt.get(want) ?? 0) > this.clock)
    )
      return;
    let completed = false;
    const cancel = wantChunk(
      this.scene,
      areaId,
      season,
      cx,
      cy,
      (key) => {
        completed = true;
        this.pending.delete(want);
        // a chunk that lands after she left the area (or the ring) is let go, not left resident
        if (this.dead || this.area?.id !== areaId || this.set !== season) {
          dropChunk(this.scene, key);
          return;
        }
        if (this.bounds && (cx < this.bounds.x0 || cx > this.bounds.x1 || cy < this.bounds.y0 || cy > this.bounds.y1)) {
          dropChunk(this.scene, key);
          return;
        }
        if (hd) this.hdMissing.delete(`${areaId}/${season}/${id}`);
        else this.normalRetryAt.delete(want);
        const img = this.images.get(id);
        if (img?.texture.key === key) return;
        // the buffer crossed HD_LINES while this one was on its way: let it go, the next update asks for the right set
        if (key !== this.keyFor(areaId, season, cx, cy)) {
          dropChunk(this.scene, key);
          return;
        }
        if (!img) {
          pinChunk(key, this.activeOwner);
          this.images.set(
            id,
            this.scene.add
              .image(cx * CHUNK, cy * CHUNK, key)
              .setOrigin(0, 0)
              .setDisplaySize(CHUNK, CHUNK)
              .setDepth(-1500),
          );
          return;
        }
        const old = img.texture.key;
        pinChunk(key, this.activeOwner);
        img.setTexture(key).setDisplaySize(CHUNK, CHUNK);
        unpinChunk(this.scene, old, this.activeOwner);
      },
      {
        hd,
        failed: () => {
          completed = true;
          this.pending.delete(want);
          if (hd) this.hdFailed(areaId, season, id);
          else this.normalRetryAt.set(want, this.clock + 5);
        },
      },
    );
    if (!completed) this.pending.set(want, cancel);
  }

  /** A dense chunk could not be had: draw it 1:1 and ask again after the next wait, or never once they are spent. */
  private hdFailed(areaId: string, set: string, id: string): void {
    const k = `${areaId}/${set}/${id}`;
    const fails = (this.hdMissing.get(k)?.fails ?? 0) + 1;
    const wait = hdDir(areaId, set) ? HD_RETRY_WAITS[fails - 1] : undefined;
    this.hdMissing.set(k, { fails, at: wait === undefined ? Number.POSITIVE_INFINITY : this.clock + wait });
  }

  /**
   * Decode the destination view without publishing it during play. Call pumpUploads with allowPrefetch and a byte
   * limit during an idle or transition budget. Keep this handle until setArea and the destination draw have adopted
   * the chunks, then release it. Cancelling a superseded intent closes late bitmaps and frees unshared textures.
   */
  preloadDestination(destination: GroundDestination): GroundPreload {
    const info = art.ground.areas[destination.area.id];
    if (!info || this.dead) return { ready: Promise.resolve(!this.dead), release() {} };
    const { area, x, y, snow, viewWidth, viewHeight } = destination;
    if (
      ![x, y, viewWidth, viewHeight].every(Number.isFinite) ||
      viewWidth <= 0 ||
      viewHeight <= 0 ||
      x < 0 ||
      y < 0 ||
      x >= area.w ||
      y >= area.h
    )
      return { ready: Promise.resolve(false), release() {} };
    const set = snow && info.sets.includes('s') ? 's' : 'n';
    const hd = this.hdBuffer() && !!hdDir(area.id, set);
    const tier = assetTierFor(this.scene.sys.game);
    const chunk = art.ground.chunk;
    const view = {
      x: x * 64 - viewWidth / 2,
      y: y * 64 - viewHeight / 2,
      right: x * 64 + viewWidth / 2,
      bottom: y * 64 + viewHeight / 2,
    };
    const bounds = groundBounds(area, chunk, view, 0, 0);
    const count = (bounds.x1 - bounds.x0 + 1) * (bounds.y1 - bounds.y0 + 1);
    // With the 96 px margin a 1536 × 864 view can straddle five columns and
    // four rows of 512 px chunks. Only a committed move needs this full ring.
    const limit = destination.demand ? 20 : 16;
    if (count < 1 || count > limit) return { ready: Promise.resolve(false), release() {} };
    const owner = {};
    const keys: string[] = [];
    const cancel: (() => void)[] = [];
    let released = false;
    const pending: Promise<boolean>[] = [];
    let complete!: (value: boolean) => void;
    const ready = new Promise<boolean>((resolve) => {
      complete = resolve;
    });
    const handle: GroundPreload = {
      ready,
      release: () => {
        if (released) return;
        released = true;
        this.preloads.delete(handle);
        for (const stop of cancel) stop();
        for (const key of keys) unpinChunk(this.scene, key, owner);
        complete(false);
      },
    };
    this.preloads.set(handle, tier.generation);
    for (let cy = bounds.y0; cy <= bounds.y1; cy++) {
      for (let cx = bounds.x0; cx <= bounds.x1; cx++) {
        const key = chunkKey(area.id, set, cx, cy, hd);
        keys.push(key);
        pinChunk(key, owner);
        pending.push(
          new Promise<boolean>((resolve) => {
            cancel.push(
              wantChunk(this.scene, area.id, set, cx, cy, () => resolve(true), {
                hd,
                prefetch: !destination.demand,
                destination: destination.demand,
                failed: () => resolve(false),
              }),
            );
          }),
        );
      }
    }
    void Promise.all(pending).then((results) => {
      const nextTier = assetTierFor(this.scene.sys.game);
      const valid = tier.generation === nextTier.generation && !this.dead && !released;
      complete(valid && results.every(Boolean));
      if (!valid || results.some((result) => !result)) handle.release();
    });
    return handle;
  }

  waterSnapshot(): WaterSnapshot {
    return this.water.snapshot();
  }

  destroy(): void {
    // a chunk still on its way must not land on a scene that has gone
    this.dead = true;
    for (const preload of [...this.preloads.keys()]) preload.release();
    for (const cancel of this.pending.values()) cancel();
    this.pending.clear();
    this.water.destroy();
    for (const img of this.images.values()) {
      if (this.baked) unpinChunk(this.scene, img.texture.key, this.activeOwner);
      img.destroy();
    }
    this.images.clear();
    for (const frame of this.frame) frame.destroy();
    this.frame = [];
  }
}
