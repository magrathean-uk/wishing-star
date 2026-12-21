import * as T from 'three';
import { entrance } from '../../../core/concert.ts';
import { ease, type Dancer } from './dance.ts';
import { rackX, rackZ, rackYaw, rackHeight, rackBase } from './instruments.ts';
import type { HouseLights } from './lights.ts';
import { Decor, decorate } from './square.ts';

export const snow = -1.044;
const cream = 0xffebc4,
  gold = 0xffbe51,
  black = 0x171638;
export function stepBetween(t: number, start: number, end: number) {
  return ease((t - start) / (end - start));
}
export function floorAt(t: number) {
  return snow * (1 - stepBetween(t, entrance.rise, entrance.play - 0.34));
}
// Each suitcase is on the outside of its performer's path. The handle
// retracts while she sets down the case and releases its two latches.
function roadCase(colour: number) {
  const group = new T.Group(),
    lid = new T.Group(),
    handle = new T.Group();
  const trim = new Decor();
  trim.add('box', black, 0, 0.302, 0, 0.752, 0.492, 0.599);
  for (const y of [0.104, 0.472, 0.508]) trim.add('box', cream, 0, y, 0, 0.776, 0.032, 0.627);
  for (const x of [-0.3, 0.3]) {
    for (const z of [-0.229, 0.229]) {
      trim.add('pole', black, x, 0.066, z, 0.115, 0.082, 0.115, 0, 0, 0, Math.PI / 2);
      trim.add('box', 0xb3b6df, 1.18 * x, 0.312, 1.28 * z, 0.08, 0.459, 0.06);
    }
    trim.add('box', gold, x * 0.76, 0.462, 0.312, 0.094, 0.138, 0.035);
    trim.add('box', 0x794235, x * 0.76, 0.427, 0.342, 0.061, 0.043, 0.026);
  }
  trim.add('star', colour, 0, 0.297, 0.304, 0.236, 0.236, 0.21, 1.2);
  trim.build(group);
  const top = new Decor();
  top.add('box', colour, 0, 0.04, 0.3, 0.764, 0.081, 0.633);
  top.add('box', 0x252141, 0, 0.082, 0.31, 0.576, 0.033, 0.454);
  top.build(lid);
  lid.position.set(0, 0.532, -0.302);
  const bar = new Decor();
  for (const i of [-1, 1]) bar.add('box', cream, i * 0.1, 0.152, 0, 0.032, 0.324, 0.028);
  bar.add('box', black, 0, 0.32, 0, 0.375, 0.047, 0.064);
  bar.build(handle);
  handle.position.set(0, 0.547, -0.023);
  group.add(lid, handle);
  return { group, lid, handle };
}

function mixer(side: number) {
  const rack = new T.Group();
  const d = new Decor();
  d.add('pole', 0x1d153d, 0, 0.028, 0, 0.378, 0.056, 0.378);
  d.add('pole', 0x62516a, 0, 0.37, 0, 0.047, 0.731, 0.047);
  d.add('box', black, 0, 0.716, 0, 0.724, 0.161, 0.394);
  d.add('box', side < 0 ? 0xd24896 : 0x277990, 0, 0.759, 0.202, 0.706, 0.028, 0.032, 1.5);
  // A little keyboard and a bank of illuminated drum pads.
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 0.053;
    if (side < 0) {
      d.add('box', 0xfff6ec, x, 0.815, 0.03, 0.05, 0.038, 0.26);
      if (i % 7 !== 2 && i % 7 !== 6 && i < 11) d.add('box', 0x161525, x + 0.026, 0.838, -0.045, 0.036, 0.044, 0.109);
    } else {
      d.add(
        'box',
        i % 4 === 1 ? gold : 0x89eeff,
        ((i % 4) - 1.5) * 0.15,
        0.816,
        (Math.floor(i / 4) - 1) * 0.104,
        0.138,
        0.033,
        0.09,
        0.85,
      );
    }
    if (i % 2 === 0) d.add('ball', i % 3 ? 0x5eedff : gold, x, 0.702, 0.202, 0.026, 0.026, 0.026, 1.12);
  }
  d.build(rack);
  rack.position.set(side * rackX, 0, rackZ);
  rack.rotation.y = -side * rackYaw;
  return rack;
}
function switchBox() {
  const root = new T.Group(),
    d = new Decor();
  d.add('box', 0x2b2151, 0, 0.07, 0, 0.415, 0.123, 0.324);
  d.add('box', gold, 0, 0.12, 0, 0.426, 0.02, 0.333);
  d.add('star', 0xffdf7e, 0, 0.14, 0, 0.232, 0.232, 0.232, 1.61, 0, -Math.PI / 2);
  d.build(root);
  return root;
}

