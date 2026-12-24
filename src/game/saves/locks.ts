// One page at a time may write a save: a lock per save across tabs, and the name each page writes under.
import { revisionId } from './lineage.ts';
import { key, page } from './page.ts';

export type SaveSession = { key: string; token: object | null };
export const lockHolds = new Map<string, { release: () => void; users: number; token: object }>();
/**
 * Saves opened without a lock, because this browser refused the request itself (it can when site storage is blocked).
 * A lock granted later does not take that back, or the open game could not be saved any more once that one is released.
 */
const lockRefused = new Set<string>();
export const writerIds = new Map<string, string>();
export const writerSequences = new Map<string, number>();
function lockKey(saveKey: string): string {
  return `wishing-star-save:${saveKey}`;
}
function lockManager(): LockManager | null {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined' || window.document !== document) return null;
    return navigator.locks ?? null;
  } catch {
    return null;
  }
}
export function writerId(saveKey: string): string {
  // A reload may start from an older durable save after a lost response.
  // Only an exact retry can reuse the writer stored in the pending envelope.
  const id = writerIds.get(saveKey) ?? 'w-' + revisionId();
  writerIds.set(saveKey, id);
  return id;
}
export function beginSaveWriter(n = page.slot): void {
  const saveKey = key(n);
  writerIds.delete(saveKey);
  writerSequences.set(saveKey, 0);
}
/** Take a per-save, cross-tab writer lock before opening a game. Older browsers retain the revision-check fallback. */
export async function acquireSaveSessionLease(n = page.slot): Promise<SaveSession | null> {
  const saveKey = key(n);
  const heldByThisPage = lockHolds.get(saveKey);
  if (heldByThisPage) {
    heldByThisPage.users++;
    return { key: saveKey, token: heldByThisPage.token };
  }
  const manager = lockManager();
  if (!manager) {
    writerId(saveKey);
    return { key: saveKey, token: null };
  }
  return new Promise<SaveSession | null>((done) => {
    let answered = false;
    const answer = (session: SaveSession | null) => {
      if (answered) return;
      answered = true;
      done(session);
    };
    void manager
      .request(lockKey(saveKey), { mode: 'exclusive', ifAvailable: true }, (lock) => {
        if (!lock) {
          answer(null);
          return;
        }
        let release!: () => void;
        const held = new Promise<void>((resolve) => {
          release = resolve;
        });
        const token = {};
        lockHolds.set(saveKey, { release, users: 1, token });
        writerId(saveKey);
        answer({ key: saveKey, token });
        return held;
      })
      .catch(() => {
        if (answered) return;
        // Nobody holds the save: the browser would not hand out locks at all. The revision check still guards the game.
        lockRefused.add(saveKey);
        writerId(saveKey);
        answer({ key: saveKey, token: null });
      });
  });
}
/** Boolean compatibility for existing callers and tests that only need to claim the current page's lock. */
export async function acquireSaveSession(n = page.slot): Promise<boolean> {
  return !!(await acquireSaveSessionLease(n));
}
function releaseSaveKey(saveKey: string, token?: object | null, all = false): void {
  const held = lockHolds.get(saveKey);
  if (!held || (token !== undefined && (token === null || held.token !== token))) return;
  if (!all && held.users > 1) {
    held.users--;
    return;
  }
  lockHolds.delete(saveKey);
  held.release();
}
/** Release this page's save locks when it returns to the title or changes player. */
export function releaseSaveSession(n?: number | SaveSession): void {
  if (typeof n === 'object' && n !== null) {
    releaseSaveKey(n.key, n.token);
    return;
  }
  if (typeof n === 'number') {
    releaseSaveKey(key(n));
    return;
  }
  for (const saveKey of [...lockHolds.keys()]) releaseSaveKey(saveKey, undefined, true);
  lockRefused.clear();
}
export function sessionOwned(saveKey: string): boolean {
  return !lockManager() || lockHolds.has(saveKey) || lockRefused.has(saveKey);
}
export function ownsSessionLease(n: number, session: SaveSession): boolean {
  const saveKey = key(n);
  if (session.key !== saveKey) return false;
  const held = lockHolds.get(saveKey);
  if (held) return held.token === session.token;
  return (!lockManager() || lockRefused.has(saveKey)) && session.token === null;
}
