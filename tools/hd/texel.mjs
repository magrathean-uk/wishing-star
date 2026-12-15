// Static texel table for every draw path the World and UI scenes use: native pixels per world unit (or per logical
// pixel in the UI) at the largest drawn size. Lifted from the hd-perf audit (texel-static/texel.mjs, 28 Nov 2026) with
// the PSNR detail factor left out (the eye check found it raised 6 false alarms in 12). It reads the source constants
// it is built on and throws when one moves, so a changed zoom or scale cannot pass silently. Used by tools/hd/score.ts.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parseSync } from 'vite';

// Index complete syntax nodes so comments and partial expressions cannot satisfy a check.
export function cottagePaths(read) {
  const cache = new Map();
  const normal = (text) =>
    text
      .replace(/\s+|;$/g, '')
      .replaceAll('"', "'")
      .replace(/,([)}\]])/g, '$1');
  function check(file, expression) {
    if (!cache.has(file)) {
      const text = read(file);
      const { program, errors, comments } = parseSync(file, text);
      if (errors.length) throw new Error('Cannot parse ' + file);
      let clean = text;
      for (const { start, end } of comments.toReversed()) {
        clean = clean.slice(0, start) + ' '.repeat(end - start) + clean.slice(end);
      }
      const nodes = new Map();
      function visit(node) {
        if (!node || typeof node !== 'object') return;
        if (['VariableDeclaration', 'CallExpression', 'Property', 'ObjectExpression'].includes(node.type)) {
          nodes.set(normal(clean.slice(node.start, node.end)), node.start);
        }
        for (const child of Object.values(node)) visit(child);
      }
      visit(program);
      cache.set(file, { text, nodes });
    }
    const { text, nodes } = cache.get(file);
    const offset = nodes.get(normal(expression));
    if (offset === undefined) throw new Error('Cottage drawing path changed in ' + file + ': ' + expression);
    return file + ':' + text.slice(0, offset).split('\n').length;
  }
  const things = 'src/game/world/things.ts';
  const kit = 'src/game/ui/kit.ts';
  check(things, 'const T = 64');
  check(things, 'const scale = detailed ? ART_SCALE / 2 : f.frame ? ART_SCALE : 1');
  check(things, 'img.setScale(scale)');
  check(kit, 'fitSize(img, size)');
  check(kit, 'const m = Math.max(img.width,img.height) || size');
  check(kit, 'img.setScale(size/m)');
  check(things, 'setIcon(this.scene,img,name,size)');
  check(things, 'const HOUSE3_WINDOW = {x:2.1,w:1.2}');
  const wall = check(things, 'wall(t.face,t.x,WALL_Y-0.02,34,-869)');
  const pictures = check(things, 'wall(p.id,p.x,p.y,p.s*96,-870)');
  const frame = check(
    'src/data/objects.ts',
    "use('cottage_frame','frame',1,1,false,{flat:true,art:'photo_frame',name:'picture frame'})",
  );
  const rows = [{ name: 'photo_frame', size: 64, code: frame }];
  for (const name of ['face_spider_jockey', 'face_creeper_king', 'treasure_crown']) {
    check(things, "face:'" + name + "'");
    rows.push({ name, size: 34, code: wall });
  }
  for (const [name, x, y] of [
    ['painting_star', 7.85, 0.5],
    ['painting_sea', 8.6, 0.4],
  ]) {
    check(things, `{id:'${name}',x:${x},y:${y},s:0.42}`);
    rows.push({ name, size: 0.42 * 96, code: pictures });
  }
  return { rows, window: check(things, 'img.setScale((HOUSE3_WINDOW.w*T)/(img.width||90))') };
}

