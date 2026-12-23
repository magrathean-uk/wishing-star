// Package 89 (G, 28 Nov 2026): the Journal's Quests page. The quests she has going, each with what to do next in one
// short line, a hint she can ask for (from the same rule as the H hint, src/core/hints.ts), and the finished ones
// ticked. Pure: the page in src/game/ui/menus/journal.ts only draws what these say.
import { count, questActive, questDone } from './cond.ts';
import { goalLine, storyFirstLine } from './goal.ts';
import { worldHint } from './hints.ts';
import { placeName } from './joys.ts';
import { activeQuests, objective, offered, progress } from './quests.ts';
import { whereFrom } from './source.ts';
import { cast, charName, fill } from './talk.ts';
import type { Game } from './types.ts';

export interface QuestRow {
  id: string;
  /** the quest's name, its tokens filled */
  name: string;
  /** what to do next, in one short line ('' for a finished quest) */
  next: string;
  /** "2 of 5" when the step counts something, else '' */
  num: string;
  /** whose face goes by it: the one who gave it */
  who: string;
  /** the quest she follows (the star and the goal line show it) */
  tracked: boolean;
  done: boolean;
  offer?: boolean;
}

/** The quests she has going, the one she follows first. */
export function goingRows(g: Game): QuestRow[] {
  const gl = goalLine(g);
  return activeQuests(g).map((id) => {
    const def = g.c.quests[id]!;
    const tracked = id === g.s.tracked;
    // the one she follows reads as the goal line does; the others say the step itself
    const next = tracked && gl && !gl.den && gl.qid === id ? gl.text : objective(g, id);
    const marketContext =
      id === 'home1' && g.s.shards >= 2 && questDone(g, 'ch1') && questDone(g, 'ch2') && questActive(g, 'home1')
        ? fill(g, g.c.strings.journal_home1_market ?? '')
        : '';
    const action = firstSentence(next);
    const p = progress(g, id);
    return {
      id,
      name: fill(g, def.name),
      next: marketContext ? `${action.replace(/[.!?]+$/, '')}. ${marketContext}` : action,
      num: p && p[1] > 1 ? `${p[0]} of ${p[1]}` : '',
      who: def.giver ? cast(g, def.giver) : '',
      tracked,
      done: false,
    };
  });
}

/** Available personal jobs that have not yet been taken. */
export function offerRows(g: Game): QuestRow[] {
  return g.c.questOrder.flatMap((id) => {
    const def = g.c.quests[id];
    if (!def || (def.kind !== 'side' && def.kind !== 'friend') || def.board || g.s.quests[id] || !offered(g, def))
      return [];
    const who = cast(g, def.giver);
    return [
      {
        id,
        name: fill(g, def.name),
        next: `${charName(g, who)} has a job for you.`,
        num: 'On offer',
        who,
        tracked: false,
        done: false,
        offer: true,
      },
    ];
  });
}

/** The quests she has finished, in story order (repeatable ones once). */
export function doneRows(g: Game): QuestRow[] {
  const out: QuestRow[] = [];
  for (const id of g.c.questOrder) {
    const q = g.s.quests[id];
    const def = g.c.quests[id];
    if (!q?.done || !def) continue;
    out.push({
      id,
      name: fill(g, def.name),
      next: '',
      num: '',
      who: def.giver ? cast(g, def.giver) : '',
      tracked: false,
      done: true,
    });
  }
  return out;
}

/** One line, no more: the first sentence of a longer step line. */
function firstSentence(s: string): string {
  const t = s.trim();
  const m = /^(.+?[.!?])\s/.exec(t);
  return m ? m[1]! : t;
}

export interface QuestHint {
  /** at most 2 short sentences */
  text: string;
  /** a thing or a mob to show as a picture, or '' */
  icon: string;
  /** the key to press when she is there ('Space', 'E', 'B', 'R'), or '' */
  key: string;
}

