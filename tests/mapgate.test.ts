import { expect, it } from 'vitest';
import type { AreaDef } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { mapGates } from '../tools/check/mapgate.ts';

it('finds every region shut behind its own gate on the shipped map', () => {
  expect(mapGates().problems).toEqual([]);
});

it('does not take an ordinary tree for a gate: she can chop it down', () => {
  const island = content.areas.island!;
  const trees: AreaDef = {
    ...island,
    objects: island.objects.map((o) =>
      o.id.startsWith('bridge_bush_') ? { ...o, id: o.id.replace('bridge_bush_', 'tree_'), type: 'oak' } : o,
    ),
  };
  const { problems } = mapGates({ ...content, areas: { ...content.areas, island: trees } });
  expect(problems).toContain('closed: region B reached with every gate closed');
});
