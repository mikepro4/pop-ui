// Who is here, as a person at a desk, one under a finger and one who listens have it: the discs, the list of everybody, who is
// picked, and that under a hand nobody moves.
import { dom } from './dom.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { MessagesProvider } from './messages-provider.ts';
import type { Person } from './people.ts';
import { Presence, type PresenceProps } from './presence.ts';
import { cleanup, fire, focusByKeys, mount, press, typeKey, wait } from './render.test-helper.ts';
import { watchSettling, type Settled } from './settling.test-helper.ts';

let moving: Settled | null = null;
const undo: (() => void)[] = [];
afterEach(() => {
  cleanup();
  moving?.stop();
  moving = null;
  for (const back of undo.splice(0)) back();
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
});

const ANA: Person = { id: 'ana', name: 'Ana Reyes', doing: 'In the timeline' };
const BEN: Person = { id: 'ben', name: 'Ben Okafor' };
const CHIYO: Person = { id: 'chiyo', name: 'Chiyo Tanaka', away: true };
const DARIO: Person = { id: 'dario', name: 'Dario Conti' };
const ELIF: Person = { id: 'elif', name: 'Elif Kaya' };
const FEMI: Person = { id: 'femi', name: 'Femi Adeyemi' };
const ALL = [ANA, BEN, CHIYO, DARIO, ELIF, FEMI];

const $ = <E extends Element = HTMLElement>(selector: string): E => dom.document.querySelector<E>(selector)!;
const $$ = (selector: string): HTMLElement[] => [...dom.document.querySelectorAll<HTMLElement>(selector)];
const row = (): HTMLElement => $('.pu-presence');
/** Who stands in the row, by the letters on the discs, with the count of the rest; pictures of who has gone left out. */
const seen = (): string => $$('.pu-presence [data-pu-one]').filter((one) => !one.closest('[data-pu-leaving]')).map((one) => one.textContent).join(' ');
const names = (): (string | null)[] => $$('.pu-presence [aria-label]').map((one) => one.getAttribute('aria-label'));
const lines = (): string[] => $$('.pu-presence__line').map((one) => [...one.querySelectorAll('.pu-presence__words > *')].map((part) => part.textContent).join(', '));
const said = (): string => $('[data-pop-ui-announcer]')?.textContent ?? '';
const over = (): void => fire(row(), new dom.PointerEvent('pointerenter', { pointerType: 'mouse' }));
const out = (): void => fire(row(), new dom.PointerEvent('pointerleave', { pointerType: 'mouse' }));
const draws = (props: PresenceProps, round: (node: ReactNode) => ReactNode = (node) => node) => {
  const m = mount(round(h(Presence, props)));
  return { ...m, again: (more: Partial<PresenceProps>) => m.render(round(h(Presence, { ...props, ...more }))) };
};
const underTouch = (node: ReactNode): ReactNode => h('div', { 'data-density': 'touch' }, node);

// ---------------------------------------------------------------------------------------------------- at a desk

test('with onPick each disc is a button by its name, whoever looks and all; past the most the rest are counted', () => {
  const picked: string[] = [];
  draws({ people: ALL, you: 'ana', onPick: (id) => picked.push(id) });
  assert.equal(row().getAttribute('role'), 'group');
  assert.equal(row().getAttribute('aria-label'), 'Here now, 6 people');
  assert.equal(seen(), 'AR BO CT DC +2');
  assert.deepEqual(names(), ['Ana Reyes (you), In the timeline', 'Ben Okafor', 'Chiyo Tanaka, Away', 'Dario Conti', '2 more']);
  assert.equal($('[data-pu-one="ana"]').localName, 'span', 'nobody picks themselves');
  press($('[data-pu-one="ben"]'));
  press($('[data-pu-one="ana"]'));
  assert.deepEqual(picked, ['ben']);
});

test('as many discs as `most`, the count among them; one too many is never “+1” in the place of a disc', () => {
  const people = ALL.slice(0, 5);
  const m = draws({ people, onPick: () => {} });
  assert.equal(seen(), 'AR BO CT DC EK');
  for (const [most, shown] of [[3, 'AR BO +3'], [1, '+5'], [0, '+5'], [9, 'AR BO CT DC EK']] as const) {
    m.again({ most });
    assert.equal(seen(), shown, `most ${most}`);
  }
});

