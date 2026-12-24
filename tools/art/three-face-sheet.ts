// Run by three-faces.ts in an isolated browser. These are actual island
// models, including the small residents with ears, hats, beaks and antennae.
import * as T from 'three';
import { content } from '../../src/data/content.ts';
import { createActor } from '../../src/game/three/cast.ts';
import { makeDecor } from '../../src/game/three/decor.ts';
import { bake } from '../../src/game/three/sculpt.ts';
import '../../src/game/three/skylight.ts';

export function shoot(names: string[], cell: number, cols: number): string {
  const r = new T.WebGLRenderer({ alpha: true, antialias: true });
  r.setSize(cell * 2, cell * 2, false);
  const bank = document.createElement('canvas');
  bank.width = cell * cols;
  bank.height = cell * Math.ceil(names.length / cols);
  const ctx = bank.getContext('2d')!;
  const scene = new T.Scene();
  const key = new T.DirectionalLight(0xffe9d1, 2.0),
    rim = new T.DirectionalLight(0xffe5aa, 2.8);
  key.position.set(-4, 4, 6);
  rim.position.set(4, 3, -4);
  scene.add(key, rim, new T.HemisphereLight(0xfffaf6, 0xf6dbda, 1.96));
  const camera = new T.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 24);
  camera.position.z = 6;

  const bust = document.createElement('canvas');
  bust.width = bust.height = cell;
  const ink = bust.getContext('2d')!;
  ink.imageSmoothingQuality = 'high';
  const path = new Path2D();
  path.arc(cell / 2, cell / 2, cell * 0.464, 0, Math.PI * 2);
  const enamel = ink.createLinearGradient(0, 0, cell, cell);
  for (const [v, col] of [
    [0, '#f0c77e'],
    [0.52, '#754229'],
    [0.66, '#feda92'],
    [1, '#7c452b'],
  ] as const)
    enamel.addColorStop(v, col);
  const ground = ink.createRadialGradient(cell * 0.36, cell * 0.28, 0, cell * 0.45, cell * 0.36, cell * 0.74);
  ground.addColorStop(0, '#9cc5b9');
  ground.addColorStop(1, '#18435a');

  for (const [i, name] of names.entries()) {
    const id = name.slice('face_'.length);
    const def = content.chars[id] ?? content.mobs[id] ?? content.animals[id];
    if (!def && id !== 'snow_golem') throw new Error('Missing cast member ' + id);
    const a = def ? createActor(id, def.body, !!content.heroes[id]) : null;
    a?.pose('idle', 1.25, 0.5, null, true);
    const snowman = !a
      ? new T.Mesh(bake(makeDecor('snow_golem')!), new T.MeshStandardMaterial({ vertexColors: true }))
      : null;
    const mesh = a?.root ?? snowman!;
    const fowl = id === 'duck' || id === 'chicken';
    const crawler = id === 'spider' || id === 'spider_jockey';
    mesh.rotation.y = fowl ? 0.57 : 0.218;
    const skull = mesh.getObjectByName('head');
    if (skull && content.animals[id]) skull.rotation.x += fowl ? 0.045 : 0.18;
    if (crawler) mesh.rotation.x = 0.31;
    // The selected exposure must have open eyes even if the character
    // happened to blink at this point in its cycle.
    mesh.traverse((obj) => {
      if (obj.name === 'eyes')
        obj.traverse((piece) => {
          piece.visible = true;
        });
      if (obj.name === 'lids') obj.visible = false;
    });
    mesh.updateMatrixWorld(true);
    const face = mesh.getObjectByName('head');
    const bounds = new T.Box3();
    (face ?? mesh).traverseVisible((m) => {
      // Frame faces at the same scale. Long plaits hang down to the
      // shoulders and otherwise push the face into the top of the medal.
      if (m instanceof T.Mesh && !/^(pony|braid)/.test(m.name)) bounds.expandByObject(m, true);
    });
    const size = bounds.getSize(new T.Vector3()),
      centre = bounds.getCenter(new T.Vector3());
    let span = snowman ? 1.08 : Math.max(size.x * 1.23, size.y * 1.282);
    if (crawler) span *= id === 'spider' ? 0.83 : 0.918;
    else if (!face && !snowman) span *= 0.805;
    let line = snowman ? 1.343 : bounds.max.y - span * 0.405;
    if (crawler) line = centre.y;
    else if (id === 'cat') line -= 0.037;
    camera.position.set(centre.x, line, 6);
    camera.zoom = 1 / span;
    camera.updateProjectionMatrix();
    scene.add(mesh);
    r.render(scene, camera);
    ink.clearRect(0, 0, cell, cell);
    ink.fillStyle = ground;
    ink.fill(path);
    ink.lineWidth = cell * 0.052;
    ink.strokeStyle = '#3a1b16';
    ink.stroke(path);
    ink.lineWidth = cell * 0.032;
    ink.strokeStyle = enamel;
    ink.stroke(path);
    ink.save();
    ink.clip(path);
    ink.drawImage(r.domElement, 0, 0, cell, cell);
    ink.restore();
    ctx.drawImage(bust, (i % cols) * cell, Math.floor(i / cols) * cell);
    scene.remove(mesh);
    a?.dispose();
    snowman?.geometry.dispose();
    snowman?.material.dispose();
  }
  r.dispose();
  return bank.toDataURL('image/png').split(',')[1]!;
}
