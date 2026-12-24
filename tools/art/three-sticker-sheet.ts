// Photograph actual equipment and scenery on a transparent background.
// Trim the silhouette before adding a narrow edge so tiny tools read against
// both the cream journal pages and the dark hotbar.
import * as T from 'three';
import { content } from '../../src/data/content.ts';
import { parseTool } from '../../src/game/three/cast/tools.ts';
import { Falls } from '../../src/game/three/falls.ts';
import { itemModel } from '../../src/game/three/goods/index.ts';
import { Land } from '../../src/game/three/land.ts';
import { modelFor } from '../../src/game/three/scenery.ts';
import { bake, ScenicPaint } from '../../src/game/three/sculpt.ts';
import { Surfaces } from '../../src/game/three/terrain.ts';
import '../../src/game/three/skylight.ts';

function layer(w: number, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  return g;
}

function frame(g: CanvasRenderingContext2D, name: string) {
  const n = g.canvas.width;
  const pixels = g.getImageData(0, 0, n, n).data;
  let x = n,
    y = n,
    a = -1,
    b = -1;
  for (let i = 0; i < n * n; i++) {
    if (pixels[i * 4 + 3]! < 48) continue;
    const u = i % n,
      v = Math.floor(i / n);
    x = Math.min(x, u);
    y = Math.min(y, v);
    a = Math.max(a, u);
    b = Math.max(b, v);
  }
  if (a < x || b < y || !x || !y || a === n - 1 || b === n - 1) throw new Error('Empty or clipped model ' + name);
  return [x - 1, y - 1, a - x + 3, b - y + 3] as const;
}

function stamp(renderer: T.WebGLRenderer, n: number) {
  const photo = layer(renderer.domElement.width);
  const m = n * 2;
  const ink = layer(m),
    base = layer(m),
    badge = layer(m);
  return (name: string) => {
    photo.clearRect(0, 0, photo.canvas.width, photo.canvas.height);
    photo.drawImage(renderer.domElement, 0, 0);
    const [x, y, w, h] = frame(photo, name);
    const k = (m * 0.866) / Math.max(w, h);
    for (const g of [ink, base, badge]) g.clearRect(0, 0, m, m);
    base.drawImage(photo.canvas, x, y, w, h, (m - w * k) / 2, (m - h * k) / 2, w * k, h * k);
    const stroke = (col: string, r: number, offset: number) => {
      ink.clearRect(0, 0, m, m);
      ink.drawImage(base.canvas, 0, 0);
      ink.globalCompositeOperation = 'source-in';
      ink.fillStyle = col;
      ink.fillRect(0, 0, m, m);
      ink.globalCompositeOperation = 'source-over';
      for (let j = 0; j < 24; j++) {
        const a = (j * Math.PI) / 12;
        badge.drawImage(ink.canvas, Math.cos(a) * m * r, Math.sin(a) * m * r + m * offset);
      }
    };
    stroke('#fff3cb', 0.026, 0.006);
    stroke('#452733', 0.015, 0.005);
    badge.drawImage(base.canvas, 0, 0);
    return badge.canvas;
  };
}

