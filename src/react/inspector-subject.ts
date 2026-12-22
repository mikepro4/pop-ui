'use client';
// What the inspector and its rail are about, drawn: one thing, several, or nothing chosen (the piece itself), with the
// kind's tile, the name and what it is; and which tabs apply to it. Shared by both, so that folding changes neither.
import { createElement as h, type JSX } from 'react';
import { LayersIcon } from '../icons/icons.ts';
import type { InspectorMessages } from './inspector-messages.ts';
import type { KindHue } from './layer-tree-model.ts';
import { drawIcon, type IconLike } from './parts.ts';
import type { Tab } from './tabs.ts';

/** What the inspector is about: one thing, several, or nothing chosen (the frame, the piece). */
export type InspectorSubject =
  | { kind: 'one'; name: string; what?: string; icon?: IconLike; hue?: KindHue }
  | { kind: 'several'; count: number; what?: string }
  | { kind: 'none'; name: string; what?: string; icon?: IconLike };

/** The subject in words: its name (several: how many), and with what it is, as a reader hears it. */
export function subjectWords(subject: InspectorSubject, words: InspectorMessages): { name: string; said: string } {
  const name = subject.kind === 'several' ? words.severalChosen(subject.count) : subject.name;
  return { name, said: [name, subject.what].filter(Boolean).join(', ') };
}

/** The first letter of a word, in an icon's place. */
export function Letter(props: { of: string }): JSX.Element {
  return h('span', { className: 'pu-inspector__letter' }, Array.from(props.of)[0]);
}

/** The kind's tile: its icon in its hue on a tint of it. Several, and nothing chosen, have no hue. Without an icon there
 *  is none, but where the tile is all there is to see (the rail), which shows the name's first letter. */
export function SubjectTile(props: { subject: InspectorSubject; alone?: boolean }): JSX.Element | null {
  const { subject } = props;
  const icon = subject.kind === 'several' ? LayersIcon : (subject.icon ?? (props.alone ? h(Letter, { of: subject.name }) : undefined));
  if (icon === undefined) return null;
  const hue = subject.kind === 'one' ? subject.hue : undefined;
  return h('span', { className: 'pu-inspector__tile', 'data-pu-kind-hue': hue === undefined ? undefined : String(hue), 'aria-hidden': true }, drawIcon(icon));
}

/** The same tabs for every subject, in the same order: one that does not apply is dimmed where it stands, and what hangs
 *  off its word (a count, a dot of another subject's view) goes, which moves nothing. */
export function tabsFor<T extends string>(tabs: readonly Tab<T>[], applies: ((tab: T) => true | string) | undefined): readonly Tab<T>[] {
  if (!applies) return tabs;
  return tabs.map((tab) => {
    const answer = applies(tab.id);
    if (answer === true) return tab;
    const { count: _count, dot: _dot, ...rest } = tab;
    return { ...rest, disabled: answer || true };
  });
}
