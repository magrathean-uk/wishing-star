// A photograph is staged once with the same character rigs as the island.
// The album and the wall keep the saved cast, even after a change of hero.
import * as T from 'three';
import type { Game, PhotoScene } from '../../core/types.ts';
import { PHOTO_SCENERY } from '../photoScenes.ts';
import { dinghy } from './boat.ts';
import { dressedActor, castHeight, createActor, type CastActor } from './cast.ts';
import { star, painting } from './decoration.ts';
import { Rings } from './rings.ts';
import type { Preload } from './preload.ts';
import type { RoomJob } from './streaming.ts';
import { starterPrint } from './printsPack.ts';
import { modelFor } from './scenery.ts';
import { bake, Sculpture, type ScenicPaint, vary } from './sculpt.ts';

const w = 1080,
  h = 540;
export class Portraits {
  private readonly renderer: T.WebGLRenderer;
  private readonly paint: ScenicPaint;
  private readonly cache = new Map<string, HTMLCanvasElement>();
  private loading?: { key: string; image: HTMLImageElement };
  constructor(renderer: T.WebGLRenderer, paint: ScenicPaint) {
    this.renderer = renderer;
    this.paint = paint;
  }
  // Local packs may include the default family prints. Fetch exactly one
  // matching file. Only publish a complete decode from the current game.
  prefetch(g: Game): void {
    this.loading = undefined;
    const { photos, xmas, hero } = g.s;
    if (photos.hung !== 'cottage' || !/^https?:$/.test(location.protocol)) return;
    const hashes = document.head.querySelector<HTMLMetaElement>('meta[name="star-prints"]')?.content;
    if (!hashes) return;
    const ids = photos.pictures.cottage ?? [hero, 'mum'];
    const path = starterPrint(ids, xmas, hashes);
    const key = ['cottage', xmas, ...ids].join('/');
    if (!path || this.cache.has(key)) return;
    const image = new Image();
    this.loading = { key, image };
    image.src = new URL(path, location.href).href;
    void image
      .decode()
      .then(() => {
        if (
          this.loading?.image !== image ||
          image.naturalWidth !== w ||
          image.naturalHeight !== h ||
          this.cache.has(key)
        )
          return;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(image, 0, 0);
        this.remember(key, canvas);
      })
      .catch(() => {
        // A missing pack or a failed decode falls back to the live studio.
      })
      .finally(() => {
        if (this.loading?.image === image) this.loading = undefined;
      });
  }
  capture(g: Game, where: PhotoScene, ids: readonly string[]): HTMLCanvasElement {
    const print = this.picture(g, where, ids);
    if (print) return print;
    // The browser took the graphics away for a moment. Hand out an empty
    // print, but never remember it: the next request takes the picture again.
    const blank = document.createElement('canvas');
    blank.width = w;
    blank.height = h;
    return blank;
  }
  /** The finished print, or nothing while the 3D graphics context is lost. */
  picture(g: Game, where: PhotoScene, ids: readonly string[]): HTMLCanvasElement | undefined {
    const key = [where, g.s.xmas, ...ids].join('/');
    if (!this.cache.has(key)) {
      // The album and a direct start at home still get a complete print.
      const job = this.prepare(g, where, ids);
      let step = job.next(true);
      while (!step.done) step = job.next(true);
    }
    return this.cache.get(key);
  }
  *prepare(g: Game, where: PhotoScene, ids: readonly string[], preload?: Preload): RoomJob {
    const winter = g.s.xmas,
      key = [where, winter, ...ids].join('/');
    // While walking, allow an in-flight print a few frames to decode.
    // Direct entry always finishes synchronously, even without a network.
    if (preload) {
      for (let i = 0; this.loading?.key === key && i < 6; i++) if (yield 'frame') break;
    }
    const renderer = this.renderer,
      material = this.paint.material;
    // Without a graphics context there is nothing to photograph.
    if (this.cache.has(key) || renderer.getContext().isContextLost()) return;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const photo = canvas.getContext('2d')!;
    const sky = PHOTO_SCENERY[where];
    const set = new T.Scene(),
      group = new Sculpture(),
      props = new T.Group();
    const figures: CastActor[] = [];
    const shadows = new Rings();
    const festive = where === 'great_tree',
      sea = where === 'jetty_photo',
      house = where === 'cottage',
      hill = where === 'built_bench_photo';
    const zoom = ids.length > 4 ? 1.186 : 1;
    const lens = new T.OrthographicCamera(-2.437 * zoom, 2.437 * zoom, 1.2185 * zoom, -1.2185 * zoom, 0.1, 48);
    lens.position.set(0, 2.244, 8);
    lens.lookAt(0, 0.989, 0);
    const colour = house && !winter ? 0xffcc8a : sky.sky;
    set.background = new T.Color(colour);
    set.fog = new T.Fog(colour, 10.184, 17.91);
    const fill = new T.HemisphereLight(0xffefe4, 0x9284a2, 1.44);
    const keyLight = new T.DirectionalLight(0xffecbf, 1.468);
    keyLight.position.set(4, 5, 3);
    const rim = new T.DirectionalLight(0xffc690, 1.762);
    rim.position.set(-5, 3, -3);
    set.add(keyLight, fill, rim, shadows.root);
    const add = (id: string, x: number, z: number, s: number, yaw = 0, y = 0) => {
      const d = g.c.objects[id];
      const o = id === 'dinghy' ? dinghy() : modelFor(id, d?.w ?? 1, d?.h ?? 1, 1, winter);
      if (!o) return;
      o.scale.setScalar(s);
      o.position.set(x, y, z);
      o.rotation.y = yaw;
      props.add(o);
    };
    const geometry: T.BufferGeometry[] = [];
    let target: T.WebGLRenderTarget | undefined;
    // The context can go and come back while the pixels are on their way.
    let lost = false;
    const drop = () => {
      lost = true;
    };
    // A turn away from the door can cancel at any yield. None of the
    // live camera, target or paint settings may be held across frames.
    try {
      const grass = winter ? 0xe3e6ec : 0x829d54;
      if (sea) {
        group.box(0x539cab, 0, -0.348, 0, 19, 0.241, 23);
        for (let i = 0; i < 46; i++) {
          const z = -5.5 + (i % 7) * 1.24;
          group.box(0xabe4de, Math.sin(i * 0.79) * 3.08, -0.216, z, 0.38 + 0.21 * Math.cos(i * 5.438), 0.014, 0.043);
        }
        for (let j = 0; j < 13; j++)
          group.box(vary(0xad7051, 4, j), -0.798 + j * 0.315, -0.058, 0.014, 0.299, 0.112, 1.919);
        for (const x of [-0.848, 2.109]) group.post(0x513826, x, 0.083, -0.71, 0.106, 0.868);
        add('dinghy', -1.519, -1.99, 0.777, 0.894, -0.203);
        add('palm', -1.969, -5.621, 0.871, 0.713);
        group.orb(grass, -2, -0.342, -5.6, 1.738, 0.583, 0.731);
      } else {
        group.box(grass, 0, -0.111, 0, 20, 0.221, 26);
        if (house) {
          add('cottage', -0.36, -3.63, 0.747, 0.064);
          add('lamp_post', -1.84, -1.332, 0.881);
        } else if (hill) {
          add('garden_bench', -1.235, -0.71, 0.619, 0.337);
          add('birch', -2.63, -1.531, 0.862, 0.96);
        } else add('great_tree_lit', 0, -3.7, 0.465);
        yield;
        for (const s of [-1, 1]) {
          for (let i = 0; i < 4; i++) {
            add(i % 2 ? 'pine' : 'birch', s * (2.921 + 0.52 * i), -2.327 - 1.7 * i, 0.761 + i * 0.119, i * 0.7);
          }
          yield;
          if (!festive) add('bush', 2.357 * s, -0.632, 0.87);
          else add('lamp_post', 2.38 * s, -1.047, 0.823);
          for (let i = 0; i < 3; i++)
            add('fern', s * (2.014 + i * 0.27), 0.343 + i * 0.374, 0.418 + i * 0.142, i * 1.1);
        }
      }
      if (hill || sea) {
        group.orb(0xffde82, 1.605, 1.164, -6.103, 0.298, 0.298, 0.198, true);
        for (let i = 0; i < 7; i++)
          group.orb(vary(0x698b8f, i, 3), -4 + i * 1.2, -0.285, -7.32, 1.53, 0.951 + 0.443 * Math.cos(i * 2.27), 2.16);
      }
      yield;
      const row = Array.from(ids);
      if (row.length >= 3) row.splice(Math.floor(row.length / 2), 0, row.shift()!);
      for (let i = 0; i < row.length; i++) {
        const id = row[i]!;
        const b = (g.c.chars[id] ?? g.c.animals[id])?.body ?? 'biped';
        const visit = createActor(dressedActor(id, winter), b, id === ids[0]);
        figures.push(visit);
        const slide = i - (row.length - 1) / 2;
        const x = slide * (row.length > 4 ? 0.869 : 0.946) + (sea || hill ? 0.654 : 0);
        const z = 0.053 + Math.abs(slide) * 0.068;
        visit.root.position.set(x, 0, z);
        visit.root.rotation.y = -0.163 * slide;
        visit.root.scale.setScalar(Math.min(1.046, 1.87 / castHeight(id, b)));
        for (let f = 0; f < 20; f++) visit.pose(i % 2 ? 'idle' : 'wave', 1 + f / 54 + i * 0.72, 0.55, null, false);
        shadows.contact(x, 0.026, z, 0.534, 0.456);
        set.add(visit.root);
        yield;
      }
      shadows.show();
      if (festive || house) {
        for (let i = 0; i < 28; i++) {
          const spark = star(i % 2 ? 0xffe48c : 0xffb056, 0.021 + 0.022 * (i % 3), 4, true);
          spark.position.set((i / 27 - 0.5) * 6.151, 2.54 - 0.416 * Math.abs(Math.sin(i * 0.25)), -1.373);
          group.add(spark);
        }
      }
      const geo = bake(group);
      geometry.push(geo);
      set.add(new T.Mesh(geo, material));
      // Keep the original paint order. Bake the cottage and individual
      // plants separately so a whole forest never lands on one frame.
      for (const prop of props.children) {
        yield;
        const backdrop = bake(prop);
        geometry.push(backdrop);
        set.add(new T.Mesh(backdrop, material));
      }
      const urgent = yield;
      if (preload && !urgent) yield* preload.prime(renderer, set, lens);
      const direct = !preload || urgent || (yield 'frame');
      let bytes = new Uint8Array(4 * w * h);
      let pending: 'waiting' | 'ready' | 'retry' = 'ready';
      target = new T.WebGLRenderTarget(w, h, {
        colorSpace: T.SRGBColorSpace,
        samples: Math.min(4, renderer.capabilities.maxSamples),
      });
      renderer.domElement.addEventListener('webglcontextlost', drop);
      const previous = renderer.getRenderTarget(),
        focus = this.paint.focus.value.w,
        wet = this.paint.wet.value,
        glow = this.paint.glow.value;
      try {
        // No sightline cutout from the live camera in the group print.
        this.paint.focus.value.w = 0;
        this.paint.glow.value = 1.2;
        this.paint.wet.value = 0;
        renderer.setRenderTarget(target);
        renderer.render(set, lens);
        if (direct) renderer.readRenderTargetPixels(target, 0, 0, w, h, bytes);
        else {
          // A pixel pack buffer lets Safari keep drawing the live game
          // while the GPU finishes the photograph.
          pending = 'waiting';
          void renderer.readRenderTargetPixelsAsync(target, 0, 0, w, h, bytes).then(
            () => {
              pending = 'ready';
            },
            () => {
              pending = 'retry';
            },
          );
        }
      } finally {
        renderer.setRenderTarget(previous);
        this.paint.focus.value.w = focus;
        this.paint.wet.value = wet;
        this.paint.glow.value = glow;
      }
      // Entering early needs a complete picture on this frame. Keep the
      // fallback bytes independent of any outstanding asynchronous copy.
      for (let i = 0; pending === 'waiting' && i < 12; i++) if (yield 'frame') break;
      if (pending !== 'ready') {
        bytes = new Uint8Array(4 * w * h);
        renderer.readRenderTargetPixels(target, 0, 0, w, h, bytes);
      }
      if (lost || renderer.getContext().isContextLost()) return;
      const picture = photo.createImageData(w, h);
      for (let j = 0; j < h; j++) picture.data.set(bytes.subarray((h - 1 - j) * w * 4, (h - j) * w * 4), j * w * 4);
      photo.putImageData(picture, 0, 0);
    } finally {
      renderer.domElement.removeEventListener('webglcontextlost', drop);
      target?.dispose();
      for (const geo of geometry) geo.dispose();
      shadows.dispose();
      for (const a of figures) a.dispose();
    }
    this.remember(key, canvas);
  }
  private remember(key: string, canvas: HTMLCanvasElement): void {
    if (this.cache.size >= 4 && !this.cache.has(key)) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, canvas);
  }
  clear(): void {
    this.loading = undefined;
    this.cache.clear();
  }
}

