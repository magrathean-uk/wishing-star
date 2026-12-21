// Cues in seconds for the local video editions. The audio files live outside
// the source tree. Keep the complete tracks intact, including their credits.
export const setList = [
  { id: 'golden', title: 'Golden', artist: 'HUNTR/X', lead: 'rumi', bpm: 123, start: 3.355, end: 194.38, gain: 0.94 },
  {
    id: 'soda-pop',
    title: 'Soda Pop',
    artist: 'Saja Boys',
    lead: 'mira',
    bpm: 126,
    start: 13.86,
    end: 163.5,
    gain: 0.95,
  },
  {
    id: 'takedown',
    title: 'Takedown',
    artist: 'HUNTR/X',
    lead: 'zoey',
    bpm: 140,
    start: 5.621,
    end: 173.75,
    gain: 0.78,
  },
] as const;
export type Song = (typeof setList)[number];
export function songLength(song: Song): number {
  return song.end - song.start;
}
export const entrance = {
  hello: 3,
  lights: 6.8,
  dedication: 10,
  unpack: 12.9,
  rig: 15.5,
  power: 17,
  rise: 17.55,
  play: 19.5,
} as const;
export const changeTicks = 96;
export interface ConcertClock {
  song: number;
  ticks: number;
  entrance?: number;
  // Runtime only. Keep the previous beat during a change of places, and
  // one continuous clock for the camera and snow across song boundaries.
  from?: number;
  fromTicks?: number;
  elapsed?: number;
  countIn?: number;
  failed?: boolean;
  speaker?: { saved: number; level: number };
}
/** This speaker belongs to the show. A change under Options still takes
 * precedence and no volume change leaks into a story save. */
export function concertLevel(clock: ConcertClock | undefined, saved: number) {
  if (!clock?.speaker) return saved;
  if (clock.speaker.saved !== saved) {
    clock.speaker = undefined;
    return saved;
  }
  return clock.speaker.level;
}
export function toggleSpeaker(clock: ConcertClock, saved: number) {
  const level = concertLevel(clock, saved) > 0 ? 0 : saved || 0.5;
  clock.speaker = { saved, level };
  clock.failed = false;
}

export function openConcert(): ConcertClock {
  return { song: 0, ticks: 0, entrance: 0 };
}

/** A press leftover from dialogue mustn't skip the greeting. Count the
 * clock even on mute. Play the entrance once, then repeat just the music. */
export function playConcert(clock: ConcertClock, next: boolean, leave: boolean, previous: boolean): boolean {
  if (leave) return false;
  if (clock.entrance !== undefined) {
    clock.entrance++;
    if (next && clock.entrance >= 15) {
      clock.entrance = undefined;
      clock.countIn = 27;
    } else if (clock.entrance >= entrance.play * 60) clock.entrance = undefined;
    return true;
  }
  clock.elapsed = (clock.elapsed ?? 0) + 1;
  if (clock.countIn) clock.countIn--;
  else clock.ticks++;
  const manual = clock.ticks >= 15 && (next || previous);
  if (manual || clock.ticks >= Math.round(songLength(setList[clock.song]!) * 60)) {
    clock.from = clock.song;
    clock.fromTicks = clock.ticks;
    clock.song = (clock.song + (manual && previous ? -1 : 1) + setList.length) % setList.length;
    clock.ticks = 0;
    clock.countIn = changeTicks;
    clock.failed = false;
  }
  return true;
}
