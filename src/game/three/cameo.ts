// The speaker is a second instance of the island rig. The live scene and the
// speaker share the renderer. Phaser lays the box over the bottom of the bust.
import * as T from 'three';
import type { Game } from '../../core/types.ts';
import { dressedActor, type CastActor, createActor, castHeight } from './cast.ts';

function enamel(): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 640;
  const c = canvas.getContext('2d')!;
  c.scale(2, 2);
  c.translate(160, 160);
  const disc = (r: number, color: string | CanvasGradient) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
  };
  const brass = c.createLinearGradient(0, -130, 0, 126);
  for (const [f, col] of [
    [0, '#fdecc6'],
    [0.13, '#ce923a'],
    [0.36, '#ffd881'],
    [0.6, '#925122'],
    [0.97, '#ffdf8b'],
  ] as const)
    brass.addColorStop(f, col);
  c.shadowBlur = 19;
  c.shadowOffsetY = 9;
  c.shadowColor = '#0d0d13bc';
  disc(134, '#141521');
  c.shadowColor = 'transparent';
  disc(131, brass);
  disc(126, '#432916');
  disc(124, '#b48850');
  const wash = c.createRadialGradient(-37, 10, 11, -9, 33, 160);
  wash.addColorStop(0, '#507e81');
  wash.addColorStop(1, '#10202c');
  disc(122, wash);
  c.fillStyle = brass;
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    c.save();
    c.rotate(a);
    c.translate(114, 0);
    if (i % 6 === 0) {
      c.beginPath();
      c.moveTo(-9, 0);
      c.lineTo(0, -3);
      c.lineTo(5, 0);
      c.lineTo(0, 3);
      c.fill();
    } else c.fillRect(-1.1, -1.1, 2.2, 2.2);
    c.restore();
  }
  for (let i = 0; i < 3; i++) {
    c.save();
    c.translate(i === 0 ? -135 : 122 + i * 13, i === 0 ? -66 : i === 1 ? -87 : -51);
    if (i === 2) c.scale(0.71, 0.71);
    c.beginPath();
    c.moveTo(0, -15);
    c.quadraticCurveTo(2, -2, 11, 0);
    c.quadraticCurveTo(2, 1, 0, 13);
    c.quadraticCurveTo(-1, 2, -11, 0);
    c.quadraticCurveTo(-2, -2, 0, -15);
    c.fill();
    c.restore();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export class Cameo {
  private readonly scene = new T.Scene();
  private readonly lens = new T.OrthographicCamera(-174, 174, 300, 0, 1, 2200);
  private readonly mount = new T.Mesh(
    new T.PlaneGeometry(320, 320),
    new T.MeshBasicMaterial({ map: enamel(), transparent: true, toneMapped: false }),
  );
  private who?: CastActor;
  private key = '';
  private dt = 0;
  private x = 0;
  private bottom = 0;
  private talking = false;
  private reduced = false;
  private pending = false;
  constructor() {
    this.lens.position.z = 950;
    this.mount.position.set(0, 96, -585);
    const rim = new T.DirectionalLight(0xffcc88, 2.24);
    rim.position.set(3, 3, -4);
    const fill = new T.DirectionalLight(0xffe4c9, 1.718);
    fill.position.set(-3, 4, 5);
    this.scene.add(this.mount, rim, fill, new T.HemisphereLight(0xfff4ec, 0xbcb3d6, 1.835));
  }
  // The UI knows how far a row of choices has lifted the plate.
  queue(g: Game, who: string, right: boolean, bottom: number, t: number, talking: boolean, reduced: boolean): void {
    const id = who === 'you' ? g.s.hero : who;
    const def = g.c.chars[id] ?? g.c.animals[id] ?? g.c.mobs[id];
    if (!id || !def) return;
    const costume = dressedActor(id, g.s.xmas);
    const key = costume + '/' + right + '/' + g.s.hero;
    if (!this.who || this.key !== key) {
      this.drop();
      this.key = key;
      const a = (this.who = createActor(costume, def.body, id === g.s.hero));
      a.root.rotation.y = right ? -0.326 : 0.326;
      a.pose('idle', t, 0.5, null, true);
      const face = a.root.getObjectByName('head');
      const eyes = face?.getObjectByName('eyes');
      a.root.updateMatrixWorld(true);
      const bounds = new T.Box3();
      (face ?? a.root).traverseVisible((child) => {
        if (!(child instanceof T.Mesh)) return;
        const geo = child.geometry as T.BufferGeometry;
        if (!geo.boundingBox) geo.computeBoundingBox();
        bounds.union(geo.boundingBox!.clone().applyMatrix4(child.matrixWorld));
      });
      const centre = bounds.getCenter(new T.Vector3());
      const eye = eyes?.getWorldPosition(new T.Vector3());
      const line = eye?.y ?? centre.y;
      const height = castHeight(id, def.body);
      const scale = Math.min(
        225 / (bounds.max.x - bounds.min.x),
        132 / Math.max(0.01, bounds.max.y - line),
        810 / height,
      );
      a.root.scale.setScalar(scale);
      a.root.position.set(-centre.x * scale, 120 - line * scale, 0);
      this.scene.add(a.root);
    }
    this.x = right ? 1520 : 400;
    this.bottom = bottom;
    this.dt = t;
    this.talking = talking;
    this.reduced = reduced;
    this.pending = true;
  }
  /** A speaker stands over the world: asked for in this frame, or still in the last picture. */
  get showing(): boolean {
    return !!this.who;
  }
  // The game emits pre-render after all scene updates, whichever order they
  // ran in. Leave the world pixels in place and clear only the depth here.
  draw(r: T.WebGLRenderer): void {
    if (!this.pending || !this.who) {
      this.drop();
      return;
    }
    this.pending = false;
    const saved = r.autoClear;
    const view = r.getViewport(new T.Vector4());
    const { width, height } = r.domElement;
    const f = width / 1920;
    try {
      this.who.pose(this.talking ? 'talk' : 'idle', this.dt, 0, null, this.reduced);
      r.autoClear = false;
      r.clearDepth();
      r.setViewport(
        Math.round((this.x - 174) * f),
        Math.round(height - this.bottom * f),
        Math.round(348 * f),
        Math.round(300 * f),
      );
      r.render(this.scene, this.lens);
    } finally {
      r.setViewport(view);
      r.autoClear = saved;
    }
  }
  private drop(): void {
    if (!this.who) return;
    this.scene.remove(this.who.root);
    this.who.dispose();
    this.who = undefined;
    this.key = '';
    this.pending = false;
  }
  dispose(): void {
    this.drop();
    this.mount.geometry.dispose();
    this.mount.material.map?.dispose();
    this.mount.material.dispose();
  }
}