test('the list has everybody with what they are at; a press in it picks, closes it, and gives the keyboard back', async () => {
  const picked: string[] = [];
  draws({ people: ALL, you: 'ana', following: 'elif', onPick: (id) => picked.push(id) });
  const more = $('.pu-presence__more');
  act(() => more.focus());
  press(more);
  await wait(0);
  assert.deepEqual(lines(), ['Ana Reyes (you), In the timeline', 'Ben Okafor', 'Chiyo Tanaka, Away', 'Dario Conti', 'Elif Kaya', 'Femi Adeyemi']);
  const own = $$('.pu-presence__line').map((one) => [one.localName, one.getAttribute('aria-pressed')]);
  assert.deepEqual(own, [['div', null], ['button', 'false'], ['button', 'false'], ['button', 'false'], ['button', 'true'], ['button', 'false']]);
  assert.equal($$('.pu-presence__tick').length, 1);
  press($$('.pu-presence__line')[5]!);
  await wait(0);
  assert.deepEqual([picked, lines()], [['femi'], []]);
  assert.equal(dom.document.activeElement, more);
});

test('whom the page follows is ringed and pressed; without `following` no disc is a switch', () => {
  const m = draws({ people: ALL.slice(0, 3), onPick: () => {} });
  assert.equal($('[data-pu-one="ben"]').hasAttribute('aria-pressed'), false);
  m.again({ following: 'ben' });
  assert.deepEqual($$('.pu-presence button').map((one) => [one.getAttribute('aria-label'), one.getAttribute('aria-pressed'), one.hasAttribute('data-followed')]), [
    ['Ana Reyes, In the timeline', 'false', false],
    ['Ben Okafor, Followed', 'true', true],
    ['Chiyo Tanaka, Away', 'false', false],
  ]);
});

test('a picture lies over the letters, and is no name of its own', () => {
  draws({ people: [{ ...BEN, picture: '/ben.png' }] });
  const image = $<HTMLImageElement>('.pu-person img');
  assert.deepEqual([image.getAttribute('alt'), image.parentElement!.textContent], ['', 'BO']);
  assert.ok($('.pu-person').closest('[aria-hidden="true"]'));
});

// ------------------------------------------------------------------------------------- one button, and under a finger

test('where nobody can be picked, and under a finger, all of them are one button that opens the list', async () => {
  const picked: string[] = [];
  draws({ people: ALL, you: 'ana' });
  assert.equal(seen(), 'A B C D +2', 'the next disc lies over a second letter');
  assert.equal(row().hasAttribute('role'), false);
  assert.deepEqual(names(), ['Here now, 6 people']);
  assert.equal($$('.pu-presence button').length, 1);
  press($('.pu-presence__all'));
  await wait(0);
  assert.deepEqual($$('.pu-presence__line').map((one) => one.localName), Array(6).fill('div'));
  cleanup();

  draws({ people: ALL, you: 'ana', label: 'On this page', onPick: (id) => picked.push(id) }, underTouch);
  assert.deepEqual(names(), ['On this page, Here now, 6 people']);
  press($('.pu-presence__all'));
  await wait(0);
  assert.ok($('.pu-sheet'));
  press($$('.pu-presence__line')[1]!);
  assert.deepEqual(picked, ['ben']);
});

test('a disc that no other lies over has both its letters', () => {
  const m = draws({ people: [ANA] });
  assert.equal(seen(), 'AR');
  m.again({ people: [ANA, BEN] });
  assert.equal(seen(), 'A B');
});

test('the count is read from its sign on in a page that runs the other way, and lies over the disc before it as the others do', () => {
  draws({ people: ALL, most: 2 });
  const rest = $('.pu-presence__rest');
  assert.deepEqual([rest.hasAttribute('dir'), rest.firstElementChild!.localName, rest.textContent], [false, 'bdi', '+5'], 'its margin is on the side of the page’s beginning');
});

test('the first who comes under a finger is drawn as there from the start', () => {
  const m = draws({ people: [], onPick: () => {} }, underTouch);
  assert.equal(m.host.querySelector('.pu-presence'), null);
  m.again({ people: [BEN] });
  assert.ok($('.pu-presence__all'));
  assert.equal(row().hasAttribute('data-apart'), false);
});