function object(name: string, paint: ScenicPaint) {
  if (name === 'waterfall') {
    const area = content.areas.island!;
    const falls = new Falls(new Land(area, area.w, content.railway), paint.material, false);
    falls.update(107, 8, 1, true);
    // Keep the central cascade and the two rock outcrops, without the
    // surrounding cliff or spray outside the camera.
    const group = falls.root;
    group.position.set(0, 0, 0);
    for (const o of group.children) {
      if (o instanceof T.InstancedMesh) o.visible = false;
      else if (o instanceof T.Mesh) {
        o.geometry.computeBoundingBox();
        if (o.geometry.boundingBox!.max.x > 5) o.visible = false;
      }
    }
    return { model: group, dispose: () => falls.dispose() };
  }
  const item = content.items[name],
    def = content.objects[name];
  const geometry = item ? itemModel(item, false) : bake(modelFor(name, def!.w ?? 1, def!.h ?? 1, 0, false)!);
  if (!geometry) throw new Error('Missing model ' + name);
  // At hotbar size a normal axe handle can be less than a pixel wide.
  // Keep the same proportions along its length and broaden its profile.
  const hand = parseTool(name)?.kind;
  if (hand && hand !== 'bucket') {
    const width = { sword: 1.84, axe: 1.56, pick: 1.14, rod: 1.3, bow: 1.21, spade: 1.6 }[hand];
    geometry
      .rotateZ(0.49)
      .scale(width, 1, 1.38)
      .rotateZ(hand === 'axe' || hand === 'pick' ? -0.55 : -0.71);
  }
  const model = new T.Mesh(geometry, paint.material);
  return { model, dispose: () => geometry.dispose() };
}

export async function shoot() {
  const ready = new Promise<void>((resolve, reject) => {
    T.DefaultLoadingManager.onLoad = resolve;
    T.DefaultLoadingManager.onError = () => reject(new Error('Could not load island materials'));
  });
  const textures = new Surfaces();
  await ready;
  const r = new T.WebGLRenderer({ alpha: true, antialias: true });
  r.setSize(672, 672, false);
  const scene = new T.Scene();
  const paint = new ScenicPaint(textures.foliage, textures.detail, textures.hedge);
  paint.focus.value.set(999, 999, 0, 0);
  paint.breeze.value = 0;
  const key = new T.DirectionalLight(0xffedd4, 2.53);
  const rim = new T.DirectionalLight(0xffde8d, 3.75);
  key.position.set(-4, 6, 5);
  rim.position.set(5, 3, -3);
  scene.add(key, rim, new T.HemisphereLight(0xfff9f1, 0xccbfdb, 1.97));
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 100);
  cam.position.z = 36;
  const shootSheet = (names: string[], cell: number, cols: number) => {
    const page = layer(cell * cols, cell * Math.ceil(names.length / cols));
    const print = stamp(r, cell);
    for (const [i, name] of names.entries()) {
      const { model, dispose } = object(name, paint);
      const bounds = new T.Box3().setFromObject(model, true),
        size = bounds.getSize(new T.Vector3());
      const ratio = size.y / Math.max(size.x, size.z);
      let yaw = content.items[name]?.place || !content.items[name] ? -0.54 : -0.29;
      let pitch = 0.26 + 0.524 * (1 - Math.min(1, ratio * 1.18));
      if (/(_pick|_axe|_sword|_spade|rod|bow|stick|arrow|bone)$/.test(name)) {
        yaw = -0.085;
        pitch = 0.087;
      }
      if (/^(wishing_star|map|letter|star|starfish|heart|web)$/.test(name)) yaw = -0.093;
      if (name === 'waterfall') yaw = -0.27;
      const frame = new T.Group();
      model.position.sub(bounds.getCenter(new T.Vector3()));
      frame.add(model);
      frame.rotation.set(pitch, yaw, 0);
      scene.add(frame);
      cam.zoom = 1.89 / size.length();
      cam.updateProjectionMatrix();
      r.render(scene, cam);
      const picture = print(name);
      page.drawImage(picture, (i % cols) * cell, Math.floor(i / cols) * cell, cell, cell);
      scene.remove(frame);
      dispose();
    }
    return { png: page.canvas.toDataURL('image/png').split(',')[1]!, names, cell, cols };
  };
  const goods = Object.keys(content.items).sort();
  const landmarks = [
    ...new Set(
      Object.values(content.stickers)
        .map((s) => s.art)
        .filter((name) => !name.startsWith('face_') && !content.items[name]),
    ),
  ].sort();
  const sheets = { items: shootSheet(goods, 128, 16), places: shootSheet(landmarks, 256, 7) };
  paint.dispose();
  textures.dispose();
  r.dispose();
  return sheets;
}
