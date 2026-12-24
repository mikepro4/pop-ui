'use client';
// Ways of setting words, each seen as it would set them: a few tiles, a person's own words drawn in every one. It is
// Tiles (a radio group, one commit for a press, a preview while one is rested on), with a search and the groups over it
// once there are many, and a way to the whole library under it.
//
// The styles are the consumer's: it draws the words (`render`) in its own fonts, sizes and colours. What is here fits
// them: a sample is drawn at its own size and then scaled down as a whole until there is room round it, so a line is
// never broken by its tile or cut, and never scaled up. While `render` gives nothing (a face is still on its way) the
// picture is a still bar, and the tile can be pressed already.
import { createElement as h, useEffect, useMemo, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type Ref } from 'react';
import { SearchIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Button } from './button.ts';
import { Chips } from './chips.ts';
import { useTouchScope } from './density.ts';
import { watchSize } from './float.ts';
import { foldWords } from './fold-words.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { usePicturesMessages } from './pictures-messages.ts';
import { TextField } from './text-field.ts';
import { Tiles } from './tiles.ts';
import type { Commit, ValueEvents } from './types.ts';
import type { Controlled } from './value.ts';

export type StyleItem = {
  id: string;
  name: string;
  /** The id of one of `groups`. */
  group?: string;
  /** One sentence, in its tooltip. */
  about?: string;
  /** true, or the reason as words. */
  disabled?: boolean | string;
};

export type StyleTilesProps<T extends StyleItem = StyleItem> = Controlled<string | null> &
  ValueEvents<string | null> & {
    label: string;
    items: readonly T[];
    /** The words in this style: your fonts, sizes and colours, on a near-black ground. Nothing while its face is still coming. */
    render(item: T, sample: string): ReactNode;
    /** The words drawn: a person's own. Default: each style's name. */
    sample?: string;
    /** Chips that narrow the tiles to one group. */
    groups?: readonly { id: string; name: string }[];
    /** A field that finds a style by its name or its group. Default 'auto': past 12 styles. */
    search?: boolean | 'auto';
    /** Resting on a style is an input, and leaving it a cancel. Default true. */
    preview?: boolean;
    /** The name and the sentence over a style that is rested on. false where the preview says enough. Default true. */
    hint?: boolean;
    /** The whole library: a button under the tiles that says how many it holds. */
    more?: { count: number; onOpen(): void };
    /** The styles are still coming. */
    loading?: boolean;
    ref?: Ref<HTMLDivElement>;
  };

/** Past this many a search stands over them. */
const MANY = 12;
/** Tiles drawn while the styles are still coming. */
const COMING = 6;
/** What is found is said once typing rests this long. */
const SAY_MS = 300;

/** Draws each sample as large as it is, or as much smaller as its tile asks. All are read before any is written. */
function fit(root: Element | null): void {
  const rooms = Array.from(root?.querySelectorAll<HTMLElement>('.pu-styletiles__room') ?? []);
  const scales = rooms.map((room) => {
    const words = room.firstElementChild as HTMLElement;
    return Math.min(1, room.clientWidth / (words.offsetWidth || 1), room.clientHeight / (words.offsetHeight || 1));
  });
  rooms.forEach((room, i) => {
    const words = room.firstElementChild as HTMLElement;
    // (Not laid out yet, or not at all: it is measured as it is.)
    if (room.clientWidth) words.style.scale = scales[i]! < 1 ? String(Math.floor(scales[i]! * 1000) / 1000) : '';
    room.toggleAttribute('data-fitted', room.clientWidth > 0);
  });
}

const isNothing = (drawn: ReactNode): boolean => drawn === null || drawn === undefined || typeof drawn === 'boolean';