// ------------------------------------------------------------------------------------------------- under a hand

test('under a pointer nobody moves: who has gone stays, dim, and who comes waits; as it leaves the row is as it is', () => {
  const picked: string[] = [];
  const m = draws({ people: [ANA, BEN, CHIYO], onPick: (id) => picked.push(id) });
  over();
  m.again({ people: [ANA, CHIYO, DARIO] });
  assert.equal(seen(), 'AR BO CT');
  const ben = $('[data-pu-one="ben"]');
  assert.deepEqual([ben.localName, ben.getAttribute('aria-label'), ben.getAttribute('aria-disabled'), ben.querySelector('[data-away]') !== null], ['button', 'Ben Okafor, Has left', 'true', true]);
  press(ben);
  press($('[data-pu-one="chiyo"]'));
  assert.deepEqual(picked, ['chiyo'], 'nothing comes of a press on one who has left');
  out();
  assert.equal(seen(), 'AR CT DC');
});

test('nor under the keyboard, from one disc to the next; what a press left it on is no hand', () => {
  const m = draws({ people: [ANA, BEN, CHIYO], onPick: () => {} });
  const disc = (id: string): HTMLElement => $(`[data-pu-one="${id}"]`);
  focusByKeys(disc('ana'));
  m.again({ people: [BEN, CHIYO] });
  assert.equal(seen(), 'AR BO CT');
  focusByKeys(disc('ben'));
  assert.equal(seen(), 'AR BO CT', 'the keyboard went on, and nothing moved in between');
  act(() => disc('ben').blur());
  assert.equal(seen(), 'BO CT');
  // As a browser has it after a press: the focus is there, and nothing of it is seen.
  const matches = dom.Element.prototype.matches;
  dom.Element.prototype.matches = function (this: Element, selector: string) {
    return selector === ':focus-visible' ? false : matches.call(this, selector);
  } as typeof matches;
  undo.push(() => (dom.Element.prototype.matches = matches));
  act(() => disc('ben').focus());
  m.again({ people: [CHIYO, DARIO] });
  assert.equal(seen(), 'CT DC');
});

test('while the list is open: who comes is in it at once, at its end, and the discs wait for it to close', async () => {
  const m = draws({ people: [ANA, BEN], onPick: () => {}, most: 1 });
  press($('.pu-presence__more'));
  await wait(0);
  m.again({ people: [CHIYO, BEN, DARIO] });
  assert.deepEqual(lines(), ['Ana Reyes, Has left', 'Ben Okafor', 'Chiyo Tanaka, Away', 'Dario Conti']);
  assert.deepEqual($$('.pu-presence__line').map((one) => one.getAttribute('aria-disabled')), ['true', null, null, null]);
  assert.equal(seen(), '+2');
  typeKey($('.pu-presence__line'), 'Escape');
  await wait(0);
  act(() => $<HTMLElement>('.pu-presence__more').blur());
  assert.equal(seen(), '+3');
});

test('who is here again after having gone under a hand is as before', () => {
  const m = draws({ people: [ANA, BEN], onPick: () => {} });
  over();
  m.again({ people: [ANA] });
  m.again({ people: [ANA, { ...BEN, doing: 'In the talk' }] });
  assert.equal($('[data-pu-one="ben"]').getAttribute('aria-label'), 'Ben Okafor, In the talk');
  assert.equal($('[data-pu-one="ben"]').hasAttribute('aria-disabled'), false);
});

// ----------------------------------------------------------------------------------------------------- on their way

/** The discs laid out 28 px from one to the next, as they stand in the row. */
function layRow(): void {
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect: () => DOMRect };
  const before = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const left = this.dataset?.puOne === undefined ? 0 : 28 * $$('.pu-presence [data-pu-one]').filter((one) => !one.closest('[data-pu-leaving]')).indexOf(this);
    return { left, right: left + 24, top: 0, bottom: 24, width: 24, height: 24, x: left, y: 0, toJSON() {} } as DOMRect;
  };
  undo.push(() => (proto.getBoundingClientRect = before));
}
/** What moves: who, from what, to what. */
const ways = (): string[] =>
  moving!.runs.filter((run) => run.live).map(({ on, frames, options }) => `${on.textContent}: ${frames.map(({ transform = '', opacity = '' }) => `${transform}${opacity === '' ? '' : ` ${opacity}`}`.trim() || 'as it is').join(' > ')} in ${String(options.duration)}`);

