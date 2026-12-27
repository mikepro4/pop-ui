'use client';
// A count, a word or a dot on something: how many, what state, of which kind. It says and never acts: it takes no press and
// no focus of its own, and a press on it is a press on what it marks. Its word stands in the middle of its pill. Hung off
// its parent's top end (`on`) it is out of the flow, so what it marks neither moves nor grows as a count comes or changes.
//
// A count is written as a person writes it in the page's language (count-words.ts). Where what is drawn says less than the
// count does (99+, 133k, a dot), the whole of it is said in its place; `label` says it in the application's own words.
import { createElement as h, type JSX, type ReactNode, type Ref } from 'react';
import { wholeCount, writeCount } from './count-words.ts';
import { useLanguage } from './language.ts';
import type { KindHue } from './layer-tree-model.ts';
import { usePageTheme } from './page-theme.ts';
import { Skeleton } from './skeleton.ts';

export type BadgeProps = {
  /** A word or two: "Draft". Leave out for a count or a dot. */
  children?: ReactNode;
  /** How many. None (0) draws nothing. */
  count?: number;
  /** Over it the count says max+. Default 99; Infinity writes every count, a long one short ("133k"). */
  max?: number;
  dot?: boolean;
  /** neutral (default) for words and counts; key for what is keyed in time; the statuses for status only. */
  tone?: 'neutral' | 'key' | 'info' | 'success' | 'warning' | 'danger';
  /** Of this kind: its hue tinted (instead of a tone). */
  hue?: KindHue;
  /** Hung off its parent's top end, out of the flow (the parent sets position: relative): a tab, a button, a word. */
  hung?: boolean;
  /** The count is not known yet: a breathing well of the badge's least size stands in its place. */
  loading?: boolean;
  /** What it means, for a reader, when the words alone do not say it: "3 unread". It is said in place of them. */
  label?: string;
  ref?: Ref<HTMLSpanElement>;
};

export function Badge(props: BadgeProps): JSX.Element | null {
  const { children, count, max = 99, dot = false, tone = 'neutral', hue: kind, hung: on = false, loading = false, label, ref } = props;
  const language = useLanguage();
  usePageTheme();
  const hung = on ? '' : undefined;
  if (loading) return h('span', { ref, className: 'pu-badge', 'data-form': 'loading', 'data-on': hung }, h(Skeleton, { shape: 'round', width: '100%' }));

  const many = count === undefined ? undefined : Math.floor(count);
  // Nothing to say: no such thing, or a word that is not there. (Not a number is not over none either.)
  if (many === undefined ? !dot && (children === undefined || children === null || typeof children === 'boolean' || children === '') : !(many > 0)) return null;

  const over = many !== undefined && many > max;
  const drawn = many === undefined ? children : over ? `${writeCount(Math.floor(max), language)}+` : writeCount(many, language);
  const whole = many === undefined ? undefined : wholeCount(many, language);
  const said = label ?? (whole !== undefined && (dot || drawn !== whole) ? whole : undefined);
  return h(
    'span',
    {
      ref,
      className: 'pu-badge',
      'data-form': dot ? 'dot' : many === undefined ? 'word' : 'count',
      'data-tone': kind === undefined ? tone : undefined,
      'data-pu-kind-hue': kind,
      'data-on': hung,
      // A dot that nothing is said of is decoration.
      'aria-hidden': dot && said === undefined ? true : undefined,
    },
    dot
      ? h('span', { className: 'pu-badge__dot', 'data-pu-round': '' })
      : // Whichever way the page is read, a word too long for its place is cut at its own end, and 99+ has its plus after it.
        h('span', { className: 'pu-badge__word', dir: many === undefined ? 'auto' : over ? 'ltr' : undefined, 'aria-hidden': said === undefined ? undefined : true }, drawn),
    said === undefined ? null : h('span', { className: 'pu-badge__said' }, said),
  );
}