export class Equipment {
  private parts;
  private cases = [roadCase(0xff68c4), roadCase(0x65ebff)];
  private decks = [mixer(-1), mixer(1)];
  private pedal = switchBox();
  constructor(scene: T.Scene) {
    this.parts = decorate(scene);
    for (const c of this.cases) scene.add(c.group);
    scene.add(...this.decks, this.pedal);
  }

  count() {
    let n = 1 + Number(this.pedal.visible) + Number(this.parts.sign.visible);
    for (const deck of this.decks) n += Number(deck.visible);
    for (const box of this.cases) n += Number(box.group.visible);
    for (const speaker of this.parts.pa) n += Number(speaker.visible);
    return n;
  }
  update(t: number, cast: Dancer[], reduced: boolean, lights: HouseLights) {
    const floor = floorAt(t),
      { platform, sign, pa, rig } = this.parts;
    const on = stepBetween(t, entrance.power, entrance.power + 0.79);
    // The stage rises under the band. The tree stays put.
    platform.position.y = floor;
    rig.position.y = floor;
    rig.visible = !!on;
    rig.scale.y = Math.max(0.001, on);
    sign.visible = !!on;
    sign.position.y = floor;
    sign.scale.setScalar(Math.max(0.001, reduced ? 1 : on));
    const box = stepBetween(t, entrance.rig, entrance.rig + 0.56);
    this.pedal.visible = box > 0 && on < 1;
    this.pedal.position.set(0.125, floor + 0.015, 0.97);
    this.pedal.scale.setScalar(Math.max(0.001, box));
    this.pedal.scale.y *= 1 - on * 0.978;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const member = cast[i + 1]!,
        player = member.root;
      const when = entrance.rig + i * 0.3,
        open = stepBetween(t, when, when + 0.78);
      const travel = stepBetween(t, when - 1.15, when - 0.42);
      const { group, lid, handle } = this.cases[i]!;
      group.visible = open < 1;
      group.position.set(
        (player.position.x + side * 0.541) * (1 - travel) + side * 3.34 * travel,
        floor + 0.012,
        (player.position.z + 0.067) * (1 - travel) - 0.05 * travel,
      );
      const top = (side > 0 ? 1.237 : 1.055) - 0.22 * stepBetween(t, when - 0.78, when - 0.38);
      handle.scale.y = Math.max(0.001, ((top - 0.547) / 0.32) * (1 - stepBetween(t, when - 0.55, when - 0.135)));
      if (t < when + 0.4)
        member.handle(side, t, when, group.position.x, group.position.y, group.position.z, floor + 0.012 + top);
      lid.rotation.x = -open * 2.87;
      group.scale.y = Math.max(0.001, 1 - open * 0.825);
      const cabinet = pa[i]!;
      cabinet.position.set(side * 3.34, floor + 0.011 + 0.52 * (1 - open) * group.scale.y, 0);
      cabinet.visible = !!open;
      cabinet.scale.y = Math.max(0.001, open);
      const deck = this.decks[i]!;
      deck.visible = !!on;
      deck.scale.y = Math.max(0.001, on * rackHeight);
      deck.position.y = floor + rackBase;
      lights.contact(group.visible ? group.position : cabinet.position, floor, 1.31, 1.17);
      if (deck.visible) lights.contact(deck.position, floor, 0.72, 0.72);
    }
  }
}