test('who goes fades in the row, who stays goes to the new place, who comes grows there; nothing of it for those who are here at first', async () => {
  moving = watchSettling('[data-pu-one]', null);
  moving.takes(140, 200, 100);
  layRow();
  const m = draws({ people: [ANA, BEN, CHIYO], onPick: () => {} }, (node) => h(StrictMode, null, node));
  await wait(0);
  assert.deepEqual(ways(), []);
  m.again({ people: [ANA, CHIYO, DARIO] });
  await wait(0);
  assert.deepEqual(ways().sort(), ['BO: as it is > scale(0.6) 0 in 100', 'CT: translateX(28px) > none in 200', 'DC: scale(0.6) 0 > as it is in 140']);
  const copy = $('[data-pu-leaving]');
  assert.deepEqual([copy.style.position, copy.style.left, copy.hasAttribute('inert'), copy.parentElement === row()], ['absolute', '28px', true, true]);
  moving.finish();
  assert.equal(dom.document.querySelector('[data-pu-leaving]'), null);
});

test('with less motion asked for they are there at once, and gone at once', async () => {
  moving = watchSettling('[data-pu-one]', null);
  moving.takes(0, 0, 0);
  layRow();
  const m = draws({ people: [ANA, BEN], onPick: () => {} });
  m.again({ people: [BEN, CHIYO] });
  await wait(0);
  assert.deepEqual([moving.runs.length, seen(), dom.document.querySelector('[data-pu-leaving]')], [0, 'BO CT', null]);
});

// --------------------------------------------------------------------------------------------------------- said

test('who has come and who has gone is said a second later, together, and never of those at first, of you, or of one who is back', async () => {
  const m = draws({ people: [ANA, BEN], you: 'ana' });
  await wait(1050);
  assert.equal(said(), '');
  m.again({ people: [ANA, BEN, CHIYO] });
  await wait(300);
  m.again({ people: [ANA, CHIYO, DARIO] });
  await wait(900);
  assert.equal(said(), '', 'a second after the last of them');
  await wait(150);
  assert.equal(said(), 'Chiyo Tanaka and Dario Conti are here. Ben Okafor has left.');
  m.again({ people: [ANA, CHIYO] });
  await wait(300);
  m.again({ people: [ANA, CHIYO, DARIO] });
  await wait(1050);
  assert.equal(said(), 'Chiyo Tanaka and Dario Conti are here. Ben Okafor has left.', 'gone and back within it');
  m.again({ people: [CHIYO, DARIO] });
  await wait(1050);
  assert.equal(said(), 'Chiyo Tanaka and Dario Conti are here. Ben Okafor has left.', 'you went');
});

test('the first who comes to nobody is said, and the last who goes', async () => {
  const m = draws({ people: [] });
  m.again({ people: [BEN] });
  await wait(1050);
  assert.equal(said(), 'Ben Okafor is here.');
  m.again({ people: [] });
  await wait(1050);
  assert.equal(said(), 'Ben Okafor has left.');
});

test('in words of the application’s own', async () => {
  draws({ people: ALL, you: 'ana' }, (node) => h(MessagesProvider, { messages: { presence: { hereNow: (count) => `${count} da`, you: (name) => `${name} (du)`, away: 'Abwesend' } }, children: node }));
  assert.deepEqual(names(), ['6 da']);
  press($('.pu-presence__all'));
  await wait(0);
  assert.deepEqual(lines().slice(0, 3), ['Ana Reyes (du), In the timeline', 'Ben Okafor', 'Chiyo Tanaka, Abwesend']);
});

// ------------------------------------------------------------------------------------------------------ on a server

test('a server draws them as a browser does at first', () => {
  const html = renderToString(h(Presence, { people: ALL, you: 'ana', onPick: () => {} }));
  assert.match(html, /^<div class="pu-presence" role="group" aria-label="Here now, 6 people" data-apart="true">/);
  assert.equal(renderToString(h(Presence, { people: [] })), '');
});
