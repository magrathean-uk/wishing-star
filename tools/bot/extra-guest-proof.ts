// Disposable hosted roster: a separately provisioned guest, restart and account separation.
import { randomBytes, scryptSync } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { strict as assert } from 'node:assert';
import type { Page } from '@playwright/test';
import { startPlayers, greeting } from './players-server.ts';
import { launch, pressesToWalk, sleep, startNewGame, tap, waitFor } from './lib.ts';

const arg = (n: string, d: string) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1]! : d);
const port = Number(arg('--port', '47711'));
const url = `http://127.0.0.1:${port}/`;
const { work, pw, stop, restart } = await startPlayers(resolve(arg('--dist', 'dist')), port);
const password = randomBytes(2).toString('hex');
const salt = randomBytes(16).toString('hex');
const playersFile = join(work, 'data/players.json');
const players = JSON.parse(readFileSync(playersFile, 'utf8'));
assert.equal(Object.keys(players).length, 11);
players.presenter = { salt, hash: scryptSync(password, salt, 32).toString('hex') };
writeFileSync(playersFile, JSON.stringify(players));
const title = (page: Page) =>
  page.evaluate(() => {
    const t = (window as any).__game.game.scene.getScene('Title');
    const texts: string[] = [];
    const walk = (list: any[]) => {
      for (const o of list) {
        if (o.type === 'Text' && o.visible) texts.push(o.text);
        if (o.type === 'Container' && o.visible) walk(o.list);
      }
    };
    walk(t.children.list);
    return { mode: t.mode, step: t.picker?.step, sel: t.picker?.sel, texts, items: t.items };
  });
