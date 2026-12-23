// What is said about a control comes and goes while it is in hand: why it is off, what is wrong with it, its keys, a sentence
// about it, its menu. Through each change it is the same element, with the keyboard on it and what is typed in it: a part
// that wraps a tooltip round its control only once there is something to say draws the control anew, and the keyboard
// falls to the page.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, press } from './render.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ComponentType, type ReactNode } from 'react';
import { Angle } from './angle.ts';
import { BezierPad } from './bezier-pad.ts';
import { Button } from './button.ts';
import { Card } from './card.ts';
import { Chips } from './chips.ts';
import { ColourValue } from './colour-value.ts';
import { Dial } from './dial.ts';
import { EaseRow } from './ease-row.ts';
import { Focus } from './focus-point.ts';
import { FontPicker } from './font-picker.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { IconButton } from './icon-button.ts';
import { Keyframe } from './keyframe.ts';
import { ListItem } from './list-item.ts';
import { Menu } from './menu.ts';
import { Pair } from './pair.ts';
import { PictureField } from './picture-field.ts';
import { RestOptions } from './rest-options.ts';
import { same } from './safe-assert.test-helper.ts';
import { Section } from './section.ts';
import { Segmented } from './segmented.ts';
import { Select } from './select.ts';
import { Stops } from './stops.ts';
import { Swatch } from './swatch.ts';
import { Tabs } from './tabs.ts';
import { Textarea, TextField } from './text-field.ts';
import { Tiles } from './tiles.ts';
import { Checkbox, Switch } from './toggle.ts';
import { ValueRange } from './value-range.ts';
import { ValueRow } from './value-row.ts';
import { Value } from './value.ts';

useTestClock();
afterEach(() => cleanup());

type More = Record<string, unknown>;
const Icon = (): ReactNode => h('svg');
const LINES = [{ id: 'own', label: 'A line of its own' }];
const [OFF, WRONG, BUSY] = [{ disabled: 'Not now' }, { error: 'Too much' }, { loading: true }];
const MENUS: More[] = [{ menu: LINES }, { menu: [] }, { menu: false }];
const TOLD: More[] = [{ keys: '⌘ S' }, { more: 'A sentence of it.' }, { keys: '⌘ S', more: 'A sentence of it.' }, { keys: '⌘ S', ...OFF }];
const NUMBER = { label: 'Own', value: 34, min: 0, max: 90, step: 1, resetValue: 12 };
/** A part drawn with what is said about it. */
const of = (part: unknown, own: More): ((more: More) => ReactNode) => (more) => h(part as ComponentType<More>, { ...own, ...more });
/** One of several, each with words of its own. */
const oneOf = (part: unknown, own: More, list: string, one: More): ((more: More) => ReactNode) => (more) => h(part as ComponentType<More>, { ...own, [list]: [{ ...one, ...more }, { ...one, id: 'z', value: 'z', name: 'Z', label: 'Z' }] });

