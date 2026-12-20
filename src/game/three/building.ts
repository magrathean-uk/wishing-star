import * as T from 'three';
import { canPlace, placeables } from '../../core/build.ts';
import { findTarget } from '../../core/hero.ts';
import { joinSpots, placeSpot } from '../../core/spots.ts';
import { trackedSite } from '../../core/sites.ts';
import type { Game } from '../../core/types.ts';
import type { CameraRig } from './camera.ts';
import { type Land, mix } from './land.ts';
import type { Rings } from './rings.ts';
import { modelFor } from './scenery.ts';
import { bake } from './sculpt.ts';

const GOOD = 0x56ffad;
const BAD = 0xff6156;
const GOLD = 0xffb536;

export class Building {
  readonly root = new T.Group();
  private readonly tile = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { tint: { value: new T.Color() }, size: { value: new T.Vector2() } },
      vertexShader: `
      varying vec2 local;
      void main(){
        local=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 local;
      uniform vec2 size;
      uniform vec3 tint;
      void main(){
        vec2 d=(.5-abs(local-.5))*size;
        float edge=1.-smoothstep(.024,.045,min(d.x,d.y));
        float corner=(1.-smoothstep(.23,.245,max(d.x,d.y)))*(1.-smoothstep(.066,.083,min(d.x,d.y)));
        gl_FragColor=vec4(tint*1.27+vec3(corner*.68),.22+.53*edge+.25*corner);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  private readonly preview = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({
      transparent: true,
      vertexColors: true,
      opacity: 0.66,
      depthWrite: false,
      forceSinglePass: true,
    }),
  );
  private model = '';
  constructor() {
    this.tile.renderOrder = 6;
    this.preview.renderOrder = 7;
    this.root.add(this.tile, this.preview);
  }
  private ghost(g: Game, id: string, x: number, y: number, z: number, rot: number, opacity: number): void {
    const place = g.c.items[id]?.place;
    if (!place) return;
    const key = id + (g.s.xmas ? '-winter' : '');
    if (key !== this.model) {
      const group = modelFor(id, place.w ?? 1, place.h ?? 1, 0, g.s.xmas);
      if (!group) return;
      this.preview.geometry.dispose();
      this.preview.geometry = bake(group);
      this.model = key;
    }
    this.preview.visible = true;
    this.preview.material.opacity = opacity;
    this.preview.position.set(x, y, z);
    this.preview.rotation.y = -Math.PI * 0.5 * rot;
  }
  update(g: Game, land: Land, rig: CameraRig, rings: Rings, time: number, alpha: number, reduced: boolean): void {
    const { s, rt } = g;
    this.preview.visible = this.tile.visible = false;
    if (rt.cut || rt.train) return;
    const beat = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 3.2);
    const b = rt.build;
    if (b) {
      const id = placeables(g)[b.sel],
        def = id ? g.c.items[id]!.place : null;
      const rot = def?.rot ? b.rot : 0;
      const w = (rot % 2 ? def?.h : def?.w) ?? 1,
        h = (rot % 2 ? def?.w : def?.h) ?? 1;
      const ok = id && canPlace(g, id, b.cx, b.cy, rot) === null;
      const x = b.cx + w / 2,
        z = b.cy + h / 2,
        y = land.height(x, z) + 0.082;
      this.tile.visible = true;
      this.tile.scale.set(w, 1, h);
      this.tile.position.set(x, y, z);
      this.tile.material.uniforms.tint!.value.setHex(ok ? GOOD : BAD);
      this.tile.material.uniforms.size!.value.set(w, h);
      if (id) this.ghost(g, id, x, y + 0.036 + 0.058 * beat, z, rot, ok ? 0.78 : 0.52);
      this.preview.material.color.setHex(ok ? 0xeeffff : 0xff9586);
      return;
    }
    if (rt.mode !== 'play') return;
    const target = findTarget(g);
    const site = trackedSite(g);
    if (site) {
      const x = site.at.x + 0.5,
        z = site.at.y + 0.5;
      const ready = target.site === site && target.hint !== 'needs';
      if (rig.inView(x, z, 0))
        rings.add(x, land.height(x, z) + 0.085, z, 1.13, ready ? GOOD : GOLD, ready ? 0.9 : 0.54 + beat * 0.18, 0.08);
    }
    for (const sp of joinSpots(g)) {
      if (!sp.showRing) continue;
      let { x, y: z } = sp;
      const npc = sp.k && rt.npcs.find((n) => n.k === sp.k);
      if (npc) {
        x = mix(npc.px, npc.x, alpha);
        z = mix(npc.py, npc.y, alpha);
      }
      if (!rig.inView(x, z, 0)) continue;
      const inside = Math.hypot(s.x - x, s.y - z) <= sp.r;
      const dim =
        inside &&
        ((target.hint !== 'play' && target.hint !== 'claw' && target.hint !== 'minecart') ||
          (sp.k ? target.k !== sp.k : target.obj !== land.area.objects[sp.obj]));
      rings.add(
        x,
        land.height(x, z) + 0.092,
        z,
        sp.r,
        GOLD,
        dim ? 0.32 : inside ? 1 : (sp.wanted ? 0.69 : 0.5) + 0.23 * beat,
        inside ? 0.15 : 0,
      );
    }
    const p = placeSpot(g);
    if (!p || p.area !== s.area) return;
    const x = p.x + p.w * 0.5,
      z = p.y + p.h * 0.5,
      y = land.height(x, z) + 0.094;
    if (!rig.inView(x, z, y)) return;
    rings.add(x, y, z, Math.max(p.w, p.h) * 0.5 + 0.45, GOLD, 0.7 + 0.3 * beat, 0.05);
    this.preview.material.color.setHex(0xffefaa);
    this.ghost(g, p.item, x, y, z, 0, 0.35 + beat * 0.17);
  }
  dispose(): void {
    this.preview.geometry.dispose();
    this.preview.material.dispose();
    this.tile.geometry.dispose();
    this.tile.material.dispose();
    this.root.clear();
  }
}
