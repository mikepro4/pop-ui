// What an easing is called and what its numbers are, as the easing parts write them: the preset's name (or the
// kind's: "Its own curve", "Spring", "4 steps"), and a curve's four numbers (".16 1 .30 1"), a spring's felt length
// and bounce ("0.42 s · 0.3"). Pure functions over the words in force.
import { bezierOf, kindOf, stepsOf } from '../time/ease.ts';
import { feltOf } from '../time/felt.ts';
import { springOf } from '../time/spring.ts';
import type { Ease, EasePreset } from '../time/types.ts';
import type { EaseMessages } from './ease-messages.ts';

/** The preset an easing is, by its spelling, or undefined. */
export function presetOf(ease: Ease, presets: readonly EasePreset[]): EasePreset | undefined {
  return presets.find((p) => p.ease === ease);
}

/** A preset's name in the words in force: translated by its id, else its own English name. */
export const presetName = (preset: EasePreset, words: EaseMessages): string => words.easeNames[preset.id] ?? preset.name;

/** What an easing is called: its preset's name, or its kind's. */
export function easeTitle(ease: Ease, words: EaseMessages, presets: readonly EasePreset[]): string {
  const preset = presetOf(ease, presets);
  if (preset) return presetName(preset, words);
  const kind = kindOf(ease);
  if (kind === 'curve') return words.ownCurve;
  if (kind === 'spring') return words.spring;
  if (kind === 'steps') return words.steps(stepsOf(ease) ?? 0);
  if (kind === 'points') return words.curveWithPoints;
  return words.kindNames[kind];
}

/** A number of a curve as the row writes it: whole as it is, else two decimals without the leading zero (".30", "-.50"). */
export function short(n: number): string {
  if (Number.isInteger(n)) return String(n);
  const text = n.toFixed(2);
  return text.replace(/^(-?)0\./, '$1.');
}

/** A number with at most `places` decimals, trailing zeros dropped. */
export const trim = (n: number, places = 2): string => String(Math.round(n * 10 ** places) / 10 ** places + 0);

/** An easing's numbers: a curve's four, a spring's felt length and bounce, a count of steps; empty for the rest. */
export function easeFigures(ease: Ease, words: EaseMessages): string {
  const kind = kindOf(ease);
  if (kind === 'curve') {
    const b = bezierOf(ease);
    return b ? b.map(short).join(' ') : '';
  }
  if (kind === 'spring') {
    const spring = springOf(ease)!;
    return `${feltOf(spring).toFixed(2)} ${words.secondsShort} · ${trim(spring.bounce)}`;
  }
  if (kind === 'steps') return words.steps(stepsOf(ease) ?? 0);
  return '';
}

/** Text compared without case or accents, in the document's language: what find matches on. */
export function folded(text: string, lang?: string): string {
  let lower: string;
  try {
    lower = text.toLocaleLowerCase(lang || undefined);
  } catch {
    lower = text.toLowerCase();
  }
  return lower.normalize('NFD').replace(/\p{M}/gu, '');
}

/**
 * Whether `query` finds `text`: from the start of the text, or (three letters or more) from the start of any word
 * inside it. Every word of the query must be found.
 */
export function finds(text: string, query: string, lang?: string): boolean {
  const q = folded(query, lang).trim();
  if (!q) return true;
  const t = folded(text, lang);
  const words = t.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return q.split(/\s+/).every((part) => {
    const bare = part.replace(/[^\p{L}\p{N}]+/gu, '');
    if (!bare) return true;
    if (t.startsWith(part) || (words[0] ?? '').startsWith(bare)) return true;
    return bare.length >= 3 && words.some((w) => w.startsWith(bare));
  });
}
