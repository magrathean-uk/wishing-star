// The in-page HD walk: every visible game object in the World and UI scenes with its native size, its quad on the
// 1920 x 1080 logical screen and its score at the drawing buffer in use (src/debug/hdscore.ts). Used live by the
// backtick overlay (no raster, twice a second) and by tools/hd/walk.ts through window.__game.hd.walk (with the
// coverage raster that gives the share of the screen below the pass mark). Lifted from the hd-perf audit's walker.
import { drawPicture } from '../game/picture.ts';
import { type Mark, markOf, scoreAt, stretchOf } from './hdscore.ts';

export interface HdRec {
  scene: string;
  type: string;
  key: string;
  frame: string;
  label: string;
  kind: string;
  native: [number, number];
  drawn: [number, number];
  /** texels per logical pixel (what a 1080-line buffer at stretch 1 gives) */
  r1080: number;
  /** texels per device pixel at the buffer in use; text keeps its measured density */
  score: number;
  mark: Mark;
  ground: boolean;
  quad: [number, number][];
  /** raster cells where this is the topmost opaque thing */
  top: number;
}

export interface HdWalk {
  buffer: [number, number];
  lines: number;
  stretch: number;
  dpr: number;
  recs: HdRec[];
  /** shares of the whole screen (raster only) */
  share?: {
    covered: number;
    ground: number;
    belowPass: number;
    belowPassNoGround: number;
    amber: number;
    fail: number;
  };
}

/**
 * Texels per logical px of a frame's source: k for a frame re-pointed at a 2x HD picture (the source keeps the logical
 * size of the 1x page and the image is k times bigger), 1 otherwise.
 */
export function hdK(fr: any): number {
  const s = fr?.source;
  const iw = s?.image?.width;
  const k = iw && s.width ? iw / s.width : 1;
  return k > 1.01 ? k : 1;
}

