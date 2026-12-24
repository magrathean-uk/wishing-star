// The three slots and their copies on the home server: which copy may replace which.
import type { Content } from '../../core/types.ts';
import { content } from '../../data/content.ts';
import { homeFetch, homePrepareReplace, homeSend, homeSync } from '../net.ts';
import {
  type SaveCandidate,
  type SaveRevision,
  contains,
  descends,
  knownRevision,
  newest,
  readRevision,
  revisionOf,
} from './lineage.ts';
import { type SaveSession, acquireSaveSessionLease, ownsSessionLease, releaseSaveSession } from './locks.ts';
import { page, slotKey } from './page.ts';
import {
  baselines,
  homeFallback,
  loadable,
  newestLocal,
  rawCopies,
  remoteCopy,
  slotCopy,
  writeLocalTo,
} from './store.ts';

const homeAck = new Map<number, SaveRevision>();
export const homeEmptyRevision = new Map<number, string>();
export function homeAcknowledgement(n: number): SaveRevision {
  if (homeAck.has(n)) return homeAck.get(n) ?? null;
  try {
    const saved = localStorage.getItem(`${slotKey(n)}_home`);
    if (!saved) return null;
    try {
      const value = JSON.parse(saved) as { id?: unknown; writer?: unknown; sequence?: unknown };
      if (typeof value.id === 'string') {
        const ack = knownRevision(
          value.id,
          typeof value.writer === 'string' ? value.writer : '',
          Number.isSafeInteger(value.sequence) ? Number(value.sequence) : 0,
        );
        homeAck.set(n, ack);
        return ack;
      }
    } catch {
      // The first revision marker stored only the acknowledged id.
    }
    const ack = knownRevision(saved);
    homeAck.set(n, ack);
    return ack;
  } catch {
    return null;
  }
}
function rememberHome(n: number, json: string | null, baseRevision = ''): void {
  const revision = json ? revisionOf(json) : null;
  homeAck.set(n, revision);
  if (json === null && baseRevision) homeEmptyRevision.set(n, baseRevision);
  else homeEmptyRevision.delete(n);
  try {
    if (revision)
      localStorage.setItem(
        `${slotKey(n)}_home`,
        JSON.stringify({ id: revision.id, writer: revision.writer, sequence: revision.sequence }),
      );
    else localStorage.removeItem(`${slotKey(n)}_home`);
  } catch {
    // The page-local acknowledgement remains usable for this session.
  }
}
type EmptyLineage = { base: string; root: string };
export function emptyLineage(n: number, json: string): EmptyLineage | null {
  const revision = revisionOf(json);
  if (!revision) return null;
  if (revision.emptyBase !== '') return { base: revision.emptyBase, root: revision.emptyRoot || revision.id };
  if (newestLocal(slotKey(n), content)?.json !== json) return null;
  try {
    for (const copy of rawCopies(localStorage, n)) {
      if (!copy) continue;
      const ancestor = revisionOf(copy);
      if (ancestor?.emptyBase && contains(revision, ancestor)) {
        return { base: ancestor.emptyBase, root: ancestor.emptyRoot || ancestor.id };
      }
    }
  } catch {
    // A missing durable predecessor cannot prove a deletion lineage.
  }
  return null;
}
function freshBlank(n: number, json: string, baseRevision: string): boolean {
  const lineage = emptyLineage(n, json);
  return !!lineage && lineage.base === baseRevision;
}
homeSync.accepted = rememberHome;
homeSync.matched = rememberHome;
homeSync.freshBlank = (n, json, baseRevision) => freshBlank(n, json, baseRevision);
homeSync.hasFreshBlankBase = (n, json) => emptyLineage(n, json) !== null;
homeSync.canRebaseFreshBlank = (n, local, remote) => {
  if (newestLocal(slotKey(n), content)?.json !== local) return false;
  const ours = revisionOf(local);
  const theirs = revisionOf(remote);
  const lineage = emptyLineage(n, local);
  return !!(ours && theirs && lineage && (contains(ours, theirs) || theirs.id === lineage.root));
};
homeSync.canRebase = (n, local, remote) => {
  if (newestLocal(slotKey(n), content)?.json !== local) return false;
  const ours = revisionOf(local);
  const theirs = revisionOf(remote);
  return !!(ours && theirs && (contains(ours, theirs) || homeSync.canRebaseFreshBlank(n, local, remote)));
};
homeSync.isNewRoot = (_n, json) => {
  const revision = revisionOf(json);
  return !!(revision && revision.parent === '' && revision.anchor === '' && revision.home === '');
};
homeSync.canSend = (n, json, baseRevision) => {
  const revision = revisionOf(json);
  if (!revision) return false;
  const acknowledged = homeAcknowledgement(n);
  if (acknowledged) {
    try {
      const local = localStorage.getItem(slotKey(n));
      if (local && revisionOf(local)?.id === acknowledged.id) return true;
    } catch {
      // A marked descendant can still be uploaded from its in-memory remote base.
    }
    return contains(revision, acknowledged);
  }
  if (homeEmptyRevision.get(n) === baseRevision && freshBlank(n, json, baseRevision)) return true;
  if (baseRevision === '"empty"') {
    if (revision.parent === '' && revision.anchor === '' && revision.home === '') return true;
    return newestLocal(slotKey(n), content)?.json === json;
  }
  return false;
};
/**
 * On the title, home copy only, before the slots are read (package 80): the server's copy comes back into a slot the
 * browser cannot open, or one it has played on from. Unreadable originals are kept aside, and a slot another tab writes
 * to meanwhile is left alone. Returns how many games came back.
 */
