// Camera marks for the small, scripted encounters. Dialogue occupies the
// bottom quarter, so leave the speaker's feet above it. Positions here are
// local to the shot. Quest state, collision and movement remain in map space.
import type { Actor, Game } from '../../core/types.ts';
import type { Framing } from './camera.ts';
import { clamp, mix } from './land.ts';

type Blocking = { x: number; z: number; yaw?: number; scale?: number };
export class ShortScene {
  id = '';
  cut = false;
  frame: Framing | null = null;
  readonly marks = new Map<number, Blocking>();
  private aim(x: number, z: number, width: number, pitch: number, yaw: number, y: number) {
    this.frame = { x, z, width, pitch, yaw, y };
  }
  arrange(g: Game, alpha: number, reduced: boolean) {
    const c = g.rt.cut;
    const active = !!this.frame;
    this.frame = null;
    this.marks.clear();
    this.id = c?.id ?? '';
    this.cut = active;
    if (!c || c.backdrop || c.id === 'finale') return;
    const cam = c.cam,
      cast = Object.values(c.actors);
    const at = (actor: Actor) => ({ x: mix(actor.px, actor.x, alpha), z: mix(actor.py, actor.y, alpha) });
    if (cam && c.id.startsWith('minions_')) {
      const north = c.id === 'minions_bridge';
      const centre = cam.x - (north ? 1.34 : 0);
      const z = cam.y + (north ? 1.04 : 1.86);
      this.aim(centre, z, 10.65, 26, 6, 0.085);
      for (const a of cast) {
        const p = at(a);
        const dx = p.x - cam.x;
        const moving = a.clip === 'walk';
        this.marks.set(a.k, {
          x: centre + dx * 1.21,
          z: z + (p.z - cam.y - 2.5) * 0.59,
          yaw: moving ? Math.PI / 2 : -dx * 0.113 + 0.08,
        });
      }
    } else if (cam && c.id === 'picnic') {
      const duck = c.actors.duck;
      if (!duck) return;
      const p = at(duck);
      const w = clamp((p.x - cam.x + 1) / 4);
      const q = clamp((p.x - cam.x + 1) / 0.9);
      p.z += 0.46 * (1 - w);
      this.marks.set(duck.k, { ...p, yaw: -q * 1.34 + 0.25 * (1 - q), scale: 1.2 });
      this.marks.set(0, { x: cam.x + 0.238, z: cam.y - 0.067, yaw: -1 });
      this.aim(
        cam.x - 0.29 + (reduced ? 1.75 : w * 3.14),
        cam.y - 0.19,
        reduced ? 10.18 : 7.48 + w * 2,
        23,
        -12,
        0.166,
      );
    } else if (cam && c.id === 'king_calm') {
      this.aim(cam.x, cam.y - 0.35, 13.85, 16, 0, 0.78);
      for (const a of cast) {
        const king = a.id === 'creeper_king';
        const p = at(a);
        const side = Math.sign(cam.x - p.x);
        this.marks.set(a.k, {
          x: p.x + side * 0.991,
          z: p.z - (king ? 0 : 1.73),
          yaw: king ? 0.06 : a.clip === 'walk' ? side * 2.94 : side * 1.88,
        });
      }
    } else if (cam && c.id === 'surprise_stampede') {
      const lead = cast[0];
      const dx = lead ? at(lead).x - cam.x : 0;
      const follow = clamp((dx + 13) / 8);
      const distance = lead ? clamp((dx - 4) / 8) : 0;
      this.aim(
        cam.x + (reduced ? 0 : -4.4 * follow + 10.8 * distance),
        cam.y + 0.68,
        reduced ? 17 : 11.7,
        24,
        -9,
        0.262,
      );
      for (const a of cast) this.marks.set(a.k, { ...at(a), yaw: 1.086 });
      if (!lead) this.marks.set(0, { x: cam.x, z: cam.y + 0.73, yaw: -0.53 });
    } else if (cam && c.id === 'surprise_prank') {
      this.aim(cam.x - 1, cam.y + 1.65, 7.32, 30, -38, 0.2);
      this.marks.set(0, {
        x: mix(g.rt.px, g.s.x, alpha),
        z: mix(g.rt.py, g.s.y, alpha),
        yaw: g.s.dir === 'down' ? 0.24 : -2.37,
      });
      for (const a of cast) this.marks.set(a.k, { ...at(a), yaw: -1.94 });
    } else if (cam && c.id === 'surprise_jockey') {
      const hen = c.actors.chicken;
      const dx = hen ? at(hen).x - cam.x : 0;
      const x = reduced ? cam.x - 1.8 : cam.x + Math.min(6, Math.max(-6, dx + 0.59));
      this.aim(x, cam.y, reduced ? 12.89 : 7.75, 22, 18, 0.23);
      if (hen) this.marks.set(hen.k, { x: cam.x + dx, z: cam.y - 0.3, yaw: 1.28, scale: 1.22 });
      else this.marks.set(0, { x: cam.x + 0.37, z: cam.y, yaw: -0.97 });
    } else if (c.id === 'post_round') {
      const spot = g.c.areas.island!.places.mailbox!;
      const x = spot.x + 0.5,
        z = spot.y + 1.55;
      this.aim(x, z, 8.13, 23, 13, 0.19);
      this.marks.set(0, { x: x + 1.04, z: z + 0.06, yaw: -1.22 });
      for (const a of cast) this.marks.set(a.k, { ...at(a), yaw: a.clip === 'wave' ? 0.69 : 1.47 });
    } else if (c.id === 'secret_dusk') {
      const spot = g.c.areas.island!.places.secret_zoey!;
      const x = spot.x + 0.5,
        z = spot.y + 0.5;
      this.aim(x + 0.99, z, 8.14, 28, 11, 0.72);
      this.marks.set(0, { x: x + 1.61, z: z + 0.4, yaw: -1.32 });
      for (const a of cast) this.marks.set(a.k, at(a));
    } else if (cam && c.id === 'secret_show') {
      this.aim(cam.x, cam.y, 8.4, 16, -4, 0.13);
      for (const a of cast)
        this.marks.set(a.k, { ...at(a), yaw: a.clip === 'walk' ? undefined : (cam.x - a.x) * 0.12 });
    }
    this.cut = active !== !!this.frame;
  }
  // Trim foreground trees only in authored shots. The camera can now
  // get low enough to see a duck at the foot of a tree.
  obscure(x: number, z: number, type: string) {
    switch (this.id) {
      case 'minions_bridge':
        return z >= 41 && z <= 51 && x > 72 && x < 90 && (type === 'oak' || type === 'pine' || type === 'dark_oak');
      case 'minions_treehouse':
        return z >= 27 && z <= 37 && x >= 18 && x <= 36;
      case 'picnic':
        return z >= 77 && z <= 83 && x >= 21 && x <= 41;
      case 'secret_show':
        return z >= 49 && z <= 59 && x >= 90 && x <= 106;
      case 'surprise_stampede':
        return z > 60 && z < 77 && x > 63 && x < 102;
      case 'post_round':
      case 'surprise_jockey':
        return (
          type === 'plot_fence' ||
          type === 'game_post' ||
          type === 'gate_light' ||
          (type === 'bush' && z >= 78 && z < 79)
        );
      case 'surprise_prank':
        return z >= 62 && z <= 67 && x >= 85 && x <= 97;
      default:
        return false;
    }
  }
}
