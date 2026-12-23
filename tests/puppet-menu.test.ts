import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';
import { stageArtId, TITLE_CAST_PAGE } from '../src/game/stageArt.ts';

// The menu path of the Puppet (large: 'menu'): the hero select and the gear menu draw a hero from a menu page
// (tools/art/portraits.ts --menu) once it is in, and from the world frames until then or when it fails.
const world = (w: number) => ({
  group: 'hero',
  tall: 2,
  w,
  h: 100,
  footY: 92,
  px: 100,
  clips: {
    idle: { down: ['idle_down_0', 'idle_down_1'] },
    wave: { down: ['wave_down_0', 'wave_down_1'] },
    cheer: { down: ['cheer_down_0', 'cheer_down_1'] },
  },
});
// the menu canvas has its own width (another aspect than the world frame): the shadow must not follow it
const menu = (id: string) => ({
  page: `${id}_menu-0`,
  w: 383,
  h: 452,
  footY: 443,
  px: 420,
  clips: {
    idle: { down: [`${id}/idle_down_0`, `${id}/idle_down_1`] },
    wave: { down: [`${id}/wave_down_0`, `${id}/wave_down_1`] },
    cheer: { down: [`${id}/cheer_down_0`, `${id}/cheer_down_1`] },
  },
});
const IDS = ['pair', 'late', 'broken', 'swap', 'gone', 'hero', 'hero_xmas', 'stage_hero', 'stage_friend', 'stage_late'];

const pages = vi.hoisted(() => ({
  loaded: new Set<string>(),
  pending: new Map<string, { done?: () => void; failed?: () => void }>(),
  loads: [] as string[],
  unloads: [] as string[],
  worldReady: true,
}));

vi.mock('../src/game/assets.ts', () => ({
  art: {
    chars: { groups: {}, sets: Object.fromEntries(IDS.map((id) => [id, world(id === 'swap' ? 140 : 100)])) },
    portraits: {
      sets: {},
      menu: Object.fromEntries(
        IDS.filter((id) => !['stage_friend', 'stage_late'].includes(id)).map((id) => [id, menu(id)]),
      ),
      stage: {
        stage_friend: { ...menu('stage_friend'), page: 'stage_friend_stage-0' },
        stage_late: { ...menu('stage_late'), page: 'stage_late_stage-0' },
      },
    },
  },
  charPage: () => 'world-page',
  pinChar: (id: string) => id,
  unpinChar: () => undefined,
  wantChar: () => pages.worldReady,
  pinPortrait: () => undefined,
  unpinPortrait: () => undefined,
  syncPortraitDensity: () => undefined,
  wantPortrait: () => null,
  isLoaded: (key: string) => pages.loaded.has(key),
  loadAtlas: (_s: unknown, key: string, _dir: string, _kind: string, done?: () => void, failed?: () => void) => {
    pages.loads.push(key);
    if (pages.loaded.has(key)) return done?.();
    if (!pages.pending.has(key)) pages.pending.set(key, { done, failed });
  },
  unloadAtlas: (_s: unknown, key: string) => {
    pages.unloads.push(key);
    pages.loaded.delete(key);
  },
}));

const { Puppet, dressed } = await import('../src/game/puppet.ts');

/** The page arrives (as the real loader does: resident first, then its callback). */
function land(key: string): void {
  const p = pages.pending.get(key)!;
  pages.pending.delete(key);
  pages.loaded.add(key);
  p.done?.();
}
function fail(key: string): void {
  const p = pages.pending.get(key)!;
  pages.pending.delete(key);
  p.failed?.();
}

class Picture {
  x = 0;
  y = 0;
  scaleX = 1;
  scaleY = 1;
  angle = 0;
  visible = true;
  texture = { key: '__DEFAULT' };
  frame = { name: '', realWidth: 100, realHeight: 100 };
  setTexture(key: string, name = '') {
    this.texture = { key };
    this.frame = { ...this.frame, name };
    return this;
  }
  setScale(x: number, y = x) {
    this.scaleX = x;
    this.scaleY = y;
    return this;
  }
  setPosition(x: number, y: number) {
    this.x = x;
    this.y = y;
    return this;
  }
  setAngle(a: number) {
    this.angle = a;
    return this;
  }
  setOrigin() {
    return this;
  }
  setDepth() {
    return this;
  }
  setVisible(value: boolean) {
    this.visible = value;
    return this;
  }
  setAlpha() {
    return this;
  }
  setFlipX() {
    return this;
  }
  setCrop() {
    return this;
  }
  setTint() {
    return this;
  }
  setTintMode() {
    return this;
  }
  clearTint() {
    return this;
  }
  setScrollFactor() {
    return this;
  }
  destroy() {}
}

