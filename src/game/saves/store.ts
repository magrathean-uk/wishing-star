// A save's copies in this browser: the game, a temporary copy and the previous one. Written to the temporary key first
// and then swapped. Copies that cannot be opened, and play that was set aside, are kept beside them.
import { load, summary } from '../../core/save.ts';
import type { Content } from '../../core/types.ts';
import { content } from '../../data/content.ts';
import { savePrefix } from '../viewMode.ts';
import { type SaveCandidate, newest, readRevision, revisionOf } from './lineage.ts';
import { writerId, writerSequences } from './locks.ts';
import { key, page, slotKey } from './page.ts';

type SaveBaseline = { observed: string | null; anchor: string | null };
export const baselines = new Map<string, SaveBaseline>();
// A server restore can be playable even when it could not be stored here.
// Only the exact browser copy left behind by that restore may be replaced.
type RemoteCopy = { json: string; local: string | null };
export const playerFallback = new Map<string, RemoteCopy>();
export const homeFallback = new Map<number, RemoteCopy>();
export function remoteCopy(saveKey: string, json: string): RemoteCopy {
  return { json, local: newestLocal(saveKey, content)?.json ?? null };
}
export const attempted = new Map<string, { raw: string; json: string; revision: string }>();
export function nextWriterSequence(saveKey: string): number {
  let current = writerSequences.get(saveKey);
  if (current === undefined) {
    const last = newestLocal(saveKey, content)?.revision;
    current = last?.writer === writerId(saveKey) ? last.sequence : 0;
  }
  current++;
  writerSequences.set(saveKey, current);
  return current;
}
export function baseline(saveKey: string): SaveBaseline {
  let state = baselines.get(saveKey);
  if (!state) {
    const candidate = newestLocal(saveKey, content);
    state = {
      observed: candidate?.json ?? null,
      anchor: candidate ? localAnchor(saveKey, content, candidate) : null,
    };
    baselines.set(saveKey, state);
  }
  return state;
}
export function newestLocal(saveKey: string, c: Content): SaveCandidate | null {
  const keys = [saveKey, `${saveKey}_tmp`, `${saveKey}_prev`];
  const candidates: SaveCandidate[] = [];
  for (const [order, k] of keys.entries()) {
    try {
      const json = localStorage.getItem(k);
      if (!json || !loadable(c, json)) continue;
      candidates.push({ json, revision: readRevision(json), order });
    } catch {
      // A denied or broken copy does not hide another readable copy.
    }
  }
  return newest(candidates);
}
export function localCopiesReadable(saveKey: string): boolean {
  try {
    localStorage.getItem(saveKey);
    localStorage.getItem(`${saveKey}_tmp`);
    localStorage.getItem(`${saveKey}_prev`);
    return true;
  } catch {
    return false;
  }
}
export function localAnchor(saveKey: string, c: Content, candidate: SaveCandidate): string | null {
  try {
    const main = localStorage.getItem(saveKey);
    if (main && loadable(c, main)) return revisionOf(main)?.id ?? null;
  } catch {
    // A temp or previous copy can still be recovered when the main key cannot be read.
  }
  return candidate.revision?.anchor || candidate.revision?.id || null;
}
/** Put these copies in these places in order, passing over one that does not fit. Answers with the ones that are in. */
export function putCopies(places: string[], copies: string[]): string[] {
  const put: string[] = [];
  for (const json of copies) {
    const place = places[put.length];
    if (!place) break;
    try {
      localStorage.setItem(place, json);
      put.push(json);
    } catch {
      // A shorter one after it can still fit.
    }
  }
  return put;
}
/**
 * The older set-aside copies are extra. In a full store they make room, oldest first, for the game being played.
 * `dropped` gets what was removed, so it can be put back if there is room for it afterwards.
 */