export function hdWalk(game: any, opts: { cell?: number; raster?: boolean } = {}): HdWalk {
  const cell = opts.cell ?? 6;
  const raster = !!opts.raster;
  const W = 1920;
  const H = 1080;
  const GW = Math.ceil(W / cell);
  const GH = Math.ceil(H / cell);
  const canvas: HTMLCanvasElement = game.canvas;
  const bufW = game.renderer.width;
  const bufH = game.renderer.height;
  const dpr = window.devicePixelRatio || 1;
  const stretch = stretchOf(canvas.getBoundingClientRect().width, dpr, bufW);
  const lines = bufH;
  const bufScale = bufH / 1080;
  const w_: any = window;
  const masks: Map<string, any> = w_.__hdMasks || (w_.__hdMasks = new Map());
  const cv: HTMLCanvasElement = w_.__hdCv || (w_.__hdCv = document.createElement('canvas'));
  const c2 = cv.getContext('2d', { willReadFrequently: true })!;
  const tileAlphas: Map<string, Float32Array> = w_.__hdTiles || (w_.__hdTiles = new Map());
  function mask(fr: any) {
    const id = fr.texture.key + '|' + fr.name;
    let m = masks.get(id);
    if (m && !/^Text|canvas/i.test(fr.texture.key)) return m;
    const src = fr.source.image;
    const cw = fr.cutWidth;
    const ch = fr.cutHeight;
    const s = Math.min(1, 96 / Math.max(cw, ch));
    const mw = Math.max(1, Math.round(cw * s));
    const mh = Math.max(1, Math.round(ch * s));
    m = { w: mw, h: mh, a: null, mean: 1 };
    try {
      if (src && (src.width || src.videoWidth)) {
        cv.width = mw;
        cv.height = mh;
        c2.clearRect(0, 0, mw, mh);
        const k = hdK(fr);
        drawPicture(c2, src, fr.cutX * k, fr.cutY * k, cw * k, ch * k, 0, 0, mw, mh);
        const d = c2.getImageData(0, 0, mw, mh).data;
        const a = new Uint8Array(mw * mh);
        let sum = 0;
        for (let i = 0; i < a.length; i++) {
          a[i] = d[i * 4 + 3]!;
          sum += a[i]!;
        }
        m.a = a;
        m.mean = sum / (255 * a.length);
      }
    } catch {
      // a tainted or missing source: no mask, the bounding box counts
    }
    masks.set(id, m);
    return m;
  }
  function tileAlpha(ts: any) {
    let t = tileAlphas.get(ts.name);
    if (t) return t;
    const img = ts.image?.getSourceImage?.();
    if (!img) return null;
    const cols = ts.columns;
    const n = cols * ts.rows;
    t = new Float32Array(n);
    cv.width = img.width;
    cv.height = img.height;
    c2.clearRect(0, 0, cv.width, cv.height);
    drawPicture(c2, img, 0, 0, cv.width, cv.height, 0, 0, cv.width, cv.height);
    const d = c2.getImageData(0, 0, cv.width, cv.height).data;
    for (let k = 0; k < n; k++) {
      const x0 = (k % cols) * (ts.tileWidth + ts.tileSpacing) + ts.tileMargin;
      const y0 = Math.floor(k / cols) * (ts.tileHeight + ts.tileSpacing) + ts.tileMargin;
      let s = 0;
      let c = 0;
      for (let y = y0; y < y0 + ts.tileHeight; y += 4)
        for (let x = x0; x < x0 + ts.tileWidth; x += 4) {
          s += d[(y * cv.width + x) * 4 + 3]!;
          c++;
        }
      t[k] = s / (255 * c);
    }
    tileAlphas.set(ts.name, t);
    return t;
  }
  const owner = raster ? new Int32Array(GW * GH).fill(-1) : null;
  const recs: HdRec[] = [];
  const isGround = (o: any, key: string) => (o.depth === -1500 && /^gr_/.test(key)) || o.type === 'TilemapLayer';
  function labelOf(o: any, key: string, frame: string): string {
    if (o.depth === -1500 && /^gr_/.test(key)) return 'ground:' + key.replace(/_-?\d+_-?\d+$/, '');
    if (/^(objects|items|ui)-/.test(key)) return frame;
    if (o.type === 'Text') return 'text';
    return key;
  }
  function walkScene(sceneKey: string) {
    const sc = game.scene.getScene(sceneKey);
    if (!sc?.sys.isActive() || !sc.sys.isVisible()) return;
    const cam = sc.cameras.main;
    const zoom = cam.zoom;
    const ox = cam.width * cam.originX;
    const oy = cam.height * cam.originY;
    const sorted = (l: any[]) =>
      l
        .map((o, i) => [o, i] as [any, number])
        .sort((a, b) => (a[0].depth || 0) - (b[0].depth || 0) || a[1] - b[1])
        .map((x) => x[0]);
    function affine(o: any, root: any) {
      const M = o.getWorldTransformMatrix();
      const sfx = root.scrollFactorX ?? 1;
      const sfy = root.scrollFactorY ?? 1;
      return {
        a: zoom * M.a,
        b: zoom * M.b,
        c: zoom * M.c,
        d: zoom * M.d,
        tx: cam.x + ox + zoom * (M.tx - cam.scrollX * sfx - ox),
        ty: cam.y + oy + zoom * (M.ty - cam.scrollY * sfy - oy),
      };
    }
    function push(
      o: any,
      A: any,
      w: number,
      h: number,
      dox: number,
      doy: number,
      fr: any,
      texX: number,
      texY: number,
      nat: [number, number],
      effAlpha: number,
      kind: string,
      ts?: any,
    ) {
      const pts = [
        [-dox, -doy],
        [w - dox, -doy],
        [w - dox, h - doy],
        [-dox, h - doy],
      ].map(([x, y]) => [A.a * x! + A.c * y! + A.tx, A.b * x! + A.d * y! + A.ty] as [number, number]);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      const y0 = Math.min(...ys);
      const y1 = Math.max(...ys);
      if (x1 < 0 || y1 < 0 || x0 > W || y0 > H || !(x1 > x0) || !(y1 > y0)) return;
      const key = fr ? fr.texture.key : ts ? ts.name : '(' + o.type + ')';
      const frame = fr ? String(fr.name) : '';
      const sxs = Math.hypot(A.a, A.b);
      const sys = Math.hypot(A.c, A.d);
      const label = kind === 'tilemap' ? 'tilemap:' + key : fr ? labelOf(o, key, frame) : '(' + o.type + ')';
      // an HD sprite frame (src/game/hdAtlas.ts) sits on a logical-size source holding k times the texels
      const k = fr && kind !== 'text' && kind !== 'tilemap' ? hdK(fr) : 1;
      const r1080 = Math.min(texX, texY) * k;
      const score = kind === 'text' ? r1080 / bufScale / stretch : scoreAt(r1080, lines, label, stretch);
      const ground = isGround(o, key);
      const rec: HdRec = {
        scene: sceneKey,
        type: o.type,
        key,
        frame,
        label,
        kind,
        native: k === 1 ? nat : [nat[0] * k, nat[1] * k],
        drawn: [Math.round(w * sxs * 10) / 10, Math.round(h * sys * 10) / 10],
        r1080,
        score,
        mark: kind === 'text' || kind === 'vector' || kind === 'graphics' ? 'pass' : markOf(score, lines),
        ground,
        quad: pts.map((p) => [Math.round(p[0]), Math.round(p[1])] as [number, number]),
        top: 0,
      };
      const i = recs.length;
      recs.push(rec);
      if (!owner) return;
      // occlusion raster: normal blend, mostly opaque, and the pixel under the cell centre opaque
      const blendOk = !o.blendMode || o.blendMode === 0;
      let m: any = null;
      if (fr && kind !== 'vector' && kind !== 'tilemap') m = mask(fr);
      const tm = kind === 'tilemap' ? tileAlpha(ts) : null;
      let occ = blendOk && effAlpha >= 0.5;
      if (kind === 'vector') occ = occ && o.type === 'Rectangle' && o.isFilled && (o.fillAlpha ?? 1) * effAlpha >= 0.5;
      if (kind === 'tile') occ = occ && m && m.mean > 0.9;
      if (kind === 'graphics' || kind === 'particle') occ = false;
      if (kind === 'tilemap') occ = occ && !!tm;
      if (!occ) return;
      const det = A.a * A.d - A.b * A.c;
      if (!det) return;
      const gx0 = Math.max(0, Math.floor(x0 / cell));
      const gx1 = Math.min(GW - 1, Math.floor(x1 / cell));
      const gy0 = Math.max(0, Math.floor(y0 / cell));
      const gy1 = Math.min(GH - 1, Math.floor(y1 / cell));
      const realW = fr ? fr.realWidth : w;
      const realH = fr ? fr.realHeight : h;
      for (let gy = gy0; gy <= gy1; gy++)
        for (let gx = gx0; gx <= gx1; gx++) {
          const dx = (gx + 0.5) * cell - A.tx;
          const dy = (gy + 0.5) * cell - A.ty;
          const lx = (A.d * dx - A.c * dy) / det + dox;
          const ly = (-A.b * dx + A.a * dy) / det + doy;
          if (lx < 0 || ly < 0 || lx >= w || ly >= h) continue;
          if (tm) {
            const t = o.layer.data[Math.floor(ly / o.layer.baseTileHeight)]?.[Math.floor(lx / o.layer.baseTileWidth)];
            if (!t || t.index < 0 || !t.visible || (tm[t.index - ts.firstgid] ?? 0) < 0.9) continue;
          }
          if (m?.a && (kind === 'quad' || kind === 'text')) {
            let rx = (lx * realW) / w;
            let ry = (ly * realH) / h;
            if (o.flipX) rx = realW - rx;
            if (o.flipY) ry = realH - ry;
            const ux = rx - (fr.x || 0);
            const uy = ry - (fr.y || 0);
            if (ux < 0 || uy < 0 || ux >= fr.cutWidth || uy >= fr.cutHeight) continue;
            const mi = Math.floor((uy * m.h) / fr.cutHeight) * m.w + Math.floor((ux * m.w) / fr.cutWidth);
            if (m.a[mi] < 128) continue;
          }
          owner[gy * GW + gx] = i;
        }
    }
    function handle(o: any, root: any, alphaMul: number) {
      if (o.name === '__hd') return;
      let A: any;
      try {
        A = affine(o, root);
      } catch {
        return;
      }
      const effAlpha = (o.alpha ?? 1) * alphaMul;
      const sxs = Math.hypot(A.a, A.b) || 1e-9;
      const sys = Math.hypot(A.c, A.d) || 1e-9;
      if (o.type === 'ParticleEmitter') {
        for (const p of o.alive || []) {
          const fr = p.frame;
          if (!fr) continue;
          const px = A.a * p.x + A.c * p.y + A.tx;
          const py = A.b * p.x + A.d * p.y + A.ty;
          const s = Math.abs(p.scaleX) || 1e-9;
          const s2 = Math.abs(p.scaleY) || 1e-9;
          const w = fr.realWidth * s * sxs;
          const h = fr.realHeight * s2 * sys;
          const PA = { a: 1, b: 0, c: 0, d: 1, tx: px, ty: py };
          push(
            { type: 'Particle', blendMode: o.blendMode },
            PA,
            w,
            h,
            w / 2,
            h / 2,
            fr,
            1 / (s * sxs),
            1 / (s2 * sys),
            [fr.cutWidth, fr.cutHeight],
            effAlpha * (p.alpha ?? 1),
            'particle',
          );
        }
        return;
      }
      if (o.type === 'TilemapLayer') {
        const ts = o.tileset?.[0] ?? o.layer?.tilemapLayer?.tileset?.[0];
        const ld = o.layer;
        if (!ts || !ld) return;
        const fr = ts.image?.get ? ts.image.get() : null;
        const tw = ld.baseTileWidth ?? ts.tileWidth;
        const th = ld.baseTileHeight ?? ts.tileHeight;
        push(
          o,
          A,
          ld.width * tw,
          ld.height * th,
          0,
          0,
          fr,
          ts.tileWidth / (tw * sxs),
          ts.tileHeight / (th * sys),
          [ts.tileWidth, ts.tileHeight],
          effAlpha,
          'tilemap',
          ts,
        );
        return;
      }
      const fr = o.frame && o.texture && o.frame.cutWidth > 0 ? o.frame : null;
      const w = o.width;
      const h = o.height;
      if (!(w > 0 && h > 0)) return;
      const dox = o.displayOriginX ?? 0;
      const doy = o.displayOriginY ?? 0;
      if (!fr) {
        push(
          o,
          A,
          w,
          h,
          dox,
          doy,
          null,
          Infinity,
          Infinity,
          [0, 0],
          effAlpha,
          o.type === 'Graphics' ? 'graphics' : 'vector',
        );
        return;
      }
      if (o.type === 'TileSprite') {
        const tsx = Math.abs(o.tileScaleX ?? 1) || 1;
        const tsy = Math.abs(o.tileScaleY ?? 1) || 1;
        push(o, A, w, h, dox, doy, fr, 1 / (tsx * sxs), 1 / (tsy * sys), [fr.cutWidth, fr.cutHeight], effAlpha, 'tile');
        return;
      }
      const text = o.type === 'Text' && o.canvas;
      const natW = text ? o.canvas.width : fr.realWidth;
      const natH = text ? o.canvas.height : fr.realHeight;
      push(
        o,
        A,
        w,
        h,
        dox,
        doy,
        fr,
        natW / (w * sxs),
        natH / (h * sys),
        [fr.cutWidth, fr.cutHeight],
        effAlpha,
        text ? 'text' : 'quad',
      );
    }
    function visit(list: any[], doSort: boolean, root: any, alphaMul: number) {
      for (const o of doSort ? sorted(list) : list) {
        const r = root || o;
        let vis = o.visible !== false && (o.alpha ?? 1) > 0;
        if (!root && o.willRender) vis = o.willRender(cam);
        if (o.type === 'Container' || o.type === 'Layer') {
          if (vis) visit(o.list, o.type === 'Layer', r, alphaMul * (o.alpha ?? 1));
          continue;
        }
        if (vis) handle(o, r, alphaMul);
      }
    }
    visit(sc.sys.displayList.list, true, null, 1);
  }
  walkScene('World');
  walkScene('UI');
  const out: HdWalk = { buffer: [bufW, bufH], lines, stretch, dpr, recs };
  if (owner) {
    // UI is walked after World, so a UI cell owner already wins over the World under it
    let cov = 0;
    let gnd = 0;
    let below = 0;
    let belowNg = 0;
    let amber = 0;
    let fail = 0;
    for (let k = 0; k < owner.length; k++) {
      const oi = owner[k]!;
      if (oi < 0) continue;
      const r = recs[oi]!;
      r.top++;
      cov++;
      if (r.ground) gnd++;
      if (r.mark !== 'pass') {
        below++;
        if (!r.ground) belowNg++;
        if (r.mark === 'amber') amber++;
        else fail++;
      }
    }
    const n = owner.length;
    out.share = {
      covered: cov / n,
      ground: gnd / n,
      belowPass: below / n,
      belowPassNoGround: n - gnd > 0 ? belowNg / (n - gnd) : 0,
      amber: amber / n,
      fail: fail / n,
    };
  }
  return out;
}
