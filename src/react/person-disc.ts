'use client';
// A person as a disc: the first letters of the name on their colour, or the picture of them in a ring of it. What stands for the
// name is unheard: whatever holds the disc says who it is. Where another disc lies over its end (`under`) there is room for one
// letter alone.
import { createElement as h, type CSSProperties, type JSX } from 'react';
import { firstLetter } from './first-letter.ts';
import { initialsOf, type Person } from './people.ts';

/** What the stylesheet reads a person's colour from. */
export const inColour = (colour: string | undefined): CSSProperties => ({ '--pu-person': colour }) as CSSProperties;

export function PersonDisc(props: { person: Person; colour: string | undefined; under?: boolean }): JSX.Element {
  const { name, picture, away } = props.person;
  const letters = initialsOf(name);
  // (The letters lie under the picture: they are seen until it is there, and where it never comes.)
  return h(
    'span',
    { className: 'pu-person', 'data-pu-round': '', 'data-away': away || undefined, 'aria-hidden': true, style: inColour(props.colour) },
    props.under ? firstLetter(letters) : letters,
    picture ? h('img', { className: 'pu-person__picture', src: picture, alt: '', draggable: false }) : null,
  );
}
