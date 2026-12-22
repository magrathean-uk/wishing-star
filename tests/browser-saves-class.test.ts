// A class player's saves: every save reaches the server however the answers fall between them, and play the server
// never took stays aside until a grown-up has looked at it.
import { afterEach, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const settle = () => vi.advanceTimersByTimeAsync(0);

async function browser(entries: Record<string, string> = {}) {
  vi.useFakeTimers();
  const values = new Map(Object.entries(entries));
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      values.set(key, value);
    },
    removeItem: (key: string) => values.delete(key),
  };
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('localStorage', store);
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  vi.stubGlobal('fetch', fetch);
  const { net, restoreSession } = await import('../src/game/net.ts');
  const save = await import('../src/game/save.ts');
  net.on = true;
  restoreSession('p1', 'synthetic-session');
  save.usePlayer('p1');
  return { save, fetch, values, store };
}

function game(day: number) {
  const g = newGame(content, { hero: 'koala', seed: 7 });
  g.rt.mode = 'play';
  g.rt.cut = null;
  g.s.day = day;
  return g;
}
/** A stored save with its lineage marker, from the writer given. */
const marked = (day: number, id: string, writer: string) =>
  JSON.stringify({
    ...JSON.parse(serialize(game(day))),
    __wsSave: { id, parent: '', anchor: id, home: '', emptyBase: '', writer, sequence: 1 },
  });

it('uploads every save when one lands between two acknowledgements', async () => {
  const { save, fetch } = await browser();
  const sent: { day: number; accept: () => void }[] = [];
  fetch.mockImplementation(
    (_url, init) =>
      new Promise((resolve) => {
        const body = JSON.parse(init.body as string) as { n: number; save: { day: number } };
        sent.push({ day: body.save.day, accept: () => resolve(Response.json({ ok: true, n: body.n })) });
      }),
  );
  const g = game(1);
  const play = (day: number) => {
    g.s.day = day;
    expect(save.saveNow(g, true)).toBe(true);
  };
  play(1);
  sent[0]!.accept();
  await settle();
  play(2);
  play(3);
  sent[1]!.accept();
  await settle();
  // day 3 is on its way now, and day 4 is saved before its answer comes
  play(4);
  sent[2]!.accept();
  await settle();
  sent[3]?.accept();
  await settle();
  play(5);
  sent[4]?.accept();
  await settle();
  expect(sent.map((s) => s.day)).toEqual([1, 2, 3, 4, 5]);
  expect(save.playerSaveStatus()).toBe('synced');
});

it.each([
  ['reads the record of an older build, which has no writer', { n: 1, revision: 'here' }, 1],
  ['refuses play that descends from something else', { n: 1, revision: 'there', writer: 'w-b', sequence: 1 }, 0],
  ['takes no writer from an older record as proof', { n: 1, revision: 'there' }, 0],
])('%s', async (_name, record, uploads) => {
  const { save, fetch } = await browser({
    ws_pl_p1: marked(2, 'here', 'w-a'),
    ws_pl_p1_n: '1',
    ws_pl_p1_base: '1',
    ws_pl_p1_base_revision: JSON.stringify(record),
  });
  fetch.mockResolvedValue(Response.json({ ok: true, n: 2 }));
  const g = save.loadSlot(content, 1, {}, false)!;
  g.rt.cut = null;
  g.s.day = 3;
  expect(save.saveNow(g, true)).toBe(true);
  await settle();
  expect(fetch).toHaveBeenCalledTimes(uploads);
});

/** This device holds `local`; the server has gone on to day 9 from another device. */
async function syncAfterPlayElsewhere(local: string, acknowledged: string, kept: Record<string, string>) {
  const page = await browser({
    ws_pl_p1: local,
    ws_pl_p1_n: '3',
    ws_pl_p1_base: '3',
    ws_pl_p1_base_revision: JSON.stringify({ n: 3, revision: acknowledged }),
    ...kept,
  });
  const theirs = JSON.parse(marked(9, 'elsewhere', 'w-other'));
  page.fetch.mockResolvedValue(Response.json({ n: 5, writer: 'w-other', save: theirs }));
  return page;
}

it('leaves the copy kept aside alone when the server already had this device’s game', async () => {
  const fork = marked(4, 'unsent', 'w-old');
  const { save, values } = await syncAfterPlayElsewhere(marked(5, 'known', 'w-a'), 'known', { ws_pl_p1_fork: fork });
  expect(await save.syncPlayer()).toBe('ok');
  expect(JSON.parse(values.get('ws_pl_p1')!).day).toBe(9);
  expect(values.get('ws_pl_p1_fork')).toBe(fork);
  expect(values.has('ws_pl_p1_fork_2')).toBe(false);
});

it('keeps an earlier copy beside a new one, with the newest under the first name', async () => {
  const fork = marked(4, 'unsent', 'w-old');
  const local = marked(6, 'also-unsent', 'w-a');
  const { save, values } = await syncAfterPlayElsewhere(local, 'known', { ws_pl_p1_fork: fork });
  expect(await save.syncPlayer()).toBe('ok');
  expect(values.get('ws_pl_p1_fork')).toBe(local);
  expect(values.get('ws_pl_p1_fork_2')).toBe(fork);
});

