// One large backdrop at a time, only while the applied drawing buffer can use it.
import type Phaser from 'phaser';
import { assetTierFor } from './assetTier.ts';
import { art, BASE, frameFor, getBitmap, queueUpload } from './assets.ts';

const NAMES = new Set(['bd_title', 'bd_party', 'bd_creep', 'bd_boom']);
let nextId = 0;

interface SharedBackdrop {
  name: string;
  key: string;
  game: Phaser.Game;
  textures: Phaser.Textures.TextureManager;
  owners: Set<HdBackdrop>;
  generation: number;
  live: boolean;
  bitmap: ImageBitmap | null;
  loading: boolean;
  failed: boolean;
}

// A Phaser texture manager belongs to one game. Keep at most the pages its live scenes need.
const shared = new WeakMap<Phaser.Game, Map<string, SharedBackdrop>>();

function stillEligible(entry: SharedBackdrop): boolean {
  const tier = assetTierFor(entry.game);
  return entry.live && tier.ready && tier.tier === 'hd' && tier.generation === entry.generation;
}

function release(entry: SharedBackdrop): void {
  if (!entry.live) return;
  entry.live = false;
  const pages = shared.get(entry.game);
  if (pages?.get(entry.name) === entry) pages.delete(entry.name);
  if (entry.bitmap) {
    entry.textures.remove(entry.key);
    art.bytes.hd -= entry.bitmap.width * entry.bitmap.height * 4;
    entry.bitmap.close();
    entry.bitmap = null;
  }
}

function load(entry: SharedBackdrop): void {
  if (entry.loading || entry.bitmap || entry.failed) return;
  entry.loading = true;
  void getBitmap(`${BASE}backdrops/${entry.name}.webp`).then((bitmap) => {
    if (!bitmap) {
      entry.loading = false;
      entry.failed = true;
      return;
    }
    if (bitmap.width !== 3840 || bitmap.height !== 2160 || !stillEligible(entry) || !entry.owners.size) {
      bitmap.close();
      entry.loading = false;
      if (stillEligible(entry)) entry.failed = true;
      return;
    }
    queueUpload(() => {
      entry.loading = false;
      if (!stillEligible(entry) || !entry.owners.size) {
        bitmap.close();
        return;
      }
      try {
        entry.textures.addImage(entry.key, bitmap as unknown as HTMLImageElement);
      } catch {
        entry.failed = true;
        bitmap.close();
        return;
      }
      entry.bitmap = bitmap;
      art.bytes.hd += bitmap.width * bitmap.height * 4;
      for (const owner of entry.owners) owner.present(entry);
    });
  });
}

export class HdBackdrop {
  private entry: SharedBackdrop | null = null;
  private destroyed = false;
  private width = 0;
  private height = 0;
  private presentedWidth = 0;
  private presentedHeight = 0;

  private readonly scene: Phaser.Scene;
  private readonly image: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, image: Phaser.GameObjects.Image) {
    this.scene = scene;
    this.image = image;
  }

  /** The authored atlas is shown immediately while an optional high-density image loads. */
  show(name: string | null, width: number, height: number): void {
    if (this.destroyed) return;
    this.width = width;
    this.height = height;
    const game = this.scene.sys.game;
    const tier = game && assetTierFor(game);
    const wanted = name && NAMES.has(name) && tier?.ready && tier.tier === 'hd' ? name : '';
    if (this.entry && (this.entry.name !== wanted || !stillEligible(this.entry))) {
      // Switch the image first, before removing any texture it references.
      if (name) this.showBase(name);
      this.detach(false);
    }
    if (!wanted || !game || !tier) {
      if (name) this.showBase(name);
      return;
    }
    if (!this.entry) {
      let pages = shared.get(game);
      if (!pages) shared.set(game, (pages = new Map()));
      let entry = pages.get(wanted);
      if (entry && !stillEligible(entry)) {
        release(entry);
        entry = undefined;
      }
      if (!entry) {
        entry = {
          name: wanted,
          key: `hd_backdrop_${++nextId}_${wanted}`,
          game,
          textures: this.scene.textures,
          owners: new Set(),
          generation: tier.generation,
          live: true,
          bitmap: null,
          loading: false,
          failed: false,
        };
        pages.set(wanted, entry);
      }
      entry.owners.add(this);
      this.entry = entry;
    }
    if (this.entry.bitmap) this.present(this.entry);
    else {
      this.showBase(wanted);
      load(this.entry);
    }
  }

  /** Publish a shared page to an owner that still wants it. */
  present(entry: SharedBackdrop): void {
    if (!this.destroyed && this.entry === entry && entry.bitmap && stillEligible(entry)) {
      if (
        this.image.texture.key !== entry.key ||
        this.presentedWidth !== this.width ||
        this.presentedHeight !== this.height
      ) {
        this.image.setTexture(entry.key).setDisplaySize(this.width, this.height);
        this.presentedWidth = this.width;
        this.presentedHeight = this.height;
      }
    }
  }

  private showBase(name: string): void {
    const low = frameFor(this.scene, name, this.width, this.height);
    if (this.image.texture.key !== low.key || (low.frame && this.image.frame.name !== low.frame))
      this.image.setTexture(low.key, low.frame).setDisplaySize(this.width, this.height);
  }

  private detach(handoff: boolean): void {
    const entry = this.entry;
    if (!entry) return;
    this.entry = null;
    entry.owners.delete(this);
    if (entry.owners.size) return;
    // Phaser processes stop and start in one scene queue. One microtask bridges Title <-> HeroSelect,
    // then retires the page when the next scene did not take it.
    if (handoff && entry.name === 'bd_title') queueMicrotask(() => !entry.owners.size && release(entry));
    else release(entry);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    const key = this.scene.sys.settings?.key;
    this.detach(key === 'Title' || key === 'HeroSelect');
  }
}
