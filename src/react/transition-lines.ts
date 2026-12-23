'use client';
// The lines of a transition's menu, in three groups: what it is (its length and easing, its kind, a look at it), a frame
// more or less of it and of its cut, and none of it. Only what the application lets be changed is there; a line that
// cannot act now is off, and says why where that is not plain to see.
import type { MenuEntry } from './menu-lines.ts';
import { drawIcon } from './parts.ts';
import type { JoinKind } from './transition-chip.ts';
import type { Cut } from './transition-math.ts';
import type { TransitionsMessages } from './transitions-messages.ts';

/** The kinds as a list shows them: those of no group first, then each group under its name. */
export function kindsInGroups(kinds: readonly JoinKind[]): { name: string | undefined; kinds: JoinKind[] }[] {
  const groups = new Map<string | undefined, JoinKind[]>([[undefined, []]]);
  for (const kind of kinds) groups.set(kind.group, [...(groups.get(kind.group) ?? []), kind]);
  return [...groups].filter(([, some]) => some.length).map(([name, some]) => ({ name, kinds: some }));
}

export type JoinActs = {
  cut: Cut;
  words: TransitionsMessages;
  kinds: readonly JoinKind[];
  /** Its kind; null on a plain cut. */
  kind: string | null;
  /** The transitions can be changed. */
  edits: boolean;
  /** How far its cut can go; null where cuts are not moved. */
  room: { back: number; on: number } | null;
  /** Frames off its beat; undefined where there is none. */
  off: number | undefined;
  /** The easing's own lines. */
  easing: readonly MenuEntry[];
  onEdit(): void;
  /** The application's own picker of kinds; without one they are a list here. */
  onChooseKind: (() => void) | undefined;
  onKind(kind: string): void;
  onPlay: (() => void) | undefined;
  /** A frame longer, or shorter. */
  onLonger(by: 1 | -1): void;
  /** Its cut so many frames on, or back. */
  onMove(by: number): void;
  onNone(): void;
};

export function joinLines(a: JoinActs): MenuEntry[] {
  const { words, edits, room, off } = a;
  const { frames, most } = a.cut;
  const line = (id: string, label: string, onSelect: () => void, more: { keys?: string; disabled?: boolean | string; danger?: boolean } = {}): MenuEntry => ({ id, label, onSelect, ...more });
  const kind: MenuEntry[] = a.onChooseKind
    ? [line('kind', words.chooseKind, a.onChooseKind)]
    : a.kinds.length
      ? [
          {
            id: 'kind',
            label: words.chooseKind,
            items: kindsInGroups(a.kinds).flatMap(({ name, kinds }): MenuEntry[] => [
              ...(name === undefined ? [] : [{ type: 'label' as const, label: name }]),
              ...kinds.map((one) => ({ id: `kind:${one.id}`, label: one.name, icon: drawIcon(one.icon), checked: one.id === a.kind, onSelect: () => a.onKind(one.id) })),
            ]),
          },
        ]
      : [];
  // With nothing to change its easing is only read.
  const easing: readonly MenuEntry[] = !frames ? [] : edits ? [{ id: 'easing', label: words.itsEasing, items: a.easing }] : a.easing.filter((entry) => 'id' in entry && (entry.id === 'copy' || entry.id === 'css'));
  const groups: (readonly MenuEntry[])[] = [
    [...(edits ? [line('edit', words.edit, a.onEdit, { keys: '↵' }), ...kind] : []), ...easing, ...(a.onPlay ? [line('play', words.play, a.onPlay, { keys: 'Space' })] : [])],
    [
      ...(edits
        ? [
            line('longer', words.longer, () => a.onLonger(1), { keys: '⌥ ←', disabled: frames >= most && words.atMost(most) }),
            line('shorter', words.shorter, () => a.onLonger(-1), { keys: '⌥ →', disabled: frames === 0 }),
          ]
        : []),
      ...(room
        ? [
            line('earlier', words.earlier, () => a.onMove(-1), { keys: '⇧ ←', disabled: room.back < 1 && words.noRoom }),
            line('later', words.later, () => a.onMove(1), { keys: '⇧ →', disabled: room.on < 1 && words.noRoom }),
            ...(off === undefined ? [] : [line('beat', words.toTheBeat, () => a.onMove(-off), { disabled: off === 0 ? words.isOnTheBeat : (off > room.back || -off > room.on) && words.noRoom })]),
          ]
        : []),
    ],
    edits ? [line('none', words.noTransition, a.onNone, { keys: '⌫', danger: true, disabled: frames === 0 })] : [],
  ];
  return groups.filter((group) => group.length).flatMap((group, i) => (i ? [{ type: 'separator' as const }, ...group] : group));
}