it('keeps this device’s game when an older copy was put back on the server', async () => {
  const local = marked(5, 'known', 'w-a');
  const { save, fetch, values } = await syncAfterPlayElsewhere(local, 'known', {});
  const older = JSON.parse(marked(2, 'put-back', 'w-other'));
  fetch.mockResolvedValue(Response.json({ n: 2, writer: 'w-other', save: older }));
  expect(await save.syncPlayer()).toBe('ok');
  expect(JSON.parse(values.get('ws_pl_p1')!).day).toBe(2);
  expect(values.get('ws_pl_p1_fork')).toBe(local);
});

it('leaves the copies kept aside as they were when a new one does not fit', async () => {
  // spaces after the JSON only make a copy longer
  const kept = {
    ws_pl_p1_fork: marked(4, 'one', 'w-one') + ' '.repeat(500),
    ws_pl_p1_fork_2: marked(3, 'two', 'w-two'),
    ws_pl_p1_fork_3: marked(2, 'three', 'w-three') + ' '.repeat(100),
  };
  const local = marked(6, 'unsent', 'w-a') + ' '.repeat(2000);
  const { save, values, store } = await syncAfterPlayElsewhere(local, 'known', kept);
  const room = Object.values(kept).join('').length;
  const write = store.setItem;
  const written: string[] = [];
  store.setItem = (key, value) => {
    if (key in kept) {
      const others = Object.keys(kept).filter((k) => k !== key);
      const used = others.reduce((sum, k) => sum + (values.get(k)?.length ?? 0), 0);
      if (used + value.length > room) throw new Error('QuotaExceededError');
      written.push(key);
    }
    write(key, value);
  };
  expect(await save.syncPlayer()).toBe('ok');
  // the second-oldest did move, and was then moved back
  expect(written).toEqual(['ws_pl_p1_fork_3', 'ws_pl_p1_fork_3']);
  for (const [key, text] of Object.entries(kept)) expect(values.get(key)).toBe(text);
});

it.each([
  ['beside the other one when all three fit in the end', 0, true],
  ['before a second copy of the other one when they do not', 300, false],
])('keeps the newest earlier copy %s', async (_name, longer, bothFit) => {
  // the first copy is too long to move while the other two are still in place
  const kept = {
    ws_pl_p1_fork: marked(4, 'one', 'w-one') + ' '.repeat(500),
    ws_pl_p1_fork_2: marked(3, 'two', 'w-two'),
    ws_pl_p1_fork_3: marked(2, 'three', 'w-three') + ' '.repeat(100),
  };
  const local = marked(6, 'unsent', 'w-a') + ' '.repeat(longer);
  const { save, values, store } = await syncAfterPlayElsewhere(local, 'known', kept);
  const room = Object.values(kept).join('').length;
  const write = store.setItem;
  let refused = 0;
  store.setItem = (key, value) => {
    if (key in kept) {
      const others = Object.keys(kept).filter((k) => k !== key);
      const used = others.reduce((sum, k) => sum + (values.get(k)?.length ?? 0), 0);
      if (used + value.length > room) {
        refused++;
        throw new Error('QuotaExceededError');
      }
    }
    write(key, value);
  };
  expect(await save.syncPlayer()).toBe('ok');
  expect(refused).toBe(bothFit ? 1 : 2);
  expect(values.get('ws_pl_p1_fork')).toBe(local);
  expect(values.get('ws_pl_p1_fork_2')).toBe(kept.ws_pl_p1_fork);
  expect(values.get('ws_pl_p1_fork_3')).toBe(bothFit ? kept.ws_pl_p1_fork_2 : undefined);
});

it('puts the extra copies back when giving them up made no room', async () => {
  const kept = {
    ws_pl_p1_fork: marked(4, 'one', 'w-one'),
    ws_pl_p1_fork_2: marked(3, 'two', 'w-two'),
    ws_pl_p1_fork_3: marked(2, 'three', 'w-three'),
  };
  const { save, fetch, values, store } = await browser(kept);
  fetch.mockResolvedValue(Response.json({ ok: true, n: 1 }));
  const write = store.setItem;
  store.setItem = (key, value) => {
    if (key === 'ws_pl_p1_tmp') throw new Error('QuotaExceededError');
    write(key, value);
  };
  save.saveNow(game(7), true);
  expect(values.has('ws_pl_p1')).toBe(false);
  for (const [key, text] of Object.entries(kept)) expect(values.get(key)).toBe(text);
});

it('gives up the oldest extra copy when the store has no room for the game being played', async () => {
  const { save, fetch, values, store } = await browser({
    ws_pl_p1_fork: marked(4, 'one', 'w-one'),
    ws_pl_p1_fork_2: marked(3, 'two', 'w-two'),
    ws_pl_p1_fork_3: marked(2, 'three', 'w-three'),
  });
  fetch.mockResolvedValue(Response.json({ ok: true, n: 1 }));
  const write = store.setItem;
  store.setItem = (key, value) => {
    if (key === 'ws_pl_p1_tmp' && values.has('ws_pl_p1_fork_3')) throw new Error('QuotaExceededError');
    write(key, value);
  };
  expect(save.saveNow(game(7), true)).toBe(true);
  expect(JSON.parse(values.get('ws_pl_p1')!).day).toBe(7);
  expect(values.has('ws_pl_p1_fork')).toBe(true);
  expect(values.has('ws_pl_p1_fork_2')).toBe(true);
  expect(values.has('ws_pl_p1_fork_3')).toBe(false);
});
