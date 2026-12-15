// Interrupt real interactions on synthetic snapshots of a keyboard run.
// Run story.ts --reverse --early --out <dir> first, then pass --saves <dir>.
// No installed profiles, debug calls or real save files are needed.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type BrowserContext, type Page } from '@playwright/test';
import { serialize } from '../../src/core/save.ts';
import { newGame, SAVE_VERSION } from '../../src/core/state.ts';
import type { GameState } from '../../src/core/types.ts';
import { content } from '../../src/data/content.ts';
import { openTitle, sleep, tap, waitTitleMenu } from './lib.ts';

function option(name: string) {
  const value = process.argv[process.argv.indexOf(name) + 1];
  if (!process.argv.includes(name) || !value) throw Error('Pass ' + name);
  return value;
}
const url = option('--url');
const origin = new URL(url).origin;
if (new URL(url).hostname !== '127.0.0.1') throw Error('Use an isolated preview');
const dir = option('--saves');
const touch = process.argv.includes('--touch');
const legacy = process.argv.includes('--legacy');
const only = process.argv.includes('--only') ? option('--only') : '';
const snapshots: GameState[] = readdirSync(dir)
  .filter((f) => /^\d+\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
const at = (id: string, n: number) => {
  const matched = snapshots.find((s) => s.quests[id]?.step === n);
  assert(matched, 'Missing ' + id + ' step ' + n);
  return structuredClone(matched);
};
const raw = (s: GameState) => {
  const data = JSON.parse(JSON.stringify(s));
  if (legacy) {
    data.v = 2;
    delete data.cs;
  }
  return JSON.stringify(data);
};
const key = 'ws_save_1';
const blank = origin + '/interruption';
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
let p: Page;
let state: Awaited<ReturnType<BrowserContext['storageState']>>;
const errors: string[] = [];
const visit = async (s?: GameState) => {
  if (s) state = { cookies: [], origins: [{ origin, localStorage: [{ name: key, value: raw(s) }] }] };
  p = await browser.newPage({
    storageState: state,
    hasTouch: touch,
    isMobile: touch,
    viewport: touch ? { width: 1180, height: 820 } : { width: 1280, height: 720 },
    reducedMotion: touch ? 'reduce' : 'no-preference',
  });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route(blank, (r) => r.fulfill({ contentType: 'text/html', body: '<title>Paused</title>' }));
  await openTitle(p, url);
  await waitTitleMenu(p);
  if (touch) {
    const [x, y] = await p.evaluate(() => {
      const a = (window as any).__game;
      const t = a.game.scene.getScene('Title');
      const row = t.labels[t.sel].getBounds();
      const rect = a.game.canvas.getBoundingClientRect();
      return [rect.left + (row.centerX * rect.width) / 1920, rect.top + (row.centerY * rect.height) / 1080] as const;
    });
    await p.touchscreen.tap(x, y);
  } else await tap(p, 'Space');
  await p.waitForFunction(() => !!(window as any).__game.g);
};
const action = async () => {
  if (touch) {
    await p.locator('#touch .space').tap({ timeout: 2500 });
    await sleep(210);
  } else await tap(p, 'Space', 90, 130);
};
const read = async () =>
  p.evaluate(() => {
    const a = (window as any).__game;
    const { s, rt } = a.g;
    const menu = a.game.scene.getScene('UI').overlay;
    const w = a.game.scene.getScene('World');
    return {
      s: s as GameState,
      mode: rt.mode as string,
      cut: !!rt.cut,
      card: !!rt.card,
      talk: !!rt.talk,
      hold: !!w.areaHold,
      train: rt.train?.phase as string | undefined,
      from: rt.train?.from as string | undefined,
      to: rt.train?.to as string | undefined,
      hint: rt.hint as string,
      overlay: !!menu,
      stops: menu?.stops as string[] | undefined,
    };
  });
async function play() {
  for (let n = 0; n < 140; n++) {
    const r = await read();
    if (r.talk || r.card) await action();
    else if (!r.cut && !r.hold && !r.overlay && r.mode === 'play' && !r.train) {
      await sleep(350);
      const settled = await read();
      if (!settled.hold && !settled.cut && !settled.talk && !settled.card && settled.mode === 'play' && !settled.train)
        return settled;
    } else await sleep(180);
  }
  throw Error('Did not regain play');
}
async function close(stage: string) {
  await p.goto(blank);
  state = await p.context().storageState();
  const json = state.origins.find((o) => o.origin === origin)?.localStorage.find((o) => o.name === key)?.value;
  assert(json, 'Missing checkpoint at ' + stage);
  const saved = JSON.parse(json) as GameState;
  console.log(stage, 'v' + saved.v, saved.area, saved.day, saved.emeralds);
  await p.context().close();
  return saved;
}
function compare(a: GameState, b: GameState) {
  for (const k of ['hero', 'day', 'emeralds', 'shards', 'bag', 'pouch', 'gear', 'photos', 'placed'] as const)
    assert.deepEqual(a[k], b[k], k);
}
const count = (s: GameState, id: string) =>
  s.bag.reduce((total, sl) => total + (sl?.id === id ? sl.n : 0), s.pouch[id] ?? 0);
async function objective(id: 'home1' | 'home2', step: number) {
  const before = at(id, step),
    after = at(id, step + 1);
  // Just before the same hand-in or placement, at the actual interaction tile.
  Object.assign(before, {
    x: after.x,
    y: after.y,
    area: after.area,
    dir: id === 'home1' ? 'right' : after.dir,
    tracked: id,
  });
  const item = id === 'home1' ? 'armour_stand' : 'bread';
  const check = (s: GameState, done: boolean) => {
    assert.equal(s.quests[id]?.step, step + Number(done));
    assert.equal(s.emeralds, before.emeralds + (done && id === 'home2' ? 4 : 0));
    assert.equal(count(s, item), count(before, item) - Number(done));
    assert.equal(s.placed.filter((v) => v.item === 'armour_stand').length, Number(done || id === 'home2'));
  };
  await visit(before);
  const start = await play();
  check(start.s, false);
  assert.equal(start.s.v, SAVE_VERSION);
  check(await close('before ' + id), false);
  await visit();
  const resumed = await play();
  check(resumed.s, false);
  compare(start.s, resumed.s);
  console.log(id, 'prompt', resumed.hint);
  await action();
  if (id === 'home2') {
    // The hand-in removes the bread and grants the four emeralds only
    // when the conversation ends. Closing mid-dialogue must grant neither.
    await p.waitForFunction(() => !!(window as any).__game.g.rt.talk, undefined, { timeout: 3500 });
    check((await read()).s, false);
  } else
    await p.waitForFunction(
      ({ id, step }) => (window as any).__game.g.s.quests[id].step === step + 1,
      { id, step },
      { timeout: 3500 },
    );
  const during = await close('during ' + id);
  const committed = during.quests[id]?.step === step + 1;
  if (id === 'home2') assert(!committed);
  check(during, committed);
  await visit();
  check((await play()).s, committed);
  if (!committed) await action();
  const finished = await play();
  check(finished.s, true);
  const final = await close('after ' + id);
  check(final, true);
  assert.equal(final.v, SAVE_VERSION);
  await visit();
  const open = await play();
  check(open.s, true);
  compare(final, open.s);
  await close('returned ' + id);
}
async function cut() {
  const initial = JSON.parse(serialize(newGame(content, { hero: 'koala', seed: 33 }))) as GameState;
  await visit(initial);
  await p.waitForFunction(() => !!(window as any).__game.g.rt.cut);
  const held = await close('during intro');
  assert.equal(held.quests.prologue?.step ?? 0, 0);
  await visit();
  await p.waitForFunction(() => !!(window as any).__game.g.rt.cut);
  const result = await play();
  assert.equal(result.s.quests.prologue?.step, 1);
  const saved = await close('after intro');
  assert.equal(saved.quests.prologue?.step, 1);
  await visit();
  const again = await play();
  assert.equal(again.s.quests.prologue?.step, 1);
  compare(result.s, again.s);
  await close('returned to intro');
}
async function train() {
  const before = at('home2', 3);
  const platform = content.railway!.stations.find((st) => st.id === 'home')!.plat;
  Object.assign(before, { area: 'island', x: platform.x + 0.5, y: platform.y + 0.5, dir: 'left' });
  for (const f of ['site_north_bridge', 'site_east_bridge', 'slinky_bridge', 'site_footbridge', 'site_raft'])
    before.flags[f] = 1;
  const board = async () => {
    const start = await play();
    assert.equal(start.hint, 'train');
    await action();
    await p.waitForFunction(() => (window as any).__game.game.scene.getScene('UI').overlay?.stops?.length > 0);
    await sleep(400);
    await action();
    await p.waitForFunction(() => (window as any).__game.g.rt.train?.phase === 'ride');
    const riding = await read();
    assert.equal(riding.from, 'home');
    assert(riding.to && riding.to !== riding.from);
    return riding.to;
  };
  await visit(before);
  const initial = await play();
  await close('before train');
  await visit();
  const to = await board();
  const safe = await close('on train');
  assert.equal(safe.x, initial.s.x);
  assert.equal(safe.y, initial.s.y);
  compare(safe, initial.s);
  await visit();
  assert.equal(await board(), to);
  await p.waitForFunction(() => !(window as any).__game.g.rt.train, null, { timeout: 70000 });
  const arrival = await play();
  assert(Math.hypot(arrival.s.x - before.x, arrival.s.y - before.y) > 3);
  const saved = await close('after train to ' + to);
  await visit();
  const returned = await play();
  compare(saved, returned.s);
  assert(Math.hypot(returned.s.x - arrival.s.x, returned.s.y - arrival.s.y) < 0.1);
  await close('returned at ' + to);
}
async function fish() {
  const shore = at('home2', 3);
  Object.assign(shore, { area: 'island', x: 42.5, y: 77.5, dir: 'down' });
  shore.flags.site_jetty = 1;
  shore.taken.chest_jetty = 1;
  shore.pouch.fishing_rod = 1;
  shore.counts.pond_fed_day = shore.day + 1;
  shore.counts.pond_fed = 3;
  await visit(shore);
  const start = await play();
  assert.equal(start.hint, 'fish');
  await action();
  await p.waitForFunction(() => (window as any).__game.g.rt.fish?.st === 2, null, { timeout: 8000 });
  const id = await p.evaluate(() => (window as any).__game.g.rt.fish.fish as string);
  assert(content.fish[id]);
  await action();
  const landed = await read();
  assert.equal(landed.mode, 'fishing');
  assert.equal(count(landed.s, id), count(start.s, id) + 1);
  const saved = await close('caught ' + id);
  assert.equal(saved.v, SAVE_VERSION);
  assert.equal(count(saved, id), count(start.s, id) + 1);
  assert.equal(saved.counts.fish, (start.s.counts.fish ?? 0) + 1);
  assert(saved.stickers[id]);
  await visit();
  const resumed = await play();
  compare(saved, resumed.s);
  assert.equal(resumed.s.counts.fish, saved.counts.fish);
  assert.equal(resumed.s.stickers[id], saved.stickers[id]);
  await close('returned with ' + id);
}
async function faint() {
  // Reopen the snapshot that a player can leave behind on the carried-home card.
  const fallen = at('home2', 3);
  fallen.hp = 0;
  fallen.counts.carried = (fallen.counts.carried ?? 0) + 1;
  await visit(fallen);
  await p.waitForFunction(() => (window as any).__game.g.rt.card?.kind === 'carried');
  const awake = await play();
  assert.equal(awake.s.area, 'cottage');
  assert.equal(awake.s.hp, awake.s.maxHp);
  assert.equal(awake.s.day, fallen.day + 1);
  assert.equal(awake.s.counts.carried, fallen.counts.carried);
  assert.deepEqual(awake.s.bag, fallen.bag);
  assert.deepEqual(awake.s.quests.home2, fallen.quests.home2);
  const saved = await close('morning after faint');
  await visit();
  const resumed = await play();
  compare(saved, resumed.s);
  assert.equal(resumed.s.counts.carried, fallen.counts.carried);
  assert.equal(resumed.s.day, fallen.day + 1);
  await close('returned after faint');
}
try {
  const operations = {
    cut,
    placement: () => objective('home1', 2),
    handover: () => objective('home2', 3),
    train,
    fish,
    faint,
  };
  if (only) assert(Object.hasOwn(operations, only));
  for (const [name, operation] of Object.entries(operations)) if (!only || only === name) await operation();
  assert.deepEqual(errors, []);
  console.log('CHECKPOINT PASS', only || 'all', touch ? 'touch' : 'keyboard', legacy ? 'migrated' : 'current');
} finally {
  await browser.close();
}
