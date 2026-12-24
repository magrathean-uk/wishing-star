// Menu figures need to sit between the paper cards and their labels. Render
// their island rigs off screen and give Phaser a transparent, animated print.
// All cards share a render target. Only the current page owns canvas textures.
import * as T from 'three';
import { worn } from '../../core/gear.ts';
import type { Clip, Dir } from '../../core/types.ts';
import { prefersLessMotion } from '../puppet.ts';
import type { UI } from '../scenes/UI.ts';
import type { FigurePage } from '../ui/figure.ts';
import { dressedActor, type CastActor, castHeight, createActor } from './cast.ts';
import { parseTool, toolGeo } from './cast/tools.ts';
import { Sample } from './sample.ts';
import { Equipment } from './equipment.ts';
import { ModelPrint, plinth } from './print.ts';
import { Rings } from './rings.ts';
import { isFilled } from '../tint.ts';

const sizes = { gear: 512, mirror: 256, journal: 320, friends: 192 };
const heights = { gear: 389, mirror: 215, journal: 240, friends: 148 };

export class Figures {
  private target?: T.WebGLRenderTarget;
  private live = new Set<ModelPrint>();
  private readonly renderer: T.WebGLRenderer;
  /** The leaves of the island, for a plant on the stand. The stage owns the picture. */
  readonly canopy: T.Texture;
  constructor(renderer: T.WebGLRenderer, canopy: T.Texture) {
    this.renderer = renderer;
    this.canopy = canopy;
  }
  create(ui: UI, id: string, tall: number, page: FigurePage): ModelFigure {
    const figure = new ModelFigure(this, ui, id, tall, page);
    this.live.add(figure);
    return figure;
  }

  sample(ui: UI, x: number, size: number): Sample {
    const item = new Sample(this, ui, x, size);
    this.live.add(item);
    return item;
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

  release(figure: ModelPrint): void {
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

export class ModelFigure extends ModelPrint {
  zoom = 1;
  private readonly lens: T.OrthographicCamera;
  private readonly actor: CastActor;
  private readonly shade = new Rings();
  private readonly base?: ReturnType<typeof plinth>;
  private readonly gear?: Equipment;
  private bow?: T.Group;
  private leather?: T.MeshStandardMaterial;
  private tool: string | null = null;
  private clip: Clip = 'idle';
  private readonly tall: number;
  private readonly page: FigurePage;
  constructor(owner: Figures, ui: UI, id: string, tall: number, page: FigurePage) {
    super(owner, ui, sizes[page], 'figure');
    this.tall = tall;
    this.page = page;
    const data = ui.g.c;
    const def = data.chars[id] ?? data.animals[id] ?? data.mobs[id]!;
    const h = castHeight(id, def.body);
    this.sprite.setOrigin(0.5, 0.87);
    const a = (this.actor = createActor(dressedActor(id, ui.g.s.xmas), def.body, !!data.heroes[id]));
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
    if (!this.dirty && (reduced || this.wait > 0 || isFilled(this.sprite))) return;
    this.dirty = false;
    this.wait = this.gear || this.clip === 'cheer' ? 1 / 20 : 1 / 8;
    if (this.gear) this.actor.root.rotation.y = -0.28 + (reduced ? 0 : Math.sin(this.t * 1.48) * 0.11);
    this.actor.pose(this.clip, this.t, this.t % 1, this.tool, reduced);
    void this.print(this.lens);
  }
  protected dispose(): void {
    this.shade.dispose();
    this.base?.geometry.dispose();
    this.base?.material.dispose();
    this.gear?.dispose();
    this.leather?.dispose();
    this.actor.dispose();
  }
}