const prizes = ['trophy_spider_jockey', 'trophy_creeper_king', 'trophy_crown'];
function cabinet(m: Sculpture, flags: Game['s']['flags']): void {
  const gold = 0xdfad56;
  const wood = 0x72412c;
  m.soft(wood, 12.435, 1.622, 1.157, 2.794, 1.29, 0.196);
  m.box(0x34232a, 12.435, 1.631, 1.267, 2.622, 1.085, 0.057);
  for (const s of [-1, 1]) {
    m.box(gold, 12.435, 1.632 + s * 0.555, 1.264, 2.651, 0.032, 0.051);
    m.box(0xa77444, 12.435, 1.632 + s * 0.64, 1.238, 2.911, 0.071, 0.308);
  }
  for (let i = 0; i < 3; i++) {
    const x = 11.619 + i * 0.814,
      y = 1.686;
    m.post(0xbb7948, x, y, 1.316, 0.381, 0.062).rotation.x = Math.PI / 2;
    m.post(0x503141, x, y, 1.359, 0.325, 0.056).rotation.x = Math.PI / 2;
    m.ring(gold, x, y, 1.39, 0.316);
    m.box(gold, x, 1.229, 1.319, 0.496, 0.102, 0.061);
    if (!flags[prizes[i]!]) continue;
    const emblem = new Sculpture();
    emblem.position.set(x, y, 1.412);
    m.add(emblem);
    if (i === 0) {
      for (const s of [-1, 1]) {
        for (let j = 0; j < 4; j++) {
          const v = (j - 1.5) * 0.066;
          emblem.between(gold, [s * 0.077, v, 0.043], [s * 0.186, v * 1.6, 0.087], 0.018);
          emblem.between(gold, [s * 0.186, v * 1.6, 0.087], [s * 0.239, v * 2.1, 0.021], 0.016);
        }
      }
      emblem.orb(0xc09851, 0, 0.085, 0.055, 0.118, 0.128, 0.094);
      emblem.orb(0xe9c472, 0, -0.086, 0.055, 0.097, 0.093, 0.083);
      for (const s of [-1, 1]) emblem.orb(0x83363a, 0.04 * s, -0.079, 0.14, 0.023);
    } else if (i === 1) {
      const gem = star(0x2d9c73, 0.199, 4);
      gem.position.z = 0.08;
      emblem.add(gem);
      for (const s of [-1, 1]) {
        const a = emblem.orb(gold, s * 0.161, 0.074, 0.058, 0.061, 0.157, 0.035);
        a.rotation.z = -s * 0.584;
      }
      emblem.soft(gold, 0, -0.168, 0.077, 0.446, 0.085, 0.092);
    } else {
      for (let j = -2; j <= 2; j++) emblem.point(gold, j * 0.081, 0.044, 0.043, 0.079, 0.318 - 0.032 * Math.abs(j));
      emblem.box(gold, 0, -0.086, 0.061, 0.417, 0.155, 0.129);
      emblem.box(0xffd065, 0, -0.172, 0.074, 0.451, 0.048, 0.138);
      for (const j of [-1, 0, 1])
        emblem.orb(j === 0 ? 0xd53453 : 0xfad890, j * 0.14, -0.065, 0.132, j === 0 ? 0.061 : 0.035);
    }
  }
}