const graphic = {
  fillStyle() {
    return this;
  },
  fillEllipse() {
    return this;
  },
  generateTexture() {
    return this;
  },
  destroy() {},
};
const scene = {
  sys: { game: { canvas: { height: 1080 } } },
  g: { s: { opts: {} } },
  // the world page is always there; a menu page only while it is resident
  textures: { exists: (key: string) => key === 'fx_shadow' || key === 'world-page' || pages.loaded.has(key) },
  make: { graphics: () => graphic },
  add: { image: () => new Picture(), sprite: () => new Picture() },
} as unknown as Phaser.Scene;

function menuPuppet(id: string) {
  const p = new Puppet(scene, id, 2, true, 'menu');
  p.update(1 / 60);
  return p;
}
const shadowOf = (p: InstanceType<typeof Puppet>) => (p as unknown as { shadow: Picture }).shadow.scaleX;

describe('puppet menu figures', () => {
  it('animates the title from the small sheet and sharpens it in a window on a 4K display', () => {
    const title = {
      ...scene,
      sys: { settings: { key: 'Title' }, game: { canvas: { height: 1080 } } },
      textures: {
        exists: (key: string) => key === TITLE_CAST_PAGE || scene.textures.exists(key),
        get: () => ({ has: () => true }),
      },
    };
    pages.worldReady = false;
    const puppet = new Puppet(title as unknown as Phaser.Scene, 'stage_hero', 2, true, 'stage');
    try {
      puppet.play('wave', 'down');
      puppet.update(0.02);
      expect(puppet.sprite.visible).toBe(true);
      expect(puppet.sprite.texture.key).toBe(TITLE_CAST_PAGE);
      expect(pages.pending.has('stage_hero_menu-0')).toBe(false);
      const first = puppet.sprite.frame.name;
      puppet.update(0.22);
      expect(puppet.sprite.frame.name).not.toBe(first);
      title.sys.game.canvas.height = 1798;
      puppet.update(0.02);
      expect(pages.pending.has('stage_hero_menu-0')).toBe(true);
      land('stage_hero_menu-0');
      puppet.update(0.02);
      expect(puppet.sprite.texture.key).toBe('stage_hero_menu-0');
    } finally {
      puppet.destroy();
      pages.worldReady = true;
    }
  });

  it('resolves each village friend to their visible world artwork', () => {
    expect(['trader', 'villager_1', 'villager_3'].map(stageArtId)).toEqual(['villager_a', 'villager_a', 'villager_a']);
    expect(['villager_2', 'villager_trader'].map(stageArtId)).toEqual(['villager_b', 'villager_b']);
    expect(stageArtId('koala')).toBe('koala');
  });
  it('uses the sharper stage page at 4K and returns to world frames when resized', () => {
    const canvas = scene.sys.game.canvas;
    canvas.height = 1080;
    const p = new Puppet(scene, 'stage_friend', 2, true, 'stage');
    p.play('cheer', 'down');
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('world-page');
    expect(pages.pending.has('stage_friend_stage-0')).toBe(false);
    canvas.height = 2160;
    p.update(1 / 60);
    expect(pages.pending.has('stage_friend_stage-0')).toBe(true);
    land('stage_friend_stage-0');
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('stage_friend_stage-0');
    expect(p.sprite.frame.name).toContain('cheer_down');
    canvas.height = 1080;
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('world-page');
    expect(pages.loaded.has('stage_friend_stage-0')).toBe(false);
    p.destroy();
  });

  it('reuses a hero menu sheet for a 4K stage', () => {
    scene.sys.game.canvas.height = 2160;
    const p = new Puppet(scene, 'stage_hero', 2, true, 'stage');
    p.update(1 / 60);
    expect(pages.pending.has('stage_hero_menu-0')).toBe(true);
    land('stage_hero_menu-0');
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('stage_hero_menu-0');
    p.destroy();
    scene.sys.game.canvas.height = 1080;
  });

  it('frees a stage sheet that finishes loading after the window becomes small', () => {
    scene.sys.game.canvas.height = 2160;
    const p = new Puppet(scene, 'stage_late', 2, true, 'stage');
    p.update(1 / 60);
    expect(pages.pending.has('stage_late_stage-0')).toBe(true);
    scene.sys.game.canvas.height = 1080;
    p.update(1 / 60);
    land('stage_late_stage-0');
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('world-page');
    expect(pages.loaded.has('stage_late_stage-0')).toBe(false);
    p.destroy();
  });

  it('hides the figure until its world page is ready after a resize', () => {
    scene.sys.game.canvas.height = 2160;
    const p = new Puppet(scene, 'stage_hero', 2, true, 'stage');
    p.update(1 / 60);
    land('stage_hero_menu-0');
    p.update(1 / 60);
    pages.worldReady = false;
    scene.sys.game.canvas.height = 1080;
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('__DEFAULT');
    expect((p.sprite as unknown as Picture).visible).toBe(false);
    pages.worldReady = true;
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('world-page');
    expect((p.sprite as unknown as Picture).visible).toBe(true);
    p.destroy();
  });
  it('keeps a page two puppets share until the second one goes', () => {
    const a = menuPuppet('pair');
    const b = menuPuppet('pair');
    land('pair_menu-0');
    a.update(1 / 60);
    b.update(1 / 60);
    expect(a.sprite.texture.key).toBe('pair_menu-0');
    a.destroy();
    expect(pages.loaded.has('pair_menu-0')).toBe(true);
    b.update(1 / 60);
    expect(b.sprite.texture.key).toBe('pair_menu-0');
    b.destroy();
    expect(pages.loaded.has('pair_menu-0')).toBe(false);
  });

  it('drops a page that lands after its menu closed', () => {
    const p = menuPuppet('late');
    expect(pages.pending.has('late_menu-0')).toBe(true);
    p.destroy();
    land('late_menu-0');
    expect(pages.loaded.has('late_menu-0')).toBe(false);
  });

  it('stays on the world frames when its page fails, without asking for it again', () => {
    const p = menuPuppet('broken');
    fail('broken_menu-0');
    const asked = pages.loads.filter((k) => k === 'broken_menu-0').length;
    for (let i = 0; i < 5; i++) p.update(1 / 60);
    expect(p.ready).toBe(true);
    expect(p.sprite.texture.key).toBe('world-page');
    expect(p.sprite.frame.name).toBe('idle_down_0');
    expect(pages.loads.filter((k) => k === 'broken_menu-0').length).toBe(asked);
    p.destroy();
  });

  it('draws a hero in Christmas clothes from the menu page of that set', () => {
    expect(dressed('hero', false)).toBe('hero');
    expect(dressed('hero', true)).toBe('hero_xmas');
    expect(dressed('nobody', true)).toBe('nobody');
    const p = menuPuppet(dressed('hero', true));
    expect(pages.pending.has('hero_xmas_menu-0')).toBe(true);
    expect(pages.pending.has('hero_menu-0')).toBe(false);
    land('hero_xmas_menu-0');
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('hero_xmas_menu-0');
    expect(p.sprite.frame.name).toBe('hero_xmas/idle_down_0');
    p.destroy();
  });

  it('keeps the shadow and the figure size the same before and after the swap', () => {
    const p = menuPuppet('swap');
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('world-page');
    const shadow = shadowOf(p);
    const base = (p as unknown as { baseScale: number }).baseScale;
    land('swap_menu-0');
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('swap_menu-0');
    expect(shadowOf(p)).toBeCloseTo(shadow, 9);
    // the figure stays the same height on screen: 100 px a figure at base before, 420 after
    expect((p as unknown as { baseScale: number }).baseScale * 420).toBeCloseTo(base * 100, 9);
    p.destroy();
  });

  it('goes back to the world frames when its page goes away', () => {
    const p = menuPuppet('gone');
    land('gone_menu-0');
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('gone_menu-0');
    pages.loaded.delete('gone_menu-0');
    p.update(1 / 60);
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('world-page');
    expect(p.sprite.frame.name).toBe('idle_down_0');
    p.destroy();
  });
});
