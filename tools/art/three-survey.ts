import * as T from 'three';
import { newGame } from '../../src/core/state.ts';
import { content } from '../../src/data/content.ts';
import { CameraRig } from '../../src/game/three/camera.ts';
import { Scenery } from '../../src/game/three/scenery.ts';
import { ScenicPaint } from '../../src/game/three/sculpt.ts';
import { Surfaces, Terrain } from '../../src/game/three/terrain.ts';
import { Land, noise, WATER } from '../../src/game/three/land.ts';
import { trestle } from '../../src/game/three/bridges.ts';
import { Falls } from '../../src/game/three/falls.ts';
import '../../src/game/three/skylight.ts';

// Lighter turquoise in the shallows, batik contours where the waves break.
function tide(land: Land) {
  const { w, h } = land.area,
    scale = 14;
  const sheet = document.createElement('canvas');
  sheet.width = w * scale;
  sheet.height = h * scale;
  const ink = sheet.getContext('2d')!;
  const data = ink.createImageData(sheet.width, sheet.height);
  for (let j = 0; j < sheet.height; j++) {
    for (let i = 0; i < sheet.width; i++) {
      const x = i / scale,
        z = j / scale;
      const depth = WATER - land.ground(x, z);
      const k = Math.max(0, Math.min(1, depth * 1.23 - 0.15 + 0.28 * (noise(x * 0.6, z * 0.7, 52) - 0.55)));
      const wave = 16 * noise(x * 1.2, z * 8, 151) + 6 * noise(x * 2, z * 22, 172);
      const coast = depth + 0.135 * noise(x * 3, z * 4, 55);
      const rim = coast < 0.183 ? 69 : Math.abs(coast - 0.296) < 0.059 ? 27 : 0;
      const q = 4 * (i + j * sheet.width);
      data.data[q] = 92 - 56 * k + wave + rim;
      data.data[q + 1] = 178 - 77 * k + wave + rim;
      data.data[q + 2] = 178 - 51 * k + wave + rim;
      data.data[q + 3] = 255;
    }
  }
  ink.putImageData(data, 0, 0);
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map, roughness: 1 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(w / 2, WATER, h / 2);
  mesh.receiveShadow = true;
  return mesh;
}

export async function survey() {
  const model = newGame(content, { hero: 'ellie', xmas: false, seed: 20261219 });
  const area = content.areas.island!;
  const { w, h } = area;
  const land = new Land(area, w, content.railway);
  const r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  r.setSize(w * 20, h * 20, false);
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFShadowMap;
  const ready = new Promise<void>((resolve, reject) => {
    T.DefaultLoadingManager.onLoad = resolve;
    T.DefaultLoadingManager.onError = (url) => reject(new Error('Could not open ' + url.slice(0, 48)));
  });
  const surfaces = new Surfaces();
  await ready;
  const scene = new T.Scene();
  scene.background = new T.Color(0x3a7992);
  // Compress the vertical extent of the frustum by sin(pitch). A town at
  // (x,z) projects to exactly (x*scale,z*scale), including at the corners.
  const pitch = 1.115;
  const y = (h * Math.sin(pitch)) / 2;
  const camera = new T.OrthographicCamera(-w / 2, w / 2, y, -y, 1, 440);
  camera.position.set(w / 2, 214 * Math.sin(pitch), h / 2 + 214 * Math.cos(pitch));
  camera.lookAt(w / 2, 0, h / 2);
  const key = new T.DirectionalLight(0xffe2b9, 3.57);
  key.target.position.set(w / 2, 0, h / 2);
  key.position.set(w / 2 - 81, 142, h / 2 - 54);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  Object.assign(key.shadow.camera, { left: -105, right: 105, bottom: -105, top: 105, near: 10, far: 360 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00021;
  key.shadow.normalBias = 0.038;
  key.shadow.radius = 1.35;
  const fill = new T.DirectionalLight(0xffecce, 0.78);
  fill.position.set(3, 2, 5);
  scene.add(key, key.target, fill, new T.HemisphereLight(0xe2f3ff, 0xc6a18c, 1.84));
  const paint = new ScenicPaint(surfaces.foliage, surfaces.detail, surfaces.hedge);
  const models = new Scenery(land, paint, false);
  const rig = new CameraRig();
  rig.width = w;
  rig.look.set(w / 2, 0, h / 2);
  models.update(model, rig);
  const terrain = new Terrain(land, surfaces, false);
  terrain.update(w / 2, h / 2, w);
  const falls = new Falls(land, paint.material, false);
  falls.update(107, 8, 1, true);
  scene.add(models.root, terrain.root, falls.root, tide(land));
  for (const span of land.bridges) {
    const deck = new T.Mesh(trestle(span, !span.flag, false).geometry, paint.material);
    deck.position.set(span.x + span.w / 2, 0, span.y + span.h / 2);
    deck.rotation.y = span.alongZ ? 0 : Math.PI / 2;
    deck.castShadow = deck.receiveShadow = true;
    scene.add(deck);
  }
  r.render(scene, camera);
  const triangles = r.info.render.triangles;
  const png = r.domElement.toDataURL('image/png').split(',')[1]!;
  falls.dispose();
  terrain.dispose();
  models.dispose();
  paint.dispose();
  surfaces.dispose();
  r.dispose();
  return { png, models: models.visible, triangles };
}
