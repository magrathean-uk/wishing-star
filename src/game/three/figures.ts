// Menu figures need to sit between the paper cards and their labels. Render
// their island rigs off screen and give Phaser a transparent, animated print.
// All cards share a render target. Only the current page owns canvas textures.
import type Phaser from 'phaser';
import * as T from 'three';
import { worn } from '../../core/gear.ts';
import type { Clip, Dir } from '../../core/types.ts';
import { prefersLessMotion } from '../puppet.ts';
import type { UI } from '../scenes/UI.ts';
import type { FigurePage } from '../ui/figure.ts';
import { type CastActor, castHeight, createActor } from './cast.ts';
import { parseTool, toolGeo } from './cast/tools.ts';
import { Equipment } from './equipment.ts';
import { star } from './decoration.ts';
import { Rings } from './rings.ts';
import { bake, Sculpture } from './sculpt.ts';

const sizes = { gear: 512, mirror: 256, journal: 320, friends: 192 };
const heights = { gear: 389, mirror: 215, journal: 240, friends: 148 };
let serial = 0;

export class Figures {
  private target?: T.WebGLRenderTarget;
  private live = new Set<ModelFigure>();
  private readonly renderer: T.WebGLRenderer;
  constructor(renderer: T.WebGLRenderer) {
    this.renderer = renderer;
  }
  create(ui: UI, id: string, tall: number, page: FigurePage): ModelFigure {
    const figure = new ModelFigure(this, ui, id, tall, page);
    this.live.add(figure);
    return figure;
  }

  render(scene: T.Scene, lens: T.Camera, size: number, bytes: Uint8Array): Promise<unknown> {
    const r = this.renderer;
    if (!this.target) {
      this.target = new T.WebGLRenderTarget(size, size, {
        colorSpace: T.SRGBColorSpace,
        samples: Math.min(4, r.capabilities.maxSamples),
      });
    } else if (this.target.width !== size) this.target.setSize(size, size);
    const prev = r.getRenderTarget(),
      colour = r.getClearColor(new T.Color()),
      alpha = r.getClearAlpha();
    try {
      r.setClearColor(0, 0);
      r.setRenderTarget(this.target);
      r.render(scene, lens);
      return r.readRenderTargetPixelsAsync(this.target, 0, 0, size, size, bytes);
    } finally {
      r.setRenderTarget(prev);
      r.setClearColor(colour, alpha);
    }
  }

  lost(): boolean {
    return this.renderer.getContext().isContextLost();
  }

  release(figure: ModelFigure): void {
    this.live.delete(figure);
    if (this.live.size === 0) {
      this.target?.dispose();
      this.target = undefined;
    }
  }
  dispose(): void {
    for (const f of this.live) f.destroy();
  }
}

function plinth(h: number): T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> {
  const stand = new Sculpture();
  const disc = (r: number, y: number, height: number, colour: number) => {
    const mesh = new T.Mesh(new T.CylinderGeometry(r, r, height, 64), new T.MeshStandardMaterial({ color: colour }));
    mesh.position.y = y;
    stand.add(mesh);
  };
  disc(0.328, -0.071, 0.012, 0x402822);
  disc(0.324, -0.06, 0.016, 0xe2b269);
  disc(0.309, -0.034, 0.041, 0x23505b);
  disc(0.317, -0.013, 0.013, 0xe6b760);
  disc(0.304, -0.005, 0.008, 0x245361);
  disc(0.284, -0.002, 0.003, 0x366c72);
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14;
    const jewel = star(i % 2 ? 0xd59f55 : 0xffdf97, i % 2 ? 0.009 : 0.016, 4);
    jewel.position.set(Math.sin(a) * 0.309, -0.035, Math.cos(a) * 0.309);
    jewel.rotation.y = a;
    stand.add(jewel);
  }
  const piece = new T.Mesh(
    bake(stand),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }),
  );
  piece.scale.setScalar(h);
  return piece;
}

export class ModelFigure {
  readonly sprite: Phaser.GameObjects.Sprite;
  zoom = 1;
  private readonly key = 'three-figure-' + ++serial;
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly scene = new T.Scene();
  private readonly lens: T.OrthographicCamera;
  private readonly actor: CastActor;
  private readonly picture: ImageData;
  private readonly bytes: Uint8Array;
  private readonly shade = new Rings();
  private readonly base?: ReturnType<typeof plinth>;
  private readonly gear?: Equipment;
  private bow?: T.Group;
  private leather?: T.MeshStandardMaterial;
  private tool: string | null = null;
  private clip: Clip = 'idle';
  private dead = false;
  private pending = false;
  private dirty = true;
  private t = serial * 0.493;
  private wait = 0;