export async function takeBackHome(c: Content): Promise<number> {
  if (page.player) return 0;
  const back: number[] = [];
  const restored = new Set<number>();
  const unowned = new Set<number>();
  for (const n of [1, 2, 3]) {
    const session = await acquireSaveSessionLease(n);
    if (!session) {
      unowned.add(n);
      continue;
    }
    const saveKey = slotKey(n);
    try {
      let before: (string | null)[];
      try {
        before = rawCopies(localStorage, n);
      } catch {
        // Still ask the hosted copy; it can be kept in memory if browser storage is denied.
        before = [null, null, null];
      }
      const local = newestLocal(saveKey, c);
      const ask = () => homeFetch(n, () => local?.json ?? slotCopy(c, n));
      const remote = await ask();
      if (!remote || !loadable(c, remote)) continue;
      const theirs = revisionOf(remote);
      const ours = local ? revisionOf(local.json) : null;
      const newer = !ours || descends(theirs, ours);
      if (!newer || remote === local?.json) continue;
      const wanted = () => {
        try {
          return rawCopies(localStorage, n).every((j, at) => j === before[at]);
        } catch {
          return false;
        }
      };
      // Refresh the ETag only if the hosted bytes are still exactly the copy just compared.
      if (!(await homePrepareReplace(n, wanted, remote)) || !wanted()) continue;
      const saved = writeLocalTo(saveKey, remote);
      if (!saved) {
        homeFallback.set(n, remoteCopy(saveKey, remote));
        continue;
      }
      homeFallback.delete(n);
      baselines.set(saveKey, { observed: remote, anchor: revisionOf(remote)?.id ?? null });
      restored.add(n);
      back.push(n);
    } catch {
      // One unavailable slot does not prevent the other hosted copies from being checked.
    } finally {
      releaseSaveSession(session);
    }
  }
  // A different tab can take over between restoration and seeding. Read and compare again under a lease.
  for (const n of [1, 2, 3]) {
    if (restored.has(n) || unowned.has(n)) continue;
    const lease = await acquireSaveSessionLease(n);
    if (!lease) continue;
    try {
      const active = () => !page.player && !page.passedOn && ownsSessionLease(n, lease);
      if (!active()) continue;
      await seedHomeFrom(
        localStorage,
        () => homeFetch(n, () => slotCopy(c, n), active),
        (_, json) => {
          if (active()) homeSend(n, json, true);
        },
        [1, 2, 3].filter((other) => other !== n),
        (json) => loadable(c, json),
        (_, wanted, expected) => homePrepareReplace(n, () => active() && wanted(), expected),
      );
    } finally {
      releaseSaveSession(lease);
    }
  }
  return back.length;
}
/** Refresh a home slot only after Continue has acquired its writer lease. Offline keeps the browser copy playable. */
export async function prepareHomeSlotForContinue(
  n: number,
  c: Content,
  session: SaveSession,
  wanted: () => boolean = () => true,
): Promise<boolean> {
  const active = () => wanted() && ownsSessionLease(n, session);
  if (!active()) return false;
  if (page.player) return true;

  const localNow = () => newestLocal(slotKey(n), c);
  const remote = await homeFetch(n, () => localNow()?.json ?? slotCopy(c, n), active);
  if (!active()) return false;
  let before: (string | null)[];
  try {
    before = rawCopies(localStorage, n);
  } catch {
    return true;
  }
  const local = localNow();
  const queueLatest = () => {
    const latest = localNow();
    if (active() && latest) homeSend(n, latest.json, true);
  };
  if (remote === undefined) {
    if (local) homeSend(n, local.json, true);
    return true;
  }
  if (remote === null) {
    if (local) homeSend(n, local.json, true);
    return true;
  }
  if (!loadable(c, remote)) return true;

  const theirs = revisionOf(remote);
  const ours = local ? revisionOf(local.json) : null;
  const serverAhead = !ours || descends(theirs, ours);
  const localAhead = !!ours && descends(ours, theirs);
  if (remote === local?.json) return true;
  const unchanged = () => {
    if (!active()) return false;
    try {
      return rawCopies(localStorage, n).every((json, at) => json === before[at]);
    } catch {
      return false;
    }
  };

  if (localAhead) {
    if (!(await homePrepareReplace(n, unchanged, remote)) || !unchanged()) {
      queueLatest();
      return active();
    }
    // The server has a confirmed ancestor. The current browser branch can now advance it using this fresh ETag.
    homeSend(n, local!.json, true);
    return true;
  }
  if (!serverAhead) return true;
  if (!(await homePrepareReplace(n, unchanged, remote)) || !unchanged()) {
    queueLatest();
    return active();
  }

  if (!writeLocalTo(slotKey(n), remote)) {
    homeFallback.set(n, remoteCopy(slotKey(n), remote));
    return true;
  }
  homeFallback.delete(n);
  baselines.set(slotKey(n), { observed: remote, anchor: theirs?.id ?? null });
  return true;
}
/**
 * The other way round: a game that is in the browser but that the server has no copy of yet (it was saved before the
 * server kept copies, or put back from a file) is sent, so it is safe before it is next played. A slot the server
 * already has a copy of is left to the next save. Returns the slots sent.
 */