export async function texelRows(R) {
  const A = R + '/public/assets';
  const require = createRequire(R + '/package.json');
  const sharp = require('sharp');
  sharp.concurrency(2);
  // ---- camera and tiers (checked against the source below)
  const ZOOM = 1.25; // World.ts const ZOOM
  const CLOSE = 1.5; // STAGE_ZOOM, and ZOOM + the largest pulse (0.25)
  const ART_SCALE = 1 / 1.5;

  const src = {};
  const cottage = cottagePaths((file) => fs.readFileSync(path.join(R, file), 'utf8'));
  function lineOf(rel, needle) {
    src[rel] ??= fs.readFileSync(path.join(R, rel), 'utf8').split('\n');
    const i = src[rel].findIndex((l) => l.includes(needle));
    if (i < 0) throw new Error('source changed: ' + rel + ' has no ' + needle);
    return rel + ':' + (i + 1);
  }
  function constOf(rel, re) {
    src[rel] ??= fs.readFileSync(path.join(R, rel), 'utf8').split('\n');
    for (const l of src[rel]) {
      const m = re.exec(l);
      if (m) return Number(m[1]);
    }
    throw new Error('source changed: ' + rel + ' ' + re);
  }
  // sanity: the numbers this table is built on
  const zoomSrc = constOf('src/game/scenes/World.ts', /^const ZOOM = ([\d.]+);/);
  const stageSrc = constOf('src/game/scenes/World.ts', /^const STAGE_ZOOM = ([\d.]+);/);
  if (zoomSrc !== ZOOM || stageSrc !== CLOSE) throw new Error('zoom changed: ' + zoomSrc + ' ' + stageSrc);
  const TRAIN_SCALE = constOf('src/game/world/railway.ts', /const TRAIN_SCALE = ([\d.]+)/);
  const L = {
    zoom: lineOf('src/game/scenes/World.ts', 'const ZOOM = '),
    stage: lineOf('src/game/scenes/World.ts', 'const STAGE_ZOOM = '),
    pulse: lineOf('src/game/scenes/World.ts', 'this.pulse(0.25'),
    artScale: lineOf('src/game/world/things.ts', 'const ART_SCALE = 1 / 1.5'),
    make: lineOf('src/game/world/things.ts', 'const scale = detailed ? ART_SCALE / 2'),
    treeVar: lineOf('src/game/world/things.ts', 'const k = 0.85 + 0.3 * placeHash'),
    stoneVar: lineOf('src/game/world/things.ts', 'const k = 0.9 + 0.16 * placeHash'),
    ground: lineOf('src/game/world/ground.ts', '.image(cx * CHUNK, cy * CHUNK, key)'),
    water: lineOf('src/game/world/waterSurface.ts', 'const map = scene.make.tilemap'),
    veg: lineOf('src/game/world/vegetation.ts', '.setDisplaySize(width, height)'),
    vegSize: lineOf('src/game/world/vegetation.ts', 'const size = 0.82 + placeHash'),
    building: lineOf('src/game/world/buildingArt.ts', 'PAINTED_BUILDINGS'),
    crown: lineOf('src/game/world/things.ts', 'const crown = ' + '\x60crown-'),
    puppet: lineOf('src/game/puppet.ts', 'this.baseScale = (this.tall * 64) / def.px'),
    fuse: lineOf('src/game/scenes/World.ts', 'spr.setScale(spr.scaleX * (1 + k * 0.18)'),
    portraitZoom: lineOf('src/game/portraitFit.ts', 'return Math.min(4.2, 520 / (tall * 64)'),
    portraitUse: lineOf('src/game/scenes/UI.ts', 'p.zoom = portraitZoom(tall'),
    backdrop: lineOf('src/game/scenes/World.ts', '.setDisplaySize(1280, 720).setPosition(0, 0)'),
    drops: lineOf('src/game/world/things.ts', '.setScale(36 / size)'),
    board: lineOf('src/game/scenes/World.ts', 'img.setScale(46 / size)'),
    tool: lineOf('src/game/scenes/World.ts', '.setScale(58 / size)'),
    bow: lineOf('src/game/scenes/World.ts', '.setScale(54 / size)'),
    axe: lineOf('src/game/scenes/World.ts', 'let scale = 64 / Math.max(this.tool.width, this.tool.height)'),
    axeReach: lineOf('src/game/scenes/World.ts', 'const maxLength = baseLength * 1.45'),
    castle: lineOf('src/game/scenes/World.ts', 'const px = [0, 34, 48, 58][c.stage]!'),
    gloss: lineOf('src/game/world/gloss.ts', 'const SIZE = 120'),
    jetty: lineOf('src/game/world/railway.ts', 'p.setDisplaySize(3 * T + 10, T + 14)'),
    train: lineOf('src/game/world/railway.ts', 'const scale = ART_SCALE * TRAIN_SCALE'),
    badge: lineOf('src/game/world/railway.ts', '.setScale(0.2)'),
    rail: lineOf('src/game/world/railway.ts', 'img.setDisplaySize(T + 1, T + 1)'),
    boards: lineOf('src/game/world/things.ts', '.setDisplaySize(T, T)'),
    window3: cottage.window,
    icon: lineOf('src/game/ui/kit.ts', 'export function icon('),
    journal: lineOf('src/game/ui/menus/journal.ts', "this.bigPic = this.add(icon(ui, 'stick', 1640, 470, 240))"),
    questFace: lineOf('src/game/scenes/UI.ts', 'parts.push(icon(this, ' + '\x60face_'),
    codeTex: lineOf('src/game/world/fx.ts', 'generatedGraphics(scene, key, w, h, draw, density)'),
  };

  // ---- art indexes
  const atlasIndex = JSON.parse(fs.readFileSync(A + '/atlas/index.json', 'utf8'));
  const pages = {};
  for (const f of fs.readdirSync(A + '/atlas')) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    pages[f.slice(0, -5)] = JSON.parse(fs.readFileSync(A + '/atlas/' + f, 'utf8'));
  }
  // the 2x sprite set (public/assets/hd, src/game/hdAtlas.ts): a listed frame whose cut size matches its 1x frame is
  // drawn from k times the texels on buffers of minLines or more (and never below the loader's floor of 1800)
  const hdFile = A + '/hd/index.json';
  const hdIndex = fs.existsSync(hdFile) ? JSON.parse(fs.readFileSync(hdFile, 'utf8')) : null;
  const hdImages = new Map();
  if (hdIndex) {
    const images = Object.values(hdIndex.pages).flat();
    await Promise.all(
      images.map(async (image) => {
        try {
          const size = await sharp(A + '/hd/' + image.img).metadata();
          hdImages.set(image.img, size.width === image.w * hdIndex.k && size.height === image.h * hdIndex.k);
        } catch {
          hdImages.set(image.img, false);
        }
      }),
    );
  }
  const HD_FLOOR = 1800;
  // the loader's never-list, word for word (hdNever in src/game/hdAtlas.ts; also tools/art/packHd.ts), held together by
  // tests/hd-atlas.test.ts
  const hdNever = (n) =>
    n.startsWith('rail_') || n.startsWith('train_') || (n.startsWith('wind_grass') && !/^wind_grass_0[789]$/.test(n));
  function hdK(page, name, rect) {
    if (!hdIndex || !page || !name || hdNever(name)) return 0;
    for (const im of hdIndex.pages?.[page] ?? []) {
      const q = im.frames?.[name];
      if (q && hdImages.get(im.img) && (!rect || (q[2] === rect.w && q[3] === rect.h))) return hdIndex.k;
    }
    return 0;
  }
  const hdLines = hdIndex ? Math.max(HD_FLOOR, hdIndex.minLines) : Infinity;
  const objPages = atlasIndex.objects;
  const where = {}; // world view: objects pages first (objWhere), then any page
  for (const p of [...atlasIndex.items, ...atlasIndex.objects, ...atlasIndex.ui])
    for (const n of Object.keys(pages[p].frames))
      if (!objPages.includes(p) || !(n in atlasIndex.frames.items)) where[n] ??= p;
  const objWhere = {};
  for (const p of objPages) for (const n of Object.keys(pages[p].frames)) objWhere[n] ??= p;
  // 256 px item icons, one file each (tools/art/icons.ts): the game draws them for icons over 120 px
  const icons2 = fs.existsSync(A + '/icons/index.json')
    ? JSON.parse(fs.readFileSync(A + '/icons/index.json', 'utf8'))
    : null;
  let denseItems = null;
  const denseItemIndex = A + '/icons/dense/index.json';
  if (icons2 && fs.existsSync(denseItemIndex)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(denseItemIndex, 'utf8'));
      const expected = [...icons2.names].sort();
      const names = Array.isArray(manifest.names) ? [...manifest.names].sort() : [];
      const complete = manifest.px === 384 && JSON.stringify(names) === JSON.stringify(expected);
      if (complete) {
        const checked = await Promise.all(
          names.map(async (name) => {
            try {
              const { info } = await sharp(A + '/icons/dense/' + name + '.webp')
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true });
              return info.width === 384 && info.height === 384;
            } catch {
              return false;
            }
          }),
        );
        if (checked.every(Boolean)) denseItems = manifest;
      }
    } catch {
      // The original item art remains available when the optional manifest is invalid.
    }
  }
  const icons2Row = (size) =>
    icons2 && {
      key: 'icons/<name>.webp (' + icons2.names.length + ' at ' + icons2.px + ' px)',
      nw: icons2.px,
      nh: icons2.px,
      perUnit: icons2.px / size,
      count: icons2.names.length,
      file: 'public/assets/icons/' + icons2.names[0] + '.webp',
      detail: undefined,
      ...(denseItems ? { dense: { perUnit: denseItems.px / size, minLines: 1800 } } : {}),
    };
  const itemWhere = {};
  for (const p of atlasIndex.items) for (const n of Object.keys(pages[p].frames)) itemWhere[n] = p;
  function fr(page, name) {
    const f = pages[page].frames[name];
    return {
      page,
      name,
      rect: f.frame,
      w: f.sourceSize.w,
      h: f.sourceSize.h,
      rotated: f.rotated,
      file: 'public/assets/atlas/' + page + '.webp',
    };
  }

  const charIndex = JSON.parse(fs.readFileSync(A + '/chars/index.json', 'utf8'));
  const denseCast = new Map();
  // Hamm's original world frames already reach the target without an optional dense sheet.
  const requiredCast = new Set(Object.keys(charIndex.sets).filter((id) => id !== 'hamm'));
  for (const [id, set] of Object.entries(charIndex.sets)) {
    const charPages = charIndex.groups[set.group] ?? [];
    const sheets = charPages.flatMap((page) => (hdIndex?.pages?.[page] ?? []).filter((image) => image.group === id));
    if (!sheets.length && !requiredCast.has(id)) continue;
    let complete = sheets.length > 0;
    for (const page of charPages) {
      const frames = JSON.parse(fs.readFileSync(A + '/chars/' + page + '.json', 'utf8')).frames;
      const variants = (hdIndex?.pages?.[page] ?? []).filter((image) => image.group === id);
      if (Object.keys(frames).some((name) => !variants.some((image) => image.frames?.[name]))) complete = false;
      for (const image of variants) {
        try {
          const { info } = await sharp(A + '/hd/' + image.img)
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
          if (info.width !== image.w * hdIndex.k || info.height !== image.h * hdIndex.k) complete = false;
        } catch {
          complete = false;
        }
      }
    }
    denseCast.set(id, complete);
  }
  const portraitIndex = JSON.parse(fs.readFileSync(A + '/portraits/index.json', 'utf8'));
  const groundIndex = JSON.parse(fs.readFileSync(A + '/ground/index.json', 'utf8'));
  const aliasPath = R + '/src/game/assetAliases.json';
  const aliases = fs.existsSync(aliasPath) ? JSON.parse(fs.readFileSync(aliasPath, 'utf8')).aliases : {};
  const canonical = (name) => aliases[name] ?? name;
  const groundFiles = (folder) => {
    const dir = A + '/ground/' + folder;
    const physical = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.webp')) : [];
    const prefix = 'ground/' + folder + '/';
    const logical = Object.keys(aliases)
      .filter((name) => name.startsWith(prefix) && !name.slice(prefix.length).includes('/'))
      .map((name) => name.slice(prefix.length));
    for (const file of logical) {
      if (!fs.existsSync(A + '/' + canonical(prefix + file))) {
        throw new Error('Missing aliased ground image: ' + prefix + file);
      }
    }
    return [...new Set([...physical, ...logical])];
  };
  const { content } = await import(R + '/src/data/content.ts');
  let journalItems = null;
  const journalFile = A + '/icons/journal/index.json';
  const faceManifest = fs.existsSync(A + '/icons/faces/index.json')
    ? JSON.parse(fs.readFileSync(A + '/icons/faces/index.json', 'utf8'))
    : { names: [] };
  const oldStickerNames = new Set([...(icons2?.names ?? []), ...faceManifest.names]);
  const journalNames = [
    ...new Set(
      Object.values(content.stickers)
        .filter((row) => !row.of && !oldStickerNames.has(row.art))
        .map((row) => row.art),
    ),
  ].sort();
  if (fs.existsSync(journalFile)) {
    try {
      const data = JSON.parse(fs.readFileSync(journalFile, 'utf8'));
      const names = Object.keys(data.sizes ?? {}).sort();
      if (data.px === 384 && JSON.stringify(names) === JSON.stringify(journalNames)) {
        const checked = await Promise.all(
          names.map(async (name) => {
            const size = data.sizes[name];
            const originalPage = [...atlasIndex.items, ...atlasIndex.objects, ...atlasIndex.ui].find(
              (page) => pages[page].frames[name],
            );
            const original = originalPage && pages[originalPage].frames[name].sourceSize;
            if (!original || JSON.stringify(data.logical?.[name]) !== JSON.stringify([original.w, original.h]))
              return false;
            if (
              !Array.isArray(size) ||
              size.length !== 2 ||
              Math.max(...size) !== 384 ||
              size.some((value) => !Number.isInteger(value) || value <= 0 || value > 384)
            )
              return false;
            try {
              const { info } = await sharp(A + '/icons/journal/' + name + '.webp')
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true });
              return info.width === size[0] && info.height === size[1];
            } catch {
              return false;
            }
          }),
        );
        if (checked.every(Boolean)) journalItems = data;
      }
    } catch {
      // Unreadable optional art leaves the original atlas frames.
    }
  }
  const mobSets = new Set();
  for (const [id, m] of Object.entries(content.mobs ?? {})) {
    mobSets.add(id);
    for (const k of ['set', 'art', 'char']) if (typeof m?.[k] === 'string') mobSets.add(m[k]);
  }
  const animalSets = new Set();
  for (const [id, m] of Object.entries(content.animals ?? {})) {
    animalSets.add(id);
    for (const k of ['set', 'art', 'char']) if (typeof m?.[k] === 'string') animalSets.add(m[k]);
  }
  const roleOf = {};
  for (const [id, c] of Object.entries(content.chars ?? {})) roleOf[id] = c.role;

  // ---- rows
  const rows = [];
  function add(r) {
    // r.perUnit: native pixels per world unit (world) or per logical pixel (ui), worst axis, at the largest drawn size
    const space = r.space ?? 'world';
    const z = space === 'world' ? ZOOM : 1;
    const zc = space === 'world' ? CLOSE : 1;
    // A sprite can have a different source above a minimum buffer height.
    const d0 = r.detail?.length === 1 ? r.detail[0] : null;
    const k = d0 ? hdK(d0.page, d0.name, d0.rect) : 0;
    const perUnitSpr = r.dense?.perUnit ?? (k ? r.perUnit * k : undefined);
    const sprLines = r.dense?.minLines ?? hdLines;
    const at2160 = (base) => (perUnitSpr !== undefined && 2160 >= sprLines ? perUnitSpr : base);
    const out = {
      group: r.group,
      kind: r.kind,
      key: r.key,
      frame: r.frame ?? '',
      native: r.nw + 'x' + r.nh,
      drawn: Math.round((r.dw ?? r.nw / r.perUnit) * z) + 'x' + Math.round((r.dh ?? r.nh / r.perUnit) * z),
      perUnit: +r.perUnit.toFixed(3),
      space,
      r1080: +(r.perUnit / (z * 1)).toFixed(2),
      r1440: +((r.perUnitHd ?? r.perUnit) / ((z * 4) / 3)).toFixed(2),
      r2160: +(at2160(r.perUnitHd ?? r.perUnit) / (z * 2)).toFixed(2),
      r2160close: +(at2160(r.perUnitHd ?? r.perUnit) / (zc * 2)).toFixed(2),
      // the 1440 and 2160 buffers draw a denser picture (the outdoor ground's dense set): r1080 as if it were drawn at 1080
      r1080hd: r.perUnitHd ? +(r.perUnitHd / z).toFixed(2) : undefined,
      // r1080 of the dense sprite drawn from sprLines upward.
      r1080spr: perUnitSpr !== undefined ? +(perUnitSpr / z).toFixed(2) : undefined,
      sprLines: perUnitSpr !== undefined ? sprLines : undefined,
      count: r.count ?? 1,
      require4kPass: r.require4kPass,
      file: r.file,
      code: r.code,
      note: r.note ?? '',
      static: r.static === false ? 'no' : 'yes',
      _detail: r.detail,
      psnr50: '',
      psnr75: '',
      eff: '',
      effR2160: '',
    };
    rows.push(out);
    return out;
  }

  // ground: baked chunks, CHUNK world units from a CHUNK px picture, no scale. Outdoor areas also have a dense set
  // (index hd: hdChunk px over the same CHUNK units) that the 1440 and 2160 buffers draw instead
  const hdUnit = groundIndex.hdChunk ? groundIndex.hdChunk / groundIndex.chunk : undefined;
  {
    const C = groundIndex.chunk;
    for (const [area, info] of Object.entries(groundIndex.areas))
      for (const set of info.sets) {
        const files = groundFiles(area + '/' + set);
        const hdDir = info.hd?.[set];
        const hdFiles = hdDir ? groundFiles(hdDir) : [];
        // the dense set counts only when every chunk is there (the game falls back chunk by chunk, the score does not)
        const hd = hdUnit && hdFiles.filter((f) => f.endsWith('.webp')).length === files.length && files.length > 0;
        add({
          group: 'ground',
          kind: 'baked ground chunk',
          key: area + '/' + set,
          nw: C,
          nh: C,
          perUnit: 1,
          perUnitHd: hd ? hdUnit : undefined,
          count: files.length,
          file: 'public/assets/ground/' + area + '/' + set + '/*.webp',
          code: L.ground,
          note:
            'chunk ' +
            C +
            ' px = ' +
            C +
            ' world units; underbrush, paths, banks and painted ground foliage are baked into it' +
            (hd ? '; 1440 and 2160 draw ' + hdDir + ' (' + groundIndex.hdChunk + ' px over the same units)' : ''),
          detail: files.map((f) => ({ file: A + '/' + canonical('ground/' + area + '/' + set + '/' + f) })),
        });
      }
  }
  // ground foliage painted into the bake: atlas pieces resized once and laid 1:1 into the 1 px per unit chunk
  add({
    group: 'ground',
    kind: 'ground foliage chips baked into the chunks (tussock, straw, flowers, fern, sedge, reeds, rocks, scree)',
    key: 'bake chips',
    nw: 0,
    nh: 0,
    perUnit: 1,
    // the pieces are painted only into outdoor ground, which has the dense set (pieces cut at twice the size)
    perUnitHd: hdUnit && Object.values(groundIndex.areas).some((a) => a.hd) ? hdUnit : undefined,
    file: 'public/assets/ground/*/*/*.webp',
    code: lineOf('tools/map/bake.ts', 'painted pieces at full strength, each resized once'),
    note:
      'pieces from the objects atlas at 0.24 to 0.6 of atlas size (' +
      lineOf('tools/map/bake.ts', 'const SCALES = [0.24') +
      '), so 1 px per unit where the same plant standing gets 1.5',
  }).native = 'chunk';
  // The runtime switches all four water layers only when both dense sheets are usable.
  const denseWater = (
    await Promise.all(
      ['water@3.webp', 'water-glints@3.png'].map((name) =>
        sharp(A + '/ground/' + name)
          .metadata()
          .catch(() => null),
      ),
    )
  ).every((image) => image?.width === 1536 && image.height === 1536);
  const waterRows = ['water.webp', 'water-glints.png'].map((f) =>
    add({
      group: 'water',
      kind: 'water tile sheet',
      key: f,
      nw: 512,
      nh: 512,
      perUnit: 1,
      file: 'public/assets/ground/' + f,
      code: L.water,
      note: '8 x 8 tiles of 64 px on a 64-unit tilemap',
      detail: [{ file: A + '/ground/' + f }],
    }),
  );
  waterRows.push(
    add({
      group: 'water',
      kind: 'code-drawn water material and shore tiles',
      key: 'water_material_tiles, water_shore_tiles',
      nw: 64,
      nh: 64,
      perUnit: 1,
      file: '(canvas, made at run time)',
      code: lineOf('src/game/world/waterSurface.ts', 'function makeMaterialTexture'),
      note: 'canvas tiles 64 px per 64-unit tile',
    }),
  );
  if (denseWater) {
    for (const row of waterRows) {
      row.r1080spr = +(3 / ZOOM).toFixed(2);
      row.sprLines = 1800;
      row.r2160 = +(3 / (ZOOM * 2)).toFixed(2);
      row.r2160close = +(3 / (CLOSE * 2)).toFixed(2);
      row.note += '; 2160 uses the complete three-times water set';
    }
  }

  // world objects and placed things (things.ts make(): ART_SCALE, buildings ART_SCALE/2)
  const PAINTED = ['cottage', 'workshop', 'heeler_house', 'bing_house', 'peppa_house', 'stall'];
  const TREE_RE = /^(oak|pine|palm|dark_oak|birch|gum_tree|apple_tree|orange_tree|banana_tree)(_v\d+)?(_snow)?$/;
  const TREEISH_RE =
    /(^block_oak|_stump$|^tree_stump|^burnt_tree|^great_tree|^poinciana|^fallen_gum|^treehouse|^log_hollow)/;
  const FOLIAGE_RE =
    /^(wind_grass|grass_tuft|flower_|fern|bush|reeds|thorn_bush|hedge|lily|lone_flower|mushroom|sunflower_wild|wheat_wild|pumpkin_wild|fairy_ring|bing_sunflower|heeler_plant|stick_pile|pine_cone|pebble|feather|driftwood|sea_glass|shell_|starfish|snow_pile|puddle|big_puddle|footprints|scorch|x_mark|crop_)/;
  const STONE_RE =
    /^(boulder|rock|cracked_rock|rim_rock|coal_rock|iron_rock|gold_rock|diamond_rock|crystal|stalagmite|boulder_wall|cliff_face|socket_stone)(_v\d+)?(_snow)?$/;
  const FENCE_RE = /^(fence|plot_fence|rail_fence|stone_wall|hedge_wall)/;
  const BUILDING_RE =
    /^(cafe|school|post_office|lighthouse|windmill|greenhouse|villager_house|dollhouse|lookout|bandstand|night_stall|veranda|den|mine_mouth|hall_gate|xmas_arch|bridge_|nanny_nook|tree_den|market_awning)/;
  const DENSE_BUILDING_RE = /^(greenhouse|villager_house_[ab]|lighthouse|lookout)(_snow)?$/;
  const denseExtraBuildings = new Set(
    JSON.parse(fs.readFileSync(R + '/tools/art/retina-extra-buildings.json', 'utf8')),
  );
  for (const name of denseExtraBuildings)
    if (!objWhere[name]) throw new Error('Missing qualified building frame: ' + name);
  const denseFoliage = new Set(JSON.parse(fs.readFileSync(R + '/tools/art/retina-foliage.json', 'utf8')));
  for (const name of denseFoliage) if (!objWhere[name]) throw new Error('Missing qualified foliage frame: ' + name);
  const denseProps = new Set(JSON.parse(fs.readFileSync(R + '/tools/art/retina-props.json', 'utf8')));
  for (const name of denseProps) if (!objWhere[name]) throw new Error('Missing qualified prop frame: ' + name);
  const denseForestry = new Set([
    'birch_v1',
    'fallen_gum',
    'log_hollow',
    'log_hollow_snow',
    'poinciana',
    'treehouse',
    'treehouse_snow',
  ]);
  for (const name of denseForestry) if (!objWhere[name]) throw new Error('Missing qualified forestry frame: ' + name);
  const special = {
    bridge_jetty: { perUnit: Math.min(1, 1), code: L.jetty },
    train_car: { s: ART_SCALE * TRAIN_SCALE, code: L.train },
    train_engine: { s: ART_SCALE * TRAIN_SCALE, code: L.train },
    wall_boards: { disp: [64, 64], code: L.boards },
    rail: { disp: [65, 65], code: L.rail },
    rail_curve: { disp: [65, 65], code: L.rail },
    window_wall: { fitW: 1.2 * 64, code: L.window3 },
  };
  for (const [name, page] of Object.entries(objWhere)) {
    if (page === 'objects-wind' || /^wind_grass/.test(name) || name === 'rail_curve') continue; // vegetation and generated rail bend below
    const f = fr(page, name);
    const base = name.replace(/_snow$/, '');
    if (PAINTED.includes(base)) {
      add({
        group: 'buildings',
        kind: 'atlas frame of a painted building (not drawn in the world: its 2x cutout is)',
        key: name,
        frame: name,
        nw: f.w,
        nh: f.h,
        perUnit: 1.5,
        file: f.file,
        code: L.make,
        note: 'listed for completeness; the world draws public/assets/buildings/' + name + '.webp',
        detail: [f],
      }).group = 'buildings (unused atlas copy)';
      continue;
    }
    let group = 'objects',
      kind = 'placed object or prop',
      vary = 1,
      note = '',
      code = L.make,
      perUnit = 1.5,
      dw,
      dh;
    if (TREE_RE.test(name)) {
      group = 'trees';
      kind = 'tree';
      vary = 1.15;
      code = L.treeVar;
      note = 'tree size varies 0.85 to 1.15; ratio at the largest';
    } else if (TREEISH_RE.test(name)) {
      group = 'trees';
      kind = 'stump, big tree or tree-like';
    } else if (FOLIAGE_RE.test(name)) {
      group = 'ground foliage';
      kind = /^crop_/.test(name) ? 'crop' : 'underbrush, flowers, ground clutter';
    } else if (STONE_RE.test(name)) {
      group = 'stones';
      kind = 'stone or ore';
      vary = 1.06 * 1.04;
      code = L.stoneVar;
      note = 'stones vary 0.9 to 1.06 (and 0.94 to 1.04 tall); ratio at the largest';
    } else if (FENCE_RE.test(name)) {
      group = 'objects';
      kind = 'fence piece';
    } else if (BUILDING_RE.test(name)) {
      group = 'buildings';
      kind = 'building, bridge or big structure (atlas)';
    }
    const sp = special[name];
    if (sp) {
      code = sp.code;
      if (sp.s) perUnit = 1 / sp.s;
      if (sp.disp) {
        perUnit = Math.min(f.w / sp.disp[0], f.h / sp.disp[1]);
        dw = sp.disp[0];
        dh = sp.disp[1];
      }
      if (sp.fit) perUnit = Math.max(f.w, f.h) / sp.fit;
      if (sp.fitW) perUnit = f.w / sp.fitW;
      if (name === 'bridge_jetty') {
        const W = 3 * 64 + 10,
          H = 64 + 14;
        perUnit = Math.min(f.w / W, f.h / H);
        dw = W;
        dh = H;
        note = 'station platform, also drawn as a bridge at ART_SCALE';
      }
      note ||= 'drawn by its own rule';
    }
    perUnit /= vary;
    add({
      group,
      kind,
      key: name,
      frame: name,
      nw: f.w,
      nh: f.h,
      perUnit,
      dw,
      dh,
      file: f.file,
      code,
      note,
      require4kPass:
        DENSE_BUILDING_RE.test(name) ||
        denseExtraBuildings.has(name) ||
        denseFoliage.has(name) ||
        denseProps.has(name) ||
        denseForestry.has(name) ||
        name === 'toy_train',
      detail: [f],
    });
  }

  // Both moving cuts follow the full toy frame as it moves between the original and dense sources.
  const train = fr(objWhere.toy_train, 'toy_train');
  const split = constOf('src/game/world/railway.ts', /const SPLIT = ([\d.]+)/);
  if (split !== 116 || train.rect.w <= split) throw new Error('train split changed: ' + split);
  for (const [name, width] of [
    ['train_engine', split],
    ['train_car', train.rect.w - split],
  ]) {
    add({
      group: 'objects',
      kind: 'moving railway train',
      key: name,
      frame: name,
      nw: width,
      nh: train.rect.h,
      perUnit: 1 / (ART_SCALE * TRAIN_SCALE),
      file: train.file,
      code: L.train,
      note: 'derived from the current toy train source without changing the logical split',
      require4kPass: true,
      detail: [train],
    });
  }

  // The railway bends the active straight-rail pixels into a separate 96 or 192 px canvas.
  const straightRail = fr(objWhere.rail, 'rail');
  const denseRail = hdK(straightRail.page, straightRail.name, straightRail.rect);
  add({
    group: 'objects',
    kind: 'curved railway track',
    key: 'rail_bend',
    nw: 96,
    nh: 96,
    perUnit: 96 / 65,
    dw: 65,
    dh: 65,
    dense: denseRail ? { perUnit: (96 * denseRail) / 65, minLines: hdLines } : undefined,
    require4kPass: true,
    file: '(made at run time)',
    code: L.rail,
    note: 'the active straight rail is warped into a curve at its current source density',
  });
  // These sprites live on the item and UI sheets, outside objWhere.
  for (const { name, size, code } of cottage.rows) {
    if (!where[name]) throw new Error('Missing cottage frame: ' + name);
    const f = fr(where[name], name);
    add({
      group: 'items and icons (world)',
      kind: 'cottage wall',
      key: name,
      frame: name,
      nw: f.w,
      nh: f.h,
      perUnit: Math.max(f.w, f.h) / size,
      code,
      file: f.file,
      detail: [f],
      note: 'Longest side ' + size + ' world units',
      require4kPass: true,
    });
  }
  // painted building cutouts: twice the atlas frame, drawn at ART_SCALE / 2
  for (const id of PAINTED)
    for (const season of ['', '_snow']) {
      const file = A + '/buildings/' + id + season + '.webp';
      const m = await sharp(file).metadata();
      add({
        group: 'buildings',
        kind: 'painted building cutout',
        key: id + season,
        nw: m.width,
        nh: m.height,
        perUnit: 3,
        file: 'public/assets/buildings/' + id + season + '.webp',
        code: L.make,
        note: 'ART_SCALE / 2 (' + L.building + ')',
        detail: [{ file }],
      });
    }
  // tree crowns (falling top of a cut tree): same scale as the tree
  for (const f of fs.readdirSync(A + '/forestry')) {
    const file = A + '/forestry/' + f;
    const m = await sharp(file).metadata();
    const id = f.replace(/\.webp$/, '');
    if (/_crown$/.test(id))
      add({
        group: 'trees',
        kind: 'falling crown of a cut tree',
        key: id,
        nw: m.width,
        nh: m.height,
        perUnit: 1.5 / 1.15,
        file: 'public/assets/forestry/' + f,
        code: L.crown,
        note: 'takes the tree scale',
        require4kPass: true,
        detail: [
          { file, page: 'crown-' + id.replace(/_crown$/, ''), name: '__BASE', rect: { w: m.width, h: m.height } },
        ],
      });
    else if (/_axe$/.test(id))
      add({
        group: 'effects and held tools',
        kind: 'held axe while chopping',
        key: id,
        nw: m.width,
        nh: m.height,
        perUnit: Math.max(m.width, m.height) / 64 / 1.45,
        file: 'public/assets/forestry/' + f,
        code: L.axe,
        note: 'fit to 64 units, stretched up to 1.45 x at a long reach (' + L.axeReach + ')',
        detail: [{ file }],
      });
    else if (id === 'notch')
      add({
        group: 'trees',
        kind: 'cut notch on a tree',
        key: id,
        nw: m.width,
        nh: m.height,
        perUnit: 1.5 / 1.15,
        file: 'public/assets/forestry/' + f,
        code: lineOf('src/game/world/things.ts', "'forestry-notch'"),
        static: false,
        note: 'scale follows the trunk width (setDisplaySize, things.ts); estimate at tree scale',
        require4kPass: true,
        detail: [{ file, page: 'forestry-notch', name: '__BASE', rect: { w: m.width, h: m.height } }],
      });
  }
  // vegetation: wind grass and blocky tufts, setDisplaySize at 0.82 to 1.16
  for (const name of Object.keys(objWhere).filter((n) => /^wind_grass_\d+$|^grass_tuft(_snow)?$/.test(n))) {
    const f = fr(objWhere[name], name);
    const cel = Number(/(\d+)$/.exec(name)?.[1] ?? 0);
    const blocky = /^grass_tuft/.test(name);
    const tall = [7, 8, 9].includes(cel);
    const W = (blocky ? 44 : 40) * 1.16,
      H = (tall ? 64 : blocky ? 29 : 39) * 1.16;
    add({
      group: 'ground foliage',
      kind: blocky ? 'blocky grass tuft (vegetation)' : 'wind grass tuft (vegetation)',
      key: name,
      frame: name,
      nw: f.w,
      nh: f.h,
      perUnit: Math.min(f.w / W, f.h / H),
      require4kPass: tall,
      dw: W,
      dh: H,
      file: f.file,
      code: L.veg,
      note: 'setDisplaySize at size up to 1.16 (' + L.vegSize + '); worst axis',
      detail: [f],
    });
  }
  // characters and mobs: puppets, baseScale = tall * 64 / px
  for (const [id, s] of Object.entries(charIndex.sets)) {
    const nFrames = Object.values(s.clips).reduce(
      (a, fc) => a + Object.values(fc).reduce((b, l) => b + l.length, 0),
      0,
    );
    const perUnit = s.px / (s.tall * 64);
    const isMob = mobSets.has(id) || roleOf[id] === 'speakingMob' || roleOf[id] === 'boss';
    const isAnimal = animalSets.has(id);
    const group = isMob ? 'mobs' : 'characters';
    const kind = isMob
      ? 'mob'
      : isAnimal
        ? 'animal'
        : roleOf[id]
          ? 'character (' + roleOf[id] + ')'
          : 'character or placed living thing';
    const first = s.clips.idle?.down?.[0] ?? Object.values(Object.values(s.clips)[0])[0][0];
    let f = null;
    for (const p of charIndex.groups[s.group] ?? []) {
      const j = JSON.parse(fs.readFileSync(A + '/chars/' + p + '.json', 'utf8'));
      if (j.frames[first]) {
        const q = j.frames[first];
        f = {
          page: p,
          name: first,
          rect: q.frame,
          w: q.sourceSize.w,
          h: q.sourceSize.h,
          rotated: q.rotated,
          file: A + '/chars/' + p + '.webp',
        };
        break;
      }
    }
    add({
      group,
      kind,
      key: id,
      frame: first,
      nw: s.w,
      nh: s.h,
      perUnit,
      count: nFrames,
      file: 'public/assets/chars/' + (charIndex.groups[s.group] ?? []).join('+') + '.webp',
      code: L.puppet,
      ...(denseCast.has(id) ? { require4kPass: true } : {}),
      note:
        'tall ' +
        s.tall +
        ' tiles from ' +
        s.px +
        ' px' +
        (id.includes('creeper') ? '; a creeper about to pop swells 1.18 x more (' + L.fuse + ')' : ''),
      detail: f && denseCast.get(id) !== false ? [f] : undefined,
    });
  }
  // Every item is needed for the first held action and placed-item rendering.
  const itemPage = atlasIndex.items[0];
  const itemFrames = Object.keys(pages[itemPage].frames).map((name) => fr(itemPage, name));
  const denseItemAtlas = itemFrames.every((frame) => hdK(frame.page, frame.name, frame.rect) === 2);

  // items and icons drawn in the world
  const itemRules = [
    ['dropped item (bobbing on the ground)', 36, L.drops],
    ['gear board icon', 46, L.board],
    ['tool swung (sword, pick, rod)', 58, L.tool],
    ['bow held out', 54, L.bow],
    ['sandcastle stage icon (largest)', 58, L.castle],
    ['word card picture (gloss)', 120, L.gloss],
  ];
  {
    const sz = Object.values(atlasIndex.frames.items);
    const nw = Math.max(...sz.map((s) => s[0])),
      nh = Math.max(...sz.map((s) => s[1]));
    for (const [kind, size, code] of itemRules) {
      const card = kind.startsWith('word card');
      add({
        group: 'items and icons (world)',
        kind,
        key: 'items-0 (' + sz.length + ' icons)',
        nw,
        nh,
        perUnit: Math.max(nw, nh) / size,
        count: sz.length,
        file: 'public/assets/atlas/items-0.webp',
        ...(!card && denseItemAtlas ? { dense: { perUnit: (2 * Math.max(nw, nh)) / size, minLines: 1800 } } : {}),
        ...(!card ? { require4kPass: true } : {}),
        code,
        note:
          'fit to ' +
          size +
          ' world units' +
          (card ? '; pops to 1.0 x, box scale 0.6 to 1.04' : '') +
          (card && icons2 ? '; the 256 px file once loaded (gloss.ts wantIcon2)' : ''),
        // the word card swaps in the 256 px file (about 150 px on a 1080 screen)
        ...(card && icons2 ? icons2Row(size) : {}),
      });
    }
    add({
      group: 'items and icons (world)',
      kind: 'placed item without a furniture picture (its bag icon)',
      key: 'items-0',
      nw,
      nh,
      perUnit: 1.5,
      ...(denseItemAtlas ? { dense: { perUnit: 3, minLines: 1800 } } : {}),
      require4kPass: true,
      count: sz.length,
      file: 'public/assets/atlas/items-0.webp',
      code: L.make,
      note: 'ART_SCALE like objects',
    });
  }
  // cutscene backdrops: frames at master size shown at 1280 x 720 world units under STAGE_ZOOM 1.5
  for (const name of Object.keys(atlasIndex.frames.ui).filter((n) => /^bd_/.test(n))) {
    const f = fr(where[name], name);
    const out = add({
      group: 'cutscene backdrops',
      kind: 'staged scene backdrop',
      key: name,
      frame: name,
      nw: f.w,
      nh: f.h,
      perUnit: f.w / 1280,
      file: f.file,
      code: L.backdrop,
      note: 'always under STAGE_ZOOM 1.5, so all ratios use 1.5',
      detail: [f],
    });
    // always at stage zoom
    out.r1080 = +(out.perUnit / 1.5).toFixed(2);
    out.r1440 = +(out.perUnit / 2).toFixed(2);
    out.r2160 = +(out.perUnit / 3).toFixed(2);
    out.r2160close = out.r2160;
    out.drawn = '1920x1080';
    // The optional reconstructed backdrop is loaded on 1800-line buffers and shown full-screen.
    const hd = A + '/backdrops/' + name + '.webp';
    if (fs.existsSync(hd)) {
      const meta = await sharp(hd).metadata();
      if (meta.width === 3840 && meta.height === 2160) {
        out.r1080spr = 2;
        out.sprLines = 1800;
        out.r2160 = 1;
        out.r2160close = 1;
        out.note += '; optional 3840 x 2160 model reconstruction at 1800 lines and above';
      }
    }
  }
  // These generated shapes use the same logical geometry at twice the canvas density.
  const denseGenerated = [
    ['src/game/denseCanvas.ts', 'GENERATED_DENSITY = 2'],
    ['src/game/world/fx.ts', 'Math.max(w, h) <= 128 ? 3 : 2'],
    ['src/game/world/fx.ts', 'generatedGraphics(scene, key, w, h, draw, density)'],
    ['src/game/ui/kit.ts', 'generatedGraphics(scene, key, w, h, draw)'],
    ['src/game/puppet.ts', 'generatedGraphics(scene, shadowKey, 96, 36'],
    ['src/game/world/things.ts', 'generatedCanvas(scene, key, W, H'],
    ['src/game/assets.ts', 'generatedCanvas(scene, key, w, h'],
  ].every(([file, call]) => fs.existsSync(R + '/' + file) && fs.readFileSync(R + '/' + file, 'utf8').includes(call));
  add({
    group: 'effects and held tools',
    kind: 'code-drawn effect textures (fx_dot, fx_star, fx_ring, fx_soft, puppet shadow, railway bend, lantern string, stand-ins)',
    key: 'canvas / generateTexture',
    nw: 0,
    nh: 0,
    perUnit: denseGenerated ? 2 : 1,
    file: '(made at run time)',
    code: L.codeTex,
    static: false,
    note: 'generated HUD and world artwork uses two canvas texels per logical unit; rings can grow during their animation',
    require4kPass: true,
  }).native = 'varies';

  // ---- UI group (UI scene: no camera zoom, logical pixels)
  const talkDensePath = A + '/portraits/dense/index.json';
  const talkDenseIndex = fs.existsSync(talkDensePath) ? JSON.parse(fs.readFileSync(talkDensePath, 'utf8')) : null;
  for (const [id, p] of Object.entries(portraitIndex.sets)) {
    const s = charIndex.sets[id];
    if (!s) continue;
    const zoom = Math.min(
      4.2,
      520 / (s.tall * 64),
      (s.w * s.tall * 64) / s.px ? 760 / ((s.w * s.tall * 64) / s.px) : 4.2,
    );
    const perLogical = p.px / (s.tall * 64 * zoom);
    const first = p.clips.idle?.down?.[0];
    const j = JSON.parse(fs.readFileSync(A + '/portraits/' + p.page + '.json', 'utf8'));
    const q = j.frames[first];
    const denseSize = talkDenseIndex?.k === 2 ? talkDenseIndex.pages?.[p.page] : null;
    let denseValid = false;
    if (denseSize) {
      try {
        const { info } = await sharp(A + '/portraits/dense/' + p.page + '.webp')
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        denseValid =
          denseSize.w === j.meta.size.w &&
          denseSize.h === j.meta.size.h &&
          info.width === denseSize.w * 2 &&
          info.height === denseSize.h * 2 &&
          Object.values(p.clips)
            .flatMap((facing) => Object.values(facing).flat())
            .every((name) => !!j.frames[name]);
      } catch {
        denseValid = false;
      }
    }
    add({
      group: 'UI: talk portraits',
      kind: 'talk box portrait',
      key: id,
      frame: first,
      nw: p.w,
      nh: p.h,
      perUnit: perLogical,
      ...(denseValid ? { dense: { perUnit: perLogical * 2, minLines: 1800 } } : {}),
      require4kPass: true,
      space: 'ui',
      file: 'public/assets/portraits/' + p.page + '.webp',
      code: L.portraitUse,
      note: 'portraitZoom ' + zoom.toFixed(2) + ' (' + L.portraitZoom + ')',
      detail: q
        ? [
            {
              page: p.page,
              name: first,
              rect: q.frame,
              w: q.sourceSize.w,
              h: q.sourceSize.h,
              rotated: q.rotated,
              file: A + '/portraits/' + p.page + '.webp',
            },
          ]
        : undefined,
    });
  }
  {
    const faces = Object.keys(atlasIndex.frames.ui).filter((n) => /^face_/.test(n));
    const f0 = fr(where[faces[0]], faces[0]);
    let facePx = 0;
    try {
      const faceIndex = JSON.parse(fs.readFileSync(A + '/icons/faces/index.json', 'utf8'));
      const names = new Set(faceIndex.names);
      if (faceIndex.px >= 384 && names.size === faces.length && faces.every((name) => names.has(name))) {
        for (const name of faces) {
          const { info } = await sharp(A + '/' + canonical('icons/faces/' + name + '.webp'))
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
          if (info.width !== faceIndex.px || info.height !== faceIndex.px) throw new Error('wrong face dimensions');
        }
        facePx = faceIndex.px;
      }
    } catch {
      facePx = 0;
    }
    add({
      group: 'UI: icons',
      kind: 'face icon at its largest (quest card, talk card)',
      key: 'face_* (' + faces.length + ')',
      nw: facePx || f0.w,
      nh: facePx || f0.h,
      perUnit: (facePx || Math.max(f0.w, f0.h)) / 240,
      space: 'ui',
      count: faces.length,
      file: facePx ? 'public/assets/icons/faces/' + faces[0] + '.webp' : f0.file,
      code: L.questFace,
      note: 'large stickers fit to 150 on cards and up to 240 in the journal; smaller draws use the atlas',
      require4kPass: true,
    });
    const sz = Object.values(atlasIndex.frames.items);
    add({
      group: 'UI: icons',
      kind: 'item icon at its largest (journal picture)',
      key: 'items-0 (' + sz.length + ')',
      nw: 96,
      nh: 96,
      perUnit: 96 / 240,
      space: 'ui',
      count: sz.length,
      file: 'public/assets/atlas/items-0.webp',
      code: L.journal,
      require4kPass: true,
      note: 'icon() fit 240; 130 to 160 on cards, 56 to 100 in the bag and HUD',
      detail: Object.keys(pages[atlasIndex.items[0]].frames).map((n) => fr(atlasIndex.items[0], n)),
      // draws over 120 px use the 256 px file (kit.ts setIcon); key_piece has none and keeps its 96 px frame
      ...(icons2
        ? {
            ...icons2Row(240),
            note: 'setIcon uses the dense item image for large visible pictures; the original remains the fallback',
          }
        : {}),
    });
    add({
      group: 'UI: icons',
      kind: 'object sticker at its largest (journal picture)',
      key: 'journal object stickers',
      nw: journalItems ? 384 : 96,
      nh: journalItems ? 384 : 96,
      perUnit: (journalItems ? 384 : 96) / 240,
      space: 'ui',
      count: journalNames.length,
      file: 'public/assets/icons/journal/' + journalNames[0] + '.webp',
      code: L.journal,
      note: 'each original atlas cut uses its own aspect ratio and is loaded only when visible',
      require4kPass: true,
    });
    add({
      group: 'UI: icons',
      kind: 'item icon on a card (projects, upgrade, prize, board)',
      key: 'items-0',
      nw: 96,
      nh: 96,
      perUnit: 96 / 150,
      space: 'ui',
      count: sz.length,
      file: 'public/assets/atlas/items-0.webp',
      code: lineOf('src/game/ui/miniview.ts', "icon(sc, 'toy_block', 1420, 480, 150)"),
      ...(icons2 ? icons2Row(150) : {}),
    });
    add({
      group: 'UI: icons',
      kind: 'item icon in the bag or HUD (typical 64)',
      key: 'items-0',
      nw: 96,
      nh: 96,
      perUnit: 96 / 64,
      space: 'ui',
      count: sz.length,
      file: 'public/assets/atlas/items-0.webp',
      code: L.icon,
    });
  }

  // menu and title puppets: the world character frames (1.3 px per unit) enlarged by Puppet.zoom in scenes with no camera zoom
  {
    const per = Object.values(charIndex.sets)
      .map((s) => s.px / (s.tall * 64))
      .sort((a, b) => a - b)[0];
    const typical = 1.3;
    const menus = [
      ['hero select (chosen)', 'src/game/scenes/HeroSelect.ts', 'i === this.sel ? 3.2 : 2.4', 3.2],
      ['gear menu (up to 4, fit to 420 px)', 'src/game/ui/menus/gear.ts', 'p.zoom = Math.min(4, 420 / (tall * 64))', 4],
      ['meet player pick', 'src/game/meet/MeetHud.ts', 'p.zoom = i === this.pickSel ? 2.4 : 2.0', 2.4],
      ['finale', 'src/game/ui/photoPrint.ts', 'p.zoom = Math.min(row.length > 3 ? 1.65 : 2.2, 300 / (64 * tall))', 2.2],
      ['title', 'src/game/scenes/Title.ts', 'p.zoom = 2.1', 2.1],
      ['journal', 'src/game/ui/menus/journal.ts', 'this.pup.zoom = 1.7', 1.7],
      ['mirror', 'src/game/ui/menus/mirror.ts', 'p.zoom = 1.35', 1.35],
    ];
    // the hero select and the gear menu draw the menu figures once loaded (tools/art/portraits.ts --menu): the worst
    // hero of each scores, the starters in the hero select and every hero with a menu figure in the gear menu
    const menuSets = portraitIndex.menu ?? {};
    const starters = Object.values(content.heroes)
      .filter((h) => h.starter)
      .map((h) => h.id);
    const menuZoom = {
      'hero select (chosen)': () => 3.2,
      'gear menu (up to 4, fit to 420 px)': (tall) => Math.min(4, 420 / (tall * 64)),
    };
    const { TITLE_STAGE_CAST, TITLE_STAGE_MIN_LINES, STAGE_MIN_LINES, stageArtId } = await import(
      R + '/src/game/stageArt.ts'
    );
    const { portraitAtlasOnDisk } = await import(R + '/tools/art/portraitAtlas.ts');
    const portraitReady = new Map();
    const friends = Object.keys(content.chars);
    const stageRosters = {
      title: TITLE_STAGE_CAST,
      finale: friends,
      journal: friends,
      mirror: Object.keys(content.heroes),
      'meet player pick': starters,
    };
    for (const [where, rel, needle, zoom] of menus) {
      const stageIds = stageRosters[where];
      if (stageIds) {
        const cast = await Promise.all(
          stageIds.map(async (id) => {
            const set = stageArtId(id);
            const world = charIndex.sets[set];
            const portrait = portraitIndex.stage?.[set] ?? menuSets[set];
            if (portrait && !portraitReady.has(portrait.page))
              portraitReady.set(portrait.page, portraitAtlasOnDisk(A + '/portraits', portrait.page));
            const usable = portrait && (await portraitReady.get(portrait.page));
            const drawn =
              (content.chars[id]?.tall ?? 2) *
              64 *
              (where === 'finale' ? Math.min(zoom, 300 / (64 * (content.chars[id]?.tall ?? 2))) : zoom);
            return {
              id,
              world,
              normal: (world?.px ?? 0) / drawn,
              dense: (usable ? portrait.px : (world?.px ?? 0)) / drawn,
              usable,
            };
          }),
        );
        const normal = [...cast].sort((a, b) => a.normal - b.normal)[0];
        const dense = [...cast].sort((a, b) => a.dense - b.dense)[0];
        const covered = cast.filter((member) => member.usable).length;
        add({
          group: 'UI: menu puppets',
          kind: 'world character frames in a menu: ' + where,
          key: 'chars (all sets)',
          nw: normal.world?.w ?? 0,
          nh: normal.world?.h ?? 0,
          perUnit: normal.normal,
          space: 'ui',
          count: cast.length,
          file: 'public/assets/chars/*.webp',
          code: lineOf(rel, needle),
          dense: { perUnit: dense.dense, minLines: where === 'title' ? TITLE_STAGE_MIN_LINES : STAGE_MIN_LINES },
          require4kPass: true,
          note: `${covered}/${cast.length} cast IDs use a dense stage or menu sheet; worst 4K path ${dense.id}`,
        });
        continue;
      }
      const mz = menuZoom[where];
      const ids = mz ? (where.startsWith('hero') ? starters : Object.keys(menuSets)) : [];
      if (mz && ids.length && ids.every((id) => menuSets[id] && charIndex.sets[id])) {
        const usable = await Promise.all(
          ids.map(async (id) => {
            const p = menuSets[id];
            const denseSize = talkDenseIndex?.k === 2 ? talkDenseIndex.pages?.[p.page] : null;
            if (!denseSize) return false;
            try {
              const atlas = JSON.parse(fs.readFileSync(A + '/portraits/' + p.page + '.json', 'utf8'));
              const { info } = await sharp(A + '/portraits/dense/' + p.page + '.webp')
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true });
              return (
                denseSize.w === atlas.meta.size.w &&
                denseSize.h === atlas.meta.size.h &&
                info.width === denseSize.w * 2 &&
                info.height === denseSize.h * 2 &&
                Object.values(p.clips)
                  .flatMap((facing) => Object.values(facing).flat())
                  .every((name) => !!atlas.frames[name])
              );
            } catch {
              return false;
            }
          }),
        );
        const worst = ids
          .map((id) => {
            const m = menuSets[id];
            const tall = charIndex.sets[id].tall;
            return { id, m, per: m.px / (tall * 64 * mz(tall)), drawn: tall * 64 * mz(tall) };
          })
          .sort((a, b) => a.per - b.per)[0];
        add({
          group: 'UI: menu puppets',
          kind: 'menu figure: ' + where,
          key: worst.id + ' (worst of ' + ids.length + ')',
          nw: worst.m.w,
          nh: worst.m.h,
          perUnit: worst.per,
          ...(usable.every(Boolean) ? { dense: { perUnit: worst.per * 2, minLines: STAGE_MIN_LINES } } : {}),
          require4kPass: true,
          space: 'ui',
          count: ids.length,
          file: 'public/assets/portraits/' + worst.m.page + '.webp',
          code: lineOf(rel, needle),
          note:
            worst.m.px +
            ' px a figure drawn at ' +
            worst.drawn.toFixed(0) +
            ' (Puppet menu option; world frames until loaded)',
        });
        continue;
      }
      add({
        group: 'UI: menu puppets',
        kind: 'world character frames in a menu: ' + where,
        key: 'chars (all sets)',
        nw: 134,
        nh: 160,
        perUnit: typical / zoom,
        space: 'ui',
        count: Object.keys(charIndex.sets).length,
        file: 'public/assets/chars/*.webp',
        code: lineOf(rel, needle),
        note: 'Puppet.zoom ' + zoom + ' on frames at ' + typical + ' px per unit (lowest set ' + per.toFixed(2) + ')',
      });
    }
  }

  const outRows = rows.map(({ _detail, ...r }) => r);
  outRows.sort((a, b) => a.r2160 - b.r2160 || a.group.localeCompare(b.group) || a.key.localeCompare(b.key));
  return { rows: outRows, zoom: ZOOM, close: CLOSE, lines: L };
}
