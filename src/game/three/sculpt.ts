// Static models arrive as small sculpted parts. Flatten the transforms once
// and preserve paint, normals and the lights in the windows in a single draw.
import * as T from 'three';
import type { SceneQuality } from './quality.ts';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { hash2 } from '../../core/cond.ts';
import { SAME, VEILS } from './veil.ts';

const BLACK = new T.Color(0);
// UV zero is paint. Negative U selects timber (-1) or granite (-2).
export function bake(root: T.Object3D, surface = 0): T.BufferGeometry {
  root.updateWorldMatrix(true, true);
  const parts: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial | T.MeshBasicMaterial>[] = [];
  let vertices = 0,
    elements = 0;
  root.traverseVisible((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    const geom = obj.geometry;
    const pos = geom.getAttribute('position');
    if (!pos?.count) return;
    if (!geom.hasAttribute('normal')) geom.computeVertexNormals();
    vertices += pos.count;
    elements += geom.index?.count ?? pos.count;
    parts.push(obj);
  });
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const colour = new Float32Array(vertices * 3);
  const glow = new Float32Array(vertices * 3);
  const uv = new Float32Array(vertices * 2);
  const index = vertices <= 65535 ? new Uint16Array(elements) : new Uint32Array(elements);
  const v = new T.Vector3(),
    nm = new T.Matrix3();
  let start = 0,
    next = 0;
  for (const part of parts) {
    const geom = part.geometry;
    const p = geom.getAttribute('position'),
      n = geom.getAttribute('normal');
    const mat = part.material;
    if ((mat.name === 'flora-solid' || mat.name === 'house_matte') && geom.hasAttribute('uv'))
      uv.set(geom.getAttribute('uv').array, start * 2);
    const c = mat.vertexColors ? geom.getAttribute('color') : undefined;
    const paint = mat.color;
    const emission = mat instanceof T.MeshStandardMaterial ? mat.emissive : paint;
    const light = mat instanceof T.MeshStandardMaterial ? mat.emissiveIntensity : 1;
    nm.getNormalMatrix(part.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      const j = (start + i) * 3;
      if (surface || mat.name === 'quarried-granite') uv[(start + i) * 2] = surface || -2;
      v.fromBufferAttribute(p, i).applyMatrix4(part.matrixWorld).toArray(position, j);
      v.fromBufferAttribute(n, i).applyNormalMatrix(nm).toArray(normal, j);
      colour[j] = paint.r * (c ? c.getX(i) : 1);
      colour[j + 1] = paint.g * (c ? c.getY(i) : 1);
      colour[j + 2] = paint.b * (c ? c.getZ(i) : 1);
      if (mat instanceof T.MeshBasicMaterial) {
        glow[j] = colour[j]!;
        glow[j + 1] = colour[j + 1]!;
        glow[j + 2] = colour[j + 2]!;
      } else {
        glow[j] = emission.r * light;
        glow[j + 1] = emission.g * light;
        glow[j + 2] = emission.b * light;
      }
    }
    const count = geom.index?.count ?? p.count;
    const flip = part.matrixWorld.determinant() < 0;
    for (let i = 0; i < count; i++) {
      const k = flip ? i + 2 - 2 * (i % 3) : i;
      index[next++] = start + (geom.index ? geom.index.getX(k) : k);
    }
    start += p.count;
  }
  const merged = new T.BufferGeometry();
  merged.setAttribute('position', new T.BufferAttribute(position, 3));
  merged.setAttribute('normal', new T.BufferAttribute(normal, 3));
  merged.setAttribute('color', new T.BufferAttribute(colour, 3));
  merged.setAttribute('glow', new T.BufferAttribute(glow, 3));
  merged.setAttribute('uv', new T.BufferAttribute(uv, 2));
  merged.setIndex(new T.BufferAttribute(index, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/** Keep objects she is using solid in her sightline. Negative V opts out
 * of the cutaway for scenery. Mark before uploading to the GPU.
 * A leaf card keeps its place in the picture of the leaves, below zero. */
export function heldProp(geometry: T.BufferGeometry): T.BufferGeometry {
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getX(i) > 0 ? -Math.max(Math.abs(uv.getY(i)), 1e-4) : -1);
  return geometry;
}

// Flat paint ignores UV seams. Share matching corners once, before a
// template is scaled, tinted or repeated. Keep the original face order
// and preserve hard edges and every bit of the normals, including -0.
export function paintedTemplate(source: T.BufferGeometry): T.BufferGeometry {
  const position = source.getAttribute('position').array,
    normal = source.getAttribute('normal').array;
  if (source.index || !(position instanceof Float32Array && normal instanceof Float32Array)) return source;
  const p = new Uint32Array(position.buffer, position.byteOffset, position.length),
    n = new Uint32Array(normal.buffer, normal.byteOffset, normal.length);
  const points: number[] = [],
    normals: number[] = [],
    corners: number[] = [];
  const seen = new Map<string, number>();
  for (let j = 0; j < p.length; j += 3) {
    const key = [p[j], p[j + 1], p[j + 2], n[j], n[j + 1], n[j + 2]].join('/');
    let index = seen.get(key);
    if (index === undefined) {
      index = points.length / 3;
      seen.set(key, index);
      points.push(position[j]!, position[j + 1]!, position[j + 2]!);
      normals.push(normal[j]!, normal[j + 1]!, normal[j + 2]!);
    }
    corners.push(index);
  }
  source.dispose();
  return new T.BufferGeometry()
    .setAttribute('position', new T.Float32BufferAttribute(points, 3))
    .setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    .setIndex(corners);
}

// Reuse simple forms while assembling the small, static props of the world.
// No source primitive is ever uploaded to the GPU.
const rounded = paintedTemplate(new RoundedBoxGeometry(1, 1, 1, 1, 0.18));
const box = new T.BoxGeometry(),
  ball = paintedTemplate(new T.IcosahedronGeometry(1, 1));
const rod = new T.CylinderGeometry(1, 1, 1, 10);
const taper = new T.CylinderGeometry(0.76, 1, 1, 9);
const point = new T.ConeGeometry(1, 1, 8);
const torus = new T.TorusGeometry(1, 0.1, 6, 16);
// Smooth the tiny spherical nail heads, bulbs and pebbles using their
// radial normals. The twenty faces can then share just twelve points.
const bead = new T.IcosahedronGeometry(1, 0);
bead.setAttribute('normal', bead.getAttribute('position'));
const smallForms = new Map<T.BufferGeometry, T.BufferGeometry>([
  [ball, paintedTemplate(bead)],
  [rod, new T.CylinderGeometry(1, 1, 1, 6)],
  [taper, new T.CylinderGeometry(0.76, 1, 1, 6)],
  [torus, new T.TorusGeometry(1, 0.1, 3, 9)],
]);
const paint = new Map<number, T.MeshStandardMaterial>();
const lamps = new Map<number, T.MeshStandardMaterial>();
function colour(hex: number, glow = false): T.MeshStandardMaterial {
  const store = glow ? lamps : paint;
  let m = store.get(hex);
  if (!m) {
    m = new T.MeshStandardMaterial({ color: hex, emissive: glow ? hex : BLACK });
    store.set(hex, m);
  }
  return m;
}

export class Sculpture extends T.Group {
  constrained = false;
  private form(
    geo: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    shine = false,
  ) {
    const part = new T.Mesh(this.constrained ? (smallForms.get(geo) ?? geo) : geo, colour(c, shine));
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    this.add(part);
    return part;
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, shine = false) {
    return this.form(box, c, x, y, z, w, h, d, shine);
  }
  soft(c: number, x: number, y: number, z: number, w: number, h: number, d: number, shine = false) {
    return this.form(rounded, c, x, y, z, w, h, d, shine);
  }
  curve(c: number, x: number, y: number, z: number, profile: number[], segments = 14, shine = false) {
    const points: T.Vector2[] = [];
    for (let i = 0; i < profile.length; i += 2) points.push(new T.Vector2(profile[i]!, profile[i + 1]!));
    return this.form(new T.LatheGeometry(points, segments), c, x, y, z, 1, 1, 1, shine);
  }
  arch(c: number, x: number, y: number, z: number, w: number, h: number, d: number, shine = false) {
    const top = Math.min(w / 2, h);
    const r = new T.Shape();
    r.moveTo(-w / 2, 0);
    r.lineTo(w / 2, 0);
    r.lineTo(w / 2, h - top);
    r.absellipse(0, h - top, w / 2, top, 0, Math.PI, false, 0);
    r.lineTo(-w / 2, 0);
    r.closePath();
    const geo = new T.ExtrudeGeometry(r, { depth: d, bevelEnabled: false, curveSegments: 8 });
    // Centre the extrusion itself so turning a lid does not also shift it.
    geo.translate(0, 0, -d / 2);
    return this.form(geo, c, x, y, z, 1, 1, 1, shine);
  }
  orb(c: number, x: number, y: number, z: number, r: number, h = r, d = r, shine = false) {
    return this.form(ball, c, x, y, z, r, h, d, shine);
  }
  post(c: number, x: number, y: number, z: number, r: number, h: number, slim = false) {
    return this.form(slim ? taper : rod, c, x, y, z, r, h, r);
  }
  point(c: number, x: number, y: number, z: number, r: number, h: number) {
    return this.form(point, c, x, y, z, r, h, r);
  }
  ring(c: number, x: number, y: number, z: number, r: number) {
    return this.form(torus, c, x, y, z, r, r, r);
  }
  between(c: number, a: [number, number, number], b: [number, number, number], r: number, square = false) {
    const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const part = this.form(
      square ? box : rod,
      c,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      v.length(),
      r,
    );
    part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
    return part;
  }
}

/** Repeatable finish, independent of the game's random stream. */
export function vary(hex: number, x: number, z: number, k = 0.18): number {
  return new T.Color(hex).multiplyScalar(1 - k + hash2(x, z, 515) * k * 2).getHex();
}

const wind = `
varying vec2 sprig;
uniform float gameTime;
uniform float breeze;
mat2 sailTurn(){
  float a=-(gameTime*.584+.11*sin(gameTime*.86))*breeze;
  float s=sin(a), c=cos(a);
  return mat2(c,s,-s,c);
}
`;
const bending = `
  sprig=uv;
  if(uv.x < -3.5){
    vec2 hub=vec2(0.,uv.y);
    transformed.xy=sailTurn()*(transformed.xy-hub)+hub;
    sprig=vec2(0.);
  }
  // A positive V beyond the texture identifies the tips of solid dune grass.
  if(uv.x>0. || (uv.x==0. && uv.y>1.)){
    vec3 centre=position;
    #ifdef USE_INSTANCING
      centre+=instanceMatrix[3].xyz;
    #endif
    float leafV=abs(uv.y);
    float stem=leafV>1. ? leafV-1. : leafV<0.48 ? 1.0-leafV/0.47 : 1.0-(leafV-0.494)*2.;
    float beat=sin(gameTime*2.39+centre.x*1.21+centre.z*0.716)*0.65
             + sin(gameTime*3.17+centre.x*0.91-centre.z*2.05)*0.35;
    transformed.xz+=vec2(0.051,0.022)*beat*stem*stem*breeze;
  }
`;
const leafMask = `
  vec3 branch=vec3(1.);
  if(sprig.x>0.){
    vec4 leaf=texture2D(canopy,vec2(sprig.x,abs(sprig.y)));
    if(leaf.a<0.56)discard;
    branch=leaf.rgb;
  }
`;
const leafColour = `
  if(sprig.x>0.){
    if(abs(sprig.y)<0.48){
      // Keep the palette of the plant while retaining the fine veins
      // and varied highlights of the individual oak and fir sprays.
      float value=dot(branch,vec3(0.26,0.62,0.12));
      diffuseColor.rgb*=0.46+clamp(value*7.7,0.,3.4);
    } else diffuseColor.rgb*=branch;
  }
`;
/** A plain finish that still cuts the leaves out of their cards, for a model on the little stand in the menus. */
export function leafPaint(material: T.MeshStandardMaterial, canopy: T.Texture): T.MeshStandardMaterial {
  material.side = T.DoubleSide;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.canopy = { value: canopy };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 sprig;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nsprig=uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 sprig;\nuniform sampler2D canopy;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + leafMask + leafColour);
  };
  return material;
}
export class ScenicPaint {
  readonly material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, side: T.DoubleSide });
  readonly solid = this.material.clone();
  readonly foliage = this.material.clone();
  readonly fringe = this.material.clone();
  /** Writes only the depth of a ghost, so that its near side alone is blended and not every wall inside it. */
  readonly shell = this.material.clone();
  readonly glow = { value: 0.62 };
  readonly time = { value: 0 };
  readonly breeze = { value: 1 };
  readonly focus = { value: new T.Vector4() };
  readonly companions = { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0)) };
  readonly companionCount = { value: 0 };
  readonly openingDepth = { value: -2.35 };
  /** The house next to the follow camera: its X and Z, and in W how far it has faded, or -1 without a house. */
  readonly hiddenHouse = { value: new T.Vector4(0, 0, 0, -1) };
  /** In the follow view a thing is whole or a ghost, and no hole is cut into it. See veil.ts. */
  readonly whole = { value: false };
  /** X, Z and opacity of the ghosts. */
  readonly veils = { value: Array.from({ length: VEILS }, () => new T.Vector4(0, 0, 1, 0)) };
  readonly veilCount = { value: 0 };
  /** How much is left of the thing that stands here. */
  opacityAt(x: number, z: number): number {
    let opacity = 1;
    for (let i = 0; i < this.veilCount.value; i++) {
      const v = this.veils.value[i]!;
      if (Math.hypot(v.x - x, v.y - z) < SAME) opacity = Math.min(opacity, v.z);
    }
    return opacity;
  }

  // In camera space more negative Z is farther away. Anything beyond
  // every cutaway can skip all the ellipse tests, especially tree crowns.
  setCompanions(count: number) {
    this.companionCount.value = count;
    let depth = Math.min(-2.35, this.focus.value.z + 0.15);
    for (let i = 0; i < count; i++) depth = Math.min(depth, this.companions.value[i]!.z + 0.42);
    this.openingDepth.value = depth;
  }

  readonly depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
  // Only compact scenery uses these planes. Three enables the GLSL
  // extension in the program prefix. Each mesh scopes the GL state to
  // its own draw so character, shadow and reflection passes stay intact.
  planes?: { near: number; far: number };
  useClipPlanes(gl: WebGLRenderingContext | WebGL2RenderingContext) {
    const ext = gl.getExtension('WEBGL_clip_cull_distance');
    if (!ext) return;
    this.planes = { near: ext.CLIP_DISTANCE0_WEBGL, far: ext.CLIP_DISTANCE1_WEBGL };
    for (const surface of [this.solid, this.foliage, this.fringe, this.shell]) {
      Object.assign(surface, { extensions: { clipCullDistance: true } });
      surface.defines = { ...surface.defines, SCENIC_CLIP: 1 };
    }
  }
  readonly wet = { value: 0 };
  readonly constrained: boolean;
  readonly quality?: SceneQuality;
  constructor(canopy: T.Texture, details: T.Texture, hedge: T.Texture, constrained = false, quality?: SceneQuality) {
    this.quality = quality;
    this.constrained = constrained;
    const m = this.material;
    if (quality?.fine) m.defines = { ...m.defines, SCENIC_FINE: 1 };
    for (const surface of [this.solid, this.foliage, this.fringe, this.shell])
      surface.defines = { ...surface.defines, ...m.defines };
    // Draw the instanced landscape in the opaque pass. Only a small
    // second draw at the edge of each sightline needs alpha blending.
    // Moving props are single meshes that can blend in their own draw.
    m.transparent = true;
    m.forceSinglePass = true;
    const grow = (shader: T.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.canopy = { value: canopy };
      shader.uniforms.gameTime = this.time;
      shader.uniforms.breeze = this.breeze;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + wind)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + bending);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        '#include <common>\nvarying vec2 sprig;\nuniform sampler2D canopy;',
      );
    };
    this.depth.onBeforeCompile = (shader) => {
      grow(shader);
      shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', leafMask);
    };
    m.shadowSide = T.FrontSide;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.warmth = this.glow;
      grow(shader);
      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nif (uv.x < -3.5) objectNormal.xy=sailTurn()*objectNormal.xy;',
      );
      shader.uniforms.focus = this.focus;
      shader.uniforms.friends = this.companions;
      shader.uniforms.friendCount = this.companionCount;
      shader.uniforms.openingDepth = this.openingDepth;
      shader.uniforms.hiddenHouse = this.hiddenHouse;
      shader.uniforms.whole = this.whole;
      shader.uniforms.veils = this.veils;
      shader.uniforms.veilCount = this.veilCount;
      shader.uniforms.details = { value: details };
      shader.uniforms.undergrowth = { value: hedge };
      shader.uniforms.wetStone = this.wet;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `
        #include <common>
        uniform vec4 focus;
        uniform vec4 hiddenHouse;
        varying float vanish;
        uniform bool whole;
        uniform vec4 veils[${VEILS}];
        uniform int veilCount;
        varying float veil;
        #ifndef USE_INSTANCING
          // Parts of one mesh that go together, such as a post of a bridge
          // with its cap: the place they stand on, and 1 in Y. See bridges.ts.
          attribute vec3 anchor;
        #endif
        #if defined(USE_CLIP_DISTANCE) && defined(SCENIC_CLIP)
          uniform float openingDepth;
        #endif
        attribute vec3 glow;
        varying vec3 windowLight;
        varying vec3 timber;
      `,
        )
        .replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        windowLight=glow;
        timber=position;
      `,
        )
        .replace(
          '#include <project_vertex>',
          `
        #include <project_vertex>
        // Below 0 this is no single thing, and the ordinary openings apply.
        veil=-1.;
        #ifdef USE_INSTANCING
          vec2 spot=instanceMatrix[3].xz;
          if(focus.w>0. && whole) veil=1.;
        #else
          vec2 spot=(modelMatrix*vec4(anchor.x,0.,anchor.z,1.)).xz;
          if(focus.w>0. && anchor.y>.5) veil=1.;
        #endif
        if(veil>0.) for(int i=0;i<${VEILS};i++){
          if(i>=veilCount) break;
          if(distance(spot,veils[i].xy)<${SAME}) veil=min(veil,veils[i].z);
        }
        #if defined(USE_CLIP_DISTANCE) && defined(SCENIC_CLIP)
          // Drop the part of a branch between the eye and the opening
          // before sampling leaves. Leave a margin at the two boundaries
          // for the original per-pixel tests and their texture gradients.
          bool cut=veil<0. && !isOrthographic && focus.w>0. && focus.z<-.5 && sprig.y>=0.;
          gl_ClipDistance[0]=cut ? max(-2.35,focus.z+1.1)-mvPosition.z+.08 : 1.;
          #ifdef SCENIC_FRINGE
            gl_ClipDistance[1]=veil<0. ? mvPosition.z-openingDepth+.08 : 1.;
          #endif
        #endif
        // The follow camera is inside this house. Every wall, frame and
        // roof of it goes together. Mirrors and photographs keep it.
        // Below 0 the ordinary cut near the lens applies. This house has none.
        vanish=-1.;
        #ifdef USE_INSTANCING
          if(focus.w>0. && hiddenHouse.w>=0. && distance(instanceMatrix[3].xz,hiddenHouse.xy)<.01){
            vanish=hiddenHouse.w;
            if(vanish>=1.) gl_Position=vec4(0.,0.,2.,1.);
          }
        #endif
        // A ghost leaves the solid draw at once and blends after everything.
        #ifdef SCENIC_FRINGE
          if(veil>=1. || veil==0.) gl_Position=vec4(0.,0.,2.,1.);
        #else
          if(veil>=0. && veil<1.) gl_Position=vec4(0.,0.,2.,1.);
        #endif
      `,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `
        #include <common>
        uniform float warmth;
        uniform vec4 focus;
        uniform vec4 friends[4];
        uniform int friendCount;
        uniform float openingDepth;
        uniform sampler2D details;
        uniform sampler2D undergrowth;
        uniform float wetStone;
        uniform float gameTime;
        varying vec3 windowLight;
        varying vec3 timber;
        varying float vanish;
        varying float veil;
        vec3 rockFace(vec2 raw){
          vec2 st=1.-abs(2.*fract(raw*0.5)-1.);
          return textureGrad(details,st*.485+vec2(.0075,.5075),dFdx(raw)*.485,dFdy(raw)*.485).rgb;
        }
        float grain(vec3 p) {
          p=fract(p*0.1031);
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z);
        }
      `,
        )
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        if(vanish>0. && vanish>fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
        ${leafMask}
        // Open a narrow sightline when the hero walks under
        // a tree or round the back of a shop, retaining the shadow.
        // Negative V marks the small articulated prop the player is using.
        if(veil<0. && focus.w>0. && sprig.y>=0. && -vViewPosition.z>openingDepth){
          vec3 fragment=-vViewPosition;
          // At a wall the boom cannot shrink past the visible hero.
          // Cut away the near side, keeping its full shadow on the path.
          if(vanish<0. && !isOrthographic && fragment.z>-2.35 && fragment.z-focus.z>1.1 && focus.z<-.5) discard;
          // Project this pixel onto each target plane. Perspective clip W
          // is -view Z. Orthographic rays keep their XY at every depth.
          vec2 origin=isOrthographic ? fragment.xy : vec2(0.);
          vec2 ray=isOrthographic ? vec2(0.) : -gl_FragCoord.w*fragment.xy;
          vec2 off=(origin+ray*focus.z-focus.xy)*vec2(1.46,0.84);
          float passage = sprig.x>0. ? 1.08 : 1.0;
          float d2=fragment.z-focus.z>0.15 ? dot(off,off)/pow2(focus.w*passage) : 4.;
          #pragma unroll_loop_start
          for ( int i = 0; i < 4; i ++ ) {
            if(friendCount>UNROLLED_LOOP_INDEX && fragment.z-friends[ i ].z>.42){
              vec4 q=friends[ i ];
              vec2 offset=(origin+ray*q.z-q.xy)*vec2(1.11,.79);
              d2=min(d2,dot(offset,offset)/pow2(q.w));
            }
          }
          #pragma unroll_loop_end
          #ifdef SCENIC_SOLID
            if(d2<pow2(1.29)) discard;
          #else
            #ifdef SCENIC_FRINGE
              if(d2>=pow2(1.29)) discard;
            #endif
            if(d2<pow2(0.70)) discard;
            diffuseColor.a*=smoothstep(0.70,1.29,sqrt(d2));
          #endif
        }
        #ifdef SCENIC_FRINGE
          else if(veil<0.) { discard; }
          else {
            // The ghost is one piece, and thinnest right over the hero.
            vec3 at=-vViewPosition;
            vec2 sight=isOrthographic ? at.xy : at.xy*(focus.z/min(at.z,-.001));
            float clear=length((sight-focus.xy)*vec2(1.46,.84))/focus.w;
            diffuseColor.a*=veil*mix(.4,1.,smoothstep(.6,1.4,clear));
          }
        #endif
        #ifdef SCENIC_FOLIAGE
          // Ordinary trees and meadows have no lit windows or wet stone.
          // Their bark and crowns already have baked variation. Keep the
          // same colour atlas and wind, including in the shadow pass.
          diffuseColor.rgb *= mix(.78,1.,smoothstep(0.,.42,timber.y));
          if(sprig.x < -2.5){
            vec2 uvLeaf=vec2(timber.x-timber.z*.65,timber.y+timber.z*.33)*.94;
            vec3 leaf=texture2D(undergrowth,1.-abs(2.*fract(.5*uvLeaf)-1.)).rgb;
            diffuseColor.rgb*=.29+min(dot(leaf,vec3(.24,.71,.05))*10.84,3.55);
          }
        #else
        // Worn surface grain. The coordinates live on the model so the finish
        // stays put when the camera or the object moves.
        float fleck = grain(floor(timber*72.0));
        float lightness=0.95+fleck*0.10;
        float streak = sin(timber.y*125.0+sin(timber.x*4.0+timber.z)*2.5);
        lightness += 0.023*streak;
        diffuseColor.rgb *= lightness * mix(0.78,1.0,smoothstep(0.,0.42,timber.y));
        float relief=0.;
        #ifdef SCENIC_FINE
          vec2 rise=vec2(0.);
        #endif
        if(sprig.x < -2.5) {
          // Two oblique projections keep the leaves sharp where a rounded
          // branch turns away from the sun. Keep the plant's seasonal tint.
          vec2 p=timber.xz*.87+timber.y*vec2(.3,.73);
          vec2 q=vec2(timber.x-timber.z*.65,timber.y+timber.z*.33)*.94;
          vec3 bed=texture2D(undergrowth,1.-abs(2.*fract(.5*p)-1.)).rgb;
          vec3 face=texture2D(undergrowth,1.-abs(2.*fract(.5*q)-1.)).rgb;
          vec3 leaf=mix(bed,face,smoothstep(.17,.81,abs(normalize(cross(dFdx(timber),dFdy(timber))).z)));
          relief=dot(leaf,vec3(.24,.71,.05));
          diffuseColor.rgb*=.29+min(relief*10.84,3.55);
        } else if(sprig.x<0.){
          bool stone=sprig.x < -1.5;
          vec3 ink;
          if(stone){
            // Blend three planes on steep cliffs. A single projection streaks
            // the granite grain across faces which turn parallel to it.
            vec3 n=cross(dFdx(timber),dFdy(timber));
            vec3 weights=abs(n)*inversesqrt(max(dot(n,n),1e-20));
            weights*=weights;
            weights*=weights;
            weights/=max(.00001, dot(weights,vec3(1.)));
            vec3 p=timber*.82;
            ink=weights.y*rockFace(p.xz+p.y*.074)
                +weights.z*rockFace(p.xy+vec2(.13,.41)+p.z*.091)
                +weights.x*rockFace(p.zy+vec2(.65,.34)+p.x*.062);
          } else {
            vec2 raw=vec2(timber.x*0.31+timber.y*0.24,timber.z*0.31+timber.y*0.46);
            vec2 swatch=1.-abs(2.*fract(raw*0.5)-1.);
            vec2 pointUV=swatch*0.485+vec2(0.5075,0.0075);
            ink=textureGrad(details,pointUV,dFdx(raw)*0.487,dFdy(raw)*0.487).rgb;
            #ifdef SCENIC_FINE
              // The height one pixel along, looked up for this very pixel.
              // The built-in derivative is one value for a block of four,
              // which a lamp close by turns into a pattern of dashes.
              vec2 dx=dFdx(raw),dy=dFdy(raw);
              const vec3 tone=vec3(0.33,0.49,0.18);
              vec2 px=(1.-abs(2.*fract((raw+dx)*0.5)-1.))*0.485+vec2(0.5075,0.0075);
              vec2 py=(1.-abs(2.*fract((raw+dy)*0.5)-1.))*0.485+vec2(0.5075,0.0075);
              float level=dot(ink,tone);
              rise=vec2(dot(textureGrad(details,px,dx*0.487,dy*0.487).rgb,tone)-level,
                        dot(textureGrad(details,py,dx*0.487,dy*0.487).rgb,tone)-level);
            #endif
          }
          relief=dot(ink,vec3(0.33,0.49,0.18));
          float factor=stone?0.21+relief*4.61:0.39+relief*2.97;
          diffuseColor.rgb *= mix(vec3(factor),ink*4.5,stone?0.33:0.085);
          diffuseColor.rgb *= vec3(1.-0.39*wetStone,1.-0.22*wetStone,1.-0.14*wetStone);
        }
        #endif
        ${leafColour}
      `,
        )
        .replace(
          '#include <normal_fragment_begin>',
          `
        #include <normal_fragment_begin>
        if(sprig.x>0.)normal*=faceDirection;
        #ifndef SCENIC_FOLIAGE
        if(sprig.x<0.) {
          vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);
          vec3 u=cross(b,normal),v=cross(normal,a);
          float det=dot(a,u);
          vec2 change=vec2(dFdx(relief),dFdy(relief));
          #ifdef SCENIC_FINE
            if(sprig.x>-1.5) change=rise;
          #endif
          // A grain line is a step of a few texels. Unlimited it stands up
          // like a wall and flashes in the light of a lamp that only grazes.
          vec3 tilt=0.023*(change.x*u+change.y*v)/max(abs(det),1e-9)*sign(det);
          normal=normalize(normal-tilt/(1.+length(tilt)*2.5));
        }
        #endif
        #ifdef SCENIC_FRINGE
          // A dark post before dark planks needs an outline to read as one
          // piece, not as a lantern and a ring of rope that hang in the air.
          if(veil>=0. && sprig.x<=0.){
            float rim=1.-abs(dot(normal,normalize(vViewPosition)));
            rim*=rim;
            diffuseColor.a=min(max(.8,veil),diffuseColor.a*(1.+1.9*rim));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.86,.74),(.34*rim+.07)*min(1.,1.6*(1.-veil)));
          }
        #endif
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        #ifndef SCENIC_FOLIAGE
        if(sprig.x<0. && sprig.x>-2.5)roughnessFactor=mix(0.79,0.3+0.14*relief,wetStone);
        #endif
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        #ifndef SCENIC_FOLIAGE
        totalEmissiveRadiance += windowLight * warmth * (1.0+0.038*sin(gameTime*3.5+timber.x*3.0));
        #endif
      `,
        );
    };
    this.solid.onBeforeCompile = this.foliage.onBeforeCompile = m.onBeforeCompile;
    this.foliage.shadowSide = T.FrontSide;
    this.foliage.defines = { ...this.foliage.defines, SCENIC_SOLID: 1, SCENIC_FOLIAGE: 1 };
    this.solid.shadowSide = T.FrontSide;
    this.solid.defines = { ...this.solid.defines, SCENIC_SOLID: 1 };
    for (const blended of [this.fringe, this.shell]) {
      blended.onBeforeCompile = m.onBeforeCompile;
      blended.defines = { ...blended.defines, SCENIC_FRINGE: 1 };
      blended.transparent = true;
      blended.forceSinglePass = true;
    }
    this.shell.colorWrite = false;
  }
  dispose(): void {
    this.solid.dispose();
    this.foliage.dispose();
    this.fringe.dispose();
    this.shell.dispose();
    this.material.dispose();
    this.depth.dispose();
  }
}
