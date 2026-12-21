// The garden is a proper lawn. Ground coordinates interpolate the old game
// space. The grass blades and distant tree line live outside its collision area.
import * as T from 'three';
import { hash2 } from '../../../core/cond.ts';
import { noise } from '../land.ts';
import { Sculpture, vary } from '../sculpt.ts';
import { Field } from './field.ts';
import { Horizon } from '../horizon.ts';

const flower = ['flower_yellow', 'flower_white', 'flower_pink', 'flower_blue', 'fern'];

interface Route {
  distance: (x: number, z: number, lap: number) => number;
  open: T.IUniform<number>;
  half: number;
}

// Keep the original grid under the whole play area and three extra
// metres for the edges, shadows and fence. The grass out in the mist
// uses every fourth row. Both parts share vertices along the boundary.
export function lawnAxis(length: number, density: number, centre: number, min = -Infinity, max = Infinity) {
  const steps = Math.ceil(length * density);
  const gap = length / steps;
  const result: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const value = Math.fround(i * gap - length / 2);
    const world = value + centre;
    if (i % 4 === 0 || i === steps || (world >= min - 3 && world <= max + 3)) result.push(value);
  }
  return result;
}

export abstract class Garden extends Field {
  protected lawn(
    w: number,
    d: number,
    x = 0,
    z = 0,
    way: 'lane' | 'field' | 'mud' | 'stone' = 'field',
    route?: Route,
    // All the enclosed gardens fit this rectangle. The two running
    // tracks specify their own extents in world coordinates.
    bounds: readonly [number, number, number, number] = [-13, -10, 13, 10],
  ) {
    // In a chase view the entire course used to render, including the
    // completely fogged portions far beyond the next stretch of track.
    if (this.adventure && this.scene.fog instanceof T.Fog) {
      this.lens.far = this.scene.fog.far + 1;
      this.lens.updateProjectionMatrix();
    }
    if (this.adventure && this.scene.fog && !this.night) {
      const horizon = this.own(new Horizon());
      horizon.update(true, this.scene.fog.color, 0.07, way === 'lane' ? 0.32 : 0);
      this.scene.add(horizon.mesh);
    }
    const density = this.small && !route ? 2 : 3.1;
    const area = this.small ? bounds : undefined;
    const cols = lawnAxis(w, density, x, area?.[0], area?.[2]),
      rows = lawnAxis(d, density, z, area?.[1], area?.[3]);
    const geo = this.own(new T.PlaneGeometry(w, d, cols.length - 1, rows.length - 1));
    const p = geo.getAttribute('position');
    const colors: number[] = [];
    const routeWidths = route ? new Float32Array(2 * p.count) : null;
    // The lower camera can see beyond the old edges. Stretch just the
    // outermost ring beyond the mist without tessellating a second field.
    const extend = (v: number, size: number) =>
      this.adventure && Math.abs(v) >= size * 0.5 - 0.02 ? v + 60 * Math.sign(v) : v;
    for (let i = 0; i < p.count; i++) {
      p.setX(i, extend(cols[i % cols.length]!, w));
      p.setZ(i, extend(rows[Math.floor(i / cols.length)]!, d));
      const u = p.getX(i) + x,
        v = p.getZ(i) + z;
      if (route && routeWidths) {
        routeWidths[2 * i] = route.distance(u, v, 0);
        routeWidths[2 * i + 1] = route.distance(u, v, 2);
      }
      const under = noise(u * 0.27, v * 0.27, 692);
      const luma = 0.685 + under * 0.49 + 0.19 * noise(u * 2, v * 2, 687);
      p.setY(i, -0.009 + Math.sin(v * 3.89 - u * 0.7) * 0.003 + 0.004 * under);
      colors.push(luma * (0.964 + under * 0.12), luma, luma * (1.238 - 0.25 * under));
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    if (routeWidths) geo.setAttribute('track', new T.BufferAttribute(routeWidths, 2));
    geo.computeVertexNormals();
    const mat = this.own(new T.MeshStandardMaterial({ map: this.textures.field, vertexColors: true, roughness: 0.95 }));
    const frost = this.winter;
    mat.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec2 lawn;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n lawn=(modelMatrix*vec4(position,1.)).xz;',
        );
      s.fragmentShader =
        'varying vec2 lawn;\n' +
        s.fragmentShader.replace(
          '#include <map_fragment>',
          `
        vec2 u=lawn*.232;
        vec2 v=mat2(.796,.605,-.605,.796)*lawn*.436+vec2(.108,.58);
        vec2 q1=(1.-abs(2.*fract(.5*u)-1.))*.492+.004;
        vec2 q2=(1.-abs(2.*fract(.5*v)-1.))*.492+.004;
        vec2 offset=${frost ? 'vec2(.5,.5)' : 'vec2(0.)'};
        vec3 leaf=textureGrad(map,offset+q1,.492*dFdx(u),.492*dFdy(u)).rgb;
        vec3 small=textureGrad(map,offset+q2,.492*dFdx(v),.492*dFdy(v)).rgb;
        vec3 field=mix(leaf,small,.363)*${frost ? 'vec3(.92,.968,.996)' : 'vec3(.822,.971,1.06)'};
        vec3 grit=textureGrad(map,vec2(.5,0.)+q1,.492*dFdx(u),.492*dFdy(u)).rgb;
        float lane=abs(lawn.y)+.157*sin(lawn.x*1.1)+.38*grit.r-.12;
        diffuseColor.rgb*=${way === 'field' ? 'field' : way === 'stone' ? 'textureGrad(map,vec2(0.,.5)+q1,.492*dFdx(u),.492*dFdy(u)).rgb' : way === 'mud' ? 'grit*.82' : 'mix(grit,field,smoothstep(.99,1.65,lane))'};
      `,
        );
      if (route) {
        s.uniforms.lap3 = route.open;
        s.vertexShader =
          'attribute vec2 track; varying vec2 gap;\n' +
          s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n gap=track;');
        s.fragmentShader =
          'varying vec2 gap;uniform float lap3;\n' +
          s.fragmentShader.replace(
            'diffuseColor.rgb*=field;',
            `
          float distanceToLine=mix(gap.x,gap.y,lap3);
          float edge=distanceToLine-.218*(grit.r-.21)-.062*(small.g-.16);
          float verge=smoothstep(${route.half - 0.113},${route.half + 0.129},edge);
          vec3 dirt=grit*vec3(1.037,.946,.859);
          dirt*=1.-.228*smoothstep(.964,1.423,distanceToLine);
          dirt+=vec3(.23,.162,.09)*(1.-smoothstep(.014,.056,abs(distanceToLine-1.323)));
          diffuseColor.rgb*=mix(dirt,field,verge);
        `,
          );
      }
    };
    mat.customProgramCacheKey = () => way + frost + (route ? 'course' + route.half : '');
    const mesh = new T.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);
    return mesh;
  }
  protected border(x: number, z: number, length: number, seed = 1, rotate = false) {
    const count = Math.ceil(length * 0.82);
    for (let i = 0; i < count; i++) {
      const t = (i / count - 0.5) * length;
      const u = hash2(i, seed, 21);
      const depth = hash2(i, seed, 7) * 0.47 - 0.23;
      const obj = i % 7 === 0 ? 'bush' : flower[Math.floor(u * flower.length)]!;
      const a = this.prop(
        this.winter && i % 2 ? 'fern' : obj,
        x + (rotate ? depth : t),
        z + (rotate ? t : depth),
        0.521 + u * 0.48,
        i * 1.71,
        -0.05,
        i % 2,
      );
      a.castShadow = false;
    }
  }
  protected skyLine(mid: number, z: number, width: number, forest = true) {
    const hills = new Sculpture();
    for (let i = 0; i < Math.ceil(width / 2) + 2; i++) {
      const x = mid - width / 2 + i * 2;
      const r = hash2(i, 80, 721);
      hills.orb(vary(this.winter ? 0xa7bad5 : 0x6b928a, i, 5), x, -1, z - 6.7 - r * 2.8, 4.91, 3.2 + 2.6 * r, 4.24);
    }
    this.add(hills).castShadow = false;
    if (!forest) return;
    for (let i = 0; i < Math.ceil(width / 1.96); i++) {
      const x = mid - width / 2 + i * 1.96;
      const r = hash2(i, 38, 71);
      const far = this.prop(
        i % 3 ? 'pine' : 'birch',
        x,
        z - 5 * r,
        0.646 + 0.919 * hash2(i, 3, 615),
        i * 1.58,
        -0.25,
        i % 2,
      );
      far.castShadow = false;
    }
  }
  /** A line of close wooden pales. The tilt and stain vary from plank to plank. */
  private readonly fences = new Map<string, T.BufferGeometry>();
  protected gardenFence(x: number, z: number, width: number, angle = 0, painted = false) {
    const key = width + '/' + painted;
    const existing = this.fences.get(key);
    if (existing) return this.attach(existing, x, 0, z, 1, angle);
    const m = new Sculpture();
    m.constrained = this.small;
    const panel = Math.floor(width / 0.371);
    const gap = width / panel;
    const colour = painted ? 0xefe4ce : 0x9b6342;
    for (let i = 0; i <= panel; i++) {
      const dx = -width / 2 + i * gap;
      const u = hash2(i, 73, 94);
      if (i % 6 === 0) {
        m.soft(vary(colour, i, 65, 0.066), dx, 0.515, 0, 0.17, 1.032, 0.17);
        m.box(colour, dx, 1.049, 0, 0.202, 0.074, 0.202);
        m.orb(painted ? 0xf2cb8a : 0xad7950, dx, 1.109, 0, 0.079);
      } else {
        const h = 0.735 + u * 0.153;
        const c = vary(colour, i, 12, 0.098);
        m.soft(c, dx, h * 0.484, 0.027, 0.223, h, 0.096).rotation.z = (u - 0.5) * 0.048;
        m.orb(c, dx, h * 0.92, 0.027, 0.11, 0.12, 0.046);
        for (const y of [0.265, 0.62]) m.orb(0x65533e, dx, y, 0.076, 0.014, 0.014, 0.009);
      }
    }
    for (const y of [0.265, 0.62]) m.box(colour, 0, y, -0.043, width, 0.095, 0.07);
    const mesh = this.add(m, x, 0, z, 1, angle, -1);
    this.fences.set(key, mesh.geometry);
    return mesh;
  }
  protected pennants(x: number, z: number, span: number, height: number, drop: number, post = true, angle = 0) {
    const m = new Sculpture();
    m.constrained = this.small;
    const n = Math.ceil(span / 0.469);
    const at = (t: number): [number, number, number] => [(t - 0.5) * span, height - 4 * t * (1 - t) * drop, 0];
    const colours = [0xc73b36, 0xf1b64c, 0x268982, 0xede5cc, 0x5874a1];
    for (let i = 0; i < n; i++) {
      const a = at(i / n),
        b = at((i + 1) / n);
      m.between(0x56392a, a, b, 0.013);
      const c = colours[i % colours.length]!;
      const g = new T.ConeGeometry(0.19, 0.34, 3).rotateZ(Math.PI).rotateY(Math.PI / 6);
      const tab = new T.Mesh(g, new T.MeshStandardMaterial({ color: c }));
      tab.scale.z = 0.249;
      tab.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.173, 0);
      tab.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
      tab.rotation.x = 0.19 + 0.24 * Math.sin(i * 5.01);
      m.add(tab);
      m.orb(i % 3 ? 0xffe0a4 : 0xffb95c, a[0], a[1] - 0.027, 0.038, 0.038, 0.061, 0.038, true);
    }
    if (post)
      for (const s of [-1, 1]) {
        m.post(0x87593d, (s * span) / 2, height * 0.5, 0, 0.054, height + 0.15);
        m.orb(0xebc56e, (s * span) / 2, height + 0.091, 0, 0.092);
      }
    return this.add(m, x, 0, z, 1, angle);
  }
}