  private readonly owner: Figures;
  private readonly ui: UI;
  private readonly tall: number;
  private readonly page: FigurePage;
  constructor(owner: Figures, ui: UI, id: string, tall: number, page: FigurePage) {
    this.owner = owner;
    this.ui = ui;
    this.tall = tall;
    this.page = page;
    const size = sizes[page],
      data = ui.g.c;
    const def = data.chars[id] ?? data.animals[id] ?? data.mobs[id]!;
    const h = castHeight(id, def.body);
    this.texture = ui.textures.createCanvas(this.key, size, size)!;
    this.picture = this.texture.context.createImageData(size, size);
    this.bytes = new Uint8Array(size * size * 4);
    this.sprite = ui.add.sprite(0, 0, this.key).setOrigin(0.5, 0.87).setVisible(false);
    const a = (this.actor = createActor(id, def.body, !!data.heroes[id]));
    a.root.rotation.y = page === 'gear' ? -0.28 : page === 'journal' ? -0.35 : 0.185;
    this.shade.contact(0, 0.002, 0, 0.25 * h, 0.42);
    this.shade.show();
    this.scene.add(this.shade.root);
    if (page === 'gear') {
      this.base = plinth(h);
      this.scene.add(this.base);
      this.gear = new Equipment();
      this.dress();
    }
    const lamp = new T.DirectionalLight(0xffecd6, 1.87),
      rim = new T.DirectionalLight(0xffd58a, 2.4);
    lamp.position.set(-3, 4, 5);
    rim.position.set(4, 3, -4);
    this.scene.add(a.root, lamp, rim, new T.HemisphereLight(0xfff5f1, 0xb4b3d9, 1.77));
    const lens = (this.lens = new T.OrthographicCamera(-0.69 * h, 0.69 * h, 1.2 * h, -0.18 * h, 0.01, 24));
    lens.position.set(0, 1.39, 9);
    lens.lookAt(0, 0, 0);
  }

  setPos(x: number, y: number): void {
    this.sprite.setPosition(x, y);
    const factor = this.page === 'mirror' ? 1.39 : this.page === 'journal' ? 1.22 : 1;
    const height = Math.min(heights[this.page], 64 * this.tall * this.zoom * factor);
    this.sprite.setDisplaySize(height * 1.38, height * 1.38);
  }

  dress(): void {
    const g = this.ui.g,
      root = this.actor.root;
    this.gear?.update(g, root);
    const sword = worn(g, 'sword'),
      bow = worn(g, 'bow');
    this.tool = sword ?? bow;
    this.dirty = true;
    // When both are equipped the spare bow hangs behind the left shoulder.
    const spine = root.getObjectByName('spine');
    if (!spine) return;
    if (sword && bow && !this.bow) {
      const geo = toolGeo(parseTool(bow)!);
      const leather = (this.leather = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.57 }));
      const sling = (this.bow = new T.Group());
      sling.add(new T.Mesh(geo.matte, leather), new T.Mesh(geo.metal, leather));
      const scale = (spine.getObjectByName('neck')?.position.y ?? 0.36) / 0.36;
      sling.scale.setScalar(0.94 * scale);
      sling.rotation.set(0, 1.56, -0.77, 'ZXY');
      sling.position.set(0.08 * scale, 0.17 * scale, -0.24 * scale);
      spine.add(sling);
    }
    if (this.bow) this.bow.visible = !!sword && !!bow;
  }

  play(clip: Clip, _dir: Dir): void {
    if (this.clip === clip) return;
    this.clip = clip;
    this.dirty = true;
  }

  update(dt: number): void {
    this.t += dt;
    this.wait -= dt;
    if (this.dead || this.pending) return;
    const reduced = prefersLessMotion();
    if (!this.dirty && (reduced || this.wait > 0 || this.sprite.tintFill)) return;
    this.dirty = false;
    this.wait = this.gear || this.clip === 'cheer' ? 1 / 20 : 1 / 8;
    if (this.gear) this.actor.root.rotation.y = -0.28 + (reduced ? 0 : Math.sin(this.t * 1.48) * 0.11);
    this.actor.pose(this.clip, this.t, this.t % 1, this.tool, reduced);
    this.pending = true;
    void this.print();
  }

  private async print(): Promise<void> {
    const size = sizes[this.page],
      stride = size * 4;
    try {
      await this.owner.render(this.scene, this.lens, size, this.bytes);
      if (this.dead) return;
      for (let i = 0; i < size; i++) {
        const start = (size - 1 - i) * stride;
        this.picture.data.set(this.bytes.subarray(start, start + stride), i * stride);
      }
      this.texture.context.putImageData(this.picture, 0, 0);
      this.texture.refresh();
      this.sprite.setVisible(true);
    } catch (error) {
      if (!this.dead) {
        this.dirty = true;
        if (!this.ui.game.isBooted || this.owner.lost()) return;
        throw error;
      }
    } finally {
      this.pending = false;
    }
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.shade.dispose();
    this.base?.geometry.dispose();
    this.base?.material.dispose();
    this.gear?.dispose();
    this.leather?.dispose();
    this.actor.dispose();
    this.sprite.destroy();
    if (this.ui.textures?.exists(this.key)) this.ui.textures.remove(this.key);
    this.owner.release(this);
  }
}