export function StyleTiles<T extends StyleItem = StyleItem>(props: StyleTilesProps<T>): JSX.Element {
  const { label, items, render, sample, groups, search = 'auto', preview = true, more, loading = false, onInput, onCancel } = props;
  const words = usePicturesMessages();
  const root = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);
  const touch = useTouchScope(() => root.current);
  const [own, setOwn] = useState<string | null>(props.defaultValue ?? null);
  const value = props.value === undefined ? own : props.value;

  const [typed, setTyped] = useState('');
  const [chosen, setChosen] = useState('');
  const kinds = useMemo(() => (groups ?? []).filter(({ id }) => items.some(({ group }) => group === id)), [groups, items]);
  const group = kinds.some(({ id }) => id === chosen) ? chosen : '';
  const searches = search === 'auto' ? items.length > MANY : search;
  const query = searches ? typed.trim() : '';
  const found = useMemo(() => {
    const asked = foldWords(query).split(/\s+/).filter(Boolean);
    const names = new Map((groups ?? []).map(({ id, name }) => [id, name]));
    return items.filter((item) => {
      if (group && item.group !== group) return false;
      const text = foldWords(`${item.name} ${names.get(item.group ?? '') ?? ''}`);
      return asked.every((word) => text.includes(word));
    });
  }, [items, groups, group, query]);
  const tiles = useMemo(
    () =>
      found.map((item) => {
        const drawn = render(item, sample?.trim() ? sample : item.name);
        const { id, name, about, disabled } = item;
        const picture = isNothing(drawn)
          ? h('span', { className: 'pu-styletiles__coming pu-skeleton', 'aria-hidden': true })
          : h('span', { className: 'pu-styletiles__room', 'aria-hidden': true }, h('span', { className: 'pu-styletiles__sample' }, drawn));
        return { id, name, picture, ...(about === undefined ? {} : { about }), ...(disabled === undefined ? {} : { disabled }) };
      }),
    [found, render, sample],
  );

  // As they are drawn, and again as a tile or the words in one change size (a face has come).
  useBrowserLayoutEffect(() => fit(root.current));
  const waiting = tiles.map(({ id, picture }) => `${id} ${picture.props.className}`).join('\n');
  useBrowserLayoutEffect(() => {
    const rooms = Array.from(root.current?.querySelectorAll('.pu-styletiles__room') ?? []);
    return watchSize(rooms.flatMap((room) => [room, room.firstElementChild]), () => fit(root.current));
  }, [waiting, loading]);

  // How many are left is said once typing rests; not as it is drawn first.
  const asked = `${group}\n${query}`;
  const news = found.length ? words.styles(found.length) : words.noStyle(query);
  const first = useRef(asked);
  useEffect(() => {
    if (first.current === asked) return;
    first.current = '\n\n';
    const timer = setTimeout(() => announce(news, root.current?.ownerDocument), SAY_MS);
    return () => clearTimeout(timer);
  }, [asked, news]);

  const onKeyDownCapture = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.target !== field.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === 'Escape' && typed) {
      // Before the field's own, which would put back what was typed before it, and before what it stands in closes.
      event.preventDefault();
      event.stopPropagation();
      setTyped('');
    } else if (event.key === 'ArrowDown') {
      const stop = root.current?.querySelector<HTMLElement>('[role="radio"][data-tile][tabindex="0"]');
      if (!stop) return;
      event.preventDefault();
      stop.focus();
    }
  };

  const density = touch ? undefined : 'compact';
  return h(
    'div',
    { ref: joinRefs<HTMLDivElement | null>(root, props.ref), className: 'pu-styletiles', 'data-touch': touch || undefined },
    searches || kinds.length > 1
      ? h(
          'div',
          { className: 'pu-styletiles__head', 'data-density': density, onKeyDownCapture },
          searches
            ? h(TextField, {
                ref: field,
                type: 'search',
                label: words.findStyle,
                placeholder: words.findStyle,
                icon: SearchIcon,
                value: typed,
                autoComplete: 'off',
                spellCheck: false,
                onInput: (next: string) => setTyped(next),
                onCommit: () => undefined,
              })
            : null,
          kinds.length > 1
            ? h(Chips<string>, {
                label: words.kindsOfStyle,
                scroll: true,
                options: [{ value: '', label: words.allStyles }, ...kinds.map(({ id, name }) => ({ value: id, label: name }))],
                value: group,
                onCommit: ({ value: next }: Commit<string | null>) => setChosen(next ?? ''),
              })
            : null,
        )
      : null,
    found.length || loading
      ? h(Tiles, {
          label,
          items: tiles,
          value: value ?? '',
          preview,
          ...(props.hint === false ? { hint: false } : {}),
          ...(loading ? { loading: COMING } : {}),
          ...(onInput ? { onInput: (next: string, gesture: string) => onInput(next || null, gesture) } : {}),
          ...(onCancel ? { onCancel: (from: string, gesture: string) => onCancel(from || null, gesture) } : {}),
          onCommit: (commit: Commit<string>) => {
            if (props.value === undefined) setOwn(commit.value || null);
            return props.onCommit({ ...commit, value: commit.value || null, from: commit.from || null });
          },
        })
      : h('p', { className: 'pu-styletiles__none', dir: 'auto' }, words.noStyle(query)),
    more ? h('div', { className: 'pu-styletiles__foot', 'data-density': density }, h(Button, { tone: 'quiet', onClick: () => more.onOpen(), children: words.moreStyles(more.count) })) : null,
  );
}