export async function seedHomeFrom(
  store: Pick<Storage, 'getItem'>,
  ask: (n: number) => Promise<string | null | undefined>,
  send: (n: number, json: string) => void,
  skip: number[] = [],
  valid: (json: string) => boolean = () => true,
  prepare?: (n: number, wanted: () => boolean, expected: string | null) => Promise<boolean>,
): Promise<number[]> {
  const sent: number[] = [];
  const copy = (n: number): SaveCandidate | null => {
    const candidates: SaveCandidate[] = [];
    for (const [order, k] of [slotKey(n), `${slotKey(n)}_tmp`, `${slotKey(n)}_prev`].entries()) {
      try {
        const json = store.getItem(k);
        if (json && valid(json)) candidates.push({ json, revision: readRevision(json), order });
      } catch {
        // A temporarily unreadable browser copy cannot be seeded.
      }
    }
    return newest(candidates);
  };
  for (const n of [1, 2, 3]) {
    if (skip.includes(n)) continue;
    const local = copy(n);
    if (!local) continue;
    // only a clear "none", or a server copy this save causally follows, grants write authority
    const remote = await ask(n).catch(() => undefined);
    if (remote === undefined) continue;
    if (remote !== null) {
      const theirs = revisionOf(remote);
      const ours = revisionOf(local.json);
      if (!descends(ours, theirs)) continue;
      if (remote === local.json) continue;
    }
    const wanted = () => copy(n)?.json === local.json;
    if (!wanted()) continue;
    if (prepare && !(await prepare(n, wanted, remote))) continue;
    if (!wanted()) continue;
    const json = local.json;
    send(n, json);
    sent.push(n);
  }
  return sent;
}
