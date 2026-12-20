// The Script uses seven fixed camera marks for the party. In 3D a straight
// line through those marks would put some guests inside scenery and others
// behind the tree. Turn each line to face its camera, under the same boughs.
import type { Actor, CutRt, Game } from '../../core/types.ts';
import type { Framing } from './camera.ts';
import { clamp, mix } from './land.ts';

const angles = [-22, 23, -7, 31, -28, 12, -15];
const rad = Math.PI / 180;
export const fir = { x: 79.5, y: 6.55, z: 56.5 };
export const welcome = { x: fir.x, z: fir.z + 3.43 };

interface Mark {
  x: number;
  z: number;
  yaw: number;
}

export class Party {
  readonly marks = new Map<number, Mark>();
  private setup = '';
  cut = false;
  frame: Framing | null = null;
  get active(): boolean {
    return this.frame !== null;
  }
  get close(): boolean {
    return this.marks.size > 0;
  }

  private compose(id: string, frame: Framing | null) {
    this.cut = id !== this.setup;
    this.setup = id;
    this.frame = frame;
  }

  arrange(g: Game, alpha: number) {
    this.marks.clear();
    const scene = g.rt.cut;
    if (scene?.id !== 'finale' || !scene.cam) {
      if (this.setup) this.compose('', null);
      else this.cut = false;
      return;
    }
    const king = scene.actors.creeper_king;
    if (king && !king.hidden) return this.arrival(scene, king, alpha);
    const guests = Object.values(scene.actors).filter((a) => !a.hidden);
    if (!guests.length) {
      this.compose('star', { x: fir.x, z: 57.39, y: 2.04, width: 21.1, pitch: 26.5, yaw: 7.5 });
      return;
    }
    const places = g.c.areas.island!.places;
    const angle =
      angles.find((_, i) => {
        const place = places['party_' + (i + 1)];
        return place && scene.cam!.x === place.x + 0.5 && scene.cam!.y === place.y + 0.5;
      }) ?? 0;
    const theta = angle * rad;
    const sn = Math.sin(theta),
      cs = Math.cos(theta);
    const x = fir.x + 3.54 * sn,
      z = fir.z + 3.54 * cs;
    for (const a of guests) {
      const tx = (a.x - scene.cam.x) * 0.87;
      const tz = (a.y - scene.cam.y) * 0.44 + tx * tx * 0.036;
      this.marks.set(a.k, { x: x + tx * cs + tz * sn, z: z - tx * sn + tz * cs, yaw: theta - tx * 0.078 });
    }
    const width = guests.length * 1.32 + 1.49;
    const speaking = angle === angles[0] || angle === angles[1] || angle === angles[4];
    this.compose('guests' + angle, { x, z, y: speaking ? 0.223 : 0.86, width, yaw: angle, pitch: speaking ? 15 : 20 });
  }

  private arrival(scene: CutRt, king: Actor, alpha: number) {
    const dx = mix(king.px, king.x, alpha) - scene.cam!.x;
    const x = welcome.x + dx,
      z = welcome.z + mix(king.py, king.y, alpha) - scene.cam!.y;
    const distance = clamp(dx / 4);
    // A tracking shot along the market row, ending in a three-shot. Let
    // the audience see the King's change of expression as he counts.
    const mum = scene.actors.mum,
      dad = scene.actors.dad;
    const joined = mum?.clip === 'talk';
    if (joined) this.marks.set(mum!.k, { x: x - 1.97, z: z + 0.46, yaw: 1.05 });
    if (dad?.clip === 'talk') this.marks.set(dad.k, { x: x + 1.97, z: z + 0.46, yaw: -1.05 });
    this.marks.set(king.k, { x, z, yaw: joined ? -0.57 : -0.16 - 1.28 * clamp(dx / 1.6) });
    this.compose('king', {
      x: x - 0.95 * distance,
      z,
      width: 12.48 + distance * 0.85,
      pitch: 16 + distance * 5.8,
      yaw: -5 - distance * 18,
      y: 0.82 + distance * 0.81,
    });
  }
}