type Case = { part: string; draw: (more: More) => ReactNode; on: string; changes: More[]; types?: boolean };
const CASES: Case[] = [
  { part: 'Button', draw: of(Button, { children: 'Save' }), on: '.pu-button', changes: [OFF, ...TOLD, BUSY, { pressed: true }, { icon: Icon }, { iconEnd: Icon }] },
  { part: 'IconButton', draw: of(IconButton, { icon: Icon, label: 'Own' }), on: '.pu-iconbutton', changes: [OFF, ...TOLD, ...MENUS, BUSY, { pressed: true }] },
  { part: 'Section, its head', draw: of(Section, { title: 'Own', children: null }), on: '.pu-section__toggle', changes: [...MENUS, { disabled: true }, { count: 3 }, { open: false, hint: 'Off' }, { actions: h('i') }, BUSY] },
  { part: 'Tabs', draw: oneOf(Tabs, { label: 'Tabs', value: 'a' }, 'tabs', { id: 'a', label: 'A' }), on: '[role="tab"]', changes: [OFF, { keys: '1' }, { count: 3 }, { dot: 'key' }, { icon: Icon }] },
  { part: 'Value, its field', draw: of(Value, { ...NUMBER, look: 'field' }), on: '.pu-value input', changes: [WRONG, OFF, { ...WRONG, ...OFF }, { keyed: 'here' }, { unit: '%' }, { prefix: 'G' }, { mixed: true }, { name: 'n' }], types: true },
  { part: 'Value, its track', draw: of(Value, { ...NUMBER, look: 'track' }), on: '.pu-value [role="slider"]', changes: [WRONG, OFF, { keyed: 'here' }, { unit: '%' }, { mixed: true }] },
  { part: 'ValueRow, a field', draw: of(ValueRow, { ...NUMBER, look: 'field' }), on: '.pu-value input', changes: [WRONG, OFF, ...MENUS, { keyed: 'here' }, { linked: 'Glow' }], types: true },
  { part: 'ValueRow, a track', draw: of(ValueRow, { ...NUMBER, look: 'track' }), on: '.pu-value [role="slider"]', changes: [WRONG, OFF, ...MENUS, { keyed: 'here' }, { linked: 'Glow' }] },
  { part: 'ValueRange, one end', draw: of(ValueRange, { ...NUMBER, value: [10, 40], resetValue: [0, 90] }), on: '.pu-range__end', changes: [WRONG, OFF] },
  { part: 'Angle, its face', draw: of(Angle, NUMBER), on: '[role="slider"]', changes: [WRONG, OFF, { mixed: true }] },
  { part: 'Angle, its field', draw: of(Angle, NUMBER), on: 'input', changes: [WRONG, OFF], types: true },
  { part: 'Pair', draw: of(Pair, { label: 'Own', value: [1, 2], sides: [{ id: 'x', label: 'X', step: 1 }, { id: 'y', label: 'Y', step: 1 }] }), on: 'input', changes: [WRONG, OFF, { linked: true }], types: true },
  { part: 'Dial', draw: of(Dial, NUMBER), on: '[role="slider"]', changes: [OFF] },
  { part: 'ColourValue', draw: of(ColourValue, { label: 'Own', value: { value: '#d2467a' } }), on: '.pu-colourvalue__field', changes: [WRONG, OFF, ...MENUS] },
  { part: 'Select', draw: of(Select, { label: 'Own', options: [{ value: 'a', label: 'A' }], value: 'a' }), on: '.pu-select__field', changes: [WRONG, OFF] },
  { part: 'FontPicker', draw: of(FontPicker, { label: 'Own', families: [{ family: 'A face' }], value: 'A face' }), on: '.pu-select__field', changes: [WRONG, OFF] },
  { part: 'TextField', draw: of(TextField, { label: 'Own', value: '' }), on: 'input', changes: [WRONG, OFF], types: true },
  { part: 'Textarea', draw: of(Textarea, { label: 'Own', value: '' }), on: 'textarea', changes: [WRONG, OFF], types: true },
  { part: 'Switch', draw: of(Switch, { label: 'Own', value: true }), on: 'button, input', changes: [WRONG, OFF] },
  { part: 'Checkbox', draw: of(Checkbox, { label: 'Own', value: true }), on: 'button, input', changes: [WRONG, OFF] },
  { part: 'Segmented, the whole', draw: of(Segmented, { label: 'Own', options: ['a', 'b'], value: 'a' }), on: 'button, input', changes: [WRONG, OFF] },
  { part: 'Segmented, one of it', draw: oneOf(Segmented, { label: 'Own', value: 'a' }, 'options', { value: 'a', label: 'A' }), on: 'button, input', changes: [OFF, { keys: '1' }] },
  { part: 'Chips, one of them', draw: oneOf(Chips, { label: 'Own', multiple: true, value: ['a'] }, 'options', { value: 'a', label: 'A' }), on: 'button, input', changes: [OFF, { count: 3 }] },
  { part: 'Tiles, one of them', draw: oneOf(Tiles, { label: 'Own', value: 'a' }, 'items', { id: 'a', name: 'A', picture: null }), on: '[role="radio"], [role="option"], button', changes: [OFF, { about: 'A sentence of it.' }] },
  { part: 'RestOptions, one of them', draw: oneOf(RestOptions, { label: 'Own' }, 'options', { id: 'a', name: 'A', why: 'Softer', picture: null }), on: '[data-option]', changes: [OFF, { checks: ['All good'] }] },
  { part: 'Card', draw: of(Card, { name: 'Own', picture: () => null, onOpen: () => {} }), on: '.pu-card__press', changes: [OFF, ...MENUS, { facts: '3 scenes' }] },
  { part: 'Swatch', draw: of(Swatch, { value: '#3cb4c8', label: 'Own', onPress: () => {} }), on: '.pu-swatch', changes: [OFF, ...MENUS] },
  { part: 'ListItem', draw: (more) => h(ListItem.List, { label: 'List', order: ['a'], onMove: () => {}, children: h(ListItem, { key: 'a', id: 'a', label: 'Own', onPress: () => {}, ...more } as never) }), on: '.pu-listitem__row, .pu-listitem [tabindex="0"]', changes: [OFF, ...MENUS] },
  { part: 'Keyframe', draw: of(Keyframe, { state: 'none', label: 'Own' }), on: '.pu-keyframe', changes: [...MENUS, { state: 'here' }] },
  { part: 'PictureField', draw: of(PictureField, { label: 'Own', value: { name: 'boat.png' } }), on: '.pu-picturefield__press', changes: [WRONG, OFF, ...MENUS] },
  { part: 'Focus', draw: of(Focus, { label: 'Own', picture: () => null, ratio: 1.5, value: { x: 0.4, y: 0.6 } }), on: '[tabindex="0"], [role="slider"]', changes: [OFF] },
  { part: 'Handle', draw: (more) => h(Frame, { title: 'Picture' }, h(Handle, { kind: 'point', label: 'Own', x: 0.35, y: 0.62, ...more } as never)), on: '.pu-handle', changes: [OFF, ...MENUS] },
  { part: 'Stops, one of them', draw: of(Stops, { label: 'Own', value: [[0, '#000000'], [1, '#ffffff']] }), on: '.pu-stops__stop', changes: [OFF, ...MENUS] },
  { part: 'BezierPad, a handle', draw: of(BezierPad, { ease: 'out' }), on: '.pu-bezierpad__handle', changes: [OFF] },
  { part: 'EaseRow', draw: of(EaseRow, { label: 'Own', ease: 'out' }), on: '.pu-easerow button', changes: [OFF, ...MENUS] },
  { part: 'Menu, a line of it', draw: (more) => h(Menu, { label: 'Own', open: true, anchor: { x: 10, y: 10 }, items: [{ id: 'a', label: 'A', ...more }, { id: 'z', label: 'Z' }] }), on: '[data-pu-line="a"]', changes: [OFF, { keys: '⌘ S' }, { hint: 'New' }] },
];