function dropOldestFork(saveKey: string, dropped: [key: string, json: string][]): boolean {
  try {
    for (const k of [`${saveKey}_fork_3`, `${saveKey}_fork_2`]) {
      const json = localStorage.getItem(k);
      if (json === null) continue;
      localStorage.removeItem(k);
      if (localStorage.getItem(k) !== null) return false;
      dropped.push([k, json]);
      return true;
    }
  } catch {
    // storage off
  }
  return false;
}
// Never rotate a newer-version or damaged game out of storage. Reuse the
// existing recovery key first, keep distinct originals separate, and refuse
// the replacement if the browser cannot keep them. These are not Play slots.
export const badKeys = (saveKey: string) => ['_bad', '_bad_2', '_bad_3'].map((suffix) => saveKey + suffix);
export function preserveUnreadable(store: Pick<Storage, 'getItem' | 'setItem'>, saveKey: string, c: Content): boolean {
  const copies = [saveKey, saveKey + '_tmp', saveKey + '_prev'].map((k) => store.getItem(k));
  const originals = copies.filter((j): j is string => j !== null && !loadable(c, j));
  if (!originals.length) return true;
  const keys = badKeys(saveKey);
  const kept = keys.map((k) => store.getItem(k));
  for (const original of originals) {
    if (kept.includes(original)) continue;
    const index = kept.indexOf(null);
    if (index < 0) return false;
    store.setItem(keys[index]!, original);
    kept[index] = original;
  }
  return true;
}
export function writeLocalTo(saveKey: string, json: string): boolean {
  const dropped: [key: string, json: string][] = [];
  const putBack = (): void => {
    for (const [k, text] of dropped.reverse()) putCopies([k], [text]);
  };
  const failed = (): boolean => {
    putBack();
    return false;
  };
  for (;;) {
    try {
      if (!preserveUnreadable(localStorage, saveKey, content)) return failed();
      const old = localStorage.getItem(saveKey);
      localStorage.setItem(`${saveKey}_tmp`, json);
      if (old && loadable(content, old)) localStorage.setItem(`${saveKey}_prev`, old);
      localStorage.setItem(saveKey, json);
      break;
    } catch {
      if (!dropOldestFork(saveKey, dropped)) return failed();
    }
  }
  try {
    localStorage.removeItem(`${saveKey}_tmp`);
  } catch {
    // The main copy has committed; a duplicate temp copy is safe to recover.
  }
  // Saving needs room for the game twice, but only for a moment.
  putBack();
  return true;
}
export function lastSlot(): number {
  try {
    return Number(localStorage.getItem(savePrefix + 'slot') ?? '0') || 0;
  } catch {
    return 0;
  }
}
/**
 * Can the game open this copy? A full load takes a few milliseconds, and the title and the slots panel ask on every
 * redraw, so each answer is kept for the exact text it was given.
 */
const opens = new Map<string, boolean>();
export function loadable(c: Content, json: string): boolean {
  let ok = opens.get(json);
  if (ok === undefined) {
    try {
      load(c, json);
      ok = true;
    } catch {
      ok = false;
    }
    if (opens.size >= 12) opens.clear();
    opens.set(json, ok);
  }
  return ok;
}
/** The slot's copies in the order they are tried: the game, then the temporary copy, then the previous one. */
export const copyKeys = (n: number) => [key(n), key(n) + '_tmp', key(n) + '_prev'];
/** Choose the first copy the game can actually load, in the same order for every slot action. */
export function slotCopy(c: Content, n: number): string | null {
  if (page.player && n !== 1) return null;
  if (page.player) {
    const remote = playerFallback.get(page.player)?.json;
    if (remote && loadable(c, remote)) return remote;
  } else {
    const remote = homeFallback.get(n)?.json;
    if (remote && loadable(c, remote)) return remote;
  }
  const local = newestLocal(key(n), c);
  if (local) return local.json;
  return null;
}
/** New games prefer a genuinely empty home slot over an unreadable one. */
export function hasStoredCopy(n: number): boolean {
  try {
    return copyKeys(n).some((k) => localStorage.getItem(k) !== null);
  } catch {
    // Storage denied: keep the existing ability to play in memory.
    return false;
  }
}
export function slotInfo(c: Content, n: number) {
  const json = slotCopy(c, n);
  return json ? summary(c, json) : null;
}
/** A slot's three copies as the browser holds them: the game, the temporary copy and the previous one. */
export function rawCopies(store: Pick<Storage, 'getItem'>, n: number): (string | null)[] {
  const k = slotKey(n);
  return [store.getItem(k), store.getItem(`${k}_tmp`), store.getItem(`${k}_prev`)];
}
