// The beats of a tempo: where they fall, which of them opens a bar, the one nearest a moment, and how many frames off
// it a moment stands. A beat is worked out from its number each time, never by adding one step to the last, so the ten
// thousandth stands as exactly as the first. No tempo is found in a sound here: the numbers are given.

/** A tempo: beats a minute, where beat 1 falls (seconds; default 0), and beats to a bar (default 4). */
export type Tempo = { bpm: number; first?: number; perBar?: number };
/** A beat: its moment, its number (1 at `first`, 0 and below before it), and whether it opens a bar. */
export type Beat = { t: number; n: number; bar: boolean };

/** Two moments nearer than this are one: a beat on the very end of a span is in it, whatever the sum left over. */
const SAME = 1e-6;

/** A tempo as it is reckoned with, every number of it there; null for one that has no beats (no rate, or no number). */
export function readTempo(tempo: Tempo): { bpm: number; first: number; perBar: number } | null {
  const { bpm, first = 0, perBar = 4 } = tempo;
  if (!(bpm > 0 && bpm < Infinity) || !Number.isFinite(first)) return null;
  return { bpm, first, perBar: perBar >= 1 && perBar < Infinity ? Math.round(perBar) : 4 };
}

/** The beats inside [from, to], in seconds. A tempo that is no tempo has none. */
export function beatsIn(from: number, to: number, tempo: Tempo): Beat[] {
  const read = readTempo(tempo);
  if (!read || !Number.isFinite(from) || !Number.isFinite(to)) return [];
  const { bpm, first, perBar } = read;
  const out: Beat[] = [];
  const last = Math.floor(((to + SAME - first) * bpm) / 60);
  for (let k = Math.ceil(((from - SAME - first) * bpm) / 60); k <= last; k += 1) out.push({ t: first + (k * 60) / bpm, n: k + 1, bar: k % perBar === 0 });
  return out;
}

/** The moment of the beat nearest `t`; NaN when the tempo has none. For the nearest bar, ask with the bar's own rate. */
export function nearestBeat(t: number, tempo: Tempo): number {
  const read = readTempo(tempo);
  if (!read) return NaN;
  return read.first + (Math.round(((t - read.first) * read.bpm) / 60) * 60) / read.bpm;
}

/**
 * How far a moment is from its nearest beat, in whole frames of `fps`: positive after it, negative before it, 0 on it.
 * A beat seldom falls on a frame: up to half a frame either way, where no frame is nearer to it, is on the beat.
 */
export function offBeat(t: number, tempo: Tempo, fps: number): number {
  const frames = (t - nearestBeat(t, tempo)) * fps;
  // What a moment kept to a millionth of a second has lost is in seconds too, and so many more of a frame as frames are short.
  const whole = Math.max(0, Math.ceil(Math.abs(frames) - 0.5 - SAME * fps));
  return whole === 0 ? 0 : Math.sign(frames) * whole;
}
