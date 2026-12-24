import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import type { Game } from '../../core/types.ts';
import { deckHeight, type Crossing, type Land } from './land.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bake, heldProp, type ScenicPaint, Sculpture, vary } from './sculpt.ts';
import { GHOST_ORDER } from './sightline.ts';
import { type Occluder, REACH } from './veil.ts';

/** A post with its cap, rope rings and lantern, or the rope between two of them. */
interface Piece {
  x: number;
  z: number;
  shape: T.BufferGeometry;
  /** a rope goes when either of its posts goes */
  hangsOn?: [Piece, Piece];
}
export interface Trestle {
  geometry: T.BufferGeometry;
  pieces: Piece[];
}
/** Mark which vertices go together. The shader knows a piece by the place it stands on. */
function anchored(geometry: T.BufferGeometry, piece?: { x: number; z: number }): T.BufferGeometry {
  const count = geometry.getAttribute('position').count;
  const anchor = new Float32Array(count * 3);
  if (piece) for (let i = 0; i < count; i++) anchor.set([piece.x, 1, piece.z], i * 3);
  return geometry.setAttribute('anchor', new T.BufferAttribute(anchor, 3));
}

/** Build north/south locally. Turning this about the centre also makes an east/west deck. */
export function trestle(b: Crossing, repaired: boolean, winter: boolean): Trestle {
  const deck = new Sculpture();
  const pieces: Piece[] = [];
  // Everything goes into the piece at hand. The deck itself always stays.
  let model = deck;
  const piece = (x: number, z: number, build: () => void, hangsOn?: [Piece, Piece]): Piece => {
    model = new Sculpture();
    build();
    const made: Piece = { x, z, shape: bake(model, -1), hangsOn };
    pieces.push(made);
    model = deck;
    return made;
  };
  const width = b.alongZ ? b.w : b.h;
  const len = b.alongZ ? b.h : b.w;
  const w = width * 0.5;
  const rail = w - 0.03;
  const n = Math.round((len + 0.48) * 4.1);
  const step = (len + 0.48) / n;
  const wood = 0x684a35,
    rope = 0xaa875f,
    metal = 0x463b35,
    brass = 0xd5a15a;
  const y = (z: number) => deckHeight(z / len + 0.5);
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5 - n / 2) * step;
    const sign = z < 0 ? -1 : 1;
    const snapped = !repaired && Math.abs(z) < len * 0.3;
    if (snapped && Math.abs(z) < len * 0.2) continue;
    const rot = (hash2(i, b.x) - 0.5) * 0.042;
    const widthVariation = hash2(i, 64) * 0.072;
    const top = y(z);
    const planks = snapped ? 2 : 1;
    for (let j = 0; j < planks; j++) {
      const pw = (width + widthVariation) / planks;
      const dx = (j - (planks - 1) / 2) * pw;
      const colour = vary(i % 4 === 0 ? 0x82614e : 0x775641, i, b.x, 0.33);
      const board = model.box(colour, dx, top - 0.061 - (snapped ? 0.15 : 0), z, pw, 0.12, step - 0.014);
      board.rotation.set(
        snapped ? -sign * (0.48 + hash2(i, j) * 0.91) : (-Math.cos(Math.PI * (z / len + 0.5)) * 0.125 * Math.PI) / len,
        rot,
        snapped ? (hash2(j, i) - 0.5) * 0.53 : rot * 0.2,
      );
    }
    if (snapped) continue;
    for (let j = 0; j < 3; j++) {
      const offset = hash2(i, j) * 0.14 - 0.07;
      model.box(
        vary(0x6c422c, i, j),
        hash2(i, 47 + j) * w - w * 0.5,
        top + 0.002,
        z + offset,
        w * (0.2 + hash2(i, j) * 0.8),
        0.007,
        0.009,
      ).rotation.y = rot;
    }
    for (const side of [-1, 1]) {
      model.post(metal, side * (w - 0.17), top + 0.003, z, 0.022, 0.012);
      if (winter && hash2(i, side) > 0.36)
        model.orb(0xdfe8ef, side * (w - 0.076), top + 0.003, z, 0.066 + hash2(i, 91) * 0.096, 0.022, step * 0.53);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * rail;
    const legCount = Math.ceil(len / 2.9);
    const z0 = -len / 2 - 0.012;
    const dz = (-2 * z0) / legCount;
    const posts: Piece[] = [];
    for (let j = 0; j <= legCount; j++) {
      const z = z0 + j * dz;
      if (!repaired && Math.abs(z) < len * 0.2) continue;
      const high = j === 0 || j === legCount;
      const lamp = high && (j === 0 ? side === 1 : side === -1);
      const h = y(z) + (lamp ? 1.18 : 0.79);
      posts[j] = piece(x, z, () => {
        model.post(wood, x, h / 2 - 0.43, z, 0.108, h + 0.86, true);
        for (const d of [0.09, 0.16]) model.post(rope, x, y(z) + 0.47 + d, z, 0.106, 0.044);
        model.post(metal, x, h - 0.062, z, 0.101, 0.062);
        model.post(vary(0xb88a5b, j, 47), x, h, z, 0.084, 0.015);
        if (lamp) {
          model.box(metal, x, h + 0.02, z, 0.32, 0.085, 0.32);
          model.box(0xffbf58, x, h + 0.205, z, 0.236, 0.335, 0.236, true);
          for (const sx of [-1, 1])
            for (const sz of [-1, 1]) model.box(metal, x + sx * 0.116, h + 0.2, z + sz * 0.116, 0.029, 0.34, 0.029);
          model.box(brass, x, h + 0.37, z, 0.295, 0.034, 0.295);
          model.point(metal, x, h + 0.46, z, 0.26, 0.17);
          model.orb(brass, x, h + 0.562, z, 0.043);
        } else if (winter) model.orb(0xe6eef2, x, h + 0.012, z, 0.096, 0.036);
      });
    }
    if (repaired) {
      for (let j = 0; j < legCount; j++) {
        const a = z0 + j * dz;
        const p = (f: number): [number, number, number] => [
          x,
          y(a + dz * f) + 0.575 - 0.16 * 4 * f * (1 - f),
          a + dz * f,
        ];
        piece(
          x,
          a + dz / 2,
          () => {
            for (let k = 0; k < 10; k++) model.between(rope, p(k / 10), p((k + 1) / 10), 0.026);
          },
          [posts[j]!, posts[j + 1]!],
        );
        model.between(
          wood,
          [side * (w - 0.17), y(a) - 0.168, a],
          [side * (w - 0.17), y(a + dz) - 0.168, a + dz],
          0.18,
          true,
        );
      }
    } else {
      for (const end of [-1, 1]) {
        model.between(wood, [x * 0.85, -0.125, (len / 2) * end], [x * 0.85, -0.3, len * 0.2 * end], 0.18, true);
        // The torn end of a rope hangs on the post at this bank.
        const bank = posts[end < 0 ? 0 : legCount]!;
        piece(
          x,
          len * 0.42 * end,
          () => {
            const loose: [number, number, number] = [x + side * 0.02, 0.37, len * 0.42 * end];
            model.between(rope, [x, 0.59, (len / 2) * end], loose, 0.026);
            model.between(rope, loose, [x + side * 0.1, -0.23, len * 0.39 * end], 0.026);
          },
          [bank, bank],
        );
      }
    }
  }
  // The planks stay solid underfoot, and a post goes with its cap, its
  // lantern and its ropes. No view cuts a hole into any of it.
  const geometry = mergeGeometries([anchored(bake(deck, -1)), ...pieces.map((p) => anchored(p.shape.clone(), p))]);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return { geometry: heldProp(geometry), pieces };
}

