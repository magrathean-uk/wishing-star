// Package 73b (I4, D80, D81): post for her at the Post Office. Dad's Christmas note waits there from Christmas Day
// by the real date, beside one short note a game day from an island friend. She first plays on 25 December, so the
// daily notes of the days before are not handed out (G, 24 December 2026). Dad's words never pass through here: the
// view passes which days have a note (`rt.dec`) and the day of the December post (`rt.today`); the reader fetches the
// words from the personal file itself. Read marks live in `counts`.
import { applyFx } from './quests.ts';
import type { Game } from './types.ts';

/** The day of December whose note is handed out: Christmas Day. */
export const POST_DAYS = 25;
/** The year of the December post (D81: she plays it first on 25 December 2026). */
export const POST_YEAR = 2026;

/**
 * The day of the December post for a real date (month 0 to 11): 0 before 1 December, the date in December, 25 from
 * Christmas Day on (later years too, so the bundle stays to read again).
 */
export function postDay(year: number, month: number, date: number): number {
  if (year > POST_YEAR || (year === POST_YEAR && month === 11 && date >= POST_DAYS)) return POST_DAYS;
  if (year === POST_YEAR && month === 11) return Math.max(1, date);
  return 0;
}

/** One thing in "Your post": one of Dad's notes ("post:dad:3") or a friend's note ("post:fr:7", the 8th to come). */
export interface PostEntry {
  id: string;
  /** Dad's note: its day of December; a friend's: 0 */
  day: number;
  /** a friend's note: who it is from (a character id) and its words key */
  from: string;
  text: string;
  unread: boolean;
}

const bit = (d: number) => 2 ** (d - 1);
const has = (mask: number, d: number) => Math.floor(mask / bit(d)) % 2 === 1;

/** Dad's notes that are there now, by the real date: the Christmas note, once it is Christmas. */
export function dadDays(g: Game): number[] {
  return (g.rt.today ?? 0) >= POST_DAYS && g.rt.dec?.includes(POST_DAYS) ? [POST_DAYS] : [];
}

/** The friends' notes start once the first morning's story is done, so the first minutes stay simple. */
function friendsOn(g: Game): boolean {
  return !!g.c.post?.length && !!g.s.quests.prologue?.done;
}
/** Today's friend's note has not been taken from the Post Office yet. */
function friendDue(g: Game): boolean {
  return friendsOn(g) && g.s.counts.post_fday !== g.s.day;
}

/** Something waits at the Post Office that she has not read: the view shows the "new" mark over it. */
export function postNew(g: Game): boolean {
  const c = g.s.counts;
  if (dadDays(g).some((d) => !has(c.post_dad ?? 0, d))) return true;
  return friendDue(g) || (c.post_fread ?? 0) < (c.post_fn ?? 0);
}

/** Old saves record a contiguous read boundary; newer out-of-order reads have individual marks. */
function friendRead(g: Game, i: number): boolean {
  return i < (g.s.counts.post_fread ?? 0) || !!g.s.counts[`post_r${i}`];
}

/**
 * Which friend's note the i-th one is (an index into `g.c.post`). A note that came before senders were kept has no
 * record, so it is the old fixed order; later ones are kept as `post_k<i>` (the index plus 1) and never change.
 */
function noteIndex(g: Game, i: number): number {
  const stored = g.s.counts[`post_k${i}`];
  return stored ? stored - 1 : i % (g.c.post?.length || 1);
}

/**
 * Who writes the i-th note: never her own hero. A friend she has met and has not heard from yet comes first, then any
 * friend she has met, and with nobody met the fixed order goes on (still skipping the hero).
 */
function pickNote(g: Game, i: number): number {
  const notes = g.c.post ?? [];
  const used = new Set<number>();
  for (let j = 0; j < i; j++) used.add(noteIndex(g, j));
  const tiers = [
    (k: number) => g.s.met[notes[k]!.from] && !used.has(k),
    (k: number) => g.s.met[notes[k]!.from],
    (k: number) => !used.has(k),
    () => true,
  ];
  for (const ok of tiers)
    for (let j = 0; j < notes.length; j++) {
      const k = (i + j) % notes.length;
      if (notes[k]!.from !== g.s.hero && ok(k)) return k;
    }
  return i % notes.length;
}

