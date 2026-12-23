// Continuous keyboard play on an unmodified local build. Start in a fresh
// context. No teleport, debug command, reward grant, input queue or clock edit.
// node tools/bot/story.ts --url http://127.0.0.1:<port>/ [--reverse] [--early] [--small]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { build } from 'vite';
import { chromium, webkit } from '@playwright/test';
import type { Cmd, Input, MiniRt } from '../../src/core/types.ts';
import { POLICY, Rng } from '../check/kidbot.ts';
import { GPU_ARGS, openTitle, sleep, startNewGame, tap, waitTitleMenu } from './lib.ts';
import type { Status } from './story-input.ts';

const arg = (flag: string) => process.argv.includes(flag);
const url = process.argv[process.argv.indexOf('--url') + 1];
if (!url || !arg('--url') || new URL(url).hostname !== '127.0.0.1') throw Error('Pass a local preview URL');
const reverse = arg('--reverse');
const from = arg('--from') ? process.argv[process.argv.indexOf('--from') + 1] : undefined;
const out = arg('--out') ? process.argv[process.argv.indexOf('--out') + 1] : undefined;
if (out) mkdirSync(out, { recursive: true });
const bundle = await build({
  configFile: false,
  logLevel: 'error',
  publicDir: false,
  build: {
    lib: { entry: resolve(import.meta.dirname, 'story-input.ts'), name: 'StoryInput', formats: ['iife'] },
    write: false,
    minify: false,
  },
});
const output = Array.isArray(bundle) ? bundle[0] : bundle;
if (!output || !('output' in output)) throw Error('Failed to compile planner');
const source = output.output.find((item) => item.type === 'chunk');
if (source?.type !== 'chunk') throw Error('No planner module');

const browser = arg('--webkit')
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome', args: [...GPU_ARGS, '--mute-audio'] });
const page = await browser.newPage({
  // Without a graphics card the full size draws too few frames a second to steer by.
  viewport: arg('--small') ? { width: 640, height: 360 } : { width: 1280, height: 720 },
  reducedMotion: 'reduce',
  storageState: from
    ? {
        cookies: [],
        origins: [
          { origin: new URL(url).origin, localStorage: [{ name: 'ws_save_1', value: readFileSync(from, 'utf8') }] },
        ],
      }
    : undefined,
});
page.on('crash', () => console.error('Renderer crashed'));
if (arg('--webkit'))
  await page.addInitScript(() => {
    localStorage.setItem('ws_music', '0');
    localStorage.setItem('ws_sound', '0');
  });
console.log('Browser', browser.browserType().name(), browser.version());
page.on('close', () => console.log('Page closed'));
browser.on('disconnected', () => console.log('Browser disconnected'));
const errors: string[] = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.error('Page error', e.message);
});
const held = new Set<string>();
const start = Date.now();
const log = (...parts: unknown[]) => console.log(Math.floor((Date.now() - start) / 1000), ...parts);
let presses = 0;
async function hold(keys: string[] = []) {
  for (const key of held)
    if (!keys.includes(key)) {
      await page.keyboard.up(key);
      held.delete(key);
    }
  for (const key of keys)
    if (!held.has(key)) {
      await page.keyboard.down(key);
      held.add(key);
      presses++;
    }
}
async function key(k: string, ms = 95) {
  await hold();
  presses++;
  await tap(page, k, 65, ms);
}
function keys(input: Input) {
  const out = [];
  if (input.mx) out.push(input.mx > 0 ? 'ArrowRight' : 'ArrowLeft');
  if (input.my) out.push(input.my > 0 ? 'ArrowDown' : 'ArrowUp');
  if (input.act || input.hold) out.push('Space');
  if (input.use) out.push('KeyR');
  if (input.back || input.fire || input.holdX) out.push('KeyX');
  return out;
}
const menu = () =>
  page.evaluate(() => {
    const game = (window as any).__game;
    const m = game.game.scene.getScene('UI').overlay;
    const g = game.g;
    const b = g.rt.build;
    return {
      open: !!m,
      sel: m?.sel as number,
      ask: !!m?.ask,
      tab: m?.tab,
      zone: m?.zone,
      held: m?.held,
      ids: m?.ids as string[] | undefined,
      letter: m?.open as string | undefined,
      list: m?.list?.map((e: any) => (typeof e === 'string' ? e : e?.at)) as (number | string)[] | undefined,
      props: m
        ? Object.keys(m)
            .filter((k) => !['ui', 'keys', 'root', 'rx', 'ry'].includes(k))
            .join(',')
        : '',
      b: b
        ? {
            x: b.cx,
            y: b.cy,
            sel: b.sel,
            items: [...new Set(g.s.bag.filter((v: any) => v && g.c.items[v.id]?.place).map((v: any) => v.id))],
          }
        : null,
    };
  });
