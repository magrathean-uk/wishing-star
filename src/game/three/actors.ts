import { bossSticker } from '../world/cues.ts';
import * as T from 'three';
import type { Actor, BodyType, Clip, Dir, Ev, Game, Mob, Npc } from '../../core/types.ts';
import { SHIELD, HOP_TIME, FUSE_TIME, SHOT_WINDUP } from '../../core/bosses.ts';
import { STRIKE, WINDUP } from '../../core/mobs.ts';
import { worn } from '../../core/gear.ts';
import { StoryProps } from './storyProps.ts';
import { ActorFade, foregroundOpacity } from './foreground.ts';
import { carryingLight, HandLamp } from './handLamp.ts';
import { restingHeading } from './follow.ts';
import { Equipment } from './equipment.ts';
import { toolInHand } from '../../core/hero.ts';
import { emoteLook } from '../world/emotes.ts';
import { funPose } from '../../core/fun.ts';
import { frame, playFrame, type Gesture } from './playground.ts';
import { ACT_IN, actPose } from '../../core/acts.ts';
import { dressedActor, castHeight, createActor, trimCastCache } from './cast.ts';
import type { Rings } from './rings.ts';
import type { CameraRig } from './camera.ts';
import { type Land, clamp } from './land.ts';

const ANGLE: Record<Dir, number> = { left: -Math.PI / 2, right: Math.PI / 2, up: Math.PI, down: 0 };
type Model = ReturnType<typeof createActor>;
type Entry = {
  model: Model;
  id: string;
  last: number;
  heading: number;
  target: number;
  offset: number;
  clip: Clip;
  scale: number;
  height: number;
  fade: ActorFade;
};

function releaseMember(obj: Entry): void {
  obj.fade.dispose();
  obj.model.dispose();
}
export type { Seat } from './railway.ts';
import type { Seat } from './railway.ts';
export type SeatAt = (kind: 'hero' | 'npc' | 'animal', key: number) => Seat | null;
export class Players {
  readonly root = new T.Group();
  private readonly props = new StoryProps();
  private readonly equipment = new Equipment();
  private lantern?: HandLamp;
  lamp(): HandLamp {
    if (!this.lantern) this.lantern = new HandLamp();
    return this.lantern;
  }
  get flame(): T.Vector3 | undefined {
    return this.lantern?.root.visible ? this.lantern.centre : undefined;
  }
  private readonly play = frame();
  private readonly actors = new Map<number, Entry>();
  private number = 0;
  private time = 0;
  private tool: string | null = null;
  private action: Clip = 'idle';
  private elapsed = 0;
  private hold = 0;
  private bow = 0;
  visible = 0;

  at(key: number): T.Group | undefined {
    const m = this.actors.get(key);
    return m?.last === this.number && m.model.root.visible ? m.model.root : undefined;
  }
  height(key: number): number {
    const m = this.actors.get(key);
    return m ? m.height * m.model.root.scale.y : 1.64;
  }
  /** A photograph has a separate line of sight from the walking camera. */
  clearFades() {
    for (const entry of this.actors.values()) entry.fade.set(entry.model.root, 1);
  }
  event(g: Game, ev: Ev): void {
    if (ev.t === 'sfx') {
      if (ev.id === 'swing') this.tool = toolInHand(g);
      if (ev.id === 'chest' || ev.id === 'catch' || ev.id === 'shard') this.do('cheer', 1);
      if (ev.id === 'craft' || ev.id === 'smelt' || ev.id === 'plant' || ev.id === 'place') this.do('swing', 0.35);
    }
    if (ev.t === 'act') {
      if (ev.kind === 'shoot') this.bow = 0.34;
      else if (ev.kind === 'emote') {
        const e = emoteLook(g.c.heroes[g.s.hero]?.emote);
        this.do(e.clip, e.secs);
      } else if (['build', 'hero', 'fish', 'hug', 'find'].includes(ev.kind)) this.do('cheer', 1.1);
      else if (ev.kind === 'eat') this.do('cheer', 0.6);
      else if (['pat', 'collect', 'lead', 'letter'].includes(ev.kind)) this.do('wave', 0.8);
      else if (ev.kind === 'travel') this.do('wave', 0.9);
      else if (ev.kind === 'gather') {
        if (g.rt.clip !== 'swing') this.do('swing', 0.3);
      } else if (['place', 'craft', 'smelt', 'plant'].includes(ev.kind)) this.do('swing', 0.35);
    }
    if (ev.t === 'fx' && ev.id === 'light') this.do('cheer', 2.4);
    if (ev.t === 'reward') {
      if (ev.kind === 'shard') this.do('cheer', 2);
      if (ev.kind === 'quest') this.do('cheer', 1.5);
      if (ev.kind === 'friend') this.do('wave', 1.3);
      if (ev.kind === 'secret' && ev.id.startsWith('sign:')) this.do('cheer', 1);
      if (ev.kind === 'sticker' && bossSticker(g, ev.id)) this.do('cheer', 1.8);
    }
  }
  private do(clip: Clip, duration: number): void {
    this.action = clip;
    this.elapsed = 0;
    this.hold = duration;
  }

