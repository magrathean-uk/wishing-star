import * as T from 'three';
import { TARGETS, targetAim, targetSide } from '../../../core/minigames.ts';
import type { CastActor } from '../cast.ts';
import { star } from '../decoration.ts';
import { bake, Sculpture } from '../sculpt.ts';
import type { Round, Piece } from './field.ts';
import { Garden } from './garden.ts';

const sc = 1.376;
const X = (v: number) => (v - 8) * sc,
  Z = (v: number) => (v - 4.5) * sc;
const sine = [0, -1, 1, 0],
  cosine = [-1, 0, 0, 1];
const pivot = 1.202;
const plane = 0.146;
interface Mark {
  root: T.Group;
  base: T.Mesh;
  disc: T.Group;
  rim: T.Mesh;
  embedded: T.Mesh;
  hit: boolean;
  gold: boolean;
  born: number;
  piece: Piece | null;
}
function arrow() {
  const a = new Sculpture();
  a.post(0x5b2e19, 0, 0, -0.489, 0.033, 0.938).rotation.x = Math.PI / 2;
  a.post(0xffca76, 0, 0, -0.171, 0.043, 0.19).rotation.x = Math.PI / 2;
  a.point(0xffe3b7, 0, 0, -0.046, 0.091, 0.23).rotation.x = Math.PI * 0.5;
  for (const s of [-1, 1]) a.soft(0xdc4745, s * 0.065, 0, -0.831, 0.114, 0.053, 0.235).rotation.y = s * -0.31;
  return a;
}
function target(gold: boolean) {
  const m = new Sculpture();
  const ink = 0x463323,
    white = gold ? 0xffe9a6 : 0xfff7e4,
    dye = gold ? 0xffad18 : 0xd1372f;
  const round = (tint: number, z: number, r: number, h: number, lit = false) => {
    m.curve(
      tint,
      0,
      0,
      z,
      [0, -h / 2, r - 0.012, -h / 2, r, -h * 0.32, r, h * 0.32, r - 0.012, h / 2, 0, h / 2],
      48,
      lit,
    ).rotation.x = Math.PI / 2;
  };
  round(ink, 0, 1, 0.184);
  round(0xa37547, 0.091, 0.972, 0.081);
  for (let j = 0; j < 5; j++) round(j % 2 ? white : dye, plane + j * 0.013, 0.899 - 0.179 * j, 0.022, gold);
  for (let j = 0; j < 12; j++) {
    m.orb(0xf4d4a7, 0.94 * Math.cos(0.523598 * j), 0.94 * Math.sin(0.523598 * j), 0.143, 0.023);
  }
  if (gold) {
    const shiny = star(0xffef95, 0.164, 5, true);
    shiny.position.z = 0.23;
    m.add(shiny);
  }
  return m;
}