export class Bridges {
  readonly root = new T.Group();
  private decks: {
    span: Crossing;
    mesh: T.Mesh;
    ghosts: T.Mesh[];
    pieces: Occluder[];
    repaired: boolean;
    age: number;
  }[] = [];
  private paint: ScenicPaint;
  private winter: boolean;
  constructor(land: Land, paint: ScenicPaint, winter: boolean) {
    this.winter = winter;
    this.paint = paint;
    for (const span of land.bridges) {
      const mesh = new T.Mesh(new T.BufferGeometry(), this.paint.material);
      mesh.position.set(span.x + span.w / 2, 0, span.y + span.h / 2);
      mesh.rotation.y = span.alongZ ? 0 : Math.PI / 2;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = 'Crossing ' + (span.flag ?? span.x);
      // The posts in front of the hero, blended after the water behind them.
      const ghosts = [this.paint.shell, this.paint.fringe].map((material, i) => {
        const ghost = new T.Mesh(mesh.geometry, material);
        ghost.name = i ? 'Sightline' : 'Ghost depth';
        ghost.layers.set(1); // The water mirrors the whole bridge.
        ghost.receiveShadow = true;
        ghost.renderOrder = GHOST_ORDER - (i ? 0 : 0.1);
        ghost.visible = false;
        mesh.add(ghost);
        return ghost;
      });
      this.root.add(mesh);
      this.decks.push({ span, mesh, ghosts, pieces: [], repaired: false, age: 0 });
    }
  }
  update(g: Game, dt: number, reduced: boolean, x: number, z: number): void {
    for (const deck of this.decks) {
      const { span, mesh } = deck;
      mesh.visible = Math.abs(x - mesh.position.x) < 24 && Math.abs(z - mesh.position.z) < 22;
      if (!mesh.visible) continue;
      const repaired = !span.flag || !!g.s.flags[span.flag];
      const newDeck = !mesh.geometry.hasAttribute('position');
      if (newDeck || deck.repaired !== repaired) {
        this.empty(deck);
        const { geometry, pieces } = trestle(span, repaired, this.winter);
        mesh.geometry = geometry;
        for (const ghost of deck.ghosts) ghost.geometry = geometry;
        mesh.updateMatrixWorld(true);
        const known = new Map<object, Occluder>();
        const spot = new T.Vector3();
        for (const p of pieces) {
          spot.set(p.x, 0, p.z).applyMatrix4(mesh.matrixWorld);
          const thing: Occluder = {
            x: spot.x,
            z: spot.z,
            geometry: p.shape,
            matrix: mesh.matrixWorld.clone(),
            hangsOn: p.hangsOn?.map((q) => known.get(q)!),
          };
          known.set(p, thing);
          deck.pieces.push(thing);
        }
        deck.age = repaired && !newDeck && !reduced ? 0.45 : 0;
        deck.repaired = repaired;
      }
      deck.age = Math.max(0, deck.age - dt);
      mesh.position.y = -0.58 * (deck.age / 0.45) ** 2;
    }
  }
  private empty(deck: { mesh: T.Mesh; pieces: Occluder[] }): void {
    deck.mesh.geometry.dispose();
    for (const p of deck.pieces) p.geometry.dispose();
    deck.pieces.length = 0;
  }
  /** Every post and rope of the bridges near the hero. */
  occluders(x: number, z: number, out: Occluder[]): void {
    for (const { mesh, pieces, age } of this.decks) {
      // A repaired deck is still rising into its place.
      if (!mesh.visible || age > 0 || Math.hypot(mesh.position.x - x, mesh.position.z - z) > REACH + 6) continue;
      out.push(...pieces);
    }
  }
  /** Draw the ghosts only while there is one. */
  veil(): void {
    const { paint } = this;
    for (const { mesh, ghosts, pieces } of this.decks) {
      const visible = mesh.visible && !!paint.veilCount.value && pieces.some((p) => paint.opacityAt(p.x, p.z) < 1);
      for (const ghost of ghosts) ghost.visible = visible;
    }
  }
  /** Use spare view cutaways over the nearest deck. Fill the middle first
   * so a single available opening still shows where the path crosses. */
  reveal(x: number, z: number, view: T.Matrix4, slots: T.Vector4[], count: number): number {
    if (count >= slots.length) return count;
    let nearest: Crossing | undefined;
    let distance = 9 * 9;
    for (const { span } of this.decks) {
      const dx = Math.max(span.x - x, 0, x - span.x - span.w);
      const dz = Math.max(span.y - z, 0, z - span.y - span.h);
      const d = dx * dx + dz * dz;
      if (d < distance) {
        distance = d;
        nearest = span;
      }
    }
    if (!nearest) return count;
    const b = nearest;
    const len = b.alongZ ? b.h : b.w;
    const radius = Math.min(1.52, (9 - Math.sqrt(distance)) * 0.63);
    const end = Math.max(0, len * 0.5 - 0.62);
    for (let i = 0; i < (len > 2 ? 3 : 1) && count < slots.length; i++) {
      const shift = i === 0 ? 0 : i === 1 ? -end : end;
      const slot = slots[count++]!;
      slot
        .set(b.x + b.w / 2 + (b.alongZ ? 0 : shift), 0.37, b.y + b.h / 2 + (b.alongZ ? shift : 0), 1)
        .applyMatrix4(view);
      slot.z += 0.42;
      slot.w = radius;
    }
    return count;
  }
  dispose(): void {
    for (const d of this.decks) this.empty(d);
    this.root.clear();
  }
}