async function select(index: number, bag = false) {
  assert(index >= 0, 'Option unavailable');
  const pos = (i: number) => (i < 8 ? [0, i] : [1 + Math.floor((i - 8) / 9), (i - 8) % 9]);
  for (let j = 0; j < 65; j++) {
    const m = await menu();
    if (!m.open) return false;
    if (m.sel === index) return true;
    assert(Number.isInteger(m.sel), 'No active menu selection');
    if (bag) {
      const [a, b] = pos(m.sel),
        [c, d] = pos(index);
      await key(a !== c ? (a! < c! ? 'ArrowDown' : 'ArrowUp') : b! < d! ? 'ArrowRight' : 'ArrowLeft');
    } else await key(m.sel < index ? 'ArrowDown' : 'ArrowUp');
  }
  throw Error('Menu selection stalled');
}
async function choose() {
  await key('Space');
  if ((await menu()).ask) {
    await key('ArrowDown');
    await key('Space');
  }
}
async function command(c: Cmd) {
  log('command', JSON.stringify(c));
  switch (c.c) {
    case 'hot':
      await key('Digit' + (c.i + 1));
      return;
    case 'read':
      return;
    case 'craft': {
      await key('KeyE');
      let m = await menu();
      for (let i = 0; i < 8 && m.list && !m.list.includes(c.recipe) && typeof m.tab === 'number'; i++) {
        await key('ArrowRight');
        m = await menu();
      }
      if (!m.list?.includes(c.recipe)) {
        log('No recipe', m.props, m.list);
        if (m.open) await key('KeyX');
        return;
      }
      for (let i = 0; i < (c.times ?? 1); i++) {
        const index = (await menu()).list?.indexOf(c.recipe) ?? -1;
        if (index < 0 || !(await select(index))) break;
        await choose();
      }
      break;
    }
    case 'place': {
      await key('KeyB');
      for (let n = 0; n < 55; n++) {
        const b = (await menu()).b;
        if (!b) return;
        const index = b.items.indexOf(c.item);
        if (index < 0) break;
        if (b.sel !== index) await key(b.sel < index ? 'KeyE' : 'KeyQ');
        else if (b.x !== c.x) await key(b.x < c.x ? 'ArrowRight' : 'ArrowLeft');
        else if (b.y !== c.y) await key(b.y < c.y ? 'ArrowDown' : 'ArrowUp');
        else {
          await key('Space');
          break;
        }
      }
      if ((await menu()).b) await key('KeyB');
      return;
    }
    case 'wear': {
      const wearing = () =>
        page.evaluate((item) => Object.values((window as any).__game.g.s.gear).includes(item), c.item);
      if (await wearing()) return;
      if (await page.evaluate((item) => (window as any).__game.g.rt.ask === item, c.item)) {
        await sleep(500);
        await key('Space');
        if (await wearing()) return;
      }
      for (let i = 0; i < 4; i++) {
        await key('KeyE');
        if ((await menu()).zone === 'bag') break;
        if ((await menu()).open) await key('KeyX');
        await tap(page, ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp'][i]!, 530, 120);
      }
      if ((await menu()).zone !== 'bag') return;
      await key('KeyQ');
      for (let n = 0; n < 15; n++) {
        const { item, col, row, lcol } = await page.evaluate((wanted) => {
          const gear = (window as any).__game.game.scene.getScene('UI').overlay;
          return { item: gear?.list?.indexOf(wanted) ?? -1, col: gear?.col, row: gear?.row, lcol: gear?.lcol };
        }, c.item);
        if (item < 0) break;
        if (col !== 2) await key('ArrowRight');
        else if (row !== Math.floor(item / 5)) await key('ArrowDown');
        else if (lcol !== item % 5) await key(lcol < item % 5 ? 'ArrowRight' : 'ArrowLeft');
        else {
          await key('Space');
          break;
        }
      }
      break;
    }
    case 'upgrade': {
      await key('KeyE');
      await key('KeyQ');
      const m = await menu();
      if (m.ids?.includes(c.item) && (await select(m.ids.indexOf(c.item)))) await choose();
      break;
    }
    case 'move':
    case 'drop': {
      await key('KeyE');
      if ((await menu()).zone !== 'bag') break;
      if (c.c === 'drop') {
        await select(c.slot, true);
        await key('KeyG');
      } else {
        await select(c.from, true);
        await key('Space');
        await select(c.to, true);
        await key('Space');
      }
      break;
    }
    case 'buy':
    case 'sell': {
      if (!(await menu()).open) await key('Space');
      // the wandering trader says a word before the shop opens
      for (let i = 0; i < 6 && !(await menu()).open; i++) await key('Space', 250);
      if ((await menu()).tab !== c.c) await key('ArrowRight');
      for (let i = 0; i < (c.n ?? 1); i++) {
        const j = (await menu()).list?.indexOf(c.c === 'sell' ? c.slot : c.i) ?? -1;
        if (j < 0 || !(await select(j))) break;
        await choose();
      }
      break;
    }
    default:
      throw Error('Unhandled menu ' + JSON.stringify(c));
  }
  if ((await menu()).open) await key('KeyX');
}
async function overlay(phase: string | undefined) {
  const m = await menu();
  if (!m.open) return;
  if (phase) {
    if (phase === 'photo') {
      for (let i = 0; i < 5; i++) {
        await key('Space');
        if (i < 4) await key('ArrowRight');
      }
    } else await key('Space', 220);
    return;
  }
  if (m.letter || (m.ids?.length && m.props.includes('pages'))) {
    await key('Space');
    return;
  }
  log('close menu', m.props, m.sel);
  await key('KeyX', 160);
}
const rng = new Rng(7);
let mem: Record<string, number> = {};
async function mini() {
  const m = (await page.evaluate(() => {
    const m = (window as any).__game.g.rt.mini;
    return m ? JSON.parse(JSON.stringify(m)) : null;
  })) as MiniRt | null;
  if (!m) return;
  if (m.st === 0 || m.st === 2) {
    mem = {};
    await key('Space', 200);
    return;
  }
  const action = POLICY[m.game];
  assert(action, 'no policy for ' + m.game);
  const inp: Input = { mx: 0, my: 0, act: false, hold: false, back: false, use: false, emote: false, cmd: null };
  action({ m, obs: m, rng, mem, inp, careful: true, oops: () => false });
  await hold(keys(inp));
}
const order: string[] = [];
const phases = new Set<string>();
let main = '',
  why = '',
  activity = '',
  stale = Date.now(),
  heartbeat = 0;
const sinceStart = () => Date.now() - start;
let movement = { x: 0, y: 0, at: 0 };
let replan = false;
let recoveries = 0;
// A long run can be steered without changing the state or reloading a save.
// With --assist, type a key and optional hold in ms. 'auto' resumes planning.
const commands: string[] = [];
const consoleInput = arg('--assist') ? createInterface({ input: process.stdin }) : undefined;
consoleInput?.on('line', (line) => commands.push(line.trim()));
let manual = false;
async function steer(reason: string) {
  if (!consoleInput) throw Error(reason);
  manual = true;
  await hold();
  log('Waiting for keyboard input', reason);
  if (out) await page.screenshot({ path: resolve(out, 'paused.png') });
}
try {
  await openTitle(page, url);
  if (from) {
    log('Resuming a synthetic checkpoint. This run cannot establish continuous play.');
    await waitTitleMenu(page);
    await key('Space');
    await page.waitForFunction(() => !!(window as any).__game.g);
  } else await startNewGame(page, 'koala');
  await page.addScriptTag({ content: source.code });
  await page.evaluate((rev) => {
    const w = window as any;
    w.advise = w.StoryInput.route(rev);
  }, reverse);
  while (true) {
    if (manual || commands.length) {
      if (sinceStart() > 4 * 60 * 60 * 1000) throw Error('Run time exceeded');
      if (!commands.length) {
        await sleep(250);
        continue;
      }
      const [k, ms] = commands.shift()!.split(/\s+/);
      if (k === 'auto') {
        log('Resume planning');
        await page.evaluate((rev) => {
          const w = window as any;
          w.advise = w.StoryInput.route(rev);
        }, reverse);
        manual = false;
        recoveries = 0;
        stale = Date.now();
        continue;
      }
      if (k && /^(Arrow(Left|Right|Up|Down)|Space|Enter|Escape|Key[A-Z]|Digit[1-8])$/.test(k)) {
        log('Keyboard intervention', k, ms);
        presses++;
        await hold();
        await tap(page, k, Math.max(50, Math.min(5000, Number(ms) || 100)), 200);
      }
      await steer('manual');
      continue;
    }
    const s: Status = await page.evaluate(async (again) => {
      await new Promise<void>((ok) => requestAnimationFrame(() => ok()));
      return (window as any).advise(again);
    }, replan);
    replan = false;
    if (s.error) {
      await steer(s.error);
      continue;
    }
    if (s.main !== main) {
      log('progress', s.main, s.shards, s.crafted);
      for (const chapter of ['ch1', 'ch2'])
        if (!order.includes(chapter) && s.main.includes(chapter + '=ok')) order.push(chapter);
      main = s.main;
      stale = Date.now();
      if (out) {
        const stored = await page.evaluate(() => localStorage.getItem('ws_save_1'));
        if (stored) writeFileSync(resolve(out, s.tick + '.json'), stored);
      }
    }
    if (s.phase) phases.add(s.phase);
    const now = s.mode + (s.phase ?? s.mini ?? '');
    if (s.why !== why || activity !== now || sinceStart() - heartbeat > 15000) {
      log(s.tick, now, s.why, s.area, s.x, s.y, s.dir, s.hint, 'hp', s.hp, 'day', s.day, s.time, 'tasks', s.decisions);
      activity = now;
      why = s.why;
      heartbeat = sinceStart();
    }
    if (sinceStart() > 4 * 60 * 60 * 1000 || Date.now() - stale > 20 * 60 * 1000) throw Error('Route stalled');
    if (arg('--early') && order.length === 2 && main.includes('ch3=') && s.mode === 'play') {
      assert.equal(s.shards, 2);
      assert(s.crafted > 0);
      assert(main.includes('home2=ok'));
      break;
    }
    if (s.post && s.present && !s.pending && s.mode === 'play') {
      assert(s.gotPhoto);
      assert(phases.has('credits'));
      assert(phases.has('letter'));
      assert.equal(s.shards, 7);
      break;
    }
    if (s.repeat) continue;
    const walking = s.mode === 'play' && (s.input?.mx || s.input?.my);
    if (!walking || Math.hypot(s.x - movement.x, s.y - movement.y) > 0.35) {
      movement = { x: s.x, y: s.y, at: Date.now() };
      recoveries = 0;
    } else if (Date.now() - movement.at > 2800) {
      log('Movement stopped', s.area, s.x, s.y, s.why, 'held', [...held], 'observed', s.observed);
      if (++recoveries > 4) {
        await steer('Movement did not resume');
        continue;
      }
      await hold();
      for (const key of ['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp']) await page.keyboard.up(key);
      // Back away from a corner, then let the planner find a fresh route.
      if (s.input?.mx) await tap(page, s.input.mx < 0 ? 'ArrowRight' : 'ArrowLeft', 260, 50);
      if (s.input?.my) await tap(page, s.input.my < 0 ? 'ArrowDown' : 'ArrowUp', 260, 50);
      movement.at = Date.now();
      replan = true;
      continue;
    }
    if (s.input?.cmd) {
      await hold();
      try {
        await command(s.input.cmd);
      } catch (error) {
        await steer(String(error));
      }
      continue;
    }
    switch (s.mode) {
      case 'menu':
        await hold();
        await overlay(s.phase);
        break;
      case 'mini':
        await mini();
        break;
      case 'talk':
      case 'card':
        await key('Space', 135);
        break;
      case 'fishing':
        if (s.hook === 2) await key('Space');
        else await hold();
        break;
      case 'build':
        await key('KeyB');
        break;
      case 'play':
        if (s.ask) await key('Space');
        // an arrow that is still down when the line goes out counts as walking away
        else if (s.input?.act && s.why?.startsWith('fish')) await key('Space');
        else await hold(s.input ? keys(s.input) : []);
        break;
      default:
        await hold();
    }
  }
  await hold();
  if (!from) assert.deepEqual(order, reverse ? ['ch2', 'ch1'] : ['ch1', 'ch2']);
  await key('KeyP', 400);
  await page.waitForFunction(() => (window as any).__game.game.scene.getScene('UI').overlay?.mode === 'main');
  await key('ArrowDown', 230);
  await key('Space', 400);
  assert.equal(
    await page.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay?.note?.text),
    'Saved in this browser.',
  );
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ws_save_1')!));
  if (out) writeFileSync(resolve(out, 'return.json'), JSON.stringify(saved));
  if (!arg('--early')) {
    for (const id of [
      'prologue',
      'ch1',
      'ch2',
      'ch3',
      'ch4',
      'ch5',
      'ch6',
      'ch7',
      'home1',
      'home2',
      'home3',
      'home4',
      'finale',
    ])
      assert(saved.quests[id].done, id);
    assert(saved.flags.tree_lit && saved.flags.postgame);
    assert(saved.quests.sq_tree_present);
    for (const expected of ['letter', 'photo', 'snap', 'credits']) assert(phases.has(expected), expected);
  }
  const next = await browser.newPage({ storageState: await page.context().storageState() });
  await page.context().close();
  await openTitle(next, url);
  await waitTitleMenu(next);
  await tap(next, 'Space');
  await next.waitForFunction(() => !!(window as any).__game?.g);
  await sleep(1300);
  const returned = await next.evaluate(() => (window as any).__game.g.s);
  for (const k of ['day', 'area', 'shards', 'emeralds', 'gear', 'bag', 'placed', 'quests', 'photos'])
    assert.deepEqual(returned[k], saved[k], k);
  await next.close();
  assert.deepEqual(errors, []);
  log(from ? 'RESUMED PASS' : 'KEYBOARD PASS', main, presses, [...phases]);
} finally {
  consoleInput?.close();
  await browser.close();
}