export class Archery extends Garden {
  private readonly archer: CastActor;
  private readonly guide: CastActor;
  private readonly boards: Mark[] = [];
  private readonly shots: T.Mesh[] = [];
  private readonly dots: T.Mesh[] = [];
  private readonly point = this.own(
    new T.MeshBasicMaterial({ color: 0xfff6c9, transparent: true, opacity: 0.852, depthWrite: false }),
  );
  private readonly thunks = this.own(new T.TorusGeometry(1.013, 0.057, 7, 26));
  private fire = -1;
  private run = -1;
  private direction = Math.PI;
  private heading = Math.PI;
  private stride = 0;
  private clap = -1;
  private swing = 0;
  private camX = 0;
  private camZ = 0;
  private camReady = false;
  constructor(r: Round) {
    super(r);
    this.winter = false;
    this.mist(0xffd8b0, 35.2, 53);
    if (this.adventure) {
      // Over-the-shoulder: the archer stands low in the foreground, seen from behind, and every board
      // keeps its place in the clearing beyond.
      // At the ends of the firing line the lens backs into the trees.
      // Even at full swing, the closest arrow and board are beyond this.
      this.perspective(58, 3.25);
      this.chase(0, 0, 0);
    } else this.frame(24.853, 49.619, 0, 0.724, -0.61);
    this.shadow(14.5);
    this.sunlight(0xffddab, 2.413, -8, 10, -5);
    this.fill.position.set(0, 5, 6);
    this.fill.intensity = 1.022;
    this.archer = this.cast(r.g.s.hero, 2.074, true);
    this.guide = this.cast('mama_koala', 1.826);
    this.woodland();
    if (this.adventure) this.skyLine(0, -15, 56, false);
    const shaft = this.own(bake(arrow()));
    const base = new Sculpture();
    for (const d of [-1, 1]) {
      base.between(0x915234, [d * 0.428, 0, 0.143], [d * 0.059, pivot + 0.257, 0], 0.057);
      base.orb(0xd9a566, d * 0.258, 0.498, 0.176, 0.046);
    }
    base.between(0x783b20, [0, 0, -0.61], [0, pivot, 0], 0.064);
    base.soft(0x71361c, 0, 0.491, 0.142, 0.721, 0.141, 0.081);
    base.soft(0x9b5e39, 0, 0.071, 0, 1.219, 0.128, 0.626);
    const support = this.own(bake(base, -1));
    const rimMat = this.own(new T.MeshBasicMaterial({ color: new T.Color(2.31, 1.927, 0.995) }));
    for (const gold of [false, true]) {
      const face = this.own(bake(target(gold)));
      for (let i = 0; i < (gold ? 1 : 4); i++) {
        const root = new T.Group(),
          disc = new T.Group();
        const foot = this.attach(support, 0, 0, 0, 1, 0);
        const board = this.attach(face, 0, 0, 0, 1, 0);
        const rim = new T.Mesh(this.thunks, rimMat);
        const stuck = this.attach(shaft, 0, 0.024, 0.171, 1, Math.PI);
        rim.position.z = 0.183;
        disc.position.y = pivot;
        disc.add(board, rim, stuck);
        root.add(disc, foot);
        this.scene.add(root);
        this.boards.push({ root, disc, base: foot, rim, embedded: stuck, born: 0, hit: false, gold, piece: null });
      }
    }
    for (let i = 0; i < 5; i++) this.shots.push(this.attach(shaft, 0, 0, 0, 1, 0));
    const dot = this.own(new T.SphereGeometry(0.056, 6, 4));
    for (let i = 0; i < 18; i++) {
      const spot = new T.Mesh(dot, this.point);
      this.dots.push(spot);
      this.scene.add(spot);
    }
  }
  private woodland() {
    const dirt = (x: number, z: number) =>
      Math.min(Math.abs(z - Z(1.46)), Math.abs(Math.abs(x) - X(TARGETS.side.right)));
    const wide = this.adventure;
    this.lawn(wide ? 66 : 41, wide ? 52 : 33, 0, wide ? -9 : 0, 'field', {
      distance: dirt,
      half: 1.51,
      open: { value: 0 },
    });
    this.gardenFence(0, -6.633, 24.021, 0);
    this.gardenFence(0, 6.796, 24.021, 0);
    this.border(0, -6.245, 22.43, 15);
    this.border(0, 6.439, 22.775, 41);
    for (const s of [-1, 1]) {
      this.gardenFence(11.531 * s, 0.165, 13.798, (-s * Math.PI) / 2);
      this.border(11.032 * s, -0.573, 12.771, 7, true);
      this.pennants(5.273 * s, -6.849, 10.442, 2.262, 0.46);
      this.prop('lamp_post', 10.426 * s, -6.514, 1.293, -0.557 * s);
      for (let i = 0; i < 5; i++) {
        this.prop(
          i % 3 ? 'gum_tree' : 'birch',
          s * (12.656 + 0.547 * Math.sin(i * 3) + (wide ? Math.max(0, i - 2) * 1.25 : 0)),
          i * 3.761 - 7.927,
          1.139 + i * 0.08,
          i * 2.126,
          0,
          i % 2,
        );
        this.prop('bush', s * 11.939, i * 3.22 - 5.369, 1.287, i * 0.963);
      }
      for (let j = 0; j < 3; j++) {
        this.prop('hay_bale', s * (10.333 - j * 0.332), -3.726 + j * 0.624, 1.157, j * 1.6 * s);
        this.prop('hay_bale', s * (5.364 + j * 1.482), -7.62, 1.131, j * s * 0.215);
      }
    }
    for (let i = 0; i < 8; i++)
      this.prop('gum_tree', -10.798 + i * 3.128, -8.421, 1.125 + 0.124 * (i % 3), i * 1.126, 0, i % 2);
    const fence = new Sculpture();
    for (let i = -5; i <= 5; i++) {
      const x = i * 1.521;
      fence.post(0x744025, x, 0.218, -2.118, 0.061, 0.463);
      fence.orb(0xd99f55, x, 0.475, -2.118, 0.094);
      if (i < 5) {
        fence.between(0xffdb8a, [x, 0.396, -2.118], [x + 0.761, 0.211, -2.118], 0.021);
        fence.between(0xffdb8a, [x + 0.761, 0.211, -2.118], [x + 1.521, 0.396, -2.118], 0.021);
      }
    }
    this.add(fence);
  }
  /** Third-person rig. The camera sits behind the archer (turning a little towards a side board) and looks ahead. */
  private chase(x: number, z: number, yaw: number) {
    const lens = this.lens as T.PerspectiveCamera;
    const back = 5.2,
      // See the centre of a close board above the archer's hair.
      height = 5.25 + 0.65 * Math.min(1, Math.max(0, (1.5 - z) / 3)),
      ahead = 5,
      look = 0.48;
    const run = back + ahead,
      rise = height - look;
    const d = Math.hypot(run, rise);
    const sx = Math.sin(yaw),
      cz = Math.cos(yaw);
    this.frame(
      (d * 32 * Math.tan((lens.fov * Math.PI) / 360)) / 9,
      (Math.atan2(rise, run) * 180) / Math.PI,
      x - ahead * sx,
      look,
      z - ahead * cz,
      (yaw * 180) / Math.PI,
    );
  }
  private face(o: Piece) {
    const { t } = this;
    const gold = o.k === 2;
    let b = this.boards.find((v) => v.piece === o);
    if (!b) {
      b = this.boards.find((v) => v.gold === gold && v.piece === null);
      if (!b) return;
      b.piece = o;
      b.born = t;
      b.hit = false;
    }
    const x = X(this.moving(o, 'x')),
      z = Z(this.moving(o, 'y'));
    const a = this.moving(o, 'a', 0.14);
    const side = targetSide(o);
    const radius = sc * (gold ? TARGETS.hitGold : this.g.s.opts.gentle ? TARGETS.hitGentle : TARGETS.hit);
    const fall = a < 0 ? 1 + a / 0.6 : 0;
    const drop = a > 0 ? Math.min(1, a / 0.247) : Math.min(1, -a / 0.182);
    const rise = Math.min(1, (t - b.born) / 0.213);
    const pop = drop * (1 - (1 - rise) ** 3);
    const tilt = this.reduced ? 0 : fall * fall * 1.434;
    b.root.visible = true;
    b.root.position.set(x, -(1 - pop) * 1.944, z);
    b.root.rotation.set(-tilt, side === 1 ? 0.848 : side === 2 ? -0.848 : 0, 0, 'YXZ');
    b.disc.rotation.x = this.adventure ? -0.12 : -0.327;
    b.disc.scale.setScalar(radius);
    b.rim.visible = a > 0 && a < 1 && (this.reduced || Math.sin(t * 17) > -0.154);
    b.embedded.visible = a < 0;
    this.rings.contact(x, 0.022, z, 0.683);
    const centre = this.project(x, pivot, z);
    const outside =
      this.adventure &&
      !(centre.z < 1 && centre.z >= -1 && centre.x > 68 && centre.x < 1852 && centre.y > 110 && centre.y < 985);
    if (outside && a > 0) {
      // A target behind the lens has a reversed projected X. Guide the
      // player with the direction they can actually walk, even then.
      const dx = o.x - this.m.n[0]!;
      const cue = dx < 0 ? this.captions.boardLeft : this.captions.boardRight;
      const points = gold ? TARGETS.goldPts : 1;
      if (points > cue.points) {
        cue.points = points;
        cue.angle = Math.atan2(o.y - this.m.n[1]!, dx);
      }
    }
    if (gold && a > 0) {
      if (!outside) this.label('3', x + 0.575, 2.387, z, 37, '#ffde7b');
      this.rings.add(x, 0.047, z, 0.929, 0xffde56, 0.857, 0.266, 0, 0.046);
    }
    if (o.a < 0 && !b.hit) {
      b.hit = true;
      this.effects.burst(x, pivot, z, gold ? 29 : 17, gold ? 3.843 : 3.176, gold ? 0xffda6a : 0xff8253);
      this.clap = t;
    }
    if (o.a < 0 && !outside)
      this.label(
        gold ? '+3' : '+1',
        x,
        1.939 + fall * 0.711,
        z,
        51,
        gold ? '#ffc237' : '#fff7db',
        Math.min(1, -o.a * 3),
      );
  }
  protected play() {
    const { m, t } = this,
      n = m.n;
    const hx = X(this.value(0)),
      hz = Z(this.value(1));
    const f = n[2]!,
      sy = n[1]! - 0.4;
    // Match the controller's aim assist exactly, including the lead on a
    // moving target and the last-second turn towards a nearby board.
    const aim = targetAim(m, n[0]!, sy, f);
    const vx = aim?.vx ?? sine[f]!,
      vz = aim?.vy ?? cosine[f]!;
    if (this.adventure) {
      // Screen left stays world left: the view only leans up to 0.62 rad towards a side board.
      const k = this.camReady ? 1 - Math.exp(-this.dt * 3.2) : 1;
      this.swing += (Math.max(-1, Math.min(1, -vx)) * 0.62 * (m.st === 1 ? 1 : 0) - this.swing) * k;
      this.camX += (hx - this.camX) * (this.camReady ? 1 - Math.exp(-this.dt * 9) : 1);
      this.camZ += (hz - this.camZ) * (this.camReady ? 1 - Math.exp(-this.dt * 9) : 1);
      this.camReady = true;
      this.chase(this.camX, this.camZ, this.swing);
    }
    this.captions.boardLeft.points = this.captions.boardRight.points = 0;
    for (const b of this.boards) {
      if (b.piece && !m.objs.includes(b.piece)) b.piece = null;
      b.root.visible = false;
    }
    for (const a of this.shots) a.visible = false;
    let next = 0;
    for (const o of m.objs) {
      if (o.k !== 1) this.face(o);
      else {
        const a = this.shots[next++]!;
        a.visible = true;
        const x = X(this.moving(o, 'x')),
          z = Z(this.moving(o, 'y'));
        a.position.set(x, pivot, z);
        a.scale.setScalar(this.adventure ? 1.45 : 1);
        a.rotation.y = Math.atan2(o.vx, o.vy);
        this.rings.contact(x, 0.021, z, 0.152, 0.31);
      }
    }
    const dx = n[0]! - this.previous[0]!,
      dy = n[1]! - this.previous[1]!;
    if (Math.hypot(dx, dy) > 0.003) this.run = t;
    if (n[9]! > this.previous[9]!) {
      this.fire = t;
      const shot = m.objs.findLast((o) => o.k === 1);
      this.heading = shot ? Math.atan2(shot.vx, shot.vy) : Math.atan2(vx, vz);
    }
    const shooting = t - this.fire < 0.324,
      walking = t - this.run < 0.082,
      done = m.st === 2;
    const want = done ? 0 : shooting ? this.heading : Math.atan2(vx, vz);
    const delta = want - this.direction;
    this.direction += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-this.dt * 22));
    this.stride += this.dt * (walking ? 1.522 : 1);
    const phase = shooting ? 0.44 + (0.55 * (t - this.fire)) / 0.325 : 0.312;
    this.pose(
      this.archer,
      hx,
      0,
      hz,
      this.direction,
      done ? 'cheer' : shooting || (!walking && aim) ? 'swing' : walking ? 'walk' : 'idle',
      phase,
      undefined,
      0,
      done ? null : 'bow',
      this.stride,
    );
    this.pose(this.guide, X(1.086), 0, Z(8.281), 1.812, done || t - this.clap < 0.686 ? 'cheer' : 'idle');
    this.rings.contact(X(1.086), 0.025, Z(8.281), 0.511);
    this.rings.contact(hx, 0.024, hz, 0.547);
    this.rings.add(hx, 0.041, hz, 0.671, 0x9efaff, 0.915, 0.095, 0, 0.06);
    let range = 7;
    if (aim)
      for (const o of m.objs) {
        if (o.k === 1 || o.a <= 0) continue;
        const dist = Math.hypot(o.x - n[0]!, o.y - sy),
          lead = dist / TARGETS.arrow;
        const tx = o.x + o.vx * lead - n[0]!,
          tz = o.y + o.vy * lead - sy;
        if (Math.abs(tx * vz - tz * vx) < 0.017 && tx * vx + tz * vz > 0)
          range = Math.min(range, Math.hypot(tx, tz) - 0.67);
      }
    this.point.color.setHex(aim ? 0xffdf5a : 0xfff8d6);
    for (let i = 0; i < this.dots.length; i++) {
      const dot = this.dots[i]!;
      const p = 0.671 + (i / this.dots.length) * 6.155;
      const x = hx + vx * sc * p,
        z = Z(sy) + vz * sc * p;
      dot.visible = p < range && m.st === 1 && !shooting && Math.abs(x) < 10.735 && Math.abs(z) < 6.286;
      dot.position.set(x, pivot, z);
      dot.scale.setScalar(this.adventure ? 1.5 + i * 0.07 : 1.29 - i * 0.037);
    }
    this.mark(hx, 2.028, hz);
    this.captions.prompt = !shooting;
  }
}