export class Keepsakes {
  readonly root = new T.Group();
  private previous = '';
  private readonly material: T.Material;
  private board?: T.Mesh;
  private readonly photo = new T.Mesh(
    new T.PlaneGeometry(0.935, 0.4675),
    new T.MeshBasicMaterial({ toneMapped: false }),
  );
  constructor(material: T.Material) {
    this.material = material;
    this.photo.position.set(6.592, 1.664, 1.268);
    this.root.add(this.photo);
  }
  *prepare(g: Game, studio: Portraits, preload?: Preload): RoomJob {
    const { photos, hero } = g.s;
    yield* studio.prepare(g, photos.hung, [...(photos.pictures[photos.hung] ?? [hero, 'mum'])], preload);
    if (!(yield 'frame')) this.update(g, studio);
  }
  update(g: Game, studio: Portraits): void {
    const { photos, flags: f } = g.s;
    const ids = photos.pictures[photos.hung] ?? [g.s.hero, 'mum'];
    const stamp = [photos.hung, ...ids, f.house2, f.house3, ...prizes.map((id) => f[id]), g.s.xmas].join('/');
    if (stamp === this.previous) return;
    this.previous = stamp;
    const print = studio.picture(g, photos.hung, ids);
    if (!print) {
      // No picture while the graphics context is lost. Ask again on the next frame.
      this.previous = '';
      return;
    }
    if (this.board) {
      this.board.geometry.dispose();
      this.root.remove(this.board);
    }
    const m = new Sculpture();
    m.box(0x482827, 6.592, 1.664, 1.105, 1.103, 0.681, 0.126);
    m.box(0xedbe68, 6.592, 1.664, 1.188, 1.047, 0.615, 0.063);
    m.box(0xffecbd, 6.592, 1.664, 1.237, 1.004, 0.56, 0.031);
    if (f.house2) cabinet(m, f);
    if (f.house3) {
      m.add(painting(7.481, 2.097, 1.128, 0.567, 0.51), painting(8.118, 2.097, 1.128, 0.564, 0.51, false));
    }
    this.board = new T.Mesh(bake(m), this.material);
    this.root.add(this.board);
    const tex = new T.CanvasTexture(print);
    tex.colorSpace = T.SRGBColorSpace;
    this.photo.material.map?.dispose();
    this.photo.material.map = tex;
    this.photo.material.needsUpdate = true;
  }
  dispose(): void {
    this.board?.geometry.dispose();
    this.photo.geometry.dispose();
    this.photo.material.map?.dispose();
    this.photo.material.dispose();
    this.root.clear();
  }
}
