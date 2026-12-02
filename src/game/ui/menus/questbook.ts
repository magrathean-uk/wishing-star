// The quest book's two choosing rules (key Q), kept here with no Phaser so a test can reach them.
import { test } from '../../../core/cond.ts';
import type { Effects, Game, ItemDef, ToolType } from '../../../core/types.ts';

/** The tool kinds she works towards, in the order the book names them. */
const TOOLS: ToolType[] = ['pick', 'axe', 'spade', 'rod', 'wellies', 'boat', 'bucket'];

const ofKind = (g: Game, kind: ToolType): ItemDef[] =>
  Object.values(g.c.items)
    .filter((it) => it.tool?.type === kind)
    .sort((a, b) => a.tool!.tier - b.tool!.tier);

/** Does a quest she is in the middle of hand out this item (a thing she finds, not makes)? */
function handedOut(g: Game, item: string): boolean {
  const gives = (fx?: Effects) => (fx?.give?.[item] ?? 0) > 0;
  return Object.keys(g.s.quests).some((id) => {
    const q = g.s.quests[id]!;
    const def = g.c.quests[id];
    return !q.done && !!def && (def.steps.some((st) => gives(st.fx)) || gives(def.rewards) || gives(def.onStart));
  });
}

/** The first tool kind she has none of and can get now, with its verb ("Make the ..." or "Find the ..."), or ''. */
export function nextTool(g: Game): string {
  for (const kind of TOOLS) {
    const items = ofKind(g, kind);
    if (items.some((it) => (g.s.pouch[it.id] ?? 0) > 0)) continue;
    const made = items.find((it) => g.s.recipes.some((r) => g.c.recipes[r]?.out === it.id));
    if (made) return `Make the ${made.name}`;
    const found = items.find((it) => handedOut(g, it.id));
    if (found) return `Find the ${found.name}`;
  }
  return '';
}

/** The first friend who is not her hero yet and whose quest is open to her now, or undefined. */
export function openFriend(g: Game): string | undefined {
  for (const id of g.c.questOrder) {
    const def = g.c.quests[id]!;
    const hero = def.rewards?.hero;
    if (def.kind !== 'friend' || !hero || g.s.quests[id]?.done) continue;
    if (g.s.heroes.includes(hero) || hero === g.s.hero || !test(g, def.requires)) continue;
    return hero;
  }
  return undefined;
}