/** The hint for a quest she asks for on the page: where to go and what to do there. */
export function questHint(g: Game, qid: string): QuestHint {
  const S = g.c.strings;
  const def = g.c.quests[qid];
  const q = g.s.quests[qid];
  if (!def || !q || q.done) return { text: '', icon: '', key: '' };
  // the hint rule also works out the star's place, which is the tracked quest's: keep that as it was
  const rt = g.rt;
  const restock = rt.restock;
  const up = rt.targetUp;
  const h = worldHint(g, qid);
  rt.restock = restock;
  rt.targetUp = up;
  // the way to the find is shut: the hint and its picture are the story quest's, so the words name it
  const story = storyFirstLine(g, qid);
  if (story) return { text: story, icon: h.icon, key: '' };
  const st = def.steps[q.step];
  if (st?.t === 'fetch' && st.item === 'lost_joey' && h.at && count(g, st.item) < (st.n ?? 1)) {
    const text = h.key
      ? 'A joey is right here. Pick it up.'
      : `Look for a joey near ${where(g, h.at.area, h.at.x, h.at.y)}.`;
    return { text, icon: h.icon, key: 'Space' };
  }
  // a hand-in or find she cannot do yet is about getting the thing first, not about the person
  const have = st && 'item' in st && (st.t === 'deliver' || st.t === 'fetch') ? count(g, st.item) : 0;
  const get = st && (st.t === 'deliver' || st.t === 'fetch') && have < (st.n ?? 1) ? st : null;
  const what = get ? `${(get.n ?? 1) - have} ${itemName(g, get.item, (get.n ?? 1) - have)}` : '';
  const who = get ? '' : st?.t === 'talk' ? st.who : st?.t === 'deliver' ? st.to : !st ? def.giver : '';
  const parts: string[] = [];
  if (h.at) {
    const here = h.at.area === g.s.area && Math.hypot(h.at.x + 0.5 - g.s.x, h.at.y + 0.5 - g.s.y) < 4;
    const place = where(g, h.at.area, h.at.x, h.at.y);
    if (here && who)
      parts.push((S.qhint_here_who ?? '{who} is right here!').replace('{who}', charName(g, cast(g, who))));
    else if (here) parts.push(S.qhint_here ?? 'It is right here!');
    else if (get)
      parts.push((S.qhint_get ?? 'Get {what} at {place}.').replace('{what}', what).replace('{place}', place));
    else if (who)
      parts.push(
        (S.qhint_find ?? 'Find {who} at {place}.')
          .replace('{who}', charName(g, cast(g, who)))
          .replace('{place}', place),
      );
    else parts.push((S.qhint_go ?? 'Go to {place}.').replace('{place}', place));
  } else if (get) parts.push((S.qhint_get_any ?? 'Get {what}.').replace('{what}', what));
  else if (who) parts.push((S.qhint_find_any ?? 'Look for {who}.').replace('{who}', charName(g, cast(g, who))));
  if (get && !h.at) {
    const source = whereFrom(g, get.item);
    if (source !== (S.from_look ?? 'Look around')) parts.push(source + '.');
  }
  if (h.text && S[h.text] && !(get && !h.at)) parts.push(fill(g, S[h.text]!));
  const key = h.key || (h.at ? keyFor(st?.t) : '');
  if (!parts.length) parts.push(S.hint_look ?? 'Look around for it.');
  return { text: parts.slice(0, 2).join(' '), icon: h.icon, key };
}

/** An item's name for a count, as the step lines say it ("logs", "an egg" without the article). */
function itemName(g: Game, id: string, n: number): string {
  const d = g.c.items[id];
  return d ? (n === 1 ? d.name : (d.names ?? d.name + 's')) : id;
}

/** The key a step is done with once she is there (as worldHint gives it when she is close: hints.ts). */
function keyFor(t: string | undefined): string {
  if (t === 'craft' || t === 'upgrade') return 'E';
  if (t === 'place') return 'B';
  if (t === 'grow') return 'R';
  if (t === 'reach' || t === 'night' || t === 'lead') return '';
  return 'Space';
}

/** A place's name for a hint: on the island the nearest named place; in a room the room's own name. */
function where(g: Game, area: string, x: number, y: number): string {
  const a = g.c.areas[area];
  if (!a) return '';
  const name = a.indoor ? a.name : placeName(g, area, x, y);
  return fill(g, name).replace(/^(The|A|Your) /, (w) => w.toLowerCase());
}
