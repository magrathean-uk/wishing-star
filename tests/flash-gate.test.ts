import { describe, expect, it } from 'vitest';
import { completeMeasurements, judge, type Sample } from '../tools/bot/flash.ts';

const sample = (area: string, hold = false, lum = 100): Sample => ({ area, hold, lum, fallback: false });
describe('flash handoff gate', () => {
  it('requires the destination and thirty settled frames', () => {
    const good = [sample('cottage'), sample('island', true), ...Array.from({ length: 31 }, () => sample('island'))];
    expect(judge('door', good, 'island').pass).toBe(true);
    expect(judge('door', [sample('cottage', true), ...good.slice(1)], 'island').pass).toBe(false);
    expect(judge('door', good.slice(0, -2), 'island').pass).toBe(false);
    expect(judge('door', good, 'cottage').pass).toBe(false);
    expect(judge('door', [{ ...good[0]!, fallback: true }, ...good.slice(1)], 'island').pass).toBe(false);
    expect(
      judge(
        'door',
        good.map((s, i) => ({ ...s, fallback: i === 2 })),
        'island',
      ).pass,
    ).toBe(false);
    expect(
      judge(
        'door',
        good.map((s, i) => ({ ...s, fallback: i === 2 ? undefined : false })),
        'island',
      ).pass,
    ).toBe(false);
    expect(
      judge(
        'door',
        good.map((s) => ({ ...s, fallback: s.hold })),
        'island',
      ).pass,
    ).toBe(false);
    expect(
      judge('door', [sample('cottage'), ...Array.from({ length: 40 }, () => sample('island', true))], 'island').pass,
    ).toBe(false);
    expect(
      judge(
        'door',
        good.map((s) => ({ ...s, lum: 0 })),
        'island',
      ).pass,
    ).toBe(false);
  });
});

it('accepts only the six distinct required handoffs with usable measurements', () => {
  const rows = ['full', 'reduced'].flatMap((label) =>
    ['door cottage to island', 'door island to cottage', 'square to forest'].map((name) => ({
      name: label + ': ' + name,
      before: 100,
      after: 100,
      min: 93,
      pass: true,
    })),
  );
  expect(completeMeasurements(rows)).toBe(true);
  expect(completeMeasurements(rows.slice(1))).toBe(false);
  expect(completeMeasurements([...rows, rows[0]!])).toBe(false);
  for (const bad of [
    rows[1]!,
    { ...rows[0]!, before: Infinity },
    { ...rows[0]!, after: 0 },
    { ...rows[0]!, min: NaN },
    { ...rows[0]!, pass: false },
  ])
    expect(completeMeasurements([bad, ...rows.slice(1)])).toBe(false);
});
