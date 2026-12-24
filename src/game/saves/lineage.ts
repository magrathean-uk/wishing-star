// Which save descends from which. Every saved game carries the ids of the saves it was made from, because two devices
// can count to the same number, so a counter alone never says which game is newer. This is the only place that decides
// it, for the slots at home, the copy on the home server and the class saves. It reads no storage and no clock.

/** The marker that a save carries in its JSON. An old save without one gets an id from its own text. */
export type SaveRevision = {
  id: string;
  /** the save before this one */
  parent: string;
  /** the last save known to be safely in the browser when this one was written */
  anchor: string;
  /** the last save the home server had confirmed */
  home: string;
  /** the server's word for "empty" that this game started from, and the first save of that new game */
  emptyBase: string;
  emptyRoot: string;
  /** the oldest save the server had not confirmed yet */
  uploadRoot: string;
  /** the last save of the page that wrote before this one */
  handover?: string;
  /** the first save after the last confirmed one: its answer may have been lost */
  firstPending?: string;
  /** the page that wrote it, and how many saves that page had written */
  writer: string;
  sequence: number;
} | null;
export type SaveCandidate = { json: string; revision: SaveRevision; order: number };

/** The field of the saved JSON that holds the marker. Its name and its contents are part of the save format. */
const revisionField = '__wsSave';
const revisionSeed = new Uint8Array(16);
let fallbackRevision = 0;
const revisions = new Map<string, SaveRevision>();

/** What names a revision when only its id is known, as in a server's acknowledgement. */
export function knownRevision(id: string, writer = '', sequence = 0): NonNullable<SaveRevision> {
  return { id, parent: '', anchor: id, home: '', emptyBase: '', emptyRoot: '', uploadRoot: '', writer, sequence };
}

/** The marker in a save, or null for a save from before there were markers (and for text that is no save). */
export function readRevision(json: string | null): SaveRevision {
  if (!json) return null;
  const cached = revisions.get(json);
  if (cached !== undefined) return cached;
  let revision: SaveRevision = null;
  try {
    const meta = (JSON.parse(json) as Record<string, unknown>)[revisionField] as Record<string, unknown> | undefined;
    if (meta && typeof meta === 'object' && typeof meta.id === 'string' && typeof meta.parent === 'string') {
      const text = (name: string, otherwise = ''): string => {
        const value = meta[name];
        return typeof value === 'string' ? value : otherwise;
      };
      revision = {
        id: meta.id,
        parent: meta.parent,
        anchor: text('anchor', meta.parent),
        home: text('home'),
        emptyBase: text('emptyBase'),
        emptyRoot: text('emptyRoot'),
        firstPending: text('firstPending'),
        handover: text('handover'),
        uploadRoot: text('uploadRoot'),
        writer: text('writer'),
        sequence: Number.isSafeInteger(meta.sequence) ? Number(meta.sequence) : 0,
      };
    }
  } catch {
    // broken or legacy save
  }
  if (revisions.size >= 12) revisions.clear();
  revisions.set(json, revision);
  return revision;
}

export function revisionOf(json: string | null): SaveRevision {
  const marked = readRevision(json);
  if (marked || !json) return marked;
  // Legacy copies have no marker. Fingerprint the bytes so a marked save can descend without a clock.
  let hash = 2166136261;
  for (let i = 0; i < json.length; i++) hash = Math.imul(hash ^ json.charCodeAt(i), 16777619);
  return knownRevision(`legacy:${(hash >>> 0).toString(16)}`);
}

export function revisionId(): string {
  try {
    globalThis.crypto.getRandomValues(revisionSeed);
    return Array.from(revisionSeed, (x) => x.toString(16).padStart(2, '0')).join('');
  } catch {
    // The game still opens in older browsers; their revision guard is best-effort without cryptographic randomness.
    return `legacy-${Math.random().toString(36).slice(2)}-${++fallbackRevision}`;
  }
}

export interface SaveLinks {
  anchor: string | null;
  home: string;
  emptyBase: string;
  emptyRoot: string;
  uploadRoot: string;
  writer: string;
  sequence: number;
  /** the save the server last confirmed ('' if there is none) */
  known: string;
}
/** Write the marker of a new save made from `parent` into its JSON. */
export function stampRevision(
  json: string,
  parent: SaveRevision,
  links: SaveLinks,
): { json: string; revision: string } {
  const save = JSON.parse(json) as Record<string, unknown>;
  const revision = revisionId();
  const { anchor, home, emptyBase, emptyRoot, uploadRoot, writer, sequence, known } = links;
  const handover = parent?.writer && parent.writer !== writer ? parent.id : parent?.handover;
  // The first write after an acknowledgement may have reached the other store even
  // if its reply never arrived. Keep that exact ancestor across long offline play.
  const firstPending =
    !parent || parent.id === known ? revision : parent.parent === known ? parent.id : parent.firstPending || parent.id;
  return {
    json: JSON.stringify({
      ...save,
      [revisionField]: {
        id: revision,
        parent: parent?.id ?? '',
        anchor: anchor ?? parent?.id ?? '',
        home,
        emptyBase,
        ...(emptyBase ? { emptyRoot: emptyRoot || revision } : {}),
        ...(known ? { firstPending } : {}),
        ...(uploadRoot ? { uploadRoot } : {}),
        // Pin the preceding writer's last revision, even after hundreds of local writes.
        ...(handover ? { handover } : {}),
        writer,
        sequence,
      },
    }),
    revision,
  };
}

/**
 * How `save` stands to `other`: the same save, one that was made from it (at once or many saves later), or 'apart' when
 * nothing proves either. 'apart' includes the case that `other` was made from `save`: ask the other way round.
 *
 * A save names a few of its ancestors. A page's own saves are a single line of play, so a later one also descends from
 * every earlier one of the same page. That holds only for the id a page makes for itself, which starts with "w-":
 * older builds named the device there, and two tabs of one device can count to the same number.
 */
export function relation(save: SaveRevision, other: SaveRevision): 'same' | 'descends' | 'apart' {
  if (!save || !other) return 'apart';
  if (save.id === other.id) return 'same';
  const named = [
    save.parent,
    save.anchor,
    save.firstPending,
    save.handover,
    save.home,
    save.emptyRoot,
    save.uploadRoot,
  ];
  if (other.id && named.includes(other.id)) return 'descends';
  const samePage = save.writer.startsWith('w-') && save.writer === other.writer;
  return samePage && save.sequence > other.sequence ? 'descends' : 'apart';
}
export const descends = (save: SaveRevision, other: SaveRevision): boolean => relation(save, other) === 'descends';
/** The same save, or one made from it: all that `other` holds is in `save` too. */
export const contains = (save: SaveRevision, other: SaveRevision): boolean => relation(save, other) !== 'apart';

/** The newest of the copies one browser holds of one game. Of two lines of play the current copy stays. */
export function newest(candidates: SaveCandidate[]): SaveCandidate | null {
  let selected = candidates[0] ?? null;
  for (const next of candidates.slice(1)) {
    const a = selected!.revision;
    const b = next.revision;
    if (a && b) {
      // Concurrent branches have no clock-based ordering. Keep the current-copy order deterministically.
      if (descends(b, a)) selected = next;
    } else if (b && !a) {
      // A marked save descends from the legacy main copy when it names it.
      const legacy = revisionOf(selected!.json)!;
      if (b.parent === legacy.id || (selected!.order === 0 && next.order === 1 && b.anchor === legacy.id))
        selected = next;
    }
  }
  return selected;
}
