import * as T from 'three';
import { content } from '../../src/data/content.ts';
import { createActor, trimCastCache } from '../../src/game/three/cast.ts';
import '../../src/game/three/skylight.ts';

interface Turn {
  id: string;
  name: string;
  original: string;
}
export async function castSheet(turns: Turn[], cols: number): Promise<string> {
  const r = new T.WebGLRenderer({ alpha: true, antialias: true });
  r.setSize(432, 432, false);
  const scene = new T.Scene(),
    key = new T.DirectionalLight(0xfff0dd, 2.1),
    rim = new T.DirectionalLight(0xffedce, 2.65);
  key.position.set(-4, 5, 6);
  rim.position.set(4, 5, -4);
  scene.add(key, rim, new T.HemisphereLight(0xfffefe, 0xf3efff, 1.88));
  const camera = new T.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 24);
  camera.position.set(0, 0, 8);
  const w = 688,
    h = 243,
    gap = 8,
    header = 85,
    tile = 167;
  const sheet = document.createElement('canvas'),
    ctx = sheet.getContext('2d')!;
  sheet.width = (w + gap) * cols + gap;
  sheet.height = gap + header + (h + gap) * Math.ceil(turns.length / cols);
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#153242';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.font = '600 35px Georgia, serif';
  ctx.fillStyle = '#fee4ae';
  ctx.fillText('Amelia and the Wishing Star', 26, 56);
  ctx.textAlign = 'right';
  ctx.font = '500 22px system-ui, sans-serif';
  ctx.fillStyle = '#e4f3f1';
  ctx.fillText('Original drawing     /     3D front, side and back', sheet.width - 26, 53);

  for (const [n, { id, name, original }] of turns.entries()) {
    const ox = gap + (n % cols) * (w + gap),
      oy = header + Math.floor(n / cols) * (h + gap);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 11);
    ctx.clip();
    ctx.fillStyle = '#e2ecef';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff3dd';
    ctx.fillRect(0, 0, tile + 7, h);
    ctx.fillStyle = '#c9dce1';
    ctx.fillRect(tile + 7, 0, 1, h);
    ctx.textAlign = 'center';
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillStyle = '#62442a';
    ctx.fillText(name, tile / 2 + 3, h - 13, tile - 8);
    const img = new Image();
    img.src = 'data:image/png;base64,' + original;
    await img.decode();
    const mag = Math.min(188 / img.height, (tile - 18) / img.width);
    ctx.drawImage(
      img,
      (tile + 7 - mag * img.width) / 2,
      106 - (img.height * mag) / 2,
      img.width * mag,
      img.height * mag,
    );
    const d = content.chars[id] ?? content.animals[id] ?? content.mobs[id];
    const a = createActor(id, d?.body ?? 'biped', !!content.heroes[id]);
    const face = (yaw: number) => {
      a.root.rotation.y = yaw;
      a.pose('idle', 1.25, 0, id === 'skeleton' ? 'bow' : null, true);
      a.root.traverse((o) => {
        if (o.name === 'eyes')
          o.traverse((c) => {
            c.visible = true;
          });
        if (o.name === 'lids') o.visible = false;
      });
    };
    scene.add(a.root);
    const views = [0, Math.PI * 0.437, Math.PI];
    const bounds = views.map((yaw) => {
      face(yaw);
      a.root.updateMatrixWorld(true);
      const box = new T.Box3();
      a.root.traverseVisible((o) => {
        if (o instanceof T.Mesh) box.expandByObject(o, true);
      });
      return { centre: box.getCenter(new T.Vector3()), size: box.getSize(new T.Vector3()) };
    });
    const largest = Math.max(...bounds.map((b) => Math.max(b.size.y / 206, b.size.x / (tile - 6))));
    if (!Number.isFinite(largest) || largest <= 0) throw Error('Missing geometry for ' + id);
    camera.zoom = 1 / (largest * 216);
    camera.updateProjectionMatrix();
    for (const [j, yaw] of views.entries()) {
      const { centre, size } = bounds[j];
      face(yaw);
      camera.position.set(centre.x, centre.y, 8);
      r.render(scene, camera);
      const x = tile + 13 + (j + 0.5) * tile,
        cy = 117;
      ctx.save();
      ctx.translate(x, cy + size.y / (2 * largest) - 0.7);
      ctx.scale(Math.min(68, (size.x * 0.54) / largest), 9);
      const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      shade.addColorStop(0, 'rgba(16,41,48,.26)');
      shade.addColorStop(1, 'rgba(16,41,48,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      ctx.drawImage(r.domElement, x - 108, cy - 108, 216, 216);
    }
    scene.remove(a.root);
    a.dispose();
    ctx.restore();
  }
  trimCastCache();
  r.dispose();
  return sheet.toDataURL().split(',')[1];
}
