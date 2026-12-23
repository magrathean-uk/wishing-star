// The game draws the balloon and asks for the toys with its own copy of the room server's numbers. One changed alone
// would show children a hit that the room refuses, so they are compared here with the shipped tools/release/room.js.
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../src/game/audio.ts', () => ({ Sound: {} }));
vi.mock('../src/game/input.ts', () => ({ Keys: class {}, touchState: {} }));

import { GRAV } from '../src/game/meet/keepy.ts';
import { BAT_GAP_MS, LOW, REACH, SHARED_OBJECTS, STAND } from '../src/game/meet/Meet.ts';
import { MEET, RACE_BOX } from '../src/game/meet/visit.ts';

const dir = mkdtempSync(join(tmpdir(), 'ws-numbers-'));
// outside the repository there is no package.json, so the file is read as the CommonJS it is
copyFileSync(resolve(import.meta.dirname, '../tools/release/room.js'), join(dir, 'room.js'));
const room = createRequire(join(dir, 'x.js'))('./room.js')._ as Record<string, unknown>;
afterAll(() => rmSync(dir, { recursive: true, force: true }));

it('uses the balloon and race numbers of the room', () => {
  expect({ G: GRAV, REACH, LOW, GAP_MS: BAT_GAP_MS, STAND, RACE_START: RACE_BOX }).toEqual({
    G: room.G,
    REACH: room.REACH,
    LOW: room.LOW,
    GAP_MS: room.GAP_MS,
    STAND: room.STAND,
    RACE_START: room.RACE_START,
  });
  expect(MEET.places.race_finish!.x).toBe(room.RACE_FINISH_X);
});

it('shares the same toys as the room', () => {
  expect([...SHARED_OBJECTS].map(String).sort()).toEqual(Object.keys(room.SEAT_OBJECTS as object).sort());
});