async function mode(page: Page, expected: string) {
  await waitFor(page, () => String((window as any).__game?.scene ?? '').includes('Title'), 'title scene', 30000);
  await waitFor(
    page,
    new Function(
      `return window.__game?.game.scene.getScene('Title').mode === ${JSON.stringify(expected)}`,
    ) as () => boolean,
    expected,
    30000,
  );
  await page.locator('canvas').first().focus();
  await sleep(500);
}
async function login(page: Page, row: number, pass: string) {
  await mode(page, 'who');
  for (let i = 0; i < row; i++) await tap(page, 'ArrowDown');
  assert.equal((await title(page)).sel, row);
  await tap(page, 'Space');
  await waitFor(page, () => (window as any).__game.game.scene.getScene('Title').picker?.step === 'pass', 'password');
  for (const ch of pass) await tap(page, ch, 40, 60);
  await tap(page, 'Enter');
  await mode(page, 'menu');
}
async function personalScreens(page: Page, hero: boolean) {
  await page.evaluate(() => {
    const game = (window as any).__game;
    if (!game.g.s.heroes.includes('ellie')) game.g.s.heroes.push('ellie');
    game.game.scene.getScene('UI').open('mirror');
  });
  await sleep(500);
  const mirror = await page.evaluate(() => {
    const o = (window as any).__game.game.scene.getScene('UI').overlay;
    return { ids: o.ids as string[], names: o.names.map((t: any) => t.text as string) };
  });
  assert.equal(mirror.ids.includes('ellie'), hero);
  assert.equal(
    mirror.names.some((name: string) => name.includes('Test hero')),
    hero,
  );
  await page.evaluate(() => {
    const ui = (window as any).__game.game.scene.getScene('UI');
    ui.closeOverlay(true);
    (window as any).__game.g.c.strings['kind:dad_finale:1'] = 'Neutral synthetic letter marker';
    ui.open('letter', 'dad_finale');
  });
  await sleep(500);
  const letter = await page.evaluate(() => {
    const ui = (window as any).__game.game.scene.getScene('UI');
    const o = ui.overlay;
    return {
      pages: o.pages as string[],
      rendered: o.dyn.filter((x: any) => x.type === 'Text' && x.visible).map((x: any) => x.text as string),
    };
  });
  assert.equal(letter.pages.includes('Personal synthetic letter marker'), hero);
  assert.equal(letter.rendered.includes('Personal synthetic letter marker'), hero);
  assert.equal(letter.pages.includes('Neutral synthetic letter marker'), !hero);
  assert.equal(letter.rendered.includes('Neutral synthetic letter marker'), !hero);
  if (!hero) assert(letter.pages.length > 0 && letter.rendered.some((x: string) => x === letter.pages[0]));
  await page.evaluate(() => (window as any).__game.game.scene.getScene('UI').closeOverlay(true));
}
try {
  await restart();
  const roster = await fetch(`${url}api/players`).then((r) => r.json());
  assert.equal(roster.players.length, 12);
  assert.deepEqual(roster.players.at(-1), { id: 'presenter', label: 'Presenter' });
  const a = await launch('chromium', { width: 1920, height: 1080 });
  await a.page.goto(url);
  await mode(a.page, 'who');
  assert((await title(a.page)).texts.some((s: string) => s.endsWith('Presenter')));
  await login(a.page, 11, password);
  assert((await title(a.page)).texts.includes('Merry Christmas!'));
  assert.equal(
    await a.page.evaluate(() =>
      fetch('personal.json', { headers: { Authorization: `Bearer ${localStorage.getItem('ws_token')}` } }).then(
        (r) => r.status,
      ),
    ),
    401,
  );
  await startNewGame(a.page, 'koala');
  await waitFor(a.page, () => (window as any).__game.g.s.quests.prologue?.step >= 1, 'opening to begin', 30000);
  await pressesToWalk(a.page);
  await a.page.keyboard.down('ArrowRight');
  await sleep(1500);
  await a.page.keyboard.up('ArrowRight');
  await sleep(7000);
  await pressesToWalk(a.page);
  await waitFor(a.page, () => !(window as any).__game.g.rt.cut, 'story scene to finish', 30000);
  await tap(a.page, 'KeyP', 60, 600);
  await waitFor(a.page, () => !!(window as any).__game.game.scene.getScene('UI').overlay, 'pause menu', 10000);
  await tap(a.page, 'ArrowDown', 60, 200);
  assert.equal(await a.page.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay.sel), 1);
  await tap(a.page, 'Space', 60, 500);
  await sleep(3000);
  if (!existsSync(join(work, 'data/saves/presenter.json'))) {
    console.log('No guest server save; local keys:', await a.page.evaluate(() => Object.keys(localStorage)));
    console.log(
      'Game status:',
      await a.page.evaluate(() => ({ scene: (window as any).__game.scene, player: localStorage.getItem('ws_player') })),
    );
  }
  const guest = JSON.parse(readFileSync(join(work, 'data/saves/presenter.json'), 'utf8'));
  assert(guest.save && guest.n > 0);
  await a.page.close();
  await restart();
  const returning = await a.ctx.newPage();
  await returning.goto(url);
  await mode(returning, 'menu');
  assert.equal((await title(returning)).items[0], 'Continue');
  await tap(returning, 'Space');
  await waitFor(
    returning,
    () => !!(window as any).__game?.g && String((window as any).__game.scene).includes('World'),
    'world',
    30000,
  );
  const state = await returning.evaluate(() => {
    const s = (window as any).__game.g.s;
    return { area: s.area, x: s.x, y: s.y };
  });
  assert.equal(state.area, guest.save.area);
  assert(Math.hypot(state.x - guest.save.x, state.y - guest.save.y) < 3);
  await personalScreens(returning, false);
  assert(await returning.evaluate(() => !!localStorage.getItem('ws_pl_presenter')));
  const sibling = await a.ctx.newPage();
  await sibling.goto(url);
  await mode(sibling, 'menu');
  assert((await title(sibling)).texts.includes('Merry Christmas!'));
  const fresh = await launch('chromium', { width: 1920, height: 1080 });
  await fresh.page.goto(url);
  await login(fresh.page, 11, password);
  assert.equal((await title(fresh.page)).items[0], 'Continue');
  await tap(fresh.page, 'Space');
  await waitFor(
    fresh.page,
    () => !!(window as any).__game?.g && String((window as any).__game.scene).includes('World'),
    'fresh world',
    30000,
  );
  const freshState = await fresh.page.evaluate(() => {
    const s = (window as any).__game.g.s;
    return { area: s.area, x: s.x, y: s.y };
  });
  assert.equal(freshState.area, guest.save.area);
  assert(Math.hypot(freshState.x - guest.save.x, freshState.y - guest.save.y) < 3);
  assert(await fresh.page.evaluate(() => !!localStorage.getItem('ws_pl_presenter')));
  await fresh.close();
  await returning.goto(url);
  await mode(returning, 'menu');
  for (let i = 0; i < 6; i++) {
    const selected = await returning.evaluate(() => {
      const t = (window as any).__game.game.scene.getScene('Title');
      return t.items[t.sel];
    });
    if (selected === 'Change player') break;
    await tap(returning, 'ArrowDown');
  }
  await tap(returning, 'Space');
  await mode(returning, 'who');
  assert.equal(await returning.evaluate(() => localStorage.getItem('ws_token')), null);
  await login(returning, 0, pw.hero!);
  assert((await title(returning)).texts.includes(greeting));
  await sibling.reload();
  await mode(sibling, 'menu');
  assert((await title(sibling)).texts.includes(greeting));
  assert.equal(await sibling.evaluate(() => localStorage.getItem('ws_player')), 'hero');
  await sibling.close();
  assert.equal(
    await returning.evaluate(() =>
      fetch('personal.json', { headers: { Authorization: `Bearer ${localStorage.getItem('ws_token')}` } }).then(
        (r) => r.status,
      ),
    ),
    200,
  );
  await startNewGame(returning, 'koala');
  await waitFor(returning, () => (window as any).__game.g.s.quests.prologue?.step >= 1, 'hero opening', 30000);
  await pressesToWalk(returning);
  await personalScreens(returning, true);
  await a.close();
  console.log('EXTRA GUEST OK: 12 rows, separate login, guest save, restart, return and account switch');
} finally {
  await stop();
}
