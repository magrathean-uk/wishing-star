import * as T from 'three';
import { painting, star } from '../decoration.ts';
import { bake, Sculpture, vary } from '../sculpt.ts';
import type { Finish } from './finishes.ts';

const cornice = 4.85;
const directions = ['North', 'East', 'South', 'West'];

/** The original overhead room has stepped sides and an open front.
 * Fill the space above those walls for the lower camera, leaving both
 * the original model and the simulation's actual doorways intact. */
export class Interior {
  private readonly sides = directions.map(() => new T.Group());
  private readonly tops: T.Mesh[] = [];
  private ceiling?: T.Mesh;
  private readonly upper = directions.map(() => new Sculpture());
  readonly lower = directions.map(() => new Sculpture());

  constructor(width: number, height: number) {
    this.right = width - 1;
    this.back = height - 1;
  }
  private readonly right: number;
  private readonly back: number;

  hang(side: number, item: T.Object3D) {
    this.sides[side]!.add(item);
  }

  panel(k: number, wall: Sculpture, h: number, opening: boolean, colours: Finish) {
    const { dark, walnut, pine, edge, paper, cloth } = colours;
    const part = new Sculpture();
    part.position.copy(wall.position);
    part.rotation.copy(wall.rotation);
    this.upper[k]!.add(part);
    const index = Math.floor(part.position.x + part.position.z);
    const low = opening ? 2.42 : h + 0.056;
    part.box(vary(paper, index, k, 0.052), 0, (cornice + low) / 2, -0.123, 1.014, cornice - low, 0.228);
    part.box(dark, 0, cornice - 0.151, 0, 1.026, 0.307, 0.29);
    part.box(edge, 0, cornice - 0.31, 0.061, 1.024, 0.044, 0.19);
    part.box(walnut, 0, 3.03, 0.045, 1.024, 0.147, 0.184);
    part.box(edge, 0, 2.941, 0.064, 1.024, 0.039, 0.164);
    if (index % 2 === 0) {
      const foot = Math.max(2.68, low);
      part.box(walnut, 0.448, (foot + cornice) / 2, 0.045, 0.148, cornice - foot, 0.18);
      part.between(pine, [0.448, 3.15, 0.061], [-0.455, 4.492, 0.061], 0.059, true);
    }
    if (opening) {
      for (const sign of [-1, 1]) {
        part.box(dark, sign * 0.471, 1.2, 0, 0.12, 2.46, 0.276);
        part.box(edge, sign * 0.404, 1.2, 0, 0.04, 2.46, 0.195);
      }
      part.box(walnut, 0, 2.422, 0, 1.16, 0.176, 0.32);
      part.box(cloth, 0, 2.535, 0.016, 0.81, 0.12, 0.266);
      const badge = star(0xffcc60, 0.17, 5, true);
      badge.position.set(0, 2.455, 0.2);
      part.add(badge);
      // A recessed, panelled door marks the same exit as the rug.
      for (let n = 0; n < 6; n++) part.box(vary(walnut, n, k, 0.2), n * 0.14 - 0.35, 1.194, -0.23, 0.136, 2.44, 0.09);
      for (const y of [0.27, 2.08]) part.box(pine, 0, y, -0.175, 0.84, 0.12, 0.075);
      part.orb(0xeab954, 0.234, 0.95, -0.116, 0.073);
      return;
    }
    if (low < 0.82) {
      part.box(walnut, 0, (low + 0.82) / 2, 0.008, 1.018, 0.82 - low, 0.08);
      part.box(pine, 0, 0.82, 0.022, 1.025, 0.092, 0.125);
      part.box(edge, 0, 0.87, 0.023, 1.024, 0.027, 0.127);
      for (const x of [-0.25, 0.25]) part.box(pine, x, (low + 0.81) / 2, 0.058, 0.029, 0.81 - low, 0.03);
    }
    if (low < 1.06 && index % 4 === 2) part.add(painting(0, 1.85, 0.064, 0.84, 0.68, k === 1));
  }

  *build(root: T.Group, material: T.Material, meshes: T.Mesh[], colours: Finish) {
    const make = (model: Sculpture, name: string, parent: T.Group) => {
      const mesh = new T.Mesh(bake(model), material);
      mesh.receiveShadow = true;
      mesh.name = name;
      meshes.push(mesh);
      parent.add(mesh);
      return mesh;
    };
    for (const [i, side] of this.sides.entries()) {
      side.name = directions[i] + ' side';
      root.add(side);
      if (this.lower[i]!.children.length) {
        make(this.lower[i]!, directions[i] + ' wall', side);
        yield;
      }
      if (this.upper[i]!.children.length) {
        this.tops.push(make(this.upper[i]!, directions[i] + ' panelling', side));
        yield;
      }
    }
    this.lower.length = this.upper.length = 0;
    if (this.tops.length) {
      const roof = new Sculpture(),
        w = this.right + 1,
        h = this.back + 1;
      roof.box(colours.pine, w / 2, cornice + 0.07, h / 2, w, 0.14, h);
      for (let i = 1; i < w; i += 2) roof.box(colours.dark, i, cornice - 0.115, h / 2, 0.21, 0.23, h);
      this.ceiling = make(roof, 'Rafters', root);
    }
    this.view();
  }

  view(eye?: T.Vector3) {
    // Remove only the sides the eye has passed. Fixtures and their
    // moving parts share a parent, so a clock never floats by itself.
    this.sides[0]!.visible = !eye || eye.z > 1.2;
    this.sides[1]!.visible = !eye || eye.x < this.right - 0.2;
    this.sides[2]!.visible = !eye || eye.z < this.back - 0.2;
    this.sides[3]!.visible = !eye || eye.x > 1.2;
    for (const top of this.tops) top.visible = !!eye;
    if (this.ceiling) this.ceiling.visible = !!eye && eye.y < cornice - 0.25;
  }
}
