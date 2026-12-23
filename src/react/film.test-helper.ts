// For the parts' tests only (named *.test-helper.ts, so a published build leaves it out): a film of 45 scenes, 182.64
// seconds, and 1,304 layers. Its scenes run from a third of a second to half a minute, and one of them holds 118 layers.
import type { BarRow } from './timeline-context.ts';
import type { Act, Scene } from './scene-places.ts';

/** Name, seconds, layers. */
const LIGHTHOUSE: readonly (readonly [string, number, number])[] = [
  ['Black screen', 0.5, 13], ['Daybreak', 3.2, 18], ['The harbour', 5.4, 47], ['Nets on the quay', 2.6, 15],
  ['Gulls', 1.15, 24], ['Old map', 2.9, 26], ['The keeper wakes', 4.1, 17], ['Kettle', 1.3, 24],
  ['Stairs', 0.85, 9], ['One hundred and twelve steps', 12.4, 51], ['The lamp room', 6.2, 20],
  ['Dust on glass', 1.7, 13], ['A letter', 3.35, 30], ['Rain begins', 2.2, 39], ['The radio', 1.9, 15],
  ['Storm warning', 2.45, 20], ['Boats turn back', 3.6, 39], ['One boat does not', 2.75, 47],
  ['Waves against the breakwater', 8.9, 53], ['Lightning', 0.35, 13], ['The lamp goes out', 1.1, 35],
  ['Matches', 0.9, 10], ['Hands', 1.4, 34], ['Oil', 1.05, 16], ['A spark', 0.4, 10], ['Nothing', 0.7, 11],
  ['Again', 0.6, 14], ['Light', 2.1, 38], ['The beam finds the boat', 7.3, 28], ['Turning', 1.85, 29],
  ['Rope thrown', 2.3, 33], ['Hauled in', 3.9, 29], ['Two cups', 6.6, 45], ['Morning after', 5.2, 19],
  ['Names on the wall', 4.45, 17], ['The children visit', 9.7, 32], ['How a lens bends light', 27.87, 118],
  ['Drawing the coast', 7.8, 42], ['A new keeper', 3.15, 25], ['Packing', 2.05, 30], ['Last climb', 4.7, 35],
  ['The lamp still turns', 6.9, 33], ['End title', 6.52, 58], ['Black again', 0.95, 7], ['The same harbour, spring', 5.35, 23],
];

/** The acts, by the numbers of their first and last scene. */
const PARTS: readonly (readonly [string, number, number])[] = [
  ['The harbour', 1, 5],
  ['The keeper', 6, 14],
  ['The storm', 15, 21],
  ['In the dark', 22, 28],
  ['The rescue', 29, 33],
  ['What a lens does', 34, 38],
  ['Leaving', 39, 45],
];

export type FilmScene = Scene & { layers: number };

const idOf = (n: number): string => `scene-${n}`;

export const FILM: readonly FilmScene[] = LIGHTHOUSE.map(([name, seconds, layers], i) => ({ id: idOf(i + 1), name, seconds, layers }));
export const FILM_SECONDS = 182.64;
export const FILM_LAYERS = 1304;
export const ACTS: readonly Act[] = PARTS.map(([name, first, last], i) => ({ id: `act-${i + 1}`, name, first: idOf(first), last: idOf(last) }));

/** A film of `count` scenes made of the same scenes over and over, each under a number and an id of its own. */
export function longFilm(count: number): FilmScene[] {
  return Array.from({ length: count }, (_, i) => ({ ...FILM[i % FILM.length]!, id: idOf(i + 1) }));
}

/** Scenes whose names a strip has to cope with: right to left, wide letters, forty letters, a number, none. */
export const HARD_NAMES: readonly string[] = ['المنارة في العاصفة الليلية', '灯台守の長い夜と朝の光', 'Rückkehr der Fischerboote im Sturmwindes', '12', '', 'e\u0301cume', 'مشهد 4: Lamp 灯'];

/** The layers of a scene as rows of the timeline: bars that come in one after another, a few of them the scene long. */
export function layersOf(scene: FilmScene): BarRow[] {
  return Array.from({ length: scene.layers }, (_, i) => {
    const from = i % 5 === 0 ? 0 : (scene.seconds * ((i * 7) % 40)) / 100;
    const to = i % 5 === 0 ? scene.seconds : Math.min(scene.seconds, from + scene.seconds * (0.2 + ((i * 3) % 5) / 10));
    return { kind: 'bar', id: `${scene.id}-layer-${i + 1}`, name: `${scene.name} ${i + 1}`, hue: ((i % 7) + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7, from, to };
  });
}
