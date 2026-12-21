import type * as T from 'three';
import { HIDE } from '../../../core/minigames.ts';
import { FRIENDS, HIDERS, SPOTS } from '../../miniCast.ts';
import type { CastActor } from '../cast.ts';
import { heldProp, Sculpture } from '../sculpt.ts';
import { Garden } from './garden.ts';
import type { Round } from './field.ts';

const size = 1.714;
const lx = (i: number) => (i - 5) * size;
const lz = (i: number) => (i - 2.5) * size;
const cx = lx(HIDE.home[0]),
  cz = lz(HIDE.home[1]);
const at = (x: number, z: number) => HIDE.pool.findIndex(([i, j]) => i === x && j === z);
const step = (f: number) => f * f * (3 - 2 * f);
interface Toy {
  object: T.Mesh;
  height: number;
  yaw: number;
  touched: number;
  away: number;
}
export class Hide extends Garden {
  private readonly spots: Toy[] = [];
  private readonly pals: { a: CastActor; scale: number }[] = [];
  private readonly player: CastActor;
  private readonly king?: CastActor;
  private round = -1;
  private begin = 0;
  private hx = cx;
  private hz = cz;
  private heading = Math.PI;
  private gait = 0;
  private arrived = -1;
  private steps = 0;
  private camX = cx;
  private camReady = false;
  constructor(r: Round) {
    super(r);
    const post = r.m.host;
    const bank = SPOTS[post] ?? SPOTS['']!;
    this.winter = false;
    if (this.adventure) {
      // Over the shoulder from the near edge of the yard: the whole grid stays in view beyond the seeker.
      this.perspective(54);
      this.chase(0);
    } else this.frame(21.83, 50.2, 0, 0.697, -0.31);
    this.shadow(this.adventure ? 16 : 14);
    this.sunlight(0xffdfac, 2.28, -7, 11, 4);
    this.sky.intensity = 1.47;
    const stone = post === 'king_post';
    this.mist(0xe1c393);
    this.lawn(
      this.adventure ? 60 : 41,
      this.adventure ? 50 : 34,
      0,
      this.adventure ? -6 : 0,
      stone ? 'stone' : 'field',
    );
    this.gardenFence(0, -6.166, 22, 0, !stone);
    if (this.adventure && !stone) this.skyLine(0, -12.5, 50, false);
    this.gardenFence(0, 6.137, 22, 0, !stone);
    this.pennants(0, -6.174, 12.269, 2.08, 0.623);
    this.border(0.061, -5.659, 20.71, 3);
    this.border(0, 5.696, 19.25, 5);
    for (const side of [-1, 1]) {
      this.gardenFence(9.672 * side, 0, 12.21, Math.PI / 2, !stone);
      this.border(10.23 * side, 0, 11.13, 2 + side, true);
      for (let i = 0; i < 4; i++)
        this.prop(
          stone ? 'boulder' : i % 2 ? 'bush' : 'birch',
          side * (11.365 + 0.398 * Math.sin(i * 2)),
          i * 3.866 - 6,
          1.238 + (i % 2) * 0.548,
          i * 1.68,
          0,
          i % 2,
        );
      this.prop('lamp_post', side * 8.36, -5.804, 0.923, 0.379);
      this.prop('barrel', side * 9.816, 6.412, 1.249);
      this.prop('crate', side * 8.834, 6.462, 1.208, 0.372);
    }
    for (let i = 0; i < 9; i++) {
      const id = stone
        ? i % 2
          ? 'rim_rock'
          : 'stalagmite'
        : i === 6 || i === 2
          ? 'villager_house_a'
          : i % 3
            ? 'apple_tree'
            : 'birch';
      this.prop(id, (i - 4) * 2.67, -8.519 - 0.36 * Math.cos(i), 1.12, i * 0.092 - 0.36, 0, i % 2);
    }
    // Little daisy heads at each corner quietly mark the walking grid.
    const path = new Sculpture();
    path.constrained = this.small;
    for (let i = 0; i <= HIDE.w; i++)
      for (let j = 0; j <= HIDE.h; j++) {
        const x = lx(i - 0.5),
          z = lz(j - 0.5);
        path.orb(stone ? 0x493b40 : 0x70773a, x, 0.016, z, 0.109, 0.023, 0.109);
        path.orb(0xffdb83, x, 0.06, z, 0.035, 0.023, 0.035);
        for (let k = 0; k < 5; k++)
          path.orb(
            0xfff5cd,
            x + 0.054 * Math.cos(k * 1.257),
            0.042,
            z + 0.054 * Math.sin(k * 1.257),
            0.033,
            0.02,
            0.033,
          );
      }
    const daisies = this.add(path);
    daisies.castShadow = false;
    const mat = new Sculpture();
    mat.post(0x886139, 0, 0.014, 0, 0.795, 0.042);
    mat.post(0xf8c05e, 0, 0.035, 0, 0.761, 0.028);
    mat.post(0x974132, 0, 0.056, 0, 0.713, 0.022);
    for (let i = 0; i < 22; i++)
      mat.orb(0xf7dd9c, 0.637 * Math.cos(i * 0.2856), 0.072, 0.637 * Math.sin(i * 0.2856), 0.028, 0.008, 0.024);
    const base = this.add(mat, cx, 0, cz);
    // Keep the stepping marks and starting circle visible through the
    // same opening that reveals her feet behind a hiding place.
    heldProp(daisies.geometry);
    heldProp(base.geometry);
    for (const [i, j] of HIDE.pool) {
      const id = bank[this.spots.length % bank.length]!;
      const yaw = 0.31 * Math.sin(i * 3.01 + j * 1.64) - 0.06;
      const a = this.prop(id, lx(i), lz(j), 1, yaw);
      const b = a.geometry.boundingBox!;
      const w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
      const s = Math.min(1.42 / w, 1.58 / b.max.y, 1.89);
      if (this.adventure) a.material = this.paint.material;
      a.scale.setScalar(s);
      a.visible = false;
      this.spots.push({ object: a, height: b.max.y * s, yaw, touched: -1, away: 1 });
    }
    this.player = this.cast(r.g.s.hero, this.adventure ? 2.3 : 1.644, true);
    if (stone) this.king = this.cast('creeper_king', 2.02);
    for (const id of (HIDERS[post] ?? FRIENDS).slice(0, 3)) {
      const a = this.cast(id, id === 'creeper' || id === 'joey' ? 1.013 : 1.32);
      this.pals.push({ a, scale: a.root.scale.x });
    }
  }
  /**
   * The whole yard has to stay readable, so the camera stays on the near edge of the grid and only drifts
   * a little sideways with the seeker. The seeker is drawn a little larger to stay a clear figure in front.
   */
  private chase(x: number) {
    const lens = this.lens as T.PerspectiveCamera;
    this.frame((13.5 * 32 * Math.tan((lens.fov * Math.PI) / 360)) / 9, 25, x * 0.16, 1.05, -0.4);
  }
  private seek() {
    const { m, t } = this,
      n = m.n;
    const px = lx(n[0]!),
      pz = lz(n[1]!);
    if (px !== lx(this.previous[0]!) || pz !== lz(this.previous[1]!)) {
      this.arrived = t;
      this.heading = Math.atan2(px - this.hx, pz - this.hz);
    }
    const dx = px - this.hx,
      dz = pz - this.hz;
    const k = 1 - Math.exp(-23.5 * this.dt);
    this.hx += dx * k;
    this.hz += dz * k;
    const walk = t - this.arrived < HIDE.pace;
    const found = n[6] === 3 || n[6] === 4 || m.st === 2;
    const look = n[6] === 2 ? m.objs[n[8]!] : null;
    if (look) this.heading = Math.atan2(lx(look.x) - this.hx, lz(look.y) - this.hz);
    const yaw = n[6] === 0 ? Math.PI : found ? 0 : this.heading;
    const root = this.player.root;
    const da = yaw - root.rotation.y;
    this.gait += this.dt * (walk ? 1.6 : 1);
    const facing = root.rotation.y + Math.atan2(Math.sin(da), Math.cos(da)) * (1 - Math.exp(-25 * this.dt));
    const y = Math.max(0, 1 - Math.hypot(this.hx - cx, this.hz - cz)) * 0.082;
    this.pose(
      this.player,
      this.hx,
      y,
      this.hz,
      facing,
      found ? 'cheer' : walk ? 'walk' : 'idle',
      0,
      look ? 'push' : undefined,
      Math.sin(n[7]! * 5),
      null,
      this.gait,
    );
    this.rings.contact(this.hx, y + 0.021, this.hz, 0.519);
    this.rings.add(this.hx, y + 0.035, this.hz, 0.581, 0x75fbff, 0.944, 0.081, 0, 0.069);
  }
  protected play() {
    const { m, t, player } = this,
      n = m.n,
      S = this.g.c.strings;
    const phase = n[6]!,
      count = m.st === 1 && phase === 0;
    if (this.round !== n[5]) {
      this.round = n[5]!;
      this.hx = cx;
      this.hz = cz;
      this.heading = this.adventure ? Math.PI : 0;
      this.arrived = -1;
      this.begin = -8;
      player.root.rotation.y = phase === 0 ? Math.PI : 0;
      for (const p of this.spots) {
        p.object.visible = false;
        p.touched = -1;
      }
      for (const o of m.objs) this.spots[at(o.x, o.y)]!.object.visible = true;
    }
    if (this.previous[6] === 0 && phase === 1) this.begin = t;
    this.seek();
    if (this.adventure) {
      this.camX += (this.hx - this.camX) * (this.camReady ? 1 - Math.exp(-this.dt * 4) : 1);
      this.camReady = true;
      this.chase(this.camX);
      this.keepInView(this.hx, this.hz, 0.85, 0.36);
    }
    this.mark(this.hx, 1.803, this.hz);
    const left = this.value(7, 0.09);
    if (this.king) this.pose(this.king, -9.804, 0, 1.413, 1.13, count ? 'talk' : 'wave');
    if (count) {
      const f = ((HIDE.count - left) * 10) / HIDE.count;
      const num = Math.min(10, 1 + Math.floor(f));
      this.label(
        String(num),
        this.king ? -9.708 : cx,
        this.adventure ? 3.24 : this.king ? 2.435 : 2.236,
        this.king ? 1.25 : cz,
        96 + (1 - (f % 1)) * 16,
        '#ffeb95',
      );
      this.captions.write(S.mini_count!, 960, this.adventure ? 161 : 241, 48);
    } else if (t - this.begin < 1.23)
      this.captions.write(S.mini_ready!, 960, 241, 47, '#fff7cb', Math.min(1, (this.begin + 1.23 - t) * 3));
    const dash = n[11]! > 0 ? 1 - this.value(11, 0.11) : 1;
    if (dash < 1) this.captions.write(S.mini_moved!, 960, 201, 45, '#ffe296');
    for (const { a } of this.pals) a.root.visible = false;
    // Light the complete set of reachable places. Using hideLook here
    // would reveal which of two equidistant places has somebody in it.
    const nextTo = m.objs.some((o) => o.k === 0 && Math.abs(o.x - n[0]!) + Math.abs(o.y - n[1]!) === 1);
    let options = 0,
      capX = 0,
      capY = 0,
      best = 100;
    for (let i = 0; i < m.objs.length; i++) {
      const o = m.objs[i]!;
      const toy = this.spots[at(o.x, o.y)]!,
        p = toy.object;
      const x = lx(o.x),
        z = lz(o.y);
      const peeking = phase === 2 && n[8] === i;
      const giggle = o.k === 0 && (o.vy > 0 || o.a > 0);
      const dx = Math.abs(o.x - n[0]!),
        dz = Math.abs(o.y - n[1]!);
      if (o.k === 0 && o.vx && dx + dz < best) {
        best = dx + dz;
        this.captions.hintX = x;
        this.captions.hintZ = z;
      }
      const adjacent = m.st === 1 && phase === 1 && o.k === 0 && (nextTo ? dx + dz === 1 : dx === 1 && dz === 1);
      if (adjacent) {
        options++;
        const cap = this.project(x, Math.max(1.27, toy.height) + 0.273, z);
        capX = cap.x;
        capY = cap.y;
      }
      const sway = this.reduced ? 0 : Math.sin(t * 35) * (peeking ? 0.183 : o.vy > 0 ? 0.147 : giggle ? 0.101 : 0);
      p.rotation.set(0, toy.yaw + sway * 0.363, sway);
      p.position.y = o.k ? -0.133 : Math.abs(sway) * 0.438;
      this.rings.contact(x, 0.023, z, 0.728);
      if (peeking || adjacent || o.k > 0) {
        this.rings.add(
          x,
          0.036,
          z,
          0.805,
          o.k === 2 ? 0x8bff92 : o.k === 1 ? 0xb2c1c5 : 0xffce50,
          o.k ? 0.64 : 0.896 + 0.098 * Math.sin(t * 7),
          0.136,
          0,
          0.071,
        );
      }
      if (peeking) this.label('?', x, 1.756, z, 57, '#fff4aa');
      else if (giggle) {
        const wave = (t * 1.625) % 1;
        this.rings.add(x, 0.051, z, 0.829 + wave * 0.456, 0xfffce4, (1 - wave) * 0.87, 0, 0, 0.037);
        if (o.vy > 0) this.label(S.mini_giggle!, x, 1.872, z, 37);
        else this.label('···', x + 0.346, toy.height + 0.093 + wave * 0.48, z, 45, '#fff', 1 - wave * 0.7);
      }
      if (o.k !== 0) {
        if (toy.touched < 0) {
          toy.touched = t;
          toy.away = n[0]! > o.x || (n[0] === o.x && o.x >= 5) ? -1 : 1;
          this.effects.burst(
            x,
            0.695,
            z,
            o.k === 2 ? 22 : 8,
            o.k === 2 ? 3.637 : 2.16,
            o.k === 2 ? 0xffd34d : 0x98d49d,
          );
        }
        const age = t - toy.touched;
        if (age < 1.09)
          this.label(
            o.k === 2 ? S.mini_found! : S.mini_empty!,
            x,
            1.878 + age * 0.356,
            z,
            o.k === 2 ? 41 : 31,
            o.k === 2 ? '#ffe07c' : '#e4ffe7',
            Math.min(1, (1.1 - age) * 3),
          );
        if (o.k === 1) this.label('×', x, 0.635, z + 0.665, 39, '#cee0ef');
      }
      if (!o.vx) continue;
      const { a, scale } = this.pals[o.vx - 1]!;
      if (o.k === 2) {
        a.root.visible = true;
        const f = Math.min(1, (t - toy.touched) / 0.487);
        const height = Math.sin(f * Math.PI) * 0.82;
        a.root.scale.setScalar(scale * (0.26 + 0.74 * step(Math.min(1, f * 2))));
        const side = 0.704 * toy.away;
        this.pose(
          a,
          x + side * f,
          height,
          z + 0.414 * f,
          -0.251 * toy.away,
          t - toy.touched < 1.7 || phase === 3 ? 'cheer' : 'wave',
        );
        this.rings.contact(x + side, 0.043, z + 0.414, 0.413);
      } else if (count || (dash < 1 && i === n[13])) {
        const start = count ? null : m.objs[n[12]!]!;
        const sx = start ? lx(start.x) : cx,
          sz = start ? lz(start.y) : cz;
        const f = count ? Math.min(1, (HIDE.count - left) / HIDE.count / 0.801) : dash;
        const k = Math.max(0, Math.min(1, (count ? 1 - f : 0.858 - f) * 4.1));
        if (k <= 0) continue;
        const px = sx + f * (x - sx),
          pz = sz + f * (z - sz) + 0.511;
        a.root.visible = true;
        a.root.scale.setScalar(scale * k);
        this.pose(a, px, 0.011, pz, Math.atan2(x - sx, z - sz), 'walk', 0, undefined, 0, null, t * 1.6 + o.vx * 4.11);
        this.rings.contact(px, 0.028, pz, 0.4 * k);
        if (!count && this.ticked && ++this.steps % 6 === 0) this.effects.burst(px, 0.12, pz, 3, 1.22, 0xffdda3);
      }
    }
    this.captions.action = options > 0;
    this.captions.keyX = options === 1 ? capX : this.captions.x;
    this.captions.keyY = options === 1 ? capY : this.captions.y;
    if (best < 100) this.mark(this.captions.hintX, 0.427, this.captions.hintZ);
  }
}