for (const { part, draw, on, changes, types = false } of CASES)
  test(`${part}: the same element, with the keyboard${types ? ' and what is typed' : ''}, whatever comes to be said about it and goes again`, async () => {
    for (const more of changes) {
      const said = `${part}, ${JSON.stringify(more, (_, value: unknown) => (typeof value === 'function' ? 'an icon' : value))}`;
      const m = mount(draw({}));
      const element = dom.document.querySelector<HTMLElement>(on);
      assert.ok(element, `${part}: ${on} is there`);
      await act(async () => element.focus());
      same(dom.document.activeElement, element, `${part}: it takes the keyboard`);
      // What is wrong is often said as a person types; what is turned off gives up what is typed.
      const typed = types && more.disabled === undefined;
      if (typed) await typeInto(element as HTMLInputElement, '12');
      for (const [now, props] of [['came', more], ['went', {}]] as const) {
        await act(async () => m.render(draw(props)));
        same(dom.document.querySelector(on), element, `${said} ${now}: another element`);
        same(dom.document.activeElement, element, `${said} ${now}: the keyboard is lost`);
        if (typed) assert.equal((element as HTMLInputElement).value, '12', `${said} ${now}: what was typed is lost`);
      }
      m.unmount();
    }
  });

test('Select, an option of its open list: the same element, the list open and the keyboard in the field, as the reason it is off comes and goes', async () => {
  const draw = (more: More): ReactNode => h(Select, { label: 'Own', value: 'a', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B', ...more }] } as never);
  const m = mount(draw({}));
  const field = m.find('.pu-select__field')!;
  press(field);
  const option = (): Element | null => dom.document.querySelector('[role="option"][data-option="1"]');
  const element = option();
  assert.ok(element, 'its list is open');
  for (const [now, more] of [['came', OFF], ['went', {}]] as const) {
    await act(async () => m.render(draw(more)));
    same(option(), element, `the reason ${now}: another element`);
    assert.equal(element.getAttribute('aria-disabled'), now === 'came' ? 'true' : null);
    same(dom.document.activeElement, field, `the reason ${now}: the keyboard is lost`);
  }
});
