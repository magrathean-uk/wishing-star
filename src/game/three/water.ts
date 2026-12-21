import * as T from 'three';
import type { Framing } from './camera.ts';
import type { Scenery } from './scenery.ts';
import { type Land, WATER, clamp } from './land.ts';

// A distance field lets the foam follow the actual shoreline instead of a
// repeating pattern. Bridge cells are water too, right through the span.
function shoreline(land: Land): T.DataTexture {
  const sub = 3;
  const w = land.area.w * sub,
    h = land.area.h * sub;
  const field = new Float32Array(w * h);
  const data = new Uint8Array(w * h * 2);
  for (let z = 0; z < h; z++)
    for (let x = 0; x < w; x++) {
      const i = z * w + x;
      const px = (x + 0.5) / sub,
        pz = (z + 0.5) / sub;
      const t = land.tile(px, pz);
      const water = 'wWqub'.includes(t);
      field[i] = water ? 100 : 0;
      data[i * 2 + 1] = t === 'W' ? 255 : t === 'q' ? 0 : 92;
    }
  for (let z = 0; z < h; z++)
    for (let x = 0; x < w; x++) {
      const i = z * w + x;
      let d = field[i]!;
      if (x > 0) d = Math.min(d, field[i - 1]! + 1);
      if (z > 0) d = Math.min(d, field[i - w]! + 1);
      if (z > 0 && x > 0) d = Math.min(d, field[i - w - 1]! + Math.SQRT2);
      if (z > 0 && x < w - 1) d = Math.min(d, field[i - w + 1]! + Math.SQRT2);
      field[i] = d;
    }
  for (let z = h - 1; z >= 0; z--)
    for (let x = w - 1; x >= 0; x--) {
      const i = z * w + x;
      let d = field[i]!;
      if (x < w - 1) d = Math.min(d, field[i + 1]! + 1);
      if (z < h - 1) d = Math.min(d, field[i + w]! + 1);
      if (z < h - 1 && x > 0) d = Math.min(d, field[i + w - 1]! + Math.SQRT2);
      if (z < h - 1 && x < w - 1) d = Math.min(d, field[i + w + 1]! + Math.SQRT2);
      field[i] = d;
      data[i * 2] = Math.round(255 * clamp(d / (sub * 4)));
    }
  const map = new T.DataTexture(data, w, h, T.RGFormat);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const waves = `
  uniform sampler2D depthField;
  uniform sampler2D bedRock;
  uniform vec2 mapSize;
  uniform sampler2D mirrorMap;
  uniform float mirrorStrength;
  uniform float moon;
  uniform float swell;
  uniform float rainfall;
  varying vec4 mirrorCoord;
  varying vec3 surfacePos;
  uniform vec2 plunge;
  float wHash(vec2 p) {
    vec3 p3=fract(p.xyx*0.1031);
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float tidal(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(wHash(i),wHash(i+vec2(1,0)),f.x),mix(wHash(i+vec2(0,1)),wHash(i+1.),f.x),f.y);
  }
  float rings(vec2 p,float time) {
    vec2 cell=floor(p);
    float h=wHash(cell);
    float t=fract(h+time*(0.81+0.5*h));
    float r=length(fract(p)-0.5+vec2(h-0.5,wHash(cell+1.)-0.5)*0.38);
    float a=1.-smoothstep(0.004,0.023,abs(r-0.25*t));
    return a*smoothstep(0.01,0.11,t)*(1.-t)*smoothstep(0.18,0.65,h);
  }
  float ripples(vec2 v,float rate) {
    vec2 a=v*vec2(2.3,7.2);
    vec2 b=v*vec2(6.9,17.8);
    float f=tidal(a+vec2(0.72,-1.41)*rate);
    float g=tidal(b+vec2(-1.16,-0.24)*rate+f*1.6);
    return f*0.57+g*0.36+0.07*sin(v.y*62.0+v.x*18.0+g*8.0-rate*4.0);
  }
`;

// Keep both auxiliary views fresh, even at 30 Hz or after a missed frame.
// Prioritise shadows near the camera unless a reflection is already overdue.
export function shadowDue(age: number, reflected = false, constrained = false): boolean {
  if (constrained) return !reflected && age >= 0.077;
  return age >= (reflected ? 0.09 : 0.031);
}
export function reflectionDue(age: number, quality: number, updatingShadows: boolean, constrained = false): boolean {
  if (constrained) return age < 0 || age >= (updatingShadows ? 0.157 : 0.11);
  return age < 0 || age >= (quality > 1 ? 0.031 : updatingShadows ? 0.09 : 0.064);
}

// Store the centre of the water grid first. Drawing a shorter range then
// preserves the same vertices and diagonals at the shore as the camera moves.
const SIDE = 128,
  CELL = 68 / SIDE;
function waterGrid() {
  const grid = new T.PlaneGeometry(CELL * SIDE, CELL * SIDE, SIDE, SIDE);
  const index = grid.index!.array;
  const strip = new Uint16Array(index.length);
  let next = 0;
  const tile = (x: number, z: number) => {
    const start = (z * SIDE + x) * 6;
    for (let j = 0; j < 6; j++) strip[next++] = index[start + j]!;
  };
  for (let r = 1; r <= SIDE / 2; r++) {
    const lo = SIDE / 2 - r,
      hi = SIDE / 2 + r - 1;
    for (let i = lo; i <= hi; i++) {
      tile(i, lo);
      tile(i, hi);
    }
    for (let i = lo + 1; i < hi; i++) {
      tile(lo, i);
      tile(hi, i);
    }
  }
  index.set(strip);
  return grid;
}

export class Water {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>;
  private readonly coast: T.DataTexture;
  private readonly mirror = new T.OrthographicCamera();
  private readonly eye = new T.Vector3();
  private readonly transform = { value: new T.Matrix4() };
  private readonly target = new T.WebGLRenderTarget(640, 360, { depthBuffer: true });
  private readonly clock = { value: 0 };
  private readonly dark = { value: 0 };
  private readonly strength = { value: 0 };
  private readonly land: Land;
  readonly roads: {
    streetFilm: { value: T.Texture };
    streetMirror: { value: T.Matrix4 };
    rainStrength: { value: number };
    streetTime: { value: number };
    showers: { value: number };
  };
  private last = -1;
  private mirrorReady = false;
  private readonly scenery?: Pick<Scenery, 'reveal'>;
  private readonly constrained: boolean;
  constructor(
    land: Land,
    rainfall: { value: number },
    wilds: T.Texture,
    scenery?: Pick<Scenery, 'reveal'>,
    constrained = false,
  ) {
    this.scenery = scenery;
    this.constrained = constrained;
    if (constrained) this.target.setSize(384, 216);
    this.land = land;
    this.roads = {
      streetFilm: { value: this.target.texture },
      streetMirror: this.transform,
      rainStrength: this.strength,
      streetTime: this.clock,
      showers: rainfall,
    };
    this.coast = shoreline(land);
    const geometry = land.area.indoor ? new T.PlaneGeometry(land.area.w, land.area.h, 32, 24) : waterGrid();
    geometry.rotateX(-Math.PI / 2);
    const mat = new T.MeshStandardMaterial({ roughness: 0.27, metalness: 0.08 });
    this.mesh = new T.Mesh(geometry, mat);
    this.mesh.name = 'River';
    this.mesh.renderOrder = 1; // Let opaque ground reject hidden water fragments first.
    this.mesh.receiveShadow = true;
    this.mesh.position.y = WATER;
    const fall = land.area.objects.find((o) => o.type === 'waterfall');
    const plunge = fall ? new T.Vector2(fall.x + 2, fall.y + 2.74) : new T.Vector2(-100, -100);
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        reflectionMatrix: this.transform,
        plunge: { value: plunge },
        rainfall,
        depthField: { value: this.coast },
        bedRock: { value: wilds },
        mapSize: { value: new T.Vector2(land.area.w, land.area.h) },
        mirrorMap: { value: this.target.texture },
        mirrorStrength: this.strength,
        moon: this.dark,
        swell: this.clock,
      });
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `
        #include <common>
        uniform mat4 reflectionMatrix;
        uniform float swell;
        varying vec4 mirrorCoord;
        varying vec3 surfacePos;
      `,
        )
        .replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        surfacePos=(modelMatrix*vec4(position,1.)).xyz;
        transformed.y+=0.012*sin(surfacePos.x*2.8+surfacePos.z*4.1-swell*2.0)
                   +0.007*cos(surfacePos.x*6.9-surfacePos.z*2.0+swell*1.3);
        mirrorCoord=reflectionMatrix*vec4(surfacePos,1.);
      `,
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\n' + waves)
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 uvRiver=surfacePos.xz;
        vec2 field=texture2D(depthField,uvRiver/mapSize).rg;
        float shore=field.r*4.;
        float sea=smoothstep(0.5,0.94,field.g);
        float tRiver=swell*(0.48+0.9*field.g);
        float flow=ripples(uvRiver,tRiver);
        float shift=tidal(uvRiver*vec2(3.0,5.5)+vec2(-swell*0.29,swell*0.23));
        float depth=smoothstep(0.,3.0,shore+shift*0.65-0.17);
        vec3 shallows=mix(vec3(0.044,0.213,0.191),vec3(0.052,0.33,0.34),sea);
        vec3 deeper=mix(vec3(0.008,0.064,0.104),vec3(0.016,0.113,0.209),sea);
        vec3 river=mix(shallows,deeper,depth);
        // Sunlight reaches the pebbles close to the bank. Refraction
        // follows the two waves that also drive the reflection above.
        vec2 bedPoint=uvRiver*.318+.069*vec2(flow,shift);
        vec2 bedUV=.505+.49*(1.-abs(2.*fract(.5*bedPoint)-1.));
        vec3 pebbles=texture2D(bedRock,bedUV).rgb;
        float sun=1.-moon*.81;
        float shoal=1.-smoothstep(.11,1.875,shore+.413*(shift-.5));
        float ripple=1.-smoothstep(.017,.086,abs(flow+shift*.413-.708));
        vec3 filtered=pebbles*vec3(.395,.646,.637)+vec3(.017,.093,.085);
        river=mix(river,filtered,shoal*sun*(.48-.25*rainfall));
        river+=vec3(.077,.117,.124)*shoal*sun*ripple*(1.-rainfall);
        river=mix(river,river*vec3(0.73,0.61,0.76)+vec3(0.008,0.015,0.023),rainfall);
        float drops=0.;
        if(rainfall>0.)drops=rainfall*(rings(uvRiver*1.93,swell*1.41)+rings(uvRiver*3.1+12.,swell*1.58));
        float lace=ripples(uvRiver*2.28+shift*0.21,tRiver*1.83);
        float eddy=(flow-0.5)*0.32+(shift-0.5)*0.21;
        float wash=shore+eddy+0.071*sin(swell*2.2+uvRiver.x*2.4);
        float foam=(1.-smoothstep(0.1,0.44,wash+0.32*(lace-0.5)))*(0.12+0.53*lace);
        foam+=smoothstep(0.63,0.85,lace)*0.26*(1.-depth);
        float rim=1.-smoothstep(0.002,0.061,abs(wash-0.37));
        foam+=rim*0.52*smoothstep(0.42,0.77,shift);
        foam+=smoothstep(0.71,0.91,flow)*0.49*smoothstep(0.1,0.93,field.g);
        vec2 spray = uvRiver-plunge;
        if(abs(spray.x)<3.4 && spray.y>-.9 && spray.y<7.2){
          vec2 a = vec2(spray.x, max(-1.,spray.y));
          a.x*=1.-.059*max(0.,a.y);
          a.x+=.087*sin(a.y*4.23-swell*2.9)+.153*(shift-.5);
          float mask=smoothstep(-.91,-.22,spray.y)*(1.-smoothstep(.94,2.21,abs(a.x)));
          float falloff=exp(-.78*max(0.,a.y));
          a.y=3.*sqrt(max(.15,a.y+1.37))-swell*1.93;
          float streaks=tidal(a*vec2(3.75,1.82)+shift*1.28);
          float fine=tidal(9.3*a+vec2(shift,lace)*2.41);
          float layer=streaks*.58+fine*.42;
          float froth=smoothstep(.69,.87,layer+falloff*.744+(flow-.5)*.36);
          float curl=pow(max(0.,cos(11.*a.y+streaks*5.9+fine*1.4)),4.)*.197;
          foam+=mask*(froth*.81+falloff*.31+curl)*(1.-smoothstep(3.01,7.2,spray.y));
          foam=clamp(foam,0.,1.);
        }
        vec2 slope=vec2(flow-0.5,shift-0.5)+vec2(lace-0.5,drops)*0.43;
        float glint=pow(smoothstep(0.65,0.95,flow+0.26*(lace-0.5)),4.0)+drops*0.079;
        vec2 reflected=mirrorCoord.xy/mirrorCoord.w*0.5+0.5+slope*vec2(0.029,0.064);
        vec3 reflectedScene=texture2D(mirrorMap,reflected).rgb;
        diffuseColor.rgb=mix(river*(0.83+flow*0.57),vec3(0.59,0.84,0.88),min(1.,foam));
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x*0.42,0.0,slope.y*0.35));
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=glint*vec3(1.0,0.91,0.76)*(1.0-moon*0.73);
        totalEmissiveRadiance+=reflectedScene*mirrorStrength*(1.0-foam*0.73);
      `,
        );
    };
  }
  update(frame: Framing, time: number, darkness: number): void {
    const { x, y, z, width, yaw, pitch } = frame;
    const area = this.land.area;
    if (frame.distance !== undefined && !area.indoor) {
      const size = 26,
        snap = 8 * CELL;
      this.mesh.visible =
        x < size || z < size || area.w - x < size || area.h - z < size || this.land.nearWater(x, z, size, size);
      this.mesh.position.set(Math.round(x / snap) * snap, WATER, Math.round(z / snap) * snap);
      // The indices grow from the centre outwards. On a tablet use
      // 96 cells across the same reach as the full grid.
      const cells = this.constrained ? 48 : this.scenery ? 96 : SIDE;
      const scale = SIDE / cells;
      this.mesh.scale.set(scale, 1, scale);
      this.mesh.geometry.setDrawRange(0, 6 * cells * cells);
    } else if (area.indoor) {
      this.mesh.position.set(area.w * 0.5, WATER, area.h * 0.5);
      this.mesh.visible = this.land.nearWater(x, z, width * 0.72, width * 0.58);
    } else {
      // Project the screen down to the water plane. At a low angle the
      // far edge can be well beyond the same rectangle at ground level.
      const a = (yaw * Math.PI) / 180,
        b = (pitch * Math.PI) / 180;
      const sin = Math.sin(a),
        cos = Math.cos(a);
      const drop = (y - WATER) / Math.tan(b);
      const u = x - sin * drop,
        v = z - cos * drop;
      const depth = (width * 9) / 32 / Math.sin(b);
      const dx = (Math.abs(cos) * width) / 2 + Math.abs(sin) * depth + 1;
      const dz = (Math.abs(sin) * width) / 2 + Math.abs(cos) * depth + 1;
      this.mesh.visible = u < dx || v < dz || area.w - u < dx || area.h - v < dz || this.land.nearWater(u, v, dx, dz);
      // Snap by whole cells so a pan never changes the wave triangulation.
      const snap = 8 * CELL;
      const cx = Math.round(u / snap) * snap,
        cz = Math.round(v / snap) * snap;
      this.mesh.position.set(cx, WATER, cz);
      const radius = Math.max(dx + Math.abs(u - cx), dz + Math.abs(v - cz));
      const cells = 2 * Math.ceil(radius / CELL);
      const scale = Math.max(1, cells / SIDE);
      this.mesh.scale.set(scale, 1, scale);
      this.mesh.geometry.setDrawRange(0, 6 * Math.min(cells, SIDE) ** 2);
    }
    this.dark.value = darkness;
    this.clock.value = time;
  }

  // Mirror the eye and its up vector across the water plane. An orthographic
  // projection keeps the shoreline aligned at every zoom. Only above-water
  // objects are drawn in this pass, with the terrain and water excluded.
  reflect(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.OrthographicCamera | T.PerspectiveCamera,
    exclude: T.Object3D[],
    quality: number,
    force = false,
    updatingShadows = false,
  ): boolean {
    const river = this.mesh.visible;
    if (!(camera instanceof T.OrthographicCamera) || (!river && this.roads.showers.value <= 0.01) || quality === 0) {
      this.strength.value = 0;
      return false;
    }
    const mirror = this.mirror;
    if (
      this.mirrorReady &&
      !force &&
      !reflectionDue(this.clock.value - this.last, quality, updatingShadows, this.constrained)
    )
      return false;
    this.last = this.clock.value;
    mirror.copy(camera);
    mirror.layers.disable(1);
    mirror.position.y = WATER * 2 - camera.position.y;
    camera.getWorldDirection(this.eye);
    this.eye.y *= -1;
    this.eye.add(mirror.position);
    mirror.up.set(0, -1, 0);
    mirror.lookAt(this.eye);
    mirror.updateMatrixWorld();
    this.transform.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    const flags = exclude.map((o) => o.visible);
    const background = scene.background;
    const old = renderer.getRenderTarget(),
      update = renderer.shadowMap.autoUpdate;
    this.mesh.visible = false;
    renderer.shadowMap.autoUpdate = false;
    for (const o of exclude) o.visible = false;
    try {
      scene.background = sky;
      renderer.setRenderTarget(this.target);
      // The reflected view includes different trees. Select its own instances
      // before Three uploads the matrices. The main camera reselects afterwards.
      this.scenery?.reveal(mirror);
      renderer.render(scene, mirror);
    } finally {
      scene.background = background;
      for (let i = 0; i < exclude.length; i++) exclude[i]!.visible = flags[i]!;
      renderer.setRenderTarget(old);
      renderer.shadowMap.autoUpdate = update;
      this.mesh.visible = river;
    }
    this.mirrorReady = true;
    this.strength.value = 0.39 - this.dark.value * 0.12;
    return true;
  }
  dispose(): void {
    this.coast.dispose();
    this.target.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
const sky = new T.Color(0x405978);
