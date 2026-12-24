import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'StepsCard',
  family: 'chat',
  release: '0.3',
  entry: '/draft',
  exports: [
    'StepsCard',
    'CardStepState',
    'CardStep',
    'StepsCardProps',
  ],
  purpose: 'A welcoming card of numbered steps with their state in colour (done in green, next in the accent, to come in grey), a small picture of the consumer’s, and one button for the next step only: the pattern for getting something set up (connecting, signing in, installing), in the consumer’s own words.',
  anatomy: [
    { part: 'Card', measure: 'Radius 14 (the 3xl radius), padding 14 px, 14 px between its parts; the raised ground with a soft light of the accent at its top (a radial gradient of 22% over 90 px), an even 1 px inner line', note: 'Done: the light in the success colour' },
    { part: 'Picture', measure: 'The consumer’s (`picture`), at most 72 px tall, centred' },
    { part: 'Head', measure: 'The title at 14 px weight 600 in ink 1 saying what to do, not what is wrong; the lead under it at 12 px in ink 2' },
    { part: 'Steps', measure: 'Rows at least 40 px, padding 6 × 8 px, 4 px apart, radius 10; a 22 px true circle (touch 32) with the number (or a tick when done); the title at 12 px weight 600, its line at 11 px', note: 'done: the circle at 22% success with a tick, words in ink 2; next: the row on 12% accent, the circle in the accent’s fill, its button under its words; to come: the circle in the fill 2, words in ink 3' },
    { part: 'Button', measure: 'One chosen Button (24 px; comfortable 32, touch 44) for the next step only, under its words so the words keep the card’s width' },
    { part: 'Foot', measure: 'The consumer’s quiet words at 11 px in ink 3 (a lock and “stays on your computer”)' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';

export function StepsCard(props: StepsCardProps): JSX.Element;

export type CardStepState = 'done' | 'next' | 'to-come';

export type CardStep = {
  id: string;
  title: string;
  more?: string;
  state: CardStepState;
  /** The word on its button, which only the next step has. */
  action?: string;
  /** Where the next step has no \`action\`: what stands in the button's place, such as a code to compare. */
  aside?: ReactNode;
};

export type StepsCardProps = {
  /** What to do, rather than what is wrong: "Turn sharing on", not "Sharing is off". */
  title: string;
  lead?: string;
  /** A small picture over the words; it is made no taller than 72 px. */
  picture?: ReactNode;
  steps: readonly CardStep[];
  /** A press of the next step's button. Answer with a promise, and the button shows that it is worked on until then. */
  onAction?(step: string): void;
  /** Quiet words under the steps. */
  foot?: ReactNode;
  /** What stands in the place of the title and the steps once every step is done. Left out, the steps stay. */
  done?: {
    title: string;
    lead?: string;
  };
  /** Its name for a screen reader. Default: its title. */
  label?: string;
  ref?: Ref<HTMLElement>;
};`,
  example: `function SignIn({ step, act }: { step: number; act: (id: string) => void }) {
  const state = (i: number): CardStepState => (i < step ? 'done' : i === step ? 'next' : 'to-come');
  return (
    <StepsCard title="Connect your account" lead="Two steps, about a minute, once." onAction={act}
      done={{ title: 'Connected', lead: 'Ask for anything.' }}
      steps={[
        { id: 'install', title: 'Install the helper', more: 'For Mac, 12 MB.', state: state(0), action: 'Download' },
        { id: 'approve', title: 'Approve this browser', more: 'It asks once.', state: state(1), action: 'Approve' },
      ]} />
  );
}`,
  contract: [
    'The steps’ states are the consumer’s and drawn as given; done in the success colour, next in the accent, to come in grey: colour says the state and nothing else, and the number or tick and the words say it too.',
    'Only the next step has a button (its `action`), and of several that are next only the first; a press calls onAction with the step’s id. A next step with no action, or a card with no onAction, shows its `aside` (a “Waiting…”, a code) in its place.',
    'When every step is done the light at the top turns to the success colour, and with `done` given the steps go and its title and lead speak; without it the steps stay.',
    'The words, the picture and the foot are all the consumer’s; the card’s own words are only heard: which step of how many, and how it stands.',
    'Never: a red or a warning colour for a step not yet done (nothing is wrong, something is to do); a line along one edge of a step; more than one chosen button.',
  ],
  states: [
    { state: 'rest', shows: 'The card with its picture, head and steps.' },
    { state: 'hover', shows: 'The next step’s button one step of fill; rows take no hover.' },
    { state: 'focus', shows: 'The button’s ring; the card’s own where its button has gone with its step and there is no other.' },
    { state: 'loading', shows: 'The next step’s button loading (it keeps its width) until the promise that onAction answered with is settled.' },
    { state: 'done', shows: 'Every step done: the light in the success colour; with `done`, the steps gone and its title and lead.' },
    { state: 'next', shows: 'The next step on 12% accent, its circle in the accent with the number, its button under its words.' },
    { state: 'to-come', shows: 'A grey circle with the number, words in ink 3, no button.' },
  ],
  keys: [
    { keys: '⇥', does: 'To the next step’s button (the card’s only control of its own).' },
    { keys: '↵', does: 'Press it.' },
    { keys: 'Space', does: 'Press it.' },
  ],
  pointer: [
    'Press the next step’s button: onAction.',
    'Right click: the surface’s menu (the card has none of its own).',
  ],
  touch: [
    'Under the touch scope it is the same card, its button 44 px, words at 15 px.',
  ],
  a11y: {
    role: 'region (a named section) holding an ordered list; each step a listitem.',
    name: '`label`, or the title.',
    says: '“Connect your account, region. Install the helper, step 1 of 2, done. Approve this browser, step 2 of 2, next. Approve, button.” As the steps change, the one that is next now, or that all is done, is said once.',
    notes: [
      'The step’s state is in its text (messages.chat.stepOf), not only in colour.',
    ],
  },
  tokens: [
    '--pu-ground-raised',
    '--pu-radius-3xl',
    '--pu-radius-xl',
    '--pu-radius-round',
    '--pu-corner-shape',
    '--pu-accent',
    '--pu-success',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-type',
    '--pu-type-sm',
    '--pu-type-title',
    '--pu-weight-title',
    '--pu-stepscard-pad',
    '--pu-stepscard-glow',
    '--pu-stepscard-next',
    '--pu-stepscard-number',
    '--pu-stepscard-light',
    '--pu-stepscard-line',
    '--pu-stepscard-small',
  ],
  doDont: [
    { do: 'Title the card with what to do (“Connect your account”).', dont: 'Title it with what is wrong (“Not connected”).' },
    { do: 'Give only the next step a button.', dont: 'Put a button on every step: the person has to work out which comes first.' },
    { do: 'Draw the number in a true circle (corner-shape round).', dont: 'Let the superellipse turn it into a squircle.' },
  ],
  size: 12576,
};
