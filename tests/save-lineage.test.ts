// The one rule for which save descends from which. It used to be written three times: for the slots and the home copy,
// for the class upload, and for the class sync at the title. The copies disagreed in the cases of the first table.
import { afterEach, expect, it, vi } from 'vitest';
import { load, serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import {
  contains,
  descends,
  newest,
  readRevision,
  relation,
  revisionOf,
  type SaveRevision,
  stampRevision,
} from '../src/game/saves/lineage.ts';

type Marker = NonNullable<SaveRevision>;
const revision = (links: Partial<Marker> = {}): Marker => ({
  id: 'mine',
  parent: 'unknown-parent',
  anchor: 'unknown-anchor',
  home: '',
  emptyBase: '',
  emptyRoot: '',
  uploadRoot: '',
  writer: 'w-page',
  sequence: 9,
  ...links,
});
const other = (links: Partial<Marker> = {}) =>
  revision({ id: 'theirs', parent: '', anchor: '', writer: 'w-other', sequence: 2, ...links });

// [case, the save, the other one, the answer now, what each copy said: slots, class upload, class sync]
const disagreed: [string, Marker, Marker, ReturnType<typeof relation>, [boolean, boolean, boolean]][] = [
  ['the very same save', revision({ id: 'theirs' }), other(), 'same', [false, true, false]],
  [
    'names it as the last one the home server had',
    revision({ home: 'theirs' }),
    other(),
    'descends',
    [true, false, false],
  ],
  [
    'names it as the first save of a new game',
    revision({ emptyBase: '"e"', emptyRoot: 'theirs' }),
    other(),
    'descends',
    [true, false, false],
  ],
  [
    'only a higher count under the name of a device, from an old build',
    revision({ writer: 'device-1' }),
    other({ writer: 'device-1' }),
    'apart',
    [true, false, false],
  ],
];
it.each(disagreed)('settles a case in which the three copies disagreed: %s', (_name, save, theirs, answer, before) => {
  expect(new Set(before).size).toBe(2);
  expect(relation(save, theirs)).toBe(answer);
  expect(descends(save, theirs)).toBe(answer === 'descends');
  expect(contains(save, theirs)).toBe(answer !== 'apart');
});

it.each<[string, Marker, Marker, ReturnType<typeof relation>]>([
  ['its parent', revision({ parent: 'theirs' }), other(), 'descends'],
  ['its anchor', revision({ anchor: 'theirs' }), other(), 'descends'],
  ['the first save without an answer', revision({ firstPending: 'theirs' }), other(), 'descends'],
  ['the last save of the page before', revision({ handover: 'theirs' }), other(), 'descends'],
  ['the oldest save not yet confirmed', revision({ uploadRoot: 'theirs' }), other(), 'descends'],
  ['an earlier save of the same page', revision(), other({ writer: 'w-page', sequence: 8 }), 'descends'],
  ['a later save of the same page', revision(), other({ writer: 'w-page', sequence: 10 }), 'apart'],
  ['the same count of the same page', revision(), other({ writer: 'w-page', sequence: 9 }), 'apart'],
  ['a lower count of another page', revision(), other(), 'apart'],
  ['a save made from this one', revision(), other({ parent: 'mine' }), 'apart'],
  ['a marker with an empty id, which nothing names', revision(), other({ id: '' }), 'apart'],
])('knows %s', (_name, save, theirs, answer) => {
  expect(relation(save, theirs)).toBe(answer);
});

it('proves nothing without two saves', () => {
  expect(relation(null, other())).toBe('apart');
  expect(relation(revision(), null)).toBe('apart');
});

const json = (day: number) => {
  const g = newGame(content, { hero: 'koala', seed: 7 });
  g.s.day = day;
  return serialize(g);
};
const links = { home: '', emptyBase: '', emptyRoot: '', uploadRoot: '', writer: 'w-page', sequence: 1, known: '' };

it('follows a save from before there were markers, and leaves the game in it as it was', () => {
  const old = json(3);
  expect(readRevision(old)).toBeNull();
  const next = stampRevision(old, revisionOf(old), { ...links, anchor: null });
  expect(relation(revisionOf(next.json), revisionOf(old))).toBe('descends');
  expect(load(content, next.json).s).toMatchObject(load(content, old).s);
  const copies = [old, next.json].map((text, order) => ({ json: text, revision: readRevision(text), order }));
  expect(newest(copies)?.json).toBe(next.json);
  expect(newest([copies[0]!])?.json).toBe(old);
  expect(newest([])).toBeNull();
});

it('writes the marker with the same fields as every build before it', () => {
  const parent = revision({ id: 'before', writer: 'w-earlier', firstPending: 'first' });
  const next = stampRevision('{"v":1}', parent, {
    anchor: 'safe',
    home: 'confirmed',
    emptyBase: '"e"',
    emptyRoot: 'root',
    uploadRoot: 'unsent',
    writer: 'w-page',
    sequence: 4,
    known: 'confirmed',
  });
  expect(JSON.parse(next.json)).toEqual({
    v: 1,
    __wsSave: {
      id: next.revision,
      parent: 'before',
      anchor: 'safe',
      home: 'confirmed',
      emptyBase: '"e"',
      emptyRoot: 'root',
      firstPending: 'first',
      uploadRoot: 'unsent',
      handover: 'before',
      writer: 'w-page',
      sequence: 4,
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** This device's class game at the title, while the server holds the save called "theirs". */
async function sync(local: Partial<Marker>, theirs: Partial<Marker> = {}) {
  vi.useFakeTimers();
  const marked = (day: number, marker: Marker) => JSON.stringify({ ...JSON.parse(json(day)), __wsSave: marker });
  const mine = marked(6, revision(local));
  const values = new Map(Object.entries({ ws_pl_p1: mine, ws_pl_p1_n: '2', ws_pl_p1_base: '1' }));
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  const sent: { save: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.body) {
        sent.push(JSON.parse(init.body as string));
        return Response.json({ ok: true, n: 9 });
      }
      return Response.json({ n: 1, writer: 'w-other', save: JSON.parse(marked(4, other(theirs))) });
    }),
  );
  const { net, restoreSession } = await import('../src/game/net.ts');
  const save = await import('../src/game/save.ts');
  net.on = true;
  restoreSession('p1', 'synthetic-session');
  save.usePlayer('p1');
  expect(await save.syncPlayer()).toBe('ok');
  await vi.advanceTimersByTimeAsync(0);
  return { day: save.loadSlot(content, 1, {}, false)?.s.day, sent: sent.length, fork: values.has('ws_pl_p1_fork') };
}

it('sends a class game that was carried over from the home copy the server holds', async () => {
  expect(await sync({ home: 'theirs' })).toEqual({ day: 6, sent: 1, fork: false });
});
it('sends a class game that began as the new game the server holds', async () => {
  expect(await sync({ emptyBase: '"e"', emptyRoot: 'theirs' })).toEqual({ day: 6, sent: 1, fork: false });
});
it('takes the game of the server when only the count of a device is higher, and keeps this one aside', async () => {
  expect(await sync({ writer: 'device-1' }, { writer: 'device-1' })).toEqual({ day: 4, sent: 0, fork: true });
});
it('takes the save of the server when it is the very same one', async () => {
  expect(await sync({ id: 'theirs' })).toMatchObject({ day: 4, sent: 0 });
});