/**
 * Where "Your post" opens: Dad's first unread note, else the oldest unread friend's note, else the top.
 */
export function firstUnread(list: readonly PostEntry[]): number {
  const dad = list.findIndex((e) => e.unread && e.id.startsWith('post:dad:'));
  if (dad >= 0) return dad;
  for (let i = list.length - 1; i >= 0; i--) if (list[i]!.unread) return i;
  return 0;
}

/** Space at the counter or the pigeon holes: today's friend's note comes in, then "Your post" opens. */
export function openPost(g: Game): void {
  const c = g.s.counts;
  if (friendDue(g)) {
    c[`post_k${c.post_fn ?? 0}`] = pickNote(g, c.post_fn ?? 0) + 1;
    c.post_fn = (c.post_fn ?? 0) + 1;
    c.post_fday = g.s.day;
  }
  if (!postList(g).length) {
    g.ev.push({ t: 'toast', kind: 'info', text: 'post_none' });
    return;
  }
  g.ev.push({ t: 'sfx', id: 'open' });
  g.ev.push({ t: 'open', ui: 'post' });
}

/** "Your post": Dad's notes, then the friends' newest 10 and any older unread notes. */
export function postList(g: Game): PostEntry[] {
  const c = g.s.counts;
  const out: PostEntry[] = [];
  for (const d of dadDays(g))
    out.push({ id: `post:dad:${d}`, day: d, from: '', text: '', unread: !has(c.post_dad ?? 0, d) });
  const notes = g.c.post ?? [];
  const n = c.post_fn ?? 0;
  if (!notes.length) return out;
  const oldest = Math.max(0, Math.min(n - notes.length, c.post_fread ?? 0));
  for (let i = n - 1; i >= oldest; i--) {
    if (i < n - notes.length && friendRead(g, i)) continue;
    const k = noteIndex(g, i);
    out.push({
      id: `post:fr:${i}`,
      day: 0,
      from: notes[k]!.from,
      text: `post:${k + 1}`,
      unread: !friendRead(g, i),
    });
  }
  return out;
}

/** A note was read to its end: it is marked read and its emeralds come once. */
export function postRead(g: Game, id: string): void {
  const c = g.s.counts;
  const [, kind, num] = id.split(':');
  const i = Number(num);
  if (!Number.isInteger(i)) return;
  if (kind === 'dad') {
    if (i < 1 || i > POST_DAYS || !dadDays(g).includes(i) || has(c.post_dad ?? 0, i)) return;
    c.post_dad = (c.post_dad ?? 0) + bit(i);
    g.ev.push({ t: 'act', kind: 'letter', id });
    return;
  }
  if (kind !== 'fr' || i < 0 || i >= (c.post_fn ?? 0)) return;
  const notes = g.c.post ?? [];
  const k = noteIndex(g, i);
  const def = notes.length ? notes[k] : undefined;
  if (!friendRead(g, i)) {
    c[`post_r${i}`] = 1;
    while ((c.post_fread ?? 0) < (c.post_fn ?? 0) && c[`post_r${c.post_fread ?? 0}`]) {
      const read = c.post_fread ?? 0;
      delete c[`post_r${read}`];
      c.post_fread = read + 1;
    }
    if (def?.gems) applyFx(g, { emeralds: def.gems });
  }
  g.ev.push({ t: 'act', kind: 'letter', id });
}

/**
 * Twice a second in play: the first time post waits, and again when new notes from Dad come in by the date, one line
 * says so. Friends' notes after the first come quietly (the "new" mark shows them).
 */
export function stepPost(g: Game): void {
  const c = g.s.counts;
  // the day of the latest note told of, not a count: a save told of daily notes (1 to 24) still hears of this one
  const dad = dadDays(g)[0] ?? 0;
  const fresh = dad > (c.post_told ?? 0) || (!c.post_toldf && friendDue(g));
  if (!fresh || !g.s.quests.prologue?.done) return;
  c.post_told = Math.max(dad, c.post_told ?? 0);
  if (friendsOn(g)) c.post_toldf = 1;
  if (!postNew(g)) return;
  g.ev.push({ t: 'toast', kind: 'info', text: 'post_there' });
}
