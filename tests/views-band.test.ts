import { afterEach, expect, it, vi } from 'vitest';
import { type ConcertClock, setList } from '../src/core/concert.ts';
import { BandAudio } from '../src/game/show/bandAudio.ts';

afterEach(() => vi.restoreAllMocks());

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

it('asks for a song again after a failed download, waits longer each time, and then plays it', async () => {
  let now = 1000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const start = vi.fn();
  const node = { connect: (next: object) => next, disconnect() {} };
  const context = {
    currentTime: 5,
    state: 'running',
    createBufferSource: () => ({ ...node, start, stop() {} }),
    createGain: () => ({ ...node, gain: { setTargetAtTime() {}, cancelScheduledValues() {} } }),
  };
  let online = false;
  const decode = vi.fn(async () => {
    if (!online) throw new Error('offline');
    return { duration: setList[0]!.end } as AudioBuffer;
  });
  const band = new BandAudio(context as unknown as BaseAudioContext, {} as AudioNode, decode);
  const clock: ConcertClock = { song: 0, ticks: 0 };
  const play = async () => {
    for (let i = 0; i < 5; i++) {
      band.sync(clock);
      await settle();
    }
  };
  await play();
  expect(decode).toHaveBeenCalledTimes(1);
  now += 5000;
  await play();
  expect(decode).toHaveBeenCalledTimes(2);
  now += 5000;
  await play();
  expect(decode).toHaveBeenCalledTimes(2);
  now += 5000;
  online = true;
  await play();
  expect(decode).toHaveBeenCalledTimes(3);
  expect(start).toHaveBeenCalledTimes(1);
  band.dispose();
});
