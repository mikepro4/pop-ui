// A screen reader hears what every control is: its name, its role, and the state or the value that its role is read with.
//
// Asked is Chrome itself, which works out for assistive technology what each thing is (the accessibility tree). Beside it only
// what the tree cannot say: a state it fills in where the page gave none.
import type { Heard } from '../protocol.ts';
import type { Place, Tools } from '../tools.ts';
import type { Fault } from './rule.ts';

/** What a person acts on, by the role Chrome gives it, and how that is said. */
const CONTROLS: Readonly<Record<string, string>> = {
  button: 'button', link: 'link', checkbox: 'checkbox', switch: 'switch', radio: 'radio button', tab: 'tab', slider: 'slider', spinbutton: 'number field', combobox: 'list to choose from', listbox: 'list to choose from',
  textbox: 'text field', searchbox: 'search field', menuitem: 'menu item', menuitemcheckbox: 'menu item', menuitemradio: 'menu item', option: 'option', treeitem: 'item of a tree',
  DisclosureTriangle: 'summary', ColorWell: 'colour field', Date: 'date field', DateTime: 'date field', InputTime: 'time field',
};

/** Those Chrome has no name for, each by its number in the page. */
export const nameless = (all: readonly Heard[]): { node: number; role: string }[] =>
  all.flatMap(({ ignored, role, name, backendDOMNodeId }) => (!ignored && role && role.value in CONTROLS && backendDOMNodeId && !name?.value.trim() ? [{ node: backendDOMNodeId, role: role.value }] : []));

export type Stateless = { at: Place; make: string; role: string; lacks: string };

export function states(t: Tools) {
  const NEEDS: Readonly<Record<string, string>> = { checkbox: 'aria-checked', switch: 'aria-checked', radio: 'aria-checked', menuitemcheckbox: 'aria-checked', menuitemradio: 'aria-checked', slider: 'aria-valuenow', scrollbar: 'aria-valuenow', combobox: 'aria-expanded' };
  return (within?: number): Stateless[] => {
    const root = within === undefined ? document : t.give(within);
    if (!root) return [];
    return t.everything(root).flatMap((el) => {
      const role = el.getAttribute('role')?.trim().split(/\s+/)[0] ?? '';
      const lacks = NEEDS[role];
      if (!lacks || el.hasAttribute(lacks) || !t.shown(el) || t.around(el, '[aria-hidden="true"]') || el.localName.includes('-')) return [];
      // The browser's own say it by themselves.
      if (el.matches('input[type="checkbox"], input[type="radio"], input[type="range"], select, option')) return [];
      return [{ at: t.placeOf(el), make: t.makeOf(el), role, lacks }];
    });
  };
}

export const nameFault = (at: Place, make: string, role: string): Fault => {
  const isField = /field|list|slider/.test(CONTROLS[role] ?? '');
  return {
    rule: 'name',
    kind: `nameless ${make}`,
    at,
    says: `no name: a screen reader says “${CONTROLS[role] ?? role}”, and no more`,
    needs: 'a name',
    todo: isField ? 'a <label> for it, or aria-label' : 'words in it, or aria-label',
    off: 1,
  };
};

export const stateFaults = (all: readonly Stateless[]): Fault[] =>
  all.map(({ at, make, role, lacks }) => ({
    rule: 'name',
    kind: `stateless ${make} ${lacks}`,
    at,
    says: lacks === 'aria-valuenow' ? `a ${role} that says no value` : lacks === 'aria-expanded' ? 'a list to choose from that does not say whether it is open' : `a ${CONTROLS[role] ?? role} that does not say whether it is on`,
    needs: lacks,
    todo: lacks === 'aria-valuenow' ? 'aria-valuenow, and aria-valuetext with the unit' : `${lacks}="true" or "false", as it is`,
    off: 0.8,
  }));