  private member(g: Game, key: number, id: string, dir: Dir): Entry {
    const prev = this.actors.get(key);
    if (prev?.id === id) return prev;
    if (prev) {
      this.root.remove(prev.model.root);
      releaseMember(prev);
    }
    const def = g.c.chars[id] ?? g.c.animals[id] ?? g.c.mobs[id];
    const body: BodyType = def?.body ?? 'biped';
    const model = createActor(id, body, key === 0);
    const scale = id === 'spider_jockey' ? 1.26 : 1;
    const height =
      castHeight(id, body) *
      (id === 'spider_jockey' ? 2.17 : id === 'jockey_archer' ? 1.16 : id === 'creeper_king' ? 1.365 : 1);
    const obj = model.root;
    obj.name = (key === 0 ? 'Hero ' : 'Actor ') + id;
    obj.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = !o.material.transparent;
        o.receiveShadow = true;
      }
    });
    obj.rotation.order = 'YXZ';
    this.root.add(obj);
    const heading = ANGLE[dir];
    const entry = {
      model,
      fade: new ActorFade(),
      id,
      last: this.number,
      heading,
      target: heading,
      offset: 0,
      clip: 'idle' as Clip,
      scale,
      height,
    };
    this.actors.set(key, entry);
    return entry;
  }

  update(
    g: Game,
    land: Land,
    rig: CameraRig,
    alpha: number,
    dt: number,
    reduced: boolean,
    rings: Rings,
    seat?: SeatAt,
  ): void {
    const { s, rt } = g;
    const stage = !!rt.cut?.backdrop;
    this.number++;
    this.time += dt;
    this.elapsed += dt;
    this.bow = Math.max(0, this.bow - dt);
    // The simulation locks movement with a generic cheer during an emote.
    // Its named gesture still plays until the player walks away.
    if (rt.clip !== 'idle' && rt.clip !== 'fish' && rt.emoteT <= 0) this.hold = 0;
    if (rt.clip !== 'swing') this.tool = null;
    const beat = 1 - Math.exp(-dt * 18);
    const lag = (1 - alpha) / 60;
    const ready =
      rt.mode === 'play' &&
      !rt.train &&
      rt.mobs.some((m) => m.area === s.area && !m.gone && !m.calm && !m.doze && Math.hypot(s.x - m.x, s.y - m.y) < 8.5);
    this.visible = 0;
    let carrying = false;
    const show = (a: Actor | null, crossing = 0, stair = false) => {
      if (a?.hidden || (a?.area && a.area !== s.area)) return;
      if (a?.kind === 'mob' && (a as Mob).gone) return;
      const key = a?.k ?? 0;
      const mob = a?.kind === 'mob' ? (a as Mob) : null;
      const rider = mob?.id === 'spider_jockey' && mob.phase % SHIELD === 1;
      const id = rider ? 'jockey_archer' : (a?.id ?? s.hero);
      const px = a?.px ?? rt.px,
        pz = a?.py ?? rt.py;
      const dx = (a?.x ?? s.x) - px,
        dz = (a?.y ?? s.y) - pz;
      const passenger =
        rt.train && seat && (!a || a.kind === 'npc' || a.kind === 'animal')
          ? seat(a?.kind === 'npc' ? 'npc' : a ? 'animal' : 'hero', key)
          : null;
      let x = passenger?.x ?? px + dx * alpha + rig.offsetX;
      let z = passenger?.z ?? pz + dz * alpha + rig.offsetZ;
      const prop = rig.scene.marks.get(key);
      const mark = prop ?? rig.party.marks.get(key);
      if ((rig.party.close || rig.scene.frame) && !mark) return;
      if (mark) ({ x, z } = mark);
      // Keep actors ready several tiles beyond the frame even at maximum
      // zoom. Project their actual elevation including bridges and trains.
      let floor = passenger?.y ?? land.height(x, z);
      if (stair && !reduced) {
        z += 0.72 * crossing;
        floor -= 0.26 * crossing;
      }
      if (!rig.inView(x, z, floor + (mob ? 1.34 : 0.94), Math.max(0.2, 5.6 / rig.width))) return;
      // The post counter is a fixture. Let Aunty turn her head, never the whole desk.
      const dir = id === 'aunty' ? 'down' : (a?.dir ?? s.dir);
      const obj = this.member(g, key, dressedActor(id, s.xmas), dir);
      const pose =
        rt.fun && (!a || rt.fun.friend === key)
          ? funPose(rt.fun, a ? 1 : 0, rt.fun.t - lag)
          : rt.act && (!a || rt.act.npc === key)
            ? actPose(rt.act, a ? 1 : 0, rt.act.t - lag)
            : null;
      let gesture: Gesture | undefined;
      let cycle = 0;
      let yaw: number | undefined;
      let tilt = 0,
        roll = -T.MathUtils.degToRad(pose?.ang ?? 0);
      let lift = pose?.lift ?? 0;
      if (rt.fun && pose) {
        const f = this.play;
        playFrame(f, g, rt.fun, !!a, rt.fun.t - lag, x, z, reduced);
        gesture = f.gesture;
        cycle = f.beat;
        lift = f.lift;
        x = f.x;
        z = f.z;
        yaw = f.yaw;
        tilt = f.lean;
        roll = f.roll;
      } else {
        x += pose?.sway ?? 0;
        if (rt.act && pose && rt.act.t > ACT_IN && rt.act.t < rt.act.secs - 0.28) {
          const r = rt.act;
          if (r.kind === 'hug') gesture = 'snuggle';
          if (r.kind === 'five' && r.t < 0.868) {
            gesture = 'high-five';
            cycle = (a ? -1 : 1) * r.side;
          }
          if (r.kind === 'piggy' && !!r.carry !== !!a) {
            gesture = 'shoulders';
            lift += 0.208;
          }
        }
      }
      if (mob?.id === 'spider_jockey' && !rider && mob.st === STRIKE) {
        lift += Math.sin(Math.PI * clamp((mob.t + lag) / HOP_TIME)) * (reduced ? 0.18 : 1.23);
      }
      if (a?.trick === 3) lift += Math.max(0, Math.sin((a.trickT ?? 0) * Math.PI * 1.7)) * 0.62;
      const cushion = passenger && a?.kind !== 'animal' ? passenger.bench : undefined;
      if (cushion) {
        const amount = cushion.weight;
        x += cushion.dx * amount;
        z += cushion.dz * amount;
        lift += (cushion.dy - 0.552 * obj.scale * 0.82) * amount;
        if (amount > 0.55) {
          gesture = 'rail';
          cycle = reduced ? 0 : (this.time + key * 1.73) % 6;
        }
      }
      const conversational = rt.talk?.who === id || (!a && rt.talk?.who === 'you');
      const working = a?.clip === 'cheer' && rig.scene.id.startsWith('minions_') && !rt.talk && !reduced;
      // Hold the rod until the catch lands, then let the cheer finish.
      const extra = !a && this.elapsed < this.hold && rt.fish?.st !== 3;
      const release = !a && this.bow > 0 && !pose;
      let clip: Clip = working
        ? 'swing'
        : release
          ? 'attack'
          : ((pose?.clip === 'sit'
              ? 'idle'
              : pose?.clip === 'laugh'
                ? 'cheer'
                : pose?.clip === 'surprised'
                  ? 'hop'
                  : (pose?.clip as Clip | undefined)) ??
            (passenger ? 'idle' : conversational ? 'talk' : extra ? this.action : (a?.clip ?? rt.clip)));
      const moment = a?.kind === 'npc' ? (a as Npc).pastime : undefined;
      if (moment && clip === 'idle' && !reduced && !pose && !mark && !passenger && rt.mode === 'play' && !rt.cut) {
        const t = clamp((rt.tick - moment.start - (1 - alpha)) / moment.duration);
        yaw = moment.yaw;
        if (moment.kind === 'chat' || moment.kind === 'listen') {
          // One speaks, the other listens. Then they swap without any speech boxes.
          if (t < 0.5 === (moment.kind === 'chat')) {
            gesture = 'chat';
            cycle = (t * 2) % 1;
          }
        } else if (moment.kind === 'look') {
          yaw += 0.47 * Math.sin(t * Math.PI * 2);
        } else if (moment.kind === 'wave') clip = 'wave';
        else {
          gesture = moment.kind;
          cycle = t;
        }
      }
      const root = obj.model.root;
      let visibility = 1 - crossing * crossing * (3 - 2 * crossing);
      if (crossing > 0 && stair) {
        clip = 'walk';
        yaw = 0;
      }
      // A translucent 2D sprite signalled hiding. The whole rig must
      // disappear in 3D, including ears, equipment and the contact shadow.
      const hiding = rt.fun?.move === 'hide' && pose && pose.alpha < 1;
      root.visible = !hiding && (pose?.alpha ?? 1) > 0.05;
      obj.last = this.number;
      if (!root.visible) return;
      this.visible++;
      if (clip !== obj.clip) {
        obj.clip = clip;
        obj.offset = this.time;
      }
      let heading = ANGLE[dir];
      if (clip === 'walk' && dx * dx + dz * dz > 0.00001) heading = Math.atan2(dx, dz);
      else if (clip === 'idle') heading = restingHeading(obj.target, heading);
      if (a?.trick === 2) heading += (a.trickT ?? 0) * Math.PI * 2.6;
      obj.target = mark?.yaw ?? cushion?.yaw ?? passenger?.yaw ?? yaw ?? heading;
      if (mark && (rig.party.cut || rig.scene.cut || a?.ct === 0)) obj.heading = obj.target;
      const diff = obj.target - obj.heading;
      obj.heading += Math.atan2(Math.sin(diff), Math.cos(diff)) * (dt === 0 || reduced ? 1 : beat);
      const hit = !rt.train && (a?.kind === 'mob' ? (a as Mob).hurtT > 0 : !a && rt.hurtT > 0);
      const nudge = hit && !reduced ? 0.06 * Math.sin(this.time * 43) : 0;
      root.position.set(x + nudge, floor + lift, z);
      root.rotation.set(tilt, obj.heading, roll);
      if (a && rig.following && !passenger && !pose) {
        const opacity = foregroundOpacity(rig.follow, root.position, obj.height * obj.scale);
        visibility *= mob ? Math.max(0.42, opacity) : opacity;
      }
      obj.fade.set(root, visibility);
      if (!passenger) {
        const ground = root.position.y - lift;
        const radius = Math.min(0.9, Math.max(0.32, obj.height * 0.298));
        rings.contact(x, ground + (land.room ? 0.076 : 0.027), z, radius, (0.53 * visibility) / (1 + Math.abs(lift)));
      }
      const swelling =
        mob && mob.fuse > 0
          ? (1 - clamp(mob.fuse / (mob.fuseLen ?? (id === 'creeper_king' ? FUSE_TIME : 1.5)))) * 0.18
          : 0;
      root.scale.setScalar(obj.scale * (passenger ? 0.82 : (prop?.scale ?? 1)) * (1 + swelling));
      if (!a) this.equipment.update(g, root);
      const tool = working
        ? key % 2
          ? 'iron_pick'
          : 'wood_spade'
        : a
          ? mob && (id === 'skeleton' || rider)
            ? 'bow'
            : null
          : this.bow > 0
            ? 'bow'
            : (this.tool ?? toolInHand(g) ?? (ready ? worn(g, 'sword') : null));
      // A held bow tracks the wind-up. The hero's shot is instantaneous,
      // so her animation begins at full draw and follows the release.
      const angle = !a && clip === 'fish' ? rt.fish : null;
      const phase = angle
        ? angle.st === 3
          ? 1 - angle.t / 1.8
          : angle.st === 0
            ? 0.5 - angle.t
            : 0.5
        : working
          ? (this.time * 1.49 + key * 0.263) % 1
          : release
            ? 0.48 + 0.52 * (1 - this.bow / 0.34)
            : mob?.st === WINDUP && tool === 'bow'
              ? 0.14 + 0.38 * (1 - clamp(mob.t / (rider ? SHOT_WINDUP : 0.6)))
              : extra
                ? this.elapsed / this.hold
                : !a && rt.swingT > 0
                  ? 1 - rt.swingT / 0.34
                  : (this.time - obj.offset) / (clip === 'attack' ? 0.54 : 0.76);
      obj.model.pose(
        hit ? 'hurt' : clip,
        this.time + (key % 9) * 1.57,
        clamp(phase),
        pose || passenger ? null : tool,
        reduced,
        gesture,
        cycle,
        rig.bearing,
      );
      if (
        !a &&
        !pose &&
        !passenger &&
        !rt.cut &&
        !rt.fish &&
        !rt.build &&
        tool !== 'bow' &&
        (clip === 'idle' || clip === 'walk' || clip === 'talk' || clip === 'hurt' || clip === 'swing') &&
        carryingLight(g, land)
      ) {
        const lamp = this.lamp();
        if (!lamp.root.parent) this.root.add(lamp.root);
        lamp.pose(root, this.time, dt, reduced);
        carrying = true;
      }
    };
    if (!stage || s.x > -2) show(null);
    if (!stage && rt.cut?.id !== 'finale') {
      for (const a of rt.npcs) if (!rt.cut || (!rt.cut.actors[a.id] && !a.guest)) show(a);
      if (rt.departures)
        for (const { person, crossed, door } of rt.departures) {
          if (crossed < 21 && !rt.cut?.actors[person.id])
            show(
              person,
              crossed ? clamp((crossed - 1 + alpha) / 20) : 0,
              !!crossed && land.room && door?.y === land.area.h - 1,
            );
        }
      for (const a of rt.beasts) show(a);
      for (const a of rt.mobs) show(a);
    }
    if (rt.cut) for (const a of Object.values(rt.cut.actors)) show(a);
    if (this.lantern && !carrying) this.lantern.root.visible = false;
    this.props.update(g, this, this.time, reduced);
    for (const [key, o] of this.actors) {
      if (o.last === this.number) continue;
      o.model.root.visible = false;
      if (rig.jumped || o.last < this.number - 95 || this.actors.size > 46) {
        releaseMember(o);
        this.root.remove(o.model.root);
        this.actors.delete(key);
      }
    }
    if (rig.jumped) trimCastCache();
  }
  reset(arriving?: Game): void {
    // The hero walks through with their equipment. Keep the fitted
    // model (and its GPU buffers) across that one transition. An explicit
    // reset, a different costume or a new save still releases everything.
    const hero = this.actors.get(0);
    const keep = hero && arriving && hero.id === dressedActor(arriving.s.hero, arriving.s.xmas);
    this.lantern?.detach();
    this.props.dispose();
    if (!keep) this.equipment.dispose();
    for (const actor of this.actors.values()) if (!keep || actor !== hero) releaseMember(actor);
    this.root.clear();
    trimCastCache();
    this.actors.clear();
    if (keep) {
      hero.heading = hero.target = ANGLE[arriving.s.dir];
      hero.fade.set(hero.model.root, 1);
      hero.model.root.visible = false;
      this.actors.set(0, hero);
      this.root.add(hero.model.root);
    }
    this.hold = this.bow = 0;
    this.tool = null;
  }
  dispose(): void {
    this.reset();
    this.lantern?.dispose();
    this.lantern = undefined;
  }
}
